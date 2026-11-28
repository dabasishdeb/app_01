import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TRANSLATIONS } from '../src/i18n/translations';

test('Phase 11 PWA-01 & ONLINE-01: vite.config.ts enforces static-only precache & NetworkOnly for /api/ and Supabase', () => {
  const viteConfig = fs.readFileSync(path.resolve('vite.config.ts'), 'utf8');

  assert.match(viteConfig, /VitePWA/);
  assert.ok(viteConfig.includes('navigateFallbackDenylist: [/^\\/api\\//]'));
  assert.ok(viteConfig.includes("url.pathname.startsWith('/api/')"));
  assert.match(viteConfig, /handler:\s*'NetworkOnly'/);
  assert.match(viteConfig, /\.supabase\.co/);
  assert.match(viteConfig, /purpose:\s*'maskable'/);
});

test('Phase 11 PWA-01: all required PNG and SVG icons exist with valid PNG signatures', () => {
  const pngPaths = [
    'public/apple-touch-icon.png',
    'public/icons/icon-192x192.png',
    'public/icons/icon-512x512.png',
    'public/icons/maskable-icon-512x512.png',
  ];
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  for (const relPath of pngPaths) {
    const buf = fs.readFileSync(path.resolve(relPath));
    assert.ok(buf.length > 500, `${relPath} must not be empty`);
    assert.equal(buf.subarray(0, 8).equals(pngMagic), true, `${relPath} must have valid PNG magic bytes`);
  }

  const svg = fs.readFileSync(path.resolve('public/icon.svg'), 'utf8');
  assert.match(svg, /<svg/);

  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
  assert.match(html, /apple-touch-icon\.png/);
  assert.match(html, /Viva Examiner/);
});

test('Phase 12 RELEASE-01: deployment, privacy, acceptance checklist, and backup route exist', () => {
  for (const docFile of [
    'DEPLOYMENT_AND_RELEASE.md',
    'PRIVACY_AND_RETENTION.md',
    'SUPERVISOR_ACCEPTANCE_CHECKLIST.md',
  ]) {
    const content = fs.readFileSync(path.resolve(docFile), 'utf8');
    assert.ok(content.length > 500, `${docFile} must contain substantive documentation`);
  }

  const serverSource = fs.readFileSync(path.resolve('server.ts'), 'utf8');
  assert.match(serverSource, /\/api\/admin\/backup-export/);
  assert.match(serverSource, /ADMIN_BACKUP_METADATA_EXPORTED/);
});

test('Phase 11 I18N-01: EN and BN translations keep 100% key parity', () => {
  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  const bnKeys = Object.keys(TRANSLATIONS.bn).sort();
  assert.deepEqual(enKeys, bnKeys);
});
