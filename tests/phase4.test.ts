import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
import {
  buildCampaignJoinUrl,
  canTransitionCampaignStatus,
  extractCampaignToken,
  validateCampaignDraft,
} from '../src/domain/campaigns/campaignPolicy.ts';

const PHASE4_MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/202611250003_phase4_campaigns_join_enrollment.sql',
);
const phase4Sql = fs.readFileSync(PHASE4_MIGRATION_PATH, 'utf8');

test('extractCampaignToken parses raw tokens, HTTPS /join/:token URLs, and query links safely', () => {
  assert.equal(extractCampaignToken('cmp-ab12cd34ef56'), 'CMP-AB12CD34EF56');
  assert.equal(
    extractCampaignToken('https://viva.example.edu/join/cmp-99aa88bb'),
    'CMP-99AA88BB',
  );
  assert.equal(
    extractCampaignToken('https://viva.example.edu/?campaign=CMP_2026_MID'),
    'CMP_2026_MID',
  );
  assert.equal(extractCampaignToken('/join/CMP-778899'), 'CMP-778899');
  assert.equal(extractCampaignToken('ab'), null);
  assert.equal(extractCampaignToken('javascript:alert(1)'), null);
  assert.equal(
    buildCampaignJoinUrl('https://viva.example.edu/', 'CMP-1234ABCD'),
    'https://viva.example.edu/join/CMP-1234ABCD',
  );
});

test('Campaign lifecycle transition matrix blocks invalid terminal jumps', () => {
  assert.equal(canTransitionCampaignStatus('draft', 'published'), true);
  assert.equal(canTransitionCampaignStatus('published', 'active'), true);
  assert.equal(canTransitionCampaignStatus('active', 'paused'), true);
  assert.equal(canTransitionCampaignStatus('paused', 'active'), true);
  assert.equal(canTransitionCampaignStatus('revoked', 'active'), false);
  assert.equal(canTransitionCampaignStatus('expired', 'published'), false);
  assert.equal(canTransitionCampaignStatus('closed', 'active'), false);
});

test('validateCampaignDraft enforces required fields, ranges, and deadline <= expiry', () => {
  const invalid = validateCampaignDraft({
    courseId: '',
    title: 'AI',
    mainQuestionCount: 0,
    maxFollowupsPerQuestion: 9,
    secondsPerQuestion: 10,
    maxParticipants: 0,
    allowedSources: [],
    difficulty: 'normal',
    language: 'en',
    modality: 'text_and_voice',
    registrationDeadline: '2026-12-10T10:00:00Z',
    expiresAt: '2026-12-01T10:00:00Z',
  });
  assert.ok(invalid.includes('course_required'));
  assert.ok(invalid.includes('title_min_3'));
  assert.ok(invalid.includes('main_count_range'));
  assert.ok(invalid.includes('followups_range'));
  assert.ok(invalid.includes('timer_range'));
  assert.ok(invalid.includes('participants_min_1'));
  assert.ok(invalid.includes('sources_required'));
  assert.ok(invalid.includes('deadline_after_expiry'));

  const valid = validateCampaignDraft({
    courseId: 'c1',
    title: 'CSE 4101 Midterm Viva',
    mainQuestionCount: 5,
    maxFollowupsPerQuestion: 2,
    secondsPerQuestion: 120,
    maxParticipants: 30,
    allowedSources: ['teacher_authored', 'course_material_ai'],
    difficulty: 'normal',
    language: 'en',
    modality: 'text_and_voice',
    registrationDeadline: '2026-12-01T10:00:00Z',
    expiresAt: '2026-12-10T10:00:00Z',
  });
  assert.deepEqual(valid, []);
});

test('QR code generator produces valid inline PNG data URL for HTTPS /join/:token links', async () => {
  const joinUrl = buildCampaignJoinUrl('https://viva.example.edu', 'CMP-A1B2C3D4E5F6');
  const dataUrl = await QRCode.toDataURL(joinUrl, { width: 160 });
  assert.ok(dataUrl.startsWith('data:image/png;base64,'));
});

test('Phase 4 SQL migration enforces RLS on pinned questions, capacity/deadline checks, and locked search_path', () => {
  assert.ok(
    phase4Sql.includes('ALTER TABLE public.campaign_pinned_questions ENABLE ROW LEVEL SECURITY;'),
    'campaign_pinned_questions must enable RLS',
  );
  assert.ok(
    phase4Sql.includes('CREATE POLICY "campaign_pins_owner_or_admin_only"'),
    'Pinned questions must be restricted to campaign owner and admin',
  );
  assert.ok(
    phase4Sql.includes('max_participants') && phase4Sql.includes('registration_deadline'),
    'Enrollment RPC must enforce max_participants and registration_deadline',
  );

  const fnBlocks = phase4Sql
    .split('CREATE OR REPLACE FUNCTION ')
    .slice(1)
    .filter((b) => b.includes('SECURITY DEFINER'));
  assert.ok(fnBlocks.length >= 4, 'Expected Phase 4 SECURITY DEFINER RPC functions');
  for (const block of fnBlocks) {
    assert.ok(
      /SET search_path = public,\s*(extensions,\s*)?pg_temp/.test(block),
      'Every Phase 4 SECURITY DEFINER function must lock search_path',
    );
  }
});
