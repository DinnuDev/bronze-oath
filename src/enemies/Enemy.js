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
    this.anim = new Animator(m.sk, enemyClips(type));
    if (type === 'raider' || type === 'sentinel') this.anim.overlay = this.anim.clips.guard;
    this.obj = new THREE.Group();
    this.obj.add(m.sk.root);
    this.pos = this.obj.position;
    this.vel = new THREE.Vector3();
    this.knock = new THREE.Vector3();
    this.radius = type === 'sentinel' ? 0.7 : 0.5;
    this.height = this.def.height;
    // telegraph glow: clone weapon materials so each enemy can glow independently
    this.glowMats = [];
    if (m.weapon) { const w = m.weapon.userData.material; w.emissiveMap = null; w.emissive.set(0xff2a08); w.emissiveIntensity = 0; this.glowMats.push(w); }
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
    this.executing = false; this.hitLag = 0; this.struck = false; this.nextAtk = null; this.rising = false;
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
  /** frame-rate independent friction: k is the fraction of speed kept per 1/60 s */
  brake(dt, k) { const f = Math.pow(k, dt * 60); this.vel.x *= f; this.vel.z *= f; }
  setGlow(v) { for (const m of this.glowMats) m.emissiveIntensity = Math.max(0, v) * 0.38; }
  get player() { return this.game.player; }
  distToPlayer() { return Math.hypot(this.player.pos.x - this.pos.x, this.player.pos.z - this.pos.z); }
  angleToPlayer() { return Math.atan2(this.player.pos.x - this.pos.x, this.player.pos.z - this.pos.z); }
  turnTo(a, dt, rate) { const d = angleDiff(this.facing, a); const s = rate * dt; this.facing += Math.abs(d) < s ? d : Math.sign(d) * s; }

  alertNow() { if (this.alive && (this.state === 'idle' || this.state === 'patrol') && this.distToPlayer() < 40) this.setState('alert'); }

  update(dt) {
    const g = this.game;
    if (this.hitLag > 0) { this.hitLag -= dt; dt *= 0.25; }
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
    this.knock.multiplyScalar(Math.exp(-dt * 7));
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
        this.brake(dt, 0.8);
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
        this.brake(dt, 0.7);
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
          const atk = this.nextAtk ||= def.attacks[Math.random() < 0.6 ? 0 : def.attacks.length - 1];
          if (d > (atk.from || def.range * 0.95 + atk.lunge * 0.5)) { this.steer(toP, sp * 1.15); if (this.stateT > 3) this.cool = 0.5; }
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
        const k = this.atk, end = k.windup * this.windupScale, u = this.stateT / end;
        this.turnTo(toP, dt, u < 0.7 ? 6 : 1.5);
        this.brake(dt, 0.8);
        this.setGlow(u * 1.6 + Math.sin(this.stateT * 30) * 0.5);
        if (this.stateT >= end) { this.setState('strike'); this.struck = false; this.lunge = Math.min(k.lunge, Math.max(0, d - 1.15)); g.audio.play('swing', { at: this.pos, vol: 0.8, heavy: this.type === 'sentinel' }); }
        break;
      }
      case 'strike': {
        // step in only as far as needed, over exactly the frames the weapon is travelling
        const k = this.atk, T = k.impact - k.windup, t = this.stateT;
        const sp = t < T ? this.lunge / T : 0;
        this.vel.x = Math.sin(this.facing) * sp; this.vel.z = Math.cos(this.facing) * sp;
        if (!this.struck && t >= T) {
          this.struck = true; this.setGlow(0);
          if (k.slam) {
            const c = tmp.set(this.pos.x + Math.sin(this.facing) * 2.1, 0, this.pos.z + Math.cos(this.facing) * 2.1);
            const r = g.combat.areaVsPlayer(c, 1.6, def.dmg * k.mul, { knock: 9, unblockable: false, attacker: this });
            if (r === 'miss') g.combat.enemyStrike(this, { range: k.range, arc: k.arc, dmg: def.dmg * k.mul, knock: 8, heavy: true });
            g.fx.shockwave(c, 3.2, 0.4, 0xffb070); g.particles.ring('dust', c, 0.6, 18); g.camera.shake(0.35);
            g.audio.play('impact', { at: c, vol: 0.8 });
          } else g.combat.enemyStrike(this, { range: k.range, arc: k.arc, dmg: def.dmg * k.mul, knock: this.type === 'sentinel' ? 8 : 3.5, heavy: this.type === 'sentinel' });
        }
        if (t >= T + 0.14) { this.setGlow(0); this.setState('recover'); }
        break;
      }
      case 'recover':
        this.brake(dt, 0.8);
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
        this.brake(dt, 0.7);
        this.turnTo(toP, dt, 10);
        if (this.stateT > 0.9) {
          // riposte if close
          if (d < def.range + 0.4 && g.enemies.requestToken(this)) this.beginWindup(0.7);
          else this.setState('engage');
        }
        break;
      case 'hurt':
        this.brake(dt, 0.8);
        if (this.stateT > 0.42) this.setState('engage');
        break;
      case 'down': {
        // knocked off their feet: fly back, lie still, get up
        this.brake(dt, 0.9);
        if (this.stateT > 1.25 && !this.rising) { this.rising = true; this.anim.play('getup', 0.12, { restart: true, speed: 1.6 }); }
        if (this.stateT > 2.15) { this.rising = false; this.poise = def.poise; this.setState('engage'); }
        break;
      }
      case 'stagger':
        this.brake(dt, 0.85);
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
    const k = 1 - Math.exp(-this.game.dt * 9); this.vel.x += (vx - this.vel.x) * k; this.vel.z += (vz - this.vel.z) * k;
    if (!backward) this.moveAngle = a;
  }
  moveForward(speed) { this.vel.x = Math.sin(this.facing) * speed; this.vel.z = Math.cos(this.facing) * speed; }

  beginWindup(scale = 1) {
    this.setState('windup');
    this.windupScale = scale;
    const k = this.atk = this.nextAtk || this.def.attacks[0]; this.nextAtk = null;
    // one continuous clip: anticipation is time-stretched, the blow itself runs at full speed
    const w = k.warp.map(([r, c], i) => [i === 0 ? 0 : r - k.windup + k.windup * scale, c]);
    this.anim.play(k.clip, 0.14, { restart: true, warp: w, from: w[0][1] });
    this.game.audio.play(this.type === 'bone' ? 'bone' : 'grunt', { at: this.pos, vol: 0.5, low: this.type === 'sentinel' });
    this.game.hud.telegraph(this, this.type === 'sentinel' ? 'heavy' : 'normal');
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
  takeHit({ dmg, knock, dir, heavy, burn, area, source, launch }) {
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
    this.damage(real, dir, false, heavy);
    if (!this.alive) return 'killed';
    if (burn) this.burnT = 3;
    this.knock.addScaledVector(dir, knock / Math.max(this.def.mass, 0.4));
    this.poise -= dmg * (heavy ? 2 : 1);
    this.hitLag = heavy ? 0.08 : 0.045;
    const lx = dir.x * fz - dir.z * fx, lz = dir.x * fx + dir.z * fz; // blow direction in this body's space
    this.anim.flinch(lx, lz, heavy ? 9 : 6);
    if (launch && this.def.mass <= 1 && !this.def.flying && !this.executing) { this.knockDown(dir, knock); return 'stagger'; }
    if (this.state === 'down') return 'hit';
    if (this.poise <= 0 && this.state !== 'stagger') { this.enterStagger(); return 'stagger'; }
    // once a blow is nearly released, only heavy hits and combo finishers can stop it: mashing has a price
    const committed = this.state === 'strike' || (this.state === 'windup' && this.atk && this.stateT > this.atk.windup * this.windupScale * 0.6);
    const armored = (this.type === 'sentinel' && ['windup', 'strike'].includes(this.state)) || (committed && !heavy && !launch);
    if (!armored && this.state !== 'stagger') {
      if (this.state === 'windup' || this.state === 'strike') { this.releaseToken(); this.setGlow(0); }
      this.setState('hurt');
      this.anim.play(heavy ? 'hitA' : lx > 0.35 ? 'hitB' : lx < -0.35 ? 'hitC' : 'hitA', 0.05, { restart: true, speed: 1.35 });
      if (this.def.flying) this.vel.y = 0;
    }
    return 'hit';
  }

  knockDown(dir, knock = 6) {
    this.releaseToken(); this.setGlow(0); this.finishable = false; this.game.hud.removeMarker(this);
    this.facing = Math.atan2(-dir.x, -dir.z);
    this.setState('down'); this.rising = false;
    this.anim.play('knock', 0.05, { restart: true, speed: 1.1 });
    this.knock.copy(dir).multiplyScalar(Math.max(knock, 6) * 1.1);
    this.game.after(0.42, () => { if (this.state === 'down' || this.dead) { this.game.particles.burst('dust', this.pos, 12, { speed: 2.5 }); this.game.audio.play('step', { at: this.pos, vol: 2 }); } });
  }

  damage(n, dir, silent = false, big = false) {
    const g = this.game;
    this.hp -= n;
    g.hud.floatText(this.pos, Math.round(n), silent ? 'burn' : big ? 'crit' : 'dmg', this.height * (this.type === 'cyclops' ? 0.6 : 1));
    if (!silent && dir) g.hud.combo(n);
    if (!silent) {
      const at = tmp.copy(this.pos); at.y += this.height * 0.6;
      if (this.type === 'bone') { g.particles.burst('bone', at, 8, { speed: 4, dir }); g.audio.play('bone', { at: this.pos }); }
      else if (this.type === 'sentinel') { g.particles.burst('spark', at, 14, { speed: 6, dir }); g.audio.play('clang', { at: this.pos, vol: 0.6, pitch: 0.7 }); g.audio.play('hit', { at: this.pos, vol: 0.6 }); }
      else { g.particles.burst('ichor', at, 7, { speed: 3, dir }); g.particles.burst('spark', at, 5, { speed: 5, dir }); g.audio.play('hit', { at: this.pos }); }
    }
    g.hud.enemyHealth(this);
    if (this.hp <= 0) this.die();
    else if (this.hp < this.maxHp * 0.35 && this.state === 'stagger' && !this.def.boss) { this.finishable = true; g.hud.marker(this, 'finish'); }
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
    this.anim.play('dazed', 0.15, { restart: true });
  }
  executed() { this.executing = false; this.hp = 0; this.bonus = true; this.die(true); }

  die(execution = false) {
    if (!this.alive) return;
    const g = this.game;
    this.alive = false; this.dead = true; this.finishable = false;
    this.releaseToken(); this.setGlow(0);
    g.hud.removeMarker(this);
    if (this.state !== 'down') this.anim.play(this.knock.length() > 5 ? 'knock' : 'death', 0.08, { restart: true, speed: this.knock.length() > 5 ? 1.1 : 1.35 });
    this.vel.set(0, 0, 0);
    g.audio.play(this.type === 'bone' ? 'bone' : 'grunt', { at: this.pos, pitch: 0.7 });
    if (this.type === 'bone') g.particles.burst('ghost', tmp.copy(this.pos).setY(1.2), 14);
    g.onEnemyKilled(this, execution);
  }

  updateDead(dt) {
    this.removeT += dt;
    this.vel.set(0, 0, 0);
    this.knock.multiplyScalar(Math.exp(-dt * 5));
    this.pos.x += this.knock.x * dt; this.pos.z += this.knock.z * dt;
    if (this.def.flying && this.pos.y > 0) { this.pos.y = Math.max(0, this.pos.y - dt * 7); }
    this.anim.update(dt);
    if (this.removeT > 3.2) {
      this.obj.position.y = this.pos.y - (this.removeT - 3.2) * 0.8;
      if (this.removeT > 4.6) { this.obj.visible = false; this.removed = true; }
    }
  }

  animate(dt) {
    const a = this.anim, S = this.state, p = a.params;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (['idle', 'patrol', 'alert', 'approach', 'engage', 'retreat', 'block'].includes(S)) {
      if (hs > 0.25) {
        a.play('loco', 0.22);
        const fx = Math.sin(this.facing), fz = Math.cos(this.facing), k = Math.min(1, dt * 8);
        p.fwd += ((this.vel.x * fx + this.vel.z * fz) / hs - p.fwd) * k; p.side += ((this.vel.x * fz - this.vel.z * fx) / hs - p.side) * k;
        p.speed = hs;
        if (a.cur.advance?.(p, dt, p.leg) && this.distToPlayer() < 14) this.game.audio.play('step', { at: this.pos, vol: this.type === 'sentinel' ? 1.3 : 0.35 });
      } else a.play('idle', 0.3);
    }
    if (a.overlay) {
      const want = S === 'block' || (this.def.guard && ['approach', 'engage', 'retreat', 'alert'].includes(S)) ? 1 : this.type === 'raider' && S === 'engage' ? 0.75 : 0;
      a.overlayW += (want - a.overlayW) * Math.min(1, dt * 12);
    }
    a.update(dt);
  }
}
