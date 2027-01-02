import assert from 'node:assert/strict';
import * as THREE from 'three';
import { attachCharacterRig } from '../src/riggedGlb.js';

const model = new THREE.Group();
const body = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.45, 0.9, 6, 12),
  new THREE.MeshStandardMaterial({ color: '#e2b36d' })
);
body.name = 'StaticBody';
model.add(body);
model.updateMatrixWorld(true);

const rig = attachCharacterRig(model, 'bao_ve');
const skinned = [];
model.traverse(node => { if (node.isSkinnedMesh) skinned.push(node); });
assert.equal(skinned.length, 1, 'Static mesh must be converted to SkinnedMesh');
assert.equal(rig.skeleton.bones.length, 18, 'Expected full 18-bone hierarchy');
assert.equal(rig.clips.length, 8, 'Expected eight generated animation clips');
assert.deepEqual(rig.clips.map(clip => clip.name), ['Idle','Walk','Run','Skill','Hit','Fall','Death','Victory']);
const skinWeights = skinned[0].geometry.getAttribute('skinWeight');
for (let i = 0; i < skinWeights.count; i++) {
  const sum = skinWeights.getX(i) + skinWeights.getY(i) + skinWeights.getZ(i) + skinWeights.getW(i);
  assert.ok(Math.abs(sum - 1) < 1e-5, 'Skin weights must normalize to one');
}
assert.ok(rig.clips.find(clip => clip.name === 'Skill').tracks.some(track => track.name.includes('RShoulder.quaternion')));
console.log('RIG TEST PASSED: 18 bones, 8 clips, normalized skin weights.');
