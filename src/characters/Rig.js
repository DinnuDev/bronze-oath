import * as THREE from 'three';
import { JOINTS as OLD_JOINTS, POSE_SIZE, HY, HZ } from './EulerClips.js';

// Skinned-character rig. All joints share one axis-aligned rest pose (T-pose), so any clip plays on
// any body. Clips come from public/assets/anims.bin (motion library retargeted offline, see
// tools/blender/retarget.py) and are blended as quaternions: crossfades, directional locomotion,
// an upper-body overlay and a springy additive flinch.

export const JOINTS = ['hips', 'spine', 'chest', 'upper', 'neck', 'head', 'clavL', 'shoulderL', 'elbowL', 'handL', 'clavR', 'shoulderR', 'elbowR', 'handR', 'thighL', 'kneeL', 'footL', 'toeL', 'thighR', 'kneeR', 'footR', 'toeR'];
const PARENT = { spine: 'hips', chest: 'spine', upper: 'chest', neck: 'upper', head: 'neck', clavL: 'upper', shoulderL: 'clavL', elbowL: 'shoulderL', handL: 'elbowL', clavR: 'upper', shoulderR: 'clavR', elbowR: 'shoulderR', handR: 'elbowR', thighL: 'hips', kneeL: 'thighL', footL: 'kneeL', toeL: 'footL', thighR: 'hips', kneeR: 'thighR', footR: 'kneeR', toeR: 'footR' };
const J = Object.fromEntries(JOINTS.map((n, i) => [n, i]));
const N = JOINTS.length, HIP = N * 4, SIZE = HIP + 3;
const OVERLAY = ['spine', 'chest', 'upper', 'neck', 'head', 'clavL', 'shoulderL', 'elbowL', 'handL'].map((n) => J[n]);
const OVERLAY_R = ['clavR', 'shoulderR', 'elbowR', 'handR'].map((n) => J[n]);

export const CLIPS = {};

export function loadClips(meta, buffer) {
  const raw = new Int16Array(buffer);
  const f = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) f[i] = raw[i] / 32767;
  for (const [name, c] of Object.entries(meta.clips)) {
    const dur = (c.n - 1) / meta.fps;
    CLIPS[name] = { name, dur, loop: c.loop, ph: c.ph || 0, spd: c.spd || 0, n: c.n, data: f.subarray(c.o, c.o + c.n * SIZE), fps: meta.fps, sample: sampleBaked };
  }
}

function sampleBaked(t, out) {
  let u = this.loop ? ((t % this.dur) + this.dur) % this.dur : Math.min(Math.max(t, 0), this.dur);
  u *= this.fps;
  const i = Math.min(u | 0, this.n - 1), j = Math.min(i + 1, this.n - 1), f = u - i, a = i * SIZE, b = j * SIZE, d = this.data;
  for (let k = 0; k < SIZE; k++) out[k] = d[a + k] + (d[b + k] - d[a + k]) * f;
  out[HIP] *= 2; out[HIP + 1] *= 2; out[HIP + 2] *= 2;
}

// ---- hand-keyed clips -> rig space: the rest arm points along +-X instead of -Y
const RL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2), RR = RL.clone().invert();
const qa = new THREE.Quaternion(), ea = new THREE.Euler(), tmpOld = new Float32Array(POSE_SIZE);
export function convertClip(clip) {
  return {
    dur: clip.dur, loop: clip.loop,
    sample(t, out, params) {
      clip.sample(t, tmpOld, params || {});
      for (let k = 0; k < N; k++) { out[k * 4] = out[k * 4 + 1] = out[k * 4 + 2] = 0; out[k * 4 + 3] = 1; }
      for (let i = 0; i < OLD_JOINTS.length; i++) {
        const n = OLD_JOINTS[i];
        if (n.startsWith('hand')) continue;
        qa.setFromEuler(ea.set(tmpOld[i * 3], tmpOld[i * 3 + 1], tmpOld[i * 3 + 2]));
        const left = n.endsWith('L');
        if (n.startsWith('shoulder')) qa.multiply(left ? RL : RR);
        else if (n.startsWith('elbow')) qa.premultiply(left ? RR : RL).multiply(left ? RL : RR);
        qa.toArray(out, J[n] * 4);
      }
      out[HIP] = 0; out[HIP + 1] = tmpOld[HY]; out[HIP + 2] = tmpOld[HZ];
    },
  };
}

/** Bones laid out from a character's exported proportions. */
export class Skeleton {
  constructor(meta) {
    this.root = new THREE.Group();
    this.bones = {};
    this.list = JOINTS.map((n) => {
      const b = new THREE.Bone(); b.name = n; b.position.fromArray(meta.off[n]); this.bones[n] = b; return b;
    });
    for (const n of JOINTS) (PARENT[n] ? this.bones[PARENT[n]] : this.root).add(this.bones[n]);
    this.hip0 = this.bones.hips.position.clone();
    this.leg = -(meta.off.kneeL[1] + meta.off.footL[1]);
    this.inverse = {};
    const m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    for (const n of JOINTS) this.inverse[n] = m.compose(new THREE.Vector3().fromArray(meta.bindP[n]), new THREE.Quaternion().fromArray(meta.bindQ[n]), one).clone().invert();
  }
  /** attach a skinned geometry exported from Blender (joint order = names) */
  skin(geometry, material, names, height) {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.bind(new THREE.Skeleton(names.map((n) => this.bones[n]), names.map((n) => this.inverse[n].clone())), new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, height * 0.5, 0), height * 1.3);
    mesh.castShadow = mesh.receiveShadow = true;
    this.root.add(mesh);
    return mesh;
  }
  apply(p) {
    for (let i = 0; i < N; i++) this.list[i].quaternion.set(p[i * 4], p[i * 4 + 1], p[i * 4 + 2], p[i * 4 + 3]).normalize();
    this.bones.hips.position.set(this.hip0.x + p[HIP] * this.leg, this.hip0.y + p[HIP + 1] * this.leg, this.hip0.z + p[HIP + 2] * this.leg);
  }
}

const ease = (t) => t * t * (3 - 2 * t);
function mix(out, a, b, f) {
  for (let k = 0; k < N; k++) {
    const i = k * 4, d = a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3], s = d < 0 ? -f : f;
    let x = a[i] * (1 - f) + b[i] * s, y = a[i + 1] * (1 - f) + b[i + 1] * s, z = a[i + 2] * (1 - f) + b[i + 2] * s, w = a[i + 3] * (1 - f) + b[i + 3] * s;
    const l = 1 / (Math.hypot(x, y, z, w) || 1);
    out[i] = x * l; out[i + 1] = y * l; out[i + 2] = z * l; out[i + 3] = w * l;
  }
  for (let k = HIP; k < SIZE; k++) out[k] = a[k] + (b[k] - a[k]) * f;
}

/**
 * Locomotion blend space. Clips are phase-aligned on the left foot and the playback rate is driven by
 * ground speed / stride length, so feet stay planted at any speed or direction.
 */
export function locoClip(set) {
  const tmp = new Float32Array(SIZE), acc = new Float32Array(SIZE);
  const dirs = (list) => list.map((n) => CLIPS[n]);
  const walk = dirs(set.walk), jog = set.jog ? dirs(set.jog) : null, sprint = set.sprint ? CLIPS[set.sprint] : null;
  return {
    dur: 10, loop: true, loco: true,
    /** advance phase (0..1) for a ground speed; returns true on a footfall */
    advance(p, dt, leg) {
      const v = p.speed / leg, w = this.weights(p, v);
      let cyc = 0;
      for (const [c, k] of w) cyc += k * (c.spd / 1) * c.dur; // metres (per leg length) in one full cycle
      const before = p.phase;
      p.phase += dt * v / Math.max(cyc, 0.3);
      return Math.floor(before * 2) !== Math.floor(p.phase * 2);
    },
    weights(p, v) {
      const f = p.fwd ?? 1, s = p.side ?? 0, d = [Math.max(f, 0) ** 2, Math.max(-f, 0) ** 2, Math.max(s, 0) ** 2, Math.max(-s, 0) ** 2];
      const sum = d[0] + d[1] + d[2] + d[3] || 1, out = [];
      const tier = (clips, k) => { if (k > 0.001) for (let i = 0; i < 4; i++) { const w = k * d[i] / sum; if (w > 0.01 && clips[i]) out.push([clips[i], w]); } };
      const wv = walk[0].spd, jv = jog ? jog[0].spd : wv, sv = sprint ? sprint.spd : jv;
      let a = 1, b = 0, c = 0;
      if (jog && v > wv) { b = Math.min(1, (v - wv) / (jv - wv)); a = 1 - b; }
      if (sprint && v > jv) { c = Math.min(1, (v - jv) / (sv - jv)) * d[0] / sum; b *= 1 - c; }
      tier(walk, a); if (jog) tier(jog, b); if (c > 0.001) out.push([sprint, c]);
      return out;
    },
    sample(t, out, p) {
      const w = this.weights(p, (p.speed || 0) / (p.leg || 0.9));
      let tot = 0, first = true;
      for (const [c, k] of w) {
        c.sample((p.phase + c.ph) * c.dur, tmp);
        tot += k;
        if (first) { acc.set(tmp); first = false; } else mix(acc, acc, tmp, k / tot);
      }
      out.set(acc);
      // lean into turns and acceleration
      if (p.lean) addRot(out, J.spine, 0, 0, p.lean * 0.5);
      if (p.pitch) addRot(out, J.spine, p.pitch, 0, 0);
    },
  };
}

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler();
function addRot(p, j, x, y, z) { q1.fromArray(p, j * 4); q2.setFromEuler(e1.set(x, y, z)); q1.premultiply(q2).toArray(p, j * 4); }

/** Crossfading animator. `warp` remaps real time to clip time: [[real, clip], ...]. */
export class Animator {
  constructor(skeleton, clips) {
    this.sk = skeleton;
    this.clips = clips;
    this.params = { speed: 0, fwd: 1, side: 0, lean: 0, pitch: 0, phase: 0, t: 0, leg: skeleton.leg };
    this.cur = null; this.prev = null; this.curT = 0; this.prevT = 0;
    this.fade = 1; this.fadeDur = 0.15; this.timeScale = 1; this.warp = null;
    this.a = new Float32Array(SIZE); this.b = new Float32Array(SIZE); this.out = new Float32Array(SIZE); this.ov = new Float32Array(SIZE);
    this.snap = { dur: 1, loop: false, data: new Float32Array(SIZE), sample(t, o) { o.set(this.data); } };
    this.overlay = null; this.overlayW = 0; this.overlayRight = 0;
    this.kick = { x: 0, z: 0, vx: 0, vz: 0 }; // additive flinch spring
  }

  has(name) { return !!this.clips[name]; }
  play(name, fade = 0.14, { restart = false, speed = 1, from = 0, warp = null } = {}) {
    if (this.curName === name && !restart) { this.timeScale = speed; return; }
    const c = this.clips[name];
    if (!c) { console.warn('missing clip', name); return; }
    // fade from the pose on screen (frozen) so interrupted blends never pop
    if (this.cur) {
      if (this.fade < 1 || !this.cur.loop) { this.snap.data.set(this.out); this.prev = this.snap; } else this.prev = this.cur;
      this.prevT = this.curT;
    }
    this.cur = c; this.curName = name; this.curT = from; this.realT = 0;
    this.fade = this.prev ? 0 : 1; this.fadeDur = Math.max(fade, 0.0001);
    this.timeScale = speed; this.warp = warp;
  }
  get done() { return this.cur && !this.cur.loop && this.curT >= this.cur.dur; }

  /** push the torso: dir in local space (x: side, z: forward) */
  flinch(x, z, amount) { this.kick.vx += x * amount; this.kick.vz += z * amount; }

  update(dt) {
    if (!this.cur) return;
    this.realT = (this.realT || 0) + dt * this.timeScale;
    if (this.warp) {
      const w = this.warp, r = this.realT; let i = 0;
      while (i < w.length - 2 && r > w[i + 1][0]) i++;
      const [r0, c0] = w[i], [r1, c1] = w[i + 1];
      this.curT = r >= w[w.length - 1][0] ? w[w.length - 1][1] + (r - w[w.length - 1][0]) : c0 + (c1 - c0) * Math.max(0, (r - r0) / (r1 - r0));
    } else this.curT += dt * this.timeScale;
    this.prevT += dt; this.params.t += dt;
    const o = this.out;
    this.cur.sample(this.curT, this.b, this.params);
    if (this.fade < 1 && this.prev) {
      this.fade = Math.min(1, this.fade + dt / this.fadeDur);
      this.prev.sample(this.prevT, this.a, this.params);
      mix(o, this.a, this.b, ease(this.fade));
    } else o.set(this.b);
    if (this.overlay && this.overlayW > 0.001) {
      this.overlay.sample(this.params.t, this.ov, this.params);
      this.maskMix(o, this.ov, OVERLAY, this.overlayW);
      if (this.overlayRight > 0.001) this.maskMix(o, this.ov, OVERLAY_R, this.overlayW * this.overlayRight);
    }
    const k = this.kick;
    if (Math.abs(k.x) + Math.abs(k.z) + Math.abs(k.vx) + Math.abs(k.vz) > 0.001) {
      const h = Math.min(dt, 0.033);
      k.vx += (-260 * k.x - 22 * k.vx) * h; k.vz += (-260 * k.z - 22 * k.vz) * h; k.x += k.vx * h; k.z += k.vz * h;
      const cx = THREE.MathUtils.clamp(k.x, -0.6, 0.6), cz = THREE.MathUtils.clamp(k.z, -0.6, 0.6);
      addRot(o, J.spine, cz * 0.5, 0, -cx * 0.5); addRot(o, J.upper, cz * 0.5, cx * 0.4, -cx * 0.4); addRot(o, J.head, cz * 0.5, 0, -cx * 0.3);
    }
    this.sk.apply(o);
  }
  maskMix(o, v, joints, f) {
    for (const j of joints) {
      const i = j * 4, d = o[i] * v[i] + o[i + 1] * v[i + 1] + o[i + 2] * v[i + 2] + o[i + 3] * v[i + 3], s = d < 0 ? -f : f;
      for (let k = 0; k < 4; k++) o[i + k] = o[i + k] * (1 - f) + v[i + k] * s;
      const l = 1 / (Math.hypot(o[i], o[i + 1], o[i + 2], o[i + 3]) || 1);
      for (let k = 0; k < 4; k++) o[i + k] *= l;
    }
  }
}
