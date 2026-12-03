import * as tf from '@tensorflow/tfjs';
import * as tflite from '@tensorflow/tfjs-tflite';
import type {
  CardDetectionResult,
  CardPoseType,
  CornerPoint,
  NationalIdType,
} from '../types/ekyc';
import { publicAsset } from '../utils/publicAsset';

export interface CardDetectorConfig {
  modelUrl: string;
  labelsUrl: string;
  wasmPath: string;
  inputSize: number;
  confidenceThreshold: number;
  nmsIouThreshold: number;
}

export const DEFAULT_CARD_DETECTOR_CONFIG: CardDetectorConfig = {
  modelUrl: publicAsset('/models/edge-s-cc-fp16.tflite'),
  labelsUrl: publicAsset('/models/labels-chip.txt'),
  wasmPath: publicAsset('/wasm/tflite/'),
  inputSize: 416,
  confidenceThreshold: 0.35,
  nmsIouThreshold: 0.6,
};

interface RawRecognition {
  title: string;
  classId: number;
  confidence: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function parseLabelMeta(title: string): {
  cardType: NationalIdType;
  cardPoseType: CardPoseType;
} {
  let cardType: NationalIdType = 'UNKNOWN';
  if (title.startsWith('9-')) cardType = 'CMND9SO';
  else if (title.startsWith('12-')) cardType = 'CCCD';
  else if (title.startsWith('pp-')) cardType = 'PASSPORT';

  let cardPoseType: CardPoseType = 'UNKNOWN';
  if (title.includes('-front-')) cardPoseType = 'FRONT';
  else if (title.includes('-back-')) cardPoseType = 'BACK';

  return { cardType, cardPoseType };
}

function boxIou(a: RawRecognition, b: RawRecognition): number {
  const interLeft = Math.max(a.left, b.left);
  const interTop = Math.max(a.top, b.top);
  const interRight = Math.min(a.right, b.right);
  const interBottom = Math.min(a.bottom, b.bottom);

  const interW = Math.max(0, interRight - interLeft);
  const interH = Math.max(0, interBottom - interTop);
  const interArea = interW * interH;
  if (interArea <= 0) return 0;

  const areaA = Math.max(0, a.right - a.left) * Math.max(0, a.bottom - a.top);
  const areaB = Math.max(0, b.right - b.left) * Math.max(0, b.bottom - b.top);
  const unionArea = areaA + areaB - interArea;
  return unionArea > 0 ? interArea / unionArea : 0;
}

function runPerClassNms(
  detections: RawRecognition[],
  iouThreshold: number
): RawRecognition[] {
  const byClass = new Map<number, RawRecognition[]>();
  for (const det of detections) {
    const arr = byClass.get(det.classId);
    if (arr) arr.push(det);
    else byClass.set(det.classId, [det]);
  }

  const kept: RawRecognition[] = [];
  for (const group of byClass.values()) {
    group.sort((a, b) => b.confidence - a.confidence);
    while (group.length > 0) {
      const best = group.shift()!;
      kept.push(best);
      for (let i = group.length - 1; i >= 0; i--) {
        if (boxIou(best, group[i]) >= iouThreshold) {
          group.splice(i, 1);
        }
      }
    }
  }
  return kept;
}

/**
 * Browser port of Android `YoloV5Classifier` + `FourPointDetector`
 * running `edge-s-cc-fp16.tflite` (YOLOv5 FP16, 416x416, 30 classes).
 */
export class TFLiteCardDetector {
  private config: CardDetectorConfig;
  private model: tflite.TFLiteModel | null = null;
  private labels: string[] = [];
  private letterboxCanvas: HTMLCanvasElement;
  private letterboxCtx: CanvasRenderingContext2D;
  private ready = false;
  private initPromise: Promise<void> | null = null;

  constructor(config: Partial<CardDetectorConfig> = {}) {
    this.config = { ...DEFAULT_CARD_DETECTOR_CONFIG, ...config };
    this.letterboxCanvas = document.createElement('canvas');
    this.letterboxCanvas.width = this.config.inputSize;
    this.letterboxCanvas.height = this.config.inputSize;
    const ctx = this.letterboxCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Could not create 2D canvas context for TFLite preprocessing');
    }
    this.letterboxCtx = ctx;
  }

  isReady(): boolean {
    return this.ready;
  }

  async init(): Promise<void> {
    if (this.ready) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      await tf.ready();
      tflite.setWasmPath(this.config.wasmPath);

      const [labelsRes, loadedModel] = await Promise.all([
        fetch(this.config.labelsUrl).then((r) => {
          if (!r.ok) throw new Error(`Failed to load labels (${r.status})`);
          return r.text();
        }),
        tflite.loadTFLiteModel(this.config.modelUrl),
      ]);

      this.labels = labelsRes
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      this.model = loadedModel;
      this.ready = true;
    })();

    try {
      await this.initPromise;
    } catch (err) {
      this.initPromise = null;
      throw err;
    }
  }

  /**
   * Runs card & 4-corner detection on a video frame or captured canvas.
   * Returns null if fewer than 4 consistent corners of the same card type are detected.
   */
  detect(source: HTMLVideoElement | HTMLCanvasElement): CardDetectionResult | null {
    const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
    const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
    if (!this.ready || !this.model || srcW === 0 || srcH === 0) {
      return null;
    }

    const inputSize = this.config.inputSize;

    // 1. Letterbox resize onto gray 416x416 canvas (matches FourPointDetector.java)
    const scale = Math.min(inputSize / srcW, inputSize / srcH);
    const resizedW = Math.round(srcW * scale);
    const resizedH = Math.round(srcH * scale);
    const xTranslation = (inputSize - resizedW) / 2;
    const yTranslation = (inputSize - resizedH) / 2;

    this.letterboxCtx.fillStyle = '#808080';
    this.letterboxCtx.fillRect(0, 0, inputSize, inputSize);
    this.letterboxCtx.drawImage(source, xTranslation, yTranslation, resizedW, resizedH);

    // 2. Run TFLite inference inside tf.tidy to avoid WebGL/WASM tensor leaks
    let rawOutputData: Float32Array | null = null;
    let outputShape: number[] = [];

    tf.tidy(() => {
      const imgTensor = tf.browser.fromPixels(this.letterboxCanvas);
      const inputTensor = tf.expandDims(tf.div(tf.cast(imgTensor, 'float32'), 255.0), 0);
      const prediction = this.model!.predict(
        inputTensor as unknown as Parameters<tflite.TFLiteModel['predict']>[0]
      );
      const outTensor = (
        Array.isArray(prediction)
          ? prediction[0]
          : 'shape' in prediction && 'dataSync' in prediction
            ? prediction
            : Object.values(prediction)[0]
      ) as unknown as tf.Tensor;
      outputShape = outTensor.shape;
      rawOutputData = outTensor.dataSync() as Float32Array;
    });

    if (!rawOutputData || outputShape.length < 2) return null;

    const data: Float32Array = rawOutputData;
    const attrs = outputShape[outputShape.length - 1];
    const numBoxes = outputShape[outputShape.length - 2];
    const numClasses = Math.min(this.labels.length, attrs - 5);
    const objThresh = this.config.confidenceThreshold;

    // 3. Parse YOLOv5 output [1, numBoxes, 5 + numClasses]
    const detections: RawRecognition[] = [];
    for (let i = 0; i < numBoxes; i++) {
      const offset = i * attrs;
      const objConf = data[offset + 4];
      if (objConf < objThresh) continue;

      let bestClass = -1;
      let maxClassProb = 0;
      for (let c = 0; c < numClasses; c++) {
        const prob = data[offset + 5 + c];
        if (prob > maxClassProb) {
          maxClassProb = prob;
          bestClass = c;
        }
      }

      const confidence = objConf * maxClassProb;
      if (bestClass < 0 || confidence < objThresh) continue;

      const cx = data[offset] * inputSize;
      const cy = data[offset + 1] * inputSize;
      const w = data[offset + 2] * inputSize;
      const h = data[offset + 3] * inputSize;

      detections.push({
        title: this.labels[bestClass],
        classId: bestClass,
        confidence,
        left: Math.max(0, cx - w / 2),
        top: Math.max(0, cy - h / 2),
        right: Math.min(inputSize - 1, cx + w / 2),
        bottom: Math.min(inputSize - 1, cy + h / 2),
      });
    }

    if (detections.length < 4) return null;

    // 4. Per-class NMS
    const nmsDetections = runPerClassNms(detections, this.config.nmsIouThreshold);

    // 5. Extract corners & card feature flags (chip / cc / qr)
    const scaleX = srcW / resizedW;
    const scaleY = srcH / resizedH;

    const listTl: CornerPoint[] = [];
    const listTr: CornerPoint[] = [];
    const listBr: CornerPoint[] = [];
    const listBl: CornerPoint[] = [];

    let hasChip = false;
    let hasCC = false;
    let hasQR = false;

    for (const det of nmsDetections) {
      const { title, confidence } = det;
      if (title === 'chip') {
        hasChip = true;
        continue;
      }
      if (title === 'cc') {
        hasCC = true;
        continue;
      }
      if (title === 'qr') {
        hasQR = true;
        continue;
      }

      const { cardType, cardPoseType } = parseLabelMeta(title);
      if (title.endsWith('-tl')) {
        listTl.push({
          x: Math.max(0, Math.min(srcW, (det.left - xTranslation) * scaleX)),
          y: Math.max(0, Math.min(srcH, (det.top - yTranslation) * scaleY)),
          title,
          cardType,
          cardPoseType,
          confidence,
        });
      } else if (title.endsWith('-tr')) {
        listTr.push({
          x: Math.max(0, Math.min(srcW, (det.right - xTranslation) * scaleX)),
          y: Math.max(0, Math.min(srcH, (det.top - yTranslation) * scaleY)),
          title,
          cardType,
          cardPoseType,
          confidence,
        });
      } else if (title.endsWith('-br')) {
        listBr.push({
          x: Math.max(0, Math.min(srcW, (det.right - xTranslation) * scaleX)),
          y: Math.max(0, Math.min(srcH, (det.bottom - yTranslation) * scaleY)),
          title,
          cardType,
          cardPoseType,
          confidence,
        });
      } else if (title.endsWith('-bl')) {
        listBl.push({
          x: Math.max(0, Math.min(srcW, (det.left - xTranslation) * scaleX)),
          y: Math.max(0, Math.min(srcH, (det.bottom - yTranslation) * scaleY)),
          title,
          cardType,
          cardPoseType,
          confidence,
        });
      }
    }

    // Sort each corner bucket by confidence descending so we pick the strongest match
    listTl.sort((a, b) => b.confidence - a.confidence);
    listTr.sort((a, b) => b.confidence - a.confidence);
    listBr.sort((a, b) => b.confidence - a.confidence);
    listBl.sort((a, b) => b.confidence - a.confidence);

    // 6. Pick 4 consistent corners belonging to the same card family (12- / 9- / pp-)
    const families: NationalIdType[] = ['CCCD', 'CMND9SO', 'PASSPORT'];
    for (const family of families) {
      const tl = listTl.find((p) => p.cardType === family);
      const tr = listTr.find((p) => p.cardType === family);
      const br = listBr.find((p) => p.cardType === family);
      const bl = listBl.find((p) => p.cardType === family);

      if (!tl || !tr || !br || !bl) continue;

      // Ensure pose consistency for ID cards (all FRONT or all BACK)
      if (family !== 'PASSPORT') {
        const pose = tl.cardPoseType;
        if (
          pose === 'UNKNOWN' ||
          tr.cardPoseType !== pose ||
          br.cardPoseType !== pose ||
          bl.cardPoseType !== pose
        ) {
          continue;
        }
      }

      // Refine CCCD sub-type (matches FourPointDetector.java pickPoints)
      let resolvedType: NationalIdType = family;
      if (family === 'CCCD') {
        if (tl.cardPoseType === 'FRONT') {
          if (hasChip && hasQR) resolvedType = 'CCCDCHIP';
          else if (hasCC && !hasQR) resolvedType = 'CC';
        } else if (tl.cardPoseType === 'BACK' && hasQR) {
          resolvedType = 'CC';
        }
      }

      // Basic geometry sanity check: tl left of tr, bl left of br, top above bottom
      const widthTop = tr.x - tl.x;
      const widthBottom = br.x - bl.x;
      const heightLeft = bl.y - tl.y;
      const heightRight = br.y - tr.y;
      if (
        widthTop < srcW * 0.15 ||
        widthBottom < srcW * 0.15 ||
        heightLeft < srcH * 0.1 ||
        heightRight < srcH * 0.1
      ) {
        continue;
      }

      const avgConfidence =
        (tl.confidence + tr.confidence + br.confidence + bl.confidence) / 4;

      return {
        corners: [tl, tr, br, bl],
        cardType: resolvedType,
        cardPoseType: family === 'PASSPORT' ? 'FRONT' : tl.cardPoseType,
        hasChip,
        hasCC,
        hasQR,
        avgConfidence,
      };
    }

    return null;
  }

  dispose(): void {
    this.model = null;
    this.ready = false;
    this.initPromise = null;
  }
}

// Singleton instance so switching between Front and Back reuses the loaded 15MB model
export const cardDetector = new TFLiteCardDetector();
