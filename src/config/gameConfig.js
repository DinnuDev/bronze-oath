// Gameplay tuning. All numbers live here so balance can be adjusted in one place.

export const SAVE_VERSION = 2;

export const PLAYER = {
  maxHp: 100,
  walkSpeed: 1.9,
  runSpeed: 4.9,
  sprintSpeed: 7.2,
  strafeSpeed: 3.2,
  guardSpeed: 2.0,
  accel: 30,          // m/s^2 when speeding up
  decel: 38,          // m/s^2 when stopping
  turnRate: 13,       // rad/s at a jog
  sprintTurnRate: 7,  // sprinting carves instead of snapping round
  gravity: -21,
  jumpVel: 7.3,
  hurtIFrames: 0.55,
  blockReduction: 0.85,
  parryWindow: 0.22,
  wrathMax: 100,
  wrathOnHit: 5,
  wrathOnHurt: 4,
  radius: 0.45,
  inputBuffer: 0.38,
  dodgeCooldown: 0.12,
};

// Evades: `clip` section played at `speed`, travel in metres, invulnerable window in real seconds.
export const DODGES = {
  roll: { clip: 'roll', from: 0.1, speed: 1.65, time: 0.62, dist: 4.6, iframes: [0.02, 0.42] },
  left: { clip: 'dodgeL', from: 0.04, speed: 1.7, time: 0.42, dist: 2.9, iframes: [0.0, 0.28] },
  right: { clip: 'dodgeR', from: 0.04, speed: 1.7, time: 0.42, dist: 2.9, iframes: [0.0, 0.28] },
  back: { clip: 'dodgeR', from: 0.04, speed: 1.7, time: 0.40, dist: 2.5, iframes: [0.0, 0.28] },
};

// Attack timing in clip seconds, measured from the animation itself (blade speed), so damage lands when
// the blade does. hit = active frames, chain = earliest follow-up, end = swing over, rec = recovery clip
// (cancelled by moving), reach = furthest the step-in will close on a target, step = advance with no target.
export const ATTACKS = {
  regA: { clip: 'regA', dur: 0.43, hit: [0.17, 0.29], chain: 0.31, rec: 'regAr', reach: 2.4, step: 0.7 },
  regB: { clip: 'regB', dur: 0.53, hit: [0.17, 0.31], chain: 0.34, rec: 'regBr', reach: 2.2, step: 0.7 },
  regC: { clip: 'regC', dur: 1.75, hit: [0.55, 0.72], chain: 0.95, free: 1.0, reach: 3.2, step: 1.4, knock: 5, finish: true },
  ligA: { clip: 'ligA', dur: 0.37, hit: [0.18, 0.32], chain: 0.30, rec: 'ligAr', reach: 2.4, step: 0.6 },
  ligB: { clip: 'ligB', dur: 0.43, hit: [0.12, 0.28], chain: 0.30, rec: 'ligBr', reach: 2.0, step: 0.5 },
  ligC: { clip: 'ligC', dur: 0.87, hit: [0.39, 0.54], chain: 0.60, rec: 'ligCr', reach: 2.4, step: 0.9 },
  ligD: { clip: 'ligD', dur: 1.45, hit: [0.13, 0.30], chain: 0.42, free: 0.6, reach: 3.0, step: 1.2, knock: 4, finish: true },
  thrust: { clip: 'ligD', dur: 1.45, hit: [0.13, 0.30], chain: 0.36, free: 0.5, reach: 2.6, step: 0.9, arc: 60 },
  sweep: { clip: 'ligB', dur: 0.43, hit: [0.12, 0.30], chain: 0.32, rec: 'ligBr', reach: 1.6, step: 0.4, arc: 200 },
  hvyA: { clip: 'hvyA', dur: 0.73, hit: [0.35, 0.53], chain: 0.58, rec: 'hvyAr', reach: 2.4, step: 0.9, knock: 3 },
  hvyB: { clip: 'hvyB', dur: 0.50, hit: [0.30, 0.43], chain: 0.44, rec: 'hvyBr', reach: 2.0, step: 0.7, knock: 3 },
  hvyC: { clip: 'hvyC', dur: 0.70, hit: [0.42, 0.60], chain: 0.62, rec: 'hvyCr', reach: 2.2, step: 0.8, knock: 6, finish: true },
  heavy: { clip: 'hvyD', dur: 2.0, from: 0.16, hit: [0.49, 0.68], chain: 1.0, free: 1.05, reach: 3.4, step: 1.5, knock: 8, armor: [0.2, 0.68], finish: true },
  bash: { clip: 'bash', dur: 0.95, hit: [0.03, 0.2], chain: 0.34, free: 0.4, reach: 2.6, step: 1.6, knock: 6 },
};

export const WEAPONS = {
  sword: {
    id: 'sword', name: 'Xiphos', desc: 'Balanced short blade. Fast three-strike combo.',
    dmg: 16, speed: 1.12, range: 2.0, arc: 150, combo: ['regA', 'regB', 'regC'], mult: [1, 1.1, 1.8],
    cost: 0, trail: 0xffe1a8, maxLevel: 5,
  },
  spear: {
    id: 'spear', name: 'Dory Spear', desc: 'Long reach thrusts. Keeps enemies at bay.',
    dmg: 15, speed: 1.05, range: 3.0, arc: 80, combo: ['thrust', 'sweep', 'ligD'], mult: [1, 1, 1.7],
    cost: 140, trail: 0xbfe3ff, maxLevel: 5,
  },
  kopis: {
    id: 'kopis', name: 'Kopis Cleaver', desc: 'Heavy forward-curved blade. Slow, wide, crushing.',
    dmg: 26, speed: 0.95, range: 2.2, arc: 200, combo: ['hvyA', 'hvyB', 'hvyC'], mult: [1, 1.2, 1.9],
    cost: 240, trail: 0xff9a6a, maxLevel: 5,
  },
  helios: {
    id: 'helios', name: 'Blade of Helios', desc: 'Sun-forged. Sets foes ablaze. Needs 3 laurels.',
    dmg: 22, speed: 1.2, range: 2.2, arc: 170, combo: ['ligA', 'ligB', 'ligC', 'ligD'], mult: [1, 1.1, 1.3, 1.9],
    cost: 360, laurels: 3, trail: 0xffb43a, burn: true, maxLevel: 5,
  },
};
export const WEAPON_ORDER = ['sword', 'spear', 'kopis', 'helios'];

export const UPGRADES = {
  vigor:  { name: 'Vigor', desc: '+20 maximum health', max: 5, cost: (l) => 60 + l * 45 },
  might:  { name: 'Might', desc: '+10% attack damage', max: 5, cost: (l) => 70 + l * 50 },
  aegis:  { name: 'Aegis', desc: '-8% damage taken, stronger guard', max: 5, cost: (l) => 70 + l * 50 },
  wrath:  { name: 'Wrath', desc: 'Special attack +25% damage, fills faster', max: 3, cost: (l) => 90 + l * 70 },
};

export const ABILITIES = {
  parry: { name: 'Perfect Guard', desc: 'Block just before a hit lands to stagger the attacker.', cost: 110 },
  bash:  { name: 'Shield Bash', desc: 'Attack while blocking to slam foes off balance.', cost: 90 },
  rush:  { name: 'Phalanx Step', desc: 'Dodge twice in a row and gain longer invulnerability.', cost: 130 },
};

export const ENEMIES = {
  raider: {
    name: 'Raider', hp: 62, dmg: 12, speed: 3.3, detect: 15, range: 2.1, arc: 80, cooldown: [0.8, 1.6],
    windup: 0.55, strike: 0.32, recover: 0.6, poise: 30, mass: 1, reward: 9, block: 0.3, height: 1.8,
    attacks: [
      { clip: 'chop', windup: 0.55, impact: 0.68, warp: [[0, 0], [0.55, 0.36], [0.68, 0.46], [1.5, 1.4]], range: 2.2, arc: 80, lunge: 1.5, mul: 1 },
      { clip: 'hvyA', windup: 0.5, impact: 0.64, warp: [[0, 0], [0.5, 0.33], [0.64, 0.47], [0.95, 0.73]], range: 2.2, arc: 150, lunge: 1.2, mul: 0.9 },
    ],
  },
  bone: {
    name: 'Bone Warrior', hp: 38, dmg: 10, speed: 4.3, detect: 17, range: 2.0, arc: 70, cooldown: [0.6, 1.3],
    windup: 0.42, strike: 0.28, recover: 0.5, poise: 14, mass: 0.7, reward: 6, block: 0, height: 1.8, retreats: true,
    attacks: [
      { clip: 'zScratch', windup: 0.44, impact: 0.55, warp: [[0, 0.1], [0.44, 0.44], [0.55, 0.55], [1.4, 1.5]], range: 2.0, arc: 90, lunge: 1.6, mul: 1 },
      { clip: 'ligD', windup: 0.5, impact: 0.6, warp: [[0, 0], [0.5, 0.11], [0.6, 0.23], [1.5, 1.3]], range: 2.1, arc: 50, lunge: 2.8, mul: 1.1, from: 3.4 },
    ],
  },
  sentinel: {
    name: 'Bronze Sentinel', hp: 190, dmg: 22, speed: 2.3, detect: 13, range: 2.9, arc: 120, cooldown: [1.2, 2.2],
    windup: 0.95, strike: 0.36, recover: 0.9, poise: 90, mass: 2.4, reward: 24, guard: true, height: 2.4,
    attacks: [
      { clip: 'hvyD', windup: 0.95, impact: 1.08, warp: [[0, 0.1], [0.95, 0.47], [1.08, 0.6], [2.3, 1.7]], range: 2.9, arc: 60, lunge: 0.9, mul: 1, slam: true },
      { clip: 'hvyC', windup: 0.8, impact: 0.93, warp: [[0, 0], [0.8, 0.38], [0.93, 0.52], [1.4, 0.7]], range: 3.1, arc: 190, lunge: 0.7, mul: 0.8 },
    ],
  },
  harpy: {
    name: 'Harpy', hp: 32, dmg: 10, speed: 6.5, detect: 22, range: 1.6, arc: 90, cooldown: [2.2, 3.2],
    windup: 0.7, strike: 0.55, recover: 1.3, poise: 10, mass: 0.6, reward: 8, flying: true, height: 1.5,
  },
  cyclops: {
    name: 'Argeon, the Stone-Eyed', hp: 1500, dmg: 26, speed: 3.0, detect: 40, range: 5.4, arc: 160,
    cooldown: [0.8, 1.6], windup: 0.9, strike: 0.4, recover: 1.0, poise: 260, mass: 12, reward: 220, boss: true, height: 5,
  },
};

// Health each enemy leaves behind: [how many, how much each]. A finisher adds one more.
export const HEALTH_DROPS = { raider: [1, 12], bone: [1, 8], harpy: [1, 10], sentinel: [2, 15], bossPhase: [3, 15], bossStagger: [1, 15], bossFall: [4, 25] };

// Chapter guardians. All fight with the Boss controller; body, weapon, pace and favourite moves differ.
export const BOSSES = {
  cyclops: { name: 'Argeon, the Stone-Eyed', short: 'Argeon', title: 'Guardian of the Temple Court', body: 'cyclops', p2: 'Argeon grows furious', p3: 'Argeon calls the dead!' },
  colossus: { name: 'The Silent Colossus', short: 'The Colossus', title: 'Keeper of the Last Door', body: 'colossus', hp: 1450, speed: 2.7, p2: 'The marble cracks', p3: 'The Colossus breaks its silence!', glow: 0x4a8cff, rage: 0x9cc4ff, smash: 1.5 },
  warlord: { name: 'Drakon, Warlord of Spears', short: 'Drakon', title: 'King of the Road', body: 'warlord', hp: 1400, speed: 3.7, pace: 1.1, p2: 'Drakon casts his shield aside', p3: 'Drakon calls his captains!', glow: 0xff6a20, rage: 0xff2010, sweep: 1.5, early: ['charge'] },
  ferryman: { name: 'Nekros, the Ferryman', short: 'Nekros', title: 'Rower of the Dead', body: 'ferryman', hp: 1350, speed: 3.3, pace: 1.12, p2: 'Nekros takes his due', p3: 'The unburied rise!', glow: 0x2cff9c, rage: 0x9cffd8, early: ['throw'] },
  bullking: { name: 'Asterion, the Bull-King', short: 'Asterion', title: 'Heart of the Maze', body: 'bullking', hp: 1650, speed: 3.4, p2: 'Asterion paws the stone', p3: 'Asterion sees red!', glow: 0xff5020, rage: 0xff1800, early: ['charge'], charge: 2 },
  herald: { name: 'Astrape, Herald of the Sky', short: 'Astrape', title: 'Bearer of the Lightning', body: 'herald', hp: 1700, speed: 3.5, pace: 1.12, p2: 'The air begins to hum', p3: 'Astrape calls her wings!', glow: 0x9cc8ff, rage: 0xffffff, early: ['throw'], smash: 1.3 },
};

export const LEVELS = [
  { id: 'shores', name: 'Shores of Lakon', blurb: 'Black sails have reached the coast. Hold the temple road.' },
  { id: 'temple', name: 'Temple of the Silent Gods', blurb: 'A moonlit house of statues, and one that still walks.' },
  { id: 'valley', name: 'Valley of Spears', blurb: 'A red canyon where harpies nest above the last war.' },
  { id: 'underworld', name: 'Ash Halls Below', blurb: 'Cross the green river. The ferryman wants paying.' },
  { id: 'labyrinth', name: 'The Bull-King\'s Maze', blurb: 'Follow the golden thread to the heart of the walls.' },
  { id: 'olympus', name: 'Stair of the Sky', blurb: 'Bridges of marble over the clouds, and lightning on the steps.' },
];

export const DEFAULT_BINDINGS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA'],
  right: ['KeyD'],
  attack: ['KeyJ'],
  heavy: ['KeyF', 'KeyK'],
  block: ['KeyL'],
  dodge: ['Space'],
  jump: ['KeyV'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  special: ['KeyQ'],
  interact: ['KeyE'],
  javelin: ['KeyG', 'KeyC'],
  lock: ['KeyT', 'KeyR'],
  pause: ['Escape', 'KeyP'],
  weaponNext: ['Tab'],
  camLeft: ['ArrowLeft'],
  camRight: ['ArrowRight'],
};

export const ACTION_LABELS = {
  up: 'Move forward', down: 'Move back', left: 'Move left', right: 'Move right',
  attack: 'Attack (also left mouse)', heavy: 'Heavy attack (also middle mouse)', block: 'Block (also right mouse)',
  dodge: 'Dodge', jump: 'Jump', sprint: 'Sprint', special: 'Wrath special', interact: 'Interact', javelin: 'Throw javelin', lock: 'Target: tap for next, hold to release',
  pause: 'Pause', weaponNext: 'Next weapon', camLeft: 'Turn camera left', camRight: 'Turn camera right',
};
