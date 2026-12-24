/**
 * Large optional engines are not part of the initial install. They are saved for
 * offline use the first time they are needed. Cache names match vite.config.ts.
 */
const ENGINES = {
  ghostscript: {
    cacheName: 'ghostscript-wasm-cache',
    pattern: /\/assets\/wghostscript[^/]*\.(?:wasm|js)$/,
    mainFile: /\.wasm$/,
  },
  heic: {
    cacheName: 'heic-decoder-cache',
    pattern: /\/assets\/heic-to-[^/]*\.js$/,
    mainFile: /\.js$/,
  },
} as const;

export type OfflineEngine = keyof typeof ENGINES;

/** Older saved files that a newly saved file of the same kind has replaced. */
export function findReplacedFiles(savedUrls: string[], currentUrls: string[]): string[] {
  const extension = (url: string) => url.slice(url.lastIndexOf('.'));
  const currentExtensions = new Set(currentUrls.map(extension));
  return savedUrls.filter(
    (url) => !currentUrls.includes(url) && currentExtensions.has(extension(url)),
  );
}

/** Engine files this page or worker has asked for so far. */
function requestedFiles(pattern: RegExp): string[] {
  const names = performance.getEntriesByType('resource').map((entry) => entry.name);
  return [...new Set(names)].filter((name) => pattern.test(name));
}

/** Drops stored copies of the engine and downloads them again. True if that worked. */
async function refetchEngine(engine: OfflineEngine): Promise<boolean> {
  const { cacheName, pattern } = ENGINES[engine];
  const urls = requestedFiles(pattern);
  try {
    for (const url of urls) {
      if (typeof caches !== 'undefined') await (await caches.open(cacheName)).delete(url);
      const response = await fetch(url, { cache: 'reload' });
      const type = response.headers.get('content-type') ?? '';
      if (!response.ok || type.includes('text/html')) return false;
      await response.arrayBuffer();
    }
  } catch {
    return false;
  }
  return urls.length > 0;
}

/**
 * Loads an engine, repairing it once if the stored copy is bad. A browser can hold on
 * to a "not found" page saved while the site was being updated, which would otherwise
 * keep the engine broken long after the file is back.
 */
export async function loadEngine<T>(engine: OfflineEngine, load: () => Promise<T>): Promise<T> {
  let loaded: T;
  try {
    loaded = await load();
  } catch (err) {
    if (!(await refetchEngine(engine))) throw err;
    loaded = await load();
  }
  void saveEngineForOffline(engine);
  return loaded;
}

/** True when the engine is already saved on this device. */
export async function isEngineSaved(engine: OfflineEngine): Promise<boolean> {
  const { cacheName, mainFile } = ENGINES[engine];
  try {
    if (!(await caches.has(cacheName))) return false;
    const keys = await (await caches.open(cacheName)).keys();
    return keys.some((request) => mainFile.test(request.url));
  } catch {
    return false;
  }
}

/**
 * Runs after an engine has loaded. On a first visit the service worker may not be in
 * charge yet, so the download would only sit in the browser's temporary cache. This
 * makes sure the files really are saved, and removes versions they replaced.
 */
async function saveEngineForOffline(engine: OfflineEngine): Promise<void> {
  if (!import.meta.env.PROD || typeof caches === 'undefined') return;
  const { cacheName, pattern } = ENGINES[engine];
  try {
    const urls = requestedFiles(pattern);
    const cache = await caches.open(cacheName);
    for (const url of urls) {
      if (!(await cache.match(url))) await cache.add(url);
    }
    const savedUrls = (await cache.keys()).map((request) => request.url);
    for (const url of findReplacedFiles(savedUrls, urls)) await cache.delete(url);
  } catch (err) {
    // Storage can be full or blocked; the engine still works while online
    console.warn(`Could not save the ${engine} engine for offline use`, err);
  }
}
