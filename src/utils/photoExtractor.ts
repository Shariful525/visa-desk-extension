import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  DEFAULT_SQUARE_PHOTO_SIDE,
  estimateDataUrlByteSize,
  MAX_PORTAL_PHOTO_BYTES,
  MIN_PORTAL_PHOTO_BYTES,
} from './photoDownload';

export interface PhotoBoundingBox {
  page?: number;
  ymin: number; // 0..1000 normalized
  xmin: number; // 0..1000 normalized
  ymax: number; // 0..1000 normalized
  xmax: number; // 0..1000 normalized
}

interface NormalizedRect {
  xmin: number;
  ymin: number;
  xmax: number;
  ymax: number;
}

const MIN_SQUARE_SIDE = 450;
const MAX_SQUARE_SIDE = 600;

let workerConfigured = false;

export function ensurePdfWorkerConfigured(): void {
  if (workerConfigured) return;
  workerConfigured = true;
  try {
    let resolvedUrl = pdfWorkerUrl;
    if (
      typeof window !== 'undefined' &&
      typeof window.location?.href === 'string' &&
      !pdfWorkerUrl.startsWith('chrome-extension://') &&
      !pdfWorkerUrl.startsWith('http') &&
      !pdfWorkerUrl.startsWith('data:') &&
      !pdfWorkerUrl.startsWith('blob:')
    ) {
      resolvedUrl = new URL(pdfWorkerUrl, window.location.href).href;
    }
    pdfjsLib.GlobalWorkerOptions.workerSrc = resolvedUrl;
  } catch {
    // Fall back gracefully if GlobalWorkerOptions cannot be assigned
  }
}

function clamp1000(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(1000, Math.round(val)));
}

/**
 * Parses Gemini's returned `photoBox` object or [ymin, xmin, ymax, xmax] tuple
 * into normalized 0..1000 coordinates. Returns undefined if empty/invalid.
 */
export function parsePhotoBoundingBox(raw: unknown): PhotoBoundingBox | undefined {
  if (!raw) return undefined;

  if (Array.isArray(raw) && raw.length >= 4) {
    const [ymin, xmin, ymax, xmax] = raw.map(Number);
    return parsePhotoBoundingBox({ page: 1, ymin, xmin, ymax, xmax });
  }

  if (typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;

  const ymin = clamp1000(Number(rec.ymin ?? rec.y1 ?? 0));
  const xmin = clamp1000(Number(rec.xmin ?? rec.x1 ?? 0));
  const ymax = clamp1000(Number(rec.ymax ?? rec.y2 ?? 0));
  const xmax = clamp1000(Number(rec.xmax ?? rec.x2 ?? 0));
  const rawPage = Number(rec.page ?? 1);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.round(rawPage) : 1;

  const w = xmax - xmin;
  const h = ymax - ymin;
  if (w < 35 || h < 35) return undefined;

  const aspect = w / h;
  if (aspect < 0.35 || aspect > 1.85) return undefined;

  return { page, ymin, xmin, ymax, xmax };
}

function boxArea(r: NormalizedRect): number {
  return Math.max(0, r.xmax - r.xmin) * Math.max(0, r.ymax - r.ymin);
}

function computeIoU(a: NormalizedRect, b: NormalizedRect): number {
  const ixMin = Math.max(a.xmin, b.xmin);
  const iyMin = Math.max(a.ymin, b.ymin);
  const ixMax = Math.min(a.xmax, b.xmax);
  const iyMax = Math.min(a.ymax, b.ymax);
  const interW = Math.max(0, ixMax - ixMin);
  const interH = Math.max(0, iyMax - iyMin);
  const interArea = interW * interH;
  if (interArea <= 0) return 0;
  const unionArea = boxArea(a) + boxArea(b) - interArea;
  return unionArea > 0 ? interArea / unionArea : 0;
}

function isCenterInside(inner: NormalizedRect, outer: NormalizedRect): boolean {
  const cx = (inner.xmin + inner.xmax) / 2;
  const cy = (inner.ymin + inner.ymax) / 2;
  return cx >= outer.xmin && cx <= outer.xmax && cy >= outer.ymin && cy <= outer.ymax;
}

/**
 * Extracts normalized 0..1000 bounding boxes from PDF.js RenderTask.imageCoordinates
 * tuples (`[tlX, tlY, blX, blY, trX, trY]` in 0..1 canvas space).
 */
export function extractImageRectsFromPdfCoords(
  coords: ArrayLike<number> | null | undefined,
  canvasWidth: number,
  canvasHeight: number
): NormalizedRect[] {
  if (!coords || coords.length < 6 || canvasWidth <= 0 || canvasHeight <= 0) {
    return [];
  }

  const results: NormalizedRect[] = [];
  const tupleCount = Math.floor(coords.length / 6);

  for (let i = 0; i < tupleCount; i += 1) {
    const base = i * 6;
    const tlX = coords[base];
    const tlY = coords[base + 1];
    const blX = coords[base + 2];
    const blY = coords[base + 3];
    const trX = coords[base + 4];
    const trY = coords[base + 5];

    if (
      ![tlX, tlY, blX, blY, trX, trY].every(
        (n) => typeof n === 'number' && Number.isFinite(n)
      )
    ) {
      continue;
    }

    const brX = trX + (blX - tlX);
    const brY = trY + (blY - tlY);

    const xmin = clamp1000(Math.min(tlX, blX, trX, brX) * 1000);
    const xmax = clamp1000(Math.max(tlX, blX, trX, brX) * 1000);
    const ymin = clamp1000(Math.min(tlY, blY, trY, brY) * 1000);
    const ymax = clamp1000(Math.max(tlY, blY, trY, brY) * 1000);

    const w = xmax - xmin;
    const h = ymax - ymin;
    if (w < 40 || h < 40) continue;

    // Exclude full-page scans (>68% width AND >68% height) and thin/wide barcodes
    if (w > 680 && h > 680) continue;

    const pxW = (w / 1000) * canvasWidth;
    const pxH = (h / 1000) * canvasHeight;
    if (pxW < 55 || pxH < 55) continue;

    const pxAspect = pxW / pxH;
    if (pxAspect < 0.45 || pxAspect > 1.65) continue;

    results.push({ xmin, ymin, xmax, ymax });
  }

  return results;
}

/**
 * Selects the best matching crop box for an applicant portrait on Page 1 of a PDF.
 * Prefers exact embedded image bounds reported by PDF.js when aligned with Gemini's
 * detected `photoBox`, otherwise falls back to Gemini's `photoBox`, or a heuristic
 * portrait image in the upper-right header of a standard Indian Visa Webfile PDF.
 */
export function chooseBestPdfPhotoCropRect(
  pdfImageRects: NormalizedRect[],
  geminiBox?: PhotoBoundingBox,
  pageHeightToWidth = 842 / 595
): NormalizedRect | undefined {
  if (geminiBox) {
    const target: NormalizedRect = {
      xmin: geminiBox.xmin,
      ymin: geminiBox.ymin,
      xmax: geminiBox.xmax,
      ymax: geminiBox.ymax,
    };

    let bestRect: NormalizedRect | undefined;
    let bestScore = 0;

    for (const candidate of pdfImageRects) {
      const iou = computeIoU(candidate, target);
      const centerOverlap =
        isCenterInside(candidate, target) && isCenterInside(target, candidate);
      const score = iou + (centerOverlap ? 0.35 : 0);
      if ((iou >= 0.25 || centerOverlap) && score > bestScore) {
        bestScore = score;
        bestRect = candidate;
      }
    }

    if (bestRect) {
      return bestRect;
    }

    // Use Gemini's direct bounding box if no exact discrete image XObject matched
    // (common for scanned full-page PDFs and some Print-to-PDF outputs)
    const targetW = target.xmax - target.xmin;
    const targetH = target.ymax - target.ymin;
    if (targetW < 700 || targetH < 700) {
      return target;
    }
  }

  // Fallback without Gemini bbox: standard Indian Visa Webfile puts photo in top-right
  const topRightPortrait = pdfImageRects.filter(
    (r) => r.xmin >= 520 && r.ymin <= 420 && r.xmax - r.xmin <= 420
  );
  if (topRightPortrait.length === 1) {
    return topRightPortrait[0];
  }
  if (topRightPortrait.length > 1) {
    return [...topRightPortrait].sort((a, b) => boxArea(b) - boxArea(a))[0];
  }

  // BGD Webfile: square 2x2 photo at the top left, below the (taller than wide) emblem
  const squarePhotos = pdfImageRects.filter((r) => {
    const aspect = (r.xmax - r.xmin) / ((r.ymax - r.ymin) * pageHeightToWidth);
    return r.ymin <= 420 && r.xmax - r.xmin <= 420 && aspect >= 0.85 && aspect <= 1.18;
  });
  if (squarePhotos.length > 0) {
    return squarePhotos.sort((a, b) => boxArea(b) - boxArea(a))[0];
  }

  return undefined;
}

/**
 * Conservatively trims flat near-white padding or thin uniform table border lines
 * at the outer edges of a cropped canvas (max 5% per edge) so no PDF grid borders remain.
 */
function trimCropCanvasBorders(source: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = source.getContext('2d', { willReadFrequently: true });
  if (!ctx || source.width < 40 || source.height < 40) return source;

  const { width, height } = source;
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  const isUniformMarginRow = (y: number): boolean => {
    let whiteCount = 0;
    let firstR = data[y * width * 4];
    let firstG = data[y * width * 4 + 1];
    let firstB = data[y * width * 4 + 2];
    let flatCount = 0;

    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      if (r >= 242 && g >= 242 && b >= 242) whiteCount += 1;
      if (
        Math.abs(r - firstR) <= 14 &&
        Math.abs(g - firstG) <= 14 &&
        Math.abs(b - firstB) <= 14
      ) {
        flatCount += 1;
      }
    }
    return whiteCount / width >= 0.94 || flatCount / width >= 0.96;
  };

  const isUniformMarginCol = (x: number): boolean => {
    let whiteCount = 0;
    let firstR = data[x * 4];
    let firstG = data[x * 4 + 1];
    let firstB = data[x * 4 + 2];
    let flatCount = 0;

    for (let y = 0; y < height; y += 1) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      if (r >= 242 && g >= 242 && b >= 242) whiteCount += 1;
      if (
        Math.abs(r - firstR) <= 14 &&
        Math.abs(g - firstG) <= 14 &&
        Math.abs(b - firstB) <= 14
      ) {
        flatCount += 1;
      }
    }
    return whiteCount / height >= 0.94 || flatCount / height >= 0.96;
  };

  const maxTrimY = Math.min(18, Math.floor(height * 0.05));
  const maxTrimX = Math.min(18, Math.floor(width * 0.05));

  let top = 0;
  while (top < maxTrimY && isUniformMarginRow(top)) top += 1;

  let bottom = height - 1;
  while (height - 1 - bottom < maxTrimY && bottom > top + 20 && isUniformMarginRow(bottom)) {
    bottom -= 1;
  }

  let left = 0;
  while (left < maxTrimX && isUniformMarginCol(left)) left += 1;

  let right = width - 1;
  while (width - 1 - right < maxTrimX && right > left + 20 && isUniformMarginCol(right)) {
    right -= 1;
  }

  if (top === 0 && left === 0 && bottom === height - 1 && right === width - 1) {
    return source;
  }

  const outW = Math.max(1, right - left + 1);
  const outH = Math.max(1, bottom - top + 1);
  const trimmed = document.createElement('canvas');
  trimmed.width = outW;
  trimmed.height = outH;
  const outCtx = trimmed.getContext('2d');
  if (!outCtx) return source;
  outCtx.drawImage(source, left, top, outW, outH, 0, 0, outW, outH);
  return trimmed;
}

/**
 * Formats any cropped portrait canvas into a strict 2×2 inch (1:1 square)
 * Indian-Visa-compatible JPEG DataURL:
 * - Strict 1:1 square dimensions (450×450 .. 600×600, default 500×500)
 * - White background (alpha-safe) preserving portrait aspect without head clipping
 * - Size clamped cleanly inside ~10.5 KB .. ~260 KB
 */
export function formatCanvasToPortalPhotoDataUrl(
  rawCanvas: HTMLCanvasElement
): string | null {
  if (rawCanvas.width < 20 || rawCanvas.height < 20) return null;

  const cleanCanvas = trimCropCanvasBorders(rawCanvas);
  const srcW = cleanCanvas.width;
  const srcH = cleanCanvas.height;

  const targetSide = Math.min(
    MAX_SQUARE_SIDE,
    Math.max(MIN_SQUARE_SIDE, DEFAULT_SQUARE_PHOTO_SIDE, Math.max(srcW, srcH))
  );

  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetSide;
  outCanvas.height = targetSide;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return null;

  outCtx.fillStyle = '#ffffff';
  outCtx.fillRect(0, 0, targetSide, targetSide);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';

  const aspectDiffRatio = Math.abs(srcW - srcH) / Math.max(srcW, srcH);
  if (aspectDiffRatio <= 0.08) {
    // Near-square portrait: slight top-biased cover crop for full edge-to-edge 1:1 framing
    const cropSize = Math.min(srcW, srcH);
    const sx = Math.round((srcW - cropSize) / 2);
    const sy = Math.round((srcH - cropSize) * 0.2);
    outCtx.drawImage(
      cleanCanvas,
      sx,
      sy,
      cropSize,
      cropSize,
      0,
      0,
      targetSide,
      targetSide
    );
  } else {
    // Rectangular headshot: preserve aspect ratio centered on white 2×2 canvas (zero clipping)
    const scale = Math.min(targetSide / srcW, targetSide / srcH);
    const drawW = Math.round(srcW * scale);
    const drawH = Math.round(srcH * scale);
    const dx = Math.round((targetSide - drawW) / 2);
    const dy = Math.round((targetSide - drawH) / 2);
    outCtx.drawImage(cleanCanvas, 0, 0, srcW, srcH, dx, dy, drawW, drawH);
  }

  let dataUrl = outCanvas.toDataURL('image/jpeg', 0.9);
  let bytes = estimateDataUrlByteSize(dataUrl);

  for (const q of [0.82, 0.75, 0.68]) {
    if (bytes <= MAX_PORTAL_PHOTO_BYTES) break;
    dataUrl = outCanvas.toDataURL('image/jpeg', q);
    bytes = estimateDataUrlByteSize(dataUrl);
  }

  if (bytes < MIN_PORTAL_PHOTO_BYTES) {
    dataUrl = outCanvas.toDataURL('image/jpeg', 0.96);
  }

  return dataUrl;
}

function cropCanvasByRect(
  sourceCanvas: HTMLCanvasElement,
  rect: NormalizedRect
): HTMLCanvasElement | null {
  const sx = Math.max(0, Math.floor((rect.xmin / 1000) * sourceCanvas.width));
  const sy = Math.max(0, Math.floor((rect.ymin / 1000) * sourceCanvas.height));
  const ex = Math.min(sourceCanvas.width, Math.ceil((rect.xmax / 1000) * sourceCanvas.width));
  const ey = Math.min(sourceCanvas.height, Math.ceil((rect.ymax / 1000) * sourceCanvas.height));

  const sw = ex - sx;
  const sh = ey - sy;
  if (sw < 24 || sh < 24) return null;

  const crop = document.createElement('canvas');
  crop.width = sw;
  crop.height = sh;
  const ctx = crop.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sw, sh);
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return crop;
}

/**
 * Renders the best embedded portrait crop from an already-loaded
 * PDFDocumentProxy. Shared by the portal 2×2 normalizer and the original
 * (un-normalized) photo extractor.
 */
async function extractPhotoCropCanvasFromLoadedPdf(
  pdf: PDFDocumentProxy,
  photoBox?: PhotoBoundingBox
): Promise<HTMLCanvasElement | undefined> {
  if (typeof document === 'undefined' || pdf.numPages < 1) return undefined;

  const targetPageNum = Math.min(
    Math.max(1, photoBox?.page ?? 1),
    pdf.numPages
  );
  const page = await pdf.getPage(targetPageNum);

  try {
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(
      3.5,
      Math.max(1.8, 1900 / Math.max(baseViewport.width, 400))
    );
    const viewport = page.getViewport({ scale });

    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = Math.max(1, Math.round(viewport.width));
    pageCanvas.height = Math.max(1, Math.round(viewport.height));

    const renderTask = page.render({
      canvas: pageCanvas,
      viewport,
      background: '#ffffff',
      recordImages: true,
    });
    await renderTask.promise;

    const pdfImageRects = extractImageRectsFromPdfCoords(
      renderTask.imageCoordinates as ArrayLike<number> | null,
      pageCanvas.width,
      pageCanvas.height
    );

    const bestRect = chooseBestPdfPhotoCropRect(
      pdfImageRects,
      photoBox,
      pageCanvas.height / pageCanvas.width
    );
    if (!bestRect) return undefined;

    return cropCanvasByRect(pageCanvas, bestRect) ?? undefined;
  } finally {
    page.cleanup();
  }
}

/**
 * Extracts a 2×2 (1:1 square) portrait crop from an already-loaded PDFDocumentProxy.
 */
export async function extractPhotoFromLoadedPdf(
  pdf: PDFDocumentProxy,
  photoBox?: PhotoBoundingBox
): Promise<string | undefined> {
  const cropped = await extractPhotoCropCanvasFromLoadedPdf(pdf, photoBox);
  if (!cropped) return undefined;
  return formatCanvasToPortalPhotoDataUrl(cropped) ?? undefined;
}

/**
 * Extracts the original embedded portrait crop (without forcing a 2×2 square)
 * from an already-loaded PDFDocumentProxy. Used when a BGD Webfile PDF is
 * imported, so the profile keeps the document's own photo and only normalizes
 * it at portal upload time.
 */
export async function extractOriginalPhotoFromLoadedPdf(
  pdf: PDFDocumentProxy,
  photoBox?: PhotoBoundingBox
): Promise<string | undefined> {
  const cropped = await extractPhotoCropCanvasFromLoadedPdf(pdf, photoBox);
  if (!cropped) return undefined;
  return cropped.toDataURL('image/jpeg', 0.92);
}

async function extractPhotoFromPdfFile(
  file: File,
  photoBox?: PhotoBoundingBox
): Promise<string | undefined> {
  if (typeof document === 'undefined') return undefined;

  ensurePdfWorkerConfigured();

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
  });

  try {
    const pdf = await loadingTask.promise;
    try {
      return await extractPhotoFromLoadedPdf(pdf, photoBox);
    } finally {
      await pdf.cleanup();
    }
  } finally {
    await loadingTask.destroy();
  }
}

async function extractPhotoFromImageFile(
  file: File,
  photoBox?: PhotoBoundingBox
): Promise<string | undefined> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return undefined;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image.'));
      el.src = objectUrl;
    });

    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = Math.max(1, img.naturalWidth || img.width);
    fullCanvas.height = Math.max(1, img.naturalHeight || img.height);
    const fullCtx = fullCanvas.getContext('2d');
    if (!fullCtx) return undefined;
    fullCtx.fillStyle = '#ffffff';
    fullCtx.fillRect(0, 0, fullCanvas.width, fullCanvas.height);
    fullCtx.drawImage(img, 0, 0, fullCanvas.width, fullCanvas.height);

    // On a full passport bio-data photo, crop just the applicant headshot if Gemini
    // gave a sub-region portrait box (area between 2% and 55% of total image).
    if (photoBox) {
      const boxAreaRatio =
        ((photoBox.xmax - photoBox.xmin) / 1000) *
        ((photoBox.ymax - photoBox.ymin) / 1000);
      if (boxAreaRatio >= 0.02 && boxAreaRatio <= 0.55) {
        const cropped = cropCanvasByRect(fullCanvas, {
          xmin: photoBox.xmin,
          ymin: photoBox.ymin,
          xmax: photoBox.xmax,
          ymax: photoBox.ymax,
        });
        if (cropped) {
          const formatted = formatCanvasToPortalPhotoDataUrl(cropped);
          if (formatted) return formatted;
        }
      }
    }

    // Fallback: already a close portrait or no sub-box found -> format to strict 2×2 square
    return formatCanvasToPortalPhotoDataUrl(fullCanvas) ?? undefined;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Extracts and formats the applicant's JPEG portrait photo from either an
 * Indian Visa Webfile PDF or a Passport photo/image. Never throws on non-DOM
 * environments or unsupported renders.
 */
export async function extractPhotoFromDocumentFile(
  file: File,
  source: 'pdf' | 'passport',
  photoBox?: PhotoBoundingBox
): Promise<string | undefined> {
  try {
    if (source === 'pdf') {
      return await extractPhotoFromPdfFile(file, photoBox);
    }
    return await extractPhotoFromImageFile(file, photoBox);
  } catch (err) {
    console.warn('[VisaDesk] Photo extraction skipped:', err);
    return undefined;
  }
}
