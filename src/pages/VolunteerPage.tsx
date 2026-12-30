import {
  Check,
  Loader2,
  LogOut,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  ShieldCheck,
  Video,
} from 'lucide-react';
import Peer, { MediaConnection } from 'peerjs';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  ALLOWED_VOLUNTEER_LANGUAGES,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from '../firebase';
import { AppLanguage, CallRequestDoc, SafetyReportDoc, VolunteerProfile } from '../types';
import { playIncomingRing } from '../utils/chime';
import { playSpeech, unlockAudio, vibrate } from '../utils/speech';

interface VolunteerPageProps {
  language: AppLanguage;
  autoSpeak: boolean;
  speechRate: number;
}

function makePeerId(): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now()}${Math.random().toString(36).slice(2, 10)}`;
  return `ssv-${random}`;
}

export function VolunteerPage({ language, autoSpeak, speechRate }: VolunteerPageProps) {
  const { user, authReady, isAdmin, volunteerProfile, volunteerLoading } = useAuth();
  const isHi = language === 'hi';

  // Registration / edit state
  const [name, setName] = useState('');
  const [selectedLangs, setSelectedLangs] = useState<string[]>(['English', 'Hindi']);
  const [agreed, setAgreed] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);

  // Live incoming requests for approved & available volunteers
  const [incomingRequests, setIncomingRequests] = useState<CallRequestDoc[]>([]);
  const seenRequestIdsRef = useRef<Set<string>>(new Set());
  const [acceptBusyId, setAcceptBusyId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Active volunteer call state
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const mediaCallRef = useRef<MediaConnection | null>(null);
  const unsubActiveReqRef = useRef<(() => void) | null>(null);
  const [activeCall, setActiveCall] = useState<CallRequestDoc | null>(null);
  const [callConnected, setCallConnected] = useState(false);
  const [muted, setMuted] = useState(false);

  // Admin review lists
  const [adminVolunteers, setAdminVolunteers] = useState<VolunteerProfile[]>([]);
  const [adminReports, setAdminReports] = useState<SafetyReportDoc[]>([]);

  useEffect(() => {
    if (volunteerProfile) {
      setName(volunteerProfile.name);
      setSelectedLangs(volunteerProfile.languages);
      setAgreed(volunteerProfile.agreedToSafety);
    } else if (user?.displayName && !name) {
      setName(user.displayName.slice(0, 80));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volunteerProfile?.uid, user?.uid]);

  const cleanupVolunteerCall = useCallback(() => {
    if (unsubActiveReqRef.current) {
      unsubActiveReqRef.current();
      unsubActiveReqRef.current = null;
    }
    if (mediaCallRef.current) {
      try {
        mediaCallRef.current.close();
      } catch {
        // Ignore close error
      }
      mediaCallRef.current = null;
    }
    if (peerRef.current) {
      try {
        peerRef.current.destroy();
      } catch {
        // Ignore destroy error
      }
      peerRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    setCallConnected(false);
    setMuted(false);
  }, []);

  useEffect(() => {
    return () => cleanupVolunteerCall();
  }, [cleanupVolunteerCall]);

  // Listen for real incoming searching requests ONLY when approved AND available
  const isApprovedAndAvailable =
    Boolean(user?.emailVerified) &&
    volunteerProfile?.status === 'approved' &&
    volunteerProfile?.available === true;

  useEffect(() => {
    if (!isApprovedAndAvailable || !user) {
      setIncomingRequests([]);
      seenRequestIdsRef.current.clear();
      return;
    }

    const reqQuery = query(
      collection(db, 'callRequests'),
      where('status', '==', 'searching'),
      limit(15)
    );

    const unsub = onSnapshot(
      reqQuery,
      (snap) => {
        const now = Date.now();
        const items: CallRequestDoc[] = [];
        let hasNew = false;

        snap.forEach((docSnap) => {
          const data = docSnap.data() as Omit<CallRequestDoc, 'id'>;
          if (data.callerId === user.uid) return;
          const expiresMs = data.expiresAt?.toMillis?.() ?? (data.expiresAt?.seconds ? data.expiresAt.seconds * 1000 : now + 60000);
          if (expiresMs <= now) return;

          if (!seenRequestIdsRef.current.has(docSnap.id)) {
            seenRequestIdsRef.current.add(docSnap.id);
            hasNew = true;
          }
          items.push({ id: docSnap.id, ...data });
        });

        setIncomingRequests(items);

        if (hasNew && !activeCall) {
          playIncomingRing();
          vibrate([80, 60, 80]);
          if (autoSpeak) {
            void playSpeech({
              text: isHi ? 'नया सहायता अनुरोध आया है।' : 'Incoming help request.',
              language,
              rate: speechRate,
            });
          }
        }
      },
      (err) => {
        console.error('Incoming requests listener error:', err);
      }
    );

    return unsub;
  }, [activeCall, autoSpeak, isApprovedAndAvailable, isHi, language, speechRate, user]);

  // Admin listeners for volunteers and safety reports
  useEffect(() => {
    if (!authReady || !isAdmin) {
      setAdminVolunteers([]);
      setAdminReports([]);
      return;
    }

    const unsubVols = onSnapshot(
      query(collection(db, 'volunteers'), limit(50)),
      (snap) => {
        const rows: VolunteerProfile[] = [];
        snap.forEach((d) => rows.push(d.data() as VolunteerProfile));
        rows.sort((a, b) => {
          const order = { pending: 0, approved: 1, suspended: 2, rejected: 3 };
          return order[a.status] - order[b.status];
        });
        setAdminVolunteers(rows);
      },
      (err) => {
        console.error('Admin volunteers listener error:', err);
      }
    );

    const unsubReports = onSnapshot(
      query(collection(db, 'reports'), limit(50)),
      (snap) => {
        const rows: SafetyReportDoc[] = [];
        snap.forEach((d) => rows.push({ id: d.id, ...(d.data() as Omit<SafetyReportDoc, 'id'>) }));
        rows.sort((a, b) => (a.status === 'open' ? -1 : b.status === 'open' ? 1 : 0));
        setAdminReports(rows);
      },
      (err) => {
        console.error('Admin reports listener error:', err);
      }
    );

    return () => {
      unsubVols();
      unsubReports();
    };
  }, [authReady, isAdmin]);

  const handleToggleLanguageChoice = (langName: string) => {
    setSelectedLangs((prev) => {
      if (prev.includes(langName)) {
        return prev.length > 1 ? prev.filter((l) => l !== langName) : prev;
      }
      if (prev.length >= 6) return prev;
      return [...prev, langName];
    });
  };

  const handleSignIn = async () => {
    unlockAudio();
    setSigningIn(true);
    setFormError(null);
    try {
      await signInWithGoogle();
    } catch {
      setFormError(
        isHi
          ? 'Google साइन-इन पूरा नहीं हुआ। कृपया फिर कोशिश करें।'
          : 'Google sign-in did not complete. Please try again.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified || !user.email) return;

    const cleanName = name.trim().slice(0, 80);
    if (!cleanName) {
      setFormError(isHi ? 'कृपया अपना नाम लिखें।' : 'Please enter your name.');
      return;
    }
    if (selectedLangs.length < 1) {
      setFormError(isHi ? 'कम से कम एक भाषा चुनें।' : 'Please choose at least one language.');
      return;
    }
    if (!agreed) {
      setFormError(
        isHi
          ? 'कृपया सुरक्षा और गोपनीयता नियमों से सहमत हों।'
          : 'Please agree to the safety and privacy rules.'
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);
    const ref = doc(db, 'volunteers', user.uid);

    try {
      if (volunteerProfile) {
        await updateDoc(ref, {
          name: cleanName,
          languages: selectedLangs,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          uid: user.uid,
          name: cleanName,
          email: user.email,
          languages: selectedLangs,
          agreedToSafety: true,
          status: 'pending',
          available: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setActionMessage(
        isHi ? 'आपका विवरण सहेजा गया।' : 'Your volunteer profile has been saved.'
      );
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `volunteers/${user.uid}`);
      } catch {
        setFormError(
          isHi
            ? 'विवरण सहेजने में समस्या आई। कृपया फिर कोशिश करें।'
            : 'Could not save your application right now. Please try again.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleAvailable = async () => {
    if (!user || !volunteerProfile || volunteerProfile.status !== 'approved') return;
    unlockAudio();
    setAvailabilityBusy(true);
    setActionMessage(null);
    const nextAvailable = !volunteerProfile.available;
    try {
      await updateDoc(doc(db, 'volunteers', user.uid), {
        available: nextAvailable,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `volunteers/${user.uid}`);
      } catch {
        setActionMessage(
          isHi
            ? 'उपलब्धता बदलने में समस्या आई।'
            : 'Could not update availability right now.'
        );
      }
    } finally {
      setAvailabilityBusy(false);
    }
  };

  const handleAcceptRequest = async (req: CallRequestDoc) => {
    if (!user || !volunteerProfile || volunteerProfile.status !== 'approved' || acceptBusyId) {
      return;
    }
    unlockAudio();
    setAcceptBusyId(req.id);
    setActionMessage(null);

    // Get microphone audio to speak to the blind/low-vision caller
    let localStream: MediaStream;
    try {
      localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    } catch {
      setActionMessage(
        isHi
          ? 'कॉल स्वीकार करने के लिए माइक्रोफ़ोन अनुमति दें।'
          : 'Please allow microphone permission to accept calls.'
      );
      setAcceptBusyId(null);
      return;
    }

    const volunteerPeerId = makePeerId();
    const peer = new Peer(volunteerPeerId);
    peerRef.current = peer;
    localStreamRef.current = localStream;

    peer.on('call', (incomingCall) => {
      mediaCallRef.current = incomingCall;
      incomingCall.answer(localStream);
      incomingCall.on('stream', (remoteStream) => {
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
          void remoteVideoRef.current.play().catch(() => {});
        }
        setCallConnected(true);
      });
      incomingCall.on('close', () => {
        cleanupVolunteerCall();
        setActiveCall(null);
        setActionMessage(isHi ? 'कॉल समाप्त हो गई।' : 'Call ended.');
      });
    });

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

    // Atomic single-winner transaction!
    const reqRef = doc(db, 'callRequests', req.id);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(reqRef);
        if (!snap.exists()) {
          throw new Error('gone');
        }
        const current = snap.data() as Omit<CallRequestDoc, 'id'>;
        if (current.status !== 'searching' || current.volunteerId !== '') {
          throw new Error('taken');
        }
        tx.update(reqRef, {
          status: 'accepted',
          volunteerId: user.uid,
          volunteerName: volunteerProfile.name.slice(0, 80),
          volunteerPeerId,
          acceptedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      setActiveCall({ ...req, status: 'accepted', volunteerId: user.uid, volunteerPeerId });

      unsubActiveReqRef.current = onSnapshot(reqRef, (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Omit<CallRequestDoc, 'id'>;
        if (data.status === 'ended' || data.status === 'cancelled' || data.status === 'expired') {
          cleanupVolunteerCall();
          setActiveCall(null);
          setActionMessage(isHi ? 'कॉल समाप्त हो गई।' : 'Call ended.');
        }
      });
    } catch (err) {
      cleanupVolunteerCall();
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'taken' || msg === 'gone') {
        setActionMessage(
          isHi
            ? 'किसी अन्य स्वयंसेवक ने यह अनुरोध पहले ही स्वीकार कर लिया है।'
            : 'Another volunteer already accepted this request.'
        );
      } else {
        setActionMessage(
          isHi
            ? 'कॉल स्वीकार नहीं हो सकी। कृपया सुनिश्चित करें कि Available चालू है।'
            : 'Could not accept this request. Please make sure Available is turned on.'
        );
      }
    } finally {
      setAcceptBusyId(null);
    }
  };

  const handleEndActiveCall = async () => {
    const reqId = activeCall?.id;
    const uid = user?.uid;
    cleanupVolunteerCall();
    setActiveCall(null);
    if (reqId && uid) {
      try {
        await updateDoc(doc(db, 'callRequests', reqId), {
          status: 'ended',
          endedBy: uid,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore if already ended
      }
    }
    setActionMessage(isHi ? 'कॉल समाप्त हो गई।' : 'Call ended.');
  };

  const handleToggleMute = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !muted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMuted(nextMuted);
  };

  const handleAdminVolunteerAction = async (
    targetUid: string,
    status: 'approved' | 'rejected' | 'suspended'
  ) => {
    try {
      await updateDoc(doc(db, 'volunteers', targetUid), {
        status,
        available: false,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `volunteers/${targetUid}`);
    }
  };

  const handleAdminMarkReportReviewed = async (reportId: string) => {
    try {
      await updateDoc(doc(db, 'reports', reportId), {
        status: 'reviewed',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-28 md:py-10 space-y-10">
      <header className="pb-6 border-b-2 border-slate-300 dark:border-slate-700">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white mb-3">
          {isHi ? 'स्वयंसेवक बनें' : 'Become a volunteer'}
        </h1>
        <p className="text-lg sm:text-xl text-slate-800 dark:text-slate-200 leading-relaxed max-w-2xl">
          {isHi
            ? 'भारत में दृष्टिहीन और कम रोशनी वाले लोगों की लाइव वीडियो कॉल से मदद करें। कोई भी कॉल रिकॉर्ड नहीं की जाती।'
            : 'Help blind and low-vision users in India through short live video calls. Calls are never recorded.'}
        </p>
      </header>

      {/* Sign in section */}
      {!authReady || volunteerLoading ? (
        <div className="flex items-center gap-3 text-slate-700 dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
          <span>{isHi ? 'लोड हो रहा है...' : 'Loading...'}</span>
        </div>
      ) : !user ? (
        <section className="rounded-2xl bg-white dark:bg-[#161b22] border border-slate-300 dark:border-slate-700 p-6 space-y-4">
          <h2 className="text-2xl font-bold text-slate-950 dark:text-white">
            {isHi ? 'शुरू करने के लिए साइन इन करें' : 'Sign in to continue'}
          </h2>
          <p className="text-base text-slate-800 dark:text-slate-200 max-w-xl">
            {isHi
              ? 'सुरक्षा और एडमिन अनुमोदन के लिए स्वयंसेवक को Google खाते से साइन इन करना आवश्यक है।'
              : 'Volunteers sign in with Google so every application can be safely reviewed and approved by the admin.'}
          </p>
          {formError && (
            <p role="alert" className="text-sm font-bold text-red-800 dark:text-red-300">
              {formError}
            </p>
          )}
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void handleSignIn()}
            className="min-h-[52px] px-6 rounded-xl bg-[#0B4DA2] dark:bg-[#FFD12E] text-white dark:text-slate-950 text-base font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            {signingIn && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
            <span>{isHi ? 'Google से साइन इन करें' : 'Sign in with Google'}</span>
          </button>
        </section>
      ) : (
        <div className="space-y-8">
          {/* Signed-in account bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-slate-300 dark:border-slate-700">
            <div className="text-sm sm:text-base text-slate-800 dark:text-slate-200">
              <span className="font-bold text-slate-950 dark:text-white">
                {user.displayName || user.email}
              </span>
              <span aria-hidden="true"> · </span>
              <span>{user.email}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                cleanupVolunteerCall();
                void signOutUser();
              }}
              className="min-h-[40px] px-3.5 rounded-lg bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border border-slate-400 dark:border-slate-600 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isHi ? 'साइन आउट' : 'Sign out'}</span>
            </button>
          </div>

          {actionMessage && (
            <p
              role="status"
              aria-live="polite"
              className="rounded-xl bg-white dark:bg-[#161b22] border-2 border-[#0B4DA2] dark:border-[#FFD12E] p-4 text-base font-bold text-slate-950 dark:text-white"
            >
              {actionMessage}
            </p>
          )}

          {/* Active call video window for volunteer */}
          {activeCall && (
            <section
              aria-label={isHi ? 'सक्रिय कॉल' : 'Active call'}
              className="rounded-2xl bg-white dark:bg-[#161b22] border-2 border-[#0C5E44] dark:border-[#6EE7B7] p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-2xl font-bold text-slate-950 dark:text-white">
                  {callConnected
                    ? isHi
                      ? `कनेक्ट हो गया — ${activeCall.callerName}`
                      : `Connected — ${activeCall.callerName}`
                    : isHi
                      ? `कनेक्ट हो रहे हैं — ${activeCall.callerName}...`
                      : `Connecting — ${activeCall.callerName}...`}
                </h2>
                <span className="text-sm font-bold text-[#0C5E44] dark:text-[#6EE7B7] flex items-center gap-1">
                  <Video className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isHi ? 'रिकॉर्ड नहीं' : 'Not recorded'}</span>
                </span>
              </div>

              <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-slate-950">
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="min-h-[48px] px-4 rounded-xl bg-slate-100 dark:bg-[#212832] text-slate-950 dark:text-white border border-slate-400 dark:border-slate-600 text-base font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  {muted ? (
                    <>
                      <MicOff className="w-5 h-5" aria-hidden="true" />
                      <span>{isHi ? 'माइक चालू करें' : 'Unmute'}</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-5 h-5" aria-hidden="true" />
                      <span>{isHi ? 'माइक बंद करें' : 'Mute'}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleEndActiveCall()}
                  className="min-h-[48px] px-5 rounded-xl bg-red-800 text-white text-base font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <PhoneOff className="w-5 h-5" aria-hidden="true" />
                  <span>{isHi ? 'कॉल समाप्त करें' : 'End call'}</span>
                </button>
              </div>
            </section>
          )}

          {/* Approved Volunteer Dashboard */}
          {volunteerProfile?.status === 'approved' && (
            <section className="space-y-6">
              <div className="rounded-2xl bg-white dark:bg-[#161b22] border-2 border-[#0C5E44] dark:border-[#6EE7B7] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-950 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="w-6 h-6 text-[#0C5E44] dark:text-[#6EE7B7]" aria-hidden="true" />
                    <span>{isHi ? 'अनुमोदित स्वयंसेवक' : 'Approved volunteer'}</span>
                  </h2>
                  <p className="text-base text-slate-700 dark:text-slate-300 mt-1">
                    {volunteerProfile.available
                      ? isHi
                        ? 'आप उपलब्ध हैं। कॉल आने के लिए इस पेज को खुला रखें।'
                        : 'You are Available. Keep this page open to receive live requests.'
                      : isHi
                        ? 'आने वाली कॉल देखने और सुनने के लिए Available चालू करें।'
                        : 'Turn on Available to see and hear incoming help requests.'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={availabilityBusy}
                  aria-pressed={volunteerProfile.available}
                  onClick={() => void handleToggleAvailable()}
                  className={`min-h-[56px] px-6 rounded-xl text-lg font-bold whitespace-nowrap cursor-pointer shrink-0 ${
                    volunteerProfile.available
                      ? 'bg-[#0C5E44] dark:bg-[#127A59] text-white'
                      : 'bg-slate-200 dark:bg-[#212832] text-slate-950 dark:text-white border-2 border-slate-500'
                  }`}
                >
                  {isHi
                    ? volunteerProfile.available
                      ? 'Available: चालू'
                      : 'Available: बंद'
                    : volunteerProfile.available
                      ? 'Available: On'
                      : 'Available: Off'}
                </button>
              </div>

              {/* Incoming Requests List */}
              {volunteerProfile.available && !activeCall && (
                <section aria-labelledby="incoming-requests-heading" className="space-y-4">
                  <h2
                    id="incoming-requests-heading"
                    className="text-2xl font-bold text-slate-950 dark:text-white"
                  >
                    {isHi ? 'आने वाले अनुरोध' : 'Incoming requests'}
                  </h2>

                  {incomingRequests.length === 0 ? (
                    <p className="text-base text-slate-700 dark:text-slate-300 py-4 border-y border-slate-300 dark:border-slate-700">
                      {isHi
                        ? 'अभी कोई नया अनुरोध नहीं है।'
                        : 'No incoming requests right now.'}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {incomingRequests.map((req) => (
                        <div
                          key={req.id}
                          className="rounded-2xl bg-white dark:bg-[#161b22] border-2 border-[#0B4DA2] dark:border-[#FFD12E] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div>
                            <p className="text-xl font-bold text-slate-950 dark:text-white">
                              {req.callerName}
                            </p>
                            <p className="text-sm text-slate-700 dark:text-slate-300 mt-0.5">
                              {req.language === 'hi' ? 'Hindi' : 'English'} ·{' '}
                              {isHi ? 'लाइव मदद चाहिए' : 'Needs live help'}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={acceptBusyId !== null}
                            onClick={() => void handleAcceptRequest(req)}
                            className="min-h-[52px] px-6 rounded-xl bg-[#0C5E44] dark:bg-[#FFD12E] text-white dark:text-slate-950 text-base font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                          >
                            {acceptBusyId === req.id ? (
                              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Phone className="w-5 h-5 shrink-0" aria-hidden="true" />
                            )}
                            <span>{isHi ? 'स्वीकार करें' : 'Accept'}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </section>
          )}

          {/* Pending / Rejected / Suspended status */}
          {volunteerProfile?.status === 'pending' && (
            <section className="rounded-2xl bg-[#FFF6D6] dark:bg-[#2a230b] border-2 border-[#C79200] dark:border-[#FFD12E] p-5 sm:p-6">
              <h2 className="text-2xl font-bold text-slate-950 dark:text-white mb-2">
                {isHi ? 'अनुमोदन लंबित है' : 'Application pending approval'}
              </h2>
              <p className="text-base text-slate-900 dark:text-slate-100 leading-relaxed">
                {isHi
                  ? 'आपका आवेदन एडमिन की मंजूरी की प्रतीक्षा कर रहा है। मंजूरी मिलते ही आपको Available बटन और आने वाले अनुरोध दिखाई देंगे।'
                  : 'Your volunteer application is waiting for admin approval. Once approved, you will see the Available switch and incoming requests here.'}
              </p>
            </section>
          )}

          {(volunteerProfile?.status === 'rejected' ||
            volunteerProfile?.status === 'suspended') && (
            <section className="rounded-2xl bg-red-50 dark:bg-[#2a1215] border-2 border-red-700 dark:border-red-400 p-5 sm:p-6">
              <h2 className="text-2xl font-bold text-slate-950 dark:text-white mb-2">
                {volunteerProfile.status === 'suspended'
                  ? isHi
                    ? 'खाता निलंबित है'
                    : 'Volunteer account suspended'
                  : isHi
                    ? 'आवेदन स्वीकृत नहीं हुआ'
                    : 'Application not approved'}
              </h2>
              <p className="text-base text-slate-900 dark:text-slate-100">
                {isHi
                  ? 'अभी आप कॉल स्वीकार नहीं कर सकते। किसी प्रश्न के लिए एडमिन से संपर्क करें।'
                  : 'You cannot accept calls right now. Please contact the admin if you believe this is a mistake.'}
              </p>
            </section>
          )}

          {/* Registration / Profile Form */}
          {!volunteerProfile && (
            <form
              onSubmit={(e) => void handleRegister(e)}
              className="rounded-2xl bg-white dark:bg-[#161b22] border border-slate-300 dark:border-slate-700 p-6 space-y-5"
            >
              <h2 className="text-2xl font-bold text-slate-950 dark:text-white">
                {isHi ? 'स्वयंसेवक आवेदन' : 'Volunteer application'}
              </h2>

              <div>
                <label
                  htmlFor="vol-name"
                  className="block text-sm font-bold text-slate-950 dark:text-white mb-1.5"
                >
                  {isHi ? 'पूरा नाम' : 'Full name'}
                </label>
                <input
                  id="vol-name"
                  type="text"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-[#0d1117] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-base"
                />
              </div>

              <div>
                <span className="block text-sm font-bold text-slate-950 dark:text-white mb-2">
                  {isHi ? 'आप कौन सी भाषाएं बोलते हैं?' : 'Languages you speak'}
                </span>
                <div className="flex flex-wrap gap-2">
                  {ALLOWED_VOLUNTEER_LANGUAGES.map((langName) => {
                    const active = selectedLangs.includes(langName);
                    return (
                      <button
                        key={langName}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleToggleLanguageChoice(langName)}
                        className={`min-h-[42px] px-3.5 rounded-lg text-sm font-bold border cursor-pointer ${
                          active
                            ? 'bg-[#0B4DA2] dark:bg-[#FFD12E] text-white dark:text-slate-950 border-transparent'
                            : 'bg-white dark:bg-[#0d1117] text-slate-900 dark:text-slate-100 border-slate-400 dark:border-slate-600'
                        }`}
                      >
                        {active && <Check className="inline w-4 h-4 mr-1" aria-hidden="true" />}
                        {langName}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-1 w-5 h-5 shrink-0 accent-[#0B4DA2]"
                />
                <span className="text-sm sm:text-base text-slate-800 dark:text-slate-200 leading-relaxed">
                  {isHi
                    ? 'मैं सुरक्षा और गोपनीयता नियमों से सहमत हूँ: कॉल रिकॉर्ड या स्क्रीनशॉट नहीं लूँगा/लूँगी, दवाई की खुराक की सलाह नहीं दूँगा/दूँगी और सम्मानपूर्वक बात करूँगा/करूँगी।'
                    : 'I agree to the safety and privacy rules: I will never record calls or take screenshots, never give medical or dosage advice, and always speak respectfully while protecting caller privacy.'}
                </span>
              </label>

              {formError && (
                <p role="alert" className="text-sm font-bold text-red-800 dark:text-red-300">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[52px] px-6 rounded-xl bg-[#0B4DA2] dark:bg-[#FFD12E] text-white dark:text-slate-950 text-base font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
                <span>{isHi ? 'आवेदन जमा करें' : 'Submit application'}</span>
              </button>
            </form>
          )}

          {/* Admin Review Panel (only visible to verified admin) */}
          {isAdmin && (
            <section
              aria-labelledby="admin-panel-heading"
              className="pt-8 border-t-2 border-slate-300 dark:border-slate-700 space-y-8"
            >
              <div>
                <h2
                  id="admin-panel-heading"
                  className="text-2xl font-bold text-slate-950 dark:text-white mb-4"
                >
                  {isHi ? 'एडमिन: स्वयंसेवक समीक्षा' : 'Admin: volunteer approvals'}
                </h2>
                {adminVolunteers.length === 0 ? (
                  <p className="text-base text-slate-700 dark:text-slate-300">
                    {isHi ? 'अभी कोई स्वयंसेवक आवेदन नहीं है।' : 'No volunteer applications yet.'}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-300 dark:divide-slate-700 border-y border-slate-300 dark:border-slate-700">
                    {adminVolunteers.map((v) => (
                      <div
                        key={v.uid}
                        className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div>
                          <p className="text-lg font-bold text-slate-950 dark:text-white">
                            {v.name} ·{' '}
                            <span className="font-normal text-base text-slate-700 dark:text-slate-300">
                              {v.status}
                            </span>
                          </p>
                          <p className="text-sm text-slate-700 dark:text-slate-300">
                            {v.email} · {v.languages.join(', ')}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {v.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => void handleAdminVolunteerAction(v.uid, 'approved')}
                              className="min-h-[40px] px-3.5 rounded-lg bg-[#0C5E44] text-white text-sm font-bold cursor-pointer"
                            >
                              {isHi ? 'मंज़ूर करें' : 'Approve'}
                            </button>
                          )}
                          {v.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => void handleAdminVolunteerAction(v.uid, 'rejected')}
                              className="min-h-[40px] px-3.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-950 dark:text-white text-sm font-bold cursor-pointer"
                            >
                              {isHi ? 'अस्वीकार' : 'Reject'}
                            </button>
                          )}
                          {v.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() => void handleAdminVolunteerAction(v.uid, 'suspended')}
                              className="min-h-[40px] px-3.5 rounded-lg bg-red-800 text-white text-sm font-bold cursor-pointer"
                            >
                              {isHi ? 'निलंबित करें' : 'Suspend'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h2 className="text-2xl font-bold text-slate-950 dark:text-white mb-4">
                  {isHi ? 'एडमिन: सुरक्षा रिपोर्ट' : 'Admin: safety reports'}
                </h2>
                {adminReports.length === 0 ? (
                  <p className="text-base text-slate-700 dark:text-slate-300">
                    {isHi ? 'अभी कोई सुरक्षा रिपोर्ट नहीं है।' : 'No safety reports submitted.'}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-300 dark:divide-slate-700 border-y border-slate-300 dark:border-slate-700">
                    {adminReports.map((r) => (
                      <div
                        key={r.id}
                        className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div>
                          <p className="text-lg font-bold text-slate-950 dark:text-white">
                            {r.reportedVolunteerName} · {r.reason.replace('_', ' ')} · {r.status}
                          </p>
                          {r.details && (
                            <p className="text-sm text-slate-800 dark:text-slate-200 mt-1">
                              {r.details}
                            </p>
                          )}
                        </div>
                        {r.status === 'open' && (
                          <button
                            type="button"
                            onClick={() => void handleAdminMarkReportReviewed(r.id)}
                            className="min-h-[40px] px-3.5 rounded-lg bg-slate-950 dark:bg-[#FFD12E] text-white dark:text-slate-950 text-sm font-bold cursor-pointer shrink-0"
                          >
                            {isHi ? 'जांच पूर्ण' : 'Mark reviewed'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
