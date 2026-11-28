import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Compass,
  Cpu,
  Flame,
  Gauge,
  History,
  Home,
  Library,
  Mic,
  Scale,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  IndividualVivaConfig,
  PeasCycleRecord,
  VivaIntent,
  VivaPresetId,
} from '../../domain/types';
import { createInitialPeasBelief, executePeasStep } from '../../domain/peas/peasEngine';
import { MobileBottomNav } from '../../components/layout/MobileBottomNav';
import { TopNavBar, type NavItem } from '../../components/layout/TopNavBar';
import { WorkspaceUtilityBar } from '../../components/layout/WorkspaceUtilityBar';
import {
  BookMotif,
  HeroEngravingFallback,
  HourglassMotif,
  QuillMotif,
} from '../../components/ui/EditorialMotifs';
import { useI18n } from '../../i18n/I18nContext';
import type { AuthenticatedUserProfile } from '../../services/authRepository';
import type { OnlineStatusState } from '../../services/connectivityGuard';
import {
  listStudentSessionHistory,
  type StudentSessionHistoryItem,
} from '../../services/reportsRepository';
import { AuthPanel } from '../auth/AuthPanel';
import { StudentHistoryPanel } from '../dashboard/StudentHistoryPanel';
import { KnowledgeEvidenceExplorer } from '../knowledge-vault/KnowledgeEvidenceExplorer';
import { CampaignJoinSection, type LaunchCampaignPayload } from './CampaignJoinSection';
import { CampaignVivaRoom } from './CampaignVivaRoom';
import { IndividualVivaModal } from './IndividualVivaModal';
import { IndividualVivaRoom } from './IndividualVivaRoom';

interface StudentWorkspaceProps {
  online: OnlineStatusState;
  initialJoinToken?: string | null;
  currentUser: AuthenticatedUserProfile | null;
  authChecking: boolean;
  onAuthChange: (profile: AuthenticatedUserProfile | null) => void;
  onSwitchPortal: () => void;
}

export function StudentWorkspace({
  online,
  initialJoinToken,
  currentUser,
  authChecking,
  onAuthChange,
  onSwitchPortal,
}: StudentWorkspaceProps) {
  const { locale, t } = useI18n();
  const [activeNav, setActiveNav] = useState<string>(initialJoinToken ? 'campaigns' : 'workspace');
  const [historyFocusSection, setHistoryFocusSection] = useState<
    'history' | 'mastery' | 'recovery' | 'calibration' | 'appeals'
  >('history');
  const [historyFocusNonce, setHistoryFocusNonce] = useState(0);
  const [heroImageError, setHeroImageError] = useState(false);

  // Live student performance summary (DIF-02: Exam vs Practice separated)
  const [recentSessions, setRecentSessions] = useState<StudentSessionHistoryItem[]>([]);

  // Individual Viva modal state
  const [vivaModalOpen, setVivaModalOpen] = useState(false);
  const [activePreset, setActivePreset] = useState<VivaPresetId>('topic_practice');
  const [remediationPrefill, setRemediationPrefill] = useState<{
    courseId: string;
    conceptHint: string;
  } | null>(null);

  // Active Campaign Viva Room state
  const [activeCampaignViva, setActiveCampaignViva] = useState<LaunchCampaignPayload | null>(null);

  // Active Individual Practice / Mock / Rapid Fire Viva Room state
  const [activePracticeViva, setActivePracticeViva] = useState<{
    config: IndividualVivaConfig;
    courseLabel: string;
  } | null>(null);

  // PEAS Domain Contract Inspector state
  const [activeContract, setActiveContract] = useState<IndividualVivaConfig | null>(null);
  const [peasIntent, setPeasIntent] = useState<VivaIntent>('ANSWER');
  const [peasHistory, setPeasHistory] = useState<PeasCycleRecord[]>([]);
  const peasSectionRef = useRef<HTMLElement | null>(null);

  const hasActiveRoom = Boolean(activeCampaignViva || activePracticeViva);

  useEffect(() => {
    if (!currentUser || !online.isOnline) {
      setRecentSessions([]);
      return;
    }
    let cancelled = false;
    void listStudentSessionHistory().then((res) => {
      if (!cancelled && res.ok && res.data) {
        setRecentSessions(res.data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.userId, online.isOnline, activeCampaignViva, activePracticeViva]);

  const navItems: NavItem[] = [
    { id: 'workspace', label: t('navWorkspace') },
    { id: 'history', label: t('navHistory') },
    { id: 'library', label: t('navLibrary') },
    { id: 'campaigns', label: t('navCampaigns') },
  ];

  const openPreset = (preset: VivaPresetId) => {
    setRemediationPrefill(null);
    setActivePreset(preset);
    setVivaModalOpen(true);
  };

  const openHistorySection = (
    section: 'history' | 'mastery' | 'recovery' | 'calibration' | 'appeals',
  ) => {
    setHistoryFocusSection(section);
    setHistoryFocusNonce((n) => n + 1);
    setActiveNav('history');
  };

  const runPeasStepCheck = (overrideContract?: IndividualVivaConfig) => {
    const contract = overrideContract ?? activeContract;
    const mode = contract?.mode ?? 'exam';
    const belief = createInitialPeasBelief(
      'phase1-contract-check',
      contract?.questionCount ?? 5,
      true,
    );
    const { record } = executePeasStep(belief, {
      studentInputText: `Test input for intent ${peasIntent}`,
      inputSource: contract?.modality === 'voice' ? 'voice_transcript' : 'text',
      intentSignal: peasIntent,
      mode,
      remainingSeconds: contract?.secondsPerQuestion ?? 120,
      isOnline: online.isOnline,
      visibilityState: 'visible',
      followUpsUsed: 0,
      maxFollowUps: 2,
      currentDifficulty: contract?.difficulty ?? 'normal',
      allowedDifficultyRange: [contract?.difficulty ?? 'normal'],
    });
    setPeasHistory((prev) => [record, ...prev].slice(0, 5));
  };

  // Real performance metrics (strictly separating Exam vs Practice per DIF-02)
  const evaluatedExams = recentSessions.filter(
    (s) => s.mode === 'exam' && s.totalMaxScore > 0,
  );
  const evaluatedPractice = recentSessions.filter(
    (s) => s.mode === 'practice' && s.totalMaxScore > 0,
  );
  const examEarned = evaluatedExams.reduce((sum, s) => sum + s.totalScore, 0);
  const examPossible = evaluatedExams.reduce((sum, s) => sum + s.totalMaxScore, 0);
  const examAvgPct = examPossible > 0 ? Math.round((examEarned / examPossible) * 100) : null;

  const practiceEarned = evaluatedPractice.reduce((sum, s) => sum + s.totalScore, 0);
  const practicePossible = evaluatedPractice.reduce((sum, s) => sum + s.totalMaxScore, 0);
  const practiceAvgPct =
    practicePossible > 0 ? Math.round((practiceEarned / practicePossible) * 100) : null;

  const primaryPct = examAvgPct ?? practiceAvgPct;
  const recentBars = recentSessions
    .filter((s) => s.totalMaxScore > 0)
    .slice(0, 6)
    .reverse()
    .map((s) => Math.max(15, Math.min(100, Math.round((s.totalScore / s.totalMaxScore) * 100))));

  const eyebrowClass =
    locale === 'en'
      ? 'text-xs font-medium uppercase tracking-widest text-burgundy'
      : 'text-xs font-medium text-burgundy';

  return (
    <div
      className={`min-h-screen bg-canvas text-ink flex flex-col ${
        currentUser && !hasActiveRoom ? 'pb-16 md:pb-0' : ''
      }`}
    >
      <TopNavBar
        navItems={currentUser ? navItems : []}
        activeNavId={activeNav}
        onSelectNav={setActiveNav}
        onSwitchPortal={onSwitchPortal}
      />

      <WorkspaceUtilityBar
        online={online}
        contextLabel={t('studentPortalTitle')}
        userId={currentUser?.userId}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10">
        {!currentUser && (
          <div className="max-w-3xl mx-auto space-y-6">
            <header className="space-y-2 border-b border-line pb-5">
              <p className={eyebrowClass}>{t('studentPortalTitle')}</p>
              <h1 className="font-display-serif text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
                {locale === 'bn'
                  ? 'আগে সাইন ইন সম্পন্ন করুন'
                  : 'Complete Sign-In to Enter Your Viva Workspace'}
                <span className="text-burgundy">.</span>
              </h1>
              <p className="text-sm text-muted leading-relaxed">
                {locale === 'bn'
                  ? 'নিরাপত্তা ও একাডেমিক পরিচয় যাচাইয়ের জন্য সাইন ইন বা নিবন্ধন শেষ হলেই আপনার ভাইভা ওয়ার্কস্পেস খুলবে।'
                  : 'Your Viva Workspace and examination tools unlock immediately after verified student sign-in or registration.'}
              </p>
              {initialJoinToken && (
                <div className="p-3.5 rounded-lg bg-parchment-card border border-line text-xs text-ink">
                  {locale === 'bn'
                    ? `ক্যাম্পেইন আমন্ত্রণ কোড (${initialJoinToken}) শনাক্ত হয়েছে—সাইন ইন সম্পন্ন হলেই আপনি বিবরণ দেখে এনরোল করতে পারবেন।`
                    : `Campaign invitation (${initialJoinToken}) detected — complete sign-in below to preview details and enroll.`}
                </div>
              )}
            </header>

            {authChecking ? (
              <div className="bg-surface border border-line rounded-xl p-6 text-sm text-muted">
                {locale === 'bn' ? 'সেশন যাচাই করা হচ্ছে...' : 'Verifying your session...'}
              </div>
            ) : (
              <AuthPanel
                portalContext="student"
                currentUser={currentUser}
                onAuthSuccess={onAuthChange}
              />
            )}
          </div>
        )}

        {currentUser && (
          <>
            <AuthPanel
              portalContext="student"
              currentUser={currentUser}
              onAuthSuccess={onAuthChange}
            />

            {activeCampaignViva && (
              <CampaignVivaRoom
                campaignId={activeCampaignViva.campaignId}
                campaignTitle={activeCampaignViva.campaignTitle}
                courseCode={activeCampaignViva.courseCode}
                modality={activeCampaignViva.modality}
                online={online}
                onExit={() => setActiveCampaignViva(null)}
              />
            )}

            {!activeCampaignViva && activePracticeViva && (
              <IndividualVivaRoom
                config={activePracticeViva.config}
                courseLabel={activePracticeViva.courseLabel}
                online={online}
                onExit={() => setActivePracticeViva(null)}
              />
            )}

            {!hasActiveRoom && activeNav === 'workspace' && (
              <>
                {/* Personalized Student Dashboard Hero + Burgundy Performance Summary Card */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  {/* Left: Personalized Greeting + Burgundy Performance Hero */}
                  <div className="lg:col-span-7 flex flex-col justify-between gap-5">
                    <div className="space-y-2">
                      <p className={eyebrowClass}>
                        {currentUser.studentProfile
                          ? `${currentUser.studentProfile.department} · Level ${currentUser.studentProfile.levelName} / Term ${currentUser.studentProfile.termName} · ${currentUser.studentProfile.courseCode}`
                          : t('studentHeroEyebrow')}
                      </p>
                      <h1 className="font-display-serif text-3xl sm:text-4xl font-semibold text-ink leading-[1.12] tracking-tight">
                        {locale === 'bn'
                          ? `স্বাগতম, ${currentUser.fullName}`
                          : `Hello, ${currentUser.fullName}`}
                        <span className="text-burgundy">.</span>
                      </h1>
                      <p className="text-sm sm:text-base text-muted leading-relaxed">
                        {t('studentHeroDesc')}
                      </p>
                    </div>

                    {/* Burgundy My Performance Card (Live Data Only) */}
                    <div className="bg-burgundy text-surface rounded-2xl p-6 flex flex-wrap items-end justify-between gap-6">
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-surface/80">
                          {locale === 'bn' ? 'আমার পারফরম্যান্স (লাইভ)' : 'My Performance'}
                        </div>
                        <div className="font-display-serif text-4xl font-semibold tabular-nums-data">
                          {primaryPct !== null ? `${primaryPct}%` : '—'}
                        </div>
                        <div className="text-xs text-surface/85 tabular-nums-data">
                          {recentSessions.length === 0
                            ? locale === 'bn'
                              ? 'এখনো কোনো মূল্যায়িত ভাইভা সম্পন্ন হয়নি'
                              : 'Complete your first viva to track live progress'
                            : locale === 'bn'
                              ? `Exam: ${examAvgPct !== null ? `${examAvgPct}%` : '—'} (${evaluatedExams.length}) · Practice: ${practiceAvgPct !== null ? `${practiceAvgPct}%` : '—'} (${evaluatedPractice.length})`
                              : `Exam Avg: ${examAvgPct !== null ? `${examAvgPct}%` : '—'} (${evaluatedExams.length}) · Practice Avg: ${practiceAvgPct !== null ? `${practiceAvgPct}%` : '—'} (${evaluatedPractice.length})`}
                        </div>
                      </div>

                      {/* Real Recent Session Score Sparkbars */}
                      <div
                        aria-hidden="true"
                        className="flex items-end gap-1.5 h-16 px-2 pt-2"
                      >
                        {(recentBars.length > 0 ? recentBars : [22, 34, 28, 45, 38, 52]).map(
                          (pct, idx) => (
                            <span
                              key={idx}
                              style={{ height: `${Math.max(18, Math.round((pct / 100) * 56))}px` }}
                              className={`w-2.5 rounded-t-sm ${
                                recentBars.length > 0 ? 'bg-surface/90' : 'bg-surface/25'
                              }`}
                            />
                          ),
                        )}
                      </div>
                    </div>

                    {/* 2x2 Quick Access Action Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <button
                        type="button"
                        onClick={() => openPreset('topic_practice')}
                        className="p-3.5 min-h-[84px] rounded-xl bg-surface border border-line hover:border-burgundy text-left flex flex-col justify-between transition-colors cursor-pointer"
                      >
                        <Mic className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
                        <span className="text-xs font-semibold text-ink mt-2">
                          {locale === 'bn' ? 'একক ভাইভা' : 'Individual Viva'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveNav('campaigns')}
                        className="p-3.5 min-h-[84px] rounded-xl bg-parchment-card border border-line hover:border-burgundy text-left flex flex-col justify-between transition-colors cursor-pointer"
                      >
                        <Users className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
                        <span className="text-xs font-semibold text-ink mt-2">
                          {locale === 'bn' ? 'ক্যাম্পেইনে যোগ' : 'Join Campaign'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveNav('library')}
                        className="p-3.5 min-h-[84px] rounded-xl bg-sage-card border border-line hover:border-burgundy text-left flex flex-col justify-between transition-colors cursor-pointer"
                      >
                        <BookOpen className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
                        <span className="text-xs font-semibold text-ink mt-2">
                          {locale === 'bn' ? 'আমার কোর্স' : 'My Courses'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openHistorySection('mastery')}
                        className="p-3.5 min-h-[84px] rounded-xl bg-rose-card border border-line hover:border-burgundy text-left flex flex-col justify-between transition-colors cursor-pointer"
                      >
                        <BarChart3 className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
                        <span className="text-xs font-semibold text-ink mt-2">
                          {locale === 'bn' ? 'ফলাফল ও দক্ষতা' : 'Results & Map'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Right: Scholarly Campus Artwork & Quick Launch */}
                  <div className="lg:col-span-5 flex flex-col justify-between gap-4 bg-surface border border-line rounded-2xl p-5">
                    <div className="rounded-xl overflow-hidden border border-line bg-parchment-card/40">
                      {!heroImageError ? (
                        <img
                          src="/src/assets/images/scholarly_campus_engraving_1795630862451.jpg"
                          alt="Engraved classical university library courtyard illustration"
                          referrerPolicy="no-referrer"
                          onError={() => setHeroImageError(true)}
                          className="w-full h-48 sm:h-56 object-cover mix-blend-multiply"
                        />
                      ) : (
                        <HeroEngravingFallback />
                      )}
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs text-muted">
                        <span className="font-medium text-ink">
                          {locale === 'bn' ? 'দ্রুত ভাইভা শুরু' : 'Quick Viva Launch'}
                        </span>
                        <span className="tabular-nums-data">
                          {recentSessions.length} {locale === 'bn' ? 'টি সেশন' : 'sessions'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openPreset('topic_practice')}
                        className="w-full inline-flex items-center justify-between gap-3 px-5 py-3.5 min-h-[48px] text-sm font-medium bg-burgundy text-surface rounded-xl hover:bg-burgundy-deep transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{t('studentHeroCta')}</span>
                        </span>
                        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </section>

                {/* 01. Practice Studio */}
                <section aria-labelledby="practice-studio-heading" className="space-y-6">
                  <div className="border-t border-line pt-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div>
                      <p className={`${eyebrowClass} mb-2`}>{t('practiceSectionIndex')}</p>
                      <h2
                        id="practice-studio-heading"
                        className="font-display-serif text-2xl sm:text-3xl font-semibold text-ink"
                      >
                        {t('practiceSectionHeading')}
                      </h2>
                    </div>
                    <p className="text-sm text-muted max-w-md leading-relaxed">
                      {t('practiceSectionSub')}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Card 1: Topic Practice (Parchment) */}
                    <article className="bg-parchment-card border border-line rounded-2xl p-6 flex flex-col justify-between transition-colors hover:border-burgundy/50">
                      <div>
                        <div className="flex items-start justify-between gap-4 mb-5">
                          <span className="text-xs font-medium text-burgundy">
                            {t('cardTopicKicker')} · 5 Qs · 3m
                          </span>
                          <BookMotif className="w-9 h-9 text-ink/80 shrink-0" />
                        </div>
                        <h3 className="font-display-serif text-xl font-semibold text-ink mb-2">
                          {t('cardTopicTitle')}
                        </h3>
                        <p className="text-sm text-muted leading-relaxed mb-6">
                          {t('cardTopicDesc')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openPreset('topic_practice')}
                        className="inline-flex items-center justify-between w-full px-4 py-2.5 min-h-[44px] text-sm font-medium text-ink bg-surface border border-line rounded-xl hover:border-burgundy hover:text-burgundy transition-colors cursor-pointer"
                      >
                        <span>{t('cardTopicCta')}</span>
                        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </button>
                    </article>

                    {/* Card 2: Mock Viva (Sage) */}
                    <article className="bg-sage-card border border-line rounded-2xl p-6 flex flex-col justify-between transition-colors hover:border-burgundy/50">
                      <div>
                        <div className="flex items-start justify-between gap-4 mb-5">
                          <span className="text-xs font-medium text-burgundy">
                            {t('cardMockKicker')} · 8 Qs · 2m
                          </span>
                          <QuillMotif className="w-9 h-9 text-ink/80 shrink-0" />
                        </div>
                        <h3 className="font-display-serif text-xl font-semibold text-ink mb-2">
                          {t('cardMockTitle')}
                        </h3>
                        <p className="text-sm text-muted leading-relaxed mb-6">
                          {t('cardMockDesc')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openPreset('mock_viva')}
                        className="inline-flex items-center justify-between w-full px-4 py-2.5 min-h-[44px] text-sm font-medium text-ink bg-surface border border-line rounded-xl hover:border-burgundy hover:text-burgundy transition-colors cursor-pointer"
                      >
                        <span>{t('cardMockCta')}</span>
                        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </button>
                    </article>

                    {/* Card 3: Rapid Fire (Rose) */}
                    <article className="bg-rose-card border border-line rounded-2xl p-6 flex flex-col justify-between transition-colors hover:border-burgundy/50">
                      <div>
                        <div className="flex items-start justify-between gap-4 mb-5">
                          <span className="text-xs font-medium text-burgundy">
                            {t('cardRapidKicker')} · 10 Qs · 45s
                          </span>
                          <HourglassMotif className="w-9 h-9 text-ink/80 shrink-0" />
                        </div>
                        <h3 className="font-display-serif text-xl font-semibold text-ink mb-2">
                          {t('cardRapidTitle')}
                        </h3>
                        <p className="text-sm text-muted leading-relaxed mb-6">
                          {t('cardRapidDesc')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openPreset('rapid_fire')}
                        className="inline-flex items-center justify-between w-full px-4 py-2.5 min-h-[44px] text-sm font-medium text-ink bg-surface border border-line rounded-xl hover:border-burgundy hover:text-burgundy transition-colors cursor-pointer"
                      >
                        <span>{t('cardRapidCta')}</span>
                        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </button>
                    </article>
                  </div>
                </section>

                {/* 02. Join a Teacher Campaign */}
                <section
                  aria-labelledby="join-campaign-heading"
                  className="border-t border-line pt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
                >
                  <div className="lg:col-span-5 space-y-3">
                    <p className={eyebrowClass}>{t('campaignSectionIndex')}</p>
                    <h2
                      id="join-campaign-heading"
                      className="font-display-serif text-2xl sm:text-3xl font-semibold text-ink"
                    >
                      {t('campaignSectionHeading')}
                    </h2>
                    <p className="text-sm text-muted leading-relaxed">
                      {t('campaignSectionDesc')}
                    </p>
                  </div>

                  <div className="lg:col-span-7">
                    <CampaignJoinSection
                      initialJoinToken={initialJoinToken}
                      compact
                      onLaunchCampaignViva={setActiveCampaignViva}
                    />
                  </div>
                </section>

                {/* 03. Academic Learning Pillars (DIF-01 to DIF-07 Live Shortcuts) */}
                <section className="border-t border-line pt-10 space-y-5">
                  <div>
                    <p className={`${eyebrowClass} mb-1`}>DIF-01 – DIF-07</p>
                    <h2 className="font-display-serif text-2xl font-semibold text-ink">
                      {locale === 'bn'
                        ? 'বুদ্ধিবৃত্তিক শেখা ও মূল্যায়ন টুলস'
                        : 'Scholarly Learning & Verification Suite'}
                    </h2>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveNav('library')}
                      className="p-4 rounded-xl bg-surface border border-line hover:border-burgundy text-left space-y-2 transition-colors cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4 text-burgundy" aria-hidden="true" />
                      <div className="text-xs font-semibold text-ink">Knowledge Vault</div>
                      <div className="text-[11px] text-muted">DIF-01 · Sources</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => openHistorySection('mastery')}
                      className="p-4 rounded-xl bg-surface border border-line hover:border-burgundy text-left space-y-2 transition-colors cursor-pointer"
                    >
                      <Compass className="w-4 h-4 text-burgundy" aria-hidden="true" />
                      <div className="text-xs font-semibold text-ink">Mastery Map</div>
                      <div className="text-[11px] text-muted">DIF-02 · Isolated</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => openHistorySection('recovery')}
                      className="p-4 rounded-xl bg-surface border border-line hover:border-burgundy text-left space-y-2 transition-colors cursor-pointer"
                    >
                      <Flame className="w-4 h-4 text-burgundy" aria-hidden="true" />
                      <div className="text-xs font-semibold text-ink">Gap Recovery</div>
                      <div className="text-[11px] text-muted">DIF-03 · Practice</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => openPreset('teach_back')}
                      className="p-4 rounded-xl bg-surface border border-line hover:border-burgundy text-left space-y-2 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 text-burgundy" aria-hidden="true" />
                      <div className="text-xs font-semibold text-ink">Teach-Back Viva</div>
                      <div className="text-[11px] text-muted">DIF-04 · Explain</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => openHistorySection('calibration')}
                      className="p-4 rounded-xl bg-surface border border-line hover:border-burgundy text-left space-y-2 transition-colors cursor-pointer"
                    >
                      <Gauge className="w-4 h-4 text-burgundy" aria-hidden="true" />
                      <div className="text-xs font-semibold text-ink">Calibration</div>
                      <div className="text-[11px] text-muted">DIF-05 · Non-Grade</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => openHistorySection('appeals')}
                      className="p-4 rounded-xl bg-surface border border-line hover:border-burgundy text-left space-y-2 transition-colors cursor-pointer"
                    >
                      <Scale className="w-4 h-4 text-burgundy" aria-hidden="true" />
                      <div className="text-xs font-semibold text-ink">Rubric Appeals</div>
                      <div className="text-[11px] text-muted">DIF-07 · Evidence</div>
                    </button>
                  </div>
                </section>

                {/* Interactive Phase 1 PEAS Contract Inspector */}
                <section
                  ref={peasSectionRef}
                  id="peas-inspector-section"
                  className="border-t border-line pt-10 space-y-5 scroll-mt-24"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display-serif text-xl sm:text-2xl font-semibold text-ink flex items-center gap-2.5">
                        <Cpu className="w-5 h-5 text-burgundy" aria-hidden="true" />
                        <span>{t('peasSectionTitle')}</span>
                      </h2>
                      <p className="text-sm text-muted mt-1">{t('peasSectionDesc')}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Simulated student intent"
                        value={peasIntent}
                        onChange={(e) => setPeasIntent(e.target.value as VivaIntent)}
                        className="px-3 py-2 min-h-[40px] bg-surface border border-line rounded-lg text-xs font-medium text-ink"
                      >
                        <option value="ANSWER">ANSWER</option>
                        <option value="REPEAT">REPEAT (TQ-01 Verbatim)</option>
                        <option value="CLARIFY">CLARIFY (No Score)</option>
                        <option value="HINT">HINT (Exam Blocked / Practice OK)</option>
                        <option value="OFF_TOPIC">OFF_TOPIC</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => runPeasStepCheck()}
                        className="px-4 py-2 min-h-[40px] text-xs font-medium bg-parchment-card border border-line rounded-lg hover:border-burgundy text-ink cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {t('peasRunBtn')}
                      </button>
                    </div>
                  </div>

                  {activeContract && (
                    <div className="p-5 bg-sage-card border border-burgundy/40 rounded-xl text-xs text-ink space-y-2">
                      <div className="font-semibold text-sm text-burgundy flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          {locale === 'bn'
                            ? 'সক্রিয় ভাইভা কন্ট্র্যাক্ট যাচাইকৃত হয়েছে'
                            : 'Active Viva Session Contract Verified'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums-data">
                        <span>
                          Preset: <strong className="font-mono">{activeContract.preset}</strong>
                        </span>
                        <span>
                          Mode: <strong className="font-mono">{activeContract.mode}</strong>
                        </span>
                        <span>
                          Modality: <strong className="font-mono">{activeContract.modality}</strong>
                        </span>
                        <span>
                          Difficulty: <strong className="font-mono">{activeContract.difficulty}</strong>
                        </span>
                        <span>
                          Questions: <strong>{activeContract.questionCount}</strong>
                        </span>
                        <span>
                          Timer: <strong>{activeContract.secondsPerQuestion}s/q</strong>
                        </span>
                      </div>
                      <div className="text-muted">
                        Sources: {activeContract.enabledSources.join(' + ')} · Topics:{' '}
                        {activeContract.selectedTopicIds.join(', ')}
                      </div>
                    </div>
                  )}

                  {peasHistory.length > 0 && (
                    <div className="bg-surface border border-line rounded-xl divide-y divide-line overflow-hidden">
                      {peasHistory.map((item) => (
                        <div
                          key={item.cycleId}
                          className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1">
                            <div className="font-medium text-ink">
                              Intent: <span className="font-mono">{item.perceivedIntent}</span> → Action:{' '}
                              <span className="font-mono text-burgundy">{item.selectedAction}</span>
                            </div>
                            <div className="text-muted">
                              Policy checks: {item.policyChecksPassed.join(' · ')}
                            </div>
                          </div>
                          <span className="font-mono tabular-nums-data text-muted">
                            State: {item.nextStatus}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            {!hasActiveRoom && activeNav === 'history' && (
              <StudentHistoryPanel
                focusSection={historyFocusSection}
                focusNonce={historyFocusNonce}
                onLaunchTargetedPractice={(courseId, conceptHint) => {
                  setRemediationPrefill({ courseId, conceptHint });
                  setActivePreset('topic_practice');
                  setVivaModalOpen(true);
                }}
              />
            )}

            {!hasActiveRoom && activeNav === 'library' && <KnowledgeEvidenceExplorer />}

            {!hasActiveRoom && activeNav === 'campaigns' && (
              <section className="max-w-4xl space-y-6">
                <h1 className="font-display-serif text-3xl font-semibold text-ink">
                  {t('campaignSectionHeading')}
                </h1>
                <p className="text-sm text-muted leading-relaxed">{t('campaignSectionDesc')}</p>
                <CampaignJoinSection
                  initialJoinToken={initialJoinToken}
                  onLaunchCampaignViva={(payload) => {
                    setActivePracticeViva(null);
                    setActiveCampaignViva(payload);
                  }}
                />
              </section>
            )}
          </>
        )}
      </main>

      {currentUser && !hasActiveRoom && (
        <MobileBottomNav
          items={[
            { id: 'workspace', label: locale === 'bn' ? 'হোম' : 'Home', icon: Home },
            { id: 'history', label: locale === 'bn' ? 'ইতিহাস' : 'Results', icon: History },
            { id: 'library', label: locale === 'bn' ? 'লাইব্রেরি' : 'Library', icon: Library },
            { id: 'campaigns', label: locale === 'bn' ? 'ক্যাম্পেইন' : 'Campaigns', icon: Users },
          ]}
          activeId={activeNav}
          onSelect={setActiveNav}
        />
      )}

      {currentUser && (
        <IndividualVivaModal
          isOpen={vivaModalOpen}
          initialPreset={activePreset}
          initialCourseId={remediationPrefill?.courseId ?? null}
          remediationConceptHint={remediationPrefill?.conceptHint ?? null}
          onClose={() => setVivaModalOpen(false)}
          onStartLiveViva={(cfg, courseLabel) => {
            setActiveCampaignViva(null);
            setActivePracticeViva({ config: cfg, courseLabel });
            setActiveNav('workspace');
            setVivaModalOpen(false);
          }}
          onInspectPeasContract={(cfg) => {
            setActiveContract(cfg);
            setActiveNav('workspace');
            setVivaModalOpen(false);
            runPeasStepCheck(cfg);
            requestAnimationFrame(() => {
              peasSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
          }}
        />
      )}
    </div>
  );
}
