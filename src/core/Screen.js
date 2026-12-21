// The game is always played in landscape. On a phone held upright the whole app is turned a quarter
// instead of asking the player to turn it; where the browser can really lock the screen (Android, after
// the first tap) it does that and the turn is dropped. Everything else works in "view" pixels.

export const view = { w: 1, h: 1, turned: false, physW: 1 };

export const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;

export function measure() {
  const vv = window.visualViewport;
  let w = Math.max(1, Math.round(vv ? vv.width * vv.scale : innerWidth)), h = Math.max(1, Math.round(vv ? vv.height * vv.scale : innerHeight));
  // iOS home-screen apps can report a viewport a status bar or home-indicator short of the screen, which shows as a
  // dark strip: the page covers the whole screen (viewport-fit=cover), so size the game to the whole screen
  if (ios && standalone() && screen.width && screen.height) {
    const land = innerWidth > innerHeight, a = Math.max(screen.width, screen.height), b = Math.min(screen.width, screen.height);
    const W = land ? a : b, H = land ? b : a;
    if (Math.abs(W - w) <= 140 && Math.abs(H - h) <= 140) { w = W; h = H; }
  }
  const handheld = matchMedia('(pointer: coarse)').matches || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  view.turned = h > w && handheld;
  view.physW = w;
  view.w = view.turned ? h : w; view.h = view.turned ? w : h;
  const app = document.getElementById('app');
  app.classList.toggle('turned', view.turned);
  // always an exact size: no gap where a browser's idea of "the viewport" differs from the screen
  app.style.width = view.w + 'px'; app.style.height = view.h + 'px';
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
