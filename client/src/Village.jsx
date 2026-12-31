import { useRef, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html, Line } from '@react-three/drei';
import { play } from './sound.js';
import Scenery, { Smoke } from './Scenery.jsx';
import { Mat, Box, Ball, Cone, Chibi, RUN } from './Character.jsx';

function House({ pos, name, night, color, onClick }) {
  return <group position={[pos[0], 0, pos[1]]} rotation-y={Math.atan2(-pos[0], -pos[1])} onClick={onClick}>
    <Box s={[1.7, 1.4, 1.5]} c="#ffe8c2" position={[0, 0.7, 0]} />
    <Cone r={1.55} h={0.65} seg={4} c={color} position={[0, 1.7, 0]} rotation={[0, Math.PI / 4, 0]} />
    <Cone r={1.15} h={0.75} seg={4} c={color} position={[0, 2.15, 0]} rotation={[0, Math.PI / 4, 0]} />
    <Box s={[0.28, 0.9, 0.28]} c="#9c6644" position={[0.5, 2, -0.3]} />
    {[-0.55, 0.55].map(x => <Box key={x} s={[0.36, 0.36, 0.05]} c={night ? '#ffd166' : '#bde0fe'} glow={night} position={[x, 0.85, 0.77]} />)}
    <Box s={[0.5, 0.8, 0.05]} c="#8a5a35" position={[0, 0.4, 0.77]} />
    <Ball r={0.14} c="#ffb83d" glow={night} position={[0.5, 0.95, 0.85]} />
    <Html center position={[0, 2.8, 0]} zIndexRange={[5, 0]}><div className="sign">{name}</div></Html>
  </group>;
}

// hiệu ứng hiện ra sau khi nhân vật tới nơi; vật ném/bắn bay từ a tới b
function Effect({ e, a, b, b2, b3 }) {
  const root = useRef(), shot = useRef(), pop = useRef();
  const flies = ['save', 'poison', 'shoot', 'cupid'].includes(e.kind), wait = e.kind === 'shoot' ? 0.4 : RUN;
  useEffect(() => {
    const name = { wolf: 'wolfBite', save: 'potion', poison: 'potion', guard: 'shieldActivate', shoot: 'gunshot', seer: 'crystalChime', pi: 'crystalChime', bell: 'gavel' }[e.kind] || 'transformPop';
    const timer = setTimeout(() => play(name), Math.max(0, wait * 1000 - (performance.now() - e.at)));
    return () => clearTimeout(timer);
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
    {flies && <group ref={shot}><Ball r={e.kind === 'shoot' ? 0.15 : 0.3} glow c={{ save: '#4dff9d', poison: '#b14dff', shoot: '#ff8a1f', cupid: '#ff5c8a' }[e.kind]} />{['save', 'poison'].includes(e.kind) && <Box s={[0.16, 0.3, 0.16]} c="#fff" position={[0, 0.35, 0]} />}</group>}
    {e.kind === 'shoot' && [0, 1, 2, 3, 4].map(i => <Ball key={i} r={0.1} c="#ffd000" glow position={[a[0] + Math.cos(i * 1.26) * 0.45, 1.2 + Math.sin(i * 1.26) * 0.45, a[1]]} />)}
    {e.kind === 'shoot' && <Line points={[[a[0], 1.2, a[1]], [b[0], 1.2, b[1]]]} color="#ffcc33" lineWidth={3} />}
    {e.kind === 'wolf' && [-0.3, 0, 0.3].map(x => <Line key={x} color="#e0102a" lineWidth={6}
      points={[[b[0] + x - 0.2, 1.7, b[1]], [b[0] + x + 0.2, 0.4, b[1]]]} />)}
    <group ref={pop} position={at}>
      {e.kind === 'guard' && <><Ball r={2} c="#4db8ff" glow o={0.22} /><mesh position-y={0.1} rotation-x={Math.PI / 2}><torusGeometry args={[2.1, 0.09, 8, 40]} /><Mat c="#7df9ff" glow /></mesh></>}
      {e.kind === 'poison' && [0, 1, 2, 3, 4, 5].map(i => <Ball key={i} r={0.55} c={i % 2 ? '#8e3bd1' : '#39d98a'} o={0.45} position={[Math.cos(i) * 0.7, 0.5 + i * 0.25, Math.sin(i) * 0.7]} />)}
    </group>
    {e.kind === 'seer' && e.evil !== undefined && <Ball r={0.35} c={e.evil ? '#ff2e3f' : '#2f8dff'} glow position={[b[0], 3.8, b[1]]} />}
    {(e.kind === 'mute' || e.kind === 'charm') && [b, b2].filter(Boolean).map((p, i) => <Ball key={i} r={0.25} c={e.kind === 'mute' ? '#555' : '#ffd23f'} glow position={[p[0], 3.8, p[1]]} />)}
    {e.kind === 'pi' && [b, b2, b3].filter(Boolean).map((p, i) => <Ball key={i} r={0.4} c={e.evil ? '#2f8dff' : '#ffffff'} glow position={[p[0], 3.8, p[1]]} />)}
    {e.kind === 'cult' && <mesh position={[b[0], 0.1, b[1]]} rotation-x={Math.PI / 2}><torusGeometry args={[1.8, 0.1, 8, 32]} /><Mat c="#ff3b30" glow /></mesh>}
    {e.kind === 'turn' && [0, 1, 2, 3].map(i => <Ball key={i} r={0.6} c="#111" o={0.5} position={[b[0] + (i % 2 ? 0.5 : -0.5), 0.5 + i * 0.5, b[1]]} />)}
    {e.kind === 'charm' && [0, 1, 2, 3].map(i => <Ball key={'n' + i} r={0.14} c="#ffd23f" glow position={[b[0] + Math.cos(i * 1.57) * 1.4, 2 + i * 0.3, b[1] + Math.sin(i * 1.57) * 1.4]} />)}
    {e.kind === 'bell' && <Cone r={0.6} h={0.8} c="#ffd23f" position={[0, 2.5, 0]} />}
    {e.kind === 'cupid' && b2 && <><Line points={[[b[0], 3, b[1]], [b2[0], 3, b2[1]]]} color="#ff5c8a" lineWidth={4} />
      {[b, b2].map((p, i) => <Ball key={i} r={0.3} c="#ff5c8a" glow position={[p[0], 3, p[1]]} />)}</>}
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

const COLORS = ['#ef476f', '#ffb703', '#06d6a0', '#3a86ff', '#9b5de5', '#fb5607'];
export default function Village({ players, night, me, room, fx, onPick }) {
  const n = players.length, R = Math.max(9, n * 0.55), inner = Math.max(3.6, n * 0.18);
  const index = Object.fromEntries(players.map((p, i) => [p.id, i]));
  const at = (id, r) => { const a = index[id] / n * Math.PI * 2; return [Math.sin(a) * r, Math.cos(a) * r]; };
  const house = id => at(id, R), door = id => at(id, R - 1.9);
  const stand = p => room?.lynched?.includes(p.id) || room?.accused?.includes(p.id) ? [0, 1] : night ? door(p.id) : at(p.id, inner);
  const byId = id => players.find(p => p.id === id);
  const votes = Object.entries(room?.votes || {}).filter(([a, b]) => a in index && b in index);
  const effects = fx.filter(e => e.from in index && e.to in index);
  const click = id => ev => { ev.stopPropagation(); onPick(id); };

  const mode = night ? 'night' : ['vote', 'judge', 'verdict'].includes(room?.phase) ? 'dusk' : 'day';

  return <Canvas dpr={[1, 1.5]} camera={{ position: [0, 17, 24], fov: 45 }}>
    <Scenery mode={mode} R={R} />
    <Smoke spots={players.map(p => { const [x, z] = house(p.id); return [x * 1.02, z * 1.02]; })} />
    <mesh rotation-x={-Math.PI / 2}><circleGeometry args={[R + 4, 64]} /><Mat c="#7ccf5a" /></mesh>
    <mesh rotation-x={-Math.PI / 2} position-y={0.02}><circleGeometry args={[inner + 1.5, 48]} /><Mat c="#e6cc98" /></mesh>
    <Box s={[1.6, 0.4, 1]} c="#a86b3c" position={[0, 0.2, -2.2]} />
    {players.map((p, i) => {
      const e = night || room?.phase === 'hunter' ? [...effects].reverse().find(f => f.from === p.id) : null;
      const target = room?.votes?.[p.id];
      const stays = e && ['seer', 'shoot', 'cupid', 'pi', 'turn'].includes(e.kind);
      return <group key={p.id}>
        <House pos={house(p.id)} name={p.name} night={night} color={COLORS[i % 6]} onClick={click(p.id)} />
        {p.mayor && <Html center position={[...at(p.id, night ? R - 1.9 : inner)].flatMap((v, i) => i ? [2.4, v] : [v])} zIndexRange={[6, 0]}>🏅</Html>}
        <Chibi home={stand(p)} color={COLORS[i % 6]} night={night} alive={byId(p.id).alive !== false} onClick={click(p.id)}
          action={e && { at: e.at, kind: e.kind, dest: stays ? null : e.kind === 'bell' ? [0, 1.5] : door(e.to), look: house(e.to) }}
          face={target in index ? at(target, inner) : null}
          role={night && me ? (p.id === me.id ? me.role : me.mates.includes(p.id) ? 'soi' : null) : e?.kind === 'shoot' ? 'tho_san' : p.revealed ? 'hoang_tu' : null} />
      </group>;
    })}
    {effects.map(e => <Effect key={e.key} e={e} a={e.kind === 'shoot' ? at(e.from, inner) : door(e.from)}
      b={e.kind === 'shoot' ? at(e.to, inner) : ['seer', 'mute', 'charm', 'cupid', 'guard', 'pi', 'cult'].includes(e.kind) ? house(e.to) : door(e.to)}
      b2={e.to2 in index ? house(e.to2) : null} b3={e.to3 in index ? house(e.to3) : null} />)}
    {votes.map(([a, b]) => { const p = at(a, inner), q = at(b, inner);
      return <Line key={a} points={[[p[0], 1.6, p[1]], [(p[0] + q[0]) / 2, 3, (p[1] + q[1]) / 2], [q[0], 2.1, q[1]]]} color="#ef233c" lineWidth={3} />; })}
    {[...new Set(votes.map(v => v[1]))].map(id => { const q = at(id, inner);
      return <Html key={id} center position={[q[0], 2.7, q[1]]} zIndexRange={[6, 0]}><div className="sign">{votes.filter(v => v[1] === id).length} phiếu</div></Html>; })}
    <OrbitControls makeDefault maxPolarAngle={1.35} minDistance={6} maxDistance={50} />
    <CameraRig focus={me?.turn && night ? door(me.id) : null} />
  </Canvas>;
}
