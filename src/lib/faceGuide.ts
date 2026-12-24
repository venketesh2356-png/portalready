import type { FaceGuide, ImagePreset } from '../types/portal';

/** Used when a portal gives no head size of its own */
export const GENERAL_FACE_GUIDE: FaceGuide = { min: 0.65, max: 0.8 };

/** Average width of a head, ears included, compared with its height */
const HEAD_WIDTH_RATIO = 0.74;

export interface ResolvedFaceGuide extends FaceGuide {
  isGeneral: boolean;
}

export function getFaceGuide(preset: ImagePreset | null): ResolvedFaceGuide | null {
  if (!preset || preset.role !== 'photo' || preset.faceGuide === null) return null;
  return preset.faceGuide
    ? { ...preset.faceGuide, isGeneral: false }
    : { ...GENERAL_FACE_GUIDE, isGeneral: true };
}

export interface GuideOval {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

/** Where to draw the ovals inside a crop box; eyes sit halfway up a head. */
export function layoutFaceGuide(
  guide: FaceGuide,
  width: number,
  height: number,
): { smallest: GuideOval; largest: GuideOval; eyeY: number } {
  const eyeY = height * (1 - (guide.eyeLine ?? 0.5));
  const oval = (share: number): GuideOval => {
    const ry = (height * share) / 2;
    return { cx: width / 2, cy: eyeY, rx: Math.min(width / 2, ry * HEAD_WIDTH_RATIO), ry };
  };
  return { smallest: oval(guide.min), largest: oval(guide.max), eyeY };
}
