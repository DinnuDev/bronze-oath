import * as THREE from 'three';

// In-game HUD: health/wrath bars, coins, laurels, weapon, boss bar, objectives, toasts,
// floating damage numbers and world-anchored markers (pooled DOM nodes).
const v = new THREE.Vector3();

const HELM_SVG = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M14 38 C14 18 22 10 32 10 C42 10 50 18 50 38 L50 52 L41 54 L39 36 L25 36 L23 54 L14 52 Z" fill="#e0a95a" stroke="#5a2a10" stroke-width="2"/><path d="M20 30 L30 30 L30 34 L21 34 Z M34 30 L44 30 L43 34 L34 34 Z M30 34 L34 34 L34 54 L30 54 Z" fill="#2a120a"/><path d="M8 26 C10 6 54 6 56 26 C48 14 16 14 8 26 Z" fill="#b8231a"/></svg>`;

export class GameHUD {
  constructor(game, root) {
    this.game = game;
    const el = this.el = document.createElement('div');
    el.className = 'hud hidden';
    el.innerHTML = `
      <div class="hud-tl">
        <div class="medallion">${HELM_SVG}</div>
        <div class="bars">
          <div class="bar hp"><i class="lag"></i><i class="fill"></i><span class="val"></span></div>
          <div class="bar wrath"><i class="fill"></i><span class="lbl">Wrath</span></div>
        </div>
      </div>
      <div class="hud-tr">
        <div class="counter coins"><b class="coin-ico"></b><span>0</span></div>
        <div class="counter laurels"><b class="laurel-ico"></b><span>0/3</span></div>
        <button class="icon-btn pause-btn" aria-label="Pause"><i></i><i></i></button>
      </div>
      <div class="hud-objective"></div>
      <div class="hud-zone"></div>
      <div class="hud-weapon"><span class="w-name"></span><span class="w-lvl"></span></div>
      <div class="hud-boss hidden"><div class="boss-name"></div><div class="bar boss"><i class="lag"></i><i class="fill"></i><i class="mark" style="left:60%"></i><i class="mark" style="left:30%"></i></div></div>
      <div class="hud-bosstitle hidden"><div class="t1"></div><div class="t2"></div></div>
      <div class="hud-prompt hidden"><kbd>E</kbd><span></span></div>
      <div class="hud-toasts"></div>
      <div class="hud-fps hidden"></div>
      <div class="hud-world"></div>
      <div class="hud-combo"><b></b><span>hits</span><small></small></div>
      <div class="hud-jav"><i></i><i></i><i></i><kbd>G</kbd></div><div class="hud-say"><b></b><span></span></div><div class="hud-hint"></div><div class="hud-hurt"></div><div class="hud-from"><i></i></div>`;
    root.appendChild(el);
    const $ = (s) => el.querySelector(s);
    this.hpFill = $('.bar.hp .fill'); this.hpLag = $('.bar.hp .lag'); this.hpVal = $('.bar.hp .val');
    this.wrFill = $('.bar.wrath .fill'); this.wrBar = $('.bar.wrath');
    this.coinsEl = $('.coins span'); this.laurelEl = $('.laurels span');
    this.objEl = $('.hud-objective'); this.zoneEl = $('.hud-zone');
    this.wName = $('.w-name'); this.wLvl = $('.w-lvl');
    this.bossEl = $('.hud-boss'); this.bossName = $('.boss-name'); this.bossFill = $('.bar.boss .fill'); this.bossLag = $('.bar.boss .lag');
    this.bossTitleEl = $('.hud-bosstitle');
    this.promptEl = $('.hud-prompt'); this.promptText = $('.hud-prompt span');
    this.toasts = $('.hud-toasts'); this.fpsEl = $('.hud-fps'); this.world = $('.hud-world');
    $('.pause-btn').addEventListener('click', () => { game.audio.play('ui'); game.pause(); });
    this.comboEl = $('.hud-combo'); this.comboN = $('.hud-combo b'); this.comboDmg = $('.hud-combo small'); this.hurtEl = $('.hud-hurt'); this.fromEl = $('.hud-from');
    this.javEl = $('.hud-jav'); this.javPips = [...el.querySelectorAll('.hud-jav i')]; this.hintEl = $('.hud-hint');
    this.hits = 0; this.hitDmg = 0; this.hitT = 0;
    this.floats = [];
    for (let i = 0; i < 24; i++) { const f = document.createElement('div'); f.className = 'float'; this.world.appendChild(f); this.floats.push({ el: f, t: 0, life: 0, pos: new THREE.Vector3(), active: false }); }
    this.markers = new Map();
    this.hpShown = 1; this.bossShown = 1;
    this.setFpsVisible(game.settings.showFps);
  }

  show() { this.el.classList.remove('hidden'); }
  hide() { this.el.classList.add('hidden'); this.zoneEl.classList.remove('show'); }
  layout() {}
  setFpsVisible(v) { this.fpsEl.classList.toggle('hidden', !v); }

  reset(g) {
    this.setHp(g.player.hp, g.player.maxHp, true);
    this.setWrath(g.player.wrath, 100);
    this.setCoins(g.save.data.coins);
    this.bossBar(null);
    this.toasts.innerHTML = '';
    this.prompt(null);
    clearTimeout(this.hintT); this.hintEl.classList.remove('on'); clearTimeout(this.sayT); this.sayEl?.classList.remove('on'); this.zoneEl.classList.remove('show');
    this.hits = this.hitDmg = this.hitT = 0; this.comboEl.classList.remove('on');
    for (const f of this.floats) { f.active = false; f.el.style.opacity = 0; }
    for (const [e] of this.markers) this.removeMarker(e);
  }

  setHp(hp, max, instant = false) {
    const f = Math.max(0, hp) / max;
    this.hpFill.style.transform = `scaleX(${f})`;
    if (instant) this.hpLag.style.transform = `scaleX(${f})`;
    this.hpTarget = f;
    this.hpVal.textContent = `${Math.max(0, Math.ceil(hp))} / ${max}`;
    this.el.classList.toggle('low-hp', f < 0.3 && f > 0);
  }
  setWrath(w, max) {
    const f = w / max;
    this.wrFill.style.transform = `scaleX(${f})`;
    this.wrBar.classList.toggle('full', f >= 1);
    this.game.touch?.setWrath(f);
  }
  flashWrath() { this.wrBar.classList.remove('deny'); void this.wrBar.offsetWidth; this.wrBar.classList.add('deny'); }
  setCoins(n) { this.coinsEl.textContent = n; this.coinsEl.parentElement.animate?.([{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], 180); }
  setLaurels(n, t) { this.laurelEl.textContent = `${n}/${t}`; }
  setWeapon(w, lvl) { this.wName.textContent = w.name; this.wLvl.textContent = lvl ? `+${lvl}` : ''; this.game.touch?.setWeapon(w); }

  objective(text) { this.objEl.textContent = text || ''; this.objEl.classList.toggle('hidden', !text); }
  zoneTitle(name) {
    this.zoneEl.textContent = name;
    this.zoneEl.classList.remove('show'); void this.zoneEl.offsetWidth; this.zoneEl.classList.add('show');
  }
  prompt(text) {
    if (text === this.lastPrompt) return;
    this.lastPrompt = text;
    this.promptEl.classList.toggle('hidden', !text);
    if (text) this.promptText.textContent = text;
    this.promptEl.querySelector('kbd').textContent = this.game.input.lastDevice === 'touch' ? '✋' : (this.game.input.bindings.interact[0] || 'E').replace('Key', '');
    this.game.touch?.setInteract(text);
  }

  toast(text, kind = '') {
    const t = document.createElement('div');
    t.className = 'toast ' + kind; t.textContent = text;
    this.toasts.appendChild(t);
    while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
    setTimeout(() => t.classList.add('out'), 2600);
    setTimeout(() => t.remove(), 3200);
  }

  bossBar(boss) {
    this.boss = boss;
    this.bossEl.classList.toggle('hidden', !boss);
    if (boss) { this.bossName.textContent = boss.def.name; this.bossShown = 1; }
  }
  bossTitle(name, sub) {
    const b = this.bossTitleEl;
    b.querySelector('.t1').textContent = name; b.querySelector('.t2').textContent = sub;
    b.classList.remove('hidden', 'show'); void b.offsetWidth; b.classList.add('show');
    setTimeout(() => b.classList.add('hidden'), 3000);
  }

  enemyHealth(e) {
    if (e === this.boss) return;
    if (!e.alive) return this.removeMarker(e);
    const m = this.marker(e, 'hp');
    m.shownT = 3;
  }

  marker(e, kind) {
    let m = this.markers.get(e);
    if (!m) {
      const el = document.createElement('div'); el.className = 'marker';
      el.innerHTML = '<div class="mhp"><div class="mname"></div><div class="mbar"><i class="mlag"></i><i class="mfill"></i></div></div><div class="mfin">✦</div><div class="mtel">!</div><div class="mlock"></div><div class="mjav"></div>';
      this.world.appendChild(el);
      m = { el, hpEl: el.querySelector('.mhp'), fill: el.querySelector('.mfill'), lagEl: el.querySelector('.mlag'), lag: e.hp / e.maxHp, hp: -1, shownT: 0, tel: 0 };
      el.querySelector('.mname').textContent = e.def.name;
      this.markers.set(e, m);
    }
    if (kind === 'finish') m.el.classList.add('finish');
    if (kind === 'lock') { m.lock = true; m.el.classList.add('lock'); }
    return m;
  }
  unlock(e) { const m = this.markers.get(e); if (m) { m.lock = false; m.el.classList.remove('lock'); } }
  telegraph(e, kind) {
    const m = this.marker(e, 'tel');
    m.tel = kind === 'heavy' ? 0.9 : 0.6;
    m.el.classList.toggle('heavy', kind === 'heavy');
  }
  removeMarker(e) { const m = this.markers.get(e); if (m) { m.el.remove(); this.markers.delete(e); } }

  setJavelins(n, max, frac, hot = false) {
    const key = n * 10 + (hot ? 1 : 0);
    this.game.touch?.setJavelins(n, frac, hot);
    if (key === this.javKey) return;
    this.javKey = key; this.javPips.forEach((p, i) => p.classList.toggle('on', i < n)); this.javEl.classList.toggle('hot', hot);
    this.javEl.lastElementChild.textContent = (this.game.input.bindings.javelin?.[0] || 'G').replace('Key', '');
  }
  /** someone speaks while the game goes on */
  say(who, text, sec) { const e = this.sayEl ||= this.el.querySelector('.hud-say'); e.firstChild.textContent = who; e.lastChild.textContent = text; e.classList.add('on'); clearTimeout(this.sayT); this.sayT = setTimeout(() => e.classList.remove('on'), sec * 1000); }
  denyJavelin() { this.javEl.classList.remove('deny'); void this.javEl.offsetWidth; this.javEl.classList.add('deny'); this.game.audio.play('uiBack'); }
  hint(text) { this.hintEl.textContent = text; this.hintEl.classList.add('on'); clearTimeout(this.hintT); this.hintT = setTimeout(() => this.hintEl.classList.remove('on'), 7000); }
  /** one blow landed on an enemy */
  combo(dmg) {
    this.hits++; this.hitDmg += dmg; this.hitT = 2.6;
    if (this.hits < 2) return;
    this.comboN.textContent = this.hits; this.comboDmg.textContent = `${Math.round(this.hitDmg)} damage`;
    this.comboEl.classList.add('on');
    this.comboN.animate?.([{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 180, easing: 'ease-out' });
  }
  /** the hero was struck: dir points from the attacker to him */
  hurt(dir, dmg) {
    const y = this.game.camera.yaw, x = -dir.x, z = -dir.z;
    const a = Math.atan2(x * Math.cos(y) - z * Math.sin(y), -x * Math.sin(y) - z * Math.cos(y));
    this.fromEl.style.transform = `rotate(${a}rad)`;
    this.fromEl.animate?.([{ opacity: 0.95 }, { opacity: 0 }], 900);
    this.hurtEl.animate?.([{ opacity: Math.min(1, 0.45 + dmg / 40) }, { opacity: 0 }], 550);
    this.hits = this.hitDmg = this.hitT = 0; this.comboEl.classList.remove('on');
  }

  floatText(pos, text, kind = 'dmg', h = 1.8) {
    const f = this.floats.find((x) => !x.active) || this.floats[0];
    f.active = true; f.t = 0; f.vx = (Math.random() - 0.5) * 46; f.life = kind === 'dmg' || kind === 'burn' ? 0.8 : 1.2;
    f.pos.set(pos.x + (Math.random() - 0.5) * 0.5, (pos.y || 0) + h + 0.2, pos.z + (Math.random() - 0.5) * 0.5);
    f.el.className = 'float ' + kind; f.el.textContent = text;
  }

  project(p, out) {
    v.copy(p).project(this.game.camera.cam);
    const r = this.game.renderer;
    out.x = (v.x * 0.5 + 0.5) * r.w; out.y = (-v.y * 0.5 + 0.5) * r.h; out.vis = v.z < 1 && v.z > -1;
    return out;
  }

  update(dt) {
    const g = this.game, o = {};
    // lagging hp
    this.hpShown += ((this.hpTarget ?? 1) - this.hpShown) * Math.min(1, dt * 2.5);
    this.hpLag.style.transform = `scaleX(${this.hpShown})`;
    if (this.boss) {
      const f = Math.max(0, this.boss.hp / this.boss.maxHp);
      this.bossFill.style.transform = `scaleX(${f})`;
      this.bossShown += (f - this.bossShown) * Math.min(1, dt * 2);
      this.bossLag.style.transform = `scaleX(${this.bossShown})`;
    }
    for (const f of this.floats) {
      if (!f.active) continue;
      f.t += dt;
      const u = f.t / f.life;
      if (u >= 1) { f.active = false; f.el.style.opacity = 0; continue; }
      f.pos.y += dt * 0.9;
      this.project(f.pos, o);
      if (!o.vis) { f.el.style.opacity = 0; continue; }
      f.el.style.opacity = 1 - Math.max(0, (u - 0.6) / 0.4);
      f.el.style.transform = `translate(${o.x + f.vx * u}px, ${Math.max(o.y, 70)}px) translate(-50%,-50%) scale(${u < 0.2 ? 1.7 - u * 3.5 : 1})`;
    }
    if (this.hitT > 0 && (this.hitT -= dt) <= 0) { this.hits = this.hitDmg = 0; this.comboEl.classList.remove('on'); }
    // everyone close by, or already fighting, carries a health bar
    const pp = g.player.pos, cp = g.camera.cam.position;
    for (const e of g.enemies.list) {
      if (!e.alive || e.def.boss || e.type === 'cyclops' || e.executing) continue;
      const d = Math.hypot(e.pos.x - pp.x, e.pos.z - pp.z);
      if (g.javelins.target === e) this.marker(e, 'hp');
      if (d < (['idle', 'patrol', 'dormant'].includes(e.state) ? 13 : 22)) { const m = this.marker(e, 'hp'); m.shownT = Math.max(m.shownT, 0.2); }
    }
    for (const [e, m] of this.markers) {
      m.shownT -= dt; m.tel = Math.max(0, m.tel - dt);
      if (!e.alive || e.removed) { this.removeMarker(e); continue; }
      v.copy(e.pos); v.y += (e.height || 1.8) * (e.obj.scale.y || 1) + 0.45;
      this.project(v, o);
      const show = o.vis && (m.shownT > 0 || e.finishable || m.tel > 0 || m.lock || g.javelins.target === e);
      const locked = g.player.lockTarget === e; if (locked !== !!m.lock) { m.lock = locked; m.el.classList.toggle('lock', locked); }
      m.el.style.display = show ? '' : 'none';
      if (!show) continue;
      const hp = Math.max(0, e.hp / e.maxHp);
      if (hp !== m.hp) { m.hp = hp; m.fill.style.transform = `scaleX(${hp})`; }
      if (m.lag > hp) { m.lag = Math.max(hp, m.lag - dt * Math.max(0.35, (m.lag - hp) * 2.5)); m.lagEl.style.transform = `scaleX(${m.lag})`; }
      const k = Math.max(0.72, Math.min(1.1, 8 / Math.hypot(e.pos.x - cp.x, e.pos.z - cp.z)));
      m.el.style.transform = `translate(${o.x}px, ${Math.max(o.y, 46)}px) scale(${k.toFixed(3)})`; // high flyers stay marked at the top edge
      m.el.classList.toggle('fin', !!e.finishable);
      const jav = g.javelins.target !== e ? 0 : (e.def.flying && e.pos.y > 1.2) || g.javelins.aiming ? 2 : 1; if (jav !== (m.jav || 0)) { m.jav = jav; m.el.classList.toggle('jav', jav > 0); m.el.classList.toggle('hot', jav > 1); }
      m.el.classList.toggle('tel', m.tel > 0);
      m.hpEl.style.opacity = m.shownT > 0 ? 1 : 0;
    }
    if (g.settings.showFps) { this.fpsT = (this.fpsT || 0) - dt; if (this.fpsT <= 0) { this.fpsT = 0.5; this.fpsEl.textContent = `${Math.round(g.perf.fps)} fps · ${Math.round(g.renderer.scale * 100)}% res · ${g.renderer.presetName}`; } }
  }
}
