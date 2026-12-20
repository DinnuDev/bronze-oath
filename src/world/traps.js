import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Traps. Each kind belongs to one chapter only, so every road has its own way of hurting you.
// All of them show where and when they will strike before they do.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const inBox = (p, b) => p.x > b[0] && p.x < b[1] && p.z > b[2] && p.z < b[3];
const white = (g) => { g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; };

/** hurt the hero; traps cannot be blocked, only avoided */
function hurt(c, dmg, dx, dz, knock = 7) { const l = Math.hypot(dx, dz) || 1; return c.game.player.receiveHit({ dmg: dmg * (c.level.def.power || 1), dir: V(dx / l, 0, dz / l), attacker: null, unblockable: true, knock }); }
/** swept or dropped off the path: a short blackout, some health, and back to firm ground */
function lost(c, at, text) {
  const g = c.game, p = g.player; if (!p.alive || g.state !== 'playing' || (c.lostT || 0) > g.time) return; c.lostT = g.time + 1.2;
  g.ui.fadeIn(); g.audio.play('whoosh', { pitch: 0.5, vol: 1.2 }); p.iframes = 0; p.pos.set(at[0], 0, at[1]); p.vel.set(0, 0, 0); p.knock.set(0, 0, 0); hurt(c, 12, 0, 0, 0); p.iframes = 1.2; if (p.alive) g.hud.toast(text, 'warn');
}

export const TRAPS = {
  /** II: crescent blades swinging across the walk */
  blades(c, list) {
    const s = new THREE.Shape(); s.absarc(0, 0.35, 1.5, Math.PI * 1.08, Math.PI * 1.92, false); s.absarc(0, 0.95, 1.65, Math.PI * 1.85, Math.PI * 1.15, true);
    const blade = white(new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.07, bevelSegments: 2, curveSegments: 28 })); blade.translate(0, 0, -0.035);
    const rod = white(new THREE.CylinderGeometry(0.07, 0.1, 6.6, 10)).translate(0, 3.1, 0), beam = white(new THREE.CylinderGeometry(0.26, 0.26, 14, 12)).rotateZ(Math.PI / 2), hub = white(new THREE.CylinderGeometry(0.42, 0.42, 0.7, 16)).rotateX(Math.PI / 2);
    for (const { x = 0, z, w = 6, period = 2.6, off = 0 } of list) {
      const b = new THREE.Mesh(beam, c.M.woodDark); b.position.set(x, 8, z); b.scale.x = (w * 2 + 2) / 14; b.castShadow = true;
      const arm = new THREE.Group(); arm.position.set(x, 8, z); const bl = new THREE.Mesh(blade, c.M.bronzeT); bl.position.y = -6.9; const rd = new THREE.Mesh(rod, c.M.iron); rd.position.y = -6.6 + 0.2; for (const o of [bl, rd]) o.castShadow = true; arm.add(bl, rd, new THREE.Mesh(hub, c.M.bronzeT)); c.group.add(b, arm);
      for (const s2 of [-1, 1]) { const post = new THREE.Mesh(white(new THREE.CylinderGeometry(0.2, 0.26, 8.4, 10)), c.M.woodDark); post.position.set(x + s2 * (w + 0.6), 4.1, z); post.castShadow = true; c.group.add(post); }
      const amp = Math.min(1.05, Math.atan(w / 7)); let was = 0;
      c.updaters.push((dt, t) => {
        const a = Math.sin((t + off) * Math.PI * 2 / period) * amp; arm.rotation.z = a; const px = x + Math.sin(a) * 7.2, py = 8 - Math.cos(a) * 7.2, p = c.game.player;
        if (Math.sign(a) !== was) { was = Math.sign(a); if (Math.abs(p.pos.z - z) < 18) c.game.audio.play('whoosh', { at: { x, z }, pitch: 0.6, vol: 0.5 }); }
        if (c.game.state === 'playing' && p.alive && Math.abs(p.pos.z - z) < 0.75 && Math.abs(p.pos.x - px) < 1.5 && py < 2) hurt(c, 22, Math.cos((t + off) * Math.PI * 2 / period), p.pos.z - z, 12);
      });
    }
  },

  /** III: boulders let go down the gorge. Step into a side cut, or run between the lanes */
  boulders(c, { x, z0, z1, r = 2.1, period = 4.2, speed = 11 }) {
    const src = (c.A.rocks.rockA_mid || c.A.rocks.rockA)[0].geometry; src.computeBoundingSphere(); const k = r / src.boundingSphere.radius, ctr = src.boundingSphere.center;
    const mk = () => { const g = new THREE.Group(), m = new THREE.Mesh(src, c.M.rockA); m.scale.setScalar(k); m.position.copy(ctr).multiplyScalar(-k); m.castShadow = true; m.userData.far = true; g.add(m); g.visible = false; c.group.add(g); return { g, on: false, z: 0, x: 0 }; };
    const pool = Array.from({ length: 4 }, mk); let t = 1, n = 0;
    c.updaters.push((dt) => {
      const g = c.game, p = g.player, near = p.pos.z < z1 + 16 && p.pos.z > z0 - 12 && Math.abs(p.pos.x - (x[0] + x[x.length - 1]) / 2) < 26;
      if (near && g.state === 'playing' && (t -= dt) <= 0) { const b = pool.find((q) => !q.on); t = period / 2; if (b) { b.on = true; b.x = x[n++ % x.length]; b.z = z0; b.g.visible = true; g.audio.play('impact', { at: { x: b.x, z: z0 }, vol: 1.2, pitch: 0.5 }); for (let i = 0; i < 3; i++) g.fx.telegraph({ x: b.x, z: p.pos.z - 2 - i * r * 2 }, r, 1.1, 0xffb060); } }
      for (const b of pool) {
        if (!b.on) continue; b.z += speed * dt; b.g.position.set(b.x, r * 0.86 + Math.abs(Math.sin(b.z * 0.5)) * 0.25, b.z); b.g.rotation.x += speed / r * dt; b.g.rotation.y = b.x;
        if (Math.random() < 0.6) g.particles.burst('dust', { x: b.x, y: 0.1, z: b.z - r }, 3, { speed: 3, size: 1.1 }); const d = Math.hypot(p.pos.x - b.x, p.pos.z - b.z); if (d < 14) g.camera.shake(0.02);
        if (p.alive && g.state === 'playing' && d < r + 0.35 && p.pos.y < r * 1.6) hurt(c, 26, p.pos.x - b.x || 0.5, 0.6, 14);
        if (b.z > z1) { b.on = false; b.g.visible = false; g.particles.burst('clay', { x: b.x, y: 1.4, z: b.z }, 34, { speed: 8, color: [0.62, 0.42, 0.3] }); g.particles.burst('dust', { x: b.x, y: 0.5, z: b.z }, 24, { speed: 5, size: 1.5 }); g.audio.play('impact', { at: { x: b.x, z: b.z }, vol: 1, pitch: 0.8 }); }
      }
    });
  },

  /** IV: paving over the river that drops away soon after it is stepped on. Ringed slabs hold. */
  crumble(c, { x0, z0, nx, nz, size = 3, safe, back }) {
    const geo = new THREE.BoxGeometry(size * 0.97, 0.7, size * 0.97, 3, 1, 3), P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const s = 1 - (P.getY(i) < 0 ? 0.12 : 0); P.setXYZ(i, P.getX(i) * s, P.getY(i) + Math.sin(i * 7.7) * 0.03, P.getZ(i) * s); } geo.translate(0, -0.35, 0); geo.computeVertexNormals();
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.8, uv.getY(i) * 0.8);
    const T = c.A.tex.paving, mk = (k) => new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normalMap, color: k }), weak = mk(0x8a9c94), firm = mk(0xe8fff4), ring = new THREE.RingGeometry(size * 0.28, size * 0.36, 32).rotateX(-Math.PI / 2), rm = new THREE.MeshBasicMaterial({ color: 0x4cffa8, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
    const tiles = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const ok = safe[j % safe.length].includes(i), m = new THREE.Mesh(geo, ok ? firm : weak), x = x0 + (i + 0.5) * size, z = z0 - (j + 0.5) * size; m.position.set(x, 0, z); m.rotation.y = ((i * 7 + j * 3) % 4) * Math.PI / 2; m.castShadow = m.receiveShadow = true; c.group.add(m); if (ok) { const r = new THREE.Mesh(ring, rm); r.position.set(x, 0.03, z); c.group.add(r); } tiles.push({ m, ok, x, z, t: -1 }); }
    const box = [x0, x0 + nx * size, z0 - nz * size, z0];
    c.updaters.push((dt) => {
      const g = c.game, p = g.player;
      for (const q of tiles) {
        if (q.ok) continue; const on = p.alive && p.pos.y < 0.2 && Math.abs(p.pos.x - q.x) < size / 2 && Math.abs(p.pos.z - q.z) < size / 2;
        if (q.t < 0) { if (on && g.state === 'playing') { q.t = 0; g.audio.play('bone', { at: q, vol: 0.8, pitch: 0.6 }); g.particles.burst('dust', { x: q.x, y: 0.1, z: q.z }, 10, { speed: 3, size: 0.8 }); } continue; }
        q.t += dt; const u = q.t - 0.75; q.m.position.x = q.x + (u < 0 ? Math.sin(q.t * 60) * 0.04 : 0); q.m.position.y = u < 0 ? -q.t * 0.08 : q.t > 5.2 ? Math.max(-9, -(6 - q.t) * 10) : -Math.min(30, 14 * u * u + 0.06); q.m.rotation.z = u > 0 && q.t < 5.2 ? u * 0.5 : 0; q.m.visible = u < 1.6 || q.t > 5.2;
        if (on && u > 0.12 && q.t < 5.2) lost(c, back(p.pos), 'The stone gave way. The ringed slabs hold.');
        if (q.t > 6) { q.t = -1; q.m.position.set(q.x, 0, q.z); q.m.visible = true; }
      }
    });
    return box;
  },

  /** IV: the drowned reach up through the stone under a warm foot */
  hands(c, { box, every = 1.5 }) {
    const limb = (a, b, r0, r1) => { const d = V(...b).sub(V(...a)), g = new THREE.CylinderGeometry(r1, r0, d.length(), 8, 2); g.translate(0, d.length() / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); g.translate(...a); return g; };
    const parts = [limb([0, 0, 0], [0.05, 1.0, 0], 0.11, 0.07), limb([0.05, 1, 0], [0.0, 1.25, 0.05], 0.08, 0.12)]; for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.06, k = i === 0 ? 0.6 : 1; parts.push(limb([x, 1.22, 0.05], [x * 1.9, 1.22 + 0.2 * k, 0.12], 0.032, 0.026), limb([x * 1.9, 1.22 + 0.2 * k, 0.12], [x * 2.1, 1.2 + 0.28 * k, 0.28], 0.026, 0.012)); }
    const geo = mergeGeometries(parts.map((g) => g.toNonIndexed())), mat = new THREE.MeshStandardMaterial({ color: 0x5c8a76, emissive: 0x1cff90, emissiveIntensity: 0.07, roughness: 0.7 }), sets = Array.from({ length: 4 }, () => { const m = new THREE.InstancedMesh(geo, mat, 9); m.castShadow = true; m.visible = false; m.frustumCulled = false; const o = new THREE.Object3D(); for (let i = 0; i < 9; i++) { const a = i * 0.7 + Math.random(), r = i < 6 ? 1.2 : 0.4; o.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); o.rotation.set((Math.random() - 0.5) * 0.4, a + Math.PI, 0); o.scale.setScalar(0.8 + Math.random() * 0.5); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } c.group.add(m); return { m, t: -1, x: 0, z: 0 }; });
    let t = 0.5;
    c.updaters.push((dt) => {
      const g = c.game, p = g.player;
      if (g.state === 'playing' && p.alive && inBox(p.pos, box) && (t -= dt) <= 0) { const s = sets.find((q) => q.t < 0); t = every; if (s) { s.t = 0; s.x = p.pos.x + p.vel.x * 0.55; s.z = p.pos.z + p.vel.z * 0.55; s.hit = false; s.m.position.set(s.x, -2, s.z); g.fx.telegraph(s, 1.6, 0.8, 0x2cff9c); } }
      for (const s of sets) { if (s.t < 0) continue; s.t += dt; const u = s.t - 0.75; s.m.visible = u > 0; s.m.position.y = u < 0 ? -2 : u < 0.15 ? -1.6 + u * 10.5 : u > 1.1 ? -(u - 1.1) * 3 : -0.05 + Math.sin(s.t * 20) * 0.03;
        if (u > 0.05 && u < 1 && p.alive && Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < 1.5 && p.pos.y < 0.5) { p.vel.x *= 0.72; p.vel.z *= 0.72; if (!s.hit) { s.hit = true; g.audio.play('bone', { at: s, vol: 1 }); hurt(c, 10, 0, 1, 0); } }
        if (u > 1.8) { s.t = -1; s.m.visible = false; } }
    });
  },

  /** V: bronze spikes in rows that rise one after another */
  spikes(c, { x0, x1, z0, rows, gap = 3.4, period = 3.2 }) {
    const cone = white(new THREE.ConeGeometry(0.13, 1.5, 8)).translate(0, 0.75, 0), w = x1 - x0, cols = Math.floor(w / 0.55), O = new THREE.Object3D(), slot = new THREE.MeshStandardMaterial({ color: 0x2a211a, roughness: 1 });
    for (let j = 0; j < rows; j++) {
      const z = z0 - j * gap, m = new THREE.InstancedMesh(cone, c.M.bronzeT, cols * 3); let n = 0; for (let i = 0; i < cols; i++) for (let k = 0; k < 3; k++) { O.position.set(x0 + (i + 0.5) * w / cols, 0, (k - 1) * 0.5 + (i % 2) * 0.14); O.rotation.set((Math.random() - 0.5) * 0.1, 0, (Math.random() - 0.5) * 0.1); O.updateMatrix(); m.setMatrixAt(n++, O.matrix); } m.position.set(0, -1.6, z); m.castShadow = true; m.frustumCulled = false; c.group.add(m);
      const bed = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.9).rotateX(-Math.PI / 2), slot); bed.position.set((x0 + x1) / 2, 0.02, z); bed.receiveShadow = true; c.group.add(bed); let up = false;
      c.updaters.push((dt, t) => { const g = c.game, p = g.player, u = ((t + j * 0.55) % period) / period, far = Math.abs(p.pos.z - z) > 45; m.visible = !far; if (far) return; const y = u < 0.5 ? -1.6 : u < 0.68 ? -1.22 + Math.sin(t * 50) * 0.03 : u < 0.71 ? -1.22 + (u - 0.68) / 0.03 * 1.2 : u < 0.92 ? -0.02 : -0.02 - (u - 0.92) / 0.08 * 1.58; m.position.y = y; const now = u > 0.7 && u < 0.93; if (now && !up && Math.abs(p.pos.z - z) < 14) g.audio.play('clang', { at: { x: p.pos.x, z }, vol: 0.4, pitch: 1.5 }); up = now; if (now && g.state === 'playing' && p.alive && Math.abs(p.pos.z - z) < 1 && p.pos.x > x0 - 0.3 && p.pos.x < x1 + 0.3 && p.pos.y < 1.1) hurt(c, 18, 0, p.pos.z - z || 1, 8); });
    }
  },

  /** V: bronze bulls' mouths in the walls, breathing fire across the passage in turn */
  jets(c, { x0, x1, list, period = 3.6 }) {
    list.forEach(([z, side, off]) => {
      const x = side < 0 ? x0 : x1, L = x1 - x0, mouth = new THREE.Mesh(white(new THREE.TorusGeometry(0.55, 0.2, 12, 26)).rotateY(Math.PI / 2), c.M.bronzeT), hole = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20).rotateY(-side * Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x200804 })); mouth.position.set(x, 1.3, z); hole.position.set(x - side * 0.04, 1.3, z); c.group.add(mouth, hole);
      for (const s of [-1, 1]) { const h = new THREE.Mesh(white(new THREE.ConeGeometry(0.13, 0.9, 10)), c.M.bronzeT); h.position.set(x - side * 0.1, 2.1, z + s * 0.62); h.rotation.x = s * 0.5; c.group.add(h); }
      const jet = c.game.fx.makePillar(0xff6a20); jet.rotation.z = side * Math.PI / 2; jet.position.set(x, 1.2, z); jet.visible = false; c.group.add(jet); const li = c.glow(x - side * 2, 1.6, z, 0xff6a20, 0, 14);
      c.updaters.push((dt, t) => { const g = c.game, p = g.player, u = (t + off) % period, on = u > period - 1.25; if (Math.abs(p.pos.z - z) > 40) { jet.visible = false; li.intensity = 0; return; } if (u > period - 1.9 && !on && Math.random() < 0.7) g.particles.burst('ember', { x: x - side * 0.4, y: 1.3, z }, 2, { speed: 3 }); jet.visible = on; li.intensity = on ? 26 : 0; if (!on) return; const k = Math.min(1, (u - period + 1.25) * 5) * Math.min(1, (period - u) * 5); jet.scale.set(0.95, L * k, 0.95); for (let i = 0; i < 2; i++) g.particles.burst('fire', { x: x - side * Math.random() * L * k, y: 0.9 + Math.random() * 0.5, z }, 2, { size: 0.9, spread: 0.5 }); if (g.state === 'playing' && p.alive && k > 0.7 && Math.abs(p.pos.z - z) < 0.95 && p.pos.x > x0 && p.pos.x < x1 && p.pos.y < 1.9) hurt(c, 17, 0, p.pos.z - z || 1, 9); });
    });
  },

  /** VI: the wind takes a breath, then throws itself across the bridge. A raised shield holds you in place */
  gusts(c, { box, dir = 1, period = 5.5, hold = 1.7, back }) {
    let told = false, blew = false; const half = (box[1] - box[0]) / 2, cx = (box[0] + box[1]) / 2, s = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.4, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }), 46), O = new THREE.Object3D(), st = Array.from({ length: 46 }, () => ({ x: Math.random() * 30, y: 0.4 + Math.random() * 4, z: Math.random() })); s.frustumCulled = false; s.visible = false; c.group.add(s);
    c.updaters.push((dt, t) => {
      const g = c.game, p = g.player, on = inBox(p.pos, box), u = t % period, sgn = Math.floor(t / period) % 2 ? dir : -dir, blow = on && u > period - hold; s.visible = on && u > period - hold - 0.8; if (!on) return;
      if (!told) { told = true; g.hud.hint('When the wind gathers, plant your feet and raise your shield.'); } if (s.visible) { const k = blow ? 34 : 9; s.material.opacity = blow ? 0.45 : 0.2; st.forEach((q, i) => { q.x = (q.x + k * dt) % 30; O.position.set(p.pos.x + (q.x - 15) * sgn, q.y, p.pos.z + (q.z - 0.5) * 22); O.scale.setScalar(blow ? 1 : 0.6); O.updateMatrix(); s.setMatrixAt(i, O.matrix); }); s.instanceMatrix.needsUpdate = true; }
      if (blow && !blew) g.audio.play('whoosh', { vol: 1.6, pitch: 0.45 }); blew = blow; if (!blow || g.state !== 'playing' || !p.alive) return; const guard = p.state === 'block'; p.knock.x += sgn * (guard ? 4 : 52) * dt; if (!guard && (p.pos.x - cx) * sgn > half - 0.62) lost(c, back(p.pos), 'The wind threw you from the bridge.');
    });
  },
};
