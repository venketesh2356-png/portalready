import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FileText,
  FileWarning,
  RefreshCw,
  Loader2,
  XCircle,
  CheckCircle2,
  AlertTriangle,
  Download,
  SlidersHorizontal,
  Sparkles,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { DropZone } from './DropZone';
import { NumberField } from './NumberField';
import { StatusCard } from './StatusCard';
import { PDF_TARGET_PRESETS } from '../data/presets';
import { triggerBlobDownload } from '../lib/download';
import { compressPagesToTargetPdf } from '../lib/pdfCore';
import {
  compressPdfWithGhostscript,
  terminateGhostscriptWorker,
} from '../lib/pdfGhostscript';
import { optimizePdfPreservingText } from '../lib/pdfSmartOptimize';
import { openPdfDocument, renderPdfPageToCanvas, type LoadedPdfInfo } from '../lib/pdfRenderer';
import {
  buildPdfFilename,
  calculateReductionPercent,
  computeSafeBounds,
  formatKB,
} from '../lib/units';
import type { PdfCompressionMode, PdfCompressionResult, PdfProgress } from '../types/portal';
import { Rich, useTr } from '../i18n';

interface PdfCompressorTabProps {
  presetTargetKB?: number | null;
  presetGrayscale?: boolean;
  presetLabel?: string | null;
  /** Increases on every preset pick, including picking the same one again */
  presetPickCount?: number;
}

export function PdfCompressorTab({
  presetTargetKB,
  presetGrayscale,
  presetLabel,
  presetPickCount = 0,
}: PdfCompressorTabProps) {
  const tr = useTr();
  const [file, setFile] = useState<File | null>(null);
  const [pdfInfo, setPdfInfo] = useState<LoadedPdfInfo | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);

  const [selectedTargetMode, setSelectedTargetMode] = useState<string>(
    presetTargetKB ? String(presetTargetKB) : '300',
  );
  const [customKB, setCustomKB] = useState<number>(presetTargetKB ?? 250);
  const [grayscale, setGrayscale] = useState<boolean>(presetGrayscale ?? false);
  const [compressionMode, setCompressionMode] = useState<PdfCompressionMode>('smart');
  const [previewZoom, setPreviewZoom] = useState<'full' | 'crop'>('full');

  const [isCompressing, setIsCompressing] = useState(false);
  const [progress, setProgress] = useState<PdfProgress | null>(null);
  const [result, setResult] = useState<PdfCompressionResult | null>(null);
  const [compressError, setCompressError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const loadedDocRef = useRef<LoadedPdfInfo | null>(null);

  useEffect(() => {
    // A preset picked on another tab replaces the settings of any run in progress
    abortRef.current?.abort();
    if (presetTargetKB) {
      const matching = PDF_TARGET_PRESETS.find((p) => p.maxKB === presetTargetKB);
      if (matching) {
        setSelectedTargetMode(matching.id);
      } else {
        setSelectedTargetMode('custom');
        setCustomKB(presetTargetKB);
      }
      setResult(null);
    }
    if (presetGrayscale !== undefined) {
      setGrayscale(presetGrayscale);
    }
  }, [presetTargetKB, presetGrayscale, presetPickCount]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      terminateGhostscriptWorker();
      if (loadedDocRef.current) {
        void loadedDocRef.current.destroy();
        loadedDocRef.current = null;
      }
    };
  }, []);

  const targetKB =
    selectedTargetMode === 'custom'
      ? Math.max(10, Math.round(customKB || 200))
      : Number(selectedTargetMode);

  const { maxBytes: targetMaxBytes } = computeSafeBounds(null, targetKB);
  const textIsOcrLayer = Boolean(pdfInfo?.textIsOcrLayer);
  // Smart Mode edits the PDF in place, which an edit-locked file does not allow
  const smartModeBlocked = Boolean(
    pdfInfo?.isEditLocked && pdfInfo.hasSelectableText && compressionMode === 'smart',
  );
  const alreadyUnderLimit = Boolean(file && file.size <= targetMaxBytes);
  const pageCount = pdfInfo?.pageCount ?? 0;
  const kbPerPage = pageCount > 0 ? targetKB / pageCount : targetKB;
  const isTightRasterBudget = pageCount > 1 && kbPerPage < 22;
  const recommendedKB = Math.min(20480, Math.ceil((pageCount * 35) / 100) * 100);

  const handleFiles = useCallback(async (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    const isPdf = picked.type === 'application/pdf' || /\.pdf$/i.test(picked.name);
    if (!isPdf) {
      setFileError('Please choose a valid PDF file (.pdf).');
      return;
    }

    abortRef.current?.abort();
    setFileError(null);
    setCompressError(null);
    setResult(null);
    setPreviewZoom('full');
    setIsLoadingFile(true);

    try {
      if (loadedDocRef.current) {
        await loadedDocRef.current.destroy();
        loadedDocRef.current = null;
      }
      const info = await openPdfDocument(picked);
      loadedDocRef.current = info;
      setFile(picked);
      setPdfInfo(info);
    } catch (err) {
      setFile(null);
      setPdfInfo(null);
      setFileError(err instanceof Error ? err.message : 'Unable to open PDF.');
    } finally {
      setIsLoadingFile(false);
    }
  }, []);

  const handleReset = async () => {
    abortRef.current?.abort();
    setFile(null);
    setPdfInfo(null);
    setResult(null);
    setProgress(null);
    setCompressError(null);
    setFileError(null);
    if (loadedDocRef.current) {
      await loadedDocRef.current.destroy();
      loadedDocRef.current = null;
    }
  };

  const renderBlobPreview = useCallback(
    async (
      blob: Blob,
      name: string,
    ): Promise<{ full: string | null; crop: string | null }> => {
      let info: LoadedPdfInfo | null = null;
      try {
        const previewFile = new File([blob], name, { type: 'application/pdf' });
        info = await openPdfDocument(previewFile);
        const { canvas } = await renderPdfPageToCanvas(info.doc, 1, 130, false);
        const fullScale = Math.min(1, 520 / Math.max(1, canvas.width));
        const fullCanvas = document.createElement('canvas');
        fullCanvas.width = Math.max(1, Math.round(canvas.width * fullScale));
        fullCanvas.height = Math.max(1, Math.round(canvas.height * fullScale));
        const fullCtx = fullCanvas.getContext('2d');
        fullCtx?.drawImage(canvas, 0, 0, fullCanvas.width, fullCanvas.height);
        const full = fullCanvas.toDataURL('image/jpeg', 0.86);

        const cw = Math.min(canvas.width, 360);
        const ch = Math.min(canvas.height, 190);
        const sx = Math.max(0, Math.round((canvas.width - cw) / 2));
        const sy = Math.max(0, Math.round(canvas.height * 0.25));
        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = cw;
        cropCanvas.height = ch;
        const cropCtx = cropCanvas.getContext('2d');
        cropCtx?.drawImage(canvas, sx, sy, cw, ch, 0, 0, cw, ch);
        const crop = cropCanvas.toDataURL('image/jpeg', 0.9);

        canvas.width = 0;
        canvas.height = 0;
        fullCanvas.width = 0;
        fullCanvas.height = 0;
        cropCanvas.width = 0;
        cropCanvas.height = 0;
        return { full, crop };
      } catch {
        return { full: null, crop: null };
      } finally {
        if (info) await info.destroy();
      }
    },
    [],
  );

  const runCompress = async (modeOverride?: PdfCompressionMode) => {
    if (!pdfInfo || !file) return;
    const mode = modeOverride ?? compressionMode;
    if (modeOverride) setCompressionMode(modeOverride);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsCompressing(true);
    setCompressError(null);
    setResult(null);
    setPreviewZoom('full');
    setProgress({
      stage: mode === 'deep' ? 'loading-engine' : 'preparing',
      currentPage: 0,
      totalPages: pdfInfo.pageCount,
      message:
        mode === 'deep'
          ? 'Preparing local Ghostscript engine...'
          : `Preparing ${pdfInfo.pageCount} page${pdfInfo.pageCount > 1 ? 's' : ''}...`,
    });

    try {
      // Deep Compress: lazy-loaded Ghostscript WASM inside Web Worker (font subsetting + pdfwrite)
      if (mode === 'deep') {
        const gsRes = await compressPdfWithGhostscript(file, {
          targetKB,
          grayscale,
          onProgress: (p) => setProgress(p),
          signal: controller.signal,
        });

        setProgress({
          stage: 'assembling',
          currentPage: 1,
          totalPages: 1,
          message: 'Rendering Page 1 sharpness preview...',
        });
        const preview = await renderBlobPreview(gsRes.blob, file.name);
        if (controller.signal.aborted) return;

        setResult({
          targetKB,
          blob: gsRes.blob,
          bytes: gsRes.bytes,
          pageCount: pdfInfo.pageCount,
          finalDpi: gsRes.imageDpi,
          finalQuality: 1,
          previewDataUrl: preview.full,
          previewCropDataUrl: preview.crop,
          reachedTarget: gsRes.reachedTarget,
          lowReadabilityWarning: false,
          targetMaxBytes: gsRes.targetMaxBytes,
          warnings: gsRes.warnings,
          originalBytes: gsRes.originalBytes,
          preservedVectorText: pdfInfo.hasSelectableText,
          textIsOcrLayer: pdfInfo.textIsOcrLayer,
          engineUsed: 'deep',
          ghostscriptTier: gsRes.tierLabel,
        });
        return;
      }

      // Smart Mode on a digital/vector text PDF: shrink ONLY embedded raster images
      // so every glyph of text stays infinitely sharp & searchable!
      if (mode === 'smart' && pdfInfo.hasSelectableText) {
        const smart = await optimizePdfPreservingText(file, {
          targetKB,
          grayscale,
          textIsOcrLayer: pdfInfo.textIsOcrLayer,
          onProgress: (p) => setProgress(p),
          signal: controller.signal,
        });
        // Scanned letters are pixels, so show how they look after compression
        const preview = pdfInfo.textIsOcrLayer
          ? await renderBlobPreview(smart.blob, file.name)
          : { full: null, crop: null };
        if (controller.signal.aborted) return;

        setResult({
          targetKB,
          blob: smart.blob,
          bytes: smart.bytes,
          pageCount: smart.pageCount,
          finalDpi: 0,
          finalQuality: 1,
          previewDataUrl: preview.full,
          previewCropDataUrl: preview.crop,
          reachedTarget: smart.reachedTarget,
          lowReadabilityWarning: false,
          targetMaxBytes: smart.targetMaxBytes,
          warnings: smart.warnings,
          originalBytes: smart.originalBytes,
          preservedVectorText: true,
          textIsOcrLayer: pdfInfo.textIsOcrLayer,
          engineUsed: 'smart',
          imagesOptimized: smart.imagesOptimized,
          imagesFound: smart.imagesFound,
          sizeBreakdown: smart.sizeBreakdown,
        });
        return;
      }

      // Scanned PDF (or explicit Raster mode): enhanced document-contrast adaptive DPI + JPEG search
      const sources = pdfInfo.pageSizesPt.map((size, idx) => ({
        pageWidthPt: size.widthPt,
        pageHeightPt: size.heightPt,
        renderAtDpi: (dpi: number, signal?: AbortSignal) =>
          renderPdfPageToCanvas(pdfInfo.doc, idx + 1, dpi, grayscale, signal),
      }));

      const compressed = await compressPagesToTargetPdf(sources, {
        targetKB,
        title: file.name.replace(/\.pdf$/i, ''),
        originalBytes: file.size,
        onProgress: (p) => setProgress(p),
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;
      setResult({ ...compressed, engineUsed: 'raster' });
    } catch (err) {
      if (controller.signal.aborted) {
        setCompressError(null);
      } else {
        setCompressError(err instanceof Error ? err.message : 'PDF compression failed.');
      }
    } finally {
      // A newer run may already own the progress UI
      if (abortRef.current === controller) {
        setIsCompressing(false);
        setProgress(null);
      }
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const outputFilename = file ? buildPdfFilename(file.name, targetKB) : `compressed-${targetKB}kb.pdf`;
  const resultFilename =
    file && result ? buildPdfFilename(file.name, result.targetKB) : outputFilename;

  const progressPercent = progress
    ? progress.stage === 'loading-engine'
      ? 18
      : progress.stage === 'rendering'
        ? Math.round((progress.currentPage / Math.max(1, progress.totalPages)) * 60)
        : progress.stage === 'optimizing'
          ? 60 + Math.round((progress.currentPage / Math.max(1, progress.totalPages)) * 28)
          : progress.stage === 'assembling'
            ? 94
            : 10
    : 0;

  return (
    <div className="space-y-5">
      {/* Target Size Selector */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {tr('1. Pick Target PDF Size & Quality Mode')}
            </h2>
            <p className="text-xs text-slate-600">
              {presetLabel && targetKB === presetTargetKB
                ? `${tr('Preset active:')} ${tr(presetLabel)}`
                : tr('Smart Mode preserves razor-sharp searchable text on digital PDFs and shrinks only heavy images.')}
            </p>
          </div>
          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 ring-1 ring-blue-200">
            {tr(`Target: ≤ ${targetKB >= 1024 && targetKB % 1024 === 0 ? `${targetKB / 1024} MB` : `${targetKB} KB`}`)}
          </span>
        </div>

        <fieldset disabled={isCompressing} className="min-w-0 disabled:opacity-60">
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {PDF_TARGET_PRESETS.map((opt) => {
            const active = selectedTargetMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setSelectedTargetMode(opt.id);
                  setResult(null);
                }}
                className={[
                  'flex flex-col items-center justify-center rounded-xl border px-2.5 py-2.5 text-center transition-all',
                  active
                    ? 'border-blue-600 bg-blue-50 text-blue-800 ring-1 ring-blue-600'
                    : 'border-slate-200 bg-white text-slate-800 hover:border-blue-400 hover:bg-slate-50',
                ].join(' ')}
              >
                <span className="text-xs font-bold sm:text-sm">{opt.label}</span>
                {opt.hint && (
                  <span className="mt-0.5 text-[10px] font-medium text-slate-500">
                    {tr(opt.hint)}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setSelectedTargetMode('custom');
              setResult(null);
            }}
            className={[
              'flex flex-col items-center justify-center rounded-xl border px-2.5 py-2.5 text-center transition-all',
              selectedTargetMode === 'custom'
                ? 'border-blue-600 bg-blue-50 text-blue-800 ring-1 ring-blue-600'
                : 'border-slate-200 bg-white text-slate-800 hover:border-blue-400 hover:bg-slate-50',
            ].join(' ')}
          >
            <span className="inline-flex items-center gap-1 text-xs font-bold sm:text-sm">
              <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
              {tr('Custom')}
            </span>
            <span className="mt-0.5 text-[10px] font-medium text-slate-500">{tr('Any KB')}</span>
          </button>
        </div>

        {selectedTargetMode === 'custom' && (
          <div className="mt-3 flex items-center gap-2">
            <label htmlFor="pdf-custom-kb" className="text-xs font-medium text-slate-700">
              {tr('Custom Max Size (KB):')}
            </label>
            <NumberField
              id="pdf-custom-kb"
              integer
              min={10}
              max={20480}
              value={customKB}
              onCommit={(v) => {
                if (v !== null) setCustomKB(v);
                setResult(null);
              }}
              className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold text-slate-900"
            />
          </div>
        )}

        {/* Smart vs Deep (Ghostscript) vs Raster Mode Selector */}
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => {
              setCompressionMode('smart');
              setResult(null);
            }}
            className={[
              'flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all',
              compressionMode === 'smart'
                ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                : 'border-slate-200 bg-white hover:border-blue-400',
            ].join(' ')}
          >
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold text-slate-900">{tr('Fast Smart Mode')}</p>
              <p className="text-[11px] text-slate-600">
                {tr('Instant, zero extra download. Keeps text sharp; shrinks embedded images only.')}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setCompressionMode('deep');
              setResult(null);
            }}
            className={[
              'flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all',
              compressionMode === 'deep'
                ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                : 'border-slate-200 bg-white hover:border-blue-400',
            ].join(' ')}
          >
            <Zap className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" aria-hidden="true" />
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-xs font-bold text-slate-900">{tr('Deep Compress')}</p>
                <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-indigo-800">
                  {tr('Sharpest')}
                </span>
              </div>
              <p className="text-[11px] text-slate-600">
                {tr('Subsets fonts & rebuilds PDF locally via Ghostscript (~12 MB, downloaded once).')}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setCompressionMode('raster');
              setResult(null);
            }}
            className={[
              'flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all',
              compressionMode === 'raster'
                ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                : 'border-slate-200 bg-white hover:border-blue-400',
            ].join(' ')}
          >
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold text-slate-900">{tr('Force Smaller (Raster)')}</p>
              <p className="text-[11px] text-slate-600">
                {tr('Turns every page into JPEG to hit strict KB limits (may blur dense text).')}
              </p>
            </div>
          </button>
        </div>

        {compressionMode === 'deep' && (
          <p className="mt-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-[11px] leading-relaxed text-indigo-950">
            <Rich
              text={tr(
                '**100% Local Ghostscript Engine:** Downloads a ~12 MB WebAssembly engine once on first run, caches it for offline use, and never uploads your PDF. Ideal for large multi-page or bilingual (English/Hindi) PDFs with heavy embedded fonts.',
              )}
            />
          </p>
        )}

        {/* Grayscale Toggle */}
        <label className="mt-3 flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
          <div>
            <span className="text-xs font-semibold text-slate-900">
              {tr('Grayscale Mode (Sharper text & smaller size)')}
            </span>
            <p className="text-[11px] text-slate-600">
              {tr('Whitens paper background noise and strips color channels on scanned certificates/letters.')}
            </p>
          </div>
          <input
            type="checkbox"
            checked={grayscale}
            onChange={(e) => {
              setGrayscale(e.target.checked);
              setResult(null);
            }}
            className="mt-0.5 h-4 w-4 shrink-0 rounded accent-blue-700"
          />
        </label>
        </fieldset>
      </section>

      {/* Step 2: Upload PDF */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">{tr('2. Upload & Compress PDF')}</h2>
          {file && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {tr('Change PDF')}
            </button>
          )}
        </div>

        {!file ? (
          isLoadingFile ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 py-12 text-sm text-slate-600">
              <Loader2 className="h-6 w-6 animate-spin text-blue-700" aria-hidden="true" />
              <span>{tr('Reading PDF locally...')}</span>
            </div>
          ) : (
            <DropZone
              accept=".pdf,application/pdf"
              title="Tap or drop your PDF here"
              subtitle="Digital text stays razor-sharp; scanned PDFs shrink cleanly offline"
              formatsLabel="PDF files only"
              error={fileError}
              onFiles={handleFiles}
            />
          )
        ) : (
          <div className="space-y-4">
            {/* Loaded PDF summary */}
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">{file.name}</p>
                <p className="text-xs text-slate-600">
                  {tr(pageCount === 1 ? '1 page' : `${pageCount} pages`)} • {tr('Original:')}{' '}
                  <span className="font-semibold text-slate-800">{formatKB(file.size)}</span>
                  {' • '}
                  <span className="font-medium text-blue-700">
                    {!pdfInfo?.hasSelectableText
                      ? tr('Scanned / image PDF')
                      : textIsOcrLayer
                        ? tr('Scan with searchable text')
                        : tr('Digital text detected')}
                  </span>
                </p>
              </div>
            </div>

            {pdfInfo?.isSigned && (
              <div
                role="note"
                className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950"
              >
                <FileWarning className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <div className="space-y-1 leading-relaxed">
                  <p className="font-bold">{tr('This PDF is digitally signed. Compressing it breaks the signature.')}</p>
                  <p>
                    {tr('The new copy will look the same, but it can no longer be verified as genuine. This is common with DigiLocker, Aadhaar and eSign files.')}
                  </p>
                  <p>
                    {tr('Upload the original if the portal accepts its size, and always keep the original file.')}
                  </p>
                </div>
              </div>
            )}

            {/* Tight per-page budget guardrail warning BEFORE compressing */}
            {isTightRasterBudget && !alreadyUnderLimit && (
              <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                  <p className="leading-relaxed">
                    <Rich
                      text={tr(
                        `**Tight budget:** ${targetKB} KB across ${pageCount} pages is only **${kbPerPage.toFixed(1)} KB/page**.`,
                      )}
                    />{' '}
                    {pdfInfo?.hasSelectableText && !textIsOcrLayer && compressionMode !== 'raster'
                      ? tr(
                          `${compressionMode === 'deep' ? 'Deep Compress' : 'Fast Smart Mode'} keeps vector text razor-sharp (not blurry).`,
                        )
                      : tr(
                          'Small text may look blurry at this limit — raising the target helps keep letters sharp.',
                        )}
                  </p>
                </div>
                {recommendedKB > targetKB && !isCompressing && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTargetMode('custom');
                      setCustomKB(recommendedKB);
                      setResult(null);
                    }}
                    className="shrink-0 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    {tr(`Use ${recommendedKB >= 1024 ? `${(recommendedKB / 1024).toFixed(1)} MB` : `${recommendedKB} KB`}`)}
                  </button>
                )}
              </div>
            )}

            {alreadyUnderLimit && !result && !isCompressing && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-slate-900">
                      {tr(`Already under ${targetKB} KB — zero quality loss needed!`)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {tr(`Your PDF is currently ${formatKB(file.size)}. You can download it as-is or optimize it below.`)}
                    </p>
                    <button
                      type="button"
                      onClick={() => triggerBlobDownload(file, outputFilename)}
                      className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {tr('Download Original')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {smartModeBlocked && !isCompressing && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 text-xs text-amber-950">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                  <p className="leading-relaxed">
                    <Rich
                      text={tr(
                        '**This PDF is locked against editing,** so Fast Smart Mode can’t change it. These modes make a new copy instead, and the copy won’t have the lock.',
                      )}
                    />
                  </p>
                </div>
                <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => void runCompress('deep')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-800"
                  >
                    <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                    {textIsOcrLayer ? tr('Deep Compress (stays searchable)') : tr('Deep Compress (text stays sharp)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void runCompress('raster')}
                    className="inline-flex items-center justify-center rounded-xl border border-amber-300 bg-white px-4 py-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-50"
                  >
                    {tr('Force Smaller (Raster)')}
                  </button>
                </div>
              </div>
            )}

            {/* Action / Progress */}
            {smartModeBlocked && !isCompressing ? null : isCompressing ? (
              <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-blue-900 sm:text-sm">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-700" aria-hidden="true" />
                    {tr(progress?.message ?? 'Compressing PDF...')}
                  </span>
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {tr('Cancel')}
                  </button>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-blue-100">
                  <div
                    className="h-full rounded-full bg-blue-700 transition-all duration-300"
                    style={{ width: `${Math.max(8, progressPercent)}%` }}
                  />
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void runCompress()}
                className="w-full rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-800"
              >
                {compressionMode === 'deep'
                  ? tr(`Deep Compress PDF (Ghostscript · Target ≤ ${targetKB} KB)`)
                  : compressionMode === 'smart' && pdfInfo?.hasSelectableText
                    ? tr(`Optimize PDF (Keep Text ${textIsOcrLayer ? 'Searchable' : 'Sharp'} · Target ≤ ${targetKB} KB)`)
                    : tr(`Compress PDF to ≤ ${targetKB} KB`)}
              </button>
            )}

            {compressError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{tr(compressError)}</span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Output & Readability Preview */}
      {result && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className={result.previewDataUrl ? 'lg:col-span-7' : 'lg:col-span-12'}>
            <StatusCard
              tone={
                result.preservedVectorText && !result.reachedTarget
                  ? 'warn'
                  : !result.reachedTarget
                    ? 'fail'
                    : result.lowReadabilityWarning
                      ? 'warn'
                      : 'pass'
              }
              headline={
                result.preservedVectorText && result.reachedTarget
                  ? result.textIsOcrLayer
                    ? 'Compressed under target — searchable text kept'
                    : 'Compressed cleanly — vector text kept razor-sharp!'
                  : result.preservedVectorText && !result.reachedTarget
                    ? `Text kept ${result.textIsOcrLayer ? 'searchable' : 'sharp'} at ${formatKB(result.bytes)} (above ${result.targetKB} KB)`
                    : !result.reachedTarget
                      ? `Could not fit strictly under ${result.targetKB} KB`
                      : result.lowReadabilityWarning
                        ? 'Compressed under target — review text zoom'
                        : 'Compressed cleanly under target limit'
              }
              detail={
                result.warnings[0] ??
                (result.textIsOcrLayer
                  ? 'This is a scan, so the letters are part of the page picture. Check them in the preview.'
                  : undefined)
              }
              filename={resultFilename}
              onDownload={() => triggerBlobDownload(result.blob, resultFilename)}
              finalBytes={result.bytes}
              extraAction={
                result.preservedVectorText && !result.reachedTarget ? (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    {result.engineUsed !== 'deep' && (
                      <button
                        type="button"
                        onClick={() => void runCompress('deep')}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-3 text-xs font-semibold text-white hover:bg-indigo-800"
                      >
                        <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                        {tr('Try Deep Compress (Ghostscript)')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void runCompress('raster')}
                      className="inline-flex shrink-0 items-center justify-center rounded-xl border border-amber-300 bg-white px-4 py-3 text-xs font-semibold text-amber-900 hover:bg-amber-50"
                    >
                      {tr('Force Smaller (Rasterize)')}
                    </button>
                  </div>
                ) : undefined
              }
              badges={[
                ...(pdfInfo?.isSigned ? ['Digital signature no longer valid'] : []),
                `${result.pageCount} ${result.pageCount === 1 ? 'page' : 'pages'}`,
                ...(result.engineUsed === 'deep'
                  ? [
                      'Ghostscript pdfwrite',
                      result.preservedVectorText
                        ? result.textIsOcrLayer
                          ? 'Searchable text kept'
                          : 'Vector text sharp (∞ DPI)'
                        : `${result.finalDpi} DPI`,
                      ...(result.preservedVectorText
                        ? [`Images ≤ ${result.finalDpi} DPI`]
                        : []),
                    ]
                  : [
                      result.preservedVectorText
                        ? result.textIsOcrLayer
                          ? 'Searchable text kept'
                          : 'Vector text sharp (∞ DPI)'
                        : `${result.finalDpi} DPI`,
                      ...(result.preservedVectorText
                        ? result.imagesOptimized !== undefined
                          ? [`${result.imagesOptimized}/${result.imagesFound ?? 0} images shrunk`]
                          : []
                        : [`Quality ${Math.round(result.finalQuality * 100)}%`]),
                    ]),
                ...(result.sizeBreakdown && result.sizeBreakdown.duplicatesRemoved > 0
                  ? [`${result.sizeBreakdown.duplicatesRemoved} duplicate${result.sizeBreakdown.duplicatesRemoved === 1 ? '' : 's'} merged`]
                  : []),
                ...(grayscale ? ['Grayscale'] : ['Color']),
              ]}
              metrics={[
                {
                  label: 'Final Size',
                  value: formatKB(result.bytes),
                  sublabel: `Target: ≤ ${result.targetKB} KB`,
                },
                {
                  label: 'Saved',
                  value: file
                    ? `${Math.max(0, calculateReductionPercent(file.size, result.bytes))}%`
                    : '—',
                  sublabel: file ? `From ${formatKB(file.size)}` : undefined,
                },
                {
                  label: 'Text Quality',
                  value: !result.preservedVectorText
                    ? `${result.finalDpi} DPI`
                    : result.textIsOcrLayer
                      ? 'Scanned'
                      : 'Sharp (Vector)',
                  sublabel: result.preservedVectorText
                    ? 'Searchable text intact'
                    : `${result.pageCount} ${result.pageCount === 1 ? 'page' : 'pages'}`,
                },
              ]}
            />
          </div>

          {result.previewDataUrl && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-5">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700">
                  {tr('Page 1 Readability Preview')}
                </p>
                {result.previewCropDataUrl && (
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setPreviewZoom('full')}
                      className={[
                        'rounded-md px-2 py-0.5 transition-colors',
                        previewZoom === 'full' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600',
                      ].join(' ')}
                    >
                      {tr('Full')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom('crop')}
                      className={[
                        'inline-flex items-center gap-0.5 rounded-md px-2 py-0.5 transition-colors',
                        previewZoom === 'crop' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600',
                      ].join(' ')}
                    >
                      <ZoomIn className="h-2.5 w-2.5" aria-hidden="true" />
                      {tr('100% Zoom')}
                    </button>
                  </div>
                )}
              </div>
              <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-slate-100 p-3">
                <img
                  src={
                    previewZoom === 'crop' && result.previewCropDataUrl
                      ? result.previewCropDataUrl
                      : result.previewDataUrl
                  }
                  alt={
                    previewZoom === 'crop'
                      ? tr('Compressed PDF page 1 100% text sharpness crop')
                      : tr('Compressed PDF page 1 preview')
                  }
                  className={
                    previewZoom === 'crop'
                      ? 'max-h-56 w-auto rounded-sm border border-slate-300 bg-white shadow-sm'
                      : 'max-h-60 w-auto rounded-sm bg-white shadow-sm'
                  }
                />
              </div>
            </div>
          )}

          {result.sizeBreakdown && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-12">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900">
                  {tr(`Where the remaining ${formatKB(result.bytes)} lives`)}
                </p>
                {result.sizeBreakdown.imagesBytesBefore > result.sizeBreakdown.imagesBytes && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                    {tr(`Images: ${formatKB(result.sizeBreakdown.imagesBytesBefore)} → ${formatKB(result.sizeBreakdown.imagesBytes)}`)}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {tr('Embedded Fonts')}
                  </p>
                  <p className="mt-0.5 font-bold text-slate-900">
                    {formatKB(result.sizeBreakdown.fontsBytes)}
                  </p>
                  <p className="text-[10px] text-slate-500">{tr('Keeps text sharp')}</p>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {tr('Images')}
                  </p>
                  <p className="mt-0.5 font-bold text-slate-900">
                    {formatKB(result.sizeBreakdown.imagesBytes)}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {tr(`${result.imagesOptimized ?? 0} optimized`)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {tr('Pages & Vectors')}
                  </p>
                  <p className="mt-0.5 font-bold text-slate-900">
                    {formatKB(result.sizeBreakdown.contentBytes)}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {result.pageCount} {result.pageCount === 1 ? tr('page') : tr('pages')}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {tr('Structure / Other')}
                  </p>
                  <p className="mt-0.5 font-bold text-slate-900">
                    {formatKB(result.sizeBreakdown.otherBytes)}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {result.sizeBreakdown.metadataStrippedBytes > 0
                      ? tr(`Stripped ${formatKB(result.sizeBreakdown.metadataStrippedBytes)}`)
                      : tr('XRef & objects')}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
