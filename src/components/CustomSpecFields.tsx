import type {
  CustomImageSpec,
  DimensionUnit,
  ImageOutputFormat,
  ResolvedImageSpec,
} from '../types/portal';
import { customSizeLimits } from '../lib/units';
import { NumberField } from './NumberField';
import { useTr } from '../i18n';

const DPI_OPTIONS = [72, 96, 150, 200, 300, 600];
const MAX_IMAGE_KB = 20480;
const UNIT_OPTIONS: DimensionUnit[] = ['px', 'mm', 'cm', 'in'];

interface CustomSpecFieldsProps {
  customSpec: CustomImageSpec;
  resolvedSpec: ResolvedImageSpec;
  onChange: (updater: (prev: CustomImageSpec) => CustomImageSpec) => void;
}

export function CustomSpecFields({
  customSpec,
  resolvedSpec,
  onChange,
}: CustomSpecFieldsProps) {
  const tr = useTr();
  const sizeLimits = customSizeLimits(customSpec.unit, customSpec.dpi);
  const minAboveMax = customSpec.minKB !== null && customSpec.minKB > customSpec.maxKB;

  return (
    <section
      aria-label={tr('Custom dimensions and limits')}
      className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">{tr('Custom Output Settings')}</h3>
        <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-blue-800 ring-1 ring-blue-200">
          {tr(`Output: ${resolvedSpec.widthPx}×${resolvedSpec.heightPx} px`)}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <label className="space-y-1">
          <span className="text-xs font-medium text-slate-700">{tr('Width')}</span>
          <NumberField
            value={customSpec.width}
            min={sizeLimits.min}
            max={sizeLimits.max}
            onCommit={(v) => v !== null && onChange((s) => ({ ...s, width: v }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
          />
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-slate-700">{tr('Height')}</span>
          <NumberField
            value={customSpec.height}
            min={sizeLimits.min}
            max={sizeLimits.max}
            onCommit={(v) => v !== null && onChange((s) => ({ ...s, height: v }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
          />
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-slate-700">{tr('Unit')}</span>
          <select
            value={customSpec.unit}
            onChange={(e) =>
              onChange((s) => ({ ...s, unit: e.target.value as DimensionUnit }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
          >
            {UNIT_OPTIONS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-slate-700">{tr('DPI')}</span>
          <select
            value={customSpec.dpi}
            onChange={(e) => onChange((s) => ({ ...s, dpi: Number(e.target.value) }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
          >
            {DPI_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {tr(`${d} DPI`)}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-slate-700">{tr('Min KB (opt)')}</span>
          <NumberField
            value={customSpec.minKB}
            min={0}
            max={MAX_IMAGE_KB}
            allowEmpty
            placeholder={tr('None')}
            onCommit={(v) => onChange((s) => ({ ...s, minKB: v }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
          />
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-slate-700">{tr('Max KB')}</span>
          <NumberField
            value={customSpec.maxKB}
            min={1}
            max={MAX_IMAGE_KB}
            onCommit={(v) => v !== null && onChange((s) => ({ ...s, maxKB: v }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
          />
        </label>
      </div>

      {minAboveMax && (
        <p className="mt-2 text-xs font-medium text-amber-800">
          {tr(`Min KB is higher than Max KB, so ${customSpec.maxKB} KB is used for both.`)}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-700">{tr('Output Format:')}</span>
        {(['jpeg', 'png'] as ImageOutputFormat[]).map((fmt) => (
          <button
            key={fmt}
            type="button"
            onClick={() => onChange((s) => ({ ...s, format: fmt }))}
            className={[
              'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
              customSpec.format === fmt
                ? 'bg-blue-700 text-white'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
            ].join(' ')}
          >
            {fmt === 'jpeg' ? tr('JPG') : tr('PNG')}
          </button>
        ))}
      </div>
    </section>
  );
}
