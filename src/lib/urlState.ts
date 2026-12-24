import { findPresetById, isImagePreset, isPdfPreset } from '../data/presets';
import type { WorkspaceTab } from '../types/portal';

const WORKSPACE_TABS: readonly WorkspaceTab[] = ['photo', 'batch', 'pdf', 'images-to-pdf'];

export interface InitialUrlState {
  tab: WorkspaceTab;
  presetId: string;
  pdfPresetId: string | null;
  pdfTargetKB: number | null;
  pdfGrayscale: boolean | undefined;
  pdfPresetLabel: string | null;
}

/** Reads ?preset= and ?tab= from a shared link; without a preset, the last one used is kept. */
export function parseUrlState(search: string, lastPresetId: string | null = null): InitialUrlState {
  const params = new URLSearchParams(search);
  const presetParam = params.get('preset');
  const tab = WORKSPACE_TABS.find((t) => t === params.get('tab')) ?? 'photo';
  const matched = findPresetById(presetParam);
  const last = findPresetById(lastPresetId);
  const fallbackId =
    lastPresetId === 'custom' ? 'custom' : last && isImagePreset(last) ? last.id : 'upsc-photo';

  if (matched && isPdfPreset(matched)) {
    return {
      tab: 'pdf',
      presetId: fallbackId,
      pdfPresetId: matched.id,
      pdfTargetKB: matched.maxKB,
      pdfGrayscale: matched.defaultGrayscale,
      pdfPresetLabel: matched.label,
    };
  }

  return {
    tab,
    presetId: presetParam === 'custom' ? 'custom' : (matched?.id ?? fallbackId),
    pdfPresetId: null,
    pdfTargetKB: null,
    pdfGrayscale: undefined,
    pdfPresetLabel: null,
  };
}
