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
      loop('torch', 'highpass', 2600, .8); loop('vac', 'bandpass', 520, 1.2, 96); loop('laser', 'bandpass', 1800, 6, 220); loop('wind', 'lowpass', 260, .5); loop('jet', 'lowpass', 900, .7, 60); this.set('wind', .16);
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
  fanfare() { if (!this.gate('fan', 400)) return;[392, 523, 659, 784, 659, 784, 1046].forEach((f, i) => { this.tone(f, .34, .14, 'square', f, i * .11); this.tone(f / 2, .34, .12, 'triangle', f / 2, i * .11); }); },
  deny() { if (!this.gate('deny', 150)) return; this.tone(180, .16, .16, 'square', 120); },
  quack() { if (!this.gate('quack', 200)) return; for (const d of [0, .24]) { this.tone(330, .18, .32, 'sawtooth', 210, d); this.tone(660, .16, .14, 'square', 400, d); } },
  punch() { if (!this.gate('punch', 60)) return; this.noise(.14, .5, 'highpass', 900, 3000); this.tone(150, .2, .6, 'sine', 45); },
  pop() { if (!this.gate('pop', 40)) return; this.tone(240, .09, .2, 'sine', 520); }, cut() { if (!this.gate('cut', 60)) return; this.tone(1500 + Math.random() * 500, .07, .05, 'square', 700); },
};
