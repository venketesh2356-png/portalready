export type WorkspaceTab = 'photo' | 'batch' | 'pdf' | 'images-to-pdf';

export type PresetCategory = 'indian-exams' | 'global-visa' | 'custom';

export type DimensionUnit = 'px' | 'mm' | 'cm' | 'in';

export type ImageOutputFormat = 'jpeg' | 'png';

export type PresetKind = 'image' | 'pdf';

export type ImageRole = 'photo' | 'signature';

/** The official page a preset's rules were checked against */
export interface PresetSource {
  label: string;
  url: string;
  /** The page could not be opened, so its rules come from search results that quote it */
  notReadDirectly?: boolean;
}

/** Head height (hair to chin) and eye level, as shares of the photo height */
export interface FaceGuide {
  min: number;
  max: number;
  /** Eye level measured from the bottom edge; the middle when unset */
  eyeLine?: number;
}

export interface BasePreset {
  id: string;
  label: string;
  shortLabel: string;
  category: Exclude<PresetCategory, 'custom'>;
  kind: PresetKind;
  tags: string[];
  description: string;
  note?: string;
  filenameSlug: string;
  source?: PresetSource;
}

export interface ImagePreset extends BasePreset {
  kind: 'image';
  role: ImageRole;
  width: number;
  height: number;
  unit: DimensionUnit;
  dpi: number;
  minKB?: number;
  maxKB: number;
  format: ImageOutputFormat;
  defaultSignatureCleanup?: boolean;
  embedDpiHeader?: boolean;
  /** Unset uses the general guide; null hides it because the portal crops for you */
  faceGuide?: FaceGuide | null;
  specBadge: string;
}

export interface PdfPreset extends BasePreset {
  kind: 'pdf';
  maxKB: number;
  defaultGrayscale?: boolean;
  specBadge: string;
}

export type PortalPreset = ImagePreset | PdfPreset;

export interface CustomImageSpec {
  width: number;
  height: number;
  unit: DimensionUnit;
  dpi: number;
  minKB: number | null;
  maxKB: number;
  format: ImageOutputFormat;
}

export interface ResolvedImageSpec {
  id: string;
  label: string;
  filenameSlug: string;
  role: ImageRole;
  widthPx: number;
  heightPx: number;
  dpi: number;
  minKB: number | null;
  maxKB: number;
  format: ImageOutputFormat;
  physicalLabel?: string;
  note?: string;
}

export interface FlipState {
  horizontal: boolean;
  vertical: boolean;
}

export interface CropAreaPixels {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type CompressionStatus = 'pass' | 'under-min' | 'over-max' | 'png-over-max';

export interface ImageCompressionResult {
  blob: Blob;
  bytes: number;
  widthPx: number;
  heightPx: number;
  dpi: number;
  format: ImageOutputFormat;
  qualityUsed: number | null;
  status: CompressionStatus;
  paddedBytes: number;
  minBytesChecked: number | null;
  maxBytesChecked: number;
  dualSafeApplied: boolean;
}

export type PdfPageFit = 'a4-auto' | 'a4-portrait' | 'fit-image';

export interface PdfProgress {
  stage: 'loading-engine' | 'preparing' | 'rendering' | 'optimizing' | 'assembling';
  currentPage: number;
  totalPages: number;
  dpi?: number;
  message: string;
}

export interface PdfSizeBreakdown {
  fontsBytes: number;
  imagesBytes: number;
  contentBytes: number;
  otherBytes: number;
  imagesBytesBefore: number;
  duplicatesRemoved: number;
  metadataStrippedBytes: number;
}

export interface PdfCompressionResult {
  blob: Blob;
  bytes: number;
  pageCount: number;
  finalDpi: number;
  finalQuality: number;
  previewDataUrl: string | null;
  previewCropDataUrl?: string | null;
  reachedTarget: boolean;
  lowReadabilityWarning: boolean;
  /** The KB limit this file was actually made for (labels must use this, not the live setting) */
  targetKB: number;
  targetMaxBytes: number;
  warnings: string[];
  originalBytes?: number;
  /** True when original vector text & fonts stayed untouched (infinite DPI) */
  preservedVectorText?: boolean;
  /** True when the kept text is an invisible search layer over scanned pictures */
  textIsOcrLayer?: boolean;
  engineUsed?: PdfCompressionMode;
  ghostscriptTier?: string;
  imagesOptimized?: number;
  imagesFound?: number;
  sizeBreakdown?: PdfSizeBreakdown;
}

export type PdfCompressionMode = 'smart' | 'deep' | 'raster';

export type DateStampFormat = 'DD-MM-YYYY' | 'DD/MM/YYYY' | 'DD MMM YYYY';

export type StampStripStyle = 'compact' | 'standard';

export interface NameDateStampOptions {
  enabled: boolean;
  fullName: string;
  uppercase: boolean;
  dateIso: string; // YYYY-MM-DD
  dateFormat: DateStampFormat;
  includeDopPrefix: boolean;
  stripStyle: StampStripStyle;
  showDivider: boolean;
}

export type ResizeFitStrategy = 'center-crop' | 'fit-pad';

export type BatchItemStatus =
  | 'pending'
  | 'converting'
  | 'processing'
  | 'pass'
  | 'warn'
  | 'fail'
  | 'error';

export interface BatchQueueItem {
  id: string;
  file: File;
  originalName: string;
  originalBytes: number;
  outputFilename: string;
  status: BatchItemStatus;
  wasHeicConverted: boolean;
  /** The original was too small for the chosen size */
  looksBlurry?: boolean;
  previewUrl: string | null;
  result: ImageCompressionResult | null;
  error: string | null;
}
