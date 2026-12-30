import { AppLanguage } from '../types';

// Tiny silent WAV (1 sample) used to unlock the shared <audio> element during a user tap
const SILENT_WAV_DATA_URL =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

let sharedAudio: HTMLAudioElement | null = null;
let sharedAudioCtx: AudioContext | null = null;
let activeAbortController: AbortController | null = null;
let serverTtsCooldownUntil = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  try {
    // Preload system voices early for Hindi / Indian English fallback
    window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', () => {
      window.speechSynthesis.getVoices();
    });
  } catch {
    // Ignore voice preload issues
  }
}

function getSharedAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = 'auto';
  }
  return sharedAudio;
}

/**
 * Call synchronously inside a click/tap handler before any `await` so
 * mobile Safari, Chrome on Android, and embedded iframes permit playback later.
 */
export function unlockAudio(): void {
  const audio = getSharedAudio();
  if (!audio) return;
  try {
    if (!audio.paused) return;
    audio.src = SILENT_WAV_DATA_URL;
    audio.muted = true;
    const p = audio.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        audio.pause();
        audio.muted = false;
      }).catch(() => {
        audio.muted = false;
      });
    } else {
      audio.muted = false;
    }
  } catch {
    audio.muted = false;
  }

  // Also unlock Web Audio API inside the user gesture so shutter/chime/error cues work after fetch
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    try {
      void ctx.resume().catch(() => {});
    } catch {
      // Ignore Web Audio resume errors
    }
  }

  // Also unlock browser speechSynthesis inside the user gesture for mobile Safari/Chrome
  if (isBrowserTtsSupported()) {
    try {
      window.speechSynthesis.getVoices();
      const primer = new SpeechSynthesisUtterance(' ');
      primer.volume = 0;
      primer.rate = 10;
      window.speechSynthesis.speak(primer);
    } catch {
      // Ignore
    }
  }
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    (typeof Audio !== 'undefined' || 'speechSynthesis' in window)
  );
}

export function isBrowserTtsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking(): void {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }

  const audio = getSharedAudio();
  if (audio) {
    try {
      audio.pause();
      audio.currentTime = 0;
      audio.onended = null;
      audio.onerror = null;
      audio.onplay = null;
    } catch {
      // Ignore audio reset quirks
    }
  }

  if (isBrowserTtsSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speechSynthesis cancel quirks
    }
  }
}

export type HapticKind = 'photoTaken' | 'resultReady' | 'error';

export const HAPTIC_PATTERNS: Record<HapticKind, readonly number[]> = {
  photoTaken: [120],
  resultReady: [160, 100, 160],
  error: [260, 110, 260, 110, 260],
};

export function vibrate(pattern: number | readonly number[] = 50): boolean {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      const normalized = Array.isArray(pattern) ? [...pattern] : [pattern as number];
      return Boolean(navigator.vibrate(normalized));
    } catch {
      return false;
    }
  }
  return false;
}

function playFeedbackCue(kind: HapticKind): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const schedule = () => {
    try {
      const now = ctx.currentTime;

      if (kind === 'photoTaken') {
        // Crisp short shutter click
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(920, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.065);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.18, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.08);
      } else if (kind === 'resultReady') {
        // Warm ascending two-tone chime
        const notes = [523.25, 783.99];
        notes.forEach((freq, i) => {
          const start = now + i * 0.11;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.linearRampToValueAtTime(0.14, start + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.15);
        });
      } else {
        // Low descending double buzz for errors
        const notes = [260, 185];
        notes.forEach((freq, i) => {
          const start = now + i * 0.16;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.linearRampToValueAtTime(0.18, start + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.13);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.14);
        });
      }
    } catch {
      // Web Audio unavailable
    }
  };

  if (ctx.state === 'suspended') {
    void ctx.resume().then(schedule).catch(() => {});
  } else {
    schedule();
  }
}

/**
 * Triggers both hardware vibration (strong distinct patterns where supported)
 * and a matching short Web Audio cue so users on iPhone, preview iframes, or
 * phones with touch vibration turned off still receive clear instant feedback.
 * Returns true if the browser accepted the hardware vibration call.
 */
export function triggerFeedback(kind: HapticKind): boolean {
  const vibrated = vibrate(HAPTIC_PATTERNS[kind]);
  playFeedbackCue(kind);
  return vibrated;
}

function pickVoice(language: AppLanguage): SpeechSynthesisVoice | null {
  if (!isBrowserTtsSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  if (language === 'hi') {
    return (
      voices.find((v) => v.lang.toLowerCase() === 'hi-in') ??
      voices.find((v) => v.lang.toLowerCase().startsWith('hi')) ??
      null
    );
  }

  return (
    voices.find((v) => v.lang.toLowerCase() === 'en-in') ??
    voices.find((v) => v.lang.toLowerCase().startsWith('en-gb')) ??
    voices.find((v) => v.lang.toLowerCase().startsWith('en')) ??
    null
  );
}

function speakWithBrowserTts(
  text: string,
  language: AppLanguage,
  rate: number,
  onStart?: () => void,
  onEnd?: () => void
): boolean {
  if (!isBrowserTtsSupported() || !text.trim()) {
    onEnd?.();
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.trim());
    utterance.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
    utterance.rate = Math.min(1.5, Math.max(0.7, rate));
    utterance.pitch = 1;

    const preferredVoice = pickVoice(language);
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    utterance.onstart = () => onStart?.();
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}

function base64ToWavObjectUrl(base64: string, mimeType = 'audio/wav'): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

export interface PlaySpeechOptions {
  text: string;
  language: AppLanguage;
  rate?: number;
  cachedAudioUrl?: string;
  onLoadingChange?: (loading: boolean) => void;
  onStart?: () => void;
  onEnd?: () => void;
}

export interface PlaySpeechOutcome {
  ok: boolean;
  blocked?: boolean;
  audioUrl?: string;
  usedFallback?: boolean;
}

export async function playSpeech({
  text,
  language,
  rate = 1,
  cachedAudioUrl,
  onLoadingChange,
  onStart,
  onEnd,
}: PlaySpeechOptions): Promise<PlaySpeechOutcome> {
  const cleanText = text.trim();
  if (!cleanText) {
    onEnd?.();
    return { ok: false };
  }

  stopSpeaking();

  const audio = getSharedAudio();
  const controller = new AbortController();
  activeAbortController = controller;

  let audioUrl = cachedAudioUrl;

  const shouldTryServerTts = Boolean(audio) && (Boolean(audioUrl) || Date.now() >= serverTtsCooldownUntil);

  if (audio && shouldTryServerTts) {
    try {
      if (!audioUrl) {
        onLoadingChange?.(true);
        const speakTimeoutId = window.setTimeout(() => controller.abort(), 15000);
        let res: Response;
        try {
          res = await fetch('/api/speak', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: cleanText,
              language,
            }),
            signal: controller.signal,
          });
        } finally {
          window.clearTimeout(speakTimeoutId);
        }

        if (!res.ok) {
          throw new Error(`TTS HTTP ${res.status}`);
        }

        const data = (await res.json()) as {
          audioBase64?: string;
          mimeType?: string;
          fallback?: string;
          reason?: string;
        };

        if (data.fallback === 'browser' || !data.audioBase64) {
          if (data.reason === 'rate_limited') {
            serverTtsCooldownUntil = Date.now() + 10 * 60 * 1000;
          }
          onLoadingChange?.(false);
          const started = speakWithBrowserTts(cleanText, language, rate, onStart, onEnd);
          return { ok: started, usedFallback: true };
        }

        if (controller.signal.aborted) {
          onLoadingChange?.(false);
          return { ok: false };
        }

        audioUrl = base64ToWavObjectUrl(data.audioBase64, data.mimeType || 'audio/wav');
      }

      onLoadingChange?.(false);

      audio.src = audioUrl;
      audio.muted = false;
      audio.playbackRate = Math.min(1.5, Math.max(0.7, rate));
      audio.onplay = () => onStart?.();
      audio.onended = () => {
        if (activeAbortController === controller) {
          activeAbortController = null;
        }
        onEnd?.();
      };
      audio.onerror = () => {
        if (activeAbortController === controller) {
          activeAbortController = null;
        }
        onEnd?.();
      };

      await audio.play();
      return { ok: true, audioUrl };
    } catch (err: unknown) {
      onLoadingChange?.(false);
      if (controller.signal.aborted) {
        return { ok: false };
      }

      const errName =
        typeof err === 'object' && err !== null && 'name' in err
          ? String((err as { name?: unknown }).name)
          : '';

      // If browser blocked autoplay on an already-fetched WAV, let caller prompt "Tap Repeat"
      if (audioUrl && errName === 'NotAllowedError') {
        onEnd?.();
        return { ok: false, blocked: true, audioUrl };
      }

      // Otherwise fall back to device browser speechSynthesis
      const started = speakWithBrowserTts(cleanText, language, rate, onStart, onEnd);
      return { ok: started, usedFallback: true, audioUrl };
    }
  }

  const started = speakWithBrowserTts(cleanText, language, rate, onStart, onEnd);
  return { ok: started, usedFallback: true };
}
