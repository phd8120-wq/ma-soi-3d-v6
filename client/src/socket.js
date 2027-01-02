import { io } from 'socket.io-client';
import { auth } from './firebase.js';
// localStorage giữ định danh qua reload và mở lại trình duyệt để có thể vào lại trận.
 // Mỗi hồ sơ trình duyệt nên dùng một tab chơi; các tab dùng chung định danh sẽ thay phiên socket.
let key = localStorage.getItem('player-session-key') || sessionStorage.getItem('key');
if (!key) {
  key = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(36)).join('-');
  localStorage.setItem('player-session-key', key);
} else {
  localStorage.setItem('player-session-key', key); // chuyển khóa cũ từ sessionStorage sang khóa bền vững
}
export const profile = { name: '' };
export const socket = io(import.meta.env.VITE_SERVER_URL || 'http://localhost:3001', {
  autoConnect: false,
  transports: ['websocket', 'polling'], tryAllTransports: true,
  auth: async cb => { const token = await auth?.currentUser?.getIdToken().catch(() => undefined); profile.google = !!token; cb({ key, name: profile.name, token }); }
});
