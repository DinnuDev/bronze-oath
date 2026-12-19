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
    const target = matchMedia('(pointer: coarse)').matches ? 45 : 55;
    if (this.fps < target - 6) { this.ceiling = this.r.scale; this.r.setScale(this.r.scale - 0.12); this.cool = 2.5; }
    else if (this.fps > target + 4 && this.r.scale + 0.1 < Math.min(this.ceiling, this.r.preset.maxScale + 0.1)) { this.r.setScale(this.r.scale + 0.1); this.cool = 8; }
  }
}
