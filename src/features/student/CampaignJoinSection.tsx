import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Link2, ShieldCheck } from 'lucide-react';
import { extractCampaignToken } from '../../domain/campaigns/campaignPolicy';
import { useI18n } from '../../i18n/I18nContext';
import {
  enrollStudentInCampaign,
  listMyStudentEnrollments,
  lookupCampaignByTokenOrUrl,
  type CampaignLookupPreview,
  type StudentEnrollmentRecord,
} from '../../services/campaignRepository';

import type { InputModality } from '../../domain/types';

export interface LaunchCampaignPayload {
  campaignId: string;
  campaignTitle: string;
  courseCode: string;
  modality?: InputModality;
}

interface CampaignJoinSectionProps {
  initialJoinToken?: string | null;
  compact?: boolean;
  onLaunchCampaignViva?: (payload: LaunchCampaignPayload) => void;
}

export function CampaignJoinSection({
  initialJoinToken,
  compact = false,
  onLaunchCampaignViva,
}: CampaignJoinSectionProps) {
  const { locale, t } = useI18n();
  const [campaignInput, setCampaignInput] = useState(initialJoinToken ?? '');
  const [preview, setPreview] = useState<CampaignLookupPreview | null>(null);
  const [enrollments, setEnrollments] = useState<StudentEnrollmentRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  const loadEnrollments = async () => {
    const res = await listMyStudentEnrollments();
    if (res.ok && res.data) {
      setEnrollments(res.data);
    }
  };

  const runLookup = async (rawToken: string) => {
    const extracted = extractCampaignToken(rawToken);
    if (!extracted) {
      setFeedback({ type: 'error', text: t('campaignCodeError') });
      setPreview(null);
      return;
    }
    setBusy(true);
    setFeedback(null);
    const res = await lookupCampaignByTokenOrUrl(extracted);
    setBusy(false);
    if (!res.ok || !res.data) {
      setPreview(null);
      setFeedback({ type: 'error', text: res.error ?? 'Campaign not found.' });
      return;
    }
    setPreview(res.data);
  };

  useEffect(() => {
    void loadEnrollments();
    if (initialJoinToken) {
      setCampaignInput(initialJoinToken);
      void runLookup(initialJoinToken);
    }
  }, [initialJoinToken]);

  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLookup(campaignInput);
  };

  const handleConfirmEnroll = async () => {
    if (!preview) return;
    setBusy(true);
    setFeedback(null);
    const res = await enrollStudentInCampaign(preview.shareToken);
    setBusy(false);
    if (!res.ok || !res.data) {
      setFeedback({ type: 'error', text: res.error ?? 'Enrollment failed.' });
      return;
    }
    await Promise.all([runLookup(preview.shareToken), loadEnrollments()]);
    setFeedback({
      type: 'ok',
      text: res.data.alreadyEnrolled
        ? locale === 'bn'
          ? 'আপনি ইতোমধ্যেই এই ক্যাম্পেইনে এনরোল করা আছেন।'
          : 'You are already enrolled in this campaign.'
        : locale === 'bn'
          ? 'ক্যাম্পেইনে এনরোলমেন্ট সফল হয়েছে। এখন আপনি লাইভ ভাইভা শুরু করতে পারেন।'
          : 'Successfully enrolled in campaign. You can now launch your Live Viva session.',
    });
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleLookupSubmit}
        className="bg-surface border border-line rounded-xl p-6 sm:p-7 space-y-4"
      >
        <label htmlFor="campaign-code-input" className="block text-sm font-medium text-ink">
          {t('campaignCodeLabel')}
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Link2
              className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="campaign-code-input"
              type="text"
              value={campaignInput}
              onChange={(e) => {
                setCampaignInput(e.target.value);
                setFeedback(null);
              }}
              placeholder={t('campaignCodePlaceholder')}
              className="w-full pl-10 pr-4 py-2.5 min-h-[46px] bg-canvas border border-line rounded-lg text-sm text-ink placeholder:text-muted/70"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2.5 min-h-[46px] text-sm font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {busy ? 'Checking...' : t('campaignJoinBtn')}
          </button>
        </div>

        {feedback && (
          <div
            role="status"
            className={`p-3 rounded-lg border text-xs font-medium flex items-center gap-2 ${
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
            <span>{feedback.text}</span>
          </div>
        )}

        {preview && (
          <div className="p-5 rounded-xl bg-parchment-card border border-line space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs text-muted tabular-nums-data">
                  <span className="font-mono text-burgundy">{preview.courseCode}</span> ·{' '}
                  {locale === 'bn' ? preview.courseTitleBn : preview.courseTitleEn} · Status:{' '}
                  <strong className="text-ink">{preview.status}</strong>
                </div>
                <h3 className="font-display-serif text-xl font-semibold text-ink">
                  {preview.title}
                </h3>
                <div className="text-xs text-muted tabular-nums-data">
                  {preview.mainQuestionCount} Main Qs · {preview.secondsPerQuestion}s/q · Seats:{' '}
                  <strong>
                    {preview.enrolledCount} / {preview.maxParticipants}
                  </strong>
                  {preview.registrationDeadline &&
                    ` · Deadline: ${new Date(preview.registrationDeadline).toLocaleString()}`}
                </div>
              </div>

              {preview.alreadyEnrolled ? (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-burgundy">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Enrolled ({preview.myEnrollmentStatus})</span>
                  </span>
                  {onLaunchCampaignViva && (
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchCampaignViva({
                          campaignId: preview.id,
                          campaignTitle: preview.title,
                          courseCode: preview.courseCode,
                          modality: preview.policy?.modality,
                        })
                      }
                      className="px-4 py-2 min-h-[38px] text-xs font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep cursor-pointer whitespace-nowrap"
                    >
                      {preview.myEnrollmentStatus === 'completed'
                        ? locale === 'bn'
                          ? 'উত্তর সারাংশ দেখুন'
                          : 'View Attempt Log'
                        : preview.myEnrollmentStatus === 'in_progress'
                          ? locale === 'bn'
                            ? 'ভাইভা পুনরায় শুরু করুন'
                            : 'Resume Live Viva'
                          : locale === 'bn'
                            ? 'লাইভ ভাইভা শুরু করুন'
                            : 'Start Live Viva'}
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={
                    busy ||
                    !preview.studentProfileComplete ||
                    (preview.status !== 'published' && preview.status !== 'active')
                  }
                  onClick={handleConfirmEnroll}
                  className="px-4 py-2.5 min-h-[42px] text-xs font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {busy
                    ? 'Enrolling...'
                    : locale === 'bn'
                      ? 'ক্যাম্পেইনে এনরোল করুন'
                      : 'Confirm & Enroll'}
                </button>
              )}
            </div>

            {!preview.studentProfileComplete && !preview.alreadyEnrolled && (
              <p className="text-xs text-burgundy font-medium">
                {locale === 'bn'
                  ? 'এনরোল করতে আপনার Student ID, Department, Level, Term, Course তথ্য সম্পূর্ণ ও verified থাকতে হবে।'
                  : 'Complete your verified Student Academic Profile (ID, Dept, Level, Term, Course) before enrolling.'}
              </p>
            )}

            {preview.status !== 'published' && preview.status !== 'active' && (
              <p className="text-xs text-burgundy font-medium">
                This campaign is currently <strong>{preview.status}</strong> and is not open for new
                enrollments.
              </p>
            )}
          </div>
        )}
      </form>

      {!compact && enrollments.length > 0 && (
        <div className="bg-surface border border-line rounded-xl p-6 space-y-4">
          <h3 className="font-display-serif text-xl font-semibold text-ink">
            {locale === 'bn'
              ? `আমার এনরোলকৃত ক্যাম্পেইনসমূহ (${enrollments.length})`
              : `My Enrolled Campaigns (${enrollments.length})`}
          </h3>
          <div className="divide-y divide-line">
            {enrollments.map((enr) => (
              <div
                key={enr.enrollmentId}
                className="py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-semibold text-sm text-ink">{enr.campaignTitle}</div>
                  <div className="text-muted tabular-nums-data">
                    <span className="font-mono text-burgundy">{enr.courseCode}</span> ·{' '}
                    {locale === 'bn' ? enr.courseTitleBn : enr.courseTitleEn} ·{' '}
                    {enr.mainQuestionCount} Qs · {enr.secondsPerQuestion}s/q · Code:{' '}
                    <code>{enr.shareToken}</code>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-right tabular-nums-data text-muted">
                    <div>
                      Campaign: <strong className="text-ink">{enr.campaignStatus}</strong> ·
                      Enrollment: <strong className="text-burgundy">{enr.status}</strong>
                    </div>
                    <div>{new Date(enr.enrolledAt).toLocaleString()}</div>
                  </div>
                  {onLaunchCampaignViva && (
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchCampaignViva({
                          campaignId: enr.campaignId,
                          campaignTitle: enr.campaignTitle,
                          courseCode: enr.courseCode,
                          modality: enr.policy?.modality,
                        })
                      }
                      className="px-4 py-2 min-h-[38px] text-xs font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep cursor-pointer whitespace-nowrap"
                    >
                      {enr.status === 'completed'
                        ? locale === 'bn'
                          ? 'উত্তর দেখুন'
                          : 'View Log'
                        : enr.status === 'in_progress'
                          ? locale === 'bn'
                            ? 'পুনরায় শুরু'
                            : 'Resume Viva'
                          : locale === 'bn'
                            ? 'ভাইভা শুরু'
                            : 'Start Viva'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
