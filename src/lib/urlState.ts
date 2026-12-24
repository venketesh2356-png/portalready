import { findPresetById, isPdfPreset } from '../data/presets';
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

/** Reads ?preset= and ?tab= from a shared link. */
export function parseUrlState(search: string): InitialUrlState {
  const params = new URLSearchParams(search);
  const presetParam = params.get('preset');
  const tab = WORKSPACE_TABS.find((t) => t === params.get('tab')) ?? 'photo';
  const matched = findPresetById(presetParam);

  if (matched && isPdfPreset(matched)) {
    return {
      tab: 'pdf',
      presetId: 'upsc-photo',
      pdfPresetId: matched.id,
      pdfTargetKB: matched.maxKB,
      pdfGrayscale: matched.defaultGrayscale,
      pdfPresetLabel: matched.label,
    };
  }

  return {
    tab,
    presetId: presetParam === 'custom' ? 'custom' : (matched?.id ?? 'upsc-photo'),
    pdfPresetId: null,
    pdfTargetKB: null,
    pdfGrayscale: undefined,
    pdfPresetLabel: null,
  };
}
