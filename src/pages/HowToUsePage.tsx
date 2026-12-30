import { ArrowLeft, Banknote, Eye, FileText, Pill, Play } from 'lucide-react';
import { CopyBundle } from '../i18n';
import { PageId, ScanCategory } from '../types';

interface HowToUsePageProps {
  copy: CopyBundle;
  onNavigate: (page: PageId) => void;
  onReplayTutorial: () => void;
}

const CATEGORY_ICON_MAP: Record<Exclude<ScanCategory, 'unsure'>, typeof Eye> = {
  medicine: Pill,
  money: Banknote,
  document: FileText,
  other: Eye,
};

const CATEGORY_SWATCH_MAP: Record<Exclude<ScanCategory, 'unsure'>, string> = {
  medicine: 'bg-red-800 text-white dark:bg-red-400 dark:text-slate-950',
  money: 'bg-[#F5B700] text-[#0B0F17] dark:bg-[#FFD12E]',
  document: 'bg-[#0C5E44] text-white dark:bg-[#127A59]',
  other: 'bg-[#0B4DA2] text-white dark:bg-[#1D6AD6]',
};

export function HowToUsePage({ copy, onNavigate, onReplayTutorial }: HowToUsePageProps) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-28 md:py-10">
      <header className="mb-10 pb-6 border-b-2 border-slate-300 dark:border-slate-700">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white mb-3">
          {copy.how.heading}
        </h1>
        <p className="text-lg sm:text-xl text-slate-800 dark:text-slate-200 leading-relaxed max-w-2xl">
          {copy.how.lead}
        </p>
      </header>

      <section aria-labelledby="steps-heading" className="mb-12">
        <h2
          id="steps-heading"
          className="text-2xl font-bold text-slate-950 dark:text-white mb-6"
        >
          {copy.how.stepsHeading}
        </h2>
        <ol className="divide-y divide-slate-300 dark:divide-slate-700 border-y border-slate-300 dark:border-slate-700">
          {copy.how.steps.map((step) => (
            <li key={step.num} className="py-5 flex gap-4 sm:gap-6 items-start">
              <span className="text-2xl font-bold tabular-nums text-[#0B4DA2] dark:text-[#FFD12E] shrink-0 w-9">
                {step.num}
              </span>
              <div>
                <h3 className="text-xl font-bold text-slate-950 dark:text-white mb-1.5">
                  {step.title}
                </h3>
                <p className="text-base sm:text-lg text-slate-800 dark:text-slate-200 leading-relaxed max-w-[65ch]">
                  {step.body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="categories-heading" className="mb-12">
        <h2
          id="categories-heading"
          className="text-2xl font-bold text-slate-950 dark:text-white mb-2"
        >
          {copy.how.categoriesHeading}
        </h2>
        <p className="text-base sm:text-lg text-slate-700 dark:text-slate-300 mb-6">
          {copy.how.categoriesIntro}
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
          {copy.how.categoryDetails.map((item) => {
            const Icon = CATEGORY_ICON_MAP[item.category];
            return (
              <article
                key={item.category}
                className="flex flex-col rounded-2xl bg-white dark:bg-[#161b22] border border-slate-300 dark:border-slate-700 p-5"
              >
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center mb-4 ${CATEGORY_SWATCH_MAP[item.category]}`}
                >
                  <Icon className="w-6 h-6" strokeWidth={2.3} aria-hidden="true" />
                </div>
                <h3 className="text-xl font-bold text-slate-950 dark:text-white mb-2">
                  {item.title}
                </h3>
                <p className="text-base text-slate-800 dark:text-slate-200 leading-relaxed mb-3">
                  {item.rule}
                </p>
                <p className="mt-auto pt-3 border-t border-slate-200 dark:border-slate-700 text-sm sm:text-[15px] text-slate-700 dark:text-slate-300 leading-relaxed">
                  {item.tip}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="tips-heading" className="mb-12">
        <h2
          id="tips-heading"
          className="text-2xl font-bold text-slate-950 dark:text-white mb-4"
        >
          {copy.how.tipsHeading}
        </h2>
        <ul className="space-y-3 list-disc pl-6 text-base sm:text-lg text-slate-800 dark:text-slate-200 leading-relaxed max-w-[65ch]">
          {copy.how.tips.map((tip, idx) => (
            <li key={idx}>{tip}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="shortcuts-heading" className="mb-12">
        <h2
          id="shortcuts-heading"
          className="text-2xl font-bold text-slate-950 dark:text-white mb-4"
        >
          {copy.how.shortcutsHeading}
        </h2>
        <div className="rounded-2xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161b22]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-[#1f2630]">
                <th
                  scope="col"
                  className="py-3 px-4 sm:px-5 text-sm sm:text-base font-bold text-slate-950 dark:text-white w-36"
                >
                  {copy.how.shortcutColKey}
                </th>
                <th
                  scope="col"
                  className="py-3 px-4 sm:px-5 text-sm sm:text-base font-bold text-slate-950 dark:text-white"
                >
                  {copy.how.shortcutColAction}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {copy.how.shortcuts.map((row) => (
                <tr key={row.key}>
                  <td className="py-3 px-4 sm:px-5">
                    <kbd className="inline-flex min-w-[2.5rem] justify-center px-2.5 py-1 rounded-md bg-slate-200 dark:bg-slate-800 border border-slate-400 dark:border-slate-600 text-sm sm:text-base font-bold tabular-nums text-slate-950 dark:text-white whitespace-nowrap">
                      {row.key}
                    </kbd>
                  </td>
                  <td className="py-3 px-4 sm:px-5 text-base sm:text-lg text-slate-800 dark:text-slate-200">
                    {row.action}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section
        aria-labelledby="safety-note-heading"
        className="mb-10 rounded-2xl bg-[#FFF6D6] dark:bg-[#2a230b] border-2 border-[#C79200] dark:border-[#FFD12E] p-5 sm:p-6"
      >
        <h2
          id="safety-note-heading"
          className="text-xl font-bold text-slate-950 dark:text-white mb-2"
        >
          {copy.how.safetyNoteHeading}
        </h2>
        <p className="text-base sm:text-lg text-slate-900 dark:text-slate-100 leading-relaxed max-w-[65ch]">
          {copy.how.safetyNote}
        </p>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="min-h-[52px] px-6 rounded-xl bg-[#0B4DA2] dark:bg-[#FFD12E] text-white dark:text-slate-950 text-base sm:text-lg font-bold inline-flex items-center gap-2.5 hover:bg-[#083B7E] dark:hover:bg-[#ffe066] cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{copy.how.backToHome}</span>
        </button>

        <button
          type="button"
          onClick={onReplayTutorial}
          className="min-h-[52px] px-6 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-base sm:text-lg font-bold inline-flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-[#1f2630] cursor-pointer"
        >
          <Play className="w-5 h-5 shrink-0 fill-current" aria-hidden="true" />
          <span>{copy.how.replayTutorialButton}</span>
        </button>
      </div>
    </div>
  );
}
