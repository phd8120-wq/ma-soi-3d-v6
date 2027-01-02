import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_STORE_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/rooms.json');
const storePath = () => path.resolve(process.env.ROOM_STORE_PATH || DEFAULT_STORE_PATH);
let writeQueue = Promise.resolve();

// Rooms are snapshots, not live server objects: socket IDs and timer handles are never persisted.
export async function loadRoomSnapshots() {
  try {
    const parsed = JSON.parse(await readFile(storePath(), 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('[room-store] Không đọc được snapshot:', error);
    return [];
  }
}

export function saveRoomSnapshots(rooms) {
  const snapshots = [...rooms.values()].map(room => ({
    code: room.code,
    hostId: room.hostId,
    players: [...room.players.entries()].map(([id, player]) => [id, { ...player, sid: null, online: false }]),
    votes: [...room.votes.entries()],
    phase: room.phase,
    day: room.day,
    endsAt: room.endsAt,
    winner: room.winner ?? null,
    config: room.config,
    idleAt: room.idleAt ?? null,
    game: room.game?.snapshot?.() ?? null
  })).filter(room => room.game);

  const json = JSON.stringify(snapshots);
  writeQueue = writeQueue.catch(() => {}).then(async () => {
    const target = storePath();
    await mkdir(path.dirname(target), { recursive: true });
    const temporary = target + '.tmp';
    await writeFile(temporary, json, 'utf8');
    await rename(temporary, target);
  });
  return writeQueue;
}
