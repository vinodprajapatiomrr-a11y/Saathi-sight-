import {
  AlertCircle,
  Banknote,
  Camera,
  CameraOff,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  FileText,
  FileUp,
  Flashlight,
  FlashlightOff,
  HelpCircle,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  Phone,
  Pill,
  Play,
  Receipt,
  RefreshCw,
  ScanLine,
  Search,
  Share2,
  Shirt,
  Siren,
  Square,
  SwitchCamera,
  Upload,
  Users,
  Volume2,
} from 'lucide-react';
import { ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';
import { AskPhotoModal } from '../components/AskPhotoModal';
import { DocumentReaderModal } from '../components/DocumentReaderModal';
import { FindObjectModal } from '../components/FindObjectModal';
import { HelperModal } from '../components/HelperModal';
import { NightTravelModal } from '../components/NightTravelModal';
import { VolunteerCallModal } from '../components/VolunteerCallModal';
import { CopyBundle } from '../i18n';
import { HelperContact, ScanCategory, ScanResult, TextSize, UserPreferences } from '../types';
import { captureVideoFrame, CapturedImage, processUploadedFile } from '../utils/imageCapture';
import {
  isSpeechSupported,
  playSpeech,
  stopSpeaking,
  triggerFeedback,
  unlockAudio,
  vibrate,
} from '../utils/speech';
import {
  blobToBase64,
  detectVoiceCommand,
  getSpeechRecognitionCtor,
  pickAudioMimeType,
  SpeechRecognitionEventLike,
  SpeechRecognitionLike,
} from '../utils/voiceCommands';

function isNightHoursNow(): boolean {
  const hour = new Date().getHours();
  return hour >= 20 || hour < 6;
}

interface HomePageProps {
  copy: CopyBundle;
  prefs: UserPreferences;
  helper: HelperContact | null;
  driver: HelperContact | null;
  familyContact: HelperContact | null;
  tutorialOpen?: boolean;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onSaveHelper: (contact: HelperContact) => void;
  onRemoveHelper: () => void;
  onSaveDriver: (contact: HelperContact) => void;
  onRemoveDriver: () => void;
  onSaveFamilyContact: (contact: HelperContact) => void;
  onRemoveFamilyContact: () => void;
}

type CameraStatus = 'starting' | 'active' | 'paused' | 'denied' | 'unsupported';
type FacingMode = 'environment' | 'user';

interface TorchCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
}

interface TorchConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
}

const TEXT_SIZE_CLASSES: Record<TextSize, string> = {
  normal: 'text-[17px] leading-[1.6]',
  large: 'text-[21px] leading-[1.55]',
  xlarge: 'text-[25px] leading-[1.45]',
};

const SPEED_OPTIONS = [
  { value: 0.85, label: '0.85×' },
  { value: 1.0, label: '1.0×' },
  { value: 1.2, label: '1.2×' },
];

const CATEGORY_STYLE_MAP: Record<
  ScanCategory,
  { Icon: typeof Pill; headerClass: string; borderClass: string }
> = {
  medicine: {
    Icon: Pill,
    headerClass: 'text-[#8A1C1C] dark:text-[#FF9E9E]',
    borderClass: 'border-red-700 dark:border-red-400',
  },
  money: {
    Icon: Banknote,
    headerClass: 'text-[#7A5700] dark:text-[#FFD12E]',
    borderClass: 'border-[#C79200] dark:border-[#FFD12E]',
  },
  document: {
    Icon: FileText,
    headerClass: 'text-[#0C5E44] dark:text-[#6EE7B7]',
    borderClass: 'border-[#0C5E44] dark:border-[#6EE7B7]',
  },
  other: {
    Icon: Eye,
    headerClass: 'text-[#0B4DA2] dark:text-[#7FB3FF]',
    borderClass: 'border-[#0B4DA2] dark:border-[#7FB3FF]',
  },
  unsure: {
    Icon: HelpCircle,
    headerClass: 'text-slate-900 dark:text-[#FFD12E]',
    borderClass: 'border-slate-500 dark:border-[#FFD12E]',
  },
};

export function HomePage({
  copy,
  prefs,
  helper,
  driver,
  familyContact,
  tutorialOpen = false,
  onUpdatePrefs,
  onSaveHelper,
  onRemoveHelper,
  onSaveDriver,
  onRemoveDriver,
  onSaveFamilyContact,
  onRemoveFamilyContact,
}: HomePageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastImageRef = useRef<CapturedImage | null>(null);

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('starting');
  const [facingMode, setFacingMode] = useState<FacingMode>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);

  const [uploadedImage, setUploadedImage] = useState<CapturedImage | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isFinding, setIsFinding] = useState(false);
  const [liveSearchActive, setLiveSearchActive] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [helperOpen, setHelperOpen] = useState(false);
  const [volunteerCallOpen, setVolunteerCallOpen] = useState(false);
  const [findModalOpen, setFindModalOpen] = useState(false);
  const [askPhotoOpen, setAskPhotoOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [nightTravelOpen, setNightTravelOpen] = useState(false);
  const [isNightTime, setIsNightTime] = useState<boolean>(() => isNightHoursNow());
  const [lastFindQuery, setLastFindQuery] = useState('');
  const [vibrationNote, setVibrationNote] = useState<string | null>(null);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceProcessing, setVoiceProcessing] = useState(false);
  const uploadDocBtnRef = useRef<HTMLButtonElement | null>(null);

  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceRecognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceDiscardRef = useRef(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setIsNightTime(isNightHoursNow());
    }, 60000);
    return () => window.clearInterval(id);
  }, []);
  const lastActionRef = useRef<'scan' | 'find'>('scan');
  const liveSearchTimerRef = useRef<number | null>(null);
  const liveSearchActiveRef = useRef(false);
  const liveSearchCountRef = useRef(0);
  const cameraStatusRef = useRef<CameraStatus>('starting');
  const isSpeakingRef = useRef(false);

  const stopLiveSearch = useCallback(() => {
    liveSearchActiveRef.current = false;
    setLiveSearchActive(false);
    if (liveSearchTimerRef.current !== null) {
      window.clearTimeout(liveSearchTimerRef.current);
      liveSearchTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    cameraStatusRef.current = cameraStatus;
    if (cameraStatus !== 'active') {
      stopLiveSearch();
    }
  }, [cameraStatus, stopLiveSearch]);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking || isLoadingAudio;
  }, [isLoadingAudio, isSpeaking]);

  const audioUrlsRef = useRef<string[]>([]);

  const trackAudioUrl = useCallback((url?: string) => {
    if (!url || audioUrlsRef.current.includes(url)) return;
    audioUrlsRef.current.push(url);
    if (audioUrlsRef.current.length > 5) {
      const oldest = audioUrlsRef.current.shift();
      if (oldest) URL.revokeObjectURL(oldest);
    }
  }, []);

  useEffect(() => {
    return () => {
      audioUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      audioUrlsRef.current = [];
    };
  }, []);

  const speechAvailable = isSpeechSupported();
  const shareAvailable =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const stopStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const startCamera = useCallback(
    async (requestedFacing: FacingMode) => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraStatus('unsupported');
        return;
      }

      stopStream();
      setCameraStatus('starting');
      setErrorMessage(null);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
        });

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {
            // Autoplay fallback handled by muted + playsInline
          });
        }

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          try {
            const caps = videoTrack.getCapabilities() as TorchCapabilities;
            setTorchSupported(Boolean(caps.torch));
          } catch {
            setTorchSupported(false);
          }
        }

        if (navigator.mediaDevices.enumerateDevices) {
          try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const videoInputs = devices.filter((d) => d.kind === 'videoinput');
            setCanSwitchCamera(videoInputs.length > 1);
          } catch {
            setCanSwitchCamera(false);
          }
        }

        setUploadedImage(null);
        setCameraStatus('active');
      } catch (err: unknown) {
        const name =
          typeof err === 'object' && err !== null && 'name' in err
            ? String((err as { name?: unknown }).name)
            : '';

        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraStatus('denied');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraStatus('unsupported');
        } else {
          setCameraStatus('paused');
        }
      }
    },
    [stopStream]
  );

  // Start rear camera on mount so users reach live view & Scan button right away
  useEffect(() => {
    void startCamera('environment');
    return () => {
      stopLiveSearch();
      stopStream();
      stopSpeaking();
      if (voiceTimerRef.current !== null) window.clearTimeout(voiceTimerRef.current);
      if (voiceStreamRef.current) {
        voiceStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      try {
        voiceRecognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [startCamera, stopLiveSearch, stopStream]);

  useEffect(() => {
    if (cameraStatus === 'active' && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        void videoRef.current.play().catch(() => {});
      }
    }
  }, [cameraStatus]);

  const handlePauseResume = useCallback(() => {
    vibrate(25);
    if (cameraStatus === 'active') {
      stopStream();
      setCameraStatus('paused');
    } else {
      void startCamera(facingMode);
    }
  }, [cameraStatus, facingMode, startCamera, stopStream]);

  const handleSwitchCamera = useCallback(() => {
    vibrate(25);
    const next: FacingMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    void startCamera(next);
  }, [facingMode, startCamera]);

  const handleToggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as TorchConstraintSet],
      });
      setTorchOn(next);
      vibrate(20);
    } catch {
      setTorchSupported(false);
    }
  }, [torchOn, torchSupported]);

  const handleUploadTrigger = useCallback(() => {
    unlockAudio();
    vibrate(20);
    fileInputRef.current?.click();
  }, []);

  const speakMessage = useCallback(
    async (text: string, cachedUrl?: string, matchSpokenText?: boolean) => {
      if (!text.trim()) return;
      setAudioBlocked(false);
      const outcome = await playSpeech({
        text,
        language: prefs.language,
        rate: prefs.speechRate,
        cachedAudioUrl: cachedUrl,
        onLoadingChange: setIsLoadingAudio,
        onStart: () => {
          setAudioBlocked(false);
          setIsSpeaking(true);
        },
        onEnd: () => setIsSpeaking(false),
      });

      if (outcome.audioUrl) {
        trackAudioUrl(outcome.audioUrl);
        if (matchSpokenText) {
          setResult((prev) =>
            prev && prev.spokenText === text ? { ...prev, audioUrl: outcome.audioUrl } : prev
          );
        }
      }
      if (outcome.blocked) {
        setAudioBlocked(true);
      }
    },
    [prefs.language, prefs.speechRate, trackAudioUrl]
  );

  const handleFileSelected = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      try {
        const processed = await processUploadedFile(file);
        stopStream();
        setUploadedImage(processed);
        setCameraStatus('paused');
        setErrorMessage(null);
        setAnnouncement(copy.home.uploadedPhotoLabel);
        if (prefs.autoSpeak) {
          void speakMessage(copy.home.uploadedPhotoLabel);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not open this image.';
        setErrorMessage(msg);
        setAnnouncement(msg);
      }
    },
    [copy.home.uploadedPhotoLabel, prefs.autoSpeak, speakMessage, stopStream]
  );

  const handleClearUploaded = useCallback(() => {
    vibrate(20);
    setUploadedImage(null);
    void startCamera(facingMode);
  }, [facingMode, startCamera]);

  const runScan = useCallback(
    async (retryImage?: CapturedImage | null, mode: 'auto' | 'color' | 'bill' = 'auto') => {
      if (isScanning || isFinding) return;
      stopLiveSearch();
      lastActionRef.current = 'scan';
      unlockAudio();
      stopSpeaking();
      setIsSpeaking(false);
      setIsLoadingAudio(false);
      setAudioBlocked(false);
      setErrorMessage(null);
      setCopied(false);

      let frame: CapturedImage | null = retryImage ?? uploadedImage;
      if (!frame && cameraStatus === 'active' && videoRef.current) {
        frame = captureVideoFrame(videoRef.current);
      }

      if (!frame) {
        triggerFeedback('error');
        const promptMsg =
          prefs.language === 'hi'
            ? 'पहले कैमरा चालू करें या फोटो अपलोड करें।'
            : 'Please start the camera or upload a photo first.';
        setErrorMessage(promptMsg);
        setAnnouncement(promptMsg);
        if (prefs.autoSpeak) {
          void speakMessage(promptMsg);
        }
        return;
      }

      lastImageRef.current = frame;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        triggerFeedback('error');
        const offlineMsg = copy.home.offlineError;
        setErrorMessage(offlineMsg);
        setAnnouncement(offlineMsg);
        if (prefs.autoSpeak) {
          void speakMessage(offlineMsg);
        }
        return;
      }

      triggerFeedback('photoTaken');
      setIsScanning(true);
      setAnnouncement(copy.home.scanningAnnouncement);

      const fetchController = new AbortController();
      const timeoutId = window.setTimeout(() => fetchController.abort(), 20000);

      try {
        const response = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            language: prefs.language,
            mode,
            mimeType: frame.mimeType,
            imageBase64: frame.base64,
          }),
          signal: fetchController.signal,
        });
        window.clearTimeout(timeoutId);

        const data = (await response.json().catch(() => ({}))) as {
          category?: ScanCategory;
          detectedType?: 'general' | 'clothes' | 'bill';
          categoryLabel?: string;
          text?: string;
          spokenText?: string;
          error?: string;
        };

        if (!response.ok || !data.text || !data.category) {
          const fallbackError =
            prefs.language === 'hi'
              ? 'फोटो स्कैन करने में समस्या आई। कृपया फिर कोशिश करें।'
              : 'Could not scan the photo right now. Please try again.';
          throw new Error(data.error || fallbackError);
        }

        const spoken = data.spokenText || `${data.categoryLabel || ''}. ${data.text}`;
        const nextResult: ScanResult = {
          category: data.category,
          detectedType: data.detectedType,
          categoryLabel: data.categoryLabel || copy.home.categories[data.category],
          text: data.text,
          spokenText: spoken,
          language: prefs.language,
          timestamp: Date.now(),
          previewDataUrl: frame.dataUrl,
          kind: 'scan',
        };

        setResult(nextResult);
        setAnnouncement(spoken);
        triggerFeedback('resultReady');

        if (prefs.autoSpeak) {
          void speakMessage(spoken, undefined, true);
        }
      } catch (err) {
        window.clearTimeout(timeoutId);
        triggerFeedback('error');
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        const isTimeout =
          typeof err === 'object' &&
          err !== null &&
          'name' in err &&
          String((err as { name?: unknown }).name) === 'AbortError';
        const msg = isOffline
          ? copy.home.offlineError
          : isTimeout
            ? copy.home.timeoutError
            : err instanceof Error
              ? err.message
              : prefs.language === 'hi'
                ? 'नेटवर्क या सर्वर समस्या आई। कृपया फिर कोशिश करें।'
                : 'A connection problem occurred. Please try again.';
        setErrorMessage(msg);
        setAnnouncement(msg);
        if (prefs.autoSpeak) {
          void speakMessage(msg);
        }
      } finally {
        setIsScanning(false);
      }
    },
    [
      cameraStatus,
      copy.home.categories,
      copy.home.offlineError,
      copy.home.scanningAnnouncement,
      copy.home.timeoutError,
      isFinding,
      isScanning,
      prefs.autoSpeak,
      prefs.language,
      speakMessage,
      uploadedImage,
    ]
  );

  const runFindObject = useCallback(
    async (
      rawName: string,
      retryImage?: CapturedImage | null,
      fromLiveSweep = false
    ): Promise<boolean> => {
      const objectName = rawName.trim();
      if (!objectName || isScanning || isFinding) return false;

      if (!fromLiveSweep) {
        stopLiveSearch();
        unlockAudio();
        stopSpeaking();
        setIsSpeaking(false);
        setIsLoadingAudio(false);
        setAudioBlocked(false);
      }

      lastActionRef.current = 'find';
      setLastFindQuery(objectName);
      setFindModalOpen(false);
      setErrorMessage(null);
      setCopied(false);

      let frame: CapturedImage | null = retryImage ?? uploadedImage;
      if (!frame && cameraStatusRef.current === 'active' && videoRef.current) {
        frame = captureVideoFrame(videoRef.current);
      }

      if (!frame) {
        stopLiveSearch();
        triggerFeedback('error');
        const promptMsg =
          prefs.language === 'hi'
            ? 'पहले कैमरा चालू करें या फोटो अपलोड करें।'
            : 'Please start the camera or upload a photo first.';
        setErrorMessage(promptMsg);
        setAnnouncement(promptMsg);
        if (prefs.autoSpeak) {
          void speakMessage(promptMsg);
        }
        return false;
      }

      lastImageRef.current = frame;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        stopLiveSearch();
        triggerFeedback('error');
        const offlineMsg = copy.home.offlineError;
        setErrorMessage(offlineMsg);
        setAnnouncement(offlineMsg);
        if (prefs.autoSpeak) {
          void speakMessage(offlineMsg);
        }
        return false;
      }

      if (fromLiveSweep) {
        vibrate(40);
      } else {
        triggerFeedback('photoTaken');
      }
      setIsFinding(true);
      if (!fromLiveSweep) {
        setAnnouncement(copy.home.findObjectSearchingAnnouncement);
      }

      const fetchController = new AbortController();
      const timeoutId = window.setTimeout(() => fetchController.abort(), 20000);

      try {
        const response = await fetch('/api/find-object', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            language: prefs.language,
            objectName,
            mimeType: frame.mimeType,
            imageBase64: frame.base64,
          }),
          signal: fetchController.signal,
        });
        window.clearTimeout(timeoutId);

        const data = (await response.json().catch(() => ({}))) as {
          found?: boolean;
          categoryLabel?: string;
          text?: string;
          spokenText?: string;
          error?: string;
        };

        if (!response.ok || !data.text) {
          const fallbackError =
            prefs.language === 'hi'
              ? 'वस्तु खोजने में समस्या आई। कृपया फिर कोशिश करें।'
              : 'Could not look for the object right now. Please try again.';
          throw new Error(data.error || fallbackError);
        }

        const spoken = data.spokenText || data.text;
        const found = Boolean(data.found);
        const nextResult: ScanResult = {
          category: 'other',
          categoryLabel: data.categoryLabel || objectName,
          text: data.text,
          spokenText: spoken,
          language: prefs.language,
          timestamp: Date.now(),
          previewDataUrl: frame.dataUrl,
          kind: 'find',
          targetObject: objectName,
          findFound: found,
        };

        setResult(nextResult);
        setAnnouncement(spoken);

        if (found) {
          stopLiveSearch();
          triggerFeedback('resultReady');
          if (prefs.autoSpeak) {
            void speakMessage(spoken, undefined, true);
          }
          return true;
        }

        if (fromLiveSweep) {
          vibrate(60);
        } else {
          triggerFeedback('resultReady');
        }

        if (prefs.autoSpeak && (!fromLiveSweep || !isSpeakingRef.current)) {
          void speakMessage(spoken, undefined, true);
        }
        return false;
      } catch (err) {
        window.clearTimeout(timeoutId);
        stopLiveSearch();
        triggerFeedback('error');
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        const isTimeout =
          typeof err === 'object' &&
          err !== null &&
          'name' in err &&
          String((err as { name?: unknown }).name) === 'AbortError';
        const msg = isOffline
          ? copy.home.offlineError
          : isTimeout
            ? copy.home.timeoutError
            : err instanceof Error
              ? err.message
              : prefs.language === 'hi'
                ? 'नेटवर्क या सर्वर समस्या आई। कृपया फिर कोशिश करें।'
                : 'A connection problem occurred. Please try again.';
        setErrorMessage(msg);
        setAnnouncement(msg);
        if (prefs.autoSpeak) {
          void speakMessage(msg);
        }
        return false;
      } finally {
        setIsFinding(false);
      }
    },
    [
      copy.home.findObjectSearchingAnnouncement,
      copy.home.offlineError,
      copy.home.timeoutError,
      isFinding,
      isScanning,
      prefs.autoSpeak,
      prefs.language,
      speakMessage,
      stopLiveSearch,
      uploadedImage,
    ]
  );

  const startLiveSearch = useCallback(
    (objectName: string) => {
      const target = objectName.trim();
      if (!target || uploadedImage || cameraStatusRef.current !== 'active') return;
      unlockAudio();
      stopLiveSearch();
      liveSearchActiveRef.current = true;
      liveSearchCountRef.current = 0;
      setLiveSearchActive(true);
      setAnnouncement(copy.home.liveSearchStatus);

      const scheduleNext = () => {
        if (!liveSearchActiveRef.current || cameraStatusRef.current !== 'active') {
          stopLiveSearch();
          return;
        }
        if (liveSearchCountRef.current >= 8) {
          stopLiveSearch();
          const msg = copy.home.liveSearchLimitReached;
          setAnnouncement(msg);
          if (prefs.autoSpeak) {
            void speakMessage(msg);
          }
          return;
        }
        liveSearchTimerRef.current = window.setTimeout(async () => {
          if (!liveSearchActiveRef.current || cameraStatusRef.current !== 'active') {
            stopLiveSearch();
            return;
          }
          liveSearchCountRef.current += 1;
          const found = await runFindObject(target, null, true);
          if (!found && liveSearchActiveRef.current) {
            scheduleNext();
          }
        }, 3500);
      };

      void (async () => {
        liveSearchCountRef.current = 1;
        const found = await runFindObject(target, null, false);
        if (!found && liveSearchActiveRef.current) {
          scheduleNext();
        }
      })();
    },
    [
      copy.home.liveSearchLimitReached,
      copy.home.liveSearchStatus,
      prefs.autoSpeak,
      runFindObject,
      speakMessage,
      stopLiveSearch,
      uploadedImage,
    ]
  );

  const guideToUploadDocument = useCallback(() => {
    setMoreOpen(true);
    setAnnouncement(copy.home.uploadDocGuideSpoken);
    if (prefs.autoSpeak) {
      void speakMessage(copy.home.uploadDocGuideSpoken);
    }
    window.setTimeout(() => {
      uploadDocBtnRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      uploadDocBtnRef.current?.focus();
    }, 80);
  }, [copy.home.uploadDocGuideSpoken, prefs.autoSpeak, speakMessage]);

  const dispatchVoiceCommand = useCallback(
    (spokenText: string) => {
      const cmd = detectVoiceCommand(spokenText);
      if (cmd.kind === 'color') {
        void runScan(null, 'color');
      } else if (cmd.kind === 'bill') {
        void runScan(null, 'bill');
      } else if (cmd.kind === 'uploadDoc') {
        guideToUploadDocument();
      } else if (cmd.kind === 'scan') {
        void runScan(null, 'auto');
      } else {
        void runFindObject(cmd.query);
      }
    },
    [guideToUploadDocument, runFindObject, runScan]
  );

  const releaseVoiceStream = useCallback(() => {
    if (voiceTimerRef.current !== null) {
      window.clearTimeout(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceStreamRef.current) {
      voiceStreamRef.current.getTracks().forEach((t) => t.stop());
      voiceStreamRef.current = null;
    }
  }, []);

  const handleToggleVoiceCommand = useCallback(async () => {
    if (voiceProcessing || isScanning || isFinding) return;
    unlockAudio();
    stopSpeaking();

    if (voiceListening) {
      voiceDiscardRef.current = false;
      if (voiceRecorderRef.current && voiceRecorderRef.current.state !== 'inactive') {
        voiceRecorderRef.current.stop();
      } else if (voiceRecognitionRef.current) {
        try {
          voiceRecognitionRef.current.stop();
        } catch {
          setVoiceListening(false);
        }
      }
      return;
    }

    setErrorMessage(null);
    setAnnouncement(copy.home.voiceCmdSpokenPrompt);
    vibrate(40);

    const hasMediaRecorder =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined';

    const startSpeechFallback = () => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        const msg = copy.findObject.micUnsupported;
        setErrorMessage(msg);
        setAnnouncement(msg);
        triggerFeedback('error');
        return;
      }
      try {
        const recognition = new Ctor();
        recognition.lang = prefs.language === 'hi' ? 'hi-IN' : 'en-IN';
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        recognition.continuous = false;
        let heard = '';
        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          const parts: string[] = [];
          for (let i = 0; i < event.results.length; i++) {
            const t = event.results[i]?.[0]?.transcript;
            if (t) parts.push(t);
          }
          heard = parts.join(' ').trim();
        };
        recognition.onerror = (event: { error?: string }) => {
          setVoiceListening(false);
          voiceRecognitionRef.current = null;
          const msg =
            event.error === 'not-allowed' || event.error === 'service-not-allowed'
              ? copy.findObject.micDenied
              : copy.findObject.micError;
          setErrorMessage(msg);
          setAnnouncement(msg);
          triggerFeedback('error');
        };
        recognition.onend = () => {
          setVoiceListening(false);
          voiceRecognitionRef.current = null;
          if (heard) {
            dispatchVoiceCommand(heard);
          }
        };
        voiceRecognitionRef.current = recognition;
        setVoiceListening(true);
        recognition.start();
      } catch {
        setVoiceListening(false);
        voiceRecognitionRef.current = null;
        triggerFeedback('error');
      }
    };

    if (!hasMediaRecorder) {
      startSpeechFallback();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = stream;
      voiceChunksRef.current = [];
      voiceDiscardRef.current = false;

      const mimeType = pickAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          voiceChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const shouldDiscard = voiceDiscardRef.current;
        const recordedType = recorder.mimeType || mimeType || 'audio/webm';
        const chunks = voiceChunksRef.current;
        voiceChunksRef.current = [];
        voiceRecorderRef.current = null;
        releaseVoiceStream();
        setVoiceListening(false);

        if (shouldDiscard || chunks.length === 0) return;

        const blob = new Blob(chunks, { type: recordedType });
        if (blob.size < 400) {
          setErrorMessage(copy.findObject.micError);
          triggerFeedback('error');
          return;
        }

        void (async () => {
          setVoiceProcessing(true);
          try {
            const audioBase64 = await blobToBase64(blob);
            const cleanMime = (recordedType || 'audio/webm').split(';')[0].trim();
            const res = await fetch('/api/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioBase64, mimeType: cleanMime, language: prefs.language }),
            });
            const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
            if (!res.ok) throw new Error(data.error || copy.findObject.micError);
            const heard = (data.text || '').trim();
            if (!heard) {
              setErrorMessage(copy.findObject.micError);
              setAnnouncement(copy.findObject.micError);
              triggerFeedback('error');
              return;
            }
            dispatchVoiceCommand(heard);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : copy.findObject.micError;
            setErrorMessage(msg);
            setAnnouncement(msg);
            triggerFeedback('error');
          } finally {
            setVoiceProcessing(false);
          }
        })();
      };

      voiceRecorderRef.current = recorder;
      recorder.start();
      setVoiceListening(true);

      voiceTimerRef.current = window.setTimeout(() => {
        if (voiceRecorderRef.current && voiceRecorderRef.current.state !== 'inactive') {
          voiceDiscardRef.current = false;
          voiceRecorderRef.current.stop();
        }
      }, 5000);
    } catch (err: unknown) {
      releaseVoiceStream();
      setVoiceListening(false);
      const errName =
        typeof err === 'object' && err !== null && 'name' in err
          ? String((err as { name?: unknown }).name)
          : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setErrorMessage(copy.findObject.micDenied);
        setAnnouncement(copy.findObject.micDenied);
        triggerFeedback('error');
      } else {
        startSpeechFallback();
      }
    }
  }, [
    copy.findObject.micDenied,
    copy.findObject.micError,
    copy.findObject.micUnsupported,
    copy.home.voiceCmdSpokenPrompt,
    dispatchVoiceCommand,
    isFinding,
    isScanning,
    prefs.language,
    releaseVoiceStream,
    voiceListening,
    voiceProcessing,
  ]);

  const handleRepeat = useCallback(() => {
    const textToSpeak = errorMessage ?? result?.spokenText;
    if (!textToSpeak) return;
    unlockAudio();
    vibrate(20);
    const cachedUrl = !errorMessage && result ? result.audioUrl : undefined;
    void speakMessage(textToSpeak, cachedUrl, !errorMessage && Boolean(result));
  }, [errorMessage, result, speakMessage]);

  const handleStopSpeech = useCallback(() => {
    vibrate(20);
    stopSpeaking();
    setIsLoadingAudio(false);
    setIsSpeaking(false);
  }, []);

  const handleCopy = useCallback(async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(`${result.categoryLabel}: ${result.text}`);
      setCopied(true);
      vibrate(20);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  }, [result]);

  const handleShare = useCallback(async () => {
    if (!result || !shareAvailable) return;
    try {
      await navigator.share({
        title: `${copy.brand} — ${result.categoryLabel}`,
        text: `${result.categoryLabel}: ${result.text}`,
      });
    } catch {
      // User cancelled share sheet
    }
  }, [copy.brand, result, shareAvailable]);

  // Keyboard shortcuts: 1 or Space = Scan, R = Repeat, S = Stop, H = Call a helper
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        helperOpen ||
        findModalOpen ||
        askPhotoOpen ||
        docModalOpen ||
        volunteerCallOpen ||
        nightTravelOpen ||
        tutorialOpen
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        tag === 'button' ||
        tag === 'a' ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      ) {
        return;
      }

      if (e.key === '1' || e.key === ' ') {
        e.preventDefault();
        void runScan();
      } else if (e.key === 'r' || e.key === 'R') {
        if (result || errorMessage) {
          e.preventDefault();
          handleRepeat();
        }
      } else if (e.key === 's' || e.key === 'S') {
        if (isSpeaking || isLoadingAudio) {
          e.preventDefault();
          handleStopSpeech();
        }
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setHelperOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    askPhotoOpen,
    docModalOpen,
    errorMessage,
    findModalOpen,
    handleRepeat,
    handleStopSpeech,
    helperOpen,
    isLoadingAudio,
    isSpeaking,
    nightTravelOpen,
    result,
    runScan,
    tutorialOpen,
    volunteerCallOpen,
  ]);

  const showCameraOverlayPrompt = !uploadedImage && cameraStatus !== 'active';
  const categoryStyle = result ? CATEGORY_STYLE_MAP[result.category] : null;
  const CategoryIcon = categoryStyle?.Icon ?? Eye;
  const primaryFamilyContact = familyContact ?? helper;
  const familyTelHref = primaryFamilyContact
    ? primaryFamilyContact.phone.replace(/[^\d+]/g, '')
    : '';

  const nightTravelButton = (
    <button
      type="button"
      onClick={() => {
        stopLiveSearch();
        unlockAudio();
        vibrate(25);
        stopSpeaking();
        setNightTravelOpen(true);
      }}
      className={`w-full min-h-[76px] sm:min-h-[82px] px-5 py-3.5 rounded-2xl bg-[#1E293B] hover:bg-[#0F172A] dark:bg-[#1E3A5F] dark:hover:bg-[#254B7A] text-white border-2 ${
        isNightTime ? 'border-[#FFD12E]' : 'border-slate-700 dark:border-slate-500'
      } flex items-center gap-4 text-left transition-transform duration-150 active:scale-[0.985] cursor-pointer`}
    >
      <span className="w-12 h-12 rounded-xl bg-black/25 flex items-center justify-center shrink-0">
        <Moon className="w-7 h-7 text-[#FFD12E]" strokeWidth={2.3} aria-hidden="true" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-xl sm:text-2xl font-bold leading-tight">
          {copy.home.nightTravelTitle}
        </span>
        <span className="block text-sm sm:text-[15px] opacity-95 mt-0.5">
          {isNightTime ? copy.home.nightTravelSubtitleActive : copy.home.nightTravelSubtitle}
        </span>
      </span>
    </button>
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 pb-24 md:py-8">
      <h1 className="sr-only">{copy.home.pageTitle}</h1>

      {/* Live region for screen readers (TalkBack, VoiceOver, NVDA) */}
      <div className="sr-only" aria-live="assertive" aria-atomic="true">
        {announcement}
      </div>

      {/* Hidden photo upload input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelected}
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
      />

      {/* From 8 PM to 6 AM, place Night Travel Help right near the top */}
      {isNightTime && <div className="mb-4">{nightTravelButton}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
        {/* Left column on desktop / Top on mobile: Camera viewfinder */}
        <section
          aria-label={copy.home.cameraRegionLabel}
          className="lg:col-span-7 flex flex-col gap-3"
        >
          <div className="relative w-full h-[36svh] min-h-[220px] max-h-[360px] lg:h-auto lg:max-h-none lg:aspect-[4/3] rounded-2xl overflow-hidden bg-slate-950 border-2 border-slate-300 dark:border-slate-600">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${
                cameraStatus === 'active' && !uploadedImage ? 'block' : 'hidden'
              }`}
              aria-label={copy.home.cameraRegionLabel}
            />

            {uploadedImage && (
              <img
                src={uploadedImage.dataUrl}
                alt={copy.home.uploadedPhotoLabel}
                className="w-full h-full object-contain bg-slate-950"
              />
            )}

            {cameraStatus === 'active' && !uploadedImage && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-4 py-3">
                <p className="text-sm sm:text-[15px] font-bold text-white">
                  {liveSearchActive ? copy.home.liveSearchStatus : copy.home.cameraReadyHint}
                </p>
              </div>
            )}

            {(isScanning || isFinding) && (
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-slate-950/60 flex flex-col items-center justify-center gap-3 px-6 text-center"
              >
                <Loader2 className="w-10 h-10 text-[#FFD12E] animate-spin" />
                <p className="text-lg font-bold text-white">
                  {isFinding ? copy.home.findObjectBusy : copy.home.scanButtonBusy}
                </p>
              </div>
            )}

            {showCameraOverlayPrompt && (
              <div className="absolute inset-0 flex flex-col items-center justify-center px-6 py-5 text-center bg-slate-950 text-white">
                {cameraStatus === 'starting' ? (
                  <>
                    <Loader2 className="w-9 h-9 text-[#FFD12E] animate-spin mb-3" aria-hidden="true" />
                    <p className="text-base sm:text-lg font-bold">{copy.home.cameraStarting}</p>
                  </>
                ) : (
                  <>
                    <CameraOff className="w-9 h-9 text-slate-300 mb-3" aria-hidden="true" />
                    <p className="text-lg font-bold mb-1.5">
                      {cameraStatus === 'denied'
                        ? copy.home.cameraDeniedTitle
                        : cameraStatus === 'unsupported'
                          ? copy.home.cameraUnsupportedTitle
                          : copy.home.cameraOffTitle}
                    </p>
                    <p className="text-sm sm:text-[15px] text-slate-200 max-w-sm leading-relaxed mb-4">
                      {cameraStatus === 'denied'
                        ? copy.home.cameraDeniedDesc
                        : cameraStatus === 'unsupported'
                          ? copy.home.cameraUnsupportedDesc
                          : copy.home.cameraOffDesc}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      {cameraStatus !== 'unsupported' && (
                        <button
                          type="button"
                          onClick={() => void startCamera(facingMode)}
                          className="min-h-[44px] px-4 rounded-lg bg-[#FFD12E] text-slate-950 text-sm font-bold flex items-center gap-2 hover:bg-[#ffe066] cursor-pointer whitespace-nowrap"
                        >
                          <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{copy.home.startCamera}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleUploadTrigger}
                        className="min-h-[44px] px-4 rounded-lg bg-white text-slate-950 text-sm font-bold flex items-center gap-2 hover:bg-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{copy.home.uploadPhoto}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Unboxed camera utility toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            {uploadedImage ? (
              <button
                type="button"
                onClick={handleClearUploaded}
                className="min-h-[44px] px-3.5 rounded-lg bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border border-slate-400 dark:border-slate-600 text-sm font-bold flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-[#1f2630] cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{copy.home.clearPhoto}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePauseResume}
                className="min-h-[44px] px-3.5 rounded-lg bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border border-slate-400 dark:border-slate-600 text-sm font-bold flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-[#1f2630] cursor-pointer whitespace-nowrap"
              >
                {cameraStatus === 'active' ? (
                  <>
                    <CameraOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{copy.home.pauseCamera}</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{copy.home.resumeCamera}</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleUploadTrigger}
              className="min-h-[44px] px-3.5 rounded-lg bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border border-slate-400 dark:border-slate-600 text-sm font-bold flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-[#1f2630] cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{copy.home.uploadPhoto}</span>
            </button>

            {(canSwitchCamera || cameraStatus === 'active') && !uploadedImage && (
              <button
                type="button"
                onClick={handleSwitchCamera}
                className="min-h-[44px] px-3.5 rounded-lg bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border border-slate-400 dark:border-slate-600 text-sm font-bold flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-[#1f2630] cursor-pointer whitespace-nowrap"
              >
                <SwitchCamera className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{copy.home.switchCamera}</span>
              </button>
            )}

            {torchSupported && cameraStatus === 'active' && !uploadedImage && (
              <button
                type="button"
                onClick={() => void handleToggleTorch()}
                aria-pressed={torchOn}
                className={`min-h-[44px] px-3.5 rounded-lg border text-sm font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                  torchOn
                    ? 'bg-[#F5B700] text-slate-950 border-[#C79200]'
                    : 'bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-slate-400 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-[#1f2630]'
                }`}
              >
                {torchOn ? (
                  <>
                    <FlashlightOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{copy.home.torchOff}</span>
                  </>
                ) : (
                  <>
                    <Flashlight className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{copy.home.torchOn}</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              disabled={voiceProcessing || isScanning || isFinding}
              aria-pressed={voiceListening}
              aria-label={copy.home.voiceCmdAria}
              onClick={() => void handleToggleVoiceCommand()}
              className={`min-h-[44px] px-3.5 rounded-lg border text-sm font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-75 ${
                voiceListening
                  ? 'bg-[#B91C1C] text-white border-[#991B1B]'
                  : 'bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-slate-400 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-[#1f2630]'
              }`}
            >
              {voiceProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
                  <span>{copy.home.voiceCmdProcessing}</span>
                </>
              ) : voiceListening ? (
                <>
                  <MicOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{copy.home.voiceCmdListening}</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{copy.home.voiceCmdLabel}</span>
                </>
              )}
            </button>
          </div>

          <p className="hidden lg:block text-sm text-slate-700 dark:text-slate-300">
            {copy.home.shortcutsHint}
          </p>
        </section>

        {/* Right column on desktop / Thumb zone on mobile: One large Scan button + Call a helper + Result */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <section aria-labelledby="actions-heading" className="flex flex-col gap-3">
            <h2 id="actions-heading" className="sr-only">
              {copy.home.actionsHeading}
            </h2>

            {/* ONE large primary Scan button */}
            <button
              type="button"
              disabled={isScanning || isFinding}
              aria-busy={isScanning}
              aria-label={copy.home.scanButtonAria}
              onClick={() => void runScan()}
              className="w-full min-h-[92px] sm:min-h-[104px] px-6 py-4 rounded-2xl bg-[#0B4DA2] hover:bg-[#083B7E] dark:bg-[#FFD12E] dark:hover:bg-[#FFE066] text-white dark:text-slate-950 flex items-center gap-4 text-left transition-transform duration-150 active:scale-[0.985] cursor-pointer disabled:cursor-wait"
            >
              <span className="w-14 h-14 rounded-2xl bg-black/15 flex items-center justify-center shrink-0">
                {isScanning ? (
                  <Loader2 className="w-8 h-8 animate-spin" aria-hidden="true" />
                ) : (
                  <ScanLine className="w-8 h-8" strokeWidth={2.5} aria-hidden="true" />
                )}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-2xl sm:text-[26px] font-bold leading-tight">
                  {isScanning ? copy.home.scanButtonBusy : copy.home.scanButtonTitle}
                </span>
                <span className="block text-sm sm:text-base leading-snug opacity-95 mt-0.5">
                  {copy.home.scanButtonSubtitle}
                </span>
              </span>
            </button>

            {/* Find object button */}
            <button
              type="button"
              disabled={isScanning || isFinding}
              aria-busy={isFinding}
              aria-label={copy.home.findObjectAria}
              onClick={() => {
                stopLiveSearch();
                unlockAudio();
                vibrate(25);
                stopSpeaking();
                setFindModalOpen(true);
              }}
              className="w-full min-h-[76px] sm:min-h-[82px] px-5 py-3.5 rounded-2xl bg-[#3730A3] hover:bg-[#312E81] dark:bg-[#4F46E5] dark:hover:bg-[#4338CA] text-white flex items-center gap-4 text-left transition-transform duration-150 active:scale-[0.985] cursor-pointer disabled:cursor-wait"
            >
              <span className="w-12 h-12 rounded-xl bg-black/15 flex items-center justify-center shrink-0">
                {isFinding ? (
                  <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
                ) : (
                  <Search className="w-7 h-7" strokeWidth={2.4} aria-hidden="true" />
                )}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-xl sm:text-2xl font-bold leading-tight">
                  {isFinding ? copy.home.findObjectBusy : copy.home.findObjectTitle}
                </span>
                <span className="block text-sm sm:text-[15px] opacity-95 truncate mt-0.5">
                  {copy.home.findObjectSubtitle}
                </span>
              </span>
            </button>

            {/* Large Call a volunteer button */}
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                vibrate(25);
                stopSpeaking();
                stopStream();
                setCameraStatus('paused');
                setVolunteerCallOpen(true);
              }}
              className="w-full min-h-[76px] sm:min-h-[82px] px-5 py-3.5 rounded-2xl bg-[#0C5E44] hover:bg-[#094834] dark:bg-[#127A59] dark:hover:bg-[#17946C] text-white flex items-center gap-4 text-left transition-transform duration-150 active:scale-[0.985] cursor-pointer"
            >
              <span className="w-12 h-12 rounded-xl bg-black/15 flex items-center justify-center shrink-0">
                <Users className="w-7 h-7" strokeWidth={2.4} aria-hidden="true" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-xl sm:text-2xl font-bold leading-tight">
                  {copy.home.callVolunteerTitle}
                </span>
                <span className="block text-sm sm:text-[15px] opacity-95 truncate mt-0.5">
                  {copy.home.callVolunteerSubtitle}
                </span>
              </span>
            </button>

            {/* During daytime (6 AM to 8 PM), keep Night Travel Help inside main actions */}
            {!isNightTime && nightTravelButton}

            {/* Call my helper button */}
            <button
              type="button"
              onClick={() => {
                vibrate(20);
                setHelperOpen(true);
              }}
              className="w-full min-h-[56px] px-5 py-3 rounded-2xl bg-white dark:bg-[#161b22] hover:bg-slate-100 dark:hover:bg-[#1f2630] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 flex items-center gap-3.5 text-left transition-transform duration-150 active:scale-[0.985] cursor-pointer"
            >
              <span className="w-9 h-9 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center shrink-0">
                <Phone className="w-5 h-5" strokeWidth={2.3} aria-hidden="true" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-base font-bold leading-tight">
                  {copy.home.callHelperTitle}
                </span>
                <span className="block text-xs sm:text-sm text-slate-700 dark:text-slate-300 truncate">
                  {helper
                    ? `${copy.home.callHelperSavedSubtitle} ${helper.name}`
                    : copy.home.callHelperSubtitle}
                </span>
              </span>
            </button>

            {/* One-tap Emergency 112 button */}
            <div className="pt-2 border-t border-slate-300 dark:border-slate-700">
              <a
                href="tel:112"
                aria-label={copy.home.emergencyAria}
                onClick={() => {
                  stopLiveSearch();
                  unlockAudio();
                  vibrate([100, 60, 100]);
                  stopSpeaking();
                  setAnnouncement(copy.home.emergencySpoken);
                  if (prefs.autoSpeak) {
                    void speakMessage(copy.home.emergencySpoken);
                  }
                }}
                className="w-full min-h-[72px] sm:min-h-[78px] px-5 py-3.5 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#DC2626] dark:hover:bg-[#EF4444] text-white flex items-center gap-4 text-left transition-transform duration-150 active:scale-[0.985]"
              >
                <span className="w-12 h-12 rounded-xl bg-black/20 flex items-center justify-center shrink-0">
                  <Siren className="w-7 h-7" strokeWidth={2.4} aria-hidden="true" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-xl sm:text-2xl font-bold leading-tight">
                    {copy.home.emergencyTitle}
                  </span>
                  <span className="block text-sm sm:text-[15px] opacity-95 mt-0.5">
                    {copy.home.emergencySubtitle}
                  </span>
                </span>
              </a>
            </div>
          </section>

          {/* Scan Result Panel with Large Category Heading */}
          <section
            aria-labelledby="result-heading"
            className="pt-4 border-t-2 border-slate-300 dark:border-slate-700"
          >
            <div className="flex items-baseline justify-between gap-3 mb-2">
              <h2
                id="result-heading"
                className="text-sm font-bold text-slate-700 dark:text-slate-300"
              >
                {copy.home.resultHeading}
              </h2>
              {result && !errorMessage && (
                <span className="text-sm text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  {copy.home.justNow}
                </span>
              )}
            </div>

            {errorMessage ? (
              <div
                role="alert"
                className="rounded-2xl bg-red-50 dark:bg-[#2a1215] border-2 border-red-700 dark:border-red-400 p-4 sm:p-5 text-slate-950 dark:text-white"
              >
                <div className="flex items-center gap-2.5 mb-2 text-red-800 dark:text-red-300">
                  <AlertCircle className="w-6 h-6 shrink-0" aria-hidden="true" />
                  <p className="text-xl font-bold">{copy.home.resultHeading}</p>
                </div>
                <p className={`${TEXT_SIZE_CLASSES[prefs.textSize]} font-bold mb-4`}>
                  {errorMessage}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (lastActionRef.current === 'find' && lastFindQuery) {
                        void runFindObject(lastFindQuery, lastImageRef.current);
                      } else {
                        void runScan(lastImageRef.current);
                      }
                    }}
                    className="min-h-[44px] px-4 rounded-lg bg-red-800 dark:bg-red-400 text-white dark:text-slate-950 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{copy.home.tryAgain}</span>
                  </button>
                  {familyTelHref ? (
                    <a
                      href={`tel:${familyTelHref}`}
                      aria-label={copy.home.callFamilyAria}
                      className="min-h-[44px] px-4 rounded-lg bg-[#0C5E44] dark:bg-[#127A59] text-white text-sm font-bold inline-flex items-center gap-2"
                    >
                      <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{copy.home.callFamilyButton}</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setHelperOpen(true)}
                      aria-label={copy.home.callFamilyAria}
                      className="min-h-[44px] px-4 rounded-lg bg-[#0C5E44] dark:bg-[#127A59] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{copy.home.callFamilyButton}</span>
                    </button>
                  )}
                  {speechAvailable && (
                    <button
                      type="button"
                      onClick={handleRepeat}
                      className="min-h-[44px] px-4 rounded-lg bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border border-slate-400 dark:border-slate-600 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{copy.home.repeatAudio}</span>
                    </button>
                  )}
                </div>
              </div>
            ) : result && categoryStyle ? (
              <div
                className={`rounded-2xl bg-white dark:bg-[#161b22] border-2 ${
                  result.kind === 'find'
                    ? result.findFound
                      ? 'border-[#0C5E44] dark:border-[#6EE7B7]'
                      : 'border-slate-500 dark:border-[#FFD12E]'
                    : categoryStyle.borderClass
                } p-4 sm:p-5`}
              >
                {/* Large category heading on screen */}
                <div
                  className={`flex items-center gap-3 mb-3 ${
                    result.kind === 'find'
                      ? result.findFound
                        ? 'text-[#0C5E44] dark:text-[#6EE7B7]'
                        : 'text-slate-900 dark:text-[#FFD12E]'
                      : categoryStyle.headerClass
                  }`}
                >
                  {result.kind === 'find' ? (
                    <Search className="w-8 h-8 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                  ) : result.detectedType === 'clothes' ? (
                    <Shirt className="w-8 h-8 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                  ) : result.detectedType === 'bill' ? (
                    <Receipt className="w-8 h-8 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                  ) : (
                    <CategoryIcon className="w-8 h-8 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                  )}
                  <h3 className="text-2xl sm:text-3xl font-bold leading-tight">
                    {result.categoryLabel}
                  </h3>
                </div>

                <p className={`${TEXT_SIZE_CLASSES[prefs.textSize]} text-slate-950 dark:text-white`}>
                  {result.text}
                </p>

                <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-slate-200 dark:border-slate-700">
                  {lastImageRef.current && (
                    <button
                      type="button"
                      onClick={() => {
                        stopLiveSearch();
                        unlockAudio();
                        vibrate(25);
                        stopSpeaking();
                        setAskPhotoOpen(true);
                      }}
                      className="min-h-[48px] px-4 rounded-xl bg-[#0B4DA2] hover:bg-[#083B7E] dark:bg-[#1D6AD6] dark:hover:bg-[#2563EB] text-white text-base font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <MessageSquare className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>{copy.home.askPhotoButton}</span>
                    </button>
                  )}

                  {speechAvailable && (
                    <>
                      <button
                        type="button"
                        onClick={handleRepeat}
                        disabled={isLoadingAudio}
                        className="min-h-[48px] px-4 rounded-xl bg-slate-950 dark:bg-[#FFD12E] text-white dark:text-slate-950 text-base font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-75"
                      >
                        {isLoadingAudio ? (
                          <Loader2 className="w-5 h-5 shrink-0 animate-spin" aria-hidden="true" />
                        ) : (
                          <Volume2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {isLoadingAudio ? copy.home.loadingAudio : copy.home.repeatAudio}
                        </span>
                      </button>

                      {(isSpeaking || isLoadingAudio) && (
                        <button
                          type="button"
                          onClick={handleStopSpeech}
                          className="min-h-[48px] px-4 rounded-xl bg-red-800 dark:bg-red-400 text-white dark:text-slate-950 text-base font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                          <Square className="w-4 h-4 shrink-0 fill-current" aria-hidden="true" />
                          <span>{copy.home.stopAudio}</span>
                        </button>
                      )}
                    </>
                  )}

                  {result.kind === 'find' && result.targetObject && (
                    <>
                      {!liveSearchActive && (
                        <button
                          type="button"
                          disabled={isFinding || isScanning}
                          onClick={() => void runFindObject(result.targetObject || '')}
                          className="min-h-[48px] px-4 rounded-xl bg-[#3730A3] hover:bg-[#312E81] dark:bg-[#4F46E5] dark:hover:bg-[#4338CA] text-white text-base font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-75"
                        >
                          <Search className="w-5 h-5 shrink-0" aria-hidden="true" />
                          <span>{copy.home.findObjectAgain}</span>
                        </button>
                      )}

                      {!uploadedImage && cameraStatus === 'active' && (
                        <button
                          type="button"
                          onClick={() => {
                            if (liveSearchActive) {
                              stopLiveSearch();
                              vibrate(25);
                            } else {
                              startLiveSearch(result.targetObject || '');
                            }
                          }}
                          className={`min-h-[48px] px-4 rounded-xl text-base font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                            liveSearchActive
                              ? 'bg-[#B91C1C] hover:bg-[#991B1B] text-white'
                              : 'bg-[#0C5E44] hover:bg-[#094834] dark:bg-[#127A59] dark:hover:bg-[#17946C] text-white'
                          }`}
                        >
                          {liveSearchActive ? (
                            <>
                              <Square className="w-4 h-4 shrink-0 fill-current" aria-hidden="true" />
                              <span>{copy.home.liveSearchStop}</span>
                            </>
                          ) : (
                            <>
                              <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>{copy.home.liveSearchStart}</span>
                            </>
                          )}
                        </button>
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="min-h-[48px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#212832] text-slate-950 dark:text-white border border-slate-400 dark:border-slate-600 text-sm font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{copy.home.copied}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{copy.home.copyText}</span>
                      </>
                    )}
                  </button>

                  {shareAvailable && (
                    <button
                      type="button"
                      onClick={() => void handleShare()}
                      className="min-h-[48px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#212832] text-slate-950 dark:text-white border border-slate-400 dark:border-slate-600 text-sm font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{copy.home.shareText}</span>
                    </button>
                  )}
                </div>

                {audioBlocked && (
                  <p className="mt-3 text-sm font-bold text-[#0B4DA2] dark:text-[#FFD12E]">
                    {copy.home.audioBlockedHint}
                  </p>
                )}

                {!speechAvailable && (
                  <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">
                    {copy.home.noSpeechSupport}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-base text-slate-700 dark:text-slate-300 leading-relaxed">
                {copy.home.emptyResult}
              </p>
            )}
          </section>

          {/* More section (collapsible) */}
          <section
            aria-labelledby="more-section-toggle"
            className="pt-4 border-t border-slate-300 dark:border-slate-700"
          >
            <button
              id="more-section-toggle"
              type="button"
              aria-expanded={moreOpen}
              aria-controls="more-section-panel"
              onClick={() => {
                vibrate(20);
                setMoreOpen((prev) => !prev);
              }}
              className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left text-base font-bold text-slate-950 dark:text-white cursor-pointer"
            >
              <span>{copy.home.moreHeading}</span>
              {moreOpen ? (
                <ChevronUp className="w-5 h-5 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-5 h-5 shrink-0" aria-hidden="true" />
              )}
            </button>

            {moreOpen && (
              <div id="more-section-panel" className="mt-3 flex flex-col gap-2.5">
                <button
                  ref={uploadDocBtnRef}
                  type="button"
                  onClick={() => {
                    stopLiveSearch();
                    unlockAudio();
                    vibrate(25);
                    stopSpeaking();
                    setDocModalOpen(true);
                  }}
                  className="w-full min-h-[60px] px-4 py-3 rounded-xl bg-white dark:bg-[#161b22] hover:bg-slate-100 dark:hover:bg-[#1f2630] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 flex items-center gap-3.5 text-left cursor-pointer"
                >
                  <span className="w-10 h-10 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center shrink-0">
                    <FileUp className="w-5 h-5 text-[#0B4DA2] dark:text-[#FFD12E]" aria-hidden="true" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-base font-bold leading-tight">
                      {copy.home.uploadDocButton}
                    </span>
                    <span className="block text-xs sm:text-sm text-slate-700 dark:text-slate-300 truncate">
                      {copy.home.uploadDocSubtitle}
                    </span>
                  </span>
                </button>
              </div>
            )}
          </section>

          {/* Display and voice settings */}
          <section
            aria-labelledby="prefs-heading"
            className="pt-4 border-t border-slate-300 dark:border-slate-700 flex flex-col gap-3.5"
          >
            <h2
              id="prefs-heading"
              className="text-base font-bold text-slate-950 dark:text-white"
            >
              {copy.home.prefsHeading}
            </h2>

            <div className="flex items-center justify-between gap-4">
              <span className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-slate-100">
                {copy.home.autoSpeakLabel}
              </span>
              <button
                type="button"
                aria-pressed={prefs.autoSpeak}
                onClick={() => onUpdatePrefs({ autoSpeak: !prefs.autoSpeak })}
                className={`min-h-[40px] px-4 rounded-lg text-sm font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                  prefs.autoSpeak
                    ? 'bg-[#0B4DA2] dark:bg-[#FFD12E] text-white dark:text-slate-950 border-transparent'
                    : 'bg-white dark:bg-[#161b22] text-slate-900 dark:text-white border-slate-400 dark:border-slate-600'
                }`}
              >
                {prefs.autoSpeak ? copy.home.on : copy.home.off}
              </button>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-slate-100">
                {copy.home.speechRateLabel}
              </span>
              <div
                role="group"
                aria-label={copy.home.speechRateLabel}
                className="flex items-center gap-1 p-1 rounded-lg bg-slate-200 dark:bg-[#161b22] border border-slate-300 dark:border-slate-700"
              >
                {SPEED_OPTIONS.map((opt) => {
                  const active = Math.abs(prefs.speechRate - opt.value) < 0.05;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onUpdatePrefs({ speechRate: opt.value })}
                      className={`min-h-[36px] px-2.5 rounded-md text-sm font-bold tabular-nums cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-slate-950 dark:bg-[#FFD12E] text-white dark:text-slate-950'
                          : 'text-slate-800 dark:text-slate-200 hover:bg-slate-300/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-slate-100">
                {copy.home.textSizeLabel}
              </span>
              <div
                role="group"
                aria-label={copy.home.textSizeLabel}
                className="flex items-center gap-1 p-1 rounded-lg bg-slate-200 dark:bg-[#161b22] border border-slate-300 dark:border-slate-700"
              >
                {(['normal', 'large', 'xlarge'] as TextSize[]).map((size) => {
                  const active = prefs.textSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onUpdatePrefs({ textSize: size })}
                      className={`min-h-[36px] px-2.5 rounded-md text-sm font-bold cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-slate-950 dark:bg-[#FFD12E] text-white dark:text-slate-950'
                          : 'text-slate-800 dark:text-slate-200 hover:bg-slate-300/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      {copy.home.textSizeOptions[size]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-slate-100">
                {copy.home.contrastLabel}
              </span>
              <div
                role="group"
                aria-label={copy.home.contrastLabel}
                className="flex items-center gap-1 p-1 rounded-lg bg-slate-200 dark:bg-[#161b22] border border-slate-300 dark:border-slate-700"
              >
                <button
                  type="button"
                  aria-pressed={!prefs.highContrastDark}
                  onClick={() => onUpdatePrefs({ highContrastDark: false })}
                  className={`min-h-[36px] px-3 rounded-md text-sm font-bold cursor-pointer whitespace-nowrap ${
                    !prefs.highContrastDark
                      ? 'bg-slate-950 text-white'
                      : 'text-slate-800 dark:text-slate-200 hover:bg-slate-300/70 dark:hover:bg-slate-800'
                  }`}
                >
                  {copy.home.contrastLight}
                </button>
                <button
                  type="button"
                  aria-pressed={prefs.highContrastDark}
                  onClick={() => onUpdatePrefs({ highContrastDark: true })}
                  className={`min-h-[36px] px-3 rounded-md text-sm font-bold cursor-pointer whitespace-nowrap ${
                    prefs.highContrastDark
                      ? 'bg-[#FFD12E] text-slate-950'
                      : 'text-slate-800 dark:text-slate-200 hover:bg-slate-300/70 dark:hover:bg-slate-800'
                  }`}
                >
                  {copy.home.contrastDark}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-slate-100">
                {copy.home.vibrationLabel}
              </span>
              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  const ok = triggerFeedback('resultReady');
                  const note = ok
                    ? copy.home.testVibrationSupported
                    : copy.home.testVibrationUnsupported;
                  setVibrationNote(note);
                  setAnnouncement(note);
                }}
                className="min-h-[40px] px-4 rounded-lg text-sm font-bold border bg-white dark:bg-[#161b22] text-slate-900 dark:text-white border-slate-400 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-[#1f2630] cursor-pointer whitespace-nowrap"
              >
                {copy.home.testVibrationButton}
              </button>
            </div>
            {vibrationNote && (
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-snug">
                {vibrationNote}
              </p>
            )}
          </section>
        </div>
      </div>

      <HelperModal
        open={helperOpen}
        copy={copy}
        helper={helper}
        lastResult={result}
        onClose={() => setHelperOpen(false)}
        onSaveHelper={onSaveHelper}
        onRemoveHelper={onRemoveHelper}
      />

      <FindObjectModal
        open={findModalOpen}
        copy={copy}
        language={prefs.language}
        initialQuery={lastFindQuery}
        hasUploadedPhoto={Boolean(uploadedImage)}
        onClose={() => setFindModalOpen(false)}
        onFind={(name) => {
          const cmd = detectVoiceCommand(name);
          if (cmd.kind === 'color') {
            setFindModalOpen(false);
            void runScan(null, 'color');
          } else if (cmd.kind === 'bill') {
            setFindModalOpen(false);
            void runScan(null, 'bill');
          } else if (cmd.kind === 'uploadDoc') {
            setFindModalOpen(false);
            guideToUploadDocument();
          } else {
            void runFindObject(name);
          }
        }}
      />

      <AskPhotoModal
        open={askPhotoOpen}
        copy={copy}
        language={prefs.language}
        speechRate={prefs.speechRate}
        autoSpeak={prefs.autoSpeak}
        image={lastImageRef.current}
        familyTelHref={familyTelHref}
        onOpenHelper={() => setHelperOpen(true)}
        onClose={() => setAskPhotoOpen(false)}
      />

      <DocumentReaderModal
        open={docModalOpen}
        copy={copy}
        language={prefs.language}
        speechRate={prefs.speechRate}
        autoSpeak={prefs.autoSpeak}
        familyTelHref={familyTelHref}
        onOpenHelper={() => setHelperOpen(true)}
        onClose={() => setDocModalOpen(false)}
      />

      <NightTravelModal
        open={nightTravelOpen}
        copy={copy}
        language={prefs.language}
        speechRate={prefs.speechRate}
        autoSpeak={prefs.autoSpeak}
        helper={helper}
        driver={driver}
        familyContact={familyContact}
        onClose={() => setNightTravelOpen(false)}
        onSaveDriver={onSaveDriver}
        onRemoveDriver={onRemoveDriver}
        onSaveFamilyContact={onSaveFamilyContact}
        onRemoveFamilyContact={onRemoveFamilyContact}
      />

      <VolunteerCallModal
        open={volunteerCallOpen}
        language={prefs.language}
        speechRate={prefs.speechRate}
        autoSpeak={prefs.autoSpeak}
        onClose={() => {
          setVolunteerCallOpen(false);
          if (!uploadedImage) {
            void startCamera(facingMode);
          }
        }}
        onCallMyHelper={() => {
          setHelperOpen(true);
        }}
      />
    </div>
  );
}
