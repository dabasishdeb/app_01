# CLAUDE BOUNDED-FEATURE PROMPT TEMPLATE

Read `CLAUDE.md`, `AGENTS.md`, `PROJECT_MASTER_PROMPT.md`, the relevant sections of `PROJECT_MASTER_PROMPT_FULL_REFERENCE.md`, and only the supporting guides for this feature. Inspect the real repository and latest checklist/checkpoint.

**Implement only this approved task:** `[PHASE / FEATURE / REQUIREMENT IDs]`.

## Before coding
- Inspect current implementation, Git status/diff, migrations, tests and data flow; reuse equivalent existing functionality.
- List each acceptance criterion and exact requirement ID.
- Identify files/modules/migrations, UI states, Supabase/RLS/storage implications, security/privacy risks and rollback plan.
- Confirm the task does not create an offline operation or duplicate existing subsystem.

## Implementation rules
- Complete the real Android/PWA/backend user flow; no placeholders, fake data, fake AI, decorative controls or schema-only completion.
- Supabase + PostgreSQL is the required backend. Keep secrets server-side and migrations/RLS/functions version-controlled.
- Product is ONLINE-ONLY. No offline drafts/queues/Viva/AI/submissions/uploads. Connection loss blocks actions; resume only from server-acknowledged state and authoritative timer/policy.
- Preserve every existing requirement and prior working feature. Keep all three question sources and Mixed combinations. Preserve TQ-01 exact Teacher-question delivery in Text and Voice.
- Use maximum practical free-tier capability without bypassing quota or incurring charges. Do not enable billing or use paid providers without explicit approval.
- Stay on this feature until all acceptance criteria are genuinely complete. There is no arbitrary timebox. Fix repository-controlled failures; do not switch early.

## Mandatory QA before moving on
Complete the 10 distinct QA checks in Section 0 of `PROJECT_MASTER_PROMPT.md`. For allocation, concurrency, idempotency, timer and security-critical paths, also run at least 10 distinct repeat/batch scenarios. Record exact commands, environment, real outputs and evidence in `TEST_PLAN_AND_RESULTS.md`. Fix failures and rerun affected tests plus regressions.

If an external credential/provider/device/quota blocks part of the feature, finish safe independent work, mark only affected criteria Blocked/Not Tested, explain exact user action, write `CURRENT_WORK_CHECKPOINT.md`, and do not claim completion or start another feature.

At the end, report in simple Bangla: real work completed, files changed, migrations/manual steps, each QA status/evidence, build/test commands/results, limitations/blockers, and the next feature (do not start it).


## UI/design requirement for screen-related work
Before implementation, inspect `DESIGN_REFERENCE_SPEC.md` and `design-reference/scholarly-workspace-reference.jpg`. Preserve the scholarly editorial visual identity and shared tokens. For Student Workspace work, do not omit Topic Practice, Mock Viva, Rapid Fire or Join Campaign. Teacher/Admin layouts must remain role-distinct. Include actual phone/tablet/desktop screenshots and accessibility/interaction evidence in the feature gate.
