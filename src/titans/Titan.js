import * as THREE from 'three';
import { TitanBody } from './TitanBody.js';
import { Emitter } from '../world/LightPool.js';
import { BOSS_TUNING as T } from '../config/gameConfig.js';

// A giant as the rest of the game sees it: one boss with a health bar, plus a few `Limb`s that can be struck.
// Each fight is written as scripts (generators): `yield seconds` waits, `yield () => test` waits for something.

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (u) => u * u * (3 - 2 * u), v = new THREE.Vector3();

/** something on the giant that a sword or javelin can hit. Closed limbs are ignored by targeting. */
export class Limb {
  constructor(titan, name, { radius = 1.8, height = 3, air = false, hp = 0 } = {}) {
    Object.assign(this, { titan, type: 'limb', radius, height, hp, maxHp: hp || 1, air, alive: true, ghost: true, removed: false, state: 'engage', facing: 0, fixed: true });
    this.def = { name, boss: true, flying: air, reward: 0 }; this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.knock = new THREE.Vector3(); this.obj = new THREE.Object3D(); this.poise = 1; this.poolKey = 'none';
  }
  open(v = true) { this.ghost = !v; if (!v && this.titan.game.player.lockTarget === this) this.titan.game.player.setLock(null); }
  takeHit(h) { if (this.ghost) return 'immune'; return this.titan.hitLimb(this, h); }
  shotDown(dmg, dir) { return this.takeHit({ dmg, dir, javelin: true }); }
  update() { } damage() { } executed() { } parried() { } releaseToken() { } alertNow() { }
}

export class Titan {
  constructor(game, def) {
    this.game = game; this.def = { boss: true, reward: 0, ...def }; this.type = 'titan'; this.giant = true; this.ghost = true; this.poolKey = 'titan:' + def.kind; this.fixed = true;
    this.obj = new THREE.Group(); this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.knock = new THREE.Vector3(); this.height = 12; this.radius = 3; this.limbs = []; this.scripts = []; this.tweens = [];
    const char = game.assets.titans[def.kind];
    if (char && !char.parts) { this.body = new TitanBody(game, char, def.body); this.obj.add(this.body.obj); }
    this.eyeLight = new Emitter(def.glow, 0, 40, 1.4); this.obj.add(this.eyeLight);
    this.build?.();
  }
  get player() { return this.game.player; }
  damage() { }
  limb(name, o) { const l = new Limb(this, name, o); this.limbs.push(l); return l; }

  spawn(pos, opts = {}) {
    this.home = V(pos.x, 0, pos.z); this.A = opts.arena; this.pos.copy(this.home); this.obj.position.set(0, 0, 0);
    this.hp = this.maxHp = this.def.hp; this.alive = true; this.dead = false; this.hidden = false; this.removed = false; this.spawning = 0; this.state = 'dormant'; this.stateT = 0; this.phase = 1; this.executing = false; this.finishable = false; this.facing = 0; this.hasToken = false; this.round = 0;
    this.scripts.length = 0; this.tweens.length = 0; this.obj.visible = true;
    for (const l of this.limbs) { l.ghost = true; l.alive = true; l.removed = false; l.hp = l.maxHp; l.broken = false; this.game.enemies.list.push(l); }
    if (this.body) { this.body.heat = 0; this.body.headW = 0; this.body.pitch = 0; this.body.lookW = 0; this.body.tilt.position.set(0, 0, 0); for (const s of ['L', 'R']) { this.body.arms[s].w = this.body.arms[s].wGoal = 0; } }
    this.eyeLight.intensity = 0; this.openUntil = 0; this.lastOpen = -99; this.glanceT = 0; this.rest();
    return this;
  }
  rest() { }
  setState(s) { this.state = s; this.stateT = 0; }
  wake() { this.setState('intro'); this.game.audio.play('roar', { vol: 1.4, pitch: this.def.voice || 0.6 }); this.eyeLight.intensity = 14; this.rise?.(); }
  alertNow() { } releaseToken() { } parried() { } takeHit() { return 'immune'; }
  updateDead() { }

  // ------------------------------------------------------------- scripting
  run(gen) { this.scripts.push({ gen, wait: 0, until: null }); return gen; }
  stop() { this.scripts.length = 0; this.tweens.length = 0; }
  /** move numbers or vectors over time: tween(0.6, (u) => ...) */
  tween(dur, fn, e = ease) { this.tweens.push({ t: 0, dur, fn, e }); return dur; }
  to(vec, target, dur, e) { const f = vec.clone(), g = target.clone(); return this.tween(dur, (u) => vec.lerpVectors(f, g, u), e); }
  num(o, k, target, dur) { const f = o[k]; return this.tween(dur, (u) => { o[k] = f + (target - f) * u; }); }

  update(dt) {
    dt *= T.pace; // giants move a little slower than life: longer warnings, longer openings
    this.stateT += dt; const g = this.game;
    for (let i = this.tweens.length - 1; i >= 0; i--) { const w = this.tweens[i]; w.t += dt; const u = Math.min(1, w.t / w.dur); w.fn(w.e(u)); if (u >= 1) this.tweens.splice(i, 1); }
    for (let i = this.scripts.length - 1; i >= 0; i--) {
      const s = this.scripts[i]; if (!s) continue;
      if (s.until) { if (!s.until()) continue; s.until = null; } else if ((s.wait -= dt) > 0) continue;
      const r = s.gen.next(); if (r.done) { const k = this.scripts.indexOf(s); if (k >= 0) this.scripts.splice(k, 1); } else if (typeof r.value === 'function') s.until = r.value; else s.wait = r.value || 0;
    }
    if (this.state === 'intro' && this.stateT > 1.2 && g.state !== 'cine') { this.setState('engage'); this.begin(); }
    this.live?.(dt);
    for (const l of this.limbs) if (!l.ghost && this.alive && Math.random() < 0.6) g.particles.burst('gold', v.set(l.pos.x + (Math.random() - 0.5) * l.radius * 2.2, l.pos.y + Math.random() * l.height * 0.8, l.pos.z + (Math.random() - 0.5) * l.radius * 2.2), 1, { speed: 1.5, size: 0.16 });
    if (this.body) { this.body.update(dt, g.time); v.copy(this.body.head); this.eyeLight.position.copy(v).add(V(0, -this.body.scale * 0.05, this.body.scale * 0.42)); }
    this.pose?.(dt);
  }
  begin() { this.run(this.fight()); }
  *fight() { }

  // ------------------------------------------------------------- damage
  hitLimb(l, h) {
    const g = this.game, n = Math.max(1, h.dmg * (l.mul || 1));
    g.hud.floatText(l.pos, Math.round(n), h.heavy ? 'crit' : 'dmg', Math.min(l.height, 3)); g.hud.combo(n);
    v.copy(l.pos); v.y += Math.min(l.height * 0.5, 1.6) + (l.air ? 0 : 0); g.particles.burst('spark', v, 12, { speed: 7, dir: h.dir }); g.particles.burst(this.def.bleed || 'dust', v, 6, { speed: 4, size: 0.4 });
    g.audio.play('clang', { at: l.pos, pitch: 0.55, vol: 0.7 }); g.audio.play('hit', { at: l.pos, vol: 0.7, heavy: h.heavy });
    if (l.maxHp > 1) { l.hp -= n; if (l.hp <= 0 && !l.broken) { l.broken = true; this.onBreak?.(l); } }
    // armour: plain hacking only chips a giant; its openings (staggers, perfect evades) are where it really hurts
    const open = this.exposed;
    if (!open && g.time - this.glanceT > 1.6) { this.glanceT = g.time; g.hud.floatText(l.pos, 'Glancing blow', 'guard', Math.min(l.height, 3) + 0.8); }
    this.hurt(n * (l.share ?? 1) * (open ? T.exposed : T.armor)); this.onStruck?.(l, n);
    return this.alive ? 'hit' : 'killed';
  }
  /** staggered by the fight's mechanic, or briefly opened up by a perfect evade */
  get exposed() { return this.state === 'stagger' || this.game.time < this.openUntil; }
  /** a perfect evade against this giant: a short opening where every blow lands in full */
  opening() {
    const g = this.game; if (!this.alive || this.state === 'dormant' || g.time - this.lastOpen < T.evadeCd) return false;
    this.lastOpen = g.time; this.openUntil = g.time + T.openT; for (const l of this.limbs) if (l.ghost && !l.broken && !l.air) { l.ghost = false; l.evadeOpen = true; }
    this.run((function* (t) { yield T.openT * T.pace; for (const l of t.limbs) if (l.evadeOpen) { l.evadeOpen = false; if (t.state !== 'stagger') l.open(false); } })(this));
    return true;
  }
  hurt(n) {
    if (!this.alive || this.state === 'dormant') return;
    const floor = this.floor?.() || 0; this.hp = Math.max(floor, this.hp - n);
    if (this.body) this.body.heat = Math.min(1, (1 - this.hp / this.maxHp) * 1.05);
    const p = this.hp < this.maxHp * 0.34 ? 3 : this.hp < this.maxHp * 0.67 ? 2 : 1; if (p > this.phase) { this.phase = p; this.game.level.dropHealth(this.player.pos, 'bossPhase'); this.game.hud.toast(this.def['p' + p], 'boss'); }
    if (this.hp <= 0) this.die();
  }
  die() {
    if (!this.alive) return; const g = this.game;
    this.alive = false; this.dead = true; this.stop(); this.setState('defeat'); for (const l of this.limbs) { l.open(false); l.alive = false; }
    g.audio.play('roar', { vol: 1.5, pitch: (this.def.voice || 0.6) * 0.8 }); this.fall?.(); g.onBossDefeated(this);
  }

  // ------------------------------------------------------------- shared violence
  warn(p, r, t, color) { return this.game.fx.telegraph({ x: p.x, z: p.z }, r, t, color ?? this.def.glow); }
  quake(p, r, dmg, { knock = 11, shake = 0.7, ring = 0xffc890, dust = 40, sound = 'impact' } = {}) {
    const g = this.game, at = { x: p.x, y: 0, z: p.z };
    g.combat.areaVsPlayer(at, r, dmg, { knock, attacker: this }); g.fx.shockwave(at, r * 1.5, 0.5, ring); g.particles.ring('dust', at, r * 0.6, dust); g.particles.burst('dust', at, dust / 2, { speed: 7, size: 1.4 }); g.camera.shake(shake); g.audio.play(sound, { at, vol: 1.5, pitch: 0.65 });
  }
  /** falling stones: each marks its landing first */
  *rain(n, { r = 1.7, dmg = 14, gap = 0.22, spread = 11, fall = 1.25, kind = 'rockC' } = {}) {
    const g = this.game;
    for (let i = 0; i < n; i++) {
      const p = this.player.pos, a = Math.random() * 6.28, d = i % 3 === 0 ? Math.random() * 1.5 : 2 + Math.random() * spread, at = this.inArena(V(p.x + Math.sin(a) * d, 0, p.z + Math.cos(a) * d)); this.warn(at, r, fall);
      this.run(this.drop(at, r, dmg, fall, kind)); yield gap;
    }
  }
  *drop(at, r, dmg, fall, kind) {
    const g = this.game, src = (g.assets.rocks[kind + '_lo'] || g.assets.rocks[kind])[0], m = new THREE.Mesh(src.geometry, g.assets.mat[kind]); src.geometry.computeBoundingSphere(); m.scale.setScalar(r * 0.8 / src.geometry.boundingSphere.radius); m.castShadow = true; m.rotation.set(Math.random() * 6, Math.random() * 6, 0); m.position.set(at.x, 34, at.z); g.scene.add(m); (this.debris ||= new Set()).add(m);
    yield fall * 0.35; this.tween(fall * 0.65, (u) => { m.position.y = 34 * (1 - u * u); m.rotation.x += 0.05; }, (u) => u); yield fall * 0.65;
    this.quake(at, r, dmg, { shake: 0.2, dust: 14, knock: 6 }); g.particles.burst('clay', { x: at.x, y: 0.5, z: at.z }, 10, { speed: 6, color: [0.4, 0.37, 0.33] }); g.scene.remove(m); this.debris.delete(m);
  }
  inArena(p) { const A = this.A; p.x = THREE.MathUtils.clamp(p.x, A.x0 + 2, A.x1 - 2); p.z = THREE.MathUtils.clamp(p.z, A.z0 + 2, A.z1 - 2); return p; }
  adds(list) { const g = this.game, A = this.A; for (const [type, fx, fz] of list) { const e = g.enemies.spawn(type, { x: A.x0 + (A.x1 - A.x0) * fx, z: A.z0 + (A.z1 - A.z0) * fz }, { fx: true, alert: true }); e.encounter = { active: true }; } }
  /** the fight is settled and the camera is on the altar: the giant is let go */
  depart() { this.stop(); this.eyeLight.intensity = 0; this.gone(); }
  gone() { this.obj.visible = false; this.hidden = true; }
  leave() { for (const m of this.debris || []) this.game.scene.remove(m); this.debris?.clear(); this.cleanup?.(); }
  dispose() { this.leave(); this.body?.dispose(); this.disposeExtra?.(); const keep = new Set(Object.values(this.game.assets.tree).flat().map((p) => p.geometry)); this.obj.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.isSprite && !o.geometry.userData.shared && !keep.has(o.geometry)) o.geometry.dispose(); }); }
}

/** A giant that looms over one side of its arena and reaches in with its hands. */
export class Looming extends Titan {
  build() { this.fist = { L: this.limb(this.def.hand || 'Fist', { radius: 2.6, height: 4, hp: this.def.handHp || 190 }), R: this.limb(this.def.hand || 'Fist', { radius: 2.6, height: 4, hp: this.def.handHp || 190 }) }; this.brow = this.limb(this.def.core || 'Brow', { radius: 3.4, height: 6 }); this.brow.mul = 1.35; for (const s of ['L', 'R']) this.fist[s].share = 0.45; this.hand = { L: V(0, 0, 0), R: V(0, 0, 0) }; this.root = V(0, 0, 0); this.follow = 0; }
  rest() { const S = this.def; this.root.set(this.home.x, S.sunk ?? -60, this.home.z); this.body.obj.visible = false; this.relax('L'); this.relax('R'); }
  rise() { this.body.obj.visible = true; this.root.y = this.def.sunk ?? -60; this.to(this.root, V(this.home.x, this.def.stand, this.home.z), this.def.riseT || 3.4); }
  /** hands hang in the air, ready */
  relax(s, t = 0.9) { const sx = s === 'L' ? 1 : -1, S = this.body.scale; this.body.arms[s].wGoal = 1; this.hand[s].ready = true; this.body.arms[s].flatGoal = 0.25; this.to(this.hand[s], V(this.home.x + sx * S * 0.52, S * 0.40, this.home.z + S * 0.42), t); }
  live(dt) {
    const b = this.body, p = this.player.pos, S = b.scale; if (!b.obj.visible) return;
    if (this.state === 'engage' && this.follow) { const k = 1 - Math.exp(-dt * 0.9); this.root.x += (THREE.MathUtils.clamp(p.x * 0.75, this.A.x0 + 8, this.A.x1 - 8) - this.root.x) * k; this.root.z += (THREE.MathUtils.clamp(p.z - S * 0.72, this.home.z, this.home.z + (this.def.advance ?? 8)) - this.root.z) * k; }
    b.obj.position.copy(this.root); b.look.set(p.x, 1, p.z); this.pos.set(this.root.x, 0, this.root.z);
    const sway = Math.sin(this.game.time * 0.7) * S * 0.012;
    for (const s of ['L', 'R']) { b.arms[s].goal.copy(this.hand[s]); if (this.hand[s].ready) { b.arms[s].goal.x += this.root.x - this.home.x; b.arms[s].goal.z += this.root.z - this.home.z; b.arms[s].goal.y += sway * (s === 'L' ? 1 : -1); } this.fist[s].pos.set(b.arms[s].at.x, 0, b.arms[s].at.z); }
    this.brow.pos.set(b.head.x, Math.max(0, b.head.y - S * 0.2), b.head.z + S * 0.05);
  }
  /** raise a hand over the hero, mark the spot, bring it down, leave it there to be punished */
  *slam(s, { hold = 2.6, r = 4.8, dmg = 26, lead = 0.35, t = 1.15 } = {}) {
    const g = this.game, p = this.player, h = this.hand[s], S = this.body.scale, at = this.inArena(V(p.pos.x + p.vel.x * lead, 0, p.pos.z + p.vel.z * lead)); h.ready = false;
    this.body.arms[s].flatGoal = 1; at.z = Math.min(at.z, this.root.z + S * 1.0); g.audio.play('whoosh', { at, pitch: 0.4, vol: 1.4 });
    this.to(h, V(at.x, S * 0.62, at.z - 2), t * 0.7); yield t * 0.35; const track = this.inArena(V(p.pos.x, 0, p.pos.z)); at.lerp(track, 0.6); at.z = Math.min(at.z, this.root.z + S * 1.0); this.warn(at, r, t * 0.75 + 0.16); yield t * 0.6;
    this.to(h, V(at.x, S * 0.035, at.z), 0.16, (u) => u * u); yield 0.16; this.quake(at, r, dmg, { shake: 0.95, dust: 60 }); this.impact?.(at, s);
    const l = this.fist[s]; if (!l.broken) l.open(); yield hold; l.open(false); this.relax(s); yield 0.5;
  }
  /** drag an arm across the court. Roll through it or stand clear of the marked band */
  *sweep(s, { z = null, dmg = 22, w = 3.4, t = 1.3 } = {}) {
    const g = this.game, A = this.A, S = this.body.scale, h = this.hand[s], sx = s === 'L' ? 1 : -1, reach = this.root.z + S * 0.95, zz = THREE.MathUtils.clamp(z ?? this.player.pos.z, A.z0 + 3, Math.min(A.z1 - 3, reach)), x0 = sx > 0 ? A.x1 - 2 : A.x0 + 2, x1 = sx > 0 ? A.x0 + 4 : A.x1 - 4; h.ready = false;
    for (let i = 0; i <= 5; i++) this.warn(V(x0 + (x1 - x0) * i / 5, 0, zz), w, t + 0.14 * i); this.to(h, V(x0, 3.5, zz), t * 0.8); yield t;
    this.to(h, V(x0, 1.6, zz), 0.1); g.audio.play('whoosh', { pitch: 0.35, vol: 1.6 }); let hit = false, go = true; this.tween(0.95, (u) => { h.set(x0 + (x1 - x0) * u, 1.6, zz); if (Math.random() < 0.8) g.particles.burst('dust', { x: h.x, y: 0.2, z: zz }, 4, { speed: 4, size: 1.2 }); if (!hit && Math.abs(this.player.pos.x - h.x) < 3 && Math.abs(this.player.pos.z - zz) < w) { const r = this.player.receiveHit({ dmg: dmg * (g.level.def.power || 1), dir: V(-sx, 0, 0), attacker: this, unblockable: true, knock: 14, heavy: true }); if (r !== 'evaded') hit = true; } if (u >= 1) go = false; }, (u) => u * (2 - u) * 0.4 + u * 0.6); g.camera.shake(0.5);
    yield () => !go; this.relax(s); yield 0.6;
  }
  /** the head comes crashing down in front of the hero: the moment to hurt it */
  *collapse(sec = 6.5) {
    const g = this.game, b = this.body, A = this.A, S = b.scale, p = this.player.pos; this.setState('stagger');
    for (const s of ['L', 'R']) { this.fist[s].open(false); this.hand[s].ready = false; this.body.arms[s].flatGoal = 1; }
    const at = V(THREE.MathUtils.clamp(this.root.x, A.x0 + 8, A.x1 - 8), S * 0.12, Math.min(this.root.z + S * 0.62, A.z1 - 8)); this.to(this.hand.L, V(at.x + S * 0.36, S * 0.03, at.z + S * 0.02), 0.9); this.to(this.hand.R, V(at.x - S * 0.36, S * 0.03, at.z + S * 0.02), 0.9);
    g.audio.play('roar', { vol: 1.2, pitch: (this.def.voice || 0.6) * 1.25 }); b.headGoal.copy(b.head); b.headW = 1; this.num(b, 'pitch', 1.12, 1.1); this.num(b, 'lookW', 0, 0.4); this.warn(at, 5, 1.1, 0xffe0a0); this.to(b.headGoal, at, 1.1, (u) => u * u); yield 1.1;
    this.quake(at, 4.5, 10, { shake: 1, dust: 70 }); this.brow.open(); g.hud.hint(this.def.hint || 'Strike now!'); g.level.dropHealth(at, 'bossStagger'); yield sec;
    this.brow.open(false); this.setState('engage'); this.num(b, 'pitch', this.def.lean ?? 0.18, 1.3); this.num(b, 'headW', 0, 1.3); this.num(b, 'lookW', 1, 1); this.relax('L', 1.3); this.relax('R', 1.3); g.audio.play('roar', { vol: 0.9, pitch: this.def.voice || 0.6 }); g.combat.areaVsPlayer(at, 9, 4, { knock: 16, attacker: this }); g.fx.shockwave(at, 14, 0.8, this.def.glow);
    for (const s of ['L', 'R']) { this.fist[s].hp = this.fist[s].maxHp; this.fist[s].broken = false; } this.round++; yield 1.2;
  }
  /** sinks back to where it slept */
  gone() { const b = this.body, y = this.root.y; this.num(b, 'heat', 0, 1.5); this.num(b, 'headW', 0, 3); this.tween(3.6, (u) => { this.root.y = y + ((this.def.sunk ?? -60) - 14 - y) * u; if (Math.random() < 0.8) this.game.particles.burst('dust', { x: this.root.x + (Math.random() - 0.5) * 24, y: 0.3, z: this.A.z0 + 1 }, 3, { speed: 4, size: 2.2 }); if (u >= 1) { this.obj.visible = false; this.hidden = true; } }, (u) => u * u); }
  onBreak(l) { const g = this.game; g.hud.floatText(l.pos, 'Broken!', 'parry', 3); g.camera.shake(0.5); g.particles.burst('clay', { x: l.pos.x, y: 1, z: l.pos.z }, 30, { speed: 8, color: [0.5, 0.45, 0.38] }); l.open(false); }
  get bothBroken() { return this.fist.L.broken && this.fist.R.broken; }
  fall() { const b = this.body, S = b.scale; b.headW = Math.max(b.headW, 0.001); b.headGoal.copy(b.head); this.num(b, 'headW', 1, 0.5); this.num(b, 'lookW', 0, 0.4); this.num(b, 'pitch', 1.3, 2.6); this.to(b.headGoal, V(this.root.x, S * 0.1, this.root.z + S * 0.55), 2.6, (u) => u * u); for (const s of ['L', 'R']) { this.hand[s].ready = false; this.to(this.hand[s], V(this.root.x + (s === 'L' ? 1 : -1) * S * 0.45, S * 0.03, this.root.z + S * 0.6), 2.4); } this.run(this.lastBreath()); }
  *lastBreath() { yield 2.6; this.quake(V(this.root.x, 0, this.root.z + this.body.scale * 0.55), 5, 0, { shake: 1, dust: 90 }); for (let i = 0; i < 6; i++) { yield 0.5; this.game.particles.burst('dust', { x: this.root.x + (Math.random() - 0.5) * 16, y: 1, z: this.root.z + 10 }, 20, { speed: 4, size: 2 }); } }
}
