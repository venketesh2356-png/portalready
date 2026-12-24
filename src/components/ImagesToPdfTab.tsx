import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  RotateCw,
  Trash2,
  GripVertical,
  Loader2,
  XCircle,
  SlidersHorizontal,
  AlertTriangle,
} from 'lucide-react';
import { DropZone } from './DropZone';
import { NumberField } from './NumberField';
import { StatusCard } from './StatusCard';
import { PDF_TARGET_PRESETS } from '../data/presets';
import { triggerBlobDownload } from '../lib/download';
import { loadImageElement, renderRotatedImageCanvas } from '../lib/imageEngine';
import { compressPagesToTargetPdf } from '../lib/pdfCore';
import {
  ACCEPTED_IMAGE_ACCEPT,
  SUPPORTED_IMAGE_LABEL,
  normalizeImageFile,
} from '../utils/normalizeImageFile';
import { buildPdfFilename, formatKB } from '../lib/units';
import type { PdfCompressionResult, PdfPageFit, PdfProgress } from '../types/portal';
import { useTr } from '../i18n';

interface QueuedImage {
  id: string;
  file: File;
  name: string;
  previewUrl: string;
  image: HTMLImageElement;
  rotation: number;
}

const PAGE_FIT_OPTIONS: Array<{ id: PdfPageFit; label: string; desc: string }> = [
  { id: 'a4-auto', label: 'A4 (Auto-rotate)', desc: 'Matches portrait or landscape' },
  { id: 'a4-portrait', label: 'A4 Portrait', desc: 'Fixed vertical A4 pages' },
  { id: 'fit-image', label: 'Fit to Image', desc: 'Zero borders, exact ratio' },
];

export function ImagesToPdfTab() {
  const tr = useTr();
  const [items, setItems] = useState<QueuedImage[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [ingestStatus, setIngestStatus] = useState<string | null>(null);
  const [isIngesting, setIsIngesting] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const [pageFit, setPageFit] = useState<PdfPageFit>('a4-auto');
  const [useMargin, setUseMargin] = useState(true);
  const [grayscale, setGrayscale] = useState(false);
  const [selectedTargetMode, setSelectedTargetMode] = useState<string>('300');
  const [customKB, setCustomKB] = useState<number>(300);

  const [isBuilding, setIsBuilding] = useState(false);
  const [progress, setProgress] = useState<PdfProgress | null>(null);
  const [result, setResult] = useState<PdfCompressionResult | null>(null);
  const [buildError, setBuildError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const itemsRef = useRef<QueuedImage[]>([]);
  itemsRef.current = items;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      for (const item of itemsRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const targetKB =
    selectedTargetMode === 'custom'
      ? Math.max(10, Math.round(customKB || 300))
      : Number(selectedTargetMode);

  const invalidateResult = () => setResult(null);

  const handleFiles = useCallback(async (files: File[]) => {
    setFileError(null);
    setIngestStatus(null);
    setIsIngesting(true);
    const loadedItems: QueuedImage[] = [];
    const errors: string[] = [];

    for (const rawFile of files) {
      try {
        const normalized = await normalizeImageFile(rawFile, {
          onStatus: (msg) => setIngestStatus(msg),
        });
        const { image, objectUrl } = await loadImageElement(normalized.file);
        if (!objectUrl) continue;
        loadedItems.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          file: normalized.file,
          name: rawFile.name,
          previewUrl: objectUrl,
          image,
          rotation: 0,
        });
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : `Could not load "${rawFile.name}".`,
        );
      }
    }

    setIngestStatus(null);
    setIsIngesting(false);
    if (errors.length > 0) {
      setFileError(errors[0]);
    }
    if (loadedItems.length > 0) {
      setItems((prev) => [...prev, ...loadedItems]);
      setResult(null);
    }
  }, []);

  const moveItem = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    invalidateResult();
  };

  const rotateItem = (id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, rotation: (item.rotation + 90) % 360 } : item,
      ),
    );
    invalidateResult();
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
    invalidateResult();
  };

  const clearAll = () => {
    abortRef.current?.abort();
    for (const item of items) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setItems([]);
    setResult(null);
    setBuildError(null);
  };

  const handleBuildPdf = async () => {
    if (items.length === 0) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsBuilding(true);
    setBuildError(null);
    setResult(null);
    setProgress({
      stage: 'preparing',
      currentPage: 0,
      totalPages: items.length,
      message: `Preparing ${items.length} image${items.length > 1 ? 's' : ''}...`,
    });

    try {
      const totalOriginalBytes = items.reduce((acc, it) => acc + it.file.size, 0);

      const sources = items.map((item) => ({
        renderAtDpi: async (dpi: number) => {
          // Map A4 DPI (e.g. 150 DPI -> ~1754 px long edge, 72 DPI -> ~842 px long edge)
          const targetLongEdge = Math.max(280, Math.round((dpi / 72) * 842));
          const canvas = renderRotatedImageCanvas(
            item.image,
            item.rotation,
            targetLongEdge,
            grayscale,
          );
          return { canvas, effectiveDpi: dpi };
        },
      }));

      const built = await compressPagesToTargetPdf(sources, {
        targetKB,
        pageFit,
        marginPt: pageFit === 'fit-image' ? 0 : useMargin ? 16 : 0,
        title: 'Portal Document',
        originalBytes: totalOriginalBytes,
        onProgress: (p) => setProgress(p),
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;
      setResult(built);
    } catch (err) {
      if (controller.signal.aborted) {
        setBuildError(null);
      } else {
        setBuildError(err instanceof Error ? err.message : 'Failed to build PDF.');
      }
    } finally {
      if (abortRef.current === controller) {
        setIsBuilding(false);
        setProgress(null);
      }
    }
  };

  const outputFilename = buildPdfFilename('portal-documents', result?.targetKB ?? targetKB);

  const progressPercent = progress
    ? progress.stage === 'rendering'
      ? Math.round((progress.currentPage / Math.max(1, progress.totalPages)) * 60)
      : progress.stage === 'optimizing'
        ? 78
        : progress.stage === 'assembling'
          ? 94
          : 10
    : 0;

  return (
    <div className="space-y-5">
      {/* Step 1: Upload multiple document images */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {tr(`1. Add Document Photos (${items.length})`)}
            </h2>
            <p className="text-xs text-slate-600">
              {tr('Combine ID front & back, certificates, or multi-page forms into one PDF.')}
            </p>
          </div>
          {items.length > 0 && (
            <button
              type="button"
              onClick={clearAll}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
            >
              {tr('Clear All')}
            </button>
          )}
        </div>

        <DropZone
          accept={ACCEPTED_IMAGE_ACCEPT}
          multiple
          compact={items.length > 0}
          disabled={isBuilding || isIngesting}
          title={
            items.length > 0
              ? 'Add more photos'
              : 'Tap or drop one or more document photos'
          }
          subtitle="Drag cards or use arrows below to set exact page order · HEIC supported"
          formatsLabel={`${SUPPORTED_IMAGE_LABEL} (multiple)`}
          error={fileError}
          onFiles={handleFiles}
        />
        {ingestStatus && (
          <div className="mt-2.5 flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" aria-hidden="true" />
            <span>{ingestStatus}</span>
          </div>
        )}

        {/* Reorderable page list */}
        {items.length > 0 && (
          <fieldset disabled={isBuilding} className="min-w-0 disabled:opacity-60">
          <ul className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {items.map((item, idx) => (
              <li
                key={item.id}
                draggable={!isBuilding}
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverIndex(idx);
                }}
                onDragLeave={() => {
                  if (dragOverIndex === idx) setDragOverIndex(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIndex !== null) moveItem(dragIndex, idx);
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                className={[
                  'flex items-center gap-3 rounded-xl border bg-slate-50/70 p-2.5 transition-all',
                  dragOverIndex === idx
                    ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-500'
                    : 'border-slate-200',
                  dragIndex === idx ? 'opacity-60' : '',
                ].join(' ')}
              >
                <span
                  className="hidden cursor-grab text-slate-400 active:cursor-grabbing sm:block"
                  aria-hidden="true"
                >
                  <GripVertical className="h-4 w-4" />
                </span>

                <div className="relative flex h-16 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <img
                    src={item.previewUrl}
                    alt={tr(`Page ${idx + 1} preview`)}
                    className="h-full w-full object-contain transition-transform duration-150"
                    style={{ transform: `rotate(${item.rotation}deg)` }}
                  />
                  <span className="absolute top-0.5 left-0.5 rounded bg-slate-900/80 px-1.5 py-0.5 text-[9px] font-bold text-white">
                    {idx + 1}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-900">{item.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {formatKB(item.file.size)}
                    {item.rotation > 0 ? tr(` • Rotated ${item.rotation}°`) : ''}
                  </p>
                  <div className="mt-1.5 flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={tr(`Move page ${idx + 1} up`)}
                      disabled={idx === 0}
                      onClick={() => moveItem(idx, idx - 1)}
                      className="rounded-md border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-35"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={tr(`Move page ${idx + 1} down`)}
                      disabled={idx === items.length - 1}
                      onClick={() => moveItem(idx, idx + 1)}
                      className="rounded-md border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-35"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={tr(`Rotate page ${idx + 1} 90 degrees`)}
                      onClick={() => rotateItem(item.id)}
                      className="rounded-md border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-100"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={tr(`Remove page ${idx + 1}`)}
                      onClick={() => removeItem(item.id)}
                      className="ml-auto rounded-md border border-rose-200 bg-white p-1 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          </fieldset>
        )}
      </section>

      {/* Step 2: PDF Layout & Size Target */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <h2 className="text-sm font-semibold text-slate-900">
          {tr('2. Page Fit & Max PDF Size')}
        </h2>

        <fieldset disabled={isBuilding} className="min-w-0 disabled:opacity-60">
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {PAGE_FIT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setPageFit(opt.id);
                invalidateResult();
              }}
              className={[
                'rounded-xl border px-3 py-2.5 text-left transition-all',
                pageFit === opt.id
                  ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600'
                  : 'border-slate-200 bg-white hover:border-blue-400',
              ].join(' ')}
            >
              <p className="text-xs font-bold text-slate-900">{tr(opt.label)}</p>
              <p className="text-[11px] text-slate-600">{tr(opt.desc)}</p>
            </button>
          ))}
        </div>

        <div className="mt-4">
          <p className="text-xs font-semibold text-slate-700">{tr('Max Total PDF Size')}</p>
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {PDF_TARGET_PRESETS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setSelectedTargetMode(opt.id);
                  invalidateResult();
                }}
                className={[
                  'rounded-xl border px-2 py-2 text-xs font-bold transition-all',
                  selectedTargetMode === opt.id
                    ? 'border-blue-600 bg-blue-50 text-blue-800 ring-1 ring-blue-600'
                    : 'border-slate-200 bg-white text-slate-800 hover:border-blue-400',
                ].join(' ')}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setSelectedTargetMode('custom');
                invalidateResult();
              }}
              className={[
                'inline-flex items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-bold transition-all',
                selectedTargetMode === 'custom'
                  ? 'border-blue-600 bg-blue-50 text-blue-800 ring-1 ring-blue-600'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-blue-400',
              ].join(' ')}
            >
              <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
              {tr('Custom')}
            </button>
          </div>

          {selectedTargetMode === 'custom' && (
            <div className="mt-2.5 flex items-center gap-2">
              <label htmlFor="imgpdf-custom-kb" className="text-xs font-medium text-slate-700">
                {tr('Custom Max Size (KB):')}
              </label>
              <NumberField
                id="imgpdf-custom-kb"
                integer
                min={10}
                max={20480}
                value={customKB}
                onCommit={(v) => {
                  if (v !== null) setCustomKB(v);
                  invalidateResult();
                }}
                className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold text-slate-900"
              />
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {pageFit !== 'fit-image' && (
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
              <span className="text-xs font-semibold text-slate-900">{tr('Clean white A4 margin')}</span>
              <input
                type="checkbox"
                checked={useMargin}
                onChange={(e) => {
                  setUseMargin(e.target.checked);
                  invalidateResult();
                }}
                className="h-4 w-4 rounded accent-blue-700"
              />
            </label>
          )}
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <span className="text-xs font-semibold text-slate-900">
              {tr('Grayscale (smaller & sharper text)')}
            </span>
            <input
              type="checkbox"
              checked={grayscale}
              onChange={(e) => {
                setGrayscale(e.target.checked);
                invalidateResult();
              }}
              className="h-4 w-4 rounded accent-blue-700"
            />
          </label>
        </div>

        </fieldset>

        {/* Build CTA */}
        <div className="mt-4">
          {isBuilding ? (
            <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-blue-900 sm:text-sm">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-700" aria-hidden="true" />
                  {tr(progress?.message ?? 'Building PDF...')}
                </span>
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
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
              disabled={items.length === 0 || isIngesting}
              onClick={handleBuildPdf}
              className="w-full rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {items.length === 0
                ? tr('Add images above to create PDF')
                : tr(`Create ${items.length}-Page PDF (≤ ${targetKB} KB)`)}
            </button>
          )}
        </div>

        {buildError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{tr(buildError)}</span>
          </div>
        )}
      </section>

      {result && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <StatusCard
              tone={
                !result.reachedTarget
                  ? 'fail'
                  : result.lowReadabilityWarning
                    ? 'warn'
                    : 'pass'
              }
              headline={
                !result.reachedTarget
                  ? `Could not fit strictly under ${result.targetKB} KB`
                  : result.lowReadabilityWarning
                    ? 'PDF created under target — review readability'
                    : 'Portal PDF ready for upload'
              }
              detail={result.warnings[0]}
              filename={outputFilename}
              onDownload={() => triggerBlobDownload(result.blob, outputFilename)}
              finalBytes={result.bytes}
              badges={[
                `${result.pageCount} ${result.pageCount === 1 ? 'page' : 'pages'}`,
                pageFit === 'a4-auto'
                  ? 'A4 Auto-rotate'
                  : pageFit === 'a4-portrait'
                    ? 'A4 Portrait'
                    : 'Fit to Image',
                `${result.finalDpi} DPI`,
                ...(grayscale ? ['Grayscale'] : ['Color']),
              ]}
              metrics={[
                {
                  label: 'Final Size',
                  value: formatKB(result.bytes),
                  sublabel: `Target: ≤ ${result.targetKB} KB`,
                },
                {
                  label: 'Pages',
                  value: String(result.pageCount),
                  sublabel: `Quality ${Math.round(result.finalQuality * 100)}%`,
                },
                {
                  label: 'Resolution',
                  value: `${result.finalDpi} DPI`,
                  sublabel: pageFit === 'fit-image' ? 'Exact ratio' : 'A4 page',
                },
              ]}
            />
          </div>

          {result.previewDataUrl && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-5">
              <p className="mb-2.5 text-xs font-semibold text-slate-700">
                {tr('Page 1 Preview')}
              </p>
              <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-slate-100 p-3">
                <img
                  src={result.previewDataUrl}
                  alt={tr('Generated PDF page 1 preview')}
                  className="max-h-60 w-auto rounded-sm bg-white shadow-sm"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
