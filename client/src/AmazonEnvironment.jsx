// Rừng Amazon quanh bãi cắm trại: cây, gió, bầu trời, mây, chim. Thay thế <Scenery mode R />.
// Thực vật dùng InstancedMesh; gió tính trên GPU, useFrame chỉ cập nhật thời gian.
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2, { lerp, damp, smoothstep } = THREE.MathUtils;
const obj = new THREE.Object3D(), tint = new THREE.Color();
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (r, list) => list[Math.floor(r() * list.length)];

/* ============ gió (shader) ============ */
// uCam: hướng camera trên mặt đất. Cây ở phía camera được ép thấp xuống để không che sân.
const shared = { uTime: { value: 0 }, uCam: { value: new THREE.Vector2(0, 1) }, uEdge: { value: 11 } };
const WIND = /* glsl */`
  vec4 wp = vec4(transformed, 1.0);
  vec3 root = vec3(0.0);
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp; root = instanceMatrix[3].xyz;
  #endif
  float lift = uLocal > 0.5 ? abs(wp.y - root.y) : max(wp.y, 0.0);
  float ph = root.x * 0.21 + root.z * 0.17;
  float gust = 0.6 + 0.4 * sin(uTime * 0.45 + root.x * 0.08);
  float sway = (sin(uTime * 1.5 - ph) + 0.4 * sin(uTime * 3.1 - ph * 1.9)) * gust * uAmp * lift;
  wp.x += sway; wp.z += sway * 0.45;
  wp.xyz += uFlutter * sin(uTime * 4.0 + wp.x * 5.0 + wp.z * 3.0 + wp.y * 4.0);
  float far = length(root.xz);
  if (uCut > 0.0 && far > uEdge) wp.y *= 1.0 - uCut * smoothstep(0.45, 0.9, dot(root.xz / far, uCam));
  vec4 mvPosition = modelViewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
`;
// màu từng cây nằm ở instanceColor nên vật liệu để trắng
function plant({ amp = 0.02, local = 0, flutter = 0, cut = 0.8, side = THREE.FrontSide, roughness = 0.6 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness, side, toneMapped: false });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, shared, { uAmp: { value: amp }, uLocal: { value: local }, uFlutter: { value: flutter }, uCut: { value: cut } });
    sh.vertexShader = 'uniform float uTime, uEdge, uAmp, uLocal, uFlutter, uCut; uniform vec2 uCam;\n' + sh.vertexShader.replace('#include <project_vertex>', WIND);
  };
  return m;
}
const MAT = {
  trunk: plant({ amp: 0.012, roughness: 0.85 }), leaf: plant({ amp: 0.022, flutter: 0.012 }), frond: plant({ amp: 0.03, flutter: 0.015, side: THREE.DoubleSide }),
  fern: plant({ amp: 0.14, local: 1, cut: 0.5, side: THREE.DoubleSide }), grass: plant({ amp: 0.25, local: 1, cut: 0.3 }), vine: plant({ amp: 0.11, local: 1 })
};

/* ============ hình khối bo tròn ============ */
// tán lá: cầu phồng nhiều múi
function puff() {
  const g = new THREE.SphereGeometry(1, 18, 13), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + 0.11 * Math.sin(v.x * 6) * Math.sin(v.y * 6 + 1) * Math.sin(v.z * 6 + 2)); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
// một phiến lá cong, mọc từ gốc ra phía +x
function blade(len, width, arch) {
  const g = new THREE.PlaneGeometry(1, 1, 10, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, v = p.getY(i), w = width * Math.sin(Math.PI * (0.08 + u * 0.92)) * (1 - 0.12 * Math.abs(Math.sin(u * 22)));
    p.setXYZ(i, u * len, Math.sin(u * Math.PI * 0.82) * arch - v * v * w * 0.8, v * w);
  }
  g.computeVertexNormals(); return g;
}
const rosette = (n, len, width, arch) => mergeGeometries(Array.from({ length: n }, (_, i) => blade(len * (0.82 + (i % 3) * 0.13), width, arch * (0.75 + (i % 2) * 0.4)).rotateY(i / n * TAU)));
function curvedTube(points, radius, tubular = 36, radial = 9) {
  const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.45);
  const g = new THREE.TubeGeometry(path, tubular, radius, radial, false);
  // thuôn nhẹ dần về ngọn, giữ gốc cây chắc và mềm thay vì một ống đều tuyệt đối
  const position = g.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const y = THREE.MathUtils.clamp(position.getY(i), 0, 1);
    const taper = 1.12 - y * 0.34;
    position.setX(i, position.getX(i) * taper);
    position.setZ(i, position.getZ(i) * taper);
  }
  g.computeVertexNormals();
  return g;
}
function vine() {
  const stem = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.16, 0), new THREE.Vector3(0.08, -0.08, 0.035),
    new THREE.Vector3(-0.07, -0.34, 0.02), new THREE.Vector3(0.075, -0.62, -0.035),
    new THREE.Vector3(0, -0.92, 0.015)
  ], false, 'catmullrom', 0.5), 28, 0.028, 7, false);
  const leaves = Array.from({ length: 12 }, (_, i) => {
    const side = i % 2 ? 1 : -1, y = -0.12 - Math.floor(i / 2) * 0.125;
    return new THREE.SphereGeometry(0.105 - Math.floor(i / 2) * 0.003, 9, 6)
      .scale(1.45, 0.34, 0.72).rotateZ(side * 0.52).rotateY(side * 0.28)
      .translate(side * 0.105, y, Math.sin(i * 1.7) * 0.025);
  });
  return mergeGeometries([stem, ...leaves]);
}
const tuft = () => mergeGeometries(Array.from({ length: 5 }, (_, i) => new THREE.ConeGeometry(0.075, 0.5 - (i % 3) * 0.1, 5).translate(0, 0.23 - (i % 3) * 0.05, 0).rotateZ((i - 2) * 0.28).rotateY(i * 1.3)));
const GEO = {
  puff: puff(), vine: vine(), tuft: tuft(), fern: rosette(8, 1.15, 0.42, 0.65), crown: rosette(9, 2.3, 0.7, 0.75),
  trunk: curvedTube([[0, 0, 0], [0.08, 0.2, 0.025], [-0.035, 0.42, 0.055], [0.09, 0.69, 0.015], [0.12, 1, 0]], 1.28, 40, 10),
  palm: curvedTube([[0, 0, 0], [0.05, 0.22, 0], [-0.045, 0.48, 0.015], [0.075, 0.76, -0.015], [0.12, 1, 0]], 0.9, 36, 9),
  dot: new THREE.SphereGeometry(1, 10, 8)
};

/* ============ bố cục khu rừng ============ */
function forest(R) {
  const r = rng(7), out = { trunk: [], palm: [], leaf: [], crown: [], fern: [], grass: [], vine: [], flower: [] };
  const add = (k, p, s, c, rot = [0, r() * TAU, 0]) => out[k].push({ p, s: typeof s === 'number' ? [s, s, s] : s, c, rot });
  const around = (n, r0, r1, fn) => { for (let i = 0; i < n; i++) { const a = (i + r() * 0.8) / n * TAU, d = lerp(r0, r1, r()); fn(Math.sin(a) * d, Math.cos(a) * d, a, d); } };
  const count = (radius, gap) => Math.round(radius * TAU / gap);
  const LOW = ['#12964a', '#179e58', '#0f8a54'], MID = ['#2fbf4f', '#27b35d', '#45c742'], TOP = ['#86dc3c', '#a4e54a', '#5fd65a'], BARK = ['#9b6238', '#8a5530', '#a8703f'];
  // cây tán rộng nhiều tầng
  const tree = (x, z, h, w, vines) => {
    add('trunk', [x, 0, z], [0.3 * w, h, 0.3 * w], pick(r, BARK));
    // tầng dưới xanh đậm, chuyển dần sang xanh non ở đỉnh tán
    add('leaf', [x, h, z], [1.78 * w, 0.92 * w, 1.78 * w], pick(r, LOW));
    for (let i = 0; i < 3; i++) {
      const a = r() * TAU, d = (0.92 + r() * 0.36) * w;
      add('leaf', [x + Math.sin(a) * d, h - 0.12 + r() * 0.38, z + Math.cos(a) * d], [0.92 * w, 0.66 * w, 0.92 * w], pick(r, LOW));
    }
    add('leaf', [x + (r() - 0.5) * w, h + 0.64 * w, z + (r() - 0.5) * w], [1.48 * w, 0.78 * w, 1.48 * w], pick(r, MID));
    add('leaf', [x + (r() - 0.5) * w, h + 1.18 * w, z + (r() - 0.5) * w], [1.06 * w, 0.68 * w, 1.06 * w], pick(r, MID));
    add('leaf', [x + (r() - 0.5) * w * 0.45, h + 1.58 * w, z + (r() - 0.5) * w * 0.45], [0.72 * w, 0.56 * w, 0.72 * w], pick(r, TOP));
    if (vines) {
      const a = Math.atan2(-x, -z);
      for (let i = -1; i <= 1; i++) {
        const b = a + i * (0.28 + r() * 0.48);
        add('vine', [x + Math.sin(b) * (1.42 + r() * 0.22) * w, h - 0.18, z + Math.cos(b) * (1.42 + r() * 0.22) * w], [0.85 + r() * 0.2, 1 + r() * 1.2, 0.85 + r() * 0.2], pick(r, ['#2e9e3f', '#4bb53a', '#237b3a']));
      }
    }
  };
  around(count(R + 4.6, 3.5), R + 4.1, R + 5.2, (x, z) => tree(x, z, 2.5 + r() * 0.9, 0.85 + r() * 0.3, r() < 0.65));
  around(count(R + 10, 4.2), R + 8.5, R + 11.5, (x, z) => tree(x, z, 3.6 + r() * 1.8, 1.15 + r() * 0.45, false));
  // tường rừng phía xa
  around(count(R + 16, 3.6), R + 14.5, R + 18, (x, z) => { const s = 2.6 + r() * 1.7; add('leaf', [x, s * 0.55, z], [s, s * (0.8 + r() * 0.7), s], pick(r, ['#0b6e45', '#0d7a4a', '#12855a'])); });
  // cây cọ xen giữa hai vòng cây
  around(Math.round(R * 1.1), R + 6.2, R + 7.8, (x, z) => { const h = 3.4 + r() * 1.6; add('palm', [x, 0, z], [0.2, h, 0.2], '#b5804a'); add('crown', [x, h, z], 0.8 + r() * 0.3, pick(r, ['#3ecb52', '#6fd83f'])); });
  // bụi rậm
  around(count(R + 3.4, 1.5), R + 2.8, R + 7.5, (x, z) => { const s = 0.4 + r() * 0.4; for (let i = 0; i < 3; i++) add('leaf', [x + (i - 1) * s * 0.85, s * (i === 1 ? 0.7 : 0.45), z + (r() - 0.5) * s], s * (i === 1 ? 1 : 0.72), pick(r, i === 1 ? MID : LOW)); });
  // dương xỉ, hoa, cỏ
  around(Math.round(R * 8), R + 2.3, R + 7, (x, z) => add('fern', [x, 0.02, z], 0.6 + r() * 0.65, pick(r, ['#22b455', '#4cd04a', '#139c58'])));
  around(Math.round(R * 9), R + 2, R + 6, (x, z) => add('flower', [x, 0.16 + r() * 0.18, z], [0.12, 0.08, 0.12], pick(r, ['#ff4f9a', '#ffcf2e', '#ff6b35', '#b56bff', '#ffffff'])));
  around(Math.round(R * 55), R + 1.9, R + 10, (x, z) => add('grass', [x, 0, z], 0.65 + r() * 0.75, pick(r, ['#5fd14a', '#7fe04c', '#35b84a'])));
  return out;
}

function Inst({ items, geo, mat }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const m = ref.current;
    items.forEach(({ p, s, c, rot }, i) => { obj.position.set(...p); obj.scale.set(...s); obj.rotation.set(...rot); obj.updateMatrix(); m.setMatrixAt(i, obj.matrix); m.setColorAt(i, tint.set(c)); });
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; m.computeBoundingSphere();
  }, [items]);
  return <instancedMesh key={items.length} ref={ref} args={[geo, mat, items.length]} />;
}

function Jungle({ R }) {
  const f = useMemo(() => forest(R), [R]);
  useFrame(({ clock, camera }) => {
    shared.uTime.value = clock.elapsedTime; shared.uEdge.value = R + 1.9;
    const d = Math.hypot(camera.position.x, camera.position.z);
    if (d > 0.5) shared.uCam.value.set(camera.position.x / d, camera.position.z / d);
  });
  return <>
    <mesh rotation-x={-Math.PI / 2} position-y={-0.08}><circleGeometry args={[R + 60, 64]} /><meshStandardMaterial color="#35a845" roughness={0.9} /></mesh>
    <Inst items={f.trunk} geo={GEO.trunk} mat={MAT.trunk} />
    <Inst items={f.palm} geo={GEO.palm} mat={MAT.trunk} />
    <Inst items={f.leaf} geo={GEO.puff} mat={MAT.leaf} />
    <Inst items={f.crown} geo={GEO.crown} mat={MAT.frond} />
    <Inst items={f.fern} geo={GEO.fern} mat={MAT.fern} />
    <Inst items={f.vine} geo={GEO.vine} mat={MAT.vine} />
    <Inst items={f.grass} geo={GEO.tuft} mat={MAT.grass} />
    <Inst items={f.flower} geo={GEO.dot} mat={MAT.grass} />
  </>;
}

/* ============ vệt gió và lá bay ============ */
const STREAK = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-4, 0, 0], [-2, 0.25, 0.2], [0, 0.05, 0], [1.3, 0.3, -0.1], [1.2, 0.95, -0.15], [0.5, 0.7, -0.1], [1.2, 0.25, 0], [2.6, 0.3, 0.15], [4.2, 0.65, 0]].map(p => new THREE.Vector3(...p))), 120, 0.035, 5);
function Streak({ i, R }) {
  const mesh = useRef();
  const uniforms = useMemo(() => ({ uHead: { value: 0 }, uFade: { value: 0 } }), []);
  useFrame(({ clock }) => {
    const period = 6.5 + i * 1.7, t = clock.elapsedTime + i * 3.1, turn = Math.floor(t / period), k = (t % period) / 2.2; // lướt 2,2 giây rồi nghỉ
    mesh.current.visible = k < 1;
    if (k >= 1) return;
    const r = rng(turn * 31 + i * 101 + 5); r(); r();
    mesh.current.position.set((r() - 0.5) * R + k * 3, 1.6 + r() * 2.8, (r() - 0.5) * R * 1.5);
    uniforms.uHead.value = k * 1.5; uniforms.uFade.value = Math.sin(k * Math.PI) * 0.55;
  });
  return <mesh ref={mesh} geometry={STREAK} visible={false} renderOrder={7}>
    <shaderMaterial transparent depthWrite={false} uniforms={uniforms}
      vertexShader="varying float vU; void main() { vU = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"
      fragmentShader="uniform float uHead, uFade; varying float vU; void main() { float a = smoothstep(uHead - 0.5, uHead, vU) * step(vU, uHead) * uFade; gl_FragColor = vec4(1.0, 1.0, 1.0, a); }" />
  </mesh>;
}
const LEAF = new THREE.SphereGeometry(1, 10, 6).scale(0.17, 0.02, 0.09);
function Leaves({ R, n = 36 }) {
  const ref = useRef(), seeds = useMemo(() => { const r = rng(23); return Array.from({ length: n }, () => [r(), r(), r(), r()]); }, [n]);
  useLayoutEffect(() => { seeds.forEach((s, i) => ref.current.setColorAt(i, tint.set(['#7ed957', '#ffd23f', '#ff9f45', '#3fbf5a'][i % 4]))); ref.current.instanceColor.needsUpdate = true; }, [seeds]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, span = (R + 7) * 2;
    seeds.forEach(([a, b, c, d], i) => {
      const k = (a + t * (0.05 + b * 0.07)) % 1;
      obj.position.set(k * span - span / 2, 0.5 + c * 3.4 + Math.sin(t * 2 + d * 9) * 0.5, (d - 0.5) * span * 0.8 + Math.sin(t * 0.8 + a * 7) * 1.2);
      obj.rotation.set(t * (2 + b * 3) + d * 6, t * (1 + c * 2), Math.sin(t * 3 + a * 9));
      obj.scale.setScalar(Math.min(1, Math.sin(k * Math.PI) * 4) * (0.7 + c * 0.6)); obj.updateMatrix(); ref.current.setMatrixAt(i, obj.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[LEAF, undefined, n]} frustumCulled={false}><meshStandardMaterial roughness={0.6} toneMapped={false} /></instancedMesh>;
}

/* ============ trời, ánh sáng, mặt trăng / mặt trời ============ */
const SKY = { night: '#101d52', omen: '#5c020a', dusk: '#ff9a6b', day: '#7fd4ff', calm: '#7fd4ff', dawn: '#ffc6a8' };
function Sky({ mode, R }) {
  const scene = useThree(s => s.scene), sun = useRef(), amb = useRef(), back = useRef(), since = useRef({ mode, t: -99 }), col = useMemo(() => new THREE.Color(), []);
  useFrame(({ clock, camera }, dt) => {
    if (since.current.mode !== mode) since.current = { mode, t: clock.elapsedTime };
    const dawn = mode === 'day' && clock.elapsedTime - since.current.t < 6, night = mode === 'night', fast = mode === 'omen' || mode === 'calm';
    const k = 1 - Math.exp(-dt * (fast ? 6 : 1.2));
    col.set(SKY[dawn ? 'dawn' : mode]);
    (scene.background ??= col.clone()).lerp(col, k);
    if (scene.fog) { // sương chỉ phủ rìa rừng, co giãn theo khoảng cách camera
      const d = camera.position.length();
      scene.fog.color.copy(scene.background);
      scene.fog.near = d + R * 0.6; scene.fog.far = d + R * 1.6 + (night ? 24 : 34);
    }
    // ban ngày nắng vàng ấm, ban đêm ánh trăng xanh bạc
    sun.current.color.lerp(col.set(night ? '#b4ccff' : mode === 'dusk' || dawn ? '#ffb070' : mode === 'omen' ? '#ff6a5a' : '#ffe7b0'), k);
    sun.current.intensity = damp(sun.current.intensity, night ? 0.75 : mode === 'omen' ? 0.8 : 1.8, 1.2, dt);
    amb.current.color.lerp(col.set(night ? '#8ea6ff' : '#e3f0ff'), k);
    amb.current.groundColor.lerp(col.set(night ? '#27453a' : '#4f8a3a'), k);
    amb.current.intensity = damp(amb.current.intensity, night ? 0.42 : mode === 'omen' ? 0.6 : 1.1, 1.2, dt);
    back.current.intensity = damp(back.current.intensity, night ? 0.3 : 0.8, 1.2, dt);
  });
  return <>
    <fog attach="fog" args={['#7fd4ff', 45, 115]} />
    <hemisphereLight ref={amb} args={['#e3f0ff', '#4f8a3a', 1.1]} />
    <directionalLight key={R} ref={sun} position={[18, 36, 14]} intensity={1.8} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.04}>
      <orthographicCamera attach="shadow-camera" args={[-R - 7, R + 7, R + 7, -R - 7, 1, 90]} />
    </directionalLight>
    <directionalLight ref={back} position={[-8, 8, -14]} color="#a5b4ff" intensity={0.8} />
  </>;
}
function halo() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 14, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.35, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
// Camera nhìn xuống nên không thấy đường chân trời: ghim trăng/mặt trời ở mép trên màn hình.
function Celestial({ mode }) {
  const root = useRef(), glow = useRef(), rays = useRef(), ball = useRef(), at = useMemo(() => new THREE.Vector3(), []);
  const tex = useMemo(halo, []);
  useLayoutEffect(() => () => tex.dispose(), [tex]);
  const moon = mode === 'night' || mode === 'omen';
  const color = mode === 'omen' ? '#ff5a4a' : mode === 'night' ? '#fff6cf' : mode === 'dusk' ? '#ffab3d' : '#ffe13d';
  useFrame(({ camera, clock }) => {
    at.set(0.3, 0.8, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(20).add(camera.position);
    root.current.position.copy(at); root.current.quaternion.copy(camera.quaternion);
    root.current.scale.setScalar(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 20 * 0.09); // luôn cao ~9% màn hình
    const t = clock.elapsedTime;
    glow.current.scale.setScalar(4.4 + Math.sin(t * 1.4) * 0.25);
    rays.current.rotation.z = t * 0.25;
  });
  const flat = { depthTest: false, depthWrite: false, toneMapped: false, fog: false, transparent: true };
  return <group ref={root}>
    <sprite ref={glow} renderOrder={10}><spriteMaterial map={tex} color={color} opacity={0.75} {...flat} /></sprite>
    <group ref={rays} visible={!moon}>{Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU; return <mesh key={i} position={[Math.cos(a) * 1.55, Math.sin(a) * 1.55, 0]} rotation-z={a - Math.PI / 2} renderOrder={11}><capsuleGeometry args={[0.13, 0.4, 4, 8]} /><meshBasicMaterial color={color} {...flat} /></mesh>; })}</group>
    <mesh ref={ball} renderOrder={12}><circleGeometry args={[1, 40]} /><meshBasicMaterial color={color} {...flat} /></mesh>
    {moon && [[-0.35, 0.3, 0.22], [0.4, -0.1, 0.16], [-0.1, -0.45, 0.13], [0.2, 0.5, 0.09]].map(([x, y, s]) => <mesh key={x} position={[x, y, 0]} renderOrder={13}><circleGeometry args={[s, 20]} /><meshBasicMaterial color={mode === 'omen' ? '#c4362e' : '#e8d79a'} {...flat} /></mesh>)}
  </group>;
}

/* ============ mây bông ============ */
const CLOUD = [[0, 0, 0, 1.15], [1.15, -0.2, 0.1, 0.85], [-1.15, -0.25, 0, 0.8], [0.45, 0.45, -0.2, 0.85], [-0.5, 0.3, 0.2, 0.75], [1.95, -0.4, 0, 0.5]];
const CLOUD_COLOR = { night: '#6d7fc4', omen: '#5a1416', dusk: '#ffd0b4', day: '#ffffff', calm: '#ffffff' };
function Clouds({ R, mode, n = 9 }) {
  const ref = useRef(), mat = useRef(), c = useMemo(() => new THREE.Color(), []);
  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime, camA = Math.atan2(camera.position.x, camera.position.z);
    mat.current.color.lerp(c.set(CLOUD_COLOR[mode]), 0.04); mat.current.emissive.copy(mat.current.color);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + t * 0.018, d = R + 7 + (i % 3) * 2.2, y = 6.2 + (i % 4) * 0.55 + Math.sin(t * 0.5 + i) * 0.2;
      const hide = 1 - smoothstep(Math.cos(a - camA), 0.15, 0.7), size = (0.7 + (i % 3) * 0.18) * hide; // ẩn mây chắn trước ống kính
      CLOUD.forEach(([px, py, pz, s], j) => {
        obj.position.set(Math.sin(a) * d + Math.cos(a) * px * size, y + py * size, Math.cos(a) * d - Math.sin(a) * px * size + pz);
        obj.rotation.set(0, a, 0); obj.scale.set(s * size, s * size * 0.78, s * size * 0.85); obj.updateMatrix(); ref.current.setMatrixAt(i * CLOUD.length + j, obj.matrix);
      });
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[GEO.dot, undefined, n * CLOUD.length]} frustumCulled={false}>
    <meshStandardMaterial ref={mat} roughness={1} emissive="#ffffff" emissiveIntensity={0.35} toneMapped={false} />
  </instancedMesh>;
}

/* ============ chim nhiệt đới ============ */
const BIRDS = [['#ff3b30', '#ffd23f', '#1e63ff'], ['#1e9bff', '#ffd23f', '#0d5bd1'], ['#15171f', '#ffffff', '#15171f'], ['#22c55e', '#fde047', '#ef4444']];
const Blob = ({ c, s, at, ...p }) => <mesh geometry={GEO.dot} scale={s} position={at} {...p}><meshStandardMaterial color={c} roughness={0.5} toneMapped={false} /></mesh>;
function Bird({ i, R }) {
  const root = useRef(), wings = useRef([]);
  const [body, belly, wing] = BIRDS[i % BIRDS.length], toucan = i % BIRDS.length === 2;
  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime, flock = Math.floor(i / 3), m = i % 3, dir = flock % 2 ? -1 : 1;
    const a = dir * t * (0.13 + flock * 0.025) + flock * 2.2 - dir * m * 0.14;
    const d = R + 1.5 + flock * 1.4 + m * 0.5 + Math.sin(a * 3 + flock) * 1.6;
    root.current.position.set(Math.sin(a) * d, 5.6 + flock * 0.6 + m * 0.25 + Math.sin(t * 1.3 + i) * 0.4, Math.cos(a) * d);
    root.current.rotation.set(0, a + dir * Math.PI / 2, dir * 0.22);
    // bay ngang trước ống kính thì thu nhỏ để không che người chơi
    root.current.scale.setScalar(1.15 * (1 - 0.95 * smoothstep(Math.cos(a - Math.atan2(camera.position.x, camera.position.z)), 0.25, 0.75)));
    const beat = Math.sin(t * 9 + i * 1.7), glide = Math.sin(t * 0.7 + i) > 0.6 ? 0.2 : 1; // thỉnh thoảng lượn không vỗ
    wings.current.forEach((w, k) => w && (w.rotation.z = (k ? 1 : -1) * beat * 0.85 * glide));
  });
  return <group ref={root}>
    <Blob c={body} s={[0.2, 0.2, 0.34]} />
    <Blob c={belly} s={[0.15, 0.14, 0.26]} at={[0, -0.08, 0.05]} />
    <Blob c={body} s={0.17} at={[0, 0.14, 0.3]} />
    {[-1, 1].map(x => <Blob key={x} c="#111" s={0.035} at={[x * 0.14, 0.18, 0.38]} />)}
    <mesh position={[0, 0.11, toucan ? 0.62 : 0.52]} rotation-x={Math.PI / 2} scale={toucan ? [1.3, 1.6, 1.3] : 1}><coneGeometry args={[0.08, 0.24, 10]} /><meshStandardMaterial color="#ff9f1c" toneMapped={false} /></mesh>
    <Blob c={wing} s={[0.1, 0.035, 0.34]} at={[0, 0.02, -0.46]} />
    {[-1, 1].map((x, k) => <group key={x} ref={e => (wings.current[k] = e)} position={[x * 0.14, 0.07, 0]}>
      <Blob c={wing} s={[0.34, 0.035, 0.17]} at={[x * 0.3, 0, -0.02]} />
      <Blob c={belly} s={[0.18, 0.03, 0.09]} at={[x * 0.6, 0, -0.08]} />
    </group>)}
  </group>;
}

function Fireflies({ R }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < 60; i++) {
      const a = i * 2.4 + Math.sin(t * 0.2 + i) * 0.5, d = 3 + (i * 7.3) % (R + 1);
      obj.position.set(Math.sin(a) * d, 0.7 + (i % 5) * 0.35 + Math.sin(t * 1.1 + i) * 0.4, Math.cos(a) * d);
      obj.rotation.set(0, 0, 0); obj.scale.setScalar(Math.max(0, Math.sin(t * 2 + i * 1.7)) * 0.055); obj.updateMatrix(); ref.current.setMatrixAt(i, obj.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[GEO.dot, undefined, 60]} frustumCulled={false}><meshBasicMaterial color="#e2ff6b" toneMapped={false} /></instancedMesh>;
}

export default function AmazonEnvironment({ mode = 'day', R = 9 }) {
  const night = mode === 'night';
  // userData.noShadow: đống lửa không tính bóng cho rừng, giữ máy nhẹ
  return <group userData={{ noShadow: true }}>
    <Sky mode={mode} R={R} />
    <Celestial mode={mode} />
    {night && <><Stars radius={70} depth={20} count={1500} factor={3} fade /><Fireflies R={R} /></>}
    <Jungle R={R} />
    <Clouds R={R} mode={mode} />
    {!night && mode !== 'omen' && Array.from({ length: 9 }, (_, i) => <Bird key={i} i={i} R={R} />)}
    {[0, 1, 2].map(i => <Streak key={i} i={i} R={R} />)}
    <Leaves R={R} />
  </group>;
}
