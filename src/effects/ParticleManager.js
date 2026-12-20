import * as THREE from 'three';

// Pooled GPU point particles. Two systems: additive (sparks, embers, fire) and alpha (dust, smoke).
// No allocation per spawn: fixed typed arrays, ring-buffer reuse.

const VERT = `
attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
varying float vAlpha; varying vec3 vColor; varying float vSize; uniform float uScale;
void main(){
  vAlpha = aAlpha; vColor = aColor; vSize = aSize;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(-mv.z, 0.1);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
varying float vAlpha; varying vec3 vColor; varying float vSize; uniform float uSoft;
void main(){
  vec2 d = gl_PointCoord - 0.5; float r = length(d);
  if (r > 0.5) discard;
  // large puffs (dust, smoke) are soft and see-through, small chips stay solid
  float a = mix(smoothstep(0.5, 0.0, r), smoothstep(0.5, 0.05, r) * 0.34, uSoft * smoothstep(0.1, 0.5, vSize)) * vAlpha;
  gl_FragColor = vec4(vColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

class System {
  constructor(max, additive) {
    this.max = max;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3); this.size = new Float32Array(max); this.alpha = new Float32Array(max);
    this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.grow = new Float32Array(max); this.size0 = new Float32Array(max);
    this.next = 0; this.alive = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uScale: { value: 400 }, uSoft: { value: additive ? 0 : 1 } },
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    this.geo = g;
  }
  emit(x, y, z, vx, vy, vz, life, size, r, g, b, grav, drag, grow) {
    const i = this.next; this.next = (this.next + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b;
    this.life[i] = life; this.maxLife[i] = life; this.size0[i] = size; this.size[i] = size;
    this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow; this.alpha[i] = 1;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { if (this.alpha[i] !== 0) { this.alpha[i] = 0; } continue; }
      this.life[i] -= dt;
      const k = i * 3, d = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[k + 1] += this.grav[i] * dt;
      this.vel[k] *= d; this.vel[k + 1] *= d; this.vel[k + 2] *= d;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      if (this.pos[k + 1] < 0.02 && this.grav[i] < 0) { this.pos[k + 1] = 0.02; this.vel[k + 1] *= -0.3; this.vel[k] *= 0.6; this.vel[k + 2] *= 0.6; }
      const u = Math.max(this.life[i] / this.maxLife[i], 0);
      this.alpha[i] = Math.min(1, u * 2.2) * (u < 1 ? 1 : 0);
      this.size[i] = this.size0[i] * (1 + this.grow[i] * (1 - u));
      if (this.life[i] <= 0) this.alpha[i] = 0;
    }
    const a = this.geo.attributes;
    a.position.needsUpdate = a.aColor.needsUpdate = a.aSize.needsUpdate = a.aAlpha.needsUpdate = true;
  }
}

const COLORS = {
  spark: [1.0, 0.75, 0.35], gold: [1.0, 0.82, 0.3], ember: [1.0, 0.45, 0.12], fire: [1.0, 0.38, 0.08], soul: [0.12, 0.85, 0.45], azure: [0.2, 0.5, 1.0],
  ichor: [0.55, 0.05, 0.03], bone: [0.6, 0.53, 0.4], dust: [0.34, 0.25, 0.17], smoke: [0.05, 0.042, 0.04],
  heal: [0.4, 1.0, 0.5], wrath: [1.0, 0.3, 0.1], ghost: [0.45, 1.0, 0.7], spirit: [0.7, 0.9, 1.0], clay: [0.7, 0.36, 0.2],
};

export class ParticleManager {
  constructor(scene, quality = 1) {
    this.q = quality;
    this.add = new System(Math.floor(1400 * quality) + 200, true);
    this.alpha = new System(Math.floor(700 * quality) + 100, false);
    scene.add(this.add.points, this.alpha.points);
  }
  setScale(h) { this.add.mat.uniforms.uScale.value = h * 0.55; this.alpha.mat.uniforms.uScale.value = h * 0.55; }

  burst(type, p, count, opt = {}) {
    const n = Math.max(1, Math.round(count * this.q));
    const c = opt.color || COLORS[type] || COLORS.spark;
    const sp = opt.speed ?? 6, dir = opt.dir;
    for (let i = 0; i < n; i++) {
      let vx = (Math.random() * 2 - 1), vy = Math.random(), vz = (Math.random() * 2 - 1);
      if (dir) { vx = vx * 0.6 + dir.x * 1.4; vz = vz * 0.6 + dir.z * 1.4; vy = vy * 0.8 + (dir.y || 0.3); }
      const s = sp * (0.4 + Math.random() * 0.8);
      const j = 0.85 + Math.random() * 0.3;
      switch (type) {
        case 'spark': case 'gold':
          this.add.emit(p.x, p.y, p.z, vx * s, vy * s * 0.8 + 1, vz * s, 0.25 + Math.random() * 0.35, opt.size ?? 0.09, c[0], c[1] * j, c[2], -14, 1.5, -0.6); break;
        case 'ichor':
          this.alpha.emit(p.x, p.y, p.z, vx * s * 0.5, vy * s * 0.5 + 1, vz * s * 0.5, 0.35 + Math.random() * 0.3, opt.size ?? 0.12, c[0] * j, c[1], c[2], -12, 2, 0.5); break;
        case 'bone': case 'clay':
          this.alpha.emit(p.x, p.y, p.z, vx * s * 0.6, vy * s * 0.7 + 2, vz * s * 0.6, 0.6 + Math.random() * 0.4, opt.size ?? 0.09, c[0] * j, c[1] * j, c[2] * j, -16, 0.6, 0); break;
        case 'dust':
          this.alpha.emit(p.x + vx * 0.3, p.y + 0.1, p.z + vz * 0.3, vx * s * 0.35, Math.random() * 0.8, vz * s * 0.35, 0.8 + Math.random() * 0.8, opt.size ?? 0.6, c[0] * j, c[1] * j, c[2] * j, 0.1, 2.2, 2.2); break;
        case 'smoke':
          this.alpha.emit(p.x + vx * 0.3, p.y + Math.random() * 0.5, p.z + vz * 0.3, vx * 0.4, 0.8 + Math.random(), vz * 0.4, 1.2 + Math.random(), opt.size ?? 0.8, c[0], c[1], c[2], 0.3, 0.8, 2.5); break;
        case 'fire': case 'ember': case 'wrath': case 'soul': case 'azure':
          this.add.emit(p.x + vx * (opt.spread ?? 0.3), p.y, p.z + vz * (opt.spread ?? 0.3), vx * s * 0.3, 1.5 + Math.random() * s * 0.6, vz * s * 0.3, 0.4 + Math.random() * 0.6, opt.size ?? (type === 'ember' ? 0.07 : 0.35), c[0], c[1] * j, c[2], type === 'ember' ? 0.6 : 2, 1.2, type === 'ember' ? -0.5 : -0.8); break;
        case 'heal': case 'spirit': case 'ghost':
          this.add.emit(p.x + vx * 0.5, p.y + Math.random(), p.z + vz * 0.5, vx * 0.3, 1 + Math.random() * 1.5, vz * 0.3, 0.8 + Math.random() * 0.6, opt.size ?? 0.12, c[0], c[1], c[2], 0.5, 0.5, -0.5); break;
        default:
          this.add.emit(p.x, p.y, p.z, vx * s, vy * s, vz * s, 0.5, 0.1, c[0], c[1], c[2], -9, 1, 0);
      }
    }
  }

  ring(type, p, radius, count) {
    const c = COLORS[type] || COLORS.dust, n = Math.round(count * this.q);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
      if (type === 'dust') this.alpha.emit(p.x + x * radius, p.y + 0.1, p.z + z * radius, x * 5, 0.6, z * 5, 0.9 + Math.random() * 0.4, 0.9, c[0], c[1], c[2], 0, 2.6, 2);
      else this.add.emit(p.x + x * radius, p.y + 0.2, p.z + z * radius, x * 8, 2 + Math.random() * 2, z * 8, 0.5, 0.25, c[0], c[1], c[2], -6, 2, -0.5);
    }
  }

  update(dt) { this.add.update(dt); this.alpha.update(dt); }
}
