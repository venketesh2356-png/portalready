import type { PdfProgress } from '../types/portal';
import type { GsPassRequest, GsWorkerMessage } from './ghostscriptWorker';
import { computeSafeBounds } from './units';

export interface GhostscriptCompressOptions {
  targetKB: number;
  grayscale: boolean;
  onProgress?: (progress: PdfProgress) => void;
  signal?: AbortSignal;
}

export interface GhostscriptCompressResult {
  blob: Blob;
  bytes: number;
  originalBytes: number;
  reachedTarget: boolean;
  targetMaxBytes: number;
  tierLabel: string;
  imageDpi: number;
  warnings: string[];
  keptOriginal: boolean;
}

interface GhostscriptTier {
  id: string;
  label: string;
  pdfSettings: 'ebook' | 'screen';
  colorDpi: number;
  grayDpi: number;
  monoDpi: number;
  qFactor: number;
}

/**
 * Adaptive Ghostscript pdfwrite tiers.
 * Vector text and fonts remain infinitely sharp & searchable in EVERY tier
 * because pdfwrite subsets & compresses fonts instead of rasterizing pages.
 */
const GS_TIERS: GhostscriptTier[] = [
  {
    id: 'balanced',
    label: 'Balanced (150 DPI images, sharp text)',
    pdfSettings: 'ebook',
    colorDpi: 150,
    grayDpi: 150,
    monoDpi: 200,
    qFactor: 0.65,
  },
  {
    id: 'strong',
    label: 'Strong (120 DPI images, sharp text)',
    pdfSettings: 'ebook',
    colorDpi: 120,
    grayDpi: 120,
    monoDpi: 150,
    qFactor: 0.9,
  },
  {
    id: 'compact',
    label: 'Compact (96 DPI images, sharp text)',
    pdfSettings: 'screen',
    colorDpi: 96,
    grayDpi: 96,
    monoDpi: 150,
    qFactor: 1.25,
  },
  {
    id: 'smallest',
    label: 'Maximum (72 DPI images, sharp text)',
    pdfSettings: 'screen',
    colorDpi: 72,
    grayDpi: 72,
    monoDpi: 120,
    qFactor: 1.6,
  },
];

let sharedWorker: Worker | null = null;
let nextRequestId = 1;

function getWorker(): Worker {
  if (!sharedWorker) {
    sharedWorker = new Worker(new URL('./ghostscriptWorker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return sharedWorker;
}

/** Immediately terminates the Ghostscript worker to cancel work and free WASM RAM. */
export function terminateGhostscriptWorker(): void {
  if (sharedWorker) {
    sharedWorker.terminate();
    sharedWorker = null;
  }
}

function buildDistillerParamsPs(tier: GhostscriptTier): string {
  const q = tier.qFactor.toFixed(2);
  return `<<
  /ColorImageFilter /DCTEncode
  /GrayImageFilter /DCTEncode
  /AutoFilterColorImages false
  /AutoFilterGrayImages false
  /ColorImageDict << /QFactor ${q} /Blend 1 /HSamples [2 1 1 2] /VSamples [2 1 1 2] >>
  /GrayImageDict << /QFactor ${q} /Blend 1 /HSamples [2 1 1 2] /VSamples [2 1 1 2] >>
  /ColorACSImageDict << /QFactor ${q} /Blend 1 /HSamples [2 1 1 2] /VSamples [2 1 1 2] >>
  /GrayACSImageDict << /QFactor ${q} /Blend 1 /HSamples [2 1 1 2] /VSamples [2 1 1 2] >>
>> setdistillerparams
`;
}

function buildGsArgs(tier: GhostscriptTier, grayscale: boolean): string[] {
  const args = [
    '-dNOPAUSE',
    '-dBATCH',
    '-dSAFER',
    '-sDEVICE=pdfwrite',
    `-dPDFSETTINGS=/${tier.pdfSettings}`,
    '-dCompatibilityLevel=1.5',
    '-dEmbedAllFonts=true',
    '-dSubsetFonts=true',
    '-dCompressFonts=true',
    '-dCompressPages=true',
    '-dDetectDuplicateImages=true',
    '-dAutoRotatePages=/None',
    '-dFastWebView=false',
    '-dDownsampleColorImages=true',
    '-dColorImageDownsampleType=/Bicubic',
    `-dColorImageResolution=${tier.colorDpi}`,
    '-dColorImageDownsampleThreshold=1.1',
    '-dDownsampleGrayImages=true',
    '-dGrayImageDownsampleType=/Bicubic',
    `-dGrayImageResolution=${tier.grayDpi}`,
    '-dGrayImageDownsampleThreshold=1.1',
    '-dDownsampleMonoImages=true',
    '-dMonoImageDownsampleType=/Subsample',
    `-dMonoImageResolution=${tier.monoDpi}`,
    '-dMonoImageDownsampleThreshold=1.1',
  ];

  if (grayscale) {
    args.push('-sColorConversionStrategy=Gray', '-dProcessColorModel=/DeviceGray');
  }

  args.push('-o', 'out.pdf', 'params.ps', 'input.pdf');
  return args;
}

function runWorkerPass(
  inputBytes: Uint8Array,
  tier: GhostscriptTier,
  grayscale: boolean,
  onProgress?: (progress: PdfProgress) => void,
  signal?: AbortSignal,
  passIndex = 0,
  totalPasses = GS_TIERS.length,
): Promise<Uint8Array> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Cancelled', 'AbortError'));
  }

  const worker = getWorker();
  const id = nextRequestId++;

  return new Promise<Uint8Array>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      signal?.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      terminateGhostscriptWorker();
      reject(new DOMException('Cancelled', 'AbortError'));
    };

    const onError = (err: ErrorEvent) => {
      if (settled) return;
      settled = true;
      cleanup();
      terminateGhostscriptWorker();
      reject(
        new Error(
          err.message ||
            'Could not start Deep Compress. Reload the page and try again, or use Fast Smart Mode.',
        ),
      );
    };

    const onMessage = (event: MessageEvent<GsWorkerMessage>) => {
      const msg = event.data;
      if (!msg || msg.id !== id) return;

      if (msg.kind === 'progress') {
        onProgress?.({
          stage: msg.stage,
          currentPage: passIndex + 1,
          totalPages: totalPasses,
          dpi: tier.colorDpi,
          message:
            msg.stage === 'loading-engine'
              ? msg.message
              : `Deep Compress (${tier.colorDpi} DPI images, sharp text) — pass ${passIndex + 1}/${totalPasses}...`,
        });
        return;
      }

      if (settled) return;
      settled = true;
      cleanup();
      if (msg.ok) {
        resolve(msg.outputBytes);
      } else {
        reject(new Error(msg.error));
      }
    };

    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    signal?.addEventListener('abort', onAbort, { once: true });

    const payload: GsPassRequest = {
      id,
      type: 'compressPass',
      inputBytes: inputBytes.slice(),
      args: buildGsArgs(tier, grayscale),
      paramsPs: buildDistillerParamsPs(tier),
    };
    worker.postMessage(payload);
  });
}

function bytesToPdfBlob(bytes: Uint8Array): Blob {
  return new Blob(
    [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
    { type: 'application/pdf' },
  );
}

/**
 * Deep PDF compression powered by lazy-loaded Ghostscript WASM running 100% locally
 * in a Web Worker. Subsets embedded fonts, merges duplicate resources, rebuilds object
 * streams (PDF 1.5), and adaptively downsamples images while keeping vector text sharp.
 */
export async function compressPdfWithGhostscript(
  file: File,
  options: GhostscriptCompressOptions,
): Promise<GhostscriptCompressResult> {
  const { targetKB, grayscale, onProgress, signal } = options;
  const originalBytes = file.size;
  const { maxBytes: targetMaxBytes } = computeSafeBounds(null, targetKB);
  const inputBytes = new Uint8Array(await file.arrayBuffer());

  let bestBytes: Uint8Array = inputBytes;
  let bestTier: GhostscriptTier = GS_TIERS[0];
  let keptOriginal = true;

  for (let i = 0; i < GS_TIERS.length; i++) {
    const tier = GS_TIERS[i];
    const candidate = await runWorkerPass(
      inputBytes,
      tier,
      grayscale,
      onProgress,
      signal,
      i,
      GS_TIERS.length,
    );

    if (candidate.byteLength < bestBytes.byteLength) {
      bestBytes = candidate;
      bestTier = tier;
      keptOriginal = false;
    }

    if (bestBytes.byteLength <= targetMaxBytes) {
      return {
        blob: bytesToPdfBlob(bestBytes),
        bytes: bestBytes.byteLength,
        originalBytes,
        reachedTarget: true,
        targetMaxBytes,
        tierLabel: keptOriginal ? 'Original kept (already smaller)' : bestTier.label,
        imageDpi: bestTier.colorDpi,
        warnings: [],
        keptOriginal,
      };
    }
  }

  const warnings = keptOriginal
    ? [
        `Ghostscript could not shrink this PDF below its original ${(originalBytes / 1024).toFixed(0)} KB while keeping text sharp — original kept.`,
      ]
    : [
        `Fonts subsetted and vector text kept razor-sharp at ${(bestBytes.byteLength / 1024).toFixed(0)} KB (images downsampled to ${bestTier.colorDpi} DPI). To go strictly under ${targetKB} KB, try a higher target or "Force Smaller (Rasterize)".`,
      ];

  return {
    blob: bytesToPdfBlob(bestBytes),
    bytes: bestBytes.byteLength,
    originalBytes,
    reachedTarget: false,
    targetMaxBytes,
    tierLabel: keptOriginal ? 'Original kept (already smaller)' : bestTier.label,
    imageDpi: bestTier.colorDpi,
    warnings,
    keptOriginal,
  };
}
