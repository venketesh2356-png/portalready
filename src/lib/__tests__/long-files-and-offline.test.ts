import { describe, expect, it, vi } from 'vitest';
import { buildLicenseText } from '../../../scripts/licenses-plugin.mjs';
import netlifyToml from '../../../netlify.toml?raw';
import packageJson from '../../../package.json';
import { normalizeImageFile } from '../../utils/normalizeImageFile';
import { releaseCanvas, safeCanvasScale } from '../imageEngine';
import { findReplacedFiles } from '../offlineEngines';
import { fitPagesToBudget } from '../pageBudget';
import { copyToFixedLength, promiseWithResolvers } from '../pdfPolyfills';

vi.mock('heic-to/csp', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

describe('long PDFs', () => {
  /** Fake pages whose encoded size is weight x quality x 1000 bytes */
  function setup(weights: number[]) {
    const live = new Set<object>();
    const stats = { mostLive: 0, rendered: 0 };
    return {
      stats,
      live,
      options: {
        pageCount: weights.length,
        renderPage: async (i: number) => {
          const canvas = { width: 100, height: 200, weight: weights[i] };
          live.add(canvas);
          stats.rendered += 1;
          stats.mostLive = Math.max(stats.mostLive, live.size);
          return canvas;
        },
        encode: async (canvas: { weight: number }, quality: number) =>
          new Blob([new Uint8Array(Math.round(canvas.weight * quality * 1000))]),
        release: (canvas: { width: number; height: number }) => {
          releaseCanvas(canvas);
          live.delete(canvas);
        },
      },
    };
  }

  it('picks the best quality that fits while holding one page at a time', async () => {
    const { options, stats, live } = setup(Array(60).fill(1));
    const fit = await fitPagesToBudget({ ...options, maxBytes: 31_000, qualities: [0.1, 0.5, 0.9] });
    expect(fit).toMatchObject({ quality: 0.5, nextQuality: 0.9, totalBytes: 30_000 });
    expect(fit?.pages).toHaveLength(60);
    expect(fit?.pages[59]).toMatchObject({ width: 100, height: 200 });
    expect(stats.mostLive).toBe(1);
    expect(live.size).toBe(0);
  });

  it('stops early when even the lowest quality is too big', async () => {
    const { options, stats, live } = setup(Array(60).fill(1));
    expect(await fitPagesToBudget({ ...options, maxBytes: 450, qualities: [0.1, 0.5] })).toBeNull();
    expect(stats.rendered).toBe(5);
    expect(live.size).toBe(0);
  });

  it('counts a heavy last page', async () => {
    const { options } = setup([1, 1, 20]);
    const fit = await fitPagesToBudget({ ...options, maxBytes: 5_000, qualities: [0.1, 0.5] });
    expect(fit).toMatchObject({ quality: 0.1, totalBytes: 2_200 });
  });

  it('keeps 48 MP photos within the canvas size phones can handle', () => {
    const scale = safeCanvasScale(6000, 8000);
    expect(6000 * scale * (8000 * scale)).toBeLessThanOrEqual(16_000_001);
    expect(safeCanvasScale(3000, 4000)).toBe(1);
  });
});

describe('older browsers', () => {
  it('stand-ins behave like the built-in features', async () => {
    const pending = promiseWithResolvers();
    pending.resolve('done');
    expect(await pending.promise).toBe('done');

    const buffer = new Uint8Array([1, 2, 3, 4]).buffer;
    expect([...new Uint8Array(copyToFixedLength(buffer, 2))]).toEqual([1, 2]);
    expect([...new Uint8Array(copyToFixedLength(buffer, 6))]).toEqual([1, 2, 3, 4, 0, 0]);
    expect(copyToFixedLength(buffer).byteLength).toBe(4);
  });
});

describe('offline use', () => {
  it('drops only engine files that a newer version replaced', () => {
    const saved = ['/assets/wghostscript-a.wasm', '/assets/wghostscript-a.js', '/assets/wghostscript-b.js'];
    expect(findReplacedFiles(saved, ['/assets/wghostscript-b.js'])).toEqual([
      '/assets/wghostscript-a.js',
    ]);
    expect(findReplacedFiles(saved, [])).toEqual([]);
  });

  it('blames the connection, not the photo, when the HEIC converter cannot load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const photo = new File([new Uint8Array(20)], 'IMG_1.heic', { type: 'image/heic' });
    await expect(normalizeImageFile(photo)).rejects.toThrow(/internet connection/);
    await expect(
      normalizeImageFile(photo, { converter: () => Promise.reject(new Error('bad data')) }),
    ).rejects.toThrow(/may be corrupted/);
  });

  it('answers missing build files with a 404 before the page fallback', () => {
    const rules = [...netlifyToml.matchAll(/\[\[redirects\]\]\s+from = "(.+)"\s+to = "(.+)"\s+status = (\d+)/g)];
    expect(rules.map((rule) => rule.slice(1))).toEqual([
      ['/assets/*', '/404.html', '404'],
      ['/*', '/index.html', '200'],
    ]);
  });
});

describe('open-source licences', () => {
  it('covers every shipped package and points to the Ghostscript source', () => {
    const text = buildLicenseText('.');
    for (const name of Object.keys(packageJson.dependencies)) {
      expect(text).toMatch(new RegExp(`^${name} \\d+\\.\\d+`, 'm'));
    }
    expect(text).toContain('GNU AFFERO GENERAL PUBLIC LICENSE');
    expect(text).toContain('GNU LESSER GENERAL PUBLIC LICENSE');
    expect(text).toMatch(/ghostpdl-downloads\/releases\/tag\/gs\d{4,}/);
    expect(text).toMatch(/wghostscript\/-\/tree\/v\d+\.\d+\.\d+/);
  });

  it("offers this app's own source code only once an address is set", () => {
    const url = 'https://example.com/source';
    expect(buildLicenseText('.')).not.toContain('This app is free software');
    expect(buildLicenseText('.', url)).toContain(url);
  });
});
