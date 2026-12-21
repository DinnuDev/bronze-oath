import * as THREE from 'three';
import { Emitter } from '../world/LightPool.js';
import { Enemy } from './Enemy.js';
import { ENEMIES, BOSSES, BOSS_TUNING as T } from '../config/gameConfig.js';
import { buildGuardian } from '../characters/Models.js';
import { Animator } from '../characters/Rig.js';
import { enemyClips } from '../characters/Anims.js';

// Argeon, the Stone-Eyed: a three-phase cyclops.
// Phase 1: club sweep, overhead smash (with a jumpable shockwave), stomp.
// Phase 2 (60%): adds boulder throws and a charge that stuns him if he hits a column.
// Phase 3 (30%): enraged, faster chains, summons bone warriors once.
const tmp = new THREE.Vector3();

export class Boss extends Enemy {
  constructor(game, kind = 'cyclops') {
    // bypass the regular builder
    super(game, 'raider');
    this.obj.remove(this.model.sk.root);
    this.type = 'cyclops';
    const B = this.boss = BOSSES[kind];
    this.kind = kind; this.def = { ...ENEMIES.cyclops, ...B, title: B.title };
    const m = buildGuardian(B.body);
    this.model = m;
    this.anim = new Animator(m.sk, enemyClips('cyclops'));
    this.anim.overlay = null;
    this.anim.params.leg = m.sk.leg * m.scale; // strides match the size of the body
    this.obj.add(m.sk.root);
    this.obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.radius = 1.4;
    this.height = 5;
    const w = m.weapon.userData.material; w.emissiveMap = null; w.emissive.set(0xff3300); w.emissiveIntensity = 0; this.glowMats = [w];
    this.iris = { material: { color: m.mesh.material.emissive } };
    // boulder projectile
    const src = game.assets.rocks.rockC[0], rg = src.geometry.clone(); rg.computeBoundingSphere(); { const c = rg.boundingSphere; rg.translate(-c.center.x, -c.center.y, -c.center.z); rg.scale(0.95 / c.radius, 0.95 / c.radius, 0.95 / c.radius); }
    const rock = new THREE.Mesh(rg, game.assets.mat.rockC);
    rock.castShadow = true; rock.visible = false;
    game.scene.add(rock);
    this.rock = rock;
    this.eyeLight = new Emitter(0xff6020, 0, 9, 2);
    m.sk.bones.head.add(this.eyeLight); this.eyeLight.position.set(m.eye[0], m.eye[1], m.eye[2] + 0.4);
  }

  spawn(pos, opts = {}) {
    super.spawn(pos, opts);
    this.openUntil = 0; this.lastOpen = -99; this.returned = null;
    this.phase = 1;
    this.summoned = false;
    this.setState('dormant');
    this.anim.play('kneel', 0, { restart: true });
    this.anim.update(2);
    this.cool = 1.2;
    this.rock.visible = false;
    this.projectile = null;
    this.shock = null;
    this.iris.material.color.set(this.boss.glow || 0xffa040); this.eyeLight.color.set(this.boss.glow || 0xff6020);
    this.eyeLight.intensity = 0;
    this.speedMul = this.boss.pace || 1;
    return this;
  }

  wake() { this.setState('intro'); this.anim.play('roar', 0.5, { restart: true, speed: 1.0 }); this.game.audio.play('roar', { at: this.pos, vol: 1.2 }); this.eyeLight.intensity = 1.4; this.game.after?.(3.8, () => this.alive && this.game.hud.hint('Roll through his blows at the last moment to open him up. Lure his charge into a column to stun him.')); }

  think(dt) {
    const g = this.game, pl = this.player, d = this.distToPlayer(), toP = this.angleToPlayer();
    const sm = this.speedMul;
    this.updateProjectile(dt); this.updateReturn(dt);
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
        if (this.stateT > 1.6 && g.state !== 'cine') this.setState('engage');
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
        if (!pl.alive) { this.brake(dt, 0.8); break; }
        this.turnTo(toP, dt, 2.2 * sm);
        const sp = this.def.speed * sm;
        if (d > 4.2) this.steer(toP, sp); else { this.brake(dt, 0.85); }
        if (this.cool <= 0) this.chooseAttack(d);
        break;
      }
      // ---- sweep ----
      case 'sweepWind':
        this.brake(dt, 0.8); this.turnTo(toP, dt, 2.5 * sm);
        this.setGlow(1 + Math.sin(this.stateT * 25) * 0.7);
        if (at(0.85)) { this.setState('sweep'); this.struck = false; g.audio.play('swing', { at: this.pos, heavy: true, pitch: 0.6 }); }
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
        this.brake(dt, 0.8);
        const u = this.stateT * sm / 0.9;
        if (u < 0.55) this.turnTo(toP, dt, 3 * sm);
        this.impact = tmp.set(this.pos.x + Math.sin(this.facing) * 4.3, 0, this.pos.z + Math.cos(this.facing) * 4.3).clone();
        if (this.decal) this.decal.m.position.set(this.impact.x, 0.06, this.impact.z);
        this.setGlow(1.4 + Math.sin(this.stateT * 30));
        if (at(0.9)) { this.setState('smash'); this.struck = false; }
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
        this.brake(dt, 0.7);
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
        this.brake(dt, 0.8); this.turnTo(toP, dt, 3);
        this.rock.visible = true;
        this.model.sk.bones.handR.getWorldPosition(this.rock.position);
        if (at(0.8)) {
          this.setState('throw');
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
        this.brake(dt, 0.7); this.turnTo(toP, dt, 4);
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
        this.brake(dt, 0.8);
        if (this.stateT > 4.2) { this.setState('engage'); this.cool = 0.8; }
        break;
      case 'recover':
        this.brake(dt, 0.8);
        if (this.stateT > this.recoverT) { this.setState('engage'); this.cool = [0, 1.3, 0.9, 0.55][this.phase] * (0.8 + Math.random() * 0.4); }
        break;
      case 'stagger':
        this.brake(dt, 0.85);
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
    this.speedMul = (p === 2 ? 1.12 : 1.3) * (this.boss.pace ? 1.04 : 1);
    this.setState('phase'); this.phaseBlast = false;
    g.level.dropHealth(this.pos, 'bossPhase'); // a chance to recover before he gets worse
    this.anim.play('roar', 0.2, { restart: true, speed: 1.3 });
    g.audio.play('roar', { at: this.pos, vol: 1.3, pitch: p === 3 ? 0.85 : 1 });
    this.iris.material.color.set(p === 3 ? this.boss.rage || 0xff2010 : this.boss.glow || 0xff6a20);
    this.eyeLight.color.set(p === 3 ? this.boss.rage || 0xff2010 : this.boss.glow || 0xff6a20);
    g.hud.toast(p === 2 ? this.boss.p2 : this.boss.p3, 'boss');
    if (p === 2) g.hud.hint('He throws boulders now. Hold your shield toward one as it lands to send it back at him.');
    g.renderer.flash = 0.4;
  }

  chooseAttack(d) {
    const r = Math.random(), p = this.phase, B = this.boss, early = B.early || [];
    const sm = this.speedMul, wSweep = 0.25 * (B.sweep || 1), wSmash = 0.4 * (B.smash || 1), sweepTo = 0.35 + 0.65 * wSweep / (wSweep + wSmash);
    if (d < 3.8 && r < 0.35) { this.setState('stompWind'); this.anim.play('stompWind', 0.15, { restart: true, speed: sm }); this.game.hud.telegraph(this, 'heavy'); return; }
    if (d < 6.5) {
      if (r < sweepTo) { this.setState('sweepWind'); this.anim.play('hvyA', 0.2, { restart: true, speed: sm, warp: [[0, 0], [0.85, 0.35], [1.01, 0.47], [1.35, 0.73]] }); this.game.hud.telegraph(this, 'normal'); this.game.audio.play('grunt', { at: this.pos, low: true }); }
      else this.startSmash();
      return;
    }
    const far = Math.random() * (1 + (B.charge || 1));
    if ((p >= 2 || early.includes('throw')) && far < 1 && r < 0.8) { this.setState('throwWind'); this.anim.play('throw', 0.2, { restart: true, speed: sm, warp: [[0, 0], [0.8, 0.3], [0.92, 0.4], [1.8, 1.33]] }); return; }
    if ((p >= 2 || early.includes('charge')) && r < 0.8) { this.setState('chargeWind'); this.anim.play('roar', 0.15, { restart: true, speed: 1.4 }); this.game.audio.play('roar', { at: this.pos, vol: 0.7, pitch: 1.2 }); this.game.hud.telegraph(this, 'heavy'); return; }
    if (d < 10) this.startSmash();
    else this.cool = 0.3; // keep closing distance
  }

  startSmash() {
    this.setState('smashWind');
    this.anim.play('chop', 0.2, { restart: true, speed: this.speedMul, warp: [[0, 0], [0.9, 0.37], [1.08, 0.5], [2.1, 1.4]] });
    const c = new THREE.Vector3(this.pos.x + Math.sin(this.facing) * 4.3, 0, this.pos.z + Math.cos(this.facing) * 4.3);
    this.decal = this.game.fx.telegraph(c, 2.6, 0.9 / this.speedMul + 0.15);
    this.game.hud.telegraph(this, 'heavy');
    this.game.audio.play('grunt', { at: this.pos, low: true, vol: 0.9 });
  }

  recover(t) { this.setState('recover'); this.recoverT = t; this.setGlow(0); }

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
      this.projectile = null;
      // a raised shield sends the boulder home
      const pl = g.player, dx = pr.from.x - pl.pos.x, dz = pr.from.z - pl.pos.z, l = Math.hypot(dx, dz) || 1;
      const facing = (Math.sin(pl.facing) * dx + Math.cos(pl.facing) * dz) / l > 0.3;
      if (pl.alive && pl.state === 'block' && facing && Math.hypot(pl.pos.x - pr.to.x, pl.pos.z - pr.to.z) < 3.2) { this.returnRock(); return; }
      this.rock.visible = false;
      g.combat.areaVsPlayer(pr.to, 2.4, 24, { knock: 9, attacker: this });
      g.particles.burst('dust', pr.to, 20, { speed: 5 }); g.particles.burst('clay', tmp.copy(pr.to).setY(0.5), 20, { speed: 6, color: [0.5, 0.46, 0.4] });
      g.camera.shake(0.45); g.audio.play('impact', { at: pr.to });
    }
  }

  /** the boulder, blocked, flies back and drops him to one knee */
  returnRock() {
    const g = this.game, from = g.player.pos.clone().setY(1.4);
    g.audio.play('parry', { at: from, vol: 1.2 }); g.camera.shake(0.4); g.hud.floatText(g.player.pos, 'Returned!', 'parry', 2); g.slowmo(0.4, 0.4);
    g.particles.burst('spark', from, 30, { speed: 8 }); g.player.addWrath(15);
    this.returned = { from, t: 0, dur: 0.45 };
  }
  updateReturn(dt) {
    const r = this.returned; if (!r) return;
    const g = this.game; r.t += dt; const u = Math.min(r.t / r.dur, 1);
    tmp.set(this.pos.x, this.pos.y + this.height * 0.65, this.pos.z);
    this.rock.position.lerpVectors(r.from, tmp, u); this.rock.position.y += Math.sin(u * Math.PI) * 2; this.rock.rotation.x -= dt * 10;
    if (u >= 1) {
      this.returned = null; this.rock.visible = false;
      g.particles.burst('clay', tmp, 30, { speed: 7, color: [0.5, 0.46, 0.4] }); g.audio.play('impact', { at: this.pos, vol: 1.4 }); g.camera.shake(0.7);
      if (this.alive) {
        this.damage(Math.min(70, Math.max(1, this.hp - 1)), new THREE.Vector3(0, 0, 1), false, true);
        if (this.alive) { this.setGlow(0); this.setState('stunned'); this.anim.play('dazed', 0.2); g.hud.floatText(this.pos, 'Stunned!', 'stagger', 5); g.level.dropHealth?.(this.pos, 'bossStagger'); }
      }
    }
  }
  /** a perfect evade opens him up for a moment */
  openUp() {
    const g = this.game; if (!this.alive || g.time - this.lastOpen < T.evadeCd) return false;
    this.lastOpen = g.time; this.openUntil = g.time + T.openT; return true;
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
    const mult = this.state === 'stunned' || this.state === 'stagger' ? 1.6 : this.game.time < this.openUntil ? T.exposed : 1;
    // every phase gets its moment: damage cannot skip past a phase he has not entered yet
    const floor = this.phase < 2 ? 0.55 : this.phase < 3 ? 0.25 : 0;
    this.damage(Math.max(1, Math.min(h.dmg * mult, this.hp - this.maxHp * floor)), h.dir, false, h.heavy);
    if (!this.alive) return 'killed';
    if (h.burn) this.burnT = 3;
    this.knock.addScaledVector(h.dir, h.knock * 0.05);
    this.poise -= h.dmg * (h.heavy ? 1.6 : 0.8);
    if (this.poise <= 0 && this.isInterruptible() && this.state !== 'stunned') {
      this.setState('stagger'); this.anim.play('dazed', 0.2);
      this.game.hud.floatText(this.pos, 'Staggered', 'stagger', 5);
      this.game.level.dropHealth(this.pos, 'bossStagger');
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
    const a = this.anim, S = this.state, hs = Math.hypot(this.vel.x, this.vel.z), p = a.params;
    if (S === 'engage' || S === 'charge') {
      if (hs > 0.3) {
        a.play('loco', 0.3); p.speed = hs; p.fwd = 1; p.side = 0;
        if (a.cur.advance(p, dt, p.leg)) { this.game.audio.play('impact', { at: this.pos, vol: S === 'charge' ? 0.5 : 0.28, pitch: 0.7 }); this.game.camera.shake(S === 'charge' ? 0.22 : 0.1); this.game.particles.burst('dust', this.pos, 4, { speed: 1.5 }); }
      } else a.play('idle', 0.35);
    } else if ((S === 'recover' || S === 'intro') && a.done) a.play('idle', 0.4);
    a.update(dt);
  }
}
