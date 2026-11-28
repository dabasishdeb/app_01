# Change Log — Supervisor Gap Closure

This revision closes the issues found during the supervisor-style review:
1. Resolved the contradiction between online-only product behavior and older offline cache/draft language.
2. Locked Supabase + PostgreSQL as the mandatory backend; removed backend reselection wording from the phase plan.
3. Made the compact master the canonical entry point and included the exact full-reference filename it names.
4. Standardized phase numbering as Phase 0–13; Phase 13 contains the seven DIF sub-features, not a separate Phase 14.
5. Aligned Claude first prompt, CLAUDE.md, AGENTS.md, workflow and feature template with the same decisions.
6. Added a precise online-only failure/reconnect policy: only server-acknowledged state is guaranteed; server deadlines remain authoritative; no offline mutation queue.
7. Strengthened PDF/image storage and processing acceptance: private Storage binary, Postgres metadata/text/chunks/provenance, extraction/OCR, confidence/needs-review, retry and verification.
8. Added a supervisor checklist and requirement traceability map covering all core and DIF requirements.
9. Re-stated the exact three question sources and Mixed combinations, with real server-side online search and verifiable citations.
10. Added final release/deployment, backup/restore, privacy, accessibility and evidence checks.

No requirement was intentionally removed. Existing detailed requirements are preserved in `PROJECT_MASTER_PROMPT_FULL_REFERENCE.md`; the compact prompt points to it by its exact packaged filename.

11. Clarified Teacher/Admin account provisioning so users cannot self-assign privileged roles.
12. Made the per-feature QA rule explicit as 10 independent verification checks (not one test repeated ten times); high-risk concurrency/security scenarios remain additional.
13. Removed stale wording that implied Room/backend offline mutation sync; answer drafts persist only through acknowledged online Supabase writes.
14. Clarified DIF-01 in Phase 13 as an additive enhancement to the core PDF/image ingestion and three-source engine, not a duplicate subsystem.
15. Added reproducible APK/AAB, user-managed signing, PWA build/hosting and publication-approval expectations.

16. Removed the duplicate NOTIFY-01 section in the full reference and the duplicate Teacher-notification step in the journey.
17. Split QSRC-01 (the mandatory three-source question-generation engine) from DIF-01 (the additive Course Knowledge Vault enhancement) across the master, full reference, Supabase guide and traceability map.
18. Added explicit notification persistence and locale preference guidance to the Supabase implementation guide.
19. Clarified that anti-cheating interruption handling can save/submit only through an online server-acknowledged operation; it must never create an offline draft or queue.
20. Added QSRC-01 as a parent requirement in the traceability map and identified I18N-01/NOTIFY-01 there as first-class requirements.


## DESIGN-01 — User-supplied scholarly workspace reference added
- Added the original user screenshot under `design-reference/` and a detailed `DESIGN_REFERENCE_SPEC.md`.
- Made the ivory/burgundy editorial visual direction mandatory in compact/full master prompts and persistent Claude instructions.
- Defined functional Student Workspace cards (Topic Practice, Mock Viva, Rapid Fire) as presets of the existing Individual Viva engine, plus a separate visible Join Campaign route.
- Defined distinct Teacher and Platform Admin workspaces using the same visual identity.
- Added screenshot-based responsive/accessibility acceptance and traceability evidence.
