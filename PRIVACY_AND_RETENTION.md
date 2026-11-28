# PRIVACY, CONSENT & RETENTION POLICY — Viva Examiner

## 1. Screen Recording Consent & Storage Isolation (`RECORD-01`)
- **Explicit Opt-In Before Capture:** Screen recording uses `navigator.mediaDevices.getDisplayMedia` exclusively inside live Viva rooms and is **never** started silently or automatically.
- **Consent Timestamping:** The browser records an explicit consent checkbox confirmation and `consent_granted_at` UTC timestamp before invoking `getDisplayMedia`.
- **Private Bucket Storage:** Recordings upload solely to the private Supabase Storage bucket `session-recordings` under `<student_uid>/<session_id>/<uuid>.webm` with a 50 MB file ceiling.
- **Short-Lived Signed Replay:** Playback requires an authenticated check via `POST /api/recordings/signed-url` verifying ownership (`student_id`, campaign `owner_teacher_id`, or `platform_admin`), issuing a 90-second expiring signed URL and writing a `RECORDING_SIGNED_URL_ISSUED` audit log.

## 2. Retention Windows & Deletion Audit Trail
- Students select a retention window (`7`, `30`, or `90` days) prior to recording.
- `recording_metadata.retention_until` stores the exact expiry timestamp.
- Authorized owners or campaign teachers can delete recordings at any time via `DELETE /api/recordings/:id` or `soft_delete_session_recording`, removing the binary object from `session-recordings`, marking `deleted_at`, and recording `RECORDING_DELETED` in `admin_audit_logs`.

## 3. Private Examiner Rubric & Notification Confidentiality (`TQ-01` & `NOTIFY-01`)
- Reference answers (`reference_answer`), marking rubrics (`marking_rubric`), expected concept lists (`expected_concepts`), and examiner notes are stored in `public.question_private_rubrics` with RLS denying student `SELECT` access.
- `create_system_notification` strips sensitive keys (`reference_answer`, `marking_rubric`, `expected_concepts`, `follow_up_guidance`, `signed_url`, `answer_text`) before persisting `payload_json`.
- Student-downloadable PDF reports (`pdfReportExporter.ts`) include only student-safe prompts, submitted responses, matched/missing concepts, semantic feedback, appeal notes, and non-grading self-confidence metadata — never teacher reference answers or private rubrics.

## 4. Academic Integrity & Appeal Immutability (`INTEGRITY-01` & `DIF-07`)
- Integrity signals log objective timestamps and filter transient `<4s` OS notifications or mic permission dialogs (`false_positive_protected = true`).
- Teacher retake unlocks (`unlock_terminated_campaign_session`) and evaluation appeal decisions (`resolve_evaluation_appeal`) append immutable entries to `session_events` and `admin_audit_logs`.
- Optional student confidence ratings (`answer_submissions.student_confidence`, 1–5) are stored strictly as reflective calibration metadata (`DIF-05`) and never alter evaluation scores, ranks, or AI grading prompts.
