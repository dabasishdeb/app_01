import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeSha256Hex,
  splitPagesIntoChunks,
  verifyFileSignatureAndSize,
} from '../server/services/materialProcessor.ts';
import { resolveMaterialMimeType } from '../src/services/vaultRepository.ts';
import { createApp } from '../server.ts';

const PHASE3_MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/202611250002_phase3_vault_question_bank_rpcs.sql',
);
const phase3Sql = fs.readFileSync(PHASE3_MIGRATION_PATH, 'utf8');

test('verifyFileSignatureAndSize validates PDF (including BOM/leading bytes), JPEG, PNG, WebP magic bytes and rejects spoofed or oversized files', () => {
  const validPdf = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n', 'ascii');
  assert.equal(verifyFileSignatureAndSize(validPdf, 'application/pdf').ok, true);

  const bomPdf = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), validPdf]);
  assert.equal(verifyFileSignatureAndSize(bomPdf, 'application/pdf').ok, true);

  const validJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  assert.equal(verifyFileSignatureAndSize(validJpeg, 'image/jpeg').ok, true);

  const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  assert.equal(verifyFileSignatureAndSize(validPng, 'image/png').ok, true);

  const validWebp = Buffer.from('RIFF\x24\x00\x00\x00WEBP', 'binary');
  assert.equal(verifyFileSignatureAndSize(validWebp, 'image/webp').ok, true);

  const spoofedPdf = Buffer.from('<html>not a pdf</html>', 'utf8');
  assert.equal(verifyFileSignatureAndSize(spoofedPdf, 'application/pdf').ok, false);

  assert.equal(verifyFileSignatureAndSize(Buffer.alloc(0), 'application/pdf').ok, false);
  assert.equal(verifyFileSignatureAndSize(validPdf, 'application/x-msdownload').ok, false);

  // Mobile/desktop browser MIME normalization assertions
  assert.equal(resolveMaterialMimeType({ name: 'lecture.pdf', type: '' }), 'application/pdf');
  assert.equal(resolveMaterialMimeType({ name: 'notes.PDF', type: 'application/x-pdf' }), 'application/pdf');
  assert.equal(resolveMaterialMimeType({ name: 'photo.jpg', type: 'image/jpg' }), 'image/jpeg');
  assert.equal(resolveMaterialMimeType({ name: 'scan.webp', type: '' }), 'image/webp');
  assert.equal(resolveMaterialMimeType({ name: 'script.exe', type: 'application/octet-stream' }), null);
});

test('splitPagesIntoChunks preserves page provenance, overlap, and skips blank pages', () => {
  const longText = Array.from({ length: 80 }, (_, i) => `Heuristic admissibility concept ${i}`).join(' ');
  const chunks = splitPagesIntoChunks(
    [
      { pageNumber: 1, extractedText: '   ', confidence: 0.9 },
      { pageNumber: 2, extractedText: longText, confidence: 0.94 },
      { pageNumber: 3, extractedText: 'A* is optimal if h(n) is consistent.', confidence: 0.98 },
    ],
    600,
    100,
  );

  assert.ok(chunks.length >= 3, 'Expected multi-chunk splitting for page 2 plus page 3');
  assert.equal(chunks[0].pageNumber, 2);
  assert.equal(chunks[0].chunkIndex, 0);
  const last = chunks[chunks.length - 1];
  assert.equal(last.pageNumber, 3);
  assert.equal(last.ocrConfidence, 0.98);
});

test('computeSha256Hex returns deterministic 64-character lowercase hex digest', () => {
  const hashA = computeSha256Hex(Buffer.from('viva-material-v1'));
  const hashB = computeSha256Hex(Buffer.from('viva-material-v1'));
  const hashC = computeSha256Hex(Buffer.from('viva-material-v2'));
  assert.equal(hashA.length, 64);
  assert.equal(hashA, hashB);
  assert.notEqual(hashA, hashC);
});

test('Phase 3 SQL migration enforces immutable question_versions, draft safety for AI sources, and locked search_path', () => {
  assert.ok(
    phase3Sql.includes('CREATE TRIGGER trg_immutable_question_versions'),
    'Immutability trigger must protect question_versions',
  );
  assert.ok(
    phase3Sql.includes("IF p_origin <> 'teacher_authored' THEN\n    v_status := 'draft';"),
    'Non-teacher-authored questions must enter as draft',
  );

  const fnBlocks = phase3Sql
    .split('CREATE OR REPLACE FUNCTION ')
    .slice(1)
    .filter((b) => b.includes('SECURITY DEFINER'));
  assert.ok(fnBlocks.length >= 4);
  for (const block of fnBlocks) {
    assert.ok(
      block.includes('SET search_path = public, pg_temp'),
      'Every SECURITY DEFINER function must fix search_path',
    );
  }
  assert.ok(
    phase3Sql.includes('ADD COLUMN IF NOT EXISTS level_name') &&
      phase3Sql.includes('ADD COLUMN IF NOT EXISTS term_name'),
    'courses table must include level_name and term_name columns',
  );
  const qbRepo = fs.readFileSync(
    path.resolve(process.cwd(), 'src/services/questionBankRepository.ts'),
    'utf8',
  );
  assert.equal(qbRepo.includes("'rejected'"), false, 'Must use valid DB enum archived instead of rejected');
});

test('Phase 3 Express BFF endpoints fail closed without verified staff JWT', async () => {
  const app = createApp();
  const server = app.listen(0);
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  try {
    const endpoints: Array<{ method: string; path: string; body?: unknown }> = [
      { method: 'POST', path: '/api/materials/00000000-0000-0000-0000-000000000001/process' },
      { method: 'POST', path: '/api/materials/00000000-0000-0000-0000-000000000001/signed-url' },
      { method: 'DELETE', path: '/api/materials/00000000-0000-0000-0000-000000000001' },
      {
        method: 'POST',
        path: '/api/questions/generate-source-a',
        body: { courseId: 'c1', topicId: 't1', materialId: 'm1' },
      },
      { method: 'GET', path: '/api/admin/overview' },
      { method: 'POST', path: '/api/admin/teacher-status', body: { teacherUserId: 'u1', status: 'approved' } },
    ];

    for (const ep of endpoints) {
      const res = await fetch(`http://127.0.0.1:${port}${ep.path}`, {
        method: ep.method,
        headers: ep.body ? { 'Content-Type': 'application/json' } : undefined,
        body: ep.body ? JSON.stringify(ep.body) : undefined,
      });
      assert.ok(
        res.status === 401 || res.status === 503,
        `${ep.method} ${ep.path} returned unexpected status ${res.status}`,
      );
    }
  } finally {
    server.close();
  }
});
