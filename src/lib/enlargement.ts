/** Stretching a picture beyond this makes the softness easy to see. */
const BLURRY_FROM = 1.5;

interface Size {
  width: number;
  height: number;
}

/** How many times larger the picked part of a photo becomes in the finished file. */
export function enlargementOf(source: Size, target: Size): number {
  return Math.max(
    target.width / Math.max(1, source.width),
    target.height / Math.max(1, source.height),
  );
}

export function willLookBlurry(source: Size, target: Size): boolean {
  return enlargementOf(source, target) > BLURRY_FROM;
}
