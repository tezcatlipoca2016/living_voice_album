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
