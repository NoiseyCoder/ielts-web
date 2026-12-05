package com.example.data.repository

import android.app.Activity
import android.content.Context
import android.util.Log
import android.util.Patterns
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.example.R
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential.Companion.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
import com.google.firebase.Firebase
import com.google.firebase.FirebaseException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.PhoneAuthCredential
import com.google.firebase.auth.PhoneAuthOptions
import com.google.firebase.auth.PhoneAuthProvider
import com.google.firebase.auth.auth
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.util.concurrent.TimeUnit

sealed class PhoneAuthState {
    object Idle : PhoneAuthState()
    object CodeSent : PhoneAuthState()
    data class AutoVerified(val user: FirebaseUser) : PhoneAuthState()
    data class Error(val message: String) : PhoneAuthState()
}

data class AuthAccountSummary(
    val uid: String? = null,
    val phoneNumber: String? = null,
    val email: String? = null,
    val displayName: String? = null,
    val isEmailVerified: Boolean = false,
    val isPhoneVerified: Boolean = false
)

class AuthRepository(
    private val auth: FirebaseAuth = Firebase.auth
) {
    var verificationId: String? = null
        private set

    val currentUser: FirebaseUser?
        get() = auth.currentUser

    val currentUserId: String?
        get() = auth.currentUser?.uid

    val currentUserPhone: String?
        get() = auth.currentUser?.phoneNumber

    val isUserSignedIn: Boolean
        get() = auth.currentUser != null

    fun getAuthAccountSummary(): AuthAccountSummary {
        val user = auth.currentUser
        return AuthAccountSummary(
            uid = user?.uid,
            phoneNumber = user?.phoneNumber,
            email = user?.email,
            displayName = user?.displayName,
            isEmailVerified = user?.isEmailVerified == true,
            isPhoneVerified = !user?.phoneNumber.isNullOrBlank()
        )
    }

    suspend fun refreshAuthAccountStatus(): Result<AuthAccountSummary> {
        val user = auth.currentUser
            ?: return Result.failure(IllegalStateException("Sign in first to check verification status."))
        return try {
            user.reload().await()
            Result.success(getAuthAccountSummary())
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun sendOrUpdateEmailVerification(emailInput: String): Result<String> {
        val user = auth.currentUser
            ?: return Result.failure(IllegalStateException("Sign in with Google or Phone before verifying an email."))
        val trimmed = emailInput.trim()
        if (!Patterns.EMAIL_ADDRESS.matcher(trimmed).matches()) {
            return Result.failure(IllegalArgumentException("Please enter a valid email address."))
        }
        return try {
            val currentEmail = user.email.orEmpty()
            if (currentEmail.equals(trimmed, ignoreCase = true)) {
                if (user.isEmailVerified) {
                    Result.success("$trimmed is already verified.")
                } else {
                    user.sendEmailVerification().await()
                    Result.success("Verification email sent to $trimmed. Open the link in your inbox, then tap Refresh Status.")
                }
            } else {
                user.verifyBeforeUpdateEmail(trimmed).await()
                Result.success("Verification link sent to $trimmed. Confirm the email link, then tap Refresh Status.")
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    fun authStateFlow(): Flow<FirebaseUser?> = callbackFlow {
        val listener = FirebaseAuth.AuthStateListener { firebaseAuth ->
            trySend(firebaseAuth.currentUser)
        }
        auth.addAuthStateListener(listener)
        awaitClose { auth.removeAuthStateListener(listener) }
    }

    suspend fun attemptAutoSignIn(context: Context): Result<FirebaseUser?> {
        auth.currentUser?.let { return Result.success(it) }
        val clientId = try {
            context.getString(R.string.default_web_client_id)
        } catch (e: Exception) {
            return Result.failure(IllegalStateException("default_web_client_id not configured", e))
        }

        val credentialManager = CredentialManager.create(context)
        val googleIdOption = GetGoogleIdOption.Builder()
            .setFilterByAuthorizedAccounts(false)
            .setServerClientId(clientId)
            .setAutoSelectEnabled(true)
            .build()
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(googleIdOption)
            .build()

        return try {
            val result = credentialManager.getCredential(context, request)
            val credential = result.credential
            if (credential is CustomCredential && credential.type == TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                val googleIdToken = GoogleIdTokenCredential.createFrom(credential.data).idToken
                val authCredential = GoogleAuthProvider.getCredential(googleIdToken, null)
                val authResult = auth.signInWithCredential(authCredential).await()
                Result.success(authResult.user)
            } else {
                Result.success(null)
            }
        } catch (e: GetCredentialCancellationException) {
            if (GoogleAuthErrors.isConfigurationFailure(e)) {
                Log.w(TAG, "Silent Google Sign-In misconfigured: ${e.message}", e)
                Result.failure(e)
            } else {
                Log.d(TAG, "Silent Google Sign-In cancelled or dismissed: ${e.message}")
                Result.success(null)
            }
        } catch (e: NoCredentialException) {
            Log.d(TAG, "No authorized Google account for silent sign-in: ${e.message}")
            Result.success(null)
        } catch (e: Exception) {
            Log.w(TAG, "Silent Google Sign-In failed", e)
            Result.failure(e)
        }
    }

    suspend fun signInWithGoogleInteractive(activity: Activity): Result<FirebaseUser?> {
        val clientId = try {
            activity.getString(R.string.default_web_client_id)
        } catch (e: Exception) {
            return Result.failure(
                IllegalStateException("Google Sign-In configuration missing: default_web_client_id not found", e)
            )
        }

        val credentialManager = CredentialManager.create(activity)
        val signInOption = GetSignInWithGoogleOption.Builder(serverClientId = clientId).build()
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(signInOption)
            .build()

        return try {
            val result = credentialManager.getCredential(activity, request)
            val credential = result.credential
            if (credential is CustomCredential && credential.type == TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                val googleIdToken = GoogleIdTokenCredential.createFrom(credential.data).idToken
                val authCredential = GoogleAuthProvider.getCredential(googleIdToken, null)
                val authResult = auth.signInWithCredential(authCredential).await()
                val signedInUser = authResult.user
                    ?: return Result.failure(IllegalStateException("Firebase returned null user after Google Sign-In"))
                Result.success(signedInUser)
            } else {
                Result.failure(IllegalStateException("Unexpected credential type received"))
            }
        } catch (e: GetCredentialCancellationException) {
            if (GoogleAuthErrors.isConfigurationFailure(e)) {
                Log.e(TAG, "Google Sign-In misconfigured: ${GoogleAuthErrors.describe(e)}", e)
                Result.failure(e)
            } else {
                Log.w(TAG, "Google Sign-In flow cancelled or dismissed: ${e.message}", e)
                Result.success(null)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Google Sign-In failed: ${GoogleAuthErrors.describe(e)}", e)
            Result.failure(e)
        }
    }

    fun sendOtpCode(activity: Activity, phoneNumber: String): Flow<PhoneAuthState> = callbackFlow {
        trySend(PhoneAuthState.Idle)

        val callbacks = object : PhoneAuthProvider.OnVerificationStateChangedCallbacks() {
            override fun onVerificationCompleted(credential: PhoneAuthCredential) {
                auth.signInWithCredential(credential)
                    .addOnCompleteListener { task ->
                        val user = task.result?.user
                        if (task.isSuccessful && user != null) {
                            trySend(PhoneAuthState.AutoVerified(user))
                        } else {
                            trySend(
                                PhoneAuthState.Error(
                                    task.exception?.localizedMessage ?: "Automatic verification failed."
                                )
                            )
                        }
                    }
            }

            override fun onVerificationFailed(e: FirebaseException) {
                Log.w(TAG, "Phone verification failed: ${e.message}", e)
                trySend(
                    PhoneAuthState.Error(
                        e.localizedMessage ?: "Phone verification failed. Try Google Sign-In above."
                    )
                )
            }

            override fun onCodeSent(
                verId: String,
                token: PhoneAuthProvider.ForceResendingToken
            ) {
                verificationId = verId
                trySend(PhoneAuthState.CodeSent)
            }
        }

        try {
            val options = PhoneAuthOptions.newBuilder(auth)
                .setPhoneNumber(phoneNumber)
                .setTimeout(60L, TimeUnit.SECONDS)
                .setActivity(activity)
                .setCallbacks(callbacks)
                .build()

            PhoneAuthProvider.verifyPhoneNumber(options)
        } catch (e: Exception) {
            trySend(PhoneAuthState.Error(e.localizedMessage ?: "Unable to start phone verification."))
        }

        awaitClose { }
    }

    fun verifyOtpCode(otpCode: String, onResult: (Boolean, String?) -> Unit) {
        val verId = verificationId
        if (verId.isNullOrBlank()) {
            onResult(false, "Verification session expired. Please request a new OTP.")
            return
        }

        try {
            val credential = PhoneAuthProvider.getCredential(verId, otpCode)
            auth.signInWithCredential(credential)
                .addOnCompleteListener { task ->
                    if (task.isSuccessful && auth.currentUser != null) {
                        onResult(true, null)
                    } else {
                        onResult(false, task.exception?.localizedMessage ?: "Invalid OTP code.")
                    }
                }
        } catch (e: Exception) {
            onResult(false, e.localizedMessage ?: "OTP verification failed.")
        }
    }

    suspend fun signOut(context: Context) {
        withContext(NonCancellable) {
            try {
                CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest())
            } catch (e: Exception) {
                Log.w(TAG, "Failed to clear credential state: ${e.message}")
            } finally {
                auth.signOut()
            }
        }
    }

    private companion object {
        const val TAG = "Auth"
    }
}
