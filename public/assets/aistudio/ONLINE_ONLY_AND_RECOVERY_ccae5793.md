# ONLINE-ONLY & CONNECTION-RECOVERY SPECIFICATION

**Status: Mandatory product decision.** This application cannot be operated offline. This file clarifies recovery; it does not permit offline features.

## Required behavior
1. Internet is required for authentication, protected data, course/PDF/image access, file upload, extraction status, question authoring/saving, AI generation, online search, enrollment, campaign management, Viva, answer submission, evaluation, live monitoring and results.
2. No offline Viva, offline AI, offline question generation, offline enrollment, offline answer submission, offline question editing, offline file queue, offline mutation queue, Room-based offline drafts or later background sync.
3. When disconnected, show a clear full-screen/inline `Connection required` state and disable affected actions. Do not present stale protected data or cached private/protected content as current or usable offline. The app may display a basic connection error/retry surface and non-sensitive local preferences only; no application data or operation is available offline.
4. Only data with a successful server acknowledgement from Supabase is guaranteed saved. While online, eligible answer drafts may autosave directly to Supabase, with explicit Saved/Pending/Failed status. A local unacknowledged draft is not guaranteed and must never be represented as saved.
5. The server deadline continues during client power loss or network interruption by default. No client-side timer reset or automatic time extension. If a Teacher needs a grace/interruption rule, it must be configured before campaign publication, have bounded limits, be enforced by trusted backend logic and be audited.
6. Reconnect procedure: regain Internet → refresh/authenticate session → fetch authoritative campaign/session/question/deadline state from Supabase → recover missed Realtime changes → verify policy/deadline → resume only if allowed. Otherwise mark Timed Out, Interrupted or Pending Review as defined by campaign policy.
7. All writes use idempotency keys or equivalent unique constraints. Reconnect cannot duplicate enrollments, allocations, submissions, evaluations, marks, reports, audit events or uploads.
8. File uploads: use resumable upload only after connection returns; check file hash/size/MIME, verify final Storage object, then commit metadata/processing state. Incomplete upload must remain visibly Incomplete/Retryable, never Success.
9. Teacher monitoring must show Connected, Reconnecting, Connection Lost, Timed Out or Completed from truthful server/client events. Use heartbeat timeout with disclosed detection delay; do not claim instant detection.
10. Android Room, if already present, may only store non-authoritative read-only cache for display/performance. It cannot enable actions or replace Supabase. It is acceptable to omit Room.
11. PWA service worker may cache public static app-shell files for installation, but not private API responses, course PDFs, student answers, hidden rubrics, recordings or secrets. Opening while disconnected must clearly state that Internet is required.

## Required test cases
- Disable Wi-Fi during login, PDF upload, question generation, campaign publish, enrollment, Viva question display, text answer typing, answer submission, voice capture/transcription, evaluation and live monitoring.
- Verify no operation falsely reports success without server acknowledgement.
- Reconnect before/after the server deadline; verify resume vs timeout exactly follows published policy.
- Power-cycle app/device and recover from Supabase state; verify no deadline reset.
- Test repeated retry/reconnect for duplicate submission/allocation/evaluation/upload prevention.
- Verify PWA offline shell displays connection-required state and no private cached data/actions.
- Verify all previously committed data persists and any uncommitted data is honestly identified.

**Acceptance:** online-only behavior is enforced on Android and PWA; all relevant connection-loss/recovery tests pass; no offline operation path exists.
