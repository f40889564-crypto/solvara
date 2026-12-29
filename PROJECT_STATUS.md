# solvara — PROJECT STATUS

_Last updated: 2026-11-04_

## What is verified (actually run and checked)
**Database (Supabase project `solvara`, ref `xjzpvenblocixkdrgmts`, ap-south-1)**
- Migrations `01_core_schema` and `02_rls_grants_storage` applied; 19 public tables, RLS enabled on all, 10 seed categories, private `evidence` bucket (5 MB; pdf/png/jpeg/webp).
- Policy behaviour tested with temporary users inside a transaction that was rolled back (no test data remains). Confirmed:
  - signup trigger creates a profile; auto username never contains the email
  - a user cannot promote themselves to admin; cannot write `votes_count`
  - votes counter, owner auto-membership and join-request approval work; a user cannot approve their own join request
  - non-members cannot submit evidence; evidence always starts as `pending`
  - submitter cannot verify own evidence; a non-staff project owner cannot verify (0 rows changed); an admin can verify others' evidence but not their own
  - verification creates a notification for the submitter; admin actions create `audit_logs`; non-admins see 0 audit rows
  - rate limit: the 11th problem within an hour is rejected
  - anonymous visitors can read problems but not `profiles.role`, `votes`, or unverified evidence
- Security advisor: 5 WARN items = the helper functions `is_admin`, `is_staff`, `is_active_user`, `is_project_member`, `is_project_manager` are SECURITY DEFINER and executable by signed-in users on purpose (needed by RLS; they only return a boolean about the caller).

**Frontend (React + TypeScript + Vite)**
- `npm install`, `tsc -b`, `eslint .`, `vite build` all pass (run in a sandbox).
- Opened in headless Chromium: landing, Radar, Connect, Projects, Launch, Login, Signup render with no JS errors; EN/UZ/RU switching changes headings and navigation; no horizontal overflow at 390 px; two CSS bugs found and fixed (hero overflow on phones, invisible header button on hover).
- Translation files: 535 keys each in en/uz/ru, every key used in code exists.
- New landing page (2026-11-05): animated network canvas, 3D hero scene (pointer-reactive cards + rotating cube), scroll-reveal sections, 3D tilt cards, code-drawn auto-playing demo reel (labelled as illustration, no real video, no fake numbers), "why solvara", "who it is for", FAQ. Checked in headless Chromium: no JS errors, 46/46 reveal blocks appear on scroll, no horizontal overflow at 390 px, `prefers-reduced-motion` respected. Not yet checked on real devices (animation smoothness/performance).

## NOT verified yet
- Real end-to-end flows in a browser connected to Supabase (signup with email confirmation, login, submitting a problem, voting, creating projects, uploading evidence). The sandbox has no internet access to Supabase, so only the database side was tested directly.
- AI Edge Function `ai-architect`: code written (`supabase/functions/ai-architect/index.ts`) but NOT deployed and no AI key configured. The UI shows a clear "not configured" state; no AI result is ever simulated.
- Netlify deployment: not done (needs user authorization).
- Mobile/desktop visual review of pages other than the landing page.

## Known notes
- Supabase email confirmation is on by default: new users must click the link in their email before logging in. For local testing it can be switched off in the Supabase dashboard (Authentication → Providers → Email).
- No admin exists yet. After the first signup the owner promotes that user to `admin` (one SQL statement, done by Claude on request).
- SQL migrations are applied to the live database but not yet exported to `supabase/migrations/`.
- Organizations have a table and owner membership only; no UI yet.

## Admin access code (added 2026-11-14)
- Migration `03_admin_access_code`: tables `admin_secrets` (bcrypt hash only), `admin_claim_attempts`, `admin_claim_global` (RLS on, no policies, no grants = unreachable from the browser); functions `claim_admin_role(code)`, `admin_code_status()`, `set_admin_code(code, uses)`.
- The code is NEVER in frontend code. It is verified on the server; wrong guesses: 5 per user -> 1 hour lock, 30 per hour globally -> 1 hour lock; lock events and successful claims are written to `audit_logs`; each code has a limited number of uses; admins can rotate/disable it in Admin -> Security.
- Tested in a rolled-back transaction (19 checks): anonymous blocked, lockout works, correct code works in any case/spacing, exhausted code refused, non-admin cannot read/change, weak codes refused, no plain text stored.
- UI: /login?admin=1 ("Sign in as administrator"), signup checkbox "Register as an administrator", /admin-access for signed-in users. Not yet tested end to end against the live database from a browser.
- Open warnings: Supabase Auth "leaked password protection" is off (dashboard setting, cannot be changed from here).

## How to run locally
Double-click `ISHGA-TUSHIR.bat` (installs packages the first time, then opens the site), or run `npm install` and `npm run dev`.
