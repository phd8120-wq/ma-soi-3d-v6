import { useRef, useEffect, useState, useMemo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html, Line, RoundedBox } from '@react-three/drei';
import { Object3D, Color, NeutralToneMapping, RingGeometry, BufferAttribute, MathUtils } from 'three';
import { play } from './sound.js';
import AmazonEnvironment from './AmazonEnvironment.jsx';
import Campfire from './Campfire.jsx';
import CampTent from './CampTent.jsx';
import { colorsOf } from './look.js';
import { Ava } from './Identity.jsx';
import { Mat, Box, Ball, Cone, Chibi, RUN } from './Character.jsx';
const { smoothstep } = MathUtils;

// bãi đất trống: đất nện ở giữa, viền cỏ, rồi hòa vào nền rừng
function Clearing({ R, inner }) {
  const geo = useMemo(() => {
    const g = new RingGeometry(0.01, R + 7, 96, 56), p = g.attributes.position, col = new Float32Array(p.count * 3);
    const dirt = new Color('#e8bf7e'), grass = new Color('#67c34a'), floor = new Color('#35a845'), c = new Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), a = Math.atan2(y, x), d = Math.hypot(x, y) + Math.sin(a * 7) * 0.22 + Math.sin(a * 13 + 2) * 0.12; // mép lượn tự nhiên
      c.copy(dirt).lerp(grass, smoothstep(d, inner + 1.2, inner + 2)).lerp(floor, smoothstep(d, R + 2, R + 6)).toArray(col, i * 3);
    }
    g.setAttribute('color', new BufferAttribute(col, 3));
    return g;
  }, [R, inner]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} rotation-x={-Math.PI / 2} receiveShadow><meshStandardMaterial vertexColors roughness={0.9} /></mesh>;
}
// gốc cây làm bục đứng
const Stump = ({ p, h, r = 0.65 }) => <group position={[p[0], 0, p[1]]}>
  <mesh position-y={h / 2}><cylinderGeometry args={[r, r * 1.18, h, 14]} /><Mat c="#8a5530" /></mesh>
  <mesh position-y={h + 0.006} rotation-x={-Math.PI / 2}><circleGeometry args={[r * 0.86, 20]} /><Mat c="#e8b878" /></mesh>
</group>;

function Arrow({ e, a, b, delay }) {
  const r = useRef();
  useFrame(() => {
    const k = ((performance.now() - e.at) / 1000 - delay) / 0.5;
    r.current.visible = k > 0 && k < 1;
    r.current.position.set(a[0] + (b[0] - a[0]) * k, 1.5, a[1] + (b[1] - a[1]) * k);
    r.current.lookAt(b[0], 1.5, b[1]);
  });
  return <group ref={r}><Box s={[0.07, 0.07, 1]} c="#8a5a35" /><Cone r={0.15} h={0.32} c={e.kind === 'sling' ? '#dc2626' : e.kind === 'cupid' ? '#ff5c8a' : '#ced4da'} position={[0, 0, 0.62]} rotation={[Math.PI / 2, 0, 0]} /></group>;
}
// quả cầu soi giữa làng: trời xanh mây trắng, hoặc đỏ máu sấm sét
function Orb({ evil }) {
  const r = useRef();
  useFrame(({ clock }) => r.current.children.forEach((c, i) => {
    if (evil) c.visible = Math.sin(clock.elapsedTime * 23 + i * 2) > 0.2; else c.position.x = Math.sin(clock.elapsedTime * 0.7 + i * 2) * 0.8;
  }));
  return <group position={[0, 4, 0]}><Ball r={1.8} c={evil === undefined ? '#c4b5fd' : evil ? '#b30012' : '#4cc3ff'} glow o={0.45} />
    <group ref={r}>{evil === false && [0, 1, 2].map(i => <Ball key={'c' + i} r={0.45} c="#fff" position={[0, i * 0.55 - 0.55, 0]} />)}
      {evil && [-1, 0, 1].map(i => <Line key={'l' + i} color="#fff" lineWidth={3} points={[[i, 1.3, 0], [i + 0.35, 0.3, 0.4], [i - 0.2, 0, 0.4], [i + 0.1, -1.2, 0]]} />)}</group>
  </group>;
}

function Fireworks() {
  const r = useRef(), o = useRef(new Object3D()).current;
  useFrame(({ clock }) => {
    for (let i = 0; i < 96; i++) {
      const k = Math.floor(i / 16), f = (clock.elapsedTime * 0.7 + k * 0.37) % 1, a = (i % 16) * 0.393;
      o.position.set(Math.sin(k * 2.4) * 6 + Math.cos(a) * f * 3, 6 + Math.sin(a) * f * 3 - f * f * 2, Math.cos(k * 2.4) * 6); o.scale.setScalar(0.2 * (1 - f)); o.updateMatrix(); r.current.setMatrixAt(i, o.matrix);
    }
    r.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={r} args={[null, null, 96]} frustumCulled={false}><sphereGeometry args={[1, 6, 5]} /><meshBasicMaterial color="#ffb000" /></instancedMesh>;
}
function Wave({ p, c }) {
  const r = useRef(), born = useRef(performance.now());
  useFrame(() => { const t = (performance.now() - born.current) / 1500; r.current.visible = t < 1; r.current.scale.setScalar(1 + t * 14); });
  return <mesh ref={r} position={[p[0], 0.4, p[1]]} rotation-x={Math.PI / 2}><torusGeometry args={[1, 0.07, 6, 40]} /><Mat c={c} glow /></mesh>;
}

// vòng quét từ đầu xuống chân
function Scan({ p }) {
  const r = useRef();
  useFrame(({ clock }) => (r.current.position.y = 2.4 - ((clock.elapsedTime * 1.3) % 1) * 2.2));
  return <mesh ref={r} position={[p[0], 2, p[1]]} rotation-x={Math.PI / 2}><torusGeometry args={[0.75, 0.05, 6, 32]} /><Mat c="#2dd4bf" glow /></mesh>;
}
// hồn ma đáp xuống viết lên bảng (không cho biết là ai)
function Writer() {
  const r = useRef(), born = useRef(performance.now());
  useFrame(() => { const t = (performance.now() - born.current) / 1000; r.current.visible = t < 4; r.current.position.set(Math.sin(t * 9) * (t > 1.2 ? 0.5 : 0), 2 + Math.max(0, 1.2 - t) * 8, -2.7); });
  return <group ref={r}><Ball r={0.45} c="#eef6ff" glow o={0.6} /><Cone r={0.4} h={0.9} c="#eef6ff" position={[0, -0.55, 0]} rotation={[Math.PI, 0, 0]} /></group>;
}

// hiệu ứng hiện ra sau khi nhân vật tới nơi; vật ném/bắn bay từ a tới b
function Effect({ e, a, b, b2, b3 }) {
  const root = useRef(), shot = useRef(), pop = useRef();
  const flies = ['save', 'poison', 'soul'].includes(e.kind), wait = e.kind === 'shoot' ? 0.4 : RUN;
  const [on, setOn] = useState(0);
  useEffect(() => {
    const name = { wolf: 'wolfBite', save: 'potion', poison: 'potion', guard: 'shieldActivate', shoot: 'gunshot', seer: 'crystalChime', sorc: 'crystalChime', pipe: 'crystalChime', alpha: 'wolfHowl', pi: 'crystalChime', bell: 'gavel' }[e.kind] || 'transformPop';
    const left = Math.max(0, wait * 1000 - (performance.now() - e.at));
    const timers = [setTimeout(() => { play(name); setOn(1); }, left), setTimeout(() => setOn(2), left + 5000)];
    return () => timers.forEach(clearTimeout);
  }, []);
  useFrame(() => {
    const t = (performance.now() - e.at) / 1000 - wait;
    root.current.visible = t > 0 && !(e.kind === 'shoot' && t > 2);
    if (pop.current) pop.current.scale.setScalar(Math.max(0.01, Math.min(1, t * 2.5)));
    if (!shot.current) return;
    shot.current.rotation.z = t * 12;
    const k = Math.min(1, Math.max(0, t / 0.6));
    shot.current.position.set(a[0] + (b[0] - a[0]) * k, 1.2 + Math.sin(k * Math.PI) * (e.kind === 'shoot' ? 0 : 2), a[1] + (b[1] - a[1]) * k);
    shot.current.visible = k < 1;
  });
  const at = [b[0], 0, b[1]];
  return <group ref={root} visible={false}>
    {flies && <group ref={shot}><Ball r={e.kind === 'shoot' ? 0.15 : 0.3} glow c={{ save: '#4dff9d', poison: '#ff1030', soul: '#ff1030', shoot: '#ff8a1f', cupid: '#ff5c8a' }[e.kind]} />{['save', 'poison'].includes(e.kind) && <Box s={[0.16, 0.3, 0.16]} c="#fff" position={[0, 0.35, 0]} />}</group>}
    {e.kind === 'shoot' && [0, 1, 2, 3, 4].map(i => <Ball key={i} r={0.1} c="#ffd000" glow position={[a[0] + Math.cos(i * 1.26) * 0.45, 1.2 + Math.sin(i * 1.26) * 0.45, a[1]]} />)}
    {e.kind === 'shoot' && <Arrow e={e} a={a} b={b} delay={0.4} />}
    {['cupid', 'sling'].includes(e.kind) && [b, b2].filter(Boolean).map((p, i) => <Arrow key={i} e={e} a={a} b={p} delay={RUN + i * 0.7} />)}
    {e.kind === 'guard' && on > 0 && <group position={at} rotation-y={Math.atan2(-b[0], -b[1])}>
      <Box s={[1.3, 1.7, 0.16]} c="#8d99ae" position={[0, 0.85, 0]} /><Box s={[0.18, 1.7, 0.22]} c="#495057" position={[0, 0.85, 0]} /><Ball r={0.24} c="#ffd60a" glow position={[0, 1, 0.14]} /></group>}
    {(e.kind === 'save' || e.kind === 'poison') && on > 0 && [0, 1, 2, 3].map(i => <Html key={i} center position={[b[0] + Math.cos(i * 1.57), 1 + i * 0.35, b[1] + Math.sin(i * 1.57)]} zIndexRange={[6, 0]}><div className={'mark ' + e.kind}>{e.kind === 'save' ? '✚' : '☠'}</div></Html>)}
    {e.orb && on === 1 && <><Orb evil={e.evil} />
      {[0.55, 0.8].map(r => <mesh key={r} position={[a[0] * 0.9, 1.3, a[1] * 0.9]} rotation-y={Math.atan2(-a[0], -a[1])}><torusGeometry args={[r, 0.04, 6, 32]} /><Mat c="#ff9f1c" glow /></mesh>)}</>}
    {e.kind === 'wolf' && on > 0 && <group position={[b[0], 0, b[1]]} rotation-y={Math.atan2(-b[0], -b[1])}>{[-0.28, 0, 0.28].map(x => <group key={x} position={[x, 0, 0]}>
      <Box s={[0.07, 1.1, 0.04]} c="#ff0a2a" glow position={[0, 0.85, 0]} rotation={[0, 0, 0.5]} /><Box s={[0.04, 0.3, 0.04]} c="#8b0010" glow position={[0.26, 0.22, 0]} /></group>)}</group>}
    {e.kind === 'alpha' && on > 0 && <Wave p={a} c="#ff1030" />}
    {e.kind === 'inherit' && <Wave p={a} c="#ffffff" />}
    {e.kind === 'sorc' && on > 0 && <><Wave p={b} c="#b14dff" />{[0, 1, 2, 3].map(i => <Ball key={i} r={e.evil ? 0.4 : 0.25} c={e.evil ? '#b14dff' : '#9ca3af'} glow={!!e.evil} o={0.7} position={[a[0] + Math.cos(i * 1.57) * 0.4, 2.6 + i * 0.25, a[1] + Math.sin(i * 1.57) * 0.4]} />)}</>}
    {e.kind === 'mirror' && on > 0 && <><Box s={[1, 1.5, 0.08]} c="#dbeafe" glow o={0.55} position={[b[0] * 0.9, 1.1, b[1] * 0.9]} rotation={[0, Math.atan2(-b[0], -b[1]), 0]} /><Line points={[[b[0], 1.6, b[1]], [a[0], 1.6, a[1]]]} color="#fff" lineWidth={3} /></>}
    {e.kind === 'pipe' && on > 0 && [b, b2].filter(Boolean).flatMap((p, k) => [0, 1, 2].map(i => <Html key={k + '-' + i} center position={[p[0] + Math.cos(i * 2.1), 1.2 + i * 0.4, p[1] + Math.sin(i * 2.1)]} zIndexRange={[6, 0]}><div className="mark notes">♪</div></Html>))}
    {e.kind === 'drain' && on > 0 && [-0.18, 0.18].map(x => <Ball key={x} r={0.13} c="#a855f7" glow position={[b[0] + x, 1.7, b[1]]} />)}
    {e.kind === 'bless' && on > 0 && <group position={[b[0], 0, b[1]]}><mesh position-y={2.5} rotation-x={Math.PI / 2}><torusGeometry args={[0.55, 0.08, 8, 32]} /><Mat c={e.bad ? '#dc2626' : '#ffd23f'} glow /></mesh><mesh position-y={1.6}><cylinderGeometry args={[0.7, 0.7, 3.2, 20, 1, true]} /><Mat c={e.bad ? '#ef4444' : '#fff3b0'} glow o={0.25} /></mesh></group>}
    {e.kind === 'aura' && e.special !== undefined && on > 0 && [0.9, 1.2].map(r => <mesh key={r} position={[b[0], 1.2, b[1]]} rotation-x={Math.PI / 2}><torusGeometry args={[r, 0.07, 8, 32]} /><Mat c={e.special ? '#a855f7' : '#f1f5f9'} glow o={e.special ? 1 : 0.5} /></mesh>)}
    {e.kind === 'hag' && on > 0 && <Wave p={b} c="#a3a3a3" />}
    {e.kind === 'incite' && on === 1 && <Html center position={[b[0], 3.2, b[1]]} zIndexRange={[6, 0]}><div className="mark">❗💢</div></Html>}
    {e.kind === 'sick' && on === 1 && [0, 1, 2, 3, 4].map(i => <Ball key={i} r={0.5} c="#65d46e" o={0.45} position={[a[0] + Math.cos(i * 1.26) * 0.7, 0.6 + i * 0.3, a[1] + Math.sin(i * 1.26) * 0.7]} />)}
    {e.kind === 'aura' && on === 1 && <Scan p={b} />}
    {e.kind === 'bell' && on > 0 && <Wave p={[0, 0]} c="#fbbf24" />}
    {e.kind === 'incite' && on > 0 && [-0.3, 0, 0.3].map(x => <Line key={x} points={[[a[0] + x, 4, a[1]], [b[0] + x, 1.6, b[1]]]} color="#e879f9" lineWidth={1} />)}
    {e.kind === 'mason' && on === 1 && <><Line points={[[a[0], 2.2, a[1]], [b[0], 2.2, b[1]]]} color="#facc15" lineWidth={3} /><Cone r={0.4} h={0.5} seg={4} c="#facc15" position={[a[0], 3.1, a[1]]} /></>}
    {e.kind === 'germ' && on === 1 && [...Array(10).keys()].map(i => <Ball key={i} r={0.45} c="#4ade80" o={0.45} position={[a[0] + Math.cos(i) * (0.5 + i * 0.18), 0.5 + (i % 4) * 0.4, a[1] + Math.sin(i) * (0.5 + i * 0.18)]} />)}
    {e.kind === 'sick' && on === 1 && <Html center position={[a[0], 3, a[1]]} zIndexRange={[6, 0]}><div className="mark">🤧💫</div></Html>}
    {e.kind === 'sober' && on === 1 && <><Html center position={[a[0], 3, a[1]]} zIndexRange={[6, 0]}><div className="mark">⭐💫⭐</div></Html><Box s={[0.2, 0.55, 0.2]} c="#3f6212" position={[a[0] + 0.9, 0.12, a[1]]} rotation={[0, 0, 1.57]} /></>}
    {e.kind === 'seer' && e.evil !== undefined && <Ball r={0.35} c={e.evil ? '#ff2e3f' : '#2f8dff'} glow position={[b[0], 3.8, b[1]]} />}
    {e.kind === 'cult' && <mesh position={[b[0], 0.1, b[1]]} rotation-x={Math.PI / 2}><torusGeometry args={[1.8, 0.1, 8, 32]} /><Mat c="#ffd23f" glow /></mesh>}
    {e.kind === 'turn' && [0, 1, 2, 3].map(i => <Ball key={i} r={0.6} c="#111" o={0.5} position={[b[0] + (i % 2 ? 0.5 : -0.5), 0.5 + i * 0.5, b[1]]} />)}
    {e.kind === 'bell' && <Cone r={0.6} h={0.8} c="#ffd23f" position={[0, 2.5, 0]} />}
  </group>;
}

// bay camera tới nhà mình khi đến lượt, sau 1,5 giây trả quyền xoay lại
function CameraRig({ focus }) {
  const { camera, controls } = useThree(), until = useRef(0);
  useEffect(() => { until.current = performance.now() + 1500; }, [focus?.[0], focus?.[1]]);
  useFrame(() => {
    if (!controls || performance.now() > until.current) return;
    const [x, z] = focus || [0, 0];
    camera.position.lerp({ x: focus ? x * 0.35 : 0, y: focus ? 9 : 17, z: focus ? z * 0.35 + 11 : 24 }, 0.07);
    controls.target.lerp({ x: x * 0.8, y: 0, z: z * 0.8 }, 0.07);
    controls.update();
  });
  return null;
}

export default function Village({ players, avatars, night, me, room, fx, onPick, mark }) {
  const n = players.length, R = Math.max(9, n * 0.55), inner = Math.max(3.6, n * 0.18);
  const colors = colorsOf(players);
  const index = Object.fromEntries(players.map((p, i) => [p.id, i]));
  const at = (id, r) => { const a = index[id] / n * Math.PI * 2; return [Math.sin(a) * r, Math.cos(a) * r]; };
  const house = id => at(id, R), door = id => at(id, R - 1.9);
  const modAt = [R * 0.55, R * 0.25];
  const stand = p => p.mod ? modAt : room?.exile === p.id ? at(p.id, R + 1.2) : room?.lynched?.includes(p.id) || room?.accused?.includes(p.id) ? [Math.max(0, (room.accused?.length ? room.accused : room.lynched).indexOf(p.id)) * 1.8, 2] : night ? door(p.id) : at(p.id, inner);
  const byId = id => players.find(p => p.id === id);
  const votes = Object.entries(room?.votes || {}).filter(([a, b]) => a in index && b in index);
  const effects = fx.filter(e => e.from in index && e.to in index);
  // kết quả của Thám Tử: đổi cả bầu trời trong vài giây
  const [sky, setSky] = useState(null), pi = effects.find(f => f.kind === 'pi' && f.evil !== undefined);
  useEffect(() => {
    if (!pi) return;
    const timers = [setTimeout(() => setSky(pi.evil ? 'omen' : 'calm'), RUN * 1000), setTimeout(() => setSky(null), RUN * 1000 + 4500)];
    return () => { timers.forEach(clearTimeout); setSky(null); };
  }, [pi?.key, pi?.evil]);
  const click = id => ev => { ev.stopPropagation(); onPick(id); };

  const tanner = room?.winner === 'chan_doi' && room.phase === 'ended' ? players.find(p => p.role === 'chan_doi' && room.lynched?.includes(p.id))?.id : null;
  const mode = sky || (night ? 'night' : ['vote', 'chosen', 'defense', 'judge', 'verdict'].includes(room?.phase) ? 'dusk' : 'day');

  return <Canvas shadows="soft" gl={{ toneMapping: NeutralToneMapping }} dpr={[1, 1.5]} camera={{ position: [0, 17, 24], fov: 45 }}>
    <AmazonEnvironment mode={mode} R={R} />
    <Campfire mode={mode} reach={R} />
    {tanner && <Fireworks />}
    {players.some(p => p.mod) && <Stump p={modAt} h={1} />}
    {room?.board && <Writer key={room.board.length} />}
    {room?.board && <group position={[0, 0, -3.4]}><mesh position-y={0.8}><cylinderGeometry args={[0.12, 0.14, 1.6, 10]} /><Mat c="#6f4518" /></mesh><RoundedBox args={[2.6, 1.2, 0.18]} radius={0.09} position={[0, 2, 0]}><Mat c="#a86b3c" /></RoundedBox>
      <Html center position={[0, 2, 0.2]} zIndexRange={[5, 0]}><div className="board">{room.board}</div></Html></group>}
    <Clearing R={R} inner={inner} />
    {/* khúc gỗ làm ghế cạnh lửa */}
    <mesh position={[0, 0.27, -2.3]} rotation-z={Math.PI / 2}><capsuleGeometry args={[0.27, 1.3, 8, 16]} /><Mat c="#9a6034" /></mesh>
    {players.map((p, i) => {
      const e = [...effects].reverse().find(f => f.from === p.id && (night || room?.phase === 'hunter' || ['shoot', 'inherit'].includes(f.kind)));
      const target = room?.votes?.[p.id];
      const stays = e && ['seer', 'shoot', 'cupid', 'turn', 'save', 'poison', 'alpha', 'soul', 'inherit', 'sick', 'sling', 'mason', 'germ', 'sober'].includes(e.kind);
      return <group key={p.id}>
        <CampTent position={house(p.id)} name={p.name} color={colors[p.id]} lit={mode === 'night' || mode === 'omen'} onClick={click(p.id)} />
        {(me?.masons?.includes(p.id) || me?.hood?.includes(p.id) || me?.hearts?.includes(p.id) || me?.pin === p.id || me?.notes?.includes(p.id) || me?.cult?.includes(p.id) || (me?.role === 'phan_boi' && me.mates.includes(p.id))) && <Html center position={[stand(p)[0], 3.7, stand(p)[1]]} zIndexRange={[6, 0]}><div className="mark">{me.hearts?.includes(p.id) && '💗'}{me.pin === p.id && '🎯'}{me.masons?.includes(p.id) && '🔺'}{me.hood?.includes(p.id) && '🔴'}{me.notes?.includes(p.id) && <span className="notes">♫♪</span>}{me.cult?.includes(p.id) && '🕯️'}{me.role === 'phan_boi' && me.mates.includes(p.id) && <span className="fang">🦷</span>}</div></Html>}
        {p.revealed && <Wave p={stand(p)} c="#ffd23f" />}
        {p.mayor && ['vote', 'judge'].includes(room?.phase) && <><Stump p={stand(p)} h={0.7} /><Html center position={[stand(p)[0], 4.4, stand(p)[1]]} zIndexRange={[6, 0]}><div className="card2 gold">PHIẾU ×2</div></Html></>}
        {p.id === me?.id && p.alive && ['vote', 'judge'].includes(room?.phase) && ['hoa_binh', 'ngo'].includes(me.role) && <Html center position={[stand(p)[0], 3.9, stand(p)[1]]} zIndexRange={[6, 0]}><div className={'card2 ' + me.role}>{me.role === 'ngo' ? 'TREO CỔ' : '🕊️ THA BỔNG'}</div></Html>}
        <Chibi home={stand(p)} color={colors[p.id]} tag={<div className={'tag' + (p.alive ? '' : ' gone')} style={{ '--c': colors[p.id] }}>
          <Ava src={avatars[p.id] || p.photo} name={p.name} color={colors[p.id]} size={n > 16 ? 22 : 28} />{n <= 12 && <span>{p.name}</span>}{p.mayor && '🏅'}{mark?.(p.id) && <button className="pick" aria-label={`${mark(p.id)} ${p.name}`} onClick={() => onPick(p.id)}>{mark(p.id)}</button>}</div>} night={night} bagAt={room?.muted === p.id ? 0 : effects.find(f => f.kind === 'mute' && f.to === p.id)?.at} lift={p.mod ? 1 : p.mayor && ['vote', 'judge'].includes(room?.phase) ? 0.7 : 0} tossed={room?.exile === p.id} alive={p.mod || p.id === tanner || byId(p.id).alive !== false} party={p.id === tanner} bandage={me?.wounded && p.id === me.id} cheer={me?.role === 'phan_boi' && p.id === me.id && effects.some(f => f.kind === 'wolf')} onClick={click(p.id)}
          action={e && { at: e.at, kind: e.kind, dest: stays ? null : e.kind === 'bell' ? [0, 1.5] : e.kind === 'incite' ? at(e.to, R - 1.5) : ['guard', 'mute', 'pi'].includes(e.kind) ? at(e.to, R - 3) : door(e.to), look: e.to === e.from ? null : house(e.to), bad: e.bad, dest2: e.kind === 'pipe' && e.to2 in index ? door(e.to2) : null, look2: e.to2 in index ? house(e.to2) : null }}
          face={target in index ? at(target, inner) : null}
          role={p.mod ? 'quan_tro' : p.mayor ? 'thi_truong' : night && me ? (p.id === me.id ? me.role : me.mates.includes(p.id) ? (me.role === 'ma_ca_rong' ? me.role : 'soi') : null) : e?.kind === 'shoot' ? 'tho_san' : e?.kind === 'inherit' ? me?.role : p.revealed ? 'hoang_tu' : null} />
      </group>;
    })}
    {effects.map(e => <Effect key={e.key} e={e} a={['shoot', 'soul'].includes(e.kind) ? at(e.from, night ? R - 1.9 : inner) : door(e.from)}
      b={e.kind === 'wolf' ? at(e.to, R - 1.3) : ['shoot', 'soul'].includes(e.kind) ? at(e.to, night ? R - 1.9 : inner) : e.kind === 'guard' ? at(e.to, R - 3.8) : ['seer', 'sorc'].includes(e.kind) ? house(e.to) : door(e.to)}
      b2={e.to2 in index ? (['cupid', 'pipe', 'sling'].includes(e.kind) ? door : house)(e.to2) : null} b3={e.to3 in index ? house(e.to3) : null} />)}
    {votes.map(([a, b]) => { const p = at(a, inner), q = at(b, inner);
      return <Line key={a} points={[[p[0], 1.6, p[1]], [(p[0] + q[0]) / 2, 3, (p[1] + q[1]) / 2], [q[0], 2.1, q[1]]]} color="#ef233c" lineWidth={3} />; })}
    {[...new Set(votes.map(v => v[1]))].map(id => { const q = at(id, inner);
      return <Html key={id} center position={[q[0], 3.5, q[1]]} zIndexRange={[6, 0]}><div className="sign">{votes.filter(v => v[1] === id).length} phiếu</div></Html>; })}
    <OrbitControls makeDefault maxPolarAngle={1.35} minDistance={6} maxDistance={50} />
    <CameraRig focus={me?.turn && night ? door(me.id) : null} />
  </Canvas>;
}
