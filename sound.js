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
const TRACKS = {
  lobby: { every: 0.27, step(o, i, t) {
    const root = [48, 45, 41, 43][(i >> 3) % 4], third = root === 45 ? 15 : 16;
    if (i % 4 === 0) tone(o, t, hz(root), 0.5, 0.22, 'triangle');
    if (i % 2) noise(o, t, 0.05, 0.035, 'highpass', 7000);
    if (i % 8 !== 3) tone(o, t, hz(root + [12, third, 19, 24, 19, third, 19, 12][i % 8]), 0.3, 0.1, 'triangle');
  } },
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
export function setMode(name) {
  mode = name;
  if (!ac || ac.state !== 'running' || cur?.name === name) return;
  const t = ac.currentTime, old = cur, tr = TRACKS[name];
  if (old) { clearInterval(old.timer); old.g.gain.setTargetAtTime(0.0001, t, 0.6); setTimeout(() => { old.src.forEach(s => s.stop()); old.g.disconnect(); }, 3000); }
  const g = gain(0.0001, buses.bgm), src = []; g.gain.setTargetAtTime(1, t, 0.7);
  if (tr.wind) wind(g, ...tr.wind, src);
  let i = 0, next = t + 0.05;
  const tick = () => { if (next < ac.currentTime) next = ac.currentTime + 0.05; while (next < ac.currentTime + 0.4) { tr.step(g, i++, next); next += tr.every; } };
  tick(); cur = { name, g, src, timer: setInterval(tick, 100) };
}
