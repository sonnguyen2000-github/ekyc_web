let currentAudio: HTMLAudioElement | null = null;

export function playAudioPrompt(src: string, muted = false): void {
  if (muted) return;
  try {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    }
    const audio = new Audio(src);
    currentAudio = audio;
    void audio.play().catch(() => {
      // Autoplay may be blocked before user interaction; silently ignore
    });
  } catch {
    // ignore audio playback errors
  }
}

export function stopAudioPrompt(): void {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
}
