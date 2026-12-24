import { RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { BRAND } from '../config/brand';
import { useTr } from '../i18n';

export function UpdateToast() {
  const tr = useTr();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(err) {
      // Keep non-fatal in case a browser restricts SW registration
      console.warn('Service worker registration skipped:', err);
    },
  });

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-2xl border border-slate-200 bg-slate-900 p-3.5 text-white shadow-xl sm:bottom-6"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold sm:text-sm">
            {tr(`New ${BRAND.name} update available`)}
          </p>
          <p className="text-[11px] text-slate-300">
            {tr('Reload when you finish your current edit.')}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => updateServiceWorker(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {tr('Reload')}
          </button>
          <button
            type="button"
            aria-label={tr('Dismiss update notification')}
            onClick={() => setNeedRefresh(false)}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
