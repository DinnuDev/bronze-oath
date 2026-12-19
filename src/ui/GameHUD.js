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
      <div class="hud-world"></div>`;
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
    this.floats = [];
    for (let i = 0; i < 24; i++) { const f = document.createElement('div'); f.className = 'float'; this.world.appendChild(f); this.floats.push({ el: f, t: 0, life: 0, pos: new THREE.Vector3(), active: false }); }
    this.markers = new Map();
    this.hpShown = 1; this.bossShown = 1;
    this.setFpsVisible(game.settings.showFps);
  }

  show() { this.el.classList.remove('hidden'); }
  hide() { this.el.classList.add('hidden'); }
  layout() {}
  setFpsVisible(v) { this.fpsEl.classList.toggle('hidden', !v); }

  reset(g) {
    this.setHp(g.player.hp, g.player.maxHp, true);
    this.setWrath(g.player.wrath, 100);
    this.setCoins(g.save.data.coins);
    this.bossBar(null);
    this.toasts.innerHTML = '';
    this.prompt(null);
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
    this.game.touch?.setSpecialReady(f >= 1);
  }
  flashWrath() { this.wrBar.classList.remove('deny'); void this.wrBar.offsetWidth; this.wrBar.classList.add('deny'); }
  setCoins(n) { this.coinsEl.textContent = n; this.coinsEl.parentElement.classList.remove('pop'); void this.coinsEl.offsetWidth; this.coinsEl.parentElement.classList.add('pop'); }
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
    this.game.touch?.setInteract(!!text);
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
    m.fill.style.transform = `scaleX(${Math.max(0, e.hp / e.maxHp)})`;
    m.shownT = 3;
  }

  marker(e, kind) {
    let m = this.markers.get(e);
    if (!m) {
      const el = document.createElement('div'); el.className = 'marker';
      el.innerHTML = '<div class="mhp"><i></i></div><div class="mfin">✦</div><div class="mtel">!</div><div class="mlock"></div>';
      this.world.appendChild(el);
      m = { el, fill: el.querySelector('.mhp i'), shownT: 0, tel: 0 };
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

  floatText(pos, text, kind = 'dmg', h = 1.8) {
    const f = this.floats.find((x) => !x.active) || this.floats[0];
    f.active = true; f.t = 0; f.life = kind === 'dmg' || kind === 'burn' ? 0.8 : 1.2;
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
      f.el.style.opacity = u < 0.15 ? u / 0.15 : 1 - Math.max(0, (u - 0.6) / 0.4);
      f.el.style.transform = `translate(${o.x}px, ${o.y}px) translate(-50%,-50%) scale(${u < 0.15 ? 0.6 + u * 3 : 1})`;
    }
    for (const [e, m] of this.markers) {
      m.shownT -= dt; m.tel = Math.max(0, m.tel - dt);
      if (!e.alive || e.removed) { this.removeMarker(e); continue; }
      v.copy(e.pos); v.y += (e.height || 1.8) * (e.obj.scale.y || 1) + 0.45;
      this.project(v, o);
      const show = o.vis && (m.shownT > 0 || e.finishable || m.tel > 0 || m.lock);
      m.el.style.display = show ? '' : 'none';
      if (!show) continue;
      m.el.style.transform = `translate(${o.x}px, ${o.y}px)`;
      m.el.classList.toggle('fin', !!e.finishable);
      m.el.classList.toggle('tel', m.tel > 0);
      m.el.querySelector('.mhp').style.opacity = m.shownT > 0 ? 1 : 0;
    }
    if (g.settings.showFps) { this.fpsT = (this.fpsT || 0) - dt; if (this.fpsT <= 0) { this.fpsT = 0.5; this.fpsEl.textContent = `${Math.round(g.perf.fps)} fps · ${Math.round(g.renderer.scale * 100)}% res · ${g.renderer.presetName}`; } }
  }
}
