const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export interface ShareItem {
  blob: Blob;
  filename: string;
}

const toFiles = (items: ShareItem[]) =>
  items.map(({ blob, filename }) => new File([blob], filename, { type: blob.type }));

/**
 * The share button's text, or null where it would not help. On iPhones downloads
 * go to the Files app, and only the share menu can put a picture in Photos.
 */
export function shareLabel(items: ShareItem[]): 'Save to Photos or share' | 'Share' | null {
  if (items.length === 0 || typeof navigator.canShare !== 'function') return null;
  if (!window.matchMedia('(pointer: coarse)').matches) return null;
  if (!navigator.canShare({ files: toFiles(items) })) return null;
  const arePictures = items.every(({ blob }) => blob.type.startsWith('image/'));
  return isIos() && arePictures ? 'Save to Photos or share' : 'Share';
}

/**
 * Must run directly from a tap, or the browser refuses to open the share menu.
 * If sharing fails, `download` saves the files the usual way.
 */
export async function shareFiles(items: ShareItem[], download: () => void): Promise<void> {
  try {
    await navigator.share({ files: toFiles(items) });
  } catch (err) {
    // Closing the share menu is not a failure
    if (err instanceof DOMException && err.name === 'AbortError') return;
    console.warn('Sharing failed, so the files are downloaded instead', err);
    download();
  }
}
