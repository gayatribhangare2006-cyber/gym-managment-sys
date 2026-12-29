import type { MemberRecord } from '../types/gym';

export interface FaceSignatureResult {
  signature: number[];
  thumbnailDataUrl: string;
}

export interface FaceMatchResult {
  member: MemberRecord;
  similarity: number; // 0..1
  matchPercent: number; // 0..100
}

/**
 * Computes a lightweight 8x8 mean-centered, L2-normalized grayscale signature
 * from a video frame, image, or canvas element, plus a compact 96x96 thumbnail.
 * Works fully offline in browser with zero external model downloads.
 */
export function computeSignatureFromElement(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
): FaceSignatureResult {
  const srcWidth =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth
        : source.width;
  const srcHeight =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight
        : source.height;

  const side = Math.max(1, Math.min(srcWidth || 320, srcHeight || 320));
  const sx = Math.max(0, ((srcWidth || side) - side) / 2);
  const sy = Math.max(0, ((srcHeight || side) - side) / 2);

  // Thumbnail (96x96)
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = 96;
  thumbCanvas.height = 96;
  const thumbCtx = thumbCanvas.getContext('2d');
  if (thumbCtx) {
    thumbCtx.drawImage(source, sx, sy, side, side, 0, 0, 96, 96);
  }
  const thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.72);

  // 8x8 signature vector
  const sigCanvas = document.createElement('canvas');
  sigCanvas.width = 8;
  sigCanvas.height = 8;
  const sigCtx = sigCanvas.getContext('2d');
  const raw: number[] = [];

  if (sigCtx) {
    sigCtx.drawImage(source, sx, sy, side, side, 0, 0, 8, 8);
    const { data } = sigCtx.getImageData(0, 0, 8, 8);
    for (let i = 0; i < data.length; i += 4) {
      // Standard luminance conversion
      const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      raw.push(luma);
    }
  } else {
    for (let i = 0; i < 64; i++) raw.push(0);
  }

  const mean = raw.reduce((sum, v) => sum + v, 0) / raw.length;
  const centered = raw.map((v) => v - mean);
  const norm = Math.sqrt(centered.reduce((sum, v) => sum + v * v, 0)) || 1;
  const signature = centered.map((v) => Number((v / norm).toFixed(4)));

  return { signature, thumbnailDataUrl };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (!denom) return 0;
  return dot / denom;
}

export function findBestFaceMatch(
  probeSignature: number[],
  members: MemberRecord[],
  minSimilarity = 0.55,
): FaceMatchResult | null {
  let best: FaceMatchResult | null = null;
  for (const member of members) {
    if (member.accountStatus !== 'active') continue;
    if (!member.faceTemplateSignature || member.faceTemplateSignature.length === 0) continue;
    const sim = cosineSimilarity(probeSignature, member.faceTemplateSignature);
    if (sim >= minSimilarity && (!best || sim > best.similarity)) {
      const matchPercent = Math.min(99, Math.max(0, Math.round(((sim + 1) / 2) * 100)));
      best = { member, similarity: sim, matchPercent };
    }
  }
  return best;
}

/**
 * Generates a deterministic thumbnail & signature for demo simulation when
 * a device has no webcam available.
 */
export function buildSimulatedThumbnail(initials: string): FaceSignatureResult {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#12131a';
    ctx.fillRect(0, 0, 96, 96);
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(48, 42, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#002e1d';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, 48, 43);
    ctx.fillStyle = '#4edea3';
    ctx.beginPath();
    ctx.arc(48, 92, 28, Math.PI, 0);
    ctx.fill();
  }
  return computeSignatureFromElement(canvas);
}
