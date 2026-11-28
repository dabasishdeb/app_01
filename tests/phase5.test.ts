import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  applySingleUseTtsOffset,
  ConcurrentAllocationEngine,
  computeRemainingSeconds,
  computeServerClockOffsetMs,
  evaluateSubmissionGuard,
  formatCountdownMmSs,
  type BankQuestionCandidate,
} from '../src/domain/viva/allocationAndTimer';

function makePool(count: number, courseId = 'course-1'): BankQuestionCandidate[] {
  return Array.from({ length: count }, (_, idx) => ({
    questionId: `q-${idx + 1}`,
    versionId: `qv-${idx + 1}-v1`,
    versionNumber: 1,
    courseId,
    origin: idx % 2 === 0 ? 'teacher_authored' : 'course_material_ai',
    difficulty: 'normal',
    language: 'en',
    approvalStatus: 'approved',
    isArchived: false,
    studentVisiblePrompt: `Explain concept #${idx + 1} in distributed oral assessment.`,
    neverAutoTranslate: true,
    privateRubricSecret: `SECRET_RUBRIC_${idx + 1}`,
  }));
}

test('Concurrency 1: 10 parallel student allocations produce zero duplicate question_ids in campaign', async () => {
  const engine = new ConcurrentAllocationEngine(makePool(35), []);

  const results = await Promise.all(
    Array.from({ length: 10 }, (_, idx) =>
      engine.allocateForStudent({
        campaignId: 'cmp-1',
        courseId: 'course-1',
        studentId: `student-${idx + 1}`,
        mainQuestionCount: 3,
        allowedSources: ['teacher_authored', 'course_material_ai'],
      }),
    ),
  );

  assert.equal(results.length, 10);
  const allAllocated = engine.getAllAssignments('cmp-1');
  assert.equal(allAllocated.length, 30);
  const uniqueIds = new Set(allAllocated.map((a) => a.questionId));
  assert.equal(uniqueIds.size, 30);
});

test('Concurrency 2: Pinned TQ-01 questions are allocated first in priority order before random slots', async () => {
  const pool = makePool(12);
  const engine = new ConcurrentAllocationEngine(pool, [
    { campaignId: 'cmp-pin', questionId: 'q-9', orderPriority: 1 },
    { campaignId: 'cmp-pin', questionId: 'q-4', orderPriority: 0 },
  ]);

  const s1 = await engine.allocateForStudent({
    campaignId: 'cmp-pin',
    courseId: 'course-1',
    studentId: 'student-1',
    mainQuestionCount: 3,
    allowedSources: ['teacher_authored', 'course_material_ai'],
  });

  assert.equal(s1[0].questionId, 'q-4');
  assert.equal(s1[0].assignmentSource, 'teacher_pinned');
  assert.equal(s1[1].questionId, 'q-9');
  assert.equal(s1[1].assignmentSource, 'teacher_pinned');
  assert.equal(s1[2].assignmentSource, 'random');

  const s2 = await engine.allocateForStudent({
    campaignId: 'cmp-pin',
    courseId: 'course-1',
    studentId: 'student-2',
    mainQuestionCount: 3,
    allowedSources: ['teacher_authored', 'course_material_ai'],
  });

  assert.ok(!s2.some((x) => x.questionId === 'q-4' || x.questionId === 'q-9'));
});

test('Concurrency 3: Contention exhaustion rejects overflow students atomically with zero partial rows', async () => {
  const engine = new ConcurrentAllocationEngine(makePool(8), []);

  const settled = await Promise.allSettled(
    Array.from({ length: 5 }, (_, idx) =>
      engine.allocateForStudent({
        campaignId: 'cmp-cap',
        courseId: 'course-1',
        studentId: `student-${idx + 1}`,
        mainQuestionCount: 2,
        allowedSources: ['teacher_authored', 'course_material_ai'],
      }),
    ),
  );

  const fulfilled = settled.filter((r) => r.status === 'fulfilled');
  const rejected = settled.filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 4);
  assert.equal(rejected.length, 1);

  const all = engine.getAllAssignments('cmp-cap');
  assert.equal(all.length, 8);
  assert.equal(new Set(all.map((a) => a.questionId)).size, 8);
});

test('Concurrency 4: Simultaneous duplicate start calls by the same student stay idempotent', async () => {
  const engine = new ConcurrentAllocationEngine(makePool(10), []);

  const [first, second] = await Promise.all([
    engine.allocateForStudent({
      campaignId: 'cmp-dup',
      courseId: 'course-1',
      studentId: 'student-same',
      mainQuestionCount: 4,
      allowedSources: ['teacher_authored', 'course_material_ai'],
    }),
    engine.allocateForStudent({
      campaignId: 'cmp-dup',
      courseId: 'course-1',
      studentId: 'student-same',
      mainQuestionCount: 4,
      allowedSources: ['teacher_authored', 'course_material_ai'],
    }),
  ]);

  assert.deepEqual(first, second);
  assert.equal(engine.getAllAssignments('cmp-dup').length, 4);
});

test('Concurrency 5: Draft/archived/disallowed origins are skipped and versionId stays locked', async () => {
  const pool = makePool(6);
  pool[0].approvalStatus = 'draft';
  pool[1].isArchived = true;
  const engine = new ConcurrentAllocationEngine(pool, []);

  const slots = await engine.allocateForStudent({
    campaignId: 'cmp-filter',
    courseId: 'course-1',
    studentId: 'student-1',
    mainQuestionCount: 2,
    allowedSources: ['teacher_authored', 'course_material_ai'],
  });

  assert.ok(!slots.some((s) => s.questionId === 'q-1' || s.questionId === 'q-2'));
  assert.equal(slots[0].versionNumber, 1);
  assert.equal(slots[0].neverAutoTranslate, true);
});

test('TIMER-01 6: Server clock offset corrects client clock drift accurately', () => {
  const serverNowIso = '2026-11-25T12:00:00.000Z';
  const skewedClientNowMs = Date.parse('2026-11-25T12:05:00.000Z'); // client 5 min fast
  const offset = computeServerClockOffsetMs(serverNowIso, skewedClientNowMs);
  assert.equal(offset, -300_000);

  const deadlineIso = '2026-11-25T12:02:00.000Z'; // 120s left on server
  const rem = computeRemainingSeconds(deadlineIso, offset, skewedClientNowMs);
  assert.equal(rem, 120);
  assert.equal(formatCountdownMmSs(rem), '02:00');
});

test('TIMER-01 7: Single-use TTS completion offset ignores second reset attempt', () => {
  const t0 = 1_700_000_000_000;
  const first = applySingleUseTtsOffset({
    ttsCompletedAtMs: null,
    currentDeadlineMs: t0 + 120_000,
    durationSeconds: 90,
    serverNowMs: t0 + 15_000,
  });
  assert.equal(first.alreadyStarted, false);
  assert.equal(first.deadlineMs, t0 + 15_000 + 90_000);

  const second = applySingleUseTtsOffset({
    ttsCompletedAtMs: first.ttsCompletedAtMs,
    currentDeadlineMs: first.deadlineMs,
    durationSeconds: 90,
    serverNowMs: t0 + 80_000,
  });
  assert.equal(second.alreadyStarted, true);
  assert.equal(second.deadlineMs, first.deadlineMs);
});

test('TIMER-01 8: Idempotent submission replay returns duplicate=true without altering state', () => {
  const engine = new ConcurrentAllocationEngine(makePool(3), []);
  const t0 = 1_700_000_000_000;
  engine.createAttempt('att-1', 'stu-1', t0, 120);

  const first = engine.submitAttempt({
    attemptId: 'att-1',
    studentId: 'stu-1',
    idempotencyKey: 'key-111',
    answerText: 'Polymorphism enables dynamic dispatch.',
    serverNowMs: t0 + 30_000,
  });
  assert.equal(first.duplicate, false);
  assert.equal(first.isTimeout, false);

  const replay = engine.submitAttempt({
    attemptId: 'att-1',
    studentId: 'stu-1',
    idempotencyKey: 'key-111',
    answerText: 'Polymorphism enables dynamic dispatch.',
    serverNowMs: t0 + 35_000,
  });
  assert.equal(replay.duplicate, true);
});

test('TIMER-01 9: Different idempotency key on already-submitted attempt is rejected', () => {
  const engine = new ConcurrentAllocationEngine(makePool(3), []);
  const t0 = 1_700_000_000_000;
  engine.createAttempt('att-2', 'stu-1', t0, 120);

  engine.submitAttempt({
    attemptId: 'att-2',
    studentId: 'stu-1',
    idempotencyKey: 'key-aaa',
    answerText: 'Initial answer',
    serverNowMs: t0 + 10_000,
  });

  assert.throws(() => {
    engine.submitAttempt({
      attemptId: 'att-2',
      studentId: 'stu-1',
      idempotencyKey: 'key-bbb',
      answerText: 'Overwrite attempt',
      serverNowMs: t0 + 20_000,
    });
  }, /already submitted/i);
});

test('TIMER-01 10: Concurrent race submissions on same attempt allow only one accepted write', async () => {
  const engine = new ConcurrentAllocationEngine(makePool(3), []);
  const t0 = 1_700_000_000_000;
  engine.createAttempt('att-race', 'stu-1', t0, 120);

  const results = await Promise.allSettled([
    Promise.resolve().then(() =>
      engine.submitAttempt({
        attemptId: 'att-race',
        studentId: 'stu-1',
        idempotencyKey: 'race-1',
        answerText: 'First write',
        serverNowMs: t0 + 5_000,
      }),
    ),
    Promise.resolve().then(() =>
      engine.submitAttempt({
        attemptId: 'att-race',
        studentId: 'stu-1',
        idempotencyKey: 'race-2',
        answerText: 'Second write',
        serverNowMs: t0 + 5_001,
      }),
    ),
  ]);

  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(results.filter((r) => r.status === 'rejected').length, 1);
});

test('TIMER-01 11: Expired server deadline forces timeout classification even on late submission', () => {
  const guard = evaluateSubmissionGuard({
    attemptAlreadySubmitted: false,
    existingIdempotencyKey: null,
    incomingIdempotencyKey: 'late-key',
    serverNowMs: 1_700_000_125_000,
    deadlineMs: 1_700_000_120_000, // 5s past deadline (> 2s grace)
  });
  assert.equal(guard.action, 'accept_as_timeout');
});

test('Phase 5 SQL migration enforces advisory locks, unique attempt submission, locked search_path, and rubric isolation', () => {
  const sql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/202611250004_phase5_allocation_timers_rls.sql'),
    'utf8',
  );

  assert.ok(sql.includes('pg_advisory_xact_lock'));
  assert.ok(sql.includes('FOR UPDATE OF q SKIP LOCKED'));
  assert.ok(sql.includes('UNIQUE (attempt_id)'));
  assert.ok(sql.includes('tts_completed_at IS NOT NULL'));
  assert.ok(!sql.includes('question_private_rubrics'));
  assert.ok(!sql.includes('reference_answer'));
  assert.ok(!sql.includes('marking_rubric'));

  const definerBlocks = sql.split(/SECURITY DEFINER/gi).slice(1);
  assert.equal(definerBlocks.length, 5);
  for (const block of definerBlocks) {
    assert.ok(
      /SET search_path = public(?:, extensions)?, pg_temp/i.test(block.slice(0, 220)),
      'Every SECURITY DEFINER function must lock search_path',
    );
  }
});
