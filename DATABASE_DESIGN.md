# DATABASE DESIGN — Supabase PostgreSQL & Private Storage

**System of Record:** Supabase PostgreSQL (mandatory).  
**Migration Strategy:** All schema, constraints, indexes, RLS policies, and RPCs will live in version-controlled SQL files under `supabase/migrations/` (created starting Phase 2 after project/region approval).

---

## 1. Entity Relationship Overview

```text
auth.users ──1:1──> profiles (role: admin|teacher|student, locale: bn|en)
                       ├── student_profiles (student_id, dept, level, term)
                       └── teacher_profiles (approval_status, institution)

courses ──< topics
   ├──< course_materials ──< course_material_versions ──< course_material_chunks (page, fts, vector)
   ├──< questions ──< question_versions (student_prompt, private_rubric_json, origin, approval_status)
   │                    └──< question_source_refs ──> course_material_chunks / online_source_refs
   └──< campaigns (owner_id, policy_json, source_mix, status, share_token)
           ├──< enrollments (campaign_id, student_id, verified_at)  [UNIQUE(campaign_id, student_id)]
           ├──< question_assignments (campaign_id, question_id, student_id, source: teacher_pinned|random, order_idx)
           │      [UNIQUE(campaign_id, question_id)]  <-- Enforces campaign-wide uniqueness!
           └──< viva_sessions (enrollment_id, status, started_at)
                  ├──< question_attempts (session_id, question_version_id, presented_at, deadline_at)
                  │      ├── answer_drafts (online-only server-ack autosave)
                  │      ├── answer_submissions (idempotency_key UNIQUE, transcript, text)
                  │      ├── answer_evaluations (score, max_score, rubric_evidence, uncertainty_flag)
                  │      ├── confidence_responses (DIF-05, isolated from marks)
                  │      └── review_requests / review_decisions (DIF-07 appeals)
                  ├──< session_events / peas_metrics / anti_cheating_events
                  └──< recording_metadata ──< recording_access_logs

notifications & notification_preferences (NOTIFY-01)
concept_mastery_evidence & misconception_evidence (DIF-02, DIF-03)
admin_audit_logs (immutable security & approval trail)
```

---

## 2. Key Schema & Constraint Highlights

1. **TQ-01 Privacy & Immutability:**
   - Student-facing views/queries expose only `question_versions.student_visible_prompt`, `max_marks`, `duration_seconds`, `language`, and allowed source metadata.
   - `reference_answer`, `expected_concepts`, `marking_rubric`, `follow_up_guidance`, and `examiner_notes` reside in a protected table/column group (`question_private_rubrics`) denied to `student` roles via RLS.
   - Editing an already-used question inserts a new `question_versions` row (`version_number + 1`) so past sessions remain auditable.

2. **ALLOC-01 Atomic Pinned-First Allocation (Postgres RPC):**
   - `UNIQUE (campaign_id, question_id)` on `question_assignments` prevents the same question ID from ever being assigned to two students in the same campaign, even under concurrent enrollment races.
   - `UNIQUE (session_id, question_id)` prevents duplicate questions inside one attempt.
   - RPC `allocate_campaign_questions(p_campaign_id, p_student_id)` runs inside a `SERIALIZABLE` / row-locked transaction: reserves `teacher_pinned` rows for that student first, verifies `pinned_count <= main_question_count`, then selects remaining slots from approved eligible `question_versions` respecting `source_mix` weights and topic distribution.

3. **Online-Resource Provenance (`QSRC-B`):**
   - `online_search_runs`: `id`, `actor_id`, `course_id`, `provider`, `query`, `filters_json`, `status`, `quota_info`, `created_at`.
   - `online_source_refs`: `id`, `run_id`, `url`, `title`, `domain`, `publisher`, `published_at`, `retrieved_at`, `excerpt`, `excerpt_hash`.

4. **Private Supabase Storage Buckets (No Public Buckets):**
   - `course-materials` (Private): PDF/JPG/PNG/WebP binaries uploaded by authorized Teachers. Path: `{course_id}/{material_id}/v{version}/{uuid}.{ext}`. Metadata/OCR text/chunks live in PostgreSQL.
   - `session-recordings` (Private): Optional explicit-consent screen/audio recordings with retention expiry (`expires_at`) and `recording_access_logs`.
   - `generated-reports` (Private): Optional archived PDF exports, served only via short-lived signed URLs after RLS authorization checks.

5. **Notifications & Locale (`NOTIFY-01`, `I18N-01`):**
   - `profiles.preferred_locale` (`'bn' | 'en'`, default `'en'`).
   - `notifications` (`id`, `recipient_id`, `event_type`, `title_key`, `payload_json`, `resource_type`, `resource_id`, `dedupe_key UNIQUE`, `read_at`, `created_at`) — never stores answers, rubrics, or signed URLs.

---

## 3. Free-Tier Guardrails & Backup/Restore Plan
- **Quota Verification:** Before Phase 2 provisioning, inspect current official Supabase Free plan limits (DB storage, file storage, egress, MAU, Realtime, Edge Functions, 7-day inactivity pause).
- **Storage Efficiency:** Deduplicate uploads via SHA-256 `file_checksum`; enforce per-file max size and pagination on all list queries; disable optional video recording by default unless quota permits.
- **Backup & Export:** Because Supabase Free does not provide automated point-in-time recovery, Phase 12 will document and test a manual `pg_dump` / JSON-CSV export and non-production restore drill.
