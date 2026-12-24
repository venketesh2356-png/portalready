import type {
  DateStampFormat,
  NameDateStampOptions,
  StampStripStyle,
} from '../types/portal';
import { createCanvas } from './imageEngine';

const SHORT_MONTHS = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
] as const;

export function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultStampOptions(): NameDateStampOptions {
  return {
    enabled: false,
    fullName: '',
    uppercase: true,
    dateIso: getTodayIsoLocal(),
    dateFormat: 'DD-MM-YYYY',
    includeDopPrefix: true,
    stripStyle: 'standard',
    showDivider: true,
  };
}

export function formatStampDate(
  dateIso: string,
  format: DateStampFormat,
  includeDopPrefix: boolean,
): string {
  const trimmed = dateIso.trim();
  if (!trimmed) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return includeDopPrefix ? `DOP: ${trimmed}` : trimmed;

  const [, year, monthStr, day] = match;
  const monthIdx = Math.max(0, Math.min(11, Number(monthStr) - 1));
  let formatted: string;

  switch (format) {
    case 'DD/MM/YYYY':
      formatted = `${day}/${monthStr}/${year}`;
      break;
    case 'DD MMM YYYY':
      formatted = `${day} ${SHORT_MONTHS[monthIdx]} ${year}`;
      break;
    case 'DD-MM-YYYY':
    default:
      formatted = `${day}-${monthStr}-${year}`;
      break;
  }

  return includeDopPrefix ? `DOP: ${formatted}` : formatted;
}

export function computeStampStripHeight(
  totalHeightPx: number,
  stripStyle: StampStripStyle,
): number {
  const safeH = Math.max(40, Math.round(totalHeightPx));
  const ratio = stripStyle === 'compact' ? 0.14 : 0.185;
  const minStrip = stripStyle === 'compact' ? 26 : 34;
  // Never consume more than 32% of total photo height even on tiny canvases
  return Math.max(Math.min(minStrip, Math.round(safeH * 0.32)), Math.round(safeH * ratio));
}

export function splitStampRegion(
  widthPx: number,
  heightPx: number,
  options: NameDateStampOptions,
): {
  photoWidthPx: number;
  photoHeightPx: number;
  stripHeightPx: number;
  aspect: number;
} {
  if (!options.enabled) {
    return {
      photoWidthPx: widthPx,
      photoHeightPx: heightPx,
      stripHeightPx: 0,
      aspect: Math.max(0.05, widthPx / Math.max(1, heightPx)),
    };
  }
  const stripHeightPx = computeStampStripHeight(heightPx, options.stripStyle);
  const photoHeightPx = Math.max(20, heightPx - stripHeightPx);
  return {
    photoWidthPx: widthPx,
    photoHeightPx,
    stripHeightPx,
    aspect: Math.max(0.05, widthPx / photoHeightPx),
  };
}

/** Splits text into two balanced lines preferring a whitespace boundary. */
export function wrapTextToTwoLines(
  text: string,
  measureWidth: (s: string) => number,
  maxWidth: number,
): [string, string] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    let bestIdx = 1;
    let bestScore = Infinity;
    for (let i = 1; i < words.length; i++) {
      const l1 = words.slice(0, i).join(' ');
      const l2 = words.slice(i).join(' ');
      const w1 = measureWidth(l1);
      const w2 = measureWidth(l2);
      const overflowPenalty = (w1 > maxWidth ? (w1 - maxWidth) * 10 : 0) + (w2 > maxWidth ? (w2 - maxWidth) * 10 : 0);
      const score = overflowPenalty + Math.abs(w1 - w2);
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return [words.slice(0, bestIdx).join(' '), words.slice(bestIdx).join(' ')];
  }

  // Fallback for a single unbroken long token (no spaces)
  const chars = text.trim();
  const mid = Math.max(1, Math.ceil(chars.length / 2));
  return [chars.slice(0, mid), chars.slice(mid)];
}

export interface StampLayout {
  nameLines: string[];
  nameFontPx: number;
  dateLine: string;
  dateFontPx: number;
  lineGapPx: number;
  sectionGapPx: number;
}

/**
 * Pure smart auto-fit text layout algorithm tested independently of DOM Canvas.
 * Steps down font size and wraps long names cleanly onto 2 lines so nothing clips
 * even on compact presets like 200x230 px.
 */
export function fitStampLayout(
  rawName: string,
  rawDate: string,
  maxTextWidth: number,
  availableHeight: number,
  measureAtSize: (text: string, fontPx: number) => number,
): StampLayout {
  const name = rawName.trim().replace(/\s+/g, ' ');
  const dateLine = rawDate.trim();
  const hasName = name.length > 0;
  const hasDate = dateLine.length > 0;

  const minFont = 6;
  const maxWidth = Math.max(20, maxTextWidth);
  const availH = Math.max(16, availableHeight);

  if (!hasName && !hasDate) {
    return {
      nameLines: [],
      nameFontPx: minFont,
      dateLine: '',
      dateFontPx: minFont,
      lineGapPx: 1,
      sectionGapPx: 0,
    };
  }

  const fitsDateAt = (dateSize: number): boolean =>
    !hasDate || measureAtSize(dateLine, dateSize) <= maxWidth;

  const pickDateSize = (startSize: number): number => {
    if (!hasDate) return minFont;
    let sz = Math.max(minFont, startSize);
    while (sz > minFont && !fitsDateAt(sz)) {
      sz = Math.max(minFont, sz - 0.5);
    }
    return sz;
  };

  // Case 1: Date only
  if (!hasName && hasDate) {
    const dateFontPx = pickDateSize(Math.min(availH * 0.48, 36));
    return {
      nameLines: [],
      nameFontPx: minFont,
      dateLine,
      dateFontPx,
      lineGapPx: 1,
      sectionGapPx: 0,
    };
  }

  // Case 2: Find best 1-line fit (strictly within maxWidth & availH)
  const oneLineStart = Math.min(hasDate ? availH * 0.36 : availH * 0.52, 44);
  let bestOne: StampLayout | null = null;
  for (let nameSz = oneLineStart; nameSz >= minFont; nameSz -= 0.5) {
    if (measureAtSize(name, nameSz) <= maxWidth) {
      const sectionGapPx = hasDate ? Math.max(1, Math.round(nameSz * 0.24)) : 0;
      const dateFontPx = hasDate ? pickDateSize(Math.max(minFont, nameSz * 0.84)) : minFont;
      const blockH = nameSz + (hasDate ? sectionGapPx + dateFontPx : 0);
      if (blockH <= availH) {
        bestOne = {
          nameLines: [name],
          nameFontPx: nameSz,
          dateLine,
          dateFontPx,
          lineGapPx: 1,
          sectionGapPx,
        };
        break;
      }
    }
  }

  // Case 3: Find best 2-line balanced wrap fit (only when there are multiple words or long token)
  const hasMultipleWords = name.includes(' ');
  let bestTwo: StampLayout | null = null;
  if (hasMultipleWords || !bestOne || name.length > 18) {
    const twoLineStart = Math.min(hasDate ? availH * 0.31 : availH * 0.42, 34);
    for (let nameSz = twoLineStart; nameSz >= minFont; nameSz -= 0.5) {
      const [l1, l2] = wrapTextToTwoLines(
        name,
        (s) => measureAtSize(s, nameSz),
        maxWidth,
      );
      if (!l2) continue;
      const maxLineW = Math.max(measureAtSize(l1, nameSz), measureAtSize(l2, nameSz));
      const lineGapPx = Math.max(1, Math.round(nameSz * 0.14));
      const sectionGapPx = hasDate ? Math.max(1, Math.round(nameSz * 0.2)) : 0;
      const dateFontPx = hasDate ? pickDateSize(Math.max(minFont, nameSz * 0.84)) : minFont;
      const blockH = nameSz * 2 + lineGapPx + (hasDate ? sectionGapPx + dateFontPx : 0);

      if (maxLineW <= maxWidth && blockH <= availH) {
        bestTwo = {
          nameLines: [l1, l2],
          nameFontPx: nameSz,
          dateLine,
          dateFontPx,
          lineGapPx,
          sectionGapPx,
        };
        break;
      }
    }
  }

  if (bestOne && bestTwo) {
    // Prefer 2 balanced lines if it gives equal/larger type or avoids edge-to-edge cramming on long names
    if (
      bestTwo.nameFontPx >= bestOne.nameFontPx ||
      (name.length >= 18 && bestTwo.nameFontPx >= bestOne.nameFontPx * 0.88)
    ) {
      return bestTwo;
    }
    return bestOne;
  }
  if (bestOne) return bestOne;
  if (bestTwo) return bestTwo;

  // Absolute fallback for extreme edge cases (e.g. 60px wide with 40-char unbroken word)
  const fallbackLines = wrapTextToTwoLines(name, (s) => measureAtSize(s, minFont), maxWidth);
  return {
    nameLines: fallbackLines.filter(Boolean),
    nameFontPx: minFont,
    dateLine,
    dateFontPx: pickDateSize(minFont),
    lineGapPx: 1,
    sectionGapPx: hasDate ? 1 : 0,
  };
}

/**
 * Composites the cropped photo into the upper `(widthPx, photoHeightPx)` region
 * and draws the crisp white Name & Date strip into the bottom region so the final
 * canvas stays at the EXACT preset `(widthPx, totalHeightPx)`.
 */
export function applyNameDateStamp(
  photoCanvas: HTMLCanvasElement,
  totalHeightPx: number,
  options: NameDateStampOptions,
): HTMLCanvasElement {
  const widthPx = photoCanvas.width;
  const finalH = Math.max(1, Math.round(totalHeightPx));
  const stripH = computeStampStripHeight(finalH, options.stripStyle);
  const photoH = Math.max(1, finalH - stripH);

  const out = createCanvas(widthPx, finalH);
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');

  // Pure white background across the entire canvas
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, widthPx, finalH);

  // Draw cropped photo into upper region
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photoCanvas, 0, 0, widthPx, photoH);

  // Optional 1px black divider line
  const dividerH = options.showDivider ? 1 : 0;
  if (options.showDivider) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, photoH, widthPx, 1);
  }

  // Prepare text
  const rawName = options.fullName.trim();
  const displayName = options.uppercase ? rawName.toUpperCase() : rawName;
  const displayDate = formatStampDate(
    options.dateIso,
    options.dateFormat,
    options.includeDopPrefix,
  );

  const padX = Math.max(4, Math.round(widthPx * 0.04));
  const padY = Math.max(2, Math.round(stripH * 0.09));
  const stripInnerTop = photoH + dividerH;
  const stripInnerH = Math.max(10, stripH - dividerH - padY * 2);
  const maxTextW = Math.max(16, widthPx - padX * 2);

  const FONT_FAMILY = '"Helvetica Neue", Arial, ui-sans-serif, system-ui, sans-serif';
  const measureAtSize = (text: string, fontPx: number): number => {
    ctx.font = `700 ${fontPx}px ${FONT_FAMILY}`;
    return ctx.measureText(text).width;
  };

  const layout = fitStampLayout(displayName, displayDate, maxTextW, stripInnerH, measureAtSize);

  // Draw centered crisp black bold text
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const nameBlockH =
    layout.nameLines.length > 0
      ? layout.nameLines.length * layout.nameFontPx +
        (layout.nameLines.length - 1) * layout.lineGapPx
      : 0;
  const totalBlockH =
    nameBlockH + (layout.dateLine ? (nameBlockH > 0 ? layout.sectionGapPx : 0) + layout.dateFontPx : 0);

  let cursorY = stripInnerTop + padY + (stripInnerH - totalBlockH) / 2;
  const centerX = widthPx / 2;

  if (layout.nameLines.length > 0) {
    ctx.font = `700 ${layout.nameFontPx}px ${FONT_FAMILY}`;
    for (let i = 0; i < layout.nameLines.length; i++) {
      ctx.fillText(layout.nameLines[i], centerX, cursorY + layout.nameFontPx / 2, maxTextW);
      cursorY += layout.nameFontPx + (i < layout.nameLines.length - 1 ? layout.lineGapPx : 0);
    }
  }

  if (layout.dateLine) {
    if (layout.nameLines.length > 0) cursorY += layout.sectionGapPx;
    ctx.font = `700 ${layout.dateFontPx}px ${FONT_FAMILY}`;
    ctx.fillText(layout.dateLine, centerX, cursorY + layout.dateFontPx / 2, maxTextW);
  }

  return out;
}
