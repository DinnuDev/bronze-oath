import { LEVELS, ACTION_LABELS, DEFAULT_BINDINGS } from '../config/gameConfig.js';
import { PRESETS } from '../config/graphicsConfig.js';
import { WeaponManager } from '../weapons/WeaponManager.js';
import { goLandscape, ios, standalone } from '../core/Screen.js';
import { SaveManager } from '../core/SaveManager.js';

// All menu screens: title, level select, armory, settings, credits, pause, death,
// level complete, story cards, lore and confirmation dialogs. Pure DOM, styled to the setting.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const keyName = (c) => (c || '—').replace(/^Key/, '').replace(/^Digit/, '').replace('ShiftLeft', 'L-Shift').replace('ShiftRight', 'R-Shift').replace('ArrowUp', '↑').replace('ArrowDown', '↓').replace('ArrowLeft', '←').replace('ArrowRight', '→').replace('Space', 'Space');

export class UI {
  constructor(game, root) {
    this.game = game;
    this.root = root;
    this.layer = document.createElement('div');
    this.layer.className = 'ui-layer';
    root.appendChild(this.layer);
    this.stack = [];
    this.layer.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      this.game.audio.unlock();
      this.game.audio.play(b.dataset.act === 'back' ? 'uiBack' : 'ui');
      if (['start', 'continue', 'play-level', 'begin'].includes(b.dataset.act)) goLandscape();
      this.act(b.dataset.act, b.dataset);
    });
    // tap anywhere outside the tablet, or press the interact key again, to put it down
    this.layer.addEventListener('pointerdown', (e) => { if (this.current === 'lore' && !e.target.closest('.panel') && performance.now() - this.loreAt > 250) this.closeLore(); });
    window.addEventListener('keydown', (e) => {
      if (this.current !== 'lore' || e.repeat || performance.now() - this.loreAt < 250) return;
      if (['Enter', 'Space'].includes(e.code) || this.game.input.actionsFor(e.code).includes('interact')) { e.preventDefault(); e.stopPropagation(); this.closeLore(); }
    }, true);
    this.layer.addEventListener('pointerover', (e) => { if (e.target.closest?.('.btn:not([disabled])') && e.pointerType === 'mouse') this.game.audio.play('ui', { vol: 0.25 }); });
  }

  screen(name, html, { modal = false, cls = '' } = {}) {
    this.layer.innerHTML = `<section class="screen ${name} ${cls} ${modal ? 'modal' : ''}" role="dialog" aria-label="${name}">${html}</section>`;
    this.current = name;
    this.layer.classList.add('on');
    this.game.touch?.show(false);
    const first = this.layer.querySelector('.btn:not([disabled])');
    if (first && this.game.input.lastDevice !== 'touch') first.focus({ preventScroll: true });
    return this.layer.firstElementChild;
  }
  hideAll() { this.layer.innerHTML = ''; this.layer.classList.remove('on'); this.current = null; this.game.touch?.show(this.game.state === 'playing'); }
  fadeIn() {
    const f = document.createElement('div'); f.className = 'fade-in'; this.root.appendChild(f);
    const a = f.animate?.([{ opacity: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], 600); if (a) a.onfinish = () => f.remove(); setTimeout(() => f.remove(), 800);
  }
  loading(on) { document.body.classList.toggle('loading', on); }
  note(text) { this.game.hud.toast(text); }

  back() {
    const g = this.game;
    if (['settings', 'armory', 'levels', 'credits'].includes(this.current)) return this.returnTo ? this.returnTo() : this.showTitle();
    if (this.current === 'pause') return g.resume();
    if (this.current === 'lore') return this.closeLore();
  }

  act(a, d) {
    const g = this.game, save = g.save.data;
    switch (a) {
      case 'begin': return g.playOpening();
      case 'start':
        if (g.save.hasSave && (Object.keys(save.levels).length || save.progress.checkpoint || save.coins > 0)) return this.confirm('Start a new journey? Your current progress, coins and upgrades will be lost.', async () => { await g.save.reset(); g.player.hp = undefined; g.startLevel('shores'); });
        return g.startLevel('shores');
      case 'continue': {
        const p = save.progress;
        if (p.level && p.checkpoint) return g.startLevel(p.level, true);
        return this.showLevels();
      }
      case 'levels': this.returnTo = null; return this.showLevels();
      case 'play-level': return g.startLevel(d.id, false);
      case 'armory': this.returnTo = d.from === 'complete' ? () => this.showCompleteAgain() : null; return this.showArmory(d.tab || 'weapons');
      case 'settings': this.returnTo = d.from === 'pause' ? () => this.showPause() : null; return this.showSettings(d.tab || 'graphics');
      case 'credits': return this.showCredits();
      case 'back': return this.back();
      case 'resume': return g.resume();
      case 'restart': return this.confirm('Restart from the last checkpoint?', () => g.restartCheckpoint(), () => this.showPause());
      case 'retry': return g.restartCheckpoint();
      case 'menu': return g.state === 'paused' ? this.confirm('Return to the main menu? Progress since the last checkpoint is kept only for coins and laurels.', () => g.quitToMenu(), () => this.showPause()) : g.quitToMenu();
      case 'install': return this.install();
      case 'fullscreen': return this.fullscreen();
      // armory
      case 'tab-armory': return this.showArmory(d.tab);
      case 'buy-weapon': return this.armoryResult(WeaponManager.buy(save, d.id), 'weapons');
      case 'up-weapon': return this.armoryResult(WeaponManager.upgrade(save, d.id), 'weapons');
      case 'equip': WeaponManager.equip(save, d.id); g.save.save(); g.player.applyStats(save); return this.showArmory('weapons');
      case 'buy-stat': return this.armoryResult(WeaponManager.buyStat(save, d.id), 'attributes');
      case 'buy-ability': return this.armoryResult(WeaponManager.buyAbility(save, d.id), 'abilities');
      // settings
      case 'tab-settings': return this.showSettings(d.tab);
      case 'check-update': return this.checkUpdate();
      case 'edit-layout': return g.touch.startEdit(() => this.showSettings('controls'));
      case 'rebind': return this.captureKey(d.action);
      case 'reset-keys': g.input.resetBindings(); g.applySettings(); return this.showSettings('controls');
      case 'reset-save': return this.confirm('Erase all saved progress? This cannot be undone.', async () => { await g.save.reset(); g.player.hp = undefined; g.player.applyStats(g.save.data); this.showSettings('game'); }, () => this.showSettings('game'));
      case 'yes': return this.onYes?.();
      case 'no': return this.onNo ? this.onNo() : this.back();
      case 'close-lore': return this.closeLore();
      case 'skip-story': this.hideAll(); return;
    }
  }

  armoryResult(r, tab) {
    const g = this.game;
    if (r === 'ok') { g.audio.play('coin'); g.save.save(); g.player.applyStats(g.save.data); this.showArmory(tab); this.flash('Done!'); }
    else this.flash({ coins: 'Not enough drachmae', locked: 'Find more golden laurels', max: 'Already at maximum', owned: 'Already owned' }[r] || r);
  }
  flash(text) {
    const f = this.layer.querySelector('.flash');
    if (!f) return;
    f.textContent = text; f.classList.remove('show'); void f.offsetWidth; f.classList.add('show');
  }

  confirm(text, yes, no = null) {
    this.onYes = yes; this.onNo = no || (() => this.showTitle());
    this.screen('confirm', `<div class="panel narrow"><p class="lead">${esc(text)}</p><div class="row"><button class="btn" data-act="yes">Yes</button><button class="btn ghost" data-act="no">No</button></div></div>`, { modal: true });
  }

  // ---------------------------------------------------------------- title
  updated() {
    const n = document.createElement('div'); n.className = 'updated-note'; n.textContent = `Updated to version ${__VERSION__}`;
    this.root.appendChild(n); setTimeout(() => n.remove(), 5000);
  }
  async checkUpdate() {
    const u = this.game.updater, b = this.layer.querySelector('[data-act=check-update]');
    if (!u?.reg) { b.textContent = 'Not available here'; return; }
    b.textContent = 'Checking…'; u.last = 0; await u.check();
    if (u.reg.installing) { b.textContent = 'Downloading…'; const w = u.reg.installing; await new Promise((ok) => { w.addEventListener('statechange', () => w.state !== 'installing' && ok()); }); }
    if (b.isConnected) b.textContent = u.ready || u.reg.waiting ? 'Ready: installs at the main menu' : 'Up to date';
  }

  /** first screen: one tap turns on sound, full screen and landscape, then the opening film plays */
  showSplash() {
    this.game.state = 'menu'; this.game.hud.hide();
    this.screen('splash', `<h1 class="logo" data-act="begin"><span class="l1">BRONZE</span><span class="l2">OATH</span></h1><button class="tap" data-act="begin">${this.game.input.lastDevice === 'touch' ? 'Tap to begin' : 'Press Enter'}</button>`);
    const el = this.layer.firstElementChild; el.dataset.act = 'begin';
    el.querySelector('.tap').focus({ preventScroll: true });
  }

  showTitle() {
    const g = this.game, save = g.save.data;
    g.state = 'menu';
    setTimeout(() => g.updater?.tryApply(), 600);
    g.hud.hide();
    const canContinue = g.save.hasSave && (save.progress.checkpoint || Object.keys(save.levels).length);
    const installable = !!this.deferredPrompt;
    this.screen('title', `
      <div class="title-wrap">
        <h1 class="logo"><span class="l1">BRONZE</span><span class="l2">OATH</span></h1>
        <p class="tag">A warrior's last stand on the Shores of Lakon</p>
        <nav class="menu">
          ${canContinue ? '<button class="btn primary" data-act="continue">Continue</button>' : ''}
          <button class="btn ${canContinue ? '' : 'primary'}" data-act="start">New Journey</button>
          <button class="btn" data-act="levels">Level Select</button>
          <button class="btn" data-act="armory">Armory &amp; Upgrades</button>
          <button class="btn" data-act="settings">Settings</button>
          <button class="btn" data-act="credits">Credits</button>
          ${installable ? '<button class="btn ghost small" data-act="install">Install game</button>' : ''}
        </nav>
      </div>
      ${ios && !standalone() ? '<p class="ios-tip">For true full screen on iPhone and iPad: tap Share, then <b>Add to Home Screen</b>, and play from the icon.</p>' : ''}
      <div class="title-foot"><span>${save.coins} drachmae · ${save.laurels.length} laurels</span><span>v${__VERSION__} · offline ready</span></div>`, { cls: 'title-screen' });
  }

  showLevels() {
    const save = this.game.save.data;
    const cards = LEVELS.map((l, i) => {
      const rec = save.levels[l.id];
      return `<div class="level-card lv-${l.id}">
        <div class="lnum">${['I', 'II', 'III', 'IV', 'V', 'VI'][i]}</div>
        <div class="linfo"><h3>${esc(l.name)}</h3><p>${esc(l.blurb)}</p>
        ${rec?.completed ? `<p class="lrec">${rec.bestTime ? `Best ${fmtTime(rec.bestTime)} · ` : ''}Rank ${rec.bestRank || '–'}</p>` : ''}</div>
        <button class="btn small" data-act="play-level" data-id="${l.id}">${rec?.completed ? 'Replay' : 'Play'}</button>
      </div>`;
    }).join('');
    this.screen('levels', `<div class="panel wide"><header><h2>The Campaign</h2><button class="btn ghost small" data-act="back">Back</button></header><div class="level-list">${cards}</div></div>`);
  }

  showArmory(tab = 'weapons') {
    const g = this.game, save = g.save.data;
    let body = '';
    if (tab === 'weapons') {
      body = WeaponManager.list(save).map((w) => `
        <div class="item ${w.equipped ? 'equipped' : ''} ${w.locked ? 'locked' : ''}">
          <div class="item-ico w-${w.id}"></div>
          <div class="item-info"><h4>${esc(w.name)} ${w.owned && w.lvl ? `<em>+${w.lvl}</em>` : ''}</h4><p>${esc(w.desc)}</p>
            <div class="statline"><span>Damage ${w.dmgNow}</span><span>Speed ${Math.round(w.speed * 100)}</span><span>Reach ${w.range.toFixed(1)}m</span><span>Combo ${w.combo.length}</span></div></div>
          <div class="item-act">
            ${!w.owned ? (w.locked ? `<span class="req">Needs ${w.laurels} laurels</span>` : `<button class="btn small" data-act="buy-weapon" data-id="${w.id}">Buy · ${w.buyCost}</button>`)
              : `${w.equipped ? '<span class="req">Equipped</span>' : `<button class="btn small ghost" data-act="equip" data-id="${w.id}">Equip</button>`}
                 ${w.upCost !== null ? `<button class="btn small" data-act="up-weapon" data-id="${w.id}">Upgrade · ${w.upCost}</button>` : '<span class="req">Max level</span>'}`}
          </div></div>`).join('');
    } else if (tab === 'attributes') {
      body = WeaponManager.stats(save).map((s) => `
        <div class="item"><div class="item-ico s-${s.id}"></div>
          <div class="item-info"><h4>${esc(s.name)}</h4><p>${esc(s.desc)}</p><div class="pips">${Array.from({ length: s.max }, (_, i) => `<i class="${i < s.lvl ? 'on' : ''}"></i>`).join('')}</div></div>
          <div class="item-act">${s.cost !== null ? `<button class="btn small" data-act="buy-stat" data-id="${s.id}">Improve · ${s.cost}</button>` : '<span class="req">Max</span>'}</div></div>`).join('');
    } else {
      body = WeaponManager.abilities(save).map((a) => `
        <div class="item ${a.owned ? 'equipped' : ''}"><div class="item-ico a-${a.id}"></div>
          <div class="item-info"><h4>${esc(a.name)}</h4><p>${esc(a.desc)}</p></div>
          <div class="item-act">${a.owned ? '<span class="req">Learned</span>' : `<button class="btn small" data-act="buy-ability" data-id="${a.id}">Learn · ${a.cost}</button>`}</div></div>`).join('');
    }
    const tabs = [['weapons', 'Weapons'], ['attributes', 'Attributes'], ['abilities', 'Abilities']].map(([id, n]) => `<button class="tab ${tab === id ? 'on' : ''}" data-act="tab-armory" data-tab="${id}">${n}</button>`).join('');
    this.screen('armory', `<div class="panel wide"><header><h2>The Armory</h2><div class="purse"><b class="coin-ico"></b>${save.coins} <b class="laurel-ico"></b>${save.laurels.length}</div><button class="btn ghost small" data-act="back">Back</button></header>
      <div class="tabs">${tabs}</div><div class="items">${body}</div><div class="flash"></div></div>`);
  }

  showSettings(tab = 'graphics') {
    const g = this.game, s = g.settings;
    let body = '';
    const sel = (key, opts) => `<select data-set="${key}">${opts.map(([v, l]) => `<option value="${v}" ${String(s[key]) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const range = (key, min, max, step) => `<input type="range" data-set="${key}" min="${min}" max="${max}" step="${step}" value="${s[key]}"><output>${Math.round(s[key] * 100)}%</output>`;
    const check = (key) => `<label class="switch"><input type="checkbox" data-set="${key}" ${s[key] ? 'checked' : ''}><i></i></label>`;
    if (tab === 'graphics') {
      body = `
        <div class="set"><label>Quality preset</label>${sel('preset', [['auto', 'Auto (' + PRESETS[SaveManager.resolvePreset({ preset: 'auto' })].label + ')'], ['lite', 'Lite (3–4 GB phones)'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}</div>
        <div class="set"><label>Camera shake</label>${range('shake', 0, 1.5, 0.1)}</div>
        <div class="set"><label>Show frame rate</label>${check('showFps')}</div>
        <div class="set"><label>Fullscreen</label><button class="btn small ghost" data-act="fullscreen">Toggle</button></div>
        <p class="hint">Resolution adapts automatically to keep the game smooth.</p>`;
    } else if (tab === 'audio') {
      body = `
        <div class="set"><label>Master volume</label>${range('master', 0, 1, 0.05)}</div>
        <div class="set"><label>Music</label>${range('music', 0, 1, 0.05)}</div>
        <div class="set"><label>Sound effects</label>${range('sfx', 0, 1, 0.05)}</div>
        <div class="set"><label>Mute all</label>${check('muted')}</div>`;
    } else if (tab === 'controls') {
      const rows = Object.keys(DEFAULT_BINDINGS).map((a) => `<div class="set key"><label>${esc(ACTION_LABELS[a])}</label><button class="btn small ghost keycap" data-act="rebind" data-action="${a}">${esc(g.input.bindings[a].map(keyName).join(' / '))}</button></div>`).join('');
      body = `
        <div class="set"><label>Space bar</label>${sel('spaceAction', [['dodge', 'Dodge (V jumps)'], ['jump', 'Jump (V dodges)']])}</div>
        <div class="set"><label>Mouse camera (click to lock)</label>${check('mouseLook')}</div>
        <div class="set"><label>Look sensitivity</label>${range('sensitivity', 0.3, 2, 0.1)}</div>
        <div class="set"><label>Invert vertical look</label>${check('invertY')}</div>
        <div class="set"><label>Touch controls</label>${sel('touch', [['auto', 'Automatic'], ['on', 'Always on'], ['off', 'Off']])}</div>
        ${g.touch.enabled ? `<h4 class="sub">Touch buttons</h4>
        <div class="set"><label>Button size</label>${range('btnSize', 0.8, 1.3, 0.05)}</div>
        <div class="set"><label>Button opacity</label>${range('btnOpacity', 0.35, 1, 0.05)}</div>
        <div class="set"><label>Left-handed (swap sides)</label>${check('leftHanded')}</div>
        <div class="set"><label>Move the buttons</label><button class="btn small ghost" data-act="edit-layout">Edit layout</button></div>` : ''}
        <h4 class="sub">Keyboard</h4>${rows}
        <div class="row"><button class="btn small ghost" data-act="reset-keys">Reset keys</button></div>
        <p class="hint">Mouse: left button attacks, right button blocks, middle button heavy attack, wheel switches weapon. Gamepads are supported.</p>`;
    } else {
      body = `<div class="set"><label>Version ${__VERSION__}${g.updater?.ready ? ' (update ready)' : ''}</label><button class="btn small ghost" data-act="check-update">Check for updates</button></div>
        <div class="set"><label>Saved progress</label><button class="btn small danger" data-act="reset-save">Erase save</button></div>
        <p class="hint">Progress is stored on this device only. Settings: browser storage · Save: ${g.save.mode === 'idb' ? 'IndexedDB' : g.save.mode === 'ls' ? 'local storage' : 'memory only (this frame blocks storage)'}.</p>`;
    }
    const tabs = [['graphics', 'Graphics'], ['audio', 'Audio'], ['controls', 'Controls'], ['game', 'Game']].map(([id, n]) => `<button class="tab ${tab === id ? 'on' : ''}" data-act="tab-settings" data-tab="${id}">${n}</button>`).join('');
    const el = this.screen('settings', `<div class="panel wide"><header><h2>Settings</h2><button class="btn ghost small" data-act="back">Back</button></header><div class="tabs">${tabs}</div><div class="sets">${body}</div></div>`, { modal: g.state === 'paused' });
    el.querySelectorAll('[data-set]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const k = inp.dataset.set;
        let v = inp.type === 'checkbox' ? inp.checked : inp.type === 'range' ? parseFloat(inp.value) : inp.value;
        g.settings[k] = v;
        if (inp.type === 'range') inp.nextElementSibling.textContent = Math.round(v * 100) + '%';
        g.applySettings();
      });
    });
  }

  captureKey(action) {
    const btn = this.layer.querySelector(`[data-action="${action}"]`);
    btn.textContent = 'Press a key…'; btn.classList.add('capturing');
    this.game.input.capture = (code) => {
      if (code !== 'Escape') { this.game.input.rebind(action, code); this.game.applySettings(); }
      this.showSettings('controls');
    };
  }

  showCredits() {
    this.screen('credits', `<div class="panel narrow"><header><h2>Credits</h2><button class="btn ghost small" data-act="back">Back</button></header>
      <div class="credits">
        <p class="lead">Bronze Oath is an original action game inspired by classic mobile hack-and-slash adventures set in Greek myth.</p>
        <h4>Design, code, models, animation, music &amp; sound</h4><p>Armour, creatures, weapons and architecture modelled in Blender for this project. Music and sound effects are synthesised at runtime.</p>
        <h4>CC0 base assets</h4><p>Human base mesh: MakeHuman. Motion library: Quaternius. Rock scans and surface textures: Poly Haven.</p>
        <h4>Technology</h4><p>Three.js (MIT licence) · Web Audio API · Vite</p>
        <h4>Typefaces</h4><p>Cinzel by Natanael Gama and Cormorant Garamond by Christian Thalmann, both under the SIL Open Font License.</p>
      </div></div>`);
  }

  // ---------------------------------------------------------------- in-game screens
  showPause() {
    this.game.touch?.show(false);
    this.screen('pause', `<div class="panel narrow"><h2>Paused</h2><nav class="menu">
      <button class="btn primary" data-act="resume">Resume</button>
      <button class="btn" data-act="restart">Restart Checkpoint</button>
      <button class="btn" data-act="settings" data-from="pause">Settings</button>
      <button class="btn ghost" data-act="menu">Main Menu</button></nav>
      ${this.controlsCheat()}</div>`, { modal: true });
  }

  controlsCheat() {
    const b = this.game.input.bindings, k = (a) => keyName(b[a][0]);
    if (this.game.input.lastDevice === 'touch') return '<p class="hint">Left thumb moves, full tilt sprints. Drag the other side to look. Hold attack to keep swinging. Target button: tap for the next enemy, hold to let go. Slide on the javelin to choose who it hits. Move or resize buttons in Settings, under Controls.</p>';
    return `<p class="hint">${k('up')}${k('left')}${k('down')}${k('right')} move · Mouse look · LMB/${k('attack')} attack · MMB/${k('heavy')} heavy · RMB/${k('block')} block · ${k('dodge')} dodge · ${k('jump')} jump · ${k('special')} wrath · ${k('javelin')} javelin · ${k('lock')} next target · ${k('interact')} interact · ${k('sprint')} sprint</p>`;
  }

  showDeath() {
    this.screen('death', `<div class="death-wrap"><h2 class="fallen">You have fallen</h2><p class="lead">The oath is not yet broken.</p>
      <nav class="menu row"><button class="btn primary" data-act="retry">Rise Again</button><button class="btn ghost" data-act="menu">Main Menu</button></nav></div>`, { modal: true, cls: 'red' });
  }

  showComplete(st) {
    this.lastComplete = st;
    const save = this.game.save.data, cur = Math.max(0, LEVELS.findIndex((l) => l.id === this.game.level.id)), next = LEVELS[cur + 1];
    this.screen('complete', `<div class="panel narrow complete-panel">
      <div class="rank r-${st.rank}">${st.rank}</div>
      <h2>${esc(LEVELS[cur].name)}</h2>
      <div class="stats">
        <div><span>Completion time</span><b>${fmtTime(st.time)}</b></div>
        <div><span>Enemies defeated</span><b>${st.kills}</b></div>
        <div><span>Golden laurels</span><b>${st.laurels} / ${st.total}</b></div>
        <div><span>Falls</span><b>${st.deaths}</b></div>
        <div><span>Drachmae</span><b>${save.coins}</b></div>
      </div>
      <nav class="menu">
        ${next ? `<button class="btn primary" data-act="play-level" data-id="${next.id}">Next: ${esc(next.name)}</button>` : ''}
        <button class="btn" data-act="armory" data-from="complete">Armory &amp; Upgrades</button>
        <button class="btn" data-act="play-level" data-id="${LEVELS[cur].id}">Replay Level</button>
        <button class="btn ghost" data-act="menu">Main Menu</button>
      </nav></div>`, { modal: true, cls: 'gold' });
  }
  showCompleteAgain() { this.showComplete(this.lastComplete); }

  showStoryCard(level) {
    const el = this.screen('story', `<div class="story"><div class="chap">Chapter ${['I', 'II', 'III', 'IV', 'V', 'VI'][LEVELS.indexOf(level)]}</div><h2>${esc(level.name)}</h2><p>${esc(level.blurb)}</p><button class="btn ghost small" data-act="skip-story">Begin</button></div>`, { cls: 'pass' });
    this.game.touch?.show(true);
    clearTimeout(this.storyT);
    this.storyT = setTimeout(() => { if (this.current === 'story') this.hideAll(); }, 4200);
    return el;
  }

  showLore(title, text) {
    const g = this.game;
    if (g.state !== 'playing') return;
    g.state = 'paused';
    g.input.releaseAll();
    g.input.exitPointerLock(); // or the mouse stays captured and can't reach Close
    clearTimeout(this.storyT);
    this.loreAt = performance.now();
    this.screen('lore', `<div class="panel narrow lore"><h3>${esc(title)}</h3><p>${esc(text)}</p><button class="btn" data-act="close-lore">Close</button></div>`, { modal: true });
  }
  closeLore() {
    const g = this.game;
    if (this.current !== 'lore') return;
    g.state = 'playing'; // before hideAll, which decides from the state whether touch controls come back
    this.hideAll();
    g.input.releaseAll(); g.clock.getDelta();
    g.player.buffer = null; g.player.interactTarget = null; g.player.setState('loco');
    this.loreClosed = performance.now();
  }

  // ---------------------------------------------------------------- platform
  async install() {
    if (!this.deferredPrompt) return;
    this.deferredPrompt.prompt();
    try { await this.deferredPrompt.userChoice; } catch { /* dismissed */ }
    this.deferredPrompt = null;
    this.showTitle();
  }
  async fullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
        try { await screen.orientation?.lock?.('landscape'); } catch { /* not supported: the layout adapts instead */ }
      } else await document.exitFullscreen?.();
    } catch { this.flash?.('Fullscreen is not available here'); }
  }
}
