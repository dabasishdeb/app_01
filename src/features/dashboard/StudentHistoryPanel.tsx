import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  History,
  RefreshCw,
  Scale,
} from 'lucide-react';
import { CircularScoreRing } from '../../components/ui/CircularScoreRing';
import type { VivaMode } from '../../domain/types';
import { useI18n } from '../../i18n/I18nContext';
import { submitEvaluationAppeal } from '../../services/appealsRepository';
import {
  fetchSessionReportData,
  listStudentSessionHistory,
  type SessionReportPayload,
  type StudentSessionHistoryItem,
} from '../../services/reportsRepository';
import { AppealsWorkflowPanel } from '../appeals/AppealsWorkflowPanel';
import type { SessionAttemptWithMeta } from '../mastery/conceptMastery';
import { ConceptMasteryMapPanel } from '../mastery/ConceptMasteryMapPanel';
import { downloadVivaPdfReport } from '../reports/pdfReportExporter';

interface StudentHistoryPanelProps {
  focusSection?: 'history' | 'mastery' | 'recovery' | 'calibration' | 'appeals';
  focusNonce?: number;
  onLaunchTargetedPractice: (courseId: string, conceptHint: string) => void;
}

export function StudentHistoryPanel({
  focusSection = 'history',
  focusNonce = 0,
  onLaunchTargetedPractice,
}: StudentHistoryPanelProps) {
  const { locale } = useI18n();
  const [sessions, setSessions] = useState<StudentSessionHistoryItem[]>([]);
  const [summaryMode, setSummaryMode] = useState<VivaMode>('exam');
  const [selectedReport, setSelectedReport] = useState<SessionReportPayload | null>(null);
  const [masteryEntries, setMasteryEntries] = useState<SessionAttemptWithMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [appealReasons, setAppealReasons] = useState<Record<string, string>>({});
  const [appealBusyId, setAppealBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listStudentSessionHistory();
      if (!res.ok || !res.data) {
        if (res.error) setFeedback({ type: 'error', text: res.error });
        return;
      }
      setSessions(res.data);

      // Hydrate recent reports for DIF-02/DIF-03/DIF-05 mastery & misconception tracking
      const recent = res.data.slice(0, 8);
      const reportResults = await Promise.all(recent.map((s) => fetchSessionReportData(s.sessionId)));
      const collected: SessionAttemptWithMeta[] = [];
      let firstLoadedReport: SessionReportPayload | null = null;
      for (const rr of reportResults) {
        if (rr.ok && rr.data) {
          if (!firstLoadedReport && rr.data.attempts.length > 0) {
            firstLoadedReport = rr.data;
          }
          for (const att of rr.data.attempts) {
            collected.push({
              courseId: rr.data.session.courseId,
              courseCode: rr.data.session.courseCode,
              mode: rr.data.session.mode,
              attempt: att,
            });
          }
        }
      }
      setMasteryEntries(collected);
      if (firstLoadedReport) {
        setSelectedReport((prev) => prev ?? firstLoadedReport);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load student history.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (!focusNonce || focusSection === 'history') return;
    const targetId = `student-section-${focusSection}`;
    const timer = window.setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [focusSection, focusNonce]);

  const handleInspectReport = async (sessionId: string) => {
    setFeedback(null);
    try {
      const res = await fetchSessionReportData(sessionId);
      if (!res.ok || !res.data) {
        setFeedback({ type: 'error', text: res.error ?? 'Could not load session report.' });
        return;
      }
      setSelectedReport(res.data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not load session report.',
      });
    }
  };

  const handleDownloadPdf = async (sessionId: string) => {
    setDownloadingId(sessionId);
    setFeedback(null);
    try {
      const res = await fetchSessionReportData(sessionId);
      if (!res.ok || !res.data) {
        setFeedback({ type: 'error', text: res.error ?? 'Failed to fetch report data for PDF.' });
        return;
      }
      const file = downloadVivaPdfReport(res.data);
      setSelectedReport(res.data);
      setFeedback({
        type: 'ok',
        text:
          locale === 'bn'
            ? `অফিসিয়াল PDF রিপোর্ট ডাউনলোড হয়েছে: ${file}`
            : `Downloaded verified Viva PDF report: ${file}`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to generate PDF report.',
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleSubmitAppeal = async (submissionId: string, sessionId: string) => {
    const reason = (appealReasons[submissionId] ?? '').trim();
    if (reason.length < 10) {
      setFeedback({
        type: 'error',
        text: 'Please provide at least 10 characters explaining your evaluation appeal.',
      });
      return;
    }
    setAppealBusyId(submissionId);
    setFeedback(null);
    try {
      const res = await submitEvaluationAppeal(submissionId, reason);
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Failed to submit appeal.' });
        return;
      }
      setFeedback({
        type: 'ok',
        text: 'Evaluation appeal submitted to your course instructor for audited review.',
      });
      await handleInspectReport(sessionId);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to submit appeal.',
      });
    } finally {
      setAppealBusyId(null);
    }
  };

  // Mode-isolated performance summary (DIF-02)
  const modeSessions = sessions.filter((s) => s.mode === summaryMode && s.totalMaxScore > 0);
  const modeEarned = modeSessions.reduce((sum, s) => sum + s.totalScore, 0);
  const modePossible = modeSessions.reduce((sum, s) => sum + s.totalMaxScore, 0);
  const modePct = modePossible > 0 ? Math.round((modeEarned / modePossible) * 100) : 0;

  return (
    <div className="space-y-8">
      <section className="bg-surface border border-line rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
          <div className="space-y-1">
            <div className="text-xs font-mono text-burgundy">
              DASH-01 · Student Viva History & Verifiable PDF Reports
            </div>
            <h1 className="font-display-serif text-3xl font-semibold text-ink">
              {locale === 'bn' ? 'সেশন ইতিহাস ও PDF রিপোর্ট' : 'Session History & Reports'}
            </h1>
            <p className="text-xs text-muted">
              {locale === 'bn'
                ? 'সম্পন্ন প্র্যাকটিস ও ক্যাম্পেইন সেশনের স্কোর, রুব্রিক প্রমাণ, PDF রিপোর্ট এবং রিভিউ আপিল এখানে পরিচালনা করুন।'
                : 'Review completed Practice and Campaign evaluations, download real PDF reports, and submit rubric-linked review appeals.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadHistory()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium bg-canvas border border-line rounded-lg hover:border-burgundy cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{locale === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>

        {/* Circular Results Overview Card (Strict Exam vs Practice Mode Isolation) */}
        {sessions.length > 0 && (
          <div className="p-5 rounded-2xl bg-parchment-card/55 border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <CircularScoreRing
                percent={modePct}
                label={summaryMode === 'exam' ? 'Exam Average' : 'Practice Average'}
                sublabel={modePossible > 0 ? `${modeEarned.toFixed(1)}/${modePossible.toFixed(1)}` : 'No data'}
                tone={modePct >= 75 ? 'emerald' : modePct >= 50 ? 'burgundy' : 'amber'}
                size={112}
              />
              <div className="space-y-1.5">
                <div className="font-display-serif text-lg font-semibold text-ink">
                  {locale === 'bn' ? 'ফলাফল সারসংক্ষেপ' : 'Results Overview'}
                </div>
                <p className="text-xs text-muted leading-relaxed max-w-sm">
                  {modeSessions.length === 0
                    ? locale === 'bn'
                      ? `${summaryMode.toUpperCase()} মোডে এখনো কোনো মূল্যায়িত সেশন নেই।`
                      : `No evaluated ${summaryMode} sessions recorded yet.`
                    : locale === 'bn'
                      ? `${modeSessions.length}টি ${summaryMode.toUpperCase()} সেশনের গড় ফলাফল (Exam ও Practice আলাদা রাখা হয়েছে)।`
                      : `Aggregated from ${modeSessions.length} evaluated ${summaryMode} session(s) with strict Exam/Practice isolation.`}
                </p>
              </div>
            </div>

            <div
              role="group"
              aria-label="Results overview mode toggle"
              className="inline-flex items-center gap-1 p-1 bg-surface border border-line rounded-xl text-xs self-start sm:self-center shrink-0"
            >
              <button
                type="button"
                onClick={() => setSummaryMode('exam')}
                className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                  summaryMode === 'exam' ? 'bg-burgundy text-surface' : 'text-muted hover:text-ink'
                }`}
              >
                Exam Only
              </button>
              <button
                type="button"
                onClick={() => setSummaryMode('practice')}
                className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                  summaryMode === 'practice' ? 'bg-burgundy text-surface' : 'text-muted hover:text-ink'
                }`}
              >
                Practice Only
              </button>
            </div>
          </div>
        )}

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
            <span>{feedback.text}</span>
          </div>
        )}

        {!loading && sessions.length === 0 ? (
          <div className="p-6 rounded-xl bg-canvas border border-line flex items-start gap-3 text-xs text-muted">
            <History className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <div className="font-semibold text-ink">
                {locale === 'bn' ? 'এখনো কোনো ভাইভা সেশন নেই' : 'No saved Viva sessions yet'}
              </div>
              <p>
                {locale === 'bn'
                  ? 'প্র্যাকটিস স্টুডিও বা শিক্ষকের ক্যাম্পেইন থেকে একটি ভাইভা সম্পন্ন করলে এখানে সম্পূর্ণ বিশ্লেষণ ও PDF পাওয়া যাবে।'
                  : 'Complete a Practice Viva or Teacher Campaign session to view detailed rubric evidence and downloadable PDF reports.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sessions.map((s) => {
              const isSelected = selectedReport?.session.id === s.sessionId;
              return (
                <article
                  key={s.sessionId}
                  className={`p-4 rounded-xl border space-y-3 text-xs ${
                    isSelected ? 'bg-parchment-card/60 border-burgundy' : 'bg-canvas border-line'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-burgundy">{s.courseCode}</span>
                    <span className="font-mono text-muted tabular-nums-data">
                      {s.mode.toUpperCase()} · {s.status}
                    </span>
                  </div>
                  <div className="font-display-serif text-lg font-semibold text-ink">
                    {s.campaignTitle || (locale === 'bn' ? s.courseTitleBn : s.courseTitleEn)}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-muted tabular-nums-data">
                    <span>
                      Score:{' '}
                      <strong className="text-ink font-mono">
                        {s.totalScore.toFixed(1)} / {s.totalMaxScore.toFixed(1)}
                      </strong>{' '}
                      ({s.attemptCount} attempts)
                    </span>
                    <span>{new Date(s.startedAt).toLocaleDateString()}</span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleInspectReport(s.sessionId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] font-medium bg-surface border border-line rounded-lg hover:border-burgundy text-ink cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-burgundy" aria-hidden="true" />
                      <span>{locale === 'bn' ? 'রিপোর্ট দেখুন' : 'Inspect Evidence'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={downloadingId === s.sessionId}
                      onClick={() => void handleDownloadPdf(s.sessionId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {downloadingId === s.sessionId
                          ? 'Generating...'
                          : locale === 'bn'
                            ? 'PDF ডাউনলোড'
                            : 'Download PDF'}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {selectedReport && (
          <div className="border-t border-line pt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display-serif text-xl font-semibold text-ink">
                Attempt Evidence & Appeal Window — {selectedReport.session.courseCode}
              </h2>
              <span className="text-xs font-mono text-muted tabular-nums-data">
                Strikes: {selectedReport.session.integrityStrikes} · Protected Ambiguous:{' '}
                {selectedReport.session.falsePositiveProtectedEvents}
              </span>
            </div>

            <div className="divide-y divide-line border border-line rounded-xl bg-canvas">
              {selectedReport.attempts.map((att, idx) => (
                <div key={att.attemptId} className="p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-ink">
                      Attempt #{idx + 1} · {att.topicTitleEn} ·{' '}
                      <span className="text-burgundy">{att.classification ?? 'Evaluated'}</span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums-data">
                      {(att.score ?? 0).toFixed(2)} / {(att.maxScore ?? 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-ink">{att.studentVisiblePrompt}</div>
                  <div className="text-muted">Answer: {att.answerText}</div>
                  {att.feedbackText && (
                    <div className="p-3 rounded-lg bg-surface border border-line text-ink">
                      {att.feedbackText}
                    </div>
                  )}

                  {att.appealStatus ? (
                    <div className="inline-flex items-center gap-1.5 text-burgundy font-medium">
                      <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        Appeal Status: {att.appealStatus.toUpperCase()}
                        {att.appealReviewerNotes ? ` — ${att.appealReviewerNotes}` : ''}
                      </span>
                    </div>
                  ) : (
                    att.submissionId && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          value={appealReasons[att.submissionId] ?? ''}
                          onChange={(e) =>
                            setAppealReasons((prev) => ({
                              ...prev,
                              [att.submissionId]: e.target.value,
                            }))
                          }
                          placeholder="Request instructor review (explain which concept you covered, min 10 chars)..."
                          className="flex-1 px-3 py-1.5 min-h-[36px] bg-surface border border-line rounded-lg text-xs text-ink"
                        />
                        <button
                          type="button"
                          disabled={appealBusyId === att.submissionId}
                          onClick={() =>
                            void handleSubmitAppeal(att.submissionId, selectedReport.session.id)
                          }
                          className="px-3.5 py-1.5 min-h-[36px] text-xs font-medium bg-surface border border-line rounded-lg hover:border-burgundy text-burgundy cursor-pointer disabled:opacity-50"
                        >
                          {appealBusyId === att.submissionId ? 'Submitting...' : 'Submit Appeal (DIF-07)'}
                        </button>
                      </div>
                    )
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <ConceptMasteryMapPanel
        entries={masteryEntries}
        locale={locale}
        onLaunchTargetedPractice={onLaunchTargetedPractice}
      />

      <div id="student-section-appeals" className="scroll-mt-24">
        <AppealsWorkflowPanel canReview={false} />
      </div>
    </div>
  );
}
