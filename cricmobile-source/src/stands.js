// Turns a ground description from venues.js into meshes: stands, roofs, pavilions, landmarks, trees and the horizon.
import * as THREE from 'three';
const TAU = Math.PI * 2, C = h => new THREE.Color(h);
export const SECT = 24, STEP = TAU / SECT;
export const angleOf = i => Math.PI / 2 + i * STEP; // block i is centred here; +z is behind the batter
export function rng(seed) { let s = 7; for (const c of seed) s = (s * 31 + c.charCodeAt(0)) >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// tiers: [rows, row depth, row rise, height of the front wall]
const KINDS = {
  s: { tiers: [[8, 0.95, 0.42, 1.1]] }, m: { tiers: [[17, 0.95, 0.46, 1.6]] }, d: { tiers: [[14, 0.95, 0.44, 1.8], [13, 0.95, 0.6, 2.4]] },
  D: { tiers: [[21, 0.95, 0.46, 2], [17, 0.95, 0.62, 2.6]] }, t: { tiers: [[17, 0.95, 0.42, 1.8], [10, 0.95, 0.56, 2.6], [15, 0.92, 0.68, 3]] },
  p: { tiers: [[7, 0.95, 0.42, 1.1]] }, b: { bank: true },
};

// a pile of coloured triangles that becomes one mesh
export class Pile {
  constructor() { this.p = []; this.n = []; this.c = []; this.ix = []; }
  quad(a, b, c, d, n, col) { // corners in order, one normal for all or one for each
    const o = this.p.length / 3, N = Array.isArray(n[0]) ? n : [n, n, n, n];
    [a, b, c, d].forEach((v, i) => { this.p.push(v[0], v[1], v[2]); this.n.push(N[i][0], N[i][1], N[i][2]); this.c.push(col.r, col.g, col.b); });
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const k = (uy * vz - uz * vy) * N[0][0] + (uz * vx - ux * vz) * N[0][1] + (ux * vy - uy * vx) * N[0][2];
    if (k >= 0) this.ix.push(o, o + 1, o + 2, o, o + 2, o + 3); else this.ix.push(o, o + 2, o + 1, o, o + 3, o + 2);
  }
  add(geo, m, col) {
    const g = geo, o = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z); this.c.push(col.r, col.g, col.b); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.ix.push(o + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.ix.push(o + i);
    geo.dispose();
  }
  box(x, y, z, w, h, d, ry, col) { this.add(new THREE.BoxGeometry(w, h, d), new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z), col); }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.ix); return g;
  }
}

export function buildStands(v, R0, cz, SQ) { // SQ: sightscreen half width as an angle
  const quarter = Array.from({ length: 4 }, () => new Pile()), seats = [], tops = [], ribbon = new Pile(), uv = [], flags = [], lamps = new Pile();
  const conc = C('#a9b0b6'), concD = C('#7d858c'), dark = C('#39404a'), S = v.seats.map(C), roofC = C(v.rc || '#e8ecf2'), under = roofC.clone().multiply(new THREE.Color(0.95, 0.8, 1.02)), fascia = C(v.fascia || '#1f2a3d'), grass = C(v.dry ? '#7f8f45' : '#4d8a35');
  const at = (r, y, a) => [Math.cos(a) * r, y, cz + Math.sin(a) * r], rad = (nr, ny, a) => [Math.cos(a) * nr, ny, Math.sin(a) * nr];
  const strip = (G, a0, a1, r0, y0, r1, y1, col) => { const l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = -(y1 - y0) / l, ny = (r1 - r0) / l; G.quad(at(r0, y0, a0), at(r1, y1, a0), at(r1, y1, a1), at(r0, y0, a1), [rad(nr, ny, a0), rad(nr, ny, a0), rad(nr, ny, a1), rad(nr, ny, a1)], col); };
  const plan = v.plan; let block = 0;
  // neighbours of the same kind join up into one stand
  let first = 0; while (first < SECT && plan[(first + SECT - 1) % SECT] === plan[first]) first++; const whole = first >= SECT; if (whole) first = 0;
  const runs = []; for (let i = 0; i < SECT;) { const k = plan[(first + i) % SECT]; let n = 1; while (i + n < SECT && plan[(first + i + n) % SECT] === k) n++; runs.push([k, first + i, n]); i += n; }
  for (let i = 0; i < SECT; i++) tops.push({ r: R0, y: 0, roof: 0 });

  for (const [k, i0, n] of runs) {
    const kind = KINDS[k]; if (!kind) continue;
    const gap = whole ? 0 : 0.012, A0 = angleOf(i0) - STEP / 2 + gap, A1 = angleOf(i0 + n - 1) + STEP / 2 - gap, pick = a => quarter[Math.floor((((a - Math.PI / 4) % TAU) + TAU) % TAU / (TAU / 4)) % 4];
    if (kind.bank) { // grass bank with people sitting about on it
      const m = Math.ceil((A1 - A0) / 0.07), H = 5.5, D = 17, prof = [[0, 0.05], [2, 0.5], [9, 3.4], [14, H], [D, H], [D + 7, 0]];
      for (let j = 0; j < m; j++) { const a = A0 + (A1 - A0) * j / m, b = A0 + (A1 - A0) * (j + 1) / m, G = pick(a); for (let q = 0; q < prof.length - 1; q++) strip(G, a, b, R0 + prof[q][0], prof[q][1], R0 + prof[q + 1][0], prof[q + 1][1], grass.clone().multiplyScalar(0.92 + (j % 2) * 0.06)); }
      for (const e of [A0, A1]) for (let q = 1; q < prof.length - 1; q++) pick(e).quad(at(R0 + prof[q][0], prof[q][1], e), at(R0 + prof[q + 1][0], prof[q + 1][1], e), at(R0 + prof[q + 1][0], 0, e), at(R0 + prof[q][0], 0, e), [-Math.sin(e) * (e === A0 ? -1 : 1), 0, Math.cos(e) * (e === A0 ? -1 : 1)], grass);
      for (let r = 2.5; r < 16; r += 1.5) { const y = r < 9 ? 0.5 + (r - 2) / 7 * 2.9 : r < 14 ? 3.4 + (r - 9) / 5 * (H - 3.4) : H; seats.push({ r: R0 + r, y: y - 0.18, a0: A0 + 0.01, a1: A1 - 0.01, d: 0.42, shade: 1, loose: 1 }); }
      for (let i = 0; i < n; i++) tops[(i0 + i) % SECT] = { r: R0 + D, y: H, roof: 0 }; continue;
    }
    // side profile
    const prof = [[R0, 0.05]], rows = [], bands = []; let r = R0, y = 0.05;
    const go = (dr, dy, c) => { prof.push([r += dr, y += dy, c]); };
    kind.tiers.forEach(([cnt, rd, rh, wall], ti) => {
      if (ti) { go(1.2, 0, conc); bands.push([r, y, y + wall]); }
      go(0, wall, ti ? dark : fascia); if (ti) go(0.9, 0, conc);
      for (let i = 0; i < cnt; i++) { rows.push([r + rd * 0.55, y]); go(rd, 0, 's'); if (i < cnt - 1) go(0, rh, 'S'); }
    });
    let bodyTop = y;
    if (k === 'p') { const pc = C(v.pav || '#a4553c'); go(0.2, 0, conc); prof.windows = [[r, y + 1, y + 3.4]]; go(0, 4.4, pc); go(2.2, 0, conc); prof.windows.push([r, y + 0.9, y + 3.2]); go(0, 4.2, pc); go(7, 0, conc); }
    else { go(1.4, 0, conc); go(0, 1.1, concD); }
    const rt = v.roof && v.roof[k], top = { r, y }; go(0.5, 0, conc); go(0, -y + 0.05, k === 'p' ? C(v.pav || '#a4553c').multiplyScalar(0.85) : concD);
    // roof shape: where it starts and how high it sits
    const depth = r - R0, rIn = k === 'p' ? R0 + 7.2 : R0 + depth * (kind.tiers.length > 1 ? 0.42 : 0.2), rOut = r + 1.2, base = k === 'p' ? top.y + 0.1 : bodyTop + 3.4;
    // seats and steps
    const arc = (A1 - A0) * R0, blocks = Math.max(1, Math.round(arc / 13)), da = (A1 - A0) / blocks, ais = 0.55 / R0;
    for (let b = 0; b < blocks; b++, block++) {
      const s = A0 + b * da, e = s + da, col = S[block % S.length], tread = col.clone().multiplyScalar(0.62), cuts = [[s, s + ais, 1], [s + ais, (s + e) / 2, 0], [(s + e) / 2, e - ais, 0], [e - ais, e, 1]], G = pick(s);
      for (const [a, z, aisle] of cuts) for (let q = 1; q < prof.length; q++) { const P = prof[q - 1], Q = prof[q]; if (aisle && a !== s && 0) continue; strip(G, a, z, P[0], P[1], Q[0], Q[1], Q[2] === 'S' ? (aisle ? conc : col) : Q[2] === 's' ? (aisle ? conc : tread) : Q[2]); }
      for (const [rr, yy] of rows) seats.push({ r: rr, y: yy, a0: s + ais * 1.6, a1: e - ais * 1.6, d: 1, shade: rt && rr > rIn + 2 ? 0.7 : 1 });
      if (prof.windows) for (const [wr, y0, y1] of prof.windows) for (let w = 0; w < 5; w++) { const m = s + da * (w + 0.5) / 5, hw = da * 0.062, R = wr - 0.05; G.quad(at(R, y0, m - hw), at(R, y1, m - hw), at(R, y1, m + hw), at(R, y0, m + hw), rad(-1, 0, m), C('#2b3a48')); G.quad(at(R - 0.03, y1, m - hw * 1.25), at(R - 0.03, y1 + 0.22, m - hw * 1.25), at(R - 0.03, y1 + 0.22, m + hw * 1.25), at(R - 0.03, y1, m + hw * 1.25), rad(-1, 0, m), C('#f2eee4')); }
    }
    // the ends of a stand
    if (!whole) for (const [e, sg] of [[A0, -1], [A1, 1]]) {
      const pts = prof.map(p => new THREE.Vector2(p[0], p[1])), tri = THREE.ShapeUtils.triangulateShape(pts, []), G = pick(e), nn = [-Math.sin(e) * sg, 0, Math.cos(e) * sg], cc = k === 'p' ? C(v.pav || '#a4553c') : conc;
      for (const t of tri) { const q = t.map(i => at(pts[i].x, pts[i].y, e)); G.quad(q[0], q[1], q[2], q[2], nn, cc); }
    }
    // ribbon screens between the tiers
    for (const [br, y0, y1] of bands) { const m = Math.ceil((A1 - A0) / 0.06); for (let j = 0; j < m; j++) { const a = A0 + (A1 - A0) * j / m, b = A0 + (A1 - A0) * (j + 1) / m, h = Math.min(1.15, y1 - y0 - 0.5), yb = y0 + 0.45; ribbon.quad(at(br - 0.12, yb, a), at(br - 0.12, yb + h, a), at(br - 0.12, yb + h, b), at(br - 0.12, yb, b), rad(-1, 0, a), WHITE); const u0 = a * br / 518, u1 = b * br / 518; uv.push(-u0, 0, -u0, 1, -u1, 1, -u1, 0); } }
    // roof
    let roofY = 0;
    if (rt) {
      const bays = Math.max(1, Math.round(arc / (rt === 'sail' ? 14 : 11))), per = rt === 'sail' ? 8 : 2, m = bays * per, thick = rt === 'sail' ? 0.12 : 0.7;
      const H = (f, a01) => { // height at f (0 inner edge to 1 back) and position within a bay
        const w = Math.abs(Math.sin(a01 * Math.PI));
        if (rt === 'sail') return base + 1.5 + (1 - w) * 5.2 * (0.35 + 0.65 * Math.sin(Math.min(1, f * 1.25) * Math.PI * 0.75)) + (1 - f) * 1.2;
        if (rt === 'gable') return base + (k === 'p' ? 0 : 0.4) + (1 - Math.abs(f - 0.5) * 2) * (k === 'p' ? 4.6 : 3.4);
        if (rt === 'curve') return base + 0.4 + Math.sin((0.25 + f * 0.75) * Math.PI) * 5.6 + (1 - f) * 2.2;
        return base + 0.8 + (1 - f) * 2.6; };
      const F = rt === 'flat' ? [0, 1] : rt === 'gable' ? [0, 0.5, 1] : [0, 0.17, 0.34, 0.5, 0.67, 0.84, 1];
      for (let j = 0; j < m; j++) {
        const a = A0 + (A1 - A0) * j / m, b = A0 + (A1 - A0) * (j + 1) / m, ua = (j % per) / per, ub = ua + 1 / per, G = pick(a), scal = x => rt === 'sail' ? 1.6 * Math.sin(x * Math.PI) : 0;
        const R = (f, x) => rIn + scal(x) * (1 - f) + (rOut - rIn) * f;
        for (let q = 0; q < F.length - 1; q++) {
          const f0 = F[q], f1 = F[q + 1], p0 = at(R(f0, ua), H(f0, ua), a), p1 = at(R(f1, ua), H(f1, ua), a), p2 = at(R(f1, ub), H(f1, ub), b), p3 = at(R(f0, ub), H(f0, ub), b);
          const A = new THREE.Vector3(...p1).sub(new THREE.Vector3(...p0)), B = new THREE.Vector3(...p3).sub(new THREE.Vector3(...p0)), N = A.cross(B).normalize(); if (N.y < 0) N.negate(); const nn = [N.x, N.y, N.z], dn = [-N.x, -N.y, -N.z], lo = p => [p[0], p[1] - thick, p[2]];
          G.quad(p0, p1, p2, p3, nn, roofC); G.quad(lo(p0), lo(p1), lo(p2), lo(p3), dn, under);
          if (!q) { const edge = rt === 'sail' ? roofC : k === 'p' ? WHITE : fascia; G.quad(p0, lo(p0), lo(p3), p3, rad(-1, 0, a), edge); }
        }
        if (k === 'p' && rt === 'gable') { if (!whole && (j === 0 || j === m - 1)) { const e = j ? b : a, sg = j ? 1 : -1, f = [0, 0.5, 1].map(f => at(R(f, 0), H(f, 0), e)); G.quad(f[0], f[1], f[2], f[2], [-Math.sin(e) * sg, 0, Math.cos(e) * sg], C(v.pav || '#a4553c')); } }
        else if (j % per === 0) { // posts at the back, and at the front of old-style roofs
          const post = (pr, y0, y1) => { const q = at(pr, 0, a); G.box(q[0], (y0 + y1) / 2, q[2], 0.4, y1 - y0, 0.4, -a, rt === 'sail' ? WHITE : concD); };
          post(rOut - 0.8, top.y - 1, H(0.97, 0) - thick / 2); if (rt === 'gable') post(rIn + 1.2, rowY(rows, rIn + 1.2), H(0.08, 0) - thick / 2);
          if (rt === 'sail') { const q = at(rOut - 0.8, 0, a); G.box(q[0], H(0.8, 0) + 1.6, q[2], 0.22, 4, 0.22, -a, WHITE); }
        }
      }
      roofY = H(0.5, 0);
      if (v.lights === 'ring') { const m2 = Math.ceil((A1 - A0) / 0.05); for (let j = 0; j < m2; j++) { const a = A0 + (A1 - A0) * (j + 0.12) / m2, b = A0 + (A1 - A0) * (j + 0.88) / m2, y0 = H(0, 0.5) - thick - 0.9; lamps.quad(at(rIn - 0.1, y0, a), at(rIn - 0.1, y0 + 0.8, a), at(rIn - 0.1, y0 + 0.8, b), at(rIn - 0.1, y0, b), rad(-1, 0, a), WHITE); } }
    }
    if (k !== 's') { const c = Math.max(1, Math.round((A1 - A0) / 0.3)); for (let j = 0; j < c; j++) { const a = A0 + (A1 - A0) * (j + 0.5) / c, y0 = rt ? roofY : top.y, q = at(rt ? (rIn + rOut) / 2 : top.r, 0, a); pick(a).box(q[0], y0 + 2, q[2], 0.14, 5, 0.14, 0, WHITE); flags.push([q[0], y0 + 3.6, q[2]]); } }
    for (let i = 0; i < n; i++) tops[(i0 + i) % SECT] = { r, y: Math.max(top.y, roofY), roof: rt ? 1 : 0 };
  }
  marks(v, quarter, R0, cz, at, tops);
  let rg = null; if (ribbon.p.length) { rg = ribbon.geometry(); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
  return { piles: quarter.filter(q => q.p.length).map(q => q.geometry()), ribbon: rg, lamps: lamps.p.length ? lamps.geometry() : null, seats, tops, flags };
}
const WHITE = C('#f4f4f0');
const rowY = (rows, r) => { let y = 0; for (const [rr, yy] of rows) if (rr <= r + 0.5) y = yy; return y; };

// one-off things people know a ground by
function marks(v, Q, R0, cz, at, tops) {
  for (const [kind, i] of v.marks || []) {
    const a = angleOf(i), G = Q[0], T = tops[Math.round(i) % SECT], ry = -a - Math.PI / 2, M = (x, y, z, rx = 0) => { const p = at(z, y, a), t = [-Math.sin(a) * x, Math.cos(a) * x]; return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')).setPosition(p[0] + t[0], p[1], p[2] + t[1]); }; // x along the ground, z outwards
    const bx = (x, y, z, w, h, d, c, rx) => G.add(new THREE.BoxGeometry(w, h, d), M(x, y, z, rx), C(c)), cone = (x, y, z, r, h, c, s = 4) => G.add(new THREE.ConeGeometry(r, h, s).rotateY(Math.PI / 4), M(x, y, z), C(c));
    if (kind === 'pod') { // media centre on two legs
      const z = T.r + 1, y = T.y + 9; bx(-7, y / 2, z, 2.2, y, 3, '#e6e9ec'); bx(7, y / 2, z, 2.2, y, 3, '#e6e9ec');
      const s = new THREE.SphereGeometry(1, 28, 14).applyMatrix4(new THREE.Matrix4().makeScale(17, 4.6, 5)); G.add(s, M(0, y + 2, z), C('#f7f8f8'));
      const w = new THREE.SphereGeometry(1, 28, 6, 0, TAU, 1.2, 0.62).applyMatrix4(new THREE.Matrix4().makeScale(16.9, 4.9, 5.25)); G.add(w, M(0, y + 2, z - 0.2), C('#22303d'));
    } else if (kind === 'clock') { const z = T.r - 6, y = T.y; bx(0, y + 3, z, 4, 8, 4, '#efe9da'); bx(0, y + 5, z - 2.05, 2.4, 2.4, 0.1, '#ffffff'); bx(0, y + 5.4, z - 2.12, 0.2, 1, 0.1, '#1a1a1a'); bx(0.35, y + 5, z - 2.12, 0.8, 0.2, 0.1, '#1a1a1a'); cone(0, y + 9, z, 3.6, 4, '#3f7d5c');
    } else if (kind === 'manual') { // the old hand-worked scoreboard
      const z = R0 + 20; bx(0, 9, z, 24, 11, 3, '#26402f'); bx(0, 15.2, z, 26, 1.4, 4, '#f1efe6'); bx(0, 3, z, 24.6, 1, 3.4, '#f1efe6'); for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) bx(-9.4 + c * 3.75, 5 + r * 1.9, z - 1.55, 2.9, 1.1, 0.1, (r * 7 + c * 3) % 4 ? '#e9e6da' : '#e2b93b');
    } else if (kind === 'spire') { const z = R0 + 62; bx(0, 9, z, 8, 18, 14, '#c9bda6'); for (const x of [-4.5, 4.5]) { bx(x, 13, z - 7, 4.4, 26, 4.4, '#d3c7b0'); cone(x, 34, z - 7, 3.2, 17, '#6a7480'); } cone(0, 21, z, 8, 7, '#6a7480');
    } else if (kind === 'gas') { const z = R0 + 58, R = 17; for (let k = 0; k < 20; k++) { const q = k / 20 * TAU; bx(Math.cos(q) * R, 17, z + Math.sin(q) * R, 0.6, 34, 0.6, '#5f7f86'); } for (const y of [9, 17, 25, 33.5]) G.add(new THREE.TorusGeometry(R, 0.35, 4, 28).rotateX(Math.PI / 2), M(0, y, z), C('#5f7f86'));
    } else if (kind === 'fort') { const z = R0 + 46; for (let x = -88; x <= 88; x += 11) { const k = Math.abs(x) / 88, zz = z - k * k * 26; bx(x, 5.5, zz, 11.6, 11 + (x % 2 ? 0 : 0.8), 7, x % 3 ? '#8b8069' : '#978b72'); bx(x - 3, 11.8, zz - 2.6, 2.4, 1.4, 1.4, '#7d735e'); bx(x + 2.5, 11.8, zz - 2.6, 2.4, 1.4, 1.4, '#7d735e'); } bx(4, 17, z - 2, 6.5, 14, 6.5, '#e9dfc6'); bx(4, 20.5, z - 5.3, 3.4, 3.4, 0.2, '#ffffff'); cone(4, 26.5, z - 2, 5.6, 5, '#a8482f'); }
  }
}

export function treeGeometry(kind) {
  const G = new Pile(), T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), S = (g, a, b, c) => g.applyMatrix4(new THREE.Matrix4().makeScale(a, b, c));
  if (kind === 'palm') {
    G.add(new THREE.CylinderGeometry(0.16, 0.28, 9, 5), T(0, 4.5, 0), C('#8a7354'));
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, d = [Math.cos(a), Math.sin(a)], s = [-d[1] * 0.5, d[0] * 0.5], p = (r, y, w) => [d[0] * r + s[0] * w, 9 + y, d[1] * r + s[1] * w], c = C(i % 2 ? '#4f7f38' : '#5d8f42'); G.quad(p(0, 0, 0.4), p(1.7, 0.7, 1.1), p(1.7, 0.7, -1.1), p(0, 0, -0.4), [0, 1, 0], c); G.quad(p(1.7, 0.7, 1.1), p(3.6, -0.9, 0.2), p(3.6, -0.9, -0.2), p(1.7, 0.7, -1.1), [d[0] * 0.5, 0.8, d[1] * 0.5], c); }
  } else if (kind === 'pine') { G.add(new THREE.CylinderGeometry(0.2, 0.3, 2, 5), T(0, 1, 0), C('#5e4a35')); [[2.6, 5, 3.6], [2, 4.4, 6.4], [1.3, 3.6, 9]].forEach(([r, h, y], i) => G.add(new THREE.ConeGeometry(r, h, 7), T(0, y, 0), C(['#2f5a35', '#366640', '#3f724a'][i]))); }
  else { G.add(new THREE.CylinderGeometry(0.25, 0.4, 3.4, 5), T(0, 1.7, 0), C('#6a543c')); G.add(S(new THREE.IcosahedronGeometry(1, 1), 3, 2.6, 3), T(0, 5.4, 0), C('#47763a')); G.add(S(new THREE.IcosahedronGeometry(1, 1), 2.2, 2, 2.2), T(1.3, 7, 0.5), C('#548845')); G.add(S(new THREE.IcosahedronGeometry(1, 0), 2, 1.8, 2), T(-1.5, 6.3, -0.7), C('#3f6c34')); }
  return G.geometry();
}

// The horizon, painted on a strip all the way round. The middle of the strip is behind the batter.
export function paintHorizon(g, W, H, v, light) { // light: day, dusk, night
  const R = rng(v.id), base = H - 14, night = light === 'night', haze = { day: '#c4d6e8', dusk: '#d99f86', night: '#101a30' }[light];
  const mix = (c, k) => '#' + C(c).lerp(C(haze), k).multiplyScalar(night ? 0.55 : 1).getHexString();
  g.clearRect(0, 0, W, H);
  const ridge = (h, rough, col, x0 = 0, x1 = W, shape) => { // loops so the join does not show
    const ph = [R() * 6, R() * 6, R() * 6, R() * 6], f = i => { const t = i / W * TAU; return 0.5 + 0.22 * Math.sin(t * 3 + ph[0]) + 0.14 * Math.sin(t * 7 + ph[1]) + rough * (0.09 * Math.sin(t * 17 + ph[2]) + 0.06 * Math.sin(t * 41 + ph[3])); };
    g.fillStyle = col; g.beginPath(); g.moveTo(x0, H); for (let x = x0; x <= x1; x += 4) g.lineTo(x, base - h * f(x) * (shape ? shape((x - x0) / (x1 - x0)) : 1)); g.lineTo(x1, H); g.fill();
  };
  const city = (tall, step, wide) => { for (const [k, lay] of [[0.62, 0.7], [0.4, 1]]) for (let x = 0; x < W;) { const w = (9 + R() * 17) * wide, c = Math.exp(-Math.pow((x / W - 0.56) / 0.17, 2)) * 0.8 + 0.25, h = (10 + R() * R() * tall) * c * lay + 8; g.fillStyle = mix(['#8d9aa8', '#a59f96', '#77899c', '#9aa6ae'][(R() * 4) | 0], k); g.fillRect(x, base - h, w, h + 14); if (R() < 0.2 && h > 40) g.fillRect(x + w / 2 - 1, base - h - 12, 2, 12); g.fillStyle = night ? '#ffd98a' : mix('#5c6b7c', k + 0.1); for (let yy = base - h + 4; yy < base; yy += 6) for (let xx = x + 3; xx < x + w - 3; xx += 5) if (R() < (night ? 0.42 : 0.8)) g.fillRect(xx, yy, 2, 3); x += w + R() * step; } };
  for (const b of v.back || []) {
    if (b === 'sea') { const s = g.createLinearGradient(0, base - 16, 0, base + 6); s.addColorStop(0, mix('#3f8fc0', 0.35)); s.addColorStop(1, mix('#1f6f9e', 0.05)); g.fillStyle = s; g.fillRect(0, base - 16, W, 34); g.fillStyle = night ? 'rgba(160,190,230,.18)' : 'rgba(255,255,255,.4)'; for (let i = 0; i < 260; i++) g.fillRect(R() * W, base - 15 + R() * 14, 4 + R() * 14, 1); }
    else if (b === 'hills') { ridge(52, 0.5, mix('#6d8a6a', 0.55)); ridge(34, 0.7, mix('#5c7f4f', 0.3)); }
    else if (b === 'mountains') { ridge(120, 1.4, mix('#5f7d78', 0.6)); ridge(84, 1.2, mix('#4c7356', 0.35)); }
    else if (b === 'mount') { ridge(120, 0.5, mix('#61768a', 0.5), W * 0.2, W * 0.86, u => 2 * Math.pow(Math.sin(u * Math.PI), 1.6)); ridge(40, 0.6, mix('#55784f', 0.3)); }
    else if (b === 'table') { // a flat-topped mountain with a peak at one side
      const P = [[0.24, 0], [0.28, 40], [0.305, 128], [0.32, 104], [0.345, 74], [0.375, 140], [0.45, 146], [0.55, 143], [0.62, 147], [0.64, 96], [0.67, 62], [0.695, 86], [0.72, 40], [0.77, 0]]; g.fillStyle = mix('#6b7884', 0.4); g.beginPath(); g.moveTo(P[0][0] * W, H); P.forEach(([x, y]) => g.lineTo(x * W, base - y)); g.lineTo(0.77 * W, H); g.fill();
      g.strokeStyle = mix('#4d5964', 0.35); g.lineWidth = 2; for (let i = 0; i < 46; i++) { const x = (0.38 + R() * 0.24) * W; g.beginPath(); g.moveTo(x, base - 138 + R() * 8); g.lineTo(x + (R() - 0.5) * 14, base - 60 - R() * 30); g.stroke(); } ridge(46, 0.6, mix('#4d7048', 0.25));
    } else if (b === 'snow') { for (const [h, k] of [[185, 0.35], [130, 0.2]]) { let x = -30; while (x < W + 40) { const w = 90 + R() * 130, hh = h * (0.55 + R() * 0.45), px = x + w * (0.4 + R() * 0.2), top = base - hh; g.fillStyle = mix('#6f8199', k); g.beginPath(); g.moveTo(x - 40, H); g.lineTo(px, top); g.lineTo(x + w + 40, H); g.fill(); g.fillStyle = mix('#ffffff', k * 0.5); g.beginPath(); g.moveTo(px, top); const sl = hh * 0.42; g.lineTo(px + sl * (w + 40 - (px - x)) / hh, top + sl); for (let q = 0; q < 5; q++) g.lineTo(px + (0.6 - q * 0.3) * sl * 0.6, top + sl * (q % 2 ? 1.05 : 0.7)); g.lineTo(px - sl * (px - x + 40) / hh, top + sl); g.fill(); x += w * 0.7; } } }
    else if (b === 'city') city(120, 14, 1);
    else if (b === 'towers') { city(150, 24, 0.8); const x = W * 0.6; g.fillStyle = mix('#8fa4b8', 0.35); g.beginPath(); g.moveTo(x - 9, H); g.lineTo(x - 7, base - 90); g.lineTo(x - 3, base - 150); g.lineTo(x, base - 225); g.lineTo(x + 3, base - 150); g.lineTo(x + 7, base - 90); g.lineTo(x + 9, H); g.fill(); }
    else if (b === 'trees') for (const [r, k] of [[13, 0.4], [10, 0.12]]) for (let i = 0; i < W / 7; i++) { g.fillStyle = mix(['#4d7a3f', '#3f6b36', '#5a8748'][(R() * 3) | 0], k); g.beginPath(); g.arc(R() * W, base + 2 - R() * 6, r * (0.6 + R() * 0.6), 0, 7); g.fill(); }
  }
  g.fillStyle = mix(v.sand ? '#c9b48a' : '#5f7f49', 0.2); g.fillRect(0, base + 4, W, H);
}
