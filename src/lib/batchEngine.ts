import { BRAND } from '../config/brand';
import { compressCanvasToTarget } from './compressImage';
import { willLookBlurry } from './enlargement';
import { loadImageElement, renderFittedCanvas } from './imageEngine';
import { normalizeImageFile } from '../utils/normalizeImageFile';
import type {
  BatchQueueItem,
  ImageCompressionResult,
  ResizeFitStrategy,
  ResolvedImageSpec,
} from '../types/portal';

export const MAX_BATCH_FILES = 25;

export interface ProcessBatchItemOptions {
  spec: ResolvedImageSpec;
  fitStrategy: ResizeFitStrategy;
  signatureCleanup: boolean;
  autoConvertHeic: boolean;
  allowPadding: boolean;
  embedDpiHeader?: boolean;
  onStage?: (stage: 'converting' | 'processing') => void;
}

export interface ProcessBatchItemOutput {
  result: ImageCompressionResult;
  wasHeicConverted: boolean;
  looksBlurry: boolean;
}

/**
 * Memory-safe single-item processor for Batch Resize.
 * Revokes intermediate Object URLs and zeros temporary canvases in `finally`.
 */
export async function processBatchItem(
  file: File,
  options: ProcessBatchItemOptions,
): Promise<ProcessBatchItemOutput> {
  const {
    spec,
    fitStrategy,
    signatureCleanup,
    autoConvertHeic,
    allowPadding,
    embedDpiHeader = true,
    onStage,
  } = options;

  let tempUrl: string | null = null;
  let canvas: HTMLCanvasElement | null = null;

  try {
    const normalized = await normalizeImageFile(file, {
      autoConvertHeic,
      onStatus: () => onStage?.('converting'),
    });

    onStage?.('processing');
    const loaded = await loadImageElement(normalized.file);
    tempUrl = loaded.objectUrl;

    const { naturalWidth, naturalHeight } = loaded.image;
    // Fitting the whole picture inside stretches it by its tighter side only
    const fitScale = Math.min(spec.widthPx / naturalWidth, spec.heightPx / naturalHeight);
    const looksBlurry = willLookBlurry(
      { width: naturalWidth, height: naturalHeight },
      fitStrategy === 'fit-pad'
        ? { width: naturalWidth * fitScale, height: naturalHeight * fitScale }
        : { width: spec.widthPx, height: spec.heightPx },
    );

    canvas = renderFittedCanvas(loaded.image, {
      targetWidth: spec.widthPx,
      targetHeight: spec.heightPx,
      strategy: fitStrategy,
      flattenWhite: true,
      signatureCleanup,
    });

    const result = await compressCanvasToTarget(canvas, {
      format: spec.format,
      dpi: spec.dpi,
      minKB: spec.minKB,
      maxKB: spec.maxKB,
      allowPadding,
      embedDpiHeader,
    });

    return {
      result,
      wasHeicConverted: normalized.wasConverted,
      looksBlurry,
    };
  } finally {
    if (tempUrl) URL.revokeObjectURL(tempUrl);
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

/**
 * Returns the queue as it must look when a run starts: every earlier output is
 * dropped, so cancelling part-way can never leave files made with old settings
 * marked as passed next to the new ones.
 */
export function resetBatchForRun(items: BatchQueueItem[]): BatchQueueItem[] {
  return items.map((item) => ({
    ...item,
    status: 'pending',
    wasHeicConverted: false,
    looksBlurry: false,
    previewUrl: null,
    result: null,
    error: null,
  }));
}

export function buildBatchZipFilename(): string {
  return `${BRAND.filenamePrefix.toLowerCase()}-batch.zip`;
}

/**
 * Lazy-loads JSZip and packages all passed batch items into a ZIP archive.
 * Uses STORE mode because JPG/PNG files are already compressed (faster & less RAM).
 */
export async function createBatchZipBlob(
  items: BatchQueueItem[],
): Promise<{ blob: Blob; fileCount: number }> {
  const passed = items.filter((item) => item.status === 'pass' && item.result !== null);
  if (passed.length === 0) {
    throw new Error('No passed files are ready to export yet.');
  }

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();

  for (const item of passed) {
    if (!item.result) continue;
    zip.file(item.outputFilename, item.result.blob, { compression: 'STORE' });
  }

  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  return { blob, fileCount: passed.length };
}
