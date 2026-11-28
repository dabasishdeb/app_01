import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  FileUp,
  KeyRound,
  Megaphone,
  Monitor,
  Plus,
  Shield,
  Sparkles,
} from 'lucide-react';
import { MobileBottomNav } from '../../components/layout/MobileBottomNav';
import { TopNavBar, type NavItem } from '../../components/layout/TopNavBar';
import { WorkspaceUtilityBar } from '../../components/layout/WorkspaceUtilityBar';
import { useI18n } from '../../i18n/I18nContext';
import {
  fetchCurrentUserProfile,
  redeemTeacherInviteCode,
  type AuthenticatedUserProfile,
} from '../../services/authRepository';
import { listTeacherCampaigns } from '../../services/campaignRepository';
import type { OnlineStatusState } from '../../services/connectivityGuard';
import {
  claimPlatformAdminBootstrap,
  listCourses,
  listTopics,
  type CourseRecord,
  type TopicRecord,
} from '../../services/vaultRepository';
import { AuthPanel } from '../auth/AuthPanel';
import { LiveMonitorPovConsole } from '../monitoring/LiveMonitorPovConsole';
import { AdminGovernancePanel } from './AdminGovernancePanel';
import { CampaignWizardPanel } from './CampaignWizardPanel';
import { CourseVaultPanel } from './CourseVaultPanel';
import { QuestionBankPanel } from './QuestionBankPanel';

interface TeacherAdminWorkspaceProps {
  online: OnlineStatusState;
  currentUser: AuthenticatedUserProfile | null;
  authChecking: boolean;
  onAuthChange: (profile: AuthenticatedUserProfile | null) => void;
  onSwitchPortal: () => void;
}

export function TeacherAdminWorkspace({
  online,
  currentUser,
  authChecking,
  onAuthChange,
  onSwitchPortal,
}: TeacherAdminWorkspaceProps) {
  const { locale, t } = useI18n();
  const [activeNav, setActiveNav] = useState<string>('vault');

  // Courses, Topics & Campaigns shared across Teacher Console
  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [coursesLoaded, setCoursesLoaded] = useState(false);
  const [workspaceLoadError, setWorkspaceLoadError] = useState<string | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [topics, setTopics] = useState<TopicRecord[]>([]);
  const [campaignCount, setCampaignCount] = useState<number>(0);
  const [materialsRevision, setMaterialsRevision] = useState(0);
  const [openCampaignWizardNonce, setOpenCampaignWizardNonce] = useState(0);
  const [requestedMonitorSubTab, setRequestedMonitorSubTab] = useState<
    'pov' | 'integrity' | 'recordings' | 'analytics'
  >('pov');
  const [activeMonitorSubTab, setActiveMonitorSubTab] = useState<
    'pov' | 'integrity' | 'recordings' | 'analytics'
  >('pov');
  const [monitorSubTabNonce, setMonitorSubTabNonce] = useState(0);

  const navigateTeacherTool = (
    navId: string,
    monitorSubTab?: 'pov' | 'integrity' | 'recordings' | 'analytics',
  ) => {
    setActiveNav(navId);
    if (navId === 'monitor' && monitorSubTab) {
      setRequestedMonitorSubTab(monitorSubTab);
      setActiveMonitorSubTab(monitorSubTab);
      setMonitorSubTabNonce((n) => n + 1);
    }
    window.setTimeout(() => {
      document
        .getElementById('teacher-active-panel')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  // Role Activation (for signed-in users who haven't redeemed invite or claimed admin bootstrap)
  const [inviteCode, setInviteCode] = useState('');
  const [inviteFullName, setInviteFullName] = useState(currentUser?.fullName ?? '');
  const [inviteDept, setInviteDept] = useState('CSE');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [activationBusy, setActivationBusy] = useState(false);
  const [activationMessage, setActivationMessage] = useState<{
    type: 'error' | 'ok';
    text: string;
  } | null>(null);

  const hasExaminerAccess =
    Boolean(currentUser) &&
    (currentUser?.role === 'platform_admin' ||
      (currentUser?.role === 'teacher' && currentUser.teacherApprovalStatus === 'approved'));

  const refreshCourses = async () => {
    setWorkspaceLoadError(null);
    const [courseRes, campRes] = await Promise.all([listCourses(), listTeacherCampaigns()]);
    if (!courseRes.ok) {
      setWorkspaceLoadError(courseRes.error ?? 'Failed to load courses.');
    }
    if (courseRes.ok && courseRes.data) {
      setCourses(courseRes.data);
      const list = courseRes.data;
      if (list.length > 0 && !list.some((c) => c.id === selectedCourseId)) {
        const ownedCourse =
          currentUser?.role === 'platform_admin'
            ? list[0]
            : list.find((c) => c.ownerTeacherId === currentUser?.userId) ?? list[0];
        setSelectedCourseId(ownedCourse.id);
      } else if (list.length === 0) {
        setSelectedCourseId('');
      }
    }
    setCoursesLoaded(true);
    if (campRes.ok && campRes.data) {
      setCampaignCount(campRes.data.length);
    }
  };

  const refreshTopics = async (courseId: string) => {
    if (!courseId) {
      setTopics([]);
      return;
    }
    const res = await listTopics(courseId);
    if (res.ok && res.data) {
      setTopics(res.data);
    }
  };

  useEffect(() => {
    if (hasExaminerAccess) {
      void refreshCourses();
    }
  }, [hasExaminerAccess]);

  useEffect(() => {
    if (hasExaminerAccess && selectedCourseId) {
      void refreshTopics(selectedCourseId);
    } else {
      setTopics([]);
    }
  }, [hasExaminerAccess, selectedCourseId]);

  useEffect(() => {
    if (currentUser?.fullName && !inviteFullName) {
      setInviteFullName(currentUser.fullName);
    }
  }, [currentUser?.fullName]);

  const handleRedeemInviteWhileSignedIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setActivationBusy(true);
    setActivationMessage(null);
    const res = await redeemTeacherInviteCode(
      inviteCode,
      inviteFullName || currentUser?.fullName || 'Faculty Member',
      inviteDept,
    );
    if (!res.ok) {
      setActivationBusy(false);
      setActivationMessage({ type: 'error', text: res.error ?? 'Invite redemption failed.' });
      return;
    }
    const refreshed = await fetchCurrentUserProfile();
    setActivationBusy(false);
    if (refreshed.ok && refreshed.data) {
      onAuthChange(refreshed.data);
    }
  };

  const handleAdminBootstrapClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setActivationBusy(true);
    setActivationMessage(null);
    const res = await claimPlatformAdminBootstrap(adminPasscode);
    if (!res.ok) {
      setActivationBusy(false);
      setActivationMessage({ type: 'error', text: res.error ?? 'Admin claim failed.' });
      return;
    }
    const refreshed = await fetchCurrentUserProfile();
    setActivationBusy(false);
    if (refreshed.ok && refreshed.data) {
      onAuthChange(refreshed.data);
    }
  };

  const navItems: NavItem[] = [
    { id: 'vault', label: t('teacherTabVault') },
    { id: 'bank', label: t('teacherTabBank') },
    { id: 'campaigns', label: t('teacherTabCampaigns') },
    { id: 'monitor', label: t('teacherTabMonitor') },
    { id: 'admin', label: t('teacherTabAdmin') },
  ];

  const eyebrowClass =
    locale === 'en'
      ? 'text-xs font-medium uppercase tracking-widest text-burgundy'
      : 'text-xs font-medium text-burgundy';

  return (
    <div
      className={`min-h-screen bg-canvas text-ink flex flex-col ${
        hasExaminerAccess ? 'pb-16 md:pb-0' : ''
      }`}
    >
      <TopNavBar
        navItems={hasExaminerAccess ? navItems : []}
        activeNavId={activeNav}
        onSelectNav={setActiveNav}
        onSwitchPortal={onSwitchPortal}
      />

      <WorkspaceUtilityBar
        online={online}
        contextLabel={t('teacherModeNotice')}
        userId={currentUser?.userId ?? null}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        {!currentUser && (
          <div className="max-w-3xl mx-auto space-y-6">
            <header className="space-y-2 border-b border-line pb-5">
              <p className={eyebrowClass}>{t('teacherHeroEyebrow')}</p>
              <h1 className="font-display-serif text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
                {locale === 'bn'
                  ? 'শিক্ষক ও অ্যাডমিন সাইন-ইন'
                  : 'Sign In to Open Examiner Authority Workspace'}
                <span className="text-burgundy">.</span>
              </h1>
              <p className="text-sm text-muted leading-relaxed">
                {locale === 'bn'
                  ? 'প্রশ্নভান্ডার, ক্যাম্পেইন তৈরি ও লাইভ মনিটরিং খুলতে অনুমোদিত শিক্ষক বা অ্যাডমিন অ্যাকাউন্টে সাইন ইন করুন।'
                  : 'Campaign authoring, course vault uploads, and live supervision unlock after verified Teacher or Platform Admin authentication.'}
              </p>
            </header>

            {authChecking ? (
              <div className="bg-surface border border-line rounded-xl p-6 text-sm text-muted">
                {locale === 'bn' ? 'সেশন যাচাই করা হচ্ছে...' : 'Verifying your session...'}
              </div>
            ) : (
              <AuthPanel
                portalContext="teacher_admin"
                currentUser={currentUser}
                onAuthSuccess={onAuthChange}
              />
            )}
          </div>
        )}

        {currentUser && !hasExaminerAccess && (
          <div className="max-w-3xl mx-auto space-y-6">
            <AuthPanel
              portalContext="teacher_admin"
              currentUser={currentUser}
              onAuthSuccess={onAuthChange}
            />
            <div
              role="alert"
              className="p-5 rounded-xl bg-rose-card border border-burgundy/40 text-sm text-ink flex items-start gap-3"
            >
              <AlertTriangle className="w-5 h-5 text-burgundy shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-medium">
                  Your verified Supabase role is <strong>{currentUser.role}</strong>
                  {currentUser.teacherApprovalStatus
                    ? ` (Teacher status: ${currentUser.teacherApprovalStatus})`
                    : ''}
                  .
                </p>
                <p className="text-xs text-muted leading-relaxed">
                  Portal navigation never grants Teacher or Platform Admin permissions. Redeem an
                  Admin-issued Teacher Invite Code below, or claim first-time Platform Admin access
                  using the owner bootstrap passcode.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <form
                onSubmit={handleRedeemInviteWhileSignedIn}
                className="bg-surface border border-line rounded-xl p-5 space-y-3"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <KeyRound className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
                  <span>Redeem Teacher Invite Code</span>
                </div>
                <input
                  type="text"
                  required
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="TCH-XXXXXXXXXXXX"
                  className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-xs font-mono"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={inviteFullName}
                    onChange={(e) => setInviteFullName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={inviteDept}
                    onChange={(e) => setInviteDept(e.target.value)}
                    placeholder="Department"
                    className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={activationBusy}
                  className="w-full px-4 py-2 min-h-[40px] text-xs font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep cursor-pointer disabled:opacity-50"
                >
                  {activationBusy ? 'Verifying...' : 'Activate Teacher Role'}
                </button>
              </form>

              <form
                onSubmit={handleAdminBootstrapClaim}
                className="bg-parchment-card border border-line rounded-xl p-5 space-y-3"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Shield className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
                  <span>First-Time Platform Admin Bootstrap</span>
                </div>
                <p className="text-xs text-muted leading-relaxed">
                  Unlocks only when zero Platform Admins exist and matches server{' '}
                  <code>ADMIN_BOOTSTRAP_PASSCODE</code>.
                </p>
                <input
                  type="password"
                  required
                  value={adminPasscode}
                  onChange={(e) => setAdminPasscode(e.target.value)}
                  placeholder="Enter ADMIN_BOOTSTRAP_PASSCODE"
                  className="w-full px-3 py-2 bg-surface border border-line rounded-lg text-xs"
                />
                <button
                  type="submit"
                  disabled={activationBusy}
                  className="w-full px-4 py-2 min-h-[40px] text-xs font-medium border border-burgundy text-burgundy bg-surface rounded-lg hover:bg-burgundy hover:text-surface transition-colors cursor-pointer disabled:opacity-50"
                >
                  {activationBusy ? 'Verifying...' : 'Claim Platform Admin'}
                </button>
              </form>
            </div>

            {activationMessage && (
              <p
                role="status"
                className={`text-xs font-medium ${
                  activationMessage.type === 'error' ? 'text-burgundy' : 'text-ink'
                }`}
              >
                {activationMessage.text}
              </p>
            )}
          </div>
        )}

        {hasExaminerAccess && (
          <>
            <AuthPanel
              portalContext="teacher_admin"
              currentUser={currentUser}
              onAuthSuccess={onAuthChange}
            />

            {/* Teacher Overview Banner + Live KPI Strip + 2x3 Tool Grid */}
            <section className="space-y-6 border-b border-line pb-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-7 space-y-3 flex flex-col justify-center">
                  <p className={eyebrowClass}>{t('teacherHeroEyebrow')}</p>
                  <h1 className="font-display-serif text-3xl sm:text-4xl font-semibold text-ink leading-[1.12] tracking-tight">
                    {locale === 'bn'
                      ? `স্বাগতম, ${currentUser.fullName}`
                      : `Welcome, ${currentUser.fullName}`}
                    <span className="text-burgundy">.</span>
                  </h1>
                  <p className="text-sm sm:text-base text-muted leading-relaxed">{t('teacherHeroDesc')}</p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveNav('campaigns');
                        setOpenCampaignWizardNonce((n) => n + 1);
                        setTimeout(() => {
                          document
                            .getElementById('teacher-active-panel')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }, 60);
                      }}
                      className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] text-sm font-medium bg-burgundy text-surface rounded-xl hover:bg-burgundy-deep transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{t('teacherPrimaryCta')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveNav('vault');
                        setTimeout(() => {
                          const target =
                            document.getElementById('vault-upload-section') ??
                            document.getElementById('teacher-active-panel');
                          target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }, 60);
                      }}
                      className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] text-sm font-medium bg-surface text-ink border border-line rounded-xl hover:border-burgundy hover:text-burgundy transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <FileUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{t('teacherSecondaryCta')}</span>
                    </button>
                  </div>
                </div>

                {/* Burgundy Live Examiner Summary Strip */}
                <div className="lg:col-span-5 bg-burgundy text-surface rounded-2xl p-6 flex flex-col justify-between gap-4">
                  <div className="text-xs font-medium text-surface/80">
                    {locale === 'bn' ? 'লাইভ অ্যাকাডেমিক সারসংক্ষেপ' : 'Live Examiner Overview'}
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-3 rounded-xl bg-surface/10 border border-surface/15">
                      <div className="font-display-serif text-2xl sm:text-3xl font-semibold tabular-nums-data">
                        {courses.length}
                      </div>
                      <div className="text-[11px] text-surface/80 mt-0.5">
                        {locale === 'bn' ? 'কোর্স' : 'Courses'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-surface/10 border border-surface/15">
                      <div className="font-display-serif text-2xl sm:text-3xl font-semibold tabular-nums-data">
                        {topics.length}
                      </div>
                      <div className="text-[11px] text-surface/80 mt-0.5">
                        {locale === 'bn' ? 'টপিক' : 'Topics'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-surface/10 border border-surface/15">
                      <div className="font-display-serif text-2xl sm:text-3xl font-semibold tabular-nums-data">
                        {campaignCount}
                      </div>
                      <div className="text-[11px] text-surface/80 mt-0.5">
                        {locale === 'bn' ? 'ক্যাম্পেইন' : 'Campaigns'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Teacher Tools Grid (2x3 / 6-up desktop) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { id: 'vault', label: t('teacherTabVault'), icon: BookOpen, bg: 'bg-parchment-card' },
                  { id: 'bank', label: t('teacherTabBank'), icon: Sparkles, bg: 'bg-surface' },
                  { id: 'campaigns', label: t('teacherTabCampaigns'), icon: Megaphone, bg: 'bg-sage-card' },
                  {
                    id: 'monitor',
                    subTab: 'pov' as const,
                    label: t('teacherTabMonitor'),
                    icon: Monitor,
                    bg: 'bg-rose-card',
                  },
                  {
                    id: 'monitor',
                    subTab: 'analytics' as const,
                    label: locale === 'bn' ? 'ফলাফল ও আপিল' : 'Analytics & Appeals',
                    icon: BarChart3,
                    bg: 'bg-surface',
                  },
                  { id: 'admin', label: t('teacherTabAdmin'), icon: Shield, bg: 'bg-parchment-card' },
                ].map((tool, index) => {
                  const Icon = tool.icon;
                  const active =
                    tool.id === 'monitor'
                      ? activeNav === 'monitor' &&
                        (tool.subTab === 'analytics'
                          ? activeMonitorSubTab === 'analytics'
                          : activeMonitorSubTab !== 'analytics')
                      : activeNav === tool.id;
                  return (
                    <button
                      key={`${tool.id}-${index}`}
                      type="button"
                      onClick={() => navigateTeacherTool(tool.id, tool.subTab)}
                      className={`p-3.5 min-h-[78px] rounded-xl border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                        active
                          ? 'border-burgundy bg-parchment-card'
                          : `${tool.bg} border-line hover:border-burgundy`
                      }`}
                    >
                      <Icon className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
                      <span className="text-xs font-semibold text-ink mt-2 leading-snug">
                        {tool.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {workspaceLoadError && (
              <div
                role="alert"
                className="p-4 rounded-xl bg-rose-card border border-burgundy/40 text-xs font-medium text-burgundy flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{workspaceLoadError}</span>
              </div>
            )}

            <div id="teacher-active-panel">
              {activeNav === 'vault' && (
                <CourseVaultPanel
                  courses={courses}
                  coursesLoaded={coursesLoaded}
                  selectedCourseId={selectedCourseId}
                  topics={topics}
                  currentUserId={currentUser.userId}
                  isPlatformAdmin={currentUser.role === 'platform_admin'}
                  onSelectCourse={setSelectedCourseId}
                  onCoursesUpdated={refreshCourses}
                  onTopicsUpdated={refreshTopics}
                  onMaterialsChanged={() => setMaterialsRevision((n) => n + 1)}
                />
              )}

              {activeNav === 'bank' && (
                <QuestionBankPanel
                  courses={courses}
                  selectedCourseId={selectedCourseId}
                  topics={topics}
                  materialsRevision={materialsRevision}
                  currentUserId={currentUser.userId}
                  isPlatformAdmin={currentUser.role === 'platform_admin'}
                  onSelectCourse={setSelectedCourseId}
                />
              )}

              {activeNav === 'campaigns' && (
                <CampaignWizardPanel
                  courses={courses}
                  selectedCourseId={selectedCourseId}
                  currentUserId={currentUser.userId}
                  isPlatformAdmin={currentUser.role === 'platform_admin'}
                  openCreateNonce={openCampaignWizardNonce}
                  onSelectCourse={setSelectedCourseId}
                  onRequestVaultTab={() => setActiveNav('vault')}
                  onCampaignsUpdated={refreshCourses}
                />
              )}

              {activeNav === 'monitor' && (
                <LiveMonitorPovConsole
                  selectedCourseId={selectedCourseId}
                  initialSubTab={requestedMonitorSubTab}
                  subTabRequestNonce={monitorSubTabNonce}
                  onSubTabChange={setActiveMonitorSubTab}
                />
              )}

              {activeNav === 'admin' && (
                <AdminGovernancePanel isPlatformAdmin={currentUser.role === 'platform_admin'} />
              )}
            </div>
          </>
        )}
      </main>

      {hasExaminerAccess && (
        <MobileBottomNav
          items={[
            { id: 'vault', label: locale === 'bn' ? 'কোর্স' : 'Courses', icon: BookOpen },
            { id: 'bank', label: locale === 'bn' ? 'প্রশ্ন' : 'Bank', icon: Sparkles },
            { id: 'campaigns', label: locale === 'bn' ? 'ক্যাম্পেইন' : 'Campaigns', icon: Megaphone },
            { id: 'monitor', label: locale === 'bn' ? 'মনিটর' : 'Monitor', icon: Monitor },
          ]}
          activeId={activeNav}
          onSelect={setActiveNav}
        />
      )}
    </div>
  );
}
