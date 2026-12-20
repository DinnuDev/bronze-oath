import { Enemy } from './Enemy.js';
import { Harpy } from './Harpy.js';
import { Boss } from './BossController.js';
import { FIGHTS } from '../titans/fights.js';
import { BOSSES } from '../config/gameConfig.js';

// Spawning (with per-type object pools), attack-token budget so only a couple of enemies
// commit to attacks at once, separation steering, and queries.
export class EnemyManager {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.pools = {};
    this.tokens = new Set();
    this.maxTokens = 2;
  }

  spawn(type, pos, opts = {}) {
    const kind = opts.kind || 'cyclops', key = type === 'cyclops' ? type + ':' + kind : type, pool = (this.pools[key] ||= []);
    if (type !== 'cyclops') opts = { hpMul: this.game.level?.def?.power || 1, ...opts };
    let e = pool.pop();
    if (!e) e = type === 'harpy' ? new Harpy(this.game) : type === 'cyclops' ? new Boss(this.game, kind) : new Enemy(this.game, type);
    e.poolKey = key; e.removed = false;
    e.spawn(pos, opts);
    this.game.scene.add(e.obj);
    this.list.push(e);
    if (opts.fx) { this.game.particles.burst('smoke', pos, 20, { size: 1.2 }); this.game.particles.burst('ghost', pos, 12); this.game.audio.play('fire', { at: pos, vol: 0.5 }); }
    return e;
  }

  /** the chapter's giant: one boss, plus the parts of it that can be struck */
  spawnTitan(kind, pos, opts) {
    const key = 'titan:' + kind, e = (this.pools[key] ||= []).pop() || new FIGHTS[kind](this.game, { kind, ...BOSSES[kind] });
    this.list.push(e); e.spawn(pos, opts); this.game.scene.add(e.obj); return e;
  }
  /** free the memory of giants that belong to another chapter */
  dropTitans() { for (const k in this.pools) if (k.startsWith('titan:')) { for (const e of this.pools[k]) e.dispose(); delete this.pools[k]; } }

  requestToken(e) {
    if (e.hasToken) return true;
    const max = this.game.boss?.alive ? 1 : this.maxTokens;
    if (this.tokens.size >= max) return false;
    this.tokens.add(e); e.hasToken = true; return true;
  }
  releaseToken(e) { this.tokens.delete(e); e.hasToken = false; }

  separation(e) {
    let x = 0, z = 0;
    for (const o of this.list) {
      if (o === e || !o.alive || o.ghost) continue;
      const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, d2 = dx * dx + dz * dz, r = e.radius + o.radius + 0.6;
      if (d2 < r * r && d2 > 1e-6) { const d = Math.sqrt(d2), f = (r - d) / r * 3; x += (dx / d) * f; z += (dz / d) * f; }
    }
    return { x, z };
  }

  nearest(pos, maxD = Infinity) {
    let best = null, bd = maxD;
    for (const e of this.list) {
      if (!e.alive || e.ghost || e.spawning) continue;
      const d = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  aliveCount(filter) { return this.list.filter((e) => e.alive && (!filter || filter(e))).length; }
  anyEngaged() { return this.list.some((e) => e.alive && !['idle', 'patrol', 'dormant'].includes(e.state)); }

  update(dt) {
    const pl = this.game.player, eye = this.game.stage || pl.pos;
    for (const e of this.list) {
      // distance culling: far, unaware enemies sleep (no AI, no animation, not drawn)
      if (e.giant) { e.obj.visible = !e.hidden && Math.hypot(e.home.x - eye.x, e.home.z - eye.z) < 190; if (e.obj.visible) e.update(dt); continue; }
      const d = Math.hypot(e.pos.x - eye.x, e.pos.z - eye.z);
      const asleep = d > (e.type === 'cyclops' ? 75 : 62) && ['idle', 'patrol', 'dormant'].includes(e.state) && e.alive;
      e.obj.visible = !asleep && !e.removed && (e.obj.visible || !e.dead);
      if (asleep) continue;
      e.update(dt);
    }
    // hard separation so bodies do not overlap (and do not overlap the player)
    for (let i = 0; i < this.list.length; i++) {
      const a = this.list[i]; if (!a.alive || a.ghost) continue;
      for (let j = i + 1; j < this.list.length; j++) {
        const b = this.list[j]; if (!b.alive || b.ghost || (a.fixed && b.fixed) || Math.abs(a.pos.y - b.pos.y) > 3) continue;
        push(a, b, a.fixed ? 1 : b.fixed ? 0 : 0.5);
      }
      if (pl.alive && Math.abs(pl.pos.y - a.pos.y) < 1.5) push(a, pl, a.state === 'down' ? 0 : a.type === 'cyclops' || a.fixed ? 1 : a.type === 'sentinel' ? 0.8 : 0.4);
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      if (e.removed) { this.game.scene.remove(e.obj); this.list.splice(i, 1); (this.pools[e.poolKey] ||= []).push(e); }
    }
  }

  clear() {
    for (const e of this.list) { this.game.scene.remove(e.obj); e.alive = false; e.removed = true; if (e.rock) e.rock.visible = false; this.game.hud?.removeMarker(e); if (e.type === 'limb') continue; e.stop?.(); e.leave?.(); (this.pools[e.poolKey] ||= []).push(e); }
    this.list.length = 0;
    this.tokens.clear();
  }
}

function push(a, b, share) {
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d2 = dx * dx + dz * dz, r = a.radius + b.radius;
  if (d2 >= r * r || d2 < 1e-8) return;
  const d = Math.sqrt(d2), o = (r - d);
  const nx = dx / d, nz = dz / d;
  a.pos.x -= nx * o * (1 - share); a.pos.z -= nz * o * (1 - share);
  b.pos.x += nx * o * share; b.pos.z += nz * o * share;
}
