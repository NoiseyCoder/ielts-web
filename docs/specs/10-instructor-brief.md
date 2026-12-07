# Instructor Brief — Deltas and Defense Notes

**Source:** `Mobile Apps.pdf`, supplied 2026-12-07. The brief lists 23 required features plus item 24, "TBD: additional task-specific features (to be announced)."

The implementation follows the brief literally where the platform allows it. This page records the three places where the wording and the chosen stack need an explicit defense.

## Covered literally

ERD as scalable PDF; real-time comments backed by our SQLite database; live like/dislike counts; live unique username checks; email and phone verification; multiple text boxes and dropdowns; real-time ratings; pagination; external YouTube/audio playback; Google Maps embed and geolocation; JWT sessions; on-device ML; uploads with display; datepicker; GSAP; Tailwind; Git + Vite; GraphQL; REST; modern React frontend; Docker/CI; generative AI chatbot.

## Deltas to state honestly

| Item | Brief wording | What we shipped | Defense |
|---|---|---|---|
| 13 | Upload + display + **cloud storage integration** | S3/MinIO adapter, Cloudinary adapter, local-disk fallback; provider stored in `uploads` and shown in the vault | The adapter is real and selected by `S3_*` or `CLOUDINARY_*`. It was exercised against an S3-compatible server: `provider: "s3"` and the returned object URL served HTTP 200. The demo runs on local disk because no cloud credentials are committed. Set the env vars to point at S3/R2/MinIO or Cloudinary. |
| 20 | **Crystal Report** | Crystal-style grouped PDF: header, candidate block, overall band, per-skill bars, attempts table, activity counts, footer; generated server-side with PDFKit | SAP Crystal Reports is Windows-only proprietary software and cannot run in this Linux/Node stack. The deliverable keeps the report's structure and purpose, and is generated from the live database. Say "Crystal-style report" rather than claiming an `.rpt` file. |
| 23 | Generative AI feature via an LLM API | Gemini (if `GEMINI_API_KEY`), then Pollinations' OpenAI-compatible endpoint, then a deterministic offline coach | A live free-LLM reply was observed with `provider: "free-llm"`. Pollinations' free tier permits roughly one reply per 45 seconds per IP; set `GEMINI_API_KEY` or `AI_API_KEY` for an unthrottled demo. The provider badge always tells the truth. |

## Item 24

No details have been announced. The architecture is ready for one more feature without a rewrite: a new Express router plus a new screen mounted in `src/App.tsx`. Revisit the brief before the defense.

## Recommended demo settings

```bash
# live LLM without the free-tier delay
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-2.0-flash

# real cloud uploads (example: S3-compatible MinIO)
S3_ENDPOINT=http://127.0.0.1:9000
S3_BUCKET=ielts-uploads
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_PUBLIC_URL=http://127.0.0.1:9000/ielts-uploads
```
