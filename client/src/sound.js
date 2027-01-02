// Mọi âm thanh đều tổng hợp bằng Web Audio API, không dùng file ngoài
const load = () => { try { return JSON.parse(localStorage.getItem('sound')); } catch { return null; } };
export const prefs = { mute: false, bgm: 0.5, sfx: 0.8, ...load() };
let ac, master, buses, noiseBuf, cur, mode = 'lobby';
const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; };
function apply() { if (!ac) return; master.gain.value = prefs.mute ? 0 : 1; buses.bgm.gain.value = prefs.bgm; buses.sfx.gain.value = prefs.sfx; }
export function setPref(k, v) { prefs[k] = v; apply(); try { localStorage.setItem('sound', JSON.stringify(prefs)); } catch {} }

export function unlock() {
  if (!ac) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
    ac = new AC();
    const comp = ac.createDynamicsCompressor(); comp.connect(ac.destination); master = gain(1, comp);
    buses = { bgm: gain(0, master), sfx: gain(0, master) };
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    apply();
  }
  if (ac.state === 'running') setMode(mode); else ac.resume()?.then(() => setMode(mode)).catch(() => {});
}
// trình duyệt chỉ cho phát sau thao tác của người dùng
['pointerup', 'touchend', 'click', 'keydown'].forEach(e => globalThis.addEventListener?.(e, unlock, true));
globalThis.document?.addEventListener('visibilitychange', () => ac && (document.hidden ? ac.suspend() : ac.resume()));

function env(out, t, dur, vol, attack) {
  const g = ac.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur); g.connect(out); return g;
}
function tone(out, t, f, dur, vol = 0.3, type = 'sine', to = f, attack = 0.01) {
  const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  o.connect(env(out, t, dur, vol, attack)); o.start(t); o.stop(t + dur + 0.05);
}
function noise(out, t, dur, vol, type, f, to = f, q = 1, attack = 0.005) {
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(); s.buffer = noiseBuf; s.loop = true; fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(to, t + dur);
  s.connect(fl); fl.connect(env(out, t, dur, vol, attack)); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function howl(out, t, pitch = 1) {
  const o = ac.createOscillator(), lp = ac.createBiquadFilter(), vib = ac.createOscillator(), depth = ac.createGain();
  o.type = 'sawtooth'; lp.type = 'lowpass'; lp.frequency.value = 900;
  o.frequency.setValueAtTime(260 * pitch, t);
  [[0.5, 620], [1.4, 560], [2.2, 320]].forEach(([d, f]) => o.frequency.exponentialRampToValueAtTime(f * pitch, t + d));
  vib.frequency.value = 6; depth.gain.value = 9; vib.connect(depth); depth.connect(o.frequency);
  o.connect(lp); lp.connect(env(out, t, 2.3, 0.3, 0.4));
  [o, vib].forEach(n => { n.start(t); n.stop(t + 2.4); });
}
const hz = n => 440 * 2 ** ((n - 69) / 12), many = n => [...Array(n).keys()];
const SFX = {
  wolfHowl(o, t) { howl(o, t); [2.3, 2.75].forEach(d => tone(o, t + d, 390, 0.35, 0.25, 'sine', 340, 0.08)); },
  roosterCrow(o, t) { [[0, 620, 880, 0.16], [0.2, 820, 830, 0.13], [0.36, 760, 1050, 0.18], [0.58, 1150, 640, 0.75]].forEach(([d, a, b, l]) => { tone(o, t + d, a, l, 0.16, 'sawtooth', b, 0.03); tone(o, t + d, a * 2, l, 0.06, 'square', b * 2, 0.03); }); },
  transformPop(o, t) { noise(o, t, 0.4, 0.35, 'bandpass', 400, 5000, 3, 0.2); tone(o, t + 0.35, 420, 0.18, 0.5, 'sine', 70); },
  step(o, t) { noise(o, t, 0.07, 0.18, 'lowpass', 500 + Math.random() * 300); },
  wolfBite(o, t) { many(12).forEach(i => tone(o, t + i * 0.05, 90 - i * 2, 0.07, 0.3, 'sawtooth', 70)); [0.45, 0.56, 0.67].forEach(d => noise(o, t + d, 0.11, 0.5, 'bandpass', 7000, 1500, 4)); },
  potion(o, t) { many(9).forEach(i => { const f = 300 + Math.random() * 500; tone(o, t + i * 0.06, f, 0.07, 0.2, 'sine', f * 2); }); noise(o, t + 0.6, 0.25, 0.4, 'highpass', 5000); [2637, 3520, 4186, 5274].forEach((f, i) => tone(o, t + 0.6 + i * 0.03, f, 0.35, 0.1)); },
  crystalChime(o, t) { [1047, 1319, 1568, 2093].forEach((f, i) => { tone(o, t + i * 0.09, f, 1.6, 0.14); tone(o, t + i * 0.09, f * 1.005, 1.6, 0.08); }); },
  shieldActivate(o, t) { [1, 2.76, 5.4].forEach(m => tone(o, t, 220 * m, 0.9, 0.14, 'square')); tone(o, t, 200, 0.6, 0.25, 'sine', 1400, 0.3); },
  gunshot(o, t) { noise(o, t, 0.3, 0.75, 'lowpass', 6000, 250); tone(o, t, 160, 0.22, 0.8, 'sine', 40, 0.003); },
  click(o, t) { tone(o, t, 950, 0.06, 0.35, 'triangle', 450, 0.003); },
  chosen(o, t) { tone(o, t, 55, 2.8, 0.6, 'sawtooth', 38, 0.3); [0, 0.9, 1.8].forEach(d => tone(o, t + d, 70, 0.3, 0.7, 'sine', 35)); noise(o, t, 2.6, 0.12, 'bandpass', 300, 2400, 6, 1); },
  gavel(o, t) { [0, 0.3].forEach(d => { noise(o, t + d, 0.1, 0.5, 'lowpass', 900); tone(o, t + d, 190, 0.2, 0.6, 'sine', 80); }); },
  fanfare(o, t) { [[0, 60], [0.18, 64], [0.36, 67], [0.54, 72], [0.95, 67], [1.15, 72]].forEach(([d, n], i) => [0, 7, 12].forEach(x => tone(o, t + d, hz(n + x), i === 5 ? 1.4 : 0.25, 0.09, 'sawtooth', hz(n + x), 0.04))); },
  wolfWin(o, t) { howl(o, t); howl(o, t + 0.6, 0.75); howl(o, t + 1.2, 1.19); tone(o, t, 55, 3.4, 0.35, 'sawtooth', 41, 0.5); }
};
const last = {};
export function play(name) {
  if (!ac || ac.state !== 'running' || prefs.mute || !SFX[name]) return;
  const t = ac.currentTime; if (t - (last[name] ?? -9) < 0.16) return; // tránh 30 nhân vật kêu chồng nhau
  last[name] = t; SFX[name](buses.sfx, t + 0.01);
}
export function drumRoll(sec) {
  if (!ac || ac.state !== 'running') return;
  const g = gain(1, buses.sfx), t = ac.currentTime, n = Math.floor(sec / 0.07);
  many(n).forEach(i => noise(g, t + i * 0.07, 0.08, 0.08 + 0.4 * (i / n) ** 2, 'lowpass', 350));
  tone(g, t + sec - 0.1, 110, 0.6, 0.7, 'sine', 50);
  return () => g.disconnect();
}

function wind(out, f, q, vol, src) {
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), lfo = ac.createOscillator(), depth = ac.createGain();
  s.buffer = noiseBuf; s.loop = true; fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q; lfo.frequency.value = 0.11; depth.gain.value = f * 0.45;
  lfo.connect(depth); depth.connect(fl.frequency); s.connect(fl); fl.connect(gain(vol, out)); s.start(); lfo.start(); src.push(s, lfo);
}
/* ---------- sảnh chờ kinh dị ---------- */
// tiếng vọng giữa rừng: đáp ứng xung tự tạo từ nhiễu tắt dần
let tail;
function echo(out) {
  if (!tail) {
    const n = ac.sampleRate * 3.5; tail = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
  }
  const v = ac.createConvolver(); v.buffer = tail; v.connect(gain(0.9, out)); return v;
}
// bao âm lượng theo các mốc [giây, mức]
function shape(out, t, points) {
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t);
  points.forEach(([d, v]) => g.gain.exponentialRampToValueAtTime(v, t + d));
  g.connect(out); return g;
}
function filter(out, type, f, q = 1) { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(out); return n; }
// một giọng trượt cao độ theo các mốc [giây, Hz], có rung
function voice(out, t, type, path, dur, rate, depth, ratio = 1) {
  const o = ac.createOscillator(), lfo = ac.createOscillator(), d = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(path[0][1] * ratio, t);
  path.slice(1).forEach(([s, f]) => o.frequency.exponentialRampToValueAtTime(f * ratio, t + s));
  lfo.frequency.value = rate; d.gain.value = depth; lfo.connect(d); d.connect(o.frequency);
  o.connect(out); [o, lfo].forEach(n => { n.start(t); n.stop(t + dur + 0.05); });
}
// sói hú kéo dài từ rất xa, hai con đáp nhau
function farHowl(o, rev, t, pitch) {
  const out = shape(filter(rev, 'lowpass', 900), t, [[1, 0.22], [3.2, 0.17], [4.8, 0.001]]);
  out.connect(gain(0.22, o));
  const path = [[0, 230], [0.9, 540], [1.8, 570], [3.1, 520], [4.6, 300]];
  voice(out, t, 'sawtooth', path, 4.8, 5.2, 7, pitch);
  voice(out, t + 0.04, 'triangle', path, 4.7, 4.6, 6, pitch * 1.006);
}
// tiếng thét đâu đó trong rừng: giọng run qua hai vùng cộng hưởng, kèm hơi gió rách
function scream(o, rev, t) {
  const pitch = 0.85 + Math.random() * 0.35;
  const out = shape(filter(rev, 'lowpass', 3600), t, [[0.09, 0.3], [0.8, 0.22], [1.7, 0.001]]);
  out.connect(gain(0.2, o));
  const throat = ac.createGain();
  throat.connect(filter(out, 'bandpass', 1050, 3)); throat.connect(filter(out, 'bandpass', 2700, 4));
  const path = [[0, 620], [0.16, 1240], [0.55, 1080], [0.9, 1170], [1.7, 520]];
  voice(throat, t, 'sawtooth', path, 1.7, 13, 55, pitch);
  voice(throat, t, 'square', path, 1.7, 17, 40, pitch * 1.015);
  noise(out, t, 1.5, 0.35, 'bandpass', 2400 * pitch, 1300, 2, 0.08);
}
// thình thịch: có bồi âm cao hơn để loa điện thoại vẫn nghe được
function heartbeat(o, t, v) {
  [[0, 1], [0.24, 0.7]].forEach(([d, k]) => {
    tone(o, t + d, 68, 0.24, 0.6 * v * k, 'sine', 38, 0.008);
    tone(o, t + d, 132, 0.15, 0.24 * v * k, 'triangle', 58, 0.006);
    noise(o, t + d, 0.09, 0.22 * v * k, 'lowpass', 220);
  });
}
// cơn gió rít qua kẽ lá
function gust(o, t) {
  const f = 700 + Math.random() * 700;
  noise(o, t, 3.4, 0.28, 'bandpass', f, f * 1.9, 16, 1.7);
  noise(o, t + 0.5, 3, 0.14, 'bandpass', f * 1.5, f * 0.9, 22, 1.3);
  many(16).forEach(() => noise(o, t + 0.4 + Math.random() * 2.4, 0.05 + Math.random() * 0.12, 0.012 + Math.random() * 0.03, 'highpass', 3200 + Math.random() * 3000));
}
const bell = (o, rev, t, n, v) => [[1, 1], [1.004, 0.7], [2.76, 0.18]].forEach(([m, k]) => { tone(rev, t, hz(n) * m, 2.4, v * k); tone(o, t, hz(n) * m, 1.6, v * k * 0.45); });
const TUNE = { 4: 74, 6: 81, 8: 80, 11: 77, 20: 74, 22: 75, 24: 73, 28: 69 }; // giai điệu hộp nhạc lạc lõng

const TRACKS = {
  lobby: {
    every: 0.5, wind: [420, 1.4, 0.2],
    init: (out, t) => ({ rev: echo(out), low: filter(out, 'lowpass', 460, 2), howl: t + 4, scream: t + 13, gust: t + 1.5 }),
    step(o, i, t, s) {
      // tim đập đều, dồn dập dần ngay trước tiếng thét
      const near = s.scream - t < 4.5;
      if (near || i % 2 === 0) heartbeat(o, t, near ? 1 : 0.8);
      // nền trầm nghịch tai, tụt nửa cung sau mỗi tám giây
      if (i % 16 === 0) { const d = i % 32 ? -1 : 0; [38, 45, 39].forEach((n, k) => voice(shape(s.low, t, [[3, k === 2 ? 0.035 : 0.075], [6.5, 0.05], [9.5, 0.001]]), t, 'sawtooth', [[0, hz(n + d)]], 9.5, 0.17 + k * 0.06, 0.7)); }
      const n = TUNE[i % 32];
      if (n) bell(o, s.rev, t, n, 0.06);
      // dàn dây rít lên từng đợt
      if (i % 64 === 44) [86, 87].forEach(k => voice(shape(s.rev, t, [[3.5, 0.03], [5, 0.001]]), t, 'sawtooth', [[0, hz(k)], [5, hz(k + 1)]], 5, 7, 14));
      if (t >= s.gust) { gust(o, t); s.gust = t + 6 + Math.random() * 5; }
      if (t >= s.howl) { farHowl(o, s.rev, t, 0.9 + Math.random() * 0.25); if (Math.random() < 0.6) farHowl(o, s.rev, t + 2.8, 0.72); s.howl = t + 17 + Math.random() * 9; }
      if (t >= s.scream) { scream(o, s.rev, t); s.scream = t + 24 + Math.random() * 16; }
    }
  },
  day: { every: 0.45, wind: [350, 0.7, 0.1], step(o, i, t) {
    const root = [60, 65, 67, 64][(i >> 3) % 4];
    tone(o, t, hz(root + [0, 7, 12, 16, 12, 7, 4, 7][i % 8]), 0.9, 0.07, 'sine');
    if (i % 8 === 0) tone(o, t, hz(root - 12), 2.5, 0.1, 'triangle', hz(root - 12), 0.3);
    if (Math.random() < 0.16) { const f = 2600 + Math.random() * 1400; many(3).forEach(k => tone(o, t + k * 0.11, f, 0.08, 0.04, 'sine', f * 1.3)); }
  } },
  night: { every: 0.5, wind: [600, 7, 0.22], step(o, i, t) {
    if (i % 4 < 2) tone(o, t + (i % 4 ? -0.18 : 0), 62, 0.35, i % 4 ? 0.28 : 0.45, 'sine', 40);
    if (i % 16 === 0) [33, 40, 45, 48].forEach(n => tone(o, t, hz(n), 8.5, 0.055, 'sawtooth', hz(n), 3));
    if (i % 16 === 10) tone(o, t, hz(75), 2.5, 0.035, 'sine', hz(74), 0.8);
  } }
};
// dựng một bản nhạc vào nút out; run(until) xếp lịch các nốt tới mốc thời gian until
function begin(tr, out, t) {
  const src = [], state = tr.init?.(out, t);
  if (tr.wind) wind(out, ...tr.wind, src);
  let i = 0, next = t + 0.05;
  return { src, run(until) { if (next < ac.currentTime) next = ac.currentTime + 0.05; while (next < until) { tr.step(out, i++, next, state); next += tr.every; } } };
}
export function setMode(name) {
  mode = name;
  if (!ac || ac.state !== 'running' || cur?.name === name) return;
  const t = ac.currentTime, old = cur;
  if (old) { clearInterval(old.timer); old.g.gain.setTargetAtTime(0.0001, t, 0.6); setTimeout(() => { old.src.forEach(s => s.stop()); old.g.disconnect(); }, 3000); }
  const g = gain(0.0001, buses.bgm); g.gain.setTargetAtTime(1, t, 0.7);
  const song = begin(TRACKS[name], g, t), tick = () => song.run(ac.currentTime + 0.4);
  tick(); cur = { name, g, src: song.src, timer: setInterval(tick, 100) };
}
