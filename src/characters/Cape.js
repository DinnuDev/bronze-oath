import * as THREE from 'three';

// Verlet cloth cape in world space: pinned along the shoulders, collides with the wearer's torso and legs,
// and streams out behind the hero when running, rolling or jumping.
const W = 10, H = 12;
const v = new THREE.Vector3(), v2 = new THREE.Vector3(), q = new THREE.Quaternion();

export class Cape {
  constructor(scene, bones, material, width = 0.6, length = 1.08) {
    this.bones = bones; this.width = width; this.length = length;
    const n = W * H;
    this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3);
    const g = new THREE.PlaneGeometry(1, 1, W - 1, H - 1);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 3);
    g.attributes.position.setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    this.links = [];
    const sy = length / (H - 1);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const a = j * W + i, rowW = (u) => width * (0.72 + 0.5 * u);
      if (i < W - 1) this.links.push(a, a + 1, rowW(j / (H - 1)) / (W - 1));
      if (j < H - 1) this.links.push(a, a + W, sy);
      if (j < H - 2) this.links.push(a, a + 2 * W, sy * 2);
      if (i < W - 1 && j < H - 1) this.links.push(a, a + W + 1, Math.hypot(sy, rowW(0.5) / (W - 1)));
    }
    this.links = new Float32Array(this.links);
    this.spheres = [['upper', 0, 0.12, -0.01, 0.185], ['upper', 0, -0.02, 0.0, 0.17], ['spine', 0, 0.0, 0.0, 0.175], ['hips', 0, -0.06, 0.0, 0.21], ['thighL', 0.02, -0.2, 0, 0.13], ['thighR', -0.02, -0.2, 0, 0.13], ['kneeL', 0, -0.05, 0, 0.1], ['kneeR', 0, -0.05, 0, 0.1]];
    this.ready = false;
  }
  pin(i, out) { // anchor points follow the collar of the cuirass
    const u = i / (W - 1) * 2 - 1;
    out.set(u * this.width * 0.4, 0.30 - 0.035 * u * u, -0.15 + 0.05 * u * u);
    return this.bones.upper.localToWorld(out);
  }
  reset() { this.ready = false; }
  update(dt, time) {
    const { p, o } = this;
    if (!this.ready) {
      this.bones.upper.getWorldQuaternion(q);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { this.pin(i, v); v.y -= j * this.length / (H - 1); v.add(v2.set(0, 0, -0.1 * j / H).applyQuaternion(q)); const k = (j * W + i) * 3; p[k] = o[k] = v.x; p[k + 1] = o[k + 1] = v.y; p[k + 2] = o[k + 2] = v.z; }
      this.ready = true;
    }
    if (dt <= 0) return;
    const steps = Math.min(3, Math.max(1, Math.ceil(dt / 0.012))), h = Math.min(dt, 0.04) / steps;
    const sph = this.spheres.map(([b, x, y, z, r]) => { const s = this.bones[b].localToWorld(new THREE.Vector3(x, y, z)); s.r = r; return s; });
    // while upright, cloth that swung round the front (after a roll) is eased back over the shoulders
    const M = this.bones.upper.matrixWorld.elements, up = M[5], fl = Math.hypot(M[8], M[10]) || 1, fx = M[8] / fl, fz = M[10] / fl;
    for (let s = 0; s < steps; s++) {
      const gx = Math.sin(time * 1.3) * 0.5 + 0.2, gz = Math.cos(time * 0.9) * 0.4;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const k = (j * W + i) * 3;
        if (j === 0) { this.pin(i, v); p[k] = o[k] = v.x; p[k + 1] = o[k + 1] = v.y; p[k + 2] = o[k + 2] = v.z; continue; }
        const flut = Math.sin(time * 7 + j * 0.8 + i * 0.9) * 1.1 * (j / H), damp = 0.975;
        const ax = gx + flut * 0.6, ay = -9.8, az = gz + flut;
        const nx = p[k] + (p[k] - o[k]) * damp + ax * h * h, ny = p[k + 1] + (p[k + 1] - o[k + 1]) * damp + ay * h * h, nz = p[k + 2] + (p[k + 2] - o[k + 2]) * damp + az * h * h;
        o[k] = p[k]; o[k + 1] = p[k + 1]; o[k + 2] = p[k + 2]; p[k] = nx; p[k + 1] = ny; p[k + 2] = nz;
      }
      const L = this.links;
      for (let it = 0; it < 4; it++) for (let l = 0; l < L.length; l += 3) {
        const a = L[l] * 3, b = L[l + 1] * 3; let dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-6, f = (d - L[l + 2]) / d * 0.5, pa = L[l] < W, pb = L[l + 1] < W;
        const fa = pa ? 0 : pb ? 2 * f : f, fb = pb ? 0 : pa ? 2 * f : f;
        p[a] += dx * fa; p[a + 1] += dy * fa; p[a + 2] += dz * fa; p[b] -= dx * fb; p[b + 1] -= dy * fb; p[b + 2] -= dz * fb;
      }
      for (let k = W * 3; k < p.length; k += 3) {
        for (const c of sph) { const dx = p[k] - c.x, dy = p[k + 1] - c.y, dz = p[k + 2] - c.z, d = Math.hypot(dx, dy, dz); if (d < c.r) { const m = c.r / (d || 1e-6); p[k] = c.x + dx * m; p[k + 1] = c.y + dy * m; p[k + 2] = c.z + dz * m; } }
        if (up > 0.6) { const f = (p[k] - M[12]) * fx + (p[k + 2] - M[14]) * fz + 0.1; if (f > 0) { const g = Math.min(f, 0.05); p[k] -= fx * g; p[k + 2] -= fz * g; o[k] -= fx * g * 0.8; o[k + 2] -= fz * g * 0.8; } }
        if (p[k + 1] < 0.03 + this.ground) p[k + 1] = 0.03 + this.ground;
      }
    }
    this.mesh.geometry.attributes.position.array.set(p); this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
  ground = 0;
}
