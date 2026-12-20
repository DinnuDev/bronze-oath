import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import './styles/main.css';
import './styles/hud.css';
import { measure } from './core/Screen.js';
import { Game } from './core/Game.js';

measure(); // landscape from the very first frame

const boot = document.getElementById('boot');
const fill = document.getElementById('boot-fill');
const msg = document.getElementById('boot-msg');

function progress(f, text) {
  fill.style.width = Math.round(f * 100) + '%';
  if (text) msg.textContent = text;
  return new Promise((r) => requestAnimationFrame(() => r()));
}

// PWA: install prompt + offline service worker (only where the page is allowed to register one)
let deferred = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; if (window.game?.ui) { window.game.ui.deferredPrompt = e; if (window.game.ui.current === 'title') window.game.ui.showTitle(); } });
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* sandboxed or unsupported: game still runs online */ }); });
}
// Installed (standalone/fullscreen) apps: ask for landscape where the platform allows it. Never required.
if (matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) {
  try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch { /* unsupported */ }
}

const game = new Game(document.getElementById('game'), document.getElementById('ui'));
window.game = game;
game.init(progress).then(() => {
  game.ui.deferredPrompt = deferred;
  if (deferred && game.ui.current === 'title') game.ui.showTitle();
  boot.classList.add('done');
  setTimeout(() => boot.remove(), 700);
}).catch((err) => {
  console.error(err);
  msg.innerHTML = '';
  const p = document.createElement('p'); p.className = 'boot-error';
  p.textContent = 'The game could not start: ' + (err?.message || err) + ' — a browser with WebGL 2 support is required.';
  boot.appendChild(p);
});
