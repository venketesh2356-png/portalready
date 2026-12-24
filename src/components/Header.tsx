import { useState } from 'react';
import { Languages, ShieldCheck, WifiOff, Download, Share, SquarePlus, X } from 'lucide-react';
import { BRAND } from '../config/brand';
import { usePwaStatus } from '../hooks/usePwaStatus';
import { Rich, setLanguage, useLanguage, useTr } from '../i18n';

export function Header() {
  const tr = useTr();
  const { isOnline, isStandalone, canInstallNative, isIosSafari, promptInstall } = usePwaStatus();
  const language = useLanguage();
  const [showIosTip, setShowIosTip] = useState(false);

  const showInstallButton = !isStandalone && (canInstallNative || isIosSafari);

  const handleInstallClick = async () => {
    if (canInstallNative) {
      await promptInstall();
      return;
    }
    if (isIosSafari) {
      setShowIosTip((prev) => !prev);
    }
  };

  const handleLanguageClick = () => {
    setLanguage(language === 'hi' ? 'en' : 'hi').catch((err: unknown) => {
      console.warn('Could not switch language', err);
    });
  };

  return (
    <header className="border-b border-slate-200/80 bg-white">
      <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/icon.svg"
              alt=""
              width={40}
              height={40}
              className="h-10 w-10 shrink-0 rounded-xl shadow-xs"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                {BRAND.name}
              </h1>
              <p className="text-xs text-slate-600 sm:text-sm">{tr(BRAND.tagline)}</p>
            </div>
          </div>

          <div className="relative flex flex-wrap items-center gap-2">
            <button
              type="button"
              lang={language === 'hi' ? 'en' : 'hi'}
              onClick={handleLanguageClick}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100"
            >
              <Languages className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{language === 'hi' ? 'English' : 'हिन्दी'}</span>
            </button>
            {isOnline ? (
              <div
                className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800"
                role="status"
              >
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{tr(BRAND.privacyHeadline)}</span>
              </div>
            ) : (
              <div
                className="inline-flex w-fit items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900"
                role="status"
              >
                <WifiOff className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span>{tr('Offline Mode — Photo and PDF tools still work')}</span>
              </div>
            )}

            {showInstallButton && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tr('Install App')}</span>
              </button>
            )}

            {showIosTip && isIosSafari && (
              <div
                role="dialog"
                aria-label={tr('Install PortalReady on iOS')}
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700 shadow-lg sm:absolute sm:top-full sm:right-0 sm:z-40 sm:mt-2 sm:w-72"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-slate-900">{tr('Install on iPhone / iPad')}</p>
                  <button
                    type="button"
                    aria-label={tr('Close install instructions')}
                    onClick={() => setShowIosTip(false)}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <ol className="mt-2 space-y-2 leading-snug text-slate-600">
                  <li className="flex items-start gap-2">
                    <Share className="h-3.5 w-3.5 shrink-0 text-blue-700" aria-hidden="true" />
                    <span>
                      <Rich
                        text={tr(
                          'Tap **Share**. If you cannot see it, first open the menu button next to the web address.',
                        )}
                      />
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <SquarePlus className="h-3.5 w-3.5 shrink-0 text-blue-700" aria-hidden="true" />
                    <span>
                      <Rich
                        text={tr(
                          'Tap **Add to Home Screen**. If it is not in the list, tap **View More** or scroll down.',
                        )}
                      />
                    </span>
                  </li>
                </ol>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
