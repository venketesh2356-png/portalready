import { layoutFaceGuide, type ResolvedFaceGuide } from '../lib/faceGuide';

interface FaceGuideOverlayProps {
  guide: ResolvedFaceGuide;
  /** Size of the crop box on screen, which the cropper keeps centred */
  width: number;
  height: number;
}

/** Drawn over the cropper only; it is never part of the saved photo. */
export function FaceGuideOverlay({ guide, width, height }: FaceGuideOverlayProps) {
  const { smallest, largest, eyeY } = layoutFaceGuide(guide, width, height);
  const lines = (
    <>
      <ellipse {...largest} />
      <ellipse {...smallest} strokeDasharray="5 4" />
      <line x1={largest.cx - largest.rx} x2={largest.cx + largest.rx} y1={eyeY} y2={eyeY} strokeDasharray="2 4" />
    </>
  );

  return (
    <svg
      data-testid="face-guide"
      aria-hidden="true"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
      fill="none"
    >
      {/* Dark edge under a light line, so it shows on any photo */}
      <g stroke="#0f172a" strokeOpacity={0.55} strokeWidth={3.5}>
        {lines}
      </g>
      <g stroke="#fde047" strokeWidth={1.5}>
        {lines}
      </g>
    </svg>
  );
}
