import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { verifyToken } from './auth';
import { get } from './db';

let io: Server | null = null;

function cookieToken(header: string | undefined): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === 'ielts_session') return decodeURIComponent(rest.join('='));
  }
  return null;
}

export function initSockets(server: HttpServer): Server {
  io = new Server(server, {
    cors: { origin: true, credentials: true },
    maxHttpBufferSize: 1e6,
  });

  io.use((socket, next) => {
    const token = cookieToken(socket.handshake.headers.cookie);
    const payload = token ? verifyToken(token) : null;
    if (!payload?.sub || !payload.jti) {
      next(new Error('UNAUTHORIZED'));
      return;
    }
    const session = get<{ expires_at: number }>('SELECT expires_at FROM sessions WHERE id = ?', payload.jti);
    if (!session || Number(session.expires_at) < Date.now()) {
      next(new Error('UNAUTHORIZED'));
      return;
    }
    socket.data.userId = payload.sub;
    next();
  });

  io.on('connection', (socket) => {
    const userId = String(socket.data.userId);
    socket.join('feed');
    socket.join('centers');
    socket.join(`user:${userId}`);

    socket.on('post:join', (payload: { postId?: string }) => {
      if (payload?.postId) socket.join(`post:${payload.postId}`);
    });
    socket.on('post:leave', (payload: { postId?: string }) => {
      if (payload?.postId) socket.leave(`post:${payload.postId}`);
    });
  });

  return io;
}

export function emitToPost(postId: string, event: string, payload: unknown) {
  io?.to(`post:${postId}`).to('feed').emit(event, payload);
}

export function emitToFeed(event: string, payload: unknown) {
  io?.to('feed').emit(event, payload);
}

export function emitToUser(userId: string, event: string, payload: unknown) {
  io?.to(`user:${userId}`).emit(event, payload);
}

export function emitToAll(event: string, payload: unknown) {
  io?.emit(event, payload);
}

export function emitToRoom(room: string, event: string, payload: unknown) {
  io?.to(room).emit(event, payload);
}
