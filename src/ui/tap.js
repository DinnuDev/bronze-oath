import { blank } from '../core/Screen.js';

// Buttons answer the finger, not the browser's "click". Browsers drop the click of a tap that follows a swipe
// too closely (they read it as stopping a scroll), which feels like a dead button in the middle of an action game.
export function fastTaps(root, onTap) {
  let down = null, last = -1e9;
  const button = (e) => { const b = e.target.closest?.('button, [data-act]'); return b && !b.disabled && !b.dataset.a ? b : null; };
  root.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') down = { id: e.pointerId, b: button(e), x: e.clientX, y: e.clientY }; }, true);
  root.addEventListener('pointercancel', () => { down = null; }, true);
  root.addEventListener('pointerup', (e) => {
    const d = down; down = null;
    if (!d || d.id !== e.pointerId || !d.b || !d.b.isConnected || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 14) return;
    if (!blank(e)) { const at = document.elementFromPoint(e.clientX, e.clientY); if (!at || !d.b.contains(at)) return; }
    last = performance.now(); onTap?.(); d.b.click();
  }, true);
  // the browser's own click for the same tap would land on whatever screen has just opened
  window.addEventListener('click', (e) => { if (e.isTrusted && performance.now() - last < 450) { onTap?.(); e.stopPropagation(); e.preventDefault(); } }, true);
}
