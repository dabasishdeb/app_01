import { WifiOff, RefreshCw, ShieldCheck } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { OnlineStatusState } from '../../services/connectivityGuard';

export function OnlineRequiredGate({ online }: { online: OnlineStatusState }) {
  const { locale, t } = useI18n();

  if (online.isOnline) {
    return null;
  }

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="online-required-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md bg-surface border border-line rounded-2xl p-6 sm:p-8 shadow-lg text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-card border border-burgundy/30 flex items-center justify-center text-burgundy">
          <WifiOff className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h2 id="online-required-title" className="font-display-serif text-2xl font-semibold text-ink">
            {t('offlineOverlayTitle')}
          </h2>
          <p className="text-sm text-muted leading-relaxed">
            {t('offlineOverlayBody')}
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-parchment-card border border-line text-xs text-ink flex items-start gap-2.5 text-left">
          <ShieldCheck className="w-4 h-4 text-burgundy shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            {locale === 'bn'
              ? 'পূর্বে জমা দেওয়া উত্তর সার্ভারে নিরাপদ আছে। সংযোগ ফিরলে বর্তমান প্রশ্ন ও সার্ভার টাইমার স্বয়ংক্রিয়ভাবে রিসিউম হবে।'
              : 'Previously submitted answers stay safely saved on the server. Reconnect to restore your active prompt and server timer.'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void online.verifyNow()}
          disabled={online.isChecking}
          className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] text-sm font-medium bg-burgundy text-surface rounded-xl hover:bg-burgundy-deep transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${online.isChecking ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{online.isChecking ? t('offlineCheckedIdle') : t('offlineRetryBtn')}</span>
        </button>
      </div>
    </div>
  );
}
