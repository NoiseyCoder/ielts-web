# Entity Relationship Diagram (ERD) & Data Model Specification

## 1. Visual Entity Relationship Diagram (Mermaid)

```mermaid
erDiagram
    USER_PROFILE ||--o{ READING_ATTEMPT : "records"
    USER_PROFILE ||--o{ LISTENING_ATTEMPT : "records"
    USER_PROFILE ||--o{ WRITING_ATTEMPT : "submits"
    USER_PROFILE ||--o{ SPEAKING_ATTEMPT : "records"
    USER_PROFILE ||--o{ MOCK_EXAM_ATTEMPT : "sits"
    USER_PROFILE ||--o{ CENTER_BOOKING : "books"
    USER_PROFILE ||--o{ LESSON_PROGRESS : "tracks"

    READING_TEST ||--|{ READING_QUESTION : "contains"
    READING_TEST ||--o{ READING_ATTEMPT : "evaluated_against"

    LISTENING_TEST ||--|{ LISTENING_QUESTION : "contains"
    LISTENING_TEST ||--o{ LISTENING_ATTEMPT : "evaluated_against"

    WRITING_TASK ||--o{ WRITING_ATTEMPT : "prompts"
    WRITING_ATTEMPT ||--|{ WRITING_CRITERION_SCORE : "scored_by"

    SPEAKING_TASK ||--o{ SPEAKING_ATTEMPT : "prompts"
    SPEAKING_ATTEMPT ||--|{ SPEAKING_CRITERION_SCORE : "scored_by"

    MOCK_EXAM ||--o{ MOCK_EXAM_ATTEMPT : "instance_of"

    PARTNER_CENTER ||--|{ PARTNER_SLOT : "offers"
    PARTNER_SLOT ||--o{ CENTER_BOOKING : "reserved_by"

    VIDEO_LESSON ||--o{ LESSON_PROGRESS : "has_progress"

    IELTS_RESOURCE ||--o{ USER_SAVED_RESOURCE : "favorited_as"

    USER_PROFILE ||--o| USERNAME_CLAIM : "reserves"
    USER_PROFILE ||--o{ CLOUD_UPLOAD : "uploads"
    USER_PROFILE ||--o{ DISCUSSION_COMMENT : "authors"
    USER_PROFILE ||--o{ REACTION_VOTE : "casts"
    USER_PROFILE ||--o{ CENTER_RATING : "submits"
    PARTNER_CENTER ||--o{ CENTER_RATING : "rated_by"
    VIDEO_LESSON ||--o{ DISCUSSION_COMMENT : "discussed_in"
    VIDEO_LESSON ||--o{ REACTION_VOTE : "receives"

    USER_PROFILE {
        string uid PK "Firebase Auth UID"
        string phone "Linked mobile number"
        string username "Unique handle (@username)"
        string displayName "Student full display name"
        string email "Linked email address"
        boolean emailVerified "Email verification flag"
        double targetBand "Target IELTS band score (e.g. 7.5)"
        string testDate "Target exam date"
        double listeningBand "Initial baseline listening band"
        double readingBand "Initial baseline reading band"
        double writingBand "Initial baseline writing band"
        double speakingBand "Initial baseline speaking band"
        boolean isOnboardingCompleted "Onboarding lifecycle state"
    }

    USERNAME_CLAIM {
        string username PK "Normalized lowercase handle (3-24 chars)"
        string userId FK "Owner Firebase Auth UID"
        long claimedAtMillis "Atomic claim timestamp"
    }

    CLOUD_UPLOAD {
        string id PK "Upload document ID"
        string userId FK "Owner Firebase Auth UID"
        string fileName "Original file name"
        string mimeType "MIME content type"
        long sizeBytes "File size in bytes"
        string category "STUDY_NOTES | ESSAY_SCAN | SPEAKING_AUDIO | PROFILE_DOC"
        string downloadUrl "Firebase Storage download URL"
        string storagePath "Firebase Storage bucket path"
        long createdAtMillis "Upload timestamp"
    }

    DISCUSSION_COMMENT {
        string id PK "Comment document ID"
        string targetId FK "Target lesson or center ID"
        string targetType "LESSON | CENTER | RESOURCE"
        string authorId FK "Author Firebase Auth UID"
        string authorName "Display name"
        string authorUsername "Verified handle"
        string text "Comment body (1-500 chars)"
        long createdAtMillis "Creation timestamp"
    }

    REACTION_VOTE {
        string id PK "Composite key targetId_uid"
        string targetId FK "Target lesson ID"
        string targetType "LESSON | CENTER | RESOURCE"
        string userId FK "Voter Firebase Auth UID"
        string type "LIKE | DISLIKE"
        long updatedAtMillis "Vote update timestamp"
    }

    CENTER_RATING {
        string id PK "Composite key centerId_uid"
        string centerId FK "PartnerCenter ID"
        string userId FK "Reviewer Firebase Auth UID"
        string authorName "Reviewer label"
        int stars "Star rating (1-5)"
        string reviewText "Optional review comment"
        long createdAtMillis "Rating timestamp"
    }

    READING_TEST {
        string id PK "Unique test identifier"
        string title "Passage title (e.g. Climate Adaptation)"
        string difficultyLevel "Easy | Medium | Hard"
        double targetBand "Benchmark band level"
        int timeLimitMinutes "Standard test duration (60m)"
        string passageText "Full academic reading text"
    }

    READING_QUESTION {
        int id PK "Sequential question number (1-40)"
        string testId FK "Associated reading test"
        string type "MULTIPLE_CHOICE | TRUE_FALSE_NOT_GIVEN | FILL_IN_BLANK"
        string questionText "Question stem prompt"
        string correctAnswer "Answer key string"
        string explanation "Detailed answer rationale"
    }

    READING_ATTEMPT {
        string id PK "Unique attempt document ID"
        string testId FK "Reference to ReadingTest"
        string userId FK "Reference to UserProfile"
        int score "Raw correct count (out of 40)"
        int totalQuestions "Total questions in test"
        double bandScore "Calculated IELTS band (0.0 - 9.0)"
        long timeTakenSeconds "Elapsed time"
        long timestamp "Submission Unix epoch millis"
    }

    LISTENING_TEST {
        string id PK "Unique test identifier"
        string title "Listening module title"
        string audioUrl "Media3 audio stream endpoint"
        int totalAudioSeconds "Audio playback length"
        int transferTimeMinutes "Standard 10-minute transfer phase"
    }

    LISTENING_QUESTION {
        int id PK "Question number (1-40)"
        string testId FK "Associated listening test"
        int section "Section 1, 2, 3, or 4"
        string questionText "Prompt displayed during audio"
        string correctAnswer "Answer key string"
    }

    LISTENING_ATTEMPT {
        string id PK "Unique attempt document ID"
        string testId FK "Reference to ListeningTest"
        string userId FK "Reference to UserProfile"
        int score "Raw correct count"
        double bandScore "Official converted band score"
        long timestamp "Submission timestamp"
    }

    WRITING_TASK {
        string id PK "Unique task identifier"
        string taskType "TASK_1 (150 words) | TASK_2 (250 words)"
        string title "Task prompt title"
        string prompt "Full rubric and instructions"
        string imageUrl "Visual chart or diagram URL"
        int targetWordCount "150 or 250 words"
        int recommendedTimeMinutes "20m or 40m"
    }

    WRITING_ATTEMPT {
        string id PK "Unique submission ID"
        string taskId FK "Reference to WritingTask"
        string userId FK "Reference to UserProfile"
        string inputMethod "TEXT | PHOTO_SCAN"
        string answerText "Candidate response text"
        double overallBand "AI Examiner overall band"
        int wordCount "Calculated token/word count"
        string generalFeedback "Qualitative examiner feedback"
        long timestamp "Submission timestamp"
    }

    WRITING_CRITERION_SCORE {
        string criterionName PK "TA_TR | CC | LR | GRA"
        string attemptId FK "Reference to WritingAttempt"
        double score "Criterion band (0.0 - 9.0)"
        string feedbackNote "Diagnostic examiner explanation"
    }

    SPEAKING_TASK {
        string id PK "Unique speaking task ID"
        int partNumber "1: Interview | 2: Cue Card | 3: Discussion"
        string title "Prompt topic"
        string part2CueCard "1-minute preparation prompt"
        string difficultyLevel "Easy | Medium | Hard"
    }

    SPEAKING_ATTEMPT {
        string id PK "Unique speaking attempt ID"
        string taskId FK "Reference to SpeakingTask"
        string userId FK "Reference to UserProfile"
        string audioFilePath "Local recorded WAV/AAC file"
        string transcription "Gemini AI speech-to-text transcript"
        double overallBand "Calculated speaking band"
        string pronunciationAssessmentNote "Methodology note"
        long timestamp "Submission timestamp"
    }

    SPEAKING_CRITERION_SCORE {
        string criterionName PK "FC | LR | GRA | PRONUNCIATION"
        string attemptId FK "Reference to SpeakingAttempt"
        double score "Criterion band (0.0 - 9.0)"
        string feedbackNote "Examiner observations"
    }

    MOCK_EXAM {
        string id PK "Exam identifier"
        string title "Official full mock sitting title"
        string examType "WEEKLY | MONTHLY"
        string readingTestId FK "Reference to ReadingTest"
        string listeningTestId FK "Reference to ListeningTest"
        string writingTaskId FK "Reference to WritingTask"
        string speakingTaskId FK "Reference to SpeakingTask"
        int totalDurationMinutes "Total timed duration (160m)"
    }

    MOCK_EXAM_ATTEMPT {
        string attemptId PK "Unique attempt session ID"
        string mockExamId FK "Reference to MockExam"
        string userId FK "Reference to UserProfile"
        string status "IN_PROGRESS | COMPLETED"
        double listeningBand "Listening band"
        double readingBand "Reading band"
        double writingBand "Writing band"
        double speakingBand "Speaking band"
        double overallBand "Official rounded aggregate band"
        long startTimeMillis "Sitting start timestamp"
        long endTimeMillis "Sitting completion timestamp"
    }

    PARTNER_CENTER {
        string id PK "Unique center ID"
        string name "Center / Academy name"
        string address "Physical street address"
        string city "Dhaka | Chattogram | Sylhet | etc."
        double latitude "GPS coordinate latitude"
        double longitude "GPS coordinate longitude"
        string contactPhone "Helpdesk telephone"
        double rating "Average student rating (1.0 - 5.0)"
    }

    PARTNER_SLOT {
        string slotId PK "Unique slot ID"
        string centerId FK "Reference to PartnerCenter"
        string date "Date string (YYYY-MM-DD)"
        string time "Time slot (e.g. 10:00 AM - 01:00 PM)"
        string slotType "PRACTICE_MOCK | COACHING_SESSION"
        double priceBdt "Booking fee in Bangladeshi Taka"
        int capacity "Total capacity"
        int seatsRemaining "Remaining unbooked seats"
    }

    CENTER_BOOKING {
        string bookingId PK "Unique booking reference"
        string userId FK "Reference to UserProfile"
        string centerId FK "Reference to PartnerCenter"
        string slotId FK "Reference to PartnerSlot"
        double priceBdt "Amount paid in BDT"
        string paymentStatus "SUCCESS | FAILED | PENDING"
        string paymentTranId "SSLCommerz / MFS transaction ID"
        string bookingStatus "CONFIRMED | COMPLETED | CANCELLED"
        long createdAtMillis "Booking creation timestamp"
    }

    VIDEO_LESSON {
        string id PK "Lesson identifier"
        string title "Lesson title"
        string skillCategory "Listening | Reading | Writing | Speaking"
        string topic "Strategy & tips focus"
        string duration "Playback runtime (e.g. 12:45)"
        string videoUrl "Video streaming URL"
    }

    LESSON_PROGRESS {
        string lessonId PK, FK "Reference to VideoLesson"
        string userId FK "Reference to UserProfile"
        long lastPositionMs "Last playback timestamp"
        boolean completed "Completion status flag"
        long lastUpdatedTimestamp "Progress update time"
    }

    IELTS_RESOURCE {
        string key PK "Open Library identifier or Work ID"
        string title "Book or study resource title"
        string authorNames "Authors / Editorial team"
        int firstPublishYear "Initial publication year"
        int editionCount "Number of global editions"
        int coverId "Open Library cover artwork ID"
        string category "Reading | Writing | Listening | Speaking | Comprehensive"
    }
```

---

## 2. Entity Dictionary & Schemas

### 2.1 Core User & Preferences
- **`UserProfile`**: Represents the learner's identity, target band goal, exam timeline, and baseline diagnostic scores across the four IELTS skills. Stored client-side via Jetpack DataStore and synchronized to Firestore `/users/{userId}`.

### 2.2 Skill Practice Modules
- **`ReadingTest` & `ReadingQuestion`**: Structured 3-passage academic tests with question types (`MULTIPLE_CHOICE`, `TRUE_FALSE_NOT_GIVEN`, `FILL_IN_BLANK`).
- **`ListeningTest` & `ListeningQuestion`**: Audio-stream tests with single-play constraint, section grouping (1-4), and transfer time buffer.
- **`WritingTask` & `WritingAttempt`**: Academic Task 1 (visual diagrams) and Task 2 (discursive essay) with rubric scoring across 4 official criteria.
- **`SpeakingTask` & `SpeakingAttempt`**: Interactive 3-part oral interview with audio recording and multimodal evaluation.

### 2.3 Comprehensive Testing & Centers
- **`MockExam` & `MockExamAttempt`**: Full 160-minute test simulation binding all 4 skills into an integrated sitting with official band score rounding.
- **`PartnerCenter`, `PartnerSlot` & `CenterBooking`**: In-person verified test preparation centers across Bangladesh (Dhaka, Chattogram, Sylhet, Rajshahi), complete with booking and SSLCommerz payment tracking.

### 2.4 External RESTful, Media & Map Integrations
- **`IELTS_RESOURCE`**: Live study materials and official Cambridge/British Council preparation books fetched on-demand from the Open Library REST API.
- **Mapbox Vector Maps & Geocoding v6**: Interactive Bangladesh partner center locator powered by Mapbox GL JS v3 and Mapbox Forward Geocoding v6 (with OpenStreetMap fallback).
- **Key-Free YouTube Courses & Playlists**: Curated IELTS preparation courses and live key-free Piped / YouTube RSS playlist playback with IFrame Player integration.

### 2.5 Identity, Cloud Storage & Real-Time Community
- **`UsernameClaim` (`/usernames/{username}`)**: Atomic Firestore uniqueness directory enforcing globally unique `@username` handles.
- **`CloudUpload` (`/users/{uid}/uploads/{id}`)**: Firebase Cloud Storage study vault metadata for images, PDFs, and audio files.
- **`DiscussionComment`, `ReactionVote` & `CenterRating`**: Real-time snapshot-synced lesson Q&A comments, live Like/Dislike counts, and 1–5 star Partner Center reviews.

