import * as THREE from 'three';
import { Emitter } from '../LightPool.js';
import { makeSky, makeOcean, lavaMaterial, fireWallMaterial, makeTerrain, terrainMaterial, PropKit } from '../Environment.js';
import { WIND } from '../../core/AssetManager.js';
import { buildStatue } from '../../characters/Models.js';

// LEVEL 1 — Shores of Lakon (original content).
// Beach landing -> ruined colonnade road -> shrine of the eternal flame (checkpoint)
// -> volcanic pass with erupting vents -> the temple court of Argeon the Stone-Eyed.

const WALK = [
  [-15, 15, -38, 9],      // beach
  [15, 24, -30, -18],     // hidden cove (laurel)
  [-8, 8, -104, -38],     // colonnade road
  [8, 18, -80, -68],      // secret alcove behind a cracked wall
  [-13, 13, -126, -104],  // shrine plaza
  [-8, 8, -186, -126],    // volcanic pass
  [-21, 21, -244, -186],  // temple court (boss arena)
];

const SUN = new THREE.Vector3(-0.62, 0.32, 0.38).normalize();

function rnd(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
function smooth(a, b, x) { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); }
function n2(x, z) { return Math.sin(x * 0.13 + Math.sin(z * 0.07) * 2) * Math.cos(z * 0.11 + x * 0.05) * 0.5 + Math.sin(x * 0.37 + z * 0.29) * 0.25 + Math.sin(x * 0.9 - z * 0.7) * 0.08; }
function distWalk(x, z) {
  let d = Infinity;
  for (const [x0, x1, z0, z1] of WALK) {
    const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1);
    d = Math.min(d, Math.hypot(dx, dz));
  }
  return d;
}
function inPass(z) { return z < -124 && z > -188; }

export function height(x, z) {
  const d = distWalk(x, z);
  const n = n2(x, z);
  let h;
  if (inPass(z) && Math.abs(x) > 8.2 && Math.abs(x) < 15) {
    h = -1.1 + n * 0.2; // lava channels
  } else if (inPass(z) && Math.abs(x) >= 15) {
    h = smooth(15, 22, Math.abs(x)) * (12 + n * 6) - 1;
  } else {
    h = smooth(0.4, 8, d) * (9 + n * 7) + Math.max(0, d - 8) * 0.35;
    if (d < 0.01) h = -0.03 + n * 0.02;
  }
  // level ground under the temple
  if (z < -236) h = Math.min(h, smooth(19, 27, Math.abs(x)) * 14 + (1 - smooth(-262, -254, z)) * 14 - 0.02);
  // beach slopes into the sea to the south
  if (z > 7) {
    const sea = -(z - 7) * 0.32 - 0.03;
    h = Math.abs(x) < 34 ? Math.min(h, sea) : Math.min(h, sea + smooth(34, 60, Math.abs(x)) * 10);
  }
  return h;
}

export default {
  id: 'shores',
  name: 'Shores of Lakon', power: 1, music: 'shores',
  build(game, level) {
    const A = game.assets, M = A.mat, W = game.world, kit = new PropKit(A);
    const q = game.renderer.preset;
    const group = new THREE.Group();
    const updaters = [];
    const R = rnd(7);
    W.heightFn = height;
    for (const w of WALK) W.addWalk(...w);
    W.linkWalks();

    // ---------------- sky, lights, fog
    const sky = makeSky({ top: 0x2c558f, horizon: 0xf0b078, low: 0x3a2a26, sunDir: SUN, sun: 0xffc48a, cloud: 0x9a7a88 });
    group.add(sky);
    updaters.push((dt, t) => { sky.material.uniforms.uT.value = t; sky.position.copy(game.camera.cam.position); });
    game.scene.fog = new THREE.FogExp2(0xd8b08c, 0.0085);
    game.scene.environment = game.renderer.makeEnvironment(0x6d86b8, 0xf2b070, 0x5a4030, SUN, 0xffc890);
    game.scene.environmentIntensity = 0.75;
    const hemi = new THREE.HemisphereLight(0xc6d4f2, 0x5a4432, 1.0);
    const sun = new THREE.DirectionalLight(0xffd2a0, 3.4);
    sun.castShadow = q.shadows;
    sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
    const sc = sun.shadow.camera; sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 140;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    group.add(hemi, sun, sun.target);
    updaters.push(() => {
      const p = game.stage || game.player.pos;
      sun.target.position.set(Math.round(p.x), 0, Math.round(p.z));
      sun.position.copy(sun.target.position).addScaledVector(SUN, 70);
    });

    // ---------------- terrain & sea
    updaters.push((dt, t) => { WIND.value = t; });
    const terrain = makeTerrain(height, (x, z, h, o) => {
      const d = distWalk(x, z), steep = smooth(0.5, 2.6, Math.max(0, h)), n = n2(x * 2.1, z * 2.1);
      const beach = smooth(-46, -34, z), burnt = smooth(-118, -130, z) * smooth(-196, -184, z);
      o[2] = Math.min(1, steep * 1.1 + (inPass(z) && Math.abs(x) > 8 ? 0.4 : 0));
      o[3] = burnt * (1 - o[2] * 0.5);
      o[0] = beach * (1 - steep) + (1 - beach) * 0.25 * (1 - steep) * (0.5 + n);
      o[1] = (1 - beach) * (1 - burnt) * (1 - steep) + beach * smooth(0.25, 0.7, n) * smooth(9, 14, Math.abs(x)) * 0.8 * (1 - steep);
      if (d > 14) o[1] = Math.max(o[1], 0.55 * (0.5 + n));
    }, { x0: -90, x1: 90, z0: -290, z1: 40 }, 1.1 / q.terrainSeg, terrainMaterial(A.tex, q.terrainDetail));
    group.add(terrain);
    // far hills on the horizon, so the valley sits inside a real coastline
    group.add(farHills());
    const ocean = makeOcean({ deep: 0x123a52, shallow: 0x2f8a8a, sky: 0xf0b07a, sunDir: SUN, sun: 0xffd0a0, shoreZ: 9.5 });
    ocean.position.set(0, -0.55, 260);
    group.add(ocean);
    updaters.push((dt, t) => { ocean.material.uniforms.uT.value = t; });

    // paved floors
    const pave = (x0, x1, z0, z1, y = 0.012, tint = 1) => {
      const T = A.tex.paving, seg = 1.6, geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.round((x1 - x0) / seg), Math.round((z1 - z0) / seg));
      geo.rotateX(-Math.PI / 2); geo.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
      const p = geo.attributes.position, uv = geo.attributes.uv, c = new Float32Array(p.count * 4);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i); uv.setXY(i, x / 3.6, z / 3.6);
        // slabs sink and break up under drifted sand toward the edges
        const e = Math.min(x - x0, x1 - x, z - z0, z1 - z), k = 0.8 + n2(x * 1.9, z * 1.9) * 0.25;
        c.set([k * tint, k * 0.97 * tint, k * 0.92 * tint, smooth(-0.1, 1.9, e + n2(x * 2.6, z * 2.6) * 1.5 - 0.15)], i * 4);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(c, 4));
      const m = new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normalMap, roughnessMap: T.orm, vertexColors: true, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, color: new THREE.Color(1.25, 1.12, 0.96) });
      const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; mesh.renderOrder = -1; group.add(mesh); return mesh;
    };
    pave(-7.5, 7.5, -104, -40);
    pave(-12.5, 12.5, -126, -104);
    pave(-20.5, 20.5, -244, -186);
    pave(-5.5, 5.5, -187, -125, 0.01, 0.5);

    // lava rivers
    const lava = lavaMaterial();
    for (const s of [-1, 1]) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 66), lava);
      l.rotation.x = -Math.PI / 2; l.position.set(s * 11.6, -0.4, -156); group.add(l);
    }
    updaters.push((dt, t) => { lava.uniforms.uT.value = t; });
    const lavaLights = [];
    for (let i = 0; i < 3; i++) {
      const pl = new Emitter(0xff5a1a, 22, 22, 1.6); pl.position.set(i % 2 ? 11 : -11, 1.4, -136 - i * 22); group.add(pl); lavaLights.push(pl);
    }
    updaters.push((dt, t) => { lavaLights.forEach((l, i) => (l.intensity = 20 + Math.sin(t * 3 + i * 2) * 4)); if (Math.random() < 0.5 * q.particles) game.particles.burst('ember', new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * (9 + Math.random() * 5), -0.2, -126 - Math.random() * 60), 1); });

    // ---------------- beach set dressing: beached invader ships with black sails
    const ship1 = kit.ship(); ship1.position.set(-20, 0.55, 11); ship1.rotation.set(-0.06, Math.PI + 0.45, 0.14); group.add(ship1);
    const ship2 = kit.ship(); ship2.position.set(21, 0.3, 15); ship2.rotation.set(-0.05, Math.PI - 0.35, -0.16); group.add(ship2);
    const ship3 = kit.ship(); ship3.position.set(-14, -0.2, 66); ship3.rotation.set(0, 2.5, 0.05); ship3.scale.setScalar(1.3); group.add(ship3);
    updaters.push((dt, t) => { ship3.position.y = -0.2 + Math.sin(t * 0.8) * 0.25; ship3.rotation.z = Math.sin(t * 0.6) * 0.04; });
    // smouldering wreck
    updaters.push(() => { if (Math.random() < 0.25 * q.particles) game.particles.burst('smoke', new THREE.Vector3(-21 + Math.random() * 2, 1, 12 + Math.random() * 3), 1, { size: 1.4 }); });

    // Photoscanned boulders and cliffs dress every edge you cannot cross, so the boundary is always a visible wall of rock.
    const rk = { rockA: [], rockB: [], rockC: [] }, pb = { rockA_lo: [], rockB_lo: [], rockC_lo: [] }, cl = { cliffA: [], cliffB: [] }, names = Object.keys(rk);
    const rock = (x, z, s, o = {}) => (s < 0.5 || distWalk(x, z) > 6 ? pb : rk)[names[(R() * 3) | 0] + (s < 0.5 || distWalk(x, z) > 6 ? '_lo' : '')].push({ x, z, y: Math.min(height(x, z), height(x + s, z), height(x - s, z), height(x, z + s), height(x, z - s)) - 0.2 * s, s, ry: R() * 6.28, rx: (R() - 0.5) * 0.3, sy: 0.75 + R() * 0.5 });
    const edge = (x0, z0, x1, z1, step, s0, s1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / step)); for (let i = 0; i <= n; i++) { const t = i / n; rock(x0 + (x1 - x0) * t + (R() - 0.5) * 0.9, z0 + (z1 - z0) * t + (R() - 0.5) * 0.9, s0 + R() * (s1 - s0)); } };
    edge(-16.4, 8, -16.4, -38, 2.0, 0.9, 1.9); edge(16.4, 8, 16.4, -16, 2.0, 0.9, 1.9); edge(16.4, -32, 16.4, -38, 2.0, 1.0, 1.9);
    edge(-15.5, -39.4, -9.6, -39.4, 1.7, 1.0, 1.8); edge(15.5, -39.4, 9.6, -39.4, 1.7, 1.0, 1.8);
    edge(17, -17, 24.5, -17, 1.6, 1.1, 1.9); edge(17, -31, 24.5, -31, 1.6, 1.1, 1.9); edge(25.2, -18, 25.2, -30, 1.8, 1.2, 2.0);
    edge(-9.4, -42, -9.4, -103, 3.4, 0.6, 1.5); edge(9.4, -42, 9.4, -66, 3.4, 0.6, 1.5); edge(9.4, -82, 9.4, -103, 3.4, 0.6, 1.5);
    edge(-14.2, -105, -14.2, -125, 2.4, 0.8, 1.6); edge(14.2, -105, 14.2, -125, 2.4, 0.8, 1.6); edge(-13, -127, -9.5, -127, 1.7, 1, 1.6); edge(13, -127, 9.5, -127, 1.7, 1, 1.6);
    for (let i = 0; i < 150 * q.foliage; i++) { const x = (R() * 2 - 1) * 60, z = 20 - R() * 290, d = distWalk(x, z); if (d < 2 || d > 26 || (inPass(z) && Math.abs(x) < 16) || z > 6) continue; rock(x, z, 0.5 + R() * 2.2); }
    for (let i = 0; i < 70 * q.foliage; i++) { const x = (R() * 2 - 1) * 13, z = 6 - R() * 40; rock(x, z, 0.07 + R() * 0.12); }
    const cliff = (x, z, ry, s, sy = 1) => cl[R() < 0.6 ? 'cliffA' : 'cliffB'].push({ x, z, y: Math.max(-0.6, height(x, z) - 4.4 * s), ry, s, sy });
    for (const s of [-1, 1]) {
      for (let z = 2; z > -40; z -= 13) if (!(s > 0 && z < -12 && z > -36)) cliff(s * 24, z, s > 0 ? -Math.PI / 2 : Math.PI / 2, 1.05 + R() * 0.3);
      for (let z = -46; z > -104; z -= 14) if (!(s > 0 && z < -62 && z > -86)) cliff(s * 16.5, z, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0.85 + R() * 0.3);
      for (let z = -108; z > -126; z -= 14) cliff(s * 21, z, s > 0 ? -Math.PI / 2 : Math.PI / 2, 1.0 + R() * 0.3);
      for (let z = -196; z > -246; z -= 15) cliff(s * 30, z, s > 0 ? -Math.PI / 2 : Math.PI / 2, 1.15 + R() * 0.35);
    }
    for (const k of names) group.add(kit.scatter(k, rk[k], { lib: A.rocks, cell: 45 }));
    for (const k in pb) group.add(kit.scatter(k, pb[k], { lib: A.rocks, cell: 60, shadow: false }));
    for (const k in cl) group.add(kit.scatter(k, cl[k], { lib: A.rocks, cell: 30 }));
    // scorched cliffs and spires rise out of the lava in the pass
    const scorched = ['cliffA', 'cliffB', 'rockB'].map((k) => { const m = M[k].clone(); m.color.setRGB(0.36, 0.27, 0.25); return m; });
    const bc = [[], []], sp = [];
    for (const s of [-1, 1]) for (let z = -130; z > -188; z -= 12) bc[R() < 0.5 ? 0 : 1].push({ x: s * (20.5 + R() * 2), z, y: -1.6, ry: s > 0 ? -Math.PI / 2 : Math.PI / 2, s: 1.05 + R() * 0.4, sy: 1.25 });
    for (let i = 0; i < 30; i++) { const s = i % 2 ? 1 : -1; sp.push({ x: s * (9.6 + R() * 5.5), z: -129 - R() * 56, y: -1.2, s: 0.6 + R() * 1.2, sy: 1.2 + R() * 1.6, ry: R() * 6, rz: (R() - 0.5) * 0.4 }); }
    group.add(kit.scatter('cliffA', bc[0], { lib: A.rocks, mat: scorched[0] }), kit.scatter('cliffB', bc[1], { lib: A.rocks, mat: scorched[1] }), kit.scatter('rockB', sp, { lib: A.rocks, mat: scorched[2] }));

    // dry grass and olive trees
    const tufts = [];
    for (let i = 0; i < 2600 * q.foliage; i++) {
      const x = (R() * 2 - 1) * 30, z = -2 - R() * 124, d = distWalk(x, z), onRoad = z < -40 && Math.abs(x) < 6.2 + n2(x * 3, z * 3) * 2.4, plaza = z < -103 && Math.abs(x) < 11.5;
      if (d > 11 || onRoad || plaza || (z > -38 && (Math.abs(x) < 9 || n2(x, z) < 0.05))) continue;
      tufts.push({ x, z, y: height(x, z) - 0.02, s: 0.7 + R() * 1.0, ry: R() * 6.28 });
    }
    group.add(kit.grass(tufts));
    const trees = [[-11.2, -44, 1.5], [12.2, -56, 1.7], [-12.4, -70, 1.6], [-11.6, -92, 1.4], [12.6, -96, 1.7], [-12, -107.5, 1.35], [11.8, -106.5, 1.5], [12.2, -123, 1.35], [22.6, -19.2, 1.2], [-22, -30, 1.9], [20.5, -41, 1.8]];
    const tr = trees.map(([x, z, s]) => ({ x, z, s, y: height(x, z) - 0.1, ry: R() * 6.28 }));
    for (const part of ['trunk', 'limbs', 'leaves']) group.add(kit.scatter(part, tr, { lib: A.tree }));

    // invaders' camp on the beach
    const put = (name, x, z, ry = 0, s = 1, r = 0) => { const p = kit.piece(name); p.position.set(x, 0, z); p.rotation.y = ry; p.scale.setScalar(s); group.add(p); if (r) W.addCircle(x, z, r); return p; };
    put('tent', -11.2, -17, 0.4, 1, 1.9); put('tent', 11.4, -24.5, -0.5, 1.05, 1.9); put('rack', -12.2, -10.5, 1.2, 1, 0.8); put('stakes', 8.6, -2.6, 2.9, 1, 1.1); put('stakes', -8.6, -1.2, -2.8, 1, 1.1); put('stakes', 11.6, -15, 2.2, 1, 1.1); put('rack', 8.8, -34, -0.6, 1, 0.8);
    put('wallB', -10.9, -50, Math.PI / 2 + 0.06); put('wallA', -11.3, -84, Math.PI / 2 - 0.04); put('wallB', 10.9, -92, Math.PI / 2); put('pile', 4.4, -64, 0.4, 1, 1.0); put('pile', -4.9, -95, 2.0, 1, 1.0); put('pile', 10.6, -121, 1.1, 1, 1.0); put('pile', -13, -199, 0.3, 1.1, 1.1); put('pile', 14.5, -222, 2.1, 1.2, 1.2);

    // ---------------- colonnade road
    const colItems = [];
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
      const z = -46 - i * 7;
      const broken = (i * 7 + (s > 0 ? 3 : 0)) % 5 === 0 ? 0.35 + R() * 0.35 : 0;
      colItems.push({ x: s * 6.4, z, broken, tilt: broken ? (R() - 0.5) * 0.08 : 0 });
      W.addCircle(s * 6.4, z, 0.7);
    }
    group.add(kit.columns(colItems, M.marble));
    // entablature segments over intact neighbours
    const beams = [];
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
      const a = colItems.find((c) => c.x === s * 6.4 && c.z === -46 - i * 7), b = colItems.find((c) => c.x === s * 6.4 && c.z === -46 - (i + 1) * 7);
      if (!a.broken && !b.broken) beams.push([s * 6.4, -46 - i * 7 - 3.5]);
    }
    group.add(kit.scatter('entab', beams.map(([x, z]) => ({ x, y: 6.88, z })), { cell: 40 }));
    group.add(kit.fallenDrums([{ x: -4.2, z: -60, rot: 0.4 }, { x: -3.4, z: -61.2, rot: 0.9 }, { x: 3.8, z: -86, rot: -0.3 }, { x: 5.2, z: -99, rot: 1.2 }]));
    W.addCircle(-3.9, -60.6, 1.1); W.addCircle(3.8, -86, 0.8); W.addCircle(5.2, -99, 0.8);
    // guardian statues at the colonnade gate
    const statueMat = M.marble.clone(); statueMat.vertexColors = false; statueMat.color.setRGB(1.15, 1.08, 0.98); statueMat.normalMap = A.chars.hero.material.normalMap; statueMat.aoMap = A.chars.hero.material.aoMap;
    for (const s of [-1, 1]) {
      const st = buildStatue(statueMat);
      st.root.scale.setScalar(3.2); st.root.position.set(s * 11.2, 1.6, -40.6); st.root.rotation.y = s * -0.35;
      st.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
      group.add(st.root);
      const ped = kit.piece('ped'); ped.position.set(s * 11.2, 0, -40.6); group.add(ped);
    }
    // ---------------- shrine plaza (checkpoint)
    const tholos = kit.tholos(M.marble); tholos.position.set(-8.5, 0, -115); group.add(tholos);
    W.addCircle(-8.5, -115, 4.5);
    const altarStone = kit.brazier(); altarStone.position.set(-2.6, 0, -115); altarStone.scale.setScalar(1.15); group.add(altarStone);
    W.addCircle(-2.6, -115, 0.8);
    const flameLight = new Emitter(0x7fb8ff, 3, 12, 2); flameLight.position.set(-2.6, 2, -115); group.add(flameLight);
    const checkpoints = [{
      id: 'shrine', fx: { x: -2.6, z: -115 }, x: -1.2, z: -115, r: 3.4, facing: Math.PI, lit: false, clears: ['e1', 'e2', 'e3'],
      setLit(v) { this.lit = v; flameLight.color.set(v ? 0xffb050 : 0x7fb8ff); flameLight.intensity = v ? 14 : 3; },
    }];
    updaters.push((dt, t) => {
      const c = checkpoints[0];
      game.particles.burst(c.lit ? 'fire' : 'spirit', new THREE.Vector3(-2.6, 1.5, -115), c.lit ? 1 : 0.4, { size: 0.3, spread: 0.2 });
      flameLight.intensity = (c.lit ? 14 : 3) * (0.85 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.07);
    });

    // ---------------- temple court
    const ringCols = [];
    for (let z = -192; z >= -240; z -= 6) for (const s of [-1, 1]) { ringCols.push({ x: s * 19.6, z, broken: ((z / 6) | 0) % 3 === 0 && s > 0 ? 0.5 : 0 }); W.addCircle(s * 19.6, z, 0.8); }
    group.add(kit.columns(ringCols, M.marble, 0.6, 8));
    // four great pillars inside the court: the cyclops can be baited into them
    const great = [[-9, -204], [9, -204], [-9, -226], [9, -226]].map(([x, z]) => ({ x, z }));
    group.add(kit.columns(great, M.marble, 1.0, 9));
    for (const g of great) W.addCircle(g.x, g.z, 1.25);
    // temple facade
    group.add(kit.piece('facade'));
    const front = []; for (let i = 0; i < 8; i++) front.push({ x: -14 + i * 4, z: -247.6 });
    group.add(kit.columns(front, M.marble, 0.78, 10, 1.5));
    W.addBox(-17, 17, -252, -244.2);
    // fallen giant helm in the court (storytelling)
    { const head = kit.fallenDrums([{ x: 15.2, z: -236.6, rot: 0.5 }, { x: 16.4, z: -235, rot: 1.4 }], 0.95); group.add(head); }
    W.addCircle(15.5, -236, 2.2);
    // braziers
    const braziers = [[-6, -190], [6, -190], [-14, -240], [14, -240], [5, -112], [5, -118]];
    braziers.forEach(([x, z], i) => {
      const b = kit.brazier(); b.position.set(x, 0, z); group.add(b); W.addCircle(x, z, 0.5);
      { const l = new Emitter(0xff8a3a, 10, 14, 2); l.position.set(x, 2, z); group.add(l); updaters.push((dt, t) => (l.intensity = 9 + Math.sin(t * 11 + i) * 1.4)); }
      updaters.push(() => { if (Math.random() < 0.6 * q.particles) game.particles.burst('fire', new THREE.Vector3(x, 1.25, z), 1, { size: 0.32, spread: 0.25 }); });
    });

    // banners of the invaders on the beach
    for (const [x, z] of [[-9.6, -4], [11, -8.6], [-12.6, -25], [6.9, -37], [-6.9, -37]]) {
      const p = kit.piece('pole'), f = kit.piece('flag'); p.add(f); p.position.set(x, 0, z); p.rotation.y = -0.4; group.add(p);
      updaters.push((dt, t) => { f.rotation.y = Math.sin(t * 1.9 + x) * 0.22; f.rotation.x = Math.sin(t * 2.7 + z) * 0.05; });
      W.addCircle(x, z, 0.2, false);
    }

    // ---------------- gates (walls of flame)
    const gates = {};
    const fireMat = fireWallMaterial();
    const mkGate = (id, x0, x1, zc) => {
      const box = W.addBox(x0, x1, zc - 0.6, zc + 0.6, Infinity, false); box.active = false;
      const mat = fireMat.clone();
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 4.5), mat); mesh.position.set((x0 + x1) / 2, 2.2, zc); mesh.renderOrder = 6; group.add(mesh);
      gates[id] = { id, box, mesh, v: 0, target: 0, w: x1 - x0 };
    };
    mkGate('g1', -8, 8, -38.5); mkGate('g2', -8, 8, -104); mkGate('g3', -8, 8, -126); mkGate('g4', -8, 8, -186);

    // ---------------- breakables
    const breakables = [];
    const pots = [[-8, -5], [-8.8, -4.2], [9, -12], [9.7, -12.8], [12, -28], [-12, -30], [20, -27], [22, -20], [5, -57], [-5, -63], [-5.4, -91], [5.4, -95], [10, -109], [10.8, -110.2], [-11, -123], [6, -130], [-6, -150], [6.2, -181], [-18, -196], [18, -196], [-18, -240], [18, -238], [15.5, -78], [16.5, -77]];
    for (const [x, z] of pots) {
      const o = kit.amphora(); o.position.set(x, 0, z); o.rotation.y = R() * 6; o.scale.setScalar(0.9 + R() * 0.4); group.add(o);
      const col = W.addCircle(x, z, 0.35, false);
      breakables.push({ kind: 'pot', pos: new THREE.Vector3(x, 0, z), r: 0.4, obj: o, collider: col });
    }
    // cracked wall hiding the alcove
    const wall = kit.piece('crackwall'); wall.position.set(8.2, 0, -74); wall.rotation.y = Math.PI / 2; group.add(wall);
    const cracks = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.6), new THREE.MeshBasicMaterial({ color: 0x0c0806, transparent: true, opacity: 0.85, map: crackTexture(), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    cracks.position.set(0, 2, -0.56); cracks.rotation.y = Math.PI; wall.add(cracks);
    const wallBox = W.addBox(7.7, 8.7, -80.2, -67.8);
    breakables.push({ kind: 'wall', heavyOnly: true, pos: new THREE.Vector3(7.6, 0, -74), r: 1.4, obj: wall, collider: wallBox });
    // alcove walls so the secret area reads as a room
    for (const [x, z, ry, n] of [[13.2, -80.7, 0, 'wallA'], [13.2, -67.3, Math.PI, 'wallA'], [18.6, -74, Math.PI / 2, 'crackwall']]) { const m = kit.piece(n); m.position.set(x, 0, z); m.rotation.y = ry; group.add(m); }
    const alcoveLight = new Emitter(0xffc070, 6, 10, 2); alcoveLight.position.set(14, 3, -74); group.add(alcoveLight);

    // ---------------- interactables: lore stelae, chest, altar
    const interactables = [];
    const save = () => game.save.data;
    const stele = (x, z, rot, title, text) => {
      const s = kit.stele(); s.position.set(x, 0, z); s.rotation.y = rot; group.add(s); W.addCircle(x, z, 0.6);
      interactables.push({ x, z, r: 2.2, prompt: 'Read the stele', enabled: () => true, use: () => { game.ui.showLore(title, text); s.userData.glyphs.material.emissiveIntensity = 2.2; } });
    };
    stele(4.5, -4, -0.35, 'The Shore-Watch', 'Kallias, last shield of the shore-watch: the black sails came at dawn. They are not men alone — the dead march with them, and something vast waits in the old temple court. Hold the road. Light the eternal flame. Keep the oath.');
    stele(5.8, -72, -Math.PI / 2, 'The Mason\'s Mark', 'Behind this wall the builders hid an offering to the sea. The stone is weak where the cracks run — a light blade only scratches it. A heavy blow will open it.');
    stele(4.6, -183, -0.4, 'Argeon', 'The court beyond belongs to Argeon, the Stone-Eyed, chained here an age ago. The invaders broke his chains. He sees all who stand before him — stand beside the great pillars, and he may not see them in time.');

    const chest = kit.chest(); chest.position.set(15.6, 0, -71.5); chest.rotation.y = -Math.PI / 2; group.add(chest); W.addBox(15.2, 16, -72.1, -70.9, Infinity, false);
    interactables.push({
      x: 15.6, z: -71.5, r: 2.2, prompt: 'Open the chest', id: 'shores:chest1',
      enabled() { return !save().opened?.includes(this.id); },
      use() { (save().opened ||= []).push(this.id); chest.userData.lid.rotation.x = -1.6; level.dropLoot({ x: 14.6, z: -71.5 }, 24, 1); game.audio.play('laurel', { vol: 0.5 }); game.save.save(); },
      refresh() { chest.userData.lid.rotation.x = save().opened?.includes(this.id) ? -1.6 : 0; },
    });

    // altar of the oath (level end)
    const altarG = new THREE.Group(); altarG.position.set(0, 0, -239);
    const wreath = kit.laurel(false); wreath.position.y = 2.5; wreath.scale.setScalar(1.6);
    const altarLight = new Emitter(0xffd070, 0, 14, 2); altarLight.position.y = 3;
    altarG.add(kit.piece('altar'), wreath, altarLight); group.add(altarG);
    W.addBox(-3.4, 3.4, -242.4, -235.6, 0.4, false);
    W.addBox(-1.1, 1.1, -239.7, -238.3);
    const altarObj = {
      ready: false,
      setReady(v) { this.ready = v; wreath.visible = v; altarLight.intensity = v ? 12 : 0; },
    };
    updaters.push((dt, t) => { if (altarObj.ready) { wreath.rotation.y += dt; wreath.position.y = 2.5 + Math.sin(t * 2) * 0.1; if (Math.random() < 0.3) game.particles.burst('gold', new THREE.Vector3(0, 2.4, -239), 1, { speed: 1 }); } });
    interactables.push({ x: 0, z: -237, r: 3.0, prompt: 'Swear the Bronze Oath', enabled: () => altarObj.ready, use: () => game.completeLevel() });

    // ---------------- laurels (3 hidden collectibles)
    const laurels = [
      { id: 'shores:l1', x: 21.5, z: -24, y: 1.2 },
      { id: 'shores:l2', x: 16.5, z: -74, y: 1.2 },
      { id: 'shores:l3', x: 5.25, z: -156.75, y: 2.2 },
    ];
    for (const l of laurels) { l.obj = kit.laurel(true); l.obj.position.set(l.x, l.y, l.z); group.add(l.obj); }
    // pedestal for laurel 3 (needs a jump)
    const pedestal = kit.piece('rockped'); pedestal.position.set(5.25, 0, -156.75); group.add(pedestal);
    W.addBox(4.0, 6.5, -158, -155.5, 1.3);

    // ---------------- hazards: lava vents in the pass
    const hazards = [], ventMat = new THREE.MeshBasicMaterial({ map: ventTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, color: new THREE.Color(1.6, 1.2, 1.0) });
    for (const [x, z, off] of [[-3, -142, 0], [3.5, -152, 1.6], [-2, -166, 3.0], [2.6, -176, 0.8], [-4.5, -159, 2.3]]) {
      const crack = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), ventMat); crack.rotation.x = -Math.PI / 2; crack.position.set(x, 0.03, z); group.add(crack);
      const pillar = game.fx.makePillar(); pillar.position.set(x, 0, z); pillar.visible = false; group.add(pillar);
      const light = new Emitter(0xff6010, 2, 12, 2); light.position.set(x, 1.5, z); group.add(light);
      hazards.push({ x, z, y: 0, r: 1.6, period: 4.6, offset: off, t: 0, pillar, light });
    }

    // ---------------- encounters
    const encounters = [
      { id: 'e1', trigger: (p) => p.z < 1, waves: [[
        { type: 'raider', x: -4, z: -14, patrol: [{ x: -4, z: -14 }, { x: 5, z: -14 }], facing: 0 },
        { type: 'raider', x: 6, z: -21, facing: 0 },
      ]] },
      { id: 'e2', trigger: (p) => p.z < -19, waves: [[
        { type: 'raider', x: 0, z: -31, facing: 0 },
        { type: 'bone', x: -7, z: -29, facing: 0.4 },
        { type: 'bone', x: 7, z: -33, facing: -0.4 },
      ]] },
      { id: 'e3', trigger: (p) => p.z < -52, lock: ['g1', 'g2'], label: 'Clear the colonnade', next: 'Find the shrine of the eternal flame', waves: [
        [{ type: 'bone', x: -3, z: -66, facing: 0 }, { type: 'bone', x: 3, z: -70, facing: 0 }, { type: 'raider', x: 0, z: -76, facing: 0 }],
        [{ type: 'raider', x: -3, z: -88 }, { type: 'raider', x: 3, z: -86 }, { type: 'bone', x: 0, z: -92 }],
        [{ type: 'sentinel', x: 0, z: -96 }],
      ] },
      { id: 'e4', trigger: (p) => p.z < -133, lock: ['g3', 'g4'], label: 'Survive the burning pass', next: 'Enter the temple court', waves: [
        [{ type: 'harpy', x: -3, z: -150 }, { type: 'harpy', x: 3, z: -160 }, { type: 'raider', x: 0, z: -158, facing: 0 }],
        [{ type: 'sentinel', x: 0, z: -174 }, { type: 'bone', x: -4, z: -170 }, { type: 'bone', x: 4, z: -171 }, { type: 'harpy', x: 0, z: -180 }],
      ] },
    ];

    const bossDef = {
      pos: new THREE.Vector3(0, 0, -224), facing: 0,
      trigger: (p) => p.z < -194, lock: ['g4'],
      adds: [{ type: 'bone', x: -14, z: -200 }, { type: 'bone', x: 14, z: -200 }, { type: 'bone', x: 0, z: -236 }],
      intro: { from: new THREE.Vector3(10, 4, -200), to: new THREE.Vector3(5, 3.2, -212), look: new THREE.Vector3(0, 4.5, -224) },
    };

    const zones = [
      { z: -38, name: 'The Landing', fogColor: new THREE.Color(0xd8b08c), fog: 0.0075, amb: 'sea' },
      { z: -104, name: 'Road of Columns', fogColor: new THREE.Color(0xcda58a), fog: 0.009, amb: 'wind' },
      { z: -126, name: 'Shrine of the Eternal Flame', fogColor: new THREE.Color(0xc49c88), fog: 0.010, amb: 'wind' },
      { z: -188, name: 'The Burning Pass', fogColor: new THREE.Color(0x6a3222), fog: 0.015, amb: 'lava' },
      { z: -999, name: 'Court of the Stone-Eye', fogColor: new THREE.Color(0x98614a), fog: 0.0095, amb: 'wind' },
    ];

    level.altar = altarObj;
    return {
      group, updaters, gates, breakables, interactables, laurels, hazards, encounters, checkpoints, bossDef, zones,
      start: { x: 0, z: 5, facing: Math.PI },
      menuShot: { center: new THREE.Vector3(0, 0, 5), radius: 6.5, height: 1.2 },
    };
  },
};

function ventTexture() {
  // a burst fissure: charred rim, molten core, radiating cracks
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), r = rnd(9), g = x.createRadialGradient(128, 128, 8, 128, 128, 126);
  g.addColorStop(0, 'rgba(30,10,4,.95)'); g.addColorStop(0.45, 'rgba(22,12,9,.9)'); g.addColorStop(1, 'rgba(20,12,10,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256); x.lineCap = 'round'; x.lineJoin = 'round';
  for (const [w, col] of [[9, 'rgba(255,70,10,.35)'], [4, '#ff6a14'], [1.6, '#ffe08a']]) {
    const q = rnd(21); x.strokeStyle = col;
    for (let k = 0; k < 11; k++) {
      let a = k / 11 * 6.283 + q() * 0.4, px = 128, py = 128, l = 5 + q() * 4; x.lineWidth = w * (0.6 + q() * 0.8); x.beginPath(); x.moveTo(px, py);
      for (let i = 0; i < 9; i++) { a += (q() - 0.5) * 0.9; px += Math.cos(a) * l * 1.35; py += Math.sin(a) * l * 1.35; x.lineTo(px, py); }
      x.stroke();
    }
  }
  const m = x.createRadialGradient(128, 128, 0, 128, 128, 34); m.addColorStop(0, '#fff0b0'); m.addColorStop(0.5, '#ff7a1c'); m.addColorStop(1, 'rgba(255,60,0,0)'); x.fillStyle = m; x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function farHills() {
  // low-cost silhouettes: three ridgelines fading into haze, with a ruined acropolis on the nearest
  const g = new THREE.Group();
  [[330, 46, 0xb08078, 1.7], [470, 78, 0xc69484, 4.1], [640, 112, 0xd8a88e, 7.3]].forEach(([r, h, col, seed], k) => {
    const n = 220, P = [], I = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, land = 1 - smooth(0.35, 0.75, Math.cos(a)) * (k === 0 ? 1 : 0.8); // open to the sea (+Z)
      const y = h * land * (0.35 + 0.32 * Math.abs(Math.sin(a * 5 + seed)) + 0.2 * Math.abs(Math.sin(a * 13 + seed * 2)) + 0.1 * Math.abs(Math.sin(a * 31 + seed)) + 0.03 * Math.sin(a * 77));
      P.push(Math.sin(a) * r, -8, Math.cos(a) * r - 110, Math.sin(a) * r, y - 4, Math.cos(a) * r - 110);
      if (i < n) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I);
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(col) }, hz: { value: new THREE.Color(0xf0b987) } }, vertexShader: 'varying float y; void main(){ y = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform vec3 c, hz; varying float y; void main(){ gl_FragColor = vec4(mix(hz, c, smoothstep(-4.0, ${(h * 0.8).toFixed(1)}, y) * 0.85), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }` });
    const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = -9 - k * 0.01; g.add(mesh);
  });
  return g;
}

function crackTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.strokeStyle = '#fff'; x.lineCap = 'round';
  const r = rnd(5);
  for (let k = 0; k < 9; k++) {
    let px = 128 + (r() - 0.5) * 60, py = 64 + (r() - 0.5) * 40;
    x.lineWidth = 1 + r() * 3; x.beginPath(); x.moveTo(px, py);
    for (let i = 0; i < 8; i++) { px += (r() - 0.5) * 40; py += (r() - 0.5) * 30; x.lineTo(px, py); }
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c); return t;
}
