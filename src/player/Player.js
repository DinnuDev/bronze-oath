import * as THREE from 'three';
import { PLAYER, ATTACKS, WEAPONS, WEAPON_ORDER } from '../config/gameConfig.js';
import { buildHero, buildWeapon, updateCape } from '../characters/Models.js';
import { Animator } from '../characters/Rig.js';
import { heroClips } from '../characters/Anims.js';
import { WeaponTrail } from '../effects/VisualEffects.js';
import { angleDiff } from '../camera/CameraController.js';

// The hero: a state-machine controller driving the procedural rig.
// States: loco, block, attack, heavy, bash, dodge, air, land, hurt, special, finisher, switch, interact, dead, victory, cine

const tmpV = new THREE.Vector3();

export class Player {
  constructor(game) {
    this.game = game;
    const m = buildHero();
    this.model = m;
    this.anim = new Animator(m.sk, heroClips());
    this.anim.overlay = this.anim.clips.blockOverlay;
    this.obj = new THREE.Group();
    this.rollPivot = new THREE.Group(); this.rollPivot.position.y = 0.55;
    m.sk.root.position.y = -0.55;
    this.rollPivot.add(m.sk.root); this.obj.add(this.rollPivot);
    this.obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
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
    this.rollPivot.rotation.set(0, 0, 0);
    this.anim.play('idle', 0);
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
    w.traverse((o) => { if (o.isMesh) o.castShadow = true; });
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
      for (const a of ['attack', 'heavy', 'dodge', 'jump', 'special']) if (input.pressed(a)) { this.buffer = a; this.bufferT = 0.32; }
    }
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
        const sprint = input.down('sprint') && !blocking;
        const sp = blocking ? 2.0 : mag < 0.6 ? PLAYER.walkSpeed * (mag / 0.6) : sprint ? PLAYER.sprintSpeed : PLAYER.runSpeed;
        const tx = mx * sp * (mag > 0.05 ? 1 : 0), tz = mz * sp * (mag > 0.05 ? 1 : 0);
        const k = 1 - Math.exp(-PLAYER.accel * dt / 4);
        this.vel.x += (tx - this.vel.x) * k; this.vel.z += (tz - this.vel.z) * k;
        if (blocking) {
          // face the nearest threat (or keep facing) while strafing behind the shield
          const t = g.enemies.nearest(this.pos, 8);
          if (t) this.turnTo(Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z), dt, 10);
        } else if (mag > 0.05) this.turnTo(Math.atan2(mx, mz), dt, PLAYER.turnRate);

        if (!this.grounded) { this.setState('air'); break; }
        if (!g.inputEnabled) break;
        // actions
        if (blocking && want('attack') && this.abilities.has('bash')) { this.startAttack('bash'); break; }
        if (want('dodge') && this.dodgeCd <= 0) { this.startDodge(); break; }
        if (want('jump')) { this.jump(); break; }
        if (want('special')) { if (this.wrath >= PLAYER.wrathMax) { this.startSpecial(); break; } else g.hud.flashWrath(); }
        if (blocking) break;
        if (want('attack')) { if (!this.tryFinisher()) this.startAttack(this.weapon.combo[0], 0); break; }
        if (want('heavy')) { this.startAttack('heavy'); break; }
        if (input.pressed('weaponNext')) { this.cycleWeapon(); break; }
        if (input.pressed('interact')) { if (g.level?.tryInteract(this)) break; }
        break;
      }
      case 'attack': this.updateAttack(dt, input, want, blockHeld); break;
      case 'dodge': this.updateDodge(dt, want); break;
      case 'air': {
        const k = 1 - Math.exp(-6 * dt);
        if (mag > 0.05) { this.vel.x += (mx * PLAYER.runSpeed * 0.85 - this.vel.x) * k; this.vel.z += (mz * PLAYER.runSpeed * 0.85 - this.vel.z) * k; this.turnTo(Math.atan2(mx, mz), dt, 8); }
        if (this.grounded && this.stateT > 0.05) { this.setState('land'); this.anim.play('land', 0.06, { restart: true }); g.audio.play('step', { at: this.pos, vol: 1.4 }); g.particles.burst('dust', this.pos, 6, { speed: 2 }); }
        break;
      }
      case 'land':
        this.vel.x *= 0.8; this.vel.z *= 0.8;
        if (this.stateT > 0.18) this.setState('loco');
        else if (want('attack')) this.startAttack(this.weapon.combo[0], 0);
        else if (want('dodge')) this.startDodge();
        break;
      case 'hurt':
        this.vel.x *= 0.85; this.vel.z *= 0.85;
        if (this.stateT > 0.38) this.setState('loco');
        break;
      case 'special': this.updateSpecial(dt); break;
      case 'finisher': this.updateFinisher(dt); break;
      case 'switch':
        this.vel.multiplyScalar(0.8);
        if (this.stateT > 0.22 && !this.switched) { this.switched = true; this.setWeapon(this.pendingWeapon); g.audio.play('clang', { vol: 0.25, pitch: 1.5 }); }
        if (this.stateT > 0.45) this.setState('loco');
        break;
      case 'interact':
        this.vel.set(0, this.vel.y, 0);
        if (this.stateT > 0.3 && this.interactTarget) { const t = this.interactTarget; this.interactTarget = null; g.level.doInteract(t); }
        if (this.stateT > 0.6) this.setState('loco');
        break;
      case 'dead':
        this.vel.x *= 0.9; this.vel.z *= 0.9;
        if (this.stateT > 2.4 && !this.deathReported) { this.deathReported = true; g.onPlayerDeath(); }
        break;
      case 'victory': case 'cine':
        this.vel.x *= 0.85; this.vel.z *= 0.85;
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

  // ----------------------------------------------------------------- actions
  aimAssist() {
    const md = this.moveDir;
    const pref = md.mag > 0.2 ? Math.atan2(md.x, md.z) : this.facing;
    let best = null, bs = Infinity;
    for (const e of this.game.enemies.list) {
      if (!e.alive || e.spawning) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 5 + e.radius || e.pos.y > this.pos.y + 2.4) continue;
      const a = Math.abs(angleDiff(pref, Math.atan2(dx, dz)));
      if (a > 1.3) continue;
      const score = a * 2.5 + d * 0.4;
      if (score < bs) { bs = score; best = e; }
    }
    if (best) this.facing = Math.atan2(best.pos.x - this.pos.x, best.pos.z - this.pos.z);
    else if (md.mag > 0.2) this.facing = pref;
    this.aimTarget = best;
  }

  startAttack(name, comboIndex = -1) {
    const g = this.game;
    this.aimAssist();
    this.attackName = name;
    this.atk = ATTACKS[name];
    this.combo = comboIndex;
    this.setState('attack');
    this.hitSet.clear();
    this.swung = false; this.hitLanded = false;
    const spd = name === 'heavy' || name === 'bash' ? 1 : this.weapon.speed;
    this.atkSpeed = spd;
    this.anim.play(name, 0.08, { restart: true, speed: spd });
    this.vel.x *= 0.3; this.vel.z *= 0.3;
    this.armor = false;
    if (name === 'heavy') g.audio.play('grunt', { at: this.pos, vol: 0.5, pitch: 1.2 });
  }

  updateAttack(dt, input, want, blockHeld) {
    const g = this.game, a = this.atk, t = this.stateT * this.atkSpeed;
    // root motion lunge (stops short of the target)
    const lungeEnd = a.hit[1];
    if (t < lungeEnd) {
      let sp = (a.lunge / lungeEnd) * (t < a.hit[0] ? 1.2 : 0.6);
      const tgt = this.aimTarget;
      if (tgt && tgt.alive && Math.hypot(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z) < tgt.radius + 1.0) sp = 0;
      this.vel.x = Math.sin(this.facing) * sp; this.vel.z = Math.cos(this.facing) * sp;
    } else { this.vel.x *= 0.7; this.vel.z *= 0.7; }
    this.armor = !!(a.armor && t >= a.armor[0] && t <= a.armor[1]);
    // active frames
    const active = t >= a.hit[0] && t <= a.hit[1];
    this.trailOn = t >= a.hit[0] - 0.06 && t <= a.hit[1] + 0.04;
    if (active) {
      if (!this.swung) { this.swung = true; g.audio.play('swing', { at: this.pos, heavy: this.attackName === 'heavy' || this.weaponId === 'kopis' }); }
      const heavy = this.attackName === 'heavy';
      const mult = this.attackName === 'heavy' ? 2.3 : this.attackName === 'bash' ? 0.5 : this.weapon.mult[this.combo] ?? 1;
      const n = g.combat.playerSwing(this, {
        dmg: this.weaponDmg * mult, range: this.attackName === 'bash' ? 1.9 : this.weapon.range * (heavy ? 1.1 : 1),
        arc: this.attackName === 'bash' ? 100 : heavy ? 160 : this.weapon.arc, knock: a.knock ?? 2.2, heavy: heavy || this.attackName === 'bash',
        burn: this.weapon.burn, bash: this.attackName === 'bash',
      }, this.hitSet);
      if (n > 0 && !this.hitLanded) {
        this.hitLanded = true;
        g.hitstop(heavy ? 0.12 : this.combo === this.weapon.combo.length - 1 ? 0.085 : 0.055);
        g.camera.shake(heavy ? 0.45 : 0.18 + (this.combo >= 2 ? 0.1 : 0));
      }
    }
    // combo chaining
    const lastCombo = this.combo >= 0 && this.combo < this.weapon.combo.length - 1;
    const chainAt = Math.max(a.window[0], a.hit[1]);
    if (this.combo >= 0 && t >= chainAt && t <= a.window[1] + 0.05) {
      if (lastCombo && this.buffer === 'attack') { this.buffer = null; this.startAttack(this.weapon.combo[this.combo + 1], this.combo + 1); return; }
      if (this.buffer === 'heavy') { this.buffer = null; this.startAttack('heavy'); return; }
    }
    // cancels after the active frames
    if (t > a.hit[1] + 0.02) {
      if (this.buffer === 'dodge' && this.dodgeCd <= 0) { this.buffer = null; this.startDodge(); return; }
      if (blockHeld && t > a.hit[1] + 0.1) { this.setState('block'); this.blockT = 0.5; return; }
    }
    if (t >= a.dur) {
      this.trailOn = false;
      if (this.buffer === 'attack' && this.combo === this.weapon.combo.length - 1) { this.buffer = null; this.startAttack(this.weapon.combo[0], 0); return; }
      this.setState('loco');
    }
  }

  startDodge() {
    const g = this.game, md = this.moveDir;
    const chain = this.abilities.has('rush') && this.lastDodgeEnd !== undefined && g.time - this.lastDodgeEnd < 0.3 && this.dodgeChain < 1;
    this.dodgeChain = chain ? this.dodgeChain + 1 : 0;
    const dir = md.mag > 0.2 ? Math.atan2(md.x, md.z) : this.facing + Math.PI;
    this.dodgeDir = dir;
    this.facing = md.mag > 0.2 ? dir : this.facing;
    this.dodgeBack = md.mag <= 0.2;
    this.setState('dodge');
    this.anim.play('dodge', 0.05, { restart: true });
    g.audio.play('whoosh', { at: this.pos });
    g.particles.burst('dust', this.pos, 5, { speed: 2 });
    this.trailOn = false;
  }

  updateDodge(dt, want) {
    const u = Math.min(this.stateT / PLAYER.dodgeTime, 1);
    const v = (2 * PLAYER.dodgeDist / PLAYER.dodgeTime) * (1 - u);
    this.vel.x = Math.sin(this.dodgeDir) * v; this.vel.z = Math.cos(this.dodgeDir) * v;
    const ext = this.abilities.has('rush') ? 0.08 : 0;
    this.invuln = this.stateT >= PLAYER.dodgeIFrames[0] && this.stateT <= PLAYER.dodgeIFrames[1] + ext;
    const r = u < 0.08 ? 0 : u > 0.78 ? 1 : (u - 0.08) / 0.7;
    const e = r * r * (3 - 2 * r);
    this.rollPivot.rotation.x = (this.dodgeBack ? -1 : 1) * e * Math.PI * 2;
    if (u >= 1) {
      this.rollPivot.rotation.x = 0; this.invuln = false;
      this.lastDodgeEnd = this.game.time;
      this.dodgeCd = PLAYER.dodgeCooldown;
      this.setState('loco');
      if (want('attack')) this.startAttack(this.weapon.combo[0], 0);
      else if (this.buffer === 'dodge' && this.abilities.has('rush')) { this.buffer = null; this.startDodge(); }
    }
  }

  jump() {
    this.vel.y = PLAYER.jumpVel;
    this.grounded = false;
    this.pos.y += 0.02;
    this.setState('air');
    this.anim.play('jump', 0.08, { restart: true });
    this.game.audio.play('whoosh', { at: this.pos, vol: 0.4, pitch: 1.4 });
  }

  startSpecial() {
    const g = this.game;
    this.wrath = 0; g.hud.setWrath(0, PLAYER.wrathMax);
    this.setState('special'); this.slammed = false;
    this.anim.play('special', 0.06, { restart: true });
    this.vel.set(0, 0, 0);
    g.audio.play('roar', { at: this.pos, vol: 0.35, pitch: 2.2 });
    g.particles.burst('wrath', this.pos, 30, { speed: 4 });
    this.aimAssist();
  }

  updateSpecial(dt) {
    const g = this.game, u = this.stateT / 1.3;
    this.invuln = true;
    if (u > 0.18 && u < 0.24 && this.vel.y <= 0 && this.grounded) { this.vel.y = 7.5; this.grounded = false; }
    if (u < 0.55) { this.vel.x = Math.sin(this.facing) * 3; this.vel.z = Math.cos(this.facing) * 3; }
    else { this.vel.x = 0; this.vel.z = 0; }
    if (u > 0.42 && u < 0.55) this.vel.y = Math.min(this.vel.y, -14);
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
        this.anim.play('finisher', 0.06, { restart: true });
        g.camera.shake(0.1);
        g.slowmo(0.45, 0.6);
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
    this.anim.play('switch', 0.08, { restart: true });
    this.game.save.data.weapons.equipped = next;
  }

  beginInteract(target) {
    this.interactTarget = target;
    this.setState('interact');
    this.anim.play('interact', 0.1, { restart: true });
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
    if (this.invuln || this.iframes > 0) {
      if (this.state === 'dodge') g.hud.floatText(this.pos, 'Evaded', 'evade');
      return 'evaded';
    }
    const fx = Math.sin(this.facing), fz = Math.cos(this.facing);
    const facingAttacker = -(dir.x * fx + dir.z * fz) > 0.2;
    if (this.state === 'block' && facingAttacker && !unblockable) {
      if (this.abilities.has('parry') && this.blockT < PLAYER.parryWindow && attacker && attacker.parried) {
        attacker.parried(this);
        g.audio.play('parry', { at: this.pos });
        g.particles.burst('spark', this.pos.clone().setY(1.3).addScaledVector(dir, -0.5), 30, { speed: 8 });
        g.slowmo(0.3, 0.5); g.camera.shake(0.25);
        g.hud.floatText(this.pos, 'Perfect guard!', 'parry');
        this.addWrath(15);
        return 'parried';
      }
      const chip = dmg * (1 - PLAYER.blockReduction - this.defense * 0.5) * (heavy ? 1.6 : 1);
      this.hp -= Math.max(0, chip);
      this.knock.addScaledVector(dir, knock * 0.6);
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
    g.renderer.flash = Math.min(1, 0.4 + real / 40);
    g.camera.shake(0.25 + real / 80);
    g.audio.play('hurt', { at: this.pos, pitch: 1.1 });
    g.particles.burst('ichor', this.pos.clone().setY(1.2), 8, { speed: 3, dir });
    this.addWrath(PLAYER.wrathOnHurt);
    this.knock.addScaledVector(dir, knock);
    this.iframes = PLAYER.hurtIFrames;
    if (this.hp <= 0) { this.die(); return 'killed'; }
    if (!this.armor && this.state !== 'special' && this.state !== 'finisher') {
      this.facing = Math.atan2(-dir.x, -dir.z);
      this.setState('hurt'); this.trailOn = false; this.rollPivot.rotation.x = 0;
      this.anim.play('hurt', 0.05, { restart: true });
    }
    return 'hit';
  }

  die() {
    if (!this.alive) return;
    this.alive = false; this.hp = 0;
    this.game.hud.setHp(0, this.maxHp);
    this.deathReported = false;
    this.setState('dead'); this.trailOn = false; this.rollPivot.rotation.x = 0;
    this.anim.play('death', 0.1, { restart: true });
    this.game.slowmo(0.35, 1.2);
    this.game.audio.play('defeat');
  }

  victory() { this.setState('victory'); this.trailOn = false; this.anim.play('victory', 0.2, { restart: true }); }

  // ----------------------------------------------------------------- animation
  animate(dt) {
    const S = this.state, a = this.anim, p = a.params;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.speed = hs;
    if (S === 'loco' || S === 'block') {
      if (hs > 0.25) {
        a.play('loco', 0.18);
        // local velocity for strafe/back-pedal leg motion
        const fx = Math.sin(this.facing), fz = Math.cos(this.facing);
        const fwd = (this.vel.x * fx + this.vel.z * fz) / hs, side = (this.vel.x * fz - this.vel.z * fx) / hs;
        p.fwd += (fwd - p.fwd) * Math.min(1, dt * 10); p.side += (side - p.side) * Math.min(1, dt * 10);
        p.speed = hs;
        const before = p.phase;
        p.phase += dt * hs / (2 * (0.72 + hs * 0.055)) * Math.PI * 2;
        if (Math.floor(before / Math.PI) !== Math.floor(p.phase / Math.PI)) this.game.audio.play('step', { at: this.pos, vol: 0.5 + hs * 0.08 });
        p.lean += (THREE.MathUtils.clamp(-(this.turnRate || 0) * 0.6, -0.5, 0.5) * Math.min(hs / 5, 1) - p.lean) * Math.min(1, dt * 6);
      } else {
        a.play('idle', 0.25);
        p.speed = 0;
      }
      this.blockW += ((S === 'block' ? 1 : 0) - this.blockW) * Math.min(1, dt * 18);
    } else {
      this.blockW += (0 - this.blockW) * Math.min(1, dt * 18);
      if (S === 'air' && a.curName !== 'jump' && a.curName !== 'fall') a.play('fall', 0.2);
      if (S === 'air' && a.curName === 'jump' && this.vel.y < 0) a.play('fall', 0.3);
    }
    a.overlayW = this.blockW;
    a.update(dt);
    updateCape(this.model.cape, this.game.time, hs + (S === 'dodge' ? 4 : 0), this.grounded ? 0 : Math.max(-this.vel.y, 0) * 0.1);
    this.trail.update(dt, this.weaponObj.userData.base, this.weaponObj.userData.tip, this.trailOn);
  }
}
