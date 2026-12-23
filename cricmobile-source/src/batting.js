// Batting strokes as key poses. Local axes: +x towards the bowler, +z towards the off side, right-hander (lefties are mirrored).
// The bat always reaches the ball at p = 0.62; the curves run through that point at full speed instead of stopping there.
import * as THREE from 'three';
const cl = THREE.MathUtils.clamp, sm = THREE.MathUtils.smoothstep, V = (x, y, z) => [x, y, z], D2R = Math.PI / 180;
// blade direction for a straight-bat stroke: 0 hangs down, positive swings through towards az, negative is the backlift
const blade = (deg, az) => { const s = Math.sin(deg * D2R), c = Math.cos(deg * D2R); return [Math.cos(az) * s, -c, Math.sin(az) * s]; };
export const HIT = 0.62;
export const GUARD = { hp: V(0.02, 0.87, 0.33), d: V(-0.25, -1, 0.12), body: V(0.25, 0, 0.15) }, READY = { hp: V(-0.13, 1.08, 0.3), d: blade(-118, 0.35), body: V(0.12, 0, 0.13) };

// key: [p, hands, blade, [chest turn, hip turn, chest lean, side lean, front elbow]]
export function stroke(shot) {
  if (shot.keys) return shot.keys;
  const th = shot.theta || 0, cx = Math.cos(th), sz = Math.sin(th), a = Math.abs(th), off = sz >= 0, act = shot.action, K = [[0, READY.hp, READY.d, [0.12, 0, 0.13, 0, 0]]];
  let kind; const flair = shot.flair == null ? (shot.flair = Math.random()) : shot.flair;
  if (act === 'defend') {
    kind = shot.front ? 'blockF' : 'blockB'; const y = shot.front ? 0.84 : 0.98, x = shot.front ? 0.27 : 0.08;
    K.push([0.2, V(-0.16, 1.1, 0.29), blade(-122, 0.2), [0.02, 0, 0.12, 0, 0.2]], [0.44, V(0.08, y + 0.06, 0.34), blade(-38, 0), [0.1, 0.02, 0.18, 0.05, 0.7]],
      [HIT, V(x + 0.05 * cx, y, 0.36 + 0.05 * sz), blade(-17, 0.3 * th), [0.16, 0.06, 0.22, 0.1, 1]], [0.85, V(x + 0.04, y + 0.01, 0.36 + 0.03 * sz), blade(-13, 0.3 * th), [0.18, 0.07, 0.22, 0.1, 1]], [2.4, V(x + 0.02, y + 0.03, 0.36), blade(-10, 0), [0.24, 0.1, 0.16, 0.06, 0.7]]);
  } else if (act === 'sweep') {
    const ramp = a > 2.5; kind = ramp ? 'ramp' : 'sweep';
    K.push([0.2, V(-0.16, 1.1, 0.28), blade(-125, 0.4), [-0.05, 0, 0.2, 0, 0]]);
    if (ramp) K.push([0.32, V(0.06, 0.92, 0.38), blade(-48, 0.4), [0.12, 0.08, 0.3, 0.06, 0]], [0.45, V(0.24, 0.72, 0.42), V(0.55, -0.7, 0.35), [0.3, 0.2, 0.35, 0.12, 0]], [HIT, V(0.38, 0.6, 0.42), V(0.92, 0.1, 0.35), [0.35, 0.25, 0.35, 0.12, 0]], [0.82, V(0.32, 0.98, 0.36), V(0.45, 0.9, 0.2), [0.3, 0.2, 0.15, 0, 0]], [1.1, V(0.12, 1.12, 0.32), V(-0.5, 0.85, 0.05), [0.2, 0.1, 0.02, 0, 0]]);
    else if (!off) K.push([0.42, V(0.12, 0.82, 0.44), V(-0.1, 0.1, 1), [-0.1, 0.05, 0.32, 0.1, 0]], [HIT, V(0.38, 0.52, 0.38), V(0.86, -0.22, 0.42), [0.42, 0.25, 0.4, 0.15, 0]], [0.78, V(0.42, 0.62, 0.12), V(0.5, 0, -0.85), [0.85, 0.45, 0.3, 0.1, 0]], [1.15, V(0.2, 0.98, -0.06), V(-0.6, 0.55, -0.55), [1.05, 0.55, 0.12, 0, 0]]);
    else K.push([0.42, V(0.26, 0.76, 0.16), V(0.35, 0.05, -0.95), [0.75, 0.4, 0.32, 0.1, 0]], [HIT, V(0.4, 0.52, 0.38), V(0.9, -0.22, 0.2), [0.5, 0.3, 0.4, 0.15, 0]], [0.78, V(0.32, 0.62, 0.46), V(0.35, 0, 0.94), [0.1, 0.1, 0.3, 0.1, 0]], [1.15, V(0.06, 1, 0.42), V(-0.55, 0.7, 0.45), [-0.25, 0, 0.12, 0, 0]]);
  } else if (shot.short && a > 0.55) {
    if (off) { kind = 'cut'; K.push([0.22, V(-0.24, 1.32, 0.2), V(-0.55, 0.85, -0.2), [-0.38, -0.12, 0.1, 0, 0]], [0.44, V(-0.02, 1.27, 0.34), V(-0.72, 0.35, 0.62), [-0.2, -0.05, 0.2, 0, 0]],
      [HIT, V(0.16, 1.14, 0.43), V(cx * 0.3 + 0.12, -0.18, 1), [0.08, 0, 0.28, 0, 0]], [0.78, V(0.28, 1.12, 0.38), V(0.92, -0.05, 0.42), [0.32, 0.05, 0.25, 0, 0]], [1, V(0.3, 1.3, 0.24), V(0.72, 0.5, -0.5), [0.5, 0.12, 0.15, 0, 0]], [1.25, V(0.2, 1.42, 0.14), V(0.05, 0.75, -0.7), [0.55, 0.15, 0.08, 0, 0]]); }
    else { kind = 'pull'; const up = act === 'loft' ? 0.1 : 0; K.push([0.22, V(-0.24, 1.34, 0.2), V(-0.35, 0.95, 0.05), [-0.25, -0.05, 0.06, 0, 0]], [0.44, V(0.02, 1.3, 0.38), V(-0.25, 0.25, 0.95), [0.1, 0.15, 0.1, 0, 0]],
      [HIT, V(0.32, 1.17, 0.36), V(0.84, -0.12 + up, 0.5), [0.6, 0.5, 0.08, -0.03, 0]], [0.77, V(0.4, 1.24, 0.06), V(0.6, 0.08, -0.8), [0.85, 0.8, 0.02, -0.05, 0]], [0.98, V(0.26, 1.42, -0.12), V(-0.35, 0.4, -0.85), [0.95, 1.05, -0.03, -0.05, 0]], [1.25, V(0.1, 1.46, -0.16), V(-0.85, 0.5, -0.1), [0.95, 1.15, -0.05, -0.05, 0]]); }
  } else {
    const loft = act === 'loft', fine = a > 1.9, flick = !off && a > 0.9 && !fine, back = shot.short || !shot.front; kind = fine ? 'glide' : flick ? 'flick' : back ? 'punch' : loft ? 'loft' : 'drive';
    const lift = back ? 0.12 : 0, y = 0.86 + lift, az = cl(th, -1.7, 1.5), bx = back && !fine ? 0.16 : 0, h = V(0.24 + 0.12 * cx - bx, y, 0.38 + 0.12 * sz), full = loft || flair > 0.35;
    K.push([0.2, V(-0.24, loft ? 1.3 : 1.2, 0.26), blade(loft ? -165 : -146, 0.3), [-0.2, -0.06, 0.1, 0, 0.3]], [0.42, V(0, 0.98 + lift, 0.33), blade(-72, 0.35 * az), [0.02, 0, 0.16, 0.06, 0.8]], [HIT, h, V(0.45 * cx, -1, 0.45 * sz), [0.26, 0.1, 0.18, 0.1, 1]]);
    if (fine) K.push([0.82, V(0.3, y + 0.02, 0.4 + 0.08 * sz), blade(48, az), [0.3, 0.1, 0.2, 0.08, 0.7]], [1.2, V(0.26, y + 0.12, 0.38), blade(62, az), [0.35, 0.12, 0.12, 0.04, 0.4]]);
    else if (flick) K.push([0.77, V(0.38, y + 0.14, 0.26), blade(72, az), [0.5, 0.3, 0.12, 0.08, 0.4]], [0.96, V(0.36, 1.26, 0.08), V(0.1, 0.55, -0.85), [0.72, 0.45, 0.04, 0.02, 0.2]], [1.25, V(0.24, 1.36, 0.02), V(-0.6, 0.75, -0.3), [0.78, 0.5, 0, 0, 0]]);
    else if (!full) K.push([0.77, V(0.42 - bx, y + 0.18, 0.34 + 0.1 * sz), blade(66, az), [0.42, 0.18, 0.14, 0.12, 1]], [1, V(0.44 - bx, y + 0.44, 0.3 + 0.1 * sz), blade(122, az), [0.52, 0.24, 0.08, 0.1, 1]], [1.3, V(0.42 - bx, y + 0.5, 0.28 + 0.08 * sz), blade(134, az), [0.55, 0.26, 0.06, 0.08, 0.9]]); // held, pointing where it went
    else K.push([0.77, V(0.44 - bx, y + 0.24, 0.32 + 0.08 * sz), blade(88, az), [0.48, 0.24, 0.1, 0.12, 0.9]], [0.95, V(0.38, loft ? 1.5 : 1.4, 0.2 + 0.05 * sz), blade(158, az), [0.72, 0.42, loft ? -0.1 : 0, 0.08, 0.6]], [1.22, V(0.2, loft ? 1.56 : 1.48, 0.1), blade(loft ? 246 : 228, 0.35 * az), [0.88, 0.55, loft ? -0.16 : -0.04, 0.03, 0.2]]);
  }
  shot.kind = kind; return shot.keys = K;
}
// smooth curve through uneven keys
const at = (K, i, c, k) => K[i][c][k];
function hermite(K, p, c, k) {
  const n = K.length; if (p <= K[0][0]) return at(K, 0, c, k); if (p >= K[n - 1][0]) return at(K, n - 1, c, k);
  let i = 0; while (p > K[i + 1][0]) i++; const h = K[i + 1][0] - K[i][0], u = (p - K[i][0]) / h, v0 = at(K, i, c, k), v1 = at(K, i + 1, c, k), d = (v1 - v0) / h;
  const m = j => { if (j <= 0 || j >= n - 1) return 0; const a = (at(K, j, c, k) - at(K, j - 1, c, k)) / (K[j][0] - K[j - 1][0]), b = (at(K, j + 1, c, k) - at(K, j, c, k)) / (K[j + 1][0] - K[j][0]), wa = K[j + 1][0] - K[j][0], wb = K[j][0] - K[j - 1][0], s = (a * wa + b * wb) / (wa + wb), lim = 2.5 * Math.min(Math.abs(a), Math.abs(b)) + 0.3; return cl(s, -lim, lim); };
  const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * h * m(i) + (3 * u2 - 2 * u3) * v1 + (u3 - u2) * h * m(i + 1);
}
export function sample(shot, p, out) {
  const K = stroke(shot), v = (o, c) => o.set(hermite(K, p, c, 0), hermite(K, p, c, 1), hermite(K, p, c, 2));
  v(out.hp, 1); v(out.dir, 2).normalize(); for (let k = 0; k < 5; k++) out.body[k] = hermite(K, p, 3, k); return out;
}

// feet and hips for each stroke; s runs 0 to 1 as the batter gets into position, e as they come out of it
export function feet(shot, p) {
  const th = shot.theta || 0, sz = Math.sin(th), s = sm(p, 0.05, 0.5), e = sm(p, 0.6, 1.15), up = Math.sin(cl((p - 0.05) / 0.45, 0, 1) * Math.PI), k = shot.kind, F = { hx: 0, hy: 0.85, hz: 0, L: [0.2, 0, -0.02, 0.35, 0], R: [-0.2, 0, -0.02, -0.05, 0], pole: null };
  if (k === 'drive' || k === 'blockF' || k === 'loft' || k === 'glide' || k === 'flick') {
    const len = k === 'blockF' ? 0.36 : k === 'loft' ? 0.36 : k === 'drive' ? 0.44 : 0.28, open = k === 'loft' ? 0.35 : 0;
    F.hx = (k === 'loft' ? 0.2 : 0.27) * s + 0.06 * e; F.hy = 0.85 + 0.03 * s - (k === 'drive' ? 0.1 : k === 'blockF' ? 0.09 : 0.05) * s + (k === 'loft' ? 0.05 : 0.03) * e; F.hz = 0.05 * s;
    F.L = [0.2 + len * s, up * 0.07, -0.02 + (k === 'flick' ? 0.02 : 0.05 + 0.1 * sz) * s - open * 0.3 * s, 0.35 + (0.55 + open) * s, -0.35 * up]; // toes up as the heel lands
    F.R = [-0.2 + (0.07 + (k === 'loft' ? 0.1 : 0)) * e, (k === 'blockF' ? 0.03 : 0.1) * e, -0.02, 0.7 * e, (k === 'blockF' ? 0.3 : 0.75) * e];
  } else if (k === 'punch' || k === 'blockB' || k === 'cut') {
    const cut = k === 'cut'; F.hx = -0.16 * s + (cut ? 0 : 0.08) * e; F.hy = 0.85 + (cut ? 0 : 0.05) * s; F.hz = (cut ? 0.07 : 0.03) * s;
    F.R = [-0.2 - 0.24 * s, up * 0.07, -0.02 + (cut ? 0.14 : 0.06) * s, -0.05 + (cut ? -0.15 : 0.1) * s, 0]; F.L = [0.2 - 0.16 * s, 0.03 * s, -0.02 + 0.02 * s, 0.35 + 0.2 * s + 0.3 * e, 0.25 * s];
  } else if (k === 'pull') { // back, then swivel with the front leg swinging clear
    F.hx = -0.14 * s; F.hy = 0.85 + 0.04 * s; F.R = [-0.2 - 0.16 * s, up * 0.05, -0.02 + 0.06 * s, -0.05 + 1.0 * e, 0.12 * e]; F.L = [0.2 - 0.02 * s - 0.14 * e, 0.02 * s + 0.1 * Math.sin(e * Math.PI), -0.02 - 0.08 * s - 0.26 * e, 0.35 + 0.5 * s + 0.75 * e, 0.2 * e];
  } else { // down on the back knee
    F.hy = 0.85 - 0.31 * s; F.hx = 0.06 * s; F.L = [0.2 + 0.42 * s, up * 0.05, 0.06 * s, 0.35 + 0.8 * s, 0]; F.R = [-0.2 - 0.3 * s, 0.06 * s, -0.04, 0.9 * s, 1.1 * s]; F.pole = [0.6 * s, -0.7 * s, 1 - 0.7 * s];
  }
  return F;
}
