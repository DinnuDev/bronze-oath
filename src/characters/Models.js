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
// the chapter guardians: a body from the cast, resized and re-armed
const GUARDIANS = {
  cyclops: { body: 'cyclops', h: 5, arm: 2.75, weapon: 'club' },
};
export function buildGuardian(kind) {
  const G = GUARDIANS[kind], src = A.chars[G.body].material, { sk, mesh } = body(G.body, G.h);
  mesh.material = src.clone(); mesh.material.onBeforeCompile = src.onBeforeCompile; mesh.material.customProgramCacheKey = src.customProgramCacheKey;
  if (G.stone) { const m = A.mat.marble, o = mesh.material; o.map = m.map; o.roughnessMap = m.roughnessMap; o.metalnessMap = null; o.metalness = 0; o.roughness = 0.8; o.color.setRGB(1.25, 1.2, 1.14); }
  if (G.tint) mesh.material.color.set(G.tint);
  const glows = !!mesh.material.emissiveMap; // only the eyes light up where the atlas has an eye mask
  if (!glows) { mesh.material.emissive = new THREE.Color(0); mesh.material.emissiveIntensity = 0.045; }
  const arms = armHands(sk, G.arm, G.weapon, G.shield), eye = A.chars[G.body].meta.eye || [0, 0.1, 0.14];
  if (G.stone) for (const o of [arms.weapon.children[0], arms.shield]) { o.material = o.material.clone(); o.material.map = A.mat.marble.map; o.material.metalnessMap = null; o.material.metalness = 0; o.material.color.setRGB(1.2, 1.15, 1.08); }
  if (G.stone) arms.weapon.userData.material = arms.weapon.children[0].material;
  if (G.horns) for (const s of [-1, 1]) {
    // swept bull horns: a tapering tube bent out, up and forward
    const c = new THREE.CatmullRomCurve3([[0.12, 0.3, 0.04], [0.42, 0.34, 0.0], [0.72, 0.5, 0.1], [0.8, 0.82, 0.3]].map(([x, y, z]) => new THREE.Vector3(x * s, y, z)));
    const g = new THREE.TubeGeometry(c, 24, 0.1, 12), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { const u = Math.floor(i / 13) / 24, o = c.getPointAt(u); v.fromBufferAttribute(p, i).sub(o).multiplyScalar(1 - u * 0.94).add(o); p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); const h = new THREE.Mesh(g, A.mat.horn ||= new THREE.MeshStandardMaterial({ color: 0xd8c49c, roughness: 0.42 })); h.castShadow = true; sk.bones.head.add(h);
  }
  sk.root.scale.setScalar(G.scale || 1);
  return { sk, mesh, ...arms, eye, scale: G.scale || 1 };
}

/** Marble guardian: the hero's body on guard, turned to stone: the pose is baked into one plain mesh shared by every statue */
let stone = null;
export function buildStatue(mat) {
  if (!stone) {
    const { sk, mesh } = body('statue', 2.1), h = armHands(sk, 1.02, 'spear', 'aspis'), p = new Float32Array(91), v = new THREE.Vector3(), n = new THREE.Vector3(), N3 = new THREE.Matrix3();
    CLIPS.guard.sample(0, p); sk.apply(p); sk.root.updateMatrixWorld(true); mesh.skeleton.update();
    const P = [], N = [], U = [], push = (g, pos) => { const ix = g.index; for (let k = 0; k < ix.count; k++) { const i = ix.getX(k); pos(i); v.toArray(P, P.length); n.toArray(N, N.length); U.push(g.attributes.uv.getX(i), g.attributes.uv.getY(i)); } };
    { const g = mesh.geometry, b = new THREE.Vector3(); push(g, (i) => { v.fromBufferAttribute(g.attributes.position, i); n.fromBufferAttribute(g.attributes.normal, i); b.copy(v).addScaledVector(n, 0.001); mesh.applyBoneTransform(i, v); mesh.applyBoneTransform(i, b); n.subVectors(b, v).normalize(); }); }
    for (const m of [h.weapon.children[0], h.shield]) { N3.getNormalMatrix(m.matrixWorld); const g = m.geometry; push(g, (i) => { v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m.matrixWorld); n.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(N3).normalize(); }); }
    stone = new THREE.BufferGeometry(); stone.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); stone.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); stone.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); stone.userData.shared = true; mesh.skeleton.dispose();
  }
  const root = new THREE.Group(), m = new THREE.Mesh(stone, mat); m.castShadow = m.receiveShadow = true; root.add(m); return { root };
}
