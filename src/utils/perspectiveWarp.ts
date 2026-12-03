import type { Point2D } from '../types/ekyc';

/**
 * Solves an 8x8 linear system A * x = b using Gaussian elimination with partial pivoting.
 * Used to compute the 3x3 homography matrix mapping destination (rectified card) -> source (camera frame).
 */
function solveLinearSystem8x8(A: number[][], b: number[]): number[] | null {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(M[row][col]);
      if (val > maxVal) {
        maxVal = val;
        maxRow = row;
      }
    }
    if (maxVal < 1e-10) return null;

    if (maxRow !== col) {
      const tmp = M[col];
      M[col] = M[maxRow];
      M[maxRow] = tmp;
    }

    const pivot = M[col][col];
    for (let j = col; j <= n; j++) {
      M[col][j] /= pivot;
    }

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Computes homography matrix H mapping dstPoints -> srcPoints (inverse mapping for clean bilinear sampling).
 * Points order: [topLeft, topRight, bottomRight, bottomLeft].
 */
function computeHomography(
  dstPts: [Point2D, Point2D, Point2D, Point2D],
  srcPts: [Point2D, Point2D, Point2D, Point2D]
): number[] | null {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const x = dstPts[i].x;
    const y = dstPts[i].y;
    const u = srcPts[i].x;
    const v = srcPts[i].y;

    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  const h = solveLinearSystem8x8(A, b);
  if (!h) return null;
  return [...h, 1];
}

/**
 * Warps the quadrilateral defined by `corners` [tl, tr, br, bl] from `source`
 * into a rectified canvas of size `outWidth x outHeight` (matches Android ProcessImage 1600x1000)
 * using inverse homography + bilinear interpolation.
 */
export function warpCardPerspective(
  source: HTMLVideoElement | HTMLCanvasElement,
  corners: [Point2D, Point2D, Point2D, Point2D],
  outWidth = 1600,
  outHeight = 1000
): HTMLCanvasElement {
  const srcWidth =
    source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const srcHeight =
    source instanceof HTMLVideoElement ? source.videoHeight : source.height;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcWidth;
  srcCanvas.height = srcHeight;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) {
    throw new Error('Could not initialize 2D context for source frame');
  }
  srcCtx.drawImage(source, 0, 0, srcWidth, srcHeight);
  const srcImageData = srcCtx.getImageData(0, 0, srcWidth, srcHeight);
  const srcData = srcImageData.data;

  const dstCanvas = document.createElement('canvas');
  dstCanvas.width = outWidth;
  dstCanvas.height = outHeight;
  const dstCtx = dstCanvas.getContext('2d');
  if (!dstCtx) {
    throw new Error('Could not initialize 2D context for destination card');
  }

  const dstPts: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 0, y: 0 },
    { x: outWidth - 1, y: 0 },
    { x: outWidth - 1, y: outHeight - 1 },
    { x: 0, y: outHeight - 1 },
  ];

  const H = computeHomography(dstPts, corners);
  if (!H) {
    // Degenerate quad fallback: simple bounding box crop
    return cropBoundingBox(srcCanvas, corners, outWidth, outHeight);
  }

  const dstImageData = dstCtx.createImageData(outWidth, outHeight);
  const dstData = dstImageData.data;

  const [h0, h1, h2, h3, h4, h5, h6, h7, h8] = H;
  const maxX = srcWidth - 2;
  const maxY = srcHeight - 2;

  for (let y = 0; y < outHeight; y++) {
    const h1y = h1 * y + h2;
    const h4y = h4 * y + h5;
    const h7y = h7 * y + h8;
    const rowOffset = y * outWidth * 4;

    for (let x = 0; x < outWidth; x++) {
      const denom = h6 * x + h7y;
      if (Math.abs(denom) < 1e-8) continue;

      const sx = (h0 * x + h1y) / denom;
      const sy = (h3 * x + h4y) / denom;

      const dstIdx = rowOffset + x * 4;
      if (sx < 0 || sy < 0 || sx >= maxX || sy >= maxY) {
        const cx = Math.max(0, Math.min(srcWidth - 1, Math.round(sx)));
        const cy = Math.max(0, Math.min(srcHeight - 1, Math.round(sy)));
        const sIdx = (cy * srcWidth + cx) * 4;
        dstData[dstIdx] = srcData[sIdx];
        dstData[dstIdx + 1] = srcData[sIdx + 1];
        dstData[dstIdx + 2] = srcData[sIdx + 2];
        dstData[dstIdx + 3] = 255;
        continue;
      }

      const x0 = sx | 0;
      const y0 = sy | 0;
      const fx = sx - x0;
      const fy = sy - y0;
      const fx1 = 1 - fx;
      const fy1 = 1 - fy;

      const w00 = fx1 * fy1;
      const w10 = fx * fy1;
      const w01 = fx1 * fy;
      const w11 = fx * fy;

      const idx00 = (y0 * srcWidth + x0) * 4;
      const idx10 = idx00 + 4;
      const idx01 = idx00 + srcWidth * 4;
      const idx11 = idx01 + 4;

      dstData[dstIdx] =
        srcData[idx00] * w00 +
        srcData[idx10] * w10 +
        srcData[idx01] * w01 +
        srcData[idx11] * w11;
      dstData[dstIdx + 1] =
        srcData[idx00 + 1] * w00 +
        srcData[idx10 + 1] * w10 +
        srcData[idx01 + 1] * w01 +
        srcData[idx11 + 1] * w11;
      dstData[dstIdx + 2] =
        srcData[idx00 + 2] * w00 +
        srcData[idx10 + 2] * w10 +
        srcData[idx01 + 2] * w01 +
        srcData[idx11 + 2] * w11;
      dstData[dstIdx + 3] = 255;
    }
  }

  dstCtx.putImageData(dstImageData, 0, 0);
  return dstCanvas;
}

function cropBoundingBox(
  srcCanvas: HTMLCanvasElement,
  corners: [Point2D, Point2D, Point2D, Point2D],
  outWidth: number,
  outHeight: number
): HTMLCanvasElement {
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const minX = Math.max(0, Math.min(...xs));
  const minY = Math.max(0, Math.min(...ys));
  const maxX = Math.min(srcCanvas.width, Math.max(...xs));
  const maxY = Math.min(srcCanvas.height, Math.max(...ys));

  const dstCanvas = document.createElement('canvas');
  dstCanvas.width = outWidth;
  dstCanvas.height = outHeight;
  const ctx = dstCanvas.getContext('2d')!;
  ctx.drawImage(
    srcCanvas,
    minX,
    minY,
    Math.max(1, maxX - minX),
    Math.max(1, maxY - minY),
    0,
    0,
    outWidth,
    outHeight
  );
  return dstCanvas;
}

/**
 * Fallback capture: crops the exact DOM guide-box region from an `object-cover` <video>
 * (mapping screen coordinates back to raw video pixels, accounting for mirror) and scales to 1600x1000.
 */
export function cropGuideFrame(
  video: HTMLVideoElement,
  guideBox?: HTMLElement | null,
  isMirrored = false,
  outWidth = 1600,
  outHeight = 1000
): HTMLCanvasElement {
  const vw = video.videoWidth;
  const vh = video.videoHeight;

  let sx = 0;
  let sy = 0;
  let cropW = vw;
  let cropH = vh;

  if (guideBox && vw > 0 && vh > 0) {
    const vRect = video.getBoundingClientRect();
    const gRect = guideBox.getBoundingClientRect();
    if (vRect.width > 0 && vRect.height > 0 && gRect.width > 0 && gRect.height > 0) {
      // object-cover scale & offset
      const scale = Math.max(vRect.width / vw, vRect.height / vh);
      const offsetX = (vRect.width - vw * scale) / 2;
      const offsetY = (vRect.height - vh * scale) / 2;

      const relLeft = isMirrored
        ? vRect.right - gRect.right
        : gRect.left - vRect.left;
      const relTop = gRect.top - vRect.top;

      sx = Math.max(0, (relLeft - offsetX) / scale);
      sy = Math.max(0, (relTop - offsetY) / scale);
      cropW = Math.min(vw - sx, gRect.width / scale);
      cropH = Math.min(vh - sy, gRect.height / scale);
    }
  } else {
    const targetRatio = outWidth / outHeight;
    cropW = vw * 0.72;
    cropH = cropW / targetRatio;
    if (cropH > vh * 0.78) {
      cropH = vh * 0.78;
      cropW = cropH * targetRatio;
    }
    sx = (vw - cropW) / 2;
    sy = (vh - cropH) / 2;
  }

  const canvas = document.createElement('canvas');
  canvas.width = outWidth;
  canvas.height = outHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(
    video,
    sx,
    sy,
    Math.max(1, cropW),
    Math.max(1, cropH),
    0,
    0,
    outWidth,
    outHeight
  );
  return canvas;
}

/**
 * Quick sharpness estimate (Laplacian variance on a downsampled grayscale crop).
 * Higher value = sharper image; typically < 35 indicates heavy motion blur.
 */
export function estimateSharpness(canvas: HTMLCanvasElement): number {
  const sampleW = 160;
  const sampleH = 100;
  const tmp = document.createElement('canvas');
  tmp.width = sampleW;
  tmp.height = sampleH;
  const ctx = tmp.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 100;
  ctx.drawImage(canvas, 0, 0, sampleW, sampleH);
  const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

  const gray = new Float32Array(sampleW * sampleH);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < sampleH - 1; y++) {
    for (let x = 1; x < sampleW - 1; x++) {
      const idx = y * sampleW + x;
      const lap =
        gray[idx - sampleW] +
        gray[idx + sampleW] +
        gray[idx - 1] +
        gray[idx + 1] -
        4 * gray[idx];
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }

  const mean = sum / count;
  return sumSq / count - mean * mean;
}

export function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality = 0.92
): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode JPEG image'));
          return;
        }
        const dataUrl = URL.createObjectURL(blob);
        resolve({ blob, dataUrl });
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Computes average normalized displacement of 4 corners between consecutive frames.
 * Returns a fraction of frame diagonal (e.g. 0.015 = 1.5% movement).
 */
export function computeCornerDisplacement(
  prev: [Point2D, Point2D, Point2D, Point2D],
  next: [Point2D, Point2D, Point2D, Point2D],
  frameWidth: number,
  frameHeight: number
): number {
  const diag = Math.hypot(frameWidth, frameHeight) || 1;
  let total = 0;
  for (let i = 0; i < 4; i++) {
    total += Math.hypot(next[i].x - prev[i].x, next[i].y - prev[i].y);
  }
  return total / 4 / diag;
}

export interface GlareMetrics {
  /** Fraction of near-clipped white pixels across the whole card ROI (0..1) */
  glareRatio: number;
  /** Highest clipped-pixel fraction in any 5x4 grid cell of the card ROI (0..1) */
  maxCellGlareRatio: number;
  isGlary: boolean;
}

/**
 * Detects specular glare hotspots on a card crop / ROI.
 * Combines whole-card clipped-highlight ratio and localized 5x4 grid hotspot check
 * so normal white/light card backgrounds do not false-trigger.
 */
let glareScratchCanvas: HTMLCanvasElement | null = null;
let glareScratchCtx: CanvasRenderingContext2D | null = null;

function getGlareScratchContext(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
} {
  if (!glareScratchCanvas) {
    glareScratchCanvas = document.createElement('canvas');
    glareScratchCanvas.width = width;
    glareScratchCanvas.height = height;
    glareScratchCtx = glareScratchCanvas.getContext('2d', { willReadFrequently: true });
  } else if (glareScratchCanvas.width !== width || glareScratchCanvas.height !== height) {
    glareScratchCanvas.width = width;
    glareScratchCanvas.height = height;
  }
  return { canvas: glareScratchCanvas, ctx: glareScratchCtx };
}

function analyzeGlareFromContext(
  ctx: CanvasRenderingContext2D,
  sampleW: number,
  sampleH: number
): GlareMetrics {
  const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

  // Precompute luma & chroma per pixel so we can check washed-out flat glare patches
  const luma = new Float32Array(sampleW * sampleH);
  const chroma = new Float32Array(sampleW * sampleH);
  for (let i = 0, p = 0; i < luma.length; i++, p += 4) {
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    luma[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    chroma[i] = maxC - minC;
  }

  const cols = 5;
  const rows = 4;
  const cellW = sampleW / cols;
  const cellH = sampleH / rows;
  const cellClipped = new Int32Array(cols * rows);
  const cellTotals = new Int32Array(cols * rows);

  let totalClipped = 0;
  const totalPixels = sampleW * sampleH;

  for (let y = 0; y < sampleH; y++) {
    const rIdx = Math.min(rows - 1, (y / cellH) | 0);
    for (let x = 0; x < sampleW; x++) {
      const idx = y * sampleW + x;
      const cIdx = Math.min(cols - 1, (x / cellW) | 0);
      const cellId = rIdx * cols + cIdx;
      cellTotals[cellId]++;

      const L = luma[idx];
      const C = chroma[idx];

      // Hard clipped highlight OR bright low-saturation washed-out patch (low local gradient)
      const isHardGlare = L >= 245 && C <= 18;
      let isWashedGlare = false;
      if (!isHardGlare && L >= 232 && C <= 20 && x + 1 < sampleW && y + 1 < sampleH) {
        const dx = Math.abs(L - luma[idx + 1]);
        const dy = Math.abs(L - luma[idx + sampleW]);
        if (dx <= 4 && dy <= 4) {
          isWashedGlare = true;
        }
      }

      if (isHardGlare || isWashedGlare) {
        totalClipped++;
        cellClipped[cellId]++;
      }
    }
  }

  let maxCellGlareRatio = 0;
  for (let i = 0; i < cellTotals.length; i++) {
    if (cellTotals[i] > 0) {
      const ratio = cellClipped[i] / cellTotals[i];
      if (ratio > maxCellGlareRatio) maxCellGlareRatio = ratio;
    }
  }

  const glareRatio = totalClipped / totalPixels;
  const isGlary = glareRatio >= 0.14 || maxCellGlareRatio >= 0.48;

  return { glareRatio, maxCellGlareRatio, isGlary };
}

/**
 * Detects specular glare hotspots on a card crop / ROI.
 * Combines whole-card clipped-highlight ratio and localized 5x4 grid hotspot check
 * so normal white/light card backgrounds do not false-trigger.
 */
export function detectGlare(canvas: HTMLCanvasElement): GlareMetrics {
  const sampleW = 160;
  const sampleH = 100;
  const { ctx } = getGlareScratchContext(sampleW, sampleH);
  if (!ctx) return { glareRatio: 0, maxCellGlareRatio: 0, isGlary: false };

  ctx.drawImage(canvas, 0, 0, sampleW, sampleH);
  return analyzeGlareFromContext(ctx, sampleW, sampleH);
}

/**
 * Checks glare directly inside the card bounding-box ROI of a live <video> or <canvas>.
 */
export function checkCardRoiGlare(
  source: HTMLVideoElement | HTMLCanvasElement,
  corners: [Point2D, Point2D, Point2D, Point2D]
): GlareMetrics {
  const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  if (srcW === 0 || srcH === 0) {
    return { glareRatio: 0, maxCellGlareRatio: 0, isGlary: false };
  }

  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const minX = Math.max(0, Math.min(...xs));
  const minY = Math.max(0, Math.min(...ys));
  const maxX = Math.min(srcW, Math.max(...xs));
  const maxY = Math.min(srcH, Math.max(...ys));
  const roiW = Math.max(1, maxX - minX);
  const roiH = Math.max(1, maxY - minY);

  const sampleW = 160;
  const sampleH = 100;
  const { ctx } = getGlareScratchContext(sampleW, sampleH);
  if (!ctx) return { glareRatio: 0, maxCellGlareRatio: 0, isGlary: false };

  ctx.drawImage(source, minX, minY, roiW, roiH, 0, 0, sampleW, sampleH);
  return analyzeGlareFromContext(ctx, sampleW, sampleH);
}

/**
 * Fast sharpness & glare evaluation computed on the bounding-box ROI of the card
 * inside a raw frame canvas, without running a full perspective warp first.
 */
function evaluateCardRoiQuality(
  frameCanvas: HTMLCanvasElement,
  corners: [Point2D, Point2D, Point2D, Point2D]
): { sharpness: number; glare: GlareMetrics } {
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const minX = Math.max(0, Math.min(...xs));
  const minY = Math.max(0, Math.min(...ys));
  const maxX = Math.min(frameCanvas.width, Math.max(...xs));
  const maxY = Math.min(frameCanvas.height, Math.max(...ys));
  const roiW = Math.max(1, maxX - minX);
  const roiH = Math.max(1, maxY - minY);

  const sampleW = 200;
  const sampleH = 125;
  const tmp = document.createElement('canvas');
  tmp.width = sampleW;
  tmp.height = sampleH;
  const ctx = tmp.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      sharpness: 100,
      glare: { glareRatio: 0, maxCellGlareRatio: 0, isGlary: false },
    };
  }
  ctx.drawImage(frameCanvas, minX, minY, roiW, roiH, 0, 0, sampleW, sampleH);
  return {
    sharpness: estimateSharpness(tmp),
    glare: detectGlare(tmp),
  };
}

/**
 * Captures a short burst of video frames and selects the sharpest, non-glary frame within the card ROI.
 */
export async function captureSharpestBurstFrame(
  video: HTMLVideoElement,
  corners: [Point2D, Point2D, Point2D, Point2D],
  burstCount = 4,
  intervalMs = 80
): Promise<{ frameCanvas: HTMLCanvasElement; sharpness: number; glare: GlareMetrics }> {
  let bestCanvas: HTMLCanvasElement | null = null;
  let bestSharpness = -1;
  let bestGlare: GlareMetrics = { glareRatio: 0, maxCellGlareRatio: 0, isGlary: false };
  let bestScore = -Infinity;

  for (let i = 0; i < burstCount; i++) {
    if (i > 0) {
      await new Promise((r) => window.setTimeout(r, intervalMs));
    }
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (vw === 0 || vh === 0) continue;

    const frame = document.createElement('canvas');
    frame.width = vw;
    frame.height = vh;
    const ctx = frame.getContext('2d');
    if (!ctx) continue;
    ctx.drawImage(video, 0, 0, vw, vh);

    const { sharpness, glare } = evaluateCardRoiQuality(frame, corners);
    // Heavily penalize glary frames so non-glary sharp frames always win
    const combinedScore = sharpness - (glare.isGlary ? 1000 : glare.glareRatio * 200);

    if (combinedScore > bestScore) {
      bestScore = combinedScore;
      bestSharpness = sharpness;
      bestGlare = glare;
      bestCanvas = frame;
    }
  }

  if (!bestCanvas) {
    throw new Error('Không thể lấy frame từ camera');
  }

  return { frameCanvas: bestCanvas, sharpness: bestSharpness, glare: bestGlare };
}
