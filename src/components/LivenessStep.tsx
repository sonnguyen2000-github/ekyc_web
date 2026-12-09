import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
  Video,
  Volume2,
  VolumeX,
  ZoomIn,
} from 'lucide-react';
import { useCamera } from '../hooks/useCamera';
import { useI18n } from '../i18n/I18nContext';
import {
  areEyesClosed,
  areEyesOpen,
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
import {
  playAudioPrompt,
  playLivenessVoicePrompt,
  stopAudioPrompt,
} from '../utils/audio';
import { canvasToJpegBlob, estimateSharpness } from '../utils/perspectiveWarp';
import {
  FaceSilhouetteOverlay,
  LivenessActionIllustration,
  LivenessPreStartGuide,
} from './LivenessGuideIcons';

interface LivenessStepProps {
  muted: boolean;
  isDebugMode?: boolean;
  onToggleMute: () => void;
  onComplete: (result: LivenessResult) => void;
  onBack: () => void;
}

type LivenessPhase =
  | 'IDLE'
  | 'FACE_ALIGN'
  | 'CHALLENGES'
  | 'FINALIZING'
  | 'FAILED';

interface PortraitCandidate {
  photo: CapturedFacePhoto;
  score: number;
}

const CHALLENGE_TIMEOUT_SEC = 10;
const STRAIGHT_HOLD_MS = 450;
const ACTION_HOLD_MS = 200;
const NO_FACE_GRACE_MS = 1400;
const MULTI_FACE_GRACE_MS = 450;
const EYES_CLOSED_WARN_MS = 500;
const EYES_CLOSED_FAIL_MS = 1500;
const MIN_LIVENESS_DETECT_INTERVAL_MS = 75; // ~13 FPS cap to prevent iOS thermal throttling & Android lag
const MAX_SILENT_PORTRAIT_SHOTS = 5;
const SILENT_PORTRAIT_MIN_INTERVAL_MS = 350;

function drawVideoFrameToCanvas(video: HTMLVideoElement): HTMLCanvasElement {
  const w = video.videoWidth || 640;
  const h = video.videoHeight || 480;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(video, 0, 0, w, h);
  return canvas;
}

async function captureVideoSnapshot(
  video: HTMLVideoElement,
  action?: LivenessActionType
): Promise<CapturedFacePhoto> {
  const canvas = drawVideoFrameToCanvas(video);
  const { blob, dataUrl } = await canvasToJpegBlob(canvas, 0.92);
  return { blob, dataUrl, width: canvas.width, height: canvas.height, action };
}

async function capturePortraitCandidate(
  video: HTMLVideoElement,
  metrics: FaceMetrics
): Promise<PortraitCandidate> {
  const canvas = drawVideoFrameToCanvas(video);
  const sharpness = estimateSharpness(canvas);
  const posePenalty =
    Math.abs(metrics.yawDeg) + Math.abs(metrics.pitchDeg) + Math.abs(metrics.rollDeg);
  const blinkPenalty = (metrics.leftBlinkScore + metrics.rightBlinkScore) * 20;
  const score = sharpness - posePenalty * 1.5 - blinkPenalty;
  const { blob, dataUrl } = await canvasToJpegBlob(canvas, 0.92);
  return {
    photo: {
      blob,
      dataUrl,
      width: canvas.width,
      height: canvas.height,
      action: 'LOOK_STRAIGHT',
    },
    score,
  };
}

export function LivenessStep({
  muted,
  isDebugMode = false,
  onToggleMute,
  onComplete,
  onBack,
}: LivenessStepProps) {
  const { lang, t } = useI18n();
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
  const [guideText, setGuideText] = useState(t.liveness.idleDefault);
  const [failReason, setFailReason] = useState<string | null>(null);
  const [liveMetrics, setLiveMetrics] = useState<FaceMetrics | null>(null);
  const [showTelemetry, setShowTelemetry] = useState(false);

  const recorderRef = useRef<LivenessVideoRecorder>(new LivenessVideoRecorder());
  const phaseRef = useRef<LivenessPhase>('IDLE');
  const challengesRef = useRef<LivenessActionType[]>(challenges);
  const challengeIdxRef = useRef(0);
  const portraitCandidatesRef = useRef<PortraitCandidate[]>([]);
  const capturingStraightRef = useRef(false);
  const lastStraightCaptureAtRef = useRef(0);
  const snapshotsRef = useRef<CapturedFacePhoto[]>([]);
  const holdStartRef = useRef<number | null>(null);
  const noFaceSinceRef = useRef<number | null>(null);
  const multiFaceSinceRef = useRef<number | null>(null);
  const eyesClosedSinceRef = useRef<number | null>(null);
  const seenEyesOpenForBlinkRef = useRef(false);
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
    isMirrored,
    canFlip,
    lensLabel,
    canSwitchLens,
    switchCamera,
    switchLens,
    retry,
  } = useCamera({
    preferredFacingMode: 'user',
    preferTelephoto: false,
    idealWidth: 640,
    idealHeight: 480,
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
    eyesClosedSinceRef.current = null;
    seenEyesOpenForBlinkRef.current = false;
    playAudioPrompt('/audio/failed.mp3', mutedRef.current);
  }, []);

  const startSession = useCallback(() => {
    if (!stream || modelStatus !== 'ready') return;

    const freshChallenges = generateRandomChallenges(3);
    challengesRef.current = freshChallenges;
    setChallenges(freshChallenges);
    challengeIdxRef.current = 0;
    setChallengeIdx(0);
    portraitCandidatesRef.current = [];
    capturingStraightRef.current = false;
    lastStraightCaptureAtRef.current = 0;
    snapshotsRef.current = [];
    holdStartRef.current = null;
    noFaceSinceRef.current = null;
    multiFaceSinceRef.current = null;
    eyesClosedSinceRef.current = null;
    seenEyesOpenForBlinkRef.current = false;
    advancingRef.current = false;
    setFailReason(null);
    setHoldProgress(0);
    setTimeLeft(CHALLENGE_TIMEOUT_SEC);

    phaseRef.current = 'FACE_ALIGN';
    setPhase('FACE_ALIGN');
    setGuideText(t.liveness.actions.LOOK_STRAIGHT.instruction);
    playLivenessVoicePrompt(
      LIVENESS_ACTION_META.LOOK_STRAIGHT.audioFile,
      t.liveness.actions.LOOK_STRAIGHT.speechEn,
      lang,
      mutedRef.current
    );
  }, [lang, modelStatus, stream, t.liveness.actions.LOOK_STRAIGHT]);

  // Per-challenge 10s countdown timer
  useEffect(() => {
    if (phase !== 'CHALLENGES') return;

    setTimeLeft(CHALLENGE_TIMEOUT_SEC);
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          triggerFail(t.liveness.timeoutFailed);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [phase, challengeIdx, t.liveness.timeoutFailed, triggerFail]);

  // Main real-time FaceLandmarker RAF loop (throttled & adaptive for smooth mobile cam)
  useEffect(() => {
    if (!cameraReady || modelStatus !== 'ready') return;

    let rafId = 0;
    let lastMetricUiUpdate = 0;
    let nextDetectAt = 0;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);

      const currentPhase = phaseRef.current;
      if (currentPhase !== 'FACE_ALIGN' && currentPhase !== 'CHALLENGES') {
        return;
      }

      if (advancingRef.current || now < nextDetectAt) return;

      const video = videoRef.current;
      if (!video || video.readyState < 2) return;

      const t0 = performance.now();
      const metrics = livenessDetector.detect(video, t0);
      const inferMs = performance.now() - t0;
      nextDetectAt =
        now + Math.max(MIN_LIVENESS_DETECT_INTERVAL_MS, Math.min(180, inferMs * 1.4));

      if (!metrics) return;

      if (now - lastMetricUiUpdate > 160) {
        setLiveMetrics(metrics);
        lastMetricUiUpdate = now;
      }

      // Strict face count monitoring
      if (metrics.faceCount === 0) {
        holdStartRef.current = null;
        setHoldProgress(0);
        multiFaceSinceRef.current = null;

        if (currentPhase === 'CHALLENGES') {
          if (noFaceSinceRef.current === null) noFaceSinceRef.current = now;
          else if (now - noFaceSinceRef.current > NO_FACE_GRACE_MS) {
            triggerFail(t.liveness.lostFaceFailed);
            return;
          }
        } else {
          setGuideText(t.liveness.noFace);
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
            triggerFail(t.liveness.multiFaceFailed);
            return;
          }
          setGuideText(t.liveness.multiFace);
        }
        return;
      }

      multiFaceSinceRef.current = null;

      // Monitor eyes-closed duration: allow natural blinks, reject keeping eyes shut
      const eyesClosed = areEyesClosed(metrics);
      const eyesOpen = areEyesOpen(metrics);
      if (eyesOpen) {
        seenEyesOpenForBlinkRef.current = true;
      }
      if (eyesClosed) {
        if (eyesClosedSinceRef.current === null) {
          eyesClosedSinceRef.current = now;
        } else if (
          currentPhase === 'CHALLENGES' &&
          now - eyesClosedSinceRef.current > EYES_CLOSED_FAIL_MS
        ) {
          triggerFail(t.liveness.eyesClosedFailed);
          return;
        }
      } else {
        eyesClosedSinceRef.current = null;
      }

      // Silent background portrait capture: up to 5 valid straight-face shots across the session
      if (
        portraitCandidatesRef.current.length < MAX_SILENT_PORTRAIT_SHOTS &&
        !capturingStraightRef.current &&
        now - lastStraightCaptureAtRef.current >= SILENT_PORTRAIT_MIN_INTERVAL_MS &&
        evaluateLivenessAction('LOOK_STRAIGHT', metrics)
      ) {
        capturingStraightRef.current = true;
        lastStraightCaptureAtRef.current = now;
        void capturePortraitCandidate(video, metrics)
          .then((candidate) => {
            if (
              (phaseRef.current === 'FACE_ALIGN' ||
                phaseRef.current === 'CHALLENGES' ||
                phaseRef.current === 'FINALIZING') &&
              portraitCandidatesRef.current.length < MAX_SILENT_PORTRAIT_SHOTS
            ) {
              portraitCandidatesRef.current.push(candidate);
            }
          })
          .finally(() => {
            capturingStraightRef.current = false;
          });
      }

      // PHASE 1: Face-in-frame alignment (does not disclose portrait capture)
      if (currentPhase === 'FACE_ALIGN') {
        if (!metrics.isGoodDistance) {
          holdStartRef.current = null;
          setHoldProgress(0);
          setGuideText(
            metrics.distanceHint === 'too_far'
              ? t.liveness.tooFar
              : t.liveness.tooClose
          );
          return;
        }
        if (!metrics.isCenteredInOval) {
          holdStartRef.current = null;
          setHoldProgress(0);
          setGuideText(t.liveness.centerOval);
          return;
        }

        const isStraight = evaluateLivenessAction('LOOK_STRAIGHT', metrics);
        if (!isStraight) {
          holdStartRef.current = null;
          setHoldProgress(0);
          const closedTooLong =
            eyesClosedSinceRef.current !== null &&
            now - eyesClosedSinceRef.current >= EYES_CLOSED_WARN_MS;
          setGuideText(closedTooLong ? t.liveness.keepEyesOpen : t.liveness.keepStraight);
          return;
        }

        if (holdStartRef.current === null) {
          holdStartRef.current = now;
        }
        const elapsed = now - holdStartRef.current;
        const progress = Math.min(1, elapsed / STRAIGHT_HOLD_MS);
        setHoldProgress(progress);
        setGuideText(t.liveness.holdSteadyStraight);

        if (elapsed >= STRAIGHT_HOLD_MS) {
          advancingRef.current = true;
          const finishAlign = () => {
            playAudioPrompt('/audio/ding.mp3', mutedRef.current);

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
            seenEyesOpenForBlinkRef.current = areEyesOpen(metrics);
            phaseRef.current = 'CHALLENGES';
            setPhase('CHALLENGES');

            const firstAction = challengesRef.current[0];
            setGuideText(t.liveness.actions[firstAction].instruction);
            window.setTimeout(() => {
              if (phaseRef.current === 'CHALLENGES') {
                playLivenessVoicePrompt(
                  LIVENESS_ACTION_META[firstAction].audioFile,
                  t.liveness.actions[firstAction].speechEn,
                  lang,
                  mutedRef.current
                );
              }
              advancingRef.current = false;
            }, 150);
          };

          if (portraitCandidatesRef.current.length === 0) {
            void capturePortraitCandidate(video, metrics)
              .then((candidate) => {
                if (phaseRef.current === 'FACE_ALIGN') {
                  portraitCandidatesRef.current.push(candidate);
                }
              })
              .finally(finishAlign);
          } else {
            finishAlign();
          }
        }
        return;
      }

      // PHASE 2: 3 random liveness challenges in 1 continuous video
      {
        const idx = challengeIdxRef.current;
        const currentAction = challengesRef.current[idx];
        const matched =
          currentAction === 'BLINK_EYE'
            ? seenEyesOpenForBlinkRef.current &&
              evaluateLivenessAction('BLINK_EYE', metrics)
            : evaluateLivenessAction(currentAction, metrics);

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
              seenEyesOpenForBlinkRef.current = false;

              const nextAction = challengesRef.current[nextIdx];
              setGuideText(t.liveness.actions[nextAction].instruction);
              window.setTimeout(() => {
                if (phaseRef.current === 'CHALLENGES') {
                  playLivenessVoicePrompt(
                    LIVENESS_ACTION_META[nextAction].audioFile,
                    t.liveness.actions[nextAction].speechEn,
                    lang,
                    mutedRef.current
                  );
                }
                advancingRef.current = false;
              }, 200);
            } else {
              // All challenges passed -> stop video and finish!
              phaseRef.current = 'FINALIZING';
              setPhase('FINALIZING');
              setGuideText(t.liveness.finalizing);
              try {
                const videoData = await recorderRef.current.stop();
                const bestCandidate = portraitCandidatesRef.current.reduce<
                  PortraitCandidate | undefined
                >(
                  (best, cand) => (!best || cand.score > best.score ? cand : best),
                  undefined
                );
                const straightFace =
                  bestCandidate?.photo ??
                  (await captureVideoSnapshot(video, 'LOOK_STRAIGHT'));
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
                  `Video error: ${err instanceof Error ? err.message : 'Unknown'}`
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
  }, [cameraReady, lang, modelStatus, onComplete, stream, t.liveness, triggerFail, videoRef]);

  const currentAction =
    phase === 'CHALLENGES' ? challenges[challengeIdx] : null;

  const faceTone: 'idle' | 'active' | 'good' | 'error' =
    phase === 'FAILED'
      ? 'error'
      : holdProgress > 0.1
        ? 'good'
        : phase === 'CHALLENGES'
          ? 'active'
          : 'idle';

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 sm:gap-3">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-white sm:text-base">
          {t.liveness.title}
        </h2>

        <div className="flex items-center gap-1.5">
          {canSwitchLens && (
            <button
              type="button"
              onClick={switchLens}
              title={`${t.cardCapture.zoomLabel}: ${lensLabel}`}
              className="flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-800"
            >
              <ZoomIn className="h-3.5 w-3.5" />
              <span>{lensLabel}</span>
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
          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? t.liveness.soundOff : t.liveness.soundOn}
            className="flex min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-800"
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-sky-400" />
            )}
            {muted ? t.liveness.soundOff : t.liveness.soundOn}
          </button>
        </div>
      </div>

      {/* Challenge progress pills */}
      <div className="grid shrink-0 grid-cols-3 gap-1.5 sm:gap-2">
        {challenges.map((action, idx) => {
          const isDone =
            phase === 'FINALIZING' || (phase === 'CHALLENGES' && idx < challengeIdx);
          const isCurrent = phase === 'CHALLENGES' && idx === challengeIdx;
          return (
            <div
              key={`${action}-${idx}`}
              className={`flex items-center justify-center gap-1 rounded-xl border px-1.5 py-1.5 text-[11px] font-medium sm:px-2 sm:text-xs ${
                isDone
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : isCurrent
                    ? 'border-sky-500/70 bg-sky-500/15 text-sky-200'
                    : 'border-slate-800 bg-slate-900/60 text-slate-500'
              }`}
            >
              {isDone && <Check className="h-3 w-3 shrink-0" />}
              <span className="truncate">{t.liveness.actions[action].label}</span>
            </div>
          );
        })}
      </div>

      {/* Camera & Oval Face Guide fills remaining height without scrolling */}
      <div className="relative mx-auto min-h-0 flex-1 w-full max-w-[460px] overflow-hidden rounded-2xl border border-slate-800 bg-black">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={isMirrored ? { transform: 'scaleX(-1)' } : undefined}
          className="h-full w-full object-cover"
        />

        {/* Aspect-locked human face silhouette mask */}
        <FaceSilhouetteOverlay tone={faceTone} />

        {/* Top badges: model status / REC indicator / countdown */}
        <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-3 py-1 text-xs font-medium text-slate-200 backdrop-blur">
            {modelStatus === 'loading' && (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                {t.liveness.preparingCam}
              </>
            )}
            {modelStatus === 'ready' && phase === 'CHALLENGES' && (
              <>
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
                <Video className="h-3.5 w-3.5 text-rose-400" />
                {t.liveness.recording}
              </>
            )}
            {modelStatus === 'ready' && phase !== 'CHALLENGES' && (
              <>
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                {t.liveness.ready}
              </>
            )}
            {modelStatus === 'error' && (
              <>
                <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                {t.liveness.modelError}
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
              {t.liveness.challengePrefix} {challengeIdx + 1}/{challenges.length}:{' '}
              {t.liveness.actions[currentAction].label}
            </div>
          )}

          <div className="rounded-xl bg-slate-950/88 px-3.5 py-2.5 backdrop-blur">
            <div className="flex items-center justify-center gap-3">
              {(currentAction || phase === 'FACE_ALIGN') && (
                <LivenessActionIllustration
                  action={currentAction ?? 'LOOK_STRAIGHT'}
                />
              )}
              <p className="text-left text-xs font-medium text-white sm:text-sm">
                {guideText}
              </p>
            </div>
            {(phase === 'FACE_ALIGN' || phase === 'CHALLENGES') && (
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
              {t.liveness.startBtn}
            </button>
          </div>
        )}

        {/* Failed / Reset overlay */}
        {phase === 'FAILED' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-slate-950/85 p-6 text-center backdrop-blur">
            <AlertTriangle className="h-10 w-10 text-rose-400" />
            <div>
              <h3 className="text-base font-semibold text-white">{t.liveness.failedTitle}</h3>
              <p className="mt-1 max-w-xs text-xs text-slate-300">{failReason}</p>
            </div>
            <button
              type="button"
              onClick={startSession}
              className="flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
            >
              <RotateCcw className="h-4 w-4" />
              {t.liveness.retryBtn}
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
              {t.cardCapture.retry}
            </button>
          </div>
        )}
      </div>

      {/* Bottom bar (AI telemetry only visible in debug mode) */}
      <div className="flex shrink-0 flex-col gap-2">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800 sm:text-sm"
          >
            {t.liveness.backBtn}
          </button>
          {isDebugMode && (
            <button
              type="button"
              onClick={() => setShowTelemetry((v) => !v)}
              className="text-xs text-slate-400 underline decoration-slate-700 underline-offset-4 hover:text-slate-200"
            >
              {showTelemetry ? 'Ẩn thông số AI debug' : 'Hiện thông số AI debug'}
            </button>
          )}
        </div>

        {isDebugMode && showTelemetry && liveMetrics && (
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
