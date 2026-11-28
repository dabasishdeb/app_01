# PROJECT GUIDE — AI Viva Examiner Agent (Web / PWA)

**Active Phase:** `Phase 2 Implemented (Supabase Schema, RLS, Private Storage, Auth & Express BFF) — Live Remote Tests Pending Supabase Project Keys; Ready for Phase 3`  
**Target Platform (Approved Scope):** PC & Mobile-Responsive Web / PWA (React + TypeScript + Vite + Express + Supabase + PostgreSQL).  
**Note on Android Native Scope:** The 18-file specification kit references an existing Android Kotlin/Jetpack Compose repository. This workspace contains only a fresh Web starter template (`react-example`). Native Android APK/AAB development and Android-specific APIs (`SpeechRecognizer`, `MediaProjection`, `Android Enterprise Lock Task`) cannot be compiled or executed inside this Node/Vite container and are recorded honestly as outside this runtime's build scope unless an Android repo is later integrated.

---

## 1. Phase 0 Repository Audit Summary

| Area | Current State in Workspace | Notes |
|---|---|---|
| Frontend (`src/`) | Blank starter (`App.tsx` returns empty `<div>`, `index.css` imports Tailwind v4) | Clean slate; ready for `DESIGN-01` token/component setup in Phase 1 |
| Backend (`server.ts`) | Not yet created | Express `^4.21.2` + `tsx` + `@google/genai` `^2.4.0` installed |
| PWA (`manifest.json`, `sw.js`) | Not yet created | Will implement static app-shell caching + strict online-only block |
| Supabase (`supabase/`, client SDK) | Not yet installed or provisioned | Requires `@supabase/supabase-js` + user-approved project URL/keys |
| Git Repository | Not initialized (`.git` absent) | Recommend initializing Git before Phase 1 |
| Reference Image | `design-reference/scholarly-workspace-reference.jpg` missing from workspace | Using `DESIGN_REFERENCE_SPEC.md` tokens & layout specification |

---

## 2. Mandatory Product Decisions Locked in Phase 0
1. **Online-Only Policy (`ONLINE-01`):** No offline Viva, offline AI, offline drafts, local mutation queues, or offline uploads. Disconnection blocks protected actions and displays `Connection Required`. Only Supabase-acknowledged writes are guaranteed.
2. **Mandatory Backend (`SUPA-01`):** Supabase + PostgreSQL is the single system of record (Auth, RLS, migrations, Realtime, Private Storage, RPC/Edge Functions).
3. **Three Question Sources (`QSRC-01`):**
   - **Source A:** Course-material AI from Teacher-uploaded PDFs/images in private Supabase Storage with page-aware chunk provenance (`pgvector` + Postgres FTS).
   - **Source B:** Online-resource AI via a real server-side search/retrieval adapter with exact URL/title/domain/date/excerpt provenance.
   - **Source C:** Teacher-authored questions with `TQ-01` verbatim delivery in Text & Voice, immutable versioning, and private rubric protection.
   - **Mixed:** Any combination (`A+B`, `A+C`, `B+C`, `A+B+C`), never silent fallback without explicit Teacher policy.
4. **Scholarly Editorial UI (`DESIGN-01`):** Warm ivory (`#F8F7F2`), surface (`#FFFEFA`), ink (`#24211F`), deep burgundy (`#74283F`), parchment/sage/rose Practice Studio cards (`Topic Practice`, `Mock Viva`, `Rapid Fire`), visible `Join Campaign` route, and distinct Student / Teacher / Platform Admin workspaces.
5. **Bilingual & Notifications (`I18N-01`, `NOTIFY-01`):** Complete Bangla (`bn`) and English (`en`) UI localization without ever auto-translating Teacher-pinned question wording; persistent role-secure in-app notifications in PostgreSQL.

---

## 3. Runtime AI, Online Search & Free-Tier Planning

### Runtime AI Provider
- **Installed SDK:** `@google/genai` (`^2.4.0`), invoked **exclusively server-side** via Express `/api/*` routes (`GEMINI_API_KEY` never exposed to browser JS).
- **Capabilities Needed:** Intent classification, semantic rubric-grounded evaluation (structured JSON with deterministic `0 <= score <= max_score` server validation), follow-up generation, PDF/image OCR/extraction assistance (alongside open-source PDF/OCR tooling), and source-grounded question drafting.
- **Free-Tier & Privacy Guardrails:** Verify current Gemini API free-tier RPM/TPM/RPD limits, Bangladesh regional availability, and data-retention terms before production use. Send pseudonymous session IDs and question/answer text only—never student names, emails, or raw Student IDs.

### Online Resource Search Provider (Source B)
- **Server-Side Adapter Pattern:** Express `/api/search/online-sources` (or Supabase Edge Function) executes web queries with domain allow/block lists, freshness filters, SSRF checks, and short excerpt extraction.
- **Candidate Free Options to Verify at Phase 6:**
  1. Gemini `googleSearch` grounding tool via `@google/genai` (returns `groundingMetadata.groundingChunks` with exact URLs and titles—verify free-tier availability before enabling).
  2. Public educational/standards APIs or verified free-tier search API (e.g., Tavily / Brave / Serper free tier if user supplies an approved key, or academic APIs like OpenAlex/Wikipedia/arXiv where appropriate).
- **Fallback Rule:** If no free live search provider/quota is available or authorized, Source B must show an honest `Blocked / Provider Not Configured` state—never fabricate citations.

### Supabase Free-Tier Planning
- **Verify Before Phase 2 Provisioning:** Check current `supabase.com/pricing` limits for DB size, Storage size, egress, MAU, Realtime concurrent connections, Edge Function invocations, active project count, 7-day inactivity pause policy, and backup/export availability (Free tier typically lacks automated PITR/daily backups—manual `pg_dump` / CSV export & non-prod restore testing required in Phase 12).
- **Bangladesh Latency:** Test nearby regions (e.g., Singapore `ap-southeast-1` / Mumbai `ap-south-1` if available on Free tier) with user approval before creating the remote Supabase project.

---

## 4. Phase 1–13 Implementation Plan (Web/PWA Track)

| Phase | Scope & Key IDs | Exit Gate |
|---|---|---|
| **Phase 0** | Read-only audit & 7 documentation files *(Current)* | User review & approval |
| **Phase 1** | Design system tokens (`DESIGN-01`), Bangla/English i18n (`I18N-01`), Portal entry (`PORTAL-01`), Online-only guard (`ONLINE-01`), Domain & PEAS contracts (`PEAS-01`) | 10-point check + responsive screenshots |
| **Phase 2** | Supabase Auth, role profiles (`ROLE-01`), SQL migrations, RLS, private Storage buckets, Realtime setup (`SUPA-01`) | RLS allow/deny matrix (10+ security checks) |
| **Phase 3** | Courses/topics, PDF/image upload + extraction/OCR/chunking (`FILE-01`, `QSRC-A`), Teacher Question Bank + `TQ-01` authoring/approval/versioning/pinning | Upload, OCR, provenance & TQ-01 E2E |
| **Phase 4** | Campaign creation wizard, validation, HTTPS link/QR/Web Share/Copy Link, Student academic verification & enrollment (`CAMP-01`, `STUDENT-01`) | Cross-browser join & duplicate-enrollment tests |
| **Phase 5** | Atomic pinned-first + unique random allocation RPC (`ALLOC-01`), capacity guard, server-authoritative per-question timer & recovery (`TIMER-01`) | 10+ concurrent allocation & timer race tests |
| **Phase 6** | Runtime AI proxy (`/api/*`), Three-source engine (`QSRC-01`, `QSRC-A/B/C/MIX`), Intent, Semantic Evaluation, Exam/Practice, Follow-up, Adaptive, PEAS (`AI-01`) | Grounded evaluation & citation accuracy tests |
| **Phase 7** | Text Viva + Two-way Web Voice Viva (Web Speech API / SpeechRecognition + SpeechSynthesis, editable transcript, TTS-aware timer, text fallback) (`VOICE-01`) | Browser voice lifecycle & permission tests |
| **Phase 8** | Browser anti-cheating (`visibilitychange`/focus), false-positive distinction, strict termination & Teacher retake (`INTEGRITY-01`) | Browser limitation & integrity audit tests |
| **Phase 9** | Teacher Live Monitoring, synchronized structured Student POV (`MONITOR-01`), optional consented `getDisplayMedia` screen share/record/replay (`RECORD-01`) | Realtime POV, consent & private storage tests |
| **Phase 10** | Student/Teacher/Admin Dashboards, Analytics, PDF Reports (`DASH-01`), Persistent In-App Notifications (`NOTIFY-01`) | Role isolation, idempotency & PDF tests |
| **Phase 11** | Full PC/Mobile PWA parity, Web App Manifest, installability, static-only Service Worker (`PWA-01`) | Lighthouse/PWA install & offline-block audit |
| **Phase 12** | Hardening, RLS audit, backup/export/restore test, accessibility (WCAG AA), release docs (`RELEASE-01`) | Full `SUPERVISOR_ACCEPTANCE_CHECKLIST` pass |
| **Phase 13** | 7 Mandatory Differentiators sequentially: `DIF-06` → `DIF-01` → `DIF-07` → `DIF-02` → `DIF-03` → `DIF-04` → `DIF-05` | 10-point verification gate per DIF feature |
