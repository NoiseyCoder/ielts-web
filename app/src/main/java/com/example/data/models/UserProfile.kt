package com.example.data.models

import com.google.firebase.firestore.Exclude
import com.google.firebase.firestore.IgnoreExtraProperties

@IgnoreExtraProperties
data class UserProfile(
    val phone: String = "",
    val username: String = "",
    val displayName: String = "",
    val email: String = "",
    val emailVerified: Boolean = false,
    val targetBand: Double = 7.0,
    val testDate: String = "In 3 Months",
    val listeningBand: Double = 6.0,
    val readingBand: Double = 6.0,
    val writingBand: Double = 5.5,
    val speakingBand: Double = 5.5,
    val isOnboardingCompleted: Boolean = false
) {
    @get:Exclude
    val overallStartingBand: Double
        get() = ((listeningBand + readingBand + writingBand + speakingBand) / 4.0 * 2).toInt() / 2.0
}
