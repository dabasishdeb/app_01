# ARCHITECTURE — AI Viva Examiner Agent (Web / PWA)

## 1. High-Level System Architecture

```text
+-----------------------------------------------------------------------+
|                    PC & Mobile-Responsive Web / PWA                   |
|  React 19 + TypeScript + Tailwind v4 + DESIGN-01 Tokens + I18N (bn/en)|
|  +---------------------------+   +---------------------------------+  |
|  | Student Portal            |   | Teacher / Platform Admin Portal |  |
|  | - Practice Studio (3 modes|   | - Courses & Knowledge Vault     |  |
|  |   on shared Viva engine)  |   | - Question Bank & TQ-01 Pinning |  |
|  | - Join Campaign (Link/QR) |   | - Campaign Wizard & Blueprint   |  |
|  | - Live Text/Voice Viva    |   | - Live Monitor & Student POV    |  |
|  | - History, Mastery, Appeal|   | - Results, Appeals, PDF Reports |  |
|  +-------------+-------------+   +----------------+----------------+  |
|                |                                  |                   |
|                +----------------+-----------------+                   |
|                                 v                                     |
|          Online-Only Connectivity Guard + Typed Repositories          |
+--------------------+------------------------------+-------------------+
                     | HTTPS (Anon Key + User JWT)  | HTTPS (/api/*)
                     v                              v
+----------------------------------+  +---------------------------------+
|   Supabase (System of Record)    |  |  Express BFF Server (server.ts) |
| - Auth (JWT, Email/OTP, Reset)   |  |  (Trusted Server-Side Only)     |
| - PostgreSQL + RLS + pgvector/FTS|  |  - Vite dev middleware / dist   |
| - Atomic RPCs (Alloc, Timer, Sub)|  |  - Gemini AI Proxy (@google/genai)|
| - Private Storage (PDFs, Media)  |  |  - Online Search Adapter (Src B)|
| - Realtime (Authenticated Channels)| |  - PDF/OCR Parsing Pipeline    |
+----------------------------------+  +---------------------------------+
```

---

## 2. Core Architectural Principles

### A. Single Shared Viva Engine
Both **Individual Viva** (including the 3 Student Workspace Practice Studio cards: *Topic Practice*, *Mock Viva*, and *Rapid Fire*) and **Campaign Viva** execute through one unified domain engine:
- **Session State Machine:** `LOBBY` -> `QUESTION_PRESENTED` -> (`TTS_SPEAKING` in Voice) -> `ANSWERING` -> `EVALUATING` -> `FOLLOW_UP_OR_NEXT` -> `COMPLETED` / `TIMED_OUT` / `TERMINATED` / `INTERRUPTED`.
- **Server-Authoritative Timer:** Every question stores `presented_at` and `deadline_at` in PostgreSQL. Client `requestAnimationFrame` / `performance.now()` renders countdowns from server offset; page reload, tab switch, or clock tampering never extends deadlines.

### B. PEAS Intelligent Agent Cycle (`PEAS-01`)
Every Viva turn executes and logs a real PEAS cycle in `session_events` and `peas_metrics`:
1. **Sensors (S):** Student text submission or Web Speech transcript, intent signals (repeat/clarify/simplify/hint), academic profile, question/rubric context, server timer state, browser `visibilitychange`/focus events, and `navigator.onLine`/API heartbeat.
2. **Perception & Belief State (E):** Intent classifier + Session state + Topic performance history + Campaign constraints (Exam vs Practice, fixed vs adaptive difficulty bounds, follow-up quota).
3. **Agent Decision Engine:** Policy-constrained selector deciding whether to repeat verbatim (`TQ-01`), clarify without leaking answers, run semantic evaluation (`0 <= score <= max_score`), ask a unique follow-up, adapt difficulty within bounds, or advance/terminate.
4. **Actuators (A):** Render prompt / trigger Web Speech TTS, speak/display feedback, update Realtime Student POV state, persist atomic submission/evaluation, trigger notifications, or generate PDF report.
5. **Performance Measure (P):** Logged operational & academic quality indicators (evaluation latency, valid JSON schema rate, intent match consistency, timer drift, false-positive integrity rate, source-grounding coverage)—strictly separated from student grades.

### C. Three-Source Question Generation (`QSRC-01`)
- **Source A (Course Material AI):** Private Supabase Storage PDFs/images -> server extraction/OCR -> page-numbered chunks (`course_material_chunks` with FTS `tsvector` + optional `pgvector`) -> authorized chunk retrieval -> runtime AI question draft with exact document/page provenance.
- **Source B (Online Resource AI):** Express `/api/search` adapter -> approved free search provider -> domain/freshness/SSRF validation -> short permitted excerpt + exact URL/title/domain/date/hash -> runtime AI draft. Blocked honestly if no provider/quota is configured.
- **Source C (Teacher-Authored):** Manual creation, immutable versioning, rubric separation, Teacher approval, and `TQ-01` verbatim delivery.
- **Mixed Mode:** Enforces Teacher-configured source weights/eligibility; never silently falls back across sources unless explicitly configured.

### D. Online-Only & Reconnect Recovery (`ONLINE-01`)
1. `ConnectivityGuard` monitors `navigator.onLine` and server heartbeat health.
2. When disconnected: interactive Viva, uploads, question authoring, and submissions immediately lock behind a `Connection Required` overlay; Service Worker (`public/sw.js`) caches **only** public static app-shell assets (HTML/CSS/JS/fonts/icons) and explicitly excludes `/api/*`, Supabase endpoints, PDFs, answers, and recordings.
3. On reconnect: re-validate Supabase JWT -> fetch authoritative `viva_sessions` & `question_attempts` -> reconcile missed Realtime updates -> resume only if `now() < deadline_at` and campaign policy permits; otherwise transition to `TIMED_OUT` or `INTERRUPTED`.
4. All writes carry client-generated `idempotency_key` UUIDs backed by Postgres `UNIQUE` constraints.
