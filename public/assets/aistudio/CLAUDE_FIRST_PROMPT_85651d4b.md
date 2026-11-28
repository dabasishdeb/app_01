# CLAUDE FIRST PROMPT — PHASE 0 READ-ONLY AUDIT

You are the senior engineer for my existing AI Viva Examiner Agent. Use the real application workspace/repository. The ZIP containing these instructions is NOT the app source. Read `CLAUDE.md`, `AGENTS.md`, `PROJECT_MASTER_PROMPT.md`, `PROJECT_MASTER_PROMPT_FULL_REFERENCE.md`, `USER_JOURNEY_WORKFLOW.md`, `REQUIREMENT_TRACEABILITY_MAP.md` and `SUPERVISOR_ACCEPTANCE_CHECKLIST.md`, `DESIGN_REFERENCE_SPEC.md`; inspect `design-reference/scholarly-workspace-reference.jpg`; then inspect the relevant supporting guides. Read the full reference once in Phase 0 and use requirement IDs for traceability. Inspect the actual Android/PWA repository and its existing progress.

## TASK: PHASE 0 ONLY
Complete a thorough read-only audit. Do not implement production code yet. Do not modify source code, Gradle/dependencies, database schema/migrations, cloud resources, deployment, credentials or billing. You may create/update project documentation only. Stop for my review and explicit approval before Phase 1.

### Inspect and report
1. Repository tree, Git status/diff, Android modules, Kotlin/AGP/Gradle/Compose versions, build configuration, navigation, screens, state/data layers, architecture, dependencies and existing tests.
2. Existing PC/PWA/web code, routing, responsiveness, service worker and build/test commands, if present.
3. Existing backend, Auth, data models, API contracts, Supabase config, SQL migrations, RLS, Storage, Realtime, RPC/Edge Functions and secrets handling. Never reveal secret values.
4. Existing upload flow: PDF/image formats, Storage bucket/policies, PostgreSQL metadata, text/OCR extraction, page/chunk provenance, processing state and error/retry behavior.
5. Trace the full install-to-result journey in `USER_JOURNEY_WORKFLOW.md` for Student, Teacher and Platform Admin. Audit existing Individual Viva, Campaign, TQ-01, question allocation/uniqueness, timer, AI engine, intent, semantic scoring, Exam/Practice, follow-up/adaptive, PEAS, Text/Voice, anti-cheating, live monitor/POV, consented media, dashboards, results/reports and DIF-01–DIF-07. Verify each against source + test evidence; a screen/file/button is not proof.
6. Map each stable requirement ID from `REQUIREMENT_TRACEABILITY_MAP.md` and the master prompt to exact current files/modules, tests/evidence and status: Working / Partial / Missing / Blocked / Not Tested. Do not invent paths or evidence.
7. Confirm the product is ONLINE-ONLY. Find every conflicting offline draft/cache/queue/sync assumption. Recommend safe correction without changing production code in Phase 0. Explain reconnect behavior, server-authoritative timers, committed vs uncommitted answers, upload retry and duplicate prevention.
8. Supabase is my explicit mandatory backend. Do not compare/reselect Firebase. Verify current official Supabase docs for Kotlin client compatibility, Auth, Postgres, RLS, SQL migrations, Realtime, private Storage, Edge Functions/RPC, quotas, inactivity pause, backup/export, billing, region and latency from Bangladesh. Design a data-preserving migration/integration plan only; do not migrate or provision resources.
9. Separately verify runtime AI provider and online-search provider options: current official free quotas, Bangladesh availability, model/search quality, privacy/data-use terms, rate limits, citations, pricing and failure modes. Claude coding access is not a runtime API. Do not choose paid services or expose student data.
10. Audit the Student/Teacher/Admin portal design, shared design system, Bangla/English localization, role separation, PDF/image upload UX, online search, Teacher Question Bank, notification system, student Viva experience, monitoring and PC PWA. Identify exact UI/UX gaps and propose a consistent responsive design system.
11. Review security, privacy, RLS, secrets, file validation, prompt injection, copyright, recording consent/retention, data deletion, backup/restore, performance, accessibility, deployment and release readiness.
12. Check phase history/checkpoints (including reported Phase 3A only if actual repo evidence exists). Do not redo or mark earlier work complete from prompts alone. Compare the actual repository against every line of the Supervisor Acceptance Checklist; do not mark an item complete from a prompt, screenshot mockup or file name alone.

### Documentation allowed in Phase 0
Create/update only: `PROJECT_GUIDE.md`, `REQUIREMENTS_CHECKLIST.md`, `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `SECURITY_AND_PRIVACY.md`, `TEST_PLAN_AND_RESULTS.md`, and `README.md`. Do not change production source, migrations, dependencies or remote resources.

### Required Bangla report
A. Existing project/repository summary.
B. Verified working features.
C. Partial/missing/blocked/not-tested features.
D. Requirement ID → actual file/module → test/evidence → status matrix.
E. Android + PWA + Supabase + runtime AI/web-search + PEAS architecture.
F. Supabase storage/database design and safe data migration plan.
G. Current free-tier limits, backup/export, region/latency and operational risks from official docs.
H. PDF/image extraction/OCR/RAG and three-question-source readiness.
I. Online-only and reconnection conflict/risk review.
J. Security/privacy/role/RLS/recording/copyright review.
K. UI/UX and Student/Teacher/Admin portal improvement plan.
L. Build/test commands actually run and exact results; mark unavailable tests Blocked/Not Tested.
M. Phase 1–13 implementation plan, dependencies and risks.
N. Documentation files created/updated.

No arbitrary timebox, but respect actual Claude/free-tier limits. If context/quota interrupts the audit, save `CURRENT_WORK_CHECKPOINT.md` and resume Phase 0 first. Do not start Phase 1. Do not claim this project has zero bugs or that unrun checks passed. Stop and wait for my approval.
