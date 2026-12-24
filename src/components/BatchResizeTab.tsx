import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  Download,
  Trash2,
  Archive,
  Share,
  Play,
  Sparkles,
  Crop,
  Maximize2,
  Info,
} from 'lucide-react';
import { DropZone } from './DropZone';
import { PresetPicker } from './PresetPicker';
import { CustomSpecFields } from './CustomSpecFields';
import { findPresetById, isImagePreset } from '../data/presets';
import {
  MAX_BATCH_FILES,
  buildBatchZipFilename,
  createBatchZipBlob,
  processBatchItem,
  resetBatchForRun,
} from '../lib/batchEngine';
import { triggerBlobDownload } from '../lib/download';
import { useCustomSpec } from '../lib/remembered';
import { shareFiles, shareLabel } from '../lib/share';
import {
  buildBatchOutputFilename,
  formatKB,
  formatLimitLabel,
  resolveCustomImageSpec,
  resolvePresetImageSpec,
} from '../lib/units';
import {
  ACCEPTED_IMAGE_ACCEPT,
  SUPPORTED_IMAGE_LABEL,
} from '../utils/normalizeImageFile';
import type {
  BatchItemStatus,
  BatchQueueItem,
  PortalPreset,
  ResizeFitStrategy,
} from '../types/portal';
import { useTr } from '../i18n';

interface BatchResizeTabProps {
  selectedPresetId: string;
  onSelectPreset: (preset: PortalPreset) => void;
  onSelectCustom: () => void;
}

export function BatchResizeTab({
  selectedPresetId,
  onSelectPreset,
  onSelectCustom,
}: BatchResizeTabProps) {
  const tr = useTr();
  const [customSpec, setCustomSpec] = useCustomSpec();

  const activePreset = useMemo(() => {
    const p = findPresetById(selectedPresetId);
    return p && isImagePreset(p) ? p : null;
  }, [selectedPresetId]);

  const resolvedSpec = useMemo(() => {
    if (activePreset) return resolvePresetImageSpec(activePreset);
    return resolveCustomImageSpec(customSpec);
  }, [activePreset, customSpec]);

  const [fitStrategy, setFitStrategy] = useState<ResizeFitStrategy>('center-crop');
  const [signatureCleanup, setSignatureCleanup] = useState(false);
  const [autoConvertHeic, setAutoConvertHeic] = useState(true);
  const [allowPadding, setAllowPadding] = useState(true);

  const [items, setItems] = useState<BatchQueueItem[]>([]);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [progressIndex, setProgressIndex] = useState(0);
  const [progressTotal, setProgressTotal] = useState(0);
  const [lastRunSettings, setLastRunSettings] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const itemsRef = useRef<BatchQueueItem[]>([]);
  itemsRef.current = items;

  // Sync signature cleanup default when preset switches
  useEffect(() => {
    if (activePreset) {
      setSignatureCleanup(Boolean(activePreset.defaultSignatureCleanup));
    } else {
      setSignatureCleanup(false);
    }
  }, [activePreset?.id, selectedPresetId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup all Object URLs and abort queue on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      for (const item of itemsRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  // Outputs are stale whenever they were made with settings other than the current ones
  const currentSettings = JSON.stringify([
    resolvedSpec,
    fitStrategy,
    signatureCleanup,
    autoConvertHeic,
    allowPadding,
  ]);
  const isStale =
    lastRunSettings !== null &&
    lastRunSettings !== currentSettings &&
    items.some((it) => it.result !== null || it.status === 'error');

  // Recompute clean numbered filenames whenever items count or format changes
  const withRenumberedFilenames = (list: BatchQueueItem[], format: 'jpeg' | 'png') =>
    list.map((item, idx) => ({
      ...item,
      // Finished files keep the extension of the format they were encoded in
      outputFilename: buildBatchOutputFilename(
        idx,
        item.originalName,
        item.result?.format ?? format,
      ),
    }));

  const handleFiles = useCallback(
    (incoming: File[]) => {
      if (incoming.length === 0) return;
      setUploadNotice(null);

      setItems((prev) => {
        const remainingSlots = Math.max(0, MAX_BATCH_FILES - prev.length);
        if (remainingSlots === 0) {
          setUploadNotice(
            `Batch limit reached (${MAX_BATCH_FILES} files max per run to keep mobile memory stable). Clear or remove items first.`,
          );
          return prev;
        }

        const accepted = incoming.slice(0, remainingSlots);
        if (incoming.length > remainingSlots) {
          setUploadNotice(
            `Added the first ${accepted.length} file${accepted.length === 1 ? '' : 's'} (soft cap: ${MAX_BATCH_FILES} files max per batch for mobile stability).`,
          );
        }

        const newEntries: BatchQueueItem[] = accepted.map((file, i) => ({
          id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          originalName: file.name,
          originalBytes: file.size,
          outputFilename: buildBatchOutputFilename(prev.length + i, file.name, resolvedSpec.format),
          status: 'pending',
          wasHeicConverted: false,
          previewUrl: null,
          result: null,
          error: null,
        }));

        return [...prev, ...newEntries];
      });
    },
    [resolvedSpec.format],
  );

  const handleRemove = (id: string) => {
    setItems((prev) => {
      const target = prev.find((it) => it.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      const filtered = prev.filter((it) => it.id !== id);
      return withRenumberedFilenames(filtered, resolvedSpec.format);
    });
  };

  const handleClearAll = () => {
    abortRef.current?.abort();
    for (const item of items) {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    }
    setItems([]);
    setUploadNotice(null);
    setLastRunSettings(null);
    setProgressIndex(0);
    setProgressTotal(0);
  };

  const handleProcessBatch = async () => {
    const queue = itemsRef.current;
    if (queue.length === 0) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsProcessing(true);
    setLastRunSettings(currentSettings);
    setProgressIndex(0);
    setProgressTotal(queue.length);

    // Renumber cleanly right before processing
    for (const item of queue) {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    }
    const snapshot = withRenumberedFilenames(resetBatchForRun(queue), resolvedSpec.format);
    setItems(snapshot);

    for (let i = 0; i < snapshot.length; i++) {
      if (controller.signal.aborted) break;
      const entry = snapshot[i];
      setProgressIndex(i + 1);

      setItems((prev) =>
        prev.map((it) =>
          it.id === entry.id
            ? { ...it, status: 'processing', error: null, outputFilename: entry.outputFilename }
            : it,
        ),
      );

      // Yield briefly to keep UI responsive & progress bar painting on mobile
      await new Promise((r) => window.setTimeout(r, 0));

      try {
        const { result, wasHeicConverted, looksBlurry } = await processBatchItem(entry.file, {
          spec: resolvedSpec,
          fitStrategy,
          signatureCleanup,
          autoConvertHeic,
          allowPadding,
          embedDpiHeader: activePreset?.embedDpiHeader ?? true,
          onStage: (stage) => {
            setItems((prev) =>
              prev.map((it) => (it.id === entry.id ? { ...it, status: stage } : it)),
            );
          },
        });

        const nextStatus: BatchItemStatus =
          result.status === 'pass'
            ? 'pass'
            : result.status === 'under-min'
              ? 'warn'
              : 'fail';

        const previewUrl = URL.createObjectURL(result.blob);
        setItems((prev) =>
          prev.map((it) => {
            if (it.id !== entry.id) return it;
            if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
            return {
              ...it,
              status: nextStatus,
              wasHeicConverted,
              looksBlurry,
              previewUrl,
              result,
              error: null,
            };
          }),
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to process image.';
        setItems((prev) =>
          prev.map((it) => {
            if (it.id !== entry.id) return it;
            if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
            return {
              ...it,
              status: 'error',
              previewUrl: null,
              result: null,
              error: message,
            };
          }),
        );
      }
    }

    setIsProcessing(false);
  };

  const handleDownloadZip = async () => {
    setIsZipping(true);
    setUploadNotice(null);
    try {
      const { blob } = await createBatchZipBlob(items);
      triggerBlobDownload(blob, buildBatchZipFilename());
    } catch (err) {
      setUploadNotice(err instanceof Error ? err.message : 'Could not build ZIP file.');
    } finally {
      setIsZipping(false);
    }
  };

  const passedFiles = items.flatMap((it) =>
    it.status === 'pass' && it.result
      ? [{ blob: it.result.blob, filename: it.outputFilename }]
      : [],
  );
  const passedCount = passedFiles.length;
  const shareAllLabel = isProcessing ? null : shareLabel(passedFiles);
  const blurryCount = items.filter((it) => it.status === 'pass' && it.looksBlurry).length;
  const processedCount = items.filter((it) => it.result !== null || it.status === 'error').length;
  const failedCount = items.filter(
    (it) => it.status === 'fail' || it.status === 'error' || it.status === 'warn',
  ).length;
  const limitLabel = formatLimitLabel(resolvedSpec.minKB, resolvedSpec.maxKB);

  return (
    <div className="space-y-5">
      <PresetPicker
        selectedId={selectedPresetId}
        onSelectPreset={onSelectPreset}
        onSelectCustom={onSelectCustom}
      />

      {!activePreset && (
        <CustomSpecFields
          customSpec={customSpec}
          resolvedSpec={resolvedSpec}
          onChange={(updater) => {
            setCustomSpec(updater);
          }}
        />
      )}

      {/* Fit Strategy & Bulk Options */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            {tr('2. Resize Strategy & Bulk Options')}
          </h2>
          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800 ring-1 ring-blue-200">
            {tr(`${resolvedSpec.widthPx}×${resolvedSpec.heightPx} px • ${limitLabel} • ${resolvedSpec.format === 'jpeg' ? 'JPG' : 'PNG'}`)}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setFitStrategy('center-crop');
            }}
            className={[
              'flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-all',
              fitStrategy === 'center-crop'
                ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                : 'border-slate-200 bg-white hover:border-blue-400',
            ].join(' ')}
          >
            <Crop className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold text-slate-900 sm:text-sm">{tr('Smart Center Crop')}</p>
              <p className="text-[11px] text-slate-600">
                {tr('Fills the whole photo without stretching it. Best for photos of people.')}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setFitStrategy('fit-pad');
            }}
            className={[
              'flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-all',
              fitStrategy === 'fit-pad'
                ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                : 'border-slate-200 bg-white hover:border-blue-400',
            ].join(' ')}
          >
            <Maximize2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold text-slate-900 sm:text-sm">
                {tr('Fit Inside with White Padding')}
              </p>
              <p className="text-[11px] text-slate-600">
                {tr('Keeps 100% of document edges visible — best for certificates & marksheets.')}
              </p>
            </div>
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <Sparkles className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              {tr('Apply Signature Cleanup')}
            </span>
            <input
              type="checkbox"
              checked={signatureCleanup}
              onChange={(e) => {
                setSignatureCleanup(e.target.checked);
              }}
              className="h-4 w-4 rounded accent-blue-700"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <span className="text-xs font-semibold text-slate-900">{tr('Auto-convert HEIC')}</span>
            <input
              type="checkbox"
              checked={autoConvertHeic}
              onChange={(e) => {
                setAutoConvertHeic(e.target.checked);
              }}
              className="h-4 w-4 rounded accent-blue-700"
            />
          </label>

          {resolvedSpec.minKB !== null && resolvedSpec.minKB > 0 && resolvedSpec.format === 'jpeg' && (
            <label className="flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
              <span className="text-xs font-semibold text-slate-900">
                {tr(`Safe Min-KB pad (${resolvedSpec.minKB} KB)`)}
              </span>
              <input
                type="checkbox"
                checked={allowPadding}
                onChange={(e) => {
                  setAllowPadding(e.target.checked);
                }}
                className="h-4 w-4 rounded accent-blue-700"
              />
            </label>
          )}
        </div>
      </section>

      {/* Upload Queue */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {tr(`3. Add Files & Process Queue (${items.length}/${MAX_BATCH_FILES})`)}
            </h2>
            <p className="text-xs text-slate-600">
              {tr('Files are done one at a time on your device, so your phone does not slow down.')}
            </p>
          </div>
          {items.length > 0 && !isProcessing && (
            <button
              type="button"
              onClick={handleClearAll}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-rose-700 hover:bg-rose-50 max-sm:min-h-9 pointer-coarse:min-h-9"
            >
              {tr('Clear All')}
            </button>
          )}
        </div>

        <DropZone
          accept={ACCEPTED_IMAGE_ACCEPT}
          multiple
          compact={items.length > 0}
          title={
            items.length > 0
              ? 'Add more photos or scans'
              : `Tap or drop up to ${MAX_BATCH_FILES} images`
          }
          subtitle="All files resize locally to the same preset & KB target"
          formatsLabel={`${SUPPORTED_IMAGE_LABEL} (up to ${MAX_BATCH_FILES} files)`}
          onFiles={handleFiles}
        />

        {uploadNotice && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>{tr(uploadNotice)}</span>
          </div>
        )}

        {isStale && items.length > 0 && !isProcessing && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
            <span>{tr('Settings changed. Click “Process All Files” to refresh outputs.')}</span>
          </div>
        )}

        {/* Controls / Progress */}
        {items.length > 0 && (
          <div className="mt-4 space-y-3">
            {isProcessing ? (
              <div className="space-y-2.5 rounded-xl border border-blue-200 bg-blue-50/60 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-blue-900 sm:text-sm">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-700" aria-hidden="true" />
                    {tr(`Processing ${progressIndex} of ${progressTotal}...`)}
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
                    className="h-full rounded-full bg-blue-700 transition-all duration-200"
                    style={{
                      width: `${Math.max(5, Math.round((progressIndex / Math.max(1, progressTotal)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={handleProcessBatch}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-800"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  {tr(items.length === 1 ? 'Process 1 File' : `Process All ${items.length} Files`)}
                </button>

                <button
                  type="button"
                  disabled={passedCount === 0 || isZipping || isStale}
                  onClick={handleDownloadZip}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {isZipping ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Archive className="h-4 w-4" aria-hidden="true" />
                  )}
                  {tr(`Download All as ZIP (${passedCount} passed)`)}
                </button>

                {shareAllLabel && (
                  <button
                    type="button"
                    disabled={isZipping || isStale}
                    onClick={() => shareFiles(passedFiles, handleDownloadZip)}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-3 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Share className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {tr(shareAllLabel)} ({passedCount})
                  </button>
                )}
              </div>
            )}

            {processedCount > 0 && !isProcessing && (
              <p className="text-xs text-slate-600">
                {tr('Summary:')}{' '}
                <strong className="text-emerald-700">{tr(`${passedCount} passed`)}</strong>
                {failedCount > 0 ? (
                  <>
                    {' · '}
                    <strong className="text-amber-700">{tr(`${failedCount} need review`)}</strong>{' '}
                    {tr('(excluded from ZIP)')}
                  </>
                ) : null}
                {blurryCount > 0 && (
                  <>
                    {' · '}
                    <strong className="text-amber-700">{tr(`${blurryCount} blurry`)}</strong>{' '}
                    {tr('(still in the ZIP)')}
                  </>
                )}
              </p>
            )}
          </div>
        )}

        {/* Results Card List */}
        {items.length > 0 && (
          <ul className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200">
            {items.map((item) => {
              const output = item.result && {
                blob: item.result.blob,
                filename: item.outputFilename,
              };
              const itemShareLabel = output && shareLabel([output]);
              const statusPill =
                item.status === 'pass' && !item.looksBlurry
                  ? { label: 'PASS', cls: 'bg-emerald-600 text-white', Icon: CheckCircle2 }
                  : item.status === 'warn' || item.status === 'pass'
                    ? { label: 'REVIEW', cls: 'bg-amber-600 text-white', Icon: AlertTriangle }
                    : item.status === 'fail' || item.status === 'error'
                      ? { label: item.status === 'error' ? 'ERROR' : 'OVER MAX', cls: 'bg-rose-600 text-white', Icon: XCircle }
                      : item.status === 'converting'
                        ? { label: 'HEIC...', cls: 'bg-blue-100 text-blue-800', Icon: Loader2 }
                        : item.status === 'processing'
                          ? { label: 'WORKING', cls: 'bg-blue-100 text-blue-800', Icon: Loader2 }
                          : { label: 'READY', cls: 'bg-slate-200 text-slate-700', Icon: null };

              const StatusIcon = statusPill.Icon;

              return (
                <li
                  key={item.id}
                  className="flex flex-col gap-3 bg-white p-3 sm:flex-row sm:items-center sm:p-3.5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                      {item.previewUrl ? (
                        <img
                          src={item.previewUrl}
                          alt={item.originalName}
                          className="h-full w-full object-contain"
                        />
                      ) : item.status === 'processing' || item.status === 'converting' ? (
                        <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
                      ) : (
                        <span className="text-[10px] font-semibold uppercase text-slate-400">
                          {item.originalName.split('.').pop()?.slice(0, 4) ?? tr('IMG')}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide ${statusPill.cls}`}
                        >
                          {StatusIcon && (
                            <StatusIcon
                              className={
                                item.status === 'processing' || item.status === 'converting'
                                  ? 'h-2.5 w-2.5 animate-spin'
                                  : 'h-2.5 w-2.5'
                              }
                              aria-hidden="true"
                            />
                          )}
                          {tr(statusPill.label)}
                        </span>
                        <p className="truncate text-xs font-semibold text-slate-900 sm:text-sm">
                          {item.originalName}
                        </p>
                      </div>

                      {item.result ? (
                        <p className="mt-0.5 text-[11px] text-slate-600">
                          {formatKB(item.originalBytes)} →{' '}
                          <strong className="text-slate-900">{formatKB(item.result.bytes)}</strong>{' '}
                          · {item.result.widthPx}×{item.result.heightPx} px
                          {item.wasHeicConverted ? ' · HEIC→JPG' : ''}
                          {item.result.paddedBytes > 0 ? ` · ${tr('hidden data added')}` : ''}
                        </p>
                      ) : item.status === 'converting' ? (
                        <p className="mt-0.5 text-[11px] text-blue-700">
                          {tr('Converting iPhone HEIC photo locally...')}
                        </p>
                      ) : item.error ? (
                        <p className="mt-0.5 text-[11px] text-rose-700">{tr(item.error)}</p>
                      ) : (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {tr(`${formatKB(item.originalBytes)} → target ${resolvedSpec.widthPx}×${resolvedSpec.heightPx} px (${limitLabel})`)}
                        </p>
                      )}
                      {item.result && item.looksBlurry && (
                        <p className="mt-0.5 text-[11px] text-amber-800">
                          {tr('The original is too small, so this will look blurry.')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5">
                    {output && itemShareLabel && (
                      <button
                        type="button"
                        disabled={isStale}
                        aria-label={`${tr(itemShareLabel)}: ${item.originalName}`}
                        onClick={() =>
                          shareFiles([output], () =>
                            triggerBlobDownload(output.blob, output.filename),
                          )
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-blue-200 bg-white text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Share className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    {output && (
                      <button
                        type="button"
                        disabled={isStale}
                        onClick={() => triggerBlobDownload(output.blob, output.filename)}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40 max-sm:min-h-9 pointer-coarse:min-h-9"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        {tr('Download')}
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={tr(`Remove ${item.originalName}`)}
                      disabled={isProcessing}
                      onClick={() => handleRemove(item.id)}
                      className="flex items-center justify-center rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 max-sm:h-9 pointer-coarse:h-9 max-sm:w-9 pointer-coarse:w-9 hover:bg-rose-50 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
