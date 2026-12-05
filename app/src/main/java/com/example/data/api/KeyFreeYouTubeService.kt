package com.example.data.api

import android.util.Log
import com.example.data.models.VideoLesson
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

object KeyFreeYouTubeService {
    private const val TAG = "KeyFreeYouTubeService"

    private val pipedInstances = listOf(
        "https://pipedapi.kavin.rocks",
        "https://pipedapi.adminforge.de",
        "https://api.piped.private.coffee"
    )

    private val webClient: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(12, TimeUnit.SECONDS)
            .followRedirects(true)
            .build()
    }

    /**
     * Fetches key-free YouTube videos & playlists for a given IELTS skill or search query.
     * Uses public Piped JSON API instances first, and falls back to YouTube web ytInitialData extraction
     * (requiring zero API keys or Google Cloud quotas).
     */
    suspend fun searchVideosAndPlaylists(
        query: String,
        skillFilter: String,
        includePlaylists: Boolean = true
    ): List<VideoLesson> = withContext(Dispatchers.IO) {
        val searchTerm = buildSearchTerm(query, skillFilter)

        // 1. Try key-free Piped public API instances for videos + playlists
        val pipedResults = fetchFromPiped(searchTerm, skillFilter, includePlaylists)
        if (pipedResults.isNotEmpty()) {
            return@withContext pipedResults
        }

        // 2. Fallback to key-free YouTube public web search parsing (ytInitialData)
        val youtubeWebVideos = fetchYouTubeWebSearch(searchTerm, skillFilter, isPlaylistSearch = false)
        val youtubeWebPlaylists = if (includePlaylists) {
            fetchYouTubeWebSearch("$searchTerm playlist course", skillFilter, isPlaylistSearch = true)
        } else {
            emptyList()
        }
        (youtubeWebPlaylists + youtubeWebVideos).distinctBy { it.id }
    }

    /**
     * Expands a YouTube playlist into playable ordered episodes without an API key.
     * Tries Piped /playlists/{id}, then YouTube's official public RSS feed, then playlist page ytInitialData.
     */
    suspend fun fetchPlaylistEpisodes(
        playlistId: String,
        fallbackSkill: String = "Listening",
        fallbackTitle: String = "IELTS Playlist"
    ): List<VideoLesson> = withContext(Dispatchers.IO) {
        if (playlistId.isBlank()) return@withContext emptyList()

        // 1. Piped playlist API
        for (baseUrl in pipedInstances) {
            try {
                val api = RetrofitClient.createPipedApi(baseUrl)
                val response = api.getPlaylist(playlistId)
                val episodes = response.relatedStreams.mapIndexedNotNull { idx, stream ->
                    val vidId = extractVideoIdFromPipedUrl(stream.url) ?: return@mapIndexedNotNull null
                    VideoLesson(
                        id = "yt_${playlistId}_$vidId",
                        title = LocationMediaUtils.decodeHtmlEntities(stream.title),
                        skillCategory = inferSkill(stream.title, fallbackSkill),
                        topic = "${fallbackTitle.take(28)} • Ep ${idx + 1}",
                        description = LocationMediaUtils.decodeHtmlEntities(response.description.ifBlank { stream.title }),
                        duration = LocationMediaUtils.formatDurationSeconds(stream.duration),
                        thumbnailUrl = stream.thumbnail.ifBlank { "https://i.ytimg.com/vi/$vidId/hqdefault.jpg" },
                        videoUrl = "https://www.youtube.com/watch?v=$vidId&list=$playlistId",
                        youtubeVideoId = vidId,
                        playlistId = playlistId,
                        contentType = "VIDEO",
                        channelTitle = stream.uploaderName.ifBlank { response.uploader },
                        viewCountLabel = LocationMediaUtils.formatViewCount(stream.views),
                        sourceType = "YOUTUBE"
                    )
                }
                if (episodes.isNotEmpty()) return@withContext episodes
            } catch (e: Exception) {
                Log.d(TAG, "Piped playlist $baseUrl failed: ${e.message}")
            }
        }

        // 2. Official key-free YouTube playlist RSS feed
        val rssEpisodes = fetchPlaylistRssFeed(playlistId, fallbackSkill, fallbackTitle)
        if (rssEpisodes.isNotEmpty()) return@withContext rssEpisodes

        // 3. YouTube playlist HTML ytInitialData fallback
        fetchPlaylistHtmlEpisodes(playlistId, fallbackSkill, fallbackTitle)
    }

    private suspend fun fetchFromPiped(
        searchTerm: String,
        skillFilter: String,
        includePlaylists: Boolean
    ): List<VideoLesson> {
        for (baseUrl in pipedInstances) {
            try {
                val api = RetrofitClient.createPipedApi(baseUrl)
                val videoItems = runCatching {
                    api.search(query = searchTerm, filter = "videos").items
                }.getOrDefault(emptyList())

                val playlistItems = if (includePlaylists) {
                    runCatching {
                        api.search(query = "$searchTerm full course", filter = "playlists").items
                    }.getOrDefault(emptyList())
                } else {
                    emptyList()
                }

                val mappedPlaylists = playlistItems.take(5).mapNotNull { item ->
                    val plId = extractPlaylistIdFromUrl(item.url) ?: return@mapNotNull null
                    val decodedTitle = LocationMediaUtils.decodeHtmlEntities(item.title)
                    VideoLesson(
                        id = "yt_pl_$plId",
                        title = decodedTitle,
                        skillCategory = inferSkill(decodedTitle, skillFilter),
                        topic = item.uploaderName.ifBlank { "YouTube Course" },
                        description = item.shortDescription?.let { LocationMediaUtils.decodeHtmlEntities(it) }
                            ?: "Multi-video IELTS YouTube playlist (${item.videos} episodes). Tap to expand & play.",
                        duration = if (item.videos > 0) "${item.videos} videos" else "Playlist",
                        thumbnailUrl = item.thumbnail,
                        videoUrl = "https://www.youtube.com/playlist?list=$plId",
                        youtubeVideoId = null,
                        playlistId = plId,
                        contentType = "PLAYLIST",
                        channelTitle = LocationMediaUtils.decodeHtmlEntities(item.uploaderName),
                        viewCountLabel = if (item.videos > 0) "${item.videos} lessons" else "Playlist",
                        episodeCount = item.videos.coerceAtLeast(1),
                        sourceType = "YOUTUBE"
                    )
                }

                val mappedVideos = videoItems.take(10).mapNotNull { item ->
                    val vidId = extractVideoIdFromPipedUrl(item.url) ?: return@mapNotNull null
                    val decodedTitle = LocationMediaUtils.decodeHtmlEntities(item.title)
                    VideoLesson(
                        id = "yt_$vidId",
                        title = decodedTitle,
                        skillCategory = inferSkill(decodedTitle, skillFilter),
                        topic = item.uploaderName.ifBlank { "YouTube IELTS" },
                        description = item.shortDescription?.let { LocationMediaUtils.decodeHtmlEntities(it) }
                            ?: "IELTS strategy video lesson by ${item.uploaderName.ifBlank { "YouTube Educator" }}.",
                        duration = LocationMediaUtils.formatDurationSeconds(item.duration),
                        thumbnailUrl = item.thumbnail.ifBlank { "https://i.ytimg.com/vi/$vidId/hqdefault.jpg" },
                        videoUrl = "https://www.youtube.com/watch?v=$vidId",
                        youtubeVideoId = vidId,
                        playlistId = null,
                        contentType = "VIDEO",
                        channelTitle = LocationMediaUtils.decodeHtmlEntities(item.uploaderName),
                        viewCountLabel = LocationMediaUtils.formatViewCount(item.views),
                        sourceType = "YOUTUBE"
                    )
                }

                val combined = mappedPlaylists + mappedVideos
                if (combined.isNotEmpty()) {
                    return combined
                }
            } catch (e: Exception) {
                Log.d(TAG, "Piped instance $baseUrl failed: ${e.message}")
            }
        }
        return emptyList()
    }

    private fun fetchYouTubeWebSearch(
        searchTerm: String,
        skillFilter: String,
        isPlaylistSearch: Boolean
    ): List<VideoLesson> {
        return try {
            val encoded = URLEncoder.encode(searchTerm, "UTF-8")
            val spParam = if (isPlaylistSearch) "&sp=EgIQAw%253D%253D" else ""
            val url = "https://www.youtube.com/results?search_query=$encoded$spParam"
            val request = Request.Builder()
                .url(url)
                .header(
                    "User-Agent",
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
                )
                .header("Accept-Language", "en-US,en;q=0.9")
                .build()

            webClient.newCall(request).execute().use { response ->
                val html = response.body?.string().orEmpty()
                if (html.isBlank()) return emptyList()
                val jsonStr = extractYtInitialDataJson(html) ?: return emptyList()
                val root = JSONObject(jsonStr)
                val results = mutableListOf<VideoLesson>()
                collectYtRenderers(root, results, skillFilter)
                results.distinctBy { it.id }.take(12)
            }
        } catch (e: Exception) {
            Log.w(TAG, "YouTube web key-free fallback failed: ${e.message}")
            emptyList()
        }
    }

    private fun fetchPlaylistRssFeed(
        playlistId: String,
        fallbackSkill: String,
        fallbackTitle: String
    ): List<VideoLesson> {
        return try {
            val url = "https://www.youtube.com/feeds/videos.xml?playlist_id=${URLEncoder.encode(playlistId, "UTF-8")}"
            val request = Request.Builder()
                .url(url)
                .header("User-Agent", "IeltsPrepBd-Android/1.0")
                .build()
            webClient.newCall(request).execute().use { response ->
                val xml = response.body?.string().orEmpty()
                if (xml.isBlank()) return emptyList()
                val entries = xml.split("<entry>").drop(1)
                entries.mapIndexedNotNull { index, entry ->
                    val vidId = Regex("<yt:videoId>([^<]+)</yt:videoId>").find(entry)?.groupValues?.get(1)?.trim()
                        ?: return@mapIndexedNotNull null
                    val title = Regex("<title>([^<]+)</title>").find(entry)?.groupValues?.get(1)
                        ?.let { LocationMediaUtils.decodeHtmlEntities(it.trim()) }
                        ?: "Episode ${index + 1}"
                    val author = Regex("<author>\\s*<name>([^<]+)</name>").find(entry)?.groupValues?.get(1)
                        ?.let { LocationMediaUtils.decodeHtmlEntities(it.trim()) }
                        ?: "YouTube IELTS"
                    val desc = Regex("<media:description>([\\s\\S]*?)</media:description>").find(entry)?.groupValues?.get(1)
                        ?.let { LocationMediaUtils.decodeHtmlEntities(it.trim()) }
                        ?: title

                    VideoLesson(
                        id = "yt_${playlistId}_$vidId",
                        title = title,
                        skillCategory = inferSkill(title, fallbackSkill),
                        topic = "${fallbackTitle.take(26)} • Ep ${index + 1}",
                        description = desc.take(300),
                        duration = "Lesson ${index + 1}",
                        thumbnailUrl = "https://i.ytimg.com/vi/$vidId/hqdefault.jpg",
                        videoUrl = "https://www.youtube.com/watch?v=$vidId&list=$playlistId",
                        youtubeVideoId = vidId,
                        playlistId = playlistId,
                        contentType = "VIDEO",
                        channelTitle = author,
                        viewCountLabel = "Playlist Episode",
                        sourceType = "YOUTUBE"
                    )
                }
            }
        } catch (e: Exception) {
            Log.d(TAG, "YouTube RSS feed failed: ${e.message}")
            emptyList()
        }
    }

    private fun fetchPlaylistHtmlEpisodes(
        playlistId: String,
        fallbackSkill: String,
        fallbackTitle: String
    ): List<VideoLesson> {
        return try {
            val url = "https://www.youtube.com/playlist?list=${URLEncoder.encode(playlistId, "UTF-8")}"
            val request = Request.Builder()
                .url(url)
                .header(
                    "User-Agent",
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
                )
                .build()
            webClient.newCall(request).execute().use { response ->
                val html = response.body?.string().orEmpty()
                val jsonStr = extractYtInitialDataJson(html) ?: return emptyList()
                val root = JSONObject(jsonStr)
                val episodes = mutableListOf<VideoLesson>()
                collectPlaylistVideoRenderers(root, playlistId, fallbackSkill, fallbackTitle, episodes)
                episodes.distinctBy { it.youtubeVideoId }
            }
        } catch (e: Exception) {
            Log.d(TAG, "YouTube playlist HTML parse failed: ${e.message}")
            emptyList()
        }
    }

    private fun extractYtInitialDataJson(html: String): String? {
        val marker = "var ytInitialData = "
        val startIdx = html.indexOf(marker).takeIf { it >= 0 }
            ?: html.indexOf("ytInitialData = ").takeIf { it >= 0 }?.let { it + "ytInitialData = ".length - marker.length }
            ?: return null
        val jsonStart = html.indexOf('{', startIdx)
        if (jsonStart < 0) return null
        var depth = 0
        var inString = false
        var escaped = false
        for (i in jsonStart until html.length) {
            val ch = html[i]
            if (escaped) {
                escaped = false
                continue
            }
            if (ch == '\\' && inString) {
                escaped = true
                continue
            }
            if (ch == '"') {
                inString = !inString
                continue
            }
            if (!inString) {
                if (ch == '{') depth++
                else if (ch == '}') {
                    depth--
                    if (depth == 0) {
                        return html.substring(jsonStart, i + 1)
                    }
                }
            }
        }
        return null
    }

    private fun collectYtRenderers(
        node: Any?,
        out: MutableList<VideoLesson>,
        skillFilter: String
    ) {
        if (out.size >= 20) return
        when (node) {
            is JSONObject -> {
                if (node.has("videoRenderer")) {
                    parseVideoRenderer(node.getJSONObject("videoRenderer"), skillFilter)?.let { out.add(it) }
                }
                if (node.has("playlistRenderer")) {
                    parsePlaylistRenderer(node.getJSONObject("playlistRenderer"), skillFilter)?.let { out.add(it) }
                }
                val keys = node.keys()
                while (keys.hasNext()) {
                    val key = keys.next()
                    if (key != "videoRenderer" && key != "playlistRenderer") {
                        collectYtRenderers(node.get(key), out, skillFilter)
                    }
                }
            }
            is JSONArray -> {
                for (i in 0 until node.length()) {
                    collectYtRenderers(node.get(i), out, skillFilter)
                }
            }
        }
    }

    private fun collectPlaylistVideoRenderers(
        node: Any?,
        playlistId: String,
        fallbackSkill: String,
        fallbackTitle: String,
        out: MutableList<VideoLesson>
    ) {
        if (out.size >= 25) return
        when (node) {
            is JSONObject -> {
                if (node.has("playlistVideoRenderer")) {
                    val v = node.getJSONObject("playlistVideoRenderer")
                    val vidId = v.optString("videoId")
                    if (vidId.isNotBlank()) {
                        val title = readRunsText(v.optJSONObject("title")).ifBlank { "Episode ${out.size + 1}" }
                        val duration = v.optJSONObject("lengthText")?.optString("simpleText").orEmpty()
                        val author = readRunsText(v.optJSONObject("shortBylineText")).ifBlank { "YouTube IELTS" }
                        out.add(
                            VideoLesson(
                                id = "yt_${playlistId}_$vidId",
                                title = title,
                                skillCategory = inferSkill(title, fallbackSkill),
                                topic = "${fallbackTitle.take(26)} • Ep ${out.size + 1}",
                                description = title,
                                duration = duration.ifBlank { "Lesson" },
                                thumbnailUrl = "https://i.ytimg.com/vi/$vidId/hqdefault.jpg",
                                videoUrl = "https://www.youtube.com/watch?v=$vidId&list=$playlistId",
                                youtubeVideoId = vidId,
                                playlistId = playlistId,
                                contentType = "VIDEO",
                                channelTitle = author,
                                viewCountLabel = "Episode ${out.size + 1}",
                                sourceType = "YOUTUBE"
                            )
                        )
                    }
                }
                val keys = node.keys()
                while (keys.hasNext()) {
                    val key = keys.next()
                    if (key != "playlistVideoRenderer") {
                        collectPlaylistVideoRenderers(node.get(key), playlistId, fallbackSkill, fallbackTitle, out)
                    }
                }
            }
            is JSONArray -> {
                for (i in 0 until node.length()) {
                    collectPlaylistVideoRenderers(node.get(i), playlistId, fallbackSkill, fallbackTitle, out)
                }
            }
        }
    }

    private fun parseVideoRenderer(v: JSONObject, skillFilter: String): VideoLesson? {
        val videoId = v.optString("videoId")
        if (videoId.isBlank()) return null
        val title = readRunsText(v.optJSONObject("title")).ifBlank { return null }
        val channel = readRunsText(v.optJSONObject("ownerText")).ifBlank {
            readRunsText(v.optJSONObject("shortBylineText")).ifBlank { "YouTube IELTS" }
        }
        val duration = v.optJSONObject("lengthText")?.optString("simpleText").orEmpty()
        val viewText = v.optJSONObject("shortViewCountText")?.optString("simpleText")
            ?: v.optJSONObject("viewCountText")?.optString("simpleText").orEmpty()

        return VideoLesson(
            id = "yt_$videoId",
            title = title,
            skillCategory = inferSkill(title, skillFilter),
            topic = channel,
            description = "IELTS strategy & guided lesson by $channel.",
            duration = duration.ifBlank { "10:00" },
            thumbnailUrl = "https://i.ytimg.com/vi/$videoId/hqdefault.jpg",
            videoUrl = "https://www.youtube.com/watch?v=$videoId",
            youtubeVideoId = videoId,
            playlistId = null,
            contentType = "VIDEO",
            channelTitle = channel,
            viewCountLabel = viewText.ifBlank { "YouTube" },
            sourceType = "YOUTUBE"
        )
    }

    private fun parsePlaylistRenderer(p: JSONObject, skillFilter: String): VideoLesson? {
        val playlistId = p.optString("playlistId")
        if (playlistId.isBlank()) return null
        val title = p.optJSONObject("title")?.optString("simpleText").orEmpty()
            .ifBlank { readRunsText(p.optJSONObject("title")) }
        if (title.isBlank()) return null
        val channel = readRunsText(p.optJSONObject("shortBylineText")).ifBlank { "YouTube Course" }
        val countText = p.optString("videoCount").ifBlank {
            readRunsText(p.optJSONObject("videoCountText"))
        }
        val countNum = Regex("\\d+").find(countText)?.value?.toIntOrNull() ?: 5
        val thumb = p.optJSONArray("thumbnails")
            ?.optJSONObject(0)
            ?.optJSONArray("thumbnails")
            ?.optJSONObject(0)
            ?.optString("url").orEmpty()

        return VideoLesson(
            id = "yt_pl_$playlistId",
            title = title,
            skillCategory = inferSkill(title, skillFilter),
            topic = channel,
            description = "YouTube IELTS playlist ($countNum videos). Tap to load episodes & play inside the course queue.",
            duration = "$countNum videos",
            thumbnailUrl = thumb,
            videoUrl = "https://www.youtube.com/playlist?list=$playlistId",
            youtubeVideoId = null,
            playlistId = playlistId,
            contentType = "PLAYLIST",
            channelTitle = channel,
            viewCountLabel = "$countNum episodes",
            episodeCount = countNum,
            sourceType = "YOUTUBE"
        )
    }

    private fun readRunsText(obj: JSONObject?): String {
        if (obj == null) return ""
        val simple = obj.optString("simpleText")
        if (simple.isNotBlank()) return LocationMediaUtils.decodeHtmlEntities(simple)
        val runs = obj.optJSONArray("runs") ?: return ""
        val sb = StringBuilder()
        for (i in 0 until runs.length()) {
            sb.append(runs.optJSONObject(i)?.optString("text").orEmpty())
        }
        return LocationMediaUtils.decodeHtmlEntities(sb.toString().trim())
    }

    private fun extractVideoIdFromPipedUrl(url: String): String? {
        val watchMatch = Regex("[?&]v=([A-Za-z0-9_-]{11})").find(url)
        if (watchMatch != null) return watchMatch.groupValues[1]
        return LocationMediaUtils.extractYouTubeVideoId(url)
    }

    private fun extractPlaylistIdFromUrl(url: String): String? {
        val match = Regex("[?&]list=([A-Za-z0-9_-]{10,})").find(url)
        if (match != null) return match.groupValues[1]
        return LocationMediaUtils.extractYouTubePlaylistId(url)
    }

    private fun buildSearchTerm(query: String, skillFilter: String): String {
        val trimmed = query.trim()
        return when {
            trimmed.isNotBlank() && skillFilter != "All" -> "IELTS $skillFilter $trimmed"
            trimmed.isNotBlank() -> "IELTS $trimmed"
            skillFilter != "All" -> "IELTS $skillFilter band 8 tips course"
            else -> "IELTS Academic preparation course listening reading writing speaking"
        }
    }

    private fun inferSkill(title: String, selectedSkill: String): String {
        if (selectedSkill != "All") return selectedSkill
        val lower = title.lowercase()
        return when {
            "listening" in lower -> "Listening"
            "reading" in lower -> "Reading"
            "writing" in lower || "essay" in lower || "task 1" in lower || "task 2" in lower -> "Writing"
            "speaking" in lower || "cue card" in lower || "pronunciation" in lower -> "Speaking"
            else -> "Full Course"
        }
    }

    /**
     * Builds structured multi-episode IELTS Courses out of curated offline/online playable lessons
     * so students always have complete Courses & Playlists even offline.
     */
    fun buildCuratedStructuredCourses(baseLessons: List<VideoLesson>): List<VideoLesson> {
        if (baseLessons.isEmpty()) return emptyList()
        val listening = baseLessons.filter { it.skillCategory.equals("Listening", ignoreCase = true) }
        val reading = baseLessons.filter { it.skillCategory.equals("Reading", ignoreCase = true) }
        val writing = baseLessons.filter { it.skillCategory.equals("Writing", ignoreCase = true) }
        val speaking = baseLessons.filter { it.skillCategory.equals("Speaking", ignoreCase = true) }

        val courses = mutableListOf<VideoLesson>()

        courses.add(
            VideoLesson(
                id = "course_complete_band8",
                title = "Complete Academic IELTS Band 8+ Masterclass",
                skillCategory = "Full Course",
                topic = "4-Skill Structured Course",
                description = "Full guided curriculum across Listening, Reading, Writing Task 1/2, and Speaking Cue Cards with chapter bookmarks and offline downloads.",
                duration = "${baseLessons.size} Modules",
                thumbnailUrl = baseLessons.first().thumbnailUrl,
                videoUrl = baseLessons.first().videoUrl,
                contentType = "COURSE",
                channelTitle = "IELTS Prep BD Academy",
                viewCountLabel = "${baseLessons.size} Episodes",
                episodeCount = baseLessons.size,
                episodes = baseLessons,
                sourceType = baseLessons.first().sourceType
            )
        )

        if (listening.isNotEmpty() || reading.isNotEmpty()) {
            val lrEpisodes = listening + reading
            courses.add(
                VideoLesson(
                    id = "playlist_listening_reading_bootcamp",
                    title = "Listening Traps & Reading Speed Bootcamp",
                    skillCategory = "Reading",
                    topic = "Curated Study Playlist",
                    description = "Conquer Section 1–4 distractors, map labelling, skimming/scanning, and True/False/Not Given logic.",
                    duration = "${lrEpisodes.size} Episodes",
                    thumbnailUrl = lrEpisodes.first().thumbnailUrl,
                    videoUrl = lrEpisodes.first().videoUrl,
                    contentType = "PLAYLIST",
                    channelTitle = "IELTS Prep BD",
                    viewCountLabel = "${lrEpisodes.size} Episodes",
                    episodeCount = lrEpisodes.size,
                    episodes = lrEpisodes,
                    sourceType = lrEpisodes.first().sourceType
                )
            )
        }

        if (writing.isNotEmpty() || speaking.isNotEmpty()) {
            val wsEpisodes = writing + speaking
            courses.add(
                VideoLesson(
                    id = "course_writing_speaking_clinic",
                    title = "Writing Task 1 & Speaking Cue Card Clinic",
                    skillCategory = "Speaking",
                    topic = "Production Skills Course",
                    description = "Master overview paragraphs, trend verbs, and 2-minute cue card storytelling fluency.",
                    duration = "${wsEpisodes.size} Modules",
                    thumbnailUrl = wsEpisodes.first().thumbnailUrl,
                    videoUrl = wsEpisodes.first().videoUrl,
                    contentType = "COURSE",
                    channelTitle = "IELTS Prep BD",
                    viewCountLabel = "${wsEpisodes.size} Episodes",
                    episodeCount = wsEpisodes.size,
                    episodes = wsEpisodes,
                    sourceType = wsEpisodes.first().sourceType
                )
            )
        }

        return courses
    }
}
