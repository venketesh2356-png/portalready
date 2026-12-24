import { loadEngine } from '../lib/offlineEngines';

export const ACCEPTED_IMAGE_EXTENSIONS = '.jpg,.jpeg,.png,.webp,.heic,.heif';
export const ACCEPTED_IMAGE_MIMES =
  'image/jpeg,image/png,image/webp,image/heic,image/heif';
export const ACCEPTED_IMAGE_ACCEPT = `${ACCEPTED_IMAGE_EXTENSIONS},${ACCEPTED_IMAGE_MIMES}`;

export const SUPPORTED_IMAGE_LABEL = 'JPG, PNG, WebP or HEIC';

const HEIC_MIME_PATTERN = /^image\/hei[cf](-sequence)?$/i;
const HEIC_EXT_PATTERN = /\.hei[cf]$/i;
const STANDARD_IMAGE_MIME_PATTERN = /^image\/(jpeg|jpg|png|webp)$/i;
const STANDARD_IMAGE_EXT_PATTERN = /\.(jpe?g|png|webp)$/i;

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1']);

/** Checks ISO BMFF `ftyp` header brands for HEIC/HEIF containers. */
export function hasHeicMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  // bytes 4..7 must be ASCII "ftyp"
  if (bytes[4] !== 0x66 || bytes[5] !== 0x74 || bytes[6] !== 0x79 || bytes[7] !== 0x70) {
    return false;
  }
  const majorBrand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();
  if (HEIC_BRANDS.has(majorBrand)) return true;

  // Also scan compatible brands within first 64 bytes
  const limit = Math.min(bytes.length - 4, 64);
  for (let offset = 16; offset <= limit; offset += 4) {
    const brand = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3],
    ).toLowerCase();
    if (HEIC_BRANDS.has(brand)) return true;
  }
  return false;
}

/**
 * Detects HEIC/HEIF by MIME type or filename extension (crucial when
 * browsers/OS report an empty MIME type for .heic files).
 */
export function isHeicFile(file: Pick<File, 'name' | 'type'>): boolean {
  return HEIC_MIME_PATTERN.test(file.type || '') || HEIC_EXT_PATTERN.test(file.name || '');
}

/** Validates whether a file is a supported JPG, PNG, WebP, or HEIC/HEIF image. */
export function isSupportedImageFile(file: Pick<File, 'name' | 'type'>): boolean {
  if (isHeicFile(file)) return true;
  if (STANDARD_IMAGE_MIME_PATTERN.test(file.type || '')) return true;
  return STANDARD_IMAGE_EXT_PATTERN.test(file.name || '');
}

function replaceExtensionWithJpg(filename: string): string {
  if (!filename) return 'converted-photo.jpg';
  if (HEIC_EXT_PATTERN.test(filename)) {
    return filename.replace(HEIC_EXT_PATTERN, '.jpg');
  }
  return `${filename}.jpg`;
}

export interface NormalizeImageOptions {
  autoConvertHeic?: boolean;
  onStatus?: (message: string) => void;
  /** Injectable converter for unit testing without loading WASM */
  converter?: (blob: Blob) => Promise<Blob>;
}

export interface NormalizedImageResult {
  file: File;
  wasConverted: boolean;
  originalName: string;
  originalBytes: number;
}

/** The converter itself could not be downloaded, so the photo is not at fault. */
export class HeicConverterUnavailableError extends Error {
  constructor() {
    super(
      'Could not load the iPhone photo (HEIC) converter. Check your internet connection, reload the page and try again. After its first use it also works offline.',
    );
    this.name = 'HeicConverterUnavailableError';
  }
}

async function convertHeicToJpeg(file: File): Promise<Blob> {
  // Lazy-loaded CSP-safe decoder (zero initial bundle cost for non-iPhone users)
  const { heicTo } = await loadEngine('heic', () => import('heic-to/csp')).catch(
    (err: unknown) => {
      console.error('HEIC converter failed to load', err);
      throw new HeicConverterUnavailableError();
    },
  );
  return heicTo({ blob: file, type: 'image/jpeg', quality: 0.94 });
}

/**
 * Ingests any user-selected image file locally.
 * - Non-HEIC files pass straight through with zero extra bundle load.
 * - HEIC/HEIF files lazy-load `heic-to/csp` (CSP-safe, no unsafe-eval, libheif)
 *   only when actually encountered, converting to a high-quality JPEG File.
 */
export async function normalizeImageFile(
  file: File,
  options: NormalizeImageOptions = {},
): Promise<NormalizedImageResult> {
  const { autoConvertHeic = true, onStatus, converter } = options;

  let detectedHeic = isHeicFile(file);

  // If MIME & extension look empty/generic, check leading magic bytes safely
  if (!detectedHeic && !isSupportedImageFile(file) && file.size >= 12) {
    try {
      const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
      detectedHeic = hasHeicMagicBytes(head);
    } catch {
      // Fall through to unsupported error below
    }
  }

  if (!detectedHeic) {
    if (!isSupportedImageFile(file)) {
      throw new Error(
        `Unsupported file "${file.name}". Please select a JPG, PNG, WebP, or HEIC image.`,
      );
    }
    return {
      file,
      wasConverted: false,
      originalName: file.name,
      originalBytes: file.size,
    };
  }

  if (!autoConvertHeic) {
    throw new Error(
      `"${file.name}" is an iPhone HEIC photo. Enable "Auto-convert HEIC" or convert it to JPG/PNG first.`,
    );
  }

  onStatus?.('Converting iPhone HEIC photo locally...');

  try {
    let jpegBlob: Blob;
    if (converter) {
      jpegBlob = await converter(file);
    } else {
      jpegBlob = await convertHeicToJpeg(file);
    }

    const convertedFile = new File([jpegBlob], replaceExtensionWithJpg(file.name), {
      type: 'image/jpeg',
      lastModified: file.lastModified || Date.now(),
    });

    return {
      file: convertedFile,
      wasConverted: true,
      originalName: file.name,
      originalBytes: file.size,
    };
  } catch (err) {
    if (err instanceof HeicConverterUnavailableError) throw err;
    throw new Error(
      `Could not decode "${file.name}" locally. The HEIC/HEIF file may be corrupted or use an unsupported variant — please export it as JPG or PNG and try again.`,
    );
  }
}
