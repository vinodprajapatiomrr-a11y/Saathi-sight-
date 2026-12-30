import { CopyBundle } from '../i18n';
import { PageId } from '../types';

interface FooterProps {
  onNavigate: (page: PageId) => void;
  copy: CopyBundle;
}

export function Footer({ onNavigate, copy }: FooterProps) {
  return (
    <footer className="hidden md:block w-full border-t border-slate-300 dark:border-slate-800 bg-white dark:bg-[#0d1117] mt-12">
      <div className="max-w-6xl mx-auto px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-slate-700 dark:text-slate-300">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-bold text-slate-950 dark:text-white">{copy.footer.copyright}</span>
          <span aria-hidden="true">·</span>
          <span>{copy.footer.note}</span>
        </div>
        <div className="flex items-center gap-6">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('home');
            }}
            className="hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            {copy.nav.home}
          </a>
          <a
            href="#volunteer"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('volunteer');
            }}
            className="hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            {copy.nav.volunteer}
          </a>
          <a
            href="#how"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('how');
            }}
            className="hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            {copy.nav.how}
          </a>
          <a
            href="#about"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('about');
            }}
            className="hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            {copy.nav.about}
          </a>
        </div>
      </div>
    </footer>
  );
}
