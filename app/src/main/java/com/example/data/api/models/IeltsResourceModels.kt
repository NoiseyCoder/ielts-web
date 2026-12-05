package com.example.data.api.models

import com.squareup.moshi.Json
import com.squareup.moshi.JsonClass

@JsonClass(generateAdapter = true)
data class IeltsResourceResponse(
    @Json(name = "numFound") val numFound: Int = 0,
    @Json(name = "start") val start: Int = 0,
    @Json(name = "docs") val docs: List<IeltsBookDoc> = emptyList()
)

@JsonClass(generateAdapter = true)
data class IeltsBookDoc(
    @Json(name = "key") val key: String = "",
    @Json(name = "title") val title: String = "",
    @Json(name = "author_name") val authorNames: List<String>? = null,
    @Json(name = "first_publish_year") val firstPublishYear: Int? = null,
    @Json(name = "edition_count") val editionCount: Int = 1,
    @Json(name = "cover_i") val coverId: Long? = null,
    @Json(name = "subject") val subjects: List<String>? = null,
    @Json(name = "isbn") val isbns: List<String>? = null
) {
    val primaryAuthor: String
        get() = authorNames?.firstOrNull() ?: "Official Cambridge / British Council Editorial"

    val coverImageUrl: String?
        get() = coverId?.let { "https://covers.openlibrary.org/b/id/$it-M.jpg" }
}
