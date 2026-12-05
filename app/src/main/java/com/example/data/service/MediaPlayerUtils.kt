package com.example.data.service

import android.content.Context
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import com.example.data.api.LocationMediaUtils
import com.example.data.models.VideoLesson

object MediaPlayerUtils {
    private const val BROWSER_USER_AGENT =
        "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36"

    private val BLOCKED_SAMPLE_HOSTS = listOf(
        "commondatastorage.googleapis.com/gtv-videos-bucket/sample"
    )

    @OptIn(UnstableApi::class)
    fun createResilientExoPlayer(context: Context): ExoPlayer {
        val httpFactory = DefaultHttpDataSource.Factory()
            .setUserAgent(BROWSER_USER_AGENT)
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(12_000)
            .setReadTimeoutMs(15_000)

        val dataSourceFactory = DefaultDataSource.Factory(context.applicationContext, httpFactory)
        return ExoPlayer.Builder(context)
            .setMediaSourceFactory(DefaultMediaSourceFactory(dataSourceFactory))
            .build()
    }

    fun isLegacyBlockedMediaUrl(url: String?): Boolean {
        if (url.isNullOrBlank()) return false
        val normalized = url.trim().lowercase()
        return BLOCKED_SAMPLE_HOSTS.any { normalized.contains(it) }
    }

    fun sanitizeLessonMedia(
        lesson: VideoLesson,
        fallbackLessons: List<VideoLesson>
    ): VideoLesson {
        val extractedYtId = lesson.youtubeVideoId
            ?: LocationMediaUtils.extractYouTubeVideoId(lesson.videoUrl)

        if (!extractedYtId.isNullOrBlank()) {
            return lesson.copy(
                youtubeVideoId = extractedYtId,
                sourceType = "YOUTUBE",
                thumbnailUrl = lesson.thumbnailUrl.ifBlank {
                    "https://i.ytimg.com/vi/$extractedYtId/hqdefault.jpg"
                }
            )
        }

        if (isLegacyBlockedMediaUrl(lesson.videoUrl) || lesson.videoUrl.isBlank()) {
            val replacement = fallbackLessons.find { it.id == lesson.id }
                ?: fallbackLessons.find {
                    it.skillCategory.equals(lesson.skillCategory, ignoreCase = true)
                }
                ?: fallbackLessons.firstOrNull()

            if (replacement != null) {
                return lesson.copy(
                    videoUrl = replacement.videoUrl,
                    youtubeVideoId = replacement.youtubeVideoId,
                    thumbnailUrl = replacement.thumbnailUrl.ifBlank { lesson.thumbnailUrl },
                    channelTitle = lesson.channelTitle.ifBlank { replacement.channelTitle },
                    sourceType = replacement.sourceType
                )
            }
        }

        return lesson
    }
}
