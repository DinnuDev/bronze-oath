import * as THREE from 'three';
import { Enemy } from './Enemy.js';

// Flying enemy: circles overhead out of sword reach, screeches (telegraph), dives along a
// committed line, then lands briefly and is vulnerable before climbing again.
const ALT = 3.4;

export class Harpy extends Enemy {
  constructor(game) { super(game, 'harpy'); this.radius = 0.55; }

  spawn(pos, opts = {}) {
    super.spawn(pos, { ...opts, fly: true });
    this.falling = false; this.vy = 0;
    this.orbitA = Math.random() * Math.PI * 2;
    this.setState(opts.alert ? 'circle' : 'idle');
    return this;
  }

  /** a javelin in mid-air: wings fold, she falls, and lies open to a finisher */
  shotDown(dmg, dir) {
    const g = this.game;
    this.releaseToken(); this.setGlow(0);
    this.damage(dmg, dir, false, true);
    if (!this.alive) return 'killed';
    this.crash(dir); g.hud.floatText(this.pos, 'Shot down!', 'parry', this.height);
    return 'stagger';
  }
  crash(dir) {
    const g = this.game;
    this.releaseToken(); this.setState('stagger'); this.poise = 0; this.falling = true; this.vel.set(0, 0, 0);
    this.knock.addScaledVector(dir, 4);
    this.finishable = true; g.hud.marker(this, 'finish');
    g.audio.play('screech', { at: this.pos, pitch: 0.7 });
  }

  think(dt) {
    const g = this.game, pl = this.player, def = this.def;
    const d = this.distToPlayer();
    const playerOk = pl.alive && g.inputEnabled;
    const targetY = (y) => { this.pos.y += (y - this.pos.y) * Math.min(1, dt * 3); };
    switch (this.state) {
      case 'idle':
        targetY(ALT + Math.sin(g.time * 2 + this.orbitA) * 0.3);
        this.brake(dt, 0.9);
        if (playerOk && (d < def.detect * 0.6 || (d < def.detect && this.encounter?.active))) { this.setState('circle'); g.audio.play('screech', { at: this.pos, vol: 0.5 }); }
        break;
      case 'alert': this.setState('circle'); break;
      case 'circle': {
        if (!playerOk) { this.setState('idle'); break; }
        this.orbitA += dt * 0.7 * (this.strafeDir);
        const r = 7;
        const tx = pl.pos.x + Math.sin(this.orbitA) * r, tz = pl.pos.z + Math.cos(this.orbitA) * r;
        const dx = tx - this.pos.x, dz = tz - this.pos.z, dd = Math.hypot(dx, dz);
        const sp = Math.min(def.speed, dd * 2);
        this.vel.x += ((dx / (dd || 1)) * sp - this.vel.x) * Math.min(1, dt * 3);
        this.vel.z += ((dz / (dd || 1)) * sp - this.vel.z) * Math.min(1, dt * 3);
        targetY(ALT + Math.sin(g.time * 2.3 + this.orbitA) * 0.4);
        this.turnTo(this.angleToPlayer(), dt, 5);
        if (this.cool <= 0 && g.enemies.requestToken(this)) {
          this.setState('windup');
          g.audio.play('screech', { at: this.pos });
          g.hud.telegraph(this, 'normal');
        }
        break;
      }
      case 'windup':
        this.brake(dt, 0.9);
        this.turnTo(this.angleToPlayer(), dt, 8);
        targetY(ALT + 0.6);
        this.flapBoost = 1;
        if (this.stateT >= def.windup) {
          // commit to a dive line toward where the player is (slight lead)
          const lead = 0.25;
          this.diveTo = new THREE.Vector3(pl.pos.x + pl.vel.x * lead, 0.9, pl.pos.z + pl.vel.z * lead);
          this.diveFrom = this.pos.clone();
          this.setState('dive'); this.struck = false;
          g.audio.play('whoosh', { at: this.pos, pitch: 0.7 });
        }
        break;
      case 'dive': {
        const dur = 0.5;
        const u = Math.min(this.stateT / dur, 1);
        const nx = this.diveFrom.x + (this.diveTo.x - this.diveFrom.x) * 1.25 * u;
        const nz = this.diveFrom.z + (this.diveTo.z - this.diveFrom.z) * 1.25 * u;
        this.vel.set((nx - this.pos.x) / dt, 0, (nz - this.pos.z) / dt);
        this.pos.y = this.diveFrom.y + (this.diveTo.y - this.diveFrom.y) * Math.sin(Math.min(u * 1.25, 1) * Math.PI / 2);
        if (!this.struck && u > 0.45) {
          const r = g.combat.enemyStrike(this, { range: 1.7, arc: 140, dmg: def.dmg, knock: 5 });
          if (r !== 'miss') this.struck = true;
          // diving into a raised shield breaks her, not you
          if (r === 'blocked' || r === 'parried') { const dir = new THREE.Vector3(this.pos.x - pl.pos.x, 0, this.pos.z - pl.pos.z).normalize(); g.hud.floatText(this.pos, 'Shield break!', 'parry', this.height); this.crash(dir); break; }
        }
        if (u >= 1) { this.setState('recover'); this.releaseToken(); this.vel.set(0, 0, 0); }
        break;
      }
      case 'recover':
        // grounded and vulnerable
        this.pos.y += (0 - this.pos.y) * Math.min(1, dt * 8);
        this.brake(dt, 0.85);
        if (this.stateT > def.recover) { this.setState('ascend'); this.cool = def.cooldown[0] + Math.random() * (def.cooldown[1] - def.cooldown[0]); }
        break;
      case 'ascend':
        targetY(ALT);
        this.brake(dt, 0.92);
        if (this.pos.y > ALT - 0.4) this.setState('circle');
        break;
      case 'hurt':
        this.brake(dt, 0.85);
        if (this.stateT > 0.4) this.setState(this.pos.y < 1.5 ? 'recover' : 'circle');
        break;
      case 'stagger':
        if (this.falling) { this.vy = (this.vy || 0) - 22 * dt; this.pos.y = Math.max(0, this.pos.y + this.vy * dt); if (this.pos.y <= 0) { this.falling = false; this.vy = 0; g.particles.burst('dust', this.pos, 14, { speed: 3 }); g.audio.play('impact', { at: this.pos, vol: 0.5 }); g.camera.shake(0.12); } }
        else this.pos.y += (0 - this.pos.y) * Math.min(1, dt * 6);
        this.brake(dt, 0.85);
        if (this.stateT > 2.8 && !this.executing) { this.finishable = false; this.poise = def.poise; this.setState('ascend'); g.hud.removeMarker(this); }
        break;
      case 'executed': this.vel.set(0, 0, 0); this.pos.y += (0 - this.pos.y) * Math.min(1, dt * 8); break;
      default: this.setState('circle');
    }
  }

  animate(dt) {
    const a = this.anim, t = this.game.time;
    const grounded = this.pos.y < 1.2 && (this.state === 'recover' || this.state === 'stagger' || this.state === 'executed');
    if (this.state === 'stagger') a.play('dazed', 0.2);
    else if (this.state !== 'hurt') a.play('hover', 0.2);
    a.update(dt);
    const speed = this.state === 'dive' ? 0 : grounded ? 3 : this.state === 'windup' ? 16 : 11;
    const amp = this.state === 'dive' ? 0 : grounded ? 0.2 : 0.75;
    const base = this.state === 'dive' ? -0.9 : grounded ? -0.6 : 0.1;
    const f = Math.sin(t * speed + this.orbitA) * amp + base;
    const lag = Math.sin(t * speed + this.orbitA - 0.9) * amp, tip = Math.sin(t * speed + this.orbitA - 1.7) * amp;
    const fold = this.state === 'dive' ? 0.75 : grounded ? 0.9 : 0;
    const [L, R] = this.model.wings;
    // shoulder leads, elbow and hand trail: reads as a real wing beat
    L[0].rotation.set(0, 0.25 + fold * 0.5, f); R[0].rotation.set(0, -0.25 - fold * 0.5, -f);
    L[1].rotation.set(0, -fold * 1.5, lag * 0.55); R[1].rotation.set(0, fold * 1.5, -lag * 0.55);
    L[2].rotation.set(0, fold * 1.2, tip * 0.6); R[2].rotation.set(0, -fold * 1.2, -tip * 0.6);
    // pitch body into dives
    this.model.sk.root.rotation.x = this.state === 'dive' ? 0.9 : this.state === 'windup' ? -0.3 : grounded ? 0 : 0.35;
  }
}
