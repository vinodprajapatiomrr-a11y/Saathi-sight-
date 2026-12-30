import {
  AlertTriangle,
  Check,
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Video,
  X,
} from 'lucide-react';
import Peer, { MediaConnection } from 'peerjs';
import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType, signInWithGoogle } from '../firebase';
import { AppLanguage, CallRequestDoc, ReportReason } from '../types';
import { playSpeech, stopSpeaking, unlockAudio, vibrate } from '../utils/speech';

interface VolunteerCallModalProps {
  open: boolean;
  language: AppLanguage;
  speechRate: number;
  autoSpeak: boolean;
  onClose: () => void;
  onCallMyHelper: () => void;
}

type CallUiState =
  | 'signin'
  | 'starting'
  | 'searching'
  | 'connected'
  | 'timeout'
  | 'ended'
  | 'error';

const CALL_TIMEOUT_MS = 60_000;

function makeId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now()}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${random}`;
}

export function VolunteerCallModal({
  open,
  language,
  speechRate,
  autoSpeak,
  onClose,
  onCallMyHelper,
}: VolunteerCallModalProps) {
  const { user, authReady } = useAuth();
  const isHi = language === 'hi';

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const mediaCallRef = useRef<MediaConnection | null>(null);
  const requestIdRef = useRef<string | null>(null);
  const unsubDocRef = useRef<(() => void) | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const countdownRef = useRef<number | null>(null);
  const hasPlacedPeerCallRef = useRef(false);
  const lastStatusSpokenRef = useRef<string>('');

  const [uiState, setUiState] = useState<CallUiState>('signin');
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [muted, setMuted] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [acceptedVolunteer, setAcceptedVolunteer] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  // Report volunteer UI state
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason>('safety_concern');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const speakStatus = useCallback(
    (phraseEn: string, phraseHi: string, key: string) => {
      if (lastStatusSpokenRef.current === key) return;
      lastStatusSpokenRef.current = key;
      const text = isHi ? phraseHi : phraseEn;
      if (autoSpeak) {
        void playSpeech({ text, language, rate: speechRate });
      }
    },
    [autoSpeak, isHi, language, speechRate]
  );

  const cleanupMediaAndPeer = useCallback(() => {
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (countdownRef.current) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    if (unsubDocRef.current) {
      unsubDocRef.current();
      unsubDocRef.current = null;
    }
    if (mediaCallRef.current) {
      try {
        mediaCallRef.current.close();
      } catch {
        // Ignore close errors
      }
      mediaCallRef.current = null;
    }
    if (peerRef.current) {
      try {
        peerRef.current.destroy();
      } catch {
        // Ignore destroy errors
      }
      peerRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    hasPlacedPeerCallRef.current = false;
  }, []);

  const markRequestTerminal = useCallback(
    async (status: 'cancelled' | 'expired' | 'ended') => {
      const reqId = requestIdRef.current;
      const uid = user?.uid;
      if (!reqId || !uid) return;
      try {
        await updateDoc(doc(db, 'callRequests', reqId), {
          status,
          endedBy: uid,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore if already in terminal state
      }
    },
    [user?.uid]
  );

  const attachRemoteStream = useCallback((stream: MediaStream) => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = stream;
      void remoteAudioRef.current.play().catch(() => {});
    }
  }, []);

  const startCallFlow = useCallback(async () => {
    if (!user || !user.emailVerified) {
      setUiState('signin');
      return;
    }

    cleanupMediaAndPeer();
    lastStatusSpokenRef.current = '';
    setErrorText(null);
    setAcceptedVolunteer(null);
    setShowReportForm(false);
    setReportSubmitted(false);
    setReportError(null);
    setMuted(false);
    setSecondsLeft(60);
    setUiState('starting');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setErrorText(
        isHi
          ? 'इस ब्राउज़र में वीडियो और ऑडियो कॉल उपलब्ध नहीं है।'
          : 'Live video and audio calls are not supported in this browser.'
      );
      setUiState('error');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: true,
      });
    } catch {
      setErrorText(
        isHi
          ? 'कॉल शुरू करने के लिए कैमरा और माइक्रोफ़ोन की अनुमति दें।'
          : 'Please allow camera and microphone access to call a volunteer.'
      );
      setUiState('error');
      return;
    }

    localStreamRef.current = stream;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
      void localVideoRef.current.play().catch(() => {});
    }

    const reqId = makeId('req');
    const callerPeerId = makeId('ssu');
    requestIdRef.current = reqId;

    const peer = new Peer(callerPeerId);
    peerRef.current = peer;

    peer.on('call', (incomingCall) => {
      mediaCallRef.current = incomingCall;
      incomingCall.answer(stream);
      incomingCall.on('stream', (remoteStream) => {
        attachRemoteStream(remoteStream);
        setUiState('connected');
        vibrate([40, 40, 40]);
        speakStatus('Connected', 'कनेक्ट हो गया', 'connected');
      });
      incomingCall.on('close', () => {
        cleanupMediaAndPeer();
        setUiState('ended');
        speakStatus('Call ended', 'कॉल समाप्त हो गई', 'ended');
      });
    });

    peer.on('error', (err) => {
      console.error('Caller PeerJS error:', err);
    });

    // Wait briefly for PeerJS ID open, with fallback timeout
    await new Promise<void>((resolve) => {
      if (peer.open) {
        resolve();
        return;
      }
      const timer = window.setTimeout(resolve, 4000);
      peer.once('open', () => {
        window.clearTimeout(timer);
        resolve();
      });
    });

    try {
      const expiresAt = Timestamp.fromMillis(Date.now() + CALL_TIMEOUT_MS);
      await setDoc(doc(db, 'callRequests', reqId), {
        callerId: user.uid,
        callerName: (user.displayName || 'Saathi User').slice(0, 80),
        language,
        callerPeerId,
        volunteerId: '',
        volunteerName: '',
        volunteerPeerId: '',
        status: 'searching',
        endedBy: '',
        createdAt: serverTimestamp(),
        acceptedAt: null,
        updatedAt: serverTimestamp(),
        expiresAt,
      });
    } catch (err) {
      cleanupMediaAndPeer();
      try {
        handleFirestoreError(err, OperationType.CREATE, `callRequests/${reqId}`);
      } catch {
        setErrorText(
          isHi
            ? 'कॉल अनुरोध बनाने में समस्या आई। कृपया दोबारा कोशिश करें।'
            : 'Could not start the volunteer request. Please try again.'
        );
        setUiState('error');
      }
      return;
    }

    setUiState('searching');
    speakStatus('Searching', 'स्वयंसेवक खोज रहे हैं', 'searching');

    const startedAt = Date.now();
    countdownRef.current = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((CALL_TIMEOUT_MS - (Date.now() - startedAt)) / 1000));
      setSecondsLeft(remaining);
    }, 1000);

    timeoutRef.current = window.setTimeout(() => {
      if (!hasPlacedPeerCallRef.current) {
        void markRequestTerminal('expired');
        cleanupMediaAndPeer();
        setUiState('timeout');
        speakStatus(
          'No volunteer accepted in 60 seconds. You can call your helper.',
          '60 सेकंड में किसी स्वयंसेवक ने कॉल नहीं उठाई। आप अपने मददगार को कॉल कर सकते हैं।',
          'timeout'
        );
      }
    }, CALL_TIMEOUT_MS);

    unsubDocRef.current = onSnapshot(
      doc(db, 'callRequests', reqId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Omit<CallRequestDoc, 'id'>;

        if (data.status === 'accepted' && data.volunteerPeerId && !hasPlacedPeerCallRef.current) {
          hasPlacedPeerCallRef.current = true;
          if (timeoutRef.current) {
            window.clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
          }
          if (countdownRef.current) {
            window.clearInterval(countdownRef.current);
            countdownRef.current = null;
          }

          setAcceptedVolunteer({
            id: data.volunteerId,
            name: data.volunteerName || 'Volunteer',
          });

          try {
            const call = peer.call(data.volunteerPeerId, stream);
            if (call) {
              mediaCallRef.current = call;
              call.on('stream', (remoteStream) => {
                attachRemoteStream(remoteStream);
              });
              call.on('close', () => {
                cleanupMediaAndPeer();
                setUiState('ended');
                speakStatus('Call ended', 'कॉल समाप्त हो गई', 'ended');
              });
            }
          } catch (err) {
            console.error('Failed to place PeerJS call:', err);
          }

          setUiState('connected');
          vibrate([40, 40, 40]);
          speakStatus('Connected', 'कनेक्ट हो गया', 'connected');
        } else if (data.status === 'ended' || data.status === 'cancelled' || data.status === 'expired') {
          cleanupMediaAndPeer();
          if (data.status === 'expired') {
            setUiState('timeout');
          } else {
            setUiState('ended');
            speakStatus('Call ended', 'कॉल समाप्त हो गई', 'ended');
          }
        }
      },
      (err) => {
        console.error('Call request listener error:', err);
      }
    );
  }, [attachRemoteStream, cleanupMediaAndPeer, isHi, language, markRequestTerminal, speakStatus, user]);

  useEffect(() => {
    if (!open) {
      cleanupMediaAndPeer();
      requestIdRef.current = null;
      return;
    }

    if (!authReady) return;
    if (!user || !user.emailVerified) {
      setUiState('signin');
      return;
    }

    void startCallFlow();

    return () => {
      cleanupMediaAndPeer();
    };
    // Intentionally triggered when modal opens or user signs in
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, authReady, user?.uid]);

  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
      void localVideoRef.current.play().catch(() => {});
    }
  }, [uiState]);

  const handleEndCall = useCallback(async () => {
    vibrate(30);
    const prevState = uiState;
    cleanupMediaAndPeer();
    if (prevState === 'searching' || prevState === 'starting') {
      await markRequestTerminal('cancelled');
    } else if (prevState === 'connected') {
      await markRequestTerminal('ended');
    }
    setUiState('ended');
    speakStatus('Call ended', 'कॉल समाप्त हो गई', 'ended');
  }, [cleanupMediaAndPeer, markRequestTerminal, speakStatus, uiState]);

  const handleCloseModal = useCallback(async () => {
    if (uiState === 'searching' || uiState === 'connected' || uiState === 'starting') {
      await handleEndCall();
    } else {
      cleanupMediaAndPeer();
      stopSpeaking();
    }
    onClose();
  }, [cleanupMediaAndPeer, handleEndCall, onClose, uiState]);

  const handleToggleMute = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !muted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMuted(nextMuted);
    vibrate(20);
  };

  const handleSignIn = async () => {
    unlockAudio();
    setSigningIn(true);
    setErrorText(null);
    try {
      await signInWithGoogle();
    } catch {
      setErrorText(
        isHi
          ? 'Google साइन-इन पूरा नहीं हुआ। कृपया फिर कोशिश करें।'
          : 'Google sign-in did not complete. Please try again.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !acceptedVolunteer || !requestIdRef.current) return;
    setReportSubmitting(true);
    setReportError(null);

    const reportId = makeId('rpt');
    try {
      await setDoc(doc(db, 'reports', reportId), {
        reporterId: user.uid,
        reportedVolunteerId: acceptedVolunteer.id,
        reportedVolunteerName: acceptedVolunteer.name.slice(0, 80),
        requestId: requestIdRef.current,
        reason: reportReason,
        details: reportDetails.trim().slice(0, 500),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setReportSubmitted(true);
      setShowReportForm(false);
      setReportDetails('');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, `reports/${reportId}`);
      } catch {
        setReportError(
          isHi
            ? 'रिपोर्ट भेजने में समस्या आई। कृपया फिर कोशिश करें।'
            : 'Could not submit the report right now. Please try again.'
        );
      }
    } finally {
      setReportSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="volunteer-call-title"
    >
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0d1117] text-slate-950 dark:text-white border-t-2 sm:border-2 border-slate-300 dark:border-slate-600 p-5 sm:p-6 max-h-[92svh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-700">
          <h2 id="volunteer-call-title" className="text-2xl font-bold">
            {isHi ? 'स्वयंसेवक को कॉल करें' : 'Call a volunteer'}
          </h2>
          <button
            type="button"
            onClick={() => void handleCloseModal()}
            aria-label={isHi ? 'बंद करें' : 'Close'}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 dark:bg-[#161b22] border border-slate-300 dark:border-slate-600 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="py-5 space-y-4">
          {uiState === 'signin' && (
            <div className="space-y-4">
              <p className="text-base text-slate-800 dark:text-slate-200 leading-relaxed">
                {isHi
                  ? 'लाइव स्वयंसेवक कॉल शुरू करने के लिए कृपया अपने Google खाते से साइन इन करें। कॉल रिकॉर्ड नहीं की जाती।'
                  : 'Please sign in with Google to request a live volunteer call. Calls are never recorded.'}
              </p>
              {errorText && (
                <p role="alert" className="text-sm font-bold text-red-800 dark:text-red-300">
                  {errorText}
                </p>
              )}
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleSignIn()}
                className="w-full min-h-[56px] px-5 rounded-xl bg-[#0B4DA2] dark:bg-[#FFD12E] text-white dark:text-slate-950 text-lg font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                {signingIn && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
                <span>{isHi ? 'Google से साइन इन करें' : 'Sign in with Google'}</span>
              </button>
            </div>
          )}

          {(uiState === 'starting' || uiState === 'searching' || uiState === 'connected') && (
            <div className="space-y-4">
              {/* Live local camera stream shared with the volunteer */}
              <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-slate-950 border-2 border-slate-300 dark:border-slate-600">
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 py-3 text-white">
                  <p className="text-lg font-bold" aria-live="assertive">
                    {uiState === 'starting'
                      ? isHi
                        ? 'कॉल तैयार हो रही है...'
                        : 'Preparing call...'
                      : uiState === 'searching'
                        ? isHi
                          ? `स्वयंसेवक खोज रहे हैं (${secondsLeft}s)`
                          : `Searching (${secondsLeft}s)`
                        : isHi
                          ? `कनेक्ट हो गया — ${acceptedVolunteer?.name ?? ''}`
                          : `Connected — ${acceptedVolunteer?.name ?? ''}`}
                  </p>
                  <p className="text-sm text-slate-200 flex items-center gap-1.5 mt-0.5">
                    <Video className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {isHi
                        ? 'लाइव वीडियो और ऑडियो · रिकॉर्डिंग नहीं'
                        : 'Live video and audio · Not recorded'}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-pressed={muted}
                  className="min-h-[52px] px-4 rounded-xl bg-slate-100 dark:bg-[#161b22] text-slate-950 dark:text-white border border-slate-400 dark:border-slate-600 text-base font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  {muted ? (
                    <>
                      <MicOff className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>{isHi ? 'माइक चालू करें' : 'Unmute'}</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>{isHi ? 'माइक बंद करें' : 'Mute'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleEndCall()}
                  className="flex-1 min-h-[52px] px-5 rounded-xl bg-red-800 hover:bg-red-900 dark:bg-red-500 dark:hover:bg-red-400 text-white dark:text-slate-950 text-base font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <PhoneOff className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>{isHi ? 'कॉल समाप्त करें' : 'End call'}</span>
                </button>
              </div>
            </div>
          )}

          {uiState === 'timeout' && (
            <div className="space-y-4">
              <p className="text-xl font-bold text-slate-950 dark:text-white" aria-live="assertive">
                {isHi
                  ? '60 सेकंड में किसी स्वयंसेवक ने कॉल स्वीकार नहीं की।'
                  : 'No volunteer accepted within 60 seconds.'}
              </p>
              <p className="text-base text-slate-700 dark:text-slate-300 leading-relaxed">
                {isHi
                  ? 'आप तुरंत अपने भरोसेमंद मददगार को कॉल कर सकते हैं या थोड़ी देर बाद दोबारा कोशिश कर सकते हैं।'
                  : 'You can call your trusted helper right away or try calling a volunteer again.'}
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    cleanupMediaAndPeer();
                    stopSpeaking();
                    onClose();
                    onCallMyHelper();
                  }}
                  className="flex-1 min-h-[56px] px-5 rounded-xl bg-[#0C5E44] dark:bg-[#127A59] text-white text-base font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Phone className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>{isHi ? 'मेरे मददगार को कॉल करें' : 'Call my helper'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void startCallFlow()}
                  className="min-h-[56px] px-5 rounded-xl bg-slate-950 dark:bg-[#FFD12E] text-white dark:text-slate-950 text-base font-bold cursor-pointer"
                >
                  {isHi ? 'फिर से कोशिश करें' : 'Try again'}
                </button>
              </div>
            </div>
          )}

          {uiState === 'ended' && (
            <div className="space-y-4">
              <p className="text-2xl font-bold text-slate-950 dark:text-white" aria-live="assertive">
                {isHi ? 'कॉल समाप्त हो गई' : 'Call ended'}
              </p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleCloseModal()}
                  className="min-h-[48px] px-5 rounded-xl bg-[#0B4DA2] dark:bg-[#FFD12E] text-white dark:text-slate-950 text-base font-bold cursor-pointer"
                >
                  {isHi ? 'होम पर लौटें' : 'Back to Home'}
                </button>
              </div>
            </div>
          )}

          {uiState === 'error' && (
            <div className="space-y-4">
              <p role="alert" className="text-lg font-bold text-red-800 dark:text-red-300">
                {errorText}
              </p>
              <button
                type="button"
                onClick={() => {
                  cleanupMediaAndPeer();
                  stopSpeaking();
                  onClose();
                  onCallMyHelper();
                }}
                className="w-full min-h-[52px] px-5 rounded-xl bg-[#0C5E44] text-white text-base font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Phone className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>{isHi ? 'मेरे मददगार को कॉल करें' : 'Call my helper'}</span>
              </button>
            </div>
          )}

          {/* Report volunteer section — available whenever a volunteer accepted */}
          {acceptedVolunteer && (uiState === 'connected' || uiState === 'ended') && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-3">
              {reportSubmitted ? (
                <p
                  role="status"
                  className="text-base font-bold text-[#0C5E44] dark:text-[#6EE7B7] flex items-center gap-2"
                >
                  <Check className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>
                    {isHi
                      ? 'रिपोर्ट भेज दी गई है। एडमिन इसकी जांच करेंगे।'
                      : 'Report sent. The admin team will review it.'}
                  </span>
                </p>
              ) : showReportForm ? (
                <form onSubmit={(e) => void handleSubmitReport(e)} className="space-y-3">
                  <label
                    htmlFor="report-reason"
                    className="block text-sm font-bold text-slate-950 dark:text-white"
                  >
                    {isHi ? 'रिपोर्ट का कारण' : 'Reason for report'}
                  </label>
                  <select
                    id="report-reason"
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value as ReportReason)}
                    className="w-full min-h-[46px] px-3 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-base"
                  >
                    <option value="safety_concern">
                      {isHi ? 'सुरक्षा चिंता' : 'Safety concern'}
                    </option>
                    <option value="rude_behavior">
                      {isHi ? 'अभद्र व्यवहार' : 'Rude behavior'}
                    </option>
                    <option value="wrong_advice">
                      {isHi ? 'गलत जानकारी या सलाह' : 'Wrong information or advice'}
                    </option>
                    <option value="other">{isHi ? 'अन्य' : 'Other'}</option>
                  </select>

                  <textarea
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    maxLength={500}
                    rows={3}
                    placeholder={
                      isHi ? 'क्या हुआ (वैकल्पिक)...' : 'What happened (optional)...'
                    }
                    className="w-full p-3 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-base"
                  />

                  {reportError && (
                    <p role="alert" className="text-sm font-bold text-red-800 dark:text-red-300">
                      {reportError}
                    </p>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={reportSubmitting}
                      className="min-h-[44px] px-4 rounded-xl bg-red-800 text-white text-sm font-bold cursor-pointer"
                    >
                      {isHi ? 'रिपोर्ट भेजें' : 'Submit report'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowReportForm(false)}
                      className="min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-[#161b22] text-slate-950 dark:text-white border border-slate-400 dark:border-slate-600 text-sm font-bold cursor-pointer"
                    >
                      {isHi ? 'रद्द करें' : 'Cancel'}
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowReportForm(true)}
                  className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-[#161b22] text-red-800 dark:text-red-300 border border-red-700 dark:border-red-400 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isHi ? 'स्वयंसेवक की रिपोर्ट करें' : 'Report volunteer'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
