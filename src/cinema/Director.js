import * as THREE from 'three';

// Plays in-engine cutscenes: a list of camera shots with subtitles, title cards and small stage directions.
// A shot: { dur, from, to, look, lookTo, fov, text, speaker, card: [small, big, line], stage, run(game) }
// `stage` is the spot the world is lit, fogged and kept awake around (the hero by default).
export class Director {
  constructor(game, root) {
    this.game = game; this.shots = null;
    const el = this.el = document.createElement('div');
    el.className = 'cinema hidden';
    el.innerHTML = `<div class="cine-black"></div><i class="cine-bar top"></i><i class="cine-bar bot"></i>
      <div class="cine-card"><small></small><h2></h2><p></p></div>
      <div class="cine-sub" aria-live="polite"><b></b><span></span></div>
      <button class="cine-skip">Skip <kbd>Enter</kbd></button>`;
    root.appendChild(el);
    const $ = (s) => el.querySelector(s);
    this.black = $('.cine-black'); this.sub = $('.cine-sub'); this.card = $('.cine-card'); this.skipBtn = $('.cine-skip');
    this.skipBtn.addEventListener('click', () => this.skip());
    window.addEventListener('keydown', (e) => { if (this.active && e.code === 'Enter' && !e.repeat) { e.preventDefault(); this.skip(); } });
  }
  get active() { return !!this.shots; }

  /** end() puts the game back into a playable (or menu) state. It runs exactly once, skipped or not. */
  play(shots, end, { keepPose = false } = {}) {
    const g = this.game;
    if (this.active) this.finish();
    this.shots = shots; this.end = end; this.i = -1; this.t = 0; this.left = 0;
    g.state = 'cine';
    g.slowT = 0; g.hitstopT = 0;
    g.input.releaseAll(); g.input.exitPointerLock();
    if (!keepPose) { g.player.setState('cine'); g.player.vel.set(0, g.player.vel.y, 0); g.player.trailOn = false; g.player.setLock(null); }
    g.ui.hideAll(); g.hud.hide();
    this.el.classList.remove('hidden');
    this.el.classList.toggle('kb', g.input.lastDevice === 'kb');
    this.next();
  }

  next() {
    const g = this.game, s = this.shots[++this.i];
    if (!s) return this.finish();
    this.left = s.dur;
    const st = s.stage || null;
    if (st !== g.stage) { g.stage = st; g.level.snapAir = true; }
    g.level.cullT = 0; // re-evaluate distance culling at once, so nothing pops in after the cut
    g.camera.cinematic(s.from, s.to, s.look, s.dur, s.lookTo, { fov: s.fov, steady: true });
    g.camera.update(0, {});
    this.sub.classList.toggle('on', !!s.text);
    this.sub.firstChild.textContent = s.speaker || ''; this.sub.lastChild.textContent = s.text || '';
    this.sub.classList.toggle('said', !!s.speaker);
    if (s.text) this.sub.animate?.([{ opacity: 0 }, { opacity: 1 }], 350);
    this.card.classList.toggle('on', !!s.card);
    this.card.classList.toggle('side', !!s.side);
    if (s.card) { const [a, b, c] = this.card.children; a.textContent = s.card[0]; b.textContent = s.card[1]; c.textContent = s.card[2] || ''; this.card.animate?.([{ opacity: 0, transform: 'scale(1.06)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'ease-out' }); }
    if (!s.cut) this.black.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 550, easing: 'ease-out' });
    s.run?.(g);
  }

  update(dt) {
    if (!this.active) return;
    this.left -= dt;
    if (this.left <= 0) this.next();
  }

  skip() { if (this.active) { this.game.audio.play('uiBack'); this.finish(); } }

  finish() {
    const g = this.game, end = this.end;
    this.shots = null; this.end = null;
    this.el.classList.add('hidden');
    g.stage = null; g.level.snapAir = true; g.level.cullT = 0;
    g.player.cineWalk = 0;
    g.input.releaseAll();
    this.black.animate?.([{ opacity: 1 }, { opacity: 0 }], 300);
    end?.();
  }

  /** back to the hero with controls, HUD and touch buttons */
  static resume(g) {
    g.state = 'playing';
    g.player.setState('loco');
    g.camera.follow(); g.camera.smoothTarget.set(0, 0, 0); g.camera.curDist = g.camera.dist = g.camera.baseDist;
    g.hud.show(); g.ui.hideAll();
  }
}
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
