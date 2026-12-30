/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { MobileNav } from './components/MobileNav';
import { TutorialModal } from './components/TutorialModal';
import { AuthProvider } from './contexts/AuthContext';
import { COPY, DEFAULT_PREFERENCES } from './i18n';
import { AboutPrivacyPage } from './pages/AboutPrivacyPage';
import { HomePage } from './pages/HomePage';
import { HowToUsePage } from './pages/HowToUsePage';
import { VolunteerPage } from './pages/VolunteerPage';
import { HelperContact, PageId, UserPreferences } from './types';
import { stopSpeaking } from './utils/speech';

const PREFS_STORAGE_KEY = 'saathi-sight-prefs-v1';
const HELPER_STORAGE_KEY = 'saathi-sight-helper-v1';
const DRIVER_STORAGE_KEY = 'saathi-sight-driver-v1';
const FAMILY_STORAGE_KEY = 'saathi-sight-family-v1';
const TUTORIAL_STORAGE_KEY = 'saathi-sight-tutorial-seen-v1';

function hasSeenTutorial(): boolean {
  try {
    return window.localStorage.getItem(TUTORIAL_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function loadPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      language: parsed.language === 'hi' ? 'hi' : 'en',
      highContrastDark: Boolean(parsed.highContrastDark),
      autoSpeak: typeof parsed.autoSpeak === 'boolean' ? parsed.autoSpeak : true,
      speechRate:
        typeof parsed.speechRate === 'number' && parsed.speechRate >= 0.7 && parsed.speechRate <= 1.5
          ? parsed.speechRate
          : 1.0,
      textSize:
        parsed.textSize === 'normal' || parsed.textSize === 'large' || parsed.textSize === 'xlarge'
          ? parsed.textSize
          : 'large',
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function loadContact(key: string, fallbackName: string): HelperContact | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<HelperContact>;
    if (typeof parsed.phone === 'string' && parsed.phone.trim()) {
      return {
        name:
          typeof parsed.name === 'string' && parsed.name.trim()
            ? parsed.name.trim()
            : fallbackName,
        phone: parsed.phone.trim(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function getPageFromHash(): PageId {
  const hash = window.location.hash.replace('#', '').toLowerCase();
  if (hash === 'volunteer' || hash === 'volunteers') return 'volunteer';
  if (hash === 'how') return 'how';
  if (hash === 'about') return 'about';
  return 'home';
}

export default function App() {
  const [page, setPage] = useState<PageId>(() => getPageFromHash());
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());
  const [helper, setHelper] = useState<HelperContact | null>(() =>
    loadContact(HELPER_STORAGE_KEY, 'Helper')
  );
  const [driver, setDriver] = useState<HelperContact | null>(() =>
    loadContact(DRIVER_STORAGE_KEY, 'Driver')
  );
  const [familyContact, setFamilyContact] = useState<HelperContact | null>(() =>
    loadContact(FAMILY_STORAGE_KEY, 'Family')
  );
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(() => !hasSeenTutorial());

  const copy = COPY[prefs.language];

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', prefs.highContrastDark);
    root.lang = prefs.language === 'hi' ? 'hi' : 'en';
  }, [prefs.highContrastDark, prefs.language]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, [prefs]);

  useEffect(() => {
    const onHashChange = () => {
      setPage(getPageFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleNavigate = useCallback((nextPage: PageId) => {
    stopSpeaking();
    setPage(nextPage);
    if (window.location.hash !== `#${nextPage}`) {
      window.history.pushState(null, '', `#${nextPage}`);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleUpdatePrefs = useCallback((patch: Partial<UserPreferences>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSaveHelper = useCallback((contact: HelperContact) => {
    setHelper(contact);
    try {
      window.localStorage.setItem(HELPER_STORAGE_KEY, JSON.stringify(contact));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleRemoveHelper = useCallback(() => {
    setHelper(null);
    try {
      window.localStorage.removeItem(HELPER_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleSaveDriver = useCallback((contact: HelperContact) => {
    setDriver(contact);
    try {
      window.localStorage.setItem(DRIVER_STORAGE_KEY, JSON.stringify(contact));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleRemoveDriver = useCallback(() => {
    setDriver(null);
    try {
      window.localStorage.removeItem(DRIVER_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleSaveFamilyContact = useCallback((contact: HelperContact) => {
    setFamilyContact(contact);
    try {
      window.localStorage.setItem(FAMILY_STORAGE_KEY, JSON.stringify(contact));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleRemoveFamilyContact = useCallback(() => {
    setFamilyContact(null);
    try {
      window.localStorage.removeItem(FAMILY_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleToggleLanguage = useCallback(() => {
    stopSpeaking();
    setPrefs((prev) => ({
      ...prev,
      language: prev.language === 'en' ? 'hi' : 'en',
    }));
  }, []);

  const handleCloseTutorial = useCallback(() => {
    setTutorialOpen(false);
    try {
      window.localStorage.setItem(TUTORIAL_STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleReplayTutorial = useCallback(() => {
    stopSpeaking();
    setTutorialOpen(true);
  }, []);

  const handleResetPrefs = useCallback(() => {
    stopSpeaking();
    try {
      window.localStorage.removeItem(PREFS_STORAGE_KEY);
      window.localStorage.removeItem(HELPER_STORAGE_KEY);
      window.localStorage.removeItem(DRIVER_STORAGE_KEY);
      window.localStorage.removeItem(FAMILY_STORAGE_KEY);
      window.localStorage.removeItem(TUTORIAL_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setPrefs(DEFAULT_PREFERENCES);
    setHelper(null);
    setDriver(null);
    setFamilyContact(null);
  }, []);

  return (
    <ErrorBoundary>
      <AuthProvider>
        <div className="min-h-[100svh] flex flex-col bg-[#f6f7f9] dark:bg-[#090c10] text-[#0b0f17] dark:text-[#f5f7fa]">
          <a href="#main-content" className="skip-link">
            {copy.skipToMain}
          </a>

          <Header
            page={page}
            onNavigate={handleNavigate}
            copy={copy}
            onToggleLanguage={handleToggleLanguage}
          />

          <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
            {page === 'home' && (
              <HomePage
                copy={copy}
                prefs={prefs}
                helper={helper}
                driver={driver}
                familyContact={familyContact}
                tutorialOpen={tutorialOpen}
                onUpdatePrefs={handleUpdatePrefs}
                onSaveHelper={handleSaveHelper}
                onRemoveHelper={handleRemoveHelper}
                onSaveDriver={handleSaveDriver}
                onRemoveDriver={handleRemoveDriver}
                onSaveFamilyContact={handleSaveFamilyContact}
                onRemoveFamilyContact={handleRemoveFamilyContact}
              />
            )}
            {page === 'volunteer' && (
              <VolunteerPage
                language={prefs.language}
                autoSpeak={prefs.autoSpeak}
                speechRate={prefs.speechRate}
              />
            )}
            {page === 'how' && (
              <HowToUsePage
                copy={copy}
                onNavigate={handleNavigate}
                onReplayTutorial={handleReplayTutorial}
              />
            )}
            {page === 'about' && (
              <AboutPrivacyPage
                copy={copy}
                onNavigate={handleNavigate}
                onResetPrefs={handleResetPrefs}
              />
            )}
          </main>

          <Footer onNavigate={handleNavigate} copy={copy} />

          <MobileNav page={page} onNavigate={handleNavigate} copy={copy} />

          <TutorialModal
            open={tutorialOpen}
            copy={copy}
            language={prefs.language}
            speechRate={prefs.speechRate}
            autoSpeak={prefs.autoSpeak}
            onComplete={handleCloseTutorial}
            onSkip={handleCloseTutorial}
          />
        </div>
      </AuthProvider>
    </ErrorBoundary>
  );
}
