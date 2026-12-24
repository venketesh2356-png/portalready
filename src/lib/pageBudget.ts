/** One encoded page. Blobs live outside the JS heap, so long documents stay light. */
export interface EncodedPage {
  blob: Blob;
  width: number;
  height: number;
}

export interface PageBudgetOptions<C extends { width: number; height: number }> {
  pageCount: number;
  /** Total bytes all pages together may use */
  maxBytes: number;
  /** JPEG qualities to try, lowest first */
  qualities: readonly number[];
  renderPage: (index: number) => Promise<C>;
  encode: (canvas: C, quality: number) => Promise<Blob>;
  release: (canvas: C) => void;
}

export interface PageBudgetResult {
  quality: number;
  /** The lowest quality tried that did not fit, if any */
  nextQuality: number | null;
  totalBytes: number;
  pages: EncodedPage[];
}

/**
 * Finds the best single JPEG quality whose pages fit `maxBytes` together, holding
 * only ONE page canvas in memory at a time. Each page is encoded at every quality
 * still in the running; a quality drops out the moment its running total goes over,
 * and the search stops early (null) once even the lowest quality is out.
 */
export async function fitPagesToBudget<C extends { width: number; height: number }>(
  options: PageBudgetOptions<C>,
): Promise<PageBudgetResult | null> {
  const { pageCount, maxBytes, qualities, renderPage, encode, release } = options;
  let running = qualities.map((quality) => ({
    quality,
    totalBytes: 0,
    pages: [] as EncodedPage[],
  }));

  for (let i = 0; i < pageCount; i++) {
    const canvas = await renderPage(i);
    try {
      const { width, height } = canvas;
      for (let q = 0; q < running.length; q++) {
        const blob = await encode(canvas, running[q].quality);
        running[q].totalBytes += blob.size;
        if (running[q].totalBytes > maxBytes) {
          // Higher qualities are larger still
          running = running.slice(0, q);
          break;
        }
        running[q].pages.push({ blob, width, height });
      }
    } finally {
      release(canvas);
    }
    if (running.length === 0) return null;
  }

  const best = running[running.length - 1];
  return { ...best, nextQuality: qualities[running.length] ?? null };
}
