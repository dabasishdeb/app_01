import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildApiUrl, normalizeApiBaseUrl, readJsonSafe } from '../src/lib/apiClient';
import { isOriginAllowedForCors } from '../server';

test('apiClient: normalizeApiBaseUrl strips trailing slashes, quotes, /api suffix, and blocks unsafe schemes', () => {
  assert.equal(normalizeApiBaseUrl(''), '');
  assert.equal(normalizeApiBaseUrl('  "undefined"  '), '');
  assert.equal(normalizeApiBaseUrl('https://api.viva.edu/'), 'https://api.viva.edu');
  assert.equal(normalizeApiBaseUrl('https://api.viva.edu/api/'), 'https://api.viva.edu');
  assert.equal(normalizeApiBaseUrl('http://localhost:3000/v1/'), 'http://localhost:3000/v1');
  assert.equal(normalizeApiBaseUrl('javascript:alert(1)'), '');
});

test('apiClient: buildApiUrl resolves relative paths or prefixes VITE_API_BASE_URL cleanly', () => {
  assert.equal(buildApiUrl('/api/questions/generate-source-a', ''), '/api/questions/generate-source-a');
  assert.equal(
    buildApiUrl('api/questions/generate-source-a', 'https://backend.example.com/'),
    'https://backend.example.com/api/questions/generate-source-a',
  );
  assert.equal(
    buildApiUrl('/api/viva/practice/start', 'https://backend.example.com/api'),
    'https://backend.example.com/api/viva/practice/start',
  );
});

test('apiClient: readJsonSafe turns HTML <!doctype ...> responses into descriptive error instead of SyntaxError', async () => {
  const htmlRes = new Response('<!doctype html><html><body>Not Found</body></html>', {
    status: 404,
    headers: { 'Content-Type': 'text/html' },
  });
  const parsed = await readJsonSafe(htmlRes);
  assert.equal(parsed.ok, false);
  assert.match(String(parsed.error), /HTML instead of JSON \(HTTP 404\)/);
  assert.match(String(parsed.error), /VITE_API_BASE_URL/);

  const jsonRes = new Response(JSON.stringify({ ok: true, createdCount: 3 }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  const okParsed = await readJsonSafe<{ createdCount?: number }>(jsonRes);
  assert.equal(okParsed.ok, true);
  assert.equal(okParsed.createdCount, 3);
});

test('apiClient: no direct bare fetch("/api/...") calls remain in src/', () => {
  const srcRoot = path.resolve(process.cwd(), 'src');
  const offenders: string[] = [];

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
        const content = fs.readFileSync(fullPath, 'utf8');
        if (/fetch\(\s*['"`]\/api\//.test(content)) {
          offenders.push(path.relative(srcRoot, fullPath));
        }
      }
    }
  }

  walk(srcRoot);
  assert.deepEqual(offenders, []);
});

test('server CORS: allowlists matching host and configured origins without wildcard', () => {
  const allowed = new Set(['https://frontend.vercel.app']);
  assert.equal(
    isOriginAllowedForCors('https://frontend.vercel.app', 'api.onrender.com', allowed),
    'https://frontend.vercel.app',
  );
  assert.equal(
    isOriginAllowedForCors('https://api.onrender.com', 'api.onrender.com', allowed),
    'https://api.onrender.com',
  );
  assert.equal(
    isOriginAllowedForCors('https://evil.example.com', 'api.onrender.com', allowed),
    null,
  );
});
