import 'dotenv/config';
import express from 'express';
import { createServer } from 'node:http';
import { createHash, randomInt } from 'node:crypto';
import { Server } from 'socket.io';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createGame } from './game.js';
import { ROLES } from '../../shared/roles.js';

const projectId = process.env.FIREBASE_PROJECT_ID;
if (projectId) initializeApp({ projectId });
else console.warn('Chưa đặt FIREBASE_PROJECT_ID: đăng nhập Google sẽ bị từ chối, chỉ chơi khách được.');
const app = express(), http = createServer(app);
// CLIENT_URL: một hoặc nhiều địa chỉ web, cách nhau bằng dấu phẩy. Để trống = cho phép mọi domain.
const origins = (process.env.CLIENT_URL || '').split(',').map(o => o.trim().replace(/\/+$/, '')).filter(Boolean);
const origin = !origins.length || origins.includes('*') ? '*' : origins;
const io = new Server(http, { cors: { origin } });
app.get('/health', (_, res) => res.send('ok'));
const rooms = new Map();
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.floor(Number(v)) || 0));

io.use(async (s, next) => {
  try {
    const { token, key, name } = s.handshake.auth;
    let id, display = name, photo;
    if (token) {
      const d = await getAuth().verifyIdToken(token);
      id = d.uid; display = d.name || name; photo = d.picture;
    } else {
      if (typeof key !== 'string' || key.length < 16) throw new Error();
      id = 'g_' + createHash('sha256').update(key).digest('hex').slice(0, 16);
    }
    s.data.user = { id, photo, name: String(display || 'Khách').trim().slice(0, 18) };
    next();
  } catch { next(new Error('Xác thực thất bại')); }
});

io.on('connection', s => {
  const u = s.data.user;
  const current = () => rooms.get(s.data.code);

  function leave() {
    const room = current(); if (!room) return;
    const p = room.players.get(u.id);
    s.leave(room.code); s.data.code = null;
    if (!p || p.sid !== s.id) return;
    p.online = false;
    if (room.phase === 'lobby') room.players.delete(u.id);
    if (room.hostId === u.id) room.hostId = [...room.players.values()].find(q => q.online)?.id ?? u.id;
    if (![...room.players.values()].some(q => q.online))
      setTimeout(() => { if (![...room.players.values()].some(q => q.online)) { clearTimeout(room.timer); rooms.delete(room.code); } }, 600000);
    room.game.sync();
  }

  function enter(room, ack) {
    let p = room.players.get(u.id);
    if (!p) {
      if (room.phase !== 'lobby') return ack({ error: 'Ván đã bắt đầu' });
      if (room.players.size >= 30) return ack({ error: 'Phòng đã đủ 30 người' });
      p = { ...u, alive: true };
      room.players.set(u.id, p);
    }
    p.sid = s.id; p.online = true; s.data.code = room.code; s.join(room.code);
    if (!room.players.get(room.hostId)?.online) room.hostId = u.id;
    ack({ ok: true, id: u.id, code: room.code });
    room.game.sync();
    if (p.role) room.game.sendPrivate(p);
  }

  s.on('profile', n => { if (u.id.startsWith('g_')) u.name = String(n || '').trim().slice(0, 18) || u.name; });
  s.on('room:create', ack => {
    if (typeof ack !== 'function') return;
    leave();
    let code;
    do code = Array.from({ length: 6 }, () => ABC[randomInt(ABC.length)]).join(''); while (rooms.has(code));
    const room = { code, hostId: u.id, players: new Map(), votes: new Map(), phase: 'lobby', day: 0, endsAt: 0,
      config: { reveal: true, roles: { soi: 1, tien_tri: 1, bao_ve: 1 }, times: { night: 40, discuss: 120, vote: 30, defense: 30 } } };
    room.game = createGame(io, room);
    rooms.set(code, room);
    enter(room, ack);
  });

  s.on('room:join', (code, ack) => {
    if (typeof ack !== 'function') return;
    const room = rooms.get(String(code).toUpperCase());
    if (!room) return ack({ error: 'Không tìm thấy phòng' });
    if (s.data.code !== room.code) leave();
    enter(room, ack);
  });

  s.on('room:config', cfg => {
    const room = current();
    if (!room || room.hostId !== u.id || room.phase !== 'lobby') return;
    const roles = {};
    for (const [k, r] of Object.entries(ROLES))
      if (k !== 'dan_lang') roles[k] = clamp(cfg?.roles?.[k], 0, r.max);
    const t = cfg?.times ?? {};
    room.config = { reveal: !!cfg?.reveal, roles, times: { night: clamp(t.night, 10, 180), discuss: clamp(t.discuss, 30, 600), vote: clamp(t.vote, 10, 180), defense: clamp(t.defense, 0, 60) } };
    room.game.sync();
  });

  s.on('game:start', ack => {
    const room = current();
    if (typeof ack !== 'function' || !room || room.hostId !== u.id || !['lobby', 'ended'].includes(room.phase)) return;
    ack({ error: room.game.start() });
  });
  s.on('game:vote', target => current()?.game.vote(u.id, target));
  s.on('game:judge', a => current()?.game.judge(u.id, a?.target, a?.live));
  s.on('game:act', a => current()?.game.act(u.id, a || {}));
  s.on('chat', t => current()?.game.chat(u.id, t));
  s.on('disconnect', leave);
});

const PORT = process.env.PORT || 3001;
http.listen(PORT, () => console.log('Server chạy ở cổng', PORT, '| CORS:', origin));
