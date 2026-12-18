import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
      sunDir: { value: cfg.sunDir.clone().normalize() }, sunCol: { value: new THREE.Color(cfg.sun) }, uT: { value: 0 }, cloud: { value: new THREE.Color(cfg.cloud) },
    },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: `${NOISE_GLSL}
      uniform vec3 top, hor, low, sunDir, sunCol, cloud; uniform float uT; varying vec3 vD;
      void main(){
        float y = vD.y;
        vec3 c = y > 0.0 ? mix(hor, top, pow(clamp(y,0.0,1.0), 0.55)) : mix(hor, low, pow(clamp(-y,0.0,1.0), 0.4));
        float s = max(dot(vD, sunDir), 0.0);
        c += sunCol * (pow(s, 900.0) * 30.0 + pow(s, 14.0) * 0.5 + pow(s, 3.0) * 0.18);
        if (y > 0.0) {
          vec2 uv = vD.xz / (y + 0.12) * 1.6 + vec2(uT * 0.01, 0.0);
          float cl = smoothstep(0.5, 0.85, fbm(uv));
          vec3 cc = mix(cloud, sunCol * 1.4, pow(s, 4.0) * 0.8);
          c = mix(c, cc, cl * smoothstep(0.0, 0.25, y) * 0.75);
        }
        gl_FragColor = vec4(c, 1.0);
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
        #include <fog_fragment>
      }`,
  });
  return new THREE.Mesh(geo, mat);
}

export function lavaMaterial() {
  return new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 } }]),
    vertexShader: `varying vec2 vW;
#include <fog_pars_vertex>
void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `${NOISE_GLSL}
      uniform float uT; varying vec2 vW;
      #include <fog_pars_fragment>
      void main(){
        vec2 p = vW * 0.25;
        float n = fbm(p + vec2(uT*0.05, uT*0.08)) ;
        float n2 = fbm(p*2.5 - vec2(uT*0.12, 0.0));
        float crust = smoothstep(0.42, 0.62, n * 0.7 + n2 * 0.5);
        vec3 hot = mix(vec3(1.05,0.2,0.02), vec3(1.6,0.62,0.12), n2);
        vec3 col = mix(hot, vec3(0.08,0.03,0.02), crust);
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }`,
  });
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
        gl_FragColor = vec4(c * 1.15, a * 0.9); }`,
  });
}

// ------------------------------------------------------------------ terrain
export function makeTerrain(heightFn, colorFn, bounds, seg, mat) {
  const w = bounds.x1 - bounds.x0, d = bounds.z1 - bounds.z0;
  const sx = Math.max(16, Math.round(w / seg)), sz = Math.max(16, Math.round(d / seg));
  const geo = new THREE.PlaneGeometry(w, d, sx, sz);
  geo.rotateX(-Math.PI / 2);
  geo.translate(bounds.x0 + w / 2, 0, bounds.z0 + d / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightFn(x, z);
    pos.setY(i, h);
    colorFn(x, z, h, c);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

// ------------------------------------------------------------------ props
export class PropKit {
  constructor(assets) {
    this.A = assets; this.M = assets.mat;
  }

  flutedShaft(r = 0.55, h = 6) {
    return this.A.geometry(`shaft${r},${h}`, () => {
      const g = new THREE.CylinderGeometry(r * 0.86, r, h, 40, 6, false);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
        const a = Math.atan2(z, x), rr = Math.hypot(x, z);
        if (Math.abs(Math.abs(y) - h / 2) < 1e-4 && rr < r * 0.5) continue;
        const f = 1 - 0.045 * Math.pow(Math.abs(Math.cos(a * 10)), 0.6);
        p.setX(i, x * f); p.setZ(i, z * f);
      }
      g.computeVertexNormals(); g.translate(0, h / 2, 0); return g;
    });
  }
  capital(r = 0.55) {
    return this.A.geometry(`capital${r}`, () => {
      const ech = new THREE.LatheGeometry([[r * 0.85, 0], [r * 1.05, 0.12], [r * 1.25, 0.28], [r * 1.25, 0.32]].map(([a, b]) => new THREE.Vector2(a, b)), 32);
      const abacus = new THREE.BoxGeometry(r * 2.7, 0.24, r * 2.7); abacus.translate(0, 0.44, 0);
      return mergeGeometries([ech.toNonIndexed(), abacus.toNonIndexed()]);
    });
  }
  columnBase(r = 0.55) {
    return this.A.geometry(`cbase${r}`, () => {
      const g = new THREE.LatheGeometry([[0, 0], [r * 1.35, 0], [r * 1.35, 0.18], [r * 1.15, 0.26], [r * 1.05, 0.34], [0, 0.34]].map(([a, b]) => new THREE.Vector2(a, b)), 32);
      return g;
    });
  }

  /** Instanced columns. items: [{x,z,h,broken,r,tilt}] returns group */
  columns(items, mat, r = 0.55, h = 6) {
    const g = new THREE.Group();
    const shaft = new THREE.InstancedMesh(this.flutedShaft(r, h), mat, items.length);
    const cap = new THREE.InstancedMesh(this.capital(r), mat, items.length);
    const base = new THREE.InstancedMesh(this.columnBase(r), mat, items.length);
    const o = new THREE.Object3D();
    let ci = 0;
    items.forEach((it, i) => {
      const sh = it.broken ? it.broken : 1;
      o.position.set(it.x, 0.32, it.z); o.rotation.set(it.tilt || 0, it.rot || 0, 0); o.scale.set(1, sh, 1); o.updateMatrix();
      shaft.setMatrixAt(i, o.matrix);
      o.position.set(it.x, 0, it.z); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix();
      base.setMatrixAt(i, o.matrix);
      if (!it.broken) { o.position.set(it.x, 0.32 + h, it.z); o.updateMatrix(); cap.setMatrixAt(ci++, o.matrix); }
    });
    cap.count = ci;
    for (const m of [shaft, cap, base]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
    return g;
  }

  fallenDrums(list, mat, r = 0.55) {
    const geo = this.flutedShaft(r, 1.3);
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    const o = new THREE.Object3D();
    list.forEach((d, i) => { o.position.set(d.x, r * 0.9, d.z); o.rotation.set(0, d.rot, Math.PI / 2); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  rocks(list, mat, seed = 1) {
    const geos = [0, 1, 2].map((k) => this.A.geometry('rock' + k, () => {
      const g = new THREE.IcosahedronGeometry(1, 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i));
        const n = 1 + 0.25 * Math.sin(v.x * 3.1 + k * 2) * Math.cos(v.y * 2.7 + k) + 0.15 * Math.sin(v.z * 5.3 + k * 3);
        v.multiplyScalar(n); v.y *= 0.7; p.setXYZ(i, v.x, v.y, v.z);
      }
      g.computeVertexNormals(); return g;
    }));
    const group = new THREE.Group();
    geos.forEach((geo, k) => {
      const mine = list.filter((_, i) => (i + seed) % 3 === k);
      if (!mine.length) return;
      const m = new THREE.InstancedMesh(geo, mat, mine.length);
      const o = new THREE.Object3D();
      mine.forEach((r, i) => { o.position.set(r.x, r.y ?? 0, r.z); o.rotation.set(r.rx || 0, r.ry || 0, 0); o.scale.set(r.s, r.s * (r.sy || 1), r.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
      m.castShadow = true; m.receiveShadow = true; group.add(m);
    });
    return group;
  }

  amphora() {
    // two merged meshes (clay body + handles, painted band) shared by every pot
    const clay = this.A.geometry('amphoraClay', () => {
      const body = new THREE.LatheGeometry([[0.0, 0], [0.12, 0.02], [0.24, 0.25], [0.27, 0.45], [0.2, 0.7], [0.09, 0.82], [0.08, 0.95], [0.12, 1.0]].map(([a, b]) => new THREE.Vector2(a, b)), 18).toNonIndexed();
      const h1 = new THREE.TorusGeometry(0.11, 0.022, 6, 12, Math.PI); h1.rotateZ(-Math.PI / 2); h1.translate(0.12, 0.8, 0);
      const h2 = new THREE.TorusGeometry(0.11, 0.022, 6, 12, Math.PI); h2.rotateZ(Math.PI / 2); h2.translate(-0.12, 0.8, 0);
      return mergeGeometries([body, h1.toNonIndexed(), h2.toNonIndexed()]);
    });
    const band = this.A.geometry('amphoraBand', () => new THREE.CylinderGeometry(0.272, 0.27, 0.12, 18, 1, true).translate(0, 0.45, 0));
    const g = new THREE.Group();
    const a = new THREE.Mesh(clay, this.M.clay); a.castShadow = true;
    g.add(a, new THREE.Mesh(band, this.M.clayBlack));
    return g;
  }

  chest() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(this.A.geometry('chestBody', () => new THREE.BoxGeometry(1.1, 0.6, 0.7).translate(0, 0.3, 0)), this.M.wood);
    const lid = new THREE.Group(); lid.position.set(0, 0.6, -0.35);
    const lidM = new THREE.Mesh(this.A.geometry('chestLid', () => new THREE.CylinderGeometry(0.35, 0.35, 1.1, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 0, 0.35)), this.M.wood);
    lid.add(lidM);
    const trim = new THREE.Mesh(this.A.geometry('chestTrim', () => new THREE.BoxGeometry(1.14, 0.08, 0.74).translate(0, 0.58, 0)), this.M.bronze);
    const lock = new THREE.Mesh(this.A.geometry('chestLock', () => new THREE.BoxGeometry(0.16, 0.2, 0.06)), this.M.gold); lock.position.set(0, 0.55, 0.37);
    body.castShadow = lidM.castShadow = true;
    g.add(body, lid, trim, lock);
    g.userData.lid = lid;
    return g;
  }

  brazier() {
    const g = new THREE.Group();
    const bowl = new THREE.Mesh(this.A.geometry('brazierBowl', () => new THREE.LatheGeometry([[0, 0], [0.3, 0.02], [0.5, 0.25], [0.55, 0.32], [0.5, 0.32], [0.0, 0.12]].map(([a, b]) => new THREE.Vector2(a, b)), 20)), this.M.bronze);
    bowl.position.y = 1.0;
    const leg = this.A.geometry('brazierLeg', () => new THREE.CylinderGeometry(0.03, 0.04, 1.1, 6));
    for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(leg, this.M.bronzeDark); const a = (i / 3) * Math.PI * 2; l.position.set(Math.cos(a) * 0.25, 0.5, Math.sin(a) * 0.25); l.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25); g.add(l); }
    const coals = new THREE.Mesh(this.A.geometry('coals', () => new THREE.SphereGeometry(0.42, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.3, 1)), new THREE.MeshBasicMaterial({ color: 0xff7a20 }));
    coals.position.y = 1.2;
    bowl.castShadow = true;
    g.add(bowl, coals);
    return g;
  }

  stele(mat) {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(this.A.geometry('stele', () => new THREE.BoxGeometry(0.9, 2.2, 0.3).translate(0, 1.1, 0)), mat);
    const top = new THREE.Mesh(this.A.geometry('steleTop', () => { const s = new THREE.Shape(); s.moveTo(-0.55, 0); s.lineTo(0.55, 0); s.lineTo(0, 0.4); s.lineTo(-0.55, 0); const e = new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: false }); e.translate(0, 2.2, -0.17); return e; }), mat);
    const glyphs = new THREE.Mesh(this.A.geometry('glyphs', () => new THREE.PlaneGeometry(0.6, 1.2)), new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.0 }));
    glyphs.position.set(0, 1.25, 0.16);
    slab.castShadow = true; top.castShadow = true;
    g.add(slab, top, glyphs);
    g.userData.glyphs = glyphs;
    return g;
  }

  ship(sailMat) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(this.A.geometry('hull', () => {
      const pts = [];
      for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(Math.sin(t * Math.PI) * 1.8 + 0.05, (t - 0.5) * 14)); }
      const g2 = new THREE.LatheGeometry(pts, 16, Math.PI * 0.5, Math.PI);
      g2.rotateX(Math.PI / 2); g2.scale(1, 0.8, 1); return g2;
    }), this.M.wood);
    hull.material = this.M.wood; hull.castShadow = true;
    hull.rotation.z = Math.PI;
    const mast = new THREE.Mesh(this.A.geometry('mast', () => new THREE.CylinderGeometry(0.1, 0.14, 9, 8).translate(0, 4.5, 0)), this.M.wood);
    mast.position.y = 0.5; mast.rotation.z = 0.15;
    const sail = new THREE.Mesh(this.A.geometry('sail', () => { const p = new THREE.PlaneGeometry(5.5, 4.2, 8, 6); const a = p.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i); a.setZ(i, Math.cos(x / 2.75 * 1.4) * 0.6 + Math.sin(y * 1.3 + x) * 0.12 - (Math.abs(x) > 2 && y < -0.5 ? 0.6 : 0)); } p.computeVertexNormals(); return p; }), sailMat);
    sail.position.set(0.6, 6, 0.3); sail.rotation.set(0, Math.PI / 2, 0.15); sail.castShadow = true;
    const ram = new THREE.Mesh(this.A.geometry('ram', () => new THREE.ConeGeometry(0.35, 1.6, 8).rotateX(Math.PI / 2)), this.M.bronze);
    ram.position.set(0, -0.6, 7.6);
    // oars
    const oars = this.A.geometry('oars', () => {
      const parts = [];
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const o = new THREE.CylinderGeometry(0.03, 0.03, 4, 5); o.rotateZ(s * 1.1); o.translate(s * 2.2, -0.2, -4 + i * 1.3); parts.push(o.toNonIndexed()); }
      return mergeGeometries(parts);
    });
    g.add(new THREE.Mesh(oars, this.M.wood));
    g.add(hull, mast, sail, ram);
    return g;
  }

  tholos(mat) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(this.A.geometry('tholosBase', () => new THREE.CylinderGeometry(4.2, 4.5, 0.5, 40).translate(0, 0.25, 0)), mat);
    const step = new THREE.Mesh(this.A.geometry('tholosStep', () => new THREE.CylinderGeometry(3.8, 4.0, 0.3, 40).translate(0, 0.65, 0)), mat);
    base.receiveShadow = step.receiveShadow = true;
    const ring = [];
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; ring.push({ x: Math.cos(a) * 3.4, z: Math.sin(a) * 3.4, broken: i === 3 ? 0.45 : i === 7 ? 0.7 : 0 }); }
    const cols = this.columns(ring, mat, 0.3, 4.2); cols.position.y = 0.8;
    const roof = new THREE.Mesh(this.A.geometry('tholosRoof', () => { const r = new THREE.TorusGeometry(3.4, 0.3, 8, 40, Math.PI * 1.35); r.rotateX(Math.PI / 2); return r; }), mat);
    roof.position.y = 0.8 + 4.2 + 0.85; roof.castShadow = true;
    g.add(base, step, cols, roof);
    return g;
  }

  laurel(glow = true) {
    const g = new THREE.Group();
    const leaf = this.A.geometry('leaf', () => new THREE.SphereGeometry(0.06, 8, 6).scale(0.45, 1, 0.18));
    const n = 22;
    const m = new THREE.InstancedMesh(leaf, this.M.gold, n);
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 1.8 + 0.6, r = 0.32;
      o.position.set(Math.cos(a) * r, Math.sin(a) * r, (i % 2 ? 0.03 : -0.03));
      o.rotation.set(0, 0, a + (i % 2 ? 0.6 : -0.6));
      o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    }
    g.add(m);
    if (glow) { const l = new THREE.PointLight(0xffc860, 2.5, 5, 2); g.add(l); }
    return g;
  }
}
