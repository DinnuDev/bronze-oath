import { WEAPONS, WEAPON_ORDER, UPGRADES, ABILITIES } from '../config/gameConfig.js';

// Armory rules: buying/upgrading weapons, attribute upgrades and abilities. Pure logic on save data.
export const WeaponManager = {
  list(save) {
    return WEAPON_ORDER.map((id) => {
      const w = WEAPONS[id];
      const owned = save.weapons.owned.includes(id);
      const lvl = save.weapons.levels[id] ?? 0;
      const laurels = save.laurels.length;
      return {
        ...w, owned, lvl, equipped: save.weapons.equipped === id,
        locked: !owned && w.laurels && laurels < w.laurels,
        buyCost: w.cost,
        upCost: owned && lvl < w.maxLevel ? Math.round(60 + lvl * 55 + w.cost * 0.25) : null,
        dmgNow: Math.round(w.dmg * (1 + lvl * 0.12)),
      };
    });
  },
  buy(save, id) {
    const w = WEAPONS[id];
    if (save.weapons.owned.includes(id)) return 'owned';
    if (w.laurels && save.laurels.length < w.laurels) return 'locked';
    if (save.coins < w.cost) return 'coins';
    save.coins -= w.cost;
    save.weapons.owned.push(id);
    save.weapons.levels[id] = 0;
    return 'ok';
  },
  upgrade(save, id) {
    const info = this.list(save).find((x) => x.id === id);
    if (!info.owned || info.upCost === null) return 'max';
    if (save.coins < info.upCost) return 'coins';
    save.coins -= info.upCost;
    save.weapons.levels[id] = info.lvl + 1;
    return 'ok';
  },
  equip(save, id) { if (save.weapons.owned.includes(id)) save.weapons.equipped = id; },

  stats(save) {
    return Object.entries(UPGRADES).map(([id, u]) => {
      const lvl = save.upgrades[id] ?? 0;
      return { id, ...u, lvl, cost: lvl < u.max ? u.cost(lvl) : null };
    });
  },
  buyStat(save, id) {
    const u = UPGRADES[id], lvl = save.upgrades[id] ?? 0;
    if (lvl >= u.max) return 'max';
    const c = u.cost(lvl);
    if (save.coins < c) return 'coins';
    save.coins -= c; save.upgrades[id] = lvl + 1;
    return 'ok';
  },
  abilities(save) { return Object.entries(ABILITIES).map(([id, a]) => ({ id, ...a, owned: save.abilities.includes(id) })); },
  buyAbility(save, id) {
    if (save.abilities.includes(id)) return 'owned';
    const a = ABILITIES[id];
    if (save.coins < a.cost) return 'coins';
    save.coins -= a.cost; save.abilities.push(id);
    return 'ok';
  },
};
