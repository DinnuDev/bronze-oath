import * as THREE from 'three';
import { HEALTH_DROPS, BOSSES } from '../config/gameConfig.js';

// Runs a level: lazy-loads its module (code-split per level), builds it, and drives
// encounters/waves, gates, checkpoints, pickups, breakables, hazards, interactables,
// zone atmosphere, the boss trigger and level completion. No full page reload needed.

const LEVEL_MODULES = {
  ...Object.fromEntries(['shores', 'temple', 'valley', 'underworld', 'labyrinth', 'olympus'].map((id) => [id, () => import('./levels/chapters.js').then((m) => m[id])])),
};

const tmp = new THREE.Vector3();
let glowTex;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (glowTex = new THREE.CanvasTexture(c));
}

export class LevelManager {
  constructor(game) {
    this.game = game;
    this.group = null;
    this.pickups = [];
    this.coinPool = [];
  }

  async load(id) {
    const g = this.game;
    const def = await LEVEL_MODULES[id](); await g.assets.loadTitan(def.titan); // if this fails (offline), the old chapter is still whole
    this.unload(); this.def = def;
    this.id = id;
    g.enemies.dropTitans(); g.assets.freeTitans(def.titan);
    g.world.clear();
    this.altarPos = { x: 0, y: 0, z: -239 }; this.curZone = -1;
    const built = this.def.build(g, this);
    Object.assign(this, built);
    g.scene.add(this.group);
    this.updaters = built.updaters || [];
    // everything static, with its bounds, for distance culling (the haze hides the cut)
    this.statics = [];
    this.group.updateMatrixWorld(true);
    this.group.traverse((o) => {
      if (!(o.isMesh || o.isInstancedMesh) || o.userData.far || o.material.isShaderMaterial || o.frustumCulled === false || o.geometry.attributes.aW) return;
      let s; if (o.isInstancedMesh) { o.computeBoundingSphere(); s = o.boundingSphere.clone().applyMatrix4(o.matrixWorld); } else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); s = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld); }
      this.statics.push({ o, s, cast: o.castShadow, big: s.radius > 14 });
    });
    this.cullT = 0;
    this.encounters.forEach((e) => { e.active = false; e.cleared = false; e.wave = 0; e.enemies = []; });
    return this;
  }

  unload() {
    const g = this.game;
    g.enemies?.clear();
    for (const p of this.pickups) g.scene.remove(p.obj);
    this.pickups = [];
    if (this.group) {
      g.scene.remove(this.group);
      // free what this chapter built for itself; geometry that belongs to the asset library stays
      const shared = new Set(g.assets.geo.values()), gone = new Set(), own = new Set(Object.values(g.assets.tex).flatMap((t) => t.isTexture ? [t] : Object.values(t)));
      for (const c of [...Object.values(g.assets.chars), ...Object.values(g.assets.gear)]) shared.add(c.geometry);
      this.group.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        // every texture a chapter made or cloned for itself (maps, normals, shader uniforms); the library's own stay.
        // dispose() only frees GPU memory, so a cached texture used again later simply uploads again.
        for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
          for (const k in m) { const v = m[k]; if (v?.isTexture && !own.has(v)) gone.add(v); }
          if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k]?.value; if (v?.isTexture && !own.has(v) && !v.isRenderTargetTexture) gone.add(v); }
        }
        if (o.isSkinnedMesh) o.skeleton.dispose(); // statues: one bone texture each
        if (o.isMesh && !o.geometry.userData.shared && !shared.has(o.geometry) && o.geometry !== g.fx.pillarGeo) gone.add(o.geometry);
      });
      for (const x of gone) x.dispose();
      this.paveMat = null; this.hzGeo = null;
      this.group = null; this.onReset = this.onRise = this.onSolved = null;
    }
  }

  /** Prepare a run: spawn pre-placed enemies, honour already-cleared encounters (checkpoint). */
  begin(fromCheckpoint) {
    const g = this.game, save = g.save.data;
    const prog = save.progress;
    const useCp = fromCheckpoint && prog.level === this.id && prog.checkpoint;
    this.cleared = new Set(useCp ? prog.cleared : []);
    this.activeCheckpoint = useCp ? this.checkpoints.find((c) => c.id === prog.checkpoint) : null;
    for (const c of this.checkpoints) if (this.activeCheckpoint && this.checkpoints.indexOf(c) <= this.checkpoints.indexOf(this.activeCheckpoint)) for (const id of c.clears || []) this.cleared.add(id);
    this.resetRun();
    this.stats = { time: 0, kills: 0, deaths: 0, collected: 0, startCollected: this.collectedCount(), dmgTaken: 0 };
    return this.activeCheckpoint || this.start;
  }

  resetRun() {
    const g = this.game;
    g.enemies.clear();
    for (const p of this.pickups) g.scene.remove(p.obj);
    this.pickups = [];
    for (const gate of Object.values(this.gates)) this.setGate(gate, false, true);
    for (const e of this.encounters) {
      e.active = false; e.wave = 0; e.enemies = [];
      e.cleared = this.cleared.has(e.id);
      if (!e.cleared && e.waves[0]) this.spawnWave(e, 0, false);
    }
    for (const p of this.puzzles) p.reset(this.cleared.has(p.id));
    this.said = 0; this.speech = []; this.spoken = new Set(); this.onReset?.();
    // boss
    this.bossState = this.cleared.has('boss') ? 'done' : 'waiting';
    if (this.bossState !== 'done') {
      this.guarding = !!this.bossDef.guard && !this.cleared.has('guard');
      g.boss = this.guarding ? g.enemies.spawn('cyclops', this.bossDef.guard, { facing: 0, kind: this.bossDef.guard.kind }) : BOSSES[this.bossDef.kind].giant ? g.enemies.spawnTitan(this.bossDef.kind, this.bossDef.pos, { arena: this.bossDef.arena }) : g.enemies.spawn('cyclops', this.bossDef.pos, { facing: this.bossDef.facing, kind: this.bossDef.kind });
    } else g.boss = null;
    this.altarReady = this.bossState === 'done';
    this.updateAltar();
    for (const c of this.checkpoints) c.setLit(this.activeCheckpoint ? this.checkpoints.indexOf(c) <= this.checkpoints.indexOf(this.activeCheckpoint) : false);
    // laurels / chests state from save
    for (const it of this.interactables) it.refresh?.();
    for (const l of this.laurels) l.obj.visible = !g.save.data.laurels.includes(l.id);
  }

  collectedCount() { return this.laurels.filter((l) => this.game.save.data.laurels.includes(l.id)).length; }

  spawnWave(enc, i, fx) {
    const g = this.game;
    enc.wave = i;
    for (const s of enc.waves[i]) {
      const e = g.enemies.spawn(s.type, s, { facing: s.facing ?? Math.PI * 0, patrol: s.patrol, encounter: enc, fx, alert: fx });
      enc.enemies.push(e);
    }
  }

  setGate(gate, on, instant = false) {
    if (gate.box.active === on && !instant) return;
    gate.box.active = on;
    gate.target = on ? 1 : 0;
    if (instant) { gate.v = gate.target; gate.mesh.visible = on; gate.mesh.material.uniforms.uA.value = gate.v; }
    if (!instant) this.game.audio.play('gate', { at: gate.mesh.position });
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.game, pl = g.player;
    if (this.stats && g.state === 'playing') this.stats.time += dt;
    for (const u of this.updaters) u(dt, g.time);
    if ((this.cullT -= dt) <= 0 || g.state === 'menu') {
      this.cullT = 0.2;
      const c = g.camera.cam.position, q = g.renderer.preset;
      for (const t of this.statics) {
        const d = Math.hypot(t.s.center.x - c.x, t.s.center.z - c.z) - t.s.radius;
        t.o.layers.mask = d < q.drawDist * (t.big ? 1.35 : 1) ? 1 : 0; // layers, so gameplay visibility flags stay untouched
        t.o.castShadow = t.cast && d < q.shadowDist;
      }
    }
    // gates
    for (const gate of Object.values(this.gates)) {
      gate.v += (gate.target - gate.v) * Math.min(1, dt * 3);
      gate.mesh.visible = gate.v > 0.02;
      gate.mesh.material.uniforms.uA.value = gate.v;
      gate.mesh.material.uniforms.uT.value = g.time;
      if (gate.v > 0.5 && Math.random() < 0.3) g.particles.burst('ember', tmp.set(gate.mesh.position.x + (Math.random() - 0.5) * gate.w, 0.2, gate.mesh.position.z), 1);
    }
    // encounters
    for (const e of this.encounters) {
      if (e.cleared) continue;
      if (!e.active && pl.alive && e.trigger(pl.pos)) {
        e.active = true;
        for (const id of e.lock || []) this.setGate(this.gates[id], true);
        for (const en of e.enemies) en.alertNow();
        if (e.lock?.length) g.hud.objective(e.label || 'Defeat the enemies');
      }
      if (e.active) {
        const alive = e.enemies.filter((en) => en.alive).length;
        // safety net: a locked arena must always be winnable, so stragglers that end up out of reach come back
        if (e.lock?.length) for (const en of e.enemies) {
          if (!en.alive) continue;
          const far = Math.hypot(en.pos.x - pl.pos.x, en.pos.z - pl.pos.z) > 24 || !g.world.inWalk(en.pos.x, en.pos.z, -0.5);
          en.lostT = far ? (en.lostT || 0) + dt : 0;
          if (en.lostT > 5) { en.lostT = 0; en.pos.x = THREE.MathUtils.clamp(pl.pos.x, -5, 5); en.pos.z = pl.pos.z + (pl.pos.z - en.pos.z > 0 ? -6 : 6); g.world.resolve(en.pos, en.radius); g.particles.burst('smoke', en.pos, 16, { size: 1 }); }
        }
        if (alive === 0) {
          if (e.wave + 1 < e.waves.length) {
            e.waitT = (e.waitT ?? 1.2) - dt;
            if (e.waitT <= 0) { e.waitT = undefined; this.spawnWave(e, e.wave + 1, true); g.hud.toast('More foes approach!', 'warn'); }
          } else {
            e.cleared = true; e.active = false;
            this.cleared.add(e.id);
            for (const id of e.lock || []) this.setGate(this.gates[id], false);
            if (e.lock?.length) { g.hud.toast('The way is open', 'ok'); g.hud.objective(e.next || ''); }
          }
        }
      }
    }
    // boss trigger
    if (this.bossState === 'waiting' && pl.alive && this.bossDef.trigger(pl.pos)) { this.bossState = 'intro'; g.startBossIntro(g.boss, this.bossDef); for (const id of this.bossDef.lock) this.setGate(this.gates[id], true); }
    this.updateVoices(dt);
    // hazards
    for (const h of this.hazards) this.updateHazard(h, dt);
    // checkpoints
    for (const c of this.checkpoints) {
      if (!c.lit && pl.alive && Math.hypot(pl.pos.x - c.x, pl.pos.z - c.z) < c.r) this.activateCheckpoint(c);
    }
    // pickups
    this.updatePickups(dt);
    // interact prompt
    const threat = g.enemies.list.some((e) => e.alive && !['idle', 'patrol', 'dormant'].includes(e.state) && Math.hypot(e.pos.x - pl.pos.x, e.pos.z - pl.pos.z) < 12);
    this.threat = threat; this.canInteract = pl.alive && g.state === 'playing';
    const it = this.canInteract ? this.nearestInteractable(pl) : null;
    g.hud.prompt(it ? it.prompt : null);
    // laurels spin
    for (const l of this.laurels) if (l.obj.visible) {
      l.obj.rotation.y += dt * 1.5; l.obj.position.y = l.y + Math.sin(g.time * 2 + l.x) * 0.15;
      if (pl.alive && Math.hypot(pl.pos.x - l.x, pl.pos.z - l.z) < 1.2 && Math.abs(pl.pos.y + 1 - l.obj.position.y) < 1.8) this.collectLaurel(l);
      if (Math.random() < 0.15) g.particles.burst('gold', l.obj.position, 1, { speed: 0.5, size: 0.05 });
    }
    // zone atmosphere
    this.updateAtmosphere(this.snapAir ? 99 : dt, (g.stage || pl.pos).z); this.snapAir = false;
  }

  /** Elpis and others speak as the hero reaches a place; each line is heard once in a run, and not over a fight's opening */
  updateVoices(dt) {
    const g = this.game, p = g.player.pos; if (g.state !== 'playing' || !g.player.alive || g.camera.focus) return;
    (this.def.voices || []).forEach((v, i) => { if (!this.spoken.has(i) && v.at(p, this)) { this.spoken.add(i); if (!g.firstTime('voice:' + this.id + i)) return; this.speech.push(...v.say.map(([who, text]) => ({ who, text }))); } });
    if ((this.said -= dt) <= 0 && this.speech.length) { const s = this.speech.shift(); this.said = 2 + s.text.length * 0.052; g.hud.say(s.who, s.text, this.said - 0.3); }
  }

  updateAtmosphere(dt, z) {
    const g = this.game, zones = this.zones;
    let zi = zones.length - 1;
    for (let i = 0; i < zones.length; i++) if (z > zones[i].z) { zi = i; break; }
    const zone = zones[zi];
    const k = 1 - Math.exp(-dt * 0.8);
    g.scene.fog.color.lerp(zone.fogColor, k);
    g.scene.fog.density += (zone.fog - g.scene.fog.density) * k;
    if (this.curZone !== zi) { this.curZone = zi; g.audio.setAmbience(zone.amb); if (zone.name && g.state === 'playing') g.hud.zoneTitle(zone.name); }
  }

  updateHazard(h, dt) {
    const g = this.game, pl = g.player;
    h.t += dt;
    const cyc = (h.t + h.offset) % h.period;
    const warn = h.period - 2.2, erupt = h.period - 1.0;
    if (cyc >= warn && !h.warned) { h.warned = true; h.decal = g.fx.telegraph(h, h.r, 1.2, h.color || 0xff7010); }
    if (cyc >= erupt && !h.erupted) {
      h.erupted = true; h.hitDone = false;
      g.audio.play(h.sound || 'fire', { at: h });
      g.particles.burst(h.fx || 'fire', tmp.set(h.x, 0.2, h.z), 25, { speed: 5, size: 0.5, spread: h.r * 0.6 });
    }
    const on = cyc >= erupt;
    h.pillar.visible = on;
    if (on) {
      const u = (cyc - erupt) / 1.0;
      h.pillar.scale.set(h.r * (0.6 + u * 0.5), 6 * (h.tall || 1) * Math.sin(Math.min(u * 1.5, 1) * Math.PI * 0.5) * (1 - Math.max(0, u - 0.7) / 0.3), h.r * (0.6 + u * 0.5));
      h.light.intensity = 30 * (1 - u);
      if (!h.hitDone && pl.alive && Math.hypot(pl.pos.x - h.x, pl.pos.z - h.z) < h.r + 0.3 && pl.pos.y < 3) {
        h.hitDone = true;
        pl.receiveHit({ dmg: 16, dir: new THREE.Vector3(pl.pos.x - h.x, 0, pl.pos.z - h.z).normalize(), attacker: null, unblockable: true, knock: 8 });
      }
      for (const e of g.enemies.list) if (e.alive && !e.def.flying && !e.def.boss && Math.hypot(e.pos.x - h.x, e.pos.z - h.z) < h.r && !h['hit' + e.type + g.enemies.list.indexOf(e)]) { h['hit' + e.type + g.enemies.list.indexOf(e)] = true; e.takeHit({ dmg: 20, knock: 6, dir: new THREE.Vector3(0, 0, 1), heavy: true }); }
    } else h.light.intensity = cyc >= warn ? 6 * ((cyc - warn) / 1.2) : 2;
    if (cyc < warn) { h.warned = false; h.erupted = false; for (const k in h) if (k.startsWith('hit') && k !== 'hitDone') delete h[k]; }
  }

  activateCheckpoint(c) {
    const g = this.game, save = g.save.data;
    c.setLit(true);
    this.activeCheckpoint = c;
    g.player.heal(g.player.maxHp);
    for (const id of c.clears || []) {
      // encounters behind the checkpoint are left behind for good
      const enc = this.encounters.find((e) => e.id === id);
      if (enc && !enc.cleared) { enc.cleared = true; enc.active = false; for (const en of enc.enemies) if (en.alive && Math.hypot(en.pos.x - c.x, en.pos.z - c.z) > 30) { en.alive = false; en.removed = true; } }
      this.cleared.add(id);
    }
    save.progress = { level: this.id, checkpoint: c.id, cleared: [...this.cleared] };
    g.save.save();
    g.audio.play('checkpoint');
    g.particles.burst('spirit', tmp.set(c.x, 1, c.z), 40);
    g.hud.toast('Checkpoint — the eternal flame burns', 'ok');
    g.checkpointScene();
  }

  // ---------------------------------------------------------------- pickups
  dropLoot(pos, coins, healthChance = 0, wrath = 0) {
    for (let i = 0; i < coins; i++) this.spawnPickup('coin', pos, 1 + (Math.random() < 0.2 ? 2 : 0));
    if (Math.random() < healthChance) this.spawnPickup('health', pos, 25);
    if (wrath) this.spawnPickup('wrath', pos, wrath);
  }

  /** health orbs from a fallen enemy, or shaken out of a boss */
  dropHealth(pos, what, extra = 0) {
    const [n, v] = HEALTH_DROPS[what] || [0, 0];
    for (let i = 0; i < n + extra; i++) this.spawnPickup('health', pos, v);
  }

  spawnPickup(kind, pos, value) {
    const g = this.game;
    let obj;
    if (kind === 'coin') {
      obj = this.coinPool.pop() || new THREE.Mesh(g.assets.geometry('coin', () => new THREE.CylinderGeometry(0.1, 0.1, 0.022, 24).rotateX(Math.PI / 2)), g.assets.mat.gold);
    } else {
      // a small glass ember with a soft halo
      const color = kind === 'health' ? 0xff2a38 : 0xff8a20;
      obj = new THREE.Mesh(g.assets.geometry('orb', () => new THREE.SphereGeometry(0.1, 20, 14)), (this.orbMat ||= {})[kind] ||= new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.1, roughness: 0.15, metalness: 0 }));
      const halo = new THREE.Sprite((this.haloMat ||= {})[kind] ||= new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
      halo.scale.setScalar(kind === 'health' ? 1.15 : 0.75); obj.add(halo);
      if (kind === 'health') obj.scale.setScalar(value >= 15 ? 1.7 : 1.35);
    }
    obj.position.set(pos.x, (pos.y || 0) + 1, pos.z);
    obj.visible = true;
    g.scene.add(obj);
    const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 3;
    this.pickups.push({ kind, value, obj, vel: new THREE.Vector3(Math.cos(a) * s, 5 + Math.random() * 3, Math.sin(a) * s), t: 0 });
  }

  updatePickups(dt) {
    const g = this.game, pl = g.player;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i], o = p.obj;
      p.t += dt;
      const dx = pl.pos.x - o.position.x, dy = pl.pos.y + 1 - o.position.y, dz = pl.pos.z - o.position.z;
      const d = Math.hypot(dx, dy, dz);
      const hurt = pl.hp < pl.maxHp; // health waits on the ground until it is needed
      if (p.t > 0.5 && pl.alive && (p.kind === 'coin' ? d < 4.5 : p.kind === 'health' ? hurt && d < 3.6 : d < 2.6)) {
        const s = 14 * dt / Math.max(d, 0.3);
        p.vel.set(dx * s / dt, dy * s / dt, dz * s / dt);
      } else {
        p.vel.y -= 18 * dt;
        p.vel.x *= 0.98; p.vel.z *= 0.98;
      }
      o.position.addScaledVector(p.vel, dt);
      if (o.position.y < 0.25) { o.position.y = 0.25; p.vel.y = Math.abs(p.vel.y) * 0.35; p.vel.x *= 0.6; p.vel.z *= 0.6; if (!g.world.inWalk(o.position.x, o.position.z, 0.5)) g.world.resolve(o.position, 0.5); }
      o.rotation.y += dt * 5;
      if (p.t > 0.4 && d < 0.7 && (p.kind !== 'health' || hurt)) {
        this.pickups.splice(i, 1);
        g.scene.remove(o);
        if (p.kind === 'coin') { this.coinPool.push(o); g.addCoins(p.value); g.audio.play('coin'); g.particles.burst('gold', o.position, 3, { speed: 2 }); }
        else if (p.kind === 'health') { pl.heal(p.value); g.audio.play('heal'); g.particles.burst('heal', pl.pos, 14); g.hud.floatText(pl.pos, '+' + p.value, 'heal'); }
        else { pl.addWrath(p.value); g.audio.play('heal'); g.particles.burst('wrath', pl.pos, 14); }
      }
      if (p.t > (p.kind === 'health' ? 90 : 40)) { this.pickups.splice(i, 1); g.scene.remove(o); if (p.kind === 'coin') this.coinPool.push(o); }
    }
  }

  collectLaurel(l) {
    const g = this.game;
    l.obj.visible = false;
    if (!g.save.data.laurels.includes(l.id)) g.save.data.laurels.push(l.id);
    this.stats.collected++;
    g.audio.play('laurel');
    g.particles.burst('gold', l.obj.position, 40, { speed: 4 });
    g.hud.setLaurels(this.collectedCount(), this.laurels.length);
    g.hud.toast(`Golden laurel found (${this.collectedCount()}/${this.laurels.length})`, 'laurel');
    g.save.save();
  }

  // ---------------------------------------------------------------- breakables & interactables
  hitBreakable(b, opts) {
    const g = this.game;
    if (b.heavyOnly && !opts.heavy) {
      if (!b.hintT || g.time - b.hintT > 2) { b.hintT = g.time; g.hud.floatText(b.pos, 'Needs a heavy blow', 'guard'); g.audio.play('clang', { at: b.pos, pitch: 0.5, vol: 0.5 }); }
      return;
    }
    b.broken = true;
    b.onBreak?.();
    if (b.collider) b.collider.active = false;
    b.obj.visible = false;
    g.audio.play(b.kind === 'wall' ? 'impact' : 'pot', { at: b.pos });
    g.particles.burst(b.kind === 'wall' ? 'dust' : 'clay', tmp.set(b.pos.x, 0.6, b.pos.z), b.kind === 'wall' ? 40 : 18, { speed: 4 });
    if (b.kind === 'wall') { g.camera.shake(0.4); g.hud.toast('A hidden passage!', 'laurel'); }
    if (b.kind === 'pot') this.dropLoot(b.pos, 2 + Math.floor(Math.random() * 4), 0.3);
  }

  nearestInteractable(pl) {
    let best = null, bd = Infinity;
    for (const it of this.interactables) {
      if ((this.threat && !it.danger) || !it.enabled()) continue;
      const d = Math.hypot(pl.pos.x - it.x, pl.pos.z - it.z);
      if (d < it.r && d < bd) { bd = d; best = it; }
    }
    return best;
  }
  tryInteract(pl) {
    if (!this.canInteract || performance.now() - (this.game.ui.loreClosed || 0) < 350) return false;
    const it = this.nearestInteractable(pl);
    if (!it) return false;
    pl.facing = Math.atan2(it.x - pl.pos.x, it.z - pl.pos.z);
    pl.beginInteract(it);
    return true;
  }
  doInteract(it) { it.use(); }

  updateAltar() { this.altar?.setReady(this.altarReady); }

  /** the chapter's giant comes after its guard has fallen */
  callGiant() {
    const g = this.game; this.guarding = false; this.cleared.add('guard'); const pr = g.save.data.progress; if (pr.level === this.id && pr.checkpoint && !pr.cleared.includes('guard')) { pr.cleared.push('guard'); g.save.save(); }
    g.boss = g.enemies.spawnTitan(this.bossDef.kind, this.bossDef.pos, { arena: this.bossDef.arena }); this.bossState = 'intro'; g.startBossIntro(g.boss, this.bossDef);
  }
  bossDefeated(boss) {
    const g = this.game;
    this.bossState = 'done';
    this.cleared.add('boss');
    for (const id of this.bossDef.lock) this.setGate(this.gates[id], false);
    this.lootAt = boss.giant ? { x: g.player.pos.x, y: 0, z: g.player.pos.z - 2 } : boss.pos;
  }
  /** after the boss scene: the wreath appears and his hoard scatters */
  freeAltar() {
    const g = this.game;
    if (this.altarReady) return;
    this.altarReady = true; this.updateAltar(); if (g.boss?.giant && !g.boss.hidden) g.boss.depart();
    this.dropLoot(this.lootAt, 40); this.dropHealth(this.lootAt, 'bossFall');
    g.hud.objective('Claim the Oath at the altar');
  }

  summonAdds(boss) {
    const g = this.game;
    for (const p of this.bossDef.adds) {
      const e = g.enemies.spawn(p.type, p, { fx: true, alert: true });
      e.encounter = { active: true };
    }
  }
}
