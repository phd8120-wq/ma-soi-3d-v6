import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import * as THREE from 'three';
const o = new THREE.Object3D();
const put = (m, i, x, y, z, sx, sy = sx, sz = sx) => { o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
function Inst({ items, c, glow = 0, children }) {
  const ref = useRef();
  useLayoutEffect(() => { items.forEach((a, i) => put(ref.current, i, ...a)); ref.current.instanceMatrix.needsUpdate = true; ref.current.computeBoundingSphere(); }, [items]);
  return <instancedMesh key={items.length} ref={ref} args={[null, null, items.length]}>{children}<meshStandardMaterial color={c} emissive={c} emissiveIntensity={glow} /></instancedMesh>;
}
function Live({ n, c, step, basic }) {
  const ref = useRef();
  useFrame(({ clock }) => { for (let i = 0; i < n; i++) put(ref.current, i, ...step(i, clock.elapsedTime)); ref.current.instanceMatrix.needsUpdate = true; });
  return <instancedMesh key={n} ref={ref} args={[null, null, n]} frustumCulled={false}><sphereGeometry args={[1, 8, 6]} />{basic ? <meshBasicMaterial color={c} /> : <meshStandardMaterial color={c} transparent opacity={0.6} />}</instancedMesh>;
}
// trời, mặt trời/trăng và ánh sáng đổi màu từ từ
function Sky({ mode }) {
  const { scene } = useThree(), sun = useRef(), amb = useRef(), since = useRef({ mode, t: 0 }), col = useMemo(() => new THREE.Color(), []);
  useFrame(({ clock }, dt) => {
    const k = 1 - 0.98 ** (dt * 60); // cùng tốc độ trên máy nhanh hay chậm
    if (since.current.mode !== mode) since.current = { mode, t: clock.elapsedTime };
    const dawn = mode === 'day' && clock.elapsedTime - since.current.t < 6, night = mode === 'night';
    col.set(mode === 'omen' ? '#5c020a' : night ? '#0b1437' : mode === 'dusk' ? '#f4845f' : dawn ? '#ffc6a8' : '#8fd3ff');
    (scene.background ??= col.clone()).lerp(col, mode === 'omen' || mode === 'calm' ? 1 - 0.9 ** (dt * 60) : k);
    sun.current.color.lerp(col.set(night ? '#7f9cff' : mode === 'dusk' || dawn ? '#ffb070' : '#fff4df'), k);
    sun.current.intensity = THREE.MathUtils.lerp(sun.current.intensity, night ? 0.6 : 1.7, k);
    amb.current.intensity = THREE.MathUtils.lerp(amb.current.intensity, night ? 0.45 : 1, k);
  });
  return <><hemisphereLight ref={amb} args={['#dfeaff', '#4a6b3a', 1]} /><directionalLight ref={sun} position={[10, 20, 8]} intensity={1.7} />
    <directionalLight position={[-8, 8, -14]} color="#a5b4ff" intensity={0.9} /></>;
}
export default function Scenery({ mode, R }) {
  const night = mode === 'night', fire = useRef(), light = useRef();
  const ring = (n, r, y, sx, sy = sx, sz = sx) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, d = r + (i % 3) * (sx > 0.5 ? 0.8 : 0); return [Math.sin(a) * d, y, Math.cos(a) * d, sx, sy, sz]; });
  const items = useMemo(() => ({ trunk: ring(36, R + 2.8, 0.6, 0.22, 1.2), leaf: ring(36, R + 2.8, 1.9, 1), top: ring(36, R + 2.8, 2.8, 0.65), fence: ring(90, R + 1.8, 0.35, 0.14, 0.7), post: ring(8, R - 3.4, 0.9, 0.07, 1.8), bulb: ring(8, R - 3.4, 1.9, 0.22) }), [R]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    fire.current.children.forEach((f, i) => { f.scale.y = 1 + Math.sin(t * (9 + i * 3) + i) * 0.25; f.rotation.y = t * (i + 1); });
    light.current.intensity = (night ? 28 : 4) + Math.sin(t * 13) * 3;
  });
  const box = <boxGeometry args={[1, 1, 1]} />, ball = <icosahedronGeometry args={[1, 1]} />;
  return <><Sky mode={mode} />
    {night && <><Stars radius={60} count={1200} factor={3} /><mesh position={[-18, 16, -22]}><sphereGeometry args={[2.4, 24, 24]} /><meshBasicMaterial color="#fff6c9" /></mesh>
      <Live n={30} c="#d9ff66" basic step={(i, t) => [Math.sin(i * 7 + t * 0.3) * (2 + i % 6), 0.8 + Math.sin(t + i) * 0.5 + i % 3 * 0.4, Math.cos(i * 5 + t * 0.25) * (2 + i % 5), 0.05]} /></>}
    {!night && <Live n={20} c={mode === 'omen' ? '#3b0a0a' : '#ffffff'} step={(i, t) => [((Math.floor(i / 4) * 17 + t * 0.6) % 70) - 35 + (i % 4) * 1.3, 13 + Math.floor(i / 4) % 2 * 2 + (i % 2) * 0.5, -24, 1.4, 0.9, 1]} />}
    <Inst items={items.trunk} c="#8d5a2b"><cylinderGeometry args={[1, 1, 1, 6]} /></Inst>
    <Inst items={items.leaf} c="#2f9e44">{ball}</Inst><Inst items={items.top} c="#51cf66">{ball}</Inst>
    <Inst items={items.fence} c="#c68b59">{box}</Inst><Inst items={items.post} c="#343a40">{box}</Inst>
    <Inst items={items.bulb} c="#ffd166" glow={night ? 2 : 0.1}>{ball}</Inst>
    <group position={[0, 0, -0.6]}>
      {[0, 1, 2].map(i => <mesh key={i} position={[0, 0.15, 0]} rotation={[0, i * 1.05, 1.57]}><cylinderGeometry args={[0.13, 0.13, 1.4, 8]} /><meshStandardMaterial color="#6f4518" /></mesh>)}
      <group ref={fire}>{[['#ff5400', 0.5, 1.2], ['#ff9e00', 0.35, 0.95], ['#ffea00', 0.2, 0.7]].map(([c, r, h]) => <mesh key={c} position={[0, h / 2 + 0.2, 0]}><coneGeometry args={[r, h, 7]} /><meshBasicMaterial color={c} transparent opacity={0.85} /></mesh>)}</group>
      <pointLight ref={light} position={[0, 1.8, 0]} color="#ff9a3c" />
    </group>
  </>;
}
export const Smoke = ({ spots }) => spots.length > 0 && <Live n={spots.length * 3} c="#cbd5e1" step={(i, t) => { const [x, z] = spots[Math.floor(i / 3)], f = (t * 0.35 + i / 3) % 1; return [x + f * 0.5, 2.5 + f * 1.6, z, 0.12 + f * 0.2 * (1 - f) * 2]; }} />;
