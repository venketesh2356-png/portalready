import { useEffect, useState, type ComponentType } from 'react';
import { Loader2 } from 'lucide-react';
import { useTr } from '../i18n';

interface LazyToolProps<P extends object> {
  /** Must be a constant function, or the tool would load again on every render */
  load: () => Promise<ComponentType<P>>;
  toolProps: P;
}

/** Downloads a tool the first time it is opened, so the first page appears sooner. */
export function LazyTool<P extends object>({ load, toolProps }: LazyToolProps<P>) {
  const tr = useTr();
  const [Tool, setTool] = useState<ComponentType<P> | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    setFailed(false);
    load().then(
      (loaded) => isCurrent && setTool(() => loaded),
      (err) => {
        console.error('A tool could not be loaded', err);
        if (isCurrent) setFailed(true);
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [load, attempt]);

  if (Tool) return <Tool {...toolProps} />;

  return (
    <div
      role={failed ? 'alert' : 'status'}
      className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-700 shadow-xs"
    >
      {failed ? (
        <>
          <p className="max-w-sm">
            {tr('This tool could not be loaded. Check your internet connection and try again. If that does not help, reload the page.')}
          </p>
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className="rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800"
          >
            {tr('Try again')}
          </button>
        </>
      ) : (
        <>
          <Loader2 className="h-5 w-5 animate-spin text-blue-700" aria-hidden="true" />
          <p>{tr('Opening the PDF tool...')}</p>
        </>
      )}
    </div>
  );
}
