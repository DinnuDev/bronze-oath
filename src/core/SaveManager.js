import { SAVE_VERSION, DEFAULT_BINDINGS } from '../config/gameConfig.js';
import { autoPreset } from '../config/graphicsConfig.js';

// Progress lives in IndexedDB (falls back to localStorage where IDB is blocked).
// Settings live in localStorage. Save data is versioned and migrated forward.

const DB = 'bronze-oath', STORE = 'saves', KEY = 'slot1', SETTINGS_KEY = 'bronze-oath-settings';

export function defaultSave() {
  return {
    version: SAVE_VERSION,
    coins: 0,
    laurels: [],
    weapons: { owned: ['sword'], equipped: 'sword', levels: { sword: 0 } },
    upgrades: { vigor: 0, might: 0, aegis: 0, wrath: 0 },
    abilities: [],
    levels: {},
    progress: { level: null, checkpoint: null, cleared: [], collected: [] },
    stats: { kills: 0, deaths: 0, playTime: 0 },
    created: Date.now(),
  };
}

// v1 (pre-release prototype) stored {version:1, gold, items:[], done:[]}
const MIGRATIONS = {
  1: (d) => {
    const n = defaultSave();
    n.coins = d.gold || 0;
    n.weapons.owned = ['sword', ...(d.items || []).filter((w) => ['spear', 'kopis', 'helios'].includes(w))];
    for (const id of d.done || []) n.levels[id] = { completed: true, bestTime: null, bestRank: null };
    n.version = 2;
    return n;
  },
};

export function migrate(data) {
  if (!data || typeof data !== 'object') return defaultSave();
  let d = data;
  let guard = 0;
  while ((d.version || 1) < SAVE_VERSION && guard++ < 20) {
    const fn = MIGRATIONS[d.version || 1];
    if (!fn) return defaultSave();
    d = fn(d);
  }
  // fill any missing fields from defaults (forward compatible)
  const def = defaultSave();
  const fill = (t, s) => { for (const k in s) { if (t[k] === undefined) t[k] = structuredClone(s[k]); else if (s[k] && typeof s[k] === 'object' && !Array.isArray(s[k])) fill(t[k], s[k]); } };
  fill(d, def);
  return d;
}

function openDB() {
  return new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('no idb'));
    let req;
    try { req = indexedDB.open(DB, 1); } catch (e) { return rej(e); }
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

export class SaveManager {
  constructor() { this.data = defaultSave(); this.mode = 'idb'; this.mem = null; }

  async load() {
    let raw = null;
    try {
      const db = await openDB();
      raw = await new Promise((res, rej) => {
        const tx = db.transaction(STORE, 'readonly');
        const r = tx.objectStore(STORE).get(KEY);
        r.onsuccess = () => res(r.result ?? null); r.onerror = () => rej(r.error);
      });
      this.db = db;
    } catch {
      this.mode = 'ls';
      try { raw = JSON.parse(localStorage.getItem(DB + '-' + KEY) || 'null'); } catch { this.mode = 'memory'; }
    }
    this.data = raw ? migrate(raw) : defaultSave();
    this.hasSave = !!raw;
    return this.data;
  }

  async save() {
    this.data.version = SAVE_VERSION;
    this.data.updated = Date.now();
    const copy = structuredClone(this.data);
    this.hasSave = true;
    try {
      if (this.mode === 'idb' && this.db) {
        await new Promise((res, rej) => {
          const tx = this.db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).put(copy, KEY);
          tx.oncomplete = res; tx.onerror = () => rej(tx.error);
        });
      } else if (this.mode === 'ls') {
        localStorage.setItem(DB + '-' + KEY, JSON.stringify(copy));
      } else { this.mem = copy; }
    } catch (e) { console.warn('save failed', e); }
  }

  async reset() { this.data = defaultSave(); this.hasSave = false; await this.save(); this.hasSave = false; }

  static loadSettings() {
    const def = {
      preset: 'auto', master: 0.9, music: 0.6, sfx: 0.9, muted: false, sensitivity: 1, invertY: false,
      touch: 'auto', showFps: false, bindings: structuredClone(DEFAULT_BINDINGS), spaceAction: 'dodge', mouseLook: true, shake: 1, btnSize: 1, btnOpacity: 0.9, leftHanded: false, layout: {},
    };
    try { return Object.assign(def, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch { return def; }
  }
  static saveSettings(s) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* storage blocked */ } }
  static resolvePreset(s) { return s.preset === 'auto' ? autoPreset() : s.preset; }
}
