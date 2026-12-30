import { BookOpen, Camera, ShieldCheck, Users } from 'lucide-react';
import { CopyBundle } from '../i18n';
import { PageId } from '../types';

interface MobileNavProps {
  page: PageId;
  onNavigate: (page: PageId) => void;
  copy: CopyBundle;
}

export function MobileNav({ page, onNavigate, copy }: MobileNavProps) {
  const items: Array<{ id: PageId; label: string; Icon: typeof Camera }> = [
    { id: 'home', label: copy.nav.home, Icon: Camera },
    { id: 'volunteer', label: copy.nav.volunteer, Icon: Users },
    { id: 'how', label: copy.nav.how, Icon: BookOpen },
    { id: 'about', label: copy.nav.about, Icon: ShieldCheck },
  ];

  return (
    <nav
      aria-label={copy.nav.mobileNavLabel}
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-[#0d1117] border-t-2 border-slate-300 dark:border-slate-700 pb-safe"
    >
      <div className="grid grid-cols-4 h-14">
        {items.map(({ id, label, Icon }) => {
          const active = page === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onNavigate(id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] px-1 transition-colors duration-150 cursor-pointer ${
                active
                  ? 'text-[#0B4DA2] dark:text-[#FFD12E] font-bold'
                  : 'text-slate-700 dark:text-slate-300 font-normal hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-4 right-4 h-[3px] bg-[#0B4DA2] dark:bg-[#FFD12E] rounded-b"
                />
              )}
              <Icon className="w-5 h-5 shrink-0" strokeWidth={active ? 2.5 : 2} aria-hidden="true" />
              <span className="text-[11px] leading-tight whitespace-nowrap truncate max-w-full">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
