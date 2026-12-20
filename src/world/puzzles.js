import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Emitter } from './LightPool.js';

// Puzzles. One kind per chapter; each holds a stone door shut until it is solved, and stays solved after a checkpoint.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const white = (g) => { g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; };
const glowMat = (color, o = 0.9) => new THREE.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, color, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending });

/** a slab of stone and bronze that sinks into the ground */
export function stoneDoor(c, x0, x1, z, h = 5.5) {
  const w = x1 - x0, g = new THREE.Group(), box = c.W.addBox(x0, x1, z - 0.6, z + 0.6); box.top = h;
  const slab = new THREE.Mesh(c.block(w, h, 1.1, 0, 0, 0, 3), c.M.stoneB), band = new THREE.Mesh(white(new THREE.BoxGeometry(w, 0.28, 1.22)), c.M.bronzeDoor), top = band.clone(); band.position.y = 0.9; top.position.y = h - 0.7; g.add(slab, band, top);
  const seal = new THREE.Mesh(white(new THREE.TorusGeometry(1.15, 0.13, 12, 48)), c.M.goldT), sun = new THREE.Mesh(white(new THREE.CylinderGeometry(0.75, 0.75, 1.3, 32)).rotateX(Math.PI / 2), c.M.bronzeT); seal.position.set(0, h * 0.52, 0.58); sun.position.set(0, h * 0.52, 0); g.add(seal, sun); g.position.set((x0 + x1) / 2, 0, z); g.traverse((o) => { o.castShadow = o.receiveShadow = true; }); c.group.add(g);
  const d = { box, open: false, v: 0, set(on, now) { d.open = on; box.active = !on; if (now) { d.v = on ? 1 : 0; g.position.y = -d.v * (h + 0.6); g.visible = !on; } else { g.visible = true; c.game.audio.play('impact', { at: { x: g.position.x, z }, vol: 1.3, pitch: 0.45 }); } } };
  c.updaters.push((dt) => { const to = d.open ? 1 : 0; if (Math.abs(d.v - to) < 0.001) return; d.v += Math.sign(to - d.v) * Math.min(Math.abs(to - d.v), dt * 0.45); g.position.y = -d.v * (h + 0.6); g.position.x = (x0 + x1) / 2 + Math.sin(c.game.time * 70) * 0.025; if (Math.random() < 0.7) c.P.burst('dust', { x: x0 + Math.random() * w, y: 0.1, z: z + 0.8 }, 2, { speed: 2, size: 0.9 }); if (Math.random() < 0.3) c.game.camera.shake(0.05); if (d.v >= 0.999) g.visible = false; });
  return d;
}

/** shared bookkeeping: opening the door, remembering it, telling the player */
function puzzle(c, id, door, { reset, done = 'The way is open' }) {
  const p = { id, solved: false,
    solve() { if (p.solved) return; p.solved = true; const g = c.game; door.set(true); c.level.cleared?.add(id); const pr = g.save.data.progress; if (pr.level === c.level.id && pr.checkpoint && !pr.cleared.includes(id)) { pr.cleared.push(id); g.save.save(); } g.audio.play('laurel'); g.hud.toast(done, 'laurel'); g.level.onSolved?.(id); },
    reset(ok) { p.solved = ok; door.set(ok, true); reset(ok); } };
  c.puzzles.push(p); return p;
}

export const PUZZLES = {
  /** I: two marble shield-bearers must be pushed back onto their posts */
  weights(c, { id, door, stones, plates, box, text }) {
    const S = 2.5, st = stones.map(([x, z], i) => { const g = new THREE.Group(), b = new THREE.Mesh(c.block(1.7, 0.9, 1.7, 0, 0, 0, 2, false), c.M.stoneB); b.castShadow = b.receiveShadow = true; g.add(b); const s = c.figure(1.15); s.position.y = 0.95; g.add(s); g.position.set(x, 0, z); g.traverse((o) => { o.userData.far = true; }); c.group.add(g); // it moves, so it is never culled by where it began
      return { g, x0: x, z0: z, x, z, col: c.W.addCircle(x, z, 1.15, false), i }; });
    const pm = plates.map(([x, z]) => { const m = new THREE.Mesh(white(new THREE.CylinderGeometry(1.35, 1.5, 0.12, 36)), c.M.bronzeT), r = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.2, 40).rotateX(-Math.PI / 2), glowMat(0xffb050, 0.35)); m.position.set(x, 0.05, z); r.position.set(x, 0.13, z); m.receiveShadow = true; c.group.add(m, r); return { x, z, m, r }; });
    const set = (s) => { s.g.position.set(s.x, 0, s.z); s.col.x = s.x; s.col.z = s.z; }, on = (q) => st.some((s) => Math.hypot(s.x - q.x, s.z - q.z) < 0.6);
    const pz = puzzle(c, id, door, { reset(ok) { st.forEach((s, i) => { s.x = ok ? plates[i][0] : s.x0; s.z = ok ? plates[i][1] : s.z0; s.mv = null; set(s); }); }, done: 'The shield-bearers stand their watch' });
    for (const s of st) c.interactables.push({ get x() { return s.x; }, get z() { return s.z; }, r: 2.6, prompt: 'Push the statue', enabled: () => !pz.solved && !s.mv, use() {
      const p = c.game.player.pos, dx = s.x - p.x, dz = s.z - p.z, ax = Math.abs(dx) > Math.abs(dz), X = s.x + (ax ? Math.sign(dx) * S : 0), Z = s.z + (ax ? 0 : Math.sign(dz) * S);
      const bad = X < box[0] || X > box[1] || Z < box[2] || Z > box[3] || st.some((o) => o !== s && Math.hypot(o.x - X, o.z - Z) < 2) || c.W.circles.some((o) => o !== s.col && o.active && Math.hypot(o.x - X, o.z - Z) < o.r + 1.1);
      if (bad) { c.game.audio.play('clang', { pitch: 0.5, vol: 0.5 }); c.game.hud.toast('It will not go that way'); return; } s.mv = { x: s.x, z: s.z, X, Z, t: 0 }; c.game.audio.play('gate', { at: s, vol: 0.9 }); } });
    c.updaters.push((dt, t) => {
      for (const s of st) if (s.mv) { const m = s.mv; m.t = Math.min(1, m.t + dt / 0.9); const u = m.t * m.t * (3 - 2 * m.t); s.x = m.x + (m.X - m.x) * u; s.z = m.z + (m.Z - m.z) * u; set(s); if (Math.random() < 0.6) c.P.burst('dust', { x: s.x, y: 0.1, z: s.z }, 2, { speed: 2, size: 0.6 }); if (m.t >= 1) { s.mv = null; if (!pz.solved && pm.some((q) => Math.hypot(s.x - q.x, s.z - q.z) < 0.6)) { c.game.audio.play('clang', { pitch: 0.7, vol: 0.8 }); c.game.camera.shake(0.2); } if (!pz.solved && pm.every(on)) pz.solve(); } }
      for (const q of pm) { const k = on(q); q.m.position.y += ((k ? 0.0 : 0.05) - q.m.position.y) * 0.2; q.r.material.opacity = k ? 0.9 : 0.25 + Math.sin(t * 3) * 0.12; }
    });
    c.interactables.push({ x: text[0], z: text[1], r: 2, prompt: 'Set the statues back', enabled: () => !pz.solved, use: () => { st.forEach((s) => { s.x = s.x0; s.z = s.z0; s.mv = null; set(s); }); c.game.audio.play('gate'); } });
    const bell = c.put('rockped', text[0], text[1], 0, 0.7, 0.8); bell.position.y = -0.2; return pz;
  },

  /** II: a single shaft of moonlight, to be handed from mirror to mirror */
  mirrors(c, { id, door, source, mirrors, target, start }) {
    const disc = new THREE.CylinderGeometry(0.95, 0.95, 0.09, 36).rotateX(Math.PI / 2), rim = white(new THREE.TorusGeometry(0.95, 0.1, 10, 40)), face = new THREE.MeshStandardMaterial({ color: 0xdfe8ff, metalness: 1, roughness: 0.05 });
    const ms = mirrors.map(([x, z], i) => { const g = new THREE.Group(), h = new THREE.Group(); h.position.y = 1.75; h.add(new THREE.Mesh(disc, [c.M.bronzeT, face, c.M.bronzeT].map((m, k) => k === 1 ? m : c.M.gold)), new THREE.Mesh(rim, c.M.goldT)); const post = new THREE.Mesh(white(new THREE.CylinderGeometry(0.09, 0.3, 0.9, 14)), c.M.bronzeT); post.position.y = 0.45; const base = new THREE.Mesh(white(new THREE.CylinderGeometry(0.7, 0.85, 0.22, 24)), c.M.marble); base.position.y = 0.11; g.add(h, post, base); g.position.set(x, 0, z); g.traverse((o) => { o.castShadow = true; }); c.group.add(g); c.W.addCircle(x, z, 0.75, false); return { x, z, h, dir: start[i], a: start[i] * Math.PI / 4 }; });
    const beams = Array.from({ length: mirrors.length + 1 }, () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1, 10, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), glowMat(0xa8c8ff, 0.75)); m.frustumCulled = false; c.group.add(m); return m; });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), new THREE.MeshStandardMaterial({ color: 0x7aa0e0, emissive: 0x6ca0ff, emissiveIntensity: 0.2, roughness: 0.1, metalness: 0.2 })); gem.position.set(target[0], 1.75, target[1]); const ped = c.put('rockped', target[0], target[1], 0, 0.6, 0.8); ped.position.y = -0.1; c.group.add(gem); const li = new Emitter(0x8ab4ff, 0, 18, 1.6); li.position.set(target[0], 2.4, target[1]); c.group.add(li);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 30, 16, 1, true), glowMat(0x9cc0ff, 0.16)); shaft.position.set(source[0], 15, source[1]); c.group.add(shaft); const bowl = c.put('rockped', source[0], source[1], 0, 0.55, 0.8); bowl.position.y = -0.2;
    const pz = puzzle(c, id, door, { reset(ok) { ms.forEach((m, i) => { m.dir = ok ? m.goal : start[i]; m.a = m.dir * Math.PI / 4; }); }, done: 'Moonlight finds the stone' });
    const chain = [...mirrors, target], dirTo = (a, b) => ((Math.round(Math.atan2(b[0] - a[0], b[1] - a[1]) / (Math.PI / 4)) % 8) + 8) % 8; ms.forEach((m, i) => { m.goal = dirTo(mirrors[i], chain[i + 1]); });
    for (const m of ms) c.interactables.push({ x: m.x, z: m.z, r: 2.2, prompt: 'Turn the mirror', enabled: () => !pz.solved, use: () => { m.dir = (m.dir + 1) % 8; c.game.audio.play('clang', { at: m, pitch: 1.3, vol: 0.4 }); } });
    c.updaters.push((dt, t) => {
      for (const m of ms) { let d = m.dir * Math.PI / 4 - m.a; d = Math.atan2(Math.sin(d), Math.cos(d)); m.a += d * Math.min(1, dt * 7); m.h.rotation.y = m.a; }
      let from = V(source[0], 1.75, source[1]), to = V(mirrors[0][0], 1.75, mirrors[0][1]), i = 0, hit = false; for (; i < beams.length; i++) { const b = beams[i]; b.visible = true; b.position.copy(from); b.lookAt(to); b.scale.set(1, 1, from.distanceTo(to)); b.material.opacity = 0.6 + Math.sin(t * 9 + i) * 0.1; if (i === ms.length) { hit = true; break; } const m = ms[i]; from = V(m.x, 1.75, m.z); if (m.dir === m.goal && Math.abs(Math.sin((m.a - m.goal * Math.PI / 4) / 2)) < 0.06) { const n = chain[i + 1]; to = V(n[0], 1.75, n[1]); } else { const b2 = beams[i + 1]; b2.visible = true; b2.position.copy(from); to = from.clone().add(V(Math.sin(m.a) * 9, 0, Math.cos(m.a) * 9)); b2.lookAt(to); b2.scale.set(1, 1, 9); b2.material.opacity = 0.35; i += 2; break; } }
      for (; i < beams.length && !hit; i++) beams[i].visible = false; gem.rotation.y += dt * (hit ? 2.4 : 0.4); gem.material.emissiveIntensity += ((hit ? 3 : 0.2) - gem.material.emissiveIntensity) * Math.min(1, dt * 3); li.intensity = hit ? 24 : 2; if (hit && !pz.solved && c.game.state === 'playing') pz.solve();
    });
    return pz;
  },

  /** III: war gongs on the cliffs; all of them have to be ringing at once */
  gongs(c, { id, door, at, time = 11 }) {
    const disc = new THREE.LatheGeometry([[0, 0.12], [0.3, 0.16], [0.42, 0.06], [1.0, 0.05], [1.15, -0.02], [1.2, -0.16], [1.14, -0.16]].map(([r, y]) => new THREE.Vector2(r, y)), 48).rotateX(Math.PI / 2); white(disc);
    const marks = at.map(([x, y, z, ry], i) => { const g = new THREE.Group(), m = new THREE.Mesh(disc, c.M.bronzeT.clone()); m.material.side = THREE.DoubleSide; m.position.y = -0.2; const bar = new THREE.Mesh(white(new THREE.CylinderGeometry(0.09, 0.09, 3.2, 8)).rotateZ(Math.PI / 2), c.M.woodDark); bar.position.y = 1.45; g.add(bar); for (const s of [-1, 1]) { const p = new THREE.Mesh(white(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 8)), c.M.woodDark), r = new THREE.Mesh(white(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 5)), c.M.rope); p.position.set(s * 1.5, 0, 0); r.position.set(s * 0.6, 1.2, 0); g.add(p, r); } const ledge = new THREE.Mesh(c.block(4.4, 0.4, 1.6, 0, 0, 0, 2, false), c.M.woodDark); ledge.position.y = -2.1; g.add(m, ledge); g.position.set(x, y, z); g.rotation.y = ry; g.traverse((o) => { o.castShadow = true; }); c.group.add(g);
      const e = { mark: true, fixed: true, type: 'mark', def: { name: 'War gong', flying: true, boss: true }, pos: V(x, y - 1, z), obj: g, radius: 1.2, height: 2, hp: 1, maxHp: 1, alive: true, state: 'engage', ring: 0, takeHit() { return e.strike(); }, shotDown() { return e.strike(); }, strike() { e.ring = time; e.sw = 1; c.game.audio.play('clang', { at: e.pos, pitch: 0.3 + i * 0.07, vol: 1.6 }); c.game.audio.play('checkpoint', { vol: 0.5 }); c.game.camera.shake(0.2); const n = marks.filter((q) => q.ring > 0).length; if (n < marks.length) c.game.hud.toast(`${n} of ${marks.length} gongs ringing`, 'laurel'); return 'immune'; } }; e.m = m; return e; });
    const pz = puzzle(c, id, door, { reset(ok) { for (const e of marks) { e.ring = 0; e.sw = 0; e.alive = !ok; } }, done: 'The war gate answers the gongs' });
    c.updaters.push((dt, t) => { const p = c.game.player.pos; for (const e of marks) { e.ghost = pz.solved || e.ring > 0 || Math.hypot(p.x - e.pos.x, p.z - e.pos.z) > 34; e.ring = Math.max(0, e.ring - dt); e.sw = Math.max(0, (e.sw || 0) - dt * 0.4); e.m.rotation.x = Math.sin(t * 9) * 0.28 * e.sw; e.m.material.emissive.set(0xff8a30); e.m.material.emissiveIntensity = e.ring > 0 ? 0.25 + 0.9 * e.ring / time : 0; } if (!pz.solved && marks.every((e) => e.ring > 0)) { for (const e of marks) e.alive = false; pz.solve(); } });
    c.marks.push(...marks); return pz;
  },

  /** IV: a lost soul walks from bowl to bowl. Light them the way it goes */
  wisps(c, { id, door, bowls, order, guards }) {
    const bs = bowls.map(([x, z]) => { const b = c.kit.brazier(); b.position.set(x, 0, z); b.scale.setScalar(1.25); c.group.add(b); let coal = null; b.traverse((o) => { if (o.userData.slot === 'coal') { coal = o.material = o.material.clone(); coal.emissive.set(0x2cff9c); coal.emissiveIntensity = 0; } }); c.W.addCircle(x, z, 0.75); const l = new Emitter(0x4cffa8, 0, 14, 2); l.position.set(x, 2.2, z); c.group.add(l); return { x, z, l, coal, lit: false }; });
    const ghost = new THREE.Mesh(mergeGeometries([new THREE.ConeGeometry(0.36, 1.5, 14, 4, true).translate(0, -0.25, 0), new THREE.SphereGeometry(0.18, 16, 12).translate(0, 0.66, 0), new THREE.SphereGeometry(0.24, 14, 10).scale(1, 0.7, 0.7).translate(0, 0.36, 0)]), glowMat(0xa0ffd8, 0.3)); ghost.frustumCulled = false; c.group.add(ghost); let u = 0, n = 0, fails = 0;
    const pz = puzzle(c, id, door, { reset(ok) { n = ok ? bs.length : 0; for (const b of bs) b.lit = ok; }, done: 'The dead remember the way' });
    bs.forEach((b, i) => c.interactables.push({ x: b.x, z: b.z, r: 2.4, prompt: 'Light the bowl', enabled: () => !pz.solved && !b.lit, use() {
      const g = c.game; if (order[n] === i) { b.lit = true; n++; g.audio.play('fire', { at: b }); c.P.burst('soul', V(b.x, 1.5, b.z), 40, { speed: 5, size: 0.5 }); if (n === bs.length) pz.solve(); } else { n = 0; for (const q of bs) { if (q.lit) c.P.burst('smoke', V(q.x, 1.5, q.z), 10); q.lit = false; } g.audio.play('uiBack'); g.hud.toast('The flames go out. Follow the lost soul, from where it begins.', 'warn'); if (fails++ % 2 === 0) for (const [x, z] of guards) { const e = g.enemies.spawn('bone', { x, z }, { fx: true, alert: true }); e.encounter = { active: true }; } } } }));
    c.updaters.push((dt, t) => { for (const b of bs) { if (b.coal) b.coal.emissiveIntensity = b.lit ? 1.6 : 0; b.l.intensity = b.lit ? 13 + Math.sin(t * 11 + b.x) * 1.5 : 0; if (b.lit && Math.random() < 0.6) c.P.burst('soul', V(b.x, 1.5, b.z), 1, { size: 0.36, spread: 0.25 }); }
      const L = order.length; u = (u + dt * 0.42) % (L + 0.8); ghost.visible = !pz.solved && u < L; const k = Math.min(L - 1, Math.floor(u)), f = Math.min(1, (u - k) * 1.35), a = k ? bs[order[k - 1]] : { x: bs[order[0]].x, z: bs[order[0]].z + 7 }, b = bs[order[k]], e = f * f * (3 - 2 * f); const x = a.x + (b.x - a.x) * e, z = a.z + (b.z - a.z) * e; ghost.position.set(x, 1.4 + Math.sin(t * 3) * 0.1, z); if (ghost.visible) { if (Math.random() < 0.7) c.P.burst('ghost', V(x, 0.8, z), 1, { size: 0.22 }); if (f > 0.97 && Math.random() < 0.5) c.P.burst('soul', V(b.x, 1.8, b.z), 2, { size: 0.3 }); } });
    return pz;
  },

  /** V: bronze levers that each move more than one wall */
  levers(c, { id, doors, levers }) {
    const start = doors.map((d) => d.start), walls = doors.map((d) => stoneDoor(c, d.x0, d.x1, d.z, 5)), state = [...start], pulled = levers.map(() => 0);
    const show = (now) => walls.forEach((w, i) => { if (now || w.open !== state[i]) w.set(state[i], now); });
    const pz = puzzle(c, id, { set() { } }, { reset(ok) { start.forEach((v, i) => { state[i] = ok || v; }); pulled.fill(0); show(true); }, done: 'The maze lets go' });
    levers.forEach(([x, z, ry, flips], i) => { const g = new THREE.Group(), base = new THREE.Mesh(c.block(0.9, 0.8, 0.7, 0, 0, 0, 2, false), c.M.stoneB), arm = new THREE.Group(), rod = new THREE.Mesh(white(new THREE.CylinderGeometry(0.06, 0.08, 1.3, 10)).translate(0, 0.65, 0), c.M.bronzeT), knob = new THREE.Mesh(white(new THREE.SphereGeometry(0.15, 16, 12)).translate(0, 1.35, 0), c.M.goldT); arm.position.y = 0.75; arm.add(rod, knob); g.add(base, arm); g.position.set(x, 0, z); g.rotation.y = ry; g.traverse((o) => { o.castShadow = true; }); c.group.add(g); c.W.addCircle(x, z, 0.7, false);
      flips.forEach((f, k) => { const pip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), glowMat(0xffc860)); pip.position.set((k - (flips.length - 1) / 2) * 0.22, 0.5, 0.37); g.add(pip); });
      c.interactables.push({ x, z, r: 2.2, prompt: 'Pull the lever', enabled: () => !pz.solved, use() { pulled[i] ^= 1; for (const f of flips) state[f] = !state[f]; show(false); c.game.camera.shake(0.25); if (state.every(Boolean)) pz.solve(); } });
      c.updaters.push((dt) => { arm.rotation.x += ((pulled[i] ? 0.75 : -0.75) - arm.rotation.x) * Math.min(1, dt * 8); }); });
    return pz;
  },

  /** VI: three rings of a star map. Turning one drags the next along with it */
  rings(c, { id, door, x, z, radii, start, stones }) {
    const rs = radii.map(([a, b], i) => { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.RingGeometry(a, b, 72, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: c.A.tex.paving.map, color: [0x6c7cb8, 0x5464a0, 0x404e88][i], roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 })); m.receiveShadow = true; g.add(m); for (const r of [a + 0.06, b - 0.06]) { const e = new THREE.Mesh(new THREE.RingGeometry(r - 0.06, r + 0.06, 72).rotateX(-Math.PI / 2), c.M.gold); e.position.y = 0.012; g.add(e); }
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.22, b - a).rotateX(-Math.PI / 2), glowMat(0xffd070)); line.position.set(0, 0.05, -(a + b) / 2); line.renderOrder = 3; g.add(line); for (let k = 0; k < 7 + i * 4; k++) { const A = k * 2.4 + i, R = a + 0.4 + ((k * 0.37) % 1) * (b - a - 0.8), s = new THREE.Mesh(new THREE.CircleGeometry(0.09 + (k % 3) * 0.05, 5).rotateX(-Math.PI / 2), glowMat(0xfff0c0, 0.8)); s.position.set(Math.sin(A) * R, 0.05, Math.cos(A) * R); g.add(s); } const star = new THREE.Mesh(new THREE.CircleGeometry(0.34, 5).rotateX(-Math.PI / 2), glowMat(0xffe8a0)); star.position.set(0, 0.055, -b + 0.5); g.add(star); g.position.set(x, 0.03 + i * 0.002, z); c.group.add(g); return { g, v: start[i], a: start[i] * Math.PI / 3, line, star }; });
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 14).rotateX(-Math.PI / 2), glowMat(0xffd070, 0.25)); beam.position.set(x, 0.06, z - radii[2][1] - 7); c.group.add(beam);
    const pz = puzzle(c, id, door, { reset(ok) { rs.forEach((r, i) => { r.v = ok ? 0 : start[i]; r.a = r.v * Math.PI / 3; }); }, done: 'The stars stand as they did on the first night' });
    stones.forEach(([sx, sz], i) => { const p = c.put('rockped', sx, sz, 0, 0.55, 0.8); p.position.y = -0.15; const o = new THREE.Mesh(new THREE.TorusGeometry(0.3 + i * 0.13, 0.05, 10, 36), c.M.gold); o.position.set(sx, 1.25, sz); c.group.add(o); c.updaters.push((dt, t) => { o.rotation.y = t * 0.8; }); c.interactables.push({ x: sx, z: sz, r: 2.3, prompt: ['Turn the inner ring', 'Turn the middle ring', 'Turn the outer ring'][i], enabled: () => !pz.solved, use() { rs[i].v++; if (rs[i + 1]) rs[i + 1].v++; c.game.audio.play('gate', { at: { x: sx, z: sz }, vol: 0.8 }); c.game.camera.shake(0.12); if (rs.every((r) => r.v % 6 === 0)) c.game.after(0.9, () => pz.solve()); } }); });
    c.updaters.push((dt, t) => { for (const r of rs) { r.a += (r.v * Math.PI / 3 - r.a) * Math.min(1, dt * 4); r.g.rotation.y = r.a; const ok = r.v % 6 === 0; r.line.material.opacity = r.star.material.opacity = ok ? 0.95 : 0.35 + Math.sin(t * 2.5) * 0.1; r.line.material.color.set(ok ? 0xffe890 : 0x8ca8ff); } beam.material.opacity = pz.solved ? 0.9 : 0.22; });
    return pz;
  },
};
