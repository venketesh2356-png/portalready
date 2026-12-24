/** The pdf.js operator codes this module needs (passed in so it stays testable). */
export interface TextOps {
  save: number;
  restore: number;
  paintFormXObjectBegin: number;
  paintFormXObjectEnd: number;
  setTextRenderingMode: number;
  showText: number;
}

/**
 * Counts drawn versus invisible letters on a page. Scanners add an invisible
 * text layer (PDF rendering mode 3) over the page photo for searching; what the
 * reader sees there is the photo, so it must not be described as sharp text.
 */
export function countTextVisibility(
  fnArray: ArrayLike<number>,
  argsArray: ArrayLike<unknown>,
  ops: TextOps,
): { visible: number; invisible: number } {
  let mode = 0;
  const stack: number[] = [];
  let visible = 0;
  let invisible = 0;

  for (let i = 0; i < fnArray.length; i++) {
    const args = argsArray[i] as unknown[] | null;
    switch (fnArray[i]) {
      case ops.save:
      case ops.paintFormXObjectBegin:
        stack.push(mode);
        break;
      case ops.restore:
      case ops.paintFormXObjectEnd:
        mode = stack.pop() ?? mode;
        break;
      case ops.setTextRenderingMode:
        mode = Number(args?.[0] ?? 0);
        break;
      case ops.showText: {
        const glyphs = (args?.[0] ?? []) as Array<{ unicode?: string } | number | null>;
        let count = 0;
        for (const g of glyphs) {
          if (g && typeof g === 'object' && g.unicode?.trim()) count += 1;
        }
        // 3 = invisible, 7 = clipping only
        if (mode === 3 || mode === 7) invisible += count;
        else visible += count;
        break;
      }
    }
  }
  return { visible, invisible };
}
