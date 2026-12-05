package com.example.data.repository

import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException
import androidx.credentials.exceptions.GetCredentialUnsupportedException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.gms.common.api.ApiException

/**
 * Turns Google Sign-In failures into text the user can act on.
 *
 * Deliberately free of Android [android.content.Context] and logging so it can be
 * exercised by plain JVM unit tests.
 */
object GoogleAuthErrors {
  /** [ApiException.getStatusCode] for `DEVELOPER_ERROR`. */
  private const val DEVELOPER_ERROR_STATUS = 10

  private const val SHA1_MESSAGE =
    "Google Sign-In is misconfigured for this build: register this build's SHA-1 in Firebase and download google-services.json again."

  private const val PLAY_SERVICES_MESSAGE =
    "Update Google Play services to use Google Sign-In."

  private const val NO_ACCOUNT_MESSAGE =
    "No Google account is available on this device. Add one in Settings, or sign in with your phone number."

  private const val FALLBACK_MESSAGE = "Google Sign-In failed."

  /**
   * Play services reports an unregistered signing certificate as a *cancellation*
   * with an "Account reauth failed" message, so the exception type alone cannot
   * distinguish a misconfigured build from a user dismissing the sheet.
   */
  private val CONFIGURATION_HINTS = listOf(
    "UNREGISTERED_ON_API_CONSOLE",
    "not registered to use OAuth2",
    "Account reauth failed",
  )

  fun isConfigurationFailure(error: Throwable): Boolean {
    val text = buildString {
      append(error.message.orEmpty())
      append(' ')
      append(error.cause?.message.orEmpty())
    }
    return CONFIGURATION_HINTS.any { text.contains(it, ignoreCase = true) }
  }

  fun describe(error: Throwable): String = when {
    error is ApiException && error.statusCode == DEVELOPER_ERROR_STATUS -> SHA1_MESSAGE
    error is GetCredentialUnsupportedException -> PLAY_SERVICES_MESSAGE
    error is GetCredentialProviderConfigurationException -> SHA1_MESSAGE
    error is NoCredentialException -> NO_ACCOUNT_MESSAGE
    error is GetCredentialCancellationException && isConfigurationFailure(error) -> SHA1_MESSAGE
    else -> error.localizedMessage ?: FALLBACK_MESSAGE
  }
}
