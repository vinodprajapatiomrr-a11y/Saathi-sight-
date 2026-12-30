import {
  ChevronLeft,
  ChevronRight,
  FileText,
  FileUp,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Phone,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { CopyBundle } from '../i18n';
import { AppLanguage } from '../types';
import { playSpeech, stopSpeaking, triggerFeedback, unlockAudio, vibrate } from '../utils/speech';
import {
  blobToBase64,
  getSpeechRecognitionCtor,
  pickAudioMimeType,
  SpeechRecognitionEventLike,
  SpeechRecognitionLike,
} from '../utils/voiceCommands';

const MAX_DOC_BYTES = 6 * 1024 * 1024; // 6 MB limit

interface LoadedDocument {
  fileName: string;
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png';
  base64: string;
}

interface QaItem {
  question: string;
  answer: string;
}

interface DocumentReaderModalProps {
  open: boolean;
  copy: CopyBundle;
  language: AppLanguage;
  speechRate: number;
  autoSpeak: boolean;
  familyTelHref: string;
  onOpenHelper: () => void;
  onClose: () => void;
}

function resolveDocMime(file: File): 'application/pdf' | 'image/jpeg' | 'image/png' | null {
  const type = (file.type || '').toLowerCase().trim();
  if (type === 'application/pdf') return 'application/pdf';
  if (type === 'image/jpeg' || type === 'image/jpg') return 'image/jpeg';
  if (type === 'image/png') return 'image/png';

  const name = (file.name || '').toLowerCase();
  if (name.endsWith('.pdf')) return 'application/pdf';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.png')) return 'image/png';
  return null;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Could not read this file.'));
    reader.readAsDataURL(file);
  });
}

export function DocumentReaderModal({
  open,
  copy,
  language,
  speechRate,
  autoSpeak,
  familyTelHref,
  onOpenHelper,
  onClose,
}: DocumentReaderModalProps) {
  const d = copy.documentReader;
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const questionInputRef = useRef<HTMLInputElement | null>(null);

  const docRef = useRef<LoadedDocument | null>(null);
  const requestAbortRef = useRef<AbortController | null>(null);
  const readingActiveRef = useRef(false);
  const lineIndexRef = useRef(0);
  const linesRef = useRef<string[]>([]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const autoStopTimerRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const discardRecordingRef = useRef(false);

  const [docMeta, setDocMeta] = useState<{ fileName: string; mimeType: string } | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [lineIndex, setLineIndex] = useState(0);
  const [isReading, setIsReading] = useState(false);
  const [hasPaused, setHasPaused] = useState(false);

  const [loadingDoc, setLoadingDoc] = useState(false);
  const [loadingAction, setLoadingAction] = useState<'summarise' | 'ask' | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [qaHistory, setQaHistory] = useState<QaItem[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryKind, setRetryKind] = useState<'read' | 'summarise' | 'ask' | null>(null);
  const [lastQuestion, setLastQuestion] = useState('');
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    linesRef.current = lines;
  }, [lines]);

  useEffect(() => {
    lineIndexRef.current = lineIndex;
  }, [lineIndex]);

  const releaseMic = useCallback(() => {
    if (autoStopTimerRef.current !== null) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const stopAllMic = useCallback(
    (discard = true) => {
      discardRecordingRef.current = discard;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          releaseMic();
        }
      } else {
        releaseMic();
      }
      if (discard) {
        mediaRecorderRef.current = null;
        chunksRef.current = [];
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }
      setListening(false);
      if (discard) setTranscribing(false);
    },
    [releaseMic]
  );

  const stopReadingPlayback = useCallback((markPaused = false) => {
    readingActiveRef.current = false;
    setIsReading(false);
    setHasPaused(markPaused);
    stopSpeaking();
  }, []);

  const clearDocumentMemory = useCallback(() => {
    stopReadingPlayback(false);
    stopAllMic(true);
    if (requestAbortRef.current) {
      requestAbortRef.current.abort();
      requestAbortRef.current = null;
    }
    // Clear uploaded document bytes immediately from memory (never saved)
    docRef.current = null;
    setDocMeta(null);
    setLines([]);
    linesRef.current = [];
    setLineIndex(0);
    lineIndexRef.current = 0;
    setSummary(null);
    setQaHistory([]);
    setQuestion('');
    setLastQuestion('');
    setErrorMessage(null);
    setRetryKind(null);
    setLoadingDoc(false);
    setLoadingAction(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [stopAllMic, stopReadingPlayback]);

  useEffect(() => {
    if (!open) {
      clearDocumentMemory();
      return;
    }

    const timer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        clearDocumentMemory();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [clearDocumentMemory, onClose, open]);

  const speakSingleLine = useCallback(
    (index: number, autoAdvance: boolean) => {
      const list = linesRef.current;
      if (index < 0 || index >= list.length) {
        readingActiveRef.current = false;
        setIsReading(false);
        return;
      }
      const lineText = list[index];
      lineIndexRef.current = index;
      setLineIndex(index);
      setAnnouncement(lineText);
      readingActiveRef.current = autoAdvance;
      setIsReading(autoAdvance);
      setHasPaused(false);

      void playSpeech({
        text: lineText,
        language,
        rate: speechRate,
        onEnd: () => {
          if (!autoAdvance || !readingActiveRef.current) return;
          const next = index + 1;
          if (next < linesRef.current.length) {
            speakSingleLine(next, true);
          } else {
            readingActiveRef.current = false;
            setIsReading(false);
            setHasPaused(false);
          }
        },
      });
    },
    [language, speechRate]
  );

  const speakNotice = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      setAnnouncement(text);
      void playSpeech({ text, language, rate: speechRate });
    },
    [language, speechRate]
  );

  const extractDocument = useCallback(
    async (doc: LoadedDocument) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        triggerFeedback('error');
        setErrorMessage(copy.home.offlineError);
        setRetryKind('read');
        if (autoSpeak) speakNotice(copy.home.offlineError);
        return;
      }

      stopReadingPlayback(false);
      setErrorMessage(null);
      setRetryKind(null);
      setLoadingDoc(true);
      setSummary(null);
      setQaHistory([]);

      const controller = new AbortController();
      requestAbortRef.current = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 20000);

      try {
        const res = await fetch('/api/document-read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            language,
            mimeType: doc.mimeType,
            fileBase64: doc.base64,
            fileName: doc.fileName,
          }),
          signal: controller.signal,
        });
        window.clearTimeout(timeoutId);

        const data = (await res.json().catch(() => ({}))) as {
          lines?: string[];
          error?: string;
        };

        if (!res.ok || !Array.isArray(data.lines) || data.lines.length === 0) {
          throw new Error(data.error || d.readError);
        }

        const extracted = data.lines.map((l) => l.trim()).filter(Boolean);
        linesRef.current = extracted;
        setLines(extracted);
        lineIndexRef.current = 0;
        setLineIndex(0);
        setHasPaused(false);
        triggerFeedback('resultReady');

        if (autoSpeak) {
          speakSingleLine(0, true);
        } else {
          setAnnouncement(extracted[0] || '');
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
              : d.readError;
        setErrorMessage(msg);
        setRetryKind('read');
        if (autoSpeak) speakNotice(msg);
      } finally {
        if (requestAbortRef.current === controller) {
          requestAbortRef.current = null;
        }
        setLoadingDoc(false);
      }
    },
    [
      autoSpeak,
      copy.home.offlineError,
      copy.home.timeoutError,
      d.readError,
      language,
      speakNotice,
      speakSingleLine,
      stopReadingPlayback,
    ]
  );

  const runDocumentAction = useCallback(
    async (action: 'summarise' | 'ask', qText?: string) => {
      const doc = docRef.current;
      if (!doc) {
        setErrorMessage(d.noDocumentError);
        return;
      }
      const cleanedQ = (qText ?? '').trim();
      if (action === 'ask' && !cleanedQ) {
        setErrorMessage(copy.askPhoto.missingQuestionError);
        questionInputRef.current?.focus();
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        triggerFeedback('error');
        setErrorMessage(copy.home.offlineError);
        setRetryKind(action);
        if (autoSpeak) speakNotice(copy.home.offlineError);
        return;
      }

      stopReadingPlayback(true);
      setErrorMessage(null);
      setRetryKind(null);
      if (action === 'ask') setLastQuestion(cleanedQ);
      setLoadingAction(action);

      const controller = new AbortController();
      requestAbortRef.current = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 20000);

      try {
        const res = await fetch('/api/document-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            language,
            action,
            question: action === 'ask' ? cleanedQ : undefined,
            mimeType: doc.mimeType,
            fileBase64: doc.base64,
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
          throw new Error(data.error || d.readError);
        }

        const answer = data.answer.trim();
        if (action === 'summarise') {
          setSummary(answer);
        } else {
          setQaHistory((prev) => [{ question: cleanedQ, answer }, ...prev]);
          setQuestion('');
        }
        triggerFeedback('resultReady');
        if (autoSpeak) {
          speakNotice(data.spokenText || answer);
        } else {
          setAnnouncement(answer);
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
              : d.readError;
        setErrorMessage(msg);
        setRetryKind(action);
        if (autoSpeak) speakNotice(msg);
      } finally {
        if (requestAbortRef.current === controller) {
          requestAbortRef.current = null;
        }
        setLoadingAction(null);
      }
    },
    [
      autoSpeak,
      copy.askPhoto.missingQuestionError,
      copy.home.offlineError,
      copy.home.timeoutError,
      d.noDocumentError,
      d.readError,
      language,
      speakNotice,
      stopReadingPlayback,
    ]
  );

  if (!open) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    unlockAudio();
    setErrorMessage(null);
    setRetryKind(null);

    const mimeType = resolveDocMime(file);
    if (!mimeType) {
      triggerFeedback('error');
      setErrorMessage(d.invalidTypeError);
      if (autoSpeak) speakNotice(d.invalidTypeError);
      return;
    }

    if (file.size > MAX_DOC_BYTES) {
      triggerFeedback('error');
      setErrorMessage(d.fileTooLargeError);
      if (autoSpeak) speakNotice(d.fileTooLargeError);
      return;
    }

    try {
      const base64 = await fileToBase64(file);
      const loaded: LoadedDocument = { fileName: file.name, mimeType, base64 };
      docRef.current = loaded;
      setDocMeta({ fileName: file.name, mimeType });
      triggerFeedback('photoTaken');
      void extractDocument(loaded);
    } catch {
      triggerFeedback('error');
      setErrorMessage(d.readError);
      if (autoSpeak) speakNotice(d.readError);
    }
  };

  const handleToggleMic = async () => {
    if (transcribing || loadingAction || loadingDoc) return;
    unlockAudio();
    stopReadingPlayback(true);

    if (listening) {
      stopAllMic(false);
      return;
    }

    setErrorMessage(null);

    const hasMediaRecorder =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined';

    const startSpeechFallback = () => {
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
        let latest = '';
        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          const parts: string[] = [];
          for (let i = 0; i < event.results.length; i++) {
            const t = event.results[i]?.[0]?.transcript;
            if (t) parts.push(t);
          }
          const combined = parts.join(' ').trim();
          if (combined) {
            latest = combined;
            setQuestion(combined);
          }
        };
        recognition.onerror = (event: { error?: string }) => {
          setListening(false);
          recognitionRef.current = null;
          setErrorMessage(
            event.error === 'not-allowed' || event.error === 'service-not-allowed'
              ? copy.findObject.micDenied
              : copy.findObject.micError
          );
        };
        recognition.onend = () => {
          setListening(false);
          recognitionRef.current = null;
          if (latest) void runDocumentAction('ask', latest);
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

    if (!hasMediaRecorder) {
      startSpeechFallback();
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
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        const shouldDiscard = discardRecordingRef.current;
        const recordedType = recorder.mimeType || mimeType || 'audio/webm';
        const chunks = chunksRef.current;
        chunksRef.current = [];
        mediaRecorderRef.current = null;
        releaseMic();
        setListening(false);

        if (shouldDiscard || chunks.length === 0) return;

        const blob = new Blob(chunks, { type: recordedType });
        if (blob.size < 400) {
          setErrorMessage(copy.findObject.micError);
          return;
        }

        void (async () => {
          setTranscribing(true);
          try {
            const audioBase64 = await blobToBase64(blob);
            const cleanMime = (recordedType || 'audio/webm').split(';')[0].trim();
            const res = await fetch('/api/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioBase64, mimeType: cleanMime, language }),
            });
            const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
            if (!res.ok) throw new Error(data.error || copy.findObject.micError);
            const heard = (data.text || '').trim();
            if (!heard) {
              setErrorMessage(copy.findObject.micError);
              return;
            }
            setQuestion(heard);
            void runDocumentAction('ask', heard);
          } catch (err: unknown) {
            setErrorMessage(err instanceof Error ? err.message : copy.findObject.micError);
          } finally {
            setTranscribing(false);
          }
        })();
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
      releaseMic();
      setListening(false);
      const errName =
        typeof err === 'object' && err !== null && 'name' in err
          ? String((err as { name?: unknown }).name)
          : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setErrorMessage(copy.findObject.micDenied);
      } else {
        startSpeechFallback();
      }
    }
  };

  const handleAskSubmit = (e: FormEvent) => {
    e.preventDefault();
    stopAllMic(true);
    void runDocumentAction('ask', question);
  };

  const hasLines = lines.length > 0;
  const activeLine = hasLines ? lines[Math.min(lineIndex, lines.length - 1)] : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          clearDocumentMemory();
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="doc-reader-dialog-title"
        className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0d1117] text-slate-950 dark:text-white border-t-2 sm:border-2 border-slate-300 dark:border-slate-600 p-5 sm:p-6 max-h-[92svh] overflow-y-auto"
      >
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {announcement}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf,image/jpeg,image/png,.jpg,.jpeg,.png"
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
        />

        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-700">
          <h2 id="doc-reader-dialog-title" className="text-2xl font-bold flex items-center gap-2.5">
            <FileText className="w-6 h-6 text-[#0B4DA2] dark:text-[#FFD12E] shrink-0" aria-hidden="true" />
            <span>{d.dialogTitle}</span>
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => {
              clearDocumentMemory();
              onClose();
            }}
            aria-label={d.close}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 dark:bg-[#161b22] border border-slate-300 dark:border-slate-600 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="py-5 space-y-5">
          <p className="text-base text-slate-800 dark:text-slate-200 leading-relaxed">
            {d.instructions}
          </p>

          <p className="text-sm font-bold text-[#0C5E44] dark:text-[#6EE7B7]">
            {d.privacyNote}
          </p>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={loadingDoc}
              onClick={() => {
                unlockAudio();
                vibrate(25);
                fileInputRef.current?.click();
              }}
              className="flex-1 min-h-[56px] px-5 rounded-2xl bg-[#0B4DA2] hover:bg-[#083B7E] dark:bg-[#FFD12E] dark:hover:bg-[#FFE066] text-white dark:text-slate-950 text-lg font-bold inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-75"
            >
              {loadingDoc ? (
                <>
                  <Loader2 className="w-5 h-5 shrink-0 animate-spin" aria-hidden="true" />
                  <span>{d.readingBusy}</span>
                </>
              ) : (
                <>
                  <FileUp className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>{docMeta ? d.chooseAnotherButton : d.chooseFileButton}</span>
                </>
              )}
            </button>

            {docMeta && (
              <button
                type="button"
                onClick={() => {
                  vibrate(20);
                  clearDocumentMemory();
                }}
                className="min-h-[56px] px-4 rounded-2xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-base font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>{d.removeButton}</span>
              </button>
            )}
          </div>

          {docMeta && (
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300 truncate">
              {docMeta.fileName}
            </p>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-[#2a1215] border-2 border-red-700 dark:border-red-400 p-4 space-y-3"
            >
              <p className="text-base font-bold text-slate-950 dark:text-white">{errorMessage}</p>
              <div className="flex flex-wrap gap-2">
                {retryKind && docRef.current && (
                  <button
                    type="button"
                    onClick={() => {
                      if (retryKind === 'read' && docRef.current) {
                        void extractDocument(docRef.current);
                      } else if (retryKind === 'summarise') {
                        void runDocumentAction('summarise');
                      } else if (retryKind === 'ask' && lastQuestion) {
                        void runDocumentAction('ask', lastQuestion);
                      }
                    }}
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
                      clearDocumentMemory();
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

          {hasLines && (
            <section className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-700">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-950 dark:text-white">
                  {d.readerHeading}
                </h3>
                <span className="text-sm font-bold tabular-nums text-[#0B4DA2] dark:text-[#FFD12E]">
                  {lineIndex + 1} / {lines.length}
                </span>
              </div>

              <div
                aria-live="polite"
                className="rounded-xl bg-[#FFF6D6] dark:bg-[#2a230b] border-2 border-[#C79200] dark:border-[#FFD12E] p-4"
              >
                <p className="text-xl font-bold text-slate-950 dark:text-white leading-snug">
                  {activeLine}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    vibrate(25);
                    if (isReading) {
                      stopReadingPlayback(true);
                    } else {
                      speakSingleLine(lineIndexRef.current, true);
                    }
                  }}
                  className="min-h-[50px] px-3 rounded-xl bg-slate-950 dark:bg-[#FFD12E] text-white dark:text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isReading ? (
                    <>
                      <Pause className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{d.pauseButton}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 shrink-0 fill-current" aria-hidden="true" />
                      <span>{hasPaused ? d.continueButton : d.readButton}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={lineIndex <= 0}
                  onClick={() => {
                    unlockAudio();
                    vibrate(20);
                    speakSingleLine(Math.max(0, lineIndexRef.current - 1), false);
                  }}
                  className="min-h-[50px] px-3 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-sm font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{d.prevLineButton}</span>
                </button>

                <button
                  type="button"
                  disabled={lineIndex >= lines.length - 1}
                  onClick={() => {
                    unlockAudio();
                    vibrate(20);
                    speakSingleLine(Math.min(lines.length - 1, lineIndexRef.current + 1), false);
                  }}
                  className="min-h-[50px] px-3 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-sm font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <span>{d.nextLineButton}</span>
                  <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    vibrate(20);
                    speakSingleLine(lineIndexRef.current, false);
                  }}
                  className="min-h-[50px] px-3 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{d.repeatButton}</span>
                </button>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  disabled={loadingAction !== null}
                  onClick={() => {
                    unlockAudio();
                    vibrate(25);
                    void runDocumentAction('summarise');
                  }}
                  className="w-full min-h-[52px] px-4 rounded-xl bg-[#0C5E44] hover:bg-[#094834] dark:bg-[#127A59] dark:hover:bg-[#17946C] text-white text-base font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
                >
                  {loadingAction === 'summarise' ? (
                    <>
                      <Loader2 className="w-5 h-5 shrink-0 animate-spin" aria-hidden="true" />
                      <span>{d.summarisingBusy}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>{d.summariseButton}</span>
                    </>
                  )}
                </button>
              </div>

              {summary && (
                <div className="rounded-xl bg-emerald-50 dark:bg-[#0f241d] border-2 border-[#0C5E44] dark:border-[#6EE7B7] p-4 space-y-2">
                  <h4 className="text-sm font-bold text-[#0C5E44] dark:text-[#6EE7B7]">
                    {d.summaryHeading}
                  </h4>
                  <p className="text-base sm:text-lg text-slate-950 dark:text-white leading-relaxed">
                    {summary}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      speakNotice(summary);
                    }}
                    className="min-h-[40px] px-3.5 rounded-lg bg-[#0C5E44] dark:bg-[#6EE7B7] text-white dark:text-slate-950 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{d.repeatButton}</span>
                  </button>
                </div>
              )}

              <form
                onSubmit={handleAskSubmit}
                className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-3"
              >
                <h4 className="text-base font-bold text-slate-950 dark:text-white">
                  {d.askHeading}
                </h4>

                <button
                  type="button"
                  disabled={transcribing || loadingAction !== null}
                  onClick={() => void handleToggleMic()}
                  aria-pressed={listening}
                  className={`w-full min-h-[52px] px-4 rounded-xl text-base font-bold inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-75 ${
                    listening
                      ? 'bg-[#B91C1C] text-white'
                      : 'bg-[#3730A3] hover:bg-[#312E81] dark:bg-[#4F46E5] dark:hover:bg-[#4338CA] text-white'
                  }`}
                >
                  {transcribing ? (
                    <>
                      <Loader2 className="w-5 h-5 shrink-0 animate-spin" aria-hidden="true" />
                      <span>{copy.findObject.micProcessing}</span>
                    </>
                  ) : listening ? (
                    <>
                      <MicOff className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>{copy.findObject.micListening}</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>{copy.askPhoto.micStart}</span>
                    </>
                  )}
                </button>

                <div>
                  <label htmlFor="doc-question-input" className="sr-only">
                    {copy.askPhoto.inputLabel}
                  </label>
                  <input
                    ref={questionInputRef}
                    id="doc-question-input"
                    type="text"
                    maxLength={260}
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder={d.askPlaceholder}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-base"
                  />
                </div>

                <button
                  type="submit"
                  disabled={transcribing || loadingAction !== null}
                  className="w-full min-h-[50px] px-4 rounded-xl bg-[#0B4DA2] hover:bg-[#083B7E] dark:bg-[#FFD12E] dark:hover:bg-[#FFE066] text-white dark:text-slate-950 text-base font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
                >
                  {loadingAction === 'ask' ? (
                    <>
                      <Loader2 className="w-5 h-5 shrink-0 animate-spin" aria-hidden="true" />
                      <span>{copy.askPhoto.askingBusy}</span>
                    </>
                  ) : (
                    <>
                      <MessageSquare className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>{copy.askPhoto.submitButton}</span>
                    </>
                  )}
                </button>
              </form>

              {qaHistory.length > 0 && (
                <div className="space-y-3" aria-live="polite">
                  {qaHistory.map((item, idx) => (
                    <div
                      key={`${idx}-${item.question}`}
                      className="rounded-xl bg-slate-100 dark:bg-[#161b22] border border-slate-300 dark:border-slate-700 p-4 space-y-2"
                    >
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                        {item.question}
                      </p>
                      <p className="text-base sm:text-lg font-bold text-slate-950 dark:text-white leading-snug">
                        {item.answer}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          unlockAudio();
                          speakNotice(item.answer);
                        }}
                        className="min-h-[40px] px-3.5 rounded-lg bg-slate-950 dark:bg-[#FFD12E] text-white dark:text-slate-950 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{d.repeatButton}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
