# API and GraphQL Contracts

Base: `/api`. JSON in/out unless noted. Auth: `ielts_session` httpOnly cookie. Errors: `{ error: { code, message, details? } }`.

## 1. Auth

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/auth/register` | `{username, email, phone?, password, displayName}` | `201 {user}` + cookie |
| POST | `/auth/login` | `{identifier, password}` | `200 {user}` + cookie |
| POST | `/auth/logout` | — | `200 {ok:true}` |
| GET | `/auth/session` | — | `200 {user, exp, jti}` or `401` |
| POST | `/auth/verify/request` | `{channel:'email'\|'phone'}` | `{sent, destination, devCode?, previewUrl?}` |
| POST | `/auth/verify/confirm` | `{channel, code}` | `{user}` |

`devCode`/`previewUrl` are returned only when `NODE_ENV !== 'production'`. Codes expire in 10 minutes; 5 attempts max.

## 2. Users

| Method | Path | Notes |
|---|---|---|
| GET | `/users/username-available?username=` | Public. `{available, reason?, suggestions[]}`, 250ms debounce on the client |
| GET | `/users/me` | Auth. User + counts + verification state |
| PATCH | `/users/me` | Auth. `{displayName?, bio?, city?, targetBand?, examDate?, avatarUrl?}` |

## 3. Posts, comments, reactions, ratings

| Method | Path | Body / query | Notes |
|---|---|---|---|
| GET | `/posts?page=1&pageSize=6&category=&skill=&q=` | — | Paginated; includes counts and author |
| POST | `/posts` | `{title, body, category, skill, visibility, coverUrl?}` | Auth; broadcasts `post:created` |
| GET | `/posts/:id` | — | Post + counts + `myReaction` + `myRating` |
| DELETE | `/posts/:id` | — | Author only |
| GET | `/posts/:id/comments?page=1&pageSize=20` | — | Threaded, oldest first |
| POST | `/posts/:id/comments` | `{body, parentId?}` | Auth; broadcasts `comment:created` |
| POST | `/reactions` | `{targetType, targetId, type:'LIKE'\|'DISLIKE'}` | Toggle same type off; broadcasts `reaction:updated` |
| GET | `/ratings/:targetType/:targetId` | — | `{average, count, mine, reviews[]}` |
| POST | `/ratings` | `{targetType, targetId, stars, review?}` | Upsert; broadcasts `rating:updated` |

`targetType`: `post`, `lesson`, `comment` for reactions; `post`, `center`, `app` for ratings.

## 4. Uploads

| Method | Path | Notes |
|---|---|---|
| POST | `/uploads` | Auth, multipart `file`; 8 MB; images/PDF; returns `{id,url,provider}` |
| GET | `/uploads/me?page=` | Auth; gallery |
| GET | `/uploads/:file` | Static file (served by Express) |

## 5. Lessons and practice

| Method | Path | Notes |
|---|---|---|
| GET | `/lessons?page=&pageSize=&skill=` | Includes progress for the current user |
| GET | `/lessons/:id` | Lesson + progress + reaction counts |
| POST | `/lessons/:id/progress` | `{positionSeconds, completed}` |
| GET | `/practice?kind=&page=&pageSize=&difficulty=` | Paginated catalog |
| GET | `/practice/:id` | Full payload |
| POST | `/practice/:id/attempts` | `{answers, score, band, timeTakenSeconds}` |
| GET | `/practice/attempts/me` | History |

## 6. Centers and bookings

| Method | Path | Notes |
|---|---|---|
| GET | `/centers?page=&pageSize=&lat=&lng=` | Adds `distanceKm`, `ratingAverage`, `ratingCount` |
| GET | `/centers/:id` | Detail + reviews |
| POST | `/centers/:id/bookings` | `{date, timeSlot, testType, notes}`; transaction decrements seats; broadcasts |
| GET | `/bookings/me` | Current user's bookings |
| DELETE | `/bookings/:id` | Cancel; restores a seat |

## 7. Reports, AI, stats

| Method | Path | Notes |
|---|---|---|
| GET | `/reports/progress.pdf` | Auth; PDFKit stream |
| POST | `/ai/coach` | `{message, history?}` → `{reply, provider}`; rate-limited |
| GET | `/stats` | Public counts for Home |
| GET | `/health` | `{ok:true, version}` |

## 8. Socket.IO

Handshake uses the session cookie. On connect the server joins `user:<id>`.

Client → server: `post:join {postId}`, `post:leave {postId}`.

Server → client:

| Event | Payload |
|---|---|
| `post:created` | `{post}` |
| `comment:created` | `{postId, comment}` |
| `reaction:updated` | `{targetType, targetId, likes, dislikes}` |
| `rating:updated` | `{targetType, targetId, average, count}` |
| `booking:created` | `{centerId, seats}` |
| `verification:updated` | `{channel, verified}` |

## 9. GraphQL

Endpoint `/graphql` (GraphiQL enabled in development).

```graphql
type User { id: ID!, username: String!, displayName: String!, avatarUrl: String, targetBand: Float!, emailVerified: Boolean!, phoneVerified: Boolean! }
type Post { id: ID!, title: String!, body: String!, category: String!, skill: String!, coverUrl: String, createdAt: String!, author: User!, likeCount: Int!, dislikeCount: Int!, commentCount: Int!, ratingAverage: Float, ratingCount: Int! }
type Lesson { id: ID!, title: String!, skill: String!, topic: String!, youtubeId: String!, durationSeconds: Int! }
type Center { id: ID!, name: String!, city: String!, address: String!, lat: Float!, lng: Float!, seats: Int!, ratingAverage: Float, ratingCount: Int! }
type Stats { users: Int!, posts: Int!, comments: Int!, lessons: Int!, centers: Int! }
type PostPage { items: [Post!]!, total: Int!, page: Int!, pageSize: Int!, totalPages: Int! }
type Query {
  me: User
  posts(page: Int, pageSize: Int, skill: String): PostPage!
  post(id: ID!): Post
  lessons(skill: String): [Lesson!]!
  centers: [Center!]!
  stats: Stats!
}
type Mutation {
  createComment(postId: ID!, body: String!): Post
  react(targetType: String!, targetId: ID!, type: String!): Post
}
```

## 10. Limits

Login 10/min/IP · register 5/hour/IP · verification request 3/10min/user · comments 20/min/user · AI 10/min/user · uploads 20/hour/user. Responses include `Retry-After` on 429.
