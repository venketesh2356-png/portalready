/**
 * Pure binary JPEG metadata helpers (zero dependencies).
 * - setJpegDpi: updates or inserts JFIF APP0 density metadata (DPI).
 * - padJpegWithComments: safely pads JPEG size using standard COM (0xFFFE) segments.
 */

export interface JpegSegmentInfo {
  marker: number;
  offset: number;
  length: number;
}

export function isValidJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

/** Walks marker segments between SOI and SOS (0xFFDA). */
export function inspectJpegSegments(bytes: Uint8Array): {
  segments: JpegSegmentInfo[];
  sosOffset: number;
} {
  const segments: JpegSegmentInfo[] = [];
  if (!isValidJpeg(bytes)) {
    return { segments, sosOffset: -1 };
  }

  let i = 2;
  while (i < bytes.length - 1) {
    if (bytes[i] !== 0xff) {
      i += 1;
      continue;
    }
    // Skip any 0xFF fill bytes
    const markerStart = i;
    while (i < bytes.length && bytes[i] === 0xff) {
      i += 1;
    }
    if (i >= bytes.length) break;

    const marker = bytes[i];
    i += 1;

    if (marker === 0x00) {
      continue;
    }
    // Start of Scan or End of Image stops header traversal
    if (marker === 0xda || marker === 0xd9) {
      return { segments, sosOffset: markerStart };
    }
    // Standalone markers without a length field (SOI, TEM, RST0-RST7)
    if (marker === 0x01 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (i + 1 >= bytes.length) break;

    const length = (bytes[i] << 8) | bytes[i + 1];
    if (length < 2 || i + length > bytes.length) break;

    segments.push({ marker, offset: markerStart, length });
    i += length;
  }

  return { segments, sosOffset: -1 };
}

/**
 * Removes EXIF (APP1) segments. Browsers rotate a decoded JPEG by its EXIF
 * orientation but PDF viewers ignore it, so it must go before re-encoding an
 * image that lives inside a PDF.
 */
export function stripJpegExif(bytes: Uint8Array): Uint8Array {
  const exif = inspectJpegSegments(bytes).segments.filter((seg) => seg.marker === 0xe1);
  if (exif.length === 0) return bytes;
  const parts: Uint8Array[] = [];
  let cursor = 0;
  for (const seg of exif) {
    parts.push(bytes.subarray(cursor, seg.offset));
    // seg.offset may point at 0xFF fill bytes, so step to the marker byte first
    let markerAt = seg.offset;
    while (bytes[markerAt] === 0xff) markerAt += 1;
    cursor = markerAt + 1 + seg.length;
  }
  parts.push(bytes.subarray(cursor));
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function isJfifApp0(bytes: Uint8Array, segment: JpegSegmentInfo): boolean {
  if (segment.marker !== 0xe0 || segment.length < 16) return false;
  const p = segment.offset + 4; // after FF E0 len_hi len_lo
  return (
    bytes[p] === 0x4a && // 'J'
    bytes[p + 1] === 0x46 && // 'F'
    bytes[p + 2] === 0x49 && // 'I'
    bytes[p + 3] === 0x46 && // 'F'
    bytes[p + 4] === 0x00
  );
}

/** Reads JFIF X/Y DPI if an APP0 JFIF header with units=1 (dots/inch) is present. */
export function readJpegDpi(bytes: Uint8Array): { xDpi: number; yDpi: number; units: number } | null {
  const { segments } = inspectJpegSegments(bytes);
  const app0 = segments.find((seg) => isJfifApp0(bytes, seg));
  if (!app0) return null;
  const p = app0.offset + 4;
  const units = bytes[p + 7];
  const xDpi = (bytes[p + 8] << 8) | bytes[p + 9];
  const yDpi = (bytes[p + 10] << 8) | bytes[p + 11];
  return { xDpi, yDpi, units };
}

/**
 * Writes DPI into the JPEG JFIF APP0 header (in-place when APP0 already exists,
 * preserving exact byte count; inserts an 18-byte APP0 segment right after SOI otherwise).
 * Safari also writes EXIF saying 72 DPI, which many programs believe over JFIF, so
 * EXIF is dropped. Only for freshly encoded canvases: their pixels are already upright.
 */
export function setJpegDpi(encoded: Uint8Array, dpi: number): Uint8Array {
  if (!isValidJpeg(encoded)) return encoded;
  const jpegBytes = stripJpegExif(encoded);
  const safeDpi = Math.max(1, Math.min(65535, Math.round(dpi)));
  const hi = (safeDpi >> 8) & 0xff;
  const lo = safeDpi & 0xff;

  const { segments } = inspectJpegSegments(jpegBytes);
  const app0 = segments.find((seg) => isJfifApp0(jpegBytes, seg));

  if (app0) {
    const out = new Uint8Array(jpegBytes);
    const p = app0.offset + 4;
    out[p + 7] = 1; // dots per inch
    out[p + 8] = hi;
    out[p + 9] = lo;
    out[p + 10] = hi;
    out[p + 11] = lo;
    return out;
  }

  // Insert standard 18-byte JFIF v1.01 APP0 segment directly after SOI (FF D8)
  const jfifHeader = new Uint8Array([
    0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00, // "JFIF\0"
    0x01, 0x01, // version 1.01
    0x01, // units: DPI
    hi, lo, // Xdensity
    hi, lo, // Ydensity
    0x00, 0x00, // no thumbnail
  ]);

  const out = new Uint8Array(jpegBytes.length + jfifHeader.length);
  out.set(jpegBytes.subarray(0, 2), 0);
  out.set(jfifHeader, 2);
  out.set(jpegBytes.subarray(2), 2 + jfifHeader.length);
  return out;
}

const MAX_COM_TOTAL_SIZE = 65535; // 2 marker bytes + 2 length bytes + 65531 payload bytes
const MIN_COM_TOTAL_SIZE = 4; // 2 marker bytes + 2 length bytes + 0 payload bytes
const COMMENT_TAG = new TextEncoder().encode('PortalReady safe size padding ');

function buildComSegment(totalSize: number): Uint8Array {
  const payloadLen = totalSize - 4;
  const lengthField = payloadLen + 2;
  const seg = new Uint8Array(totalSize);
  seg[0] = 0xff;
  seg[1] = 0xfe; // COM marker
  seg[2] = (lengthField >> 8) & 0xff;
  seg[3] = lengthField & 0xff;

  if (payloadLen > 0) {
    // Fill with harmless ASCII spaces, prefixed by a short note if it fits
    seg.fill(0x20, 4);
    const prefixLen = Math.min(payloadLen, COMMENT_TAG.length);
    seg.set(COMMENT_TAG.subarray(0, prefixLen), 4);
  }
  return seg;
}

export interface PaddingResult {
  bytes: Uint8Array;
  paddedBytes: number;
}

/**
 * Safely pads a JPEG using standard COM (0xFFFE) comment segments inserted
 * right before Start of Scan (0xFFDA). Visually identical and safe across
 * Pillow, ImageMagick, Java ImageIO, .NET, and libjpeg decoders.
 */
export function padJpegWithComments(
  jpegBytes: Uint8Array,
  targetMinBytes: number,
  maxAllowedBytes: number,
): PaddingResult {
  if (!isValidJpeg(jpegBytes)) {
    return { bytes: jpegBytes, paddedBytes: 0 };
  }

  const desiredDeficit = targetMinBytes - jpegBytes.length;
  if (desiredDeficit <= 0) {
    return { bytes: jpegBytes, paddedBytes: 0 };
  }

  const maxHeadroom = maxAllowedBytes - jpegBytes.length;
  if (maxHeadroom < MIN_COM_TOTAL_SIZE) {
    return { bytes: jpegBytes, paddedBytes: 0 };
  }

  // Ensure at least 4 bytes for the minimal COM marker header
  let totalPad = Math.max(MIN_COM_TOTAL_SIZE, desiredDeficit);
  if (totalPad > maxHeadroom) {
    totalPad = maxHeadroom;
  }

  const { sosOffset } = inspectJpegSegments(jpegBytes);
  if (sosOffset < 2) {
    return { bytes: jpegBytes, paddedBytes: 0 };
  }

  // Split totalPad into valid COM segments (each 4..65535 bytes total)
  const chunkSizes: number[] = [];
  let remaining = totalPad;
  while (remaining > 0) {
    if (remaining <= MAX_COM_TOTAL_SIZE) {
      chunkSizes.push(remaining);
      remaining = 0;
    } else if (remaining - MAX_COM_TOTAL_SIZE < MIN_COM_TOTAL_SIZE) {
      // Avoid leaving a 1..3 byte remainder that cannot form a valid COM marker
      const chunk = MAX_COM_TOTAL_SIZE - MIN_COM_TOTAL_SIZE;
      chunkSizes.push(chunk);
      remaining -= chunk;
    } else {
      chunkSizes.push(MAX_COM_TOTAL_SIZE);
      remaining -= MAX_COM_TOTAL_SIZE;
    }
  }

  const out = new Uint8Array(jpegBytes.length + totalPad);
  out.set(jpegBytes.subarray(0, sosOffset), 0);

  let cursor = sosOffset;
  for (const size of chunkSizes) {
    const seg = buildComSegment(size);
    out.set(seg, cursor);
    cursor += seg.length;
  }
  out.set(jpegBytes.subarray(sosOffset), cursor);

  return { bytes: out, paddedBytes: totalPad };
}
