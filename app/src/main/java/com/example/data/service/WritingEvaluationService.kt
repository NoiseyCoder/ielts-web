package com.example.data.service

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Log
import com.example.data.models.WritingAttempt
import com.example.data.models.WritingCriterionScore
import com.example.data.models.WritingTask
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.QuotaExceededException
import com.google.firebase.ai.type.RequestTimeoutException
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.ServerException
import com.google.firebase.ai.type.ThinkingLevel
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import com.google.firebase.ai.type.thinkingConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import org.json.JSONObject
import java.util.UUID
import kotlin.math.floor

private const val WRITING_TAG = "WritingEvalService"
private const val PRIMARY_TIMEOUT_MS = 25_000L
private const val FALLBACK_TIMEOUT_MS = 35_000L

class WritingEvaluationService {

    private val evaluationSchema = Schema.obj(
        properties = mapOf(
            "overallBand" to Schema.double(description = "Overall IELTS Writing band score (0.0 to 9.0 in 0.5 increments)"),
            "transcribedText" to Schema.string(description = "Full text of the essay, transcribed from image if handwritten photo was provided"),
            "generalFeedback" to Schema.string(description = "Concise overall examiner summary and key improvement action"),
            "criteria" to Schema.array(
                items = Schema.obj(
                    properties = mapOf(
                        "criterionName" to Schema.string(description = "IELTS criterion name"),
                        "score" to Schema.double(description = "Band score from 0.0 to 9.0 in 0.5 increments"),
                        "feedbackNote" to Schema.string(description = "Specific feedback and examples for this criterion")
                    )
                ),
                description = "All 4 official IELTS Writing criteria scores"
            )
        )
    )

    private fun buildConfig(level: ThinkingLevel) = generationConfig {
        responseMimeType = "application/json"
        responseSchema = evaluationSchema
        maxOutputTokens = 4096
        thinkingConfig = thinkingConfig {
            thinkingLevel = level
        }
    }

    private val primaryModel: GenerativeModel by lazy {
        Firebase.ai.generativeModel(
            modelName = "gemini-4-hydrogen",
            generationConfig = buildConfig(ThinkingLevel.LOW)
        )
    }

    private val fallbackModel: GenerativeModel by lazy {
        Firebase.ai.generativeModel(
            modelName = "gemini-3.5-flash-lite",
            generationConfig = buildConfig(ThinkingLevel.MINIMAL)
        )
    }

    suspend fun evaluateWritingSubmission(
        context: Context,
        task: WritingTask,
        inputMethod: String,
        userText: String,
        photoUri: Uri?,
        timeTakenSeconds: Long
    ): WritingAttempt = withContext(Dispatchers.IO) {
        val isPhoto = inputMethod == "PHOTO_SCAN" && photoUri != null
        val trimmedText = userText.trim()

        if (!isPhoto && trimmedText.isBlank()) {
            throw IllegalArgumentException("Please write your essay response or upload a photo before submitting.")
        }

        val bitmap: Bitmap? = if (isPhoto && photoUri != null) {
            decodeScaledBitmap(context, photoUri)
                ?: throw IllegalArgumentException("Unable to read the selected handwritten essay image.")
        } else {
            null
        }

        val criterionOneName = if (task.taskType.contains("1", ignoreCase = true)) {
            "Task Achievement"
        } else {
            "Task Response"
        }

        val promptInstructions = buildString {
            appendLine("You are a senior IELTS Writing Examiner. Evaluate the candidate submission strictly against official IELTS Writing band descriptors.")
            appendLine("Task Type: ${task.taskType} (Target word count: ${task.targetWordCount}+ words)")
            appendLine("Task Title: ${task.title}")
            appendLine("Task Prompt: ${task.prompt}")
            appendLine()
            appendLine("Score each of these exact 4 criteria from 1.0 to 9.0 in 0.5 increments:")
            appendLine("1. $criterionOneName")
            appendLine("2. Coherence and Cohesion")
            appendLine("3. Lexical Resource")
            appendLine("4. Grammatical Range and Accuracy")
            appendLine()
            if (isPhoto) {
                appendLine("The candidate submitted a handwritten essay image. First accurately transcribe the handwritten essay into `transcribedText`, then grade the content.")
            } else {
                appendLine("Candidate Essay:")
                appendLine(trimmedText)
            }
        }

        val aiContent = content {
            if (bitmap != null) {
                image(bitmap)
            }
            text(promptInstructions)
        }

        val rawJson = runWithFallback { model ->
            val buffer = StringBuilder()
            model.generateContentStream(aiContent).collect { chunk ->
                buffer.append(chunk.text.orEmpty())
            }
            buffer.toString()
        }

        if (rawJson.isBlank()) {
            throw IllegalStateException("Examiner AI returned an empty response.")
        }

        val json = JSONObject(rawJson)
        val transcribed = json.optString("transcribedText", "").ifBlank { trimmedText }
        val wordCount = if (transcribed.isBlank()) 0 else transcribed.trim().split("\\s+".toRegex()).size
        val generalFeedback = json.optString("generalFeedback", "Evaluation completed.")

        val criteriaArray = json.optJSONArray("criteria")
        val parsedCriteria = mutableListOf<WritingCriterionScore>()
        if (criteriaArray != null) {
            for (i in 0 until criteriaArray.length()) {
                val obj = criteriaArray.optJSONObject(i) ?: continue
                parsedCriteria.add(
                    WritingCriterionScore(
                        criterionName = obj.optString("criterionName", "Criterion ${i + 1}"),
                        score = roundHalfBand(obj.optDouble("score", 6.0)),
                        feedbackNote = obj.optString("feedbackNote", "")
                    )
                )
            }
        }

        val rawOverall = json.optDouble(
            "overallBand",
            if (parsedCriteria.isNotEmpty()) parsedCriteria.map { it.score }.average() else 6.0
        )

        WritingAttempt(
            id = "write_${UUID.randomUUID().toString().take(8)}",
            taskId = task.id,
            taskTitle = task.title,
            taskType = task.taskType,
            inputMethod = inputMethod,
            answerText = transcribed,
            photoUri = photoUri?.toString(),
            overallBand = roundHalfBand(rawOverall),
            criteriaScores = parsedCriteria,
            generalFeedback = generalFeedback,
            wordCount = wordCount,
            timeTakenSeconds = timeTakenSeconds,
            timestamp = System.currentTimeMillis()
        )
    }

    private fun decodeScaledBitmap(context: Context, uri: Uri): Bitmap? {
        return try {
            val boundsOptions = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            context.contentResolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream, null, boundsOptions)
            }
            val maxDim = 1600
            var sampleSize = 1
            while ((boundsOptions.outWidth / sampleSize) > maxDim || (boundsOptions.outHeight / sampleSize) > maxDim) {
                sampleSize *= 2
            }
            val decodeOptions = BitmapFactory.Options().apply { inSampleSize = sampleSize }
            context.contentResolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream, null, decodeOptions)
            }
        } catch (e: Exception) {
            Log.e(WRITING_TAG, "Failed to decode photo bitmap", e)
            null
        }
    }

    private fun roundHalfBand(value: Double): Double {
        return (floor(value * 2.0 + 0.5) / 2.0).coerceIn(0.0, 9.0)
    }

    private fun isTransientAiFailure(e: Exception): Boolean {
        if (e is RequestTimeoutException || e is QuotaExceededException) return true
        if (e is ServerException) {
            val msg = e.message.orEmpty().lowercase()
            if ("app check" in msg || Regex("\\b(?:400|401|403)\\b").containsMatchIn(msg)) return false
            return Regex("\\b(?:429|503|504)\\b").containsMatchIn(msg) ||
                listOf("unavailable", "overloaded", "high demand", "quota", "rate limit", "deadline exceeded")
                    .any { it in msg }
        }
        return false
    }

    private suspend fun <T> runWithFallback(block: suspend (GenerativeModel) -> T): T {
        try {
            return withTimeout(PRIMARY_TIMEOUT_MS) { block(primaryModel) }
        } catch (e: TimeoutCancellationException) {
            currentCoroutineContext().ensureActive()
            Log.w(WRITING_TAG, "Primary model timed out; falling back", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!isTransientAiFailure(e)) throw e
            Log.w(WRITING_TAG, "Primary model hit transient error; falling back", e)
        }
        return withTimeout(FALLBACK_TIMEOUT_MS) { block(fallbackModel) }
    }
}
