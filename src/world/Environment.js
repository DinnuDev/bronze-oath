import * as THREE from 'three';
import { Emitter } from './LightPool.js';
import { WIND } from '../core/AssetManager.js';

// Shared environment building blocks: sky dome, ocean and lava shaders, terrain,
// and original architectural props (fluted columns, temple, ships, shrine, braziers, pottery).

const NOISE_GLSL = `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*vnoise(p); p*=2.03; a*=0.5; } return s; }`;

export function makeSky(cfg) {
  const geo = new THREE.SphereGeometry(900, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(cfg.top) }, hor: { value: new THREE.Color(cfg.horizon) }, low: { value: new THREE.Color(cfg.low) },
      sunDir: { value: cfg.sunDir.clone().normalize() }, sunCol: { value: new THREE.Color(cfg.sun) }, uT: { value: 0 }, cloud: { value: new THREE.Color(cfg.cloud) }, stars: { value: cfg.stars || 0 }, disc: { value: cfg.disc ?? 30 },
    },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: `${NOISE_GLSL}
      uniform vec3 top, hor, low, sunDir, sunCol, cloud; uniform float uT, stars, disc; varying vec3 vD;
      void main(){
        float y = vD.y;
        vec3 c = y > 0.0 ? mix(hor, top, pow(clamp(y,0.0,1.0), 0.55)) : mix(hor, low, pow(clamp(-y,0.0,1.0), 0.4));
        float s = max(dot(vD, sunDir), 0.0);
        if (stars > 0.0 && y > 0.02) { // small steady stars, thinning out toward the horizon
          vec2 sv = vec2(atan(vD.x, vD.z) * 60.0, asin(clamp(y, -1.0, 1.0)) * 60.0); vec2 id = floor(sv); float hs = hash(id);
          vec2 o = fract(sv) - 0.5 - (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.6;
          c += vec3(0.8, 0.88, 1.0) * step(0.9, hs) * smoothstep(0.12, 0.0, length(o)) * (0.4 + 0.6 * fract(hs * 57.0)) * stars * smoothstep(0.02, 0.3, y);
        }
        c += sunCol * (pow(s, 900.0) * disc + pow(s, 14.0) * 0.5 + pow(s, 3.0) * 0.18);
        if (y > 0.0) {
          vec2 uv = vD.xz / (y + 0.12) * 1.6 + vec2(uT * 0.01, 0.0);
          // two cloud decks: stretched cirrus high up and lit cumulus banks near the horizon
          float warp = fbm(uv * 0.7 + 3.1);
          float cl = smoothstep(0.46, 0.82, fbm(uv * vec2(1.0, 0.55) + warp * 0.9));
          float lit = smoothstep(0.35, 0.85, fbm(uv * vec2(1.0, 0.55) + warp * 0.9 - sunDir.xz * 0.16));
          vec3 cc = mix(sunCol * 1.15, cloud, clamp(lit * 1.1, 0.0, 1.0));
          cc += sunCol * pow(s, 5.0) * 1.1;
          c = mix(c, cc, cl * smoothstep(0.0, 0.16, y) * 0.82);
          float a = atan(vD.x, vD.z);
          float bank = fbm(vec2(a * 5.0 + uT * 0.004, y * 16.0));
          float bk = smoothstep(0.42, 0.7, bank + 0.16 - y * 1.9) * smoothstep(0.0, 0.03, y) * smoothstep(0.34, 0.08, y);
          c = mix(c, mix(cloud * 0.92, sunCol * 1.25, clamp(0.25 + pow(s, 2.5) + (bank - 0.5) * 1.6, 0.0, 1.0)), bk * 0.7);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

export function makeOcean(cfg) {
  const geo = new THREE.PlaneGeometry(900, 500, 180, 100);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uT: { value: 0 }, deep: { value: new THREE.Color(cfg.deep) }, shallow: { value: new THREE.Color(cfg.shallow) },
      sky: { value: new THREE.Color(cfg.sky) }, sunDir: { value: cfg.sunDir.clone().normalize() }, sunCol: { value: new THREE.Color(cfg.sun) },
      shore: { value: cfg.shoreZ },
    }]),
    vertexShader: `uniform float uT; varying vec3 vW; varying vec3 vN;
      #include <fog_pars_vertex>
      void main(){
        vec3 p = (modelMatrix * vec4(position,1.0)).xyz;
        float w1 = sin(p.x*0.12 + uT*1.1) * 0.22, w2 = sin(p.z*0.21 - uT*1.6 + p.x*0.05) * 0.18, w3 = sin((p.x+p.z)*0.4 + uT*2.3)*0.06;
        p.y += w1 + w2 + w3;
        float dx = cos(p.x*0.12+uT*1.1)*0.026 + cos((p.x+p.z)*0.4+uT*2.3)*0.024 + cos(p.z*0.21 - uT*1.6 + p.x*0.05)*0.009;
        float dz = cos(p.z*0.21-uT*1.6+p.x*0.05)*0.038 + cos((p.x+p.z)*0.4+uT*2.3)*0.024;
        vN = normalize(vec3(-dx, 1.0, -dz)); vW = p;
        vec4 mvPosition = viewMatrix * vec4(p,1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `${NOISE_GLSL}
      uniform float uT, shore; uniform vec3 deep, shallow, sky, sunDir, sunCol; varying vec3 vW; varying vec3 vN;
      #include <fog_pars_fragment>
      void main(){
        vec3 V = normalize(cameraPosition - vW);
        vec3 N = normalize(vN + vec3(vnoise(vW.xz*0.8+uT*0.5)-0.5, 0.0, vnoise(vW.zx*0.8-uT*0.4)-0.5)*0.15);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
        float depth = clamp((vW.z - shore) / 30.0, 0.0, 1.0);
        vec3 col = mix(shallow, deep, depth);
        col = mix(col, sky, fres * 0.75);
        vec3 H = normalize(sunDir + V);
        col += sunCol * pow(max(dot(N, H), 0.0), 220.0) * 3.0;
        float foam = smoothstep(4.0, 0.0, vW.z - shore) * (0.55 + 0.45 * sin(vW.x * 0.5 + uT * 2.0 + vnoise(vW.xz)*4.0));
        col = mix(col, vec3(0.95,0.92,0.85), clamp(foam, 0.0, 1.0) * 0.6);
        gl_FragColor = vec4(col, 0.94);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  return new THREE.Mesh(geo, mat);
}

export function lavaMaterial(hotA = 0xff7a24, hotB = 0xffcf60, crust = 0x4a2e26) {
  const L = (c, k) => new THREE.Vector3(...new THREE.Color(c).toArray()).multiplyScalar(k);
  return new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, hA: { value: arguments.length ? L(hotA, 1) : new THREE.Vector3(1.05, 0.2, 0.02) }, hB: { value: arguments.length ? L(hotB, 1.5) : new THREE.Vector3(1.6, 0.62, 0.12) }, cr: { value: arguments.length ? L(crust, 1) : new THREE.Vector3(0.08, 0.03, 0.02) } }]),
    vertexShader: `varying vec2 vW;
#include <fog_pars_vertex>
void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `${NOISE_GLSL}
      uniform float uT; uniform vec3 hA, hB, cr; varying vec2 vW;
      #include <fog_pars_fragment>
      void main(){
        vec2 p = vW * 0.25;
        float n = fbm(p + vec2(uT*0.05, uT*0.08)) ;
        float n2 = fbm(p*2.5 - vec2(uT*0.12, 0.0));
        float crust = smoothstep(0.42, 0.62, n * 0.7 + n2 * 0.5);
        vec3 hot = mix(hA, hB, n2);
        vec3 col = mix(hot, cr, crust);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** rolling cloud tops seen from above, for chapters in the sky */
export function makeCloudSea([low, high], sunDir) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, lo: { value: new THREE.Color(low) }, hi: { value: new THREE.Color(high) }, sd: { value: sunDir.clone() } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${NOISE_GLSL}
      uniform float uT; uniform vec3 lo, hi, sd; varying vec3 vW;
      void main(){ vec2 p = vW.xz * 0.03 + vec2(uT * 0.02, uT * 0.008);
        float w = fbm(p * 1.4 + 4.0), a = fbm(p + w * 0.9), b = fbm(p + w * 0.9 + sd.xz * 0.07);
        float lit = clamp(0.5 + (a - b) * 4.5, 0.0, 1.0);
        vec3 c = mix(lo, hi, clamp(a * 0.9 + lit * 0.45 - 0.15, 0.0, 1.0));
        float d = length(vW.xz - cameraPosition.xz); c = mix(c, hi, smoothstep(90.0, 420.0, d) * 0.85);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), m); mesh.frustumCulled = false; mesh.renderOrder = -8; return mesh;
}

export function fireWallMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uA: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `${NOISE_GLSL}
      uniform float uT, uA; varying vec2 vUv;
      void main(){ vec2 p = vec2(vUv.x * 10.0, vUv.y * 2.5 - uT * 1.8);
        float f = fbm(p) * 0.7 + fbm(p * 2.2) * 0.5;
        float a = smoothstep(0.3, 0.9, f + (1.0 - vUv.y) * 0.7 - vUv.y * 0.4) * (1.0 - vUv.y) * uA;
        vec3 c = mix(vec3(1.0, 0.22, 0.03), vec3(1.0, 0.8, 0.35), f * (1.0 - vUv.y));
        gl_FragColor = vec4(c * 1.15, a * 0.9);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
 }`,
  });
}

// ------------------------------------------------------------------ terrain
/**
 * Height-field ground. weightFn fills [sand, grass, cliff, ash] per vertex; the shader blends four scanned
 * PBR surfaces with height-aware transitions, two-scale sampling to hide tiling, and side-projected cliffs.
 */
export function makeTerrain(heightFn, weightFn, bounds, seg, mat) {
  const w = bounds.x1 - bounds.x0, d = bounds.z1 - bounds.z0;
  const sx = Math.max(16, Math.round(w / seg)), sz = Math.max(16, Math.round(d / seg));
  const geo = new THREE.PlaneGeometry(w, d, sx, sz);
  geo.rotateX(-Math.PI / 2);
  geo.translate(bounds.x0 + w / 2, 0, bounds.z0 + d / 2);
  const pos = geo.attributes.position, wt = new Float32Array(pos.count * 4), out = [0, 0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = heightFn(x, z);
    pos.setY(i, h);
    weightFn(x, z, h, out);
    wt.set(out, i * 4);
  }
  geo.setAttribute('aW', new THREE.BufferAttribute(wt, 4));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

export function terrainMaterial(T, detail = true) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, map: T.sand.map, normalMap: detail ? T.sand.normalMap : null });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tGrass: { value: T.grass.map }, tCliff: { value: T.cliff.map }, tAsh: { value: T.ash.map }, nGrass: { value: T.grass.normalMap }, nCliff: { value: T.cliff.normalMap }, nAsh: { value: T.ash.normalMap } });
    s.vertexShader = 'attribute vec4 aW; varying vec4 vWt; varying vec3 vP; varying vec3 vNw;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWt = aW; vP = position; vNw = normal;');
    s.fragmentShader = `varying vec4 vWt; varying vec3 vP; varying vec3 vNw; uniform sampler2D tGrass, tCliff, tAsh, nGrass, nCliff, nAsh; vec4 gW; vec3 gB;
      vec3 two(sampler2D t, vec2 uv){ return mix(texture2D(t, uv).rgb, texture2D(t, uv * 0.37 + 0.31).rgb, 0.42); }
      vec3 tri(sampler2D t, float k){ return texture2D(t, vP.zy * k).rgb * gB.x + texture2D(t, vP.xz * k).rgb * gB.y + texture2D(t, vP.xy * k).rgb * gB.z; }
      ` + s.fragmentShader
      .replace('#include <map_fragment>', `
        gB = pow(abs(normalize(vNw)), vec3(4.0)); gB /= gB.x + gB.y + gB.z;
        vec3 cS = two(map, vP.xz * 0.24) * vec3(1.32, 1.2, 1.02), cG = two(tGrass, vP.xz * 0.22) * vec3(1.1, 1.1, 0.9), cC = tri(tCliff, 0.105) * vec3(1.16, 1.14, 1.08), cA = two(tAsh, vP.xz * 0.2) * 0.9;
        cC = mix(cC, tri(tCliff, 0.031) * 1.25, 0.4);
        gW = vWt * (0.35 + vec4(dot(cS, vec3(0.33)), dot(cG, vec3(0.33)) * 1.15, dot(cC, vec3(0.33)), dot(cA, vec3(0.33)) * 1.6));
        float mx = max(max(gW.x, gW.y), max(gW.z, gW.w)); gW = max(gW - mx + 0.16, 0.0); gW /= gW.x + gW.y + gW.z + gW.w;
        diffuseColor.rgb = cS * gW.x + cG * gW.y + cC * gW.z + cA * gW.w;
        float wet = smoothstep(0.12, -0.35, vP.y) * vWt.x; diffuseColor.rgb *= 1.0 - wet * 0.45;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.95, 0.28, wet);')
      .replace('#include <normal_fragment_maps>', detail ? `
        vec3 nm = (texture2D(normalMap, vP.xz * 0.24).xyz * 2.0 - 1.0) * gW.x * (1.0 - wet * 0.7) + (texture2D(nGrass, vP.xz * 0.22).xyz * 2.0 - 1.0) * gW.y + (tri(nCliff, 0.105) * 2.0 - 1.0) * gW.z + (texture2D(nAsh, vP.xz * 0.2).xyz * 2.0 - 1.0) * gW.w;
        vec3 wn = normalize(vNw); vec3 tx = normalize(cross(vec3(0.0, 0.0, 1.0), wn) + vec3(1e-4)); tx = normalize(vec3(1.0, 0.0, 0.0) - wn * wn.x); vec3 tz = cross(tx, wn);
        normal = normalize((viewMatrix * vec4(normalize(wn + (tx * nm.x + tz * nm.y) * 0.95), 0.0)).xyz);` : '');
  };
  m.customProgramCacheKey = () => 'terrain' + detail;
  return m;
}

// ------------------------------------------------------------------ props
const O = new THREE.Object3D();

export class PropKit {
  constructor(assets) { this.A = assets; this.M = assets.mat; }

  /** place one modelled piece (all its material parts) as a group */
  piece(name, lib = this.A.arch) {
    const g = new THREE.Group();
    for (const p of lib[name]) {
      const m = new THREE.Mesh(p.geometry, this.A.slots[p.mat] || this.M.stone);
      m.castShadow = m.receiveShadow = true; m.userData.slot = p.mat; g.add(m);
    }
    return g;
  }
  /** many copies of one piece: one instanced draw per material */
  scatter(name, items, { lib = this.A.arch, mat = null, shadow = true, cell = 0 } = {}) {
    const g = new THREE.Group();
    if (!items.length) return g;
    // split long scatters along Z so off-screen stretches are frustum-culled
    const groups = new Map();
    for (const it of items) { const k = cell ? Math.floor(it.z / cell) : 0; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); }
    for (const list of groups.values()) for (const p of lib[name]) {
      const m = new THREE.InstancedMesh(p.geometry, mat || this.A.slots[p.mat], list.length);
      list.forEach((it, i) => {
        O.position.set(it.x, it.y || 0, it.z); O.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ');
        O.scale.set((it.s ?? 1) * (it.sx ?? 1), (it.s ?? 1) * (it.sy ?? 1), (it.s ?? 1) * (it.sz ?? it.sx ?? 1)); O.updateMatrix(); m.setMatrixAt(i, O.matrix);
      });
      m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); g.add(m);
    }
    return g;
  }

  /** Doric columns. items: [{x,z,broken,rot}] sized for a shaft radius r and shaft height h */
  columns(items, mat, r = 0.55, h = 6, y = 0) {
    const g = new THREE.Group(), sy = (h + 0.9) / 6.9, sx = r / 0.55, by = { colA: [], colB: [], colC: [], colD: [] };
    items.forEach((it, i) => by[it.broken ? (it.broken < 0.5 ? 'colC' : 'colD') : i % 2 ? 'colA' : 'colB'].push({ x: it.x, y, z: it.z, sx, sy, ry: it.rot ?? (i * 1.57) }));
    for (const k in by) g.add(this.scatter(k, by[k], { cell: 40 }));
    return g;
  }
  fallenDrums(list, r = 0.55) { return this.scatter('drumA', list.map((d) => ({ x: d.x, y: r * 0.9, z: d.z, ry: d.rot, rz: Math.PI / 2 }))); }

  amphora() { return this.piece('amphora'); }
  chest() { const g = this.piece('chest'), lid = this.piece('chestLid'); lid.position.set(0, 0.6, -0.35); g.add(lid); g.userData.lid = lid; return g; }
  brazier() { return this.piece('brazier'); }
  stele() {
    const g = this.piece('stele');
    g.children.forEach((m) => { if (m.userData.slot === 'glyph') { m.material = m.material.clone(); g.userData.glyphs = m; } });
    return g;
  }
  ship() { return this.piece('ship'); }
  tholos(mat) {
    const g = this.piece('tholos'), ring = [];
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + 0.31; ring.push({ x: Math.sin(a) * 3.35, z: Math.cos(a) * 3.35, broken: 0, rot: a }); }
    g.add(this.columns(ring, mat, 0.27, 3.93, 0.8));
    return g;
  }
  olive(scale = 1) { const g = this.piece('trunk', this.A.tree); g.add(this.piece('limbs', this.A.tree), this.piece('leaves', this.A.tree)); g.scale.setScalar(scale); return g; }

  /** wind-blown grass tufts: curved blades merged into one tuft, instanced in chunks */
  grass(items) {
    const geo = this.A.geometry('tuft', () => {
      const P = [], Nn = [], C = [], I = []; let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let b = 0; b < 16; b++) {
        const a = r() * 6.28, d = r() * 0.16, h = 0.28 + r() * 0.34, lean = 0.08 + r() * 0.26, w = 0.011 + r() * 0.009, o = P.length / 3, dx = Math.cos(a), dz = Math.sin(a), yl = r();
        for (let k = 0; k < 4; k++) { const t = k / 3, ww = w * (1 - t * t), x = dx * (d + lean * t * t), z = dz * (d + lean * t * t), c = 0.35 + t * 0.75; for (const q of [-1, 1]) { P.push(x - dz * ww * q, h * t, z + dx * ww * q); Nn.push(dx * 0.3, 0.9, dz * 0.3); C.push(c * (0.42 + yl * 0.2), c * (0.36 + yl * 0.05), c * 0.16); } if (k < 3) I.push(o + k * 2, o + k * 2 + 1, o + k * 2 + 2, o + k * 2 + 1, o + k * 2 + 3, o + k * 2 + 2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
    });
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
    mat.onBeforeCompile = (s) => { s.uniforms.uWind = WIND; s.vertexShader = 'uniform float uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = instanceMatrix[3].xyz; float gs = sin(uWind * 1.9 + ip.x * 0.6 + ip.z * 0.45) + 0.4 * sin(uWind * 5.0 + ip.x * 3.0); transformed.x += gs * 0.11 * position.y; transformed.z += gs * 0.05 * position.y;`); };
    const g = new THREE.Group(), cells = new Map();
    for (const it of items) { const k = Math.floor(it.z / 24); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(it); }
    for (const list of cells.values()) { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((it, i) => { O.position.set(it.x, it.y, it.z); O.rotation.set(0, it.ry, 0); O.scale.setScalar(it.s); O.updateMatrix(); m.setMatrixAt(i, O.matrix); }); m.receiveShadow = true; m.computeBoundingSphere(); g.add(m); }
    return g;
  }

  laurel(glow = true) {
    const g = new THREE.Group();
    const leaf = this.A.geometry('leaf', () => { const s = new THREE.SphereGeometry(0.06, 12, 8); s.scale(0.45, 1.25, 0.14); const p = s.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + p.getY(i) ** 2 * 2.4); s.computeVertexNormals(); return s; });
    const n = 44, m = new THREE.InstancedMesh(leaf, this.M.gold, n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 1.8 + 0.6, side = i % 2 ? 1 : -1, r = 0.32 + side * 0.028;
      O.position.set(Math.cos(a) * r, Math.sin(a) * r, side * 0.022); O.rotation.set(0, 0, a + side * 0.55); O.scale.setScalar(1); O.updateMatrix(); m.setMatrixAt(i, O.matrix);
    }
    g.add(m, new THREE.Mesh(this.A.geometry('laurelRing', () => new THREE.TorusGeometry(0.32, 0.013, 8, 48, Math.PI * 1.8).rotateZ(0.6)), this.M.gold));
    if (glow) { const l = new Emitter(0xffc860, 2.5, 5, 2); g.add(l); }
    return g;
  }
}
