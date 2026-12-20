// The score. Every chapter has its own mode, tempo, harmony, melody and lead instrument. Each piece is written
// as notes below, played by synthesised instruments into an OfflineAudioContext, and kept as seamless loops:
//   calm   - harp/lyre, strings, a solo lead carrying the theme
//   battle - the same bars and harmony with drums, low ostinato and horns, so it can fade in over calm
//   boss   - its own faster piece on the same theme
// tools/music/render.py plays these in headless Chrome and encodes public/music/*.mp3, so in play the score costs two buffers.

const SCALES = {
  dorian: [0, 2, 3, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], hijaz: [0, 1, 4, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11], harmonic: [0, 2, 3, 5, 7, 8, 11],
};
// prog: one scale-degree root per bar (8 bars, played twice). A/B: the theme, [degree, beats] over 4 bars each; null rests.
const THEMES = {
  shores: { key: 50, scale: 'dorian', bpm: 84, boss: 116, lead: 'flute', prog: [0, 6, 3, 0, 5, 2, 6, 4],
    A: [[0, 1.5], [2, 0.5], [4, 2], [3, 1], [2, 1], [1, 2], [3, 1.5], [4, 0.5], [5, 1], [3, 1], [4, 3], [null, 1]],
    B: [[7, 1.5], [6, 0.5], [5, 1], [4, 1], [6, 2], [4, 2], [5, 1], [4, 1], [3, 1], [1, 1], [2, 1], [1, 1], [0, 2]] },
  temple: { key: 52, scale: 'phrygian', bpm: 66, boss: 104, lead: 'voice', bells: true, prog: [0, 0, 5, 1, 0, 3, 1, 0],
    A: [[4, 3], [5, 1], [4, 4], [2, 2], [3, 1], [2, 1], [1, 4]], B: [[7, 3], [8, 1], [7, 2], [5, 2], [4, 2], [3, 1], [1, 1], [0, 4]] },
  valley: { key: 45, scale: 'aeolian', bpm: 98, boss: 128, lead: 'horn', toms: true, prog: [0, 0, 5, 6, 0, 3, 5, 4],
    A: [[0, 1], [4, 1], [4, 2], [5, 0.5], [4, 0.5], [3, 1], [4, 2], [2, 1], [3, 1], [5, 1], [4, 1], [3, 2], [1, 2]],
    B: [[7, 2], [6, 1], [5, 1], [6, 2], [4, 2], [5, 1], [4, 1], [3, 1], [2, 1], [1, 2], [0, 2]] },
  underworld: { key: 48, scale: 'harmonic', bpm: 60, boss: 108, lead: 'reed', drone: true, bells: true, prog: [0, 0, 3, 0, 5, 4, 4, 0],
    A: [[2, 2], [1, 1], [0, 1], [-1, 3], [0, 1], [2, 2], [3, 2], [1, 4]], B: [[4, 3], [5, 1], [4, 1], [3, 1], [2, 2], [3, 1], [1, 1], [-1, 2], [0, 4]] },
  labyrinth: { key: 50, scale: 'hijaz', bpm: 92, boss: 124, lead: 'reed', toms: true, pizz: true, prog: [0, 1, 0, 6, 3, 1, 1, 0],
    A: [[0, 0.5], [1, 0.5], [2, 1], [3, 1], [2, 1], [1, 1.5], [0, 0.5], [1, 2], [2, 0.5], [3, 0.5], [4, 1], [5, 1], [4, 1], [3, 1], [2, 1], [1, 2]],
    B: [[7, 1.5], [5, 0.5], [4, 2], [5, 0.5], [4, 0.5], [3, 1], [2, 2], [3, 1], [2, 1], [1, 1], [2, 1], [0, 4]] },
  olympus: { key: 53, scale: 'lydian', bpm: 88, boss: 120, lead: 'flute', harp: true, choir: true, prog: [0, 1, 5, 3, 0, 4, 1, 4],
    A: [[4, 1.5], [5, 0.5], [7, 2], [8, 1], [7, 1], [5, 2], [4, 1], [5, 1], [7, 1], [9, 1], [8, 3], [null, 1]],
    B: [[11, 2], [9, 1], [8, 1], [9, 2], [7, 2], [8, 1], [7, 1], [5, 1], [4, 1], [5, 2], [4, 2]] },
};
export const THEME_IDS = Object.keys(THEMES);
const HZ = (n) => 440 * 2 ** ((n - 69) / 12);

class Player {
  constructor(c, seed) {
    this.c = c; let s = seed; this.r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    this.master = c.createGain(); this.wet = c.createGain(); this.wet.gain.value = 0.34;
    const limit = c.createDynamicsCompressor(); limit.threshold.value = -12; limit.ratio.value = 5; limit.attack.value = 0.004; limit.release.value = 0.18;
    // a long stone hall: dense noise tail that darkens as it decays
    const len = Math.floor(c.sampleRate * 3), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len, k = 0.5 - 0.42 * t; lp += ((this.r() * 2 - 1) - lp) * k; d[i] = lp * (1 - t) ** 2.6 * (i < 900 ? i / 900 : 1); } }
    const verb = c.createConvolver(); verb.buffer = ir; this.wet.connect(verb); verb.connect(limit); this.master.connect(limit); limit.connect(c.destination);
    const nl = c.sampleRate * 2; this.noise = c.createBuffer(1, nl, c.sampleRate); const nd = this.noise.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = this.r() * 2 - 1;
    this.strings = new Map();
  }
  out(vol, pan = 0, wet = 1) { const g = this.c.createGain(), p = this.c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.master); const w = this.c.createGain(); w.gain.value = wet; p.connect(w); w.connect(this.wet); g.gain.value = vol; return g; }
  osc(type, f, t, d, det = 0) { const o = this.c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.start(t); o.stop(t + d); return o; }
  lp(f, q = 0.7, type = 'lowpass') { const b = this.c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  hiss(t, d) { const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(t, this.r()); s.stop(t + d); return s; }

  /** plucked string (Karplus-Strong), computed once per pitch */
  pluck(n, t, v, { pan = 0, bright = 0.5, dur = 2.4 } = {}) {
    const key = n + '|' + bright; let b = this.strings.get(key);
    if (!b) {
      const sr = this.c.sampleRate, N = Math.max(2, Math.round(sr / HZ(n))), len = Math.floor(sr * dur); b = this.c.createBuffer(1, len, sr);
      const d = b.getChannelData(0), q = new Float32Array(N); let lp = 0; for (let i = 0; i < N; i++) { lp += ((this.r() * 2 - 1) - lp) * bright; q[i] = lp; }
      let mean = 0; for (const x of q) mean += x / N;
      for (let i = 0, k = 0; i < len; i++) { const a = q[k], j = (k + 1) % N; q[k] = (a * 0.5 + q[j] * 0.5) * 0.9965; d[i] = (a - mean * 0.996 ** (i / N)) * Math.min(1, (len - i) / 2000) * 1.8; k = j; }
      this.strings.set(key, b);
    }
    const s = this.c.createBufferSource(); s.buffer = b; const g = this.out(v, pan, 0.8); s.connect(g); s.start(t);
  }
  /** bowed section: detuned saws through a filter that opens with the bow */
  bow(n, t, d, v, { pan = 0, cut = 1500, att = 0.35 } = {}) {
    const g = this.out(0, pan, 1), f = this.lp(cut * 0.5, 0.6); f.frequency.setValueAtTime(cut * 0.45, t); f.frequency.linearRampToValueAtTime(cut, t + Math.min(d * 0.5, 1.2)); f.frequency.linearRampToValueAtTime(cut * 0.5, t + d + 0.4); f.connect(g);
    for (const det of [-9, 2, 8]) this.osc('sawtooth', HZ(n), t, d + 0.8, det + (this.r() - 0.5) * 4).connect(f);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(att, d * 0.5)); g.gain.setValueAtTime(v, t + Math.max(att, d - 0.1)); g.gain.linearRampToValueAtTime(0, t + d + 0.7);
  }
  stab(n, t, d, v, pan = 0) { const g = this.out(0, pan, 0.5), f = this.lp(2200, 1); f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(420, t + d); f.connect(g); for (const det of [-7, 6]) this.osc('sawtooth', HZ(n), t, d + 0.1, det).connect(f); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + d); }
  horn(n, t, d, v, pan = 0) {
    const g = this.out(0, pan, 1.2), f = this.lp(400, 1.4); f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(1500, t + 0.09); f.frequency.linearRampToValueAtTime(850, t + d); f.connect(g);
    for (const det of [-5, 4]) this.osc('sawtooth', HZ(n), t, d + 0.3, det).connect(f); this.osc('triangle', HZ(n), t, d + 0.3).connect(f);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.07); g.gain.linearRampToValueAtTime(v * 0.72, t + d * 0.8); g.gain.linearRampToValueAtTime(0, t + d + 0.22);
  }
  voices(n, t, d, v, pan = 0) { // "ah": saws through vowel formants
    const g = this.out(0, pan, 1.6), src = this.c.createGain(), vib = this.osc('sine', 4.8, t, d + 1.2), vg = this.c.createGain(); vg.gain.value = HZ(n) * 0.006; vib.connect(vg);
    for (const det of [-12, 0, 11]) { const o = this.osc('sawtooth', HZ(n), t, d + 1.2, det); vg.connect(o.frequency); o.connect(src); }
    for (const [F, q, a] of [[700, 7, 1], [1120, 9, 0.55], [2600, 10, 0.16]]) { const f = this.lp(F, q, 'bandpass'), k = this.c.createGain(); k.gain.value = a * 2.2; src.connect(f); f.connect(k); k.connect(g); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.8, d * 0.4)); g.gain.setValueAtTime(v, t + d * 0.8); g.gain.linearRampToValueAtTime(0, t + d + 1);
  }
  solo(kind, n, t, d, v, from = null) {
    if (kind === 'horn') return this.horn(n, t, d * 0.95, v * 0.8, 0.12);
    if (kind === 'voice') return this.voices(n + 12, t, d, v * 0.55, 0.1);
    const g = this.out(0, kind === 'reed' ? -0.12 : 0.14, 1.3), hz = HZ(n + 12), vib = this.osc('sine', kind === 'reed' ? 5.4 : 5, t, d + 0.3), vg = this.c.createGain();
    vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(hz * 0.008, t + Math.min(0.5, d)); vib.connect(vg);
    const voice = (type, mul, a, dst) => { const o = this.osc(type, hz * mul, t, d + 0.3), k = this.c.createGain(); k.gain.value = a; vg.connect(o.frequency); if (from !== null) { o.frequency.setValueAtTime(HZ(from + 12) * mul, t); o.frequency.exponentialRampToValueAtTime(hz * mul, t + 0.07); } o.connect(k); k.connect(dst); };
    if (kind === 'reed') { const f = this.lp(1500, 2.2), f2 = this.lp(950, 1.2, 'peaking'); f2.gain.value = 8; f.connect(f2); f2.connect(g); voice('sawtooth', 1, 0.5, f); voice('square', 0.5, 0.22, f); }
    else { voice('sine', 1, 0.9, g); voice('triangle', 2, 0.16, g); voice('sine', 3, 0.05, g); const b = this.hiss(t, d + 0.2), f = this.lp(hz * 2, 3, 'bandpass'), k = this.c.createGain(); k.gain.value = 0.1; b.connect(f); f.connect(k); k.connect(g); }
    const a = kind === 'reed' ? 0.05 : 0.08; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.linearRampToValueAtTime(v * 0.8, t + d * 0.75); g.gain.linearRampToValueAtTime(0, t + d + 0.16);
  }
  bass(n, t, d, v) { const g = this.out(0, 0, 0.25), f = this.lp(420); f.connect(g); this.osc('sine', HZ(n), t, d + 0.2).connect(g); this.osc('sawtooth', HZ(n), t, d + 0.2).connect(f); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.03); g.gain.linearRampToValueAtTime(v * 0.6, t + d * 0.7); g.gain.linearRampToValueAtTime(0, t + d + 0.1); }
  drum(t, v, hz = 62, pan = 0) { // great drum: falling skin tone, stick, air
    const g = this.out(0, pan, 0.9), o = this.osc('sine', hz * 2.1, t, 1); o.frequency.setValueAtTime(hz * 2.1, t); o.frequency.exponentialRampToValueAtTime(hz, t + 0.07); o.frequency.exponentialRampToValueAtTime(hz * 0.82, t + 0.7); o.connect(g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
    const n = this.hiss(t, 0.12), f = this.lp(1100), k = this.out(0, pan, 0.6); n.connect(f); f.connect(k); k.gain.setValueAtTime(v * 0.5, t); k.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  }
  tick(t, v, F = 6500, d = 0.05, pan = 0.3) { const n = this.hiss(t, d + 0.02), f = this.lp(F, 1.2, 'bandpass'), g = this.out(0, pan, 0.4); n.connect(f); f.connect(g); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); }
  crash(t, v, d = 2.2) { const n = this.hiss(t, d), f = this.lp(3800, 0.4, 'highpass'), g = this.out(0, -0.1, 0.8); n.connect(f); f.connect(g); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); }
  swell(t, d, v) { const n = this.hiss(t, d), f = this.lp(900, 0.8, 'bandpass'), g = this.out(0, 0, 1); f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(5000, t + d); n.connect(f); f.connect(g); g.gain.setValueAtTime(0.0005, t); g.gain.exponentialRampToValueAtTime(v, t + d * 0.96); g.gain.linearRampToValueAtTime(0, t + d); }
  bell(n, t, v, pan = 0) { for (const [m, a, d] of [[1, 1, 4], [2.76, 0.5, 2.2], [5.4, 0.22, 1.1]]) { const g = this.out(0, pan, 1.5); this.osc('sine', HZ(n) * m, t, d).connect(g); g.gain.setValueAtTime(v * a, t); g.gain.exponentialRampToValueAtTime(0.0006, t + d); } }
}

function compose(p, T, part, beat) {
  const sc = SCALES[T.scale], deg = (d, oct = 0) => { const o = Math.floor(d / 7); return T.key + sc[((d % 7) + 7) % 7] + 12 * (o + oct); };
  const bars = 16, bar = beat * 4, chord = (i) => { const r = T.prog[i % 8]; return [r, r + 2, r + 4]; };
  const melody = (seq, t0, v, kind, oct = 0) => { let t = t0, last = null; for (const [d, b] of seq) { if (d !== null) { const n = deg(d, oct); p.solo(kind, n, t + p.r() * 0.012, b * beat * 0.96, v, last !== null && b < 2 ? last : null); last = n; } else last = null; t += b * beat; } };
  const boss = part === 'boss', battle = part === 'battle' || boss;
  for (let i = 0; i < bars; i++) {
    const t = i * bar, c = chord(i), second = i >= 8;
    if (part === 'calm' || boss) {
      c.forEach((d, k) => { p.bow(deg(d, k === 0 ? 0 : 0), t, bar * 0.98, boss ? 0.045 : 0.04, { pan: [-0.5, 0.35, 0.6][k], cut: boss ? 1900 : 1150 + (second ? 350 : 0), att: boss ? 0.12 : 0.6 }); });
      p.bow(deg(c[0], -1), t, bar * 0.98, 0.05, { pan: 0.1, cut: 520 });
    }
    if (part === 'calm') {
      if (T.drone && i % 4 === 0) { p.bow(deg(0, -2), t, bar * 4, 0.1, { cut: 260, att: 2 }); p.voices(deg(0, -1), t, bar * 4, 0.05, -0.3); }
      // lyre / harp figure, a little human in time and touch
      const fig = T.harp ? [0, 1, 2, 3, 4, 5, 4, 2] : T.pizz ? [0, 2, 1, 2, 0, 2, 3, 1] : i % 2 ? [0, 2, 1, 3, 2, 1, 2, null] : [0, 1, 2, 3, 2, 1, null, 1];
      const notes = [c[0], c[1], c[2], c[0] + 7, c[1] + 7, c[2] + 7], sparse = beat > 0.85;
      fig.forEach((k, j) => { if (k === null || (sparse && j % 2 && p.r() < 0.5)) return; p.pluck(deg(notes[k], T.pizz ? 0 : 0) + (T.harp ? 12 : 0), t + j * beat / 2 + p.r() * 0.014, (0.11 + (j % 4 === 0 ? 0.05 : 0) + p.r() * 0.03) * (T.pizz ? 0.9 : 1), { pan: -0.35 + j * 0.09, bright: T.pizz ? 0.25 : 0.55, dur: T.pizz ? 0.7 : 2.4 }); });
      p.bass(deg(c[0], -1), t, beat * 2.8, 0.1);
      if (T.bells && i % 4 === 2) p.bell(deg(c[2], 1), t + beat * 2, 0.035, 0.4);
      if (T.choir && second) c.forEach((d, k) => p.voices(deg(d, 0), t, bar, 0.04, k - 1));
      if (i % 4 === 3 && !sparse) p.tick(t + beat * 3.5, 0.02);
    }
    if (battle) {
      const D = boss ? [1, 0, 0.45, 0.6, 0, 0.5, 0.8, 0.45] : T.toms ? [1, 0, 0.5, 0.4, 0.8, 0, 0.5, 0.6] : [1, 0, 0, 0.6, 0.8, 0, 0.45, 0];
      D.forEach((v, j) => { if (v) p.drum(t + j * beat / 2, 0.42 * v * (boss ? 1.1 : 1), j % 4 === 0 ? 54 : 78, j % 4 === 0 ? 0 : j % 2 ? 0.35 : -0.3); });
      if (i % 4 === 3) for (let j = 0; j < 6; j++) p.drum(t + beat * 2.5 + j * beat / 4, 0.16 + j * 0.05, 96 + j * 5, -0.4 + j * 0.15);
      for (let j = 0; j < 8; j++) { p.tick(t + j * beat / 2, j % 2 ? 0.035 : 0.06, 7200); if (boss) p.tick(t + j * beat / 2 + beat / 4, 0.025, 8600, 0.03, -0.3); }
      for (const j of [1, 3]) p.tick(t + j * beat, 0.16, 1700, 0.12, 0.1);
      // driving low strings on eighths; the boss piece gallops
      const O = boss ? [0, 0, 0.5, 1, 1, 1.5, 2, 2, 2.5, 3, 3.25, 3.5] : [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5];
      O.forEach((b, j) => p.stab(deg(c[0] + (j % 4 === 3 ? 4 : 0), -1), t + b * beat, beat * 0.42, 0.085, j % 2 ? 0.3 : -0.3)); p.bass(deg(c[0], -2) < 28 ? deg(c[0], -1) : deg(c[0], -2), t, bar * 0.9, 0.16);
      // horns answer every second bar
      if (i % 2 === 1 || boss) { const h = boss ? [[0, 0], [1.5, 0], [2, 2], [3, 4]] : [[0, 4], [1.5, 2], [2, 0]]; h.forEach(([b, k]) => p.horn(deg(c[0] + k, 0) - (boss ? 0 : 0), t + b * beat, beat * (b === 2 || b === 3 ? 1.2 : 0.55), boss ? 0.075 : 0.07, -0.25)); }
      if (i % 8 === 0) p.crash(t, 0.07); if (i % 8 === 7) p.swell(t, bar, 0.09);
      if (boss) { c.forEach((d, k) => p.voices(deg(d, k ? 0 : 1), t, bar * 0.94, 0.055, [-0.6, 0.6, 0][k])); if (i % 4 === 0) p.bell(deg(c[0], 0), t, 0.06); }
    }
  }
  if (part === 'calm') { melody(T.A, bar * 4, 0.1, T.lead); melody(T.B, bar * 8, 0.115, T.lead); melody(T.A, bar * 12, 0.1, T.lead === 'flute' ? 'voice' : 'flute'); }
  if (boss) { melody(T.A, 0, 0.1, 'horn', 0); melody(T.B, bar * 4, 0.1, 'horn', 0); melody(T.A, bar * 8, 0.11, T.lead, 0); melody(T.B, bar * 12, 0.11, 'horn', 0); }
}

const cache = new Map();
/** -> Promise<AudioBuffer>: one seamless loop */
export function render(id, part) {
  const key = id + ':' + part; if (cache.has(key)) return cache.get(key);
  const job = (async () => {
    const T = THEMES[id], beat = 60 / (part === 'boss' ? T.boss : T.bpm), len = beat * 4 * 16, tail = 3.2, OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    let c; for (const sr of [44100]) { try { c = new OAC(2, Math.ceil((len + tail) * sr), sr); break; } catch { /* older Safari wants 44.1k */ } }
    compose(new Player(c, 4242 + id.length * 31), T, part, beat);
    const full = await c.startRendering(), N = Math.round(len * full.sampleRate), out = new AudioBuffer({ numberOfChannels: 2, length: N, sampleRate: full.sampleRate });
    // fold the ringing tail back onto the first bar so the loop point cannot be heard; even out loudness
    let sum = 0; const chans = [0, 1].map((ch) => { const a = full.getChannelData(ch), b = a.slice(0, N); for (let i = N; i < a.length; i++) b[i - N] += a[i]; for (let i = 0; i < N; i += 7) sum += b[i] * b[i]; return b; });
    const rms = Math.sqrt(sum / (N * 2 / 7)) || 1; let peak = 0; for (const b of chans) for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(b[i]));
    const k = Math.min((part === 'calm' ? 0.085 : part === 'battle' ? 0.1 : 0.13) / rms, 0.92 / peak);
    chans.forEach((b, ch) => { for (let i = 0; i < N; i++) b[i] *= k; out.copyToChannel(b, ch); });
    return out;
  })();
  cache.set(key, job); job.catch(() => cache.delete(key));
  return job;
}
/** keep memory flat: forget pieces of other chapters */
export function keepOnly(id) { for (const k of cache.keys()) if (!k.startsWith(id + ':')) cache.delete(k); }
