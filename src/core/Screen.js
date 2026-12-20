// The game is always played in landscape. On a phone held upright the whole app is turned a quarter
// instead of asking the player to turn it; where the browser can really lock the screen (Android, after
// the first tap) it does that and the turn is dropped. Everything else works in "view" pixels.

export const view = { w: 1, h: 1, turned: false, physW: 1 };

export function measure() {
  const vv = window.visualViewport;
  const w = Math.max(1, Math.round(vv ? vv.width * vv.scale : innerWidth)), h = Math.max(1, Math.round(vv ? vv.height * vv.scale : innerHeight));
  const handheld = matchMedia('(pointer: coarse)').matches || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  view.turned = h > w && handheld;
  view.physW = w;
  view.w = view.turned ? h : w; view.h = view.turned ? w : h;
  const app = document.getElementById('app');
  app.classList.toggle('turned', view.turned);
  app.style.width = view.turned ? view.w + 'px' : ''; app.style.height = view.turned ? view.h + 'px' : '';
  app.style.transform = view.turned ? `translateX(${w}px) rotate(90deg)` : '';
  return view;
}

/** pointer event -> view coordinates */
export function toView(e) { return view.turned ? { x: e.clientY, y: view.physW - e.clientX } : { x: e.clientX, y: e.clientY }; }

/** Chrome now and then delivers a touch's pointer events with every position at 0; the touch events are right */
export const blank = (e) => e.pointerType === 'touch' && !e.clientX && !e.clientY && !e.screenX && !e.screenY;

/** Call from a tap: go full screen and lock to landscape where the platform has it. */
export async function goLandscape() {
  if (!matchMedia('(pointer: coarse)').matches) return;
  try { if (!document.fullscreenElement && document.fullscreenEnabled) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { /* refused: stays in the page */ }
  try { await screen.orientation?.lock?.('landscape'); } catch { /* unsupported: the turned layout covers it */ }
}
