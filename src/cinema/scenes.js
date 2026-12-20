import { V } from './Director.js';
import { LEVELS } from '../config/gameConfig.js';

// The story beats that every chapter shares. What is particular to a chapter (its opening, its last words) sits with the chapter.

/** plays when the game is opened, before the title */
export const opening = () => [
  { dur: 4.4, from: V(4, 2.2, 88), to: V(-1, 3.4, 78), look: V(-18, 6, 64), lookTo: V(-16, 7, 62), fov: 42, stage: V(0, 0, 60), text: 'When the world was new, six giants walked on it, and nothing small could live.' },
  { dur: 4.4, from: V(3, 1.2, -56), to: V(-2, 3.4, -68), look: V(0, 3.4, -104), fov: 46, stage: V(0, 0, -76), text: 'Forty shields swore an oath to hold them down. It was renewed for a thousand years.' },
  { dur: 4.6, from: V(8, 1.4, -232), to: V(5, 2.6, -235), look: V(0, 6, -262), lookTo: V(0, 14, -280), fov: 50, stage: V(0, 0, -240), text: 'This morning there were still forty.', run: (g) => g.audio.play('roar', { vol: 0.5, pitch: 0.4 }) },
  { dur: 4.2, from: V(1.6, 0.8, 1.6), to: V(1.0, 1.5, 2.4), look: V(0.75, 1.3, 5), fov: 38, text: 'Now there is one.', side: true, card: ['', 'Bronze Oath', ''], run: (g) => { g.player.pos.set(0, 0, 5); g.player.facing = Math.PI; g.audio.play('checkpoint'); } },
];

/** New Journey, and the first time a chapter is entered: every chapter opens in its own way */
export const chapterOpening = (g) => g.level.def.opening(g);

/** first time a chapter's flame is lit */
export const flame = (g) => {
  const c = g.level.activeCheckpoint.fx, p = g.player;
  return [{ dur: 3.6, from: V(c.x + 4.4, 1.0, c.z + 3.8), to: V(c.x + 3.2, 1.8, c.z + 4.4), look: V(c.x + 0.4, 1.6, c.z), fov: 42, text: FLAMES[g.level.id], speaker: 'Elpis', run: () => { p.facing = Math.atan2(c.x - p.pos.x, c.z - p.pos.z); g.particles.burst('fire', V(c.x, 1.6, c.z), 30, { speed: 3, size: 0.5 }); } }];
};
const FLAMES = { shores: 'Oh, that is better. Hold still, I am going to ride on your shoulder.', temple: 'Warm. Quiet, but warm.', valley: 'Nine armies lit this one. It remembers all their cooking.', underworld: 'Green. I look dreadful in green.', labyrinth: 'Somebody small used to sit here. The stone is worn.', olympus: 'This is the first bowl. The one we swore in.' };

const giantMeeting = (g, short) => {
  const b = g.boss, D = b.def, w = g.level.def.words, p = g.player.pos, H = b.home, big = b.body ? b.body.scale : 8, top = D.stand !== undefined ? D.stand + big * 1.75 : b.def.hover !== undefined ? big * 1.5 : big * 1.4, side = p.x > 0 ? -1 : 1, z = g.level.bossDef.arena.z0, stage = V(H.x, 0, p.z - 14);
  const rise = { dur: D.riseT ? D.riseT + 0.6 : 3.4, from: V(p.x + side * 1.5, 0.7, p.z + 3.6), to: V(p.x + side * 1.2, 0.9, p.z + 3.0), look: V(H.x, 3, H.z), lookTo: V(H.x, top * 0.78, H.z), fov: 68, stage, speaker: w.wake === '…' ? '' : w.wakeBy || D.short, text: w.wake, run: () => { g.player.facing = Math.atan2(H.x - p.x, H.z - p.z); b.wake(); g.level.onRise?.(); g.audio.setIntensity(2); } };
  // a place to look up from with nothing in the way
  const fx = [-0.5, 0.5, -0.75, 0.75, -0.3, 0.3, 0].map((k) => H.x + k * side * big).find((x) => [0.95, 0.8].every((k) => !g.world.hitsObstacle(x, z + big * k, 1.2) && g.world.lineClear(x, z + big * k, H.x, Math.max(H.z, z + 1)))) ?? H.x;
  const face = { dur: 2.6, from: V(fx, top * 0.55, z + big * 0.95), to: V(fx * 0.75 + H.x * 0.25, top * 0.75, z + big * 0.8), look: V(H.x, top * 0.8, H.z), fov: 50, stage, cut: true, side: true, card: [D.title, D.short, D.name.split(', ')[1] || D.name], run: () => { g.audio.play('roar', { vol: 1.2, pitch: D.voice || 0.6 }); g.camera.shake(0.5); } };
  return short ? [{ ...rise, text: '', speaker: '' }] : [rise, face];
};

export const bossMeeting = (g, short) => {
  if (g.boss.giant) return giantMeeting(g, short);
  const p = g.player.pos, side = p.x > 0 ? -1 : 1, B = g.boss.pos, D = g.boss.def, w = g.level.def.words, at = (x, y, z) => V(B.x + x, y, B.z + z), stage = at(0, 0, 12);
  const wake = { dur: 1.9, from: at(2.6, 2.6, 6.4), to: at(1.9, 3.3, 5.4), look: at(0, 1.9, 0), lookTo: at(0, 3.3, 0), fov: 38, stage, run: () => { g.boss.wake(); g.audio.setIntensity(2); }, speaker: short ? '' : D.short, text: short ? '' : 'Road closed, little flame.' };
  const roar = { dur: 2.3, from: at(5.2, 0.9, 11.5), to: at(6.6, 1.3, 14), look: at(-2.6, 3.2, 0), fov: 46, stage, cut: true, side: true, card: [D.title, D.short, D.name.split(', ')[1] || ''] };
  if (short) return [wake, { ...roar, dur: 1.6 }];
  return [{ dur: 3, from: V(p.x + side * 1.3, 1.9, p.z + 3.4), to: V(p.x + side * 0.9, 2.1, p.z + 2.6), look: at(0, 2.6, 0), fov: 44, text: 'Something stirs in the court.', run: () => { g.player.facing = Math.atan2(B.x - p.x, B.z - p.z); } }, wake, roar];
};

const giantFall = (g) => {
  const b = g.boss, D = b.def, w = g.level.def.words, p = g.player.pos, A = g.level.altarPos, B = g.level.bossDef.arena, tz = Math.min(B.z1 - 6, b.pos.z + 30), hx = b.body?.headGoal ? b.body.headGoal.x : b.pos.x;
  p.set(A.x + 1.5, 0, Math.min(B.z1 - 4, A.z + 8));
  { const dx = p.x - b.pos.x, dz = p.z - b.pos.z, d = Math.hypot(dx, dz) || 1; if (d < 13) { p.x = Math.max(B.x0 + 3, Math.min(B.x1 - 3, b.pos.x + dx / d * 13)); p.z = b.pos.z + Math.abs(dz / d) * 13 > B.z1 - 3 ? b.pos.z - 13 : b.pos.z + Math.abs(dz / d) * 13; g.world.resolve(p, 0.6); } }
  g.player.facing = Math.atan2(b.pos.x - p.x, b.pos.z - p.z);
  return [
    { dur: 3.6, from: V(hx + 13, 2.2, tz), to: V(hx + 11, 3.2, tz - 2), look: V(hx, 9, b.pos.z), lookTo: V(hx, 2.5, b.pos.z + 6), fov: 54, stage: V(0, 0, A.z), speaker: w.fall ? D.short : '', text: w.fall },
    { dur: 3.4, from: V(p.x - 1.8, 1.2, p.z + 3.4), to: V(p.x - 1.4, 1.5, p.z + 2.8), look: V(hx, 3, b.pos.z + 4), fov: 50, stage: V(0, 0, A.z), cut: true },
    { dur: 3.4, from: V(A.x + 5, 1.4, A.z + 9.5), to: V(A.x + 3, 2.4, A.z + 8), look: V(A.x, 1.6, A.z), fov: 44, stage: V(0, 0, A.z + 5), text: 'An altar comes up through the stone.', run: () => { g.level.freeAltar(); g.audio.play('laurel'); } },
  ];
};

export const bossFall = (g) => {
  if (g.boss.giant) return giantFall(g);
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
  const p = g.player, A = g.level.altarPos, D = g.level.def;
  p.pos.set(A.x, p.pos.y, A.z + 5.4); p.facing = 0;
  return [
    { dur: 3.4, from: V(A.x + 1.7, 1.0, A.z + 9.4), to: V(A.x + 0.9, 1.6, A.z + 8.7), look: V(A.x, 1.4, A.z + 5), fov: 42, run: () => p.victory() },
    { dur: 4.6, from: V(A.x, 4, A.z + 15), to: V(A.x, 13, A.z + 28), look: V(A.x, 3, A.z - 4), fov: 50, stage: V(0, 0, A.z + 12), text: D.words.end },
    ...D.finale(g, A, A.z),
  ];
};
