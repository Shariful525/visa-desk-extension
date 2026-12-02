export const MIN_PORTAL_PHOTO_BYTES = 10_500;
export const MAX_PORTAL_PHOTO_BYTES = 260_000;
export const MIN_SQUARE_PHOTO_SIDE = 450;
export const MAX_SQUARE_PHOTO_SIDE = 600;
export const DEFAULT_SQUARE_PHOTO_SIDE = 500;

export function estimateDataUrlByteSize(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.floor((b64.length * 3) / 4);
}

export function decodeBase64DataUrl(
  dataUrl: string
): { bytes: Uint8Array; mime: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/s);
  if (!match) return null;
  const mime = match[1].trim().toLowerCase();
  const cleanB64 = match[2].replace(/\s+/g, '');
  const binStr = atob(cleanB64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i += 1) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return { bytes, mime };
}

export function buildPhotoFilename(
  applicantName?: string,
  suffix = '2x2_photo'
): string {
  const slug = (applicantName ?? 'applicant')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `${slug || 'applicant'}_${suffix}.jpg`;
}

/**
 * Triggers a 1-click browser download for the saved applicant JPEG photo.
 * Uses a Blob URL when valid base64 is present, with direct DataURL fallback.
 */
export function downloadProfilePhoto(
  photoDataUrl: string,
  applicantName?: string
): string {
  const fileName = buildPhotoFilename(applicantName, '2x2_photo');
  const decoded = decodeBase64DataUrl(photoDataUrl);
  const anchor = document.createElement('a');
  anchor.download = fileName;
  anchor.style.display = 'none';

  let blobUrl: string | null = null;
  if (decoded) {
    const buf = new ArrayBuffer(decoded.bytes.byteLength);
    new Uint8Array(buf).set(decoded.bytes);
    const blob = new Blob([buf], { type: 'image/jpeg' });
    blobUrl = URL.createObjectURL(blob);
    anchor.href = blobUrl;
  } else {
    anchor.href = photoDataUrl;
  }

  (document.body ?? document.documentElement).appendChild(anchor);
  anchor.click();
  anchor.remove();

  if (blobUrl) {
    window.setTimeout(() => URL.revokeObjectURL(blobUrl!), 1500);
  }
  return fileName;
}

/**
 * Normalizes any image DataURL into a strict 2×2 inch (1:1 square)
 * JPEG DataURL (450..600px, ~10.5KB..260KB) on white background without
 * clipping faces/heads.
 */
export async function ensureSquarePortalPhotoDataUrl(
  photoDataUrl: string
): Promise<string> {
  if (
    typeof document === 'undefined' ||
    typeof Image === 'undefined' ||
    typeof HTMLCanvasElement === 'undefined'
  ) {
    return photoDataUrl;
  }

  const probe = document.createElement('canvas');
  if (!probe.getContext?.('2d')) {
    return photoDataUrl;
  }

  return new Promise<string>((resolve) => {
    let settled = false;
    const finish = (val: string) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    const timer = globalThis.setTimeout(() => finish(photoDataUrl), 1500);
    const img = new Image();
    img.onload = () => {
      globalThis.clearTimeout(timer);
      try {
        const w = Math.max(1, img.naturalWidth || img.width);
        const h = Math.max(1, img.naturalHeight || img.height);
        const byteCount = estimateDataUrlByteSize(photoDataUrl);

        if (
          photoDataUrl.startsWith('data:image/jpeg') &&
          w === h &&
          w >= MIN_SQUARE_PHOTO_SIDE &&
          w <= MAX_SQUARE_PHOTO_SIDE &&
          byteCount >= MIN_PORTAL_PHOTO_BYTES &&
          byteCount <= MAX_PORTAL_PHOTO_BYTES
        ) {
          finish(photoDataUrl);
          return;
        }

        const targetSide = Math.min(
          MAX_SQUARE_PHOTO_SIDE,
          Math.max(MIN_SQUARE_PHOTO_SIDE, DEFAULT_SQUARE_PHOTO_SIDE, Math.max(w, h))
        );

        const canvas = document.createElement('canvas');
        canvas.width = targetSide;
        canvas.height = targetSide;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(photoDataUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetSide, targetSide);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        const aspectDiffRatio = Math.abs(w - h) / Math.max(w, h);
        if (aspectDiffRatio <= 0.08) {
          const cropSize = Math.min(w, h);
          const sx = Math.round((w - cropSize) / 2);
          const sy = Math.round((h - cropSize) * 0.2);
          ctx.drawImage(
            img,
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
          const scale = Math.min(targetSide / w, targetSide / h);
          const drawW = Math.round(w * scale);
          const drawH = Math.round(h * scale);
          const dx = Math.round((targetSide - drawW) / 2);
          const dy = Math.round((targetSide - drawH) / 2);
          ctx.drawImage(img, 0, 0, w, h, dx, dy, drawW, drawH);
        }

        let out = canvas.toDataURL('image/jpeg', 0.9);
        let bytes = estimateDataUrlByteSize(out);
        for (const q of [0.82, 0.75, 0.68]) {
          if (bytes <= MAX_PORTAL_PHOTO_BYTES) break;
          out = canvas.toDataURL('image/jpeg', q);
          bytes = estimateDataUrlByteSize(out);
        }
        if (bytes < MIN_PORTAL_PHOTO_BYTES) {
          out = canvas.toDataURL('image/jpeg', 0.96);
        }
        finish(out);
      } catch {
        finish(photoDataUrl);
      }
    };
    img.onerror = () => {
      globalThis.clearTimeout(timer);
      finish(photoDataUrl);
    };
    img.src = photoDataUrl;
  });
}
