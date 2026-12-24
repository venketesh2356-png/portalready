import { readFileSync, readdirSync } from 'node:fs';
import { parseAst } from 'vite';

/** Attributes and object keys whose text is translated where it is displayed */
const TEXT_KEYS = new Set([
  'label', 'shortLabel', 'headline', 'detail', 'sublabel', 'value', 'title', 'subtitle',
  'formatsLabel', 'desc', 'hint', 'message', 'q', 'a', 'description', 'note', 'tagline',
  'privacyHeadline', 'notificationDisclaimer', 'footerNote',
]);
const TEXT_LISTS = new Set(['badges', 'warnings']);
const TEXT_CALLS = new Set([
  'tr', 'report', 'onStatus', 'setProcessError', 'setFileError', 'setUploadNotice',
  'setBuildError', 'setCompressError',
]);

/** Text only developers see, or that reaches people through a friendlier message */
const NOT_SHOWN = new Set([
  'privacyDetail', 'decode failed', 'HTTP {}', 'Not a WebAssembly file', 'Cancelled',
  '"{}" is not bundled with this app.', 'Portal Document',
]);

const SOURCES = [
  'src/App.tsx',
  'src/config/brand.ts',
  'src/data/presets.ts',
  ...list('src/components'),
  ...list('src/lib'),
  ...list('src/utils'),
];

function list(dir) {
  return readdirSync(dir).filter((f) => /\.tsx?$/.test(f)).map((f) => `${dir}/${f}`);
}

/** Every string an expression can produce, with {} where a value is filled in. */
function textsOf(node) {
  switch (node?.type) {
    case 'Literal':
      return typeof node.value === 'string' ? [node.value] : [];
    case 'TemplateLiteral':
      return [node.quasis.map((q) => q.value.cooked).join('{}')];
    case 'ConditionalExpression':
      return [...textsOf(node.consequent), ...textsOf(node.alternate)];
    case 'LogicalExpression':
      return [...textsOf(node.left), ...textsOf(node.right)];
    case 'ArrayExpression':
      return node.elements.flatMap(textsOf);
    case 'SpreadElement':
      return textsOf(node.argument);
    case 'JSXExpressionContainer':
      return textsOf(node.expression);
    default:
      return [];
  }
}

/** Finds the English text people can see, mapped to the file it comes from. */
export function collectVisibleText() {
  const found = new Map();
  for (const file of SOURCES) {
    const add = (node) => {
      for (const text of textsOf(node)) {
        const words = text.replaceAll('{}', '');
        if (/[A-Za-z]{2,}/.test(words) && !NOT_SHOWN.has(text)) found.set(text, file);
      }
    };
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(visit);
      const name = node.callee?.property?.name ?? node.callee?.name;
      const addsToList =
        name === 'push' && ['warnings', 'list'].includes(node.callee.object?.name);
      if (node.type === 'CallExpression' && (TEXT_CALLS.has(name) || addsToList)) {
        node.arguments.forEach(add);
      }
      if (node.type === 'VariableDeclarator' && node.id.name === 'warnings') add(node.init);
      if (node.type === 'NewExpression' && /Error$/.test(name) && name !== 'DOMException') {
        node.arguments.forEach(add);
      }
      if (node.type === 'Property' && (TEXT_KEYS.has(node.key.name) || TEXT_LISTS.has(node.key.name))) {
        add(node.value);
      }
      if (node.type === 'JSXOpeningElement' && ['StatusCard', 'DropZone'].includes(node.name.name)) {
        for (const attr of node.attributes) {
          if (TEXT_KEYS.has(attr.name?.name) || TEXT_LISTS.has(attr.name?.name)) add(attr.value);
        }
      }
      for (const key in node) if (key !== 'loc') visit(node[key]);
    };
    visit(parseAst(readFileSync(file, 'utf8'), { lang: file.endsWith('x') ? 'tsx' : 'ts' }));
  }
  return found;
}
