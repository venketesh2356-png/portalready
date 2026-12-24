import { useCallback, useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Layers, FileDown, Images, Lock } from 'lucide-react';
import { Header } from './components/Header';
import { UpdateToast } from './components/UpdateToast';
import { PhotoSignatureTab } from './components/PhotoSignatureTab';
import { BatchResizeTab } from './components/BatchResizeTab';
import { LazyTool } from './components/LazyTool';
import { FaqSection } from './components/FaqSection';
import { BRAND, LICENSES_URL } from './config/brand';
import { findPresetById, isPdfPreset } from './data/presets';
import { loadLastPreset, saveLastPreset } from './lib/remembered';
import { parseUrlState } from './lib/urlState';
import type { PortalPreset, WorkspaceTab } from './types/portal';
import { useTr } from './i18n';

const TABS: Array<{ id: WorkspaceTab; label: string; shortLabel: string; icon: typeof ImageIcon }> = [
  { id: 'photo', label: 'Photo & Signature', shortLabel: 'Photo', icon: ImageIcon },
  { id: 'batch', label: 'Batch Resize', shortLabel: 'Batch', icon: Layers },
  { id: 'pdf', label: 'PDF Compressor', shortLabel: 'PDF', icon: FileDown },
  { id: 'images-to-pdf', label: 'Images to PDF', shortLabel: 'Img→PDF', icon: Images },
];

// Both need large PDF libraries that most visitors, who only want a photo, never use
const loadPdfTab = () => import('./components/PdfCompressorTab').then((m) => m.PdfCompressorTab);
const loadImagesToPdfTab = () => import('./components/ImagesToPdfTab').then((m) => m.ImagesToPdfTab);
const NO_PROPS = {};

export function App() {
  const tr = useTr();
  const [initial] = useState(() => parseUrlState(window.location.search, loadLastPreset()));
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(initial.tab);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(initial.presetId);
  const [pdfPresetState, setPdfPresetState] = useState<{
    id: string | null;
    targetKB: number | null;
    grayscale: boolean | undefined;
    label: string | null;
    /** Changes on every pick, so choosing the same preset again re-applies it */
    pickCount: number;
  }>({
    id: initial.pdfPresetId,
    targetKB: initial.pdfTargetKB,
    grayscale: initial.pdfGrayscale,
    label: initial.pdfPresetLabel,
    pickCount: 0,
  });

  const openedTabs = useRef(new Set<WorkspaceTab>());
  openedTabs.current.add(activeTab);

  // Update dynamic document.title, meta description, and shareable URL query param
  useEffect(() => {
    const url = new URL(window.location.href);
    let title: string;
    let desc: string = BRAND.description;

    if (activeTab === 'photo') {
      if (selectedPresetId === 'custom') {
        title = `Custom Photo & Signature Resizer — ${BRAND.name}`;
        url.searchParams.set('preset', 'custom');
        url.searchParams.delete('tab');
      } else {
        const preset = findPresetById(selectedPresetId);
        if (preset) {
          title = `${preset.label} Resizer (${preset.specBadge}) — ${BRAND.name}`;
          desc = `${preset.description} 100% local in your browser — zero uploads.`;
          url.searchParams.set('preset', preset.id);
          url.searchParams.delete('tab');
        } else {
          title = `${BRAND.name} — Private Photo, Signature & PDF Resizer`;
        }
      }
    } else if (activeTab === 'batch') {
      const preset = selectedPresetId === 'custom' ? null : findPresetById(selectedPresetId);
      title = preset
        ? `Batch ${preset.label} Resizer — ${BRAND.name}`
        : `Batch Photo & Document Resizer (ZIP) — ${BRAND.name}`;
      desc =
        'Resize and compress up to 25 photos or documents to exact portal presets locally in your browser and download as a ZIP.';
      url.searchParams.set('tab', 'batch');
      if (selectedPresetId) {
        url.searchParams.set('preset', selectedPresetId);
      } else {
        url.searchParams.delete('preset');
      }
    } else if (activeTab === 'pdf') {
      title = pdfPresetState.label
        ? `${pdfPresetState.label} — ${BRAND.name}`
        : `PDF Compressor to Exact KB — ${BRAND.name}`;
      desc =
        'Compress scanned PDFs to 100 KB, 200 KB, 300 KB, 500 KB, 1 MB or custom limits directly inside your browser.';
      if (pdfPresetState.id) {
        url.searchParams.set('preset', pdfPresetState.id);
        url.searchParams.delete('tab');
      } else {
        url.searchParams.delete('preset');
        url.searchParams.set('tab', 'pdf');
      }
    } else {
      title = `Images to Portal PDF (Exact KB Limit) — ${BRAND.name}`;
      desc =
        'Combine multiple ID photos or certificates into a single A4 or fit-to-image PDF under any KB cap locally in your browser.';
      url.searchParams.delete('preset');
      url.searchParams.set('tab', 'images-to-pdf');
    }

    document.title = title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', desc);

    window.history.replaceState(null, '', url.pathname + url.search);
  }, [activeTab, selectedPresetId, pdfPresetState.id, pdfPresetState.label]);

  const handleSelectPreset = useCallback((preset: PortalPreset) => {
    if (isPdfPreset(preset)) {
      setPdfPresetState((prev) => ({
        id: preset.id,
        targetKB: preset.maxKB,
        grayscale: preset.defaultGrayscale,
        label: preset.label,
        pickCount: prev.pickCount + 1,
      }));
      setActiveTab('pdf');
      return;
    }
    setSelectedPresetId(preset.id);
    saveLastPreset(preset.id);
    setActiveTab((prev) => (prev === 'batch' ? 'batch' : 'photo'));
  }, []);

  const handleSelectCustom = useCallback(() => {
    setSelectedPresetId('custom');
    saveLastPreset('custom');
    setActiveTab((prev) => (prev === 'batch' ? 'batch' : 'photo'));
  }, []);

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TABS[(idx + step + TABS.length) % TABS.length].id;
    setActiveTab(next);
    // Focus must follow, or the next arrow press starts from the old tab again
    document.getElementById(`tab-${next}`)?.focus();
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Header />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 sm:px-6 sm:pt-7">
        {/* Clean Tabbed Navigation */}
        <nav aria-label={tr('Tool modes')} className="mb-5">
          <div
            role="tablist"
            aria-label={tr('PortalReady modes')}
            className="grid grid-cols-4 gap-1 rounded-2xl border border-slate-200 bg-slate-100/90 p-1 sm:gap-1.5 sm:p-1.5"
          >
            {TABS.map((tab, idx) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`tab-${tab.id}`}
                  role="tab"
                  type="button"
                  aria-selected={isSelected}
                  aria-controls={`panel-${tab.id}`}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={[
                    'flex flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-[11px] font-semibold transition-all sm:flex-row sm:gap-2 sm:px-3 sm:py-2.5 sm:text-sm',
                    isSelected
                      ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80'
                      : 'text-slate-600 hover:bg-white/60 hover:text-slate-900',
                  ].join(' ')}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">{tr(tab.label)}</span>
                  <span className="truncate sm:hidden">{tr(tab.shortLabel)}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Keep panels mounted via hidden toggle so users keep work when switching tabs */}
        <div
          id="panel-photo"
          role="tabpanel"
          aria-labelledby="tab-photo"
          hidden={activeTab !== 'photo'}
        >
          <PhotoSignatureTab
            selectedPresetId={selectedPresetId}
            onSelectPreset={handleSelectPreset}
            onSelectCustom={handleSelectCustom}
          />
        </div>

        <div
          id="panel-batch"
          role="tabpanel"
          aria-labelledby="tab-batch"
          hidden={activeTab !== 'batch'}
        >
          <BatchResizeTab
            selectedPresetId={selectedPresetId}
            onSelectPreset={handleSelectPreset}
            onSelectCustom={handleSelectCustom}
          />
        </div>

        <div
          id="panel-pdf"
          role="tabpanel"
          aria-labelledby="tab-pdf"
          hidden={activeTab !== 'pdf'}
        >
          {openedTabs.current.has('pdf') && (
            <LazyTool
              load={loadPdfTab}
              toolProps={{
                presetTargetKB: pdfPresetState.targetKB,
                presetGrayscale: pdfPresetState.grayscale,
                presetLabel: pdfPresetState.label,
                presetPickCount: pdfPresetState.pickCount,
              }}
            />
          )}
        </div>

        <div
          id="panel-images-to-pdf"
          role="tabpanel"
          aria-labelledby="tab-images-to-pdf"
          hidden={activeTab !== 'images-to-pdf'}
        >
          {openedTabs.current.has('images-to-pdf') && (
            <LazyTool load={loadImagesToPdfTab} toolProps={NO_PROPS} />
          )}
        </div>
      </main>

      <FaqSection />

      <footer className="mt-auto border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>
              <strong className="font-semibold text-slate-700">{BRAND.name}</strong> —{' '}
              {tr(BRAND.footerNote)}
            </span>
          </div>
          <div className="max-w-md text-[11px] leading-snug text-slate-500 sm:text-right">
            <p>{tr(BRAND.notificationDisclaimer)}</p>
            <p className="mt-1 space-x-3">
              <a href={LICENSES_URL} target="_blank" rel="noreferrer" className="underline">
                {tr('Open-source licences')}
              </a>
              {BRAND.sourceCodeUrl && (
                <a href={BRAND.sourceCodeUrl} target="_blank" rel="noreferrer" className="underline">
                  {tr('Source code')}
                </a>
              )}
            </p>
          </div>
        </div>
      </footer>

      <UpdateToast />
    </div>
  );
}
export default App;
