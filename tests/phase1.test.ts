import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canResumeSession,
  canTransitionSessionState,
  clampScore,
  computePoolDemand,
  transitionSessionState,
  validateVivaConfig,
} from '../src/domain/viva/sessionStateMachine.ts';
import { createInitialPeasBelief, executePeasStep } from '../src/domain/peas/peasEngine.ts';
import { TRANSLATIONS } from '../src/i18n/translations.ts';

test('Session state machine allows valid lifecycle transitions and blocks invalid ones', () => {
  assert.equal(canTransitionSessionState('LOBBY', 'QUESTION_PRESENTED'), true);
  assert.equal(canTransitionSessionState('COMPLETED', 'ANSWERING'), false);
  assert.equal(transitionSessionState('ANSWERING', 'EVALUATING'), 'EVALUATING');
  assert.throws(() => transitionSessionState('COMPLETED', 'LOBBY'));
});

test('clampScore enforces 0 <= score <= maxScore deterministically', () => {
  assert.equal(clampScore(12, 10), 10);
  assert.equal(clampScore(-3, 10), 0);
  assert.equal(clampScore(4.567, 10), 4.57);
  assert.equal(clampScore(Number.NaN, 10), 0);
});

test('Server deadline resume policy blocks expired or terminated sessions', () => {
  const now = 200_000;
  assert.equal(canResumeSession('ANSWERING', now, 250_000, false), true);
  assert.equal(canResumeSession('ANSWERING', now, 150_000, false), false);
  assert.equal(canResumeSession('ANSWERING', now, 150_000, true), true);
  assert.equal(canResumeSession('TERMINATED', now, 250_000, true), false);
  assert.equal(canResumeSession('TIMED_OUT', now, 250_000, true), false);
});

test('Pool capacity calculation counts pinned + random + follow-up demand accurately', () => {
  const ok = computePoolDemand({
    participantCount: 30,
    mainQuestionsPerStudent: 5,
    maxFollowUpsPerStudent: 1,
    pinnedQuestionCount: 10,
    eligibleApprovedPoolSize: 180,
  });
  assert.equal(ok.totalUniqueDemand, 180);
  assert.equal(ok.canPublish, true);
  assert.equal(ok.shortfall, 0);

  const insufficient = computePoolDemand({
    participantCount: 30,
    mainQuestionsPerStudent: 5,
    maxFollowUpsPerStudent: 0,
    pinnedQuestionCount: 0,
    eligibleApprovedPoolSize: 10,
  });
  assert.equal(insufficient.canPublish, false);
  assert.equal(insufficient.shortfall, 140);

  const overPinned = computePoolDemand({
    participantCount: 1,
    mainQuestionsPerStudent: 3,
    maxFollowUpsPerStudent: 0,
    pinnedQuestionCount: 4,
    eligibleApprovedPoolSize: 20,
  });
  assert.equal(overPinned.canPublish, false);
});

test('PEAS engine enforces online-only block, exam hint protection, and TQ-01 verbatim repeat', () => {
  const belief = createInitialPeasBelief('sess-1', 5, true);

  const offlineRes = executePeasStep(belief, {
    studentInputText: 'A* uses f = g + h',
    inputSource: 'text',
    intentSignal: 'ANSWER',
    mode: 'exam',
    remainingSeconds: 60,
    isOnline: false,
    visibilityState: 'visible',
    followUpsUsed: 0,
    maxFollowUps: 2,
    currentDifficulty: 'normal',
    allowedDifficultyRange: ['normal'],
  });
  assert.equal(offlineRes.record.selectedAction, 'BLOCK_OFFLINE');
  assert.equal(offlineRes.nextBelief.status, 'INTERRUPTED');

  const repeatRes = executePeasStep(belief, {
    studentInputText: 'please repeat',
    inputSource: 'text',
    intentSignal: 'REPEAT',
    mode: 'exam',
    remainingSeconds: 60,
    isOnline: true,
    visibilityState: 'visible',
    followUpsUsed: 0,
    maxFollowUps: 2,
    currentDifficulty: 'normal',
    allowedDifficultyRange: ['normal'],
  });
  assert.equal(repeatRes.record.selectedAction, 'REPEAT_VERBATIM_QUESTION');
  assert.equal(repeatRes.nextBelief.status, 'ANSWERING');

  const examHintRes = executePeasStep(belief, {
    studentInputText: 'give me a hint',
    inputSource: 'text',
    intentSignal: 'HINT',
    mode: 'exam',
    remainingSeconds: 60,
    isOnline: true,
    visibilityState: 'visible',
    followUpsUsed: 0,
    maxFollowUps: 2,
    currentDifficulty: 'normal',
    allowedDifficultyRange: ['normal'],
  });
  assert.equal(examHintRes.record.selectedAction, 'PROVIDE_SAFE_CLARIFICATION');
  assert.equal(examHintRes.record.performanceTelemetry.preventedHintLeakInExam, true);
});

test('Bilingual EN and BN translation dictionaries have 100% key parity and non-empty strings', () => {
  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  const bnKeys = Object.keys(TRANSLATIONS.bn).sort();
  assert.deepEqual(enKeys, bnKeys);
  for (const key of enKeys) {
    assert.ok(TRANSLATIONS.en[key as keyof typeof TRANSLATIONS.en].trim().length > 0);
    assert.ok(TRANSLATIONS.bn[key as keyof typeof TRANSLATIONS.bn].trim().length > 0);
  }
});

test('Individual Viva configuration validator rejects empty topics or sources', () => {
  const invalid = validateVivaConfig({
    preset: 'topic_practice',
    courseId: 'cse-ai',
    selectedTopicIds: [],
    mode: 'practice',
    modality: 'text_and_voice',
    difficulty: 'normal',
    questionCount: 5,
    secondsPerQuestion: 120,
    enabledSources: [],
    language: 'en',
  });
  assert.deepEqual(invalid, ['topics_required', 'source_required']);
});
