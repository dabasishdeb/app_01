# Premium Unique Features — Detailed Acceptance Reference

This file is a detailed acceptance reference for the seven mandatory additive DIF features. The compact `PROJECT_MASTER_PROMPT.md` is the normal entry point; the full detailed requirements are also preserved in `PROJECT_MASTER_PROMPT_FULL_REFERENCE.md`. Reuse existing core functionality—especially the Phase 3/6 PDF/image ingestion and three-source question engine. Do not build duplicate subsystems. All application operations remain online-only.

# Premium Differentiation Track — Additive Product Features

This file defines additional product differentiators for AI Viva Examiner Agent. These features extend the original product; they do not replace, weaken, or duplicate existing requirements. Treat them as required additions to the product scope, subject to the repository audit and exact capability of the existing implementation.

## Execution and scope rules

1. First inspect the real repository and current requirement checklist. If an equivalent feature already exists and passes its acceptance criteria, reuse and improve it; do not create a duplicate subsystem. Record the evidence and map the existing implementation to the feature ID.
2. Do not start this track before the original core phases needed by the feature are stable. In particular, Course Knowledge Vault depends on secure backend storage, question bank and runtime AI integration; mastery/diagnostics depend on reliable evaluation history; appeals depend on role security and audit logging.
3. Add one feature at a time. The 10 independent verification checks and no-premature-task-switching rule in the master prompt apply to every feature and meaningful sub-feature here. No feature is complete from a mockup, static demo, fake data, or a successful build alone.
4. Prefer open-source and genuinely free-tier components. Verify current pricing, usage quotas, regional availability, licences, privacy terms and data retention before selecting them. Do not enable billing or use paid APIs without explicit approval. If free quota or compute capacity is insufficient, implement the safe provider abstraction and all locally testable work, then mark only provider-dependent items Blocked/Not Tested with a checkpoint. Never fabricate AI output.
5. All AI-generated questions, rubrics, explanations and remediation content intended for official campaigns must pass Teacher approval where applicable. Practice-only content must be visibly labelled.
6. These features must share the existing user, course, topic, question, campaign, evaluation, PEAS, session, authorization and reporting architecture. Do not create an isolated second app or duplicate scoring system.
7. Before implementation, Claude must confirm exact acceptance criteria and dependencies, propose the smallest implementation sequence, and identify data migrations, privacy risks and rollback steps.

---

## DIF-01 — Course Knowledge Vault and Three-Source Question Generation

### User value
The three selectable question sources are **Course-material AI**, **Online-resource AI**, and **Teacher-authored**: (A) course PDFs/images uploaded to Supabase, (B) credible online resources retrieved through a real server-side search provider, and (C) questions manually authored by the Teacher. A Teacher can choose any source alone or combine them in Mixed mode. The platform indexes evidence and tracks provenance so the AI does not pretend generic model knowledge came from a source.

### Required behaviour
- Provide a secure Teacher resource library with upload, title, course/topic mapping, version, processing status, access control, replace/archive/delete and retention controls.
- Extract text and preserve page/slide/section locations where the format allows. Detect empty, encrypted, unsupported, corrupted and scanned/image-only files; report the exact status instead of silently indexing nothing.
- Chunk and index extracted text with source metadata. Prefer open-source/local parsing and embedding options or a verified free database capability; keep a lexical/full-text fallback where vector search or embeddings are unavailable.
- For Source A, suggest questions, expected concepts and draft rubrics from retrieved PDF/image passages with page/section references. For Source B, use a real server-side online search/retrieval provider, prefer credible public primary sources, and retain exact URL/title/domain/publisher/date/retrieval metadata plus permitted short supporting excerpts; never fabricate citations or scrape restricted/paywalled pages. Verify current provider free tier, Bangladesh availability, privacy/terms and pricing before use; no paid API/billing without approval. For Source C, let Teacher manually create, edit, version, approve and pin their own questions. Every AI-generated official question from A/B requires Teacher approval before publication.
- In Practice/learning mode, generate questions and explain concepts using relevant retrieved PDF passages (A) or permitted web evidence (B), with visible source references; Teacher-authored questions (C) are delivered exactly as saved. Clearly state when available evidence does not support an answer.
- Official Exam mode must obey campaign rules: do not reveal reference answers, hidden source text, hints or teacher-only material to the student. The evaluator may use authorized source/rubric context privately.
- Keep files private. Enforce course/teacher/student authorization server-side. Use short-lived authorized file access, safe file type/size limits, upload validation, deletion and retention policy. Never expose storage service credentials in the client.
- Preserve document/version/page references and online URL/title/retrieval snapshots in question provenance so a Teacher can see exactly which evidence informed each question. Support Mixed combinations with configurable source counts/weights and no silent source switching.

### Acceptance criteria
- A Teacher can upload, process, inspect status, map, replace/archive and remove an authorized resource through a real UI and backend.
- A student cannot access another course's or Teacher's private source files.
- End-to-end tests pass for all three sources individually and Mixed combinations: a PDF-grounded question traces to its exact page; an online-grounded question traces to a real accessible URL/source; and a Teacher-authored question is delivered verbatim. Unsupported questions are never presented as source-backed.
- A retrieval/evaluation flow works end-to-end with a real configured provider. Provider outage, unsupported scan and quota exhaustion show honest states and never produce fabricated citations.
- Tests cover malformed/empty/large/unsupported files, authorization, deletion, versioning, PDF/web retrieval quality, exact citation correctness, empty/stale/conflicting/broken web results, provider timeout/quota/outage, restricted pages, prompt injection, source snapshots, approval and Mixed allocation.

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

This is a suggested dependency-aware order, not permission to skip requirements. Complete one DIF feature and its complete 10 independent verification checks before starting the next. If the audit finds a dependency is not ready, finish the dependency first and update the sequence transparently.

## Privacy, fairness and product-claim safeguards

- Use data minimization, consent, least privilege, access control, secure deletion/retention and server-side authorization for all new features.
- Never treat automated mastery, misconception, confidence or blueprint analysis as infallible. Explain evidence, sample size and limitations.
- Never use voice accent, pitch, gender, disability, device quality or unrelated personal characteristics to score academic correctness.
- Do not claim that these features are globally unique, patented, bias-free or scientifically validated unless independently verified. Describe the product value honestly.
- Do not add decorative UI, fabricated analytics, unreviewed AI-generated official questions, or paid dependencies without approval.


---

# Additional mandatory core capability — TQ-01 Teacher-authored and pinned questions

This capability is part of the main product scope in `PROJECT_MASTER_PROMPT.md` Section 5.6. It is **not** a replacement for or renumbering of DIF-01..DIF-07.

Teachers must be able to create, edit, approve, version, preview and organize questions in the shared Question Bank; select one or more approved questions; assign them to a named student/session; and require the AI examiner to ask the exact stored student-visible wording in both Text and Voice modes. The approved rubric/reference answer remains private and is used only for evaluation.

For campaigns, pinned questions are reserved for one specific student before random allocation fills the remaining slots. Preserve the existing hard rule that a question ID can be assigned to only one student per campaign. Pinned questions count toward the configured question count and capacity check. Never silently reuse or substitute a selected question. Use Supabase transactions/constraints/RLS and immutable question-version snapshots. Complete the full 10 independent verification checks and the TQ-01 tests in Section 18.2A of the master prompt.
