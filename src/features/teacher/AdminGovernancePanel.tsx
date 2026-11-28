import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  RefreshCw,
  ScrollText,
  Shield,
  Users,
} from 'lucide-react';
import { apiFetch, readJsonSafe } from '../../lib/apiClient';
import { getSupabaseClient } from '../../lib/supabase';
import {
  createTeacherInvite,
  fetchAdminOverview,
  updateTeacherStatus,
  type AdminOverviewData,
} from '../../services/vaultRepository';
import { copyTextSafe } from '../../utils/clipboard';

interface AdminGovernancePanelProps {
  isPlatformAdmin: boolean;
}

interface ExportSnapshotCounts {
  courses: number;
  questions: number;
  campaigns: number;
  vivaSessions: number;
  appeals: number;
}

export function AdminGovernancePanel({ isPlatformAdmin }: AdminGovernancePanelProps) {
  const [department, setDepartment] = useState('CSE');
  const [invitedEmail, setInvitedEmail] = useState('');
  const [validHours, setValidHours] = useState(48);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [exportCounts, setExportCounts] = useState<ExportSnapshotCounts | null>(null);
  const [activeSection, setActiveSection] = useState<'all' | 'invites' | 'teachers' | 'audit'>('all');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  const loadOverview = async (showError = false) => {
    if (!isPlatformAdmin) return;
    setRefreshing(true);
    try {
      const res = await fetchAdminOverview();
      if (res.ok && res.data) {
        setOverview(res.data);
      } else if (!res.ok && showError) {
        setFeedback({ type: 'error', text: res.error ?? 'Failed to refresh admin overview.' });
      }
    } catch (err) {
      if (showError) {
        setFeedback({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to refresh admin overview.',
        });
      }
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, [isPlatformAdmin]);

  if (!isPlatformAdmin) {
    return (
      <section className="max-w-3xl bg-surface border border-line rounded-2xl p-8 space-y-3">
        <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-parchment-card text-burgundy border border-line">
          <Shield className="w-5 h-5" aria-hidden="true" />
        </div>
        <h2 className="font-display-serif text-2xl font-semibold text-ink">
          Platform Admin Governance
        </h2>
        <p className="text-sm text-muted leading-relaxed">
          Your account is verified as an approved Teacher. Platform Admin invite generation and
          system audit logs are restricted strictly to <code>platform_admin</code> role tokens.
        </p>
      </section>
    );
  }

  const handleGenerateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await createTeacherInvite({
        department,
        invitedEmail: invitedEmail.trim() || undefined,
        validHours: Math.max(1, Math.min(168, validHours || 48)),
      });
      if (!res.ok || !res.data) {
        setFeedback({ type: 'error', text: res.error ?? 'Failed to generate invite.' });
        return;
      }
      setGeneratedCode(res.data.inviteCode);
      setCopied(false);
      setInvitedEmail('');
      await loadOverview();
      setFeedback({ type: 'ok', text: 'One-time Teacher invite generated and hashed in Postgres.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to generate invite.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTeacherStatus = async (userId: string, status: 'approved' | 'suspended') => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await updateTeacherStatus(userId, status);
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Could not update teacher status.' });
        return;
      }
      await loadOverview();
      setFeedback({ type: 'ok', text: `Teacher status updated to ${status}.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update teacher status.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExportBackup = async () => {
    const client = getSupabaseClient();
    if (!client) {
      setFeedback({ type: 'error', text: 'Supabase client is unavailable.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const { data: sess } = await client.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) {
        setBusy(false);
        setFeedback({ type: 'error', text: 'Sign in session missing.' });
        return;
      }
      const response = await apiFetch('/api/admin/backup-export', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const json = await readJsonSafe<{
        counts?: ExportSnapshotCounts;
      }>(response);
      if (!response.ok || !json.ok) {
        setBusy(false);
        setFeedback({
          type: 'error',
          text: String(json.error ?? 'Backup export failed.'),
        });
        return;
      }
      if (json.counts) {
        setExportCounts(json.counts);
      }
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `viva_examiner_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setBusy(false);
      await loadOverview();
      setFeedback({
        type: 'ok',
        text: 'System backup metadata JSON exported and logged in admin_audit_logs.',
      });
    } catch (err) {
      setBusy(false);
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Backup export network error.',
      });
    }
  };

  const approvedTeacherCount =
    overview?.teachers.filter((t) => t.approval_status === 'approved').length ?? 0;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Burgundy Governance Sidebar (Matching Mockup #13) */}
      <aside className="lg:col-span-3 bg-burgundy text-surface rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-surface/15 pb-3">
          <Shield className="w-5 h-5 shrink-0" aria-hidden="true" />
          <div className="font-display-serif text-lg font-semibold">Admin Control</div>
        </div>

        <nav aria-label="Admin sections" className="space-y-1 text-xs font-medium">
          {[
            { id: 'all', label: 'Overview & All', icon: Shield },
            { id: 'invites', label: 'Teacher Invites', icon: KeyRound },
            { id: 'teachers', label: 'Teacher Roster', icon: Users },
            { id: 'audit', label: 'Security Audit Logs', icon: ScrollText },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id as typeof activeSection)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl transition-colors cursor-pointer ${
                  active ? 'bg-surface text-burgundy font-semibold' : 'text-surface/85 hover:bg-surface/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-2 border-t border-surface/15 space-y-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleExportBackup()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium bg-surface text-burgundy rounded-xl hover:bg-parchment-card cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export Backup JSON</span>
          </button>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadOverview(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium border border-surface/25 text-surface rounded-xl hover:bg-surface/10 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{refreshing ? 'Refreshing...' : 'Refresh Live Data'}</span>
          </button>
        </div>
      </aside>

      {/* Main Governance Panel */}
      <div className="lg:col-span-9 space-y-6">
        {/* Live System KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-surface border border-line">
            <div className="text-xs text-muted">Approved Teachers</div>
            <div className="font-display-serif text-2xl font-semibold text-ink tabular-nums-data mt-1">
              {approvedTeacherCount}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-surface border border-line">
            <div className="text-xs text-muted">Total Faculty</div>
            <div className="font-display-serif text-2xl font-semibold text-ink tabular-nums-data mt-1">
              {overview?.teachers.length ?? 0}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-surface border border-line">
            <div className="text-xs text-muted">Recent Invites</div>
            <div className="font-display-serif text-2xl font-semibold text-burgundy tabular-nums-data mt-1">
              {overview?.invitations.length ?? 0}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-surface border border-line">
            <div className="text-xs text-muted">Audit Entries</div>
            <div className="font-display-serif text-2xl font-semibold text-ink tabular-nums-data mt-1">
              {overview?.auditLogs.length ?? 0}
            </div>
          </div>
        </div>

        {exportCounts && (
          <div className="p-4 rounded-xl bg-parchment-card border border-line text-xs flex flex-wrap items-center justify-between gap-3 tabular-nums-data">
            <span className="font-semibold text-burgundy">Latest Verified Backup Snapshot:</span>
            <span>Courses: {exportCounts.courses}</span>
            <span>Questions: {exportCounts.questions}</span>
            <span>Campaigns: {exportCounts.campaigns}</span>
            <span>Sessions: {exportCounts.vivaSessions}</span>
            <span>Appeals: {exportCounts.appeals}</span>
          </div>
        )}

        {(activeSection === 'all' || activeSection === 'invites') && (
          <div className="bg-surface border border-line rounded-2xl p-6 space-y-4">
            <div className="border-b border-line pb-4">
              <h2 className="font-display-serif text-xl font-semibold text-ink flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
                <span>Issue Teacher Invitation Code</span>
              </h2>
              <p className="text-xs text-muted mt-1">
                Invites are stored as SHA-256 hashes, expire automatically, and can be redeemed once
                by an authenticated user.
              </p>
            </div>

            <form
              onSubmit={handleGenerateInvite}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            >
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Department</label>
                <input
                  type="text"
                  required
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink mb-1">
                  Target Email (optional)
                </label>
                <input
                  type="email"
                  value={invitedEmail}
                  onChange={(e) => setInvitedEmail(e.target.value)}
                  placeholder="faculty@university.edu"
                  className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Valid Hours</label>
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={validHours}
                  onChange={(e) => {
                    const v = Number.parseInt(e.target.value, 10);
                    setValidHours(Number.isFinite(v) ? Math.max(1, Math.min(168, v)) : 1);
                  }}
                  className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm tabular-nums-data"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 min-h-[42px] text-xs font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep cursor-pointer disabled:opacity-50"
              >
                Generate Code
              </button>
            </form>

            {generatedCode && (
              <div className="p-4 bg-sage-card border border-burgundy/40 rounded-lg flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  One-Time Teacher Code:{' '}
                  <strong className="font-mono text-sm text-burgundy">{generatedCode}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void copyTextSafe(generatedCode).then((ok) => {
                      if (ok) {
                        setCopied(true);
                      } else {
                        setFeedback({
                          type: 'error',
                          text: 'Clipboard blocked here — please select and copy the code manually.',
                        });
                      }
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface border border-line rounded-lg cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{copied ? 'Copied' : 'Copy Code'}</span>
                </button>
              </div>
            )}

            {feedback && (
              <div
                role="status"
                className={`text-xs font-medium flex items-center gap-2 ${
                  feedback.type === 'error' ? 'text-burgundy' : 'text-ink'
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
          </div>
        )}

        {overview && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {(activeSection === 'all' || activeSection === 'teachers') && (
              <div className="bg-surface border border-line rounded-2xl p-6 space-y-3">
                <h3 className="font-display-serif text-lg font-semibold text-ink">
                  Teacher Roster ({overview.teachers.length})
                </h3>
                {overview.teachers.length === 0 ? (
                  <p className="text-xs text-muted">No redeemed teacher accounts yet.</p>
                ) : (
                  <div className="divide-y divide-line">
                    {overview.teachers.map((t) => (
                      <div
                        key={t.user_id}
                        className="py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="font-medium text-ink">{t.fullName}</div>
                          <div className="text-muted">
                            Dept: {t.department} · Status: <strong>{t.approval_status}</strong>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleTeacherStatus(
                              t.user_id,
                              t.approval_status === 'approved' ? 'suspended' : 'approved',
                            )
                          }
                          className="px-3 py-1.5 border border-line bg-canvas rounded-lg hover:border-burgundy cursor-pointer"
                        >
                          {t.approval_status === 'approved' ? 'Suspend' : 'Approve'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(activeSection === 'all' || activeSection === 'audit') && (
              <div className="bg-surface border border-line rounded-2xl p-6 space-y-3">
                <h3 className="font-display-serif text-lg font-semibold text-ink">
                  Recent Security & Governance Audit Logs
                </h3>
                <div className="divide-y divide-line max-h-72 overflow-y-auto">
                  {overview.auditLogs.map((log) => (
                    <div key={log.id} className="py-2.5 text-xs">
                      <div className="font-mono text-burgundy">{log.action}</div>
                      <div className="text-muted tabular-nums-data">
                        {log.target_type} · {new Date(log.created_at).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
