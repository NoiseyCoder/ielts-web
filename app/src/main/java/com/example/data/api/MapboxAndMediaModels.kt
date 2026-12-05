package com.example.data.api

import com.squareup.moshi.Json
import com.squareup.moshi.JsonClass
import java.util.Locale
import java.util.regex.Pattern

// ==========================================
// MAPBOX GEOCODING v6 API MODELS
// ==========================================

@JsonClass(generateAdapter = true)
data class MapboxGeocodeResponse(
    val type: String = "FeatureCollection",
    val features: List<MapboxFeature> = emptyList()
)

@JsonClass(generateAdapter = true)
data class MapboxFeature(
    val id: String = "",
    val type: String = "Feature",
    val geometry: MapboxGeometry? = null,
    val properties: MapboxFeatureProperties? = null
)

@JsonClass(generateAdapter = true)
data class MapboxGeometry(
    val type: String = "Point",
    val coordinates: List<Double> = emptyList() // [longitude, latitude]
)

@JsonClass(generateAdapter = true)
data class MapboxFeatureProperties(
    val name: String = "",
    @Json(name = "full_address") val fullAddress: String = "",
    @Json(name = "place_formatted") val placeFormatted: String = "",
    val coordinates: MapboxCoordinates? = null
)

@JsonClass(generateAdapter = true)
data class MapboxCoordinates(
    val longitude: Double = 0.0,
    val latitude: Double = 0.0
)

// ==========================================
// OPENSTREETMAP NOMINATIM & SHARED LOCATION
// ==========================================

@JsonClass(generateAdapter = true)
data class NominatimSearchResult(
    val lat: String = "",
    val lon: String = "",
    @Json(name = "display_name") val displayName: String = ""
)

data class ResolvedAreaLocation(
    val lat: Double,
    val lng: Double,
    val label: String,
    val source: String
)

// ==========================================
// KEY-FREE YOUTUBE (PIPED PUBLIC API) MODELS
// ==========================================

@JsonClass(generateAdapter = true)
data class PipedSearchResponse(
    val items: List<PipedSearchItem> = emptyList(),
    val nextpage: String? = null
)

@JsonClass(generateAdapter = true)
data class PipedSearchItem(
    val url: String = "",
    val type: String = "stream", // "stream" or "playlist" or "channel"
    val title: String = "",
    val thumbnail: String = "",
    val uploaderName: String = "",
    val shortDescription: String? = null,
    val duration: Long = 0L,
    val views: Long = 0L,
    val videos: Int = 0, // count for playlists
    val playlistType: String? = null
)

@JsonClass(generateAdapter = true)
data class PipedPlaylistResponse(
    val name: String = "",
    val thumbnailUrl: String = "",
    val uploader: String = "",
    val description: String = "",
    val videos: Int = 0,
    val relatedStreams: List<PipedPlaylistStream> = emptyList()
)

@JsonClass(generateAdapter = true)
data class PipedPlaylistStream(
    val url: String = "",
    val title: String = "",
    val thumbnail: String = "",
    val uploaderName: String = "",
    val duration: Long = 0L,
    val views: Long = 0L
)

// ==========================================
// UTILITY HELPERS FOR MAPS, MEDIA & USERNAMES
// ==========================================

object LocationMediaUtils {
    private val ISO_DURATION_PATTERN = Pattern.compile("^PT(?:(\\d+)H)?(?:(\\d+)M)?(?:(\\d+)S)?$")
    private val YOUTUBE_ID_PATTERN = Pattern.compile(
        "(?:youtu\\.be/|youtube\\.com/(?:watch\\?(?:.*&)?v=|embed/|v/|shorts/))([A-Za-z0-9_-]{11})"
    )
    private val YOUTUBE_PLAYLIST_PATTERN = Pattern.compile(
        "(?:[?&]list=|/playlist\\?list=)([A-Za-z0-9_-]{10,})"
    )
    private val USERNAME_REGEX = Regex("^[a-z0-9_]{3,24}$")

    private val BANGLADESH_AREAS = listOf(
        "banani" to ResolvedAreaLocation(23.7937, 90.4066, "Banani, Dhaka, Bangladesh", "Bangladesh Area Directory"),
        "gulshan" to ResolvedAreaLocation(23.7925, 90.4078, "Gulshan, Dhaka, Bangladesh", "Bangladesh Area Directory"),
        "dhanmondi" to ResolvedAreaLocation(23.7461, 90.3742, "Dhanmondi, Dhaka, Bangladesh", "Bangladesh Area Directory"),
        "mirpur" to ResolvedAreaLocation(23.8223, 90.3654, "Mirpur, Dhaka, Bangladesh", "Bangladesh Area Directory"),
        "uttara" to ResolvedAreaLocation(23.8759, 90.3795, "Uttara, Dhaka, Bangladesh", "Bangladesh Area Directory"),
        "motijheel" to ResolvedAreaLocation(23.7330, 90.4172, "Motijheel, Dhaka, Bangladesh", "Bangladesh Area Directory"),
        "farmgate" to ResolvedAreaLocation(23.7561, 90.3872, "Farmgate, Dhaka, Bangladesh", "Bangladesh Area Directory"),
        "badda" to ResolvedAreaLocation(23.7805, 90.4267, "Badda, Dhaka, Bangladesh", "Bangladesh Area Directory"),
        "bashundhara" to ResolvedAreaLocation(23.8191, 90.4526, "Bashundhara R/A, Dhaka, Bangladesh", "Bangladesh Area Directory"),
        "mohammadpur" to ResolvedAreaLocation(23.7662, 90.3589, "Mohammadpur, Dhaka, Bangladesh", "Bangladesh Area Directory"),
        "shahbagh" to ResolvedAreaLocation(23.7389, 90.3958, "Shahbagh, Dhaka, Bangladesh", "Bangladesh Area Directory"),
        "baridhara" to ResolvedAreaLocation(23.8037, 90.4209, "Baridhara, Dhaka, Bangladesh", "Bangladesh Area Directory"),
        "dhaka" to ResolvedAreaLocation(23.8103, 90.4125, "Dhaka, Bangladesh", "Bangladesh Area Directory"),
        "agrabad" to ResolvedAreaLocation(22.3237, 91.8124, "Agrabad, Chattogram, Bangladesh", "Bangladesh Area Directory"),
        "nasirabad" to ResolvedAreaLocation(22.3655, 91.8213, "Nasirabad, Chattogram, Bangladesh", "Bangladesh Area Directory"),
        "chittagong" to ResolvedAreaLocation(22.3569, 91.7832, "Chattogram, Bangladesh", "Bangladesh Area Directory"),
        "chattogram" to ResolvedAreaLocation(22.3569, 91.7832, "Chattogram, Bangladesh", "Bangladesh Area Directory"),
        "zindabazar" to ResolvedAreaLocation(24.8949, 91.8687, "Zindabazar, Sylhet, Bangladesh", "Bangladesh Area Directory"),
        "sylhet" to ResolvedAreaLocation(24.8949, 91.8687, "Sylhet, Bangladesh", "Bangladesh Area Directory"),
        "rajshahi" to ResolvedAreaLocation(24.3745, 88.6042, "Rajshahi, Bangladesh", "Bangladesh Area Directory"),
        "khulna" to ResolvedAreaLocation(22.8456, 89.5403, "Khulna, Bangladesh", "Bangladesh Area Directory"),
        "comilla" to ResolvedAreaLocation(23.4607, 91.1809, "Cumilla, Bangladesh", "Bangladesh Area Directory"),
        "cumilla" to ResolvedAreaLocation(23.4607, 91.1809, "Cumilla, Bangladesh", "Bangladesh Area Directory"),
        "narayanganj" to ResolvedAreaLocation(23.6238, 90.5000, "Narayanganj, Bangladesh", "Bangladesh Area Directory"),
        "gazipur" to ResolvedAreaLocation(23.9999, 90.4203, "Gazipur, Bangladesh", "Bangladesh Area Directory")
    )

    fun lookupKnownBangladeshArea(query: String): ResolvedAreaLocation? {
        val normalized = query.trim().lowercase(Locale.US)
        if (normalized.isEmpty()) return null
        return BANGLADESH_AREAS.firstOrNull { (key, _) ->
            normalized.contains(key) || key.contains(normalized)
        }?.second
    }

    fun decodeHtmlEntities(input: String): String {
        if (input.isEmpty() || '&' !in input) return input
        return input
            .replace("&amp;", "&")
            .replace("&quot;", "\"")
            .replace("&#39;", "'")
            .replace("&#x27;", "'")
            .replace("&apos;", "'")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
    }

    fun formatDurationSeconds(totalSeconds: Long): String {
        if (totalSeconds <= 0L) return "10:00"
        val hours = totalSeconds / 3600L
        val minutes = (totalSeconds % 3600L) / 60L
        val seconds = totalSeconds % 60L
        return if (hours > 0L) {
            String.format(Locale.US, "%d:%02d:%02d", hours, minutes, seconds)
        } else {
            String.format(Locale.US, "%02d:%02d", minutes, seconds)
        }
    }

    fun formatIsoDuration(isoDuration: String): String {
        val matcher = ISO_DURATION_PATTERN.matcher(isoDuration.trim())
        if (!matcher.matches()) return "10:00"
        val hours = matcher.group(1)?.toIntOrNull() ?: 0
        val minutes = matcher.group(2)?.toIntOrNull() ?: 0
        val seconds = matcher.group(3)?.toIntOrNull() ?: 0
        return if (hours > 0) {
            String.format(Locale.US, "%d:%02d:%02d", hours, minutes, seconds)
        } else {
            String.format(Locale.US, "%02d:%02d", minutes, seconds)
        }
    }

    fun formatViewCount(count: Long): String {
        if (count <= 0L) return ""
        return when {
            count >= 1_000_000 -> String.format(Locale.US, "%.1fM views", count / 1_000_000.0)
            count >= 1_000 -> String.format(Locale.US, "%.1fK views", count / 1_000.0)
            else -> "$count views"
        }
    }

    fun formatViewCount(rawViews: String?): String {
        val count = rawViews?.toLongOrNull() ?: return ""
        return formatViewCount(count)
    }

    fun extractYouTubeVideoId(url: String?): String? {
        if (url.isNullOrBlank()) return null
        val matcher = YOUTUBE_ID_PATTERN.matcher(url)
        return if (matcher.find()) matcher.group(1) else null
    }

    fun extractYouTubePlaylistId(url: String?): String? {
        if (url.isNullOrBlank()) return null
        val matcher = YOUTUBE_PLAYLIST_PATTERN.matcher(url)
        return if (matcher.find()) matcher.group(1) else null
    }

    fun haversineDistanceKm(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val earthRadiusKm = 6371.0
        val dLat = Math.toRadians(lat2 - lat1)
        val dLon = Math.toRadians(lon2 - lon1)
        val a = kotlin.math.sin(dLat / 2) * kotlin.math.sin(dLat / 2) +
            kotlin.math.cos(Math.toRadians(lat1)) * kotlin.math.cos(Math.toRadians(lat2)) *
            kotlin.math.sin(dLon / 2) * kotlin.math.sin(dLon / 2)
        val c = 2 * kotlin.math.atan2(kotlin.math.sqrt(a), kotlin.math.sqrt(1 - a))
        return earthRadiusKm * c
    }

    fun normalizeUsername(raw: String): String {
        return raw.trim().lowercase(Locale.US).replace(Regex("[^a-z0-9_]"), "")
    }

    fun isValidUsername(username: String): Boolean {
        return USERNAME_REGEX.matches(username)
    }
}
