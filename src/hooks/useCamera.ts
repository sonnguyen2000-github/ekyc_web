import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseCameraOptions {
  preferredFacingMode: 'user' | 'environment';
  idealWidth?: number;
  idealHeight?: number;
  enabled?: boolean;
}

export interface UseCameraResult {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  stream: MediaStream | null;
  isReady: boolean;
  error: string | null;
  devices: MediaDeviceInfo[];
  activeDeviceId: string | null;
  isMirrored: boolean;
  switchCamera: () => void;
  triggerFocus: () => void;
  retry: () => void;
}

export function useCamera({
  preferredFacingMode,
  idealWidth = 1280,
  idealHeight = 720,
  enabled = true,
}: UseCameraOptions): UseCameraResult {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(preferredFacingMode);
  const [isMirrored, setIsMirrored] = useState(preferredFacingMode === 'user');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    setFacingMode(preferredFacingMode);
    setSelectedDeviceId(null);
  }, [preferredFacingMode]);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStream(null);
    setIsReady(false);
  }, []);

  useEffect(() => {
    if (!enabled) {
      stopStream();
      return;
    }

    let cancelled = false;

    async function startCamera() {
      stopStream();
      setError(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError(
          'Trình duyệt không hỗ trợ truy cập camera (cần chạy trên HTTPS hoặc localhost).'
        );
        return;
      }

      const buildConstraints = (exactFacing: boolean): MediaTrackConstraints => {
        const c: MediaTrackConstraints = {
          width: { ideal: idealWidth },
          height: { ideal: idealHeight },
        };
        if (selectedDeviceId) {
          c.deviceId = { exact: selectedDeviceId };
        } else {
          c.facingMode = exactFacing ? { exact: facingMode } : { ideal: facingMode };
        }
        return c;
      };

      try {
        let mediaStream: MediaStream;
        try {
          // Try exact facingMode first so mobile browsers strictly pick rear/front cam
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: buildConstraints(!selectedDeviceId),
            audio: false,
          });
        } catch (firstErr) {
          const fe = firstErr as DOMException;
          if (
            !selectedDeviceId &&
            (fe.name === 'OverconstrainedError' ||
              fe.name === 'NotFoundError' ||
              fe.name === 'ConstraintNotSatisfiedError')
          ) {
            // Desktop webcams don't have 'environment' -> fallback to ideal
            mediaStream = await navigator.mediaDevices.getUserMedia({
              video: buildConstraints(false),
              audio: false,
            });
          } else {
            throw firstErr;
          }
        }

        if (cancelled) {
          mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = mediaStream;
        setStream(mediaStream);

        const videoTrack = mediaStream.getVideoTracks()[0];
        const settings = videoTrack?.getSettings();
        if (settings?.deviceId) {
          setActiveDeviceId(settings.deviceId);
        }

        // Request continuous autofocus when supported by the camera/browser (e.g. Android Chrome rear cam)
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          try {
            const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
              focusMode?: string[];
            };
            if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
              await videoTrack.applyConstraints({
                advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
              });
            }
          } catch {
            // Focus constraints are best-effort; ignore on browsers that reject them
          }
        }

        // Detect whether active camera is front-facing (should mirror preview) or rear-facing
        const actualFacing = settings?.facingMode;
        const trackLabel = videoTrack?.label || '';
        let nextMirrored: boolean;
        if (actualFacing === 'environment') {
          nextMirrored = false;
        } else if (actualFacing === 'user') {
          nextMirrored = true;
        } else {
          const looksLikeRear = /\b(back|rear|environment|desk view)\b/i.test(trackLabel);
          nextMirrored = !looksLikeRear;
        }
        setIsMirrored(nextMirrored);

        try {
          const allDevices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = allDevices.filter((d) => d.kind === 'videoinput');
          if (!cancelled) {
            setDevices(videoInputs);
          }
        } catch {
          // ignore enumerateDevices failure
        }

        const videoEl = videoRef.current;
        if (videoEl) {
          videoEl.srcObject = mediaStream;
          videoEl.onloadedmetadata = () => {
            if (cancelled) return;
            videoEl
              .play()
              .then(() => {
                if (!cancelled) setIsReady(true);
              })
              .catch(() => {
                if (!cancelled) setIsReady(true);
              });
          };
        }
      } catch (err) {
        if (cancelled) return;
        const e = err as DOMException;
        if (e.name === 'NotAllowedError' || e.name === 'PermissionDeniedError') {
          setError('Bạn chưa cấp quyền sử dụng camera. Vui lòng cho phép quyền camera trên trình duyệt.');
        } else if (e.name === 'NotFoundError' || e.name === 'DevicesNotFoundError') {
          setError('Không tìm thấy camera trên thiết bị này.');
        } else {
          setError(`Không thể mở camera: ${e.message || e.name}`);
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [enabled, facingMode, idealWidth, idealHeight, selectedDeviceId, retryCount, stopStream]);

  const switchCamera = useCallback(() => {
    if (devices.length >= 2) {
      const idx = devices.findIndex((d) => d.deviceId === activeDeviceId);
      const next = devices[(idx + 1) % devices.length];
      if (next) {
        setSelectedDeviceId(next.deviceId);
        return;
      }
    }
    setSelectedDeviceId(null);
    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  }, [devices, activeDeviceId]);

  const triggerFocus = useCallback(() => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== 'function') return;
    const caps = track.getCapabilities() as MediaTrackCapabilities & {
      focusMode?: string[];
    };
    if (!Array.isArray(caps.focusMode)) return;

    if (caps.focusMode.includes('single-shot')) {
      void track
        .applyConstraints({
          advanced: [{ focusMode: 'single-shot' } as MediaTrackConstraintSet],
        })
        .then(() => {
          if (caps.focusMode?.includes('continuous')) {
            window.setTimeout(() => {
              void track
                .applyConstraints({
                  advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
                })
                .catch(() => {});
            }, 600);
          }
        })
        .catch(() => {});
    } else if (caps.focusMode.includes('continuous')) {
      void track
        .applyConstraints({
          advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
        })
        .catch(() => {});
    }
  }, []);

  const retry = useCallback(() => {
    setRetryCount((c) => c + 1);
  }, []);

  return {
    videoRef,
    stream,
    isReady,
    error,
    devices,
    activeDeviceId,
    isMirrored,
    switchCamera,
    triggerFocus,
    retry,
  };
}
