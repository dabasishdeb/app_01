# AI Viva Examiner Agent — Verified Master Specification (Web / PWA + Hybrid Reference)

**Status:** Verified & Aligned with Master Requirements (Payment & Billing Excluded)  
**Active Build Scope in This Workspace:** Responsive Installable Web / PWA (`React 19 + TypeScript + Vite 8 + Tailwind v4 + Express + Supabase + PostgreSQL`).  
**Note on Android Native Scope:** The hybrid Android (`Kotlin + Jetpack Compose + Material 3 + supabase-kt`) target remains part of the full product specification, but is built in a separate Android Studio repository because this runtime container builds and serves Web/PWA only.

---

## 1. Core Decisions (Corrected & Locked)
- **Payment & Billing:** Completely excluded. Free-tier maximum without quota evasion, paid trials, or automatic billing activation.
- **Backend System of Record:** Mandatory **Supabase** (`PostgreSQL`, `Auth`, `RLS`, `Private Storage`, `Realtime`, `Edge Functions` / Postgres `RPC`).
- **Operation Policy:** **Online-Only (Tier 0)**. Zero offline Viva, offline AI, offline drafts, or local mutation queues. Disconnection blocks protected actions; recovery reloads server-acknowledged state and enforces server deadlines.
- **Runtime AI & Search Providers:** Provider abstraction (`@google/genai` server-side `/api/*` proxy). **Claude is the coding agent only**—never embed Anthropic/Claude coding credentials or assume Claude chat subscriptions include runtime API calls.
- **Design System (`DESIGN-01`):** Warm ivory (`#F8F7F2`), paper surface (`#FFFEFA`), deep burgundy (`#74283F`), editorial serif display + readable sans-serif + `Noto Sans Bengali` / `Noto Serif Bengali`. Student Workspace must include **Topic Practice**, **Mock Viva**, and **Rapid Fire** cards (presets on the single shared Viva engine) plus a visible **Join Campaign** route. Teacher & Platform Admin use the same brand tokens with distinct role-specific workspaces.

---

## 2. Roles & Server-Verified Provisioning (`ROLE-01`, `STUDENT-01`)
1. **Platform Admin:** Provisioned strictly via protected owner-controlled bootstrap/env secret; manages Teacher approvals, platform policies, quota health, and audit logs.
2. **Teacher:** Requires Admin-approved invitation (`teacher_invitations` / `teacher_profiles`). Public self-registration cannot grant Teacher or Admin roles.
3. **Student:** Registers with verified identity + mandatory academic fields: **Student ID**, **Level**, **Term**, **Department**, **Course/Subject**, and **Course Code**.

---

## 3. Three Question Sources & `TQ-01` (`QSRC-01`, `FILE-01`)
- **Source A (Course Materials AI):** Teacher-uploaded **PDF and images (`JPG, JPEG, PNG, WebP`)** stored in private Supabase Storage; Postgres stores metadata, SHA-256 checksums, OCR/text extraction status, and page-aware chunks (`PPTX` may be added as an optional Phase 3 extension using a verified free parser).
- **Source B (Online Resources AI):** Server-side search/retrieval adapter using verified public sources only; persists exact URL, title, domain, publisher, published/retrieved dates, and short permitted excerpt. Blocked honestly if no approved free search provider/quota is configured.
- **Source C (Teacher-Authored & `TQ-01`):** Manual creation, immutable versioning, Teacher approval, and student/slot pinning. **Exact student-visible wording is delivered verbatim in Text & Voice and is never auto-translated (`I18N-01`).** Private rubrics & reference answers live in RLS-protected relations denied to students.
- **Mixed Mode & Safety:** Supports `A+B`, `A+C`, `B+C`, `A+B+C`. All AI-generated official campaign questions require Teacher approval before publish. A failed source never silently falls back unless explicitly enabled by Teacher policy.

---

## 4. Viva Engine, PEAS, Monitoring, Notifications & Mandatory DIF Track
- **Shared Viva Engine & PEAS:** Intent classification (13 intents), rubric-grounded semantic evaluation (`0 <= score <= max`), campaign-wide unique allocation (`UNIQUE(campaign_id, question_id)` with pinned-first reservation), server-authoritative per-question deadlines, two-way Text/Voice (`SpeechSynthesis` + `SpeechRecognition` + editable transcript), browser integrity monitoring (`visibilitychange`/focus with false-positive protection), live Teacher monitor + synchronized structured **Student POV** (labeled as session state, not video), and optional explicit-consent `getDisplayMedia` recording with retention rules.
- **Notifications (`NOTIFY-01`):** Persistent PostgreSQL `notifications` table, idempotent delivery, unread badge, Realtime updates, and zero private answers/rubrics/signed URLs inside payloads.
- **Phase 13 Differentiators (`DIF-01`–`DIF-07`) — Mandatory:** Implemented sequentially in dependency order (`DIF-06 → DIF-01 → DIF-07 → DIF-02 → DIF-03 → DIF-04 → DIF-05`) after core phases stabilize.

---

## 5. QA Gate & Deliverables
- Every phase passes all **10 independent verification checks** plus **>=10 distinct concurrency/security/RLS scenarios** on critical paths (`ALLOC-01`, `TQ-01`, `TIMER-01`, `ROLE-01`).
- Phase 12 includes Supabase Free-tier quota verification, manual DB export + non-production restore testing, WCAG AA accessibility audit, deployable PWA build, privacy/retention docs, and full `SUPERVISOR_ACCEPTANCE_CHECKLIST.md` sign-off.
