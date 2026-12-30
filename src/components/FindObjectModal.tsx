import { Loader2, Mic, MicOff, Search, X } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { CopyBundle } from '../i18n';
import { AppLanguage } from '../types';

interface SpeechRecognitionResultLike {
  0?: { transcript?: string };
  isFinal?: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function pickAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read audio recording.'));
    reader.readAsDataURL(blob);
  });
}

interface FindObjectModalProps {
  open: boolean;
  copy: CopyBundle;
  language: AppLanguage;
  initialQuery: string;
  hasUploadedPhoto?: boolean;
  onClose: () => void;
  onFind: (objectName: string) => void;
}

export function FindObjectModal({
  open,
  copy,
  language,
  initialQuery,
  hasUploadedPhoto = false,
  onClose,
  onFind,
}: FindObjectModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const autoStopTimerRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcribeAbortRef = useRef<AbortController | null>(null);
  const discardRecordingRef = useRef(false);

  const [objectName, setObjectName] = useState(initialQuery);
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [heardMessage, setHeardMessage] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const hasMediaRecorder =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';
  const speechInputSupported = hasMediaRecorder || Boolean(getSpeechRecognitionCtor());

  const releaseStream = useCallback(() => {
    if (autoStopTimerRef.current !== null) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const stopAllAudio = useCallback(
    (discard = true) => {
      discardRecordingRef.current = discard;

      if (transcribeAbortRef.current) {
        transcribeAbortRef.current.abort();
        transcribeAbortRef.current = null;
      }

      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          releaseStream();
        }
      } else {
        releaseStream();
      }
      if (discard) {
        mediaRecorderRef.current = null;
        chunksRef.current = [];
      }

      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore stop errors
        }
        recognitionRef.current = null;
      }

      setListening(false);
      if (discard) {
        setTranscribing(false);
      }
    },
    [releaseStream]
  );

  useEffect(() => {
    if (!open) {
      stopAllAudio(true);
      return;
    }

    setObjectName(initialQuery);
    setHeardMessage(null);
    setVoiceError(null);
    setFormError(null);
    setTranscribing(false);

    const timer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        stopAllAudio(true);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
      stopAllAudio(true);
    };
  }, [initialQuery, onClose, open, stopAllAudio]);

  if (!open) return null;

  const transcribeBlob = async (blob: Blob, rawMime: string) => {
    if (blob.size < 400) {
      setVoiceError(copy.findObject.micError);
      return;
    }

    const controller = new AbortController();
    transcribeAbortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);
    setTranscribing(true);
    setVoiceError(null);
    setHeardMessage(null);

    try {
      const audioBase64 = await blobToBase64(blob);
      const mimeType = (rawMime || blob.type || 'audio/webm').split(';')[0].trim();

      const res = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType,
          language,
        }),
        signal: controller.signal,
      });

      const data = (await res.json().catch(() => ({}))) as {
        text?: string;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || copy.findObject.micError);
      }

      const heard = (data.text || '').trim();
      if (!heard) {
        setVoiceError(copy.findObject.micError);
        return;
      }

      setObjectName(heard);
      setHeardMessage(`${copy.findObject.micHeard} ${heard}`);
      setFormError(null);
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : copy.findObject.micError;
      setVoiceError(msg);
    } finally {
      window.clearTimeout(timeoutId);
      if (transcribeAbortRef.current === controller) {
        transcribeAbortRef.current = null;
      }
      setTranscribing(false);
    }
  };

  const startBrowserSpeechFallback = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError(copy.findObject.micUnsupported);
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i++) {
          const transcript = event.results[i]?.[0]?.transcript;
          if (transcript) parts.push(transcript);
        }
        const combined = parts.join(' ').trim();
        if (combined) {
          setObjectName(combined);
          setHeardMessage(`${copy.findObject.micHeard} ${combined}`);
        }
      };

      recognition.onerror = (event: { error?: string }) => {
        setListening(false);
        recognitionRef.current = null;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceError(copy.findObject.micDenied);
        } else {
          setVoiceError(copy.findObject.micError);
        }
      };

      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
      recognitionRef.current = null;
      setVoiceError(copy.findObject.micError);
    }
  };

  const handleToggleMic = async () => {
    if (transcribing) return;

    if (listening) {
      // Stop recording and send audio for transcription (do NOT discard)
      stopAllAudio(false);
      return;
    }

    setVoiceError(null);
    setFormError(null);
    setHeardMessage(null);

    if (!hasMediaRecorder) {
      startBrowserSpeechFallback();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];
      discardRecordingRef.current = false;

      const mimeType = pickAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const shouldDiscard = discardRecordingRef.current;
        const recordedType = recorder.mimeType || mimeType || 'audio/webm';
        const chunks = chunksRef.current;
        chunksRef.current = [];
        mediaRecorderRef.current = null;
        releaseStream();
        setListening(false);

        if (shouldDiscard || chunks.length === 0) return;

        const blob = new Blob(chunks, { type: recordedType });
        void transcribeBlob(blob, recordedType);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setListening(true);

      // Auto-stop after 5 seconds so users don't have to guess when to tap again
      autoStopTimerRef.current = window.setTimeout(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          discardRecordingRef.current = false;
          mediaRecorderRef.current.stop();
        }
      }, 5000);
    } catch (err: unknown) {
      releaseStream();
      setListening(false);
      const errName =
        typeof err === 'object' && err !== null && 'name' in err
          ? String((err as { name?: unknown }).name)
          : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setVoiceError(copy.findObject.micDenied);
      } else {
        startBrowserSpeechFallback();
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    stopAllAudio(true);
    const cleaned = objectName.trim();
    if (!cleaned) {
      setFormError(copy.findObject.missingNameError);
      inputRef.current?.focus();
      return;
    }
    onFind(cleaned);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopAllAudio(true);
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="find-object-dialog-title"
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0d1117] text-slate-950 dark:text-white border-t-2 sm:border-2 border-slate-300 dark:border-slate-600 p-5 sm:p-6 max-h-[90svh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
          <h2 id="find-object-dialog-title" className="text-2xl font-bold">
            {copy.findObject.dialogTitle}
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => {
              stopAllAudio(true);
              onClose();
            }}
            aria-label={copy.findObject.close}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 dark:bg-[#161b22] border border-slate-300 dark:border-slate-600 flex items-center justify-center text-slate-950 dark:text-white hover:bg-slate-200 dark:hover:bg-[#1f2630] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="py-5 space-y-4">
          <p className="text-base text-slate-800 dark:text-slate-200 leading-relaxed">
            {copy.findObject.instructions}
          </p>

          <button
            type="button"
            disabled={transcribing}
            onClick={() => void handleToggleMic()}
            aria-pressed={listening}
            className={`w-full min-h-[64px] px-5 rounded-2xl text-lg font-bold flex items-center justify-center gap-3 cursor-pointer transition-colors disabled:opacity-80 disabled:cursor-wait ${
              listening
                ? 'bg-[#B91C1C] hover:bg-[#991B1B] text-white'
                : 'bg-[#3730A3] hover:bg-[#312E81] dark:bg-[#4F46E5] dark:hover:bg-[#4338CA] text-white'
            }`}
          >
            {transcribing ? (
              <>
                <Loader2 className="w-6 h-6 shrink-0 animate-spin" aria-hidden="true" />
                <span>{copy.findObject.micProcessing}</span>
              </>
            ) : listening ? (
              <>
                <MicOff className="w-6 h-6 shrink-0" aria-hidden="true" />
                <span>{copy.findObject.micListening}</span>
              </>
            ) : (
              <>
                <Mic className="w-6 h-6 shrink-0" aria-hidden="true" />
                <span>{copy.findObject.micStart}</span>
              </>
            )}
          </button>

          {!speechInputSupported && (
            <p className="text-sm text-slate-700 dark:text-slate-300">
              {copy.findObject.micUnsupported}
            </p>
          )}

          {heardMessage && (
            <p
              role="status"
              aria-live="polite"
              className="text-sm font-bold text-[#0C5E44] dark:text-[#6EE7B7]"
            >
              {heardMessage}
            </p>
          )}

          {voiceError && (
            <p role="alert" className="text-sm font-bold text-red-800 dark:text-red-300">
              {voiceError}
            </p>
          )}

          <div>
            <label
              htmlFor="find-object-input"
              className="block text-sm font-bold text-slate-950 dark:text-white mb-1.5"
            >
              {copy.findObject.inputLabel}
            </label>
            <input
              ref={inputRef}
              id="find-object-input"
              type="text"
              maxLength={80}
              value={objectName}
              onChange={(e) => {
                setObjectName(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder={copy.findObject.inputPlaceholder}
              className="w-full min-h-[52px] px-4 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-lg"
            />
            {formError && (
              <p role="alert" className="mt-1.5 text-sm font-bold text-red-800 dark:text-red-300">
                {formError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={transcribing}
            className="w-full min-h-[60px] px-5 rounded-2xl bg-[#0B4DA2] hover:bg-[#083B7E] dark:bg-[#FFD12E] dark:hover:bg-[#FFE066] text-white dark:text-slate-950 text-lg font-bold flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-75"
          >
            <Search className="w-6 h-6 shrink-0" aria-hidden="true" />
            <span>
              {hasUploadedPhoto
                ? language === 'hi'
                  ? 'इस फोटो में खोजें'
                  : 'Check uploaded photo'
                : copy.findObject.submitButton}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
