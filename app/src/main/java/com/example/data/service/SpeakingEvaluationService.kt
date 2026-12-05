package com.example.data.service

import android.content.Context
import android.util.Log
import com.example.data.models.SpeakingAttempt
import com.example.data.models.SpeakingCriterionScore
import com.example.data.models.SpeakingTask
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
import java.io.File
import java.util.UUID
import kotlin.math.floor

private const val SPEAKING_TAG = "SpeakingEvalService"
private const val PRIMARY_TIMEOUT_MS = 25_000L
private const val FALLBACK_TIMEOUT_MS = 35_000L

class SpeakingEvaluationService {

    private val evaluationSchema = Schema.obj(
        properties = mapOf(
            "overallBand" to Schema.double(description = "Overall IELTS Speaking band score (0.0 to 9.0 in 0.5 increments)"),
            "transcription" to Schema.string(description = "Accurate verbatim transcription of the spoken response"),
            "generalFeedback" to Schema.string(description = "Concise overall examiner summary and key improvement recommendations"),
            "pronunciationAssessmentNote" to Schema.string(description = "Methodology note explaining direct multimodal audio vs transcript-based pronunciation assessment"),
            "criteria" to Schema.array(
                items = Schema.obj(
                    properties = mapOf(
                        "criterionName" to Schema.string(description = "IELTS Speaking criterion name"),
                        "score" to Schema.double(description = "Band score from 0.0 to 9.0 in 0.5 increments"),
                        "feedbackNote" to Schema.string(description = "Detailed feedback for this criterion")
                    )
                ),
                description = "All 4 official IELTS Speaking criteria scores"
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

    suspend fun evaluateSpeakingSubmission(
        context: Context,
        task: SpeakingTask,
        audioFile: File?,
        simulatedTranscript: String? = null
    ): SpeakingAttempt = withContext(Dispatchers.IO) {
        val hasAudio = audioFile != null && audioFile.exists() && audioFile.length() > 0L
        val hasTranscript = !simulatedTranscript.isNullOrBlank()

        if (!hasAudio && !hasTranscript) {
            throw IllegalStateException("No audio recording was captured. Grant microphone permission and record your spoken response.")
        }

        val questionSummary = when (task.partNumber) {
            1 -> task.part1Questions.joinToString(" | ")
            2 -> "${task.part2CueCard} (${task.part2Bullets.joinToString("; ")})"
            3 -> task.part3Questions.joinToString(" | ")
            else -> task.topic
        }

        val promptInstructions = buildString {
            appendLine("You are a senior IELTS Speaking Examiner. Evaluate the candidate's response using official IELTS Speaking band descriptors.")
            appendLine("Part: ${task.partNumber} | Title: ${task.title}")
            appendLine("Topic: ${task.topic}")
            appendLine("Questions / Cue Card: $questionSummary")
            appendLine()
            appendLine("Score each of these exact 4 criteria from 1.0 to 9.0 in 0.5 increments:")
            appendLine("1. Fluency and Coherence")
            appendLine("2. Lexical Resource")
            appendLine("3. Grammatical Range and Accuracy")
            appendLine("4. Pronunciation")
            appendLine()
            if (hasAudio) {
                appendLine("Listen directly to the attached audio recording, transcribe it verbatim in `transcription`, assess delivery/intonation directly for Pronunciation, and state in `pronunciationAssessmentNote` that direct multimodal audio evaluation was performed.")
            } else {
                appendLine("Candidate Transcript: $simulatedTranscript")
                appendLine("Return the transcript in `transcription` and note in `pronunciationAssessmentNote` that assessment is estimated from written transcript clarity.")
            }
        }

        val audioBytes = if (hasAudio && audioFile != null) {
            val maxBytes = 19 * 1024 * 1024
            if (audioFile.length() > maxBytes) {
                throw IllegalArgumentException("Recorded audio exceeds 19 MB limit.")
            }
            audioFile.readBytes()
        } else {
            null
        }

        val aiContent = content {
            if (audioBytes != null) {
                inlineData(audioBytes, "audio/3gpp")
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
            throw IllegalStateException("Examiner AI returned an empty speaking evaluation.")
        }

        val json = JSONObject(rawJson)
        val transcription = json.optString("transcription", simulatedTranscript.orEmpty())
        val generalFeedback = json.optString("generalFeedback", "Evaluation completed.")
        val pronunciationNote = json.optString(
            "pronunciationAssessmentNote",
            if (hasAudio) "Direct multimodal audio stream assessment completed."
            else "Transcript-based fluency and clarity estimate."
        )

        val criteriaArray = json.optJSONArray("criteria")
        val parsedCriteria = mutableListOf<SpeakingCriterionScore>()
        if (criteriaArray != null) {
            for (i in 0 until criteriaArray.length()) {
                val obj = criteriaArray.optJSONObject(i) ?: continue
                parsedCriteria.add(
                    SpeakingCriterionScore(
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

        SpeakingAttempt(
            id = "speak_${UUID.randomUUID().toString().take(8)}",
            taskId = task.id,
            taskTitle = task.title,
            partNumber = task.partNumber,
            audioFilePath = audioFile?.absolutePath,
            transcription = transcription,
            overallBand = roundHalfBand(rawOverall),
            criteriaScores = parsedCriteria,
            generalFeedback = generalFeedback,
            pronunciationAssessmentNote = pronunciationNote,
            instructorReview = null,
            timestamp = System.currentTimeMillis()
        )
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
            Log.w(SPEAKING_TAG, "Primary model timed out; falling back", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!isTransientAiFailure(e)) throw e
            Log.w(SPEAKING_TAG, "Primary model hit transient error; falling back", e)
        }
        return withTimeout(FALLBACK_TIMEOUT_MS) { block(fallbackModel) }
    }
}
