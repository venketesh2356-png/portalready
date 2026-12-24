import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { PORTAL_PRESETS, isImagePreset, findPresetById } from '../../data/presets';
import {
  buildImageFilename,
  buildPdfFilename,
  computeSafeBounds,
  toPixels,
} from '../units';
import {
  inspectJpegSegments,
  isValidJpeg,
  padJpegWithComments,
  readJpegDpi,
  setJpegDpi,
} from '../jpegUtils';
import { A4_HEIGHT_PT, A4_WIDTH_PT, buildPdfFromJpegs, computePageLayout } from '../pdfCore';

// Valid minimal 1x1 white baseline JPEG (with JFIF APP0 header at 72 DPI)
const MINIMAL_JPEG_BASE64 =
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

function makeMinimalJpeg(): Uint8Array {
  const bin = atob(MINIMAL_JPEG_BASE64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

// Strip APP0 to simulate a JPEG without JFIF header
function stripApp0(jpeg: Uint8Array): Uint8Array {
  const { segments } = inspectJpegSegments(jpeg);
  const app0 = segments.find((s) => s.marker === 0xe0);
  if (!app0) return jpeg;
  const end = app0.offset + 2 + app0.length;
  const out = new Uint8Array(jpeg.length - (end - app0.offset));
  out.set(jpeg.subarray(0, app0.offset), 0);
  out.set(jpeg.subarray(end), app0.offset);
  return out;
}

describe('units', () => {
  it('converts px, mm, cm, and inches accurately across DPIs', () => {
    expect(toPixels(600, 'px', 300)).toBe(600);
    expect(toPixels(2, 'in', 300)).toBe(600);
    expect(toPixels(35, 'mm', 300)).toBe(413);
    expect(toPixels(45, 'mm', 300)).toBe(531);
    expect(toPixels(3.5, 'cm', 200)).toBe(276);
    expect(toPixels(4.5, 'cm', 200)).toBe(354);
  });

  it('computes dual-safe byte bounds (passes both 1000B and 1024B checks)', () => {
    const b1 = computeSafeBounds(20, 50);
    expect(b1.dualSafeApplied).toBe(true);
    expect(b1.minBytes).toBe(20 * 1024);
    expect(b1.maxBytes).toBe(50 * 1000);

    const b2 = computeSafeBounds(null, 240);
    expect(b2.minBytes).toBeNull();
    expect(b2.maxBytes).toBe(240 * 1000);

    // Impossible dual-safe range falls back cleanly to binary KB
    const tight = computeSafeBounds(20, 20);
    expect(tight.dualSafeApplied).toBe(false);
    expect(tight.maxBytes).toBe(20 * 1024);
    expect(tight.minBytes!).toBeLessThanOrEqual(tight.maxBytes);
  });

  it('builds clean download filenames', () => {
    expect(buildImageFilename('upsc-photo', 'jpeg')).toBe('upsc-photo-ready.jpg');
    expect(buildImageFilename('Custom Logo!', 'png')).toBe('custom-logo-ready.png');
    expect(buildPdfFilename('My Marksheet.pdf', 300)).toBe('my-marksheet-300kb-ready.pdf');
    expect(buildPdfFilename('scan.pdf', 1024)).toBe('scan-1mb-ready.pdf');
  });
});

describe('presets catalog', () => {
  it('has unique IDs, valid bounds, and non-empty labels', () => {
    const ids = new Set<string>();
    for (const preset of PORTAL_PRESETS) {
      expect(ids.has(preset.id)).toBe(false);
      ids.add(preset.id);
      expect(preset.label.trim().length).toBeGreaterThan(2);
      expect(preset.maxKB).toBeGreaterThan(0);
      if (isImagePreset(preset)) {
        expect(preset.width).toBeGreaterThan(0);
        expect(preset.height).toBeGreaterThan(0);
        expect(preset.dpi).toBeGreaterThanOrEqual(72);
        if (preset.minKB !== undefined) {
          expect(preset.minKB).toBeLessThanOrEqual(preset.maxKB);
        }
      }
    }
    expect(findPresetById('upsc-photo')?.kind).toBe('image');
    expect(findPresetById('epfo-pdf-300')?.kind).toBe('pdf');
    expect(findPresetById('us-visa-photo')?.kind).toBe('image');
  });
});

describe('jpegUtils', () => {
  it('patches JFIF APP0 DPI in place without changing byte length', () => {
    const jpeg = makeMinimalJpeg();
    expect(isValidJpeg(jpeg)).toBe(true);
    expect(readJpegDpi(jpeg)?.xDpi).toBe(72);

    const updated = setJpegDpi(jpeg, 300);
    expect(updated.length).toBe(jpeg.length);
    const dpi = readJpegDpi(updated);
    expect(dpi).toEqual({ xDpi: 300, yDpi: 300, units: 1 });
  });

  it('inserts a valid JFIF APP0 segment when missing', () => {
    const bare = stripApp0(makeMinimalJpeg());
    expect(readJpegDpi(bare)).toBeNull();

    const withDpi = setJpegDpi(bare, 600);
    expect(withDpi.length).toBe(bare.length + 18);
    expect(readJpegDpi(withDpi)).toEqual({ xDpi: 600, yDpi: 600, units: 1 });
    expect(inspectJpegSegments(withDpi).sosOffset).toBeGreaterThan(2);
  });

  it('pads safely with JPEG COM segments including multi-chunk (>64 KB) padding', () => {
    const jpeg = makeMinimalJpeg();

    // Small padding (10 KB target)
    const smallPad = padJpegWithComments(jpeg, 10240, 20000);
    expect(smallPad.bytes.length).toBe(10240);
    expect(smallPad.paddedBytes).toBe(10240 - jpeg.length);
    const smallSegs = inspectJpegSegments(smallPad.bytes);
    expect(smallSegs.segments.some((s) => s.marker === 0xfe)).toBe(true);
    expect(smallSegs.sosOffset).toBeGreaterThan(0);

    // Edge case: deficit just above single COM marker max (65537 -> forces split balancing)
    const targetMulti = jpeg.length + 65537;
    const multiPad = padJpegWithComments(jpeg, targetMulti, targetMulti + 100);
    expect(multiPad.bytes.length).toBe(targetMulti);
    const multiSegs = inspectJpegSegments(multiPad.bytes);
    const comSegs = multiSegs.segments.filter((s) => s.marker === 0xfe);
    expect(comSegs.length).toBe(2);
    expect(multiSegs.sosOffset).toBeGreaterThan(0);

    // Never exceeds maxAllowedBytes
    const capped = padJpegWithComments(jpeg, 50000, 2000);
    expect(capped.bytes.length).toBeLessThanOrEqual(2000);
  });
});

describe('pdfCore', () => {
  it('computes A4 auto-rotate, A4 portrait, and fit-to-image layouts', () => {
    const landscapeAuto = computePageLayout(1600, 900, { pageFit: 'a4-auto', marginPt: 16 });
    expect(landscapeAuto.pageWidthPt).toBeCloseTo(A4_HEIGHT_PT, 1);
    expect(landscapeAuto.pageHeightPt).toBeCloseTo(A4_WIDTH_PT, 1);

    const portraitFixed = computePageLayout(1600, 900, { pageFit: 'a4-portrait', marginPt: 16 });
    expect(portraitFixed.pageWidthPt).toBeCloseTo(A4_WIDTH_PT, 1);
    expect(portraitFixed.pageHeightPt).toBeCloseTo(A4_HEIGHT_PT, 1);

    const fit = computePageLayout(600, 800, { pageFit: 'fit-image' });
    expect(fit.drawX).toBe(0);
    expect(fit.drawY).toBe(0);
    expect(fit.pageWidthPt / fit.pageHeightPt).toBeCloseTo(600 / 800, 2);
  });

  it('assembles a valid multi-page PDF via pdf-lib with preserved page count', async () => {
    const jpeg = makeMinimalJpeg();
    const bytes = await buildPdfFromJpegs(
      [
        { jpegBytes: jpeg, width: 600, height: 800 },
        { jpegBytes: jpeg, width: 1200, height: 700 },
      ],
      { pageFit: 'a4-auto', marginPt: 16, title: 'Test Pack' },
    );

    expect(bytes.length).toBeGreaterThan(400);
    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getPageCount()).toBe(2);
    const p1 = loaded.getPage(0).getSize();
    const p2 = loaded.getPage(1).getSize();
    expect(p1.height).toBeGreaterThan(p1.width); // portrait
    expect(p2.width).toBeGreaterThan(p2.height); // landscape auto-rotated
  });
});
