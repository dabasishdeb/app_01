import { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  Eye,
  Monitor,
  Play,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Video,
} from 'lucide-react';
import { computeRemainingSeconds, computeServerClockOffsetMs, formatCountdownMmSs } from '../../domain/viva/allocationAndTimer';
import { useI18n } from '../../i18n/I18nContext';
import { listTeacherCampaigns, type TeacherCampaignRecord } from '../../services/campaignRepository';
import {
  deleteConsentedRecording,
  fetchLiveCampaignRoster,
  fetchStudentSessionPov,
  getRecordingSignedUrl,
  listConsentedRecordings,
  subscribeCampaignMonitoringRealtime,
  type ConsentedRecordingRecord,
  type LiveCampaignRosterPayload,
  type StudentSessionPovPayload,
} from '../../services/monitoringRepository';
import { AppealsWorkflowPanel } from '../appeals/AppealsWorkflowPanel';
import { TeacherAnalyticsPanel } from '../dashboard/TeacherAnalyticsPanel';
import { IntegrityMonitorPanel } from '../teacher/IntegrityMonitorPanel';

type MonitorSubTab = 'pov' | 'integrity' | 'recordings' | 'analytics';

interface LiveMonitorPovConsoleProps {
  selectedCourseId: string;
  initialSubTab?: MonitorSubTab;
  subTabRequestNonce?: number;
  onSubTabChange?: (tab: MonitorSubTab) => void;
}

export function LiveMonitorPovConsole({
  selectedCourseId,
  initialSubTab = 'pov',
  subTabRequestNonce = 0,
  onSubTabChange,
}: LiveMonitorPovConsoleProps) {
  const { locale } = useI18n();
  const [subTab, setSubTab] = useState<MonitorSubTab>(initialSubTab);
  const [campaigns, setCampaigns] = useState<TeacherCampaignRecord[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState('');
  const [rosterData, setRosterData] = useState<LiveCampaignRosterPayload | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [povData, setPovData] = useState<StudentSessionPovPayload | null>(null);
  const [povClockOffsetMs, setPovClockOffsetMs] = useState(0);
  const [povRemainingSec, setPovRemainingSec] = useState(0);
  const [recordings, setRecordings] = useState<ConsentedRecordingRecord[]>([]);
  const [playingUrl, setPlayingUrl] = useState<{ id: string; url: string } | null>(null);
  const [busyRecordingId, setBusyRecordingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab, subTabRequestNonce]);

  const selectSubTab = (next: MonitorSubTab) => {
    setSubTab(next);
    onSubTabChange?.(next);
  };

  const loadCampaigns = useCallback(async () => {
    try {
      const res = await listTeacherCampaigns();
      if (!res.ok) {
        setStatusNote(res.error ?? 'Failed to load campaigns.');
        return;
      }
      if (res.data) {
        const list = selectedCourseId
          ? res.data.filter((c) => c.courseId === selectedCourseId)
          : res.data;
        setCampaigns(list);
        if (list.length === 0) {
          setSelectedCampaignId('');
          setSelectedSessionId('');
          setRosterData(null);
          setPovData(null);
          setRecordings([]);
        } else if (!list.some((c) => c.id === selectedCampaignId)) {
          setSelectedCampaignId(list[0].id);
          setSelectedSessionId('');
        }
      }
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Failed to load campaigns.');
    }
  }, [selectedCampaignId, selectedCourseId]);

  useEffect(() => {
    void loadCampaigns();
  }, [loadCampaigns]);

  const refreshLiveMonitoring = useCallback(async () => {
    if (!selectedCampaignId) {
      setRosterData(null);
      setPovData(null);
      setRecordings([]);
      return;
    }
    setLoading(true);
    try {
      const [rosterRes, recRes] = await Promise.all([
        fetchLiveCampaignRoster(selectedCampaignId),
        listConsentedRecordings({ campaignId: selectedCampaignId }),
      ]);

      if (!rosterRes.ok) {
        setStatusNote(rosterRes.error ?? 'Failed to load live campaign roster.');
      } else if (rosterRes.data) {
        setRosterData(rosterRes.data);
        const firstSession = rosterRes.data.roster.find((r) => r.sessionId)?.sessionId ?? '';
        if (!selectedSessionId && firstSession) {
          setSelectedSessionId(firstSession);
        }
      }
      if (!recRes.ok) {
        setStatusNote(recRes.error ?? 'Failed to load consented recordings.');
      } else if (recRes.data) {
        setRecordings(recRes.data);
      }
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Failed to refresh live monitoring.');
    } finally {
      setLoading(false);
    }
  }, [selectedCampaignId, selectedSessionId]);

  const refreshPov = useCallback(async () => {
    if (!selectedSessionId) {
      setPovData(null);
      return;
    }
    try {
      const res = await fetchStudentSessionPov(selectedSessionId);
      if (!res.ok) {
        setStatusNote(res.error ?? 'Failed to load Student POV.');
        return;
      }
      if (res.data) {
        setPovData(res.data);
        const offset = computeServerClockOffsetMs(res.data.serverNowIso);
        setPovClockOffsetMs(offset);
        if (res.data.activeAttempt) {
          setPovRemainingSec(computeRemainingSeconds(res.data.activeAttempt.deadlineAt, offset));
        } else {
          setPovRemainingSec(0);
        }
      }
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Failed to load Student POV.');
    }
  }, [selectedSessionId]);

  useEffect(() => {
    void refreshLiveMonitoring();
  }, [refreshLiveMonitoring]);

  useEffect(() => {
    void refreshPov();
  }, [refreshPov]);

  // Real Supabase Realtime subscription for campaign monitor + active Student POV
  useEffect(() => {
    if (!selectedCampaignId) return;
    return subscribeCampaignMonitoringRealtime(selectedCampaignId, () => {
      void refreshLiveMonitoring();
      if (selectedSessionId) void refreshPov();
    });
  }, [selectedCampaignId, selectedSessionId, refreshLiveMonitoring, refreshPov]);

  // Synchronized countdown display inside Student POV mirror
  useEffect(() => {
    const active = povData?.activeAttempt;
    if (!active || povData?.session.status === 'COMPLETED' || povData?.session.status === 'TERMINATED') {
      return;
    }
    const tick = () => {
      setPovRemainingSec(computeRemainingSeconds(active.deadlineAt, povClockOffsetMs));
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [povData, povClockOffsetMs]);

  const handlePlayRecording = async (recordingId: string) => {
    setBusyRecordingId(recordingId);
    setStatusNote(null);
    try {
      const res = await getRecordingSignedUrl(recordingId);
      if (!res.ok || !res.data) {
        setStatusNote(res.error ?? 'Could not issue short-lived signed URL.');
        return;
      }
      setPlayingUrl({ id: recordingId, url: res.data.signedUrl });
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Could not issue signed URL.');
    } finally {
      setBusyRecordingId(null);
    }
  };

  const handleDeleteRecording = async (recordingId: string) => {
    setBusyRecordingId(recordingId);
    setStatusNote(null);
    try {
      const res = await deleteConsentedRecording(recordingId);
      if (!res.ok) {
        setStatusNote(res.error ?? 'Failed to delete recording.');
        return;
      }
      if (playingUrl?.id === recordingId) setPlayingUrl(null);
      setStatusNote('Consented recording removed from private storage and audit-logged.');
      await refreshLiveMonitoring();
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Failed to delete recording.');
    } finally {
      setBusyRecordingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-tab bar inside Monitor Console */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-surface border border-line rounded-xl p-4">
        <div
          role="tablist"
          aria-label="Teacher supervision views"
          className="flex flex-wrap items-center gap-2"
        >
          {(
            [
              { id: 'pov', label: locale === 'bn' ? 'লাইভ রোস্টার ও Student POV' : 'Live Roster & Student POV' },
              { id: 'integrity', label: locale === 'bn' ? 'ইন্টিগ্রিটি ও রিটেক' : 'Integrity & Retakes' },
              { id: 'recordings', label: `${locale === 'bn' ? 'সম্মত রেকর্ডিং' : 'Recordings'} (${recordings.length})` },
              { id: 'analytics', label: locale === 'bn' ? 'বিশ্লেষণ ও আপিল (DIF-07)' : 'Analytics & Appeals' },
            ] as { id: MonitorSubTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subTab === tab.id}
              onClick={() => selectSubTab(tab.id)}
              className={`px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-lg border cursor-pointer ${
                subTab === tab.id
                  ? 'bg-burgundy text-surface border-burgundy'
                  : 'bg-canvas border-line text-ink hover:border-burgundy'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {(subTab === 'pov' || subTab === 'recordings') && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Campaign to monitor"
              value={selectedCampaignId}
              onChange={(e) => {
                setSelectedCampaignId(e.target.value);
                setSelectedSessionId('');
              }}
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
              onClick={() => {
                void refreshLiveMonitoring();
                if (selectedSessionId) void refreshPov();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium bg-canvas border border-line rounded-lg hover:border-burgundy cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Sync</span>
            </button>
          </div>
        )}
      </div>

      {statusNote && (
        <div role="status" className="p-3.5 rounded-xl bg-parchment-card border border-line text-xs text-ink">
          {statusNote}
        </div>
      )}

      {/* Sub-tab 1: MONITOR-01 Live Roster & Structured Student POV */}
      {subTab === 'pov' && (
        <div className="space-y-4">
          {rosterData && (
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3.5 rounded-xl bg-surface border border-line">
                <div className="font-display-serif text-2xl font-semibold text-ink tabular-nums-data">
                  {rosterData.roster.length}
                </div>
                <div className="text-[11px] text-muted mt-0.5">
                  {locale === 'bn' ? 'মোট শিক্ষার্থী' : 'Total Enrolled'}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-sage-card border border-line">
                <div className="font-display-serif text-2xl font-semibold text-emerald-800 tabular-nums-data">
                  {
                    rosterData.roster.filter(
                      (r) =>
                        r.sessionStatus === 'ACTIVE' ||
                        r.sessionStatus === 'WAITING' ||
                        r.sessionStatus === 'INTERRUPTED',
                    ).length
                  }
                </div>
                <div className="text-[11px] text-muted mt-0.5">
                  {locale === 'bn' ? 'চলমান / সক্রিয়' : 'Active / Live'}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-parchment-card border border-line">
                <div className="font-display-serif text-2xl font-semibold text-burgundy tabular-nums-data">
                  {
                    rosterData.roster.filter(
                      (r) => r.sessionStatus === 'COMPLETED' || r.sessionStatus === 'TERMINATED',
                    ).length
                  }
                </div>
                <div className="text-[11px] text-muted mt-0.5">
                  {locale === 'bn' ? 'সম্পন্ন / লক' : 'Completed / Locked'}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Campaign Participant Roster */}
          <div className="lg:col-span-5 bg-surface border border-line rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div>
                <div className="text-xs font-mono text-burgundy">MONITOR-01 · Realtime Roster</div>
                <h3 className="font-display-serif text-lg font-semibold text-ink">
                  Enrolled Participants ({rosterData?.roster.length ?? 0})
                </h3>
              </div>
              <Monitor className="w-4 h-4 text-burgundy" aria-hidden="true" />
            </div>

            {!rosterData || rosterData.roster.length === 0 ? (
              <p className="text-xs text-muted">
                No enrolled students in this campaign yet. Once students join via invite link/code,
                their live status updates here via Supabase Realtime.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[520px] overflow-y-auto">
                {rosterData.roster.map((entry) => {
                  const selected = Boolean(entry.sessionId && entry.sessionId === selectedSessionId);
                  return (
                    <button
                      key={entry.enrollmentId}
                      type="button"
                      disabled={!entry.sessionId}
                      onClick={() => entry.sessionId && setSelectedSessionId(entry.sessionId)}
                      className={`w-full text-left p-3.5 rounded-xl border text-xs transition-colors cursor-pointer disabled:opacity-60 ${
                        selected
                          ? 'bg-parchment-card border-burgundy'
                          : 'bg-canvas border-line hover:border-burgundy/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">
                          {entry.studentName}
                          {entry.studentIdNumber ? ` (${entry.studentIdNumber})` : ''}
                        </span>
                        <span className="font-mono text-burgundy">
                          {entry.sessionStatus ?? entry.enrollmentStatus.toUpperCase()}
                        </span>
                      </div>
                      <div className="text-muted mt-1 tabular-nums-data">
                        Completed: {entry.completedAttempts} · Strikes: {entry.integrityStrikes}/
                        {entry.integrityMaxStrikes} · Recordings: {entry.recordingCount}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Synchronized Structured Student POV Mirror */}
          <div className="lg:col-span-7 bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
              <div>
                <div className="text-xs font-mono text-burgundy">
                  Structured Student POV · povKind: structured_session_state
                </div>
                <h3 className="font-display-serif text-xl font-semibold text-ink flex items-center gap-2">
                  <Eye className="w-4 h-4 text-burgundy" aria-hidden="true" />
                  <span>
                    {povData
                      ? `${povData.session.studentName} — Live Session Mirror`
                      : 'Select an Active Participant'}
                  </span>
                </h3>
              </div>
              {povData?.activeAttempt && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-parchment-card border border-line font-mono text-sm font-semibold text-burgundy tabular-nums-data">
                  <Clock className="w-4 h-4" aria-hidden="true" />
                  <span>{formatCountdownMmSs(povRemainingSec)}</span>
                </div>
              )}
            </div>

            {!povData ? (
              <p className="text-xs text-muted">
                Choose a student who has started their Viva from the left roster to inspect their
                synchronized prompt, server timer deadline, TTS state, and PEAS telemetry.
              </p>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="p-3 rounded-lg bg-sage-card/60 border border-line text-muted">
                  <strong>Transparency Notice ({povData.povKind}):</strong> {povData.povDisclaimer}
                </div>

                {povData.session.status === 'TERMINATED' && (
                  <div className="p-3.5 rounded-lg bg-rose-card border border-burgundy/50 text-burgundy font-medium flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{povData.session.terminatedReason ?? 'Session terminated due to integrity strikes.'}</span>
                  </div>
                )}

                {povData.activeAttempt ? (
                  <div className="p-4 rounded-xl bg-parchment-card border border-line space-y-2">
                    <div className="flex flex-wrap justify-between gap-2 text-muted tabular-nums-data">
                      <span>
                        Attempt #{povData.activeAttempt.attemptIndex + 1} ·{' '}
                        {povData.activeAttempt.isFollowup ? 'Follow-Up Probe' : 'Main Question'} ·{' '}
                        {povData.activeAttempt.targetDifficulty.toUpperCase()}
                      </span>
                      <span className="font-mono">
                        TTS:{' '}
                        {povData.activeAttempt.ttsCompletedAt ? 'Read Complete' : 'Reading / Pending'}
                      </span>
                    </div>
                    <blockquote
                      translate={povData.activeAttempt.neverAutoTranslate ? 'no' : 'yes'}
                      className="font-display-serif text-lg font-semibold text-ink"
                    >
                      {povData.activeAttempt.studentVisiblePrompt}
                    </blockquote>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-canvas border border-line text-muted">
                    No active open question attempt ({povData.session.status}).
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-2">
                    <div className="font-semibold text-ink">Recent PEAS Agent Cycles</div>
                    {povData.recentPeas.length === 0 ? (
                      <p className="text-muted">No PEAS cycles logged yet.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {povData.recentPeas.map((p) => (
                          <li key={p.id} className="font-mono text-[11px] text-muted">
                            <span className="text-burgundy">{p.perceivedIntent}</span> →{' '}
                            {p.selectedAction} ({p.decisionLatencyMs}ms)
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-2">
                    <div className="font-semibold text-ink">Recent Integrity Signals</div>
                    {povData.recentIntegrityEvents.length === 0 ? (
                      <p className="text-muted">Zero integrity signals triggered.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {povData.recentIntegrityEvents.map((ev) => (
                          <li key={ev.id} className="text-[11px] text-muted">
                            <span className="font-mono text-ink">{ev.signalType}</span> ·{' '}
                            <strong className="text-burgundy">{ev.confidence}</strong>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
        </div>
      )}

      {/* Sub-tab 2: Phase 8 Integrity & Retakes */}
      {subTab === 'integrity' && <IntegrityMonitorPanel selectedCourseId={selectedCourseId} />}

      {/* Sub-tab 3: RECORD-01 Private Consented Recordings */}
      {subTab === 'recordings' && (
        <section className="bg-surface border border-line rounded-xl p-6 space-y-4">
          <div className="space-y-1 border-b border-line pb-4">
            <div className="text-xs font-mono text-burgundy">
              RECORD-01 · Consented Private Screen Recordings
            </div>
            <h3 className="font-display-serif text-xl font-semibold text-ink flex items-center gap-2">
              <Video className="w-5 h-5 text-burgundy" aria-hidden="true" />
              <span>Authorized Recording Playback & Retention</span>
            </h3>
          </div>

          {playingUrl && (
            <div className="p-4 rounded-xl bg-canvas border border-burgundy/40 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-burgundy">
                  90-Second Short-Lived Signed Stream Active
                </span>
                <button
                  type="button"
                  onClick={() => setPlayingUrl(null)}
                  className="underline text-muted cursor-pointer"
                >
                  Close Player
                </button>
              </div>
              <video
                src={playingUrl.url}
                controls
                playsInline
                className="w-full max-h-[400px] rounded-lg border border-line bg-ink"
              />
            </div>
          )}

          {recordings.length === 0 ? (
            <p className="text-xs text-muted">
              No consented screen recordings uploaded for this campaign yet.
            </p>
          ) : (
            <div className="divide-y divide-line border border-line rounded-xl bg-canvas text-xs">
              {recordings.map((rec) => (
                <div key={rec.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="font-semibold text-ink">
                      {rec.studentName} · <span className="font-mono text-burgundy">{rec.courseCode}</span>
                    </div>
                    <div className="text-muted tabular-nums-data">
                      Consent: {new Date(rec.consentGrantedAt).toLocaleString()} · Size:{' '}
                      {(rec.byteSize / (1024 * 1024)).toFixed(2)} MB · Retention Until:{' '}
                      {new Date(rec.retentionUntil).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyRecordingId === rec.id}
                      onClick={() => void handlePlayRecording(rec.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] font-medium bg-surface border border-line rounded-lg hover:border-burgundy cursor-pointer disabled:opacity-50"
                    >
                      <Play className="w-3.5 h-3.5 text-burgundy" aria-hidden="true" />
                      <span>Replay (Signed URL)</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyRecordingId === rec.id}
                      onClick={() => void handleDeleteRecording(rec.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] font-medium bg-rose-card border border-burgundy/40 text-burgundy rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{busyRecordingId === rec.id ? 'Working...' : 'Delete'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Sub-tab 4: Analytics & DIF-07 Appeals */}
      {subTab === 'analytics' && (
        <div className="space-y-6">
          <TeacherAnalyticsPanel selectedCourseId={selectedCourseId} />
          <AppealsWorkflowPanel courseId={selectedCourseId || undefined} canReview />
        </div>
      )}
    </div>
  );
}
