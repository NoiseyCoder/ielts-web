package com.example.ui.lessons

import android.content.Context
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.api.KeyFreeYouTubeService
import com.example.data.models.DiscussionComment
import com.example.data.models.DownloadState
import com.example.data.models.DownloadStatus
import com.example.data.models.LessonProgress
import com.example.data.models.ReactionSummary
import com.example.data.models.VideoLesson
import com.example.data.repository.CommunityRepository
import com.example.data.repository.FirestoreRepository
import com.example.data.repository.UserPreferencesRepository
import com.example.data.service.DownloadResult
import com.example.data.service.LessonDownloader
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class VideoLessonsUiState(
    val lessons: List<VideoLesson> = emptyList(),
    val selectedSkill: String = "All", // "All", "Listening", "Reading", "Writing", "Speaking", "Full Course"
    val selectedContentType: String = "All", // "All", "Videos", "Playlists", "Courses"
    val searchQuery: String = "",
    val lessonProgressMap: Map<String, LessonProgress> = emptyMap(),
    val downloadStateMap: Map<String, DownloadState> = emptyMap(),
    val currentPlayingLesson: VideoLesson? = null,
    val currentQueueTitle: String? = null,
    val currentEpisodeQueue: List<VideoLesson> = emptyList(),
    val isLoading: Boolean = false,
    val isSearchingYouTube: Boolean = false,
    val isExpandingPlaylistId: String? = null,
    val youTubeStatusMessage: String? = null,
    val currentReactions: ReactionSummary = ReactionSummary(),
    val currentComments: List<DiscussionComment> = emptyList(),
    val isPostingComment: Boolean = false,
    val communityMessage: String? = null,
    val errorMessage: String? = null
)

class VideoLessonsViewModel(
    private val firestoreRepository: FirestoreRepository,
    private val userPreferencesRepository: UserPreferencesRepository,
    private val communityRepository: CommunityRepository,
    private val currentUserId: String
) : ViewModel() {

    private val _uiState = MutableStateFlow(VideoLessonsUiState())
    val uiState: StateFlow<VideoLessonsUiState> = _uiState.asStateFlow()

    private var curatedLessonsCache: List<VideoLesson> = emptyList()
    private var liveYouTubeLoadedOnce = false
    private var reactionsJob: Job? = null
    private var commentsJob: Job? = null

    fun loadData(context: Context) {
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isLoading = curatedLessonsCache.isEmpty(),
                    errorMessage = null
                )
            }
            try {
                val baseLessons = firestoreRepository.fetchVideoLessons()
                curatedLessonsCache = baseLessons
                val structuredCourses = KeyFreeYouTubeService.buildCuratedStructuredCourses(baseLessons)
                val progressMap = firestoreRepository.fetchUserLessonProgress(currentUserId)

                // Immediately show curated courses + lessons so UI renders smoothly
                val initialCombined = (structuredCourses + baseLessons).distinctBy { it.id }
                _uiState.update {
                    it.copy(
                        lessons = initialCombined,
                        lessonProgressMap = progressMap,
                        downloadStateMap = buildDownloadStates(context, initialCombined),
                        isLoading = false
                    )
                }

                // Fetch live key-free YouTube videos & playlists in background without blocking
                if (!liveYouTubeLoadedOnce) {
                    val ytItems = KeyFreeYouTubeService.searchVideosAndPlaylists(
                        query = _uiState.value.searchQuery,
                        skillFilter = _uiState.value.selectedSkill,
                        includePlaylists = true
                    )
                    if (ytItems.isNotEmpty()) {
                        liveYouTubeLoadedOnce = true
                        val fullCombined = (structuredCourses + ytItems + baseLessons).distinctBy { it.id }
                        _uiState.update {
                            it.copy(
                                lessons = fullCombined,
                                downloadStateMap = buildDownloadStates(context, fullCombined),
                                youTubeStatusMessage = "Loaded ${ytItems.size} key-free YouTube videos & playlists"
                            )
                        }
                    }
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        errorMessage = "Failed to load video lessons: ${e.message}"
                    )
                }
            }
        }
    }

    fun onSearchQueryChanged(query: String) {
        _uiState.update { it.copy(searchQuery = query) }
    }

    fun setSelectedSkill(skill: String) {
        _uiState.update { it.copy(selectedSkill = skill) }
    }

    fun setSelectedContentType(contentType: String) {
        _uiState.update { it.copy(selectedContentType = contentType) }
    }

    fun searchYouTubeLessons(context: Context, customQuery: String = _uiState.value.searchQuery) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSearchingYouTube = true, errorMessage = null) }
            try {
                val ytItems = KeyFreeYouTubeService.searchVideosAndPlaylists(
                    query = customQuery,
                    skillFilter = _uiState.value.selectedSkill,
                    includePlaylists = true
                )
                val baseLessons = curatedLessonsCache.ifEmpty { firestoreRepository.fetchVideoLessons() }
                val structuredCourses = KeyFreeYouTubeService.buildCuratedStructuredCourses(baseLessons)
                val combined = (ytItems + structuredCourses + baseLessons).distinctBy { it.id }
                val downloadStates = buildDownloadStates(context, combined)

                _uiState.update {
                    it.copy(
                        lessons = combined,
                        downloadStateMap = downloadStates,
                        isSearchingYouTube = false,
                        youTubeStatusMessage = if (ytItems.isNotEmpty()) {
                            "Found ${ytItems.size} key-free YouTube videos & playlists for \"${customQuery.ifBlank { _uiState.value.selectedSkill }}\""
                        } else null,
                        errorMessage = if (ytItems.isEmpty()) {
                            "No live YouTube matches right now for \"${customQuery.ifBlank { _uiState.value.selectedSkill }}\". Showing curated courses & lessons."
                        } else null
                    )
                }
            } catch (e: Exception) {
                Log.e("VideoLessonsViewModel", "Key-free YouTube search failed: ${e.message}", e)
                _uiState.update {
                    it.copy(
                        isSearchingYouTube = false,
                        errorMessage = "Search error: ${e.localizedMessage ?: "Network unavailable"}"
                    )
                }
            }
        }
    }

    fun openLessonOrCollection(
        item: VideoLesson,
        onReadyToPlay: (VideoLesson) -> Unit
    ) {
        if (item.episodes.isNotEmpty()) {
            val firstEp = item.episodes.first()
                _uiState.update {
                    it.copy(
                        currentPlayingLesson = firstEp,
                        currentQueueTitle = item.title,
                        currentEpisodeQueue = item.episodes
                    )
                }
                observeLessonCommunity(firstEp.id)
                onReadyToPlay(firstEp)
                return
            }

            val plId = item.playlistId
            if (!plId.isNullOrBlank() && (item.contentType == "PLAYLIST" || item.contentType == "COURSE")) {
                viewModelScope.launch {
                    _uiState.update { it.copy(isExpandingPlaylistId = item.id, errorMessage = null) }
                    val episodes = KeyFreeYouTubeService.fetchPlaylistEpisodes(
                        playlistId = plId,
                        fallbackSkill = item.skillCategory,
                        fallbackTitle = item.title
                    )
                    if (episodes.isNotEmpty()) {
                        val firstEp = episodes.first()
                        _uiState.update {
                            it.copy(
                                isExpandingPlaylistId = null,
                                currentPlayingLesson = firstEp,
                                currentQueueTitle = item.title,
                                currentEpisodeQueue = episodes
                            )
                        }
                        observeLessonCommunity(firstEp.id)
                        onReadyToPlay(firstEp)
                    } else {
                        _uiState.update {
                            it.copy(
                                isExpandingPlaylistId = null,
                                errorMessage = "Could not load playlist episodes for \"${item.title}\"."
                            )
                        }
                    }
                }
                return
            }

            _uiState.update {
                it.copy(
                    currentPlayingLesson = item,
                    currentQueueTitle = null,
                    currentEpisodeQueue = emptyList()
                )
            }
            observeLessonCommunity(item.id)
            onReadyToPlay(item)
        }

    fun selectEpisodeFromQueue(episode: VideoLesson) {
        _uiState.update { it.copy(currentPlayingLesson = episode) }
        observeLessonCommunity(episode.id)
    }

    fun playNextEpisode() {
        val state = _uiState.value
        val queue = state.currentEpisodeQueue
        val current = state.currentPlayingLesson ?: return
        val idx = queue.indexOfFirst { it.id == current.id }
        if (idx >= 0 && idx + 1 < queue.size) {
            val nextEp = queue[idx + 1]
            _uiState.update { it.copy(currentPlayingLesson = nextEp) }
            observeLessonCommunity(nextEp.id)
        }
    }

    fun playPreviousEpisode() {
        val state = _uiState.value
        val queue = state.currentEpisodeQueue
        val current = state.currentPlayingLesson ?: return
        val idx = queue.indexOfFirst { it.id == current.id }
        if (idx > 0) {
            val prevEp = queue[idx - 1]
            _uiState.update { it.copy(currentPlayingLesson = prevEp) }
            observeLessonCommunity(prevEp.id)
        }
    }

    private fun buildDownloadStates(context: Context, lessons: List<VideoLesson>): Map<String, DownloadState> {
        val downloader = LessonDownloader(context)
        val states = mutableMapOf<String, DownloadState>()
        lessons.forEach { lesson ->
            if (lesson.sourceType == "YOUTUBE" || lesson.youtubeVideoId != null || lesson.contentType != "VIDEO") {
                states[lesson.id] = DownloadState(status = DownloadStatus.NOT_DOWNLOADED)
            } else {
                val localFile = downloader.getDownloadedFile(lesson.id)
                if (localFile != null) {
                    states[lesson.id] = DownloadState(
                        status = DownloadStatus.DOWNLOADED,
                        progressPercent = 100,
                        localFilePath = localFile.absolutePath
                    )
                } else {
                    states[lesson.id] = DownloadState(status = DownloadStatus.NOT_DOWNLOADED)
                }
            }
        }
        return states
    }

    fun downloadLesson(context: Context, lesson: VideoLesson) {
        if (lesson.sourceType == "YOUTUBE" || lesson.youtubeVideoId != null || lesson.contentType != "VIDEO") return
        val downloader = LessonDownloader(context)

        viewModelScope.launch {
            _uiState.update { state ->
                val updatedMap = state.downloadStateMap.toMutableMap()
                updatedMap[lesson.id] = DownloadState(
                    status = DownloadStatus.DOWNLOADING,
                    progressPercent = 0
                )
                state.copy(downloadStateMap = updatedMap)
            }

            downloader.downloadVideo(lesson.id, lesson.videoUrl).collect { result ->
                when (result) {
                    is DownloadResult.Progress -> {
                        _uiState.update { state ->
                            val updatedMap = state.downloadStateMap.toMutableMap()
                            updatedMap[lesson.id] = DownloadState(
                                status = DownloadStatus.DOWNLOADING,
                                progressPercent = result.percent
                            )
                            state.copy(downloadStateMap = updatedMap)
                        }
                    }
                    is DownloadResult.Success -> {
                        _uiState.update { state ->
                            val updatedMap = state.downloadStateMap.toMutableMap()
                            updatedMap[lesson.id] = DownloadState(
                                status = DownloadStatus.DOWNLOADED,
                                progressPercent = 100,
                                localFilePath = result.localFile.absolutePath
                            )
                            state.copy(downloadStateMap = updatedMap)
                        }
                    }
                    is DownloadResult.Error -> {
                        _uiState.update { state ->
                            val updatedMap = state.downloadStateMap.toMutableMap()
                            updatedMap[lesson.id] = DownloadState(
                                status = DownloadStatus.ERROR,
                                errorMessage = result.message
                            )
                            state.copy(
                                downloadStateMap = updatedMap,
                                errorMessage = result.message
                            )
                        }
                    }
                }
            }
        }
    }

    fun deleteDownloadedLesson(context: Context, lessonId: String) {
        val downloader = LessonDownloader(context)
        downloader.deleteDownloadedFile(lessonId)
        _uiState.update { state ->
            val updatedMap = state.downloadStateMap.toMutableMap()
            updatedMap[lessonId] = DownloadState(status = DownloadStatus.NOT_DOWNLOADED)
            state.copy(downloadStateMap = updatedMap)
        }
    }

    fun selectLessonForPlayback(lesson: VideoLesson) {
        _uiState.update {
            it.copy(
                currentPlayingLesson = lesson,
                currentQueueTitle = null,
                currentEpisodeQueue = emptyList()
            )
        }
        observeLessonCommunity(lesson.id)
    }

    fun observeLessonCommunity(lessonId: String) {
        reactionsJob?.cancel()
        commentsJob?.cancel()
        _uiState.update {
            it.copy(
                currentReactions = ReactionSummary(),
                currentComments = emptyList(),
                communityMessage = null
            )
        }
        reactionsJob = viewModelScope.launch {
            communityRepository.observeReactions(lessonId, currentUserId).collect { summary ->
                _uiState.update { it.copy(currentReactions = summary) }
            }
        }
        commentsJob = viewModelScope.launch {
            communityRepository.observeComments(lessonId).collect { comments ->
                _uiState.update { it.copy(currentComments = comments) }
            }
        }
    }

    fun toggleLessonReaction(reactionType: String) {
        val lesson = _uiState.value.currentPlayingLesson ?: return
        viewModelScope.launch {
            val result = communityRepository.toggleReaction(
                targetId = lesson.id,
                targetType = "LESSON",
                reactionType = reactionType
            )
            result.onFailure { err ->
                _uiState.update {
                    it.copy(communityMessage = err.localizedMessage ?: "Sign in to react to lessons.")
                }
            }
        }
    }

    fun postLessonComment(text: String) {
        val lesson = _uiState.value.currentPlayingLesson ?: return
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return
        viewModelScope.launch {
            _uiState.update { it.copy(isPostingComment = true, communityMessage = null) }
            val profile = userPreferencesRepository.userProfileFlow.first()
            val displayName = profile.displayName.ifBlank {
                profile.phone.ifBlank { "IELTS Student" }
            }
            val result = communityRepository.postComment(
                targetId = lesson.id,
                targetType = "LESSON",
                text = trimmed,
                authorName = displayName,
                authorUsername = profile.username
            )
            result.fold(
                onSuccess = {
                    _uiState.update { it.copy(isPostingComment = false) }
                },
                onFailure = { err ->
                    _uiState.update {
                        it.copy(
                            isPostingComment = false,
                            communityMessage = err.localizedMessage ?: "Failed to post comment."
                        )
                    }
                }
            )
        }
    }

    fun deleteLessonComment(commentId: String) {
        viewModelScope.launch {
            val result = communityRepository.deleteComment(commentId)
            result.onFailure { err ->
                _uiState.update {
                    it.copy(communityMessage = err.localizedMessage ?: "Unable to delete comment.")
                }
            }
        }
    }

    fun clearCommunityMessage() {
        _uiState.update { it.copy(communityMessage = null) }
    }

    fun updateLessonProgress(lessonId: String, currentPosMs: Long, durationMs: Long) {
        if (durationMs <= 0L) return
        viewModelScope.launch {
            val userId = currentUserId

            val existingProgress = _uiState.value.lessonProgressMap[lessonId]
            val maxPos = maxOf(currentPosMs, existingProgress?.lastPositionMs ?: 0L)
            val isCompleted = existingProgress?.completed == true || (durationMs > 0 && maxPos >= (durationMs * 0.9))

            val newProgress = LessonProgress(
                lessonId = lessonId,
                lastPositionMs = maxPos,
                durationMs = durationMs,
                completed = isCompleted,
                lastUpdatedTimestamp = System.currentTimeMillis()
            )

            _uiState.update { state ->
                val updatedMap = state.lessonProgressMap.toMutableMap()
                updatedMap[lessonId] = newProgress
                state.copy(lessonProgressMap = updatedMap)
            }

            firestoreRepository.saveUserLessonProgress(userId, newProgress)
        }
    }

    fun clearError() {
        _uiState.update { it.copy(errorMessage = null) }
    }
}
