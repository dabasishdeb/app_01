# DEPLOYMENT AND RELEASE RUNBOOK — Viva Examiner

## 1. Architecture & Runtime Topology
- **Frontend SPA / PWA:** React 19 + TypeScript + Vite 8 + Tailwind v4 (`vite-plugin-pwa` static-asset precache only).
- **Backend API & SSR-Free BFF:** Express (`server.ts`, started via `"start": "node server.ts"` or `"dev": "tsx server.ts"` on port `3000`).
- **Database, Auth, Realtime & Private Storage:** Supabase PostgreSQL with Row-Level Security (`supabase/migrations/202611250001` through `202611250007`).
- **AI Examiner & Grounded Search:** Server-side `@google/genai` integration (`GEMINI_API_KEY` stays strictly in server environment variables).

---

## 2. Environment Variables Required (Production)
Configure these environment variables in your host (Render / Railway / Cloud Run / Fly.io):

| Variable | Scope | Purpose |
|---|---|---|
| `PORT` | Server | HTTP listen port (default `3000`) |
| `NODE_ENV` | Server | Must be `production` to serve compiled `dist/` |
| `VITE_SUPABASE_URL` | Client + Server | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Client | Supabase public anon key (RLS enforced) |
| `VITE_API_BASE_URL` | Client (Optional) | Backend Express URL (`https://...`) when frontend is hosted separately from `server.ts` |
| `CORS_ALLOWED_ORIGINS` | Server (Optional) | Comma-separated frontend origins allowed by `server.ts` `/api/*` CORS |
| `SUPABASE_SERVICE_ROLE_KEY` | Server Only | Privileged service key for `/api/*` BFF & Storage signed URLs |
| `GEMINI_API_KEY` | Server Only | Gemini evaluation, OCR/PDF extraction, & Source B grounding |
| `ADMIN_BOOTSTRAP_PASSCODE` | Server Only | One-time owner bootstrap secret for initial `platform_admin` claim |

> **Security Rule:** `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, and `ADMIN_BOOTSTRAP_PASSCODE` must **never** be prefixed with `VITE_` or included in client bundles.

---

## 3. Supabase SQL Migration & Realtime Checklist
Apply all SQL migrations sequentially in **Supabase SQL Editor** or via Supabase CLI (`supabase db push`):
1. `202611250001_phase2_core_schema_rls.sql` — Core tables, RBAC profiles, RLS policies.
2. `202611250002_phase3_vault_question_bank_rpcs.sql` — Private buckets, materials, question versions, private rubrics.
3. `202611250003_phase4_campaigns_join_enrollment.sql` — Campaigns, opaque join tokens, pinned questions, atomic enrollment.
4. `202611250004_phase5_allocation_timers_rls.sql` — Advisory-locked question allocation, `deadline_at`, TTS single-use lock, idempotent submit.
5. `202611250005_phase6_rls_ambiguous_id_fix.sql` — Qualified RLS table references (`public.*.id`) for PostgREST evaluation.
6. `202611250006_phase8_integrity_termination_retake.sql` — Integrity signals, false-positive guard, `TERMINATED` lock, Teacher/Admin retake unlock.
7. `202611250007_phases9_10_13_realtime_recordings_notify_dif.sql` — Realtime publications, consented recordings RPCs, persistent deduped notifications, reports/analytics, `evaluation_appeals`, `student_confidence` non-grading metadata, and `get_course_blueprint_audit`.

---

## 4. Production Build & PWA Cache Audit (`ONLINE-01` & `PWA-01`)
1. Run static verification & production build:
   ```bash
   npm run lint
   npm run build
   ```
2. Verify Workbox service worker policy in `vite.config.ts`:
   - `globPatterns` precaches static UI bundles and icons only (`**/*.{js,css,html,svg,png,jpg,woff2}`).
   - `navigateFallbackDenylist` excludes `/^\/api\//`.
   - Runtime caching rules enforce `handler: 'NetworkOnly'` for `/^\/api\/.*/i` and `/^https:\/\/.*\.supabase\.co\/.*/i`.
   - Zero offline Viva submissions or queued uploads exist in `src/` (`OnlineRequiredGate` blocks protected UI immediately on disconnect).
3. Verify PWA icon assets exist in `public/`:
   - `/public/icon.svg`
   - `/public/apple-touch-icon.png` (180x180)
   - `/public/icons/icon-192x192.png` (192x192)
   - `/public/icons/icon-512x512.png` (512x512)
   - `/public/icons/maskable-icon-512x512.png` (512x512 maskable)

---

## 5. Backup, Export & Restore Procedure (`RELEASE-01`)
1. **Application Metadata Export:**
   - Sign in as `platform_admin` -> navigate to **Platform Admin** -> click **Export Backup JSON** (`GET /api/admin/backup-export`).
   - Verify an immutable `ADMIN_BACKUP_METADATA_EXPORTED` entry appears in `admin_audit_logs`.
2. **Full Postgres & Storage Snapshot (Supabase):**
   - Enable daily automated Supabase backups or run `pg_dump` against the primary Postgres connection string before schema upgrades.
   - Verify restoration into a staging Supabase project by re-running migrations `202611250001`–`202611250007` and replaying `GET /api/health`.
