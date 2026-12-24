import jbig2WasmUrl from 'pdfjs-dist/wasm/jbig2.wasm?url';
import openJpegWasmUrl from 'pdfjs-dist/wasm/openjpeg.wasm?url';

/**
 * pdf.js decodes JBIG2 / CCITT fax and JPEG 2000 scans with separate WASM files.
 * Without them it only logs a warning and paints the page blank, so they are
 * bundled with the app (same origin, no CDN).
 */
const DECODER_URLS: Record<string, string> = {
  'jbig2.wasm': jbig2WasmUrl,
  'openjpeg.wasm': openJpegWasmUrl,
};

/** Creates a pdf.js BinaryDataFactory that reports decoder download failures. */
export function createDecoderFactory(onDecoderError: () => void) {
  return class LocalDecoderFactory {
    async fetch({ kind, filename }: { kind: string; filename: string }): Promise<Uint8Array> {
      const url = kind === 'wasmUrl' ? DECODER_URLS[filename] : undefined;
      if (!url) throw new Error(`"${filename}" is not bundled with this app.`);
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const bytes = new Uint8Array(await response.arrayBuffer());
        // Guards against hosts that answer missing files with an HTML page
        if (bytes[0] !== 0x00 || bytes[1] !== 0x61 || bytes[2] !== 0x73 || bytes[3] !== 0x6d) {
          throw new Error('Not a WebAssembly file');
        }
        return bytes;
      } catch (err) {
        onDecoderError();
        throw err;
      }
    }
  };
}
