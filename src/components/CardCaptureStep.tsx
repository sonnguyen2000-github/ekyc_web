import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FlipHorizontal2,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  SwitchCamera,
  AlertTriangle,
} from 'lucide-react';
import { useCamera } from '../hooks/useCamera';
import { cardDetector } from '../services/cardDetector';
import {
  CARD_TYPE_LABELS,
  type CapturedCard,
  type CardDetectionResult,
  type CardPoseType,
  type NationalIdType,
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
  onConfirm: (card: CapturedCard) => void;
  onBack?: () => void;
}

const STABLE_FRAMES_REQUIRED = 4;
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
  onConfirm,
  onBack,
}: CardCaptureStepProps) {
  const [previewCard, setPreviewCard] = useState<CapturedCard | null>(null);
  const [modelStatus, setModelStatus] = useState<'loading' | 'ready' | 'error'>(
    cardDetector.isReady() ? 'ready' : 'loading'
  );
  const [modelError, setModelError] = useState<string | null>(null);
  const [autoCapture, setAutoCapture] = useState(true);
  const [statusMessage, setStatusMessage] = useState(
    expectedPose === 'FRONT'
      ? 'Đưa mặt trước CCCD vào trong khung hình'
      : 'Đưa mặt sau CCCD vào trong khung hình'
  );
  const [statusTone, setStatusTone] = useState<'neutral' | 'good' | 'warn' | 'error'>('neutral');
  const [detectedCardLabel, setDetectedCardLabel] = useState<string | null>(null);
  const [stableCount, setStableCount] = useState(0);
  const [isCapturing, setIsCapturing] = useState(false);

  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stableFramesRef = useRef(0);
  const lastCornersRef = useRef<CardDetectionResult['corners'] | null>(null);
  const capturingRef = useRef(false);

  const {
    videoRef,
    isReady: cameraReady,
    error: cameraError,
    isMirrored: autoMirrored,
    activeDeviceId,
    switchCamera,
    triggerFocus,
    retry,
  } = useCamera({
      preferredFacingMode: 'environment',
      idealWidth: 1920,
      idealHeight: 1080,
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
      expectedPose === 'FRONT'
        ? 'Đưa mặt trước CCCD vào trong khung hình'
        : 'Đưa mặt sau CCCD vào trong khung hình'
    );
  }, [expectedPose]);

  const drawOverlay = useCallback(
    (detection: CardDetectionResult | null, tone: 'neutral' | 'good' | 'warn' | 'error') => {
      const canvas = overlayCanvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video) return;

      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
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
      setStatusMessage('Đang chụp liên thanh & chọn ảnh sắc nét nhất...');

      try {
        const { frameCanvas, sharpness, glare } = await captureSharpestBurstFrame(
          video,
          detection.corners,
          4,
          80
        );

        if (glare.isGlary) {
          setStatusTone('warn');
          setStatusMessage('Thẻ bị lóa sáng — Nghiêng nhẹ thẻ để tránh chói đèn');
          stableFramesRef.current = 0;
          setStableCount(0);
          return;
        }

        if (sharpness < MIN_SHARPNESS) {
          triggerFocus();
          setStatusTone('warn');
          setStatusMessage('Ảnh chưa đủ nét — Đang lấy nét lại, giữ chắc tay...');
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
    [muted, triggerFocus, videoRef]
  );

  const handleManualCapture = useCallback(async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || capturingRef.current) return;
    capturingRef.current = true;
    setIsCapturing(true);

    try {
      const croppedCanvas = cropGuideFrame(video, 0.84, 1600, 1000);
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
  }, [expectedPose, frontCardType, muted, videoRef]);

  // Real-time TFLite detection loop
  useEffect(() => {
    if (!cameraReady || modelStatus !== 'ready' || previewCard) return;

    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || capturingRef.current || video.readyState < 2) return;

      const detection = cardDetector.detect(video);
      if (!detection) {
        stableFramesRef.current = 0;
        lastCornersRef.current = null;
        setStableCount(0);
        setDetectedCardLabel(null);
        setStatusTone('neutral');
        setStatusMessage(
          expectedPose === 'FRONT'
            ? 'Đưa mặt trước CCCD vào rõ 4 góc trong khung'
            : 'Đưa mặt sau CCCD vào rõ 4 góc trong khung'
        );
        drawOverlay(null, 'neutral');
        return;
      }

      setDetectedCardLabel(CARD_TYPE_LABELS[detection.cardType]);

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
            ? 'Đang thấy mặt sau — Vui lòng lật sang MẶT TRƯỚC'
            : 'Đang thấy mặt trước — Vui lòng lật sang MẶT SAU'
        );
        drawOverlay(detection, 'error');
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
        setStatusMessage('Loại thẻ mặt sau không khớp với mặt trước đã chụp');
        drawOverlay(detection, 'error');
        return;
      }

      // Valid detection -> check glare & 4-corner anti-shake stability!
      if (autoCapture) {
        const glare = checkCardRoiGlare(video, detection.corners);
        if (glare.isGlary) {
          stableFramesRef.current = 0;
          setStableCount(0);
          setStatusTone('warn');
          setStatusMessage('Thẻ đang bị lóa sáng — Nghiêng nhẹ thẻ tránh bóng đèn');
          drawOverlay(detection, 'warn');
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
          setStatusMessage('Thẻ đang rung — Giữ chắc tay để lấy nét...');
          drawOverlay(detection, 'warn');
          return;
        }

        drawOverlay(detection, 'good');
        const nextCount = stableFramesRef.current + 1;
        stableFramesRef.current = nextCount;
        setStableCount(Math.min(nextCount, STABLE_FRAMES_REQUIRED));
        setStatusTone('good');
        setStatusMessage(
          `Đã bắt đủ 4 góc (${CARD_TYPE_LABELS[detection.cardType]}) — Giữ yên...`
        );

        if (nextCount >= STABLE_FRAMES_REQUIRED) {
          void captureFromDetection(detection);
        }
      } else {
        drawOverlay(detection, 'good');
        setStatusTone('good');
        setStatusMessage(
          `Đã nhận diện 4 góc (${CARD_TYPE_LABELS[detection.cardType]}) — Bấm chụp`
        );
      }
    }, 160);

    return () => {
      window.clearInterval(timer);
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
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Kiểm tra ảnh {expectedPose === 'FRONT' ? 'Mặt trước' : 'Mặt sau'}
            </h2>
            <p className="text-xs text-slate-400">
              Nếu cảm thấy chưa ổn, bạn có thể chụp lại tấm ảnh này để hệ thống xử lý chính xác hơn.
            </p>
          </div>
          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300">
            {CARD_TYPE_LABELS[previewCard.cardType]}
          </span>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
          <img
            src={previewCard.dataUrl}
            alt={`CCCD ${expectedPose}`}
            className="aspect-[16/10] w-full object-contain bg-black"
          />
          <div className="flex items-center justify-between border-t border-slate-800 px-4 py-2.5 text-xs text-slate-400">
            <span>
              Kích thước chuẩn: {previewCard.width} × {previewCard.height} px
            </span>
            <span>
              {previewCard.captureMethod === 'auto-4point'
                ? 'Tự động bắt 4 góc & nắn phẳng'
                : 'Chụp thủ công theo khung'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleRetake}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" />
            Chụp lại
          </button>
          <button
            type="button"
            onClick={() => onConfirm(previewCard)}
            className="flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            <CheckCircle2 className="h-4 w-4" />
            Xác nhận dùng ảnh này
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-white sm:text-lg">
            Chụp {expectedPose === 'FRONT' ? 'mặt trước' : 'mặt sau'} thẻ CCCD
          </h2>
          <p className="hidden text-xs text-slate-400 sm:block">
            Model TFLite tự động nhận diện 4 góc &amp; nắn phẳng theo chuẩn 1600×1000
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setAutoCapture((v) => !v)}
            className={`flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition active:scale-[0.98] ${
              autoCapture
                ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                : 'border-slate-700 bg-slate-900 text-slate-400'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Tự động:</span> {autoCapture ? 'Bật' : 'Tắt'}
          </button>
          <button
            type="button"
            onClick={() => setMirrorOverride(!isMirrored)}
            title="Lật gương preview (không ảnh hưởng ảnh chụp OCR)"
            className={`flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition active:scale-[0.98] ${
              isMirrored
                ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <FlipHorizontal2 className="h-3.5 w-3.5" />
            <span className="hidden xs:inline sm:inline">Gương</span>
          </button>
          <button
            type="button"
            onClick={switchCamera}
            title="Đổi camera"
            className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 active:scale-[0.98]"
          >
            <SwitchCamera className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Đổi cam</span>
          </button>
        </div>
      </div>

      {/* Camera viewport: fits portrait mobile cleanly without scrolling, landscape 16:10 on desktop */}
      <div
        onClick={triggerFocus}
        title="Chạm để lấy nét lại"
        className="relative aspect-[3/4] max-h-[56dvh] w-full cursor-pointer overflow-hidden rounded-2xl border border-slate-800 bg-black sm:aspect-[16/10] sm:max-h-[520px]"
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
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-3 sm:p-8">
          <div
            className={`relative aspect-[16/10] w-full max-w-[540px] rounded-2xl border-2 border-dashed transition-colors ${
              statusTone === 'good'
                ? 'border-emerald-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]'
                : statusTone === 'error'
                  ? 'border-rose-500 shadow-[0_0_0_9999px_rgba(2,6,23,0.55)]'
                  : 'border-white/50 shadow-[0_0_0_9999px_rgba(2,6,23,0.52)]'
            }`}
          >
            {/* Corner brackets */}
            <span className="absolute -left-0.5 -top-0.5 h-6 w-6 rounded-tl-xl border-l-4 border-t-4 border-sky-400" />
            <span className="absolute -right-0.5 -top-0.5 h-6 w-6 rounded-tr-xl border-r-4 border-t-4 border-sky-400" />
            <span className="absolute -bottom-0.5 -left-0.5 h-6 w-6 rounded-bl-xl border-b-4 border-l-4 border-sky-400" />
            <span className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-br-xl border-b-4 border-r-4 border-sky-400" />
          </div>
        </div>

        {/* Real-time 4-corner polygon canvas */}
        <canvas
          ref={overlayCanvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />

        {/* Top model/detection badge */}
        <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-3 py-1 text-xs font-medium text-slate-200 backdrop-blur">
            {modelStatus === 'loading' && (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                Đang tải model TFLite (15MB)...
              </>
            )}
            {modelStatus === 'ready' && (
              <>
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                {detectedCardLabel ? `Nhận diện: ${detectedCardLabel}` : 'TFLite 4-góc sẵn sàng'}
              </>
            )}
            {modelStatus === 'error' && (
              <>
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                Dùng chế độ chụp theo khung
              </>
            )}
          </span>

          {autoCapture && stableCount > 0 && (
            <span className="rounded-full bg-emerald-500/90 px-2.5 py-1 text-xs font-semibold text-slate-950">
              Ổn định {stableCount}/{STABLE_FRAMES_REQUIRED}
            </span>
          )}
        </div>

        {/* Bottom status pill */}
        <div className="absolute bottom-3 left-3 right-3 flex justify-center">
          <div
            className={`rounded-xl px-3.5 py-2 text-center text-xs font-medium backdrop-blur ${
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

        {/* Camera error overlay */}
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
              Thử lại
            </button>
          </div>
        )}
      </div>

      {modelError && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Không khởi tạo được TFLite WASM ({modelError}). Bạn vẫn có thể ướm thẻ vào khung và bấm{' '}
          <strong>Chụp theo khung</strong> bên dưới.
        </p>
      )}

      {/* Capture tips (inspired by Android SDK + glare/blur guard) */}
      <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 px-3 py-2.5 text-[11px] text-slate-300">
        <div className="mb-1 flex items-center gap-1.5 font-semibold text-sky-300">
          <Info className="h-3.5 w-3.5 shrink-0" />
          Hướng dẫn chụp {expectedPose === 'FRONT' ? 'mặt trước' : 'mặt sau'} thẻ
        </div>
        <ul className="grid grid-cols-1 gap-1 text-slate-400 sm:grid-cols-3 sm:gap-2">
          <li>• Hãy để phần thông tin thẻ vào trọn trong khung, thấy rõ 4 góc.</li>
          <li>• Chụp nơi đủ sáng, tránh ánh đèn chiếu thẳng gây lóa/bóng mờ.</li>
          <li>• Giữ chắc tay 1 giây để hệ thống tự động lấy nét và chụp.</li>
        </ul>
      </div>

      {/* Action bar */}
      <div className="flex items-center justify-between gap-3">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
          >
            Quay lại
          </button>
        ) : (
          <div />
        )}

        <button
          type="button"
          disabled={!cameraReady || isCapturing}
          onClick={handleManualCapture}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-100 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-white disabled:opacity-50 sm:flex-none"
        >
          {isCapturing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Camera className="h-4 w-4" />
          )}
          Chụp thủ công theo khung
        </button>
      </div>
    </div>
  );
}
