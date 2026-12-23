# Project TODO — Living Voice Album Platform

## Phase 1: Foundation (Schema, Backend, Design System)

- [x] Database schema: `projects`, `chapters`, `prompts` tables in drizzle/schema.ts
- [x] Database migration generated and applied
- [x] Backend tRPC procedures: projects CRUD, chapters CRUD, media upload, QR generation
- [x] Design system: elegant theme (colors, fonts, spacing) in index.css and index.html
- [x] App routing structure in App.tsx (Home, HowItWorks, Pricing, Dashboard)

## Phase 2: Public Pages (Landing, How It Works, Pricing)

- [x] Home page: hero with exact headline "Keep Their Voice Alive in the Pages of Time."
- [x] Home page: problem & solution section
- [x] Home page: 3-step how-it-works summary (Record, Upload, Print & Ship)
- [x] Home page: "Start Your Family Legacy" CTA button
- [x] How It Works page: detailed step-by-step breakdown
- [x] Pricing page: Heritage Bundle at $299 with full package details
- [x] Pricing page: $1.99/month post-year-1 hosting note
- [x] Pricing page: checkout CTA "Select This Package & Start Recording"
- [x] Shared navigation header and footer for public pages (PublicLayout)

## Phase 3: Recording Dashboard (Senior-Friendly)

- [x] Dashboard layout with high-contrast, large-text, single-action focus
- [x] Interview prompt carousel (e.g., "What is your earliest childhood memory?")
- [x] Large "Press to Start Talking" button for recording
- [x] In-browser audio/video recording via MediaRecorder API
- [x] Recording upload to cloud storage (S3)
- [x] Media status tracker grid (photo uploaded, audio recorded, missing indicators)
- [x] "Record Now" prompt for incomplete chapters
- [x] Photo upload feature per chapter/slot
- [x] Dynamic QR code generation per chapter mapping to media URL

## Phase 4: Auth & Integration

- [x] User authentication (Manus OAuth) for private family access
- [x] Protected routes for dashboard
- [x] Login/logout flow wired to landing page CTAs

## Phase 5: Testing & Delivery

- [x] Vitest tests for backend procedures (projects, chapters, prompts)
- [x] Vitest tests for auth flow (existing logout test)
- [x] All 6 tests passing
- [x] Full project verification and checkpoint
- [x] Deliver to user

## Phase 6: Custom Interview Prompts

- [x] Database: `customPrompts` table (userId, text, category, sortOrder)
- [x] Backend: CRUD procedures for custom prompts (create, list, update, delete)
- [x] Frontend: Custom prompt management UI in dashboard (add, edit, delete prompts)
- [x] Recording carousel shows both default and custom prompts

## Phase 7: AI Transcription

- [x] Database: `transcript` column on chapters table
- [x] Backend: transcribe procedure using Whisper API after recording upload
- [x] Frontend: Transcript display in recording portal after recording
- [x] Frontend: Transcript shown in media status tracker for completed chapters

## Phase 8: Landing Page Visual Hero

- [x] Generate 3 hero images (book open, QR scan, book stack)
- [x] Add auto-rotating slideshow to hero section
- [x] Slideshow captions describing each visual
- [x] Navigation dots and smooth transitions

## Phase 9: AI Prompt Generator

- [x] Backend: customPrompts.generate procedure using invokeLLM with structured JSON output
- [x] Frontend: AIPromptGenerator component with life description input and example chips
- [x] Generated questions display with individual save and "Save All" functionality
- [x] AI Generator view added to dashboard navigation
- [x] Vitest test for customPrompts.generate procedure (14 tests total, all passing)

## Phase 10: Admin Login, Live Speech-to-Text, Book Layout Editor

- [x] Admin username/password login (admin/admin) backend procedure
- [x] Login page with username/password form
- [x] Real-time speech-to-text using Web Speech API in recording portal
- [x] Live transcript display during recording with auto-save
- [x] saveTranscript backend procedure for persisting live transcripts
- [x] Database: bookPages and pageElements tables for layout editor
- [x] Backend: CRUD procedures for book pages and page elements
- [x] Book layout editor with drag-and-drop image placement
- [x] Click-to-select and drag-to-resize image elements
- [x] Add image, text, and QR code elements to book pages
- [x] Page navigation (previous/next) in layout editor
- [x] 21 vitest tests passing (7 new tests for saveTranscript, bookPages, pageElements)

## Phase 11: Export, Private Sharing, and Person Tags

- [x] Database: person tags and secure share-link records with expiration and revocation support
- [x] Backend: person tag CRUD and tag assignment to chapter photos and recordings
- [x] Backend: secure public share-link creation, validation, revocation, and scoped story access
- [x] Frontend: high-quality legacy book PDF export and offline audio backup manifest
- [x] Frontend: export center for PDF legacy book and all-audio MP3 backup downloads
- [x] Frontend: private sharing controls and read-only family story viewer
- [x] Frontend: person tag picker and dashboard filters for related photos and audio stories
- [x] Tests: sharing authorization and person tag procedures
- [x] Tests: client export eligibility and safe backup file naming helpers

## Phase 12: Experience, Storytelling, Production, Collaboration, and Reliability

- [x] Audit the existing dashboard, schema, and services to define the integrated scope for all five improvements
- [x] Add guided first-time onboarding, accessibility preferences, and responsive dashboard refinements
- [x] Add AI story follow-ups, personal timeline entries, and richer photo/story metadata
- [x] Add book cover themes, chapter ordering, dedication content, page templates, and a final print review
- [x] Add family contributor roles, contribution requests, and private story reactions
- [x] Add project activity history, backup reminders, and configurable project privacy settings
- [x] Expand automated tests for the new procedures and complete a final verification pass

## Phase 13: Timeline Export, AI Invite Suggestions, and Flipbook Preview

- [x] Review export, collaboration, production, and AI integration points for the new experience
- [x] Add a chronological Family Timeline spread to the high-quality PDF legacy book export
- [x] Add AI invite suggestions that identify family members mentioned in transcript content
- [x] Build an interactive flipbook preview in the final print review workflow
- [x] Add automated tests and complete a final verification pass for all three features

## Phase 14: Seven-Day Email and Password Trial Accounts

- [x] Review existing authentication, session issuance, and login routing before extending access
- [x] Add password hash, trial start, trial end, and account-status fields safely to the user model
- [x] Add secure email/password registration and login with a seven-day trial access policy
- [x] Add signup and sign-in UI plus a clear trial-time-remaining notice in the dashboard
- [x] Add tests for password authentication, expired trials, and access control; verify the flow end-to-end

## Phase 15: Entry-Based Trial, Account Administration, and Upgrade Framework

- [x] Audit the existing account, project, chapter, admin, and pricing flows for entry-based conversion
- [x] Replace the seven-day trial with a ten-entry free allowance and persist usage limits/status
- [x] Enforce the ten-entry allowance when users create new recording chapters or memory entries
- [x] Add an admin account dashboard with account status, entry usage, allowance remaining, and activation controls
- [x] Add an upgrade screen for exhausted allowances, including a $50 50-entry legacy-book activation option
- [x] Reframe public pricing around entry allowances and upgrade paths
- [x] Add tests for entry limits, account activation, administrative account listing, and upgrade access

## Phase 16: Recording, posting, and new-entry repair

- [x] Recover the newer remote release without overwriting its features (117a804)
- [x] Persist Memory Lane quick recordings instead of only showing a success toast
- [x] Repair recorder lifecycle, MIME handling, saving/retry feedback, and transcript targeting
- [x] Remove repeated automatic chapter creation and add an explicit new-entry action
- [x] Ensure written memories save even when optional AI keyword generation fails
- [x] Verify ownership and allowance checks for affected mutations
- [x] Add regression tests, run full tests/type/build checks, and verify browser flows
- [x] Align missing preview database fields/tables with the recovered schema, preserving records
- [x] Reconcile the verified migration ledger and confirm normal migration commands run
- [x] Document verified behavior and remaining microphone/publishing limits

### Repair validation — December 5, 2026

- Full suite: 170 passing tests across 11 files; TypeScript, production build, and diff whitespace checks pass. Build retains the existing large-bundle warning.
- Browser-tested in an isolated synthetic account/book: email signup, new-book creation, explicit first and additional entries, selected chapter 3 after creation, written-memory persistence and word-cloud updates, and main-portal synthetic audio upload with saved playback, QR, and transcription.
- Memory Lane synthetic capture: forced one upload failure, confirmed truthful unsaved state with local playback/retry/download, retried into the same chapter, and verified two total recorded chapters (no retry duplicate), persisted media/QR/transcripts, and correct 3-of-10 usage including the written memory. Empty draft creation does not increase usage.
- The preview server initially served an older router and the database lacked newer release fields. Restarted the managed server, applied only missing additive schema changes, verified all 19 application tables/columns, and recorded reviewed existing migrations. No family records were deleted or truncated.
- Physical microphone, camera, Safari hardware, and browser speech-recognition permission behavior require real-device testing. Synthetic browser audio was used for upload tests; live browser speech recognition reported a permission denial independently of successful synthetic capture.
- Unsaved recordings are retained in the current tab, not durable across forced close/crash; a downloadable backup is offered. The public domains have not been republished with this repair by preview/checkpoint creation alone.

## Phase 17: Recoverable drafts and Family Recording Mode

- [x] Journal recording chunks to account-scoped IndexedDB with explicit local-storage failure warnings
- [x] Recover interrupted/stopped recordings after reload, with preview/download/save/discard controls
- [x] Keep backups until confirmed server save; retain a stable chapter target through recovery/retry
- [x] Protect main portal and Memory Lane recordings without changing existing free email access
- [x] Add Family Recording Mode with Tell a Story, Add a Photo, and Read Our Book
- [x] Keep advanced tools available while making the family flow large, focused, and mobile-friendly
- [x] Add persistence, ownership, lifecycle, recovery, and family-flow regression tests
- [x] Browser-test reload recovery, upload retry, family-mode actions, and clear saved states
- [x] Run tests, TypeScript/build checks, and save the verified checkpoint

### Upgrade validation — December 5, 2026

The combined release passes **240 tests across 17 files**, TypeScript, production build, and whitespace checks. New tests include actual IndexedDB transactions, chunk reconstruction, account/project isolation, real hook lifecycle behavior, cancellation/unmount and late-event races, stable chapter targeting, explicit replacement consent, saved-only cleanup, storage failure handling, family question preparation, and server-rendered simplified/full UI states. The existing large-bundle warning remains; no database migration, new billing, or authentication changes were introduced.

Browser testing used only the isolated synthetic QA account and project 180001. A Family Mode recording was interrupted without stopping, then recovered from IndexedDB on dashboard reload with 21 seconds available. Recovered audio played successfully. One forced recovery-upload outage retained preview/download/save controls; the second attempt saved to original chapter **360004**, without another chapter or allowance charge. Both requests had the same chapter ID, and local chunks were removed only after confirmed server save.

Memory Lane was independently tested with an 11-second synthetic recording. Its forced upload failure retained playable audio and a ready local draft; inspection verified the newly created chapter **360005** was checkpointed into local metadata before the first upload. Retry reused that chapter, showed Saved to your book, removed the backup bytes, and raised usage once to 5 of 10 (four recordings plus the original written memory). All microphone/network test overrides were restored and no active capture was left running.

Family Mode's Add a Photo uploaded a clearly marked synthetic PNG to existing chapter 360001, without creating a new entry. Read Our Book opened the real flipbook and turned from the cover to a saved story containing that photo, transcript, and QR. Full dashboard access and existing editing tools remain available. The mode preference is account-scoped; only preference metadata, never recording media, uses localStorage.

This phase supersedes Phase 16's tab-only recovery limitation. Local recovery is still best-effort: cleared/evicted browser storage, shared-device access, device loss, the last browser-unemitted chunk, and unfinished media containers can prevent complete playback/recovery. Active-journal coordination is same-page, not a cross-tab recording lease. Physical microphone/camera, Safari hardware, and real speech-recognition permission behavior still need device testing. The verified checkpoint is distinct from publishing the public domains.

## Phase 18: Photo-first family storytelling — December 23, 2026

- [x] Make Upload a Photo the public primary action and preserve that destination through existing sign-in.
- [x] Open the family photo flow first; no interview question or book-title setup before selecting a photo.
- [x] Create a default family book only on explicit upload when the signed-in account has no books; preserve confirmed project identity and reject query-failure-based creation.
- [x] Give every selected image its own stable chapter, with supported-format/size validation, local preview, failed-upload retention, same-chapter retry, and saved-only success messages.
- [x] Keep the photo visible beside Speak about it and Type its story, with friendly optional questions and custom questions.
- [x] Reuse the protected recorder and exact Press to Start Talking button; separately typed stories survive recording/transcription and failed text saves.
- [x] Block ordinary navigation while photo upload, recording, or unsaved writing needs attention; offer explicit retry/discard controls.
- [x] Reopen saved photo memories; show a simple book-reader dialog without advanced production settings.
- [x] Include written photo text in flipbook, PDF (including continuation pages), scoped family shares, Memory Lane, and print readiness without requiring voice capture.
- [x] Restore managed runtime and route manifest under the new management system; provide the missing existing-stack Docker deployment definition and project branding from existing album artwork.
- [x] Preserve existing private access, admin testing, allowance semantics, recording recovery, book tools, and advanced features; no database migration or billing change.

### Validation

291 Vitest tests across 20 files pass, including photo validation and per-image retry identity, default-book explicit-creation/concurrency guards, allowlisted login destinations, text-save confirmation, ownership, storage extensions, written-story Memory Lane inclusion, and complete print-text pagination. TypeScript, production build, and diff whitespace checks pass. Existing large JavaScript bundle and package-manager configuration warnings remain.

Browser interaction tests used a fail-closed in-page tRPC stand-in: no real family database or object-storage writes were made. Verified first photo-upload failure followed by successful retry to the same synthetic chapter 990001; image and both story choices visible; text-save failure retains words and blocks navigation, then retry confirms save; custom question and answer-in-writing retain the same image; real MediaRecorder synthetic audio capture while the photo stays visible, with mode switching blocked, records/saves to that same chapter while preserving typed photo text. All synthetic audio tracks were stopped, AudioContexts closed, fetch/getUserMedia overrides removed, and the page reloaded afterward. These browser checks validate interaction and transport coordination, not live storage-service or transcription-service availability. Existing/new router tests exercise real procedures with mocked external persistence.

Physical microphone/camera and Safari/private-storage behavior remain real-device checks. Photo-upload failures and unsaved typed edits are retained in the current tab with leave warnings, not durable cross-reload photo/text journals. Existing IndexedDB recovery remains specific to recordings. A saved checkpoint is distinct from confirmed deployment; automatic publication is controlled by the existing project setting.

## Phase 19: Smooth family sign-in — December 23, 2026

- [x] Default returning visitors to clear email/password Sign in; offer deliberate Create free account without losing the email or photo-entry intent.
- [x] Keep public desktop/mobile Sign In and pricing free-account entry within the same email-account journey; preserve existing OAuth code separately.
- [x] Correct password labels, required fields, mobile keyboard/autofill attributes, signup-only minimum length, Show/Hide password, readable inline errors and focus, and existing-email sign-in recovery.
- [x] Lock duplicate submits synchronously and lock form/mode changes while submitting; show accurate submitting/session-checking progress.
- [x] Bypass login for existing sessions; confirm newly issued session matches the returned account before navigating. Session-only retry must not repeat account creation. Keep an allowlisted photo destination and offer standalone-tab sign-in for cookie restrictions.
- [x] Prevent obsolete Preview header sessions from masking explicit account login; preserve cookie-first server resolution, existing email credentials, free allowance, and admin/admin testing access.
- [x] Move runtime user metadata out of render, store only account reference, and tolerate blocked browser storage. Keep valid None/Secure HTTPS Preview cookies and Lax local-HTTP cookies.
- [x] Add isolated real-router/session, transport, auth-hook and rendered-form/navigation regressions with no family-account writes.

### Validation

356 tests across 27 files pass; TypeScript, production build, and diff whitespace checks pass. The existing package-manager configuration and large-bundle notices remain. No schema, credential, data or billing changes.

Browser checks used fail-closed tab-only tRPC response interception, not real account/database writes. Verified correct default sign-in label/autofill; Show password; short existing-password submission; one request for immediate double submit; read-only inputs and locked tabs during pending request; wrong-password inline/focused feedback with retained fields; signup password rules; duplicate-signup recovery into sign-in with the same email; successful credential response with missing session stays on login and provides retry/new-tab guidance; retry performs only session lookup; signup is not repeated by session retry. Denying localStorage access did not crash the actual login page. Existing signed-in access bypasses the form. Matching-session continuation returns to the photo-upload route. Test overrides and synthetic cache state are removed by clean navigation; temporary QA markers are explicitly removed.

Server regressions exercise actual registration/password/admin procedures with mocked database boundaries and actual session creation/resolution/cookie settings. Browser tests validate UI/session coordination rather than proving new live-family signup, mail delivery or every browser's cookie policies. Physical Safari/mobile/private-cookie testing remains. Password reset/magic-link delivery is not configured and is not advertised. Existing admin/admin is retained for the user-requested testing phase, not recommended as a public-launch credential. Checkpoint submission and verified public deployment are separate outcomes.

## Phase 20: Family-supported subscription — December 23, 2026

- [x] Remove charged packages ($50 activation request, $299 Heritage price, $1.99 hosting fee); prices hidden until tapped.
- [x] Signup captures account holder first name, last name, second last name, age and email.
- [x] Signup requires three family members with first name, last name, second last name, age and unique email.
- [x] Private sponsor links to confirm or decline an equal share; activation at three confirmations.
- [x] /family-support management page, /sponsor/:token public page, dashboard progress banner, admin sponsor view.
- [x] Additive migration 0014 (familySponsors, users name/age columns).

### Validation

370 Vitest tests across 28 files pass, plus TypeScript and production build. A temporary QA account exercised the real API and database end to end (validation rejection, signup with names/age, three invited sponsors, confirmations 1/3 → 2/3 → 3/3 activating the account to active/50) and all QA rows were deleted afterwards.
