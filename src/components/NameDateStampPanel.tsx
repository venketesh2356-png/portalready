import { CalendarDays } from 'lucide-react';
import type { DateStampFormat, NameDateStampOptions, StampStripStyle } from '../types/portal';
import { formatStampDate, splitStampRegion } from '../lib/stampRenderer';
import { Rich, useTr } from '../i18n';

interface NameDateStampPanelProps {
  value: NameDateStampOptions;
  outputWidthPx: number;
  outputHeightPx: number;
  isSignaturePreset?: boolean;
  onChange: (next: NameDateStampOptions) => void;
}

const DATE_FORMATS: DateStampFormat[] = ['DD-MM-YYYY', 'DD/MM/YYYY', 'DD MMM YYYY'];

export function NameDateStampPanel({
  value,
  outputWidthPx,
  outputHeightPx,
  isSignaturePreset = false,
  onChange,
}: NameDateStampPanelProps) {
  const tr = useTr();
  const split = splitStampRegion(outputWidthPx, outputHeightPx, value);
  const datePreview = formatStampDate(value.dateIso, value.dateFormat, value.includeDopPrefix);

  const update = <K extends keyof NameDateStampOptions>(key: K, nextVal: NameDateStampOptions[K]) => {
    onChange({ ...value, [key]: nextVal });
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
      <label className="flex cursor-pointer items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <CalendarDays className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            {tr('Add Name & Date Stamp')}
          </span>
          <p className="text-[11px] text-slate-600">
            {tr('Adds a white strip with your name and photo date (DOP) inside the exact photo size, for portals that ask for it.')}
          </p>
        </div>
        <input
          type="checkbox"
          checked={value.enabled}
          onChange={(e) => update('enabled', e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 rounded accent-blue-700"
        />
      </label>

      {value.enabled && (
        <div className="mt-3 space-y-3 border-t border-slate-200/80 pt-3">
          {isSignaturePreset && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
              {tr('Name & Date stamps are normally used on photographs, not signatures.')}
            </p>
          )}

          {/* Full Name */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="stamp-full-name" className="text-xs font-medium text-slate-700">
                {tr('Full Name')}
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={value.uppercase}
                  onChange={(e) => update('uppercase', e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-blue-700"
                />
                {tr('UPPERCASE')}
              </label>
            </div>
            <input
              id="stamp-full-name"
              type="text"
              maxLength={60}
              placeholder={tr('e.g., Aarav Kumar Sharma')}
              value={value.fullName}
              onChange={(e) => update('fullName', e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 placeholder:text-slate-400"
            />
          </div>

          {/* Date of Photograph + Format */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-700">{tr('Date of Photograph')}</span>
              <input
                type="date"
                value={value.dateIso}
                onChange={(e) => update('dateIso', e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-700">{tr('Date Format')}</span>
              <select
                value={value.dateFormat}
                onChange={(e) => update('dateFormat', e.target.value as DateStampFormat)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
              >
                {DATE_FORMATS.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {fmt}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Style & Prefix Controls */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-slate-700">{tr('Strip Height')}</span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['compact', 'standard'] as StampStripStyle[]).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => update('stripStyle', style)}
                    className={[
                      'rounded-lg border px-2 py-1.5 text-xs font-semibold capitalize transition-colors',
                      value.stripStyle === style
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
                    ].join(' ')}
                  >
                    {tr(style)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col justify-end gap-1.5">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={value.includeDopPrefix}
                  onChange={(e) => update('includeDopPrefix', e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-blue-700"
                />
                <span>
                  <Rich text={tr('Prefix with **“DOP: ”**')} />
                </span>
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={value.showDivider}
                  onChange={(e) => update('showDivider', e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-blue-700"
                />
                <span>{tr('1px black divider line')}</span>
              </label>
            </div>
          </div>

          <p className="rounded-lg border border-blue-200/80 bg-blue-50/70 px-2.5 py-1.5 text-[11px] text-blue-900">
            <Rich
              text={tr(
                `Exact output remains **${outputWidthPx}×${outputHeightPx} px** (photo ${split.photoWidthPx}×${split.photoHeightPx} px + stamp strip ${split.stripHeightPx} px)`,
              )}
            />
            {datePreview ? ` · ${tr('Date:')} ${datePreview}` : ''}
          </p>
        </div>
      )}
    </div>
  );
}
