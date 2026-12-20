import { DEFAULT_BINDINGS } from '../config/gameConfig.js';

// Unified input: keyboard (remappable), mouse (+pointer lock), gamepad, and the touch HUD.
// Gameplay reads actions, never raw keys.
export class InputManager {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;
    this.bindings = structuredClone(settings.bindings || DEFAULT_BINDINGS);
    for (const k in DEFAULT_BINDINGS) if (!this.bindings[k]) this.bindings[k] = DEFAULT_BINDINGS[k].slice();
    this.keys = new Set();
    this.held = new Set();
    this.pressedSet = new Set();
    this.touchHeld = new Set();
    this.touchAxis = { x: 0, y: 0 };
    this.look = { dx: 0, dy: 0 };
    this.mouseButtons = new Set();
    this.enabled = true;
    this.lastDevice = matchMedia('(pointer: coarse)').matches ? 'touch' : 'kb';
    this.capture = null; // remap capture callback
    this.listeners = [];
    this.onAny = null;

    const on = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); this.listeners.push([t, ev, fn, opt]); };
    on(window, 'keydown', (e) => {
      if (this.capture) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
      if (e.repeat) { if (this.isGameKey(e.code)) e.preventDefault(); return; }
      this.lastDevice = 'kb';
      this.keys.add(e.code);
      for (const a of this.actionsFor(e.code)) { if (!this.held.has(a)) this.pressedSet.add(a); this.held.add(a); }
      if (this.isGameKey(e.code)) e.preventDefault();
      this.onAny?.();
    });
    on(window, 'keyup', (e) => {
      this.keys.delete(e.code);
      for (const a of this.actionsFor(e.code)) if (!this.anyKeyFor(a)) this.held.delete(a);
    });
    on(window, 'blur', () => { this.keys.clear(); this.held.clear(); this.mouseButtons.clear(); });
    on(canvas, 'mousedown', (e) => {
      if (!this.enabled) return;
      this.lastDevice = 'kb';
      const a = e.button === 0 ? 'attack' : e.button === 2 ? 'block' : e.button === 1 ? 'heavy' : null;
      if (a) { this.mouseButtons.add(a); this.pressedSet.add(a); }
      if (e.button === 1) e.preventDefault();
      if (this.settings.mouseLook !== false && document.pointerLockElement !== canvas && e.button === 0) {
        try { const p = canvas.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* frame may refuse */ }
      }
      this.onAny?.();
    });
    on(window, 'mouseup', (e) => {
      const a = e.button === 0 ? 'attack' : e.button === 2 ? 'block' : e.button === 1 ? 'heavy' : null;
      if (a) this.mouseButtons.delete(a);
    });
    on(canvas, 'contextmenu', (e) => e.preventDefault());
    on(window, 'mousemove', (e) => {
      if (document.pointerLockElement === canvas) {
        const s = (this.settings.sensitivity ?? 1) * 0.0024;
        this.look.dx += e.movementX * s; this.look.dy += e.movementY * s * (this.settings.invertY ? -1 : 1);
      }
    });
    on(canvas, 'wheel', (e) => { if (Math.abs(e.deltaY) > 4) this.pressedSet.add('weaponNext'); }, { passive: true });
  }

  isGameKey(code) { return Object.values(this.bindings).some((l) => l.includes(code)) && code !== 'Escape'; }
  actionsFor(code) {
    const out = [];
    const swap = this.settings.spaceAction === 'jump';
    for (const a in this.bindings) if (this.bindings[a].includes(code)) out.push(swap && a === 'dodge' ? 'jump' : swap && a === 'jump' ? 'dodge' : a);
    return out;
  }
  anyKeyFor(a) { for (const c of this.keys) if (this.actionsFor(c).includes(a)) return true; return false; }

  rebind(action, code) {
    for (const a in this.bindings) this.bindings[a] = this.bindings[a].filter((c) => c !== code);
    this.bindings[action] = [code];
    this.settings.bindings = this.bindings;
  }
  resetBindings() { this.bindings = structuredClone(DEFAULT_BINDINGS); this.settings.bindings = this.bindings; }

  // touch HUD hooks
  touchPress(a) { this.lastDevice = 'touch'; if (!this.touchHeld.has(a)) this.pressedSet.add(a); this.touchHeld.add(a); this.onAny?.(); }
  touchRelease(a) { this.touchHeld.delete(a); }
  addLook(dx, dy) { this.look.dx += dx; this.look.dy += dy; }

  pollGamepad() {
    const pads = navigator.getGamepads?.() || [];
    const gp = [...pads].find((p) => p && p.connected);
    this.gp = null;
    if (!gp) return;
    const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
    const b = (i) => gp.buttons[i]?.pressed;
    const map = { attack: b(2), heavy: b(3), dodge: b(0), jump: b(1), block: b(4) || b(6), special: b(5) || b(7), interact: b(1) && false, pause: b(9), weaponNext: b(13), javelin: b(12), targetPrev: b(14), targetNext: b(15), sprint: b(10), lock: b(11) };
    this.gp = { x: dz(gp.axes[0]), y: -dz(gp.axes[1]) };
    this.prevPad = this.prevPad || {};
    for (const a in map) {
      if (map[a] && !this.prevPad[a]) { this.pressedSet.add(a); this.lastDevice = 'pad'; }
      this.prevPad[a] = map[a];
    }
    this.padHeld = map;
    const rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0);
    this.look.dx += rx * 0.045 * (this.settings.sensitivity ?? 1);
    this.look.dy += ry * 0.03 * (this.settings.sensitivity ?? 1) * (this.settings.invertY ? -1 : 1);
  }

  get axis() {
    let x = 0, y = 0;
    if (this.down('right')) x += 1; if (this.down('left')) x -= 1;
    if (this.down('up')) y += 1; if (this.down('down')) y -= 1;
    x += this.touchAxis.x; y += this.touchAxis.y;
    if (this.gp) { x += this.gp.x; y += this.gp.y; }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y, mag: Math.min(l, 1) };
  }

  down(a) { return this.enabled && (this.held.has(a) || this.mouseButtons.has(a) || this.touchHeld.has(a) || !!this.padHeld?.[a]); }
  pressed(a) { return this.enabled && this.pressedSet.has(a); }
  consumeLook() { const l = { dx: this.look.dx, dy: this.look.dy }; this.look.dx = 0; this.look.dy = 0; return l; }
  endFrame() { this.pressedSet.clear(); }
  releaseAll() { this.held.clear(); this.keys.clear(); this.mouseButtons.clear(); this.touchHeld.clear(); this.touchAxis.x = this.touchAxis.y = 0; this.pressedSet.clear(); }
  exitPointerLock() { if (document.pointerLockElement) document.exitPointerLock?.(); }
}
