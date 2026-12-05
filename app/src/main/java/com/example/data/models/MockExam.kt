package com.example.data.models

import kotlin.math.floor

data class MockExam(
    val id: String = "",
    val title: String = "",
    val examType: String = "WEEKLY",
    val difficultyLevel: String = "Standard",
    val startDate: String = "",
    val endDate: String = "",
    val listeningTestId: String = "",
    val readingTestId: String = "",
    val writingTaskId: String = "",
    val speakingTaskId: String = "",
    val totalDurationMinutes: Int = 160
)

data class MockExamAttempt(
    val attemptId: String = "",
    val mockExamId: String = "",
    val userId: String = "",
    val examTitle: String = "",
    val examType: String = "WEEKLY",
    val startTimeMillis: Long = 0L,
    val endTimeMillis: Long = 0L,
    val status: String = "IN_PROGRESS",
    val currentSection: String = "LISTENING",
    val listeningBand: Double = 0.0,
    val readingBand: Double = 0.0,
    val writingBand: Double = 0.0,
    val speakingBand: Double = 0.0,
    val overallBand: Double = 0.0,
    val listeningAnswersJson: String = "",
    val readingAnswersJson: String = "",
    val writingEssayText: String = "",
    val speakingAudioUri: String = "",
    val officialTimeUpTimeMillis: Long = 0L,
    val actualSubmissionTimeMillis: Long = 0L
)

object IeltsScoreCalculator {
    fun calculateOverallBand(
        listening: Double,
        reading: Double,
        writing: Double,
        speaking: Double
    ): Double {
        val avg = (listening + reading + writing + speaking) / 4.0
        // Official IELTS half-band rounding: nearest 0.5, rounding .25 up to .5 and .75 up to next whole band
        return (floor(avg * 2.0 + 0.5) / 2.0).coerceIn(0.0, 9.0)
    }
}
