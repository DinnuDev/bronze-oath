import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import './styles/main.css';
import './styles/hud.css';
import { measure } from './core/Screen.js';
import { Updater } from './core/Updater.js';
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

// PWA: install prompt + offline play with automatic updates (src/core/Updater.js)
let deferred = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; if (window.game?.ui) { window.game.ui.deferredPrompt = e; if (window.game.ui.current === 'title') window.game.ui.showTitle(); } });
const updater = new Updater();
// Installed (standalone/fullscreen) apps: ask for landscape where the platform allows it. Never required.
if (matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) {
  try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch { /* unsupported */ }
}

const game = new Game(document.getElementById('game'), document.getElementById('ui'));
window.game = game;
game.updater = updater;
// safe = nothing to lose: still loading, or on the opening or title screen
updater.safe = () => !game.ui || ['splash', 'title', null, undefined].includes(game.ui.current) && ['boot', 'menu'].includes(game.state);
updater.onReady = () => { if (game.hud && game.state === 'playing') game.hud.toast('Update downloaded. It installs at the main menu.', 'ok'); };
game.init(progress).then(() => {
  game.ui.deferredPrompt = deferred;
  if (updater.justUpdated()) game.ui.updated();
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
