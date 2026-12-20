import * as THREE from 'three';
import { Skeleton, Animator, JOINTS } from '../characters/Rig.js';
import { enemyClips } from '../characters/Anims.js';

// Bodies of the giants: high-detail skinned meshes from Blender, finished here with stone-scale surface detail,
// cracks that light up as they are hurt, and arms that reach for exact points on the ground.

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), qp = new THREE.Quaternion(), m4 = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();

/** Re-surface an atlas material for something 30 m tall: a tiling scan projected from three sides, real bumps, heat cracks, moss */
export function titanMaterial(src, { tile, freq = 3, mix = 0.7, bump = 0.12, hot = 0xff5a18, moss = 0, crack = 5 }) {
  const m = src.clone(), U = { tD: { value: tile }, uHeat: { value: 0 }, uHot: { value: new THREE.Color(hot) }, uT: { value: 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'varying vec3 vTp, vTn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTp = position; vTn = normal;');
    s.fragmentShader = `varying vec3 vTp, vTn; uniform sampler2D tD; uniform float uHeat, uT; uniform vec3 uHot; float tH;
      float h3(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      vec3 tri3(float k){ vec3 w = pow(abs(vTn), vec3(4.0)); w /= w.x + w.y + w.z + 1e-4; return texture2D(tD, vTp.zy * k).rgb * w.x + texture2D(tD, vTp.xz * k).rgb * w.y + texture2D(tD, vTp.xy * k).rgb * w.z; }
      ` + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 dt = tri3(${freq.toFixed(2)}) * 0.6 + tri3(${(freq * 3.7).toFixed(2)}) * 0.4; tH = dot(dt, vec3(0.333)); diffuseColor.rgb *= mix(vec3(1.0), dt * 2.1 + 0.12, ${mix.toFixed(2)});`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float dd = dot(sx, r1);
          vec3 g = sign(dd) * (dFdx(tH) * r1 + dFdy(tH) * r2); normal = normalize(abs(dd) * normal - g * ${(bump * 10).toFixed(2)}); }
        ${moss ? `float up = inverseTransformDirection(normal, viewMatrix).y; float ms = smoothstep(0.35, 0.8, up + (n3(vTp * 9.0) - 0.5) * 0.9) * ${moss.toFixed(2)}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.125, 0.045) * (0.6 + tH * 1.4), ms);` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 cp = vTp * ${crack.toFixed(1)}; float w = n3(cp * 2.3) * 0.7; float r = 1.0 - abs(2.0 * n3(cp + w) - 1.0); float r2 = 1.0 - abs(2.0 * n3(cp * 2.1 + 7.0 + w) - 1.0);
          float k = smoothstep(0.972 - 0.025 * uHeat, 1.0, r) + 0.6 * smoothstep(0.98 - 0.02 * uHeat, 1.0, r2);
          k *= smoothstep(1.02 - uHeat, 1.25 - uHeat, n3(vTp * 1.7 + 3.0) + 0.25); totalEmissiveRadiance += uHot * k * (2.6 + 0.9 * sin(uT * 3.0 + vTp.y * 6.0)) * step(0.01, uHeat); diffuseColor.rgb *= 1.0 - 0.6 * clamp(k, 0.0, 1.0); }`);
  };
  m.customProgramCacheKey = () => 'titan' + [freq, mix, bump, moss, crack].join();
  m.userData.U = U;
  return m;
}

export class TitanBody {
  /** opt: scale, plus titanMaterial settings; look: what the tiling surface is */
  constructor(game, char, opt) {
    const A = game.assets; this.game = game; this.scale = opt.scale;
    this.obj = new THREE.Group(); this.tilt = new THREE.Group(); this.obj.add(this.tilt);
    const sk = this.sk = new Skeleton(char.meta);
    this.mat = titanMaterial(char.material, { ...opt, tile: A.tex[opt.tile].map }); if (opt.gain) this.mat.color.setScalar(opt.gain);
    this.mesh = sk.skin(char.geometry, this.mat, char.joints, 2.2); this.mesh.frustumCulled = false;
    sk.root.scale.setScalar(opt.scale); this.tilt.add(sk.root);
    if (char.meta.rocks) this.growRocks(char.meta, opt);
    if (opt.wings) this.rootWings(char.meta);
    this.anim = new Animator(sk, enemyClips('cyclops')); this.anim.overlay = null; this.anim.params.leg = sk.leg * opt.scale; this.animSpeed = opt.animSpeed ?? 0.4; this.whole = !!opt.wings;
    this.anim.play('idleCalm', 0, { restart: true });
    this.arms = { L: this.arm('L', 1), R: this.arm('R', -1) };
    this.look = new THREE.Vector3(); this.lookW = 0; this.pitch = 0; this.head = new THREE.Vector3(); this.chest = new THREE.Vector3();
    this.headGoal = new THREE.Vector3(); this.headW = 0; this.shift = new THREE.Vector3();
    this.eyes = null;
  }
  arm(s, sx) { const B = this.sk.bones; return { s, sx, sh: B['shoulder' + s], el: B['elbow' + s], ha: B['hand' + s], e0: B['elbow' + s].position.clone(), h0: B['hand' + s].position.clone(), goal: new THREE.Vector3(), w: 0, wGoal: 0, flat: 1, fist: 0, at: new THREE.Vector3() }; }

  /** photo-scanned boulders fused into the hide, each riding on its bone */
  growRocks(meta, opt) {
    const A = this.game.assets, kinds = ['rockA', 'rockB', 'rockC'], bins = { rockA: [], rockB: [], rockC: [] }, v = new THREE.Vector3(), n = new THREE.Vector3(), R = new THREE.Quaternion(), E = new THREE.Euler();
    meta.rocks.forEach((r, i) => bins[kinds[i % 3]].push(r));
    for (const k of kinds) {
      const geo = (A.rocks[k + '_mid'] || A.rocks[k])[0].geometry, src = geo.index ? geo.toNonIndexed() : geo, N = src.attributes.position.count; geo.computeBoundingSphere(); const sph = geo.boundingSphere, list = bins[k];
      const P = new Float32Array(N * 3 * list.length), Nn = new Float32Array(P.length), U = new Float32Array(N * 2 * list.length), I = new Uint16Array(N * 4 * list.length), W = new Float32Array(N * 4 * list.length);
      list.forEach(([j, x, y, z, nx, ny, nz, rr], t) => {
        const jp = new THREE.Vector3().fromArray(meta.bindP[j]), jq = new THREE.Quaternion().fromArray(meta.bindQ[j]), s = rr * 1.55 / sph.radius, ji = JOINTS.indexOf(j); R.setFromEuler(E.set(t * 1.7, t * 2.9, t * 0.7));
        for (let i = 0; i < N; i++) {
          const o = t * N + i;
          v.fromBufferAttribute(src.attributes.position, i).sub(sph.center).multiplyScalar(s).applyQuaternion(R); v.x += x + nx * rr * 0.1; v.y += y + ny * rr * 0.1; v.z += z + nz * rr * 0.1; v.applyQuaternion(jq).add(jp).toArray(P, o * 3);
          n.fromBufferAttribute(src.attributes.normal, i).applyQuaternion(R).applyQuaternion(jq).normalize().toArray(Nn, o * 3);
          U[o * 2] = src.attributes.uv.getX(i); U[o * 2 + 1] = src.attributes.uv.getY(i); I[o * 4] = ji; W[o * 4] = 1;
        }
      });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
      const m = titanMaterial(A.mat[k], { ...opt, tile: A.tex.cliff.map, mix: 0.45, freq: opt.freq * 1.4 }); (this.extra ||= []).push(m);
      const mesh = this.sk.skin(g, m, JOINTS, 2.2); mesh.frustumCulled = false;
    }
    // a wood has grown on his shoulders: nothing says size like a tree
    for (const [bone, x, y, z, s] of [['clavL', 0.10, 0.10, -0.03, 1.2], ['clavR', -0.11, 0.10, -0.02, 1.0], ['clavL', 0.05, 0.11, -0.09, 0.9], ['shoulderR', -0.06, 0.12, -0.02, 1.1], ['shoulderL', 0.09, 0.12, -0.03, 0.8], ['upper', 0.02, 0.10, -0.17, 1.2]]) {
      const t = new THREE.Group(); for (const part of ['trunk', 'limbs', 'leaves']) for (const p of A.tree[part]) { const mm = new THREE.Mesh(p.geometry, A.slots[p.mat]); mm.castShadow = true; mm.frustumCulled = false; t.add(mm); }
      t.position.set(x, y, z); t.scale.setScalar(s / opt.scale); this.sk.bones[bone].add(t);
    }
  }
  /** the herald's wings were sculpted on the unused foot joints; hang them from her back */
  rootWings(meta) {
    const B = this.sk.bones, P = (j) => new THREE.Vector3().fromArray(meta.bindP[j]); this.wings = [];
    for (const [s, sx] of [['L', 1], ['R', -1]]) { const t = B['toe' + s], f = B['foot' + s]; B.upper.add(t); t.position.copy(P('toe' + s)).sub(P('upper')); t.add(f); f.position.copy(P('foot' + s)).sub(P('toe' + s)); this.wings.push({ t, f, sx }); }
    this.flap = 0.5;
  }

  set heat(v) { for (const m of [this.mat, ...(this.extra || [])]) m.userData.U.uHeat.value = v; }
  get heat() { return this.mat.userData.U.uHeat.value; }

  update(dt, t) {
    const sk = this.sk, B = sk.bones;
    for (const m of [this.mat, ...(this.extra || [])]) m.userData.U.uT.value = t;
    this.anim.update(dt * this.animSpeed);
    if (this.wings) for (const w of this.wings) {
      const f = Math.sin(t * this.flap * 5), g = Math.sin(t * this.flap * 5 - 0.9), o = this.fold || 0;
      w.t.quaternion.setFromEuler(new THREE.Euler(-0.1 + o * 0.3, w.sx * (0.12 + o * 0.9), w.sx * (f * 0.32 * (1 - o) - o * 0.25))); w.f.quaternion.setFromEuler(new THREE.Euler(0, w.sx * (o * 1.1), w.sx * (g * 0.36 * (1 - o) - o * 0.9)));
    }
    if (this.whole) { const h = this.scale * 1.0; this.tilt.rotation.x = this.pitch; this.tilt.position.set(0, h * (1 - Math.cos(this.pitch)), -h * Math.sin(this.pitch)); } // flyers tip as one piece
    else { this.tilt.position.set(0, 0, 0); for (const [n, k] of [['spine', 0.4], ['chest', 0.35], ['upper', 0.25]]) B[n].quaternion.premultiply(q.setFromEuler(new THREE.Euler(this.pitch * k, 0, 0))); } // the rest bend at the waist
    this.obj.updateMatrixWorld(true);
    // head turns to follow
    if (this.lookW > 0.01) {
      B.neck.getWorldPosition(a); B.neck.getWorldQuaternion(q); b.copy(this.look).sub(a).normalize().applyQuaternion(q.clone().invert());
      const yaw = THREE.MathUtils.clamp(Math.atan2(b.x, b.z), -0.9, 0.9), pit = THREE.MathUtils.clamp(-Math.asin(b.y), -0.5, 0.85);
      B.neck.quaternion.multiply(q.setFromEuler(new THREE.Euler(pit * 0.5 * this.lookW, yaw * 0.5 * this.lookW, 0, 'YXZ'))); B.head.quaternion.multiply(q.setFromEuler(new THREE.Euler(pit * 0.45 * this.lookW, yaw * 0.5 * this.lookW, 0, 'YXZ')));
      B.neck.updateMatrixWorld(true);
    }
    // bring the head to an exact place by carrying the whole body there
    if (this.headW > 0.001) { B.head.getWorldPosition(a); this.shift.copy(this.headGoal).sub(a).multiplyScalar(this.headW).applyQuaternion(q.copy(this.obj.quaternion).invert()); this.tilt.position.add(this.shift); this.obj.updateMatrixWorld(true); } 
    for (const s of ['L', 'R']) this.solve(this.arms[s], dt);
    B.head.getWorldPosition(this.head); B.upper.getWorldPosition(this.chest);
  }
  /** two-bone reach with a little stretch; weight eases in and out so clips and reaches blend */
  solve(r, dt) {
    r.flat += ((r.flatGoal ?? 1) - r.flat) * Math.min(1, dt * 6); r.w += (r.wGoal - r.w) * (1 - Math.exp(-dt * 7));
    r.el.position.copy(r.e0); r.ha.position.copy(r.h0);
    if (r.w > 0.01) {
      r.sh.getWorldPosition(a); const S = this.scale, l1 = r.e0.length() * S, l2 = r.h0.length() * S; b.copy(r.goal);
      r.ha.getWorldPosition(c); b.lerpVectors(c, r.goal, r.w);
      d.copy(b).sub(a); const D = d.length(), k = Math.min(1.9, Math.max(1, D / ((l1 + l2) * 0.985))); r.el.position.multiplyScalar(k); r.ha.position.multiplyScalar(k);
      const L1 = l1 * k, L2 = l2 * k, dd = Math.min(D, (L1 + L2) * 0.999), x = (L1 * L1 - L2 * L2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, L1 * L1 - x * x)); d.normalize();
      e.set(r.sx * 0.9, 0.55, -0.35).applyQuaternion(this.obj.quaternion); e.addScaledVector(d, -e.dot(d)).normalize(); // elbows out and up
      e.multiplyScalar(h).add(a).addScaledVector(d, x);
      this.aim(r.sh, r.el.position, c.copy(e).sub(a)); r.sh.updateMatrixWorld(true); r.el.getWorldPosition(a);
      this.aim(r.el, r.ha.position, c.copy(b).sub(a)); r.el.updateMatrixWorld(true);
      if (r.flat > 0) { // palm to the ground, fingers pointing away from the body
        X.copy(b).sub(this.obj.position).setY(0).normalize().multiplyScalar(r.sx); Y.set(0, 1, 0); Z.crossVectors(X, Y).normalize(); m4.makeBasis(X, Y, Z); q.setFromRotationMatrix(m4); r.el.getWorldQuaternion(qp); q.premultiply(qp.invert()); r.ha.quaternion.slerp(q, r.w * r.flat); r.ha.updateMatrixWorld(true);
      }
    } else if (r.sh.parent) r.sh.updateMatrixWorld(true);
    r.ha.getWorldPosition(r.at);
  }
  aim(bone, axis, dir) { bone.parent.getWorldQuaternion(qp); bone.quaternion.setFromUnitVectors(X.copy(axis).normalize(), dir.normalize().applyQuaternion(qp.invert())); }
  dispose() { this.obj.traverse((o) => { if (o.isSkinnedMesh) { o.skeleton.dispose(); if (o !== this.mesh) o.geometry.dispose(); } }); for (const m of [this.mat, ...(this.extra || [])]) m.dispose(); }
}
