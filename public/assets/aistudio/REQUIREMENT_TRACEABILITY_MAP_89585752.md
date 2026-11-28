# REQUIREMENT TRACEABILITY MAP

Use stable IDs in code comments only where useful, tests, checklist and reports. Exact implementation paths are filled after Phase 0 repository inspection; do not invent paths. Initial status for a fresh audit is `Not Tested`, not `Passed`.

| ID | Mandatory capability | Authoritative detailed reference | Evidence required |
|---|---|---|---|
| FLOW-01 | Complete install-to-result journey for Student, Teacher and Platform Admin | `USER_JOURNEY_WORKFLOW.md`; Full Reference §§2–16 | Android/PWA E2E journey tests |
| DESIGN-01 | Reference-led scholarly editorial UI; Student Practice Studio cards; same brand with distinct Teacher/Admin workspaces; responsive/a11y screenshot evidence | `DESIGN_REFERENCE_SPEC.md`; Compact Master §9; Full Reference §§0.5, 16 | Android/PWA screenshots at phone/tablet/desktop + interaction/accessibility tests |
| PORTAL-01 | Student + Teacher/Admin entry on launch; shared design system, separate role flows | Compact Master §2; Full Reference §2, §3, §16 | Android/PWA screen test; role-negative tests |
| ROLE-01 | Platform Admin/Teacher/Student roles, identity and server authorization | Full Reference §3, §13.4, §15 | RLS/API allow-deny matrix |
| STUDENT-01 | Profile, academic details, login/verification, enrollment | Full Reference §3–4 | registration and enrollment E2E |
| TEACHER-01 | Course/topic/material and campaign setup | Full Reference §4, §16 | Teacher E2E |
| TQ-01 | Manual questions, review, approval, versioning, assign/pin, verbatim Text/Voice delivery | Full Reference §5.6 | question delivery E2E + RLS + concurrency |
| QSRC-01 | Unified three-source generation engine and Mixed combinations | Compact Master §4; Full Reference §1.4, §18.2B | all source combinations + official approval E2E |
| QSRC-A | PDF/image-grounded question generation from Supabase course materials | Full Reference §1.4, §13.3, §24 DIF-01 | extraction/OCR/retrieval/provenance tests |
| QSRC-B | Runtime online search/retrieval with exact citations | `ONLINE_RESOURCE_QUESTION_GENERATION.md`; Full Reference §1.4 | provider/citation/security/quota tests |
| QSRC-C | Teacher-authored question source | Full Reference §5.6; `SUPABASE_IMPLEMENTATION_GUIDE.md` | author/approve/assign E2E |
| QSRC-MIX | Individual source selection + Mixed A+B/A+C/B+C/A+B+C | Full Reference §1.4; online guide | all four mixed combinations |
| FILE-01 | PDF/image upload, private storage, Postgres metadata, extraction/OCR, retry | `SUPABASE_IMPLEMENTATION_GUIDE.md`; Full Reference §1.4, §13 | real upload/storage/processing tests |
| CAMP-01 | Campaign lifecycle, sharing, link, QR, enrollment | Full Reference §4 | publish/share/join E2E |
| ALLOC-01 | Pinned-first + campaign-wide unique allocation + capacity/concurrency | Full Reference §5, §18.2 | at least 10 distinct race/batch scenarios |
| TIMER-01 | Server-authoritative per-question timer and idempotent submission | Full Reference §6 | restart/network/clock/deadline tests |
| AI-01 | Intent, semantic evaluation, scoring, Exam/Practice, follow-up/adaptive | Full Reference §7, §14 | grounded answer-evaluation suite |
| PEAS-01 | Real Performance/Environment/Actuator/Sensor mapping and cycle | Full Reference §12 | architecture mapping + runtime tests |
| VOICE-01 | AI TTS + student speech + transcription + spoken feedback | Full Reference §8 | device/browser voice E2E |
| INTEGRITY-01 | Anti-cheating, interruption and false-positive handling | Full Reference §9 | supported-platform tests |
| MONITOR-01 | Teacher live monitor and synchronized structured Student POV | Full Reference §10 | realtime E2E + privacy tests |
| RECORD-01 | Optional consent-based share/record/replay/retention | Full Reference §10 | permission/consent/storage/access tests |
| DASH-01 | Student/Teacher/Admin dashboard, history, analytics, PDF reports | Full Reference §11 | real-data UI + report tests |
| SUPA-01 | Supabase Auth/Postgres/RLS/migrations/Realtime/Storage/Edge Functions | Full Reference §13; Supabase guide | migrations + RLS + integration suite |
| ONLINE-01 | No offline app functionality; connection-required UX | `ONLINE_ONLY_AND_RECOVERY.md`; Full Reference §13.10 | offline block + reconnect/restart tests |
| PWA-01 | Responsive, installable PC PWA sharing same backend/rules | Full Reference §2, §16–17 | desktop browser E2E + parity tests |
| DIF-01 | Course Knowledge Vault extension and grounded retrieval | `PREMIUM_UNIQUE_FEATURES.md`; Full Reference §24 | vault quality/retrieval tests |
| DIF-02 | Evidence-based Concept Mastery Map | `PREMIUM_UNIQUE_FEATURES.md`; Full Reference §24 | sample-size and evidence tests |
| DIF-03 | Misconception detection and smart recovery | `PREMIUM_UNIQUE_FEATURES.md`; Full Reference §24 | false-positive/practice tests |
| DIF-04 | Teach-Back and real-world transfer Viva | `PREMIUM_UNIQUE_FEATURES.md`; Full Reference §24 | Text/Voice E2E and rubric tests |
| DIF-05 | Confidence calibration, separate from marks | `PREMIUM_UNIQUE_FEATURES.md`; Full Reference §24 | privacy/sample-size/no-score-impact tests |
| DIF-06 | Exam blueprint/question bank health audit | `PREMIUM_UNIQUE_FEATURES.md`; Full Reference §24 | capacity/coverage/duplicate tests |
| DIF-07 | Explainable grading and human review/appeal | `PREMIUM_UNIQUE_FEATURES.md`; Full Reference §24 | audit/role/deadline/review tests |
| RELEASE-01 | Android signing/install/update, PWA HTTPS, policies and release documentation | Compact Master §14–16; `SUPERVISOR_ACCEPTANCE_CHECKLIST.md` | release checklist and installation evidence |
| I18N-01 | Complete Bangla/English localization; exact Teacher question wording preserved; language-aware AI/TTS/STT | Compact Master §9; Full Reference §16 | Android/PWA locale + accessibility + mixed-language tests |
| NOTIFY-01 | Persistent, role-secure in-app notifications; optional free/opt-in push | Compact Master §11; Full Reference §11.3 | recipient isolation, idempotency, read/unread, opt-out and deep-link tests |
| QA-10 | Per-feature 10 independent verification checks (distinct passes, not identical repeats) and evidence | Compact Master §0; Full Reference §0.4 | `TEST_PLAN_AND_RESULTS.md` records |
