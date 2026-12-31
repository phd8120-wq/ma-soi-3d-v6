import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { play } from './sound.js';
import { WOLVES } from '../../shared/roles.js';
const { lerp, clamp } = THREE.MathUtils;
export const Mat = ({ c, glow, o = 1 }) => <meshStandardMaterial color={c} emissive={glow ? c : '#000'} emissiveIntensity={glow ? 1.4 : 0} transparent={o < 1} opacity={o} />;
export const Box = ({ s, c, glow, o, ...p }) => <mesh {...p}><boxGeometry args={s} /><Mat c={c} glow={glow} o={o} /></mesh>;
export const Ball = ({ r, c, glow, o, ...p }) => <mesh {...p}><sphereGeometry args={[r, 20, 20]} /><Mat c={c} glow={glow} o={o} /></mesh>;
export const Cone = ({ r, h, c, seg = 20, ...p }) => <mesh {...p}><coneGeometry args={[r, h, seg]} /><Mat c={c} /></mesh>;
export const RUN = 1.6, ACT = 1.4;

// hình và vật liệu dùng chung cho mọi nhân vật
const G = { ball: new THREE.SphereGeometry(1, 16, 12), box: new THREE.BoxGeometry(1, 1, 1), cone: new THREE.ConeGeometry(1, 1, 16), cyl: new THREE.CylinderGeometry(1, 1, 1, 16), cap: new THREE.CapsuleGeometry(1, 1, 6, 14), ring: new THREE.TorusGeometry(1, 0.14, 8, 24) };
const cache = {};
const mat = (c, glow = 0, o = 1) => (cache[c + glow + o] ??= new THREE.MeshStandardMaterial({ color: c, emissive: glow ? c : '#000', emissiveIntensity: glow, roughness: 0.32, transparent: o < 1, opacity: o, depthWrite: o === 1 }));
const P = ({ g = 'ball', c, s = 1, glow, o, at, ...p }) => <mesh geometry={G[g]} material={mat(c, glow, o)} scale={s} position={at} {...p} />;
function Anim({ f, children }) {
  const r = useRef();
  useFrame(({ clock }) => f(r.current, clock.elapsedTime));
  return <group ref={r}>{children}</group>;
}

const hat = (c, h = 0.7, r = 0.45, brim = 0.7) => <><P g="cyl" c={c} s={[brim, 0.07, brim]} at={[0, 0.42, 0]} /><P g="cone" c={c} s={[r, h, r]} at={[0, 0.45 + h / 2, 0]} /></>;
const halo = c => <P g="ring" c={c} glow={1} s={0.35} at={[0, 0.75, 0]} rotation-x={Math.PI / 2} />;
const coat = c => <P g="cyl" c={c} s={[0.43, 0.55, 0.43]} at={[0, 0.68, 0]} />;
const stick = (c, tip) => <><P g="box" c={c} s={[0.07, 0.9, 0.07]} at={[0, -0.3, 0.15]} />{tip && <P c={tip} glow={1} s={0.12} at={[0, 0.2, 0.15]} />}</>;
const potion = c => <group position={[0, -0.5, 0.15]}><P c={c} glow={1.2} s={0.16} /><P g="cyl" c="#fff" s={[0.05, 0.14, 0.05]} at={[0, 0.18, 0]} />
  <Anim f={(g, t) => g.children.forEach((b, i) => (b.position.y = 0.25 + ((t * 0.6 + i / 3) % 1) * 0.5))}>{[0, 1, 2].map(i => <P key={i} c={c} glow={1} o={0.6} s={0.04} at={[(i - 1) * 0.07, 0, 0]} />)}</Anim></group>;
// h: đầu, b: thân, r/l: tay, k: lưng
const LOOK = {
  dan_lang: { h: hat('#e9c46a', 0.3, 0.45, 0.8), b: <><P g="ring" c="#e63946" s={0.36} at={[0, 1.05, 0]} rotation-x={1.57} />{[-1, 1].map(x => <P key={x} g="box" c="#8d5a2b" s={[0.22, 0.5, 0.1]} at={[x * 0.24, 0.7, 0.36]} />)}</> },
  tien_tri: { h: <><P c="#3d348b" s={[0.62, 0.62, 0.55]} at={[0, 0.08, -0.14]} /><P g="cone" c="#3d348b" s={[0.3, 0.5, 0.3]} at={[0, 0.7, -0.2]} /></>, r: <group position={[0, -0.55, 0.3]}><Anim f={(g, t) => { g.rotation.y = t * 2; g.position.y = Math.sin(t * 3) * 0.05; }}><P c="#7df9ff" glow={1.3} o={0.85} s={0.22} />{[0, 2, 4].map(a => <P key={a} c="#fff" glow={2} s={0.035} at={[Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32]} />)}</Anim></group> },
  bao_ve: { h: <><P c="#adb5bd" s={[0.6, 0.45, 0.6]} at={[0, 0.25, -0.03]} /><P g="box" c="#e63946" s={[0.08, 0.3, 0.5]} at={[0, 0.72, 0]} /></>, l: <group position={[0, -0.4, 0.25]} rotation-x={1.57}><P g="cyl" c="#4cc9f0" glow={0.8} s={[0.42, 0.08, 0.42]} /><P c="#ffd60a" s={0.12} /></group> },
  phu_thuy: { h: <>{hat('#5a189a', 0.9)}<P g="box" c="#ffd60a" s={[0.2, 0.14, 0.06]} at={[0, 0.55, 0.42]} /></>, b: <P g="cone" c="#7b2cbf" s={[0.55, 0.85, 0.55]} at={[0, 0.65, 0]} />, r: potion('#39ff88'), l: potion('#c77dff') },
  tho_san: { h: hat('#7f4f24', 0.35, 0.4, 0.82), b: coat('#6f4518'), k: <group position={[0.35, 1.05, -0.2]} rotation={[-0.9, 0, -0.3]}><P g="box" c="#432818" s={[0.13, 0.5, 0.16]} /><P g="cyl" c="#495057" s={[0.05, 0.9, 0.05]} at={[0, 0.65, 0]} /></group> },
  cupid: { h: halo('#ffd60a'), k: <Anim f={(g, t) => g.children.forEach((w, i) => (w.rotation.y = (i ? -1 : 1) * Math.sin(t * 9) * 0.6))}>{[-1, 1].map(x => <group key={x} position={[0, 0.9, -0.4]}><P c="#fff" s={[0.36, 0.22, 0.05]} at={[x * 0.42, 0.08, 0]} /><P c="#fff" s={[0.24, 0.13, 0.05]} at={[x * 0.32, -0.15, 0]} /></group>)}</Anim>, r: <><P g="ring" c="#ff5c8a" s={0.32} at={[0, -0.45, 0.15]} rotation-y={1.57} />{stick('#ffb3c6', '#ff5c8a')}</> },
  tien_tri_tap_su: { h: hat('#4895ef', 0.45), r: <P c="#7df9ff" glow={1} s={0.12} at={[0, -0.5, 0.15]} /> },
  gia_lang: { h: <P c="#f8f9fa" s={[0.35, 0.3, 0.2]} at={[0, -0.38, 0.4]} />, r: stick('#7f5539') },
  phap_su_cam: { h: hat('#7b3fe4'), b: coat('#7b3fe4'), r: stick('#444', '#ffd23f') },
  tham_tu: { h: hat('#8b6b47', 0.25), b: coat('#a68a64'), r: <P g="ring" c="#333" s={0.2} at={[0, -0.55, 0.2]} /> },
  gay_roi: { h: hat('#f77f00', 0.4), r: <P g="cone" c="#ffd23f" s={[0.2, 0.3, 0.2]} at={[0, -0.55, 0.15]} /> },
  ba_dong: { b: coat('#2f7d7a'), h: halo('#c9fff4'), r: stick('#2f7d7a', '#c9fff4') },
  hoang_tu: { h: <>{[-0.22, 0, 0.22].map(x => <P key={x} g="cone" c="#ffd60a" glow={0.5} s={[0.1, 0.3, 0.1]} at={[x, 0.66, 0]} />)}</>, b: coat('#1d4ed8') },
  ngo: { h: <>{hat('#06d6a0', 0.5)}<P c="#ef476f" s={0.13} at={[0, 1, 0]} /></> },
  thi_truong: { h: hat('#22223b', 0.55, 0.38, 0.6), b: <P c="#ffd23f" glow={0.7} s={0.13} at={[0, 0.8, 0.42]} /> },
  soi_nguyen: { h: halo('#9d4edd') }, phan_boi: { h: hat('#343a40', 0.3), r: stick('#ced4da') },
  phap_su_soi: { h: hat('#14141f'), b: coat('#14141f'), r: stick('#444', '#ff006e') },
  chan_doi: { h: <P c="#8d99ae" s={[0.4, 0.22, 0.35]} at={[0, 0.85, 0]} /> },
  thoi_sao: { h: hat('#e85d04'), r: <P g="cyl" c="#f1d18a" s={[0.05, 0.8, 0.05]} at={[-0.15, -0.45, 0.2]} rotation-z={1.57} /> },
  nhan_ban: { r: <P g="box" c="#cfefff" glow={0.4} s={[0.32, 0.45, 0.05]} at={[0, -0.5, 0.15]} /> },
  giao_chu: { h: halo('#ff3b30'), b: coat('#a4161a'), r: stick('#444', '#ffd23f') }
};

// home: vị trí đứng; action: {dest, at, kind}; face: điểm cần nhìn khi bỏ phiếu
export function Chibi({ home, action, face, color, role, alive, night, onClick }) {
  const root = useRef(), body = useRef(), head = useRef(), eyes = useRef(), dust = useRef(), ring = useRef(), smoke = useRef(), arms = useRef([]), legs = useRef([]);
  const s = useRef({ seed: Math.random() * 9, start: home, from: home, to: home, t0: 0, night, swap: -9, died: null }).current;
  const [shown, setShown] = useState(role);
  const wolf = WOLVES.includes(shown), size = shown === 'soi_trum' ? 1.25 : shown === 'soi_con' ? 0.75 : 1, o = alive ? 1 : 0.4;
  useFrame(({ clock }) => {
    const g = root.current, now = clock.elapsedTime, t = action ? (performance.now() - action.at) / 1000 : 99;
    const busy = t < RUN * 2 + ACT, acting = busy && t > RUN && t < RUN + ACT;
    const goal = busy && action.dest && t < RUN + ACT ? action.dest : home;
    if (Math.hypot(goal[0] - s.to[0], goal[1] - s.to[1]) > 0.05) Object.assign(s, { from: [g.position.x, g.position.z], to: goal, t0: now });
    // chạy theo đường Bezier cong nhẹ về phía giữa làng
    const k = clamp((now - s.t0) / RUN, 0, 1), e = k * k * (3 - 2 * k), moving = k < 1 && Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]) > 0.1;
    const bez = i => (1 - e) ** 2 * s.from[i] + 2 * (1 - e) * e * (s.from[i] + s.to[i]) * 0.4 + e * e * s.to[i];
    g.position.x = bez(0); g.position.z = bez(1);
    const look = moving ? s.to : face || (acting && action.look) || [0, 0];
    const yaw = Math.atan2(look[0] - g.position.x, look[1] - g.position.z), diff = Math.atan2(Math.sin(yaw - g.rotation.y), Math.cos(yaw - g.rotation.y));
    g.rotation.y += diff * 0.18;
    // biến hình khi đổi ngày/đêm hoặc đổi vai: nhảy xoay 360°, đổi trang phục giữa chừng
    if (s.night !== night || (role !== shown && now - s.swap > 1)) { s.night = night; s.swap = now; play('transformPop'); }
    const m = (now - s.swap) / 0.9, spin = m < 1;
    if (role !== shown && (m > 0.5 || !alive)) setShown(role);
    const swing = moving ? Math.sin(now * 17) : 0;
    if (moving) play('step');
    legs.current.forEach((l, i) => l && (l.rotation.x = swing * (i ? -1.1 : 1.1)));
    arms.current.forEach((a, i) => a && (a.rotation.x = lerp(a.rotation.x, moving ? -swing * (i ? -1.5 : 1.5) : face && i ? -1.6 : acting ? -1.7 + (wolf ? Math.sin(t * 20) : 0) : Math.sin(now * 2 + s.seed) * 0.08, 0.35)));
    head.current.rotation.y = moving || acting || face ? 0 : Math.sin(now * 0.7 + s.seed) * 0.35;
    eyes.current.scale.y = (now + s.seed) % 3.5 < 0.12 ? 0.1 : 1;
    if (!alive) s.died ??= now; else s.died = null;
    const fall = alive ? 0 : now - s.died, ghost = fall > 1.5, b = body.current;
    const recoil = acting && action.kind === 'shoot' ? Math.exp(-(t - RUN) * 5) : 0;
    b.rotation.x = !alive && !ghost ? -1.5 * clamp(fall * 2.5, 0, 1) : lerp(b.rotation.x, moving ? 0.35 : -recoil * 0.6, 0.2);
    b.rotation.y = spin ? m * Math.PI * 2 : 0;
    const hop = acting && ['wolf', 'guard'].includes(action.kind) ? Math.abs(Math.sin((t - RUN) * 5)) * 0.8 : acting && action.kind === 'cupid' ? 1.3 : 0;
    b.position.y = ghost ? Math.min(1.6, (fall - 1.5) * 1.5) + Math.sin(now * 2) * 0.15 : spin ? Math.sin(m * Math.PI) * 1.6 : moving ? Math.abs(swing) * 0.2 : hop + Math.abs(Math.sin(now * 2.4 + s.seed)) * 0.06;
    ring.current.visible = spin;
    if (spin) ring.current.scale.setScalar(0.5 + m * 1.2);
    smoke.current.visible = wolf && m < 1.4;
    smoke.current.children.forEach((p, i) => { const r = 0.3 + m; p.position.set(Math.cos(i * 1.05) * r, 0.6 + (i % 3) * 0.5, Math.sin(i * 1.05) * r); p.scale.setScalar(Math.max(0.01, 0.45 * (1.4 - m))); });
    dust.current.children.forEach((p, i) => { const f = (now * 2.5 + i / 4) % 1; p.visible = moving; p.position.set((i % 2 ? 0.25 : -0.25), 0.1 + f * 0.4, -0.3 - f); p.scale.setScalar(0.22 * (1 - f)); });
  });
  const look = alive ? LOOK[shown] : null, skin = !alive ? '#eef6ff' : wolf ? '#8b8fa8' : '#ffd6b0', fur = wolf ? '#6b6f85' : color;
  return <group ref={root} position={[s.start[0], 0, s.start[1]]} onClick={onClick}>
    <mesh geometry={G.cyl} material={mat('#000', 0, 0.22)} scale={[0.55, 0.01, 0.55]} position={[0, 0.05, 0]} />
    <group ref={ring} visible={false}><P g="ring" c={wolf ? '#d00054' : '#ffe66d'} glow={1.5} s={0.8} at={[0, 0.2, 0]} rotation-x={1.57} /></group>
    <group ref={smoke} visible={false}>{[0, 1, 2, 3, 4, 5].map(i => <P key={i} c={i % 2 ? '#7b2cbf' : '#c9184a'} o={0.55} />)}</group>
    <group ref={dust}>{[0, 1, 2, 3].map(i => <P key={i} c="#fff" o={0.7} visible={false} />)}</group>
    <group scale={size}><group ref={body}>
      <P g="cap" c={fur} o={o} s={[0.4, 0.3, 0.36]} at={[0, 0.72, 0]} />
      <group ref={head} position={[0, 1.45, 0]}>
        <P c={skin} o={o} s={[0.58, 0.54, 0.54]} />
        <group ref={eyes} position={[0, 0.06, 0.48]}>{[-0.18, 0.18].map(x => <group key={x} position={[x, 0, 0]}>
          <P c={wolf ? '#ff1030' : '#fff'} glow={wolf ? (night ? 2 : 0.8) : 0} s={[0.13, 0.16, 0.07]} /><P c="#1b1b2f" s={[0.07, 0.1, 0.04]} at={[0, -0.01, 0.06]} /><P c="#fff" glow={1} s={0.025} at={[0.03, 0.04, 0.1]} /></group>)}</group>
        {[-1, 1].map(x => <group key={x}><P g="box" c="#3d2b1f" s={[0.18, 0.04, 0.04]} at={[x * 0.18, 0.27, 0.47]} rotation-z={x * (wolf ? 0.45 : -0.12)} /><P c="#ff8fab" o={0.7 * o} s={[0.09, 0.05, 0.03]} at={[x * 0.34, -0.1, 0.42]} /></group>)}
        {wolf ? <><P c="#c5c8d6" s={[0.22, 0.16, 0.24]} at={[0, -0.14, 0.5]} /><P c="#1b1b2f" s={0.07} at={[0, -0.08, 0.73]} />{[-1, 1].map(x => <P key={x} g="cone" c="#4b4f63" s={[0.18, 0.5, 0.12]} at={[x * 0.34, 0.6, 0]} rotation-z={-x * 0.3} />)}</>
          : <P c="#7a1f3d" s={[0.11, 0.05, 0.03]} at={[0, -0.17, 0.52]} />}
        {look?.h}
      </group>
      {[-1, 1].map((x, i) => <group key={x} ref={e => (arms.current[i] = e)} position={[x * 0.46, 1, 0]} rotation-z={x * 0.18}>
        <P g="cap" c={fur} o={o} s={[0.12, 0.2, 0.12]} at={[0, -0.2, 0]} /><P c={skin} o={o} s={0.14} at={[0, -0.45, 0]} />
        {wolf && [-0.07, 0, 0.07].map(d => <P key={d} g="cone" c="#fff" s={[0.03, 0.18, 0.03]} at={[d, -0.6, 0.05]} rotation-x={Math.PI} />)}
        {i ? look?.r : look?.l}</group>)}
      {[-0.19, 0.19].map((x, i) => <group key={x} ref={e => (legs.current[i] = e)} position={[x, 0.42, 0]}>
        <P g="cap" c="#3b4a78" o={o} s={[0.14, 0.13, 0.14]} at={[0, -0.15, 0]} /><P c="#22223b" o={o} s={[0.17, 0.11, 0.24]} at={[0, -0.31, 0.06]} /></group>)}
      {wolf && <><P c="#c5c8d6" s={[0.42, 0.2, 0.4]} at={[0, 1, 0]} /><P g="cone" c="#6b6f85" s={[0.18, 0.7, 0.18]} at={[0, 0.6, -0.55]} rotation-x={-2.1} /></>}
      {look?.b}{look?.k}
    </group></group>
  </group>;
}
