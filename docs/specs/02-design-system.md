# Ink & Marigold — Web Design System

**Status:** v1.0
**Source of truth:** this document. Screens import tokens and primitives; they do not re-invent them.

## 1. Intent

A well-made exam workbook: calm, precise, warm, expensive enough to trust with a timed test. Not a game, not a generic dashboard, not a wall of cards.

**Principles**

1. One focal point per screen.
2. Paper for reading, ink for action.
3. One accent means one thing: marigold = progress/achievement only.
4. Show the band, not a generic percentage.
5. Native mobile behaviour first; desktop is an enhancement.
6. Restraint is the premium signal. Hairlines, warm neutrals, good type. No gradients, glass, or heavy shadows.

## 2. Palette (CSS variables in `src/index.css`)

| Token | Hex | Use |
|---|---|---|
| `--bone` | `#F6F1E7` | App canvas |
| `--paper` | `#FFFCF6` | Cards, sheets, reading surface |
| `--ink` | `#1C1B18` | Primary text, icons |
| `--indigo` | `#243044` | Primary action, selected, links |
| `--rule` | `#DED4C4` | Hairlines, dividers |
| `--muted` | `#6B6459` | Secondary text, metadata |
| `--marigold` | `#E3A008` | Progress, achievement, target marker (ink text only) |
| `--marigold-soft` | `#FFE7B3` | Highlight backgrounds, badges |
| `--forest` | `#2E6B4F` | Success, correct |
| `--danger` | `#B3261E` | Error, destructive |
| `--info` | `#2F5D8C` | Informational |
| `--night` | `#14130F` | Dark canvas (optional) |
| `--night-card` | `#221F18` | Dark cards |

**Forbidden:** white text on marigold (2.26:1). Use ink. No second saturated brand colour.

## 3. Type

| Role | Family | Size / line | Weight | Tracking |
|---|---|---|---|---|
| Display large | Newsreader | 40 / 46 | 600 | −0.8 |
| Display medium | Newsreader | 34 / 40 | 600 | −0.6 |
| Headline | Newsreader | 28 / 34 | 600 | −0.4 |
| Title | Manrope | 18 / 24 | 600 | 0 |
| Body large | Manrope | 16 / 24 | 400 | 0 |
| Body | Manrope | 14 / 21 | 400 | 0 |
| Label | Manrope | 13 / 18 | 600 | 0.1 |
| Overline | Manrope | 11 / 14 | 600 | 0.4, uppercase |
| Data | Manrope | tabular-nums | 600 | 0 |

- Reading passages: Newsreader 18/30, max ~68ch.
- Bands, scores, timers, prices use `font-variant-numeric: tabular-nums`.
- Minimum body 14px. No all-caps body or buttons.

## 4. Space, shape, elevation

- Space: 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48.
- Page padding: 20px mobile, 32px tablet, 48px desktop.
- Section gap 28px; card gap 12px; card padding 20px (16px dense).
- Radii: 8 · 12 · 16 · 20 · 28 · pill. Cards 20, hero 28, buttons 14, fields 14, chips 10, sheets 28.
- Elevation: 1px rule first, soft shadow second. No `shadow-xl` except sheets.
- Max content width: 1120px. Desktop rail 248px; right rail 300px on Home/Community.

## 5. Primitives (`src/components/design`)

`Button` (primary/secondary/ghost/destructive, loading keeps width), `IconButton`, `Field`, `Textarea`, `Select`, `DatePicker`, `Checkbox`, `Radio`, `Segmented`, `Tabs`, `Card`, `Paper`, `Badge`, `Pill`, `Avatar`, `Divider`, `Skeleton`, `EmptyState`, `ErrorState`, `Modal`, `Sheet`, `Pagination`, `StarRating`, `ReactionBar`, `CommentThread`, `BandScale`, `ScoreStamp`, `ProgressBar`, `Toast`, `AppShell`, `BottomNav`, `SideRail`, `PageHeader`.

**Rules**

- Screens import primitives; no raw hex, no ad-hoc radii, no inline font sizes.
- All icon-only buttons need `aria-label`.
- Touch targets ≥ 44×44px.
- Inputs have a visible label above (not floating), helper text below, error text in `--danger`.

## 6. Motion (GSAP)

- Standard duration 200–280ms, `power2.out`.
- Route enter: 12px rise + fade; route exit: 8px fall + fade.
- Stagger cards 40–60ms, max 8 items.
- Count-up 600ms for band numbers and live counts.
- Band needle 600ms; results stamp 400ms with slight overshoot.
- Press feedback: scale 0.98, 120ms.
- Respect `prefers-reduced-motion`: disable transforms, keep opacity.
- No infinite decorative animation, no confetti, no gradient animation.

## 7. Layout

**Mobile (<640px)**

- Sticky top bar: page title + context action.
- Bottom nav: Home, Community, Practice, Learn, Profile. 5 items, 64px + safe-area inset.
- Content scrolls under the top bar; bottom padding 96px.
- Sheets slide from bottom; full-height screens hide the bottom nav.

**Desktop (≥1024px)**

- Left rail with wordmark, nav, user card.
- Content max 1120px, 2-column on Home/Community.
- Right rail for live activity, next action, coach card.

## 8. Screen patterns

- **Home:** greeting + countdown → band card → today action → 2×2 skills → live community strip → center/map card.
- **Community:** composer → filter row → feed cards (image, title, excerpt, reactions, comments) → pagination.
- **Post detail:** post → reaction bar → rating → comment thread → composer.
- **Practice:** segmented skill tabs → filters → test cards → pagination.
- **Test player:** full-screen, timer in top bar, paper reading surface, sticky actions.
- **Centers:** map (iframe) → geolocation control → center list sorted by distance → detail + booking.
- **Progress:** stats → charts → predictor → report download → ERD.
- **Profile:** identity → verification → username → vault → session → app rating → logout.

## 9. States

Every data surface has default, loading (skeleton), empty (explanation + action), error (plain language + retry), offline. No spinner-only screens.

## 10. Accessibility

- Body contrast ≥ 4.5:1; large text ≥ 3:1; UI boundaries ≥ 3:1.
- Status never colour-only: icon + word.
- Focus ring 2px `--indigo` with 2px offset.
- Support 200% zoom and 360px width without horizontal scroll.
- Semantic landmarks: header, nav, main, footer; one `h1` per screen.
- Live regions for new comments and counts (`aria-live="polite"`).

## 11. Copy voice

Calm, direct, specific. "Your reading band is 6.0. Target: 7.0." Not "Great job, superstar!". Use IELTS vocabulary: band, test, attempt, target, passage, section. Errors say what happened and what to do. Empty states explain the next action.
