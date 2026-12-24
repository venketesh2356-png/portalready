import { CheckCircle2, AlertTriangle, XCircle, Download, Share } from 'lucide-react';
import { shareFiles, shareLabel } from '../lib/share';
import { formatExactBytes, formatKB } from '../lib/units';
import { useTr } from '../i18n';

export type StatusTone = 'pass' | 'warn' | 'fail';

interface StatusMetric {
  label: string;
  value: string;
  sublabel?: string;
}

interface StatusCardProps {
  tone: StatusTone;
  headline: string;
  detail?: string;
  metrics: StatusMetric[];
  filename: string;
  /** The finished file, offered through the share menu on phones and tablets */
  blob: Blob;
  downloadDisabled?: boolean;
  onDownload: () => void;
  extraAction?: React.ReactNode;
  badges?: string[];
  /** Raw byte readout helper */
  finalBytes?: number;
}

const TONE_STYLES: Record<
  StatusTone,
  { wrap: string; iconColor: string; badge: string; label: string }
> = {
  pass: {
    wrap: 'border-emerald-200 bg-emerald-50/70',
    iconColor: 'text-emerald-600',
    badge: 'bg-emerald-600 text-white',
    label: 'PASS',
  },
  warn: {
    wrap: 'border-amber-200 bg-amber-50/80',
    iconColor: 'text-amber-600',
    badge: 'bg-amber-600 text-white',
    label: 'REVIEW',
  },
  fail: {
    wrap: 'border-rose-200 bg-rose-50/80',
    iconColor: 'text-rose-600',
    badge: 'bg-rose-600 text-white',
    label: 'ADJUST',
  },
};

export function StatusCard({
  tone,
  headline,
  detail,
  metrics,
  filename,
  blob,
  downloadDisabled = false,
  onDownload,
  extraAction,
  badges = [],
  finalBytes,
}: StatusCardProps) {
  const tr = useTr();
  const styles = TONE_STYLES[tone];
  const share = shareLabel([{ blob, filename }]);
  const Icon = tone === 'pass' ? CheckCircle2 : tone === 'warn' ? AlertTriangle : XCircle;

  return (
    <div className={`rounded-2xl border p-4 shadow-xs sm:p-5 ${styles.wrap}`}>
      <div className="flex items-start gap-2.5">
        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${styles.iconColor}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide ${styles.badge}`}>
              {tr(styles.label)}
            </span>
            <p className="text-sm font-semibold text-slate-900">{tr(headline)}</p>
          </div>
          {detail && <p className="mt-1 text-xs leading-relaxed text-slate-700">{tr(detail)}</p>}
        </div>
      </div>

      {/* Metrics grid */}
      <dl className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="rounded-xl border border-white/80 bg-white/90 px-3 py-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
          >
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              {tr(metric.label)}
            </dt>
            <dd className="mt-0.5 text-sm font-bold text-slate-900">{tr(metric.value)}</dd>
            {metric.sublabel && (
              <dd className="text-[11px] text-slate-500">{tr(metric.sublabel)}</dd>
            )}
          </div>
        ))}
      </dl>

      {badges.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {badges.map((text) => (
            <span
              key={text}
              className="rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200/80"
            >
              {tr(text)}
            </span>
          ))}
        </div>
      )}

      {/* Download CTA */}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <button
          type="button"
          disabled={downloadDisabled}
          onClick={onDownload}
          className="inline-flex w-full flex-1 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{tr(`Download ${filename}`)}</span>
        </button>
        {share && (
          <button
            type="button"
            disabled={downloadDisabled}
            onClick={() => shareFiles([{ blob, filename }], onDownload)}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-3 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Share className="h-4 w-4 shrink-0" aria-hidden="true" />
            {tr(share)}
          </button>
        )}
        {extraAction}
      </div>

      {finalBytes !== undefined && (
        <p className="mt-2 text-center text-[11px] text-slate-500">
          {tr(`Exact output: ${formatKB(finalBytes)} (${formatExactBytes(finalBytes)}) — 1 KB = 1,024 B shown; limits verified strictly.`)}
        </p>
      )}
    </div>
  );
}
