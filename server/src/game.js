import { randomInt } from 'node:crypto';
import { ROLES, WOLVES, fillVillagers } from '../../shared/roles.js';
const isWolf = r => WOLVES.includes(r);
const MIN = Number(process.env.MIN_PLAYERS) || 8;
const FIRST = ['cupid', 'nhan_ban', 'phan_boi'];
const STEPS = [...FIRST, 'bao_ve', 'soi', 'phu_thuy', 'tien_tri', 'tham_tu', 'phap_su_soi', 'ba_dong', 'phap_su_cam', 'gay_roi', 'thoi_sao', 'giao_chu'];

export function createGame(io, room, rnd = randomInt) {
  let g = {};
  const all = () => [...room.players.values()];
  const get = id => room.players.get(id);
  const living = () => all().filter(p => p.alive);
  const actors = () => living().filter(p => room.phase === 'night' && (g.step === 'soi' ? isWolf(p.role) : p.role === g.step && !(g.powerless && ROLES[p.role].team === 'dan') && !(g.step === 'gay_roi' && p.used.bell)));
  const maxBites = () => 1 + (g.bonus || 0) + (living().some(p => p.role === 'soi_trum' && !p.used.alpha) ? 1 : 0);
  const sync = () => {
    io.to(room.code).emit('room:state', {
      code: room.code, hostId: room.hostId, phase: room.phase, step: g.step, day: room.day, winner: room.winner,
      msLeft: Math.max(0, room.endsAt - Date.now()), config: room.config, lynched: g.lynched, muted: g.muted, double: g.double,
      accused: room.phase === 'judge' ? g.accused : [],
      judged: room.phase === 'judge' ? Object.fromEntries([...g.judge].map(([k, v]) => [k, Object.fromEntries(v)])) : {},
      votes: room.phase === 'vote' ? Object.fromEntries(room.votes) : {},
      players: all().map(p => ({ id: p.id, name: p.name, photo: p.photo, online: p.online, alive: p.alive,
        mayor: p.alive && p.role === 'thi_truong', revealed: g.revealed?.has(p.id),
        role: room.phase === 'ended' || g.revealed?.has(p.id) || (!p.alive && room.config.reveal) ? p.role : undefined }))
    });
    all().forEach(sendPrivate);
  };
  function sendPrivate(p) {
    if (!p.role) return;
    const turn = actors().includes(p) || (room.phase === 'hunter' && g.hunter === p.id);
    io.to(p.sid).emit('game:me', { id: p.id, role: p.role, turn, used: p.used, blocked: turn && p.role === 'bao_ve' ? g.lastGuard : null,
      victims: turn && p.role === 'phu_thuy' ? g.victims : [], bites: maxBites(),
      mates: isWolf(p.role) || p.role === 'phan_boi' ? all().filter(q => isWolf(q.role)).map(q => q.id) : [],
      lover: g.lovers?.includes(p.id) ? g.lovers.find(i => i !== p.id) : null });
  }
  const fx = (to, kind, from, target, extra) =>
    to.forEach(p => io.to(p.sid).emit('game:fx', { kind, from, to: target, ...extra }));
  function phase(name, sec, next) {
    clearTimeout(room.timer);
    room.phase = name; room.endsAt = Date.now() + sec * 1000;
    if (next) room.timer = setTimeout(next, sec * 1000);
    sync();
  }

  function night() {
    room.day++;
    const apprentice = living().find(p => p.role === 'tien_tri_tap_su');
    if (apprentice && all().some(p => p.role === 'tien_tri' && !p.alive) && !living().some(p => p.role === 'tien_tri')) apprentice.role = 'tien_tri';
    const turned = get(g.turning); g.turning = null;
    if (turned?.alive) { turned.role = 'soi'; fx(living().filter(p => isWolf(p.role)), 'turn', turned.id, turned.id); }
    g.bonus = g.cub ? 1 : 0; g.cub = false;
    g.lastGuard = g.guard ?? null; // chỉ cấm người được bảo vệ đúng đêm trước
    Object.assign(g, { queue: STEPS.filter(s => (!FIRST.includes(s) || room.day === 1) &&
      all().some(p => s === 'soi' ? isWolf(p.role) : p.role === s)),
      picks: new Map(), victims: [], guard: null, saved: null, poison: null, muted: null, lynched: null });
    nextStep();
  }
  function nextStep() {
    g.step = g.queue.shift(); g.done = false;
    if (!g.step) return dawn();
    room.phase = 'night';
    // vai đã chết vẫn chờ vài giây để không lộ thông tin
    phase('night', g.step === 'phan_boi' ? 8 : actors().length ? room.config.times.night : 5 + rnd(6), endStep);
  }
  function endStep() {
    if (g.step === 'soi') {
      const lists = [...g.picks.values()], tally = {};
      lists.flat().forEach(t => tally[t] = (tally[t] || 0) + 1);
      g.victims = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, Math.max(0, ...lists.map(l => l.length))).map(e => e[0]);
      if (g.victims.length > 1 + g.bonus) living().filter(p => p.role === 'soi_trum').forEach(p => p.used.alpha = true);
      const pack = actors();
      if (g.victims.length) for (let i = 0; i < Math.max(pack.length, g.victims.length); i++)
        fx(pack, 'wolf', pack[i % pack.length].id, g.victims[i % g.victims.length]);
      g.done = true; clearTimeout(room.timer); room.timer = setTimeout(nextStep, 5000);
    } else nextStep();
  }
  const finish = () => { g.done = true; clearTimeout(room.timer); room.timer = setTimeout(nextStep, 4500); };

  function act(id, a = {}) {
    const me = get(id), t = get(a.target), t2 = get(a.target2);
    if (!me) return;
    if (room.phase === 'hunter') {
      if (id !== g.hunter || !t?.alive) return;
      g.hunter = null; fx(all(), 'shoot', id, t.id); kill(t.id);
      clearTimeout(room.timer); room.timer = setTimeout(() => settle(g.after), 3500); return;
    }
    if (g.done || !actors().includes(me)) return;
    const s = g.step;
    if (s === 'phu_thuy') {
      if (a.type === 'save' && g.victims.includes(a.target) && !me.used.save) { me.used.save = true; g.saved = a.target; fx([me], 'save', id, a.target); }
      else if (a.type === 'poison' && t?.alive && !me.used.poison) { me.used.poison = true; g.poison = t.id; fx([me], 'poison', id, t.id); }
      else if (a.type !== 'skip') return;
      if (a.type === 'skip' || (me.used.save && me.used.poison)) finish(); else sync();
      return;
    }
    if (s === 'soi') {
      const ts = [...new Set(a.targets || [a.target])].filter(i => get(i)?.alive && !isWolf(get(i).role)).slice(0, maxBites());
      if (!ts.length) return;
      g.picks.set(id, ts);
      if (g.picks.size >= actors().length) endStep();
      return;
    }
    if (s === 'gay_roi') {
      if (a.type === 'ring') { me.used.bell = g.double = true; fx([me], 'bell', id, id); } else if (a.type !== 'skip') return;
      return finish();
    }
    if (s === 'ba_dong') { if (!t || t.alive) return; fx([me], 'seer', id, t.id, { evil: isWolf(t.role) }); return finish(); }
    if (!t?.alive || s === 'phan_boi') return;
    if (s === 'nhan_ban') { if (t === me) return; g.copy = { by: id, of: t.id }; fx([me], 'charm', id, t.id); }
    if (s === 'tham_tu') {
      const list = all(), i = list.indexOf(t), l = list[(i + list.length - 1) % list.length], r = list[(i + 1) % list.length];
      fx([me], 'pi', id, t.id, { to2: l.id, to3: r.id, evil: [t, l, r].some(x => isWolf(x.role)) });
    }
    if (s === 'phap_su_soi') fx([me], 'seer', id, t.id, { evil: t.role === 'tien_tri' });
    if (s === 'giao_chu') { g.cult.add(t.id); fx([me], 'cult', id, t.id); }
    if (s === 'cupid') { if (!t2?.alive || t2 === t) return; g.lovers = [t.id, t2.id]; fx([me], 'cupid', id, t.id, { to2: t2.id }); }
    if (s === 'bao_ve') { if (t.id === g.lastGuard) return; g.guard = t.id; fx([me], 'guard', id, t.id); }
    if (s === 'tien_tri') fx([me], 'seer', id, t.id, { evil: isWolf(t.role) && t.role !== 'soi_trum' });
    if (s === 'phap_su_cam') { g.muted = t.id; fx([me], 'mute', id, t.id); }
    if (s === 'thoi_sao') { [t, t2].forEach(x => x && x !== me && g.charmed.add(x.id)); fx([me], 'charm', id, t.id, { to2: t2?.id }); }
    finish();
  }

  function kill(id) {
    const p = get(id);
    if (!p?.alive) return;
    p.alive = false;
    if (p.role === 'tho_san' && !g.powerless) g.hunters.push(id);
    if (p.role === 'soi_con') g.cub = true;
    // Nhân Bản chết cùng lúc vì là người yêu của mục tiêu thì không kế thừa
    const twin = g.copy?.of === id && !(g.lovers?.includes(id) && g.lovers.includes(g.copy.by)) && get(g.copy.by);
    if (twin?.alive) twin.role = p.role;
    if (g.lovers?.includes(id)) g.lovers.forEach(i => kill(i));
  }
  function winner() {
    const a = living(), w = a.filter(p => isWolf(p.role)).length;
    if (!a.length) return 'hoa';
    if (a.length === 2 && g.lovers && a.every(p => g.lovers.includes(p.id)) && isWolf(a[0].role) !== isWolf(a[1].role)) return 'cap_doi';
    if (a.some(p => p.role === 'giao_chu') && a.every(p => p.role === 'giao_chu' || g.cult.has(p.id))) return 'giao_chu';
    if (a.some(p => p.role === 'thoi_sao') && a.every(p => p.role === 'thoi_sao' || g.charmed.has(p.id))) return 'thoi_sao';
    if (!w) return get(g.turning)?.alive ? null : 'dan'; // còn Sói Nguyền chờ hóa sói
    const evil = a.filter(p => ROLES[p.role].team === 'soi').length;
    if (a.some(p => ROLES[p.role].team === 'rieng') || evil < a.length - evil) return null;
    return evil === 1 && a.some(p => p.role === 'soi_don') ? 'soi_don' : 'soi';
  }
  const end = w => { room.winner = w; g.step = null; phase('ended', 0); };
  function settle(next) {
    if (g.hunters.length) {
      g.hunter = g.hunters.shift(); g.after = next; g.step = null;
      return phase('hunter', 20, () => { g.hunter = null; settle(next); });
    }
    const w = winner();
    w ? end(w) : next();
  }
  function dawn() {
    for (const id of g.victims) {
      const v = get(id);
      if (!v || id === g.guard || id === g.saved) continue;
      if (v.role === 'soi_nguyen') g.turning = id;
      else if (v.role === 'gia_lang' && !v.used.elder) v.used.elder = true;
      else kill(id);
    }
    if (g.poison) kill(g.poison);
    settle(() => { g.step = null; phase('day', room.config.times.discuss, voting); });
  }
  const voting = () => { room.votes.clear(); phase('vote', room.config.times.vote, tallyVotes); };
  function tallyVotes() {
    living().filter(p => p.role === 'ngo' && !g.powerless && !room.votes.has(p.id)).forEach(p => {
      const others = living().filter(q => q !== p); room.votes.set(p.id, others[rnd(others.length)].id);
    });
    const tally = {};
    for (const [v, t] of room.votes) tally[t] = (tally[t] || 0) + (get(v).role === 'thi_truong' && !g.powerless ? 2 : 1);
    const sorted = Object.entries(tally).sort((x, y) => y[1] - x[1]), k = g.double ? 2 : 1;
    g.accused = sorted.slice(0, k).filter(e => e[1] > (sorted[k]?.[1] ?? 0)).map(e => e[0]); g.double = false;
    g.judge = new Map(g.accused.map(id => [id, new Map()]));
    if (!g.accused.length) return execute();
    phase('judge', room.config.times.vote, execute);
  }
  function judge(id, target, live) {
    const me = get(id), box = g.judge?.get(target);
    if (room.phase !== 'judge' || !me?.alive || !box) return;
    box.set(id, !!live && !(me.role === 'ngo' && !g.powerless && id !== target)); sync();
    const voters = living().filter(p => p.online);
    if ([...g.judge.values()].every(b => voters.every(p => b.has(p.id)))) execute();
  }
  function execute() {
    for (const [target, box] of g.judge) // Kẻ Ngố luôn treo cổ người khác
      living().filter(p => p.role === 'ngo' && !g.powerless && p.id !== target).forEach(p => box.set(p.id, false));
    g.lynched = g.accused.filter(target => {
      let score = 0;
      for (const [v, live] of g.judge.get(target)) score += (live ? -1 : 1) * (get(v).role === 'thi_truong' && !g.powerless ? 2 : 1);
      return score > 0;
    });
    phase('verdict', 5, () => {
      for (const id of g.lynched) {
        const out = get(id);
        if (!out?.alive) continue;
        if (out.role === 'hoang_tu' && !out.used.prince && !g.powerless) { out.used.prince = true; g.revealed.add(id); continue; }
        if (out.role === 'chan_doi') { kill(id); return end('chan_doi'); }
        if (out.role === 'gia_lang') g.powerless = true;
        kill(id);
      }
      settle(night);
    });
  }
  function vote(id, target) {
    if ((id === target && get(id)?.role === 'ngo' && !g.powerless) || room.phase !== 'vote' || !get(id)?.alive || !get(target)?.alive) return;
    room.votes.set(id, target); sync();
    if (room.votes.size >= living().filter(p => p.online).length) tallyVotes();
  }
  function chat(id, text) {
    const me = get(id); text = String(text || '').trim().slice(0, 200);
    if (!me || !text) return;
    const ghost = !me.alive && !['lobby', 'ended'].includes(room.phase);
    const medium = room.phase === 'night' && me.alive && me.role === 'ba_dong' && !g.powerless;
    if (!ghost && !medium && (room.phase === 'night' || g.muted === id)) return;
    all().filter(p => !(ghost || medium) || !p.alive || p === me || (room.phase === 'night' && p.role === 'ba_dong'))
      .forEach(p => io.to(p.sid).emit('chat', { name: me.name, text, ghost }));
  }
  function start(fixed) {
    const list = all(), n = list.length, cfg = fillVillagers(room.config.roles, n);
    const deck = Object.entries(cfg).flatMap(([k, v]) => Array(v).fill(k)), wolves = deck.filter(isWolf).length, evil = deck.filter(r => ROLES[r].team === 'soi').length;
    if (!fixed && n < MIN) return `Cần ít nhất ${MIN} người`;
    if (!fixed && deck.length !== n) return 'Số lá đặc biệt nhiều hơn số người';
    if (!fixed && (!wolves || evil * 2 >= n)) return 'Cần ít nhất 1 Sói và Sói phải ít hơn một nửa';
    for (let i = n - 1; i > 0; i--) { const j = rnd(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    if (fixed) deck.splice(0, deck.length, ...fixed);
    list.forEach((p, i) => { p.role = deck[i]; p.alive = true; p.used = {}; });
    g = { lovers: null, lastGuard: null, charmed: new Set(), cult: new Set(), revealed: new Set(), hunters: [] };
    room.day = 0; room.winner = null; night();
  }
  return { sync, sendPrivate, start, vote, judge, act, chat, peek: () => g };
}
