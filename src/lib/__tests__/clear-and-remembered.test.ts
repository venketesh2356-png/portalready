import { describe, expect, it } from 'vitest';
import { buildRobots, buildSitemap } from '../../../scripts/site-files-plugin.mjs';
import { PORTAL_PRESETS } from '../../data/presets';
import { jpegCeiling } from '../compressImage';
import { willLookBlurry } from '../enlargement';
import { parseCustomSpec } from '../remembered';
import { parseUrlState } from '../urlState';

describe('blurry photo warning', () => {
  const visa = { width: 600, height: 600 };

  it('warns about a thumbnail but not about a normal photo', () => {
    expect(willLookBlurry({ width: 60, height: 80 }, visa)).toBe(true);
    expect(willLookBlurry({ width: 3000, height: 4000 }, visa)).toBe(false);
  });

  it('allows a small enlargement that nobody would notice', () => {
    expect(willLookBlurry({ width: 500, height: 500 }, visa)).toBe(false);
    expect(willLookBlurry({ width: 390, height: 390 }, visa)).toBe(true);
  });

  it('looks at the tighter side', () => {
    expect(willLookBlurry({ width: 2000, height: 100 }, visa)).toBe(true);
  });
});

describe('room for the iPhone Photos app', () => {
  it('leaves space for its extra labels in every JPG preset', () => {
    for (const { maxKB } of PORTAL_PRESETS.filter((p) => 'format' in p && p.format === 'jpeg')) {
      const maxBytes = (maxKB ?? 0) * 1000;
      expect(jpegCeiling(maxBytes) + 254).toBeLessThanOrEqual(maxBytes);
    }
  });
});

describe('remembered choices', () => {
  const spec = { width: 3.5, height: 4.5, unit: 'cm', dpi: 300, minKB: null, maxKB: 80, format: 'png' };

  it('restores a saved custom size', () => {
    expect(parseCustomSpec(JSON.stringify(spec))).toEqual(spec);
  });

  it.each([
    ['nothing saved', null],
    ['broken text', '{"width":'],
    ['another kind of value', '7'],
    ['no size', JSON.stringify({ ...spec, width: undefined })],
    ['a size that is not a number', JSON.stringify({ ...spec, width: '3.5' })],
    ['an enormous size', JSON.stringify({ ...spec, height: 9e9 })],
    ['an unknown unit', JSON.stringify({ ...spec, unit: 'feet' })],
    ['an unknown DPI', JSON.stringify({ ...spec, dpi: 301 })],
    ['a zero KB limit', JSON.stringify({ ...spec, maxKB: 0 })],
    ['an unknown format', JSON.stringify({ ...spec, format: 'gif' })],
  ])('ignores %s', (_name, text) => {
    expect(parseCustomSpec(text)).toBeNull();
  });

  it('opens on the last preset, unless the link names one', () => {
    expect(parseUrlState('', 'oci-photo').presetId).toBe('oci-photo');
    expect(parseUrlState('?tab=batch', 'custom')).toMatchObject({ tab: 'batch', presetId: 'custom' });
    expect(parseUrlState('?preset=neet-photo', 'oci-photo').presetId).toBe('neet-photo');
    for (const unusable of [null, 'removed-preset', 'epfo-pdf-300']) {
      expect(parseUrlState('', unusable).presetId).toBe('upsc-photo');
    }
  });
});

describe('files for search engines', () => {
  it('lists every portal page by its full address', () => {
    const ids = PORTAL_PRESETS.map((p) => p.id);
    const sitemap = buildSitemap('https://example.test', ids);
    for (const id of ids) {
      expect(sitemap).toContain(`<loc>https://example.test/?preset=${id}</loc>`);
    }
    expect(sitemap).not.toMatch(/&(?!amp;)/);
    expect(buildRobots('https://example.test')).toContain('Sitemap: https://example.test/sitemap.xml');
  });
});
