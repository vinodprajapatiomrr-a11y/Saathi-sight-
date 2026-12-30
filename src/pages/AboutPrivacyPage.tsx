import { ArrowLeft, Check, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { CopyBundle } from '../i18n';
import { PageId } from '../types';

interface AboutPrivacyPageProps {
  copy: CopyBundle;
  onNavigate: (page: PageId) => void;
  onResetPrefs: () => void;
}

export function AboutPrivacyPage({
  copy,
  onNavigate,
  onResetPrefs,
}: AboutPrivacyPageProps) {
  const [resetDone, setResetDone] = useState(false);

  const handleReset = () => {
    onResetPrefs();
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 4000);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-28 md:py-10">
      <header className="mb-10 pb-6 border-b-2 border-slate-300 dark:border-slate-700">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white mb-3">
          {copy.about.heading}
        </h1>
        <p className="text-lg sm:text-xl text-slate-800 dark:text-slate-200 leading-relaxed max-w-2xl">
          {copy.about.lead}
        </p>
      </header>

      {/* Mission */}
      <section aria-labelledby="mission-heading" className="mb-12">
        <h2
          id="mission-heading"
          className="text-2xl font-bold text-slate-950 dark:text-white mb-3"
        >
          {copy.about.missionHeading}
        </h2>
        <p className="text-base sm:text-lg text-slate-800 dark:text-slate-200 leading-relaxed max-w-[65ch]">
          {copy.about.missionBody}
        </p>
      </section>

      {/* Privacy commitments */}
      <section aria-labelledby="privacy-heading" className="mb-12">
        <h2
          id="privacy-heading"
          className="text-2xl font-bold text-slate-950 dark:text-white mb-5"
        >
          {copy.about.privacyHeading}
        </h2>
        <div className="divide-y divide-slate-300 dark:divide-slate-700 border-y border-slate-300 dark:border-slate-700">
          {copy.about.privacyPoints.map((point) => (
            <article key={point.title} className="py-5">
              <h3 className="text-xl font-bold text-slate-950 dark:text-white mb-1.5">
                {point.title}
              </h3>
              <p className="text-base sm:text-lg text-slate-800 dark:text-slate-200 leading-relaxed max-w-[65ch]">
                {point.body}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Safety & limitations */}
      <section
        aria-labelledby="limitations-heading"
        className="mb-12 rounded-2xl bg-[#FFF6D6] dark:bg-[#2a230b] border-2 border-[#C79200] dark:border-[#FFD12E] p-5 sm:p-6"
      >
        <h2
          id="limitations-heading"
          className="text-xl font-bold text-slate-950 dark:text-white mb-2"
        >
          {copy.about.safetyHeading}
        </h2>
        <p className="text-base sm:text-lg text-slate-900 dark:text-slate-100 leading-relaxed max-w-[65ch]">
          {copy.about.safetyBody}
        </p>
      </section>

      {/* Clear browser settings */}
      <section
        aria-labelledby="browser-settings-heading"
        className="mb-10 pt-6 border-t border-slate-300 dark:border-slate-700"
      >
        <h2
          id="browser-settings-heading"
          className="text-xl font-bold text-slate-950 dark:text-white mb-2"
        >
          {copy.about.preferencesHeading}
        </h2>
        <p className="text-base text-slate-800 dark:text-slate-200 leading-relaxed max-w-[65ch] mb-4">
          {copy.about.preferencesBody}
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[48px] px-5 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-base font-bold inline-flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-[#1f2630] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{copy.about.resetPrefsButton}</span>
          </button>

          {resetDone && (
            <p
              role="status"
              aria-live="polite"
              className="text-base font-bold text-[#0C5E44] dark:text-[#6EE7B7] inline-flex items-center gap-1.5"
            >
              <Check className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{copy.about.resetPrefsDone}</span>
            </p>
          )}
        </div>
      </section>

      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="min-h-[52px] px-6 rounded-xl bg-[#0B4DA2] dark:bg-[#FFD12E] text-white dark:text-slate-950 text-base sm:text-lg font-bold inline-flex items-center gap-2.5 hover:bg-[#083B7E] dark:hover:bg-[#ffe066] cursor-pointer"
      >
        <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
        <span>{copy.about.backToHome}</span>
      </button>
    </div>
  );
}
