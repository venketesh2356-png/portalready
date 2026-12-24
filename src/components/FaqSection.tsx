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
    a: `No. ${BRAND.name} does all the work on your own phone or computer, and your files never leave it. Once the page has opened, you can even turn off the internet and keep using it. Only Deep Compress and iPhone HEIC photos need the internet the first time. After that they are saved on your device.`,
  },
  {
    q: 'How does my photo stay clear under a small KB limit?',
    a: 'It tries many quality levels, measures the real size of each file, and keeps the clearest one that fits under the portal limit. If your original photo is too small or already blurry, no tool can make it sharp again, so start with a clear photo.',
  },
  {
    q: 'Why does a small signature sometimes say "safely padded"?',
    a: 'Some portals reject files that are too small, for example a signature under 10 KB. A clean signature can be smaller than that even at the best quality. The app then adds a little hidden data to the file to reach the minimum. Your signature looks exactly the same.',
  },
  {
    q: 'Which PDF mode should I choose?',
    a: 'There are three ways to make a PDF smaller. Fast Smart Mode shrinks the pictures and leaves the text alone, so try it first. Deep Compress works harder and also shrinks the fonts. It downloads about 12 MB the first time. Force Smaller turns every page into a picture. It can reach very small sizes, but small text may look blurry and you can no longer search or copy it.',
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
    q: 'What does 200, 300 or 600 DPI mean?',
    a: 'DPI is a number saved inside the photo file that says how large it should print. Some portals, such as the PAN card sites, ask for a certain DPI. The app writes the right number into your file for you.',
  },
  {
    q: 'Does adding my name and date change the photo size?',
    a: 'No. The photo keeps the exact size the portal asks for. Your picture moves into the upper part, and your name and date go on a white strip below it. Nothing is squashed or stretched.',
  },
  {
    q: 'Can I use iPhone HEIC photos?',
    a: 'Yes. Choose the photo as it is, and the app changes it to JPG on your device. The first time, it needs the internet to download the converter.',
  },
  {
    q: 'Where does my file go on an iPhone?',
    a: 'Download saves it in the Files app, usually in the Downloads folder. To keep a photo in the Photos app instead, tap Save to Photos or share, then Save Image.',
  },
  {
    q: 'Should I still check the official rules?',
    a: 'Yes, always. Exam boards, banks and embassies change their photo rules from time to time. Read the latest official notice before you submit your form.',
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
