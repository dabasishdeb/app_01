import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, BarChart3, RefreshCw } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import {
  listTeacherCampaigns,
  type TeacherCampaignRecord,
} from '../../services/campaignRepository';
import {
  fetchTeacherCampaignAnalytics,
  type TeacherCampaignAnalytics,
} from '../../services/reportsRepository';

interface TeacherAnalyticsPanelProps {
  selectedCourseId: string;
}

export function TeacherAnalyticsPanel({ selectedCourseId }: TeacherAnalyticsPanelProps) {
  const { locale } = useI18n();
  const [campaigns, setCampaigns] = useState<TeacherCampaignRecord[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState('');
  const [analytics, setAnalytics] = useState<TeacherCampaignAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCampaignList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listTeacherCampaigns();
      if (!res.ok) {
        setError(res.error ?? 'Failed to load campaigns.');
        return;
      }
      if (res.data) {
        const filtered = selectedCourseId
          ? res.data.filter((c) => c.courseId === selectedCourseId)
          : res.data;
        setCampaigns(filtered);
        if (filtered.length === 0) {
          setSelectedCampaignId('');
          setAnalytics(null);
        } else if (!filtered.some((c) => c.id === selectedCampaignId)) {
          setSelectedCampaignId(filtered[0].id);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load campaigns.');
    } finally {
      setLoading(false);
    }
  }, [selectedCampaignId, selectedCourseId]);

  useEffect(() => {
    void loadCampaignList();
  }, [loadCampaignList]);

  const loadAnalytics = useCallback(async () => {
    if (!selectedCampaignId) {
      setAnalytics(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchTeacherCampaignAnalytics(selectedCampaignId);
      if (!res.ok) {
        setError(res.error ?? 'Failed to load campaign analytics.');
        return;
      }
      if (res.data) {
        setAnalytics(res.data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load campaign analytics.');
    } finally {
      setLoading(false);
    }
  }, [selectedCampaignId]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  return (
    <section className="bg-surface border border-line rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div className="space-y-1">
          <div className="text-xs font-mono text-burgundy">
            DASH-01 · Campaign Performance & Cohort Concept Diagnostics
          </div>
          <h3 className="font-display-serif text-xl font-semibold text-ink flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
            <span>
              {locale === 'bn' ? 'ক্যাম্পেইন ফলাফল ও বিশ্লেষণ' : 'Teacher Campaign Analytics'}
            </span>
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Campaign for analytics"
            value={selectedCampaignId}
            onChange={(e) => setSelectedCampaignId(e.target.value)}
            className="px-3 py-2 min-h-[38px] bg-canvas border border-line rounded-lg text-xs text-ink"
          >
            {campaigns.length === 0 && <option value="">No campaigns</option>}
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.courseCode} · {c.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void loadAnalytics()}
            disabled={loading || !selectedCampaignId}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium bg-canvas border border-line rounded-lg hover:border-burgundy cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-rose-card border border-burgundy/40 text-xs font-medium text-burgundy flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!analytics ? (
        <div className="p-5 rounded-xl bg-canvas border border-line text-xs text-muted">
          Select a published campaign with enrolled students to view real cohort metrics.
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div className="p-3.5 rounded-lg bg-canvas border border-line">
              <div className="text-muted">Enrolled</div>
              <div className="font-mono text-xl font-semibold text-ink tabular-nums-data">
                {analytics.totalEnrolled}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-sage-card/60 border border-line">
              <div className="text-ink">Completed</div>
              <div className="font-mono text-xl font-semibold text-ink tabular-nums-data">
                {analytics.completedSessions}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-parchment-card/70 border border-line">
              <div className="text-ink">In Progress</div>
              <div className="font-mono text-xl font-semibold text-ink tabular-nums-data">
                {analytics.activeSessions}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-rose-card/70 border border-line">
              <div className="text-burgundy">Terminated</div>
              <div className="font-mono text-xl font-semibold text-burgundy tabular-nums-data">
                {analytics.terminatedSessions}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-canvas border border-line">
              <div className="text-muted">Avg Score</div>
              <div className="font-mono text-xl font-semibold text-burgundy tabular-nums-data">
                {analytics.averageScorePercent.toFixed(1)}%
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-canvas border border-line">
              <div className="text-muted">Pending Appeals</div>
              <div className="font-mono text-xl font-semibold text-ink tabular-nums-data">
                {analytics.pendingAppeals}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-canvas border border-line space-y-2 text-xs">
            <div className="font-semibold text-ink">
              Top Cohort Concept Gaps (AI Uncertainty Flagged: {analytics.uncertaintyFlaggedAttempts})
            </div>
            {analytics.topMissingConcepts.length === 0 ? (
              <p className="text-muted">No recurring missing concepts flagged yet in this cohort.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {analytics.topMissingConcepts.map((g) => (
                  <div
                    key={g.concept}
                    className="p-2.5 rounded-lg bg-surface border border-line flex items-center justify-between gap-2"
                  >
                    <span className="font-medium text-ink truncate">{g.concept}</span>
                    <span className="font-mono text-burgundy font-semibold tabular-nums-data">
                      {g.missCount}x
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
