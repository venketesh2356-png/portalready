import type { CustomImageSpec, DimensionUnit, ImagePreset, ResolvedImageSpec } from '../types/portal';

const MM_PER_INCH = 25.4;
const CM_PER_INCH = 2.54;
const MAX_IMAGE_EDGE_PX = 6000;

export function toPixels(value: number, unit: DimensionUnit, dpi: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const safeDpi = Number.isFinite(dpi) && dpi > 0 ? dpi : 200;
  switch (unit) {
    case 'px':
      return Math.max(1, Math.round(value));
    case 'mm':
      return Math.max(1, Math.round((value / MM_PER_INCH) * safeDpi));
    case 'cm':
      return Math.max(1, Math.round((value / CM_PER_INCH) * safeDpi));
    case 'in':
      return Math.max(1, Math.round(value * safeDpi));
  }
}

export function formatPhysicalLabel(
  width: number,
  height: number,
  unit: DimensionUnit,
  dpi: number,
): string | undefined {
  if (unit === 'px') return undefined;
  return `${width}×${height} ${unit} @ ${dpi} DPI`;
}

export function resolvePresetImageSpec(preset: ImagePreset): ResolvedImageSpec {
  return {
    id: preset.id,
    label: preset.label,
    filenameSlug: preset.filenameSlug,
    role: preset.role,
    widthPx: toPixels(preset.width, preset.unit, preset.dpi),
    heightPx: toPixels(preset.height, preset.unit, preset.dpi),
    dpi: preset.dpi,
    minKB: preset.minKB ?? null,
    maxKB: preset.maxKB,
    format: preset.format,
    physicalLabel: formatPhysicalLabel(preset.width, preset.height, preset.unit, preset.dpi),
    note: preset.note,
  };
}

/** Smallest and largest side a custom image may have, in the chosen unit. */
/** Limits of the custom size form */
export const MAX_IMAGE_KB = 20480;
export const CUSTOM_DPI_CHOICES: readonly number[] = [72, 96, 150, 200, 300, 600];

export function customSizeLimits(unit: DimensionUnit, dpi: number): { min: number; max: number } {
  if (unit === 'px') return { min: 1, max: MAX_IMAGE_EDGE_PX };
  const perInch = unit === 'mm' ? MM_PER_INCH : unit === 'cm' ? CM_PER_INCH : 1;
  return { min: 0.1, max: Math.floor((MAX_IMAGE_EDGE_PX / dpi) * perInch * 10) / 10 };
}

export function resolveCustomImageSpec(spec: CustomImageSpec): ResolvedImageSpec {
  // Physical sizes below 1 (e.g. 0.8 in) are valid; toPixels already guarantees 1 px
  const safeWidth = spec.width > 0 ? spec.width : 1;
  const safeHeight = spec.height > 0 ? spec.height : 1;
  const safeDpi = Math.max(36, Math.min(1200, Math.round(spec.dpi || 200)));
  const maxKB = Math.max(1, spec.maxKB || 100);
  const minKB = spec.minKB && spec.minKB > 0 ? Math.min(spec.minKB, maxKB) : null;

  return {
    id: 'custom',
    label: 'Custom Size',
    filenameSlug: 'custom-photo',
    role: 'photo',
    widthPx: Math.min(MAX_IMAGE_EDGE_PX, toPixels(safeWidth, spec.unit, safeDpi)),
    heightPx: Math.min(MAX_IMAGE_EDGE_PX, toPixels(safeHeight, spec.unit, safeDpi)),
    dpi: safeDpi,
    minKB,
    maxKB,
    format: spec.format,
    physicalLabel: formatPhysicalLabel(safeWidth, safeHeight, spec.unit, safeDpi),
  };
}

export interface SafeByteBounds {
  minBytes: number | null;
  maxBytes: number;
  /** True when the range satisfies BOTH 1 KB = 1000 B and 1 KB = 1024 B checks */
  dualSafeApplied: boolean;
}

/**
 * Computes conservative byte targets because government portals inconsistently
 * interpret "1 KB" as either 1000 bytes (decimal) or 1024 bytes (binary).
 * When mathematically feasible (minKB*1024 <= maxKB*1000), we target the stricter
 * intersection so outputs pass both validators.
 */
export function computeSafeBounds(minKB: number | null, maxKB: number): SafeByteBounds {
  const safeMaxKB = Math.max(1, maxKB);
  const maxDec = Math.floor(safeMaxKB * 1000);
  const maxBin = Math.floor(safeMaxKB * 1024);

  if (minKB === null || minKB <= 0) {
    return {
      minBytes: null,
      maxBytes: maxDec,
      dualSafeApplied: true,
    };
  }

  const minBin = Math.ceil(minKB * 1024);
  const minDec = Math.ceil(minKB * 1000);

  if (minBin <= maxDec) {
    return {
      minBytes: minBin,
      maxBytes: maxDec,
      dualSafeApplied: true,
    };
  }

  // Fallback for tight ranges (e.g., minKB === maxKB): use standard binary KiB (1024).
  return {
    minBytes: Math.min(minDec, maxBin),
    maxBytes: maxBin,
    dualSafeApplied: false,
  };
}

/** Formats bytes using binary KB (1024 B, standard in Windows & most govt portals). */
export function formatKB(bytes: number, decimals = 1): string {
  const kb = bytes / 1024;
  if (kb >= 1024) {
    return `${(kb / 1024).toFixed(2)} MB`;
  }
  return `${kb.toFixed(kb >= 100 ? 0 : decimals)} KB`;
}

export function formatExactBytes(bytes: number): string {
  return `${bytes.toLocaleString('en-US')} bytes`;
}

export function formatLimitLabel(minKB: number | null, maxKB: number): string {
  const maxLabel = maxKB >= 1024 && maxKB % 1024 === 0 ? `${maxKB / 1024} MB` : `${maxKB} KB`;
  if (minKB && minKB > 0) {
    return `${minKB}–${maxLabel}`;
  }
  return `≤ ${maxLabel}`;
}

export function buildImageFilename(slug: string, format: 'jpeg' | 'png'): string {
  const clean = slug
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const ext = format === 'png' ? 'png' : 'jpg';
  return `${clean || 'portal-image'}-ready.${ext}`;
}

export function buildBatchOutputFilename(
  index: number,
  originalName: string,
  format: 'jpeg' | 'png',
): string {
  const seq = String(index + 1).padStart(2, '0');
  const stem = originalName
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const ext = format === 'png' ? 'png' : 'jpg';
  return `${seq}-${stem || 'image'}-ready.${ext}`;
}

export function buildPdfFilename(baseName: string, targetKB: number): string {
  const clean = baseName
    .replace(/\.pdf$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const sizeTag = targetKB >= 1024 && targetKB % 1024 === 0 ? `${targetKB / 1024}mb` : `${targetKB}kb`;
  return `${clean || 'document'}-${sizeTag}-ready.pdf`;
}

export function calculateReductionPercent(originalBytes: number, finalBytes: number): number {
  if (!originalBytes || originalBytes <= 0) return 0;
  return Math.round(((originalBytes - finalBytes) / originalBytes) * 100);
}
