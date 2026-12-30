import { Loader2, MessageSquare, Mic, MicOff, Phone, RefreshCw, Volume2, X } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { CopyBundle } from '../i18n';
import { AppLanguage } from '../types';
import { CapturedImage } from '../utils/imageCapture';
import { playSpeech, stopSpeaking, triggerFeedback, unlockAudio } from '../utils/speech';
import {
  blobToBase64,
  getSpeechRecognitionCtor,
  pickAudioMimeType,
  SpeechRecognitionEventLike,
  SpeechRecognitionLike,
} from '../utils/voiceCommands';

interface AskPhotoModalProps {
  open: boolean;
  copy: CopyBundle;
  language: AppLanguage;
  speechRate: number;
  autoSpeak: boolean;
  image: CapturedImage | null;
  familyTelHref: string;
  onOpenHelper: () => void;
  onClose: () => void;
}

interface QaItem {
  question: string;
  answer: string;
}

export function AskPhotoModal({
  open,
  copy,
  language,
  speechRate,
  autoSpeak,
  image,
  familyTelHref,
  onOpenHelper,
  onClose,
}: AskPhotoModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const autoStopTimerRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcribeAbortRef = useRef<AbortController | null>(null);
  const askAbortRef = useRef<AbortController | null>(null);
  const discardRecordingRef = useRef(false);

  const [question, setQuestion] = useState('');
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [heardMessage, setHeardMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastQuestion, setLastQuestion] = useState('');
  const [history, setHistory] = useState<QaItem[]>([]);

  const a = copy.askPhoto;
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
      if (askAbortRef.current) {
        askAbortRef.current.abort();
        askAbortRef.current = null;
      }
      return;
    }

    setQuestion('');
    setHeardMessage(null);
    setErrorMessage(null);
    setLastQuestion('');
    setHistory([]);
    setAsking(false);
    setTranscribing(false);

    const timer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        stopAllAudio(true);
        stopSpeaking();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
      stopAllAudio(true);
      if (askAbortRef.current) {
        askAbortRef.current.abort();
        askAbortRef.current = null;
      }
    };
  }, [onClose, open, stopAllAudio]);

  const speakText = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      void playSpeech({ text, language, rate: speechRate });
    },
    [language, speechRate]
  );

  if (!open) return null;

  const submitQuestion = async (rawQ: string) => {
    const cleaned = rawQ.trim();
    if (!cleaned) {
      setErrorMessage(a.missingQuestionError);
      inputRef.current?.focus();
      return;
    }
    if (!image) {
      setErrorMessage(a.noPhotoError);
      return;
    }

    unlockAudio();
    stopSpeaking();
    setErrorMessage(null);
    setLastQuestion(cleaned);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      triggerFeedback('error');
      const msg = copy.home.offlineError;
      setErrorMessage(msg);
      if (autoSpeak) speakText(msg);
      return;
    }

    setAsking(true);
    const controller = new AbortController();
    askAbortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 20000);

    try {
      const res = await fetch('/api/ask-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language,
          question: cleaned,
          mimeType: image.mimeType,
          imageBase64: image.base64,
        }),
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);

      const data = (await res.json().catch(() => ({}))) as {
        answer?: string;
        spokenText?: string;
        error?: string;
      };

      if (!res.ok || !data.answer) {
        throw new Error(data.error || a.requestError);
      }

      const answer = data.answer.trim();
      setHistory((prev) => [{ question: cleaned, answer }, ...prev]);
      setQuestion('');
      setHeardMessage(null);
      triggerFeedback('resultReady');
      if (autoSpeak) {
        speakText(data.spokenText || answer);
      }
    } catch (err: unknown) {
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
            : a.requestError;
      setErrorMessage(msg);
      if (autoSpeak) speakText(msg);
    } finally {
      if (askAbortRef.current === controller) {
        askAbortRef.current = null;
      }
      setAsking(false);
    }
  };

  const transcribeBlob = async (blob: Blob, rawMime: string) => {
    if (blob.size < 400) {
      setErrorMessage(copy.findObject.micError);
      return;
    }

    const controller = new AbortController();
    transcribeAbortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);
    setTranscribing(true);
    setErrorMessage(null);
    setHeardMessage(null);

    try {
      const audioBase64 = await blobToBase64(blob);
      const mimeType = (rawMime || blob.type || 'audio/webm').split(';')[0].trim();

      const res = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64, mimeType, language }),
        signal: controller.signal,
      });

      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || copy.findObject.micError);
      }

      const heard = (data.text || '').trim();
      if (!heard) {
        setErrorMessage(copy.findObject.micError);
        return;
      }

      setQuestion(heard);
      setHeardMessage(`${copy.findObject.micHeard} ${heard}`);
      void submitQuestion(heard);
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : copy.findObject.micError;
      setErrorMessage(msg);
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
      setErrorMessage(copy.findObject.micUnsupported);
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      let latestText = '';
      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i++) {
          const transcript = event.results[i]?.[0]?.transcript;
          if (transcript) parts.push(transcript);
        }
        const combined = parts.join(' ').trim();
        if (combined) {
          latestText = combined;
          setQuestion(combined);
          setHeardMessage(`${copy.findObject.micHeard} ${combined}`);
        }
      };

      recognition.onerror = (event: { error?: string }) => {
        setListening(false);
        recognitionRef.current = null;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setErrorMessage(copy.findObject.micDenied);
        } else {
          setErrorMessage(copy.findObject.micError);
        }
      };

      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
        if (latestText) {
          void submitQuestion(latestText);
        }
      };

      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
      recognitionRef.current = null;
      setErrorMessage(copy.findObject.micError);
    }
  };

  const handleToggleMic = async () => {
    if (transcribing || asking) return;
    unlockAudio();
    stopSpeaking();

    if (listening) {
      stopAllAudio(false);
      return;
    }

    setErrorMessage(null);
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
        setErrorMessage(copy.findObject.micDenied);
      } else {
        startBrowserSpeechFallback();
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    stopAllAudio(true);
    void submitQuestion(question);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopAllAudio(true);
          stopSpeaking();
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ask-photo-dialog-title"
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0d1117] text-slate-950 dark:text-white border-t-2 sm:border-2 border-slate-300 dark:border-slate-600 p-5 sm:p-6 max-h-[90svh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
          <h2 id="ask-photo-dialog-title" className="text-2xl font-bold">
            {a.dialogTitle}
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => {
              stopAllAudio(true);
              stopSpeaking();
              onClose();
            }}
            aria-label={a.close}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 dark:bg-[#161b22] border border-slate-300 dark:border-slate-600 flex items-center justify-center text-slate-950 dark:text-white hover:bg-slate-200 dark:hover:bg-[#1f2630] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="py-5 space-y-4">
          <p className="text-base text-slate-800 dark:text-slate-200 leading-relaxed">
            {a.instructions}
          </p>

          <button
            type="button"
            disabled={transcribing || asking}
            onClick={() => void handleToggleMic()}
            aria-pressed={listening}
            className={`w-full min-h-[60px] px-5 rounded-2xl text-lg font-bold flex items-center justify-center gap-3 cursor-pointer transition-colors disabled:opacity-80 disabled:cursor-wait ${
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
                <span>{a.micStart}</span>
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

          <div>
            <label
              htmlFor="ask-photo-input"
              className="block text-sm font-bold text-slate-950 dark:text-white mb-1.5"
            >
              {a.inputLabel}
            </label>
            <input
              ref={inputRef}
              id="ask-photo-input"
              type="text"
              maxLength={240}
              value={question}
              onChange={(e) => {
                setQuestion(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder={a.inputPlaceholder}
              className="w-full min-h-[52px] px-4 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-lg"
            />
          </div>

          <button
            type="submit"
            disabled={transcribing || asking}
            className="w-full min-h-[56px] px-5 rounded-2xl bg-[#0B4DA2] hover:bg-[#083B7E] dark:bg-[#FFD12E] dark:hover:bg-[#FFE066] text-white dark:text-slate-950 text-lg font-bold flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-75 disabled:cursor-wait"
          >
            {asking ? (
              <>
                <Loader2 className="w-5 h-5 shrink-0 animate-spin" aria-hidden="true" />
                <span>{a.askingBusy}</span>
              </>
            ) : (
              <>
                <MessageSquare className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>{a.submitButton}</span>
              </>
            )}
          </button>
        </form>

        {errorMessage && (
          <div
            role="alert"
            className="mb-4 rounded-xl bg-red-50 dark:bg-[#2a1215] border-2 border-red-700 dark:border-red-400 p-4 space-y-3"
          >
            <p className="text-base font-bold text-slate-950 dark:text-white">{errorMessage}</p>
            <div className="flex flex-wrap gap-2">
              {lastQuestion && (
                <button
                  type="button"
                  onClick={() => void submitQuestion(lastQuestion)}
                  className="min-h-[44px] px-4 rounded-lg bg-red-800 dark:bg-red-400 text-white dark:text-slate-950 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{copy.home.tryAgain}</span>
                </button>
              )}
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
                  onClick={() => {
                    stopAllAudio(true);
                    onClose();
                    onOpenHelper();
                  }}
                  aria-label={copy.home.callFamilyAria}
                  className="min-h-[44px] px-4 rounded-lg bg-[#0C5E44] dark:bg-[#127A59] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{copy.home.callFamilyButton}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {history.length > 0 && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-3" aria-live="polite">
            {history.map((item, idx) => (
              <div
                key={`${idx}-${item.question}`}
                className="rounded-xl bg-slate-100 dark:bg-[#161b22] border border-slate-300 dark:border-slate-700 p-4 space-y-2"
              >
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                  {item.question}
                </p>
                <p className="text-lg font-bold text-slate-950 dark:text-white leading-snug">
                  {item.answer}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    speakText(item.answer);
                  }}
                  className="min-h-[40px] px-3.5 rounded-lg bg-slate-950 dark:bg-[#FFD12E] text-white dark:text-slate-950 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{copy.home.repeatAudio}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
