import { useRef, useEffect, useState, useMemo, useLayoutEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html, Line, RoundedBox } from '@react-three/drei';
import { Object3D, Color, NeutralToneMapping, RingGeometry, BufferAttribute, MathUtils, CylinderGeometry, SphereGeometry, BoxGeometry } from 'three';
import { play } from './sound.js';
import AmazonEnvironment from './AmazonEnvironment.jsx';
import Campfire from './Campfire.jsx';
import CampTent, { PLAYER_COLORS } from './CampTent.jsx';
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

/* ---------- sân đá cổ nhiều lớp ---------- */
const STONE_GEO = new CylinderGeometry(0.94, 1.04, 1, 7, 1);
const MOSS_GEO = new SphereGeometry(1, 9, 6);
const RUNE_POST_GEO = new CylinderGeometry(0.13, 0.22, 1.46, 8, 3);
const RUNE_CAP_GEO = new SphereGeometry(1, 9, 7);
const RUNE_BAR_GEO = new BoxGeometry(0.19, 0.026, 0.018);
const instanceObject = new Object3D(), instanceTint = new Color();

function InstanceLayer({ items, geometry, roughness = 0.92, metalness = 0 }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const mesh = ref.current;
    items.forEach(({ p, s, c, r = [0, 0, 0] }, i) => {
      instanceObject.position.set(...p);
      instanceObject.scale.set(...s);
      instanceObject.rotation.set(...r);
      instanceObject.updateMatrix();
      mesh.setMatrixAt(i, instanceObject.matrix);
      mesh.setColorAt(i, instanceTint.set(c));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);
  return <instancedMesh ref={ref} args={[geometry, undefined, items.length]} castShadow receiveShadow>
    <meshStandardMaterial roughness={roughness} metalness={metalness} />
  </instancedMesh>;
}

function makePavers(radius) {
  const items = [], moss = [], bands = Math.max(2, Math.ceil((radius - 2.65) / 0.82));
  const stones = ['#777d75', '#85877a', '#969487', '#777f72', '#a19a88', '#687568', '#898d82'];
  for (let band = 0; band < bands; band++) {
    const r0 = 2.95 + band * 0.82;
    if (r0 > radius - 0.18) break;
    const count = Math.max(14, Math.round(Math.PI * 2 * r0 / 0.79));
    for (let i = 0; i < count; i++) {
      const seed = Math.sin((band + 3) * 91.7 + i * 17.13) * 43758.5;
      const rand = seed - Math.floor(seed);
      const a = (i + (band % 2) * 0.5) / count * Math.PI * 2 + (rand - 0.5) * 0.018;
      const r = r0 + (rand - 0.5) * 0.12;
      const y = 0.11 + (Math.sin(i * 7.1 + band * 2.3) * 0.018);
      const scaleX = 0.42 + rand * 0.07, scaleZ = 0.36 + (1 - rand) * 0.08;
      items.push({ p: [Math.sin(a) * r, y, Math.cos(a) * r], s: [scaleX, 0.16 + rand * 0.055, scaleZ], c: stones[(i * 3 + band * 2) % stones.length], r: [Math.sin(i * 2.7) * 0.025, a + rand * 0.5, Math.cos(i * 1.9) * 0.025] });
      if ((i + band) % 3 === 0) {
        const ma = a + (rand - 0.5) * 0.09, mr = r + (rand - 0.5) * 0.34;
        moss.push({ p: [Math.sin(ma) * mr, 0.205 + rand * 0.012, Math.cos(ma) * mr], s: [0.12 + rand * 0.12, 0.018, 0.065 + rand * 0.045], c: ['#315d3d', '#426d42', '#527c49'][i % 3], r: [0, ma, (rand - 0.5) * 0.2] });
      }
    }
  }
  const rim = [];
  const rimCount = Math.max(28, Math.round(Math.PI * 2 * radius / 0.72));
  for (let i = 0; i < rimCount; i++) {
    const a = i / rimCount * Math.PI * 2, j = Math.sin(i * 4.7) * 0.04;
    rim.push({ p: [Math.sin(a) * (radius + 0.14 + j), 0.16, Math.cos(a) * (radius + 0.14 + j)], s: [0.5, 0.25, 0.34], c: i % 3 ? '#777d72' : '#989583', r: [0, a, 0] });
  }
  return { items, moss, rim };
}

function SummoningCircle({ mode }) {
  const outer = useRef(), inner = useRef(), sigils = useRef([]), pulse = useRef(0);
  useFrame(({ clock }, dt) => {
    pulse.current = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 1.45);
    const night = mode === 'night' || mode === 'omen';
    const k = night ? 0.26 + pulse.current * 0.34 : 0.09 + pulse.current * 0.1;
    if (outer.current) outer.current.material.opacity = k;
    if (inner.current) inner.current.material.opacity = k * 0.75;
    sigils.current.forEach((m, i) => { if (m) m.material.opacity = k * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 2.1 + i)); });
  });
  return <group position={[0, 0.19, 0]}>
    <mesh ref={outer} rotation-x={Math.PI / 2}><torusGeometry args={[2.55, 0.035, 8, 96]} /><meshBasicMaterial color="#70e7bd" transparent opacity={0.2} toneMapped={false} depthWrite={false} /></mesh>
    <mesh ref={inner} rotation-x={Math.PI / 2}><torusGeometry args={[2.28, 0.022, 8, 96]} /><meshBasicMaterial color="#f3ca70" transparent opacity={0.12} toneMapped={false} depthWrite={false} /></mesh>
    {Array.from({ length: 12 }, (_, i) => {
      const a = i / 12 * Math.PI * 2;
      return <group key={i} position={[Math.sin(a) * 2.42, 0.018, Math.cos(a) * 2.42]} rotation-y={a}>
        <mesh ref={e => (sigils.current[i] = e)}><boxGeometry args={[0.27, 0.018, 0.055]} /><meshBasicMaterial color="#b8f1b3" transparent opacity={0.16} toneMapped={false} /></mesh>
        <mesh position={[0, 0.002, 0.105]} rotation-y={Math.PI / 4}><boxGeometry args={[0.11, 0.016, 0.045]} /><meshBasicMaterial color="#c7a96a" /></mesh>
      </group>;
    })}
  </group>;
}

function AncientArena({ inner, R, mode }) {
  // sàn đá vươn tới vòng di chuyển ban đêm nhưng vẫn chừa chỗ cho lều quanh rìa
  const radius = Math.max(5.15, inner + 1.65, R - 2.15);
  const layout = useMemo(() => makePavers(radius), [radius]);
  return <group>
    <mesh position-y={0.025} rotation-x={-Math.PI / 2} receiveShadow>
      <circleGeometry args={[2.98, 72]} /><meshStandardMaterial color="#726e5d" roughness={1} />
    </mesh>
    <InstanceLayer items={layout.items} geometry={STONE_GEO} />
    <InstanceLayer items={layout.moss} geometry={MOSS_GEO} roughness={1} />
    <InstanceLayer items={layout.rim} geometry={STONE_GEO} roughness={0.96} />
    <mesh position-y={0.045} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[radius + 0.38, radius + 0.72, 96]} /><meshStandardMaterial color="#4a5545" roughness={1} />
    </mesh>
    <mesh position-y={0.065} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[radius + 0.82, radius + 1.02, 96]} /><meshStandardMaterial color="#65735a" roughness={1} />
    </mesh>
    <mesh position={[0, 0.17, 0]} rotation-x={Math.PI / 2}>
      <torusGeometry args={[radius + 0.55, 0.085, 6, 96]} /><meshStandardMaterial color="#52624d" roughness={0.95} />
    </mesh>
    <mesh position={[0, 0.13, 0]} rotation-x={Math.PI / 2}>
      <torusGeometry args={[radius + 0.93, 0.052, 6, 96]} /><meshStandardMaterial color="#7b8069" roughness={0.97} />
    </mesh>
    <SummoningCircle mode={mode} />
  </group>;
}

function RunePerimeter({ R }) {
  const layers = useMemo(() => {
    const body = [], caps = [], runes = [], moss = [];
    for (let i = 0; i < 22; i++) {
      const a = i / 22 * Math.PI * 2, radius = R + 1.45 + Math.sin(i * 2.7) * 0.12;
      const x = Math.sin(a) * radius, z = Math.cos(a) * radius, rot = -a;
      body.push({ p: [x, 0.73, z], s: [1, 1, 1], c: i % 3 ? '#76502f' : '#89613a', r: [0, rot, 0] });
      caps.push({ p: [x, 1.49, z], s: [0.19, 0.19, 0.19], c: '#9b7549' });
      [0.48, 0.73, 0.98].forEach((y, j) => {
        const rz = (j - 1) * 0.2, dz = 0.132;
        runes.push({ p: [x - Math.sin(a) * dz, y, z + Math.cos(a) * dz], s: [j === 1 ? 0.3 : 1, 1, 1], c: '#c5a66a', r: [0, rot, rz] });
      });
      const lx = 0.16, lz = 0.08;
      moss.push({ p: [x + Math.cos(a) * lx - Math.sin(a) * lz, 0.08, z + Math.sin(a) * lx + Math.cos(a) * lz], s: [0.22, 0.07, 0.13], c: '#416a40', r: [0, rot, 0] });
    }
    return { body, caps, runes, moss };
  }, [R]);
  return <group>
    <InstanceLayer items={layers.body} geometry={RUNE_POST_GEO} roughness={0.9} />
    <InstanceLayer items={layers.caps} geometry={RUNE_CAP_GEO} roughness={0.82} />
    <InstanceLayer items={layers.runes} geometry={RUNE_BAR_GEO} roughness={0.75} />
    <InstanceLayer items={layers.moss} geometry={MOSS_GEO} roughness={1} />
  </group>;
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

// Bộ đo chạy ngay trong render loop của Three.js; chỉ bật khi URL có ?perf=1.
function FrameStats({ enabled, players }) {
  const [sample, setSample] = useState(null);
  const elapsed = useRef(0), frames = useRef([]);
  const gl = useThree(state => state.gl);
  useFrame((_, delta) => {
    if (!enabled) return;
    frames.current.push(Math.min(delta, 0.25) * 1000);
    elapsed.current += delta;
    if (elapsed.current < 1) return;
    const sorted = [...frames.current].sort((a, b) => a - b);
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || 0;
    setSample({ fps: frames.current.length / elapsed.current, p95, calls: gl.info.render.calls, triangles: gl.info.render.triangles });
    frames.current = []; elapsed.current = 0;
  });
  if (!enabled || !sample) return null;
  return <Html fullscreen zIndexRange={[100, 0]}>
    <div className="perf-hud" aria-live="off">
      <b>PERF · {players} nhân vật</b>
      <span>{sample.fps.toFixed(1)} FPS</span>
      <span>Frame p95: {sample.p95.toFixed(1)} ms</span>
      <span>Draw calls: {sample.calls} · Triangles: {sample.triangles.toLocaleString('vi-VN')}</span>
    </div>
  </Html>;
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

export default function Village({ players, night, me, room, fx, onPick }) {
  const n = Math.max(1, players.length);
  // Tính theo độ dài dây cung: hai tâm nhân vật luôn cách nhau ít nhất 2.05 world units.
  // Bán kính vòng đứng tăng theo số người nhưng toàn bộ người chơi vẫn nằm trên một vòng.
  const minPlayerGap = 2.05;
  const spacingRadius = n <= 1 ? 4.25 : minPlayerGap / (2 * Math.sin(Math.PI / n));
  const standRadius = Math.max(4.25, spacingRadius);
  const inner = standRadius, R = standRadius + 2.8; // tách vòng đứng ban ngày, vòng cửa lều ban đêm và vòng lều ngoài cùng
  const index = useMemo(() => Object.fromEntries(players.map((p, i) => [p.id, i])), [players]);
  const playerById = useMemo(() => new Map(players.map(p => [p.id, p])), [players]);
  const at = (id, r) => { const a = index[id] / n * Math.PI * 2; return [Math.sin(a) * r, Math.cos(a) * r]; };
  const house = id => at(id, R), door = id => at(id, R - 1.9);
  const moderator = players.find(p => p.mod);
  const stand = p => night ? door(p.id) : at(p.id, inner); // mọi ghế, gồm cả Quản Trò, luôn nằm trên một vòng
  const byId = id => playerById.get(id);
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

  const perfEnabled = new URLSearchParams(location.search).get('perf') === '1';
  // 30 người: tắt shadow-map nhiều pass và giới hạn pixel ratio để giữ GPU budget.
  return <Canvas shadows={n <= 12 ? 'soft' : false} gl={{ antialias: true, alpha: false, powerPreference: 'high-performance', toneMapping: NeutralToneMapping }} dpr={n <= 12 ? [1, 1.5] : [0.85, 1.25]} camera={{ position: [0, Math.max(22, R * 1.85), Math.max(26, R * 2.6)], fov: 40 }}>
    <AmazonEnvironment mode={mode} R={R} />
    <Campfire mode={mode} reach={R} />
    {tanner && <Fireworks />}
    {moderator && <Stump p={stand(moderator)} h={1} />}
    {room?.board && <Writer key={room.board.length} />}
    {room?.board && <group position={[0, 0, -3.4]}><mesh position-y={0.8}><cylinderGeometry args={[0.12, 0.14, 1.6, 10]} /><Mat c="#6f4518" /></mesh><RoundedBox args={[2.6, 1.2, 0.18]} radius={0.09} position={[0, 2, 0]}><Mat c="#a86b3c" /></RoundedBox>
      <Html center position={[0, 2, 0.2]} zIndexRange={[5, 0]}><div className="board">{room.board}</div></Html></group>}
    <Clearing R={R} inner={inner} />
    <AncientArena inner={inner} R={R} mode={mode} />
    <RunePerimeter R={R} />
    {/* khúc gỗ làm ghế cạnh lửa */}
    <mesh position={[0, 0.27, -2.3]} rotation-z={Math.PI / 2}><capsuleGeometry args={[0.27, 1.3, 8, 16]} /><Mat c="#9a6034" /></mesh>
    {players.map((p, i) => {
      const e = [...effects].reverse().find(f => f.from === p.id && (night || room?.phase === 'hunter' || ['shoot', 'inherit'].includes(f.kind)));
      const target = room?.votes?.[p.id];
      const incoming = [...effects].reverse().find(f => f.to === p.id && f.from !== p.id && ['wolf', 'shoot', 'poison', 'drain', 'mute', 'sling', 'incite'].includes(f.kind));
      const stays = e && ['seer', 'shoot', 'cupid', 'turn', 'save', 'poison', 'alpha', 'soul', 'inherit', 'sick', 'sling', 'mason', 'germ', 'sober'].includes(e.kind);
      return <group key={p.id}>
        <CampTent position={house(p.id)} name={p.name} color={p.color || PLAYER_COLORS[i % PLAYER_COLORS.length]} lit={mode === 'night' || mode === 'omen'} onClick={click(p.id)} />
        {(me?.masons?.includes(p.id) || me?.hood?.includes(p.id) || me?.hearts?.includes(p.id) || me?.pin === p.id || me?.notes?.includes(p.id) || me?.cult?.includes(p.id) || (me?.role === 'phan_boi' && me.mates.includes(p.id))) && <Html center position={[stand(p)[0] * 1.07, 3.15, stand(p)[1] * 1.07]} zIndexRange={[6, 0]}><div className="mark">{me.hearts?.includes(p.id) && '💗'}{me.pin === p.id && '🎯'}{me.masons?.includes(p.id) && '🔺'}{me.hood?.includes(p.id) && '🔴'}{me.notes?.includes(p.id) && <span className="notes">♫♪</span>}{me.cult?.includes(p.id) && '🕯️'}{me.role === 'phan_boi' && me.mates.includes(p.id) && <span className="fang">🦷</span>}</div></Html>}
        {p.revealed && <Wave p={stand(p)} c="#ffd23f" />}
        {p.mayor && ['vote', 'judge'].includes(room?.phase) && <><Stump p={stand(p)} h={0.7} /><Html center position={[stand(p)[0], 3.9, stand(p)[1]]} zIndexRange={[6, 0]}><div className="card2 gold">PHIẾU ×2</div></Html></>}
        {p.id === me?.id && p.alive && ['vote', 'judge'].includes(room?.phase) && ['hoa_binh', 'ngo'].includes(me.role) && <Html center position={[stand(p)[0], 3.4, stand(p)[1]]} zIndexRange={[6, 0]}><div className={'card2 ' + me.role}>{me.role === 'ngo' ? 'TREO CỔ' : '🕊️ THA BỔNG'}</div></Html>}
        {p.mayor && <Html center position={[...at(p.id, night ? R - 1.9 : inner)].flatMap((v, i) => i ? [2.4, v] : [v])} zIndexRange={[6, 0]}>🏅</Html>}
        <Chibi home={stand(p)} color={p.color || PLAYER_COLORS[i % PLAYER_COLORS.length]} characterModel={p.character || 'procedural'} night={night} hitAt={incoming?.key} bagAt={room?.muted === p.id ? 0 : effects.find(f => f.kind === 'mute' && f.to === p.id)?.at} lift={p.mod ? 1 : p.mayor && ['vote', 'judge'].includes(room?.phase) ? 0.7 : 0} tossed={room?.exile === p.id} alive={p.mod || p.id === tanner || byId(p.id).alive !== false} party={p.id === tanner} bandage={me?.wounded && p.id === me.id} cheer={me?.role === 'phan_boi' && p.id === me.id && effects.some(f => f.kind === 'wolf')} onClick={click(p.id)}
          action={e && { at: e.at, kind: e.kind, dest: stays ? null : e.kind === 'bell' ? [0, 1.5] : e.kind === 'incite' ? at(e.to, R - 1.5) : ['guard', 'mute', 'pi'].includes(e.kind) ? at(e.to, R - 3) : door(e.to), look: e.to === e.from ? null : house(e.to), bad: e.bad, dest2: e.kind === 'pipe' && e.to2 in index ? door(e.to2) : null, look2: e.to2 in index ? house(e.to2) : null }}
          face={target in index ? at(target, inner) : null}
          role={p.mod ? 'quan_tro' : p.mayor ? 'thi_truong' : p.id === me?.id ? me?.role : night && me ? (me.mates?.includes(p.id) ? (me.role === 'ma_ca_rong' ? me.role : 'soi') : null) : p.role || (e?.kind === 'shoot' ? 'tho_san' : e?.kind === 'inherit' ? me?.role : null)} />
      </group>;
    })}
    {effects.map(e => <Effect key={e.key} e={e} a={['shoot', 'soul'].includes(e.kind) ? at(e.from, night ? R - 1.9 : inner) : door(e.from)}
      b={e.kind === 'wolf' ? at(e.to, R - 1.3) : ['shoot', 'soul'].includes(e.kind) ? at(e.to, night ? R - 1.9 : inner) : e.kind === 'guard' ? at(e.to, R - 3.8) : ['seer', 'sorc'].includes(e.kind) ? house(e.to) : door(e.to)}
      b2={e.to2 in index ? (['cupid', 'pipe', 'sling'].includes(e.kind) ? door : house)(e.to2) : null} b3={e.to3 in index ? house(e.to3) : null} />)}
    {votes.map(([a, b]) => { const p = at(a, inner), q = at(b, inner);
      return <Line key={a} points={[[p[0], 1.6, p[1]], [(p[0] + q[0]) / 2, 3, (p[1] + q[1]) / 2], [q[0], 2.1, q[1]]]} color="#ef233c" lineWidth={3} />; })}
    {[...new Set(votes.map(v => v[1]))].map(id => { const q = at(id, inner);
      return <Html key={id} center position={[q[0] * 1.09, 3.15, q[1] * 1.09]} zIndexRange={[6, 0]}><div className="sign">{votes.filter(v => v[1] === id).length} phiếu</div></Html>; })}
    <OrbitControls makeDefault enableDamping dampingFactor={0.085} rotateSpeed={0.58} zoomSpeed={0.78} enablePan={false} minPolarAngle={0.48} maxPolarAngle={1.24} minDistance={8} maxDistance={Math.max(46, R * 3.2)} />
    <CameraRig focus={me?.turn && night ? door(me.id) : null} />
    <FrameStats enabled={perfEnabled} players={players.length} />
  </Canvas>;
}
