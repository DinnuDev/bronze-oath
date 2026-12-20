import * as THREE from 'three';
import { titanMaterial } from './TitanBody.js';

// A forty-metre body that follows its own head: the head lays down a trail, every ring of the body sits further back on it.
const t = new THREE.Vector3(), u = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
const SEG = 64, RAD = 22, GAP = 0.72;

function scaleTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = '#1a0f08'; x.fillRect(0, 0, S, S);
  const R = 8, w = S / R; for (let j = R; j >= -1; j--) for (let i = -1; i <= R; i++) { const px = (i + (j % 2 ? 0.5 : 0)) * w + w / 2, py = j * w * 1.0 + w / 2, v = 0.75 + 0.25 * Math.sin(i * 12.9 + j * 78.2), g = x.createRadialGradient(px, py - w * 0.25, w * 0.05, px, py, w * 0.82); g.addColorStop(0, `rgb(${168 * v | 0},${112 * v | 0},${66 * v | 0})`); g.addColorStop(0.7, `rgb(${128 * v | 0},${80 * v | 0},${46 * v | 0})`); g.addColorStop(1, 'rgb(62,36,20)'); x.fillStyle = g; x.beginPath(); x.moveTo(px - w * 0.56, py - w * 0.5); x.quadraticCurveTo(px - w * 0.6, py + w * 0.35, px, py + w * 0.78); x.quadraticCurveTo(px + w * 0.6, py + w * 0.35, px + w * 0.56, py - w * 0.5); x.closePath(); x.fill(); x.strokeStyle = 'rgba(12,6,3,.85)'; x.lineWidth = 2.5; x.stroke(); x.strokeStyle = 'rgba(30,16,8,.35)'; x.lineWidth = 1; for (let k = -3; k <= 3; k++) { x.beginPath(); x.moveTo(px + k * w * 0.13, py - w * 0.45); x.lineTo(px + k * w * 0.06, py + w * (0.6 - Math.abs(k) * 0.1)); x.stroke(); } }
  const T = new THREE.CanvasTexture(c); T.wrapS = T.wrapT = THREE.RepeatWrapping; T.colorSpace = THREE.SRGBColorSpace; T.anisotropy = 4;
  const d = x.getImageData(0, 0, S, S).data, o = new Uint8ClampedArray(S * S * 4), h = (i, j) => d[(((j + S) % S) * S + ((i + S) % S)) * 4] / 255; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const dx = (h(i - 1, j) - h(i + 1, j)) * 3, dy = (h(i, j - 1) - h(i, j + 1)) * 3, l = Math.hypot(dx, dy, 1), k = (j * S + i) * 4; o[k] = (dx / l * 0.5 + 0.5) * 255; o[k + 1] = (dy / l * 0.5 + 0.5) * 255; o[k + 2] = (1 / l * 0.5 + 0.5) * 255; o[k + 3] = 255; }
  const c2 = document.createElement('canvas'); c2.width = c2.height = S; c2.getContext('2d').putImageData(new ImageData(o, S, S), 0, 0); const N = new THREE.CanvasTexture(c2); N.wrapS = N.wrapT = THREE.RepeatWrapping; N.anisotropy = 4; return [T, N];
}

export class WyrmBody {
  constructor(game, char, size) {
    this.game = game; this.size = size; this.obj = new THREE.Group(); this.n = SEG; const A = game.assets;
    this.mat = titanMaterial(char.material, { tile: A.tex.cliff.map, freq: 2.2, mix: 0.55, bump: 0.02, hot: 0xff9a20, crack: 3 });
    this.headG = new THREE.Group(); this.headG.scale.setScalar(size); this.jawG = new THREE.Group(); const mk = (g) => { const o = new THREE.Mesh(g, this.mat); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; return o; };
    this.headG.add(mk(char.parts.head)); this.jawG.position.set(0, -0.1, -0.45); const j = mk(char.parts.jaw); j.position.set(0, 0.1, 0.45); this.jawG.add(j); this.headG.add(this.jawG); this.obj.add(this.headG);
    this.head = { pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, 1), jaw: 0, free: false }; this.jaw = 0;
    const [T, N] = this.tex = scaleTexture(); this.skin = new THREE.MeshStandardMaterial({ map: T, normalMap: N, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.62, vertexColors: true });
    const g = this.geo = new THREE.BufferGeometry(), V = (SEG + 1) * (RAD + 1), uv = new Float32Array(V * 2), col = new Float32Array(V * 3), I = []; this.P = new Float32Array(V * 3); this.N = new Float32Array(V * 3);
    for (let i = 0; i <= SEG; i++) for (let k = 0; k <= RAD; k++) { const o = i * (RAD + 1) + k, a = k / RAD * Math.PI * 2, belly = Math.max(0, -Math.cos(a)) ** 1.5; uv[o * 2] = k / RAD * 3; uv[o * 2 + 1] = -i * GAP * size * 0.085; const c = 0.85 - 0.2 * Math.cos(a) * 0 + belly * 0.75; col.set([c, c * (1 - belly * 0.02), c * (1 + belly * 0.05)], o * 3); if (i < SEG && k < RAD) I.push(o, o + 1, o + RAD + 1, o + 1, o + RAD + 2, o + RAD + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.N, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(I);
    this.tube = new THREE.Mesh(g, this.skin); this.tube.castShadow = this.tube.receiveShadow = true; this.tube.frustumCulled = false; this.obj.add(this.tube);
    this.fins = new THREE.InstancedMesh(char.parts.spine, this.mat, SEG * 3); this.fins.castShadow = true; this.fins.frustumCulled = false; this.obj.add(this.fins); this.trail = []; this.c = Array.from({ length: SEG + 1 }, () => new THREE.Vector3());
  }
  set heat(v) { this.mat.userData.U.uHeat.value = v; }
  radius(i) { const k = i / SEG; return this.size * (0.40 + 0.16 * Math.sin(Math.min(1, k * 2.2) * Math.PI * 0.5)) * (1 - Math.max(0, k - 0.45) / 0.55 * 0.93) + 0.04; }
  fill() { this.trail.length = 0; const p = this.head.pos, d = this.head.dir; for (let i = 0; i < 400; i++) this.trail.push(p.clone().addScaledVector(d, -i * 0.2)); this.rings(); }
  at(i, out) { return out.copy(this.c[Math.min(SEG, i)]); }
  rings() { // walk back along the trail, dropping a ring every GAP
    const T = this.trail, gap = GAP * this.size * 0.36; let j = 0, left = this.size * 0.55; const from = t.copy(T[0]).clone();
    for (let i = 0; i <= SEG; i++) { let need = left; while (j < T.length - 1) { const d = from.distanceTo(T[j + 1]); if (d >= need) { from.lerp(T[j + 1], need / (d || 1)); need = 0; break; } need -= d; from.copy(T[++j]); } if (need > 0) { from.y -= need; } this.c[i].copy(from); left = gap; }
  }
  update(dt, time) {
    const H = this.head, T = this.trail; this.mat.userData.U.uT.value = time;
    u.copy(H.pos).addScaledVector(t.copy(H.dir).normalize(), 0); if (!T.length || T[0].distanceTo(u) > 0.2) { T.unshift(u.clone()); if (T.length > 900) T.length = 900; }
    if (H.free) { // the head sways while the body stands: the top of the trail leans after it
      for (let i = 1; i < Math.min(50, T.length); i++) T[i].lerp(H.pos, Math.exp(-i * 0.13) * Math.min(1, dt * 5)); }
    T[0].copy(H.pos); this.rings();
    this.jaw += (H.jaw - this.jaw) * Math.min(1, dt * 9); this.jawG.rotation.x = this.jaw * 0.62 + Math.sin(time * 2) * 0.03;
    this.headG.position.copy(H.pos); n.copy(H.dir).normalize(); if (n.lengthSq() > 0) { m.lookAt(n, t.set(0, 0, 0), Math.abs(n.y) > 0.98 ? b.set(0, 0, 1) : up); q.setFromRotationMatrix(m); this.headG.quaternion.slerp(q, Math.min(1, dt * 12)); }
    const C = this.c, P = this.P, N = this.N; b.set(1, 0, 0); let f = 0;
    for (let i = 0; i <= SEG; i++) {
      t.subVectors(C[Math.max(0, i - 1)], C[Math.min(SEG, i + 1)]); if (t.lengthSq() < 1e-8) t.set(0, 1, 0); t.normalize(); if (Math.abs(t.y) < 0.95) b.crossVectors(up, t).normalize(); else b.addScaledVector(t, -b.dot(t)).normalize(); n.crossVectors(t, b).normalize();
      const r = this.radius(i) * (1 + 0.04 * Math.sin(time * 2 - i * 0.5));
      for (let k = 0; k <= RAD; k++) { const a = k / RAD * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), o = (i * (RAD + 1) + k) * 3, x = n.x * ca + b.x * sa, y = n.y * ca + b.y * sa, z = n.z * ca + b.z * sa; P[o] = C[i].x + x * r; P[o + 1] = C[i].y + y * r; P[o + 2] = C[i].z + z * r; N[o] = x; N[o + 1] = y; N[o + 2] = z; }
      if (i > 0 && i < SEG) for (let k = -1; k <= 1; k++) { const z = r * (k ? 0.55 : 0.95); m.makeBasis(b, n, t); if (k) m.multiply(new THREE.Matrix4().makeRotationZ(-k * 0.75)); u.setFromMatrixColumn(m, 1); m.setPosition(C[i].x + u.x * r * 0.9, C[i].y + u.y * r * 0.9, C[i].z + u.z * r * 0.9); m.scale(s.set(z, z, z)); this.fins.setMatrixAt(f++, m); }
    }
    this.fins.count = f; this.fins.instanceMatrix.needsUpdate = true; this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true;
  }
  dispose() { this.geo.dispose(); this.skin.dispose(); this.mat.dispose(); for (const x of this.tex) x.dispose(); this.fins.dispose(); }
}
