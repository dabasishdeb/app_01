import { getSupabaseClient } from '../lib/supabase';
import type { RepoResult } from './vaultRepository';

export interface StudentSessionHistoryItem {
  sessionId: string;
  campaignId: string | null;
  campaignTitle: string;
  courseId: string;
  courseCode: string;
  courseTitleEn: string;
  courseTitleBn: string;
  mode: 'practice' | 'exam';
  modality: string;
  status: string;
  preset: string;
  currentDifficulty: string;
  startedAt: string;
  endedAt: string | null;
  attemptCount: number;
  totalScore: number;
  totalMaxScore: number;
  integrityStrikes: number;
  retakeCount: number;
}

export interface SessionReportAttempt {
  attemptId: string;
  attemptIndex: number;
  isFollowup: boolean;
  targetDifficulty: string;
  origin: string;
  versionNumber: number;
  neverAutoTranslate: boolean;
  studentVisiblePrompt: string;
  topicTitleEn: string;
  topicTitleBn: string;
  submissionId: string;
  answerText: string;
  voiceTranscript: string | null;
  studentConfidence: number | null;
  submittedAt: string;
  isTimeoutSubmission: boolean;
  evaluationId: string | null;
  classification: string | null;
  score: number | null;
  maxScore: number | null;
  feedbackText: string | null;
  matchedConcepts: string[];
  missingConcepts: string[];
  evidenceSummary: string | null;
  uncertaintyFlag: boolean;
  appealId: string | null;
  appealStatus: string | null;
  appealAdjustedScore: number | null;
  appealReviewerNotes: string | null;
}

export interface SessionReportPayload {
  generatedAtIso: string;
  session: {
    id: string;
    campaignId: string | null;
    campaignTitle: string;
    courseId: string;
    courseCode: string;
    courseTitleEn: string;
    courseTitleBn: string;
    mode: 'practice' | 'exam';
    modality: string;
    preset: string;
    status: string;
    currentDifficulty: string;
    startedAt: string;
    endedAt: string | null;
    integrityStrikes: number;
    integrityMaxStrikes: number;
    retakeCount: number;
    falsePositiveProtectedEvents: number;
  };
  student: {
    id: string;
    fullName: string;
    studentIdNumber: string;
    department: string;
  };
  attempts: SessionReportAttempt[];
}

export interface TeacherCampaignAnalytics {
  campaignId: string;
  totalEnrolled: number;
  completedSessions: number;
  terminatedSessions: number;
  activeSessions: number;
  averageScorePercent: number;
  uncertaintyFlaggedAttempts: number;
  pendingAppeals: number;
  topMissingConcepts: Array<{ concept: string; missCount: number }>;
}

export async function listStudentSessionHistory(): Promise<RepoResult<StudentSessionHistoryItem[]>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('list_student_session_history');
  if (error) return { ok: false, error: error.message };

  const raw = (data ?? {}) as Record<string, unknown>;
  const rows = Array.isArray(raw.sessions) ? (raw.sessions as Array<Record<string, unknown>>) : [];

  return {
    ok: true,
    data: rows.map((r) => ({
      sessionId: String(r.session_id ?? ''),
      campaignId: r.campaign_id ? String(r.campaign_id) : null,
      campaignTitle: String(r.campaign_title ?? ''),
      courseId: String(r.course_id ?? ''),
      courseCode: String(r.course_code ?? ''),
      courseTitleEn: String(r.course_title_en ?? ''),
      courseTitleBn: String(r.course_title_bn ?? ''),
      mode: r.mode === 'exam' ? 'exam' : 'practice',
      modality: String(r.modality ?? 'text'),
      status: String(r.status ?? ''),
      preset: String(r.preset ?? 'campaign'),
      currentDifficulty: String(r.current_difficulty ?? 'normal'),
      startedAt: String(r.started_at ?? ''),
      endedAt: r.ended_at ? String(r.ended_at) : null,
      attemptCount: Number(r.attempt_count ?? 0),
      totalScore: Number(r.total_score ?? 0),
      totalMaxScore: Number(r.total_max_score ?? 0),
      integrityStrikes: Number(r.integrity_strikes ?? 0),
      retakeCount: Number(r.retake_count ?? 0),
    })),
  };
}

export async function fetchSessionReportData(
  sessionId: string,
): Promise<RepoResult<SessionReportPayload>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('get_session_report_data', {
    p_session_id: sessionId,
  });
  if (error) return { ok: false, error: error.message };

  const raw = (data ?? {}) as Record<string, unknown>;
  const s = (raw.session ?? {}) as Record<string, unknown>;
  const stu = (raw.student ?? {}) as Record<string, unknown>;
  const atts = Array.isArray(raw.attempts) ? (raw.attempts as Array<Record<string, unknown>>) : [];

  return {
    ok: true,
    data: {
      generatedAtIso: String(raw.generated_at_iso ?? new Date().toISOString()),
      session: {
        id: String(s.id ?? sessionId),
        campaignId: s.campaign_id ? String(s.campaign_id) : null,
        campaignTitle: String(s.campaign_title ?? ''),
        courseId: String(s.course_id ?? ''),
        courseCode: String(s.course_code ?? ''),
        courseTitleEn: String(s.course_title_en ?? ''),
        courseTitleBn: String(s.course_title_bn ?? ''),
        mode: s.mode === 'exam' ? 'exam' : 'practice',
        modality: String(s.modality ?? 'text'),
        preset: String(s.preset ?? 'campaign'),
        status: String(s.status ?? ''),
        currentDifficulty: String(s.current_difficulty ?? 'normal'),
        startedAt: String(s.started_at ?? ''),
        endedAt: s.ended_at ? String(s.ended_at) : null,
        integrityStrikes: Number(s.integrity_strikes ?? 0),
        integrityMaxStrikes: Number(s.integrity_max_strikes ?? 3),
        retakeCount: Number(s.retake_count ?? 0),
        falsePositiveProtectedEvents: Number(s.false_positive_protected_events ?? 0),
      },
      student: {
        id: String(stu.id ?? ''),
        fullName: String(stu.full_name ?? 'Student'),
        studentIdNumber: String(stu.student_id_number ?? ''),
        department: String(stu.department ?? ''),
      },
      attempts: atts.map((a) => {
        const evidence = (a.rubric_evidence_json ?? {}) as Record<string, unknown>;
        return {
          attemptId: String(a.attempt_id ?? ''),
          attemptIndex: Number(a.attempt_index ?? 0),
          isFollowup: Boolean(a.is_followup),
          targetDifficulty: String(a.target_difficulty ?? 'normal'),
          origin: String(a.origin ?? 'teacher_authored'),
          versionNumber: Number(a.version_number ?? 1),
          neverAutoTranslate: Boolean(a.never_auto_translate ?? true),
          studentVisiblePrompt: String(a.student_visible_prompt ?? ''),
          topicTitleEn: String(a.topic_title_en ?? 'General'),
          topicTitleBn: String(a.topic_title_bn ?? 'সাধারণ'),
          submissionId: String(a.submission_id ?? ''),
          answerText: String(a.answer_text ?? ''),
          voiceTranscript: a.voice_transcript ? String(a.voice_transcript) : null,
          studentConfidence:
            typeof a.student_confidence === 'number' ? Number(a.student_confidence) : null,
          submittedAt: String(a.submitted_at ?? ''),
          isTimeoutSubmission: Boolean(a.is_timeout_submission),
          evaluationId: a.evaluation_id ? String(a.evaluation_id) : null,
          classification: a.classification ? String(a.classification) : null,
          score: a.score !== null && a.score !== undefined ? Number(a.score) : null,
          maxScore: a.max_score !== null && a.max_score !== undefined ? Number(a.max_score) : null,
          feedbackText: a.feedback_text ? String(a.feedback_text) : null,
          matchedConcepts: Array.isArray(evidence.matchedConcepts)
            ? evidence.matchedConcepts.filter((x): x is string => typeof x === 'string')
            : [],
          missingConcepts: Array.isArray(evidence.missingConcepts)
            ? evidence.missingConcepts.filter((x): x is string => typeof x === 'string')
            : [],
          evidenceSummary:
            typeof evidence.evidenceSummary === 'string' ? evidence.evidenceSummary : null,
          uncertaintyFlag: Boolean(a.uncertainty_flag),
          appealId: a.appeal_id ? String(a.appeal_id) : null,
          appealStatus: a.appeal_status ? String(a.appeal_status) : null,
          appealAdjustedScore:
            a.appeal_adjusted_score !== null && a.appeal_adjusted_score !== undefined
              ? Number(a.appeal_adjusted_score)
              : null,
          appealReviewerNotes: a.appeal_reviewer_notes ? String(a.appeal_reviewer_notes) : null,
        };
      }),
    },
  };
}

export async function fetchTeacherCampaignAnalytics(
  campaignId: string,
): Promise<RepoResult<TeacherCampaignAnalytics>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('get_teacher_campaign_analytics', {
    p_campaign_id: campaignId,
  });

  if (error) return { ok: false, error: error.message };
  const raw = (data ?? {}) as Record<string, unknown>;
  const gaps = Array.isArray(raw.top_missing_concepts)
    ? (raw.top_missing_concepts as Array<Record<string, unknown>>)
    : [];

  return {
    ok: true,
    data: {
      campaignId: String(raw.campaign_id ?? campaignId),
      totalEnrolled: Number(raw.total_enrolled ?? 0),
      completedSessions: Number(raw.completed_sessions ?? 0),
      terminatedSessions: Number(raw.terminated_sessions ?? 0),
      activeSessions: Number(raw.active_sessions ?? 0),
      averageScorePercent: Number(raw.average_score_percent ?? 0),
      uncertaintyFlaggedAttempts: Number(raw.uncertainty_flagged_attempts ?? 0),
      pendingAppeals: Number(raw.pending_appeals ?? 0),
      topMissingConcepts: gaps.map((g) => ({
        concept: String(g.concept ?? ''),
        missCount: Number(g.miss_count ?? 0),
      })),
    },
  };
}
