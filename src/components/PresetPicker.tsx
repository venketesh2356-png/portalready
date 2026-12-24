import { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, FileText, X, ChevronDown, ChevronUp, Info } from 'lucide-react';
import { PORTAL_PRESETS, PRESET_CATEGORIES } from '../data/presets';
import { BRAND } from '../config/brand';
import type { PortalPreset, PresetCategory } from '../types/portal';
import { useTr } from '../i18n';

interface PresetPickerProps {
  selectedId: string;
  onSelectPreset: (preset: PortalPreset) => void;
  onSelectCustom: () => void;
}

export function PresetPicker({
  selectedId,
  onSelectPreset,
  onSelectCustom,
}: PresetPickerProps) {
  const tr = useTr();
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | PresetCategory>('all');
  const [expanded, setExpanded] = useState(true);

  const selectedPreset = useMemo(
    () => PORTAL_PRESETS.find((p) => p.id === selectedId),
    [selectedId],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PORTAL_PRESETS.filter((preset) => {
      if (activeCategory === 'custom') return false;
      if (activeCategory !== 'all' && preset.category !== activeCategory) return false;
      if (!q) return true;
      return (
        preset.label.toLowerCase().includes(q) ||
        tr(preset.label).toLowerCase().includes(q) ||
        tr(preset.description).toLowerCase().includes(q) ||
        preset.specBadge.toLowerCase().includes(q) ||
        preset.description.toLowerCase().includes(q) ||
        preset.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [query, activeCategory, tr]);

  const trimmedQuery = query.trim().toLowerCase();
  const showCustomCard =
    activeCategory === 'custom' ||
    (activeCategory === 'all' && !trimmedQuery) ||
    (trimmedQuery.length >= 2 &&
      ['custom', 'manual', 'dimension', 'dpi', 'px', 'mm', 'cm', 'inch', 'png', 'jpg'].some(
        (kw) => kw.includes(trimmedQuery),
      ));

  return (
    <section
      aria-label={tr('Portal preset picker')}
      className="rounded-2xl border border-slate-200 bg-white shadow-xs"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900">
            {tr('1. Choose Portal Preset')}
          </h2>
          <p className="truncate text-xs text-slate-600">
            {tr('Selected:')}{' '}
            <span className="font-medium text-blue-700">
              {tr(selectedId === 'custom' ? 'Custom Dimensions & KB' : (selectedPreset?.label ?? ''))}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 sm:hidden"
          aria-expanded={expanded}
        >
          {expanded ? (
            <>
              {tr('Hide')} <ChevronUp className="h-3.5 w-3.5" />
            </>
          ) : (
            <>
              {tr('Change')} <ChevronDown className="h-3.5 w-3.5" />
            </>
          )}
        </button>
      </div>

      <div className={expanded ? 'block p-4 sm:p-5' : 'hidden p-4 sm:block sm:p-5'}>
        {/* Search bar */}
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (activeCategory === 'custom' && e.target.value.trim()) {
                setActiveCategory('all');
              }
            }}
            placeholder={tr('Search UPSC, PAN, Visa...')}
            aria-label={tr('Search portal presets')}
            className={`w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 text-sm text-slate-900 placeholder:text-sm placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 ${query ? 'pr-9' : 'pr-2'}`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={tr('Clear search')}
              className="absolute top-1/2 right-1 -translate-y-1/2 rounded-md p-2.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Category pills */}
        <div className="mt-3 flex flex-wrap gap-1.5 pb-1">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={[
              'shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors max-sm:min-h-9 pointer-coarse:min-h-9',
              activeCategory === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
            ].join(' ')}
          >
            {tr(`All (${PORTAL_PRESETS.length + 1})`)}
          </button>
          {PRESET_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={[
                'shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors max-sm:min-h-9 pointer-coarse:min-h-9',
                activeCategory === cat.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
              ].join(' ')}
            >
              {tr(cat.label)}
            </button>
          ))}
        </div>

        {/* Preset cards */}
        {/* The small padding keeps the selected card's outline from being cut off */}
        <div className="-mx-0.5 mt-2.5 grid max-h-72 grid-cols-1 gap-2 overflow-y-auto p-0.5 pr-1 sm:grid-cols-2">
          {showCustomCard && (
            <button
              type="button"
              onClick={() => {
                onSelectCustom();
                if (window.innerWidth < 640) setExpanded(false);
              }}
              className={[
                'flex flex-col items-start rounded-xl border p-3 text-left transition-all',
                selectedId === 'custom'
                  ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                  : 'border-slate-200 bg-white hover:border-blue-400 hover:bg-slate-50',
              ].join(' ')}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  {tr('Custom Size')}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                  {tr('Manual')}
                </span>
              </div>
              <span className="mt-1 text-xs text-slate-600">
                {tr('Set exact px, mm, cm or inches, DPI, Min/Max KB & JPG/PNG.')}
              </span>
            </button>
          )}

          {filtered.map((preset) => {
            const isActive = selectedId === preset.id;
            const isPdf = preset.kind === 'pdf';
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onSelectPreset(preset);
                  if (window.innerWidth < 640) setExpanded(false);
                }}
                className={[
                  'flex flex-col items-start rounded-xl border p-3 text-left transition-all',
                  isActive
                    ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                    : 'border-slate-200 bg-white hover:border-blue-400 hover:bg-slate-50',
                ].join(' ')}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{tr(preset.label)}</span>
                  {isPdf && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
                      <FileText className="h-2.5 w-2.5" aria-hidden="true" />
                      {tr('PDF Tool')}
                    </span>
                  )}
                </div>
                <span
                  className={[
                    'mt-1.5 inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium',
                    isActive
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-slate-100 text-slate-700',
                  ].join(' ')}
                >
                  {preset.specBadge}
                </span>
                <span className="mt-1 text-[11px] leading-snug text-slate-500">
                  {tr(preset.description)}
                </span>
              </button>
            );
          })}
        </div>

        {filtered.length === 0 && !showCustomCard && (
          <p className="py-6 text-center text-sm text-slate-500">
            {tr(`No matching presets for “${query}”. Try this instead:`)}{' '}
            <button
              type="button"
              onClick={onSelectCustom}
              className="font-semibold text-blue-700 underline underline-offset-2"
            >
              {tr('Custom Size')}
            </button>
          </p>
        )}

        <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span>{tr(BRAND.notificationDisclaimer)}</span>
        </p>
      </div>
    </section>
  );
}
