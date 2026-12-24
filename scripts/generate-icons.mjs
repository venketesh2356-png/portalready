import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const ICONS_DIR = path.join(PUBLIC_DIR, 'icons');

fs.mkdirSync(ICONS_DIR, { recursive: true });

// Standard rounded icon SVG (purpose: "any")
const iconSvg = fs.readFileSync(path.join(PUBLIC_DIR, 'icon.svg'), 'utf8');

// Full-bleed safe-zone SVG for maskable Android icons & iOS apple-touch-icon.
// Scales the inner logo mark into ~62% of the canvas (~19% padding per side) on solid #1d4ed8.
const INNER_MARK = `
  <g fill="none" stroke="#ffffff" stroke-width="26" stroke-linecap="round" stroke-linejoin="round" opacity="0.92">
    <path d="M108 168V122a14 14 0 0 1 14-14h46"/>
    <path d="M344 108h46a14 14 0 0 1 14 14v46"/>
    <path d="M108 344v46a14 14 0 0 0 14 14h46"/>
  </g>
  <rect x="158" y="142" width="196" height="228" rx="22" fill="#ffffff"/>
  <rect x="190" y="182" width="132" height="20" rx="10" fill="#1d4ed8"/>
  <rect x="190" y="226" width="102" height="16" rx="8" fill="#93c5fd"/>
  <rect x="190" y="262" width="84" height="16" rx="8" fill="#cbd5e1"/>
  <rect x="190" y="298" width="66" height="16" rx="8" fill="#cbd5e1"/>
  <circle cx="352" cy="348" r="68" fill="#10b981" stroke="#1d4ed8" stroke-width="18"/>
  <path d="M322 348l21 21 40-42" fill="none" stroke="#ffffff" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>
`;

const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="#1d4ed8"/>
  <g transform="translate(97 97) scale(0.62)">
    ${INNER_MARK}
  </g>
</svg>`;

const appleTouchSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="#1d4ed8"/>
  <g transform="translate(56 56) scale(0.78)">
    ${INNER_MARK}
  </g>
</svg>`;

// Picture shown when someone shares the link in WhatsApp, Facebook and similar apps
const FONT = 'font-family="Helvetica Neue, Arial, sans-serif"';
const shareCardSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <rect width="1200" height="630" fill="#1d4ed8"/>
  <g transform="translate(70 145) scale(0.66)">${INNER_MARK}</g>
  <text x="450" y="245" ${FONT} font-size="84" font-weight="700" fill="#ffffff">PortalReady</text>
  <text x="450" y="325" ${FONT} font-size="40" fill="#dbeafe">Exact photo, signature and PDF</text>
  <text x="450" y="377" ${FONT} font-size="40" fill="#dbeafe">sizes for exam and visa forms</text>
  <text x="450" y="455" ${FONT} font-size="30" font-weight="700" fill="#a7f3d0">Free. Your files never leave your device.</text>
</svg>`;

function renderPng(svgString, size) {
  const resvg = new Resvg(svgString, {
    fitTo: { mode: 'width', value: size },
  });
  return resvg.render().asPng();
}

/** Wraps PNG buffers into a valid standard ICO container (16x16 + 32x32). */
function buildIco(entries) {
  const count = entries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = ICO
  header.writeUInt16LE(count, 4);

  const dir = Buffer.alloc(16 * count);
  let offset = 6 + 16 * count;

  for (let i = 0; i < count; i++) {
    const { size, png } = entries[i];
    const base = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, base + 0); // width
    dir.writeUInt8(size >= 256 ? 0 : size, base + 1); // height
    dir.writeUInt8(0, base + 2); // palette
    dir.writeUInt8(0, base + 3); // reserved
    dir.writeUInt16LE(1, base + 4); // planes
    dir.writeUInt16LE(32, base + 6); // bpp
    dir.writeUInt32LE(png.length, base + 8);
    dir.writeUInt32LE(offset, base + 12);
    offset += png.length;
  }

  return Buffer.concat([header, dir, ...entries.map((e) => e.png)]);
}

const outputs = [
  { file: path.join(ICONS_DIR, 'pwa-192x192.png'), data: renderPng(iconSvg, 192) },
  { file: path.join(ICONS_DIR, 'pwa-512x512.png'), data: renderPng(iconSvg, 512) },
  { file: path.join(ICONS_DIR, 'pwa-maskable-512x512.png'), data: renderPng(maskableSvg, 512) },
  { file: path.join(ICONS_DIR, 'apple-touch-icon-180x180.png'), data: renderPng(appleTouchSvg, 180) },
  { file: path.join(ICONS_DIR, 'share-card.png'), data: renderPng(shareCardSvg, 1200) },
  { file: path.join(ICONS_DIR, 'favicon-32x32.png'), data: renderPng(iconSvg, 32) },
  {
    file: path.join(PUBLIC_DIR, 'favicon.ico'),
    data: buildIco([
      { size: 16, png: renderPng(iconSvg, 16) },
      { size: 32, png: renderPng(iconSvg, 32) },
    ]),
  },
];

for (const out of outputs) {
  fs.writeFileSync(out.file, out.data);
  console.log(`Generated ${path.relative(ROOT, out.file)} (${out.data.length.toLocaleString('en-US')} bytes)`);
}
