import * as THREE from 'three';

// Third-person follow camera with auto-follow, boss framing, cinematic shots,
// terrain/obstacle collision and trauma-based shake.
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

export class CameraController {
  constructor(camera, settings) {
    this.cam = camera;
    this.settings = settings;
    this.yaw = Math.PI;      // camera sits at target + (sin yaw, .., cos yaw) * dist
    this.pitch = 0.27;
    this.dist = 5.3;
    this.baseDist = 5.3;
    this.target = new THREE.Vector3();
    this.smoothTarget = new THREE.Vector3();
    this.trauma = 0;
    this.time = 0;
    this.idleLook = 10;
    this.mode = 'follow';
    this.cine = null;
    this.focus = null;
    this.curDist = this.dist;
    this.lookAt = new THREE.Vector3();
  }

  shake(amount) { this.trauma = Math.min(1, this.trauma + amount * (this.settings.shake ?? 1)); }

  snapBehind(facing) { this.yaw = facing + Math.PI; }

  /** Plays a camera move from -> to looking at `look` over dur seconds. */
  cinematic(from, to, look, dur, lookTo = null, { fov = 0, steady = false } = {}) {
    this.mode = 'cine';
    this.cine = { from: from.clone(), to: to.clone(), look: look.clone(), lookTo: (lookTo || look).clone(), t: 0, dur, steady };
    this.setFov(fov || this.baseFov);
  }
  orbit(center, radius, height, speed = 0.15) {
    this.mode = 'orbit'; this.setFov(this.baseFov);
    this.orbitCfg = { center: center.clone(), radius, height, speed, a: this.orbitCfg?.a ?? 0.6 };
  }
  follow() { this.mode = 'follow'; this.cine = null; this.setFov(this.baseFov); }
  setFov(v) { if (v && Math.abs(this.cam.fov - v) > 0.01) { this.cam.fov = v; this.cam.updateProjectionMatrix(); } }

  updateFov(aspect) {
    // keep a comfortable horizontal field of view on tall (portrait) windows
    const vBase = 52;
    let v = vBase;
    if (aspect < 1.3) {
      const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(vBase) / 2) * 1.3);
      v = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / aspect));
    }
    this.baseFov = Math.min(v, 88);
    if (this.mode !== 'cine') this.cam.fov = this.baseFov;
    this.cam.aspect = aspect;
    this.cam.updateProjectionMatrix();
  }

  update(dt, ctx) {
    this.time += dt;
    const cam = this.cam;
    if (this.mode === 'cine' && this.cine) {
      const c = this.cine; c.t += dt;
      const u = Math.min(c.t / c.dur, 1), s = u * u * (3 - 2 * u), e = c.steady ? u * 0.65 + s * 0.35 : s;
      cam.position.lerpVectors(c.from, c.to, e);
      tmp.lerpVectors(c.look, c.lookTo, e);
      this.lookAt.copy(tmp);
      cam.lookAt(tmp);
      this.applyShake(dt);
      return;
    }
    if (this.mode === 'orbit') {
      const o = this.orbitCfg; o.a += dt * o.speed;
      cam.position.set(o.center.x + Math.sin(o.a) * o.radius, o.center.y + o.height, o.center.z + Math.cos(o.a) * o.radius);
      tmp.copy(o.center); tmp.y += 1.2; cam.lookAt(tmp); this.lookAt.copy(tmp);
      this.applyShake(dt);
      return;
    }
    const { player, input, world, moving, moveYaw, lock } = ctx;
    // manual look
    const look = input.consumeLook();
    let rot = 0;
    if (input.down('camLeft')) rot += 2.2 * dt;
    if (input.down('camRight')) rot -= 2.2 * dt;
    if (look.dx || look.dy || rot) this.idleLook = 0; else this.idleLook += dt;
    this.yaw -= look.dx - rot;
    this.pitch = THREE.MathUtils.clamp(this.pitch + look.dy, -0.15, 1.05);

    // boss / focus framing
    let wantDist = this.baseDist;
    if (this.focus && this.focus.alive) {
      const f = this.focus.pos;
      const dx = player.pos.x - f.x, dz = player.pos.z - f.z;
      const d = Math.hypot(dx, dz);
      const want = Math.atan2(dx, dz);
      if (this.idleLook > 0.8 && d > 1.5) this.yaw = lerpAngle(this.yaw, want, 1 - Math.exp(-dt * 2.4));
      const big = this.focus.giant; wantDist = big ? this.baseDist + 7 : this.baseDist + Math.min(d * 0.18, 3.5) + 1.2;
      this.pitch = THREE.MathUtils.lerp(this.pitch, big ? 0.27 : 0.42, 1 - Math.exp(-dt * 1.5));
    } else if (lock && lock.alive) {
      // lock-on: keep the hero between camera and target
      const dx = player.pos.x - lock.pos.x, dz = player.pos.z - lock.pos.z, d = Math.hypot(dx, dz);
      if (this.idleLook > 0.5 && d > 1) this.yaw = lerpAngle(this.yaw, Math.atan2(dx, dz) + 0.22, 1 - Math.exp(-dt * 4));
      wantDist = this.baseDist + Math.min(d * 0.12, 1.4);
    } else if (moving && this.idleLook > 1.6) {
      // gently swing behind the direction of travel (only when not running toward camera)
      const behind = moveYaw + Math.PI;
      const diff = angleDiff(this.yaw, behind);
      // ease in with the turn and fade out past ~100 degrees, so strafing runs in a line instead of a circle
      if (Math.abs(diff) < 1.75) this.yaw += Math.sin(diff) * Math.cos(diff * 0.88) * 0.85 * dt;
    }
    this.dist = THREE.MathUtils.lerp(this.dist, wantDist, 1 - Math.exp(-dt * 2));

    // target smoothing
    this.target.set(player.pos.x, player.pos.y + 1.42, player.pos.z);
    if (this.smoothTarget.lengthSq() === 0) this.smoothTarget.copy(this.target);
    const k = 1 - Math.exp(-dt * 11), ky = 1 - Math.exp(-dt * 6);
    this.smoothTarget.x += (this.target.x - this.smoothTarget.x) * k;
    this.smoothTarget.z += (this.target.z - this.smoothTarget.z) * k;
    this.smoothTarget.y += (this.target.y - this.smoothTarget.y) * ky;

    // desired position
    const cp = Math.cos(this.pitch);
    tmp.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    // collision: march toward camera, stop before obstacles / terrain
    let allowed = this.dist;
    const steps = 22;
    for (let i = 1; i <= steps; i++) {
      const dd = (i / steps) * this.dist;
      tmp2.copy(this.smoothTarget).addScaledVector(tmp, dd);
      if (world && world.cameraBlocked(tmp2)) { allowed = Math.max(1.2, dd - this.dist / steps); break; }
    }
    // pull in fast, ease out slowly (prevents jumps)
    this.curDist = allowed < this.curDist ? THREE.MathUtils.lerp(this.curDist, allowed, 1 - Math.exp(-dt * 20)) : THREE.MathUtils.lerp(this.curDist, allowed, 1 - Math.exp(-dt * 3));
    cam.position.copy(this.smoothTarget).addScaledVector(tmp, this.curDist);
    this.lookAt.copy(this.smoothTarget);
    this.up = THREE.MathUtils.lerp(this.up || 0, this.focus?.alive ? (this.focus.giant ? (this.focus.state === 'stagger' ? 0.6 : 2.1) : 0.4) : 0, 1 - Math.exp(-dt * 2.5)); this.lookAt.y += this.up;
    cam.lookAt(this.lookAt);
    const wf = this.baseFov + (this.focus?.alive && this.focus.giant ? 15 : 0); if (Math.abs(cam.fov - wf) > 0.05) this.setFov(cam.fov + (wf - cam.fov) * Math.min(1, dt * 2));
    this.applyShake(dt);
  }

  applyShake(dt) {
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const s = this.trauma * this.trauma;
    if (s <= 0.0001) return;
    const t = this.time * 38;
    const n = (o) => Math.sin(t + o) * 0.5 + Math.sin(t * 1.7 + o * 2.3) * 0.3 + Math.sin(t * 3.1 + o * 0.7) * 0.2;
    this.cam.position.x += n(1) * s * 0.35;
    this.cam.position.y += n(5) * s * 0.3;
    this.cam.position.z += n(9) * s * 0.35;
    this.cam.rotation.z += n(13) * s * 0.04;
  }

  /** forward/right vectors on the ground plane for camera-relative movement */
  basis() {
    return { fx: -Math.sin(this.yaw), fz: -Math.cos(this.yaw), rx: Math.cos(this.yaw), rz: -Math.sin(this.yaw) };
  }
}

export function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
export function lerpAngle(a, b, t) { return a + angleDiff(a, b) * t; }
