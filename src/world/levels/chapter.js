import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Emitter } from '../LightPool.js';
import { makeSky, makeTerrain, terrainMaterial, fireWallMaterial, lavaMaterial, makeCloudSea, PropKit } from '../Environment.js';
import { WIND } from '../../core/AssetManager.js';
import { buildStatue } from '../../characters/Models.js';
import { BOSSES } from '../../config/gameConfig.js';
import { TRAPS } from '../traps.js';
import { PUZZLES, stoneDoor } from '../puzzles.js';
import { vista } from '../Vista.js';

// Builds a whole chapter from a compact description (see chapters.js): walkable rooms on a 1 m grid plus
// style settings. Walls, colonnades and cliffs are grown along the outline of the rooms, so what you can
// see is always exactly where you can walk.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function rnd(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const n2 = (x, z) => Math.sin(x * 0.13 + Math.sin(z * 0.07) * 2) * Math.cos(z * 0.11 + x * 0.05) * 0.5 + Math.sin(x * 0.37 + z * 0.29) * 0.25 + Math.sin(x * 0.9 - z * 0.7) * 0.08;

/** straight stretches of the outline: {x0,z0,x1,z1,len,nx,nz} with the normal pointing out of bounds */
function outline(rooms) {
  const inside = (x, z) => rooms.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1), runs = [];
  const X0 = Math.min(...rooms.map((r) => r[0])), X1 = Math.max(...rooms.map((r) => r[1])), Z0 = Math.min(...rooms.map((r) => r[2])), Z1 = Math.max(...rooms.map((r) => r[3]));
  for (let x = X0; x <= X1; x++) for (const s of [-1, 1]) for (let z = Z0, a = null; z <= Z1; z++) {
    const on = z < Z1 && inside(x - s * 0.5, z + 0.5) && !inside(x + s * 0.5, z + 0.5);
    if (on && a === null) a = z; if (!on && a !== null) { runs.push({ x0: x, x1: x, z0: a, z1: z, len: z - a, nx: s, nz: 0 }); a = null; }
  }
  for (let z = Z0; z <= Z1; z++) for (const s of [-1, 1]) for (let x = X0, a = null; x <= X1; x++) {
    const on = x < X1 && inside(x + 0.5, z - s * 0.5) && !inside(x + 0.5, z + s * 0.5);
    if (on && a === null) a = x; if (!on && a !== null) { runs.push({ z0: z, z1: z, x0: a, x1: x, len: x - a, nx: 0, nz: s }); a = null; }
  }
  return runs;
}

/** box with world-scaled UVs and darkening toward the ground */
function block(w, h, d, x, y, z, tile, shade = true) {
  const g = new THREE.BoxGeometry(w, h, d, Math.max(1, Math.round(w / 3)), 3, Math.max(1, Math.round(d / 3))); g.translate(x, y + h / 2, z);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    if (ax > 0.5) uv.setXY(i, Z / tile, Y / tile); else if (ay > 0.5) uv.setXY(i, X / tile, Z / tile); else uv.setXY(i, X / tile, Y / tile);
    const k = (shade ? 0.5 + 0.5 * smooth(0, 1.6, Y) : 1) * (0.92 + 0.1 * Math.sin(X * 1.7 + Z * 2.3)); c.set([k, k, k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

const rectDist = (r, x, z) => Math.hypot(Math.max(r[0] - x, 0, x - r[1]), Math.max(r[2] - z, 0, z - r[3]));

export function makeChapter(C) {
  const ROOMS = C.rooms, [cx0, cx1, cz0, cz1] = C.court, giant = BOSSES[C.boss], looming = giant.stand !== undefined, gap = looming ? giant.body.scale * 0.2 : 0;
  // a giant that rises behind its court needs the edge it leans over to be open
  const runs = outline(ROOMS).filter((u) => !(looming && u.nz === -1 && u.z0 === cz0));
  const pit = looming ? [-44, 44, cz0 - 46, cz0 - 1.2] : null, holes = C.holes || [];
  const dist = (x, z) => { let d = Infinity; for (const [x0, x1, z0, z1] of ROOMS) d = Math.min(d, Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))); return d; };
  const base = (x, z) => {
    const d = dist(x, z), n = n2(x, z);
    for (const h of holes) if (x > h[0] - 0.2 && x < h[1] + 0.2 && z > h[2] + 0.3 && z < h[3] - 0.3) return -30;
    if (d < 0.01) return -0.03 + n * 0.02;
    if (C.height) { const h = C.height(x, z, d, n, smooth); if (h !== undefined) return h; }
    if (C.edge === 'fall') return -smooth(0.9, 4.5, d) * 34 + n * 0.1;
    if (C.edge === 'rise') return smooth(0.6, 9, d) * (C.rise + n * 6) + Math.max(0, d - 9) * 0.35;
    return n * 0.25 * smooth(1, 6, d) + smooth(16, 44, d) * (16 + n * 12);
  };
  const height = !pit || C.edge === 'fall' ? base : (x, z) => { const k = rectDist(pit, x, z); return base(x, z) * smooth(0, 3, k) - 36 * (1 - smooth(0, 3, k)) * (1 - smooth(cz0 - 1.4, cz0 - 1, z)); };
  const cx = (cx0 + cx1) / 2, cz = (cz0 + cz1) / 2, bossPos = looming ? V(cx, 0, cz0 - gap) : V(cx, 0, C.boss === 'herald' ? cz0 + 6 : cz - 6), altarPos = V(...(C.altar || [cx, 0, cz - 2]));

  return {
    titan: C.boss, voices: C.voices || [], opening: C.opening, meeting: C.meeting, finale: C.finale,
    id: C.id, name: C.name, power: C.power || 1, music: C.id, film: C.film, ahead: C.ahead, words: C.words, route: C.route,
    build(game, level) {
      const A = game.assets, M = A.mat, W = game.world, kit = new PropKit(A), q = game.renderer.preset, group = new THREE.Group(), updaters = [], R = rnd(C.seed || 11), P = game.particles, interactables = [], breakables = [], marks = [], puzzles = [];
      const tall = C.wall && C.wall.h > 2 ? C.wall.h : 0;
      W.heightFn = tall ? (x, z) => (dist(x, z) > 0.05 ? tall : 0) : height;
      for (const r of ROOMS) W.addWalk(...r);
      W.linkWalks();

      // ---------------- air and light
      const SUN = C.sun.dir.clone().normalize();
      const sky = makeSky({ ...C.sky, sunDir: SUN, sun: C.sun.disc }); group.add(sky);
      updaters.push((dt, t) => { WIND.value = t; sky.material.uniforms.uT.value = t; sky.position.copy(game.camera.cam.position); });
      game.scene.fog = new THREE.FogExp2(C.zones[0].fogColor, C.zones[0].fog);
      game.scene.environment?.dispose(); // the last chapter's lighting map
      game.scene.environment = game.renderer.makeEnvironment(...C.env, SUN, C.sun.color);
      game.scene.environmentIntensity = C.envI ?? 0.75;
      const hemi = new THREE.HemisphereLight(C.hemi[0], C.hemi[1], C.hemi[2]), sun = new THREE.DirectionalLight(C.sun.color, C.sun.i);
      sun.castShadow = q.shadows; sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
      const sc = sun.shadow.camera; sc.left = sc.bottom = -26; sc.right = sc.top = 26; sc.near = 1; sc.far = 140; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
      group.add(hemi, sun, sun.target);
      let wide = false;
      updaters.push(() => { const p = game.stage || game.player.pos, w = !!(game.boss?.giant && ['intro', 'engage', 'stagger', 'defeat'].includes(game.boss.state)); if (w !== wide) { wide = w; const k = w ? 42 : 26; sc.left = sc.bottom = -k; sc.right = sc.top = k; sc.updateProjectionMatrix(); } sun.target.position.set(Math.round(p.x), 0, Math.round(p.z)); sun.position.copy(sun.target.position).addScaledVector(SUN, 70); });

      // ---------------- ground
      const xs = ROOMS.flatMap((r) => [r[0], r[1]]), zs = ROOMS.flatMap((r) => [r[2], r[3]]), far = C.edge === 'fall' ? 8 : 58;
      const B = { x0: Math.min(...xs) - far, x1: Math.max(...xs) + far, z0: Math.min(...zs) - (pit ? Math.max(far, 54) : far), z1: Math.max(...zs) + far };
      const mat = terrainMaterial(A.tex, q.terrainDetail); if (C.groundTint) mat.color.set(C.groundTint);
      group.add(makeTerrain(height, (x, z, h, o) => {
        const d = dist(x, z), steep = smooth(0.5, 2.6, Math.abs(h)), n = n2(x * 2.1, z * 2.1), k = smooth(0, 5, d);
        for (let i = 0; i < 4; i++) o[i] = (C.ground.in[i] * (1 - k) + C.ground.out[i] * k) * (1 - steep) * (i === 1 ? 0.6 + n : 1);
        o[2] = Math.max(o[2], steep * 1.1);
      }, B, (C.edge === 'fall' ? 0.9 : 1.3) / q.terrainSeg, mat));
      const pave = (x0, x1, z0, z1, tint = 1, y = 0.012) => {
        const T = A.tex.paving, seg = 1.6, g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.max(1, Math.round((x1 - x0) / seg)), Math.max(1, Math.round((z1 - z0) / seg))); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
        const p = g.attributes.position, uv = g.attributes.uv, c = new Float32Array(p.count * 4);
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = (0.8 + n2(x * 1.9, z * 1.9) * 0.25) * tint; uv.setXY(i, x / 3.6, z / 3.6); c.set([k, k * 0.97, k * 0.94, C.paveWorn === false ? 1 : smooth(-0.1, 1.6, Math.min(x - x0, x1 - x, z - z0, z1 - z) + n2(x * 2.6, z * 2.6) * 1.4 + 0.1)], i * 4); }
        g.setAttribute('color', new THREE.BufferAttribute(c, 4));
        const m = new THREE.Mesh(g, (level.paveMat ||= new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normalMap, roughnessMap: T.orm, vertexColors: true, transparent: true, polygonOffset: true, polygonOffsetFactor: -1 }))); m.material.color.set(C.paveTint || 0xffffff); m.receiveShadow = true; m.renderOrder = -1; group.add(m);
      };
      for (const i of C.pave || []) pave(ROOMS[i][0], ROOMS[i][1], ROOMS[i][2] - 0.2, ROOMS[i][3] + 0.2);
      for (const [x0, x1, z0, z1] of C.paveExtra || []) pave(x0, x1, z0, z1);
      if (C.below === 'clouds') { const c = makeCloudSea(C.belowColors, SUN); c.position.set(0, -9, -100); group.add(c); updaters.push((dt, t) => { c.material.uniforms.uT.value = t; }); }
      if (C.below === 'river') { const l = lavaMaterial(...C.belowColors), m = new THREE.Mesh(new THREE.PlaneGeometry(700, 800), l); m.rotation.x = -Math.PI / 2; m.position.set(0, -2.6, -130); group.add(m); updaters.push((dt, t) => { l.uniforms.uT.value = t; }); }

      // ---------------- outline: walls, columns, cliffs
      if (C.wall) {
        const t = C.wall.t || 1, h = C.wall.h, cells = new Map(), over = C.wall.cap ?? 0.16;
        for (const r of runs) {
          const cx = (r.x0 + r.x1) / 2 + r.nx * t / 2, cz = (r.z0 + r.z1) / 2 + r.nz * t / 2, w = r.nx ? t : r.len + t * 1.96, d = r.nx ? r.len + t * 1.96 : t, key = Math.floor(cz / 36);
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(block(w, h + 0.4, d, cx, -0.4, cz, C.wall.tile || 3), block(w + over * 2, 0.3, d + over * 2, cx, h, cz, 2, false));
        }
        const wm = M[C.wall.mat].clone(); if (C.wall.tint) wm.color.set(C.wall.tint).multiplyScalar(C.wall.gain || 1);
        for (const list of cells.values()) { const m = new THREE.Mesh(mergeGeometries(list), wm); m.castShadow = m.receiveShadow = true; group.add(m); }
      }
      const colMat = (list, r, h) => group.add(kit.columns(list, M.marble, r, h));
      if (C.cols) {
        const { r, h, step, off } = C.cols, items = [], beams = [];
        for (const u of runs) {
          if (u.len < step + 2) continue;
          const n = Math.floor((u.len - 2) / step), pad = (u.len - n * step) / 2;
          for (let i = 0; i <= n; i++) {
            const x = u.nx ? u.x0 + u.nx * off : u.x0 + pad + i * step, z = u.nx ? u.z0 + pad + i * step : u.z0 + u.nz * off;
            if (dist(x, z) < off - 0.2) continue;
            items.push({ x, z, broken: R() < (C.cols.broken || 0) ? 0.3 + R() * 0.5 : 0 });
            if (u.nx && C.cols.beam && i < n) beams.push([x, z + step / 2, items.length - 1]);
          }
        }
        colMat(items, r, h);
        if (beams.length) group.add(kit.scatter('entab', beams.filter(([, , i]) => !items[i].broken && !items[i + 1]?.broken).map(([x, z]) => ({ x, z, y: h + 0.88, sz: step / 7 })), { cell: 40 }));
      }
      const tintMat = (k, c) => { const m = M[k].clone(); m.color.set(c); return m; };
      const open = C.open || (() => false);
      if (C.cliffs) {
        const cl = { cliffA: [], cliffB: [] }, { step, off, s, sy = 1 } = C.cliffs;
        for (const u of runs) if (!open(u)) for (let i = step / 2; i < u.len + step / 2; i += step) {
          const x = (u.nx ? u.x0 + u.nx * off : u.x0 + i), z = (u.nx ? u.z0 + i : u.z0 + u.nz * off);
          if (dist(x, z) < off - 1.5 || (pit && rectDist(pit, x, z) < 10 && C.edge !== 'fall')) continue;
          const k = s * (0.85 + R() * 0.35); cl[R() < 0.6 ? 'cliffA' : 'cliffB'].push({ x, z, y: C.edge === 'fall' ? -3 - k * 2 : Math.max(-0.6, height(x, z) - 4.4 * k), ry: Math.atan2(-u.nx, -u.nz), s: k, sy });
        }
        for (const k in cl) group.add(kit.scatter(k, cl[k], { lib: A.rocks, cell: 30, mat: C.rockTint ? tintMat(k, C.rockTint) : null }));
      }
      // boulders: along the foot of the edge, then scattered beyond it
      const rk = { rockA: [], rockB: [], rockC: [], rockA_lo: [], rockB_lo: [], rockC_lo: [] };
      const rock = (x, z, s, y = null) => { const far = s < 0.5 || dist(x, z) > 6; rk[['rockA', 'rockB', 'rockC'][(R() * 3) | 0] + (far ? '_lo' : '')].push({ x, z, y: y ?? Math.min(height(x, z), height(x + s, z), height(x - s, z)) - 0.2 * s, s, ry: R() * 6.28, rx: (R() - 0.5) * 0.3, sy: 0.75 + R() * 0.5 }); };
      if (C.rocks) {
        const { edge, s0, s1, n = 0 } = C.rocks;
        if (edge) for (const u of runs) if (!open(u)) for (let i = 0; i <= u.len; i += edge) { const x = (u.nx ? u.x0 : u.x0 + i) + u.nx * (0.9 + R()), z = (u.nx ? u.z0 + i : u.z0) + u.nz * (0.9 + R()); if (dist(x, z) > 0.8) rock(x, z, s0 + R() * (s1 - s0)); }
        for (let i = 0; i < n * q.foliage; i++) { const x = B.x0 + R() * (B.x1 - B.x0), z = B.z0 + R() * (B.z1 - B.z0), d = dist(x, z); if (d > 3 && d < 30 && !(pit && rectDist(pit, x, z) < 4)) rock(x, z, 0.6 + R() * 2.4); }
      }
      // ---------------- helpers for hand-placed set dressing
      const put = (name, x, z, ry = 0, s = 1, r = 0) => { const p = kit.piece(name); p.position.set(x, 0, z); p.rotation.y = ry; p.scale.setScalar(s); group.add(p); if (r) W.addCircle(x, z, r); return p; };
      const statueMat = M.marble.clone(); statueMat.vertexColors = false; statueMat.color.setRGB(1.15, 1.08, 0.98); statueMat.normalMap = A.chars.hero.material.normalMap; statueMat.aoMap = A.chars.hero.material.aoMap;
      const statue = (x, z, ry, s = 2.4, solid = 0) => { const st = buildStatue(statueMat); st.root.scale.setScalar(s); st.root.position.set(x, s * 0.5, z); st.root.rotation.y = ry; st.root.traverse((o) => { if (o.isMesh) o.castShadow = true; }); group.add(st.root); const p = put('ped', x, z, ry, s / 3.2); if (solid) W.addCircle(x, z, solid); return p; };
      const fireColor = C.fire || 0xff8a3a, fireFx = C.fireFx || 'fire';
      const brazier = (x, z, solid = true) => {
        const b = kit.brazier(); b.position.set(x, 0, z); group.add(b); if (solid) W.addCircle(x, z, 0.5);
        const l = new Emitter(fireColor, 10, 15, 2); l.position.set(x, 2, z); group.add(l);
        updaters.push((dt, t) => { l.intensity = 9.5 + Math.sin(t * 11 + x) * 1.4; if (Math.random() < 0.55 * q.particles && Math.abs(z - game.camera.cam.position.z) < 45) P.burst(fireFx, V(x, 1.25, z), 1, { size: 0.32, spread: 0.25 }); });
      };
      const trees = (list) => { const tr = list.map(([x, z, s]) => ({ x, z, s, y: height(x, z) - 0.1, ry: R() * 6.28 })); for (const part of ['trunk', 'limbs', 'leaves']) group.add(kit.scatter(part, tr, { lib: A.tree })); };
      const grass = (n, keep) => { const t = []; for (let i = 0; i < n * q.foliage; i++) { const x = B.x0 + 40 + R() * (B.x1 - B.x0 - 80), z = B.z0 + 40 + R() * (B.z1 - B.z0 - 80), d = dist(x, z); if (d < 12 && !(pit && rectDist(pit, x, z) < 3) && keep(x, z, d)) t.push({ x, z, y: height(x, z) - 0.02, s: 0.7 + R(), ry: R() * 6.28 }); } group.add(kit.grass(t)); };
      const glow = (x, y, z, color, i = 10, r = 14) => { const l = new Emitter(color, i, r, 2); l.position.set(x, y, z); group.add(l); return l; };

      // ---------------- boss court; the altar lies under its floor until the giant is down
      const altarG = new THREE.Group(); altarG.position.copy(altarPos);
      const wreath = kit.laurel(false); wreath.position.y = 2.5; wreath.scale.setScalar(1.6);
      const altarLight = new Emitter(0xffd070, 0, 14, 2); altarLight.position.y = 3;
      altarG.add(kit.piece('altar'), wreath, altarLight); group.add(altarG);
      const step = W.addBox(altarPos.x - 3.4, altarPos.x + 3.4, altarPos.z - 3.4, altarPos.z + 3.4, 0.4, false), slab = W.addBox(altarPos.x - 1.1, altarPos.x + 1.1, altarPos.z - 0.7, altarPos.z + 0.7);
      const altar = { ready: false, up: 0, setReady(v) { this.ready = v; step.active = slab.active = v; altarG.visible = v; this.up = 0; altarLight.intensity = v ? 12 : 0; if (v) { const p = game.player.pos; if (Math.abs(p.x - altarPos.x) < 4 && Math.abs(p.z - altarPos.z) < 4) p.z = altarPos.z + 4.6; } } };
      updaters.push((dt, t) => { if (!altar.ready) return; if (altar.up < 1) { altar.up = Math.min(1, altar.up + dt / 2.2); game.camera.shake(0.03); for (let i = 0; i < 2; i++) P.burst('dust', V(altarPos.x + (Math.random() - 0.5) * 7, 0.1, altarPos.z + (Math.random() - 0.5) * 7), 2, { speed: 3, size: 1 }); } const u = altar.up; altarG.position.y = -(1 - u * u * (3 - 2 * u)) * 3.4; wreath.rotation.y += dt; wreath.position.y = 2.5 + Math.sin(t * 2) * 0.1; if (Math.random() < 0.3) P.burst('gold', V(altarPos.x, 2.4, altarPos.z), 1, { speed: 1 }); });

      // ---------------- checkpoint flame
      const checkpoints = C.checkpoints.map((cp, i) => {
        const fx = { x: cp.x - 2.6, z: cp.z }, fl = new Emitter(0x7fb8ff, 3, 12, 2), cb = kit.brazier(); cb.position.set(fx.x, 0, fx.z); cb.scale.setScalar(1.15); fl.position.set(fx.x, 2, fx.z); group.add(cb, fl); W.addCircle(fx.x, fx.z, 0.8);
        const c = { id: cp.id || (i ? 'door' : 'shrine'), x: cp.x - 1.2, z: cp.z, r: cp.r || (i ? 9 : 5), facing: cp.facing ?? Math.PI, lit: false, clears: cp.clears, fx, setLit(v) { this.lit = v; fl.color.set(v ? fireColor : 0x7fb8ff); } };
        updaters.push((dt, t) => { if (Math.abs(game.camera.cam.position.z - fx.z) > 60) return; const on = c.lit; P.burst(on ? fireFx : 'spirit', V(fx.x, 1.5, fx.z), on ? 1 : 0.4, { size: 0.3, spread: 0.2 }); fl.intensity = (on ? 14 : 3) * (0.85 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.07); });
        return c;
      });

      // ---------------- gates
      const gates = {}, fm = fireWallMaterial();
      for (const [id, x0, x1, z] of C.gates) {
        const box = W.addBox(x0, x1, z - 0.6, z + 0.6, Infinity, false); box.active = false;
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 4.5), fm.clone()); mesh.position.set((x0 + x1) / 2, 2.2, z); mesh.renderOrder = 6; group.add(mesh);
        gates[id] = { id, box, mesh, v: 0, target: 0, w: x1 - x0 };
      }

      // ---------------- things to break, read, open and find
      const save = () => game.save.data;
      for (const [x, z] of C.pots) { const o = kit.amphora(); o.position.set(x, 0, z); o.rotation.y = R() * 6; o.scale.setScalar(0.9 + R() * 0.4); group.add(o); breakables.push({ kind: 'pot', pos: V(x, 0, z), r: 0.4, obj: o, collider: W.addCircle(x, z, 0.35, false) }); }
      for (const [x, z, ry, title, text] of C.steles) {
        const s = kit.stele(); s.position.set(x, 0, z); s.rotation.y = ry; group.add(s); W.addCircle(x, z, 0.6);
        interactables.push({ x, z, r: 2.2, prompt: 'Read the stele', enabled: () => true, use: () => { game.ui.showLore(title, text); s.userData.glyphs.material.emissiveIntensity = 2.2; } });
      }
      C.chests.forEach(([x, z, ry], i) => {
        const c = kit.chest(); c.position.set(x, 0, z); c.rotation.y = ry; group.add(c); W.addBox(x - 0.6, x + 0.6, z - 0.6, z + 0.6, Infinity, false);
        interactables.push({ x, z, r: 2.3, prompt: 'Open the chest', id: `${C.id}:chest${i + 1}`, enabled() { return !save().opened?.includes(this.id); },
          use() { (save().opened ||= []).push(this.id); c.userData.lid.rotation.x = -1.6; level.dropLoot({ x: x + Math.sin(ry), z: z + Math.cos(ry) }, 26, 1); game.audio.play('laurel', { vol: 0.5 }); game.save.save(); },
          refresh() { c.userData.lid.rotation.x = save().opened?.includes(this.id) ? -1.6 : 0; } });
      });
      interactables.push({ x: altarPos.x, z: altarPos.z + 2, r: 3, prompt: 'Swear the Bronze Oath', enabled: () => altar.ready, use: () => game.completeLevel() });
      const laurels = C.laurels.map(([x, z, y = 1.2], i) => ({ id: `${C.id}:l${i + 1}`, x, z, y }));
      for (const l of laurels) { l.obj = kit.laurel(true); l.obj.position.set(l.x, l.y, l.z); group.add(l.obj); }

      // ---------------- hazards
      const hz = C.hazard || {}, hazards = [];
      for (const [x, z, off] of hz.at || []) {
        const ring = new THREE.Mesh(level.hzGeo ||= new THREE.RingGeometry(0.5, 1.5, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: hz.color, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 })); ring.position.set(x, 0.035, z); group.add(ring);
        const pillar = game.fx.makePillar(hz.color); pillar.position.set(x, 0, z); pillar.visible = false; group.add(pillar);
        const light = new Emitter(hz.color, 2, 12, 2); light.position.set(x, 1.5, z); group.add(light);
        hazards.push({ x, z, y: 0, r: 1.6, period: hz.period || 4.6, offset: off, t: 0, pillar, light, color: hz.color, fx: hz.fx, tall: hz.tall || 1, sound: hz.sound });
      }

      const figure = (k) => { const st = buildStatue(statueMat); st.root.scale.setScalar(k); st.root.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return st.root; };
      const ctx = { C, game, level, group, kit, A, M, W, R, q, put, rock, statue, figure, statueMat, brazier, trees, grass, glow, pave, height, dist, runs, updaters, P, columns: colMat, V, THREE, block, smooth, n2, interactables, breakables, marks, puzzles, hazards, court: { x0: cx0, x1: cx1, z0: cz0, z1: cz1 }, sun: SUN };
      ctx.door = (...a) => stoneDoor(ctx, ...a); ctx.vista = vista(ctx); level.great = [];
      C.decor?.(ctx); C.puzzle?.(ctx, PUZZLES); C.traps?.(ctx, TRAPS);
      const lib = { lib: A.rocks, cell: 45 };
      for (const k in rk) group.add(kit.scatter(k, rk[k], { ...lib, shadow: !k.endsWith('_lo'), mat: C.rockTint ? tintMat(k.slice(0, 5), C.rockTint) : null }));

      level.altar = altar;
      return {
        group, updaters, gates, breakables, interactables, laurels, hazards, marks, puzzles, encounters: C.encounters.map((e) => ({ ...e })), checkpoints, altarPos,
        bossDef: { pos: bossPos, facing: 0, kind: C.boss, guard: C.guard, arena: { x0: cx0, x1: cx1, z0: cz0, z1: cz1 }, trigger: (p) => p.z < cz1 - (C.wakeAt || 9) && p.z > cz0 && p.x > cx0 && p.x < cx1, lock: [C.gates[C.gates.length - 1][0]], adds: [] },
        zones: C.zones, start: { x: 0, z: 5, facing: Math.PI }, menuShot: C.menuShot || { center: V(0, 0, 4), radius: 6.5, height: 1.2 },
      };
    },
  };
}
