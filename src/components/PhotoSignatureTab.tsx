import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Cropper from 'react-easy-crop';
import type { Area, Point } from 'react-easy-crop';
import {
  RotateCcw,
  RotateCw,
  CaretsToAxisDashedHorizontal,
  CaretsToAxisDashedVertical,
  Share,
  Sparkles,
  RefreshCw,
  ZoomIn,
  ZoomOut,
  Info,
  Download,
  Loader2,
  Image as ImageIcon,
  AlertTriangle,
} from 'lucide-react';
import { DropZone } from './DropZone';
import { PresetPicker } from './PresetPicker';
import { StatusCard } from './StatusCard';
import { CustomSpecFields } from './CustomSpecFields';
import { NameDateStampPanel } from './NameDateStampPanel';
import { FaceGuideOverlay } from './FaceGuideOverlay';
import { findPresetById, isImagePreset, PRESETS_CHECKED_ON } from '../data/presets';
import { compressCanvasToTarget } from '../lib/compressImage';
import { triggerBlobDownload } from '../lib/download';
import { findBorderGaps, hasVisibleBorder } from '../lib/emptyBorder';
import { willLookBlurry } from '../lib/enlargement';
import { getFaceGuide } from '../lib/faceGuide';
import { useCustomSpec } from '../lib/remembered';
import { shareFiles, shareLabel } from '../lib/share';
import {
  createFlippedImageBlob,
  loadImageElement,
  renderCroppedCanvas,
} from '../lib/imageEngine';
import {
  applyNameDateStamp,
  createDefaultStampOptions,
  splitStampRegion,
} from '../lib/stampRenderer';
import {
  ACCEPTED_IMAGE_ACCEPT,
  SUPPORTED_IMAGE_LABEL,
  normalizeImageFile,
} from '../utils/normalizeImageFile';
import {
  buildImageFilename,
  formatKB,
  formatLimitLabel,
  resolveCustomImageSpec,
  resolvePresetImageSpec,
} from '../lib/units';
import type {
  CropAreaPixels,
  FlipState,
  ImageCompressionResult,
  NameDateStampOptions,
  PortalPreset,
} from '../types/portal';
import { useTr } from '../i18n';

interface PhotoSignatureTabProps {
  selectedPresetId: string;
  onSelectPreset: (preset: PortalPreset) => void;
  onSelectCustom: () => void;
}

export function PhotoSignatureTab({
  selectedPresetId,
  onSelectPreset,
  onSelectCustom,
}: PhotoSignatureTabProps) {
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

  const faceGuide = useMemo(() => getFaceGuide(activePreset), [activePreset]);
  const [showFaceGuide, setShowFaceGuide] = useState(true);
  const [cropBox, setCropBox] = useState<{ width: number; height: number } | null>(null);

  // Source image state
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [flippedUrl, setFlippedUrl] = useState<string | null>(null);
  const [flippedImage, setFlippedImage] = useState<HTMLImageElement | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [ingestStatus, setIngestStatus] = useState<string | null>(null);
  const [heicConverted, setHeicConverted] = useState(false);

  // Crop, stamp & enhance controls
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [flip, setFlip] = useState<FlipState>({ horizontal: false, vertical: false });
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<CropAreaPixels | null>(null);
  const [flattenWhite, setFlattenWhite] = useState(true);
  const [signatureCleanup, setSignatureCleanup] = useState(false);
  const [signatureStrength, setSignatureStrength] = useState(65);
  const [allowPadding, setAllowPadding] = useState(true);
  const [stamp, setStamp] = useState<NameDateStampOptions>(createDefaultStampOptions);

  // Dynamically shrink cropper height aspect when Name & Date Stamp is active
  const stampRegion = useMemo(
    () => splitStampRegion(resolvedSpec.widthPx, resolvedSpec.heightPx, stamp),
    [resolvedSpec.widthPx, resolvedSpec.heightPx, stamp],
  );
  const aspect = stampRegion.aspect;

  // Output state
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<ImageCompressionResult | null>(null);
  /** Size in the original photo of the part that made the result, when it is too small */
  const [blurrySource, setBlurrySource] = useState<{ width: number; height: number } | null>(null);
  const [hasEmptyBorder, setHasEmptyBorder] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [processError, setProcessError] = useState<string | null>(null);
  const runIdRef = useRef(0);

  // Sync smart defaults when preset changes (including switching to Custom)
  useEffect(() => {
    if (activePreset) {
      setSignatureCleanup(Boolean(activePreset.defaultSignatureCleanup));
      if (activePreset.format === 'jpeg') {
        setFlattenWhite(true);
      }
    } else {
      setSignatureCleanup(false);
    }
    setCrop({ x: 0, y: 0 });
    setZoom(1);
  }, [activePreset?.id, selectedPresetId]); // eslint-disable-line react-hooks/exhaustive-deps

  // When switching format to JPG in custom mode, default flattenWhite ON
  useEffect(() => {
    if (resolvedSpec.format === 'jpeg') {
      setFlattenWhite(true);
    }
  }, [resolvedSpec.format]);

  // Revoke object URLs on unmount / replace
  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  useEffect(() => {
    return () => {
      if (flippedUrl) URL.revokeObjectURL(flippedUrl);
    };
  }, [flippedUrl]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Build flipped image source so react-easy-crop stays 100% coordinate-accurate
  useEffect(() => {
    let cancelled = false;
    if (!sourceImage || (!flip.horizontal && !flip.vertical)) {
      setFlippedUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setFlippedImage(null);
      return;
    }

    (async () => {
      const blob = await createFlippedImageBlob(sourceImage, flip);
      if (cancelled) return;
      const loaded = await loadImageElement(blob);
      if (cancelled) {
        if (loaded.objectUrl) URL.revokeObjectURL(loaded.objectUrl);
        return;
      }
      setFlippedUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return loaded.objectUrl;
      });
      setFlippedImage(loaded.image);
    })().catch(() => {
      // Ignore transient flip errors; keep current image
    });

    return () => {
      cancelled = true;
    };
  }, [sourceImage, flip.horizontal, flip.vertical]);

  const activeImage = flippedImage ?? sourceImage;
  const activeCropperUrl = flippedUrl ?? sourceUrl;

  const handleFiles = useCallback(async (files: File[]) => {
    const rawFile = files[0];
    if (!rawFile) return;

    setFileError(null);
    setIngestStatus(null);
    try {
      const normalized = await normalizeImageFile(rawFile, {
        onStatus: (msg) => setIngestStatus(msg),
      });
      const loaded = await loadImageElement(normalized.file);
      setSourceFile(rawFile);
      setHeicConverted(normalized.wasConverted);
      setSourceImage(loaded.image);
      setSourceUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return loaded.objectUrl;
      });
      setFlip({ horizontal: false, vertical: false });
      setRotation(0);
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setCroppedAreaPixels(null);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Unable to load image.');
    } finally {
      setIngestStatus(null);
    }
  }, []);

  const handleResetFile = () => {
    setSourceFile(null);
    setHeicConverted(false);
    setIngestStatus(null);
    setSourceImage(null);
    setSourceUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setFlippedImage(null);
    setFlippedUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setResult(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setCroppedAreaPixels(null);
    setFileError(null);
    setProcessError(null);
  };

  // onCropAreaChange (unlike onCropComplete) also fires when the crop is reset from
  // code, e.g. switching between presets with the same shape, so the exported file
  // always matches the box on screen.
  const handleCropAreaChange = useCallback((_area: Area, pixels: Area) => {
    // The cropper reports an empty area while its tab is hidden
    if (!(pixels.width > 0 && pixels.height > 0)) return;
    setCroppedAreaPixels((prev) =>
      prev &&
      prev.x === pixels.x &&
      prev.y === pixels.y &&
      prev.width === pixels.width &&
      prev.height === pixels.height
        ? prev
        : pixels,
    );
  }, []);

  // Debounced exact rendering + binary-search KB compression
  useEffect(() => {
    if (!activeImage) return;
    const currentRun = ++runIdRef.current;
    setIsProcessing(true);

    const timer = window.setTimeout(async () => {
      try {
        const cropped = renderCroppedCanvas(activeImage, croppedAreaPixels, {
          targetWidth: stampRegion.photoWidthPx,
          targetHeight: stampRegion.photoHeightPx,
          rotationDeg: rotation,
          flattenWhite: stamp.enabled ? true : flattenWhite,
          signatureCleanup,
          signatureStrength,
        });

        // White space around a signature is normal, but a photo has to fill its frame
        const isPhoto = resolvedSpec.role === 'photo' && !signatureCleanup;
        const isSideways = rotation % 180 !== 0;
        const pen = cropped.getContext('2d');
        const emptyBorder =
          isPhoto &&
          croppedAreaPixels !== null &&
          pen !== null &&
          hasVisibleBorder(
            findBorderGaps(croppedAreaPixels, {
              width: isSideways ? activeImage.naturalHeight : activeImage.naturalWidth,
              height: isSideways ? activeImage.naturalWidth : activeImage.naturalHeight,
            }),
            cropped.width,
            cropped.height,
            (x, y, w, h) => pen.getImageData(x, y, w, h).data,
          );

        const rendered = stamp.enabled
          ? applyNameDateStamp(cropped, resolvedSpec.heightPx, stamp)
          : cropped;

        const compressed = await compressCanvasToTarget(rendered, {
          format: resolvedSpec.format,
          dpi: resolvedSpec.dpi,
          minKB: resolvedSpec.minKB,
          maxKB: resolvedSpec.maxKB,
          allowPadding,
          embedDpiHeader: activePreset?.embedDpiHeader ?? true,
        });

        if (stamp.enabled) {
          cropped.width = 0;
          cropped.height = 0;
        }
        rendered.width = 0;
        rendered.height = 0;

        if (currentRun !== runIdRef.current) return;

        const nextUrl = URL.createObjectURL(compressed.blob);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
        setResult(compressed);
        setHasEmptyBorder(emptyBorder);
        const used = croppedAreaPixels && {
          width: Math.round(croppedAreaPixels.width),
          height: Math.round(croppedAreaPixels.height),
        };
        const target = { width: stampRegion.photoWidthPx, height: stampRegion.photoHeightPx };
        setBlurrySource(used && willLookBlurry(used, target) ? used : null);
        setProcessError(null);
      } catch (err) {
        if (currentRun !== runIdRef.current) return;
        console.error('Photo processing failed', err);
        setProcessError(
          'Could not create this file. Your browser may be low on memory. Try a smaller output size, close other tabs, or choose another image.',
        );
        // Never leave a file made with earlier settings downloadable
        setResult(null);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      } finally {
        if (currentRun === runIdRef.current) {
          setIsProcessing(false);
        }
      }
    }, 140);

    return () => window.clearTimeout(timer);
  }, [
    activeImage,
    croppedAreaPixels,
    rotation,
    flattenWhite,
    signatureCleanup,
    signatureStrength,
    allowPadding,
    resolvedSpec.widthPx,
    resolvedSpec.heightPx,
    resolvedSpec.dpi,
    resolvedSpec.minKB,
    resolvedSpec.maxKB,
    resolvedSpec.format,
    resolvedSpec.role,
    activePreset?.embedDpiHeader,
    stamp,
    stampRegion.photoWidthPx,
    stampRegion.photoHeightPx,
  ]);

  const outputFilename = buildImageFilename(resolvedSpec.filenameSlug, resolvedSpec.format);

  const handleDownload = () => {
    if (!result) return;
    triggerBlobDownload(result.blob, outputFilename);
  };

  const handleSwitchToJpg = () => {
    setCustomSpec({
      width: resolvedSpec.widthPx,
      height: resolvedSpec.heightPx,
      unit: 'px',
      dpi: resolvedSpec.dpi,
      minKB: resolvedSpec.minKB,
      maxKB: resolvedSpec.maxKB,
      format: 'jpeg',
    });
    setFlattenWhite(true);
    onSelectCustom();
  };

  // Derive clear status tone & message
  const statusMeta = useMemo(() => {
    if (!result) return null;
    const limitText = formatLimitLabel(resolvedSpec.minKB, resolvedSpec.maxKB);

    if (result.status === 'pass' && hasEmptyBorder) {
      return {
        tone: 'warn' as const,
        headline: 'Right size, but part of the photo is empty',
        detail:
          'Your picture does not fill the whole box, so the file has an empty border. Zoom in or drag the picture until it covers the box.',
      };
    }

    if (result.status === 'pass' && blurrySource) {
      const used = `${blurrySource.width}×${blurrySource.height}`;
      const made = `${result.widthPx}×${result.heightPx}`;
      return {
        tone: 'warn' as const,
        headline: 'Right size, but it will look blurry',
        detail:
          zoom > 1
            ? `Only ${used} px of your picture is used, stretched to ${made} px. Zoom out, or choose a larger, clearer picture.`
            : `Only ${used} px of your picture is used, stretched to ${made} px. Choose a larger, clearer picture.`,
      };
    }

    if (result.status === 'pass') {
      return {
        tone: 'pass' as const,
        headline: 'Ready to upload — matches portal limits',
        detail:
          result.paddedBytes > 0
            ? `The file was too light, so ${formatKB(result.paddedBytes)} of hidden data was added to reach ${resolvedSpec.minKB} KB. Your picture looks exactly the same.`
            : `Exact dimensions (${result.widthPx}×${result.heightPx} px) and file size within ${limitText}.`,
      };
    }

    if (result.status === 'under-min') {
      return {
        tone: 'warn' as const,
        headline: `Smaller than minimum ${resolvedSpec.minKB} KB`,
        detail:
          result.format === 'jpeg'
            ? 'Your picture is clear, but the file is too light. Turn on "Reach the minimum KB" below so the portal does not reject it.'
            : 'This PNG is lighter than the portal allows. Choose JPG so the app can reach the minimum KB.',
      };
    }

    if (result.status === 'png-over-max') {
      return {
        tone: 'fail' as const,
        headline: `PNG exceeds ${limitText} limit`,
        detail:
          'A PNG only gets lighter when the picture gets smaller. Switch to JPG to meet the KB limit, or choose a smaller width and height.',
      };
    }

    return {
      tone: 'fail' as const,
      headline: `Cannot fit under ${limitText} at ${result.widthPx}×${result.heightPx} px`,
      detail:
        'Even at the lowest quality, a picture this large is over the KB limit. Choose a smaller width and height, or raise Max KB.',
    };
  }, [result, hasEmptyBorder, blurrySource, zoom, resolvedSpec.minKB, resolvedSpec.maxKB]);

  const badges = useMemo(() => {
    if (!result) return [];
    const list: string[] = [];
    list.push(result.format === 'jpeg' ? 'JPG' : 'PNG');
    if (result.qualityUsed !== null) list.push(`Quality ${Math.round(result.qualityUsed * 100)}%`);
    if (signatureCleanup) list.push('Signature cleanup ON');
    if (stamp.enabled) list.push('Name & Date stamp');
    if (heicConverted) list.push('HEIC → JPG');
    if (result.paddedBytes > 0) list.push(`${result.paddedBytes.toLocaleString('en-US')} bytes of hidden data`);
    if (result.format === 'png' && !flattenWhite && !stamp.enabled) list.push('Transparent background kept');
    return list;
  }, [result, signatureCleanup, flattenWhite, stamp.enabled, heicConverted]);

  const hasBottomBar = Boolean(result && sourceFile);
  const barShareLabel = result && shareLabel([{ blob: result.blob, filename: outputFilename }]);

  return (
    <div className={hasBottomBar ? 'space-y-5 pb-20 sm:pb-4' : 'space-y-5'}>
      <PresetPicker
        selectedId={selectedPresetId}
        onSelectPreset={onSelectPreset}
        onSelectCustom={onSelectCustom}
      />

      {/* Custom Mode Controls */}
      {!activePreset && (
        <CustomSpecFields
          customSpec={customSpec}
          resolvedSpec={resolvedSpec}
          onChange={setCustomSpec}
        />
      )}

      {/* Selected Preset Note */}
      {activePreset && (activePreset.note || activePreset.source) && (
        <div className="flex items-start gap-2 rounded-xl border border-blue-200/80 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
          <div className="space-y-1">
            {activePreset.note && <p>{tr(activePreset.note)}</p>}
            {activePreset.source && (
              <p className="text-[11px] text-blue-800">
                <span>
                  {tr(
                    activePreset.source.notReadDirectly
                      ? `Checked only through search results on ${PRESETS_CHECKED_ON}, so please compare it with:`
                      : `Checked on ${PRESETS_CHECKED_ON}:`,
                  )}
                </span>{' '}
                <a
                  href={activePreset.source.url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold underline"
                >
                  {tr(activePreset.source.label)}
                </a>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Step 2: Upload or Interactive Editor */}
      {!activeCropperUrl ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">
            {tr('2. Upload Photo or Signature')}
          </h2>
          <DropZone
            accept={ACCEPTED_IMAGE_ACCEPT}
            title="Tap or drop your photo / signature here"
            subtitle="Processed instantly in your browser — iPhone HEIC converts locally"
            formatsLabel={SUPPORTED_IMAGE_LABEL}
            error={fileError}
            onFiles={handleFiles}
          />
          {ingestStatus && (
            <div className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" aria-hidden="true" />
              <span>{tr(ingestStatus)}</span>
            </div>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Interactive Cropper & Controls */}
          <section className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-7">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900">
                  {tr('2. Crop & Adjust')}
                </h2>
                <p className="truncate text-xs text-slate-500">
                  {stamp.enabled
                    ? tr(`Photo area ${stampRegion.photoWidthPx}×${stampRegion.photoHeightPx} px · Final ${resolvedSpec.widthPx}×${resolvedSpec.heightPx} px`)
                    : tr(`Locked to ${resolvedSpec.widthPx}×${resolvedSpec.heightPx} px`)}
                  {resolvedSpec.physicalLabel ? ` (${resolvedSpec.physicalLabel})` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetFile}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 max-sm:min-h-9 pointer-coarse:min-h-9"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                {tr('Change Image')}
              </button>
            </div>

            {/* Cropper stage */}
            <div className="relative h-72 w-full overflow-hidden bg-slate-900 sm:h-96">
              <Cropper
                image={activeCropperUrl}
                crop={crop}
                zoom={zoom}
                rotation={rotation}
                aspect={aspect}
                minZoom={0.5}
                maxZoom={5}
                restrictPosition={false}
                showGrid={true}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropAreaChange={handleCropAreaChange}
                onCropSizeChange={setCropBox}
                objectFit="contain"
              />
              {faceGuide && showFaceGuide && cropBox && (
                <FaceGuideOverlay guide={faceGuide} width={cropBox.width} height={cropBox.height} />
              )}
            </div>

            {/* Zoom / Rotate / Flip toolbar */}
            <div className="space-y-4 p-4 sm:p-5">
              {faceGuide && (
                <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
                  <div>
                    <span className="text-xs font-semibold text-slate-900">{tr('Show face guide')}</span>
                    <p className="text-[11px] text-slate-600">
                      {tr(`Zoom until the head, from hair to chin, ends between the two ovals: ${Math.round(faceGuide.min * 100)}–${Math.round(faceGuide.max * 100)}% of the photo height, eyes near the dotted line.`)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {faceGuide.isGeneral
                        ? tr('This is a general guide, as this portal gives no head size. It is not saved in your photo.')
                        : tr('It is only a guide and is not saved in your photo.')}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={showFaceGuide}
                    onChange={(e) => setShowFaceGuide(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded accent-blue-700"
                  />
                </label>
              )}

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label={tr('Zoom out')}
                  onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.15) * 100) / 100))}
                  className="flex items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50 max-sm:h-9 max-sm:w-9 pointer-coarse:h-9 pointer-coarse:w-9"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <input
                  type="range"
                  aria-label={tr('Zoom level')}
                  min={0.5}
                  max={5}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="pr-slider flex-1"
                />
                <button
                  type="button"
                  aria-label={tr('Zoom in')}
                  onClick={() => setZoom((z) => Math.min(5, Math.round((z + 0.15) * 100) / 100))}
                  className="flex items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50 max-sm:h-9 max-sm:w-9 pointer-coarse:h-9 pointer-coarse:w-9"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <span className="w-11 text-right text-xs font-medium tabular-nums text-slate-600">
                  {zoom.toFixed(1)}×
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r - 90 + 360) % 360)}
                  className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>-90°</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                >
                  <RotateCw className="h-4 w-4" aria-hidden="true" />
                  <span>+90°</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFlip((f) => ({ ...f, horizontal: !f.horizontal }))}
                  className={[
                    'flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-[11px] font-medium transition-colors',
                    flip.horizontal
                      ? 'border-blue-600 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100',
                  ].join(' ')}
                >
                  {/* Lucide names these by the mirror line, so a left-right flip is the vertical one */}
                  <CaretsToAxisDashedVertical className="h-4 w-4" aria-hidden="true" />
                  <span>{tr('Flip H')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFlip((f) => ({ ...f, vertical: !f.vertical }))}
                  className={[
                    'flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-[11px] font-medium transition-colors',
                    flip.vertical
                      ? 'border-blue-600 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100',
                  ].join(' ')}
                >
                  <CaretsToAxisDashedHorizontal className="h-4 w-4" aria-hidden="true" />
                  <span>{tr('Flip V')}</span>
                </button>
              </div>

              {/* Toggles */}
              <div className="space-y-2.5 border-t border-slate-100 pt-3.5">
                <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
                  <div>
                    <span className="text-xs font-semibold text-slate-900">
                      {tr('Make a transparent background white')}
                    </span>
                    <p className="text-[11px] text-slate-600">
                      {tr('Recommended for JPG so transparent PNG areas do not turn black.')}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={flattenWhite}
                    onChange={(e) => setFlattenWhite(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded accent-blue-700"
                  />
                </label>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
                  <label className="flex cursor-pointer items-start justify-between gap-3">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                        <Sparkles className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                        {tr('Signature Cleanup (Enhance)')}
                      </span>
                      <p className="text-[11px] text-slate-600">
                        {tr('For phone photos of signatures. Removes shadows, makes the paper white and the ink darker.')}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={signatureCleanup}
                      onChange={(e) => setSignatureCleanup(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded accent-blue-700"
                    />
                  </label>

                  {signatureCleanup && (
                    <div className="mt-3 flex items-center gap-3 border-t border-slate-200/70 pt-2.5">
                      <span className="text-[11px] font-medium text-slate-700">
                        {tr('Whiten strength')}
                      </span>
                      <input
                        type="range"
                        aria-label={tr('Signature cleanup strength')}
                        min={15}
                        max={95}
                        step={5}
                        value={signatureStrength}
                        onChange={(e) => setSignatureStrength(Number(e.target.value))}
                        className="pr-slider flex-1"
                      />
                      <span className="w-8 text-right text-[11px] font-semibold tabular-nums text-slate-700">
                        {signatureStrength}%
                      </span>
                    </div>
                  )}
                </div>

                <NameDateStampPanel
                  value={stamp}
                  outputWidthPx={resolvedSpec.widthPx}
                  outputHeightPx={resolvedSpec.heightPx}
                  isSignaturePreset={resolvedSpec.role === 'signature'}
                  onChange={setStamp}
                />

                {resolvedSpec.minKB !== null && resolvedSpec.minKB > 0 && resolvedSpec.format === 'jpeg' && (
                  <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
                    <div>
                      <span className="text-xs font-semibold text-slate-900">
                        {tr(`Reach the minimum KB (${resolvedSpec.minKB} KB)`)}
                      </span>
                      <p className="text-[11px] text-slate-600">
                        {tr('Adds hidden data only when the file is lighter than the portal allows. Your picture does not change.')}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={allowPadding}
                      onChange={(e) => setAllowPadding(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded accent-blue-700"
                    />
                  </label>
                )}
              </div>
            </div>
          </section>

          {/* Right: Live Output Preview & Compliance Card */}
          <section className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">{tr('3. Output Preview')}</h2>
                {isProcessing && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    {tr('Optimizing...')}
                  </span>
                )}
              </div>

              <div
                className={[
                  'flex min-h-44 items-center justify-center overflow-hidden rounded-xl border border-slate-200 p-4',
                  resolvedSpec.format === 'png' && !flattenWhite ? 'pr-checkerboard' : 'bg-slate-100',
                ].join(' ')}
              >
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={tr(`Processed preview for ${resolvedSpec.label}`)}
                    className="max-h-64 w-auto rounded-md shadow-sm ring-1 ring-slate-300/60"
                  />
                ) : processError ? (
                  <div
                    role="alert"
                    className="flex max-w-sm items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                    <span>{tr(processError)}</span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 text-xs text-slate-400">
                    <ImageIcon className="h-6 w-6" aria-hidden="true" />
                    <span>{tr('Generating exact preview...')}</span>
                  </div>
                )}
              </div>

              {sourceFile && (
                <p className="mt-2.5 text-center text-[11px] text-slate-500">
                  {tr('Original:')}{' '}
                  <span className="font-medium text-slate-700">{sourceFile.name}</span> ({formatKB(sourceFile.size)})
                </p>
              )}
            </div>

            {result && statusMeta && (
              <StatusCard
                downloadDisabled={isProcessing}
                blob={result.blob}
                tone={statusMeta.tone}
                headline={statusMeta.headline}
                detail={statusMeta.detail}
                filename={outputFilename}
                onDownload={handleDownload}
                finalBytes={result.bytes}
                badges={badges}
                extraAction={
                  result.status === 'png-over-max' ? (
                    <button
                      type="button"
                      onClick={handleSwitchToJpg}
                      className="inline-flex shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-white px-4 py-3 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                    >
                      {tr('Switch to JPG')}
                    </button>
                  ) : undefined
                }
                metrics={[
                  {
                    label: 'Dimensions',
                    value: `${result.widthPx}×${result.heightPx}`,
                    sublabel: resolvedSpec.physicalLabel ?? 'Exact pixels',
                  },
                  {
                    label: 'File Size',
                    value: formatKB(result.bytes),
                    sublabel: `Limit: ${formatLimitLabel(resolvedSpec.minKB, resolvedSpec.maxKB)}`,
                  },
                  {
                    label: 'Format',
                    value: result.format === 'jpeg' ? 'JPG' : 'PNG',
                    sublabel: `${result.dpi} DPI`,
                  },
                ]}
              />
            )}
          </section>
        </div>
      )}

      {/* Mobile sticky bottom download bar */}
      {result && statusMeta && sourceFile && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-4px_16px_rgba(15,23,42,0.08)] backdrop-blur-sm sm:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p
                className={[
                  'text-xs font-bold',
                  statusMeta.tone === 'pass'
                    ? 'text-emerald-700'
                    : statusMeta.tone === 'warn'
                      ? 'text-amber-700'
                      : 'text-rose-700',
                ].join(' ')}
              >
                {tr(`${tr(statusMeta.tone === 'pass' ? 'READY' : statusMeta.tone === 'warn' ? 'REVIEW' : 'ADJUST')} • ${result.widthPx}×${result.heightPx} px`)}
              </p>
              <p className="truncate text-[11px] text-slate-600">
                {formatKB(result.bytes)} ({formatLimitLabel(resolvedSpec.minKB, resolvedSpec.maxKB)})
              </p>
            </div>
            {barShareLabel && (
              <button
                type="button"
                disabled={isProcessing}
                onClick={() =>
                  shareFiles([{ blob: result.blob, filename: outputFilename }], handleDownload)
                }
                aria-label={tr(barShareLabel)}
                className="ml-auto inline-flex shrink-0 items-center rounded-xl border border-blue-200 bg-white px-3 py-2.5 text-blue-700 active:bg-blue-50 disabled:opacity-40"
              >
                <Share className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleDownload}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs active:bg-blue-800 disabled:bg-slate-300"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {tr('Download')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
