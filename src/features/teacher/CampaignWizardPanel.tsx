import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  Link2,
  Plus,
  QrCode,
  Share2,
  Users,
} from 'lucide-react';
import {
  buildCampaignJoinUrl,
  canTransitionCampaignStatus,
  validateCampaignDraft,
  type CampaignStatus,
} from '../../domain/campaigns/campaignPolicy';
import type { DifficultyLevel, InputModality, Locale, QuestionOrigin } from '../../domain/types';
import { computePoolDemand } from '../../domain/viva/sessionStateMachine';
import { useI18n } from '../../i18n/I18nContext';
import {
  createTeacherCampaign,
  getCourseApprovedPoolStats,
  listCampaignParticipants,
  listTeacherCampaigns,
  setCampaignLifecycleStatus,
  type CoursePoolStats,
  type EnrolledParticipantSummary,
  type TeacherCampaignRecord,
} from '../../services/campaignRepository';
import type { CourseRecord } from '../../services/vaultRepository';
import { copyTextSafe } from '../../utils/clipboard';

interface CampaignWizardPanelProps {
  courses: CourseRecord[];
  selectedCourseId: string;
  currentUserId?: string;
  isPlatformAdmin?: boolean;
  openCreateNonce?: number;
  onSelectCourse: (courseId: string) => void;
  onRequestVaultTab?: () => void;
  onCampaignsUpdated?: () => Promise<void> | void;
}

const VALIDATION_ERROR_LABELS: Record<string, string> = {
  course_required: 'Select a course',
  title_min_3: 'Campaign title must be at least 3 characters',
  main_count_range: 'Main questions per student must be between 1 and 30',
  followups_range: 'Max follow-ups must be between 0 and 5',
  timer_range: 'Seconds per question must be between 20 and 600',
  participants_min_1: 'Max participants must be at least 1',
  sources_required: 'Enable at least one question source',
  deadline_after_expiry: 'Registration deadline cannot be after campaign expiry',
};

export function CampaignWizardPanel({
  courses,
  selectedCourseId,
  currentUserId,
  isPlatformAdmin = false,
  openCreateNonce = 0,
  onSelectCourse,
  onRequestVaultTab,
  onCampaignsUpdated,
}: CampaignWizardPanelProps) {
  const { locale, t } = useI18n();
  const [subView, setSubView] = useState<'list' | 'create'>(openCreateNonce > 0 ? 'create' : 'list');
  const [campaigns, setCampaigns] = useState<TeacherCampaignRecord[]>([]);
  const [poolStats, setPoolStats] = useState<CoursePoolStats | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  // Wizard fields
  const [title, setTitle] = useState('');
  const [maxParticipants, setMaxParticipants] = useState(10);
  const [mainQuestionCount, setMainQuestionCount] = useState(3);
  const [maxFollowups, setMaxFollowups] = useState(1);
  const [secondsPerQuestion, setSecondsPerQuestion] = useState(120);
  const [allowedSources, setAllowedSources] = useState<QuestionOrigin[]>(['teacher_authored']);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('normal');
  const [language, setLanguage] = useState<Locale>('en');
  const [modality, setModality] = useState<InputModality>('text_and_voice');
  const [requireIntegrityGuard, setRequireIntegrityGuard] = useState(true);
  const [startsAt, setStartsAt] = useState('');
  const [registrationDeadline, setRegistrationDeadline] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);

  // Share / QR / Participants expansion state
  const [qrCampaignId, setQrCampaignId] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [rosterCampaignId, setRosterCampaignId] = useState<string | null>(null);
  const [rosterRows, setRosterRows] = useState<EnrolledParticipantSummary[]>([]);
  const [rosterLoadingId, setRosterLoadingId] = useState<string | null>(null);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) ?? null;
  const ownsSelectedCourse =
    Boolean(selectedCourse) &&
    (isPlatformAdmin || !currentUserId || selectedCourse?.ownerTeacherId === currentUserId);

  const loadCampaigns = async () => {
    setLoading(true);
    try {
      const res = await listTeacherCampaigns();
      if (res.ok && res.data) {
        setCampaigns(res.data);
      } else if (!res.ok && res.error) {
        setFeedback({ type: 'error', text: res.error });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCampaigns();
  }, []);

  useEffect(() => {
    if (openCreateNonce > 0) {
      setFeedback(null);
      setSubView('create');
    }
  }, [openCreateNonce]);

  useEffect(() => {
    if (!selectedCourseId) {
      setPoolStats(null);
      setPinnedIds([]);
      return;
    }
    void getCourseApprovedPoolStats(selectedCourseId).then((res) => {
      if (res.ok && res.data) {
        setPoolStats(res.data);
        setPinnedIds((prev) =>
          prev.filter((id) => res.data?.approvedQuestions.some((q) => q.id === id)),
        );
      }
    });
  }, [selectedCourseId]);

  const toggleSource = (source: QuestionOrigin) => {
    setAllowedSources((prev) =>
      prev.includes(source) ? prev.filter((s) => s !== source) : [...prev, source],
    );
  };

  const togglePin = (questionId: string) => {
    setPinnedIds((prev) =>
      prev.includes(questionId) ? prev.filter((id) => id !== questionId) : [...prev, questionId],
    );
  };

  const approvedBankForSources = poolStats
    ? allowedSources.reduce((acc, src) => acc + (poolStats.approvedByOrigin[src] ?? 0), 0)
    : 0;

  const hasOnlineSource = allowedSources.includes('online_resource_ai');
  const capacity = computePoolDemand({
    participantCount: maxParticipants,
    mainQuestionsPerStudent: mainQuestionCount,
    maxFollowUpsPerStudent: maxFollowups,
    pinnedQuestionCount: pinnedIds.length,
    eligibleApprovedPoolSize: approvedBankForSources,
  });

  const handleCreateCampaign = async (initialStatus: 'draft' | 'published' | 'active') => {
    setFeedback(null);
    if (selectedCourse && !ownsSelectedCourse) {
      setFeedback({
        type: 'error',
        text: `Course ${selectedCourse.code} belongs to another instructor. Select or create your own course in Courses & Vault first.`,
      });
      return;
    }

    const validationErrors = validateCampaignDraft({
      courseId: selectedCourseId,
      title,
      mainQuestionCount,
      maxFollowupsPerQuestion: maxFollowups,
      secondsPerQuestion,
      maxParticipants,
      allowedSources,
      difficulty,
      language,
      modality,
      startsAt: startsAt || null,
      registrationDeadline: registrationDeadline || null,
      expiresAt: expiresAt || null,
    });

    if (validationErrors.length > 0) {
      setFeedback({
        type: 'error',
        text: validationErrors
          .map((code) => VALIDATION_ERROR_LABELS[code] ?? code)
          .join(' · '),
      });
      return;
    }

    if (initialStatus !== 'draft' && !hasOnlineSource && !capacity.canPublish) {
      setFeedback({
        type: 'error',
        text: `Cannot publish yet: unique demand (${capacity.totalUniqueDemand}) exceeds approved bank pool (${capacity.availablePoolSize}). Enable Online Search (Source B), reduce participants/questions, or Save as Draft.`,
      });
      return;
    }

    setBusy(true);
    try {
      const res = await createTeacherCampaign({
        courseId: selectedCourseId,
        title,
        mainQuestionCount,
        maxFollowupsPerQuestion: maxFollowups,
        secondsPerQuestion,
        maxParticipants,
        allowedSources,
        difficulty,
        language,
        modality,
        requireIntegrityGuard,
        initialStatus,
        startsAt: startsAt ? new Date(startsAt).toISOString() : null,
        registrationDeadline: registrationDeadline
          ? new Date(registrationDeadline).toISOString()
          : null,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
        pinnedQuestionIds: pinnedIds,
      });

      if (!res.ok || !res.data) {
        setFeedback({ type: 'error', text: res.error ?? 'Failed to create campaign.' });
        return;
      }

      setTitle('');
      setPinnedIds([]);
      setSubView('list');
      await Promise.all([loadCampaigns(), Promise.resolve(onCampaignsUpdated?.())]);
      setFeedback({
        type: 'ok',
        text: `Campaign created (${res.data.status}) with join code ${res.data.shareToken}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unexpected error while creating campaign.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTransitionStatus = async (campaignId: string, nextStatus: CampaignStatus) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await setCampaignLifecycleStatus(campaignId, nextStatus);
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Status transition failed.' });
        return;
      }
      await Promise.all([loadCampaigns(), Promise.resolve(onCampaignsUpdated?.())]);
      setFeedback({ type: 'ok', text: `Campaign status updated to ${nextStatus}.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Status transition failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const getJoinUrl = (token: string) =>
    buildCampaignJoinUrl(
      typeof window !== 'undefined' ? window.location.origin : 'https://viva.local',
      token,
    );

  const handleCopyJoinLink = async (token: string) => {
    const url = getJoinUrl(token);
    const ok = await copyTextSafe(url);
    if (ok) {
      setFeedback({ type: 'ok', text: `HTTPS join link copied: ${url}` });
    } else {
      setFeedback({ type: 'ok', text: `Join link ready (copy manually): ${url}` });
    }
  };

  const handleShareJoinLink = async (camp: TeacherCampaignRecord) => {
    const url = getJoinUrl(camp.shareToken);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: camp.title,
          text: `Join ${camp.courseCode} Viva Campaign (${camp.shareToken})`,
          url,
        });
        setFeedback({ type: 'ok', text: 'Campaign join link shared.' });
        return;
      } catch {
        // User cancelled share sheet or platform fell back to copy
      }
    }
    await handleCopyJoinLink(camp.shareToken);
  };

  const handleToggleQr = async (camp: TeacherCampaignRecord) => {
    if (qrCampaignId === camp.id) {
      setQrCampaignId(null);
      setQrDataUrl('');
      return;
    }
    try {
      const url = getJoinUrl(camp.shareToken);
      const dataUrl = await QRCode.toDataURL(url, {
        width: 240,
        margin: 2,
        color: { dark: '#1C1B18', light: '#F8F7F2' },
      });
      setQrCampaignId(camp.id);
      setQrDataUrl(dataUrl);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to generate QR code.',
      });
    }
  };

  const handleToggleRoster = async (campaignId: string) => {
    if (rosterCampaignId === campaignId) {
      setRosterCampaignId(null);
      setRosterRows([]);
      return;
    }
    setRosterLoadingId(campaignId);
    try {
      const res = await listCampaignParticipants(campaignId);
      if (res.ok && res.data) {
        setRosterCampaignId(campaignId);
        setRosterRows(res.data);
      } else if (!res.ok && res.error) {
        setFeedback({ type: 'error', text: res.error });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load enrolled students.',
      });
    } finally {
      setRosterLoadingId(null);
    }
  };

  const eligiblePinnedOptions = (poolStats?.approvedQuestions ?? []).filter((q) =>
    allowedSources.includes(q.origin),
  );

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <div>
          <h2 className="font-display-serif text-2xl font-semibold text-ink">
            {locale === 'bn'
              ? 'ক্যাম্পেইন উইজার্ড, জয়েন লিংক ও লাইফসাইকেল'
              : 'Viva Campaigns, Join Links & Capacity Audit'}
          </h2>
          <p className="text-xs text-muted mt-1">
            Publish capacity-verified campaigns, issue HTTPS <code>/join/</code> invitations and QR
            codes, and manage lifecycle states cleanly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubView('list')}
            className={`px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap shrink-0 ${
              subView === 'list'
                ? 'bg-parchment-card border-burgundy text-burgundy'
                : 'bg-surface border-line text-ink'
            }`}
          >
            All Campaigns ({campaigns.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setSubView('create');
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap shrink-0 ${
              subView === 'create'
                ? 'bg-burgundy text-surface border-burgundy'
                : 'bg-surface border-line text-ink hover:border-burgundy'
            }`}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Campaign Wizard</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`p-3.5 rounded-lg border text-xs font-medium flex items-center gap-2 ${
            feedback.type === 'error'
              ? 'bg-rose-card border-burgundy/40 text-burgundy'
              : 'bg-sage-card border-line text-ink'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
          )}
          <span className="break-all">{feedback.text}</span>
        </div>
      )}

      {subView === 'create' && (
        <div className="space-y-6">
          {courses.length === 0 ? (
            <div className="p-5 bg-rose-card border border-burgundy/40 rounded-xl text-sm text-ink flex flex-wrap items-center justify-between gap-3">
              <span>
                Create a Course in the <strong>Courses &amp; Vault</strong> tab first before
                creating a Viva campaign.
              </span>
              {onRequestVaultTab && (
                <button
                  type="button"
                  onClick={onRequestVaultTab}
                  className="px-4 py-2 text-xs font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep cursor-pointer"
                >
                  Open Courses &amp; Vault
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 7 cols: Campaign Settings */}
              <div className="lg:col-span-7 bg-surface border border-line rounded-xl p-6 space-y-5">
                <h3 className="font-display-serif text-xl font-semibold text-ink">
                  01. Campaign Blueprint & Schedule
                </h3>

                {selectedCourse && !ownsSelectedCourse && (
                  <div className="p-3 rounded-lg bg-rose-card border border-burgundy/40 text-xs text-burgundy">
                    Selected course <strong>{selectedCourse.code}</strong> belongs to another
                    instructor. Choose or create your own course to publish a campaign.
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Course</label>
                    <select
                      value={selectedCourseId}
                      onChange={(e) => onSelectCourse(e.target.value)}
                      className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
                    >
                      {courses.map((c) => {
                        const isOther =
                          !isPlatformAdmin &&
                          Boolean(currentUserId) &&
                          c.ownerTeacherId !== currentUserId;
                        return (
                          <option key={c.id} value={c.id}>
                            {c.code} — {c.titleEn}
                            {isOther ? ' [Read-only]' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Campaign Title
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. CSE 4101 Midterm Oral Viva"
                      className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Max Participants
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={maxParticipants}
                      onChange={(e) => {
                        const v = Number.parseInt(e.target.value, 10);
                        setMaxParticipants(Number.isFinite(v) ? Math.max(1, v) : 1);
                      }}
                      className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm tabular-nums-data"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Main Qs / Student
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={mainQuestionCount}
                      onChange={(e) => {
                        const v = Number.parseInt(e.target.value, 10);
                        setMainQuestionCount(Number.isFinite(v) ? Math.max(1, Math.min(30, v)) : 1);
                      }}
                      className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm tabular-nums-data"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Max Follow-Ups
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={5}
                      value={maxFollowups}
                      onChange={(e) => {
                        const v = Number.parseInt(e.target.value, 10);
                        setMaxFollowups(Number.isFinite(v) ? Math.max(0, Math.min(5, v)) : 0);
                      }}
                      className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm tabular-nums-data"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Seconds / Q
                    </label>
                    <input
                      type="number"
                      min={20}
                      max={600}
                      step={10}
                      value={secondsPerQuestion}
                      onChange={(e) => {
                        const v = Number.parseInt(e.target.value, 10);
                        setSecondsPerQuestion(Number.isFinite(v) ? Math.max(20, Math.min(600, v)) : 60);
                      }}
                      className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm tabular-nums-data"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Difficulty</label>
                    <select
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                      className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
                    >
                      <option value="easy">Easy</option>
                      <option value="normal">Normal</option>
                      <option value="hard">Hard</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Language</label>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as Locale)}
                      className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
                    >
                      <option value="en">English</option>
                      <option value="bn">Bangla</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Modality</label>
                    <select
                      value={modality}
                      onChange={(e) => setModality(e.target.value as InputModality)}
                      className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
                    >
                      <option value="text_and_voice">Text + Voice</option>
                      <option value="text">Text Only</option>
                      <option value="voice">Voice Only</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-ink">
                    Allowed Question Sources (QSRC-01)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <label className="flex items-center gap-2 p-2.5 rounded-lg border border-line bg-canvas cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowedSources.includes('teacher_authored')}
                        onChange={() => toggleSource('teacher_authored')}
                      />
                      <span>
                        C. Teacher Bank ({poolStats?.approvedByOrigin.teacher_authored ?? 0})
                      </span>
                    </label>
                    <label className="flex items-center gap-2 p-2.5 rounded-lg border border-line bg-canvas cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowedSources.includes('course_material_ai')}
                        onChange={() => toggleSource('course_material_ai')}
                      />
                      <span>
                        A. Materials ({poolStats?.approvedByOrigin.course_material_ai ?? 0})
                      </span>
                    </label>
                    <label className="flex items-center gap-2 p-2.5 rounded-lg border border-line bg-canvas cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowedSources.includes('online_resource_ai')}
                        onChange={() => toggleSource('online_resource_ai')}
                      />
                      <span>B. Online Search</span>
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Starts At (Optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={startsAt}
                      onChange={(e) => setStartsAt(e.target.value)}
                      className="w-full px-2.5 py-2 bg-canvas border border-line rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Registration Deadline
                    </label>
                    <input
                      type="datetime-local"
                      value={registrationDeadline}
                      onChange={(e) => setRegistrationDeadline(e.target.value)}
                      className="w-full px-2.5 py-2 bg-canvas border border-line rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Expires At (Optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={expiresAt}
                      onChange={(e) => setExpiresAt(e.target.value)}
                      className="w-full px-2.5 py-2 bg-canvas border border-line rounded-lg text-xs"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireIntegrityGuard}
                    onChange={(e) => setRequireIntegrityGuard(e.target.checked)}
                  />
                  <span>Enable Exam Integrity & Focus Telemetry Guard (INTEGRITY-01)</span>
                </label>
              </div>

              {/* Right 5 cols: Capacity Audit + Optional Pinned Questions */}
              <div className="lg:col-span-5 space-y-5">
                <div
                  className={`p-5 rounded-xl border space-y-3 ${
                    capacity.canPublish || hasOnlineSource
                      ? 'bg-sage-card border-line'
                      : 'bg-rose-card border-burgundy/40'
                  }`}
                >
                  <div className="flex items-center gap-2 font-display-serif text-lg font-semibold text-ink">
                    {capacity.canPublish || hasOnlineSource ? (
                      <CheckCircle2 className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
                    )}
                    <span>{t('tqCapacityTitle')}</span>
                  </div>
                  <div className="text-xs font-mono tabular-nums-data text-ink space-y-1">
                    <div>
                      Unique Demand: <strong>{capacity.totalUniqueDemand}</strong> (
                      {capacity.requiredMainSlots} main + {capacity.requiredFollowUpSlots}{' '}
                      follow-ups)
                    </div>
                    <div>
                      Approved Course Bank Pool: <strong>{capacity.availablePoolSize}</strong>
                    </div>
                    <div>
                      Pinned Questions Selected: <strong>{pinnedIds.length}</strong> / max{' '}
                      {capacity.requiredMainSlots}
                    </div>
                    {!hasOnlineSource && capacity.shortfall > 0 && (
                      <div className="space-y-2 pt-1">
                        <div className="text-burgundy font-semibold">
                          Shortfall: {capacity.shortfall} more approved question(s) needed to publish
                          without Source B.
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => toggleSource('online_resource_ai')}
                            className="px-3 py-1.5 text-[11px] font-sans font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep cursor-pointer"
                          >
                            Enable Online Search (Source B) to Publish
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-parchment-card border border-line rounded-xl p-5 space-y-3">
                  <div className="font-display-serif text-base font-semibold text-ink">
                    02. Pin Approved Questions (Optional TQ-01 Priority)
                  </div>
                  <p className="text-xs text-muted">
                    Pinned questions are allocated first in Phase 5 before random selection, while
                    still enforcing campaign-wide question uniqueness.
                  </p>
                  {eligiblePinnedOptions.length === 0 ? (
                    <p className="text-xs text-muted">
                      No approved questions found in this course for the selected sources yet.
                    </p>
                  ) : (
                    <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                      {eligiblePinnedOptions.map((q) => (
                        <label
                          key={q.id}
                          className="flex items-start gap-2.5 p-2.5 bg-surface border border-line rounded-lg text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={pinnedIds.includes(q.id)}
                            onChange={() => togglePin(q.id)}
                            className="mt-0.5"
                          />
                          <div className="space-y-0.5">
                            <div className="font-mono text-burgundy">
                              {q.origin === 'teacher_authored' ? 'Source C' : 'Source A'} ·{' '}
                              {q.difficulty} · {q.language}
                            </div>
                            <div className="text-ink line-clamp-2">{q.promptPreview}</div>
                          </div>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {feedback && feedback.type === 'error' && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg border bg-rose-card border-burgundy/40 text-xs font-medium text-burgundy flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{feedback.text}</span>
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCreateCampaign('draft')}
                    className="flex-1 px-4 py-2.5 min-h-[44px] text-xs font-medium bg-surface border border-line text-ink rounded-lg hover:border-burgundy cursor-pointer disabled:opacity-50"
                  >
                    Save as Draft
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCreateCampaign('published')}
                    className="flex-1 px-4 py-2.5 min-h-[44px] text-xs font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Creating...' : 'Publish Campaign'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {subView === 'list' && (
        <div className="space-y-4">
          {loading ? (
            <div className="bg-surface border border-line rounded-xl p-8 text-sm text-muted">
              Loading campaigns...
            </div>
          ) : campaigns.length === 0 ? (
            <div className="bg-surface border border-line rounded-xl p-8 text-sm text-muted space-y-2">
              <p>No campaigns created yet.</p>
              <p className="text-xs">
                Use <strong>New Campaign Wizard</strong> above to create a Viva campaign and
                generate an HTTPS <code>/join/</code> link & QR code.
              </p>
            </div>
          ) : (
            campaigns.map((camp) => {
              const joinUrl = getJoinUrl(camp.shareToken);
              const possibleNext: CampaignStatus[] = (
                ['published', 'active', 'paused', 'closed', 'revoked'] as CampaignStatus[]
              ).filter((st) => canTransitionCampaignStatus(camp.status, st));

              return (
                <article
                  key={camp.id}
                  className="bg-surface border border-line rounded-xl p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs text-muted tabular-nums-data">
                        <span className="font-mono text-burgundy">{camp.courseCode}</span> · Status:{' '}
                        <strong className="text-ink">{camp.status}</strong> · Participants:{' '}
                        <strong>
                          {camp.enrolledCount} / {camp.maxParticipants}
                        </strong>{' '}
                        · {camp.mainQuestionCount} Qs · {camp.secondsPerQuestion}s/q · Pinned:{' '}
                        {camp.pinnedCount}
                      </div>
                      <h3 className="font-display-serif text-xl font-semibold text-ink">
                        {camp.title}
                      </h3>
                      <div className="text-xs text-muted">
                        Token: <code className="font-mono text-ink">{camp.shareToken}</code> ·
                        Sources: {camp.allowedSources.join(' + ')}
                        {camp.registrationDeadline &&
                          ` · Deadline: ${new Date(camp.registrationDeadline).toLocaleString()}`}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {possibleNext.map((nextSt) => (
                        <button
                          key={nextSt}
                          type="button"
                          disabled={busy}
                          onClick={() => handleTransitionStatus(camp.id, nextSt)}
                          className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                            nextSt === 'active' || nextSt === 'published'
                              ? 'bg-burgundy text-surface border-burgundy hover:bg-burgundy-deep'
                              : 'bg-canvas text-ink border-line hover:border-burgundy'
                          }`}
                        >
                          {nextSt === 'published'
                            ? 'Publish'
                            : nextSt === 'active'
                              ? 'Activate'
                              : nextSt === 'paused'
                                ? 'Pause'
                                : nextSt === 'closed'
                                  ? 'Close'
                                  : 'Revoke'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* HTTPS Join Link & Sharing Controls */}
                  <div className="p-4 rounded-lg bg-parchment-card/60 border border-line flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs min-w-0 flex-1">
                      <Link2 className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
                      <code className="font-mono text-ink truncate">{joinUrl}</code>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyJoinLink(camp.shareToken)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface border border-line rounded-lg hover:border-burgundy cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copy Link</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShareJoinLink(camp)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface border border-line rounded-lg hover:border-burgundy cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Share</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleQr(camp)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface border border-line rounded-lg hover:border-burgundy cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{qrCampaignId === camp.id ? 'Hide QR' : 'QR Code'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={rosterLoadingId === camp.id}
                        onClick={() => handleToggleRoster(camp.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface border border-line rounded-lg hover:border-burgundy cursor-pointer disabled:opacity-50"
                      >
                        <Users className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {rosterLoadingId === camp.id
                            ? 'Loading...'
                            : `Enrolled (${camp.enrolledCount})`}
                        </span>
                      </button>
                    </div>
                  </div>

                  {qrCampaignId === camp.id && qrDataUrl && (
                    <div className="p-4 rounded-lg bg-canvas border border-line flex flex-wrap items-center gap-5">
                      <img
                        src={qrDataUrl}
                        alt={`QR Code for ${camp.title}`}
                        className="w-36 h-36 rounded-lg border border-line bg-canvas"
                      />
                      <div className="space-y-2 text-xs">
                        <div className="font-semibold text-ink">
                          Scan to Open HTTPS Join Link ({camp.shareToken})
                        </div>
                        <p className="text-muted max-w-md">
                          Students scanning this QR code land on <code>/join/{camp.shareToken}</code>{' '}
                          and are verified online before enrollment.
                        </p>
                        <a
                          href={qrDataUrl}
                          download={`${camp.shareToken}-qr.png`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium bg-surface border border-line rounded-lg hover:border-burgundy text-ink"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Download QR PNG</span>
                        </a>
                      </div>
                    </div>
                  )}

                  {rosterCampaignId === camp.id && (
                    <div className="p-4 rounded-lg bg-canvas border border-line space-y-2 text-xs">
                      <div className="font-semibold text-ink">
                        Enrolled Student Roster ({rosterRows.length})
                      </div>
                      {rosterRows.length === 0 ? (
                        <p className="text-muted">No students have enrolled yet.</p>
                      ) : (
                        <div className="divide-y divide-line">
                          {rosterRows.map((stu) => (
                            <div
                              key={stu.enrollmentId}
                              className="py-2 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div>
                                <strong className="text-ink">{stu.fullName}</strong> · ID:{' '}
                                <span className="font-mono">{stu.studentIdNumber}</span> ·{' '}
                                {stu.department} (Level {stu.levelName}, Term {stu.termName})
                              </div>
                              <div className="text-muted tabular-nums-data">
                                Status: <strong className="text-burgundy">{stu.status}</strong> ·{' '}
                                {new Date(stu.enrolledAt).toLocaleString()}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}
