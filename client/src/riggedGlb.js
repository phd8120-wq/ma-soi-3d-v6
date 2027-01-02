import * as THREE from 'three';

// Tạo rig xương và bộ clip riêng cho từng clone GLB. Geometry/material gốc được
// dùng chung; skin attributes và Skeleton thuộc riêng clone để 30 người không
// điều khiển chung một bộ xương.
const BONE_LAYOUT = [
  ['Root', null, [0, 0, 0]],
  ['Pelvis', 'Root', [0, 0.34, 0]],
  ['Spine', 'Pelvis', [0, 0.37, 0]],
  ['Chest', 'Spine', [0, 0.27, 0]],
  ['Neck', 'Chest', [0, 0.24, 0]],
  ['Head', 'Neck', [0, 0.19, 0]],
  ['LShoulder', 'Chest', [-0.22, 0.16, 0]],
  ['LElbow', 'LShoulder', [-0.20, -0.10, 0]],
  ['LHand', 'LElbow', [-0.18, -0.10, 0]],
  ['RShoulder', 'Chest', [0.22, 0.16, 0]],
  ['RElbow', 'RShoulder', [0.20, -0.10, 0]],
  ['RHand', 'RElbow', [0.18, -0.10, 0]],
  ['LHip', 'Pelvis', [-0.13, -0.04, 0]],
  ['LKnee', 'LHip', [0, -0.27, 0]],
  ['LFoot', 'LKnee', [0, -0.25, 0.06]],
  ['RHip', 'Pelvis', [0.13, -0.04, 0]],
  ['RKnee', 'RHip', [0, -0.27, 0]],
  ['RFoot', 'RKnee', [0, -0.25, 0.06]]
];

const ROLE_MOTION = {
  // Pháp thuật / tiên tri: động tác tròn, mềm, tập trung ở đầu và cổ tay.
  tien_tri:{kind:'mystic',sway:0.65,flow:1.2,skill:1.0}, tien_tri_tap_su:{kind:'mystic',sway:0.9,flow:1.35,skill:0.82},
  hao_quang:{kind:'mystic',sway:0.7,flow:1.5,skill:1.2}, phu_thuy:{kind:'mystic',sway:0.55,flow:1.1,skill:1.35},
  phap_su_soi:{kind:'mystic',sway:0.35,flow:1.45,skill:1.5}, ba_dong:{kind:'mystic',sway:1.0,flow:1.1,skill:1.25},
  muc_su:{kind:'mystic',sway:0.3,flow:0.65,skill:0.75}, giao_chu:{kind:'mystic',sway:0.45,flow:0.8,skill:1.1},
  // Phòng thủ / sức mạnh: trọng tâm thấp, tay giữ chắc.
  bao_ve:{kind:'guard',sway:0.25,flow:0.45,skill:1.25}, luc_si:{kind:'guard',sway:0.2,flow:0.3,skill:1.5},
  hoang_tu:{kind:'regal',sway:0.3,flow:0.5,skill:1.1}, thi_truong:{kind:'regal',sway:0.35,flow:0.55,skill:0.9},
  quan_tro:{kind:'regal',sway:0.15,flow:0.3,skill:0.5},
  // Tấn công / săn đuổi: bước dài, vai và thân đổ về trước.
  soi:{kind:'predator',sway:0.25,flow:0.8,skill:1.35}, soi_con:{kind:'predator',sway:0.5,flow:1.2,skill:1.5},
  soi_don:{kind:'predator',sway:0.18,flow:0.55,skill:1.45}, soi_trum:{kind:'predator',sway:0.12,flow:0.45,skill:1.6},
  ma_ca_rong:{kind:'predator',sway:0.28,flow:0.65,skill:1.3}, lai_soi:{kind:'predator',sway:0.4,flow:1.0,skill:1.2},
  phan_boi:{kind:'predator',sway:0.22,flow:0.6,skill:1.15}, tho_san:{kind:'hunter',sway:0.2,flow:0.7,skill:1.4},
  con_do:{kind:'brawler',sway:0.5,flow:0.8,skill:1.35}, xui_giuc:{kind:'trickster',sway:1.3,flow:1.5,skill:1.4},
  // Xã hội / hỗ trợ: cử chỉ rõ và biểu cảm nhiều hơn.
  cupid:{kind:'performer',sway:1.2,flow:1.5,skill:1.4}, hoa_binh:{kind:'performer',sway:0.8,flow:1.0,skill:0.7},
  ngo:{kind:'performer',sway:1.5,flow:1.4,skill:0.9}, tam_diem:{kind:'performer',sway:0.7,flow:0.9,skill:0.85},
  gay_roi:{kind:'performer',sway:1.4,flow:1.35,skill:1.3}, thoi_sao:{kind:'performer',sway:0.9,flow:1.25,skill:1.2},
  nhan_ban:{kind:'trickster',sway:0.75,flow:1.1,skill:1.1}, say_ruou:{kind:'trickster',sway:1.7,flow:1.6,skill:0.8},
  chan_doi:{kind:'frail',sway:1.4,flow:0.5,skill:0.65}, con_benh:{kind:'frail',sway:1.5,flow:0.65,skill:0.7},
  hon_ma:{kind:'spectral',sway:0.45,flow:0.8,skill:1.0}, soi_nguyen:{kind:'spectral',sway:0.35,flow:0.7,skill:1.1},
  gia_lang:{kind:'elder',sway:0.55,flow:0.4,skill:0.7}, ba_gia:{kind:'elder',sway:0.8,flow:0.55,skill:1.0},
  dan_lang:{kind:'civilian',sway:0.7,flow:0.85,skill:0.8}
};
const ROLE_STYLE = {
  mystic:{head:0.11,arm:0.16,lean:-0.08}, guard:{head:0.035,arm:0.08,lean:0.10},
  regal:{head:0.025,arm:0.12,lean:-0.035}, predator:{head:0.07,arm:0.2,lean:0.16},
  hunter:{head:0.045,arm:0.18,lean:0.08}, brawler:{head:0.08,arm:0.24,lean:0.13},
  trickster:{head:0.15,arm:0.22,lean:-0.04}, performer:{head:0.16,arm:0.2,lean:-0.06},
  frail:{head:0.18,arm:0.1,lean:0.18}, spectral:{head:0.06,arm:0.12,lean:-0.12},
  elder:{head:0.12,arm:0.09,lean:0.12}, civilian:{head:0.07,arm:0.1,lean:0}
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Skin attributes are identical for identical GLB mesh transforms; share these
// immutable geometries between player clones while keeping each Skeleton private.
const skinnedGeometryCache = new Map();
const Q = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));

function makePose(name, phase, role) {
  const p = {};
  const wave = Math.sin(phase), wave2 = Math.sin(phase + Math.PI);
  const put = (bone, x, y, z) => { p[bone] = Q(x, y, z); };
  put('Pelvis', 0, 0, name === 'Run' ? wave * 0.12 : name === 'Walk' ? wave * 0.045 : name === 'Idle' ? wave * 0.018 : 0);
  put('Spine', name === 'Run' ? 0.20 : name === 'Walk' ? 0.08 : name === 'Hit' ? -0.25 : name === 'Fall' || name === 'Death' ? 0.8 : 0, 0, name === 'Run' ? wave * 0.06 : name === 'Idle' ? wave * 0.012 : 0);
  put('Chest', name === 'Run' ? 0.08 : name === 'Skill' ? -0.08 : 0, 0, 0);
  put('Neck', 0, 0, name === 'Idle' ? Math.sin(phase * 0.43) * 0.025 : 0);
  put('Head', name === 'Hit' ? -0.2 : name === 'Fall' || name === 'Death' ? 0.45 : 0, 0, name === 'Idle' ? Math.sin(phase * 0.37) * 0.045 : 0);
  const armL = name === 'Run' || name === 'Walk' ? wave * (name === 'Run' ? 0.62 : 0.32) : name === 'Victory' ? -1.9 : name === 'Skill' ? -1.1 : name === 'Hit' ? 0.8 : name === 'Fall' ? -1.35 : name === 'Death' ? 0.9 : Math.sin(phase * 0.6) * 0.06;
  const armR = name === 'Run' || name === 'Walk' ? wave2 * (name === 'Run' ? 0.62 : 0.32) : name === 'Victory' ? -1.9 : name === 'Skill' ? -1.1 : name === 'Hit' ? -0.8 : name === 'Fall' ? 1.35 : name === 'Death' ? -0.9 : Math.sin(phase * 0.6 + 1) * 0.06;
  put('LShoulder', 0, 0, armL); put('RShoulder', 0, 0, armR);
  put('LElbow', name === 'Run' || name === 'Walk' ? -0.45 : name === 'Skill' ? -0.7 : name === 'Victory' ? -0.35 : 0, 0, 0);
  put('RElbow', name === 'Run' || name === 'Walk' ? -0.45 : name === 'Skill' ? -0.7 : name === 'Victory' ? -0.35 : 0, 0, 0);
  put('LHip', name === 'Run' ? wave * 0.65 : name === 'Walk' ? wave * 0.34 : name === 'Fall' || name === 'Death' ? -0.55 : 0, 0, 0);
  put('RHip', name === 'Run' ? wave2 * 0.65 : name === 'Walk' ? wave2 * 0.34 : name === 'Fall' || name === 'Death' ? 0.55 : 0, 0, 0);
  put('LKnee', name === 'Run' ? Math.max(0, -wave) * 0.9 : name === 'Walk' ? Math.max(0, -wave) * 0.42 : name === 'Fall' ? 0.8 : 0);
  put('RKnee', name === 'Run' ? Math.max(0, -wave2) * 0.9 : name === 'Walk' ? Math.max(0, -wave2) * 0.42 : name === 'Fall' ? 0.8 : 0);
  put('LFoot', name === 'Run' || name === 'Walk' ? -wave * 0.22 : 0);
  put('RFoot', name === 'Run' || name === 'Walk' ? -wave2 * 0.22 : 0);
  if (name === 'Skill') {
    if (['bao_ve', 'tho_san', 'luc_si'].includes(role)) { put('RShoulder', 0, 0, -1.65); put('RElbow', -0.8, 0, 0); }
    else if (['cupid', 'tien_tri', 'phu_thuy', 'phap_su_soi', 'ba_dong'].includes(role)) { put('LShoulder', 0, 0, -1.75); put('LElbow', -0.55, 0, 0); }
    else if (['soi', 'soi_con', 'soi_don', 'soi_trum', 'ma_ca_rong', 'lai_soi'].includes(role)) { put('Spine', 0.32, 0, -0.08); put('LShoulder', 0, 0, -1.2); put('RShoulder', 0, 0, 1.2); }
  }
  // Signature cho TẤT CẢ trạng thái: mỗi vai trò có nhịp, biên độ và trọng tâm riêng.
  const profile = ROLE_MOTION[role] || ROLE_MOTION.dan_lang;
  const style = ROLE_STYLE[profile.kind] || ROLE_STYLE.civilian;
  const wave3 = Math.sin(phase * profile.flow + 0.7);
  const add = (bone, x = 0, y = 0, z = 0) => {
    p[bone] = (p[bone] || new THREE.Quaternion()).multiply(Q(x, y, z)).normalize();
  };
  if (name === 'Idle') {
    add('Pelvis', 0, wave3 * 0.012 * profile.sway, wave3 * style.lean * 0.12);
    add('Spine', wave3 * style.lean * 0.08, 0, Math.sin(phase * 0.55) * style.lean * 0.12);
    add('Head', Math.sin(phase * 0.42 + 0.8) * style.head, 0, wave3 * style.head * 0.45);
    add('LShoulder', 0, 0, wave3 * style.arm * 0.28);
    add('RShoulder', 0, 0, -wave3 * style.arm * 0.28);
  } else if (name === 'Walk' || name === 'Run') {
    const speed = name === 'Run' ? 1 : 0.58;
    add('Spine', profile.kind === 'predator' || profile.kind === 'hunter' ? 0.08 : 0, 0, style.lean * 0.18);
    add('Chest', 0, 0, Math.sin(phase * profile.flow) * 0.045 * profile.sway);
    add('Head', Math.sin(phase * 0.5) * style.head * 0.3, 0, -Math.sin(phase * profile.flow) * 0.035);
    add('LShoulder', 0, 0, Math.sin(phase * profile.flow) * style.arm * speed);
    add('RShoulder', 0, 0, -Math.sin(phase * profile.flow) * style.arm * speed);
    add('Pelvis', 0, 0, Math.sin(phase * profile.flow) * 0.045 * profile.sway);
  } else if (name === 'Skill') {
    add('Spine', style.lean * profile.skill * 0.55, 0, style.lean * 0.35);
    add('Head', -style.head * 0.65, 0, style.head * 0.35);
    add('LShoulder', 0, 0, -style.arm * profile.skill * 0.65);
    add('RShoulder', 0, 0, style.arm * profile.skill * 0.65);
    if (profile.kind === 'mystic' || profile.kind === 'spectral') {
      add('LShoulder', Math.sin(phase * 2) * 0.12, 0, -0.12);
      add('RShoulder', -Math.sin(phase * 2 + 0.8) * 0.12, 0, 0.12);
    }
    if (profile.kind === 'guard' || profile.kind === 'brawler') {
      add('Pelvis', -0.08, 0, 0); add('LKnee', 0.12, 0, 0); add('RKnee', 0.12, 0, 0);
    }
    if (profile.kind === 'predator') {
      add('Spine', 0.18, 0, 0); add('Head', -0.12, 0, 0);
    }
  } else if (name === 'Hit') {
    add('Spine', -0.12 * profile.skill, 0, Math.sin(phase * 2) * 0.12);
    add('Head', 0.12 + style.head * 0.5, 0, -Math.sin(phase * 2) * 0.1);
    add('LShoulder', 0, 0, style.arm * 0.45);
    add('RShoulder', 0, 0, -style.arm * 0.45);
  } else if (name === 'Fall' || name === 'Death') {
    const settle = name === 'Death' ? 1 : 0.72;
    add('Spine', style.lean * settle, 0, profile.kind === 'frail' ? 0.18 : 0.08);
    add('Head', style.head * settle, 0, style.lean * 0.5);
    add('LShoulder', 0, 0, -style.arm * settle);
    add('RShoulder', 0, 0, style.arm * settle);
    add('LKnee', 0.12 * settle, 0, 0); add('RKnee', -0.1 * settle, 0, 0);
  } else if (name === 'Victory') {
    add('Spine', -0.12 * profile.skill, 0, 0);
    add('Head', -style.head, 0, Math.sin(phase * 2) * style.head);
    add('LShoulder', 0, 0, -style.arm * 0.7);
    add('RShoulder', 0, 0, style.arm * 0.7);
  }
  return p;
}

function createClips(bones, role) {
  const definitions = [
    ['Idle', 2.4, THREE.LoopRepeat], ['Walk', 0.82, THREE.LoopRepeat], ['Run', 0.55, THREE.LoopRepeat],
    ['Skill', 0.9, THREE.LoopOnce], ['Hit', 0.42, THREE.LoopOnce], ['Fall', 0.62, THREE.LoopOnce],
    ['Death', 1.1, THREE.LoopOnce], ['Victory', 1.25, THREE.LoopRepeat]
  ];
  return definitions.map(([name, duration, loopMode]) => {
    const tracks = [];
    const frames = 9;
    for (const [boneName] of BONE_LAYOUT) {
      const bone = bones[boneName];
      if (!bone) continue;
      const times = [], values = [];
      for (let i = 0; i < frames; i++) {
        const t = duration * i / (frames - 1);
        const pose = makePose(name, (i / (frames - 1)) * Math.PI * 2, role);
        const q = pose[boneName] || new THREE.Quaternion();
        times.push(t); values.push(q.x, q.y, q.z, q.w);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values));
    }
    const clip = new THREE.AnimationClip(name, duration, tracks);
    clip.userData = { loop: loopMode, role, signature: ROLE_MOTION[role]?.kind || 'civilian' };
    return clip;
  });
}

export function attachCharacterRig(object, role) {
  object.updateMatrixWorld(true);
  const inverseRoot = object.matrixWorld.clone().invert();
  const worldBounds = new THREE.Box3().setFromObject(object);
  const localBounds = worldBounds.clone();
  const corners = [];
  for (const x of [worldBounds.min.x, worldBounds.max.x])
    for (const y of [worldBounds.min.y, worldBounds.max.y])
      for (const z of [worldBounds.min.z, worldBounds.max.z])
        corners.push(V(x, y, z).applyMatrix4(inverseRoot));
  localBounds.makeEmpty(); corners.forEach(point => localBounds.expandByPoint(point));
  const min = localBounds.min, max = localBounds.max;
  const height = Math.max(max.y - min.y, 0.001), width = Math.max(max.x - min.x, height * 0.22);
  const centerX = (min.x + max.x) * 0.5, centerZ = (min.z + max.z) * 0.5;
  const point = (x, y, z = centerZ) => V(centerX + x * width, min.y + y * height, z);
  const anchors = {
    Root: point(0, 0.03), Pelvis: point(0, 0.28), Spine: point(0, 0.48),
    Chest: point(0, 0.64), Neck: point(0, 0.79), Head: point(0, 0.9),
    LShoulder: point(-0.23, 0.66), LElbow: point(-0.36, 0.49), LHand: point(-0.43, 0.31),
    RShoulder: point(0.23, 0.66), RElbow: point(0.36, 0.49), RHand: point(0.43, 0.31),
    LHip: point(-0.13, 0.28), LKnee: point(-0.14, 0.14), LFoot: point(-0.14, 0.035),
    RHip: point(0.13, 0.28), RKnee: point(0.14, 0.14), RFoot: point(0.14, 0.035)
  };
  const bones = {};
  for (const [name, parentName] of BONE_LAYOUT) {
    const bone = new THREE.Bone(); bone.name = name; bones[name] = bone;
    const parent = parentName ? bones[parentName] : object;
    parent.add(bone);
    const absolute = anchors[name] || point(0, 0.2);
    bone.position.copy(parentName ? absolute.clone().sub(anchors[parentName]) : absolute);
  }
  object.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(BONE_LAYOUT.map(([name]) => bones[name]));
  const meshes = [];
  object.traverse(node => { if (node.isMesh && !node.isSkinnedMesh) meshes.push(node); });
  for (const mesh of meshes) {
    const relativeMatrix = inverseRoot.clone().multiply(mesh.matrixWorld);
    const geometryKey = mesh.geometry.uuid + ':' + relativeMatrix.elements.map(value => value.toFixed(5)).join(',');
    let geometry = skinnedGeometryCache.get(geometryKey);
    if (!geometry) {
      geometry = mesh.geometry.clone();
      const position = geometry.getAttribute('position');
      const indices = new Uint16Array(position.count * 4);
      const weights = new Float32Array(position.count * 4);
      const local = new THREE.Vector3();
      const candidates = Object.entries(anchors).map(([name, anchor]) => ({ index: BONE_LAYOUT.findIndex(item => item[0] === name), anchor }));
      for (let i = 0; i < position.count; i++) {
        local.fromBufferAttribute(position, i).applyMatrix4(relativeMatrix);
        const nearest = candidates.map(item => ({ ...item, d: local.distanceToSquared(item.anchor) })).sort((a, b) => a.d - b.d).slice(0, 2);
        const invA = 1 / Math.max(nearest[0].d, 0.00001), invB = 1 / Math.max(nearest[1].d, 0.00001);
        const total = invA + invB;
        indices.set([nearest[0].index, nearest[1].index, 0, 0], i * 4);
        weights.set([invA / total, invB / total, 0, 0], i * 4);
      }
      geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
      geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
      skinnedGeometryCache.set(geometryKey, geometry);
    }
    const skinned = new THREE.SkinnedMesh(geometry, mesh.material);
    skinned.name = mesh.name; skinned.position.copy(mesh.position); skinned.quaternion.copy(mesh.quaternion);
    skinned.scale.copy(mesh.scale); skinned.matrix.copy(mesh.matrix); skinned.matrixAutoUpdate = mesh.matrixAutoUpdate;
    skinned.castShadow = true; skinned.receiveShadow = true; skinned.frustumCulled = false;
    mesh.parent.add(skinned); mesh.parent.remove(mesh);
    skinned.bind(skeleton);
  }
  object.updateMatrixWorld(true);
  skeleton.calculateInverses();
  const clips = createClips(bones, role);
  return { skeleton, bones, clips };
}
