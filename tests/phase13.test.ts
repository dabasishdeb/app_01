import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { computeBlueprintAudit } from '../src/features/blueprint-audit/blueprintAudit';
import { validateAppealScoreBounds } from '../src/services/appealsRepository';
import {
  computeConceptMasteryByMode,
  extractRecurringMisconceptions,
  type SessionAttemptWithMeta,
} from '../src/features/mastery/conceptMastery';
import {
  getPedagogyInstruction,
  VIVA_MODE_DESCRIPTORS,
} from '../src/features/viva/modes/vivaModePresets';
import { VIVA_PRESETS } from '../src/domain/viva/sessionStateMachine';
import { computeConfidenceCalibration } from '../src/features/confidence/confidenceCalibration';
import type { QuestionBankItem } from '../src/services/questionBankRepository';
import type { TopicRecord } from '../src/services/vaultRepository';

test('Phase 13 DIF-06: computeBlueprintAudit flags blind-spot topics and balanced depth accurately', () => {
  const topics: TopicRecord[] = [
    { id: 't1', courseId: 'c1', slug: 'search', titleEn: 'Search', titleBn: 'সার্চ' },
    { id: 't2', courseId: 'c1', slug: 'logic', titleEn: 'Logic', titleBn: 'লজিক' },
  ];
  const makeQ = (id: string, topicId: string, difficulty: 'easy' | 'normal' | 'hard', status: 'approved' | 'draft'): QuestionBankItem => ({
    id,
    courseId: 'c1',
    topicId,
    origin: 'teacher_authored',
    difficulty,
    language: 'en',
    currentVersion: 1,
    approvalStatus: status,
    isArchived: false,
    createdAt: '',
    activeVersionId: `${id}-v1`,
    studentVisiblePrompt: 'Prompt',
    neverAutoTranslate: true,
    maxMarks: 5,
    recommendedSeconds: 120,
    generationModel: null,
    referenceAnswer: 'Ref',
    expectedConcepts: ['a'],
    markingRubric: 'Rubric',
    followUpGuidance: null,
    examinerNotes: null,
    sourceCitations: [],
  });

  const questions = [
    makeQ('q1', 't1', 'easy', 'approved'),
    makeQ('q2', 't1', 'normal', 'approved'),
    makeQ('q3', 't1', 'hard', 'approved'),
    makeQ('q4', 't2', 'normal', 'draft'), // no approved questions -> gap!
  ];

  const audit = computeBlueprintAudit('c1', topics, questions);
  assert.equal(audit.totalTopics, 2);
  assert.equal(audit.coveredTopics, 1);
  assert.equal(audit.gapTopics, 1);
  assert.equal(audit.totalApproved, 3);
  assert.equal(audit.totalDrafts, 1);
  assert.equal(audit.cells[0].coverageHealth, 'strong');
  assert.equal(audit.cells[1].coverageHealth, 'missing_approved');
});

test('Phase 13 DIF-07: validateAppealScoreBounds rejects out-of-range/NaN and accepts [0, maxScore]', () => {
  assert.equal(validateAppealScoreBounds(3.5, 5), true);
  assert.equal(validateAppealScoreBounds(0, 5), true);
  assert.equal(validateAppealScoreBounds(5, 5), true);
  assert.equal(validateAppealScoreBounds(-0.1, 5), false);
  assert.equal(validateAppealScoreBounds(5.1, 5), false);
  assert.equal(validateAppealScoreBounds(Number.NaN, 5), false);
});

test('Phase 13 DIF-02 & DIF-03: Mastery separates Exam vs Practice, guards n<2, and ranks misconceptions', () => {
  const makeAttempt = (
    id: string,
    matchedConcepts: string[],
    missingConcepts: string[],
    submittedAt: string,
    score: number,
  ) => ({
    attemptId: `att-${id}`,
    submissionId: id,
    attemptIndex: 0,
    isFollowup: false,
    targetDifficulty: 'normal',
    origin: 'teacher_authored',
    versionNumber: 1,
    neverAutoTranslate: true,
    topicTitleEn: 'Search',
    topicTitleBn: 'সার্চ',
    studentVisiblePrompt: `Prompt ${id}`,
    answerText: `Answer ${id}`,
    voiceTranscript: null,
    feedbackText: `Feedback ${id}`,
    evaluationId: `eval-${id}`,
    score,
    maxScore: 5,
    classification: score >= 4 ? 'STRONG' : 'PARTIAL',
    matchedConcepts,
    missingConcepts,
    evidenceSummary: 'Evidence',
    uncertaintyFlag: false,
    studentConfidence: 4,
    submittedAt,
    isTimeoutSubmission: false,
    appealId: null,
    appealStatus: null,
    appealAdjustedScore: null,
    appealReviewerNotes: null,
  });

  const entries: SessionAttemptWithMeta[] = [
    {
      courseId: 'c1',
      courseCode: 'CSE4101',
      mode: 'exam',
      attempt: makeAttempt(
        's1',
        ['Admissibility', 'UniqueRareConcept'],
        ['Consistency'],
        '2026-11-26T08:00:00.000Z',
        4,
      ),
    },
    {
      courseId: 'c1',
      courseCode: 'CSE4101',
      mode: 'exam',
      attempt: makeAttempt(
        's2',
        ['Admissibility'],
        ['Consistency'],
        '2026-11-26T09:00:00.000Z',
        3,
      ),
    },
    {
      courseId: 'c1',
      courseCode: 'CSE4101',
      mode: 'practice',
      attempt: makeAttempt(
        's3',
        ['Consistency'],
        [],
        '2026-11-26T10:00:00.000Z',
        5,
      ),
    },
  ];

  const examNodes = computeConceptMasteryByMode(entries, 'exam');
  const practiceNodes = computeConceptMasteryByMode(entries, 'practice');

  const examAdm = examNodes.find((n) => n.concept === 'Admissibility');
  const examRare = examNodes.find((n) => n.concept === 'UniqueRareConcept');
  const examCons = examNodes.find((n) => n.concept === 'Consistency');
  const practiceCons = practiceNodes.find((n) => n.concept === 'Consistency');

  assert.equal(examAdm?.status, 'mastered');
  assert.equal(examRare?.status, 'insufficient_evidence'); // n=1 < 2 guard!
  assert.equal(examCons?.status, 'needs_review'); // 0/2 in exam despite practice match!
  assert.equal(practiceCons?.matchedCount, 1);

  const gaps = extractRecurringMisconceptions(entries);
  assert.equal(gaps[0].concept, 'Consistency');
  assert.equal(gaps[0].missCount, 2);
});

test('Phase 13 DIF-04: VIVA_PRESETS and VIVA_MODE_DESCRIPTORS support teach_back & real_world_transfer', () => {
  assert.ok(VIVA_PRESETS.teach_back);
  assert.ok(VIVA_PRESETS.real_world_transfer);
  assert.equal(VIVA_MODE_DESCRIPTORS.teach_back.isDifferentiatorMode, true);
  assert.equal(VIVA_MODE_DESCRIPTORS.real_world_transfer.isDifferentiatorMode, true);
  assert.match(getPedagogyInstruction('teach_back'), /TEACH-BACK MODE/);
  assert.match(getPedagogyInstruction('real_world_transfer'), /REAL-WORLD TRANSFER MODE/);
});

test('Phase 13 DIF-05: Confidence Calibration computes bias accurately and never enters AI grading prompt', () => {
  const over = computeConfidenceCalibration([
    { confidence: 5, score: 1, maxScore: 5 },
    { confidence: 5, score: 2, maxScore: 5 },
  ]);
  assert.equal(over.band, 'overconfident');
  assert.ok(over.calibrationBiasPercent > 15);

  const under = computeConfidenceCalibration([
    { confidence: 1, score: 5, maxScore: 5 },
    { confidence: 1, score: 4, maxScore: 5 },
  ]);
  assert.equal(under.band, 'underconfident');
  assert.ok(under.calibrationBiasPercent < -15);

  // Structural guarantee: evaluateVivaAnswerWithGemini never receives studentConfidence
  const aiEngineSource = fs.readFileSync(path.resolve('server/services/vivaAiEngine.ts'), 'utf8');
  assert.equal(aiEngineSource.includes('studentConfidence'), false);
});
