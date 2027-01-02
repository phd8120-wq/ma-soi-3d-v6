import { randomInt } from 'node:crypto';
import { ROLES, WOLVES, fillVillagers } from '../../shared/roles.js';

const encodeState = value => {
  if (value instanceof Map) return { __gameType: 'Map', value: [...value].map(([k, v]) => [encodeState(k), encodeState(v)]) };
  if (value instanceof Set) return { __gameType: 'Set', value: [...value].map(encodeState) };
  if (Array.isArray(value)) return value.map(encodeState);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).filter(([, v]) => typeof v !== 'function').map(([k, v]) => [k, encodeState(v)]));
  return value;
};
const decodeState = value => {
  if (Array.isArray(value)) return value.map(decodeState);
  if (value && typeof value === 'object' && value.__gameType === 'Map') return new Map(value.value.map(([k, v]) => [decodeState(k), decodeState(v)]));
  if (value && typeof value === 'object' && value.__gameType === 'Set') return new Set(value.value.map(decodeState));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, decodeState(v)]));
  return value;
};
const isWolf = r => WOLVES.includes(r);
const MIN = Number(process.env.MIN_PLAYERS) || 8;
const FIRST = ['con_do', 'cupid', 'nhan_ban', 'phan_boi'];
const STEPS = [...FIRST, 'bao_ve', 'muc_su', 'ba_gia', 'xui_giuc', 'tho_san', 'soi', 'ma_ca_rong', 'hao_quang', 'phu_thuy', 'tien_tri', 'tham_tu', 'phap_su_soi', 'ba_dong', 'phap_su_cam', 'gay_roi', 'thoi_sao', 'giao_chu'];

export function createGame(io, room, rnd = randomInt, restoredState = null) {
  let g = {};
  const all = () => [...room.players.values()];
  const get = id => room.players.get(id);
  const living = () => all().filter(p => p.alive);
  const actors = () => living().filter(p => room.phase === 'night' && (g.step === 'soi' ? isWolf(p.role) : p.role === g.step && !(g.powerless && ROLES[p.role].team === 'dan') && !(g.step === 'gay_roi' && p.used.bell) && !(g.step === 'tham_tu' && p.used.pi) && !(g.step === 'muc_su' && p.used.bless)));
  const maxBites = () => 1 + (g.bonus || 0) + (g.alpha ? 1 : 0);
  const sync = (includePrivate = true) => {
    io.to(room.code).emit('room:state', {
      code: room.code, hostId: room.hostId, phase: room.phase, step: g.step, day: room.day, winner: room.winner,
      msLeft: Math.max(0, room.endsAt - Date.now()), config: room.config, lynched: g.lynched, board: g.board, exile: room.phase === 'night' ? null : g.exile, extra: room.phase === 'ended' && room.winner === 'dan' && g.hood?.every(i => !get(i)?.alive) ? 'Du Côn cũng thắng' : null, muted: room.phase === 'night' ? null : g.muted, double: g.double,
      accused: ['chosen', 'defense', 'judge', 'verdict'].includes(room.phase) ? g.accused : [],
      judged: room.phase === 'judge' ? Object.fromEntries([...g.judge].map(([k, v]) => [k, Object.fromEntries(v)])) : {},
      votes: room.phase === 'vote' ? Object.fromEntries(room.votes) : {},
      players: all().map(p => ({ id: p.id, name: p.name, photo: p.photo, color: p.color, character: p.character || 'procedural', online: p.online, alive: p.alive,
        mod: p.role === 'quan_tro', mayor: p.alive && p.role === 'thi_truong', revealed: g.revealed?.has(p.id),
        role: room.phase === 'ended' || g.revealed?.has(p.id) || (!p.alive && room.config.reveal) ? p.role : undefined }))
    });
    if (includePrivate) all().filter(p => p.online && p.sid).forEach(sendPrivate);
    room.onChange?.();
  };
  function sendPrivate(p) {
    if (!p.role) return;
    const turn = actors().includes(p) || (room.phase === 'hunter' && g.hunter === p.id);
    io.to(p.sid).emit('game:me', { id: p.id, role: p.role === 'say_ruou' ? 'dan_lang' : p.role, turn,
      note: p.role === 'quan_tro' ? all().map(q => `${q.name}: ${ROLES[q.role].name}`).join(' | ') : p.note,
      masons: p.role === 'tam_diem' ? all().filter(q => q.role === 'tam_diem').map(q => q.id) : [],
      wounded: p.role === 'luc_si' && g.doom.includes(p.id),
      hood: p.role === 'con_do' ? g.hood : null, used: p.used, blocked: turn && p.role === 'bao_ve' ? g.lastGuard : p.role === 'ba_gia' ? g.lastHag : null,
      victims: turn && p.role === 'phu_thuy' ? g.victims : [], bites: isWolf(p.role) ? maxBites() : 1,
      notes: p.role === 'thoi_sao' || g.charmed.has(p.id) ? [...g.charmed] : [],
      cult: p.role === 'giao_chu' || g.cult.has(p.id) ? [...g.cult] : [],
      mates: p.role === 'ma_ca_rong' ? all().filter(q => q.role === p.role).map(q => q.id) : isWolf(p.role) || p.role === 'phan_boi' ? all().filter(q => isWolf(q.role)).map(q => q.id) : [],
      lover: g.lovers?.includes(p.id) ? g.lovers.find(i => i !== p.id) : null,
      // chỉ gửi cho đúng người được xem
      hearts: p.role === 'cupid' ? g.lovers ?? [] : g.lovers?.includes(p.id) ? g.lovers.filter(i => i !== p.id) : [],
      pin: p.role === 'tho_san' ? g.pins.get(p.id) : null });
  }
  const dark = () => all().filter(p => isWolf(p.role) || p.role === 'phan_boi'); // được xem việc của bầy Sói
  const fx = (to, kind, from, target, extra) =>
    new Set([...to, ...all().filter(q => q.role === 'quan_tro')]).forEach(p => io.to(p.sid).emit('game:fx', { kind, from, to: target, ...extra }));
  function phase(name, sec, next) {
    clearTimeout(room.timer);
    room.phase = name; g.next = next; g.timerKey = next?.name || null; room.endsAt = Date.now() + sec * 1000;
    if (next) room.timer = setTimeout(next, sec * 1000);
    sync();
  }

  function night() {
    room.day++;
    const apprentice = living().find(p => p.role === 'tien_tri_tap_su');
    if (apprentice && all().some(p => p.role === 'tien_tri' && !p.alive) && !living().some(p => p.role === 'tien_tri')) apprentice.role = 'tien_tri';
    const turned = get(g.turning); g.turning = null;
    if (turned?.alive) { turned.role = 'soi'; fx(dark(), 'turn', turned.id, turned.id); }
    g.bonus = g.cub ? 1 : 0; g.cub = false;
    g.lastHag = g.exile;
    if (room.day === 3) all().filter(p => p.alive && p.role === 'say_ruou' && p.secret).forEach(p => { p.role = p.secret; fx([p], 'sober', p.id, p.id); p.note = `Bạn đã tỉnh rượu: ${ROLES[p.role].name}`; });
    g.lastGuard = g.guard ?? null; // chỉ cấm người được bảo vệ đúng đêm trước
    Object.assign(g, { queue: STEPS.filter(s => (!FIRST.includes(s) || room.day === 1) &&
      all().some(p => s === 'soi' ? !g.sick && isWolf(p.role) : p.role === s)),
      picks: new Map(), alpha: false, vamp: null, curse: null, rebel: null, exile: null, victims: [], guard: null, saved: null, poison: null, muted: null, lynched: null });
    if (g.sick) living().filter(p => isWolf(p.role)).forEach(p => fx(dark(), 'sick', p.id, p.id));
    g.sick = false;
    if (room.day === 1) { const m = living().filter(p => p.role === 'tam_diem'); m.forEach(a => m.forEach(b => a !== b && fx(m, 'mason', a.id, b.id))); }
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
      const pack = actors();
      if (g.victims.length) for (let i = 0; i < Math.max(pack.length, g.victims.length); i++)
        fx(dark(), 'wolf', pack[i % pack.length].id, g.victims[i % g.victims.length]);
      g.done = true; g.next = nextStep; g.timerKey = 'nextStep'; clearTimeout(room.timer); room.endsAt = Date.now() + 5000; room.timer = setTimeout(nextStep, 5000); room.onChange?.();
    } else nextStep();
  }
  const finish = (ms = 4500) => { g.done = true; g.next = nextStep; g.timerKey = 'nextStep'; clearTimeout(room.timer); room.endsAt = Date.now() + ms; room.timer = setTimeout(nextStep, ms); sync(); };

  function act(id, a = {}) {
    const me = get(id), t = get(a.target), t2 = get(a.target2);
    if (!me) return;
    if (me.role === 'quan_tro') { // Quản Trò: tạm dừng đồng hồ hoặc chuyển bước
      if (a.type === 'pause' && g.next) { clearTimeout(room.timer); room.endsAt = Date.now(); sync(); }
      else if (a.type === 'next' && g.next) { const next = g.next; g.next = null; clearTimeout(room.timer); next(); }
      return;
    }
    if (room.phase === 'hunter') {
      if (id !== g.hunter || !t?.alive) return;
      fx(all(), 'shoot', id, t.id); kill(t.id);
      g.next = finishHunter; g.timerKey = 'finishHunter'; clearTimeout(room.timer); room.endsAt = Date.now() + 3500; room.timer = setTimeout(g.next, 3500); room.onChange?.(); return;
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
      if (a.type === 'alpha') {
        if (me.role !== 'soi_trum' || me.used.alpha) return;
        me.used.alpha = g.alpha = true; fx(dark(), 'alpha', id, id); return sync();
      }
      const ts = [...new Set(a.targets || [a.target])].filter(i => get(i)?.alive && !isWolf(get(i).role)).slice(0, maxBites());
      if (!ts.length) return;
      g.picks.set(id, ts);
      if (g.picks.size >= actors().length) endStep(); else sync();
      return;
    }
    if (s === 'gay_roi') {
      if (a.type === 'ring') { me.used.bell = g.double = true; fx([me], 'bell', id, id); } else if (a.type !== 'skip') return;
      return finish();
    }
    if (s === 'ba_dong') { if (!t || t.alive) return; fx([me], 'seer', id, t.id, { evil: isWolf(t.role) }); return finish(); }
    if (['tho_san', 'muc_su'].includes(s) && a.type === 'skip') return finish();
    if (!t?.alive || s === 'phan_boi') return;
    if (s === 'hao_quang') { me.note = `${t.name}: ${['dan_lang', 'soi'].includes(t.role) ? 'hào quang trắng mờ, không có chức năng' : 'hào quang tím, có chức năng'}`; fx([me], 'aura', id, t.id, { special: !['dan_lang', 'soi'].includes(t.role) }); sync(); }
    if (s === 'muc_su') { fx([me], 'bless', id, t.id, { bad: isWolf(t.role) }); me.used.bless = true; if (isWolf(t.role)) g.curse = id; else t.blessed = true; }
    if (s === 'ba_gia') { if (t.id === g.lastHag) return; g.exile = t.id; fx([me], 'hag', id, t.id); }
    if (s === 'xui_giuc') { g.rebel = t.id; fx([me], 'incite', id, t.id); }
    if (s === 'ma_ca_rong') { if (t.role === s) return; g.vamp = t.id; actors().forEach(v => fx(actors(), 'drain', v.id, t.id)); }
    if (s === 'con_do') { if (!t2?.alive || t2 === t || t === me || t2 === me) return; g.hood = [t.id, t2.id]; fx([me], 'sling', id, t.id, { to2: t2.id }); }
    if (s === 'tho_san') { if (t === me) return; g.pins.set(id, t.id); fx([me], 'shoot', id, t.id); }
    if (s === 'nhan_ban') { if (t === me) return; g.copy = { by: id, of: t.id }; fx([me], 'mirror', id, t.id); }
    if (s === 'tham_tu') {
      const list = all(), i = list.indexOf(t), l = list[(i + list.length - 1) % list.length], r = list[(i + 1) % list.length];
      fx([me], 'pi', id, t.id, { to2: l.id, to3: r.id, evil: [t, l, r].some(x => isWolf(x.role)) });
    }
    if (s === 'tham_tu') { const list = all(), i = list.indexOf(t); if ([-1, 0, 1].some(d => isWolf(list[(i + d + list.length) % list.length].role))) me.used.pi = true; }
    if (s === 'phap_su_soi') fx([me], 'sorc', id, t.id, { evil: t.role === 'tien_tri' });
    if (s === 'giao_chu') { g.cult.add(t.id); fx([me], 'cult', id, t.id); }
    if (s === 'cupid') { if (!t2?.alive || t2 === t) return; g.lovers = [t.id, t2.id]; fx([me], 'cupid', id, t.id, { to2: t2.id }); }
    if (s === 'bao_ve') { if (t.id === g.lastGuard) return; g.guard = t.id; fx([me], 'guard', id, t.id); }
    if (s === 'tien_tri') fx([me], 'seer', id, t.id, { evil: (isWolf(t.role) && t.role !== 'soi_trum') || ['lai_soi', 'ma_ca_rong'].includes(t.role), orb: true });
    if (s === 'phap_su_cam') { g.muted = t.id; fx([me], 'mute', id, t.id); }
    if (s === 'thoi_sao') { [t, t2].forEach(x => x && x !== me && g.charmed.add(x.id)); fx([me], 'pipe', id, t.id, { to2: t2?.id }); }
    finish(s === 'thoi_sao' ? 8000 : 4500);
  }

  function kill(id) {
    const p = get(id);
    if (!p?.alive) return;
    p.alive = false;
    if (p.role === 'tho_san' && !g.powerless) {
      const pin = g.pins.get(id);
      if (get(pin)?.alive) { fx(all(), 'shoot', id, pin); kill(pin); } else g.hunters.push(id);
    }
    if (p.role === 'soi_con') { g.cub = true; living().filter(q => isWolf(q.role)).forEach(q => fx(dark(), 'soul', id, q.id)); }
    // Nhân Bản chết cùng lúc vì là người yêu của mục tiêu thì không kế thừa
    const twin = g.copy?.of === id && !(g.lovers?.includes(id) && g.lovers.includes(g.copy.by)) && get(g.copy.by);
    if (twin?.alive) { twin.role = p.role; twin.secret = p.secret; fx([twin], 'inherit', twin.id, twin.id); }
    if (g.lovers?.includes(id)) g.lovers.forEach(i => kill(i));
  }
  function winner() {
    const a = living(), w = a.filter(p => isWolf(p.role)).length;
    if (!a.length) return 'hoa';
    const v = a.filter(p => p.role === 'ma_ca_rong').length;
    if (v && !w && v >= a.length - v) return 'ma_ca_rong';
    if (a.length === 2 && g.lovers && a.every(p => g.lovers.includes(p.id)) && isWolf(a[0].role) !== isWolf(a[1].role)) return 'cap_doi';
    if (a.some(p => p.role === 'giao_chu') && a.every(p => p.role === 'giao_chu' || g.cult.has(p.id))) return 'giao_chu';
    if (a.some(p => p.role === 'thoi_sao') && a.every(p => p.role === 'thoi_sao' || g.charmed.has(p.id))) return 'thoi_sao';
    if (!w) return v || get(g.turning)?.alive ? null : 'dan'; // còn Sói Nguyền chờ hóa sói
    if (v) return null;
    const evil = a.filter(p => ROLES[p.role].team === 'soi').length;
    if (a.some(p => ROLES[p.role].team === 'rieng') || evil < a.length - evil) return null;
    return evil === 1 && a.some(p => p.role === 'soi_don') ? 'soi_don' : 'soi';
  }
  const end = w => { room.winner = w; g.step = null; phase('ended', 0); };
  function settle(next) {
    g.afterKey = next === night ? 'night' : next === dusk ? 'dusk' : 'day';
    if (g.hunters.length) {
      g.hunter = g.hunters.shift(); g.step = null;
      return phase('hunter', 20, finishHunter);
    }
    const w = winner();
    w ? end(w) : next();
  }
  function finishHunter() { g.hunter = null; settle(g.afterKey === 'night' ? night : g.afterKey === 'dusk' ? dusk : enterDay); }
  function enterDay() { g.step = null; phase('day', room.config.times.discuss, voting); }
  function dawn() {
    const bless = v => { const b = v?.blessed; if (b) v.blessed = false; return b; };
    for (const id of g.victims) {
      const v = get(id);
      if (!v || id === g.guard || id === g.saved || v.role === 'ma_ca_rong' || bless(v)) continue;
      if (v.role === 'soi_nguyen') g.turning = id;
      else if (v.role === 'gia_lang' && !v.used.elder) v.used.elder = true;
      else if (v.role === 'luc_si') { g.doom.push(id); v.note = 'Bạn bị thương, sẽ gục vào tối nay'; }
      else { if (v.role === 'con_benh') { g.sick = true; fx([...dark(), v], 'germ', id, id); } kill(id); }
    }
    if (g.poison && !bless(get(g.poison))) kill(g.poison);
    if (g.vamp && g.vamp !== g.guard && !bless(get(g.vamp))) g.doom.push(g.vamp);
    if (g.curse) kill(g.curse);
    if (room.day === 1) all().filter(p => p.role === 'hon_ma').forEach(p => kill(p.id));
    settle(enterDay);
  }
  const voting = () => { room.votes.clear(); phase('vote', room.config.times.vote, tallyVotes); };
  function tallyVotes() {
    living().filter(p => p.role === 'ngo' && !g.powerless && !room.votes.has(p.id) && p.id !== g.muted && p.id !== g.exile).forEach(p => {
      const others = living().filter(q => q !== p); room.votes.set(p.id, others[rnd(others.length)].id);
    });
    const tally = {};
    for (const [v, t] of room.votes) tally[t] = (tally[t] || 0) + (get(v).role === 'thi_truong' && !g.powerless ? 2 : 1);
    const sorted = Object.entries(tally).sort((x, y) => y[1] - x[1]), k = g.double ? 2 : 1;
    g.accused = sorted.slice(0, k).filter(e => e[1] > (sorted[k]?.[1] ?? 0)).map(e => e[0]); g.double = false;
    g.judge = new Map(g.accused.map(id => [id, new Map()]));
    if (!g.accused.length) return execute();
    phase('chosen', 2, beginDefense);
  }
  function beginDefense() {
    phase('defense', room.config.times.defense || 15, beginJudge);
  }
  function beginJudge() {
    phase('judge', room.config.times.judge || 10, execute);
  }
  function judge(id, target, live) {
    const me = get(id), box = g.judge?.get(target);
    if (room.phase !== 'judge' || !me?.alive || !box || g.muted === id || g.exile === id) return;
    box.set(id, !!live && !(me.role === 'ngo' && !g.powerless && id !== target)); sync(false);
    const voters = living().filter(p => p.online && p.id !== g.muted && p.id !== g.exile);
    if ([...g.judge.values()].every(b => voters.every(p => b.has(p.id)))) execute();
  }
  function execute() {
    for (const [target, box] of g.judge) // Kẻ Ngố luôn treo cổ người khác
      living().filter(p => p.role === 'ngo' && !g.powerless && p.id !== target && p.id !== g.muted && p.id !== g.exile).forEach(p => box.set(p.id, false));
    for (const box of g.judge.values()) {
      living().filter(p => p.role === 'hoa_binh' && p.id !== g.muted && p.id !== g.exile).forEach(p => box.set(p.id, true));
      const r = get(g.rebel);
      if (r?.alive && r.id !== g.muted && r.id !== g.exile) { let sum = 0; for (const [v, live] of box) if (v !== r.id) sum += live ? 1 : -1; box.set(r.id, sum < 0); }
    }
    g.lynched = g.accused.filter(target => {
      let score = 0;
      for (const [v, live] of g.judge.get(target)) score += (live ? -1 : 1) * (get(v).role === 'thi_truong' && !g.powerless ? 2 : 1);
      return score > 0;
    });
    phase('verdict', 5, resolveVerdict);
  }
  function resolveVerdict() {
      for (const id of g.lynched) {
        const out = get(id);
        if (!out?.alive) continue;
        if (out.role === 'hoang_tu' && !out.used.prince && !g.powerless) { out.used.prince = true; g.revealed.add(id); continue; }
        if (out.role === 'chan_doi') { kill(id); return end('chan_doi'); }
        if (out.role === 'gia_lang') g.powerless = true;
        kill(id);
      }
      settle(dusk);
  }
  function dusk() { g.doom.splice(0).forEach(kill); settle(night); }
  function vote(id, target) {
    if ((id === target && get(id)?.role === 'ngo' && !g.powerless) || g.muted === id || g.exile === id || g.exile === target || room.phase !== 'vote' || !get(id)?.alive || !get(target)?.alive) return;
    room.votes.set(id, target); sync(false);
    if (room.votes.size >= living().filter(p => p.online && p.id !== g.muted && p.id !== g.exile).length) tallyVotes();
  }
  function chat(id, text) {
    const me = get(id); text = String(text || '').trim().slice(0, 200);
    if (!me || !text) return;
    if (!['lobby', 'ended'].includes(room.phase)) {
      if (me.role === 'quan_tro') return;
      if (me.role === 'hon_ma' && !me.alive) {
        if (room.phase !== 'night' && g.boardDay !== room.day) { g.boardDay = room.day; g.board += [...text][0].toUpperCase(); sync(); }
        return;
      }
    }
    if (room.phase === 'night' && me.alive && isWolf(me.role))
      return all().filter(p => isWolf(p.role)).forEach(p => io.to(p.sid).emit('chat', { id, name: me.name, text, wolf: true }));
    const ghost = !me.alive && !['lobby', 'ended'].includes(room.phase);
    const medium = room.phase === 'night' && me.alive && me.role === 'ba_dong' && !g.powerless;
    if (room.phase === 'defense' && !g.accused?.includes(id)) return;
    if (!ghost && !medium && (room.phase === 'night' || g.muted === id)) return;
    all().filter(p => !(ghost || medium) || !p.alive || p === me || (room.phase === 'night' && p.role === 'ba_dong'))
      .forEach(p => io.to(p.sid).emit('chat', { id, name: me.name, text, ghost }));
  }
  function start(fixed) {
    const list = all(), n = list.length, cfg = fillVillagers(room.config.roles, n);
    const deck = Object.entries(cfg).flatMap(([k, v]) => Array(v).fill(k)), wolves = deck.filter(isWolf).length, evil = deck.filter(r => ROLES[r].team === 'soi').length;
    if (!fixed && n < MIN) return `Cần ít nhất ${MIN} người`;
    if (!fixed && cfg.dan_lang > 15) return 'Tối đa 15 Dân Làng, hãy bổ sung lá chức năng khác';
    if (!fixed && deck.length > n) return 'Tổng số lá đang nhiều hơn số người';
    if (!fixed && deck.length < n) return `Bộ bài còn thiếu ${n - deck.length} lá chức năng`;
    if (!fixed && (!wolves || evil * 2 >= n - deck.filter(r => r === 'quan_tro').length)) return 'Cần ít nhất 1 Sói và Sói phải ít hơn một nửa';
    for (let i = n - 1; i > 0; i--) { const j = rnd(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    if (fixed) deck.splice(0, deck.length, ...fixed);
    list.forEach((p, i) => { p.role = deck[i]; p.used = {}; p.alive = p.role !== 'quan_tro'; p.blessed = false; p.note = '';
      if (p.role === 'say_ruou') p.secret = ['tien_tri', 'bao_ve', 'phu_thuy', 'tho_san'].find(r => !deck.includes(r)) || 'dan_lang'; });
    g = { lovers: null, lastGuard: null, charmed: new Set(), cult: new Set(), revealed: new Set(), hunters: [], doom: [], board: '', sick: false, pins: new Map() };
    room.day = 0; room.winner = null; night();
  }

  function snapshot() { return encodeState(g); }
  function restore(saved) {
    g = decodeState(saved || {});
    const fallback = {
      night: 'endStep', day: 'voting', vote: 'tallyVotes', chosen: 'beginDefense',
      defense: 'beginJudge', judge: 'execute', verdict: 'resolveVerdict', hunter: 'finishHunter'
    };
    const callbacks = { endStep, nextStep, finishHunter, voting, tallyVotes, beginDefense, beginJudge, execute, resolveVerdict };
    const key = g.timerKey || fallback[room.phase];
    const next = callbacks[key];
    g.next = next || null;
    if (next && room.phase !== 'ended') {
      const remaining = Math.max(0, (room.endsAt || Date.now()) - Date.now());
      room.timer = setTimeout(next, remaining);
    }
  }
  if (restoredState) restore(restoredState);
  return { sync, sendPrivate, start, vote, judge, act, chat, peek: () => g, snapshot };
}
