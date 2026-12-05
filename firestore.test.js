import { createRequire } from "node:module";
import { test, before, after, beforeEach } from "node:test";
import fs from "node:fs";

const require = createRequire(import.meta.url);
const rulesPkg = process.env.NODE_PATH
  ? `${process.env.NODE_PATH}/@firebase/rules-unit-testing`
  : "@firebase/rules-unit-testing";
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require(rulesPkg);

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_uid_123";
const BOB_UID = "bob_uid_456";

const [emulatorHost, emulatorPortStr] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085").split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

function pastDate() {
  return new Date(Date.now() - 5000);
}

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

test("Unauthenticated user: denied access to catalogs and user data", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauthDb.collection("readingTests").get());
  await assertFails(unauthDb.collection("listeningTests").get());
  await assertFails(unauthDb.collection("writingTasks").get());
  await assertFails(unauthDb.collection("speakingTasks").get());
  await assertFails(unauthDb.collection("videoLessons").get());
  await assertFails(unauthDb.collection("mockExams").get());
  await assertFails(unauthDb.collection("partnerCenters").get());
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).get());
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).collection("centerBookings").get());
});

test("Authenticated user: can read all catalog collections but cannot write catalogs", async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const adminDb = ctx.firestore();
    await adminDb.collection("readingTests").doc("reading_test_medium_01").set({ title: "Reading 1" });
    await adminDb.collection("partnerCenters").doc("center_dhanmondi_01").set({ name: "Center 1", slots: [] });
    await adminDb.collection("videoLessons").doc("lesson_l1").set({ title: "Lesson 1" });
  });

  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  await assertSucceeds(aliceDb.collection("readingTests").get());
  await assertSucceeds(aliceDb.collection("listeningTests").get());
  await assertSucceeds(aliceDb.collection("writingTasks").get());
  await assertSucceeds(aliceDb.collection("speakingTasks").get());
  await assertSucceeds(aliceDb.collection("videoLessons").get());
  await assertSucceeds(aliceDb.collection("mockExams").get());
  await assertSucceeds(aliceDb.collection("partnerCenters").get());

  await assertFails(aliceDb.collection("readingTests").doc("reading_test_new").set({ title: "Hack" }));
  await assertFails(aliceDb.collection("videoLessons").doc("lesson_new").set({ title: "Hack" }));
  await assertFails(aliceDb.collection("partnerCenters").doc("center_new").set({ name: "Hack" }));
});

test("User profile: owner create & update succeed; cross-user & ghost fields rejected", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();

  const validProfile = {
    userId: ALICE_UID,
    phone: "+8801712345678",
    targetBand: 7.5,
    testDate: "Aug 05, 2026",
    listeningBand: 6.5,
    readingBand: 6.5,
    writingBand: 6.0,
    speakingBand: 6.0,
    isOnboardingCompleted: true,
    updatedAt: pastDate(),
  };

  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).set(validProfile));
  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).get());

  // Cross-user read & write denied
  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());
  await assertFails(bobDb.collection("users").doc(ALICE_UID).set({ ...validProfile, userId: BOB_UID }));

  // Ghost field rejected
  await assertFails(aliceDb.collection("users").doc(ALICE_UID).set({ ...validProfile, isAdmin: true }));

  // Owner partial update succeeds
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).update({ targetBand: 8.0, updatedAt: pastDate() })
  );
});

test("User attempts & lesson progress: owner CRUD enforced and isolated from other users", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();

  const readingAttempt = {
    id: "att_read_01",
    testId: "reading_test_medium_01",
    testTitle: "Wind Energy",
    userId: ALICE_UID,
    userAnswers: { "1": "B" },
    score: 4,
    totalQuestions: 5,
    bandScore: 7.5,
    timeTakenSeconds: 420,
    timestamp: Date.now(),
    createdAt: pastDate(),
  };

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("readingAttempts").doc("att_read_01").set(readingAttempt)
  );
  // Append-only: update denied
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("readingAttempts").doc("att_read_01").update({ score: 5 })
  );
  // Cross-user denied
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("readingAttempts").get()
  );

  // Lesson progress create & update
  const progressRef = aliceDb.collection("users").doc(ALICE_UID).collection("lessonProgress").doc("lesson_l1");
  await assertSucceeds(progressRef.set({
    lessonId: "lesson_l1",
    lastPositionMs: 10000,
    durationMs: 60000,
    completed: false,
    lastUpdatedTimestamp: Date.now(),
    updatedAt: pastDate(),
  }));
  await assertSucceeds(progressRef.set({
    lessonId: "lesson_l1",
    lastPositionMs: 55000,
    durationMs: 60000,
    completed: true,
    lastUpdatedTimestamp: Date.now(),
    updatedAt: pastDate(),
  }));
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("lessonProgress").get()
  );
});

test("Mock exam attempts: terminal COMPLETED state lock and cross-user isolation", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();

  const ref = aliceDb.collection("users").doc(ALICE_UID).collection("mockExamAttempts").doc("mock_att_01");
  const baseAttempt = {
    attemptId: "mock_att_01",
    mockExamId: "mock_weekly_01",
    userId: ALICE_UID,
    examTitle: "Weekly Mock Exam #1",
    examType: "WEEKLY",
    startTimeMillis: Date.now(),
    endTimeMillis: 0,
    status: "IN_PROGRESS",
    currentSection: "LISTENING",
    listeningBand: 0.0,
    readingBand: 0.0,
    writingBand: 0.0,
    speakingBand: 0.0,
    overallBand: 0.0,
    listeningAnswersJson: "",
    readingAnswersJson: "",
    writingEssayText: "",
    speakingAudioUri: "",
    officialTimeUpTimeMillis: 0,
    actualSubmissionTimeMillis: 0,
    updatedAt: pastDate(),
  };

  await assertSucceeds(ref.set(baseAttempt));
  await assertSucceeds(ref.set({
    ...baseAttempt,
    status: "COMPLETED",
    currentSection: "COMPLETED",
    endTimeMillis: Date.now(),
    overallBand: 7.0,
    updatedAt: pastDate(),
  }));

  // Terminal lock: cannot mutate once COMPLETED
  await assertFails(ref.set({
    ...baseAttempt,
    overallBand: 9.0,
    status: "COMPLETED",
    updatedAt: pastDate(),
  }));

  await assertFails(bobDb.collection("users").doc(ALICE_UID).collection("mockExamAttempts").get());
});

test("Center bookings: owner can book slot and read own bookings; cross-user access denied", async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().collection("partnerCenters").doc("center_dhanmondi_01").set({
      name: "Dhanmondi Practice Academy",
      slots: [{ slotId: "slot_dhaka_01", seatsRemaining: 8 }],
    });
  });

  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();

  const booking = {
    bookingId: "BOOK_12345678",
    userId: ALICE_UID,
    userName: "Alice",
    userPhone: "+8801712345678",
    centerId: "center_dhanmondi_01",
    centerName: "Dhanmondi Practice Academy",
    centerAddress: "Road 5, Dhanmondi",
    slotId: "slot_dhaka_01",
    slotDate: "2026-08-05",
    slotTime: "10:00 AM - 01:00 PM",
    slotTitle: "Full Practice Mock Test",
    slotType: "PRACTICE_MOCK",
    priceBdt: 1500.0,
    paymentStatus: "SUCCESS",
    paymentTranId: "SSLC_TXN_123",
    bookingStatus: "CONFIRMED",
    createdAtMillis: Date.now(),
    createdAt: pastDate(),
  };

  // Can update partnerCenter slots only
  await assertSucceeds(
    aliceDb.collection("partnerCenters").doc("center_dhanmondi_01").update({
      slots: [{ slotId: "slot_dhaka_01", seatsRemaining: 7 }],
    })
  );
  // Cannot tamper with non-slots fields on partnerCenter
  await assertFails(
    aliceDb.collection("partnerCenters").doc("center_dhanmondi_01").update({
      name: "Tampered Name",
    })
  );

  // User booking & center booking mirror succeed for owner
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("centerBookings").doc("BOOK_12345678").set(booking)
  );
  await assertSucceeds(
    aliceDb.collection("partnerCenters").doc("center_dhanmondi_01").collection("bookings").doc("BOOK_12345678").set(booking)
  );

  // Cross-user booking read denied
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("centerBookings").get()
  );
  await assertFails(
    bobDb.collection("partnerCenters").doc("center_dhanmondi_01").collection("bookings").doc("BOOK_12345678").get()
  );
});

test("Unique usernames: atomic claim succeeds for valid handle and blocks hijack by other user", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();

  await assertSucceeds(
    aliceDb.collection("usernames").doc("dhaka_scholar").set({
      username: "dhaka_scholar",
      userId: ALICE_UID,
      claimedAt: pastDate(),
    })
  );
  await assertSucceeds(aliceDb.collection("usernames").doc("dhaka_scholar").get());

  // Enumeration list denied
  await assertFails(aliceDb.collection("usernames").get());
  // Bob cannot overwrite or delete Alice's handle
  await assertFails(
    bobDb.collection("usernames").doc("dhaka_scholar").set({
      username: "dhaka_scholar",
      userId: BOB_UID,
      claimedAt: pastDate(),
    })
  );
  await assertFails(bobDb.collection("usernames").doc("dhaka_scholar").delete());
  // Invalid format rejected
  await assertFails(
    aliceDb.collection("usernames").doc("AB").set({
      username: "AB",
      userId: ALICE_UID,
      claimedAt: pastDate(),
    })
  );
  // Owner can release own handle
  await assertSucceeds(aliceDb.collection("usernames").doc("dhaka_scholar").delete());
});

test("Cloud Storage uploads metadata: owner CRUD enforced and isolated from other users", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();

  const uploadDoc = {
    id: "UP_ABC123",
    userId: ALICE_UID,
    fileName: "task2_essay_scan.jpg",
    mimeType: "image/jpeg",
    sizeBytes: 245760,
    category: "ESSAY_SCAN",
    downloadUrl: "https://firebasestorage.googleapis.com/v0/b/demo/o/test.jpg",
    storagePath: `uploads/${ALICE_UID}/UP_ABC123_task2_essay_scan.jpg`,
    createdAtMillis: Date.now(),
    createdAt: pastDate(),
  };

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("uploads").doc("UP_ABC123").set(uploadDoc)
  );
  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).collection("uploads").get());
  await assertFails(bobDb.collection("users").doc(ALICE_UID).collection("uploads").get());
  await assertFails(bobDb.collection("users").doc(ALICE_UID).collection("uploads").doc("UP_ABC123").delete());
  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).collection("uploads").doc("UP_ABC123").delete());
});

test("Real-time comments, reactions, and 1-5 star center ratings: enforce author ownership and schema bounds", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const unauthDb = testEnv.unauthenticatedContext().firestore();

  // Comments
  const comment = {
    id: "CMT_001",
    targetId: "yt_abc123",
    targetType: "LESSON",
    authorId: ALICE_UID,
    authorName: "Alice",
    authorUsername: "alice_bd",
    text: "Great listening distraction tip at 04:20!",
    createdAtMillis: Date.now(),
    createdAt: pastDate(),
  };
  await assertFails(unauthDb.collection("comments").get());
  await assertSucceeds(aliceDb.collection("comments").doc("CMT_001").set(comment));
  await assertSucceeds(bobDb.collection("comments").where("targetId", "==", "yt_abc123").get());
  await assertFails(bobDb.collection("comments").doc("CMT_001").delete());
  await assertSucceeds(aliceDb.collection("comments").doc("CMT_001").delete());

  // Reactions (Like / Dislike)
  const reactionId = `yt_abc123_${ALICE_UID}`;
  await assertSucceeds(
    aliceDb.collection("reactions").doc(reactionId).set({
      id: reactionId,
      targetId: "yt_abc123",
      targetType: "LESSON",
      userId: ALICE_UID,
      type: "LIKE",
      updatedAtMillis: Date.now(),
    })
  );
  await assertFails(
    bobDb.collection("reactions").doc(reactionId).set({
      id: reactionId,
      targetId: "yt_abc123",
      targetType: "LESSON",
      userId: BOB_UID,
      type: "DISLIKE",
      updatedAtMillis: Date.now(),
    })
  );
  await assertFails(
    aliceDb.collection("reactions").doc(reactionId).update({
      type: "LOVE",
    })
  );

  // Center Ratings (1-5 Stars)
  const ratingId = `center_dhanmondi_01_${ALICE_UID}`;
  await assertSucceeds(
    aliceDb.collection("centerRatings").doc(ratingId).set({
      id: ratingId,
      centerId: "center_dhanmondi_01",
      userId: ALICE_UID,
      authorName: "@alice_bd",
      stars: 5,
      reviewText: "Very quiet room and clear audio equipment.",
      createdAtMillis: Date.now(),
      updatedAt: pastDate(),
    })
  );
  // Invalid star score (> 5) denied
  await assertFails(
    bobDb.collection("centerRatings").doc(`center_dhanmondi_01_${BOB_UID}`).set({
      id: `center_dhanmondi_01_${BOB_UID}`,
      centerId: "center_dhanmondi_01",
      userId: BOB_UID,
      authorName: "Bob",
      stars: 6,
      reviewText: "Invalid rating",
      createdAtMillis: Date.now(),
      updatedAt: pastDate(),
    })
  );
});
