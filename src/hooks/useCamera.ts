import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

export interface UseCameraOptions {
  preferredFacingMode: 'user' | 'environment';
  preferTelephoto?: boolean;
  idealWidth?: number;
  idealHeight?: number;
  enabled?: boolean;
}

export interface CameraLensInfo {
  deviceId: string;
  label: string;
  shortLabel: string;
  kind: 'ultrawide' | 'main' | 'telephoto' | 'other';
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
  lensLabel: string;
  canSwitchLens: boolean;
  switchCamera: () => void;
  switchLens: () => void;
  triggerFocus: () => void;
  retry: () => void;
}

type ExtendedCapabilities = MediaTrackCapabilities & {
  focusMode?: string[];
};

function isFrontLabel(label: string): boolean {
  return /\b(front|user|selfie|facetime|trước)\b/i.test(label);
}

function isBackLabel(label: string): boolean {
  return /\b(back|rear|environment|wide|telephoto|ultra|sau)\b/i.test(label);
}

function buildSideLenses(devices: MediaDeviceInfo[], side: 'user' | 'environment'): CameraLensInfo[] {
  const sideRaw = devices.filter((d) =>
    side === 'user' ? isFrontLabel(d.label) : isBackLabel(d.label)
  );
  const nonVirtual = sideRaw.filter(
    (d) => !/\b(dual|triple|quad|logical)\b/i.test(d.label)
  );
  const pool = nonVirtual.length > 0 ? nonVirtual : sideRaw;

  return pool.map((d, idx) => {
    const label = d.label || `Camera ${idx + 1}`;
    if (/ultra[\s-]*wide|0\.5|0\.6/i.test(label)) {
      return { deviceId: d.deviceId, label, shortLabel: '0.5x', kind: 'ultrawide' };
    }
    if (/telephoto|\b2x\b|\b3x\b/i.test(label)) {
      const mag = /\b3x\b/i.test(label) ? '3x' : '2x';
      return { deviceId: d.deviceId, label, shortLabel: mag, kind: 'telephoto' };
    }
    if (idx === 0 || /\b(back camera|front camera|wide)\b/i.test(label)) {
      return { deviceId: d.deviceId, label, shortLabel: '1x', kind: 'main' };
    }
    return { deviceId: d.deviceId, label, shortLabel: `Cam ${idx + 1}`, kind: 'other' };
  });
}

export function useCamera({
  preferredFacingMode,
  preferTelephoto = false,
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
  const autoTeleAppliedRef = useRef(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    setFacingMode(preferredFacingMode);
    setSelectedDeviceId(null);
    autoTeleAppliedRef.current = false;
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

        // Request continuous autofocus when supported (no digital zoom applied)
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          try {
            const caps = videoTrack.getCapabilities() as ExtendedCapabilities;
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

            // If preferTelephoto is enabled (e.g. card capture on rear cam) and an explicit
            // hardware telephoto/2x lens exists, switch to that physical deviceId once.
            if (
              preferTelephoto &&
              facingMode === 'environment' &&
              !selectedDeviceId &&
              !autoTeleAppliedRef.current
            ) {
              autoTeleAppliedRef.current = true;
              const rearLenses = buildSideLenses(videoInputs, 'environment');
              const teleLens = rearLenses.find((l) => l.kind === 'telephoto');
              if (teleLens && teleLens.deviceId !== settings?.deviceId) {
                setSelectedDeviceId(teleLens.deviceId);
              }
            }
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
  }, [
    enabled,
    facingMode,
    idealWidth,
    idealHeight,
    preferTelephoto,
    selectedDeviceId,
    retryCount,
    stopStream,
    t.camera,
  ]);

  const frontLenses = buildSideLenses(devices, 'user');
  const backLenses = buildSideLenses(devices, 'environment');
  const sameSideLenses = facingMode === 'user' ? frontLenses : backLenses;

  const activeLens = sameSideLenses.find((l) => l.deviceId === activeDeviceId);
  const lensLabel = activeLens?.shortLabel ?? '1x';
  const canSwitchLens = sameSideLenses.length >= 2;

  const hasFrontDevice = frontLenses.length > 0;
  const hasBackDevice = backLenses.length > 0;
  const canFlip =
    devices.length >= 2 &&
    ((hasFrontDevice && hasBackDevice) || (!hasFrontDevice && !hasBackDevice));

  const switchCamera = useCallback(() => {
    setSelectedDeviceId(null);
    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  }, []);

  const switchLens = useCallback(() => {
    if (sameSideLenses.length < 2) return;
    const idx = sameSideLenses.findIndex((l) => l.deviceId === activeDeviceId);
    const next = sameSideLenses[(idx + 1) % sameSideLenses.length];
    if (next) {
      setSelectedDeviceId(next.deviceId);
    }
  }, [sameSideLenses, activeDeviceId]);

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
    lensLabel,
    canSwitchLens,
    switchCamera,
    switchLens,
    triggerFocus,
    retry,
  };
}
