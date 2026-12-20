// Lightweight 2.5D collision world: walkable rectangles, circle/box blockers,
// raised platforms, toggleable gates, and camera occlusion queries.
// Everything is analytic (no physics engine) so it stays cheap on phones.

export class WorldManager {
  constructor() { this.clear(); }

  clear() {
    this.walk = [];      // {x0,x1,z0,z1}
    this.circles = [];   // {x,z,r, cam:bool}
    this.boxes = [];     // {x0,x1,z0,z1, h (top height, Infinity = wall), cam:bool, id}
    this.gates = [];     // {x0,x1,z0,z1, active}
    this.heightFn = () => 0; // terrain (visual) height for camera checks
  }

  addWalk(x0, x1, z0, z1) { this.walk.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) }); }
  /**
   * Walk areas are shrunk by the character's radius so nobody clips a cliff. Two areas that merely touch
   * would each stop short of the shared edge, leaving an uncrossable strip between them. Call this once all
   * areas are added: it lays a doorway area across every shared edge, overlapping both sides.
   */
  linkWalks(reach = 4) {
    const base = this.walk.slice(), e = 0.01;
    for (let i = 0; i < base.length; i++) for (let j = i + 1; j < base.length; j++) {
      const a = base[i], b = base[j];
      const x0 = Math.max(a.x0, b.x0), x1 = Math.min(a.x1, b.x1), z0 = Math.max(a.z0, b.z0), z1 = Math.min(a.z1, b.z1);
      if (Math.abs(z1 - z0) < e && x1 - x0 > 1) this.walk.push({ x0, x1, z0: Math.max(Math.min(a.z0, b.z0), z0 - reach), z1: Math.min(Math.max(a.z1, b.z1), z0 + reach), link: true });
      else if (Math.abs(x1 - x0) < e && z1 - z0 > 1) this.walk.push({ z0, z1, x0: Math.max(Math.min(a.x0, b.x0), x0 - reach), x1: Math.min(Math.max(a.x1, b.x1), x0 + reach), link: true });
    }
  }
  addCircle(x, z, r, cam = true) { const c = { x, z, r, cam, active: true }; this.circles.push(c); return c; }
  addBox(x0, x1, z0, z1, h = Infinity, cam = true) { const b = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), h, cam, active: true }; this.boxes.push(b); return b; }
  addGate(x0, x1, z0, z1) { const g = { x0, x1, z0, z1, active: false }; this.gates.push(g); return g; }

  groundAt(x, z, y = 0) {
    let g = 0;
    for (const b of this.boxes) {
      if (!b.active || b.h === Infinity) continue;
      if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && y >= b.h - 0.45) g = Math.max(g, b.h);
    }
    return g;
  }

  inWalk(x, z, r) {
    for (const w of this.walk) if (x >= w.x0 + r && x <= w.x1 - r && z >= w.z0 + r && z <= w.z1 - r) return true;
    return false;
  }

  /** Resolve a character position in place (pos has x,y,z). */
  resolve(pos, r, flying = false) {
    // blockers
    for (const c of this.circles) {
      if (!c.active) continue;
      const dx = pos.x - c.x, dz = pos.z - c.z, d2 = dx * dx + dz * dz, rr = c.r + r;
      if (d2 < rr * rr) {
        const d = Math.sqrt(d2) || 0.001;
        pos.x = c.x + (dx / d) * rr; pos.z = c.z + (dz / d) * rr;
      }
    }
    for (const b of this.boxes) {
      if (!b.active) continue;
      if (b.h !== Infinity && (pos.y >= b.h - 0.45 || flying)) continue; // standing on / flying over it
      pushOutBox(pos, b, r);
    }
    for (const g of this.gates) if (g.active) pushOutBox(pos, g, r);
    if (flying) return;
    // keep inside the walkable union
    if (!this.inWalk(pos.x, pos.z, r)) {
      let best = null, bd = Infinity;
      for (const w of this.walk) {
        const cx = clamp(pos.x, w.x0 + r, w.x1 - r), cz = clamp(pos.z, w.z0 + r, w.z1 - r);
        const d = (cx - pos.x) ** 2 + (cz - pos.z) ** 2;
        if (d < bd) { bd = d; best = [cx, cz]; }
      }
      if (best) { pos.x = best[0]; pos.z = best[1]; }
    }
  }

  cameraBlocked(p) {
    if (p.y < this.heightFn(p.x, p.z) + 0.35) return true;
    for (const c of this.circles) {
      if (!c.active || !c.cam) continue;
      const dx = p.x - c.x, dz = p.z - c.z, rr = c.r + 0.25;
      if (dx * dx + dz * dz < rr * rr && p.y < (c.top ?? 12)) return true;
    }
    for (const b of this.boxes) {
      if (!b.active || !b.cam) continue;
      if (p.x > b.x0 - 0.2 && p.x < b.x1 + 0.2 && p.z > b.z0 - 0.2 && p.z < b.z1 + 0.2 && p.y < (b.h === Infinity ? (b.top ?? 8) : b.h + 0.2)) return true;
    }
    return false;
  }

  /** straight-line visibility on the ground plane (for AI) */
  lineClear(ax, az, bx, bz) {
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.8);
    for (let i = 1; i < steps; i++) {
      const t = i / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      for (const c of this.circles) if (c.active && (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) return false;
      for (const b of this.boxes) if (b.active && b.h === Infinity && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return false;
    }
    return true;
  }

  /** returns the obstacle hit (for the boss charge) */
  hitsObstacle(x, z, r) {
    for (const c of this.circles) if (c.active && (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + r) ** 2) return c;
    for (const b of this.boxes) if (b.active && b.h === Infinity && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return b;
    if (!this.inWalk(x, z, r)) return { wall: true };
    return null;
  }
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function pushOutBox(pos, b, r) {
  const cx = clamp(pos.x, b.x0, b.x1), cz = clamp(pos.z, b.z0, b.z1);
  const dx = pos.x - cx, dz = pos.z - cz, d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return;
  if (d2 > 1e-8) {
    const d = Math.sqrt(d2); pos.x = cx + (dx / d) * r; pos.z = cz + (dz / d) * r;
  } else {
    // inside: push out via nearest face
    const l = pos.x - b.x0, rr = b.x1 - pos.x, f = pos.z - b.z0, k = b.z1 - pos.z;
    const m = Math.min(l, rr, f, k);
    if (m === l) pos.x = b.x0 - r; else if (m === rr) pos.x = b.x1 + r; else if (m === f) pos.z = b.z0 - r; else pos.z = b.z1 + r;
  }
}
