import { useEffect, useState } from 'react';
import { Check, Copy, Download, Smartphone, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { copyTextSafe } from '../../utils/clipboard';
import { usePWAInstall } from './usePWAInstall';

export function PWAInstallButton() {
  const { locale } = useI18n();
  const {
    canPromptInstall,
    isIosSafari,
    isInstalled,
    showIosGuide,
    setShowIosGuide,
    triggerInstall,
  } = usePWAInstall();
  const [showManualGuide, setShowManualGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const modalOpen = showIosGuide || showManualGuide;

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowIosGuide(false);
        setShowManualGuide(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, setShowIosGuide]);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    const outcome = await triggerInstall();
    if (outcome === 'unavailable') {
      setShowManualGuide(true);
    }
  };

  const currentUrl = typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <div className="relative">
      <button
        type="button"
        title={canPromptInstall ? 'Install directly to your device' : 'View phone installation instructions'}
        onClick={() => void handleClick()}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] text-xs font-medium bg-parchment-card border border-line rounded-lg hover:border-burgundy text-ink cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 text-burgundy shrink-0" aria-hidden="true" />
        <span>{locale === 'bn' ? 'অ্যাপ ইনস্টল করুন' : 'Install App'}</span>
      </button>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={locale === 'bn' ? 'ফোনে অ্যাপ ইনস্টল নির্দেশিকা' : 'Install on Phone Instructions'}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowIosGuide(false);
              setShowManualGuide(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md bg-surface border border-line rounded-2xl shadow-xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
              <div className="flex items-center gap-2 font-display-serif text-lg font-semibold text-ink">
                <Smartphone className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
                <span>
                  {locale === 'bn'
                    ? 'আপনার ফোনে অ্যাপ হিসেবে ইনস্টল করুন'
                    : 'Install Viva Examiner on Your Phone'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowIosGuide(false);
                  setShowManualGuide(false);
                }}
                aria-label="Close install guide"
                className="p-1.5 rounded-lg text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-ink leading-relaxed">
              {isIosSafari ? (
                <div className="p-3.5 rounded-xl bg-parchment-card border border-line space-y-1.5">
                  <div className="font-semibold text-burgundy">
                    {locale === 'bn' ? 'iPhone / iPad (Safari):' : 'iPhone / iPad (Safari):'}
                  </div>
                  <p className="text-muted">
                    {locale === 'bn'
                      ? '১. নিচের Safari Share আইকনে (উপরে তীর চিহ্ন) ট্যাপ করুন।\n২. স্ক্রল করে "Add to Home Screen" বেছে নিন এবং Add চাপুন।'
                      : '1. Tap the Safari Share button at the bottom.\n2. Scroll down and tap "Add to Home Screen", then tap Add.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="p-3.5 rounded-xl bg-parchment-card border border-line space-y-1.5">
                    <div className="font-semibold text-burgundy">
                      {locale === 'bn' ? 'Android (Google Chrome / Edge):' : 'Android (Chrome / Edge):'}
                    </div>
                    <p className="text-muted">
                      {locale === 'bn'
                        ? '১. ফোনের Chrome ব্রাউজারে Shared App লিংকটি সরাসরি ওপেন করুন।\n২. উপরে ডানদিকের ⋮ (৩-ডট মেনু) ট্যাপ করে "Install app" বা "Add to Home screen" সিলেক্ট করুন।'
                        : '1. Open the app URL directly in Chrome on your Android phone (not inside a preview iframe).\n2. Tap the ⋮ menu in the top right, then select "Install app" or "Add to Home screen".'}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-1.5">
                    <div className="font-semibold text-ink">
                      {locale === 'bn' ? 'iPhone / iPad (Safari):' : 'iPhone / iPad (Safari):'}
                    </div>
                    <p className="text-muted">
                      {locale === 'bn'
                        ? 'Safari-তে ওপেন করে Share আইকন → "Add to Home Screen" ট্যাপ করুন।'
                        : 'Open in Safari, tap Share → "Add to Home Screen".'}
                    </p>
                  </div>
                </>
              )}

              {currentUrl && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-canvas border border-line">
                    <span className="font-mono text-[11px] text-muted truncate">{currentUrl}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setCopyFailed(false);
                        void copyTextSafe(currentUrl).then((ok) => {
                          if (ok) {
                            setCopiedUrl(true);
                            window.setTimeout(() => setCopiedUrl(false), 2000);
                          } else {
                            setCopyFailed(true);
                          }
                        });
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-surface border border-line rounded-lg hover:border-burgundy text-ink shrink-0 cursor-pointer"
                    >
                      {copiedUrl ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                          <span>{locale === 'bn' ? 'কপি হয়েছে' : 'Copied'}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" aria-hidden="true" />
                          <span>{locale === 'bn' ? 'লিংক কপি' : 'Copy Link'}</span>
                        </>
                      )}
                    </button>
                  </div>
                  {copyFailed && (
                    <p className="text-[11px] text-burgundy">
                      {locale === 'bn'
                        ? 'ব্রাউজারে কপি অনুমোদিত নয় — উপরের URL ম্যানুয়ালি কপি করুন।'
                        : 'Clipboard restricted here — please select and copy the URL above manually.'}
                    </p>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowIosGuide(false);
                setShowManualGuide(false);
              }}
              className="w-full py-2.5 min-h-[42px] text-xs font-medium bg-burgundy text-surface rounded-xl hover:bg-burgundy-deep cursor-pointer"
            >
              {locale === 'bn' ? 'বুঝেছি' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
