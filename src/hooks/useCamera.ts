import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

export interface UseCameraOptions {
  preferredFacingMode: 'user' | 'environment';
  defaultZoom?: 1 | 2;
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
  facingMode: 'user' | 'environment';
  canFlip: boolean;
  zoom: 1 | 2;
  canZoom: boolean;
  switchCamera: () => void;
  toggleZoom: () => void;
  triggerFocus: () => void;
  retry: () => void;
}

type ExtendedCapabilities = MediaTrackCapabilities & {
  focusMode?: string[];
  zoom?: { min?: number; max?: number; step?: number };
};

export function useCamera({
  preferredFacingMode,
  defaultZoom = 1,
  idealWidth = 1280,
  idealHeight = 720,
  enabled = true,
}: UseCameraOptions): UseCameraResult {
  const { t } = useI18n();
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
  const [zoom, setZoom] = useState<1 | 2>(defaultZoom);
  const [canZoom, setCanZoom] = useState(false);
  const desiredZoomRef = useRef<1 | 2>(defaultZoom);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    setFacingMode(preferredFacingMode);
    setSelectedDeviceId(null);
    desiredZoomRef.current = defaultZoom;
    setZoom(defaultZoom);
  }, [preferredFacingMode, defaultZoom]);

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
        setError(t.camera.notSupported);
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

        // Request continuous autofocus & default zoom (1x/2x) when supported
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          try {
            const caps = videoTrack.getCapabilities() as ExtendedCapabilities;
            const advancedConstraints: MediaTrackConstraintSet[] = [];

            if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
              advancedConstraints.push({ focusMode: 'continuous' } as MediaTrackConstraintSet);
            }

            const minZ = caps.zoom?.min ?? 1;
            const maxZ = caps.zoom?.max ?? 1;
            const supports2x = Boolean(caps.zoom && maxZ >= 2 && minZ <= 1.2);

            if (!cancelled) {
              setCanZoom(supports2x);
            }

            if (supports2x) {
              const targetZoom = Math.min(maxZ, Math.max(minZ, desiredZoomRef.current));
              advancedConstraints.push({ zoom: targetZoom } as MediaTrackConstraintSet);
              if (!cancelled) {
                setZoom(targetZoom >= 1.8 ? 2 : 1);
              }
            } else if (!cancelled) {
              setZoom(1);
            }

            if (advancedConstraints.length > 0) {
              await videoTrack.applyConstraints({ advanced: advancedConstraints });
            }
          } catch {
            if (!cancelled) {
              setCanZoom(false);
              setZoom(1);
            }
          }
        } else if (!cancelled) {
          setCanZoom(false);
          setZoom(1);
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
          setError(t.camera.permissionDenied);
        } else if (e.name === 'NotFoundError' || e.name === 'DevicesNotFoundError') {
          setError(t.camera.notFound);
        } else {
          setError(`${t.camera.openFailed}: ${e.message || e.name}`);
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [enabled, facingMode, idealWidth, idealHeight, selectedDeviceId, retryCount, stopStream, t.camera]);

  const switchCamera = useCallback(() => {
    setSelectedDeviceId(null);
    setFacingMode((prev) => {
      const next = prev === 'user' ? 'environment' : 'user';
      desiredZoomRef.current = next === preferredFacingMode ? defaultZoom : 1;
      return next;
    });
  }, [defaultZoom, preferredFacingMode]);

  const toggleZoom = useCallback(() => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== 'function') return;
    const caps = track.getCapabilities() as ExtendedCapabilities;
    const minZ = caps.zoom?.min ?? 1;
    const maxZ = caps.zoom?.max ?? 1;
    if (!caps.zoom || maxZ < 2 || minZ > 1.2) return;

    const nextZoom: 1 | 2 = zoom === 1 ? 2 : 1;
    const clamped = Math.min(maxZ, Math.max(minZ, nextZoom));
    desiredZoomRef.current = nextZoom;
    setZoom(nextZoom);

    void track
      .applyConstraints({
        advanced: [{ zoom: clamped } as MediaTrackConstraintSet],
      })
      .catch(() => {});
  }, [zoom]);

  const hasFrontDevice = devices.some((d) =>
    /\b(front|user|selfie|facetime|trước)\b/i.test(d.label)
  );
  const hasBackDevice = devices.some((d) =>
    /\b(back|rear|environment|wide|telephoto|ultra|sau)\b/i.test(d.label)
  );
  const canFlip =
    devices.length >= 2 &&
    ((hasFrontDevice && hasBackDevice) || (!hasFrontDevice && !hasBackDevice));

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
    facingMode,
    canFlip,
    zoom,
    canZoom,
    switchCamera,
    toggleZoom,
    triggerFocus,
    retry,
  };
}
