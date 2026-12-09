import {
  FaceLandmarker,
  FilesetResolver,
  type FaceLandmarkerResult,
} from '@mediapipe/tasks-vision';
import type { LivenessActionType } from '../types/ekyc';
import { publicAsset } from '../utils/publicAsset';

export interface FaceMetrics {
  faceCount: number;
  /** Positive = user turned to their left; Negative = user turned to their right */
  yawDeg: number;
  /** Positive = looking up; Negative = looking down */
  pitchDeg: number;
  /** Positive = tilted right; Negative = tilted left */
  rollDeg: number;
  smileScore: number;
  leftBlinkScore: number;
  rightBlinkScore: number;
  /** Normalized face center (0..1) */
  centerX: number;
  centerY: number;
  /** Normalized face box width & height (0..1) */
  faceWidth: number;
  faceHeight: number;
  isCenteredInOval: boolean;
  isGoodDistance: boolean;
  distanceHint: 'ok' | 'too_far' | 'too_close';
}

export const LIVENESS_THRESHOLDS = {
  LOOK_LEFT_YAW: 15,
  LOOK_RIGHT_YAW: -15,
  STRAIGHT_MAX_YAW: 10,
  STRAIGHT_MAX_PITCH: 15,
  STRAIGHT_MAX_ROLL: 11,
  INCLINE_RIGHT_ROLL: 13,
  INCLINE_LEFT_ROLL: -13,
  SMILE_SCORE: 0.36,
  BLINK_CLOSED_SCORE: 0.32,
  EYES_OPEN_MAX_BLINK: 0.3,
};

const FACE_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

export const RANDOM_CHALLENGE_POOL: LivenessActionType[] = [
  'LOOK_LEFT',
  'LOOK_RIGHT',
  'SMILE',
  'BLINK_EYE',
  'INCLINE_LEFT',
  'INCLINE_RIGHT',
];

export function generateRandomChallenges(count = 3): LivenessActionType[] {
  const pool = [...RANDOM_CHALLENGE_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, pool.length));
}

export function areEyesOpen(metrics: FaceMetrics): boolean {
  return (
    metrics.leftBlinkScore < LIVENESS_THRESHOLDS.EYES_OPEN_MAX_BLINK &&
    metrics.rightBlinkScore < LIVENESS_THRESHOLDS.EYES_OPEN_MAX_BLINK
  );
}

export function areEyesClosed(metrics: FaceMetrics): boolean {
  return (
    metrics.leftBlinkScore >= LIVENESS_THRESHOLDS.BLINK_CLOSED_SCORE &&
    metrics.rightBlinkScore >= LIVENESS_THRESHOLDS.BLINK_CLOSED_SCORE
  );
}

export function evaluateLivenessAction(
  action: LivenessActionType,
  metrics: FaceMetrics
): boolean {
  if (metrics.faceCount !== 1) return false;

  switch (action) {
    case 'LOOK_STRAIGHT':
      return (
        metrics.isCenteredInOval &&
        metrics.isGoodDistance &&
        Math.abs(metrics.yawDeg) <= LIVENESS_THRESHOLDS.STRAIGHT_MAX_YAW &&
        Math.abs(metrics.pitchDeg) <= LIVENESS_THRESHOLDS.STRAIGHT_MAX_PITCH &&
        Math.abs(metrics.rollDeg) <= LIVENESS_THRESHOLDS.STRAIGHT_MAX_ROLL &&
        areEyesOpen(metrics)
      );
    case 'LOOK_LEFT':
      return areEyesOpen(metrics) && metrics.yawDeg >= LIVENESS_THRESHOLDS.LOOK_LEFT_YAW;
    case 'LOOK_RIGHT':
      return areEyesOpen(metrics) && metrics.yawDeg <= LIVENESS_THRESHOLDS.LOOK_RIGHT_YAW;
    case 'SMILE':
      return areEyesOpen(metrics) && metrics.smileScore >= LIVENESS_THRESHOLDS.SMILE_SCORE;
    case 'BLINK_EYE':
      return areEyesClosed(metrics);
    case 'INCLINE_LEFT':
      return areEyesOpen(metrics) && metrics.rollDeg <= LIVENESS_THRESHOLDS.INCLINE_LEFT_ROLL;
    case 'INCLINE_RIGHT':
      return areEyesOpen(metrics) && metrics.rollDeg >= LIVENESS_THRESHOLDS.INCLINE_RIGHT_ROLL;
  }
}

function getBlendshape(
  result: FaceLandmarkerResult,
  name: string
): number {
  const categories = result.faceBlendshapes?.[0]?.categories;
  if (!categories) return 0;
  const item = categories.find((c) => c.categoryName === name);
  return item ? item.score : 0;
}

export class MediaPipeLivenessDetector {
  private landmarker: FaceLandmarker | null = null;
  private initPromise: Promise<void> | null = null;
  private lastVideoTime = -1;
  private lastDetectTimestampMs = -1;

  isReady(): boolean {
    return this.landmarker !== null;
  }

  async init(): Promise<void> {
    if (this.landmarker) return;
    if (this.initPromise) return this.initPromise;

    // Android WebGL GPU delegate (especially Adreno float16 / Mali) frequently fails to
    // detect faces or stalls; XNNPACK CPU WASM is reliable and fast on Android.
    const isAndroid =
      typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
    const preferredDelegate: 'CPU' | 'GPU' = isAndroid ? 'CPU' : 'GPU';

    this.initPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(publicAsset('/wasm/mediapipe'));
      this.landmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: FACE_LANDMARKER_MODEL_URL,
          delegate: preferredDelegate,
        },
        runningMode: 'VIDEO',
        numFaces: 2,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    })();

    try {
      await this.initPromise;
    } catch (err) {
      // Fallback to CPU delegate if WebGL/GPU delegate fails
      if (preferredDelegate === 'CPU') {
        this.initPromise = null;
        throw err;
      }
      try {
        const vision = await FilesetResolver.forVisionTasks(publicAsset('/wasm/mediapipe'));
        this.landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: FACE_LANDMARKER_MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numFaces: 2,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
          minFaceDetectionConfidence: 0.5,
          minFacePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      } catch {
        this.initPromise = null;
        throw err;
      }
    }
  }

  detect(video: HTMLVideoElement, timestampMs: number): FaceMetrics | null {
    if (!this.landmarker || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

    if (video.currentTime > 0 && video.currentTime === this.lastVideoTime) {
      return null;
    }
    this.lastVideoTime = video.currentTime;

    const safeTs = Math.max(Math.round(timestampMs), this.lastDetectTimestampMs + 1);
    this.lastDetectTimestampMs = safeTs;

    const result = this.landmarker.detectForVideo(video, safeTs);
    const faceCount = result.faceLandmarks?.length ?? 0;

    if (faceCount === 0) {
      return {
        faceCount: 0,
        yawDeg: 0,
        pitchDeg: 0,
        rollDeg: 0,
        smileScore: 0,
        leftBlinkScore: 0,
        rightBlinkScore: 0,
        centerX: 0.5,
        centerY: 0.5,
        faceWidth: 0,
        faceHeight: 0,
        isCenteredInOval: false,
        isGoodDistance: false,
        distanceHint: 'too_far',
      };
    }

    const landmarks = result.faceLandmarks[0];
    let minX = 1;
    let maxX = 0;
    let minY = 1;
    let maxY = 0;
    for (const pt of landmarks) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }

    const faceWidth = maxX - minX;
    const faceHeight = maxY - minY;
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    // Extract yaw & pitch from facial transformation matrix (4x4 column-major)
    let yawDeg = 0;
    let pitchDeg = 0;
    const matrix = result.facialTransformationMatrixes?.[0]?.data;
    if (matrix && matrix.length >= 16) {
      const r02 = matrix[8];
      const r12 = matrix[9];
      const r22 = matrix[10];
      const rawYaw = Math.atan2(r02, r22) * (180 / Math.PI);
      const rawPitch =
        Math.atan2(-r12, Math.sqrt(r02 * r02 + r22 * r22)) * (180 / Math.PI);
      yawDeg = Number.isFinite(rawYaw) ? rawYaw : 0;
      pitchDeg = Number.isFinite(rawPitch) ? rawPitch : 0;
    }

    // Compute roll cleanly from outer eye corners (#33 = user's right eye, #263 = user's left eye).
    // Negated because image Y grows downward: tilting user's right lowers #33 (dy < 0) -> positive rollDeg;
    // tilting user's left lowers #263 (dy > 0) -> negative rollDeg.
    const eyeA = landmarks[33];
    const eyeB = landmarks[263];
    const rollDeg =
      eyeA && eyeB
        ? -Math.atan2(
            (eyeB.y - eyeA.y) * video.videoHeight,
            (eyeB.x - eyeA.x) * video.videoWidth
          ) *
          (180 / Math.PI)
        : 0;

    const smileLeft = getBlendshape(result, 'mouthSmileLeft');
    const smileRight = getBlendshape(result, 'mouthSmileRight');
    const smileScore = (smileLeft + smileRight) / 2;
    const leftBlinkScore = getBlendshape(result, 'eyeBlinkLeft');
    const rightBlinkScore = getBlendshape(result, 'eyeBlinkRight');

    const isCenteredInOval =
      Math.abs(centerX - 0.5) <= 0.16 && Math.abs(centerY - 0.48) <= 0.18;

    let distanceHint: 'ok' | 'too_far' | 'too_close' = 'ok';
    if (faceWidth < 0.2) distanceHint = 'too_far';
    else if (faceWidth > 0.78) distanceHint = 'too_close';

    return {
      faceCount,
      yawDeg,
      pitchDeg,
      rollDeg,
      smileScore,
      leftBlinkScore,
      rightBlinkScore,
      centerX,
      centerY,
      faceWidth,
      faceHeight,
      isCenteredInOval,
      isGoodDistance: distanceHint === 'ok',
      distanceHint,
    };
  }

  dispose(): void {
    this.landmarker?.close();
    this.landmarker = null;
    this.initPromise = null;
  }
}

export const livenessDetector = new MediaPipeLivenessDetector();
