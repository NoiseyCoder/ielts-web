package com.example.data.repository

import android.content.Context
import com.example.R
import com.example.data.models.CenterBooking
import com.example.data.models.LessonProgress
import com.example.data.models.ListeningAttempt
import com.example.data.models.ListeningQuestion
import com.example.data.models.ListeningQuestionType
import com.example.data.models.ListeningTest
import com.example.data.models.MockExam
import com.example.data.models.MockExamAttempt
import com.example.data.models.PartnerCenter
import com.example.data.models.PartnerSlot
import com.example.data.models.QuestionType
import com.example.data.models.ReadingAttempt
import com.example.data.models.ReadingQuestion
import com.example.data.models.ReadingTest
import com.example.data.models.SpeakingAttempt
import com.example.data.models.SpeakingTask
import com.example.data.models.UserProfile
import com.example.data.models.VideoLesson
import com.example.data.models.WritingAttempt
import com.example.data.models.WritingTask
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext

class FirestoreRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = Firebase.auth,
    private val isGuestMode: Boolean = false
) {
    constructor(context: Context, isGuestMode: Boolean = false) : this(
        FirebaseFirestore.getInstance(
            context.applicationContext.getString(R.string.firestore_database_id)
        ),
        Firebase.auth,
        isGuestMode
    )

    private fun requireUserId(): String {
        return auth.currentUser?.uid
            ?: throw IllegalStateException("User must be signed in before accessing Firestore.")
    }

    // Local in-memory attempts cache for immediate session display and Guest Mode
    private val localAttempts = mutableListOf<ReadingAttempt>()
    private val _attemptsFlow = MutableStateFlow<List<ReadingAttempt>>(emptyList())
    val attemptsFlow: Flow<List<ReadingAttempt>> = _attemptsFlow.asStateFlow()
    private val guestLessonProgress = mutableMapOf<String, LessonProgress>()
    private val guestMockAttempts = mutableListOf<MockExamAttempt>()

    private val sampleReadingTests = listOf(
        ReadingTest(
            id = "reading_test_medium_01",
            title = "The Evolution of Offshore Renewable Wind Energy",
            difficultyLevel = "Medium",
            targetBand = 6.5,
            timeLimitMinutes = 60,
            passageText = """
                Paragraph A
                Over the past two decades, renewable energy technologies have transitioned from niche experimental concepts into mainstream drivers of global power generation. Among these, offshore wind energy has emerged as one of the most promising alternatives to fossil fuel dependence. Unlike onshore installations, which often face geographical constraints and local public opposition regarding visual noise, offshore wind farms harness the unobstructed, stronger, and more consistent winds available at sea.

                Paragraph B
                The engineering behind offshore wind turbines has advanced at a staggering pace. Modern turbines feature rotor diameters exceeding 200 meters and can generate up to 15 megawatts of electricity from a single unit. Crucially, innovations in floating foundation technology have expanded potential deployment areas beyond shallow coastal waters into deep oceanic zones. Floating platforms, anchored to the seabed with tension cables, allow energy producers to tap into deep-water winds that were previously inaccessible using fixed-bottom structures.

                Paragraph C
                Despite these technological breakthroughs, the environmental and economic impacts of offshore wind developments remain a subject of rigorous scientific study. Marine biologists emphasize that underwater noise during construction can disrupt marine mammal communication and navigation. However, post-construction ecological studies suggest that subsea turbine foundations often act as artificial reefs, fostering marine biodiversity and offering safe havens for aquatic species by restricting commercial trawling near wind farm perimeters.

                Paragraph D
                From an economic perspective, the levelized cost of offshore wind energy has fallen dramatically due to economies of scale and standardized manufacturing. Coastal economies in Northern Europe and East Asia are experiencing industrial revitalizations, with ports re-purposing shipbuilding yards to manufacture turbine components. As energy storage technologies mature, offshore wind is positioned to provide steady base-load power, accelerating the global transition toward zero-carbon energy grids.
            """.trimIndent(),
            questions = listOf(
                ReadingQuestion(
                    id = 1,
                    type = QuestionType.MULTIPLE_CHOICE,
                    questionText = "According to Paragraph A, what is a primary advantage of offshore wind farms over onshore installations?",
                    options = listOf(
                        "A) Lower manufacturing costs of turbine blades",
                        "B) Access to stronger, unobstructed, and more consistent sea winds",
                        "C) Complete immunity to coastal storm damage",
                        "D) Faster installation time in deep waters"
                    ),
                    correctAnswer = "B",
                    explanation = "Paragraph A explicitly states that offshore wind farms harness unobstructed, stronger, and more consistent winds available at sea compared to onshore sites."
                ),
                ReadingQuestion(
                    id = 2,
                    type = QuestionType.TRUE_FALSE_NOT_GIVEN,
                    questionText = "Floating foundation technology enables turbine installation in deep oceanic waters.",
                    options = listOf("TRUE", "FALSE", "NOT GIVEN"),
                    correctAnswer = "TRUE",
                    explanation = "Paragraph B notes that floating platforms allow energy producers to tap into deep-water winds previously inaccessible with fixed-bottom structures."
                ),
                ReadingQuestion(
                    id = 3,
                    type = QuestionType.TRUE_FALSE_NOT_GIVEN,
                    questionText = "Underwater construction noise has caused permanent hearing loss in local dolphin populations.",
                    options = listOf("TRUE", "FALSE", "NOT GIVEN"),
                    correctAnswer = "NOT GIVEN",
                    explanation = "Paragraph C mentions noise disruption to communication and navigation, but does NOT mention permanent hearing loss."
                ),
                ReadingQuestion(
                    id = 4,
                    type = QuestionType.FILL_IN_BLANK,
                    questionText = "Subsea foundations can act as artificial ______ that foster marine biodiversity.",
                    correctAnswer = "reefs",
                    explanation = "Paragraph C states that subsea turbine foundations often act as artificial reefs."
                ),
                ReadingQuestion(
                    id = 5,
                    type = QuestionType.FILL_IN_BLANK,
                    questionText = "Manufacturing turbine components has helped revitalize coastal economies in Northern ______ and East Asia.",
                    correctAnswer = "Europe",
                    explanation = "Paragraph D specifically mentions Northern Europe and East Asia."
                )
            )
        ),
        ReadingTest(
            id = "reading_test_easy_02",
            title = "Urban Agriculture and Controlled Environment Farming",
            difficultyLevel = "Easy",
            targetBand = 5.5,
            timeLimitMinutes = 60,
            passageText = """
                Paragraph A
                As global urban populations continue to expand rapidly, agricultural scientists are exploring innovative ways to grow fresh produce close to city centers. Urban agriculture—specifically vertical farming and hydroponic systems—offers a sustainable solution to traditional farming challenges, such as land scarcity, weather unpredictability, and long supply chain transportation emissions.

                Paragraph B
                Vertical farms stack crops in indoor, climate-controlled facilities using LED lighting tailored to optimize photosynthesis. Instead of soil, plants are suspended in nutrient-rich water solutions (hydroponics) or aerated mist (aeroponics). This closed-loop environment recirculates water, consuming up to 95% less water than traditional open-field agriculture while eliminating the need for synthetic chemical pesticides.

                Paragraph C
                While the environmental benefits are compelling, high initial capital expenditure for indoor automation, sensors, and electricity usage remains a barrier to widespread commercial adoption. Nevertheless, urban farms provide city dwellers with fresh, pesticide-free greens harvested daily, building local food resilience against climate disruptions.
            """.trimIndent(),
            questions = listOf(
                ReadingQuestion(
                    id = 1,
                    type = QuestionType.MULTIPLE_CHOICE,
                    questionText = "Which method is used in vertical farming instead of traditional soil?",
                    options = listOf(
                        "A) Synthetic chemical sprays",
                        "B) Nutrient-rich water solutions or aerated mist",
                        "C) Volcanic ash beds",
                        "D) Recycled paper pulp"
                    ),
                    correctAnswer = "B",
                    explanation = "Paragraph B describes hydroponic nutrient-rich water solutions and aeroponic mist as soil replacements."
                ),
                ReadingQuestion(
                    id = 2,
                    type = QuestionType.TRUE_FALSE_NOT_GIVEN,
                    questionText = "Vertical farming facilities can consume up to 95% less water than traditional field farming.",
                    options = listOf("TRUE", "FALSE", "NOT GIVEN"),
                    correctAnswer = "TRUE",
                    explanation = "Paragraph B directly states closed-loop systems consume up to 95% less water."
                ),
                ReadingQuestion(
                    id = 3,
                    type = QuestionType.TRUE_FALSE_NOT_GIVEN,
                    questionText = "Government subsidies cover 80% of electricity costs for indoor urban farms.",
                    options = listOf("TRUE", "FALSE", "NOT GIVEN"),
                    correctAnswer = "NOT GIVEN",
                    explanation = "The text mentions electricity costs as a barrier, but does NOT mention government subsidies."
                ),
                ReadingQuestion(
                    id = 4,
                    type = QuestionType.FILL_IN_BLANK,
                    questionText = "Vertical farms rely on climate-controlled facilities powered by LED ______.",
                    correctAnswer = "lighting",
                    explanation = "Paragraph B notes vertical farms use LED lighting tailored to optimize photosynthesis."
                )
            )
        ),
        ReadingTest(
            id = "reading_test_hard_03",
            title = "Neuroplasticity and Language Acquisition in Multilingual Adults",
            difficultyLevel = "Hard",
            targetBand = 7.5,
            timeLimitMinutes = 60,
            passageText = """
                Paragraph A
                For decades, neuroscientists posited that second-language acquisition was bound by a strict critical period ending around puberty, after which native-like proficiency became virtually unobtainable. Recent neuroimaging advancements, however, have challenged this rigid critical period hypothesis. Functional Magnetic Resonance Imaging (fMRI) reveals that adult brains exhibit remarkable neuroplasticity, dynamically restructuring cortical neural networks during intensive language immersion.

                Paragraph B
                In adult multilinguals, the prefrontal cortex and left inferior parietal lobule undergo structural gray matter volumetric increases. The cognitive demands of managing two or more active linguistic systems recruit the executive control network, sharpening working memory, task-switching agility, and attentional control. This phenomenon, often referred to as the 'bilingual advantage', demonstrates that linguistic exercise strengthens general cognitive control mechanisms.

                Paragraph C
                Furthermore, longitudinal epidemiological studies indicate that lifelong bilingualism builds cognitive reserve—a neuroprotective buffer against age-related cognitive decline. When pathology associated with neurodegenerative disorders such as Alzheimer's develops, bilingual individuals frequently compensate better than monolinguals, delaying the clinical onset of dementia symptoms by four to five years.
            """.trimIndent(),
            questions = listOf(
                ReadingQuestion(
                    id = 1,
                    type = QuestionType.MULTIPLE_CHOICE,
                    questionText = "What has modern fMRI neuroimaging revealed regarding adult language acquisition?",
                    options = listOf(
                        "A) Adult brains lose all neural adaptability after puberty",
                        "B) Adult brains exhibit neuroplasticity by restructuring neural networks during intensive language study",
                        "C) Language learning in adulthood shrinks gray matter density",
                        "D) Monolinguals possess stronger executive control networks"
                    ),
                    correctAnswer = "B",
                    explanation = "Paragraph A notes fMRI shows adult brains exhibit neuroplasticity and dynamically restructure cortical networks."
                ),
                ReadingQuestion(
                    id = 2,
                    type = QuestionType.TRUE_FALSE_NOT_GIVEN,
                    questionText = "Lifelong bilingualism has been shown to delay clinical dementia symptoms by 4 to 5 years.",
                    options = listOf("TRUE", "FALSE", "NOT GIVEN"),
                    correctAnswer = "TRUE",
                    explanation = "Paragraph C states bilingualism builds cognitive reserve, delaying clinical onset of dementia symptoms by 4 to 5 years."
                ),
                ReadingQuestion(
                    id = 3,
                    type = QuestionType.TRUE_FALSE_NOT_GIVEN,
                    questionText = "Learning a third language in adulthood requires twice as much brain oxygen consumption as learning a second language.",
                    options = listOf("TRUE", "FALSE", "NOT GIVEN"),
                    correctAnswer = "NOT GIVEN",
                    explanation = "The passage does NOT mention brain oxygen consumption ratios for third language learning."
                ),
                ReadingQuestion(
                    id = 4,
                    type = QuestionType.FILL_IN_BLANK,
                    questionText = "Lifelong bilingualism builds cognitive ______ which serves as a buffer against cognitive decline.",
                    correctAnswer = "reserve",
                    explanation = "Paragraph C specifically uses the phrase cognitive reserve."
                )
            )
        )
    )

    sealed class UsernameAvailabilityState {
        object Empty : UsernameAvailabilityState()
        object InvalidFormat : UsernameAvailabilityState()
        object Checking : UsernameAvailabilityState()
        object Available : UsernameAvailabilityState()
        data class Taken(val ownerId: String) : UsernameAvailabilityState()
        data class Error(val message: String) : UsernameAvailabilityState()
    }

    suspend fun checkUsernameAvailability(
        rawUsername: String,
        currentUid: String = auth.currentUser?.uid ?: "guest_local"
    ): UsernameAvailabilityState = withContext(Dispatchers.IO) {
        val normalized = com.example.data.api.LocationMediaUtils.normalizeUsername(rawUsername)
        if (normalized.isEmpty()) return@withContext UsernameAvailabilityState.Empty
        if (!com.example.data.api.LocationMediaUtils.isValidUsername(normalized)) {
            return@withContext UsernameAvailabilityState.InvalidFormat
        }
        if (isGuestMode) {
            return@withContext UsernameAvailabilityState.Available
        }
        val path = "usernames/$normalized"
        try {
            val doc = db.collection("usernames").document(normalized).get().await()
            if (!doc.exists()) {
                UsernameAvailabilityState.Available
            } else {
                val ownerId = doc.getString("userId").orEmpty()
                if (ownerId == currentUid) UsernameAvailabilityState.Available
                else UsernameAvailabilityState.Taken(ownerId)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.GET, path, auth)
            UsernameAvailabilityState.Error(e.localizedMessage ?: "Unable to verify username")
        }
    }

    suspend fun claimUsernameAtomic(
        rawUsername: String,
        previousUsername: String? = null
    ): Result<String> = withContext(Dispatchers.IO) {
        val normalized = com.example.data.api.LocationMediaUtils.normalizeUsername(rawUsername)
        if (!com.example.data.api.LocationMediaUtils.isValidUsername(normalized)) {
            return@withContext Result.failure(
                IllegalArgumentException("Username must be 3–24 lowercase letters, digits, or underscores.")
            )
        }
        if (isGuestMode) {
            return@withContext Result.success(normalized)
        }
        val userId = requireUserId()
        val newClaimRef = db.collection("usernames").document(normalized)
        val oldNormalized = previousUsername?.let { com.example.data.api.LocationMediaUtils.normalizeUsername(it) }
            ?.takeIf { it.isNotBlank() && it != normalized }
        val oldClaimRef = oldNormalized?.let { db.collection("usernames").document(it) }
        val userRef = db.collection("users").document(userId)

        try {
            db.runTransaction { tx ->
                val existing = tx.get(newClaimRef)
                if (existing.exists()) {
                    val owner = existing.getString("userId").orEmpty()
                    if (owner.isNotEmpty() && owner != userId) {
                        throw IllegalStateException("@$normalized is already taken. Please pick another handle.")
                    }
                }
                val oldDoc = if (oldClaimRef != null) tx.get(oldClaimRef) else null
                val userDoc = tx.get(userRef)

                if (oldDoc != null && oldDoc.exists() && oldDoc.getString("userId") == userId) {
                    tx.delete(oldClaimRef!!)
                }
                tx.set(
                    newClaimRef,
                    mapOf(
                        "username" to normalized,
                        "userId" to userId,
                        "claimedAt" to FieldValue.serverTimestamp()
                    )
                )
                if (userDoc.exists()) {
                    tx.update(
                        userRef,
                        mapOf(
                            "username" to normalized,
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    )
                }
            }.await()
            Result.success(normalized)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, newClaimRef.path, auth)
            Result.failure(e)
        }
    }

    suspend fun saveUserProfile(profile: UserProfile): Result<Unit> = withContext(Dispatchers.IO) {
        if (isGuestMode) return@withContext Result.success(Unit)
        val userId = requireUserId()
        val path = "users/$userId"
        try {
            val payload = mapOf(
                "userId" to userId,
                "phone" to profile.phone,
                "username" to profile.username,
                "displayName" to profile.displayName,
                "email" to profile.email,
                "emailVerified" to profile.emailVerified,
                "targetBand" to profile.targetBand,
                "testDate" to profile.testDate,
                "listeningBand" to profile.listeningBand,
                "readingBand" to profile.readingBand,
                "writingBand" to profile.writingBand,
                "speakingBand" to profile.speakingBand,
                "isOnboardingCompleted" to profile.isOnboardingCompleted,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            db.collection("users").document(userId).set(payload, SetOptions.merge()).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path, auth)
            Result.failure(e)
        }
    }

    suspend fun fetchUserProfileResult(targetUserId: String = auth.currentUser?.uid ?: "unauthenticated"): Result<UserProfile?> =
        withContext(Dispatchers.IO) {
            if (isGuestMode) return@withContext Result.success(null)
            val path = "users/$targetUserId"
            try {
                val doc = db.collection("users").document(targetUserId).get().await()
                if (!doc.exists()) {
                    Result.success(null)
                } else {
                    Result.success(
                        UserProfile(
                            phone = doc.getString("phone") ?: "",
                            username = doc.getString("username") ?: "",
                            displayName = doc.getString("displayName") ?: "",
                            email = doc.getString("email") ?: "",
                            emailVerified = doc.getBoolean("emailVerified") ?: false,
                            targetBand = doc.getDouble("targetBand") ?: 7.0,
                            testDate = doc.getString("testDate") ?: "In 3 Months",
                            listeningBand = doc.getDouble("listeningBand") ?: 6.0,
                            readingBand = doc.getDouble("readingBand") ?: 6.0,
                            writingBand = doc.getDouble("writingBand") ?: 5.5,
                            speakingBand = doc.getDouble("speakingBand") ?: 5.5,
                            isOnboardingCompleted = doc.getBoolean("isOnboardingCompleted") ?: false
                        )
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                handleFirestoreError(e, OperationType.GET, path, auth)
                Result.failure(e)
            }
        }

    suspend fun fetchReadingTestsResult(): Result<List<ReadingTest>> = withContext(Dispatchers.IO) {
        if (isGuestMode) return@withContext Result.success(sampleReadingTests)
        val path = "readingTests"
        try {
            val snapshot = db.collection(path).get().await()
            if (snapshot.isEmpty) {
                return@withContext Result.success(sampleReadingTests)
            }

            val tests = snapshot.documents.mapNotNull { doc ->
                try {
                    val id = doc.id
                    val title = doc.getString("title") ?: ""
                    val difficultyLevel = doc.getString("difficultyLevel") ?: "Medium"
                    val targetBand = doc.getDouble("targetBand") ?: 6.5
                    val timeLimitMinutes = (doc.getLong("timeLimitMinutes") ?: 60).toInt()
                    val passageText = doc.getString("passageText") ?: ""

                    @Suppress("UNCHECKED_CAST")
                    val rawQuestions = doc.get("questions") as? List<Map<String, Any>> ?: emptyList()

                    val questions = rawQuestions.map { qMap ->
                        val typeStr = qMap["type"] as? String ?: "MULTIPLE_CHOICE"
                        val qType = try { QuestionType.valueOf(typeStr) } catch (_: Exception) { QuestionType.MULTIPLE_CHOICE }
                        @Suppress("UNCHECKED_CAST")
                        val options = qMap["options"] as? List<String> ?: emptyList()

                        ReadingQuestion(
                            id = (qMap["id"] as? Number)?.toInt() ?: 0,
                            type = qType,
                            questionText = qMap["questionText"] as? String ?: "",
                            options = options,
                            correctAnswer = qMap["correctAnswer"] as? String ?: "",
                            explanation = qMap["explanation"] as? String ?: ""
                        )
                    }

                    ReadingTest(
                        id = id,
                        title = title,
                        difficultyLevel = difficultyLevel,
                        targetBand = targetBand,
                        timeLimitMinutes = timeLimitMinutes,
                        passageText = passageText,
                        questions = questions
                    )
                } catch (_: Exception) {
                    null
                }
            }

            Result.success(if (tests.isEmpty()) sampleReadingTests else tests)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.LIST, path, auth)
            Result.failure(e)
        }
    }

    suspend fun fetchReadingTests(): List<ReadingTest> =
        fetchReadingTestsResult().getOrElse { sampleReadingTests }

    suspend fun saveReadingAttempt(attempt: ReadingAttempt): Result<Unit> = withContext(Dispatchers.IO) {
        if (isGuestMode) {
            val guestAttempt = attempt.copy(userId = "guest_local")
            localAttempts.add(0, guestAttempt)
            _attemptsFlow.value = localAttempts.toList()
            return@withContext Result.success(Unit)
        }
        val userId = requireUserId()
        val scopedAttempt = attempt.copy(userId = userId)
        localAttempts.add(0, scopedAttempt)
        _attemptsFlow.value = localAttempts.toList()

        val docRef = db.collection("users")
            .document(userId)
            .collection("readingAttempts")
            .document(scopedAttempt.id)

        try {
            val attemptData = mapOf(
                "id" to scopedAttempt.id,
                "testId" to scopedAttempt.testId,
                "testTitle" to scopedAttempt.testTitle,
                "userId" to userId,
                "userAnswers" to scopedAttempt.userAnswers,
                "score" to scopedAttempt.score,
                "totalQuestions" to scopedAttempt.totalQuestions,
                "bandScore" to scopedAttempt.bandScore,
                "timeTakenSeconds" to scopedAttempt.timeTakenSeconds,
                "timestamp" to scopedAttempt.timestamp,
                "createdAt" to FieldValue.serverTimestamp()
            )
            docRef.set(attemptData).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path, auth)
            Result.failure(e)
        }
    }

    private val sampleListeningTests = listOf(
        ListeningTest(
            id = "listening_test_medium_01",
            title = "IELTS Listening Section 1 & 2: Student Accommodation & Campus Library",
            difficultyLevel = "Medium",
            targetBand = 6.5,
            audioUrl = "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
            audioDurationSeconds = 180,
            transferTimeSeconds = 600,
            questions = listOf(
                ListeningQuestion(
                    id = 1,
                    sectionNumber = 1,
                    type = ListeningQuestionType.FORM_COMPLETION,
                    questionText = "Complete Question 1 on Room Preference in the Housing Form.",
                    formContext = "Student Name: Sarah Jenkins\nTarget Move-in Date: 15th September\nRoom Preference: [1]\nContact Extension: [2]",
                    correctAnswer = "En-suite",
                    explanation = "The student requests an en-suite single room option."
                ),
                ListeningQuestion(
                    id = 2,
                    sectionNumber = 1,
                    type = ListeningQuestionType.FORM_COMPLETION,
                    questionText = "Complete Question 2 on Contact Extension.",
                    formContext = "Contact Extension: 07700 [2]",
                    correctAnswer = "900142",
                    explanation = "The housing officer specifies contact extension 900142."
                ),
                ListeningQuestion(
                    id = 3,
                    sectionNumber = 2,
                    type = ListeningQuestionType.MULTIPLE_CHOICE,
                    questionText = "What time does the campus central library open on weekend mornings?",
                    options = listOf("A) 08:00 AM", "B) 09:30 AM", "C) 10:00 AM", "D) 12:00 PM"),
                    correctAnswer = "B",
                    explanation = "The library orientation states weekend opening hours are 09:30 AM."
                ),
                ListeningQuestion(
                    id = 4,
                    sectionNumber = 2,
                    type = ListeningQuestionType.MATCHING,
                    questionText = "Match the Group Study Rooms (Item 1) to their floor location in the library.",
                    matchingOptions = listOf("A - Ground Floor", "B - 2nd Floor East Wing", "C - 3rd Floor Basement"),
                    correctAnswer = "B",
                    explanation = "Group Study Rooms are located on the 2nd Floor East Wing."
                ),
                ListeningQuestion(
                    id = 5,
                    sectionNumber = 2,
                    type = ListeningQuestionType.MATCHING,
                    questionText = "Match the Multimedia Lab (Item 2) to its floor location in the library.",
                    matchingOptions = listOf("A - Ground Floor", "B - 2nd Floor East Wing", "C - 3rd Floor Basement"),
                    correctAnswer = "A",
                    explanation = "The audio specifies the Multimedia Lab is on the Ground Floor."
                )
            )
        ),
        ListeningTest(
            id = "listening_test_easy_02",
            title = "IELTS Listening Section 1: Community Center Sports Registration",
            difficultyLevel = "Easy",
            targetBand = 5.5,
            audioUrl = "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3",
            audioDurationSeconds = 150,
            transferTimeSeconds = 600,
            questions = listOf(
                ListeningQuestion(
                    id = 1,
                    sectionNumber = 1,
                    type = ListeningQuestionType.FORM_COMPLETION,
                    questionText = "Complete Question 1 on Membership Tier.",
                    formContext = "Membership Tier: [1]\nMonthly Fee: $45\nSport: Badminton",
                    correctAnswer = "Gold Pass",
                    explanation = "The caller selects the Gold Pass membership level."
                ),
                ListeningQuestion(
                    id = 2,
                    sectionNumber = 1,
                    type = ListeningQuestionType.MULTIPLE_CHOICE,
                    questionText = "How often are beginner swimming classes held?",
                    options = listOf("A) Once a week", "B) Twice a week", "C) Every weekend"),
                    correctAnswer = "B",
                    explanation = "Classes are held twice a week on Tuesdays and Thursdays."
                ),
                ListeningQuestion(
                    id = 3,
                    sectionNumber = 1,
                    type = ListeningQuestionType.MATCHING,
                    questionText = "Match the Fitness Gym operating hours.",
                    matchingOptions = listOf("A - 06:00 to 22:00", "B - 08:00 to 20:00", "C - 24 Hours"),
                    correctAnswer = "A",
                    explanation = "The gym operates daily from 06:00 to 22:00."
                )
            )
        )
    )

    suspend fun fetchListeningTestsResult(): Result<List<ListeningTest>> = withContext(Dispatchers.IO) {
        if (isGuestMode) return@withContext Result.success(sampleListeningTests)
        val path = "listeningTests"
        try {
            val snapshot = db.collection(path).get().await()
            if (snapshot.isEmpty) {
                return@withContext Result.success(sampleListeningTests)
            }

            val tests = snapshot.documents.mapNotNull { doc ->
                try {
                    val id = doc.id
                    val title = doc.getString("title") ?: ""
                    val difficultyLevel = doc.getString("difficultyLevel") ?: "Medium"
                    val targetBand = doc.getDouble("targetBand") ?: 6.5
                    val audioUrl = doc.getString("audioUrl") ?: ""
                    val audioDurationSeconds = (doc.getLong("audioDurationSeconds") ?: 180).toInt()
                    val transferTimeSeconds = (doc.getLong("transferTimeSeconds") ?: 600).toInt()

                    @Suppress("UNCHECKED_CAST")
                    val rawQuestions = doc.get("questions") as? List<Map<String, Any>> ?: emptyList()

                    val questions = rawQuestions.map { qMap ->
                        val typeStr = qMap["type"] as? String ?: "MULTIPLE_CHOICE"
                        val qType = try { ListeningQuestionType.valueOf(typeStr) } catch (_: Exception) { ListeningQuestionType.MULTIPLE_CHOICE }
                        @Suppress("UNCHECKED_CAST")
                        val options = qMap["options"] as? List<String> ?: emptyList()
                        @Suppress("UNCHECKED_CAST")
                        val matchingOptions = qMap["matchingOptions"] as? List<String> ?: emptyList()

                        ListeningQuestion(
                            id = (qMap["id"] as? Number)?.toInt() ?: 0,
                            sectionNumber = (qMap["sectionNumber"] as? Number)?.toInt() ?: 1,
                            type = qType,
                            questionText = qMap["questionText"] as? String ?: "",
                            formContext = qMap["formContext"] as? String ?: "",
                            options = options,
                            matchingOptions = matchingOptions,
                            correctAnswer = qMap["correctAnswer"] as? String ?: "",
                            explanation = qMap["explanation"] as? String ?: ""
                        )
                    }

                    ListeningTest(
                        id = id,
                        title = title,
                        difficultyLevel = difficultyLevel,
                        targetBand = targetBand,
                        audioUrl = audioUrl,
                        audioDurationSeconds = audioDurationSeconds,
                        transferTimeSeconds = transferTimeSeconds,
                        questions = questions
                    )
                } catch (_: Exception) {
                    null
                }
            }

            Result.success(if (tests.isEmpty()) sampleListeningTests else tests)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.LIST, path, auth)
            Result.failure(e)
        }
    }

    suspend fun fetchListeningTests(): List<ListeningTest> =
        fetchListeningTestsResult().getOrElse { sampleListeningTests }

    suspend fun saveListeningAttempt(attempt: ListeningAttempt): Result<Unit> = withContext(Dispatchers.IO) {
        if (isGuestMode) return@withContext Result.success(Unit)
        val userId = requireUserId()
        val docRef = db.collection("users")
            .document(userId)
            .collection("listeningAttempts")
            .document(attempt.id)

        try {
            val attemptData = mapOf(
                "id" to attempt.id,
                "testId" to attempt.testId,
                "testTitle" to attempt.testTitle,
                "userId" to userId,
                "userAnswers" to attempt.userAnswers,
                "score" to attempt.score,
                "totalQuestions" to attempt.totalQuestions,
                "bandScore" to attempt.bandScore,
                "timeTakenSeconds" to attempt.timeTakenSeconds,
                "timestamp" to attempt.timestamp,
                "createdAt" to FieldValue.serverTimestamp()
            )
            docRef.set(attemptData).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path, auth)
            Result.failure(e)
        }
    }

    private val sampleWritingTasks = listOf(
        WritingTask(
            id = "writing_task_01",
            taskType = "Task 1",
            title = "Global Renewable Energy Production Trends (2010–2025)",
            prompt = "The line chart illustrates the percentage of electricity generated from renewable sources in Europe, Asia-Pacific, North America, and Latin America from 2010 to 2025. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
            imageUrl = "https://images.unsplash.com/photo-1466611653911-95081537e5b7?auto=format&fit=crop&w=800&q=80",
            difficultyLevel = "Medium",
            targetWordCount = 150,
            recommendedTimeMinutes = 20
        ),
        WritingTask(
            id = "writing_task_02",
            taskType = "Task 2",
            title = "Artificial Intelligence & Workplace Automation",
            prompt = "Some people believe that the increasing reliance on artificial intelligence and automation in the workplace will lead to widespread unemployment, while others argue it will create new opportunities and higher quality jobs. Discuss both views and give your own opinion.",
            imageUrl = null,
            difficultyLevel = "Medium",
            targetWordCount = 250,
            recommendedTimeMinutes = 40
        ),
        WritingTask(
            id = "writing_task_03",
            taskType = "Task 2",
            title = "Environmental Protection vs Economic Growth",
            prompt = "Economic development often results in environmental degradation. Some people think that governments should prioritize environmental protection over economic growth, while others believe that economic prosperity is essential for solving environmental issues. Discuss both sides and give your opinion.",
            imageUrl = null,
            difficultyLevel = "Hard",
            targetWordCount = 250,
            recommendedTimeMinutes = 40
        )
    )

    suspend fun fetchWritingTasksResult(): Result<List<WritingTask>> = withContext(Dispatchers.IO) {
        if (isGuestMode) return@withContext Result.success(sampleWritingTasks)
        val path = "writingTasks"
        try {
            val snapshot = db.collection(path).get().await()
            if (snapshot.isEmpty) {
                return@withContext Result.success(sampleWritingTasks)
            }

            val tasks = snapshot.documents.mapNotNull { doc ->
                try {
                    WritingTask(
                        id = doc.id,
                        taskType = doc.getString("taskType") ?: "Task 1",
                        title = doc.getString("title") ?: "",
                        prompt = doc.getString("prompt") ?: "",
                        imageUrl = doc.getString("imageUrl"),
                        difficultyLevel = doc.getString("difficultyLevel") ?: "Medium",
                        targetWordCount = (doc.getLong("targetWordCount") ?: 150).toInt(),
                        recommendedTimeMinutes = (doc.getLong("recommendedTimeMinutes") ?: 20).toInt()
                    )
                } catch (_: Exception) {
                    null
                }
            }

            Result.success(if (tasks.isEmpty()) sampleWritingTasks else tasks)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.LIST, path, auth)
            Result.failure(e)
        }
    }

    suspend fun fetchWritingTasks(): List<WritingTask> =
        fetchWritingTasksResult().getOrElse { sampleWritingTasks }

    suspend fun saveWritingAttempt(attempt: WritingAttempt): Result<Unit> = withContext(Dispatchers.IO) {
        if (isGuestMode) return@withContext Result.success(Unit)
        val userId = requireUserId()
        val docRef = db.collection("users")
            .document(userId)
            .collection("writingAttempts")
            .document(attempt.id)

        try {
            val criteriaMapList = attempt.criteriaScores.map { c ->
                mapOf(
                    "criterionName" to c.criterionName,
                    "score" to c.score,
                    "feedbackNote" to c.feedbackNote
                )
            }

            val attemptData = mapOf(
                "id" to attempt.id,
                "taskId" to attempt.taskId,
                "taskTitle" to attempt.taskTitle,
                "taskType" to attempt.taskType,
                "userId" to userId,
                "inputMethod" to attempt.inputMethod,
                "answerText" to attempt.answerText,
                "photoUri" to attempt.photoUri,
                "overallBand" to attempt.overallBand,
                "criteriaScores" to criteriaMapList,
                "generalFeedback" to attempt.generalFeedback,
                "wordCount" to attempt.wordCount,
                "timeTakenSeconds" to attempt.timeTakenSeconds,
                "timestamp" to attempt.timestamp,
                "createdAt" to FieldValue.serverTimestamp()
            ).filterValues { it != null }

            docRef.set(attemptData).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path, auth)
            Result.failure(e)
        }
    }

    private val sampleSpeakingTasks = listOf(
        SpeakingTask(
            id = "speaking_task_01",
            partNumber = 1,
            title = "Part 1: Hometown, Studies & Free Time",
            topic = "Personal & Daily Life Routine",
            part1Questions = listOf(
                "Let's talk about your hometown. Where is your hometown located?",
                "Do you work or are you a student? What do you find most interesting about it?",
                "What do you usually do in your free time to relax after a long day?"
            ),
            difficultyLevel = "Easy"
        ),
        SpeakingTask(
            id = "speaking_task_02",
            partNumber = 2,
            title = "Part 2: Cue Card - Memorable Journey",
            topic = "Travel & Memorable Experiences",
            part2CueCard = "Describe a memorable trip or journey you took that made a lasting impression on you.",
            part2Bullets = listOf(
                "Where you went and who you traveled with",
                "What activities you did during the trip",
                "Why this journey was particularly memorable to you"
            ),
            part3Questions = listOf(
                "How have people's travel habits changed in your country over the last decade?",
                "Do you think international tourism does more harm or good to local cultures?"
            ),
            difficultyLevel = "Medium"
        ),
        SpeakingTask(
            id = "speaking_task_03",
            partNumber = 3,
            title = "Part 3: Deep Discussion - AI & Future Society",
            topic = "Technology, Automation & Future Employment",
            part3Questions = listOf(
                "In what ways might artificial intelligence impact traditional employment structures in the next 20 years?",
                "Do you agree that ethical guidelines should regulate AI development globally?",
                "How can educational institutions adapt curricula to prepare youth for an automated workplace?"
            ),
            difficultyLevel = "Hard"
        )
    )

    suspend fun fetchSpeakingTasksResult(): Result<List<SpeakingTask>> = withContext(Dispatchers.IO) {
        if (isGuestMode) return@withContext Result.success(sampleSpeakingTasks)
        val path = "speakingTasks"
        try {
            val snapshot = db.collection(path).get().await()
            if (snapshot.isEmpty) {
                return@withContext Result.success(sampleSpeakingTasks)
            }

            val tasks = snapshot.documents.mapNotNull { doc ->
                try {
                    val p1 = (doc.get("part1Questions") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList()
                    val p2b = (doc.get("part2Bullets") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList()
                    val p3 = (doc.get("part3Questions") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList()

                    SpeakingTask(
                        id = doc.id,
                        partNumber = (doc.getLong("partNumber") ?: 1).toInt(),
                        title = doc.getString("title") ?: "",
                        topic = doc.getString("topic") ?: "",
                        part1Questions = p1,
                        part2CueCard = doc.getString("part2CueCard") ?: "",
                        part2Bullets = p2b,
                        part3Questions = p3,
                        difficultyLevel = doc.getString("difficultyLevel") ?: "Medium"
                    )
                } catch (_: Exception) {
                    null
                }
            }

            Result.success(if (tasks.isEmpty()) sampleSpeakingTasks else tasks)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.LIST, path, auth)
            Result.failure(e)
        }
    }

    suspend fun fetchSpeakingTasks(): List<SpeakingTask> =
        fetchSpeakingTasksResult().getOrElse { sampleSpeakingTasks }

    suspend fun saveSpeakingAttempt(attempt: SpeakingAttempt): Result<Unit> = withContext(Dispatchers.IO) {
        if (isGuestMode) return@withContext Result.success(Unit)
        val userId = requireUserId()
        val docRef = db.collection("users")
            .document(userId)
            .collection("speakingAttempts")
            .document(attempt.id)

        try {
            val criteriaMapList = attempt.criteriaScores.map { c ->
                mapOf(
                    "criterionName" to c.criterionName,
                    "score" to c.score,
                    "feedbackNote" to c.feedbackNote
                )
            }

            val attemptData = mapOf(
                "id" to attempt.id,
                "taskId" to attempt.taskId,
                "taskTitle" to attempt.taskTitle,
                "partNumber" to attempt.partNumber,
                "userId" to userId,
                "audioFilePath" to attempt.audioFilePath,
                "transcription" to attempt.transcription,
                "overallBand" to attempt.overallBand,
                "criteriaScores" to criteriaMapList,
                "generalFeedback" to attempt.generalFeedback,
                "pronunciationAssessmentNote" to attempt.pronunciationAssessmentNote,
                "instructorReview" to attempt.instructorReview,
                "timestamp" to attempt.timestamp,
                "createdAt" to FieldValue.serverTimestamp()
            ).filterValues { it != null }

            docRef.set(attemptData).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path, auth)
            Result.failure(e)
        }
    }

    private val sampleVideoLessons = listOf(
        VideoLesson(
            id = "lesson_l1",
            title = "IELTS Listening Maps: New Strategy + Practice",
            skillCategory = "Listening",
            topic = "Form & Map Labelling",
            description = "Avoid the spelling, distractor, and direction traps students make most in IELTS Listening Sections 1 and 2.",
            duration = "12:15",
            thumbnailUrl = "https://i.ytimg.com/vi/twjWvYQ-saM/hqdefault.jpg",
            videoUrl = "https://www.youtube.com/watch?v=twjWvYQ-saM",
            youtubeVideoId = "twjWvYQ-saM",
            contentType = "VIDEO",
            channelTitle = "Fastrack IELTS",
            viewCountLabel = "IELTS Lesson",
            sourceType = "YOUTUBE"
        ),
        VideoLesson(
            id = "lesson_l2",
            title = "Band 9 Strategy for IELTS Listening Maps",
            skillCategory = "Listening",
            topic = "Map & Diagram Matching",
            description = "Master compass bearings, spatial prepositions, and real-time audio tracking for map and diagram labelling.",
            duration = "14:30",
            thumbnailUrl = "https://i.ytimg.com/vi/-aBW-RHtcrE/hqdefault.jpg",
            videoUrl = "https://www.youtube.com/watch?v=-aBW-RHtcrE",
            youtubeVideoId = "-aBW-RHtcrE",
            contentType = "VIDEO",
            channelTitle = "IELTS Advantage",
            viewCountLabel = "IELTS Lesson",
            sourceType = "YOUTUBE"
        ),
        VideoLesson(
            id = "lesson_r1",
            title = "Band 9 IELTS Reading True / False / Not Given",
            skillCategory = "Reading",
            topic = "Time Management & Key Words",
            description = "Step-by-step Academic Reading strategy for scanning keywords and resolving True, False, and Not Given statements.",
            duration = "13:20",
            thumbnailUrl = "https://i.ytimg.com/vi/JkWwZt8UwA4/hqdefault.jpg",
            videoUrl = "https://www.youtube.com/watch?v=JkWwZt8UwA4",
            youtubeVideoId = "JkWwZt8UwA4",
            contentType = "VIDEO",
            channelTitle = "Fastrack IELTS",
            viewCountLabel = "IELTS Lesson",
            sourceType = "YOUTUBE"
        ),
        VideoLesson(
            id = "lesson_r2",
            title = "IELTS Reading Tips: True False Not Given",
            skillCategory = "Reading",
            topic = "Factual & Claim Matching",
            description = "Disambiguate 'Not Given' claims from contradicted facts using passage evidence and paraphrasing.",
            duration = "10:45",
            thumbnailUrl = "https://i.ytimg.com/vi/WYl9PX7Ua_Q/hqdefault.jpg",
            videoUrl = "https://www.youtube.com/watch?v=WYl9PX7Ua_Q",
            youtubeVideoId = "WYl9PX7Ua_Q",
            contentType = "VIDEO",
            channelTitle = "IELTS Liz",
            viewCountLabel = "IELTS Lesson",
            sourceType = "YOUTUBE"
        ),
        VideoLesson(
            id = "lesson_w1",
            title = "Complete Guide to IELTS Academic Writing Task 1",
            skillCategory = "Writing",
            topic = "Academic Task 1 Line & Bar Charts",
            description = "How to write a Band 8+ overall summary paragraph and compare main data trends accurately.",
            duration = "16:10",
            thumbnailUrl = "https://i.ytimg.com/vi/A6_0QjlNJqk/hqdefault.jpg",
            videoUrl = "https://www.youtube.com/watch?v=A6_0QjlNJqk",
            youtubeVideoId = "A6_0QjlNJqk",
            contentType = "VIDEO",
            channelTitle = "Fastrack IELTS",
            viewCountLabel = "IELTS Lesson",
            sourceType = "YOUTUBE"
        ),
        VideoLesson(
            id = "lesson_s1",
            title = "IELTS Speaking Test with Feedback – Band 8.5",
            skillCategory = "Speaking",
            topic = "Cue Card Delivery & Coherence",
            description = "Real mock IELTS Speaking interview with examiner commentary across Part 1, Part 2 cue card, and Part 3.",
            duration = "15:05",
            thumbnailUrl = "https://i.ytimg.com/vi/zcWIcECLKmo/hqdefault.jpg",
            videoUrl = "https://www.youtube.com/watch?v=zcWIcECLKmo",
            youtubeVideoId = "zcWIcECLKmo",
            contentType = "VIDEO",
            channelTitle = "IELTS Advantage",
            viewCountLabel = "IELTS Lesson",
            sourceType = "YOUTUBE"
        )
    )

    suspend fun fetchVideoLessonsResult(): Result<List<VideoLesson>> = withContext(Dispatchers.IO) {
        if (isGuestMode) return@withContext Result.success(sampleVideoLessons)
        val path = "videoLessons"
        try {
            val snapshot = db.collection(path).get().await()
            if (snapshot.isEmpty) {
                return@withContext Result.success(sampleVideoLessons)
            }

            val lessons = snapshot.documents.mapNotNull { doc ->
                try {
                    val rawLesson = VideoLesson(
                        id = doc.id,
                        title = doc.getString("title") ?: "",
                        skillCategory = doc.getString("skillCategory") ?: "General",
                        topic = doc.getString("topic") ?: "",
                        description = doc.getString("description") ?: "",
                        duration = doc.getString("duration") ?: "",
                        thumbnailUrl = doc.getString("thumbnailUrl") ?: "",
                        videoUrl = doc.getString("videoUrl") ?: "",
                        youtubeVideoId = doc.getString("youtubeVideoId"),
                        playlistId = doc.getString("playlistId"),
                        contentType = doc.getString("contentType") ?: "VIDEO",
                        channelTitle = doc.getString("channelTitle") ?: "",
                        viewCountLabel = doc.getString("viewCountLabel") ?: "",
                        episodeCount = (doc.getLong("episodeCount") ?: 1L).toInt().coerceAtLeast(1),
                        sourceType = doc.getString("sourceType") ?: "MP4"
                    )
                    com.example.data.service.MediaPlayerUtils.sanitizeLessonMedia(
                        rawLesson,
                        sampleVideoLessons
                    )
                } catch (_: Exception) {
                    null
                }
            }

            Result.success(if (lessons.isEmpty()) sampleVideoLessons else lessons)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.LIST, path, auth)
            Result.failure(e)
        }
    }

    suspend fun fetchVideoLessons(): List<VideoLesson> =
        fetchVideoLessonsResult().getOrElse { sampleVideoLessons }

    suspend fun fetchUserLessonProgressResult(
        userIdParam: String = auth.currentUser?.uid ?: "unauthenticated"
    ): Result<Map<String, LessonProgress>> = withContext(Dispatchers.IO) {
        if (isGuestMode) return@withContext Result.success(guestLessonProgress.toMap())
        val targetUserId = userIdParam.ifEmpty { auth.currentUser?.uid ?: "unauthenticated" }
        val path = "users/$targetUserId/lessonProgress"

        try {
            val snapshot = db.collection("users")
                .document(targetUserId)
                .collection("lessonProgress")
                .get()
                .await()

            val progressMap = mutableMapOf<String, LessonProgress>()
            for (doc in snapshot.documents) {
                val lessonId = doc.id
                val lastPositionMs = doc.getLong("lastPositionMs") ?: 0L
                val durationMs = doc.getLong("durationMs") ?: 0L
                val completed = doc.getBoolean("completed") ?: false
                val updated = doc.getLong("lastUpdatedTimestamp") ?: System.currentTimeMillis()

                progressMap[lessonId] = LessonProgress(
                    lessonId = lessonId,
                    lastPositionMs = lastPositionMs,
                    durationMs = durationMs,
                    completed = completed,
                    lastUpdatedTimestamp = updated
                )
            }
            Result.success(progressMap)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.LIST, path, auth)
            Result.failure(e)
        }
    }

    suspend fun fetchUserLessonProgress(userIdParam: String): Map<String, LessonProgress> =
        fetchUserLessonProgressResult(userIdParam).getOrElse { emptyMap() }

    suspend fun saveUserLessonProgress(userIdParam: String, progress: LessonProgress): Result<Unit> =
        withContext(Dispatchers.IO) {
            if (isGuestMode) {
                guestLessonProgress[progress.lessonId] = progress
                return@withContext Result.success(Unit)
            }
            val userId = requireUserId()
            val docRef = db.collection("users")
                .document(userId)
                .collection("lessonProgress")
                .document(progress.lessonId)

            try {
                val data = mapOf(
                    "lessonId" to progress.lessonId,
                    "lastPositionMs" to progress.lastPositionMs,
                    "durationMs" to progress.durationMs,
                    "completed" to progress.completed,
                    "lastUpdatedTimestamp" to progress.lastUpdatedTimestamp,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                docRef.set(data).await()
                Result.success(Unit)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                handleFirestoreError(e, OperationType.WRITE, docRef.path, auth)
                Result.failure(e)
            }
        }

    private val sampleMockExams = listOf(
        MockExam(
            id = "mock_weekly_01",
            title = "Weekly Mock Exam #1 (Standard)",
            examType = "WEEKLY",
            difficultyLevel = "Standard",
            startDate = "2026-07-28",
            endDate = "2026-08-04",
            listeningTestId = "listening_test_medium_01",
            readingTestId = "reading_test_medium_01",
            writingTaskId = "writing_task_02",
            speakingTaskId = "speaking_task_01",
            totalDurationMinutes = 160
        ),
        MockExam(
            id = "mock_monthly_01",
            title = "Monthly Full Sitting Exam (Challenging)",
            examType = "MONTHLY",
            difficultyLevel = "Challenging",
            startDate = "2026-07-01",
            endDate = "2026-07-31",
            listeningTestId = "listening_test_easy_02",
            readingTestId = "reading_test_hard_03",
            writingTaskId = "writing_task_03",
            speakingTaskId = "speaking_task_02",
            totalDurationMinutes = 160
        )
    )

    suspend fun fetchMockExamsResult(): Result<List<MockExam>> = withContext(Dispatchers.IO) {
        if (isGuestMode) return@withContext Result.success(sampleMockExams)
        val path = "mockExams"
        try {
            val snapshot = db.collection(path).get().await()
            if (snapshot.isEmpty) {
                return@withContext Result.success(sampleMockExams)
            }

            val exams = snapshot.documents.mapNotNull { doc ->
                try {
                    MockExam(
                        id = doc.id,
                        title = doc.getString("title") ?: "",
                        examType = doc.getString("examType") ?: "WEEKLY",
                        difficultyLevel = doc.getString("difficultyLevel") ?: "Standard",
                        startDate = doc.getString("startDate") ?: "",
                        endDate = doc.getString("endDate") ?: "",
                        listeningTestId = doc.getString("listeningTestId") ?: "listening_test_medium_01",
                        readingTestId = doc.getString("readingTestId") ?: "reading_test_medium_01",
                        writingTaskId = doc.getString("writingTaskId") ?: "writing_task_02",
                        speakingTaskId = doc.getString("speakingTaskId") ?: "speaking_task_01",
                        totalDurationMinutes = (doc.getLong("totalDurationMinutes") ?: 160).toInt()
                    )
                } catch (_: Exception) {
                    null
                }
            }

            Result.success(if (exams.isEmpty()) sampleMockExams else exams)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.LIST, path, auth)
            Result.failure(e)
        }
    }

    suspend fun fetchMockExams(): List<MockExam> =
        fetchMockExamsResult().getOrElse { sampleMockExams }

    suspend fun fetchUserMockAttemptsResult(
        userIdParam: String = auth.currentUser?.uid ?: "unauthenticated"
    ): Result<List<MockExamAttempt>> = withContext(Dispatchers.IO) {
        if (isGuestMode) {
            return@withContext Result.success(guestMockAttempts.sortedByDescending { it.startTimeMillis })
        }
        val targetUserId = userIdParam.ifEmpty { auth.currentUser?.uid ?: "unauthenticated" }
        val path = "users/$targetUserId/mockExamAttempts"

        try {
            val snapshot = db.collection("users")
                .document(targetUserId)
                .collection("mockExamAttempts")
                .get()
                .await()

            val attempts = snapshot.documents.mapNotNull { doc ->
                try {
                    MockExamAttempt(
                        attemptId = doc.id,
                        mockExamId = doc.getString("mockExamId") ?: "",
                        userId = doc.getString("userId") ?: targetUserId,
                        examTitle = doc.getString("examTitle") ?: "",
                        examType = doc.getString("examType") ?: "WEEKLY",
                        startTimeMillis = doc.getLong("startTimeMillis") ?: 0L,
                        endTimeMillis = doc.getLong("endTimeMillis") ?: 0L,
                        status = doc.getString("status") ?: "COMPLETED",
                        currentSection = doc.getString("currentSection") ?: "COMPLETED",
                        listeningBand = doc.getDouble("listeningBand") ?: 0.0,
                        readingBand = doc.getDouble("readingBand") ?: 0.0,
                        writingBand = doc.getDouble("writingBand") ?: 0.0,
                        speakingBand = doc.getDouble("speakingBand") ?: 0.0,
                        overallBand = doc.getDouble("overallBand") ?: 0.0,
                        listeningAnswersJson = doc.getString("listeningAnswersJson") ?: "",
                        readingAnswersJson = doc.getString("readingAnswersJson") ?: "",
                        writingEssayText = doc.getString("writingEssayText") ?: "",
                        speakingAudioUri = doc.getString("speakingAudioUri") ?: "",
                        officialTimeUpTimeMillis = doc.getLong("officialTimeUpTimeMillis") ?: 0L,
                        actualSubmissionTimeMillis = doc.getLong("actualSubmissionTimeMillis") ?: 0L
                    )
                } catch (_: Exception) {
                    null
                }
            }.sortedByDescending { it.startTimeMillis }

            Result.success(attempts)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.LIST, path, auth)
            Result.failure(e)
        }
    }

    suspend fun fetchUserMockAttempts(userIdParam: String): List<MockExamAttempt> =
        fetchUserMockAttemptsResult(userIdParam).getOrElse { emptyList() }

    suspend fun saveMockExamAttempt(userIdParam: String, attempt: MockExamAttempt): Result<Unit> =
        withContext(Dispatchers.IO) {
            if (isGuestMode) {
                guestMockAttempts.removeAll { it.attemptId == attempt.attemptId }
                guestMockAttempts.add(0, attempt.copy(userId = "guest_local"))
                return@withContext Result.success(Unit)
            }
            val userId = requireUserId()
            val docRef = db.collection("users")
                .document(userId)
                .collection("mockExamAttempts")
                .document(attempt.attemptId)

            try {
                val data = mapOf(
                    "attemptId" to attempt.attemptId,
                    "mockExamId" to attempt.mockExamId,
                    "userId" to userId,
                    "examTitle" to attempt.examTitle,
                    "examType" to attempt.examType,
                    "startTimeMillis" to attempt.startTimeMillis,
                    "endTimeMillis" to attempt.endTimeMillis,
                    "status" to attempt.status,
                    "currentSection" to attempt.currentSection,
                    "listeningBand" to attempt.listeningBand,
                    "readingBand" to attempt.readingBand,
                    "writingBand" to attempt.writingBand,
                    "speakingBand" to attempt.speakingBand,
                    "overallBand" to attempt.overallBand,
                    "listeningAnswersJson" to attempt.listeningAnswersJson,
                    "readingAnswersJson" to attempt.readingAnswersJson,
                    "writingEssayText" to attempt.writingEssayText,
                    "speakingAudioUri" to attempt.speakingAudioUri,
                    "officialTimeUpTimeMillis" to attempt.officialTimeUpTimeMillis,
                    "actualSubmissionTimeMillis" to attempt.actualSubmissionTimeMillis,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                docRef.set(data).await()
                Result.success(Unit)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                handleFirestoreError(e, OperationType.WRITE, docRef.path, auth)
                Result.failure(e)
            }
        }

    // ==========================================
    // PARTNER CENTER LOCATOR & BOOKING MODULE
    // ==========================================

    private val samplePartnerCenters = listOf(
        PartnerCenter(
            id = "center_dhanmondi_01",
            name = "Dhanmondi Practice Academy & IELTS Lab",
            address = "4th Floor, House 12, Road 5, Dhanmondi, Dhaka",
            city = "Dhaka",
            latitude = 23.7461,
            longitude = 90.3742,
            description = "State-of-the-art practice facility with high-fidelity headphone stations for practice listening tests and dedicated exam desks.",
            contactPhone = "+880 1711-223344",
            contactEmail = "dhanmondi@partnerpractice.bd",
            rating = 4.9,
            slots = listOf(
                PartnerSlot(
                    slotId = "slot_dhaka_01",
                    date = "2026-08-05",
                    time = "10:00 AM - 01:00 PM",
                    title = "Full Practice Mock Test (4 Skills)",
                    slotType = "PRACTICE_MOCK",
                    priceBdt = 1500.0,
                    capacity = 20,
                    seatsRemaining = 8
                ),
                PartnerSlot(
                    slotId = "slot_dhaka_02",
                    date = "2026-08-05",
                    time = "03:00 PM - 05:00 PM",
                    title = "Writing Task 1 & 2 Feedback Session",
                    slotType = "COACHING_SESSION",
                    priceBdt = 800.0,
                    capacity = 15,
                    seatsRemaining = 12
                ),
                PartnerSlot(
                    slotId = "slot_dhaka_03",
                    date = "2026-08-08",
                    time = "10:00 AM - 01:00 PM",
                    title = "Weekly Full Practice Mock Sitting",
                    slotType = "PRACTICE_MOCK",
                    priceBdt = 1500.0,
                    capacity = 20,
                    seatsRemaining = 15
                )
            )
        ),
        PartnerCenter(
            id = "center_uttara_02",
            name = "Uttara IELTS Practice & Prep Center",
            address = "Level 5, Sector 3, Uttara Model Town, Dhaka",
            city = "Dhaka",
            latitude = 23.8759,
            longitude = 90.3795,
            description = "Quiet, sound-proof practice rooms and expert evaluation coaches for mock speaking interviews and writing review.",
            contactPhone = "+880 1812-334455",
            contactEmail = "uttara@partnerprep.bd",
            rating = 4.8,
            slots = listOf(
                PartnerSlot(
                    slotId = "slot_uttara_01",
                    date = "2026-08-06",
                    time = "09:30 AM - 12:30 PM",
                    title = "Full Practice Mock Test (4 Skills)",
                    slotType = "PRACTICE_MOCK",
                    priceBdt = 1400.0,
                    capacity = 25,
                    seatsRemaining = 10
                ),
                PartnerSlot(
                    slotId = "slot_uttara_02",
                    date = "2026-08-07",
                    time = "02:30 PM - 04:30 PM",
                    title = "1-on-1 Speaking Mock Interview",
                    slotType = "COACHING_SESSION",
                    priceBdt = 1000.0,
                    capacity = 10,
                    seatsRemaining = 5
                )
            )
        ),
        PartnerCenter(
            id = "center_agrabad_03",
            name = "Agrabad Practice Hub & Coaching",
            address = "Jahan Building, Agrabad Commercial Area, Chittagong",
            city = "Chittagong",
            latitude = 22.3244,
            longitude = 91.8143,
            description = "Premier Chittagong center offering timed full mock exam sittings with instant score analytics.",
            contactPhone = "+880 1913-445566",
            contactEmail = "ctg.agrabad@partnerprep.bd",
            rating = 4.7,
            slots = listOf(
                PartnerSlot(
                    slotId = "slot_ctg_01",
                    date = "2026-08-06",
                    time = "10:00 AM - 01:00 PM",
                    title = "Chittagong Full Practice Mock Sitting",
                    slotType = "PRACTICE_MOCK",
                    priceBdt = 1300.0,
                    capacity = 20,
                    seatsRemaining = 12
                ),
                PartnerSlot(
                    slotId = "slot_ctg_02",
                    date = "2026-08-09",
                    time = "04:00 PM - 06:00 PM",
                    title = "Listening & Reading Strategy Workshop",
                    slotType = "COACHING_SESSION",
                    priceBdt = 750.0,
                    capacity = 20,
                    seatsRemaining = 18
                )
            )
        ),
        PartnerCenter(
            id = "center_sylhet_04",
            name = "Sylhet Zindabazar Practice Center",
            address = "3rd Floor, Millennium Market, Zindabazar, Sylhet",
            city = "Sylhet",
            latitude = 24.8949,
            longitude = 91.8687,
            description = "Spacious study hall with real exam condition environment for practice mock tests.",
            contactPhone = "+880 1614-556677",
            contactEmail = "sylhet@partnerprep.bd",
            rating = 4.8,
            slots = listOf(
                PartnerSlot(
                    slotId = "slot_sylhet_01",
                    date = "2026-08-07",
                    time = "10:00 AM - 01:00 PM",
                    title = "Sylhet Full Practice Mock Test",
                    slotType = "PRACTICE_MOCK",
                    priceBdt = 1350.0,
                    capacity = 20,
                    seatsRemaining = 14
                )
            )
        )
    )

    suspend fun getPartnerCentersResult(): Result<List<PartnerCenter>> = withContext(Dispatchers.IO) {
        if (isGuestMode) return@withContext Result.success(samplePartnerCenters)
        val path = "partnerCenters"
        try {
            val snapshot = db.collection(path).get().await()
            if (snapshot.isEmpty) {
                return@withContext Result.success(samplePartnerCenters)
            }
            val centers = snapshot.documents.mapNotNull { doc ->
                try {
                    val id = doc.id
                    val name = doc.getString("name") ?: ""
                    val address = doc.getString("address") ?: ""
                    val city = doc.getString("city") ?: ""
                    val latitude = doc.getDouble("latitude") ?: 0.0
                    val longitude = doc.getDouble("longitude") ?: 0.0
                    val description = doc.getString("description") ?: ""
                    val contactPhone = doc.getString("contactPhone") ?: ""
                    val contactEmail = doc.getString("contactEmail") ?: ""
                    val rating = doc.getDouble("rating") ?: 4.8

                    @Suppress("UNCHECKED_CAST")
                    val slotsList = (doc.get("slots") as? List<Map<String, Any>>)?.map { slotMap ->
                        PartnerSlot(
                            slotId = slotMap["slotId"] as? String ?: "",
                            date = slotMap["date"] as? String ?: "",
                            time = slotMap["time"] as? String ?: "",
                            title = slotMap["title"] as? String ?: "",
                            slotType = slotMap["slotType"] as? String ?: "PRACTICE_MOCK",
                            priceBdt = (slotMap["priceBdt"] as? Number)?.toDouble() ?: 1500.0,
                            capacity = (slotMap["capacity"] as? Number)?.toInt() ?: 20,
                            seatsRemaining = (slotMap["seatsRemaining"] as? Number)?.toInt() ?: 20
                        )
                    } ?: emptyList()

                    PartnerCenter(
                        id = id,
                        name = name,
                        address = address,
                        city = city,
                        latitude = latitude,
                        longitude = longitude,
                        description = description,
                        contactPhone = contactPhone,
                        contactEmail = contactEmail,
                        rating = rating,
                        slots = slotsList
                    )
                } catch (_: Exception) {
                    null
                }
            }
            Result.success(if (centers.isEmpty()) samplePartnerCenters else centers)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.LIST, path, auth)
            Result.failure(e)
        }
    }

    suspend fun getPartnerCenters(): List<PartnerCenter> =
        getPartnerCentersResult().getOrElse { samplePartnerCenters }

    /**
     * Executes atomic Firestore transaction to book slot and decrement seatsRemaining
     * when the center document exists in Firestore, or saves the user's booking directly
     * when selecting from the bundled offline partner center directory.
     */
    suspend fun bookCenterSlotAtomic(booking: CenterBooking): Result<CenterBooking> =
        withContext(Dispatchers.IO) {
            if (isGuestMode) {
                return@withContext Result.failure(
                    IllegalStateException("Please sign in with Google or Phone to book a partner center slot.")
                )
            }
            val userId = requireUserId()
            val scopedBooking = booking.copy(userId = userId)
            val centerRef = db.collection("partnerCenters").document(scopedBooking.centerId)
            val userBookingRef = db.collection("users")
                .document(userId)
                .collection("centerBookings")
                .document(scopedBooking.bookingId)

            val bookingData = mapOf(
                "bookingId" to scopedBooking.bookingId,
                "userId" to userId,
                "userName" to scopedBooking.userName,
                "userPhone" to scopedBooking.userPhone,
                "centerId" to scopedBooking.centerId,
                "centerName" to scopedBooking.centerName,
                "centerAddress" to scopedBooking.centerAddress,
                "slotId" to scopedBooking.slotId,
                "slotDate" to scopedBooking.slotDate,
                "slotTime" to scopedBooking.slotTime,
                "slotTitle" to scopedBooking.slotTitle,
                "slotType" to scopedBooking.slotType,
                "priceBdt" to scopedBooking.priceBdt,
                "paymentStatus" to scopedBooking.paymentStatus,
                "paymentTranId" to scopedBooking.paymentTranId,
                "bookingStatus" to scopedBooking.bookingStatus,
                "createdAtMillis" to scopedBooking.createdAtMillis,
                "createdAt" to FieldValue.serverTimestamp()
            )

            try {
                val resultBooking = db.runTransaction { transaction ->
                    val snapshot = transaction.get(centerRef)
                    if (snapshot.exists()) {
                        @Suppress("UNCHECKED_CAST")
                        val slotsListRaw = snapshot.get("slots") as? List<Map<String, Any>>
                            ?: throw Exception("No slots found for center.")

                        var seatFoundAndAvailable = false
                        val updatedSlots = slotsListRaw.map { slotMap ->
                            val sId = slotMap["slotId"] as? String ?: ""
                            if (sId == scopedBooking.slotId) {
                                val currentSeats = (slotMap["seatsRemaining"] as? Number)?.toInt() ?: 0
                                if (currentSeats <= 0) {
                                    throw Exception("Sorry, this practice slot is fully booked! No seats remaining.")
                                }
                                seatFoundAndAvailable = true
                                slotMap.toMutableMap().apply {
                                    this["seatsRemaining"] = currentSeats - 1
                                }
                            } else {
                                slotMap
                            }
                        }

                        if (!seatFoundAndAvailable) {
                            throw Exception("Practice slot not found.")
                        }

                        transaction.update(centerRef, "slots", updatedSlots)
                        transaction.set(userBookingRef, bookingData)
                        val centerBookingRef = centerRef.collection("bookings").document(scopedBooking.bookingId)
                        transaction.set(centerBookingRef, bookingData)
                    } else {
                        transaction.set(userBookingRef, bookingData)
                    }
                    scopedBooking
                }.await()

                Result.success(resultBooking)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                handleFirestoreError(e, OperationType.WRITE, userBookingRef.path, auth)
                Result.failure(e)
            }
        }

    suspend fun getUserCenterBookingsResult(
        userIdParam: String = auth.currentUser?.uid ?: "unauthenticated"
    ): Result<List<CenterBooking>> = withContext(Dispatchers.IO) {
        if (isGuestMode) return@withContext Result.success(emptyList())
        val targetUserId = userIdParam.ifEmpty { auth.currentUser?.uid ?: "unauthenticated" }
        val path = "users/$targetUserId/centerBookings"

        try {
            val snapshot = db.collection("users")
                .document(targetUserId)
                .collection("centerBookings")
                .get()
                .await()

            val bookings = snapshot.documents.mapNotNull { doc ->
                try {
                    CenterBooking(
                        bookingId = doc.getString("bookingId") ?: doc.id,
                        userId = doc.getString("userId") ?: targetUserId,
                        userName = doc.getString("userName") ?: "",
                        userPhone = doc.getString("userPhone") ?: "",
                        centerId = doc.getString("centerId") ?: "",
                        centerName = doc.getString("centerName") ?: "",
                        centerAddress = doc.getString("centerAddress") ?: "",
                        slotId = doc.getString("slotId") ?: "",
                        slotDate = doc.getString("slotDate") ?: "",
                        slotTime = doc.getString("slotTime") ?: "",
                        slotTitle = doc.getString("slotTitle") ?: "",
                        slotType = doc.getString("slotType") ?: "",
                        priceBdt = doc.getDouble("priceBdt") ?: 0.0,
                        paymentStatus = doc.getString("paymentStatus") ?: "SUCCESS",
                        paymentTranId = doc.getString("paymentTranId") ?: "",
                        bookingStatus = doc.getString("bookingStatus") ?: "CONFIRMED",
                        createdAtMillis = doc.getLong("createdAtMillis") ?: 0L
                    )
                } catch (_: Exception) {
                    null
                }
            }
            Result.success(bookings)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.LIST, path, auth)
            Result.failure(e)
        }
    }

    suspend fun getUserCenterBookings(
        userIdParam: String = auth.currentUser?.uid ?: ""
    ): List<CenterBooking> =
        getUserCenterBookingsResult(userIdParam).getOrElse { emptyList() }
}
