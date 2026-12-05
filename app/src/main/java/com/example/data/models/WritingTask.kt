package com.example.data.models

data class WritingTask(
    val id: String = "",
    val taskType: String = "Task 1",
    val title: String = "",
    val prompt: String = "",
    val imageUrl: String? = null,
    val difficultyLevel: String = "Medium",
    val targetWordCount: Int = 150,
    val recommendedTimeMinutes: Int = 20
)

data class WritingCriterionScore(
    val criterionName: String = "",
    val score: Double = 0.0,
    val feedbackNote: String = ""
)

data class WritingAttempt(
    val id: String = "",
    val taskId: String = "",
    val taskTitle: String = "",
    val taskType: String = "",
    val userId: String = "",
    val inputMethod: String = "TEXT",
    val answerText: String = "",
    val photoUri: String? = null,
    val overallBand: Double = 0.0,
    val criteriaScores: List<WritingCriterionScore> = emptyList(),
    val generalFeedback: String = "",
    val wordCount: Int = 0,
    val timeTakenSeconds: Long = 0L,
    val timestamp: Long = System.currentTimeMillis()
)
