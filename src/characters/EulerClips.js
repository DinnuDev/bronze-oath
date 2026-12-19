// Hand-keyed Euler clips (arms hang along -Y at rest). Rig.js converts them to the skinned rig's
// quaternion space, so special creature moves can sit next to the motion-library clips.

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
