// Watches frame time and nudges render resolution to keep the frame rate steady.
export class PerformanceManager {
  constructor(renderer) {
    this.r = renderer;
    this.samples = [];
    this.fps = 60;
    this.timer = 0;
    this.cool = 3;
    this.ceiling = Infinity; // scale that proved too much: never climb back to it, so resolution settles instead of see-sawing
  }
  update(realDt) {
    if (realDt >= 0.05) return; // a one-off stall (tab switch, loading) says nothing about steady speed
    this.samples.push(realDt);
    if (this.samples.length > 60) this.samples.shift();
    this.timer += realDt;
    if (this.timer < 0.5) return;
    this.timer = 0;
    const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    this.fps = 1 / Math.max(avg, 1e-4);
    if ((this.cool -= 0.5) > 0) return;
    // a display or battery saver that caps at 30 Hz is not lag: aim just under the best rate this device has shown
    this.peak = Math.max((this.peak || 0) * 0.995, this.fps);
    const target = Math.min(matchMedia('(pointer: coarse)').matches ? 45 : 55, this.peak * 0.82);
    // already at the lowest resolution and still well under 24 fps for ~8 s: ask the game to lighten the preset
    if (this.fps < 24 && this.r.scale <= this.r.preset.minScale + 0.01) {
      this.slowFor = (this.slowFor || 0) + 0.5;
      if (this.slowFor >= 8 && this.onStruggle?.()) { this.slowFor = 0; this.ceiling = Infinity; this.cool = 4; return; }
    } else this.slowFor = 0;
    if (this.fps < target - 6) { this.ceiling = this.r.scale; this.r.setScale(this.r.scale - 0.12); this.cool = 2.5; }
    else if (this.fps > target + 4 && this.r.scale + 0.1 < Math.min(this.ceiling, this.r.preset.maxScale + 0.1)) { this.r.setScale(this.r.scale + 0.1); this.cool = 8; }
  }
}
