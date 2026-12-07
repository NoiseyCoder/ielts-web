# 06 — Uploads, PDF Report, Band Predictor, AI Coach

**Rubric rows:** 13 (uploads), 20 (report), 12 (on-device ML), 23 (generative AI). **Tokens:** `02-design-system.md` only. **Contract:** paths and fields exactly as `05-api-graphql.md`. **Tables touched:** `uploads` only — no new endpoint, no new table.

## 1. Rubric map

| Row | Requirement | Surface | Proof in demo |
|---|---|---|---|
| 13 | Upload, display, cloud | `/community` composer, `/profile` vault | Photo appears in the post and in the vault |
| 20 | Crystal Report equivalent | `/progress` report card | PDF opens outside the browser |
| 12 | On-device ML | `/progress` predictor | Sliders move, band updates, zero network calls |
| 23 | Generative AI | `/coach` | 7-day plan returns with a provider label |

## 2. Files

| Path | Responsibility |
|---|---|
| `server/storage.ts` | `put(file)` → `{url, provider}`; local / Cloudinary / S3 |
| `server/routes/uploads.ts` | `POST /api/uploads`, `GET /api/uploads/me` |
| `server/routes/reports.ts` | `GET /api/reports/progress.pdf` (PDFKit stream) |
| `server/ai.ts` | Provider chain, prompt bound, deterministic fallback |
| `server/index.ts` | Mounts `/api/ai/coach`, serves `/uploads`; no separate AI route file |
| `scripts/train-band-model.mjs` | Trains and writes `public/ml/model.json` + weights (committed) |
| `src/components/app/UploadField.tsx` | Picker, preview, progress, error text |
| `src/features/profile/UploadVault.tsx` | Paginated gallery grid |
| `src/features/progress/BandPredictor.tsx` + `useBandPredictor.ts` | Sliders, needle, model load, normalise, predict |
| `src/features/coach/CoachChat.tsx` + `offlineCoach.ts` | Thread, composer, provider chip, local fallback |

## 3. Uploads

`POST /api/uploads` — auth, multipart field `file`, 8 MB, images or PDF, returns `{id, url, provider}`.
`GET /api/uploads/me?page=` — auth gallery. `GET /uploads/:file` — static, served by Express.
Allowlist: `png`, `jpg`, `webp`, `gif`, `pdf`. SVG is rejected (inline script risk) despite matching `image/*`.
Client flow: pick → validate type and size → local preview → upload with progress → use the returned `url`.

| State | UI |
|---|---|
| idle / preview | `Button` "Add photo" / "Add file", 44px, indigo; image 16:9 or 1:1 avatar; PDF as a paper card with name and size |
| uploading | Progress bar in `--indigo`, button disabled, "Uploading 62%" |
| done | Thumbnail + "Replace" / "Remove"; `aria-live="polite"` announces completion |
| error | Inline `--danger`: "That file is 11 MB. The limit is 8 MB." + Retry |
| offline | "You are offline. The file stays here until you reconnect." |

Rules: one file per call, UUID filename server-side, `nosniff` on `/uploads`, alt text required, revoke object URLs on unmount. Post cover → `coverUrl` in `POST /api/posts`; avatar → `avatarUrl` in `PATCH /api/users/me`; the vault appends on success.

## 4. Storage adapter

One interface, three providers, chosen at boot. An unknown value logs a warning and uses `local`.

| Provider | Behaviour |
|---|---|
| `local` (default) | Writes `data/uploads/<uuid>.<ext>`, returns `/uploads/<uuid>.<ext>` |
| `cloudinary` | Unsigned upload preset; returns the secure URL |
| `s3` | S3-compatible endpoint (MinIO); returns the object URL |

```bash
# server/.env — server-only; never prefix with VITE_
STORAGE_PROVIDER=local        # local | cloudinary | s3
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_UPLOAD_PRESET=
S3_ENDPOINT=http://localhost:9000
S3_BUCKET=ielts-uploads
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
```

A cloud provider never changes the UI or the response shape; only `provider` differs. Cloud failure returns `502 { error: { code: "UPLOAD_FAILED", message } }` and the client keeps the file for retry — no silent mid-request fallback to local.

## 5. PDF progress report

`GET /api/reports/progress.pdf` — auth, `application/pdf`, `Content-Disposition: attachment`. PDFKit, A4, one page, overflow above 12 attempt rows.

| Block | Content |
|---|---|
| Header | "IELTS Progress Report", display name, username, target band, exam date |
| Summary table | Skill, latest band, attempts, change since first attempt |
| Bar chart | Latest band per skill, 0–9 axis, target line |
| Attempts table | Date, kind, score, band, time taken (last 12) |

Print palette: ink text, rule hairlines, marigold bars, paper background. No dark fills behind body text. No attempts → still `200` with one "No attempts recorded yet" row.
Client: `ReportCard`, secondary button "Download report", states idle / preparing (disabled + label) / error toast with retry. The same card links the ERD from row 1 (`/docs/ERD.svg`, tab "ERD").

## 6. Band predictor (TensorFlow.js)

Artifact `public/ml/model.json` plus weights, produced by `npm run train:ml` (`scripts/train-band-model.mjs`).
Training: deterministic seeded synthetic set, 4,000 rows, 80/20 split, dense 16 → 8 → 1, relu/linear, 120 epochs, MSE, target MAE ≤ 0.35.
Runtime: `tf.loadLayersModel('/ml/model.json')` once on mount, warm with one dummy predict, infer locally. No server call; works offline after the first visit.

| Input | Range | Default | Normalise |
|---|---|---|---|
| Study hours per week | 0–40 | 10 | ÷ 40 |
| Mock tests taken | 0–20 | 4 | ÷ 20 |
| Accuracy | 40–100% | 65 | ÷ 100 |
| Vocabulary score | 0–100 | 60 | ÷ 100 |
| Confidence | 1–5 | 3 | ÷ 5 |

Output: clamp 0–9, round to the nearest 0.5 by the IELTS rule (`.25`/`.75` up), show one decimal. UI: five labelled sliders, band readout in tabular-nums, `BandScale` needle, "Estimated from your inputs. Not a test result."
States: loading (skeleton over the card), ready, model error → linear heuristic labelled "Estimated (model unavailable)". Nothing is persisted; mock count may prefill from `GET /api/practice/attempts/me` only.

## 7. AI coach

`POST /api/ai/coach` `{ message, history? }` → `{ reply, provider }`. Auth, message ≤ 800 chars, 10/min/user, `429` with `Retry-After`. History is client-side only (last 6 turns); there is no messages table.

| Order | Provider | Config | Chip label |
|---|---|---|---|
| 1 | Gemini | `GEMINI_API_KEY` | "Gemini" |
| 2 | OpenAI-compatible free endpoint | `AI_BASE_URL` (default Pollinations) | "Community model" |
| 3 | Deterministic study coach | none | "Study coach (built-in)" |

Client network failure → `offlineCoach.ts` reply labelled "Offline coach" plus a banner; the chat keeps working.
Prompt: IELTS study planning only; no score guarantees, no medical, legal or visa advice; ≤ 180 words with a day-by-day plan.
UI: empty state with three chips ("7-day reading plan", "Writing task 2 structure", "How to review a mock"), message list, sticky composer above the nav.
States: empty, sending (send disabled, three dots), `429` countdown from `Retry-After`, error retry that keeps the draft, offline.

## 8. Tokens and motion

Marigold for band and progress values only; indigo for actions and upload progress; danger for errors; forest for success; rule for hairlines. Motion: 12px rise, 600ms count-up, 600ms needle, 40ms stagger to max 8; reduced motion keeps opacity only.

## 9. Acceptance checklist

- [ ] A 6 MB JPEG uploads and renders in the composer preview and the post card.
- [ ] A 9 MB file and an SVG are rejected client-side with a specific message.
- [ ] The vault paginates and survives a reload.
- [ ] `provider` reads `local` by default; env `cloudinary` changes only that field.
- [ ] The report downloads on the phone, opens outside the browser, shows the bar chart.
- [ ] A user with no attempts still downloads a valid PDF.
- [ ] `npm run train:ml` regenerates `public/ml/model.json` deterministically.
- [ ] Prediction updates while dragging with the network tab idle.
- [ ] Coach answers and the provider chip matches the server response.
- [ ] With the server stopped the coach still replies "Offline coach".

## 10. Demo steps

1. `/community` → "Share an update" → add photo → preview → publish → photo in the feed.
2. `/profile` → vault → the same photo in the grid → page 2.
3. `/progress` → predictor → drag study hours 5 → 20 → band rises with the needle.
4. Airplane mode → drag again → band still updates.
5. `/progress` → "Download report" → open the PDF viewer.
6. `/coach` → "Make me a 7-day reading plan" → reply + provider chip.
7. Stop the API → send a message → "Offline coach", no crash; restore → server reply.
