import type { CropAreaPixels } from '../types/portal';

/** Share of the finished picture, per side, that the original photo does not cover. */
export interface BorderGaps {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Thinner than this is rounding, or too small to notice. */
const VISIBLE_GAP = 0.01;
/** Paper and studio backgrounds this light blend into a white border. */
const NEARLY_WHITE = 235;
const VISIBLE_EDGE = 0.05;

export function findBorderGaps(
  crop: CropAreaPixels,
  picture: { width: number; height: number },
): BorderGaps {
  const share = (gap: number, side: number) => Math.min(1, Math.max(0, gap / Math.max(1, side)));
  return {
    left: share(-crop.x, crop.width),
    top: share(-crop.y, crop.height),
    right: share(crop.x + crop.width - picture.width, crop.width),
    bottom: share(crop.y + crop.height - picture.height, crop.height),
  };
}

type ReadPixels = (x: number, y: number, width: number, height: number) => ArrayLike<number>;

/**
 * True when an empty border can be seen: there is a gap, and the photo next to it is
 * not white itself. Only the few lines beside the gaps are read, to stay light on phones.
 */
export function hasVisibleBorder(
  gaps: BorderGaps,
  width: number,
  height: number,
  read: ReadPixels,
): boolean {
  if (gaps.left + gaps.right >= 1 || gaps.top + gaps.bottom >= 1) return true;
  const x0 = Math.min(width - 1, Math.ceil(gaps.left * width));
  const y0 = Math.min(height - 1, Math.ceil(gaps.top * height));
  const x1 = Math.max(x0 + 1, Math.floor((1 - gaps.right) * width));
  const y1 = Math.max(y0 + 1, Math.floor((1 - gaps.bottom) * height));
  // Two pixels in, past the blended edge
  const column = (x: number) =>
    read(Math.min(x1 - 1, Math.max(x0, x)), y0, 1, y1 - y0);
  const row = (y: number) =>
    read(x0, Math.min(y1 - 1, Math.max(y0, y)), x1 - x0, 1);

  return (
    (gaps.left > VISIBLE_GAP && standsOut(column(x0 + 2))) ||
    (gaps.right > VISIBLE_GAP && standsOut(column(x1 - 3))) ||
    (gaps.top > VISIBLE_GAP && standsOut(row(y0 + 2))) ||
    (gaps.bottom > VISIBLE_GAP && standsOut(row(y1 - 3)))
  );
}

function standsOut(rgba: ArrayLike<number>): boolean {
  let marked = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const isBlank =
      rgba[i + 3] < 16 || Math.min(rgba[i], rgba[i + 1], rgba[i + 2]) >= NEARLY_WHITE;
    if (!isBlank) marked += 1;
  }
  return marked > (rgba.length / 4) * VISIBLE_EDGE;
}
