# AI Viva Examiner Agent — Claude Starter Kit

This ZIP contains prompts, workflow rules and acceptance specifications for Claude. **It does not contain the Android application source code.** Use it alongside the existing Android Studio/PWA repository.

## Start here
1. Back up your actual application repository and check Git status.
2. Extract this folder. Review any filename conflicts before copying the instruction files to the actual repository root. Do not replace app source/data.
3. Open the real project with an authorized Claude workspace/IDE that can inspect/edit the files and run builds/tests. A chat-only Claude session cannot directly change local files or run your emulator.
4. `PROJECT_MASTER_PROMPT.md` is the compact controlling master prompt. Use it as the normal entry point.
5. `PROJECT_MASTER_PROMPT_FULL_REFERENCE.md` preserves the detailed original acceptance requirements. Read only the relevant sections for each feature; read it fully once during Phase 0.
6. Send `CLAUDE_FIRST_PROMPT.md` first. It authorizes **Phase 0 read-only audit only**. Review the Bangla audit report and approve before implementation.
7. After approval, send one bounded feature at a time using `CLAUDE_FEATURE_PROMPT_TEMPLATE.md`. Follow `CLAUDE_WORKFLOW.md`.

## Files

`PROJECT_GUIDE.md`, `REQUIREMENTS_CHECKLIST.md`, `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `SECURITY_AND_PRIVACY.md` and `TEST_PLAN_AND_RESULTS.md` are project documents Claude creates/updates during Phase 0; they are not supplied as pre-filled files because their contents must come from the actual application repository. `CURRENT_WORK_CHECKPOINT.md` is created only when work is interrupted or blocked.

- `PROJECT_MASTER_PROMPT.md` — compact controlling requirements and phase plan.
- `PROJECT_MASTER_PROMPT_FULL_REFERENCE.md` — full detailed original and later-added requirements and acceptance criteria.
- `DESIGN_REFERENCE_SPEC.md` + `design-reference/scholarly-workspace-reference.jpg` — mandatory user-provided visual direction and acceptance criteria.
- `USER_JOURNEY_WORKFLOW.md` — install-to-result Student, Teacher and Admin workflows.
- `CLAUDE.md`, `AGENTS.md` — persistent coding-agent rules.
- `CLAUDE_FIRST_PROMPT.md` — Phase 0 read-only audit prompt.
- `CLAUDE_WORKFLOW.md` — how to run Claude efficiently.
- `CLAUDE_FEATURE_PROMPT_TEMPLATE.md` — bounded feature prompt.
- `SUPABASE_IMPLEMENTATION_GUIDE.md` — mandatory Supabase architecture/security/quota guidance.
- `ONLINE_RESOURCE_QUESTION_GENERATION.md` — real web-source question generation rules.
- `ONLINE_ONLY_AND_RECOVERY.md` — no-offline policy and reconnect behavior.
- `PREMIUM_UNIQUE_FEATURES.md` — DIF-01 through DIF-07 detailed scope.
- `SUPERVISOR_ACCEPTANCE_CHECKLIST.md` — final teacher/supervisor review.
- `REQUIREMENT_TRACEABILITY_MAP.md` — requirement IDs and expected evidence.
- `CURRENT_WORK_CHECKPOINT_TEMPLATE.md` — exact resume point at hard quota/context/blocker.
- `CHANGELOG_SUPERVISOR_GAP_CLOSURE.md` — summary of specification conflicts and consistency fixes made in this kit.

## Visual direction
- Student Workspace follows the supplied scholarly editorial reference: warm ivory, burgundy, elegant serif, engraved academic illustration, Practice Studio cards (Topic Practice, Mock Viva, Rapid Fire) and visible Join Campaign.
- Teacher and Platform Admin share the brand but have distinct workspaces. Read `DESIGN_REFERENCE_SPEC.md` before frontend changes.

## Key decisions already made
- Backend: Supabase + PostgreSQL, mandatory. Do not reselect Firebase.
- Product operation: Online-only. No offline Viva, AI, questions, submissions, upload queue or offline mutation sync.
- Question generation: exactly three sources—(A) uploaded course PDF/image content from Supabase, (B) real online resources via server-side search/retrieval and verifiable citations, (C) Teacher-authored questions. Mixed means combinations of A/B/C.
- Teacher-selected question: exact saved wording delivered in Text and Voice; private rubric/reference answers stay protected.
- Android + PC PWA share the same backend/business rules and brand/design system, while the Student, Teacher and Platform Admin roles remain distinct.
- UI is mandatory Bangla/English; exact Teacher-authored question wording is never auto-translated. Persistent role-secure in-app notifications are mandatory; push is optional/opt-in only when a free provider is verified.
- Every feature requires the 10 independent verification checks; critical concurrency/security flows additionally require at least 10 distinct scenarios.
- Use maximum practical free capability without quota evasion, paid billing or fake implementation.

## Honest limitation
No prompt can guarantee an absolutely bug-free application or force a free provider to offer unlimited runtime AI/search. The workflow reduces omission risk through traceability, implementation gates, testing evidence and explicit blocker reporting. All claims must match actual test results.
