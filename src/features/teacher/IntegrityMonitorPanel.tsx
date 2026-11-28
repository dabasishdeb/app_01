import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  RefreshCw,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import {
  listCampaignIntegrityAlerts,
  unlockTerminatedCampaignSession,
  type IntegrityAlertSessionRow,
} from '../../services/integrityRepository';
import {
  listTeacherCampaigns,
  type TeacherCampaignRecord,
} from '../../services/campaignRepository';

interface IntegrityMonitorPanelProps {
  selectedCourseId: string;
}

export function IntegrityMonitorPanel({ selectedCourseId }: IntegrityMonitorPanelProps) {
  const { locale } = useI18n();
  const [campaigns, setCampaigns] = useState<TeacherCampaignRecord[]>([]);
  const [filterCampaignId, setFilterCampaignId] = useState<string>('');
  const [alerts, setAlerts] = useState<IntegrityAlertSessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [unlockReasons, setUnlockReasons] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [campRes, alertRes] = await Promise.all([
        listTeacherCampaigns(),
        listCampaignIntegrityAlerts(filterCampaignId || undefined),
      ]);

      if (!campRes.ok) {
        setFeedback({ type: 'error', text: campRes.error ?? 'Failed to load campaigns.' });
      } else if (campRes.data) {
        const filteredCamps = selectedCourseId
          ? campRes.data.filter((c) => c.courseId === selectedCourseId)
          : campRes.data;
        setCampaigns(filteredCamps);
        if (filterCampaignId && !filteredCamps.some((c) => c.id === filterCampaignId)) {
          setFilterCampaignId('');
        }
      }

      if (alertRes.ok && alertRes.data) {
        setAlerts(alertRes.data);
      } else if (!alertRes.ok && alertRes.error) {
        setFeedback({ type: 'error', text: alertRes.error });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load integrity alerts.',
      });
    } finally {
      setLoading(false);
    }
  }, [filterCampaignId, selectedCourseId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleUnlockRetake = async (sessionId: string) => {
    const reason =
      (unlockReasons[sessionId] ?? '').trim() ||
      'Instructor reviewed focus telemetry and approved retake continuation';
    setUnlockingId(sessionId);
    setFeedback(null);
    try {
      const res = await unlockTerminatedCampaignSession(sessionId, reason);
      if (!res.ok || !res.data) {
        setFeedback({ type: 'error', text: res.error ?? 'Failed to unlock terminated session.' });
        return;
      }

      setFeedback({
        type: 'ok',
        text:
          locale === 'bn'
            ? `রিটেক অনুমোদিত হয়েছে (Retake #${res.data.retakeCount})। শিক্ষার্থী এখন পুনরায় সেশনে প্রবেশ করতে পারবে।`
            : `Retake approved (unlock #${res.data.retakeCount}). Student can resume from their Viva screen now.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to unlock terminated session.',
      });
    } finally {
      setUnlockingId(null);
    }
  };

  const terminatedCount = alerts.filter((a) => a.sessionStatus === 'TERMINATED').length;
  const protectedCount = alerts.reduce((sum, a) => sum + a.ambiguousSignals, 0);

  return (
    <section className="space-y-6">
      <div className="bg-surface border border-line rounded-xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
          <div className="space-y-1 max-w-2xl">
            <div className="text-xs text-muted tabular-nums-data">
              Integrity-01 Audit · False-Positive Protected Signals · Phase 9 Realtime Ready
            </div>
            <h2 className="font-display-serif text-2xl sm:text-3xl font-semibold text-ink">
              {locale === 'bn'
                ? 'ইন্টিগ্রিটি পর্যবেক্ষণ ও রিটেক অনুমোদন'
                : 'Integrity Audit & Retake Approvals'}
            </h2>
            <p className="text-xs text-muted leading-relaxed">
              {locale === 'bn'
                ? 'ট্যাব/ফোকাস সিগন্যালগুলো false-positive ফিল্টারসহ (স্বল্প <৪ সেকেন্ড ও মাইক প্রম্পট সুরক্ষিত) নিচে প্রদর্শিত হচ্ছে। লক হওয়া সেশন পর্যালোচনা করে রিটেক অনুমোদন দিতে পারবেন।'
                : 'Review timestamped visibility/focus signals (distinguishing brief <4s or mic popups from confirmed departures) and unlock terminated sessions for supervised retakes.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by Campaign"
              value={filterCampaignId}
              onChange={(e) => setFilterCampaignId(e.target.value)}
              className="px-3 py-2 min-h-[40px] bg-canvas border border-line rounded-lg text-xs text-ink"
            >
              <option value="">All Campaigns</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.courseCode} · {c.title}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium bg-surface border border-line rounded-lg hover:border-burgundy text-ink cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{locale === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Summary Metrics Row (Zero Pills, Tabular Numerals) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-b border-line pb-5 text-xs">
          <div className="p-4 rounded-lg bg-canvas border border-line space-y-1">
            <div className="text-muted">Sessions With Integrity Signals</div>
            <div className="font-mono text-2xl font-semibold text-ink tabular-nums-data">
              {alerts.length}
            </div>
          </div>
          <div className="p-4 rounded-lg bg-rose-card/70 border border-line space-y-1">
            <div className="text-burgundy font-medium">Awaiting Retake / Terminated</div>
            <div className="font-mono text-2xl font-semibold text-burgundy tabular-nums-data">
              {terminatedCount}
            </div>
          </div>
          <div className="p-4 rounded-lg bg-sage-card/70 border border-line space-y-1">
            <div className="text-ink font-medium">False-Positive Protected Events</div>
            <div className="font-mono text-2xl font-semibold text-ink tabular-nums-data">
              {protectedCount}
            </div>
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
            <span>{feedback.text}</span>
          </div>
        )}

        {loading && (
          <div className="py-8 text-center text-xs text-muted">
            Loading campaign integrity telemetry...
          </div>
        )}

        {!loading && alerts.length === 0 && (
          <div className="p-6 rounded-xl bg-canvas border border-line text-xs text-muted space-y-1">
            <div className="font-semibold text-ink">
              {locale === 'bn'
                ? 'এখনো কোনো ইন্টিগ্রিটি সতর্কতা বা লক হওয়া সেশন নেই'
                : 'No integrity alerts or terminated sessions recorded yet'}
            </div>
            <p>
              {locale === 'bn'
                ? 'কোনো শিক্ষার্থী ক্যাম্পেইন ভাইভার সময় ট্যাব/উইন্ডো পরিবর্তন করলে বা সেশন লক হলে এখান থেকে রিভিউ ও রিটেক অনুমোদন দেওয়া যাবে।'
                : 'When students trigger browser focus/visibility signals or reach the strike threshold in supervised campaigns, audited evidence and retake controls appear here.'}
            </p>
          </div>
        )}

        {!loading && alerts.length > 0 && (
          <div className="space-y-4">
            {alerts.map((row) => {
              const isTerminated = row.sessionStatus === 'TERMINATED';
              return (
                <article
                  key={row.sessionId}
                  className={`p-5 rounded-xl border space-y-4 ${
                    isTerminated ? 'bg-rose-card/50 border-burgundy/50' : 'bg-canvas border-line'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs text-muted tabular-nums-data">
                        <span className="font-mono text-burgundy">{row.courseCode}</span> ·{' '}
                        {row.campaignTitle} · Retakes:{' '}
                        <strong className="text-ink">{row.retakeCount}</strong>
                      </div>
                      <h3 className="font-display-serif text-lg font-semibold text-ink">
                        {row.studentName}{' '}
                        {row.studentIdNumber && (
                          <span className="font-mono text-xs text-muted">
                            ({row.studentIdNumber})
                          </span>
                        )}
                      </h3>
                      <div className="text-xs text-muted tabular-nums-data">
                        Status:{' '}
                        <strong className={isTerminated ? 'text-burgundy' : 'text-ink'}>
                          {row.sessionStatus}
                        </strong>{' '}
                        · Strikes:{' '}
                        <strong className="font-mono text-burgundy">
                          {row.strikes} / {row.maxStrikes}
                        </strong>{' '}
                        · Confirmed/Probable: {row.confirmedSignals} · Protected Ambiguous:{' '}
                        {row.ambiguousSignals}
                      </div>
                    </div>

                    {isTerminated && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-burgundy">
                        <Lock className="w-4 h-4" aria-hidden="true" />
                        <span>Locked (TERMINATED)</span>
                      </span>
                    )}
                  </div>

                  {row.terminatedReason && (
                    <div className="p-3 rounded-lg bg-surface border border-burgundy/30 text-xs text-burgundy font-medium flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{row.terminatedReason}</span>
                    </div>
                  )}

                  {row.recentEvents.length > 0 && (
                    <div className="divide-y divide-line border border-line rounded-lg bg-surface text-xs">
                      {row.recentEvents.map((ev) => {
                        const durationMs = Number(ev.metadata?.duration_ms ?? 0);
                        const fp = Boolean(ev.metadata?.false_positive_protected);
                        return (
                          <div
                            key={ev.id}
                            className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="space-x-2">
                              <span className="font-mono text-ink">{ev.signalType}</span>
                              <span className="text-muted">·</span>
                              <span
                                className={
                                  ev.confidence === 'confirmed'
                                    ? 'font-semibold text-burgundy'
                                    : ev.confidence === 'probable'
                                      ? 'font-medium text-ink'
                                      : 'text-muted'
                                }
                              >
                                {ev.confidence}
                                {fp ? ' (false-positive protected)' : ''}
                              </span>
                              {durationMs > 0 && (
                                <span className="font-mono text-muted tabular-nums-data">
                                  ({(durationMs / 1000).toFixed(1)}s)
                                </span>
                              )}
                            </div>
                            <span className="text-muted tabular-nums-data">
                              {new Date(ev.createdAt).toLocaleTimeString()}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {isTerminated && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-2">
                      <input
                        type="text"
                        value={unlockReasons[row.sessionId] ?? ''}
                        onChange={(e) =>
                          setUnlockReasons((prev) => ({
                            ...prev,
                            [row.sessionId]: e.target.value,
                          }))
                        }
                        placeholder={
                          locale === 'bn'
                            ? 'রিটেক অনুমোদনের কারণ লিখুন (যেমন: নেটওয়ার্ক/পপআপ যাচাই হয়েছে)...'
                            : 'Retake audit reason (e.g. verified brief OS alert or connectivity recovery)...'
                        }
                        className="flex-1 px-3 py-2 min-h-[42px] bg-surface border border-line rounded-lg text-xs text-ink"
                      />
                      <button
                        type="button"
                        disabled={unlockingId === row.sessionId}
                        onClick={() => void handleUnlockRetake(row.sessionId)}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[42px] text-xs font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Unlock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {unlockingId === row.sessionId
                            ? 'Unlocking...'
                            : locale === 'bn'
                              ? 'রিটেক অনুমোদন ও আনলক করুন'
                              : 'Approve Retake & Unlock'}
                        </span>
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
