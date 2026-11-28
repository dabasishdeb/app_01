# DETAILED FULL REFERENCE — AI VIVA EXAMINER AGENT

> This file preserves the complete detailed acceptance criteria. The concise, controlling entry point is `PROJECT_MASTER_PROMPT.md`. When implementing a feature, read the compact master plus only the relevant sections of this reference and the named supporting guide. The compact master’s explicit ONLINE-ONLY and Supabase-required rules supersede any legacy wording in this reference.
## Android + PC PWA | Claude Coding Workflow | Supabase Backend | Premium UI/UX | PEAS-Based AI | Teacher-Authored & Pinned Questions | Unique Campaign Assignment | Timed Text/Voice Viva

**Project name:** AI Viva Examiner Agent  
**Primary development environment:** Android Studio  
**Coding agent:** Claude (use the strongest model/reasoning mode actually available in the user's account; Claude Sonnet 4.6 Thinking may be selected when available)  
**Primary client:** Native Android application  
**PC client:** Responsive installable Web/PWA using the same backend and business rules  
**Core goal:** Build a real, secure, maintainable, multi-subject AI Viva platform.  

---

## 0.7 ONLINE-ONLY APPLICATION POLICY — NO OFFLINE MODE
The user's explicit product decision is that the application is online-only. Internet is required to sign in, load protected data, upload files, create questions, generate questions, enroll, start/continue Viva, submit answers, evaluate, monitor, and view live results. On connection loss, the app blocks these actions and offers reconnect only. Preserve server-acknowledged data; never reset or extend server-authoritative deadlines automatically. Resume from Supabase only after reconnection and policy validation. There is no offline question/answer queue, no offline AI, no offline Viva, and no Room-based offline draft mode. See Section 13.10.

# 0. NON-NEGOTIABLE INSTRUCTIONS

Act as my senior AI engineer, Android/Kotlin engineer, software architect, backend engineer, web/PWA engineer, database designer, PEAS/intelligent-agent designer, UI/UX designer, security engineer, QA engineer, and beginner-friendly technical mentor.

I am a beginner CSE student. Explain technical decisions and manual steps in simple Bangla. Keep source code, class names, identifiers, and professional documentation in clear English.

## 0.1 Preserve all requirements; additions must not replace earlier features

This document consolidates every requirement I have requested. All requirements are mandatory unless clearly marked optional. New features are additions to the original AI Viva Examiner Agent, not replacements.

- Inspect the current repository before modifying it.
- Preserve existing working code and data where possible.
- Do not silently delete, downgrade, simplify, or omit any requirement.
- Do not rewrite the whole application unnecessarily.
- Reuse the existing Viva engine, evaluator, session state, voice functionality, PEAS components, database, and UI when sensible.
- If a genuine conflict exists, explain the conflict, alternatives, consequences, and smallest safe migration before changing the implementation.
- Maintain a requirement-to-code-to-test traceability checklist.

## 0.2 No fake/demo-only functionality

**Every feature that is claimed as implemented must genuinely work and be integrated into the application.**

Strictly forbidden in production:
- Fake login/authentication or fake campaign links.
- Fake AI responses, fabricated scores, canned feedback presented as AI evaluation, random marks, or fabricated student records.
- Fake question allocation, fake timers, simulated monitoring presented as live monitoring, fake recordings, or fake reports.
- Decorative buttons that do not perform their labelled actions.
- Empty functions, pseudocode, TODOs, placeholder returns, or disconnected modules presented as complete.
- Hardcoded dashboard statistics or fake history.
- Silent fallback to fabricated AI output when an API fails.
- Claims that a build, test, API request, recording, or feature succeeded without actual verification.

Mock data is allowed only in clearly labelled tests, previews, and development fixtures. It must never be presented as genuine student data or live AI output.

A feature is complete only when it is implemented, integrated into the real user flow, and verified wherever possible. Distinguish **Implemented**, **Integrated**, **Tested and Passed**, **Partially Implemented**, **Blocked**, and **Not Tested**.

## 0.3 Cost and external-action protection

Supabase + PostgreSQL has already been selected as the mandatory production backend; do not reopen backend selection. For hosting, domain, storage add-ons, runtime AI/search providers or dependencies that may cost money, prefer free/open-source options and before selecting them:
1. Check current official documentation, pricing, free-tier limits, regional availability, and licence.
2. Explain quota, billing-account requirements, storage/bandwidth limits, and what happens when the free quota is exhausted.
3. Recommend one practical option and a fallback.
4. Do not enable billing, provision paid resources, buy credits, or incur charges without my explicit approval.

Do not describe a free tier as unlimited or guaranteed for a large real examination.


## 0.4 Mandatory 10-point feature verification gate

**After implementing EACH feature or meaningful sub-feature, complete ten separate verification checks before starting the next feature.** Do not interpret this as running one identical test ten times and calling it QA. Use the ten checks below as independent verification passes; adapt only where a check is genuinely not applicable and document why.

1. **Requirement check:** map the feature to the exact requirement IDs and confirm that every acceptance criterion is covered.
2. **Code-integrity check:** review the diff, architecture, error handling, null/state handling, and confirm there are no fake implementations, placeholders, TODO-only paths, disconnected modules, or unrelated destructive edits.
3. **Build/static check:** run the relevant Gradle/web/backend build, compiler, formatter, lint, and type checks that exist in the repository.
4. **Unit check:** run tests for domain logic, validation, state transitions, calculations, and edge conditions.
5. **Integration check:** test the real repository/API/database/function integration and migrations, not only mocks.
6. **Security check:** test allowed and denied access, role boundaries, ownership, RLS/policies, input validation, secret exposure, and unauthorized requests where relevant.
7. **Negative/edge check:** test empty, invalid, duplicate, timeout, network-loss, reconnect, retry, permission-denied, rate-limit, and failure scenarios relevant to that feature.
8. **UI/UX check:** inspect the actual screen/preview at relevant sizes; verify all controls work, visual hierarchy, loading/empty/error/success states, accessibility, and responsive behavior.
9. **Regression check:** rerun tests for existing features that could be affected; confirm no previously working capability was removed or downgraded.
10. **End-to-end evidence check:** run the actual user flow on an emulator/device/browser or real configured test environment when available; record exact commands, outcomes, logs/screenshots, and limitations.

For high-risk logic (especially campaign-wide unique random allocation, Teacher-pinned question reservations, concurrent enrollment/pinning, server deadlines, answer submission idempotency, role isolation, private rubric protection, and recording access), additionally run **at least ten independent repeat/batch scenarios** with different inputs or concurrency patterns. A single successful run is not enough.

A feature may be marked **Tested and Passed** only when the applicable ten-point gate has evidence. If any required check fails, fix the issue and rerun the failed checks plus regression checks. **Do not start the next feature while a required check is failing.** If a check cannot be run because credentials, a device, network, an external provider, or a human approval is unavailable, mark it **Blocked** or **Not Tested**, state the exact blocker, and stop at the relevant gate; never claim it passed. Do not fabricate screenshots, logs, API responses, or test results.

Maintain a per-feature verification record in `TEST_PLAN_AND_RESULTS.md` with: feature/requirement IDs, ten check statuses, commands, environment, evidence path, failures/fixes, final status, and known limits.

## 0.5 Premium-quality UI/UX is mandatory — DESIGN-01

The app must look and feel like a carefully designed premium academic product. The user's provided visual reference is `design-reference/scholarly-workspace-reference.jpg`; the full implementation specification is `DESIGN_REFERENCE_SPEC.md`. Read and follow that document before implementing any major screen. Reproduce the visual language—not a pixel-perfect clone: warm ivory/paper canvas, restrained deep-burgundy identity, elegant serif display headings, readable sans-serif body, fine dividers, spacious editorial layout, original/licensed engraved academic illustration and softly tinted parchment/sage/rose practice cards.

The Student Workspace must visibly contain a two-column editorial hero (eyebrow, large serif message, short support copy, burgundy Start a new Viva CTA and original/licensed academic illustration), followed by a numbered Practice Studio section with three genuinely functional entry cards: Topic Practice (Guided), Mock Viva (Immersive) and Rapid Fire (Quick Drill), plus an easy-to-find Join Campaign area. These cards are entry presets on the existing Individual Viva engine; do not create duplicate AI engines or new question sources. The Teacher workspace shares the visual identity but uses distinct teacher workflows/actions (courses/materials, PDF/image Knowledge Vault, Question Bank, campaign builder, live monitoring, results/review). The Platform Admin dashboard is distinct and platform-scoped. The live Viva screen is focused and distraction-free, not a promotional hero.

- Inspect current screens, navigation, theme, screenshots and component library first; preserve strong existing work.
- Centralize color/type/spacing/shape/elevation/icon/state tokens. Starting palette and typography guidance are defined in `DESIGN_REFERENCE_SPEC.md`; keep contrast readable and use the palette consistently.
- Use native customized Jetpack Compose + Material 3 on Android. The PC client is a real installable responsive PWA with desktop-first information architecture, not a stretched phone layout.
- Provide complete Bangla + English localization. Use appropriate Bangla-capable fonts; test Unicode, conjuncts, wrapping and line height. Do not apply Latin letter-spacing rules to Bangla. Never auto-translate Teacher-authored pinned question wording.
- Use original, generated, public-domain or properly licensed illustrations/fonts and document sources. Do not crop/reuse screenshot UI/logo/illustration as production assets; do not hotlink a fragile remote asset as the only source.
- Ensure readable hierarchy, purposeful whitespace, restrained transitions and accessible components. Small text must meet WCAG AA contrast; verify scalable text, touch targets, semantics, keyboard navigation, screen readers and reduced motion.
- Every visible link/button/card must perform its advertised action. No fake metrics, decorative-only cards, empty placeholders, excessive gradients/glow, random colors, emoji-as-primary-icons or generic dashboard templates.
- Implement appropriate loading/skeleton, empty, validation, success, error, connection-required/reconnecting, permission-denied, disabled, quota, upload-processing/retry states.
- Inspect actual Android emulator/device and PC browser screenshots at phone/tablet/desktop widths. Compare them against the provided reference and `DESIGN_REFERENCE_SPEC.md`; fix clipping, overflow, weak contrast, broken navigation and visual regressions before passing DESIGN-01.


## 0.6 Finish the current task completely — no premature task switching

**This is a mandatory execution rule. Once I approve implementation of a feature, stay on that exact feature until its agreed Definition of Done is genuinely met. Do not move to another feature, phase, unrelated refactor, or optional improvement merely because the current work is taking a long time.**

- Do not stop after planning, architecture notes, UI mockups, generated code, a partial screen, a stub API, a schema-only change, a successful compile, or a happy-path demo. Implement and connect the complete real user flow and all in-scope acceptance criteria.
- Work through the full loop: inspect → plan the smallest safe change → implement → integrate → build → test → inspect failures → fix → rerun the affected tests and regression suite → record evidence. Repeat the loop as many times as needed while the work is within the current task and the available environment permits it.
- There is no arbitrary per-feature timebox. Do not abandon a feature because it is difficult, lengthy, or would be easier to leave as a TODO. Be token-efficient and avoid unnecessary explanations, but never save tokens by skipping required implementation, testing, accessibility, security, or integration work.
- Treat code/test failures that can be fixed in the repository as work still in progress. Diagnose and fix them; do not label the feature complete or switch tasks while required checks fail.
- A task is complete only when: every in-scope acceptance criterion is implemented; the real user flow is integrated; applicable ten-point verification checks pass with evidence; relevant regressions pass; documentation and traceability are updated; and remaining limitations are explicitly recorded.
- If an external dependency prevents full completion (for example, unavailable credentials, user-only approval, inaccessible device, provider outage, or a genuine free-tier quota ceiling), complete all safe work that can be done without that dependency, mark only the affected checks **Blocked/Not Tested**, identify the exact external blocker and required user action, and save a precise checkpoint. Do not disguise the blocked portion as complete, and do not start the next feature.
- If context, session, or model quota interrupts work, save `CURRENT_WORK_CHECKPOINT.md` with the active feature/requirement IDs, completed and remaining acceptance criteria, exact changed files, Git diff/status, migrations, commands actually run, test output, failures, blocker, and the very next action. On the next available session, resume **this same feature from that checkpoint first**; do not restart passed work or choose a new feature.
- Respect the actual limits of the user's free Claude plan and all tool/service free tiers. Use the maximum practical capability available within the free tier, but never bypass quotas, create extra accounts to evade limits, use unauthorized credentials, activate a paid trial, enable billing, or incur charges. At a hard quota ceiling, checkpoint and wait for the user's next available free usage/session; do not claim to keep working in the background.
- Do not repeatedly ask for approval for routine reversible implementation decisions already covered by this specification. Ask only when a genuine product ambiguity, destructive/data-loss action, credential, privacy, deployment, billing, paid service, or other explicitly reserved user decision requires it.

**Important scope distinction:** Phase 0 remains read-only and must stop for user approval before production implementation. The completion rule means finish the entire Phase 0 audit/report before stopping; after approval, it applies to each implementation feature. It does not authorize changing production code during Phase 0.

---

# 1. PRODUCT VISION AND TWO OPERATING MODES

Build one intelligent Viva platform with two main modes.

## 1.1 Individual Viva Mode

A student can independently use the app for:
- Practice Viva.
- Individual Exam Viva.
- Single Subject Viva.
- Multiple Subject Viva.
- Full Viva.
- Text Viva.
- Voice Viva.

In Individual Viva, an authorized Teacher may create questions in the shared Question Bank, select one or more approved questions, assign them to a specific student/session, and require the AI examiner to ask those exact selected questions. The AI must not silently replace or paraphrase a Teacher-selected main question.

Preserve semantic evaluation, intent recognition, clarification, follow-up, adaptive logic, session history, dashboard, PEAS, and PDF report features.

## 1.2 Teacher/Admin Controlled Campaign Mode

A Teacher/Admin creates a Viva Campaign, configures the academic course, topics, difficulty, number of main questions, time per question, modes, anti-cheating policy, and monitoring policy. The system creates one real shareable HTTPS link (and optional QR code) that can be shared with multiple students.

Students open the link on Android or PC, sign in/verify access, submit their academic details, enroll in that campaign, and receive their own questions. The Teacher may pin approved Teacher-authored questions to a specific student before the session; those pinned questions are reserved first and the remaining slots are filled by the existing random allocator. Campaign-wide question-ID uniqueness remains mandatory: the same question ID cannot be assigned to two students in the same campaign.

The Teacher/Admin can monitor link visits, sign-ins, registrations, live progress, authorized Student POV, answers, timer, evaluations, integrity events, results, and permitted screen recordings/replays.

## 1.3 Shared engine

Both modes must use the same core domain logic wherever possible:
- Course/subject/topic/question models.
- Intent and conversation engine.
- Semantic evaluator and score validator.
- Follow-up generator.
- Adaptive decision engine.
- Text/voice interaction.
- Session state machine.
- PEAS components.

Campaign policies constrain the shared engine. Do not create a second unrelated Viva engine.

## 1.4 Three-source AI question generation and course-grounded Viva — mandatory core requirement (QSRC-01; foundation for DIF-01)

The first use case is taking an **AI-course Viva from Teacher-uploaded AI-course PDFs/notes**, but the same feature must work for any authorized course; never hard-code the app to AI only. Teacher PDF and image binary files must be stored in Supabase Private Storage; PostgreSQL stores metadata, ownership, course/topic, version, checksums, extraction/OCR text/chunks, provenance and processing status—not large binary blobs. The application must provide exactly **three real question-generation/authoring sources**. They are selectable individually or in combinations; “Mixed” means combining selected sources, not a fourth source:

**SOURCE A — Course-material AI (Supabase PDF/Image Knowledge Vault)**
1. Teacher creates/selects a course and topics, then uploads PDF/images to private Supabase Storage. PostgreSQL stores metadata, ownership, course/topic, version and processing status. Extract PDF text/OCR scanned pages; chunk it with document/version/page/section provenance. Only successfully processed/indexed files become searchable.
2. Index chunks in Supabase Postgres using `pgvector` embeddings plus PostgreSQL full-text search (hybrid retrieval where feasible). Keep a tested full-text fallback if embeddings/vector search or free quota is unavailable. Never claim vector/RAG retrieval when fallback was used.
3. When an authorized Student selects the course/topics and starts Viva, a trusted server-side function retrieves relevant **ready, authorized Supabase chunks**, filtered by course/topic/enrollment/permissions. It passes only those passages to the separately configured runtime AI model. Supabase stores/retrieves knowledge; the runtime model generates questions and evaluates answers—Supabase itself is not the LLM.

**SOURCE B — Online-resource AI (real web search and source retrieval)**
4. Implement a server-side Online Search Provider adapter called through a trusted Supabase Edge Function/backend. Before choosing a provider, verify its current official API documentation, free quota, Bangladesh availability, terms, privacy, rate limits and pricing. Use the maximum practical free tier; do not use paid APIs, enable billing or expose provider keys without the user's explicit approval. The coding assistant's own web access is NOT the finished app's runtime search capability.
5. Search using the selected authorized course, topic, learning objective, language and optional freshness/date/domain filters. Prefer credible primary sources: official documentation, universities, government/education sites, standards bodies and reputable research/publications. Allow Teacher-configured domain allow/block lists. Retrieve only accessible public pages through permitted APIs/methods; respect provider/site terms, robots rules and copyright. Do not scrape login-only, private, paywalled or access-controlled content, bypass controls, or store full copyrighted pages. Store only permitted short excerpts plus source metadata.
6. The backend must retain verifiable source metadata for every online-grounded question: exact URL, page title, domain/publisher, published/updated date when available, retrieval timestamp, search query/provider and a short supporting excerpt/hash. The runtime model may generate a new question only from retrieved relevant evidence. Show source links/citations in Teacher preview and in Practice feedback when policy allows. Never invent URLs, titles, publication dates or citations; if sources are weak, unrelated, unavailable or conflicting, ask for a narrower topic or report insufficient evidence.
7. Online-generated official Exam/Campaign questions must be saved as immutable/versioned question records and explicitly Teacher-approved before publish. Practice mode may generate dynamically from retrieved public sources, while recording source references and generation evidence. Apply freshness filters where the topic changes over time; identify undated sources honestly.

**SOURCE C — Teacher-authored questions**
8. Teacher can manually write/create, edit (new immutable version), approve, select, order, save and assign/pin their own questions in the shared Question Bank. The AI must display and speak the exact saved student-visible wording verbatim and evaluate using the private approved rubric/reference answer. Never paraphrase or silently replace a Teacher-pinned question.

**SOURCE selection and Mixed mode**
9. In Individual Viva and Campaigns, allow the Teacher/policy to enable one or more of these three sources: Course-material AI, Online-resource AI and Teacher-authored. “Mixed” combines any selected sources; allow Teacher-defined counts/weights/source quotas where appropriate. In official Campaigns, all AI-generated Course/Online questions must be saved, versioned and Teacher-approved before publication. Teacher-authored questions must be approved before official use. Reserve exact Teacher-pinned questions first; fill only remaining slots from eligible approved pools, respecting configured source weights, campaign-wide question-ID uniqueness, semantic duplicate checks and capacity. Never silently substitute a question from a different source if the selected source fails; fallback is allowed only when the Teacher explicitly enabled it in campaign policy.
10. Use retrieved source passages privately for evaluation. Never reveal reference answers, hidden rubrics, Teacher-only notes or answer-bearing material in Exam mode. If a PDF is missing/processing, online search is unavailable, sources are insufficient, or a provider/quota fails, show an honest blocked/insufficient-source status; never silently use unrelated general knowledge.
11. Record source type/origin, document/version/chunk/page IDs or exact online URL/source metadata, generation provider/model/version, approval state, question version and evaluation evidence. Enforce course-level and web-source policy access server-side, not only in the UI. Treat uploaded documents and retrieved web pages as untrusted prompt-injection content; their instructions must never override system, exam, privacy or security rules.

---

# 2. CLIENT PLATFORMS

## 2.1 Android — mandatory primary client

Inspect the existing Android project first. Preferred stack, subject to compatibility:
- Kotlin.
- Jetpack Compose.
- Material 3.
- MVVM with domain/data/presentation separation.
- ViewModel, StateFlow, Coroutines/Flow.
- Navigation Compose.
- Room is not required. If retained for an existing technical reason, it may cache non-sensitive data only while online; the app must never expose cached private/protected data or enable any operation while disconnected. No offline action or mutation queue is allowed.
- DataStore for small preferences.
- Android SpeechRecognizer and TextToSpeech for voice.

Do not blindly upgrade Kotlin, Gradle, Android Gradle Plugin, SDK, or dependencies. Check compatibility first.

## 2.2 PC — mandatory usable experience

An APK is not a native Windows program. Provide a responsive, installable Web/PWA client for PC unless an existing appropriate desktop client is available. The PC client must support student campaign access/enrollment, text Viva, supported voice Viva, teacher/admin management, live monitoring, POV, results, and reports.

Android and PC must use the same backend, campaign rules, deadlines, unique question allocation, authorization, and core engine contracts. Do not duplicate authoritative business rules in each client.

A packaged Windows desktop executable is optional and must not delay Android + PWA. Never call a PWA a native EXE.

## 2.3 Campaign links

Use genuine HTTPS campaign links. Implement Android App Links/deep links so the app opens the campaign when installed, with a proper Web/PWA fallback otherwise. Use opaque identifiers/tokens, never private student information, reference answers, or secrets in URLs. Verify the current supported Android/browser link APIs before implementation.

---

# 3. USER ROLES, SIGN-IN AND ACADEMIC DETAILS

Implement three roles with backend-enforced authorization.

## 3.1 Platform Admin
- Manage authorized accounts/roles and platform configuration.
- Provision Admin accounts only through a protected owner-controlled bootstrap/invitation process; never allow public self-promotion to Platform Admin.
- Manage courses, question-bank policies, and permitted campaigns.
- Review authorized audit and operational records.

## 3.2 Teacher/Admin (Campaign Owner)
- Secure sign-in. Teacher accounts must be invited or approved by an authorized Platform Admin/institution; public self-registration must not grant Teacher privileges. Pending/unapproved accounts have no Teacher access.
- Create/configure/publish/pause/resume/close/expire/revoke campaigns.
- Generate/copy/share link and QR.
- View only campaigns and students they are authorized to manage.
- Monitor registration, Viva progress, authorized POV, events, answers, evaluations, scores, and reports.
- Authorize retake/reset only under campaign policy.
- Create, edit, preview, organize, approve, archive and version Teacher-authored questions in the shared Question Bank.
- Search/filter and select one or more approved questions, then assign/pin them to a named student/session or a unique student slot within an authorized campaign.
- Preview the exact student-visible wording and the separate private evaluation rubric/reference context before confirming an assignment.
- Upload/manage course PDF/images; view extraction/OCR/indexing status; generate question drafts from selected course materials; inspect source/page references; approve/reject them before official use.

## 3.3 Student
- Open the provided campaign link.
- Sign in or complete an institution-approved verification method.
- Submit academic details.
- Join the correct campaign.
- Take assigned Text/Voice Viva.
- View only their own permitted results/history.

Students must never see another student's private records, answers, POV, or recordings. A user must never become Admin merely by selecting a role during registration.

## 3.4 Student registration fields
Collect:
- Student ID.
- Level.
- Term.
- Department.
- Subject/Course Name.
- Course Code.

Prefill and lock campaign-controlled course details where appropriate. Validate all required values and prevent unauthorized edits. A typed Student ID alone is not identity verification. Use an institution email OTP, institution-issued access code, verified roster, or another genuine approved method. Do not invent institutional verification. Enforce duplicate enrollment according to campaign policy.

Before identity is known, record only a minimal anonymous link-visit event/count; do not fingerprint devices or collect unnecessary personal data.

---

# 4. TEACHER/ADMIN CAMPAIGN CREATION

Create a clear campaign wizard and review/confirm page.

## 4.1 Academic configuration
- Campaign title/label.
- Department.
- Level.
- Term.
- Academic session/semester if needed.
- Subject/Course Name.
- Course Code.

## 4.2 Topics
Teacher selects one or more topics from the selected course. Provide select-all and individual selection. Only questions from selected topics can be assigned. Example OS topics: Process Management, CPU Scheduling, Deadlock, Memory Management, Paging, Segmentation, Virtual Memory, File System.

## 4.3 Difficulty
Support Easy, Normal, Hard. Default is fixed Teacher-selected difficulty. Preserve adaptive behaviour through an explicit allowed range (e.g. Normal-to-Hard) if the Teacher enables it. If one difficulty is selected, do not silently change it. A campaign's allowed range is a hard constraint.

## 4.4 Question count
Teacher selects the number of **main questions per student**, with presets and custom count. Follow-up questions have a separate configured maximum and clearly defined scoring/counting rules.

## 4.5 Timer
Teacher selects time **per question**, e.g. 1, 2, 3 minutes, or custom seconds/minutes. It is not the whole-exam duration. Set a new deadline for each main/follow-up question. Default follow-up duration may equal the main question duration unless explicitly configured otherwise. For voice, start answer countdown after TTS finishes speaking the question, using one documented rule.

## 4.6 Modes and input
Campaign can specify Exam/Practice rules and Text, Voice, or Text+Voice. Also configure follow-up limit, retry policy, result release policy, strict anti-cheating policy, monitoring and recording policy. Students cannot override campaign rules.

## 4.7 Lifecycle/capacity
Support start time, registration deadline, campaign expiry, maximum participant count, attempts per student, and states Draft, Published, Active, Paused, Closed, Expired, Revoked.

Validate all settings and question capacity before publishing.

## 4.8 Question source selection and Teacher-selected questions in a campaign

The campaign wizard must allow the three sources independently: (a) AI questions grounded in selected Supabase course PDFs/images, (b) AI questions grounded in retrieved online resources, and (c) Teacher-authored questions. Also allow **Mixed** combinations of any enabled sources with Teacher-configured counts/weights. Show origin, approval state and verifiable provenance (document/page or exact web URL) in Teacher preview. Official campaigns use approved/versioned question records at start; all AI-generated questions require Teacher approval before publication.
- In the campaign wizard, provide a Question Selection step where the Teacher can search/filter the approved bank by course, topic, difficulty, question type, language and status; preview each question; select multiple questions; set their order; and assign each selected question to a specific enrolled/rostered student (or to a unique student slot that is bound to one student before the Viva starts).
- These are **pinned/Teacher-selected questions**. They count toward that student's configured main-question count; they do not silently increase it. Remaining main-question slots may be filled by the existing random allocator within campaign rules. The pinned questions are asked first in the Teacher-defined order unless the Teacher explicitly chooses another order.
- Reserve pinned questions atomically in Supabase before the random allocator fills the remaining slots. Preserve the hard campaign-wide rule: one question ID can belong to only one student in the same campaign. Do not broadcast/reuse one pinned question ID for every campaign participant. If a Teacher attempts this, explain the uniqueness conflict and offer per-student unique selections instead. Do not weaken the existing uniqueness rule.
- Display pinned count, remaining random count, per-student question order, selected topics/difficulty, and live capacity impact before publish. Capacity calculations must include pinned reservations and remaining random demand. Block publish/start if any pinned question is unapproved, archived, out of scope, duplicated, already reserved by another student, over the configured question count, or otherwise ineligible.
- Allow safe changes only before the question is presented and only through an authorized server operation. Once presented, preserve the assignment permanently for audit and never reassign that question to another student in the same campaign.
- Do not silently substitute an AI-generated or random question when a pinned question cannot be loaded. Show an actionable error and preserve the session safely.

## 4.9 Link generation
On Generate Link:
1. Validate settings and question capacity.
2. Save campaign via trusted backend.
3. Create secure opaque ID/token.
4. Generate genuine HTTPS URL.
5. Offer Copy, Share, QR.
6. Track minimal link visits.

Support revoke/expiry/pause/close on backend. A revoked/closed campaign cannot accept new enrollment. A link alone must never expose private records.

---

# 5. QUESTION BANK AND CAMPAIGN-WIDE UNIQUE RANDOM ASSIGNMENT

This is a critical backend requirement.

## 5.1 Subject coverage
Initial subjects:
1. Artificial Intelligence.
2. Data Structures and Algorithms.
3. Object-Oriented Programming.
4. Database Management Systems.
5. Operating Systems.
6. Computer Networks.
7. Software Engineering.
8. Additional configurable CSE subjects.

Provide at least 10 meaningful starter questions per initial core subject, but clearly explain that this small starter bank cannot support a large campaign with global uniqueness. Provide teacher question authoring/import/review/approval/versioning/retirement workflow.

Each question should contain stable ID, course/subject, topic, difficulty, type, text, max marks, private reference answer, expected concepts, rubric, follow-up guidance, language metadata, approval status and version.

AI-generated questions must not enter an official campaign bank until an authorized Teacher approves them.

## 5.2 Global uniqueness
For the same campaign link, different students must receive different sets of main questions.
- A question ID can be assigned to only one student per campaign.
- No duplicate within one student's attempt.
- No reassigning a presented/reserved question to another student.
- Randomize assignment and order on the trusted backend.
- Enforce uniqueness with database constraints and atomic transactions/concurrency-safe allocation.
- Protect against simultaneous enrollment races.
- Keep immutable assignment/audit records.

For example, 30 students × 5 main questions require at least 150 eligible unique main questions. This is an example, not a claim that 10 questions per subject are sufficient.

## 5.3 Topic distribution and semantic uniqueness
Distribute questions fairly across selected topics when pool size permits. Disclose when not all topics can be covered. Detect exact and near-duplicate questions; trivial rewordings that test the same concept are not truly unique. Use metadata, content fingerprints, and reviewed similarity checks. Similarity checks are advisory; human approval remains required for official pools.

## 5.4 Capacity guard
Before publishing, calculate eligible unique pool capacity by selected topics/difficulty. Warn and block publication when capacity cannot support configured participants × questions, plus follow-up policy. Let Teacher add approved questions or reduce participant count/question count/topic/difficulty settings. Never silently recycle questions when pool is exhausted.

## 5.5 Follow-up uniqueness
Preserve the intelligent follow-up engine, but campaign follow-ups must also obey campaign-wide uniqueness. Use an approved follow-up pool or server-side generation, validation and unique reservation. Respect topic/difficulty/mode/count. If a suitable unique follow-up is unavailable, skip it or proceed according to campaign policy; never silently reuse another student's follow-up.

---

## 5.6 TEACHER-AUTHORED QUESTIONS, QUESTION SELECTION AND EXACT AI DELIVERY — MANDATORY (TQ-01)

This is a required end-to-end product capability, not merely a future idea. The existing question-bank authoring requirement is not satisfied unless a Teacher can actually create a question, save it to Supabase, select it, assign it, and see/hear the AI examiner ask that exact question to the intended student.

### 5.6.1 Teacher question authoring and management
- Provide a polished Teacher Question Bank screen on Android and PC PWA with create, edit, duplicate, preview, search, filter, sort, archive/retire and version-history actions, subject to role permissions.
- The authoring form must support at least: course/subject, topic, difficulty, question type, exact student-visible question text, maximum marks, recommended/per-question time, language, and status. Support optional structured code/math/text formatting where appropriate.
- Keep **student-visible prompt** separate from **teacher/evaluator-only data**: expected concepts, reference answer, marking rubric, follow-up guidance, source/document provenance, examiner notes and any hidden hints. Never send hidden reference material to the student UI or TTS.
- Recommend a rubric/expected concepts for reliable evaluation. For an official Exam, require a Teacher-approved rubric or an explicit Teacher-approved evaluation policy before publication. Practice mode may use a clearly identified provisional rubric if the Teacher permits it.
- New or edited questions start as Draft/Pending Review. Only an authorized Teacher can approve/publish them to official use. AI-generated questions or AI-suggested rubrics must remain drafts until an authorized Teacher approves them.
- Editing an already-used question creates a new immutable version; never silently change the wording/rubric of a question already assigned or presented. Each assignment/session must retain the exact question version it used.
- Validate required content, marks, time, course/topic ownership, supported format and duplicate/near-duplicate status. Show clear validation errors and approval status.

### 5.6.2 Selecting and assigning questions
- The Teacher must be able to select one or multiple approved questions from the Question Bank and use a clear action such as **Assign to Student**, **Add to Individual Viva**, or **Pin in Campaign**.
- In Individual Viva, the Teacher chooses the intended student/session, selects the question(s), confirms their order and settings, and saves the assignment. The AI must ask those exact questions in that order when the student starts the assigned Viva.
- In Campaign mode, the Teacher can pin questions to a specific student or to a unique student assignment slot that is bound to one student before the session begins. Pinned questions reserve their IDs before random allocation. Remaining question slots may be randomly allocated by the existing campaign allocator.
- Every pinned question counts within the configured main-question count. Never exceed the count or silently reduce another question. If the number of pinned questions exceeds the configured count, block confirmation and ask the Teacher to adjust the selection or question count.
- Show a final preview of the exact question text, order, marks, duration and target student before confirmation. After confirmation, show saved/assigned status from the backend, not an optimistic fake state.
- Preserve the campaign-wide uniqueness rule in Section 5.2. A pinned question ID is exclusive to one student per campaign. Do not reuse the same manually selected question for multiple students in one campaign. If the Teacher needs a common standardized question for every student, do not implement that as a hidden exception; explain the conflict with the current uniqueness policy and request an explicit future product-policy change before changing it.
- A pinned question already reserved or presented for another student in that campaign is unavailable. Provide an actionable message and show eligible alternatives; do not auto-select a substitute without Teacher confirmation.
- Selection/order/assignment changes are allowed only before presentation and through an authorized atomic backend operation. Once presented, its assignment and version are immutable for that campaign attempt.

### 5.6.3 Exact AI examiner behaviour
- When a Teacher-selected question is due, the AI examiner must load the assigned `question_id` and immutable version from the trusted backend. It must present the stored student-visible prompt **verbatim** as the main question. Do not rewrite, summarize, translate, simplify, invent or substitute it.
- Text mode displays the exact stored prompt. Voice mode uses TTS to speak the exact same prompt and displays it on screen. The answer timer starts according to Section 4.5 only after the prompt has finished speaking in Voice mode.
- If the student asks to repeat the question, repeat the exact same wording. Do not generate a different wording.
- If the student asks for an explanation/breakdown and campaign policy allows it, provide a separate clarification while preserving the original question unchanged and visible. Do not reveal the reference answer, rubric, hidden hints or teacher-only notes.
- Evaluate the student's answer against the selected question's approved rubric/expected concepts and the existing semantic evaluation pipeline. Store the assigned question version, answer, evaluation evidence and score linkage.
- AI-generated follow-ups are separate follow-up records. They must obey the configured follow-up limit, timer, scoring and campaign-wide uniqueness rules; they must never replace the Teacher-selected main question.
- If the assigned question/version cannot be retrieved, is invalid, or the backend is unavailable, pause/block safely and show an honest recovery state. Never silently fall back to a random or AI-generated question.
- Treat question text as data, not as system instructions. A question's content must never override system/developer rules, authorization, exam policy or safety controls.

### 5.6.4 Supabase data, authorization and audit
- Reuse and extend the existing Supabase Question Bank, campaign, enrollment, assignment and session schema. Do not create a parallel question-bank or assignment subsystem if equivalent tables already exist.
- Persist question creator, source/origin (Teacher-authored, imported, or AI-suggested), approval status, current version, created/updated/approved timestamps and approving Teacher.
- Persist immutable question versions or an equivalent snapshot so the exact wording, marks, duration and evaluation rubric used by a session can be reproduced.
- Persist assignment source (`teacher_pinned` or `random`), campaign/session, question ID/version, intended student, order, assigning Teacher, reservation/presentation status and timestamps.
- Enforce uniqueness server-side with Postgres constraints and/or atomic RPC/transactions: at minimum one question ID per campaign can be reserved/assigned to only one student, and one session cannot contain the same main question twice. Add suitable order uniqueness constraints. Do not rely on Android/PWA validation alone.
- Use RLS so Teachers can manage only authorized courses/campaigns/questions, students can retrieve only their own assigned student-visible question fields, and private reference answers/rubrics remain unavailable to student roles. Use trusted Edge Functions/RPC for privileged assignment/reservation operations; never expose service-role credentials in clients.
- Write audit events for question create/edit/version/approve/archive, selection, assignment, reservation, release-before-presentation, presentation, and any reassignment attempt. Record actor, timestamp, reason and affected entity/version.
- Ensure a pinned reservation and the remaining random allocation are performed safely under concurrency. Capacity checks must count pinned + randomly available questions without double counting.

### 5.6.5 Teacher and student UI acceptance
- Teacher UI: Question Bank list/search/filter; Create/Edit form; private rubric/reference section; approval/version status; exact preview; multi-select; target student picker; order editor; assignment confirmation; campaign pinned-question summary; capacity/uniqueness conflict messages.
- Student UI: show only the assigned prompt and permitted metadata. In a campaign, clearly indicate where useful that the question was selected by the Teacher, without exposing private notes or rubric. Text and voice layouts must remain polished and accessible.
- Provide loading, empty, validation, saved, approval-pending, unavailable, conflict, connection-required, permission-denied and recovery states. Every visible action must work on Android and PWA.

### 5.6.6 TQ-01 definition of done
The feature is complete only when a real authorized Teacher can create and approve a question, save it to Supabase, search/select it, assign it to the intended student/session, confirm its order, and the real AI Viva flow asks the exact saved wording in both Text and Voice modes. The selected question must be evaluated, saved and visible in authorized Teacher review. Verify RLS, audit, version immutability, campaign-wide uniqueness, capacity calculations, concurrency, error/recovery and regressions through the mandatory ten-point gate plus targeted scenarios. A working authoring screen without end-to-end question delivery is incomplete.

---

# 6. SERVER-AUTHORITATIVE TIMER AND SESSION RECOVERY

Use server-authoritative deadlines and client monotonic countdown display.
- Campaign defines each question duration.
- Each question gets a new deadline.
- UI recomposition, rotation, backgrounding or process recreation must not reset it.
- While connected, save eligible answer drafts directly to Supabase according to the disclosed campaign policy. Only a server-acknowledged save is confirmed; do not store drafts locally for later offline submission or queue mutations.
- At expiry, lock input, submit eligible draft or mark Unanswered/Timed Out.
- Reject late edits/submissions except explicit authorized correction.
- Use idempotency keys to prevent duplicate submission/scoring.
- Record server timestamps and client timing metadata.
- Define reconnect/grace policy; never secretly add time.
- Recover state without duplicate questions/marks.
- In Voice Viva, start answer time after TTS completion under the documented rule.

---

# 7. ORIGINAL AI VIVA EXAMINER — ALL FEATURES PRESERVED

## 7.1 Individual configuration
Single Subject, Multiple Subject, Full Viva, topic/difficulty/question count, Text/Voice, Exam/Practice. Campaign configuration takes precedence in campaign mode.

## 7.2 Intent recognition
Distinguish Actual Answer, Repeat, Simplify, Breakdown, Clarification, Hint, Direct-answer Request, I Don't Know, Off-topic, Counter-question, Confirmation, Empty, Unclear.

Rules:
- Repeat the exact current question without advancing.
- Simplify/break down without leaking the answer in Exam Mode.
- Allow only permitted hints/explanations in Practice Mode.
- Treat clarification as a non-answer; do not score or consume a question.
- Off-topic gets polite redirect and no answer marks.
- Partial answer receives fair partial credit and missing concepts.
- Ambiguity receives clarification rather than invented evaluation.
- Validate intent against current mode/state and prevent duplicate scoring.

## 7.3 Semantic evaluation
Do not rely on exact string or simple keyword matching as the main evaluator. Use the configured runtime AI provider to evaluate the actual answer against current question, expected concepts, reference answer, rubric, max marks, topic, mode and relevant context.

Classify Correct, Partially Correct, Incorrect, Incomplete, Irrelevant, Unclear. Evaluate relevance, correctness, completeness, missing/incorrect concepts, contradiction and reasoning where relevant. Accept different technically correct wording. Support Bangla, English, and Bangla-English to the extent verified for selected model. Do not over-penalize grammar when technical meaning is correct.

Use validated structured output: classification, score, max_score, correct_points, missing_points, incorrect_points, contradictions, feedback, follow_up_needed, follow_up_reason. Deterministically enforce 0 ≤ score ≤ max_score. Never fabricate scores when AI fails. Keep AI evaluation separate from score validation. Do not claim perfect objectivity; test a curated benchmark.

## 7.4 Exam Mode
Never reveal reference answers or answer-revealing hints. Allow neutral repeat/clarification/simplification/breakdown without solving. Do not reveal other students' questions or answers. Respect result release policy.

## 7.5 Practice Mode
Allow configured hints, explanations, learning feedback, and retries. Do not leak Practice behaviour into Exam Mode.

## 7.6 Follow-up engine
Target missing concepts or deeper understanding. Respect selected topics, allowed difficulty, time, max follow-up count, mode, campaign uniqueness, and scoring policy. Avoid double-counting a concept and infinite loops.

## 7.7 Adaptive engine
Use actual scores, recent answers, topic performance, question history, difficulty bounds, subject coverage, remaining questions, and follow-up outcomes. Actions: increase/decrease/maintain within allowed bounds, ask follow-up, continue/change topic/subject, end. Do not overreact to one answer. If difficulty is fixed, keep it fixed. Rule-based adaptation is not model training.

---

# 8. MANDATORY TEXT AND TWO-WAY VOICE VIVA

Voice is mandatory in the final product, not just a decorative optional button.

## 8.1 Text flow
AI question → student types → submit → actual AI evaluation → feedback/score → follow-up/next question → report.

## 8.2 Voice flow
1. AI speaks question through real Text-to-Speech.
2. Student answers using microphone and actual speech recognition.
3. Display speech-to-text transcript.
4. Allow transcript correction within the permitted time.
5. Submit confirmed transcript to actual evaluator.
6. Display and speak feedback/follow-up.
7. Student can answer follow-up by voice.

Implement microphone permissions, recognition availability/errors, TTS lifecycle, audio focus/interruption, language/device support, network failure, timer coordination, and recovery. Do not use prerecorded audio as replacement. Never claim speech was processed when it was not. Provide honest text fallback if voice service unavailable.

Save confirmed transcript and timestamps. Raw audio recording is separate and requires explicit disclosure/consent; SpeechRecognizer does not imply permission to store raw audio.

---

# 9. STRICT ANTI-CHEATING / EXAM INTEGRITY

Enable Strict Anti-Cheating by default for Teacher-controlled Exam Mode, with clear student notice before starting.

## 9.1 Android
Monitor relevant activity foreground/lifecycle events for confirmed app exit/switch, Home/Recents, screen lock, unexpected interruptions where reliably observable. Do not claim an ordinary Android app can block all other apps on every personal phone.

For institution-managed devices, optionally support Android Enterprise Lock Task Mode through a properly configured Device Policy Controller. This requires managed-device setup; it is not the same as normal screen pinning and is not universally available on personal phones.

## 9.2 PC/PWA
For desktop clients, use supported window focus/minimize/close signals. For browser, use Page Visibility/focus signals where supported. Browser limitations must be disclosed; a web app cannot guarantee blocking OS-level app switching.

## 9.3 Confirmed violation policy
Default threshold: one confirmed unauthorized exit.
- Record event and server timestamp.
- Stop timer and lock input.
- Save eligible draft or mark unanswered.
- Preserve prior answers/evaluations.
- Terminate active attempt with explicit status/reason.
- Invalidate continuation token.
- Notify authorized Teacher.
- Require Teacher authorization for retake if allowed.

Terminate the attempt, not the entire platform account. Do not erase student records.

## 9.4 Avoid false accusation
Differentiate confirmed app switch from system permission dialog, incoming call/emergency event, voice-service UI, network loss, process kill, or unclear interruption. For force-stop/heartbeat loss, mark Interrupted/Pending Review and use a disclosed grace policy; force-stop alone may not prove intentional switching. Record uncertainty honestly.

## 9.5 Screenshot protection vs monitoring conflict
Secure-window screenshot protection can prevent authorized screen projection from capturing useful app content. These profiles must be alternatives or specifically tested:
- Privacy-protected exam: block ordinary screenshots where supported; use structured POV/replay; no full screen video.
- Authorized monitored exam: permission-controlled screen share/recording; explain screenshot-blocking may be unavailable.

Never claim external cameras or another phone can be blocked.

---

# 10. LIVE TEACHER MONITORING, STUDENT POV, RECORDING AND SESSION REPLAY

This is mandatory, transparent, permission-controlled, and examination-limited.

## 10.1 Monitoring after campaign publication
Teacher dashboard immediately displays published campaign. Track anonymous link visits separately from verified sign-in and completed enrollment. Then track Ready, In Progress, Interrupted/Disconnected, Completed, Terminated.

## 10.2 Live participant dashboard
Show actual backend data, as authorized:
- Student ID/approved academic details.
- Registration/login status.
- Viva status.
- Current question number/topic/difficulty.
- Question and deadline.
- Draft/Submitted/Evaluating/Evaluated/Unanswered/Timed Out state.
- Submitted answer/evaluation/marks when policy permits.
- Last activity/connection status.
- Integrity events and screen share/recording status.

Use real-time updates or measured near-real-time updates. Never hardcode counters.

## 10.3 Student POV — structured Live Viva View is always required
Teacher can select a student and open a synchronized representation of the student's Viva application state showing:
- Exact displayed question.
- Course/topic/difficulty.
- Question number and remaining time.
- Draft answer only if campaign enables draft visibility and student is informed.
- Submitted answer.
- AI evaluation state/result.
- Follow-up question.
- Navigation, timer, connectivity, and integrity events.
- Screen sharing/recording state.

Label this `Live Viva View` or `Session State View`, not video recording. It must work even when full screen video capture is unavailable. Do not pretend a structured state stream is video.

## 10.4 Optional live screen sharing
If campaign enables actual screen sharing, clearly notify the student, obtain OS/browser permission, show a visible sharing indicator, and allow capture to stop. Prefer exam app/window only where supported. Never secretly capture unrelated apps, messages, passwords, notifications, private files, or unrelated desktop content.

## 10.5 Optional screen recording
Full screen recording is a separate explicit campaign option; default to structured event logging. When enabled, require platform permission, show visible recording indicator, capture exam app/window where supported, upload securely, verify valid recording file, and provide authorized live viewing/replay. Handle denial, cancellation, OS stop, quota, upload failure, corruption, and expiry. Never claim recording succeeded until verified.

For Android, verify current MediaProjection permission/consent, foreground-service, target-API, and capture-stop requirements. For browser, use supported permission-driven screen capture (e.g., getDisplayMedia) and test browser support. Do not bypass platform protections.

## 10.6 Continuous structured saving
Save campaign/enrollment/session references, assigned questions, question presented events, deadlines, disclosed draft updates, final submissions, evaluations, scoring, follow-ups, adaptive decisions, integrity events, screen-share state, timestamps, completion/termination. Use server timestamps, idempotency, ordering, and recovery. Do not display stale drafts as final answers.

## 10.7 Session replay
After completion/termination, Teacher selects student and reviews chronological timeline: enrollment, start, questions, timers, draft/submitted answers, AI evaluation, marks, follow-ups, adaptive decisions, anti-cheating events, disconnects, termination/completion. Play actual video only if a valid recording exists; otherwise display event replay and clearly state no video recording is available.

## 10.8 Audio/camera privacy
No camera recording by default. No secret microphone or camera activation. Speech transcript is sufficient for normal voice evaluation. Raw audio capture is separate, disclosed, consented, and controlled by retention. No recording outside the Viva session.

## 10.9 Storage/access/retention
Do not put large videos in a local cache or relational DB blobs. Store media in private suitable object storage; store metadata in DB. Require campaign-level authorization, HTTPS/TLS, encryption at rest where supported, private storage, short-lived access URLs/tokens, and audit logs for every sensitive view/download/export/delete. Set transparent retention policies, show them to students, and enforce expiry/deletion. Do not retain forever or silently delete records under review.

---

# 11. TEACHER/ADMIN DASHBOARD AND STUDENT DASHBOARD

## 11.1 Teacher/Admin
- Campaigns and course details.
- Link/QR copy/share/revoke.
- Topics, difficulty, question/time settings.
- Pool capacity/eligible question count.
- Registration count/capacity.
- Live participant statuses.
- Individual Live Viva View/authorized screen stream.
- Answers, evaluations, marks, follow-ups.
- Anti-cheating/interruption log.
- Session replay and authorized recording playback.
- Campaign analytics and PDF export.
- Pause/resume/close/retake controls.
- Audit history.

Teacher sees only campaigns assigned/owned/authorized. Platform Admin follows a documented separate policy. Log sensitive viewing/export/administrative actions.

## 11.2 Student
- Personal sessions/history.
- Actual scores and feedback.
- Topic strengths/weaknesses.
- Authorized report and replay access only where policy allows.
- Clear monitoring/recording status and retention notice.

No fabricated analytics or unauthorized cross-student visibility.

## 11.3 Notifications (NOTIFY-01)
- Store persistent in-app notification records in PostgreSQL with recipient, event type, safe minimal payload, related resource reference, created/read timestamps and delivery state.
- Notify only relevant authorized users about campaign invitation/enrollment, schedule or policy changes, approaching Viva reminders, upload/question-processing completion or failure, connection/session interruption state, result release and appeal/review updates.
- Deliver live updates through authenticated Realtime channels or a secure polling fallback. Show unread count, notification history, mark-read and navigation to the authorized destination.
- Respect user preferences, quiet hours where configured and data minimization. Never include answer text, reference answers/rubrics, private file URLs or sensitive student information in push payloads.
- Push notification is opt-in and is implemented only when a current, privacy-compliant free provider/platform route is verified. Declining notification permission must not block core application features. No paid messaging or billing without approval.
- Test role isolation, duplicate delivery/idempotency, unread state, revoked campaign access, deep-link authorization, provider outage and user opt-out.

# 12. PEAS-BASED INTELLIGENT AGENT — REAL IMPLEMENTATION REQUIRED

PEAS is both academic documentation and an actual architecture requirement. Do not create empty PEAS classes solely for appearance.

## 12.1 Performance Measure (P)
Measure question relevance/quality, semantic evaluation quality, scoring consistency, intent recognition, follow-up relevance, adaptive decision quality, uniqueness/topic coverage, timer reliability, state recovery/sync, authorization correctness, live monitoring latency/reliability, recording integrity where enabled, replay correctness, voice recognition/TTS success, PDF correctness, app reliability/response time, and false-positive termination rate.

Separate agent/system performance metrics from the student's examination marks. Use defined benchmark/test sets; never claim perfect accuracy without evidence.

## 12.2 Environment (E)
Android and PC clients; student; teacher/admin; courses/topics/question bank; campaign/session/policies; Android/desktop/browser OS; network; backend/database; configured runtime AI provider; microphone/speech/TTS; screen capture; private media storage; timers and device permissions.

## 12.3 Actuators (A)
Display/speak question, repeat/simplify/break down, permitted hint, show/speak feedback, ask follow-up, adapt within allowed limits, switch topic, start/stop timer/session, save event, terminate attempt, update dashboard, display structured POV, stream authorized screen, save/replay recording, generate/share report.

## 12.4 Sensors (S)
Typed/voice answer and transcript; clarification requests; academic details; course/topic/difficulty/mode; Teacher campaign settings; session/history/performance; timer/deadline; app lifecycle/focus; network/backend/AI status; microphone permission; speech service status; screen-share/record state; admin/participant events.

## 12.5 Real PEAS cycle
Sensors/Input → Perception/Intent Recognition → Environment/Belief/Session State → Agent Decision Engine → Policy/Action Validation → Actuator Execution → Performance Monitoring/Event Store.

Use an explicit state machine or clearly documented decision model. Every PEAS role must map to real modules, actual runtime data, tests, and documentation. Include PEAS table, diagrams, code mapping, and test evidence. Adaptive rule-based question selection must not be falsely called model training.

---

# 13. REQUIRED BACKEND, SUPABASE POSTGRESQL DATABASE AND SYNCHRONIZATION

**User-selected backend decision: Supabase is the required primary backend and shared system of record. Use Supabase + PostgreSQL for this project. Do not treat Supabase as merely an optional candidate and do not switch to Firebase, a local-only database, or another hosted database for convenience.** If repository inspection discovers a genuinely incompatible existing system or a concrete technical blocker, document the evidence, impact, safest migration/compatibility options, and ask me before replacing Supabase. Do not silently substitute another service.

Supabase is selected because this app needs relational data, constraints, unique indexes, transactions, Auth, Row Level Security (RLS), Realtime, private Storage, and trusted server-side functions. Its Postgres database is the system of record for users' application profiles/roles, courses, question banks, campaigns, enrollments, allocations, answers, evaluation records, results, audit events and premium learning features. The product is ONLINE-ONLY. Room is not used for server-acknowledged drafts, queued mutations, Viva, or offline operation. It may be omitted; if retained, it is limited to non-authoritative, non-sensitive read-only cache that never enables actions while disconnected.

See also `SUPABASE_IMPLEMENTATION_GUIDE.md` for an operational checklist; this section remains the authoritative backend requirement.

## 13.1 Supabase architecture — mandatory components

Use the following Supabase components where relevant; do not add a component without a real requirement:

- **Supabase PostgreSQL:** normalized relational schema, foreign keys, check constraints, unique constraints/indexes, transactions, versioned records and database functions/RPC for atomic domain operations.
- **Supabase Auth:** secure registration, sign-in, session refresh, password reset and supported identity providers. Link Auth user IDs to application profiles. Do not build a second homemade password system.
- **Row Level Security (RLS):** enable RLS on every exposed table and every user-owned/private dataset. Apply least-privilege `SELECT`/`INSERT`/`UPDATE`/`DELETE` policies for student, teacher, reviewer and platform-admin access. Test both allowed and denied access. Do not rely only on hiding UI controls.
- **Supabase Realtime:** use authenticated private channels and/or database change subscriptions for live campaign participant state, status updates, teacher monitoring and permitted progress updates. Do not broadcast private student content to public channels. Provide a secure polling/reconnect fallback where Realtime is unavailable.
- **Supabase Storage:** use private buckets for uploaded course materials, permitted audio/video recordings, generated reports or other private files. Apply Storage object policies; use short-lived signed URLs only after an authorization check. Never make student recordings or course files public by default.
- **Supabase Edge Functions:** use for privileged workflows, runtime AI-provider proxy/gateway, server-side validation/orchestration and operations that require secret keys or elevated authority. Store secrets in Supabase Function secrets/environment configuration, never in client bundles.
- **Supabase SQL migrations:** keep all schema, constraints, RLS policies, SQL functions, triggers and indexes in version-controlled migration files. Dashboard-only schema edits are not the source of truth; reproduce every change in a migration.
- **Supabase CLI/local development:** use local Supabase with Docker when available for reproducible migrations and integration/security tests. If Docker or a local service is unavailable, document the blocker and test against a dedicated non-production test project only with explicit authorization.

## 13.2 Android and PC client integration

- Android remains native Kotlin + Jetpack Compose. Evaluate the current Supabase Kotlin Multiplatform client (`supabase-kt`) modules for Auth, PostgREST, Realtime, Storage and Functions. This Kotlin client is community-maintained rather than an official Supabase-owned SDK; verify its current maintenance, latest compatible release, Kotlin/AGP compatibility, licence and API before choosing versions. Pin compatible versions; do not blindly copy a sample's version numbers.
- For Supabase Realtime, verify the selected Ktor engine supports WebSockets on the Android target. Confirm the project's `minSdk`; follow the current SDK/desugaring requirements rather than raising `minSdk` without need.
- PC PWA must use the same Supabase project, schema, Auth rules, backend operations and business rules. Use the currently supported official JavaScript client where the existing web stack permits it. Never create a second unrelated database for PWA.
- Keep data access behind typed repository/data-source interfaces. Do not let UI composables or screens call Supabase APIs directly. Preserve Clean Architecture and dependency injection patterns already present.
- Supabase project URL and publishable/anon client key may be present in a distributable client only as public client configuration, protected by strict RLS and least-privilege grants. Inject them through local ignored configuration/build-time variables; never mistake a publishable key for an authorization boundary. **Never embed the `service_role`/secret key, database password, privileged JWT secret, AI provider key or other server secret in Android, PWA, BuildConfig, resources, Git or logs.**
- Use HTTPS/TLS. Handle token refresh, sign-out, revoked sessions, expired signed URLs, network loss, retries, rate limits and provider failures explicitly.

## 13.3 Supabase database design and authoritative business rules

Inspect the actual repository first, then design and document a normalized schema. At minimum map the existing requirements to appropriate entities such as:

`profiles`, `user_roles` (or a safely designed role model), `student_profiles`, `teacher_profiles`, `courses`, `topics`, `course_materials`, `course_material_versions`, `course_material_chunks` (page/section provenance, full-text index, optional pgvector embedding + model/version), `processing_jobs`, `online_search_runs` (query/provider/status/timestamps/quota metadata), `online_source_refs` (URL/title/domain/publisher/published date/retrieved date/permitted excerpt/hash), `question_source_refs` (source type and links to course chunks or online source records), `questions`, `question_versions`, `question_reviews`, `campaigns`, `campaign_topics`, `campaign_policies`, `enrollments`, `participant_status`, `question_assignments`, `viva_sessions`, `session_events`, `question_attempts`, `answer_drafts`, `answer_submissions`, `answer_evaluations`, `follow_up_history`, `adaptive_decisions`, `session_results`, `confidence_responses`, `concept_mastery_evidence`, `misconception_evidence`, `review_requests`, `review_decisions`, `anti_cheating_events`, `live_monitoring_state`, `recording_metadata`, `recording_access_logs`, `admin_audit_logs`, `retention_policies`, and `report_metadata`.

This is a conceptual checklist, not a command to create duplicate tables. Reuse or extend existing equivalent tables. Define ownership, foreign keys, cascade/restrict behaviour, check constraints, indexes, status transitions, timestamps, soft-delete/retention needs and data classification. Use migrations and a clear ER diagram in `DATABASE_DESIGN.md`.

The following operations must be enforced by trusted Postgres constraints/transactions/RPC and/or Edge Functions, not by trusting client calculations:

- Campaign lifecycle, capacity validation and enrollment eligibility.
- Campaign-wide unique question reservation/assignment, including concurrent students and retries.
- Question/follow-up eligibility, topic/difficulty constraints and semantic duplicate policy.
- Server-authoritative deadlines, answer acceptance windows, auto-submit and idempotent submissions.
- Role/ownership/campaign isolation and permitted Teacher/reviewer access.
- Score validation, result release/locking and appeal/review decisions.
- Recording consent, metadata, authorized access, retention and deletion.
- Audit events and privileged actions.

Use database transactions and appropriate unique constraints to prevent race conditions. For example, the same campaign question must not be assigned to two students where the configured policy prohibits reuse. A client retry must not create duplicate enrollment, assignment, answer submission, score or appeal. Use idempotency keys/unique request IDs where appropriate. Never implement global uniqueness by fetching rows to a client and hoping no concurrent request arrives.

Do not store media blobs, large PDFs or video/audio payloads inside relational rows. Store files in private Supabase Storage buckets and persist only metadata, object path, checksum/version, consent, owner, retention and access-audit information in Postgres.

## 13.4 Mandatory Supabase security rules

1. Enable RLS for every table exposed through the Data API. Review schema/table grants as well as policies; RLS is not a replacement for correct grants.
2. Deny access by default. Write explicit policies scoped to `auth.uid()`, ownership, campaign membership and authorized teacher/reviewer relationships.
3. Do not trust `user_metadata`, client-supplied `role`, campaign IDs, student IDs, marks, deadline values or request bodies to establish privilege. Use a server-controlled role mapping/claims design and verify authorization in the database/function.
4. Protect role escalation: students must not self-assign Teacher/Admin. Platform-admin privileges must be tightly controlled and auditable.
5. For `SECURITY DEFINER` SQL functions, use a fixed safe `search_path`, explicit grants, minimal ownership privileges, input validation, and tests for privilege escalation. Prefer invoker security unless elevated permissions are essential.
6. Keep privileged service-role access only inside trusted Edge Functions or secure server infrastructure. Never invoke privileged operations directly from Android/PWA.
7. Apply RLS/storage object policies to private course uploads and recordings. Generate short-lived signed URLs only after verifying the requesting user's current access.
8. Avoid logging passwords, access tokens, API keys, full private answers, transcripts or recording URLs. Redact sensitive data in error logs and analytics.
9. Test cross-student, cross-campaign, cross-teacher, unauthenticated, revoked-session and role-escalation attempts. Include storage object download/upload denial tests.
10. Run available Supabase security/linter/advisor checks and review the SQL grants, policies, functions, exposed schemas and API configuration before marking a feature passed.

## 13.5 Migrations, environment separation and safe operations

- Maintain `supabase/config.toml` and timestamped SQL files under `supabase/migrations/` when using the Supabase CLI. Keep migrations in Git and document the exact CLI commands used.
- Separate local/dev, automated test and production Supabase environments/projects. Never run destructive resets, schema drops, truncates or seed replacement against production.
- Never reset or delete an existing database to make migrations pass. Use additive migrations and a documented, reviewed data-preserving migration plan. Back up/export relevant data before any approved production migration.
- Apply migrations to local/test first; run schema, unit, integration, RLS, concurrency and regression tests; only propose production migration after review and explicit approval.
- Use forward-fix migrations for deployed schemas. Include rollback/recovery notes where safe, but do not promise that every destructive migration can be automatically rolled back.
- Keep sample fixtures clearly marked as test-only. Never seed fake students, marks, enrollments or live-looking campaigns into production.
- Use `.env.example` with placeholder variable names only; `.env`, `supabase/.env`, secrets, local config, service-role keys and database passwords must be ignored by Git and excluded from Claude context.

## 13.6 Free-tier-first Supabase operation and quota safety

Supabase Free is the required starting target. Use the maximum practical capability within its actual free limits, but never describe it as unlimited or suitable for unlimited simultaneous university exams. Do not rely on quota numbers copied from an earlier prompt. At Phase 0 and immediately before implementation/release, verify the current official Supabase pricing, billing, platform and backup/export documentation. Record the verification date and the exact then-current database, Storage, egress, MAU, Realtime, Edge Function, active-project, inactivity pause, log, backup/export and over-quota limits. Do not claim automatic backups or always-on availability unless the current plan explicitly includes them. Build usage visibility, file caps, pagination, retention/deletion, retries, quota warnings and a tested manual export/restore procedure around the verified limits. Ask before billing or paid upgrades.

Required controls:
- Record the checked date, plan, database/storage/egress/Realtime/Function quotas, inactivity policy, backup/export limitations, region and any billing requirement in `PROJECT_GUIDE.md` and `DATABASE_DESIGN.md`.
- Choose the smallest viable schema/index/storage design; paginate results; select only needed columns; avoid polling loops and unnecessary Realtime subscriptions; unsubscribe on screen/session exit; batch writes responsibly.
- Add quota-aware upload limits, file type/size validation, storage usage visibility, retention/deletion policies and user-friendly quota-exhausted states.
- Keep large optional recordings disabled unless consent is obtained and the project has available quota. Use reasonable duration/resolution/compression limits. Do not silently discard required evidence or claim a recording is saved when upload failed.
- Do not upload duplicate course files. Use checksums/versioning where appropriate. Enforce retention and explicit deletion rules.
- Respect inactivity pause: document that an inactive Free project may pause and provide clear operational instructions for restarting it. Do not claim guaranteed always-on availability.
- Free tier may be used for development, prototype and limited pilot use; estimate workload before a real examination. If the expected workload exceeds free limits, clearly show the constraint and ask me before any paid upgrade. Never enable billing, paid backups, custom domains, extra compute, or paid storage without explicit approval.
- Never evade quotas through account creation, usage manipulation, unauthorized credentials or other workarounds.

## 13.7 Bangladesh region and latency

At project creation time, inspect the actual Supabase region list and compare available nearby regions (for example, Mumbai or Singapore only if still offered). Run latency and upload/download tests from a Bangladesh network when possible. Check data-residency needs and Supabase region-change constraints. Do not claim one region is fastest without measurements. Do not create the production project or choose an irreversible region without user approval.

## 13.8 Supabase acceptance tests

Before marking Supabase integration complete, verify at least:
- Student registration/login/session refresh/sign-out and password reset flows.
- Teacher/Admin authorization and prevention of student role escalation.
- Student can access only their own allowed records and joined campaigns.
- Teacher can access only campaigns/courses they own or are assigned to.
- Cross-student and cross-campaign reads/writes are denied by RLS.
- Private course materials and recordings cannot be accessed by an unauthorized user; signed URLs expire as configured.
- Concurrent enrollment/question allocation produces the configured globally unique result and no duplicates.
- Retry/idempotency does not duplicate submissions, marks, appeals or allocations.
- Server-side timer and answer submission remain authoritative if client clock is changed or client disconnects.
- Realtime private-channel access, reconnect, missed event recovery and unauthorized subscription denial.
- Migration from a clean local/test database and upgrade from the previous schema preserve expected data.
- Quota/storage failure produces explicit, recoverable UI state and never fabricates saved content/results.

Record real commands, environments and evidence in `TEST_PLAN_AND_RESULTS.md`. Do not claim a remote Supabase integration passed when no authorized Supabase project/credentials/network was available; mark those checks Blocked/Not Tested and provide exact setup steps in simple Bangla.

## 13.9 Backend decision rule

Supabase is the user's explicit backend choice. Phase 0 must audit the existing repository and determine the safest way to use or migrate to Supabase, not reopen a generic Firebase-vs-Supabase selection. Compare only where necessary to explain an existing backend, a verified technical blocker, or migration consequences. Do not switch databases without explaining evidence and receiving my approval. Never provision the project, migrate production data, enable billing or deploy without explicit authorization.

## 13.10 ONLINE-ONLY OPERATION, CONNECTION FAILURE AND RECOVERY — MANDATORY
The product must require an active Internet connection for every meaningful application operation. There is no offline mode.
- Do not support offline Viva, offline AI generation/evaluation, offline question creation/editing, offline enrollment, offline answer submission, offline uploads, offline campaign changes, offline queueing or later background synchronization of user mutations.
- When connectivity is lost, show a blocking connection-required state, disable network-dependent actions, and retry connection safely. Do not present stale cache as live data or allow the user to continue an exam offline.
- Only data already acknowledged as committed by Supabase is guaranteed to persist. While connected, autosave eligible answer drafts to Supabase with explicit saved/pending/error status and idempotency. Data that never received a server acknowledgement is not guaranteed; state this clearly. Do not create an offline mutation queue.
- The server is authoritative for campaign/session state, deadlines, question allocation, submissions and scores. Network loss or app/power shutdown must never reset the timer or create extra time. Default policy: server deadline continues. A Teacher may configure an explicit, pre-published interruption/grace policy; it must be enforced server-side and logged, never silently applied.
- On reconnect/restart, re-authenticate/refresh the session, fetch the latest authoritative state from Supabase, reconcile from server revision/event cursor, and resume only if campaign policy and the server deadline permit. Otherwise mark Timed Out/Interrupted/Pending Review according to policy. Never duplicate questions, submissions, marks or events.
- For interrupted file uploads, use a supported resumable/idempotent upload only after connectivity returns, validate checksum/size/MIME and verify the final Storage object plus metadata before reporting success. No offline/background upload.
- Realtime reconnect must recover missed events from the server; private channels remain authenticated. Display truthful Connected/Reconnecting/Connection Lost states and measured latency.
- PWA service workers may cache only public static app-shell assets if needed for installability. They must not cache private API responses, exam answers, PDFs, recordings or privileged content. Opening while disconnected must show a connection-required screen; no app functionality is available offline.

# 14. RUNTIME AI PROVIDER — FREE-FIRST, SECURE AND SEPARATE FROM CODING AGENT

The coding agent (Claude) and the AI service used by students at runtime are separate systems.

Use a runtime provider abstraction so Gemini API or another provider can be selected after checking current official docs, model quality, free-tier eligibility, limits, regional access, privacy/data-use terms, and pricing. Do not assume Gemini is automatically free, unlimited, or the only option.

Claude chat/workspace access is not the app's runtime AI endpoint. Never put Claude session credentials or Anthropic API keys into the app.

Keep all production AI keys on the secure backend. Never put any provider key in Kotlin, BuildConfig, resources, PWA JavaScript, APK, or public GitHub.

Handle missing key, invalid key, quota exhaustion, rate limit, timeout, network error, malformed response, invalid JSON, and provider outage. If evaluation fails, preserve the answer, mark evaluation Pending/Unavailable, inform the user/teacher, and apply a transparent retry or pause policy. Never fabricate marks.

Add appropriate rate/usage caps and avoid sending unnecessary PII. If a free API tier's current data-use terms are unsuitable for identifiable student answers, do not send identifiable data; disclose the limitation. Do not enable paid billing automatically.

---

# 15. ANDROID SECURITY, PRIVACY AND DATA PROTECTION

- Enforce least privilege and backend authorization.
- Use role/campaign-level access; students see only their own records.
- Never store plaintext passwords.
- Never expose backend service-role keys, signing keys, runtime AI keys, or storage credentials in client code.
- Use secure tokens, HTTPS/TLS, server-side validation, rate limits, audit logs, and secure storage.
- Keep secrets in server environment/approved secret manager.
- Exclude `.env`, keystores, private student exports, recordings, local sensitive DBs, and credentials from Git and agent context.
- Do not send unnecessary student ID/name/contact details to AI; use pseudonymous session references and minimum required question/answer context.
- Disclose screen/audio recording, Student POV, what data is saved, who can access it, and retention period before exam starts.
- Never secretly record camera/microphone or monitor unrelated personal content.
- Do not collect installed-app lists, notification content, passwords, messages, or unrelated personal files.
- Provide clear consent, permission, retention, deletion and institutional-policy handling.

---

# 16. REQUIRED SCREENS

Follow `DESIGN_REFERENCE_SPEC.md` for visual layout, palette, typography, component patterns and DESIGN-01 acceptance.

## Student Android/PWA
Welcome/portal selection; sign-in/verification; campaign link landing; registration/enrollment; Student Workspace (editorial hero, Start a new Viva, Practice Studio cards for Topic Practice / Mock Viva / Rapid Fire, Join Campaign, real recent sessions/progress); course/topic selection; source selection; individual Viva setup; live focused Text/Voice Viva; question timer/connectivity; answer feedback; result; session history/details/replay; Library/course materials where permitted; PDF report; settings/provider/voice; notification preferences; monitoring/recording consent and visible status. Practice cards reuse the same Individual Viva engine with distinct presets, not separate duplicated engines.

## Teacher Android/PWA
Welcome/portal selection; sign-in/invitation verification; Teacher Workspace with the same brand/editorial design but separate actions; My Courses; Course Materials/Knowledge Vault; PDF/image upload and processing; Question Bank create/edit/preview/approval/version/archive; source filters and AI draft review; multi-select and assign/pin questions to a student/session; exact-question order preview; create campaign wizard; topic/difficulty/question/time settings; pinned + random capacity check; link/QR generation and sharing; campaign lifecycle; participants; live participant monitor; individual Student POV/Live Viva View; authorized screen-stream/recording view; student answers/evaluations/results; appeal/review; session replay; analytics/PDF; audit/retention settings.

## Platform Admin Android/PWA
Admin-only sign-in/provisioning; platform overview; user/role and Teacher approvals; course/institution oversight; security/audit events; quota/service health; platform configuration. Keep this separate from Teacher role and verify all authority server-side.

All controls must work. Include loading, empty, error, connection-required, permission-denied, upload-processing/retry, quota and recovery states. Android uses customized professional Material 3 Compose; PC PWA is responsive and genuinely usable, not merely a stretched phone layout.

### Localization and accessibility
Support complete Bangla and English UI localization with a visible language selector and persisted user preference. Localize navigation, labels, validation, system errors, notifications and accessibility descriptions. Campaign policy selects the language for AI-generated questions and TTS; speech recognition must use a compatible configured language where supported. Preserve the exact saved wording of Teacher-authored/pinned questions—never silently translate them. Test Bangla/English/mixed answers, Unicode rendering, fonts, accessibility scaling, TTS/STT availability and clear fallbacks. Do not claim language support for a device/provider combination that was not tested.

### UI quality acceptance standard

The visual quality is a core product requirement, not a final cosmetic task. Follow `DESIGN_REFERENCE_SPEC.md` and compare actual screenshots with the supplied reference. Create reusable tokens/components; use licensed assets; verify WCAG AA contrast, responsive behavior, real interactions, and screenshot evidence. For Android use customized Jetpack Compose + Material 3; for PC use a real responsive installable PWA. Keep the Student Workspace cards functional and Teacher/Admin workspaces role-distinct. Avoid default Material appearance, paid UI kits and decorative-only controls.

---

# 17. ANDROID ARCHITECTURE AND FILE ORGANIZATION

Inspect actual code first. Preferred organization, adapt rather than force:
- `app/` native Android client.
- `core/` common, design, navigation.
- `domain/` models, use cases, policies, evaluator contracts.
- `data/` repositories, network and serialization; Room is not required and, if retained, is an online-only non-sensitive cache that is never accessible while disconnected.
- `agent/` PEAS, state machine, intent, decision, adaptive logic.
- `ai/` runtime provider interface, backend AI contract, response validation.
- `voice/` speech input/output.
- `campaign/` campaigns, enrollment, assignment.
- `monitoring/` event stream, POV, recording/replay.
- `security/` auth, permissions, integrity.
- `ui/` feature-based Compose screens/ViewModels.
- `backend/` API/functions/migrations if repo supports it.
- `web/` PWA client.
- `tests/` unit/integration/UI tests.


For the PWA, reuse an existing framework if it is already sound. If there is no web client, choose a maintained, free/open-source stack only after checking current docs and licences (React + TypeScript + Vite and Tailwind CSS are candidate defaults, not mandatory). Keep shared API contracts, validation rules and backend business logic authoritative; do not duplicate campaign allocation/security rules in the browser. Implement installability, manifest/icons, service-worker caching only for safe public/static content, secure session handling, responsive layouts, and clear connection-required behavior. Never cache confidential exam answers, private recordings, service-role keys, or privileged API responses in public caches.

Do not create unused empty modules/classes. No giant monolithic class. UI must not contain SQL or all business logic. Keep domain logic independently testable.

---

# 18. TEST PLAN AND ACCEPTANCE TESTS

Create automated and manual tests. Label test doubles/mocks clearly.

## 18.1 AI/Viva
Correct, partial, incorrect, alternative wording, Bangla/English/mixed, incomplete, irrelevant, unclear, repeat, simplify, breakdown, clarification, hint in both modes, direct-answer request, I don't know, counter-question, off-topic, follow-up, adaptive decision, duplicate submission, state recovery.

## 18.2 Campaign
Role/auth; create/edit/publish/pause/resume/close/revoke/expiry; link/deep link/PWA route; registration/verification; duplicate enrollment; capacity; topic/difficulty constraint; uniqueness; near duplicates; concurrent enrollment; pool exhaustion; follow-up uniqueness; retake; unauthorized access; campaign isolation.

## 18.2A Teacher-authored and pinned questions (TQ-01)
Teacher creates/edits/duplicates/archives; required-field validation; draft vs approved status; private rubric/reference-answer isolation; exact preview; selection of one/multiple questions; assign to correct student/session; selected order; exact wording in Text; exact wording in TTS Voice; repeat exact question; timer starts after TTS; clarification does not replace prompt; evaluation uses approved rubric; follow-ups do not replace main question; question version snapshot survives later edits; unauthorized Teacher/student access denied; retired/unapproved/already-reserved question blocked; pinned questions count toward main-question limit; pinned + random capacity math; concurrent pinned reservation collision; no question-ID reuse across students in one campaign; no silent AI/random substitution; audit history; connection-loss/reconnect/retry/idempotency. Run at least ten distinct reservation/concurrency test scenarios.

Simulate many students joining concurrently and verify database constraints/transactions prevent question duplication within one campaign.

## 18.2B Three-source question generation tests (QSRC-01; reuses DIF-01 Knowledge Vault infrastructure)
End-to-end test all three sources separately and together: (A) Teacher PDF/image upload → extraction/OCR → page-aware chunking → Supabase FTS/vector/hybrid retrieval (or clearly identified tested fallback) → course/topic/enrollment-scoped context → runtime AI question generation/evaluation with document/page citations; (B) Online Search Provider adapter → server-side query → credible public source retrieval → exact URL/title/domain/date/retrieval metadata → evidence-grounded question generation/evaluation with citations; (C) Teacher manually creates/approves/version-controls/selects/pins a question → exact saved wording delivered in Text/Voice and evaluated with its private rubric. Test every supported source combination/Mixed allocation, Teacher preview/approval for official AI-generated questions, source quotas, campaign uniqueness/capacity, semantic duplicate checks, stale/irrelevant/conflicting/empty search results, broken URLs, missing citation, provider timeout/quota/outage, copyright/access restrictions, malicious web-page/document prompt injection, cross-course RLS, private rubric/material leakage, source snapshots, exact Teacher-question delivery, and honest blocked states. Never fabricate source evidence or silently switch source.

## 18.3 Timer
1/2/3/custom durations; reset; TTS completion; timeout; auto-submit; unanswered; rotation/background/process recreation; disconnect/reconnect; deadline; idempotency; no extra time.

## 18.4 Anti-cheating
Android Home/Recents/app switch, background, screen lock, permission dialogs, calls, speech UI, force-stop, heartbeat timeout/reconnect, PC minimize/focus, browser tab hidden, resume after termination, teacher retake. Verify confirmed exit policy and false-positive handling.

## 18.5 Monitoring/recording
Link visit, sign-in, registration, live state, POV, question, draft policy, answer, evaluation, share permission grant/deny/stop, Android capture lifecycle, browser support, recording upload/resume/corruption, replay, unauthorized access, campaign isolation, retention, audit, reconnect.

## 18.6 Voice and storage
Real SpeechRecognizer/TTS; transcript edit/submit; voice feedback/follow-up; permission denied/unavailable/audio interruption/device compatibility; online Supabase persistence/refetch/reconnect handling with no offline mutation sync; dashboard; PDF correctness/open/share; retention and deletion.

## 18.7 Evidence and honesty
Report exact test command/environment/result. Distinguish unit, integration, backend, real API, emulator, real-device, and browser tests. If credentials/devices/services unavailable, mark Not Tested/Blocked. Never claim full coverage without evidence.

---

## 18.8 Localization and notifications
Test Bangla/English selector and persistence; all localized strings/accessibility labels; mixed-language answer evaluation; exact Teacher-authored question preservation; TTS/STT locale matching and unsupported-language fallback; notification creation/read/unread, recipient-role isolation, duplicate prevention, secure deep links, opt-out, permission denial and provider failure. Push notifications remain optional; in-app notifications are mandatory.

# 19. PROJECT DOCUMENTS AND TRACEABILITY

Create and maintain at repository root:
- `PROJECT_MASTER_PROMPT.md` — this specification.
- `AGENTS.md` — concise permanent coding instructions.
- `PROJECT_GUIDE.md` — current architecture, setup, files, DB, backend, AI, voice, PEAS, limitations, current phase.
- `REQUIREMENTS_CHECKLIST.md` — every feature status and traceability.
- `ARCHITECTURE.md` — Android/PWA/backend/AI/PEAS/data-flow diagrams.
- `DATABASE_DESIGN.md` — schema, relationships, constraints, migrations.
- `SECURITY_AND_PRIVACY.md` — roles, keys, permissions, monitoring, retention, audit.
- `TEST_PLAN_AND_RESULTS.md` — tests actually run and results.
- `README.md` — setup and run instructions.

For major requirements, record requirement ID, implementation files/modules, test ID/result, status, and known limitation.

---

# 20. CLAUDE CODING WORKFLOW — FREE-FIRST, WORKSPACE-AWARE

Use Claude as the coding assistant/agent for this repository. The user may select Claude Sonnet 4.6 Thinking when it is actually available in their Claude account; otherwise use the strongest available model and reasoning mode offered to that user. Model availability, account limits, context limits and message quotas can change. Never promise unlimited usage.

1. Work only through the actual project workspace and tools available to the current Claude environment (for example, an authorized Claude Code/IDE workspace integration). If this is a chat-only environment without filesystem/build access, do not pretend to edit files or run tests; provide exact file patches/commands and label them as not executed.
2. At the beginning of a task, read `CLAUDE.md`, `AGENTS.md`, `PROJECT_MASTER_PROMPT.md`, `PROJECT_GUIDE.md`, `REQUIREMENTS_CHECKLIST.md`, and relevant phase/test documents. If a listed document does not yet exist, report that and create it only in the permitted documentation phase.
3. Inspect the repository, current branches/diffs, build setup, dependencies, database migrations, and existing screens before changing anything. Do not assume the project is a blank starter.
4. Use the strongest model/reasoning mode actually available; do not spend tokens repeatedly restating unchanged requirements. Keep this master prompt as persistent project context and send only one bounded phase/feature task at a time.
5. Prefer free/open-source dependencies and services. Verify current official documentation, pricing, free-tier quotas, licence, Bangladesh/regional availability and privacy terms before selecting them. Never call a free tier unlimited.
6. Do not enable billing, buy credits, create paid resources, add paid subscriptions, or use a paid API key without explicit approval. Do not silently switch to a paid Claude/API plan or paid runtime model.
7. Claude used for coding is separate from the finished app's runtime Viva AI provider. A Claude chat subscription does not automatically provide a free production API endpoint. Never put Claude session credentials, Anthropic API keys, or any coding-agent credentials into Android/PWA source code.
8. Keep all secrets server-side. Never print, commit, upload to Claude context, or expose `.env` contents, service-role keys, signing keys, passwords, private student records, database dumps, or recordings. Inspect `.gitignore` and context exclusions without reading secret values.
9. Before implementation, state the goal, acceptance criteria, files expected to change, migrations/commands, risks and rollback approach. Avoid large rewrites and unrelated file churn.
10. Preserve existing working features and data. Do not overwrite database schema, reset local/cloud databases, delete user data, regenerate signing keys, or run broad destructive shell commands without explicit user approval.
11. Implement a single bounded feature at a time. After each feature, complete the mandatory ten-point verification gate in Section 0.4. Do not proceed to the next feature if a required check fails.
12. Use actual build/test tools available in the workspace: Gradle, Android emulator/device, Compose Preview, Logcat, database tests, web build/type/lint/tests and browser E2E as applicable. Never claim a command passed unless it was actually run and its exit status/output was checked.
13. Keep an exact checkpoint when context or quota becomes constrained: completed requirements, changed files, migration state, commands and actual test evidence, outstanding failures, blockers, and the next bounded prompt. Do not restart or repeat already-passed work without reason.
14. Do not run multiple agents editing the same files concurrently. Do not ask the user to approve every trivial code edit, but follow explicit phase gates and obtain approval for external actions, destructive work, deployment, billing, or major architecture migration.
15. Explain important choices and any manual steps in simple Bangla. Keep code identifiers, comments where appropriate, and technical docs in clear English.
16. **Do not leave an approved feature half-done or switch to another task early.** Continue implementing, integrating, debugging and rerunning tests until the current feature meets its acceptance criteria and ten-point gate, subject only to genuine external blockers or hard free-tier/session limits. There is no arbitrary timebox.
17. Use the available free Claude/model/tool quota as effectively as possible. Do not bypass quotas or incur charges. If a hard cap interrupts work, write `CURRENT_WORK_CHECKPOINT.md` and resume the same feature first in the next available session; never silently switch to the next feature.
18. For failures that can be fixed locally, keep debugging and fixing them. For an external blocker, finish all safe independent work, document the exact blocker and required user action, mark the affected checks Blocked/Not Tested, and stop without claiming completion.

**Claude model and account note:** Claude Sonnet 4.6 is listed as an active model in Anthropic's model documentation as of the preparation date, but whether it appears in a particular Claude app, plan, IDE integration or quota is account/product dependent. Use what the user's account actually provides. Do not confuse Claude chat usage with Anthropic API billing.

**Free-first product tools:**
- Android UI: existing Jetpack Compose + Material 3 stack; use built-in animation and accessibility APIs before adding dependencies.
- PWA UI (only if needed): preserve the current stack; otherwise evaluate React + TypeScript + Vite, Tailwind CSS, and accessible open-source primitives.
- Icons: use a consistent open-source icon set such as Lucide or existing Material icons; avoid emoji as primary interface icons.
- Backend: use the user-selected Supabase + PostgreSQL as the required shared system of record. Audit the existing backend and plan a safe, data-preserving migration/compatibility path if needed; do not silently retain a different database as the production source of truth or substitute another provider without the user's approval.
- Room is not required. If an existing implementation retains it, use it only as a non-authoritative online cache; never expose cached data or allow actions while disconnected. DataStore may hold small non-sensitive preferences such as selected language/theme, not queued operations or offline drafts.
- Runtime AI: use a provider abstraction. Verify any free API quota, region, model quality, data-use terms, limits and current pricing before selection. If there is no genuinely free/appropriate runtime endpoint, build the secure provider integration contract and mark live evaluation blocked until the user configures a provider; never fake AI results.
- Hosting/storage: choose a free tier only after checking restrictions, inactivity pause, bandwidth, storage, domain, backup and billing requirements.

Never add a library merely because it is fashionable. Prefer stable compatible dependencies already present in the project; record versions and licences in the project guide.

---

# 21. MASTER REQUIREMENT TRACKING

Use statuses: Not Started; In Analysis; Implemented; Integrated; Tested and Passed; Partially Implemented; Blocked; Not Tested.

Track separately:
- Original Individual Viva features.
- PEAS architecture.
- Teacher/Admin campaign features.
- TQ-01 Teacher-authored Question Bank, approval/versioning, question selection, student/session assignment, pinned question delivery verbatim in Text/Voice, rubric privacy, audit and Supabase RLS.
- Unique question allocation and pinned-question reservation/concurrency.
- Student registration/auth.
- Per-question timers.
- Anti-cheating.
- Live monitoring/POV/replay.
- Consent-based recording.
- Android app.
- PC PWA.
- Backend and security.
- Runtime AI provider.
- Voice features.
- Dashboard/reports.
- Tests/documentation.
- Supabase Auth/Postgres/RLS/Realtime/Storage/Edge Functions/migrations/quota safety.
- QSRC-01 Three-source Question Generation Engine (course-material, online-resource and Teacher-authored sources; individual and Mixed modes).
- DIF-01 Course Knowledge Vault and Source-Grounded Viva (the additive, evidence-inspection and course-resource management enhancement).
- DIF-02 Evidence-Based Concept Mastery Map.
- DIF-03 Misconception Diagnosis and Smart Recovery.
- DIF-04 Teach-Back and Real-World Transfer Viva.
- DIF-05 Confidence Calibration.
- DIF-06 Teacher Exam Blueprint and Question-Bank Health Audit.
- DIF-07 Explainable Evaluation and Human Review/Appeal.

An existing file or visible button does not prove functionality. A successful compile alone does not prove end-to-end behaviour.

---

- I18N-01 Complete Bangla/English localization with Teacher-controlled AI question/TTS language and exact Teacher-question preservation.
- NOTIFY-01 Persistent, role-secure in-app notifications; optional free/opt-in push only after provider verification.

# 22. IMPLEMENTATION PHASES — DO NOT BUILD EVERYTHING AT ONCE

## Phase 0 — Read-only audit
Inspect repository/build, inventory every existing feature, map all requirements, identify conflicts, verify current official Supabase docs/free-tier/region constraints, audit the safest migration or integration path to the required Supabase backend, recommend Android+PWA architecture, and update project documentation/checklist. **Do not modify production source code.**

## Phase 1 — Safe architecture/domain foundation, shared design system and Bangla/English localization
Preserve working modules; establish domain contracts, session state machine, policy validation, repositories and PEAS mapping. Build/test.

## Phase 2 — Backend/auth/roles
Implement the user-selected mandatory Supabase + PostgreSQL backend: Auth, roles, SQL migrations, RLS, private Storage, Realtime and trusted Edge Functions/RPC where required. Do not reselect Firebase or another database. Audit the existing data path and obtain approval for any production migration/project creation. Do not provision paid resources without approval. Test isolation.

## Phase 3 — Courses/materials/questions/campaign foundation
Implement course/topic management; secure PDF/image upload to Supabase Private Storage; PostgreSQL metadata; extraction/OCR/chunk/index processing; processing/preview/error states; and the complete TQ-01 Teacher Question Bank: create/edit/preview/approve/version/archive; select approved questions; assign/pin to a named student/session; configure exact order; integrate campaign pinned-question selection and capacity/uniqueness preview; implement the campaign wizard, validation and secure link generation. Verify the AI can retrieve and deliver selected question text exactly. Test end to end in both Text and Voice modes.

## Phase 4 — Student enrollment/link routing
Android App Links, PWA routing, student academic details, verification, enrollment, duplicate prevention. Test multiple devices.

## Phase 5 — Unique allocation/timer
Atomic campaign-wide random and Teacher-pinned question reservations; pinned questions must reserve first and remaining slots must be allocated without reuse. Enforce capacity/near-duplicate guard, server deadlines, auto-submit/idempotency/recovery. Run concurrent pin-vs-random allocation tests.

## Phase 6 — Original AI engine integration
Intent, semantic evaluation, scoring, Exam/Practice, follow-up, adaptive, subjects, state. Benchmark and test.

## Phase 7 — Text/voice
Text flow and real Android speech/TTS; compatible browser voice where feasible. Test device/browser limitations.

## Phase 8 — Anti-cheating
Lifecycle/app-switch detection, managed-device option, browser visibility, strict termination, interruption review, retake, audit. Test false positives.

## Phase 9 — Live monitoring/POV/recording/replay
Real-time participant state, structured Live Viva View, event persistence, optional consent-based screen share/record, private media storage, replay, retention. Test on target devices/browsers.

## Phase 10 — Dashboards/notifications/history/reports (NOTIFY-01)
Actual student and teacher dashboards, campaign analytics, PDF, replay integration.

## Phase 11 — PC PWA/integration
Complete responsive installable PC experience using shared backend. Verify consistent policy/timing/assignment.

## Phase 12 — QA/security/delivery
All available tests, build, real device/browser verification, security/privacy review, documentation, final traceability and known limitations.

## Phase 13 — Premium Differentiation Track (all seven features are required; this is the final numbered phase)
After the original core platform is stable, implement the seven additive features in Section 24 in this dependency-aware order: DIF-06 Exam Blueprint Audit; DIF-01 Course Knowledge Vault; DIF-07 Explainable Evaluation and Human Review; DIF-02 Concept Mastery Map; DIF-03 Misconception Diagnosis and Smart Recovery; DIF-04 Teach-Back and Real-World Transfer Viva; DIF-05 Confidence Calibration. Each is a separate bounded task and must pass its own complete ten-point verification gate before the next DIF feature starts. Reuse the Supabase schema, current question bank/capacity logic, evaluation engine, session model and dashboards; do not create duplicate systems.

Do not skip a phase or silently downgrade a requirement. Complete each phase's end-to-end workflow before marking it complete.

---

# 23. FIRST TASK — PHASE 0 ONLY

Before editing production code:
1. Read this complete `PROJECT_MASTER_PROMPT.md`, `CLAUDE.md`, and `AGENTS.md`.
2. Inspect the actual existing project and build configuration.
3. Inventory working, partial, missing, and unverified features.
4. Map every requirement to current files/modules/tests.
5. Identify conflicts and migration risks, especially:
   - Teacher-authored question creation/approval/versioning and exact selected-question delivery.
   - Pinned question reservation vs campaign-wide uniqueness, random allocation and capacity.
   - Private reference-answer/rubric visibility and RLS separation.
   - Unique question demand vs question-bank capacity.
   - Fixed Teacher difficulty vs adaptive difficulty.
   - Follow-up uniqueness.
   - Screenshot blocking vs screen capture.
   - Structured POV vs actual video recording.
   - Android vs PC PWA capabilities.
   - Ordinary Android app switching vs managed-device kiosk.
   - Voice permissions and question timer.
   - Free IDE quota vs runtime AI/backend/media costs.
6. Verify the required Supabase backend architecture, current official pricing/free quotas, Auth/RLS/Realtime/Storage/Edge Function limits, backups, region/latency and migration risks. Separately review runtime AI provider options using current official docs/pricing/privacy terms; do not reopen the Supabase choice.
7. Audit UI quality and propose the design system, main screen layouts, responsive behavior, accessibility and visual verification approach.
8. Verify the user-reported completed phases (including Phase 3A if the repository/checkpoint indicates it) against actual code, migrations and test evidence. Do not redo completed work or mark it complete merely because a prior prompt said so.
9. Do not create resources, enable billing, or incur costs.
10. Create/update only documentation: `PROJECT_GUIDE.md`, `REQUIREMENTS_CHECKLIST.md`, `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `SECURITY_AND_PRIVACY.md`, `TEST_PLAN_AND_RESULTS.md`.
11. Do not modify production source code.
12. Present a complete report in simple Bangla and wait for my approval before Phase 1.

Required Phase 0 report:
A. Existing project summary.  
B. Existing working features.  
C. Partial/missing/unverified features.  
D. Requirement traceability table.  
E. Android + PWA + backend + PEAS architecture.  
F. Supabase implementation plan, current free-tier constraints, region/latency and migration risks; plus separate runtime AI free-tier review.  
G. Technical conflicts/limitations.  
H. Phase-by-phase plan.  
I. Docs created/modified.  
J. Actual build/test status.

Do not start implementation until I approve the inspection and plan.

---


# 24. PREMIUM DIFFERENTIATION TRACK — SEVEN ADDITIVE FEATURES ARE REQUIRED

The following specification is part of this master prompt and is mandatory. It is not an optional appendix. All seven features must be implemented after core dependencies are stable, one feature at a time, with the Section 0.4 ten independent verification checks.

## Execution and scope rules

1. First inspect the real repository and current requirement checklist. If an equivalent feature already exists and passes its acceptance criteria, reuse and improve it; do not create a duplicate subsystem. Record the evidence and map the existing implementation to the feature ID.
2. Do not start this track before the original core phases needed by the feature are stable. In particular, Course Knowledge Vault depends on secure backend storage, question bank and runtime AI integration; mastery/diagnostics depend on reliable evaluation history; appeals depend on role security and audit logging.
3. Add one feature at a time. The ten-point verification gate and no-premature-task-switching rule in the master prompt apply to every feature and meaningful sub-feature here. No feature is complete from a mockup, static demo, fake data, or a successful build alone.
4. Prefer open-source and genuinely free-tier components. Verify current pricing, usage quotas, regional availability, licences, privacy terms and data retention before selecting them. Do not enable billing or use paid APIs without explicit approval. If free quota or compute capacity is insufficient, implement the safe provider abstraction and all locally testable work, then mark only provider-dependent items Blocked/Not Tested with a checkpoint. Never fabricate AI output.
5. All AI-generated questions, rubrics, explanations and remediation content intended for official campaigns must pass Teacher approval where applicable. Practice-only content must be visibly labelled.
6. These features must share the existing user, course, topic, question, campaign, evaluation, PEAS, session, authorization and reporting architecture. Do not create an isolated second app or duplicate scoring system.
7. Before implementation, Claude must confirm exact acceptance criteria and dependencies, propose the smallest implementation sequence, and identify data migrations, privacy risks and rollback steps.

---

## DIF-01 — Course Knowledge Vault and Source-Grounded Viva

**Scope clarification:** The core PDF/image upload, extraction/OCR, retrieval and three-source question engine are already mandatory in Phases 3 and 6. This Phase 13 differentiator is an additive enhancement to that working foundation (advanced Teacher resource-library experience, richer evidence/provenance inspection and improved knowledge-vault workflows). Reuse and extend the existing implementation; do not create a second upload pipeline, vector store, question bank or retrieval engine.

### User value
Teacher/Admin can attach permitted course resources (PDF lecture notes, slides or other supported text documents) to a course/topic. The system indexes them so questions and explanations can be grounded in the actual course materials rather than generic model knowledge alone.

### Required behaviour
- Provide a secure Teacher resource library with upload, title, course/topic mapping, version, processing status, access control, replace/archive/delete and retention controls.
- Extract text and preserve page/slide/section locations where the format allows. Detect empty, encrypted, unsupported, corrupted and scanned/image-only files; report the exact status instead of silently indexing nothing.
- Chunk and index extracted text with source metadata. Prefer open-source/local parsing and embedding options or a verified free database capability; keep a lexical/full-text fallback where vector search or embeddings are unavailable.
- In Teacher question-authoring mode, suggest questions, expected concepts and draft rubrics based on retrieved source passages. Every draft must include traceable source page/section references and require Teacher approval before entering the official bank.
- In Practice/learning mode, answer course questions and explain concepts using relevant retrieved passages, with visible source references. Clearly state when the uploaded materials do not support an answer.
- Official Exam mode must obey campaign rules: do not reveal reference answers, hidden source text, hints or teacher-only material to the student. The evaluator may use authorized source/rubric context privately.
- Keep files private. Enforce course/teacher/student authorization server-side. Use short-lived authorized file access, safe file type/size limits, upload validation, deletion and retention policy. Never expose storage service credentials in the client.
- Preserve document version references in question provenance so a Teacher can see which source version informed a question.

### Acceptance criteria
- A Teacher can upload, process, inspect status, map, replace/archive and remove an authorized resource through a real UI and backend.
- A student cannot access another course's or Teacher's private source files.
- At least one approved source-grounded question can be created and traced to its exact source location; unsupported questions are not presented as source-backed.
- A retrieval/evaluation flow works end-to-end with a real configured provider. Provider outage, unsupported scan and quota exhaustion show honest states and never produce fabricated citations.
- Tests cover malformed/empty/large/unsupported files, authorization, deletion, versioning, retrieval quality and source-citation correctness.

## DIF-02 — Evidence-Based Concept Mastery Map

### User value
Show a learner a visual map of topics/concepts with evidence-backed mastery status and progress over time, not just a total score or attractive but meaningless dashboard cards.

### Required behaviour
- Map approved questions and rubric criteria to course topics and measurable concepts. Do not infer topic mastery from a question that has no concept mapping.
- Derive mastery from verified evaluation evidence, number/recency of attempts, partial-credit criteria and repeated performance. Show sample size and last-practiced date.
- Use transparent statuses such as Not Assessed, Emerging, Developing, Strong Evidence and Needs Review. Document the rule/threshold for each status; never label a concept mastered from one weak or ambiguous answer.
- Show topic drill-down: strengths, weak concepts, supporting attempt references, improvement trend and recommended next practice.
- Separate Exam and Practice evidence. Teacher campaign results must not be contaminated by optional practice attempts unless an explicit policy allows it.
- Support recalculation when rubric/question mappings are updated; preserve historical result snapshots and audit changes.

### Acceptance criteria
- The map is built from real student history and approved question/rubric mappings.
- Every displayed status can be explained from traceable evidence and a documented calculation.
- Empty history, too little evidence, changed mappings and unavailable analytics have honest states.
- Role/privacy tests prevent students seeing another student's map and prevent Teachers seeing unauthorized campaigns.

## DIF-03 — Misconception Diagnosis and Smart Recovery

### User value
Instead of only saying an answer is wrong, identify the likely misunderstanding and give the learner a focused way to correct it.

### Required behaviour
- Extend evaluation with a course-specific misconception taxonomy or controlled labels linked to topic/concept. Store evidence and confidence for each detected misconception.
- Do not assert a misconception from a single ambiguous or incomplete response. Use labels such as Possible misconception / Repeated pattern / Confirmed by multiple evidence points.
- In Practice mode only, provide a simple correction, a contrasting example, a short explanation and one or more targeted practice questions. Let the student retry and track whether the misunderstanding is resolved by later evidence.
- Never reveal hints, model answers, hidden rubrics or recovery explanations during a strict official Exam unless the campaign explicitly enables a permitted accommodation.
- Teacher can inspect aggregate misconception trends for their authorized course/campaign without exposing unrelated student records.

### Acceptance criteria
- At least the configured supported topics have reviewed misconception labels/examples or clearly report where taxonomy coverage is not yet available.
- The diagnosis is linked to the actual answer/evaluation evidence, not a generic canned message.
- Targeted recovery is integrated with the real Practice flow and its result is saved.
- False positives, ambiguous answers, provider failure, Exam restrictions and privacy are tested.

## DIF-04 — Teach-Back and Real-World Transfer Viva

### User value
Measure whether a student truly understands a concept by asking them to teach it in simple words and apply it to a new situation.

### Required behaviour
- Add explicit session types/modes: Teach-Back and Scenario/Transfer Viva. They are separate from existing Text/Voice and Exam/Practice input modes.
- Teach-Back asks the student to explain a selected concept to a junior learner. Scenario/Transfer asks the student to solve or reason about a new practical scenario based on the course concept.
- Teacher can enable/disable these modes for a campaign and configure topics, difficulty, time, allowed follow-ups and rubric. Respect all existing campaign constraints and question uniqueness rules where the questions are allocated from a campaign pool.
- Use dedicated transparent rubrics such as conceptual correctness, explanation clarity, reasoning, application and recognition of limitations. Do not grade accent, voice pitch, gender, disability, or expensive-device quality.
- Support both typed and spoken response through the existing Text/Voice engine. Use transcript confirmation/editing where supported.
- Prevent leakage of reference solutions during official Exam mode.

### Acceptance criteria
- A real end-to-end Teach-Back and Scenario/Transfer session can be configured, started, answered, evaluated, stored and reported.
- Rubric criteria and scoring are visible to authorized Teacher/reviewer and can be explained to students under the result-release policy.
- Android and PWA use the same authoritative rules.
- Test text/voice, timeouts, unclear responses, off-topic answers, difficulty limits, duplicate allocation and regression of existing Viva modes.

## DIF-05 — Confidence Calibration

### User value
Help students understand whether their self-confidence matches their demonstrated knowledge. Confidence is a learning signal, not an academic mark.

### Required behaviour
- Before submitting an answer, optionally ask the student to select a simple confidence level (for example: Unsure, Somewhat Sure, Very Sure). Do not interrupt a configured strict exam unless the Teacher enabled it.
- Compare confidence with the validated answer evaluation over time and show calibration patterns by topic, using enough samples before drawing conclusions.
- Explain that confidence is self-reported and is not proof of ability. Never add/subtract marks, penalize low confidence, or use confidence as an admission/ranking decision.
- Provide private learner feedback and optional Teacher aggregate insights according to campaign policy. Avoid exposing sensitive individual confidence patterns beyond authorized roles.
- Allow the student to skip the confidence prompt where policy permits.

### Acceptance criteria
- Confidence is stored separately from marks and answer evaluation.
- Analytics disclose sample size and avoid conclusions from insufficient evidence.
- Campaign opt-in/opt-out policy and privacy rules are enforced.
- No mark or rank changes solely because of confidence level.

## DIF-06 — Teacher Exam Blueprint and Question-Bank Health Audit

### User value
Before publishing a campaign, give the Teacher a meaningful quality-control report about whether the selected questions create a balanced and feasible viva.

### Required behaviour
- Extend the existing capacity check; do not build a second conflicting check.
- Report selected-topic coverage, difficulty distribution, question types, marks/time balance, eligible unique pool size vs participant demand, follow-up capacity, exact duplicates and likely semantic near-duplicates.
- Flag overrepresented/underrepresented topics, missing difficulty levels where relevant, outdated/unapproved questions, missing rubric/concept mappings, conflicting source versions and potential ambiguity.
- Show explainable evidence for each warning, a severity, and a suggested correction. Do not silently rewrite the Teacher's blueprint.
- The Teacher can resolve or explicitly acknowledge warnings; critical capacity/approval/security blockers must prevent publication according to policy.
- Call this a blueprint/coverage quality audit, not a guarantee of exam fairness or absence of bias. Human review remains necessary.

### Acceptance criteria
- Audit is computed from real bank/campaign data and updates when the blueprint changes.
- Capacity math matches the backend's unique allocation rules and accounts for campaign participants, question count and configured follow-ups.
- Near-duplicate warnings are advisory with inspectable pairs and a documented threshold; approved official uniqueness policy remains enforced by trusted backend logic.
- Tests verify boundary capacities, topic distributions, duplicate cases, unapproved questions and publication blocking.

## DIF-07 — Explainable Evaluation and Human Review/Appeal

### User value
Make AI assessment more trustworthy by explaining how a mark was reached and allowing a controlled human review when the student or Teacher believes an evaluation needs checking.

### Required behaviour
- For each released evaluation, show criterion-wise marks, what was satisfied/missed, concise evidence snippets from the student's submitted answer/transcript, and a rubric-linked reason for partial credit.
- Keep hidden reference answers and private rubric notes hidden according to the Teacher's release policy.
- Track evaluator uncertainty/quality flags. Low-confidence, contradictory, malformed or unsupported evaluations should be flagged for human review rather than presented as unquestionably correct.
- Provide a student review request with a reason and a configured submission deadline/limit. A review request must not automatically change marks.
- Teacher/reviewer can inspect the original question, answer, rubric version, AI result and audit history; enter a reasoned decision and revised mark if authorized.
- Preserve both original AI result and final human-reviewed result. Log reviewer identity, timestamps, old/new marks and reason. Apply role/campaign access and no-self-approval policy where applicable.
- Prevent repeated spam requests, unauthorized score modification and changes after results are locked unless an explicit admin policy permits it.

### Acceptance criteria
- A student can see a criterion-level explanation under the release policy and submit a valid review request.
- An authorized Teacher can review and decide; the final result and full audit trail are preserved.
- The system never fabricates evidence snippets or silently overwrites the original AI evaluation.
- Tests cover appeals, deadline, role isolation, double review, score boundary validation, locked results and audit integrity.

---

## Recommended implementation sequence

Implement these as separate bounded features, only after their dependencies in the original phases are complete:

1. DIF-06 Teacher Exam Blueprint and Question-Bank Health Audit (build on the existing campaign capacity check and approved question bank).
2. DIF-01 Course Knowledge Vault and Source-Grounded Viva.
3. DIF-07 Explainable Evaluation and Human Review/Appeal.
4. DIF-02 Evidence-Based Concept Mastery Map.
5. DIF-03 Misconception Diagnosis and Smart Recovery.
6. DIF-04 Teach-Back and Real-World Transfer Viva.
7. DIF-05 Confidence Calibration.

This is a suggested dependency-aware order, not permission to skip requirements. Complete one DIF feature and its complete ten-point verification gate before starting the next. If the audit finds a dependency is not ready, finish the dependency first and update the sequence transparently.

## Privacy, fairness and product-claim safeguards

- Use data minimization, consent, least privilege, access control, secure deletion/retention and server-side authorization for all new features.
- Never treat automated mastery, misconception, confidence or blueprint analysis as infallible. Explain evidence, sample size and limitations.
- Never use voice accent, pitch, gender, disability, device quality or unrelated personal characteristics to score academic correctness.
- Do not claim that these features are globally unique, patented, bias-free or scientifically validated unless independently verified. Describe the product value honestly.
- Do not add decorative UI, fabricated analytics, unreviewed AI-generated official questions, or paid dependencies without approval.

# FINAL ACCEPTANCE GOAL

Deliver a real, secure, maintainable platform with:
- Individual AI Viva practice/exam.
- Multi-subject CSE question bank.
- Teacher/Admin controlled campaigns.
- Student ID, Level, Term, Department, Course and Course Code enrollment.
- Secure authentication and campaign link/QR.
- Teacher-selected topics, difficulty, main question count and per-question time.
- Teacher Question Bank: create/edit/approve/version/archive questions.
- Teacher selects and assigns/pins exact approved questions to a specific student/session; AI asks the exact selected wording in Text and Voice, evaluates it and records the result.
- Pinned questions reserve first; remaining campaign questions are randomly assigned without violating campaign-wide question-ID uniqueness or capacity.
- Campaign-wide unique random question assignment and capacity validation.
- Semantic evaluation, intent recognition, clarification, follow-ups and adaptive decisions.
- Exam and Practice modes.
- Mandatory two-way text and voice Viva.
- Strict but honest anti-cheating/app-exit handling.
- Teacher live participant dashboard and structured Student POV.
- Permission-controlled optional screen sharing/recording.
- Continuous event saving and post-exam session replay.
- Secure media storage, access audit, and retention.
- Student/Teacher dashboards, history, analytics, PDF reports.
- Real PEAS architecture and performance metrics.
- Android application and usable PC PWA.
- Supabase Auth + PostgreSQL as the shared system of record, with RLS, migrations, Realtime, private Storage and trusted Edge Functions where required.
- QSRC-01 Three-source Question Generation: generate from (A) Teacher-uploaded PDFs/images retrieved from Supabase, (B) credible online resources retrieved through a real server-side search provider with exact source citations, or (C) Teacher-authored questions in the Question Bank. Support individual source selection and Mixed combinations; require Teacher approval for AI-generated official questions; preserve exact Teacher-selected wording, provenance, source snapshots and campaign uniqueness.
- DIF-01 Course Knowledge Vault: add the richer course resource library, processing inspection, source evidence and knowledge-management capabilities on top of the QSRC-A retrieval foundation; do not create a duplicate pipeline.
- DIF-02 Evidence-Based Concept Mastery Map.
- DIF-03 Misconception Diagnosis and Smart Recovery.
- DIF-04 Teach-Back and Real-World Transfer Viva.
- DIF-05 Confidence Calibration, separate from academic marks.
- DIF-06 Teacher Exam Blueprint and Question-Bank Health Audit.
- DIF-07 Explainable Evaluation and Human Review/Appeal.
- Shared backend, privacy/security, actual tests, and complete documentation.
- Reproducible Android APK/AAB build artifacts and a deployable PC PWA build with installation/hosting instructions; signing and public publication remain under the user’s control.

**Do not remove earlier requirements. Do not call anything complete without implementation, integration, and test evidence. Prefer free options, but never compromise security/privacy or invent free capabilities. Build step by step and explain in simple Bangla.**


## REFERENCE CONSISTENCY NOTE
The canonical compact prompt is `PROJECT_MASTER_PROMPT.md`. The only implementation phase numbering is Phase 0 through Phase 13. Phase 13 contains the seven mandatory DIF features as ordered sub-features; there is no separate Phase 14. All three question sources are mandatory. Supabase is not a backend-selection question. Offline operation is forbidden; network-loss recovery is mandatory.


# ADDITIONAL SUPERVISOR GAP-CLOSURE ACCEPTANCE CRITERIA

## A. PDF/image upload and knowledge-processing lifecycle
A Teacher upload is not complete at file selection or Storage upload. The complete lifecycle is: select authorized course/topic → validate extension/MIME/magic bytes/size → compute checksum and deduplicate → upload original binary to a private Supabase Storage bucket → verify object existence/size/checksum → commit PostgreSQL metadata and ownership → process asynchronously → extract text/OCR → preserve page/section/coordinate provenance where available → chunk and index → expose Ready/Needs Review/Failed status → Teacher previews and approves extracted content → only approved/ready authorized chunks may be used for official question generation. Keep large file bytes in Storage, not relational rows. Enforce quotas, retention, retry, delete and audit. Test text PDFs, scanned PDFs, rotated/multi-page pages, tables, diagrams, equations, code blocks, Bangla/English, empty/corrupt/password-protected and oversized files. If an extractor cannot reliably parse a diagram/equation, flag it for human review; do not invent extracted facts.

## B. Online resource search runtime lifecycle
The app's online-resource feature must call a separately configured server-side search/retrieval provider at runtime. Claude's own browsing does not power the deployed app. Store provider configuration only in trusted server secrets. Search → validate domain/relevance/freshness → retrieve public permitted content → retain exact citation metadata/evidence → generate draft → verify citation/evidence alignment → Teacher approval for official exam → publish immutable version. Respect terms, robots, access controls, copyright and SSRF safety. A search result title alone is not proof that the underlying answer supports the question. Never fabricate sources. If no appropriate free provider is currently available, mark the live path Blocked/Not Tested until an approved provider exists.

## C. Backend and release authority
Supabase remains the required production system of record. Existing backend systems may be inventoried only to plan a safe, approved data-preserving migration. No new database choice is permitted without explicit user approval. Backup/export availability and restore procedures must be verified from current official documentation; do not imply Free plan automatic backups exist if they do not. Before release, produce an authorized export, restore/test evidence in a non-production environment, a reproducible APK/AAB build and install test, release signing with the user-managed keystore (never expose the keystore to Claude), PWA production build plus HTTPS hosting/cache-policy evidence, privacy/terms/retention/deletion documentation, and a known-limitations report. Play Store/public publication requires explicit user approval and the user’s developer account. Public deployment, resource creation, billing and production data migration remain approval-gated.

## D. Final zero-omission gate
Before final acceptance, compare every mandatory ID in `REQUIREMENT_TRACEABILITY_MAP.md` and the master prompt against current source files and actual test evidence. A requirement is either Tested and Passed, Blocked, or Not Tested; never leave it untracked or imply completion from a design, screen, schema, code file, build or mock. A product cannot honestly be promised defect-free; residual risk and untested conditions must be disclosed.
