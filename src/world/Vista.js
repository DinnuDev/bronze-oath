import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildStatue } from '../characters/Models.js';

// What lies beyond the road: landmarks hundreds of metres tall on the horizon, and things that live there.
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** distant things stay readable through the haze: the fog is thinned for them only */
export function farMaterial(m, k = 0.3) {
  const o = m.clone(); o.onBeforeCompile = (s) => { m.onBeforeCompile?.(s); s.vertexShader = s.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>\n#ifdef USE_FOG\n vFogDepth *= ${k.toFixed(3)};\n#endif`); }; o.customProgramCacheKey = () => 'far' + k + (m.customProgramCacheKey ? m.customProgramCacheKey() : ''); return o;
}

export function vista(c) {
  const far = (o) => { o.traverse((q) => { q.userData.far = true; q.castShadow = q.receiveShadow = false; }); c.group.add(o); return o; };
  const mats = new Map(), fm = (m, k = 0.3) => { const id = m.uuid + k; if (!mats.has(id)) mats.set(id, farMaterial(m, k)); return mats.get(id); };
  return {
    /** crags as tall as hills. list: [x, y, z, scale, stretch, turn] */
    crags(list, tint = null, kind = 'cliffA', k = 0.3) { const m = fm(c.M[kind], k); if (tint) m.color.set(tint); return far(c.kit.scatter(kind, list.map(([x, y, z, s, sy = 1, ry = 0]) => ({ x, y, z, s, sy, ry })), { lib: c.A.rocks, mat: m, shadow: false })); },
    ring(n, r0, r1, s0, s1, { y = -6, sy = 1.3, tint = null, from = 0, to = 6.283, cz = -130, sz = 1.35 } = {}) { n = Math.round(n * (0.55 + 0.45 * c.q.foliage)); const l = []; for (let i = 0; i < n; i++) { const a = from + (to - from) * (i + c.R() * 0.6) / n, r = r0 + c.R() * (r1 - r0), s = s0 + c.R() * (s1 - s0); l.push([Math.sin(a) * r, y, cz + Math.cos(a) * r * sz, s, sy * (0.8 + c.R() * 0.5), a + Math.PI + (c.R() - 0.5)]); } return this.crags(l, tint); },
    /** a marble figure as tall as a tower */
    colossus(x, y, z, s, ry, mat) { const st = buildStatue(fm(mat, 0.35)); st.root.scale.setScalar(s); st.root.position.set(x, y, z); st.root.rotation.y = ry; return far(st.root); },
    columns(list, r, h, y = 0) { const g = c.kit.columns(list, fm(c.M.marble, 0.35), r, h, y); g.traverse((o) => { if (o.isMesh) o.material = fm(c.M.marble, 0.35); }); return far(g); },
    piece(name, x, y, z, s, ry = 0) { const p = c.kit.piece(name); p.traverse((o) => { if (o.isMesh) o.material = fm(o.material, 0.35); }); p.position.set(x, y, z); p.scale.setScalar(s); p.rotation.y = ry; return far(p); },
    tholos(x, y, z, s) { const p = c.kit.tholos(c.M.marble); p.traverse((o) => { if (o.isMesh) o.material = fm(o.material, 0.35); }); p.position.set(x, y, z); p.scale.setScalar(s); return far(p); },
    far, fm,

    /** birds that wheel over a place: one instanced draw, wings beaten in the shader */
    birds(n, { x = 0, y = 24, z = -100, r = 40, color = 0x2a2018, size = 1, speed = 1, follow = true } = {}) {
      const P = [], S = 0.9, tri = (...q) => P.push(...q.flat()); for (const s of [-1, 1]) { tri([0, 0, 0.22], [s * 0.55 * S, 0.02, 0.05], [0, 0, -0.16]); tri([s * 0.55 * S, 0.02, 0.05], [s * 1.2 * S, 0, -0.18], [0, 0, -0.16]); } tri([0, 0.03, 0.34], [0.07, 0, -0.1], [-0.07, 0, -0.1]); tri([0, 0, -0.1], [0.12, 0, -0.42], [-0.12, 0, -0.42]);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const ph = new Float32Array(n * 4); for (let i = 0; i < n; i++) ph.set([Math.random() * 6.28, 0.4 + Math.random() * 0.6, Math.random(), Math.random()], i * 4); g.setAttribute('ph', new THREE.InstancedBufferAttribute(ph, 4));
      const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: 0 }, o: { value: V(x, y, z) }, r: { value: r }, s: { value: size }, c: { value: new THREE.Color(color) } }, vertexShader: 'attribute vec4 ph; uniform float t, r, s; uniform vec3 o; varying float vS; void main(){ float a = ph.x + t * 0.16 * (0.6 + ph.y); vec3 p = position * s; float f = sin(t * (7.0 + ph.z * 3.0) + ph.x * 9.0) * smoothstep(-0.4, 0.5, sin(t * 0.5 + ph.x * 4.0)); p.y += abs(position.x) * f * 0.55 * s; float ca = cos(a), sa = sin(a); p = vec3(p.x * ca + p.z * -sa, p.y + p.x * 0.25, p.x * -sa + p.z * -ca); p.xz = vec2(p.x, p.z); vec3 w = o + vec3(cos(a) * r * ph.y, ph.w * r * 0.35 + sin(t * 0.3 + ph.x) * 2.0, -sin(a) * r * ph.y) + p; vS = 0.7 + 0.3 * f; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }', fragmentShader: 'uniform vec3 c; varying float vS; void main(){ gl_FragColor = vec4(c * vS, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
      const o = new THREE.InstancedMesh(g, m, n), I = new THREE.Matrix4(); for (let i = 0; i < n; i++) o.setMatrixAt(i, I); o.frustumCulled = false; c.group.add(o); c.updaters.push((dt, t) => { m.uniforms.t.value = t * speed; if (follow) { const q = c.game.stage || c.game.player.pos; m.uniforms.o.value.z += (q.z - 22 - m.uniforms.o.value.z) * Math.min(1, dt * 0.2); } }); return o;
    },
    /** drifting motes that fill the air round the camera: pollen, ash, petals, fireflies */
    motes(kind, rate, { size = 0.08, spread = 18, y0 = 0.3, y1 = 5, box = null } = {}) { c.updaters.push(() => { const k = c.game.camera.cam.position; if (box && (k.z > box[1] || k.z < box[0])) return; if (Math.random() < rate * c.q.particles) c.P.burst(kind, V(k.x + (Math.random() - 0.5) * spread * 2, y0 + Math.random() * (y1 - y0), k.z - 6 + (Math.random() - 0.5) * spread * 2), 1, { size, speed: 0.6 }); }); },
    /** a line of people walking far away, seen only as shapes */
    procession(n, path, { color = 0x7affc8, opacity = 0.3, speed = 1.1, scale = 1, additive = true } = {}) {
      const body = mergeGeometries([new THREE.ConeGeometry(0.34, 1.35, 8, 1).translate(0, 0.68, 0), new THREE.SphereGeometry(0.17, 10, 8).translate(0, 1.5, 0), new THREE.CylinderGeometry(0.16, 0.22, 0.4, 8).translate(0, 1.2, 0)].map((g) => g.toNonIndexed())), m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }), o = new THREE.InstancedMesh(body, m, n), curve = new THREE.CatmullRomCurve3(path.map((p) => V(...p))), L = curve.getLength(), O = new THREE.Object3D(), p = V(0, 0, 0); curve.arcLengthDivisions = 60; o.frustumCulled = false; o.userData.far = true; c.group.add(o);
      c.updaters.push((dt, t) => { for (let i = 0; i < n; i++) { const u = ((i / n + t * speed / L) % 1); curve.getPointAt(u, p); O.position.copy(p); O.position.y += Math.abs(Math.sin(t * 2.2 + i * 1.7)) * 0.06; curve.getTangentAt(u, O.up); O.rotation.set(0.1, Math.atan2(O.up.x, O.up.z), Math.sin(t * 2.2 + i * 1.7) * 0.05); O.up.set(0, 1, 0); O.scale.setScalar(scale * (0.9 + (i * 37 % 10) * 0.025)); O.updateMatrix(); o.setMatrixAt(i, O.matrix); } o.instanceMatrix.needsUpdate = true; }); return o;
    },
  };
}
