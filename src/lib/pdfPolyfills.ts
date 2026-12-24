/**
 * pdf.js's legacy build brings its own stand-ins for most new browser features, but
 * not these two, which Safari before 17.4 and Chrome before 114-119 do not have.
 * Must be imported before pdf.js, on the page and inside its worker.
 */
interface Resolvers {
  promise: Promise<unknown>;
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
}

export function promiseWithResolvers(): Resolvers {
  let resolve!: Resolvers['resolve'];
  let reject!: Resolvers['reject'];
  const promise = new Promise<unknown>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const PromiseCtor = Promise as unknown as { withResolvers?: () => Resolvers };
if (typeof PromiseCtor.withResolvers !== 'function') {
  PromiseCtor.withResolvers = promiseWithResolvers;
}

/**
 * Copies instead of moving, so the original buffer stays usable. pdf.js throws the
 * original away, so the only cost is a short-lived copy.
 */
export function copyToFixedLength(buffer: ArrayBuffer, newLength = buffer.byteLength): ArrayBuffer {
  if (newLength <= buffer.byteLength) return buffer.slice(0, newLength);
  const copy = new Uint8Array(newLength);
  copy.set(new Uint8Array(buffer));
  return copy.buffer;
}

const bufferProto = ArrayBuffer.prototype as { transferToFixedLength?: (n?: number) => ArrayBuffer };
if (typeof bufferProto.transferToFixedLength !== 'function') {
  bufferProto.transferToFixedLength = function (this: ArrayBuffer, newLength?: number) {
    return copyToFixedLength(this, newLength);
  };
}
