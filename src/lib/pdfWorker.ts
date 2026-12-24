// The order matters: the stand-ins must exist before pdf.js starts
import './pdfPolyfills';
import 'pdfjs-dist/legacy/build/pdf.worker.min.mjs';
