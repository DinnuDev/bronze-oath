import * as THREE from 'three';
import { makeChapter } from './chapter.js';

// Chapters II-VI. Rooms are [x0, x1, z0, z1] in metres; the road starts at z = 9 and runs toward -Z.
// Encounter `at` is the line that wakes a group. Every chapter ends in a court of the same size.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const col = (h) => new THREE.Color(h);
const zone = (z, name, fog, d, amb) => ({ z, name, fogColor: col(fog), fog: d, amb });
const enc = (id, trigger, lock, label, next, ...waves) => ({ id, trigger, lock, label, next, waves: waves.map((w) => w.map(([type, x, z, facing = 0]) => ({ type, x, z, facing }))) });

// ------------------------------------------------------------------ II: moonlit sanctuary
export const temple = makeChapter({
  id: 'temple', name: 'Temple of the Silent Gods', power: 1.06, seed: 23, boss: 'colossus',
  rooms: [[-10, 10, -30, 9], [-5, 5, -62, -30], [-16, 16, -96, -62], [-5, 5, -118, -96], [-11, 11, -140, -118], [-5, 5, -164, -140], [-19, 19, -220, -164]],
  arena: -164, pave: [0, 1, 2, 3, 4, 5, 6], paveTint: 0xdfe6ff, edge: 'flat', rise: 8,
  sky: { top: 0x0a1230, horizon: 0x2c4066, low: 0x0a0d18, cloud: 0x1c2744, stars: 1.6, disc: 9 },
  sun: { dir: V(0.45, 0.62, 0.3), color: 0xc6d4ff, disc: 0xbcd0ff, i: 2.5 }, env: [0x2a3450, 0x4a5568, 0x24221e], hemi: [0x8c9cc4, 0x3c3630, 1.2], envI: 0.85,
  ground: { in: [0.5, 0.4, 0, 0.2], out: [0.1, 1, 0.1, 0.1] }, groundTint: 0xa0a8b8,
  wall: { h: 1.0, mat: 'marble', cap: 0.14, tile: 3 }, cols: { r: 0.62, h: 7.6, step: 6, off: 2.1, beam: true, broken: 0.1 },
  rocks: { n: 60 }, fire: 0xff9a4a,
  checkpoint: { x: 0, z: -129, clears: ['e1', 'e2', 'e3'] },
  gates: [['g1', -5, 5, -61], ['g2', -5, 5, -97], ['g3', -5, 5, -163.5]],
  hazard: { color: 0x4a8cff, fx: 'azure', at: [[-2, -146, 0], [2.4, -152, 1.5], [-1.6, -158, 3]] },
  pots: [[-8, -6], [8.4, -9], [-8.6, -24], [13, -66], [-14, -70], [14, -92], [-13.5, -90], [9, -121], [9.4, -136], [-16, -170], [16, -172]],
  chests: [[14, -79, -Math.PI / 2]], laurels: [[-14.2, -79], [8.6, -27], [-9.4, -137]],
  steles: [[4, -4, -0.35, 'The Quiet', 'No prayer is spoken here. The gods of this house listened to everything once, and grew so tired of us that they asked for silence. The statues keep it for them.'], [3.6, -100, -0.3, 'The Colossus', 'It was carved to stand at the last door, and told only one thing: let nobody loud go by. When it charges, put a pillar between you.']],
  encounters: [
    enc('e1', (p) => p.z < 0, null, '', '', [['raider', -3, -15], ['raider', 4, -19]]),
    enc('e2', (p) => p.z < -30, null, '', '', [['sentinel', 0, -48]]),
    enc('e3', (p) => p.z < -66, ['g1', 'g2'], 'Break the silence', 'Find the shrine flame', [['bone', -6, -76], ['bone', 6, -76], ['raider', 0, -84]], [['harpy', -5, -86], ['harpy', 5, -84]], [['sentinel', -5, -88], ['raider', 5, -88]]),
    enc('e4', (p) => p.z < -141, null, '', 'Enter the sanctum', [['raider', -2, -156], ['raider', 2, -159]]),
  ],
  adds: [['bone', -13, -8], ['bone', 13, -8], ['raider', 0, -46]],
  zones: [zone(-30, 'The Outer Court', 0x24365a, 0.010, 'wind'), zone(-62, 'Walk of Lamps', 0x1e2e50, 0.013, 'wind'), zone(-118, 'Hall of the Silent Gods', 0x243454, 0.011, 'wind'), zone(-164, 'Shrine of the Second Flame', 0x1c2a4c, 0.013, 'wind'), zone(-999, 'The Sanctum', 0x2a3c62, 0.010, 'wind')],
  film: () => [
    { dur: 4.2, from: V(3.4, 1.0, -32), to: V(1.2, 2.2, -44), look: V(0, 4.4, -80), fov: 46, stage: V(0, 0, -52), text: 'North of Lakon, the temple road goes quiet.' },
    { dur: 4.2, from: V(-9, 1.2, -71), to: V(-5, 2.4, -74), look: V(6, 4.4, -84), fov: 44, stage: V(0, 0, -78), text: 'The old gods stand there still. They have been told not to speak.' },
  ],
  words: { hold: 'Pass the silent gods.', wake: 'Who is speaking?', fall: 'Quiet… at last.', end: 'The flame in the silent house was lit again.', next: 'Beyond the hills, drums began in the Valley of Spears.' },
  ahead: { from: V(1.6, 1.6, -141), to: V(-0.8, 2.4, -145), look: V(0, 2.4, -180), stage: V(0, 0, -152), text: 'Cold fire guards the last door. Wait for it to sink.' },
  decor({ statue, brazier, trees, grass, columns, W, put, glow }) {
    for (const s of [-1, 1]) {
      statue(s * 7.4, -33, s * -0.3, 3.2); statue(s * 13, -97.6, s * -0.4, 3.4);
      for (const z of [-68, -90]) statue(s * 12.6, z, -s * Math.PI / 2, 2.4, 1.3);
      for (const z of [-36, -46, -56]) brazier(s * 4.2, z); for (const z of [-20, 4]) brazier(s * 8.6, z); brazier(s * 4.2, -101); brazier(s * 4.2, -113); brazier(s * 9.6, -120);
      statue(s * 17, -216, s * -0.6, 4.2, 1.8);
    }
    const inner = [[-7, -72], [7, -72], [-7, -80], [7, -80], [-7, -88], [7, -88]].map(([x, z]) => ({ x, z })); columns(inner, 0.7, 8); for (const c of inner) W.addCircle(c.x, c.z, 0.9);
    put('facade', 0, 24); columns([-14, -10, -6, -2, 2, 6, 10, 14].map((x) => ({ x, z: -223.6 })), 0.78, 10); // the great front closes the view behind the sanctum
    trees([[-15, -6, 1.5], [15.5, -14, 1.8], [-14, -24, 1.6], [-11, -44, 1.7], [11.5, -52, 1.5], [-22, -70, 1.7], [22.5, -84, 1.8], [-12, -108, 1.6], [12, -104, 1.5], [17.5, -130, 1.8], [-17.5, -124, 1.6], [11, -150, 1.6], [-11.5, -154, 1.7]]);
    grass(1800, (x, z, d) => d > 1.6); glow(0, 6, -79, 0x5c88ff, 14, 22);
  },
});

// ------------------------------------------------------------------ III: red war canyon
export const valley = makeChapter({
  id: 'valley', name: 'Valley of Spears', power: 1.12, seed: 41, boss: 'warlord',
  rooms: [[-13, 13, -34, 9], [3, 13, -60, -34], [-14, 14, -90, -60], [-14, -4, -116, -90], [-14, 10, -140, -116], [-6, 6, -164, -140], [-21, 21, -220, -164]],
  arena: -164, pave: [5, 6], paveTint: 0xe8b890, edge: 'rise', rise: 15, route: [[6, -30], [8, -40], [8, -62], [-6, -84], [-9, -92], [-9, -118], [0, -134], [0, -142]],
  sky: { top: 0x3a6aa8, horizon: 0xf2c890, low: 0x5a3420, cloud: 0xc8a48c },
  sun: { dir: V(-0.5, 0.75, 0.25), color: 0xffe2b0, disc: 0xffdca8, i: 4.0 }, env: [0x6a90c8, 0xe8b880, 0x7a4a30], hemi: [0xd8dcf0, 0x8a5434, 0.95], envI: 0.7,
  ground: { in: [1, 0.12, 0.05, 0.1], out: [0.6, 0.25, 0.4, 0] }, groundTint: 0xf0b48c, rockTint: 0xf0c8a8,
  cliffs: { step: 12, off: 8.5, s: 1.05, sy: 1.2 }, rocks: { edge: 2.2, s0: 0.8, s1: 1.8, n: 130 },
  checkpoint: { x: 1, z: -128, clears: ['e1', 'e2', 'e3', 'e4'] },
  gates: [['g1', 3, 13, -59], ['g2', -14, -4, -91], ['g3', -6, 6, -163.5]],
  hazard: { color: 0xffb060, fx: 'ember', period: 4.0, tall: 1.3, at: [[-3, -145, 0], [2.6, -149, 1.3], [-2, -154, 2.6], [3, -159, 0.6]] },
  pots: [[-10, -4], [-11, -20], [11, -26], [11.4, -50], [-12, -64], [12, -66], [12, -86], [-12.4, -104], [7.6, -120], [-12, -137], [-18, -172], [18, -180]],
  chests: [[-11.6, -31, 0.6]], laurels: [[-11.4, -8], [12, -88], [-12.4, -119]],
  steles: [[-4, -3, 0.4, 'The Spear Field', 'Nine armies came through here, and every one of them left its spears standing for the next. Harpies nest on the points. A javelin brings them down; so does a shield held up when they dive.'], [4.4, -137, -0.4, 'Drakon', 'He was a farmer on this road, then a captain, then a king of nothing but this road. He never fights alone for long.']],
  encounters: [
    enc('e1', (p) => p.z < 0, null, '', '', [['raider', -4, -16], ['raider', 5, -20], ['harpy', 0, -26]]),
    enc('e2', (p) => p.z < -38, null, '', '', [['raider', 7, -52], ['raider', 10, -55]]),
    enc('e3', (p) => p.z < -63, ['g1', 'g2'], 'Survive the spear field', 'Follow the gorge', [['raider', -5, -76], ['raider', 5, -78], ['harpy', -7, -82]], [['harpy', 6, -70], ['harpy', -6, -70], ['raider', 0, -84], ['raider', 8, -82]], [['sentinel', 0, -78], ['raider', -7, -80]]),
    enc('e4', (p) => p.z < -93, null, '', '', [['bone', -8, -106], ['bone', -11, -110], ['raider', -9, -113]]),
    enc('e5', (p) => p.z < -141, null, '', 'Face the warlord', [['harpy', -2, -156], ['harpy', 2, -160]]),
  ],
  adds: [['raider', -14, -8], ['raider', 14, -8], ['harpy', 0, -44]],
  zones: [zone(-34, 'Mouth of the Valley', 0xe0b48c, 0.0075, 'wind'), zone(-60, 'The Narrows', 0xd8a078, 0.009, 'wind'), zone(-90, 'Field of Spears', 0xe0aa80, 0.0075, 'wind'), zone(-140, 'The Dry Gorge', 0xd09a78, 0.009, 'wind'), zone(-164, 'Warlord\'s Ramp', 0xd89870, 0.009, 'wind'), zone(-999, 'Drakon\'s Ring', 0xe0a47a, 0.0075, 'wind')],
  film: () => [
    { dur: 4.2, from: V(10.5, 2.0, 7), to: V(8, 3.2, 2), look: V(-3, 2.4, -30), fov: 46, text: 'In the Valley of Spears, the last war never went home.' },
    { dur: 4.2, from: V(11, 1.2, -62), to: V(8, 2.8, -65), look: V(-6, 1.6, -80), fov: 44, stage: V(0, 0, -74), text: 'Harpies learned to wait there. Something always falls.' },
  ],
  words: { hold: 'Break the warlord\'s ring.', wake: 'Another shield for my wall!', fall: 'The road… take it.', end: 'For the first time in nine wars, the valley was empty.', next: 'At its far end a stair went down, and warm ash blew up from it.' },
  ahead: { from: V(1.8, 1.8, -139), to: V(-1, 3, -143), look: V(0, 2, -180), stage: V(0, 0, -152), text: 'His fire pits are never still. Count, then run.' },
  decor({ put, kit, group, R, dist, trees, grass, brazier, updaters, W, height }) {
    // a forest of abandoned spears
    const spears = []; for (let i = 0; i < 260; i++) { const x = (R() * 2 - 1) * 17, z = 4 - R() * 222, d = dist(x, z); if (d > 2.5 || (d === 0 && z < -166) || (d === 0 && Math.abs(x) < 3.5 + R() * 4 && z > -60)) continue; spears.push({ x, z, y: -0.1 + Math.max(0, height(x, z)), ry: R() * 6, rz: (R() - 0.5) * 0.55, rx: (R() - 0.5) * 0.4, s: 0.55 + R() * 0.25, sx: 0.45 }); }
    group.add(kit.scatter('pole', spears, { cell: 40 }));
    for (const [x, z, ry] of [[-9, -12, 0.4], [10, -14, -0.6], [-10, -72, 0.7], [11, -74, -0.5], [5, -126, -0.9]]) put('tent', x, z, ry, 1.05, 2);
    for (const [x, z, ry] of [[-6, -26, 2.8], [9, -4, 2.4], [-9, -86, 0.2], [9, -70, 2.9], [-3, -119, 1.2], [-14, -178, 0.8], [14, -206, 2.2]]) put('stakes', x, z, ry, 1, 1.1);
    for (const [x, z, ry] of [[-11, -16, 1.2], [11.6, -44, -0.5], [-11.8, -98, 0.8], [8, -134, -1]]) put('rack', x, z, ry, 1, 0.8);
    for (const [x, z] of [[-7, -2], [7, -8], [-11, -62], [12, -80], [-7.5, -168], [7.5, -168], [-17, -212], [17, -212]]) { const p = kit.piece('pole'), f = kit.piece('flag'); p.add(f); p.position.set(x, 0, z); p.rotation.y = -0.4; group.add(p); W.addCircle(x, z, 0.2, false); updaters.push((dt, t) => { f.rotation.y = Math.sin(t * 1.9 + x) * 0.22; }); }
    brazier(4.4, -36); brazier(-5.2, -93); brazier(7, -139);
    trees([[-16.5, -10, 1.3], [17, -70, 1.5], [12.6, -118, 1.4], [-17, -112, 1.2]]); grass(700, (x, z, d) => d > 0.2);
  },
});

// ------------------------------------------------------------------ IV: the river of the dead
export const underworld = makeChapter({
  id: 'underworld', name: 'Ash Halls Below', power: 1.18, seed: 57, boss: 'ferryman',
  rooms: [[-8, 8, -28, 9], [-4, 4, -52, -28], [-14, 14, -82, -52], [-4, 4, -104, -82], [-10, 10, -126, -104], [-5, 5, -160, -126], [-19, 19, -216, -160]],
  arena: -160, pave: [0, 1, 2, 3, 4, 5, 6], paveTint: 0xd0d8d4, edge: 'fall', below: 'river', belowColors: [0x1c8a5c, 0x6cffc0, 0x061410],
  sky: { top: 0x060d0e, horizon: 0x1f564a, low: 0x04100c, cloud: 0x0c1f1c, disc: 0 },
  sun: { dir: V(0.3, 0.85, -0.2), color: 0xc8f0e0, disc: 0x1c4a3c, i: 2.9 }, env: [0x2a4444, 0x4c8a78, 0x285c48], hemi: [0x9cc4bc, 0x3c8a6c, 2.2], envI: 1.15,
  ground: { in: [0, 0, 0, 1], out: [0, 0, 0.4, 1] }, groundTint: 0x9aa8a2, rockTint: 0x7c8c86,
  wall: { h: 0.75, mat: 'basaltA', cap: 0.12, tile: 2.4, tint: 0xd8e4de, gain: 1.6 }, cliffs: { step: 15, off: 15, s: 1.5, sy: 1.8 },
  fire: 0x4cffa8, fireFx: 'soul',
  checkpoint: { x: 1, z: -115, clears: ['e1', 'e2', 'e3'] },
  gates: [['g1', -4, 4, -51], ['g2', -4, 4, -83], ['g3', -5, 5, -159.5]],
  hazard: { color: 0x2cff9c, fx: 'soul', period: 4.2, at: [[-2.2, -131, 0], [2.4, -136, 1.4], [-1.8, -142, 2.8], [2.2, -148, 0.7], [0, -154, 2.1]] },
  pots: [[-6.6, -4], [6.6, -12], [-6.4, -25], [12, -56], [-12.4, -58], [12.4, -79], [-12, -78], [8.4, -107], [-8.4, -123], [-16, -168], [16, -170]],
  chests: [[12, -67, -Math.PI / 2]], laurels: [[-12.4, -67], [6.4, -26], [8.6, -123]],
  steles: [[3.6, -3, -0.35, 'The Landing Below', 'Pay the ferryman, say the old songs. They do not say what he did when the coins ran out, and the dead kept coming. He learned to take other things.'], [-3, -87, 0.3, 'Ash Law', 'The dead here do not hate you. They are only cold, and you are the first warm thing in an age. Keep moving.']],
  encounters: [
    enc('e1', (p) => p.z < 1, null, '', '', [['bone', -3, -12], ['bone', 3, -15], ['bone', 0, -20]]),
    enc('e2', (p) => p.z < -30, null, '', '', [['bone', -1, -42], ['bone', 1.5, -46]]),
    enc('e3', (p) => p.z < -55, ['g1', 'g2'], 'Hold against the dead', 'Cross to the green flame', [['bone', -6, -66], ['bone', 6, -66], ['bone', -3, -74], ['bone', 3, -74]], [['harpy', -6, -70], ['harpy', 6, -70], ['bone', 0, -78]], [['sentinel', 0, -74], ['bone', -8, -72], ['bone', 8, -72]]),
    enc('e4', (p) => p.z < -127, null, '', 'Find the ferryman', [['bone', 0, -146], ['bone', 2, -152], ['harpy', 0, -156]]),
  ],
  adds: [['bone', -13, -10], ['bone', 13, -10], ['bone', 0, -46]],
  zones: [zone(-28, 'The Last Stair', 0x10302a, 0.017, 'lava'), zone(-52, 'Bridge of Breath', 0x0e2c26, 0.020, 'lava'), zone(-104, 'Hall of the Unburied', 0x12362e, 0.016, 'lava'), zone(-126, 'Shrine of the Green Flame', 0x12362e, 0.018, 'lava'), zone(-160, 'Causeway of Souls', 0x0e2e26, 0.020, 'lava'), zone(-999, 'The Ferryman\'s Landing', 0x143c32, 0.014, 'lava')],
  film: () => [
    { dur: 4.2, from: V(5, 1.0, -30), to: V(7, 3.0, -36), look: V(0, 0.4, -58), fov: 48, stage: V(0, 0, -44), text: 'Under the valley there is a river, and it does not go to the sea.' },
    { dur: 4.2, from: V(-11, 1.2, -60), to: V(-8, 2.2, -62), look: V(4, 1.2, -74), fov: 42, stage: V(0, 0, -68), text: 'All the dead of nine wars were waiting for a boat.' },
  ],
  words: { hold: 'Cross the river of the dead.', wake: 'You have no coin.', fall: 'Then… who will row?', end: 'The boat drifted loose, and the dead went home on it.', next: 'One stair led up again, into walls that turned and turned.' },
  ahead: { from: V(1.8, 1.8, -125), to: V(-1, 2.8, -129), look: V(0, 1, -165), stage: V(0, 0, -140), text: 'The causeway breathes. Cross between the breaths.' },
  decor({ put, statue, brazier, W, kit, group, R, A, M, updaters, P, V: V3, game, q, glow }) {
    for (const s of [-1, 1]) {
      for (const z of [-30, -50, -84, -102, -128, -158]) brazier(s * (Math.abs(z) > 125 ? 4.3 : 3.3), z);
      brazier(s * 6.8, 6); brazier(s * 12.6, -53.6); brazier(s * 12.6, -80.4); statue(s * 6.4, -26.6, s * -0.4, 1.9, 1.1); statue(s * 8.4, -105.6, s * -0.5, 2.1, 1.1);
    }
    for (const [x, z, r] of [[-7, -62, 0.4], [7, -60, 2], [-6, -78, 1.1], [8, -76, 0.2], [-7, -110, 0.7], [-14, -172, 0.4], [14, -198, 2.1]]) put('pile', x, z, r, 1, 1);
    // spires standing in the river, and a stranded boat
    const sp = [], m = M.rockB.clone(); m.color.set(0x6c7c76);
    for (let i = 0; i < 70; i++) { const s = R() < 0.5 ? -1 : 1, z = 14 - R() * 235; sp.push({ x: s * (20 + R() * 26), z, y: -4, s: 1 + R() * 2.2, sy: 2 + R() * 4.5, ry: R() * 6, rz: (R() - 0.5) * 0.3 }); }
    group.add(kit.scatter('rockB', sp, { lib: A.rocks, mat: m, cell: 60 }));
    const boat = kit.ship(); boat.position.set(16, -2.3, -36); boat.rotation.set(0.02, 2.2, 0.16); group.add(boat); const b2 = kit.ship(); b2.position.set(-29, -2.2, -186); b2.rotation.y = 0.5; group.add(b2);
    updaters.push((dt, t) => { boat.rotation.z = 0.12 + Math.sin(t * 0.7) * 0.03; if (Math.random() < 0.5 * q.particles) { const p = game.camera.cam.position; P.burst('ghost', V3(p.x + (Math.random() - 0.5) * 50, -1.5, p.z - Math.random() * 45), 1, { size: 0.16 }); } });
    for (const [x, z] of [[-14, -20], [14, -60], [-18, -90], [14, -130], [-26, -190], [26, -190]]) glow(x, 0, z, 0x2cffa0, 24, 26);
  },
});

// ------------------------------------------------------------------ V: the maze
export const labyrinth = makeChapter({
  id: 'labyrinth', name: 'The Bull-King\'s Maze', power: 1.24, seed: 73, boss: 'bullking',
  rooms: [[-5, 5, -18, 9], [-27, 27, -28, -18], [17, 27, -56, -28], [-27, -17, -46, -28], [-27, 27, -66, -56], [-27, -17, -94, -66], [17, 27, -82, -66], [-27, 6, -104, -94], [-6, 6, -148, -104], [-20, 20, -204, -148]],
  arena: -148, pave: [8, 9], paveTint: 0xe8dcc8, edge: 'flat', rise: 6, route: [[0, -23], [22, -23], [22, -61], [-22, -61], [-22, -99], [0, -99], [0, -146]],
  sky: { top: 0x5a4a78, horizon: 0xf09a5c, low: 0x4a2a20, cloud: 0xb06a60 },
  sun: { dir: V(-0.42, 0.6, 0.45), color: 0xffcf9c, disc: 0xff9a50, i: 3.0 }, env: [0x7a78a8, 0xd8a880, 0x5a4434], hemi: [0xccc4e4, 0x7a5c48, 1.1], envI: 0.75,
  ground: { in: [1, 0.15, 0, 0.15], out: [0.5, 0.8, 0.1, 0] }, groundTint: 0xe8c09a,
  wall: { h: 4.6, mat: 'stoneB', cap: 0.2, tile: 3.4, t: 2, tint: 0xe6dccb, gain: 1.15 }, rocks: { n: 70 },
  checkpoint: { x: 1, z: -116, clears: ['e1', 'e2', 'e3', 'e4', 'e5'] },
  gates: [['g1', 17, 27, -57], ['g2', -27, -17, -67], ['g3', -6, 6, -147.5]],
  hazard: { color: 0xff6a20, fx: 'fire', period: 3.8, at: [[-2.8, -126, 0], [2.6, -131, 1.2], [-2.2, -136, 2.4], [2.8, -141, 0.6]] },
  pots: [[3.6, -8], [-25, -20], [25, -20], [-24.6, -43], [-19, -44], [25.4, -40], [25, -79], [19, -80], [0, -64.6], [-25.4, -80], [-18.6, -92], [4.6, -96], [-15, -154], [15, -154]],
  chests: [[22, -79.5, Math.PI], [-12, -19.4, Math.PI]], laurels: [[-22, -43.5], [25, -69], [-25.4, -102.4]],
  steles: [[-3.6, -2, 0.4, 'The Thread', 'She gave him a thread so he could find his way back. Nobody gave one to the bull. Watch for a glint of gold on the floor: it still runs to the heart of the maze.'], [3.8, -108, -0.4, 'The Bull-King', 'He does not turn well, and he does not stop. Stand with a pillar at your back and step aside.']],
  encounters: [
    enc('e1', (p) => p.z < -14, null, '', '', [['raider', 8, -23, -1.5], ['raider', -10, -23, 1.5]]),
    enc('e2', (p) => p.x > 16 && p.z < -30 && p.z > -56, null, '', '', [['bone', 20, -44], ['bone', 24, -46], ['bone', 22, -50]]),
    enc('e3', (p) => p.z < -57.5 && p.z > -66, ['g1', 'g2'], 'The walls have closed', 'Follow the golden thread', [['raider', 6, -61, 1.5], ['raider', 0, -59, 1.5], ['harpy', 8, -62]], [['sentinel', -6, -61, 1.5], ['harpy', 0, -62], ['harpy', 4, -60]]),
    enc('e4', (p) => p.x < -16 && p.z < -68, null, '', '', [['bone', -20, -82], ['bone', -24, -84], ['raider', -22, -88]]),
    enc('e5', (p) => p.z < -95 && p.x > -18 && p.z > -104, null, '', '', [['sentinel', -8, -99, -1.5]]),
    enc('e6', (p) => p.z < -121, null, '', 'Enter the heart of the maze', [['raider', 0, -138]]),
  ],
  adds: [['raider', -13, -10], ['raider', 13, -10], ['bone', 0, -46]],
  zones: [zone(-18, 'The Open Door', 0xdcae90, 0.009, 'wind'), zone(-56, 'The First Turning', 0xccA088, 0.010, 'wind'), zone(-94, 'The Closing Walls', 0xc49880, 0.011, 'wind'), zone(-148, 'Shrine of the Thread', 0xbc9080, 0.011, 'wind'), zone(-999, 'Heart of the Maze', 0xe09868, 0.0085, 'wind')],
  film: () => [
    { dur: 4.4, from: V(34, 30, 4), to: V(26, 34, -18), look: V(0, 0, -52), lookTo: V(0, 0, -66), fov: 50, stage: V(8, 0, -40), text: 'A king built walls around his shame, and then kept building.' },
    { dur: 4.0, from: V(-20, 1.0, -20.5), to: V(-14, 1.8, -22), look: V(8, 2, -23), fov: 46, stage: V(-4, 0, -23), text: 'What lives at the heart of it has never once seen the way out.' },
  ],
  words: { hold: 'Reach the heart of the maze.', wake: 'MINE. ALL THE TURNINGS. MINE.', fall: 'Which way… is the sea?', end: 'He was shown the way out. It was not far.', next: 'From the top of the wall, at dawn, you could see a stair that had no ground under it.' },
  ahead: { from: V(1.8, 1.8, -119), to: V(-1, 2.8, -122), look: V(0, 2, -165), stage: V(0, 0, -134), text: 'You can hear him through the wall. He can hear you too.' },
  decor({ brazier, put, statue, trees, grass, updaters, P, V: V3, game }) {
    for (const [x, z] of [[-4, -17], [4, -17], [16, -19], [26, -55], [18, -30], [26, -64.8], [-16, -57], [-26, -64.8], [-18, -68], [-26, -92], [-16, -103], [5, -95], [-5, -106], [5, -106], [-5, -144], [5, -144]]) brazier(x, z);
    for (const s of [-1, 1]) statue(s * 4, -103.2 - 2.6, s * -0.3, 1.8, 1);
    for (const [x, z, r] of [[-14, -26.4, 0.4], [10, -19.6, 1], [25, -34, 2], [-18.6, -34, 0.6], [12, -57.6, 0.4], [-12, -64.6, 1.4], [-25.4, -74, 0.4], [-8, -95.4, 2], [-15, -160, 0.4], [15, -196, 2]]) put('pile', x, z, r, 0.9, 0.9);
    put('rack', 24.6, -30, -0.8, 1, 0.8); put('rack', -25, -30, 0.8, 1, 0.8);
    trees([[-12, -40, 1.8], [8, -42, 1.9], [0, -80, 1.8], [12, -86, 1.6], [-12, -78, 1.7], [-34, -50, 1.8], [35, -40, 1.7], [16, -116, 1.7], [-16, -124, 1.8], [12, -12, 1.6], [-13, -6, 1.7]]);
    grass(1600, (x, z, d) => d > 2.6);
    // the golden thread: glints that run ahead of the hero toward the next turning
    const route = [[0, 5], [0, -23], [22, -23], [22, -61], [-22, -61], [-22, -99], [0, -99], [0, -146]]; let u = 0;
    const seg = route.slice(1).map((b, i) => ({ a: route[i], b, l: Math.hypot(b[0] - route[i][0], b[1] - route[i][1]) }));
    const where = (p) => { let best = 0, bd = 1e9, s0 = 0; for (const s of seg) { const t = Math.max(0, Math.min(1, ((p.x - s.a[0]) * (s.b[0] - s.a[0]) + (p.z - s.a[1]) * (s.b[1] - s.a[1])) / (s.l * s.l))), x = s.a[0] + (s.b[0] - s.a[0]) * t, z = s.a[1] + (s.b[1] - s.a[1]) * t, d = Math.hypot(x - p.x, z - p.z); if (d < bd) { bd = d; best = s0 + t * s.l; } s0 += s.l; } return best; };
    const at = (m) => { for (const s of seg) { if (m <= s.l) return [s.a[0] + (s.b[0] - s.a[0]) * m / s.l, s.a[1] + (s.b[1] - s.a[1]) * m / s.l]; m -= s.l; } return null; };
    updaters.push((dt) => { if (game.state !== 'playing') return; u = (u + dt * 7) % 15; const q = at(where(game.player.pos) + 1 + u); if (q) P.burst('gold', V3(q[0], 0.12, q[1]), 1, { speed: 0.35, size: 0.07 }); });
  },
});

// ------------------------------------------------------------------ VI: above the clouds
export const olympus = makeChapter({
  id: 'olympus', name: 'Stair of the Sky', power: 1.3, seed: 91, boss: 'herald',
  rooms: [[-9, 9, -24, 9], [-4, 4, -44, -24], [-15, 15, -76, -44], [5, 13, -100, -76], [-13, 13, -124, -100], [-4, 4, -150, -124], [-20, 20, -206, -150]],
  arena: -150, pave: [0, 1, 2, 3, 4, 5, 6], paveWorn: false, paveTint: 0xfff2dc, edge: 'fall', below: 'clouds', belowColors: [0x7c78b0, 0xffe4c4], route: [[0, -42], [6, -70], [9, -78], [9, -102], [0, -120], [0, -148]],
  sky: { top: 0x1450b4, horizon: 0xe8b88c, low: 0xc8a0a0, cloud: 0xc8a4b0 },
  sun: { dir: V(-0.55, 0.42, 0.4), color: 0xffe0b0, disc: 0xffd8a0, i: 3.0 }, env: [0x4c80d0, 0xe0b890, 0xa08890], hemi: [0xc8dcff, 0xa88c88, 0.9], envI: 0.7,
  ground: { in: [0.6, 0.2, 0.2, 0], out: [0.2, 0.3, 1, 0] }, groundTint: 0xffffff, rockTint: 0xe8dcd4,
  wall: { h: 0.8, mat: 'marble', cap: 0.16, tile: 3 }, cols: { r: 0.5, h: 6, step: 7, off: 0.6, broken: 0.06 }, fire: 0xffc860,
  checkpoint: { x: 0, z: -112, clears: ['e1', 'e2', 'e3', 'e4'] },
  gates: [['g1', -4, 4, -43], ['g2', 5, 13, -77], ['g3', -4, 4, -149.5]],
  hazard: { color: 0x9cc8ff, fx: 'spark', period: 3.6, tall: 2.2, sound: 'thunder', at: [[-1.8, -128, 0], [2, -132, 1.1], [-1.8, -136.5, 2.2], [1.8, -141, 0.5], [0, -145.5, 1.7]] },
  pots: [[-7.4, -4], [7.4, -14], [-7.2, -22], [13, -48], [-13, -50], [13, -73], [-13.2, -73], [11, -103], [-11, -121], [-17, -158], [17, -160]],
  chests: [[-13, -60, Math.PI / 2]], laurels: [[7.4, -21.6], [12.8, -60], [-11.2, -103]],
  steles: [[3.8, -3, -0.35, 'The Stair', 'Those who climb may ask one question at the top. Nobody has come down to say whether it was answered.'], [-3.6, -121, 0.4, 'Astrape', 'She carries the lightning and has never asked why. Her wings are many, and they come when she calls: keep a javelin for each.']],
  encounters: [
    enc('e1', (p) => p.z < 1, null, '', '', [['harpy', -4, -14], ['harpy', 4, -17]]),
    enc('e2', (p) => p.z < -26, null, '', '', [['sentinel', 0, -38]]),
    enc('e3', (p) => p.z < -47, ['g1', 'g2'], 'Hold the terrace of wings', 'Climb on', [['harpy', -7, -60], ['harpy', 7, -60], ['raider', 0, -66]], [['sentinel', -6, -66], ['sentinel', 6, -66]], [['harpy', -8, -56], ['harpy', 8, -56], ['harpy', 0, -70], ['bone', 0, -62]]),
    enc('e4', (p) => p.z < -79, null, '', '', [['raider', 8, -90], ['raider', 10, -94]]),
    enc('e5', (p) => p.z < -126, null, '', 'Stand before the herald', [['harpy', 0, -140], ['harpy', 2, -146]]),
  ],
  adds: [['harpy', -10, -14], ['harpy', 10, -14], ['sentinel', 0, -45]],
  zones: [zone(-24, 'The First Landing', 0xd8c4c0, 0.0055, 'wind'), zone(-44, 'Bridge of Air', 0xd0c0c4, 0.0055, 'wind'), zone(-100, 'Terrace of Wings', 0xd8c4c0, 0.005, 'wind'), zone(-124, 'Shrine of the Last Flame', 0xd4c0c0, 0.0055, 'wind'), zone(-150, 'The Storm Steps', 0xd8ccd8, 0.0065, 'wind'), zone(-999, 'Gate of the Sky', 0xdcc6c0, 0.005, 'wind')],
  film: () => [
    { dur: 4.4, from: V(16, 3, -18), to: V(20, 7, -26), look: V(0, 2, -60), fov: 48, stage: V(0, 0, -40), text: 'Above the maze, above the weather, the last stair climbs.' },
    { dur: 4.2, from: V(-12, 1.2, -50), to: V(-9, 2.6, -53), look: V(5, 3.4, -64), fov: 44, stage: V(0, 0, -58), text: 'The sky has its own soldiers. They do not land unless they are made to.' },
  ],
  words: { hold: 'Climb to the gate of the sky.', wake: 'Turn back, small bronze.', fall: 'Ask, then.', end: '"Was it enough?" And the wind said: ask them in Lakon.', next: 'So the last of the shore-watch went home to ask.' },
  ahead: { from: V(1.8, 1.8, -123), to: V(-1, 3, -127), look: V(0, 3, -170), stage: V(0, 0, -138), text: 'The rings on the stone show where the lightning will land.' },
  decor({ statue, brazier, put, columns, W, kit, group, R, A, M, updaters }) {
    for (const s of [-1, 1]) {
      statue(s * 7, -23, s * -0.4, 2, 1.1); statue(s * 12.8, -45.6, s * -0.5, 2.6, 1.4); statue(s * 17.4, -203, s * -0.6, 4, 1.8); statue(s * 10.8, -101.4, s * -0.5, 2, 1.1);
      for (const z of [-25.4, -42.4, -125.4, -148]) brazier(s * 3.3, z); brazier(s * 7.6, 7.4); brazier(s * 13.4, -74.6);
    }
    const ring = [[-6, -54], [6, -54], [-6, -66], [6, -66]].map(([x, z]) => ({ x, z })); columns(ring, 0.6, 6.5); for (const c of ring) W.addCircle(c.x, c.z, 0.8);
    // islands adrift in the clouds, some with ruins on them
    const isles = [], m = M.cliffA.clone(); m.color.set(0xe8dcd4); const ruins = [];
    for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1, x = s * (40 + R() * 70), z = 10 - i * 15 + R() * 8, y = -10 + R() * 16, k = 1.1 + R() * 1.4; isles.push({ x, z, y: y - 6 * k, s: k, sy: 1.1, ry: R() * 6 }); if (i % 3 === 0) ruins.push([x, y, z]); }
    const g = kit.scatter('cliffA', isles, { lib: A.rocks, mat: m, shadow: false }); group.add(g);
    for (const [x, y, z] of ruins) { const t = kit.tholos(M.marble); t.position.set(x, y + 2, z); t.scale.setScalar(1.6); group.add(t); }
    updaters.push((dt, t) => { g.position.y = Math.sin(t * 0.25) * 0.6; });
  },
});
