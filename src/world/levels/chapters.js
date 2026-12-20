import * as THREE from 'three';
import { makeChapter } from './chapter.js';
import { makeOcean, lavaMaterial } from '../Environment.js';
import { farHills, ventTexture, crackTexture } from './coast.js';

// The six chapters. Rooms are [x0, x1, z0, z1] in metres; the road starts at z = 9 and runs toward -Z.
// Encounter `trigger` is the line that wakes a group. No trap or puzzle is used in more than one chapter.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const col = (h) => new THREE.Color(h);
const zone = (z, name, fog, d, amb) => ({ z, name, fogColor: col(fog), fog: d, amb });
const enc = (id, trigger, lock, label, next, ...waves) => ({ id, trigger, lock, label, next, waves: waves.map((w) => w.map(([type, x, z, facing = 0]) => ({ type, x, z, facing }))) });
const past = (z) => (p) => p.z < z;
const E = 'Elpis', K = 'Kallias';
/** the hero walks in, then the chapter's title over his shoulder */
const arrive = (g, num, dur = 3.2) => { const p = g.player, n = g.level.def; return [
  { dur: 3.2, from: V(1.9, 0.5, 3.4), to: V(1.5, 1.2, 2.2), look: V(0, 1.2, 8), lookTo: V(0, 1.4, 5.4), fov: 42, run: () => { p.pos.set(0, 0, 8.4); p.facing = Math.PI; p.cineWalk = 1.15; } },
  title(g, num, n, dur)]; };
const title = (g, num, n, dur = 3.2, o = {}) => ({ dur, from: V(0.9, 1.7, 8), to: V(1.5, 2.6, 9.4), look: V(0, 1.5, -2), fov: 50, cut: true, card: ['Chapter ' + num, n.name, n.words.hold], ...o, run: () => { const p = g.player; p.cineWalk = 0; p.pos.set(0, 0, 5); p.facing = Math.PI; g.audio.play('checkpoint'); } });

// ------------------------------------------------------------------ I: the burning shore
const SUN1 = V(-0.62, 0.32, 0.38).normalize();
export const shores = makeChapter({
  id: 'shores', name: 'Shores of Lakon', power: 1, seed: 7, boss: 'oreios', guard: { x: 0, z: -246, kind: 'cyclops' },
  rooms: [[-26, 26, -52, 9], [26, 40, -40, -22], [-10, 10, -128, -52], [10, 24, -98, -82], [-22, 22, -166, -128], [-9, 9, -222, -166], [-32, 32, -262, -222]],
  court: [-32, 32, -262, -222], wakeAt: 8, pave: [2, 4, 6], paveExtra: [[-5.5, 5.5, -222, -166]], paveTint: 0xffeed6, edge: 'rise', rise: 11,
  height: (x, z, d, n, smooth) => {
    const ax = Math.abs(x); if (z < -165 && z > -223 && d > 0.3) { if (ax < 18) return -1.2 + n * 0.2; return smooth(18, 26, ax) * (13 + n * 6) - 1; }
    if (z > 7) { const sea = -(z - 7) * 0.32 - 0.03; return ax < 46 ? sea : sea + smooth(46, 70, ax) * 12; }
  },
  sky: { top: 0x2c558f, horizon: 0xf0b078, low: 0x3a2a26, cloud: 0x9a7a88 }, sun: { dir: SUN1, color: 0xffd2a0, disc: 0xffc48a, i: 3.4 }, env: [0x6d86b8, 0xf2b070, 0x5a4030], hemi: [0xc6d4f2, 0x5a4432, 1.0],
  ground: { in: [1, 0.12, 0, 0], out: [0.3, 0.9, 0.2, 0] }, cliffs: { step: 14, off: 11, s: 1.15, sy: 1.1 }, rocks: { edge: 2.4, s0: 0.8, s1: 1.8, n: 170 }, open: (u) => u.nz === 1 && u.z0 === 9,
  checkpoints: [{ x: 3, z: -143, clears: ['e1', 'e2', 'e3'] }, { x: 5.6, z: -216, clears: ['e4'] }],
  gates: [['g1', -10, 10, -53], ['g2', -10, 10, -127], ['g3', -9, 9, -167], ['g4', -9, 9, -221.4]],
  pots: [[-9, -6], [-9.8, -5], [13, -14], [14, -14.8], [20, -34], [-21, -38], [34, -36], [37, -25], [7, -72], [-7, -80], [-7.4, -116], [7.4, -120], [18, -134], [19, -135], [-19, -162], [8, -200], [-27, -230], [27, -232], [21, -94], [22, -93]],
  chests: [[21.6, -86, -Math.PI / 2], [-22.5, -48, 0.7]], laurels: [[36, -31], [22, -90], [6.4, -190, 2.2]],
  steles: [[5.5, -6, -0.35, 'The Shore-Watch', 'Forty names are cut here under one line: "While one shield stands, the road is closed." Thirty-nine have been crossed out, the last of them this morning.'], [8, -78, -Math.PI / 2, 'The Mason\'s Mark', 'Behind this wall the builders hid an offering to the sea. The stone is weak where the cracks run. A light blade only scratches it. A heavy blow will open it.'], [-16, -132, 0.4, 'The Two Who Wait', 'When the bearers stand on their bronze, the pass is open. When they step down, it is shut. A statue will slide straight away from the hand that pushes it.']],
  encounters: [
    enc('e1', past(1), null, '', '', [['raider', -5, -18], ['raider', 7, -24]]),
    enc('e2', past(-26), null, '', '', [['raider', 0, -42], ['bone', -10, -40, 0.4], ['bone', 10, -44, -0.4]]),
    enc('e3', past(-68), ['g1', 'g2'], 'Clear the colonnade', 'Find the shrine of the eternal flame', [['bone', -4, -86], ['bone', 4, -90], ['raider', 0, -96]], [['raider', -4, -108], ['raider', 4, -106], ['bone', 0, -114]], [['sentinel', 0, -118]]),
    enc('e4', past(-174), ['g3', 'g4'], 'Survive the burning pass', 'Enter the temple court', [['harpy', -3, -188], ['harpy', 3, -196], ['raider', 0, -192]], [['sentinel', 0, -208], ['bone', -5, -204], ['bone', 5, -206]]),
  ],
  zones: [zone(-52, 'The Landing', 0xd8b08c, 0.0062, 'sea'), zone(-128, 'Road of Columns', 0xcda58a, 0.0072, 'wind'), zone(-166, 'Shrine of the Eternal Flame', 0xc49c88, 0.008, 'wind'), zone(-224, 'The Burning Pass', 0x6a3222, 0.013, 'lava'), zone(-999, 'Under the Mountain', 0xa87058, 0.0065, 'wind')],
  words: { hold: 'Hold the temple road.', wake: 'Who… put a road… on my back?', fall: 'Let me… sleep.', end: 'The mountain lay down again, and the sea came in quietly.' },
  opening: (g) => [
    { dur: 4.4, from: V(-12, 1.1, 8), to: V(-15, 2.8, 3), look: V(-27, 5, 14), fov: 44, text: 'At dawn ten black sails came to the shores of Lakon.', run: () => { g.player.pos.set(0, 0, 8.8); g.player.facing = Math.PI; } },
    { dur: 4.4, from: V(-11, 0.9, -11), to: V(-7, 1.4, -10), look: V(1, 1.3, -20), fov: 40, text: 'The watch was forty shields. By noon it was one.', run: () => g.audio.play('grunt', { vol: 0.5 }) },
    { dur: 4.6, from: V(1.0, 1.3, -139), to: V(-0.2, 1.5, -140.4), look: V(0.4, 1.5, -143), fov: 36, stage: V(0, 0, -143), speaker: E, text: 'And there was me. A spark, in a bowl, with no one left to keep it.' },
    ...arrive(g, 'I')],
  voices: [
    { at: past(3), say: [[E, 'You. Shield. Can you hear me? I am the flame up at the shrine. Part of it, anyway.'], [K, 'Flames do not talk.'], [E, 'You have been alone for six hours. Let us both be flexible.']] },
    { at: past(-58), say: [[E, 'They are not here for the village. They are digging. Something under this road is worth ten ships to someone.']] },
    { at: past(-130), say: [[E, 'There, the bowl. Light it and I can come along.']] },
    { at: (p, l) => l.activeCheckpoint && p.z < -146, say: [[E, 'The pass is shut. Those two bearers have been dragged off their bronze. Push them home.']] },
    { at: past(-170), say: [[E, 'Watch the cracks. The ground here breathes in before it breathes out.']] },
    { at: past(-224), say: [[K, 'Argeon. They cut him loose.'], [E, 'Kallias… that is not what I am looking at. Why does the hill behind the temple have shoulders?']] },
  ],
  meeting: 'Argeon was only the lock.',
  finale: (g, A, z) => [{ dur: 4.2, from: V(5, 2.2, z + 14), to: V(8, 4, z + 20), look: V(0, 4, z - 18), fov: 46, speaker: E, text: 'There were five more asleep when I went out this morning. I do not think they are asleep now.' }, { dur: 4, from: V(-6, 2.4, 4), to: V(-12, 5, -4), look: V(-18, 6, 70), fov: 42, stage: V(0, 0, 0), text: 'Someone was going from one to the next, breaking the old oaths.', card: ['End of Chapter I', '', ''] }],
  puzzle: (c, P) => P.weights(c, { id: 'p1', door: c.door(-9, 9, -166, 5), stones: [[-6.5, -152], [9, -157]], plates: [[-14, -157], [14, -152]], box: [-20, 20, -163.5, -147], text: [18.5, -146] }),
  decor(c) {
    const { group, kit, A, M, W, R, q, put, rock, brazier, trees, grass, columns, statue, updaters, P, game, height, dist, n2, level, hazards, glow, breakables, vista, block, smooth } = c;
    group.add(farHills());
    const ocean = makeOcean({ deep: 0x123a52, shallow: 0x2f8a8a, sky: 0xf0b07a, sunDir: SUN1, sun: 0xffd0a0, shoreZ: 9.5 }); ocean.position.set(0, -0.55, 260); group.add(ocean); updaters.push((dt, t) => { ocean.material.uniforms.uT.value = t; });
    const lava = lavaMaterial(); for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(9, 60), lava); l.rotation.x = -Math.PI / 2; l.position.set(s * 13.6, -0.45, -194); group.add(l); } updaters.push((dt, t) => { lava.uniforms.uT.value = t; if (Math.random() < 0.5 * q.particles) P.burst('ember', V((Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 6), -0.2, -168 - Math.random() * 52), 1); });
    for (const [x, z] of [[12, -176], [-12, -194], [12, -212]]) glow(x, 1.4, z, 0xff5a1a, 20, 22);
    // the fleet: three on the sand, the rest still coming in
    const ship = (x, y, z, rx, ry, rz, s = 1) => { const b = kit.ship(); b.position.set(x, y, z); b.rotation.set(rx, ry, rz); b.scale.setScalar(s); group.add(b); return b; };
    ship(-30, 0.55, 12, -0.06, Math.PI + 0.45, 0.14); ship(31, 0.3, 16, -0.05, Math.PI - 0.35, -0.16); const fleet = [[-20, 66, 2.5, 1.3], [26, 88, 3.4, 1.3], [-60, 120, 2.8, 1.4], [70, 135, 3.6, 1.4], [4, 150, 3.1, 1.4]].map(([x, z, r, s]) => ship(x, -0.2, z, 0, r, 0, s)); for (const b of fleet) vista.far(b);
    updaters.push((dt, t) => { fleet.forEach((b, i) => { b.position.y = -0.2 + Math.sin(t * 0.8 + i) * 0.25; b.rotation.z = Math.sin(t * 0.6 + i * 2) * 0.05; }); if (Math.random() < 0.25 * q.particles) P.burst('smoke', V(-31 + Math.random() * 2, 1, 13 + Math.random() * 3), 1, { size: 1.6 }); });
    for (let i = 0; i < 110 * q.foliage; i++) { const x = (R() * 2 - 1) * 24, z = 6 - R() * 54; rock(x, z, 0.07 + R() * 0.13); }
    grass(2600, (x, z, d) => (z > -52 ? d < 10 && Math.abs(x) > 13 && n2(x, z) > 0.02 : z > -166 && (d > 0.2 ? d < 10 : Math.abs(x) > 8.4 && z > -128)));
    trees([[-13.6, -58, 1.6], [14, -70, 1.7], [-14.4, -90, 1.6], [-13.6, -112, 1.5], [14.6, -116, 1.7], [-19, -131, 1.4], [19.5, -131, 1.5], [20, -162, 1.4], [33, -24, 1.3], [-31, -36, 1.9], [30, -50, 1.8], [-27, -150, 1.8]]);
    put('tent', -15, -21, 0.4, 1, 1.9); put('tent', 17, -30, -0.5, 1.05, 1.9); put('tent', -19, -33, 1.1, 1.1, 2); put('rack', -16, -13, 1.2, 1, 0.8); put('stakes', 11, -4, 2.9, 1, 1.1); put('stakes', -11, -2, -2.8, 1, 1.1); put('stakes', 16, -18, 2.2, 1, 1.1); put('rack', 12, -46, -0.6, 1, 0.8);
    put('wallB', -14, -66, Math.PI / 2 + 0.06); put('wallA', -14.2, -104, Math.PI / 2 - 0.04); put('wallB', 13.4, -110, Math.PI / 2); for (const [x, z, r] of [[5.4, -82, 0.4], [-5.9, -118, 2], [16, -160, 1.1], [-24, -232, 0.3], [25, -254, 2.1]]) put('pile', x, z, r, 1.1, 1.1);
    const road = [], beams = []; for (let i = 0; i < 10; i++) for (const s of [-1, 1]) { const z = -58 - i * 7, broken = (i * 7 + (s > 0 ? 3 : 0)) % 5 === 0 ? 0.35 + R() * 0.35 : 0; if (s > 0 && z < -80 && z > -100) continue; road.push({ x: s * 8, z, broken }); W.addCircle(s * 8, z, 0.7); } columns(road, 0.55, 6); for (const a of road) if (!a.broken && road.some((b) => b.x === a.x && b.z === a.z - 7 && !b.broken)) beams.push({ x: a.x, y: 6.88, z: a.z - 3.5 }); group.add(kit.scatter('entab', beams, { cell: 40 }));
    group.add(kit.fallenDrums([{ x: -5, z: -76, rot: 0.4 }, { x: -4.2, z: -77.2, rot: 0.9 }, { x: 4.6, z: -104, rot: -0.3 }])); W.addCircle(-4.7, -76.6, 1.1); W.addCircle(4.6, -104, 0.8);
    for (const s of [-1, 1]) statue(s * 13.5, -55, s * -0.35, 3.2);
    const th = kit.tholos(M.marble); th.position.set(-15, 0, -143); group.add(th); W.addCircle(-15, -143, 4.5); for (const [x, z] of [[-6, -130.5], [6, -130.5], [21, -150], [-21, -152], [-7, -224.5], [7, -224.5], [-29, -240], [29, -240]]) brazier(x, z);
    for (const [x, z] of [[-13, -5], [15, -10], [-17, -28], [9, -50.5], [-9, -50.5]]) { const p = kit.piece('pole'), f = kit.piece('flag'); p.add(f); p.position.set(x, 0, z); p.rotation.y = -0.4; group.add(p); W.addCircle(x, z, 0.2, false); updaters.push((dt, t) => { f.rotation.y = Math.sin(t * 1.9 + x) * 0.22; }); }
    // the cracked wall and the room behind it
    const wall = kit.piece('crackwall'); wall.position.set(10.2, 0, -90); wall.rotation.y = Math.PI / 2; wall.scale.x = 1.3; group.add(wall); const cr = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.6), new THREE.MeshBasicMaterial({ color: 0x0c0806, transparent: true, opacity: 0.85, map: crackTexture(), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); cr.position.set(0, 2, -0.56); cr.rotation.y = Math.PI; wall.add(cr);
    breakables.push({ kind: 'wall', heavyOnly: true, pos: V(9.6, 0, -90), r: 1.4, obj: wall, collider: W.addBox(9.7, 10.7, -98.2, -81.8) }); glow(17, 3, -90, 0xffc070, 6, 12);
    const pd = put('rockped', 6.4, -190); W.addBox(5.15, 7.65, -191.25, -188.75, 1.3); pd.position.y = 0;
    // vents in the pass
    const vm = new THREE.MeshBasicMaterial({ map: ventTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, color: new THREE.Color(1.6, 1.2, 1.0) });
    for (const [x, z, off] of [[-3, -178, 0], [4, -184, 1.6], [-2.4, -193, 3], [3, -201, 0.8], [-5, -206, 2.3], [0.4, -212, 3.8]]) { const k = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), vm); k.rotation.x = -Math.PI / 2; k.position.set(x, 0.03, z); group.add(k); const pillar = game.fx.makePillar(); pillar.position.set(x, 0, z); pillar.visible = false; group.add(pillar); hazards.push({ x, z, y: 0, r: 1.6, period: 4.6, offset: off, t: 0, pillar, light: glow(x, 1.5, z, 0xff6010, 2, 12) }); }
    // the temple front: what stands behind it will come through it
    const ring = []; for (let z = -230; z >= -258; z -= 7) for (const s of [-1, 1]) { ring.push({ x: s * 30.4, z, broken: ((z / 7) | 0) % 3 === 0 && s > 0 ? 0.5 : 0 }); W.addCircle(s * 30.4, z, 0.8); } columns(ring, 0.65, 8.5);
    const front = new THREE.Group(), fp = kit.piece('facade'); fp.position.z = -17.4; front.add(fp, kit.columns(Array.from({ length: 8 }, (_, i) => ({ x: -14 + i * 4, z: -265 })), M.marble, 0.78, 10, 1.5)); group.add(front);
    const great = [[-11, -236], [11, -236], [-11, -254], [11, -254]].map(([x, z]) => ({ x, z })), pl = great.map((o) => W.addCircle(o.x, o.z, 1.25)); let down = 0;
    const pillars = new THREE.Group(); group.add(pillars); pillars.add(kit.columns(great, M.marble, 1, 9));
    level.onReset = () => { down = 0; const ok = level.cleared.has('guard'); front.position.set(0, 0, 0); front.rotation.set(0, 0, 0); front.visible = !level.cleared.has('boss'); pillars.visible = !ok; for (const k of pl) k.active = !ok; };
    level.onRise = () => { down = 0.001; game.audio.play('impact', { vol: 1.6, pitch: 0.4 }); };
    updaters.push((dt) => { if (!down || down > 4) return; down += dt; front.position.y = -down * down * 2.2; front.position.x = Math.sin(down * 50) * 0.12; front.rotation.x = down * 0.05; if (pillars.visible) { pillars.visible = false; for (const k of pl) k.active = false; for (const o of great) P.burst('dust', V(o.x, 3, o.z), 40, { speed: 7, size: 2 }); } for (let i = 0; i < 4; i++) P.burst('dust', V((Math.random() - 0.5) * 34, Math.random() * 5, -262), 2, { speed: 6, size: 2.6 }); game.camera.shake(0.06); if (down > 3) front.visible = false; });
    vista.ring(16, 190, 330, 8, 14, { tint: 0xb89a8a, from: 0.9, to: 5.4, sy: 1.5 }); vista.columns([[-70, -120], [-78, -150], [74, -90], [84, -200]].map(([x, z], i) => ({ x, z, broken: i % 2 ? 0.6 : 0 })), 4, 44, 4); vista.colossus(-92, 8, 40, 34, 0.9, c.statueMat);
    vista.birds(16, { y: 16, r: 34, color: 0xe8e0d4, size: 0.8 }); vista.motes('dust', 0.25, { size: 0.12 });
  },
});

// ------------------------------------------------------------------ II: moonlit sanctuary
export const temple = makeChapter({
  id: 'temple', name: 'Temple of the Silent Gods', power: 1.06, seed: 23, boss: 'goddess',
  rooms: [[-16, 16, -40, 9], [-7, 7, -66, -40], [-26, 26, -116, -66], [26, 44, -104, -82], [-6, 6, -154, -116], [-18, 18, -188, -154], [-34, -18, -180, -162], [-7, 7, -212, -188], [-32, 32, -246, -212]],
  court: [-32, 32, -246, -212], pave: [0, 1, 2, 3, 4, 5, 6, 7, 8], paveTint: 0xdfe6ff, edge: 'flat', rise: 8,
  sky: { top: 0x0a1230, horizon: 0x2c4066, low: 0x0a0d18, cloud: 0x1c2744, stars: 1.6, disc: 9 },
  sun: { dir: V(0.45, 0.62, 0.3), color: 0xc6d4ff, disc: 0xbcd0ff, i: 2.5 }, env: [0x2a3450, 0x4a5568, 0x24221e], hemi: [0x8c9cc4, 0x3c3630, 1.2], envI: 0.85,
  ground: { in: [0.5, 0.4, 0, 0.2], out: [0.1, 1, 0.1, 0.1] }, groundTint: 0xa0a8b8,
  wall: { h: 1.0, mat: 'marble', cap: 0.14, tile: 3 }, cols: { r: 0.72, h: 9, step: 7, off: 2.1, beam: true, broken: 0.1 }, rocks: { n: 70 }, fire: 0xff9a4a,
  checkpoints: [{ x: 2, z: -168, clears: ['e1', 'e2', 'e3'] }, { x: 4.6, z: -206, clears: ['e4'] }],
  gates: [['g1', -7, 7, -65], ['g2', -6, 6, -117], ['g3', -7, 7, -211.4]],
  pots: [[-13, -8], [13.4, -14], [-13.6, -34], [22, -70], [-23, -74], [23, -112], [-22.5, -110], [40, -86], [41, -87], [15, -158], [-15.4, -184], [-30, -166], [-27, -216], [27, -218]],
  chests: [[41.5, -93, -Math.PI / 2], [-31.5, -171, Math.PI / 2]], laurels: [[38, -99], [13.6, -37], [-30, -177]],
  steles: [[6, -5, -0.35, 'The Quiet', 'We asked and asked. Rain, sons, revenge, rain. She heard every word of it for a thousand years, and one night she asked us, politely, to stop.'], [-9, -70, 0.3, 'The Night Glass', 'Moonlight comes down in one place. Turn each mirror to face the next, and the last to face the stone. The house opens to light, never to a voice.'], [4.6, -192, -0.3, 'Her Face', 'Nobody may say what is under the veil. Those who looked did not say anything again. Keep stone between you.']],
  encounters: [
    enc('e1', past(-2), null, '', '', [['raider', -5, -20], ['raider', 6, -26], ['bone', 0, -32]]),
    enc('e2', past(-40), null, '', '', [['sentinel', 0, -56]]),
    enc('e3', past(-74), ['g1', 'g2'], 'Break the silence', 'Bring the moonlight to the stone', [['bone', -10, -88], ['bone', 10, -88], ['raider', 0, -100]], [['harpy', -8, -104], ['harpy', 8, -102], ['raider', 12, -92]], [['sentinel', -8, -104], ['raider', 8, -106], ['raider', 0, -108]]),
    enc('e4', past(-186), null, '', 'Go in quietly', [['sentinel', 0, -200], ['bone', -4, -203], ['bone', 4, -203]]),
  ],
  zones: [zone(-40, 'The Outer Court', 0x24365a, 0.0075, 'wind'), zone(-66, 'Walk of Lamps', 0x1e2e50, 0.009, 'wind'), zone(-116, 'House of Mirrors', 0x243454, 0.008, 'wind'), zone(-154, 'The Hanging Moons', 0x1e2e50, 0.009, 'wind'), zone(-188, 'Shrine of the Second Flame', 0x1c2a4c, 0.009, 'wind'), zone(-999, 'The Roofless Sanctum', 0x2a3c62, 0.0065, 'wind')],
  words: { hold: 'Pass through without a word.', wake: '…', fall: 'Thank you. It is so quiet.', end: 'Nobody prayed in that house again. It was the kindest thing they could have done.' },
  opening: (g) => [
    { dur: 5, from: V(11, 20, -236), to: V(8, 17, -234), look: V(0, 0, -206), lookTo: V(0, 0, -190), fov: 60, stage: V(0, 0, -215), text: 'North of Lakon there is a house where no one is allowed to speak.' },
    { dur: 4.2, from: V(-13, 1.2, -80), to: V(-9, 2.2, -84), look: V(6, 3, -96), fov: 44, stage: V(0, 0, -90), text: 'Someone had walked through it the night before, saying one name very loudly.' },
    { dur: 3.6, from: V(-3.4, 1.1, 1.5), to: V(-1.6, 1.4, 2.4), look: V(0.2, 1.4, 5.4), fov: 38, speaker: E, text: 'I will whisper. You just walk.', run: () => { g.player.pos.set(0, 0, 8); g.player.facing = Math.PI; g.player.cineWalk = 1.0; } },
    title(g, 'II', g.level.def)],
  voices: [
    { at: past(-12), say: [[E, '(quietly) The thing under your road was the first. She is the second. All she ever wanted was quiet.'], [K, 'Then who woke her?'], [E, 'Look at the dust. One set of footprints, and they never touch the stairs.']] },
    { at: (p, l) => l.cleared.has('e3') && p.z < -70, say: [[E, 'That beam wants to go somewhere. Hand it along, mirror to mirror.']] },
    { at: past(-118), say: [[E, 'Moons on ropes. Lovely. Wait for one to pass, then follow it.']] },
    { at: past(-156), say: [[K, 'You were lit in Lakon. How do you know this house?'], [E, 'I have been in a great many bowls. Before that I was in a jar.']] },
    { at: past(-196), say: [[E, 'She is right there, above the wall. Do not let her look at you. Use her own mirrors.']] },
  ],
  finale: (g, A, z) => [{ dur: 4.4, from: V(-6, 2, z + 12), to: V(-9, 3.4, z + 16), look: V(0, 5, z - 16), fov: 46, speaker: K, text: 'She was not guarding anything. She was hiding.' }, { dur: 4.2, from: V(5, 2.5, z + 26), to: V(8, 6, z + 34), look: V(0, 4, z - 10), fov: 42, stage: V(0, 0, z + 16), text: 'On the far side of the hills the desert road had begun to move.', card: ['End of Chapter II', '', ''] }],
  puzzle: (c, P) => P.mirrors(c, { id: 'p1', door: c.door(-6, 6, -116, 6), source: [-17, -78], mirrors: [[-17, -94], [-5, -94], [9, -80], [17, -80], [17, -106]], target: [5, -106], start: [4, 7, 3, 1, 2] }),
  traps: (c, T) => T.blades(c, [{ z: -123, w: 6, period: 2.8 }, { z: -130, w: 6, period: 2.5, off: 0.9 }, { z: -137, w: 6, period: 2.9, off: 1.7 }, { z: -143.5, w: 6, period: 2.3, off: 0.4 }, { z: -149, w: 6, period: 2.3, off: 1.55 }]),
  decor(c) {
    const { statue, brazier, trees, grass, columns, W, put, glow, vista, M, kit, group, statueMat, figure, R, height } = c;
    for (const s of [-1, 1]) {
      statue(s * 12, -37, s * -0.3, 3.2, 1.6); for (const z of [-76, -112]) statue(s * 23, z, -s * Math.PI / 2, 3, 1.6); statue(s * 14.6, -184, s * -0.5, 2.8, 1.5);
      for (const z of [-44, -54, -63]) brazier(s * 5.8, z); for (const z of [-30, 4]) brazier(s * 14.4, z); brazier(s * 5, -119); brazier(s * 5, -151); brazier(s * 15.6, -157); brazier(s * 5.6, -191); brazier(s * 29.6, -215);
    }
    const pit = [[-11, -226], [11, -226], [-22, -233], [22, -233], [0, -221]].map(([x, z]) => ({ x, z })); columns(pit, 1.25, 11); for (const p of pit) W.addCircle(p.x, p.z, 1.5);
    const hall = [[-21, -86], [21, -92], [-21, -100], [12, -113], [-12, -113], [-12, -69], [12, -69]].map(([x, z]) => ({ x, z })); columns(hall, 0.8, 9); for (const p of hall) W.addCircle(p.x, p.z, 1);
    trees([[-21, -6, 1.6], [21.5, -18, 1.9], [-20, -34, 1.7], [-13, -50, 1.8], [13.5, -58, 1.6], [-32, -80, 1.8], [33, -112, 1.9], [-14, -126, 1.7], [13, -140, 1.6], [24, -160, 1.9], [13, -198, 1.7], [-13.5, -202, 1.8], [36, -20, 2.2], [-36, -50, 2.2]]); grass(2400, (x, z, d) => d > 1.6);
    glow(0, 7, -92, 0x5c88ff, 14, 24); glow(35, 4, -93, 0xffb060, 10, 16); glow(-26, 4, -171, 0xffb060, 10, 16);
    // a valley of kneeling giants that never woke, under the moon
    for (const [x, y, z, s, r] of [[-95, -8, -60, 34, 1.3], [105, -14, -130, 42, -1.4], [-120, -10, -190, 46, 1.2], [80, -8, -250, 36, -0.8], [0, -20, 110, 60, 3.14]]) vista.colossus(x, y, z, s, r, statueMat);
    vista.ring(18, 170, 300, 7, 12, { tint: 0x8a9cc8, sy: 1.3 }); vista.tholos(-64, 6, -120, 5); vista.columns(Array.from({ length: 9 }, (_, i) => ({ x: 58, z: -20 - i * 16, broken: i % 4 === 2 ? 0.6 : 0 })), 2.4, 26, 0);
    vista.motes('azure', 0.35, { size: 0.09, y1: 3 }); vista.motes('gold', 0.2, { size: 0.06, y1: 2.4 }); vista.birds(7, { y: 14, r: 22, color: 0x10131c, size: 0.6, speed: 1.6 });
  },
});

// ------------------------------------------------------------------ III: red war canyon
export const valley = makeChapter({
  id: 'valley', name: 'Valley of Spears', power: 1.1, seed: 41, boss: 'wyrm',
  rooms: [[-18, 18, -44, 9], [4, 18, -78, -44], [-28, 28, -134, -78], [-28, -14, -180, -134], [-36, -28, -154, -144], [-14, -6, -170, -160], [-28, 16, -208, -180], [16, 34, -204, -186], [-7, 7, -238, -208], [-36, 36, -306, -238]],
  court: [-36, 36, -306, -238], wakeAt: 12, pave: [8], paveTint: 0xe8b890, edge: 'rise', rise: 16, route: [[9, -40], [11, -50], [11, -82], [-14, -120], [-21, -132], [-21, -182], [0, -200], [0, -236]],
  sky: { top: 0x3a6aa8, horizon: 0xf2c890, low: 0x5a3420, cloud: 0xc8a48c }, sun: { dir: V(-0.5, 0.75, 0.25), color: 0xffe2b0, disc: 0xffdca8, i: 4.0 }, env: [0x6a90c8, 0xe8b880, 0x7a4a30], hemi: [0xd8dcf0, 0x8a5434, 0.95], envI: 0.7,
  ground: { in: [1, 0.12, 0.05, 0.1], out: [0.6, 0.25, 0.4, 0] }, groundTint: 0xf0b48c, rockTint: 0xf0c8a8, cliffs: { step: 13, off: 9.5, s: 1.2, sy: 1.3 }, rocks: { edge: 2.4, s0: 0.8, s1: 1.8, n: 150 },
  checkpoints: [{ x: -2, z: -194, clears: ['e1', 'e2', 'e3', 'e4'] }, { x: 5, z: -229, clears: ['e5'] }],
  gates: [['g1', 4, 18, -77], ['g2', -28, -14, -135], ['g3', -7, 7, -237.4]],
  pots: [[-14, -6], [-15, -28], [15, -34], [16, -60], [-25, -84], [25, -88], [25, -128], [-34, -149], [-35, -148], [-8, -165], [12, -184], [-25, -205], [30, -189]],
  chests: [[-16, -40, 0.6], [31, -201, -0.8]], laurels: [[-15.6, -14], [25.6, -131], [-33.5, -152]],
  steles: [[-6, -4, 0.4, 'The Spear Field', 'Nine armies came through here, and every one of them left its spears standing for the next. Harpies nest on the points. A javelin brings them down; so does a shield held up when they dive.'], [3, -184, -0.4, 'The Three Voices', 'The war gate was made so that no one man could open it. Three gongs, one breath. A javelin carries further than a shout.'], [20, -189, -0.8, 'Something\'s Eggs', 'The shells are as tall as a child, and warm. None of the nine armies was ever killed by the other eight.']],
  encounters: [
    enc('e1', past(-2), null, '', '', [['raider', -6, -22], ['raider', 7, -28], ['harpy', 0, -34]]),
    enc('e2', past(-50), null, '', '', [['raider', 9, -66], ['raider', 14, -70], ['harpy', 11, -72]]),
    enc('e3', past(-86), ['g1', 'g2'], 'Survive the spear field', 'Follow the gorge', [['raider', -8, -102], ['raider', 8, -106], ['harpy', -10, -110]], [['harpy', 10, -96], ['harpy', -10, -96], ['raider', 0, -116], ['raider', 12, -112]], [['sentinel', 0, -108], ['raider', -10, -112], ['raider', 10, -112]]),
    enc('e4', (p) => p.z < -182 && p.x < 14, null, '', '', [['raider', -10, -200], ['sentinel', 4, -202]]),
    enc('e5', past(-209), null, '', 'Sound the three gongs', [['harpy', -3, -222], ['harpy', 3, -226]]),
  ],
  zones: [zone(-44, 'Mouth of the Valley', 0xe0b48c, 0.0055, 'wind'), zone(-78, 'The Narrows', 0xd8a078, 0.007, 'wind'), zone(-134, 'Field of Spears', 0xe0aa80, 0.005, 'wind'), zone(-180, 'The Rolling Gorge', 0xd09a78, 0.007, 'wind'), zone(-208, 'Camp of the Ninth Army', 0xd89870, 0.0065, 'wind'), zone(-238, 'The War Gate', 0xd09070, 0.007, 'wind'), zone(-999, 'The Red Bowl', 0xe0a478, 0.0045, 'wind')],
  words: { hold: 'Cross the valley before it notices.', wake: 'Kallias. The sand is moving.', wakeBy: E, fall: '', end: 'She curled around the nest, and the sand covered them both. He left the road where it was, and went round.' },
  opening: (g) => [
    { dur: 5.2, from: V(6, 16, 24), to: V(4, 9, -30), look: V(8, 2, -60), lookTo: V(8, 1, -90), fov: 58, stage: V(4, 0, -30), text: 'In the Valley of Spears nine wars were fought over one road.' },
    { dur: 4.4, from: V(10, 2.6, -262), to: V(5, 3.4, -258), look: V(-4, 0, -276), lookTo: V(6, 0, -286), fov: 50, stage: V(0, 0, -266), text: 'Nobody asked why it kept winning.', run: () => { g.audio.play('impact', { pitch: 0.4 }); const b = g.boss; b.worm.fill(); b.H.jaw = 0.2; b.fly([V(-20, -9, -290), V(-12, 2, -286), V(-2, 7, -282), V(8, 3, -279), V(14, -9, -277), V(16, -16, -277)], 4); let n = 0; const go = () => { if (n++ < 30) { for (const q of [[-14, -287], [10, -278]]) g.particles.burst('dust', V(q[0], 0.2, q[1]), 8, { speed: 4, size: 1.8 }); g.camera.shake(0.05); g.after(0.13, go); } }; go(); } },
    ...arrive(g, 'III')],
  voices: [
    { at: past(0), say: [[K, 'So who is she? The one who does not touch the stairs.'], [E, 'Wings. Gold. Very good at following instructions.']] },
    { at: past(-80), say: [[E, 'Count the spears some time. Nobody ever came back for one.']] },
    { at: past(-136), say: [[E, 'Rocks, coming down the gorge. Get into the side cuts and let them pass.']] },
    { at: (p) => p.x > 18 && p.z < -184 && p.z > -206, say: [[K, 'Eggs.'], [E, 'Oh. Oh, that changes whose road this is.']] },
    { at: past(-211), say: [[E, 'Three gongs, up on the rock. Throw quickly, they do not ring for long.']] },
  ],
  finale: (g, A, z) => [{ dur: 4.4, from: V(7, 1.6, z + 10), to: V(5, 2, z + 12), look: V(0, 1.5, z + 4), fov: 42, speaker: K, text: 'The oath says I hold the road. It never said what the road was lying on.' }, { dur: 4.2, from: V(-5, 2.5, z + 22), to: V(-8, 6, z + 30), look: V(0, 3, z - 20), fov: 44, stage: V(0, 0, z + 10), speaker: E, text: 'Two more below, one above. Down first. You will not like the water.', card: ['End of Chapter III', '', ''] }],
  puzzle: (c, P) => P.gongs(c, { id: 'p1', door: c.door(-7, 7, -233, 6.5), at: [[-8.6, 6.2, -216, Math.PI / 2], [8.6, 7.2, -223, -Math.PI / 2], [0, 10.6, -233.4, 0]], time: 12 }),
  traps: (c, T) => T.boulders(c, { x: [-24.8, -17.2, -21], z0: -181, z1: -132, period: 5 }),
  decor(c) {
    const { put, kit, group, R, dist, trees, grass, brazier, updaters, W, height, A, M, vista, q, P, game } = c;
    const spears = []; for (let i = 0; i < 520 * q.foliage; i++) { const x = (R() * 2 - 1) * 30, z = 4 - R() * 310, d = dist(x, z); if (d > 2.5 || (d === 0 && (z < -240 ? Math.abs(x) < 24 : z < -134 || Math.abs(x) < 4 + R() * 5))) continue; spears.push({ x, z, y: -0.1 + Math.max(0, height(x, z)), ry: R() * 6, rz: (R() - 0.5) * 0.55, rx: (R() - 0.5) * 0.4, s: 0.55 + R() * 0.25, sx: 0.45 }); } group.add(kit.scatter('pole', spears, { cell: 40 }));
    for (const [x, z, ry] of [[-13, -18, 0.4], [14, -20, -0.6], [-21, -96, 0.7], [22, -98, -0.5], [10, -190, -0.9], [-22, -192, 0.8]]) put('tent', x, z, ry, 1.1, 2.1);
    for (const [x, z, ry] of [[-8, -36, 2.8], [12, -6, 2.4], [-16, -124, 0.2], [18, -90, 2.9], [0, -128, 1.2], [-5, -206, 0.8]]) put('stakes', x, z, ry, 1, 1.1); for (const [x, z, ry] of [[-15, -22, 1.2], [16, -56, -0.5], [-25, -120, 0.8], [13, -205, -1]]) put('rack', x, z, ry, 1, 0.8);
    for (const [x, z] of [[-10, -3], [10, -12], [-24, -82], [22, -118], [-6, -209.5], [6, -209.5], [-30, -244], [30, -244]]) { const p = kit.piece('pole'), f = kit.piece('flag'); p.add(f); p.position.set(x, 0, z); p.rotation.y = -0.4; group.add(p); W.addCircle(x, z, 0.2, false); updaters.push((dt, t) => { f.rotation.y = Math.sin(t * 1.9 + x) * 0.22; }); }
    brazier(5.6, -47); brazier(-15.5, -137); brazier(12, -182); brazier(-5.6, -212);
    // the nest
    const eg = new THREE.SphereGeometry(0.75, 28, 20); { const p = eg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - y * 0.16; p.setXYZ(i, p.getX(i) * k, y * 1.35, p.getZ(i) * k); } eg.computeVertexNormals(); } const em = new THREE.MeshStandardMaterial({ map: A.tex.cliff.map, color: 0xffd8b0, roughness: 0.45, emissive: 0xff7a20, emissiveIntensity: 0.12 }); for (const [x, z, s, r] of [[26, -194, 1.2, 0.2], [27.6, -195.4, 1, -0.3], [25, -196, 0.9, 0.4], [27, -192.4, 0.85, 0.1], [28.8, -193.4, 1.1, -0.2]]) { const m = new THREE.Mesh(eg, em); m.position.set(x, s * 0.8, z); m.scale.setScalar(s); m.rotation.z = r; m.castShadow = true; group.add(m); W.addCircle(x, z, 0.7 * s, false); } updaters.push((dt, t) => { em.emissiveIntensity = 0.12 + Math.max(0, Math.sin(t * 1.6)) ** 6 * 0.5; });
    trees([[-22, -12, 1.4], [23, -90, 1.6], [14, -182, 1.5], [-24, -150, 1.3]]); grass(900, (x, z, d) => d > 0.2);
    // rib bones of something like her, older and larger, arching over the road
    const bm = M.marble.clone(); bm.vertexColors = false; bm.color.set(0xe8cfa8); const rib = (x, z, s, k) => { const cv = new THREE.CatmullRomCurve3([V(0, -2, 0), V(k * 4, 6, 0.4), V(k * 2.4, 13, 0.2), V(k * -4.5, 16, 0)]), g = new THREE.TubeGeometry(cv, 30, 0.75, 10), p = g.attributes.position, q = V(0, 0, 0); for (let i = 0; i < p.count; i++) { const u = Math.floor(i / 11) / 30, o = cv.getPointAt(u); q.fromBufferAttribute(p, i).sub(o).multiplyScalar(1 - u * 0.75).add(o); p.setXYZ(i, q.x, q.y, q.z); } g.computeVertexNormals(); const m = new THREE.Mesh(g, bm); m.position.set(x, 0, z); m.scale.setScalar(s); m.castShadow = true; group.add(m); }; for (let i = 0; i < 6; i++) for (const s of [-1, 1]) rib(s * 29.5, -90 - i * 8, 0.95 + Math.sin(i * 0.6) * 0.25, s);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) rib(s * 37.5, -252 - i * 11, 1.0, s);
    vista.ring(22, 150, 320, 10, 18, { tint: 0xe0a888, sy: 1.7 }); vista.crags([[-140, -8, -120, 16, 2.6, 0.4], [150, -8, -230, 18, 2.8, 2], [90, -8, -20, 12, 2.4, 1], [-110, -8, -290, 14, 3, 5]], 0xd89a7c, 'cliffB');
    vista.birds(9, { y: 30, r: 30, color: 0x2a1a12, size: 1.3, speed: 0.7 }); vista.motes('dust', 0.5, { size: 0.2, spread: 20, y1: 3 });
    updaters.push((dt, t) => { if (Math.random() < 0.6 * c.q.particles) { const a = t * 2.4, z = game.camera.cam.position.z - 60; P.burst('dust', V(44 * Math.sin(t * 0.05) + Math.sin(a) * 2, Math.random() * 9, z + Math.cos(a) * 2), 1, { size: 2.4, speed: 2 }); } });
  },
});

// ------------------------------------------------------------------ IV: the river of the dead
export const underworld = makeChapter({
  id: 'underworld', name: 'Ash Halls Below', power: 1.14, seed: 57, boss: 'ferryman',
  rooms: [[-12, 12, -36, 9], [-5, 5, -66, -36], [-24, 24, -114, -66], [24, 38, -100, -82], [-6, 6, -152, -114], [-16, 16, -184, -152], [-30, -16, -178, -162], [-6, 6, -218, -184], [-32, 32, -252, -218]],
  court: [-32, 32, -252, -218], pave: [0, 1, 2, 3, 5, 6, 7, 8], paveExtra: [[-6, 6, -116.4, -113.8], [-6, 6, -152.2, -149.4]], holes: [[-6, 6, -149.4, -116.4]], paveTint: 0xd0d8d4, edge: 'fall', below: 'river', belowColors: [0x1c8a5c, 0x6cffc0, 0x061410],
  sky: { top: 0x060d0e, horizon: 0x1f564a, low: 0x04100c, cloud: 0x0c1f1c, disc: 0 }, sun: { dir: V(0.3, 0.85, -0.2), color: 0xc8f0e0, disc: 0x1c4a3c, i: 2.9 }, env: [0x2a4444, 0x4c8a78, 0x285c48], hemi: [0x9cc4bc, 0x3c8a6c, 2.2], envI: 1.15,
  ground: { in: [0, 0, 0, 1], out: [0, 0, 0.4, 1] }, groundTint: 0x9aa8a2, rockTint: 0x7c8c86, wall: { h: 0.75, mat: 'basaltA', cap: 0.12, tile: 2.4, tint: 0xd8e4de, gain: 1.6 }, cliffs: { step: 18, off: 17, s: 1.8, sy: 2 }, fire: 0x4cffa8, fireFx: 'soul',
  checkpoints: [{ x: 2, z: -167, clears: ['e1', 'e2', 'e3'] }, { x: 5, z: -212, clears: ['e4'] }],
  gates: [['g1', -5, 5, -65], ['g2', -6, 6, -114.6], ['g3', -6, 6, -217.4]],
  pots: [[-10, -6], [10, -16], [-10, -33], [21, -70], [-21, -72], [21, -110], [-21, -108], [34, -97], [13, -155], [-13, -181], [-28, -165], [-28, -222], [28, -224]],
  chests: [[35.5, -91, -Math.PI / 2], [-27.5, -170, Math.PI / 2]], laurels: [[33, -85], [10, -33.6], [-26, -175.6]],
  steles: [[5, -4, -0.35, 'The Landing Below', 'Pay the ferryman, say the old songs. They do not say what he did when the coins ran out and the dead kept coming. He rowed them anyway, for a hundred years. Then he stopped.'], [-8, -70, 0.3, 'For the Newly Dead', 'If you are lost, walk. Someone went before you and the bowls remember the order. Begin where she begins.'], [10, -156, -0.4, 'Ash Law', 'The dead here do not hate you. They are only cold, and you are the first warm thing in an age. Keep moving.']],
  encounters: [
    enc('e1', past(0), null, '', '', [['bone', -4, -16], ['bone', 4, -20], ['bone', 0, -27]]),
    enc('e2', past(-38), null, '', '', [['bone', -1.5, -52], ['bone', 2, -57]]),
    enc('e3', past(-72), ['g1', 'g2'], 'Hold against the dead', 'Light the bowls as the lost soul walks', [['bone', -9, -86], ['bone', 9, -86], ['bone', -5, -98], ['bone', 5, -98]], [['harpy', -9, -92], ['harpy', 9, -92], ['bone', 0, -104]], [['sentinel', 0, -98], ['bone', -11, -96], ['bone', 11, -96]]),
    enc('e4', past(-186), null, '', 'Find the ferryman', [['bone', 0, -204], ['bone', 2.5, -210], ['harpy', 0, -212]]),
  ],
  zones: [zone(-36, 'The Last Stair', 0x10302a, 0.013, 'lava'), zone(-66, 'Bridge of Breath', 0x0e2c26, 0.014, 'lava'), zone(-114, 'Hall of the Unburied', 0x12362e, 0.011, 'lava'), zone(-152, 'The Failing Road', 0x0e2c26, 0.013, 'lava'), zone(-184, 'Shrine of the Green Flame', 0x12362e, 0.013, 'lava'), zone(-218, 'Street of Hands', 0x0e2e26, 0.014, 'lava'), zone(-999, 'The Ferryman\'s Landing', 0x143c32, 0.0085, 'lava')],
  words: { hold: 'Cross the river of the dead.', wake: 'No more. The boat is full. The boat is always full.', fall: 'Then… who will row?', end: 'Kallias rowed until the landing was empty. It took the whole night, or a year. There is no telling, down there.' },
  opening: (g) => [
    { dur: 4.6, from: V(0, 46, 30), to: V(0, 12, 18), look: V(0, 0, -6), lookTo: V(0, 0, -14), fov: 56, text: 'A stair goes down from the red valley. It has no last step.' },
    { dur: 4.6, from: V(8, 1.4, -44), to: V(10, 2.6, -52), look: V(-30, -1, -80), fov: 50, stage: V(0, 0, -56), text: 'The dead of nine wars were standing in line. The line had not moved in a hundred years.' },
    { dur: 3.4, from: V(2.2, 0.35, 3), to: V(1.6, 0.6, 3.4), look: V(0, 0.9, 6), fov: 40, speaker: K, text: 'I know some of these faces.', run: () => { g.player.pos.set(0, 0, 8); g.player.facing = Math.PI; g.player.cineWalk = 0.9; } },
    title(g, 'IV', g.level.def)],
  voices: [
    { at: past(-8), say: [[K, 'Thirty-nine names were crossed out on that stone. They are down here, waiting in that queue.'], [E, 'Then let us see about the boat.']] },
    { at: (p, l) => l.cleared.has('e3') && p.z < -70, say: [[E, 'Do you see her? The small one, walking in circles. She lights them in her head. Do it with her.']] },
    { at: past(-115), say: [[E, 'The slabs with a ring will hold. The others will hold for about as long as it takes me to say thi—']] },
    { at: past(-186), say: [[E, 'Do not stop walking. Whatever touches your feet, do not stop.']] },
    { at: past(-156), say: [[K, 'You said a jar.'], [E, 'A girl opened it. Everything got out, and I was slow. They called me hope, as if it were a compliment. Hope is what was still in there when the lid came down.']] },
  ],
  finale: (g, A, z) => [{ dur: 4.4, from: V(-5, 1.5, z + 12), to: V(-3.4, 1.9, z + 10), look: V(0, 1.4, z + 5), fov: 40, speaker: K, text: 'These giants were not evil. They were tied down, so that we could have roads and rain and rowers.' }, { dur: 4.4, from: V(6, 3, z + 24), to: V(9, 6, z + 32), look: V(0, 2, z - 16), fov: 44, stage: V(0, 0, z + 10), speaker: E, text: 'Yes. With an oath. Yours.', card: ['End of Chapter IV', '', ''] }],
  puzzle: (c, P) => P.wisps(c, { id: 'p1', door: c.door(-6, 6, -113.6, 5.5), bowls: [[-16, -78], [16, -80], [-15, -103], [15, -104], [0, -91]], order: [1, 2, 4, 0, 3], guards: [[-8, -92], [8, -92]] }),
  traps: (c, T) => { T.crumble(c, { x0: -6, z0: -116.4, nx: 4, nz: 11, size: 3, safe: [[0, 3], [1], [3], [], [0], [2], [], [3], [1], [0], [2]], back: (p) => (p.z < -134 ? [0, -114.8] : [0, -114.8]) }); T.hands(c, { box: [-6, 6, -214, -188] }); },
  decor(c) {
    const { put, statue, brazier, W, kit, group, R, A, M, updaters, P, V: V3, game, q, glow, vista, statueMat, columns } = c;
    for (const s of [-1, 1]) { for (const z of [-38, -64]) brazier(s * 4, z); brazier(s * 5, -115.4); brazier(s * 5, -151); brazier(s * 5, -186); brazier(s * 5, -201); brazier(s * 10.6, 6); brazier(s * 22, -68); brazier(s * 22, -112); brazier(s * 29.6, -221); statue(s * 9.6, -34.6, s * -0.4, 2.4, 1.3); statue(s * 13.6, -154.6, s * -0.5, 2.4, 1.3); }
    for (const [x, z, r] of [[-12, -88, 0.4], [12, -90, 2], [-8, -108, 1.1], [19, -96, 0.2], [-12, -172, 0.7], [-24, -228, 0.4], [25, -236, 2.1]]) put('pile', x, z, r, 1.1, 1.1);
    const hc = [[-20, -90], [20, -90], [-8, -70], [8, -70], [-10, -111], [10, -111]].map(([x, z], i) => ({ x, z, broken: i === 1 ? 0.6 : 0 })); columns(hc, 0.9, 11); for (const p of hc) W.addCircle(p.x, p.z, 1.1);
    const sp = [], m = M.rockB.clone(); m.color.set(0x6c7c76); for (let i = 0; i < 90; i++) { const s = R() < 0.5 ? -1 : 1, z = 14 - R() * 235; sp.push({ x: s * (42 + R() * 40), z, y: -4, s: 1 + R() * 2.6, sy: 2 + R() * 5.5, ry: R() * 6, rz: (R() - 0.5) * 0.3 }); } group.add(kit.scatter('rockB', sp, { lib: A.rocks, mat: m, cell: 60 }));
    const boats = [[20, -44, 2.2, 0.16], [-30, -130, 0.5, -0.1], [34, -160, 1.1, 0.1]].map(([x, z, r, l]) => { const b = kit.ship(); b.position.set(x, -2.3, z); b.rotation.set(0.02, r, l); group.add(b); return b; }); updaters.push((dt, t) => { boats.forEach((b, i) => { b.rotation.z = Math.sin(t * 0.7 + i) * 0.05 + (i ? -0.08 : 0.12); }); });
    // the queue of the dead, along both banks, as far as the light goes
    vista.procession(60, [[-34, -2.4, 40], [-28, -2.4, -20], [-40, -2.4, -90], [-34, -2.4, -170], [-60, -2.4, -260]], { speed: 0.35, opacity: 0.28 }); vista.procession(46, [[40, -2.4, 30], [30, -2.4, -50], [52, -2.4, -120], [42, -2.4, -210], [70, -2.4, -290]], { speed: 0.3, opacity: 0.22 });
    vista.ring(20, 120, 220, 8, 14, { tint: 0x3c6a58, sy: 2.6, y: -20, sz: 1.5 }); for (const [x, z, s, r] of [[-86, -70, 44, 1.4], [92, -170, 50, -1.4]]) vista.colossus(x, -34, z, s, r, statueMat); vista.columns([[-60, -20], [64, -60], [-62, -150], [66, -220], [-58, -230]].map(([x, z], i) => ({ x, z, broken: i % 2 ? 0.65 : 0 })), 4.5, 54, -8);
    updaters.push(() => { if (Math.random() < 0.6 * q.particles) { const p = game.camera.cam.position; P.burst('ghost', V3(p.x + (Math.random() - 0.5) * 60, -1.5, p.z - Math.random() * 55), 1, { size: 0.18 }); } }); vista.motes('dust', 0.5, { size: 0.1, y1: 6 });
    for (const [x, z] of [[-18, -20], [18, -60], [-30, -90], [18, -134], [-18, -140], [-38, -235], [38, -235]]) glow(x, 0, z, 0x2cffa0, 24, 28);
  },
});

// ------------------------------------------------------------------ V: the maze
export const labyrinth = makeChapter({
  id: 'labyrinth', name: 'The Bull-King\'s Maze', power: 1.18, seed: 73, boss: 'bull',
  rooms: [[-7, 7, -22, 9], [-36, 36, -34, -22], [24, 36, -72, -34], [-36, -24, -58, -34], [-36, 36, -86, -72], [-36, -24, -124, -86], [24, 36, -108, -86], [-36, 8, -138, -124], [-8, 8, -178, -138], [8, 24, -156, -144], [-24, -8, -156, -144], [-16, 16, -206, -178], [-7, 7, -236, -206], [-34, 34, -302, -236]],
  court: [-34, 34, -302, -236], wakeAt: 12, height: (x, z, d, n, smooth) => (z < -300 ? -smooth(3, 46, -300 - z) * 9 + n * 0.4 : undefined), pave: [11, 12, 13], paveTint: 0xe8dcc8, edge: 'flat', rise: 6, route: [[0, -28], [30, -28], [30, -79], [-30, -79], [-30, -131], [0, -131], [0, -234]],
  sky: { top: 0x5a4a78, horizon: 0xf09a5c, low: 0x4a2a20, cloud: 0xb06a60 }, sun: { dir: V(-0.42, 0.6, 0.45), color: 0xffcf9c, disc: 0xff9a50, i: 3.0 }, env: [0x7a78a8, 0xd8a880, 0x5a4434], hemi: [0xccc4e4, 0x7a5c48, 1.1], envI: 0.75,
  ground: { in: [1, 0.15, 0, 0.15], out: [0.5, 0.8, 0.1, 0] }, groundTint: 0xe8c09a, wall: { h: 6, mat: 'stoneB', cap: 0.2, tile: 3.4, t: 2, tint: 0xe6dccb, gain: 1.15 }, rocks: { n: 80 },
  checkpoints: [{ x: 2, z: -190, clears: ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'] }, { x: 5.6, z: -231, clears: [] }],
  gates: [['g1', 24, 36, -73], ['g2', -36, -24, -87], ['g3', -7, 7, -235.4]],
  pots: [[5, -10], [-33, -24], [33, -24], [-33.6, -55], [-27, -56], [34, -50], [34, -104], [26, -105], [0, -84.6], [-34, -110], [-26, -122], [6, -126], [-22, -146], [22, -154], [-29, -242], [29, -242]],
  chests: [[30, -105.5, Math.PI], [-16, -24, Math.PI]], laurels: [[-30, -55.5], [34, -89], [-34, -136]],
  steles: [[-5, -3, 0.4, 'The Thread', 'She gave him a thread so he could find his way back. Nobody gave one to the bull. Watch for a glint of gold on the floor: it still runs to the heart of the maze.'], [-5.6, -141, 0.4, 'The Keeper\'s Joke', 'Three walls, three levers, and no lever that moves only what you want. The lights under each one show how many walls it turns.'], [12, -182, -0.4, 'Scratched Low on the Wall', 'In a child\'s hand, over and over, at the height of a child\'s shoulder, and then higher each year: WHICH WAY IS THE SEA']],
  encounters: [
    enc('e1', past(-18), null, '', '', [['raider', 12, -28, -1.5], ['raider', -14, -28, 1.5], ['raider', 20, -30, -1.5]]),
    enc('e2', (p) => p.x > 23 && p.z < -38 && p.z > -72, null, '', '', [['bone', 27, -56], ['bone', 33, -58], ['bone', 30, -64]]),
    enc('e3', (p) => p.z < -75 && p.z > -86, ['g1', 'g2'], 'The walls have closed', 'Follow the golden thread', [['raider', 8, -79, 1.5], ['raider', 0, -77, 1.5], ['harpy', 12, -80]], [['sentinel', -8, -79, 1.5], ['harpy', 0, -80], ['harpy', 6, -78]]),
    enc('e4', (p) => p.x < -22 && p.z < -119, null, '', '', [['raider', -18, -131, -1.5], ['bone', -14, -129, -1.5]]),
    enc('e5', (p) => p.z < -125 && p.x > -22 && p.z > -138, null, '', 'Move the walls', [['sentinel', -6, -131, -1.5]]),
    enc('e6', past(-179), null, '', 'Enter the heart of the maze', [['raider', -8, -196], ['raider', 8, -198]]),
  ],
  zones: [zone(-22, 'The Open Door', 0xdcae90, 0.0075, 'wind'), zone(-72, 'The First Turning', 0xcca088, 0.0085, 'wind'), zone(-124, 'The Closing Walls', 0xc49880, 0.0085, 'wind'), zone(-178, 'The Keeper\'s Joke', 0xbc9080, 0.009, 'wind'), zone(-206, 'Shrine of the Thread', 0xbc9080, 0.009, 'wind'), zone(-236, 'The Fire Mouths', 0xb88070, 0.009, 'wind'), zone(-999, 'Heart of the Maze', 0xe09868, 0.0055, 'wind')],
  words: { hold: 'Find the one who was left inside.', wake: 'DID YOU COME TO SHOW ME OUT?', fall: 'Which way… is the sea?', end: 'It was not far. He sat down on the sand, very carefully, and watched it until the stars were out.' },
  opening: (g) => [
    { dur: 5, from: V(44, 46, 20), to: V(30, 60, -40), look: V(0, 0, -70), lookTo: V(0, 0, -120), fov: 52, stage: V(8, 0, -60), text: 'A king had a son with horns, and was ashamed. He built a wall. Then he kept building.' },
    { dur: 4.2, from: V(-28, 0.8, -50), to: V(-29, 1.2, -46), look: V(-30, 1.4, -57), fov: 40, stage: V(-30, 0, -46), text: 'He told everyone there was a monster in it. After enough years, there was.' },
    ...arrive(g, 'V')],
  voices: [
    { at: past(-2), say: [[K, 'Tell me the rest of it. What is my oath?'], [E, 'Six giants, and one promise strong enough to hold them. "While one shield stands." Forty of you, so it would never, ever run out.']] },
    { at: (p) => p.x > 24 && p.z < -60, say: [[K, 'So they are waking because we are dying.'], [E, 'Because there is only one of you left. She only needs to break one more shield.']] },
    { at: (p) => p.x < -24 && p.z < -87, say: [[E, 'Spikes. They go up in a row, like a wave. Walk in just behind it.']] },
    { at: (p) => p.x > -9 && p.z < -139, say: [[E, 'Each lever turns more than one wall. The little lights tell you how many.']] },
    { at: past(-208), say: [[E, 'Bronze mouths. One breathes out while the next breathes in.']] },
    { at: past(-228), say: [[K, 'I can hear him walking. He walks the way I did on night watch.']] },
  ],
  finale: (g, A, z) => [{ dur: 4.6, from: V(4, 1.5, z + 11), to: V(2.6, 1.8, z + 9.4), look: V(0, 1.4, z + 5), fov: 40, speaker: K, text: 'If the oath is the chain, then I am the one holding him in here.' }, { dur: 4.6, from: V(0, 30, z + 30), to: V(0, 44, z + 40), look: V(0, 4, z - 60), fov: 50, stage: V(0, 0, z + 10), speaker: E, text: 'Then let us go up and talk to whoever is holding you.', card: ['End of Chapter V', '', ''] }],
  puzzle: (c, P) => P.levers(c, { id: 'p1', doors: [{ x0: -8, x1: 8, z: -160, start: false }, { x0: -8, x1: 8, z: -166, start: false }, { x0: -8, x1: 8, z: -172, start: true }], levers: [[20.5, -150, -Math.PI / 2, [0, 2]], [-20.5, -150, Math.PI / 2, [1, 2]], [5.6, -141.5, -0.5, [2]]] }),
  traps: (c, T) => { T.spikes(c, { x0: -36, x1: -24, z0: -92, rows: 8 }); T.jets(c, { x0: -7, x1: 7, list: [[-211, -1, 0], [-215.5, 1, 1.2], [-220, -1, 2.4], [-224.5, 1, 0.5]] }); },
  decor(c) {
    const { brazier, put, statue, trees, grass, updaters, P, V: V3, game, W, M, kit, group, level, columns, vista, statueMat, block } = c;
    for (const [x, z] of [[-6, -21], [6, -21], [22, -23.4], [35, -71], [25, -36], [35, -84.8], [-22, -73], [-35, -84.8], [-25, -88], [-35, -121], [-22, -137], [7, -125], [-7, -139.6], [7, -158.6], [-7, -158.6], [-6, -180], [6, -180], [-6, -234], [6, -234], [-32, -238], [32, -238], [-32, -300], [32, -300]]) brazier(x, z);
    for (const s of [-1, 1]) statue(s * 13.6, -203.6, s * -0.4, 2.6, 1.4);
    for (const [x, z, r] of [[-18, -32.4, 0.4], [14, -23.6, 1], [34, -44, 2], [-25.6, -44, 0.6], [16, -73.6, 0.4], [-16, -84.6, 1.4], [-34.4, -94, 0.4], [-10, -125.4, 2], [-26, -262, 0.4], [26, -284, 2]]) put('pile', x, z, r, 0.9, 0.9); put('rack', 33.6, -38, -0.8, 1, 0.8); put('rack', -34, -38, 0.8, 1, 0.8);
    trees([[-12, -50, 2], [8, -54, 2.1], [0, -102, 2], [14, -106, 1.8], [-12, -100, 1.9], [-46, -60, 2], [47, -50, 1.9], [30, -126, 1.9], [-30, -160, 2], [14, -10, 1.7], [-15, -6, 1.8], [30, -190, 2], [-30, -196, 2.1], [18, -60, 1.8]]); grass(2000, (x, z, d) => d > 2.6);
    // nine great pillars in the heart: the only things in it that can stop him
    const rub = (x, z) => { const g = new THREE.Group(); g.add(kit.scatter('drumA', [0, 1, 2, 3].map((i) => ({ x: x + Math.sin(i * 1.9) * 2.1, y: 0.75, z: z + Math.cos(i * 1.9) * 2.1, ry: i * 1.3, rz: Math.PI / 2, s: 1.7 })), {})); const p = put('pile', x, z, x, 1.5); group.remove(p); g.add(p); g.visible = false; group.add(g); return g; };
    level.great = [[-17, -254], [17, -254], [-7, -262], [-19, -276], [19, -276], [-8, -290], [9, -290]].map(([x, z]) => { const mesh = kit.columns([{ x, z }], M.marble, 1.5, 12); group.add(mesh); return { x, z, mesh, rubble: rub(x, z), col: W.addCircle(x, z, 1.8), down: false }; });
    // the sea, so close, seen from above the wall; and the maze going on for ever on the other side
    const sea = makeOcean({ deep: 0x2a4a70, shallow: 0x4a8a9a, sky: 0xf0a878, sunDir: V(-0.42, 0.6, 0.45), sun: 0xffb070, shoreZ: -3000 }); sea.position.set(0, -7, -620); group.add(sea); updaters.push((dt, t) => { sea.material.uniforms.uT.value = t; });
    const land = new THREE.Mesh(new THREE.PlaneGeometry(900, 480).rotateX(-Math.PI / 2), vista.fm(new THREE.MeshStandardMaterial({ map: c.A.tex.sand.map, color: 0xd8a888, roughness: 1 }), 0.5)); land.position.set(0, -4, -110); { const uv = land.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 110, uv.getY(i) * 60); } vista.far(land);
    const far = [], wm = vista.fm(M.stoneB, 0.3), r = c.R; for (let i = 0; i < 70; i++) { const s = i % 2 ? 1 : -1, x = s * (70 + r() * 130), z = 30 - r() * 340, a = r() < 0.5; far.push(block(a ? 30 + r() * 40 : 3, 9 + r() * 10, a ? 3 : 30 + r() * 40, x, -3, z, 5, false)); } { const g = new THREE.Group(); for (const b of far) g.add(new THREE.Mesh(b, wm)); vista.far(g); }
    vista.ring(14, 260, 360, 9, 15, { tint: 0xc89a98, sy: 1.4, from: -1.4, to: 1.4 }); vista.colossus(0, 0, 96, 50, 3.14, statueMat);
    vista.birds(14, { y: 22, r: 26, color: 0x2c2028, size: 0.55, speed: 1.8 }); vista.motes('gold', 0.18, { size: 0.05, y1: 4 }); vista.motes('dust', 0.3, { size: 0.12 });
    // the golden thread: glints that run ahead of the hero toward the next turning
    const route = [[0, 5], [0, -28], [30, -28], [30, -79], [-30, -79], [-30, -131], [0, -131], [0, -234]]; let u = 0;
    const seg = route.slice(1).map((b, i) => ({ a: route[i], b, l: Math.hypot(b[0] - route[i][0], b[1] - route[i][1]) }));
    const where = (p) => { let best = 0, bd = 1e9, s0 = 0; for (const s of seg) { const t = Math.max(0, Math.min(1, ((p.x - s.a[0]) * (s.b[0] - s.a[0]) + (p.z - s.a[1]) * (s.b[1] - s.a[1])) / (s.l * s.l))), x = s.a[0] + (s.b[0] - s.a[0]) * t, z = s.a[1] + (s.b[1] - s.a[1]) * t, d = Math.hypot(x - p.x, z - p.z); if (d < bd) { bd = d; best = s0 + t * s.l; } s0 += s.l; } return best; };
    const at = (m) => { for (const s of seg) { if (m <= s.l) return [s.a[0] + (s.b[0] - s.a[0]) * m / s.l, s.a[1] + (s.b[1] - s.a[1]) * m / s.l]; m -= s.l; } return null; };
    updaters.push((dt) => { if (game.state !== 'playing') return; u = (u + dt * 7) % 15; const q = at(where(game.player.pos) + 1 + u); if (q) P.burst('gold', V3(q[0], 0.12, q[1]), 1, { speed: 0.35, size: 0.07 }); });
  },
});

// ------------------------------------------------------------------ VI: above the clouds
export const olympus = makeChapter({
  id: 'olympus', name: 'Stair of the Sky', power: 1.22, seed: 91, boss: 'herald',
  rooms: [[-14, 14, -34, 9], [-5, 5, -66, -34], [-26, 26, -118, -66], [-42, -26, -102, -84], [8, 18, -154, -118], [-20, 20, -190, -154], [-5, 5, -228, -190], [-30, 30, -288, -228]],
  court: [-30, 30, -288, -228], wakeAt: 14, pave: [0, 1, 2, 3, 4, 5, 6, 7], paveWorn: false, paveTint: 0xfff2dc, edge: 'fall', below: 'clouds', belowColors: [0x7c78b0, 0xffe4c4], route: [[0, -60], [8, -108], [13, -116], [13, -158], [0, -184], [0, -226]],
  sky: { top: 0x1450b4, horizon: 0xe8b88c, low: 0xc8a0a0, cloud: 0xc8a4b0 }, sun: { dir: V(-0.55, 0.42, 0.4), color: 0xffe0b0, disc: 0xffd8a0, i: 3.0 }, env: [0x4c80d0, 0xe0b890, 0xa08890], hemi: [0xc8dcff, 0xa88c88, 0.9], envI: 0.7,
  ground: { in: [0.6, 0.2, 0.2, 0], out: [0.2, 0.3, 1, 0] }, groundTint: 0xffffff, rockTint: 0xe8dcd4, wall: { h: 0.8, mat: 'marble', cap: 0.16, tile: 3 }, cols: { r: 0.55, h: 7, step: 8, off: 0.6, broken: 0.06 }, fire: 0xffc860,
  checkpoints: [{ x: 2, z: -171, clears: ['e1', 'e2', 'e3', 'e4'] }, { x: 4.4, z: -223, clears: ['e5'] }],
  gates: [['g1', -5, 5, -65], ['g2', 8, 18, -118.6], ['g3', -5, 5, -227.4]],
  hazard: { color: 0x9cc8ff, fx: 'spark', period: 3.6, tall: 2.2, sound: 'thunder', at: [[-2.4, -195, 0], [2.4, -200, 1.1], [-2.2, -205.5, 2.2], [2.2, -211, 0.5], [-1, -216, 1.7], [2.6, -217, 2.9]] },
  pots: [[-11.4, -6], [11.4, -18], [-11, -32], [23, -70], [-23, -72], [-22, -114], [22, -113], [-39, -87], [17, -157], [-17, -186], [-27, -232], [27, -234]],
  chests: [[-39, -93, Math.PI / 2], [17, -186, -2.4]], laurels: [[11.4, -31.6], [-37, -99], [-17.4, -157]],
  steles: [[6, -4, -0.35, 'The Stair', 'Those who climb may ask one question at the top. Nobody has come down to say whether it was answered.'], [-3, -71, 0.3, 'The First Night', 'Three rings, as they stood when the oath was sworn. Turn one and it drags its neighbour. Begin from the middle and work outward.'], [-7, -184, 0.4, 'Orders', 'In gold, in a very even hand: "Carry this. Do not open it. Do not ask." It is signed, and the signature is only a drawing of a closed door.']],
  encounters: [
    enc('e1', past(0), null, '', '', [['harpy', -6, -20], ['harpy', 6, -24], ['raider', 0, -28]]),
    enc('e2', past(-60), null, '', '', [['sentinel', 0, -74]]),
    enc('e3', past(-78), ['g1', 'g2'], 'Hold the terrace of wings', 'Set the stars as they were', [['harpy', -10, -92], ['harpy', 10, -92], ['raider', 0, -100]], [['sentinel', -9, -100], ['sentinel', 9, -100]], [['harpy', -12, -86], ['harpy', 12, -86], ['harpy', 0, -106], ['raider', 0, -94]]),
    enc('e4', past(-158), null, '', '', [['raider', 4, -176], ['raider', -6, -180], ['harpy', 0, -184]]),
    enc('e5', past(-192), null, '', 'Stand before the herald', [['harpy', 0, -212], ['harpy', 2, -220]]),
  ],
  zones: [zone(-34, 'The First Landing', 0xd8c4c0, 0.0038, 'wind'), zone(-66, 'Bridge of Air', 0xd0c0c4, 0.0038, 'wind'), zone(-118, 'Terrace of the First Night', 0xd8c4c0, 0.0035, 'wind'), zone(-154, 'The Narrow Stair', 0xd0c0c4, 0.004, 'wind'), zone(-190, 'Shrine of the Last Flame', 0xd4c0c0, 0.004, 'wind'), zone(-228, 'The Storm Steps', 0xc8c0d4, 0.0048, 'wind'), zone(-999, 'Gate of the Sky', 0xdcc6c0, 0.0034, 'wind')],
  words: { hold: 'Climb, and ask your question.', wake: 'You are the last shield. I was told to break it.', fall: 'I never asked why. May I… ask why?', end: 'He broke the old oath over his knee, and swore a new one: not to hold them down, but to keep them company.' },
  opening: (g) => [
    { dur: 5, from: V(30, -7, 10), to: V(34, 14, -20), look: V(0, 0, -50), lookTo: V(0, 4, -90), fov: 54, stage: V(0, 0, -50), text: 'Above the maze, above the weather, there is one more stair.' },
    { dur: 4.4, from: V(-20, 1.2, -76), to: V(-15, 3, -80), look: V(10, 4, -100), fov: 46, stage: V(0, 0, -90), text: 'She was waiting at the top. She had been told to.' },
    { dur: 3.6, from: V(-2, 1.4, 3), to: V(-1.5, 1.5, 3.6), look: V(0.1, 1.5, 6), fov: 36, speaker: K, text: 'If I break the oath, do they all come down on Lakon?', run: () => { g.player.pos.set(0, 0, 8); g.player.facing = Math.PI; g.player.cineWalk = 0.9; } },
    title(g, 'VI', g.level.def, 3.2, {})],
  voices: [
    { at: past(1), say: [[E, 'I do not know what they will do. That is more or less my entire job.']] },
    { at: past(-36), say: [[E, 'The wind up here has opinions. Shield up when it gathers.']] },
    { at: (p, l) => l.cleared.has('e3') && p.z < -70, say: [[E, 'I remember this sky. The long gold lines should point up the stair, all three.']] },
    { at: past(-156), say: [[K, 'Were you part of it? The oath.'], [E, 'What do you think was burning in the bowl when you swore it?']] },
    { at: past(-214), say: [[E, 'Kallias. She throws straight. Hold the shield straight too.']] },
  ],
  finale: (g, A, z) => [{ dur: 4.6, from: V(-4.4, 1.4, z + 11), to: V(-3, 1.7, z + 9.6), look: V(0, 1.4, z + 5), fov: 40, speaker: E, text: 'And me? I was what held it shut.' }, { dur: 3.6, from: V(2.2, 1.6, z + 8.4), to: V(1.8, 1.6, z + 8), look: V(0, 1.5, z + 5.2), fov: 34, speaker: K, text: 'Then you can come out of the bowl now.' }, { dur: 6, from: V(8, 4, z + 30), to: V(20, 22, z + 60), look: V(0, 4, z - 10), fov: 46, stage: V(0, 0, z + 10), text: 'In Lakon they cut a new stone. It has six names on it, and none of them is crossed out.', side: true, card: ['The oath is kept', '', ''] }],
  puzzle: (c, P) => P.rings(c, { id: 'p1', door: c.door(8, 18, -118, 5.5), x: 13, z: -96, radii: [[1.8, 4], [4.15, 6.5], [6.65, 9.2]], start: [4, 3, 1], stones: [[6.5, -82], [13, -81], [19.5, -82]] }),
  traps: (c, T) => { T.gusts(c, { box: [-5, 5, -63, -37], back: (p) => [0, p.z > -50 ? -33 : -50] }); T.gusts(c, { box: [8, 18, -151, -122], dir: -1, period: 4.8, back: (p) => [13, p.z > -136 ? -120 : -136] }); },
  decor(c) {
    const { statue, brazier, put, columns, W, kit, group, R, A, M, updaters, vista, statueMat, game, P } = c;
    for (const s of [-1, 1]) { statue(s * 11.4, -32, s * -0.4, 2.6, 1.4); statue(s * 23, -69, s * -0.5, 3.2, 1.7); statue(s * 17, -187.4, s * -0.5, 2.6, 1.4); for (const z of [-35.6, -64]) brazier(s * 4.2, z); for (const z of [-192, -226]) brazier(s * 4.2, z); brazier(s * 12.6, 7.4); brazier(s * 24, -115.6); brazier(13 + s * 4.2, -120.4); brazier(13 + s * 4.2, -152); }
    const ring = [[-8, -80], [-18, -80], [-8, -104], [-18, -104]].map(([x, z]) => ({ x, z })); columns(ring, 0.75, 8); for (const p of ring) W.addCircle(p.x, p.z, 0.95);
    // a sky full of islands, waterfalls of light, and a city nobody has walked in
    const isles = [], ruins = []; for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, x = s * (62 + R() * 90), z = 20 - i * 14 + R() * 8, y = -14 + R() * 34, k = 1.6 + R() * 2.6; isles.push([x, y - 6 * k, z, k, 1.1, R() * 6]); if (i % 3 === 0) ruins.push([x, y, z, k]); }
    const g = vista.crags(isles, 0xe8dcd4, 'cliffA', 0.6); for (const [x, y, z, k] of ruins) vista.tholos(x, y + 2, z, 1.1 * k); updaters.push((dt, t) => { g.position.y = Math.sin(t * 0.25) * 0.8; });
    for (const [x, y, z, s, r] of [[-120, -30, -240, 70, 0.9], [130, -34, -180, 64, -1.1], [0, -20, -420, 110, 0]]) vista.colossus(x, y, z, s, r, statueMat); vista.columns(Array.from({ length: 12 }, (_, i) => ({ x: -110 + i * 20, z: -370 - Math.abs(i - 5.5) * 8, broken: i % 5 === 3 ? 0.6 : 0 })), 6, 80, -20);
    const fall = new THREE.MeshBasicMaterial({ color: 0xfff0d8, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), fg = new THREE.Group(); for (const [x, , z, k] of isles.filter((_, i) => i % 4 === 1)) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4 * k, 60), fall); m.position.set(x * 0.94, -26, z); m.rotation.y = x > 0 ? -1.2 : 1.2; fg.add(m); } vista.far(fg);
    vista.birds(18, { y: 12, r: 46, color: 0xfff4e4, size: 1.5, speed: 0.6 }); vista.motes('gold', 0.3, { size: 0.05, y1: 6 });
  },
});
