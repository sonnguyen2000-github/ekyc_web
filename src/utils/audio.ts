import type { SupportedLang } from '../i18n/translations';
import { publicAsset } from './publicAsset';

let currentAudio: HTMLAudioElement | null = null;

export function playAudioPrompt(src: string, muted = false): void {
  if (muted) return;
  try {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    }
    const resolvedSrc = src.startsWith('/') ? publicAsset(src) : src;
    const audio = new Audio(resolvedSrc);
    currentAudio = audio;
    void audio.play().catch(() => {
      // Autoplay may be blocked before user interaction; silently ignore
    });
  } catch {
    // ignore audio playback errors
  }
}

export function playLivenessVoicePrompt(
  viAudioSrc: string,
  enSpeechText: string,
  lang: SupportedLang,
  muted = false
): void {
  if (muted) return;
  if (lang === 'vi') {
    playAudioPrompt(viAudioSrc, muted);
    return;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(enSpeechText);
      utter.lang = 'en-US';
      utter.rate = 1.0;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech synthesis errors
    }
  }
}

export function stopAudioPrompt(): void {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}
