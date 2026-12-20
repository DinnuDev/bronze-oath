import MUSIC from '../config/music.json';

// fetched pieces, per chapter: 'shores:calm' -> Promise<ArrayBuffer>
const files = new Map();
const piece = (id, part) => { const k = id + ':' + part; if (!files.has(k)) { const p = fetch(`./music/${id}_${part}.mp3`).then((r) => { if (!r.ok) throw new Error('music ' + r.status); return r.arrayBuffer(); }); files.set(k, p); p.catch(() => files.delete(k)); } return files.get(k); };

// Fully procedural audio: every sound effect and the adaptive score are synthesised
// with the Web Audio API at runtime (original compositions, no sample files).
// Starts only after a user gesture to respect autoplay rules.

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class AudioManager {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.intensity = 0; // 0 explore, 1 combat, 2 boss
    this.musicOn = false;
    this.listener = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.ratio.value = 4;
    this.master = c.createGain(); this.master.connect(this.comp); this.comp.connect(c.destination);
    this.musicBus = c.createGain(); this.musicBus.connect(this.master);
    this.sfxBus = c.createGain(); this.sfxBus.connect(this.master);
    this.ambBus = c.createGain(); this.ambBus.connect(this.master);
    // reverb (generated impulse) for a large stone-hall feel
    this.verb = c.createConvolver();
    const len = c.sampleRate * 2.4, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    this.verb.buffer = ir;
    this.verbSend = c.createGain(); this.verbSend.gain.value = 0.28;
    this.verbSend.connect(this.verb); this.verb.connect(this.master);
    // noise
    const nl = c.sampleRate * 2; this.noise = c.createBuffer(1, nl, c.sampleRate);
    const nd = this.noise.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
    // the score: three parts that fade against each other (written in tools/music/score.js)
    this.parts = {};
    for (const k of ['calm', 'battle', 'boss']) { const g = c.createGain(); g.gain.value = 0; g.connect(this.musicBus); this.parts[k] = { g, src: null }; }
    this.setTheme(this.theme || 'shores');
    this.applyVolumes();
    this.startAmbience();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const s = this.settings, t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.muted ? 0 : s.master, t, 0.05);
    this.musicBus.gain.setTargetAtTime(s.music * 1.5, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(s.sfx, t, 0.05);
    this.ambBus.gain.setTargetAtTime(s.sfx * 0.5, t, 0.05);
  }

  setListener(pos, yaw) { this.listener.x = pos.x; this.listener.y = pos.y; this.listener.z = pos.z; this.listener.rx = Math.cos(yaw); this.listener.rz = -Math.sin(yaw); }

  // ---------- helpers ----------
  out(at, vol = 1) {
    const c = this.ctx;
    const g = c.createGain();
    let node = g;
    if (at) {
      const dx = at.x - this.listener.x, dz = at.z - this.listener.z;
      const d = Math.hypot(dx, dz);
      vol *= 1 / (1 + d * 0.09);
      if (c.createStereoPanner) {
        const p = c.createStereoPanner();
        p.pan.value = Math.max(-0.8, Math.min(0.8, (dx * this.listener.rx + dz * this.listener.rz) / (d + 3)));
        g.connect(p); p.connect(this.sfxBus); p.connect(this.verbSend);
        g.gain.value = vol; return { g, node };
      }
    }
    g.gain.value = vol; g.connect(this.sfxBus); g.connect(this.verbSend);
    return { g, node };
  }
  env(param, t, a, peak, d, end = 0.0001) {
    param.setValueAtTime(0.0001, t);
    param.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    param.exponentialRampToValueAtTime(Math.max(end, 0.0001), t + a + d);
  }
  noiseSrc(t, dur) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05); return s;
  }
  osc(type, f, t, dur) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(t + dur + 0.05); return o; }
  filt(type, f, q = 1) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }

  // ---------- sound effects ----------
  play(name, opt = {}) {
    if (!this.ctx || this.settings.muted) return;
    const c = this.ctx, t = c.currentTime + 0.005, v = opt.vol ?? 1, at = opt.at, p = opt.pitch ?? (0.92 + Math.random() * 0.16);
    const fn = this['_' + name];
    if (fn) fn.call(this, t, v, at, p, opt);
  }

  _swing(t, v, at, p, o) {
    const n = this.noiseSrc(t, 0.3), f = this.filt('bandpass', 700 * p, 2.2), { g } = this.out(at, v * (o.heavy ? 0.75 : 0.55));
    f.frequency.setValueAtTime(500 * p, t); f.frequency.exponentialRampToValueAtTime((o.heavy ? 1500 : 2800) * p, t + (o.heavy ? 0.22 : 0.12));
    n.connect(f); f.connect(g); this.env(g.gain, t, o.heavy ? 0.08 : 0.04, v * 0.6, o.heavy ? 0.3 : 0.18);
  }
  _hit(t, v, at, p, o) {
    const n = this.noiseSrc(t, 0.2), f = this.filt('lowpass', 1800 * p), { g } = this.out(at, v);
    n.connect(f); f.connect(g); this.env(g.gain, t, 0.003, 0.9 * v, 0.14);
    const s = this.osc('sine', 150 * p, t, 0.25), g2 = this.out(at, v).g;
    s.frequency.exponentialRampToValueAtTime(48, t + 0.2); s.connect(g2); this.env(g2.gain, t, 0.004, v * 1.1, 0.22);
    if (o.heavy) { const s2 = this.osc('triangle', 90, t, 0.4), g3 = this.out(at, v).g; s2.frequency.exponentialRampToValueAtTime(30, t + 0.35); s2.connect(g3); this.env(g3.gain, t, 0.005, v * 1.1, 0.38); }
  }
  _bone(t, v, at, p) {
    for (let i = 0; i < 3; i++) {
      const tt = t + i * 0.035 * Math.random();
      const n = this.noiseSrc(tt, 0.06), f = this.filt('bandpass', 2600 * p + i * 400, 4), { g } = this.out(at, v * 0.7);
      n.connect(f); f.connect(g); this.env(g.gain, tt, 0.002, 0.7, 0.05);
    }
    const s = this.osc('triangle', 520 * p, t, 0.1), g2 = this.out(at, v * 0.4).g; s.connect(g2); this.env(g2.gain, t, 0.002, 0.5, 0.08);
  }
  _clang(t, v, at, p) {
    [523, 1187, 1742, 2391, 3120].forEach((f, i) => {
      const o = this.osc('sine', f * p, t, 0.8), { g } = this.out(at, v * (0.35 / (i + 1)));
      o.connect(g); this.env(g.gain, t, 0.002, 0.5 / (i * 0.5 + 1), 0.6 - i * 0.08);
    });
    const n = this.noiseSrc(t, 0.05), f = this.filt('highpass', 3000), { g } = this.out(at, v * 0.5);
    n.connect(f); f.connect(g); this.env(g.gain, t, 0.001, 0.6, 0.04);
  }
  _parry(t, v, at) { this._clang(t, v * 1.2, at, 1.3); this._clang(t + 0.04, v * 0.8, at, 1.7); }
  _step(t, v, at, p) {
    const n = this.noiseSrc(t, 0.1), f = this.filt('lowpass', 420 * p), { g } = this.out(at, v * 0.35);
    n.connect(f); f.connect(g); this.env(g.gain, t, 0.005, 0.5, 0.07);
  }
  _whoosh(t, v, at, p) {
    const n = this.noiseSrc(t, 0.4), f = this.filt('bandpass', 1200, 1.2), { g } = this.out(at, v * 0.5);
    f.frequency.setValueAtTime(1600 * p, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.35);
    n.connect(f); f.connect(g); this.env(g.gain, t, 0.05, 0.6, 0.3);
  }
  _grunt(t, v, at, p, o) {
    const base = (o.low ? 85 : 140) * p;
    const s = this.osc('sawtooth', base, t, 0.35), f = this.filt('bandpass', 650 * p, 3), { g } = this.out(at, v * 0.45);
    s.frequency.linearRampToValueAtTime(base * 0.75, t + 0.28);
    s.connect(f); f.connect(g); this.env(g.gain, t, 0.03, 0.6, 0.28);
  }
  _hurt(t, v, at, p) { this._grunt(t, v * 1.1, at, p * 1.25, {}); this._hit(t, v * 0.6, at, p, {}); }
  _screech(t, v, at, p) {
    const s = this.osc('sawtooth', 900 * p, t, 0.7), m = this.osc('sine', 38, t, 0.7), mg = this.ctx.createGain(); mg.gain.value = 120;
    m.connect(mg); mg.connect(s.frequency); s.frequency.linearRampToValueAtTime(1500 * p, t + 0.5);
    const f = this.filt('bandpass', 1800, 2), { g } = this.out(at, v * 0.35); s.connect(f); f.connect(g); this.env(g.gain, t, 0.05, 0.6, 0.6);
  }
  _roar(t, v, at, p) {
    const s = this.osc('sawtooth', 62 * p, t, 1.8), s2 = this.osc('sawtooth', 93 * p, t, 1.8);
    const f = this.filt('lowpass', 300, 4), { g } = this.out(at, v * 0.9);
    f.frequency.setValueAtTime(250, t); f.frequency.linearRampToValueAtTime(1100, t + 0.5); f.frequency.linearRampToValueAtTime(350, t + 1.7);
    s.connect(f); s2.connect(f); f.connect(g); this.env(g.gain, t, 0.2, 0.9, 1.5);
    const n = this.noiseSrc(t, 1.6), nf = this.filt('bandpass', 500, 0.8), g2 = this.out(at, v * 0.5).g; n.connect(nf); nf.connect(g2); this.env(g2.gain, t, 0.25, 0.5, 1.3);
  }
  _impact(t, v, at, p) {
    const s = this.osc('sine', 70 * p, t, 0.9), { g } = this.out(at, v * 1.2);
    s.frequency.exponentialRampToValueAtTime(26, t + 0.7); s.connect(g); this.env(g.gain, t, 0.005, 1, 0.8);
    const n = this.noiseSrc(t, 0.8), f = this.filt('lowpass', 900), g2 = this.out(at, v * 0.8).g;
    f.frequency.exponentialRampToValueAtTime(120, t + 0.6); n.connect(f); f.connect(g2); this.env(g2.gain, t, 0.005, 0.9, 0.7);
  }
  _special(t, v, at) { this._impact(t, v * 1.3, at, 0.8); this._whoosh(t - 0.4 > 0 ? t : t, v, at, 0.7); this._clang(t, v * 0.4, at, 0.6); }
  _coin(t, v, at, p) {
    [1318, 1760].forEach((f, i) => { const o = this.osc('square', f * p, t + i * 0.06, 0.2), fl = this.filt('lowpass', 4000), { g } = this.out(null, v * 0.12); o.connect(fl); fl.connect(g); this.env(g.gain, t + i * 0.06, 0.003, 0.5, 0.15); });
  }
  _heal(t, v) { [660, 880, 1100].forEach((f, i) => { const o = this.osc('sine', f, t + i * 0.07, 0.5), { g } = this.out(null, v * 0.25); o.connect(g); this.env(g.gain, t + i * 0.07, 0.01, 0.6, 0.4); }); }
  _laurel(t, v) { [74, 78, 81, 86, 90].forEach((n, i) => { const o = this.osc('triangle', NOTE(n), t + i * 0.09, 1.2), { g } = this.out(null, v * 0.25); o.connect(g); this.env(g.gain, t + i * 0.09, 0.01, 0.6, 1.0); }); }
  _checkpoint(t, v) { [62, 69, 74, 81].forEach((n, i) => { const o = this.osc('sine', NOTE(n), t + i * 0.12, 2), o2 = this.osc('sine', NOTE(n) * 2.76, t + i * 0.12, 1), { g } = this.out(null, v * 0.22); o.connect(g); o2.connect(g); this.env(g.gain, t + i * 0.12, 0.005, 0.6, 1.8); }); }
  _ui(t, v) { const o = this.osc('triangle', 1500, t, 0.06), { g } = this.out(null, v * 0.15); o.connect(g); this.env(g.gain, t, 0.002, 0.5, 0.05); }
  _uiBack(t, v) { const o = this.osc('triangle', 900, t, 0.08), { g } = this.out(null, v * 0.15); o.frequency.exponentialRampToValueAtTime(600, t + 0.07); o.connect(g); this.env(g.gain, t, 0.002, 0.5, 0.07); }
  _pot(t, v, at) { for (let i = 0; i < 5; i++) { const tt = t + Math.random() * 0.08, n = this.noiseSrc(tt, 0.05), f = this.filt('bandpass', 1500 + Math.random() * 2500, 5), { g } = this.out(at, v * 0.6); n.connect(f); f.connect(g); this.env(g.gain, tt, 0.001, 0.8, 0.05 + Math.random() * 0.05); } }
  _fire(t, v, at) { const n = this.noiseSrc(t, 1.2), f = this.filt('lowpass', 300), { g } = this.out(at, v * 0.9); f.frequency.linearRampToValueAtTime(1600, t + 0.3); f.frequency.linearRampToValueAtTime(400, t + 1.1); n.connect(f); f.connect(g); this.env(g.gain, t, 0.15, 0.8, 0.9); }
  _gate(t, v, at) { const n = this.noiseSrc(t, 1.5), f = this.filt('lowpass', 160), { g } = this.out(at, v); n.connect(f); f.connect(g); this.env(g.gain, t, 0.2, 1, 1.2); this._fire(t, v * 0.5, at); }
  _victory(t, v) {
    const seq = [[62, 0], [66, 0.18], [69, 0.36], [74, 0.6], [69, 0.95], [74, 1.1], [78, 1.3]];
    seq.forEach(([n, dt]) => {
      for (const det of [-6, 6]) {
        const o = this.osc('sawtooth', NOTE(n), t + dt, 1.6); o.detune.value = det;
        const f = this.filt('lowpass', 1400), { g } = this.out(null, v * 0.12); o.connect(f); f.connect(g);
        this.env(g.gain, t + dt, 0.04, 0.6, dt > 1.2 ? 1.8 : 0.5);
      }
    });
    this._drum(t, 1, 1); this._drum(t + 0.6, 1, 1); this._drum(t + 1.3, 1.2, 1);
  }
  _defeat(t, v) { [57, 53, 50].forEach((n, i) => { const o = this.osc('sawtooth', NOTE(n - 12), t + i * 0.45, 1.5), f = this.filt('lowpass', 700), { g } = this.out(null, v * 0.15); o.connect(f); f.connect(g); this.env(g.gain, t + i * 0.45, 0.1, 0.6, 1.2); }); }

  // ---------- ambience ----------
  startAmbience() {
    const c = this.ctx;
    const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const f = this.filt('lowpass', 500); const g = c.createGain(); g.gain.value = 0.14;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.11; const lg = c.createGain(); lg.gain.value = 0.1;
    lfo.connect(lg); lg.connect(g.gain); n.connect(f); f.connect(g); g.connect(this.ambBus); n.start(); lfo.start();
    this.ambFilter = f; this.ambGain = g;
  }
  setAmbience(kind) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const cfg = { sea: [520, 0.16], wind: [900, 0.08], lava: [220, 0.2], none: [300, 0.0] }[kind] || [500, 0.1];
    this.ambFilter.frequency.setTargetAtTime(cfg[0], t, 1.0);
    this.ambGain.gain.setTargetAtTime(cfg[1], t, 1.0);
  }

  _thunder(t, v, at) {
    const n = this.noiseSrc(t, 1.6), f = this.filt('lowpass', 5000), { g } = this.out(at, v * 1.1); f.frequency.setValueAtTime(7000, t); f.frequency.exponentialRampToValueAtTime(140, t + 0.9);
    n.connect(f); f.connect(g); this.env(g.gain, t, 0.004, 1, 1.4); this._impact(t, v * 0.5, at, 0.8);
  }
  _drum(t, v) { const o = this.osc('sine', 95, t, 0.7), { g } = this.out(null, v * 0.6); o.frequency.exponentialRampToValueAtTime(40, t + 0.5); o.connect(g); this.env(g.gain, t, 0.003, 0.8, 0.6); }

  // ---------- adaptive music ----------
  /** fetch a chapter's pieces ahead of time; safe to call before sound is unlocked */
  prepare(id) { for (const k of files.keys()) if (!k.startsWith(id + ':')) files.delete(k); for (const part of ['calm', 'battle', 'boss']) piece(id, part).catch(() => {}); }
  /** decoding empties the buffer it is given, so hand it a copy */
  async decode(id, part) { const b = (await piece(id, part)).slice(0); return new Promise((ok, no) => { const p = this.ctx.decodeAudioData(b, ok, no); p?.catch?.(no); }); }
  setTheme(id) {
    const changed = id !== this.theme; this.theme = id;
    if (changed && this.musicOn) { this.stopMusic(0.8); this.prepare(id); this.startMusic(); } else this.prepare(id);
  }
  async startMusic() {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true; const run = this.run = (this.run || 0) + 1, id = this.theme;
    try {
      const [calm, battle] = await Promise.all([this.decode(id, 'calm'), this.decode(id, 'battle')]);
      if (run !== this.run || !this.musicOn) return;
      const t = this.ctx.currentTime + 0.1; // same bars, same harmony: they start together and stay together
      this.spin('calm', calm, t); this.spin('battle', battle, t); this.setIntensity(this.intensity, true);
      const boss = await this.decode(id, 'boss'); if (run !== this.run) return; this.bossBuf = boss; if (this.intensity === 2) this.setIntensity(2);
    } catch (e) { console.warn('music unavailable', e); }
  }
  spin(k, buffer, t) {
    const P = this.parts[k]; this.halt(k, 0);
    const s = P.src = this.ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.loopStart = 0.25; s.loopEnd = 0.25 + MUSIC[this.theme][k]; s.connect(P.g); s.start(t, 0.25);
  }
  halt(k, fade) { const P = this.parts[k]; if (P.src) { try { P.src.stop(this.ctx.currentTime + fade); } catch { /* already stopped */ } P.src = null; } }
  stopMusic(fade = 1.5) {
    if (!this.ctx) return;
    this.musicOn = false; this.run = (this.run || 0) + 1; this.bossBuf = null;
    for (const k in this.parts) { this.parts[k].g.gain.cancelScheduledValues(this.ctx.currentTime); this.parts[k].g.gain.setTargetAtTime(0, this.ctx.currentTime, fade / 3); this.halt(k, fade); }
  }
  /** 0 exploring, 1 fighting, 2 boss */
  setIntensity(level, instant = false) {
    this.intensity = level;
    if (!this.ctx || !this.musicOn) return;
    const t = this.ctx.currentTime, boss = level === 2 && this.bossBuf;
    if (boss && !this.parts.boss.src) this.spin('boss', this.bossBuf, t + 0.02);
    if (!boss && this.parts.boss.src) this.halt('boss', 4);
    const mix = boss ? { calm: 0, battle: 0, boss: 1 } : level ? { calm: 0.55, battle: 1, boss: 0 } : { calm: 1, battle: 0, boss: 0 };
    for (const k in mix) this.parts[k].g.gain.setTargetAtTime(mix[k], t, instant ? 0.05 : mix[k] > 0.5 ? 0.35 : 1.1);
  }
}
