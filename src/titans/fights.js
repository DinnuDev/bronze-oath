import * as THREE from 'three';
import { Titan, Looming, V } from './Titan.js';
import { WyrmBody } from './WyrmBody.js';

const clamp = THREE.MathUtils.clamp, tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
let haloTex; const halo = () => { if (haloTex) return haloTex; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.25, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return (haloTex = new THREE.CanvasTexture(c)); };
const coin = () => Math.random() < 0.5;

/** a glowing shaft between two points: gaze, moonlight, lightning */
export class Beam {
  constructor(parent, color, r = 0.5) {
    this.m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 14, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(color) }, a: { value: 1 }, t: { value: 0 } },
      vertexShader: 'varying vec3 vN, vV; varying float vL; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; vL = position.z; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 c; uniform float a, t; varying vec3 vN, vV; varying float vL; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float k = pow(f, 1.6) * (0.75 + 0.25 * sin(vL * 60.0 - t * 22.0)); gl_FragColor = vec4(mix(c, vec3(1.0), pow(f, 6.0)) * 1.6, k * a); }' }));
    this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = 9; parent.add(this.m);
  }
  set(a, b, t = 0, alpha = 1) { this.m.visible = alpha > 0.01; this.m.position.copy(a); this.m.lookAt(b); this.m.scale.set(1, 1, a.distanceTo(b)); this.m.material.uniforms.t.value = t; this.m.material.uniforms.a.value = alpha; }
  off() { this.m.visible = false; }
}

// I ------------------------------------------------------------------ the mountain stands up
export class Oreios extends Looming {
  build() {
    super.build(); this.follow = 1;
    // three steam vents in the court: a fist that lands on one is scalded and cracks
    const disc = new THREE.CircleGeometry(1.6, 28).rotateX(-Math.PI / 2), ring = new THREE.RingGeometry(1.6, 2.1, 32).rotateX(-Math.PI / 2);
    this.vents = [0, 1, 2].map(() => {
      const g = new THREE.Group(), core = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: 0.85, depthWrite: false })), edge = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
      core.position.y = 0.04; edge.position.y = 0.05; g.add(core, edge); this.obj.add(g); return { g, core, edge, cool: 0 };
    });
  }
  spawn(pos, o) {
    super.spawn(pos, o); const A = this.A, S = this.body.scale, z = clamp(this.home.z + S * 0.8, A.z0 + 4, A.z1 - 4), w = A.x1 - A.x0;
    this.vents.forEach((v, i) => { v.x = clamp(this.home.x + (i - 1) * w * 0.3, A.x0 + 4, A.x1 - 4); v.z = z + (i === 1 ? 4 : 0); v.cool = 0; v.g.position.set(v.x, 0, v.z); v.g.visible = false; });
    return this;
  }
  begin() { this.num(this.body, 'lookW', 1, 1.5); this.num(this.body, 'pitch', this.def.lean, 2); for (const v of this.vents) v.g.visible = true; this.game.hud.hint('Stand on a steaming vent as his fist comes down, then roll clear. The heat cracks the stone.'); super.begin(); }
  live(dt) {
    super.live(dt); const g = this.game, t = g.time;
    for (const v of this.vents) {
      if (!v.g.visible) continue; v.cool = Math.max(0, v.cool - dt); const hot = v.cool <= 0, k = hot ? 0.75 + Math.sin(t * 4 + v.x) * 0.2 : 0.12;
      v.core.material.opacity = k; v.edge.material.opacity = hot ? 0.6 : 0.1;
      if (hot && Math.random() < 0.5) g.particles.burst('smoke', { x: v.x + (Math.random() - 0.5) * 2, y: 0.3, z: v.z + (Math.random() - 0.5) * 2 }, 1, { size: 1.3 });
      if (hot && Math.random() < 0.25) g.particles.burst('ember', { x: v.x, y: 0.2, z: v.z }, 1);
    }
  }
  /** a fist landing on a live vent is scalded: it breaks and the mountain bellows */
  ventCheck(at, s) {
    const v = this.vents.find((q) => q.g.visible && q.cool <= 0 && Math.hypot(q.x - at.x, q.z - at.z) < 3.4), l = this.fist[s];
    if (!v || l.broken) return false; const g = this.game;
    v.cool = 16; l.hp = 0; l.broken = true; this.onBreak(l); this.hurt(60);
    g.particles.burst('fire', { x: v.x, y: 0.4, z: v.z }, 50, { speed: 10, size: 0.9, spread: 1.2 }); g.particles.burst('smoke', { x: v.x, y: 1, z: v.z }, 20, { size: 2 });
    g.audio.play('fire', { at: v, vol: 1.4 }); g.audio.play('roar', { vol: 1.2, pitch: (this.def.voice || 0.6) * 1.3 }); g.hud.floatText(l.pos, 'Scalded!', 'parry', 4); g.slowmo(0.4, 0.5);
    return true;
  }
  impact(at, s) { this.ventCheck(at, s); if (this.phase >= 2) this.run(this.fissure(at)); }
  cleanup() { for (const v of this.vents) v.g.visible = false; }
  /** the ground splits from the fist toward the hero */
  *fissure(at) { const p = this.player.pos, d = V(p.x - at.x, 0, p.z - at.z).normalize(); for (let i = 1; i < 6; i++) { const q = this.inArena(V(at.x + d.x * (2.5 + i * 3.1), 0, at.z + d.z * (2.5 + i * 3.1))); this.warn(q, 1.8, 0.7, 0xff5a18); this.run(this.gush(q)); yield 0.13; } }
  *gush(q) { yield 0.7; this.quake(q, 1.8, 12, { shake: 0.12, dust: 6, sound: 'fire', ring: 0xff7a30, knock: 5 }); this.game.particles.burst('fire', { x: q.x, y: 0.3, z: q.z }, 14, { speed: 8, size: 0.6 }); }
  *clap() {
    const A = this.A, S = this.body.scale, p = this.player.pos, at = this.inArena(V(p.x, 0, Math.min(p.z, this.root.z + S * 0.95)));
    for (const s of ['L', 'R']) { this.hand[s].ready = false; this.to(this.hand[s], V(at.x + (s === 'L' ? 3 : -3), S * 0.75, at.z - 3), 1.1); } this.warn(at, 5.5, 1.5); yield 1.35;
    for (const s of ['L', 'R']) this.to(this.hand[s], V(at.x + (s === 'L' ? 2.4 : -2.4), S * 0.03, at.z), 0.15, (u) => u * u); yield 0.15; this.quake(at, 5.5, 34, { shake: 1.2, dust: 90 });
    for (const s of ['L', 'R']) this.ventCheck(V(at.x + (s === 'L' ? 2.4 : -2.4), 0, at.z), s);
    const ring = { r: 5, hit: false }; this.game.fx.shockwave(at, 26, 1.7, 0xff7030); this.tween(1.7, (u) => { const r = u * 26; if (!ring.hit && r > 5 && this.game.combat.areaVsPlayer(at, r, 14, { knock: 8, ring: 0.7, attacker: this, groundOnly: true }) !== 'miss') ring.hit = true; }, (u) => u);
    for (const s of ['L', 'R']) if (!this.fist[s].broken) this.fist[s].open(); yield 3.2; for (const s of ['L', 'R']) { this.fist[s].open(false); this.relax(s); } yield 0.7;
  }
  *fight() {
    yield 1; let n = 0;
    while (this.alive) {
      while (!this.bothBroken) {
        const s = this.fist.L.broken ? 'R' : this.fist.R.broken ? 'L' : this.player.pos.x > this.root.x ? 'L' : 'R', k = n++ % (this.round ? 5 : 4);
        if (k === 2) yield* this.sweep(coin() ? 'L' : 'R'); else if (k === 3) { this.game.audio.play('roar', { pitch: 0.5 }); yield* this.rain(8 + this.round * 4); yield 1; } else if (k === 4) yield* this.clap(); else yield* this.slam(s, { hold: 3 - this.round * 0.3, t: 1.2 - this.round * 0.12 });
      }
      yield* this.collapse(8.5); if (this.round === 1) this.adds([['bone', 0.2, 0.7], ['bone', 0.8, 0.7], ['raider', 0.5, 0.9]]); else if (this.round === 2) this.adds([['sentinel', 0.5, 0.8], ['bone', 0.15, 0.6]]);
    }
  }
}

// II ----------------------------------------------------------------- she must not be looked at
export class Goddess extends Looming {
  build() {
    super.build(); this.def.hand = 'Marble hand'; this.gaze = new Beam(this.obj, 0x9cc8ff, 0.7); this.mirrors = []; this.gazeAt = V(0, 0, 0);
    const A = this.game.assets, disc = new THREE.CylinderGeometry(1.5, 1.5, 0.12, 40).rotateX(Math.PI / 2), rim = new THREE.TorusGeometry(1.5, 0.13, 10, 44), post = new THREE.CylinderGeometry(0.1, 0.22, 1.7, 14).translate(0, 0.85, 0), base = new THREE.CylinderGeometry(0.75, 0.95, 0.3, 20).translate(0, 0.15, 0), face = new THREE.MeshStandardMaterial({ color: 0xdfe8ff, metalness: 1, roughness: 0.06, emissive: 0x6ca0ff, emissiveIntensity: 0.05 });
    for (let i = 0; i < 3; i++) { const g = new THREE.Group(), h = new THREE.Group(); h.position.y = 3.0; const d = new THREE.Mesh(disc, [A.mat.goldT, face.clone(), A.mat.bronzeT]); h.add(d, new THREE.Mesh(rim, A.mat.gold)); g.add(new THREE.Mesh(post, A.mat.gold), new THREE.Mesh(base, A.mat.gold), h); g.traverse((o) => { o.castShadow = true; }); this.obj.add(g); this.mirrors.push({ g, h, lit: 0, glow: d.material[1], moon: new Beam(this.obj, 0xa8c8ff, 0.5), ray: new Beam(this.obj, 0xa8c4ff, 0.22) }); }
  }
  spawn(pos, o) {
    super.spawn(pos, o); const A = this.A, w = this.game.world, places = [[0.14, 0.52], [0.5, 0.86], [0.86, 0.52]];
    this.mirrors.forEach((m, i) => { m.x = A.x0 + (A.x1 - A.x0) * places[i][0]; m.z = A.z0 + (A.z1 - A.z0) * places[i][1]; m.lit = 0; m.g.position.set(m.x, 0, m.z); m.h.rotation.set(0, i * 1.3 + 0.8, 0); m.col ||= w.addCircle(m.x, m.z, 0.9, false);
      if (!m.it) { m.it = { x: m.x, z: m.z, r: 3, prompt: 'Turn the mirror on her', enabled: () => this.state === 'engage' && m.lit <= 0, danger: true, use: () => { m.lit = 40 - this.round * 2; this.game.audio.play('laurel', { vol: 0.7 }); this.check(); } }; this.game.level.interactables.push(m.it); } });
    return this;
  }
  rest() { this.root.set(this.home.x, this.def.stand, this.home.z); this.body.obj.visible = true; this.body.lookW = 0; this.body.pitch = 0.12; this.relax('L'); this.relax('R'); for (const s of ['L', 'R']) this.hand[s].set(this.home.x + (s === 'L' ? 5 : -5), this.body.scale * 0.42, this.home.z + 4); }
  rise() { this.num(this.body, 'lookW', 1, 2.2); this.num(this.body, 'heat', 0.08, 2); }
  live(dt) {
    super.live(dt); const t = this.game.time, head = this.body.head;
    for (const m of this.mirrors) {
      m.lit = Math.max(0, m.lit - dt); const on = m.lit > 0, c = tmp.set(m.x, 3, m.z); m.glow.emissiveIntensity += ((on ? 1.6 : 0.05) - m.glow.emissiveIntensity) * Math.min(1, dt * 5);
      const want = Math.atan2(this.root.x - m.x, this.root.z - m.z); if (on) { let d = (want - m.h.rotation.y) % 6.283; if (d > 3.1416) d -= 6.283; if (d < -3.1416) d += 6.283; m.h.rotation.y += d * Math.min(1, dt * 4); m.h.rotation.x = -0.35; } else m.h.rotation.y += dt * 0.12;
      m.moon.set(tmp2.set(m.x + 6, 40, m.z + 9), c, t, 0.14 + (on ? 0.12 : 0)); if (on) m.ray.set(c, tmp2.copy(head).add(V(0, -1, 1)), t, this.state === 'stagger' ? 0.15 : 0.6); else m.ray.off();
    }
    if (this.state !== 'engage' || !this.gazing) this.gaze.off();
  }
  check() { const n = this.mirrors.filter((m) => m.lit > 0).length; this.game.hud.toast(n < 3 ? `${n} of 3 mirrors lit` : 'The moon finds her!', 'laurel'); }
  get blinded() { return this.mirrors.every((m) => m.lit > 0); }
  /** a stare that follows the hero across the floor; stone columns stop it */
  *stare(sec) {
    const g = this.game, p = this.player; this.gazeAt.set(p.pos.x + (coin() ? 12 : -12), 0, p.pos.z + 4); this.eyeLight.intensity = 120; g.audio.play('checkpoint', { vol: 0.8 }); this.warn(this.gazeAt, 2, 1.1, 0x9cc8ff); yield 1.1; this.gazing = true; let t = 0, tick = 0;
    this.tween(sec, () => { if (!this.gazing) return; const dt = g.dt || 0.016; t += dt; tick -= dt; const d = tmp2.set(p.pos.x - this.gazeAt.x, 0, p.pos.z - this.gazeAt.z), l = d.length(), sp = (3.2 + this.round * 0.5) * dt; if (l > 0.01) this.gazeAt.addScaledVector(d, Math.min(1, sp / l));
      const e = tmp.copy(this.body.head); e.z += this.body.scale * 0.09; const from = V(e.x, 0, e.z), clear = g.world.lineClear(from.x, from.z, this.gazeAt.x, this.gazeAt.z), at = V(this.gazeAt.x, 0.05, this.gazeAt.z); if (!clear) { for (let k = 0; k < 30; k++) { const q = from.clone().lerp(V(this.gazeAt.x, 0, this.gazeAt.z), k / 30); if (g.world.hitsObstacle(q.x, q.z, 0.1)?.r) { at.set(q.x, e.y * (1 - k / 30), q.z); break; } } }
      this.gaze.set(e, at, g.time, 1); g.particles.burst('azure', at, 2, { size: 0.4 }); if (clear && l < 1.9 && tick <= 0) { tick = 0.4; p.iframes = Math.min(p.iframes, 0); p.receiveHit({ dmg: 7 * (g.level.def.power || 1), dir: V(0, 0, 1), attacker: null, unblockable: true, knock: 2 }); } }, (u) => u);
    yield () => (t += 0) >= sec - 0.1 || this.blinded; this.gazing = false; this.eyeLight.intensity = 30; yield 0.6;
  }
  *silence() { const g = this.game, at = V(this.root.x, 0, this.A.z0 + 6); for (let i = 0; i < 2 + this.round; i++) { g.audio.play('checkpoint', { vol: 0.6 }); g.fx.shockwave(at, 60, 2.6, 0x9cc8ff); let hit = false; this.tween(2.6, (u) => { if (!hit && g.combat.areaVsPlayer(at, u * 60, 13, { knock: 9, ring: 0.8, attacker: null, groundOnly: true }) !== 'miss') hit = true; }, (u) => u); yield 1.15; } yield 1.4; }
  *shatter() { const m = this.mirrors.filter((x) => x.lit > 0).sort((a, b) => b.lit - a.lit)[0]; if (!m || m.z > this.root.z + this.body.scale * 1.5) return; const s = m.x > this.root.x ? 'L' : 'R', h = this.hand[s], S = this.body.scale; h.ready = false; this.to(h, V(m.x, S * 0.7, m.z - 3), 1.1); this.warn(V(m.x, 0, m.z), 3.6, 1.7, 0x9cc8ff); yield 1.6; if (this.blinded) { this.relax(s); return; } this.to(h, V(m.x, S * 0.16, m.z), 0.2); yield 0.2; this.quake(V(m.x, 0, m.z), 3.6, 24, { shake: 0.7 }); m.lit = 0; this.fist[s].open(); yield 2; this.fist[s].open(false); this.relax(s); }
  *fight() {
    yield 0.6; this.game.hud.hint('Her gaze burns. Keep a column between you, and turn the three mirrors on her.'); let n = 0;
    while (this.alive) {
      const k = n++ % 4; if (!this.blinded) { if (k === 0 || k === 2) yield* this.stare(5.5); else if (k === 1) yield* this.silence(); else if (this.round && n % 8 === 0) yield* this.shatter(); else yield* this.slam(this.player.pos.x > 0 ? 'L' : 'R', { hold: 2.2 }); }
      if (this.blinded) { this.gazing = false; yield* this.collapse(9); for (const m of this.mirrors) m.lit = 0; this.adds(this.round === 1 ? [['sentinel', 0.5, 0.75]] : [['sentinel', 0.2, 0.7], ['sentinel', 0.8, 0.7]]); }
    }
  }
}

// III ---------------------------------------------------------------- the thing under the sand
export class Wyrm extends Titan {
  build() {
    this.worm = new WyrmBody(this.game, this.game.assets.titans.wyrm, this.def.size); this.obj.add(this.worm.obj); this.jawl = this.limb('Skull', { radius: 2.8, height: 4 }); this.jawl.mul = 1.4; this.neck = this.limb('Neck', { radius: 2.2, height: 12, air: true }); this.neck.mul = 0.6; this.H = this.worm.head;
    const A = this.game.assets, wood = A.mat.woodDark, br = A.mat.bronzeT; this.guns = [];
    for (let i = 0; i < 3; i++) { const g = new THREE.Group(), top = new THREE.Group(), add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, dst = top) => { if (!geo.attributes.color) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3)); const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; dst.add(o); return o; };
      add(new THREE.CylinderGeometry(0.25, 0.5, 1.5, 10), wood, 0, 0.75, 0, 0, 0, 0, g); for (const a of [0, 2.1, 4.2]) add(new THREE.BoxGeometry(0.22, 0.2, 2), wood, Math.sin(a) * 0.9, 0.2, Math.cos(a) * 0.9, 0.25, a, 0, g); add(new THREE.BoxGeometry(0.5, 0.35, 4.2), wood, 0, 0, 0); for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.07, 0.15, 2.5, 8), br, s * 1.1, 0.1, 1.5, 0, 0, s * 1.25); add(new THREE.CylinderGeometry(0.025, 0.025, 2.9, 5), A.mat.rope, s * 1.1, 0.1, 0.1, Math.PI / 2, 0, s * -0.85); }
      const bolt = new THREE.Group(); add(new THREE.CylinderGeometry(0.07, 0.07, 4, 8), wood, 0, 0.28, 0.4, Math.PI / 2, 0, 0, bolt); add(new THREE.ConeGeometry(0.2, 0.8, 4), br, 0, 0.28, 2.7, Math.PI / 2, 0, 0, bolt); top.add(bolt); top.position.y = 1.75; g.add(top); this.obj.add(g); this.guns.push({ g, top, bolt, cool: 0 }); }
    this.chain = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6).translate(0, 0.5, 0).rotateX(Math.PI / 2), A.mat.iron); this.chain.visible = false; this.chain.frustumCulled = false; this.obj.add(this.chain);
  }
  spawn(pos, o) {
    super.spawn(pos, o); const A = this.A; this.H.pos.set(this.home.x, -14, this.home.z); this.H.dir.set(0, 0, 1); this.worm.fill(); this.mode = 'under'; this.pin = null; this.obj.visible = true;
    this.guns.forEach((m, i) => { const [fx, fz] = [[0.08, 0.35], [0.92, 0.35], [0.5, 0.95]][i]; m.x = A.x0 + (A.x1 - A.x0) * fx; m.z = A.z0 + (A.z1 - A.z0) * fz; m.g.position.set(m.x, 0, m.z); m.cool = 0; m.col ||= this.game.world.addCircle(m.x, m.z, 1.1, false);
      if (!m.it) { m.it = { x: m.x, z: m.z, r: 3.2, prompt: 'Fire the harpoon', danger: true, enabled: () => this.state === 'engage' && m.cool <= 0, use: () => this.harpoon(m) }; this.game.level.interactables.push(m.it); } });
    return this;
  }
  rise() { this.run(this.entrance()); }
  *entrance() { const c = V(0, 0, (this.A.z0 + this.A.z1) / 2 - 6); yield* this.breach(c, V(0, 0, 1), 0.7); this.rear = true; yield* this.stand(c, 1.4); }
  live(dt) {
    const g = this.game, H = this.H, w = this.worm; w.update(dt, g.time); this.pos.set(H.pos.x, 0, H.pos.z); this.eyeLight.position.copy(H.pos);
    this.jawl.pos.set(H.pos.x, Math.max(0, H.pos.y - 2.4), H.pos.z); w.at(5, tmp); this.neck.pos.set(tmp.x, Math.max(0, tmp.y - 6), tmp.z);
    if (H.pos.y < 0 && H.pos.y > -9 && this.state !== 'dormant' && Math.random() < 0.7) { g.particles.burst('dust', { x: H.pos.x, y: 0.1, z: H.pos.z }, 5, { speed: 3, size: 1.5 }); if (Math.random() < 0.1) g.camera.shake(0.06); }
    for (const m of this.guns) { m.cool = Math.max(0, m.cool - dt); m.bolt.visible = m.cool <= 0; const up = H.pos.y > 2 ? H.pos : tmp.set(0, 6, this.home.z); m.top.lookAt(up.x, up.y, up.z); }
    if (this.pin) { tmp.set(this.pin.x, 1.8, this.pin.z); this.chain.position.copy(tmp); this.chain.lookAt(H.pos); this.chain.scale.set(1, 1, tmp.distanceTo(H.pos)); }
    // its flank is a moving wall
    if (this.alive && this.state === 'engage' && this.mode !== 'pinned') { const p = this.player.pos; if (p.y < 4) for (let i = 2; i < w.n; i += 2) { w.at(i, tmp2); if (tmp2.y > -0.5 && tmp2.y < 3.5 && Math.hypot(tmp2.x - p.x, tmp2.z - p.z) < w.radius(i) + 0.5) { this.player.receiveHit({ dmg: 12 * (g.level.def.power || 1), dir: V(p.x - tmp2.x, 0, p.z - tmp2.z).normalize(), attacker: null, unblockable: true, knock: 12 }); break; } } }
  }
  fly(points, sec, e) { const c = new THREE.CatmullRomCurve3(points), H = this.H; return this.tween(sec, (u) => { c.getPoint(u, tmp); H.dir.subVectors(tmp, H.pos); if (H.dir.lengthSq() < 1e-6) H.dir.copy(c.getTangent(u)); H.pos.copy(tmp); }, e || ((u) => u)); }
  *under(to, sec) { this.mode = 'under'; const H = this.H; H.jaw = 0; yield this.fly([H.pos.clone(), V((H.pos.x + to.x) / 2, -9, (H.pos.z + to.z) / 2), V(to.x, -8, to.z)], sec); }
  /** out of the ground in a leap and back into it */
  *breach(at, dir, sec = 1.5) { const g = this.game; this.warn(at, 4.6, 1.2); yield 1.15; this.mode = 'leap'; this.quake(at, 4.6, 26, { shake: 1, dust: 90, knock: 15 }); g.audio.play('roar', { at, pitch: 0.75, vol: 1.2 }); this.H.jaw = 1; return sec; }
  *leap() {
    const p = this.player.pos, A = this.A, a = Math.random() * 6.28, from = this.inArena(V(p.x + Math.sin(a) * 4, 0, p.z + Math.cos(a) * 4)); yield* this.under(from, 1.5); yield* this.breach(from); const d = V(Math.sin(a + 2.6), 0, Math.cos(a + 2.6)), to = this.inArena(V(from.x + d.x * 22, 0, from.z + d.z * 22)); this.warn(to, 4.6, 1.7);
    yield this.fly([V(from.x, -8, from.z), V(from.x, 4, from.z), V((from.x + to.x) / 2, 13, (from.z + to.z) / 2), V(to.x, 4, to.z), V(to.x, -8, to.z)], 2) * 0.8; this.quake(to, 4.6, 26, { shake: 1, dust: 90, knock: 15 }); this.H.jaw = 0; yield 1.3;
  }
  *stand(at, sec) { // rears up and looks round: the harpoons' moment
    const H = this.H; this.mode = 'stand'; this.fly([V(at.x, -8, at.z), V(at.x, 5, at.z - 1), V(at.x, 11, at.z - 2), V(at.x, 12.5, at.z + 2)], 1.1, (u) => u * (2 - u)); yield 1.1; this.neck.open(); const base = V(at.x, 12.5, at.z + 2);
    this.tween(sec, () => { if (this.mode !== 'stand') return; const t = this.game.time, p = this.player.pos; H.pos.set(base.x + Math.sin(t * 1.1) * 2.5, base.y + Math.sin(t * 1.7) * 0.8, base.z + Math.cos(t * 0.9) * 1.5); H.dir.lerp(tmp.set(p.x - H.pos.x, -H.pos.y * 0.9, p.z - H.pos.z).normalize(), 0.12); H.free = true; }, (u) => u);
  }
  *spit(n) { const g = this.game, H = this.H; for (let i = 0; i < n && this.mode === 'stand'; i++) { H.jaw = 1; const p = this.player, at = this.inArena(V(p.pos.x + p.vel.x * 0.7 + (Math.random() - 0.5) * 3, 0, p.pos.z + p.vel.z * 0.7 + (Math.random() - 0.5) * 3)); this.warn(at, 2.2, 1.1, 0xffa030); const f = H.pos.clone().addScaledVector(H.dir, 4); this.tween(1.1, (u) => { tmp.lerpVectors(f, at, u); tmp.y += Math.sin(u * Math.PI) * 5; g.particles.burst('fire', tmp, 3, { size: 0.9, spread: 0.3 }); if (u >= 1) { this.quake(at, 2.2, 15, { shake: 0.25, dust: 10, sound: 'fire', ring: 0xffa030, knock: 6 }); g.particles.burst('fire', { x: at.x, y: 0.3, z: at.z }, 24, { speed: 7, size: 0.6 }); } }, (u) => u); yield 0.25; H.jaw = 0.2; yield 0.35; } }
  harpoon(m) {
    const g = this.game, H = this.H; m.cool = 14; g.audio.play('whoosh', { at: m, pitch: 0.5, vol: 1.5 }); g.camera.shake(0.3); const ok = this.mode === 'stand', f = V(m.x, 2, m.z), bolt = m.bolt.clone(); bolt.visible = true; g.scene.add(bolt); (this.debris ||= new Set()).add(bolt);
    this.tween(0.32, (u) => { bolt.position.lerpVectors(f, ok ? H.pos : tmp.set(this.home.x, 14, this.home.z - 20), u); bolt.lookAt(H.pos); if (u >= 1) { g.scene.remove(bolt); this.debris.delete(bolt); if (ok && this.mode === 'stand') { this.pin = m; this.chain.visible = true; this.mode = 'hit'; this.hurt(100); g.audio.play('roar', { pitch: 1.1, vol: 1.3 }); g.camera.shake(0.8); } else g.hud.toast('It must be standing', 'warn'); } }, (u) => u);
  }
  *pinned() {
    const g = this.game, H = this.H, m = this.pin, A = this.A; this.setState('stagger'); this.neck.open(false); const c = V((A.x0 + A.x1) / 2, 0, (A.z0 + A.z1) / 2), at = this.inArena(V(H.pos.x + (m.x - H.pos.x) * 0.45, 0, H.pos.z + (m.z - H.pos.z) * 0.45)), d = V(m.x - at.x, 0, m.z - at.z).normalize(); this.warn(at, 5, 0.9, 0xffe0a0); H.free = false; this.fly([H.pos.clone(), V((H.pos.x + at.x) / 2, 9, (H.pos.z + at.z) / 2), V(at.x, 1.9, at.z), V(at.x + d.x * 1.5, 1.9, at.z + d.z * 1.5)], 0.95, (u) => u * u); yield 0.95; this.mode = 'pinned'; H.dir.copy(d); H.free = true; this.quake(at, 4.5, 8, { shake: 1.1, dust: 90 }); this.jawl.open(); H.jaw = 0.5; g.hud.hint('It is down. Strike the skull!'); g.level.dropHealth(at, 'bossStagger'); yield 6.5;
    this.jawl.open(false); this.pin = null; this.chain.visible = false; H.free = false; H.jaw = 1; this.setState('engage'); g.audio.play('roar', { pitch: 0.8, vol: 1.2 }); g.combat.areaVsPlayer(at, 7, 5, { knock: 15, attacker: this }); this.mode = 'leap'; yield this.fly([H.pos.clone(), V(at.x + d.x * 4, 7, at.z + d.z * 4), V(at.x + d.x * 9, 3, at.z + d.z * 9), V(at.x + d.x * 10, -8, at.z + d.z * 10)], 1.5); this.round++;
  }
  /** circles under the hero, drawing the ring tighter */
  *coil() { const A = this.A, c = this.inArena(V(this.player.pos.x, 0, this.player.pos.z)), n = 7; yield* this.under(V(c.x + 11, 0, c.z), 1.4); for (let i = 0; i < n; i++) { const a = i * 0.9, r = 11 - i * 1.3, q = this.inArena(V(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r)); this.warn(q, 2.4, 0.9); this.run(this.geyser(q)); this.to(this.H.pos, V(q.x, -7, q.z), 0.35); yield 0.33; } yield 1; }
  *geyser(q) { yield 0.9; this.quake(q, 2.4, 14, { shake: 0.3, dust: 30, knock: 9 }); }
  *fight() {
    yield 0.4; this.game.hud.hint('When it rears up, fire a harpoon to drag it down.'); let n = 0;
    while (this.alive) {
      const k = n++ % 3; if (k === 0) { yield* this.leap(); if (this.phase >= 2) yield* this.leap(); } else if (k === 1) { if (this.phase >= 2) yield* this.coil(); else yield* this.leap(); }
      else { const A = this.A, c = V((A.x0 + A.x1) / 2 + (Math.random() - 0.5) * 14, 0, A.z0 + (A.z1 - A.z0) * (0.25 + Math.random() * 0.3)); yield* this.under(c, 1.5); yield* this.breach(c); yield* this.stand(c, 8); for (let i = 0; i < 3 && this.mode === 'stand'; i++) { yield* this.spit(2 + this.phase); yield 1; }
        if (this.mode === 'hit') { yield 0.35; yield* this.pinned(); if (this.round < 3) this.adds(this.round === 1 ? [['harpy', 0.3, 0.5], ['harpy', 0.7, 0.5]] : [['raider', 0.2, 0.8], ['raider', 0.8, 0.8], ['harpy', 0.5, 0.5]]); } else { this.neck.open(false); this.mode = 'leap'; this.H.free = false; yield this.fly([this.H.pos.clone(), V(c.x, 7, c.z - 2), V(c.x, -8, c.z - 3)], 1.1); } }
    }
  }
  fall() { const H = this.H, p = H.pos.clone(); H.free = false; H.jaw = 1; this.pin = null; this.chain.visible = false; this.fly([p, V(p.x, 11, p.z - 3), V(p.x + 4, 12, p.z), V(p.x + 8, 1.8, p.z + 5)], 2.4, (u) => u * u); this.run((function* (t) { yield 2.4; t.quake(V(H.pos.x, 0, H.pos.z), 5, 0, { shake: 1.2, dust: 90 }); H.jaw = 0.3; })(this)); }
  cleanup() { this.chain.visible = false; }
  disposeExtra() { this.worm.dispose(); }
}

// IV ----------------------------------------------------------------- the ferryman rows
export class Ferryman extends Looming {
  build() {
    super.build(); this.follow = 1; this.lamps = [0, 1, 2].map((i) => { const l = this.limb('Soul lantern', { radius: 2.4, height: 2, air: true }); l.share = 0.6; const m = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 16), new THREE.MeshBasicMaterial({ color: 0xd8fff0 })), h = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo(), color: 0x3cffa8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); h.scale.setScalar(5.2); h.material.opacity = 0.6; m.add(h); const cage = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.07, 8, 30), this.game.assets.mat.iron), c2 = cage.clone(); c2.rotation.y = Math.PI / 2; m.add(cage, c2); m.frustumCulled = false; this.obj.add(m); l.mesh = m; return l; });
    const o = this.oar = new THREE.Group(), w = this.game.assets.mat.woodDark, mk = (g, y, sx = 1) => { g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); const m = new THREE.Mesh(g, w); m.position.y = y; m.scale.x = sx; m.castShadow = true; m.frustumCulled = false; o.add(m); }; mk(new THREE.CylinderGeometry(0.45, 0.6, 34, 12, 8), 2); mk(new THREE.CylinderGeometry(1.1, 2.3, 9, 14, 3), -17, 0.22); this.obj.add(o);
    // his arms are longer than any sculpted bone: these span whatever distance he reaches over
    const A = this.game.assets, g = new THREE.CylinderGeometry(1, 1, 1, 14, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 0.62 + 2.1 * y * y + 0.06 * Math.sin(i * 5.1); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.translate(0, 0.5, 0); g.rotateX(Math.PI / 2); g.computeVertexNormals(); const bm = new THREE.MeshStandardMaterial({ map: A.tex.cliff.map, normalMap: A.tex.cliff.normalMap, color: 0xb8d8c0, roughness: 0.7 });
    this.links = []; for (const s of ['L', 'R']) for (const [a, b, n] of [['sh', 'el', 1], ['el', 'ha', 2]]) for (let i = 0; i < n; i++) { const m = new THREE.Mesh(g, bm); m.castShadow = true; m.frustumCulled = false; this.obj.add(m); this.links.push({ m, s, a, b, r: n === 1 ? 0.85 : 0.5, o: n === 1 ? 0 : (i ? 0.75 : -0.75) }); }
  }
  rise() { super.rise(); for (const l of this.lamps) { l.lit = true; l.open(); } }
  spawn(p, o) { super.spawn(p, o); for (const l of this.lamps) { l.lit = false; l.mesh.visible = false; } this.oar.visible = false; return this; }
  live(dt) {
    super.live(dt); const b = this.body, S = b.scale, t = this.game.time; if (!b.obj.visible) return; this.oar.visible = true; const h = b.arms.R.at; this.oar.position.copy(h); if (!this.rowing) { this.oar.rotation.set(0.12 + Math.sin(t) * 0.05, 0, 0.25); }
    this.lamps.forEach((l, i) => { const a = t * 0.5 + i * 2.094; l.mesh.position.set(b.head.x + Math.sin(a) * S * 0.36, b.head.y + S * 0.10 + Math.sin(t * 1.3 + i) * 0.8, b.head.z + Math.cos(a) * S * 0.22 + 2); l.mesh.visible = l.lit; l.pos.set(l.mesh.position.x, l.mesh.position.y - 1.2, l.mesh.position.z); if (l.lit && Math.random() < 0.5) this.game.particles.burst('soul', l.mesh.position, 1, { size: 0.9, spread: 0.6 }); });
  }
  pose() { if (!this.body.obj.visible) { for (const l of this.links) l.m.visible = false; return; } for (const l of this.links) { const r = this.body.arms[l.s]; r[l.a].getWorldPosition(tmp); r[l.b].getWorldPosition(tmp2); const d = tmp.distanceTo(tmp2); tmp.x += l.o * 0.8; tmp2.x += l.o; l.m.visible = true; l.m.position.copy(tmp); l.m.lookAt(tmp2); l.m.scale.set(l.r, l.r, d); } }
  hitLimb(l, h) { const r = super.hitLimb(l, h); if (this.lamps.includes(l) && l.lit) { l.lit = false; l.open(false); this.hurt(50); const n = this.lamps.filter((x) => x.lit).length; this.game.audio.play('pot', { vol: 1 }); this.game.particles.burst('soul', l.mesh.position, 50, { speed: 8, size: 0.6 }); this.game.hud.toast(n ? `${n} lantern${n > 1 ? 's' : ''} left` : 'The lights are out!', 'laurel'); } return r; }
  get dark() { return this.lamps.every((l) => !l.lit); }
  /** the great oar comes round at knee height: jump it */
  *row() {
    const g = this.game, A = this.A, p = this.player, d = coin() ? 1 : -1; this.rowing = true; this.hand.R.ready = false; this.to(this.hand.R, V(this.root.x - d * 9, 4, this.root.z + 8), 1); g.hud.telegraph?.(this, 'heavy'); const L = 40, piv = V(0, 0, A.z0 - 2), a0 = d * 1.15; for (let i = 0; i < 5; i++) this.warn(V(clamp(Math.sin(a0) * (8 + i * 6), A.x0, A.x1), 0, piv.z + Math.cos(a0) * (8 + i * 6)), 2.2, 1.2); yield 1.2; g.audio.play('whoosh', { pitch: 0.3, vol: 1.8 }); let hit = false, done = false;
    this.tween(2.4 - this.round * 0.2, (u) => { const a = a0 * (1 - 2 * u), s = Math.sin(a), c = Math.cos(a); this.oar.position.set(piv.x + s * 16, 0.75, piv.z + c * 16); this.oar.rotation.set(Math.PI / 2, 0, -a, 'YXZ'); this.oar.quaternion.setFromUnitVectors(V(0, -1, 0), V(s, 0, c)); this.hand.R.set(piv.x, 3, piv.z + 2); if (Math.random() < 0.7) g.particles.burst('soul', { x: piv.x + s * (10 + Math.random() * 28), y: 0.3, z: piv.z + c * (10 + Math.random() * 28) }, 2, { size: 0.4 });
      const x = p.pos.x - piv.x, z = p.pos.z - piv.z, along = x * s + z * c, off = x * c - z * s; if (!hit && Math.abs(off) < 1.1 && along > 3 && along < L && p.pos.y < 0.65) { const r = p.receiveHit({ dmg: 20 * (g.level.def.power || 1), dir: V(-d * c, 0, d * s), attacker: null, unblockable: true, knock: 13, heavy: true }); if (r !== 'evaded') hit = true; } if (u >= 1) done = true; }, (u) => u);
    yield () => done; this.rowing = false; this.relax('R'); yield 0.6;
  }
  /** hands of the drowned close on wherever the hero stands */
  *grasp(n) { const g = this.game; for (let i = 0; i < n; i++) { const at = this.inArena(V(this.player.pos.x, 0, this.player.pos.z)); this.warn(at, 1.9, 0.85, 0x2cff9c); this.run((function* (t) { yield 0.85; t.quake(at, 1.9, 13, { shake: 0.15, dust: 8, ring: 0x2cff9c, sound: 'bone', knock: 3 }); g.particles.burst('soul', { x: at.x, y: 0.2, z: at.z }, 26, { speed: 7, size: 0.6 }); })(this)); yield 0.6; } yield 0.8; }
  /** he breathes in, and everything slides toward the river */
  *breathe() { const g = this.game, p = this.player, b = this.body; g.audio.play('roar', { pitch: 1.6, vol: 0.8 }); this.pulling = true; let t = 0, tick = 0; this.tween(3.4, () => { const dt = g.dt || 0.016, dx = this.root.x - p.pos.x, dz = this.A.z0 - p.pos.z, l = Math.hypot(dx, dz) || 1; if (p.alive) { p.knock.x += dx / l * 26 * dt; p.knock.z += dz / l * 26 * dt; } g.particles.burst('ghost', { x: p.pos.x + (Math.random() - 0.5) * 16, y: 0.5, z: p.pos.z + Math.random() * 10 }, 2, { size: 0.2 }); tick -= dt; if (dz > -5 && tick <= 0) { tick = 0.5; p.iframes = 0; p.receiveHit({ dmg: 7, dir: V(0, 0, 1), attacker: null, unblockable: true, knock: 3 }); } }, (u) => u); yield 3.6; }
  *fight() {
    yield 0.5; this.game.hud.hint('His sight is in the three lanterns. Put them out with javelins.'); let n = 0;
    while (this.alive) {
      const k = n++ % 5; if (!this.dark) { if (k === 0 || k === 3) yield* this.row(); else if (k === 1) yield* this.slam('L', { hold: 2.4 }); else if (k === 2) yield* this.grasp(4 + this.round * 2); else yield* this.breathe(); }
      if (this.dark) { this.rowing = false; yield* this.collapse(9); this.adds(this.round === 1 ? [['bone', 0.2, 0.7], ['bone', 0.8, 0.7], ['bone', 0.5, 0.9]] : [['bone', 0.1, 0.5], ['bone', 0.9, 0.5], ['bone', 0.3, 0.9], ['bone', 0.7, 0.9]]); for (const l of this.lamps) { l.lit = true; l.open(); } }
    }
  }
}

// V ------------------------------------------------------------------ it walks the maze
export class BullKing extends Titan {
  build() { this.hoof = this.limb('Hoof', { radius: 1.8, height: 4 }); this.hoof.mul = 0.3; this.brow = this.limb('Skull', { radius: 3, height: 5 }); this.brow.mul = 1.35; this.loc = V(0, 0, 0); this.sp = 0; }
  rest() { this.loc.set(this.home.x, 0, this.home.z); this.yaw = 0; this.sp = 0; this.body.animSpeed = 0.4; this.body.anim.play('idleCalm', 0, { restart: true }); this.pillars = this.game.level.great || []; for (const p of this.pillars) if (p.down) this.restore(p); }
  restore(p) { p.down = false; p.col.active = true; if (p.mesh) { p.mesh.visible = true; p.rubble.visible = false; } }
  rise() { this.num(this.body, 'lookW', 1, 1); this.body.anim.play('roar', 0.4, { restart: true }); }
  live(dt) {
    const b = this.body, g = this.game, a = b.anim, p = a.params; this.loc.x += Math.sin(this.yaw) * this.sp * dt; this.loc.z += Math.cos(this.yaw) * this.sp * dt; { const A = this.A; this.loc.x = clamp(this.loc.x, A.x0 + 3, A.x1 - 3); this.loc.z = clamp(this.loc.z, A.z0 + 3, A.z1 - 3); } b.obj.position.copy(this.loc); b.obj.rotation.y = this.yaw; b.look.set(this.player.pos.x, 2, this.player.pos.z); this.pos.set(this.loc.x, 0, this.loc.z);
    if (this.walking) { a.play('loco', 0.35); p.speed = this.sp; p.fwd = 1; p.side = 0; b.animSpeed = 1; if (a.cur.advance(p, dt, p.leg)) { g.camera.shake(clamp(0.55 - this.dist() * 0.012, 0.08, 0.5)); g.audio.play('impact', { at: this.loc, vol: 0.9, pitch: 0.6 }); g.particles.ring('dust', this.loc, 2, 14); } } else b.animSpeed = this.pace || 0.55;
    this.hoof.pos.set(this.loc.x, 0, this.loc.z); this.brow.pos.set(b.head.x, Math.max(0, b.head.y - 2), b.head.z);
  }
  dist() { return Math.hypot(this.player.pos.x - this.loc.x, this.player.pos.z - this.loc.z); }
  turn(dt, rate) { const w = Math.atan2(this.player.pos.x - this.loc.x, this.player.pos.z - this.loc.z); let d = (w - this.yaw) % 6.2832; if (d > Math.PI) d -= 6.2832; if (d < -Math.PI) d += 6.2832; this.yaw += clamp(d, -rate * dt, rate * dt); return Math.abs(d); }
  *chase(sec, near) { this.walking = true; let t = 0; this.hoof.open(); while (t < sec && this.dist() > near) { const dt = this.game.dt || 0.016; t += dt; this.turn(dt, 1.2); this.sp += (4.6 + this.phase - this.sp) * 0.05; yield 0; } this.walking = false; this.sp = 0; }
  act(clip, speed = 0.6, warp) { this.pace = speed; this.body.anim.play(clip, 0.25, { restart: true, warp }); }
  *stomp() { this.act('stompWind', 1); this.warn(this.loc, 6.5, 1.0); yield 1.0; this.act('stomp', 1); yield 0.16; this.quake(this.loc, 6.5, 24, { shake: 1.1, dust: 70 }); this.hoof.open(); yield 1.5; }
  *smash() { let t = 0; while (t < 0.5) { t += this.game.dt || 0.016; this.turn(this.game.dt || 0.016, 2.5); yield 0; } const S = this.body.scale, at = this.inArena(V(this.loc.x + Math.sin(this.yaw) * S * 1.15, 0, this.loc.z + Math.cos(this.yaw) * S * 1.15)), b = this.body; this.warn(at, 5, 1.25); const g1 = V(at.x, S * 1.9, at.z - 1); for (const s of ['L', 'R']) { b.arms[s].goal.set(this.loc.x, S * 2.2, this.loc.z); b.arms[s].wGoal = 1; } this.num(b, 'pitch', -0.12, 0.9); yield 1.15; this.num(b, 'pitch', 0.45, 0.18); for (const s of ['L', 'R']) this.to(b.arms[s].goal, V(at.x + (s === 'L' ? 1.2 : -1.2) * Math.cos(this.yaw), S * 0.08, at.z - (s === 'L' ? 1.2 : -1.2) * Math.sin(this.yaw)), 0.16, (u) => u * u); yield 0.17; this.quake(at, 5, 32, { shake: 1.2, dust: 80 }); this.hoof.open(); yield 1.5; for (const s of ['L', 'R']) b.arms[s].wGoal = 0; this.num(b, 'pitch', 0, 0.7); yield 0.6; }
  *charge() {
    const g = this.game, b = this.body; this.act('roar', 0.8); g.audio.play('roar', { at: this.loc, pitch: 0.7, vol: 1.3 }); let t = 0; while (t < 1.3) { const dt = g.dt || 0.016; t += dt; this.turn(dt, 3); yield 0; } this.num(b, 'pitch', 0.5, 0.4);
    for (let i = 1; i < 6; i++) this.warn(this.inArena(V(this.loc.x + Math.sin(this.yaw) * i * 6, 0, this.loc.z + Math.cos(this.yaw) * i * 6)), 3, 0.7); yield 0.65; this.walking = true; this.hoof.open(false); let hit = false, stop = null; t = 0; const A = this.A, sx = () => Math.sin(this.yaw), cz = () => Math.cos(this.yaw);
    while (!stop && t < 3) { const dt = g.dt || 0.016; t += dt; this.sp = Math.min(24, this.sp + 55 * dt); if (!hit && this.dist() < 4.2) { const r = this.player.receiveHit({ dmg: 30 * (g.level.def.power || 1), dir: V(this.player.pos.x - this.loc.x, 0, this.player.pos.z - this.loc.z).normalize(), attacker: null, unblockable: true, knock: 18, heavy: true }); if (r !== 'evaded') hit = true; }
      const nx = this.loc.x + sx() * 3.5, nz = this.loc.z + cz() * 3.5; stop = this.pillars.find((q) => !q.down && Math.hypot(q.x - nx, q.z - nz) < 3.6) || (nx < A.x0 + 1 || nx > A.x1 - 1 || nz < A.z0 + 1 || nz > A.z1 - 1 ? 'wall' : null); yield 0; }
    this.walking = false; this.sp = 0; this.quake(this.loc, 5, 8, { shake: 1.2, dust: 80 }); if (stop && stop !== 'wall') { this.topple(stop); yield* this.stun(9); } else if (stop === 'wall') { this.act('dazed', 0.8); this.num(b, 'pitch', 0, 0.8); if (!this.pillars.some((q) => !q.down)) yield* this.stun(7.5); else { this.hoof.open(); yield 1.6; } } else this.num(b, 'pitch', 0, 0.6);
  }
  topple(q) { const g = this.game; q.down = true; q.col.active = false; if (q.mesh) { q.mesh.visible = false; q.rubble.visible = true; } g.particles.burst('dust', { x: q.x, y: 3, z: q.z }, 60, { speed: 8, size: 2 }); g.particles.burst('clay', { x: q.x, y: 4, z: q.z }, 50, { speed: 9, color: [0.7, 0.66, 0.6] }); g.audio.play('impact', { at: q, vol: 1.6, pitch: 0.5 }); this.run(this.rain(6, { r: 1.5, gap: 0.12, spread: 8 })); }
  *stun(sec) { const b = this.body, S = b.scale, g = this.game; this.setState('stagger'); this.hoof.open(false); this.act('kneel', 1); b.headGoal.copy(b.head); const at = this.inArena(V(this.loc.x + Math.sin(this.yaw) * S * 0.75, 0, this.loc.z + Math.cos(this.yaw) * S * 0.75)); at.y = S * 0.16; this.num(b, 'headW', 1, 0.9); this.num(b, 'lookW', 0, 0.3); this.num(b, 'pitch', 0.75, 0.9); this.to(b.headGoal, at, 0.9); yield 0.9; this.quake(at, 3.5, 5, { shake: 0.8 }); this.brow.open(); g.hud.hint('He is stunned. Go for the head!'); g.level.dropHealth(at, 'bossStagger'); yield sec; this.brow.open(false); this.round++; this.num(b, 'headW', 0, 1); this.num(b, 'pitch', 0, 1); this.num(b, 'lookW', 1, 1); this.act('roar', 0.8); this.setState('engage'); yield 1.2; }
  begin() { super.begin(); }
  *fight() {
    this.game.hud.hint('He cannot turn when he charges. Stand before a pillar, then get out of the way.'); let n = 0;
    while (this.alive) { const k = n++ % 4; yield* this.chase(3.2, 8); if (k === 1 || k === 3) yield* this.charge(); else if (this.dist() < 7.5) yield* this.stomp(); else yield* this.smash(); if (this.phase >= 3 && k === 2) { yield* this.rain(10); yield 0.6; } this.act('idleCalm', 0.5); yield 0.4; }
  }
  fall() { const b = this.body, S = b.scale; this.walking = false; this.sp = 0; b.headGoal.copy(b.head); this.num(b, 'headW', 1, 0.4); this.num(b, 'pitch', 1.35, 2.2); this.to(b.headGoal, V(this.loc.x + Math.sin(this.yaw) * S * 1.3, S * 0.12, this.loc.z + Math.cos(this.yaw) * S * 1.3), 2.2, (u) => u * u); this.run((function* (t) { yield 2.2; t.quake(t.loc, 6, 0, { shake: 1.3, dust: 90 }); })(this)); }
}

// VI ----------------------------------------------------------------- the storm has a face
export class Herald extends Titan {
  build() { this.wing = this.limb('Wing', { radius: 6, height: 6, air: true }); this.wing.mul = 0.8; this.brow = this.limb('Helm', { radius: 3.2, height: 5 }); this.brow.mul = 1.35; this.at = V(0, 0, 0); this.goal = V(0, 0, 0); this.bolt = new Beam(this.obj, 0x9cc8ff, 0.35); this.spear = new THREE.Mesh(new THREE.OctahedronGeometry(1).scale(0.35, 0.35, 5), new THREE.MeshBasicMaterial({ color: 0xd8ecff })); this.spear.visible = false; this.spear.frustumCulled = false; this.obj.add(this.spear); this.hits = 0; }
  rest() { this.at.set(this.home.x, 60, this.home.z - 60); this.goal.copy(this.at); this.hits = 0; this.body.fold = 0; this.body.flap = 0.5; this.spear.visible = false; this.free = true; this.ang = 0; }
  rise() { this.goal.set(this.home.x, this.def.hover, this.home.z); this.num(this.body, 'lookW', 1, 1); }
  live(dt) { const b = this.body, g = this.game; if (this.free) { const d = tmp.subVectors(this.goal, this.at), l = d.length(); this.at.addScaledVector(d, 1 - Math.exp(-dt * (this.quick || 1.3))); b.lean = clamp(l * 0.02, 0, 0.5); } b.obj.position.set(this.at.x, this.at.y + (this.free ? Math.sin(g.time * 1.5) * 0.8 : 0), this.at.z); if (this.free) b.obj.rotation.y = Math.atan2(this.player.pos.x - this.at.x, this.player.pos.z - this.at.z); b.look.copy(this.player.pos); this.pos.set(this.at.x, 0, this.at.z); this.wing.pos.set(this.at.x, this.at.y + b.scale * 0.9, this.at.z); this.brow.pos.set(b.head.x, Math.max(0, b.head.y - 2.2), b.head.z); if (this.alive && this.state === 'engage' && Math.random() < 0.3) g.particles.burst('azure', { x: this.at.x + (Math.random() - 0.5) * 12, y: this.at.y + 8, z: this.at.z }, 1, { size: 0.5 }); }
  *perch(a) { const A = this.A, cx = (A.x0 + A.x1) / 2, cz = (A.z0 + A.z1) / 2; this.ang = a; this.goal.set(cx + Math.sin(a) * (A.x1 - A.x0) * 0.62, this.def.hover, cz + Math.cos(a) * (A.z1 - A.z0) * 0.62); yield 1.6; }
  /** a thrown thunderbolt. Catch it on the shield and it goes home */
  *throw_() {
    const g = this.game, p = this.player, b = this.body, r = b.arms.R, S = b.scale; r.wGoal = 1; r.flatGoal = 0; const hand = () => tmp2.set(this.at.x, this.at.y + S * 1.85, this.at.z).addScaledVector(tmp.set(Math.sin(b.obj.rotation.y - 1.2), 0, Math.cos(b.obj.rotation.y - 1.2)), S * 0.5); g.audio.play('parry', { vol: 0.6, pitch: 0.7 }); let t = 0; this.spear.visible = true;
    while (t < 1.15) { t += g.dt || 0.016; r.goal.copy(hand()); this.spear.position.copy(r.goal); this.spear.lookAt(p.pos.x, 1, p.pos.z); this.spear.scale.setScalar(Math.min(1, t) * (1 + Math.sin(g.time * 60) * 0.12)); g.particles.burst('azure', this.spear.position, 2, { size: 0.5, spread: 1 }); yield 0; }
    const f = this.spear.position.clone(), to = V(p.pos.x, 1.1, p.pos.z); g.audio.play('thunder', { vol: 0.8 }); r.goal.set(to.x, 8, to.z); let done = false; this.tween(0.42, (u) => { if (u < 0.75) to.lerp(tmp.set(p.pos.x, 1.1, p.pos.z), 0.08); this.spear.position.lerpVectors(f, to, u); this.spear.lookAt(to); if (u >= 1) done = true; }, (u) => u); yield () => done; const near = Math.hypot(p.pos.x - to.x, p.pos.z - to.z) < 1.9 && p.pos.y < 2.2; let res = 'miss'; if (near) res = p.receiveHit({ dmg: 24 * (g.level.def.power || 1), dir: V(to.x - f.x, 0, to.z - f.z).normalize(), attacker: null, unblockable: false, knock: 7, heavy: false });
    if (res === 'blocked' || res === 'parried') { g.audio.play('parry', { vol: 1.2 }); g.hud.floatText(p.pos, 'Returned!', 'parry', 2); g.camera.shake(0.5); const back = this.spear.position.clone(); done = false; this.tween(0.38, (u) => { this.spear.position.lerpVectors(back, b.chest, u); this.spear.lookAt(b.chest); if (u >= 1) done = true; }, (u) => u); yield () => done; this.hits++; this.hurt(100); g.particles.burst('azure', b.chest, 60, { speed: 12, size: 0.9 }); g.audio.play('thunder', { vol: 1.2 }); g.camera.shake(0.7); g.hud.toast(this.hits < 3 ? `${this.hits} of 3 bolts returned` : 'She falls!', 'laurel'); } else if (near || true) { g.fx.shockwave({ x: to.x, y: 0, z: to.z }, 3.5, 0.4, 0x9cc8ff); g.particles.burst('azure', to, 20, { speed: 7 }); }
    this.spear.visible = false; r.wGoal = 0; yield 0.45;
  }
  /** her wings drive a wall of air across the stone */
  *gale() { const g = this.game, p = this.player, y = this.body.obj.rotation.y, dx = Math.sin(y), dz = Math.cos(y); this.num(this.body, 'flap', 2.6, 0.5); g.audio.play('whoosh', { pitch: 0.4, vol: 1.6 }); yield 0.5; this.tween(3.2, () => { const dt = g.dt || 0.016, k = p.state === 'block' ? 12 : 30; if (p.alive) { p.knock.x += dx * k * dt; p.knock.z += dz * k * dt; } for (let i = 0; i < 2; i++) g.particles.burst('dust', { x: p.pos.x - dx * 10 + (Math.random() - 0.5) * 18, y: 0.5 + Math.random() * 2, z: p.pos.z - dz * 10 + (Math.random() - 0.5) * 18 }, 1, { dir: { x: dx * 4, y: 0, z: dz * 4 }, speed: 12, size: 0.7 }); }, (u) => u); this.run(this.storm(5, 0.5)); yield 3.4; this.num(this.body, 'flap', 0.5, 0.6); }
  *storm(n, gap = 0.28, pattern = 0) { const g = this.game, A = this.A, c = this.player.pos; for (let i = 0; i < n; i++) { let q; if (pattern === 1) { const a = i / n * 6.283; q = V(c.x + Math.sin(a) * 6, 0, c.z + Math.cos(a) * 6); } else if (pattern === 2) q = V(A.x0 + (i % 6 + 0.5) / 6 * (A.x1 - A.x0), 0, A.z0 + (Math.floor(i / 6) + 0.5) / Math.ceil(n / 6) * (A.z1 - A.z0)); else q = V(c.x + (Math.random() - 0.5) * 9, 0, c.z + (Math.random() - 0.5) * 9); this.inArena(q); this.warn(q, 2, 1.0, 0x9cc8ff); this.run(this.strike(q)); yield gap; } yield 1.1; }
  *strike(q) { yield 1.0; const b = this.game.fx.lightning?.(q); this.quake(q, 2, 15, { shake: 0.2, dust: 6, ring: 0x9cc8ff, sound: 'thunder', knock: 5 }); }
  /** low pass over the terrace */
  *dive() { const g = this.game, A = this.A, p = this.player, side = coin() ? 1 : -1, z = p.pos.z; this.quick = 2.4; this.goal.set(side * (A.x1 + 14), 13, z); yield 1.3; for (let i = 0; i < 7; i++) this.warn(V(A.x0 + (A.x1 - A.x0) * (i + 0.5) / 7, 0, z), 3.6, 1.1, 0x9cc8ff); yield 1.0; this.free = false; this.body.obj.rotation.y = -side * Math.PI / 2; this.num(this.body, 'pitch', 0.9, 0.3); g.audio.play('screech', { pitch: 0.5, vol: 1.4 }); let hit = false, done = false; const f = this.at.clone(), t = V(-side * (A.x1 + 16), 13, z); this.tween(1.25, (u) => { this.at.lerpVectors(f, t, u); this.at.y = 13 - Math.sin(u * Math.PI) * 17; if (!hit && Math.abs(p.pos.x - this.at.x) < 4 && Math.abs(p.pos.z - z) < 3.6) { if (p.receiveHit({ dmg: 24 * (g.level.def.power || 1), dir: V(-side, 0, 0), attacker: null, unblockable: true, knock: 15, heavy: true }) !== 'evaded') hit = true; } if (u >= 1) done = true; }, (u) => u); yield () => done; this.num(this.body, 'pitch', 0, 0.5); this.free = true; this.quick = 1.3; yield 0.4; }
  *crashDown() { const b = this.body, S = b.scale, g = this.game, A = this.A; this.setState('stagger'); this.wing.open(false); this.free = false; this.hits = 0; const c = V((A.x0 + A.x1) / 2, 0, (A.z0 + A.z1) / 2), d = V(this.at.x - c.x, 0, this.at.z - c.z).normalize(); b.headGoal.copy(b.head); const at = V(c.x + d.x * 3, S * 0.14, c.z + d.z * 3); this.warn(at, 6, 1.3, 0xffe0a0); this.num(b, 'headW', 1, 0.6); this.num(b, 'pitch', 1.25, 1.3); this.num(b, 'fold', 0.22, 1.2); this.num(b, 'flap', 0.15, 0.5); this.num(b, 'lookW', 0, 0.4); this.to(b.headGoal, at, 1.3, (u) => u * u); for (const s of ['L', 'R']) { b.arms[s].wGoal = 1; b.arms[s].flatGoal = 1; b.arms[s].goal.set(at.x + (s === 'L' ? 4 : -4), 0.4, at.z); } yield 1.3; this.quake(at, 5.5, 8, { shake: 1.2, dust: 80 }); this.brow.open(); g.hud.hint('She is down. Now!'); g.level.dropHealth(at, 'bossStagger'); yield 7; this.brow.open(false); this.round++; for (const s of ['L', 'R']) b.arms[s].wGoal = 0; this.num(b, 'headW', 0, 1.4); this.num(b, 'pitch', 0, 1.4); this.num(b, 'fold', 0, 1); this.num(b, 'flap', 0.8, 0.5); this.num(b, 'lookW', 1, 1); this.setState('engage'); this.wing.open(); this.free = true; g.combat.areaVsPlayer(at, 8, 4, { knock: 16, attacker: this }); g.fx.shockwave(at, 16, 0.8, 0x9cc8ff); yield 1.4; }
  *fight() {
    this.wing.open(); this.game.hud.hint('Hold up your shield to send her lightning back.'); let n = 0;
    while (this.alive) { yield* this.perch(this.ang + 1.1 + Math.random() * 1.6); const k = n++ % 4; for (let i = 0; i < 1 + this.phase && this.hits < 3; i++) yield* this.throw_(); if (this.hits >= 3) { yield* this.crashDown(); this.adds(this.round === 1 ? [['harpy', 0.3, 0.4], ['harpy', 0.7, 0.4]] : [['harpy', 0.2, 0.4], ['harpy', 0.8, 0.4], ['sentinel', 0.5, 0.8]]); continue; } if (k === 0) yield* this.storm(8, 0.16, 1); else if (k === 1) yield* this.gale(); else if (k === 2) yield* this.dive(); else yield* this.storm(this.phase > 1 ? 24 : 12, 0.07, 2); }
  }
  fall() { const b = this.body, S = b.scale, A = this.A; this.free = false; this.spear.visible = false; b.headGoal.copy(b.head); this.num(b, 'headW', 1, 0.5); this.num(b, 'fold', 1, 2); this.num(b, 'pitch', 1.3, 2.2); this.to(b.headGoal, V((A.x0 + A.x1) / 2, S * 0.12, (A.z0 + A.z1) / 2), 2.2, (u) => u * u); this.run((function* (t) { yield 2.2; t.quake(b.headGoal, 6, 0, { shake: 1.2, dust: 90 }); })(this)); }
}

export const FIGHTS = { oreios: Oreios, goddess: Goddess, wyrm: Wyrm, ferryman: Ferryman, bull: BullKing, herald: Herald };
