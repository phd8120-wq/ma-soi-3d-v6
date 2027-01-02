import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF, useAnimations } from '@react-three/drei';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import * as THREE from 'three';
import { play } from './sound.js';
import { pose, SHOTS } from './poses.js';
import { spring } from './bounce.js';
import { attachCharacterRig } from './riggedGlb.js';
import { WOLVES } from '../../shared/roles.js';
const { clamp } = THREE.MathUtils;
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

// Hình thể chính dùng profile Lathe mượt, không ghép các khối hộp/trụ cơ bản.
const latheFromSpline = (profile, radialSegments = 32) => {
  const spline = new THREE.SplineCurve(profile.map(([radius, y]) => new THREE.Vector2(radius, y)));
  return new THREE.LatheGeometry(spline.getPoints(32), radialSegments);
};
const tubeFromSpline = (points, radius, tubularSegments = 28, radialSegments = 10) => {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
};
const ORGANIC = {
  torso: latheFromSpline([[0.015,-0.62],[0.22,-0.61],[0.35,-0.49],[0.415,-0.27],[0.405,0.0],[0.36,0.25],[0.285,0.45],[0.18,0.57],[0.015,0.60]], 32),
  head: latheFromSpline([[0.015,-0.53],[0.19,-0.52],[0.35,-0.43],[0.455,-0.25],[0.49,0.0],[0.455,0.25],[0.35,0.43],[0.19,0.53],[0.015,0.54]], 32),
  neck: latheFromSpline([[0.015,-0.25],[0.12,-0.24],[0.17,-0.16],[0.18,-0.05],[0.13,0.05],[0.015,0.08]], 24),
  arms: [-1, 1].map(side => ({
    upper: tubeFromSpline([[0,0,0],[side*0.075,-0.11,0.015],[side*0.145,-0.25,0.04],[side*0.17,-0.36,0.06]], 0.115),
    lower: tubeFromSpline([[0,0,0],[side*0.02,-0.12,0.025],[side*0.045,-0.24,0.06],[side*0.065,-0.34,0.085]], 0.085)
  })),
  legs: {
    upper: tubeFromSpline([[0,0,0],[0,-0.11,0.005],[0.012,-0.22,0.025],[0.015,-0.29,0.035]], 0.12),
    lower: tubeFromSpline([[0,0,0],[0,-0.11,0.02],[0.015,-0.22,0.07],[0.02,-0.31,0.11]], 0.092)
  },
  mouth: tubeFromSpline([[-0.105,-0.17,0.455],[-0.05,-0.195,0.477],[0,-0.20,0.482],[0.05,-0.195,0.477],[0.105,-0.17,0.455]], 0.018, 14, 8),
  brow: tubeFromSpline([[-0.09,0,0],[0,0.025,0.012],[0.09,0,0]], 0.022, 10, 8)
};
const physicalCache = new Map();
const physical = (color, opacity = 1) => {
  const key = `${color}|${opacity}`;
  if (physicalCache.has(key)) return physicalCache.get(key);
  const material = new THREE.MeshPhysicalMaterial({
    color, roughness: 0.35, clearcoat: 0.2, clearcoatRoughness: 0.28,
    metalness: 0, transparent: opacity < 1, opacity,
    depthWrite: opacity >= 1, emissive: color, emissiveIntensity: 0.025
  });
  // Fresnel rim-light bổ sung, không cần tạo một point-light cho từng người chơi.
  material.onBeforeCompile = shader => {
    shader.uniforms.uCharacterRim = { value: new THREE.Color(color) };
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uCharacterRim;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nfloat characterRim = pow(1.0 - max(dot(normalize(normal), normalize(vViewPosition)), 0.0), 2.35);\ntotalEmissiveRadiance += uCharacterRim * characterRim * 0.24;`);
  };
  material.customProgramCacheKey = () => `character-fresnel-rim-v1-${color}`;
  physicalCache.set(key, material);
  return material;
};
function Anim({ f, children }) {
  const r = useRef();
  useFrame(({ clock }) => f(r.current, clock.elapsedTime));
  return <group ref={r}>{children}</group>;
}

const hat = (c, h = 0.7, r = 0.45, brim = 0.7) => <><P g="cyl" c={c} s={[brim, 0.07, brim]} at={[0, 0.42, 0]} /><P g="cone" c={c} s={[r, h, r]} at={[0, 0.45 + h / 2, 0]} /></>;
const halo = c => <P g="ring" c={c} glow={1} s={0.35} at={[0, 0.75, 0]} rotation-x={Math.PI / 2} />;
const coat = c => <mesh geometry={ORGANIC.torso} material={physical(c)} scale={[1.02, 0.48, 1.02]} position={[0, 0.84, 0]} castShadow receiveShadow />;
const stick = (c, tip) => <><P g="box" c={c} s={[0.07, 0.9, 0.07]} at={[0, -0.3, 0.15]} />{tip && <P c={tip} glow={1} s={0.12} at={[0, 0.2, 0.15]} />}</>;
const potion = c => <group position={[0, -0.5, 0.15]}><P c={c} glow={1.2} s={0.16} /><P g="cyl" c="#fff" s={[0.05, 0.14, 0.05]} at={[0, 0.18, 0]} />
  <Anim f={(g, t) => g.children.forEach((b, i) => (b.position.y = 0.25 + ((t * 0.6 + i / 3) % 1) * 0.5))}>{[0, 1, 2].map(i => <P key={i} c={c} glow={1} o={0.6} s={0.04} at={[(i - 1) * 0.07, 0, 0]} />)}</Anim></group>;
// h: đầu, b: thân, r/l: tay, k: lưng
const LOOK = {
  dan_lang: { h: hat('#e9c46a', 0.3, 0.45, 0.8), b: <><P g="ring" c="#e63946" s={0.36} at={[0, 1.05, 0]} rotation-x={1.57} />{[-1, 1].map(x => <P key={x} g="box" c="#8d5a2b" s={[0.22, 0.5, 0.1]} at={[x * 0.24, 0.7, 0.36]} />)}</> },
  tien_tri: { h: <><P c="#3d348b" s={[0.62, 0.62, 0.55]} at={[0, 0.08, -0.14]} /><P g="cone" c="#3d348b" s={[0.3, 0.5, 0.3]} at={[0, 0.7, -0.2]} /></>, r: <group position={[0, -0.55, 0.3]}><Anim f={(g, t) => { g.rotation.y = t * 2; g.position.y = Math.sin(t * 3) * 0.05; }}><P c="#7df9ff" glow={1.3} o={0.85} s={0.22} />{[0, 2, 4].map(a => <P key={a} c="#fff" glow={2} s={0.035} at={[Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32]} />)}</Anim></group> },
  bao_ve: { h: <><P c="#adb5bd" s={[0.6, 0.45, 0.6]} at={[0, 0.25, -0.03]} /><P g="box" c="#e63946" s={[0.08, 0.3, 0.5]} at={[0, 0.72, 0]} /></>, l: <group position={[0, -0.4, 0.25]} rotation-x={1.57}><P g="cyl" c="#4cc9f0" glow={0.8} s={[0.42, 0.08, 0.42]} /><P c="#ffd60a" s={0.12} /></group> },
  phu_thuy: { h: <>{hat('#5a189a', 0.9)}<P g="box" c="#ffd60a" s={[0.2, 0.14, 0.06]} at={[0, 0.55, 0.42]} /></>, b: <P g="cone" c="#7b2cbf" s={[0.55, 0.85, 0.55]} at={[0, 0.65, 0]} />, r: potion('#39ff88'), l: potion('#c77dff') },
  tho_san: { h: hat('#7f4f24', 0.35, 0.4, 0.82), b: coat('#6f4518'), r: <group position={[0, -0.55, 0.2]}><P g="box" c="#432818" s={[0.1, 0.75, 0.1]} /><P g="box" c="#adb5bd" s={[0.75, 0.07, 0.07]} at={[0, -0.3, 0]} /></group> },
  cupid: { h: halo('#ffd60a'), k: <Anim f={(g, t) => g.children.forEach((w, i) => (w.rotation.y = (i ? -1 : 1) * Math.sin(t * 9) * 0.6))}>{[-1, 1].map(x => <group key={x} position={[0, 0.9, -0.4]}><P c="#fff" s={[0.36, 0.22, 0.05]} at={[x * 0.42, 0.08, 0]} /><P c="#fff" s={[0.24, 0.13, 0.05]} at={[x * 0.32, -0.15, 0]} /></group>)}</Anim>, r: <><P g="ring" c="#ff5c8a" s={0.32} at={[0, -0.45, 0.15]} rotation-y={1.57} />{stick('#ffb3c6', '#ff5c8a')}</> },
  tien_tri_tap_su: { h: hat('#4895ef', 0.45), r: <P c="#7df9ff" glow={1} s={0.12} at={[0, -0.5, 0.15]} /> },
  gia_lang: { h: <P c="#f8f9fa" s={[0.35, 0.3, 0.2]} at={[0, -0.38, 0.4]} />, r: stick('#7f5539') },
  phap_su_cam: { h: hat('#7b3fe4'), b: coat('#7b3fe4'), r: stick('#444', '#ffd23f') },
  tham_tu: { h: hat('#8b6b47', 0.25), b: coat('#a68a64'), r: <P g="ring" c="#333" s={0.36} at={[0, -0.75, 0.2]} /> },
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

Object.assign(LOOK, {
  soi_nguyen: LOOK.dan_lang,
  phap_su_soi: { h: <><P c="#0d0d14" s={[0.64, 0.64, 0.56]} at={[0, 0.08, -0.14]} /><P g="cone" c="#0d0d14" s={[0.32, 0.5, 0.32]} at={[0, 0.7, -0.18]} /></>, b: <P g="cone" c="#0d0d14" s={[0.56, 0.9, 0.56]} at={[0, 0.65, 0]} />, r: <>{stick('#2b2b2b')}<P c="#e9ecef" s={0.17} at={[0, 0.25, 0.15]} />{[-0.06, 0.06].map(x => <P key={x} c="#111" s={0.045} at={[x, 0.27, 0.3]} />)}</> },
  chan_doi: { h: <>{[-0.25, 0, 0.25].map(x => <P key={x} c="#374151" s={x ? 0.2 : 0.3} at={[x, 1, 0]} />)}</> },
  thoi_sao: { h: <>{hat('#2d6a4f', 0.45)}<P c="#f4a261" s={[0.07, 0.42, 0.05]} at={[0.34, 0.85, 0]} rotation-z={-0.6} /></>, r: <P g="cyl" c="#c9a227" s={[0.05, 1.1, 0.05]} at={[-0.2, -0.45, 0.25]} rotation-z={1.57} /> },
  giao_chu: { b: <><P g="cone" c="#f8f9fa" s={[0.55, 0.88, 0.55]} at={[0, 0.65, 0]} /><P g="ring" c="#ffd23f" glow={0.6} s={0.46} at={[0, 0.3, 0]} rotation-x={1.57} /></>, h: halo('#ffd23f'), r: <group position={[0, -0.52, 0.22]}><P g="box" c="#5c3d1e" s={[0.5, 0.36, 0.09]} /><P g="box" c="#fff3c4" glow={0.4} s={[0.43, 0.3, 0.1]} /></group> }
});

Object.assign(LOOK, {
  hao_quang: { h: halo('#c77dff') }, con_benh: { h: <P c="#84cc16" s={0.14} at={[0.4, 0.6, 0.2]} /> },
  say_ruou: { r: <P g="cyl" c="#3f6212" s={[0.11, 0.45, 0.11]} at={[0, -0.55, 0.15]} /> }, tam_diem: { h: <P g="cone" c="#ffd23f" glow={1} s={[0.2, 0.3, 0.05]} at={[0, 0.85, 0]} /> },
  ba_gia: { h: hat('#6b21a8', 0.35), r: stick('#7f5539') }, hoa_binh: { r: stick('#fff', '#86efac') },
  luc_si: { b: <>{[-0.45, 0.45].map(x => <P key={x} c="#ffd6b0" s={0.25} at={[x, 0.95, 0]} />)}</> },
  muc_su: { b: coat('#111827'), r: <><P g="box" c="#ffd23f" s={[0.07, 0.6, 0.07]} at={[0, -0.6, 0.2]} /><P g="box" c="#ffd23f" s={[0.3, 0.07, 0.07]} at={[0, -0.72, 0.2]} /></> },
  con_do: { h: hat('#991b1b', 0.2) }, xui_giuc: { r: <P g="cone" c="#f97316" s={[0.22, 0.45, 0.22]} at={[0, -0.55, 0.2]} /> },
  ma_ca_rong: { b: <><P g="cone" c="#111" s={[0.6, 0.95, 0.6]} at={[0, 0.65, -0.08]} /><P g="ring" c="#b91c1c" s={0.45} at={[0, 1.1, -0.1]} rotation-x={1.3} /></>, h: <>{[-0.07, 0.07].map(x => <P key={x} g="cone" c="#fff" s={[0.03, 0.12, 0.03]} at={[x, -0.24, 0.52]} rotation-x={Math.PI} />)}</> }
});

const cap = (c, gem) => <>{hat(c, 0.6)}{gem && <P c={gem} glow={1} s={0.11} at={[0, 0.4, 0.55]} />}</>;
const cross = <><P g="box" c="#ffd23f" glow={0.8} s={[0.08, 0.65, 0.08]} at={[0, -0.6, 0.22]} /><P g="box" c="#ffd23f" glow={0.8} s={[0.32, 0.08, 0.08]} at={[0, -0.75, 0.22]} /></>;
Object.assign(LOOK, {
  hao_quang: { h: cap('#0d9488', '#10b981'), b: coat('#0f766e') },
  con_benh: { b: <>{coat('#bfdbfe')}{[-0.2, 0, 0.2].map(x => <P key={x} g="box" c="#3b82f6" s={[0.05, 0.56, 0.02]} at={[x, 0.68, 0.43]} />)}</>, h: <P c="#86efac" o={0.45} s={0.6} />, r: <P g="box" c="#fff" s={[0.3, 0.2, 0.2]} at={[0, -0.55, 0.18]} /> },
  tam_diem: { b: <P g="box" c="#f8fafc" s={[0.5, 0.5, 0.06]} at={[0, 0.55, 0.4]} />, r: <P g="cone" c="#ffd23f" glow={0.6} s={[0.18, 0.55, 0.05]} at={[0, -0.7, 0.2]} /> },
  thi_truong: { h: hat('#111827', 0.8, 0.38, 0.62), b: <><P g="box" c="#dc2626" s={[0.14, 0.85, 0.05]} at={[0, 0.75, 0.4]} rotation-z={0.7} /><P c="#ffd23f" glow={0.8} s={0.12} at={[0.18, 0.88, 0.43]} /></> },
  ba_gia: { h: <P c="#7c2d92" s={[0.62, 0.5, 0.56]} at={[0, 0.17, -0.1]} />, r: <>{stick('#7f5539')}<P g="ring" c="#7f5539" s={0.13} at={[0, 0.25, 0.15]} /></> },
  hoa_binh: { h: <P g="ring" c="#4ade80" s={0.45} at={[0, 0.48, 0]} rotation-x={1.57} />, b: coat('#f8fafc'), r: stick('#4d7c0f', '#bbf7d0') },
  hoang_tu: { h: LOOK.hoang_tu.h, b: <>{coat('#6d28d9')}<P g="ring" c="#fff" s={0.42} at={[0, 1.02, 0]} rotation-x={1.57} /></> },
  luc_si: { b: <>{coat('#f1f5f9')}{[-0.48, 0.48].map(x => <P key={x} c="#ffd6b0" s={0.27} at={[x, 0.95, 0]} />)}</> },
  ngo: { h: <>{[-1, 1].map(x => <group key={x}><P g="cone" c={x < 0 ? '#ef4444' : '#22c55e'} s={[0.22, 0.65, 0.22]} at={[x * 0.35, 0.65, 0]} rotation-z={-x * 0.8} /><P c="#ffd23f" glow={0.5} s={0.1} at={[x * 0.62, 0.9, 0]} /></group>)}</> },
  muc_su: { b: <P g="cone" c="#7c5a3a" s={[0.55, 0.9, 0.55]} at={[0, 0.65, 0]} />, r: cross },
  gay_roi: { h: cap('#475569'), b: <P g="cyl" c="#b45309" s={[0.36, 0.3, 0.36]} at={[0, 0.65, 0.48]} rotation-x={1.57} />, r: stick('#d6b98c', '#fff'), l: stick('#d6b98c', '#fff') },
  con_do: { h: <><P c="#991b1b" s={[0.6, 0.32, 0.56]} at={[0, 0.33, 0]} /><P g="box" c="#991b1b" s={[0.4, 0.07, 0.35]} at={[0, 0.35, -0.6]} /></>, b: coat('#374151'), r: <>{[-0.12, 0.12].map(x => <P key={x} g="box" c="#854d0e" s={[0.06, 0.3, 0.06]} at={[x, -0.68, 0.18]} rotation-z={-x * 2} />)}</> },
  xui_giuc: { h: cap('#db2777'), r: <P g="cone" c="#f97316" s={[0.24, 0.5, 0.24]} at={[0, -0.6, 0.22]} rotation-x={-1.57} /> },
  soi_don: { h: <P g="box" c="#7f1d1d" s={[0.6, 0.05, 0.03]} at={[0, 0.07, 0.58]} rotation-z={0.25} /> },
  lai_soi: { h: <>{[-0.18, 0.18].map(x => <P key={x} g="box" c="#1c1008" s={[0.28, 0.11, 0.06]} at={[x, 0.28, 0.5]} rotation-z={x * 1.8} />)}</> },
  quan_tro: { h: hat('#0f172a', 0.75, 0.4, 0.65), b: <>{coat('#111827')}<P g="box" c="#fff" s={[0.14, 0.4, 0.04]} at={[0, 0.82, 0.43]} /></>, r: stick('#0f172a', '#fde047') }
});

// Nhân vật được dựng bằng rig procedural hữu cơ; tài nguyên GLB vẫn nằm trong public/models để dùng ở màn chọn nhân vật.

// home: vị trí đứng; action: {dest, at, kind}; face: điểm cần nhìn khi bỏ phiếu
function ProceduralChibi({ home, action, face, color, role, characterModel, alive, night, bagAt, party, cheer, bandage, lift = 0, tossed, onClick }) {
  const root = useRef(), shade = useRef(), body = useRef(), spine = useRef(), neck = useRef(), head = useRef(), eyes = useRef(), dust = useRef(), ring = useRef(), smoke = useRef(), sack = useRef(), bats = useRef();
  const arms = useRef([]), elbows = useRef([]), legs = useRef([]), knees = useRef([]), feet = useRef([]);
  const s = useRef({ seed: Math.random() * 9, start: home, from: home, to: home, t0: 0, night, swap: -9, died: null, sp: {}, jelly: { x: 1, v: 0 } }).current;
  const [shown, setShown] = useState(role);
  const wolf = WOLVES.includes(shown), size = shown === 'soi_trum' ? 1.3 : shown === 'soi_con' ? 0.75 : shown === 'luc_si' ? 1.25 : 1, o = alive ? 1 : 0.4;
  useFrame(({ clock }, delta) => {
    const g = root.current, b = body.current, now = clock.elapsedTime, dt = Math.min(delta, 0.1), t = action ? (performance.now() - action.at) / 1000 : 99;
    // khớp nối lò xo: góc đuổi theo tư thế đích, hơi lố rồi nảy lại
    const sp = (key, target, freq, zeta) => spring((s.sp[key] ??= { x: target, v: 0 }), target, dt, freq, zeta);
    const kick = v => (s.jelly.v += v); // v < 0: bẹp xuống, v > 0: vươn lên
    const leg = RUN + ACT, n = action?.dest2 ? 2 : 1, second = n > 1 && t >= leg, tl = second ? t - leg : t;
    const busy = t < leg * n + RUN, acting = t < leg * n && tl > RUN && tl < leg;
    const goal = action?.dest && t < leg * n ? (second ? action.dest2 : action.dest) : home;
    if (Math.hypot(goal[0] - s.to[0], goal[1] - s.to[1]) > 0.05) Object.assign(s, { from: [g.position.x, g.position.z], to: goal, t0: now });
    // chạy theo đường Bezier cong nhẹ về phía giữa làng
    const k = clamp((now - s.t0) / RUN, 0, 1), e = k * k * (3 - 2 * k), moving = k < 1 && Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]) > 0.1;
    const bez = i => (1 - e) ** 2 * s.from[i] + 2 * (1 - e) * e * (s.from[i] + s.to[i]) * 0.4 + e * e * s.to[i];
    g.position.x = bez(0); g.position.z = bez(1);
    // kỹ năng tầm xa: đứng yên tại chỗ và quay mặt về mục tiêu ngay, kịp trước khi vật rời tay
    const move = !moving && action ? pose(action.kind, t, tl, RUN, ACT) : null;
    const ranged = move && SHOTS.includes(action.kind), next = ranged && t > RUN + 0.35 && action.look2; // Cupid, Du Côn: phát thứ hai
    const look = moving ? s.to : (ranged && (next || action.look)) || face || (acting && (second ? action.look2 : action.look)) || [0, 0];
    const yaw = Math.atan2(look[0] - g.position.x, look[1] - g.position.z), turned = (s.sp.yaw ??= { x: g.rotation.y, v: 0 });
    g.rotation.y = spring(turned, turned.x + Math.atan2(Math.sin(yaw - turned.x), Math.cos(yaw - turned.x)), dt, ranged ? 4 : 2.6, ranged ? 0.75 : 0.6);
    // biến hình khi đổi ngày/đêm hoặc đổi vai: nhảy xoay 360°, đổi trang phục giữa chừng
    if (s.night !== night || (role !== shown && now - s.swap > 1)) { s.night = night; s.swap = now; kick(3.5); play('transformPop'); }
    const m = (now - s.swap) / 0.9, spin = m < 1;
    if (role !== shown && (m > 0.5 || !alive)) setShown(role);
    // lấy đà khi nhận lệnh, khi xuất phát, khi phanh lại và khi bỏ phiếu
    if (action && s.actAt !== action.at) { s.actAt = action.at; kick(-2.4); }
    if (moving !== s.moving) { s.moving = moving; kick(moving ? -2 : -3.2); }
    const voted = face ? face.join() : '';
    if (voted !== s.voted) { s.voted = voted; if (voted) kick(-2.2); }
    // dáng chạy lạch bạch: lắc hông, nhấc chân, mỗi bước chạm đất nhún một cái
    const swing = moving ? Math.sin(now * 15) : 0, idle = Math.sin(now * 2 + s.seed);
    if (moving) { play('step'); if (Math.sign(swing) !== s.foot) { s.foot = Math.sign(swing); kick(-1.3); } }
    legs.current.forEach((l, i) => {
      if (!l) return;
      const sideSwing = swing * (i ? -1 : 1);
      l.rotation.x = sideSwing * 0.82;
      l.position.y = 0.70 + Math.max(0, sideSwing) * 0.105;
      if (knees.current[i]) knees.current[i].rotation.x = sp('knee' + i, moving ? Math.max(0, -sideSwing) * 0.9 + 0.08 : 0.035 + idle * 0.018, 7, 0.58);
      if (feet.current[i]) feet.current[i].rotation.x = sp('foot' + i, moving ? -Math.max(0, sideSwing) * 0.28 : 0, 6, 0.62);
    });
    if (!alive) s.died ??= now; else s.died = null;
    const fall = alive ? 0 : now - s.died, ghost = fall > 1.5;

    /* tư thế đích */
    let armX = [0, 1].map(i => moving ? swing * (i ? 1.5 : -1.5) : face && i ? -1.6 : acting ? -1.7 + (wolf ? Math.sin(t * 20) : ['seer', 'pi'].includes(action.kind) ? Math.sin(t * 8 + i * 3.14) * 0.6 : 0) : idle * 0.1);
    let armZ = [0, 1].map(() => moving ? 0.4 + Math.abs(swing) * 0.35 : acting && action.kind === 'seer' ? 0.6 + Math.cos(t * 8) * 0.5 : 0.18 + idle * 0.04);
    let lean = !alive && !ghost ? -1.5 : moving ? (wolf ? 0.6 : 0.3) : wolf ? 0.22 : 0, roll = swing * 0.15, turn = 0;
    let headX = moving ? Math.abs(swing) * 0.12 - 0.06 : 0, headY = moving || acting || face ? 0 : Math.sin(now * 0.7 + s.seed) * 0.35;
    const hop = acting && ['wolf', 'guard'].includes(action.kind) ? Math.abs(Math.sin((t - RUN) * 5)) * 0.8 : 0;
    let y = ghost ? Math.min(1.6, (fall - 1.5) * 1.5) + Math.sin(now * 2) * 0.15 : spin ? Math.sin(m * Math.PI) * 1.6 : moving ? Math.abs(swing) * 0.24 : hop + Math.abs(Math.sin(now * 2.4 + s.seed)) * 0.06;
    if (action?.kind === 'alpha' && t < 2.5) headX = -0.8;
    // tư thế riêng của kỹ năng, ghi đè dáng mặc định ở trên
    if (move) {
      armX = move.arm; armZ = move.spread; turn = move.turn || 0; roll = move.roll || 0; y += move.hop || 0; headX = move.nod || 0; headY = move.shake || 0;
      if (alive) lean = move.lean || 0;
    }
    if (action?.kind === 'turn' && t < 2.5) { y = -0.3; lean = 0.6; }
    if (party || cheer) armX = [0, 1].map(() => -2.8 + Math.sin(now * 10) * 0.5);
    if (party) y = Math.abs(Math.sin(now * 5)) * 2;
    const drain = action?.kind === 'drain' && busy;
    if (drain) { y = 1.1 + Math.sin(now * 5) * 0.15; lean = 0.45; }
    if (action?.bad && acting) { lean = -1.4; y = 0; }
    if (lift) y += lift;
    if (tossed && moving) y = Math.sin(e * Math.PI) * 5; // Bà Già hất văng
    if (shown === 'soi_don' && action?.kind === 'wolf' && acting) headX = -0.8; // tru riêng với trăng

    /* áp vào khớp */
    arms.current.forEach((a, i) => {
      if (!a) return;
      a.rotation.x = sp('ax' + i, armX[i], 5.5, 0.45);
      a.rotation.z = (i ? 1 : -1) * sp('az' + i, armZ[i], 4.5, 0.4);
      if (elbows.current[i]) elbows.current[i].rotation.x = sp('elbow' + i, moving ? 0.34 + Math.max(0, swing * (i ? -1 : 1)) * 0.48 : acting ? -0.18 : 0.06 + idle * 0.035, 6, 0.62);
    });
    const falling = !alive && !ghost;
    b.rotation.x = sp('lean', lean, falling ? 2.4 : 3.5, falling ? 0.3 : 0.45); // ngã xuống thì nảy lên vài cái
    b.rotation.z = sp('roll', roll, 5, 0.45);
    b.rotation.y = spin ? m * Math.PI * 2 : party ? now * 4 : sp('turn', turn, 4, 0.5);
    b.position.y = y;
    if (spine.current) {
      const breath = sp('breath', 1 + (moving ? Math.sin(now * 7 + s.seed) : Math.sin(now * 2.15 + s.seed)) * (moving ? 0.007 : 0.014), 3.8, 0.82);
      spine.current.scale.set(1 / Math.sqrt(breath), breath, 1 / Math.sqrt(breath));
      spine.current.rotation.x = sp('spinePitch', moving ? 0.075 : Math.sin(idle) * 0.012, 4.8, 0.72);
      // Đầu theo thân với độ trễ quán tính nhẹ thay vì khóa cứng vào lồng ngực.
      if (neck.current) neck.current.rotation.z = sp('neckLag', -b.rotation.z * 0.16, 4.2, 0.8);
      head.current.rotation.z = sp('headLag', -b.rotation.z * 0.42 + (moving ? -swing * 0.035 : Math.sin(now * 0.75 + s.seed) * 0.025), 3.6, 0.86) + sp('headRoll', -roll * 0.28, 3, 0.35);
    }
    head.current.rotation.x = sp('hx', headX, 4, 0.35);
    head.current.rotation.y = sp('hy', headY, 3.5, 0.5);
    // headLag/headRoll được cộng ở trên, tạo cảm giác đầu theo thân có quán tính.

    /* co giãn như cao su: vươn dài khi bay lên, bẹp khi chạm đất, giữ nguyên thể tích */
    const vy = dt > 0 ? (y - (s.y ?? y)) / dt : 0;
    s.y = y;
    if (y > 0.35 + lift) s.high = true;
    else if (s.high && y < 0.15 + lift) { s.high = false; kick(-2.2); }
    const sy = clamp(spring(s.jelly, 1 + clamp(vy * 0.04, -0.14, 0.18) + Math.sin(now * 2.4 + s.seed) * 0.018, dt, 5, 0.26), 0.7, 1.35);
    b.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
    const blot = 0.55 * clamp(1 - (y - lift) * 0.2, 0.4, 1); // bóng tròn dưới chân nhỏ lại khi nhảy cao
    shade.current.scale.set(blot, 0.01, blot);

    /* phụ kiện và hiệu ứng */
    sack.current.visible = alive && bagAt != null && performance.now() - bagAt > RUN * 1000;
    const blinkPhase = (now + s.seed) % 3.7;
    const blink = Math.max(0, 1 - Math.abs(blinkPhase - 0.075) / 0.075);
    eyes.current.scale.y = 1 - blink * 0.92;
    const flying = drain && moving;
    dust.current.visible = moving && !drain;
    body.current.visible = !flying; bats.current.visible = flying;
    if (flying) bats.current.children.forEach((c, i) => { c.position.set(Math.sin(now * 6 + i * 1.3) * 0.7, 1.6 + Math.cos(now * 5 + i) * 0.5, Math.cos(now * 4 + i * 2) * 0.6); c.children.forEach((w, k) => (w.rotation.z = (k ? -1 : 1) * Math.sin(now * 22 + i) * 0.7)); });
    ring.current.visible = spin;
    if (spin) ring.current.scale.setScalar(0.5 + m * 1.2);
    smoke.current.visible = wolf && m < 1.4;
    smoke.current.children.forEach((p, i) => { const r = 0.3 + m; p.position.set(Math.cos(i * 1.05) * r, 0.6 + (i % 3) * 0.5, Math.sin(i * 1.05) * r); p.scale.setScalar(Math.max(0.01, 0.45 * (1.4 - m))); });
    dust.current.children.forEach((p, i) => {
      const f = (now * 2.8 + i / 4) % 1;
      p.visible = moving && !drain;
      p.position.set((i % 2 ? 0.2 : -0.2), 0.075 + f * 0.045, 0.18 + (i < 2 ? -0.08 : 0.08));
      p.scale.set(0.08 + f * 0.16, 0.08 + f * 0.16, 0.08 + f * 0.16);
    });
  });
  const look = alive ? LOOK[shown] : null, skin = !alive ? '#eef6ff' : shown === 'ma_ca_rong' ? '#dfe3ee' : wolf ? '#8b8fa8' : '#ffd6b0', fur = wolf ? (shown === 'soi_don' ? '#aab0bd' : '#6b6f85') : color;
  // chạm vào là nhân vật bẹp xuống rồi nảy lên
  const upperBodyMat = physical(fur, o), skinMat = physical(skin, o), shirtMat = physical(fur, o);
  const pantsMat = physical('#354568', o), shoeMat = physical('#20283a', o);
  const eyeMat = physical('#ffffff', o), pupilMat = physical(wolf ? '#ff173b' : '#182033', o);
  // Chạm vào nhân vật vẫn dùng cú nảy jelly; toàn bộ rig nằm dưới Root.
  return <group ref={root} position={[s.start[0], 0, s.start[1]]} onClick={ev => { s.jelly.v -= 4; onClick?.(ev); }}>
    <mesh ref={shade} geometry={G.cyl} material={mat('#000', 0, 0.22)} scale={[0.55, 0.01, 0.55]} position={[0, 0.05, 0]} />
    <group ref={ring} visible={false}><P g="ring" c={wolf ? '#d00054' : '#ffe66d'} glow={1.5} s={0.8} at={[0, 0.2, 0]} rotation-x={1.57} /></group>
    <group ref={smoke} visible={false}>{[0, 1, 2, 3, 4, 5].map(i => <P key={i} c={i % 2 ? '#14080c' : '#c9184a'} o={0.55} />)}</group>
    <group ref={dust}>{[0, 1, 2, 3].map(i => <P key={i} g="ring" c="#fff2d8" o={0.48} s={0.1} at={[0, 0.08, 0]} rotation-x={Math.PI / 2} visible={false} />)}</group>
    <group ref={bats} visible={false}>{[0, 1, 2, 3, 4].map(i => <group key={i}>{[-1, 1].map(x => <group key={x}><P c="#0a0a12" s={[0.24, 0.04, 0.13]} at={[x * 0.2, 0, 0]} /></group>)}</group>)}</group>
    <group scale={size}>
      {/* Root -> Pelvis -> Spine -> Neck/Head; hips và limbs dùng các pivot độc lập. */}
      {/* Pelvis control root: toàn bộ spine, limbs, props và secondary motion đi theo hông. */}
      <group ref={body}>
        <group ref={spine} position={[0, 1.02, 0]}>
          <mesh geometry={ORGANIC.torso} material={upperBodyMat} castShadow receiveShadow />
          {/* Neck pivot separates the head from the spine while preserving the soft silhouette. */}
          <group ref={neck} position={[0, 0.49, 0]}>
            <mesh geometry={ORGANIC.neck} material={skinMat} castShadow receiveShadow />
            <group ref={head}>
            <mesh geometry={ORGANIC.head} material={skinMat} castShadow receiveShadow />
            <group ref={eyes} position={[0, 0.055, 0.438]}>
              {[-0.18, 0.18].map((x, i) => <group key={x} position={[x, 0, 0]}>
                <mesh geometry={G.ball} material={eyeMat} scale={[0.135, 0.16, 0.075]} castShadow />
                <mesh geometry={G.ball} material={pupilMat} scale={[0.073, 0.105, 0.047]} position={[0.012, -0.008, 0.064]} />
                <mesh geometry={G.ball} material={physical('#ffffff', o)} scale={0.026} position={[0.038, 0.045, 0.102]} />
                <mesh geometry={G.ball} material={physical('#dbeafe', o)} scale={0.012} position={[-0.035, -0.035, 0.103]} />
              </group>)}
            </group>
            {[-1, 1].map(x => <group key={x}>
              <mesh geometry={ORGANIC.brow} material={physical('#3d2b1f', o)} position={[x * 0.18, 0.265, 0.46]} rotation-z={x * (wolf ? 0.42 : -0.08)} />
              <P c="#ff8fab" o={0.7 * o} s={[0.085, 0.05, 0.028]} at={[x * 0.34, -0.1, 0.42]} />
            </group>)}
            <mesh geometry={ORGANIC.mouth} material={physical(wolf ? '#23151b' : '#7a1f3d', o)} />
            {wolf ? <>
              <P c="#c5c8d6" s={[0.22, 0.16, 0.24]} at={[0, -0.14, 0.49]} />
              <P c="#1b1b2f" s={0.07} at={[0, -0.08, 0.71]} />
              {[-1, 1].map(x => <P key={x} g="cone" c="#4b4f63" s={shown === 'soi_con' ? [0.27, 0.68, 0.16] : [0.18, 0.5, 0.12]} at={[x * 0.34, 0.6, -0.015]} rotation-z={-x * 0.3} />)}
            </> : null}
            {look?.h}
            </group>
          </group>
          {/* Vai -> khuỷu -> bàn tay: tube cong CatmullRom, phụ kiện vai trò vẫn gắn đúng tay. */}
          {[-1, 1].map((x, i) => <group key={x} ref={el => (arms.current[i] = el)} position={[x * 0.42, 0.14, 0]} rotation-z={x * 0.12}>
            <mesh geometry={G.ball} material={shirtMat} scale={[0.145, 0.145, 0.145]} castShadow receiveShadow />
            <mesh geometry={ORGANIC.arms[i].upper} material={shirtMat} castShadow receiveShadow />
            <group ref={el => (elbows.current[i] = el)} position={[x * 0.17, -0.36, 0.06]}>
              <mesh geometry={G.ball} material={skinMat} scale={0.095} castShadow receiveShadow />
              <mesh geometry={ORGANIC.arms[i].lower} material={skinMat} castShadow receiveShadow />
              <mesh geometry={G.ball} material={skinMat} scale={[0.12, 0.13, 0.12]} position={[x * 0.065, -0.345, 0.085]} castShadow receiveShadow />
            </group>
            {wolf && [-0.07, 0, 0.07].map(d => <P key={d} g="cone" c="#fff" s={[0.035, 0.32, 0.035]} at={[d, -0.66, 0.05]} rotation-x={Math.PI} />)}
            {i ? look?.r : look?.l}
          </group>)}
        </group>
        {/* Hông -> gối -> bàn chân, mỗi đoạn có khớp xoay độc lập. */}
        {[-0.19, 0.19].map((x, i) => <group key={x} ref={el => (legs.current[i] = el)} position={[x, 0.70, 0]}>
          <mesh geometry={ORGANIC.legs.upper} material={pantsMat} castShadow receiveShadow />
          <group ref={el => (knees.current[i] = el)} position={[0.015, -0.29, 0.035]}>
            <mesh geometry={G.ball} material={pantsMat} scale={0.105} castShadow receiveShadow />
            <mesh geometry={ORGANIC.legs.lower} material={pantsMat} castShadow receiveShadow />
            <group ref={el => (feet.current[i] = el)} position={[0.02, -0.31, 0.11]}>
              <mesh geometry={G.ball} material={shoeMat} scale={[0.15, 0.105, 0.23]} castShadow receiveShadow />
            </group>
          </group>
        </group>)}
        {wolf && <><P c="#c5c8d6" s={[0.42, 0.2, 0.4]} at={[0, 1, 0]} /><P g="cone" c="#6b6f85" s={[0.18, 0.7, 0.18]} at={[0, 0.6, -0.55]} rotation-x={-2.1} /></>}
        {/* Bảo toàn phụ kiện/trang phục trong LOOK của toàn bộ vai trò hiện có. */}
        {look?.b}{look?.k}
        <P g="ring" c={color} o={o} s={wolf ? 0.45 : 0.4} at={[0, 0.98, 0]} rotation-x={1.57} />
        <P g="cone" c={color} o={o} s={[0.15, 0.26, 0.07]} at={[0, 0.83, wolf ? 0.45 : 0.4]} rotation-x={Math.PI} />
        {alive && bandage && <><P g="ring" c="#fff" s={0.42} at={[0, 0.8, 0]} rotation-x={1.2} /><P g="box" c="#dc2626" s={[0.12, 0.12, 0.05]} at={[0.15, 0.85, 0.42]} /></>}
        {alive && shown === 'soi_trum' && <>{[-2, -1, 0, 1, 2].map(i => <P key={i} g="cone" c="#23232e" s={[0.16, 0.55, 0.16]} at={[i * 0.2, 1.15, -0.34]} rotation={[-0.9, 0, -i * 0.25]} />)}<P g="box" c="#7a0010" s={[0.04, 0.42, 0.03]} at={[0.2, 1.52, 0.57]} rotation-z={0.6} /></>}
        {/* Túi vải phụ trợ hiển thị theo bagAt, gắn sau lưng thay vì để ref rỗng. */}
        <group ref={sack} position={[0, 0.98, -0.39]} visible={false}>
          <mesh geometry={G.ball} material={physical('#a1865f', o)} scale={[0.28, 0.35, 0.18]} castShadow receiveShadow />
          <P g="ring" c="#5c4a32" s={0.24} at={[0, -0.24, 0.02]} rotation-x={1.57} />
        </group>
      </group>
    </group>
  </group>;
}

// ----- GLB avatar: mỗi người chơi có một clone độc lập, giữ animation mixer riêng -----
const ROLE_CLIPS = {
  tien_tri: 'cast', tien_tri_tap_su: 'cast', bao_ve: 'block', phu_thuy: 'cast',
  cupid: 'cast', tho_san: 'attack', muc_su: 'cast', ba_gia: 'cast',
  giao_chu: 'cast', phap_su_soi: 'cast', ma_ca_rong: 'attack', soi: 'attack',
  soi_con: 'attack', soi_don: 'attack', soi_trum: 'attack', hoang_tu: 'victory',
  thi_truong: 'victory', chan_doi: 'fall', thoi_sao: 'skill', tham_tu: 'skill', ba_dong: 'skill',
  say_ruou: 'idle', luc_si: 'victory', hoa_binh: 'victory', quan_tro: 'idle'
};
function RoleAccessory({ role, color }) {
  const gold = '#ffd166';
  if (!role) return null;
  if (role === 'hoang_tu') return <group position={[0, 1.92, 0]}>
    {[-0.22, 0, 0.22].map(x => <mesh key={x} position={[x, 0.08, 0]} rotation-z={x * -1.5}><coneGeometry args={[0.085, 0.3, 5]} /><meshStandardMaterial color={gold} metalness={0.55} roughness={0.28} /></mesh>)}
    <mesh position-y={-0.015}><torusGeometry args={[0.25, 0.045, 8, 24]} /><meshStandardMaterial color={gold} metalness={0.6} /></mesh>
  </group>;
  if (role === 'bao_ve') return <mesh position={[0.48, 1.0, 0.18]} rotation-y={-0.28} scale={[0.34, 0.43, 0.12]}>
    <dodecahedronGeometry args={[1, 0]} /><meshPhysicalMaterial color="#4b91c8" metalness={0.5} roughness={0.3} clearcoat={0.5} />
  </mesh>;
  if (role === 'cupid') return <group position={[0, 1.25, -0.42]}>
    <mesh scale={[0.18, 0.18, 0.09]} position={[-0.09, 0.08, 0]}><sphereGeometry args={[1, 16, 12]} /><meshStandardMaterial color="#ff6b9a" emissive="#b51f55" emissiveIntensity={0.5} /></mesh>
    <mesh scale={[0.18, 0.18, 0.09]} position={[0.09, 0.08, 0]}><sphereGeometry args={[1, 16, 12]} /><meshStandardMaterial color="#ff6b9a" emissive="#b51f55" emissiveIntensity={0.5} /></mesh>
    <mesh position-y={-0.08} rotation-z={Math.PI}><coneGeometry args={[0.19, 0.29, 3]} /><meshStandardMaterial color="#ff6b9a" /></mesh>
  </group>;
  if (['tien_tri','tien_tri_tap_su','hao_quang','phap_su_soi'].includes(role)) return <group position={[0, 1.95, 0]}>
    <mesh><octahedronGeometry args={[0.16, 0]} /><meshStandardMaterial color={role === 'phap_su_soi' ? '#ba4dff' : '#72e7ff'} emissive={role === 'phap_su_soi' ? '#8b22d0' : '#35c8ff'} emissiveIntensity={1.2} metalness={0.25} roughness={0.2} /></mesh>
    <mesh rotation-x={Math.PI / 2}><torusGeometry args={[0.28, 0.025, 6, 24]} /><meshStandardMaterial color={color || '#72e7ff'} emissive={color || '#72e7ff'} emissiveIntensity={0.45} /></mesh>
  </group>;
  if (['soi','soi_con','soi_don','soi_trum','soi_nguyen'].includes(role)) return <group position={[0, 1.82, -0.02]}>
    {[-1, 1].map(x => <mesh key={x} position={[x * 0.19, 0.08, 0]} rotation-z={-x * 0.38}><coneGeometry args={[0.12, 0.34, 6]} /><meshStandardMaterial color="#53566a" roughness={0.8} /></mesh>)}
    <mesh position-y={-0.13}><torusGeometry args={[0.32, 0.025, 6, 24]} /><meshStandardMaterial color="#a51e39" emissive="#77132c" emissiveIntensity={0.4} /></mesh>
  </group>;
  if (role === 'phap_su_cam') return <group position={[0, 1.38, 0.02]}>
    <mesh scale={[0.42, 0.48, 0.4]}><sphereGeometry args={[1, 18, 14]} /><meshPhysicalMaterial color="#765b43" roughness={0.92} /></mesh>
    <mesh position-y={-0.2} scale={[0.44, 0.09, 0.42]}><torusGeometry args={[1, 0.1, 8, 20]} /><meshStandardMaterial color="#392a20" /></mesh>
    <mesh position={[0, -0.44, 0.18]} rotation-x={0.18}><torusGeometry args={[0.12, 0.025, 6, 16]} /><meshStandardMaterial color={gold} /></mesh>
  </group>;
  if (role === 'tho_san') return <group position={[0.48, 1.02, 0.12]} rotation-z={-0.12}>
    <mesh rotation-z={Math.PI / 2}><torusGeometry args={[0.36, 0.045, 8, 28, Math.PI]} /><meshStandardMaterial color="#8b5e34" /></mesh>
    <mesh position-x={-0.35}><sphereGeometry args={[0.055, 10, 8]} /><meshStandardMaterial color={gold} /></mesh>
    <mesh position={[0, -0.24, 0]}><boxGeometry args={[0.1, 0.5, 0.08]} /><meshStandardMaterial color="#76502d" /></mesh>
    <mesh position={[0, -0.28, 0.08]}><boxGeometry args={[0.62, 0.06, 0.07]} /><meshStandardMaterial color="#b7c0ca" metalness={0.5} /></mesh>
  </group>;
  if (role === 'ba_gia') return <group position={[0.48, 0.75, 0.1]}>
    <mesh rotation-z={0.08}><cylinderGeometry args={[0.035, 0.05, 0.95, 8]} /><meshStandardMaterial color="#76502d" /></mesh>
    <mesh position-y={0.48}><torusGeometry args={[0.11, 0.04, 7, 16, Math.PI]} /><meshStandardMaterial color="#b7c0ca" metalness={0.5} /></mesh>
  </group>;
  if (role === 'thi_truong') return <group position={[0, 1.18, 0.34]}>
    <mesh><torusGeometry args={[0.22, 0.055, 8, 24]} /><meshStandardMaterial color={gold} metalness={0.55} /></mesh>
    <mesh position-y={-0.22}><dodecahedronGeometry args={[0.11]} /><meshStandardMaterial color="#f4c95d" metalness={0.55} /></mesh>
  </group>;
  if (role === 'tam_diem') return <group position={[0, 1.55, -0.32]}>
    <mesh><torusGeometry args={[0.26, 0.035, 6, 3]} /><meshStandardMaterial color="#e63946" emissive="#8f1822" emissiveIntensity={0.35} /></mesh>
    <mesh><octahedronGeometry args={[0.09]} /><meshStandardMaterial color={gold} emissive={gold} emissiveIntensity={0.4} /></mesh>
  </group>;
  if (role === 'gay_roi') return <group position={[0.5, 0.72, 0.1]}>
    <mesh><torusGeometry args={[0.13, 0.04, 8, 20]} /><meshStandardMaterial color={gold} metalness={0.6} /></mesh>
    <mesh position-y={-0.17}><cylinderGeometry args={[0.035, 0.055, 0.23, 8]} /><meshStandardMaterial color="#b77b35" metalness={0.35} /></mesh>
  </group>;
  if (role === 'nhan_ban') return <group position={[0.48, 1.1, 0.16]}>
    <mesh><boxGeometry args={[0.34, 0.52, 0.06]} /><meshPhysicalMaterial color="#9bd4e7" metalness={0.75} roughness={0.2} clearcoat={0.8} /></mesh>
    <mesh position-z={0.045}><boxGeometry args={[0.42, 0.6, 0.045]} /><meshStandardMaterial color="#b88645" metalness={0.5} /></mesh>
  </group>;
  if (role === 'phan_boi') return <group position={[0.48, 0.92, 0.12]} rotation-z={-0.3}>
    <mesh><boxGeometry args={[0.08, 0.52, 0.055]} /><meshStandardMaterial color="#b9c1cc" metalness={0.8} roughness={0.22} /></mesh>
    <mesh position-y={-0.28}><boxGeometry args={[0.3, 0.07, 0.08]} /><meshStandardMaterial color="#5b3420" /></mesh>
  </group>;
  if (['ma_ca_rong'].includes(role)) return <group position={[0, 1.04, -0.32]}>
    <mesh scale={[0.54, 0.7, 0.08]}><sphereGeometry args={[1, 14, 12]} /><meshStandardMaterial color="#4a101d" side={THREE.DoubleSide} roughness={0.72} /></mesh>
    {[-1, 1].map(x => <mesh key={x} position={[x * 0.2, 0.28, 0.08]} rotation-z={-x * 0.4}><coneGeometry args={[0.045, 0.18, 5]} /><meshStandardMaterial color="#f4e7db" /></mesh>)}
  </group>;
  if (['phu_thuy','muc_su','giao_chu'].includes(role)) return <group position={[0.5, 0.7, 0.1]}>
    <mesh rotation-z={0.12}><cylinderGeometry args={[0.035, 0.045, 0.9, 8]} /><meshStandardMaterial color="#76502f" /></mesh>
    <mesh position-y={0.46}><octahedronGeometry args={[0.14]} /><meshStandardMaterial color={role === 'giao_chu' ? gold : '#9b5de5'} emissive={role === 'giao_chu' ? gold : '#6f2dbd'} emissiveIntensity={0.7} /></mesh>
  </group>;
  if (role === 'tham_tu') return <group position={[0.47, 1.15, 0.17]}>
    <mesh rotation-z={-0.35}><torusGeometry args={[0.19, 0.035, 8, 20]} /><meshPhysicalMaterial color="#d5e6ef" metalness={0.72} roughness={0.2} /></mesh>
    <mesh position={[0.12, -0.18, 0]} rotation-z={-0.55}><cylinderGeometry args={[0.025, 0.025, 0.28, 8]} /><meshStandardMaterial color="#8b5e34" /></mesh>
  </group>;
  if (role === 'luc_si') return <group position={[0.47, 0.95, 0.13]} rotation-z={-0.3}>
    <mesh><cylinderGeometry args={[0.035, 0.035, 0.48, 10]} /><meshStandardMaterial color="#b8c4ce" metalness={0.7} roughness={0.3} /></mesh>
    {[-1, 1].map(x => <mesh key={x} position={[x * 0.26, 0, 0]}><sphereGeometry args={[0.13, 10, 8]} /><meshStandardMaterial color="#8c9aa8" metalness={0.65} /></mesh>)}
  </group>;
  if (role === 'say_ruou') return <group position={[0.48, 0.82, 0.13]} rotation-z={-0.18}>
    <mesh><cylinderGeometry args={[0.09, 0.12, 0.34, 10]} /><meshPhysicalMaterial color="#8f3d35" roughness={0.35} clearcoat={0.25} /></mesh>
    <mesh position-y={0.21}><cylinderGeometry args={[0.045, 0.055, 0.12, 8]} /><meshStandardMaterial color="#8b5e34" /></mesh>
    <mesh position-y={0.01}><boxGeometry args={[0.12, 0.11, 0.015]} /><meshStandardMaterial color="#e8d8ad" /></mesh>
  </group>;
  if (role === 'con_benh') return <group position={[0.36, 1.32, 0.14]}>
    {[[-0.12,0,0],[0.1,0.08,0.02],[0,-0.13,0.04]].map((p,i) => <mesh key={i} position={p} scale={0.08 + i*0.025}><sphereGeometry args={[1, 10, 8]} /><meshPhysicalMaterial color="#71c85a" emissive="#2b8c31" emissiveIntensity={0.35} transparent opacity={0.85} roughness={0.26} /></mesh>)}
  </group>;
  if (role === 'hon_ma') return <group position={[0, 1.02, 0]}>
    <mesh scale={[0.62, 0.88, 0.56]}><sphereGeometry args={[1, 16, 12]} /><meshPhysicalMaterial color="#9cecff" emissive="#36bfe5" emissiveIntensity={0.3} transparent opacity={0.18} roughness={0.2} depthWrite={false} /></mesh>
    <mesh position-y={0.55}><torusGeometry args={[0.38, 0.025, 6, 28]} /><meshStandardMaterial color="#b8f6ff" emissive="#6de2ff" emissiveIntensity={0.55} /></mesh>
  </group>;
  if (role === 'hoa_binh') return <group position={[0, 1.65, -0.12]}>
    {[-1,1].map(x => <group key={x} position-x={x*0.18} rotation-z={-x*0.42}>
      <mesh><cylinderGeometry args={[0.018,0.018,0.48,6]} /><meshStandardMaterial color="#8aa36b" /></mesh>
      {[-0.12,0.02,0.14].map(y => <mesh key={y} position={[x*0.08,y,0]} rotation-z={-x*0.55}><sphereGeometry args={[0.075,10,8]} /><meshStandardMaterial color="#b9d69a" /></mesh>)}
    </group>)}
  </group>;
  if (role === 'con_do') return <group position={[0.48, 0.83, 0.12]} rotation-z={-0.48}>
    <mesh><cylinderGeometry args={[0.045,0.05,0.72,8]} /><meshStandardMaterial color="#80522e" /></mesh>
    <mesh position-y={0.34}><torusGeometry args={[0.13,0.035,6,16,Math.PI]} /><meshStandardMaterial color="#9ca3af" metalness={0.55} /></mesh>
  </group>;
  if (role === 'xui_giuc') return <group position={[0.45, 1.06, 0.14]} rotation={[0.25,0.4,0.2]}>
    <mesh><dodecahedronGeometry args={[0.17,0]} /><meshPhysicalMaterial color="#f4c95d" metalness={0.48} roughness={0.26} /></mesh>
    {[[0,0.18,0],[-0.14,-0.05,0.12],[0.14,-0.05,-0.1]].map((p,i)=><mesh key={i} position={p}><sphereGeometry args={[0.025,8,8]} /><meshStandardMaterial color="#493326" /></mesh>)}
  </group>;
  if (role === 'lai_soi' || role === 'soi_nguyen') return <group position={[0, 1.82, -0.02]}>
    <mesh position={[0.2,0.05,0]} rotation-z={-0.35}><coneGeometry args={[0.13,0.36,6]} /><meshStandardMaterial color={role === 'lai_soi' ? '#7b8794' : '#4d365f'} /></mesh>
    <mesh position={[-0.2,0.05,0]} rotation-z={0.35}><coneGeometry args={[0.13,0.36,6]} /><meshStandardMaterial color="#53566a" /></mesh>
    {role === 'soi_nguyen' && <mesh position-y={-0.25}><torusGeometry args={[0.33,0.035,6,24]} /><meshStandardMaterial color="#9d4edd" emissive="#6b21a8" emissiveIntensity={0.45} /></mesh>}
  </group>;
  if (role === 'chan_doi') return <group position={[0, 1.38, 0.28]}>
    <mesh rotation-z={0.4}><boxGeometry args={[0.08,0.46,0.07]} /><meshStandardMaterial color="#4b3038" /></mesh>
    <mesh rotation-z={-0.4}><boxGeometry args={[0.08,0.46,0.07]} /><meshStandardMaterial color="#4b3038" /></mesh>
    <mesh><sphereGeometry args={[0.09,10,8]} /><meshStandardMaterial color="#b9a6a6" /></mesh>
  </group>;
  if (role === 'thoi_sao') return <group position={[0.48, 1.05, 0.13]} rotation-z={-0.55}>
    <mesh><cylinderGeometry args={[0.035,0.035,0.72,8]} /><meshStandardMaterial color="#9c6b3f" roughness={0.55} /></mesh>
    {[-0.18,-0.03,0.12,0.24].map(y=><mesh key={y} position={[0.045,y,0.02]}><sphereGeometry args={[0.018,6,6]} /><meshStandardMaterial color="#241b16" /></mesh>)}
  </group>;
  if (role === 'ba_dong') return <group position={[0.48, 1.02, 0.1]}>
    <mesh scale={[0.22,0.18,0.18]}><sphereGeometry args={[1,12,10]} /><meshPhysicalMaterial color="#5f2d91" emissive="#612c91" emissiveIntensity={0.7} roughness={0.16} clearcoat={0.8} /></mesh>
    <mesh position-y={-0.15}><cylinderGeometry args={[0.14,0.18,0.08,10]} /><meshStandardMaterial color="#c69b54" metalness={0.55} /></mesh>
  </group>;
  if (role === 'quan_tro') return <group position={[0, 1.95, 0]}>
    <mesh rotation-y={Math.PI/2}><cylinderGeometry args={[0.3,0.24,0.14,8]} /><meshStandardMaterial color="#29364d" /></mesh>
    <mesh position-y={0.08}><torusGeometry args={[0.22,0.035,6,20]} /><meshStandardMaterial color="#f2c14e" metalness={0.6} /></mesh>
    <mesh position-y={0.18}><sphereGeometry args={[0.065,8,8]} /><meshStandardMaterial color="#f2c14e" emissive="#f2c14e" emissiveIntensity={0.25} /></mesh>
  </group>;
  if (role === 'gia_lang') return <group position={[0.48, 0.78, 0.1]}>
    <mesh><cylinderGeometry args={[0.035,0.045,0.92,8]} /><meshStandardMaterial color="#76502d" /></mesh>
    <mesh position={[0,0.48,0]}><torusGeometry args={[0.13,0.03,6,16]} /><meshStandardMaterial color="#b7c0ca" metalness={0.55} /></mesh>
  </group>;
  return <group position={[0, 1.05, 0]}>
    <mesh><torusGeometry args={[0.43, 0.035, 6, 28]} /><meshStandardMaterial color={color || gold} emissive={color || gold} emissiveIntensity={0.28} /></mesh>
  </group>;
}
function GLBChibi({ home, action, face, color, role, characterModel, alive, party, hitAt, bagAt, tossed, lift = 0, onClick }) {
  const { scene, animations } = useGLTF('/models/' + characterModel + '.glb');
  const rigged = useMemo(() => {
    const object = cloneSkeleton(scene);
    object.traverse(node => {
      if (!node.isMesh) return;
      node.castShadow = true; node.receiveShadow = true;
      // Clone chỉ node/skeleton; giữ geometry/material dùng chung để tiết kiệm VRAM ở 30 người.
    });
    const box = new THREE.Box3().setFromObject(object);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const scale = 1.82 / Math.max(size.y, 0.001);
    object.scale.multiplyScalar(scale);
    object.position.x -= center.x * scale;
    object.position.y -= box.min.y * scale;
    object.position.z -= center.z * scale;
    const rig = attachCharacterRig(object, role);
    return { object, clips: rig.clips };
  }, [scene, role]);
  const model = rigged.object;
  const root = useRef(), modelRoot = useRef();
  const generatedAnimations = useMemo(() => [...animations, ...rigged.clips], [animations, rigged]);
  const { actions, names } = useAnimations(generatedAnimations, modelRoot);
  const motion = useRef({ actionAt: null, from: [...home], to: [...home], start: 0, state: 'Idle', deadAt: null, hitAt: null, hitUntil: 0 });
  const [animState, setAnimState] = useState('Idle');
  useFrame(({ clock }, delta) => {
    const g = root.current;
    if (!g) return;
    const now = clock.elapsedTime;
    const m = motion.current;
    if (hitAt != null && m.hitAt !== hitAt) { m.hitAt = hitAt; m.hitUntil = now + 0.48; }
    const t = action ? Math.max(0, (performance.now() - action.at) / 1000) : 999;
    const travelDistance = action?.dest ? Math.hypot(action.dest[0] - home[0], action.dest[1] - home[1]) : 0;
    const moving = !!(action?.dest && t < RUN);
    const atTarget = !!(action?.dest && t < RUN + ACT);
    const desired = atTarget ? action.dest : home;
    if (m.actionAt !== (action?.at ?? null) || Math.hypot(m.to[0] - desired[0], m.to[1] - desired[1]) > 0.05) {
      m.actionAt = action?.at ?? null;
      m.from = [g.position.x, g.position.z]; m.to = [...desired]; m.start = now;
    }
    const progress = clamp((now - m.start) / RUN, 0, 1), eased = progress * progress * (3 - 2 * progress);
    g.position.x = m.from[0] + (m.to[0] - m.from[0]) * eased;
    g.position.z = m.from[1] + (m.to[1] - m.from[1]) * eased;
    const look = moving ? desired : face || action?.look || [0, 0];
    const yaw = Math.atan2(look[0] - g.position.x, look[1] - g.position.z);
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, yaw, 5.5, Math.min(delta, 0.05));
    let state = 'Idle';
    if (!alive) {
      m.deadAt ??= now;
      state = now - m.deadAt < 0.7 ? 'Fall' : 'Death';
    } else {
      m.deadAt = null;
      if (party) state = 'Victory';
      else if (m.hitUntil > now) state = 'Hit';
      else if (action && t < RUN + ACT) state = action.bad ? 'Hit' : t < RUN ? (travelDistance > 4 ? 'Run' : 'Walk') : 'Skill';
      else if (action && t < RUN + ACT + 0.6) state = 'Hit';
    }
    if (state !== m.state) { m.state = state; setAnimState(state); }
    const phase = now * (state === 'Run' ? 15 : state === 'Walk' ? 9 : 2.1);
    const bounce = state === 'Run' ? Math.abs(Math.sin(phase)) * 0.22 : state === 'Walk' ? Math.abs(Math.sin(phase)) * 0.09 : state === 'Victory' ? Math.abs(Math.sin(phase)) * 0.36 : state === 'Idle' ? Math.sin(phase) * 0.045 : 0;
    g.position.y = (state === 'Death' ? 0 : bounce) + lift;
    if (modelRoot.current) {
      const rolePitch = state === 'Skill' && ['tien_tri','phap_su_soi','tham_tu','ba_dong'].includes(role) ? -0.2 : state === 'Skill' && ['bao_ve','tho_san','luc_si'].includes(role) ? 0.24 : state === 'Skill' && ['soi_nguyen','con_benh'].includes(role) ? 0.16 : state === 'Fall' ? 0.95 : state === 'Death' ? 1.42 : role === 'chan_doi' && state === 'Idle' ? 0.22 : 0;
      const roleRoll = state === 'Skill' && role === 'cupid' ? Math.sin(phase * 2) * 0.22 : state === 'Skill' && ['ma_ca_rong','soi','soi_don','soi_con','lai_soi'].includes(role) ? -0.15 : role === 'say_ruou' && state === 'Idle' ? Math.sin(phase * 0.7) * 0.13 : role === 'hon_ma' ? Math.sin(phase * 0.8) * 0.05 : state === 'Death' ? 0.35 : 0;
      modelRoot.current.rotation.x = THREE.MathUtils.damp(modelRoot.current.rotation.x, (state === 'Run' || state === 'Walk' ? 0.18 : state === 'Fall' ? 1.0 : rolePitch), 5, Math.min(delta, 0.05));
      modelRoot.current.rotation.z = THREE.MathUtils.damp(modelRoot.current.rotation.z, state === 'Run' || state === 'Walk' ? Math.sin(phase) * 0.1 : roleRoll, 5, Math.min(delta, 0.05));
      if (state === 'Skill' && role === 'cupid') modelRoot.current.rotation.y += delta * 0.28;
      if (state === 'Victory') modelRoot.current.rotation.y += delta * 0.35;
      const squash = state === 'Run' ? 1 + Math.abs(Math.sin(phase)) * 0.045 : state === 'Walk' ? 1 + Math.abs(Math.sin(phase)) * 0.02 : state === 'Hit' ? 0.94 : state === 'Death' ? 0.72 : state === 'Fall' ? 0.9 : 1;
      modelRoot.current.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    }
  });
  // Ưu tiên clip procedural được tạo riêng cho vai trò; clip nhúng chỉ là fallback.
  // Tên trạng thái chuẩn giúp mọi GLB có cùng state machine, không phụ thuộc tên clip gốc.
  const embeddedToken = animState === 'Skill' ? (ROLE_CLIPS[role] || 'skill') : animState.toLowerCase();
  const embeddedName = names.find(name => new RegExp(embeddedToken, 'i').test(name))
    || names.find(name => new RegExp(animState, 'i').test(name))
    || names.find(name => /idle|stand|breath/i.test(name)) || names[0];
  const clipName = actions[animState] ? animState : embeddedName;
  const activeAction = clipName ? actions[clipName] : null;
  const activeRef = useRef(null);
  useEffect(() => {
    if (!activeAction || activeRef.current === activeAction) return;
    const clip = generatedAnimations.find(item => item.name === clipName);
    const oneShot = ['Skill', 'Hit', 'Fall', 'Death'].includes(animState);
    activeAction.reset();
    activeAction.enabled = true;
    activeAction.setEffectiveTimeScale(1);
    activeAction.setEffectiveWeight(1);
    activeAction.setLoop(clip?.userData?.loop ?? (oneShot ? THREE.LoopOnce : THREE.LoopRepeat), oneShot ? 1 : Infinity);
    activeAction.clampWhenFinished = oneShot;
    const previous = activeRef.current;
    // Cross-fade hai action trong cùng mixer; không để hai pose cùng trọng số 1.
    if (previous && previous !== activeAction) previous.crossFadeTo(activeAction, animState === 'Death' ? 0.38 : 0.30, false);
    activeAction.fadeIn(previous ? 0.30 : 0.16).play();
    activeRef.current = activeAction;
  }, [activeAction, clipName, animState, generatedAnimations]);
  return <group ref={root} position={[home[0], lift, home[1]]} onClick={onClick}>
    <group ref={modelRoot}>
      <primitive object={model} />
      <RoleAccessory role={role} color={color} />
      {bagAt != null && <group position={[0, 1.45, 0.08]}>
        <mesh scale={[0.43, 0.5, 0.42]}><sphereGeometry args={[1, 16, 12]} /><meshStandardMaterial color="#876247" roughness={0.9} /></mesh>
        <mesh position-y={-0.25} scale={[0.45, 0.08, 0.43]}><torusGeometry args={[1, 0.09, 8, 20]} /><meshStandardMaterial color="#493326" /></mesh>
      </group>}
      {tossed && <mesh position={[0, 0.1, 0]} rotation-x={Math.PI / 2}><torusGeometry args={[0.67, 0.035, 6, 24]} /><meshStandardMaterial color="#dc2626" emissive="#dc2626" emissiveIntensity={0.5} /></mesh>}
      <mesh position-y={0.035} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.52, 0.025, 6, 28]} />
        <meshStandardMaterial color={color || '#ef3b4a'} emissive={color || '#ef3b4a'} emissiveIntensity={0.35} />
      </mesh>
    </group>
  </group>;
}

// Models không có clip nhúng vẫn dùng bộ chuyển động procedural; model lỗi/tải chậm có fallback Chibi.
export function Chibi(props) {
  const id = props.characterModel;
  if (!id || id === 'procedural') return <ProceduralChibi {...props} />;
  return <Suspense fallback={<ProceduralChibi {...props} />}>
    <GLBChibi {...props} />
  </Suspense>;
}
