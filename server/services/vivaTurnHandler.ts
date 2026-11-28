import type { SupabaseClient } from '@supabase/supabase-js';
import { createInitialPeasBelief, executePeasStep } from '../../src/domain/peas/peasEngine.ts';
import type {
  AssignmentSource,
  DifficultyLevel,
  InputModality,
  Locale,
  QuestionOrigin,
  SessionStatus,
  VivaMode,
} from '../../src/domain/types.ts';
import {
  classifyVivaIntentWithGemini,
  evaluateVivaAnswerWithGemini,
  generateCoachReplyWithGemini,
} from './vivaAiEngine.ts';
import { getPedagogyInstruction } from '../../src/features/viva/modes/vivaModePresets.ts';

export interface PracticeQueueEntry {
  questionId: string;
  questionVersionId: string;
  origin: QuestionOrigin;
  citations?: Array<{ url: string; title: string; domain: string; retrievedAtIso: string }>;
}

/**
 * Splits `totalQuestions` cleanly across all enabled sources with zero silent fallback.
 */
export function resolveMixedSourceTargets(
  enabledSources: QuestionOrigin[],
  totalQuestions: number,
): Record<QuestionOrigin, number> {
  const uniqueSources = [...new Set(enabledSources)];
  if (uniqueSources.length === 0) {
    throw new Error('At least one question source must be selected.');
  }
  const count = Math.max(1, Math.min(25, Math.floor(totalQuestions)));
  const targets: Record<QuestionOrigin, number> = {
    course_material_ai: 0,
    online_resource_ai: 0,
    teacher_authored: 0,
  };

  // Every selected source is required to produce at least 1 candidate so Mixed never falls back silently.
  const base = Math.floor(count / uniqueSources.length);
  const remainder = count % uniqueSources.length;

  uniqueSources.forEach((src, idx) => {
    targets[src] = Math.max(1, base + (idx < remainder ? 1 : 0));
  });

  return targets;
}

export function interleaveRoundRobin<T extends { origin: QuestionOrigin }>(
  buckets: Record<QuestionOrigin, T[]>,
  orderedSources: QuestionOrigin[],
  limit: number,
): T[] {
  const cursors = new Map<QuestionOrigin, number>(orderedSources.map((s) => [s, 0]));
  const result: T[] = [];
  let progressed = true;

  while (result.length < limit && progressed) {
    progressed = false;
    for (const src of orderedSources) {
      if (result.length >= limit) break;
      const list = buckets[src] ?? [];
      const idx = cursors.get(src) ?? 0;
      if (idx < list.length) {
        result.push(list[idx]);
        cursors.set(src, idx + 1);
        progressed = true;
      }
    }
  }
  return result;
}

export async function buildSafeSessionSnapshot(
  admin: SupabaseClient,
  sessionId: string,
  totalMainQuestionsOverride?: number,
) {
  const { data: sess, error: sessErr } = await admin
    .from('viva_sessions')
    .select('*')
    .eq('id', sessionId)
    .maybeSingle();

  if (sessErr || !sess) return null;

  let totalQuestions = totalMainQuestionsOverride ?? 0;
  const configJson = (sess.config_json ?? {}) as {
    questionQueue?: PracticeQueueEntry[];
    questionCount?: number;
  };

  if (totalQuestions <= 0) {
    if (sess.campaign_id) {
      const { data: camp } = await admin
        .from('campaigns')
        .select('main_question_count')
        .eq('id', sess.campaign_id)
        .maybeSingle();
      totalQuestions = camp?.main_question_count ?? 1;
    } else {
      totalQuestions = Array.isArray(configJson.questionQueue)
        ? configJson.questionQueue.length
        : configJson.questionCount ?? 1;
    }
  }

  const { data: attempts } = await admin
    .from('question_attempts')
    .select('*')
    .eq('session_id', sessionId)
    .order('attempt_index', { ascending: true });

  const attemptRows = attempts ?? [];
  const attemptIds = attemptRows.map((a) => a.id);
  const versionIds = [...new Set(attemptRows.map((a) => a.question_version_id))];
  const assignmentIds = [
    ...new Set(attemptRows.map((a) => a.assignment_id).filter((id): id is string => Boolean(id))),
  ];

  const [{ data: versions }, { data: assignments }, { data: submissions }] = await Promise.all([
    versionIds.length > 0
      ? admin
          .from('question_versions')
          .select(
            'id, question_id, version_number, student_visible_prompt, never_auto_translate, max_marks',
          )
          .in('id', versionIds)
      : Promise.resolve({ data: [] }),
    assignmentIds.length > 0
      ? admin.from('question_assignments').select('id, assignment_source').in('id', assignmentIds)
      : Promise.resolve({ data: [] }),
    attemptIds.length > 0
      ? admin.from('answer_submissions').select('*').in('attempt_id', attemptIds)
      : Promise.resolve({ data: [] }),
  ]);

  const questionIds = [...new Set((versions ?? []).map((v) => v.question_id))];
  const submissionIds = (submissions ?? []).map((s) => s.id);

  const [{ data: questions }, { data: evaluations }] = await Promise.all([
    questionIds.length > 0
      ? admin.from('questions').select('id, origin, difficulty, language').in('id', questionIds)
      : Promise.resolve({ data: [] }),
    submissionIds.length > 0
      ? admin.from('answer_evaluations').select('*').in('submission_id', submissionIds)
      : Promise.resolve({ data: [] }),
  ]);

  const verMap = new Map((versions ?? []).map((v) => [v.id, v]));
  const qMap = new Map((questions ?? []).map((q) => [q.id, q]));
  const asgMap = new Map((assignments ?? []).map((a) => [a.id, a]));
  const subByAttempt = new Map((submissions ?? []).map((s) => [s.attempt_id, s]));
  const evalBySub = new Map((evaluations ?? []).map((e) => [e.submission_id, e]));

  const queueCitationMap = new Map<
    string,
    Array<{ url: string; title: string; domain: string; retrievedAtIso: string }>
  >();
  for (const entry of configJson.questionQueue ?? []) {
    if (entry.citations && entry.citations.length > 0) {
      queueCitationMap.set(entry.questionVersionId, entry.citations);
    }
  }

  let activeAttempt: Record<string, unknown> | null = null;
  const completedAttempts: Array<Record<string, unknown>> = [];

  for (const qa of attemptRows) {
    const qv = verMap.get(qa.question_version_id);
    const q = qv ? qMap.get(qv.question_id) : undefined;
    const asg = qa.assignment_id ? asgMap.get(qa.assignment_id) : undefined;
    const sub = subByAttempt.get(qa.id);

    const promptText =
      qa.followup_prompt && String(qa.followup_prompt).trim().length > 0
        ? String(qa.followup_prompt).trim()
        : (qv?.student_visible_prompt ?? '');

    const neverAutoTranslate = qa.is_followup ? false : Boolean(qv?.never_auto_translate ?? true);
    const assignmentSource: AssignmentSource =
      (asg?.assignment_source as AssignmentSource) ?? 'random';
    const citations = qv ? queueCitationMap.get(qv.id) ?? [] : [];

    if (!sub && !activeAttempt) {
      activeAttempt = {
        id: qa.id,
        attempt_index: qa.attempt_index,
        presented_at: qa.presented_at,
        deadline_at: qa.deadline_at,
        tts_completed_at: qa.tts_completed_at,
        duration_seconds: qa.duration_seconds,
        is_timed_out: Boolean(qa.is_timed_out),
        is_followup: Boolean(qa.is_followup),
        target_difficulty: (qa.target_difficulty as DifficultyLevel) ?? q?.difficulty ?? 'normal',
        question_version_id: qv?.id ?? qa.question_version_id,
        version_number: qv?.version_number ?? 1,
        student_visible_prompt: promptText,
        never_auto_translate: neverAutoTranslate,
        max_marks: Number(qv?.max_marks ?? 5),
        origin: (q?.origin as QuestionOrigin) ?? 'teacher_authored',
        difficulty: (qa.target_difficulty as DifficultyLevel) ?? (q?.difficulty as DifficultyLevel) ?? 'normal',
        language: (q?.language as Locale) ?? 'en',
        assignment_source: assignmentSource,
        citations,
      };
    } else if (sub) {
      const ev = evalBySub.get(sub.id);
      completedAttempts.push({
        attempt_id: qa.id,
        attempt_index: qa.attempt_index,
        is_followup: Boolean(qa.is_followup),
        student_visible_prompt: promptText,
        never_auto_translate: neverAutoTranslate,
        assignment_source: assignmentSource,
        answer_text: sub.answer_text ?? '',
        voice_transcript: sub.voice_transcript ?? null,
        student_confidence:
          typeof sub.student_confidence === 'number' ? sub.student_confidence : null,
        submitted_at: sub.submitted_at,
        is_timeout_submission: Boolean(sub.is_timeout_submission),
        citations,
        evaluation: ev
          ? {
              classification: ev.classification,
              score: Number(ev.score),
              max_score: Number(ev.max_score),
              feedback_text: ev.feedback_text,
              rubric_evidence: ev.rubric_evidence_json ?? {},
              uncertainty_flag: Boolean(ev.uncertainty_flag),
            }
          : null,
      });
    }
  }

  return {
    ok: true,
    server_now_iso: new Date().toISOString(),
    session: {
      id: sess.id,
      campaign_id: sess.campaign_id,
      course_id: sess.course_id,
      mode: sess.mode as VivaMode,
      modality: sess.modality as InputModality,
      status: sess.status as SessionStatus,
      current_difficulty: (sess.current_difficulty as DifficultyLevel) ?? 'normal',
      started_at: sess.started_at,
      ended_at: sess.ended_at,
    },
    integrity: {
      strikes: Number(sess.integrity_strikes ?? 0),
      max_strikes: Number(sess.integrity_max_strikes ?? 3),
      terminated_reason: sess.terminated_reason ?? null,
      retake_count: Number(sess.retake_count ?? 0),
      require_integrity_guard: sess.mode === 'exam',
    },
    total_questions: totalQuestions,
    completed_count: completedAttempts.length,
    active_attempt: activeAttempt,
    completed_attempts: completedAttempts,
  };
}

export async function executeVivaTurn(params: {
  admin: SupabaseClient;
  userId: string;
  sessionId: string;
  attemptId: string;
  idempotencyKey: string;
  inputText: string;
  voiceTranscript?: string | null;
  studentConfidence?: number | null;
  isTimeout?: boolean;
}): Promise<{ statusCode: number; body: Record<string, unknown> }> {
  const {
    admin,
    userId,
    sessionId,
    attemptId,
    idempotencyKey,
    inputText,
    voiceTranscript,
    studentConfidence,
    isTimeout,
  } = params;

  const [{ data: sess, error: sessErr }, { data: attempt, error: attErr }] = await Promise.all([
    admin.from('viva_sessions').select('*').eq('id', sessionId).maybeSingle(),
    admin.from('question_attempts').select('*').eq('id', attemptId).maybeSingle(),
  ]);

  if (sessErr || !sess || attErr || !attempt || attempt.session_id !== sess.id) {
    return { statusCode: 404, body: { ok: false, error: 'Viva session or attempt not found.' } };
  }

  if (sess.student_id !== userId) {
    return { statusCode: 403, body: { ok: false, error: 'Forbidden: session belongs to another user.' } };
  }

  // Idempotency check 1: exact same key already accepted
  const { data: existingByKey } = await admin
    .from('answer_submissions')
    .select('id')
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle();

  if (existingByKey) {
    const snap = await buildSafeSessionSnapshot(admin, sessionId);
    return {
      statusCode: 200,
      body: { ok: true, kind: 'evaluated', duplicate: true, snapshot: snap },
    };
  }

  // Idempotency check 2: attempt already has a different submission
  const { data: existingByAttempt } = await admin
    .from('answer_submissions')
    .select('id')
    .eq('attempt_id', attemptId)
    .maybeSingle();

  if (existingByAttempt) {
    return {
      statusCode: 409,
      body: { ok: false, error: 'An answer has already been submitted for this question attempt.' },
    };
  }

  if (sess.status === 'COMPLETED' || sess.status === 'TERMINATED') {
    return { statusCode: 409, body: { ok: false, error: `Session is already ${sess.status}.` } };
  }

  // Load campaign policy if campaign session, else practice config_json
  let maxFollowups = 2;
  let secondsPerQuestion = attempt.duration_seconds ?? 120;
  let totalMainQuestions = 1;
  let allowedDifficultyRange: DifficultyLevel[] = ['easy', 'normal', 'hard'];
  let campaignObj: Record<string, unknown> | null = null;
  const configJson = (sess.config_json ?? {}) as {
    preset?: string;
    language?: Locale;
    secondsPerQuestion?: number;
    questionQueue?: PracticeQueueEntry[];
    maxFollowups?: number;
  };

  if (sess.campaign_id) {
    const { data: camp } = await admin
      .from('campaigns')
      .select('*')
      .eq('id', sess.campaign_id)
      .maybeSingle();
    if (!camp) {
      return { statusCode: 404, body: { ok: false, error: 'Associated campaign not found.' } };
    }
    campaignObj = camp as Record<string, unknown>;
    maxFollowups = Number(camp.max_followups_per_question ?? 2);
    secondsPerQuestion = Number(camp.seconds_per_question ?? 120);
    totalMainQuestions = Number(camp.main_question_count ?? 1);
    const campPolicy = (camp.policy_json ?? {}) as { difficulty?: DifficultyLevel };
    if (campPolicy.difficulty) {
      allowedDifficultyRange = ['easy', 'normal', 'hard'];
    }
  } else {
    maxFollowups = typeof configJson.maxFollowups === 'number' ? configJson.maxFollowups : 2;
    secondsPerQuestion = Number(configJson.secondsPerQuestion ?? attempt.duration_seconds ?? 120);
    totalMainQuestions = Array.isArray(configJson.questionQueue) ? configJson.questionQueue.length : 1;
  }

  // Load question version, question, and server-only private rubric
  const [{ data: qv }, { data: rubric }, { data: allAttempts }] = await Promise.all([
    admin.from('question_versions').select('*').eq('id', attempt.question_version_id).maybeSingle(),
    admin
      .from('question_private_rubrics')
      .select('*')
      .eq('question_version_id', attempt.question_version_id)
      .maybeSingle(),
    admin
      .from('question_attempts')
      .select('id, assignment_id, is_followup, parent_attempt_id, followup_prompt, question_version_id')
      .eq('session_id', sessionId),
  ]);

  if (!qv) {
    return { statusCode: 404, body: { ok: false, error: 'Question version not found.' } };
  }

  const { data: qMeta } = await admin
    .from('questions')
    .select('id, origin, difficulty, language')
    .eq('id', qv.question_id)
    .maybeSingle();

  const questionLang: Locale = (configJson.language ?? qMeta?.language ?? 'en') === 'bn' ? 'bn' : 'en';
  const effectivePrompt =
    attempt.followup_prompt && String(attempt.followup_prompt).trim().length > 0
      ? String(attempt.followup_prompt).trim()
      : qv.student_visible_prompt;
  const neverAutoTranslate = Boolean(attempt.is_followup ? false : qv.never_auto_translate);

  const nowMs = Date.now();
  const deadlineMs = Date.parse(attempt.deadline_at);
  const isLate = Number.isFinite(deadlineMs) && nowMs > deadlineMs + 2000;
  const effectiveTimeout = Boolean(isTimeout) || isLate;
  const remainingSeconds = effectiveTimeout
    ? 0
    : Math.max(1, Math.ceil((deadlineMs - nowMs) / 1000));

  const rootAttemptId = attempt.parent_attempt_id ?? attempt.id;
  const existingFollowupsForRoot = (allAttempts ?? []).filter(
    (a) => a.is_followup && a.parent_attempt_id === rootAttemptId,
  ).length;
  const followUpsRemaining = effectiveTimeout
    ? 0
    : Math.max(0, maxFollowups - existingFollowupsForRoot);

  const cleanInput = inputText.trim();
  const mode = sess.mode as VivaMode;
  const currentDifficulty = (sess.current_difficulty as DifficultyLevel) || 'normal';

  const belief = createInitialPeasBelief(sessionId, totalMainQuestions, true);

  if (!effectiveTimeout) {
    const intentRes = await classifyVivaIntentWithGemini({
      questionPrompt: effectivePrompt,
      studentInput: cleanInput,
      language: questionLang,
    });

    if (!intentRes.ok) {
      return { statusCode: 502, body: { ok: false, error: intentRes.error } };
    }

    const { record } = executePeasStep(belief, {
      studentInputText: cleanInput,
      inputSource: voiceTranscript ? 'voice_transcript' : 'text',
      intentSignal: intentRes.result.intent,
      mode,
      remainingSeconds,
      isOnline: true,
      visibilityState: 'visible',
      followUpsUsed: existingFollowupsForRoot,
      maxFollowUps: maxFollowups,
      currentDifficulty,
      allowedDifficultyRange,
    });

    await admin.from('peas_metrics').insert({
      session_id: sessionId,
      perceived_intent: record.perceivedIntent,
      selected_action: record.selectedAction,
      decision_latency_ms: record.performanceTelemetry.decisionLatencyMs,
      policy_checks_json: record.policyChecksPassed,
    });

    if (
      record.selectedAction === 'REPEAT_VERBATIM_QUESTION' ||
      record.selectedAction === 'PROVIDE_SAFE_CLARIFICATION' ||
      record.selectedAction === 'PROVIDE_PRACTICE_HINT' ||
      record.selectedAction === 'REDIRECT_OFF_TOPIC'
    ) {
      const coachRes = await generateCoachReplyWithGemini({
        intent: intentRes.result.intent,
        mode,
        questionPrompt: effectivePrompt,
        neverAutoTranslate,
        referenceAnswer: rubric?.reference_answer ?? '',
        studentInput: cleanInput,
        language: questionLang,
      });

      if (!coachRes.ok) {
        return { statusCode: 502, body: { ok: false, error: coachRes.error } };
      }

      await admin.from('session_events').insert({
        session_id: sessionId,
        actor_id: userId,
        event_type: 'EXAMINER_COACH_REPLY',
        payload_json: {
          attempt_id: attemptId,
          intent: intentRes.result.intent,
          action: record.selectedAction,
        },
      });

      return {
        statusCode: 200,
        body: {
          ok: true,
          kind: 'coach_reply',
          intent: intentRes.result.intent,
          action: record.selectedAction,
          examinerReply: coachRes.replyText,
          policyChecks: record.policyChecksPassed,
          serverNowIso: new Date().toISOString(),
        },
      };
    }
  } else {
    // Log timeout PEAS telemetry
    const { record } = executePeasStep(belief, {
      studentInputText: cleanInput,
      inputSource: 'system_timer',
      intentSignal: 'EMPTY',
      mode,
      remainingSeconds: 0,
      isOnline: true,
      visibilityState: 'visible',
      followUpsUsed: existingFollowupsForRoot,
      maxFollowUps: maxFollowups,
      currentDifficulty,
      allowedDifficultyRange,
    });

    await admin.from('peas_metrics').insert({
      session_id: sessionId,
      perceived_intent: record.perceivedIntent,
      selected_action: record.selectedAction,
      decision_latency_ms: record.performanceTelemetry.decisionLatencyMs,
      policy_checks_json: record.policyChecksPassed,
    });
  }

  // Final answer submission & semantic evaluation path
  const finalAnswerText =
    cleanInput.length > 0
      ? cleanInput
      : effectiveTimeout
        ? '[TIMED OUT — NO ANSWER SUBMITTED]'
        : '';

  if (!finalAnswerText) {
    return {
      statusCode: 400,
      body: { ok: false, error: 'Answer text cannot be empty before deadline expires.' },
    };
  }

  const allSessionPrompts = (allAttempts ?? [])
    .map((a) => (a.followup_prompt ? String(a.followup_prompt).trim() : ''))
    .filter(Boolean);
  allSessionPrompts.push(effectivePrompt);

  const expectedConcepts = Array.isArray(rubric?.expected_concepts)
    ? (rubric.expected_concepts as unknown[]).filter((x): x is string => typeof x === 'string')
    : [];

  const evalRes = await evaluateVivaAnswerWithGemini({
    questionPrompt: effectivePrompt,
    referenceAnswer: rubric?.reference_answer ?? '',
    expectedConcepts,
    markingRubric: rubric?.marking_rubric ?? 'Grade on conceptual accuracy, clarity, and reasoning.',
    followUpGuidance: rubric?.follow_up_guidance ?? 'Ask a concise probing follow-up if concepts are partially missing.',
    studentAnswer: finalAnswerText,
    maxMarks: Number(qv.max_marks ?? 5),
    mode,
    language: questionLang,
    currentDifficulty,
    followUpsRemaining,
    previousPromptsInSession: allSessionPrompts,
    isTimeout: effectiveTimeout,
    pedagogyInstruction: getPedagogyInstruction(configJson.preset),
  });

  if (!evalRes.ok) {
    return { statusCode: 502, body: { ok: false, error: evalRes.error } };
  }

  const ev = evalRes.evaluation;

  if (effectiveTimeout) {
    await admin.from('question_attempts').update({ is_timed_out: true }).eq('id', attemptId);
  }

  // DIF-05: Isolated optional student confidence (1-5), strictly decoupled from grading/ranking
  const safeConfidence =
    typeof studentConfidence === 'number' &&
    Number.isInteger(studentConfidence) &&
    studentConfidence >= 1 &&
    studentConfidence <= 5
      ? studentConfidence
      : null;

  const { data: subRow, error: subErr } = await admin
    .from('answer_submissions')
    .insert({
      attempt_id: attemptId,
      student_id: userId,
      idempotency_key: idempotencyKey,
      answer_text: finalAnswerText,
      voice_transcript: voiceTranscript?.trim() || null,
      student_confidence: safeConfidence,
      is_timeout_submission: effectiveTimeout,
      submitted_at: new Date().toISOString(),
    })
    .select('id')
    .single();

  if (subErr || !subRow) {
    return {
      statusCode: 500,
      body: { ok: false, error: subErr?.message ?? 'Failed to save answer submission.' },
    };
  }

  await admin.from('answer_evaluations').insert({
    submission_id: subRow.id,
    classification: ev.classification,
    score: ev.score,
    max_score: ev.maxScore,
    rubric_evidence_json: {
      matchedConcepts: ev.matchedConcepts,
      missingConcepts: ev.missingConcepts,
      evidenceSummary: ev.evidenceSummary,
    },
    feedback_text: ev.feedbackText,
    uncertainty_flag: ev.uncertaintyFlag,
  });

  await admin.from('session_events').insert({
    session_id: sessionId,
    actor_id: userId,
    event_type: effectiveTimeout ? 'ATTEMPT_TIMED_OUT_EVALUATED' : 'ATTEMPT_EVALUATED',
    payload_json: {
      attempt_id: attemptId,
      classification: ev.classification,
      score: ev.score,
      max_score: ev.maxScore,
      should_followup: ev.shouldFollowUp,
      next_difficulty: ev.nextDifficulty,
    },
  });

  // Decide next attempt (Follow-up vs Next Main Question vs Completed)
  const nextAttemptIndex = Number(attempt.attempt_index) + 1;
  const safeDuration = Math.max(20, Math.min(600, secondsPerQuestion));

  if (ev.shouldFollowUp && ev.followUpPrompt && followUpsRemaining > 0) {
    const now = Date.now();
    await admin.from('question_attempts').insert({
      session_id: sessionId,
      question_version_id: attempt.question_version_id,
      assignment_id: attempt.assignment_id,
      attempt_index: nextAttemptIndex,
      is_followup: true,
      parent_attempt_id: rootAttemptId,
      followup_prompt: ev.followUpPrompt,
      target_difficulty: ev.nextDifficulty,
      presented_at: new Date(now).toISOString(),
      deadline_at: new Date(now + safeDuration * 1000).toISOString(),
      duration_seconds: safeDuration,
    });

    await admin
      .from('viva_sessions')
      .update({ status: 'QUESTION_PRESENTED', current_difficulty: ev.nextDifficulty })
      .eq('id', sessionId);
  } else if (sess.campaign_id && campaignObj) {
    // Advance to next unattempted campaign question_assignment cleanly
    const usedAssignmentIds = new Set(
      (allAttempts ?? [])
        .map((a) => a.assignment_id)
        .filter((id): id is string => Boolean(id)),
    );
    const { data: campAssignments } = await admin
      .from('question_assignments')
      .select('*')
      .eq('campaign_id', sess.campaign_id)
      .eq('student_id', userId)
      .order('order_index', { ascending: true });

    const nextAsg = (campAssignments ?? []).find((a) => !usedAssignmentIds.has(a.id));
    if (nextAsg) {
      const now = Date.now();
      await admin.from('question_attempts').insert({
        session_id: sessionId,
        question_version_id: nextAsg.question_version_id,
        assignment_id: nextAsg.id,
        attempt_index: nextAttemptIndex,
        is_followup: false,
        target_difficulty: ev.nextDifficulty,
        presented_at: new Date(now).toISOString(),
        deadline_at: new Date(now + safeDuration * 1000).toISOString(),
        duration_seconds: safeDuration,
      });
      await admin
        .from('question_assignments')
        .update({ presented_at: new Date(now).toISOString() })
        .eq('id', nextAsg.id);
      await admin
        .from('viva_sessions')
        .update({ status: 'QUESTION_PRESENTED', current_difficulty: ev.nextDifficulty })
        .eq('id', sessionId);
    } else {
      await admin
        .from('viva_sessions')
        .update({
          status: 'COMPLETED',
          ended_at: new Date().toISOString(),
          current_difficulty: ev.nextDifficulty,
        })
        .eq('id', sessionId);
      await admin
        .from('enrollments')
        .update({ status: 'completed' })
        .eq('campaign_id', sess.campaign_id)
        .eq('student_id', userId);
      await admin.from('session_events').insert({
        session_id: sessionId,
        actor_id: userId,
        event_type: 'SESSION_COMPLETED',
        payload_json: {},
      });
    }
  } else {
    // Practice / Individual Viva: advance through config_json.questionQueue
    const queue = Array.isArray(configJson.questionQueue) ? configJson.questionQueue : [];
    const usedMainVersionIds = new Set(
      (allAttempts ?? [])
        .filter((a) => !a.is_followup)
        .map((a) => a.question_version_id),
    );
    const nextPracticeItem = queue.find((item) => !usedMainVersionIds.has(item.questionVersionId));

    if (nextPracticeItem) {
      const now = Date.now();
      await admin.from('question_attempts').insert({
        session_id: sessionId,
        question_version_id: nextPracticeItem.questionVersionId,
        attempt_index: nextAttemptIndex,
        is_followup: false,
        target_difficulty: ev.nextDifficulty,
        presented_at: new Date(now).toISOString(),
        deadline_at: new Date(now + safeDuration * 1000).toISOString(),
        duration_seconds: safeDuration,
      });
      await admin
        .from('viva_sessions')
        .update({ status: 'QUESTION_PRESENTED', current_difficulty: ev.nextDifficulty })
        .eq('id', sessionId);
    } else {
      await admin
        .from('viva_sessions')
        .update({
          status: 'COMPLETED',
          ended_at: new Date().toISOString(),
          current_difficulty: ev.nextDifficulty,
        })
        .eq('id', sessionId);
      await admin.from('session_events').insert({
        session_id: sessionId,
        actor_id: userId,
        event_type: 'SESSION_COMPLETED',
        payload_json: {},
      });
    }
  }

  const snapshot = await buildSafeSessionSnapshot(admin, sessionId, totalMainQuestions);
  return {
    statusCode: 200,
    body: {
      ok: true,
      kind: 'evaluated',
      duplicate: false,
      timedOutRecorded: effectiveTimeout,
      evaluation: {
        classification: ev.classification,
        score: ev.score,
        maxScore: ev.maxScore,
        feedbackText: ev.feedbackText,
        rubricEvidence: {
          matchedConcepts: ev.matchedConcepts,
          missingConcepts: ev.missingConcepts,
          evidenceSummary: ev.evidenceSummary,
        },
        uncertaintyFlag: ev.uncertaintyFlag,
        shouldFollowUp: ev.shouldFollowUp,
        nextDifficulty: ev.nextDifficulty,
      },
      snapshot,
    },
  };
}
