# SUPERVISOR ACCEPTANCE CHECKLIST — Viva Examiner

| Req ID | Acceptance Criterion | Implemented Modules / Migrations | Automated Verification |
|---|---|---|---|
| **FLOW-01** | Complete Student, Teacher, and Platform Admin end-to-end journeys | `PortalSelectionScreen.tsx`, `StudentWorkspace.tsx`, `TeacherAdminWorkspace.tsx` | `tests/phase1.test.ts` .. `tests/phase13.test.ts` |
| **DESIGN-01** | Scholarly ivory/burgundy palette, zero pills, distinct portals, responsive layout | `src/index.css`, `TopNavBar.tsx`, `WorkspaceUtilityBar.tsx` | `tests/phase1.test.ts`, `tests/phase11_12.test.ts` |
| **PORTAL-01** | Student + Teacher/Admin launch routing verified against server roles | `src/App.tsx`, `PortalSelectionScreen.tsx`, `authRepository.ts` | `tests/phase2.test.ts` |
| **ROLE-01** | Strict RBAC (`platform_admin`, `teacher`, `student`) with fail-closed RPC/BFF checks | `202611250001`, `server.ts`, `AdminGovernancePanel.tsx` | `tests/phase2.test.ts` |
| **STUDENT-01** | 6-field academic verification & atomic campaign enrollment | `AuthPanel.tsx`, `CampaignJoinSection.tsx`, `enroll_in_campaign_by_token` | `tests/phase2.test.ts`, `tests/phase4.test.ts` |
| **TEACHER-01** | Courses, topics, Course Vault, Question Bank, Campaign Wizard | `CourseVaultPanel.tsx`, `QuestionBankPanel.tsx`, `CampaignWizardPanel.tsx` | `tests/phase3.test.ts`, `tests/phase4.test.ts` |
| **TQ-01** | Verbatim Text & Voice prompts (`never_auto_translate`), immutable versions, private RLS rubrics | `QuestionBankPanel.tsx`, `speechController.ts`, `202611250002`, `202611250005` | `tests/phase3.test.ts`, `tests/phase7.test.ts` |
| **QSRC-01 / A / B / C / MIX** | All 3 sources + 4 mixed combinations with zero silent fallback & SSRF/injection guards | `server.ts`, `vivaTurnHandler.ts`, `onlineSearchAdapter.ts`, `materialProcessor.ts` | `tests/phase3.test.ts`, `tests/phase6.test.ts` |
| **FILE-01** | Private PDF/image upload, magic-byte validation, SHA-256 dedupe, Gemini OCR chunks | `CourseVaultPanel.tsx`, `materialProcessor.ts`, `server.ts` | `tests/phase3.test.ts` |
| **CAMP-01** | Campaign lifecycle, `/join/:token` link, QR PNG download, Web Share | `CampaignWizardPanel.tsx`, `CampaignJoinSection.tsx`, `202611250003` | `tests/phase4.test.ts` |
| **ALLOC-01 & TIMER-01** | Advisory-locked pinned-first unique allocation, server `deadline_at`, single-use TTS offset, idempotent submit | `202611250004`, `allocationAndTimer.ts`, `CampaignVivaRoom.tsx` | `tests/phase5.test.ts` |
| **AI-01 & PEAS-01** | Semantic Gemini grading, 13-intent perception, Exam no-hint guardrail, PEAS telemetry | `vivaAiEngine.ts`, `peasEngine.ts`, `vivaTurnHandler.ts` | `tests/phase1.test.ts`, `tests/phase6.test.ts` |
| **VOICE-01** | Web Speech TTS + SpeechRecognition, editable transcript, EN/BN fallback | `speechController.ts`, `useVivaVoice.ts`, `VivaVoiceBar.tsx` | `tests/phase7.test.ts` |
| **INTEGRITY-01** | Visibility/focus monitoring, `<4s`/mic grace false-positive filter, `TERMINATED` lock, Teacher retake unlock | `integrityMonitor.ts`, `IntegrityMonitorPanel.tsx`, `202611250006` | `tests/phase8.test.ts` |
| **MONITOR-01** | Live participant roster + synchronized structured Student POV (`structured_session_state`) via Realtime | `LiveMonitorPovConsole.tsx`, `monitoringRepository.ts`, `202611250007` | `tests/phase9_10.test.ts` |
| **RECORD-01** | Consent-first `getDisplayMedia` recording, private `session-recordings` bucket, 90s signed URL replay, delete | `useScreenRecorder.ts`, `ScreenRecordingControls.tsx`, `server.ts`, `202611250007` | `tests/phase9_10.test.ts` |
| **DASH-01** | Student history, Authorized Library, Teacher analytics, real binary PDF download (`jsPDF`) | `StudentHistoryPanel.tsx`, `TeacherAnalyticsPanel.tsx`, `pdfReportExporter.ts` | `tests/phase9_10.test.ts` |
| **NOTIFY-01** | Persistent deduped notifications, unread bell badge, Realtime updates, user preferences | `NotificationsBell.tsx`, `notificationsRepository.ts`, `202611250007` | `tests/phase9_10.test.ts` |
| **PWA-01 & ONLINE-01** | Installable PWA (`192x192`, `512x512`, `maskable`, `180x180`), static-only cache, `NetworkOnly` `/api/*` & Supabase | `vite.config.ts`, `PWAInstallButton.tsx`, `OnlineRequiredGate.tsx`, `public/icons/*` | `tests/phase11_12.test.ts` |
| **I18N-01** | Complete Bangla (`bn`) & English (`en`) switcher with 100% key parity | `src/i18n/translations.ts`, `I18nContext.tsx` | `tests/phase1.test.ts`, `tests/phase11_12.test.ts` |
| **DIF-01** | Course Knowledge Vault evidence & verified source provenance explorer | `KnowledgeEvidenceExplorer.tsx`, `CourseVaultPanel.tsx` | `tests/phase13.test.ts` |
| **DIF-02 & DIF-03** | Mode-separated Concept Mastery Map (`exam` vs `practice`, `n>=2`) & Practice-only Misconception Recovery | `conceptMastery.ts`, `ConceptMasteryMapPanel.tsx`, `StudentWorkspace.tsx` | `tests/phase13.test.ts` |
| **DIF-04** | Teach-Back & Real-World Transfer Viva modes in shared AI & Voice engine | `vivaModePresets.ts`, `vivaTurnHandler.ts`, `IndividualVivaModal.tsx` | `tests/phase13.test.ts` |
| **DIF-05** | Optional 1–5 Self-Confidence Calibration (strictly non-grading metadata) | `confidenceCalibration.ts`, `ConfidenceSelector.tsx`, `vivaTurnHandler.ts` | `tests/phase13.test.ts` |
| **DIF-06** | Curriculum Blueprint & Question-Bank Health Audit | `blueprintAudit.ts`, `BlueprintAuditPanel.tsx`, `QuestionBankPanel.tsx` | `tests/phase13.test.ts` |
| **DIF-07** | Explainable evaluation & audited Teacher/Admin Appeal resolution workflow | `AppealsWorkflowPanel.tsx`, `appealsRepository.ts`, `202611250007` | `tests/phase13.test.ts` |
| **RELEASE-01 & QA-10** | Backup export (`/api/admin/backup-export`), deployment/privacy docs, full test & lint gate | `server.ts`, `AdminGovernancePanel.tsx`, `DEPLOYMENT_AND_RELEASE.md`, `PRIVACY_AND_RETENTION.md` | `tests/phase11_12.test.ts` |
