package com.example

import com.example.data.api.LocationMediaUtils
import com.example.data.api.MapboxGeocodeResponse
import com.example.data.api.NominatimSearchResult
import com.example.data.api.PipedPlaylistResponse
import com.example.data.api.PipedSearchResponse
import com.example.data.api.graphql.GraphQlCountriesResponse
import com.example.data.api.graphql.GraphQlCountry
import com.example.data.api.graphql.GraphQlCountryDetailResponse
import com.example.data.api.graphql.IeltsDestinationMeta
import com.example.data.api.graphql.StudyDestinationItem
import com.example.data.models.CenterRating
import com.example.data.models.CenterRatingSummary
import com.example.data.models.DiscussionComment
import com.example.data.models.ReactionSummary
import com.example.data.models.VideoLesson
import com.example.data.service.MediaPlayerUtils
import com.squareup.moshi.Moshi
import com.squareup.moshi.Types
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

class FeatureVerificationTest {

    @Test
    fun `utc date picker formatting matches onboarding and home format`() {
        val formatter = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }
        val millis = formatter.parse("2026-08-05")!!.time

        val displayFormatter = SimpleDateFormat("MMM dd, yyyy", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }
        assertEquals("Aug 05, 2026", displayFormatter.format(Date(millis)))
        assertEquals("2026-08-05", formatter.format(Date(millis)))
    }

    @Test
    fun `moshi parses graphql countries response payload accurately`() {
        val sampleJson = """
            {
              "data": {
                "countries": [
                  {
                    "code": "GB",
                    "name": "United Kingdom",
                    "emoji": "🇬🇧",
                    "capital": "London",
                    "currency": "GBP",
                    "continent": { "code": "EU", "name": "Europe" },
                    "languages": [{ "code": "en", "name": "English" }]
                  }
                ]
              }
            }
        """.trimIndent()

        val moshi = Moshi.Builder().addLast(KotlinJsonAdapterFactory()).build()
        val adapter = moshi.adapter(GraphQlCountriesResponse::class.java)
        val parsed = adapter.fromJson(sampleJson)

        assertNotNull(parsed)
        val gb = parsed?.data?.countries?.firstOrNull()
        assertNotNull(gb)
        assertEquals("GB", gb?.code)
        assertEquals("London", gb?.capital)
        assertEquals("EU", gb?.continent?.code)
        assertEquals("English", gb?.languages?.firstOrNull()?.name)
    }

    @Test
    fun `moshi parses graphql country detail response with states`() {
        val sampleJson = """
            {
              "data": {
                "country": {
                  "code": "CA",
                  "name": "Canada",
                  "native": "Canada",
                  "emoji": "🇨🇦",
                  "capital": "Ottawa",
                  "currency": "CAD",
                  "phone": "1",
                  "continent": { "code": "NA", "name": "North America" },
                  "languages": [{ "code": "en", "name": "English" }],
                  "states": [{ "code": "ON", "name": "Ontario" }]
                }
              }
            }
        """.trimIndent()

        val moshi = Moshi.Builder().addLast(KotlinJsonAdapterFactory()).build()
        val adapter = moshi.adapter(GraphQlCountryDetailResponse::class.java)
        val parsed = adapter.fromJson(sampleJson)

        assertNotNull(parsed?.data?.country)
        assertEquals("Ottawa", parsed?.data?.country?.capital)
        assertEquals("Ontario", parsed?.data?.country?.states?.firstOrNull()?.name)
    }

    @Test
    fun `study destination eligibility compares user target band against min requirement`() {
        val item = StudyDestinationItem(
            country = GraphQlCountry(code = "GB", name = "United Kingdom"),
            ieltsMeta = IeltsDestinationMeta(
                minAcademicBand = 6.5,
                visaCategory = "UK Student Route",
                topUniversities = listOf("Oxford"),
                postStudyWork = "2 years"
            )
        )
        assertTrue(7.0 >= item.ieltsMeta.minAcademicBand)
        assertTrue(6.0 < item.ieltsMeta.minAcademicBand)
    }

    @Test
    fun `youtube duration, playlist extraction, and url helpers parse accurately`() {
        assertEquals("12:45", LocationMediaUtils.formatIsoDuration("PT12M45S"))
        assertEquals("1:02:05", LocationMediaUtils.formatIsoDuration("PT1H2M5S"))
        assertEquals("08:30", LocationMediaUtils.formatDurationSeconds(510L))
        assertEquals("1.2M views", LocationMediaUtils.formatViewCount("1240000"))

        assertEquals(
            "dQw4w9WgXcQ",
            LocationMediaUtils.extractYouTubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")
        )
        assertEquals(
            "dQw4w9WgXcQ",
            LocationMediaUtils.extractYouTubeVideoId("https://youtu.be/dQw4w9WgXcQ")
        )
        assertEquals(
            "PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI",
            LocationMediaUtils.extractYouTubePlaylistId(
                "https://www.youtube.com/playlist?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI"
            )
        )
    }

    @Test
    fun `moshi parses mapbox geocoding v6 geojson and piped key-free youtube payloads`() {
        val moshi = Moshi.Builder().addLast(KotlinJsonAdapterFactory()).build()

        val mapboxJson = """
            {
              "type": "FeatureCollection",
              "features": [
                {
                  "id": "neighborhood.123",
                  "geometry": { "type": "Point", "coordinates": [90.3742, 23.7461] },
                  "properties": {
                    "name": "Dhanmondi",
                    "full_address": "Dhanmondi, Dhaka, Bangladesh",
                    "place_formatted": "Dhaka, Bangladesh",
                    "coordinates": { "latitude": 23.7461, "longitude": 90.3742 }
                  }
                }
              ]
            }
        """.trimIndent()

        val mapboxResp = moshi.adapter(MapboxGeocodeResponse::class.java).fromJson(mapboxJson)
        assertNotNull(mapboxResp)
        val feat = mapboxResp?.features?.firstOrNull()
        assertEquals("Dhanmondi, Dhaka, Bangladesh", feat?.properties?.fullAddress)
        assertEquals(90.3742, feat?.geometry?.coordinates?.getOrNull(0) ?: 0.0, 0.0001)
        assertEquals(23.7461, feat?.geometry?.coordinates?.getOrNull(1) ?: 0.0, 0.0001)

        val pipedJson = """
            {
              "items": [
                {
                  "url": "/watch?v=abc123XYZ99",
                  "type": "stream",
                  "title": "IELTS Listening Band 9 Strategy",
                  "thumbnail": "https://i.ytimg.com/vi/abc123XYZ99/hqdefault.jpg",
                  "uploaderName": "IELTS Advantage",
                  "duration": 765,
                  "views": 125000
                },
                {
                  "url": "/playlist?list=PL_IELTS_COURSE_01",
                  "type": "playlist",
                  "name": "Complete IELTS Academic Masterclass",
                  "thumbnail": "https://i.ytimg.com/vi/abc123XYZ99/hqdefault.jpg",
                  "uploaderName": "Academic Mentor",
                  "videos": 14
                }
              ]
            }
        """.trimIndent()

        val pipedResp = moshi.adapter(PipedSearchResponse::class.java).fromJson(pipedJson)
        assertNotNull(pipedResp)
        assertEquals(2, pipedResp?.items?.size)
        assertEquals("/watch?v=abc123XYZ99", pipedResp?.items?.get(0)?.url)
        assertEquals(14, pipedResp?.items?.get(1)?.videos)

        val playlistJson = """
            {
              "name": "Writing Task 2 Course",
              "uploader": "IELTS Pro",
              "videos": 2,
              "relatedStreams": [
                {
                  "url": "/watch?v=xyz987ABC11",
                  "title": "Lesson 1: Essay Structure",
                  "duration": 620,
                  "uploaderName": "IELTS Pro"
                }
              ]
            }
        """.trimIndent()
        val plResp = moshi.adapter(PipedPlaylistResponse::class.java).fromJson(playlistJson)
        assertEquals("Writing Task 2 Course", plResp?.name)
        assertEquals("Lesson 1: Essay Structure", plResp?.relatedStreams?.firstOrNull()?.title)
    }

    @Test
    fun `nominatim fallback, html decoding, local bangladesh hub lookup, and distance math work cleanly`() {
        val moshi = Moshi.Builder().addLast(KotlinJsonAdapterFactory()).build()

        val nominatimJson = """
            [
              {
                "lat": "23.7937",
                "lon": "90.4066",
                "display_name": "Banani, Dhaka, Bangladesh"
              }
            ]
        """.trimIndent()
        val listType = Types.newParameterizedType(List::class.java, NominatimSearchResult::class.java)
        val parsedList = moshi.adapter<List<NominatimSearchResult>>(listType).fromJson(nominatimJson)
        assertNotNull(parsedList)
        assertEquals("23.7937", parsedList?.firstOrNull()?.lat)
        assertEquals("Banani, Dhaka, Bangladesh", parsedList?.firstOrNull()?.displayName)

        assertEquals(
            "IELTS Speaking & Writing's \"Band 9\"",
            LocationMediaUtils.decodeHtmlEntities("IELTS Speaking &amp; Writing&#39;s &quot;Band 9&quot;")
        )

        val banani = LocationMediaUtils.lookupKnownBangladeshArea("Banani")
        assertNotNull(banani)
        assertEquals(23.7937, banani?.lat ?: 0.0, 0.001)

        val dist = LocationMediaUtils.haversineDistanceKm(23.7461, 90.3742, 23.7937, 90.4066)
        assertTrue(dist in 5.0..7.5)
    }

    @Test
    fun `username normalization, validation, and community domain models work accurately`() {
        assertEquals("dhaka_scholar_01", LocationMediaUtils.normalizeUsername("  @Dhaka_Scholar_01 "))
        assertTrue(LocationMediaUtils.isValidUsername("dhaka_scholar_01"))
        assertFalse(LocationMediaUtils.isValidUsername("ab"))
        assertFalse(LocationMediaUtils.isValidUsername("invalid-char!"))

        val comment = DiscussionComment(
            id = "CMT_1",
            targetId = "yt_123",
            targetType = "LESSON",
            authorId = "uid_1",
            authorName = "Ifty",
            authorUsername = "dhaka_scholar_01",
            text = "Great cue card breakdown",
            createdAtMillis = 1700000000000L
        )
        assertEquals("dhaka_scholar_01", comment.authorUsername)

        val reactions = ReactionSummary(likeCount = 12, dislikeCount = 1, userReaction = "LIKE")
        assertEquals(12, reactions.likeCount)

        val ratingSummary = CenterRatingSummary(
            averageStars = 4.5,
            ratingCount = 2,
            userRatingStars = 5,
            reviews = listOf(
                CenterRating(id = "r1", centerId = "c1", userId = "u1", authorName = "@ifty", stars = 5)
            )
        )
        assertEquals(4.5, ratingSummary.averageStars, 0.001)
        assertEquals(1, ratingSummary.reviews.size)
    }

    @Test
    fun `legacy 403 commondatastorage lesson urls are detected and upgraded to playable lessons`() {
        val fallback = listOf(
            VideoLesson(
                id = "lesson_l1",
                title = "IELTS Listening Maps: New Strategy + Practice",
                skillCategory = "Listening",
                thumbnailUrl = "https://i.ytimg.com/vi/twjWvYQ-saM/hqdefault.jpg",
                videoUrl = "https://www.youtube.com/watch?v=twjWvYQ-saM",
                youtubeVideoId = "twjWvYQ-saM",
                channelTitle = "Fastrack IELTS",
                sourceType = "YOUTUBE"
            )
        )

        val brokenLegacy = VideoLesson(
            id = "lesson_l1",
            title = "Mastering Section 1 Form Completion",
            skillCategory = "Listening",
            videoUrl = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4"
        )

        assertTrue(MediaPlayerUtils.isLegacyBlockedMediaUrl(brokenLegacy.videoUrl))
        val sanitized = MediaPlayerUtils.sanitizeLessonMedia(brokenLegacy, fallback)
        assertEquals("YOUTUBE", sanitized.sourceType)
        assertEquals("twjWvYQ-saM", sanitized.youtubeVideoId)
        assertEquals("https://www.youtube.com/watch?v=twjWvYQ-saM", sanitized.videoUrl)
        assertFalse(MediaPlayerUtils.isLegacyBlockedMediaUrl(sanitized.videoUrl))

        val alreadyYouTube = VideoLesson(
            id = "yt_custom",
            title = "Academic Writing Overview",
            skillCategory = "Writing",
            videoUrl = "https://www.youtube.com/watch?v=A6_0QjlNJqk"
        )
        val preserved = MediaPlayerUtils.sanitizeLessonMedia(alreadyYouTube, fallback)
        assertEquals("YOUTUBE", preserved.sourceType)
        assertEquals("A6_0QjlNJqk", preserved.youtubeVideoId)
    }
}
