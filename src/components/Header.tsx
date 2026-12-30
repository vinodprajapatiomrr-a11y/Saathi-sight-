import { Globe } from 'lucide-react';
import { CopyBundle } from '../i18n';
import { PageId } from '../types';

interface HeaderProps {
  page: PageId;
  onNavigate: (page: PageId) => void;
  copy: CopyBundle;
  onToggleLanguage: () => void;
}

export function Header({ page, onNavigate, copy, onToggleLanguage }: HeaderProps) {
  const navItems: Array<{ id: PageId; label: string }> = [
    { id: 'home', label: copy.nav.home },
    { id: 'volunteer', label: copy.nav.volunteer },
    { id: 'how', label: copy.nav.how },
    { id: 'about', label: copy.nav.about },
  ];

  return (
    <header className="sticky top-0 z-30 w-full bg-white dark:bg-[#0d1117] border-b border-slate-300 dark:border-slate-700 pt-safe">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-12 md:h-16 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('home');
          }}
          className="font-bold text-lg md:text-xl tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0 min-h-[44px] flex items-center"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {copy.brand}
        </a>

        {/* Zone 2: Clean single-line navigation links on tablet/desktop */}
        <nav
          aria-label={copy.nav.primaryNavLabel}
          className="hidden md:flex items-center gap-8"
        >
          {navItems.map((item) => {
            const active = page === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                aria-current={active ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.id);
                }}
                className={`relative min-h-[44px] flex items-center text-[15px] font-bold whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  active
                    ? 'text-[#0B4DA2] dark:text-[#FFD12E]'
                    : 'text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#0B4DA2] dark:bg-[#FFD12E] rounded-t"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action — language toggle */}
        <button
          type="button"
          onClick={onToggleLanguage}
          aria-label={copy.langToggle.ariaLabel}
          className="min-h-[40px] md:min-h-[44px] px-3.5 md:px-4 rounded-lg bg-slate-950 dark:bg-[#FFD12E] text-white dark:text-slate-950 text-sm font-bold flex items-center gap-2 whitespace-nowrap shrink-0 hover:bg-slate-800 dark:hover:bg-[#ffe066] active:scale-[0.98] transition-all duration-150 cursor-pointer"
        >
          <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{copy.langToggle.label}</span>
        </button>
      </div>
    </header>
  );
}
