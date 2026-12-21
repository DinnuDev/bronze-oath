import * as THREE from 'three';
import { Renderer } from './Renderer.js';
import { PRESETS, PRESET_ORDER } from '../config/graphicsConfig.js';
import { AssetManager } from './AssetManager.js';
import { InputManager } from './InputManager.js';
import { AudioManager } from './AudioManager.js';
import { SaveManager } from './SaveManager.js';
import { PerformanceManager } from './PerformanceManager.js';
import { initModels } from '../characters/Models.js';
import { Player } from '../player/Player.js';
import { EnemyManager } from '../enemies/EnemyManager.js';
import { CombatSystem } from '../combat/CombatSystem.js';
import { WorldManager } from '../world/WorldManager.js';
import { LevelManager } from '../world/LevelManager.js';
import { CameraController } from '../camera/CameraController.js';
import { ParticleManager } from '../effects/ParticleManager.js';
import { VisualEffects } from '../effects/VisualEffects.js';
import { GameHUD } from '../ui/GameHUD.js';
import { Javelins } from '../combat/Javelins.js';
import { LightPool } from '../world/LightPool.js';
import { Director } from '../cinema/Director.js';
import * as scenes from '../cinema/scenes.js';
import { fastTaps } from '../ui/tap.js';
import { Companion } from '../story/Companion.js';
import { UI } from '../ui/UI.js';
import { TouchControls } from '../ui/TouchControls.js';
import { ENEMIES, BOSSES, LEVELS, HEALTH_DROPS } from '../config/gameConfig.js';

export class Game {
  constructor(canvas, uiRoot) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.state = 'boot';
    this.time = 0;
    this.hitstopT = 0;
    this.slowT = 0; this.slowScale = 1;
  }

  async init(progress) {
    this.settings = SaveManager.loadSettings();
    this.save = new SaveManager();
    await this.save.load();
    progress(0.08, 'Reading the oath…');
    this.renderer = new Renderer(this.canvas, SaveManager.resolvePreset(this.settings));
    this.renderer.onLost = () => this.onContextLost();
    this.perf = new PerformanceManager(this.renderer);
    this.perf.onStruggle = () => this.stepDownGraphics();
    this.assets = new AssetManager(this.renderer.r, this.renderer.preset);
    await this.assets.build((f, label) => progress(0.08 + f * 0.6, `Forging ${label}…`));
    initModels(this.assets);
    this.scene = new THREE.Scene();
    this.camera = new CameraController(new THREE.PerspectiveCamera(55, 1.6, 0.1, 1200), this.settings);
    this.scene.add(this.camera.cam);
    this.input = new InputManager(this.canvas, this.settings);
    this.audio = new AudioManager(this.settings);
    this.world = new WorldManager();
    this.combat = new CombatSystem(this);
    this.particles = new ParticleManager(this.scene, this.renderer.preset.particles);
    this.fx = new VisualEffects(this.scene);
    this.lights = new LightPool(this.scene, this.renderer.preset.pointLights);
    fastTaps(this.uiRoot, () => this.audio.unlock());
    this.hud = new GameHUD(this, this.uiRoot);
    this.ui = new UI(this, this.uiRoot);
    this.touch = new TouchControls(this, this.uiRoot);
    this.director = new Director(this, this.uiRoot);
    this.stage = null;
    this.enemies = new EnemyManager(this);
    progress(0.75, 'Raising the temple…');
    await nextFrame();
    this.javelins = new Javelins(this);
    this.player = new Player(this);
    this.scene.add(this.player.obj);
    this.player.applyStats(this.save.data); this.companion = new Companion(this);
    this.level = new LevelManager(this);
    await this.level.load('shores');
    this.audio.prepare('shores'); // composes in the background while the rest loads
    progress(0.92, 'Calling the tide…');
    await nextFrame();
    this.setupMenuScene();
    this.onResize();
    this.prewarm();
    progress(1, 'Ready');
    window.addEventListener('resize', () => this.onResize());
    window.visualViewport?.addEventListener('resize', () => this.onResize());
    // iOS settles its new size a moment after turning: measure again once it has
    const settle = () => { for (const t of [120, 400, 900]) setTimeout(() => this.onResize(), t); };
    window.addEventListener('orientationchange', settle); screen.orientation?.addEventListener?.('change', settle);
    document.addEventListener('fullscreenchange', settle);
    // phones report the new size late after a turn
    const turn = () => { this.onResize(); setTimeout(() => this.onResize(), 250); setTimeout(() => this.onResize(), 700); };
    window.addEventListener('orientationchange', turn); document.addEventListener('fullscreenchange', turn);
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'playing') this.pause(); });
    this.input.onAny = () => this.audio.unlock();
    window.addEventListener('pointerdown', () => this.audio.unlock(), { once: false });
    this.last = performance.now();
    this.clock = { getDelta: () => { const n = performance.now(); const d = (n - this.last) / 1000; this.last = n; return d; } };
    this.renderer.r.setAnimationLoop(() => this.frame());
    this.ui.showSplash();
    setTimeout(() => this.updater?.tryApply(), 0);
    // have every chapter's code in memory, so an update arriving mid-game can never pull it away
    import('../world/levels/chapters.js').catch(() => {});
  }

  /**
   * Draw everything the chapter can ever show once, behind the loading screen: every enemy type, effect and
   * pickup, every distant prop. Shaders compile and textures upload here instead of on the first hit.
   */
  prewarm() {
    const cam = this.camera.cam, undo = [];
    for (const [type, n] of [['raider', 6], ['bone', 7], ['sentinel', 2], ['harpy', 3]]) for (let i = 0; i < n; i++) this.enemies.spawn(type, { x: i, z: -2 }, { facing: 0 });
    const bd = this.level.bossDef; if (BOSSES[bd.kind].giant) { const t = this.enemies.spawnTitan(bd.kind, bd.pos, { arena: bd.arena }); t.update(0.016); } else this.enemies.spawn('cyclops', { x: 0, z: -8 }, { facing: 0, kind: bd.kind });
    for (const k of ['coin', 'health', 'wrath']) this.level.spawnPickup(k, { x: 0, z: 0 }, 0);
    const show = (o) => { const c = [o, o.visible, o.frustumCulled, o.layers.mask]; undo.push(c); o.visible = true; o.frustumCulled = false; o.layers.mask = 1; };
    this.scene.traverse(show);
    this.lights.update(1, cam.position);
    this.renderer.render(this.scene, cam, 0);
    for (const [o, v, f, m] of undo) { o.visible = v; o.frustumCulled = f; o.layers.mask = m; }
    for (const p of this.level.pickups) this.scene.remove(p.obj);
    this.level.pickups.length = 0;
    this.enemies.clear();
  }

  get inputEnabled() { return this.state === 'playing'; }

  /** Run fn after `seconds` of game time (pauses with the game, follows slow motion). */
  after(seconds, fn) { (this.timers ||= []).push({ t: seconds, fn }); }
  tickTimers(dt) {
    if (!this.timers?.length) return;
    for (let i = this.timers.length - 1; i >= 0; i--) { const tm = this.timers[i]; tm.t -= dt; if (tm.t <= 0) { this.timers.splice(i, 1); tm.fn(); } }
  }

  onResize() {
    this.renderer.resize();
    const aspect = this.renderer.w / this.renderer.h;
    this.camera.updateFov(aspect);
    this.particles.setScale(this.renderer.h * this.renderer.dpr);
    this.hud?.layout();
    this.touch?.layout();
  }

  /** the phone ran out of graphics memory: save, drop to a lighter preset and restart cleanly */
  onContextLost() {
    if (this.lostHandled) return; this.lostHandled = true;
    try { this.save?.save(); } catch { /* keep going */ }
    const cur = this.renderer.presetName, i = PRESET_ORDER.indexOf(cur);
    if (this.settings.preset === 'auto' || i <= 1) { try { localStorage.setItem('bronze-oath-lowmem', '1'); } catch { /* blocked */ } this.settings.preset = 'auto'; }
    else this.settings.preset = PRESET_ORDER[Math.max(0, i - 1)];
    SaveManager.saveSettings(this.settings);
    const box = document.createElement('div'); box.className = 'lost-ctx';
    box.innerHTML = '<p>This device ran out of graphics memory.</p><p>Restarting with lighter graphics…</p>';
    document.body.appendChild(box);
    setTimeout(() => location.reload(), 1800);
  }

  /** frames stay slow even at the lowest resolution: step the preset down one notch while playing */
  stepDownGraphics() {
    if (this.settings.preset !== 'auto') return false;
    const i = PRESET_ORDER.indexOf(this.renderer.presetName);
    if (i <= 0) return false;
    const next = PRESET_ORDER[i - 1];
    this.renderer.applyPreset(next); this.onResize();
    if (next === 'lite') { try { localStorage.setItem('bronze-oath-lowmem', '1'); } catch { /* blocked */ } }
    this.hud?.toast?.(`Switched to ${PRESETS[next].label} graphics for smoother play`);
    return true;
  }

  applySettings() {
    SaveManager.saveSettings(this.settings);
    this.audio.applyVolumes();
    if (this.settings.preset !== 'auto') { try { localStorage.removeItem('bronze-oath-lowmem'); } catch { /* blocked */ } }
    const p = SaveManager.resolvePreset(this.settings);
    if (p !== this.renderer.presetName) {
      this.renderer.applyPreset(p);
      this.onResize();
      this.ui.note('Some graphics changes (shadows, anti-aliasing) fully apply after restarting the game.');
    }
    this.touch.refresh();
    this.hud.setFpsVisible(this.settings.showFps);
  }

  // ------------------------------------------------------------- scene setup
  setupMenuScene() {
    const shot = this.level.menuShot;
    this.player.reset();
    this.player.pos.set(shot.center.x, 0, shot.center.z);
    this.player.facing = Math.PI * 0.85;
    this.player.obj.rotation.y = this.player.facing;
    this.camera.orbit(shot.center, shot.radius, shot.height + 0.8, 0.12);
    this.hud.hide();
    this.audio.setIntensity(0);
  }

  async startLevel(id, fromCheckpoint = false, retry = false) {
    if (this.starting) return; // a second tap on the button must not start it twice
    this.starting = true;
    try { await this.enterLevel(id, fromCheckpoint, retry); } finally { this.starting = false; this.ui.loading(false); }
  }
  async enterLevel(id, fromCheckpoint, retry) {
    this.audio.unlock();
    this.ui.hideAll();
    // coming back to life in the same chapter is instant: a short fade, no loading screen
    if (this.level.id === id) this.ui.fadeIn(); else this.ui.loading(true);
    await nextFrame();
    // a fresh start forgets the old checkpoint, which may belong to another chapter
    if (!fromCheckpoint) this.save.data.progress = { level: id, checkpoint: null, cleared: [] };
    if (this.level.id !== id) {
      try { await this.level.load(id); } catch (e) { console.warn(e); this.ui.loading(false); this.quitToMenu(); this.ui.note('This chapter has to be downloaded once. Connect and try again.'); return; }
      this.onResize(); this.prewarm();
    }
    this.audio.setTheme(id);
    this.timers = [];
    const spot = this.level.begin(fromCheckpoint);
    this.player.hp = undefined; this.player.wrath = 0;
    this.player.applyStats(this.save.data);
    this.player.reset(); this.javelins.reset();
    this.player.pos.set(spot.x, 0, spot.z);
    this.player.facing = spot.facing;
    this.player.obj.rotation.y = spot.facing;
    this.camera.follow();
    this.camera.focus = null;
    this.camera.snapBehind(spot.facing); this.camera.pitch = 0.27; this.camera.trauma = 0;
    this.slowT = 0; this.hitstopT = 0; this.renderer.flash = 0; this.stage = null;
    this.level.snapAir = true; this.level.cullT = 0; // right scenery, light and haze from the very first frame
    this.camera.smoothTarget.set(0, 0, 0);
    this.camera.curDist = this.camera.dist = this.camera.baseDist;
    this.hud.show();
    this.hud.reset(this);
    this.hud.setLaurels(this.level.collectedCount(), this.level.laurels.length);
    this.save.data.progress.level = id;
    this.ui.loading(false);
    this.state = 'playing';
    this.input.releaseAll(); this.clock.getDelta();
    this.touch.show(true); // hidden by the death and title screens
    this.audio.startMusic();
    this.audio.setIntensity(0);
    this.combatCheckT = 0;
    if (!this.warmed && navigator.serviceWorker?.controller) { this.warmed = true; setTimeout(() => this.assets.warmTitans(Object.keys(BOSSES).filter((k) => BOSSES[k].giant)), 15000); }
    if (!fromCheckpoint || !this.level.activeCheckpoint) {
      const home = false, words = this.level.def.words;
      this.hud.objective(home ? 'Fight your way to the temple court' : words.hold);
      const go = () => { this.player.pos.set(spot.x, 0, spot.z); this.player.facing = spot.facing; this.camera.snapBehind(spot.facing); Director.resume(this); };
      if (this.firstTime(home ? 'prologue' : 'prologue:' + id)) this.director.play(scenes.chapterOpening(this), go);
      else if (!retry) this.ui.showStoryCard(LEVELS.find((l) => l.id === id));
    } else this.hud.objective(this.level.def.words.hold);
  }

  restartCheckpoint() {
    this.ui.hideAll();
    this.slowT = 0; this.hitstopT = 0;
    this.startLevel(this.level.id, true, true);
  }

  quitToMenu() {
    this.ui.hideAll();
    this.state = 'menu';
    this.enemies.clear();
    this.save.save();
    this.input.exitPointerLock();
    this.camera.focus = null;
    this.hud.bossBar(null);
    this.audio.setIntensity(0);
    this.setupMenuScene();
    this.ui.showTitle();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.input.releaseAll();
    this.input.exitPointerLock();
    this.ui.showPause();
  }
  resume() { if (this.state === 'paused' && this.ui.current !== 'lore') { this.state = 'playing'; this.ui.hideAll(); this.clock.getDelta(); } }

  // ------------------------------------------------------------- feedback
  /** brief dip in speed for the biggest blows only; ordinary hits use per-character hit-lag instead */
  hitstop(t) { this.hitstopT = Math.max(this.hitstopT, Math.min(t, 0.06)); }
  slowmo(scale, dur) { this.slowScale = scale; this.slowT = Math.max(this.slowT, dur); }

  addCoins(n) {
    this.save.data.coins += n;
    this.hud.setCoins(this.save.data.coins);
  }

  onPlayerHit(enemy, res, opts) {
    if (res === 'hit' || res === 'stagger' || res === 'killed' || res === 'guardbreak') this.player.addWrath(5);
  }

  onEnemyKilled(e, execution) {
    const def = ENEMIES[e.type]; if (!def) return;
    if (this.level.stats) this.level.stats.kills++;
    this.save.data.stats.kills++;
    if (e.type === 'cyclops') return;
    const coins = Math.round(def.reward / 2 + Math.random() * def.reward / 2) + (execution ? 6 : 0);
    this.level.dropLoot(e.pos, Math.ceil(coins / 2));
    this.level.dropHealth(e.pos, e.type, execution ? 1 : 0);
    if (execution) this.hud.floatText(e.pos, 'Executed!', 'parry', e.height);
  }

  onPlayerDeath() {
    this.state = 'dead';
    this.save.data.stats.deaths++;
    if (this.level.stats) this.level.stats.deaths++;
    this.save.save();
    this.audio.setIntensity(0);
    this.input.exitPointerLock();
    this.ui.showDeath();
  }

  // ------------------------------------------------------------- cutscenes
  /** true the first time a scene comes up in this journey; afterwards it is skipped or shortened */
  firstTime(id) {
    const seen = (this.save.data.seen ||= []);
    if (seen.includes(id)) return false;
    seen.push(id); this.save.save(); return true;
  }

  playOpening() {
    this.audio.unlock(); this.audio.startMusic();
    this.level.begin(false); // the chapter's own cast are the actors
    this.director.play(scenes.opening(), () => { this.enemies.clear(); this.boss = null; this.setupMenuScene(); this.ui.showTitle(); });
  }

  checkpointScene() {
    if (this.state !== 'playing' || this.enemies.anyEngaged() || !this.firstTime('flame:' + this.level.id)) return;
    this.director.play(scenes.flame(this), () => { Director.resume(this); this.camera.snapBehind(this.player.facing = Math.PI); });
  }

  startBossIntro(boss) {
    this.hud.objective('');
    this.director.play(scenes.bossMeeting(this, !this.firstTime('boss:' + this.level.id)), () => {
      if (boss.state === 'dormant') boss.wake();
      this.audio.setIntensity(2);
      Director.resume(this);
      this.camera.focus = boss;
      this.hud.bossBar(boss);
      this.hud.objective('Defeat ' + boss.def.short);
    });
  }

  onBossDefeated(boss) {
    if (this.level.guarding && !boss.giant) { // only the guard: what he was guarding has heard
      this.hud.bossBar(null); this.camera.focus = null; this.camera.shake(0.6); this.slowmo(0.3, 1); for (const e of this.enemies.list) if (e.alive && e !== boss) e.damage(999);
      this.level.dropHealth(boss.pos, 'bossFall'); this.level.dropLoot(boss.pos, 20); this.hud.objective(''); this.hud.toast(boss.def.short + ' has fallen', 'laurel'); this.audio.setIntensity(0);
      this.after(4.5, () => { if (this.player.alive && this.state === 'playing') this.level.callGiant(); }); return;
    }
    this.hud.bossBar(null);
    this.camera.focus = null;
    this.slowmo(0.3, 1.2);
    this.camera.shake(0.6);
    this.audio.stopMusic(2);
    this.level.bossDefeated(boss);
    for (const e of this.enemies.list) if (e.alive && e !== boss) e.damage(999);
    const end = () => { this.level.freeAltar(); Director.resume(this); this.hud.toast(boss.def.short + ' has fallen', 'laurel'); this.audio.startMusic(); };
    // let the killing blow land, then cut
    this.after(0.45, () => {
      if (this.state !== 'playing' || !this.player.alive) return this.level.freeAltar();
      this.audio.play('victory');
      this.director.play(scenes.bossFall(this), end);
    });
  }

  completeLevel() {
    if (this.state !== 'playing') return;
    const s = this.level.stats, save = this.save.data;
    this.audio.play('victory');
    // rating
    const laurels = this.level.collectedCount();
    let score = 100 - Math.max(0, s.time - 420) / 6 - s.deaths * 12 + laurels * 5 + Math.min(s.kills, 30) * 0.3;
    const rank = score >= 100 ? 'S' : score >= 85 ? 'A' : score >= 65 ? 'B' : 'C';
    const prev = save.levels[this.level.id] || {};
    save.levels[this.level.id] = {
      completed: true,
      bestTime: prev.bestTime ? Math.min(prev.bestTime, s.time) : s.time,
      bestRank: !prev.bestRank || 'SABC'.indexOf(rank) < 'SABC'.indexOf(prev.bestRank) ? rank : prev.bestRank,
    };
    save.progress = { level: null, checkpoint: null, cleared: [] };
    this.addCoins(50);
    this.save.save();
    this.director.play(scenes.ending(this), () => {
      this.state = 'complete';
      if (this.player.state !== 'victory') this.player.victory();
      this.camera.orbit(this.player.pos.clone(), 5.5, 1.4, 0.25);
      this.ui.showComplete({ time: s.time, kills: s.kills, laurels, total: this.level.laurels.length, rank, deaths: s.deaths });
    }, { keepPose: true });
  }

  // ------------------------------------------------------------- loop
  frame() {
    const realDt = Math.min(this.clock.getDelta(), 0.05);
    this.perf.update(realDt);
    this.input.pollGamepad();
    if (this.input.pressed('pause')) {
      if (this.state === 'playing') this.pause();
      else if (this.state === 'paused') this.ui.back();
      else if (this.state === 'cine') this.director.skip();
    }
    let scale = 1;
    if (this.hitstopT > 0) { this.hitstopT -= realDt; scale = 0.35; }
    else if (this.slowT > 0) { this.slowT -= realDt; scale = this.slowScale; }
    const dt = this.state === 'paused' ? 0 : realDt * scale;
    this.time += dt; this.dt = dt;
    const active = this.state === 'playing' || this.state === 'cine' || this.state === 'dead' || this.state === 'complete' || this.state === 'menu';
    if (active) {
      this.tickTimers(dt);
      this.director.update(dt);
      this.player.update(dt, this.input);
      this.enemies.update(dt);
      this.javelins.update(dt);
      this.level.update(dt); this.companion.update(dt);
      this.particles.update(dt);
      this.fx.update(dt);
      this.lights.update(realDt, this.camera.cam.position);
      const md = this.player.moveDir;
      this.camera.update(this.state === 'paused' ? 0 : realDt * 1, {
        player: this.player, input: this.input, world: this.world, moving: md && md.mag > 0.3 && this.player.speed > 1 && this.player.state === 'loco', lock: this.player.lockTarget, moveYaw: Math.atan2(md?.x || 0, md?.z || 1),
      });
      this.audio.setListener(this.camera.cam.position, this.camera.yaw);
      if (this.state === 'playing') this.updateMusic(realDt);
      this.hud.update(realDt);
    }
    // bloom pulse decays back after specials
    const b = this.renderer.bloom; b.strength += (0.5 - b.strength) * Math.min(1, realDt * 3);
    this.renderer.render(this.scene, this.camera.cam, realDt);
    this.input.endFrame();
  }

  /** Deterministic fixed-step simulation (used by automated tests; not part of normal play). */
  debugStep(seconds, dt = 1 / 30) {
    for (let t = 0; t < seconds; t += dt) {
      this.time += dt; this.dt = dt;
      this.tickTimers(dt);
      this.director.update(dt);
      this.player.update(dt, this.input);
      this.enemies.update(dt);
      this.javelins.update(dt);
      this.level.update(dt); this.companion.update(dt);
      this.particles.update(dt);
      this.fx.update(dt);
      this.lights.update(dt, this.camera.cam.position);
      const md = this.player.moveDir;
      this.camera.update(dt, { player: this.player, input: this.input, world: this.world, moving: md && md.mag > 0.3 && this.player.speed > 1 && this.player.state === 'loco', lock: this.player.lockTarget, moveYaw: Math.atan2(md?.x || 0, md?.z || 1) });
      this.hud.update(dt);
      if (this.hitstopT > 0) this.hitstopT -= dt;
      if (this.slowT > 0) this.slowT -= dt;
      this.input.endFrame();
    }
  }

  /** the first time wings are overhead, say what to do about them */
  harpyHint() {
    if (!this.enemies.list.some((e) => e.alive && e.def.flying && e.state !== 'idle')) return;
    if (!this.firstTime('harpies')) return;
    const touch = this.input.lastDevice === 'touch', k = (this.input.bindings.javelin[0] || 'G').replace('Key', '');
    this.hud.hint(touch ? 'Harpies! Tap the javelin to bring them down, or hold your shield up when they dive.' : `Harpies! Press ${k} to throw a javelin, or hold your shield up when they dive.`);
  }
  /** with two or more foes about, explain how to choose between them (once) */
  targetHint() {
    if (this.hud.hintEl.classList.contains('on') || this.enemies.list.filter((e) => e.alive && !e.spawning && !['idle', 'patrol', 'dormant'].includes(e.state)).length < 2 || !this.firstTime('targets')) return;
    const k = (a) => (this.input.bindings[a][0] || '').replace('Key', '');
    this.hud.hint(this.input.lastDevice === 'touch' ? 'Tap the target button to lock on, and again for the next enemy. Slide on the javelin button to choose who it hits.' : `Press ${k('lock')} to lock on, and again for the next enemy. Hold it to let go. ${k('javelin')} throws a javelin at your target.`);
  }
  updateMusic(dt) {
    this.combatCheckT -= dt;
    if (this.combatCheckT > 0) return;
    this.combatCheckT = 0.5;
    this.harpyHint(); this.targetHint();
    if (this.boss?.alive && this.camera.focus) return this.audio.setIntensity(2);
    const engaged = this.enemies.list.some((e) => e.alive && !['idle', 'patrol', 'dormant'].includes(e.state) && Math.hypot(e.pos.x - this.player.pos.x, e.pos.z - this.player.pos.z) < 25);
    this.audio.setIntensity(engaged ? 1 : 0);
  }
}

function nextFrame() { return new Promise((r) => requestAnimationFrame(() => r())); }
