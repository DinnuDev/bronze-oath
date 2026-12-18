import * as THREE from 'three';
import { Enemy } from './Enemy.js';
import { ENEMIES } from '../config/gameConfig.js';
import { buildCyclops } from '../characters/Models.js';
import { Animator } from '../characters/Rig.js';
import { enemyClips } from '../characters/Anims.js';

// Argeon, the Stone-Eyed: a three-phase cyclops.
// Phase 1: club sweep, overhead smash (with a jumpable shockwave), stomp.
// Phase 2 (60%): adds boulder throws and a charge that stuns him if he hits a column.
// Phase 3 (30%): enraged, faster chains, summons bone warriors once.
const tmp = new THREE.Vector3();

export class Boss extends Enemy {
  constructor(game) {
    // bypass the regular builder
    super(game, 'raider');
    this.obj.remove(this.model.sk.root);
    this.type = 'cyclops';
    this.def = ENEMIES.cyclops;
    const m = buildCyclops();
    this.model = m;
    this.anim = new Animator(m.sk, enemyClips());
    this.anim.overlay = null;
    this.obj.add(m.sk.root);
    this.obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.radius = 1.4;
    this.height = 5;
    this.glowMats = [];
    m.weapon.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0xff3300); o.material.emissiveIntensity = 0; this.glowMats.push(o.material); } });
    this.iris = m.iris;
    // boulder projectile
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 1), game.assets.mat.stone);
    rock.castShadow = true; rock.visible = false;
    game.scene.add(rock);
    this.rock = rock;
    this.eyeLight = new THREE.PointLight(0xff6020, 0, 8, 2);
    m.sk.bones.head.add(this.eyeLight); this.eyeLight.position.set(0, 0.12, 0.3);
  }

  spawn(pos, opts = {}) {
    super.spawn(pos, opts);
    this.phase = 1;
    this.summoned = false;
    this.setState('dormant');
    this.anim.play('kneel', 0, { restart: true });
    this.anim.update(2);
    this.cool = 1.2;
    this.rock.visible = false;
    this.projectile = null;
    this.shock = null;
    this.iris.material.color.set(0xffa040);
    this.eyeLight.intensity = 0;
    this.speedMul = 1;
    return this;
  }

  wake() { this.setState('intro'); this.anim.play('roar', 0.3, { restart: true, speed: 0.8 }); this.game.audio.play('roar', { at: this.pos, vol: 1.2 }); this.eyeLight.intensity = 4; }

  think(dt) {
    const g = this.game, pl = this.player, d = this.distToPlayer(), toP = this.angleToPlayer();
    const sm = this.speedMul;
    this.updateProjectile(dt);
    this.updateShock(dt);
    // phase transitions
    if (this.alive && this.phase === 1 && this.hp < this.maxHp * 0.6 && this.isInterruptible()) return this.phaseShift(2);
    if (this.alive && this.phase === 2 && this.hp < this.maxHp * 0.3 && this.isInterruptible()) return this.phaseShift(3);
    const at = (s) => this.stateT >= s / sm;
    switch (this.state) {
      case 'dormant': this.vel.set(0, 0, 0); break;
      case 'intro':
        this.vel.set(0, 0, 0);
        if (this.stateT > 0.6 && this.stateT < 0.65) g.camera.shake(0.6);
        if (this.stateT > 1.6) this.setState('engage');
        break;
      case 'phase':
        this.vel.set(0, 0, 0);
        if (!this.phaseBlast && this.stateT > 0.55) {
          this.phaseBlast = true;
          g.combat.areaVsPlayer(this.pos, 6.5, 8, { knock: 14, attacker: this });
          g.fx.shockwave(this.pos, 9, 0.7, 0xff5020);
          g.particles.ring('dust', this.pos, 2, 40);
          g.camera.shake(0.8);
          if (this.phase === 3 && !this.summoned) { this.summoned = true; g.level.summonAdds(this); }
        }
        if (this.stateT > 1.6) { this.setState('engage'); this.cool = 0.4; }
        break;
      case 'engage': {
        if (!pl.alive) { this.vel.multiplyScalar(0.8); break; }
        this.turnTo(toP, dt, 2.2 * sm);
        const sp = this.def.speed * sm;
        if (d > 4.2) this.steer(toP, sp); else { this.vel.x *= 0.85; this.vel.z *= 0.85; }
        if (this.cool <= 0) this.chooseAttack(d);
        break;
      }
      // ---- sweep ----
      case 'sweepWind':
        this.vel.multiplyScalar(0.8); this.turnTo(toP, dt, 2.5 * sm);
        this.setGlow(1 + Math.sin(this.stateT * 25) * 0.7);
        if (at(0.85)) { this.setState('sweep'); this.anim.play('sweep', 0.05, { restart: true, speed: sm }); this.struck = false; g.audio.play('swing', { at: this.pos, heavy: true, pitch: 0.6 }); }
        break;
      case 'sweep':
        this.setGlow(0);
        this.moveForward(this.stateT < 0.2 ? 3 : 0);
        if (!this.struck && at(0.16)) {
          this.struck = true;
          g.combat.enemyStrike(this, { range: 5.6, arc: 170, dmg: this.def.dmg, knock: 10, heavy: true });
          g.camera.shake(0.25);
        }
        if (at(0.6)) {
          if (this.phase >= 2 && Math.random() < (this.phase === 3 ? 0.7 : 0.4) && d < 7) this.startSmash();
          else this.recover(1.0);
        }
        break;
      // ---- smash ----
      case 'smashWind': {
        this.vel.multiplyScalar(0.8);
        const u = this.stateT * sm / 0.9;
        if (u < 0.55) this.turnTo(toP, dt, 3 * sm);
        this.impact = tmp.set(this.pos.x + Math.sin(this.facing) * 4.3, 0, this.pos.z + Math.cos(this.facing) * 4.3).clone();
        if (this.decal) this.decal.m.position.set(this.impact.x, 0.06, this.impact.z);
        this.setGlow(1.4 + Math.sin(this.stateT * 30));
        if (at(0.9)) { this.setState('smash'); this.anim.play('slam', 0.04, { restart: true, speed: sm * 0.9 }); this.struck = false; }
        break;
      }
      case 'smash':
        this.setGlow(0);
        if (!this.struck && at(0.18)) {
          this.struck = true;
          const c = this.impact;
          g.combat.areaVsPlayer(c, 2.6, 34, { knock: 10, attacker: this });
          g.fx.shockwave(c, 4, 0.4, 0xffd090);
          g.particles.ring('dust', c, 0.8, 30); g.particles.burst('spark', tmp.copy(c).setY(0.3), 20, { speed: 7 });
          g.camera.shake(0.7); g.audio.play('impact', { at: c, vol: 1.3 });
          // travelling shockwave: jump to avoid it
          this.shock = { c: c.clone(), r: 0.5, hit: false, ring: g.fx.shockwave(c, 11, 1.0, 0xff7030) };
        }
        if (at(0.9)) this.recover(this.phase === 3 ? 0.6 : 1.1);
        break;
      // ---- stomp ----
      case 'stompWind':
        this.vel.multiplyScalar(0.7);
        if (at(0.6)) { this.setState('stomp'); this.anim.play('stomp', 0.04, { restart: true, speed: sm }); this.struck = false; }
        break;
      case 'stomp':
        if (!this.struck && at(0.14)) {
          this.struck = true;
          g.combat.areaVsPlayer(this.pos, 4.3, 18, { knock: 12, attacker: this });
          g.fx.shockwave(this.pos, 5.5, 0.5, 0xffb060); g.particles.ring('dust', this.pos, 1.5, 36);
          g.camera.shake(0.6); g.audio.play('impact', { at: this.pos });
        }
        if (at(0.7)) this.recover(0.9);
        break;
      // ---- throw ----
      case 'throwWind':
        this.vel.multiplyScalar(0.8); this.turnTo(toP, dt, 3);
        this.rock.visible = true;
        this.model.sk.bones.handR.getWorldPosition(this.rock.position);
        if (at(0.8)) {
          this.setState('throw'); this.anim.play('throw', 0.04, { restart: true });
          const lead = 0.5;
          const target = new THREE.Vector3(pl.pos.x + pl.vel.x * lead, 0, pl.pos.z + pl.vel.z * lead);
          const from = this.rock.position.clone();
          this.projectile = { from, to: target, t: 0, dur: 1.15, decal: g.fx.telegraph(target, 2.4, 1.15) };
          g.audio.play('whoosh', { at: this.pos, pitch: 0.5 });
        }
        break;
      case 'throw':
        if (at(0.6)) this.recover(0.8);
        break;
      // ---- charge ----
      case 'chargeWind':
        this.vel.multiplyScalar(0.7); this.turnTo(toP, dt, 4);
        if (Math.random() < 0.4) g.particles.burst('dust', this.pos, 2, { speed: 3 });
        if (at(0.85)) { this.setState('charge'); this.struck = false; this.chargeDir = this.facing; }
        break;
      case 'charge': {
        const sp = 15;
        this.facing = this.chargeDir;
        this.vel.set(Math.sin(this.facing) * sp, 0, Math.cos(this.facing) * sp);
        this.anim.params.speed = 9;
        if (Math.random() < 0.5) g.particles.burst('dust', this.pos, 2, { speed: 2 });
        if (!this.struck && d < 2.6) {
          this.struck = true;
          g.combat.enemyStrike(this, { range: 2.8, arc: 140, dmg: 30, knock: 16, unblockable: false, heavy: true });
        }
        const ahead = g.world.hitsObstacle(this.pos.x + Math.sin(this.facing) * 1.6, this.pos.z + Math.cos(this.facing) * 1.6, 0.6);
        if (ahead || this.stateT > 1.5) {
          this.vel.set(0, 0, 0);
          if (ahead && !ahead.wall) {
            g.camera.shake(0.9); g.audio.play('impact', { at: this.pos, vol: 1.4 }); g.particles.burst('dust', this.pos, 30, { speed: 5 });
            g.hud.floatText(this.pos, 'Stunned!', 'stagger', 5);
            this.setState('stunned'); this.anim.play('dazed', 0.2);
          } else this.recover(1.0);
        }
        break;
      }
      case 'stunned':
        this.vel.multiplyScalar(0.8);
        if (this.stateT > 2.6) { this.setState('engage'); this.cool = 0.5; }
        break;
      case 'recover':
        this.vel.multiplyScalar(0.8);
        if (this.stateT > this.recoverT) { this.setState('engage'); this.cool = [0, 1.3, 0.9, 0.55][this.phase] * (0.8 + Math.random() * 0.4); }
        break;
      case 'stagger':
        this.vel.multiplyScalar(0.85);
        if (this.stateT > 2.6) { this.poise = this.def.poise; this.setState('engage'); }
        break;
      case 'defeat':
        this.vel.set(0, 0, 0);
        break;
    }
  }

  isInterruptible() { return ['engage', 'recover', 'stagger', 'stunned'].includes(this.state); }

  phaseShift(p) {
    const g = this.game;
    this.phase = p;
    this.speedMul = p === 2 ? 1.12 : 1.3;
    this.setState('phase'); this.phaseBlast = false;
    this.anim.play('roar', 0.2, { restart: true });
    g.audio.play('roar', { at: this.pos, vol: 1.3, pitch: p === 3 ? 0.85 : 1 });
    this.iris.material.color.set(p === 3 ? 0xff2010 : 0xff6a20);
    this.eyeLight.color.set(p === 3 ? 0xff2010 : 0xff6a20);
    g.hud.toast(p === 2 ? 'Argeon grows furious' : 'Argeon calls the dead!', 'boss');
    g.renderer.flash = 0.4;
  }

  chooseAttack(d) {
    const r = Math.random(), p = this.phase;
    const sm = this.speedMul;
    if (d < 3.8 && r < 0.35) { this.setState('stompWind'); this.anim.play('stompWind', 0.15, { restart: true, speed: sm }); this.game.hud.telegraph(this, 'heavy'); return; }
    if (d < 6.5) {
      if (r < 0.6) { this.setState('sweepWind'); this.anim.play('sweepWind', 0.15, { restart: true, speed: sm }); this.game.hud.telegraph(this, 'normal'); this.game.audio.play('grunt', { at: this.pos, low: true }); }
      else this.startSmash();
      return;
    }
    if (p >= 2 && r < 0.45) { this.setState('throwWind'); this.anim.play('throwWind', 0.15, { restart: true, speed: sm }); return; }
    if (p >= 2 && r < 0.8) { this.setState('chargeWind'); this.anim.play('roar', 0.15, { restart: true, speed: 1.4 }); this.game.audio.play('roar', { at: this.pos, vol: 0.7, pitch: 1.2 }); this.game.hud.telegraph(this, 'heavy'); return; }
    if (d < 10) this.startSmash();
    else this.cool = 0.3; // keep closing distance
  }

  startSmash() {
    this.setState('smashWind');
    this.anim.play('slamWind', 0.15, { restart: true, speed: this.speedMul });
    const c = new THREE.Vector3(this.pos.x + Math.sin(this.facing) * 4.3, 0, this.pos.z + Math.cos(this.facing) * 4.3);
    this.decal = this.game.fx.telegraph(c, 2.6, 0.9 / this.speedMul + 0.15);
    this.game.hud.telegraph(this, 'heavy');
    this.game.audio.play('grunt', { at: this.pos, low: true, vol: 0.9 });
  }

  recover(t) { this.setState('recover'); this.recoverT = t; this.anim.play('recover', 0.2, { restart: true, speed: 0.6 }); this.setGlow(0); }

  updateProjectile(dt) {
    const pr = this.projectile; if (!pr) return;
    const g = this.game;
    pr.t += dt;
    const u = Math.min(pr.t / pr.dur, 1);
    this.rock.visible = true;
    this.rock.position.lerpVectors(pr.from, pr.to, u);
    this.rock.position.y = pr.from.y * (1 - u) + Math.sin(u * Math.PI) * 6;
    this.rock.rotation.x += dt * 6; this.rock.rotation.z += dt * 4;
    if (u >= 1) {
      this.projectile = null; this.rock.visible = false;
      g.combat.areaVsPlayer(pr.to, 2.4, 24, { knock: 9, attacker: this });
      g.particles.burst('dust', pr.to, 20, { speed: 5 }); g.particles.burst('clay', tmp.copy(pr.to).setY(0.5), 20, { speed: 6, color: [0.5, 0.46, 0.4] });
      g.camera.shake(0.45); g.audio.play('impact', { at: pr.to });
    }
  }

  updateShock(dt) {
    const s = this.shock; if (!s) return;
    s.r += dt * 10;
    if (!s.hit) {
      const r = this.game.combat.areaVsPlayer(s.c, s.r, 12, { knock: 6, ring: 0.55, attacker: this, groundOnly: true });
      if (r !== 'miss') s.hit = true;
    }
    if (s.r > 11) this.shock = null;
  }

  takeHit(h) {
    if (!this.alive || ['dormant', 'intro', 'defeat'].includes(this.state)) return 'immune';
    const mult = this.state === 'stunned' || this.state === 'stagger' ? 1.5 : 1;
    this.damage(h.dmg * mult, h.dir);
    if (!this.alive) return 'killed';
    if (h.burn) this.burnT = 3;
    this.knock.addScaledVector(h.dir, h.knock * 0.05);
    this.poise -= h.dmg * (h.heavy ? 1.6 : 0.8);
    if (this.poise <= 0 && this.isInterruptible() && this.state !== 'stunned') {
      this.setState('stagger'); this.anim.play('dazed', 0.2);
      this.game.hud.floatText(this.pos, 'Staggered', 'stagger', 5);
      this.game.audio.play('roar', { at: this.pos, vol: 0.5, pitch: 1.5 });
      return 'stagger';
    }
    return 'hit';
  }
  parried() { /* the cyclops is too massive to be parried */ }

  die() {
    if (!this.alive) return;
    const g = this.game;
    this.alive = false; this.dead = true;
    this.setGlow(0);
    this.projectile = null; this.rock.visible = false; this.shock = null;
    this.setState('defeat');
    this.anim.play('kneel', 0.3, { restart: true, speed: 0.7 });
    g.audio.play('roar', { at: this.pos, vol: 1.2, pitch: 0.7 });
    g.onBossDefeated(this);
  }

  updateDead(dt) {
    this.removeT += dt;
    if (this.removeT > 1.8 && this.anim.curName !== 'death') { this.anim.play('death', 0.4, { restart: true, speed: 0.7 }); }
    if (this.removeT > 3.4 && !this.thud) { this.thud = true; this.game.camera.shake(0.8); this.game.audio.play('impact', { at: this.pos, vol: 1.5, pitch: 0.6 }); this.game.particles.ring('dust', this.pos, 3, 40); }
    this.eyeLight.intensity = Math.max(0, this.eyeLight.intensity - dt * 2);
    this.anim.update(dt);
    if (this.removeT > 7) { this.obj.position.y = -(this.removeT - 7) * 0.6; }
    if (this.removeT > 12) { this.obj.visible = false; this.removed = true; }
  }

  animate(dt) {
    const a = this.anim, S = this.state, hs = Math.hypot(this.vel.x, this.vel.z);
    if (S === 'engage' || S === 'charge') {
      if (hs > 0.3) { a.play('loco', 0.25); a.params.speed = S === 'charge' ? 9 : hs * 1.6; a.params.fwd = 1; a.params.side = 0; a.params.phase += dt * hs / 4.2 * Math.PI * 2; }
      else a.play('idle', 0.3);
    }
    a.update(dt);
    if (this.stateT < 0.05 && S === 'engage' && hs > 0.3) this.lastStep = 0;
    // heavy footsteps
    if (hs > 0.5) {
      const ph = a.params.phase;
      if (Math.floor(ph / Math.PI) !== Math.floor((this.lastPh ?? ph) / Math.PI)) { this.game.audio.play('impact', { at: this.pos, vol: 0.35, pitch: 1.4 }); this.game.camera.shake(0.06); }
      this.lastPh = ph;
    }
  }
}
