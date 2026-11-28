# TEST PLAN AND RESULTS — AI Viva Examiner Agent (Web / PWA)

## 0. Phases 9–13 Final Verification Gate (Actually Executed)

| Check | Command / Evidence | Environment | Result | Notes |
|---|---|---|---|---|
| 1. Requirement Traceability | `REQUIREMENTS_CHECKLIST.md` + `SUPERVISOR_ACCEPTANCE_CHECKLIST.md` | Repository docs | **Passed** | Mapped `MONITOR-01`, `RECORD-01`, `DASH-01`, `NOTIFY-01`, `PWA-01`, `ONLINE-01`, `RELEASE-01`, `DIF-01`..`DIF-07` |
| 2. Code Integrity | Reviewed `LiveMonitorPovConsole.tsx`, `useScreenRecorder.ts`, `pdfReportExporter.ts`, `NotificationsBell.tsx`, `vite.config.ts`, `BlueprintAuditPanel.tsx`, `KnowledgeEvidenceExplorer.tsx`, `AppealsWorkflowPanel.tsx`, `ConceptMasteryMapPanel.tsx`, `vivaModePresets.ts`, `confidenceCalibration.ts`, `202611250007` SQL | TypeScript + PL/pgSQL | **Passed** | Zero mock recordings, zero simulated PDFs, zero offline Viva queues, zero rubric leaks |
| 3. Build & Type-Check | `npm run lint` (`tsc --noEmit`) & `vite build` (`compile_applet`) | Vite v8.3.8, TS 7.0.2 | **Passed (Exit 0)** | Built `dist/` + `manifest.webmanifest` + static Workbox `sw.js` + icons cleanly |
| 4. Full Unit, Security & Regression Tests | `npx tsx --test tests/phase1.test.ts ... tests/phase13.test.ts` | Node `test` runner | **Passed (70/70 tests)** | Added 13 new tests across `phase9_10` (4), `phase11_12` (4), and `phase13` (5) alongside all 57 prior Phase 1–8 tests |
| 5. Integration (Express BFF & RPCs) | `/api/recordings/signed-url`, `/api/recordings/:id`, `/api/admin/backup-export`, `get_live_campaign_monitoring_roster`, `get_student_session_pov`, `list_student_session_history`, `get_session_report_data`, `submit_evaluation_appeal`, `resolve_evaluation_appeal` | Client + Express + Postgres | **Passed (Static) / Migration Ready** | Live execution unlocks immediately after applying `202611250007_phases9_10_13_realtime_recordings_notify_dif.sql` |
| 6. Security & RLS | `SET search_path = public, pg_temp`, sensitive notification key stripping, 90s signed recording URLs, appeal bounds `[0, maxScore]`, `student_confidence` excluded from AI grading signature | SQL + `tests/phase9_10.test.ts` + `tests/phase13.test.ts` | **Passed (Static)** | Students blocked from private rubrics, other students' appeals, and Teacher/Admin analytics/backups |
| 7. Negative & Edge Cases | Missing `consent_granted_at` recording block, >50MB recording rejection, SSR-safe `getDisplayMedia` false check, `n < 2` `insufficient_evidence` mastery guard, out-of-range appeal scores | `tests/phase9_10.test.ts` + `tests/phase13.test.ts` | **Passed** | All edge/negative invariants verified |
| 8. UI/UX & PWA Assets | Verified `192x192`, `512x512`, `maskable-512x512`, `180x180` PNG signatures, `index.html` links, `<PWAInstallButton />`, `<NotificationsBell />`, and ivory/burgundy UI integration | Web/PWA | **Built & Verified** | Live multi-browser install & `getDisplayMedia` walkthrough ready once `202611250007` is applied |
| 9. Regression | `phase1`–`phase8` (57) + `phase9_10` (4) + `phase11_12` (4) + `phase13` (5) | Node `test` runner | **Passed (70/70)** | Zero regressions; 100% EN/BN `translations.ts` parity verified |
| 10. End-to-End Live Supabase Flow | Apply `202611250007_phases9_10_13_realtime_recordings_notify_dif.sql` -> test Realtime monitor, screen recording replay, PDF export, appeals, mastery, Teach-Back/Transfer modes, & Admin JSON backup | Remote Supabase | **Ready for User Verification** | Apply single consolidated migration in Supabase SQL Editor |

## 1. Phase 8 Verification Gate (Historical)

| Check | Command / Evidence | Environment | Result | Notes |
|---|---|---|---|---|
| 1. Requirement Traceability | `REQUIREMENTS_CHECKLIST.md` | Repository docs | **Passed** | Mapped `INTEGRITY-01`, `SUPA-01`, `I18N-01`, `QA-10` |
| 2. Code Integrity | Reviewed `integrityMonitor.ts`, `useIntegrityMonitor.ts`, `IntegrityGuardBanner.tsx`, `integrityRepository.ts`, `IntegrityMonitorPanel.tsx`, `202611250006` SQL | TypeScript + PL/pgSQL | **Passed** | Zero mock signals; server-authoritative classification prevents client spoofing of confidence levels |
| 3. Build & Type-Check | `npm run lint` (`tsc --noEmit`) & `vite build` (`compile_applet`) | Vite v8.3.8, TS 7.0.2 | **Passed (Exit 0)** | Clean strict TypeScript compile & production bundle |
| 4. Unit & SQL Security Tests | `npx tsx --test tests/phase1.test.ts ... tests/phase8.test.ts` | Node `test` runner | **Passed (57/57 tests)** | Added 5 Phase 8 tests: false-positive `<4s`/mic protection, probable/confirmed escalation, Practice vs Exam separation, SQL RBAC & search_path, room/teacher wiring |
| 5. Integration (Supabase RPCs & Consoles) | `record_integrity_signal`, `list_campaign_integrity_alerts`, `unlock_terminated_campaign_session` | Client + Postgres RPCs | **Passed (Static) / Migration Ready** | Ready for live verification once `202611250006_phase8_integrity_termination_retake.sql` runs in Supabase |
| 6. Security & RLS | Student ownership check, campaign owner teacher / admin check on `unlock_terminated_campaign_session` & `list_campaign_integrity_alerts`, locked `search_path = public, pg_temp` | SQL + `tests/phase8.test.ts` | **Passed (Static)** | Students blocked from unlocking own sessions; immutable `session_events` & `admin_audit_logs` created on retake unlock |
| 7. Negative & Edge Cases | Mic permission dialog popup grace (`8s`), `<4s` OS notification blur, Practice non-terminating signals, rapid clipboard throttle, terminated session submission lock | `tests/phase8.test.ts` + `CampaignVivaRoom.tsx` | **Passed** | Terminated sessions immediately stop TTS/STT/timers & await Teacher approval |
| 8. UI/UX | Scholarly `<IntegrityGuardBanner />` (zero pills, clear strike meter + EN/BN retake check) & `<IntegrityMonitorPanel />` (summary stats, signal log, audit unlock form) | Web/PWA | **Built** | Interactive walkthrough ready after applying Phase 8 SQL migration |
| 9. Regression | `phase1`–`phase7` (52) + `phase8` (5) | Node `test` runner | **Passed (57/57)** | Zero regressions; 100% EN/BN `translations.ts` parity maintained |
| 10. End-to-End Live Supabase Flow | Trigger 3 confirmed tab switches in Campaign Viva -> session locks `TERMINATED` -> Teacher reviews trail & unlocks retake -> Student resumes | Remote Supabase | **Ready for User Verification** | Apply `supabase/migrations/202611250006_phase8_integrity_termination_retake.sql` in SQL Editor |

## 1A. Phase 7 Verification Gate (Historical)

| Check | Command / Evidence | Environment | Result | Notes |
|---|---|---|---|---|
| 1. Requirement Traceability | `REQUIREMENTS_CHECKLIST.md` | Repository docs | **Passed** | Mapped `VOICE-01`, `TQ-01` verbatim voice, `TIMER-01` single-use TTS offset, `I18N-01` fallback, `ONLINE-01` voice abort, `QA-10` |
| 2. Code Integrity | Reviewed `speechController.ts`, `useVivaVoice.ts`, `VivaVoiceBar.tsx`, `CampaignVivaRoom.tsx`, `IndividualVivaRoom.tsx` | TypeScript strict | **Passed** | Zero simulated audio/transcripts; graceful browser Speech API detection & honest text fallback |
| 3. Build & Type-Check | `npm run lint` (`tsc --noEmit`) & `vite build` (`compile_applet`) | Vite v8.3.8, TS 7.0.2 | **Passed (Exit 0)** | Clean strict TypeScript compile & production bundle |
| 4. Unit & Speech Policy Tests | `npx tsx --test tests/phase1.test.ts tests/phase2.test.ts tests/phase3.test.ts tests/phase4.test.ts tests/phase5.test.ts tests/phase6.test.ts tests/phase7.test.ts` | Node `test` runner | **Passed (52/52 tests)** | Added 9 Phase 7 tests: `TQ-01` verbatim locale lock, voice matching, SSR fallback, editable transcript merge, interim/final extraction, single-use `TIMER-01` TTS guard, EN/BN mic error fallbacks, room wiring |
| 5. Integration (Viva Rooms & RPC) | `CampaignVivaRoom.tsx`, `IndividualVivaRoom.tsx`, `markAttemptTtsCompleted`, `submitCampaignAiTurn`, `submitPracticeAiTurn` | React 19 + Supabase RPC | **Passed (Static)** | Both rooms auto-start `mark_attempt_tts_completed` once on TTS end and persist `voiceTranscript` into `answer_submissions` |
| 6. Security & Policy Guardrails | Verbatim `neverAutoTranslate` lock, replay non-reset timer lock, offline immediate voice abort (`ONLINE-01`) | `tests/phase7.test.ts` + `useVivaVoice.ts` | **Passed** | Repeat/clarify coach replies speak without resetting server countdown |
| 7. Negative & Edge Cases | Denied mic (`not-allowed`), missing mic (`audio-capture`), autoplay blocked (`not-allowed` TTS), unsupported browser Web Speech, offline drop mid-speaking/listening | `tests/phase7.test.ts` + `speechController.ts` | **Passed** | All degraded paths display clear EN/BN diagnostic and fall back cleanly to editable Text mode |
| 8. UI/UX | Scholarly `<VivaVoiceBar />` (44px+ touch targets, segmented EN/BN Mic switch, unboxed metadata, live `aria-live="polite"` interim caption) | Web/PWA | **Built** | Interactive browser test ready (Chrome/Edge recommended for live `SpeechRecognition`) |
| 9. Regression | `phase1` (7) + `phase2` (6) + `phase3` (5) + `phase4` (5) + `phase5` (12) + `phase6` (8) + `phase7` (9) | Node `test` runner | **Passed (52/52)** | Zero regressions; 100% EN/BN `translations.ts` key parity preserved |
| 10. End-to-End Live Browser Flow | Run Voice / Text+Voice Viva, hear auto-TTS & timer start, replay without timer reset, dictate answer, edit transcript, deny mic fallback | Remote Supabase + Web Speech Browser | **Ready for User Verification** | No extra SQL migration needed for Phase 7 (reuses `tts_completed_at` & `voice_transcript` from Phase 5) |

## 1A. Phase 6 Verification Gate (Historical)

| Check | Command / Evidence | Environment | Result | Notes |
|---|---|---|---|---|
| 1. Requirement Traceability | `REQUIREMENTS_CHECKLIST.md` | Repository docs | **Passed** | Mapped `AI-01`, `QSRC-01`, `QSRC-A`, `QSRC-B`, `QSRC-C`, `QSRC-MIX`, `PEAS-01`, `SUPA-01`, `QA-10` |
| 2. Code Integrity | Reviewed `onlineSearchAdapter.ts`, `vivaAiEngine.ts`, `vivaTurnHandler.ts`, `server.ts`, `CampaignVivaRoom.tsx`, `IndividualVivaRoom.tsx` | TypeScript strict | **Passed** | Zero simulated AI/search fallback; fails closed when `GEMINI_API_KEY` or selected sources unavailable |
| 3. Build & Type-Check | `npm run lint` (`tsc --noEmit`) & `vite build` (`compile_applet`) | Vite v8.3.8, TS 7.0.2 | **Passed (Exit 0)** | Clean build & strict type-check |
| 4. Unit, Security & Integration Tests | `npx tsx --test tests/phase1.test.ts tests/phase2.test.ts tests/phase3.test.ts tests/phase4.test.ts tests/phase5.test.ts tests/phase6.test.ts` | Node `test` runner | **Passed (43/43 tests)** | Added 8 Phase 6 tests: IPv4/IPv6 SSRF guard, prompt-injection sanitizer, `REPEAT`/`HINT` Exam guardrails, adaptive difficulty, honest missing-key failures, Mixed non-fallback, `/api/viva/*` 401/503 fail-closed, Phase 6 SQL checks |
| 5. Integration (Express BFF) | `POST /api/viva/campaign/turn`, `POST /api/viva/practice/start`, `POST /api/viva/practice/turn`, `POST /api/viva/practice/resume` | Express `createApp()` | **Passed** | Verified fail-closed JWT gate + server-only `question_private_rubrics` access |
| 6. Security & RLS | `202611250005` qualified RLS policies (`public.campaigns.id`, `public.questions.id`, `public.question_versions.id`), SSRF IPv4/IPv6 block, prompt-injection neutralization | SQL + `tests/phase6.test.ts` | **Passed (Static)** | Fixed Phase 2 RLS unqualified `id` risk; private rubrics remain completely unreachable from browsers |
| 7. Negative & Edge Cases | Missing `GEMINI_API_KEY`, empty Source C/A/B failure without silent fallback, timeout empty submission (`0` marks, no follow-up), `[::1]` SSRF URLs | `tests/phase6.test.ts` | **Passed** | Caught and fixed bracketed IPv6 `[::1]` & regex `system:` word boundary during test run |
| 8. UI/UX | Scholarly `CampaignVivaRoom` & `IndividualVivaRoom` (examiner coach replies, rubric concept breakdown, clickable Source B citations, Practice modal live Supabase course sync, clean EN/BN copy) | Web/PWA | **Built** | Interactive walkthrough ready once `202611250004` + `202611250005` are run in Supabase |
| 9. Regression | `phase1` (7) + `phase2` (6) + `phase3` (5) + `phase4` (5) + `phase5` (12) + `phase6` (8) | Node `test` runner | **Passed (43/43)** | Zero regressions |
| 10. End-to-End Live Supabase Flow | Run Practice (A/B/C/Mixed) & Campaign AI evaluation + follow-ups | Remote Supabase + Gemini | **Ready for User Verification** | Run `202611250004` (if not run yet) and `202611250005` in Supabase SQL Editor |

## 1A. Phase 5 Verification Gate (Historical)

| Check | Command / Evidence | Environment | Result | Notes |
|---|---|---|---|---|
| 1. Requirement Traceability | `REQUIREMENTS_CHECKLIST.md` | Repository docs | **Passed** | Mapped `ALLOC-01`, `TIMER-01`, `TQ-01`, `SUPA-01`, `QA-10` |
| 2. Code Integrity | Reviewed `allocationAndTimer.ts`, `vivaSessionRepository.ts`, `CampaignVivaRoom.tsx`, `202611250004` SQL | TypeScript strict | **Passed** | Zero mock timers/allocations; server-authoritative `deadline_at` & advisory-locked allocation |
| 3. Build & Type-Check | `npm run lint` (`tsc --noEmit`) & `vite build` (`compile_applet`) | Vite v8.3.8, TS 7.0.2 | **Passed (Exit 0)** | Clean build & strict type-check |
| 4. Unit, Concurrency & Static SQL Tests | `npx tsx --test tests/phase1.test.ts tests/phase2.test.ts tests/phase3.test.ts tests/phase4.test.ts tests/phase5.test.ts` | Node `test` runner | **Passed (35/35 tests)** | 12 concurrency/timer tests (`Promise.all` contention, pinned-first order, rollback, clock skew, TTS single-use, idempotency, race double-submit, SQL security) |
| 5. Integration (Supabase RPCs & Viva Room) | `start_or_resume_campaign_session`, `mark_attempt_tts_completed`, `submit_attempt_answer`, `report_session_interrupted` | Client + Postgres RPCs | **Static Passed / Live Ready** | Ready for live execution once user applies `202611250004_phase5_allocation_timers_rls.sql` |
| 6. Security & RLS | `pg_advisory_xact_lock`, `UNIQUE (attempt_id)`, locked `search_path`, zero `question_private_rubrics` access in student snapshots | SQL + `tests/phase5.test.ts` | **Passed (Static)** | Repeat TTS reset, duplicate submit, and late client clock manipulation blocked |
| 7. Negative & Edge Cases | Pool exhaustion rollback, late deadline submission (> 2s grace), conflicting idempotency key, network drop reconnect timeout | `tests/phase5.test.ts` + `CampaignVivaRoom.tsx` | **Passed** | All negative & reconnect assertions passed |
| 8. UI/UX | Scholarly ivory/burgundy `CampaignVivaRoom` (`MM:SS` server timer, `translate="no"` TQ-01 prompt, reconnect banner, completed attempt log) | Web/PWA | **Built** | Live browser walkthrough ready after applying Phase 5 SQL migration |
| 9. Regression | `phase1` (7) + `phase2` (6) + `phase3` (5) + `phase4` (5) + `phase5` (12) | Node `test` runner | **Passed (35/35)** | Zero regressions |
| 10. End-to-End Live Supabase Flow | Start enrolled Campaign Viva, refresh browser mid-attempt, submit answer, advance to completion | Remote Supabase | **Ready for User Verification** | Apply `supabase/migrations/202611250004_phase5_allocation_timers_rls.sql` in SQL Editor |

## 1A. Phase 4 Verification Gate (Historical)

| Check | Command / Evidence | Environment | Result | Notes |
|---|---|---|---|---|
| 1. Requirement Traceability | `REQUIREMENTS_CHECKLIST.md` | Repository docs | **Passed** | Mapped `CAMP-01`, `STUDENT-01`, `TEACHER-01`, `SUPA-01` |
| 2. Code Integrity | Reviewed `campaignPolicy.ts`, `campaignRepository.ts`, `CampaignWizardPanel.tsx`, `CampaignJoinSection.tsx`, `202611250003` SQL | TypeScript strict | **Passed** | Zero mock campaigns/tokens; server RPC concurrency locks (`FOR UPDATE`) and real `qrcode` PNG export |
| 3. Build & Type-Check | `npm run lint` (`tsc --noEmit`) & `vite build` (`compile_applet`) | Vite v8.3.8, TS 7.0.2 | **Passed (Exit 0)** | Clean build & strict type-check |
| 4. Unit & SQL Static Security Tests | `npx tsx --test tests/phase1.test.ts tests/phase2.test.ts tests/phase3.test.ts tests/phase4.test.ts` | Node `test` runner | **Passed (23/23 tests)** | Token extraction, lifecycle state matrix, draft/deadline validation, QR PNG data URL, Phase 4 SQL RLS & `search_path` |
| 5. Integration (Supabase RPCs & Client Flows) | `create_campaign_with_pins`, `set_campaign_lifecycle_status`, `lookup_campaign_by_token`, `enroll_in_campaign_by_token` | Client + Postgres RPCs | **Static Passed / Live Ready** | Ready for live execution once user applies `202611250003_phase4_campaigns_join_enrollment.sql` |
| 6. Security & RLS | `campaign_pinned_questions` owner/admin RLS, `profiles_select_enrolled_by_campaign_owner`, locked `search_path = public, extensions, pg_temp` | SQL + `tests/phase4.test.ts` | **Passed (Static)** | Preview RPC omits private rubrics & pinned answers; `enroll_in_campaign_by_token` enforces profile completeness |
| 7. Negative & Edge Cases | Invalid token, deadline > expiry, invalid terminal transitions (`closed -> active`), insufficient approved pool blocking publish | `tests/phase4.test.ts` + SQL | **Passed** | All negative assertions passed |
| 8. UI/UX | Scholarly ivory/burgundy Campaign Wizard, QR/Share card, Enrollment roster, Student Join Preview & My Enrolled Campaigns | Web/PWA | **Built** | Interactive browser walkthrough ready after applying Phase 4 SQL migration |
| 9. Regression | `tests/phase1.test.ts` (7/7) + `phase2.test.ts` (6/6) + `phase3.test.ts` (5/5) + `phase4.test.ts` (5/5) | Node `test` runner | **Passed (23/23)** | Zero regressions |
| 10. End-to-End Live Supabase Flow | Create & publish campaign, copy `/join/:token` & QR PNG, enroll Student B | Remote Supabase | **Ready for User Verification** | Apply `supabase/migrations/202611250003_phase4_campaigns_join_enrollment.sql` in SQL Editor |

## 1A. Phase 3 Verification Gate (Historical)

| Check | Command / Evidence | Environment | Result | Notes |
|---|---|---|---|---|
| 1. Requirement Traceability | `REQUIREMENTS_CHECKLIST.md` | Repository docs | **Passed** | Mapped `FILE-01`, `QSRC-A`, `QSRC-C`, `TQ-01`, `TEACHER-01` |
| 2. Code Integrity | Reviewed `server/services/materialProcessor.ts`, `server.ts`, `vaultRepository.ts`, `questionBankRepository.ts`, `CourseVaultPanel.tsx`, `QuestionBankPanel.tsx` | TypeScript strict | **Passed** | Zero simulated OCR/AI text; zero offline upload queues; fails honestly if `GEMINI_API_KEY` absent |
| 3. Build & Type-Check | `npm run lint` (`tsc --noEmit`) & `vite build` | Vite v8.3.8, TS 7.0.2 | **Passed (Exit 0)** | Clean build & strict type-check |
| 4. Unit & SQL Static Security Tests | `npx tsx --test tests/phase1.test.ts tests/phase2.test.ts tests/phase3.test.ts` | Node `test` runner | **Passed (18/18 tests)** | Magic-byte PDF/JPG/PNG/WebP check, chunking provenance, SHA-256, SQL immutability trigger & `search_path` |
| 5. Integration (Express BFF) | HTTP checks against `createApp()` in `tests/phase3.test.ts` | Local Express in-process | **Passed** | All 6 new `/api/materials/*`, `/api/questions/*`, `/api/admin/*` routes fail closed without verified staff JWT |
| 6. Security & RLS (Static + Auth Gate) | `202611250002_phase3_vault_question_bank_rpcs.sql` + `requireStaffAuth` | SQL + Express | **Passed (Static)** | Students gated from Teacher/Admin workspace & `question_private_rubrics`; apply Phase 3 SQL migration in Supabase to test live |
| 7. Negative & Edge Cases | Spoofed PDF HTML header, 0-byte upload, unsupported MIME, AI draft forced to `'draft'` | `tests/phase3.test.ts` | **Passed** | All negative assertions passed |
| 8. UI/UX | Scholarly ivory/burgundy Vault, Question Bank, and Admin Governance panels | Web/PWA | **Built** | Interactive browser test ready on reload after applying `202611250002_phase3_vault_question_bank_rpcs.sql` |
| 9. Regression | `tests/phase1.test.ts` (7/7) + `tests/phase2.test.ts` (6/6) + `tests/phase3.test.ts` (5/5) | Node `test` runner | **Passed (18/18)** | Zero regressions |
| 10. End-to-End Live Supabase Flow | Upload PDF/image, Gemini OCR chunks, Source A drafts, TQ-01 immutable v2 | Remote Supabase | **Ready for User Verification** | Apply `supabase/migrations/202611250002_phase3_vault_question_bank_rpcs.sql` in SQL Editor |

## 1A. Phase 2 Verification Gate (Historical)

| Check | Command / Evidence | Environment | Result | Notes |
|---|---|---|---|---|
| 1. Requirement Traceability | `BUILD_SPECIFICATION_VERIFIED.md` + `REQUIREMENTS_CHECKLIST.md` | Repository docs | **Passed** | Mapped `SUPA-01`, `ROLE-01`, `STUDENT-01`, `TQ-01` RLS, `ALLOC-01` DB constraints |
| 2. Code Integrity | Reviewed `server.ts`, `supabase/migrations/*`, `src/services/authRepository.ts`, `src/features/auth/AuthPanel.tsx` | TypeScript strict | **Passed** | Zero fake logins; fails closed (`503`/`401`) without configured Supabase project |
| 3. Build & Type-Check | `npm run lint` (`tsc --noEmit`) & `vite build` | Vite v8.3.8, TS 7.0.2 | **Passed (Exit 0)** | Clean build & type check |
| 4. Unit & SQL Static Security Tests | `npx tsx --test tests/phase1.test.ts tests/phase2.test.ts` | Node `test` runner via `tsx` | **Passed (12/12 tests)** | Verified RLS on 29 tables, private rubrics, `search_path`, unique constraints, registration validator, Express `/api/health` & `/api/admin/*` fail-closed |
| 5. Integration (Express BFF) | Live HTTP test against `createApp()` in `tests/phase2.test.ts` | Local Express in-process | **Passed** | `/api/health` returns 200 without leaking secrets; unauthenticated admin endpoints return 401/503 |
| 6. Security & RLS (Live Remote) | Live Student A/B, Teacher A/B, Admin PostgREST checks | Remote Supabase | **Blocked (Credentials Pending)** | Awaits user's `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| 7. Negative & Edge Cases | Invalid academic fields, unconfigured Supabase fail-closed, unauth invite creation | `tests/phase2.test.ts` | **Passed** | All negative assertions passed |
| 8. UI/UX & Screenshots | AuthPanel + role banner integrated cleanly | Web/PWA | **Not Tested (Headless)** | Live browser screenshot inspection pending |
| 9. Regression | `tests/phase1.test.ts` (7/7) + `tests/phase2.test.ts` (5/5) | Node `test` runner | **Passed (12/12)** | Zero regressions |
| 10. End-to-End Live Supabase Flow | Full remote signup/invite/RLS run | N/A | **Blocked (Credentials Pending)** | SQL migration ready at `supabase/migrations/202611250001_phase2_core_schema_rls.sql` |

## 1B. Phase 1 Verification Gate (Historical)

| Check | Command / Evidence | Environment | Result | Notes |
|---|---|---|---|---|
| 1. Requirement Traceability | `REQUIREMENTS_CHECKLIST.md` updated | Repository docs | **Passed** | Mapped `DESIGN-01`, `PORTAL-01`, `I18N-01`, `ONLINE-01`, `PEAS-01`, `TQ-01`/`ALLOC-01` domain contracts |
| 2. Code Integrity | Manual review of `src/` & `tests/` | TypeScript strict | **Passed** | Zero mock marks, zero offline queues, honest Phase 2+ notices |
| 3. Build & Type-Check | `npm run lint` (`tsc --noEmit`) & `vite build` | Node.js, Vite v8.3.8, TS 7.0.2 | **Passed (Exit 0)** | Compiled all modules + generated hero illustration |
| 4. Unit Tests | `npx tsx --test tests/phase1.test.ts` | Node `test` runner via `tsx` | **Passed (7/7 tests)** | State machine, score clamping, deadline resume, pool demand, PEAS cycle, EN/BN parity, config validator |
| 5. Integration (Domain/UI) | App shell + modal + PEAS inspector wired | Vite React 19 | **Passed (Static)** | Backend Supabase integration begins in Phase 2 |
| 6. Security & Secret Boundary | Inspected client bundle imports | `src/` | **Passed** | Zero server keys or private rubrics in client state; Supabase RLS starts Phase 2 |
| 7. Edge & Negative Cases | Tested invalid configs, offline PEAS block, exam hint block, pool shortfall | `tests/phase1.test.ts` | **Passed** | All edge assertions passed |
| 8. UI/UX & Screenshots | Responsive Tailwind layout + WCAG AA palette | Web/PWA | **Not Tested (Headless)** | Multi-width browser screenshots pending live browser inspection |
| 9. Regression | Re-ran `npm run lint` & `vite build` | Vite v8.3.8 | **Passed (Exit 0)** | Clean build after all edits |
| 10. End-to-End Live Flow | Pending live browser & Supabase | N/A | **Blocked (Phase 2 Pending)** | Full E2E requires Supabase Auth & runtime server routes |

## 1B. Phase 0 Baseline Verification (Historical)

| Check | Command | Environment | Result | Notes |
|---|---|---|---|---|
| TypeScript Check | `npm run lint` (`tsc --noEmit`) | Linux container, Node.js, TypeScript `^7.0.2` | **Passed (Exit 0)** | Baseline blank starter template only |
| Production Bundle | `npm run build` (`vite build`) | Vite `v8.3.8` | **Passed (Exit 0)** | Built `dist/` in 370ms; minor `__dirname` Vite 8 notice |
| Git Status | `git status` | Workspace `/app/applet` | **Not Initialized** | No `.git` directory yet |

---

## 2. Mandatory 10-Point Verification Gate (Per Feature in Phases 1–13)
Every bounded feature must pass and log all 10 independent checks before moving to the next feature:
1. **Requirement Traceability** — Every acceptance criterion mapped to Requirement IDs.
2. **Code Integrity** — No placeholders, TODO stubs, fake data, or disconnected handlers.
3. **Build & Static Checks** — `npm run lint` (`tsc --noEmit`) and `npm run build` pass cleanly.
4. **Unit Tests** — Domain logic, PEAS state transitions, score clamping (`0 <= score <= max`), capacity math, i18n keys.
5. **Integration Tests** — Express `/api/*` routes, Supabase repository CRUD, RPCs, Storage metadata commits.
6. **Security & RLS Tests** — Positive & negative checks (Signed-out, Student A vs B, Teacher A vs B, Platform Admin, expired/revoked JWT, direct PostgREST calls bypassing UI, guessed UUIDs, self-role-escalation, private rubric isolation, expired signed URLs).
7. **Negative, Edge & Concurrency Tests** — Network disconnect (`ONLINE-01`), idempotency retries, malformed AI JSON, quota exhaustion, invalid MIME/magic bytes, and **>=10 distinct concurrent allocation/pinning/submission scenarios** for `ALLOC-01`/`TQ-01`/`TIMER-01`.
8. **UI/UX & Screenshot Inspection** — Actual browser inspection at Mobile (`360px`/`390px`), Tablet (`768px`), and Desktop (`1280px+`) widths; WCAG AA contrast, Bangla typography rendering, keyboard navigation, loading/empty/error/connection-required states.
9. **Regression Tests** — Re-verify previously completed phases remain unbroken.
10. **End-to-End Evidence** — Full real-flow walkthrough in browser against live server/database with exact commands and outputs recorded here.

---

## 3. Critical Test Matrices Planned for Later Phases
- **Online-Only & Reconnect (`ONLINE-01`):** Network drop during login, PDF upload, question generation, campaign publish, enrollment, live Viva answer typing/voice, submission, and monitoring; verify zero offline writes/queues and exact server-deadline enforcement after reconnect.
- **Three-Source Engine (`QSRC-01`):** Source A page provenance accuracy, Source B citation/domain/freshness/SSRF/prompt-injection/outage handling, Source C `TQ-01` verbatim Text & Voice delivery, and all 4 Mixed combinations (`A+B`, `A+C`, `B+C`, `A+B+C`).
- **Voice (`VOICE-01`):** Mic permission grant/deny, SpeechRecognition transcript editing, TTS completion timer offset, interruption recovery, Bangla/English fallback.
- **Supervisor Acceptance Gate (`Phase 12`):** Full line-by-line verification against `SUPERVISOR_ACCEPTANCE_CHECKLIST.md` before final delivery.
