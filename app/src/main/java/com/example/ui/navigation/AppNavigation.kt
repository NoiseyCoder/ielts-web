package com.example.ui.navigation

import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.example.R
import com.example.data.models.MockExamAttempt
import com.example.data.models.PartnerCenter
import com.example.data.repository.AuthRepository
import com.example.data.repository.CloudStorageRepository
import com.example.data.repository.CommunityRepository
import com.example.data.repository.FirestoreRepository
import com.example.data.repository.UserPreferencesRepository
import com.example.ui.auth.AuthViewModel
import com.example.ui.auth.OtpVerificationScreen
import com.example.ui.auth.PhoneAuthScreen
import com.example.ui.center.CenterDetailScreen
import com.example.ui.center.CenterLocatorScreen
import com.example.ui.center.CenterLocatorViewModel
import com.example.ui.center.MyCenterBookingsScreen
import com.example.ui.destinations.StudyDestinationsScreen
import com.example.ui.destinations.StudyDestinationsViewModel
import com.example.ui.erd.ErdViewerScreen
import com.example.ui.home.HomeScreen
import com.example.ui.lessons.VideoLessonPlayerScreen
import com.example.ui.lessons.VideoLessonsListScreen
import com.example.ui.lessons.VideoLessonsViewModel
import com.example.ui.mockexam.MockExamFlowScreen
import com.example.ui.mockexam.MockExamListScreen
import com.example.ui.mockexam.MockExamResultsScreen
import com.example.ui.mockexam.MockExamViewModel
import com.example.ui.onboarding.OnboardingScreen
import com.example.ui.onboarding.OnboardingViewModel
import com.example.ui.practice.ListeningPracticeScreen
import com.example.ui.practice.ListeningResultsScreen
import com.example.ui.practice.PracticeHubScreen
import com.example.ui.practice.PracticeViewModel
import com.example.ui.practice.ReadingPracticeScreen
import com.example.ui.practice.ReadingResultsScreen
import com.example.ui.practice.SpeakingPracticeScreen
import com.example.ui.practice.SpeakingResultsScreen
import com.example.ui.practice.WritingPracticeScreen
import com.example.ui.practice.WritingResultsScreen
import com.example.ui.resources.IeltsResourceLibraryScreen
import com.example.ui.vault.StudyVaultScreen
import com.example.ui.vault.StudyVaultViewModel
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.storage.storage
import kotlinx.coroutines.launch

object NavRoutes {
    const val PHONE_AUTH = "phone_auth"
    const val OTP_VERIFY = "otp_verify"
    const val ONBOARDING = "onboarding"
    const val HOME = "home"
    const val PRACTICE_HUB = "practice_hub"
    const val READING_PRACTICE = "reading_practice"
    const val READING_RESULTS = "reading_results"
    const val LISTENING_PRACTICE = "listening_practice"
    const val LISTENING_RESULTS = "listening_results"
    const val WRITING_PRACTICE = "writing_practice"
    const val WRITING_RESULTS = "writing_results"
    const val SPEAKING_PRACTICE = "speaking_practice"
    const val SPEAKING_RESULTS = "speaking_results"
    const val VIDEO_LESSONS_LIST = "video_lessons_list"
    const val VIDEO_LESSON_PLAYER = "video_lesson_player"
    const val MOCK_EXAM_LIST = "mock_exam_list"
    const val MOCK_EXAM_FLOW = "mock_exam_flow"
    const val MOCK_EXAM_RESULTS = "mock_exam_results"
    const val CENTER_LOCATOR = "center_locator"
    const val CENTER_DETAIL = "center_detail"
    const val MY_CENTER_BOOKINGS = "my_center_bookings"
    const val RESOURCE_LIBRARY = "resource_library"
    const val STUDY_DESTINATIONS = "study_destinations"
    const val STUDY_VAULT = "study_vault"
    const val ERD_VIEWER = "erd_viewer"
}

@Composable
fun AppNavigation(
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val authRepository = remember { AuthRepository(Firebase.auth) }
    val userPreferencesRepository = remember { UserPreferencesRepository(context) }

    // Reactive auth + guest gate: prevents unauthenticated Firestore queries at startup
    val currentUser by authRepository.authStateFlow()
        .collectAsStateWithLifecycle(initialValue = authRepository.currentUser)
    val isGuestMode by userPreferencesRepository.isGuestModeFlow
        .collectAsStateWithLifecycle(initialValue = false)

    LaunchedEffect(currentUser?.uid) {
        if (currentUser != null && isGuestMode) {
            userPreferencesRepository.setGuestMode(false)
        }
    }

    val user = currentUser
    when {
        user != null -> {
            key(user.uid) {
                AuthenticatedNavigationHost(
                    currentUserId = user.uid,
                    isGuestMode = false,
                    authRepository = authRepository,
                    userPreferencesRepository = userPreferencesRepository,
                    modifier = modifier
                )
            }
        }
        isGuestMode -> {
            key("guest_local") {
                AuthenticatedNavigationHost(
                    currentUserId = "guest_local",
                    isGuestMode = true,
                    authRepository = authRepository,
                    userPreferencesRepository = userPreferencesRepository,
                    modifier = modifier
                )
            }
        }
        else -> {
            AuthNavigationHost(
                authRepository = authRepository,
                userPreferencesRepository = userPreferencesRepository,
                modifier = modifier
            )
        }
    }
}

@Composable
private fun AuthNavigationHost(
    authRepository: AuthRepository,
    userPreferencesRepository: UserPreferencesRepository,
    modifier: Modifier = Modifier,
    navController: NavHostController = rememberNavController()
) {
    val authViewModel: AuthViewModel = viewModel(
        key = "unauthenticated_auth_vm",
        factory = SimpleViewModelFactory { AuthViewModel(authRepository, userPreferencesRepository) }
    )
    val uiState by authViewModel.uiState.collectAsState()

    NavHost(
        navController = navController,
        startDestination = NavRoutes.PHONE_AUTH,
        modifier = modifier
    ) {
        composable(NavRoutes.PHONE_AUTH) {
            LaunchedEffect(uiState.isOtpSent) {
                if (uiState.isOtpSent) {
                    navController.navigate(NavRoutes.OTP_VERIFY)
                }
            }

            PhoneAuthScreen(
                viewModel = authViewModel,
                uiState = uiState,
                onNavigateToOtp = { navController.navigate(NavRoutes.OTP_VERIFY) },
                onContinueAsGuest = { authViewModel.continueAsGuest() }
            )
        }

        composable(NavRoutes.OTP_VERIFY) {
            OtpVerificationScreen(
                viewModel = authViewModel,
                uiState = uiState,
                onBack = { navController.popBackStack() },
                onVerified = { /* AppNavigation reactively transitions when FirebaseAuth updates */ }
            )
        }
    }
}

@Composable
private fun AuthenticatedNavigationHost(
    currentUserId: String,
    isGuestMode: Boolean,
    authRepository: AuthRepository,
    userPreferencesRepository: UserPreferencesRepository,
    modifier: Modifier = Modifier,
    navController: NavHostController = rememberNavController()
) {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()

    val databaseId = remember(context) { context.getString(R.string.firestore_database_id) }
    val db = remember(databaseId) { FirebaseFirestore.getInstance(databaseId) }
    val firestoreRepository = remember(db, currentUserId, isGuestMode) {
        FirestoreRepository(db, Firebase.auth, isGuestMode = isGuestMode)
    }
    val cloudStorageRepository = remember(db, currentUserId, isGuestMode) {
        CloudStorageRepository(db, Firebase.storage, Firebase.auth, isGuestMode = isGuestMode)
    }
    val communityRepository = remember(db, currentUserId, isGuestMode) {
        CommunityRepository(db, Firebase.auth, isGuestMode = isGuestMode)
    }

    val userProfileState by userPreferencesRepository.userProfileFlow.collectAsState(initial = null)
    if (userProfileState == null) {
        Box(
            modifier = Modifier.fillMaxSize(),
            contentAlignment = Alignment.Center
        ) {
            CircularProgressIndicator()
        }
        return
    }

    val startDestination = remember(currentUserId) {
        if (userProfileState?.isOnboardingCompleted == true) NavRoutes.HOME else NavRoutes.ONBOARDING
    }

    // Scoped per authenticated user UID
    val practiceViewModel: PracticeViewModel = viewModel(
        key = "practice_$currentUserId",
        factory = SimpleViewModelFactory {
            PracticeViewModel(firestoreRepository, userPreferencesRepository, currentUserId)
        }
    )
    val practiceUiState by practiceViewModel.uiState.collectAsState()

    val videoLessonsViewModel: VideoLessonsViewModel = viewModel(
        key = "video_lessons_$currentUserId",
        factory = SimpleViewModelFactory {
            VideoLessonsViewModel(
                firestoreRepository = firestoreRepository,
                userPreferencesRepository = userPreferencesRepository,
                communityRepository = communityRepository,
                currentUserId = currentUserId
            )
        }
    )
    val videoLessonsUiState by videoLessonsViewModel.uiState.collectAsState()

    val mockExamViewModel: MockExamViewModel = viewModel(
        key = "mock_exam_$currentUserId",
        factory = SimpleViewModelFactory {
            MockExamViewModel(firestoreRepository, userPreferencesRepository, currentUserId)
        }
    )
    val mockExamUiState by mockExamViewModel.uiState.collectAsState()

    val centerLocatorViewModel: CenterLocatorViewModel = viewModel(
        key = "center_locator_$currentUserId",
        factory = SimpleViewModelFactory {
            CenterLocatorViewModel(
                firestoreRepository = firestoreRepository,
                userPreferencesRepository = userPreferencesRepository,
                communityRepository = communityRepository,
                currentUserId = currentUserId
            )
        }
    )
    val centerLocatorUiState by centerLocatorViewModel.uiState.collectAsState()

    NavHost(
        navController = navController,
        startDestination = startDestination,
        enterTransition = {
            slideInHorizontally(animationSpec = tween(280)) { width -> width / 4 } +
                fadeIn(animationSpec = tween(260))
        },
        exitTransition = {
            slideOutHorizontally(animationSpec = tween(240)) { width -> -width / 6 } +
                fadeOut(animationSpec = tween(200))
        },
        popEnterTransition = {
            slideInHorizontally(animationSpec = tween(260)) { width -> -width / 4 } +
                fadeIn(animationSpec = tween(240))
        },
        popExitTransition = {
            slideOutHorizontally(animationSpec = tween(240)) { width -> width / 4 } +
                fadeOut(animationSpec = tween(200))
        },
        modifier = modifier
    ) {
        composable(NavRoutes.ONBOARDING) {
            val viewModel: OnboardingViewModel = viewModel(
                key = "onboarding_$currentUserId",
                factory = SimpleViewModelFactory {
                    OnboardingViewModel(userPreferencesRepository, firestoreRepository)
                }
            )
            val uiState by viewModel.uiState.collectAsState()

            OnboardingScreen(
                viewModel = viewModel,
                uiState = uiState,
                onOnboardingFinished = {
                    navController.navigate(NavRoutes.HOME) {
                        popUpTo(NavRoutes.ONBOARDING) { inclusive = true }
                    }
                }
            )
        }

        composable(NavRoutes.HOME) {
            HomeScreen(
                userPreferencesRepository = userPreferencesRepository,
                isGuest = isGuestMode,
                onSignOut = {
                    coroutineScope.launch {
                        if (isGuestMode) {
                            userPreferencesRepository.setGuestMode(false)
                        } else {
                            authRepository.signOut(context)
                        }
                    }
                },
                onNavigateToPractice = {
                    practiceViewModel.loadData()
                    navController.navigate(NavRoutes.PRACTICE_HUB)
                },
                onNavigateToVideoLessons = {
                    videoLessonsViewModel.loadData(context)
                    navController.navigate(NavRoutes.VIDEO_LESSONS_LIST)
                },
                onNavigateToMockExams = {
                    mockExamViewModel.loadMockExamsData()
                    navController.navigate(NavRoutes.MOCK_EXAM_LIST)
                },
                onNavigateToCenterLocator = {
                    centerLocatorViewModel.loadData()
                    navController.navigate(NavRoutes.CENTER_LOCATOR)
                },
                onNavigateToResourceLibrary = {
                    navController.navigate(NavRoutes.RESOURCE_LIBRARY)
                },
                onNavigateToStudyDestinations = {
                    navController.navigate(NavRoutes.STUDY_DESTINATIONS)
                },
                onNavigateToStudyVault = {
                    navController.navigate(NavRoutes.STUDY_VAULT)
                },
                onNavigateToErd = {
                    navController.navigate(NavRoutes.ERD_VIEWER)
                }
            )
        }

        composable(NavRoutes.PRACTICE_HUB) {
            PracticeHubScreen(
                uiState = practiceUiState,
                onStartReadingTest = { testId ->
                    practiceViewModel.startReadingTest(testId)
                    navController.navigate(NavRoutes.READING_PRACTICE)
                },
                onStartListeningTest = { testId ->
                    practiceViewModel.startListeningTest(testId)
                    navController.navigate(NavRoutes.LISTENING_PRACTICE)
                },
                onStartWritingTask = { taskId ->
                    practiceViewModel.startWritingTask(taskId)
                    navController.navigate(NavRoutes.WRITING_PRACTICE)
                },
                onStartSpeakingTask = { taskId ->
                    practiceViewModel.startSpeakingTask(taskId)
                    navController.navigate(NavRoutes.SPEAKING_PRACTICE)
                },
                onBack = { navController.popBackStack() }
            )
        }

        composable(NavRoutes.READING_PRACTICE) {
            ReadingPracticeScreen(
                viewModel = practiceViewModel,
                uiState = practiceUiState,
                onBack = { navController.popBackStack() },
                onSubmitted = {
                    navController.navigate(NavRoutes.READING_RESULTS) {
                        popUpTo(NavRoutes.READING_PRACTICE) { inclusive = true }
                    }
                }
            )
        }

        composable(NavRoutes.READING_RESULTS) {
            ReadingResultsScreen(
                uiState = practiceUiState,
                onDone = {
                    navController.navigate(NavRoutes.PRACTICE_HUB) {
                        popUpTo(NavRoutes.PRACTICE_HUB) { inclusive = true }
                    }
                }
            )
        }

        composable(NavRoutes.LISTENING_PRACTICE) {
            ListeningPracticeScreen(
                uiState = practiceUiState,
                onAnswerSelected = { questionId, answer ->
                    practiceViewModel.onListeningAnswerSelected(questionId, answer)
                },
                onAudioPlaybackStarted = {
                    practiceViewModel.onAudioPlaybackStarted()
                },
                onAudioPlaybackCompleted = {
                    practiceViewModel.onAudioPlaybackCompleted()
                },
                onAudioError = { errorMsg ->
                    practiceViewModel.onAudioError(errorMsg)
                },
                onSubmit = {
                    practiceViewModel.submitListeningTest()
                    navController.navigate(NavRoutes.LISTENING_RESULTS) {
                        popUpTo(NavRoutes.LISTENING_PRACTICE) { inclusive = true }
                    }
                },
                onBack = { navController.popBackStack() }
            )
        }

        composable(NavRoutes.LISTENING_RESULTS) {
            ListeningResultsScreen(
                uiState = practiceUiState,
                onBackToHub = {
                    navController.navigate(NavRoutes.PRACTICE_HUB) {
                        popUpTo(NavRoutes.PRACTICE_HUB) { inclusive = true }
                    }
                }
            )
        }

        composable(NavRoutes.WRITING_PRACTICE) {
            LaunchedEffect(practiceUiState.isWritingSubmitted) {
                if (practiceUiState.isWritingSubmitted) {
                    navController.navigate(NavRoutes.WRITING_RESULTS) {
                        popUpTo(NavRoutes.WRITING_PRACTICE) { inclusive = true }
                    }
                }
            }

            WritingPracticeScreen(
                uiState = practiceUiState,
                onTextChanged = { text ->
                    practiceViewModel.onWritingTextChanged(text)
                },
                onPhotoSelected = { uri ->
                    practiceViewModel.onWritingPhotoSelected(uri)
                },
                onInputMethodChanged = { method ->
                    practiceViewModel.setWritingInputMethod(method)
                },
                onSubmit = {
                    practiceViewModel.submitWritingTask(context)
                },
                onBack = { navController.popBackStack() }
            )
        }

        composable(NavRoutes.WRITING_RESULTS) {
            WritingResultsScreen(
                attempt = practiceUiState.currentWritingAttempt,
                onReturnToHub = {
                    practiceViewModel.resetWritingTask()
                    navController.navigate(NavRoutes.PRACTICE_HUB) {
                        popUpTo(NavRoutes.PRACTICE_HUB) { inclusive = true }
                    }
                }
            )
        }

        composable(NavRoutes.SPEAKING_PRACTICE) {
            LaunchedEffect(practiceUiState.isSpeakingSubmitted) {
                if (practiceUiState.isSpeakingSubmitted) {
                    navController.navigate(NavRoutes.SPEAKING_RESULTS) {
                        popUpTo(NavRoutes.SPEAKING_PRACTICE) { inclusive = true }
                    }
                }
            }

            SpeakingPracticeScreen(
                uiState = practiceUiState,
                onSkipPrep = {
                    practiceViewModel.skipSpeakingPrep()
                },
                onNextQuestion = {
                    practiceViewModel.nextSpeakingQuestion()
                },
                onSubmitSpeaking = { audioFile, simulatedTranscript ->
                    practiceViewModel.submitSpeakingTask(context, audioFile, simulatedTranscript)
                },
                onBack = { navController.popBackStack() }
            )
        }

        composable(NavRoutes.SPEAKING_RESULTS) {
            SpeakingResultsScreen(
                attempt = practiceUiState.currentSpeakingAttempt,
                onReturnToHub = {
                    practiceViewModel.resetSpeakingTask()
                    navController.navigate(NavRoutes.PRACTICE_HUB) {
                        popUpTo(NavRoutes.PRACTICE_HUB) { inclusive = true }
                    }
                }
            )
        }

        composable(NavRoutes.VIDEO_LESSONS_LIST) {
            VideoLessonsListScreen(
                viewModel = videoLessonsViewModel,
                uiState = videoLessonsUiState,
                onSelectLesson = { _ ->
                    navController.navigate(NavRoutes.VIDEO_LESSON_PLAYER)
                },
                onBack = { navController.popBackStack() }
            )
        }

        composable(NavRoutes.VIDEO_LESSON_PLAYER) {
            VideoLessonPlayerScreen(
                lesson = videoLessonsUiState.currentPlayingLesson,
                viewModel = videoLessonsViewModel,
                uiState = videoLessonsUiState,
                currentUserId = currentUserId,
                isGuestMode = isGuestMode,
                onBack = { navController.popBackStack() }
            )
        }

        composable(NavRoutes.MOCK_EXAM_LIST) {
            MockExamListScreen(
                viewModel = mockExamViewModel,
                uiState = mockExamUiState,
                onStartExam = { _ ->
                    navController.navigate(NavRoutes.MOCK_EXAM_FLOW)
                },
                onViewResult = { _ ->
                    navController.navigate(NavRoutes.MOCK_EXAM_RESULTS)
                },
                onBack = { navController.popBackStack() }
            )
        }

        composable(NavRoutes.MOCK_EXAM_FLOW) {
            MockExamFlowScreen(
                viewModel = mockExamViewModel,
                uiState = mockExamUiState,
                onExamCompleted = {
                    navController.navigate(NavRoutes.MOCK_EXAM_RESULTS) {
                        popUpTo(NavRoutes.MOCK_EXAM_LIST)
                    }
                },
                onBack = { navController.popBackStack() }
            )
        }

        composable(NavRoutes.MOCK_EXAM_RESULTS) {
            val attempt = mockExamUiState.lastCompletedAttempt
                ?: mockExamUiState.userAttempts.firstOrNull { it.status == "COMPLETED" }
                ?: MockExamAttempt()

            MockExamResultsScreen(
                attempt = attempt,
                pastAttempts = mockExamUiState.userAttempts.filter { it.status == "COMPLETED" },
                onDone = {
                    navController.navigate(NavRoutes.MOCK_EXAM_LIST) {
                        popUpTo(NavRoutes.MOCK_EXAM_LIST) { inclusive = true }
                    }
                }
            )
        }

        composable(NavRoutes.CENTER_LOCATOR) {
            CenterLocatorScreen(
                viewModel = centerLocatorViewModel,
                uiState = centerLocatorUiState,
                onSelectCenter = { center ->
                    centerLocatorViewModel.selectCenter(center)
                    navController.navigate(NavRoutes.CENTER_DETAIL)
                },
                onNavigateToMyBookings = {
                    navController.navigate(NavRoutes.MY_CENTER_BOOKINGS)
                },
                onBack = { navController.popBackStack() }
            )
        }

        composable(NavRoutes.CENTER_DETAIL) {
            val selectedCenter = centerLocatorUiState.selectedCenter
                ?: centerLocatorUiState.allCenters.firstOrNull()
                ?: PartnerCenter()

            CenterDetailScreen(
                center = selectedCenter,
                ratingSummary = centerLocatorUiState.currentCenterRatings,
                isSubmittingRating = centerLocatorUiState.isSubmittingRating,
                ratingFeedbackMessage = centerLocatorUiState.ratingFeedbackMessage,
                isGuestMode = isGuestMode,
                onRequestSignIn = {
                    coroutineScope.launch {
                        userPreferencesRepository.setGuestMode(false)
                    }
                },
                onSubmitRating = { stars, reviewText ->
                    centerLocatorViewModel.submitCenterRating(
                        centerId = selectedCenter.id,
                        stars = stars,
                        reviewText = reviewText
                    )
                },
                onBookSlot = { slot, studentName, studentPhone ->
                    centerLocatorViewModel.initiateSSLCommerzPayment(
                        center = selectedCenter,
                        slot = slot,
                        studentName = studentName,
                        studentPhone = studentPhone
                    )
                },
                onBack = { navController.popBackStack() }
            )
        }

        composable(NavRoutes.MY_CENTER_BOOKINGS) {
            MyCenterBookingsScreen(
                bookings = centerLocatorUiState.userBookings,
                onBack = { navController.popBackStack() }
            )
        }

        composable(NavRoutes.RESOURCE_LIBRARY) {
            IeltsResourceLibraryScreen(
                onNavigateBack = { navController.popBackStack() },
                onNavigateToErd = { navController.navigate(NavRoutes.ERD_VIEWER) }
            )
        }

        composable(NavRoutes.STUDY_DESTINATIONS) {
            val viewModel: StudyDestinationsViewModel = viewModel(
                key = "study_destinations_$currentUserId",
                factory = SimpleViewModelFactory { StudyDestinationsViewModel(userPreferencesRepository) }
            )
            val uiState by viewModel.uiState.collectAsState()
            StudyDestinationsScreen(
                viewModel = viewModel,
                uiState = uiState,
                onNavigateBack = { navController.popBackStack() }
            )
        }

        composable(NavRoutes.STUDY_VAULT) {
            val vaultViewModel: StudyVaultViewModel = viewModel(
                key = "study_vault_$currentUserId",
                factory = SimpleViewModelFactory {
                    StudyVaultViewModel(
                        authRepository = authRepository,
                        firestoreRepository = firestoreRepository,
                        cloudStorageRepository = cloudStorageRepository,
                        userPreferencesRepository = userPreferencesRepository,
                        currentUserId = currentUserId,
                        isGuest = isGuestMode
                    )
                }
            )
            val vaultUiState by vaultViewModel.uiState.collectAsState()
            StudyVaultScreen(
                viewModel = vaultViewModel,
                uiState = vaultUiState,
                onRequestSignIn = {
                    coroutineScope.launch {
                        userPreferencesRepository.setGuestMode(false)
                    }
                },
                onBack = { navController.popBackStack() }
            )
        }

        composable(NavRoutes.ERD_VIEWER) {
            ErdViewerScreen(
                onNavigateBack = { navController.popBackStack() }
            )
        }
    }
}

// Simple ViewModel Factory helper
class SimpleViewModelFactory<T : androidx.lifecycle.ViewModel>(
    private val creator: () -> T
) : androidx.lifecycle.ViewModelProvider.Factory {
    @Suppress("UNCHECKED_CAST")
    override fun <VM : androidx.lifecycle.ViewModel> create(modelClass: Class<VM>): VM {
        return creator() as VM
    }
}
