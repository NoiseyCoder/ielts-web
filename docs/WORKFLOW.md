# Git & Modern Workflow Documentation

This document describes the modern version control, branching, PR review, and CI/CD automation workflow implemented for **IELTS Prep BD**.

---

## 1. Repository Architecture & Remote

- **Hosting Platform**: GitHub
- **Repository URL**: `https://github.com/anaxifty/ILETS-Prep-BD`
- **Default Branch**: `main`
- **Active Commit History**: Preserved across feature iterations, UI redesign merges (PR #1, PR #2, PR #3), and automated test builds.

---

## 2. Branching & Contribution Strategy (Trunk-Based + Feature Branches)

```mermaid
gitGraph
   commit id: "Initial build"
   branch feature/emerald-redesign
   checkout feature/emerald-redesign
   commit id: "Emerald Focus theme"
   commit id: "Adaptive icon & splash"
   checkout main
   merge feature/emerald-redesign id: "PR #1 Merged"
   branch feature/rest-api-library
   checkout feature/rest-api-library
   commit id: "Add Retrofit & Moshi"
   commit id: "Open Library REST endpoint"
   commit id: "Multi-filter & pagination"
   checkout main
   merge feature/rest-api-library id: "PR #4 Merged"
```

### Branch Conventions:
- `main`: Protected production-ready branch. All merges require passing automated tests and pull request reviews.
- `feature/<feature-name>`: Scoped functional branches (e.g., `feature/rest-api-library`, `feature/center-locator-filters`).
- `bugfix/<issue-name>`: Defect resolution and hotfixes.
- `release/vX.Y.Z`: Pre-release stabilization and build signing.

---

## 3. Pull Request & Code Review Lifecycle

Every code change must adhere to the standard review lifecycle:
1. **Pull Request Creation**: Clear description of user story, screenshots of Compose UI changes, and behavioral verification notes.
2. **Automated CI Validation**: Status check triggers on push/PR via GitHub Actions (`.github/workflows/android-ci.yml`).
3. **Quality Gates**:
   - Automated unit test pass (`:app:testDebugUnitTest`).
   - Clean debug APK build (`:app:assembleDebug`).
   - No hardcoded API keys or unmanaged secrets.

---

## 4. Modern Workflow Tools & CI/CD Pipeline

| Tool | Purpose | Configuration / Integration |
|---|---|---|
| **Git** | Distributed Version Control | Configured with branch rules, clean `.gitignore`, semantic commits |
| **GitHub Actions** | Automated CI/CD runner | `.github/workflows/android-ci.yml` (JDK 17 + Gradle caching) |
| **Gradle Kotlin DSL** | Modern declarative build system | `build.gradle.kts`, `gradle/libs.versions.toml` (Version Catalog) |
| **Robolectric & JUnit** | Local JVM headless test runner | Fast test suites without emulator dependency |
| **Roborazzi** | Visual regression testing | Screenshot capture and UI consistency verification |
| **KSP** | Kotlin Symbol Processing | Type-safe code generation for Room & Moshi |

---

## 5. Local Development Commands

```bash
# Fetch latest remote changes
git fetch origin main

# Run local unit tests
gradle :app:testDebugUnitTest

# Build debug APK
gradle :app:assembleDebug
```
