import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { hashPassword } from './auth';
import { get, run, UPLOAD_DIR, uuid } from './db';

function daysAgo(days: number, hour = 9) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

function futureDate(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export const listeningPayload = {
  transcript:
    'Good morning. The campus housing office is now open in the Student Services building. Applications for the autumn term close on the fifteenth of August. Rooms are available in three residences: Riverside, Hilltop and Central. Riverside is the quietest, Hilltop has the largest kitchens, and Central is closest to the library. The deposit is two hundred pounds and is refundable. If you need an accessible room, please speak to the housing adviser before you apply.',
  questions: [
    { id: 'q1', type: 'fill', prompt: 'Applications close on the ______ of August.', answer: 'fifteenth' },
    { id: 'q2', type: 'mcq', prompt: 'Which residence is closest to the library?', options: ['Riverside', 'Hilltop', 'Central', 'None of them'], answer: 'C' },
    { id: 'q3', type: 'fill', prompt: 'The deposit is ______ pounds.', answer: 'two hundred' },
    { id: 'q4', type: 'tfng', prompt: 'The deposit is non-refundable.', answer: 'FALSE' },
  ],
};

export const museumPayload = {
  transcript:
    'Welcome to the Riverside Museum, and thank you for joining this afternoon\'s guided tour. Before we set off, a few practical points. The tour lasts about fifty minutes and finishes in the sculpture hall, where tea and coffee will be served. Photography is allowed everywhere except the temporary exhibition on the first floor, where flash can damage the textiles. If you need to leave early, please use the side door beside the gift shop rather than the main entrance. We will begin in the east gallery with our oldest collection of maps, then move upstairs to the ceramics. I should mention that the lift is out of service today, so the stairs are the only route to the upper floor. Finally, please keep your ticket visible, as staff may ask to see it. Right, let\'s start.',
  questions: [
    { id: 'q1', type: 'fill', prompt: 'The guided tour lasts about ______ minutes.', answer: 'fifty' },
    { id: 'q2', type: 'mcq', prompt: 'Where does the tour finish?', options: ['In the east gallery', 'In the sculpture hall', 'In the gift shop', 'On the first floor'], answer: 'B' },
    { id: 'q3', type: 'tfng', prompt: 'Visitors may use flash photography in the temporary exhibition.', answer: 'FALSE' },
    { id: 'q4', type: 'fill', prompt: 'The lift is out of service, so the only route upstairs is the ______.', answer: 'stairs' },
  ],
};

export const writingEnergyPayload = {
  taskType: 'Task 1',
  prompt: 'The chart shows average household energy use in Bangladesh by category in 2015 and 2025. Summarise the information and make comparisons where relevant.',
  minWords: 150,
  chart: 'bar',
  chartData: {
    title: 'Average household energy use (kWh per household)',
    caption: 'Average household energy use in Bangladesh by category, 2015 and 2025',
    unit: 'kWh',
    categories: ['Electricity', 'Cooking gas', 'Transport', 'Other'],
    series: [
      { label: '2015', values: [420, 180, 260, 120] },
      { label: '2025', values: [640, 240, 190, 150] },
    ],
  },
};

const YOU_TUBE_IDS = ['H14bBuluwB8', '8KkKuTCFvzI', 'iCvmsMzlF7o', 'RcGyVTAoXEU', 'Ks-_Mh1QhMc', '5MgBikgcWnY'];

export function seed(force = false) {
  const existing = Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM users')?.c || 0);
  if (existing > 0 && !force) return;
  if (force) {
    for (const table of [
      'bookings', 'attempts', 'lesson_progress', 'uploads', 'ratings', 'reactions', 'comments',
      'posts', 'practice_tests', 'lessons', 'centers', 'sessions', 'verification_codes', 'users',
    ]) {
      run(`DELETE FROM ${table}`);
    }
  }

  const demoId = uuid();
  const nadiaId = uuid();
  run(
    `INSERT INTO users (id, username, email, phone, password_hash, display_name, target_band, exam_date, city, bio, email_verified, phone_verified, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`,
    demoId, 'demo', 'demo@ielts.bd', '+8801700000001', hashPassword('demo1234'),
    'Arif Hossain', 7.0, futureDate(68), 'Dhaka',
    'Targeting band 7.0 for a UK master’s application. Reading is the focus this month.', daysAgo(30, 8),
  );
  run(
    `INSERT INTO users (id, username, email, phone, password_hash, display_name, target_band, exam_date, city, bio, email_verified, phone_verified, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`,
    nadiaId, 'nadia', 'nadia@ielts.bd', '+8801700000002', hashPassword('nadia1234'),
    'Nadia Rahman', 7.5, futureDate(47), 'Chattogram',
    'Medical graduate preparing for PLAB. Speaking partner and writing feedback welcome.', daysAgo(24, 11),
  );

  const lessons = [
    ['H14bBuluwB8', 'Grit and the long preparation', 'Speaking', 'Fluency', 'Why sustained practice beats last-minute cramming, and how to speak about it in Part 3.', 3723],
    ['8KkKuTCFvzI', 'Planning Task 2 before you write', 'Writing', 'Task 2', 'A four-minute planning habit that keeps your position clear and your paragraphs balanced.', 3434],
    ['iCvmsMzlF7o', 'Structure a Part 3 answer', 'Speaking', 'Part 3', 'A three-step frame for abstract questions: claim, reason, example.', 3878],
    ['RcGyVTAoXEU', 'Listening for signposts', 'Listening', 'Section 3', 'How speakers signal a change of mind, and why the first number you hear is often wrong.', 4441],
    ['Ks-_Mh1QhMc', 'Delivery under pressure', 'Speaking', 'Delivery', 'Posture, pacing and pauses when the examiner asks a question you did not prepare for.', 4439],
    ['5MgBikgcWnY', 'Skimming without losing the argument', 'Reading', 'Skimming', 'A 20-hour practice frame applied to timed reading passages.', 3540],
  ] as const;
  const lessonIds: string[] = [];
  lessons.forEach(([youtubeId, title, skill, topic, description, duration], index) => {
    const id = uuid();
    lessonIds.push(id);
    run(
      `INSERT INTO lessons (id, title, skill, topic, description, youtube_id, duration_seconds, thumbnail_url, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, title, skill, topic, description, youtubeId, duration,
      `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`, daysAgo(20 - index, 10),
    );
  });

  const readingPayload = {
    passage:
      'Urban green spaces were once treated as decoration. Today, city planners describe them as infrastructure. A park absorbs storm water, lowers street temperature and gives children a place to play within walking distance. The evidence is strongest for small, frequent spaces rather than a single large park on the edge of a city. Residents use a pocket park more often when it sits on the route they already walk. The design matters too: shade, seating and a clear entrance matter more than a dramatic lawn. Cities that measure use, not just acreage, tend to spend their budgets better.',
    questions: [
      { id: 'q1', type: 'mcq', prompt: 'What is the main claim of the passage?', options: ['Large parks are always better.', 'Small, well-placed green spaces are valuable infrastructure.', 'Cities should stop building parks.', 'Lawns are the best use of public space.'], answer: 'B' },
      { id: 'q2', type: 'tfng', prompt: 'Residents are more likely to use a park on a route they already walk.', answer: 'TRUE' },
      { id: 'q3', type: 'tfng', prompt: 'The passage says dramatic lawns are the most important design feature.', answer: 'FALSE' },
      { id: 'q4', type: 'fill', prompt: 'Cities that measure use rather than ______ tend to spend better.', answer: 'acreage' },
    ],
  };
  const tests = [
    ['READING', 'Urban Green Spaces', 'Academic Reading · Passage 1', 'Medium', 20, readingPayload, null, null],
    ['READING', 'The Paper Trail', 'Academic Reading · Passage 2', 'Hard', 20, { ...readingPayload, passage: readingPayload.passage.replace('Urban green spaces', 'Paper records') }, null, null],
    ['LISTENING', 'Campus Housing', 'Listening · Section 1', 'Easy', 10, listeningPayload, '/audio/campus-housing.mp3', null],
    ['LISTENING', 'Museum Tour', 'Listening · Section 2', 'Medium', 10, museumPayload, '/audio/museum-tour.mp3', null],
    ['WRITING', 'Household Energy Use', 'Writing · Task 1', 'Medium', 20, writingEnergyPayload, null, null],
    ['WRITING', 'Remote Work and Cities', 'Writing · Task 2', 'Hard', 40, { taskType: 'Task 2', prompt: 'Some people believe remote work will make city centres less important. To what extent do you agree or disagree?', minWords: 250 }, null, null],
    ['SPEAKING', 'A skill you learned recently', 'Speaking · Part 2', 'Medium', 4, { part: 2, cueCard: 'Describe a skill you learned recently.', bullets: ['what the skill is', 'how you learned it', 'why it mattered'], prepSeconds: 60, speakSeconds: 120 }, null, null],
    ['SPEAKING', 'Technology and learning', 'Speaking · Part 3', 'Hard', 6, { part: 3, prompts: ['How has technology changed the way people learn?', 'Should schools teach students how to use AI tools?', 'What skills will matter most in ten years?'], prepSeconds: 15, speakSeconds: 180 }, null, null],
  ] as const;
  const testIds: string[] = [];
  tests.forEach(([kind, title, subtitle, difficulty, minutes, payload, audio, youtube], index) => {
    const id = uuid();
    testIds.push(id);
    run(
      `INSERT INTO practice_tests (id, kind, title, subtitle, difficulty, time_limit_minutes, payload, audio_url, youtube_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, kind, title, subtitle, difficulty, minutes, JSON.stringify(payload), audio, youtube, daysAgo(14 - index, 9),
    );
  });

  const centers = [
    ['Dhanmondi Practice Studio', 'House 42, Road 12, Dhanmondi, Dhaka', 'Dhaka', 23.7465, 90.3760, 'Quiet rooms, full mock sitting and a writing clinic on Saturdays.', 1200, 12],
    ['Uttara North Coaching Lab', 'Sector 7, Uttara, Dhaka', 'Dhaka', 23.8759, 90.3795, 'Close to the airport. Speaking sessions with recorded feedback.', 1000, 8],
    ['Agrabad IELTS Point', 'Agrabad Commercial Area, Chattogram', 'Chattogram', 22.3270, 91.8123, 'Weekend mock tests and a dedicated listening lab.', 1100, 10],
    ['Zindabazar Study Room', 'Zindabazar, Sylhet', 'Sylhet', 24.8949, 91.8687, 'Small-group speaking practice and one-to-one feedback.', 900, 6],
  ] as const;
  const centerIds: string[] = [];
  centers.forEach(([name, address, city, lat, lng, description, price, seats], index) => {
    const id = uuid();
    centerIds.push(id);
    run(
      `INSERT INTO centers (id, name, address, city, lat, lng, description, price_bdt, seats, image_url, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
      id, name, address, city, lat, lng, description, price, seats, daysAgo(28 - index, 12),
    );
  });

  const posts = [
    ['How I moved Reading from 5.5 to 7.0 in six weeks', 'The change was not more vocabulary. It was stopping myself from reading the passage first. I read the questions, underlined the keywords, then scanned. I also kept an error log for every True/False/Not Given mistake. Six weeks later my timed score was 32/40. The biggest surprise: reviewing wrong answers taught me more than doing new tests.', 'reading', 'reading'],
    ['Task 2 structure that finally worked for me', 'Position in the introduction, two body paragraphs, one idea each. I stopped trying to include three examples per paragraph. Four minutes of planning, thirty-two minutes writing, four minutes checking articles and plurals. My coherence score moved from 6.0 to 7.0 without a single rare word.', 'writing', 'writing'],
    ['Listening: the 10-minute transfer trap', 'I used to lose marks because I copied answers too early. Now I wait for the transfer time, then move every answer at once. I also write the first number I hear in the margin, not on the answer line, because speakers often correct themselves. Small habit, two extra marks.', 'listening', 'listening'],
    ['Part 2 cue card: a place I go to recharge', 'My frame is simple: what the place is, why I go there, and how it changes my week. I record once for two minutes, then re-record only the weakest thirty seconds. If you freeze, describe the light or the sound. Fluency is a habit, not a talent.', 'speaking', 'speaking'],
    ['Dhanmondi mock test — seats open this Friday', 'The Dhanmondi studio has four seats left for Friday at 9:00. Full listening and reading sitting, results by the evening. Bring a pencil and an ID. If you are coming from Uttara, the 7:30 bus is usually on time.', 'general', 'general'],
    ['Free note-taking template for Section 3', 'I made a two-column template: speaker, claim, and whether they agree or disagree. It keeps me from writing full sentences while the audio is playing. Attached a photo of the page I use. Copy it, do not admire it.', 'resources', 'listening'],
    ['Speaking partner wanted, Uttara', 'Looking for one person to practise Part 2 and 3 twice a week, in person or on a call. I am targeting 7.5 and can give honest feedback on fluency. Evenings after 8 work best. Please reply with your current band and target.', 'speaking', 'speaking'],
    ['What changed when I stopped translating', 'I used to build every sentence in Bangla and then translate. It made me slow and formal. Now I keep three ready-made frames and let the middle be simple. My examiner feedback said the ideas were clearer, even though the vocabulary was less ambitious.', 'general', 'speaking'],
  ] as const;
  const postIds: string[] = [];
  posts.forEach(([title, body, category, skill], index) => {
    const id = uuid();
    postIds.push(id);
    const author = index % 3 === 0 ? nadiaId : demoId;
    run(
      `INSERT INTO posts (id, user_id, title, body, category, skill, visibility, cover_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'public', NULL, ?, ?)`,
      id, author, title, body, category, skill, daysAgo(9 - index, 18 - index), daysAgo(9 - index, 18 - index),
    );
  });

  const comments = [
    [postIds[0], demoId, null, 'This is exactly where I am stuck. Did you review with a timer or without?'],
    [postIds[0], nadiaId, null, 'The error log is the part people skip. I keep mine in a spreadsheet with a column for why the distractor looked right.'],
    [postIds[0], demoId, null, 'Without a timer first, then one timed attempt the next day. The review takes longer than the test.'],
    [postIds[1], nadiaId, null, 'Four minutes of planning feels long until you try writing without it.'],
    [postIds[1], demoId, null, 'Do you write the position in one sentence or two?'],
    [postIds[1], nadiaId, null, 'One sentence. Two sentences turns into a summary of both sides.'],
    [postIds[2], demoId, null, 'The margin trick is new to me. I will try it on Section 4 this week.'],
    [postIds[3], nadiaId, null, 'The light and sound detail is a good rescue. I usually panic about grammar instead.'],
    [postIds[3], demoId, null, 'Panic is a fluency problem, not a vocabulary problem. Slow down on purpose.'],
    [postIds[4], nadiaId, null, 'Is the Friday sitting full now?'],
    [postIds[4], demoId, null, 'Two seats left as of this morning.'],
    [postIds[5], nadiaId, null, 'The two-column layout is clean. I would add a column for the speaker’s attitude.'],
  ] as const;
  comments.forEach(([postId, userId, parentId, body], index) => {
    run(
      'INSERT INTO comments (id, post_id, user_id, parent_id, body, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      uuid(), postId, userId, parentId, body, daysAgo(8 - Math.floor(index / 3), 19 - (index % 3)),
    );
  });

  postIds.forEach((postId, index) => {
    run(
      'INSERT OR IGNORE INTO reactions (id, target_type, target_id, user_id, type, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      uuid(), 'post', postId, demoId, index % 4 === 3 ? 'DISLIKE' : 'LIKE', daysAgo(7 - index, 20),
    );
    run(
      'INSERT OR IGNORE INTO reactions (id, target_type, target_id, user_id, type, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      uuid(), 'post', postId, nadiaId, 'LIKE', daysAgo(6 - Math.min(index, 5), 21),
    );
  });

  centerIds.forEach((centerId, index) => {
    run(
      'INSERT OR IGNORE INTO ratings (id, target_type, target_id, user_id, stars, review, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      uuid(), 'center', centerId, demoId, 4 + (index % 2), 'Clear instructions and a quiet room. The speaking feedback was specific.', daysAgo(10 - index, 14),
    );
    run(
      'INSERT OR IGNORE INTO ratings (id, target_type, target_id, user_id, stars, review, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      uuid(), 'center', centerId, nadiaId, 3 + (index % 3), index % 2 === 0 ? 'Good value, but the morning slot fills quickly.' : 'The listening lab is the reason I come back.', daysAgo(8 - index, 15),
    );
  });
  run('INSERT OR IGNORE INTO ratings (id, target_type, target_id, user_id, stars, review, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', uuid(), 'app', 'ielts-prep-bd', demoId, 5, 'The band scale makes progress feel concrete.', daysAgo(5, 12));
  run('INSERT OR IGNORE INTO ratings (id, target_type, target_id, user_id, stars, review, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', uuid(), 'app', 'ielts-prep-bd', nadiaId, 4, 'The community answers are genuinely useful.', daysAgo(4, 13));
  postIds.slice(0, 3).forEach((postId, index) => {
    run('INSERT OR IGNORE INTO ratings (id, target_type, target_id, user_id, stars, review, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', uuid(), 'post', postId, index % 2 === 0 ? nadiaId : demoId, 4 + (index % 2), '', daysAgo(4, 16));
  });

  const attempts = [
    [testIds[0], 31, 7.0, 1180],
    [testIds[2], 27, 6.5, 560],
    [testIds[4], 22, 6.5, 1200],
    [testIds[6], 18, 6.0, 210],
    [testIds[1], 26, 6.5, 1190],
  ] as const;
  attempts.forEach(([testId, score, band, seconds], index) => {
    run(
      `INSERT INTO attempts (id, user_id, test_id, score, band, answers, time_taken_seconds, created_at)
       VALUES (?, ?, ?, ?, ?, '{}', ?, ?)`,
      uuid(), demoId, testId, score, band, seconds, daysAgo(6 - index, 17),
    );
  });

  run(
    `INSERT INTO bookings (id, user_id, center_id, date, time_slot, test_type, notes, status, created_at)
     VALUES (?, ?, ?, ?, '09:00 - 12:00', 'Academic Mock', 'Please keep a seat near the window.', 'CONFIRMED', ?)`,
    uuid(), demoId, centerIds[0], futureDate(3), daysAgo(2, 10),
  );
  run(
    `INSERT INTO bookings (id, user_id, center_id, date, time_slot, test_type, notes, status, created_at)
     VALUES (?, ?, ?, ?, '16:00 - 18:00', 'Speaking Session', '', 'CONFIRMED', ?)`,
    uuid(), demoId, centerIds[1], futureDate(6), daysAgo(1, 11),
  );

  run(
    `INSERT INTO lesson_progress (user_id, lesson_id, position_seconds, completed, updated_at)
     VALUES (?, ?, 120, 0, ?)`,
    demoId, lessonIds[0], daysAgo(1, 20),
  );
  run(
    `INSERT INTO lesson_progress (user_id, lesson_id, position_seconds, completed, updated_at)
     VALUES (?, ?, 3434, 1, ?)`,
    demoId, lessonIds[1], daysAgo(2, 21),
  );

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 900 600">
  <rect width="900" height="600" fill="#F6F1E7"/>
  <rect x="48" y="48" width="804" height="504" rx="24" fill="#FFFCF6" stroke="#DED4C4"/>
  <text x="84" y="110" font-family="Georgia, serif" font-size="30" fill="#1C1B18">My seven-day speaking plan</text>
  <text x="84" y="150" font-family="Arial, sans-serif" font-size="14" fill="#6B6459">Record one answer a day. Review only the weakest 30 seconds.</text>
  <line x1="84" y1="176" x2="816" y2="176" stroke="#DED4C4"/>
  <text x="84" y="220" font-family="Arial, sans-serif" font-size="16" fill="#243044">1  Part 1: hometown, work, study</text>
  <text x="84" y="260" font-family="Arial, sans-serif" font-size="16" fill="#243044">2  Part 2: a skill I learned</text>
  <text x="84" y="300" font-family="Arial, sans-serif" font-size="16" fill="#243044">3  Part 3: technology and learning</text>
  <text x="84" y="340" font-family="Arial, sans-serif" font-size="16" fill="#243044">4  Full mock with a partner</text>
  <text x="84" y="380" font-family="Arial, sans-serif" font-size="16" fill="#243044">5  Listen back, note three fillers</text>
  <text x="84" y="420" font-family="Arial, sans-serif" font-size="16" fill="#243044">6  Re-record the weakest answer</text>
  <text x="84" y="460" font-family="Arial, sans-serif" font-size="16" fill="#243044">7  Rest, then one timed Part 2</text>
  <rect x="84" y="492" width="180" height="8" rx="4" fill="#FFE7B3"/>
  <rect x="84" y="492" width="124" height="8" rx="4" fill="#E3A008"/>
  <text x="816" y="500" text-anchor="end" font-family="Arial, sans-serif" font-size="12" fill="#6B6459">Target band 7.5</text>
</svg>`;
  const uploadName = 'speaking-plan.svg';
  writeFileSync(resolve(UPLOAD_DIR, uploadName), svg);
  run(
    `INSERT INTO uploads (id, user_id, file_name, mime_type, size_bytes, url, provider, created_at)
     VALUES (?, ?, ?, 'image/svg+xml', ?, ?, 'local', ?)`,
    uuid(), demoId, uploadName, Buffer.byteLength(svg), `/uploads/${uploadName}`, daysAgo(2, 9),
  );

  console.log(`Seeded ${posts.length} posts, ${lessons.length} lessons, ${tests.length} tests, ${centers.length} centers.`);
  console.log('Demo login: demo@ielts.bd / demo1234');
  console.log('Second login: nadia@ielts.bd / nadia1234');
}

const isMain = process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');
if (isMain) {
  seed(true);
}
