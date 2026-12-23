# Living Voice Album requirements

Living Voice Album preserves family photos, recordings, written stories, printable text, and QR-linked book pages. Existing free email access, admin testing access, family books, recording recovery, Memory Lane, AI prompts, book editing, sharing, exports, and print tools must remain available.

## Main family experience

The primary journey is photo-first: arrive at the site, choose Upload a Photo, upload one image, then speak about it or type its story. Do not require choosing an interview question, preparing a chapter, or naming a book before selecting a photo. Private saving still requires the existing sign-in. For a signed-in account without a book, create a default family book only after the user explicitly chooses to save/upload, not during rendering or browsing.

Keep the photo visible while telling its story. Offer short friendly questions about who, where, when, what happened, and why it matters, plus a way to ask a custom question. Questions should be optional conversation starters, not a required questionnaire. Large readable controls and a calm, encouraging tone should make documenting each image enjoyable. Retain the exact voice start label Press to Start Talking.

Each newly uploaded image gets its own story entry. An upload retry must keep the same chapter ID, must not overwrite another photo, and must not duplicate entries. Show clear uploading, saved, and failed/retry states. Validate supported file types and size before creating anything. Preserve failed-upload files in the current tab and warn before leaving unsaved work. Keep written text on failed saves and protect existing text from unconfirmed replacement. Save typed stories to the existing printable chapter text fields and recordings through the existing durable recorder and server upload path. A saved image can be reopened to continue writing or recording.

## Navigation and compatibility

Make Upload a Photo prominent on the public homepage and signed-in dashboard. Preserve the photo-first destination through sign-in. Keep Tell a Story without a photo, Read Our Book, and advanced tools as secondary options. Do not change billing, authentication credentials, database schema, framework, or existing family data for this change.

## Validation

Add persistent regression tests for photo validation, stable retry identity, write retention/confirmation, and photo-first rendering. Verify interactions with browser tests using isolated or mocked external persistence, never real family data. Run TypeScript and production build checks before saving the checkpoint.

## Smooth sign-in

Sign-in and new-account creation must be easy to distinguish. A returning family member should see a normal email/password sign-in form with correct labels, autofill, readable validation/errors, a show-password control, and clear progress. Users can deliberately switch to free account creation without losing their email or photo-first destination. Avoid duplicate submissions or switching forms during an in-flight login. Already-signed-in visitors should continue straight to the requested photo experience. Confirm that a session is usable before claiming successful login; failures must leave helpful retry guidance instead of a redirect loop. Preserve existing account credentials, admin testing access, privacy, and the safe photo-entry allowlist. Do not claim password-recovery emails, magic links, or social sign-in that have not been configured.
