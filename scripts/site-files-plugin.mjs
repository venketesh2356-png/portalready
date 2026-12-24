/** The public address of a page of the app, as written by src/App.tsx. */
function pagePaths(presetIds) {
  return ['/', '/?tab=batch', '/?tab=pdf', '/?tab=images-to-pdf', ...presetIds.map((id) => `/?preset=${id}`)];
}

export function buildSitemap(siteUrl, presetIds) {
  const urls = pagePaths(presetIds).map((path) => `  <url><loc>${siteUrl}${path}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;
}

export function buildRobots(siteUrl) {
  return `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`;
}

/** Writes the files search engines ask for, and full addresses for link previews. */
export function siteFilesPlugin({ siteUrl, presetIds }) {
  return {
    name: 'site-files',
    transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', siteUrl),
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: buildRobots(siteUrl) });
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: buildSitemap(siteUrl, presetIds) });
    },
  };
}
