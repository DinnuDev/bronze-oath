import * as THREE from 'three';
import { makeSky, makeOcean, lavaMaterial, fireWallMaterial, makeTerrain, PropKit } from '../Environment.js';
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
  // beach slopes into the sea to the south
  if (z > 7) {
    const sea = -(z - 7) * 0.32 - 0.03;
    h = Math.abs(x) < 34 ? Math.min(h, sea) : Math.min(h, sea + smooth(34, 60, Math.abs(x)) * 10);
  }
  return h;
}

export default {
  id: 'shores',
  name: 'Shores of Lakon',
  build(game, level) {
    const A = game.assets, M = A.mat, W = game.world, kit = new PropKit(A);
    const q = game.renderer.preset;
    const group = new THREE.Group();
    const updaters = [];
    const R = rnd(7);
    W.heightFn = height;
    for (const w of WALK) W.addWalk(...w);

    // ---------------- sky, lights, fog
    const sky = makeSky({ top: 0x2a3f6e, horizon: 0xf0a463, low: 0x3a2a26, sunDir: SUN, sun: 0xffc48a, cloud: 0x9a7a88 });
    group.add(sky);
    updaters.push((dt, t) => { sky.material.uniforms.uT.value = t; sky.position.copy(game.camera.cam.position); });
    game.scene.fog = new THREE.FogExp2(0xd9a46c, 0.011);
    game.scene.environment = game.renderer.makeEnvironment(0x6d86b8, 0xf2b070, 0x5a4030, SUN, 0xffc890);
    game.scene.environmentIntensity = 0.75;
    const hemi = new THREE.HemisphereLight(0xffd8b0, 0x4a3022, 0.9);
    const sun = new THREE.DirectionalLight(0xffc58a, 3.1);
    sun.castShadow = q.shadows;
    sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
    const sc = sun.shadow.camera; sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 140;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    group.add(hemi, sun, sun.target);
    updaters.push(() => {
      const p = game.player.pos;
      sun.target.position.set(Math.round(p.x), 0, Math.round(p.z));
      sun.position.copy(sun.target.position).addScaledVector(SUN, 70);
    });

    // ---------------- terrain & sea
    const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: A.tex.stone.map, normalMap: A.tex.stone.normalMap, roughness: 0.95 });
    terrainMat.map = A.tex.stone.map.clone(); terrainMat.map.repeat.set(40, 70); terrainMat.map.needsUpdate = true;
    terrainMat.normalMap = A.tex.stone.normalMap.clone(); terrainMat.normalMap.repeat.set(40, 70); terrainMat.normalMap.needsUpdate = true;
    const sand = new THREE.Color(1.0, 0.86, 0.62), rock = new THREE.Color(0.62, 0.52, 0.44), grass = new THREE.Color(0.62, 0.6, 0.36), basalt = new THREE.Color(0.2, 0.16, 0.15), ash = new THREE.Color(0.38, 0.3, 0.27);
    const tc = new THREE.Color();
    const terrain = makeTerrain(height, (x, z, h, c) => {
      const slope = Math.min(1, Math.max(0, h) / 6);
      if (z > -40) c.copy(sand).lerp(rock, smooth(0.6, 4, h));
      else if (z > -126) c.copy(grass).lerp(rock, smooth(0.3, 3, h));
      else if (z > -188) c.copy(ash).lerp(basalt, smooth(0, 2, Math.abs(h)));
      else c.copy(rock).lerp(tc.set(0.5, 0.44, 0.4), slope);
      const v = 0.92 + n2(x * 3, z * 3) * 0.12; c.multiplyScalar(v);
    }, { x0: -90, x1: 90, z0: -290, z1: 40 }, 1.4 / q.terrainSeg, terrainMat);
    group.add(terrain);
    const ocean = makeOcean({ deep: 0x123a52, shallow: 0x2f8a8a, sky: 0xf0b07a, sunDir: SUN, sun: 0xffd0a0, shoreZ: 9.5 });
    ocean.position.set(0, -0.55, 260);
    group.add(ocean);
    updaters.push((dt, t) => { ocean.material.uniforms.uT.value = t; });

    // paved floors
    const pave = (x0, x1, z0, z1, y = 0.01) => {
      const m = M.paving.clone();
      m.map = M.paving.map.clone(); m.map.repeat.set((x1 - x0) / 4, (z1 - z0) / 4); m.map.needsUpdate = true;
      m.normalMap = M.paving.normalMap.clone(); m.normalMap.repeat.copy(m.map.repeat); m.normalMap.needsUpdate = true;
      m.roughnessMap = m.normalMap === null ? null : M.paving.roughnessMap;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), m);
      p.rotation.x = -Math.PI / 2; p.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); p.receiveShadow = true;
      group.add(p); return p;
    };
    pave(-7.5, 7.5, -104, -40);
    pave(-12.5, 12.5, -126, -104);
    pave(-20.5, 20.5, -244, -186);
    pave(-4.5, 4.5, -186, -126, 0.005).material.color.setRGB(0.45, 0.38, 0.34);

    // lava rivers
    const lava = lavaMaterial();
    for (const s of [-1, 1]) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 66), lava);
      l.rotation.x = -Math.PI / 2; l.position.set(s * 11.6, -0.4, -156); group.add(l);
    }
    updaters.push((dt, t) => { lava.uniforms.uT.value = t; });
    const lavaLights = [];
    for (let i = 0; i < Math.min(q.pointLights, 3); i++) {
      const pl = new THREE.PointLight(0xff5a1a, 22, 22, 1.6); pl.position.set(i % 2 ? 11 : -11, 1.4, -136 - i * 22); group.add(pl); lavaLights.push(pl);
    }
    updaters.push((dt, t) => { lavaLights.forEach((l, i) => (l.intensity = 20 + Math.sin(t * 3 + i * 2) * 4)); if (Math.random() < 0.5 * q.particles) game.particles.burst('ember', new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * (9 + Math.random() * 5), -0.2, -126 - Math.random() * 60), 1); });

    // ---------------- beach set dressing: beached invader ships with black sails
    const ship1 = kit.ship(M.blackCloth); ship1.position.set(-22, -0.3, 13); ship1.rotation.set(0.05, 0.5, 0.12); group.add(ship1);
    const ship2 = kit.ship(M.blackCloth); ship2.position.set(25, -0.6, 19); ship2.rotation.set(-0.03, -0.35, -0.2); group.add(ship2);
    const ship3 = kit.ship(M.blackCloth); ship3.position.set(-6, -1.6, 62); ship3.rotation.set(0, 1.2, 0.05); ship3.scale.setScalar(1.3); group.add(ship3);
    updaters.push((dt, t) => { ship3.position.y = -1.6 + Math.sin(t * 0.8) * 0.25; ship3.rotation.z = Math.sin(t * 0.6) * 0.04; });
    // smouldering wreck
    updaters.push(() => { if (Math.random() < 0.25 * q.particles) game.particles.burst('smoke', new THREE.Vector3(-21 + Math.random() * 2, 1, 12 + Math.random() * 3), 1, { size: 1.4 }); });

    // rocks along every edge of the playable space
    const rocks = [];
    for (let i = 0; i < 260 * q.foliage; i++) {
      const x = (R() * 2 - 1) * 70, z = 25 - R() * 300;
      const d = distWalk(x, z);
      if (d < 0.8 || d > 18) continue;
      if (inPass(z) && Math.abs(x) > 8 && Math.abs(x) < 15) continue;
      rocks.push({ x, z, y: height(x, z) - 0.3, s: 0.6 + R() * 2.2 + d * 0.15, ry: R() * 6, rx: R() * 0.4, sy: 0.6 + R() * 0.6 });
    }
    // cove screen rocks (hide the laurel cove)
    for (const [x, z, s] of [[15.5, -16.5, 2.2], [17, -15.6, 1.8], [15.6, -31.5, 2.4], [18, -32, 2]]) rocks.push({ x, z, y: -0.4, s, ry: x, sy: 0.9 });
    const rockGroup = kit.rocks(rocks, M.stone); group.add(rockGroup);
    // basalt spires in the pass
    const spires = [];
    for (let i = 0; i < 40; i++) { const s = i % 2 ? 1 : -1; spires.push({ x: s * (15 + R() * 6), z: -128 - R() * 58, y: 0, s: 1 + R() * 2, sy: 2 + R() * 3, ry: R() * 6 }); }
    group.add(kit.rocks(spires, M.basalt, 2));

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
    const beamMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.9, 8.2), M.marble, beams.length);
    const bo = new THREE.Object3D();
    beams.forEach(([x, z], i) => { bo.position.set(x, 6.32 + 0.56 + 0.45, z); bo.updateMatrix(); beamMesh.setMatrixAt(i, bo.matrix); });
    beamMesh.castShadow = true; group.add(beamMesh);
    group.add(kit.fallenDrums([{ x: -4.2, z: -60, rot: 0.4 }, { x: -3.4, z: -61.2, rot: 0.9 }, { x: 3.8, z: -86, rot: -0.3 }, { x: 5.2, z: -99, rot: 1.2 }], M.marble));
    W.addCircle(-3.9, -60.6, 1.1); W.addCircle(3.8, -86, 0.8); W.addCircle(5.2, -99, 0.8);
    // guardian statues at the colonnade gate
    const statueMat = M.marble.clone(); statueMat.color.setRGB(0.9, 0.86, 0.8);
    for (const s of [-1, 1]) {
      const st = buildStatue(statueMat);
      st.bones.shoulderR.rotation.set(-2.6, 0, -0.2); st.bones.elbowR.rotation.set(-0.3, 0, 0); st.bones.handR.rotation.set(-0.6, 0, 0);
      st.bones.shoulderL.rotation.set(-0.4, -1.45, 0.2); st.bones.elbowL.rotation.set(-1.35, 0, 0);
      st.bones.thighL.rotation.set(-0.25, 0, 0.05); st.bones.kneeL.rotation.set(0.2, 0, 0);
      st.root.scale.setScalar(3.2); st.root.position.set(s * 11.5, 1.6, -39); st.root.rotation.y = s * -0.35;
      st.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
      group.add(st.root);
      const ped = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.6, 3.4), M.stone); ped.position.set(s * 11.5, 0.8, -39); ped.castShadow = ped.receiveShadow = true; group.add(ped);
    }
    // ---------------- shrine plaza (checkpoint)
    const tholos = kit.tholos(M.marble); tholos.position.set(-8.5, 0, -115); group.add(tholos);
    W.addCircle(-8.5, -115, 4.5);
    const altarStone = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 1.0, 16), M.marble); altarStone.position.set(-2.6, 0.5, -115); altarStone.castShadow = true; group.add(altarStone);
    W.addCircle(-2.6, -115, 0.8);
    const flameLight = new THREE.PointLight(0x7fb8ff, 3, 12, 2); flameLight.position.set(-2.6, 2, -115); group.add(flameLight);
    const checkpoints = [{
      id: 'shrine', x: -1.2, z: -115, r: 3.4, facing: Math.PI, lit: false, clears: ['e1', 'e2', 'e3'],
      setLit(v) { this.lit = v; flameLight.color.set(v ? 0xffb050 : 0x7fb8ff); flameLight.intensity = v ? 14 : 3; },
    }];
    updaters.push((dt, t) => {
      const c = checkpoints[0];
      game.particles.burst(c.lit ? 'fire' : 'spirit', new THREE.Vector3(-2.6, 1.05, -115), c.lit ? 1 : 0.4, { size: 0.3, spread: 0.2 });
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
    for (let i = 0; i < 3; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(34 - i * 2, 0.5, 8 - i), M.marble); st.position.set(0, 0.25 + i * 0.5, -249 + i * 0.5); st.receiveShadow = st.castShadow = true; group.add(st); }
    const facade = []; for (let i = 0; i < 8; i++) facade.push({ x: -14 + i * 4, z: -248 });
    const fc = kit.columns(facade, M.marble, 0.75, 10); fc.position.y = 1.5; group.add(fc);
    const archi = new THREE.Mesh(new THREE.BoxGeometry(32, 1.6, 3), M.marble); archi.position.set(0, 13.5, -248); archi.castShadow = true; group.add(archi);
    const ped = new THREE.Shape(); ped.moveTo(-16.5, 0); ped.lineTo(16.5, 0); ped.lineTo(0, 4.2); ped.lineTo(-16.5, 0);
    const pedM = new THREE.Mesh(new THREE.ExtrudeGeometry(ped, { depth: 3, bevelEnabled: false }), M.marble); pedM.position.set(0, 14.3, -249.5); pedM.castShadow = true; group.add(pedM);
    W.addBox(-17, 17, -252, -244.2);
    // fallen giant helm in the court (storytelling)
    const helm = new THREE.Mesh(new THREE.SphereGeometry(2.2, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.6), M.bronzeDark); helm.position.set(15.5, 0.4, -236); helm.rotation.set(1.2, 0.4, 0.3); helm.castShadow = true; group.add(helm);
    W.addCircle(15.5, -236, 2.2);
    // braziers
    const braziers = [[-6, -190], [6, -190], [-14, -240], [14, -240], [5, -112], [5, -118]];
    braziers.forEach(([x, z], i) => {
      const b = kit.brazier(); b.position.set(x, 0, z); group.add(b); W.addCircle(x, z, 0.5);
      if (i < q.pointLights) { const l = new THREE.PointLight(0xff8a3a, 10, 14, 2); l.position.set(x, 2, z); group.add(l); updaters.push((dt, t) => (l.intensity = 9 + Math.sin(t * 11 + i) * 1.4)); }
      updaters.push(() => { if (Math.random() < 0.6 * q.particles) game.particles.burst('fire', new THREE.Vector3(x, 1.25, z), 1, { size: 0.32, spread: 0.25 }); });
    });

    // banners of the invaders on the beach
    const pole = new THREE.CylinderGeometry(0.05, 0.06, 4.5, 6); const flag = new THREE.PlaneGeometry(1.2, 2.2, 1, 4);
    for (const [x, z] of [[-10, -2], [11, -8], [-12, -24]]) {
      const p = new THREE.Mesh(pole, M.wood); p.position.set(x, 2.25, z); group.add(p);
      const f = new THREE.Mesh(flag, M.blackCloth); f.position.set(x + 0.62, 3.2, z); f.castShadow = true; group.add(f);
      updaters.push((dt, t) => { f.rotation.y = Math.sin(t * 2 + x) * 0.3; });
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
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.0, 4, 12.2), M.stone); wall.position.set(8.2, 2, -74); wall.castShadow = wall.receiveShadow = true; group.add(wall);
    const cracks = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.6), new THREE.MeshBasicMaterial({ color: 0x1a120c, transparent: true, opacity: 0.55, map: crackTexture() }));
    cracks.position.set(7.68, 2, -74); cracks.rotation.y = -Math.PI / 2; wall.add(cracks); cracks.position.set(-0.51, 0, 0);
    const wallBox = W.addBox(7.7, 8.7, -80.2, -67.8);
    breakables.push({ kind: 'wall', heavyOnly: true, pos: new THREE.Vector3(7.6, 0, -74), r: 1.4, obj: wall, collider: wallBox });
    // alcove walls so the secret area reads as a room
    for (const [x, z, w, d] of [[13, -80.6, 10, 0.8], [13, -67.4, 10, 0.8], [18.4, -74, 0.8, 14]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 4, d), M.stone); m.position.set(x, 2, z); m.castShadow = true; group.add(m); }
    const alcoveLight = new THREE.PointLight(0xffc070, 6, 10, 2); alcoveLight.position.set(14, 3, -74); group.add(alcoveLight);

    // ---------------- interactables: lore stelae, chest, altar
    const interactables = [];
    const save = () => game.save.data;
    const stele = (x, z, rot, title, text) => {
      const s = kit.stele(M.marble); s.position.set(x, 0, z); s.rotation.y = rot; group.add(s); W.addCircle(x, z, 0.6);
      interactables.push({ x, z, r: 2.2, prompt: 'Read the stele', enabled: () => true, use: () => { game.ui.showLore(title, text); s.userData.glyphs.material.opacity = 0.6; } });
    };
    stele(4.5, -4, Math.PI * 0.85, 'The Shore-Watch', 'Kallias, last shield of the shore-watch: the black sails came at dawn. They are not men alone — the dead march with them, and something vast waits in the old temple court. Hold the road. Light the eternal flame. Keep the oath.');
    stele(5.8, -72, -Math.PI / 2, 'The Mason\'s Mark', 'Behind this wall the builders hid an offering to the sea. The stone is weak where the cracks run — a light blade only scratches it. A heavy blow will open it.');
    stele(4.6, -183, Math.PI, 'Argeon', 'The court beyond belongs to Argeon, the Stone-Eyed, chained here an age ago. The invaders broke his chains. He sees all who stand before him — stand beside the great pillars, and he may not see them in time.');

    const chest = kit.chest(); chest.position.set(15.6, 0, -71.5); chest.rotation.y = -Math.PI / 2; group.add(chest); W.addBox(15.2, 16, -72.1, -70.9, Infinity, false);
    interactables.push({
      x: 15.6, z: -71.5, r: 2.2, prompt: 'Open the chest', id: 'shores:chest1',
      enabled() { return !save().opened?.includes(this.id); },
      use() { (save().opened ||= []).push(this.id); chest.userData.lid.rotation.x = -1.6; level.dropLoot({ x: 14.6, z: -71.5 }, 24, 1); game.audio.play('laurel', { vol: 0.5 }); game.save.save(); },
      refresh() { chest.userData.lid.rotation.x = save().opened?.includes(this.id) ? -1.6 : 0; },
    });

    // altar of the oath (level end)
    const altarG = new THREE.Group(); altarG.position.set(0, 0, -239);
    const step = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.4, 32), M.marble); step.position.y = 0.2; step.receiveShadow = true;
    const altar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.4), M.marble); altar.position.y = 1.0; altar.castShadow = true;
    const wreath = kit.laurel(false); wreath.position.y = 2.3; wreath.scale.setScalar(1.6);
    const altarLight = new THREE.PointLight(0xffd070, 0, 14, 2); altarLight.position.y = 3;
    altarG.add(step, altar, wreath, altarLight); group.add(altarG);
    W.addBox(-3.4, 3.4, -242.4, -235.6, 0.4, false);
    W.addBox(-1.1, 1.1, -239.7, -238.3);
    const altarObj = {
      ready: false,
      setReady(v) { this.ready = v; wreath.visible = v; altarLight.intensity = v ? 12 : 0; },
    };
    updaters.push((dt, t) => { if (altarObj.ready) { wreath.rotation.y += dt; wreath.position.y = 2.3 + Math.sin(t * 2) * 0.1; if (Math.random() < 0.3) game.particles.burst('gold', new THREE.Vector3(0, 2.4, -239), 1, { speed: 1 }); } });
    interactables.push({ x: 0, z: -237, r: 3.0, prompt: 'Swear the Bronze Oath', enabled: () => altarObj.ready, use: () => game.completeLevel() });

    // ---------------- laurels (3 hidden collectibles)
    const laurels = [
      { id: 'shores:l1', x: 21.5, z: -24, y: 1.2 },
      { id: 'shores:l2', x: 16.5, z: -74, y: 1.2 },
      { id: 'shores:l3', x: 5.25, z: -156.75, y: 2.2 },
    ];
    for (const l of laurels) { l.obj = kit.laurel(true); l.obj.position.set(l.x, l.y, l.z); group.add(l.obj); }
    // pedestal for laurel 3 (needs a jump)
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.3, 2.5), M.basalt); pedestal.position.set(5.25, 0.65, -156.75); pedestal.castShadow = pedestal.receiveShadow = true; group.add(pedestal);
    W.addBox(4.0, 6.5, -158, -155.5, 1.3);

    // ---------------- hazards: lava vents in the pass
    const hazards = [];
    for (const [x, z, off] of [[-3, -142, 0], [3.5, -152, 1.6], [-2, -166, 3.0], [2.6, -176, 0.8], [-4.5, -159, 2.3]]) {
      const crack = new THREE.Mesh(new THREE.CircleGeometry(1.1, 16), new THREE.MeshBasicMaterial({ color: 0xff5010 })); crack.rotation.x = -Math.PI / 2; crack.position.set(x, 0.03, z); group.add(crack);
      const pillar = game.fx.makePillar(); pillar.position.set(x, 0, z); pillar.visible = false; group.add(pillar);
      const light = new THREE.PointLight(0xff6010, 2, 12, 2); light.position.set(x, 1.5, z); group.add(light);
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
      { z: -38, name: 'The Landing', fogColor: new THREE.Color(0xd9a46c), fog: 0.010, amb: 'sea' },
      { z: -104, name: 'Road of Columns', fogColor: new THREE.Color(0xc99270), fog: 0.012, amb: 'wind' },
      { z: -126, name: 'Shrine of the Eternal Flame', fogColor: new THREE.Color(0xc08c74), fog: 0.012, amb: 'wind' },
      { z: -188, name: 'The Burning Pass', fogColor: new THREE.Color(0x6a2a1a), fog: 0.019, amb: 'lava' },
      { z: -999, name: 'Court of the Stone-Eye', fogColor: new THREE.Color(0x8a4a30), fog: 0.013, amb: 'wind' },
    ];

    level.altar = altarObj;
    return {
      group, updaters, gates, breakables, interactables, laurels, hazards, encounters, checkpoints, bossDef, zones,
      start: { x: 0, z: 5, facing: Math.PI },
      menuShot: { center: new THREE.Vector3(0, 0, 5), radius: 6.5, height: 1.2 },
    };
  },
};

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
