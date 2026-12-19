// Graphics presets. "auto" picks one from device hints, then PerformanceManager
// adjusts render resolution within [minScale, maxScale] to hold the frame rate.

export const PRESETS = {
  low: {
    label: 'Low', maxDpr: 1.0, minScale: 0.6, maxScale: 1.0, shadows: true, shadowMap: 1024,
    bloom: false, grade: false, antialias: true, particles: 0.5, pointLights: 1, shadowEvery: 2, terrainSeg: 0.5, foliage: 0.35, aniso: 2, terrainDetail: false, heroLod: true, enemyLod: true, archLod: true, drawDist: 75, shadowDist: 22, msaa: 0,
  },
  medium: {
    label: 'Medium', maxDpr: 1.5, minScale: 0.7, maxScale: 1.0, shadows: true, shadowMap: 1024,
    bloom: true, grade: true, antialias: false, particles: 0.8, pointLights: 2, shadowEvery: 2, terrainSeg: 0.75, foliage: 0.7, aniso: 4, terrainDetail: true, heroLod: false, enemyLod: true, archLod: true, drawDist: 115, shadowDist: 30, msaa: 2,
  },
  high: {
    label: 'High', maxDpr: 2.0, minScale: 0.8, maxScale: 1.0, shadows: true, shadowMap: 2048,
    bloom: true, grade: true, antialias: true, particles: 1, pointLights: 4, shadowEvery: 1, terrainSeg: 1, foliage: 1, aniso: 8, terrainDetail: true, heroLod: false, enemyLod: false, archLod: false, drawDist: 190, shadowDist: 42, msaa: 4,
  },
};

export function autoPreset() {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  // Safari never reports memory; every iPhone/iPad that runs WebGL 2 well enough handles Medium
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const mem = navigator.deviceMemory || (ios ? 6 : 4);
  if (coarse) return ios || (mem >= 6 && cores >= 6) ? 'medium' : 'low';
  return mem >= 8 || cores >= 8 ? 'high' : 'medium';
}
