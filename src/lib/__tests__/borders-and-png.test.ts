import { describe, expect, it } from 'vitest';
import { findBorderGaps, hasVisibleBorder } from '../emptyBorder';
import { readPngDpi, setPngDpi } from '../pngUtils';

describe('empty border warning', () => {
  const picture = { width: 1000, height: 1000 };
  /** Answers every read with one colour */
  const filled = (...rgba: number[]) => (_x: number, _y: number, w: number, h: number) =>
    Array.from({ length: w * h }, () => rgba).flat();
  const dark = filled(40, 60, 90, 255);

  it('finds no gap when the box is inside the picture', () => {
    const gaps = findBorderGaps({ x: 0, y: 100, width: 1000, height: 900 }, picture);
    expect(gaps).toEqual({ left: 0, top: 0, right: 0, bottom: 0 });
    expect(hasVisibleBorder(gaps, 600, 600, dark)).toBe(false);
  });

  it('warns on every side the picture does not reach', () => {
    for (const [x, y] of [[-200, 0], [200, 0], [0, -200], [0, 200]]) {
      const gaps = findBorderGaps({ x, y, width: 1000, height: 1000 }, picture);
      expect(hasVisibleBorder(gaps, 600, 600, dark), `${x},${y}`).toBe(true);
    }
  });

  it('stays quiet about rounding and white backgrounds', () => {
    const rounding = findBorderGaps({ x: -1, y: -1, width: 1002, height: 1002 }, picture);
    expect(hasVisibleBorder(rounding, 600, 600, dark)).toBe(false);
    const zoomedOut = findBorderGaps({ x: -500, y: -500, width: 2000, height: 2000 }, picture);
    expect(hasVisibleBorder(zoomedOut, 600, 600, filled(250, 250, 248, 255))).toBe(false);
    expect(hasVisibleBorder(zoomedOut, 600, 600, dark)).toBe(true);
  });

  it('reads only pixels that exist, even in tiny files', () => {
    for (const size of [1, 2, 5, 40]) {
      const gaps = findBorderGaps({ x: -500, y: -500, width: 2000, height: 2000 }, picture);
      hasVisibleBorder(gaps, size, size, (x, y, w, h) => {
        expect(Math.min(x, y, w - 1, h - 1)).toBeGreaterThanOrEqual(0);
        expect(Math.max(x + w, y + h)).toBeLessThanOrEqual(size);
        return dark(x, y, w, h);
      });
    }
  });

  it('warns when the picture was dragged out of the box', () => {
    const gaps = findBorderGaps({ x: 3000, y: 0, width: 1000, height: 1000 }, picture);
    expect(hasVisibleBorder(gaps, 600, 600, dark)).toBe(true);
  });
});

describe('PNG DPI', () => {
  // A real 1×1 picture
  const pixel = Uint8Array.from(
    atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='),
    (c) => c.charCodeAt(0),
  );
  const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

  it.each([72, 96, 150, 200, 300, 600])('writes %i DPI once', async (dpi) => {
    const once = await bytesOf(await setPngDpi(new Blob([pixel]), dpi));
    expect(readPngDpi(once)).toBe(dpi);
    expect(once.length).toBe(pixel.length + 21);
    const again = await bytesOf(await setPngDpi(new Blob([once]), dpi));
    expect(again).toEqual(once);
  });

  it('uses the checksum other programs expect', async () => {
    const bytes = await bytesOf(await setPngDpi(new Blob([pixel]), 300));
    // pHYs for 11811 pixels per metre, as written by common image tools
    expect([...bytes.subarray(33, 54)]).toEqual([
      0, 0, 0, 9, 0x70, 0x48, 0x59, 0x73, 0, 0, 0x2e, 0x23, 0, 0, 0x2e, 0x23, 1, 0x78, 0xa5, 0x3f, 0x76,
    ]);
  });

  it('leaves anything that is not a complete PNG alone', async () => {
    for (const bytes of [new Uint8Array(0), pixel.slice(0, 40), new Uint8Array([1, 2, 3])]) {
      const blob = new Blob([bytes]);
      expect(await setPngDpi(blob, 300)).toBe(blob);
      expect(readPngDpi(bytes)).toBeNull();
    }
  });
});
