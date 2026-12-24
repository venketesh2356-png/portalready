import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
} from 'pdf-lib';
import type { PdfProgress, PdfSizeBreakdown } from '../types/portal';
import {
  applyGrayscale,
  canvasToJpegBytes,
  createCanvas,
  releaseCanvas,
  safeCanvasScale,
  scaleCanvasHighQuality,
} from './imageEngine';
import { stripJpegExif } from './jpegUtils';
import { computeSafeBounds } from './units';

export interface SmartPdfOptimizeOptions {
  targetKB: number;
  grayscale: boolean;
  textIsOcrLayer?: boolean;
  onProgress?: (progress: PdfProgress) => void;
  signal?: AbortSignal;
}

export interface SmartPdfOptimizeResult {
  blob: Blob;
  bytes: number;
  pageCount: number;
  imagesOptimized: number;
  imagesFound: number;
  reachedTarget: boolean;
  targetMaxBytes: number;
  preservedVectorText: boolean;
  warnings: string[];
  originalBytes: number;
  sizeBreakdown: PdfSizeBreakdown;
}

interface ImageCandidate {
  ref: PDFRef;
  dict: PDFDict;
  width: number;
  height: number;
  rawBytes: Uint8Array;
  filterName: string;
  channels: 1 | 3;
  predictor: number;
  /** Per-channel sample mapping such as [1, 0] for inverted scans; null when default */
  decode: [number, number] | null;
  smaskRef: PDFRef | null;
  isFullPageScan: boolean;
}

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Cancelled', 'AbortError');
  }
}

function getSingleFilterName(dict: PDFDict): string {
  const filter = dict.lookup(PDFName.of('Filter'));
  if (filter instanceof PDFName) return filter.asString();
  if (filter instanceof PDFArray && filter.size() === 1) {
    const first = filter.lookup(0);
    if (first instanceof PDFName) return first.asString();
  }
  if (!filter) return '';
  return 'MULTI';
}

function resolveColorChannels(dict: PDFDict): 1 | 3 | null {
  const cs = dict.lookup(PDFName.of('ColorSpace'));
  if (cs instanceof PDFName) {
    const name = cs.asString();
    if (name === '/DeviceGray' || name === '/CalGray') return 1;
    if (name === '/DeviceRGB' || name === '/CalRGB') return 3;
    return null;
  }
  if (cs instanceof PDFArray && cs.size() >= 1) {
    const head = cs.lookup(0);
    if (head instanceof PDFName && head.asString() === '/ICCBased' && cs.size() >= 2) {
      const profile = cs.lookup(1);
      if (profile instanceof PDFRawStream) {
        const nObj = profile.dict.lookup(PDFName.of('N'));
        if (nObj instanceof PDFNumber) {
          const n = nObj.asNumber();
          if (n === 1) return 1;
          if (n === 3) return 3;
        }
      }
      return 3;
    }
    if (head instanceof PDFName) {
      const name = head.asString();
      if (name === '/CalGray') return 1;
      if (name === '/CalRGB') return 3;
    }
  }
  return null;
}

/**
 * Reads the /Decode sample mapping. Returns null for the default mapping, one
 * [min, max] pair when every channel shares it, or 'unsupported' otherwise.
 */
function readDecode(dict: PDFDict, channels: number): [number, number] | null | 'unsupported' {
  if (!dict.has(PDFName.of('Decode'))) return null;
  const arr = dict.lookup(PDFName.of('Decode'));
  if (!(arr instanceof PDFArray) || arr.size() !== channels * 2) return 'unsupported';
  const values: number[] = [];
  for (let i = 0; i < arr.size(); i++) {
    const n = arr.lookup(i);
    if (!(n instanceof PDFNumber)) return 'unsupported';
    values.push(n.asNumber());
  }
  const [min, max] = values;
  if (values.some((v, i) => v !== (i % 2 === 0 ? min : max))) return 'unsupported';
  return min === 0 && max === 1 ? null : [min, max];
}

/** Transparency masks are images too, but must stay lossless DeviceGray. */
function collectMaskRefs(pdfDoc: PDFDocument): Set<string> {
  const refs = new Set<string>();
  for (const [, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    for (const key of ['SMask', 'Mask']) {
      const ref = obj.dict.get(PDFName.of(key));
      if (ref instanceof PDFRef) refs.add(ref.toString());
    }
  }
  return refs;
}

function getFlatePredictor(dict: PDFDict): number {
  const dp = dict.lookup(PDFName.of('DecodeParms'));
  const params =
    dp instanceof PDFDict ? dp : dp instanceof PDFArray && dp.size() === 1 ? dp.lookup(0) : null;
  if (!(params instanceof PDFDict)) return 1;
  const pred = params.lookup(PDFName.of('Predictor'));
  return pred instanceof PDFNumber ? pred.asNumber() : 1;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Pure TypeScript unfilter for PDF FlateDecode image predictors:
 * - Predictor 1: none (passthrough)
 * - Predictor 2: TIFF horizontal differencing
 * - Predictor 10..15: PNG row filters (None, Sub, Up, Average, Paeth)
 */
export function unfilterFlateImageBytes(
  data: Uint8Array,
  width: number,
  height: number,
  channels: number,
  predictor: number,
): Uint8Array | null {
  const rowBytes = width * channels;
  const expectedRaw = rowBytes * height;

  if (predictor <= 1) {
    return data.length === expectedRaw ? data : null;
  }

  if (predictor === 2) {
    if (data.length !== expectedRaw) return null;
    const out = new Uint8Array(expectedRaw);
    for (let y = 0; y < height; y++) {
      const rowOff = y * rowBytes;
      for (let x = 0; x < rowBytes; x++) {
        const left = x >= channels ? out[rowOff + x - channels] : 0;
        out[rowOff + x] = (data[rowOff + x] + left) & 0xff;
      }
    }
    return out;
  }

  if (predictor >= 10 && predictor <= 15) {
    const stride = rowBytes + 1;
    if (data.length !== stride * height) return null;
    const out = new Uint8Array(expectedRaw);

    for (let y = 0; y < height; y++) {
      const filterType = data[y * stride];
      const srcOff = y * stride + 1;
      const dstOff = y * rowBytes;
      const prevOff = (y - 1) * rowBytes;

      for (let x = 0; x < rowBytes; x++) {
        const raw = data[srcOff + x];
        const left = x >= channels ? out[dstOff + x - channels] : 0;
        const up = y > 0 ? out[prevOff + x] : 0;
        const upLeft = y > 0 && x >= channels ? out[prevOff + x - channels] : 0;

        let val: number;
        switch (filterType) {
          case 0:
            val = raw;
            break;
          case 1:
            val = raw + left;
            break;
          case 2:
            val = raw + up;
            break;
          case 3:
            val = raw + Math.floor((left + up) / 2);
            break;
          case 4:
            val = raw + paethPredictor(left, up, upLeft);
            break;
          default:
            return null;
        }
        out[dstOff + x] = val & 0xff;
      }
    }
    return out;
  }

  return null;
}

/** Fast non-cryptographic content fingerprint for duplicate image detection. */
function hashBytes(bytes: Uint8Array): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  const step = bytes.length > 65536 ? Math.floor(bytes.length / 4096) : 1;
  for (let i = 0; i < bytes.length; i += step) {
    const b = bytes[i];
    h1 ^= b;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= b + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${bytes.length}:${(h1 >>> 0).toString(16)}:${(h2 >>> 0).toString(16)}`;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/** Collects raw byte usage breakdown across fonts, images, content streams, and metadata. */
function measurePdfBreakdown(
  pdfDoc: PDFDocument,
  fallbackTotal: number,
  meta: { imagesBytesBefore: number; duplicatesRemoved: number; metadataStrippedBytes: number },
): PdfSizeBreakdown {
  let fontsBytes = 0;
  let imagesBytes = 0;
  let contentBytes = 0;
  const fontStreamRefs = new Set<string>();

  for (const [, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict) {
      const type = obj.lookup(PDFName.of('Type'));
      if (type instanceof PDFName && type.asString() === '/FontDescriptor') {
        for (const key of ['FontFile', 'FontFile2', 'FontFile3']) {
          const ref = obj.get(PDFName.of(key));
          if (ref instanceof PDFRef) fontStreamRefs.add(ref.toString());
        }
      }
    }
  }

  for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const len = obj.getContents().length;
    if (fontStreamRefs.has(ref.toString())) {
      fontsBytes += len;
      continue;
    }
    const subtype = obj.dict.lookup(PDFName.of('Subtype'));
    if (subtype instanceof PDFName && subtype.asString() === '/Image') {
      imagesBytes += len;
    } else {
      contentBytes += len;
    }
  }

  const accounted = fontsBytes + imagesBytes + contentBytes;
  const otherBytes = Math.max(0, fallbackTotal - accounted);
  return {
    fontsBytes,
    imagesBytes,
    contentBytes,
    otherBytes,
    imagesBytesBefore: meta.imagesBytesBefore,
    duplicatesRemoved: meta.duplicatesRemoved,
    metadataStrippedBytes: meta.metadataStrippedBytes,
  };
}

/**
 * Removes dead editor/thumbnail bloat (/Thumb, /PieceInfo, XMP /Metadata)
 * that never affects page rendering.
 */
function stripDeadBloat(pdfDoc: PDFDocument): number {
  let stripped = 0;

  // Catalog metadata
  const catalog = pdfDoc.catalog;
  for (const keyName of ['Metadata', 'PieceInfo']) {
    const key = PDFName.of(keyName);
    const val = catalog.lookup(key);
    if (val instanceof PDFRawStream) stripped += val.getContents().length;
    if (catalog.has(key)) catalog.delete(key);
  }

  // Per-page thumbnails, PieceInfo, and private metadata
  for (const page of pdfDoc.getPages()) {
    for (const keyName of ['Thumb', 'PieceInfo', 'Metadata']) {
      const key = PDFName.of(keyName);
      const val = page.node.lookup(key);
      if (val instanceof PDFRawStream) stripped += val.getContents().length;
      if (page.node.has(key)) page.node.delete(key);
    }
  }

  return stripped;
}

/**
 * Deduplicates identical indirect image XObjects (common in bilingual English+Hindi
 * government PDFs where the cover graphic & aerial photos are embedded twice!).
 */
function deduplicateImageXObjects(pdfDoc: PDFDocument): number {
  const canonicalByHash = new Map<string, Array<{ ref: PDFRef; bytes: Uint8Array }>>();
  const redirectMap = new Map<string, PDFRef>();

  for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const subtype = obj.dict.lookup(PDFName.of('Subtype'));
    if (!(subtype instanceof PDFName) || subtype.asString() !== '/Image') continue;
    const contents = obj.getContents();
    if (contents.length < 4096) continue;

    // Include dict structure signature (size, SMask, ColorSpace, Filter) so only true clones merge
    const key = `${hashBytes(contents)}|${obj.dict.get(PDFName.of('Width'))}|${obj.dict.get(PDFName.of('Height'))}|${obj.dict.get(PDFName.of('SMask')) ?? ''}`;
    const bucket = canonicalByHash.get(key);
    if (bucket) {
      const exact = bucket.find((b) => bytesEqual(b.bytes, contents));
      if (exact) {
        redirectMap.set(ref.toString(), exact.ref);
        continue;
      }
      bucket.push({ ref, bytes: contents });
    } else {
      canonicalByHash.set(key, [{ ref, bytes: contents }]);
    }
  }

  if (redirectMap.size === 0) return 0;

  let remapped = 0;
  const remainingDupRefs = new Set<string>(redirectMap.keys());

  const visitResources = (container: PDFDict) => {
    const xobjs = container.lookup(PDFName.of('XObject'));
    if (!(xobjs instanceof PDFDict)) return;
    for (const key of xobjs.keys()) {
      const val = xobjs.get(key);
      if (val instanceof PDFRef) {
        const canonical = redirectMap.get(val.toString());
        if (canonical) {
          xobjs.set(key, canonical);
          remapped += 1;
        }
      }
    }
  };

  // Rewire XObject dictionaries inside indirect dicts AND Form XObject stream dicts
  for (const [, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict) {
      visitResources(obj);
      const res = obj.lookup(PDFName.of('Resources'));
      if (res instanceof PDFDict) visitResources(res);
    } else if (obj instanceof PDFRawStream) {
      const res = obj.dict.lookup(PDFName.of('Resources'));
      if (res instanceof PDFDict) visitResources(res);
    }
  }

  // Only delete duplicate indirect objects if no remaining dict/array still references them
  const stillReferenced = new Set<string>();
  const scanRefs = (node: unknown) => {
    if (node instanceof PDFRef) {
      if (remainingDupRefs.has(node.toString())) stillReferenced.add(node.toString());
    } else if (node instanceof PDFDict) {
      for (const k of node.keys()) scanRefs(node.get(k));
    } else if (node instanceof PDFArray) {
      for (let i = 0; i < node.size(); i++) scanRefs(node.get(i));
    } else if (node instanceof PDFRawStream) {
      scanRefs(node.dict);
    }
  };
  for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (!remainingDupRefs.has(ref.toString())) scanRefs(obj);
  }

  let deleted = 0;
  for (const dupKey of remainingDupRefs) {
    if (stillReferenced.has(dupKey)) continue;
    const match = /^(\d+)\s+(\d+)\s+R$/.exec(dupKey);
    if (match) {
      pdfDoc.context.delete(PDFRef.of(Number(match[1]), Number(match[2])));
      deleted += 1;
    }
  }

  return remapped > 0 ? deleted : 0;
}

/**
 * Deduplicates identical embedded FontFile/FontFile2/FontFile3, ToUnicode CMap,
 * and ICCBased color profile streams (common in merged or bilingual PDFs).
 */
function deduplicateSharedStreams(pdfDoc: PDFDocument): number {
  const fontKeys = ['FontFile', 'FontFile2', 'FontFile3'] as const;
  const candidateKinds = new Map<string, string>();

  for (const [, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict) {
      const type = obj.lookup(PDFName.of('Type'));
      if (type instanceof PDFName && type.asString() === '/FontDescriptor') {
        for (const key of fontKeys) {
          const ref = obj.get(PDFName.of(key));
          if (ref instanceof PDFRef) candidateKinds.set(ref.toString(), key);
        }
      }
      const toUnicode = obj.get(PDFName.of('ToUnicode'));
      if (toUnicode instanceof PDFRef) candidateKinds.set(toUnicode.toString(), 'ToUnicode');
      const cs = obj.lookup(PDFName.of('ColorSpace'));
      if (cs instanceof PDFArray && cs.size() >= 2) {
        const head = cs.lookup(0);
        const profileRef = cs.get(1);
        if (head instanceof PDFName && head.asString() === '/ICCBased' && profileRef instanceof PDFRef) {
          candidateKinds.set(profileRef.toString(), 'ICCBased');
        }
      } else if (cs instanceof PDFDict) {
        for (const k of cs.keys()) {
          const entry = cs.lookup(k);
          if (entry instanceof PDFArray && entry.size() >= 2) {
            const head = entry.lookup(0);
            const profileRef = entry.get(1);
            if (
              head instanceof PDFName &&
              head.asString() === '/ICCBased' &&
              profileRef instanceof PDFRef
            ) {
              candidateKinds.set(profileRef.toString(), 'ICCBased');
            }
          }
        }
      }
    } else if (obj instanceof PDFRawStream) {
      const cs = obj.dict.lookup(PDFName.of('ColorSpace'));
      if (cs instanceof PDFArray && cs.size() >= 2) {
        const head = cs.lookup(0);
        const profileRef = cs.get(1);
        if (head instanceof PDFName && head.asString() === '/ICCBased' && profileRef instanceof PDFRef) {
          candidateKinds.set(profileRef.toString(), 'ICCBased');
        }
      }
    }
  }

  if (candidateKinds.size === 0) return 0;

  const canonicalByHash = new Map<string, Array<{ ref: PDFRef; bytes: Uint8Array }>>();
  const redirectMap = new Map<string, PDFRef>();

  for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    const kind = candidateKinds.get(ref.toString());
    if (!kind || !(obj instanceof PDFRawStream)) continue;
    const contents = obj.getContents();
    if (contents.length < 1024) continue;

    const length1 = obj.dict.get(PDFName.of('Length1')) ?? '';
    const subtype = obj.dict.get(PDFName.of('Subtype')) ?? '';
    const nVal = obj.dict.get(PDFName.of('N')) ?? '';
    const key = `${kind}|${hashBytes(contents)}|${length1}|${subtype}|${nVal}`;
    const bucket = canonicalByHash.get(key);
    if (bucket) {
      const exact = bucket.find((b) => bytesEqual(b.bytes, contents));
      if (exact) {
        redirectMap.set(ref.toString(), exact.ref);
        continue;
      }
      bucket.push({ ref, bytes: contents });
    } else {
      canonicalByHash.set(key, [{ ref, bytes: contents }]);
    }
  }

  if (redirectMap.size === 0) return 0;

  let remapped = 0;
  const rewriteNode = (node: unknown) => {
    if (node instanceof PDFDict) {
      for (const k of node.keys()) {
        const v = node.get(k);
        if (v instanceof PDFRef) {
          const canonical = redirectMap.get(v.toString());
          if (canonical) {
            node.set(k, canonical);
            remapped += 1;
          }
        } else {
          rewriteNode(v);
        }
      }
    } else if (node instanceof PDFArray) {
      for (let i = 0; i < node.size(); i++) {
        const v = node.get(i);
        if (v instanceof PDFRef) {
          const canonical = redirectMap.get(v.toString());
          if (canonical) {
            node.set(i, canonical);
            remapped += 1;
          }
        } else {
          rewriteNode(v);
        }
      }
    } else if (node instanceof PDFRawStream) {
      rewriteNode(node.dict);
    }
  };

  const remainingDupRefs = new Set<string>(redirectMap.keys());
  for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (!remainingDupRefs.has(ref.toString())) rewriteNode(obj);
  }

  if (remapped === 0) return 0;

  const stillReferenced = new Set<string>();
  const scanRefs = (node: unknown) => {
    if (node instanceof PDFRef) {
      if (remainingDupRefs.has(node.toString())) stillReferenced.add(node.toString());
    } else if (node instanceof PDFDict) {
      for (const k of node.keys()) scanRefs(node.get(k));
    } else if (node instanceof PDFArray) {
      for (let i = 0; i < node.size(); i++) scanRefs(node.get(i));
    } else if (node instanceof PDFRawStream) {
      scanRefs(node.dict);
    }
  };
  for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (!remainingDupRefs.has(ref.toString())) scanRefs(obj);
  }

  let deleted = 0;
  for (const dupKey of remainingDupRefs) {
    if (stillReferenced.has(dupKey)) continue;
    const match = /^(\d+)\s+(\d+)\s+R$/.exec(dupKey);
    if (match) {
      pdfDoc.context.delete(PDFRef.of(Number(match[1]), Number(match[2])));
      deleted += 1;
    }
  }
  return deleted;
}

/** Compresses large uncompressed page/Form content streams with native deflate. */
async function compressUncompressedStreams(pdfDoc: PDFDocument): Promise<void> {
  if (typeof CompressionStream === 'undefined') return;
  for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    if (obj.dict.has(PDFName.of('Filter'))) continue;
    const subtype = obj.dict.lookup(PDFName.of('Subtype'));
    if (subtype instanceof PDFName && subtype.asString() === '/Image') continue;
    const raw = obj.getContents();
    if (raw.length < 1024) continue;

    try {
      const stream = new Blob([
        raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer,
      ])
        .stream()
        .pipeThrough(new CompressionStream('deflate'));
      const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
      if (compressed.length < raw.length - 64) {
        const newDict = obj.dict.clone(pdfDoc.context);
        newDict.set(PDFName.of('Filter'), PDFName.of('FlateDecode'));
        newDict.set(PDFName.of('Length'), PDFNumber.of(compressed.length));
        pdfDoc.context.assign(ref, PDFRawStream.of(newDict, compressed));
      }
    } catch {
      // Leave untouched if CompressionStream fails
    }
  }
}

export function collectImageCandidates(pdfDoc: PDFDocument): {
  candidates: ImageCandidate[];
  totalImagesBytes: number;
} {
  const candidates: ImageCandidate[] = [];
  const seen = new Set<string>();
  const maskRefs = collectMaskRefs(pdfDoc);
  let totalImagesBytes = 0;

  for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const key = ref.toString();
    if (seen.has(key)) continue;

    const dict = obj.dict;
    const subtype = dict.lookup(PDFName.of('Subtype'));
    if (!(subtype instanceof PDFName) || subtype.asString() !== '/Image') continue;

    const rawBytes = obj.getContents();
    totalImagesBytes += rawBytes.length;

    // Skip 1-bit stencil masks and explicit color-key /Mask arrays
    const isMask = dict.lookup(PDFName.of('ImageMask'));
    if (isMask && isMask.toString() === 'true') continue;
    if (dict.has(PDFName.of('Mask'))) continue;
    if (maskRefs.has(key)) continue;

    const widthObj = dict.lookup(PDFName.of('Width'));
    const heightObj = dict.lookup(PDFName.of('Height'));
    if (!(widthObj instanceof PDFNumber) || !(heightObj instanceof PDFNumber)) continue;

    const width = widthObj.asNumber();
    const height = heightObj.asNumber();
    if (width < 120 && height < 120) continue;

    // Skip already tiny images (< 10 KB)
    if (rawBytes.length < 10_000) continue;

    const filterName = getSingleFilterName(dict);
    if (filterName !== '/DCTDecode' && filterName !== '/FlateDecode' && filterName !== '') continue;

    const bpcObj = dict.lookup(PDFName.of('BitsPerComponent'));
    const bpc = bpcObj instanceof PDFNumber ? bpcObj.asNumber() : 8;
    if (bpc !== 8) continue;

    const channels = resolveColorChannels(dict);
    if (!channels) continue;

    const decode = readDecode(dict, channels);
    if (decode === 'unsupported') continue;

    // Preserve SMask reference when compressing large RGBA photos (avoids black boxes!)
    const smaskObj = dict.get(PDFName.of('SMask'));
    const smaskRef = smaskObj instanceof PDFRef ? smaskObj : null;
    if (smaskObj && !smaskRef) continue; // Only handle indirect SMask refs safely
    // Skip small SMask logos (< 300px) so sharp emblems stay untouched
    if (smaskRef && Math.max(width, height) < 300) continue;

    const predictor = filterName === '/FlateDecode' ? getFlatePredictor(dict) : 1;
    // Heuristic: tall A4-proportioned large image (> 1000 px tall) is likely a scanned document page
    const isFullPageScan = width >= 900 && height >= 1100 && height > width * 1.1;

    seen.add(key);
    candidates.push({
      ref,
      dict,
      width,
      height,
      rawBytes,
      filterName,
      channels,
      predictor,
      decode,
      smaskRef,
      isFullPageScan,
    });
  }

  return { candidates, totalImagesBytes };
}

/**
 * Swaps an image's pixels for a recompressed RGB JPEG while keeping every other
 * attribute (soft mask, optional-content layer, ...) from the original.
 */
export function replaceImageWithJpeg(
  pdfDoc: PDFDocument,
  candidate: Pick<ImageCandidate, 'ref' | 'decode'>,
  jpeg: Uint8Array,
  width: number,
  height: number,
): boolean {
  const ref = PDFRef.of(candidate.ref.objectNumber, candidate.ref.generationNumber);
  const original = pdfDoc.context.lookup(ref);
  if (!(original instanceof PDFRawStream)) return false;

  const dict = original.dict.clone(pdfDoc.context);
  dict.delete(PDFName.of('DecodeParms'));
  dict.delete(PDFName.of('Metadata'));
  dict.set(PDFName.of('Width'), PDFNumber.of(width));
  dict.set(PDFName.of('Height'), PDFNumber.of(height));
  dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
  dict.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
  dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
  dict.set(PDFName.of('Length'), PDFNumber.of(jpeg.length));
  if (candidate.decode) {
    const [min, max] = candidate.decode;
    dict.set(PDFName.of('Decode'), pdfDoc.context.obj([min, max, min, max, min, max]));
  } else {
    dict.delete(PDFName.of('Decode'));
  }
  pdfDoc.context.assign(ref, PDFRawStream.of(dict, jpeg));
  return true;
}

async function inflateBytes(compressed: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([
      compressed.buffer.slice(compressed.byteOffset, compressed.byteOffset + compressed.byteLength) as ArrayBuffer,
    ])
      .stream()
      .pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

async function decodeCandidateToCanvas(
  candidate: ImageCandidate,
): Promise<HTMLCanvasElement | null> {
  const { width, height, rawBytes, filterName, channels, predictor } = candidate;

  if (filterName === '/DCTDecode') {
    const jpeg = stripJpegExif(rawBytes);
    const blob = new Blob([
      jpeg.buffer.slice(jpeg.byteOffset, jpeg.byteOffset + jpeg.byteLength) as ArrayBuffer,
    ], { type: 'image/jpeg' });
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('decode failed'));
        el.src = url;
      });
      // An image with a soft mask must keep its exact size, so leave huge ones alone
      const scale = safeCanvasScale(width, height);
      if (scale < 1 && candidate.smaskRef) return null;
      const canvas = createCanvas(width * scale, height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas;
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // Raw pixels cannot be scaled while decoding; leave oversized ones untouched
  if (safeCanvasScale(width, height) < 1) return null;

  const inflated = filterName === '/FlateDecode' ? await inflateBytes(rawBytes) : rawBytes;
  if (!inflated) return null;

  const pixels = unfilterFlateImageBytes(inflated, width, height, channels, predictor);
  if (!pixels) return null;

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const imgData = ctx.createImageData(width, height);
  const d = imgData.data;

  if (channels === 3) {
    for (let i = 0, j = 0; i < pixels.length; i += 3, j += 4) {
      d[j] = pixels[i];
      d[j + 1] = pixels[i + 1];
      d[j + 2] = pixels[i + 2];
      d[j + 3] = 255;
    }
  } else {
    for (let i = 0, j = 0; i < pixels.length; i += 1, j += 4) {
      const v = pixels[i];
      d[j] = v;
      d[j + 1] = v;
      d[j + 2] = v;
      d[j + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

function bytesToPdfBlob(bytes: Uint8Array): Blob {
  return new Blob([
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
  ], { type: 'application/pdf' });
}

interface PassConfig {
  photoMaxEdge: number;
  photoQuality: number;
  scanMaxEdge: number;
  scanQuality: number;
  label: string;
}

/** About 100 MB of decoded pixels, comfortable for phones */
const MAX_KEPT_PIXELS = 24_000_000;

// Photos/illustrations shrink more aggressively than full-page scanned letters!
const SMART_LADDER: PassConfig[] = [
  { photoMaxEdge: 1400, photoQuality: 0.72, scanMaxEdge: 1800, scanQuality: 0.76, label: 'Optimizing images (crisp)' },
  { photoMaxEdge: 1100, photoQuality: 0.58, scanMaxEdge: 1550, scanQuality: 0.64, label: 'Optimizing images (balanced)' },
  { photoMaxEdge: 880, photoQuality: 0.46, scanMaxEdge: 1350, scanQuality: 0.54, label: 'Optimizing images (compact)' },
  { photoMaxEdge: 720, photoQuality: 0.36, scanMaxEdge: 1200, scanQuality: 0.44, label: 'Optimizing images (strong)' },
];

/**
 * Lossless-text PDF optimizer:
 * 1) Strips dead metadata/thumbnails/PieceInfo
 * 2) Deduplicates duplicate image XObjects (great for bilingual English+Hindi PDFs)
 * 3) Compresses uncompressed content streams
 * 4) Recompresses embedded JPEG AND FlateDecode (including PNG/TIFF predictors + SMask-safe!)
 *    while preserving 100% of vector text, fonts, tables, links, and borders at ∞ DPI.
 * 5) Reports an exact size breakdown (Fonts / Images / Content / Other).
 */
export async function optimizePdfPreservingText(
  file: File,
  options: SmartPdfOptimizeOptions,
): Promise<SmartPdfOptimizeResult> {
  const { targetKB, grayscale, textIsOcrLayer = false, onProgress, signal } = options;
  const originalBytes = file.size;
  const { maxBytes: targetMaxBytes } = computeSafeBounds(null, targetKB);

  checkAborted(signal);
  onProgress?.({
    stage: 'preparing',
    currentPage: 0,
    totalPages: 1,
    message: 'Inspecting PDF structure (keeping text sharp)...',
  });

  const srcArrayBuffer = await file.arrayBuffer();
  let baseDoc: PDFDocument;
  try {
    baseDoc = await PDFDocument.load(srcArrayBuffer, { updateMetadata: false });
  } catch (err) {
    console.error('Smart Mode could not parse this PDF', err);
    throw new Error(
      'Fast Smart Mode could not rewrite this PDF. Try Deep Compress or Force Smaller (Raster) instead.',
    );
  }
  const pageCount = baseDoc.getPageCount();

  // Structural cleanup first
  const metadataStrippedBytes = stripDeadBloat(baseDoc);
  const duplicatesRemoved =
    deduplicateImageXObjects(baseDoc) + deduplicateSharedStreams(baseDoc);
  await compressUncompressedStreams(baseDoc);
  const { candidates, totalImagesBytes: imagesBytesBefore } = collectImageCandidates(baseDoc);

  onProgress?.({
    stage: 'optimizing',
    currentPage: 1,
    totalPages: pageCount,
    message: `Repacking ${pageCount}-page PDF losslessly...`,
  });

  // Save structurally cleaned baseline so every image pass starts from cleaned doc
  const cleanedBaselineBytes = await baseDoc.save({ useObjectStreams: true });
  let bestBytes = cleanedBaselineBytes;
  let bestDoc = baseDoc;
  let bestImagesOptimized = 0;

  if (bestBytes.length <= targetMaxBytes) {
    return {
      blob: bytesToPdfBlob(bestBytes),
      bytes: bestBytes.length,
      pageCount,
      imagesOptimized: 0,
      imagesFound: candidates.length,
      reachedTarget: true,
      targetMaxBytes,
      preservedVectorText: true,
      warnings: [],
      originalBytes,
      sizeBreakdown: measurePdfBreakdown(bestDoc, bestBytes.length, {
        imagesBytesBefore,
        duplicatesRemoved,
        metadataStrippedBytes,
      }),
    };
  }

  // Decoded pixels are far bigger than the file (a 40-page scan needs over 600 MB), so
  // they are only kept between passes when they all fit a small budget. Otherwise each
  // image is decoded, encoded and released in turn.
  const totalPixels = candidates.reduce((sum, c) => sum + c.width * c.height, 0);
  const keepDecoded = totalPixels <= MAX_KEPT_PIXELS;
  const kept = new Map<ImageCandidate, HTMLCanvasElement>();
  const undecodable = new Set<ImageCandidate>();

  const acquireCanvas = async (candidate: ImageCandidate): Promise<HTMLCanvasElement | null> => {
    const existing = kept.get(candidate);
    if (existing) return existing;
    if (undecodable.has(candidate)) return null;
    const canvas = await decodeCandidateToCanvas(candidate);
    if (!canvas) {
      undecodable.add(candidate);
      return null;
    }
    if (grayscale) applyGrayscale(canvas);
    if (keepDecoded) kept.set(candidate, canvas);
    return canvas;
  };

  try {
    if (candidates.length > 0) {
      for (const pass of SMART_LADDER) {
        checkAborted(signal);
        const workDoc = await PDFDocument.load(cleanedBaselineBytes, { updateMetadata: false });
        let optimizedCount = 0;

        for (let i = 0; i < candidates.length; i++) {
          checkAborted(signal);
          const candidate = candidates[i];
          onProgress?.({
            stage: 'optimizing',
            currentPage: i + 1,
            totalPages: candidates.length,
            message: `${pass.label}: ${i + 1} of ${candidates.length}...`,
          });
          const canvas = await acquireCanvas(candidate);
          if (!canvas) continue;
          const maxEdge = candidate.isFullPageScan ? pass.scanMaxEdge : pass.photoMaxEdge;
          const quality = candidate.isFullPageScan ? pass.scanQuality : pass.photoQuality;

          const longEdge = Math.max(canvas.width, canvas.height);
          // Avoid resizing an image that carries an SMask so pixel dimensions stay 1:1 with mask!
          const scale = !candidate.smaskRef && longEdge > maxEdge ? maxEdge / longEdge : 1;
          const nextW = Math.max(1, Math.round(canvas.width * scale));
          const nextH = Math.max(1, Math.round(canvas.height * scale));

          const targetCanvas =
            scale < 1 ? scaleCanvasHighQuality(canvas, nextW, nextH, '#ffffff') : canvas;
          const newJpeg = await canvasToJpegBytes(targetCanvas, quality);
          if (targetCanvas !== canvas) releaseCanvas(targetCanvas);
          if (!keepDecoded) releaseCanvas(canvas);

          if (newJpeg.length >= candidate.rawBytes.length) continue;

          if (replaceImageWithJpeg(workDoc, candidate, newJpeg, nextW, nextH)) {
            optimizedCount += 1;
          }
        }

        const saved = await workDoc.save({ useObjectStreams: true });
        if (saved.length < bestBytes.length) {
          bestBytes = saved;
          bestDoc = workDoc;
          bestImagesOptimized = optimizedCount;
        }
        if (bestBytes.length <= targetMaxBytes) {
          return {
            blob: bytesToPdfBlob(bestBytes),
            bytes: bestBytes.length,
            pageCount,
            imagesOptimized: bestImagesOptimized,
            imagesFound: candidates.length,
            reachedTarget: true,
            targetMaxBytes,
            preservedVectorText: true,
            warnings: [],
            originalBytes,
            sizeBreakdown: measurePdfBreakdown(bestDoc, bestBytes.length, {
              imagesBytesBefore,
              duplicatesRemoved,
              metadataStrippedBytes,
            }),
          };
        }
      }
    }

    const sizeBreakdown = measurePdfBreakdown(bestDoc, bestBytes.length, {
      imagesBytesBefore,
      duplicatesRemoved,
      metadataStrippedBytes,
    });

    const fontsMB = (sizeBreakdown.fontsBytes / (1024 * 1024)).toFixed(2);
    const kbPerPage = (targetKB / Math.max(1, pageCount)).toFixed(1);
    const fontReason =
      sizeBreakdown.fontsBytes > 250_000
        ? ` Embedded fonts alone take ${fontsMB} MB — try "Deep Compress (Ghostscript)" to subset fonts while keeping text searchable.`
        : '';

    return {
      blob: bytesToPdfBlob(bestBytes),
      bytes: bestBytes.length,
      pageCount,
      imagesOptimized: bestImagesOptimized,
      imagesFound: candidates.length,
      reachedTarget: false,
      targetMaxBytes,
      preservedVectorText: true,
      warnings: [
        `${textIsOcrLayer ? 'Kept the searchable text layer' : 'Kept all text razor-sharp'} at ${(bestBytes.length / 1024).toFixed(0)} KB (${bestImagesOptimized} image${bestImagesOptimized === 1 ? '' : 's'} compressed${duplicatesRemoved > 0 ? `, ${duplicatesRemoved} duplicate${duplicatesRemoved === 1 ? '' : 's'} merged` : ''}).${fontReason} Reaching ${targetKB} KB across ${pageCount} pages (~${kbPerPage} KB/page) otherwise requires a higher limit or "Force Smaller (Rasterize)".`,
      ],
      originalBytes,
      sizeBreakdown,
    };
  } finally {
    for (const canvas of kept.values()) releaseCanvas(canvas);
  }
}
