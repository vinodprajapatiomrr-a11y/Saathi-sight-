import {
  ArrowLeft,
  Car,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  RefreshCw,
  Siren,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { CopyBundle } from '../i18n';
import { AppLanguage, HelperContact } from '../types';
import { playSpeech, stopSpeaking, unlockAudio, vibrate } from '../utils/speech';

interface NightTravelModalProps {
  open: boolean;
  copy: CopyBundle;
  language: AppLanguage;
  speechRate: number;
  autoSpeak: boolean;
  helper: HelperContact | null;
  driver: HelperContact | null;
  familyContact: HelperContact | null;
  onClose: () => void;
  onSaveDriver: (contact: HelperContact) => void;
  onRemoveDriver: () => void;
  onSaveFamilyContact: (contact: HelperContact) => void;
  onRemoveFamilyContact: () => void;
}

type NightView = 'menu' | 'ride' | 'driver' | 'family' | 'emergency';
type LocationState = 'idle' | 'loading' | 'ready' | 'unavailable';

function sanitizeTelHref(phone: string): string {
  const cleaned = phone.replace(/[^+\d]/g, '');
  return cleaned ? `tel:${cleaned}` : '';
}

function buildWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

const RAPIDO_URL = 'https://www.rapido.bike/';

export function NightTravelModal({
  open,
  copy,
  language,
  speechRate,
  autoSpeak,
  helper,
  driver,
  familyContact,
  onClose,
  onSaveDriver,
  onRemoveDriver,
  onSaveFamilyContact,
  onRemoveFamilyContact,
}: NightTravelModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const nt = copy.nightTravel;

  const [view, setView] = useState<NightView>('menu');

  // Driver form
  const [editingDriver, setEditingDriver] = useState(false);
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [driverError, setDriverError] = useState<string | null>(null);

  // Family / Emergency contact form
  const effectiveFamily = familyContact ?? helper;
  const [editingFamily, setEditingFamily] = useState(false);
  const [familyName, setFamilyName] = useState('');
  const [familyPhone, setFamilyPhone] = useState('');
  const [familyError, setFamilyError] = useState<string | null>(null);

  // Geolocation state for WhatsApp message
  const [locState, setLocState] = useState<LocationState>('idle');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  const speakNow = useCallback(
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

  const fetchLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocState('unavailable');
      setCoords(null);
      return;
    }

    setLocState('loading');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setLocState('ready');
      },
      () => {
        setCoords(null);
        setLocState('unavailable');
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 30000,
      }
    );
  }, []);

  useEffect(() => {
    if (!open) {
      stopSpeaking();
      return;
    }

    setView('menu');
    setEditingDriver(!driver);
    setDriverName(driver?.name ?? '');
    setDriverPhone(driver?.phone ?? '');
    setDriverError(null);

    setEditingFamily(!effectiveFamily);
    setFamilyName(effectiveFamily?.name ?? '');
    setFamilyPhone(effectiveFamily?.phone ?? '');
    setFamilyError(null);

    setLocState('idle');
    setCoords(null);

    if (autoSpeak) {
      speakNow(nt.spokenIntro);
    }

    const timer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        stopSpeaking();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
    // Intentionally run initialization only when modal opens/closes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const openSubView = (next: NightView, spokenText?: string) => {
    unlockAudio();
    vibrate(25);
    setView(next);
    if (next === 'driver') {
      setEditingDriver(!driver);
      setDriverName(driver?.name ?? '');
      setDriverPhone(driver?.phone ?? '');
      setDriverError(null);
    }
    if (next === 'family') {
      setEditingFamily(!effectiveFamily);
      setFamilyName(effectiveFamily?.name ?? '');
      setFamilyPhone(effectiveFamily?.phone ?? '');
      setFamilyError(null);
      if (effectiveFamily) {
        fetchLocation();
      }
    }
    if (spokenText && autoSpeak) {
      speakNow(spokenText);
    }
  };

  const handleSaveDriver = (e: FormEvent) => {
    e.preventDefault();
    const digits = driverPhone.replace(/\D/g, '');
    if (digits.length < 6) {
      setDriverError(copy.helper.phoneError);
      return;
    }
    const cleanName = driverName.trim() || (language === 'hi' ? 'ड्राइवर' : 'Driver');
    onSaveDriver({ name: cleanName, phone: driverPhone.trim() });
    setEditingDriver(false);
    setDriverError(null);
    if (autoSpeak) {
      speakNow(nt.driverSavedSpoken);
    }
  };

  const handleSaveFamily = (e: FormEvent) => {
    e.preventDefault();
    const digits = familyPhone.replace(/\D/g, '');
    if (digits.length < 6) {
      setFamilyError(copy.helper.phoneError);
      return;
    }
    const cleanName = familyName.trim() || (language === 'hi' ? 'परिवार' : 'Family');
    onSaveFamilyContact({ name: cleanName, phone: familyPhone.trim() });
    setEditingFamily(false);
    setFamilyError(null);
    fetchLocation();
    if (autoSpeak) {
      speakNow(nt.familySavedSpoken);
    }
  };

  const driverTelHref = driver ? sanitizeTelHref(driver.phone) : '';
  const familyDigits = effectiveFamily ? buildWhatsAppDigits(effectiveFamily.phone) : '';
  const mapsUrl = coords ? `https://maps.google.com/?q=${coords.lat},${coords.lng}` : '';
  const waMessage = mapsUrl
    ? `${nt.waMessageWithLocation} ${mapsUrl}`
    : nt.waMessageNoLocation;
  const waHref = familyDigits
    ? `https://wa.me/${familyDigits}?text=${encodeURIComponent(waMessage)}`
    : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopSpeaking();
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="night-travel-dialog-title"
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0d1117] text-slate-950 dark:text-white border-t-2 sm:border-2 border-slate-300 dark:border-slate-600 p-5 sm:p-6 max-h-[92svh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-2.5 min-w-0">
            {view !== 'menu' && (
              <button
                type="button"
                onClick={() => openSubView('menu', nt.spokenIntro)}
                aria-label={nt.backButton}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 dark:bg-[#161b22] border border-slate-300 dark:border-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
            <h2 id="night-travel-dialog-title" className="text-xl sm:text-2xl font-bold truncate">
              {view === 'menu'
                ? nt.dialogTitle
                : view === 'ride'
                  ? nt.rideTitle
                  : view === 'driver'
                    ? nt.driverTitle
                    : view === 'family'
                      ? nt.familyTitle
                      : nt.emergencyTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                speakNow(
                  view === 'menu'
                    ? nt.spokenIntro
                    : view === 'ride'
                      ? nt.rideSpoken
                      : view === 'driver'
                        ? nt.driverSpoken
                        : view === 'family'
                          ? nt.familySpoken
                          : nt.emergencySpoken
                );
              }}
              aria-label={copy.home.repeatAudio}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 dark:bg-[#161b22] border border-slate-300 dark:border-slate-600 flex items-center justify-center cursor-pointer"
            >
              <Volume2 className="w-5 h-5" aria-hidden="true" />
            </button>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={() => {
                stopSpeaking();
                onClose();
              }}
              aria-label={nt.close}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 dark:bg-[#161b22] border border-slate-300 dark:border-slate-600 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="py-5 space-y-3.5">
          {view === 'menu' && (
            <>
              <p className="text-base text-slate-800 dark:text-slate-200 leading-relaxed mb-1">
                {nt.menuLead}
              </p>

              <button
                type="button"
                onClick={() => openSubView('ride', nt.rideSpoken)}
                className="w-full min-h-[72px] px-5 py-3.5 rounded-2xl bg-[#0B4DA2] hover:bg-[#083B7E] dark:bg-[#FFD12E] dark:hover:bg-[#FFE066] text-white dark:text-slate-950 flex items-center gap-4 text-left cursor-pointer"
              >
                <span className="w-11 h-11 rounded-xl bg-black/15 flex items-center justify-center shrink-0">
                  <Car className="w-6 h-6" strokeWidth={2.4} aria-hidden="true" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-xl font-bold leading-tight">
                    1. {nt.rideTitle}
                  </span>
                  <span className="block text-sm opacity-95 mt-0.5">{nt.rideSubtitle}</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => openSubView('driver', nt.driverSpoken)}
                className="w-full min-h-[72px] px-5 py-3.5 rounded-2xl bg-[#0C5E44] hover:bg-[#094834] dark:bg-[#127A59] dark:hover:bg-[#17946C] text-white flex items-center gap-4 text-left cursor-pointer"
              >
                <span className="w-11 h-11 rounded-xl bg-black/15 flex items-center justify-center shrink-0">
                  <Phone className="w-6 h-6" strokeWidth={2.4} aria-hidden="true" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-xl font-bold leading-tight">
                    2. {nt.driverTitle}
                  </span>
                  <span className="block text-sm opacity-95 truncate mt-0.5">
                    {driver ? `${nt.callPrefix} ${driver.name}` : nt.driverSubtitleEmpty}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => openSubView('family', nt.familySpoken)}
                className="w-full min-h-[72px] px-5 py-3.5 rounded-2xl bg-[#3730A3] hover:bg-[#312E81] dark:bg-[#4F46E5] dark:hover:bg-[#4338CA] text-white flex items-center gap-4 text-left cursor-pointer"
              >
                <span className="w-11 h-11 rounded-xl bg-black/15 flex items-center justify-center shrink-0">
                  <MessageCircle className="w-6 h-6" strokeWidth={2.4} aria-hidden="true" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-xl font-bold leading-tight">
                    3. {nt.familyTitle}
                  </span>
                  <span className="block text-sm opacity-95 truncate mt-0.5">
                    {effectiveFamily
                      ? `${nt.familySubtitleSaved} ${effectiveFamily.name}`
                      : nt.familySubtitleEmpty}
                  </span>
                </span>
              </button>

              <div className="pt-2 border-t border-slate-300 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => openSubView('emergency', nt.emergencySpoken)}
                  className="w-full min-h-[68px] px-5 py-3.5 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#DC2626] dark:hover:bg-[#EF4444] text-white flex items-center gap-4 text-left cursor-pointer"
                >
                  <span className="w-11 h-11 rounded-xl bg-black/20 flex items-center justify-center shrink-0">
                    <Siren className="w-6 h-6" strokeWidth={2.4} aria-hidden="true" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-xl font-bold leading-tight">
                      {nt.emergencyTitle}
                    </span>
                    <span className="block text-sm opacity-95 mt-0.5">
                      {nt.emergencySubtitle}
                    </span>
                  </span>
                </button>
              </div>

              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed pt-1">
                {nt.confirmNote}
              </p>
            </>
          )}

          {view === 'ride' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-amber-50 dark:bg-[#231d0c] border-2 border-[#C79200] dark:border-[#FFD12E] p-4 text-slate-950 dark:text-white space-y-2">
                <p className="text-lg font-bold">{nt.rideWarningTitle}</p>
                <p className="text-base leading-relaxed">{nt.rideWarningBody}</p>
              </div>

              <a
                href={RAPIDO_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  vibrate(30);
                  if (autoSpeak) speakNow(nt.rideOpeningSpoken);
                }}
                className="w-full min-h-[64px] px-5 rounded-2xl bg-[#0B4DA2] hover:bg-[#083B7E] dark:bg-[#FFD12E] dark:hover:bg-[#FFE066] text-white dark:text-slate-950 text-xl font-bold flex items-center justify-center gap-3"
              >
                <ExternalLink className="w-6 h-6 shrink-0" aria-hidden="true" />
                <span>{nt.openRapidoButton}</span>
              </a>

              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {nt.rideTip}
              </p>
            </div>
          )}

          {view === 'driver' && (
            <div className="space-y-4">
              {driver && !editingDriver ? (
                <>
                  <p className="text-base text-slate-800 dark:text-slate-200 leading-relaxed">
                    {nt.driverConfirmText}
                  </p>
                  {driverTelHref && (
                    <a
                      href={driverTelHref}
                      onClick={() => {
                        vibrate(30);
                        if (autoSpeak) speakNow(nt.openingDiallerSpoken);
                      }}
                      className="w-full min-h-[68px] px-5 rounded-2xl bg-[#0C5E44] hover:bg-[#094834] dark:bg-[#127A59] dark:hover:bg-[#17946C] text-white text-xl font-bold flex items-center justify-center gap-3"
                    >
                      <Phone className="w-6 h-6 shrink-0" aria-hidden="true" />
                      <span>
                        {nt.openDiallerPrefix} {driver.name}
                      </span>
                    </a>
                  )}
                  <p className="text-center text-base font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                    {driver.phone}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setDriverName(driver.name);
                        setDriverPhone(driver.phone);
                        setDriverError(null);
                        setEditingDriver(true);
                      }}
                      className="min-h-[44px] px-4 rounded-lg bg-slate-100 dark:bg-[#161b22] text-slate-950 dark:text-white border border-slate-400 dark:border-slate-600 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{nt.editContactButton}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onRemoveDriver();
                        setDriverName('');
                        setDriverPhone('');
                        setEditingDriver(true);
                      }}
                      className="min-h-[44px] px-4 rounded-lg bg-white dark:bg-[#161b22] text-red-800 dark:text-red-300 border border-red-700 dark:border-red-400 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{nt.removeContactButton}</span>
                    </button>
                  </div>
                </>
              ) : (
                <form onSubmit={handleSaveDriver} className="space-y-4">
                  <p className="text-base text-slate-800 dark:text-slate-200 leading-relaxed">
                    {nt.driverIntroForm}
                  </p>
                  <div>
                    <label
                      htmlFor="driver-name-input"
                      className="block text-sm font-bold text-slate-950 dark:text-white mb-1.5"
                    >
                      {nt.driverNameLabel}
                    </label>
                    <input
                      id="driver-name-input"
                      type="text"
                      value={driverName}
                      onChange={(e) => setDriverName(e.target.value)}
                      placeholder={nt.driverNamePlaceholder}
                      className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-base"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="driver-phone-input"
                      className="block text-sm font-bold text-slate-950 dark:text-white mb-1.5"
                    >
                      {copy.helper.phoneLabel}
                    </label>
                    <input
                      id="driver-phone-input"
                      type="tel"
                      inputMode="tel"
                      value={driverPhone}
                      onChange={(e) => {
                        setDriverPhone(e.target.value);
                        if (driverError) setDriverError(null);
                      }}
                      placeholder={copy.helper.phonePlaceholder}
                      className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-base tabular-nums"
                    />
                    {driverError && (
                      <p role="alert" className="mt-1.5 text-sm font-bold text-red-800 dark:text-red-300">
                        {driverError}
                      </p>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="w-full min-h-[52px] px-5 rounded-xl bg-[#0C5E44] dark:bg-[#127A59] text-white text-base font-bold cursor-pointer"
                  >
                    {nt.saveDriverButton}
                  </button>
                </form>
              )}
            </div>
          )}

          {view === 'family' && (
            <div className="space-y-4">
              {effectiveFamily && !editingFamily ? (
                <>
                  <div className="rounded-2xl bg-slate-100 dark:bg-[#161b22] border-2 border-slate-300 dark:border-slate-600 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                        {locState === 'loading' ? (
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                        ) : (
                          <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {locState === 'loading'
                            ? nt.locLoading
                            : locState === 'ready'
                              ? nt.locReady
                              : nt.locUnavailable}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={fetchLocation}
                        className="min-h-[36px] px-2.5 rounded-lg bg-white dark:bg-[#0d1117] border border-slate-400 dark:border-slate-600 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{nt.retryLocation}</span>
                      </button>
                    </div>
                    <p className="text-sm sm:text-base text-slate-950 dark:text-slate-100 leading-relaxed break-words">
                      {waMessage}
                    </p>
                  </div>

                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        vibrate(30);
                        if (autoSpeak) speakNow(nt.waOpeningSpoken);
                      }}
                      className="w-full min-h-[68px] px-5 rounded-2xl bg-[#15803D] hover:bg-[#166534] dark:bg-[#16A34A] dark:hover:bg-[#15803D] text-white text-xl font-bold flex items-center justify-center gap-3"
                    >
                      <MessageCircle className="w-6 h-6 shrink-0" aria-hidden="true" />
                      <span>
                        {nt.openWhatsAppPrefix} {effectiveFamily.name}
                      </span>
                    </a>
                  )}

                  <p className="text-center text-sm text-slate-700 dark:text-slate-300 tabular-nums">
                    {effectiveFamily.phone}
                  </p>

                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setFamilyName(effectiveFamily.name);
                        setFamilyPhone(effectiveFamily.phone);
                        setFamilyError(null);
                        setEditingFamily(true);
                      }}
                      className="min-h-[44px] px-4 rounded-lg bg-slate-100 dark:bg-[#161b22] text-slate-950 dark:text-white border border-slate-400 dark:border-slate-600 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{nt.editContactButton}</span>
                    </button>
                    {familyContact && (
                      <button
                        type="button"
                        onClick={() => {
                          onRemoveFamilyContact();
                          setFamilyName('');
                          setFamilyPhone('');
                          setEditingFamily(!helper);
                        }}
                        className="min-h-[44px] px-4 rounded-lg bg-white dark:bg-[#161b22] text-red-800 dark:text-red-300 border border-red-700 dark:border-red-400 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{nt.removeContactButton}</span>
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <form onSubmit={handleSaveFamily} className="space-y-4">
                  <p className="text-base text-slate-800 dark:text-slate-200 leading-relaxed">
                    {nt.familyIntroForm}
                  </p>
                  <div>
                    <label
                      htmlFor="family-name-input"
                      className="block text-sm font-bold text-slate-950 dark:text-white mb-1.5"
                    >
                      {nt.familyNameLabel}
                    </label>
                    <input
                      id="family-name-input"
                      type="text"
                      value={familyName}
                      onChange={(e) => setFamilyName(e.target.value)}
                      placeholder={nt.familyNamePlaceholder}
                      className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-base"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="family-phone-input"
                      className="block text-sm font-bold text-slate-950 dark:text-white mb-1.5"
                    >
                      {copy.helper.phoneLabel}
                    </label>
                    <input
                      id="family-phone-input"
                      type="tel"
                      inputMode="tel"
                      value={familyPhone}
                      onChange={(e) => {
                        setFamilyPhone(e.target.value);
                        if (familyError) setFamilyError(null);
                      }}
                      placeholder={copy.helper.phonePlaceholder}
                      className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-[#161b22] text-slate-950 dark:text-white border-2 border-slate-400 dark:border-slate-600 text-base tabular-nums"
                    />
                    {familyError && (
                      <p role="alert" className="mt-1.5 text-sm font-bold text-red-800 dark:text-red-300">
                        {familyError}
                      </p>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="w-full min-h-[52px] px-5 rounded-xl bg-[#3730A3] dark:bg-[#4F46E5] text-white text-base font-bold cursor-pointer"
                  >
                    {nt.saveFamilyButton}
                  </button>
                </form>
              )}
            </div>
          )}

          {view === 'emergency' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-red-50 dark:bg-[#2a1215] border-2 border-red-700 dark:border-red-400 p-4 text-slate-950 dark:text-white space-y-2">
                <p className="text-lg font-bold">{nt.emergencyConfirmTitle}</p>
                <p className="text-base leading-relaxed">{nt.emergencyConfirmBody}</p>
              </div>

              <a
                href="tel:112"
                onClick={() => {
                  vibrate([100, 60, 100]);
                  if (autoSpeak) speakNow(nt.opening112Spoken);
                }}
                className="w-full min-h-[68px] px-5 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#DC2626] dark:hover:bg-[#EF4444] text-white text-xl font-bold flex items-center justify-center gap-3"
              >
                <Siren className="w-6 h-6 shrink-0" aria-hidden="true" />
                <span>{nt.open112DiallerButton}</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
