package com.example.ui.lessons

import android.annotation.SuppressLint
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.annotation.OptIn
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import com.example.data.api.LocationMediaUtils
import com.example.data.models.DiscussionComment
import com.example.data.models.VideoLesson
import com.example.data.service.LessonDownloader
import com.example.data.service.MediaPlayerUtils
import com.example.ui.util.openExternal
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private class YouTubePlayerJsBridge(
    private val onReady: () -> Unit,
    private val onProgress: (currentMs: Long, durationMs: Long) -> Unit,
    private val onPlayerError: (Int) -> Unit
) {
    private val mainHandler = Handler(Looper.getMainLooper())

    @JavascriptInterface
    fun onReady() {
        mainHandler.post {
            onReady.invoke()
        }
    }

    @JavascriptInterface
    fun onTimeUpdate(currentSeconds: Double, durationSeconds: Double) {
        val currentMs = (currentSeconds * 1000.0).toLong().coerceAtLeast(0L)
        val durationMs = (durationSeconds * 1000.0).toLong().coerceAtLeast(0L)
        mainHandler.post {
            onProgress(currentMs, durationMs)
        }
    }

    @JavascriptInterface
    fun onError(code: Int) {
        mainHandler.post {
            onPlayerError(code)
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@OptIn(UnstableApi::class)
@Composable
fun VideoLessonPlayerScreen(
    lesson: VideoLesson?,
    viewModel: VideoLessonsViewModel,
    uiState: VideoLessonsUiState,
    currentUserId: String = "",
    isGuestMode: Boolean = false,
    onBack: () -> Unit,
    modifier: Modifier = Modifier
) {
    if (lesson == null) return

    val context = LocalContext.current
    val progress = uiState.lessonProgressMap[lesson.id]

    val youtubeVideoId = remember(lesson.id, lesson.youtubeVideoId, lesson.videoUrl) {
        lesson.youtubeVideoId ?: LocationMediaUtils.extractYouTubeVideoId(lesson.videoUrl)
    }
    val isYouTubeLesson = !youtubeVideoId.isNullOrBlank()

    // Determine if we play local offline MP4 file or remote stream
    val localFile = remember(lesson.id, isYouTubeLesson) {
        if (isYouTubeLesson) null else LessonDownloader(context).getDownloadedFile(lesson.id)
    }
    val isOfflinePlayback = localFile != null && localFile.exists()
    val videoUri = remember(lesson.id, isOfflinePlayback, isYouTubeLesson, lesson.videoUrl) {
        if (isOfflinePlayback && localFile != null) Uri.fromFile(localFile)
        else Uri.parse(lesson.videoUrl)
    }

    var isVideoError by remember(lesson.id) { mutableStateOf(false) }
    var isPlayerLoading by remember(lesson.id) { mutableStateOf(true) }
    var useDirectEmbedFallback by remember(lesson.id) { mutableStateOf(false) }
    var useMobileWatchPage by remember(lesson.id) { mutableStateOf(true) }
    var errorMessageState by remember(lesson.id) { mutableStateOf<String?>(null) }
    var webViewFailed by remember(lesson.id) { mutableStateOf(false) }
    var currentPositionMs by remember(lesson.id) { mutableLongStateOf(progress?.lastPositionMs ?: 0L) }
    var totalDurationMs by remember(lesson.id) { mutableLongStateOf(progress?.durationMs ?: 0L) }

    var exoPlayer by remember { mutableStateOf<ExoPlayer?>(null) }
    var ytWebView by remember { mutableStateOf<WebView?>(null) }
    var playbackSpeed by remember { mutableFloatStateOf(1.0f) }

    LifecycleEventEffect(Lifecycle.Event.ON_PAUSE) {
        exoPlayer?.let { if (it.isPlaying) it.pause() }
        ytWebView?.evaluateJavascript("if (window.pauseYt) window.pauseYt();", null)
    }

    // ExoPlayer initialization only for MP4/non-YouTube lessons
    if (!isYouTubeLesson) {
        DisposableEffect(videoUri) {
            val player = MediaPlayerUtils.createResilientExoPlayer(context).apply {
                val mediaItem = MediaItem.fromUri(videoUri)
                setMediaItem(mediaItem)
                prepare()
                if (progress?.lastPositionMs != null && progress.lastPositionMs > 0L) {
                    seekTo(progress.lastPositionMs)
                }
                playWhenReady = true

                addListener(object : Player.Listener {
                    override fun onPlaybackStateChanged(playbackState: Int) {
                        isPlayerLoading = playbackState == Player.STATE_BUFFERING || playbackState == Player.STATE_IDLE
                        if (playbackState == Player.STATE_READY) {
                            totalDurationMs = duration.coerceAtLeast(0L)
                            isVideoError = false
                        } else if (playbackState == Player.STATE_ENDED) {
                            viewModel.updateLessonProgress(
                                lessonId = lesson.id,
                                currentPosMs = duration.coerceAtLeast(0L),
                                durationMs = duration.coerceAtLeast(0L)
                            )
                        }
                    }

                    override fun onPlayerError(error: androidx.media3.common.PlaybackException) {
                        isPlayerLoading = false
                        isVideoError = true
                        errorMessageState = "Video playback failed: ${error.localizedMessage ?: "Codec/Network Error"}"
                    }
                })
            }

            exoPlayer = player

            onDispose {
                player.let {
                    val finalPos = it.currentPosition.coerceAtLeast(0L)
                    val finalDur = it.duration.coerceAtLeast(0L)
                    viewModel.updateLessonProgress(lesson.id, finalPos, finalDur)
                    it.release()
                }
                exoPlayer = null
            }
        }

        LaunchedEffect(exoPlayer) {
            while (true) {
                delay(3000)
                exoPlayer?.let { player ->
                    if (player.isPlaying) {
                        currentPositionMs = player.currentPosition.coerceAtLeast(0L)
                        totalDurationMs = player.duration.coerceAtLeast(0L)
                        viewModel.updateLessonProgress(lesson.id, currentPositionMs, totalDurationMs)
                    }
                }
            }
        }
    }

    val latestViewModel by rememberUpdatedState(viewModel)
    val ytBridge = remember(lesson.id) {
        YouTubePlayerJsBridge(
            onReady = {
                isPlayerLoading = false
                isVideoError = false
            },
            onProgress = { posMs, durMs ->
                isPlayerLoading = false
                currentPositionMs = posMs
                if (durMs > 0L) {
                    totalDurationMs = durMs
                    latestViewModel.updateLessonProgress(lesson.id, posMs, durMs)
                }
            },
            onPlayerError = { code ->
                isPlayerLoading = false
                isVideoError = true
                errorMessageState = when (code) {
                    101, 150, 153 -> "This YouTube video restricts standard embed (Error $code). Tap 'Direct Embed' or 'Open YouTube' below."
                    2, 5 -> "YouTube player encountered a playback error (Code $code)."
                    100 -> "This YouTube video was removed or made private."
                    else -> "Embedded YouTube player unavailable (Code $code). Try Direct Embed or Open YouTube."
                }
            }
        )
    }

    Scaffold(
        modifier = modifier.fillMaxSize(),
        containerColor = MaterialTheme.colorScheme.background
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
        ) {
            // Header Bar
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f)
                ) {
                    IconButton(
                        onClick = onBack,
                        modifier = Modifier
                            .size(40.dp)
                            .clip(CircleShape)
                            .background(MaterialTheme.colorScheme.surfaceVariant)
                            .testTag("player_back_button")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = "Back",
                            tint = MaterialTheme.colorScheme.onSurface
                        )
                    }

                    Spacer(modifier = Modifier.width(12.dp))

                    Column {
                        Text(
                            text = lesson.skillCategory.uppercase() + " LESSON",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 1.sp
                        )
                        Text(
                            text = lesson.topic.ifEmpty { "Video Lesson" },
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onBackground,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                // Playback Source Pill (YouTube / Offline / Online)
                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = when {
                        isYouTubeLesson -> MaterialTheme.colorScheme.errorContainer
                        isOfflinePlayback -> MaterialTheme.colorScheme.tertiaryContainer
                        else -> MaterialTheme.colorScheme.secondaryContainer
                    }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = when {
                                isYouTubeLesson -> Icons.Default.OndemandVideo
                                isOfflinePlayback -> Icons.Default.OfflinePin
                                else -> Icons.Default.Wifi
                            },
                            contentDescription = null,
                            tint = when {
                                isYouTubeLesson -> MaterialTheme.colorScheme.onErrorContainer
                                isOfflinePlayback -> MaterialTheme.colorScheme.onTertiaryContainer
                                else -> MaterialTheme.colorScheme.onSecondaryContainer
                            },
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = when {
                                isYouTubeLesson -> if (useMobileWatchPage || !useDirectEmbedFallback) "YouTube" else "YT Direct"
                                isOfflinePlayback -> "Offline"
                                else -> "Online"
                            },
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = when {
                                isYouTubeLesson -> MaterialTheme.colorScheme.onErrorContainer
                                isOfflinePlayback -> MaterialTheme.colorScheme.onTertiaryContainer
                                else -> MaterialTheme.colorScheme.onSecondaryContainer
                            }
                        )
                    }
                }
            }

            // Video Player Container
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(16f / 9f)
                    .background(Color.Black)
            ) {
                if (isVideoError) {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(20.dp),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Icon(
                            imageVector = Icons.Default.Error,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.error,
                            modifier = Modifier.size(40.dp)
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            text = errorMessageState ?: "Video playback error occurred",
                            style = MaterialTheme.typography.bodySmall,
                            color = Color.White,
                            fontWeight = FontWeight.Bold
                        )
                        Spacer(modifier = Modifier.height(12.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = {
                                    isVideoError = false
                                    if (isYouTubeLesson) {
                                        webViewFailed = false
                                        if (useMobileWatchPage) {
                                            useMobileWatchPage = false
                                        } else {
                                            useDirectEmbedFallback = !useDirectEmbedFallback
                                        }
                                    } else {
                                        exoPlayer?.prepare()
                                        exoPlayer?.playWhenReady = true
                                    }
                                }
                            ) {
                                Text(if (isYouTubeLesson) "Direct Embed" else "Retry")
                            }
                            if (isYouTubeLesson && youtubeVideoId != null) {
                                OutlinedButton(
                                    onClick = {
                                        context.openExternal(
                                            "https://www.youtube.com/watch?v=$youtubeVideoId",
                                        )
                                    }
                                ) {
                                    Text("Open YouTube", color = Color.White)
                                }
                            }
                        }
                    }
                } else if (isYouTubeLesson && youtubeVideoId != null) {
                    val startSec = ((progress?.lastPositionMs ?: 0L) / 1000L).toInt()
                    val watchUrl = "https://www.youtube.com/watch?v=$youtubeVideoId"

                    Box(modifier = Modifier.fillMaxSize()) {
                        if (useMobileWatchPage) {
                            MobileYouTubePlayer(
                                videoId = youtubeVideoId,
                                startSeconds = startSec,
                                onWebViewReady = { ytWebView = it },
                                onMainFrameError = { webViewFailed = true },
                                modifier = Modifier
                                    .fillMaxSize()
                                    .testTag("youtube_mobile_player_view"),
                            )
                            Surface(
                                onClick = { context.openExternal(watchUrl) },
                                modifier = Modifier
                                    .align(Alignment.TopEnd)
                                    .padding(8.dp),
                                shape = RoundedCornerShape(10.dp),
                                color = Color.Black.copy(alpha = 0.62f),
                            ) {
                                Text(
                                    text = "Open in YouTube",
                                    color = Color.White,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
                                )
                            }
                        } else {
                        val ytHtml = remember(youtubeVideoId, useDirectEmbedFallback) {
                            if (useDirectEmbedFallback) {
                                buildDirectYouTubeEmbedHtml(youtubeVideoId, startSec)
                            } else {
                                buildYouTubeIframeHtml(youtubeVideoId, startSec)
                            }
                        }
                        val baseUrl = if (useDirectEmbedFallback) {
                            "https://www.youtube-nocookie.com"
                        } else {
                            "https://www.youtube.com"
                        }
                        val renderKey = "$youtubeVideoId|$useDirectEmbedFallback"

                        AndroidView(
                            factory = { ctx ->
                                WebView(ctx).apply {
                                    settings.javaScriptEnabled = true
                                    settings.domStorageEnabled = true
                                    settings.mediaPlaybackRequiresUserGesture = false
                                    settings.cacheMode = WebSettings.LOAD_DEFAULT
                                    webChromeClient = WebChromeClient()
                                    webViewClient = object : WebViewClient() {
                                        override fun onReceivedError(
                                            view: WebView?,
                                            request: WebResourceRequest?,
                                            error: WebResourceError?,
                                        ) {
                                            if (request?.isForMainFrame == true) {
                                                webViewFailed = true
                                            }
                                        }

                                        override fun shouldOverrideUrlLoading(
                                            view: WebView?,
                                            request: WebResourceRequest?,
                                        ): Boolean {
                                            val url = request?.url ?: return false
                                            val scheme = url.scheme?.lowercase()
                                            if (scheme != "http" && scheme != "https") return false
                                            if (isYouTubeHost(url.host)) return false
                                            val webContext = view?.context ?: return true
                                            webContext.openExternal(url.toString())
                                            return true
                                        }
                                    }
                                    addJavascriptInterface(ytBridge, "AndroidYouTubeBridge")
                                    tag = renderKey
                                    loadDataWithBaseURL(baseUrl, ytHtml, "text/html", "UTF-8", null)
                                    ytWebView = this
                                }
                            },
                            update = { webView ->
                                ytWebView = webView
                                if (webView.tag != renderKey) {
                                    webView.tag = renderKey
                                    webView.loadDataWithBaseURL(baseUrl, ytHtml, "text/html", "UTF-8", null)
                                }
                            },
                            modifier = Modifier
                                .fillMaxSize()
                                .testTag("youtube_iframe_player_view")
                        )
                        }

                        if (webViewFailed) {
                            Column(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .background(Color.Black.copy(alpha = 0.92f))
                                    .padding(20.dp),
                                verticalArrangement = Arrangement.Center,
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Error,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.error,
                                    modifier = Modifier.size(36.dp)
                                )
                                Spacer(modifier = Modifier.height(8.dp))
                                Text(
                                    text = "Couldn't load the video player",
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White,
                                )
                                Spacer(modifier = Modifier.height(12.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(onClick = { context.openExternal(watchUrl) }) {
                                        Text("Watch on YouTube")
                                    }
                                    OutlinedButton(
                                        onClick = {
                                            webViewFailed = false
                                            ytWebView?.reload()
                                        },
                                    ) {
                                        Text("Retry", color = Color.White)
                                    }
                                }
                            }
                        }
                    }
                } else {
                    AndroidView(
                        factory = { ctx ->
                            PlayerView(ctx).apply {
                                useController = true
                                setShowNextButton(false)
                                setShowPreviousButton(false)
                                setShowFastForwardButton(true)
                                setShowRewindButton(true)
                                player = exoPlayer
                            }
                        },
                        update = { view ->
                            view.player = exoPlayer
                        },
                        modifier = Modifier
                            .fillMaxSize()
                            .testTag("video_player_view")
                    )
                }
            }

            Spacer(modifier = Modifier.height(14.dp))

            // Playlist / Course Episode Queue (when opened from a Course or Playlist)
            val queue = uiState.currentEpisodeQueue
            if (queue.isNotEmpty()) {
                val currentIdx = queue.indexOfFirst { it.id == lesson.id }.coerceAtLeast(0)
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp)
                        .testTag("course_episode_queue_card"),
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.7f))
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "COURSE / PLAYLIST QUEUE",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.primary
                                )
                                Text(
                                    text = "${uiState.currentQueueTitle ?: "Playlist"} (${currentIdx + 1}/${queue.size})",
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }

                            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                FilledTonalIconButton(
                                    onClick = { viewModel.playPreviousEpisode() },
                                    enabled = currentIdx > 0,
                                    modifier = Modifier.size(36.dp).testTag("queue_prev_button")
                                ) {
                                    Icon(Icons.Default.SkipPrevious, contentDescription = "Previous Episode")
                                }
                                FilledTonalIconButton(
                                    onClick = { viewModel.playNextEpisode() },
                                    enabled = currentIdx + 1 < queue.size,
                                    modifier = Modifier.size(36.dp).testTag("queue_next_button")
                                ) {
                                    Icon(Icons.Default.SkipNext, contentDescription = "Next Episode")
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(10.dp))

                        queue.forEachIndexed { index, episode ->
                            val isPlayingNow = episode.id == lesson.id
                            Surface(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 3.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable { viewModel.selectEpisodeFromQueue(episode) }
                                    .testTag("queue_episode_$index"),
                                color = if (isPlayingNow) MaterialTheme.colorScheme.primaryContainer
                                else MaterialTheme.colorScheme.surface.copy(alpha = 0.75f)
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        imageVector = if (isPlayingNow) Icons.Default.PlayArrow else Icons.Default.PlayCircleOutline,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(
                                        text = "${index + 1}. ${episode.title}",
                                        style = MaterialTheme.typography.bodySmall,
                                        fontWeight = if (isPlayingNow) FontWeight.Bold else FontWeight.Normal,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f)
                                    )
                                    if (episode.duration.isNotBlank()) {
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(
                                            text = episode.duration,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(14.dp))
            }

            // Playback Speed Pills & Interactive Video Chapters
            Column(modifier = Modifier.padding(horizontal = 20.dp)) {
                Text(
                    text = "PLAYBACK SPEED",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary,
                    letterSpacing = 1.sp
                )
                Spacer(modifier = Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(0.75f, 1.0f, 1.25f, 1.5f).forEach { speed ->
                        FilterChip(
                            selected = playbackSpeed == speed,
                            onClick = {
                                playbackSpeed = speed
                                if (isYouTubeLesson) {
                                    ytWebView?.evaluateJavascript("if (window.setYtSpeed) window.setYtSpeed($speed);", null)
                                } else {
                                    exoPlayer?.setPlaybackSpeed(speed)
                                }
                            },
                            label = { Text("${speed}x") },
                            modifier = Modifier.testTag("speed_chip_${speed}")
                        )
                    }
                }

                Spacer(modifier = Modifier.height(10.dp))

                Text(
                    text = "CHAPTER JUMP",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary,
                    letterSpacing = 1.sp
                )
                Spacer(modifier = Modifier.height(6.dp))
                val chapters = listOf(
                    0L to "00:00 Intro",
                    15_000L to "00:15 Strategy",
                    30_000L to "00:30 Traps",
                    45_000L to "00:45 Band 8+ Sample"
                )
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    chapters.forEachIndexed { index, (posMs, label) ->
                        val nextPos = chapters.getOrNull(index + 1)?.first ?: Long.MAX_VALUE
                        val isActive = currentPositionMs in posMs until nextPos
                        AssistChip(
                            onClick = {
                                if (isYouTubeLesson) {
                                    ytWebView?.evaluateJavascript("if (window.seekYtTo) window.seekYtTo(${posMs / 1000});", null)
                                } else {
                                    exoPlayer?.seekTo(posMs)
                                }
                                currentPositionMs = posMs
                            },
                            label = { Text(label) },
                            leadingIcon = {
                                Icon(
                                    imageVector = Icons.Default.PlayCircleOutline,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                            },
                            colors = AssistChipDefaults.assistChipColors(
                                containerColor = if (isActive) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface
                            ),
                            modifier = Modifier.testTag("chapter_chip_$index")
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Lesson Info & Details Card
            Column(modifier = Modifier.padding(horizontal = 20.dp)) {
                Text(
                    text = lesson.title,
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onBackground
                )

                Spacer(modifier = Modifier.height(8.dp))

                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = MaterialTheme.colorScheme.primaryContainer
                    ) {
                        Text(
                            text = lesson.skillCategory.uppercase(),
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onPrimaryContainer
                        )
                    }

                    if (lesson.duration.isNotEmpty()) {
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Schedule,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(12.dp)
                                )
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(
                                    text = lesson.duration,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }

                    if (isYouTubeLesson && youtubeVideoId != null) {
                        TextButton(
                            onClick = {
                                webViewFailed = false
                                if (useMobileWatchPage) {
                                    useMobileWatchPage = false
                                } else {
                                    useDirectEmbedFallback = !useDirectEmbedFallback
                                }
                            },
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                            modifier = Modifier.testTag("toggle_youtube_embed_mode")
                        ) {
                            Text(
                                text = when {
                                    useMobileWatchPage -> "Try Embed"
                                    useDirectEmbedFallback -> "IFrame Player"
                                    else -> "Direct Embed"
                                },
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold
                            )
                        }

                        TextButton(
                            onClick = {
                                context.openExternal(
                                    "https://www.youtube.com/watch?v=$youtubeVideoId",
                                )
                            },
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                        ) {
                            Text("Open in YouTube", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
                            Spacer(modifier = Modifier.width(4.dp))
                            Icon(Icons.Default.OpenInNew, contentDescription = null, modifier = Modifier.size(13.dp))
                        }
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))

                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(
                            text = if (lesson.channelTitle.isNotBlank()) {
                                "CHANNEL: ${lesson.channelTitle.uppercase()}"
                            } else {
                                "LESSON SYLLABUS & OVERVIEW"
                            },
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary,
                            letterSpacing = 1.sp
                        )

                        Spacer(modifier = Modifier.height(8.dp))

                        Text(
                            text = lesson.description.ifBlank { "IELTS Academic preparation video lesson." },
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            lineHeight = 22.sp
                        )
                    }
                }

                Spacer(modifier = Modifier.height(20.dp))

                // Watch Progress Indicator
                val isCompleted = progress?.completed == true || (totalDurationMs > 0 && currentPositionMs >= totalDurationMs * 0.9)
                val progressPercent = if (totalDurationMs > 0) ((currentPositionMs * 100) / totalDurationMs).toInt() else 0

                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column {
                            Text(
                                text = "Watch Progress",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSecondaryContainer
                            )
                            Text(
                                text = if (isCompleted) "Completed ✓" else "Watched $progressPercent%",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSecondaryContainer.copy(alpha = 0.8f)
                            )
                        }

                        if (totalDurationMs > 0) {
                            CircularProgressIndicator(
                                progress = { if (isCompleted) 1f else progressPercent / 100f },
                                modifier = Modifier.size(36.dp),
                                strokeWidth = 4.dp,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))

                // Real-Time Like / Dislike Bar with Live Counts
                LessonReactionsBar(
                    likeCount = uiState.currentReactions.likeCount,
                    dislikeCount = uiState.currentReactions.dislikeCount,
                    userReaction = uiState.currentReactions.userReaction,
                    isGuestMode = isGuestMode,
                    onLikeClick = { viewModel.toggleLessonReaction("LIKE") },
                    onDislikeClick = { viewModel.toggleLessonReaction("DISLIKE") }
                )

                Spacer(modifier = Modifier.height(16.dp))

                // Real-Time Commenting Card
                LessonCommentsSection(
                    comments = uiState.currentComments,
                    isPostingComment = uiState.isPostingComment,
                    communityMessage = uiState.communityMessage,
                    currentUserId = currentUserId,
                    isGuestMode = isGuestMode,
                    onPostComment = { text -> viewModel.postLessonComment(text) },
                    onDeleteComment = { id -> viewModel.deleteLessonComment(id) },
                    onDismissMessage = { viewModel.clearCommunityMessage() }
                )

                Spacer(modifier = Modifier.height(30.dp))
            }
        }
    }
}

@Composable
private fun LessonReactionsBar(
    likeCount: Int,
    dislikeCount: Int,
    userReaction: String?,
    isGuestMode: Boolean,
    onLikeClick: () -> Unit,
    onDislikeClick: () -> Unit
) {
    val isLiked = userReaction == "LIKE"
    val isDisliked = userReaction == "DISLIKE"

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("lesson_reactions_card"),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = "Helpful Lesson Feedback",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = if (isGuestMode) "Sign in to vote • Live community totals" else "Live community counts synced in real time",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                FilledTonalButton(
                    onClick = onLikeClick,
                    colors = ButtonDefaults.filledTonalButtonColors(
                        containerColor = if (isLiked) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant,
                        contentColor = if (isLiked) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurfaceVariant
                    ),
                    modifier = Modifier.weight(1f).testTag("lesson_like_button")
                ) {
                    Icon(
                        imageVector = Icons.Default.ThumbUp,
                        contentDescription = "Like lesson",
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "Like ($likeCount)",
                        fontWeight = if (isLiked) FontWeight.Bold else FontWeight.Medium
                    )
                }

                FilledTonalButton(
                    onClick = onDislikeClick,
                    colors = ButtonDefaults.filledTonalButtonColors(
                        containerColor = if (isDisliked) MaterialTheme.colorScheme.errorContainer else MaterialTheme.colorScheme.surfaceVariant,
                        contentColor = if (isDisliked) MaterialTheme.colorScheme.onErrorContainer else MaterialTheme.colorScheme.onSurfaceVariant
                    ),
                    modifier = Modifier.weight(1f).testTag("lesson_dislike_button")
                ) {
                    Icon(
                        imageVector = Icons.Default.ThumbDown,
                        contentDescription = "Dislike lesson",
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "Dislike ($dislikeCount)",
                        fontWeight = if (isDisliked) FontWeight.Bold else FontWeight.Medium
                    )
                }
            }
        }
    }
}

@Composable
private fun LessonCommentsSection(
    comments: List<DiscussionComment>,
    isPostingComment: Boolean,
    communityMessage: String?,
    currentUserId: String,
    isGuestMode: Boolean,
    onPostComment: (String) -> Unit,
    onDeleteComment: (String) -> Unit,
    onDismissMessage: () -> Unit
) {
    var commentDraft by remember { mutableStateOf("") }

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("lesson_comments_card"),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        imageVector = Icons.Default.Forum,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "Live Lesson Discussion (${comments.size})",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold
                    )
                }
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = MaterialTheme.colorScheme.primaryContainer
                ) {
                    Text(
                        text = "REAL-TIME",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                    )
                }
            }

            if (communityMessage != null) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.secondaryContainer
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = communityMessage,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSecondaryContainer,
                            modifier = Modifier.weight(1f)
                        )
                        IconButton(onClick = onDismissMessage, modifier = Modifier.size(24.dp)) {
                            Icon(Icons.Default.Close, contentDescription = "Dismiss message", modifier = Modifier.size(16.dp))
                        }
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = commentDraft,
                    onValueChange = { commentDraft = it },
                    placeholder = {
                        Text(
                            if (isGuestMode) "Sign in to join discussion..."
                            else "Ask a question or share an IELTS tip..."
                        )
                    },
                    maxLines = 3,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(1f).testTag("lesson_comment_input")
                )

                Button(
                    onClick = {
                        val toSend = commentDraft
                        commentDraft = ""
                        onPostComment(toSend)
                    },
                    enabled = !isPostingComment && commentDraft.isNotBlank(),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.height(52.dp).testTag("lesson_comment_send_button")
                ) {
                    if (isPostingComment) {
                        CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = Color.White)
                    } else {
                        Icon(Icons.Default.Send, contentDescription = "Post comment", modifier = Modifier.size(18.dp))
                    }
                }
            }

            if (comments.isEmpty()) {
                Text(
                    text = if (isGuestMode) {
                        "Sign in with Google or Phone to view and post live student comments."
                    } else {
                        "No comments yet. Be the first student to start a discussion on this lesson!"
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            } else {
                comments.forEach { comment ->
                    val timeLabel = remember(comment.createdAtMillis) {
                        if (comment.createdAtMillis > 0L) {
                            SimpleDateFormat("MMM dd, HH:mm", Locale.US).format(Date(comment.createdAtMillis))
                        } else {
                            "Just now"
                        }
                    }
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                        modifier = Modifier.fillMaxWidth().testTag("comment_item_${comment.id}")
                    ) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = if (comment.authorUsername.isNotBlank()) {
                                            "@${comment.authorUsername}"
                                        } else {
                                            comment.authorName
                                        },
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.primary
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(
                                        text = timeLabel,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }

                                if (comment.authorId == currentUserId && currentUserId.isNotBlank()) {
                                    IconButton(
                                        onClick = { onDeleteComment(comment.id) },
                                        modifier = Modifier.size(28.dp).testTag("delete_comment_${comment.id}")
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.DeleteOutline,
                                            contentDescription = "Delete my comment",
                                            tint = MaterialTheme.colorScheme.error,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                }
                            }
                            Text(
                                text = comment.text,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                }
            }
        }
    }
}

private fun isYouTubeHost(host: String?): Boolean {
    val normalized = host?.lowercase().orEmpty()
    return normalized == "youtube.com" ||
        normalized.endsWith(".youtube.com") ||
        normalized == "youtube-nocookie.com" ||
        normalized.endsWith(".youtube-nocookie.com")
}

private const val MOBILE_YOUTUBE_USER_AGENT =
    "Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36"

/**
 * Exposes the mobile watch page's <video> element through the same window helpers
 * the embed used, so speed, seek and watch-progress keep working.
 */
private val MOBILE_YOUTUBE_BRIDGE_JS = """
(function() {
  function pick() {
    var vs = document.querySelectorAll('video');
    for (var i = 0; i < vs.length; i++) { if (vs[i].duration > 0) return vs[i]; }
    return vs.length ? vs[0] : null;
  }
  window.pauseYt = function() { var v = pick(); if (v) v.pause(); };
  window.setYtSpeed = function(s) { var v = pick(); if (v) v.playbackRate = s; };
  window.seekYtTo = function(t) { var v = pick(); if (v) { v.currentTime = t; v.play(); } };
  if (!window.__ieltsProgressTimer) {
    window.__ieltsProgressTimer = setInterval(function() {
      var v = pick();
      if (v && window.AndroidYouTubeBridge && window.AndroidYouTubeBridge.onTimeUpdate) {
        try { window.AndroidYouTubeBridge.onTimeUpdate(v.currentTime || 0, v.duration || 0); } catch (e) {}
      }
    }, 2000);
  }
})();
""".trimIndent()

/**
 * Plays YouTube in-app by loading the mobile watch page as a top-level document.
 * Embeds fail inside WebViews with player error 152/153 (origin + referer checks),
 * while a top-level navigation does not carry either constraint.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun MobileYouTubePlayer(
    videoId: String,
    startSeconds: Int,
    onWebViewReady: (WebView) -> Unit,
    onMainFrameError: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val renderKey = "mobile|$videoId|$startSeconds"
    val watchUrl = "https://m.youtube.com/watch?v=$videoId&t=${startSeconds}s"
    AndroidView(
        factory = { ctx ->
            WebView(ctx).apply {
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.mediaPlaybackRequiresUserGesture = false
                settings.cacheMode = WebSettings.LOAD_DEFAULT
                settings.userAgentString = MOBILE_YOUTUBE_USER_AGENT
                settings.loadWithOverviewMode = true
                settings.useWideViewPort = true
                settings.setSupportMultipleWindows(false)
                webChromeClient = WebChromeClient()
                webViewClient = object : WebViewClient() {
                    override fun onReceivedError(
                        view: WebView?,
                        request: WebResourceRequest?,
                        error: WebResourceError?,
                    ) {
                        if (request?.isForMainFrame == true) onMainFrameError()
                    }

                    override fun onPageFinished(view: WebView?, url: String?) {
                        super.onPageFinished(view, url)
                        if (url?.contains("consent", ignoreCase = true) == true) {
                            onMainFrameError()
                            return
                        }
                        // Bridge the page's <video> element to the app's existing controls and
                        // watch-progress persistence (the embed used window.* helpers instead).
                        view?.evaluateJavascript(MOBILE_YOUTUBE_BRIDGE_JS, null)
                    }

                    override fun shouldOverrideUrlLoading(
                        view: WebView?,
                        request: WebResourceRequest?,
                    ): Boolean {
                        val url = request?.url ?: return false
                        val scheme = url.scheme?.lowercase()
                        if (scheme == "intent" || scheme == "vnd.youtube") return true
                        if (scheme != "http" && scheme != "https") return false
                        val host = url.host.orEmpty()
                        if (isYouTubeHost(host) || host.endsWith("googlevideo.com")) return false
                        view?.context?.openExternal(url.toString())
                        return true
                    }
                }
                tag = renderKey
                loadUrl(watchUrl)
                onWebViewReady(this)
            }
        },
        update = { webView ->
            if (webView.tag != renderKey) {
                webView.tag = renderKey
                webView.loadUrl(watchUrl)
            }
        },
        modifier = modifier,
    )
}

private fun buildYouTubeIframeHtml(videoId: String, startSeconds: Int): String {
    val safeVideoId = videoId.replace(Regex("[^A-Za-z0-9_-]"), "")
    return """
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
    #player { width: 100%; height: 100%; }
  </style>
</head>
<body>
  <div id="player"></div>
  <script>
    var ytPlayer = null;
    var progressTimer = null;
    var ytReadyFired = false;

    setTimeout(function() {
      if (!ytReadyFired && window.AndroidYouTubeBridge && window.AndroidYouTubeBridge.onReady) {
        window.AndroidYouTubeBridge.onReady();
      }
    }, 3500);

    function onYouTubeIframeAPIReady() {
      ytPlayer = new YT.Player('player', {
        height: '100%',
        width: '100%',
        videoId: '$safeVideoId',
        playerVars: {
          playsinline: 1,
          rel: 0,
          enablejsapi: 1,
          origin: 'https://www.youtube.com',
          start: $startSeconds
        },
        events: {
          onReady: function() {
            ytReadyFired = true;
            if (window.AndroidYouTubeBridge && window.AndroidYouTubeBridge.onReady) {
              window.AndroidYouTubeBridge.onReady();
            }
            progressTimer = setInterval(function() {
              if (ytPlayer && ytPlayer.getCurrentTime && ytPlayer.getDuration) {
                var cur = ytPlayer.getCurrentTime() || 0;
                var dur = ytPlayer.getDuration() || 0;
                if (dur > 0 && window.AndroidYouTubeBridge) {
                  window.AndroidYouTubeBridge.onTimeUpdate(cur, dur);
                }
              }
            }, 3000);
          },
          onError: function(event) {
            ytReadyFired = true;
            if (window.AndroidYouTubeBridge) {
              window.AndroidYouTubeBridge.onError(event.data || -1);
            }
          }
        }
      });
    }

    function onYouTubeScriptError() {
      ytReadyFired = true;
      if (window.AndroidYouTubeBridge) {
        window.AndroidYouTubeBridge.onError(-2);
      }
    }

    window.setYtSpeed = function(rate) {
      if (ytPlayer && ytPlayer.setPlaybackRate) ytPlayer.setPlaybackRate(rate);
    };
    window.seekYtTo = function(sec) {
      if (ytPlayer && ytPlayer.seekTo) ytPlayer.seekTo(sec, true);
    };
    window.pauseYt = function() {
      if (ytPlayer && ytPlayer.pauseVideo) ytPlayer.pauseVideo();
    };
  </script>
  <script src="https://www.youtube.com/iframe_api" onerror="onYouTubeScriptError()"></script>
</body>
</html>
    """.trimIndent()
}

private fun buildDirectYouTubeEmbedHtml(videoId: String, startSeconds: Int): String {
    val safeVideoId = videoId.replace(Regex("[^A-Za-z0-9_-]"), "")
    return """
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
    iframe { border: 0; width: 100%; height: 100%; }
  </style>
</head>
<body>
  <iframe
    src="https://www.youtube-nocookie.com/embed/$safeVideoId?playsinline=1&rel=0&start=$startSeconds"
    referrerpolicy="strict-origin-when-cross-origin"
    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
    allowfullscreen>
  </iframe>
</body>
</html>
    """.trimIndent()
}
