import { V } from './Director.js';
import { LEVELS } from '../config/gameConfig.js';

// The story beats of Chapter I. Positions are world metres on the Shores of Lakon (sea is +Z, temple is -Z).

/** plays when the game is opened, before the title */
export const opening = () => [
  { dur: 4.2, from: V(4, 2.2, 88), to: V(-1, 3.4, 78), look: V(-13, 6, 64), lookTo: V(-12, 7, 62), fov: 42, stage: V(0, 0, 60), text: 'Ten black sails crossed the bronze sea.' },
  { dur: 4.0, from: V(2.4, 1.2, -42), to: V(-1.6, 3.4, -54), look: V(0, 3.4, -90), fov: 46, stage: V(0, 0, -62), text: 'They broke the old roads, and the dead got up to follow them.' },
  { dur: 4.0, from: V(7.5, 1.1, -211), to: V(4.8, 1.5, -213.5), look: V(0, 3.2, -224), fov: 38, stage: V(0, 0, -216), text: 'And in the temple court, something chained began to wake.', run: (g) => { if (g.boss) g.boss.eyeLight.intensity = 2; g.audio.play('roar', { vol: 0.5, pitch: 0.7 }); } },
  { dur: 4.2, from: V(1.6, 0.8, 1.6), to: V(1.0, 1.5, 2.4), look: V(0.75, 1.3, 5), fov: 38, text: 'One oath still stood.', side: true, card: ['', 'Bronze Oath', ''], run: (g) => { g.player.pos.set(0, 0, 5); g.player.facing = Math.PI; g.audio.play('checkpoint'); } },
];

/** New Journey */
export const prologue = () => [
  { dur: 4.4, from: V(-9, 1.1, 8), to: V(-11.5, 2.6, 4.5), look: V(-20, 5, 12), fov: 44, text: 'At dawn the black sails came to the shores of Lakon.', run: (g) => { g.player.pos.set(0, 0, 8.8); g.player.facing = Math.PI; } },
  { dur: 4.6, from: V(-8.2, 0.9, -9.6), to: V(-5.4, 1.4, -8.6), look: V(1, 1.3, -14.5), fov: 40, text: 'Raiders took the beach. Behind them walked the dead.', run: (g) => g.audio.play('grunt', { vol: 0.5 }) },
  { dur: 4.6, from: V(6.5, 2.2, -210), to: V(3.6, 2.6, -213), look: V(0, 3.4, -224), fov: 40, stage: V(0, 0, -216), text: 'In the temple court they struck the chains from Argeon, the Stone-Eyed.', run: (g) => { if (g.boss) g.boss.eyeLight.intensity = 2.2; g.audio.play('clang', { pitch: 0.5 }); } },
  { dur: 4.2, from: V(1.9, 0.5, 3.4), to: V(1.5, 1.2, 2.2), look: V(0, 1.2, 8), lookTo: V(0, 1.4, 5.4), fov: 42, text: 'Of all the shore-watch, one shield was left.', run: (g) => { if (g.boss) g.boss.eyeLight.intensity = 0; g.player.pos.set(0, 0, 8.8); g.player.cineWalk = 1.15; } },
  { dur: 3.2, from: V(0.9, 1.7, 8.2), to: V(1.5, 2.6, 9.6), look: V(0, 1.5, -2), fov: 50, cut: true, card: ['Chapter I', 'Shores of Lakon', 'Hold the temple road.'], run: (g) => { g.player.cineWalk = 0; g.audio.play('checkpoint'); } },
];

/** Chapters II-VI: two views of the place, the hero arriving, the title */
export const chapterOpening = (g) => {
  const i = LEVELS.findIndex((l) => l.id === g.level.id), p = g.player;
  return [
    ...g.level.def.film(),
    { dur: 3.4, from: V(1.9, 0.5, 3.4), to: V(1.5, 1.2, 2.2), look: V(0, 1.2, 8), lookTo: V(0, 1.4, 5.4), fov: 42, run: () => { p.pos.set(0, 0, 8.4); p.facing = Math.PI; p.cineWalk = 1.15; } },
    { dur: 3.2, from: V(0.9, 1.7, 8), to: V(1.5, 2.6, 9.4), look: V(0, 1.5, -2), fov: 50, cut: true, card: ['Chapter ' + ['I', 'II', 'III', 'IV', 'V', 'VI'][i], LEVELS[i].name, g.level.def.words.hold], run: () => { p.cineWalk = 0; g.audio.play('checkpoint'); } },
  ];
};

/** first time a chapter's flame is lit */
export const flame = (g) => {
  const c = g.level.checkpoints[0].fx, p = g.player, A = g.level.def.ahead;
  return [
    { dur: 3.4, from: V(c.x + 4.4, 1.0, c.z + 3.8), to: V(c.x + 3.2, 1.8, c.z + 4.4), look: V(c.x + 0.4, 1.6, c.z), fov: 42, text: A ? 'Another flame remembers the oath.' : 'The eternal flame remembers the oath.', run: () => { p.facing = Math.atan2(c.x - p.pos.x, c.z - p.pos.z); g.particles.burst('fire', V(c.x, 1.6, c.z), 30, { speed: 3, size: 0.5 }); } },
    A ? { dur: 3.8, fov: 48, run: () => g.audio.play('fire'), ...A }
      : { dur: 3.8, from: V(2, 3, -127), to: V(-1, 4.2, -136), look: V(0, 1.5, -170), fov: 48, stage: V(0, 0, -145), text: 'Beyond it burns the only road to the temple. Watch the ground.', run: () => g.audio.play('fire') },
  ];
};

export const bossMeeting = (g, short) => {
  const p = g.player.pos, side = p.x > 0 ? -1 : 1, B = g.boss.pos, D = g.boss.def, w = g.level.def.words, at = (x, y, z) => V(B.x + x, y, B.z + z), stage = at(0, 0, 12);
  const wake = { dur: 1.9, from: at(2.6, 2.6, 6.4), to: at(1.9, 3.3, 5.4), look: at(0, 1.9, 0), lookTo: at(0, 3.3, 0), fov: 38, stage, run: () => { g.boss.wake(); g.audio.setIntensity(2); }, speaker: short ? '' : D.short, text: short ? '' : w ? w.wake : 'Another little flame…' };
  const roar = { dur: 2.3, from: at(5.2, 0.9, 11.5), to: at(6.6, 1.3, 14), look: at(-2.6, 3.2, 0), fov: 46, stage, cut: true, side: true, card: [D.title, D.short, D.name.split(', ')[1] || ''] };
  if (short) return [wake, { ...roar, dur: 1.6 }];
  return [{ dur: 3, from: V(p.x + side * 1.3, 1.9, p.z + 3.4), to: V(p.x + side * 0.9, 2.1, p.z + 2.6), look: at(0, 2.6, 0), fov: 44, text: 'Something stirs in the court.', run: () => { g.player.facing = Math.atan2(B.x - p.x, B.z - p.z); } }, wake, roar];
};

export const bossFall = (g) => {
  const b = g.boss.pos, p = g.player.pos, A = g.level.altarPos.z;
  let a = Math.atan2(p.x - b.x, p.z - b.z);
  // look from the side with the most room, so a pillar or wall never fills the frame
  const room = (q) => { let r = 0; while (r < 9 && !g.world.hitsObstacle(b.x + Math.sin(q) * (r + 2), b.z + Math.cos(q) * (r + 2), 0.4)) r += 0.5; return r; };
  a = [0.5, -0.5, 1.1, -1.1, 1.8, -1.8, 2.6, 3.4].map((o) => a + o).sort((x, y) => room(y) - room(x))[0];
  const at = (r, h, o = 0) => V(b.x + Math.sin(a + o) * r, h, b.z + Math.cos(a + o) * r);
  // the hero steps clear of where the body will land
  for (const o of [1.25, -1.25, 2, -2]) { const x = b.x + Math.sin(a + o) * 4.6, z = b.z + Math.cos(a + o) * 4.6; if (g.world.inWalk(x, z, 0.5) && !g.world.hitsObstacle(x, z, 0.6)) { p.x = x; p.z = z; break; } }
  p.y = 0; g.player.facing = Math.atan2(b.x - p.x, b.z - p.z);
  return [
    { dur: 2.2, from: at(5.2, 1.5), to: at(4.4, 1.9, 0.12), look: V(b.x, 2.8, b.z), fov: 44, speaker: g.boss.def.short, text: g.level.def.words?.fall || 'So… it still holds.' },
    { dur: 3.2, from: at(8, 1.2, 0.25), to: at(8.8, 2.2, 0.4), look: V(b.x, 2.2, b.z), lookTo: V(b.x, 1, b.z), fov: 48, cut: true },
    { dur: 3, from: V(3.4, 1.4, A + 8.5), to: V(1.8, 2.4, A + 7), look: V(0, 2, A), fov: 44, stage: V(0, 0, A + 5), text: 'The altar of the oath stands free.', run: () => { g.level.freeAltar(); g.audio.play('laurel'); } },
  ];
};

export const ending = (g) => {
  const p = g.player, A = g.level.altarPos.z, w = g.level.def.words;
  p.pos.set(0, p.pos.y, A + 5.4); p.facing = 0;
  return [
    { dur: 3.6, from: V(1.7, 1.0, A + 9.4), to: V(0.9, 1.6, A + 8.7), look: V(0, 1.4, A + 5), fov: 42, text: w ? 'And the oath was sworn again.' : 'Bronze remembers what men forget.', run: () => p.victory() },
    { dur: 4, from: V(0, 4, A + 17), to: V(0, 13, A + 33), look: V(0, 3, A - 1), fov: 50, stage: V(0, 0, A + 17), text: w ? w.end : 'Lakon had held. The road was open again.' },
    w ? { dur: 4.4, from: V(5, 2.5, A + 30), to: V(8, 6, A + 40), look: V(0, 4, A - 10), fov: 42, stage: V(0, 0, A + 20), text: w.next, side: true, card: [g.level.id === 'olympus' ? 'The oath is kept' : 'End of the chapter', '', ''] }
      : { dur: 4.4, from: V(-2, 2.4, 40), to: V(-5, 4.5, 34), look: V(-14, 6, 66), fov: 42, stage: V(0, 0, 45), text: 'But the sea was wide, and not every black sail had landed.', card: ['End of Chapter I', '', ''] },
  ];
};
