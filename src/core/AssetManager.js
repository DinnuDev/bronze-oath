import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadClips } from '../characters/Rig.js';

// Loads the Blender-authored GLBs, baked character atlases, tiling PBR surfaces and animation data,
// and builds the shared materials. Files live in public/models and are precached for offline play.

const BASE = './models/';
const CHARACTERS = ['hero', 'raider', 'bone', 'sentinel', 'harpy', 'cyclops'];
const SURFACES = ['marble', 'stoneB', 'wood', 'cloth', 'sand', 'damp', 'grass', 'cliff', 'ash', 'basalt', 'paving'];

export class AssetManager {
  constructor(renderer, preset) {
    this.renderer = renderer;
    this.preset = preset;
    this.tex = {}; this.mat = {}; this.geo = new Map(); this.chars = {}; this.gear = {}; this.arch = {}; this.rocks = {}; this.tree = {}; this.titans = {};
    this.maxAniso = Math.min(preset.aniso || 4, renderer.capabilities.getMaxAnisotropy());
    this.gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); this.tl = new THREE.TextureLoader();
  }

  geometry(key, make) {
    let g = this.geo.get(key);
    if (!g) { g = make(); this.geo.set(key, g); }
    return g;
  }

  async texture(file, srgb = false, repeat = true) {
    // phones load the ready-made smaller copy; the full size only where the preset wants it (or in dev, where copies don't exist)
    const max = this.preset.maxTex; let t;
    if (max && max < 2048 && this.variants !== false) {
      try { t = await this.tl.loadAsync(`${BASE}v${max}/${file}.webp`); } catch { this.variants = false; }
    }
    if (!t) { t = await this.tl.loadAsync(BASE + file + '.webp'); this.cap(t); }
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.flipY = false; t.anisotropy = this.maxAniso;
    return t;
  }
  /** shrink a texture to the preset's size limit before it reaches the GPU (a 2048² map is 22 MB, 512² is 1.4 MB) */
  cap(t) {
    const max = this.preset.maxTex, im = t.image;
    if (!max || !im || !im.width || Math.max(im.width, im.height) <= max) return t;
    // fallback only (dev server): if the browser will not give a drawing canvas, keep the full texture rather than lose it
    try {
      const s = max / Math.max(im.width, im.height), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.width * s)); c.height = Math.max(1, Math.round(im.height * s));
      const x = c.getContext('2d'); if (!x) return t;
      x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
      t.image = c; t.needsUpdate = true;
    } catch { /* keep the original */ }
    return t;
  }
  async surface(name) {
    const [map, normalMap, orm] = await Promise.all([this.texture(`t_${name}_col`, true), this.texture(`t_${name}_nor`), this.texture(`t_${name}_orm`)]);
    this.tex[name] = { map, normalMap, orm };
  }
  async atlas(name, emissive) {
    const [map, normalMap, orm, emi] = await Promise.all([this.texture(`${name}_col`, true, false), this.texture(`${name}_nor`, false, false), this.texture(`${name}_orm`, false, false), emissive ? this.texture(`${name}_emi`, true, false) : null]);
    const m = new THREE.MeshStandardMaterial({ map, normalMap, aoMap: orm, roughnessMap: orm, metalnessMap: orm, metalness: 1, roughness: 1.25 });
    if (emi) { m.emissiveMap = emi; m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = 3; }
    return m;
  }

  /** a giant's body is only fetched with its own chapter, and let go again afterwards */
  async loadTitan(n) {
    if (!n || this.titans[n]) return;
    const one = n === 'wyrm', f = 'titan_' + n, [g, material, meta] = await Promise.all([this.gltf.loadAsync(`${BASE}${f}${!one && this.preset.enemyLod ? '_lo' : ''}.glb`), this.atlas(f, true), one ? null : fetch(`${BASE}${f}.json`).then((r) => r.json())]);
    const parts = {}; let sk; g.scene.traverse((o) => { if (o.isSkinnedMesh) sk = o; else if (o.isMesh) parts[o.name] = o.geometry; });
    this.titans[n] = one ? { parts, material } : { meta, material, geometry: sk.geometry, joints: sk.skeleton.bones.map((b) => b.name) };
  }
  /** fetch the giants of the other chapters quietly, so the whole game still works offline after the first sitting */
  async warmTitans(list) { for (const n of list) for (const f of n === 'wyrm' ? ['.glb'] : [this.preset.enemyLod ? '_lo.glb' : '.glb', '.json']) await fetch(`${BASE}titan_${n}${f}`).then((r) => r.arrayBuffer()).catch(() => {}); for (const n of list) for (const t of ['col', 'nor', 'orm', 'emi']) await fetch(`${BASE}titan_${n}_${t}.webp`).then((r) => r.arrayBuffer()).catch(() => {}); }
  freeTitans(keep) { for (const k of Object.keys(this.titans)) if (k !== keep) this.freeTitan(k); }
  freeTitan(n) {
    const t = this.titans[n]; if (!t) return; delete this.titans[n]; const m = t.material;
    for (const x of [m.map, m.normalMap, m.aoMap, m.emissiveMap, m, ...(t.parts ? Object.values(t.parts) : [t.geometry])]) x?.dispose();
  }

  async build(onStep) {
    const jobs = [];
    const job = (label, p) => jobs.push(p.then(() => { done++; onStep?.(done / jobs.length, label); }));
    let done = 0;
    job('motion', Promise.all([fetch(BASE + 'anims.json').then((r) => r.json()), fetch(BASE + 'anims.bin').then((r) => r.arrayBuffer())]).then(([m, b]) => loadClips(m, b)));
    for (const n of CHARACTERS) {
      job(n === 'hero' ? 'the hero' : 'the enemy', (async () => {
        const file = (n === 'hero' ? this.preset.heroLod : this.preset.enemyLod) ? `${n}_lo` : n;
        const meta = await fetch(`${BASE}${n}.json`).then((r) => r.json());
        const [g, material] = await Promise.all([this.gltf.loadAsync(`${BASE}${file}.glb`), this.atlas(n, meta.emit)]);
        let sk; g.scene.traverse((o) => { if (o.isSkinnedMesh) sk = o; });
        rimLight(material, n === 'hero' ? 0.55 : 0.4);
        if (n === 'harpy') { material.side = THREE.DoubleSide; }
        const rig = (geometry) => ({ meta, material, geometry, joints: sk.skeleton.bones.map((b) => b.name) });
        this.chars[n] = rig(sk.geometry);
        if (n === 'hero') { // the marble guardians share the hero's body at background detail
          let lo = sk; (await this.gltf.loadAsync(`${BASE}statue.glb`)).scene.traverse((o) => { if (o.isSkinnedMesh) lo = o; });
          this.chars.statue = { ...rig(lo.geometry), joints: lo.skeleton.bones.map((b) => b.name) };
        }
      })());
    }
    job('weapons', Promise.all([this.gltf.loadAsync(BASE + 'gear.glb'), this.atlas('gear', true)]).then(([g, material]) => {
      rimLight(material, 0.4);
      g.scene.traverse((o) => { if (o.isMesh) this.gear[o.name] = { geometry: o.geometry, material }; });
    }));
    for (const s of SURFACES) job('stone and sand', this.surface(s));
    const lib = (file, dst) => Promise.all([this.gltf.loadAsync(BASE + file + '.glb'), fetch(BASE + file + '.json').then((r) => r.json())]).then(([g, slots]) => {
      // nodes may hold several primitives (one per material)
      for (const node of g.scene.children) {
        const prims = [];
        node.traverse((o) => { if (o.isMesh) { o.geometry.userData.shared = true; prims.push({ geometry: o.geometry, mat: slots[node.name][prims.length] }); } });
        dst[node.name] = prims;
      }
    });
    job('the temple', lib(this.preset.archLod ? 'arch_lo' : 'arch', this.arch)); job('the cliffs', lib('rocks', this.rocks)); job('olive trees', lib('tree', this.tree));
    job('pottery', Promise.all([this.texture('t_pot', true), this.texture('t_sail', true), this.texture('leaf', true, false), this.texture('bark_col', true), this.texture('bark_nor')]).then(([pot, sail, leaf, bark, barkN]) => Object.assign(this.tex, { pot, sail, leaf, bark, barkN })));
    job('boulders', Promise.all(['rockA', 'rockB', 'rockC', 'cliffA', 'cliffB'].map((n) => this.atlas(n).then((m) => { m.metalness = 0; m.metalnessMap = null; m.normalMap.wrapS = m.normalMap.wrapT = THREE.RepeatWrapping; this.mat[n] = m; }))));
    await Promise.all(jobs);
    if (this.preset.archLod) {
      for (const n of ['cliffA', 'cliffB']) this.rocks[n] = this.rocks[n + '_lo'];
      for (const n of ['rockA', 'rockB', 'rockC']) this.rocks[n] = this.rocks[n + '_mid'];
    }
    this.buildMaterials();
  }

  buildMaterials() {
    const T = this.tex, M = this.mat;
    const std = (o) => new THREE.MeshStandardMaterial(o);
    // arch pieces carry baked ambient occlusion in their vertex colours
    const tiled = (s, o = {}) => std({ map: T[s].map, normalMap: T[s].normalMap, roughnessMap: T[s].orm, roughness: 1, metalness: 0, vertexColors: true, ...o });
    Object.assign(M, {
      marble: tiled('marble', { color: new THREE.Color(1.5, 1.44, 1.34), roughness: 0.82 }),
      stoneB: tiled('stoneB', { color: new THREE.Color(1.5, 1.35, 1.15) }),
      basaltA: tiled('basalt', { color: new THREE.Color(1.7, 1.45, 1.35) }),
      wood: tiled('wood', { color: new THREE.Color(1.0, 0.85, 0.72) }),
      woodDark: tiled('wood', { color: new THREE.Color(0.5, 0.4, 0.34) }),
      roof: tiled('stoneB', { color: new THREE.Color(1.7, 0.72, 0.42) }),
      hide: std({ color: 0x8a6a4a, roughness: 0.95, normalMap: T.cloth.normalMap, vertexColors: true, side: THREE.DoubleSide }),
      rope: std({ color: 0x6b5232, roughness: 0.95 }),
      bronzeT: std({ color: 0xa8682c, metalness: 1, roughness: 0.38, vertexColors: true, normalMap: T.basalt.normalMap, normalScale: new THREE.Vector2(0.25, 0.25) }),
      bronzeDoor: std({ color: 0x5a4a2c, metalness: 0.9, roughness: 0.5, vertexColors: true, normalMap: T.basalt.normalMap, normalScale: new THREE.Vector2(0.5, 0.5) }),
      goldT: std({ color: 0xffc058, metalness: 1, roughness: 0.28, vertexColors: true }),
      gold: std({ color: 0xffc860, metalness: 1, roughness: 0.22 }),
      iron: std({ color: 0x55504a, metalness: 0.9, roughness: 0.5 }),
      pot: std({ map: T.pot, roughness: 0.42, vertexColors: true }),
      potH: std({ color: 0x1c130e, roughness: 0.42 }),
      sail: std({ map: T.sail, normalMap: T.cloth.normalMap, roughness: 0.95, side: THREE.DoubleSide }),
      shieldRed: std({ color: 0x5a1410, roughness: 0.6, metalness: 0.2, vertexColors: true }),
      black: std({ color: 0x0c0a09, roughness: 0.4 }), white: std({ color: 0xcfc2a6, roughness: 0.7 }),
      glyph: std({ color: 0x2a211a, roughness: 1, emissive: 0xffb050, emissiveIntensity: 0 }),
      coal: std({ color: 0x1a1412, roughness: 1, emissive: 0xff4a08, emissiveIntensity: 1.6 }),
      bark: std({ map: T.bark, normalMap: T.barkN, roughness: 0.95 }),
      leaf: std({ map: T.leaf, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.7, color: new THREE.Color(1.5, 1.5, 1.3) }),
      stone: std({ color: 0x8d8172, roughness: 0.95, map: T.cliff.map, normalMap: T.cliff.normalMap }),
      crimson: std({ color: new THREE.Color(0.42, 0.035, 0.03), map: T.cloth.map, roughness: 0.95, normalMap: T.cloth.normalMap, normalScale: new THREE.Vector2(1.4, 1.4), side: THREE.DoubleSide }),
      wallCrack: tiled('stoneB', { color: new THREE.Color(1.15, 1.0, 0.82) }),
    });
    M.leaf.shadowSide = THREE.DoubleSide;
    for (const k of ['rockA', 'rockB', 'rockC', 'cliffA', 'cliffB']) M[k].color.setRGB(0.86, 0.93, 1.02);
    M.banner = M.sail;
    windSway(M.leaf);
    // how the Blender material slots map to game materials
    this.slots = { marble: M.marble, stoneB: M.stoneB, basalt: M.basaltA, wood: M.wood, woodDark: M.woodDark, roof: M.roof, hide: M.hide, rope: M.rope, bronze: M.bronzeT, bronzeDoor: M.bronzeDoor, gold: M.goldT, iron: M.iron, pot: M.pot, potH: M.potH, sail: M.sail, banner: M.sail, shieldRed: M.shieldRed, black: M.black, white: M.white, glyph: M.glyph, coal: M.coal, bark: M.bark, leaf: M.leaf, rockA: M.rockA, rockB: M.rockB, rockC: M.rockC, cliffA: M.cliffA, cliffB: M.cliffB, rockA_lo: M.rockA, rockB_lo: M.rockB, rockC_lo: M.rockC, rockA_mid: M.rockA, rockB_mid: M.rockB, rockC_mid: M.rockC, cliffA_lo: M.cliffA, cliffB_lo: M.cliffB };
  }
}

/** warm back-light so figures separate from the background */
function rimLight(m, amount) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor, 0.36, 1.0);').replace('#include <opaque_fragment>', `
      float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.5);
      outgoingLight += vec3(1.0, 0.72, 0.46) * rim * ${amount.toFixed(2)} * (0.35 + 0.65 * saturate(normal.y * 0.5 + 0.5)) * 0.6;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'rim' + amount;
}

export const WIND = { value: 0 };
function windSway(m) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uWind = WIND;
    s.vertexShader = 'uniform float uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float sw = sin(uWind * 1.7 + position.x * 2.3 + position.z * 1.9) * 0.035 + sin(uWind * 4.1 + position.y * 5.0) * 0.012;
      transformed.x += sw * position.y * 0.5; transformed.z += sw * position.y * 0.35;`);
  };
}
