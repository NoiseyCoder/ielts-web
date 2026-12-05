# IELTS Prep BD — Ink & Marigold UI/UX Overhaul (Android)

> **For agentic workers:** REQUIRED SUB-SKILL: Use `subagent-driven-development` (recommended) or `executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current Emerald Focus UI with the Ink & Marigold identity, restructure navigation around a four-tab shell, and polish the core learning loop to a device-verified, premium standard on the connected Android phone.

**Architecture:** Jetpack Compose + Material 3. New token layer (`Color`, `Type`, `Dimens`, `Motion`) and a shared `ui/components` library. `AuthenticatedNavigationHost` gains a bottom-nav shell for top-level routes; detail/test flows stay full-screen. Screens are rebuilt across seven waves (W0–W6), each verified with `mobile-mcp` on device and scored against a fixed rubric.

**Tech Stack:** Kotlin 2.2.10, Jetpack Compose (BOM already in project), Material 3, Navigation Compose, Manrope + Newsreader (bundled fonts), Gradle 9.3.1, JDK 17, `mobile-mcp` (device `ZY323TBDZZ`).

**Spec:** `docs/design/DESIGN.md` (created in Wave 0; this plan defines its required contents).

---

## Global Constraints

- Do **not** change business logic, Firebase schema, auth contracts, scoring, or persisted data shapes. Visual/UX only unless a task explicitly says otherwise.
- Colors: only `MaterialTheme.colorScheme` or `MaterialTheme.semanticColors`. **Zero** `Color(0xFF...)` in `ui/` outside `theme/`.
- Radii: only `MaterialTheme.shapes` or `Dimens.Radius`. **Zero** raw `RoundedCornerShape(n.dp)` in screens.
- Spacing: `Dimens.Space.*`. **Zero** magic `.padding(17.dp)` style values in rebuilt screens.
- Type: M3 typography roles, `ReadingTextStyle`, or `DataTextStyle`. No raw `fontSize =` in rebuilt screens.
- Touch targets ≥ 48dp. Body contrast ≥ 4.5:1. Never use marigold with white text; marigold carries ink text.
- Test light mode, dark mode, font scale 1.0, 1.3 and 2.0 on the 720×1520 device.
- No new dependencies without Engineering Lead approval. Prefer native Compose.
- One writer per file. Shared files (`theme/`, `components/`, `navigation/`, `build.gradle.kts`, `res/font/`) are serialized.
- Build gate: `./gradlew :app:assembleDebug :app:testDebugUnitTest`.
- Do not touch the React app in `src/` during this plan.
- Do not rename or remove existing `testTag`s without updating tests.

**Build environment:**

```bash
export JAVA_HOME=/home/anax/tools/jdk-17.0.21.1+2
export PATH="$JAVA_HOME/bin:/home/anax/Android/Sdk/platform-tools:$PATH"
./gradlew :app:assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

---

## Review Focus

These are the failure modes most likely to make the result look amateur even when the code compiles. Each has a device-QA check in the wave that owns it.

1. **720p + long text** — Home, cards, onboarding titles clip or wrap badly at 360dp width. Test with the longest real strings, not placeholders.
2. **Font scale 2.0** — bottom nav labels, buttons, chips and test cards break. Every rebuilt screen must survive `adb shell settings put system font_scale 2.0`.
3. **Keyboard open** — auth, onboarding and writing screens hide the CTA or active field. Test with the IME visible, not just dismissed.
4. **Long content** — reading passages, long test titles and long user names overflow horizontally or truncate meaning.
5. **Dark mode contrast** — marigold, muted text and hairlines fail on warm-black surfaces. Check every semantic pair, not just body text.
6. **State coverage** — empty, loading, error/offline and permission-denied states are where prototypes look unfinished. Every data screen needs all four.
7. **Navigation semantics** — bottom nav appears on full-screen test flows, or back returns to the wrong tab. Verify route-by-route.
8. **Token drift** — a worker hardcodes a color/radius/spacing "just this once". The grep gates in Task 12 catch it.

---

## Current State (evidence)

- Shipping target is the Android Compose app (`app/`); React port in `src/` is parallel and out of scope.
- Debug APK built at 19:15; package `com.example` installed on `ZY323TBDZZ` (moto g7 power, Android 15, 720×1520).
- Theme is "Emerald Focus" (green/mint/amber); system Roboto; 57 hardcoded `Color(0xFF...)` values outside `theme/`; 9 corner radii in use (4, 6, 8, 10, 12, 14, 16, 18, 20, 26dp).
- Home repeats band data in four places; Practice Hub is one endless scroll; no bottom navigation; secondary features are Home tiles.
- Onboarding is 3 steps (identity, exam date, 4 skill sliders); auth is phone/OTP with email/Google/guest alternatives.
- Existing tests: 20 unit tests (audit baseline); no screenshot tests.

---

## Target Identity — Ink & Marigold

### Palette (light)

| Token | Hex | Role |
|---|---|---|
| `Ink` | `#1C1B18` | Primary text |
| `InkIndigo` | `#243044` | Primary action, focused states |
| `Bone` | `#F6F1E7` | App canvas |
| `Paper` | `#FFFCF6` | Cards, reading surface |
| `Rule` | `#DED4C4` | Hairlines, outlines |
| `Muted` | `#6B6459` | Secondary text |
| `Marigold` | `#E3A008` | Achievement/progress only (ink text on it) |
| `MarigoldContainer` | `#FFE7B3` | Highlight backgrounds |
| `Forest` | `#2E6B4F` | Success |
| `Danger` | `#B3261E` | Errors/destructive |
| `Info` | `#2F5D8C` | Informational |

Contrast (verified): Ink/Bone 15.3:1, Muted/Bone 5.2:1, white/InkIndigo 13.3:1, Ink/Marigold 7.6:1. **White on marigold is 2.26:1 — forbidden.**

### Palette (dark)

`Night #14130F` canvas, `NightSurface #1A1813`, `NightCard #221F18`, `NightVariant #2C2820`, `NightText #F4EDE0`, `NightMuted #B5A98F`, `NightRule #3B362B`, primary action `#B7C8E8` with `#1B2435` text, marigold `#F2B233` for achievement, success `#7BD3A8`, danger `#FFB4AB`, info `#A9C7FF`.

### Type

- **Newsreader** — display and reading passages. Gives the exam-paper/editorial feel.
- **Manrope** — UI, labels, buttons, data. Use tabular numerals (`tnum`) for bands and timers.
- Scale: display 40/46, headline 28/34, title 20/26, body 16/24, bodySmall 14/21, label 12/16, overline 11/14 (uppercase only here).
- `ReadingTextStyle`: Newsreader Regular, 18sp/30sp, 0.1sp tracking, max line length ~68 characters.
- `DataTextStyle`: Manrope SemiBold, tabular figures, used by `ExamTimer` and band values.

### Space, shape, elevation, motion

- Space: 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48.
- Radii: 8 / 12 / 16 / 20 / 28 / pill. Cards 20, hero 28, buttons 14, fields 14, chips 10, sheets 28.
- Elevation: hairline first (1dp `Rule`), soft shadow second (1–2dp tinted). No heavy shadows.
- Motion: 180–280ms, `FastOutSlowInEasing`; press scale 0.98; progress/band scale 600ms; results stamp 400ms. No continuous decorative animation.

### Signature components

1. **BandScale** — horizontal 4.0→9.0 scale with 0.5 ticks, current ink dot, marigold target flag. Replaces the generic progress ring.
2. **ScoreStamp** — rotated −5° double-ring "BAND 7.0" stamp for results.
3. **AnnotationSwash** — marigold highlighter stroke behind hero numbers (Canvas path, no image).
4. **PaperSurface** — warm paper surface with a thin left margin rule for reading passages.
5. **ExamTimer** — sticky tabular timer; ink → marigold under 5 min → danger under 1 min.
6. **QuestionNavigator** — numbered grid bottom sheet: answered / unanswered / flagged / current.
7. **BottomNav** — 4 tabs, icon + label, small marigold active dot (not a full pill).

### Information architecture

- Bottom nav: **Home · Practice · Learn · Profile**.
- **Home:** greeting + exam countdown, BandScale hero, one "Today" next action, 4 skill cards, mock-exam CTA.
- **Practice:** segmented skill tabs (Reading/Listening/Writing/Speaking), recommended test, test list, recent attempts.
- **Learn:** video lessons, resource library, study destinations.
- **Profile:** identity card, target/exam date, study vault, center bookings, settings, sign out, About (ERD viewer hidden here behind a debug tap).
- Full-screen (no bottom nav): auth, OTP, onboarding, all practice sessions, mock-exam flow, video player, payment sheet.

---

## Agent Organization & Loop Protocol

### Standing roles

| Role | Model | Mandate |
|---|---|---|
| **Orchestrator** (parent session) | current model (fast) | Plan, file locks, sequencing, build/install, final acceptance, docs. Does not overrule the Design Director on taste. |
| **H1 Design Director** | `numes/anthropic/claude-opus-5.5#high` | Identity, tokens, component specs, screen critique, final taste arbitration. |
| **H2 Engineering Lead** | `numes/anthropic/claude-sonnet-5.5#high` | Compose architecture, shared components, code review, build health, work-order decomposition. |
| **H3 UX & Content Lead** | `numes/google/gemini-3.8-flash` | IA, flows, microcopy, accessibility, state design, research synthesis. |
| **H4 Device QA Lead** | `numes/google/gemini-3.8-flash` | `mobile-mcp` navigation, screenshots, a11y/font-scale checks, scorecards. |

### Worker pods

| Pod | Model | Use |
|---|---|---|
| Screen pod | `numes/anthropic/claude-sonnet-5.5#high` | One screen file per work order. |
| Component pod | `numes/anthropic/claude-sonnet-5.5#high` or `numes/deepseek/deepseek-v4-pro-0813` | Shared composables, nav refactors. |
| Research pod | `numes/google/gemini-3.8-flash` | Web/reference research, 5–8 patterns with links. |
| Vision critique pod | `numes/anthropic/claude-opus-5.5#high` | Read screenshot sets, score against rubric, write fixes. |
| Mechanical pod | `numes/deepseek/deepseek-v4.1-flash` (free) or `numes/anthropic/claude-haiku-5.5` | Bulk token replacement, copy edits, screenshot filing. |

### Loop (repeats every wave)

1. **Research** — Research pod gathers 5–8 patterns for this wave's screen type; writes `docs/design/RESEARCH-W< n >.md` with links and adopt/avoid notes.
2. **Council** — H1 + H2 + H3 read the spec, last wave's QA, and research. Output: work orders with file ownership, acceptance criteria, states, and model assignment.
3. **Build sprint** — Screen/component pods work in parallel on disjoint files. Shared files only by H2. No worker runs Gradle.
4. **Integration** — H2 integrates, resolves imports/tags, runs the build gate, fixes compile errors.
5. **Device QA** — H4 installs, navigates every state, saves screenshots to `/tmp/opencode/ui-audit/W< n >/`, runs font-scale/dark checks, returns scorecard.
6. **Critique** — H1 (vision) scores each screen 1–5 on six axes, writes a prioritized fix list, accepts or rejects.
7. **Fix loop** — workers fix; H2 integrates; H4 re-shoots only changed screens. Max **2** iterations; if still failing, H1 or H2 implements the fix directly (**maker mode**).
8. **Freeze** — Orchestrator commits/tags, updates `docs/design/DECISIONS.md`, archives evidence, calls the next council.

**Heads as workers / workers as heads:** any head can claim a file in maker mode; any worker with the deepest context can chair the critique for that screen. Rotate the critic each wave so the implementer never grades their own work.

### Concurrency rules

- One writer per file. Work orders list `OWNER FILE` and `DO NOT TOUCH`.
- `theme/`, `components/`, `navigation/`, `build.gradle.kts`, `res/font/` are H2-owned; no parallel edits.
- One global build/install lock; only H2 or the Orchestrator builds.
- Workers must not run `./gradlew`, `adb install`, or `mobile-mcp`; they return code + a short self-check.
- If a child session lacks `mobile-mcp`, H4 runs device steps in the parent session.
- Maximum 2 fix iterations per screen per wave. Beyond that, escalate to H1/H2 or defer to the next wave.

### Work-order template (H2 writes this for every worker)

```text
ROLE: <screen|component|research|qa> pod
WAVE: W<n>
OWNER FILE(S): <exact paths>
READ FIRST: docs/design/DESIGN.md, docs/design/SCREENS/<screen>.md, <component files>
GOAL: <one sentence>
MUST:
- Use <exact components/tokens>.
- Preserve <callbacks/data/state/testTags>.
- Cover states: <default/loading/empty/error/long/keyboard/dark/font-scale>.
- No new deps, no hardcoded colors/radii/spacing, no business-logic changes.
DO NOT TOUCH: <files>
RETURN: summary of changes, components used, states covered, anything blocked.
VERIFY: static checks only (grep for hardcoded tokens, imports); H2 builds.
```

### QA scorecard (H4 + H1)

Score 1–5 on each axis, per screen:

| Axis | 5 means |
|---|---|
| Hierarchy | One obvious focal point; 5-second scan test passes. |
| Spacing/alignment | 4/8 grid; consistent screen padding; nothing orphaned. |
| Typography | Correct roles; comfortable line length; tabular data. |
| Color/contrast | WCAG AA; one accent = action; no token drift. |
| State coverage | Default, loading, empty, error, long content, keyboard, dark, 1.3/2.0 font. |
| Native feel/motion | Correct nav semantics, 48dp targets, press feedback, purposeful motion. |

**Accept:** average ≥ 4.0 **and** no axis ≤ 3. **Reject** if any axis ≤ 2 or a blocker (crash, clipped CTA, unreadable text).

---

## Wave Plan

### Task 0 — Baseline, snapshot, tooling smoke test

**Files:**
- Create: `backup/ui-v2-2026-12-05/` (copy of `app/src/main/java/com/example/ui/` and `app/src/main/res/`)
- Create: `docs/design/`, `docs/design/evidence/`, `docs/design/SCREENS/`
- Modify: initialize git if approved (`.git`), baseline commit
- Test: build + unit tests

- [ ] **Step 1: Verify baseline build**

Run: `export JAVA_HOME=/home/anax/tools/jdk-17.0.21.1+2 && ./gradlew :app:assembleDebug :app:testDebugUnitTest`
Expected: BUILD SUCCESSFUL; existing 20 tests pass/skip as documented in `docs/audit/STATE.md`.

- [ ] **Step 2: Snapshot the UI and resources**

Copy `app/src/main/java/com/example/ui` and `app/src/main/res` to `backup/ui-v2-2026-12-05/`. Do not edit the snapshot.

- [ ] **Step 3: Initialize git (if approved)**

`git init`, add a `.gitignore` entry for `app/build/`, `dist/`, `node_modules/`, `.gradle/`, `.kotlin/`, then `git add -A && git commit -m "chore: baseline before Ink & Marigold UI overhaul"`.
If the user declines git, keep the snapshot and use dated backup folders per wave.

- [ ] **Step 4: Model-routing smoke test**

Dispatch one `explore` subagent with model `numes/google/gemini-3.8-flash` asking it to list the files in `ui/theme/`. Confirm the child session starts. If model override fails, fall back to `numes/anthropic/claude-sonnet-5.5` and record it in `docs/design/DECISIONS.md`.

- [ ] **Step 5: Device baseline screenshots**

Launch `com.example`, clear data only if the user approves, and save these screens to `/tmp/opencode/ui-audit/baseline/`: auth, onboarding step 1, home, practice hub, reading test, reading results, profile/guest. Use `mobile-mcp` (`mobile_save_screenshot`).

- [ ] **Step 6: Commit checkpoint**

`git add -A && git commit -m "chore: baseline snapshot and design folders"` (skip if no git).

---

### Task 1 — Design spec v1

**Files:**
- Create: `docs/design/DESIGN.md`
- Create: `docs/design/SCREENS/_TEMPLATE.md`
- Create: `docs/design/DECISIONS.md`
- Create: `docs/design/TOOLING.md`

- [ ] **Step 1: Research pod**

Dispatch Research pod (Gemini 3.8 Flash) to gather 5–8 references each for: home dashboard, practice hub, test player, results, onboarding, profile. Sources: Mobbin, Page Flows, 60fps.design, Material 3 guidelines, Play Store screenshots. Output `docs/design/RESEARCH-W0.md` with links, what to adopt, what to avoid.

- [ ] **Step 2: Tooling scout**

Evaluate, without installing: Compose-native animation/visual libraries (Lottie, Haze, Reorderable, Zoomable), any Figma/Appllama MCP the user can connect, and `unslop-anything`/`impeccable`/`ui-ux-pro-max` skill guidance. Write `docs/design/TOOLING.md`: adopt / reject / needs-approval. Default: no new dependencies.

- [ ] **Step 3: Write `DESIGN.md`**

Must contain: intent and why; identity and palette tables with contrast; type roles and reading style; spacing/shape/elevation/motion tokens; component inventory with signatures; IA and route visibility rules; screen patterns; accessibility rules; do/don't examples; copy voice (calm, direct, no hype); dark-mode mapping.

- [ ] **Step 4: Write the screen-spec template**

`docs/design/SCREENS/_TEMPLATE.md`: purpose, primary action, states, layout sketch, components, data, test tags, QA checklist.

- [ ] **Step 5: Design Director review**

H1 reviews `DESIGN.md` against the chosen direction. Resolve conflicts; record decisions in `DECISIONS.md`.

- [ ] **Step 6: User checkpoint**

Show the palette/type/Home sketch. Get explicit approval before Task 2. This is the design gate.

---

### Task 2 — Fonts, tokens, theme wiring

**Files:**
- Create: `app/src/main/res/font/manrope_variable.ttf`, `newsreader_variable.ttf`, `newsreader_italic.ttf`
- Create: `app/src/main/java/com/example/ui/theme/Dimens.kt`
- Create: `app/src/main/java/com/example/ui/theme/Motion.kt`
- Modify: `app/src/main/java/com/example/ui/theme/Color.kt`
- Modify: `app/src/main/java/com/example/ui/theme/Type.kt`
- Modify: `app/src/main/java/com/example/ui/theme/Theme.kt`
- Create: `scripts/check-contrast.mjs`
- Create: `docs/design/FONTS.md` (licenses and sources)

**Interfaces produced:**
- `InkMarigold` color object + `lightColorScheme`/`darkColorScheme`
- `SemanticColors` data class, `LocalSemanticColors`, `MaterialTheme.semanticColors`
- `Manrope`, `Newsreader`, `ReadingTextStyle`, `DataTextStyle`
- `Dimens.Space`, `Dimens.Radius`, `Dimens.Sizes`, `Dimens.Elevation`
- `Motion.Duration`, `Motion.Easing`

- [ ] **Step 1: Download fonts + licenses**

Manrope and Newsreader from Google Fonts (OFL). Record exact URLs and license text in `docs/design/FONTS.md`. Keep files under ~1.5 MB total.

- [ ] **Step 2: Write `Dimens.kt` and `Motion.kt`**

Exact values from the Target Identity section. No screen imports `dp` constants for spacing after this task.

- [ ] **Step 3: Rewrite `Color.kt`**

Add `InkMarigold` tokens and semantic colors. Keep temporary legacy aliases (`EmeraldDeep = InkIndigo`, etc.) so the app compiles while screens migrate. Mark every alias `@Deprecated("Migrate to InkMarigold")`.

- [ ] **Step 4: Rewrite `Type.kt`**

Wire Manrope and Newsreader into a full M3 `Typography`. Add `ReadingTextStyle` and `DataTextStyle`. Verify no weight is missing (400/500/600/700 for Manrope, 400/600 for Newsreader, italic for reading emphasis).

- [ ] **Step 5: Rewrite `Theme.kt`**

Light/dark schemes, `IELTSShapes` (8/12/16/20/28), `IELTSPrepTheme`, `LocalSemanticColors` provider, status-bar icon contrast. `dynamicColor = false`.

- [ ] **Step 6: Add contrast script**

`scripts/check-contrast.mjs` asserts the pairs in the palette table (WCAG AA for body, 3:1 for large/UI). Run: `node scripts/check-contrast.mjs`. Expected: all pass; white-on-marigold explicitly fails and is listed as forbidden.

- [ ] **Step 7: Build + commit**

Run the build gate. Expected: BUILD SUCCESSFUL. Commit `feat: add Ink & Marigold theme tokens, fonts and dimens`.

---

### Task 3 — Component library + showcase

**Files:**
- Create: `app/src/main/java/com/example/ui/components/AppScaffold.kt`
- Create: `.../components/BottomNav.kt`
- Create: `.../components/Buttons.kt`
- Create: `.../components/TextFields.kt`
- Create: `.../components/Cards.kt`
- Create: `.../components/BandScale.kt`
- Create: `.../components/BandScaleMath.kt`
- Create: `.../components/ScoreStamp.kt`
- Create: `.../components/Annotation.kt`
- Create: `.../components/States.kt`
- Create: `.../components/Progress.kt`
- Create: `.../components/Timer.kt`
- Create: `.../components/Chips.kt`
- Create: `app/src/main/java/com/example/ui/showcase/DesignSystemShowcaseScreen.kt`
- Create: `app/src/test/java/com/example/ui/components/BandScaleMathTest.kt`
- Modify: `navigation/AppNavigation.kt` (debug-only showcase route)

**Interfaces produced:** exact signatures in the plan appendix below. Later tasks may only use these names; do not rename without updating dependents.

- [ ] **Step 1: Write failing math tests**

`BandScaleMathTest`: `bandFraction(4.0) == 0f`, `bandFraction(9.0) == 1f`, `bandFraction(6.5) == 0.5f`, values below/above clamp, `formatBand(6.0) == "6.0"`, `formatBand(6.25) == "6.3"` (round half-up).

- [ ] **Step 2: Run tests to verify they fail**

Run: `./gradlew :app:testDebugUnitTest --tests '*BandScaleMathTest'`
Expected: FAIL with unresolved `bandFraction`.

- [ ] **Step 3: Implement `BandScaleMath.kt` + `BandScale.kt`**

`BandScaleMath.kt` holds the pure functions (no Compose imports) so the JVM test does not load Compose. `BandScale(current: Double, target: Double, modifier: Modifier = Modifier, animate: Boolean = true)` draws ticks at 0.5 from 4.0 to 9.0, labels at 5/6/7/8/9, current ink dot, target marigold flag, semantics `"Current band <x>, target band <y>"`. Use `animateFloatAsState` only when `animate`.

- [ ] **Step 4: Implement the remaining components**

One file per group. Use `InkMarigold`/`MaterialTheme`, `Dimens`, `Motion`. Add `Modifier.testTag` on interactive parts. Keep `@Preview` functions for the showcase.

- [ ] **Step 5: Build the showcase screen**

All components in default/selected/disabled/loading/error states, light and dark. Add a debug-only route `design_system` reachable only from `BuildConfig.DEBUG` (or a hidden long-press on the About row).

- [ ] **Step 6: Run math tests**

Run: `./gradlew :app:testDebugUnitTest --tests '*BandScaleMathTest'`
Expected: PASS.

- [ ] **Step 7: Device screenshot of showcase**

Build, install, navigate to `design_system`, save three screenshots: light, dark, font scale 1.3. H1 scores; fix until ≥4 on every axis.

- [ ] **Step 8: Commit**

`feat: add Ink & Marigold component library and showcase`.

---

### Task 4 — Navigation shell + Home + Practice + Learn/Profile

**Files:**
- Modify: `app/src/main/java/com/example/ui/navigation/AppNavigation.kt`
- Modify: `app/src/main/java/com/example/ui/home/HomeScreen.kt`
- Modify: `app/src/main/java/com/example/ui/practice/PracticeHubScreen.kt`
- Create: `app/src/main/java/com/example/ui/learn/LearnHubScreen.kt`
- Create: `app/src/main/java/com/example/ui/profile/ProfileScreen.kt`
- Modify: `app/src/test/java/com/example/FeatureVerificationTest.kt` only if routes are asserted
- Create: `app/src/test/java/com/example/ui/navigation/TopLevelRoutesTest.kt`

**Interfaces produced:**
- `NavRoutes.LEARN_HUB`, `NavRoutes.PROFILE`
- `mainTabs: List<BottomNavItem>` in the navigation layer (not in `components/`)
- `AppBottomNav(items: List<BottomNavItem>, currentRoute: String?, onNavigate: (BottomNavItem) -> Unit)`
- `isTopLevelRoute(route: String?): Boolean`

- [ ] **Step 1: Write failing route test**

`TopLevelRoutesTest`: `isTopLevelRoute(HOME) == true`; `isTopLevelRoute(PRACTICE_HUB) == true`; `isTopLevelRoute(READING_PRACTICE) == false`; `isTopLevelRoute(MOCK_EXAM_FLOW) == false`; `isTopLevelRoute("unknown") == false`.

- [ ] **Step 2: Implement route visibility + bottom nav**

Wrap `NavHost` in `Scaffold(bottomBar = { if (isTopLevelRoute(currentRoute)) AppBottomNav(...) })`. Use `currentBackStackEntryAsState()`. Tab clicks use `navigate(route) { popUpTo(HOME) { saveState = true }; launchSingleTop = true; restoreState = true }`. Hide on full-screen routes.

- [ ] **Step 3: Rewrite Home**

Remove the tile wall. Sections: greeting + exam countdown; BandScale hero with one `AnnotationSwash`; "Today" next-action card; 2×2 skill grid; mock-exam CTA. Keep all existing navigation callbacks; move video/resource/destination/vault/center links to Learn/Profile. Cover guest mode and target-reached state.

- [ ] **Step 4: Rewrite Practice Hub**

Segmented skill tabs. Each tab: recommended test card, list of tests/attempts, empty state. No infinite vertical stack of all four skills. Keep test-start callbacks unchanged.

- [ ] **Step 5: Create Learn and Profile shells**

Learn: three cards (Video lessons, Resource library, Study destinations) with clear descriptions. Profile: identity card, target/exam date, Study vault, My bookings, Settings, Sign out, About. ERD viewer is reachable only from About via a 5-tap debug gesture.

- [ ] **Step 6: Build + device QA**

Build gate. H4: navigate all four tabs, verify nav visible/hidden on the right routes, back behavior, guest mode; screenshots light/dark. H1 scores; fix loop (max 2).

- [ ] **Step 7: Commit**

`feat: add four-tab shell and rebuild home/practice/learn/profile`.

---

### Task 5 — Auth, OTP, Onboarding

**Files:**
- Modify: `app/src/main/java/com/example/ui/auth/PhoneAuthScreen.kt`
- Modify: `app/src/main/java/com/example/ui/auth/OtpVerificationScreen.kt`
- Modify: `app/src/main/java/com/example/ui/onboarding/OnboardingScreen.kt`
- Modify: `app/src/main/java/com/example/ui/onboarding/OnboardingViewModel.kt` only if step count/validation changes
- Create: `app/src/test/java/com/example/ui/onboarding/OnboardingValidationTest.kt` if validation is extracted

- [ ] **Step 1: Rebuild PhoneAuth**

Ink wordmark, one headline, phone field with `+880` prefix, primary CTA, guest link, alternative sign-in sheet. States: idle, invalid phone, loading, error, keyboard open. Keep existing auth callbacks.

- [ ] **Step 2: Rebuild OTP**

6-digit field, resend countdown, error for wrong code, loading, back. Test with keyboard open and font scale 2.0.

- [ ] **Step 3: Rebuild Onboarding**

Keep 3 steps and ViewModel contract. Step 0: display name + username availability + target band (use `BandScale` with draggable/snap selection or a clear chip row). Step 1: exam date options + custom date. Step 2: four skill self-assessment rows with large value readouts and accessible +/- controls (not tiny sliders). Add a final summary card before completion. Progress dots use `StepDots`.

- [ ] **Step 4: Build + device QA**

Clear app data, complete onboarding end-to-end; test invalid username, taken username (if reachable), keyboard, back, dark, font scale 2.0. H1 scores.

- [ ] **Step 5: Commit**

`feat: rebuild auth and onboarding in Ink & Marigold`.

---

### Task 6 — Reading practice + results

**Files:**
- Modify: `app/src/main/java/com/example/ui/practice/ReadingPracticeScreen.kt`
- Modify: `app/src/main/java/com/example/ui/practice/ReadingResultsScreen.kt`
- Create: `app/src/test/java/com/example/ui/practice/ReadingFormatTest.kt` if helpers are extracted

- [ ] **Step 1: Exam-mode layout**

Full-screen, no bottom nav. Sticky top bar: exit (confirm dialog), title, `ExamTimer`, submit. Phone layout: `Passage` / `Questions` tabs (or a pager); tablet-width split if `widthDp >= 600`. `PaperSurface` with Newsreader for the passage. Font size control (A-/A+) persists per session.

- [ ] **Step 2: Question experience**

Question card: number, type, prompt, options/input, flag action. `QuestionNavigator` bottom sheet with answered/unanswered/flagged/current. Sticky bottom action: Previous / Next / Review & Submit. Answered state must not rely on color alone (checkmark + label).

- [ ] **Step 3: Results**

`ScoreStamp` with overall band, `BandScale` current vs target, per-question review list, explanation cards, correct/incorrect icons + words, retry and back CTAs. No dense wall of text.

- [ ] **Step 4: Build + device QA**

Start test, answer all types, flag, open navigator, submit, view results; test timer under 5 min via a debug-only timer override; keyboard for fill-in; dark; font scale 2.0. H1 scores.

- [ ] **Step 5: Commit**

`feat: rebuild reading practice and results`.

---

### Task 7 — Listening practice + results

**Files:**
- Modify: `app/src/main/java/com/example/ui/practice/ListeningPracticeScreen.kt`
- Modify: `app/src/main/java/com/example/ui/practice/ListeningResultsScreen.kt`

- [ ] **Step 1: Exam-mode layout**

Sticky header with section label, `ExamTimer`, single-play indicator. Audio player card: play/pause, progress (non-seekable while playing if the rule is single-play), volume, duration. Questions visible simultaneously; section navigation.

- [ ] **Step 2: Transfer time**

Distinct 10-minute transfer phase with a calm banner and timer; disable playback; clear next action.

- [ ] **Step 3: Results**

`ScoreStamp`, `BandScale`, per-section breakdown, answer key with explanations, audio review if allowed, retry.

- [ ] **Step 4: Build + device QA**

Play audio (or a local test asset if network is unavailable), pause/resume, transfer phase, submit, results; test audio error/offline; dark; font scale. H1 scores.

- [ ] **Step 5: Commit**

`feat: rebuild listening practice and results`.

---

### Task 8 — Writing practice + results

**Files:**
- Modify: `app/src/main/java/com/example/ui/practice/WritingPracticeScreen.kt`
- Modify: `app/src/main/java/com/example/ui/practice/WritingResultsScreen.kt`

- [ ] **Step 1: Prompt + editor**

Task card (Task 1/2, prompt, chart image if present), word counter with target, distraction-free editor, autosave state. Sticky bottom: timer, word count, submit. Photo-scan entry as a secondary action.

- [ ] **Step 2: AI evaluation states**

Loading with progress copy ("Examiner is reading your response…"), timeout/error with retry, offline fallback. Results: `ScoreStamp`, four criterion bars (Task Achievement/Response, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy) with notes, highlighted strengths/improvements, transcript/answer text.

- [ ] **Step 3: Build + device QA**

Type a long essay (keyboard open), test word counter, submit, loading/error, results; dark; font scale 2.0. H1 scores.

- [ ] **Step 4: Commit**

`feat: rebuild writing practice and results`.

---

### Task 9 — Speaking practice + results

**Files:**
- Modify: `app/src/main/java/com/example/ui/practice/SpeakingPracticeScreen.kt`
- Modify: `app/src/main/java/com/example/ui/practice/SpeakingResultsScreen.kt`

- [ ] **Step 1: Part flow**

Part 1/2/3 stepper. Part 2: 1-minute prep countdown, cue card, scratchpad, then recording. Clear record/stop/re-record states, live timer, waveform/pulse (Canvas, no heavy animation).

- [ ] **Step 2: Permission + error states**

Microphone permission rationale, denied state with Settings action, recording error, playback error. Do not block the whole screen.

- [ ] **Step 3: Results**

`ScoreStamp`, four criteria (Fluency & Coherence, Lexical Resource, Grammatical Range & Accuracy, Pronunciation), transcript, embedded audio player, examiner note. `instructorReview` placeholder preserved.

- [ ] **Step 4: Build + device QA**

Grant microphone via adb, record a short response, stop, play back, submit, loading/error, results; test permission denied; dark; font scale. H1 scores.

- [ ] **Step 5: Commit**

`feat: rebuild speaking practice and results`.

---

### Task 10 — Mock exam list, flow, results

**Files:**
- Modify: `app/src/main/java/com/example/ui/mockexam/MockExamListScreen.kt`
- Modify: `app/src/main/java/com/example/ui/mockexam/MockExamFlowScreen.kt`
- Modify: `app/src/main/java/com/example/ui/mockexam/MockExamResultsScreen.kt`
- Modify: `app/src/main/java/com/example/ui/mockexam/MockExamViewModel.kt` only if needed

- [ ] **Step 1: List**

Hero card for the next full sitting, past attempts with `BandScale` deltas, start CTA. Empty state for no attempts.

- [ ] **Step 2: Flow**

Section transitions (Listening → Reading → Writing → Speaking), continuous timer, progress indicator, pause/exit confirmation, 3-minute grace banner. Keep test data wiring.

- [ ] **Step 3: Results**

`ScoreStamp` for overall band, per-skill breakdown with criterion rows, rounding explanation, attempt history. Official rounding formula unchanged.

- [ ] **Step 4: Build + device QA**

Start a sitting, move through sections using debug shortcuts, let timer enter grace (debug override), finish, results; dark; font scale. H1 scores.

- [ ] **Step 5: Commit**

`feat: rebuild mock exam flow and results`.

---

### Task 11 — Learn, centers, vault, ERD

**Files:**
- Modify: `app/src/main/java/com/example/ui/lessons/VideoLessonsListScreen.kt`
- Modify: `app/src/main/java/com/example/ui/lessons/VideoLessonPlayerScreen.kt`
- Modify: `app/src/main/java/com/example/ui/resources/IeltsResourceLibraryScreen.kt`
- Modify: `app/src/main/java/com/example/ui/destinations/StudyDestinationsScreen.kt`
- Modify: `app/src/main/java/com/example/ui/vault/StudyVaultScreen.kt`
- Modify: `app/src/main/java/com/example/ui/center/CenterLocatorScreen.kt`
- Modify: `app/src/main/java/com/example/ui/center/CenterDetailScreen.kt`
- Modify: `app/src/main/java/com/example/ui/center/MyCenterBookingsScreen.kt`
- Modify: `app/src/main/java/com/example/ui/erd/ErdViewerScreen.kt` (hide entry; restyle minimally)

- [ ] **Step 1: Learn surfaces**

Video list with filter chips and progress; player with restrained controls and error state. Resource library with search/filter and empty state. Destinations with cards and clear CTA.

- [ ] **Step 2: Vault + centers**

Vault: saved items with empty state. Centers: list/map/search, detail with slots and price, payment sheet in Ink & Marigold, bookings pass with QR placeholder. Keep SSLCommerz flow untouched.

- [ ] **Step 3: ERD**

Remove from top-level nav. Reachable only from Profile → About → debug gesture. Restyle header only; it is an internal tool.

- [ ] **Step 4: Build + device QA**

Each screen default/empty/loading/error; dark; font scale. H1 scores.

- [ ] **Step 5: Commit**

`feat: polish learn, centers, vault and hide ERD entry`.

---

### Task 12 — Hardening, token gates, final QA

**Files:**
- Create: `scripts/audit-design-tokens.sh`
- Create: `docs/design/QA.md`
- Create: `docs/design/DECISIONS.md` (append final decisions)
- Modify: any screen with remaining hardcoded tokens
- Test: full build + unit tests + device walkthrough

- [ ] **Step 1: Token grep gates**

`scripts/audit-design-tokens.sh` fails if `ui/` (excluding `theme/` and `showcase/`) contains `Color(0xFF`, `RoundedCornerShape(`, `fontSize =`, or `.padding(<number>.dp)` outside allowed patterns. Run it; fix every hit manually (no blind sed).

- [ ] **Step 2: Dark mode pass**

Toggle dark mode on device; screenshot every screen; fix contrast/surface errors. Marigold must never carry white text.

- [ ] **Step 3: Font-scale pass**

`adb shell settings put system font_scale 1.3`, then `2.0`; walk every top-level screen and the core loop. Fix clipping, ellipsis and touch-target issues. Restore `1.0`.

- [ ] **Step 4: State-coverage pass**

For every data screen: force empty, loading, error/offline, long content. Use debug flags or test data; do not leave fake states in release code.

- [ ] **Step 5: Navigation pass**

All four tabs; every detail route; back stack; bottom-nav visibility; process death/restore (rotate or background/foreground). Fix loops or lost state.

- [ ] **Step 6: Accessibility pass**

Content descriptions for icon-only buttons; 48dp targets; semantic labels for BandScale/ScoreStamp/timer; TalkBack spot-check on Home, Practice, Reading, Results. No color-only status.

- [ ] **Step 7: Performance spot-check**

Scroll Home/Practice/Reading; watch for jank. Avoid blur/heavy shadows; keep images optimized. `adb shell dumpsys gfxinfo com.example` before/after if needed.

- [ ] **Step 8: Full build + tests**

Run: `./gradlew :app:assembleDebug :app:testDebugUnitTest`
Expected: BUILD SUCCESSFUL; all tests pass (emulator tests skip cleanly if no emulator).

- [ ] **Step 9: Final device walkthrough**

H4 + H1: fresh install, clear data, complete onboarding, complete one full practice of each skill, one mock exam, one booking, one video lesson. Final scorecard: average ≥ 4.2, no axis < 3.5.

- [ ] **Step 10: Docs + commit**

Update `docs/design/QA.md` with scorecards and evidence paths; `docs/design/DECISIONS.md` with final deviations. Commit/tag `v2-ui-ink-marigold`.

---

## Component Interfaces (plan appendix)

These names are the contract between tasks. Do not rename without updating all dependents.

```kotlin
// theme/Dimens.kt
object Dimens {
  object Space { val xs=4.dp; val sm=8.dp; val md=12.dp; val lg=16.dp; val xl=20.dp; val xxl=24.dp; val xxxl=32.dp; val huge=40.dp; val giant=48.dp }
  object Radius { val xs=8.dp; val sm=12.dp; val md=16.dp; val lg=20.dp; val xl=28.dp; val pill=50 }
  object Sizes { val screenPadding=20.dp; val buttonHeight=52.dp; val fieldHeight=56.dp; val bottomNavHeight=72.dp; val topBarHeight=56.dp; val touch=48.dp }
  object Elevation { val level1=1.dp; val level2=2.dp }
}

// theme/Type.kt
val Manrope: FontFamily
val Newsreader: FontFamily
val ReadingTextStyle: TextStyle
val DataTextStyle: TextStyle

// theme/Theme.kt
data class SemanticColors(
  val success: Color, val onSuccess: Color,
  val successContainer: Color, val onSuccessContainer: Color,
  val warning: Color, val onWarning: Color,
  val warningContainer: Color, val onWarningContainer: Color,
  val info: Color, val onInfo: Color,
  val infoContainer: Color, val onInfoContainer: Color,
)
val LocalSemanticColors: ProvidableCompositionLocal<SemanticColors>
val MaterialTheme.semanticColors: SemanticColors @Composable get

// components/BandScale.kt
fun bandFraction(value: Double, min: Double = 4.0, max: Double = 9.0): Float
fun formatBand(value: Double): String
@Composable fun BandScale(current: Double, target: Double, modifier: Modifier = Modifier, animate: Boolean = true)

// components/ScoreStamp.kt
@Composable fun ScoreStamp(band: Double, label: String = "OVERALL BAND", modifier: Modifier = Modifier)

// components/Buttons.kt
@Composable fun PrimaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, loading: Boolean = false, icon: ImageVector? = null)
@Composable fun SecondaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true)
@Composable fun GhostButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier)
@Composable fun DestructiveButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier)

// components/AppScaffold.kt
@Composable fun AppScaffold(
  title: String,
  modifier: Modifier = Modifier,
  subtitle: String? = null,
  onBack: (() -> Unit)? = null,
  actions: @Composable RowScope.() -> Unit = {},
  bottomBar: @Composable () -> Unit = {},
  content: @Composable (PaddingValues) -> Unit,
)

// components/BottomNav.kt
data class BottomNavItem(val route: String, val label: String, val icon: ImageVector)
@Composable fun AppBottomNav(items: List<BottomNavItem>, currentRoute: String?, onNavigate: (BottomNavItem) -> Unit)

// components/Chips.kt
@Composable fun AppChip(label: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier)
@Composable fun StatusPill(label: String, tone: StatusTone, modifier: Modifier = Modifier)
enum class StatusTone { Neutral, Success, Warning, Danger, Info }

// components/Cards.kt
@Composable fun AppCard(modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit)
@Composable fun SectionHeader(overline: String, title: String, modifier: Modifier = Modifier, action: @Composable (() -> Unit)? = null)
@Composable fun SkillCard(name: String, icon: ImageVector, band: Double, target: Double, onClick: () -> Unit)
@Composable fun TestCard(title: String, meta: String, badge: String?, onClick: () -> Unit)
@Composable fun StatTile(label: String, value: String, hint: String? = null)

// components/States.kt
@Composable fun EmptyState(title: String, message: String, actionLabel: String? = null, onAction: (() -> Unit)? = null)
@Composable fun ErrorState(title: String = "Something went wrong", message: String, onRetry: () -> Unit)
@Composable fun LoadingSkeleton(modifier: Modifier = Modifier, lines: Int = 3)

// components/Progress.kt
@Composable fun CriterionBar(label: String, score: Double, max: Double = 9.0)
@Composable fun StepDots(count: Int, current: Int)
@Composable fun LinearProgress(value: Float, modifier: Modifier = Modifier)

// components/Timer.kt
@Composable fun ExamTimer(secondsLeft: Int, label: String = "TIME LEFT", modifier: Modifier = Modifier)
@Composable fun TimerPill(secondsLeft: Int)

// components/Annotation.kt
@Composable fun AnnotationSwash(modifier: Modifier = Modifier, color: Color = MaterialTheme.colorScheme.tertiary, content: @Composable BoxScope.() -> Unit)
@Composable fun PaperSurface(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit)

// components/TextFields.kt
@Composable fun AppTextField(value: String, onValueChange: (String) -> Unit, label: String, modifier: Modifier = Modifier, placeholder: String? = null, error: String? = null, keyboardType: KeyboardType = KeyboardType.Text, imeAction: ImeAction = ImeAction.Next, leadingIcon: ImageVector? = null)
@Composable fun OtpField(value: String, onValueChange: (String) -> Unit, length: Int = 6)
```

---

## File Map

```
app/src/main/java/com/example/ui/
  theme/          Color.kt, Type.kt, Theme.kt, Dimens.kt, Motion.kt
  components/     AppScaffold, BottomNav, Buttons, TextFields, Cards,
                  BandScale, BandScaleMath, ScoreStamp, Annotation, States, Progress, Timer, Chips
  showcase/       DesignSystemShowcaseScreen.kt
  navigation/     AppNavigation.kt
  home/           HomeScreen.kt
  practice/       PracticeHubScreen.kt, Reading/Listening/Writing/Speaking + Results
  learn/          LearnHubScreen.kt (new)
  profile/        ProfileScreen.kt (new)
  auth/           PhoneAuthScreen.kt, OtpVerificationScreen.kt
  onboarding/     OnboardingScreen.kt, OnboardingViewModel.kt
  mockexam/       MockExamListScreen.kt, FlowScreen.kt, ResultsScreen.kt
  lessons/        VideoLessonsListScreen.kt, VideoLessonPlayerScreen.kt
  resources/      IeltsResourceLibraryScreen.kt
  destinations/   StudyDestinationsScreen.kt
  vault/          StudyVaultScreen.kt
  center/         CenterLocatorScreen.kt, CenterDetailScreen.kt, MyCenterBookingsScreen.kt
  erd/            ErdViewerScreen.kt
app/src/main/res/font/  manrope_variable.ttf, newsreader_variable.ttf, newsreader_italic.ttf
scripts/                check-contrast.mjs, audit-design-tokens.sh
docs/design/            DESIGN.md, DECISIONS.md, TOOLING.md, FONTS.md, QA.md,
                        RESEARCH-W*.md, SCREENS/*.md, evidence/*
```

---

## Risks & Mitigations

| Risk | Mitigation |
|---|---|
| 720p device clips layouts | Design at 360dp width; test longest strings; use `sp` text and `fillMaxWidth`/`weight`, avoid fixed heights; QA at font scale 2.0. |
| Full identity change breaks every screen at once | Temporary legacy aliases in `Color.kt`; migrate screen-by-screen; final grep gate removes aliases. |
| Parallel subagents edit the same file | Work orders with single-file ownership; shared files H2-only; orchestrator checks `git diff --name-only` before integration. |
| No git history | Task 0 snapshot + `git init` (if approved); otherwise dated backups per wave. |
| Premium model cost | Heads on premium; workers on Sonnet; mechanical on free/Haiku; max 2 fix loops; reuse design spec; no whole-repo reads. Rough budget $25–50; cap by reducing Opus calls if needed. |
| Firebase/network unavailable during QA | Guest mode + debug state gallery; test loading/error with forced offline; do not block on AI evaluation network calls. |
| AI evaluation screens untestable | Keep existing service contract; test loading/timeout/error with debug toggles; verify success if network is available. |
| Scope creep from IA changes | Wave 1 locks the shell; later waves only polish within it. New feature requests go to a backlog, not this plan. |
| Existing tests break | Keep test tags and public composable signatures stable; update tests only when a contract intentionally changes. |
| JDK/SDK path drift | Pin `JAVA_HOME` in every build command; `local.properties` already points to `/home/anax/Android/Sdk`. |

---

## Execution Handoff

- **Recommended execution:** subagent-driven, because the work is many independent screens sharing a small, fixed component contract. H2 can dispatch 2–4 screen workers per wave; H4 verifies each wave.
- **Before starting:** user approves this plan and switches from Plan mode to the Build agent.
- **First action:** Task 0 baseline + Task 1 design spec; stop at the Task 1 user checkpoint before touching screens.
- **Definition of done:** final device walkthrough passes; all screens average ≥ 4.2 with no axis < 3.5; build + tests green; token grep gates clean; `docs/design/` complete; APK installed on `ZY323TBDZZ`.

### Open decisions for the user

1. **Git:** approve `git init` + baseline commit? Recommended for parallel agents and rollbacks.
2. **Premium spend:** is a rough $25–50 premium-model budget acceptable? Recommended yes; otherwise Opus is limited to final critique only.
3. **ERD viewer:** hide it under Profile → About → debug gesture? Recommended yes; it is an internal tool.
