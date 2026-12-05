package com.example.ui.erd

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

data class ErdEntity(
    val name: String,
    val icon: ImageVector,
    val description: String,
    val storageLayer: String,
    val primaryKey: String,
    val foreignKeys: List<String>,
    val attributes: List<Pair<String, String>>
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ErdViewerScreen(
    onNavigateBack: () -> Unit,
    modifier: Modifier = Modifier
) {
    BackHandler { onNavigateBack() }

    val entities = remember {
        listOf(
            ErdEntity(
                name = "UserProfile & UsernameClaim",
                icon = Icons.Default.Person,
                description = "Primary user identity, unique @username reservation, email/phone verification, target IELTS band, and skill baselines.",
                storageLayer = "Jetpack DataStore & Firestore /users/{uid} + /usernames/{username}",
                primaryKey = "uid / username: String",
                foreignKeys = listOf("username -> UsernameClaim.username (atomic uniqueness)"),
                attributes = listOf(
                    "uid / phone" to "String (PK)",
                    "username" to "String (3-24 lowercase unique handle)",
                    "displayName" to "String",
                    "email / emailVerified" to "String / Boolean",
                    "targetBand" to "Double (default: 7.0)",
                    "testDate" to "String (Target exam date)",
                    "listeningBand..speakingBand" to "Double (0.0 - 9.0)",
                    "isOnboardingCompleted" to "Boolean"
                )
            ),
            ErdEntity(
                name = "ReadingTest & ReadingAttempt",
                icon = Icons.Default.MenuBook,
                description = "60-minute reading test with 40 questions, timer, auto-grading, and attempt recording.",
                storageLayer = "Firestore /readingTests & /readingAttempts",
                primaryKey = "testId / attemptId: String",
                foreignKeys = listOf("userId -> UserProfile.phone", "testId -> ReadingTest.id"),
                attributes = listOf(
                    "passageText" to "String (Full academic text)",
                    "questions" to "List<ReadingQuestion> (1-40)",
                    "questionType" to "MULTIPLE_CHOICE | TFNG | FILL_BLANK",
                    "score" to "Int (Raw score)",
                    "bandScore" to "Double (Converted band)"
                )
            ),
            ErdEntity(
                name = "ListeningTest & ListeningAttempt",
                icon = Icons.Default.Headphones,
                description = "Media3 audio stream test with single-play constraint, transfer phase buffer, and answers.",
                storageLayer = "Firestore /listeningTests & /listeningAttempts",
                primaryKey = "testId / attemptId: String",
                foreignKeys = listOf("userId -> UserProfile.phone", "testId -> ListeningTest.id"),
                attributes = listOf(
                    "audioUrl" to "String (ExoPlayer media URI)",
                    "sections" to "List<ListeningQuestion> (4 Sections)",
                    "score" to "Int (Correct count out of 40)",
                    "bandScore" to "Double (Official converted band)"
                )
            ),
            ErdEntity(
                name = "WritingTask & WritingAttempt",
                icon = Icons.Default.Edit,
                description = "Task 1 (150w) & Task 2 (250w) with dual text/photo input and multimodal AI evaluation.",
                storageLayer = "Firestore /writingTasks & /writingAttempts",
                primaryKey = "taskId / attemptId: String",
                foreignKeys = listOf("userId -> UserProfile.phone", "taskId -> WritingTask.id"),
                attributes = listOf(
                    "taskType" to "String (TASK_1 | TASK_2)",
                    "prompt" to "String (Official prompt rubric)",
                    "answerText" to "String (Candidate essay)",
                    "criteriaScores" to "List<WritingCriterionScore> (TA, CC, LR, GRA)",
                    "overallBand" to "Double (Graded band 0.0-9.0)"
                )
            ),
            ErdEntity(
                name = "SpeakingTask & SpeakingAttempt",
                icon = Icons.Default.Mic,
                description = "3-part oral interview with audio recording and multimodal AI examiner grading.",
                storageLayer = "Firestore /speakingTasks & /speakingAttempts",
                primaryKey = "taskId / attemptId: String",
                foreignKeys = listOf("userId -> UserProfile.phone", "taskId -> SpeakingTask.id"),
                attributes = listOf(
                    "partNumber" to "Int (1: Personal, 2: Cue Card, 3: Discussion)",
                    "audioFilePath" to "String (Local recorded audio)",
                    "transcription" to "String (Gemini AI transcript)",
                    "criteriaScores" to "List<SpeakingCriterionScore> (FC, LR, GRA, Pronunciation)",
                    "overallBand" to "Double (Oral band)"
                )
            ),
            ErdEntity(
                name = "MockExam & MockExamAttempt",
                icon = Icons.Default.Timer,
                description = "Full 160-minute sitting integrating all 4 skills with standard IELTS rounding rules.",
                storageLayer = "Firestore /mockExams & /mockExamAttempts",
                primaryKey = "mockExamId / attemptId: String",
                foreignKeys = listOf(
                    "userId -> UserProfile.phone",
                    "readingTestId -> ReadingTest.id",
                    "listeningTestId -> ListeningTest.id",
                    "writingTaskId -> WritingTask.id",
                    "speakingTaskId -> SpeakingTask.id"
                ),
                attributes = listOf(
                    "examType" to "String (WEEKLY | MONTHLY)",
                    "status" to "String (IN_PROGRESS | COMPLETED)",
                    "overallBand" to "Double (IeltsScoreCalculator rounded)"
                )
            ),
            ErdEntity(
                name = "PartnerCenter & CenterBooking",
                icon = Icons.Default.LocationOn,
                description = "In-person coaching and practice test venues across Bangladesh with SSLCommerz payment.",
                storageLayer = "Firestore /partnerCenters & /centerBookings",
                primaryKey = "centerId / bookingId: String",
                foreignKeys = listOf("userId -> UserProfile.phone", "centerId -> PartnerCenter.id", "slotId -> PartnerSlot.slotId"),
                attributes = listOf(
                    "name / city / address" to "String (Dhaka, CTG, Sylhet)",
                    "latitude / longitude" to "Double (GPS coordinates)",
                    "priceBdt" to "Double (BDT currency fee)",
                    "paymentStatus" to "String (SUCCESS | PENDING | FAILED)"
                )
            ),
            ErdEntity(
                name = "IeltsBookDoc (REST API Resource)",
                icon = Icons.Default.CloudSync,
                description = "External Open Library RESTful catalog of IELTS preparation books, editions, and guides.",
                storageLayer = "RESTful API (openlibrary.org/search.json)",
                primaryKey = "key: String",
                foreignKeys = listOf("isbn -> Global ISBN Registry"),
                attributes = listOf(
                    "title" to "String (Book title)",
                    "author_name" to "List<String> (Authors)",
                    "first_publish_year" to "Int (First edition year)",
                    "edition_count" to "Int (Published editions)",
                    "cover_i" to "Long (Cover artwork ID)"
                )
            ),
            ErdEntity(
                name = "CloudUpload (Study Vault)",
                icon = Icons.Default.CloudUpload,
                description = "User-uploaded essay scans, study notes PDFs, and audio files stored in Firebase Cloud Storage.",
                storageLayer = "Firebase Storage uploads/{uid}/ & Firestore /users/{uid}/uploads/{id}",
                primaryKey = "id: String",
                foreignKeys = listOf("userId -> UserProfile.uid"),
                attributes = listOf(
                    "fileName / mimeType" to "String (Validated metadata)",
                    "sizeBytes" to "Long (Max 15 MB)",
                    "category" to "STUDY_NOTES | ESSAY_SCAN | SPEAKING_AUDIO | PROFILE_DOC",
                    "downloadUrl / storagePath" to "String (Firebase Storage URI)",
                    "createdAtMillis" to "Long"
                )
            ),
            ErdEntity(
                name = "DiscussionComment",
                icon = Icons.Default.Forum,
                description = "Real-time student Q&A and discussion comments streamed via Firestore snapshot listeners.",
                storageLayer = "Firestore /comments/{commentId}",
                primaryKey = "id: String",
                foreignKeys = listOf("authorId -> UserProfile.uid", "targetId -> VideoLesson.id | PartnerCenter.id"),
                attributes = listOf(
                    "targetId / targetType" to "String (LESSON | CENTER | RESOURCE)",
                    "authorName / authorUsername" to "String",
                    "text" to "String (1-500 chars)",
                    "createdAtMillis" to "Long"
                )
            ),
            ErdEntity(
                name = "ReactionVote (Like / Dislike)",
                icon = Icons.Default.ThumbUp,
                description = "Per-user Like/Dislike reaction vote aggregated in real time on video lessons and courses.",
                storageLayer = "Firestore /reactions/{targetId}_{uid}",
                primaryKey = "id: String (targetId_uid)",
                foreignKeys = listOf("userId -> UserProfile.uid", "targetId -> VideoLesson.id"),
                attributes = listOf(
                    "type" to "LIKE | DISLIKE",
                    "targetId / targetType" to "String",
                    "updatedAtMillis" to "Long"
                )
            ),
            ErdEntity(
                name = "CenterRating (1–5 Stars)",
                icon = Icons.Default.Star,
                description = "Interactive 1-to-5 star partner center review & live aggregated rating score.",
                storageLayer = "Firestore /centerRatings/{centerId}_{uid}",
                primaryKey = "id: String (centerId_uid)",
                foreignKeys = listOf("userId -> UserProfile.uid", "centerId -> PartnerCenter.id"),
                attributes = listOf(
                    "stars" to "Int (1..5)",
                    "authorName" to "String",
                    "reviewText" to "String (0-400 chars)",
                    "createdAtMillis" to "Long"
                )
            )
        )
    }

    Scaffold(
        modifier = modifier.fillMaxSize(),
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = "Data Model & ERD Schema",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "Entity Relationships & Architecture",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                },
                navigationIcon = {
                    IconButton(
                        onClick = onNavigateBack,
                        modifier = Modifier.testTag("erd_back_button")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = "Back"
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.surface
                )
            )
        },
        containerColor = MaterialTheme.colorScheme.background
    ) { padding ->
        var selectedTabIndex by remember { mutableStateOf(0) }
        val tabs = listOf("Visual ERD Diagram", "Schema Dictionary")

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            TabRow(
                selectedTabIndex = selectedTabIndex,
                containerColor = MaterialTheme.colorScheme.surface,
                contentColor = MaterialTheme.colorScheme.primary
            ) {
                tabs.forEachIndexed { index, title ->
                    Tab(
                        selected = selectedTabIndex == index,
                        onClick = { selectedTabIndex = index },
                        text = {
                            Text(
                                text = title,
                                fontWeight = if (selectedTabIndex == index) FontWeight.Bold else FontWeight.Normal
                            )
                        },
                        icon = {
                            Icon(
                                imageVector = if (index == 0) Icons.Default.AccountTree else Icons.Default.TableChart,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    )
                }
            }

            if (selectedTabIndex == 0) {
                // TAB 0: Visual Diagram & Architecture View
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    item {
                        Card(
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("visual_erd_image_card"),
                            shape = RoundedCornerShape(18.dp),
                            colors = CardDefaults.cardColors(
                                containerColor = MaterialTheme.colorScheme.surfaceVariant
                            ),
                            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
                        ) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Icon(
                                            imageVector = Icons.Default.AccountTree,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.primary
                                        )
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text(
                                            text = "Relational Database Schema Map",
                                            style = MaterialTheme.typography.titleMedium,
                                            fontWeight = FontWeight.Bold,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                    }
                                    Surface(
                                        shape = RoundedCornerShape(6.dp),
                                        color = MaterialTheme.colorScheme.primaryContainer
                                    ) {
                                        Text(
                                            text = "3NF Relational",
                                            style = MaterialTheme.typography.labelSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                                        )
                                    }
                                }

                                Spacer(modifier = Modifier.height(12.dp))

                                // Rendered visual ERD Blueprint Image
                                coil.compose.AsyncImage(
                                    model = com.example.R.drawable.erd_diagram,
                                    contentDescription = "Visual Entity Relationship Diagram",
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(240.dp)
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(Color.Black),
                                    contentScale = androidx.compose.ui.layout.ContentScale.Fit
                                )

                                Spacer(modifier = Modifier.height(12.dp))

                                Text(
                                    text = "Interconnected entities linking User Profiles, Practice Modules, Full Mocks, Partner Booking, and External Open Library REST Catalog. Source docs at docs/ERD.md & docs/erd.html.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }

                    // Key Relational Pathways
                    item {
                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(18.dp),
                            colors = CardDefaults.cardColors(
                                containerColor = MaterialTheme.colorScheme.surface
                            ),
                            elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                        ) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Text(
                                    text = "Core Relational Paths (1:N Hierarchies)",
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Spacer(modifier = Modifier.height(8.dp))

                                val relations = listOf(
                                    "USER_PROFILE (1) ─── (1) USERNAME_CLAIM (@username)",
                                    "USER_PROFILE (1) ───< (N) CLOUD_UPLOAD (Storage Vault)",
                                    "USER_PROFILE (1) ───< (N) READING_ATTEMPT",
                                    "USER_PROFILE (1) ───< (N) LISTENING_ATTEMPT",
                                    "USER_PROFILE (1) ───< (N) WRITING_ATTEMPT",
                                    "USER_PROFILE (1) ───< (N) SPEAKING_ATTEMPT",
                                    "USER_PROFILE (1) ───< (N) MOCK_EXAM_ATTEMPT",
                                    "USER_PROFILE (1) ───< (N) CENTER_BOOKING",
                                    "USER_PROFILE (1) ───< (N) DISCUSSION_COMMENT & REACTION_VOTE",
                                    "PARTNER_CENTER (1) ───< (N) CENTER_RATING (1-5 Stars)",
                                    "PARTNER_CENTER (1) ───< (N) PARTNER_SLOT (1) ───< (N) BOOKING",
                                    "MOCK_EXAM (1) ─── binds 4 Skills (Reading, Listening, Writing, Speaking)"
                                )

                                relations.forEach { rel ->
                                    Surface(
                                        shape = RoundedCornerShape(8.dp),
                                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(vertical = 3.dp)
                                    ) {
                                        Text(
                                            text = rel,
                                            style = MaterialTheme.typography.bodySmall,
                                            fontFamily = FontFamily.Monospace,
                                            fontSize = 11.5.sp,
                                            color = MaterialTheme.colorScheme.primary,
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            } else {
                // TAB 1: Schema Dictionary
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    // Header summary card
                    item {
                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(18.dp),
                            colors = CardDefaults.cardColors(
                                containerColor = MaterialTheme.colorScheme.primaryContainer
                            )
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(16.dp)
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(
                                        imageVector = Icons.Default.AccountTree,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.primary
                                    )
                                    Spacer(modifier = Modifier.width(10.dp))
                                    Text(
                                        text = "Entity Dictionary & Schema Specifications",
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer
                                    )
                                }
                                Spacer(modifier = Modifier.height(8.dp))
                                Text(
                                    text = "13 Domain Entities | Field Data Types | Primary & Foreign Key Constraints",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f)
                                )
                            }
                        }
                    }

                    // Entity Cards
                    items(entities) { entity ->
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("erd_entity_${entity.name}"),
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = MaterialTheme.colorScheme.surface
                    ),
                    elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(40.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(MaterialTheme.colorScheme.primaryContainer),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = entity.icon,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(22.dp)
                                )
                            }
                            Spacer(modifier = Modifier.width(12.dp))
                            Column {
                                Text(
                                    text = entity.name,
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = entity.storageLayer,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.primary
                                )
                            }
                        }

                        Spacer(modifier = Modifier.height(8.dp))

                        Text(
                            text = entity.description,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )

                        Spacer(modifier = Modifier.height(10.dp))

                        // Keys row
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(10.dp)) {
                                Text(
                                    text = "PK: ${entity.primaryKey}",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                if (entity.foreignKeys.isNotEmpty()) {
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text(
                                        text = "FK: ${entity.foreignKeys.joinToString(" | ")}",
                                        style = MaterialTheme.typography.labelSmall,
                                        fontFamily = FontFamily.Monospace,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.8f)
                                    )
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(10.dp))

                        Text(
                            text = "Key Attributes:",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onSurface
                        )

                        Spacer(modifier = Modifier.height(4.dp))

                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            entity.attributes.forEach { (attr, type) ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(
                                        text = "• $attr",
                                        style = MaterialTheme.typography.bodySmall,
                                        fontFamily = FontFamily.Monospace,
                                        fontSize = 12.sp,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = type,
                                        style = MaterialTheme.typography.bodySmall,
                                        fontSize = 11.sp,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
}
}



