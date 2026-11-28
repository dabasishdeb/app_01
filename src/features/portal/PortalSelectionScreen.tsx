import { useState } from 'react';
import { ArrowRight, GraduationCap, ShieldCheck } from 'lucide-react';
import { BrandMark } from '../../components/ui/BrandMark';
import { HeroEngravingFallback } from '../../components/ui/EditorialMotifs';
import { useI18n } from '../../i18n/I18nContext';
import type { PortalEntry } from '../../domain/types';
import type { OnlineStatusState } from '../../services/connectivityGuard';
import { PWAInstallButton } from '../pwa/PWAInstallButton';

interface PortalSelectionScreenProps {
  online: OnlineStatusState;
  onSelectPortal: (portal: Exclude<PortalEntry, 'welcome'>) => void;
}

export function PortalSelectionScreen({
  online,
  onSelectPortal,
}: PortalSelectionScreenProps) {
  const { locale, setLocale, t } = useI18n();
  const [bannerError, setBannerError] = useState(false);

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      {/* Top Bar: Clean 3-zone header */}
      <header className="border-b border-line bg-surface">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-burgundy text-surface shrink-0">
              <BrandMark className="w-5 h-5" />
            </span>
            <span className="font-display-serif text-lg sm:text-xl font-semibold tracking-tight text-ink">
              {t('brandName')}
            </span>
          </div>

          <span className="hidden md:inline-block text-xs text-muted whitespace-nowrap shrink-0">
            {online.isOnline ? t('onlineStatusOnline') : t('onlineStatusOffline')}
          </span>

          <div
            role="group"
            aria-label="Language selector"
            className="inline-flex items-center gap-1 p-0.5 bg-parchment-card border border-line rounded-lg shrink-0"
          >
            <button
              type="button"
              onClick={() => setLocale('en')}
              aria-pressed={locale === 'en'}
              className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                locale === 'en' ? 'bg-surface text-burgundy shadow-xs' : 'text-muted hover:text-ink'
              }`}
            >
              {t('langEnglish')}
            </button>
            <button
              type="button"
              onClick={() => setLocale('bn')}
              aria-pressed={locale === 'bn'}
              className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                locale === 'bn' ? 'bg-surface text-burgundy shadow-xs' : 'text-muted hover:text-ink'
              }`}
            >
              {t('langBangla')}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-16 flex flex-col justify-center gap-10">
        {/* Centered Scholarly Hero + Campus Engraving Banner */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center gap-3">
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-burgundy text-surface shrink-0">
                <BrandMark className="w-6 h-6" />
              </span>
              <div>
                <p
                  className={`text-xs font-medium text-burgundy ${
                    locale === 'en' ? 'uppercase tracking-widest' : 'tracking-normal'
                  }`}
                >
                  {t('portalEyebrow')}
                </p>
                <p className="text-xs text-muted">{t('brandDescriptor')}</p>
              </div>
            </div>

            <h1 className="font-display-serif text-4xl sm:text-5xl font-semibold text-ink tracking-tight leading-[1.1]">
              {t('portalHeadline')}
            </h1>

            <p className="text-base text-muted leading-relaxed max-w-xl">
              {t('portalLead')}
            </p>

            {/* Primary Dual Portal Buttons on Hero */}
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={() => onSelectPortal('student')}
                className="inline-flex items-center justify-between gap-3 px-6 py-3.5 min-h-[48px] text-sm font-medium bg-burgundy text-surface rounded-xl hover:bg-burgundy-deep transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5">
                  <GraduationCap className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t('studentPortalTitle')}</span>
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onSelectPortal('teacher_admin')}
                className="inline-flex items-center justify-between gap-3 px-6 py-3.5 min-h-[48px] text-sm font-medium text-ink bg-surface border border-line rounded-xl hover:border-burgundy hover:text-burgundy transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
                  <span>{t('teacherPortalTitle')}</span>
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl overflow-hidden border border-line bg-parchment-card/50">
              {!bannerError ? (
                <img
                  src="/src/assets/images/scholarly_campus_engraving_1795630862451.jpg"
                  alt="Engraved classical university library courtyard illustration"
                  referrerPolicy="no-referrer"
                  onError={() => setBannerError(true)}
                  className="w-full h-56 sm:h-72 object-cover mix-blend-multiply"
                />
              ) : (
                <HeroEngravingFallback />
              )}
            </div>
          </div>
        </div>

        {/* Role Portal Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Student Portal Card */}
          <article className="bg-surface border border-line rounded-2xl p-6 sm:p-7 flex flex-col justify-between transition-colors hover:border-burgundy/50">
            <div>
              <div className="flex items-center justify-between gap-4 mb-4">
                <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-parchment-card text-burgundy border border-line">
                  <GraduationCap className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="text-xs text-muted">
                  {locale === 'en' ? 'Practice · Campaign · Voice' : 'প্র্যাকটিস · ক্যাম্পেইন · ভয়েস'}
                </span>
              </div>
              <h2 className="font-display-serif text-2xl font-semibold text-ink mb-2">
                {t('studentPortalTitle')}
              </h2>
              <p className="text-sm text-muted leading-relaxed mb-6">
                {t('studentPortalDesc')}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onSelectPortal('student')}
              className="inline-flex items-center justify-between w-full px-5 py-3 min-h-[46px] text-sm font-medium bg-burgundy text-surface rounded-xl hover:bg-burgundy-deep transition-colors cursor-pointer"
            >
              <span>{t('studentPortalCta')}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </article>

          {/* Teacher & Admin Portal Card */}
          <article className="bg-surface border border-line rounded-2xl p-6 sm:p-7 flex flex-col justify-between transition-colors hover:border-burgundy/50">
            <div>
              <div className="flex items-center justify-between gap-4 mb-4">
                <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-sage-card text-burgundy border border-line">
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="text-xs text-muted">
                  {locale === 'en' ? 'Vault · TQ-01 · Monitor' : 'ভল্ট · TQ-01 · মনিটর'}
                </span>
              </div>
              <h2 className="font-display-serif text-2xl font-semibold text-ink mb-2">
                {t('teacherPortalTitle')}
              </h2>
              <p className="text-sm text-muted leading-relaxed mb-6">
                {t('teacherPortalDesc')}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onSelectPortal('teacher_admin')}
              className="inline-flex items-center justify-between w-full px-5 py-3 min-h-[46px] text-sm font-medium text-ink bg-parchment-card border border-line rounded-xl hover:border-burgundy hover:text-burgundy transition-colors cursor-pointer"
            >
              <span>{t('teacherPortalCta')}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </article>
        </div>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
          <span>
            {t('brandName')} · {t('brandDescriptor')}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <PWAInstallButton />
            <span>{t('onlineOnlyFootnote')}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
