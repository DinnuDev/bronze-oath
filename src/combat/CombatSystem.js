import * as THREE from 'three';

// Melee hit resolution. Weapon "collision" is a swept arc in front of the attacker,
// evaluated every frame of the active window, each target hit at most once per swing.
const v = new THREE.Vector3();

export class CombatSystem {
  constructor(game) { this.game = game; }

  /** Player swing vs enemies + breakables. Returns number of new hits. */
  playerSwing(player, opts, hitSet) {
    const g = this.game, p = player.pos;
    const fx = Math.sin(player.facing), fz = Math.cos(player.facing);
    const halfArc = THREE.MathUtils.degToRad(opts.arc) / 2;
    let hits = 0;
    for (const e of g.enemies.list) {
      if (!e.alive || e.ghost || hitSet.has(e) || e.spawning) continue;
      const dx = e.pos.x - p.x, dz = e.pos.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > opts.range + e.radius) continue;
      const ey0 = e.pos.y, ey1 = e.pos.y + e.height;
      if (p.y + 0.2 > ey1 + 0.3 || p.y + 2.0 < ey0 - 0.2) continue; // vertical reach
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / (d || 1))));
      if (d > e.radius + 0.6 && ang > halfArc) continue;
      hitSet.add(e);
      const dir = v.set(dx, 0, dz).normalize().clone();
      const res = e.takeHit({ dmg: opts.dmg * (0.92 + Math.random() * 0.16), knock: opts.knock ?? 2, dir, heavy: !!opts.heavy, burn: opts.burn, launch: opts.launch, source: player });
      if (res !== 'immune') hits++;
      g.onPlayerHit(e, res, opts);
    }
    for (const b of g.level?.breakables || []) {
      if (b.broken || hitSet.has(b)) continue;
      const dx = b.pos.x - p.x, dz = b.pos.z - p.z, d = Math.hypot(dx, dz);
      if (d > opts.range + b.r) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / (d || 1))));
      if (d > b.r + 0.5 && ang > halfArc) continue;
      hitSet.add(b);
      g.level.hitBreakable(b, opts);
    }
    return hits;
  }

  /** AoE around a point (special attack, boss stomp etc.) against enemies. */
  playerArea(center, radius, dmg, knock) {
    let hits = 0;
    for (const e of this.game.enemies.list) {
      if (!e.alive || e.ghost || e.spawning || (e.pos.y > 4 && e.fixed)) continue;
      const dx = e.pos.x - center.x, dz = e.pos.z - center.z, d = Math.hypot(dx, dz);
      if (d > radius + e.radius) continue;
      const fall = 1 - Math.min(d / (radius + e.radius), 1) * 0.4;
      const res = e.takeHit({ dmg: dmg * fall, knock, dir: new THREE.Vector3(dx, 0, dz).normalize(), heavy: true, launch: true, area: true, source: this.game.player });
      this.game.onPlayerHit(e, res, { heavy: true });
      hits++;
    }
    for (const b of this.game.level?.breakables || []) {
      if (!b.broken && Math.hypot(b.pos.x - center.x, b.pos.z - center.z) < radius + b.r) this.game.level.hitBreakable(b, { heavy: true });
    }
    return hits;
  }

  /** Enemy melee strike vs player using the enemy's facing arc. */
  enemyStrike(e, { range, arc, dmg, knock = 3, unblockable = false, heavy = false, forward = 0 }) {
    const pl = this.game.player;
    if (!pl.alive) return 'miss';
    const fx = Math.sin(e.facing), fz = Math.cos(e.facing);
    const ox = e.pos.x + fx * forward, oz = e.pos.z + fz * forward;
    const dx = pl.pos.x - ox, dz = pl.pos.z - oz, d = Math.hypot(dx, dz);
    if (d > range + pl.radius) return 'miss';
    if (pl.pos.y > e.pos.y + (e.height || 2) + 0.4) return 'miss';
    const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / (d || 1))));
    if (d > 0.9 && ang > THREE.MathUtils.degToRad(arc) / 2) return 'miss';
    return pl.receiveHit({ dmg: dmg * (this.game.level.def.power || 1), dir: new THREE.Vector3(dx, 0, dz).normalize(), attacker: e, unblockable, knock, heavy });
  }

  /** Area damage to the player (shockwaves, boulders). ring: only hits on the ring band. */
  areaVsPlayer(center, radius, dmg, { knock = 6, unblockable = true, ring = 0, attacker = null, groundOnly = false } = {}) {
    const pl = this.game.player;
    if (!pl.alive) return 'miss';
    if (groundOnly && pl.pos.y > 0.45 + (pl.groundY || 0)) return 'miss';
    const dx = pl.pos.x - center.x, dz = pl.pos.z - center.z, d = Math.hypot(dx, dz);
    if (ring) { if (Math.abs(d - radius) > ring) return 'miss'; }
    else if (d > radius + pl.radius) return 'miss';
    return pl.receiveHit({ dmg: dmg * (this.game.level.def.power || 1), dir: new THREE.Vector3(dx, 0, dz).normalize(), attacker, unblockable, knock, heavy: true });
  }
}
