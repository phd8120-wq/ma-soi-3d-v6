// node server/test/sim.js [số ván] [seed bắt đầu]
import { ROLES, WOLVES } from '../../shared/roles.js';
const { createGame } = await import('../src/game.js');

let timers = [], clock = 0, tid = 0;
globalThis.setTimeout = (fn, ms) => (timers.push({ fn, t: clock + ms, id: ++tid }), tid);
globalThis.clearTimeout = id => { timers = timers.filter(x => x.id !== id); };
Date.now = () => clock;
const tick = () => { timers.sort((a, b) => a.t - b.t || a.id - b.id); const x = timers.shift(); if (x) { clock = x.t; x.fn(); } return !!x; };
const rng = seed => n => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * n); };

function setup(n, rnd, roles = {}) {
  timers = []; clock = 0;
  const me = {}, fxs = [], chats = [];
  const io = { to: t => ({ emit: (ev, d) => { if (ev === 'game:me') me[t] = d; if (ev === 'game:fx') fxs.push({ to: t, ...d }); if (ev === 'chat') chats.push({ to: t, ...d }); } }) };
  const players = new Map(Array.from({ length: n }, (_, i) => ['p' + i, { id: 'p' + i, sid: 'p' + i, name: 'P' + i, online: true, alive: true }]));
  const room = { code: 'SIM', hostId: 'p0', players, votes: new Map(), phase: 'lobby', day: 0, endsAt: 0,
    config: { reveal: true, roles, times: { night: 40, discuss: 120, vote: 30 } } };
  const game = createGame(io, room, rnd);
  const P = i => players.get('p' + i), g = () => game.peek();
  const until = (phase, step) => { for (let i = 0; i < 300; i++) { if (room.phase === phase && (!step || g().step === step)) return true; if (!tick()) break; } return false; };
  const act = (i, a, a2) => game.act('p' + i, a === undefined ? {} : typeof a === 'string' ? { type: a, target: a2 } : { target: 'p' + a, target2: a2 === undefined ? undefined : 'p' + a2 });
  const bite = (w, v) => { until('night', 'soi'); act(w, v); };
  const lynch = t => { until('vote'); [...players.values()].filter(p => p.alive).forEach(p => game.vote(p.id, 'p' + (p.id === 'p' + t ? (t + 1) % n : t))); if (room.phase === 'chosen') { until('defense'); until('judge'); judgeAll(false); } else if (room.phase === 'judge') judgeAll(false); until('verdict'); tick(); };
  const judgeAll = live => { const list = [...g().accused]; for (const t2 of list) for (const p of players.values()) if (p.alive) game.judge(p.id, t2, live); };
  return { room, game, me, fxs, chats, P, g, until, act, bite, lynch, judgeAll };
}

/* ---------- 1. Kịch bản cố định cho các tương tác ---------- */
const cases = [];
const test = (name, deck, run) => cases.push({ name, deck: deck.split(' '), run });
const V = 'dan_lang';
test('Nhân Bản kế thừa Thợ Săn', `nhan_ban tho_san soi ${V} ${V} ${V}`, s => {
  s.until('night', 'nhan_ban'); s.act(0, 1); s.bite(2, 1); s.until('hunter'); s.act(1, 3); s.until('day');
  return s.P(0).role === 'tho_san' && s.P(0).alive; });
test('Nhân Bản là người yêu của mục tiêu thì chết cùng, không kế thừa', `nhan_ban tho_san soi cupid ${V} ${V} ${V}`, s => {
  s.until('night', 'cupid'); s.act(3, 0, 1); s.until('night', 'nhan_ban'); s.act(0, 1); s.bite(2, 1); s.until('hunter'); s.act(1, 4); s.until('day');
  return !s.P(0).alive && s.P(0).role === 'nhan_ban'; });
test('Người yêu chết kéo Thợ Săn, Thợ Săn được bắn', `tho_san ${V} soi cupid ${V} ${V} ${V}`, s => {
  s.until('night', 'cupid'); s.act(3, 0, 1); s.bite(2, 1); if (!s.until('hunter')) return false; s.act(0, 4); s.until('day');
  return !s.P(0).alive && !s.P(1).alive && !s.P(4).alive; });
test('Thợ Săn bắn một người trong cặp đôi', `tho_san ${V} soi cupid ${V} ${V} ${V} ${V}`, s => {
  s.until('night', 'cupid'); s.act(3, 1, 4); s.bite(2, 0); s.until('hunter'); s.act(0, 1); s.until('day');
  return !s.P(1).alive && !s.P(4).alive; });
test('Già Làng bị treo cổ: Thợ Săn mất quyền bắn', `gia_lang tho_san soi cupid ${V} ${V} ${V}`, s => {
  s.until('night', 'cupid'); s.act(3, 0, 1); s.lynch(0); return s.room.phase === 'night' && !s.P(1).alive; });
test('Sói Nguyền bị cắn, Sói cuối bị đầu độc cùng đêm: chưa hết ván', `soi_nguyen soi phu_thuy ${V} ${V} ${V}`, s => {
  s.bite(1, 0); s.until('night', 'phu_thuy'); s.act(2, 'poison', 'p1'); s.until('day'); s.lynch(3); s.until('night', 'soi');
  return s.P(0).role === 'soi' && s.room.phase === 'night'; });
test('Bảo Vệ nghỉ một đêm rồi được bảo vệ lại người cũ', `bao_ve soi ${V} ${V} ${V} ${V} ${V}`, s => {
  s.until('night', 'bao_ve'); s.act(0, 2); s.lynch(3); s.lynch(4); s.until('night', 'bao_ve'); s.act(0, 2); return s.g().guard === 'p2'; });
test('Không bảo vệ một người hai đêm liền', `bao_ve soi ${V} ${V} ${V} ${V}`, s => {
  s.until('night', 'bao_ve'); s.act(0, 2); s.lynch(3); s.until('night', 'bao_ve'); s.act(0, 2); return s.g().guard === null; });
test('Sói Con chết: chỉ đêm kế tiếp được cắn 2', `soi_con soi ${V} ${V} ${V} ${V} ${V} ${V} ${V} ${V}`, s => {
  s.lynch(0); s.until('night', 'soi'); const two = s.me.p1.bites; s.lynch(2); s.until('night', 'soi'); return two === 2 && s.me.p1.bites === 1; });
test('Không ai sống sót thì không phe nào thắng', `tho_san soi ${V}`, s => {
  s.bite(1, 0); s.until('hunter'); s.act(0, 1); s.g().hunters.length = 0; s.P(2).alive = false; s.until('ended'); return s.room.winner === 'hoa'; });
test('Thợ Săn chết kéo theo người đã ghim', `tho_san soi ${V} ${V} ${V} ${V} ${V}`, s => {
  s.until('night', 'tho_san'); s.act(0, 3); s.bite(1, 0); s.until('day'); return !s.P(0).alive && !s.P(3).alive; });
test('Người bị trùm bao không bỏ phiếu được', `phap_su_cam soi ${V} ${V} ${V} ${V}`, s => {
  s.until('night', 'phap_su_cam'); s.act(0, 2); s.until('vote'); s.game.vote('p2', 'p3'); return !s.room.votes.has('p2'); });
test('Kẻ Say Rượu đã chết không đổi vai', `say_ruou soi ${V} ${V} ${V} ${V} ${V}`, s => {
  s.lynch(0); s.lynch(2); s.until('night'); return s.P(0).role === 'say_ruou'; });
test('Nạn nhân Ma Cà Rồng gục vào cuối ngày sau', `ma_ca_rong soi ${V} ${V} ${V} ${V} ${V}`, s => {
  s.until('night', 'ma_ca_rong'); s.act(0, 2); s.until('day'); const alive = s.P(2).alive; s.lynch(3); s.until('night'); return alive && !s.P(2).alive; });
test('Phước lành cứu khỏi Sói', `muc_su soi ${V} ${V} ${V} ${V}`, s => {
  s.until('night', 'muc_su'); s.act(0, 2); s.bite(1, 2); s.until('day'); return s.P(2).alive; });
test('Người bị Bà Già đuổi không bị bầu', `ba_gia soi ${V} ${V} ${V} ${V}`, s => {
  s.until('night', 'ba_gia'); s.act(0, 2); s.until('vote'); s.game.vote('p3', 'p2'); return !s.room.votes.has('p3'); });
const selfVote = live => s => { s.until('vote'); ['p0', 'p1', 'p2', 'p3', 'p4'].forEach(v => s.game.vote(v, 'p1'));
  if (s.room.phase !== 'chosen') return false; s.until('defense'); s.until('judge'); s.judgeAll(live); s.until('night'); return s.P(1).alive === live; };
test('Tự bỏ phiếu treo cổ mình', `soi ${V} ${V} ${V} ${V}`, selfVote(false));
test('Được bỏ phiếu tha chính mình', `soi ${V} ${V} ${V} ${V}`, selfVote(true));
test('Phù Thủy tự cứu mình', `soi phu_thuy ${V} ${V} ${V} ${V}`, s => {
  s.bite(0, 1); s.until('night', 'phu_thuy'); s.act(1, 'save', 'p1'); s.until('day'); return s.P(1).alive; });
test('Nhân Bản kế thừa Phù Thủy có đủ 2 bình', `nhan_ban phu_thuy soi ${V} ${V} ${V} ${V} ${V} ${V}`, s => {
  s.until('night', 'nhan_ban'); s.act(0, 1); s.bite(2, 3); s.until('night', 'phu_thuy'); s.act(1, 'save', 'p3'); s.act(1, 'poison', 'p4');
  s.lynch(1); s.bite(2, 5); s.until('night', 'phu_thuy'); if (s.P(0).role !== 'phu_thuy' || s.me.p0.used.save || s.me.p0.used.poison) return false;
  s.act(0, 'save', 'p5'); s.act(0, 'poison', 'p6'); s.until('day'); return s.P(5).alive && !s.P(6).alive; });
test('2 Sói và 2 Dân: Sói thắng', `soi soi ${V} ${V} ${V}`, s => { s.bite(0, 2); s.act(1, 2); s.until('ended'); return s.room.winner === 'soi'; });
test('Kẻ Phản Bội tính vào phe Sói', `soi phan_boi ${V} ${V} ${V}`, s => { s.bite(0, 2); s.until('ended'); return s.room.winner === 'soi'; });
test('Còn phe thứ ba thì ván tiếp tục', `soi soi chan_doi ${V} ${V}`, s => { s.bite(0, 3); s.act(1, 3); return s.until('day') && !s.room.winner; });
test('Bảo Vệ: A, B, rồi lại A', `bao_ve soi ${V} ${V} ${V} ${V} ${V} ${V}`, s => {
  const guard = v => { s.until('night', 'bao_ve'); s.act(0, v); const ok = s.g().guard === 'p' + v; return ok; };
  const a = guard(2); s.lynch(5); const b = guard(3); s.lynch(6); return a && b && guard(2); });
test('Biện minh: chỉ bị cáo được nói, rồi phán quyết 10 giây', `soi ${V} ${V} ${V} ${V}`, s => {
  s.room.config.times.defense = 15; s.until('vote'); ['p0', 'p1', 'p2', 'p3', 'p4'].forEach(v => s.game.vote(v, 'p1'));
  if (s.room.phase !== 'chosen' || !s.until('defense')) return false;
  s.game.chat('p0', 'Tôi không phải người bị cáo buộc'); s.game.chat('p1', 'Tôi vô tội, xin hãy tha cho tôi');
  if (s.chats.some(m => m.id === 'p0') || !s.chats.some(m => m.id === 'p1')) return false;
  if (!s.until('judge') || s.room.endsAt - Date.now() !== 10000) return false;
  s.judgeAll(true); s.until('night'); return s.P(1).alive; });
test('Hoàng Tử miễn treo cổ đúng một lần', `soi hoang_tu ${V} ${V} ${V} ${V}`, s => {
  s.lynch(1); const a = s.P(1).alive; s.lynch(1); return a && !s.P(1).alive; });

let failed = 0;
for (const c of cases) {
  const s = setup(c.deck.length, rng(1)); let ok = false, err = '';
  try { s.game.start(c.deck); ok = c.run(s); } catch (e) { err = e.message; }
  if (!ok) failed++;
  console.log(ok ? 'đạt ' : 'LỖI ', c.name, err);
}

/* ---------- 2. Ván ngẫu nhiên, kiểm tra bất biến sau mỗi sự kiện ---------- */
const bugs = new Map(), wins = {}, seen = new Set();
const note = (msg, seed) => { const b = bugs.get(msg) || { n: 0, seed }; b.n++; bugs.set(msg, b); };
function play(seed) {
  const rnd = rng(seed), n = 8 + rnd(23), roles = { soi: 1 + rnd(Math.max(1, n >> 3)) };
  let special = roles.soi, evil = roles.soi;
  for (const [k, r] of Object.entries(ROLES)) {
    if (k === 'soi' || k === 'dan_lang' || rnd(3) || special >= n - 1) continue;
    if (r.team === 'soi') { if ((evil + 1) * 2 >= n) continue; evil++; }
    roles[k] = 1; special++;
  }
  const candidates = Object.entries(ROLES).filter(([k, r]) => k !== 'soi' && k !== 'dan_lang' && r.max > 0);
  while (special < n - 15) {
    const available = candidates.filter(([k, r]) => (roles[k] || 0) < r.max && (r.team !== 'soi' || (evil + 1) * 2 < n));
    if (!available.length) break;
    const [k, role] = available[rnd(available.length)];
    roles[k] = (roles[k] || 0) + 1; special++;
    if (role.team === 'soi') evil++;
  }
  const s = setup(n, rnd, roles), { room, game, me, g } = s, all = [...room.players.values()];
  const err = game.start(); if (err) return err.startsWith('Tối đa 15 Dân Làng') ? undefined : note('không bắt đầu được: ' + err, seed);
  let prev = all.map(p => ({ role: p.role, alive: p.alive }));
  const pick = (list = all.filter(p => p.alive)) => list[rnd(list.length)]?.id;
  const owed = new Set(); // Thợ Săn đã chết, chưa được bắn
  const check = () => {
    all.forEach((p, i) => { const j = all.findIndex(q => q.id === g().pins.get(p.id)); // người bị ghim chết theo ngay, không còn pha bắn
      if (prev[i].alive && !p.alive && p.role === 'tho_san' && !g().powerless && !(j >= 0 && prev[j].alive && !all[j].alive)) owed.add(p.id); });
    if (room.phase === 'hunter') owed.delete(g().hunter);
    if (room.phase === 'ended' && room.winner !== 'chan_doi' && owed.size) note('Thợ Săn chết mà không được bắn', seed);
    const c = g().copy;
    if (c) { const d = room.players.get(c.by), t = room.players.get(c.of);
      if (!t.alive && d.alive && d.role === 'nhan_ban') note('Nhân Bản không kế thừa vai', seed); }
    all.forEach((p, i) => {
      const o = prev[i];
      if (!o.alive && p.alive) note('người chết sống lại', seed);
      if (o.role !== p.role) {
        const legal = o.role === 'say_ruou' || (o.role === 'tien_tri_tap_su' && p.role === 'tien_tri') || (o.role === 'soi_nguyen' && p.role === 'soi') ||
          (o.role === 'nhan_ban' && g().copy?.by === p.id && !room.players.get(g().copy.of).alive);
        if (!legal) note(`đổi vai sai: ${o.role} thành ${p.role}`, seed);
      }
    });
    prev = all.map(p => ({ role: p.role, alive: p.alive }));
    if (g().lovers) { const [a, b] = g().lovers.map(id => room.players.get(id)); if (a.alive !== b.alive) note('cặp đôi còn lại một người', seed); }
    const live = all.filter(p => p.alive), w = live.filter(p => WOLVES.includes(p.role)).length;
    const evil = live.filter(p => ROLES[p.role].team === 'soi').length, third = live.some(p => ROLES[p.role].team === 'rieng');
    const v = live.filter(q => q.role === 'ma_ca_rong').length;
    const wolfWin = w > 0 && !third && evil >= live.length - evil;
    if (['day', 'vote'].includes(room.phase) && live.length && ((!w && !v && !g().turning) || wolfWin || (v && !w && v >= live.length - v))) note('đủ điều kiện thắng nhưng ván chưa dừng', seed);
    if (room.phase === 'ended') {
      if (room.winner === 'dan' && (w || !live.length || g().turning)) note('Dân thắng sai', seed);
      if ((room.winner === 'soi' || room.winner === 'soi_don') && !wolfWin) note('Sói thắng sai', seed);
    }
  };
  for (let i = 0; i < 4000 && room.phase !== 'ended'; i++) {
    seen.add(room.phase + ':' + (g().step || ''));
    // thao tác phá rối từ người không có lượt không được làm đổi trạng thái
    const intruder = room.players.get(pick(all));
    if (!me[intruder.id]?.turn) {
      const snap = () => JSON.stringify([all.map(p => [p.role, p.alive]), g().guard, g().poison, g().saved, g().lovers, g().muted]);
      const before = snap(); game.act(intruder.id, { type: ['poison', 'save', 'ring'][rnd(3)], target: pick(), target2: pick() });
      if (before !== snap()) note('người không có lượt vẫn hành động được', seed);
    }
    if (room.phase === 'judge') for (const t of [...g().accused]) for (const p of all) { if (rnd(4) && room.phase === 'judge') game.judge(p.id, t, rnd(3) === 0); }
    if (room.phase === 'vote') for (const p of all.filter(p => p.alive)) { if (rnd(5) && room.phase === 'vote') game.vote(p.id, pick()); }
    else for (const p of all) {
      const m = me[p.id]; if (!m?.turn || !rnd(6)) continue;
      const dead = all.filter(q => !q.alive);
      const type = g().step === 'phu_thuy' ? ['save', 'poison', 'skip'][rnd(3)] : g().step === 'gay_roi' ? ['ring', 'skip'][rnd(2)] : undefined;
      const target = type === 'save' ? m.victims[0] : g().step === 'ba_dong' ? pick(dead) : pick();
      game.act(p.id, { type, target, target2: pick(), targets: g().step === 'soi' ? [pick(), pick(), pick()].slice(0, m.bites) : undefined });
      check();
    }
    check();
    if (room.phase !== 'ended' && !tick()) { note('kẹt: không còn đồng hồ nào ở pha ' + room.phase, seed); break; }
    check();
  }
  if (room.phase !== 'ended') note('ván không kết thúc', seed); else wins[room.winner] = (wins[room.winner] || 0) + 1;
}
const N = Number(process.argv[2]) || 500, first = Number(process.argv[3]) || 1;
for (let seed = first; seed < first + N; seed++) try { play(seed); } catch (e) { note('ngoại lệ: ' + e.message, seed); }
console.log(`\n${N} ván, thắng:`, wins);
for (const [m, b] of bugs) console.log(`LỖI ${m}: ${b.n} lần, seed đầu tiên ${b.seed}`);
console.log(`${failed} kịch bản lỗi, ${bugs.size} loại lỗi ngẫu nhiên, ${seen.size} pha/bước đã đi qua`);
process.exit(failed || bugs.size ? 1 : 0);
