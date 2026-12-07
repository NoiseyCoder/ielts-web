# IELTS Prep BD — Web Edition Product Brief

**Status:** approved 2026-12-07
**Owner:** product
**Source of truth:** this spec pack. When code and spec disagree, the spec wins until changed deliberately.

## 1. Intent

A serious IELTS preparation product for Bangladeshi candidates, delivered as an installable React PWA that runs on an Android phone and a desktop browser. It keeps the exam-workbook calm of the Android app while adding the community, verification, ratings and reporting surface required by the 23-item evaluation rubric.

**Audience:** 18–30-year-old university students and young professionals preparing for academic or general IELTS, usually on a mid-range Android phone in short evening sessions.

**Emotional promise:** "This app is organised, so I can be calm and focus on the test."

## 2. Success criteria

1. All 23 rubric items are demonstrable in one continuous session, on an Android phone, without developer tools.
2. A new user can register, verify email and phone, claim a username, and land on Home in under three minutes.
3. Two devices see a new comment, like count and rating update without a refresh.
4. The production build passes typecheck, tests, and Lighthouse mobile basics.
5. The ERD is a scalable PDF; the progress report is a downloadable PDF.

## 3. Scope

**In scope:** auth with email/phone verification, unique username, onboarding, home dashboard, community feed with real-time comments and reactions, per-post and overall ratings, paginated practice library, reading/listening/writing/speaking practice, YouTube and audio playback, partner centers with Google Maps, booking with a datepicker, uploads with gallery, TensorFlow.js band prediction, PDF report, GraphQL endpoint, AI study coach, PWA install, Docker/CI files.

**Out of scope:** real payments, real SMS delivery without Twilio credentials, native Android changes, iOS, live video calls, content moderation tooling, multi-language UI.

## 4. Constraints

- Runs on `node >= 24` (verified Node 26.7).
- Frontend: React 19, Vite 6, Tailwind CSS v4, TypeScript strict.
- Backend: Express 5, `node:sqlite`, Socket.IO, JWT in an httpOnly cookie.
- Mobile-first: 360px minimum viewport, bottom navigation under 640px.
- No external service is required for the core demo. Gemini, Cloudinary, S3, SMTP and Twilio are optional adapters; local fallbacks must work.
- Demo accounts: `demo@ielts.bd / demo1234` and `nadia@ielts.bd / nadia1234`.
- All copy is calm, direct, specific. No emoji in product UI, no exclamation marks except genuine success.

## 5. Approximations (documented, not hidden)

| Rubric asks | Delivered | Why |
|---|---|---|
| Crystal Report | Server-generated PDF progress report with tables and bar charts | Crystal Reports is Windows/.NET-only; the report structure and output match the intent |
| TensorFlow Lite | TensorFlow.js model running in the browser | Rubric explicitly allows an equivalent on-device solution |
| Cloud storage (S3/Cloudinary) | Storage adapter with local default + Cloudinary + S3/MinIO providers | Demo works offline; cloud is a config switch |
| Real SMS | 6-digit flow with a demo-code panel; Twilio adapter when keys exist | No paid SMS account available |
| Docker | Dockerfile + compose + GitHub Actions; local demo via npm | Docker is not installed on the demo machine |

## 6. Non-goals

- Do not rebuild the Android app.
- Do not use Firebase; the rubric requires "your own database".
- Do not add a UI framework or component library that erases the Ink & Marigold identity.
- Do not ship a feature that cannot be demonstrated in the demo script.

## 7. Demo environment

- Web: `http://<LAN-IP>:3000` on the phone, installable as a PWA.
- API: `http://<LAN-IP>:8787`, proxied by Vite in development and served by Express in production.
- Seed database: `npm run seed`.
- One command: `npm run dev`.
