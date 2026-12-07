# Feature Spec — Partner Centers, Maps, Booking

**Status:** ready to implement · **Contract:** `05-api-graphql.md` §6–8 · **Data:** `centers`, `bookings`, `ratings`
**Rubric:** 6 (inputs/selects), 7 (rating + live aggregate), 10 (keyless Maps, geolocation, distance), 14 (datepicker)

## 1. Intent

Find a partner center near you, see it on a map, read what other candidates said, and reserve a seat
without leaving the page. Seats are live: when someone else books, the number drops here too.

## 2. Rubric mapping

| Rubric | Requirement | Where it is satisfied |
|---|---|---|
| 6 | 4+ inputs, 2+ selects | Booking form: `DatePicker` + `testType` `Select` + `timeSlot` `Select` + `notes` `Textarea` |
| 7 | Rating system, live aggregate | `StarRating` on center detail; `POST /api/ratings`; `rating:updated` |
| 10 | Google Maps + live location | Keyless embed iframe with the center's `lat`/`lng`; `navigator.geolocation`; `distanceKm` sort |
| 14 | Datepicker | `react-day-picker` inside the booking form, min today, no past dates |

## 3. Routes

| Route | Screen | Purpose |
|---|---|---|
| `/centers` | `CenterListScreen` | Map, locate control, distance-sorted list, pagination |
| `/centers/:id` | `CenterDetailScreen` | Map, address, seats, rating + reviews, booking form |

Booking success and cancellation stay on `/centers/:id` as a `Card` state; `GET /api/bookings/me`
supplies the "Your booking" row used by the cancel action.

## 4. Component map

| File | Responsibility |
|---|---|
| `src/features/centers/CenterList.tsx` | List of `CenterCard`, `Pagination`, locate state machine |
| `src/features/centers/CenterCard.tsx` | Name, city, `distanceKm`, stars, seats `Pill` |
| `src/features/centers/MapEmbed.tsx` | Keyless Google Maps iframe + blocked fallback |
| `src/features/centers/LocateButton.tsx` | Geolocation request, retry, denied/timeout copy |
| `src/features/centers/CenterDetail.tsx` | Header, map, facts, rating block, booking form |
| `src/features/centers/RatingBlock.tsx` | `StarRating`, average count-up, review list, review composer |
| `src/features/centers/BookingForm.tsx` | `DatePicker`, two `Select`s, `Textarea`, seat guard, submit |
| `src/lib/geo.ts` | `getPosition()` promise wrapper, 8s timeout, haversine fallback for display only |

## 5. API and socket calls (exact)

| Call | When | Notes |
|---|---|---|
| `GET /api/centers?page=&pageSize=&lat=&lng=` | Initial load, page change, after locate | Response adds `distanceKm`, `ratingAverage`, `ratingCount`; paginated with `total` |
| `GET /api/centers/:id` | Detail mount | Detail plus reviews array |
| `GET /api/ratings/center/:id` | Detail mount, after `rating:updated` | `{average, count, mine, reviews[]}`; `mine` pre-fills stars and review |
| `POST /api/ratings` | Star tap (stars only), review submit | `{targetType:'center', targetId, stars, review?}`; upsert |
| `POST /api/centers/:id/bookings` | Form submit | `{date, timeSlot, testType, notes}`; transactional seat decrement |
| `GET /api/bookings/me` | Detail mount | Existing booking for this center → cancel affordance |
| `DELETE /api/bookings/:id` | Cancel | Restores one seat |

Socket room: join `centers` on `/centers` and `/centers/:id` mount, leave on unmount.

```json
{ "event": "booking:created", "payload": { "centerId": "c_2", "seats": 3 } }
{ "event": "rating:updated", "payload": { "targetType": "center", "targetId": "c_2", "average": 4.4, "count": 9 } }
```

Both events patch local state in place; no refetch needed. A socket disconnect keeps the page usable
and shows a quiet "Live updates paused" line with the last known seats.

## 6. Map and geolocation

Keyless embed, no API key, no JS SDK: `https://www.google.com/maps?q=<lat>,<lng>&z=15&output=embed`

`iframe` gets `loading="lazy"`, `referrerpolicy="no-referrer-when-downgrade"`, and a `title` naming the
center. Frame: 100% width, 220px tall on 360px, radius 20, 1px `--rule` border, no shadow. If the
frame is blocked (offline, third-party blocked), swap in a static card with the address and an
"Open in Maps" link — never an empty rectangle.

Locate flow: idle → requesting (button loading) → granted (re-request the list with `lat`/`lng`, render
`distanceKm` ascending) → denied or timed out (keep the unfiltered list, show one calm line and a
retry action). Geolocation needs a secure context: over plain `http://<LAN-IP>` the browser refuses,
so treat that as denied and use the city grouping below.

Distance sort: the server adds `distanceKm` and owns ordering when `lat`/`lng` are present. Do not
re-sort a page locally — that would contradict pagination. Without coordinates, group the loaded page
by `city` with chips labelled from `centers.city`; the chips filter only items already loaded, and the
UI says so.

## 7. Rating

`StarRating`, five 44px targets, live region announcing "4.4 out of 5, 9 ratings". Tap a star to save
immediately; adding a review re-posts with the same `stars`. The aggregate counts up 600ms on
`rating:updated`. Reviews newest first: avatar, name, stars, date, body. Empty: "No reviews yet. Be the
first to describe the mock test here." A failed save keeps the last aggregate and the draft review.

## 8. Booking form

Fields, all four from the contract body: `date` (`DatePicker`, min today, helper "Seats are held for
the chosen date only"), `timeSlot` (`Select`, morning/afternoon/evening), `testType` (`Select`,
academic/general), `notes` (`Textarea`, optional, 200 chars). Submit is disabled when `seats === 0`
with the reason in words, not only in colour. Success replaces the form with a confirmation `Card`
showing date, slot, test type, and a ghost "Cancel booking". `409` → "No seats left for that slot."
plus a refreshed seat count. `400` → `--danger` error text under the field. Never clear the date on
failure.

## 9. States and edge cases

- **Denied / unavailable geolocation** — no distance shown, list stays in seed order, retry offered.
- **Full seats** — booking blocked, `Pill` reads "Full" in ink on `--marigold-soft`; the socket event
  may reopen it, and the button must recover without a reload.
- **Race on the last seat** — the server's transaction is authoritative; on `409` show the message and
  decrement locally from `seats` in the error context if present, otherwise refetch the center.
- **Past or same-day-past slot** — refused client-side before submit; long names truncate to two lines.
- **Offline / empty / error** — cached list, map fallback card, booking disabled with "Booking needs a
  connection."; skeleton cards, `EmptyState` "Try another city.", `ErrorState` with retry; one `h1` per screen.

## 10. Design and motion

360px first: padding 20px, card gap 12px, cards radius 20 on `--paper`, map radius 28, buttons 14,
chips 10. Tokens only: `--bone` canvas, `--paper` surfaces, `--ink` text, `--indigo` primary action and
links, `--rule` hairlines, `--muted` metadata, `--marigold`/`--marigold-soft` for rating and the single
achievement marker (ink text only), `--danger` errors, `--forest` confirmed booking. Cards stagger
40–60ms capped at 8; seats count up 600ms; route enter 12px rise + fade at 240ms `power2.out`; press
scale 0.98 at 120ms; reduced motion drops transforms only.

## 11. Acceptance checklist

- [ ] `/centers` renders the keyless iframe for the first center, no API key in the bundle or `.env`.
- [ ] "Use my location" requests permission, then the nearest center appears first with `distanceKm`.
- [ ] Denying permission leaves a usable list, an explanation, and a retry action.
- [ ] `/centers/:id` shows address, seats, average, count, and reviews from `GET /api/centers/:id`.
- [ ] Rating a center updates the average on this page and on a second client without refresh.
- [ ] The booking form has one datepicker, two selects, one textarea, and a visible label on each.
- [ ] A past date is not selectable and submit is blocked when seats are zero.
- [ ] Booking returns a confirmation card and the seats number drops live on the other client.
- [ ] Cancelling restores the seat and the count updates on both clients.
- [ ] At 360px there is no horizontal scroll and every target is at least 44×44px.

## 12. Demo step

Phone: Centers → allow location → nearest center first → open it → rate 5 stars → type a short review
→ book tomorrow, afternoon, academic → confirmation card. On desktop, watch seats and the rating
average change without a refresh.
