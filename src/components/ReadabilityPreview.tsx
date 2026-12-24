import { useState } from 'react';
import { ZoomIn } from 'lucide-react';
import { useTr } from '../i18n';

interface ReadabilityPreviewProps {
  /** The whole first page */
  pageUrl: string;
  /** Part of that page at full size, for judging whether small text is readable */
  zoomUrl?: string | null;
}

export function ReadabilityPreview({ pageUrl, zoomUrl }: ReadabilityPreviewProps) {
  const tr = useTr();
  // Remembering which picture was zoomed means a new result starts at the full page again
  const [zoomedUrl, setZoomedUrl] = useState<string | null>(null);
  const isZoomed = Boolean(zoomUrl) && zoomedUrl === zoomUrl;

  const buttonClass = (active: boolean) =>
    [
      'inline-flex items-center gap-0.5 rounded-md px-2 py-0.5 transition-colors max-sm:min-h-9 pointer-coarse:min-h-9 max-sm:px-3 pointer-coarse:px-3',
      active ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600',
    ].join(' ');

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-5">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-700">{tr('Page 1 Readability Preview')}</p>
        {zoomUrl && (
          <div className="inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[10px] font-semibold">
            <button
              type="button"
              aria-pressed={!isZoomed}
              onClick={() => setZoomedUrl(null)}
              className={buttonClass(!isZoomed)}
            >
              {tr('Full')}
            </button>
            <button
              type="button"
              aria-pressed={isZoomed}
              onClick={() => setZoomedUrl(zoomUrl)}
              className={buttonClass(isZoomed)}
            >
              <ZoomIn className="h-2.5 w-2.5" aria-hidden="true" />
              {tr('100% Zoom')}
            </button>
          </div>
        )}
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-100 p-3">
        {isZoomed && zoomUrl ? (
          // Never shrunk to fit: a narrow phone scrolls sideways, so 100% really is 100%
          <img
            src={zoomUrl}
            alt={tr('Compressed PDF page 1 100% text sharpness crop')}
            className="mx-auto max-w-none rounded-sm border border-slate-300 bg-white shadow-sm"
          />
        ) : (
          <img
            src={pageUrl}
            alt={tr('Compressed PDF page 1 preview')}
            className="mx-auto max-h-60 w-auto rounded-sm bg-white shadow-sm"
          />
        )}
      </div>
    </div>
  );
}
