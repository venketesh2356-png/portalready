import { triggerBlobDownload } from './download';

const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const toFile = (blob: Blob, filename: string) => new File([blob], filename, { type: blob.type });

/**
 * The share button's text, or null where it would not help. On iPhones downloads
 * go to the Files app, and only the share menu can put a picture in Photos.
 */
export function shareLabel(blob: Blob, filename: string): 'Save to Photos or share' | 'Share' | null {
  if (typeof navigator.canShare !== 'function') return null;
  if (!window.matchMedia('(pointer: coarse)').matches) return null;
  if (!navigator.canShare({ files: [toFile(blob, filename)] })) return null;
  return isIos() && blob.type.startsWith('image/') ? 'Save to Photos or share' : 'Share';
}

/** Must run directly from a tap, or the browser refuses to open the share menu. */
export async function shareBlob(blob: Blob, filename: string): Promise<void> {
  try {
    await navigator.share({ files: [toFile(blob, filename)] });
  } catch (err) {
    // Closing the share menu is not a failure
    if (err instanceof DOMException && err.name === 'AbortError') return;
    console.warn('Sharing failed, so the file is downloaded instead', err);
    triggerBlobDownload(blob, filename);
  }
}
