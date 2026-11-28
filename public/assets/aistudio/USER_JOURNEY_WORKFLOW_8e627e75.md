# End-User Application Workflow — AI Viva Examiner Agent

This document defines how real users move through the finished application. It is an implementation and acceptance reference, not a mockup. Follow the full acceptance criteria in `PROJECT_MASTER_PROMPT.md` and `PROJECT_MASTER_PROMPT_FULL_REFERENCE.md`.

## 1. Install, launch and portal selection

1. Deliver an Android installable APK/AAB build; public Play Store publication requires the user's own developer account and explicit approval. Provide a responsive installable PC PWA through an HTTPS URL.
2. On opening the app, show a polished Welcome screen with two entry choices: **Student Portal** and **Teacher / Admin Portal**.
3. Both portals use one shared brand/design system, but separate role-specific navigation, permissions, dashboards and actions.
4. Portal selection is only navigation. Supabase Auth plus trusted role/ownership checks decide access. A Student cannot gain Teacher/Admin privileges by selecting the other portal.
5. Teacher accounts require authorized invitation/approval. Platform Admin accounts require protected owner-controlled provisioning. Students can register using the approved student verification process.
6. All meaningful operations require Internet. When disconnected, show Connection Required and block protected actions; do not offer offline Viva or offline writes.

## 2. Student first-time journey

1. Open Student Portal → choose Bangla or English (changeable later) → Register/Sign in → complete supported identity verification.
2. Complete/confirm academic profile: Student ID, Department, Level, Term, Course/Subject and Course Code.
3. Open Student Dashboard, configure notification preferences (optional push permission; in-app notices remain available) and choose **Individual Viva** or **Join Campaign**. The Student Workspace follows `DESIGN_REFERENCE_SPEC.md`: Topic Practice (Guided), Mock Viva (Immersive) and Rapid Fire (Quick Drill) are three functional presets of the same Individual Viva engine; **Join Campaign** remains a separate prominent action.

### Individual Viva

1. Select an authorized course/subject and topic(s).
2. Choose Practice or Exam, difficulty/allowed range, question count and Text/Voice mode where the policy permits.
3. Select one or more question sources if enabled: A) course materials in Supabase, B) online resources through the app's real server-side search provider, C) approved Teacher-authored questions. Mixed combines selected sources; it is not a fourth source.
4. Review exam rules and start the session. The server creates the session, reserves eligible questions and controls per-question deadlines.
5. AI asks the question. Student answers by text or voice; voice mode includes AI TTS, Student speech recognition, editable transcript, evaluation and spoken feedback/follow-up.
6. AI evaluates against the correct question version and private rubric. Save only server-acknowledged submissions/evaluations. Show result/feedback according to mode and release policy.
7. Save session history and evidence. Show relevant reports and learning recommendations without fabricated analytics.

### Campaign Viva

1. Student opens a genuine HTTPS invitation/campaign link or QR. Installed Android app opens the campaign through a deep link; otherwise the PWA web fallback opens.
2. Sign in/verify, confirm academic details and enroll. Prevent duplicate enrollment and enforce campaign capacity/deadlines.
3. View campaign details, mode, duration, rules, privacy/recording notice and readiness checks. Wait in the lobby until the valid start time.
4. At start, fetch the server-authoritative session and assigned unique question set. Teacher-pinned questions for this student/slot are served first in configured order; remaining slots are filled only from eligible approved pools. No question ID may be assigned to another student in the same campaign.
5. Complete the Text/Voice Viva under server deadlines. Repeats do not advance; clarification is not scored; answer submission is idempotent. Connection loss blocks actions; reconnect fetches current server state and resumes only if the deadline/policy permits.
6. Finish or time out. Results appear only when the Teacher/campaign release policy permits. Student sees own marks, question-level feedback, allowed evaluation explanation, history and reports.

## 3. Teacher journey

1. Open Teacher/Admin Portal → choose Bangla or English → sign in through an invited/approved Teacher account → server verifies role and course ownership.
2. Create/select an authorized course and topics (the initial target is the user's AI course; support other authorized courses too).
3. Upload PDF and supported images. Validate files, store original binaries in a private Supabase Storage bucket, and store metadata/ownership/version/checksum/processing state in PostgreSQL.
4. Process files asynchronously: extract text/OCR → preserve page/section provenance → chunk/index → mark Ready, Needs Review or Failed. Teacher previews and approves extracted content before official source use. No failed/low-confidence content may silently become ready.
5. Build the shared Question Bank from exactly three sources:
   - **A — Course-material AI:** retrieve authorized course PDF/image chunks from Supabase; generate source-grounded draft questions with document/page evidence.
   - **B — Online-resource AI:** use a real server-side search/retrieval provider; retain verifiable URL/title/publisher/date/retrieval metadata and supporting evidence. Never fabricate citations.
   - **C — Teacher-authored:** Teacher writes/edits/versions/approves questions manually.
6. Teacher reviews/edits/approves AI-generated questions before official campaign use. Teacher-authored questions are also approved before official use. Keep student-visible prompt separate from hidden reference answer, expected concepts, rubric and Teacher notes.
7. Create a campaign: course/topics, source mix/counts, difficulty, main question count per student, follow-up limits/scoring, time per question, Text/Voice, Exam/Practice, attempts, participant capacity, enrollment/start/end times, result-release policy and integrity/monitoring/recording policy.
8. In Question Selection, Teacher may pin exact approved questions to a named student/session or unique student slot and set order. Preview the exact wording and capacity impact. Reserve pinned questions first; atomically fill remaining slots with campaign-wide unique eligible questions. Block publication if pool capacity or eligibility is insufficient.
9. Review campaign blueprint/capacity, publish, generate HTTPS link and QR, then share via Android Sharesheet, Web Share or Copy Link. Keep private student data out of URLs.
10. Monitor real participant status, current question/deadline, submissions/evaluation, connection/integrity events and the synchronized structured Live Viva View. Screen sharing/recording is a separate opt-in permission-controlled feature; never present structured POV as video.
11. Review results, question-level evidence, appeals and analytics. Release results according to campaign policy; generate real PDF reports and preserve audit/retention rules.
12. Receive persistent, role-secure in-app notices for enrollment changes, campaign schedule/policy changes, material processing completion/failure, approaching Viva reminders, session interruption/reconnect events, result release and appeal updates.

## 4. Platform Admin journey

1. Sign in through a protected owner-controlled Admin account.
2. Manage permitted users/roles, Teacher invitations/approvals, institution/course configuration, platform policies and authorized audit/operational monitoring.
3. Admin privileges are distinct from Teacher campaign ownership. Enforce every permission server-side with RLS/secure functions; do not rely on portal visibility.

## 5. Shared service and data rules

- Android and PC PWA use the same Supabase project, PostgreSQL schema, Auth, RLS, Storage, Realtime and trusted business rules.
- Supabase is the single production system of record. Binary PDFs/images/consented media live in private Storage; metadata, extracted text/chunks, source provenance, question/session/result records live in PostgreSQL.
- Runtime AI and online search are separate server-side provider integrations. Claude is the coding agent, not the app's runtime AI endpoint.
- Free tiers must be checked at implementation time. Do not enable billing, paid services or public deployment without approval. If an external free provider is unavailable, report the affected live path as Blocked/Not Tested; never fake it.
- Maintain real tests, requirement traceability, privacy, RLS, audit, retention and a checkpoint at hard quota/context limits.
