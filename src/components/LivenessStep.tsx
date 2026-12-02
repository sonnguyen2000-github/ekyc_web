import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCamera } from '../hooks/useCamera';
import {
  evaluateLivenessAction,
  generateRandomChallenges,
  livenessDetector,
  type FaceMetrics,
} from '../services/livenessDetector';
import { LivenessVideoRecorder } from '../services/videoRecorder';
import {
  LIVENESS_ACTION_META,
  type CapturedFacePhoto,
  type LivenessActionType,
  type LivenessResult,
} from '../types/ekyc';
import { playAudioPrompt, stopAudioPrompt } from '../utils/audio';
import { canvasToJpegBlob } from '../utils/perspectiveWarp';
import {
  LivenessActionIllustration,
  LivenessPreStartGuide,
} from './LivenessGuideIcons';

interface LivenessStepProps {
  muted: boolean;
  onToggleMute: () => void;
  onComplete: (result: LivenessResult) => void;
  onBack: () => void;
}

type LivenessPhase =
  | 'IDLE'
  | 'STRAIGHT_CAPTURE'
  | 'CHALLENGES'
  | 'FINALIZING'
  | 'FAILED';

const CHALLENGE_TIMEOUT_SEC = 10;
const STRAIGHT_HOLD_MS = 700;
const ACTION_HOLD_MS = 350;
const NO_FACE_GRACE_MS = 1400;
const MULTI_FACE_GRACE_MS = 450;

async function captureVideoSnapshot(
  video: HTMLVideoElement,
  action?: LivenessActionType
): Promise<CapturedFacePhoto> {
  const w = video.videoWidth || 640;
  const h = video.videoHeight || 480;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(video, 0, 0, w, h);
  const { blob, dataUrl } = await canvasToJpegBlob(canvas, 0.92);
  return { blob, dataUrl, width: w, height: h, action };
}

export function LivenessStep({
  muted,
  onToggleMute,
  onComplete,
  onBack,
}: LivenessStepProps) {
  const [modelStatus, setModelStatus] = useState<'loading' | 'ready' | 'error'>(
    livenessDetector.isReady() ? 'ready' : 'loading'
  );
  const [modelError, setModelError] = useState<string | null>(null);
  const [phase, setPhase] = useState<LivenessPhase>('IDLE');
  const [challenges, setChallenges] = useState<LivenessActionType[]>(() =>
    generateRandomChallenges(3)
  );
  const [challengeIdx, setChallengeIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(CHALLENGE_TIMEOUT_SEC);
  const [holdProgress, setHoldProgress] = useState(0);
  const [guideText, setGuideText] = useState('Nhấn Bắt đầu để xác thực khuôn mặt');
  const [failReason, setFailReason] = useState<string | null>(null);
  const [liveMetrics, setLiveMetrics] = useState<FaceMetrics | null>(null);
  const [showTelemetry, setShowTelemetry] = useState(false);

  const recorderRef = useRef<LivenessVideoRecorder>(new LivenessVideoRecorder());
  const phaseRef = useRef<LivenessPhase>('IDLE');
  const challengesRef = useRef<LivenessActionType[]>(challenges);
  const challengeIdxRef = useRef(0);
  const straightFaceRef = useRef<CapturedFacePhoto | null>(null);
  const snapshotsRef = useRef<CapturedFacePhoto[]>([]);
  const holdStartRef = useRef<number | null>(null);
  const noFaceSinceRef = useRef<number | null>(null);
  const multiFaceSinceRef = useRef<number | null>(null);
  const advancingRef = useRef(false);
  const mutedRef = useRef(muted);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const {
    videoRef,
    stream,
    isReady: cameraReady,
    error: cameraError,
    retry,
  } = useCamera({
    preferredFacingMode: 'user',
    idealWidth: 720,
    idealHeight: 720,
    enabled: true,
  });

  // Load MediaPipe FaceLandmarker
  useEffect(() => {
    let cancelled = false;
    if (livenessDetector.isReady()) {
      setModelStatus('ready');
      return;
    }
    setModelStatus('loading');
    livenessDetector
      .init()
      .then(() => {
        if (!cancelled) setModelStatus('ready');
      })
      .catch((err) => {
        if (!cancelled) {
          setModelStatus('error');
          setModelError(
            err instanceof Error ? err.message : 'Không tải được MediaPipe FaceLandmarker'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Cleanup recorder & audio on unmount
  useEffect(() => {
    return () => {
      recorderRef.current.abort();
      stopAudioPrompt();
    };
  }, []);

  const triggerFail = useCallback((reason: string) => {
    if (phaseRef.current === 'FAILED' || phaseRef.current === 'FINALIZING') return;
    recorderRef.current.abort();
    phaseRef.current = 'FAILED';
    setPhase('FAILED');
    setFailReason(reason);
    setHoldProgress(0);
    holdStartRef.current = null;
    noFaceSinceRef.current = null;
    multiFaceSinceRef.current = null;
    playAudioPrompt('/audio/failed.mp3', mutedRef.current);
  }, []);

  const startSession = useCallback(() => {
    if (!stream || modelStatus !== 'ready') return;

    const freshChallenges = generateRandomChallenges(3);
    challengesRef.current = freshChallenges;
    setChallenges(freshChallenges);
    challengeIdxRef.current = 0;
    setChallengeIdx(0);
    straightFaceRef.current = null;
    snapshotsRef.current = [];
    holdStartRef.current = null;
    noFaceSinceRef.current = null;
    multiFaceSinceRef.current = null;
    advancingRef.current = false;
    setFailReason(null);
    setHoldProgress(0);
    setTimeLeft(CHALLENGE_TIMEOUT_SEC);

    phaseRef.current = 'STRAIGHT_CAPTURE';
    setPhase('STRAIGHT_CAPTURE');
    setGuideText('Đưa khuôn mặt vào giữa khung oval và nhìn thẳng');
    playAudioPrompt(LIVENESS_ACTION_META.LOOK_STRAIGHT.audioFile, mutedRef.current);
  }, [modelStatus, stream]);

  // Per-challenge 10s countdown timer
  useEffect(() => {
    if (phase !== 'CHALLENGES') return;

    setTimeLeft(CHALLENGE_TIMEOUT_SEC);
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          triggerFail('Hết thời gian thực hiện thử thách. Hệ thống sẽ tạo bộ thử thách mới.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [phase, challengeIdx, triggerFail]);

  // Main real-time FaceLandmarker RAF loop
  useEffect(() => {
    if (!cameraReady || modelStatus !== 'ready') return;

    let rafId = 0;
    let lastMetricUiUpdate = 0;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);

      const video = videoRef.current;
      if (!video || video.readyState < 2) return;

      const metrics = livenessDetector.detect(video, now);
      if (!metrics) return;

      if (now - lastMetricUiUpdate > 120) {
        setLiveMetrics(metrics);
        lastMetricUiUpdate = now;
      }

      const currentPhase = phaseRef.current;
      if (currentPhase !== 'STRAIGHT_CAPTURE' && currentPhase !== 'CHALLENGES') {
        return;
      }

      if (advancingRef.current) return;

      // Strict face count monitoring
      if (metrics.faceCount === 0) {
        holdStartRef.current = null;
        setHoldProgress(0);
        multiFaceSinceRef.current = null;

        if (currentPhase === 'CHALLENGES') {
          if (noFaceSinceRef.current === null) noFaceSinceRef.current = now;
          else if (now - noFaceSinceRef.current > NO_FACE_GRACE_MS) {
            triggerFail('Khuôn mặt bị mất khỏi khung hình. Vui lòng thử lại.');
            return;
          }
        } else {
          setGuideText('Không thấy khuôn mặt — Đưa mặt vào giữa khung oval');
        }
        return;
      }

      noFaceSinceRef.current = null;

      if (metrics.faceCount > 1) {
        holdStartRef.current = null;
        setHoldProgress(0);
        if (multiFaceSinceRef.current === null) multiFaceSinceRef.current = now;
        else if (now - multiFaceSinceRef.current > MULTI_FACE_GRACE_MS) {
          if (currentPhase === 'CHALLENGES') {
            triggerFail('Phát hiện nhiều hơn 1 khuôn mặt trong khung hình.');
            return;
          }
          setGuideText('Chỉ cho phép 1 khuôn mặt trong khung hình');
        }
        return;
      }

      multiFaceSinceRef.current = null;

      // PHASE 1: Straight face auto-capture
      if (currentPhase === 'STRAIGHT_CAPTURE') {
        if (!metrics.isGoodDistance) {
          holdStartRef.current = null;
          setHoldProgress(0);
          setGuideText(
            metrics.distanceHint === 'too_far'
              ? 'Đưa khuôn mặt lại gần camera hơn'
              : 'Đưa khuôn mặt ra xa camera một chút'
          );
          return;
        }
        if (!metrics.isCenteredInOval) {
          holdStartRef.current = null;
          setHoldProgress(0);
          setGuideText('Căn chỉnh khuôn mặt vào chính giữa khung oval');
          return;
        }

        const isStraight = evaluateLivenessAction('LOOK_STRAIGHT', metrics);
        if (!isStraight) {
          holdStartRef.current = null;
          setHoldProgress(0);
          setGuideText('Giữ mặt thẳng, mở mắt tự nhiên và không nghiêng đầu');
          return;
        }

        if (holdStartRef.current === null) {
          holdStartRef.current = now;
        }
        const elapsed = now - holdStartRef.current;
        const progress = Math.min(1, elapsed / STRAIGHT_HOLD_MS);
        setHoldProgress(progress);
        setGuideText('Rất tốt! Giữ yên để tự động chụp ảnh chân dung...');

        if (elapsed >= STRAIGHT_HOLD_MS) {
          advancingRef.current = true;
          void captureVideoSnapshot(video, 'LOOK_STRAIGHT').then((photo) => {
            straightFaceRef.current = photo;
            playAudioPrompt('/audio/ding.mp3', mutedRef.current);

            // Start continuous video recording for Phase 2
            if (stream) {
              try {
                recorderRef.current.start(stream);
              } catch (err) {
                triggerFail(
                  `Không thể khởi tạo quay video: ${err instanceof Error ? err.message : 'Lỗi trình duyệt'}`
                );
                advancingRef.current = false;
                return;
              }
            }

            holdStartRef.current = null;
            setHoldProgress(0);
            phaseRef.current = 'CHALLENGES';
            setPhase('CHALLENGES');

            const firstAction = challengesRef.current[0];
            setGuideText(LIVENESS_ACTION_META[firstAction].instruction);
            window.setTimeout(() => {
              if (phaseRef.current === 'CHALLENGES') {
                playAudioPrompt(
                  LIVENESS_ACTION_META[firstAction].audioFile,
                  mutedRef.current
                );
              }
              advancingRef.current = false;
            }, 350);
          });
        }
        return;
      }

      // PHASE 2: 3 random liveness challenges in 1 continuous video
      if (currentPhase === 'CHALLENGES') {
        const idx = challengeIdxRef.current;
        const currentAction = challengesRef.current[idx];
        const matched = evaluateLivenessAction(currentAction, metrics);

        if (!matched) {
          holdStartRef.current = null;
          setHoldProgress(0);
          return;
        }

        const requiredHold = currentAction === 'BLINK_EYE' ? 0 : ACTION_HOLD_MS;
        if (holdStartRef.current === null) {
          holdStartRef.current = now;
        }
        const elapsed = now - holdStartRef.current;
        setHoldProgress(requiredHold === 0 ? 1 : Math.min(1, elapsed / requiredHold));

        if (elapsed >= requiredHold) {
          advancingRef.current = true;
          void captureVideoSnapshot(video, currentAction).then(async (snap) => {
            snapshotsRef.current.push(snap);
            playAudioPrompt('/audio/ding.mp3', mutedRef.current);

            const nextIdx = idx + 1;
            if (nextIdx < challengesRef.current.length) {
              challengeIdxRef.current = nextIdx;
              setChallengeIdx(nextIdx);
              holdStartRef.current = null;
              setHoldProgress(0);

              const nextAction = challengesRef.current[nextIdx];
              setGuideText(LIVENESS_ACTION_META[nextAction].instruction);
              window.setTimeout(() => {
                if (phaseRef.current === 'CHALLENGES') {
                  playAudioPrompt(
                    LIVENESS_ACTION_META[nextAction].audioFile,
                    mutedRef.current
                  );
                }
                advancingRef.current = false;
              }, 450);
            } else {
              // All challenges passed -> stop video and finish!
              phaseRef.current = 'FINALIZING';
              setPhase('FINALIZING');
              setGuideText('Đang hoàn tất video xác thực...');
              try {
                const videoData = await recorderRef.current.stop();
                const straightFace = straightFaceRef.current!;
                onComplete({
                  straightFace,
                  challengeSnapshots: [...snapshotsRef.current],
                  videoBlob: videoData.blob,
                  videoUrl: videoData.url,
                  videoMimeType: videoData.mimeType,
                  completedActions: [...challengesRef.current],
                  durationMs: videoData.durationMs,
                });
              } catch (err) {
                triggerFail(
                  `Lỗi xuất video: ${err instanceof Error ? err.message : 'Không xác định'}`
                );
              } finally {
                advancingRef.current = false;
              }
            }
          });
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [cameraReady, modelStatus, onComplete, stream, triggerFail, videoRef]);

  const currentAction =
    phase === 'CHALLENGES' ? challenges[challengeIdx] : null;

  const ovalBorderClass =
    phase === 'FAILED'
      ? 'border-rose-500'
      : holdProgress > 0.1
        ? 'border-emerald-400'
        : phase === 'CHALLENGES'
          ? 'border-sky-400'
          : 'border-white/60';

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-white sm:text-lg">
            Xác thực khuôn mặt (Liveness)
          </h2>
          <p className="hidden text-xs text-slate-400 sm:block">
            Bước 1: Tự động chụp ảnh mặt thẳng • Bước 2: Quay 1 video qua 3 thử thách ngẫu nhiên
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? 'Bật giọng nói hướng dẫn' : 'Tắt giọng nói hướng dẫn'}
            className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 active:scale-[0.98]"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5 text-slate-400" /> : <Volume2 className="h-3.5 w-3.5 text-sky-400" />}
            {muted ? 'Tắt tiếng' : 'Âm thanh'}
          </button>
        </div>
      </div>

      {/* Challenge progress pills */}
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
        <div
          className={`flex items-center justify-center gap-1 rounded-xl border px-1.5 py-1.5 text-[11px] font-medium sm:gap-1.5 sm:px-2 sm:py-2 sm:text-xs ${
            phase === 'CHALLENGES' || phase === 'FINALIZING'
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              : phase === 'STRAIGHT_CAPTURE'
                ? 'border-sky-500/70 bg-sky-500/15 text-sky-200'
                : 'border-slate-800 bg-slate-900/60 text-slate-500'
          }`}
        >
          {(phase === 'CHALLENGES' || phase === 'FINALIZING') && (
            <Check className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
          )}
          <span className="truncate">Mặt thẳng</span>
        </div>

        {challenges.map((action, idx) => {
          const isDone =
            phase === 'FINALIZING' || (phase === 'CHALLENGES' && idx < challengeIdx);
          const isCurrent = phase === 'CHALLENGES' && idx === challengeIdx;
          return (
            <div
              key={`${action}-${idx}`}
              className={`flex items-center justify-center gap-1 rounded-xl border px-1.5 py-1.5 text-[11px] font-medium sm:gap-1.5 sm:px-2 sm:py-2 sm:text-xs ${
                isDone
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : isCurrent
                    ? 'border-sky-500/70 bg-sky-500/15 text-sky-200'
                    : 'border-slate-800 bg-slate-900/60 text-slate-500'
              }`}
            >
              {isDone && <Check className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />}
              <span className="truncate">{LIVENESS_ACTION_META[action].label}</span>
            </div>
          );
        })}
      </div>

      {/* Camera & Oval Face Guide: fits cleanly in 1 mobile screen & centered on desktop */}
      <div className="relative mx-auto aspect-[3/4] max-h-[54dvh] w-full max-w-[440px] overflow-hidden rounded-2xl border border-slate-800 bg-black sm:aspect-[4/4] sm:max-h-[480px]">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{ transform: 'scaleX(-1)' }}
          className="h-full w-full object-cover"
        />

        {/* Oval mask */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className={`relative h-[68%] w-[68%] rounded-[50%] border-4 transition-colors duration-200 shadow-[0_0_0_9999px_rgba(2,6,23,0.58)] sm:h-[66%] sm:w-[62%] ${ovalBorderClass}`}
          />
        </div>

        {/* Top badges: model status / REC indicator / countdown */}
        <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-3 py-1 text-xs font-medium text-slate-200 backdrop-blur">
            {modelStatus === 'loading' && (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                Đang tải MediaPipe FaceLandmarker...
              </>
            )}
            {modelStatus === 'ready' && phase === 'CHALLENGES' && (
              <>
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
                <Video className="h-3.5 w-3.5 text-rose-400" />
                Đang quay video
              </>
            )}
            {modelStatus === 'ready' && phase !== 'CHALLENGES' && (
              <>
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                FaceLandmarker sẵn sàng
              </>
            )}
            {modelStatus === 'error' && (
              <>
                <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                Lỗi tải model
              </>
            )}
          </span>

          {phase === 'CHALLENGES' && (
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                timeLeft <= 3
                  ? 'bg-rose-500 text-white'
                  : 'bg-slate-950/80 text-sky-300'
              }`}
            >
              {timeLeft}s
            </span>
          )}
        </div>

        {/* Bottom instruction & visual illustration + progress bar */}
        <div className="absolute bottom-3 left-3 right-3 flex flex-col gap-2">
          {currentAction && (
            <div className="mx-auto rounded-full bg-sky-500 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-950 sm:text-xs">
              Thử thách {challengeIdx + 1}/{challenges.length}:{' '}
              {LIVENESS_ACTION_META[currentAction].label}
            </div>
          )}

          <div className="rounded-xl bg-slate-950/88 px-3.5 py-2.5 backdrop-blur">
            <div className="flex items-center justify-center gap-3">
              {(currentAction || phase === 'STRAIGHT_CAPTURE') && (
                <LivenessActionIllustration
                  action={currentAction ?? 'LOOK_STRAIGHT'}
                />
              )}
              <p className="text-left text-xs font-medium text-white sm:text-sm">
                {guideText}
              </p>
            </div>
            {(phase === 'STRAIGHT_CAPTURE' || phase === 'CHALLENGES') && (
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-100"
                  style={{ width: `${Math.round(holdProgress * 100)}%` }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Idle start overlay */}
        {phase === 'IDLE' && cameraReady && modelStatus === 'ready' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-slate-950/75 p-5 text-center backdrop-blur-[2px]">
            <LivenessPreStartGuide />
            <button
              type="button"
              onClick={startSession}
              className="flex min-h-[44px] items-center gap-2 rounded-xl bg-sky-500 px-6 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/25 transition hover:bg-sky-400"
            >
              <Play className="h-4 w-4 fill-current" />
              Bắt đầu Liveness
            </button>
          </div>
        )}

        {/* Failed / Reset overlay */}
        {phase === 'FAILED' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-slate-950/85 p-6 text-center backdrop-blur">
            <AlertTriangle className="h-10 w-10 text-rose-400" />
            <div>
              <h3 className="text-base font-semibold text-white">Xác thực chưa thành công</h3>
              <p className="mt-1 max-w-xs text-xs text-slate-300">{failReason}</p>
            </div>
            <button
              type="button"
              onClick={startSession}
              className="flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
            >
              <RotateCcw className="h-4 w-4" />
              Thử lại (bộ câu hỏi mới)
            </button>
          </div>
        )}

        {/* Camera / Model error overlay */}
        {(cameraError || modelError) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/95 p-6 text-center">
            <AlertTriangle className="h-8 w-8 text-amber-400" />
            <p className="max-w-sm text-sm text-slate-200">{cameraError || modelError}</p>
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

      {/* Optional live telemetry for testing/tuning thresholds */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800"
          >
            Quay lại bước trước
          </button>
          <button
            type="button"
            onClick={() => setShowTelemetry((v) => !v)}
            className="text-xs text-slate-400 underline decoration-slate-700 underline-offset-4 hover:text-slate-200"
          >
            {showTelemetry ? 'Ẩn thông số AI debug' : 'Hiện thông số AI debug'}
          </button>
        </div>

        {showTelemetry && liveMetrics && (
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-[11px] font-mono text-slate-300 sm:grid-cols-6">
            <div>Faces: {liveMetrics.faceCount}</div>
            <div>Yaw: {liveMetrics.yawDeg.toFixed(1)}°</div>
            <div>Pitch: {liveMetrics.pitchDeg.toFixed(1)}°</div>
            <div>Roll: {liveMetrics.rollDeg.toFixed(1)}°</div>
            <div>Smile: {liveMetrics.smileScore.toFixed(2)}</div>
            <div>
              Blink: {liveMetrics.leftBlinkScore.toFixed(2)}/{liveMetrics.rightBlinkScore.toFixed(2)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
