// Lều cắm trại theo màu người chơi: vải bạt phồng, cửa vén hai bên, cọc gỗ, dây neo, đèn lồng và bảng tên.
// Phần tĩnh được gộp thành vài khối để 30 lều vẫn nhẹ máy.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { spring } from './bounce.js';

// 30 màu cho tối đa 30 người, xếp xen kẽ để hai lều cạnh nhau khác hẳn nhau
export const PLAYER_COLORS = ['#ef3b4a', '#2f7df6', '#ffc61a', '#9b4dff', '#ff7a1a', '#12c2b0', '#ff5fa8', '#8ee02a', '#38c6ff', '#b5651d',
  '#c81e78', '#f2f2f2', '#4b4ad9', '#ff8f7a', '#0f8a6a', '#d9a5ff', '#a8202f', '#ffee8a', '#1c4f9c', '#7fe8c4',
  '#4a4f5c', '#d4a96a', '#ff3df2', '#6b8e23', '#9fd4ff', '#ffb347', '#6a2c91', '#007f99', '#1f9d2f', '#9aa6b8'];

const W = 1.1, H = 1.75, BACK = -1.05, FRONT = 0.7;
const v3 = (...a) => new THREE.Vector3(...a);
const mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);

// tô màu cho một khối để gộp chung nhiều khối vào một lần vẽ
function part(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(color), a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const rod = (a, b, r, color) => {
  const d = v3(...b).sub(v3(...a)), g = new THREE.CylinderGeometry(r, r, d.length(), 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), d.clone().normalize()));
  g.translate(...v3(...a).addScaledVector(d, 0.5).toArray());
  return part(g, color);
};
const knob = (at, r, color) => part(new THREE.SphereGeometry(r, 8, 6).translate(...at), color);

/* ---------- thân lều ---------- */
// mặt cắt vòm: u chạy 0→1 từ chân trái sang chân phải; t chạy 0→1 từ đuôi lều ra cửa
function surface(u, t) {
  const x = -Math.cos(Math.PI * u), y = Math.max(0, 1 - Math.abs(x) ** 1.7) ** 0.8;
  const round = t < 0.45 ? Math.sqrt(Math.max(0, 1 - ((0.45 - t) / 0.45) ** 2)) : 1; // đuôi bo tròn
  const puff = 1 + 0.065 * Math.abs(Math.sin(Math.PI * 3 * u)) + 0.026 * Math.sin(Math.PI * t);
  const belly = Math.sin(Math.PI * t) * Math.pow(Math.max(0, 1 - Math.abs(x)), 1.3);
  const sag = 0.072 * belly + 0.014 * Math.sin(u * Math.PI * 10 + t * 4.5) * belly;
  const crease = 0.012 * Math.sin(u * Math.PI * 20 + t * 3.2) * Math.sin(Math.PI * t) * Math.pow(Math.sin(Math.PI * u), 1.4);
  const ripple = 0.012 * Math.sin(u * Math.PI * 6 + t * 8) * Math.sin(Math.PI * t) * Math.sin(Math.PI * u);
  return v3(x * W * puff * round + ripple, y * H * puff * round ** 0.8 - sag + crease, BACK + (FRONT - BACK) * t);
}
function shell(color) {
  const NU = 56, NT = 30, pos = [], uv = [], col = [], index = [], light = mix(color, '#ffffff', 0.22), base = new THREE.Color(color);
  for (let j = 0; j <= NT; j++) for (let i = 0; i <= NU; i++) {
    const u = i / NU, t = (j / NT) ** 1.4;
    pos.push(...surface(u, t).toArray()); uv.push(u * 4, t * 2);
    (u > 0.33 && u < 0.67 ? light : base).toArray(col, col.length);
    if (i < NU && j < NT) { const a = j * (NU + 1) + i; index.push(a, a + NU + 1, a + 1, a + 1, a + NU + 1, a + NU + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index); g.computeVertexNormals();
  return g.toNonIndexed();
}
const curve = (fn, n = 24) => new THREE.CatmullRomCurve3(Array.from({ length: n + 1 }, (_, i) => fn(i / n)));
const tube = (fn, r, color) => part(new THREE.TubeGeometry(curve(fn), 24, r, 6), color);

/* ---------- mặt trước ---------- */
function doorShape() {
  const s = new THREE.Shape(); s.moveTo(-0.46, 0); s.quadraticCurveTo(-0.45, 0.92, 0, 1.2); s.quadraticCurveTo(0.45, 0.92, 0.46, 0); return s;
}
// tấm rèm cửa vén sang một bên (side = -1 trái, 1 phải)
function flap(side, color) {
  const s = new THREE.Shape(), m = x => x * side;
  s.moveTo(m(0.02), 1.22); s.quadraticCurveTo(m(0.4), 1.15, m(0.52), 0.98); s.quadraticCurveTo(m(0.74), 0.7, m(0.6), 0.5);
  s.quadraticCurveTo(m(0.78), 0.28, m(0.76), 0.03); s.lineTo(m(0.46), 0.03); s.quadraticCurveTo(m(0.42), 0.3, m(0.5), 0.5); s.quadraticCurveTo(m(0.4), 0.92, m(0.02), 1.22);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelThickness: 0.045, bevelSize: 0.03, bevelSegments: 2, curveSegments: 6 });
  return part(g.translate(0, 0, FRONT + 0.05), color);
}

function buildCloth(color) {
  const accent = mix(color, '#ffffff', 0.6), deep = mix(color, '#000000', 0.25);
  const front = new THREE.Shape(Array.from({ length: 37 }, (_, i) => { const p = surface(i / 36, 1); return new THREE.Vector2(p.x, p.y); }));
  return mergeGeometries([
    shell(color),
    part(new THREE.ShapeGeometry(front).translate(0, 0, FRONT - 0.01), mix(color, '#fff2d8', 0.45)),
    tube(u => surface(u, 1), 0.085, accent), knob([-W, 0.03, FRONT], 0.1, accent), knob([W, 0.03, FRONT], 0.1, accent), // viền cửa mập mạp
    tube(t => surface(1 / 3, 0.04 + t * 0.96), 0.032, accent), tube(t => surface(2 / 3, 0.04 + t * 0.96), 0.032, accent), // đường may
    ...[0.18, 0.27, 0.73, 0.82].map(u => tube(t => surface(u, 0.08 + t * 0.84), 0.012, deep)), // nếp gấp chìm trên vải
    flap(-1, color), flap(1, color),
    ...[-1, 1].map(x => part(new THREE.TorusGeometry(0.1, 0.035, 8, 16).translate(x * 0.57, 0.5, FRONT + 0.11), accent)), // dây buộc rèm
    // túi ngủ cuộn tròn cạnh cửa
    part(new THREE.CapsuleGeometry(0.17, 0.34, 6, 12).rotateZ(Math.PI / 2).rotateY(0.35).translate(-0.98, 0.17, FRONT + 0.42), deep),
    ...[-0.14, 0.14].map(x => part(new THREE.TorusGeometry(0.175, 0.025, 8, 16).rotateY(Math.PI / 2 + 0.35).translate(-0.98 + x * 0.94, 0.17, FRONT + 0.42 - x * 0.34), accent)),
    // đèn lồng được tách riêng để đung đưa dưới dây treo
  ]);
}
const cache = new Map();
const clothFor = color => cache.get(color) ?? cache.set(color, buildCloth(color)).get(color);

/* ---------- cọc gỗ, dây neo (giống nhau cho mọi lều) ---------- */
const WOOD = '#a86a38', ROPE = '#f3e3bd';
function buildGear() {
  const parts = [
    rod([-W * 1.18, 0, FRONT + 0.14], [W * 0.27, H * 1.25, FRONT + 0.14], 0.055, WOOD), rod([W * 1.18, 0, FRONT + 0.14], [-W * 0.27, H * 1.25, FRONT + 0.14], 0.055, WOOD), // hai cọc bắt chéo
    knob([W * 0.27, H * 1.25, FRONT + 0.14], 0.075, '#d9a066'), knob([-W * 0.27, H * 1.25, FRONT + 0.14], 0.075, '#d9a066'),
    rod([0, H + 0.07, -0.5], [0, H + 0.02, FRONT + 0.36], 0.05, WOOD), knob([0, H + 0.02, FRONT + 0.36], 0.065, '#d9a066'), // đòn nóc
    rod([0, H + 0.02, FRONT + 0.34], [0, 1.66, FRONT + 0.34], 0.012, ROPE), // dây treo đèn
    rod([0, H, -0.3], [0, H + 0.68, -0.3], 0.03, WOOD), knob([0, H + 0.7, -0.3], 0.055, '#ffd166'), // cột cờ
    rod([1.02, 0, FRONT + 0.42], [1.02, 0.72, FRONT + 0.42], 0.05, WOOD) // cọc bảng tên
  ];
  for (const x of [-1, 1]) for (const [z, pz] of [[0.3, 0.55], [-0.35, -0.8]]) {
    parts.push(rod([x * 0.82, 1.03, z], [x * 1.52, 0.1, pz], 0.017, ROPE), rod([x * 1.56, 0, pz + 0.02], [x * 1.47, 0.22, pz - 0.02], 0.045, WOOD));
  }
  return mergeGeometries(parts);
}

/* ---------- vật liệu ---------- */
function canvasTexture(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'));
  return new THREE.CanvasTexture(c);
}
let shared;
function assets() {
  if (shared) return shared;
  // vân dệt của vải bạt
  const weave = canvasTexture(64, x => {
    x.fillStyle = '#fafafa'; x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 64; i += 4) { x.fillStyle = 'rgba(0,0,0,0.05)'; x.fillRect(i, 0, 1, 64); x.fillRect(0, i, 64, 1); }
    for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(0,0,0,${(i % 5) * 0.016})`; x.fillRect((i * 37) % 64, (i * 53 + (i >> 4)) % 64, 2, 1); }
  });
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping; weave.repeat.set(1.4, 1.4); weave.colorSpace = THREE.SRGBColorSpace; weave.anisotropy = 4;
  const glow = canvasTexture(128, x => {
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,210,120,1)'); g.addColorStop(0.4, 'rgba(255,170,60,0.45)'); g.addColorStop(1, 'rgba(255,150,40,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  });
  shared = {
    glow, gear: buildGear(),
    cloth: new THREE.MeshStandardMaterial({ vertexColors: true, map: weave, bumpMap: weave, bumpScale: 0.6, roughness: 0.78, side: THREE.DoubleSide }),
    wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
    door: new THREE.ShapeGeometry(doorShape()).translate(0, 0, FRONT + 0.015),
    flag: new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0.16), new THREE.Vector2(0.55, 0), new THREE.Vector2(0, -0.16)]))
  };
  return shared;
}

const SIGN = { background: 'linear-gradient(#9a6034,#6f4020)', color: '#fff6e0', border: '3px solid', borderRadius: 8, padding: '0 8px', font: '700 12px Philosopher, serif', whiteSpace: 'nowrap', boxShadow: '0 3px 0 #3b2312' };

export default function CampTent({ position, name, color, lit, onClick }) {
  const a = assets(), cloth = useMemo(() => clothFor(color), [color]);
  const puff = useRef(), flag = useRef(), lantern = useRef(), glass = useRef(), door = useRef(), halo = useRef(), pool = useRef();
  const s = useRef({ jelly: { x: 0, v: 0 }, on: lit ? 1 : 0, seed: Math.random() * 9 }).current;
  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime, dt = Math.min(delta, 0.05);
    // lều nhún như cao su khi được chạm, và phập phồng nhẹ theo gió
    const j = spring(s.jelly, 0, dt, 3, 0.18) + Math.sin(t * 1.7 + s.seed) * 0.008;
    puff.current.scale.set(1 - j * 0.6, 1 + j, 1 - j * 0.6);
    flag.current.rotation.y = -0.5 + Math.sin(t * 4 + s.seed) * 0.4;
    // đèn lồng có quán tính, trễ nhẹ theo nhịp gió
    lantern.current.rotation.z = Math.sin(t * 1.55 + s.seed) * 0.075 + Math.sin(t * 2.7 + s.seed * 0.4) * 0.018;
    lantern.current.rotation.x = Math.cos(t * 1.25 + s.seed) * 0.045;
    // đèn lồng sáng dần khi trời tối
    s.on = THREE.MathUtils.damp(s.on, lit ? 1 : 0, 2.5, dt);
    const flicker = s.on * (0.93 + Math.sin(t * 9 + s.seed * 3) * 0.07);
    glass.current.emissiveIntensity = 0.08 + flicker * 2.2;
    door.current.emissiveIntensity = flicker * 0.45;
    halo.current.material.opacity = flicker * 0.75; pool.current.material.opacity = flicker * 0.5;
    halo.current.visible = pool.current.visible = s.on > 0.01;
  });
  const touch = v => { s.jelly.v += v; };
  return <group position={[position[0], 0, position[1]]} rotation-y={Math.atan2(-position[0], -position[1])}
    onClick={e => { touch(-2.6); onClick?.(e); }}
    onPointerOver={e => { e.stopPropagation(); touch(0.9); document.body.style.cursor = 'pointer'; }}
    onPointerOut={() => (document.body.style.cursor = '')}>
    <group ref={puff}>
      <mesh geometry={cloth} material={a.cloth} castShadow receiveShadow />
      <mesh geometry={a.gear} material={a.wood} castShadow receiveShadow />
      <mesh geometry={a.door}><meshStandardMaterial ref={door} color="#3a2418" emissive="#ff9a2e" emissiveIntensity={0} roughness={1} /></mesh>
      <mesh ref={flag} geometry={a.flag} position={[0, H + 0.5, -0.3]}><meshStandardMaterial color={color} side={THREE.DoubleSide} /></mesh>
    </group>
    {/* thảm dệt trước cửa, có viền và hoa văn trung tâm */}
    <group position={[0, 0, FRONT + 0.55]}>
      <mesh position-y={0.055} castShadow receiveShadow><boxGeometry args={[1.62, 0.075, 1.04, 1, 1, 1]} /><meshStandardMaterial color="#815334" roughness={0.98} /></mesh>
      <mesh position-y={0.096}><boxGeometry args={[1.44, 0.012, 0.86]} /><meshStandardMaterial color={mix(color, '#b98a53', 0.58)} roughness={1} /></mesh>
      <mesh position-y={0.105} rotation-x={-Math.PI / 2}><ringGeometry args={[0.16, 0.21, 4]} /><meshStandardMaterial color="#f0d49a" roughness={1} /></mesh>
      {[-0.76, 0.76].map(x => <group key={x}>{Array.from({ length: 7 }, (_, i) => <mesh key={i} position={[x, 0.095, -0.39 + i * 0.13]} rotation-y={Math.PI / 2}><boxGeometry args={[0.1, 0.018, 0.018]} /><meshStandardMaterial color="#d8b27a" /></mesh>)}</group>)}
    </group>
    {/* đèn lồng nhiều lớp treo trên dây, dao động theo gió */}
    <group ref={lantern} position={[0, 1.66, FRONT + 0.34]}>
      <mesh position-y={-0.045}><torusGeometry args={[0.12, 0.025, 7, 16]} /><meshStandardMaterial color="#73502d" metalness={0.25} roughness={0.55} /></mesh>
      <mesh position-y={-0.2} scale={[0.83, 1.18, 0.83]}><sphereGeometry args={[0.13, 14, 12]} /><meshStandardMaterial ref={glass} color="#fff0c2" emissive="#ffb733" toneMapped={false} roughness={0.2} /></mesh>
      <mesh position-y={-0.36}><cylinderGeometry args={[0.105, 0.13, 0.055, 12]} /><meshStandardMaterial color="#81552f" metalness={0.25} roughness={0.55} /></mesh>
      <mesh position-y={-0.075}><coneGeometry args={[0.16, 0.12, 12]} /><meshStandardMaterial color={color} roughness={0.7} /></mesh>
      <mesh position-y={-0.39}><coneGeometry args={[0.13, 0.12, 12]} /><meshStandardMaterial color="#76502d" roughness={0.7} /></mesh>
    </group>
    <sprite ref={halo} position={[0, 1.46, FRONT + 0.4]} scale={1.5}><spriteMaterial map={a.glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} /></sprite>
    <mesh ref={pool} position={[0, 0.045, FRONT + 0.75]} rotation-x={-Math.PI / 2}><circleGeometry args={[1.25, 24]} /><meshBasicMaterial map={a.glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>
    <Html center position={[0, 2.05, -0.18]} zIndexRange={[5, 0]}><div className="camp-name" title={name} style={{ ...SIGN, borderColor: color }}>{name}</div></Html>
  </group>;
}
