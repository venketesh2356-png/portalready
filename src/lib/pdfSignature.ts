const MARKER = [...'/ByteRange'].map((c) => c.charCodeAt(0));

/**
 * True when the file carries a digital signature, such as a DigiLocker or eSign PDF.
 * A signature has to list the exact parts of the file it covers in /ByteRange, stored
 * uncompressed, so checking those numbers also rules out empty signature boxes.
 */
export function hasDigitalSignature(bytes: Uint8Array): boolean {
  let at = bytes.indexOf(MARKER[0]);
  while (at !== -1) {
    if (MARKER.every((code, i) => bytes[at + i] === code)) {
      const text = String.fromCharCode(...bytes.subarray(at + MARKER.length, at + 120));
      const range = /^\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/.exec(text)?.slice(1).map(Number);
      if (range) {
        const [start, firstLength, resume, lastLength] = range;
        if (
          start === 0 &&
          firstLength > 0 &&
          resume > firstLength &&
          lastLength > 0 &&
          resume + lastLength <= bytes.length
        ) {
          return true;
        }
      }
    }
    at = bytes.indexOf(MARKER[0], at + 1);
  }
  return false;
}
