import { getSupabaseClient } from '../lib/supabase';
import type { RepoResult } from './vaultRepository';
import type { IntegrityConfidence, IntegritySignalType } from '../features/integrity/integrityMonitor';

export interface RecordedIntegrityResult {
  skipped: boolean;
  confidence?: IntegrityConfidence;
  falsePositiveProtected?: boolean;
  strikeDelta?: number;
  strikes: number;
  maxStrikes: number;
  enforced?: boolean;
  terminated: boolean;
  terminatedReason: string | null;
  status: string;
}

export interface IntegrityEventAuditItem {
  id: string;
  signalType: string;
  confidence: IntegrityConfidence;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface IntegrityAlertSessionRow {
  sessionId: string;
  campaignId: string;
  campaignTitle: string;
  courseCode: string;
  studentId: string;
  studentName: string;
  studentIdNumber: string;
  department: string;
  sessionStatus: string;
  strikes: number;
  maxStrikes: number;
  terminatedReason: string | null;
  retakeCount: number;
  unlockedAt: string | null;
  startedAt: string;
  endedAt: string | null;
  totalSignals: number;
  ambiguousSignals: number;
  confirmedSignals: number;
  recentEvents: IntegrityEventAuditItem[];
}

export async function recordIntegritySignal(input: {
  sessionId: string;
  signalType: IntegritySignalType;
  durationMs: number;
  visibilityHidden: boolean;
  metadata?: Record<string, unknown>;
}): Promise<RepoResult<RecordedIntegrityResult>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('record_integrity_signal', {
    p_session_id: input.sessionId,
    p_signal_type: input.signalType,
    p_duration_ms: Math.max(0, Math.round(input.durationMs)),
    p_visibility_hidden: input.visibilityHidden,
    p_metadata: input.metadata ?? {},
  });

  if (error) return { ok: false, error: error.message };
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    data: {
      skipped: Boolean(raw.skipped),
      confidence: raw.confidence as IntegrityConfidence | undefined,
      falsePositiveProtected: Boolean(raw.false_positive_protected),
      strikeDelta: typeof raw.strike_delta === 'number' ? raw.strike_delta : 0,
      strikes: Number(raw.strikes ?? 0),
      maxStrikes: Number(raw.max_strikes ?? 3),
      enforced: typeof raw.enforced === 'boolean' ? raw.enforced : undefined,
      terminated: Boolean(raw.terminated),
      terminatedReason: raw.terminated_reason ? String(raw.terminated_reason) : null,
      status: String(raw.status ?? 'ANSWERING'),
    },
  };
}

export async function listCampaignIntegrityAlerts(
  campaignId?: string,
): Promise<RepoResult<IntegrityAlertSessionRow[]>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('list_campaign_integrity_alerts', {
    p_campaign_id: campaignId ?? null,
  });

  if (error) return { ok: false, error: error.message };
  const raw = (data ?? {}) as { ok?: boolean; sessions?: Array<Record<string, unknown>> };
  const rows = Array.isArray(raw.sessions) ? raw.sessions : [];

  return {
    ok: true,
    data: rows.map((row) => ({
      sessionId: String(row.session_id ?? ''),
      campaignId: String(row.campaign_id ?? ''),
      campaignTitle: String(row.campaign_title ?? ''),
      courseCode: String(row.course_code ?? ''),
      studentId: String(row.student_id ?? ''),
      studentName: String(row.student_name ?? 'Student'),
      studentIdNumber: String(row.student_id_number ?? ''),
      department: String(row.department ?? ''),
      sessionStatus: String(row.session_status ?? ''),
      strikes: Number(row.strikes ?? 0),
      maxStrikes: Number(row.max_strikes ?? 3),
      terminatedReason: row.terminated_reason ? String(row.terminated_reason) : null,
      retakeCount: Number(row.retake_count ?? 0),
      unlockedAt: row.unlocked_at ? String(row.unlocked_at) : null,
      startedAt: String(row.started_at ?? ''),
      endedAt: row.ended_at ? String(row.ended_at) : null,
      totalSignals: Number(row.total_signals ?? 0),
      ambiguousSignals: Number(row.ambiguous_signals ?? 0),
      confirmedSignals: Number(row.confirmed_signals ?? 0),
      recentEvents: Array.isArray(row.recent_events)
        ? (row.recent_events as Array<Record<string, unknown>>).map((ev) => ({
            id: String(ev.id ?? ''),
            signalType: String(ev.signal_type ?? ''),
            confidence: (ev.confidence as IntegrityConfidence) ?? 'ambiguous',
            metadata: (ev.metadata as Record<string, unknown>) ?? {},
            createdAt: String(ev.created_at ?? ''),
          }))
        : [],
    })),
  };
}

export async function unlockTerminatedCampaignSession(
  sessionId: string,
  reason: string,
): Promise<RepoResult<{ sessionId: string; status: string; retakeCount: number }>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('unlock_terminated_campaign_session', {
    p_session_id: sessionId,
    p_reason: reason,
  });

  if (error) return { ok: false, error: error.message };
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    data: {
      sessionId: String(raw.session_id ?? sessionId),
      status: String(raw.status ?? 'ANSWERING'),
      retakeCount: Number(raw.retake_count ?? 1),
    },
  };
}
