import type {
  CustomImageSpec,
  DimensionUnit,
  ImageOutputFormat,
  ResolvedImageSpec,
} from '../types/portal';

const DPI_OPTIONS = [72, 96, 150, 200, 300, 600];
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
  return (
    <section
      aria-label="Custom dimensions and limits"
      className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">Custom Output Settings</h3>
        <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-blue-800 ring-1 ring-blue-200">
          Output: {resolvedSpec.widthPx}×{resolvedSpec.heightPx} px
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <label className="space-y-1">
          <span className="text-xs font-medium text-slate-700">Width</span>
          <input
            type="number"
            min={1}
            step="any"
            value={customSpec.width}
            onChange={(e) =>
              onChange((s) => ({ ...s, width: Math.max(0.1, Number(e.target.value) || 1) }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
          />
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-slate-700">Height</span>
          <input
            type="number"
            min={1}
            step="any"
            value={customSpec.height}
            onChange={(e) =>
              onChange((s) => ({ ...s, height: Math.max(0.1, Number(e.target.value) || 1) }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
          />
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-slate-700">Unit</span>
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
          <span className="text-xs font-medium text-slate-700">DPI</span>
          <select
            value={customSpec.dpi}
            onChange={(e) => onChange((s) => ({ ...s, dpi: Number(e.target.value) }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
          >
            {DPI_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {d} DPI
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-slate-700">Min KB (opt)</span>
          <input
            type="number"
            min={0}
            placeholder="None"
            value={customSpec.minKB ?? ''}
            onChange={(e) =>
              onChange((s) => ({
                ...s,
                minKB: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
              }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
          />
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-slate-700">Max KB</span>
          <input
            type="number"
            min={1}
            value={customSpec.maxKB}
            onChange={(e) =>
              onChange((s) => ({ ...s, maxKB: Math.max(1, Number(e.target.value) || 50) }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-700">Output Format:</span>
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
            {fmt === 'jpeg' ? 'JPG' : 'PNG'}
          </button>
        ))}
      </div>
    </section>
  );
}
