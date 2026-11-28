# AI Viva Examiner Agent — Web / PWA

An online-only, bilingual (Bangla & English) AI Viva & Learning Platform built for PC & mobile-responsive Web/PWA, powered by Supabase + PostgreSQL and server-side runtime AI.

> **Current Stage:** Phase 0 (Read-Only Audit & Architecture Blueprint). No application code or database schema has been deployed yet; Phase 1 begins after user review and approval.

## Repository Status (Verified Baseline)
- **Runtime:** Node.js + Express (`server.ts` to be added in Phase 1/2) + React 19 + TypeScript + Vite 8 + Tailwind CSS v4.
- **Installed Core Packages:** `react`, `react-dom`, `vite`, `@tailwindcss/vite`, `express`, `@google/genai`, `lucide-react`, `motion`, `dotenv`.
- **Android Native Client:** Not present in this workspace (this environment builds and serves the Web/PWA client on port `3000`).

## Planned Run Instructions (Once Phase 1+ Begins)
```bash
npm install
npm run lint     # tsc --noEmit
npm run build    # vite build
npm run dev      # Dev server on port 3000
```

## Environment Variables (Placeholders Only — Never Commit Secrets)
See `.env.example` for existing placeholders (`GEMINI_API_KEY`, `APP_URL`). Additional Supabase and optional search-provider placeholders will be added in Phase 2 upon approval:
- `VITE_SUPABASE_URL` (public client config)
- `VITE_SUPABASE_ANON_KEY` (public client config, protected by RLS)
- `SUPABASE_SERVICE_ROLE_KEY` (server-side Express / Edge Functions only)
- `GEMINI_API_KEY` (server-side `/api/*` only)

## Documentation Index
- `PROJECT_GUIDE.md` — Active phase, stack audit, free-tier & provider notes, and Phase 1–13 roadmap.
- `REQUIREMENTS_CHECKLIST.md` — Stable Requirement ID traceability matrix.
- `ARCHITECTURE.md` — Web/PWA, Express BFF, Supabase, Runtime AI/Search, PEAS, and Online-Only recovery architecture.
- `DATABASE_DESIGN.md` — Supabase PostgreSQL schema, Storage buckets, constraints, and safe migration plan.
- `SECURITY_AND_PRIVACY.md` — Role matrix, RLS policy design, secret boundaries, consent, and retention rules.
- `TEST_PLAN_AND_RESULTS.md` — Baseline build results, 10-point verification gate, and security/concurrency test plan.
