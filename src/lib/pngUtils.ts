const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const INCHES_PER_METRE = 1 / 0.0254;

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

interface PngChunk {
  type: string;
  start: number;
  end: number;
}

/** Lists the chunks of a PNG, or null when the file is not a complete PNG. */
function listChunks(bytes: Uint8Array): PngChunk[] | null {
  if (!SIGNATURE.every((byte, i) => bytes[i] === byte)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks: PngChunk[] = [];
  let at = SIGNATURE.length;
  while (at + 12 <= bytes.length) {
    const end = at + 12 + view.getUint32(at);
    if (end > bytes.length) return null;
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    chunks.push({ type, start: at, end });
    if (type === 'IEND') return chunks[0].type === 'IHDR' ? chunks : null;
    at = end;
  }
  return null;
}

/** A pHYs chunk: PNG stores pixels per metre instead of DPI. */
function densityChunk(dpi: number): Uint8Array<ArrayBuffer> {
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  const perMetre = Math.round(dpi * INCHES_PER_METRE);
  view.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  view.setUint32(8, perMetre);
  view.setUint32(12, perMetre);
  chunk[16] = 1; // the unit is the metre
  view.setUint32(17, crc32(chunk.subarray(4, 17)));
  return chunk;
}

/**
 * Writes the DPI into a PNG made from a canvas. Any density or EXIF the browser added
 * goes away, so programs cannot find a second, different DPI.
 */
export async function setPngDpi(png: Blob, dpi: number): Promise<Blob> {
  const bytes = new Uint8Array(await png.arrayBuffer());
  const chunks = listChunks(bytes);
  if (!chunks) return png;
  const [header, ...rest] = chunks;
  const kept = rest
    .filter(({ type }) => type !== 'pHYs' && type !== 'eXIf')
    .map(({ start, end }) => bytes.subarray(start, end));
  return new Blob([bytes.subarray(0, header.end), densityChunk(dpi), ...kept], {
    type: 'image/png',
  });
}

export function readPngDpi(bytes: Uint8Array): number | null {
  const chunk = listChunks(bytes)?.find(({ type }) => type === 'pHYs');
  if (!chunk || bytes[chunk.start + 16] !== 1) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return Math.round(view.getUint32(chunk.start + 8) / INCHES_PER_METRE);
}
