package com.example.data.models

import com.google.firebase.firestore.IgnoreExtraProperties

@IgnoreExtraProperties
data class DiscussionComment(
    val id: String = "",
    val targetId: String = "",
    val targetType: String = "LESSON", // "LESSON" | "CENTER" | "RESOURCE"
    val authorId: String = "",
    val authorName: String = "",
    val authorUsername: String = "",
    val text: String = "",
    val createdAtMillis: Long = 0L
)

data class ReactionSummary(
    val likeCount: Int = 0,
    val dislikeCount: Int = 0,
    val userReaction: String? = null // "LIKE" | "DISLIKE" | null
)

@IgnoreExtraProperties
data class CenterRating(
    val id: String = "",
    val centerId: String = "",
    val userId: String = "",
    val authorName: String = "",
    val stars: Int = 5,
    val reviewText: String = "",
    val createdAtMillis: Long = 0L
)

data class CenterRatingSummary(
    val averageStars: Double = 0.0,
    val ratingCount: Int = 0,
    val userRatingStars: Int? = null,
    val reviews: List<CenterRating> = emptyList()
)
