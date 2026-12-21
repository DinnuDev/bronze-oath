import * as THREE from 'three';
import { PLAYER, ATTACKS, DODGES, WEAPONS, WEAPON_ORDER, BOSS_TUNING } from '../config/gameConfig.js';
import { buildHero, buildWeapon } from '../characters/Models.js';
import { Cape } from '../characters/Cape.js';
import { Animator } from '../characters/Rig.js';
import { heroClips } from '../characters/Anims.js';
import { WeaponTrail } from '../effects/VisualEffects.js';
import { angleDiff } from '../camera/CameraController.js';

// The hero: a state-machine controller driving the skinned rig.
// States: loco, block, attack, dodge, air, land, hurt, down, special, finisher, switch, interact, dead, victory, cine

const tmpV = new THREE.Vector3();

export class Player {
  constructor(game) {
    this.game = game;
    const m = buildHero();
    this.model = m;
    this.anim = new Animator(m.sk, heroClips());
    this.anim.overlay = this.anim.clips.guard;
    this.obj = new THREE.Group();
    this.obj.add(m.sk.root);
    this.cape = new Cape(game.scene, m.sk.bones, game.assets.mat.crimson);
    this.pos = this.obj.position;
    this.vel = new THREE.Vector3();
    this.knock = new THREE.Vector3();
    this.facing = 0;
    this.radius = PLAYER.radius;
    this.height = 1.85;
    this.trail = new WeaponTrail(game.scene, 0xffe1a8);
    this.weapons = {};
    this.reset();
  }

  reset() {
    this.state = 'loco'; this.stateT = 0;
    this.alive = true;
    this.vel.set(0, 0, 0); this.knock.set(0, 0, 0);
    this.grounded = true; this.groundY = 0;
    this.iframes = 0; this.dodgeCd = 0; this.dodgeChain = 0;
    this.combo = 0; this.buffer = null; this.bufferT = 0;
    this.blockT = 0; this.blockW = 0;
    this.hitSet = new Set();
    this.speed = 0;
    this.trailOn = false;
    this.hitLag = 0; this.interactTarget = null; this.atkPhase = 'swing'; this.invuln = false; this.setLock(null);
    this.anim.play('idle', 0, { restart: true });
    this.cape.reset();
    this.armor = false;
  }

  applyStats(save) {
    const u = save.upgrades;
    this.maxHp = PLAYER.maxHp + u.vigor * 20;
    this.mightMul = 1 + u.might * 0.1;
    this.defense = Math.min(0.5, u.aegis * 0.08);
    this.wrathLvl = u.wrath;
    this.abilities = new Set(save.abilities);
    this.weaponLevels = save.weapons.levels;
    this.owned = WEAPON_ORDER.filter((w) => save.weapons.owned.includes(w));
    if (this.hp === undefined || this.hp > this.maxHp) this.hp = this.maxHp;
    this.wrath = this.wrath ?? 0;
    this.setWeapon(save.weapons.equipped && this.owned.includes(save.weapons.equipped) ? save.weapons.equipped : 'sword');
  }

  setWeapon(id) {
    this.weaponId = id;
    this.weapon = WEAPONS[id];
    const mount = this.model.weaponMount;
    for (const c of [...mount.children]) mount.remove(c);
    if (!this.weapons[id]) this.weapons[id] = buildWeapon(id);
    const w = this.weapons[id];
    mount.add(w);
    this.weaponObj = w;
    this.trail.setColor(this.weapon.trail);
    this.game.hud?.setWeapon(this.weapon, this.weaponLevels?.[id] ?? 0);
  }

  get weaponDmg() {
    const lvl = this.weaponLevels?.[this.weaponId] ?? 0;
    return this.weapon.dmg * (1 + lvl * 0.12) * this.mightMul;
  }

  setState(s) { this.state = s; this.stateT = 0; }

  // ----------------------------------------------------------------- update
  update(dt, input) {
    const g = this.game;
    if (this.state !== 'throw' && !this.weaponObj.visible) { this.weaponObj.visible = true; g.javelins.held.visible = false; }
    // weight on impact: only the attacker's own swing drags for a few frames, the world keeps moving
    if (this.hitLag > 0) { this.hitLag -= dt; dt *= 0.3; }
    // invulnerability belongs to these moves alone; anything that interrupts them also ends it
    if (!['dodge', 'special', 'finisher', 'down'].includes(this.state)) this.invuln = false;
    this.stateT += dt;
    this.iframes = Math.max(0, this.iframes - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.bufferT = Math.max(0, this.bufferT - dt);
    if (this.bufferT <= 0) this.buffer = null;
    const ax = input.axis;
    const b = g.camera.basis();
    let mx = b.rx * ax.x + b.fx * ax.y, mz = b.rz * ax.x + b.fz * ax.y;
    const mag = ax.mag;
    if (mag > 0.01) { mx /= mag; mz /= mag; }
    this.moveDir = { x: mx, z: mz, mag };

    if (this.alive && g.inputEnabled) {
      // buffer combat inputs (allows queuing during animations)
      if (input.touchHeld.has('attack') && !this.buffer && this.state === 'attack') { this.buffer = 'attack'; this.bufferT = 0.1; } // keep a thumb down to keep swinging
      for (const a of ['attack', 'heavy', 'dodge', 'jump', 'special', 'javelin']) if (input.pressed(a)) { this.buffer = a; this.bufferT = PLAYER.inputBuffer; }
      // target: tap locks on, tap again moves to the next enemy, hold lets go
      const jav = g.javelins;
      if (input.pressed('lock')) {
        this.lockHeld = 0;
        if (!this.lockTarget) this.setLock(jav.target || this.pickTarget(14, 2.6));
        else if (jav.cycle(1) === this.lockTarget && jav.candidates().length < 2) this.setLock(null);
      }
      if (input.down('lock')) { this.lockHeld = (this.lockHeld || 0) + dt; if (this.lockHeld > 0.45 && this.lockTarget) { this.setLock(null); jav.choiceT = 0; g.hud.toast('Target released'); } }
      if (input.pressed('targetPrev')) jav.cycle(-1); if (input.pressed('targetNext')) jav.cycle(1);
    }
    if (this.lockTarget && (!this.lockTarget.alive || Math.hypot(this.lockTarget.pos.x - this.pos.x, this.lockTarget.pos.z - this.pos.z) > (this.lockTarget.fixed ? 44 : 25))) this.setLock(this.alive ? this.pickTarget(10, 3.2, this.lockTarget) : null);
    const want = (a) => { if (this.buffer === a) { this.buffer = null; return true; } return false; };
    const blockHeld = this.alive && g.inputEnabled && input.down('block');
    const S = this.state;

    // gravity & ground
    const ground = g.world.groundAt(this.pos.x, this.pos.z, this.pos.y);
    this.groundY = ground;

    switch (S) {
      case 'loco': case 'block': {
        const blocking = blockHeld;
        if (blocking && S !== 'block') { this.setState('block'); this.blockT = 0; }
        if (!blocking && S === 'block') this.setState('loco');
        this.blockT += dt;
        const sprint = input.down('sprint') && !blocking && mag > 0.5;
        const lock = this.lockTarget, face = blocking ? lock || g.enemies.nearest(this.pos, 7) : sprint ? null : lock;
        const sp = blocking ? PLAYER.guardSpeed * Math.min(1, mag * 1.2) : mag < 0.55 ? PLAYER.walkSpeed * (mag / 0.55) : sprint ? PLAYER.sprintSpeed : face ? PLAYER.strafeSpeed : PLAYER.runSpeed;
        if (face) {
          this.turnTo(Math.atan2(face.pos.x - this.pos.x, face.pos.z - this.pos.z), dt, 10);
          this.drive(mag > 0.05 ? mx * sp : 0, mag > 0.05 ? mz * sp : 0, dt);
        } else if (mag > 0.05) {
          const want2 = Math.atan2(mx, mz), off = Math.abs(angleDiff(this.facing, want2));
          this.turnTo(want2, dt, (sprint && this.speed > 5 ? PLAYER.sprintTurnRate : PLAYER.turnRate) * (off > 2 ? 1.35 : 1));
          // momentum follows the body: speed dips through sharp turns instead of skating sideways
          const k = sp * (off > 0.6 ? Math.max(0.35, 1 - (off - 0.6) * 0.45) : 1), bl = Math.min(1, off / 1.2) * 0.55;
          const dx = mx * (1 - bl) + Math.sin(this.facing) * bl, dz = mz * (1 - bl) + Math.cos(this.facing) * bl, l = Math.hypot(dx, dz) || 1;
          this.drive(dx / l * k, dz / l * k, dt);
        } else this.drive(0, 0, dt);

        if (!this.grounded) { this.setState('air'); break; }
        if (!g.inputEnabled) break;
        // actions
        if (blocking && want('attack') && this.abilities.has('bash')) { this.startAttack('bash'); break; }
        if (this.buffer === 'dodge' && this.dodgeCd <= 0) { this.buffer = null; this.startDodge(); break; }
        if (want('jump')) { this.jump(); break; }
        if (want('special')) { if (this.wrath >= PLAYER.wrathMax) { this.startSpecial(); break; } else g.hud.flashWrath(); }
        if (blocking) break;
        if (want('attack')) { if (!this.tryFinisher()) this.startAttack(this.weapon.combo[0], 0); break; }
        if (want('heavy')) { this.startAttack('heavy'); break; }
        if (want('javelin')) { if (g.javelins.ammo > 0) { this.startThrow(); break; } g.hud.denyJavelin(); }
        if (input.pressed('weaponNext')) { this.cycleWeapon(); break; }
        if (input.pressed('interact')) { if (g.level?.tryInteract(this)) break; }
        break;
      }
      case 'attack': this.updateAttack(dt, input, want, blockHeld); break;
      case 'dodge': this.updateDodge(dt, want); break;
      case 'air': {
        const k = 1 - Math.exp(-6 * dt);
        if (mag > 0.05) { const as = Math.max(PLAYER.runSpeed * 0.85, this.airSpeed || 0); this.vel.x += (mx * as - this.vel.x) * k * 0.6; this.vel.z += (mz * as - this.vel.z) * k * 0.6; this.turnTo(Math.atan2(mx, mz), dt, 6); }
        if (this.grounded && this.stateT > 0.05) { this.setState('land'); this.landHard = mag < 0.2; if (this.landHard) this.anim.play('land', 0.08, { restart: true, from: 0.1, speed: 1.5 }); g.audio.play('step', { at: this.pos, vol: 1.4 }); g.particles.burst('dust', this.pos, 8, { speed: 2 }); }
        break;
      }
      case 'land':
        // keep running through a landing; only a standing drop plants the feet
        if (this.landHard) this.brake(dt, 0.8);
        if (this.stateT > (this.landHard ? 0.3 : 0.05) || (mag > 0.3 && this.stateT > 0.1)) this.setState('loco');
        else if (want('attack')) this.startAttack(this.weapon.combo[0], 0);
        else if (want('dodge')) this.startDodge();
        break;
      case 'hurt':
        this.brake(dt, 0.85);
        if (this.stateT > 0.34 || (this.stateT > 0.2 && this.buffer === 'dodge')) this.setState('loco');
        break;
      case 'down':
        this.brake(dt, 0.9); this.invuln = this.stateT > 0.3;
        if (this.stateT > 0.75 && !this.rising) { this.rising = true; this.anim.play('getup', 0.12, { restart: true, speed: 1.9 }); }
        if (this.stateT > 1.4) { this.rising = false; this.invuln = false; this.iframes = 0.4; this.setState('loco'); }
        break;
      case 'throw': this.updateThrow(dt); break;
      case 'special': this.updateSpecial(dt); break;
      case 'finisher': this.updateFinisher(dt); break;
      case 'switch':
        this.brake(dt, 0.8);
        if (this.stateT > 0.22 && !this.switched) { this.switched = true; this.setWeapon(this.pendingWeapon); g.audio.play('clang', { vol: 0.25, pitch: 1.5 }); }
        if (this.stateT > 0.45) this.setState('loco');
        break;
      case 'interact':
        this.vel.set(0, this.vel.y, 0);
        if (this.stateT > 0.3 && this.interactTarget) { const t = this.interactTarget; this.interactTarget = null; g.level.doInteract(t); }
        if (this.stateT > 0.6) this.setState('loco');
        break;
      case 'dead':
        this.brake(dt, 0.9);
        if (this.stateT > 2.4 && !this.deathReported) { this.deathReported = true; g.onPlayerDeath(); }
        break;
      case 'victory': case 'cine':
        if (S === 'cine' && this.cineWalk) { this.vel.x = Math.sin(this.facing) * this.cineWalk; this.vel.z = Math.cos(this.facing) * this.cineWalk; } else this.brake(dt, 0.85);
        break;
    }

    // physics
    this.vel.y += PLAYER.gravity * dt;
    this.knock.multiplyScalar(Math.exp(-dt * 7));
    this.pos.x += (this.vel.x + this.knock.x) * dt;
    this.pos.z += (this.vel.z + this.knock.z) * dt;
    this.pos.y += this.vel.y * dt;
    g.world.resolve(this.pos, this.radius);
    const gy = g.world.groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (this.pos.y <= gy) { this.pos.y = gy; if (this.vel.y < 0) this.vel.y = 0; this.grounded = true; }
    else this.grounded = this.pos.y - gy < 0.05 && this.vel.y <= 0;
    if (this.pos.y < gy + 0.06 && gy > 0 && this.vel.y <= 0) { this.pos.y = gy; this.grounded = true; }
    if (!this.grounded && (S === 'loco' || S === 'block') && this.pos.y - gy > 0.3) this.setState('air');

    this.obj.rotation.y = this.facing;
    this.animate(dt);
  }

  turnTo(target, dt, rate) {
    const d = angleDiff(this.facing, target);
    const step = rate * dt;
    this.facing += Math.abs(d) < step ? d : Math.sign(d) * step;
    this.turnRate = d;
  }

  /** accelerate the ground velocity toward a target at a fixed rate (crisp starts and stops) */
  drive(tx, tz, dt) {
    const dx = tx - this.vel.x, dz = tz - this.vel.z, d = Math.hypot(dx, dz);
    const faster = tx * tx + tz * tz > this.vel.x ** 2 + this.vel.z ** 2, step = (faster ? PLAYER.accel : PLAYER.decel) * dt;
    if (d <= step) { this.vel.x = tx; this.vel.z = tz; } else { this.vel.x += dx / d * step; this.vel.z += dz / d * step; }
  }
  /** frame-rate independent friction: k is the speed kept per 1/60 s */
  brake(dt, k) { const f = Math.pow(k, dt * 60); this.vel.x *= f; this.vel.z *= f; }

  // ----------------------------------------------------------------- targeting
  pickTarget(range, cone, exclude = null) {
    const md = this.moveDir, pref = md && md.mag > 0.25 ? Math.atan2(md.x, md.z) : this.facing;
    let best = null, bs = Infinity;
    for (const e of this.game.enemies.list) {
      if (!e.alive || e.ghost || e.spawning || e === exclude || e.state === 'dormant' || e.pos.y > this.pos.y + 2.4) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz) - e.radius;
      if (d > range) continue;
      const a = Math.abs(angleDiff(pref, Math.atan2(dx, dz)));
      if (a > cone && d > 1.2) continue;
      const score = d + a * 2.2 - (e.finishable ? 2 : 0);
      if (score < bs) { bs = score; best = e; }
    }
    return best;
  }
  setLock(e) {
    if (this.lockTarget && this.lockTarget !== e) this.game.hud?.unlock(this.lockTarget);
    this.lockTarget = e || null;
    if (e) this.game.hud.marker(e, 'lock');
  }

  // ----------------------------------------------------------------- attacks
  startAttack(name, comboIndex = -1) {
    const g = this.game, a = ATTACKS[name], md = this.moveDir;
    this.attackName = name; this.atk = a; this.combo = comboIndex;
    this.setState('attack'); this.atkPhase = 'swing';
    this.hitSet.clear(); this.swung = false; this.hitLanded = false; this.armor = false;
    this.atkSpeed = name === 'heavy' ? 1.1 : name === 'bash' ? 1 : this.weapon.speed;
    this.atkFrom = a.from || 0;
    // pick who this swing is for: the locked enemy, else whoever the stick (or body) points at
    const reach = a.reach + this.weapon.range;
    this.aimTarget = this.lockTarget && this.lockTarget.alive ? this.lockTarget : this.pickTarget(reach, 1.5);
    if (this.aimTarget && Math.hypot(this.aimTarget.pos.x - this.pos.x, this.aimTarget.pos.z - this.pos.z) - this.aimTarget.radius > reach + 1) this.aimTarget = null;
    this.atkYaw = this.aimTarget ? Math.atan2(this.aimTarget.pos.x - this.pos.x, this.aimTarget.pos.z - this.pos.z) : md.mag > 0.2 ? Math.atan2(md.x, md.z) : this.facing;
    this.stepLeft = a.step * (md.mag > 0.2 || comboIndex > 0 ? 1 : 0.5);
    this.anim.play(a.clip, comboIndex > 0 ? 0.07 : 0.1, { restart: true, speed: this.atkSpeed, from: this.atkFrom });
    if (name === 'heavy' || a.finish) g.audio.play('grunt', { at: this.pos, vol: name === 'heavy' ? 0.5 : 0.3, pitch: 1.2 });
  }

  updateAttack(dt, input, want, blockHeld) {
    const g = this.game, a = this.atk, md = this.moveDir, t = this.atkFrom + this.stateT * this.atkSpeed;
    if (this.atkPhase === 'rec') return this.updateRecovery(dt, t, blockHeld);
    const heavy = this.attackName === 'heavy', bash = this.attackName === 'bash';
    // ---- steer and step in during the wind-up; commit once the blade is moving
    const tgt = this.aimTarget;
    if (t < a.hit[0]) {
      if (tgt && tgt.alive) this.atkYaw = Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z);
      else if (md.mag > 0.3) this.atkYaw = Math.atan2(md.x, md.z);
      this.turnTo(this.atkYaw, dt, 20);
    }
    const contact = (a.hit[0] + a.hit[1]) / 2, left = (contact - t) / this.atkSpeed;
    if (left > 0.001) {
      // arrive at striking distance exactly as the blow lands
      let gap = this.stepLeft;
      if (tgt && tgt.alive) gap = THREE.MathUtils.clamp(Math.hypot(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z) - tgt.radius - (this.weapon.range * 0.52 + 0.1), -0.4, a.reach);
      const v = THREE.MathUtils.clamp(gap / Math.max(left, dt), -3, 13), k = 1 - Math.exp(-dt * 22);
      this.vel.x += (Math.sin(this.atkYaw) * v - this.vel.x) * k; this.vel.z += (Math.cos(this.atkYaw) * v - this.vel.z) * k;
      this.stepLeft = Math.max(0, this.stepLeft - Math.max(0, v) * dt);
    } else this.brake(dt, 0.78);
    this.armor = !!(a.armor && t >= a.armor[0] && t <= a.armor[1]);
    // ---- active frames
    const active = t >= a.hit[0] && t <= a.hit[1];
    this.trailOn = t >= a.hit[0] - 0.05 && t <= a.hit[1] + 0.03 && !bash;
    if (active) {
      if (!this.swung) { this.swung = true; g.audio.play('swing', { at: this.pos, heavy: heavy || this.weaponId === 'kopis' || a.finish }); }
      const mult = heavy ? 2.4 : bash ? 0.5 : this.weapon.mult[this.combo] ?? 1;
      const n = g.combat.playerSwing(this, {
        dmg: this.weaponDmg * mult, range: bash ? 1.7 : this.weapon.range * (heavy ? 1.1 : 1), arc: a.arc ?? (bash ? 100 : heavy ? 150 : this.weapon.arc),
        knock: a.knock ?? 1.6, heavy: heavy || bash, launch: heavy || (a.finish && this.combo === this.weapon.combo.length - 1), burn: this.weapon.burn, bash,
      }, this.hitSet);
      if (n > 0 && !this.hitLanded) {
        this.hitLanded = true;
        this.hitLag = heavy ? 0.085 : a.finish ? 0.07 : 0.04;
        g.camera.shake(heavy ? 0.42 : a.finish ? 0.3 : 0.14);
      }
    }
    // ---- follow-ups
    const last = this.combo >= this.weapon.combo.length - 1, after = t > a.hit[1];
    if (t >= a.chain) {
      if (this.buffer === 'attack') {
        this.buffer = null;
        if (this.tryFinisher()) return;
        if (this.combo >= 0 && !last) return this.startAttack(this.weapon.combo[this.combo + 1], this.combo + 1);
        return this.startAttack(this.weapon.combo[0], 0);
      }
      if (this.buffer === 'heavy' && !heavy) { this.buffer = null; return this.startAttack('heavy'); }
    }
    // dodging is allowed until the swing commits and again as soon as it has landed
    if (this.buffer === 'dodge' && this.dodgeCd <= 0 && (after || t < this.atkFrom + (a.hit[0] - this.atkFrom) * 0.6)) { this.buffer = null; return this.startDodge(); }
    if (blockHeld && after && t > a.hit[1] + 0.08) { this.trailOn = false; this.setState('block'); this.blockT = 0.5; return; }
    if (after && a.free && t >= a.free) {
      if (this.buffer === 'jump') { this.buffer = null; this.trailOn = false; return this.jump(); }
      if (md.mag > 0.3) { this.trailOn = false; return this.setState('loco'); }
    }
    if (t >= a.dur) {
      this.trailOn = false;
      if (a.rec) { this.atkPhase = 'rec'; this.recT = 0; this.anim.play(a.rec, 0.06, { restart: true, speed: 1.15 }); } else this.setState('loco');
    }
  }

  /** follow-through back to guard. Anything the player asks for interrupts it, so control never feels stuck. */
  updateRecovery(dt, t, blockHeld) {
    this.recT += dt; this.brake(dt, 0.8);
    const b = this.buffer;
    if (b === 'attack') { this.buffer = null; if (this.tryFinisher()) return; const n = this.combo >= 0 && this.combo < this.weapon.combo.length - 1 && this.recT < 0.45 ? this.combo + 1 : 0; return this.startAttack(this.weapon.combo[n], n); }
    if (b === 'heavy') { this.buffer = null; return this.startAttack('heavy'); }
    if (b === 'dodge' && this.dodgeCd <= 0) { this.buffer = null; return this.startDodge(); }
    if (b === 'jump') { this.buffer = null; return this.jump(); }
    if (blockHeld) { this.setState('block'); this.blockT = 0; return; }
    if ((this.moveDir.mag > 0.25 && this.recT > 0.06) || this.anim.done || this.recT > 0.8) this.setState('loco');
  }

  // ----------------------------------------------------------------- evades
  startDodge() {
    const g = this.game, md = this.moveDir;
    const chain = this.abilities.has('rush') && this.lastDodgeEnd !== undefined && g.time - this.lastDodgeEnd < 0.3 && this.dodgeChain < 1;
    this.dodgeChain = chain ? this.dodgeChain + 1 : 0;
    // close to an enemy, sideways input hops round them while still facing in; otherwise roll where you steer
    const foe = this.lockTarget || g.enemies.nearest(this.pos, 4.5);
    let kind = 'roll', dir = this.facing;
    if (md.mag <= 0.2) { kind = 'back'; dir = (foe ? Math.atan2(foe.pos.x - this.pos.x, foe.pos.z - this.pos.z) : this.facing) + Math.PI; }
    else {
      dir = Math.atan2(md.x, md.z);
      if (foe && !(this.speed > 6)) {
        const rel = angleDiff(Math.atan2(foe.pos.x - this.pos.x, foe.pos.z - this.pos.z), dir);
        if (Math.abs(rel) > 0.85 && Math.abs(rel) < 2.25) kind = rel > 0 ? 'left' : 'right';
      }
    }
    const d = this.dodge = DODGES[kind];
    this.dodgeDir = dir;
    if (kind === 'roll') this.facing = dir; else if (foe) this.facing = Math.atan2(foe.pos.x - this.pos.x, foe.pos.z - this.pos.z);
    this.trailOn = false;
    this.setState('dodge');
    this.anim.play(d.clip, 0.06, { restart: true, speed: d.speed, from: d.from });
    g.audio.play('whoosh', { at: this.pos });
    g.particles.burst('dust', this.pos, 6, { speed: 2 });
  }

  updateDodge(dt, want) {
    const d = this.dodge, u = Math.min(this.stateT / d.time, 1);
    // burst out, coast in: the integral of this curve is exactly d.dist
    const v = d.dist / d.time * 1.62 * Math.pow(1 - u, 0.62);
    this.vel.x = Math.sin(this.dodgeDir) * v; this.vel.z = Math.cos(this.dodgeDir) * v;
    const ext = this.abilities.has('rush') ? 0.08 : 0;
    this.invuln = this.stateT >= d.iframes[0] && this.stateT <= d.iframes[1] + ext;
    const finish = () => { this.invuln = false; this.lastDodgeEnd = this.game.time; this.dodgeCd = PLAYER.dodgeCooldown; };
    if (u > 0.72 && this.buffer === 'attack') { this.buffer = null; finish(); return this.startAttack(this.weapon.combo[0], 0); }
    if (u >= 1) {
      finish(); this.setState('loco');
      if (this.moveDir.mag < 0.2) { this.vel.x *= 0.3; this.vel.z *= 0.3; }
      if (this.buffer === 'dodge' && this.abilities.has('rush')) { this.buffer = null; this.startDodge(); }
    }
  }

  jump() {
    this.vel.y = PLAYER.jumpVel;
    this.grounded = false;
    this.pos.y += 0.02;
    this.airSpeed = Math.hypot(this.vel.x, this.vel.z);
    this.setState('air');
    this.anim.play('jump', 0.07, { restart: true, from: 0.1, speed: 1.2 });
    this.game.audio.play('whoosh', { at: this.pos, vol: 0.4, pitch: 1.4 });
  }

  startThrow() {
    const t = this.throwAt = this.game.javelins.pick();
    this.setState('throw'); this.thrown = false; this.trailOn = false;
    if (t) this.facing = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    this.anim.play('throw', 0.07, { restart: true, from: 0.1, speed: 1.7 });
    this.weaponObj.visible = false;
  }
  updateThrow(dt) {
    const g = this.game, h = g.javelins.held, t = this.throwAt;
    this.brake(dt, 0.84);
    if (t?.alive) this.turnTo(Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z), dt, 16);
    if (!this.thrown) {
      this.model.sk.bones.handR.getWorldPosition(h.position); h.visible = true;
      if (t?.alive) g.javelins.aimAt(t, tmpV); else tmpV.set(h.position.x + Math.sin(this.facing), h.position.y, h.position.z + Math.cos(this.facing));
      h.lookAt(tmpV);
      if (this.stateT > 0.17) { this.thrown = true; h.visible = false; g.javelins.launch(h.position, t?.alive ? t : null); }
    } else if (this.stateT > 0.3 && (this.buffer === 'dodge' || this.buffer === 'javelin' || this.moveDir.mag > 0.3)) this.setState('loco');
    if (this.stateT > 0.55) this.setState('loco');
  }

  startSpecial() {
    const g = this.game;
    this.wrath = 0; g.hud.setWrath(0, PLAYER.wrathMax);
    this.setState('special'); this.slammed = false;
    this.anim.play('upper', 0.08, { restart: true, speed: 0.95 }); this.pounding = false;
    this.vel.set(0, 0, 0);
    g.audio.play('roar', { at: this.pos, vol: 0.35, pitch: 2.2 });
    g.particles.burst('wrath', this.pos, 30, { speed: 4 });
    this.aimTarget = this.lockTarget || this.pickTarget(7, 1.8);
    if (this.aimTarget) this.facing = Math.atan2(this.aimTarget.pos.x - this.pos.x, this.aimTarget.pos.z - this.pos.z);
  }

  updateSpecial(dt) {
    const g = this.game, u = this.stateT / 1.3;
    this.invuln = true;
    if (u > 0.18 && u < 0.24 && this.vel.y <= 0 && this.grounded) { this.vel.y = 7.5; this.grounded = false; }
    if (u < 0.55) { this.vel.x = Math.sin(this.facing) * 3; this.vel.z = Math.cos(this.facing) * 3; }
    else { this.vel.x = 0; this.vel.z = 0; }
    if (u > 0.42 && u < 0.55) this.vel.y = Math.min(this.vel.y, -14);
    if (u > 0.31 && !this.pounding) { this.pounding = true; this.anim.play('pound', 0.1, { restart: true }); }
    this.trailOn = u > 0.4 && u < 0.6;
    if (!this.slammed && u >= 0.55) {
      this.slammed = true;
      const dmg = 70 * (1 + this.wrathLvl * 0.25) * this.mightMul;
      const c = tmpV.set(this.pos.x + Math.sin(this.facing) * 1.2, 0, this.pos.z + Math.cos(this.facing) * 1.2);
      g.combat.playerArea(c, 5.8, dmg, 12);
      g.fx.shockwave(c, 8, 0.7, 0xff8a30); g.fx.shockwave(c, 5, 0.45, 0xffe0a0);
      g.particles.ring('wrath', c, 1, 40); g.particles.ring('dust', c, 1.5, 30); g.particles.burst('ember', c, 40, { speed: 8 });
      g.camera.shake(0.9); g.hitstop(0.14); g.renderer.flash = 0.0;
      g.audio.play('special', { at: c });
      g.renderer.bloom.strength = 1.6;
    }
    if (u >= 1) { this.invuln = false; this.setState('loco'); }
  }

  tryFinisher() {
    const g = this.game;
    for (const e of g.enemies.list) {
      if (!e.alive || !e.finishable) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < 2.6 + e.radius) {
        this.facing = Math.atan2(dx, dz);
        this.finTarget = e; e.beginExecution(this);
        this.setState('finisher'); this.finDone = false;
        this.anim.play('hvyD', 0.08, { restart: true, from: 0.1, speed: 0.82 });
        g.camera.shake(0.1);
        g.slowmo(0.6, 0.4);
        return true;
      }
    }
    return false;
  }

  updateFinisher(dt) {
    const g = this.game, e = this.finTarget, t = this.stateT;
    this.invuln = true;
    if (e && t < 0.5) {
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      const want = e.radius + 0.9;
      const sp = (d - want) * 6;
      this.vel.x = (dx / d) * sp; this.vel.z = (dz / d) * sp;
    } else { this.vel.x = 0; this.vel.z = 0; }
    this.trailOn = t > 0.42 && t < 0.66;
    if (!this.finDone && t >= 0.6) {
      this.finDone = true;
      if (e) e.executed();
      g.hitstop(0.16); g.camera.shake(0.6);
      g.audio.play('hit', { at: this.pos, heavy: true });
      g.particles.burst('gold', e ? e.pos.clone().setY(1) : this.pos, 30, { speed: 7 });
      this.addWrath(20);
    }
    if (t >= 1.1) { this.invuln = false; this.setState('loco'); }
  }

  cycleWeapon(to) {
    if (this.owned.length < 2 && !to) return;
    const i = this.owned.indexOf(this.weaponId);
    const next = to || this.owned[(i + 1) % this.owned.length];
    if (next === this.weaponId) return;
    this.pendingWeapon = next; this.switched = false;
    this.setState('switch');
    this.anim.play('draw', 0.1, { restart: true, speed: 2.1 });
    this.game.save.data.weapons.equipped = next;
  }

  beginInteract(target) {
    this.interactTarget = target;
    this.setState('interact');
    this.anim.play('interact', 0.12, { restart: true, speed: 2.2 });
  }

  addWrath(n) {
    const before = this.wrath;
    this.wrath = Math.min(PLAYER.wrathMax, this.wrath + n * (1 + this.wrathLvl * 0.15));
    this.game.hud.setWrath(this.wrath, PLAYER.wrathMax);
    if (before < PLAYER.wrathMax && this.wrath >= PLAYER.wrathMax) { this.game.hud.toast('Wrath is ready — press Q / ✦', 'wrath'); this.game.audio.play('laurel', { vol: 0.5 }); }
  }

  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); this.game.hud.setHp(this.hp, this.maxHp); }

  // ----------------------------------------------------------------- damage
  receiveHit({ dmg, dir, attacker, unblockable, knock = 3, heavy = false }) {
    const g = this.game;
    if (!this.alive || this.state === 'victory' || this.state === 'cine') return 'miss';
    const boss = g.boss && g.boss.alive && g.camera.focus === g.boss ? g.boss : null;
    const fromBoss = boss && (!attacker || attacker === boss || attacker.titan === boss);
    if (this.invuln || this.iframes > 0) {
      if (this.state === 'dodge') {
        // perfect evade: rolling through a giant's blow opens it up for a few seconds
        if (fromBoss && this.iframes <= 0 && (boss.opening ? boss.opening() : boss.openUp?.())) {
          g.slowmo(0.3, 0.45); g.camera.shake(0.2); g.audio.play('parry', { at: this.pos, pitch: 1.3, vol: 0.8 });
          g.hud.floatText(this.pos, 'Perfect evade!', 'parry'); g.hud.toast('Opening! Strike now', 'laurel'); this.addWrath(20);
        } else g.hud.floatText(this.pos, 'Evaded', 'evade');
      }
      return 'evaded';
    }
    if (fromBoss) dmg *= BOSS_TUNING.dmgMul;
    const fx = Math.sin(this.facing), fz = Math.cos(this.facing);
    const facingAttacker = -(dir.x * fx + dir.z * fz) > 0.2;
    if (this.state === 'block' && facingAttacker && !unblockable) {
      if (this.abilities.has('parry') && this.blockT < PLAYER.parryWindow && attacker && attacker.parried) {
        attacker.parried(this);
        g.audio.play('parry', { at: this.pos });
        g.particles.burst('spark', this.pos.clone().setY(1.3).addScaledVector(dir, -0.5), 30, { speed: 8 });
        g.slowmo(0.5, 0.3); g.camera.shake(0.25);
        g.hud.floatText(this.pos, 'Perfect guard!', 'parry');
        this.addWrath(15);
        return 'parried';
      }
      const chip = dmg * (1 - PLAYER.blockReduction - this.defense * 0.5) * (heavy ? 1.6 : 1);
      this.hp -= Math.max(0, chip);
      this.knock.addScaledVector(dir, knock * 0.6);
      this.flinchFrom(dir, heavy ? 8 : 5);
      g.audio.play('clang', { at: this.pos });
      g.particles.burst('spark', this.pos.clone().setY(1.25).addScaledVector(dir, -0.55), 16, { speed: 6 });
      g.camera.shake(0.12);
      g.hud.setHp(this.hp, this.maxHp);
      this.addWrath(2);
      if (this.hp <= 0) this.die();
      return 'blocked';
    }
    const real = dmg * (1 - this.defense);
    this.hp -= real;
    g.hud.setHp(this.hp, this.maxHp);
    g.hud.floatText(this.pos, Math.round(real), 'hurt');
    g.hud.hurt(dir, real);
    g.renderer.flash = Math.min(1, 0.4 + real / 40);
    g.camera.shake(0.25 + real / 80);
    g.audio.play('hurt', { at: this.pos, pitch: 1.1 });
    g.particles.burst('ichor', this.pos.clone().setY(1.2), 8, { speed: 3, dir });
    this.addWrath(PLAYER.wrathOnHurt);
    this.knock.addScaledVector(dir, knock);
    this.iframes = PLAYER.hurtIFrames;
    if (this.hp <= 0) { this.die(); return 'killed'; }
    this.flinchFrom(dir, 7);
    if (this.state !== 'special' && this.state !== 'finisher' && (!this.armor || knock >= 9)) {
      this.trailOn = false;
      if (knock >= 9) { // swept off your feet by something huge
        this.facing = Math.atan2(-dir.x, -dir.z); this.setState('down'); this.rising = false;
        this.anim.play('knock', 0.05, { restart: true, speed: 1.15 }); g.hitstop(0.1);
      } else { this.setState('hurt'); this.anim.play('hitA', 0.05, { restart: true, speed: 1.5 }); }
    }
    return 'hit';
  }

  flinchFrom(dir, amount) { const fx = Math.sin(this.facing), fz = Math.cos(this.facing); this.anim.flinch(dir.x * fz - dir.z * fx, dir.x * fx + dir.z * fz, amount); }

  die() {
    if (!this.alive) return;
    this.alive = false; this.hp = 0;
    this.game.hud.setHp(0, this.maxHp);
    this.deathReported = false;
    this.setState('dead'); this.trailOn = false;
    this.anim.play('deathA', 0.1, { restart: true, speed: 1.1 });
    this.game.slowmo(0.35, 1.2);
    this.game.audio.play('defeat');
  }

  victory() { this.setState('victory'); this.trailOn = false; this.anim.play('cheer', 0.25, { restart: true }); }

  // ----------------------------------------------------------------- animation
  animate(dt) {
    const S = this.state, a = this.anim, p = a.params;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    const acc = (hs - this.speed) / Math.max(dt, 0.001);
    this.speed = hs;
    if (S === 'loco' || S === 'block' || S === 'cine' || (S === 'land' && !this.landHard)) {
      const fade = this.stateT < 0.3 ? 0.2 : 0.16, sm = Math.min(1, dt * 11);
      if (hs > 0.2) {
        a.play('loco', fade);
        const fx = Math.sin(this.facing), fz = Math.cos(this.facing);
        p.fwd += ((this.vel.x * fx + this.vel.z * fz) / hs - p.fwd) * sm; p.side += ((this.vel.x * fz - this.vel.z * fx) / hs - p.side) * sm;
        p.speed = hs;
        p.lean += (THREE.MathUtils.clamp(-(this.turnRate || 0) * 0.8, -0.45, 0.45) * Math.min(hs / 5, 1) - p.lean) * Math.min(1, dt * 7);
        p.pitch += (THREE.MathUtils.clamp(acc * 0.006, -0.14, 0.14) - p.pitch) * Math.min(1, dt * 9);
        if (a.cur.advance?.(p, dt, p.leg)) { this.game.audio.play('step', { at: this.pos, vol: 0.4 + hs * 0.09 }); if (hs > 4) this.game.particles.burst('dust', this.pos, hs > 6 ? 2 : 1, { speed: 0.8 }); }
      } else a.play(this.game.enemies.anyEngaged() || this.stateT < 4 ? 'idle' : 'idleCalm', 0.28);
    } else if (S === 'air' && a.curName === 'jump' && (a.done || this.vel.y < -1)) a.play('air', 0.25);
    else if (S === 'air' && a.curName !== 'jump') a.play('air', 0.2);
    // shield arm: raised on block, carried ready at other times
    const ready = S === 'block' ? 1 : (S === 'loco' || S === 'land') && hs < 5.6 && a.curName !== 'idleCalm' ? 0.55 : 0;
    this.blockW += (ready - this.blockW) * Math.min(1, dt * (S === 'block' ? 22 : 10));
    a.overlayW = this.blockW;
    a.update(dt);
    this.obj.updateMatrixWorld(true);
    this.cape.ground = this.groundY || 0;
    this.cape.update(dt, this.game.time);
    this.trail.update(dt, this.weaponObj.userData.base, this.weaponObj.userData.tip, this.trailOn);
  }
}
