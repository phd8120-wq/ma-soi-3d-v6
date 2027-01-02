import 'dotenv/config';
import express from 'express';
import { createServer } from 'node:http';
import { createHash, randomInt } from 'node:crypto';
import { Server } from 'socket.io';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createGame } from './game.js';
import { loadRoomSnapshots, saveRoomSnapshots } from './store.js';
import { ROLES } from '../../shared/roles.js';

const projectId = process.env.FIREBASE_PROJECT_ID;
if (projectId) initializeApp({ projectId });
else console.warn('Chưa đặt FIREBASE_PROJECT_ID: đăng nhập Google sẽ bị từ chối, chỉ chơi khách được.');
const app = express(), http = createServer(app);
// CLIENT_URL: một hoặc nhiều địa chỉ web, cách nhau bằng dấu phẩy. Để trống = cho phép mọi domain.
const origins = (process.env.CLIENT_URL || '').split(',').map(o => o.trim().replace(/\/+$/, '')).filter(Boolean);
const origin = !origins.length || origins.includes('*') ? '*' : origins;
const io = new Server(http, { cors: { origin }, pingInterval: 25000, pingTimeout: 45000, connectTimeout: 45000, maxHttpBufferSize: 100_000 });
app.get('/health', (_, res) => res.send('ok'));
const rooms = new Map();
let persistTimer;
function persistSoon() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => saveRoomSnapshots(rooms).catch(error => console.error('[room-store] Không lưu được phòng:', error)), 250);
  persistTimer.unref?.();
}
function expireRoom(room) {
  clearTimeout(room.cleanupTimer);
  const wait = Math.max(0, 10 * 60_000 - (Date.now() - (room.idleAt || Date.now())));
  room.cleanupTimer = setTimeout(() => {
    if (rooms.get(room.code) === room && ![...room.players.values()].some(player => player.online)) {
      clearTimeout(room.timer);
      rooms.delete(room.code);
      persistSoon();
    }
  }, wait);
  room.cleanupTimer.unref?.();
}
async function restoreRooms() {
  const snapshots = await loadRoomSnapshots();
  for (const saved of snapshots) {
    if (!saved?.code || !Array.isArray(saved.players) || !saved.game) continue;
    const room = {
      code: saved.code, hostId: saved.hostId,
      players: new Map(saved.players.map(([id, player]) => [id, { ...player, sid: null, online: false }])),
      votes: new Map(saved.votes || []), phase: saved.phase || 'lobby', day: saved.day || 0,
      endsAt: saved.endsAt || 0, winner: saved.winner || null,
      config: { ...saved.config, roles: { ...(saved.config?.roles || {}) },
        times: { night: 40, discuss: 120, vote: 30, defense: 15, judge: 10, ...(saved.config?.times || {}) } },
      idleAt: saved.idleAt || Date.now(), timer: null, cleanupTimer: null,
      onChange: persistSoon
    };
    rooms.set(room.code, room);
    room.game = createGame(io, room, undefined, saved.game);
    expireRoom(room);
  }
  if (snapshots.length) console.log(`Đã khôi phục ${rooms.size} phòng từ bộ nhớ bền vững.`);
}
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.floor(Number(v)) || 0));
// ảnh đại diện do client nén sẵn (khoảng 35 KB); chỉ nhận ảnh bitmap nhúng base64
const CHARACTER = /^(procedural|mr_stumble|ninja|samurai|soldier|wizard|tourist|snow|astronaut|farmer|miner|police|fire_fighter|dr_egg|elf|banana_guy|pinegator|yeti|monster|panda|mummy|skeleton|queen|king|capt_goldheart|chicken|baby_chicken|willy_penguin_stumble_guys|lionel_pessi|luis_baller|oliver_kaan|kiara|punk|silver_fox|warrior_stumble_guys__like|zoro_stumble_guys|stumble_guys_mercado_livre_csm_ai)$/;
const COLOR = /^#[0-9a-f]{6}$/i, AVATAR = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, AVATAR_MAX = 60000;
const editable = room => ['lobby', 'ended'].includes(room.phase);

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
  let changes = [];

  // khoác màu và ảnh đang chọn lên người chơi trong phòng (ảnh gửi riêng, không nhét vào room:state)
  function wear(p) {
    if (u.color !== undefined) p.color = u.color;
    if (u.avatar !== undefined) p.avatar = u.avatar;
    if (u.character !== undefined) p.character = u.character;
  }

  function leave() {
    const room = current(); if (!room) return;
    const p = room.players.get(u.id);
    s.leave(room.code); s.data.code = null;
    if (!p || p.sid !== s.id) return;
    p.online = false; p.sid = null;
    if (room.phase === 'lobby') room.players.delete(u.id);
    if (room.hostId === u.id) {
      const successor = [...room.players.values()].find(q => q.online);
      if (successor) room.hostId = successor.id;
    }
    if (![...room.players.values()].some(q => q.online)) {
      room.idleAt = Date.now();
      expireRoom(room);
    }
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
    if (editable(room)) wear(p);
    clearTimeout(room.cleanupTimer); room.cleanupTimer = null; room.idleAt = null;
    p.sid = s.id; p.online = true; s.data.code = room.code; s.join(room.code);
    if (!room.players.get(room.hostId)?.online) room.hostId = u.id;
    ack({ ok: true, id: u.id, code: room.code });
    s.emit('avatars', Object.fromEntries([...room.players.values()].filter(q => q.avatar).map(q => [q.id, q.avatar])));
    s.to(room.code).emit('avatar', { id: p.id, data: p.avatar || null });
    room.game.sync();
    if (p.role) room.game.sendPrivate(p);
  }

  s.on('profile', n => { if (u.id.startsWith('g_')) u.name = String(n || '').trim().slice(0, 18) || u.name; });
  s.on('look', (data, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    const now = Date.now();
    changes = changes.filter(t => now - t < 10000);
    if (changes.length >= 30) return reply({ error: 'Bạn đổi quá nhanh, hãy chờ vài giây.' });
    changes.push(now);
    const color = data?.color ?? null, avatar = data?.avatar ?? null;
    if (color !== null && !(typeof color === 'string' && COLOR.test(color))) return reply({ error: 'Màu không hợp lệ' });
    const character = data?.character ?? 'procedural';
    if (typeof character !== 'string' || !CHARACTER.test(character)) return reply({ error: 'Nhân vật không hợp lệ' });
    if (avatar !== null && !(typeof avatar === 'string' && avatar.length <= AVATAR_MAX && AVATAR.test(avatar))) return reply({ error: 'Ảnh không hợp lệ hoặc quá lớn' });
    Object.assign(u, { color: color?.toLowerCase() ?? null, avatar, character });
    const room = current(), p = room?.players.get(u.id);
    if (!p || p.sid !== s.id) return reply({ ok: true });
    if (!editable(room)) return reply({ error: 'Chỉ đổi được ảnh và màu ở sảnh chờ hoặc sau ván.' });
    const newAvatar = p.avatar !== u.avatar, newColor = p.color !== u.color, newCharacter = p.character !== u.character;
    wear(p);
    if (newAvatar) io.to(room.code).emit('avatar', { id: p.id, data: p.avatar });
    if (newColor || newCharacter) room.game.sync();
    reply({ ok: true });
  });
  s.on('room:create', ack => {
    if (typeof ack !== 'function') return;
    leave();
    let code;
    do code = Array.from({ length: 6 }, () => ABC[randomInt(ABC.length)]).join(''); while (rooms.has(code));
    const room = { code, hostId: u.id, players: new Map(), votes: new Map(), phase: 'lobby', day: 0, endsAt: 0,
      config: { reveal: true, roles: { soi: 1, tien_tri: 1, bao_ve: 1 }, times: { night: 40, discuss: 120, vote: 30, defense: 15, judge: 10 } }, onChange: persistSoon, idleAt: null };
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
    for (const [k, r] of Object.entries(ROLES)) {
      if (k === 'dan_lang' && cfg?.roles?.dan_lang === undefined) continue;
      roles[k] = clamp(cfg?.roles?.[k], 0, r.max);
    }
    const t = cfg?.times ?? {};
    room.config = { reveal: !!cfg?.reveal, roles, times: { night: clamp(t.night, 10, 180), discuss: clamp(t.discuss, 30, 600), vote: clamp(t.vote, 10, 180), defense: clamp(t.defense ?? 15, 5, 60), judge: clamp(t.judge ?? 10, 5, 30) } };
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
await restoreRooms();
http.listen(PORT, () => console.log('Server chạy ở cổng', PORT, '| CORS:', origin));

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  clearTimeout(persistTimer);
  saveRoomSnapshots(rooms).catch(error => console.error('[room-store] Lỗi khi tắt server:', error)).finally(() => {
    io.close(() => process.exit(0));
  });
});
