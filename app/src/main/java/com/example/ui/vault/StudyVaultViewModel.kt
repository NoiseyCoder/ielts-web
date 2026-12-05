package com.example.ui.vault

import android.content.Context
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.api.LocationMediaUtils
import com.example.data.models.CloudUploadItem
import com.example.data.models.UserProfile
import com.example.data.repository.AuthAccountSummary
import com.example.data.repository.AuthRepository
import com.example.data.repository.CloudStorageRepository
import com.example.data.repository.FirestoreRepository
import com.example.data.repository.FirestoreRepository.UsernameAvailabilityState
import com.example.data.repository.UserPreferencesRepository
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class StudyVaultUiState(
    val isGuest: Boolean = false,
    val accountSummary: AuthAccountSummary = AuthAccountSummary(),
    val currentUsername: String = "",
    val usernameInput: String = "",
    val displayNameInput: String = "",
    val emailInput: String = "",
    val usernameAvailability: UsernameAvailabilityState = UsernameAvailabilityState.Empty,
    val isSavingUsername: Boolean = false,
    val isSendingEmailVerification: Boolean = false,
    val isRefreshingVerification: Boolean = false,
    val selectedUploadCategory: String = "STUDY_NOTES",
    val isUploadingFile: Boolean = false,
    val uploads: List<CloudUploadItem> = emptyList(),
    val statusMessage: String? = null,
    val errorMessage: String? = null
)

class StudyVaultViewModel(
    private val authRepository: AuthRepository,
    private val firestoreRepository: FirestoreRepository,
    private val cloudStorageRepository: CloudStorageRepository,
    private val userPreferencesRepository: UserPreferencesRepository,
    private val currentUserId: String,
    private val isGuest: Boolean
) : ViewModel() {

    private val _uiState = MutableStateFlow(
        StudyVaultUiState(
            isGuest = isGuest,
            accountSummary = authRepository.getAuthAccountSummary()
        )
    )
    val uiState: StateFlow<StudyVaultUiState> = _uiState.asStateFlow()

    private var usernameCheckJob: Job? = null

    init {
        viewModelScope.launch {
            val profile = userPreferencesRepository.userProfileFlow.first()
            val summary = authRepository.getAuthAccountSummary()
            _uiState.update {
                it.copy(
                    accountSummary = summary,
                    currentUsername = profile.username,
                    usernameInput = profile.username,
                    displayNameInput = profile.displayName.ifBlank { summary.displayName.orEmpty() },
                    emailInput = summary.email?.ifBlank { profile.email } ?: profile.email,
                    usernameAvailability = if (profile.username.isNotBlank()) {
                        UsernameAvailabilityState.Available
                    } else {
                        UsernameAvailabilityState.Empty
                    }
                )
            }
        }

        viewModelScope.launch {
            cloudStorageRepository.observeUserUploads(currentUserId).collect { list ->
                _uiState.update { it.copy(uploads = list) }
            }
        }
    }

    fun onUsernameChanged(raw: String) {
        val normalized = LocationMediaUtils.normalizeUsername(raw)
        _uiState.update {
            it.copy(
                usernameInput = normalized,
                statusMessage = null,
                errorMessage = null,
                usernameAvailability = when {
                    normalized.isEmpty() -> UsernameAvailabilityState.Empty
                    !LocationMediaUtils.isValidUsername(normalized) -> UsernameAvailabilityState.InvalidFormat
                    else -> UsernameAvailabilityState.Checking
                }
            )
        }
        usernameCheckJob?.cancel()
        if (normalized.isNotEmpty() && LocationMediaUtils.isValidUsername(normalized)) {
            usernameCheckJob = viewModelScope.launch {
                delay(300L)
                val result = firestoreRepository.checkUsernameAvailability(normalized, currentUserId)
                if (_uiState.value.usernameInput == normalized) {
                    _uiState.update { it.copy(usernameAvailability = result) }
                }
            }
        }
    }

    fun onDisplayNameChanged(value: String) {
        _uiState.update { it.copy(displayNameInput = value) }
    }

    fun claimUsernameAndSaveProfile() {
        val state = _uiState.value
        val candidate = LocationMediaUtils.normalizeUsername(state.usernameInput)
        if (!LocationMediaUtils.isValidUsername(candidate)) {
            _uiState.update {
                it.copy(errorMessage = "Username must be 3–24 lowercase letters, digits, or underscores.")
            }
            return
        }

        viewModelScope.launch {
            _uiState.update { it.copy(isSavingUsername = true, errorMessage = null, statusMessage = null) }
            val result = firestoreRepository.claimUsernameAtomic(
                rawUsername = candidate,
                previousUsername = state.currentUsername
            )
            result.fold(
                onSuccess = { claimed ->
                    val existingProfile = userPreferencesRepository.userProfileFlow.first()
                    val updated = existingProfile.copy(
                        username = claimed,
                        displayName = state.displayNameInput.trim().ifBlank { existingProfile.displayName }
                    )
                    userPreferencesRepository.saveUserProfile(updated)
                    firestoreRepository.saveUserProfile(updated)
                    _uiState.update {
                        it.copy(
                            isSavingUsername = false,
                            currentUsername = claimed,
                            usernameInput = claimed,
                            usernameAvailability = UsernameAvailabilityState.Available,
                            statusMessage = "Unique handle @$claimed claimed and saved."
                        )
                    }
                },
                onFailure = { err ->
                    _uiState.update {
                        it.copy(
                            isSavingUsername = false,
                            errorMessage = err.localizedMessage ?: "Failed to claim username"
                        )
                    }
                }
            )
        }
    }

    fun onEmailChanged(email: String) {
        _uiState.update { it.copy(emailInput = email, errorMessage = null, statusMessage = null) }
    }

    fun sendEmailVerification() {
        val email = _uiState.value.emailInput.trim()
        viewModelScope.launch {
            _uiState.update { it.copy(isSendingEmailVerification = true, errorMessage = null, statusMessage = null) }
            val result = authRepository.sendOrUpdateEmailVerification(email)
            result.fold(
                onSuccess = { msg ->
                    val profile = userPreferencesRepository.userProfileFlow.first()
                    val updated = profile.copy(email = email)
                    userPreferencesRepository.saveUserProfile(updated)
                    firestoreRepository.saveUserProfile(updated)
                    _uiState.update {
                        it.copy(
                            isSendingEmailVerification = false,
                            accountSummary = authRepository.getAuthAccountSummary(),
                            statusMessage = msg
                        )
                    }
                },
                onFailure = { err ->
                    _uiState.update {
                        it.copy(
                            isSendingEmailVerification = false,
                            errorMessage = err.localizedMessage ?: "Failed to send verification email"
                        )
                    }
                }
            )
        }
    }

    fun refreshVerificationStatus() {
        viewModelScope.launch {
            _uiState.update { it.copy(isRefreshingVerification = true, errorMessage = null) }
            val result = authRepository.refreshAuthAccountStatus()
            result.fold(
                onSuccess = { summary ->
                    val profile = userPreferencesRepository.userProfileFlow.first()
                    val updated = profile.copy(
                        email = summary.email ?: profile.email,
                        emailVerified = summary.isEmailVerified
                    )
                    userPreferencesRepository.saveUserProfile(updated)
                    firestoreRepository.saveUserProfile(updated)
                    _uiState.update {
                        it.copy(
                            isRefreshingVerification = false,
                            accountSummary = summary,
                            emailInput = summary.email ?: it.emailInput,
                            statusMessage = if (summary.isEmailVerified) {
                                "Email ${summary.email} verified ✓"
                            } else {
                                "Checked status: email verification still pending."
                            }
                        )
                    }
                },
                onFailure = { err ->
                    _uiState.update {
                        it.copy(
                            isRefreshingVerification = false,
                            errorMessage = err.localizedMessage ?: "Unable to refresh account status"
                        )
                    }
                }
            )
        }
    }

    fun setUploadCategory(category: String) {
        _uiState.update { it.copy(selectedUploadCategory = category) }
    }

    fun uploadFile(context: Context, uri: Uri) {
        viewModelScope.launch {
            _uiState.update { it.copy(isUploadingFile = true, errorMessage = null, statusMessage = null) }
            val result = cloudStorageRepository.uploadStudyFile(
                context = context,
                uri = uri,
                category = _uiState.value.selectedUploadCategory
            )
            result.fold(
                onSuccess = { item ->
                    _uiState.update {
                        it.copy(
                            isUploadingFile = false,
                            statusMessage = "Uploaded \"${item.fileName}\" to Firebase Cloud Storage ✓"
                        )
                    }
                },
                onFailure = { err ->
                    _uiState.update {
                        it.copy(
                            isUploadingFile = false,
                            errorMessage = err.localizedMessage ?: "Cloud upload failed"
                        )
                    }
                }
            )
        }
    }

    fun deleteUpload(item: CloudUploadItem) {
        viewModelScope.launch {
            val result = cloudStorageRepository.deleteUpload(item)
            result.fold(
                onSuccess = {
                    _uiState.update { it.copy(statusMessage = "Removed \"${item.fileName}\" from Cloud Vault.") }
                },
                onFailure = { err ->
                    _uiState.update { it.copy(errorMessage = err.localizedMessage ?: "Delete failed") }
                }
            )
        }
    }

    fun clearBanner() {
        _uiState.update { it.copy(statusMessage = null, errorMessage = null) }
    }
}
