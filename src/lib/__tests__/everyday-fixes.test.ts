import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts, TextRenderingMode, setTextRenderingMode } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { parseNumberDraft, settleNumberDraft } from '../numberDraft';
import { parseUrlState } from '../urlState';
import { countTextVisibility } from '../pdfTextVisibility';
import { customSizeLimits, resolveCustomImageSpec } from '../units';

describe('number boxes', () => {
  const kb = { min: 10, max: 20480, integer: true };

  /** Types text one key at a time and returns every value that was applied. */
  const typed = (text: string) =>
    [...text].flatMap((_, i) => {
      const p = parseNumberDraft(text.slice(0, i + 1), kb);
      return p.ok ? [p.value] : [];
    });

  it('typing 50 or 150 only ever applies what was typed', () => {
    expect(typed('50')).toEqual([50]);
    expect(typed('150')).toEqual([15, 150]);
  });

  it('does not apply a cleared or out-of-range box while typing', () => {
    for (const text of ['', '5', '0', '-20', '99999', 'abc']) {
      expect(parseNumberDraft(text, kb).ok).toBe(false);
    }
  });

  it('settles on a sensible value when leaving the box', () => {
    expect(settleNumberDraft('', 150, kb)).toBe(150);
    expect(settleNumberDraft('5', 150, kb)).toBe(10);
    expect(settleNumberDraft('99999', 150, kb)).toBe(20480);
    expect(settleNumberDraft('250.6', 150, kb)).toBe(251);
  });

  it('keeps an optional box empty', () => {
    const optional = { min: 0, max: 100, allowEmpty: true };
    expect(parseNumberDraft('', optional)).toEqual({ ok: true, value: null });
    expect(settleNumberDraft('', 20, optional)).toBeNull();
  });

  it('honours sizes below one inch and limits each unit to 6000 px', () => {
    const spec = { width: 0.8, height: 1, unit: 'in', dpi: 200, minKB: null, maxKB: 50, format: 'jpeg' } as const;
    expect(resolveCustomImageSpec(spec).widthPx).toBe(160);
    expect(customSizeLimits('px', 200)).toEqual({ min: 1, max: 6000 });
    expect(customSizeLimits('cm', 200).max).toBe(76.2);
  });
});

describe('shared links', () => {
  it.each([
    ['?preset=custom&tab=batch', 'batch', 'custom'],
    ['?preset=custom', 'photo', 'custom'],
    ['?preset=neet-photo&tab=batch', 'batch', 'neet-photo'],
    ['?preset=neet-photo', 'photo', 'neet-photo'],
    ['?tab=images-to-pdf', 'images-to-pdf', 'upsc-photo'],
    ['?tab=nonsense&preset=nonsense', 'photo', 'upsc-photo'],
    ['', 'photo', 'upsc-photo'],
  ])('%s opens %s with %s', (search, tab, presetId) => {
    expect(parseUrlState(search)).toMatchObject({ tab, presetId, pdfPresetId: null });
  });
});

describe('scan with invisible search text', () => {
  async function lettersIn(modes: TextRenderingMode[]) {
    const doc = await PDFDocument.create();
    const page = doc.addPage();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    modes.forEach((mode, i) => {
      page.pushOperators(setTextRenderingMode(mode));
      page.drawText('Certificate', { x: 40, y: 700 - i * 30, font });
    });
    const task = pdfjs.getDocument({ data: await doc.save(), verbosity: 0 });
    const ops = await (await (await task.promise).getPage(1)).getOperatorList();
    await task.destroy();
    return countTextVisibility(ops.fnArray, ops.argsArray, pdfjs.OPS);
  }

  it('tells invisible search text from printed text in real PDFs', async () => {
    expect(await lettersIn([TextRenderingMode.Invisible])).toEqual({ visible: 0, invisible: 11 });
    expect(await lettersIn([TextRenderingMode.Fill])).toEqual({ visible: 11, invisible: 0 });
  });

  it('restores the drawing mode after a saved state ends', () => {
    const { save, restore, setTextRenderingMode: tr, showText } = pdfjs.OPS;
    const word = [[{ unicode: 'a' }, -20, { unicode: ' ' }, { unicode: 'b' }]];
    expect(
      countTextVisibility([save, tr, showText, restore, showText], [null, [3], word, null, word], pdfjs.OPS),
    ).toEqual({ visible: 2, invisible: 2 });
  });
});
