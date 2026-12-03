import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FlipHorizontal2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  SwitchCamera,
  AlertTriangle,
  ZoomIn,
} from 'lucide-react';
import { CardCaptureGuide, CardSideIcon } from './CardCaptureGuide';
import { useCamera } from '../hooks/useCamera';
import { useI18n } from '../i18n/I18nContext';
import { cardDetector } from '../services/cardDetector';
import type {
  CapturedCard,
  CardDetectionResult,
  CardPoseType,
  NationalIdType,
} from '../types/ekyc';
import { playAudioPrompt } from '../utils/audio';
import {
  canvasToJpegBlob,
  captureSharpestBurstFrame,
  checkCardRoiGlare,
  computeCornerDisplacement,
  cropGuideFrame,
  warpCardPerspective,
} from '../utils/perspectiveWarp';

interface CardCaptureStepProps {
  expectedPose: 'FRONT' | 'BACK';
  frontCardType?: NationalIdType;
  muted?: boolean;
  isDebugMode?: boolean;
  onConfirm: (card: CapturedCard) => void;
  onBack?: () => void;
}

const STABLE_FRAMES_REQUIRED = 3;
const MAX_CORNER_DISPLACEMENT = 0.015; // 1.5% of frame diagonal
const MIN_SHARPNESS = 22;

function isCardFamilyCompatible(
  frontType: NationalIdType | undefined,
  backType: NationalIdType
): boolean {
  if (!frontType || frontType === 'UNKNOWN' || backType === 'UNKNOWN') return true;
  const twelveDigitFamily: NationalIdType[] = ['CCCD', 'CCCDCHIP', 'CC'];
  if (twelveDigitFamily.includes(frontType) && twelveDigitFamily.includes(backType)) {
    return true;
  }
  return frontType === backType;
}

export function CardCaptureStep({
  expectedPose,
  frontCardType,
  muted = false,
  isDebugMode = false,
  onConfirm,
  onBack,
}: CardCaptureStepProps) {
  const { t } = useI18n();
  const [previewCard, setPreviewCard] = useState<CapturedCard | null>(null);
  const [modelStatus, setModelStatus] = useState<'loading' | 'ready' | 'error'>(
    cardDetector.isReady() ? 'ready' : 'loading'
  );
  const [modelError, setModelError] = useState<string | null>(null);
  const [autoCapture, setAutoCapture] = useState(true);
  const [statusMessage, setStatusMessage] = useState(
    expectedPose === 'FRONT' ? t.cardCapture.promptFront : t.cardCapture.promptBack
  );
  const [statusTone, setStatusTone] = useState<'neutral' | 'good' | 'warn' | 'error'>('neutral');
  const [detectedCardLabel, setDetectedCardLabel] = useState<string | null>(null);
  const [stableCount, setStableCount] = useState(0);
  const [isCapturing, setIsCapturing] = useState(false);

  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const guideBoxRef = useRef<HTMLDivElement | null>(null);
  const stableFramesRef = useRef(0);
  const lastCornersRef = useRef<CardDetectionResult['corners'] | null>(null);
  const capturingRef = useRef(false);

  const {
    videoRef,
    isReady: cameraReady,
    error: cameraError,
    isMirrored: autoMirrored,
    activeDeviceId,
    canFlip,
    zoom,
    canZoom,
    switchCamera,
    toggleZoom,
    triggerFocus,
    retry,
  } = useCamera({
      preferredFacingMode: 'environment',
      defaultZoom: 2,
      idealWidth: 1280,
      idealHeight: 720,
      enabled: !previewCard,
    });

  const [mirrorOverride, setMirrorOverride] = useState<boolean | null>(null);
  const isMirrored = mirrorOverride ?? autoMirrored;

  // Reset manual mirror override when switching camera
  useEffect(() => {
    setMirrorOverride(null);
  }, [activeDeviceId]);

  // Load TFLite model once
  useEffect(() => {
    let cancelled = false;
    if (cardDetector.isReady()) {
      setModelStatus('ready');
      return;
    }
    setModelStatus('loading');
    cardDetector
      .init()
      .then(() => {
        if (!cancelled) setModelStatus('ready');
      })
      .catch((err) => {
        if (!cancelled) {
          setModelStatus('error');
          setModelError(
            err instanceof Error ? err.message : 'Không tải được model TFLite'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Reset state whenever expectedPose changes
  useEffect(() => {
    setPreviewCard(null);
    stableFramesRef.current = 0;
    setStableCount(0);
    setDetectedCardLabel(null);
    setStatusTone('neutral');
    setStatusMessage(
      expectedPose === 'FRONT' ? t.cardCapture.promptFront : t.cardCapture.promptBack
    );
  }, [expectedPose, t.cardCapture.promptBack, t.cardCapture.promptFront]);

  const drawOverlay = useCallback(
    (detection: CardDetectionResult | null, tone: 'neutral' | 'good' | 'warn' | 'error') => {
      const canvas = overlayCanvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video) return;

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (!detection || video.videoWidth === 0 || video.videoHeight === 0) return;

      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const cw = canvas.width;
      const ch = canvas.height;

      const videoRatio = vw / vh;
      const canvasRatio = cw / ch;
      let scale = 1;
      let offsetX = 0;
      let offsetY = 0;

      if (videoRatio > canvasRatio) {
        scale = ch / vh;
        offsetX = (cw - vw * scale) / 2;
      } else {
        scale = cw / vw;
        offsetY = (ch - vh * scale) / 2;
      }

      const pts = detection.corners.map((p) => {
        const rawX = p.x * scale + offsetX;
        return {
          x: isMirrored ? cw - rawX : rawX,
          y: p.y * scale + offsetY,
        };
      });

      const strokeColor =
        tone === 'good'
          ? '#10b981'
          : tone === 'error'
            ? '#ef4444'
            : '#f59e0b';
      const fillColor =
        tone === 'good'
          ? 'rgba(16, 185, 129, 0.16)'
          : tone === 'error'
            ? 'rgba(239, 68, 68, 0.16)'
            : 'rgba(245, 158, 11, 0.14)';

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.lineTo(pts[3].x, pts[3].y);
      ctx.closePath();
      ctx.fillStyle = fillColor;
      ctx.fill();
      ctx.lineWidth = 3 * dpr;
      ctx.strokeStyle = strokeColor;
      ctx.stroke();

      const labels = ['TL', 'TR', 'BR', 'BL'];
      pts.forEach((pt, idx) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 7 * dpr, 0, Math.PI * 2);
        ctx.fillStyle = strokeColor;
        ctx.fill();
        ctx.lineWidth = 2 * dpr;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();

        ctx.font = `bold ${10 * dpr}px sans-serif`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(labels[idx], pt.x + 10 * dpr, pt.y + 4 * dpr);
      });
      ctx.restore();
    },
    [isMirrored, videoRef]
  );

  const captureFromDetection = useCallback(
    async (detection: CardDetectionResult) => {
      const video = videoRef.current;
      if (!video || capturingRef.current) return;
      capturingRef.current = true;
      setIsCapturing(true);
      setStatusTone('good');
      setStatusMessage(t.cardCapture.burstCapturing);

      try {
        const { frameCanvas, sharpness, glare } = await captureSharpestBurstFrame(
          video,
          detection.corners,
          4,
          80
        );

        if (glare.isGlary) {
          setStatusTone('warn');
          setStatusMessage(t.cardCapture.glareDetected);
          stableFramesRef.current = 0;
          setStableCount(0);
          return;
        }

        if (sharpness < MIN_SHARPNESS) {
          triggerFocus();
          setStatusTone('warn');
          setStatusMessage(t.cardCapture.blurryRetry);
          stableFramesRef.current = Math.max(0, STABLE_FRAMES_REQUIRED - 2);
          setStableCount(stableFramesRef.current);
          return;
        }

        const outW = detection.cardType === 'PASSPORT' ? 1800 : 1600;
        const outH = 1000;
        const warpedCanvas = warpCardPerspective(frameCanvas, detection.corners, outW, outH);
        const { blob, dataUrl } = await canvasToJpegBlob(warpedCanvas, 0.93);
        playAudioPrompt('/audio/ding.mp3', muted);

        setPreviewCard({
          blob,
          dataUrl,
          width: outW,
          height: outH,
          cardType: detection.cardType,
          cardPoseType: detection.cardPoseType,
          captureMethod: 'auto-4point',
          capturedAt: Date.now(),
        });
      } finally {
        capturingRef.current = false;
        setIsCapturing(false);
      }
    },
    [muted, t.cardCapture.blurryRetry, t.cardCapture.burstCapturing, t.cardCapture.glareDetected, triggerFocus, videoRef]
  );

  const handleManualCapture = useCallback(async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || capturingRef.current) return;
    capturingRef.current = true;
    setIsCapturing(true);

    try {
      // Grab full-resolution frame and try 4-corner TFLite crop first
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const fullFrame = document.createElement('canvas');
      fullFrame.width = vw;
      fullFrame.height = vh;
      const ctx = fullFrame.getContext('2d');
      if (!ctx) throw new Error('Could not initialize 2D context');
      ctx.drawImage(video, 0, 0, vw, vh);

      const detection = cardDetector.isReady() ? cardDetector.detect(fullFrame) : null;
      if (detection) {
        const outW = detection.cardType === 'PASSPORT' ? 1800 : 1600;
        const outH = 1000;
        const warpedCanvas = warpCardPerspective(fullFrame, detection.corners, outW, outH);
        const { blob, dataUrl } = await canvasToJpegBlob(warpedCanvas, 0.93);
        playAudioPrompt('/audio/ding.mp3', muted);

        setPreviewCard({
          blob,
          dataUrl,
          width: outW,
          height: outH,
          cardType: detection.cardType,
          cardPoseType: detection.cardPoseType,
          captureMethod: 'manual-4point',
          capturedAt: Date.now(),
        });
        return;
      }

      // Fallback: crop exact DOM guide box when 4 corners could not be detected
      const croppedCanvas = cropGuideFrame(
        video,
        guideBoxRef.current,
        isMirrored,
        1600,
        1000
      );
      const { blob, dataUrl } = await canvasToJpegBlob(croppedCanvas, 0.92);
      playAudioPrompt('/audio/ding.mp3', muted);

      const fallbackType: NationalIdType =
        expectedPose === 'BACK' && frontCardType ? frontCardType : 'CCCDCHIP';
      const fallbackPose: CardPoseType = expectedPose;

      setPreviewCard({
        blob,
        dataUrl,
        width: 1600,
        height: 1000,
        cardType: fallbackType,
        cardPoseType: fallbackPose,
        captureMethod: 'manual-frame',
        capturedAt: Date.now(),
      });
    } finally {
      capturingRef.current = false;
      setIsCapturing(false);
    }
  }, [expectedPose, frontCardType, isMirrored, muted, videoRef]);

  // Real-time TFLite detection loop (adaptive cadence so slow CPUs don't freeze camera)
  useEffect(() => {
    if (!cameraReady || modelStatus !== 'ready' || previewCard) return;

    let cancelled = false;
    let timerId = 0;

    const scheduleNext = (delayMs: number) => {
      if (!cancelled) {
        timerId = window.setTimeout(runStep, delayMs);
      }
    };

    const runStep = () => {
      if (cancelled) return;
      const video = videoRef.current;
      if (!video || capturingRef.current || video.readyState < 2) {
        scheduleNext(180);
        return;
      }

      const t0 = performance.now();
      const detection = cardDetector.detect(video);
      const inferMs = performance.now() - t0;
      const nextDelay = Math.max(150, Math.min(380, Math.round(inferMs * 0.9)));

      if (!detection) {
        stableFramesRef.current = 0;
        lastCornersRef.current = null;
        setStableCount(0);
        setDetectedCardLabel(null);
        setStatusTone('neutral');
        setStatusMessage(
          expectedPose === 'FRONT' ? t.cardCapture.promptFront : t.cardCapture.promptBack
        );
        drawOverlay(null, 'neutral');
        scheduleNext(nextDelay);
        return;
      }

      setDetectedCardLabel(t.cardTypes[detection.cardType]);

      // Validate card side (FRONT vs BACK)
      if (
        detection.cardType !== 'PASSPORT' &&
        detection.cardPoseType !== expectedPose
      ) {
        stableFramesRef.current = 0;
        setStableCount(0);
        setStatusTone('error');
        setStatusMessage(
          expectedPose === 'FRONT'
            ? t.cardCapture.wrongSideFront
            : t.cardCapture.wrongSideBack
        );
        drawOverlay(detection, 'error');
        scheduleNext(nextDelay);
        return;
      }

      // Validate matching card family on back side
      if (
        expectedPose === 'BACK' &&
        !isCardFamilyCompatible(frontCardType, detection.cardType)
      ) {
        stableFramesRef.current = 0;
        setStableCount(0);
        setStatusTone('error');
        setStatusMessage(t.cardCapture.mismatchBackType);
        drawOverlay(detection, 'error');
        scheduleNext(nextDelay);
        return;
      }

      // Valid detection -> check glare & 4-corner anti-shake stability!
      if (autoCapture) {
        const glare = checkCardRoiGlare(video, detection.corners);
        if (glare.isGlary) {
          stableFramesRef.current = 0;
          setStableCount(0);
          setStatusTone('warn');
          setStatusMessage(t.cardCapture.glareDetected);
          drawOverlay(detection, 'warn');
          scheduleNext(nextDelay);
          return;
        }

        const prevCorners = lastCornersRef.current;
        const displacement = prevCorners
          ? computeCornerDisplacement(
              prevCorners,
              detection.corners,
              video.videoWidth,
              video.videoHeight
            )
          : 0;
        lastCornersRef.current = detection.corners;

        if (prevCorners && displacement > MAX_CORNER_DISPLACEMENT) {
          // Card is moving/shaking -> hold back capture until steady
          stableFramesRef.current = 1;
          setStableCount(1);
          setStatusTone('warn');
          setStatusMessage(t.cardCapture.shakingDetected);
          drawOverlay(detection, 'warn');
          scheduleNext(nextDelay);
          return;
        }

        drawOverlay(detection, 'good');
        const nextCount = stableFramesRef.current + 1;
        stableFramesRef.current = nextCount;
        setStableCount(Math.min(nextCount, STABLE_FRAMES_REQUIRED));
        setStatusTone('good');
        setStatusMessage(
          t.cardCapture.stableHold.replace('{card}', t.cardTypes[detection.cardType])
        );

        if (nextCount >= STABLE_FRAMES_REQUIRED) {
          void captureFromDetection(detection);
          return;
        }
      } else {
        drawOverlay(detection, 'good');
        setStatusTone('good');
        setStatusMessage(
          t.cardCapture.manualReady.replace('{card}', t.cardTypes[detection.cardType])
        );
      }

      scheduleNext(nextDelay);
    };

    scheduleNext(80);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [
    autoCapture,
    cameraReady,
    captureFromDetection,
    drawOverlay,
    expectedPose,
    frontCardType,
    modelStatus,
    previewCard,
    t,
    videoRef,
  ]);

  const handleRetake = () => {
    if (previewCard) {
      URL.revokeObjectURL(previewCard.dataUrl);
    }
    setPreviewCard(null);
    stableFramesRef.current = 0;
    setStableCount(0);
  };

  if (previewCard) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex shrink-0 items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-white sm:text-lg">
              {expectedPose === 'FRONT'
                ? t.cardCapture.reviewTitleFront
                : t.cardCapture.reviewTitleBack}
            </h2>
            <p className="truncate text-[11px] text-slate-400 sm:text-xs">
              {t.cardCapture.reviewSubtitle}
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
            {t.cardTypes[previewCard.cardType]}
          </span>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl border border-slate-800 bg-black p-1">
          <img
            src={previewCard.dataUrl}
            alt={`CCCD ${expectedPose}`}
            className="h-full max-h-full w-full object-contain"
          />
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={handleRetake}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" />
            {t.cardCapture.retake}
          </button>
          <button
            type="button"
            onClick={() => onConfirm(previewCard)}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            <CheckCircle2 className="h-4 w-4" />
            {t.cardCapture.confirm}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 sm:gap-3">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CardSideIcon pose={expectedPose} className="h-7 w-11 shrink-0 sm:h-8 sm:w-12" />
          <h2 className="text-sm font-semibold text-white sm:text-base">
            {expectedPose === 'FRONT' ? t.cardCapture.titleFront : t.cardCapture.titleBack}
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          {isDebugMode && (
            <button
              type="button"
              onClick={() => setAutoCapture((v) => !v)}
              className={`flex min-h-[32px] items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                autoCapture
                  ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              Auto: {autoCapture ? 'On' : 'Off'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setMirrorOverride(!isMirrored)}
            title={t.cardCapture.mirror}
            className={`flex min-h-[32px] items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
              isMirrored
                ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <FlipHorizontal2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.cardCapture.mirror}</span>
          </button>
          {canZoom && (
            <button
              type="button"
              onClick={toggleZoom}
              title={`${t.cardCapture.zoomLabel}: ${zoom}x`}
              className={`flex min-h-[32px] items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                zoom === 2
                  ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
              }`}
            >
              <ZoomIn className="h-3.5 w-3.5" />
              <span>{zoom}x</span>
            </button>
          )}
          {canFlip && (
            <button
              type="button"
              onClick={switchCamera}
              title={t.cardCapture.switchCam}
              className="flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-800"
            >
              <SwitchCamera className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.cardCapture.switchCam}</span>
            </button>
          )}
        </div>
      </div>

      {/* Camera viewport fills exact remaining height so zero scroll on mobile & laptop */}
      <div
        onClick={triggerFocus}
        title={t.cardCapture.focusTooltip}
        className="relative min-h-0 flex-1 w-full cursor-pointer overflow-hidden rounded-2xl border border-slate-800 bg-black"
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={isMirrored ? { transform: 'scaleX(-1)' } : undefined}
          className="h-full w-full object-cover"
        />

        {/* Guide frame overlay (fallback & alignment aid) */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-3 sm:px-6 sm:py-9">
          <div
            ref={guideBoxRef}
            className={`relative aspect-[16/10] w-full max-w-[460px] max-h-full rounded-2xl border-2 border-dashed transition-colors sm:max-w-[680px] ${
              statusTone === 'good'
                ? 'border-emerald-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]'
                : statusTone === 'error'
                  ? 'border-rose-500 shadow-[0_0_0_9999px_rgba(2,6,23,0.55)]'
                  : 'border-white/50 shadow-[0_0_0_9999px_rgba(2,6,23,0.52)]'
            }`}
          >
            <span className="absolute -left-0.5 -top-0.5 h-5 w-5 rounded-tl-xl border-l-4 border-t-4 border-sky-400" />
            <span className="absolute -right-0.5 -top-0.5 h-5 w-5 rounded-tr-xl border-r-4 border-t-4 border-sky-400" />
            <span className="absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-bl-xl border-b-4 border-l-4 border-sky-400" />
            <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-br-xl border-b-4 border-r-4 border-sky-400" />
          </div>
        </div>

        {/* Real-time 4-corner polygon canvas */}
        <canvas
          ref={overlayCanvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />

        {/* Top detection badge */}
        <div className="absolute left-2.5 right-2.5 top-2.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-2.5 py-1 text-[11px] font-medium text-slate-200 backdrop-blur">
            {modelStatus === 'loading' && (
              <>
                <Loader2 className="h-3 w-3 animate-spin text-sky-400" />
                {t.cardCapture.scannerLoading}
              </>
            )}
            {modelStatus === 'ready' && (
              <>
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                {detectedCardLabel ? detectedCardLabel : t.cardCapture.scannerReady}
              </>
            )}
            {modelStatus === 'error' && (
              <>
                <AlertTriangle className="h-3 w-3 text-amber-400" />
                {t.cardCapture.scannerFallback}
              </>
            )}
          </span>

          {autoCapture && stableCount > 0 && (
            <span className="rounded-full bg-emerald-500/90 px-2.5 py-0.5 text-[11px] font-semibold text-slate-950">
              {stableCount}/{STABLE_FRAMES_REQUIRED}
            </span>
          )}
        </div>

        {/* Bottom status pill */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex justify-center">
          <div
            className={`rounded-xl px-3 py-1.5 text-center text-[11px] font-medium backdrop-blur sm:text-xs ${
              statusTone === 'good'
                ? 'bg-emerald-500/90 text-slate-950'
                : statusTone === 'error'
                  ? 'bg-rose-500/90 text-white'
                  : statusTone === 'warn'
                    ? 'bg-amber-500/90 text-slate-950'
                    : 'bg-slate-950/80 text-slate-100'
            }`}
          >
            {statusMessage}
          </div>
        </div>

        {cameraError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/95 p-6 text-center">
            <AlertTriangle className="h-8 w-8 text-amber-400" />
            <p className="max-w-sm text-sm text-slate-200">{cameraError}</p>
            <button
              type="button"
              onClick={retry}
              className="flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {t.cardCapture.retry}
            </button>
          </div>
        )}
      </div>

      {isDebugMode && modelError && (
        <p className="shrink-0 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
          TFLite debug error: {modelError}
        </p>
      )}

      {/* Visual capture guide */}
      <CardCaptureGuide expectedPose={expectedPose} />

      {/* Action bar */}
      <div className="flex shrink-0 items-center justify-between gap-2.5">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800 sm:text-sm"
          >
            {t.cardCapture.back}
          </button>
        ) : (
          <div />
        )}

        <button
          type="button"
          disabled={!cameraReady || isCapturing}
          onClick={handleManualCapture}
          className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-white disabled:opacity-50 sm:flex-none sm:text-sm"
        >
          {isCapturing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Camera className="h-4 w-4" />
          )}
          {t.cardCapture.manualCapture}
        </button>
      </div>
    </div>
  );
}
