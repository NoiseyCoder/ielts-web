package com.example.data.models

import com.google.firebase.firestore.IgnoreExtraProperties

@IgnoreExtraProperties
data class CloudUploadItem(
    val id: String = "",
    val userId: String = "",
    val fileName: String = "",
    val mimeType: String = "application/octet-stream",
    val sizeBytes: Long = 0L,
    val category: String = "STUDY_NOTES", // "STUDY_NOTES", "ESSAY_SCAN", "SPEAKING_AUDIO", "PROFILE_DOC"
    val downloadUrl: String = "",
    val storagePath: String = "",
    val createdAtMillis: Long = System.currentTimeMillis()
)
