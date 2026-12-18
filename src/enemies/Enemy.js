import * as THREE from 'three';
import { ENEMIES } from '../config/gameConfig.js';
import { buildRaider, buildBone, buildSentinel, buildHarpy } from '../characters/Models.js';
import { Animator } from '../characters/Rig.js';
import { enemyClips } from '../characters/Anims.js';
import { angleDiff } from '../camera/CameraController.js';

const BUILDERS = { raider: buildRaider, bone: buildBone, sentinel: buildSentinel, harpy: buildHarpy };
const tmp = new THREE.Vector3();

// Ground enemy AI states:
// idle -> patrol -> alert -> approach -> engage (circle, wait for an attack token)
// -> windup (telegraph) -> strike -> recover -> engage | retreat ; plus block, hurt, stagger, dead.
export class Enemy {
  constructor(game, type) {
    this.game = game;
    this.type = type;
    this.def = ENEMIES[type];
    const m = BUILDERS[type]();
    this.model = m;
    this.anim = new Animator(m.sk, enemyClips());
    if (type === 'raider') this.anim.overlay = this.anim.clips.blockOverlay;
    this.obj = new THREE.Group();
    this.obj.add(m.sk.root);
    this.obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.pos = this.obj.position;
    this.vel = new THREE.Vector3();
    this.knock = new THREE.Vector3();
    this.radius = type === 'sentinel' ? 0.7 : 0.5;
    this.height = this.def.height;
    // telegraph glow: clone weapon materials so each enemy can glow independently
    this.glowMats = [];
    if (m.weapon) m.weapon.traverse((o) => {
      if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0xff2200); o.material.emissiveIntensity = 0; this.glowMats.push(o.material); }
    });
  }

  spawn(pos, opts = {}) {
    this.pos.set(pos.x, opts.fly ? 3.2 : 0, pos.z);
    this.vel.set(0, 0, 0); this.knock.set(0, 0, 0);
    this.hp = this.maxHp = this.def.hp * (opts.hpMul || 1);
    this.poise = this.def.poise;
    this.alive = true; this.dead = false; this.removeT = 0;
    this.facing = opts.facing ?? Math.random() * Math.PI * 2;
    this.patrol = opts.patrol || null; this.patrolI = 0;
    this.encounter = opts.encounter || null;
    this.state = opts.alert ? 'alert' : this.patrol ? 'patrol' : 'idle';
    this.stateT = 0;
    this.cool = 0.6 + Math.random() * 1.2;
    this.strafeDir = Math.random() < 0.5 ? 1 : -1;
    this.strafeT = 2 + Math.random() * 2;
    this.ringR = this.def.range + 1.4 + Math.random() * 1.6;
    this.hasToken = false;
    this.finishable = false;
    this.executing = false;
    this.burnT = 0;
    this.spawning = opts.fx ? 0.8 : 0;
    this.obj.visible = true;
    this.obj.scale.setScalar(this.spawning ? 0.01 : 1);
    this.obj.position.y = this.pos.y;
    this.anim.play(this.def.flying ? 'hover' : 'idle', 0, { restart: true });
    this.setGlow(0);
    this.obj.rotation.set(0, this.facing, 0);
    return this;
  }

  setState(s) { this.state = s; this.stateT = 0; }
  setGlow(v) { for (const m of this.glowMats) m.emissiveIntensity = v; }
  get player() { return this.game.player; }
  distToPlayer() { return Math.hypot(this.player.pos.x - this.pos.x, this.player.pos.z - this.pos.z); }
  angleToPlayer() { return Math.atan2(this.player.pos.x - this.pos.x, this.player.pos.z - this.pos.z); }
  turnTo(a, dt, rate) { const d = angleDiff(this.facing, a); const s = rate * dt; this.facing += Math.abs(d) < s ? d : Math.sign(d) * s; }

  alertNow() { if (this.alive && (this.state === 'idle' || this.state === 'patrol') && this.distToPlayer() < 40) this.setState('alert'); }

  update(dt) {
    const g = this.game;
    this.stateT += dt;
    if (this.spawning > 0) {
      this.spawning = Math.max(0, this.spawning - dt);
      this.obj.scale.setScalar(1 - this.spawning / 0.8 * 0.99);
      if (Math.random() < 0.6) g.particles.burst('smoke', this.pos, 2, { size: 0.9 });
      this.anim.update(dt);
      return;
    }
    if (this.burnT > 0 && this.alive) {
      this.burnT -= dt;
      this.burnTick = (this.burnTick || 0) + dt;
      if (this.burnTick > 0.5) { this.burnTick = 0; this.damage(4, null, true); }
      if (Math.random() < 0.5) g.particles.burst('fire', tmp.copy(this.pos).setY(this.pos.y + 1), 1, { size: 0.25 });
    }
    if (this.dead) { this.updateDead(dt); return; }
    this.cool -= dt;
    this.think(dt);
    // motion
    this.knock.multiplyScalar(Math.exp(-dt * 6 / Math.max(this.def.mass, 0.5)));
    this.pos.x += (this.vel.x + this.knock.x) * dt;
    this.pos.z += (this.vel.z + this.knock.z) * dt;
    if (!this.def.flying) { this.pos.y = Math.max(0, this.pos.y + this.vel.y * dt); if (this.pos.y > 0) this.vel.y -= 20 * dt; else this.vel.y = 0; }
    g.world.resolve(this.pos, this.radius, this.def.flying && this.pos.y > 1);
    this.obj.rotation.y = this.facing;
    this.animate(dt);
  }

  // ------------------------------------------------------------------ AI
  think(dt) {
    const g = this.game, pl = this.player, d = this.distToPlayer(), def = this.def;
    const toP = this.angleToPlayer();
    const sp = def.speed;
    const playerOk = pl.alive && g.inputEnabled;
    switch (this.state) {
      case 'idle':
        this.vel.x *= 0.8; this.vel.z *= 0.8;
        if (playerOk && (d < def.detect * 0.55 || (d < def.detect && this.encounter?.active))) this.setState('alert');
        break;
      case 'patrol': {
        const p = this.patrol[this.patrolI];
        const dx = p.x - this.pos.x, dz = p.z - this.pos.z, dd = Math.hypot(dx, dz);
        if (dd < 0.6) { this.patrolI = (this.patrolI + 1) % this.patrol.length; this.setState('idle'); this.patrolWait = 1.5; }
        else { this.turnTo(Math.atan2(dx, dz), dt, 4); this.moveForward(1.4); }
        if (playerOk && (d < def.detect * 0.6 || (d < def.detect && this.encounter?.active))) this.setState('alert');
        break;
      }
      case 'alert':
        this.vel.x *= 0.7; this.vel.z *= 0.7;
        this.turnTo(toP, dt, 8);
        if (this.stateT === dt || this.stateT < dt * 1.5) g.audio.play(this.type === 'bone' ? 'bone' : 'grunt', { at: this.pos, vol: 0.6, low: this.type === 'sentinel' });
        if (this.stateT > 0.45) this.setState('approach');
        break;
      case 'approach':
        if (!playerOk) { this.setState('idle'); break; }
        this.turnTo(toP, dt, 7);
        this.steer(toP, sp);
        if (d < this.ringR + 0.5) this.setState('engage');
        break;
      case 'engage': {
        if (!playerOk) { this.releaseToken(); this.setState('idle'); break; }
        this.turnTo(toP, dt, 7);
        this.strafeT -= dt;
        if (this.strafeT <= 0) { this.strafeDir *= -1; this.strafeT = 1.5 + Math.random() * 2.5; }
        // reactive block (raiders)
        if (def.block && pl.state === 'attack' && pl.stateT < 0.1 && d < 3.6 && !this.blockedThisSwing && Math.random() < def.block) {
          this.blockedThisSwing = true; this.setState('block'); break;
        }
        if (pl.state !== 'attack') this.blockedThisSwing = false;
        const wantAttack = this.cool <= 0 && g.enemies.requestToken(this);
        if (wantAttack) {
          if (d > def.range * 0.85) { this.steer(toP, sp * 1.15); if (this.stateT > 3) this.cool = 0.5; }
          else this.beginWindup();
          break;
        }
        // circle at ring distance, adjusting in/out
        const radial = (d - this.ringR) * 1.2;
        const tang = this.strafeDir * sp * 0.45;
        const tx = Math.sin(toP), tz = Math.cos(toP);
        const vx = tx * radial + tz * tang, vz = tz * radial - tx * tang;
        const l = Math.hypot(vx, vz), cap = sp * 0.7;
        const k = l > cap ? cap / l : 1;
        this.vel.x += (vx * k - this.vel.x) * Math.min(1, dt * 6);
        this.vel.z += (vz * k - this.vel.z) * Math.min(1, dt * 6);
        if (d > this.ringR + 3) this.setState('approach');
        break;
      }
      case 'windup': {
        const u = this.stateT / def.windup;
        if (u < 0.65) this.turnTo(toP, dt, 4);
        this.vel.x *= 0.85; this.vel.z *= 0.85;
        this.setGlow(1.2 + Math.sin(this.stateT * 30) * 0.8);
        if (this.stateT >= def.windup) this.beginStrike();
        break;
      }
      case 'strike': {
        this.setGlow(0);
        const lunge = this.type === 'bone' ? 6.5 : this.type === 'sentinel' ? 1.5 : 3.2;
        const f = Math.max(0, 1 - this.stateT / def.strike);
        this.vel.x = Math.sin(this.facing) * lunge * f; this.vel.z = Math.cos(this.facing) * lunge * f;
        if (!this.struck && this.stateT >= def.strike * 0.45) {
          this.struck = true;
          const g2 = this.game;
          if (this.type === 'sentinel') {
            const c = tmp.set(this.pos.x + Math.sin(this.facing) * 2.2, 0, this.pos.z + Math.cos(this.facing) * 2.2);
            const r = g2.combat.areaVsPlayer(c, 1.9, def.dmg, { knock: 8, unblockable: false, attacker: this });
            if (r === 'miss') g2.combat.enemyStrike(this, { range: def.range, arc: 60, dmg: def.dmg, knock: 7, heavy: true });
            g2.fx.shockwave(c, 3.2, 0.4, 0xffb070); g2.particles.ring('dust', c, 0.6, 18); g2.camera.shake(0.3);
            g2.audio.play('impact', { at: c, vol: 0.8 });
          } else {
            g2.combat.enemyStrike(this, { range: def.range, arc: def.arc, dmg: def.dmg, knock: 3.5 });
          }
          g2.audio.play('swing', { at: this.pos, vol: 0.8, heavy: this.type === 'sentinel' });
        }
        if (this.stateT >= def.strike) { this.setState('recover'); this.anim.play('recover', 0.1, { restart: true }); }
        break;
      }
      case 'recover':
        this.vel.x *= 0.8; this.vel.z *= 0.8;
        if (this.stateT >= def.recover) {
          this.releaseToken();
          this.cool = def.cooldown[0] + Math.random() * (def.cooldown[1] - def.cooldown[0]);
          if (def.retreats || this.hp < this.maxHp * 0.3 && Math.random() < 0.5) this.setState('retreat');
          else this.setState('engage');
        }
        break;
      case 'retreat':
        this.turnTo(toP, dt, 6);
        this.steer(toP + Math.PI, sp * 0.7, true);
        if (this.stateT > 0.9) this.setState('engage');
        break;
      case 'block':
        this.vel.x *= 0.7; this.vel.z *= 0.7;
        this.turnTo(toP, dt, 10);
        if (this.stateT > 0.9) {
          // riposte if close
          if (d < def.range + 0.4 && g.enemies.requestToken(this)) this.beginWindup(0.7);
          else this.setState('engage');
        }
        break;
      case 'hurt':
        this.vel.x *= 0.8; this.vel.z *= 0.8;
        if (this.stateT > 0.35) this.setState('engage');
        break;
      case 'stagger':
        this.vel.x *= 0.85; this.vel.z *= 0.85;
        if (this.stateT > 1.9 && !this.executing) { this.finishable = false; this.poise = def.poise; this.setState('engage'); g.hud.removeMarker(this); }
        break;
      case 'executed':
        this.vel.set(0, 0, 0);
        break;
    }
  }

  steer(angle, speed, backward = false) {
    // simple obstacle-aware steering: probe ahead, rotate away from blocked directions
    let a = angle;
    const w = this.game.world;
    for (const off of [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5]) {
      const aa = angle + off;
      const px = this.pos.x + Math.sin(aa) * 1.2, pz = this.pos.z + Math.cos(aa) * 1.2;
      if (!w.hitsObstacle(px, pz, this.radius)) { a = aa; break; }
    }
    // separation from other enemies
    const sep = this.game.enemies.separation(this);
    const vx = Math.sin(a) * speed + sep.x, vz = Math.cos(a) * speed + sep.z;
    this.vel.x += (vx - this.vel.x) * 0.2; this.vel.z += (vz - this.vel.z) * 0.2;
    if (!backward) this.moveAngle = a;
  }
  moveForward(speed) { this.vel.x = Math.sin(this.facing) * speed; this.vel.z = Math.cos(this.facing) * speed; }

  beginWindup(scale = 1) {
    this.setState('windup');
    this.windupScale = scale;
    const clip = this.type === 'bone' ? 'lungeWind' : this.type === 'sentinel' ? 'slamWind' : 'wind';
    this.anim.play(clip, 0.12, { restart: true, speed: (this.anim.clips[clip].dur / this.def.windup) / scale });
    this.game.audio.play(this.type === 'bone' ? 'bone' : 'grunt', { at: this.pos, vol: 0.5, low: this.type === 'sentinel' });
    this.game.hud.telegraph(this, this.type === 'sentinel' ? 'heavy' : 'normal');
  }
  beginStrike() {
    this.setState('strike'); this.struck = false;
    const clip = this.type === 'bone' ? 'lunge' : this.type === 'sentinel' ? 'slam' : 'strike';
    this.anim.play(clip, 0.04, { restart: true, speed: this.anim.clips[clip].dur / this.def.strike });
  }
  releaseToken() { if (this.hasToken) this.game.enemies.releaseToken(this); }

  /** called by the player's perfect guard */
  parried() {
    this.releaseToken();
    this.setGlow(0);
    this.poise = 0;
    this.enterStagger();
  }

  // ------------------------------------------------------------------ damage
  takeHit({ dmg, knock, dir, heavy, burn, area, source }) {
    const g = this.game;
    if (!this.alive || this.executing) return 'immune';
    // frontal guard (sentinel tower shield, raider block)
    const fx = Math.sin(this.facing), fz = Math.cos(this.facing);
    const front = -(dir.x * fx + dir.z * fz) > 0.35;
    const guarding = (this.def.guard && front && !heavy && !['stagger', 'windup', 'strike', 'recover'].includes(this.state)) || (this.state === 'block' && front && !heavy);
    if (guarding) {
      g.audio.play('clang', { at: this.pos, pitch: 0.8 });
      g.particles.burst('spark', tmp.copy(this.pos).setY(1.3).addScaledVector(dir, -0.6), 12, { speed: 5 });
      g.hud.floatText(this.pos, 'Guarded', 'guard');
      this.knock.addScaledVector(dir, 1.2);
      this.poise -= dmg * 0.35;
      if (source) source.knock.addScaledVector(dir, -2.5);
      if (this.poise <= 0) { this.enterStagger(); return 'guardbreak'; }
      return 'blocked';
    }
    const real = dmg;
    this.damage(real, dir);
    if (!this.alive) return 'killed';
    if (burn) this.burnT = 3;
    this.knock.addScaledVector(dir, knock / Math.max(this.def.mass, 0.4));
    this.poise -= dmg * (heavy ? 2 : 1);
    if (this.poise <= 0 && this.state !== 'stagger') { this.enterStagger(); return 'stagger'; }
    const armored = this.type === 'sentinel' && ['windup', 'strike'].includes(this.state);
    if (!armored && this.state !== 'stagger') {
      if (this.state === 'windup' || this.state === 'strike') { this.releaseToken(); this.setGlow(0); }
      this.setState('hurt');
      this.anim.play('hurt', 0.04, { restart: true });
      if (this.def.flying) this.vel.y = 0;
    }
    return 'hit';
  }

  damage(n, dir, silent = false) {
    const g = this.game;
    this.hp -= n;
    g.hud.floatText(this.pos, Math.round(n), silent ? 'burn' : 'dmg', this.height);
    if (!silent) {
      const at = tmp.copy(this.pos); at.y += this.height * 0.6;
      if (this.type === 'bone') { g.particles.burst('bone', at, 8, { speed: 4, dir }); g.audio.play('bone', { at: this.pos }); }
      else if (this.type === 'sentinel') { g.particles.burst('spark', at, 14, { speed: 6, dir }); g.audio.play('clang', { at: this.pos, vol: 0.6, pitch: 0.7 }); g.audio.play('hit', { at: this.pos, vol: 0.6 }); }
      else { g.particles.burst('ichor', at, 7, { speed: 3, dir }); g.particles.burst('spark', at, 5, { speed: 5, dir }); g.audio.play('hit', { at: this.pos }); }
    }
    g.hud.enemyHealth(this);
    if (this.hp <= 0) this.die();
    else if (this.hp < this.maxHp * 0.35 && this.state === 'stagger') { this.finishable = true; g.hud.marker(this, 'finish'); }
  }

  enterStagger() {
    this.releaseToken();
    this.setGlow(0);
    this.setState('stagger');
    this.anim.play('dazed', 0.15);
    this.game.audio.play('grunt', { at: this.pos, vol: 0.5, pitch: 0.8 });
    this.game.hud.floatText(this.pos, 'Staggered', 'stagger', this.height);
    if (this.hp < this.maxHp * 0.35) { this.finishable = true; this.game.hud.marker(this, 'finish'); }
  }

  beginExecution(player) {
    this.executing = true; this.finishable = false;
    this.game.hud.removeMarker(this);
    this.setState('executed');
    this.facing = Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
    this.anim.play('hurt', 0.1, { restart: true, speed: 0.4 });
  }
  executed() { this.executing = false; this.hp = 0; this.bonus = true; this.die(true); }

  die(execution = false) {
    if (!this.alive) return;
    const g = this.game;
    this.alive = false; this.dead = true; this.finishable = false;
    this.releaseToken(); this.setGlow(0);
    g.hud.removeMarker(this);
    this.anim.play('death', 0.08, { restart: true });
    this.vel.set(0, 0, 0);
    g.audio.play(this.type === 'bone' ? 'bone' : 'grunt', { at: this.pos, pitch: 0.7 });
    if (this.type === 'bone') g.particles.burst('ghost', tmp.copy(this.pos).setY(1.2), 14);
    g.onEnemyKilled(this, execution);
  }

  updateDead(dt) {
    this.removeT += dt;
    this.vel.set(0, 0, 0);
    this.knock.multiplyScalar(0.9);
    this.pos.x += this.knock.x * dt; this.pos.z += this.knock.z * dt;
    if (this.def.flying && this.pos.y > 0) { this.pos.y = Math.max(0, this.pos.y - dt * 7); }
    this.anim.update(dt);
    if (this.removeT > 3.2) {
      this.obj.position.y = this.pos.y - (this.removeT - 3.2) * 0.8;
      if (this.removeT > 4.6) { this.obj.visible = false; this.removed = true; }
    }
  }

  animate(dt) {
    const a = this.anim, S = this.state;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (['idle', 'patrol', 'alert', 'approach', 'engage', 'retreat'].includes(S)) {
      if (hs > 0.3) {
        a.play('loco', 0.2);
        const fx = Math.sin(this.facing), fz = Math.cos(this.facing);
        a.params.fwd = (this.vel.x * fx + this.vel.z * fz) / hs; a.params.side = (this.vel.x * fz - this.vel.z * fx) / hs;
        a.params.speed = hs;
        a.params.phase += dt * hs / (2 * (0.7 + hs * 0.05)) * Math.PI * 2;
      } else a.play('idle', 0.3);
    } else if (S === 'block') a.play('block', 0.08);
    a.update(dt);
  }
}
