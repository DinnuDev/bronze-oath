import * as THREE from 'three';
import { Emitter } from '../world/LightPool.js';

// Elpis: what was left in the jar. A small flame that keeps close to the hero, brightens when she talks,
// and drifts ahead to anything that can be used, so she is also the hint system.
const t = new THREE.Vector3(), w = new THREE.Vector3();

export class Companion {
  constructor(game) {
    this.game = game; const g = this.obj = new THREE.Group();
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){ u = uv * 2.0 - 1.0; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy; gl_Position = projectionMatrix * c; }',
      fragmentShader: `uniform float t, k; varying vec2 u; void main(){ vec2 p = u; p.x += sin(t * 7.0 + p.y * 5.0) * 0.07 * (p.y + 1.0); float y = p.y * 0.5 + 0.5, wd = mix(0.34, 0.02, smoothstep(0.15, 0.95, y)) * smoothstep(0.02, 0.28, y) * (1.0 + k * 0.25);
        float f = smoothstep(wd, wd * 0.25, abs(p.x)) * step(0.02, y), halo = exp(-dot(u + vec2(0.0, 0.35), u + vec2(0.0, 0.35)) * 5.0) * (0.35 + k * 0.4); vec3 c = mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.95, 0.7), f * (1.0 - y * 0.6)); gl_FragColor = vec4(c * (f * 1.5 + halo), f + halo); }` });
    this.mat = mat; const m = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.38), mat); m.frustumCulled = false; m.renderOrder = 12; g.add(m); this.light = new Emitter(0xffa850, 3, 7, 2); g.add(this.light); g.visible = false; game.scene.add(g);
  }
  update(dt) {
    const g = this.game, p = g.player, L = g.level, on = L?.def && p.alive && ['playing', 'cine', 'complete'].includes(g.state) && (L.id !== 'shores' || !!L.activeCheckpoint || L.altarReady);
    if (!on) { this.obj.visible = false; return; }
    const side = -0.75, f = p.facing; t.set(p.pos.x + Math.cos(f) * side - Math.sin(f) * 0.35, p.pos.y + 1.95, p.pos.z - Math.sin(f) * side - Math.cos(f) * 0.35);
    // something useful close by: go and hover over it
    if (g.state === 'playing' && !L.threat) { let best = null, bd = 9; for (const i of L.interactables) { if (!i.enabled()) continue; const d = Math.hypot(i.x - p.pos.x, i.z - p.pos.z); if (d < bd && d > 1.6) { bd = d; best = i; } } if (best) t.lerp(w.set(best.x, 2.7, best.z), 0.82); }
    t.y += Math.sin(g.time * 2.3) * 0.09; if (!this.obj.visible || this.obj.position.distanceTo(t) > 18) { this.obj.position.copy(t); this.obj.visible = true; }
    this.obj.position.lerp(t, 1 - Math.exp(-dt * 3.2)); const talk = L.said > 0.4 ? 1 : 0, k = this.mat.uniforms.k; k.value += (talk * (0.6 + 0.4 * Math.sin(g.time * 13)) - k.value) * Math.min(1, dt * 9); this.mat.uniforms.t.value = g.time; this.light.intensity = 2.6 + k.value * 4; if (Math.random() < dt * 9) g.particles.burst('ember', this.obj.position, 1, { speed: 0.5, size: 0.035 });
  }
}
