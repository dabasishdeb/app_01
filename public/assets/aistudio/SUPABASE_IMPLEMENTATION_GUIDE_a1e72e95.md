# Supabase Implementation Guide — AI Viva Examiner Agent

This guide supplements, but does not replace, `PROJECT_MASTER_PROMPT.md` and `PROJECT_MASTER_PROMPT_FULL_REFERENCE.md`. Supabase is mandatory and the application is online-only. Supabase + PostgreSQL is the user's required backend.

## Target architecture

- Android Kotlin/Jetpack Compose → typed data/repository layer → Supabase Auth + PostgREST + Realtime + Storage + Edge Functions.
- PC PWA → same Supabase project and shared schema/policies/business rules.
- Supabase PostgreSQL → system of record for user profiles/roles, courses, questions, campaigns, enrollments, allocation, submissions, evaluation, monitoring metadata, reports, and premium learning evidence.
- Supabase Edge Functions / Postgres RPC → trusted privileged actions and runtime AI proxy where appropriate.
- Supabase Storage private buckets → course source documents and consented recordings; Postgres stores metadata and access/retention records.
- Android Room → optional non-authoritative read-only cache only. No offline drafts, offline operations, local mutation queue or offline Viva are allowed.

## Android SDK/client notes

The Supabase Kotlin Multiplatform client is called `supabase-kt` and is community-maintained, not an official Supabase-owned SDK. The current documentation lists modules such as Auth, PostgREST, Realtime, Storage and Functions. Check the live official docs and the repository's Kotlin, AGP, minSdk and Ktor versions before selecting a compatible BOM. Realtime requires a compatible WebSocket-capable Ktor engine. Do not copy a sample version number blindly.

Official getting-started/reference pages:
- https://supabase.com/docs/guides/getting-started/quickstarts/kotlin
- https://supabase.com/docs/reference/kotlin/installing
- https://supabase.com/docs/reference/kotlin/v2/introduction
- https://supabase.com/docs/guides/database/overview
- https://supabase.com/docs/guides/platform/billing-on-supabase
- https://supabase.com/pricing

## Secret and key handling

- The Android/PWA client may use only the Supabase project URL and publishable/anon key as public configuration, and only with correctly configured RLS and least-privilege grants.
- The `service_role`/secret key, database password, AI-provider keys, JWT signing secrets and privileged credentials must exist only in trusted Edge Function/server secrets. Never put them in an APK, BuildConfig, PWA bundle, repository, `.env.example`, logs or Claude context.
- Keep local secret files ignored by Git. Verify `.gitignore` before creating them.

## Minimum project files

When using the CLI, maintain:
- `supabase/config.toml`
- `supabase/migrations/<timestamp>_<description>.sql`
- `supabase/functions/<function-name>/index.ts` for required Edge Functions
- `.env.example` containing variable names/placeholders only
- `DATABASE_DESIGN.md`, `SECURITY_AND_PRIVACY.md`, `TEST_PLAN_AND_RESULTS.md`

## In-app notifications and localization data (NOTIFY-01 / I18N-01)

- Persist in-app notices in PostgreSQL (for example `notifications`, `notification_preferences`, and an optional `notification_delivery_events` table); reuse existing equivalent tables rather than duplicating them.
- Each notification must have an authorized recipient, safe event type, minimal payload, related resource reference, created/read timestamps, and an idempotency/deduplication key. Enforce recipient isolation with RLS and authenticated recipient-scoped Realtime or secure polling. Deep links must re-check authorization when opened.
- Never place answer text, reference answers, hidden rubrics, private file URLs, credentials or sensitive student data in notification payloads or push messages. Push is opt-in and must not be required for core functionality.
- Store the preferred UI locale (`bn` or `en`) in the user profile or an equivalent user preference record. Local device preference may be used before sign-in, but it must not queue offline operations. Teacher-authored pinned question wording is always delivered verbatim and must not be auto-translated.

## Free-tier planning (verify at execution time)

Do not rely on hard-coded quota numbers from an old prompt. During Phase 0 and again immediately before implementation, read the current official Supabase pricing, billing, platform and backup/export documentation. Record the date, exact free-tier limits for database, Storage, egress, MAU, Realtime, Edge Functions, active projects, inactivity pause, logs and backups; also record billing requirements and over-quota behavior. Build usage visibility, file caps, pagination, retention, retry/limit states and manual export/restore instructions based on the verified limits. Ask before any paid upgrade or billing activation.

## Required implementation sequence

1. Inspect current repository, auth/data repositories, Gradle/Kotlin/AGP/Compose versions and existing backend.
2. Report current schema, data, auth roles and migration risks; do not modify production code in Phase 0.
3. Approve Supabase project/region choice with the user before creating a remote project. Test nearby regions from Bangladesh if possible.
4. Start with local/test Supabase if Docker is available. Create migrations first; build and verify schema/RLS/functions.
5. Implement client integration behind repositories. Do not call Supabase directly from Composables.
6. Add Auth, profiles/roles, RLS, private Storage and Realtime in dependency order.
7. Move trusted business operations to Postgres transactions/RPC and Edge Functions where appropriate.
8. Migrate existing data only with an explicit mapping, backup/export and approved safe migration plan.
9. Complete the 10 independent feature verification checks and negative security tests before moving on.
10. Only after acceptance, propose production rollout; never deploy or enable billing without explicit permission.

## Minimum Supabase RLS/security test matrix

Test signed-out user; Student A; Student B; Teacher A; Teacher B; Platform Admin; revoked/expired session; direct Data API request bypassing the UI; guessed record UUID; cross-campaign access; cross-student answer/recording access; unauthorized Storage upload/download; private Realtime channel subscription; self-role-escalation; expired signed URL; and rate/quota limit.

For every table exposed through the Data API, verify RLS is enabled, privileges are least-privilege, and both positive and negative policies work. Review grants, `SECURITY DEFINER` functions/search path and service-role usage. Never treat obscured UI or unguessable UUIDs as authorization.


## Three-source question generation (QSRC-01) — mandatory core; foundation for DIF-01

The same Question Bank and Viva Engine must support three source types. Mixed is a combination of selected source types, not a fourth source:

1. **Course-material AI:** use Teacher-uploaded PDF/image files stored in private Supabase Storage. Extract/OCR, chunk and index page-aware content in Postgres (FTS plus pgvector/hybrid retrieval when feasible). At runtime, retrieve only ready chunks authorized for the selected course/topic/student and pass them to the runtime AI model. Preserve document/version/page/chunk provenance.
2. **Online-resource AI:** implement a server-side search-provider adapter called through a trusted Supabase Edge Function or backend service. Verify the provider's current official API docs, free quotas, Bangladesh access, data/privacy terms, rate limits and pricing before selection. Use only approved free quotas unless the user explicitly authorizes a paid service. Never put search-provider keys in Android/PWA code. Search based on course/topic/learning objective and Teacher-configured domain/date/freshness filters; prefer official documentation, universities, government/education sites, standards bodies and reputable research. Fetch only publicly accessible content using permitted APIs/methods; respect terms, robots and copyright. Never bypass paywalls/login/access controls or scrape private pages. Store exact URL, title, domain/publisher, published date when available, retrieval time, query/provider and a permitted short supporting excerpt/hash. Do not store full copyrighted web pages. The LLM must receive retrieved evidence and produce source-linked questions; never fabricate URLs/citations or use generic knowledge while claiming web grounding.
3. **Teacher-authored:** Teacher manually creates and edits questions in the shared Question Bank, submits them for approval, selects/assigns/pins them and controls order. AI delivers the saved student-visible wording verbatim in Text and Voice and evaluates against the private approved rubric.

Individual Viva and Campaign setup must allow one source or any combination. In Mixed mode the Teacher sets source eligibility and optional counts/weights. For official Exam/Campaign use, all AI-generated PDF/web questions must be saved as immutable/versioned records and explicitly Teacher-approved before publish; Teacher-authored questions must also be approved. Reserve Teacher-pinned questions first, then fill remaining unique slots from enabled approved pools. Maintain campaign-wide uniqueness, capacity checks and semantic duplicate detection. A source/provider failure must not silently switch to another source unless Teacher explicitly enabled that fallback policy.

Suggested metadata: `question_origin` enum (`course_material_ai`, `online_resource_ai`, `teacher_authored`); `online_search_runs` (provider, query, filters, timestamps, status, quota/error metadata); `online_source_refs` (exact URL, title, domain, publisher, published/retrieved dates, allowed excerpt/hash); and `question_source_refs` linking each immutable question version to all supporting course chunks or online sources. Reuse existing equivalent tables when present. Apply RLS, course scope, rate limits, provider key secrecy, source trust/quality checks and prompt-injection defenses. Treat both uploaded documents and retrieved webpages as untrusted content.

Required online-source tests: relevant and irrelevant results, empty results, stale/undated pages, conflicting sources, broken URLs, exact citation correctness, missing citation, search provider timeout/outage/quota exhaustion, disallowed domains, restricted/paywalled/login pages, malicious prompt-injection text, language/date filters, duplicate questions, source snapshots, mixed-source allocations, RLS isolation and no client-side key leakage. When no acceptable free provider is available, mark Online Resource mode as blocked/disabled with a clear explanation; do not fake search results or enable billing.

## Teacher-authored and pinned question data (TQ-01)

Extend the existing question bank and assignment schema rather than creating a duplicate subsystem. Persist creator/origin, approval state, immutable question version, private rubric/reference fields, assignment source (`teacher_pinned` or `random`), target student/session, order, reservation/presentation state and audit events. Student-facing queries must return only the assigned prompt and permitted fields; evaluator-only reference answers/rubrics must be denied by RLS to student roles. Use an atomic trusted RPC/Edge Function to reserve pinned questions before random allocation. Enforce one question ID per student per campaign with database constraints and test concurrent reservations. Pinned questions count toward capacity and the configured per-student question count. Never expose service-role credentials in Android/PWA code and never silently substitute a failed pinned question.


## Online-only behavior
All authentication, protected-data access, file upload, course processing, question creation/generation, enrollment, Viva, answer submission, evaluation, live monitoring and reports require Internet. No offline drafts or mutation queue. After reconnect, refetch server-authoritative state; preserve only acknowledged writes. Server deadlines do not reset. See `ONLINE_ONLY_AND_RECOVERY.md`.

## PDF/image upload acceptance
- Store original PDF/JPG/JPEG/PNG/WebP files in private Supabase Storage buckets; validate MIME, size, checksum and ownership before finalizing metadata.
- PostgreSQL stores metadata (owner, course/topic, object path, version/hash, size/type, processing state, timestamps), extracted text/chunks, page/section provenance and OCR confidence. Do not store large binary files in relational rows.
- Use secure signed URLs only after authorization; never public buckets by default.
- Processing is asynchronous and status-driven: uploaded → validating → extracting/OCR → chunking/indexing → ready or failed/needs-review. Only ready approved content is retrieved for AI.
- Handle scanned PDFs, multi-page files, Bangla/English text, tables, diagrams, equations and code honestly; flag unsupported/low-confidence extraction for Teacher review.
- Retry/resume interrupted uploads only after Internet returns; verify object and checksum before marking success.
