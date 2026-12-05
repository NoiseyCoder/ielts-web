package com.example.data.repository

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import com.example.data.models.CloudUploadItem
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.google.firebase.storage.FirebaseStorage
import com.google.firebase.storage.StorageException
import com.google.firebase.storage.storage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.util.UUID

class CloudStorageRepository(
    private val db: FirebaseFirestore,
    private val storage: FirebaseStorage = Firebase.storage,
    private val auth: FirebaseAuth = Firebase.auth,
    private val isGuestMode: Boolean = false
) {
    companion object {
        private const val MAX_FILE_SIZE_BYTES = 15L * 1024L * 1024L // 15 MB
    }

    fun observeUserUploads(userId: String): Flow<List<CloudUploadItem>> = callbackFlow {
        if (isGuestMode || userId.isBlank() || userId == "guest_local") {
            trySend(emptyList())
            awaitClose { }
            return@callbackFlow
        }

        val registration = db.collection("users")
            .document(userId)
            .collection("uploads")
            .orderBy("createdAtMillis", Query.Direction.DESCENDING)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    handleFirestoreError(error, OperationType.LIST, "users/$userId/uploads", auth)
                    return@addSnapshotListener
                }
                val items = snapshot?.documents?.mapNotNull { doc ->
                    try {
                        CloudUploadItem(
                            id = doc.getString("id") ?: doc.id,
                            userId = doc.getString("userId") ?: userId,
                            fileName = doc.getString("fileName") ?: "file",
                            mimeType = doc.getString("mimeType") ?: "application/octet-stream",
                            sizeBytes = doc.getLong("sizeBytes") ?: 0L,
                            category = doc.getString("category") ?: "STUDY_NOTES",
                            downloadUrl = doc.getString("downloadUrl") ?: "",
                            storagePath = doc.getString("storagePath") ?: "",
                            createdAtMillis = doc.getLong("createdAtMillis") ?: 0L
                        )
                    } catch (_: Exception) {
                        null
                    }
                } ?: emptyList()
                trySend(items)
            }

        awaitClose { registration.remove() }
    }

    suspend fun uploadStudyFile(
        context: Context,
        uri: Uri,
        category: String = "STUDY_NOTES"
    ): Result<CloudUploadItem> = withContext(Dispatchers.IO) {
        if (isGuestMode) {
            return@withContext Result.failure(
                IllegalStateException("Sign in with Google or Phone to upload files to Firebase Cloud Storage.")
            )
        }
        val userId = auth.currentUser?.uid
            ?: return@withContext Result.failure(IllegalStateException("Authentication required to upload files."))

        val metadata = queryFileMetadata(context, uri)
        if (metadata.sizeBytes > MAX_FILE_SIZE_BYTES) {
            return@withContext Result.failure(
                IllegalArgumentException("File exceeds 15 MB limit (${metadata.sizeBytes / (1024 * 1024)} MB).")
            )
        }

        val uploadId = "UP_${UUID.randomUUID().toString().take(10).uppercase()}"
        val safeName = metadata.displayName.replace(Regex("[^A-Za-z0-9._-]"), "_")
        val storagePath = "uploads/$userId/${uploadId}_$safeName"
        val storageRef = storage.reference.child(storagePath)

        try {
            storageRef.putFile(uri).await()
            val downloadUrl = storageRef.downloadUrl.await().toString()
            val now = System.currentTimeMillis()
            val item = CloudUploadItem(
                id = uploadId,
                userId = userId,
                fileName = metadata.displayName,
                mimeType = metadata.mimeType,
                sizeBytes = metadata.sizeBytes,
                category = category,
                downloadUrl = downloadUrl,
                storagePath = storagePath,
                createdAtMillis = now
            )

            val firestorePayload = mapOf(
                "id" to item.id,
                "userId" to item.userId,
                "fileName" to item.fileName,
                "mimeType" to item.mimeType,
                "sizeBytes" to item.sizeBytes,
                "category" to item.category,
                "downloadUrl" to item.downloadUrl,
                "storagePath" to item.storagePath,
                "createdAtMillis" to item.createdAtMillis,
                "createdAt" to FieldValue.serverTimestamp()
            )
            db.collection("users")
                .document(userId)
                .collection("uploads")
                .document(uploadId)
                .set(firestorePayload)
                .await()

            Result.success(item)
        } catch (e: CancellationException) {
            throw e
        } catch (e: StorageException) {
            val friendly = when (e.errorCode) {
                StorageException.ERROR_NOT_AUTHORIZED ->
                    "Cloud Storage upload denied by storage rules or user permissions."
                StorageException.ERROR_BUCKET_NOT_FOUND, StorageException.ERROR_PROJECT_NOT_FOUND ->
                    "Firebase Storage bucket is not provisioned yet in Firebase Console."
                else -> e.localizedMessage ?: "Firebase Cloud Storage upload failed."
            }
            Result.failure(IllegalStateException(friendly, e))
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun deleteUpload(item: CloudUploadItem): Result<Unit> = withContext(Dispatchers.IO) {
        if (isGuestMode) return@withContext Result.failure(IllegalStateException("Sign in required."))
        val userId = auth.currentUser?.uid
            ?: return@withContext Result.failure(IllegalStateException("Sign in required."))

        try {
            if (item.storagePath.isNotBlank()) {
                runCatching { storage.reference.child(item.storagePath).delete().await() }
            }
            db.collection("users")
                .document(userId)
                .collection("uploads")
                .document(item.id)
                .delete()
                .await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private data class UriFileMetadata(
        val displayName: String,
        val sizeBytes: Long,
        val mimeType: String
    )

    private fun queryFileMetadata(context: Context, uri: Uri): UriFileMetadata {
        val resolver = context.contentResolver
        var displayName = "study_file_${System.currentTimeMillis()}"
        var sizeBytes = 0L
        resolver.query(uri, null, null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val nameIndex = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                val sizeIndex = cursor.getColumnIndex(OpenableColumns.SIZE)
                if (nameIndex >= 0) {
                    cursor.getString(nameIndex)?.takeIf { it.isNotBlank() }?.let { displayName = it }
                }
                if (sizeIndex >= 0 && !cursor.isNull(sizeIndex)) {
                    sizeBytes = cursor.getLong(sizeIndex)
                }
            }
        }
        val mimeType = resolver.getType(uri) ?: "application/octet-stream"
        return UriFileMetadata(displayName, sizeBytes, mimeType)
    }
}
