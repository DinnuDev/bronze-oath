// Gameplay tuning. All numbers live here so balance can be adjusted in one place.

export const SAVE_VERSION = 2;

export const PLAYER = {
  maxHp: 100,
  walkSpeed: 3.0,
  runSpeed: 5.6,
  sprintSpeed: 7.6,
  turnRate: 14,
  accel: 26,
  gravity: -20,
  jumpVel: 7.2,
  dodgeDist: 4.6,
  dodgeTime: 0.52,
  dodgeIFrames: [0.03, 0.36],
  dodgeCooldown: 0.18,
  hurtIFrames: 0.45,
  blockReduction: 0.85,
  parryWindow: 0.22,
  wrathMax: 100,
  wrathOnHit: 5,
  wrathOnHurt: 4,
  radius: 0.45,
};

// Attack clip timing (seconds at 1x speed). hit = active frames, window = when the next
// combo input is accepted, lunge = forward root motion in metres.
export const ATTACKS = {
  atk1:    { dur: 0.46, hit: [0.14, 0.26], window: [0.12, 0.42], lunge: 0.7, arcDir: 1 },
  atk2:    { dur: 0.46, hit: [0.13, 0.25], window: [0.12, 0.42], lunge: 0.7, arcDir: -1 },
  atk3:    { dur: 0.70, hit: [0.30, 0.42], window: [0, 0], lunge: 1.2, arcDir: 0, knock: 5 },
  thr1:    { dur: 0.42, hit: [0.13, 0.23], window: [0.1, 0.38], lunge: 0.9, arcDir: 0 },
  thr2:    { dur: 0.42, hit: [0.13, 0.23], window: [0.1, 0.38], lunge: 0.9, arcDir: 0 },
  sweep:   { dur: 0.74, hit: [0.26, 0.44], window: [0, 0], lunge: 0.4, arcDir: 1, knock: 6 },
  cleave1: { dur: 0.72, hit: [0.30, 0.44], window: [0.25, 0.66], lunge: 0.8, arcDir: 0, knock: 3 },
  cleave2: { dur: 0.90, hit: [0.34, 0.58], window: [0, 0], lunge: 0.6, arcDir: 1, knock: 7 },
  heavy:   { dur: 1.00, hit: [0.48, 0.62], window: [0, 0], lunge: 1.4, arcDir: 0, knock: 8, armor: [0.1, 0.62] },
  bash:    { dur: 0.48, hit: [0.12, 0.22], window: [0, 0], lunge: 1.0, arcDir: 0, knock: 4 },
  finisher:{ dur: 1.10, hit: [0.55, 0.62], window: [0, 0], lunge: 0.3, arcDir: 0 },
};

export const WEAPONS = {
  sword: {
    id: 'sword', name: 'Xiphos', desc: 'Balanced short blade. Fast three-strike combo.',
    dmg: 16, speed: 1.0, range: 2.4, arc: 150, combo: ['atk1', 'atk2', 'atk3'], mult: [1, 1.1, 1.7],
    cost: 0, trail: 0xffe1a8, maxLevel: 5,
  },
  spear: {
    id: 'spear', name: 'Dory Spear', desc: 'Long reach thrusts. Keeps enemies at bay.',
    dmg: 15, speed: 0.95, range: 3.4, arc: 70, combo: ['thr1', 'thr2', 'sweep'], mult: [1, 1, 1.6],
    cost: 140, trail: 0xbfe3ff, maxLevel: 5,
  },
  kopis: {
    id: 'kopis', name: 'Kopis Cleaver', desc: 'Heavy forward-curved blade. Slow, wide, crushing.',
    dmg: 27, speed: 0.78, range: 2.7, arc: 210, combo: ['cleave1', 'cleave2'], mult: [1, 1.9],
    cost: 240, trail: 0xff9a6a, maxLevel: 5,
  },
  helios: {
    id: 'helios', name: 'Blade of Helios', desc: 'Sun-forged. Sets foes ablaze. Needs 3 laurels.',
    dmg: 22, speed: 1.08, range: 2.7, arc: 170, combo: ['atk1', 'atk2', 'atk1', 'atk3'], mult: [1, 1.1, 1.15, 1.9],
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
    name: 'Raider', hp: 48, dmg: 11, speed: 3.3, detect: 15, range: 2.1, arc: 80, cooldown: [1.4, 2.4],
    windup: 0.55, strike: 0.32, recover: 0.6, poise: 30, mass: 1, reward: 9, block: 0.3, height: 1.8,
  },
  bone: {
    name: 'Bone Warrior', hp: 30, dmg: 9, speed: 4.3, detect: 17, range: 2.0, arc: 70, cooldown: [1.0, 1.8],
    windup: 0.42, strike: 0.28, recover: 0.5, poise: 14, mass: 0.7, reward: 6, block: 0, height: 1.8, retreats: true,
  },
  sentinel: {
    name: 'Bronze Sentinel', hp: 140, dmg: 22, speed: 2.3, detect: 13, range: 2.9, arc: 120, cooldown: [2.0, 3.0],
    windup: 0.95, strike: 0.36, recover: 0.9, poise: 90, mass: 2.4, reward: 24, guard: true, height: 2.4,
  },
  harpy: {
    name: 'Harpy', hp: 32, dmg: 10, speed: 6.5, detect: 22, range: 1.6, arc: 90, cooldown: [2.2, 3.2],
    windup: 0.7, strike: 0.55, recover: 1.3, poise: 10, mass: 0.6, reward: 8, flying: true, height: 1.5,
  },
  cyclops: {
    name: 'Argeon, the Stone-Eyed', hp: 950, dmg: 26, speed: 3.0, detect: 40, range: 5.4, arc: 160,
    cooldown: [0.8, 1.6], windup: 0.9, strike: 0.4, recover: 1.0, poise: 160, mass: 12, reward: 220, boss: true, height: 5,
  },
};

export const LEVELS = [
  { id: 'shores', name: 'Shores of Lakon', blurb: 'Black sails have reached the coast. Hold the temple road.', available: true },
  { id: 'temple', name: 'Temple of the Silent Gods', blurb: 'In development for a future update.', available: false },
  { id: 'valley', name: 'Valley of Spears', blurb: 'In development for a future update.', available: false },
  { id: 'underworld', name: 'Ash Halls Below', blurb: 'In development for a future update.', available: false },
  { id: 'labyrinth', name: 'The Bull-King\'s Maze', blurb: 'In development for a future update.', available: false },
  { id: 'olympus', name: 'Stair of the Sky', blurb: 'In development for a future update.', available: false },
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
  pause: ['Escape', 'KeyP'],
  weaponNext: ['Tab'],
  camLeft: ['ArrowLeft'],
  camRight: ['ArrowRight'],
};

export const ACTION_LABELS = {
  up: 'Move forward', down: 'Move back', left: 'Move left', right: 'Move right',
  attack: 'Attack (also left mouse)', heavy: 'Heavy attack (also middle mouse)', block: 'Block (also right mouse)',
  dodge: 'Dodge', jump: 'Jump', sprint: 'Sprint', special: 'Wrath special', interact: 'Interact',
  pause: 'Pause', weaponNext: 'Next weapon', camLeft: 'Turn camera left', camRight: 'Turn camera right',
};
