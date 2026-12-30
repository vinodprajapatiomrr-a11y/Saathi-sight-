import { ArrowLeft, ArrowRight, Check, Play, Volume2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CopyBundle } from '../i18n';
import { AppLanguage } from '../types';
import { playSpeech, stopSpeaking, unlockAudio, vibrate } from '../utils/speech';

interface TutorialModalProps {
  open: boolean;
  copy: CopyBundle;
  language: AppLanguage;
  speechRate: number;
  autoSpeak: boolean;
  onComplete: () => void;
  onSkip: () => void;
}

export function TutorialModal({
  open,
  copy,
  language,
  speechRate,
  autoSpeak,
  onComplete,
  onSkip,
}: TutorialModalProps) {
  const startBtnRef = useRef<HTMLButtonElement | null>(null);
  const t = copy.tutorial;
  // step === -1 means the welcome screen (tutorial starts only after tapping "Start")
  const [step, setStep] = useState(-1);

  const speakText = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      void playSpeech({
        text,
        language,
        rate: speechRate,
      });
    },
    [language, speechRate]
  );

  useEffect(() => {
    if (!open) {
      stopSpeaking();
      return;
    }

    setStep(-1);
    const timer = window.setTimeout(() => {
      startBtnRef.current?.focus();
    }, 40);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        stopSpeaking();
        onSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onSkip, open]);

  if (!open) return null;

  const totalSteps = t.steps.length;
  const activeStep = step >= 0 && step < totalSteps ? t.steps[step] : null;
  const isLastStep = step === totalSteps - 1;

  const handleStart = () => {
    unlockAudio();
    vibrate(30);
    setStep(0);
    if (autoSpeak && t.steps[0]) {
      speakText(`${t.steps[0].title}. ${t.steps[0].body}`);
    }
  };

  const handleNext = () => {
    unlockAudio();
    vibrate(25);
    if (isLastStep) {
      stopSpeaking();
      onComplete();
      return;
    }
    const nextIdx = step + 1;
    setStep(nextIdx);
    const nextStep = t.steps[nextIdx];
    if (autoSpeak && nextStep) {
      speakText(`${nextStep.title}. ${nextStep.body}`);
    }
  };

  const handlePrev = () => {
    if (step <= 0) return;
    unlockAudio();
    vibrate(20);
    const prevIdx = step - 1;
    setStep(prevIdx);
    const prevStep = t.steps[prevIdx];
    if (autoSpeak && prevStep) {
      speakText(`${prevStep.title}. ${prevStep.body}`);
    }
  };

  const handleRepeat = () => {
    unlockAudio();
    vibrate(20);
    if (activeStep) {
      speakText(`${activeStep.title}. ${activeStep.body}`);
    } else {
      speakText(`${t.welcomeTitle}. ${t.welcomeBody}`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopSpeaking();
          onSkip();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-dialog-title"
        aria-describedby="tutorial-dialog-body"
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0d1117] text-slate-950 dark:text-white border-t-2 sm:border-2 border-slate-300 dark:border-slate-600 p-5 sm:p-6 max-h-[90svh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-700">
          <div className="min-w-0">
            {activeStep && (
              <p className="text-xs font-bold text-[#0B4DA2] dark:text-[#FFD12E] tabular-nums mb-0.5">
                {step + 1} / {totalSteps}
              </p>
            )}
            <h2
              id="tutorial-dialog-title"
              aria-live="polite"
              className="text-xl sm:text-2xl font-bold leading-tight"
            >
              {activeStep ? activeStep.title : t.welcomeTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRepeat}
              aria-label={copy.home.repeatAudio}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 dark:bg-[#161b22] border border-slate-300 dark:border-slate-600 flex items-center justify-center cursor-pointer"
            >
              <Volume2 className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                onSkip();
              }}
              aria-label={t.skipButton}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 dark:bg-[#161b22] border border-slate-300 dark:border-slate-600 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="py-5 space-y-5">
          <p
            id="tutorial-dialog-body"
            aria-live="polite"
            className="text-lg text-slate-900 dark:text-slate-100 leading-relaxed"
          >
            {activeStep ? activeStep.body : t.welcomeBody}
          </p>

          {step === -1 ? (
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                ref={startBtnRef}
                type="button"
                onClick={handleStart}
                className="flex-1 min-h-[60px] px-6 rounded-2xl bg-[#0B4DA2] hover:bg-[#083B7E] dark:bg-[#FFD12E] dark:hover:bg-[#FFE066] text-white dark:text-slate-950 text-xl font-bold inline-flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <Play className="w-6 h-6 shrink-0 fill-current" aria-hidden="true" />
                <span>{t.startButton}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  onSkip();
                }}
                className="min-h-[60px] px-6 rounded-2xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-lg font-bold cursor-pointer"
              >
                {t.skipButton}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-3">
                {step > 0 && (
                  <button
                    type="button"
                    onClick={handlePrev}
                    className="min-h-[54px] px-4 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-base font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>{t.prevButton}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleNext}
                  className="flex-1 min-h-[54px] px-6 rounded-xl bg-[#0B4DA2] hover:bg-[#083B7E] dark:bg-[#FFD12E] dark:hover:bg-[#FFE066] text-white dark:text-slate-950 text-lg font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isLastStep ? (
                    <>
                      <Check className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>{t.doneButton}</span>
                    </>
                  ) : (
                    <>
                      <span>{t.nextButton}</span>
                      <ArrowRight className="w-5 h-5 shrink-0" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  onSkip();
                }}
                className="w-full min-h-[44px] px-4 rounded-xl text-slate-700 dark:text-slate-300 text-base font-bold hover:underline cursor-pointer"
              >
                {t.skipButton}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
