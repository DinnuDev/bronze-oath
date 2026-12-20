import { toView, view, blank } from '../core/Screen.js';

// Touch controls. The action buttons sit on two arcs swept by the right thumb around one big attack button;
// everything that is not needed right now (javelin with no target, weapon swap with one weapon, interact)
// steps back or hides. Size, opacity, handedness and every button's place can be changed in Settings.

const svg = (d, extra = '') => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${d}${extra}</svg>`;
const ICON = {
  attack: svg('<path d="M38 6 L41 9 L20 32 L15 33 L16 28 Z" fill="currentColor" fill-opacity=".25"/><path d="M11 29 L20 38 M15 33 L7 41"/><path d="M27 41 C36 38 41 31 42 22" stroke-width="2" opacity=".6"/>'),
  heavy: svg('<path d="M24 5 L27 8 V27 H21 V8 Z" fill="currentColor" fill-opacity=".25"/><path d="M15 27 H33 M24 27 V34"/><path d="M9 41 L17 38 M39 41 L31 38 M24 44 V39" stroke-width="2.6" opacity=".75"/>'),
  block: svg('<circle cx="24" cy="24" r="17" fill="currentColor" fill-opacity=".18"/><circle cx="24" cy="24" r="11" stroke-width="2"/><path d="M19 32 L24 15 L29 32"/>'),
  dodge: svg('<circle cx="31" cy="10" r="4" fill="currentColor" stroke="none"/><path d="M28 18 L19 23 L26 30 L22 41 M19 23 L12 20 M28 18 L36 24"/><path d="M5 27 H12 M4 34 H14" stroke-width="2.4" opacity=".6"/>'),
  jump: svg('<path d="M12 23 L24 11 L36 23 M12 34 L24 22 L36 34"/>'),
  special: svg('<path d="M25 4 C28 13 38 17 36 29 C35 38 29 43 24 43 C17 43 11 37 12 29 C13 24 16 23 17 17 C20 19 21 22 21 25 C25 20 26 12 25 4 Z" fill="currentColor" fill-opacity=".3"/>'),
  javelin: svg('<path d="M7 41 L35 13"/><path d="M42 6 L38 18 L30 10 Z" fill="currentColor"/><path d="M13 29 L19 35" stroke-width="2.4" opacity=".7"/>'),
  lock: svg('<circle cx="24" cy="24" r="12"/><path d="M24 5v9M24 34v9M5 24h9M34 24h9"/><circle cx="24" cy="24" r="2" fill="currentColor"/>'),
  swap: svg('<path d="M10 17 H36 L29 10 M38 31 H12 L19 38"/>'),
};
// centre of each button, in units from the bottom corner on the attacking side, and its diameter
const PLACE = { attack: [66, 66, 104], heavy: [172, 50, 68], block: [152, 124, 68], dodge: [78, 168, 68], jump: [246, 44, 56], javelin: [226, 112, 60], special: [160, 200, 64], lock: [86, 242, 56] };
const NAME = { attack: 'Attack', heavy: 'Heavy attack', block: 'Block', dodge: 'Dodge', jump: 'Jump', javelin: 'Throw javelin', special: 'Wrath', lock: 'Lock on, next target' };

/** keep following this finger; a very quick tap may already have lifted, which must not cost the press */
const grab = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { /* already up */ } };

export class TouchControls {
  constructor(game, root) {
    this.game = game;
    const el = this.el = document.createElement('div');
    el.className = 'touch hidden';
    el.innerHTML = `
      <div class="stick-zone"><div class="stick-base"><b></b><div class="stick-knob"></div></div></div>
      <div class="look-zone"></div>
      <div class="actions">${Object.keys(PLACE).map((a) => `<button class="tb ${a}" data-a="${a}" aria-label="${NAME[a]}">${a === 'special' ? '<i class="ring"></i>' : ''}${ICON[a]}${a === 'javelin' ? '<span class="pips"><i></i><i></i><i></i></span>' : ''}</button>`).join('')}</div>
      <button class="tb-pill swap hidden" data-a="weaponNext" aria-label="Switch weapon">${ICON.swap}<span></span></button>
      <button class="tb-pill interact hidden" data-a="interact"><span></span></button>
      <div class="edit-bar hidden"><span>Drag the buttons where your thumb wants them</span><button class="btn small ghost" data-e="reset">Reset</button><button class="btn small" data-e="done">Done</button></div>`;
    root.appendChild(el);
    const $ = (s) => el.querySelector(s);
    this.base = $('.stick-base'); this.knob = $('.stick-knob'); this.stickZone = $('.stick-zone'); this.lookZone = $('.look-zone'); this.pips = [...el.querySelectorAll('.pips i')]; this.javBtn = $('.javelin');
    this.stick = null; this.look = null; this.edit = null;
    const input = game.input;

    this.stickZone.addEventListener('pointerdown', (e) => {
      if (this.stick || this.edit) return;
      e.preventDefault();
      grab(this.stickZone, e);
      const p = toView(e);
      this.stick = { id: e.pointerId, ox: p.x, oy: p.y, blank: blank(e) };
      if (this.stick.blank) { this.base.classList.add('active'); input.touchPress('__move'); return; } // touchstart fills in the place
      this.base.style.left = (p.x - this.stickZone.offsetLeft) + 'px'; this.base.style.top = (p.y - this.stickZone.offsetTop) + 'px';
      this.base.classList.add('active');
      input.touchPress('__move');
    });
    const moveStick = (e) => {
      if (!this.stick || e.pointerId !== this.stick.id || blank(e)) return;
      const R = this.radius, p = toView(e);
      let dx = p.x - this.stick.ox, dy = p.y - this.stick.oy;
      const l = Math.hypot(dx, dy);
      // the base follows a thumb that slides past its edge, so direction changes stay instant
      if (l > R * 1.5) { const k = (l - R * 1.5) / l; this.stick.ox += dx * k; this.stick.oy += dy * k; this.base.style.left = (this.stick.ox - this.stickZone.offsetLeft) + 'px'; this.base.style.top = (this.stick.oy - this.stickZone.offsetTop) + 'px'; }
      if (l > R) { dx *= R / l; dy *= R / l; }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.base.style.setProperty('--a', Math.atan2(dx, -dy) + 'rad');
      const m = Math.min(l / R, 1), dz = m < 0.12 ? 0 : (m - 0.12) / 0.88, run = dz > 0.92;
      input.touchAxis.x = l ? (dx / Math.min(l, R)) * dz : 0;
      input.touchAxis.y = l ? (-dy / Math.min(l, R)) * dz : 0;
      input.touchHeld[run ? 'add' : 'delete']('sprint'); this.base.classList.toggle('run', run);
    };
    const endStick = (e) => {
      if (!this.stick || e.pointerId !== this.stick.id) return;
      this.stick = null; input.touchAxis.x = input.touchAxis.y = 0; input.touchRelease('sprint'); input.touchRelease('__move');
      this.knob.style.transform = ''; this.base.classList.remove('active', 'run');
      this.base.style.left = ''; this.base.style.top = '';
    };
    this.stickZone.addEventListener('pointermove', moveStick);
    this.stickZone.addEventListener('touchstart', (e) => {
      if (!this.stick?.blank) return;
      const p = toView(e.targetTouches[0]); this.stick.ox = p.x; this.stick.oy = p.y;
      this.base.style.left = (p.x - this.stickZone.offsetLeft) + 'px'; this.base.style.top = (p.y - this.stickZone.offsetTop) + 'px';
    }, { passive: true });
    this.stickZone.addEventListener('touchmove', (e) => { const t = e.targetTouches[0]; if (this.stick?.blank && t) moveStick({ pointerId: this.stick.id, clientX: t.clientX, clientY: t.clientY }); }, { passive: true });
    this.stickZone.addEventListener('pointerup', endStick);
    this.stickZone.addEventListener('pointercancel', endStick);

    this.lookZone.addEventListener('pointerdown', (e) => {
      if (this.look || this.edit) return;
      grab(this.lookZone, e);
      this.look = { id: e.pointerId, ...toView(e), blank: blank(e) };
      input.lastDevice = 'touch';
    });
    const moveLook = (e) => {
      if (!this.look || e.pointerId !== this.look.id || blank(e)) return;
      const p = toView(e), s = 0.0055 * (game.settings.sensitivity ?? 1);
      input.addLook((p.x - this.look.x) * s, (p.y - this.look.y) * s * 0.7 * (game.settings.invertY ? -1 : 1));
      this.look.x = p.x; this.look.y = p.y;
    };
    this.lookZone.addEventListener('pointermove', moveLook);
    this.lookZone.addEventListener('touchstart', (e) => { if (this.look?.blank) Object.assign(this.look, toView(e.targetTouches[0])); }, { passive: true });
    this.lookZone.addEventListener('touchmove', (e) => { const t = e.targetTouches[0]; if (this.look?.blank && t) moveLook({ pointerId: this.look.id, clientX: t.clientX, clientY: t.clientY }); }, { passive: true });
    const endLook = (e) => { if (this.look && e.pointerId === this.look.id) this.look = null; };
    this.lookZone.addEventListener('pointerup', endLook);
    this.lookZone.addEventListener('pointercancel', endLook);

    for (const b of el.querySelectorAll('[data-a]')) {
      const a = b.dataset.a; let drag = null, aim = null;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); grab(b, e); b.classList.add('down');
        if (this.edit) { const p = toView(e), o = this.edit[a] || [0, 0]; if (PLACE[a]) drag = { x: p.x, y: p.y, o: [...o] }; return; }
        game.audio.unlock();
        // javelin: a tap throws at the marked enemy; sliding sideways first changes who is marked, letting go throws
        if (a === 'javelin') { aim = { x: toView(e).x }; game.javelins.aiming = true; b.classList.add('aiming'); return; }
        input.touchPress(a);
        if (navigator.vibrate && game.settings.haptics !== false) try { navigator.vibrate(8); } catch { /* ignore */ }
      });
      b.addEventListener('pointermove', (e) => {
        if (aim) { const x = toView(e).x, d = x - aim.x; if (Math.abs(d) > 30 * this.u) { aim.x = x; game.javelins.cycle(Math.sign(d)); if (navigator.vibrate && game.settings.haptics !== false) try { navigator.vibrate(5); } catch { /* ignore */ } } return; }
        if (!drag) return;
        const p = toView(e), u = this.u, side = game.settings.leftHanded ? 1 : -1;
        this.edit[a] = [drag.o[0] + side * (p.x - drag.x) / u, drag.o[1] - (p.y - drag.y) / u]; this.layout();
      });
      const up = (e) => {
        b.classList.remove('down');
        if (aim) { aim = null; game.javelins.aiming = false; b.classList.remove('aiming'); if (e.type === 'pointerup' && game.state === 'playing') { input.touchPress(a); input.touchRelease(a); } return; }
        if (drag) { drag = null; return; } input.touchRelease(a); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    $('[data-e=reset]').addEventListener('click', () => { this.edit = {}; this.layout(); });
    $('[data-e=done]').addEventListener('click', () => this.endEdit());
    window.addEventListener('touchstart', () => { if (game.settings.touch === 'auto' && !this.seenTouch) { this.seenTouch = true; this.refresh(); } }, { passive: true, once: true });
    this.refresh();
  }

  get enabled() {
    const s = this.game.settings.touch;
    return s === 'on' || (s === 'auto' && (this.seenTouch || matchMedia('(pointer: coarse)').matches));
  }
  refresh() { this.el.dataset.enabled = this.enabled ? '1' : '0'; this.layout(); }
  show(v) {
    const on = v && this.enabled;
    if (!on) this.reset();
    this.el.classList.toggle('hidden', !on);
    document.getElementById('app').classList.toggle('touching', on);
  }

  /** place the buttons by hand, over whatever screen is open */
  startEdit(done) {
    this.edit = { ...(this.game.settings.layout || {}) }; this.editDone = done;
    this.el.dataset.enabled = '1'; this.el.classList.remove('hidden'); this.el.classList.add('editing');
    this.el.querySelector('.edit-bar').classList.remove('hidden'); this.layout();
  }
  endEdit() {
    this.game.settings.layout = this.edit; this.edit = null;
    this.el.classList.remove('editing'); this.el.classList.add('hidden'); this.el.querySelector('.edit-bar').classList.add('hidden');
    this.game.applySettings(); this.editDone?.();
  }

  /** let go of everything: a hidden element never receives the finger-up, which used to leave the stick dead */
  reset() {
    const input = this.game.input;
    this.stick = null; this.look = null;
    input.touchAxis.x = input.touchAxis.y = 0; input.touchHeld.clear();
    this.knob.style.transform = ''; this.base.classList.remove('active', 'run'); this.base.style.left = this.base.style.top = '';
    for (const b of this.el.querySelectorAll('.down')) b.classList.remove('down');
  }
  layout() {
    const S = this.game.settings, s = Math.min(view.w, view.h), moved = this.edit || S.layout || {};
    const u = this.u = Math.max(0.72, Math.min(1.25, s / 430)) * (S.btnSize ?? 1), left = !!S.leftHanded;
    this.radius = Math.max(42, Math.min(70, s * 0.12));
    this.el.classList.toggle('lefty', left);
    document.getElementById('app').classList.toggle('lefty', left);
    this.el.style.setProperty('--u', u.toFixed(3)); this.el.style.setProperty('--op', S.btnOpacity ?? 0.9);
    for (const a in PLACE) {
      const b = this.el.querySelector('.tb.' + a), [x, y, d] = PLACE[a], o = moved[a] || [0, 0], r = d / 2 * u;
      // never let a button leave the screen, whatever was dragged on another device
      const px = Math.max(r, Math.min(view.w - r - 8, (x + o[0]) * u)), py = Math.max(r, Math.min(view.h - r - 4, (y + o[1]) * u));
      b.style.width = b.style.height = d * u + 'px'; b.style[left ? 'left' : 'right'] = px - r + 'px'; b.style[left ? 'right' : 'left'] = 'auto'; b.style.bottom = py - r + 'px';
    }
  }
  setWrath(f) { const b = this.el.querySelector('.special'); b.style.setProperty('--f', f); b.classList.toggle('ready', f >= 1); }
  setJavelins(n, frac, hot) {
    const b = this.javBtn;
    if (n !== this.jn) { this.jn = n; this.pips.forEach((p, i) => p.classList.toggle('on', i < n)); b.classList.toggle('empty', !n); }
    if (hot !== this.jh) { this.jh = hot; b.classList.toggle('hot', hot); }
  }
  setInteract(text) { const b = this.el.querySelector('.interact'); b.classList.toggle('hidden', !text); if (text) b.firstElementChild.textContent = text; }
  setWeapon(w) { const b = this.el.querySelector('.swap'); b.classList.toggle('hidden', (this.game.player?.owned?.length || 1) < 2); b.lastElementChild.textContent = w.name; }
}
