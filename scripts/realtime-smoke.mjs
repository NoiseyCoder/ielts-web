import { io } from 'socket.io-client';

const BASE = process.env.BASE_URL || 'http://localhost:8787';

const login = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ identifier: 'demo@ielts.bd', password: 'demo1234' }),
});
if (!login.ok) throw new Error(`login failed ${login.status}`);
const cookie = (login.headers.getSetCookie?.() || [login.headers.get('set-cookie')])
  .map((value) => value.split(';')[0])
  .join('; ');
const { user } = await login.json();

const posts = await (await fetch(`${BASE}/api/posts?pageSize=1`)).json();
const postId = posts.items[0].id;

const socket = io(BASE, { extraHeaders: { Cookie: cookie }, transports: ['websocket'] });
await new Promise((resolve, reject) => {
  socket.once('connect', resolve);
  socket.once('connect_error', reject);
});
console.log('socket connected as', user.username);

socket.emit('post:join', { postId });
await new Promise((resolve) => setTimeout(resolve, 150));

const commentEvent = new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('comment:created timeout')), 5000);
  socket.once('comment:created', (payload) => {
    clearTimeout(timer);
    resolve(payload);
  });
});

const commentResponse = await fetch(`${BASE}/api/posts/${postId}/comments`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', Cookie: cookie },
  body: JSON.stringify({ body: `Realtime smoke ${new Date().toISOString()}` }),
});
if (!commentResponse.ok) throw new Error(`comment failed ${commentResponse.status}`);
const commentPayload = await commentEvent;
console.log('comment event:', commentPayload.comment.body.slice(0, 40));

const reactionEvent = new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('reaction:updated timeout')), 5000);
  socket.once('reaction:updated', (payload) => {
    clearTimeout(timer);
    resolve(payload);
  });
});
const reactionResponse = await fetch(`${BASE}/api/reactions`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', Cookie: cookie },
  body: JSON.stringify({ targetType: 'post', targetId: postId, type: 'LIKE' }),
});
if (!reactionResponse.ok) throw new Error(`reaction failed ${reactionResponse.status}`);
const reactionPayload = await reactionEvent;
console.log('reaction event:', reactionPayload.likes, 'likes /', reactionPayload.dislikes, 'dislikes');

const username = await (await fetch(`${BASE}/api/users/username-available?username=nadia`)).json();
console.log('username nadia:', username.available, username.suggestions?.slice(0, 2));

const booking = await fetch(`${BASE}/api/centers`, { headers: { Cookie: cookie } });
const centers = await booking.json();
const center = centers.items[0];
console.log('center:', center.name, 'seats', center.seats);

socket.disconnect();
console.log('realtime smoke passed');
