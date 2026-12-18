import * as THREE from 'three';

// Generates and caches all procedural textures and shared materials.
// Every asset in the game is original and produced at runtime, so the build ships no
// third-party art. Textures are created once and reused across levels.

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// value noise on a wrapping grid
function makeNoise(size, seed) {
  const r = rng(seed);
  const g = new Float32Array(size * size).map(() => r());
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const i = (a, b) => g[((b % size + size) % size) * size + ((a % size + size) % size)];
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = i(xi, yi), b = i(xi + 1, yi), c = i(xi, yi + 1), d = i(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

function fbm(n, x, y, oct = 5, period = 8) {
  let s = 0, amp = 0.5, f = 1;
  for (let o = 0; o < oct; o++) { s += amp * n(x * f * period, y * f * period); amp *= 0.5; f *= 2; }
  return s;
}

export class AssetManager {
  constructor(renderer) {
    this.renderer = renderer;
    this.tex = {};
    this.mat = {};
    this.geo = new Map();
    this.maxAniso = renderer.capabilities.getMaxAnisotropy();
  }

  geometry(key, make) {
    let g = this.geo.get(key);
    if (!g) { g = make(); this.geo.set(key, g); }
    return g;
  }

  // height function (0..1) -> albedo canvas + normal map
  makeTextureSet(name, size, heightFn, colorFn, { repeat = 1, normalStrength = 2, roughFn = null } = {}) {
    const h = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = heightFn(x / size, y / size);
    const albedo = document.createElement('canvas'); albedo.width = albedo.height = size;
    const nrm = document.createElement('canvas'); nrm.width = nrm.height = size;
    const ac = albedo.getContext('2d'), nc = nrm.getContext('2d');
    const ai = ac.createImageData(size, size), ni = nc.createImageData(size, size);
    let rough = null, ri = null, rc = null;
    if (roughFn) { rough = document.createElement('canvas'); rough.width = rough.height = size; rc = rough.getContext('2d'); ri = rc.createImageData(size, size); }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, v = h[i];
      const [r, g, b] = colorFn(v, x / size, y / size);
      ai.data[i * 4] = r; ai.data[i * 4 + 1] = g; ai.data[i * 4 + 2] = b; ai.data[i * 4 + 3] = 255;
      const hl = h[y * size + ((x - 1 + size) % size)], hr = h[y * size + ((x + 1) % size)];
      const hu = h[((y - 1 + size) % size) * size + x], hd = h[((y + 1) % size) * size + x];
      let nx = (hl - hr) * normalStrength, ny = (hu - hd) * normalStrength, nz = 1;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      ni.data[i * 4] = (nx * 0.5 + 0.5) * 255; ni.data[i * 4 + 1] = (ny * 0.5 + 0.5) * 255; ni.data[i * 4 + 2] = (nz * 0.5 + 0.5) * 255; ni.data[i * 4 + 3] = 255;
      if (ri) { const rv = roughFn(v) * 255; ri.data[i * 4] = rv; ri.data[i * 4 + 1] = rv; ri.data[i * 4 + 2] = rv; ri.data[i * 4 + 3] = 255; }
    }
    ac.putImageData(ai, 0, 0); nc.putImageData(ni, 0, 0); if (rc) rc.putImageData(ri, 0, 0);
    const wrap = (c, srgb) => {
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
      t.anisotropy = Math.min(8, this.maxAniso);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const set = { map: wrap(albedo, true), normalMap: wrap(nrm, false) };
    if (rough) set.roughnessMap = wrap(rough, false);
    this.tex[name] = set;
    return set;
  }

  /** Builds all textures. onStep(fraction, label) is awaited between steps so the loading bar animates. */
  async build(onStep) {
    const steps = [
      ['marble', () => {
        const n = makeNoise(64, 11), n2 = makeNoise(64, 12);
        this.makeTextureSet('marble', 256, (x, y) => {
          const v = fbm(n, x, y, 5, 4);
          return 0.5 + 0.5 * Math.sin((x * 6 + y * 3 + v * 7) * Math.PI);
        }, (v, x, y) => {
          const vein = Math.pow(1 - Math.abs(v * 2 - 1), 10);
          const base = 226 - fbm(n2, x, y, 3, 8) * 26;
          return [base - vein * 70, base - 4 - vein * 72, base - 12 - vein * 70];
        }, { normalStrength: 1.2 });
      }],
      ['stone', () => {
        const n = makeNoise(64, 21);
        this.makeTextureSet('stone', 256, (x, y) => fbm(n, x, y, 6, 6), (v) => {
          const c = 108 + v * 90; return [c * 1.05, c * 0.97, c * 0.86];
        }, { normalStrength: 4, roughFn: (v) => 0.75 + v * 0.25 });
      }],
      ['sand', () => {
        const n = makeNoise(64, 31);
        this.makeTextureSet('sand', 256, (x, y) => fbm(n, x, y, 5, 10) + 0.15 * Math.sin((x + fbm(n, y, x, 2, 3) * 0.2) * 80), (v) => {
          const c = 196 + v * 40; return [c, c * 0.86, c * 0.64];
        }, { normalStrength: 2.5 });
      }],
      ['basalt', () => {
        const n = makeNoise(64, 41);
        this.makeTextureSet('basalt', 256, (x, y) => {
          const v = fbm(n, x, y, 6, 5); return Math.abs(v - 0.5) * 2;
        }, (v) => { const c = 38 + v * 50; return [c * 1.1, c * 0.95, c * 0.9]; }, { normalStrength: 5 });
      }],
      ['bronze', () => {
        const n = makeNoise(64, 51);
        this.makeTextureSet('bronze', 128, (x, y) => fbm(n, x, y, 4, 8), (v) => [180 + v * 50, 118 + v * 36, 56 + v * 20], {
          normalStrength: 0.6, roughFn: (v) => 0.25 + v * 0.35,
        });
      }],
      ['leather', () => {
        const n = makeNoise(64, 61);
        this.makeTextureSet('leather', 128, (x, y) => fbm(n, x, y, 5, 12), (v) => [96 + v * 40, 60 + v * 25, 36 + v * 16], { normalStrength: 2 });
      }],
      ['cloth', () => {
        const n = makeNoise(64, 71);
        this.makeTextureSet('cloth', 128, (x, y) => 0.5 + 0.25 * Math.sin(x * 128 * Math.PI) * Math.sin(y * 128 * Math.PI) + fbm(n, x, y, 3, 6) * 0.4,
          (v) => [255 * (0.62 + v * 0.2), 255 * (0.62 + v * 0.2), 255 * (0.62 + v * 0.2)], { normalStrength: 1.5 });
      }],
      ['skin', () => {
        const n = makeNoise(64, 81);
        this.makeTextureSet('skin', 128, (x, y) => fbm(n, x, y, 4, 14), (v) => [255 * (0.85 + v * 0.15), 255 * (0.85 + v * 0.15), 255 * (0.85 + v * 0.15)], { normalStrength: 0.8 });
      }],
      ['bone', () => {
        const n = makeNoise(64, 91);
        this.makeTextureSet('bone', 128, (x, y) => fbm(n, x, y, 5, 8), (v) => [215 - v * 60, 205 - v * 60, 175 - v * 60], { normalStrength: 2.5 });
      }],
      ['paving', () => {
        const n = makeNoise(64, 101), n2 = makeNoise(64, 102);
        const tiles = 4;
        this.makeTextureSet('paving', 256, (x, y) => {
          const tx = x * tiles, ty = y * tiles + (Math.floor(x * tiles) % 2) * 0.5;
          const fx = tx - Math.floor(tx), fy = ty - Math.floor(ty);
          const edge = Math.min(fx, 1 - fx, fy, 1 - fy);
          const groove = Math.min(1, edge / 0.035);
          return groove * (0.75 + fbm(n, x, y, 4, 8) * 0.25) - fbm(n2, x, y, 3, 16) * 0.1;
        }, (v, x, y) => {
          const tx = Math.floor(x * tiles), ty = Math.floor(y * tiles + (tx % 2) * 0.5);
          const k = ((tx * 7 + ty * 13) % 5) / 5;
          const c = (150 + k * 40) * (0.55 + v * 0.45);
          return [c * 1.04, c * 0.98, c * 0.88];
        }, { normalStrength: 3, roughFn: (v) => 0.6 + (1 - v) * 0.4 });
      }],
      ['materials', () => this.buildMaterials()],
    ];
    for (let i = 0; i < steps.length; i++) {
      steps[i][1]();
      await onStep?.((i + 1) / steps.length, steps[i][0]);
    }
  }

  buildMaterials() {
    const T = this.tex;
    const std = (o) => new THREE.MeshStandardMaterial(o);
    this.mat = {
      bronze: std({ color: 0xd8a060, metalness: 0.9, roughness: 0.32, map: T.bronze.map, normalMap: T.bronze.normalMap, roughnessMap: T.bronze.roughnessMap }),
      bronzeDark: std({ color: 0x8a5a30, metalness: 0.85, roughness: 0.45, map: T.bronze.map, normalMap: T.bronze.normalMap }),
      gold: std({ color: 0xffcf6a, metalness: 1, roughness: 0.22, map: T.bronze.map }),
      iron: std({ color: 0x5b5f66, metalness: 0.85, roughness: 0.5, normalMap: T.bronze.normalMap }),
      steel: std({ color: 0xd8dde3, metalness: 1, roughness: 0.18 }),
      skin: std({ color: 0xc58a62, roughness: 0.62, map: T.skin.map, normalMap: T.skin.normalMap }),
      skinDark: std({ color: 0x8c5e44, roughness: 0.66, map: T.skin.map, normalMap: T.skin.normalMap }),
      crimson: std({ color: 0x7e140f, roughness: 0.85, map: T.cloth.map, normalMap: T.cloth.normalMap, side: THREE.DoubleSide }),
      plume: std({ color: 0xb8231a, roughness: 0.95, map: T.cloth.map }),
      leather: std({ color: 0xffffff, roughness: 0.8, map: T.leather.map, normalMap: T.leather.normalMap }),
      wood: std({ color: 0x7a5030, roughness: 0.8, map: T.leather.map }),
      tealCloth: std({ color: 0x1f4d52, roughness: 0.9, map: T.cloth.map, normalMap: T.cloth.normalMap, side: THREE.DoubleSide }),
      blackCloth: std({ color: 0x23201f, roughness: 0.95, map: T.cloth.map, side: THREE.DoubleSide }),
      bone: std({ color: 0xffffff, roughness: 0.7, map: T.bone.map, normalMap: T.bone.normalMap }),
      verdigris: std({ color: 0x5f9d86, metalness: 0.6, roughness: 0.5, map: T.bronze.map, normalMap: T.bronze.normalMap }),
      marble: std({ color: 0xffffff, roughness: 0.32, map: T.marble.map, normalMap: T.marble.normalMap }),
      stone: std({ color: 0xffffff, roughness: 0.9, map: T.stone.map, normalMap: T.stone.normalMap, roughnessMap: T.stone.roughnessMap }),
      paving: std({ color: 0xffffff, roughness: 0.8, map: T.paving.map, normalMap: T.paving.normalMap, roughnessMap: T.paving.roughnessMap }),
      basalt: std({ color: 0xffffff, roughness: 0.85, map: T.basalt.map, normalMap: T.basalt.normalMap }),
      feather: std({ color: 0x5a3a52, roughness: 0.85, map: T.cloth.map, side: THREE.DoubleSide }),
      cyclopsSkin: std({ color: 0x8a8f72, roughness: 0.7, map: T.skin.map, normalMap: T.stone.normalMap, normalScale: new THREE.Vector2(0.6, 0.6) }),
      eyeGlowGreen: new THREE.MeshBasicMaterial({ color: 0x7dffb0 }),
      eyeGlowRed: new THREE.MeshBasicMaterial({ color: 0xff5530 }),
      eyeWhite: std({ color: 0xf2e8d0, roughness: 0.2 }),
      clay: std({ color: 0xb4643a, roughness: 0.75, map: T.stone.map }),
      clayBlack: std({ color: 0x2a1c16, roughness: 0.5 }),
    };
    this.mat.marble.color.setRGB(1, 0.97, 0.92);
    for (const t of [T.marble.map, T.marble.normalMap]) t.repeat.set(2, 3);
  }
}
