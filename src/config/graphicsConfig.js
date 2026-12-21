export const PRESET_ORDER = ['lite', 'low', 'medium', 'high'];

// Graphics presets. "auto" picks one from device hints, then PerformanceManager
// adjusts render resolution within [minScale, maxScale] to hold the frame rate.

// maxTex caps every loaded texture's longest side: GPU memory is what runs out first on 3–4 GB phones.
export const PRESETS = {
  lite: {
    label: 'Lite (3–4 GB phones)', maxDpr: 1.35, minScale: 0.6, maxScale: 1.0, shadows: false, shadowMap: 512, maxTex: 512,
    bloom: false, grade: false, antialias: false, particles: 0.35, pointLights: 0, shadowEvery: 4, terrainSeg: 0.4, foliage: 0.2, aniso: 1, terrainDetail: false, heroLod: true, enemyLod: true, archLod: true, drawDist: 60, shadowDist: 16, msaa: 0,
  },
  low: {
    label: 'Low', maxDpr: 1.6, minScale: 0.6, maxScale: 1.0, shadows: true, shadowMap: 1024, maxTex: 1024,
    bloom: false, grade: false, antialias: false, particles: 0.5, pointLights: 1, shadowEvery: 2, terrainSeg: 0.5, foliage: 0.35, aniso: 2, terrainDetail: false, heroLod: true, enemyLod: true, archLod: true, drawDist: 75, shadowDist: 22, msaa: 0,
  },
  medium: {
    label: 'Medium', maxDpr: 2.0, minScale: 0.65, maxScale: 1.0, shadows: true, shadowMap: 1024, maxTex: 1024,
    bloom: true, grade: true, antialias: false, particles: 0.8, pointLights: 2, shadowEvery: 2, terrainSeg: 0.75, foliage: 0.7, aniso: 4, terrainDetail: true, heroLod: false, enemyLod: true, archLod: true, drawDist: 115, shadowDist: 30, msaa: 2,
  },
  high: {
    label: 'High', maxDpr: 2.5, minScale: 0.75, maxScale: 1.0, shadows: true, shadowMap: 2048, maxTex: 2048,
    bloom: true, grade: true, antialias: true, particles: 1, pointLights: 4, shadowEvery: 1, terrainSeg: 1, foliage: 1, aniso: 8, terrainDetail: true, heroLod: false, enemyLod: false, archLod: false, drawDist: 190, shadowDist: 42, msaa: 4,
  },
};

export function autoPreset() {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  // Safari never reports memory; every iPhone/iPad that runs WebGL 2 well enough handles Medium
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const mem = navigator.deviceMemory || (ios ? 4 : 4);
  const small = Math.min(screen.width || 0, screen.height || 0) < 500; // phone-sized screen
  // a past crash or a lost WebGL context forces the lightest setting until the player changes it
  try { if (localStorage.getItem('bronze-oath-lowmem') === '1') return 'lite'; } catch { /* storage blocked */ }
  if (coarse) {
    if (ios) return 'medium';                            // textures come pre-shrunk; the lag guard steps down if needed
    if (mem <= 4 || cores <= 4) return 'lite';           // 3–4 GB Android phones
    return mem >= 8 && cores >= 8 ? 'medium' : 'low';
  }
  if (mem <= 4) return 'low';
  return mem >= 8 || cores >= 8 ? 'high' : 'medium';
}
