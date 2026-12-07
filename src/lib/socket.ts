import { io, type Socket } from 'socket.io-client';

let socket: Socket | null = null;

export function connectSocket(): Socket {
  if (!socket) {
    socket = io({
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionDelay: 800,
    });
  }
  if (!socket.connected) socket.connect();
  return socket;
}

export function getSocket(): Socket {
  return socket ?? connectSocket();
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
