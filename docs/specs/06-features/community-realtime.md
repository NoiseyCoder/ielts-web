# Feature Spec — Community and Real-time

**Status:** draft · **Owner:** implementation · **Contract:** `05-api-graphql.md` §3, §4, §8 · **Design:** `02-design-system.md` §7–8

## 1. Goal

A calm, paginated community feed where users compose multi-field posts, react, rate and comment — with counts and comments updating live on a second device without refresh.

**Rubric mapping:** 2 (real-time comments), 3 (like/dislike live counts), 6 (composer: multiple textboxes/dropdowns), 7 (1–5 star rating), 8 (pagination), 13 (image attachment), 15 (GSAP animations).

## 2. Routes

| Route | Screen |
|---|---|
| `/community` | Composer → filter row → feed cards → pagination (URL keeps `page`, `category`, `skill`, `q`) |
| `/community/:id` | Post detail → reaction bar → star rating → comment thread → reply composer |

Desktop ≥1024px adds the right rail (live activity); mobile <640px uses the bottom nav and a sticky page header.

## 3. Components

- `Composer`: 5 controls — `Field` title, `Textarea` body, `Select` category, `Select` skill, `Segmented` visibility, plus optional cover upload (`POST /api/uploads`, images/PDF, 8 MB).
- `FeedCard`, `ReactionBar`, `StarRating`, `CommentThread` (one level: replies indented under parent, `parentId` only), `Pagination`, `Skeleton`, `EmptyState`, `ErrorState`.
- Filter row reuses `Segmented`/`Select`; each change resets to page 1.

## 4. API calls (exact endpoints)

| Call | When |
|---|---|
| `GET /api/posts?page=1&pageSize=6&category=&skill=&q=` | Feed load, page/filter change |
| `POST /api/posts` `{title,body,category,skill,visibility,coverUrl?}` | Composer submit → broadcasts `post:created` |
| `GET /api/posts/:id` | Detail: counts + `myReaction` + `myRating` |
| `DELETE /api/posts/:id` | Author-only menu action |
| `GET /api/posts/:id/comments?page=1&pageSize=20` | Thread load, older comments |
| `POST /api/posts/:id/comments` `{body,parentId?}` | Comment/reply submit → `comment:created` |
| `POST /api/reactions` `{targetType,targetId,type:'LIKE'\|'DISLIKE'}` | Toggle; same type off; → `reaction:updated` |
| `GET /api/ratings/:targetType/:targetId` | `{average,count,mine,reviews[]}` |
| `POST /api/ratings` `{targetType,targetId,stars,review?}` | Upsert; → `rating:updated` |
| `POST /api/uploads` (multipart `file`) | Cover image attach → `{id,url,provider}` |

`targetType`: reactions on `post`/`comment`; ratings on `post` (this spec), `center`, `app` elsewhere.

## 5. Socket events (exact names)

Handshake authenticates from the `ielts_session` cookie; client joins `user:<id>` automatically.

- Client → server: `post:join {postId}` on detail mount, `post:leave {postId}` on unmount.
- Server → client: `post:created {post}` (prepend on page 1 only), `comment:created {postId,comment}`, `reaction:updated {targetType,targetId,likes,dislikes}`, `rating:updated {targetType,targetId,average,count}`.

Mutations write to SQLite first, then broadcast; the optimistic UI reconciles on the event.

## 6. Data and state

- Tables: `posts` (`title,body,category,skill,visibility,cover_url`), `comments` (`post_id`,`parent_id` one level), `reactions` unique `(target_type,target_id,user_id)`, `ratings` upsert per user/target, `uploads`.
- Derived (never stored stale): `likeCount`, `dislikeCount`, `commentCount`, `ratingAverage`, `ratingCount`.
- Feed state lives in the URL (`page`, `pageSize`, `category`, `skill`, `q`).
- Optimistic rules: like/dislike toggles locally, then applies the server event; new comment appends with pending flag, reconciled by `comment:created`; star tap animates count-up on `rating:updated`. Roll back on 4xx/5xx with a `Toast`.

## 7. States and motion

- Loading: card skeletons (stagger 40–60 ms, max 8). Empty: "No posts yet" + composer action. Error: plain language + retry. Offline: cached page + banner. No spinner-only screens.
- GSAP (rubric 15): route enter 12px rise + fade, feed count-up 600 ms, press scale 0.98/120 ms; `prefers-reduced-motion` disables transforms. Live counts and new comments use `aria-live="polite"`.

## 8. Edge cases

- Two rapid reaction taps: only the server event's counts win; never double-count.
- Reply to a reply: clamp to the parent comment (`parentId` of the top-level comment).
- Page 2 `post:created` arrives: show a "new posts" notice instead of shuffling the list.
- Comment rate limit 20/min/user → 429 with `Retry-After` message.
- Empty page beyond `totalPages` → redirect back to last valid page.
- 360px: composer and thread never scroll horizontally; touch targets ≥44px.

## 9. Acceptance checklist

- [ ] Comment from phone appears on desktop without refresh; reply nests one level (rubric 2).
- [ ] Like on phone updates both counters on desktop instantly; toggle-off works (rubric 3).
- [ ] Composer has 4+ inputs and 2+ selects; post creates and appears (rubric 6).
- [ ] 1–5 star rating on a post updates average and count live on both clients (rubric 7).
- [ ] Feed paginates server-side `page`/`pageSize`/`total`; URL keeps state (rubric 8).
- [ ] Cover image uploads via `/api/uploads` and renders in the card (rubric 13).
- [ ] Route transition, stagger and count-up visible; reduced-motion respected (rubric 15).
- [ ] Empty/loading/error/offline states all demonstrable.

## 10. Two-client demo step

Open `/community` on phone and desktop. Post from the phone → it appears on desktop (`post:created`). Comment from the desktop → it appears on the phone (`comment:created`); like from the phone → both counters move (`reaction:updated`); give 4 stars from the desktop → the phone's average updates (`rating:updated`). Finish by paging to page 2 and back, URL intact.
