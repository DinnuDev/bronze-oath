import * as THREE from 'three';

// A hierarchical joint skeleton (Object3D bones) with a pose-blending animator.
// Poses are flat Float32Arrays: 3 euler values per joint + hips height offset + hips forward offset.
// Clips are either keyframed (eased interpolation) or procedural (locomotion, idle).

export const JOINTS = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'shoulderL', 'elbowL', 'handL', 'shoulderR', 'elbowR', 'handR',
  'thighL', 'kneeL', 'footL', 'thighR', 'kneeR', 'footR',
];
export const J = Object.fromEntries(JOINTS.map((n, i) => [n, i]));
export const HY = JOINTS.length * 3; // hips Y offset channel
export const HZ = HY + 1;            // hips forward offset channel
export const POSE_SIZE = HZ + 1;

export function pose(obj = {}) {
  const a = new Float32Array(POSE_SIZE);
  for (const k in obj) {
    if (k === 'hy') a[HY] = obj[k];
    else if (k === 'hz') a[HZ] = obj[k];
    else {
      const i = J[k];
      if (i === undefined) throw new Error('Unknown joint ' + k);
      const v = obj[k];
      a[i * 3] = v[0] || 0; a[i * 3 + 1] = v[1] || 0; a[i * 3 + 2] = v[2] || 0;
    }
  }
  return a;
}

const ease = (t) => t * t * (3 - 2 * t);

/** Keyframed clip. keys: [[normalizedTime, poseObject], ...] */
export function keyClip(dur, keys, { loop = false, easeFn = ease } = {}) {
  const times = keys.map((k) => k[0]);
  const poses = keys.map((k) => pose(k[1]));
  return {
    dur, loop,
    sample(t, out) {
      let u = loop ? (t / dur) % 1 : Math.min(t / dur, 1);
      let i = 0;
      while (i < times.length - 2 && u > times[i + 1]) i++;
      const t0 = times[i], t1 = times[i + 1] ?? t0;
      const a = poses[i], b = poses[i + 1] ?? a;
      const f = t1 > t0 ? easeFn(Math.min(Math.max((u - t0) / (t1 - t0), 0), 1)) : 0;
      for (let k = 0; k < POSE_SIZE; k++) out[k] = a[k] + (b[k] - a[k]) * f;
    },
  };
}

/** Procedural clip: fn(t, out, params) writes the pose. */
export function procClip(fn, { loop = true, dur = 1 } = {}) {
  return { dur, loop, sample: (t, out, params) => { out.fill(0); fn(t, out, params); } };
}

export function setJ(out, name, x, y, z) {
  const i = J[name] * 3; out[i] += x; out[i + 1] += y; out[i + 2] += z;
}

export class Skeleton {
  /** dims: body proportions in metres */
  constructor(dims = {}) {
    const d = Object.assign({
      hipH: 0.98, spine: 0.13, chest: 0.24, neck: 0.3, head: 0.1, shoulderW: 0.22, shoulderY: 0.22,
      upperArm: 0.3, forearm: 0.27, hipW: 0.1, thigh: 0.46, shin: 0.44,
    }, dims);
    this.dims = d;
    this.root = new THREE.Group();
    const b = {};
    const mk = (name, parent, x, y, z) => {
      const o = new THREE.Group(); o.name = name; o.position.set(x, y, z);
      parent.add(o); b[name] = o; return o;
    };
    mk('hips', this.root, 0, d.hipH, 0);
    mk('spine', b.hips, 0, d.spine, 0);
    mk('chest', b.spine, 0, d.chest, 0);
    mk('neck', b.chest, 0, d.neck, 0);
    mk('head', b.neck, 0, d.head, 0);
    mk('shoulderL', b.chest, d.shoulderW, d.shoulderY, 0);
    mk('elbowL', b.shoulderL, 0, -d.upperArm, 0);
    mk('handL', b.elbowL, 0, -d.forearm, 0);
    mk('shoulderR', b.chest, -d.shoulderW, d.shoulderY, 0);
    mk('elbowR', b.shoulderR, 0, -d.upperArm, 0);
    mk('handR', b.elbowR, 0, -d.forearm, 0);
    mk('thighL', b.hips, d.hipW, -0.02, 0);
    mk('kneeL', b.thighL, 0, -d.thigh, 0);
    mk('footL', b.kneeL, 0, -d.shin, 0);
    mk('thighR', b.hips, -d.hipW, -0.02, 0);
    mk('kneeR', b.thighR, 0, -d.thigh, 0);
    mk('footR', b.kneeR, 0, -d.shin, 0);
    this.bones = b;
    this.list = JOINTS.map((n) => b[n]);
    this.base = this.list.map((o) => o.rotation.clone());
  }

  apply(p) {
    for (let i = 0; i < this.list.length; i++) {
      const o = this.list[i];
      o.rotation.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    }
    this.bones.hips.position.y = this.dims.hipH + p[HY];
    this.bones.hips.position.z = p[HZ];
  }
}

/** Two-slot crossfading animator. */
export class Animator {
  constructor(skeleton, clips) {
    this.sk = skeleton;
    this.clips = clips;
    this.params = { speed: 0, fwd: 0, side: 0, lean: 0, phase: 0, blockW: 0, t: 0 };
    this.cur = null; this.prev = null;
    this.curT = 0; this.prevT = 0;
    this.fade = 1; this.fadeDur = 0.15;
    this.timeScale = 1;
    this.a = new Float32Array(POSE_SIZE);
    this.b = new Float32Array(POSE_SIZE);
    this.out = new Float32Array(POSE_SIZE);
    this.overlay = null; this.overlayW = 0; // additive upper-body overlay (e.g. block while moving)
    this.ov = new Float32Array(POSE_SIZE);
  }

  play(name, fade = 0.14, { restart = false, speed = 1 } = {}) {
    if (this.curName === name && !restart) { this.timeScale = speed; return; }
    const c = this.clips[name];
    if (!c) { console.warn('missing clip', name); return; }
    this.prev = this.cur; this.prevT = this.curT;
    this.cur = c; this.curName = name; this.curT = 0;
    this.fade = this.prev ? 0 : 1; this.fadeDur = Math.max(fade, 0.0001);
    this.timeScale = speed;
  }

  get time() { return this.curT; }
  get done() { return this.cur && !this.cur.loop && this.curT >= this.cur.dur; }

  update(dt) {
    if (!this.cur) return;
    const ts = dt * this.timeScale;
    this.curT += ts; this.prevT += ts;
    this.params.t += dt;
    this.cur.sample(this.curT, this.b, this.params);
    const o = this.out;
    if (this.fade < 1 && this.prev) {
      this.fade = Math.min(1, this.fade + dt / this.fadeDur);
      this.prev.sample(this.prevT, this.a, this.params);
      const f = ease(this.fade);
      for (let k = 0; k < POSE_SIZE; k++) o[k] = this.a[k] + (this.b[k] - this.a[k]) * f;
    } else {
      o.set(this.b);
    }
    if (this.overlay && this.overlayW > 0.001) {
      this.overlay.sample(this.params.t, this.ov, this.params);
      const w = this.overlayW;
      // overlay replaces upper body joints (spine up, arms)
      for (let j = J.spine; j <= J.handR; j++) for (let k = 0; k < 3; k++) {
        const i = j * 3 + k; o[i] = o[i] + (this.ov[i] - o[i]) * w;
      }
    }
    this.sk.apply(o);
  }
}
