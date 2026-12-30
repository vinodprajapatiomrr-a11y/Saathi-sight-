import { Check, Copy, Pencil, Phone, Share2, Trash2, X } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { CopyBundle } from '../i18n';
import { HelperContact, ScanResult } from '../types';

interface HelperModalProps {
  open: boolean;
  copy: CopyBundle;
  helper: HelperContact | null;
  lastResult: ScanResult | null;
  onClose: () => void;
  onSaveHelper: (contact: HelperContact) => void;
  onRemoveHelper: () => void;
}

function sanitizeTelHref(phone: string): string {
  const cleaned = phone.replace(/[^+\d]/g, '');
  return cleaned ? `tel:${cleaned}` : '';
}

export function HelperModal({
  open,
  copy,
  helper,
  lastResult,
  onClose,
  onSaveHelper,
  onRemoveHelper,
}: HelperModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const shareAvailable =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!open) return;
    setEditing(!helper);
    setName(helper?.name ?? '');
    setPhone(helper?.phone ?? '');
    setFormError(null);
    setCopied(false);

    const timer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [helper, onClose, open]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 6) {
      setFormError(copy.helper.phoneError);
      return;
    }
    const cleanName = name.trim() || 'Helper';
    onSaveHelper({ name: cleanName, phone: phone.trim() });
    setEditing(false);
    setFormError(null);
  };

  const handleCopyResult = async () => {
    if (!lastResult) return;
    const text = `${lastResult.categoryLabel}: ${lastResult.text}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleShareResult = async () => {
    if (!lastResult || !shareAvailable) return;
    const text = `${lastResult.categoryLabel}: ${lastResult.text}`;
    try {
      await navigator.share({
        title: copy.brand,
        text,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const telHref = helper ? sanitizeTelHref(helper.phone) : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="helper-dialog-title"
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0d1117] text-slate-950 dark:text-white border-t-2 sm:border-2 border-slate-300 dark:border-slate-600 p-5 sm:p-6 max-h-[90svh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
          <h2 id="helper-dialog-title" className="text-2xl font-bold">
            {copy.helper.dialogTitle}
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={copy.helper.close}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 dark:bg-[#161b22] border border-slate-300 dark:border-slate-600 flex items-center justify-center text-slate-950 dark:text-white hover:bg-slate-200 dark:hover:bg-[#1f2630] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="py-5 space-y-5">
          {helper && !editing ? (
            <div className="space-y-3">
              {telHref && (
                <a
                  href={telHref}
                  className="w-full min-h-[68px] px-5 rounded-2xl bg-[#0C5E44] dark:bg-[#127A59] text-white text-xl font-bold flex items-center justify-center gap-3 hover:bg-[#094834] dark:hover:bg-[#17946C]"
                >
                  <Phone className="w-6 h-6 shrink-0" aria-hidden="true" />
                  <span>
                    {copy.helper.savedCallButton} {helper.name}
                  </span>
                </a>
              )}
              <p className="text-center text-base font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                {helper.phone}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setName(helper.name);
                    setPhone(helper.phone);
                    setFormError(null);
                    setEditing(true);
                  }}
                  className="min-h-[44px] px-4 rounded-lg bg-slate-100 dark:bg-[#161b22] text-slate-950 dark:text-white border border-slate-400 dark:border-slate-600 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{copy.helper.editButton}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRemoveHelper();
                    setName('');
                    setPhone('');
                    setEditing(true);
                  }}
                  className="min-h-[44px] px-4 rounded-lg bg-white dark:bg-[#161b22] text-red-800 dark:text-red-300 border border-red-700 dark:border-red-400 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{copy.helper.removeButton}</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-base text-slate-800 dark:text-slate-200 leading-relaxed">
                {copy.helper.introNoContact}
              </p>

              <div>
                <label
                  htmlFor="helper-name-input"
                  className="block text-sm font-bold text-slate-950 dark:text-white mb-1.5"
                >
                  {copy.helper.nameLabel}
                </label>
                <input
                  id="helper-name-input"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={copy.helper.namePlaceholder}
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-base"
                />
              </div>

              <div>
                <label
                  htmlFor="helper-phone-input"
                  className="block text-sm font-bold text-slate-950 dark:text-white mb-1.5"
                >
                  {copy.helper.phoneLabel}
                </label>
                <input
                  id="helper-phone-input"
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder={copy.helper.phonePlaceholder}
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-base tabular-nums"
                />
                {formError && (
                  <p
                    role="alert"
                    className="mt-1.5 text-sm font-bold text-red-800 dark:text-red-300"
                  >
                    {formError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="w-full min-h-[52px] px-5 rounded-xl bg-[#0B4DA2] dark:bg-[#FFD12E] text-white dark:text-slate-950 text-base font-bold cursor-pointer hover:bg-[#083B7E] dark:hover:bg-[#ffe066]"
              >
                {copy.helper.saveButton}
              </button>
            </form>
          )}

          {/* Share / copy last scan result */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
            {lastResult ? (
              <div className="flex flex-wrap gap-2.5">
                {shareAvailable && (
                  <button
                    type="button"
                    onClick={() => void handleShareResult()}
                    className="min-h-[46px] px-4 rounded-xl bg-slate-950 dark:bg-[#FFD12E] text-white dark:text-slate-950 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{copy.helper.shareResultButton}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyResult()}
                  className="min-h-[46px] px-4 rounded-xl bg-slate-100 dark:bg-[#161b22] text-slate-950 dark:text-white border border-slate-400 dark:border-slate-600 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{copy.helper.copiedResult}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{copy.helper.copyResultButton}</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {copy.helper.noResultYet}
              </p>
            )}

            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {copy.helper.nationalHelplineNote}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
