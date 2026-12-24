import { afterEach, describe, expect, it, vi } from 'vitest';
import { PDFArray, PDFDocument, PDFName, PDFRawStream, PDFRef } from 'pdf-lib';
import JSZip from 'jszip';
import { computeCropPlacement } from '../imageEngine';
import { inspectJpegSegments, readJpegDpi, setJpegDpi, stripJpegExif } from '../jpegUtils';
import { collectImageCandidates, replaceImageWithJpeg } from '../pdfSmartOptimize';
import { createDecoderFactory } from '../pdfImageDecoders';
import { createBatchZipBlob, resetBatchForRun } from '../batchEngine';
import type { BatchQueueItem } from '../../types/portal';

describe('crop placement never stretches the photo', () => {
  const photo = { w: 900, h: 1200 };

  it('keeps photo and box proportions when zoomed out past the photo', () => {
    const p = computeCropPlacement({ x: -450, y: -300, width: 1800, height: 1800 }, photo.w, photo.h);
    expect(p.canvasWidth).toBe(p.canvasHeight);
    expect(p.drawWidth / p.drawHeight).toBeCloseTo(photo.w / photo.h, 6);
    // Photo stays centred in the box
    expect(p.drawX).toBeCloseTo((p.canvasWidth - p.drawWidth) / 2, 6);
    expect(p.drawY).toBeCloseTo((p.canvasHeight - p.drawHeight) / 2, 6);
  });

  it('keeps the full box size when dragged beyond any edge', () => {
    for (const x of [-375, 375]) {
      const p = computeCropPlacement({ x, y: 150, width: 900, height: 900 }, photo.w, photo.h);
      expect([p.canvasWidth, p.canvasHeight]).toEqual([900, 900]);
      expect(p.drawX).toBe(-x);
      expect([p.drawWidth, p.drawHeight]).toEqual([photo.w, photo.h]);
    }
  });

  it('caps the canvas area for zoomed-out large photos without changing shape', () => {
    const p = computeCropPlacement({ x: -3000, y: -4000, width: 12000, height: 16000 }, 6000, 8000, 1, 16e6);
    expect(p.canvasWidth * p.canvasHeight).toBeLessThanOrEqual(16e6 * 1.001);
    expect(p.canvasWidth / p.canvasHeight).toBeCloseTo(0.75, 3);
    expect(p.drawWidth / p.drawHeight).toBeCloseTo(0.75, 6);
  });
});

describe('setJpegDpi on a file made by Safari', () => {
  it('leaves no second, conflicting DPI behind', () => {
    const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
    const app0 = [0xff, 0xe0, 0, 16, ...text('JFIF'), 0, 1, 1, 1, 0, 72, 0, 72, 0, 0];
    const exif = [0xff, 0xe1, 0, 10, ...text('Exif'), 0, 0, 72, 0];
    const image = [0xff, 0xdb, 0, 3, 7, 0xff, 0xda, 1, 2, 3, 0xff, 0xd9];
    const out = setJpegDpi(new Uint8Array([0xff, 0xd8, ...app0, ...exif, ...image]), 600);
    expect(inspectJpegSegments(out).segments.map((s) => s.marker)).toEqual([0xe0, 0xdb]);
    expect(readJpegDpi(out)).toEqual({ xDpi: 600, yDpi: 600, units: 1 });
    expect([...out.slice(-image.length)]).toEqual(image);
  });
});

describe('stripJpegExif', () => {
  it('removes only APP1 segments, including ones preceded by fill bytes', () => {
    const app0 = [0xff, 0xe0, 0x00, 0x04, 1, 2];
    const app1 = [0xff, 0xe1, 0x00, 0x05, 9, 9, 9];
    const paddedApp1 = [0xff, 0xff, 0xe1, 0x00, 0x03, 9];
    const rest = [0xff, 0xda, 0x00, 0x02, 0xff, 0xd9];
    const out = stripJpegExif(new Uint8Array([0xff, 0xd8, ...app0, ...app1, ...paddedApp1, ...rest]));
    expect([...out]).toEqual([0xff, 0xd8, ...app0, ...rest]);
    expect(inspectJpegSegments(out).segments.map((s) => s.marker)).toEqual([0xe0]);
  });
});

describe('Smart Mode image replacement', () => {
  async function docWithImage(extra: Record<string, unknown>, colorSpace = 'DeviceRGB') {
    const doc = await PDFDocument.create();
    doc.addPage();
    const base = {
      Type: 'XObject', Subtype: 'Image', Width: 400, Height: 400, BitsPerComponent: 8, Filter: 'FlateDecode',
    };
    const pixels = new Uint8Array(20_000);
    const add = (dict: Record<string, unknown>) =>
      doc.context.register(PDFRawStream.of(doc.context.obj(dict as Record<string, string>), pixels));
    const mask = add({ ...base, ColorSpace: 'DeviceGray' });
    const image = add({ ...base, ColorSpace: colorSpace, ...extra, ...(extra.SMask ? { SMask: mask } : {}) });
    return { doc, mask, image };
  }
  const dictOf = (doc: PDFDocument, ref: PDFRef) => (doc.context.lookup(ref) as PDFRawStream).dict;

  it('never treats a transparency mask as a photo to recompress', async () => {
    const { doc, mask, image } = await docWithImage({ SMask: true });
    const refs = collectImageCandidates(doc).candidates.map((c) => c.ref.toString());
    expect(refs).toContain(image.toString());
    expect(refs).not.toContain(mask.toString());
  });

  it('keeps the mask, layer and inverted colour mapping, and drops stale decode params', async () => {
    const { doc, mask, image } = await docWithImage({
      SMask: true, OC: 'Layer', Decode: [1, 0, 1, 0, 1, 0], DecodeParms: { Predictor: 15 },
    });
    const candidate = collectImageCandidates(doc).candidates.find((c) => c.ref === image)!;
    expect(candidate.decode).toEqual([1, 0]);
    expect(replaceImageWithJpeg(doc, candidate, new Uint8Array([1, 2, 3]), 200, 200)).toBe(true);

    const dict = dictOf(doc, image);
    expect(dict.get(PDFName.of('SMask'))).toBe(mask);
    expect(dict.has(PDFName.of('OC'))).toBe(true);
    expect(dict.has(PDFName.of('DecodeParms'))).toBe(false);
    expect((dict.lookup(PDFName.of('Decode')) as PDFArray).toString()).toBe('[ 1 0 1 0 1 0 ]');
    expect(dict.get(PDFName.of('Width'))?.toString()).toBe('200');
  });

  it('expands a gray inverted mapping to RGB and ignores the default mapping', async () => {
    const gray = await docWithImage({ Decode: [1, 0] }, 'DeviceGray');
    const g = collectImageCandidates(gray.doc).candidates.find((c) => c.ref === gray.image)!;
    replaceImageWithJpeg(gray.doc, g, new Uint8Array([1]), 10, 10);
    expect(dictOf(gray.doc, gray.image).get(PDFName.of('Decode'))?.toString()).toBe('[ 1 0 1 0 1 0 ]');

    const normal = await docWithImage({ Decode: [0, 1, 0, 1, 0, 1] });
    expect(collectImageCandidates(normal.doc).candidates.find((c) => c.ref === normal.image)!.decode).toBeNull();
  });

  it('leaves images with a mixed per-channel mapping untouched', async () => {
    const { doc, image } = await docWithImage({ Decode: [1, 0, 0, 1, 0, 1] });
    expect(collectImageCandidates(doc).candidates.some((c) => c.ref === image)).toBe(false);
  });
});

describe('scan decoders', () => {
  afterEach(() => vi.unstubAllGlobals());
  const WASM = new Uint8Array([0, 0x61, 0x73, 0x6d, 1]);

  it('serves both bundled decoders', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(WASM)));
    const onError = vi.fn();
    const factory = new (createDecoderFactory(onError))();
    for (const filename of ['jbig2.wasm', 'openjpeg.wasm']) {
      expect([...(await factory.fetch({ kind: 'wasmUrl', filename }))]).toEqual([...WASM]);
    }
    expect(onError).not.toHaveBeenCalled();
  });

  it('reports a failed or HTML response so pages are never silently blank', async () => {
    const onError = vi.fn();
    const factory = new (createDecoderFactory(onError))();
    for (const res of [new Response('gone', { status: 404 }), new Response('<!doctype html>')]) {
      vi.stubGlobal('fetch', vi.fn(async () => res));
      await expect(factory.fetch({ kind: 'wasmUrl', filename: 'jbig2.wasm' })).rejects.toThrow();
    }
    expect(onError).toHaveBeenCalledTimes(2);
  });
});

describe('batch re-run', () => {
  it('a run cancelled part-way only exports files made in that run', async () => {
    const made = (text: string) =>
      ({ blob: new Blob([text]), bytes: text.length, format: 'jpeg', status: 'pass' }) as BatchQueueItem['result'];
    const old: BatchQueueItem[] = ['a', 'b', 'c'].map((n) => ({
      id: n, file: new File(['x'], `${n}.jpg`), originalName: `${n}.jpg`, originalBytes: 1,
      outputFilename: `${n}-ready.jpg`, status: 'pass', wasHeicConverted: false,
      previewUrl: null, result: made('old'), error: null,
    }));

    const queue = resetBatchForRun(old);
    // Cancelled after the first file
    queue[0] = { ...queue[0], status: 'pass', result: made('new') };

    const { blob, fileCount } = await createBatchZipBlob(queue);
    expect(fileCount).toBe(1);
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    expect(await zip.file('a-ready.jpg')!.async('string')).toBe('new');
  });
});
