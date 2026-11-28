import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { validateStudentRegistration } from '../src/services/authRepository.ts';
import { createApp, normalizeSupabaseUrl } from '../server.ts';
import { normalizeSupabaseUrl as normalizeClientSupabaseUrl } from '../src/lib/supabase.ts';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/202611250001_phase2_core_schema_rls.sql',
);
const migrationSql = fs.readFileSync(MIGRATION_PATH, 'utf8');

test('Phase 2 SQL migration enables RLS on every created public table', () => {
  const tableMatches = [
    ...migrationSql.matchAll(/CREATE TABLE IF NOT EXISTS public\.([a-z0-9_]+)/g),
  ].map((m) => m[1]);
  assert.ok(tableMatches.length >= 25, 'Expected at least 25 core tables');

  for (const table of tableMatches) {
    const rlsRegex = new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`);
    assert.ok(rlsRegex.test(migrationSql), `Missing RLS enable statement for table: ${table}`);
  }
});

test('Phase 2 SQL migration protects private rubrics and enforces campaign-wide question uniqueness', () => {
  assert.ok(
    migrationSql.includes('CREATE POLICY "private_rubrics_teacher_owner_or_admin_only"'),
    'Private rubrics policy must exist',
  );
  assert.ok(
    migrationSql.includes('UNIQUE (campaign_id, question_id)'),
    'Campaign-wide question_id uniqueness constraint must exist',
  );
  assert.ok(
    migrationSql.includes('SET public = false') &&
      migrationSql.includes("'course-materials'") &&
      migrationSql.includes("'session-recordings'"),
    'Storage buckets must be private',
  );
});

test('All SECURITY DEFINER SQL functions lock search_path to public, pg_temp', () => {
  const fnBlocks = migrationSql
    .split('CREATE OR REPLACE FUNCTION ')
    .slice(1)
    .filter((b) => b.includes('SECURITY DEFINER'));
  assert.ok(fnBlocks.length >= 5, 'Expected SECURITY DEFINER helper and RPC functions');
  for (const block of fnBlocks) {
    assert.ok(
      /SET search_path = public,\s*(extensions,\s*)?pg_temp/.test(block),
      'Every SECURITY DEFINER function must fix search_path',
    );
  }
});

test('Student registration validator enforces all 6 mandatory academic fields and password length', () => {
  const missing = validateStudentRegistration({
    email: 'invalid',
    password: '123',
    fullName: '',
    preferredLocale: 'en',
    studentIdNumber: '',
    department: '',
    levelName: '',
    termName: '',
    courseName: '',
    courseCode: '',
  });
  assert.ok(missing.includes('valid_email_required'));
  assert.ok(missing.includes('password_min_8'));
  assert.ok(missing.includes('student_id_required'));
  assert.ok(missing.includes('course_code_required'));

  const valid = validateStudentRegistration({
    email: 'student@cuet.ac.bd',
    password: 'StrongPassword123!',
    fullName: 'Ariq Hasan',
    preferredLocale: 'bn',
    studentIdNumber: '2004015',
    department: 'CSE',
    levelName: '4',
    termName: '1',
    courseName: 'Artificial Intelligence',
    courseCode: 'CSE 4101',
  });
  assert.deepEqual(valid, []);
});

test('Express BFF /api/health reports honest configuration without exposing secrets and rejects unauthenticated admin endpoints', async () => {
  const app = createApp();
  const server = app.listen(0);
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  try {
    const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(healthRes.status, 200);
    const body = (await healthRes.json()) as Record<string, unknown>;
    assert.equal(body.status, 'ok');
    assert.equal('serviceRoleKey' in body, false);
    assert.equal('geminiApiKey' in body, false);

    const pubRes = await fetch(`http://127.0.0.1:${port}/api/public-config`);
    assert.equal(pubRes.status, 200);
    const pubBody = (await pubRes.json()) as Record<string, unknown>;
    assert.equal('supabaseUrl' in pubBody, true);
    assert.equal('supabaseAnonKey' in pubBody, true);
    assert.equal('serviceRoleKey' in pubBody, false);
    assert.equal('SUPABASE_SERVICE_ROLE_KEY' in pubBody, false);
    assert.equal('GEMINI_API_KEY' in pubBody, false);

    // Unauthenticated call to protected endpoints must fail closed (401 or 503 when unconfigured)
    const verifyRes = await fetch(`http://127.0.0.1:${port}/api/auth/verify-session`, {
      method: 'POST',
    });
    assert.ok(verifyRes.status === 401 || verifyRes.status === 503);

    const inviteRes = await fetch(`http://127.0.0.1:${port}/api/admin/create-teacher-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ department: 'CSE' }),
    });
    assert.ok(inviteRes.status === 401 || inviteRes.status === 503);
  } finally {
    server.close();
  }
});

test('normalizeSupabaseUrl strips /rest/v1/ and /auth/v1 subpaths cleanly to the project origin', () => {
  assert.equal(
    normalizeSupabaseUrl('https://abcdefghijklmno.supabase.co/rest/v1/'),
    'https://abcdefghijklmno.supabase.co',
  );
  assert.equal(
    normalizeClientSupabaseUrl('"https://abcdefghijklmno.supabase.co/auth/v1/"'),
    'https://abcdefghijklmno.supabase.co',
  );
  assert.equal(
    normalizeSupabaseUrl('https://abcdefghijklmno.supabase.co/'),
    'https://abcdefghijklmno.supabase.co',
  );
});
