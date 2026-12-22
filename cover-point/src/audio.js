// Synthesised sound effects (no audio files, fully offline)
export class Audio {
  constructor() { this.ctx = null; this.on = true; this.crowd = false; this.crowdGain = null; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = this.on ? 0.9 : 0; this.master.connect(this.ctx.destination);
    // noise buffer
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate); const d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    this.brown = buf;
    const wb = this.ctx.createBuffer(1, len, this.ctx.sampleRate); const wd = wb.getChannelData(0);
    for (let i = 0; i < len; i++) wd[i] = Math.random() * 2 - 1;
    this.white = wb;
    // crowd ambience loop
    const src = this.ctx.createBufferSource(); src.buffer = this.brown; src.loop = true;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.5;
    this.crowdGain = this.ctx.createGain(); this.crowdGain.gain.value = this.crowd ? 0.12 : 0;
    src.connect(bp); bp.connect(this.crowdGain); this.crowdGain.connect(this.master); src.start();
  }
  setCrowd(v) { this.crowd = v; if (this.crowdGain) this.crowdGain.gain.value = v ? 0.12 : 0; }
  setOn(v) { this.on = v; if (this.master) this.master.gain.value = v ? 0.9 : 0; }
  _noise(dur, freq, q, gain, type = 'bandpass', buf) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(); s.buffer = buf || this.white;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  _tone(freq, dur, gain, type = 'sine', slide = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  bat(q = 1) { this._noise(0.09, 1800 + q * 900, 1.2, 0.9 * (0.5 + q * 0.5)); this._tone(420 + q * 200, 0.07, 0.5, 'triangle', 0.6); }
  edge() { this._noise(0.05, 3200, 3, 0.5); }
  bounce() { this._noise(0.05, 300, 1, 0.35); }
  pad() { this._noise(0.08, 500, 1, 0.5); this._tone(140, 0.08, 0.3); }
  stumps() { this._tone(900, 0.12, 0.4, 'square', 0.5); this._noise(0.15, 2500, 2, 0.6); this._tone(1300, 0.2, 0.25, 'triangle', 0.7); }
  gloves() { this._noise(0.06, 900, 1, 0.5); }
  click() { this._tone(1200, 0.04, 0.15, 'square'); }
  roar(level = 1, dur = 2.5) {
    if (!this.ctx || !this.crowd) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(); s.buffer = this.brown; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.6;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6 * level, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.1);
    // whistles
    for (let i = 0; i < 3 * level; i++) setTimeout(() => this._tone(1800 + Math.random() * 900, 0.4, 0.05, 'sine', 1.2), Math.random() * 900);
  }
  groan() {
    if (!this.ctx || !this.crowd) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(); s.buffer = this.brown; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(300, t + 1.2);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 1.5);
  }
  appeal() { if (!this.crowd) return; this._noise(0.9, 600, 0.8, 0.4, 'bandpass', this.brown); }
}
