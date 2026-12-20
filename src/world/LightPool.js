import * as THREE from 'three';

// Braziers, lava, vents, laurels and the boss's eye are *emitters*, not real lights. A small, constant set of
// real point lights follows the ones that matter most near the camera. That keeps shaders cheap, and because
// the number of lights never changes, nothing is ever recompiled in the middle of a fight.

export class Emitter extends THREE.Object3D {
  constructor(color, intensity = 1, distance = 10, decay = 2) {
    super();
    this.color = new THREE.Color(color); this.intensity = intensity; this.distance = distance; this.decay = decay; this.isEmitter = true;
  }
}
const p = new THREE.Vector3();

export class LightPool {
  constructor(scene, count) {
    this.scene = scene; this.t = 0;
    this.slots = Array.from({ length: count }, () => { const l = new THREE.PointLight(0xffffff, 0, 12, 2); scene.add(l); return { l, e: null, gain: 0, want: null }; });
  }
  update(dt, cam) {
    if ((this.t -= dt) <= 0) {
      this.t = 0.15;
      const list = [];
      this.scene.traverseVisible((o) => { if (o.isEmitter && o.intensity > 0.05) { o.getWorldPosition(p); const d = p.distanceTo(cam); if (d < o.distance + 32) list.push([o.intensity * o.distance / (4 + d * d), o]); } });
      list.sort((a, b) => b[0] - a[0]);
      const keep = new Set(list.slice(0, this.slots.length).map((x) => x[1]));
      for (const s of this.slots) { if (keep.has(s.e)) { s.want = s.e; keep.delete(s.e); } else s.want = null; }
      for (const s of this.slots) if (!s.want) { const n = keep.values().next().value; if (n) { s.want = n; keep.delete(n); } }
    }
    for (const s of this.slots) {
      if (s.e !== s.want) { s.gain -= dt * 5; if (s.gain <= 0) { s.gain = 0; s.e = s.want; } } else if (s.e) s.gain = Math.min(1, s.gain + dt * 4);
      if (s.e) { s.e.getWorldPosition(s.l.position); s.l.color.copy(s.e.color); s.l.distance = s.e.distance; s.l.decay = s.e.decay; s.l.intensity = s.e.intensity * s.gain; } else s.l.intensity = 0;
    }
  }
}
