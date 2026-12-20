// Keeps installed and open copies of the game up to date by themselves. New versions download in the background
// (only changed files) and are switched on at a moment when nothing can be lost: while the game starts, or on the
// title screen. A fight, a cutscene or an open settings page is never interrupted.
const EVERY = 20 * 60 * 1000, NOTE = 'bronze-oath-updated';

export class Updater {
  constructor() {
    this.ready = false; this.applying = false; this.safe = () => true; this.onReady = null;
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
    const sw = navigator.serviceWorker;
    this.hadOne = !!sw.controller; // a first visit also gets a new controller, which is no reason to reload
    sw.addEventListener('message', (e) => { if (e.data?.type === 'update-ready') { e.ports[0]?.postMessage('hold'); this.whenInstalled(); } });
    sw.addEventListener('controllerchange', () => {
      if (!this.hadOne) { this.hadOne = true; return; }
      this.switched = true; this.found();
    });
    sw.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
      this.reg = reg;
      if (reg.waiting && sw.controller) this.found();
      const check = () => this.check();
      setInterval(check, EVERY);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
      window.addEventListener('online', check); window.addEventListener('pageshow', check);
    }).catch(() => { /* sandboxed or unsupported: the game still runs online */ });
  }
  /** the worker speaks up while it is still finishing; act once it is really waiting */
  async whenInstalled() {
    const reg = this.reg || await navigator.serviceWorker.getRegistration(); if (!reg) return;
    this.reg = reg; const w = reg.installing;
    if (reg.waiting) this.found(); else w?.addEventListener('statechange', () => { if (w.state === 'installed') this.found(); });
  }
  /** ask the server whether there is something newer (cheap: one small file) */
  async check() {
    if (!this.reg || (this.last && Date.now() - this.last < 15000)) return;
    this.last = Date.now();
    try { await this.reg.update(); } catch { /* offline */ }
    if (this.reg.waiting && navigator.serviceWorker.controller) this.found();
  }
  found() { const first = !this.ready; this.ready = true; if (!this.tryApply() && first) this.onReady?.(); }
  /** called whenever a safe screen opens */
  tryApply() {
    const w = this.reg?.waiting;
    if (!this.ready || this.applying || !this.safe() || !(w || this.switched)) return false;
    this.applying = true;
    document.body.classList.add('updating');
    try { sessionStorage.setItem(NOTE, '1'); } catch { /* ignore */ }
    const go = () => { if (!this.gone) { this.gone = true; location.reload(); } };
    if (this.switched || !w) { setTimeout(go, 300); return true; }
    navigator.serviceWorker.addEventListener('controllerchange', go);
    w.postMessage('apply-update');
    setTimeout(go, 6000);
    return true;
  }
  /** true once, right after an update restarted the game */
  justUpdated() { try { const v = sessionStorage.getItem(NOTE); sessionStorage.removeItem(NOTE); return !!v; } catch { return false; } }
}
