import { keyClip, procClip, setJ, HY, HZ } from './EulerClips.js';

// Joint conventions (character faces +Z, its left is +X):
//  shoulder/thigh  x<0 swings limb forward/up, z>0 moves left limb outward (right limb: z<0)
//  elbow x<0 bends forearm forward, knee x>0 bends shin back
//  spine/chest x>0 leans forward, y>0 twists toward the character's left
//  hand x<0 tips the held weapon forward

const STANCE = {
  thighL: [-0.18, 0, 0.04], kneeL: [0.22, 0, 0], footL: [-0.04, 0, 0],
  thighR: [0.16, 0, -0.04], kneeR: [0.26, 0, 0], footR: [-0.1, 0, 0],
  hy: -0.05,
};
const GUARD_L = { shoulderL: [-0.3, -1.45, 0.22], elbowL: [-1.35, 0, 0], handL: [0, 0, 0] };
const SWORD_REST = { shoulderR: [-0.25, 0, -0.18], elbowR: [-0.75, 0, 0], handR: [-0.85, 0, 0] };

const S = (...parts) => Object.assign({}, ...parts);

// ---------- procedural ----------
function idle(t, o, p) {
  const b = Math.sin(t * 1.9);
  Object.entries(S(STANCE, GUARD_L, SWORD_REST)).forEach(([k, v]) => {
    if (k === 'hy') o[HY] = v; else setJ(o, k, v[0], v[1], v[2]);
  });
  setJ(o, 'spine', 0.05 + b * 0.015, -0.12, 0);
  setJ(o, 'chest', 0.02 + b * 0.02, -0.08, 0);
  setJ(o, 'neck', -0.04, 0.1, 0);
  setJ(o, 'head', -0.03 - b * 0.01, 0.08, 0);
  setJ(o, 'hips', 0, 0.18, 0);
  setJ(o, 'shoulderR', b * 0.02, 0, 0);
  o[HY] += b * 0.008;
}

function loco(t, o, p) {
  const s = p.speed || 0;
  const a = Math.min(s / 5.6, 1.25);
  const ph = p.phase || 0;
  const fwd = p.fwd ?? 1, side = p.side ?? 0;
  const sw = Math.sin(ph), cw = Math.cos(ph);
  const stride = 0.55 + 0.2 * Math.min(a, 1);
  // legs
  setJ(o, 'thighL', -sw * stride * a * fwd - 0.05, 0, 0.03 + sw * 0.3 * a * side);
  setJ(o, 'thighR', sw * stride * a * fwd - 0.05, 0, -0.03 - sw * 0.3 * a * side);
  const kL = 0.12 + a * (0.25 + 0.95 * Math.max(0, Math.sin(ph + 1.7)));
  const kR = 0.12 + a * (0.25 + 0.95 * Math.max(0, Math.sin(ph + Math.PI + 1.7)));
  setJ(o, 'kneeL', kL, 0, 0);
  setJ(o, 'kneeR', kR, 0, 0);
  setJ(o, 'footL', -0.15 * a + Math.max(0, -cw) * 0.3 * a, 0, 0);
  setJ(o, 'footR', -0.15 * a + Math.max(0, cw) * 0.3 * a, 0, 0);
  // torso
  const lean = 0.06 + 0.16 * Math.min(a, 1.2) * Math.max(fwd, 0) - 0.08 * Math.max(-fwd, 0);
  setJ(o, 'hips', 0, sw * 0.12 * a, 0);
  setJ(o, 'spine', lean, -sw * 0.14 * a, (p.lean || 0) * 0.25);
  setJ(o, 'chest', 0.04, -sw * 0.08 * a, (p.lean || 0) * 0.15);
  setJ(o, 'neck', -lean * 0.6, sw * 0.1 * a, 0);
  setJ(o, 'head', -0.04, 0, 0);
  o[HY] = -0.03 * a - 0.05 * a * Math.abs(cw) + (s < 0.2 ? -0.04 : 0);
  // arms: shield guard bobbing, sword arm swinging
  setJ(o, 'shoulderL', -0.3 - 0.08 * a, -1.45, 0.24);
  setJ(o, 'elbowL', -1.35, 0, 0);
  setJ(o, 'shoulderR', -0.25 - sw * 0.55 * a, 0, -0.2 - 0.1 * a);
  setJ(o, 'elbowR', -0.55 - 0.4 * a, 0, 0);
  setJ(o, 'handR', -0.9, 0, 0);
}

function hover(t, o, p) {
  const b = Math.sin(t * 7);
  setJ(o, 'thighL', -0.5 + b * 0.1, 0, 0.1); setJ(o, 'kneeL', 1.0 + b * 0.15, 0, 0);
  setJ(o, 'thighR', -0.4 - b * 0.1, 0, -0.1); setJ(o, 'kneeR', 0.9 - b * 0.15, 0, 0);
  setJ(o, 'footL', 0.6, 0, 0); setJ(o, 'footR', 0.6, 0, 0);
  setJ(o, 'spine', 0.25, 0, 0); setJ(o, 'chest', 0.1 + b * 0.05, 0, 0);
  setJ(o, 'neck', -0.2, 0, 0); setJ(o, 'head', -0.15 + b * 0.05, 0, 0);
  setJ(o, 'shoulderL', -0.2, 0, 0.3); setJ(o, 'elbowL', -0.6, 0, 0);
  setJ(o, 'shoulderR', -0.2, 0, -0.3); setJ(o, 'elbowR', -0.6, 0, 0);
}

function dazed(t, o) {
  const b = Math.sin(t * 3.2);
  setJ(o, 'spine', 0.35 + b * 0.08, b * 0.2, b * 0.1);
  setJ(o, 'head', 0.3, b * 0.3, 0);
  setJ(o, 'shoulderL', 0.1, 0, 0.15); setJ(o, 'elbowL', -0.3, 0, 0);
  setJ(o, 'shoulderR', 0.1, 0, -0.15); setJ(o, 'elbowR', -0.3, 0, 0);
  setJ(o, 'thighL', -0.3, 0, 0.1); setJ(o, 'kneeL', 0.7, 0, 0);
  setJ(o, 'thighR', 0.1, 0, -0.1); setJ(o, 'kneeR', 0.5, 0, 0);
  o[HY] = -0.18;
}

function blockOverlay(t, o) {
  setJ(o, 'spine', 0.12, -0.35, 0); setJ(o, 'chest', 0.05, -0.15, 0);
  setJ(o, 'shoulderL', -0.45, -1.57, 0.3); setJ(o, 'elbowL', -1.7, 0, 0);
  setJ(o, 'handL', 0, 0, 0);
  setJ(o, 'shoulderR', -0.1, 0, -0.3); setJ(o, 'elbowR', -1.1, 0, 0); setJ(o, 'handR', -1.2, 0, 0);
}

// ---------- keyframed ----------
const idleKey = S(STANCE, GUARD_L, SWORD_REST, { spine: [0.05, -0.12, 0], hips: [0, 0.18, 0] });
const lungeL = { thighL: [-0.7, 0, 0.05], kneeL: [0.7, 0, 0], thighR: [0.5, 0, -0.05], kneeR: [0.35, 0, 0], footR: [-0.3, 0, 0], hy: -0.14 };

export function heroClips() {
  return {
    idle: procClip(idle, { dur: 10 }),
    loco: procClip(loco, { dur: 10 }),
    blockOverlay: procClip(blockOverlay, { dur: 10 }),
    block: keyClip(0.15, [[0, idleKey], [1, S(STANCE, {
      spine: [0.12, -0.35, 0], chest: [0.05, -0.15, 0], shoulderL: [-0.45, -1.57, 0.3], elbowL: [-1.7, 0, 0],
      shoulderR: [-0.1, 0, -0.3], elbowR: [-1.1, 0, 0], handR: [-1.2, 0, 0], hy: -0.12,
      thighL: [-0.45, 0, 0.08], kneeL: [0.55, 0, 0], thighR: [0.35, 0, -0.08], kneeR: [0.45, 0, 0],
    })]]),
    // --- sword combo ---
    atk1: keyClip(0.46, [
      [0, idleKey],
      [0.26, S(STANCE, GUARD_L, { spine: [0.05, -0.8, 0], chest: [0, -0.3, 0], shoulderR: [-1.0, 0.0, -1.25], elbowR: [-0.5, 0, 0], handR: [-1.0, 0, 0.3] })],
      [0.56, S(lungeL, GUARD_L, { spine: [0.15, 0.75, 0], chest: [0.05, 0.3, 0], shoulderR: [-1.45, 0.0, 0.35], elbowR: [-0.2, 0, 0], handR: [-1.2, 0, 0] })],
      [1, S(lungeL, GUARD_L, { spine: [0.1, 0.45, 0], shoulderR: [-1.0, 0, 0.1], elbowR: [-0.6, 0, 0], handR: [-1.0, 0, 0] })],
    ]),
    atk2: keyClip(0.46, [
      [0, S(lungeL, GUARD_L, { spine: [0.1, 0.45, 0], shoulderR: [-1.0, 0, 0.1], elbowR: [-0.6, 0, 0], handR: [-1.0, 0, 0] })],
      [0.24, S(lungeL, GUARD_L, { spine: [0.1, 0.9, 0], chest: [0, 0.3, 0], shoulderR: [-1.35, 0, 0.5], elbowR: [-1.0, 0, 0], handR: [-1.0, 0, 0] })],
      [0.55, S(STANCE, GUARD_L, { spine: [0.15, -0.75, 0], chest: [0.05, -0.3, 0], shoulderR: [-1.25, 0, -1.2], elbowR: [-0.15, 0, 0], handR: [-1.1, 0, 0] })],
      [1, S(STANCE, GUARD_L, { spine: [0.08, -0.4, 0], shoulderR: [-0.8, 0, -0.6], elbowR: [-0.5, 0, 0], handR: [-1.0, 0, 0] })],
    ]),
    atk3: keyClip(0.7, [
      [0, S(STANCE, GUARD_L, { spine: [0.08, -0.4, 0], shoulderR: [-0.8, 0, -0.6], elbowR: [-0.5, 0, 0], handR: [-1.0, 0, 0] })],
      [0.4, S(STANCE, { spine: [-0.25, -0.15, 0], chest: [-0.1, 0, 0], shoulderL: [-0.9, 0, 0.6], elbowL: [-0.9, 0, 0], shoulderR: [-2.9, 0, -0.25], elbowR: [-0.9, 0, 0], handR: [-0.6, 0, 0], hy: 0.04 })],
      [0.6, S({ thighL: [-1.0, 0, 0.1], kneeL: [1.2, 0, 0], thighR: [0.7, 0, -0.1], kneeR: [0.9, 0, 0], footR: [-0.4, 0, 0], hy: -0.3 }, { spine: [0.55, 0, 0], chest: [0.15, 0, 0], shoulderL: [-0.3, 0, 0.7], elbowL: [-0.8, 0, 0], shoulderR: [-0.85, 0, -0.1], elbowR: [-0.1, 0, 0], handR: [-1.1, 0, 0] })],
      [1, idleKey],
    ]),
    // --- spear ---
    thr1: keyClip(0.42, [
      [0, idleKey],
      [0.3, S(STANCE, GUARD_L, { spine: [0, -0.5, 0], shoulderR: [0.35, 0, -0.25], elbowR: [-1.9, 0, 0], handR: [0.25, 0, 0] })],
      [0.55, S(lungeL, GUARD_L, { spine: [0.2, 0.25, 0], shoulderR: [-1.5, 0, -0.05], elbowR: [-0.05, 0, 0], handR: [0, 0, 0] })],
      [1, S(STANCE, GUARD_L, { spine: [0.1, -0.1, 0], shoulderR: [-0.6, 0, -0.2], elbowR: [-1.2, 0, 0], handR: [0.1, 0, 0] })],
    ]),
    thr2: keyClip(0.42, [
      [0, S(STANCE, GUARD_L, { spine: [0.1, -0.1, 0], shoulderR: [-0.6, 0, -0.2], elbowR: [-1.2, 0, 0], handR: [0.1, 0, 0] })],
      [0.3, S(STANCE, GUARD_L, { spine: [-0.05, -0.6, 0], shoulderR: [0.2, 0, -0.3], elbowR: [-1.8, 0, 0], handR: [0.3, 0, 0] })],
      [0.55, S(lungeL, GUARD_L, { spine: [0.25, 0.3, 0], shoulderR: [-1.55, 0, 0.0], elbowR: [0, 0, 0], handR: [0.05, 0, 0] })],
      [1, idleKey],
    ]),
    sweep: keyClip(0.74, [
      [0, idleKey],
      [0.32, S(STANCE, GUARD_L, { hips: [0, -0.5, 0], spine: [0.05, -0.9, 0], shoulderR: [-1.4, 0, -1.0], elbowR: [-0.2, 0, 0], handR: [-0.5, 0, 0], hy: -0.12 })],
      [0.6, S(lungeL, GUARD_L, { hips: [0, 0.6, 0], spine: [0.15, 1.0, 0], shoulderR: [-1.5, 0, 0.5], elbowR: [-0.1, 0, 0], handR: [-0.6, 0, 0] })],
      [1, idleKey],
    ]),
    // --- kopis ---
    cleave1: keyClip(0.72, [
      [0, idleKey],
      [0.4, S(STANCE, GUARD_L, { spine: [-0.2, -0.5, 0], shoulderR: [-2.7, 0, -0.7], elbowR: [-1.1, 0, 0], handR: [-0.4, 0, 0], hy: 0.02 })],
      [0.62, S(lungeL, GUARD_L, { spine: [0.5, 0.45, 0], chest: [0.15, 0.2, 0], shoulderR: [-0.8, 0, 0.35], elbowR: [-0.1, 0, 0], handR: [-1.0, 0, 0] })],
      [1, S(lungeL, GUARD_L, { spine: [0.3, 0.3, 0], shoulderR: [-0.6, 0, 0.1], elbowR: [-0.6, 0, 0], handR: [-0.9, 0, 0] })],
    ]),
    cleave2: keyClip(0.9, [
      [0, S(lungeL, GUARD_L, { spine: [0.3, 0.3, 0], shoulderR: [-0.6, 0, 0.1], elbowR: [-0.6, 0, 0], handR: [-0.9, 0, 0] })],
      [0.38, S(STANCE, { hips: [0, 0.7, 0], spine: [0.05, 1.0, 0], shoulderL: [-0.4, 0, 0.9], elbowL: [-0.8, 0, 0], shoulderR: [-1.5, 0, 0.6], elbowR: [-0.7, 0, 0], handR: [-1.0, 0, 0], hy: -0.08 })],
      [0.64, S(lungeL, { hips: [0, -0.8, 0], spine: [0.2, -1.1, 0], shoulderL: [-0.5, 0, 0.8], elbowL: [-1.0, 0, 0], shoulderR: [-1.35, 0, -1.35], elbowR: [-0.05, 0, 0], handR: [-1.1, 0, 0] })],
      [1, idleKey],
    ]),
    heavy: keyClip(1.0, [
      [0, idleKey],
      [0.46, S(STANCE, { spine: [-0.35, -0.2, 0], chest: [-0.15, 0, 0], shoulderL: [-2.5, 0, 0.35], elbowL: [-1.2, 0, 0], shoulderR: [-3.0, 0, -0.2], elbowR: [-0.7, 0, 0], handR: [-0.5, 0, 0], hy: -0.06, thighL: [-0.35, 0, 0.1], kneeL: [0.5, 0, 0] })],
      [0.58, S({ thighL: [-1.1, 0, 0.1], kneeL: [1.35, 0, 0], thighR: [0.8, 0, -0.1], kneeR: [1.0, 0, 0], footR: [-0.4, 0, 0], hy: -0.36 }, { spine: [0.7, 0.05, 0], chest: [0.2, 0, 0], shoulderL: [-0.6, 0, 0.6], elbowL: [-0.6, 0, 0], shoulderR: [-0.7, 0, -0.05], elbowR: [-0.05, 0, 0], handR: [-1.25, 0, 0] })],
      [0.8, S({ thighL: [-1.1, 0, 0.1], kneeL: [1.35, 0, 0], thighR: [0.8, 0, -0.1], kneeR: [1.0, 0, 0], hy: -0.34 }, { spine: [0.65, 0.05, 0], shoulderL: [-0.6, 0, 0.6], elbowL: [-0.6, 0, 0], shoulderR: [-0.7, 0, -0.05], elbowR: [-0.05, 0, 0], handR: [-1.25, 0, 0] })],
      [1, idleKey],
    ]),
    bash: keyClip(0.48, [
      [0, S(idleKey, { shoulderL: [-0.45, -1.57, 0.3], elbowL: [-1.7, 0, 0] })],
      [0.25, S(STANCE, { spine: [0, 0.5, 0], shoulderL: [-0.6, 0.6, 0.4], elbowL: [-1.6, 0, 0], shoulderR: [-0.1, 0, -0.3], elbowR: [-1.1, 0, 0], handR: [-1.2, 0, 0] })],
      [0.45, S(lungeL, { spine: [0.25, -0.55, 0], shoulderL: [-1.45, 0.4, 0.05], elbowL: [-0.6, 0, 0], shoulderR: [0.1, 0, -0.3], elbowR: [-1.0, 0, 0], handR: [-1.2, 0, 0] })],
      [1, idleKey],
    ]),
    finisher: keyClip(1.1, [
      [0, idleKey],
      [0.42, S({ spine: [-0.3, 0, 0], shoulderR: [-3.0, 0, -0.1], elbowR: [-0.3, 0, 0], handR: [2.2, 0, 0], shoulderL: [-2.2, 0, 0.5], elbowL: [-1, 0, 0], thighL: [-1.0, 0, 0], kneeL: [1.6, 0, 0], thighR: [-0.3, 0, 0], kneeR: [1.2, 0, 0], hy: 0.05 })],
      [0.56, S({ spine: [0.75, 0, 0], chest: [0.2, 0, 0], shoulderR: [-1.0, 0, -0.05], elbowR: [-0.4, 0, 0], handR: [2.3, 0, 0], shoulderL: [-0.4, 0, 0.6], elbowL: [-0.8, 0, 0], thighL: [-1.3, 0, 0.1], kneeL: [1.6, 0, 0], thighR: [0.2, 0, 0], kneeR: [2.0, 0, 0], footR: [0.4, 0, 0], hy: -0.48 })],
      [0.82, S({ spine: [0.7, 0, 0], shoulderR: [-1.0, 0, -0.05], elbowR: [-0.4, 0, 0], handR: [2.3, 0, 0], shoulderL: [-0.4, 0, 0.6], elbowL: [-0.8, 0, 0], thighL: [-1.3, 0, 0.1], kneeL: [1.6, 0, 0], thighR: [0.2, 0, 0], kneeR: [2.0, 0, 0], hy: -0.48 })],
      [1, idleKey],
    ]),
    special: keyClip(1.3, [
      [0, idleKey],
      [0.18, S({ spine: [0.5, 0, 0], shoulderL: [0.3, 0, 0.3], shoulderR: [0.4, 0, -0.3], elbowR: [-0.5, 0, 0], thighL: [-1.1, 0, 0.1], kneeL: [1.8, 0, 0], thighR: [-0.9, 0, -0.1], kneeR: [1.8, 0, 0], footL: [0.5, 0, 0], footR: [0.5, 0, 0], hy: -0.42 })],
      [0.42, S({ spine: [-0.3, 0, 0], shoulderL: [-2.6, 0, 0.5], elbowL: [-0.6, 0, 0], shoulderR: [-3.0, 0, -0.3], elbowR: [-0.3, 0, 0], handR: [-0.4, 0, 0], thighL: [-1.2, 0, 0], kneeL: [1.6, 0, 0], thighR: [-0.4, 0, 0], kneeR: [1.4, 0, 0] })],
      [0.55, S({ spine: [0.8, 0, 0], chest: [0.2, 0, 0], shoulderL: [-0.8, 0, 0.9], elbowL: [-0.4, 0, 0], shoulderR: [-0.75, 0, -0.1], elbowR: [-0.05, 0, 0], handR: [-1.3, 0, 0], thighL: [-1.4, 0, 0.1], kneeL: [1.7, 0, 0], thighR: [0.3, 0, 0], kneeR: [2.1, 0, 0], footR: [0.4, 0, 0], hy: -0.5 })],
      [0.8, S({ spine: [0.75, 0, 0], shoulderL: [-0.8, 0, 0.9], elbowL: [-0.4, 0, 0], shoulderR: [-0.75, 0, -0.1], elbowR: [-0.05, 0, 0], handR: [-1.3, 0, 0], thighL: [-1.4, 0, 0.1], kneeL: [1.7, 0, 0], thighR: [0.3, 0, 0], kneeR: [2.1, 0, 0], hy: -0.5 })],
      [1, idleKey],
    ]),
    dodge: keyClip(0.52, [
      [0, S(STANCE, { spine: [0.4, 0, 0], hy: -0.2 })],
      [0.2, { spine: [1.0, 0, 0], chest: [0.4, 0, 0], neck: [0.5, 0, 0], shoulderL: [-1.0, 0, 0.3], elbowL: [-1.6, 0, 0], shoulderR: [-1.0, 0, -0.3], elbowR: [-1.6, 0, 0], handR: [-0.3, 0, 0], thighL: [-1.9, 0, 0.1], kneeL: [2.3, 0, 0], thighR: [-1.7, 0, -0.1], kneeR: [2.3, 0, 0], hy: -0.5 }],
      [0.75, { spine: [1.0, 0, 0], chest: [0.4, 0, 0], neck: [0.5, 0, 0], shoulderL: [-1.0, 0, 0.3], elbowL: [-1.6, 0, 0], shoulderR: [-1.0, 0, -0.3], elbowR: [-1.6, 0, 0], handR: [-0.3, 0, 0], thighL: [-1.9, 0, 0.1], kneeL: [2.3, 0, 0], thighR: [-1.7, 0, -0.1], kneeR: [2.3, 0, 0], hy: -0.5 }],
      [1, S(STANCE, GUARD_L, SWORD_REST, { spine: [0.3, 0, 0], hy: -0.18, thighL: [-0.6, 0, 0.1], kneeL: [0.9, 0, 0] })],
    ]),
    jump: keyClip(0.35, [
      [0, S(STANCE, GUARD_L, SWORD_REST, { hy: -0.2, spine: [0.3, 0, 0] })],
      [1, S(GUARD_L, { spine: [0.1, 0, 0], shoulderR: [-0.9, 0, -0.6], elbowR: [-0.6, 0, 0], handR: [-0.8, 0, 0], thighL: [-1.0, 0, 0.05], kneeL: [1.5, 0, 0], thighR: [-0.2, 0, -0.05], kneeR: [0.9, 0, 0], footL: [0.3, 0, 0], footR: [0.4, 0, 0] })],
    ]),
    fall: keyClip(0.5, [
      [0, S(GUARD_L, { spine: [0.1, 0, 0], shoulderR: [-0.9, 0, -0.6], elbowR: [-0.6, 0, 0], handR: [-0.8, 0, 0], thighL: [-1.0, 0, 0.05], kneeL: [1.5, 0, 0], thighR: [-0.2, 0, -0.05], kneeR: [0.9, 0, 0] })],
      [1, S(GUARD_L, { spine: [0.05, 0, 0], shoulderR: [-0.7, 0, -0.7], elbowR: [-0.5, 0, 0], handR: [-0.8, 0, 0], thighL: [-0.5, 0, 0.1], kneeL: [0.6, 0, 0], thighR: [0.1, 0, -0.1], kneeR: [0.7, 0, 0] })],
    ]),
    land: keyClip(0.28, [
      [0, S(GUARD_L, SWORD_REST, { spine: [0.45, 0, 0], thighL: [-0.9, 0, 0.1], kneeL: [1.4, 0, 0], thighR: [-0.5, 0, -0.1], kneeR: [1.3, 0, 0], footL: [0.3, 0, 0], footR: [0.3, 0, 0], hy: -0.32 })],
      [1, idleKey],
    ]),
    hurt: keyClip(0.4, [
      [0, idleKey],
      [0.25, S(STANCE, { spine: [-0.35, 0.25, 0], chest: [-0.15, 0, 0], neck: [-0.3, 0, 0], head: [-0.2, 0.2, 0], shoulderL: [-0.2, 0, 0.6], elbowL: [-0.7, 0, 0], shoulderR: [-0.3, 0, -0.7], elbowR: [-0.6, 0, 0], handR: [-0.6, 0, 0], hy: -0.1 })],
      [1, idleKey],
    ]),
    death: keyClip(1.6, [
      [0, idleKey],
      [0.2, S(STANCE, { spine: [-0.4, 0.3, 0], neck: [-0.4, 0, 0], shoulderL: [-0.3, 0, 0.8], shoulderR: [-0.4, 0, -0.9], elbowR: [-0.4, 0, 0], hy: -0.1 })],
      [0.5, { hips: [0.2, 0.2, 0], spine: [0.5, 0, 0.1], neck: [0.3, 0, 0], shoulderL: [-0.4, 0, 0.5], elbowL: [-0.6, 0, 0], shoulderR: [-0.6, 0, -0.5], elbowR: [-0.3, 0, 0], thighL: [-1.5, 0, 0.15], kneeL: [2.4, 0, 0], thighR: [-1.4, 0, -0.15], kneeR: [2.4, 0, 0], footL: [0.6, 0, 0], footR: [0.6, 0, 0], hy: -0.62 }],
      [1, { hips: [1.45, 0.3, 0], spine: [0.1, 0, 0.1], neck: [0.2, 0.6, 0], shoulderL: [-2.4, 0, 0.6], elbowL: [-0.3, 0, 0], shoulderR: [-2.6, 0, -0.4], elbowR: [-0.2, 0, 0], thighL: [-1.4, 0, 0.15], kneeL: [0.4, 0, 0], thighR: [-1.6, 0, -0.1], kneeR: [0.2, 0, 0], footL: [0.3, 0, 0], hy: -0.82, hz: 0.25 }],
    ]),
    victory: keyClip(1.2, [
      [0, idleKey],
      [0.5, S(STANCE, { chest: [-0.15, 0, 0], neck: [-0.2, 0, 0], head: [-0.15, 0, 0], shoulderL: [-0.3, 0, 0.7], elbowL: [-0.8, 0, 0], shoulderR: [-3.0, 0, -0.25], elbowR: [-0.15, 0, 0], handR: [-0.2, 0, 0] })],
      [1, S(STANCE, { chest: [-0.12, 0, 0], neck: [-0.25, 0, 0], head: [-0.15, 0, 0], shoulderL: [-0.3, 0, 0.7], elbowL: [-0.8, 0, 0], shoulderR: [-3.05, 0, -0.2], elbowR: [-0.1, 0, 0], handR: [-0.15, 0, 0] })],
    ]),
    switch: keyClip(0.45, [
      [0, idleKey],
      [0.5, S(STANCE, GUARD_L, { spine: [0.05, -0.3, 0], shoulderR: [-2.7, 0, 0.3], elbowR: [-2.0, 0, 0], handR: [0, 0, 0] })],
      [1, idleKey],
    ]),
    interact: keyClip(0.6, [
      [0, idleKey],
      [0.5, S({ spine: [0.6, 0, 0], shoulderR: [-1.2, 0, -0.1], elbowR: [-0.2, 0, 0], shoulderL: [-0.3, 0, 0.3], elbowL: [-0.6, 0, 0], thighL: [-0.9, 0, 0], kneeL: [1.4, 0, 0], thighR: [0.2, 0, 0], kneeR: [1.6, 0, 0], hy: -0.32 })],
      [1, idleKey],
    ]),
  };
}

// Humanoid enemy clips: weapon in right hand, optional shield on left.
export function enemyClips() {
  const rest = S(STANCE, { shoulderL: [-0.3, -1.4, 0.22], elbowL: [-1.3, 0, 0], shoulderR: [-0.2, 0, -0.2], elbowR: [-0.7, 0, 0], handR: [-0.8, 0, 0], spine: [0.1, 0, 0] });
  const wind = S(STANCE, { spine: [-0.15, -0.45, 0], chest: [-0.05, -0.2, 0], shoulderL: [-0.7, 0.3, 0.4], elbowL: [-1.2, 0, 0], shoulderR: [-2.7, 0, -0.45], elbowR: [-0.9, 0, 0], handR: [-0.5, 0, 0], hy: -0.04 });
  const strike = S(lungeL, { spine: [0.45, 0.5, 0], chest: [0.15, 0.2, 0], shoulderL: [-0.4, 0.3, 0.5], elbowL: [-1.0, 0, 0], shoulderR: [-0.7, 0, 0.3], elbowR: [-0.1, 0, 0], handR: [-1.1, 0, 0] });
  return {
    idle: procClip(idle, { dur: 10 }),
    loco: procClip(loco, { dur: 10 }),
    hover: procClip(hover, { dur: 10 }),
    dazed: procClip(dazed, { dur: 10 }),
    blockOverlay: procClip(blockOverlay, { dur: 10 }),
    wind: keyClip(0.5, [[0, rest], [1, wind]]),
    strike: keyClip(0.3, [[0, wind], [0.5, strike], [1, strike]]),
    recover: keyClip(0.6, [[0, strike], [1, rest]]),
    lungeWind: keyClip(0.4, [[0, rest], [1, S(STANCE, { spine: [0.0, -0.4, 0], shoulderR: [0.3, 0, -0.3], elbowR: [-1.9, 0, 0], handR: [0.2, 0, 0], shoulderL: [-0.6, 0, 0.4], elbowL: [-0.8, 0, 0], hy: -0.12 })]]),
    lunge: keyClip(0.3, [[0, S(STANCE, { spine: [0.0, -0.4, 0], shoulderR: [0.3, 0, -0.3], elbowR: [-1.9, 0, 0], handR: [0.2, 0, 0] })], [0.5, S(lungeL, { spine: [0.35, 0.3, 0], shoulderR: [-1.55, 0, 0], elbowR: [0, 0, 0], handR: [-0.1, 0, 0], shoulderL: [0.2, 0, 0.3] })], [1, S(lungeL, { spine: [0.35, 0.3, 0], shoulderR: [-1.55, 0, 0], elbowR: [0, 0, 0], handR: [-0.1, 0, 0] })]]),
    slamWind: keyClip(0.9, [[0, rest], [1, S(STANCE, { spine: [-0.3, 0, 0], chest: [-0.15, 0, 0], shoulderL: [-2.8, -0.3, 0.2], elbowL: [-0.8, 0, 0], shoulderR: [-2.9, 0.3, -0.2], elbowR: [-0.8, 0, 0], handR: [-0.3, 0, 0], hy: 0.02 })]]),
    slam: keyClip(0.36, [[0, S(STANCE, { spine: [-0.3, 0, 0], shoulderL: [-2.8, -0.3, 0.2], elbowL: [-0.8, 0, 0], shoulderR: [-2.9, 0.3, -0.2], elbowR: [-0.8, 0, 0], handR: [-0.3, 0, 0] })], [0.5, S({ thighL: [-0.9, 0, 0.1], kneeL: [1.1, 0, 0], thighR: [0.6, 0, -0.1], kneeR: [0.9, 0, 0], hy: -0.3, spine: [0.7, 0, 0], chest: [0.2, 0, 0], shoulderL: [-0.9, -0.3, 0.1], elbowL: [-0.1, 0, 0], shoulderR: [-0.9, 0.3, -0.1], elbowR: [-0.1, 0, 0], handR: [-1.2, 0, 0] })], [1, S({ thighL: [-0.9, 0, 0.1], kneeL: [1.1, 0, 0], thighR: [0.6, 0, -0.1], kneeR: [0.9, 0, 0], hy: -0.3, spine: [0.7, 0, 0], shoulderL: [-0.9, -0.3, 0.1], elbowL: [-0.1, 0, 0], shoulderR: [-0.9, 0.3, -0.1], elbowR: [-0.1, 0, 0], handR: [-1.2, 0, 0] })]]),
    block: keyClip(0.15, [[0, rest], [1, S(STANCE, { spine: [0.15, -0.3, 0], shoulderL: [-0.45, -1.57, 0.3], elbowL: [-1.7, 0, 0], shoulderR: [-0.1, 0, -0.3], elbowR: [-1.0, 0, 0], handR: [-1.0, 0, 0], hy: -0.12 })]]),
    hurt: keyClip(0.35, [[0, rest], [0.3, S(STANCE, { spine: [-0.4, 0.3, 0], neck: [-0.3, 0, 0], head: [-0.2, 0.3, 0], shoulderL: [-0.2, 0, 0.7], shoulderR: [-0.2, 0, -0.8], elbowR: [-0.5, 0, 0], hy: -0.08 })], [1, rest]]),
    death: keyClip(1.3, [
      [0, rest],
      [0.25, S(STANCE, { spine: [-0.5, 0.4, 0], neck: [-0.5, 0, 0], shoulderL: [-0.3, 0, 1.0], shoulderR: [-0.5, 0, -1.0], hy: -0.12 })],
      [0.55, { hips: [-0.3, 0.3, 0], spine: [0.3, 0, 0], thighL: [-1.4, 0, 0.1], kneeL: [2.2, 0, 0], thighR: [-1.2, 0, -0.1], kneeR: [2.3, 0, 0], shoulderL: [-0.2, 0, 0.5], shoulderR: [-0.2, 0, -0.5], hy: -0.6 }],
      [1, { hips: [-1.5, 0.4, 0], spine: [-0.1, 0, 0.1], neck: [-0.3, 0.5, 0], shoulderL: [-2.6, 0, 0.5], shoulderR: [-2.8, 0, -0.6], elbowR: [-0.2, 0, 0], thighL: [-0.1, 0, 0.2], kneeL: [0.3, 0, 0], thighR: [0.1, 0, -0.1], kneeR: [0.6, 0, 0], hy: -0.84, hz: -0.25 }],
    ]),
    roar: keyClip(1.2, [
      [0, rest],
      [0.25, S(STANCE, { spine: [0.4, 0, 0], shoulderL: [-0.3, 0, 0.4], shoulderR: [-0.3, 0, -0.4], hy: -0.12 })],
      [0.45, S(STANCE, { spine: [-0.35, 0, 0], chest: [-0.2, 0, 0], neck: [-0.4, 0, 0], head: [-0.3, 0, 0], shoulderL: [-0.6, 0, 1.4], elbowL: [-0.5, 0, 0], shoulderR: [-0.6, 0, -1.4], elbowR: [-0.5, 0, 0], hy: -0.05 })],
      [0.85, S(STANCE, { spine: [-0.3, 0, 0], chest: [-0.2, 0, 0], neck: [-0.35, 0, 0], head: [-0.3, 0, 0], shoulderL: [-0.6, 0, 1.3], elbowL: [-0.5, 0, 0], shoulderR: [-0.6, 0, -1.3], elbowR: [-0.5, 0, 0] })],
      [1, rest],
    ]),
    sweepWind: keyClip(0.9, [[0, rest], [1, S(STANCE, { hips: [0, -0.4, 0], spine: [0.1, -1.0, 0], chest: [0, -0.3, 0], shoulderR: [-1.3, 0, -1.3], elbowR: [-0.4, 0, 0], handR: [-0.8, 0, 0], shoulderL: [-0.6, 0, 0.6], elbowL: [-0.8, 0, 0], hy: -0.08 })]]),
    sweep: keyClip(0.4, [[0, S(STANCE, { hips: [0, -0.4, 0], spine: [0.1, -1.0, 0], chest: [0, -0.3, 0], shoulderR: [-1.3, 0, -1.3], elbowR: [-0.4, 0, 0], handR: [-0.8, 0, 0] })], [0.6, S(lungeL, { hips: [0, 0.5, 0], spine: [0.2, 1.0, 0], chest: [0.05, 0.3, 0], shoulderR: [-1.45, 0, 0.4], elbowR: [-0.1, 0, 0], handR: [-1.0, 0, 0], shoulderL: [-0.4, 0, 0.8] })], [1, S(lungeL, { hips: [0, 0.5, 0], spine: [0.2, 1.0, 0], shoulderR: [-1.4, 0, 0.4], elbowR: [-0.1, 0, 0], handR: [-1.0, 0, 0] })]]),
    stompWind: keyClip(0.6, [[0, rest], [1, S({ thighR: [-1.3, 0, -0.1], kneeR: [1.3, 0, 0], thighL: [0.0, 0, 0.1], kneeL: [0.2, 0, 0], spine: [-0.15, 0, 0], shoulderL: [-0.5, 0, 0.9], shoulderR: [-0.8, 0, -0.9], elbowR: [-0.4, 0, 0] })]]),
    stomp: keyClip(0.3, [[0, S({ thighR: [-1.3, 0, -0.1], kneeR: [1.3, 0, 0], spine: [-0.15, 0, 0] })], [0.5, S(STANCE, { thighR: [-0.2, 0, -0.15], kneeR: [0.5, 0, 0], spine: [0.4, 0, 0], shoulderL: [-0.3, 0, 0.8], shoulderR: [-0.3, 0, -0.8], hy: -0.2 })], [1, S(STANCE, { spine: [0.35, 0, 0], hy: -0.18 })]]),
    throwWind: keyClip(0.8, [[0, rest], [1, S(STANCE, { spine: [-0.2, -0.6, 0], shoulderR: [-2.6, 0, -0.6], elbowR: [-1.5, 0, 0], handR: [0, 0, 0], shoulderL: [-1.0, 0, 0.3], elbowL: [-0.4, 0, 0] })]]),
    throw: keyClip(0.4, [[0, S(STANCE, { spine: [-0.2, -0.6, 0], shoulderR: [-2.6, 0, -0.6], elbowR: [-1.5, 0, 0] })], [0.5, S(lungeL, { spine: [0.4, 0.5, 0], shoulderR: [-1.2, 0, 0.1], elbowR: [-0.1, 0, 0], shoulderL: [0.3, 0, 0.4] })], [1, rest]]),
    kneel: keyClip(1.0, [[0, rest], [1, { spine: [0.7, 0, 0], neck: [0.3, 0, 0], shoulderL: [0.1, 0, 0.2], elbowL: [-0.3, 0, 0], shoulderR: [-0.4, 0, -0.2], elbowR: [-0.2, 0, 0], thighL: [-1.4, 0, 0.1], kneeL: [1.5, 0, 0], thighR: [0.3, 0, -0.1], kneeR: [2.2, 0, 0], footR: [0.5, 0, 0], hy: -0.55 }]]),
    victory: keyClip(1.2, [[0, rest], [1, S(STANCE, { chest: [-0.15, 0, 0], shoulderR: [-2.9, 0, -0.3], elbowR: [-0.2, 0, 0], shoulderL: [-0.3, 0, 0.7] })]]),
  };
}
