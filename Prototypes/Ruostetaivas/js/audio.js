'use strict';
// Everything is synthesised; no sound files.
const Snd = {
  ctx: null, on: true, loops: {}, last: {},
  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    try {
      const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.out = c.createGain(); this.out.gain.value = this.on ? .55 : 0; const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
      const b = this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const loop = (name, type, f, q, saw) => { const g = c.createGain(); g.gain.value = 0; const s = c.createBufferSource(); s.buffer = b; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; s.connect(fl).connect(g); s.start(); if (saw) { const o = c.createOscillator(), og = c.createGain(); o.type = 'sawtooth'; o.frequency.value = saw; og.gain.value = .22; o.connect(og).connect(fl); o.start(); } g.connect(this.out); this.loops[name] = g; };
      loop('torch', 'highpass', 2300, .8); loop('laser', 'bandpass', 900, 7, 74); loop('rain', 'highpass', 1500, .3); loop('low', 'lowpass', 320, .4); loop('jet', 'lowpass', 1100, .7, 52); loop('train', 'lowpass', 190, 1.4, 41); loop('haul', 'lowpass', 340, 2, 58); this.pad(c);
    } catch { this.ctx = null; }
  },
  toggle() { this.on = !this.on; if (this.out) this.out.gain.value = this.on ? .55 : 0; },
  set(n, v) { const g = this.loops[n]; if (g) g.gain.setTargetAtTime(v, this.ctx.currentTime, .05); },
  gate(n, ms) { const t = performance.now(); if (t - (this.last[n] || 0) < ms) return false; this.last[n] = t; return !!this.ctx && this.on; },
  tone(f, dur, v, type = 'sine', f2 = f, dly = 0) { const c = this.ctx, t = c.currentTime + dly, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + .02); },
  noise(dur, v, type, f, f2 = f) { const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), g = c.createGain(), fl = c.createBiquadFilter(); s.buffer = this.nb; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(fl).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + dur); },
  clank(m = 1, v = .3) { if (!this.gate('clank', 45)) return; const f = 520 / Math.cbrt(m) * (.85 + Math.random() * .3); for (const [k, a] of [[1, 1], [2.76, .5], [5.4, .3], [8.9, .14]]) this.tone(f * k, .5 / Math.sqrt(k) * Math.min(2, Math.cbrt(m)), v * a * .5); this.noise(.06, v * .6, 'bandpass', 1500); },
  thud(v = .4) { if (!this.gate('thud', 60)) return; this.tone(110, .22, v, 'sine', 38); this.noise(.1, v * .4, 'lowpass', 500); },
  boom(v = .9) { if (!this.gate('boom', 90)) return; this.tone(90, 1.1, v, 'sine', 24); this.noise(1.5, v * .8, 'lowpass', 1400, 70); },
  creak() { if (!this.gate('creak', 900)) return; const f = 90 + Math.random() * 90; this.tone(f, 1.1, .1, 'sawtooth', f * (1.3 + Math.random() * .5)); this.tone(f * 1.51, .9, .06, 'sawtooth', f * 1.2); },
  coin(k = 0) { if (!this.gate('coin', 40)) return; const f = 880 * Math.pow(1.0595, Math.min(24, k)); this.tone(f, .1, .12, 'triangle'); this.tone(f * 1.5, .22, .12, 'triangle', f * 1.5, .06); },
  buy() { if (!this.gate('buy', 60)) return;[523, 659, 784, 1046].forEach((f, i) => this.tone(f, .22, .13, 'triangle', f, i * .07)); },
  deny() { if (!this.gate('deny', 150)) return; this.tone(180, .16, .16, 'square', 120); },
  pop() { if (!this.gate('pop', 40)) return; this.tone(240, .09, .2, 'sine', 520); }, cut() { if (!this.gate('cut', 60)) return; this.tone(1500 + Math.random() * 500, .07, .05, 'square', 700); },
  pad(c) { const g = c.createGain(), f = c.createBiquadFilter(), l = c.createOscillator(), lg = c.createGain(); f.type = 'lowpass'; f.frequency.value = 240; l.frequency.value = .045; lg.gain.value = 110; l.connect(lg).connect(f.frequency); l.start(); for (const [h, d] of [[43.65, -4], [65.4, 5], [87.3, -7], [103.8, 6]]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = h; o.detune.value = d; const v = c.createGain(); v.gain.value = .2; o.connect(v).connect(f); o.start(); } g.gain.value = .11; f.connect(g).connect(this.out); this.loops.pad = g; },
  thunder(delay) { if (!this.ctx || !this.on) return; setTimeout(() => { this.noise(4.2, .34, 'lowpass', 420, 45); this.tone(48, 2.6, .22, 'sine', 24); }, delay * 1000); },
  pa() { if (!this.gate('pa', 300)) return; this.tone(620, .12, .09, 'square', 620); this.tone(465, .2, .09, 'square', 465, .13); },
  alarm() { if (!this.gate('alarm', 1500)) return; for (let i = 0; i < 3; i++) { this.tone(520, .28, .16, 'sawtooth', 780, i * .5); this.tone(780, .2, .12, 'sawtooth', 520, i * .5 + .28); } },
  siren() { if (!this.gate('sir2', 1200)) return; this.tone(290, 1.3, .15, 'sawtooth', 560); this.tone(292, 1.3, .1, 'square', 566); this.tone(560, 1.2, .13, 'sawtooth', 285, 1.25); },
  beep(n) { if (!this.gate('beep', 200)) return; this.tone(n > 1 ? 740 : 1110, .28, .22, 'square', n > 1 ? 740 : 1110); },
  groan() { if (!this.gate('groan', 1600)) return; for (const [f, d, v] of [[46, 3.4, .3], [69, 2.8, .16], [121, 2.1, .08], [183, 1.6, .05]]) this.tone(f, d, v, 'sawtooth', f * (.62 + Math.random() * .2)); this.noise(2.6, .16, 'bandpass', 240, 90); },
  quake(e) { if (!this.gate('quake', 700)) return; this.tone(70, 2.6, .95 * e, 'sine', 19); this.tone(41, 3.6, .7 * e, 'triangle', 18, .06); this.noise(4.5, .85 * e, 'lowpass', 1100, 40); for (let i = 0; i < 7; i++) this.tone(120 + Math.random() * 420, .5 + Math.random(), .07 * e, 'triangle', 60, .25 + i * .22 + Math.random() * .2); },
  zap() { if (!this.gate('zap', 80)) return; this.tone(1900, .35, .16, 'sawtooth', 90); this.noise(.4, .3, 'highpass', 2500, 500); },
  fan() { if (!this.gate('fan', 400)) return;[98, 146.8, 196, 293.7, 392].forEach((f, i) => { this.tone(f, 1.6, .11, 'sawtooth', f, i * .13); this.tone(f * 2, 1.2, .06, 'triangle', f * 2, i * .13); }); },
};
