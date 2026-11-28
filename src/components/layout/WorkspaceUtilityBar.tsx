import { Wifi, WifiOff } from 'lucide-react';
import { NotificationsBell } from '../../features/notifications/NotificationsBell';
import { PWAInstallButton } from '../../features/pwa/PWAInstallButton';
import { useI18n } from '../../i18n/I18nContext';
import type { OnlineStatusState } from '../../services/connectivityGuard';

export function WorkspaceUtilityBar({
  online,
  contextLabel,
  userId,
}: {
  online: OnlineStatusState;
  contextLabel: string;
  userId?: string | null;
}) {
  const { locale, setLocale, t } = useI18n();

  return (
    <div className="border-b border-line bg-canvas">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5 text-muted">
          <span className="font-medium text-ink">{contextLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            {online.isOnline ? (
              <>
                <Wifi className="w-3.5 h-3.5 text-burgundy" aria-hidden="true" />
                <span>{t('onlineStatusOnline')}</span>
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5 text-burgundy" aria-hidden="true" />
                <span className="text-burgundy font-medium">{t('onlineStatusOffline')}</span>
              </>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PWAInstallButton />
          {userId && <NotificationsBell userId={userId} />}

          <div
            role="group"
            aria-label="Language selector"
            className="inline-flex items-center gap-1 p-0.5 bg-parchment-card border border-line rounded-lg"
          >
            <button
              type="button"
              onClick={() => setLocale('en')}
              aria-pressed={locale === 'en'}
              className={`px-3 py-1.5 min-h-[32px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                locale === 'en'
                  ? 'bg-surface text-burgundy shadow-xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {t('langEnglish')}
            </button>
            <button
              type="button"
              onClick={() => setLocale('bn')}
              aria-pressed={locale === 'bn'}
              className={`px-3 py-1.5 min-h-[32px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                locale === 'bn'
                  ? 'bg-surface text-burgundy shadow-xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {t('langBangla')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
