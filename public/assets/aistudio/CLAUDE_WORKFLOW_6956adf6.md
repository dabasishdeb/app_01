# CLAUDE WORKFLOW — AI VIVA EXAMINER AGENT

## 1. Prepare the workspace
1. Back up the actual Android/PWA project and check Git status.
2. Extract/copy this instruction kit into the existing project root only after reviewing filename conflicts. Do not overwrite app source or user data.
3. `USER_JOURNEY_WORKFLOW.md` defines the end-user install-to-result flows. `PROJECT_MASTER_PROMPT.md` is the compact controlling prompt. `PROJECT_MASTER_PROMPT_FULL_REFERENCE.md` preserves detailed acceptance criteria. Read the compact file for every task; read only relevant full-reference sections/guides for the active feature. Phase 0 reads the entire reference, requirement traceability map and supervisor acceptance checklist once.
4. The ZIP is an instruction kit, not the Android application source.

## 2. First run — Phase 0 only
Send `CLAUDE_FIRST_PROMPT.md` to Claude with workspace access. Phase 0 is read-only for production code, migrations, dependencies, credentials, cloud resources and billing. Review the Bangla audit report and approve before Phase 1.

## 3. Implement one feature at a time
1. Give Claude one bounded feature/requirement ID using `CLAUDE_FEATURE_PROMPT_TEMPLATE.md`.
2. Claude inspects existing implementation and docs, states criteria/files/risks/rollback, then implements the complete real flow.
3. It must stay on that feature until Definition of Done and 10 independent verification checks pass. No arbitrary timebox, but hard quotas and external blockers must be respected.
4. For a fixable failure, keep debugging and retest. Do not jump to another feature.
5. For critical concurrency/security/idempotency/timer logic, run at least 10 distinct scenarios beyond the ten QA categories.
6. Update traceability, docs, migrations and test evidence.

## 4. UI reference rule
For any frontend/design task, inspect `design-reference/scholarly-workspace-reference.jpg` and follow `DESIGN_REFERENCE_SPEC.md`. Keep the same scholarly editorial brand across portals while keeping role workflows distinct. Record actual screenshots and run DESIGN-01 checks.

## 5. Fixed architecture decisions
- **Backend:** Supabase + PostgreSQL is mandatory. Never reselect Firebase/another production backend.
- **Operation:** Online-only; no offline Viva, AI, uploads, submissions, drafts, queues or offline mutation sync. Disconnection blocks actions. Recover from server-acknowledged Supabase state after reconnect. See `ONLINE_ONLY_AND_RECOVERY.md`.
- **Question sources:** A) Supabase course PDF/image retrieval; B) real online search/retrieval via secure server-side provider with citations; C) Teacher-authored approved question. Support individual sources and all Mixed combinations.
- **Storage:** binary PDFs/images/consented media in private Supabase Storage; metadata/extracted text/chunks/provenance/status in PostgreSQL.
- **UI:** same design system for both portals; separate permissions/navigation for Student, Teacher and Platform Admin.
- **Voice:** AI TTS plus Student speech recognition/transcription and spoken feedback; no one-way-only voice feature.
- **Localization/notifications:** Bangla + English UI; preserve exact Teacher question wording; authenticated in-app notifications mandatory, push only opt-in and after free-provider verification.

## 6. Free tier and external actions
Use maximum practical free capabilities, without quota evasion, extra accounts to evade limits, paid trials, paid APIs, billing or charges. Verify current official docs/pricing/privacy/region/quota at implementation time. Never assume Claude access includes a runtime AI API. Never enable billing, deploy, create cloud resources, delete data or perform destructive migrations without explicit user approval. If no suitable free provider exists, implement the secure adapter contract and mark live provider-dependent work Blocked/Not Tested; never fake it.

## 7. Checkpoint and resume
At hard context/session/free quota, write/update `CURRENT_WORK_CHECKPOINT.md`: active phase/feature IDs; completed/remaining acceptance criteria; exact files and diff/status; migrations; commands actually run; test results/evidence; failures; blocker and required user action; exact next command/action. Next session resumes the same feature first and must not redo passed work unnecessarily. No background-work claims.

## 8. User review and release
Phase 0 requires approval. Routine reversible implementation decisions within the approved scope do not require repeated approval. Obtain approval for billing, paid services, credentials, production data migration, destructive actions, external resource creation or public deployment. Final release must pass `SUPERVISOR_ACCEPTANCE_CHECKLIST.md`; disclose all remaining blockers/limitations.
