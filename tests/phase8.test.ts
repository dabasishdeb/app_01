import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  classifyBrowserIntegritySignal,
  shouldTerminateSessionFromStrikes,
} from '../src/features/integrity/integrityMonitor.ts';

test('INTEGRITY-01 false-positive protection shields brief <4s blurs, quick recoveries, and mic permission popups', () => {
  const micPrompt = classifyBrowserIntegritySignal({
    signalType: 'window_blur',
    absenceDurationMs: 6500,
    visibilityHidden: false,
    isMicPromptActive: true,
    mode: 'exam',
    requireIntegrityGuard: true,
  });
  assert.equal(micPrompt.confidence, 'ambiguous');
  assert.equal(micPrompt.strikeDelta, 0);
  assert.equal(micPrompt.falsePositiveProtected, true);
  assert.equal(micPrompt.reasonCode, 'MIC_PERMISSION_DIALOG_GRACE');

  const briefBlur = classifyBrowserIntegritySignal({
    signalType: 'window_blur',
    absenceDurationMs: 2500,
    visibilityHidden: false,
    isMicPromptActive: false,
    mode: 'exam',
    requireIntegrityGuard: true,
  });
  assert.equal(briefBlur.confidence, 'ambiguous');
  assert.equal(briefBlur.strikeDelta, 0);
  assert.equal(briefBlur.falsePositiveProtected, true);

  const briefTabRecover = classifyBrowserIntegritySignal({
    signalType: 'tab_hidden',
    absenceDurationMs: 3100,
    visibilityHidden: true,
    isMicPromptActive: false,
    mode: 'exam',
    requireIntegrityGuard: true,
  });
  assert.equal(briefTabRecover.confidence, 'ambiguous');
  assert.equal(briefTabRecover.strikeDelta, 0);
  assert.equal(briefTabRecover.falsePositiveProtected, true);
});

test('INTEGRITY-01 escalates probable (4s-12s) and confirmed (>=12s / page_hide) violations in enforced Exam mode', () => {
  const probableSwitch = classifyBrowserIntegritySignal({
    signalType: 'tab_hidden',
    absenceDurationMs: 6500,
    visibilityHidden: true,
    isMicPromptActive: false,
    mode: 'exam',
    requireIntegrityGuard: true,
  });
  assert.equal(probableSwitch.confidence, 'probable');
  assert.equal(probableSwitch.strikeDelta, 1);
  assert.equal(probableSwitch.falsePositiveProtected, false);

  const confirmedAbsence = classifyBrowserIntegritySignal({
    signalType: 'tab_hidden',
    absenceDurationMs: 14500,
    visibilityHidden: true,
    isMicPromptActive: false,
    mode: 'exam',
    requireIntegrityGuard: true,
  });
  assert.equal(confirmedAbsence.confidence, 'confirmed');
  assert.equal(confirmedAbsence.strikeDelta, 1);
  assert.equal(confirmedAbsence.falsePositiveProtected, false);

  const pageHide = classifyBrowserIntegritySignal({
    signalType: 'page_hide',
    absenceDurationMs: 1000,
    visibilityHidden: true,
    isMicPromptActive: false,
    mode: 'exam',
    requireIntegrityGuard: true,
  });
  assert.equal(pageHide.confidence, 'confirmed');
  assert.equal(pageHide.strikeDelta, 1);

  const clipboardAttempt = classifyBrowserIntegritySignal({
    signalType: 'copy_paste_attempt',
    absenceDurationMs: 0,
    visibilityHidden: false,
    isMicPromptActive: false,
    mode: 'exam',
    requireIntegrityGuard: true,
  });
  assert.equal(clipboardAttempt.confidence, 'probable');
  assert.equal(clipboardAttempt.strikeDelta, 1);
  assert.equal(clipboardAttempt.reasonCode, 'EXAM_CLIPBOARD_SHORTCUT_BLOCKED');
});

test('INTEGRITY-01 keeps Practice mode non-punitive and triggers termination strictly at max strikes', () => {
  const practiceSwitch = classifyBrowserIntegritySignal({
    signalType: 'tab_hidden',
    absenceDurationMs: 20000,
    visibilityHidden: true,
    isMicPromptActive: false,
    mode: 'practice',
    requireIntegrityGuard: true,
  });
  assert.equal(practiceSwitch.confidence, 'confirmed');
  assert.equal(practiceSwitch.strikeDelta, 0);
  assert.equal(practiceSwitch.enforced, false);

  assert.equal(shouldTerminateSessionFromStrikes(2, 3, true), false);
  assert.equal(shouldTerminateSessionFromStrikes(3, 3, true), true);
  assert.equal(shouldTerminateSessionFromStrikes(3, 3, false), false);
});

test('Phase 8 SQL migration enforces locked search_path, server-authoritative classification, role checks, and zero rubric leakage', () => {
  const sql = fs.readFileSync(
    path.resolve(
      process.cwd(),
      'supabase/migrations/202611250006_phase8_integrity_termination_retake.sql',
    ),
    'utf8',
  );

  assert.ok(sql.includes('SET search_path = public, pg_temp'));
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.record_integrity_signal'));
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.list_campaign_integrity_alerts'));
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.unlock_terminated_campaign_session'));
  assert.ok(sql.includes('v_sess.student_id <> v_uid'));
  assert.ok(sql.includes('v_camp.owner_teacher_id <> v_uid'));
  assert.ok(sql.includes('SESSION_TERMINATED_INTEGRITY'));
  assert.ok(sql.includes('TEACHER_RETAKE_UNLOCKED'));
  assert.ok(sql.includes('SESSION_RETAKE_UNLOCKED'));
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public._build_campaign_session_snapshot(uuid, int) TO service_role'));
  assert.ok(!sql.includes('question_private_rubrics'), 'Student snapshot RPC must never touch private rubrics');
});

test('Viva rooms and Teacher Monitor wire Phase 8 integrity hooks, banners, mic grace, and retake unlock console', () => {
  const campaignRoom = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/student/CampaignVivaRoom.tsx'),
    'utf8',
  );
  const practiceRoom = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/student/IndividualVivaRoom.tsx'),
    'utf8',
  );
  const teacherWs = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/teacher/TeacherAdminWorkspace.tsx'),
    'utf8',
  );

  for (const [label, src] of [
    ['CampaignVivaRoom', campaignRoom],
    ['IndividualVivaRoom', practiceRoom],
  ] as const) {
    assert.ok(src.includes('useIntegrityMonitor'), `${label} must integrate useIntegrityMonitor`);
    assert.ok(src.includes('<IntegrityGuardBanner'), `${label} must render IntegrityGuardBanner`);
    assert.ok(
      src.includes('markMicGraceWindow'),
      `${label} must grant mic-permission false-positive grace window`,
    );
    assert.ok(
      src.includes("status !== 'TERMINATED'"),
      `${label} must lock question stage and timers when session is TERMINATED`,
    );
  }

  const monitorConsole = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/monitoring/LiveMonitorPovConsole.tsx'),
    'utf8',
  );
  assert.ok(
    teacherWs.includes('IntegrityMonitorPanel') ||
      (teacherWs.includes('LiveMonitorPovConsole') && monitorConsole.includes('IntegrityMonitorPanel')),
    'Teacher workspace must render IntegrityMonitorPanel (directly or via LiveMonitorPovConsole)',
  );
});
