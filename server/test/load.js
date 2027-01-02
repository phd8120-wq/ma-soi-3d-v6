import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { io } from 'socket.io-client';
import { fileURLToPath } from 'node:url';

const serverDir = fileURLToPath(new URL('..', import.meta.url));
const tempDir = await mkdtemp(path.join(os.tmpdir(), 'ma-soi-load-'));
const storePath = path.join(tempDir, 'rooms.json');
const port = await new Promise((resolve, reject) => {
  const probe = createServer();
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const value = probe.address().port;
    probe.close(error => error ? reject(error) : resolve(value));
  });
});
const base = `http://127.0.0.1:${port}`;
let server, clients = [], rejoined = [];

function launchServer() {
  server = spawn(process.execPath, ['src/index.js'], {
    cwd: serverDir,
    env: { ...process.env, PORT: String(port), ROOM_STORE_PATH: storePath, CLIENT_URL: '*' },
    stdio: 'ignore'
  });
  return waitHealthy();
}
async function waitHealthy() {
  for (let i = 0; i < 80; i++) {
    if (server.exitCode !== null) throw new Error(`Server exited with ${server.exitCode}`);
    try { if ((await fetch(base + '/health')).ok) return; } catch {}
    await delay(100);
  }
  throw new Error('Server không mở health endpoint trong 8 giây.');
}
function connectGuest(index) {
  const socket = io(base, {
    transports: ['websocket'],
    reconnection: false,
    timeout: 8000,
    auth: { key: `load-test-player-${String(index).padStart(2, '0')}-session-key`, name: `Bot ${index + 1}` }
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Socket connect timeout')), 9000);
    socket.once('connect', () => { clearTimeout(timer); resolve(socket); });
    socket.once('connect_error', error => { clearTimeout(timer); reject(error); });
  });
}
function waitFor(socket, event, predicate = () => true, timeout = 10000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(event, handler); reject(new Error(`Timeout waiting for ${event}`)); }, timeout);
    const handler = data => {
      if (!predicate(data)) return;
      clearTimeout(timer); socket.off(event, handler); resolve(data);
    };
    socket.on(event, handler);
  });
}
function emitAck(socket, event, ...args) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting ack: ${event}`)), 10000);
    socket.emit(event, ...args, result => { clearTimeout(timer); resolve(result); });
  });
}
function assert(condition, message) { if (!condition) throw new Error(message); }
async function stopServer() {
  if (!server || server.exitCode !== null) return;
  const exited = once(server, 'exit');
  server.kill('SIGTERM');
  await exited;
}

try {
  await launchServer();
  clients = await Promise.all(Array.from({ length: 30 }, (_, i) => connectGuest(i)));
  const created = await emitAck(clients[0], 'room:create');
  assert(created?.code && created?.id, 'Không tạo được phòng thử nghiệm.');
  const roomCode = created.code;

  const lobbyStates = clients.map(socket => waitFor(socket, 'room:state', state => state.players?.length === 30 && state.phase === 'lobby'));
  await Promise.all(clients.slice(1).map(socket => emitAck(socket, 'room:join', roomCode)));
  const lobby = await Promise.all(lobbyStates);
  assert(lobby.every(state => state.players.length === 30), 'Sảnh chưa đồng bộ đủ 30 người.');

  clients[0].emit('room:config', {
    reveal: true,
    roles: { soi: 14, dan_lang: 15, tien_tri: 1 },
    times: { night: 10, discuss: 30, vote: 10, defense: 5, judge: 5 }
  });
  await delay(150);
  const startWait = clients.map(socket => waitFor(socket, 'room:state', state => state.phase === 'night' && state.players?.length === 30));
  const roleWait = waitFor(clients[0], 'game:me');
  const startedAt = performance.now();
  const startResult = await emitAck(clients[0], 'game:start');
  assert(!startResult?.error, `Không bắt đầu được 30 người: ${startResult?.error}`);
  await Promise.all(startWait);
  const elapsed = performance.now() - startedAt;
  const firstRole = await roleWait;
  assert(firstRole?.id === created.id && firstRole.role, 'Không nhận được dữ liệu vai riêng của host.');
  console.log(`30 Socket.IO clients joined and started: room=${roomCode}, first state broadcast <= ${elapsed.toFixed(1)}ms`);

  const oldHost = created.id;
  const handoff = waitFor(clients[1], 'room:state', state => state.hostId !== oldHost);
  clients[0].disconnect();
  const handedState = await handoff;
  assert(handedState.hostId === handedState.players[1].id, 'Không chuyển chủ phòng cho người chơi còn online.');
  const recoveredHost = await connectGuest(0);
  rejoined.push(recoveredHost);
  const recoveredStateWait = waitFor(recoveredHost, 'room:state', state => state.code === roomCode && state.players?.length === 30);
  const recoveredRoleWait = waitFor(recoveredHost, 'game:me');
  const rejoinAck = await emitAck(recoveredHost, 'room:join', roomCode);
  assert(rejoinAck?.id === created.id, 'Định danh người chơi không được giữ khi reconnect.');
  const recoveredState = await recoveredStateWait;
  const recoveredRole = await recoveredRoleWait;
  assert(recoveredState.players.length === 30 && recoveredRole.role === firstRole.role, 'Vai hoặc ghế người chơi bị mất sau reconnect.');
  console.log('Reconnect and host handover: passed');

  await delay(400); // snapshot debounce
  await stopServer();
  await launchServer();
  const afterRestart = await connectGuest(0);
  const secondGuest = await connectGuest(1);
  rejoined.push(afterRestart, secondGuest);
  const restoredStateWait = waitFor(afterRestart, 'room:state', state => state.code === roomCode && state.players?.length === 30);
  const restoredRoleWait = waitFor(afterRestart, 'game:me');
  const restoredAck = await emitAck(afterRestart, 'room:join', roomCode);
  assert(restoredAck?.id === created.id, 'Không khôi phục được định danh sau restart.');
  const restoredState = await restoredStateWait;
  const restoredRole = await restoredRoleWait;
  assert(restoredState.players.length === 30 && restoredRole.role === firstRole.role, 'Snapshot restart không giữ đủ 30 ghế/vai.');
  await emitAck(secondGuest, 'room:join', roomCode);
  console.log('Persistent restart recovery: passed');
  console.log('LOAD TEST PASSED: 30 concurrent sockets, role state, handover, reconnect and restart restore.');
} finally {
  for (const socket of [...clients, ...rejoined]) socket?.disconnect();
  await stopServer().catch(() => {});
  await rm(tempDir, { recursive: true, force: true });
}
