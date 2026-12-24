import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { PORTAL_PRESETS, isImagePreset } from '../../data/presets';
import { getFaceGuide, layoutFaceGuide } from '../faceGuide';
import { hasDigitalSignature } from '../pdfSignature';
import { computeSafeBounds, resolvePresetImageSpec } from '../units';

const image = (id: string) => {
  const preset = PORTAL_PRESETS.find((p) => p.id === id);
  if (!preset || !isImagePreset(preset)) throw new Error(`No image preset ${id}`);
  return preset;
};
const bytes = (text: string) => new TextEncoder().encode(text);

describe('preset limits match the official notices', () => {
  // [preset, width px, height px, min KB, max KB]
  it.each([
    ['upsc-photo', 600, 600, 20, 200],
    ['upsc-signature', 500, 350, 20, 100],
    ['ibps-sbi-photo', 200, 230, 20, 50],
    ['ibps-sbi-signature', 140, 60, 10, 20],
    ['pan-uti-photo', 213, 213, null, 30],
    ['pan-uti-signature', 400, 200, null, 60],
    ['passport-seva-photo', 630, 810, null, 200],
    ['us-visa-photo', 600, 600, null, 240],
    ['oci-photo', 600, 600, null, 200],
    ['oci-signature', 600, 200, null, 200],
    ['standard-2x2', 600, 600, null, 200],
  ])('%s', (id, width, height, minKB, maxKB) => {
    expect(resolvePresetImageSpec(image(id))).toMatchObject({
      widthPx: width,
      heightPx: height,
      minKB,
      maxKB,
    });
  });

  it.each(['neet-signature', 'jee-signature'])('%s is 10–100 KB', (id) => {
    expect(image(id)).toMatchObject({ minKB: 10, maxKB: 100 });
  });

  it('warns that OCI rejects white backgrounds and wants a larger face than the US', () => {
    const oci = image('oci-photo');
    expect(oci.note).toContain('rejects photos on a white background');
    expect(getFaceGuide(oci)).toMatchObject({ min: 0.75, max: 0.85, isGeneral: false });
    expect(PORTAL_PRESETS.filter((p) => p.tags.includes('oci')).map((p) => p.id)).toEqual([
      'oci-photo',
      'oci-signature',
    ]);
  });

  it('uses PAN limits that both Protean forms accept', () => {
    expect(image('pan-nsdl-photo').maxKB).toBe(20);
    expect(image('pan-nsdl-signature').maxKB).toBe(10);
  });

  it('shows the same KB limits on the card as it applies', () => {
    for (const preset of PORTAL_PRESETS) {
      const max = preset.maxKB >= 1000 ? `${Math.floor(preset.maxKB / 1000)} MB` : `${preset.maxKB} KB`;
      expect(preset.specBadge, preset.id).toContain(max);
      const min = isImagePreset(preset) ? preset.minKB : undefined;
      if (min) expect(preset.specBadge, preset.id).toContain(String(min));
      expect(computeSafeBounds(min ?? null, preset.maxKB).maxBytes).toBeGreaterThan(0);
    }
  });

  it('links every preset to an official page', () => {
    for (const preset of PORTAL_PRESETS) {
      expect(preset.source?.url, preset.id).toMatch(/^https:\/\//);
    }
  });
});

describe('digital signature check', () => {
  const range = (text: string) => bytes(`%PDF-1.7\n1 0 obj <</Type/Sig ${text}>> endobj`.padEnd(400));

  it('finds a signature', () => {
    expect(hasDigitalSignature(range('/ByteRange [0 100 200 200]'))).toBe(true);
    expect(hasDigitalSignature(range('/ByteRange[ 0  100\n200 150 ]'))).toBe(true);
  });

  it('finds the second signature when the first is only a placeholder', () => {
    expect(
      hasDigitalSignature(range('/ByteRange [0 0 0 0] /ByteRange [0 100 200 200]')),
    ).toBe(true);
  });

  it('ignores unsigned boxes, placeholders and impossible ranges', () => {
    expect(hasDigitalSignature(range('/FT /Sig'))).toBe(false);
    expect(hasDigitalSignature(range('/ByteRange [0 /********** /**********]'))).toBe(false);
    expect(hasDigitalSignature(range('/ByteRange [0 100 200 9999]'))).toBe(false);
    expect(hasDigitalSignature(bytes('/ByteRange'))).toBe(false);
  });

  it('ignores an ordinary PDF', async () => {
    const doc = await PDFDocument.create();
    doc.addPage().drawText('A page about ByteRange');
    expect(hasDigitalSignature(await doc.save())).toBe(false);
  });
});

describe('face guide', () => {
  it('is only offered for photos the person crops', () => {
    expect(getFaceGuide(image('upsc-photo'))).toMatchObject({ isGeneral: false });
    expect(getFaceGuide(image('ssc-photo'))).toMatchObject({ isGeneral: true });
    expect(getFaceGuide(image('upsc-signature'))).toBeNull();
    expect(getFaceGuide(image('uk-passport-photo'))).toBeNull();
    expect(getFaceGuide(null)).toBeNull();
  });

  it('stays inside the photo for every preset', () => {
    for (const preset of PORTAL_PRESETS) {
      const guide = isImagePreset(preset) ? getFaceGuide(preset) : null;
      if (!guide || !isImagePreset(preset)) continue;
      const { widthPx, heightPx } = resolvePresetImageSpec(preset);
      const { smallest, largest } = layoutFaceGuide(guide, widthPx, heightPx);
      expect(largest.cy - largest.ry, preset.id).toBeGreaterThanOrEqual(0);
      expect(largest.cy + largest.ry, preset.id).toBeLessThanOrEqual(heightPx);
      expect(largest.rx * 2, preset.id).toBeLessThanOrEqual(widthPx);
      expect(smallest.ry).toBeLessThan(largest.ry);
    }
  });

  it('puts US visa eyes 56–69% up from the bottom', () => {
    const { eyeY } = layoutFaceGuide(getFaceGuide(image('us-visa-photo'))!, 600, 600);
    expect(1 - eyeY / 600).toBeGreaterThan(0.56);
    expect(1 - eyeY / 600).toBeLessThan(0.69);
  });
});
