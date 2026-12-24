import { ChevronDown } from 'lucide-react';
import { BRAND, LICENSES_URL } from '../config/brand';
import { useTr } from '../i18n';

interface FaqItem {
  q: string;
  a: string;
  links?: Array<{ label: string; href: string }>;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    q: 'Are my photos, signatures, or PDFs uploaded to any server?',
    a: `No. ${BRAND.name} has zero backend and zero upload APIs. Cropping, signature cleanup, PDF rendering (pdfjs-dist), and PDF assembly (pdf-lib) all run locally in your browser memory. You can even disconnect from the internet after the page loads and keep using it. Two extras, Deep Compress and iPhone HEIC photos, need a connection the first time you use them and are then saved on your device.`,
  },
  {
    q: 'How does the exact KB compressor stay sharp under tight limits?',
    a: 'Instead of guessing one fixed quality level, we run a binary search across JPEG quality (0.05 to 0.99) checking the exact encoded byte length — including embedded DPI headers — to stop just beneath the portal limit for maximum sharpness.',
  },
  {
    q: 'Why does a small signature sometimes say "safely padded"?',
    a: 'Certain exam portals enforce a minimum KB floor (for example, 10–20 KB for a tiny 140×60 px signature). Even at 99% quality a clean white signature can be smaller than 10 KB. We optionally add standard JPEG COM (0xFFFE) comment bytes ignored visually by every decoder so portals do not reject it for being under-size.',
  },
  {
    q: 'How does PDF compression keep text sharp while shrinking file size?',
    a: 'PortalReady offers three 100% local modes. Fast Smart Mode keeps digital vector text untouched (∞ DPI), strips dead metadata, deduplicates repeated images/fonts/CMaps, and shrinks heavy embedded images. Deep Compress runs Ghostscript (WebAssembly) inside a local Web Worker to subset embedded fonts (including multilingual English/Hindi documents) and rebuild compact PDF 1.5 object streams — matching desktop/cloud compressors with zero uploads (~12 MB engine downloaded once and saved for offline use). Force Smaller (Raster) renders pages through an adaptive DPI ladder (180 → 150 → 120 → 96 → 72 DPI) when strict KB caps cannot be met otherwise.',
  },
  {
    q: 'What happens to a digitally signed PDF, such as one from DigiLocker?',
    a: 'Any change to a signed PDF, including making it smaller, breaks its digital signature. The page looks the same, but it can no longer be verified as genuine. PortalReady warns you when it finds a signature. If the portal checks signatures, upload the original file.',
  },
  {
    q: 'What open-source license applies to Deep Compress (Ghostscript)?',
    a: `Deep Compress uses Ghostscript, copyright Artifex Software, Inc., compiled to WebAssembly by the wghostscript project. Both are free software under the GNU Affero General Public License (AGPL), version 3 or later, and are included unmodified and without warranty. The engine runs only inside your browser. The licence texts and links to its source code are in the open-source licences file.${
      BRAND.sourceCodeUrl
        ? ` ${BRAND.name} itself is shared under the same licence, so anyone can read, use and change its source code.`
        : ''
    }`,
    links: [
      { label: 'Open-source licences', href: LICENSES_URL },
      ...(BRAND.sourceCodeUrl
        ? [{ label: `${BRAND.name} source code`, href: BRAND.sourceCodeUrl }]
        : []),
    ],
  },
  {
    q: 'Why are some presets labeled with 200 / 300 / 600 DPI?',
    a: 'Portals such as PAN NSDL and UTIITSL inspect the JPEG JFIF DPI density header inside the uploaded file. We write the matching DPI metadata directly into the output JPEG bytes before verifying the final file size.',
  },
  {
    q: 'Does adding a Name & Date stamp change my photo dimensions?',
    a: 'No. When "Add Name & Date Stamp" is enabled, the cropper automatically adjusts to the upper photo area and draws the white bold Name & DOP strip inside the exact preset width × height pixels with zero squashing.',
  },
  {
    q: 'Can I upload iPhone HEIC photos directly?',
    a: 'Yes. HEIC and HEIF files are detected automatically and decoded locally inside your browser using a lazy-loaded WebAssembly decoder (heic-to/csp) — non-iPhone users download zero extra bytes.',
  },
  {
    q: 'Should I verify requirements against the official portal notification?',
    a: 'Yes. Exam boards, banks, passport offices, and embassies occasionally update photo rules (such as live webcam capture, printed name/date bars, or tighter KB caps). Always confirm against your latest official notice before final submission.',
  },
];

export function FaqSection() {
  const tr = useTr();
  return (
    <section
      aria-labelledby="faq-heading"
      className="mx-auto mt-10 w-full max-w-5xl px-4 pb-8 sm:px-6"
    >
      <h2
        id="faq-heading"
        className="text-base font-bold tracking-tight text-slate-900 sm:text-lg"
      >
        {tr('Frequently Asked Questions')}
      </h2>
      <div className="mt-3 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {FAQ_ITEMS.map((item) => (
          <details key={item.q} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 sm:px-5">
              <span>{tr(item.q)}</span>
              <ChevronDown
                className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <p className="px-4 pb-4 text-xs leading-relaxed text-slate-600 sm:px-5 sm:text-sm">
              {tr(item.a)}
              {item.links?.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 block w-fit font-semibold text-blue-700 underline"
                >
                  {tr(link.label)}
                </a>
              ))}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
