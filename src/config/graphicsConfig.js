// Graphics presets. "auto" picks one from device hints, then PerformanceManager
// adjusts render resolution within [minScale, maxScale] to hold the frame rate.

export const PRESETS = {
  low: {
    label: 'Low', maxDpr: 1.0, minScale: 0.6, maxScale: 1.0, shadows: false, shadowMap: 512,
    bloom: false, grade: false, antialias: false, particles: 0.5, pointLights: 1, terrainSeg: 0.5, foliage: 0.4,
  },
  medium: {
    label: 'Medium', maxDpr: 1.5, minScale: 0.7, maxScale: 1.0, shadows: true, shadowMap: 1024,
    bloom: true, grade: true, antialias: false, particles: 0.8, pointLights: 3, terrainSeg: 0.75, foliage: 0.7,
  },
  high: {
    label: 'High', maxDpr: 2.0, minScale: 0.8, maxScale: 1.0, shadows: true, shadowMap: 2048,
    bloom: true, grade: true, antialias: true, particles: 1, pointLights: 6, terrainSeg: 1, foliage: 1,
  },
};

export function autoPreset() {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const mem = navigator.deviceMemory || 4;
  const cores = navigator.hardwareConcurrency || 4;
  if (coarse) return mem >= 6 && cores >= 8 ? 'medium' : 'low';
  return mem >= 8 || cores >= 8 ? 'high' : 'medium';
}
