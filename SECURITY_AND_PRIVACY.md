# SECURITY AND PRIVACY — AI Viva Examiner Agent

## 1. Role & Permission Matrix (`ROLE-01`)

| Capability | Platform Admin | Teacher | Student | Signed-Out |
|---|---|---|---|---|
| View Welcome / Portal Selection | Yes | Yes | Yes | Yes |
| Register as Student (with verification) | N/A | N/A | Yes | Yes |
| Self-promote to Teacher / Admin | **Denied (Server)** | **Denied (Server)** | **Denied (Server)** | **Denied** |
| Approve Teacher Accounts / Platform Policies | **Yes** | Denied | Denied | Denied |
| Create/Upload Course & Materials (Own/Assigned) | Oversight | **Yes** | Denied | Denied |
| View Private Rubrics / Reference Answers | Audit Only | **Yes (Own/Course)** | **Denied (RLS)** | Denied |
| Create/Approve/Pin Questions (`TQ-01`) | Policy Oversight | **Yes (Own/Course)** | Denied | Denied |
| View Live Monitor / Student POV / Appeals | Audit Only | **Yes (Own Campaign)** | Own Session Only | Denied |
| Take Viva / View Own Permitted Results | Denied | Preview Only | **Yes (Own Only)** | Denied |

- **Portal Choice != Authorization:** Selecting "Teacher / Admin Portal" in the UI only navigates to the sign-in screen; Supabase JWT + `profiles`/`user_roles` enforced by RLS & Express middleware govern every action.
- **Teacher & Admin Provisioning:** Platform Admin accounts are provisioned strictly by owner-controlled server bootstrap; Teacher accounts require Admin approval or verified institutional invite token.

---

## 2. Secret & Key Boundaries
- **Client-Safe (`VITE_*`):** Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (safe only alongside strict RLS).
- **Strictly Server-Side (`process.env` in `server.ts` / Edge Functions):**
  - `GEMINI_API_KEY` (Runtime AI)
  - `SUPABASE_SERVICE_ROLE_KEY` (Privileged RPC/admin operations)
  - Online Search Provider API keys (Source B)
  - Database connection strings / JWT secrets
- `.env*` files (except `.env.example`) are gitignored and never read into client bundles or logs.

---

## 3. Supabase RLS & Storage Security Rules
1. **RLS Enabled Everywhere:** Every exposed PostgreSQL table enables `ROW LEVEL SECURITY` with default-deny and explicit least-privilege policies scoped to `auth.uid()`.
2. **SECURITY DEFINER Hygiene:** Any privileged SQL function (e.g., atomic question allocation) uses `SET search_path = public, pg_temp`, validates caller identity via `auth.uid()`, and restricts `EXECUTE` grants.
3. **Private Storage & Signed URLs:** `course-materials` and `session-recordings` buckets are private. Downloads require a server-verified authorization check before issuing a short-lived signed URL (e.g., 60–300 seconds).
4. **Upload Hardening (`FILE-01`):** Validate file extension, MIME type, magic-byte signature, and max byte size on upload; sanitize filenames using opaque UUID paths; compute SHA-256 checksums.

---

## 4. Prompt-Injection, AI Data Minimization & Recording Privacy
- **Untrusted Content Isolation:** Uploaded PDF/image text (`QSRC-A`) and retrieved web snippets (`QSRC-B`) are wrapped as untrusted data blocks in AI prompts; system/rubric/exam-policy instructions strictly override any instructions embedded inside documents or webpages.
- **SSRF & Web Scraping Safety:** Online search adapter blocks private/loopback IP ranges, enforces timeouts/response size caps, obeys robots/terms, never bypasses login/paywalls, and stores short excerpts rather than full copyrighted pages.
- **PII Minimization:** Runtime AI calls transmit pseudonymous session IDs, topic, question, rubric, and answer text—never student names, emails, or real Student IDs.
- **Recording & Anti-Cheating Consent (`RECORD-01`, `INTEGRITY-01`):**
  - Browser `visibilitychange`/blur events are logged transparently with false-positive distinctions (never equating a brief permission dialog or network drop to confirmed cheating without policy thresholds).
  - Optional screen sharing/recording (`getDisplayMedia`) requires explicit pre-session disclosure, browser permission, a persistent visible `Recording Active` banner, and a clear retention/deletion policy. No secret camera or microphone capture.
- **Immutable Audit Logs:** Question edits/approvals, pinned assignments, integrity events, recording accesses, result releases, and human appeal decisions (`DIF-07`) write immutable rows to `admin_audit_logs`.
