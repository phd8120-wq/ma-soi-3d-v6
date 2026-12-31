// Đống lửa trại giữa sân: vòng đá cuội, củi có vân gỗ, lửa nhiều lớp, tàn lửa và ánh sáng đổ bóng mềm.
// Dùng: <Campfire mode={mode} reach={R} />  (mode: day | night | dusk | omen | calm)
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

const TAU = Math.PI * 2;

/* ---------- vân gỗ vẽ bằng canvas, không cần file ảnh ---------- */
function paint(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const bark = () => paint(x => {
  x.fillStyle = '#9a5b32'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 26; i++) { // sọc vỏ cây uốn nhẹ
    const u = (i * 37) % 128;
    x.strokeStyle = i % 3 ? '#6e3d1f' : '#bd7b45'; x.lineWidth = 2 + (i % 4); x.lineCap = 'round';
    x.beginPath(); x.moveTo(u, (i * 53) % 60 - 10); x.bezierCurveTo(u + 7, 40, u - 7, 80, u + 2, 70 + (i * 29) % 70); x.stroke();
  }
  [[30, 40], [92, 90]].forEach(([u, v]) => { x.fillStyle = '#4a2813'; x.beginPath(); x.ellipse(u, v, 6, 11, 0, 0, TAU); x.fill(); });
});
const rings = () => paint(x => {
  x.fillStyle = '#f0c07c'; x.fillRect(0, 0, 128, 128);
  x.strokeStyle = '#b9793f'; x.lineWidth = 5;
  [12, 27, 41].forEach(r => { x.beginPath(); x.arc(64, 66, r, 0, TAU); x.stroke(); });
  x.strokeStyle = '#7a4522'; x.lineWidth = 12; x.beginPath(); x.arc(64, 64, 60, 0, TAU); x.stroke();
});

/* ---------- củi ---------- */
const UP = new THREE.Vector3(0, 1, 0);
function Log({ from, to, r, mats }) {
  const { mid, q, len } = useMemo(() => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a);
    return { mid: a.add(b).multiplyScalar(0.5), len: d.length(), q: new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()) };
  }, [from, to]);
  return <mesh position={mid} quaternion={q} material={mats}><cylinderGeometry args={[r * 0.9, r, len, 14]} /></mesh>;
}
const LOGS = [
  // hai khúc nằm ngang bắt chéo
  { from: [-0.68, 0.14, -0.3], to: [0.68, 0.14, 0.3], r: 0.13 }, { from: [-0.62, 0.2, 0.36], to: [0.62, 0.2, -0.36], r: 0.12 },
  // năm khúc dựng chụm đầu
  ...Array.from({ length: 5 }, (_, i) => { const a = i / 5 * TAU + 0.5; return { from: [Math.cos(a) * 0.58, 0.08, Math.sin(a) * 0.58], to: [Math.cos(a) * 0.07, 0.86, Math.sin(a) * 0.07], r: 0.09 }; })
];
const STONES = Array.from({ length: 12 }, (_, i) => {
  const a = i / 12 * TAU, k = (i * 7) % 5;
  return { p: [Math.cos(a) * 0.86, 0.12, Math.sin(a) * 0.86], s: [0.23 + k * 0.012, 0.15 + (k % 3) * 0.025, 0.19], r: [0, -a + Math.PI / 2, (k - 2) * 0.06], c: ['#b8c0cc', '#9aa4b5', '#cfd5de', '#8b95a8'][i % 4] };
});

/* ---------- ngọn lửa: hình giọt nước, uốn lượn trong vertex shader ---------- */
const DROP = new THREE.LatheGeometry(Array.from({ length: 25 }, (_, i) => {
  const y = i / 24; return new THREE.Vector2(Math.max(0.001, Math.sin(Math.PI * y ** 0.55) * (1 - y * 0.45) * 0.5), y);
}), 24);
const flameShader = {
  vertexShader: `
    uniform float uTime, uPhase, uBend; varying float vH;
    void main() {
      vec3 p = position; float h = p.y, t = uTime + uPhase; vH = h;
      p.y *= 1.0 + 0.14 * sin(t * 7.0) + 0.09 * sin(t * 12.3 + 1.7);
      p.xz *= 1.0 + 0.1 * sin(t * 9.0 - h * 8.0);
      p.x += sin(t * 6.0 - h * 5.0) * uBend * h * h;
      p.z += cos(t * 4.6 - h * 4.0) * uBend * h * h;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: `
    uniform vec3 uLow, uHigh; uniform float uOpacity; varying float vH;
    void main() {
      gl_FragColor = vec4(mix(uLow, uHigh, smoothstep(0.1, 0.85, vH)), uOpacity * (1.0 - 0.35 * smoothstep(0.7, 1.0, vH)));
      #include <colorspace_fragment>
    }`
};
function Flame({ low, high, w, h, at = [0, 0, 0], bend = 0.16, phase = 0, opacity = 1, order, time }) {
  const uniforms = useMemo(() => ({ uTime: time, uPhase: { value: phase }, uBend: { value: bend }, uOpacity: { value: opacity }, uLow: { value: new THREE.Color(low) }, uHigh: { value: new THREE.Color(high) } }), []);
  // vẽ từ lớp ngoài vào trong, không ghi depth để lớp vàng bên trong luôn nhìn thấy
  return <mesh geometry={DROP} position={at} scale={[w, h, w]} renderOrder={order}>
    <shaderMaterial {...flameShader} uniforms={uniforms} transparent depthWrite={false} />
  </mesh>;
}

/* ---------- tàn lửa bay xoáy rồi mờ dần (tính toàn bộ trên GPU) ---------- */
function Embers({ n = 70, time }) {
  const size = useThree(s => s.size), dpr = useThree(s => s.viewport.dpr);
  const seeds = useMemo(() => new Float32Array(Array.from({ length: n * 3 }, (_, i) => (Math.sin(i * 91.7) * 43758.5) % 1).map(Math.abs)), [n]);
  const uniforms = useMemo(() => ({ uTime: time, uHeight: { value: 800 } }), []);
  uniforms.uHeight.value = size.height * dpr;
  return <points frustumCulled={false} renderOrder={6}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" count={n} array={new Float32Array(n * 3)} itemSize={3} />
      <bufferAttribute attach="attributes-seed" count={n} array={seeds} itemSize={3} />
    </bufferGeometry>
    <shaderMaterial transparent depthWrite={false} uniforms={uniforms}
      vertexShader={`
        attribute vec3 seed; uniform float uTime, uHeight; varying float vLife;
        void main() {
          float life = fract(uTime * (0.22 + seed.y * 0.3) + seed.x);
          float a = seed.z * 6.2832 + life * (5.0 + seed.y * 4.0) + uTime * 0.6;
          float r = 0.12 + life * (0.25 + seed.z * 0.55);
          vec3 p = vec3(cos(a) * r, 0.6 + life * (2.4 + seed.y * 1.8), sin(a) * r);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vLife = life; gl_Position = projectionMatrix * mv;
          gl_PointSize = (0.05 + seed.x * 0.06) * (1.0 - life * 0.6) * projectionMatrix[1][1] * uHeight * 0.5 / -mv.z;
        }`}
      fragmentShader={`
        varying float vLife;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float alpha = smoothstep(0.5, 0.2, d) * smoothstep(0.0, 0.08, vLife) * (1.0 - smoothstep(0.55, 1.0, vLife));
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(mix(vec3(1.0, 0.92, 0.35), vec3(1.0, 0.22, 0.03), vLife), alpha);
          #include <colorspace_fragment>
        }`} />
  </points>;
}

/* ---------- bóng mềm cho mọi thứ đứng quanh lửa ---------- */
// Nhân vật và nhà không tự khai báo castShadow, nên quét cảnh định kỳ (nhân vật đổi trang phục liên tục).
function markShadows(o) {
  if (o.userData.noShadow) return;
  if (o.isMesh && !o.isInstancedMesh && o.material.isMeshStandardMaterial) {
    o.geometry.boundingSphere || o.geometry.computeBoundingSphere();
    // chỉ khối đủ lớn và đặc mới đổ bóng: bỏ mắt, móng, vật trong suốt cho nhẹ máy
    const big = o.geometry.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) > 0.25;
    o.castShadow = big && !o.material.transparent && o.geometry.type !== 'CircleGeometry';
    o.receiveShadow = true;
  }
  o.children.forEach(markShadows);
}
function useSoftShadows() {
  const gl = useThree(s => s.gl), scene = useThree(s => s.scene), next = useRef(0);
  useLayoutEffect(() => () => { gl.shadowMap.enabled = false; }, [gl]);
  useFrame(({ clock }) => {
    // <Canvas> không có prop `shadows` sẽ tắt bóng mỗi lần React vẽ lại, nên bật lại trước mỗi khung hình
    gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
    if (clock.elapsedTime < next.current) return;
    next.current = clock.elapsedTime + 0.5;
    markShadows(scene);
  });
}

const GLOW = { night: 62, omen: 44, dusk: 30, day: 9, calm: 9 };
export default function Campfire({ position = [0, 0, -0.6], mode = 'night', reach = 9 }) {
  const light = useRef(), bed = useRef(), time = useRef({ value: 0 }).current;
  const wood = useMemo(() => {
    const side = new THREE.MeshStandardMaterial({ map: bark(), roughness: 0.8 }), end = new THREE.MeshStandardMaterial({ map: rings(), roughness: 0.8 });
    return [side, end, end];
  }, []);
  useLayoutEffect(() => () => wood.forEach(m => { m.map.dispose(); m.dispose(); }), [wood]);
  useSoftShadows();
  useFrame(({ clock }, dt) => {
    const t = (time.value = clock.elapsedTime);
    const flicker = 1 + Math.sin(t * 11) * 0.07 + Math.sin(t * 23 + 1) * 0.04 + Math.sin(t * 5.3) * 0.05;
    const l = light.current;
    l.userData.base = THREE.MathUtils.damp(l.userData.base ?? GLOW[mode], GLOW[mode], 2, dt);
    l.intensity = l.userData.base * flicker;
    l.position.x = Math.sin(t * 7) * 0.05; l.position.z = Math.cos(t * 9) * 0.05;
    bed.current.scale.setScalar(flicker);
  });
  const tongue = { w: 0.32, bend: 0.2, low: '#ff3d0a', high: '#ff9d1f', order: 1, time };
  return <group position={position} userData={{ noShadow: true }}>
    {STONES.map((s, i) => <mesh key={i} position={s.p} scale={s.s} rotation={s.r}><sphereGeometry args={[1, 16, 12]} /><meshStandardMaterial color={s.c} roughness={0.85} /></mesh>)}
    {LOGS.map((l, i) => <Log key={i} {...l} mats={wood} />)}
    <group ref={bed} position={[0, 0.07, 0]}>
      <mesh rotation-x={-Math.PI / 2}><circleGeometry args={[0.62, 24]} /><meshBasicMaterial color="#ff5a0a" toneMapped={false} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.01}><circleGeometry args={[0.36, 24]} /><meshBasicMaterial color="#ffc31f" toneMapped={false} /></mesh>
    </group>
    {[0, 1, 2, 3].map(i => { const a = i / 4 * TAU + 0.2; return <Flame key={i} {...tongue} at={[Math.cos(a) * 0.36, 0.12, Math.sin(a) * 0.36]} h={0.8 + (i % 2) * 0.25} phase={i * 1.9} />; })}
    <Flame low="#ff3d0a" high="#ff8a14" w={1.05} h={1.9} at={[0, 0.1, 0]} opacity={0.82} order={2} time={time} />
    <Flame low="#ff7a00" high="#ffb514" w={0.76} h={1.45} at={[0, 0.14, 0]} opacity={0.92} phase={2.1} order={3} time={time} />
    <Flame low="#ffc400" high="#ffe64d" w={0.5} h={1.02} at={[0, 0.17, 0]} bend={0.11} phase={4.2} order={4} time={time} />
    <Flame low="#fffbe0" high="#fff27a" w={0.27} h={0.58} at={[0, 0.2, 0]} bend={0.07} phase={1.3} order={5} time={time} />
    <Embers time={time} />
    <pointLight ref={light} position={[0, 2.6, 0]} color={mode === 'omen' ? '#ff4a2a' : '#ff9a3c'} distance={reach + 9} decay={1.6}
      castShadow shadow-mapSize={[512, 512]} shadow-radius={5} shadow-bias={-0.004} shadow-normalBias={0.04} />
  </group>;
}
