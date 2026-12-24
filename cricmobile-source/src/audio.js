// Synthesised sound effects (no audio files, fully offline)
import { Capacitor, registerPlugin } from '@capacitor/core';
const CROWD = 0.035; // ambient crowd level
class Audio {
  constructor() { this.ctx = null; this.on = true; this.crowd = false; this.crowdGain = null; }
  init() {
    if (this.ctx) { this.wake(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.session();
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = this.on ? 0.9 : 0; this.master.connect(this.ctx.destination);
    this.noise(); this.ambience();
  }
  // 'ambient' mixes with the user's music and stays out of Now Playing, but follows the silent switch; 'playback' is the other way round
  session() { try { if (navigator.audioSession) navigator.audioSession.type = this.loud ? 'playback' : 'ambient'; } catch (e) { } }
  setLoud(v) { this.loud = v; if (this.ctx) this.session(); }
  // play the stumps and say what happened
  async test() {
    this.init(); if (!this.ctx) return 'This browser cannot play sound';
    await Promise.race([this.ctx.resume().catch(() => { }), new Promise(r => setTimeout(r, 800))]);
    if (this.ctx.state !== 'running') return 'Sound is blocked. Close and reopen the app, then try again';
    this.stumps(); return 'Played. Nothing? Turn the volume up, or take the phone off mute';
  }
  noise() {
    // noise buffer
    const len = this.ctx.sampleRate * 6; // long buffer so the crowd loop isn't audible
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate); const d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    this.brown = buf;
    const wb = this.ctx.createBuffer(1, len, this.ctx.sampleRate); const wd = wb.getChannelData(0);
    for (let i = 0; i < len; i++) wd[i] = Math.random() * 2 - 1;
    this.white = wb;
  }
  ambience(rate = 0.07) {
    // crowd ambience loop
    const src = this.ctx.createBufferSource(); src.buffer = this.brown; src.loop = true;
    // soft low murmur (lowpass, quiet) with a slow swell instead of a constant hiss
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.3;
    this.crowdGain = this.ctx.createGain(); this.crowdGain.gain.value = this.crowd ? CROWD : 0;
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = rate; const lfoG = this.ctx.createGain(); lfoG.gain.value = CROWD * 0.35;
    lfo.connect(lfoG); this.swell = lfoG;
    src.connect(lp); lp.connect(this.crowdGain); lfoG.connect(this.crowdGain.gain); this.crowdGain.connect(this.master); src.start(); lfo.start();
  }
  // iOS also reports 'interrupted' (calls, Siri), so resume from anything that isn't running
  wake() { if (this.ctx && this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => { }); }
  sleep() { if (this.ctx) this.ctx.suspend().catch(() => { }); }
  setCrowd(v) { this.crowd = v; if (this.crowdGain) { this.crowdGain.gain.value = v ? CROWD : 0; this.swell.gain.value = v ? CROWD * 0.35 : 0; } }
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
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 750; f.Q.value = 0.3;
    // gentle swell and fade, no whistles
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * level, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * 4); s.stop(t + dur + 0.1);
  }
  groan() {
    if (!this.ctx || !this.crowd) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(); s.buffer = this.brown; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(300, t + 1.2);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 1.5);
  }
  appeal() { if (!this.crowd) return; this._noise(0.8, 500, 0.6, 0.12, 'lowpass', this.brown); }
}

// ----- iPhone app: same synth, rendered to WAVs and played by the native plugin in game-audio/ -----
// Web audio can mix with music or ignore the silent switch, not both; the native player does both.
const RATE = 44100, CROWD_LOOP = 12; // loop is a whole number of 6 s noise buffers and one swell, so it repeats cleanly
const LENGTH = { bat: 0.2, edge: 0.15, bounce: 0.15, pad: 0.2, stumps: 0.3, gloves: 0.15, click: 0.12, groan: 1.6, appeal: 0.9 };
function wav(samples, rate) { // 16-bit mono, as base64
  const n = samples.length, b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer);
  const tag = (o, t) => { for (let i = 0; i < 4; i++) b[o + i] = t.charCodeAt(i); };
  tag(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); tag(8, 'WAVE'); tag(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); tag(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
  return btoa(s);
}
class NativeAudio {
  constructor(plugin) { this.plugin = plugin; this.on = true; this.crowd = false; this.started = false; this.loaded = {}; }
  init() {
    if (this.started) return; this.started = true;
    for (const k of ['click', 'bounce', 'edge', 'pad', 'gloves', 'stumps', 'groan', 'appeal']) this._load(k);
    for (let q = 0; q <= 4; q++) this._load('bat', [q / 4]);
    this._loop();
  }
  setLoud() { } // always plays on mute
  async test() {
    this.init(); const id = await this._load('stumps'); if (!id) return 'The sound could not be made. Close and reopen the app';
    try { const r = await this.plugin.play({ id }); return r && r.playing === false ? 'The iPhone refused to play it' + (r.error ? ': ' + r.error : '') : 'Played. Nothing? Turn the volume up while it plays'; }
    catch (e) { return 'The sound player failed: ' + ((e && e.message) || e); }
  }
  wake() { } // the plugin pauses and resumes itself with the app
  sleep() { }
  setOn(v) { this.on = v; this._loop(); }
  setCrowd(v) { this.crowd = v; this._loop(); }
  async _render(secs, rate, fn) {
    const s = new Audio(); s.crowd = true;
    s.ctx = new OfflineAudioContext(1, Math.round(secs * rate), rate);
    s.master = s.ctx.createGain(); s.master.gain.value = 0.9; s.master.connect(s.ctx.destination);
    if (this.brown) { s.brown = this.brown; s.white = this.white; } else { s.noise(); this.brown = s.brown; this.white = s.white; }
    fn(s);
    return (await s.ctx.startRendering()).getChannelData(0);
  }
  _load(name, args = []) {
    const id = [name, ...args].join('_');
    return this.loaded[id] || (this.loaded[id] = this._render(LENGTH[name] || (args[1] || 2.5) + 0.1, RATE, s => s[name](...args))
      .then(d => this.plugin.load({ id, data: wav(d, RATE), voices: name === 'roar' ? 2 : 3 })).then(() => id)
      .catch(e => { console.warn('sound failed', id, e); delete this.loaded[id]; }));
  }
  async _play(name, args) { if (!this.on) return; const id = await this._load(name, args); if (id && this.on) this.plugin.play({ id }).catch(() => { }); }
  async _loop() {
    if (!this.started) return;
    if (this.on && this.crowd && !this.crowdLoad) {
      const rate = 22050;
      this.crowdLoad = this._render(CROWD_LOOP + 6, rate, s => s.ambience(1 / CROWD_LOOP)) // skip the first 6 s while the filter settles
        .then(d => this.plugin.load({ id: 'crowd', data: wav(d.subarray(6 * rate), rate) })).catch(e => { console.warn('crowd failed', e); this.crowdLoad = null; });
    }
    await this.crowdLoad;
    this.plugin.loop(this.on && this.crowd ? { id: 'crowd' } : {}).catch(() => { });
  }
  bat(q = 1) { this._play('bat', [Math.max(0, Math.min(4, Math.round(q * 4))) / 4]); }
  roar(level = 1, dur = 2.5) { if (this.crowd) this._play('roar', [level, dur]); }
  groan() { if (this.crowd) this._play('groan'); }
  appeal() { if (this.crowd) this._play('appeal'); }
}
for (const k of ['edge', 'bounce', 'pad', 'stumps', 'gloves', 'click']) NativeAudio.prototype[k] = function () { this._play(k); };

// App installs from before the plugin existed (build 15) still use web audio, which cannot play on mute without stopping the user's music
export const oldInstall = () => Capacitor.isNativePlatform() && !Capacitor.isPluginAvailable('GameAudio');
export const createAudio = () => Capacitor.isPluginAvailable('GameAudio') ? new NativeAudio(registerPlugin('GameAudio')) : new Audio();
