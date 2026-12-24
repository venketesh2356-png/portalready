import { PDFDocument } from 'pdf-lib';
import { BRAND } from '../config/brand';
import type { PdfCompressionResult, PdfPageFit, PdfProgress } from '../types/portal';
import { canvasToBlob, releaseCanvas } from './imageEngine';
import { fitPagesToBudget, type EncodedPage } from './pageBudget';
import { computeSafeBounds } from './units';

export const A4_WIDTH_PT = 595.28;
export const A4_HEIGHT_PT = 841.89;
export const DEFAULT_A4_MARGIN_PT = 16;

export interface PdfJpegPageInput {
  jpegBytes: Uint8Array;
  /** Physical width/height of the underlying content (for aspect ratio) */
  width: number;
  height: number;
  /** Exact target page dimensions in PDF points (used in PDF Compressor mode) */
  pageWidthPt?: number;
  pageHeightPt?: number;
}

export interface BuildPdfOptions {
  pageFit?: PdfPageFit;
  marginPt?: number;
  title?: string;
}

/**
 * Computes exact PDF page size and centered draw rectangle for a given image.
 */
export function computePageLayout(
  imgWidth: number,
  imgHeight: number,
  options: {
    pageWidthPt?: number;
    pageHeightPt?: number;
    pageFit?: PdfPageFit;
    marginPt?: number;
  },
): {
  pageWidthPt: number;
  pageHeightPt: number;
  drawX: number;
  drawY: number;
  drawWidth: number;
  drawHeight: number;
} {
  const safeW = Math.max(1, imgWidth);
  const safeH = Math.max(1, imgHeight);

  // Mode 2 (PDF Compressor): preserve exact source PDF page box
  if (options.pageWidthPt && options.pageHeightPt) {
    return {
      pageWidthPt: options.pageWidthPt,
      pageHeightPt: options.pageHeightPt,
      drawX: 0,
      drawY: 0,
      drawWidth: options.pageWidthPt,
      drawHeight: options.pageHeightPt,
    };
  }

  const fit = options.pageFit ?? 'fit-image';
  if (fit === 'fit-image') {
    // Normalize large photos so the longest side opens comfortably (~A4 height)
    const maxEdgePt = A4_HEIGHT_PT;
    const rawW = (safeW / 150) * 72;
    const rawH = (safeH / 150) * 72;
    const scale = Math.max(rawW, rawH) > maxEdgePt ? maxEdgePt / Math.max(rawW, rawH) : 1;
    const pageW = Math.max(72, Math.round(rawW * scale * 100) / 100);
    const pageH = Math.max(72, Math.round(rawH * scale * 100) / 100);
    return {
      pageWidthPt: pageW,
      pageHeightPt: pageH,
      drawX: 0,
      drawY: 0,
      drawWidth: pageW,
      drawHeight: pageH,
    };
  }

  const isLandscape = fit === 'a4-auto' && safeW > safeH * 1.05;
  const pageW = isLandscape ? A4_HEIGHT_PT : A4_WIDTH_PT;
  const pageH = isLandscape ? A4_WIDTH_PT : A4_HEIGHT_PT;
  const margin = Math.max(0, Math.min(48, options.marginPt ?? DEFAULT_A4_MARGIN_PT));
  const availW = pageW - margin * 2;
  const availH = pageH - margin * 2;
  const scale = Math.min(availW / safeW, availH / safeH);
  const drawW = safeW * scale;
  const drawH = safeH * scale;

  return {
    pageWidthPt: pageW,
    pageHeightPt: pageH,
    drawX: (pageW - drawW) / 2,
    drawY: (pageH - drawH) / 2,
    drawWidth: drawW,
    drawHeight: drawH,
  };
}

/**
 * Assembles JPEG byte arrays into a compact pdf-lib PDF using object streams.
 */
export async function buildPdfFromJpegs(
  pages: PdfJpegPageInput[],
  options: BuildPdfOptions = {},
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setCreator(BRAND.name);
  pdfDoc.setProducer(BRAND.name);
  if (options.title) {
    pdfDoc.setTitle(options.title);
  }

  for (const pageInput of pages) {
    const embedded = await pdfDoc.embedJpg(pageInput.jpegBytes);
    const layout = computePageLayout(pageInput.width, pageInput.height, {
      pageWidthPt: pageInput.pageWidthPt,
      pageHeightPt: pageInput.pageHeightPt,
      pageFit: options.pageFit,
      marginPt: options.marginPt,
    });
    const page = pdfDoc.addPage([layout.pageWidthPt, layout.pageHeightPt]);
    page.drawImage(embedded, {
      x: layout.drawX,
      y: layout.drawY,
      width: layout.drawWidth,
      height: layout.drawHeight,
    });
  }

  return await pdfDoc.save({ useObjectStreams: true });
}

export interface PdfPageSource {
  /** Optional exact physical PDF page dimensions (Mode 2) */
  pageWidthPt?: number;
  pageHeightPt?: number;
  /** Render this page at the requested DPI (Mode 2 renders via pdfjs; Mode 3 from image) */
  renderAtDpi: (dpi: number, signal?: AbortSignal) => Promise<{ canvas: HTMLCanvasElement; effectiveDpi: number }>;
}

export interface CompressPdfOptions {
  targetKB: number;
  pageFit?: PdfPageFit;
  marginPt?: number;
  title?: string;
  originalBytes?: number;
  onProgress?: (progress: PdfProgress) => void;
  signal?: AbortSignal;
}

const DPI_LADDER = [180, 150, 120, 96, 72, 60, 48] as const;
const MIN_Q = 0.05;
const MAX_Q = 0.90;
/** First pass tries these; later passes narrow down between two neighbours */
const COARSE_QUALITIES = [MIN_Q, 0.18, 0.32, 0.48, 0.64, 0.78, MAX_Q] as const;

/**
 * Extracts a 1:1 text readability crop from the top-center content area of page 1.
 * Decodes the JPEG that was really embedded, so compression damage is visible.
 */
async function makeReadabilityCropDataUrl(jpegBytes: Uint8Array): Promise<string | null> {
  let source: ImageBitmap | null = null;
  try {
    source = await createImageBitmap(new Blob([jpegBytes as BlobPart], { type: 'image/jpeg' }));
    const srcW = source.width;
    const srcH = source.height;
    if (srcW < 80 || srcH < 80) return null;
    const cropW = Math.min(srcW, 440);
    const cropH = Math.min(srcH, 180);
    const sx = Math.max(0, Math.round((srcW - cropW) / 2));
    const sy = Math.max(0, Math.round(srcH * 0.22));
    const actualH = Math.min(cropH, srcH - sy);
    const crop = document.createElement('canvas');
    crop.width = cropW;
    crop.height = actualH;
    const ctx = crop.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(source, sx, sy, cropW, actualH, 0, 0, cropW, actualH);
    // PNG so the preview adds no blur of its own
    const url = crop.toDataURL('image/png');
    crop.width = 0;
    crop.height = 0;
    return url;
  } catch {
    return null;
  } finally {
    source?.close();
  }
}

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Cancelled', 'AbortError');
  }
}

function bytesToBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: 'application/pdf',
  });
}

function jpegBytesToDataUrl(jpegBytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < jpegBytes.length; i += chunkSize) {
    binary += String.fromCharCode(...jpegBytes.subarray(i, i + chunkSize));
  }
  return `data:image/jpeg;base64,${btoa(binary)}`;
}

/**
 * Shared adaptive DPI + JPEG quality binary search PDF compression engine.
 * Guarantees final assembled pdf-lib bytes are strictly <= targetMaxBytes
 * whenever achievable within the DPI ladder down to 48 DPI / q = 0.05.
 */
export async function compressPagesToTargetPdf(
  sources: PdfPageSource[],
  options: CompressPdfOptions,
): Promise<PdfCompressionResult> {
  const { targetKB, pageFit, marginPt, title, originalBytes, onProgress, signal } = options;
  const totalPages = sources.length;
  if (totalPages === 0) {
    throw new Error('Add at least one page to create a PDF.');
  }

  // Use dual-safe decimal ceiling so output satisfies both 1000-byte and 1024-byte portal checks
  const { maxBytes: targetMaxBytes } = computeSafeBounds(null, targetKB);
  // Conservative PDF structural overhead estimate for fast feasibility gating
  const estimatedOverhead = 1400 + totalPages * 720;

  /** Pages are rendered, encoded and released one at a time, so memory stays flat. */
  const fitAtDpi = async (dpi: number, qualities: readonly number[], maxBytes: number) => {
    let effectiveDpi = Infinity;
    const fit = await fitPagesToBudget<HTMLCanvasElement>({
      pageCount: totalPages,
      maxBytes,
      qualities,
      renderPage: async (i) => {
        checkAborted(signal);
        onProgress?.({
          stage: 'rendering',
          currentPage: i + 1,
          totalPages,
          dpi,
          message: `Compressing page ${i + 1} of ${totalPages} (${dpi} DPI)...`,
        });
        const page = await sources[i].renderAtDpi(dpi, signal);
        effectiveDpi = Math.min(effectiveDpi, page.effectiveDpi);
        return page.canvas;
      },
      encode: (canvas, quality) => {
        checkAborted(signal);
        return canvasToBlob(canvas, 'image/jpeg', quality);
      },
      release: releaseCanvas,
    });
    return fit && { ...fit, effectiveDpi };
  };

  const assemble = async (pages: EncodedPage[]) => {
    const inputs: PdfJpegPageInput[] = [];
    for (let i = 0; i < pages.length; i++) {
      inputs.push({
        jpegBytes: new Uint8Array(await pages[i].blob.arrayBuffer()),
        width: pages[i].width,
        height: pages[i].height,
        pageWidthPt: sources[i].pageWidthPt,
        pageHeightPt: sources[i].pageHeightPt,
      });
    }
    return {
      pdfBytes: await buildPdfFromJpegs(inputs, { pageFit, marginPt, title }),
      firstPageJpeg: inputs[0].jpegBytes,
    };
  };

  for (const dpi of DPI_LADDER) {
    let pageBudget = targetMaxBytes - estimatedOverhead;
    let fit = await fitAtDpi(dpi, COARSE_QUALITIES, pageBudget);
    if (!fit) continue;

    // Use up leftover room by trying qualities between the best fit and the next step
    for (let round = 0; round < (totalPages <= 8 ? 2 : 1); round++) {
      const upper: number | null = fit.nextQuality;
      if (upper === null || fit.totalBytes >= pageBudget * 0.97) break;
      const lower: number = fit.quality;
      const between: number[] = [1, 2, 3].map((n) => lower + ((upper - lower) * n) / 4);
      const finer = await fitAtDpi(dpi, between, pageBudget);
      if (!finer) {
        fit = { ...fit, nextQuality: between[0] };
        continue;
      }
      fit = { ...finer, nextQuality: finer.nextQuality ?? upper };
    }

    onProgress?.({
      stage: 'assembling',
      currentPage: totalPages,
      totalPages,
      dpi: fit.effectiveDpi,
      message: `Building final PDF (${fit.effectiveDpi} DPI)...`,
    });
    let { pdfBytes: assembled, firstPageJpeg } = await assemble(fit.pages);

    // Exact byte verification in case the PDF wrapper was larger than estimated
    for (let attempt = 0; assembled.length > targetMaxBytes && attempt < 3; attempt++) {
      pageBudget -= assembled.length - targetMaxBytes + 256;
      const smaller = await fitAtDpi(
        dpi,
        COARSE_QUALITIES.filter((q) => q <= (fit?.quality ?? MAX_Q)),
        pageBudget,
      );
      if (!smaller) break;
      fit = smaller;
      ({ pdfBytes: assembled, firstPageJpeg } = await assemble(fit.pages));
    }
    const actualDpi = fit.effectiveDpi;
    const verifyQ = fit.quality;

    if (assembled.length <= targetMaxBytes) {
      const warnings: string[] = [];
      const lowReadabilityWarning = actualDpi < 100 || verifyQ < 0.28;
      if (actualDpi < 72) {
        warnings.push(
          `Resolution dropped to ${actualDpi} DPI across ${totalPages} pages (~${(targetKB / totalPages).toFixed(1)} KB/page) — small text will look blurry. Raise the target size or, for a PDF with digital text, try Fast Smart Mode.`,
        );
      } else if (actualDpi < 100) {
        warnings.push(
          `Compressed at ${actualDpi} DPI (~${(targetKB / totalPages).toFixed(1)} KB/page). Check the "100% Zoom" preview below. If small text looks blurry, turn on Black and white or raise the target KB.`,
        );
      } else if (verifyQ < 0.28) {
        warnings.push(
          'The picture quality had to be lowered a lot to fit this limit. Check the "100% Zoom" preview below to see if the text is clear enough.',
        );
      }

      return {
        blob: bytesToBlob(assembled),
        bytes: assembled.length,
        pageCount: totalPages,
        finalDpi: actualDpi,
        finalQuality: Math.round(verifyQ * 100) / 100,
        previewDataUrl: jpegBytesToDataUrl(firstPageJpeg),
        previewCropDataUrl: await makeReadabilityCropDataUrl(firstPageJpeg),
        reachedTarget: true,
        lowReadabilityWarning,
        targetKB,
        targetMaxBytes,
        warnings,
        originalBytes,
        preservedVectorText: false,
      };
    }
  }

  // Even the lowest resolution and quality is too big: return the smallest file possible
  const smallestDpi = DPI_LADDER[DPI_LADDER.length - 1];
  const smallest = await fitAtDpi(smallestDpi, [MIN_Q], Infinity);
  if (!smallest) {
    throw new Error('Could not compress this PDF.');
  }
  const fallback = await assemble(smallest.pages);

  return {
    blob: bytesToBlob(fallback.pdfBytes),
    bytes: fallback.pdfBytes.length,
    pageCount: totalPages,
    finalDpi: smallest.effectiveDpi,
    finalQuality: MIN_Q,
    previewDataUrl: jpegBytesToDataUrl(fallback.firstPageJpeg),
    previewCropDataUrl: await makeReadabilityCropDataUrl(fallback.firstPageJpeg),
    reachedTarget: false,
    lowReadabilityWarning: true,
    targetKB,
    targetMaxBytes,
    warnings: [
      `Even at ${smallest.effectiveDpi} DPI and the lowest quality, this ${totalPages}-page PDF is still over ${targetKB} KB. Turn on Black and white, remove pages you do not need, or raise the KB limit.`,
    ],
    originalBytes,
  };
}
