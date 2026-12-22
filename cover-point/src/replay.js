// Records every joint of every player for each ball, then plays it back from another angle.
import * as THREE from 'three';
const HZ = 1 / 30, STR = 7;
const nodesOf = h => [h.root, h.hips, h.chest, h.neck, h.head, h.arms.L.sh, h.arms.L.el, h.arms.R.sh, h.arms.R.el, h.arms.L.hand, h.arms.R.hand, h.legs.L.hp, h.legs.L.kn, h.legs.L.ft, h.legs.R.hp, h.legs.R.kn, h.legs.R.ft, h.bat].filter(Boolean);

export class Recorder {
  start(humans) { // [{ key, h }]
    this.clip = { who: humans.map(x => ({ key: x.key, mirror: x.h.root.scale.x < 0 })), frames: [], ev: [], t: 0, marks: {} };
    this.nodes = humans.map(x => nodesOf(x.h)); this.size = 3 + this.nodes.reduce((a, n) => a + n.length * STR, 0); this.acc = HZ;
  }
  tick(dt, ball) {
    if (!this.clip) return; this.clip.t += dt; this.acc += dt;
    if (this.acc < HZ || this.clip.frames.length > 540) return; this.acc = 0;
    const f = new Float32Array(this.size + 1); f[0] = this.clip.t; f[1] = ball.x; f[2] = ball.y; f[3] = ball.z; let o = 4;
    for (const ns of this.nodes) for (const n of ns) { f[o] = n.position.x; f[o + 1] = n.position.y; f[o + 2] = n.position.z; f[o + 3] = n.quaternion.x; f[o + 4] = n.quaternion.y; f[o + 5] = n.quaternion.z; f[o + 6] = n.quaternion.w; o += STR; }
    this.clip.frames.push(f);
  }
  event(e) { if (this.clip) this.clip.ev.push({ ...e, t: this.clip.t }); }
  mark(k, v) { if (this.clip) this.clip.marks[k] = v === undefined ? this.clip.t : v; }
  take() { const c = this.clip; this.clip = null; return c; }
}

const V = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
export class Player {
  constructor(clip, humans, angle) { // humans in the same order as clip.who
    this.c = clip; this.nodes = humans.map(nodesOf); this.angle = angle; this.i = 0; this.ball = new THREE.Vector3(); this.ev = 0;
    const m = clip.marks; this.end = clip.frames.length ? clip.frames[clip.frames.length - 1][0] : 0;
    // trim: from just before release to a little after the key moment
    this.t = Math.max(0, (m.hit != null ? m.hit : m.key || 0) - 0.75);
    if (m.key != null) this.end = Math.min(this.end, m.key + 1.5);
  }
  get done() { return this.t >= this.end - 0.02; }
  speed() { const m = this.c.marks; const near = k => m[k] != null && this.t > m[k] - 0.35 && this.t < m[k] + 0.3; return near('hit') || near('key') ? 0.28 : 0.75; }
  step(dt, onEvent) {
    this.t = Math.min(this.end, this.t + dt * this.speed());
    while (this.ev < this.c.ev.length && this.c.ev[this.ev].t <= this.t) onEvent(this.c.ev[this.ev++]);
    const F = this.c.frames; if (!F.length) return;
    while (this.i < F.length - 2 && F[this.i + 1][0] < this.t) this.i++;
    const a = F[this.i], b = F[Math.min(F.length - 1, this.i + 1)]; const k = b[0] > a[0] ? Math.min(1, Math.max(0, (this.t - a[0]) / (b[0] - a[0]))) : 0;
    this.ball.set(a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k);
    let o = 4;
    for (const ns of this.nodes) for (const n of ns) {
      n.position.set(a[o] + (b[o] - a[o]) * k, a[o + 1] + (b[o + 1] - a[o + 1]) * k, a[o + 2] + (b[o + 2] - a[o + 2]) * k);
      Q1.set(a[o + 3], a[o + 4], a[o + 5], a[o + 6]); Q2.set(b[o + 3], b[o + 4], b[o + 5], b[o + 6]); n.quaternion.copy(Q1.slerp(Q2, k)); o += STR;
    }
  }
  camera(pos, look) { // returns fov
    const m = this.c.marks, b = this.ball, s = m.side || 1;
    if (this.angle === 'stump') { pos.set(0.9 * s, 0.55, 5.2); look.set(0, 0.75, -4); return 40; }
    if (this.angle === 'side') { pos.set(8.5 * s, 1.5, -1.6); look.set(0, 0.85, -1.2); return 34; }
    if (this.angle === 'catch' && m.at) {
      const [x, z] = m.at; V.set(x, 0, z + 10); const d = V.length() || 1; V.multiplyScalar(1 / d);
      if (this.t < m.key - 1.1) { pos.set(6 * s, 2.2, 4); look.copy(b); return Math.max(13, Math.min(40, 620 / Math.max(1, pos.distanceTo(b)))); }
      pos.set(x - V.x * 7 + V.z * 3, 2, z - V.z * 7 - V.x * 3); look.set(x, 1.3, z); return 42;
    }
    // chase: low behind the bat, following the ball away
    pos.set(3.2 * s + b.x * 0.25, 1.7 + Math.min(7, Math.hypot(b.x, b.z) * 0.1), 5.5 + b.z * 0.2); look.copy(b); if (look.y < 0.6) look.y = 0.6; return 46;
  }
}
