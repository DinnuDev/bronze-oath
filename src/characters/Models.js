import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Skeleton } from './Rig.js';

// Original procedural character and weapon models built on the joint skeleton.
// Geometry is cached in AssetManager so every enemy instance shares buffers.

let A; // AssetManager
export function initModels(assets) { A = assets; }

const V2 = (x, y) => new THREE.Vector2(x, y);

function lathe(key, pts, segs = 16) {
  return A.geometry(key, () => new THREE.LatheGeometry(pts.map(([r, y]) => V2(r, y)), segs));
}
// tapered muscular limb hanging along -Y from its joint
function limbGeo(r1, rm, r2, len, segs = 12) {
  const key = `limb${r1},${rm},${r2},${len}`;
  return lathe(key, [[0.001, 0.02], [r1 * 0.8, 0.01], [r1, -len * 0.12], [rm, -len * 0.45], [r2 * 1.05, -len * 0.82], [r2, -len * 0.95], [0.001, -len - 0.01]], segs);
}
function sphereGeo(r, w = 16, h = 12) { return A.geometry(`sph${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h)); }

function add(parent, geo, mat, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], shadow = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...p); m.rotation.set(...r); m.scale.set(...s);
  m.castShadow = shadow; m.receiveShadow = false;
  parent.add(m);
  return m;
}

function strips(key, count, radius, w, h, y, flare, phase = 0) {
  return A.geometry(key, () => {
    const parts = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + phase;
      const g = new THREE.BoxGeometry(w, h, 0.016);
      g.translate(0, -h / 2, 0);
      g.rotateX(-flare);
      g.rotateY(a);
      g.translate(Math.sin(a) * radius, y, Math.cos(a) * radius);
      parts.push(g);
    }
    return mergeGeometries(parts);
  });
}

// ---------------- weapons ----------------
function bladeShape(pts) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  for (let i = pts.length - 2; i >= 0; i--) s.lineTo(-pts[i][0], pts[i][1]);
  return s;
}
function bladeGeo(key, pts, thick = 0.006) {
  return A.geometry(key, () => {
    const g = new THREE.ExtrudeGeometry(bladeShape(pts), { depth: thick, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.006, bevelSegments: 1, curveSegments: 4 });
    g.translate(0, 0, -thick / 2);
    g.rotateX(Math.PI); // shape +Y -> -Y
    return g;
  });
}

export function buildWeapon(id) {
  const M = A.mat;
  const g = new THREE.Group();
  const tip = new THREE.Object3D(), base = new THREE.Object3D();
  g.add(tip, base);
  const grip = (len = 0.11) => {
    add(g, A.geometry('grip' + len, () => new THREE.CylinderGeometry(0.019, 0.017, len, 8).translate(0, 0.0, 0)), M.leather);
    add(g, sphereGeo(0.026, 10, 8), M.bronze, { p: [0, len / 2 + 0.015, 0] });
  };
  if (id === 'sword' || id === 'helios') {
    grip();
    add(g, A.geometry('guard', () => new THREE.BoxGeometry(0.15, 0.028, 0.045)), M.bronze, { p: [0, -0.065, 0] });
    const long = id === 'helios' ? 0.78 : 0.64;
    const mat = id === 'helios' ? new THREE.MeshStandardMaterial({ color: 0xffd27a, metalness: 1, roughness: 0.2, emissive: 0xff7a10, emissiveIntensity: 0.9 }) : M.steel;
    add(g, bladeGeo('blade' + id, [[0.03, 0], [0.036, long * 0.25], [0.046, long * 0.62], [0.03, long * 0.86], [0.0, long]]), mat, { p: [0, -0.075, 0], r: [0, Math.PI / 2, 0] });
    add(g, A.geometry('fuller' + id, () => new THREE.BoxGeometry(0.008, long * 0.7, 0.014)), id === 'helios' ? M.gold : M.iron, { p: [0, -0.075 - long * 0.38, 0] });
    tip.position.set(0, -0.075 - long, 0); base.position.set(0, -0.12, 0);
  } else if (id === 'spear') {
    add(g, A.geometry('shaft', () => new THREE.CylinderGeometry(0.02, 0.022, 2.3, 8)), M.wood, { p: [0, -0.35, 0] });
    add(g, A.geometry('wrap', () => new THREE.CylinderGeometry(0.026, 0.026, 0.16, 8)), M.leather, { p: [0, 0, 0] });
    add(g, bladeGeo('spearhead', [[0.018, 0], [0.042, 0.1], [0.036, 0.2], [0.0, 0.3]], 0.01), M.bronze, { p: [0, -1.5, 0], r: [0, Math.PI / 2, 0] });
    add(g, A.geometry('sauroter', () => new THREE.ConeGeometry(0.026, 0.2, 8).rotateX(Math.PI)), M.bronze, { p: [0, 0.88, 0], r: [Math.PI, 0, 0] });
    tip.position.set(0, -1.8, 0); base.position.set(0, -1.3, 0);
  } else if (id === 'kopis') {
    grip(0.13);
    add(g, A.geometry('kguard', () => new THREE.BoxGeometry(0.05, 0.03, 0.06)), M.bronze, { p: [0, -0.075, 0] });
    const s = new THREE.Shape();
    s.moveTo(-0.02, 0); s.lineTo(0.03, 0); s.quadraticCurveTo(0.05, 0.3, 0.1, 0.6); s.quadraticCurveTo(0.08, 0.72, 0.0, 0.74);
    s.quadraticCurveTo(-0.04, 0.4, -0.02, 0);
    const geo = A.geometry('kopisblade', () => {
      const e = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.005, bevelSegments: 1 });
      e.translate(0, 0, -0.004); e.rotateX(Math.PI); return e;
    });
    add(g, geo, M.steel, { p: [0, -0.085, 0], r: [0, Math.PI / 2, 0] });
    tip.position.set(0, -0.8, 0.07); base.position.set(0, -0.14, 0);
  } else if (id === 'club') {
    add(g, lathe('club', [[0.0, 0.2], [0.05, 0.18], [0.045, 0], [0.07, -0.4], [0.11, -0.9], [0.13, -1.05], [0.09, -1.16], [0.0, -1.18]], 10), M.wood);
    const studs = A.geometry('studs', () => {
      const parts = [];
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4, y = -0.55 - (i % 5) * 0.11, r = 0.07 + (0.06 * (-y - 0.4)) / 0.7;
        const c = new THREE.ConeGeometry(0.022, 0.07, 6); c.rotateZ(-Math.PI / 2); c.rotateY(a); c.translate(Math.cos(a) * r, y, -Math.sin(a) * r);
        parts.push(c);
      }
      return mergeGeometries(parts);
    });
    add(g, studs, M.iron);
    tip.position.set(0, -1.1, 0); base.position.set(0, -0.5, 0);
  } else if (id === 'mace') {
    add(g, A.geometry('maceShaft', () => new THREE.CylinderGeometry(0.025, 0.03, 0.9, 8)), M.iron, { p: [0, -0.35, 0] });
    const head = A.geometry('maceHead', () => {
      const parts = [new THREE.SphereGeometry(0.1, 12, 8)];
      for (let i = 0; i < 6; i++) { const b = new THREE.BoxGeometry(0.02, 0.18, 0.13); b.translate(0, 0, 0.08); b.rotateY((i / 6) * Math.PI * 2); parts.push(b); }
      return mergeGeometries(parts.map((p) => p.toNonIndexed ? p.toNonIndexed() : p));
    });
    add(g, head, M.verdigris, { p: [0, -0.85, 0] });
    tip.position.set(0, -0.95, 0); base.position.set(0, -0.5, 0);
  }
  g.userData = { tip, base, id };
  return g;
}

export function buildShield(style = 'aspis') {
  const M = A.mat;
  const g = new THREE.Group();
  if (style === 'tower') {
    const geo = A.geometry('tower', () => new THREE.CylinderGeometry(0.42, 0.42, 1.0, 14, 1, true, -0.6, 1.2));
    const boss = A.geometry('towerBoss', () => new THREE.SphereGeometry(0.09, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2));
    const inner = new THREE.Group();
    const m = add(inner, geo, M.verdigris); m.material = M.verdigris.clone(); m.material.side = THREE.DoubleSide;
    add(inner, boss, M.bronze, { p: [0, 0, 0.42], r: [Math.PI / 2, 0, 0] });
    inner.position.z = -0.42;            // curved face sits on the forearm
    inner.rotation.set(0, 0, 0);
    const mid = new THREE.Group(); mid.add(inner);
    mid.rotation.set(Math.PI / 2, Math.PI / 2, 0); // height runs across the forearm, face outward (+X)
    g.add(mid);
    return g;
  }
  const rim = style === 'round' ? M.iron : M.bronze;
  const face = style === 'round' ? M.wood : M.bronze;
  const dish = lathe('aspis', [[0.0, 0.07], [0.15, 0.065], [0.3, 0.045], [0.4, 0.02], [0.415, 0.0], [0.0, 0.0]], 32);
  const ring = lathe('aspisRim', [[0.4, 0.025], [0.455, 0.015], [0.46, -0.01], [0.4, -0.012]], 32);
  const inner = lathe('aspisIn', [[0.0, -0.005], [0.41, -0.004]], 24);
  const holder = new THREE.Group();
  add(holder, dish, face);
  add(holder, ring, rim);
  add(holder, inner, A.mat.leather);
  if (style === 'aspis') {
    // original sun-wheel emblem
    const sun = A.geometry('sunEmblem', () => {
      const s = new THREE.Shape();
      const n = 12;
      for (let i = 0; i <= n * 2; i++) {
        const a = (i / (n * 2)) * Math.PI * 2, r = i % 2 ? 0.12 : 0.22;
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        i ? s.lineTo(x, y) : s.moveTo(x, y);
      }
      const hole = new THREE.Path(); hole.absarc(0, 0, 0.07, 0, Math.PI * 2, true); s.holes.push(hole);
      const e = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false });
      e.rotateX(-Math.PI / 2); return e;
    });
    add(holder, sun, A.mat.crimson, { p: [0, 0.058, 0] });
    add(holder, sphereGeo(0.055), A.mat.gold, { p: [0, 0.07, 0], s: [1, 0.4, 1] });
  } else {
    add(holder, sphereGeo(0.07), M.iron, { p: [0, 0.06, 0], s: [1, 0.5, 1] });
  }
  holder.rotation.z = -Math.PI / 2; // dish normal +Y -> +X (outward from left forearm)
  g.add(holder);
  return g;
}

// ---------------- body parts ----------------
function head(bone, skinMat, { beard = true, eyes = true } = {}) {
  add(bone, sphereGeo(0.105, 18, 14), skinMat, { p: [0, 0.09, 0.01], s: [0.92, 1.12, 1.02] });
  add(bone, A.geometry('nose', () => new THREE.ConeGeometry(0.02, 0.05, 6).rotateX(Math.PI / 2 + 0.3)), skinMat, { p: [0, 0.08, 0.105] });
  if (eyes) {
    const eye = sphereGeo(0.012, 8, 6);
    add(bone, eye, A.mat.clayBlack, { p: [0.035, 0.105, 0.088], shadow: false });
    add(bone, eye, A.mat.clayBlack, { p: [-0.035, 0.105, 0.088], shadow: false });
  }
  if (beard) add(bone, A.geometry('beard', () => new THREE.SphereGeometry(0.085, 14, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.4)), A.mat.clayBlack, { p: [0, 0.07, 0.04], s: [1, 1.1, 0.95] });
}

function crestedHelmet(bone, crestMat) {
  const M = A.mat;
  add(bone, A.geometry('helmDome', () => new THREE.SphereGeometry(0.128, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52)), M.bronze, { p: [0, 0.1, 0], s: [1, 1.12, 1.15] });
  add(bone, A.geometry('helmCheek', () => new THREE.SphereGeometry(0.13, 24, 10, Math.PI / 2 + 0.24, Math.PI * 2 - 0.48, Math.PI * 0.5, Math.PI * 0.34)), M.bronze, { p: [0, 0.105, 0], s: [1, 1.15, 1.15] });
  add(bone, A.geometry('helmNose', () => new THREE.BoxGeometry(0.022, 0.09, 0.02)), M.bronze, { p: [0, 0.07, 0.15] });
  add(bone, A.geometry('helmBrow', () => new THREE.TorusGeometry(0.135, 0.01, 6, 24, Math.PI * 1.1).rotateX(Math.PI / 2).rotateZ(Math.PI * 0.05)), M.bronze, { p: [0, 0.11, 0.0], r: [0, -Math.PI * 0.05 + Math.PI, 0], s: [1, 1.15, 1.15] });
  // crest holder + plume (crescent extruded side-on)
  add(bone, A.geometry('crestHolder', () => new THREE.BoxGeometry(0.03, 0.05, 0.2)), M.bronze, { p: [0, 0.25, -0.01] });
  const plume = A.geometry('plume', () => {
    const s = new THREE.Shape();
    s.moveTo(0.2, 0.0);
    s.quadraticCurveTo(0.24, 0.28, -0.05, 0.3);
    s.quadraticCurveTo(-0.34, 0.3, -0.42, -0.12);
    s.quadraticCurveTo(-0.26, 0.12, -0.05, 0.12);
    s.quadraticCurveTo(0.12, 0.12, 0.2, 0.0);
    const e = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2, curveSegments: 10 });
    e.translate(0, 0, -0.035); e.rotateY(-Math.PI / 2); return e;
  });
  add(bone, plume, crestMat, { p: [0, 0.24, 0] });
}

function humanoidBody(sk, o) {
  const b = sk.bones, M = A.mat;
  const skin = o.skin, armor = o.armor;
  // pelvis & skirt
  add(b.hips, lathe('pelvis' + o.k, [[0.0, 0.06], [0.16, 0.06], [0.175, 0.0], [0.165, -0.09], [0.0, -0.1]], 16), o.loin ?? M.leather, { s: [1, 1, 0.8] });
  add(b.hips, A.geometry('belt', () => new THREE.TorusGeometry(0.175, 0.022, 6, 24).rotateX(Math.PI / 2)), M.bronzeDark, { p: [0, 0.04, 0], s: [1, 1, 0.8] });
  if (o.pteruges) add(b.hips, strips('pteruges', 16, 0.175, 0.07, 0.28, -0.02, 0.18), o.pteruges, { s: [1, 1, 0.82] });
  // torso
  add(b.spine, lathe('abdomen' + o.k, [[0.0, -0.04], [0.15, -0.04], [0.158, 0.06], [0.165, 0.16], [0.0, 0.18]], 16), o.abdomen ?? armor, { s: [1, 1, 0.75] });
  add(b.chest, lathe('cuirass' + o.k, [[0.0, -0.06], [0.165, -0.06], [0.19, 0.06], [0.215, 0.18], [0.215, 0.26], [0.19, 0.32], [0.12, 0.36], [0.0, 0.37]], 20), armor, { s: [1, 1, 0.72] });
  if (o.pecs) {
    const pec = A.geometry('pec', () => new THREE.SphereGeometry(0.09, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5));
    add(b.chest, pec, armor, { p: [0.075, 0.2, 0.115], r: [Math.PI / 2 - 0.2, 0, 0], s: [1, 0.45, 0.9] });
    add(b.chest, pec, armor, { p: [-0.075, 0.2, 0.115], r: [Math.PI / 2 - 0.2, 0, 0], s: [1, 0.45, 0.9] });
    add(b.chest, A.geometry('abs', () => new THREE.BoxGeometry(0.17, 0.14, 0.03)), armor, { p: [0, 0.03, 0.115] });
  }
  // neck & head
  add(b.neck, limbGeo(0.055, 0.06, 0.06, 0.12, 10), skin, { p: [0, 0.03, 0], r: [Math.PI, 0, 0] });
  // arms
  for (const side of ['L', 'R']) {
    const sx = side === 'L' ? 1 : -1;
    add(b['shoulder' + side], sphereGeo(0.075), o.pauldron ?? armor, { p: [0.0, 0.0, 0], s: [1.15, 0.95, 1.05] });
    add(b['shoulder' + side], limbGeo(0.058, 0.064, 0.047, sk.dims.upperArm), skin);
    add(b['elbow' + side], limbGeo(0.048, 0.05, 0.036, sk.dims.forearm), skin);
    if (o.bracer) add(b['elbow' + side], A.geometry('bracer', () => new THREE.CylinderGeometry(0.044, 0.052, 0.17, 12)), o.bracer, { p: [0, -0.14, 0] });
    add(b['hand' + side], A.geometry('fist', () => new THREE.BoxGeometry(0.075, 0.09, 0.085, 2, 2, 2)), skin, { p: [0.0, -0.045, 0.005] });
    // legs
    add(b['thigh' + side], limbGeo(0.085, 0.08, 0.055, sk.dims.thigh), skin);
    add(b['knee' + side], limbGeo(0.058, 0.055, 0.038, sk.dims.shin), skin);
    if (o.greave) add(b['knee' + side], lathe('greave', [[0.06, -0.03], [0.068, -0.1], [0.062, -0.22], [0.048, -0.38], [0.044, -0.41]], 14), o.greave, { s: [1, 1, 1.05] });
    add(b['foot' + side], A.geometry('foot', () => new THREE.BoxGeometry(0.085, 0.06, 0.22).translate(0, -0.035, 0.05)), o.boot ?? M.leather);
    sx; // side only differentiates naming
  }
  head(b.head, skin, { beard: o.beard ?? true });
}

function makeCape(mat, w = 0.58, h = 1.0) {
  const geo = new THREE.PlaneGeometry(w, h, 14, 12);
  geo.translate(0, -h / 2, 0);
  // taper at the shoulders and wrap the sides around the back
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), v = -y / h;
    const nx = x * (0.62 + 0.38 * Math.min(1, v * 2.2));
    p.setX(i, nx); p.setZ(i, (nx * nx) * 1.1 - Math.abs(Math.sin(x * 22)) * 0.025 * Math.min(1, v * 3));
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.userData.keep = true;
  mesh.userData.base = Float32Array.from(geo.attributes.position.array);
  mesh.userData.h = h;
  mesh.userData.frame = 0;
  return mesh;
}

/** Cloth-like cape motion: billows backwards with speed. */
export function updateCape(cape, t, speed, upward = 0) {
  if (!cape) return;
  const pos = cape.geometry.attributes.position, base = cape.userData.base, h = cape.userData.h;
  const s = Math.min(speed / 6, 1.4);
  for (let i = 0; i < pos.count; i++) {
    const x = base[i * 3], y = base[i * 3 + 1];
    const v = -y / h; // 0 top .. 1 bottom
    const wave = Math.sin(t * (4 + s * 5) + v * 5 + x * 4) * (0.03 + s * 0.05) * v;
    pos.array[i * 3 + 2] = base[i * 3 + 2] * (1 - s * 0.4) - v * v * (0.14 + s * 0.55) - wave - v * 0.06;
    pos.array[i * 3 + 1] = y + v * v * (s * 0.35 + upward * 0.4);
    pos.array[i * 3] = x * (1 - v * 0.06) + Math.sin(t * 3 + v * 3) * 0.02 * v;
  }
  pos.needsUpdate = true;
  if ((cape.userData.frame++ & 1) === 0) cape.geometry.computeVertexNormals();
}

// ---------------- characters ----------------
// Merge the static meshes attached to each bone (same material) into one cached geometry.
// Cuts character draw calls roughly in half and lets every instance of a kind share buffers.
function finish(root, kind) {
  if (!kind) return;
  const bones = [];
  root.traverse((o) => { if (o.isGroup && o.name) bones.push(o); });
  for (const b of bones) {
    const byMat = new Map();
    for (const c of b.children) {
      if (!c.isMesh || c.isInstancedMesh || c.userData.keep) continue;
      if (!byMat.has(c.material)) byMat.set(c.material, []);
      byMat.get(c.material).push(c);
    }
    for (const [mat, list] of byMat) {
      if (list.length < 2) continue;
      const key = `rig:${kind}:${b.name}:${mat.uuid}`;
      const geo = A.geometry(key, () => mergeGeometries(list.map((m) => {
        m.updateMatrix();
        const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        g.applyMatrix4(m.matrix);
        for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
        if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        g.clearGroups();
        return g;
      })));
      const merged = new THREE.Mesh(geo, mat);
      merged.castShadow = true;
      for (const m of list) b.remove(m);
      b.add(merged);
    }
  }
}

export function buildHero() {
  const M = A.mat;
  const sk = new Skeleton({ shoulderW: 0.23, upperArm: 0.3, forearm: 0.27 });
  humanoidBody(sk, { k: 'hero', skin: M.skin, armor: M.bronze, pecs: true, pteruges: M.leather, bracer: M.bronze, greave: M.bronze, pauldron: M.bronze, abdomen: M.bronze });
  crestedHelmet(sk.bones.head, M.plume);
  const cape = makeCape(M.crimson);
  cape.position.set(0, 0.34, -0.17); cape.rotation.x = 0.1;
  sk.bones.chest.add(cape);
  const shield = buildShield('aspis');
  shield.position.set(0.08, -0.15, 0.0);
  sk.bones.elbowL.add(shield);
  const weaponMount = new THREE.Group(); weaponMount.position.set(0, -0.075, 0.01);
  sk.bones.handR.add(weaponMount);
  finish(sk.root, 'hero');
  return { sk, cape, shield, weaponMount };
}

export function buildStatue(mat) {
  const sk = new Skeleton({ shoulderW: 0.23 });
  humanoidBody(sk, { k: 'hero', skin: mat, armor: mat, pecs: true, pteruges: mat, bracer: mat, greave: mat, pauldron: mat, abdomen: mat, loin: mat, boot: mat });
  crestedHelmet(sk.bones.head, mat);
  const shield = buildShield('aspis');
  shield.traverse((o) => { if (o.isMesh) o.material = mat; });
  shield.position.set(0.08, -0.15, 0); sk.bones.elbowL.add(shield);
  const spear = buildWeapon('spear'); spear.traverse((o) => { if (o.isMesh) o.material = mat; });
  spear.position.set(0, -0.075, 0.01); sk.bones.handR.add(spear);
  return sk;
}

export function buildRaider() {
  const M = A.mat;
  const sk = new Skeleton({ shoulderW: 0.22 });
  humanoidBody(sk, { k: 'raider', skin: M.skinDark, armor: M.tealCloth, pteruges: M.tealCloth, bracer: M.leather, greave: M.iron, pauldron: M.leather, abdomen: M.leather });
  const h = sk.bones.head;
  add(h, A.geometry('pilos', () => new THREE.ConeGeometry(0.13, 0.2, 16).translate(0, 0.1, 0)), M.iron, { p: [0, 0.14, -0.005] });
  add(h, A.geometry('pilosRim', () => new THREE.TorusGeometry(0.125, 0.014, 6, 20).rotateX(Math.PI / 2)), M.iron, { p: [0, 0.14, 0] });
  const shield = buildShield('round'); shield.position.set(0.08, -0.15, 0); sk.bones.elbowL.add(shield);
  const w = buildWeapon('sword'); w.position.set(0, -0.075, 0.01); sk.bones.handR.add(w);
  finish(sk.root, 'raider');
  return { sk, weapon: w, shield };
}

export function buildBone() {
  const M = A.mat;
  const sk = new Skeleton({ shoulderW: 0.2 });
  const b = sk.bones;
  const bone = (len, r = 0.026) => A.geometry(`bonecyl${len},${r}`, () => new THREE.CylinderGeometry(r, r * 0.8, len, 6).translate(0, -len / 2, 0));
  const knob = sphereGeo(0.04, 8, 6);
  // pelvis, spine, ribs
  add(b.hips, A.geometry('pelvisB', () => new THREE.TorusGeometry(0.12, 0.035, 6, 12, Math.PI).rotateX(Math.PI / 2 + 0.4)), M.bone, { p: [0, 0.0, -0.02] });
  add(b.spine, bone(0.4, 0.024), M.bone, { p: [0, 0.38, -0.05] });
  for (let i = 0; i < 5; i++) {
    const r = 0.13 - Math.abs(i - 2) * 0.012;
    add(b.chest, A.geometry('rib' + i, () => new THREE.TorusGeometry(r, 0.014, 5, 16, Math.PI * 1.5).rotateX(Math.PI / 2).rotateY(-Math.PI * 0.25 + Math.PI)), M.bone, { p: [0, 0.04 + i * 0.06, 0.0], s: [1, 1, 0.75] });
  }
  add(b.chest, A.geometry('clav', () => new THREE.CylinderGeometry(0.02, 0.02, 0.44, 6).rotateZ(Math.PI / 2)), M.bone, { p: [0, 0.33, 0.02] });
  add(b.neck, bone(0.12, 0.02), M.bone, { p: [0, 0.1, 0] });
  // skull
  add(b.head, sphereGeo(0.1, 14, 10), M.bone, { p: [0, 0.1, 0], s: [0.9, 1.0, 1.05] });
  add(b.head, A.geometry('jaw', () => new THREE.BoxGeometry(0.11, 0.04, 0.09)), M.bone, { p: [0, 0.02, 0.04], r: [0.2, 0, 0] });
  const eye = sphereGeo(0.02, 8, 6);
  add(b.head, eye, M.eyeGlowGreen, { p: [0.036, 0.1, 0.085], shadow: false });
  add(b.head, eye, M.eyeGlowGreen, { p: [-0.036, 0.1, 0.085], shadow: false });
  add(b.head, A.geometry('brokenHelm', () => new THREE.SphereGeometry(0.115, 14, 8, 0.5, Math.PI * 1.6, 0, Math.PI * 0.42)), M.bronzeDark, { p: [0, 0.11, 0] });
  for (const s of ['L', 'R']) {
    add(b['shoulder' + s], knob, M.bone);
    add(b['shoulder' + s], bone(sk.dims.upperArm), M.bone);
    add(b['elbow' + s], bone(sk.dims.forearm, 0.022), M.bone);
    add(b['hand' + s], A.geometry('boneHand', () => new THREE.BoxGeometry(0.05, 0.08, 0.06)), M.bone, { p: [0, -0.04, 0] });
    add(b['thigh' + s], knob, M.bone);
    add(b['thigh' + s], bone(sk.dims.thigh, 0.03), M.bone);
    add(b['knee' + s], knob, M.bone, { s: [0.8, 0.8, 0.8] });
    add(b['knee' + s], bone(sk.dims.shin, 0.025), M.bone);
    add(b['foot' + s], A.geometry('boneFoot', () => new THREE.BoxGeometry(0.06, 0.03, 0.17).translate(0, -0.03, 0.05)), M.bone);
  }
  // tattered loincloth
  add(b.hips, A.geometry('rag', () => new THREE.PlaneGeometry(0.2, 0.24, 1, 3).translate(0, -0.12, 0)), M.blackCloth, { p: [0, -0.02, 0.1], r: [0.15, 0, 0] });
  const w = buildWeapon('sword');
  w.traverse((o) => { if (o.isMesh && o.material === M.steel) o.material = M.iron; });
  w.position.set(0, -0.075, 0.01); b.handR.add(w);
  finish(sk.root, 'bone');
  return { sk, weapon: w };
}

export function buildSentinel() {
  const M = A.mat;
  const sk = new Skeleton({ shoulderW: 0.25, hipW: 0.11 });
  humanoidBody(sk, { k: 'sent', skin: M.iron, armor: M.verdigris, pecs: true, pteruges: M.verdigris, bracer: M.verdigris, greave: M.verdigris, pauldron: M.verdigris, abdomen: M.verdigris, beard: false, boot: M.iron });
  const h = sk.bones.head;
  add(h, A.geometry('greatHelm', () => new THREE.CylinderGeometry(0.13, 0.14, 0.22, 16, 1).translate(0, 0.1, 0)), M.verdigris, { p: [0, 0.0, 0] });
  add(h, A.geometry('greatHelmTop', () => new THREE.SphereGeometry(0.13, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)), M.verdigris, { p: [0, 0.2, 0] });
  add(h, A.geometry('visor', () => new THREE.BoxGeometry(0.17, 0.02, 0.03)), new THREE.MeshBasicMaterial({ color: 0xff9a40 }), { p: [0, 0.12, 0.125], shadow: false });
  add(h, A.geometry('sentCrest', () => new THREE.BoxGeometry(0.03, 0.1, 0.32)), M.bronze, { p: [0, 0.31, -0.02] });
  for (const s of ['L', 'R']) add(sk.bones['shoulder' + s], A.geometry('bigPauldron', () => new THREE.SphereGeometry(0.12, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)), M.verdigris, { p: [0, 0.03, 0], s: [1.1, 0.9, 1] });
  const shield = buildShield('tower'); shield.position.set(0.1, -0.15, 0); sk.bones.elbowL.add(shield);
  const w = buildWeapon('mace'); w.position.set(0, -0.075, 0.01); sk.bones.handR.add(w);
  sk.root.scale.setScalar(1.32);
  finish(sk.root, 'sentinel');
  return { sk, weapon: w, shield };
}

export function buildHarpy() {
  const M = A.mat;
  const sk = new Skeleton({ hipH: 0.8, thigh: 0.36, shin: 0.36, shoulderW: 0.18, upperArm: 0.25, forearm: 0.22 });
  const b = sk.bones;
  add(b.hips, lathe('harpyHips', [[0.0, 0.06], [0.14, 0.05], [0.15, -0.05], [0.0, -0.12]], 12), M.feather);
  add(b.spine, lathe('harpyBelly', [[0, -0.04], [0.13, -0.03], [0.14, 0.15], [0, 0.18]], 12), M.feather, { s: [1, 1, 0.8] });
  add(b.chest, lathe('harpyChest', [[0, -0.05], [0.14, -0.04], [0.16, 0.18], [0.11, 0.3], [0, 0.32]], 12), M.skin, { s: [1, 1, 0.75] });
  add(b.chest, strips('harpyRuff', 14, 0.13, 0.06, 0.22, 0.3, 0.6), M.feather);
  add(b.neck, limbGeo(0.045, 0.05, 0.05, 0.12, 8), M.skin, { p: [0, 0.03, 0], r: [Math.PI, 0, 0] });
  head(b.head, M.skin, { beard: false });
  add(b.head, strips('harpyHair', 12, 0.07, 0.05, 0.3, 0.2, 0.7, 0.2), M.clayBlack, { p: [0, 0, -0.03] });
  const eye = sphereGeo(0.014, 8, 6);
  add(b.head, eye, M.eyeGlowRed, { p: [0.035, 0.105, 0.092], shadow: false });
  add(b.head, eye, M.eyeGlowRed, { p: [-0.035, 0.105, 0.092], shadow: false });
  // wings attached at shoulders
  const feather = A.geometry('wingGeo', () => {
    const parts = [];
    for (let i = 0; i < 7; i++) {
      const s = new THREE.Shape();
      const len = 0.55 + i * 0.07;
      s.moveTo(0, 0); s.quadraticCurveTo(0.12, len * 0.45, 0.01, len); s.quadraticCurveTo(-0.08, len * 0.5, 0, 0);
      const g = new THREE.ShapeGeometry(s, 4);
      g.rotateZ(-0.5 - i * 0.13);
      g.translate(i * 0.07, -i * 0.02, -i * 0.002);
      parts.push(g);
    }
    const m = mergeGeometries(parts); m.rotateX(-Math.PI / 2); return m;
  });
  const wings = [];
  for (const s of ['L', 'R']) {
    const sx = s === 'L' ? 1 : -1;
    const pivot = new THREE.Group(); pivot.position.set(0.04 * sx, 0.24, -0.06);
    const wing = new THREE.Mesh(feather, M.feather); wing.castShadow = true;
    wing.scale.set(sx * 1.15, 1.15, 1.15); wing.rotation.set(0, 0, 0);
    pivot.add(wing); b.chest.add(pivot); wings.push(pivot);
    b['shoulder' + s].visible = false;
    add(b['thigh' + s], limbGeo(0.06, 0.05, 0.03, sk.dims.thigh, 8), M.feather);
    add(b['knee' + s], limbGeo(0.025, 0.022, 0.02, sk.dims.shin, 6), M.clayBlack);
    const talon = A.geometry('talon', () => new THREE.ConeGeometry(0.014, 0.1, 5).rotateX(Math.PI / 2 + 0.5));
    for (let k = -1; k <= 1; k++) add(b['foot' + s], talon, M.bone, { p: [k * 0.025, -0.02, 0.05] });
  }
  finish(sk.root, 'harpy');
  return { sk, wings };
}

export function buildCyclops() {
  const M = A.mat;
  const sk = new Skeleton({ hipH: 0.9, thigh: 0.43, shin: 0.42, shoulderW: 0.3, shoulderY: 0.2, upperArm: 0.34, forearm: 0.32, chest: 0.24, neck: 0.25 });
  const b = sk.bones, skin = M.cyclopsSkin;
  add(b.hips, lathe('cycHips', [[0, 0.08], [0.22, 0.07], [0.24, -0.04], [0, -0.14]], 16), M.leather);
  add(b.hips, strips('cycLoin', 10, 0.23, 0.12, 0.34, 0.0, 0.12), M.leather);
  add(b.spine, lathe('cycBelly', [[0, -0.05], [0.24, -0.04], [0.3, 0.1], [0.27, 0.22], [0, 0.24]], 18), skin, { p: [0, 0, 0.02], s: [1, 1, 0.9] });
  add(b.chest, lathe('cycChest', [[0, -0.05], [0.26, -0.04], [0.3, 0.12], [0.31, 0.22], [0.22, 0.3], [0, 0.32]], 18), skin, { s: [1.05, 1, 0.78] });
  add(b.neck, limbGeo(0.1, 0.11, 0.12, 0.14, 10), skin, { p: [0, 0.02, 0], r: [Math.PI, 0, 0] });
  const h = b.head;
  add(h, sphereGeo(0.16, 20, 14), skin, { p: [0, 0.1, 0.02], s: [1.0, 1.05, 0.98] });
  add(h, A.geometry('cycBrow', () => new THREE.BoxGeometry(0.22, 0.05, 0.08)), skin, { p: [0, 0.16, 0.13], r: [0.3, 0, 0] });
  add(h, sphereGeo(0.06, 16, 12), M.eyeWhite, { p: [0, 0.11, 0.135] });
  const iris = new THREE.MeshBasicMaterial({ color: 0xffa040 });
  const irisMesh = add(h, A.geometry('cycIris', () => new THREE.CircleGeometry(0.03, 16)), iris, { p: [0, 0.11, 0.194], shadow: false });
  add(h, A.geometry('cycJaw', () => new THREE.BoxGeometry(0.2, 0.08, 0.16)), skin, { p: [0, 0.0, 0.07] });
  const tusk = A.geometry('tusk', () => new THREE.ConeGeometry(0.018, 0.07, 6));
  add(h, tusk, M.bone, { p: [0.06, 0.07, 0.15], r: [0.2, 0, 0] });
  add(h, tusk, M.bone, { p: [-0.06, 0.07, 0.15], r: [0.2, 0, 0] });
  add(h, A.geometry('cycHorn', () => new THREE.ConeGeometry(0.04, 0.16, 8).translate(0, 0.08, 0)), M.bone, { p: [0, 0.24, 0.02], r: [-0.4, 0, 0] });
  for (const s of ['L', 'R']) {
    add(b['shoulder' + s], sphereGeo(0.13, 14, 10), skin);
    add(b['shoulder' + s], limbGeo(0.11, 0.12, 0.09, sk.dims.upperArm), skin);
    add(b['elbow' + s], limbGeo(0.095, 0.1, 0.07, sk.dims.forearm), skin);
    add(b['elbow' + s], A.geometry('cycBracer', () => new THREE.CylinderGeometry(0.085, 0.1, 0.18, 12)), M.iron, { p: [0, -0.18, 0] });
    add(b['hand' + s], A.geometry('cycFist', () => new THREE.BoxGeometry(0.13, 0.15, 0.14, 2, 2, 2)), skin, { p: [0, -0.07, 0] });
    add(b['thigh' + s], limbGeo(0.14, 0.13, 0.09, sk.dims.thigh), skin);
    add(b['knee' + s], limbGeo(0.095, 0.09, 0.07, sk.dims.shin), skin);
    add(b['foot' + s], A.geometry('cycFoot', () => new THREE.BoxGeometry(0.15, 0.08, 0.26).translate(0, -0.04, 0.05)), skin);
  }
  const club = buildWeapon('club'); club.position.set(0, -0.11, 0.01); b.handR.add(club);
  sk.root.scale.setScalar(2.55);
  finish(sk.root, 'cyclops');
  return { sk, weapon: club, iris: irisMesh };
}
