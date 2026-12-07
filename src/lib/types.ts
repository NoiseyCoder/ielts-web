export interface User {
  id: string;
  username: string;
  displayName: string;
  email?: string;
  phone?: string;
  avatarUrl: string | null;
  targetBand: number;
  examDate: string | null;
  city: string;
  bio: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  createdAt: string;
}

export interface Author {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface Post {
  id: string;
  title: string;
  body: string;
  category: string;
  skill: string;
  visibility: string;
  coverUrl: string | null;
  createdAt: string;
  updatedAt: string;
  author: Author;
  likeCount: number;
  dislikeCount: number;
  commentCount: number;
  ratingAverage: number | null;
  ratingCount: number;
  myReaction: 'LIKE' | 'DISLIKE' | null;
  myRating: number | null;
}

export interface Comment {
  id: string;
  postId: string;
  parentId: string | null;
  body: string;
  createdAt: string;
  author: Author;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Lesson {
  id: string;
  title: string;
  skill: string;
  topic: string;
  description: string;
  youtubeId: string;
  durationSeconds: number;
  thumbnailUrl: string | null;
  createdAt: string;
  progress: { positionSeconds: number; completed: boolean };
  likeCount: number;
  dislikeCount: number;
}

export interface PracticeSummary {
  id: string;
  kind: 'READING' | 'LISTENING' | 'WRITING' | 'SPEAKING';
  title: string;
  subtitle: string;
  difficulty: string;
  timeLimitMinutes: number;
  audioUrl: string | null;
  youtubeId: string | null;
  createdAt: string;
}

export interface PracticeTest extends PracticeSummary {
  payload: Record<string, any>;
}

export interface Attempt {
  id: string;
  testId: string;
  testTitle: string;
  kind: string;
  score: number;
  band: number;
  timeTakenSeconds: number;
  createdAt: string;
}

export interface Center {
  id: string;
  name: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  description: string;
  priceBdt: number;
  seats: number;
  imageUrl: string | null;
  ratingAverage: number;
  ratingCount: number;
  bookingCount: number;
  distanceKm: number | null;
}

export interface Booking {
  id: string;
  centerId: string;
  centerName: string;
  centerAddress: string;
  date: string;
  timeSlot: string;
  testType: string;
  notes: string;
  status: string;
  createdAt: string;
}

export interface UploadItem {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  provider: string;
  createdAt: string;
}

export interface Stats {
  users: number;
  posts: number;
  comments: number;
  lessons: number;
  centers: number;
  attempts: number;
  appRating: { average: number; count: number };
}

export interface RatingReview {
  stars: number;
  review: string;
  createdAt: string;
  author: { username: string; displayName: string; avatarUrl: string | null };
}

export interface RatingSummary {
  average: number;
  count: number;
  mine?: { stars: number; review: string } | null;
  reviews?: RatingReview[];
}

export interface SessionInfo {
  user: User;
  exp: number;
  jti: string;
}

export interface MeCounts {
  posts: number;
  comments: number;
  uploads: number;
  attempts: number;
  bookings: number;
}
