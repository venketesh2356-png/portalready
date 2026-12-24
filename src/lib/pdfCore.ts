import { PDFDocument } from 'pdf-lib';
import { BRAND } from '../config/brand';
import type { PdfCompressionResult, PdfPageFit, PdfProgress } from '../types/portal';
import { canvasToJpegBytes, scaleCanvasHighQuality } from './imageEngine';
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
const QUALITY_SEARCH_STEPS = 8;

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

  // Render at highest DPI once and reuse downscaled canvases when page count is manageable
  const canReuseBaseCanvases = totalPages <= 8;
  const baseCache: { items: Array<{ canvas: HTMLCanvasElement; dpi: number }> | null } = {
    items: null,
  };

  let bestFallback: {
    pdfBytes: Uint8Array;
    dpi: number;
    quality: number;
    firstPageJpeg: Uint8Array;
  } | null = null;

  try {
    const getCanvasesForDpi = async (
      dpi: number,
    ): Promise<Array<{ canvas: HTMLCanvasElement; effectiveDpi: number }>> => {
      if (canReuseBaseCanvases && baseCache.items) {
        return baseCache.items.map(({ canvas, dpi: baseDpi }) => {
          if (dpi >= baseDpi) {
            return { canvas, effectiveDpi: baseDpi };
          }
          const factor = dpi / baseDpi;
          const nextW = Math.max(40, Math.round(canvas.width * factor));
          const nextH = Math.max(40, Math.round(canvas.height * factor));
          return {
            canvas: scaleCanvasHighQuality(canvas, nextW, nextH, '#ffffff'),
            effectiveDpi: dpi,
          };
        });
      }

      const rendered: Array<{ canvas: HTMLCanvasElement; effectiveDpi: number }> = [];
      for (let i = 0; i < totalPages; i++) {
        checkAborted(signal);
        onProgress?.({
          stage: 'rendering',
          currentPage: i + 1,
          totalPages,
          dpi,
          message: `Compressing page ${i + 1} of ${totalPages} (${dpi} DPI)...`,
        });
        const item = await sources[i].renderAtDpi(dpi, signal);
        rendered.push(item);
      }

      if (canReuseBaseCanvases && !baseCache.items) {
        baseCache.items = rendered.map((r) => ({ canvas: r.canvas, dpi: r.effectiveDpi }));
      }
      return rendered;
    };

    const encodeAllPages = async (
      canvases: Array<{ canvas: HTMLCanvasElement; effectiveDpi: number }>,
      quality: number,
    ): Promise<{ inputs: PdfJpegPageInput[]; totalJpegBytes: number }> => {
      const inputs: PdfJpegPageInput[] = [];
      let totalJpegBytes = 0;
      for (let i = 0; i < canvases.length; i++) {
        checkAborted(signal);
        const jpegBytes = await canvasToJpegBytes(canvases[i].canvas, quality);
        totalJpegBytes += jpegBytes.length;
        inputs.push({
          jpegBytes,
          width: canvases[i].canvas.width,
          height: canvases[i].canvas.height,
          pageWidthPt: sources[i].pageWidthPt,
          pageHeightPt: sources[i].pageHeightPt,
        });
      }
      return { inputs, totalJpegBytes };
    };

    for (const dpi of DPI_LADDER) {
      checkAborted(signal);
      const canvases = await getCanvasesForDpi(dpi);
      const actualDpi = canvases.length > 0 ? Math.min(...canvases.map((c) => c.effectiveDpi)) : dpi;

      onProgress?.({
        stage: 'optimizing',
        currentPage: totalPages,
        totalPages,
        dpi: actualDpi,
        message: `Optimizing quality at ${actualDpi} DPI...`,
      });

      // Fast feasibility check at minimum quality
      const floorPass = await encodeAllPages(canvases, MIN_Q);
      if (floorPass.totalJpegBytes + estimatedOverhead > targetMaxBytes) {
        // Keep the smallest seen fallback in case even 48 DPI cannot hit the target
        if (dpi === DPI_LADDER[DPI_LADDER.length - 1]) {
          const fallbackBytes = await buildPdfFromJpegs(floorPass.inputs, { pageFit, marginPt, title });
          bestFallback = {
            pdfBytes: fallbackBytes,
            dpi: actualDpi,
            quality: MIN_Q,
            firstPageJpeg: floorPass.inputs[0].jpegBytes,
          };
        }
        continue;
      }

      // Check crisp ceiling first; if it fits, assemble immediately for maximum sharpness
      const ceilPass = await encodeAllPages(canvases, MAX_Q);
      let chosenQuality = MIN_Q;
      let chosenPass = floorPass;

      if (ceilPass.totalJpegBytes + estimatedOverhead <= targetMaxBytes) {
        chosenQuality = MAX_Q;
        chosenPass = ceilPass;
      } else {
        let lo = MIN_Q;
        let hi = MAX_Q;
        for (let step = 0; step < QUALITY_SEARCH_STEPS; step++) {
          checkAborted(signal);
          const mid = (lo + hi) / 2;
          const trial = await encodeAllPages(canvases, mid);
          if (trial.totalJpegBytes + estimatedOverhead <= targetMaxBytes) {
            chosenPass = trial;
            chosenQuality = mid;
            lo = mid;
          } else {
            hi = mid;
          }
          if (targetMaxBytes - (chosenPass.totalJpegBytes + estimatedOverhead) < Math.max(1024, targetMaxBytes * 0.015)) {
            break;
          }
        }
      }

      // Assemble real pdf-lib document and verify exact final byte count
      onProgress?.({
        stage: 'assembling',
        currentPage: totalPages,
        totalPages,
        dpi: actualDpi,
        message: `Building final PDF (${actualDpi} DPI)...`,
      });

      let assembled = await buildPdfFromJpegs(chosenPass.inputs, { pageFit, marginPt, title });
      let verifyQ = chosenQuality;
      let verifyInputs = chosenPass.inputs;

      // Exact byte verification micro-loop in case actual PDF wrapper exceeded estimate
      let attempts = 0;
      while (assembled.length > targetMaxBytes && verifyQ > MIN_Q && attempts < 6) {
        attempts += 1;
        verifyQ = Math.max(MIN_Q, verifyQ - 0.04 * attempts);
        const retry = await encodeAllPages(canvases, verifyQ);
        verifyInputs = retry.inputs;
        assembled = await buildPdfFromJpegs(verifyInputs, { pageFit, marginPt, title });
      }

      if (assembled.length <= targetMaxBytes) {
        const warnings: string[] = [];
        const lowReadabilityWarning = actualDpi < 100 || verifyQ < 0.28;
        if (actualDpi < 72) {
          warnings.push(
            `Resolution dropped to ${actualDpi} DPI across ${totalPages} pages (~${(targetKB / totalPages).toFixed(1)} KB/page) — small text will look blurry. Try "Keep Text Sharp (Smart Mode)" or raise the target size.`,
          );
        } else if (actualDpi < 100) {
          warnings.push(
            `Compressed at ${actualDpi} DPI (~${(targetKB / totalPages).toFixed(1)} KB/page). Inspect the "Text Zoom" preview below — enable Grayscale or raise the target KB if small text looks soft.`,
          );
        } else if (verifyQ < 0.28) {
          warnings.push(
            'Heavy JPEG compression was required to fit under this limit. Inspect the "Text Zoom" preview below to confirm text is crisp enough.',
          );
        }

        return {
          blob: bytesToBlob(assembled),
          bytes: assembled.length,
          pageCount: totalPages,
          finalDpi: actualDpi,
          finalQuality: Math.round(verifyQ * 100) / 100,
          previewDataUrl: jpegBytesToDataUrl(verifyInputs[0].jpegBytes),
          previewCropDataUrl: await makeReadabilityCropDataUrl(verifyInputs[0].jpegBytes),
          reachedTarget: true,
          lowReadabilityWarning,
          targetKB,
          targetMaxBytes,
          warnings,
          originalBytes,
          preservedVectorText: false,
        };
      }

      // If still slightly over even at MIN_Q for this DPI, save fallback and drop to next DPI
      bestFallback = {
        pdfBytes: assembled,
        dpi: actualDpi,
        quality: verifyQ,
        firstPageJpeg: verifyInputs[0].jpegBytes,
      };
    }

    if (!bestFallback) {
      throw new Error('Could not compress this PDF.');
    }

    return {
      blob: bytesToBlob(bestFallback.pdfBytes),
      bytes: bestFallback.pdfBytes.length,
      pageCount: totalPages,
      finalDpi: bestFallback.dpi,
      finalQuality: Math.round(bestFallback.quality * 100) / 100,
      previewDataUrl: jpegBytesToDataUrl(bestFallback.firstPageJpeg),
      previewCropDataUrl: await makeReadabilityCropDataUrl(bestFallback.firstPageJpeg),
      reachedTarget: false,
      lowReadabilityWarning: true,
      targetKB,
      targetMaxBytes,
      warnings: [
        `Even at ${bestFallback.dpi} DPI and lowest quality, this ${totalPages}-page PDF could not fit strictly under ${targetKB} KB. Try enabling Grayscale mode, removing extra pages, or raising the KB limit.`,
      ],
      originalBytes,
    };
  } finally {
    // Release canvas backing buffers promptly for mobile memory hygiene
    if (baseCache.items) {
      for (const item of baseCache.items) {
        item.canvas.width = 0;
        item.canvas.height = 0;
      }
    }
  }
}
