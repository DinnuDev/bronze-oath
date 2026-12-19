import * as THREE from 'three';
import { Skeleton, CLIPS } from './Rig.js';

// Character factory: each figure is one skinned mesh with a baked 2K/1K atlas, plus weapons and shields
// parented to its hands. Geometry, textures and materials are shared between instances.

let A; // AssetManager
export function initModels(assets) { A = assets; }

function body(kind, height) {
  const c = A.chars[kind], sk = new Skeleton(c.meta);
  const mesh = sk.skin(c.geometry, c.material, c.joints, height);
  return { sk, mesh };
}
const TIP = { sword: [0.12, 0.68], helios: [0.12, 0.82], spear: [0.9, 1.6], kopis: [0.12, 0.74], rusty: [0.1, 0.65], hammer: [0.5, 0.86], club: [0.5, 1.25] };

export function buildWeapon(id) {
  const src = A.gear[id], g = new THREE.Group();
  const m = new THREE.Mesh(src.geometry, src.material.clone());
  m.material.onBeforeCompile = src.material.onBeforeCompile; m.material.customProgramCacheKey = src.material.customProgramCacheKey;
  m.castShadow = true; g.add(m);
  const base = new THREE.Object3D(), tip = new THREE.Object3D();
  base.position.z = TIP[id][0]; tip.position.z = TIP[id][1]; g.add(base, tip);
  g.userData = { base, tip, id, material: m.material };
  return g;
}
export function buildShield(id) {
  const s = A.gear[id], m = new THREE.Mesh(s.geometry, s.material);
  m.castShadow = m.receiveShadow = true;
  return m;
}
function armHands(sk, scale, weaponId, shieldId) {
  const mount = new THREE.Group(); mount.position.set(-0.088 * scale, -0.03 * scale, 0.006 * scale); mount.scale.setScalar(scale);
  sk.bones.handR.add(mount);
  let weapon = null, shield = null;
  if (weaponId) { weapon = buildWeapon(weaponId); mount.add(weapon); }
  if (shieldId) { shield = buildShield(shieldId); shield.position.set(0.16 * scale, 0.075 * scale, 0.0); shield.scale.setScalar(scale); sk.bones.elbowL.add(shield); }
  return { weaponMount: mount, weapon, shield };
}

export function buildHero() {
  const { sk, mesh } = body('hero', 2.1);
  return { sk, mesh, ...armHands(sk, 1.02, null, 'aspis') };
}
export function buildRaider() { const { sk, mesh } = body('raider', 1.9); return { sk, mesh, ...armHands(sk, 1, 'rusty', 'round') }; }
export function buildBone() { const { sk, mesh } = body('bone', 1.9); return { sk, mesh, ...armHands(sk, 1, 'rusty', null) }; }
export function buildSentinel() { const { sk, mesh } = body('sentinel', 2.6); return { sk, mesh, ...armHands(sk, 1.32, 'hammer', 'tower') }; }
export function buildHarpy() { const { sk, mesh } = body('harpy', 2.2); return { sk, mesh, wings: ['L', 'R'].map((s) => ['shoulder', 'elbow', 'hand'].map((b) => sk.bones[b + s])) }; }
export function buildCyclops() {
  const { sk, mesh } = body('cyclops', 5);
  mesh.material = mesh.material.clone();
  mesh.material.onBeforeCompile = A.chars.cyclops.material.onBeforeCompile; mesh.material.customProgramCacheKey = A.chars.cyclops.material.customProgramCacheKey;
  return { sk, mesh, ...armHands(sk, 2.75, 'club', null), eye: A.chars.cyclops.meta.eye };
}

/** Marble guardian: the hero's body posed on guard, re-surfaced in stone. */
export function buildStatue(mat) {
  const { sk, mesh } = body('statue', 2.1);
  mesh.material = mat;
  const h = armHands(sk, 1.02, 'spear', 'aspis');
  h.weapon.traverse((o) => { if (o.isMesh) o.material = mat; }); h.shield.material = mat;
  const p = new Float32Array(91); CLIPS.guard.sample(0, p); sk.apply(p);
  return sk;
}
