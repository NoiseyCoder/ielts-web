package com.example.data.repository

import com.example.base.FirestoreEmulatorTestBase
import com.example.data.models.CenterBooking
import com.example.data.models.LessonProgress
import com.example.data.models.ListeningAttempt
import com.example.data.models.MockExamAttempt
import com.example.data.models.ReadingAttempt
import com.example.data.models.SpeakingAttempt
import com.example.data.models.SpeakingCriterionScore
import com.example.data.models.UserProfile
import com.example.data.models.WritingAttempt
import com.example.data.models.WritingCriterionScore
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID

class FirestoreRepositoryRuleTest : FirestoreEmulatorTestBase() {

    @Test
    fun authenticatedOwner_canSaveAndReadUserProfile() = runBlocking {
        val uid = signInTestUser(ALICE_EMAIL)
        val repository = FirestoreRepository(firestore, auth)

        val profile = UserProfile(
            phone = "+8801711223344",
            targetBand = 7.5,
            testDate = "In 3 Months",
            listeningBand = 6.5,
            readingBand = 6.5,
            writingBand = 6.0,
            speakingBand = 6.0,
            isOnboardingCompleted = true
        )

        val saveResult = withTimeout(DEFAULT_TIMEOUT_MS) { repository.saveUserProfile(profile) }
        assertTrue("Expected profile save to succeed: ${saveResult.exceptionOrNull()}", saveResult.isSuccess)

        val fetchResult = withTimeout(DEFAULT_TIMEOUT_MS) { repository.fetchUserProfileResult(uid) }
        assertTrue("Expected profile fetch to succeed: ${fetchResult.exceptionOrNull()}", fetchResult.isSuccess)
        val loaded = fetchResult.getOrThrow()
        assertNotNull(loaded)
        assertEquals(7.5, loaded!!.targetBand, 0.01)
        assertEquals(true, loaded.isOnboardingCompleted)
    }

    @Test
    fun authenticatedOwner_canReadAllCatalogsAndSaveScopedRecords() = runBlocking {
        val uid = signInTestUser(ALICE_EMAIL)
        val repository = FirestoreRepository(firestore, auth)
        val suffix = UUID.randomUUID().toString()

        // Catalog reads (these previously failed with PERMISSION_DENIED when unauthenticated)
        assertTrue(withTimeout(DEFAULT_TIMEOUT_MS) { repository.fetchReadingTestsResult() }.isSuccess)
        assertTrue(withTimeout(DEFAULT_TIMEOUT_MS) { repository.fetchListeningTestsResult() }.isSuccess)
        assertTrue(withTimeout(DEFAULT_TIMEOUT_MS) { repository.fetchWritingTasksResult() }.isSuccess)
        assertTrue(withTimeout(DEFAULT_TIMEOUT_MS) { repository.fetchSpeakingTasksResult() }.isSuccess)
        assertTrue(withTimeout(DEFAULT_TIMEOUT_MS) { repository.fetchVideoLessonsResult() }.isSuccess)
        assertTrue(withTimeout(DEFAULT_TIMEOUT_MS) { repository.fetchMockExamsResult() }.isSuccess)
        assertTrue(withTimeout(DEFAULT_TIMEOUT_MS) { repository.getPartnerCentersResult() }.isSuccess)

        // Objective attempts
        val readingSave = withTimeout(DEFAULT_TIMEOUT_MS) {
            repository.saveReadingAttempt(
                ReadingAttempt(
                    id = "read_$suffix",
                    testId = "reading_test_medium_01",
                    testTitle = "Offshore Wind Energy",
                    userAnswers = mapOf("1" to "B", "2" to "TRUE"),
                    score = 2,
                    totalQuestions = 5,
                    bandScore = 6.0,
                    timeTakenSeconds = 180,
                    timestamp = System.currentTimeMillis()
                )
            )
        }
        assertTrue("Reading attempt failed: ${readingSave.exceptionOrNull()}", readingSave.isSuccess)

        val listeningSave = withTimeout(DEFAULT_TIMEOUT_MS) {
            repository.saveListeningAttempt(
                ListeningAttempt(
                    id = "listen_$suffix",
                    testId = "listening_test_medium_01",
                    testTitle = "Campus Library",
                    userAnswers = mapOf("1" to "En-suite"),
                    score = 1,
                    totalQuestions = 5,
                    bandScore = 5.5,
                    timeTakenSeconds = 120,
                    timestamp = System.currentTimeMillis()
                )
            )
        }
        assertTrue("Listening attempt failed: ${listeningSave.exceptionOrNull()}", listeningSave.isSuccess)

        // Writing & Speaking attempts with nullable optional URIs omitted
        val writingSave = withTimeout(DEFAULT_TIMEOUT_MS) {
            repository.saveWritingAttempt(
                WritingAttempt(
                    id = "write_$suffix",
                    taskId = "writing_task_02",
                    taskTitle = "AI & Automation",
                    taskType = "Task 2",
                    inputMethod = "TEXT",
                    answerText = "Automation presents both opportunities and challenges for modern workers.",
                    photoUri = null,
                    overallBand = 7.0,
                    criteriaScores = listOf(WritingCriterionScore("Task Response", 7.0, "Clear position")),
                    generalFeedback = "Coherent arguments",
                    wordCount = 260,
                    timeTakenSeconds = 1200,
                    timestamp = System.currentTimeMillis()
                )
            )
        }
        assertTrue("Writing attempt failed: ${writingSave.exceptionOrNull()}", writingSave.isSuccess)

        val speakingSave = withTimeout(DEFAULT_TIMEOUT_MS) {
            repository.saveSpeakingAttempt(
                SpeakingAttempt(
                    id = "speak_$suffix",
                    taskId = "speaking_task_01",
                    taskTitle = "Hometown & Studies",
                    partNumber = 1,
                    audioFilePath = null,
                    transcription = "I live in Dhaka and study computer science.",
                    overallBand = 7.0,
                    criteriaScores = listOf(SpeakingCriterionScore("Fluency", 7.0, "Smooth")),
                    generalFeedback = "Good vocabulary",
                    pronunciationAssessmentNote = "Natural rhythm",
                    instructorReview = null,
                    timestamp = System.currentTimeMillis()
                )
            )
        }
        assertTrue("Speaking attempt failed: ${speakingSave.exceptionOrNull()}", speakingSave.isSuccess)

        // Video Lesson progress
        val progressSave = withTimeout(DEFAULT_TIMEOUT_MS) {
            repository.saveUserLessonProgress(
                uid,
                LessonProgress(
                    lessonId = "lesson_l1",
                    lastPositionMs = 45000L,
                    durationMs = 180000L,
                    completed = false,
                    lastUpdatedTimestamp = System.currentTimeMillis()
                )
            )
        }
        assertTrue("Lesson progress failed: ${progressSave.exceptionOrNull()}", progressSave.isSuccess)
        val progressFetch = withTimeout(DEFAULT_TIMEOUT_MS) { repository.fetchUserLessonProgressResult(uid) }
        assertTrue(progressFetch.isSuccess)
        assertTrue(progressFetch.getOrThrow().containsKey("lesson_l1"))

        // Mock Exam lifecycle: IN_PROGRESS -> COMPLETED (then locked)
        val mockId = "mock_$suffix"
        val inProgressAttempt = MockExamAttempt(
            attemptId = mockId,
            mockExamId = "mock_weekly_01",
            userId = uid,
            examTitle = "Weekly Mock Exam #1",
            examType = "WEEKLY",
            startTimeMillis = System.currentTimeMillis(),
            status = "IN_PROGRESS",
            currentSection = "LISTENING"
        )
        assertTrue(withTimeout(DEFAULT_TIMEOUT_MS) { repository.saveMockExamAttempt(uid, inProgressAttempt) }.isSuccess)

        val completedAttempt = inProgressAttempt.copy(
            endTimeMillis = System.currentTimeMillis(),
            status = "COMPLETED",
            currentSection = "COMPLETED",
            listeningBand = 7.5,
            readingBand = 7.0,
            writingBand = 7.0,
            speakingBand = 7.5,
            overallBand = 7.5
        )
        assertTrue(withTimeout(DEFAULT_TIMEOUT_MS) { repository.saveMockExamAttempt(uid, completedAttempt) }.isSuccess)

        // Updating a completed mock attempt must fail with PERMISSION_DENIED
        val postFinalizeUpdate = withTimeout(DEFAULT_TIMEOUT_MS) {
            repository.saveMockExamAttempt(uid, completedAttempt.copy(overallBand = 9.0))
        }
        assertTrue(postFinalizeUpdate.isFailure)
        assertEquals(
            FirebaseFirestoreException.Code.PERMISSION_DENIED,
            postFinalizeUpdate.exceptionOrNull()?.unwrapFirestoreException()?.code
        )

        // Center booking
        val bookingId = "booking_$suffix"
        val bookingResult = withTimeout(DEFAULT_TIMEOUT_MS) {
            repository.bookCenterSlotAtomic(
                CenterBooking(
                    bookingId = bookingId,
                    userId = uid,
                    userName = "Alice",
                    userPhone = "+8801711223344",
                    centerId = "center_dhanmondi_01",
                    centerName = "Dhanmondi Practice Academy",
                    centerAddress = "Road 5, Dhanmondi",
                    slotId = "slot_dhaka_01",
                    slotDate = "2026-08-05",
                    slotTime = "10:00 AM - 01:00 PM",
                    slotTitle = "Full Practice Mock Test",
                    slotType = "PRACTICE_MOCK",
                    priceBdt = 1500.0,
                    paymentStatus = "SUCCESS",
                    paymentTranId = "tx_$suffix",
                    bookingStatus = "CONFIRMED",
                    createdAtMillis = System.currentTimeMillis()
                )
            )
        }
        assertTrue("Booking failed: ${bookingResult.exceptionOrNull()}", bookingResult.isSuccess)
        val bookingsFetch = withTimeout(DEFAULT_TIMEOUT_MS) { repository.getUserCenterBookingsResult(uid) }
        assertTrue(bookingsFetch.isSuccess)
        assertTrue(bookingsFetch.getOrThrow().any { it.bookingId == bookingId })
    }

    @Test
    fun crossUserAccess_isDeniedWithPermissionDenied() = runBlocking {
        val aliceUid = signInTestUser(ALICE_EMAIL)
        val aliceRepo = FirestoreRepository(firestore, auth)
        val suffix = UUID.randomUUID().toString()

        assertTrue(
            withTimeout(DEFAULT_TIMEOUT_MS) {
                aliceRepo.saveUserProfile(
                    UserProfile(
                        phone = "+8801700000001",
                        targetBand = 8.0,
                        isOnboardingCompleted = true
                    )
                )
            }.isSuccess
        )

        assertTrue(
            withTimeout(DEFAULT_TIMEOUT_MS) {
                aliceRepo.bookCenterSlotAtomic(
                    CenterBooking(
                        bookingId = "booking_$suffix",
                        userId = aliceUid,
                        userName = "Alice",
                        userPhone = "+8801700000001",
                        centerId = "center_uttara_02",
                        centerName = "Uttara Center",
                        centerAddress = "Sector 3",
                        slotId = "slot_uttara_01",
                        slotDate = "2026-08-06",
                        slotTime = "09:30 AM",
                        slotTitle = "Full Mock",
                        slotType = "PRACTICE_MOCK",
                        priceBdt = 1400.0,
                        paymentStatus = "SUCCESS",
                        paymentTranId = "tx_$suffix",
                        bookingStatus = "CONFIRMED",
                        createdAtMillis = System.currentTimeMillis()
                    )
                )
            }.isSuccess
        )

        signInTestUser(BOB_EMAIL)
        val bobRepo = FirestoreRepository(firestore, auth)

        val profileResult = withTimeout(DEFAULT_TIMEOUT_MS) { bobRepo.fetchUserProfileResult(aliceUid) }
        assertTrue(profileResult.isFailure)
        assertEquals(
            FirebaseFirestoreException.Code.PERMISSION_DENIED,
            profileResult.exceptionOrNull()?.unwrapFirestoreException()?.code
        )

        val bookingsResult = withTimeout(DEFAULT_TIMEOUT_MS) { bobRepo.getUserCenterBookingsResult(aliceUid) }
        assertTrue(bookingsResult.isFailure)
        assertEquals(
            FirebaseFirestoreException.Code.PERMISSION_DENIED,
            bookingsResult.exceptionOrNull()?.unwrapFirestoreException()?.code
        )

        val progressResult = withTimeout(DEFAULT_TIMEOUT_MS) { bobRepo.fetchUserLessonProgressResult(aliceUid) }
        assertTrue(progressResult.isFailure)
        assertEquals(
            FirebaseFirestoreException.Code.PERMISSION_DENIED,
            progressResult.exceptionOrNull()?.unwrapFirestoreException()?.code
        )

        val mockResult = withTimeout(DEFAULT_TIMEOUT_MS) { bobRepo.fetchUserMockAttemptsResult(aliceUid) }
        assertTrue(mockResult.isFailure)
        assertEquals(
            FirebaseFirestoreException.Code.PERMISSION_DENIED,
            mockResult.exceptionOrNull()?.unwrapFirestoreException()?.code
        )
    }

    @Test
    fun unauthenticatedCaller_isDeniedAcrossAllProtectedCollections() = runBlocking {
        auth.signOut()
        val repository = FirestoreRepository(firestore, auth)

        val checks = listOf(
            withTimeout(DEFAULT_TIMEOUT_MS) { repository.fetchReadingTestsResult() },
            withTimeout(DEFAULT_TIMEOUT_MS) { repository.fetchListeningTestsResult() },
            withTimeout(DEFAULT_TIMEOUT_MS) { repository.fetchWritingTasksResult() },
            withTimeout(DEFAULT_TIMEOUT_MS) { repository.fetchSpeakingTasksResult() },
            withTimeout(DEFAULT_TIMEOUT_MS) { repository.fetchVideoLessonsResult() },
            withTimeout(DEFAULT_TIMEOUT_MS) { repository.fetchMockExamsResult() },
            withTimeout(DEFAULT_TIMEOUT_MS) { repository.getPartnerCentersResult() },
            withTimeout(DEFAULT_TIMEOUT_MS) { repository.getUserCenterBookingsResult("any_uid") },
            withTimeout(DEFAULT_TIMEOUT_MS) { repository.fetchUserProfileResult("any_uid") }
        )

        checks.forEach { result ->
            assertTrue("Expected failure when unauthenticated", result.isFailure)
            assertEquals(
                FirebaseFirestoreException.Code.PERMISSION_DENIED,
                result.exceptionOrNull()?.unwrapFirestoreException()?.code
            )
        }
    }

    @Test
    fun guestMode_servesLocalCatalogsWithoutPermissionDenied() = runBlocking {
        auth.signOut()
        val guestRepo = FirestoreRepository(firestore, auth, isGuestMode = true)

        assertTrue(guestRepo.fetchReadingTestsResult().getOrThrow().isNotEmpty())
        assertTrue(guestRepo.fetchListeningTestsResult().getOrThrow().isNotEmpty())
        assertTrue(guestRepo.fetchWritingTasksResult().getOrThrow().isNotEmpty())
        assertTrue(guestRepo.fetchSpeakingTasksResult().getOrThrow().isNotEmpty())
        assertTrue(guestRepo.fetchVideoLessonsResult().getOrThrow().isNotEmpty())
        assertTrue(guestRepo.fetchMockExamsResult().getOrThrow().isNotEmpty())
        assertTrue(guestRepo.getPartnerCentersResult().getOrThrow().isNotEmpty())
        assertTrue(guestRepo.getUserCenterBookingsResult("guest_local").getOrThrow().isEmpty())
        assertTrue(guestRepo.saveUserProfile(UserProfile(targetBand = 7.5, isOnboardingCompleted = true)).isSuccess)

        val progress = LessonProgress(
            lessonId = "lesson_l1",
            lastPositionMs = 15000L,
            durationMs = 120000L,
            completed = false,
            lastUpdatedTimestamp = System.currentTimeMillis()
        )
        assertTrue(guestRepo.saveUserLessonProgress("guest_local", progress).isSuccess)
        assertEquals(15000L, guestRepo.fetchUserLessonProgressResult("guest_local").getOrThrow()["lesson_l1"]?.lastPositionMs)

        val bookingAttempt = guestRepo.bookCenterSlotAtomic(
            CenterBooking(
                bookingId = "guest_booking_1",
                userId = "guest_local",
                centerId = "center_dhanmondi_01",
                slotId = "slot_dhaka_01"
            )
        )
        assertTrue(bookingAttempt.isFailure)
        assertTrue(bookingAttempt.exceptionOrNull() is IllegalStateException)
    }

    private companion object {
        const val ALICE_EMAIL = "alice@test.com"
        const val BOB_EMAIL = "bob@test.com"
        const val DEFAULT_TIMEOUT_MS = 5000L
    }
}
