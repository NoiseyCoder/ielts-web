package com.example.data.service

import android.content.Context
import android.os.StatFs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.TimeUnit

sealed class DownloadResult {
    data class Progress(val percent: Int) : DownloadResult()
    data class Success(val localFile: File) : DownloadResult()
    data class Error(val message: String) : DownloadResult()
}

class LessonDownloader(private val context: Context) {

    private val videoDir: File by lazy {
        File(context.filesDir, "video_lessons").apply {
            if (!exists()) mkdirs()
        }
    }

    private val okHttpClient: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .connectTimeout(30, TimeUnit.SECONDS)
            .readTimeout(60, TimeUnit.SECONDS)
            .build()
    }

    fun getDownloadedFile(lessonId: String): File? {
        if (lessonId.isBlank()) return null
        val file = File(videoDir, "$lessonId.mp4")
        return if (file.exists() && file.length() > 0L) file else null
    }

    fun deleteDownloadedFile(lessonId: String): Boolean {
        if (lessonId.isBlank()) return false
        val file = File(videoDir, "$lessonId.mp4")
        return if (file.exists()) file.delete() else false
    }

    fun downloadVideo(lessonId: String, videoUrl: String): Flow<DownloadResult> = flow {
        if (lessonId.isBlank() || videoUrl.isBlank()) {
            emit(DownloadResult.Error("Invalid lesson download URL."))
            return@flow
        }

        val statFs = StatFs(context.filesDir.absolutePath)
        val availableBytes = statFs.availableBytes
        val minRequiredBytes = 15L * 1024L * 1024L
        if (availableBytes < minRequiredBytes) {
            emit(DownloadResult.Error("Insufficient storage space. At least 15 MB free space required."))
            return@flow
        }

        val targetFile = File(videoDir, "$lessonId.mp4")
        val tempFile = File(videoDir, "$lessonId.mp4.tmp")

        try {
            val request = Request.Builder().url(videoUrl).build()
            okHttpClient.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    emit(DownloadResult.Error("Download failed with HTTP ${response.code}"))
                    return@flow
                }

                val body = response.body
                if (body == null) {
                    emit(DownloadResult.Error("Empty video stream received."))
                    return@flow
                }

                val contentLength = body.contentLength()
                var totalBytesRead = 0L
                var lastReportedPercent = -1

                body.byteStream().use { input ->
                    FileOutputStream(tempFile).use { output ->
                        val buffer = ByteArray(8192)
                        while (true) {
                            val bytesRead = input.read(buffer)
                            if (bytesRead == -1) break
                            output.write(buffer, 0, bytesRead)
                            totalBytesRead += bytesRead

                            if (contentLength > 0L) {
                                val percent = ((totalBytesRead * 100L) / contentLength).toInt().coerceIn(0, 100)
                                if (percent != lastReportedPercent) {
                                    lastReportedPercent = percent
                                    emit(DownloadResult.Progress(percent))
                                }
                            } else if (lastReportedPercent < 0) {
                                lastReportedPercent = 10
                                emit(DownloadResult.Progress(10))
                            }
                        }
                        output.flush()
                    }
                }
            }

            if (targetFile.exists()) {
                targetFile.delete()
            }
            if (!tempFile.renameTo(targetFile)) {
                tempFile.copyTo(targetFile, overwrite = true)
                tempFile.delete()
            }

            emit(DownloadResult.Success(targetFile))
        } catch (e: Exception) {
            if (tempFile.exists()) tempFile.delete()
            emit(DownloadResult.Error(e.localizedMessage ?: "Failed to download lesson video."))
        }
    }.flowOn(Dispatchers.IO)
}
