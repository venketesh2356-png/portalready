import type { CropAreaPixels, FlipState, ResizeFitStrategy } from '../types/portal';

const MAX_CANVAS_AREA = 16_000_000; // Keep safely below mobile Safari ~16.7 MP canvas limit

export async function loadImageElement(source: File | Blob | string): Promise<{
  image: HTMLImageElement;
  objectUrl: string | null;
}> {
  const objectUrl = typeof source === 'string' ? null : URL.createObjectURL(source);
  const src = objectUrl ?? (source as string);

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not decode this image. Please try a JPG, PNG, or WebP file.'));
      img.src = src;
    });
    return { image, objectUrl };
  } catch (err) {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

/** Frees a canvas's pixels right away instead of waiting for garbage collection. */
export function releaseCanvas(canvas: { width: number; height: number }): void {
  canvas.width = 0;
  canvas.height = 0;
}

/** Scale (at most 1) that keeps an image within the canvas size phones can handle. */
export function safeCanvasScale(width: number, height: number, maxArea = MAX_CANVAS_AREA): number {
  return Math.min(1, Math.sqrt(maxArea / Math.max(1, width * height)));
}

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

/**
 * Generates a flipped Object URL so react-easy-crop always operates on exact
 * un-mirrored coordinates with zero CSS transform drift.
 */
export async function createFlippedImageBlob(
  image: HTMLImageElement,
  flip: FlipState,
): Promise<Blob> {
  let targetW = image.naturalWidth;
  let targetH = image.naturalHeight;
  if (targetW * targetH > MAX_CANVAS_AREA) {
    const scale = Math.sqrt(MAX_CANVAS_AREA / (targetW * targetH));
    targetW = Math.max(1, Math.round(targetW * scale));
    targetH = Math.max(1, Math.round(targetH * scale));
  }

  const canvas = createCanvas(targetW, targetH);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');

  ctx.save();
  ctx.translate(flip.horizontal ? targetW : 0, flip.vertical ? targetH : 0);
  ctx.scale(flip.horizontal ? -1 : 1, flip.vertical ? -1 : 1);
  ctx.drawImage(image, 0, 0, targetW, targetH);
  ctx.restore();

  return await canvasToBlob(canvas, 'image/png');
}

/**
 * Progressive 0.5x downscaling prevents jagged aliasing on signatures and
 * fine portrait details when resizing large phone photos down to small portal boxes.
 */
export function scaleCanvasHighQuality(
  source: HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
  backgroundFill: string | null = null,
): HTMLCanvasElement {
  const destW = Math.max(1, Math.round(targetWidth));
  const destH = Math.max(1, Math.round(targetHeight));

  let current = source;
  let curW = source.width;
  let curH = source.height;

  while (curW * 0.5 > destW * 1.1 && curH * 0.5 > destH * 1.1) {
    const nextW = Math.max(destW, Math.round(curW * 0.5));
    const nextH = Math.max(destH, Math.round(curH * 0.5));
    const step = createCanvas(nextW, nextH);
    const stepCtx = step.getContext('2d');
    if (!stepCtx) break;
    if (backgroundFill) {
      stepCtx.fillStyle = backgroundFill;
      stepCtx.fillRect(0, 0, nextW, nextH);
    }
    stepCtx.imageSmoothingEnabled = true;
    stepCtx.imageSmoothingQuality = 'high';
    stepCtx.drawImage(current, 0, 0, curW, curH, 0, 0, nextW, nextH);
    if (current !== source) releaseCanvas(current);
    current = step;
    curW = nextW;
    curH = nextH;
  }

  const output = createCanvas(destW, destH);
  const outCtx = output.getContext('2d');
  if (!outCtx) throw new Error('Canvas 2D context is unavailable.');

  if (backgroundFill) {
    outCtx.fillStyle = backgroundFill;
    outCtx.fillRect(0, 0, destW, destH);
  }
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(current, 0, 0, curW, curH, 0, 0, destW, destH);
  if (current !== source) releaseCanvas(current);
  return output;
}

export interface CropRenderOptions {
  targetWidth: number;
  targetHeight: number;
  rotationDeg: number;
  flattenWhite: boolean;
  signatureCleanup?: boolean;
  signatureStrength?: number; // 0..100, default 65
}

/**
 * Maps a crop box onto its own canvas without ever changing its aspect ratio.
 * The cropper lets the box extend past the photo (zoomed out or dragged beyond an
 * edge), so the photo is positioned inside the box and any uncovered area stays
 * background. Clamping the box to the photo instead would stretch faces.
 */
export function computeCropPlacement(
  crop: CropAreaPixels,
  sourceWidth: number,
  sourceHeight: number,
  sourceScale = 1,
  maxArea = MAX_CANVAS_AREA,
): {
  canvasWidth: number;
  canvasHeight: number;
  drawX: number;
  drawY: number;
  drawWidth: number;
  drawHeight: number;
} {
  const boxW = Math.max(1, crop.width * sourceScale);
  const boxH = Math.max(1, crop.height * sourceScale);
  // A zoomed-out box can be several times larger than the photo itself
  const fit = Math.min(1, Math.sqrt(maxArea / (boxW * boxH)));
  return {
    canvasWidth: Math.max(1, Math.round(boxW * fit)),
    canvasHeight: Math.max(1, Math.round(boxH * fit)),
    drawX: -crop.x * sourceScale * fit,
    drawY: -crop.y * sourceScale * fit,
    drawWidth: sourceWidth * fit,
    drawHeight: sourceHeight * fit,
  };
}

/**
 * Extracts the exact cropped region at `rotationDeg` (matching react-easy-crop's
 * coordinate system) and resizes cleanly to `targetWidth x targetHeight`.
 */
export function renderCroppedCanvas(
  image: HTMLImageElement,
  cropArea: CropAreaPixels | null,
  options: CropRenderOptions,
): HTMLCanvasElement {
  const { targetWidth, targetHeight, rotationDeg, flattenWhite } = options;
  const bg = flattenWhite ? '#ffffff' : null;
  const rad = (rotationDeg * Math.PI) / 180;
  const sin = Math.abs(Math.sin(rad));
  const cos = Math.abs(Math.cos(rad));

  const srcW = image.naturalWidth || image.width;
  const srcH = image.naturalHeight || image.height;
  const rotatedW = Math.max(1, Math.round(srcW * cos + srcH * sin));
  const rotatedH = Math.max(1, Math.round(srcW * sin + srcH * cos));

  // Clamp intermediate rotated canvas if a giant panorama exceeds mobile Safari limits
  let rotScale = 1;
  if (rotatedW * rotatedH > MAX_CANVAS_AREA) {
    rotScale = Math.sqrt(MAX_CANVAS_AREA / (rotatedW * rotatedH));
  }

  const canvasW = Math.max(1, Math.round(rotatedW * rotScale));
  const canvasH = Math.max(1, Math.round(rotatedH * rotScale));

  const rotCanvas = createCanvas(canvasW, canvasH);
  const rotCtx = rotCanvas.getContext('2d');
  if (!rotCtx) throw new Error('Canvas 2D context is unavailable.');

  if (bg) {
    rotCtx.fillStyle = bg;
    rotCtx.fillRect(0, 0, canvasW, canvasH);
  }
  rotCtx.save();
  rotCtx.translate(canvasW / 2, canvasH / 2);
  rotCtx.rotate(rad);
  rotCtx.drawImage(
    image,
    (-srcW * rotScale) / 2,
    (-srcH * rotScale) / 2,
    srcW * rotScale,
    srcH * rotScale,
  );
  rotCtx.restore();

  // Extract crop box (defaults to centered full frame if not yet reported)
  const crop = cropArea ?? { x: 0, y: 0, width: rotatedW, height: rotatedH };
  const place = computeCropPlacement(crop, canvasW, canvasH, rotScale);

  const cropCanvas = createCanvas(place.canvasWidth, place.canvasHeight);
  const cropCtx = cropCanvas.getContext('2d');
  if (!cropCtx) throw new Error('Canvas 2D context is unavailable.');
  if (bg) {
    cropCtx.fillStyle = bg;
    cropCtx.fillRect(0, 0, cropCanvas.width, cropCanvas.height);
  }
  cropCtx.imageSmoothingEnabled = true;
  cropCtx.imageSmoothingQuality = 'high';
  cropCtx.drawImage(rotCanvas, place.drawX, place.drawY, place.drawWidth, place.drawHeight);
  releaseCanvas(rotCanvas);

  if (options.signatureCleanup) {
    applySignatureCleanup(cropCanvas, options.signatureStrength ?? 65);
  }

  const output = scaleCanvasHighQuality(cropCanvas, targetWidth, targetHeight, bg);
  releaseCanvas(cropCanvas);
  return output;
}

/**
 * Rotates an image cleanly by multiples of 90° and optionally applies grayscale.
 */
export function renderRotatedImageCanvas(
  image: HTMLImageElement,
  rotationDeg: number,
  maxDimension: number,
  grayscale: boolean,
): HTMLCanvasElement {
  const normRot = ((rotationDeg % 360) + 360) % 360;
  const swap = normRot === 90 || normRot === 270;
  const srcW = image.naturalWidth || image.width;
  const srcH = image.naturalHeight || image.height;
  const rawW = swap ? srcH : srcW;
  const rawH = swap ? srcW : srcH;

  let scale = 1;
  const longSide = Math.max(rawW, rawH);
  if (maxDimension > 0 && longSide > maxDimension) {
    scale = maxDimension / longSide;
  }
  if (rawW * scale * (rawH * scale) > MAX_CANVAS_AREA) {
    scale = Math.min(scale, Math.sqrt(MAX_CANVAS_AREA / (rawW * rawH)));
  }

  const outW = Math.max(1, Math.round(rawW * scale));
  const outH = Math.max(1, Math.round(rawH * scale));
  const canvas = createCanvas(outW, outH);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((normRot * Math.PI) / 180);
  ctx.drawImage(image, (-srcW * scale) / 2, (-srcH * scale) / 2, srcW * scale, srcH * scale);
  ctx.restore();

  if (grayscale) {
    applyGrayscale(canvas);
  }
  return canvas;
}

/** Standard Rec.601 luminance grayscale in place. */
export function applyGrayscale(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    d[i] = lum;
    d[i + 1] = lum;
    d[i + 2] = lum;
  }
  ctx.putImageData(imageData, 0, 0);
}

/**
 * Document-focused grayscale enhancement for scanned PDF pages:
 * gently pushes near-white paper grain to pure #FFFFFF and deepens text ink
 * so JPEG encodes far smaller at higher DPI without blurring letter edges.
 */
export function applyDocumentGrayscale(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imageData.data;
  const blackPt = 38;
  const whitePt = 226;
  const span = whitePt - blackPt;

  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    let out: number;
    if (lum >= whitePt) out = 255;
    else if (lum <= blackPt) out = 0;
    else out = Math.round(((lum - blackPt) / span) * 255);
    d[i] = out;
    d[i + 1] = out;
    d[i + 2] = out;
  }
  ctx.putImageData(imageData, 0, 0);
}

/**
 * Separable O(W*H) box blur for local paper-background illumination estimation.
 */
function boxBlurGray(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const r = Math.max(2, Math.min(radius, Math.floor(Math.min(width, height) / 2)));
  const temp = new Float32Array(width * height);
  const dst = new Float32Array(width * height);
  const win = r * 2 + 1;

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    let sum = 0;
    for (let k = -r; k <= r; k++) {
      const x = k < 0 ? 0 : k >= width ? width - 1 : k;
      sum += src[rowOff + x];
    }
    for (let x = 0; x < width; x++) {
      temp[rowOff + x] = sum / win;
      const removeX = x - r < 0 ? 0 : x - r;
      const addX = x + r + 1 >= width ? width - 1 : x + r + 1;
      sum += src[rowOff + addX] - src[rowOff + removeX];
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) {
      const y = k < 0 ? 0 : k >= height ? height - 1 : k;
      sum += temp[y * width + x];
    }
    for (let y = 0; y < height; y++) {
      dst[y * width + x] = sum / win;
      const removeY = y - r < 0 ? 0 : y - r;
      const addY = y + r + 1 >= height ? height - 1 : y + r + 1;
      sum += temp[addY * width + x] - temp[removeY * width + x];
    }
  }

  return dst;
}

/**
 * Cleans phone photos of handwritten signatures on paper:
 * 1) Converts to luminance grayscale
 * 2) Normalizes uneven lighting/shadows using local illumination division
 * 3) Pushes off-white paper cleanly to pure #FFFFFF while keeping smooth dark ink
 */
export function applySignatureCleanup(canvas: HTMLCanvasElement, strength = 65): void {
  const width = canvas.width;
  const height = canvas.height;
  if (width < 4 || height < 4) return;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  const imageData = ctx.getImageData(0, 0, width, height);
  const d = imageData.data;
  const count = width * height;
  const gray = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const p = i * 4;
    // Composite transparent pixels over white
    const a = d[p + 3] / 255;
    const r = d[p] * a + 255 * (1 - a);
    const g = d[p + 1] * a + 255 * (1 - a);
    const b = d[p + 2] * a + 255 * (1 - a);
    gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }

  const radius = Math.max(8, Math.min(48, Math.round(Math.min(width, height) * 0.14)));
  const bgEst = boxBlurGray(gray, width, height, radius);

  // Map strength (0..100) into crisp white-point and dark ink thresholds
  const t = Math.max(0, Math.min(1, strength / 100));
  const whitePoint = 246 - t * 38; // ~221 at strength=65
  const blackPoint = 55 + t * 88; // ~112 at strength=65
  const span = Math.max(16, whitePoint - blackPoint);

  for (let i = 0; i < count; i++) {
    const localPaper = Math.max(30, bgEst[i]);
    // Illumination normalization pulls shadowed paper toward 248
    const normalized = Math.min(255, (gray[i] / localPaper) * 248);
    // Stretch smoothly between ink black point and pure white paper
    let val = ((normalized - blackPoint) / span) * 255;
    if (val >= 255) val = 255;
    else if (val <= 0) val = 0;

    // Slight gamma darkening on mid-dark strokes so thin pen lines stay bold
    const out = val < 255 ? Math.round(Math.pow(val / 255, 1.15) * 255) : 255;

    const p = i * 4;
    d[p] = out;
    d[p + 1] = out;
    d[p + 2] = out;
    d[p + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/jpeg' | 'image/png',
  quality?: number,
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Browser failed to encode the image.'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      mimeType === 'image/jpeg' ? quality : undefined,
    );
  });
}

export interface FitRenderOptions {
  targetWidth: number;
  targetHeight: number;
  strategy: ResizeFitStrategy;
  flattenWhite: boolean;
  signatureCleanup?: boolean;
  signatureStrength?: number;
}

/**
 * Renders an image into exact targetWidth x targetHeight for Batch Resize:
 * - 'center-crop': fills exact aspect ratio cleanly without distortion (photos)
 * - 'fit-pad': preserves 100% of document edges centered with white/transparent padding (certificates)
 */
export function renderFittedCanvas(
  image: HTMLImageElement,
  options: FitRenderOptions,
): HTMLCanvasElement {
  const { targetWidth, targetHeight, strategy, flattenWhite, signatureCleanup, signatureStrength } =
    options;
  const srcW = image.naturalWidth || image.width;
  const srcH = image.naturalHeight || image.height;
  const destW = Math.max(1, Math.round(targetWidth));
  const destH = Math.max(1, Math.round(targetHeight));
  const bg = flattenWhite ? '#ffffff' : null;

  if (strategy === 'center-crop') {
    const srcAspect = srcW / Math.max(1, srcH);
    const destAspect = destW / destH;
    let cropW = srcW;
    let cropH = srcH;
    let cropX = 0;
    let cropY = 0;

    if (srcAspect > destAspect) {
      cropW = Math.max(1, Math.round(srcH * destAspect));
      cropX = Math.round((srcW - cropW) / 2);
    } else if (srcAspect < destAspect) {
      cropH = Math.max(1, Math.round(srcW / destAspect));
      cropY = Math.round((srcH - cropH) / 2);
    }

    // A 48 MP phone photo would exceed the canvas limit and come out blank on iPhones
    const workScale = safeCanvasScale(cropW, cropH);
    const cropped = createCanvas(cropW * workScale, cropH * workScale);
    const cropCtx = cropped.getContext('2d');
    if (!cropCtx) throw new Error('Canvas 2D context is unavailable.');
    if (bg) {
      cropCtx.fillStyle = bg;
      cropCtx.fillRect(0, 0, cropped.width, cropped.height);
    }
    cropCtx.imageSmoothingEnabled = true;
    cropCtx.imageSmoothingQuality = 'high';
    cropCtx.drawImage(
      image, cropX, cropY, cropW, cropH, 0, 0, cropped.width, cropped.height,
    );
    if (signatureCleanup) {
      applySignatureCleanup(cropped, signatureStrength ?? 65);
    }
    const out = scaleCanvasHighQuality(cropped, destW, destH, bg);
    cropped.width = 0;
    cropped.height = 0;
    return out;
  }

  // 'fit-pad': preserve 100% of original edges inside target box with clean padding
  const scale = Math.min(destW / Math.max(1, srcW), destH / Math.max(1, srcH));
  const fitW = Math.max(1, Math.min(destW, Math.round(srcW * scale)));
  const fitH = Math.max(1, Math.min(destH, Math.round(srcH * scale)));

  let workScale = 1;
  if (srcW * srcH > MAX_CANVAS_AREA) {
    workScale = Math.sqrt(MAX_CANVAS_AREA / (srcW * srcH));
  }
  const workW = Math.max(1, Math.round(srcW * workScale));
  const workH = Math.max(1, Math.round(srcH * workScale));

  const srcCanvas = createCanvas(workW, workH);
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) throw new Error('Canvas 2D context is unavailable.');
  if (bg) {
    srcCtx.fillStyle = bg;
    srcCtx.fillRect(0, 0, workW, workH);
  }
  srcCtx.imageSmoothingEnabled = true;
  srcCtx.imageSmoothingQuality = 'high';
  srcCtx.drawImage(image, 0, 0, workW, workH);
  if (signatureCleanup) {
    applySignatureCleanup(srcCanvas, signatureStrength ?? 65);
  }

  const scaledInner = scaleCanvasHighQuality(srcCanvas, fitW, fitH, bg);
  srcCanvas.width = 0;
  srcCanvas.height = 0;

  const out = createCanvas(destW, destH);
  const outCtx = out.getContext('2d');
  if (!outCtx) throw new Error('Canvas 2D context is unavailable.');
  if (bg) {
    outCtx.fillStyle = bg;
    outCtx.fillRect(0, 0, destW, destH);
  }
  outCtx.drawImage(
    scaledInner,
    Math.round((destW - fitW) / 2),
    Math.round((destH - fitH) / 2),
  );
  scaledInner.width = 0;
  scaledInner.height = 0;
  return out;
}

export async function canvasToJpegBytes(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Uint8Array> {
  const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
  return new Uint8Array(await blob.arrayBuffer());
}
