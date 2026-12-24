import './pdfPolyfills';
// The legacy build carries its own stand-ins for features that only the newest browsers have
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfjsWorkerUrl from './pdfWorker?worker&url';
import { applyDocumentGrayscale, createCanvas } from './imageEngine';
import { createDecoderFactory } from './pdfImageDecoders';
import { hasDigitalSignature } from './pdfSignature';
import { countTextVisibility } from './pdfTextVisibility';

// Bundle worker locally — zero CDN requests, 100% offline/CSP compliant
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

const MAX_CANVAS_AREA = 15_500_000;

/** Documents whose scan decoder could not be loaded; their pages would render blank. */
const docsMissingDecoder = new WeakSet<pdfjsLib.PDFDocumentProxy>();

export interface LoadedPdfInfo {
  doc: pdfjsLib.PDFDocumentProxy;
  destroy: () => Promise<void>;
  pageCount: number;
  pageSizesPt: Array<{ widthPt: number; heightPt: number }>;
  /** True when pages contain selectable digital vector text (not just scanned images) */
  hasSelectableText: boolean;
  /** True when that text is only an invisible search layer over a scanned picture */
  textIsOcrLayer: boolean;
  /** Opens without a password but is locked against editing */
  isEditLocked: boolean;
  /** Carries a digital signature, which any change to the file breaks */
  isSigned: boolean;
}

export async function openPdfDocument(file: File): Promise<LoadedPdfInfo> {
  const buffer = await file.arrayBuffer();
  const data = new Uint8Array(buffer);
  // Checked first because pdf.js takes the bytes over
  const isSigned = hasDigitalSignature(data);

  try {
    let openedDoc: pdfjsLib.PDFDocumentProxy | null = null;
    const loadingTask = pdfjsLib.getDocument({
      data,
      BinaryDataFactory: createDecoderFactory(() => {
        if (openedDoc) docsMissingDecoder.add(openedDoc);
      }),
      // Keep rendering fully local without fetching remote font packs
      useSystemFonts: true,
    });
    const doc = await loadingTask.promise;
    openedDoc = doc;
    const destroy = () => doc.loadingTask.destroy();
    const pageCount = doc.numPages;

    if (pageCount < 1) {
      await destroy();
      throw new Error('This PDF has no pages.');
    }

    const pageSizesPt: Array<{ widthPt: number; heightPt: number }> = [];
    let sampledTextChars = 0;
    let visibleLetters = 0;
    let invisibleLetters = 0;
    const textSamplePages = Math.min(pageCount, 5);

    for (let p = 1; p <= pageCount; p++) {
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: 1 });
      pageSizesPt.push({ widthPt: vp.width, heightPt: vp.height });

      if (p <= textSamplePages && sampledTextChars < 60) {
        try {
          const content = await page.getTextContent();
          let pageChars = 0;
          for (const item of content.items) {
            if ('str' in item && item.str) {
              pageChars += item.str.trim().length;
            }
          }
          sampledTextChars += pageChars;
          if (pageChars > 0) {
            const opList = await page.getOperatorList();
            const letters = countTextVisibility(opList.fnArray, opList.argsArray, pdfjsLib.OPS);
            visibleLetters += letters.visible;
            invisibleLetters += letters.invisible;
          }
        } catch {
          // Ignore text extraction edge cases
        }
      }
      page.cleanup();
    }

    const { info } = await doc.getMetadata();
    const isEditLocked = Boolean((info as { EncryptFilterName?: string | null }).EncryptFilterName);

    return {
      doc,
      destroy,
      pageCount,
      pageSizesPt,
      hasSelectableText: sampledTextChars >= 40,
      textIsOcrLayer: invisibleLetters > visibleLetters,
      isEditLocked,
      isSigned,
    };
  } catch (err: unknown) {
    const name = err instanceof Error ? err.name : '';
    const message = err instanceof Error ? err.message : '';
    if (name === 'PasswordException' || /password/i.test(message)) {
      throw new Error(
        'This PDF is password-protected. Please unlock it first (or print to PDF) and try again.',
      );
    }
    if (/no pages/i.test(message)) {
      throw err;
    }
    throw new Error('Could not read this PDF file. It may be corrupted or an unsupported format.');
  }
}

export async function renderPdfPageToCanvas(
  doc: pdfjsLib.PDFDocumentProxy,
  pageNumber: number,
  targetDpi: number,
  grayscale: boolean,
  signal?: AbortSignal,
): Promise<{ canvas: HTMLCanvasElement; effectiveDpi: number }> {
  if (signal?.aborted) {
    throw new DOMException('Cancelled', 'AbortError');
  }

  const page = await doc.getPage(pageNumber);
  try {
    const baseViewport = page.getViewport({ scale: 1 });
    let desiredScale = targetDpi / 72;
    const rawW = baseViewport.width * desiredScale;
    const rawH = baseViewport.height * desiredScale;

    if (rawW * rawH > MAX_CANVAS_AREA) {
      desiredScale *= Math.sqrt(MAX_CANVAS_AREA / (rawW * rawH));
    }

    const viewport = page.getViewport({ scale: desiredScale });
    const canvas = createCanvas(viewport.width, viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }

    // Flatten transparent PDF backgrounds to pure white before JPEG encoding
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
      canvas,
    }).promise;

    if (signal?.aborted) {
      throw new DOMException('Cancelled', 'AbortError');
    }

    if (docsMissingDecoder.has(doc)) {
      throw new Error(
        'Could not load the decoder for the scanned images in this PDF, so pages would come out blank. Check your connection, choose the PDF again and retry.',
      );
    }

    if (grayscale) {
      applyDocumentGrayscale(canvas);
    }

    return {
      canvas,
      effectiveDpi: Math.round(desiredScale * 72),
    };
  } finally {
    page.cleanup();
  }
}
