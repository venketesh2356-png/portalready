import type { ImageCompressionResult, ImageOutputFormat } from '../types/portal';
import { canvasToBlob, canvasToJpegBytes } from './imageEngine';
import { padJpegWithComments, setJpegDpi } from './jpegUtils';
import { setPngDpi } from './pngUtils';
import { computeSafeBounds } from './units';

export interface CompressCanvasOptions {
  format: ImageOutputFormat;
  dpi: number;
  minKB: number | null;
  maxKB: number;
  allowPadding: boolean;
  embedDpiHeader?: boolean;
}

const MIN_JPEG_QUALITY = 0.05;
const MAX_JPEG_QUALITY = 0.99;
const BINARY_SEARCH_STEPS = 14;

/** "Save Image" on an iPhone adds about 250 bytes of its own labels to a JPEG */
const PHOTOS_APP_BYTES = 320;

/** The size to aim for, so a photo saved to the iPhone's Photos app still fits the limit */
export function jpegCeiling(maxBytes: number): number {
  return maxBytes >= 10_000 ? maxBytes - PHOTOS_APP_BYTES : maxBytes;
}

/**
 * Compresses a rendered canvas to hit the target KB window.
 * - For JPEG: binary searches quality in [0.05, 0.99] accounting for the exact
 *   final byte length (including JFIF APP0 DPI metadata). When under minKB,
 *   optionally pads safely using standard JPEG COM (0xFFFE) segments.
 * - For PNG: encodes losslessly and reports honestly if over maxKB.
 */
export async function compressCanvasToTarget(
  canvas: HTMLCanvasElement,
  options: CompressCanvasOptions,
): Promise<ImageCompressionResult> {
  const { format, dpi, minKB, maxKB, allowPadding, embedDpiHeader = true } = options;
  const { minBytes, maxBytes, dualSafeApplied } = computeSafeBounds(minKB, maxKB);

  if (format === 'png') {
    const encoded = await canvasToBlob(canvas, 'image/png');
    const blob = embedDpiHeader ? await setPngDpi(encoded, dpi) : encoded;
    const bytes = blob.size;
    return {
      blob,
      bytes,
      widthPx: canvas.width,
      heightPx: canvas.height,
      dpi,
      format: 'png',
      qualityUsed: null,
      status: bytes > maxBytes ? 'png-over-max' : minBytes !== null && bytes < minBytes ? 'under-min' : 'pass',
      paddedBytes: 0,
      minBytesChecked: minBytes,
      maxBytesChecked: maxBytes,
      dualSafeApplied,
    };
  }

  const encodeCandidate = async (q: number): Promise<Uint8Array> => {
    const raw = await canvasToJpegBytes(canvas, q);
    return embedDpiHeader ? setJpegDpi(raw, dpi) : raw;
  };

  const ceiling = jpegCeiling(maxBytes);

  // Fast ceiling check: if q = 0.99 already fits, use maximum sharpness
  const highBytes = await encodeCandidate(MAX_JPEG_QUALITY);
  let bestBytes: Uint8Array;
  let bestQuality: number;
  let overMax = false;

  if (highBytes.length <= ceiling) {
    bestBytes = highBytes;
    bestQuality = MAX_JPEG_QUALITY;
  } else {
    // Fast floor check: if even q = 0.05 exceeds maxBytes, report honestly
    const lowBytes = await encodeCandidate(MIN_JPEG_QUALITY);
    if (lowBytes.length > maxBytes) {
      bestBytes = lowBytes;
      bestQuality = MIN_JPEG_QUALITY;
      overMax = true;
    } else {
      let lo = MIN_JPEG_QUALITY;
      let hi = MAX_JPEG_QUALITY;
      bestBytes = lowBytes;
      bestQuality = MIN_JPEG_QUALITY;

      for (let i = 0; i < BINARY_SEARCH_STEPS; i++) {
        const mid = (lo + hi) / 2;
        const candidate = await encodeCandidate(mid);
        if (candidate.length <= ceiling) {
          bestBytes = candidate;
          bestQuality = mid;
          lo = mid;
        } else {
          hi = mid;
        }
        // Early stop when we are already within 0.8% of the ceiling
        if (ceiling - bestBytes.length <= Math.max(256, ceiling * 0.008)) {
          break;
        }
      }
    }
  }

  let paddedBytes = 0;
  let finalBytes = bestBytes;
  let status: ImageCompressionResult['status'] = overMax ? 'over-max' : 'pass';

  if (!overMax && minBytes !== null && finalBytes.length < minBytes) {
    if (allowPadding) {
      // Aim just above minBytes (with tiny margin) while strictly <= maxBytes
      const targetPad = Math.min(maxBytes, minBytes + 128);
      const padded = padJpegWithComments(finalBytes, targetPad, maxBytes);
      finalBytes = padded.bytes;
      paddedBytes = padded.paddedBytes;
      status = finalBytes.length >= minBytes && finalBytes.length <= maxBytes ? 'pass' : 'under-min';
    } else {
      status = 'under-min';
    }
  }

  const blob = new Blob([finalBytes.buffer.slice(finalBytes.byteOffset, finalBytes.byteOffset + finalBytes.byteLength) as ArrayBuffer], {
    type: 'image/jpeg',
  });

  return {
    blob,
    bytes: finalBytes.length,
    widthPx: canvas.width,
    heightPx: canvas.height,
    dpi,
    format: 'jpeg',
    qualityUsed: Math.round(bestQuality * 100) / 100,
    status,
    paddedBytes,
    minBytesChecked: minBytes,
    maxBytesChecked: maxBytes,
    dualSafeApplied,
  };
}
