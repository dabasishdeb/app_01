import { AlertTriangle, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { Locale } from '../../domain/types';
import { useI18n } from '../../i18n/I18nContext';
import type { IntegrityMonitorState } from './useIntegrityMonitor';

interface IntegrityGuardBannerProps {
  integrity: IntegrityMonitorState;
  terminatedReason?: string | null;
  retakeCount?: number;
  locale: Locale;
  onRecheckStatus?: () => void;
}

export function IntegrityGuardBanner({
  integrity,
  terminatedReason,
  retakeCount = 0,
  locale,
  onRecheckStatus,
}: IntegrityGuardBannerProps) {
  const { t } = useI18n();

  if (integrity.isTerminated) {
    return (
      <div
        role="alert"
        className="p-6 rounded-xl bg-rose-card border border-burgundy space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-burgundy shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h3 className="font-display-serif text-xl font-semibold text-burgundy">
                {t('integrityTerminatedTitle')}
              </h3>
              <p className="text-xs text-ink leading-relaxed">
                {terminatedReason || integrity.lastWarning || t('integrityTerminatedBody')}
              </p>
            </div>
          </div>

          <span className="font-mono text-xs font-semibold text-burgundy tabular-nums-data">
            {integrity.strikes} / {integrity.maxStrikes} strikes
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-burgundy/25 text-xs text-muted">
          <span>
            {locale === 'bn'
              ? `আপনার শিক্ষক (${retakeCount > 0 ? `পূর্ববর্তী রিটেক: ${retakeCount}` : 'পর্যালোচনা অপেক্ষমাণ'}) অনুমতি দিলে নিচের বোতামে চাপ দিয়ে পুনরায় শুরু করতে পারবেন।`
              : `Ask your course instructor to review the signal audit trail and approve a retake (${retakeCount} prior unlocks).`}
          </span>

          {onRecheckStatus && (
            <button
              type="button"
              onClick={onRecheckStatus}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium bg-surface border border-burgundy text-burgundy rounded-lg hover:bg-burgundy hover:text-surface transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('integrityRecheckBtn')}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* Unboxed scholarly integrity status bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted px-1">
        <span className="inline-flex items-center gap-1.5">
          {integrity.strikes > 0 ? (
            <AlertTriangle className="w-3.5 h-3.5 text-burgundy shrink-0" aria-hidden="true" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5 text-burgundy shrink-0" aria-hidden="true" />
          )}
          <span>
            <strong className="text-ink">{t('integrityGuardTitle')}</strong>
            <span aria-hidden="true"> · </span>
            {integrity.enforced
              ? locale === 'bn'
                ? 'ট্যাব/ফোকাস যাচাই সক্রিয় (স্বল্প <৪ সেকেন্ড পপআপ সুরক্ষিত)'
                : 'Active Focus Guard (<4s popups & mic prompts protected)'
              : locale === 'bn'
                ? 'প্র্যাকটিস সচেতনতা মোড (কোনো পেনাল্টি নেই)'
                : 'Practice Awareness Mode (non-terminating)'}
          </span>
        </span>

        {integrity.enforced && (
          <span className="font-mono tabular-nums-data text-ink">
            Strikes: <strong className="text-burgundy">{integrity.strikes}</strong> /{' '}
            {integrity.maxStrikes}
          </span>
        )}
      </div>

      {integrity.lastWarning && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-rose-card border border-burgundy/40 text-xs text-burgundy font-medium flex items-start gap-2"
        >
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{integrity.lastWarning}</span>
        </div>
      )}

      {!integrity.lastWarning && integrity.lastProtectedNotice && (
        <div
          role="status"
          className="p-3 rounded-lg bg-sage-card/70 border border-line text-xs text-ink flex items-start gap-2"
        >
          <ShieldCheck className="w-4 h-4 text-burgundy shrink-0 mt-0.5" aria-hidden="true" />
          <span>{integrity.lastProtectedNotice}</span>
        </div>
      )}
    </div>
  );
}
