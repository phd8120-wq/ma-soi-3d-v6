import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { WOLVES } from '../../shared/roles.js';

export const Mat = ({ c, glow, o = 1 }) => <meshStandardMaterial color={c} emissive={glow ? c : '#000'} emissiveIntensity={glow ? 1.4 : 0} transparent={o < 1} opacity={o} />;
export const Box = ({ s, c, glow, o, ...p }) => <mesh {...p}><boxGeometry args={s} /><Mat c={c} glow={glow} o={o} /></mesh>;
export const Ball = ({ r, c, glow, o, ...p }) => <mesh {...p}><sphereGeometry args={[r, 20, 20]} /><Mat c={c} glow={glow} o={o} /></mesh>;
export const Cone = ({ r, h, c, seg = 20, ...p }) => <mesh {...p}><coneGeometry args={[r, h, seg]} /><Mat c={c} /></mesh>;
export const RUN = 1.6, ACT = 1.4;
const lerp = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));

const Hat = ({ c, h = 0.6, r = 0.45, y = 1.9 }) => <Cone r={r} h={h} c={c} position={[0, y, 0]} />;
const Stick = ({ c, l = 1.1, x = 0.55, rx = 0 }) => <Box s={[0.08, l, 0.08]} c={c} position={[x, 0.8, 0.25]} rotation={[rx, 0, 0]} />;
const Robe = ({ c }) => <Cone r={0.55} h={1} c={c} position={[0, 0.65, 0]} />;
const Ring = ({ c, y, r = 0.3, glow }) => <mesh position={[0, y, 0]} rotation-x={Math.PI / 2}><torusGeometry args={[r, 0.06, 8, 24]} /><Mat c={c} glow={glow} /></mesh>;
const LOOK = {
  dan_lang: <Hat c="#d9a441" r={0.6} h={0.35} y={1.8} />,
  tien_tri: <Ball r={0.23} c="#66d9ff" glow position={[0, 0.8, 0.6]} />,
  tien_tri_tap_su: <Ball r={0.13} c="#66d9ff" position={[0.4, 0.7, 0.45]} />,
  bao_ve: <Box s={[0.6, 0.75, 0.1]} c="#9fc8ff" position={[0, 0.75, 0.55]} />,
  phu_thuy: <><Hat c="#6d3fc0" h={0.85} y={2} /><Ball r={0.13} c="#4dff9d" glow position={[0.55, 0.7, 0.3]} /><Ball r={0.13} c="#b14dff" glow position={[-0.55, 0.7, 0.3]} /></>,
  tho_san: <Box s={[0.12, 0.12, 1.3]} c="#5a3b22" position={[0.3, 0.95, 0.5]} />,
  cupid: <>{[-1, 1].map(x => <Box key={x} s={[0.5, 0.3, 0.06]} c="#fff" position={[x * 0.45, 1.1, -0.4]} rotation={[0, 0, x * 0.5]} />)}<Ring c="#ff5c8a" y={0.9} r={0.55} /></>,
  gia_lang: <><Stick c="#7a5130" /><Ball r={0.22} c="#eee" position={[0, 1.1, 0.3]} /></>,
  phap_su_cam: <><Robe c="#7b3fe4" /><Stick c="#ffd23f" l={0.6} rx={1} /></>,
  tham_tu: <><Hat c="#8b6b47" h={0.3} /><Ring c="#333" y={0.9} r={0.2} /></>,
  gay_roi: <Cone r={0.22} h={0.3} c="#ffd23f" position={[0.55, 0.8, 0.3]} />,
  ba_dong: <><Robe c="#2f7d7a" /><Ball r={0.12} c="#c9fff4" glow position={[0.5, 1, 0.4]} /></>,
  hoang_tu: <><Ring c="#ffd23f" y={1.8} glow />{[-0.2, 0, 0.2].map(x => <Cone key={x} r={0.08} h={0.25} c="#ffd23f" position={[x, 1.95, 0]} />)}</>,
  ngo: <><Hat c="#06d6a0" /><Ball r={0.12} c="#ef476f" position={[0, 2.25, 0]} /></>,
  thi_truong: <Ball r={0.16} c="#ffd23f" glow position={[0, 0.85, 0.38]} />,
  phap_su_soi: <><Robe c="#1c1c28" /><Hat c="#1c1c28" /></>,
  chan_doi: <Ball r={0.35} c="#7a8192" position={[0, 2.1, 0]} />,
  thoi_sao: <><Hat c="#e85d04" /><Box s={[0.9, 0.08, 0.08]} c="#f1d18a" position={[0, 1.15, 0.5]} /></>,
  nhan_ban: <Box s={[0.4, 0.55, 0.05]} c="#cfefff" position={[0.55, 0.9, 0.3]} />,
  giao_chu: <><Robe c="#a4161a" /><Ring c="#ffd23f" y={2} glow /></>
};
function Costume({ role }) {
  if (!WOLVES.includes(role)) return LOOK[role] ?? null;
  return <>{[-1, 1].map(x => <Cone key={x} r={0.13} h={0.45} c="#4b4f63" position={[x * 0.24, 1.75, 0]} />)}<Ball r={0.16} c="#6b6f85" position={[0, 1.22, 0.36]} />
    {role === 'soi_trum' && <Ring c="#2d2f3d" y={1.1} r={0.45} />}</>;
}

// home: vị trí đứng; action: {dest, at, kind}; face: điểm cần nhìn khi bỏ phiếu
export function Chibi({ home, action, face, color, role, alive, onClick }) {
  const root = useRef(), body = useRef(), arms = useRef([]), legs = useRef([]), died = useRef(null);
  const wolf = WOLVES.includes(role), size = role === 'soi_trum' ? 1.3 : role === 'soi_con' ? 0.75 : 1, o = alive ? 1 : 0.4;
  useFrame(({ clock }, dt) => {
    const g = root.current, t = action ? (performance.now() - action.at) / 1000 : 99;
    let goal = home, acting = false, busy = t < RUN * 2 + ACT;
    if (busy && action.dest) goal = t < RUN + ACT ? action.dest : home;
    if (busy) acting = t > RUN && t < RUN + ACT;
    const dx = goal[0] - g.position.x, dz = goal[1] - g.position.z, d = Math.hypot(dx, dz);
    // chạy theo vận tốc đủ để tới đích trong RUN giây
    const step = Math.min(d, dt * Math.max(5, d * 3)), moving = d > 0.08;
    if (moving) { g.position.x += dx / d * step; g.position.z += dz / d * step; }
    const look = moving ? goal : face || (acting && action.look) || [0, 0];
    g.rotation.y = Math.atan2(look[0] - g.position.x, look[1] - g.position.z);
    const swing = moving ? Math.sin(clock.elapsedTime * 18) : 0;
    legs.current.forEach((l, i) => l && (l.rotation.x = swing * (i ? -1 : 1)));
    arms.current.forEach((a, i) => a && (a.rotation.x =
      face && i ? -Math.PI / 2 : acting ? -1.6 + (wolf ? Math.sin(t * 22) : 0) : -swing * (i ? -1 : 1)));
    if (!alive && died.current === null) died.current = clock.elapsedTime;
    if (alive) died.current = null;
    const fall = died.current === null ? 0 : clock.elapsedTime - died.current;
    const ghost = fall > 1.5;
    body.current.rotation.z = !alive && !ghost ? lerp(0, Math.PI / 2, fall / 0.6) : 0;
    body.current.rotation.x = wolf && moving ? 0.6 : 0;
    g.position.y = ghost ? 1.2 + Math.sin(clock.elapsedTime * 2) * 0.25
      : acting && action.kind === 'cupid' ? 1.4 : moving ? Math.abs(swing) * 0.15 : 0;
  });
  return <group ref={root} position={[home[0], 0, home[1]]} onClick={onClick}><group ref={body} scale={size}>
    <mesh position-y={0.7}><capsuleGeometry args={[0.36, 0.35, 8, 16]} /><Mat c={alive ? color : '#dff1ff'} o={o} /></mesh>
    <Ball r={0.42} c={!alive ? '#fff' : wolf ? '#6b6f85' : '#ffd7b0'} o={o} position={[0, 1.35, 0]} />
    {[-0.13, 0.13].map(x => <Ball key={x} r={0.055} c="#222" position={[x, 1.4, 0.38]} />)}
    {[-1, 1].map((x, i) => <group key={x} ref={e => (arms.current[i] = e)} position={[x * 0.46, 0.95, 0]}>
      <Box s={[0.16, 0.55, 0.16]} c={wolf ? '#6b6f85' : '#ffd7b0'} o={o} position={[0, -0.25, 0]} />
      {wolf && <Cone r={0.09} h={0.3} c="#fff" position={[0, -0.65, 0]} rotation={[Math.PI, 0, 0]} />}
    </group>)}
    {[-0.18, 0.18].map((x, i) => <group key={x} ref={e => (legs.current[i] = e)} position={[x, 0.3, 0]}>
      <Box s={[0.2, 0.32, 0.24]} c="#3b4a78" o={o} position={[0, -0.15, 0]} /></group>)}
    {alive && <Costume role={role} />}
  </group></group>;
}
