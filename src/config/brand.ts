export const BRAND = {
  name: 'PortalReady',
  tagline: 'Exact photo, signature & PDF sizes for government, exam & visa portals',
  privacyHeadline: '100% Local — Your files never leave your device',
  privacyDetail:
    'No uploads, no servers, no account. Every crop, cleanup, and compression runs strictly inside your browser.',
  description:
    'Free, 100% client-side resizer and compressor for UPSC, SSC, IBPS, NEET, JEE, PAN, Passport Seva, US Visa, Schengen, UK Passport photos, signatures, and PDF size limits.',
  /** Public address, used for link previews and the files search engines read */
  siteUrl: 'https://portalready.netlify.app',
  filenamePrefix: 'portalready',
  notificationDisclaimer:
    'Portal requirements can change each notification cycle. Always double-check dimensions, DPI, and KB limits against the latest official notification before submitting.',
  footerNote:
    'Ad-free utility. Works offline once loaded; Deep Compress and HEIC photos after their first use.',
  /**
   * Public address of this app's source code, shown in the footer and FAQ when set.
   * Deep Compress uses AGPL software, which generally requires offering it.
   */
  sourceCodeUrl: 'https://github.com/venketesh2356-png/portalready' as string,
} as const;

/** Written at build time by scripts/licenses-plugin.mjs */
export const LICENSES_URL = '/third-party-licenses.txt';
