package com.example.data.repository

import com.example.data.models.CenterRating
import com.example.data.models.CenterRatingSummary
import com.example.data.models.DiscussionComment
import com.example.data.models.ReactionSummary
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.util.UUID

class CommunityRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = Firebase.auth,
    private val isGuestMode: Boolean = false
) {
    private fun sanitizeDocSegment(raw: String): String =
        raw.trim().replace(Regex("[^A-Za-z0-9_-]"), "_").take(80)

    fun observeComments(targetId: String): Flow<List<DiscussionComment>> = callbackFlow {
        val currentUser = auth.currentUser
        if (isGuestMode || currentUser == null || targetId.isBlank()) {
            trySend(emptyList())
            awaitClose { }
            return@callbackFlow
        }

        val registration = db.collection("comments")
            .whereEqualTo("targetId", targetId)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    handleFirestoreError(error, OperationType.LIST, "comments", auth)
                    return@addSnapshotListener
                }
                val comments = snapshot?.documents?.mapNotNull { doc ->
                    try {
                        DiscussionComment(
                            id = doc.getString("id") ?: doc.id,
                            targetId = doc.getString("targetId") ?: targetId,
                            targetType = doc.getString("targetType") ?: "LESSON",
                            authorId = doc.getString("authorId") ?: "",
                            authorName = doc.getString("authorName") ?: "IELTS Student",
                            authorUsername = doc.getString("authorUsername") ?: "",
                            text = doc.getString("text") ?: "",
                            createdAtMillis = doc.getLong("createdAtMillis") ?: 0L
                        )
                    } catch (_: Exception) {
                        null
                    }
                }?.sortedByDescending { it.createdAtMillis } ?: emptyList()

                trySend(comments)
            }

        awaitClose { registration.remove() }
    }

    suspend fun postComment(
        targetId: String,
        targetType: String = "LESSON",
        text: String,
        authorName: String,
        authorUsername: String
    ): Result<DiscussionComment> = withContext(Dispatchers.IO) {
        if (isGuestMode) {
            return@withContext Result.failure(
                IllegalStateException("Sign in with Google or Phone to post real-time comments.")
            )
        }
        val uid = auth.currentUser?.uid
            ?: return@withContext Result.failure(IllegalStateException("Authentication required to post comments."))
        val trimmed = text.trim()
        if (trimmed.isEmpty()) {
            return@withContext Result.failure(IllegalArgumentException("Comment cannot be empty."))
        }
        if (trimmed.length > 500) {
            return@withContext Result.failure(IllegalArgumentException("Comment must be 500 characters or fewer."))
        }

        val commentId = "CMT_${UUID.randomUUID().toString().take(12).uppercase()}"
        val now = System.currentTimeMillis()
        val resolvedName = authorName.trim().ifBlank {
            auth.currentUser?.displayName?.takeIf { it.isNotBlank() } ?: "IELTS Student"
        }
        val comment = DiscussionComment(
            id = commentId,
            targetId = targetId,
            targetType = targetType,
            authorId = uid,
            authorName = resolvedName,
            authorUsername = authorUsername.trim(),
            text = trimmed,
            createdAtMillis = now
        )

        val payload = mapOf(
            "id" to comment.id,
            "targetId" to comment.targetId,
            "targetType" to comment.targetType,
            "authorId" to comment.authorId,
            "authorName" to comment.authorName,
            "authorUsername" to comment.authorUsername,
            "text" to comment.text,
            "createdAtMillis" to comment.createdAtMillis,
            "createdAt" to FieldValue.serverTimestamp()
        )

        try {
            db.collection("comments").document(commentId).set(payload).await()
            Result.success(comment)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, "comments/$commentId", auth)
            Result.failure(e)
        }
    }

    suspend fun deleteComment(commentId: String): Result<Unit> = withContext(Dispatchers.IO) {
        if (isGuestMode || auth.currentUser == null) {
            return@withContext Result.failure(IllegalStateException("Sign in required."))
        }
        try {
            db.collection("comments").document(commentId).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, "comments/$commentId", auth)
            Result.failure(e)
        }
    }

    fun observeReactions(targetId: String, currentUserId: String): Flow<ReactionSummary> = callbackFlow {
        val currentUser = auth.currentUser
        if (isGuestMode || currentUser == null || targetId.isBlank()) {
            trySend(ReactionSummary())
            awaitClose { }
            return@callbackFlow
        }

        val uid = currentUser.uid.ifBlank { currentUserId }
        val registration = db.collection("reactions")
            .whereEqualTo("targetId", targetId)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    handleFirestoreError(error, OperationType.LIST, "reactions", auth)
                    return@addSnapshotListener
                }
                var likes = 0
                var dislikes = 0
                var myVote: String? = null
                snapshot?.documents?.forEach { doc ->
                    val voteType = doc.getString("type")
                    val docUid = doc.getString("userId")
                    if (voteType == "LIKE") likes++
                    else if (voteType == "DISLIKE") dislikes++
                    if (docUid == uid) {
                        myVote = voteType
                    }
                }
                trySend(
                    ReactionSummary(
                        likeCount = likes,
                        dislikeCount = dislikes,
                        userReaction = myVote
                    )
                )
            }

        awaitClose { registration.remove() }
    }

    suspend fun toggleReaction(
        targetId: String,
        targetType: String = "LESSON",
        reactionType: String
    ): Result<Unit> = withContext(Dispatchers.IO) {
        if (isGuestMode) {
            return@withContext Result.failure(
                IllegalStateException("Sign in with Google or Phone to like or dislike lessons.")
            )
        }
        val uid = auth.currentUser?.uid
            ?: return@withContext Result.failure(IllegalStateException("Authentication required to react."))
        if (reactionType != "LIKE" && reactionType != "DISLIKE") {
            return@withContext Result.failure(IllegalArgumentException("Unsupported reaction type."))
        }

        val docId = "${sanitizeDocSegment(targetId)}_$uid"
        val docRef = db.collection("reactions").document(docId)

        try {
            db.runTransaction { transaction ->
                val existing = transaction.get(docRef)
                val currentType = if (existing.exists()) existing.getString("type") else null
                if (currentType == reactionType) {
                    transaction.delete(docRef)
                } else {
                    val payload = mapOf(
                        "id" to docId,
                        "targetId" to targetId,
                        "targetType" to targetType,
                        "userId" to uid,
                        "type" to reactionType,
                        "updatedAtMillis" to System.currentTimeMillis()
                    )
                    transaction.set(docRef, payload)
                }
            }.await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, docRef.path, auth)
            Result.failure(e)
        }
    }

    fun observeCenterRatings(centerId: String, currentUserId: String): Flow<CenterRatingSummary> = callbackFlow {
        val currentUser = auth.currentUser
        if (isGuestMode || currentUser == null || centerId.isBlank()) {
            trySend(CenterRatingSummary())
            awaitClose { }
            return@callbackFlow
        }

        val uid = currentUser.uid.ifBlank { currentUserId }
        val registration = db.collection("centerRatings")
            .whereEqualTo("centerId", centerId)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    handleFirestoreError(error, OperationType.LIST, "centerRatings", auth)
                    return@addSnapshotListener
                }
                val ratings = snapshot?.documents?.mapNotNull { doc ->
                    try {
                        CenterRating(
                            id = doc.getString("id") ?: doc.id,
                            centerId = doc.getString("centerId") ?: centerId,
                            userId = doc.getString("userId") ?: "",
                            authorName = doc.getString("authorName") ?: "IELTS Student",
                            stars = (doc.getLong("stars") ?: 5L).toInt().coerceIn(1, 5),
                            reviewText = doc.getString("reviewText") ?: "",
                            createdAtMillis = doc.getLong("createdAtMillis") ?: 0L
                        )
                    } catch (_: Exception) {
                        null
                    }
                }?.sortedByDescending { it.createdAtMillis } ?: emptyList()

                val count = ratings.size
                val avg = if (count > 0) ratings.sumOf { it.stars }.toDouble() / count else 0.0
                val userVote = ratings.firstOrNull { it.userId == uid }?.stars

                trySend(
                    CenterRatingSummary(
                        averageStars = avg,
                        ratingCount = count,
                        userRatingStars = userVote,
                        reviews = ratings
                    )
                )
            }

        awaitClose { registration.remove() }
    }

    suspend fun submitCenterRating(
        centerId: String,
        stars: Int,
        reviewText: String,
        authorName: String
    ): Result<CenterRating> = withContext(Dispatchers.IO) {
        if (isGuestMode) {
            return@withContext Result.failure(
                IllegalStateException("Sign in with Google or Phone to rate partner centers.")
            )
        }
        val uid = auth.currentUser?.uid
            ?: return@withContext Result.failure(IllegalStateException("Authentication required to rate centers."))
        if (stars !in 1..5) {
            return@withContext Result.failure(IllegalArgumentException("Rating must be between 1 and 5 stars."))
        }

        val docId = "${sanitizeDocSegment(centerId)}_$uid"
        val now = System.currentTimeMillis()
        val resolvedAuthor = authorName.trim().ifBlank {
            auth.currentUser?.displayName?.takeIf { it.isNotBlank() } ?: "IELTS Student"
        }
        val trimmedReview = reviewText.trim().take(400)
        val rating = CenterRating(
            id = docId,
            centerId = centerId,
            userId = uid,
            authorName = resolvedAuthor,
            stars = stars,
            reviewText = trimmedReview,
            createdAtMillis = now
        )

        val payload = mapOf(
            "id" to rating.id,
            "centerId" to rating.centerId,
            "userId" to rating.userId,
            "authorName" to rating.authorName,
            "stars" to rating.stars,
            "reviewText" to rating.reviewText,
            "createdAtMillis" to rating.createdAtMillis,
            "updatedAt" to FieldValue.serverTimestamp()
        )

        try {
            db.collection("centerRatings").document(docId).set(payload).await()
            Result.success(rating)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, "centerRatings/$docId", auth)
            Result.failure(e)
        }
    }
}
