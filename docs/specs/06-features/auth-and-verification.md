# Feature Spec — Auth and Verification

**Status:** draft · **Owner:** implementation · **Contract:** `05-api-graphql.md` §1–2, §8 · **Design:** `02-design-system.md`

## 1. Goal

A new user registers, claims a unique username, verifies email and phone with 6-digit codes, completes onboarding, and lands on Home in under three minutes — then can inspect their session and log out from any device.

**Rubric mapping:** 4 (unique username live check), 5 (email + phone verification), 11 (session/JWT), parts of 6 (registration and profile forms: 4+ inputs and 2+ selects).

## 2. Routes

| Route | Screen | Access |
|---|---|---|
| `/auth/register` | Registration form | guest |
| `/auth/login` | Login form | guest |
| `/auth/verify` | Email/phone step flow (Gmail-style) | authenticated, unverified |
| `/profile` | Identity → verification → username → session → logout | authenticated |
| `/` | Redirect target after successful register/login | authenticated |

Protected routes call `requireAuth`; on 401 redirect to `/auth/login?next=<path>` and return after login.

## 3. Components

- Screens: `RegisterScreen`, `LoginScreen`, `VerifyScreen`, `ProfileScreen` (session panel lives here).
- Feature pieces: `UsernameField` (debounced availability), `OtpInput` (6 digits, paste-friendly), `SessionPanel` (claims table: `exp`, `jti`, cookie name), `VerificationRow` (status icon + word, never colour-only).
- Primitives only: `Button`, `Field`, `Select`, `Badge`, `Toast`, `ErrorState`, `Skeleton`. No raw hex, no ad-hoc radii.

## 4. API calls (exact endpoints)

| Call | When |
|---|---|
| `POST /api/auth/register` `{username,email,phone?,password,displayName}` | Register submit → 201 + `ielts_session` cookie |
| `POST /api/auth/login` `{identifier,password}` | Login submit → 200 + cookie |
| `GET /api/users/username-available?username=` | 250 ms debounce while typing username |
| `POST /api/auth/verify/request` `{channel:'email'\|'phone'}` | "Send code" → `{sent,destination,devCode?,previewUrl?}` |
| `POST /api/auth/verify/confirm` `{channel,code}` | Code submit → `{user}` |
| `GET /api/auth/session` | App bootstrap: `{user,exp,jti}` or 401 |
| `GET /api/users/me` | Profile header + counts + verification state |
| `PATCH /api/users/me` `{displayName?,bio?,city?,targetBand?,examDate?,avatarUrl?}` | Onboarding save |
| `POST /api/auth/logout` | Logout → clears cookie, deletes session row |

`devCode` and `previewUrl` appear only when `NODE_ENV !== 'production'`: show the code in a demo panel and `previewUrl` as a link to the Ethereal inbox.

## 5. Data

- Tables: `users` (unique case-insensitive `username`/`email`/`phone`, `password_hash` scrypt, `target_band`, `exam_date`), `sessions` (`id` = JWT `jti`, `expires_at`), `verification_codes` (`channel`, `destination`, `code_hash` SHA-256, `expires_at`, `attempts`).
- Codes expire in 10 minutes, max 5 attempts. Cookie: `ielts_session`, httpOnly, sameSite=lax, 7 days.
- Onboarding fields: displayName, bio, city, targetBand (Select), examDate (DatePicker), avatarUrl (optional upload).

## 6. State machine

```
guest → submitting → authenticated(unverified) → verify:email → verify:phone → active
active → expired(401) → guest
any submit → error(inline) → submitting (retry)
```

- Username field: `idle → checking → available | taken(reason, suggestions)`.
- Login/register errors show `error.message` inline; 401 for wrong credentials, 409 for taken username/email/phone, 429 shows `Retry-After`.
- On any `verification:updated` socket event, refresh `GET /api/users/me` and update the row.

## 7. Edge cases

- Typing a username that matches a seed account (`nadia`, `demo`) shows "taken" plus suggestions.
- Code resend within 3/10min limit → 429 message, countdown disables the button.
- Expired or wrong code → plain-language error; attempts counter decrements visibly.
- Back-navigation during verify keeps the session; refresh re-bootstraps from `GET /api/auth/session`.
- Two tabs logging out: second tab's next request 401s → redirect, no crash.
- 360px width: no horizontal scroll at 200% zoom; OTP boxes fit 6 digits with gaps.

## 8. Acceptance checklist

- [ ] Username `nadia` shows "taken" after debounce; a fresh name shows "available" (rubric 4).
- [ ] Register → verify email via `previewUrl` inbox → verify phone with `devCode` → profile shows both verified (rubric 5).
- [ ] `/profile` shows JWT `exp` and `jti`; logout clears cookie; protected route redirects (rubric 11).
- [ ] Registration form has 4+ inputs and 2+ selects; onboarding saves via `PATCH /api/users/me` (rubric 6).
- [ ] Every state (loading skeleton, empty, error, offline) present; no spinner-only screen.
- [ ] Works at 360px with Ink & Marigold tokens only.

## 9. Demo step

Open `/auth/register` on the phone, type `nadia` (see "taken"), pick a new username, register, read the 6-digit code from the demo panel/Ethereal link, verify email then phone, land on Home — then open `/profile`, show the session expiry panel, and log out.
