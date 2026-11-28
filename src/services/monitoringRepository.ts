import type { RealtimeChannel } from '@supabase/supabase-js';
import { apiFetch, readJsonSafe } from '../lib/apiClient';
import { getSupabaseClient } from '../lib/supabase';
import type { RepoResult } from './vaultRepository';

export interface LiveRosterEntry {
  enrollmentId: string;
  studentId: string;
  studentName: string;
  studentIdNumber: string;
  department: string;
  enrollmentStatus: string;
  enrolledAt: string;
  sessionId: string | null;
  sessionStatus: string | null;
  mode: string | null;
  modality: string | null;
  currentDifficulty: string | null;
  integrityStrikes: number;
  integrityMaxStrikes: number;
  retakeCount: number;
  terminatedReason: string | null;
  startedAt: string | null;
  endedAt: string | null;
  totalMainQuestions: number;
  completedAttempts: number;
  activeAttemptIndex: number | null;
  activeDeadlineAt: string | null;
  activeTtsCompletedAt: string | null;
  recordingCount: number;
}

export interface LiveCampaignRosterPayload {
  serverNowIso: string;
  campaign: {
    id: string;
    title: string;
    status: string;
    mainQuestionCount: number;
    secondsPerQuestion: number;
  };
  roster: LiveRosterEntry[];
}

export interface StudentSessionPovPayload {
  serverNowIso: string;
  povKind: 'structured_session_state';
  povDisclaimer: string;
  session: {
    id: string;
    campaignId: string | null;
    courseCode: string;
    campaignTitle: string;
    studentId: string;
    studentName: string;
    studentIdNumber: string;
    status: string;
    mode: string;
    modality: string;
    currentDifficulty: string;
    integrityStrikes: number;
    integrityMaxStrikes: number;
    retakeCount: number;
    terminatedReason: string | null;
    startedAt: string;
    endedAt: string | null;
  };
  activeAttempt: {
    attemptId: string;
    attemptIndex: number;
    isFollowup: boolean;
    targetDifficulty: string;
    durationSeconds: number;
    presentedAt: string;
    deadlineAt: string;
    ttsCompletedAt: string | null;
    isTimedOut: boolean;
    origin: string;
    neverAutoTranslate: boolean;
    maxMarks: number;
    studentVisiblePrompt: string;
  } | null;
  completedAttempts: Array<{
    attemptIndex: number;
    isFollowup: boolean;
    studentVisiblePrompt: string;
    submittedAt: string;
    isTimeoutSubmission: boolean;
    classification: string | null;
    score: number | null;
    maxScore: number | null;
    uncertaintyFlag: boolean;
  }>;
  recentPeas: Array<{
    id: string;
    perceivedIntent: string;
    selectedAction: string;
    decisionLatencyMs: number;
    createdAt: string;
  }>;
  recentIntegrityEvents: Array<{
    id: string;
    signalType: string;
    confidence: string;
    metadataJson: Record<string, unknown>;
    createdAt: string;
  }>;
  recentSessionEvents: Array<{
    id: string;
    eventType: string;
    payloadJson: Record<string, unknown>;
    createdAt: string;
  }>;
}

export interface ConsentedRecordingRecord {
  id: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  campaignId: string | null;
  campaignTitle: string;
  courseCode: string;
  consentGrantedAt: string;
  storageBucket: string;
  storageObjectPath: string;
  mimeType: string;
  byteSize: number;
  retentionUntil: string;
  createdAt: string;
}

async function getAccessToken(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function fetchLiveCampaignRoster(
  campaignId: string,
): Promise<RepoResult<LiveCampaignRosterPayload>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('get_live_campaign_monitoring_roster', {
    p_campaign_id: campaignId,
  });

  if (error) return { ok: false, error: error.message };
  const raw = (data ?? {}) as Record<string, unknown>;
  const camp = (raw.campaign ?? {}) as Record<string, unknown>;
  const rosterRaw = Array.isArray(raw.roster) ? (raw.roster as Array<Record<string, unknown>>) : [];

  return {
    ok: true,
    data: {
      serverNowIso: String(raw.server_now_iso ?? new Date().toISOString()),
      campaign: {
        id: String(camp.id ?? campaignId),
        title: String(camp.title ?? ''),
        status: String(camp.status ?? ''),
        mainQuestionCount: Number(camp.main_question_count ?? 1),
        secondsPerQuestion: Number(camp.seconds_per_question ?? 120),
      },
      roster: rosterRaw.map((r) => ({
        enrollmentId: String(r.enrollment_id ?? ''),
        studentId: String(r.student_id ?? ''),
        studentName: String(r.student_name ?? 'Student'),
        studentIdNumber: String(r.student_id_number ?? ''),
        department: String(r.department ?? ''),
        enrollmentStatus: String(r.enrollment_status ?? 'enrolled'),
        enrolledAt: String(r.enrolled_at ?? ''),
        sessionId: r.session_id ? String(r.session_id) : null,
        sessionStatus: r.session_status ? String(r.session_status) : null,
        mode: r.mode ? String(r.mode) : null,
        modality: r.modality ? String(r.modality) : null,
        currentDifficulty: r.current_difficulty ? String(r.current_difficulty) : null,
        integrityStrikes: Number(r.integrity_strikes ?? 0),
        integrityMaxStrikes: Number(r.integrity_max_strikes ?? 3),
        retakeCount: Number(r.retake_count ?? 0),
        terminatedReason: r.terminated_reason ? String(r.terminated_reason) : null,
        startedAt: r.started_at ? String(r.started_at) : null,
        endedAt: r.ended_at ? String(r.ended_at) : null,
        totalMainQuestions: Number(r.total_main_questions ?? 1),
        completedAttempts: Number(r.completed_attempts ?? 0),
        activeAttemptIndex:
          typeof r.active_attempt_index === 'number' ? r.active_attempt_index : null,
        activeDeadlineAt: r.active_deadline_at ? String(r.active_deadline_at) : null,
        activeTtsCompletedAt: r.active_tts_completed_at ? String(r.active_tts_completed_at) : null,
        recordingCount: Number(r.recording_count ?? 0),
      })),
    },
  };
}

export async function fetchStudentSessionPov(
  sessionId: string,
): Promise<RepoResult<StudentSessionPovPayload>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('get_student_session_pov', {
    p_session_id: sessionId,
  });

  if (error) return { ok: false, error: error.message };
  const raw = (data ?? {}) as Record<string, unknown>;
  const s = (raw.session ?? {}) as Record<string, unknown>;
  const active = raw.active_attempt as Record<string, unknown> | null;
  const completed = Array.isArray(raw.completed_attempts)
    ? (raw.completed_attempts as Array<Record<string, unknown>>)
    : [];
  const peas = Array.isArray(raw.recent_peas)
    ? (raw.recent_peas as Array<Record<string, unknown>>)
    : [];
  const integrityEvs = Array.isArray(raw.recent_integrity_events)
    ? (raw.recent_integrity_events as Array<Record<string, unknown>>)
    : [];
  const sessEvs = Array.isArray(raw.recent_session_events)
    ? (raw.recent_session_events as Array<Record<string, unknown>>)
    : [];

  return {
    ok: true,
    data: {
      serverNowIso: String(raw.server_now_iso ?? new Date().toISOString()),
      povKind: 'structured_session_state',
      povDisclaimer: String(
        raw.pov_disclaimer ??
          'Synchronized structured session state (not a live video stream).',
      ),
      session: {
        id: String(s.id ?? sessionId),
        campaignId: s.campaign_id ? String(s.campaign_id) : null,
        courseCode: String(s.course_code ?? ''),
        campaignTitle: String(s.campaign_title ?? ''),
        studentId: String(s.student_id ?? ''),
        studentName: String(s.student_name ?? 'Student'),
        studentIdNumber: String(s.student_id_number ?? ''),
        status: String(s.status ?? ''),
        mode: String(s.mode ?? 'exam'),
        modality: String(s.modality ?? 'text'),
        currentDifficulty: String(s.current_difficulty ?? 'normal'),
        integrityStrikes: Number(s.integrity_strikes ?? 0),
        integrityMaxStrikes: Number(s.integrity_max_strikes ?? 3),
        retakeCount: Number(s.retake_count ?? 0),
        terminatedReason: s.terminated_reason ? String(s.terminated_reason) : null,
        startedAt: String(s.started_at ?? ''),
        endedAt: s.ended_at ? String(s.ended_at) : null,
      },
      activeAttempt: active
        ? {
            attemptId: String(active.attempt_id ?? ''),
            attemptIndex: Number(active.attempt_index ?? 0),
            isFollowup: Boolean(active.is_followup),
            targetDifficulty: String(active.target_difficulty ?? 'normal'),
            durationSeconds: Number(active.duration_seconds ?? 120),
            presentedAt: String(active.presented_at ?? ''),
            deadlineAt: String(active.deadline_at ?? ''),
            ttsCompletedAt: active.tts_completed_at ? String(active.tts_completed_at) : null,
            isTimedOut: Boolean(active.is_timed_out),
            origin: String(active.origin ?? 'teacher_authored'),
            neverAutoTranslate: Boolean(active.never_auto_translate ?? true),
            maxMarks: Number(active.max_marks ?? 5),
            studentVisiblePrompt: String(active.student_visible_prompt ?? ''),
          }
        : null,
      completedAttempts: completed.map((c) => ({
        attemptIndex: Number(c.attempt_index ?? 0),
        isFollowup: Boolean(c.is_followup),
        studentVisiblePrompt: String(c.student_visible_prompt ?? ''),
        submittedAt: String(c.submitted_at ?? ''),
        isTimeoutSubmission: Boolean(c.is_timeout_submission),
        classification: c.classification ? String(c.classification) : null,
        score: typeof c.score === 'number' ? Number(c.score) : null,
        maxScore: typeof c.max_score === 'number' ? Number(c.max_score) : null,
        uncertaintyFlag: Boolean(c.uncertainty_flag),
      })),
      recentPeas: peas.map((p) => ({
        id: String(p.id ?? ''),
        perceivedIntent: String(p.perceived_intent ?? ''),
        selectedAction: String(p.selected_action ?? ''),
        decisionLatencyMs: Number(p.decision_latency_ms ?? 0),
        createdAt: String(p.created_at ?? ''),
      })),
      recentIntegrityEvents: integrityEvs.map((ev) => ({
        id: String(ev.id ?? ''),
        signalType: String(ev.signal_type ?? ''),
        confidence: String(ev.confidence ?? 'ambiguous'),
        metadataJson: (ev.metadata_json as Record<string, unknown>) ?? {},
        createdAt: String(ev.created_at ?? ''),
      })),
      recentSessionEvents: sessEvs.map((ev) => ({
        id: String(ev.id ?? ''),
        eventType: String(ev.event_type ?? ''),
        payloadJson: (ev.payload_json as Record<string, unknown>) ?? {},
        createdAt: String(ev.created_at ?? ''),
      })),
    },
  };
}

export function subscribeCampaignMonitoringRealtime(
  campaignId: string,
  onSyncNeeded: () => void,
): () => void {
  const client = getSupabaseClient();
  if (!client || !campaignId) return () => {};

  let timer: ReturnType<typeof setTimeout> | null = null;
  const trigger = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      onSyncNeeded();
    }, 250);
  };

  const channel: RealtimeChannel = client
    .channel(`monitor-campaign-${campaignId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'viva_sessions',
        filter: `campaign_id=eq.${campaignId}`,
      },
      trigger,
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'question_attempts',
      },
      trigger,
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'anti_cheating_events',
      },
      trigger,
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'session_events',
      },
      trigger,
    )
    .subscribe();

  return () => {
    if (timer) clearTimeout(timer);
    void client.removeChannel(channel);
  };
}

export async function registerConsentedRecording(input: {
  sessionId: string;
  storageObjectPath: string;
  mimeType: string;
  byteSize: number;
  consentGrantedAt: string;
  retentionDays?: number;
}): Promise<RepoResult<{ recordingId: string; retentionUntil: string }>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('register_session_recording', {
    p_session_id: input.sessionId,
    p_storage_object_path: input.storageObjectPath,
    p_mime_type: input.mimeType,
    p_byte_size: input.byteSize,
    p_consent_granted_at: input.consentGrantedAt,
    p_retention_days: input.retentionDays ?? 30,
  });

  if (error) return { ok: false, error: error.message };
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    data: {
      recordingId: String(raw.recording_id ?? ''),
      retentionUntil: String(raw.retention_until ?? ''),
    },
  };
}

export async function listConsentedRecordings(params?: {
  sessionId?: string;
  campaignId?: string;
}): Promise<RepoResult<ConsentedRecordingRecord[]>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('list_session_recordings', {
    p_session_id: params?.sessionId ?? null,
    p_campaign_id: params?.campaignId ?? null,
  });

  if (error) return { ok: false, error: error.message };
  const raw = (data ?? {}) as Record<string, unknown>;
  const list = Array.isArray(raw.recordings)
    ? (raw.recordings as Array<Record<string, unknown>>)
    : [];

  return {
    ok: true,
    data: list.map((r) => ({
      id: String(r.id ?? ''),
      sessionId: String(r.session_id ?? ''),
      studentId: String(r.student_id ?? ''),
      studentName: String(r.student_name ?? 'Student'),
      campaignId: r.campaign_id ? String(r.campaign_id) : null,
      campaignTitle: String(r.campaign_title ?? ''),
      courseCode: String(r.course_code ?? ''),
      consentGrantedAt: String(r.consent_granted_at ?? ''),
      storageBucket: String(r.storage_bucket ?? 'session-recordings'),
      storageObjectPath: String(r.storage_object_path ?? ''),
      mimeType: String(r.mime_type ?? 'video/webm'),
      byteSize: Number(r.byte_size ?? 0),
      retentionUntil: String(r.retention_until ?? ''),
      createdAt: String(r.created_at ?? ''),
    })),
  };
}

export async function getRecordingSignedUrl(
  recordingId: string,
): Promise<RepoResult<{ signedUrl: string; expiresInSeconds: number }>> {
  const token = await getAccessToken();
  if (!token) return { ok: false, error: 'Authentication required.' };

  try {
    const res = await apiFetch('/api/recordings/signed-url', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ recordingId }),
    });
    const payload = await readJsonSafe(res);
    if (!res.ok || !payload.ok || !payload.signedUrl) {
      return { ok: false, error: String(payload.error ?? 'Could not fetch signed URL.') };
    }
    return {
      ok: true,
      data: {
        signedUrl: String(payload.signedUrl),
        expiresInSeconds: Number(payload.expiresInSeconds ?? 90),
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error requesting signed URL.',
    };
  }
}

export async function deleteConsentedRecording(recordingId: string): Promise<RepoResult> {
  const token = await getAccessToken();
  if (!token) return { ok: false, error: 'Authentication required.' };

  try {
    const res = await apiFetch(`/api/recordings/${encodeURIComponent(recordingId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = await readJsonSafe(res);
    if (!res.ok || !payload.ok) {
      return { ok: false, error: String(payload.error ?? 'Could not delete recording.') };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error deleting recording.',
    };
  }
}
