import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import {
  computeStampStripHeight,
  fitStampLayout,
  formatStampDate,
  splitStampRegion,
  wrapTextToTwoLines,
} from '../stampRenderer';
import {
  hasHeicMagicBytes,
  isHeicFile,
  isSupportedImageFile,
  normalizeImageFile,
} from '../../utils/normalizeImageFile';
import { buildBatchOutputFilename } from '../units';
import { createBatchZipBlob } from '../batchEngine';
import { unfilterFlateImageBytes } from '../pdfSmartOptimize';
import type { BatchQueueItem, NameDateStampOptions } from '../../types/portal';

// Realistic uppercase bold sans-serif width approximation (~0.66 em per char)
const approxMeasure = (text: string, fontPx: number): number => text.length * fontPx * 0.66;

describe('stampRenderer', () => {
  it('formats dates across DD-MM-YYYY, DD/MM/YYYY, and DD MMM YYYY with optional DOP prefix', () => {
    expect(formatStampDate('2026-12-23', 'DD-MM-YYYY', true)).toBe('DOP: 23-12-2026');
    expect(formatStampDate('2026-12-23', 'DD/MM/YYYY', false)).toBe('23/12/2026');
    expect(formatStampDate('2026-01-05', 'DD MMM YYYY', true)).toBe('DOP: 05 JAN 2026');
  });

  it('preserves exact total height and adjusts cropper aspect ratio when stamp is enabled', () => {
    const opts: NameDateStampOptions = {
      enabled: true,
      fullName: 'Aarav Kumar',
      uppercase: true,
      dateIso: '2026-12-23',
      dateFormat: 'DD-MM-YYYY',
      includeDopPrefix: true,
      stripStyle: 'standard',
      showDivider: true,
    };

    const split = splitStampRegion(200, 230, opts);
    expect(split.photoHeightPx + split.stripHeightPx).toBe(230);
    expect(split.aspect).toBeCloseTo(200 / split.photoHeightPx, 4);
    expect(computeStampStripHeight(230, 'compact')).toBeLessThan(
      computeStampStripHeight(230, 'standard'),
    );
  });

  it('wraps and auto-fits a 28-character name inside a compact 200x230 px strip without clipping', () => {
    const longName = 'VENKATESWARA SUBRAMANIAN RAO'; // 28 chars
    const stripH = computeStampStripHeight(230, 'standard'); // 43 px
    const maxW = 200 - 16; // 184 px
    const availH = stripH - 1 - 8; // 34 px
    const layout = fitStampLayout(longName, 'DOP: 23-12-2026', maxW, availH, approxMeasure);

    expect(layout.nameLines.length).toBe(2);
    for (const line of layout.nameLines) {
      expect(approxMeasure(line, layout.nameFontPx)).toBeLessThanOrEqual(maxW);
    }
    expect(approxMeasure(layout.dateLine, layout.dateFontPx)).toBeLessThanOrEqual(maxW);

    const usedH =
      layout.nameLines.length * layout.nameFontPx +
      (layout.nameLines.length - 1) * layout.lineGapPx +
      layout.sectionGapPx +
      layout.dateFontPx;
    expect(usedH).toBeLessThanOrEqual(availH + 0.01);
  });

  it('handles unbroken long single tokens in wrapTextToTwoLines', () => {
    const [l1, l2] = wrapTextToTwoLines('ABCDEFGHIJKLMNOPQRSTUVWXYZAB', (s) => s.length * 10, 150);
    expect(l1.length).toBeGreaterThan(0);
    expect(l2.length).toBeGreaterThan(0);
    expect(l1 + l2).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZAB');
  });
});

describe('normalizeImageFile (HEIC/HEIF)', () => {
  it('detects HEIC/HEIF by MIME type, empty-MIME extension, and ISO BMFF magic bytes', () => {
    expect(isHeicFile({ name: 'IMG_1001.HEIC', type: '' })).toBe(true);
    expect(isHeicFile({ name: 'photo.heif', type: '' })).toBe(true);
    expect(isHeicFile({ name: 'upload', type: 'image/heic' })).toBe(true);
    expect(isHeicFile({ name: 'upload', type: 'image/heif' })).toBe(true);
    expect(isHeicFile({ name: 'portrait.jpg', type: 'image/jpeg' })).toBe(false);

    expect(isSupportedImageFile({ name: 'IMG_1.HEIC', type: '' })).toBe(true);
    expect(isSupportedImageFile({ name: 'doc.pdf', type: 'application/pdf' })).toBe(false);

    // Build synthetic ftyp + heic header
    const header = new Uint8Array([
      0x00, 0x00, 0x00, 0x18,
      0x66, 0x74, 0x79, 0x70, // "ftyp"
      0x68, 0x65, 0x69, 0x63, // "heic"
      0x00, 0x00, 0x00, 0x00,
    ]);
    expect(hasHeicMagicBytes(header)).toBe(true);
    expect(hasHeicMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(false);
  });

  it('passes standard JPG straight through and converts HEIC cleanly with status callback', async () => {
    const jpg = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'test.jpg', { type: 'image/jpeg' });
    const passThrough = await normalizeImageFile(jpg);
    expect(passThrough.wasConverted).toBe(false);
    expect(passThrough.file).toBe(jpg);

    const heic = new File([new Uint8Array([1, 2, 3])], 'IMG_2026.HEIC', { type: '' });
    const statuses: string[] = [];
    const converted = await normalizeImageFile(heic, {
      onStatus: (m) => statuses.push(m),
      converter: async () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' }),
    });
    expect(converted.wasConverted).toBe(true);
    expect(converted.file.name).toBe('IMG_2026.jpg');
    expect(converted.file.type).toBe('image/jpeg');
    expect(statuses[0]).toMatch(/converting iphone heic/i);
  });

  it('throws friendly errors when HEIC auto-convert is off or decode fails', async () => {
    const heic = new File([new Uint8Array([1, 2, 3])], 'broken.heic', { type: 'image/heic' });
    await expect(normalizeImageFile(heic, { autoConvertHeic: false })).rejects.toThrow(
      /Auto-convert HEIC/i,
    );
    await expect(
      normalizeImageFile(heic, {
        converter: async () => {
          throw new Error('corrupt libheif stream');
        },
      }),
    ).rejects.toThrow(/corrupted or use an unsupported variant/i);
  });
});

describe('batch helpers', () => {
  it('builds zero-padded clean output filenames', () => {
    expect(buildBatchOutputFilename(0, 'My Photo.PNG', 'jpeg')).toBe('01-my-photo-ready.jpg');
    expect(buildBatchOutputFilename(9, 'Scan_ID 2.heic', 'png')).toBe('10-scan-id-2-ready.png');
  });

  it('packages only passed files into a valid ZIP archive via JSZip', async () => {
    const blobA = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/jpeg' });
    const blobB = new Blob([new Uint8Array([5, 6, 7, 8])], { type: 'image/jpeg' });
    const mockFile = new File([new Uint8Array([0])], 'a.jpg', { type: 'image/jpeg' });

    const items: BatchQueueItem[] = [
      {
        id: '1',
        file: mockFile,
        originalName: 'a.jpg',
        originalBytes: 100,
        outputFilename: '01-a-ready.jpg',
        status: 'pass',
        wasHeicConverted: false,
        previewUrl: null,
        result: {
          blob: blobA,
          bytes: 4,
          widthPx: 200,
          heightPx: 230,
          dpi: 200,
          format: 'jpeg',
          qualityUsed: 0.9,
          status: 'pass',
          paddedBytes: 0,
          minBytesChecked: null,
          maxBytesChecked: 50000,
          dualSafeApplied: true,
        },
        error: null,
      },
      {
        id: '2',
        file: mockFile,
        originalName: 'b.jpg',
        originalBytes: 100,
        outputFilename: '02-b-ready.jpg',
        status: 'error',
        wasHeicConverted: false,
        previewUrl: null,
        result: null,
        error: 'failed',
      },
      {
        id: '3',
        file: mockFile,
        originalName: 'c.jpg',
        originalBytes: 100,
        outputFilename: '03-c-ready.jpg',
        status: 'pass',
        wasHeicConverted: true,
        previewUrl: null,
        result: {
          blob: blobB,
          bytes: 4,
          widthPx: 200,
          heightPx: 230,
          dpi: 200,
          format: 'jpeg',
          qualityUsed: 0.85,
          status: 'pass',
          paddedBytes: 0,
          minBytesChecked: null,
          maxBytesChecked: 50000,
          dualSafeApplied: true,
        },
        error: null,
      },
    ];

    const { blob, fileCount } = await createBatchZipBlob(items);
    expect(fileCount).toBe(2);

    const parsed = await JSZip.loadAsync(await blob.arrayBuffer());
    const names = Object.keys(parsed.files).sort();
    expect(names).toEqual(['01-a-ready.jpg', '03-c-ready.jpg']);
    expect((await parsed.file('01-a-ready.jpg')!.async('uint8array')).length).toBe(4);
  });
});

describe('pdfSmartOptimize predictor unfiltering', () => {
  it('decodes TIFF Predictor 2 and PNG Predictor 12 (Sub/Up/Avg/Paeth) rows accurately', () => {
    // 2x2 grayscale pixels: row0 = [10, 30], row1 = [15, 40]
    // TIFF Predictor 2: row0 = [10, 20], row1 = [15, 25]
    const tiff = new Uint8Array([10, 20, 15, 25]);
    expect([...unfilterFlateImageBytes(tiff, 2, 2, 1, 2)!]).toEqual([10, 30, 15, 40]);

    // PNG Predictor 12: filter 1 (Sub) on row0, filter 2 (Up) on row1
    // row0: [1, 10, 20] -> [10, 30]
    // row1: [2, 5, 10]  -> [15, 40]
    const pngSubUp = new Uint8Array([1, 10, 20, 2, 5, 10]);
    expect([...unfilterFlateImageBytes(pngSubUp, 2, 2, 1, 12)!]).toEqual([10, 30, 15, 40]);

    // PNG Predictor 12: filter 0 (None) on row0, filter 3 (Avg) on row1
    // row1 avg for x=0: floor((0+10)/2)=5 -> 15-5=10; x=1: floor((15+30)/2)=22 -> 40-22=18
    const pngAvg = new Uint8Array([0, 10, 30, 3, 10, 18]);
    expect([...unfilterFlateImageBytes(pngAvg, 2, 2, 1, 12)!]).toEqual([10, 30, 15, 40]);

    // PNG Predictor 12: filter 0 on row0, filter 4 (Paeth) on row1
    // x=0: left=0, up=10, upLeft=0 -> paeth=10 -> raw=5 (15-10)
    // x=1: left=15, up=30, upLeft=10 -> p=35, pa=20, pb=5, pc=25 -> paeth=30 -> raw=10 (40-30)
    const pngPaeth = new Uint8Array([0, 10, 30, 4, 5, 10]);
    expect([...unfilterFlateImageBytes(pngPaeth, 2, 2, 1, 12)!]).toEqual([10, 30, 15, 40]);

    // Rejects mismatched buffer length cleanly
    expect(unfilterFlateImageBytes(new Uint8Array([1, 2, 3]), 2, 2, 1, 12)).toBeNull();
  });
});
