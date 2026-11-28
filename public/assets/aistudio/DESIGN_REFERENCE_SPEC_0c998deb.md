# DESIGN-01 — Scholarly Editorial UI Reference Specification

**Status:** Mandatory design requirement for Student, Teacher and Platform Admin experiences.  
**Primary visual reference:** `design-reference/scholarly-workspace-reference.jpg` (user-provided screenshot).  
**Controlling rule:** Reproduce the visual language and interaction quality, not a pixel-perfect clone. Preserve all existing functional requirements and the established application architecture.

## 1. Visual direction

Build a premium, calm, scholarly, editorial academic product. The reference combines an ivory paper-like canvas, deep burgundy identity, elegant large serif headlines, restrained sans-serif supporting text, fine divider rules, a wide engraved university illustration, generous whitespace and softly tinted practice cards. Do not turn it into a generic admin template, neon AI dashboard, excessive-gradient SaaS page or default Material 3 sample screen.

Use the screenshot as a visual benchmark for hierarchy, proportions, spacing and tone. Do not reuse the screenshot itself as a production hero image, crop its UI, copy its institution illustration, or copy its logo artwork. Create original brand assets and use original, generated, public-domain or properly licensed illustrations. Record asset source/licence. If no suitable image is available, use a tasteful original vector/illustration treatment; never use a random stock image or broken remote URL.

## 2. Design tokens (starting values; document and centralize)

| Token | Starting value | Usage |
|---|---|---|
| `canvas` | `#F8F7F2` | Main warm ivory background |
| `surface` | `#FFFEFA` | Main cards and navigation |
| `ink` | `#24211F` | Primary text / headings |
| `muted` | `#716C66` | Secondary text, only where contrast passes |
| `burgundy` | `#74283F` | Brand, primary CTA, active navigation |
| `burgundy-deep` | `#5D1F32` | Hover/pressed/emphasis |
| `line` | `#DED9CF` | Thin dividers and borders |
| `parchment-card` | `#F2EEE2` | Guided / topic practice card |
| `sage-card` | `#E9EEE7` | Immersive / mock viva card |
| `rose-card` | `#F3E8E5` | Quick drill card |
| `paper-shadow` | subtle warm low-opacity shadow | Elevation only when it improves separation |

Treat these as starting tokens, not scattered hardcoded values. Centralize in Compose theme and web CSS variables/design tokens. Small text must meet WCAG AA contrast (normally 4.5:1); large text and meaningful graphics at least 3:1. Do not make small grey text pale merely to mimic the screenshot. The three card tints are backgrounds, not text colors.

## 3. Typography and iconography

- Use an elegant editorial serif for large English display headings and section titles; pair it with a clean highly readable sans-serif for body copy, controls, data and navigation.
- Support Bangla correctly. Use a properly licensed Bangla-capable font/fallback (for example, a verified Noto Bengali family) and test conjuncts, vowel marks, wrapping, baseline and line height on Android and web. Do not force Latin serif styling onto Bangla text if it harms readability.
- Use restrained uppercase, letter-spaced eyebrow labels for short English section markers only. Do not apply wide letter spacing to Bangla.
- Use a coherent outline icon family (e.g. Lucide where compatible) and a simple custom shield/book brand mark. No emoji as primary icons.
- Bundle or load fonts/assets only after licence, platform compatibility and runtime behavior are checked. The app is online-only, but core UI must not become unusable if a decorative image/font fails to load; use local licensed fallbacks.

## 4. Student Workspace — reference-based layout

### Desktop / wide PC PWA

1. **Top navigation:** left brand mark + `Viva Examiner` wordmark with small `AI EXAMINATION AGENT` descriptor; centered/right links for `Workspace` (active burgundy underline), `Session History`, and `Library`; right-side Help and profile/avatar. Keep a clean white/ivory header, fine bottom divider and generous horizontal alignment. Every item must navigate to a real screen.
2. **Hero workspace:** broad two-column editorial hero. Left: small eyebrow such as `THE SCHOLAR'S WORKSPACE`, large serif heading such as `Your viva workspace.` with a burgundy punctuation/accent, two-line supportive description and a prominent burgundy `Start a new viva` CTA with microphone/arrow icon. Right: original monochrome engraved academic/campus illustration with a soft blend into the ivory canvas. Do not use a false university identity or unlicensed campus image.
3. **Practice Studio section:** numbered eyebrow and thin horizontal rule (e.g. `01 / PRACTICE STUDIO`), heading `Choose your practice mode`, one concise description, then three equally important but visually distinct cards:
   - `GUIDED — Topic Practice` (parchment tone): choose course/topic and practice with course-grounded guidance.
   - `IMMERSIVE — Mock Viva` (sage tone): a structured simulated viva using the existing Individual Viva engine, configured question count/time/modality.
   - `QUICK DRILL — Rapid Fire` (soft rose tone): a short timed practice set using the same question/evaluation engine.
   Each card needs a small label, elegant title, short useful description, original restrained line illustration (book / quill / hourglass motif), clear CTA and real navigation/action. These are three entry presets on the same existing practice engine, not three duplicate AI engines or three new question-source types.
4. **Campaign access:** below or adjacent to Practice Studio, show a clearly visible `Join a campaign` area with code/link/QR entry and upcoming/active campaign status. Do not hide Teacher-controlled exam participation behind the three practice cards.
5. **Workspace data:** optionally show recent sessions, assigned campaigns and learning progress using real database data. Avoid invented scores, fake streaks or placeholder analytics.

### Tablet and mobile

- Preserve the same visual identity, but reflow rather than shrink the desktop page.
- Header becomes compact with a real accessible menu or bottom navigation; no horizontal overflow.
- Hero stacks: text and primary CTA first, illustration below or as a cropped decorative panel. Ensure CTA remains above the fold where practical.
- Practice cards become a readable vertical stack or controlled two-column layout on larger phones/tablets; tap targets remain comfortable.
- Campaign join remains easy to find. Test 360 px, 390 px, tablet and desktop widths.

## 5. Teacher workspace — same brand, distinct work

Do not copy the Student dashboard content into Teacher Portal. Use the same ivory/burgundy/serif/editorial component system and top-navigation language, but the teacher hero should have a teacher-oriented message (e.g. `Your teaching workspace`) and real actions such as `Create a viva campaign` and `Upload course materials`.

Prioritize real workspace sections/cards for: My Courses, Course Materials / Knowledge Vault (PDF/image upload and processing state), Question Bank (manual create, AI draft review/approval, source filters), Campaigns, Live Monitoring, Student Results / Appeals and Reports. Show real counts/statuses from Supabase only. Use clear tables/lists for dense data; do not turn all teacher data into decorative oversized cards. Make create/upload/approve/publish actions easy to find.

## 6. Platform Admin workspace

Use the same brand and visual language, but a distinct platform-level dashboard: user/role approvals, institution/course oversight, security/audit events, service/quota health and platform settings. Admin-only routes and actions must be server-authorized. Do not mix platform Admin controls into a Teacher dashboard.

## 7. Viva interaction screen

The actual Viva screen should be focused and distraction-free, not a marketing hero. Use a clear top row for course/session/status and server-authoritative timer; a prominent readable question panel; progress/question number; source label (Course Material, Online Resource, Teacher Selected) when policy allows; and a large answer composer with Text/Voice controls permitted by the session. Teacher-pinned wording must appear exactly as saved. Keep hidden rubric/reference answer inaccessible to Student. Include repeat/clarification controls, recording/mic state, transcript review, submit/next state and reconnect/blocking overlays. Do not use the hero illustration on the live exam screen.

## 8. Shared components and interaction states

Build reusable components for: top header/nav, wordmark, primary/secondary buttons, eyebrow + divider section headers, practice cards, data cards, status chips, course/material rows, question cards, timer/progress, upload dropzone, tables, modal/dialog, form fields, notification item and empty/loading/error states. Every visible control must work.

Every data-driven screen must include appropriate loading/skeleton, empty, error, success, disabled, permission-denied, connection-required/reconnecting and retry states. Upload cards must show file name/type/size, progress, processing status (`uploaded`, `processing`, `ready`, `needs review`, `failed`), preview and retry/delete according to permissions.

## 9. Implementation rules

- Inspect current implementation first. Preserve good work and reuse current stack; do not rebuild screens or add dependencies without need.
- Android: native Jetpack Compose + Material 3, but customize theme/components to achieve this editorial identity. Do not leave default Material colors, shapes or typography unchanged.
- PC: actual responsive installable PWA with desktop-first information architecture, not a stretched phone design.
- Keep Android/PWA behavior and role permissions consistent; adapt layout to each platform.
- Make all assets original or licence-cleared. Avoid hotlink-only image dependencies for critical UI.
- Verify actual screenshots from Android emulator/device and PC browser at phone/tablet/desktop sizes. Compare with this reference for hierarchy, palette, typography, spacing, hero/card composition and responsiveness. Record screenshots and fixes as evidence.

## 10. DESIGN-01 definition of done

- Student Workspace visibly follows the reference's scholarly editorial visual language and contains the three functional Practice Studio entry cards plus a visible Campaign entry.
- Teacher and Platform Admin share the identity but have clearly distinct role-specific dashboards and complete functional actions.
- Bangla/English typography, responsive reflow, keyboard/touch/accessibility and contrast are tested.
- All links/buttons/cards work; no placeholder data or decorative-only actions.
- Actual Android and PWA screenshots at required sizes are recorded and reviewed; defects are fixed and the full ten-point feature gate passes.
