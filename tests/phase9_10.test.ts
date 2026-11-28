import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildPdfBlobArrayBuffer } from '../src/features/reports/pdfReportExporter';
import {
  formatNotificationText,
  sanitizeNotificationPayload,
  type NotificationItem,
} from '../src/services/notificationsRepository';
import {
  isDisplayCaptureSupported,
  MAX_RECORDING_BYTES,
} from '../src/features/recording/useScreenRecorder';
import type { SessionReportPayload } from '../src/services/reportsRepository';

const sqlPath = path.resolve(
  'supabase/migrations/202611250007_phases9_10_13_realtime_recordings_notify_dif.sql',
);
const sqlText = fs.readFileSync(sqlPath, 'utf8');

test('Phase 10 DASH-01: buildPdfBlobArrayBuffer produces valid %PDF- binary and excludes private rubrics', () => {
  const sampleReport: SessionReportPayload = {
    generatedAtIso: '2026-11-26T10:00:00.000Z',
    session: {
      id: '11111111-2222-3333-4444-555555555555',
      campaignId: '22222222-2222-3333-4444-555555555555',
      campaignTitle: 'Midterm Oral Viva',
      courseId: '33333333-2222-3333-4444-555555555555',
      courseCode: 'CSE4101',
      courseTitleEn: 'Artificial Intelligence',
      courseTitleBn: 'কৃত্রিম বুদ্ধিমত্তা',
      mode: 'exam',
      modality: 'text_and_voice',
      preset: 'mock_viva',
      status: 'COMPLETED',
      currentDifficulty: 'normal',
      startedAt: '2026-11-26T09:50:00.000Z',
      endedAt: '2026-11-26T10:00:00.000Z',
      integrityStrikes: 0,
      integrityMaxStrikes: 3,
      retakeCount: 0,
      falsePositiveProtectedEvents: 1,
    },
    student: {
      id: '44444444-2222-3333-4444-555555555555',
      fullName: 'Nadia Rahman',
      studentIdNumber: '2021-1-60-014',
      department: 'CSE',
    },
    attempts: [
      {
        attemptId: '99999999-bbbb-cccc-dddd-eeeeeeeeeeee',
        submissionId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
        attemptIndex: 0,
        isFollowup: false,
        targetDifficulty: 'normal',
        origin: 'teacher_authored',
        versionNumber: 1,
        neverAutoTranslate: true,
        topicTitleEn: 'Informed Search',
        topicTitleBn: 'ইনফর্মড সার্চ',
        studentVisiblePrompt: 'Explain why A* requires an admissible heuristic for tree search optimality.',
        answerText: 'An admissible heuristic never overestimates the true cost to the goal.',
        voiceTranscript: null,
        feedbackText: 'Accurate explanation of admissibility and optimality preservation.',
        evaluationId: 'eeeeeeee-bbbb-cccc-dddd-eeeeeeeeeeee',
        score: 4.5,
        maxScore: 5,
        classification: 'STRONG',
        matchedConcepts: ['admissibility', 'never overestimates'],
        missingConcepts: ['f(n) = g(n) + h(n)'],
        evidenceSummary: 'Matched core admissibility requirement.',
        uncertaintyFlag: false,
        studentConfidence: 4,
        submittedAt: '2026-11-26T09:58:00.000Z',
        isTimeoutSubmission: false,
        appealId: null,
        appealStatus: null,
        appealAdjustedScore: null,
        appealReviewerNotes: null,
      },
    ],
  };

  const buffer = buildPdfBlobArrayBuffer(sampleReport);
  const bytes = new Uint8Array(buffer);
  const header = String.fromCharCode(...bytes.slice(0, 5));
  const rawPdfText = Buffer.from(bytes).toString('latin1');

  assert.equal(header, '%PDF-');
  assert.ok(bytes.byteLength > 800, 'Expected substantial non-empty PDF output');
  assert.ok(rawPdfText.includes('CSE4101'));
  assert.ok(rawPdfText.includes('Nadia Rahman'));
  assert.equal(rawPdfText.includes('marking_rubric'), false);
  assert.equal(rawPdfText.includes('reference_answer'), false);
});

test('Phase 10 NOTIFY-01: sanitizeNotificationPayload strips sensitive rubric/URL keys and localizes EN/BN', () => {
  const sanitized = sanitizeNotificationPayload({
    campaignTitle: 'AI Final',
    strikes: 3,
    reference_answer: 'SECRET ANSWER',
    marking_rubric: 'SECRET RUBRIC',
    signed_url: 'https://private.example/signed',
    answer_text: 'PRIVATE ANSWER',
  });

  assert.equal(sanitized.campaignTitle, 'AI Final');
  assert.equal(sanitized.strikes, 3);
  assert.equal('reference_answer' in sanitized, false);
  assert.equal('marking_rubric' in sanitized, false);
  assert.equal('signed_url' in sanitized, false);
  assert.equal('answer_text' in sanitized, false);

  const item: NotificationItem = {
    id: 'n1',
    recipientId: 'u1',
    eventType: 'RETAKE_UNLOCKED',
    titleKey: 'RETAKE_UNLOCKED',
    payload: { campaignTitle: 'AI Final', retakeCount: 1 },
    resourceType: 'viva_sessions',
    resourceId: 's1',
    dedupeKey: 'retake:s1:1',
    readAt: null,
    createdAt: '2026-11-26T10:00:00.000Z',
  };

  const en = formatNotificationText(item, 'en');
  const bn = formatNotificationText(item, 'bn');
  assert.match(en.title, /Retake Approved/i);
  assert.match(bn.title, /রিটেক অনুমোদিত/);
});

test('Phase 9 RECORD-01: screen recording enforces 50MB ceiling and SSR-safe capability check', () => {
  assert.equal(MAX_RECORDING_BYTES, 50 * 1024 * 1024);
  // In Node test runner navigator.mediaDevices is undefined -> must return false cleanly without throwing
  assert.equal(isDisplayCaptureSupported(), false);
});

test('Phase 9 & 10 SQL migration enforces search_path, structured POV kind, consent timestamp & dedupe_key', () => {
  assert.match(sqlText, /'pov_kind',\s*'structured_session_state'/);
  assert.match(sqlText, /p_consent_granted_at IS NULL/);
  assert.match(sqlText, /ON CONFLICT \(dedupe_key\) DO NOTHING/);
  assert.match(sqlText, /SET search_path = public, pg_temp/);
  assert.match(sqlText, /'reference_answer'\s*-\s*'marking_rubric'/);
  assert.match(sqlText, /REVOKE ALL ON FUNCTION public\.get_live_campaign_monitoring_roster/);
  assert.match(sqlText, /REVOKE ALL ON FUNCTION public\.get_student_session_pov/);
  assert.match(sqlText, /REVOKE ALL ON FUNCTION public\.register_session_recording/);
  assert.match(sqlText, /REVOKE ALL ON FUNCTION public\.get_session_report_data/);
});
