import { CLIPS, convertClip, locoClip } from './Rig.js';
import { enemyClips as legacy } from './LegacyAnims.js';

// Named animation sets. Everything a humanoid does comes from the retargeted motion library;
// a few creature-only moves (stomp, kneel, wing hover) are hand-keyed and converted.

const pick = (map) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, typeof v === 'string' ? CLIPS[v] : v]));
const HUMAN_WALK = ['walkF', 'walkB', 'walkL', 'walkR'], HUMAN_JOG = ['jogF', 'jogB', 'jogL', 'jogR'];
const ZOMBIE_WALK = ['zWalk', 'zWalkB', 'zWalkL', 'zWalkR'];

export function heroClips() {
  return { ...CLIPS, loco: locoClip({ walk: HUMAN_WALK, jog: HUMAN_JOG, sprint: 'sprint' }) };
}

export function enemyClips(type) {
  if (type === 'bone') return { ...CLIPS, ...pick({ idle: 'zIdle', dazed: 'tired', death: 'deathA' }), loco: locoClip({ walk: ZOMBIE_WALK, jog: ['zRun', 'zWalkB', 'zWalkL', 'zWalkR'] }) };
  if (type === 'harpy') { const L = legacy(); return { ...CLIPS, hover: convertClip(L.hover), idle: convertClip(L.hover), dazed: CLIPS.tired, death: CLIPS.deathB }; }
  if (type === 'cyclops') {
    const L = legacy(), c = {};
    for (const k of ['stompWind', 'stomp', 'kneel']) c[k] = convertClip(L[k]);
    return { ...CLIPS, ...c, idle: CLIPS.idleCalm, dazed: CLIPS.tired, death: CLIPS.deathB, loco: locoClip({ walk: HUMAN_WALK, jog: HUMAN_JOG, sprint: 'run' }) };
  }
  if (type === 'sentinel') return { ...CLIPS, ...pick({ idle: 'guard', dazed: 'tired', death: 'deathA' }), loco: locoClip({ walk: HUMAN_WALK }) };
  return { ...CLIPS, ...pick({ dazed: 'tired', death: 'deathA' }), loco: locoClip({ walk: HUMAN_WALK, jog: HUMAN_JOG }) };
}
