// Multi-touch HUD: floating analog stick on the left, action cluster on the right,
// camera drag anywhere else on the right half. Each finger is tracked by pointerId.

export class TouchControls {
  constructor(game, root) {
    this.game = game;
    const el = this.el = document.createElement('div');
    el.className = 'touch hidden';
    el.innerHTML = `
      <div class="stick-zone"><div class="stick-base"><div class="stick-knob"></div></div></div>
      <div class="look-zone"></div>
      <div class="actions">
        <button class="tb attack" data-a="attack" aria-label="Attack"><svg viewBox="0 0 48 48"><path d="M10 38 L30 18 L34 10 L38 14 L30 18 M14 34 L20 40 M12 32 L22 42" stroke="currentColor" stroke-width="3.5" fill="none" stroke-linecap="round"/></svg></button>
        <button class="tb heavy" data-a="heavy" aria-label="Heavy attack"><svg viewBox="0 0 48 48"><path d="M24 6 L24 34 M14 16 L24 6 L34 16 M12 40 L36 40" stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round"/></svg></button>
        <button class="tb block" data-a="block" aria-label="Block"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="15" stroke="currentColor" stroke-width="3.5" fill="none"/><circle cx="24" cy="24" r="5" fill="currentColor"/></svg></button>
        <button class="tb dodge" data-a="dodge" aria-label="Dodge"><svg viewBox="0 0 48 48"><path d="M12 30 C12 14 34 12 36 24 M30 20 L36 24 L40 17" stroke="currentColor" stroke-width="3.5" fill="none" stroke-linecap="round"/></svg></button>
        <button class="tb jump" data-a="jump" aria-label="Jump"><svg viewBox="0 0 48 48"><path d="M24 36 L24 12 M14 22 L24 12 L34 22" stroke="currentColor" stroke-width="3.5" fill="none" stroke-linecap="round"/></svg></button>
        <button class="tb special" data-a="special" aria-label="Wrath special"><svg viewBox="0 0 48 48"><path d="M24 4 L28 18 L42 18 L31 27 L35 42 L24 33 L13 42 L17 27 L6 18 L20 18 Z" fill="currentColor"/></svg></button>
        <button class="tb weapon" data-a="weaponNext" aria-label="Switch weapon"><span>⇄</span></button>
        <button class="tb lock" data-a="lock" aria-label="Lock on"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="11" stroke="currentColor" stroke-width="3.5" fill="none"/><path d="M24 5v9M24 34v9M5 24h9M34 24h9" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg></button>
        <button class="tb interact hidden" data-a="interact" aria-label="Interact"><span>✋</span></button>
      </div>`;
    root.appendChild(el);
    this.base = el.querySelector('.stick-base'); this.knob = el.querySelector('.stick-knob');
    this.stickZone = el.querySelector('.stick-zone'); this.lookZone = el.querySelector('.look-zone');
    this.stick = null; this.look = null;
    const input = game.input;

    this.stickZone.addEventListener('pointerdown', (e) => {
      if (this.stick) return;
      e.preventDefault();
      this.stickZone.setPointerCapture?.(e.pointerId);
      const r = this.stickZone.getBoundingClientRect();
      this.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY };
      this.base.style.left = (e.clientX - r.left) + 'px'; this.base.style.top = (e.clientY - r.top) + 'px';
      this.base.classList.add('active');
      input.touchPress('__move');
    });
    const moveStick = (e) => {
      if (!this.stick || e.pointerId !== this.stick.id) return;
      const R = this.radius;
      let dx = e.clientX - this.stick.ox, dy = e.clientY - this.stick.oy;
      const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const m = Math.min(l / R, 1);
      const dz = m < 0.12 ? 0 : (m - 0.12) / 0.88;
      input.touchAxis.x = l ? (dx / Math.min(l, R)) * dz : 0;
      input.touchAxis.y = l ? (-dy / Math.min(l, R)) * dz : 0;
      input.touchHeld[dz > 0.92 ? 'add' : 'delete']('sprint');
    };
    const endStick = (e) => {
      if (!this.stick || e.pointerId !== this.stick.id) return;
      this.stick = null; input.touchAxis.x = input.touchAxis.y = 0; input.touchRelease('sprint'); input.touchRelease('__move');
      this.knob.style.transform = ''; this.base.classList.remove('active');
      this.base.style.left = ''; this.base.style.top = '';
    };
    this.stickZone.addEventListener('pointermove', moveStick);
    this.stickZone.addEventListener('pointerup', endStick);
    this.stickZone.addEventListener('pointercancel', endStick);

    this.lookZone.addEventListener('pointerdown', (e) => {
      if (this.look) return;
      this.lookZone.setPointerCapture?.(e.pointerId);
      this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
      input.lastDevice = 'touch';
    });
    this.lookZone.addEventListener('pointermove', (e) => {
      if (!this.look || e.pointerId !== this.look.id) return;
      const s = 0.0055 * (game.settings.sensitivity ?? 1);
      input.addLook((e.clientX - this.look.x) * s, (e.clientY - this.look.y) * s * 0.7 * (game.settings.invertY ? -1 : 1));
      this.look.x = e.clientX; this.look.y = e.clientY;
    });
    const endLook = (e) => { if (this.look && e.pointerId === this.look.id) this.look = null; };
    this.lookZone.addEventListener('pointerup', endLook);
    this.lookZone.addEventListener('pointercancel', endLook);

    for (const b of el.querySelectorAll('.tb')) {
      const a = b.dataset.a;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); b.classList.add('down'); input.touchPress(a); game.audio.unlock(); if (navigator.vibrate && game.settings.haptics !== false) try { navigator.vibrate(8); } catch { /* ignore */ } });
      const up = () => { b.classList.remove('down'); input.touchRelease(a); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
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
  }
  /** let go of everything: a hidden element never receives the finger-up, which used to leave the stick dead */
  reset() {
    const input = this.game.input;
    this.stick = null; this.look = null;
    input.touchAxis.x = input.touchAxis.y = 0; input.touchHeld.clear();
    this.knob.style.transform = ''; this.base.classList.remove('active'); this.base.style.left = this.base.style.top = '';
    for (const b of this.el.querySelectorAll('.tb.down')) b.classList.remove('down');
  }
  layout() {
    const h = window.visualViewport?.height || innerHeight, w = window.visualViewport?.width || innerWidth;
    const s = Math.min(w, h);
    this.radius = Math.max(42, Math.min(70, s * 0.12));
    this.el.style.setProperty('--u', Math.max(0.72, Math.min(1.25, s / 430)).toFixed(3));
  }
  setSpecialReady(v) { this.el.querySelector('.special').classList.toggle('ready', v); }
  setInteract(v) { this.el.querySelector('.interact').classList.toggle('hidden', !v); }
  setWeapon(w) { this.el.querySelector('.weapon').classList.toggle('hidden', (this.game.player?.owned?.length || 1) < 2); }
}
