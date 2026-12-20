import * as THREE from 'three';

// Javelins: the answer to anything with wings. One button, aimed automatically at a harpy or the nearest enemy
// ahead; the target button, or a slide on the javelin button, picks someone else. A hit in the air breaks the flight: the harpy drops, stunned, open to a finisher.
export const JAVELIN = { max: 3, refill: 3.5, speed: 36, range: 26, dmg: 15 };
const t = new THREE.Vector3(), d = new THREE.Vector3();

export class Javelins {
  constructor(game) {
    this.game = game; this.ammo = JAVELIN.max; this.t = 0; this.target = null;
    const spear = game.assets.gear.spear;
    this.pool = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(spear.geometry, spear.material); m.scale.setScalar(0.82); m.castShadow = true; m.visible = false; game.scene.add(m); return { m, live: false, stuck: 0, vel: new THREE.Vector3(), target: null, t: 0 }; });
    this.held = new THREE.Mesh(spear.geometry, spear.material); this.held.scale.setScalar(0.82); this.held.visible = false; this.held.castShadow = true; game.scene.add(this.held);
  }
  reset() { this.ammo = JAVELIN.max; this.t = 0; this.target = null; this.choice = null; this.choiceT = 0; this.aiming = false; this.held.visible = false; for (const j of this.pool) { j.live = false; j.stuck = 0; j.m.visible = false; } this.game.hud?.setJavelins(this.ammo, JAVELIN.max, 0); }

  /** everyone who can be chosen right now, left to right as seen on screen */
  candidates() {
    const g = this.game, p = g.player, yaw = g.camera.yaw + Math.PI, out = [];
    for (const e of g.level.marks?.length ? [...g.enemies.list, ...g.level.marks] : g.enemies.list) {
      if (!e.alive || e.ghost || e.spawning || e.state === 'dormant' || e.executing) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, dist = Math.hypot(dx, dz);
      if (dist > JAVELIN.range + (e.fixed ? 16 : 0)) continue;
      let a = (Math.atan2(dx, dz) - yaw) % (Math.PI * 2); if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2;
      out.push({ e, a, dist, up: e.def.flying && e.pos.y > 1.2 && !e.mark });
    }
    return out.sort((x, y) => y.a - x.a); // a positive angle lies to the left of the camera's line
  }
  /** the player's own choice wins; otherwise wings first, then whoever is nearest in front */
  pick() {
    const p = this.game.player, list = this.candidates(), has = (e) => e && list.some((c) => c.e === e);
    if (has(p.lockTarget)) return p.lockTarget;
    if (this.choiceT > 0 && has(this.choice)) return this.choice;
    let best = null, bs = Infinity;
    for (const { e, a, dist, up } of list) {
      if (!up && Math.abs(a) > 0.9) continue;
      const s = dist + Math.abs(a) * 5 - (up ? 60 : 0);
      if (s < bs) { bs = s; best = e; }
    }
    return best;
  }
  /** step to the next enemy on screen (dir 1 = to the right). Returns the new target. */
  cycle(dir = 1) {
    const p = this.game.player, list = this.candidates().filter((c) => Math.abs(c.a) < 1.7 || c.e === p.lockTarget);
    if (!list.length) return null;
    const i = list.findIndex((c) => c.e === (p.lockTarget || this.target)), e = list[i < 0 ? 0 : (i + dir + list.length) % list.length].e;
    this.choice = e; this.choiceT = 6; this.target = e;
    if (p.lockTarget) p.setLock(e);
    this.game.audio.play('ui', { vol: 0.5 });
    return e;
  }
  aimAt(e, out) { return out.set(e.pos.x, e.pos.y + e.height * (e.type === 'cyclops' ? 0.55 : 0.6), e.pos.z); }

  launch(from, target) {
    const j = this.pool.find((x) => !x.live && !x.stuck) || this.pool[0], p = this.game.player;
    this.ammo--; j.live = true; j.stuck = 0; j.t = 0; j.target = target; j.m.visible = true; j.m.position.copy(from);
    if (target) j.vel.copy(this.aimAt(target, t)).sub(from).setLength(JAVELIN.speed); else j.vel.set(Math.sin(p.facing), 0.04, Math.cos(p.facing)).setLength(JAVELIN.speed);
    this.game.audio.play('whoosh', { at: from, pitch: 1.5 }); this.game.hud.setJavelins(this.ammo, JAVELIN.max, this.t / JAVELIN.refill);
  }

  update(dt) {
    const g = this.game;
    this.choiceT = this.aiming ? 6 : Math.max(0, (this.choiceT || 0) - dt);
    if (g.state === 'playing') {
      this.target = this.pick();
      if (this.ammo < JAVELIN.max && (this.t += dt) >= JAVELIN.refill) { this.t = 0; this.ammo++; }
      g.hud.setJavelins(this.ammo, JAVELIN.max, this.t / JAVELIN.refill, !!this.target?.def.flying && this.target.pos.y > 1.2);
    } else this.target = null;
    for (const j of this.pool) {
      if (j.stuck > 0) { j.stuck -= dt; if (j.stuck <= 0) { j.stuck = 0; j.m.visible = false; } continue; }
      if (!j.live) continue;
      j.t += dt;
      const e = j.target;
      if (e && e.alive) { this.aimAt(e, t).sub(j.m.position); if (t.length() < JAVELIN.speed * dt + 0.5 + (e.type === 'cyclops' ? 1 : e.fixed ? e.radius * 0.6 : 0)) { this.strike(j, e); continue; } d.copy(t).setLength(JAVELIN.speed); j.vel.lerp(d, 1 - Math.exp(-dt * 16)).setLength(JAVELIN.speed); }
      else j.vel.y -= 9 * dt;
      j.m.position.addScaledVector(j.vel, dt);
      j.m.lookAt(t.copy(j.m.position).add(j.vel));
      if (Math.random() < 0.8) g.particles.burst('gold', j.m.position, 1, { speed: 0.4, size: 0.05 });
      const p = j.m.position, rock = p.y < 5 && g.world.hitsObstacle(p.x, p.z, 0);
      if (p.y < 0.35 || (rock && !rock.wall && !(e && e.alive && e.pos.y > 1.2))) { j.live = false; j.stuck = 2.5; g.audio.play('clang', { at: p, vol: 0.35, pitch: 1.4 }); g.particles.burst('dust', p, 6, { speed: 2 }); }
      else if (j.t > 2.6) { j.live = false; j.m.visible = false; }
    }
  }

  strike(j, e) {
    const g = this.game;
    j.live = false; j.m.visible = false;
    const dir = d.copy(j.vel).setY(0).normalize().clone(), dmg = JAVELIN.dmg * g.player.mightMul, air = e.def.flying && e.pos.y > 1.2;
    g.particles.burst('spark', this.aimAt(e, t), 18, { speed: 7, dir }); g.camera.shake(0.18);
    const res = air ? e.shotDown(dmg, dir) : e.takeHit({ dmg, knock: 3, dir, heavy: false, source: null });
    g.onPlayerHit(e, res, {});
  }
}
