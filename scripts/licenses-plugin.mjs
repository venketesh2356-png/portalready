import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const FILE_NAME = 'third-party-licenses.txt';
const RULE = '='.repeat(78);

/** Build tools whose own code ends up inside the shipped app */
const SHIPPED_BUILD_TOOLS = [
  'tailwindcss',
  'vite-plugin-pwa',
  'workbox-cacheable-response',
  'workbox-core',
  'workbox-expiration',
  'workbox-precaching',
  'workbox-routing',
  'workbox-strategies',
  'workbox-window',
];

/** Notices for code compiled into a package, beyond the package's own licence */
const EXTRA_NOTICES = {
  'pdfjs-dist': [
    'wasm/LICENSE_JBIG2',
    'wasm/LICENSE_PDFJS_JBIG2',
    'wasm/LICENSE_OPENJPEG',
    'wasm/LICENSE_PDFJS_OPENJPEG',
  ],
  '@wasmedia/wghostscript': ['dist/vendor/wopfs/LICENSE'],
};

function collectShippedPackages(root) {
  const { packages } = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
  const names = new Set();
  const queue = [...Object.keys(packages[''].dependencies), ...SHIPPED_BUILD_TOOLS];
  while (queue.length > 0) {
    const name = queue.pop();
    const entry = packages[`node_modules/${name}`];
    if (!entry || names.has(name)) continue;
    names.add(name);
    if (!SHIPPED_BUILD_TOOLS.includes(name)) queue.push(...Object.keys(entry.dependencies ?? {}));
  }
  return [...names].sort();
}

function readLicenseText(dir, name) {
  const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)/i.test(f));
  if (file) return readFileSync(join(dir, file), 'utf8').trim();
  const readme = readdirSync(dir).find((f) => /^readme/i.test(f));
  const section = readme && readFileSync(join(dir, readme), 'utf8').split(/^#+ licen[cs]e.*$/im)[1];
  if (section?.trim()) return section.trim();
  throw new Error(`No licence text found for "${name}". Add it before shipping this package.`);
}

/** Ghostscript's version is part of the resource paths compiled into the WASM file. */
export function readGhostscriptVersion(root) {
  const wasm = readFileSync(
    join(root, 'node_modules/@wasmedia/wghostscript/dist/wghostscript.wasm'),
  ).toString('latin1');
  const match = /share\/ghostscript\/(\d+)\.(\d+)\.(\d+)\//.exec(wasm);
  if (!match) throw new Error('Could not read the Ghostscript version from its WASM file.');
  return { version: match.slice(1).join('.'), tag: `gs${match.slice(1).join('')}` };
}

export function buildLicenseText(root, sourceCodeUrl = '') {
  const gs = readGhostscriptVersion(root);
  const sections = collectShippedPackages(root).map((name) => {
    const dir = join(root, 'node_modules', name);
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    const repo = (typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url) ?? '';
    const link = repo.replace(/^git\+/, '').replace(/\.git$/, '') || pkg.homepage || '';
    const texts = [readLicenseText(dir, name)];
    for (const extra of EXTRA_NOTICES[name] ?? []) {
      if (!existsSync(join(dir, extra))) throw new Error(`Missing notice ${name}/${extra}`);
      texts.push(`--- ${extra} ---\n\n${readFileSync(join(dir, extra), 'utf8').trim()}`);
    }
    const heading = `${name} ${pkg.version}\nLicence: ${pkg.license ?? 'see below'}${link ? `\n${link}` : ''}`;
    return `${RULE}\n${heading}\n${RULE}\n\n${texts.join('\n\n')}`;
  });

  const wrapper = JSON.parse(
    readFileSync(join(root, 'node_modules/@wasmedia/wghostscript/package.json'), 'utf8'),
  );
  return `OPEN-SOURCE SOFTWARE IN THIS APP

${sourceCodeUrl ? `This app is free software under the GNU Affero General Public License, version 3 or
later, and comes WITHOUT ANY WARRANTY. Its source code:

  ${sourceCodeUrl}

` : ''}This app includes the software listed below. Each part stays under its own licence.

Deep Compress uses Ghostscript, copyright Artifex Software, Inc., compiled to
WebAssembly by the wghostscript project. Both are free software under the GNU Affero
General Public License, version 3 or later, and come WITHOUT ANY WARRANTY. They are
included here unmodified. Their source code:

  Ghostscript ${gs.version}
  https://github.com/ArtifexSoftware/ghostpdl-downloads/releases/tag/${gs.tag}

  wghostscript ${wrapper.version} (wrapper and build scripts)
  https://gitlab.com/wasmedia/wghostscript/-/tree/v${wrapper.version}

iPhone (HEIC) photos are opened with heic-to, under the GNU Lesser General Public
License, version 3. It is included unmodified.

The full text of the GNU AGPL is under "@wasmedia/wghostscript" below, the GNU LGPL
is under "heic-to", and the GNU GPL is under "jszip".

${sections.join('\n\n\n')}
`;
}

/** Publishes every third-party notice with the app, always matching the installed versions. */
export function licensesPlugin({ sourceCodeUrl }) {
  let root = process.cwd();
  return {
    name: 'third-party-licenses',
    configResolved(config) {
      root = config.root;
    },
    configureServer(server) {
      server.middlewares.use(`/${FILE_NAME}`, (_req, res) => {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(buildLicenseText(root, sourceCodeUrl));
      });
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: FILE_NAME,
        source: buildLicenseText(root, sourceCodeUrl),
      });
      if (!sourceCodeUrl) {
        this.warn(
          'BRAND.sourceCodeUrl (src/config/brand.ts) is empty. Deep Compress uses AGPL software, which generally requires offering this app\'s source code to its users.',
        );
      }
    },
  };
}
