import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, RefreshCw, Scale } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import {
  listEvaluationAppeals,
  resolveEvaluationAppeal,
  validateAppealScoreBounds,
  type AppealDecision,
  type EvaluationAppealRecord,
} from '../../services/appealsRepository';

interface AppealsWorkflowPanelProps {
  courseId?: string;
  canReview: boolean;
}

export function AppealsWorkflowPanel({ courseId, canReview }: AppealsWorkflowPanelProps) {
  const { locale } = useI18n();
  const [appeals, setAppeals] = useState<EvaluationAppealRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [scoreById, setScoreById] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  const loadAppeals = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listEvaluationAppeals(courseId);
      if (res.ok && res.data) {
        setAppeals(res.data);
      } else if (res.error) {
        setFeedback({ type: 'error', text: res.error });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load appeals.',
      });
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    void loadAppeals();
  }, [loadAppeals]);

  const handleResolve = async (appeal: EvaluationAppealRecord, decision: AppealDecision) => {
    const notes = (notesById[appeal.id] ?? '').trim();
    if (notes.length < 5) {
      setFeedback({
        type: 'error',
        text: 'Enter a clear reviewer explanation (at least 5 characters) before finalizing.',
      });
      return;
    }

    let adjustedScore: number | null = null;
    if (decision === 'adjusted') {
      const rawScore = scoreById[appeal.id];
      const parsed =
        rawScore === undefined || rawScore.trim() === ''
          ? appeal.originalScore
          : Number(rawScore);
      if (!validateAppealScoreBounds(parsed, appeal.maxScore)) {
        setFeedback({
          type: 'error',
          text: `Adjusted score must be between 0 and ${appeal.maxScore}.`,
        });
        return;
      }
      adjustedScore = parsed;
    }

    setBusyId(appeal.id);
    setFeedback(null);
    try {
      const res = await resolveEvaluationAppeal({
        appealId: appeal.id,
        decision,
        adjustedScore,
        reviewerNotes: notes,
      });

      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Failed to resolve appeal.' });
        return;
      }

      setFeedback({
        type: 'ok',
        text: `Appeal ${decision} and recorded in immutable audit logs.`,
      });
      await loadAppeals();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to resolve appeal.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="bg-surface border border-line rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div className="space-y-1">
          <div className="text-xs font-mono text-burgundy">
            DIF-07 · Explainable Evaluation & Human Review Appeals
          </div>
          <h3 className="font-display-serif text-xl font-semibold text-ink flex items-center gap-2">
            <Scale className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
            <span>
              {canReview
                ? locale === 'bn'
                  ? 'শিক্ষার্থীর নম্বর আপিল পর্যালোচনা ও অডিটেড সংশোধন'
                  : 'Evaluation Appeals & Audited Grade Overrides'
                : locale === 'bn'
                  ? 'আমার মূল্যায়ন আপিলসমূহ'
                  : 'My Evaluation Appeals'}
            </span>
          </h3>
        </div>

        <button
          type="button"
          onClick={() => void loadAppeals()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium bg-canvas border border-line rounded-lg hover:border-burgundy cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{locale === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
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

      {!loading && appeals.length === 0 ? (
        <div className="p-5 rounded-xl bg-canvas border border-line text-xs text-muted">
          {locale === 'bn'
            ? 'কোনো মূল্যায়ন আপিল পাওয়া যায়নি।'
            : 'No evaluation appeals found yet.'}
        </div>
      ) : (
        <div className="space-y-4">
          {appeals.map((ap) => (
            <article
              key={ap.id}
              className={`p-4 rounded-xl border space-y-3 text-xs ${
                ap.status === 'pending' ? 'bg-parchment-card/50 border-burgundy/40' : 'bg-canvas border-line'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-ink">
                  <span className="font-mono text-burgundy">{ap.courseCode}</span> · {ap.studentName}{' '}
                  {ap.campaignTitle ? `· ${ap.campaignTitle}` : ''}
                </div>
                <div className="font-mono tabular-nums-data">
                  Status: <strong className="uppercase text-burgundy">{ap.status}</strong> · Score:{' '}
                  <strong>
                    {ap.adjustedScore !== null ? ap.adjustedScore : ap.originalScore} / {ap.maxScore}
                  </strong>
                </div>
              </div>

              <div className="text-muted">
                <strong>Prompt:</strong> {ap.promptExcerpt}
              </div>
              <div className="text-muted">
                <strong>Student Answer:</strong> {ap.answerExcerpt}
              </div>
              <div className="p-3 rounded-lg bg-surface border border-line text-ink">
                <strong>Appeal Reason:</strong> {ap.reasonText}
              </div>

              {ap.reviewerNotes && (
                <div className="p-3 rounded-lg bg-sage-card border border-line text-ink">
                  <strong>Reviewer Resolution Note:</strong> {ap.reviewerNotes}
                </div>
              )}

              {canReview && ap.status === 'pending' && (
                <div className="pt-2 border-t border-line space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={notesById[ap.id] ?? ''}
                      onChange={(e) =>
                        setNotesById((prev) => ({ ...prev, [ap.id]: e.target.value }))
                      }
                      placeholder="Mandatory reviewer justification (min 5 chars)..."
                      className="sm:col-span-2 px-3 py-2 min-h-[38px] bg-surface border border-line rounded-lg text-xs text-ink"
                    />
                    <input
                      type="number"
                      step={0.5}
                      min={0}
                      max={ap.maxScore}
                      value={scoreById[ap.id] ?? String(ap.originalScore)}
                      onChange={(e) =>
                        setScoreById((prev) => ({ ...prev, [ap.id]: e.target.value }))
                      }
                      aria-label="Adjusted score"
                      className="px-3 py-2 min-h-[38px] bg-surface border border-line rounded-lg text-xs font-mono tabular-nums-data"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === ap.id}
                      onClick={() => void handleResolve(ap, 'adjusted')}
                      className="px-3.5 py-2 min-h-[36px] text-xs font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep cursor-pointer disabled:opacity-50"
                    >
                      Approve Score Override
                    </button>
                    <button
                      type="button"
                      disabled={busyId === ap.id}
                      onClick={() => void handleResolve(ap, 'upheld')}
                      className="px-3.5 py-2 min-h-[36px] text-xs font-medium bg-surface border border-line rounded-lg hover:border-burgundy cursor-pointer disabled:opacity-50"
                    >
                      Uphold Original AI Score
                    </button>
                    <button
                      type="button"
                      disabled={busyId === ap.id}
                      onClick={() => void handleResolve(ap, 'dismissed')}
                      className="px-3.5 py-2 min-h-[36px] text-xs font-medium bg-surface border border-line rounded-lg text-muted hover:text-ink cursor-pointer disabled:opacity-50"
                    >
                      Dismiss Appeal
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
