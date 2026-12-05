package com.example.data.repository

import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.Status
import androidx.credentials.exceptions.GetCredentialCancellationException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GoogleAuthErrorsTest {
  @Test
  fun `api exception status 10 names the sha1 provisioning step`() {
    assertEquals(
      "Google Sign-In is misconfigured for this build: register this build's SHA-1 in Firebase and download google-services.json again.",
      GoogleAuthErrors.describe(ApiException(Status(10, "x"))),
    )
  }

  @Test
  fun `generic failure uses its localized message`() {
    assertEquals("boom", GoogleAuthErrors.describe(RuntimeException("boom")))
  }

  @Test
  fun `generic failure without a message uses the fallback`() {
    assertEquals("Google Sign-In failed.", GoogleAuthErrors.describe(RuntimeException()))
  }

  @Test
  fun `reauth cancellation is a configuration failure, not a dismissal`() {
    val error = GetCredentialCancellationException("Account reauth failed.")
    assertTrue(GoogleAuthErrors.isConfigurationFailure(error))
    assertEquals(
      "Google Sign-In is misconfigured for this build: register this build's SHA-1 in Firebase and download google-services.json again.",
      GoogleAuthErrors.describe(error),
    )
  }

  @Test
  fun `plain dismissal stays a cancellation`() {
    val error = GetCredentialCancellationException("User cancelled")
    assertFalse(GoogleAuthErrors.isConfigurationFailure(error))
    assertEquals("User cancelled", GoogleAuthErrors.describe(error))
  }
}
