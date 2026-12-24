/// <reference lib="webworker" />
import { initWGhostscript, type WGhostscriptInstance } from '@wasmedia/wghostscript';

export interface GsPassRequest {
  id: number;
  type: 'compressPass';
  inputBytes: Uint8Array;
  args: string[];
  paramsPs?: string;
}

export type GsWorkerMessage =
  | {
      id: number;
      kind: 'progress';
      stage: 'loading-engine' | 'optimizing';
      message: string;
    }
  | {
      id: number;
      kind: 'result';
      ok: true;
      outputBytes: Uint8Array;
      stdout: string;
      stderr: string;
    }
  | {
      id: number;
      kind: 'result';
      ok: false;
      error: string;
    };

const PASSWORD_ERROR = /requires a password|Password did not work|Cannot decrypt/;
const UNREADABLE_INPUT = /Couldn't initialise file/;
const PDF_OPENED = /^Processing pages \d+ through \d+\./m;
const PAGE_LOST =
  /Couldn't get page info|page not found|Page drawing error occurred|page will be missing/;
const NOISE =
  /^(GPL Ghostscript [\d.]+ \(\d{4}-|Copyright \(C\)|This software is supplied|see the file COPYING|Processing pages |Page \d+$|Loading font )/;

function filterMessages(stdout: string, stderr: string): string {
  return `${stdout}\n${stderr}`
    .split('\n')
    .filter((line) => line.trim() && !NOISE.test(line))
    .join('\n')
    .trim();
}

let gsInstancePromise: Promise<WGhostscriptInstance> | null = null;

function ensureGhostscript(requestId: number): Promise<WGhostscriptInstance> {
  if (!gsInstancePromise) {
    self.postMessage({
      id: requestId,
      kind: 'progress',
      stage: 'loading-engine',
      message: 'Downloading local Ghostscript engine (~11 MB, one-time)...',
    } satisfies GsWorkerMessage);

    gsInstancePromise = initWGhostscript({
      onProgress: (stage) => {
        if (stage === 'initializing') {
          self.postMessage({
            id: requestId,
            kind: 'progress',
            stage: 'loading-engine',
            message: 'Starting local Ghostscript WASM engine...',
          } satisfies GsWorkerMessage);
        }
      },
    });

    gsInstancePromise.catch(() => {
      gsInstancePromise = null;
    });
  }
  return gsInstancePromise;
}

self.addEventListener('message', async (event: MessageEvent<GsPassRequest>) => {
  const req = event.data;
  if (!req || req.type !== 'compressPass') return;

  try {
    const gs = await ensureGhostscript(req.id);

    self.postMessage({
      id: req.id,
      kind: 'progress',
      stage: 'optimizing',
      message: 'Rebuilding PDF & subsetting fonts locally...',
    } satisfies GsWorkerMessage);

    const inputs = new Map<string, Uint8Array>();
    if (req.paramsPs) {
      inputs.set('params.ps', new TextEncoder().encode(req.paramsPs));
    }
    inputs.set('input.pdf', req.inputBytes);

    const res = await gs.execute(req.args, inputs);
    const combined = `${res.stderr}\n${res.stdout}`;

    if (PASSWORD_ERROR.test(combined)) {
      throw new Error('This PDF is encrypted — remove the password before compressing.');
    }
    if (res.exitCode !== 0 || UNREADABLE_INPUT.test(combined)) {
      const detail = filterMessages(res.stdout, res.stderr);
      throw new Error(detail || `Ghostscript exited with code ${res.exitCode}`);
    }
    if (!PDF_OPENED.test(res.stdout)) {
      const detail = filterMessages(res.stdout, res.stderr);
      throw new Error(detail || 'Ghostscript could not open this file as a PDF.');
    }
    if (PAGE_LOST.test(combined)) {
      const detail = filterMessages(res.stdout, res.stderr);
      throw new Error(`Ghostscript skipped a page while rewriting: ${detail}`);
    }

    const out = res.outputFiles.get('out.pdf');
    if (!out || out.byteLength === 0) {
      throw new Error('Ghostscript did not produce an output PDF.');
    }

    // Ensure transferable buffer belongs exclusively to this Uint8Array slice
    const outputBytes =
      out.byteOffset === 0 && out.byteLength === out.buffer.byteLength
        ? out
        : out.slice();

    self.postMessage(
      {
        id: req.id,
        kind: 'result',
        ok: true,
        outputBytes,
        stdout: res.stdout,
        stderr: res.stderr,
      } satisfies GsWorkerMessage,
      [outputBytes.buffer],
    );
  } catch (err) {
    self.postMessage({
      id: req.id,
      kind: 'result',
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    } satisfies GsWorkerMessage);
  }
});
