import { useEffect, useState } from 'react';
import type { CustomImageSpec, DimensionUnit } from '../types/portal';
import { CUSTOM_DPI_CHOICES, MAX_IMAGE_KB, customSizeLimits } from './units';

const PRESET_KEY = 'portalready-preset';
const CUSTOM_SIZE_KEY = 'portalready-custom-size';
const UNITS: readonly DimensionUnit[] = ['px', 'mm', 'cm', 'in'];

const DEFAULT_CUSTOM_SPEC: CustomImageSpec = {
  width: 350,
  height: 450,
  unit: 'px',
  dpi: 200,
  minKB: 20,
  maxKB: 100,
  format: 'jpeg',
};

// Private browsing can block storage; choices then last only for this visit
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // See read()
  }
}

export const loadLastPreset = () => read(PRESET_KEY);
export const saveLastPreset = (id: string) => write(PRESET_KEY, id);

/** Turns stored text back into a custom size, or null if any part is unusable. */
export function parseCustomSpec(text: string | null): CustomImageSpec | null {
  let v: Partial<CustomImageSpec> | null;
  try {
    v = JSON.parse(text ?? 'null') as Partial<CustomImageSpec> | null;
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object') return null;
  const within = (n: unknown, min: number, max: number): n is number =>
    typeof n === 'number' && n >= min && n <= max;
  const { width, height, unit, dpi, minKB, maxKB, format } = v;
  if (!unit || !UNITS.includes(unit)) return null;
  if (dpi === undefined || !CUSTOM_DPI_CHOICES.includes(dpi)) return null;
  const size = customSizeLimits(unit, dpi);
  if (!within(width, size.min, size.max) || !within(height, size.min, size.max)) return null;
  if (!within(maxKB, 1, MAX_IMAGE_KB)) return null;
  if (minKB !== null && !within(minKB, 0, MAX_IMAGE_KB)) return null;
  if (format !== 'jpeg' && format !== 'png') return null;
  return { width, height, unit, dpi, minKB, maxKB, format };
}

/** The custom size, starting from the one last used on this device. */
export function useCustomSpec() {
  const [initial] = useState(() => parseCustomSpec(read(CUSTOM_SIZE_KEY)) ?? DEFAULT_CUSTOM_SPEC);
  const [spec, setSpec] = useState<CustomImageSpec>(initial);
  useEffect(() => {
    if (spec !== initial) write(CUSTOM_SIZE_KEY, JSON.stringify(spec));
  }, [spec, initial]);
  return [spec, setSpec] as const;
}
