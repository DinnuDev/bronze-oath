import * as THREE from 'three';
import { rnd } from './chapter.js';

const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// Painted bits used only on the Shores of Lakon.
export function ventTexture() {
  // a burst fissure: charred rim, molten core, radiating cracks
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), r = rnd(9), g = x.createRadialGradient(128, 128, 8, 128, 128, 126);
  g.addColorStop(0, 'rgba(30,10,4,.95)'); g.addColorStop(0.45, 'rgba(22,12,9,.9)'); g.addColorStop(1, 'rgba(20,12,10,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256); x.lineCap = 'round'; x.lineJoin = 'round';
  for (const [w, col] of [[9, 'rgba(255,70,10,.35)'], [4, '#ff6a14'], [1.6, '#ffe08a']]) {
    const q = rnd(21); x.strokeStyle = col;
    for (let k = 0; k < 11; k++) {
      let a = k / 11 * 6.283 + q() * 0.4, px = 128, py = 128, l = 5 + q() * 4; x.lineWidth = w * (0.6 + q() * 0.8); x.beginPath(); x.moveTo(px, py);
      for (let i = 0; i < 9; i++) { a += (q() - 0.5) * 0.9; px += Math.cos(a) * l * 1.35; py += Math.sin(a) * l * 1.35; x.lineTo(px, py); }
      x.stroke();
    }
  }
  const m = x.createRadialGradient(128, 128, 0, 128, 128, 34); m.addColorStop(0, '#fff0b0'); m.addColorStop(0.5, '#ff7a1c'); m.addColorStop(1, 'rgba(255,60,0,0)'); x.fillStyle = m; x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function farHills() {
  // low-cost silhouettes: three ridgelines fading into haze, with a ruined acropolis on the nearest
  const g = new THREE.Group();
  [[330, 46, 0xb08078, 1.7], [470, 78, 0xc69484, 4.1], [640, 112, 0xd8a88e, 7.3]].forEach(([r, h, col, seed], k) => {
    const n = 220, P = [], I = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, land = 1 - smooth(0.35, 0.75, Math.cos(a)) * (k === 0 ? 1 : 0.8); // open to the sea (+Z)
      const y = h * land * (0.35 + 0.32 * Math.abs(Math.sin(a * 5 + seed)) + 0.2 * Math.abs(Math.sin(a * 13 + seed * 2)) + 0.1 * Math.abs(Math.sin(a * 31 + seed)) + 0.03 * Math.sin(a * 77));
      P.push(Math.sin(a) * r, -8, Math.cos(a) * r - 110, Math.sin(a) * r, y - 4, Math.cos(a) * r - 110);
      if (i < n) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I);
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(col) }, hz: { value: new THREE.Color(0xf0b987) } }, vertexShader: 'varying float y; void main(){ y = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform vec3 c, hz; varying float y; void main(){ gl_FragColor = vec4(mix(hz, c, smoothstep(-4.0, ${(h * 0.8).toFixed(1)}, y) * 0.85), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }` });
    const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = -9 - k * 0.01; g.add(mesh);
  });
  return g;
}

export function crackTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.strokeStyle = '#fff'; x.lineCap = 'round';
  const r = rnd(5);
  for (let k = 0; k < 9; k++) {
    let px = 128 + (r() - 0.5) * 60, py = 64 + (r() - 0.5) * 40;
    x.lineWidth = 1 + r() * 3; x.beginPath(); x.moveTo(px, py);
    for (let i = 0; i < 8; i++) { px += (r() - 0.5) * 40; py += (r() - 0.5) * 30; x.lineTo(px, py); }
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c); return t;
}
