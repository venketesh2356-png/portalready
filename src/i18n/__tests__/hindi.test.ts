import { describe, expect, it } from 'vitest';
import { collectVisibleText } from '../../../scripts/collect-text.mjs';
import { SUPPORTED_IMAGE_LABEL } from '../../utils/normalizeImageFile';
import { hi } from '../hi';
import { createTranslator } from '../translate';

const tr = createTranslator(hi);
const slots = (text: string) => text.split('{}').length - 1;

describe('Hindi text', () => {
  it('covers every piece of text people can see', () => {
    const missing = [...collectVisibleText()].filter(([text]) => !Object.hasOwn(hi, text));
    expect(missing).toEqual([]);
  });

  it('only refers to values that the English text has', () => {
    for (const [english, hindi] of Object.entries(hi)) {
      const used = [...hindi.matchAll(/\{(\d)\}/g)].map((m) => Number(m[1]));
      expect(Math.max(0, ...used), english).toBeLessThanOrEqual(slots(english));
      expect(hindi, english).not.toContain('{}');
      expect(hindi.split('**').length, english).toBe(english.split('**').length);
    }
  });

  it('keeps every size, limit and percentage that a rule states', () => {
    const figures = /\d+(?:[.,–×]\d+)*(?=\s?(?:KB|MB|px|DPI|mm|cm|%))/g;
    for (const [english, hindi] of Object.entries(hi)) {
      if (slots(english) || english.length > 220) continue; // long answers are reworded
      for (const figure of english.replaceAll('100%', '').match(figures) ?? []) {
        expect(hindi, english).toContain(figure);
      }
    }
  });
});

describe('translator', () => {
  it('fills values into the right places', () => {
    expect(tr('Compressing page 3 of 12 (150 DPI)...')).toBe(
      '12 में से पेज 3 छोटा हो रहा है (150 DPI)...',
    );
    expect(tr('Deep Compress keeps vector text razor-sharp (not blurry).')).toMatch(/^Deep Compress में/);
    expect(tr('Optimize PDF (Keep Text Searchable · Target ≤ 300 KB)')).toContain('खोजने लायक');
  });

  it('leaves no English in the list of accepted photo types', () => {
    for (const suffix of ['', ' (multiple)', ' (up to 30 files)']) {
      expect(tr(`${SUPPORTED_IMAGE_LABEL}${suffix}`)).toMatch(/^JPG, PNG, WebP या HEIC/);
    }
  });

  it('handles file names with special characters', () => {
    expect(tr('Could not load "my {1} photo (2).jpg".')).toBe('“my {1} photo (2).jpg” नहीं खुली।');
  });

  it('shows English when there is no translation', () => {
    expect(tr('Brand new text')).toBe('Brand new text');
    expect(tr('constructor')).toBe('constructor');
  });
});
