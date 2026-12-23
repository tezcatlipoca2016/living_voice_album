# Living Voice Album architecture

## Existing application

React 19 and TypeScript with Vite, Wouter, Tailwind 4, shadcn components, React Query and tRPC 11. Express serves the API and frontend on port 3000; development starts with pnpm dev using server/_core/index.ts. Drizzle/MySQL stores users, projects, chapters and related book metadata. Existing server storage handles photo/audio assets; no media belongs in MySQL or localStorage.

Authentication remains the existing private email/password and Manus OAuth implementation, including the requested admin test access. Do not replace credentials or reset repositories. Managed runtime owns the development process. The managed database is shared: test writes only with isolation or mocked service boundaries.

## Photo-first addition

Reuse FamilyRecordingMode within Dashboard. Add a focused PhotoStoryFlow component for upload, per-photo optional question prompts, typed story editing, and reuse of RecordingPortal for voice capture. RecordingPortal continues owning MediaRecorder lifecycle, account/project-scoped IndexedDB recording journals, retry, transcription, QR generation and confirmed-save cleanup. A small photoStory domain module owns file validation, per-upload retry checkpointing and optional question defaults.

Persist images with chapters.updatePhoto; each new selection prepares its own chapter only after explicit upload. Preserve its chapter target across retries. Persist written photo stories in the existing printable photoCaption field so automatic audio transcription cannot overwrite a separately typed story. Maintain transient selected file/text in component state with unsaved-work navigation guards. No database migration is needed.

Homepage and login retain the existing brand and book slideshow while emphasizing the photo-first entry. Dashboard supports a stable photo-entry URL and chooses an existing book or explicitly creates a default family book during upload. Keep full tools and ordinary project management as secondary navigation.

## Existing visual design

Preserve the warm heritage book aesthetic: ivory paper backgrounds, existing primary accent, serif display typography, rounded cards, large readable type, generous spacing, and quiet transitions. Use the uploaded family photo itself as the focal visual, not decorative imagery. The main instruction is Upload a photo. Tell its story. Keep it together. Questions invite conversation rather than impose a form.

## Print and reader consistency

Typed photo stories use chapter.photoCaption separately from audio transcript. photoStoryPrint composes both without overwriting either and preserves every wrapped line in PDF continuation pages. The ordinary flipbook, selected-story private shares, Memory Lane aggregation, and print-readiness check all accept written photo text. Read Our Book in the fast lane opens the existing flipbook in a focused dialog. PDF decoding uses image-byte signatures and browser conversion for WebP/GIF, including legacy files whose extension does not match their bytes.

## Managed migration delivery

The previously absent root Dockerfile now pins Node 22 and pnpm 10.4.1, installs the existing frozen lockfile, builds through existing scripts, and runs dist/index.js on PORT (default 3000). Managed deploy uses healthPath /. Hosting remains on_demand and existing automatic publication settings are unchanged. app.config.ts references a repository copy of the site's existing album artwork for project branding. The route manifest reflects existing source routes only.

## Smooth sign-in follow-up

Keep the existing authentication backend and session contract. Improve Login form state, client-side validation, inline feedback, accessibility/autofill and requested-destination continuity. Verify the authenticated session before navigating and keep authenticated user caching consistent. Browser tests must use intercepted or isolated persistence; no tests may alter family accounts, credentials or stories. Any confirmed session/cookie defect should be repaired with focused backend tests rather than adding a new identity system.

Ordinary Sign In links now use /login, and pricing's free-entry actions use /login?mode=signup; the existing OAuth starter remains available without being invoked by these email-account actions. Login defaults to returning-user sign-in, cancels stale account queries before credential submission, and confirms a fresh auth.me result matches the returned user before a clean allowlisted navigation (which also drops previous-account query caches). A synchronous submit lock protects rapid repeat submissions. Cookie/session failures offer session-only retry and standalone-tab sign-in without repeating registration. Explicit credential operations disable obsolete Preview mirrored Authorization headers. useAuth persists only the runtime account reference in a guarded effect; browser storage denial cannot crash authentication. Existing HTTPS Preview None/Secure cookies remain, with valid Lax cookies for local plain HTTP. No schema, credential, billing, or identity-provider replacement.

## Family-supported subscription

`shared/familySupport.ts` owns the shared rules: three sponsors, the monthly subscription (597 cents) split into three equal 199-cent shares, the 50-entry activation allowance, and validation of first name, last name, optional second last name, age (0–120) and distinct emails. `users` gains nullable `firstName`, `lastName`, `secondLastName` and `age` columns, and `familySponsors` (migration 0014) stores each family member's details, share, status, a 40-character nanoid token, and timestamps for email delivery, confirmation and decline. Both changes are additive.

`server/familySupportService.ts` builds invite rows, sanitized views, and the confirmation outcome. A sponsor confirming is idempotent; the third confirmation calls `activateUserEntryPlan(userId, 50)`. The public invite view exposes only the invitee's first name, the account holder's first name and the share. Invite origins prefer `x-forwarded-proto`/`x-forwarded-host`; the browser builds links from its own origin. `server/familyInviteEmail.ts` builds the subject, text, HTML and mailto draft and sends through Resend only when configured; delivery is best effort and never blocks signup.

Client routes: `/family-support` (signed-in management, price hidden behind a tap), `/sponsor/:token` (public answer page), and `/upgrade` (redirect). The signup form uses `FamilyMemberFields` for the holder and the three family members; after signup it continues to `/family-support?start=photo` so the photo destination is preserved.
