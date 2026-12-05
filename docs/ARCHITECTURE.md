# Modern Frontend Framework & Architecture Specification

## 1. Frontend Framework: Jetpack Compose + Material 3

The client application is built with **Jetpack Compose** (Android's standard modern declarative UI toolkit) utilizing **Material Design 3 (M3)** specifications.

```
+--------------------------------------------------------------+
|                     Jetpack Compose UI                       |
|   (HomeScreen, PracticeHub, CenterLocator, ResourceLibrary)  |
+------------------------------+-------------------------------+
                               | UI State (StateFlow)
                               v User Events (Lambdas)
+--------------------------------------------------------------+
|                    MVVM ViewModels Layer                     |
|  (ResourceViewModel, CenterLocatorViewModel, MockExamVM)     |
+------------------------------+-------------------------------+
                               | Coroutines / Flow
                               v Repository Pattern
+--------------------------------------------------------------+
|                         Data Layer                           |
|   +-----------------------+     +------------------------+   |
|   |  Retrofit REST Client |     |  Firestore & DataStore |   |
|   |  (Open Library API)   |     |  (User & Practice Data)|   |
|   +-----------------------+     +------------------------+   |
+--------------------------------------------------------------+
```

---

## 2. Architectural Pillars

### 2.1 Declarative UI Hierarchy
- **Zero XML Views**: The entire user interface is constructed using Kotlin `@Composable` functions, eliminating legacy imperative Android View boilerplate.
- **Material 3 Tokens**: Centralized theme tokens defined in `com.example.ui.theme`:
  - `Color.kt`: Emerald Focus palette (`EmeraldDeep`, `EmeraldAccent`, `MintSage`, `AmberGold`, and high-contrast dark mode variants).
  - `Theme.kt`: Complete M3 `lightColorScheme` and `darkColorScheme` bindings with surface containers.
  - `Type.kt`: Typographic hierarchy with proportional line heights and tighter header letter-spacing.
  - Shapes: Unified corner radii system (6dp to 32dp).

### 2.2 Unidirectional Data Flow (UDF) & State Management
- **StateFlow & collectAsState**: ViewModels expose immutable `StateFlow<UiState>` streams collected cleanly by composables using `collectAsState()`.
- **Sealed Class UI States**: Loading, Success, and Error states are modeled as exhaustive sealed interfaces:
  ```kotlin
  sealed interface ResourceUiState {
      object Loading : ResourceUiState
      data class Success(
          val resources: List<IeltsBookDoc>,
          val totalFound: Int,
          val currentPage: Int,
          val totalPages: Int
      ) : ResourceUiState
      data class Error(val message: String) : ResourceUiState
  }
  ```

### 2.3 Navigation Architecture
- **Navigation Compose**: Managed via `NavHost` and `rememberNavController()` with unified route constants defined in `NavRoutes`.
- **BackHandler Support**: Sub-screens support native Android predictive back navigation with explicit state unwinding.

### 2.4 Asynchronous Concurrency
- **Kotlin Coroutines**: All background network I/O, audio streaming, and database reads run on `Dispatchers.IO`, keeping the main thread at 60/120 FPS.
