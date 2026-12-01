/**
 * MediaRecorder wrapper for continuous liveness video recording.
 * Prefers MP4 (H.264) when supported (Safari/iOS & modern Chrome),
 * falling back cleanly to WebM (H.264 / VP9 / VP8).
 */
export class LivenessVideoRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private mimeType = '';
  private startTime = 0;

  static getSupportedMimeType(): string {
    const candidates = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4;codecs=avc1.42E01E',
      'video/mp4',
      'video/webm;codecs=h264',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    for (const mime of candidates) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    }
    return '';
  }

  start(stream: MediaStream): void {
    this.abort();
    this.chunks = [];
    this.mimeType = LivenessVideoRecorder.getSupportedMimeType();

    const options: MediaRecorderOptions = {
      videoBitsPerSecond: 1_500_000,
    };
    if (this.mimeType) {
      options.mimeType = this.mimeType;
    }

    this.recorder = new MediaRecorder(stream, options);
    this.mimeType = this.recorder.mimeType || this.mimeType || 'video/webm';
    this.recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    this.startTime = performance.now();
    this.recorder.start(250);
  }

  stop(): Promise<{ blob: Blob; url: string; mimeType: string; durationMs: number }> {
    return new Promise((resolve, reject) => {
      if (!this.recorder || this.recorder.state === 'inactive') {
        reject(new Error('Recorder is not active'));
        return;
      }

      const recorder = this.recorder;
      const mimeType = this.mimeType;
      const durationMs = Math.max(0, Math.round(performance.now() - this.startTime));

      recorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        this.chunks = [];
        this.recorder = null;
        resolve({ blob, url, mimeType, durationMs });
      };

      recorder.onerror = () => {
        this.chunks = [];
        this.recorder = null;
        reject(new Error('MediaRecorder error while stopping'));
      };

      recorder.stop();
    });
  }

  abort(): void {
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.onstop = null;
        this.recorder.onerror = null;
        this.recorder.stop();
      } catch {
        // ignore stop errors on abort
      }
    }
    this.recorder = null;
    this.chunks = [];
  }

  isRecording(): boolean {
    return this.recorder !== null && this.recorder.state === 'recording';
  }
}
