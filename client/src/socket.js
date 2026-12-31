import { io } from 'socket.io-client';
import { auth } from './firebase.js';
let key = sessionStorage.getItem('key');
if (!key) { key = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(36)).join('-'); sessionStorage.setItem('key', key); }
export const profile = { name: '' };
export const socket = io(import.meta.env.VITE_SERVER_URL || 'http://localhost:3001', {
  autoConnect: false,
  transports: ['websocket', 'polling'], tryAllTransports: true,
  auth: async cb => { const token = await auth?.currentUser?.getIdToken().catch(() => undefined); profile.google = !!token; cb({ key, name: profile.name, token }); }
});
