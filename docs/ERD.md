# Entity Relationship Diagram (ERD)

**Source of truth:** [`server/schema.sql`](../server/schema.sql) — **14 tables, 117 columns**.
`scripts/build-erd.mjs` validates its entity map against that DDL on every build and fails if a table, column, order, or type drifts.

## Generated artifacts

| File | Use |
|---|---|
| [`docs/ERD.svg`](./ERD.svg) | Vector ERD embedded by the Progress screen |
| [`docs/ERD.pdf`](./ERD.pdf) | Vector A3 landscape submission artifact |
| [`public/ERD.svg`](../public/ERD.svg) | Copy served by the app |
| [`public/ERD.pdf`](../public/ERD.pdf) | Copy served by the app |

Regenerate all four with:

```bash
npm run build:erd
```

The build prints the schema check and entity count, e.g. `Schema check: 14 tables, 117 columns match server/schema.sql.`

## Relationship diagram

```mermaid
erDiagram
    users ||--o{ sessions : has
    users ||--o{ verification_codes : requests
    users ||--o{ posts : authors
    users ||--o{ comments : writes
    users ||--o{ reactions : casts
    users ||--o{ ratings : gives
    users ||--o{ uploads : owns
    users ||--o{ lesson_progress : tracks
    users ||--o{ attempts : sits
    users ||--o{ bookings : makes

    posts ||--o{ comments : contains
    comments ||--o{ comments : replies
    posts ||--o{ reactions : "polymorphic target"
    posts ||--o{ ratings : "polymorphic target"

    lessons ||--o{ lesson_progress : tracked_by
    practice_tests ||--o{ attempts : attempted_in

    centers ||--o{ bookings : reserved_at
    centers ||--o{ ratings : "polymorphic target"
```

`reactions` and `ratings` use polymorphic `(target_type, target_id)` pairs, so their target tables are logical relationships rather than declared foreign keys. `comments.parent_id` is a self-referencing foreign key to `comments.id`.

## Entity dictionary

Legend: **PK** primary key, **FK** foreign key, **UQ** single-column unique. Composite unique constraints are listed under each table.

### `users` (14 columns)

| Column | Type | Key |
|---|---|---|
| `id` | TEXT | PK |
| `username` | TEXT | UQ (case-insensitive) |
| `email` | TEXT | UQ (case-insensitive) |
| `phone` | TEXT | UQ |
| `password_hash` | TEXT | |
| `display_name` | TEXT | |
| `avatar_url` | TEXT | |
| `target_band` | REAL | |
| `exam_date` | TEXT | |
| `city` | TEXT | |
| `bio` | TEXT | |
| `email_verified` | INTEGER | |
| `phone_verified` | INTEGER | |
| `created_at` | TEXT | |

### `sessions` (5 columns)

| Column | Type | Key |
|---|---|---|
| `id` | TEXT | PK |
| `user_id` | TEXT | FK → `users.id` |
| `user_agent` | TEXT | |
| `expires_at` | INTEGER | |
| `created_at` | TEXT | |

### `verification_codes` (9 columns)

| Column | Type | Key |
|---|---|---|
| `id` | TEXT | PK |
| `user_id` | TEXT | FK → `users.id` |
| `channel` | TEXT | CHECK (`email`, `phone`) |
| `destination` | TEXT | |
| `code_hash` | TEXT | |
| `expires_at` | INTEGER | |
| `consumed_at` | INTEGER | |
| `attempts` | INTEGER | |
| `created_at` | TEXT | |

### `posts` (10 columns)

| Column | Type | Key |
|---|---|---|
| `id` | TEXT | PK |
| `user_id` | TEXT | FK → `users.id` |
| `title` | TEXT | |
| `body` | TEXT | |
| `category` | TEXT | |
| `skill` | TEXT | |
| `visibility` | TEXT | CHECK (`public`, `followers`) |
| `cover_url` | TEXT | |
| `created_at` | TEXT | |
| `updated_at` | TEXT | |

### `comments` (6 columns)

| Column | Type | Key |
|---|---|---|
| `id` | TEXT | PK |
| `post_id` | TEXT | FK → `posts.id` |
| `user_id` | TEXT | FK → `users.id` |
| `parent_id` | TEXT | FK → `comments.id` (self) |
| `body` | TEXT | |
| `created_at` | TEXT | |

### `reactions` (6 columns)

| Column | Type | Key |
|---|---|---|
| `id` | TEXT | PK |
| `target_type` | TEXT | CHECK (`post`, `lesson`, `comment`) |
| `target_id` | TEXT | |
| `user_id` | TEXT | FK → `users.id` |
| `type` | TEXT | CHECK (`LIKE`, `DISLIKE`) |
| `created_at` | TEXT | |

Composite unique: `UNIQUE (target_type, target_id, user_id)`.

### `ratings` (7 columns)

| Column | Type | Key |
|---|---|---|
| `id` | TEXT | PK |
| `target_type` | TEXT | CHECK (`post`, `center`, `app`) |
| `target_id` | TEXT | |
| `user_id` | TEXT | FK → `users.id` |
| `stars` | INTEGER | CHECK (1–5) |
| `review` | TEXT | |
| `created_at` | TEXT | |

Composite unique: `UNIQUE (target_type, target_id, user_id)`.

### `uploads` (8 columns)

| Column | Type | Key |
|---|---|---|
| `id` | TEXT | PK |
| `user_id` | TEXT | FK → `users.id` |
| `file_name` | TEXT | |
| `mime_type` | TEXT | |
| `size_bytes` | INTEGER | |
| `url` | TEXT | |
| `provider` | TEXT | |
| `created_at` | TEXT | |

### `lessons` (9 columns)

| Column | Type | Key |
|---|---|---|
| `id` | TEXT | PK |
| `title` | TEXT | |
| `skill` | TEXT | |
| `topic` | TEXT | |
| `description` | TEXT | |
| `youtube_id` | TEXT | |
| `duration_seconds` | INTEGER | |
| `thumbnail_url` | TEXT | |
| `created_at` | TEXT | |

### `lesson_progress` (5 columns)

| Column | Type | Key |
|---|---|---|
| `user_id` | TEXT | PK, FK → `users.id` |
| `lesson_id` | TEXT | PK, FK → `lessons.id` |
| `position_seconds` | INTEGER | |
| `completed` | INTEGER | |
| `updated_at` | TEXT | |

Composite primary key: `(user_id, lesson_id)`.

### `practice_tests` (10 columns)

| Column | Type | Key |
|---|---|---|
| `id` | TEXT | PK |
| `kind` | TEXT | CHECK (`READING`, `LISTENING`, `WRITING`, `SPEAKING`) |
| `title` | TEXT | |
| `subtitle` | TEXT | |
| `difficulty` | TEXT | |
| `time_limit_minutes` | INTEGER | |
| `payload` | TEXT | JSON |
| `audio_url` | TEXT | |
| `youtube_id` | TEXT | |
| `created_at` | TEXT | |

### `attempts` (8 columns)

| Column | Type | Key |
|---|---|---|
| `id` | TEXT | PK |
| `user_id` | TEXT | FK → `users.id` |
| `test_id` | TEXT | FK → `practice_tests.id` |
| `score` | REAL | |
| `band` | REAL | |
| `answers` | TEXT | JSON |
| `time_taken_seconds` | INTEGER | |
| `created_at` | TEXT | |

### `centers` (11 columns)

| Column | Type | Key |
|---|---|---|
| `id` | TEXT | PK |
| `name` | TEXT | |
| `address` | TEXT | |
| `city` | TEXT | |
| `lat` | REAL | |
| `lng` | REAL | |
| `description` | TEXT | |
| `price_bdt` | INTEGER | |
| `seats` | INTEGER | |
| `image_url` | TEXT | |
| `created_at` | TEXT | |

### `bookings` (9 columns)

| Column | Type | Key |
|---|---|---|
| `id` | TEXT | PK |
| `user_id` | TEXT | FK → `users.id` |
| `center_id` | TEXT | FK → `centers.id` |
| `date` | TEXT | |
| `time_slot` | TEXT | |
| `test_type` | TEXT | |
| `notes` | TEXT | |
| `status` | TEXT | |
| `created_at` | TEXT | |

## Invariants

1. `users.username`, `users.email` and `users.phone` are unique; username and email are compared case-insensitively.
2. A user has at most one reaction per `(target_type, target_id)`; changing like ↔ dislike updates the row.
3. A user has at most one rating per `(target_type, target_id)`; submitting again updates the row.
4. A comment's `parent_id` must belong to the same post.
5. `centers.seats` never goes below zero; booking decrements it inside a transaction.
6. Verification codes are stored as hashes, never plaintext.
7. `attempts.band` is between 0 and 9.
8. Uploads are capped at 8 MB and restricted to `image/*` and `application/pdf`.
