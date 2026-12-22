// Builds a whole cricketer as one smooth skinned mesh: sculpted head and hands, fitted kit,
// a painted face and shirt, pads, gloves, helmet and shoes. One draw call per player.
import * as THREE from 'three';

export const J = { hips: 0, chest: 1, neck: 2, head: 3, shL: 4, elL: 5, haL: 6, shR: 7, elR: 8, haR: 9, hpL: 10, knL: 11, ftL: 12, hpR: 13, knR: 14, ftR: 15 };
const PI = Math.PI, sin = Math.sin, cos = Math.cos, abs = Math.abs, exp = Math.exp;
const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const g1 = (x, s) => exp(-x * x / (2 * s * s)), spow = (x, p) => Math.sign(x) * Math.pow(abs(x), p);
const C = h => new THREE.Color(h), tint = (c, k) => c.clone().multiplyScalar(k), blend = (a, b, t) => a.clone().lerp(b, t);
export const lum = h => { const c = C(h); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
const contrast = (a, b) => { const x = lum(a) + 0.05, y = lum(b) + 0.05; return x > y ? x / y : y / x; };
const WHITE = C('#ffffff');
// smooth curve through keys [t, a, b, ...]
function curve(keys, t) {
  const n = keys.length; if (t <= keys[0][0]) return keys[0].slice(1); if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
  let i = 0; while (t > keys[i + 1][0]) i++; const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)], h = k2[0] - k1[0], u = (t - k1[0]) / h, out = [];
  for (let c = 1; c < k1.length; c++) { const m1 = (k2[c] - k0[c]) / (k2[0] - k0[0]) * h, m2 = (k3[c] - k1[c]) / (k3[0] - k1[0]) * h, u2 = u * u, u3 = u2 * u; out.push((2 * u3 - 3 * u2 + 1) * k1[c] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * k2[c] + (u3 - u2) * m2); }
  return out;
}
// material kinds: roughness, cloth folds, metalness
const CLOTH = [0.86, 1, 0], SKIN = [0.52, 0, 0], PAD = [0.62, 0.12, 0], SHELL = [0.3, 0, 0.05], STEEL = [0.32, 0, 0.75], LEATHER = [0.45, 0.05, 0], HAIRM = [0.72, 0, 0], FELT = [0.9, 0.25, 0];

let BASE = 0.8, DETAIL = 0.8; export function setDetail(q) { BASE = q === 'low' ? 0.55 : q === 'medium' ? 0.7 : 0.8; }

export class Builder {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.m = []; this.bi = []; this.bw = []; this.ix = []; }
  // f(u, v) gives a point; closed in u unless open
  surf(nu, nv, f, o) {
    nu = Math.max(4, Math.round(nu * DETAIL)); nv = Math.max(2, Math.round(nv * DETAIL)); if (o.minU) nu = Math.max(o.minU, nu); if (o.minV) nv = Math.max(o.minV, nv);
    const base = this.p.length / 3, off = o.at || [0, 0, 0], E = 0.004, N = []; let vote = 0; const cen = [];
    const q = (u, v) => f(o.open ? cl(u) : u - Math.floor(u), cl(v));
    for (let j = 0; j <= nv; j++) {
      const v = j / nv; let cx = 0, cy = 0, cz = 0; const row = [];
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, P = o.open || i < nu ? q(u, v) : row[0]; row.push(P); if (i < nu) { cx += P[0] / nu; cy += P[1] / nu; cz += P[2] / nu; }
        const vv = cl(v, E * 2, 1 - E * 2), a = q(u - E, vv), b = q(u + E, vv), c = q(u, vv - E), d = q(u, vv + E);
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
        let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; N.push([x / l, y / l, z / l]);
      }
      cen.push([cx, cy, cz]);
      for (let i = 0; i <= nu; i++) {
        const P = row[i], u = i / nu, n = N[N.length - nu - 1 + i], w = [P[0] + off[0], P[1] + off[1], P[2] + off[2]]; vote += n[0] * (P[0] - cx) + n[1] * (P[1] - cy) + n[2] * (P[2] - cz);
        this.p.push(w[0], w[1], w[2]); const uv = o.uv ? o.uv(u, v, P) : [0.9875, 0.03]; this.u.push(uv[0], uv[1]);
        let k = typeof o.c === 'function' ? o.c(u, v, P) : o.c; const ao = o.ao ? o.ao(P, u, v) : 1; this.c.push(k.r * ao, k.g * ao, k.b * ao);
        const m = typeof o.m === 'function' ? o.m(u, v, P) : o.m; this.m.push(m[0], m[1], m[2]);
        const W = typeof o.w === 'number' ? [[o.w, 1]] : o.w(w, u, v); for (let k2 = 0; k2 < 4; k2++) { this.bi.push(W[k2] ? W[k2][0] : 0); this.bw.push(W[k2] ? W[k2][1] : 0); }
      }
    }
    const s = o.out ? o.out : vote < 0 ? -1 : 1; for (const n of N) this.n.push(n[0] * s, n[1] * s, n[2] * s);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (s > 0) this.ix.push(a, b, c, b, d, c); else this.ix.push(a, c, b, b, c, d); }
    return this;
  }
  // a tube along path(t), radius r(t) or [across, up]
  tube(path, r, nu, nt, o, ref = [0, 0, 1]) {
    return this.surf(nu, nt, (u, v) => {
      const e = 0.01, a = path(cl(v - e)), b = path(cl(v + e)), P = path(v), T = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), N = new THREE.Vector3(...ref).cross(T).normalize(), B = new THREE.Vector3().crossVectors(T, N);
      let R = typeof r === 'function' ? r(v) : r; if (!Array.isArray(R)) R = [R, R]; const x = cos(u * 2 * PI) * R[0], y = sin(u * 2 * PI) * R[1]; return [P[0] + N.x * x + B.x * y, P[1] + N.y * x + B.y * y, P[2] + N.z * x + B.z * y];
    }, o);
  }
  geometry(skinned = true) {
    const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    F('position', this.p, 3); F('normal', this.n, 3); F('uv', this.u, 2); F('color', this.c, 3); F('aMat', this.m, 3);
    if (skinned) { g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.bi, 4)); F('skinWeight', this.bw, 4); }
    g.setIndex(this.ix); return g;
  }
}
const cap = (r, e = 0.18) => t => r * Math.sqrt(Math.max(0, t < e ? 1 - (1 - t / e) ** 2 : t > 1 - e ? 1 - (1 - (1 - t) / e) ** 2 : 1)); // rounded ends

// ---------- material ----------
export function humanMaterial(map) {
  const m = new THREE.MeshStandardMaterial({ map: map || null, vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; varying vec3 vMat; varying vec3 vBP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat; vBP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vMat; varying vec3 vBP;
      float folds(vec3 p) {
        float a = sin(p.y * 46. + sin(p.x * 21. + p.z * 17.) * 2.1 + p.z * 24.), b = sin(p.y * 27. - p.x * 38. + sin(p.y * 13. + p.z * 31.) * 1.7);
        return (a * a * a * .55 + b * abs(b) * .75) * .0019;
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.z;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (vMat.y > .01) {
        float px = length(fwidth(vBP)); float h = folds(vBP) * vMat.y * (1. - smoothstep(.006, .03, px));
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
        vec3 gr = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); normal = normalize(abs(det) * normal - gr);
      }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float fr = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 3.); totalEmissiveRadiance += diffuseColor.rgb * (.2 + fr * .22) * (1. - vMat.z); }`);
  };
  m.customProgramCacheKey = () => 'human2'; return m;
}

// ---------- head shape ----------
const HY = 0.06, HR = 0.118; // centre and half height in head space
const sToA = s => PI * s * (0.45 + 0.55 * s * s);
function headPt(a, y, o = {}) {
  const k = cl((y - HY) / HR, -1, 1), c = Math.pow(1 - Math.pow(abs(k), k < 0 ? 2.7 : 2.15), k < 0 ? 1 / 2.3 : 1 / 2.05), ca = cos(a), sa = sin(a);
  let x = 0.0785 * spow(sa, 0.94) * c, z = (ca > 0 ? 0.094 * Math.pow(ca, 0.82) : 0.1 * -Math.pow(-ca, 0.9)) * c;
  const low = ss(0.05, -0.055, y); x *= 1 - (o.jaw || 0.2) * low; z *= z < 0 ? 1 - 0.42 * low : 1 - 0.03 * low;
  const f = ss(0.15, 0.6, ca); if (f > 0 && !o.smooth) {
    const ax = abs(x); let d = 0;
    const np = cl((0.076 - y) / 0.047); d += g1(x, 0.0085 + 0.003 * np) * (y > 0.029 ? 0.003 + 0.0215 * np * np * 0.75 + 0.006 * np : 0.0265 * ss(0.012, 0.029, y)) * ss(0.105, 0.075, y);
    d += g1(ax - 0.0125, 0.0055) * g1(y - 0.031, 0.007) * 0.0075;
    d -= g1(ax - 0.031, 0.0165) * g1(y - 0.0725, 0.0115) * 0.0115; d += g1(ax - 0.031, 0.0085) * g1(y - 0.0705, 0.0062) * 0.0052;
    d += ss(0.056, 0.03, ax) * g1(y - 0.0905, 0.0075) * 0.0045; d += g1(ax - 0.047, 0.014) * g1(y - 0.044, 0.014) * 0.0045;
    d += g1(x, 0.017) * (g1(y - 0.0055, 0.0042) * 0.0055 + g1(y + 0.0065, 0.005) * 0.006 - g1(y + 0.0005, 0.0018) * 0.0035); d -= g1(x, 0.02) * g1(y + 0.0185, 0.005) * 0.003;
    d += g1(x, 0.019) * g1(y + 0.036, 0.012) * 0.009; d -= g1(ax - 0.036, 0.012) * g1(y - 0.008, 0.016) * 0.003; z += d * f;
  }
  return [x, y, z];
}
const shell = (a, y, t, jaw) => { const p = headPt(a, y, { smooth: true, jaw }), d = [p[0], (p[1] - HY) * 0.8, p[2]], l = Math.hypot(...d) || 1; return [p[0] + d[0] / l * t, p[1] + d[1] / l * t, p[2] + d[2] / l * t]; };
const hairline = (a, st) => { const x = abs(a); const f = curve([[0, 0.139], [0.5, 0.138], [0.78, 0.121], [1.02, 0.097], [1.2, 0.082], [1.34, 0.05], [1.44, 0.056], [1.56, 0.086], [1.8, 0.084], [2.05, 0.045], [2.4, 0.008], [PI, -0.008]], x)[0] + 0.0022 * sin(a * 31) * ss(1.1, 0.7, x) + 0.0018 * sin(a * 53 + 1); return st === 4 && x > 1.7 ? mix(f, -0.05, ss(1.7, 2.1, x)) : f; };

// ---------- painted atlas (1024 x 512): shirt on the left, head on the right ----------
const AW = 1024, AH = 512, TW = 640, HX = 640, HS = 384, TY0 = 0.88, TY1 = 1.63;
const torsoUV = (u, y) => [u * TW / AW, 1 - (1 - (y - TY0) / (TY1 - TY0))];
const headUV = (s, y) => [(HX + 4 + (s + 1) / 2 * (HS - 24)) / AW, 1 - (4 + (1 - (y + 0.07) / 0.26) * (HS - 8)) / AH];
function rng(seed) { let s = seed || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

function paint(cv, o, mirror) {
  const k = cv.width / AW, g = cv.getContext('2d'), R = rng(o.seed); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, AW, AH); g.fillStyle = '#fff'; g.fillRect(0, 0, AW, AH);
  // ---- shirt: u 0 right side, .25 front, .5 left side, .75 back
  const Y = y => (1 - (y - TY0) / (TY1 - TY0)) * AH, white = lum(o.shirt) > 0.75;
  g.save(); g.beginPath(); g.rect(0, 0, TW, AH); g.clip(); g.fillStyle = o.shirt; g.fillRect(0, 0, TW, AH);
  if (!white && !o.umpire) {
    const st = o.seedTeam % 3; g.globalAlpha = 0.13; g.fillStyle = lum(o.shirt) > 0.35 ? '#000' : '#fff';
    if (st === 0) for (let i = -8; i < 26; i++) { g.beginPath(); g.moveTo(i * 32, AH); g.lineTo(i * 32 + 12, AH); g.lineTo(i * 32 + 190, 150); g.lineTo(i * 32 + 186, 150); g.fill(); }
    else if (st === 1) for (let i = 0; i < 20; i++) g.fillRect(i * 32, 120, 9, AH); else for (let y = 230; y < AH; y += 26) for (let x = 0; x < TW; x += 32) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 16, y + 11); g.lineTo(x + 32, y); g.lineTo(x + 32, y + 6); g.lineTo(x + 16, y + 17); g.lineTo(x, y + 6); g.fill(); }
    g.globalAlpha = 1; g.fillStyle = o.trim; for (const x of [0, TW / 2, TW]) { g.beginPath(); g.moveTo(x - 17, AH); g.quadraticCurveTo(x - 6, 300, x - 10, 130); g.lineTo(x + 10, 130); g.quadraticCurveTo(x + 6, 300, x + 17, AH); g.fill(); }
    g.fillRect(0, Y(1.062), TW, 6);
  } else if (!o.umpire) { g.fillStyle = o.capColor; g.globalAlpha = 0.9; for (const x of [0, TW / 2, TW]) g.fillRect(x - 3, 130, 6, AH); g.globalAlpha = 1; }
  // soft shading: under arms, chest, spine and hem
  const sh = (x, y, rx, ry, a) => { const G = g.createRadialGradient(0, 0, 0, 0, 0, 1); G.addColorStop(0, `rgba(0,0,0,${a})`); G.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.translate(x, y); g.scale(rx, ry); g.fillStyle = G; g.fillRect(-1, -1, 2, 2); g.restore(); };
  for (const x of [0, TW / 2, TW]) sh(x, 175, 62, 190, 0.34); sh(TW * 0.75, 280, 22, 190, 0.12); sh(TW * 0.25, 290, 90, 34, 0.09);
  // placket, buttons
  const fx = TW * 0.25, bx = TW * 0.75; g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(fx - 7, Y(1.6), 1.6, 88); g.fillRect(fx + 7, Y(1.6), 1.6, 88); g.fillRect(fx - 7, Y(1.6) + 88, 15.6, 1.6); g.fillStyle = white ? '#d8d8d2' : '#f4f4f4'; for (const y of [30, 56, 80]) { g.beginPath(); g.arc(fx, Y(1.6) + y, 2.4, 0, 7); g.fill(); }
  const ink = white ? o.capColor : contrast(o.trim, o.shirt) >= 2.6 ? o.trim : contrast('#ffffff', o.shirt) > contrast('#14181f', o.shirt) ? '#ffffff' : '#14181f';
  const text = (s, x, y, px, max, sp) => { g.save(); g.translate(x, y); if (mirror) g.scale(-1, 1); g.font = `800 ${px}px -apple-system, Helvetica, Arial`; g.textAlign = 'center'; try { g.letterSpacing = (sp || 0) + 'px'; } catch (e) { /* older browsers */ } g.fillStyle = ink; const w = g.measureText(s).width; if (w > max) g.scale(max / w, 1); g.fillText(s, 0, 0); g.restore(); };
  if (!o.umpire) {
    if (o.name) text(o.name, bx, Y(1.455), 27, 176, 1.5); if (o.num != null) text(String(o.num), bx, Y(1.245), 122, 150);
    if (!white && o.team) text(o.team, fx, Y(1.275), 31, 168, 1);
    // small shield on the left breast
    const cx = fx + 52, cy = Y(1.4); g.fillStyle = o.trim; g.beginPath(); g.moveTo(cx - 13, cy - 15); g.lineTo(cx + 13, cy - 15); g.lineTo(cx + 12, cy + 4); g.quadraticCurveTo(cx + 8, cy + 14, cx, cy + 18); g.quadraticCurveTo(cx - 8, cy + 14, cx - 12, cy + 4); g.fill(); g.strokeStyle = ink; g.lineWidth = 2; g.stroke(); g.fillStyle = o.capColor; g.fillRect(cx - 2, cy - 11, 4, 22); g.fillRect(cx - 9, cy - 4, 18, 4);
  }
  g.restore();
  // ---- head
  const px = s => HX + 4 + (s + 1) / 2 * (HS - 24), py = y => 4 + (1 - (y + 0.07) / 0.26) * (HS - 8);
  g.save(); g.beginPath(); g.rect(HX, 0, HS - 16, HS); g.clip(); g.fillStyle = o.skin; g.fillRect(HX, 0, HS, HS); const base = C(o.skin), dk = lum(o.skin) < 0.16;
  const css = (c, a) => `rgba(${c.clone().convertLinearToSRGB().toArray().map(v => Math.round(cl(v) * 255)).join()},${a})`;
  const aS = a => { let lo = -1, hi = 1; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; sToA(m) < a ? lo = m : hi = m; } return lo; };
  const xS = (x, y) => { let lo = -0.62, hi = 0.62; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; headPt(sToA(m), y)[0] < x ? lo = m : hi = m; } return lo; };
  const at = (x, y) => [px(xS(x, y)), py(y)], poly = (pts, fill) => { g.beginPath(); pts.forEach((q, i) => { const [a, b] = at(q[0], q[1]); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.closePath(); g.fillStyle = fill; g.fill(); };
  const ell = (x, y, rx, ry, fill, top = 1, bot = 1) => poly(Array.from({ length: 22 }, (_, i) => { const t = i / 22 * 2 * PI, s = sin(t); return [x + cos(t) * rx, y + s * ry * (s > 0 ? top : bot)]; }), fill);
  const glow = (x, y, rx, ry, c, a) => { const [X, Yy] = at(x, y), W = abs(at(x + rx, y)[0] - at(x - rx, y)[0]) / 2, H = ry / 0.26 * (HS - 8); g.save(); g.translate(X, Yy); g.scale(W, H); const G = g.createRadialGradient(0, 0, 0, 0, 0, 1); G.addColorStop(0, css(c, a)); G.addColorStop(1, css(c, 0)); g.fillStyle = G; g.fillRect(-1, -1, 2, 2); g.restore(); };
  const shade = tint(base, dk ? 0.42 : 0.55).multiply(new THREE.Color(1.12, 0.92, 0.8)), red = blend(base, C(dk ? '#7a3020' : '#d2604a'), 0.5);
  for (let i = 0; i < 260; i++) { g.fillStyle = css(R() < 0.5 ? shade : red, 0.035); g.fillRect(HX + R() * HS, R() * HS, 3 + R() * 9, 3 + R() * 9); }
  for (const s of [-1, 1]) { glow(s * 0.045, 0.034, 0.022, 0.022, red, 0.3); glow(s * 0.031, 0.075, 0.024, 0.02, shade, 0.5); glow(s * 0.02, 0.04, 0.009, 0.025, shade, 0.32); glow(s * 0.052, 0.0, 0.018, 0.03, shade, 0.3); }
  glow(0, 0.03, 0.013, 0.01, red, 0.35); glow(0, 0.0175, 0.018, 0.008, shade, 0.4); glow(0, -0.0165, 0.018, 0.006, shade, 0.5); g.fillStyle = css(shade, 0.35); g.fillRect(HX, py(-0.044), HS, 40);
  const hc = C(o.hair), hairs = (n, aMax, yOf, col, len, al, ok) => { g.lineWidth = 0.8; for (let i = 0; i < n; i++) { const a = (R() * 2 - 1) * aMax, y = yOf(R()), p = headPt(a, y); if (!ok(a, y, p[0])) continue; const X = px(aS(a)), Yy = py(y); g.strokeStyle = css(col, al * (0.6 + R() * 0.4)); g.beginPath(); g.moveTo(X, Yy); g.lineTo(X + (R() - 0.5) * 3, Yy + len * (0.6 + R() * 0.6)); g.stroke(); } };
  // beard area
  const inB = (a, y, x) => { const ax = abs(x), aa = abs(a); if (aa > 1.5) return false; const top = aa > 1.05 ? 0.045 : mix(0.004, 0.03, ss(0.45, 1.05, aa)); const mo = y > 0.0095 && y < 0.0225 && ax < 0.03; const lip = ax < 0.024 && y > -0.0125 && y < 0.0095; return !lip && (mo || y < top); };
  const B = o.beard; if (B) { const a = [0, 0.3, 0.72, 0.95, 0.9][B], n = [0, 1700, 5200, 8000, 1800][B]; if (B > 1 && B < 4) { for (let i = 0; i < 3200; i++) { const aa = (R() * 2 - 1) * 1.45, y = -0.055 + R() * 0.1, p = headPt(aa, y); if (inB(aa, y, p[0])) { g.fillStyle = css(hc, B === 3 ? 0.3 : 0.16); g.beginPath(); g.arc(px(aS(aa)), py(y), 2.6, 0, 7); g.fill(); } } }
    hairs(n, B === 4 ? 0.7 : 1.48, r => B === 4 ? 0.008 + r * 0.016 : -0.056 + r * 0.105, hc, B === 1 ? 2.2 : 4.2, a, B === 4 ? (a2, y, x) => y > 0.0095 && y < 0.0235 && abs(x) < 0.03 : inB); }
  // lips
  const lip = blend(base, C(dk ? '#5a2a26' : '#b4574c'), dk ? 0.45 : 0.5); poly([[-0.0225, 0.0018], [-0.012, 0.0065], [-0.004, 0.0092], [0, 0.008], [0.004, 0.0092], [0.012, 0.0065], [0.0225, 0.0018], [0.01, -0.001], [-0.01, -0.001]], css(lip, 0.9)); poly([[-0.0225, 0.0018], [-0.01, -0.001], [0.01, -0.001], [0.0225, 0.0018], [0.012, -0.0095], [0, -0.0118], [-0.012, -0.0095]], css(blend(lip, base, 0.25), 0.9)); poly([[-0.024, 0.0026], [0, 0.0002], [0.024, 0.0026], [0, -0.0016]], css(tint(shade, 0.35), 0.85));
  for (const s of [-1, 1]) {
    ell(s * 0.009, 0.0245, 0.0042, 0.002, css(tint(shade, 0.25), 0.8));
    const ex = s * 0.031, ey = 0.071; ell(ex, ey + 0.0008, 0.0158, 0.0078, css(tint(shade, 0.55), 0.55)); ell(ex, ey, 0.0136, 0.0053, '#efe9e2'); ell(ex, ey + 0.004, 0.0136, 0.0026, 'rgba(60,40,40,.35)');
    const iris = lum(o.hair) > 0.03 && !dk ? ['#4d6f86', '#5a6b48', '#5b3d25'][o.seed % 3] : '#33200f'; ell(ex, ey + 0.0006, 0.0058, 0.0056, iris); ell(ex, ey + 0.0004, 0.003, 0.0032, '#0b0806'); ell(ex + 0.002, ey + 0.0026, 0.0012, 0.0012, '#ffffff');
    const lid = [], low = []; for (let i = 0; i <= 10; i++) { const t = i / 10 * 2 - 1; lid.push([ex + t * 0.0146, ey + 0.0052 * Math.sqrt(1 - t * t * 0.98)]); low.unshift([ex + t * 0.0146, ey + 0.0052 * Math.sqrt(1 - t * t * 0.98) + 0.0019]); } poly(lid.concat(low), css(tint(shade, 0.2), 0.92));
    for (let i = 0; i < 70; i++) { const t = R(), x = s * mix(0.0135, 0.0485, t), y = 0.0865 + 0.0062 * sin(t * PI * 0.72) + (R() - 0.5) * mix(0.0062, 0.002, t), [X, Yy] = at(x, y); g.strokeStyle = css(blend(hc, base, 0.08), 0.8); g.lineWidth = 1.5; g.beginPath(); g.moveTo(X, Yy); g.lineTo(X + s * 5, Yy - 1.8 + t * 3); g.stroke(); }
  }
  // scalp under the hair, soft hairline
  if (o.hs !== 5) hairs(o.hs === 0 ? 3200 : 5200, PI, r => -0.03 + r * 0.205, hc, 4, o.hs === 0 ? 0.28 : 0.75, (a, y) => y > hairline(a, o.hs) - 0.002);
  g.restore();
  g.fillStyle = '#fff'; g.fillRect(AW - 24, HS, 24, AH - HS); g.fillRect(AW - 14, 0, 14, AH);
}

// ---------- the body ----------
export function buildBody(o) {
  DETAIL = BASE * (o.far ? 0.72 : 1);
  const b = new Builder(), shirt = C(o.shirt), pants = C(o.pants), skin = C(o.skin), trim = C(o.trim), capC = C(o.capColor), hair = C(o.hair), W = o.build || 1, white = lum(o.shirt) > 0.75, R = rng(o.seed + 5);
  const f2 = o.shoeAccent ? C(o.shoeAccent) : white ? C('#9aa3ad') : trim, side = s => s === 'L' ? 1 : -1;
  // shirt
  const TK = [[0.88, 0.138, 0.098, 0.1, 0], [0.98, 0.148, 0.105, 0.106, 0], [1.015, 0.158, 0.113, 0.114, 0], [1.05, 0.167, 0.119, 0.12, 0.001], [1.11, 0.165, 0.117, 0.114, 0.003], [1.2, 0.167, 0.116, 0.11, 0.004], [1.31, 0.181, 0.121, 0.118, 0.004], [1.41, 0.193, 0.112, 0.117, 0], [1.485, 0.2, 0.092, 0.107, -0.005], [1.53, 0.194, 0.076, 0.092, -0.01], [1.553, 0.174, 0.074, 0.09, -0.012], [1.575, 0.134, 0.073, 0.085, -0.013], [1.592, 0.103, 0.07, 0.08, -0.013], [1.605, 0.082, 0.066, 0.07, -0.011], [1.63, 0.068, 0.061, 0.061, -0.008]];
  b.surf(52, 40, (u, v) => {
    const y = mix(0.965, TY1, v), [rx, zf, zb, cz] = curve(TK, y), a = (u - 0.25) * 2 * PI, s = sin(a), c = cos(a); const ex = mix(0.86, 0.58, ss(1.28, 1.44, y) * ss(1.6, 1.54, y)); let x = rx * W * spow(s, 0.86), z = cz + (c > 0 ? zf : zb) * W * spow(c, ex);
    const loose = ss(1.2, 1.06, y); x += s * loose * 0.004 * sin(a * 5 + y * 20); z += c * loose * 0.006 * sin(a * 4 + 1 + y * 24);
    if (c > 0) z += (g1(abs(x) - 0.078, 0.045) * g1(y - 1.39, 0.05) * 0.011) * c; else z += (g1(x, 0.022) * 0.008 * ss(0.95, 1.1, y) * ss(1.55, 1.4, y) - g1(abs(x) - 0.085, 0.04) * g1(y - 1.42, 0.06) * 0.008) * -c;
    return [x, y, z];
  }, { c: WHITE, m: CLOTH, uv: (u, v) => torsoUV(u, mix(0.965, TY1, v)), w: p => { const k = ss(0.95, 1.17, p[1]); return [[J.chest, k], [J.hips, 1 - k]]; }, ao: p => mix(0.72, 1, ss(1.02, 1.06, p[1])) });
  // collar: a folded band, open at the front
  b.surf(30, 5, (u, v) => { const a = u * 2 * PI, c = cos(a), op = ss(0.86, 1, c), t = [[0, 0.064, 0], [0.45, 0.069, 0.036], [0.6, 0.074, 0.036], [1, 0.087, 0.006]], [r, h] = curve(t, v); return [sin(a) * r, 1.61 + h * (1 - op * 0.75) - op * 0.03 - (c > 0 ? 0.008 * c : 0), -0.009 + c * r * 0.93]; }, { c: white ? shirt : trim, m: [0.8, 0.2, 0], w: J.chest, ao: (p, u, v) => 0.75 + 0.25 * v });
  // neck
  b.surf(22, 8, (u, v) => { const a = u * 2 * PI, y = mix(1.585, 1.725, v), r = curve([[0, 0.068], [0.3, 0.06], [0.7, 0.059], [1, 0.062]], v)[0], c = cos(a), ap = g1(sin(a), 0.2) * (c > 0 ? 1 : 0) * g1(v - 0.45, 0.13) * 0.005, tr = g1(abs(sin(a)) - 0.55, 0.2) * (c > 0 ? 1 : 0) * 0.003; return [sin(a) * r * 0.98, y, -0.012 + v * 0.008 + c * (r + ap + tr)]; }, { c: skin, m: SKIN, w: p => { const k = ss(1.62, 1.7, p[1]); return [[J.head, k], [J.neck, (1 - k) * 0.6], [J.chest, (1 - k) * 0.4]]; }, ao: (p, u, v) => mix(0.72, 0.55, v) });
  // trousers
  b.surf(36, 9, (u, v) => { const a = u * 2 * PI, [r, z, y] = curve([[0, 0.02, 0.03, 0.835], [0.12, 0.09, 0.075, 0.838], [0.3, 0.125, 0.084, 0.862], [0.52, 0.16, 0.104, 0.92], [0.78, 0.172, 0.121, 0.985], [1, 0.158, 0.114, 1.036]], v), c = cos(a); return [spow(sin(a), 0.85) * r * W, y, spow(c, 0.85) * z * W - (c < 0 ? 0.012 * g1(y - 0.9, 0.05) : 0)]; }, { c: (u, v, P) => P[1] > 1.004 ? (o.umpire ? C('#0c0d10') : tint(pants, 0.72)) : pants, m: CLOTH, w: p => { const s = ss(-0.05, 0.05, p[0]), k = ss(0.96, 0.85, p[1]) * 0.45; return [[J.hips, 1 - k], [J.hpL, k * s], [J.hpR, k * (1 - s)]]; }, ao: p => mix(0.68, 0.95, ss(0.84, 0.9, p[1])) });
  for (const s of ['L', 'R']) {
    const X = side(s), hp = J['hp' + s], kn = J['kn' + s], ft = J['ft' + s];
    const LK = [[0.075, 0.066, 0.076, 0.006], [0.11, 0.064, 0.07, 0.0], [0.2, 0.063, 0.068, -0.008], [0.34, 0.068, 0.074, -0.012], [0.46, 0.067, 0.07, -0.002], [0.52, 0.069, 0.072, 0.004], [0.62, 0.075, 0.079, 0.004], [0.76, 0.085, 0.093, 0.002], [0.87, 0.087, 0.106, -0.002], [0.94, 0.083, 0.111, -0.003], [0.985, 0.068, 0.1, -0.002], [1.0, 0.055, 0.085, -0.002]];
    b.surf(24, 38, (u, v) => { const y = mix(0.075, 1.0, v), [rx, rz, cz] = curve(LK, y), a = u * 2 * PI, loose = ss(0.35, 0.1, y); return [X * 0.095 + sin(a) * rx * W * (1 + 0.03 * sin(y * 60 + a * 2) * loose), y, cz + cos(a) * rz * W * (1 + 0.045 * sin(y * 74 + a) * loose)]; },
      { c: (u, v, P) => { const out = (P[0] - X * 0.095) * X; const a = u * 2 * PI, d = abs(sin(a) * X - 1); return !white && !o.umpire && d < 0.035 && out > 0 ? trim : pants; }, m: CLOTH, w: p => { const k = ss(0.6, 0.43, p[1]), h = ss(0.86, 1.0, p[1]) * 0.5; return [[kn, k], [hp, (1 - k) * (1 - h)], [J.hips, (1 - k) * h]]; }, ao: p => { const inn = -(p[0] - X * 0.095) * X; return mix(1, 0.66, ss(0.0, 0.08, inn) * ss(0.45, 0.85, p[1])) * mix(0.8, 1, ss(0.075, 0.13, p[1])); } });
    // shoe: sole then upper
    const SK = [[0, 0.004, 0.03], [0.05, 0.027, 0.055], [0.2, 0.036, 0.098], [0.4, 0.036, 0.1], [0.55, 0.042, 0.078], [0.75, 0.049, 0.055], [0.92, 0.04, 0.042], [1, 0.004, 0.026]], sc = C(o.shoes || '#f4f4f4');
    b.surf(18, 18, (u, v) => { const [w, h] = curve(SK, v), a = u * 2 * PI, y = cos(a); return [X * 0.095 + X * 0.006 * v + sin(a) * Math.max(0.002, w) * (y < 0 ? 1.05 : 1), y > 0 ? 0.02 + spow(y, 0.9) * (h - 0.02) : 0.02 + spow(y, 0.35) * 0.018, -0.085 + v * 0.285]; },
      { c: (u, v) => { const y = cos(u * 2 * PI), d = abs(sin(u * 2 * PI)); return y < 0.12 ? (o.umpire ? tint(sc, 0.8) : C('#e9eaec')) : d > 0.55 && v > 0.36 && v < 0.62 && Math.floor(v * 24) % 2 ? f2 : v < 0.12 ? f2 : sc; }, m: LEATHER, w: ft, ao: p => mix(0.6, 1, ss(0, 0.03, p[1])) });
    if (!o.umpire) for (let i = 0; i < 4; i++) b.tube(t => [X * 0.098 + mix(-0.02, 0.02, t), 0.104 - i * 0.011 - 0.004 * (2 * t - 1) ** 2, 0.02 + i * 0.016], 0.0028, 5, 4, { c: C('#ffffff'), m: PAD, w: ft });
    if (o.pads) pad(b, o, X, kn, white);
    arm(b, o, s, X, { shirt, skin, trim, white, W });
  }
  head(b, o, { skin, hair, capC, trim, shirt, R, white });
  return b.geometry();
}

function pad(b, o, X, kn, white) {
  const c = white || o.keeper && lum(o.capColor) < 0.01 ? C('#f3f2ec') : C(o.capColor), edge = white ? C('#dedcd2') : C('#f2f2f2'), top = o.keeper ? 0.62 : 0.69, cx = X * 0.095;
  // u: outer face then back along the inside, making one closed thick shell
  b.surf(64, 26, (u, v) => {
    const y = mix(0.065, top, v), out = u < 0.68, t = out ? u / 0.68 : 1 - (u - 0.68) / 0.32, a = mix(-1.95, 1.95, t), knee = ss(0.4, 0.47, y) * ss(0.63, 0.57, y), tp = ss(0.56, 0.64, y), end = Math.min(1, Math.min(v, 1 - v) * 14), r0 = mix(0.077, 0.09, ss(0.1, 0.5, y));
    const rib = out ? 0.0085 * Math.pow(abs(cos(a * 3.2)), 0.55) * (1 - knee) : 0, roll = out ? knee * 0.017 * Math.pow(abs(sin((y - 0.4) / 0.23 * PI * 3)), 0.6) : 0, th = (out ? 0.021 + 0.008 * ss(1.5, 0.2, abs(a)) : 0) * Math.sqrt(end) * ss(1.97, 1.7, abs(a));
    const r = r0 + th + (rib + roll) * end * ss(1.95, 1.5, abs(a)), wing = 1 + 0.1 * tp; return [cx + sin(a) * r * wing + X * 0.004, y + (y < 0.12 ? 0.012 * cos(a) : 0) + 0.03 * tp * cos(a), 0.004 + cos(a) * r * 1.02 + tp * 0.012];
  }, { c: (u, v) => { const t = u < 0.68 ? u / 0.68 : -1; return t < 0 ? edge : t < 0.07 || t > 0.93 || v < 0.03 || v > 0.97 ? edge : c; }, m: PAD, w: kn, ao: (p, u, v) => { if (u >= 0.68) return 0.6; const a = mix(-1.95, 1.95, u / 0.68), y = mix(0.065, top, v), knee = y > 0.42 && y < 0.62; return knee ? mix(0.66, 1, Math.pow(abs(sin((y - 0.4) / 0.23 * PI * 3)), 0.5)) : mix(0.7, 1, Math.pow(abs(cos(a * 3.2)), 0.5)); } });
  for (const [y, r] of [[0.16, 0.083], [0.3, 0.086], [0.45, 0.086]]) b.surf(6, 14, (u, v) => { const a = mix(1.7, 2 * PI - 1.7, v), q = u * 2 * PI; return [cx + sin(a) * (r + cos(q) * 0.004), y + sin(q) * 0.013, -0.004 + cos(a) * (r + cos(q) * 0.004)]; }, { c: edge, m: PAD, w: kn, ao: () => 0.9 });
}

function arm(b, o, s, X, k) {
  const sh = J['sh' + s], el = J['el' + s], ha = J['ha' + s], x0 = X * ARMX, bend = p => { const t = ss(1.31, 1.17, p[1]); return [[el, t], [sh, 1 - t]]; }, W = k.W;
  // bare arm
  if (!o.longSleeve) b.surf(18, 30, (u, v) => { const y = mix(0.945, 1.42, v), a = u * 2 * PI, [rx, rz, dz] = curve([[0.945, 0.02, 0.027, 0], [0.98, 0.021, 0.029, 0], [1.05, 0.029, 0.034, 0.002], [1.15, 0.039, 0.043, 0.004], [1.2, 0.039, 0.042, 0.002], [1.24, 0.036, 0.04, -0.002], [1.29, 0.038, 0.042, 0], [1.37, 0.044, 0.049, 0.002], [1.42, 0.044, 0.05, 0]], y), c = cos(a); return [x0 + sin(a) * rx * W, y, dz + c * rz * W + (c < 0 ? -0.004 * g1(y - 1.235, 0.016) : 0)]; }, { c: k.skin, m: SKIN, w: bend, ao: p => mix(1, 0.62, ss(1.27, 1.35, p[1])) });
  // sleeve with a rounded shoulder
  const lo = o.longSleeve ? 0.965 : 1.285, SK = o.longSleeve ? [[0.965, 0.034, 0.038], [1.05, 0.042, 0.047], [1.17, 0.049, 0.054], [1.24, 0.049, 0.053], [1.36, 0.058, 0.063], [1.46, 0.056, 0.067], [1.51, 0.05, 0.065]] : [[1.285, 0.056, 0.063], [1.36, 0.056, 0.064], [1.44, 0.056, 0.067], [1.51, 0.05, 0.065]];
  b.surf(24, o.longSleeve ? 34 : 20, (u, v) => {
    const a = u * 2 * PI, dome = 0.74, sx = sin(a), c = cos(a); if (v > dome) { const t = (v - dome) / (1 - dome), q = t * PI / 2; return [x0 - X * 0.022 * t + sx * 0.05 * W * cos(q), 1.51 + sin(q) * 0.043, c * 0.065 * W * cos(q) - 0.008 * t]; }
    const y = mix(lo, 1.51, v / dome), [rx, rz] = curve(SK, y), f = 1 + 0.028 * sin(a * 3 + y * 55) * ss(1.45, 1.3, y); return [x0 + sx * rx * W * f, y, c * rz * W * f];
  }, { c: (u, v, P) => { const y = P[1], out = sin(u * 2 * PI) * X; if (o.umpire) return k.shirt; if (k.white) return k.shirt; return y < lo + 0.026 ? k.trim : y < lo + 0.034 ? WHITE : out > 0.93 && y < 1.55 ? k.trim : k.shirt; }, m: CLOTH, w: o.longSleeve ? bend : p => { const t = ss(1.31, 1.17, p[1]) * 0.7; return [[el, t], [sh, 1 - t]]; }, ao: p => { const inn = -(p[0] - x0) * X; return mix(1, 0.68, ss(-0.01, 0.05, inn) * ss(1.53, 1.42, p[1])); } });
  if (o.keeper) mitt(b, o, X, ha, x0); else if (o.gloves) glove(b, o, X, ha, x0, k); else hand(b, o, X, ha, x0, k);
}
export const HEADY = 1.688, ARMX = 0.19, WY = 0.96, GRIP = [0.03, -0.078]; // wrist height, and where a gripped handle sits in the hand

function hand(b, o, X, ha, x0, k) {
  const at = [x0, WY, 0], S = { c: k.skin, m: SKIN, w: ha, at }, I = -X; // palm faces the body
  b.surf(14, 9, (u, v) => { const a = u * 2 * PI, [rx, rz, y, z] = curve([[0, 0.019, 0.026, 0.02, 0], [0.25, 0.0185, 0.028, -0.01, 0], [0.55, 0.0175, 0.038, -0.045, 0.002], [0.85, 0.0155, 0.041, -0.078, 0], [1, 0.004, 0.034, -0.093, 0]], v); return [spow(sin(a), 0.8) * rx, y, z + spow(cos(a), 0.8) * rz]; }, S);
  const F = [[0.0285, 0.07, 0.0088], [0.0095, 0.078, 0.0092], [-0.0095, 0.073, 0.0088], [-0.028, 0.058, 0.0078]];
  F.forEach(([z, L, r], i) => { const cu = 0.95 + i * 0.12; b.tube(t => { const q = cu * t; return [I * L / cu * (1 - cos(q)) * 0.9, -0.083 - L / cu * sin(q), z * (1 + t * 0.06)]; }, t => cap(r * (1 - 0.18 * t), 0.13)(t), 8, 9, S); });
  b.tube(t => [I * (0.008 + 0.024 * t * t), -0.022 - 0.062 * t, 0.026 + 0.03 * sin(t * 1.7)], t => cap(0.0115 * (1 - 0.15 * t), 0.15)(t), 8, 8, S, [1, 0, 0]);
}
function glove(b, o, X, ha, x0, k) { // batting glove closed round a handle that runs along z
  const at = [x0, WY, 0], I = -X, c = C('#f6f6f3'), ac = k.white ? C(o.capColor) : k.trim, S = { c, m: PAD, w: ha, at }, gx = I * GRIP[0], gy = GRIP[1];
  b.surf(16, 7, (u, v) => { const a = u * 2 * PI, [r, y] = curve([[0, 0.043, 0.055], [0.2, 0.047, 0.05], [0.6, 0.042, 0.015], [1, 0.034, -0.02]], v); return [sin(a) * r * 0.85, y, cos(a) * r]; }, { ...S, c: (u, v) => v < 0.3 ? ac : c });
  b.surf(16, 9, (u, v) => { const a = u * 2 * PI, [rx, rz, y] = curve([[0, 0.022, 0.034, 0], [0.4, 0.024, 0.044, -0.035], [0.8, 0.022, 0.047, -0.075], [1, 0.006, 0.04, -0.1]], v); return [I * -0.004 + spow(sin(a), 0.75) * rx, y, spow(cos(a), 0.75) * rz]; }, S);
  [0.037, 0.0125, -0.0125, -0.037].forEach((z, i) => {
    b.tube(t => { const q = mix(-0.35, 3.7, t), r = 0.034; return [gx - I * cos(q) * r * 0.95, gy - sin(q) * r, z]; }, t => cap(0.0135 + 0.0035 * abs(sin(t * PI * 3)) * (t < 0.75 ? 1 : 0), 0.1)(t), 9, 16, { ...S, c: (u, v) => v > 0.28 && v < 0.36 ? ac : c, ao: (p, u, v) => mix(0.8, 1, abs(sin(v * PI * 3))) });
    if (i < 3) b.tube(t => [I * -0.024 + I * 0.004 * t, -0.02 - 0.055 * t, z - 0.012], t => cap(0.0075, 0.2)(t), 6, 6, S);
  });
  b.tube(t => { const q = mix(0.4, -2.3, t), r = 0.033; return [gx - I * cos(q) * r, gy - sin(q) * r + 0.004, mix(0.046, 0.056, t)]; }, t => cap(0.0155, 0.15)(t), 9, 10, { ...S, c: (u, v) => v > 0.45 && v < 0.6 ? ac : c });
}
function mitt(b, o, X, ha, x0) { // wicketkeeping gauntlet
  const at = [x0, WY, 0], I = -X, c = blend(C(o.trim), C('#ffffff'), 0.12), palm = C('#e2572b'), S = { m: LEATHER, w: ha, at };
  b.surf(18, 14, (u, v) => { const a = u * 2 * PI, [rx, rz, y] = curve([[0, 0.05, 0.06, 0.085], [0.12, 0.052, 0.063, 0.08], [0.35, 0.036, 0.044, 0.02], [0.6, 0.029, 0.058, -0.05], [0.88, 0.025, 0.064, -0.1], [1, 0.006, 0.05, -0.115]], v); return [spow(sin(a), 0.85) * rx - I * 0.002, y, spow(cos(a), 0.85) * rz]; }, { ...S, c: (u, v) => v < 0.1 ? C('#ffffff') : sin(u * 2 * PI) * I > 0.35 && v > 0.45 ? palm : c });
  [0.046, 0.016, -0.015, -0.045].forEach((z, i) => b.tube(t => { const q = 0.75 * t, L = [0.085, 0.095, 0.09, 0.075][i]; return [I * L / 0.75 * (1 - cos(q)), -0.095 - L / 0.75 * sin(q), z * (1 + t * 0.12)]; }, t => cap(0.0165, 0.18)(t), 9, 9, { ...S, c: u => sin(u * 2 * PI) * I > 0.3 ? palm : c }));
  b.tube(t => [I * (0.012 + 0.03 * t), -0.02 - 0.075 * t, 0.045 + 0.05 * sin(t * 1.6)], t => cap(0.0185, 0.18)(t), 9, 9, { ...S, c }, [1, 0, 0]);
  b.surf(6, 5, (u, v) => { const z = mix(0.05, 0.088, u), y = mix(-0.045, -0.105, v) + u * 0.012; return [I * (0.012 + 0.018 * u * v), y, z]; }, { ...S, c: palm, open: true });
}

function head(b, o, k) {
  const at = [0, HEADY, 0], H = 1.05, S = { w: J.head, at }, z3 = p => [p[0] * H, p[1] * H, p[2] * H], jaw = 0.15 + (o.seed % 7) / 60;
  b.surf(56, 46, (u, v) => { const s = u * 2 - 1, y = HY - HR * cos(PI * v); return z3(headPt(sToA(s), y, { jaw })); }, { ...S, c: WHITE, m: (u, v, P) => abs(abs(P[0]) - 0.032) < 0.012 && abs(P[1] - 0.074) < 0.006 && P[2] > 0.05 ? [0.18, 0, 0] : SKIN, uv: (u, v) => headUV(u * 2 - 1, HY - HR * cos(PI * v)), open: true, ao: p => mix(0.72, 1, ss(-0.055, -0.03, p[1])) });
  if (o.head !== 'helmet') for (const s of [-1, 1]) b.surf(14, 10, (u, v) => { const a = u * 2 * PI, r = sin(PI * Math.min(1, v * 0.5 + 0.0)), rim = 1 - 0.45 * g1(v - 0.55, 0.2), y = cos(a), z = sin(a); return z3([s * (0.0735 + 0.013 * rim * cos(v * PI / 2) + (z < 0 ? 0.008 : 0) * r), 0.055 + y * r * (y > 0 ? 0.031 : 0.027) - 0.002, -0.006 + z * r * 0.0175 - y * r * 0.005]); }, { ...S, c: k.skin, m: SKIN, ao: (p, u, v) => mix(0.62, 1, ss(0.15, 0.75, v)) });
  // beard with some depth
  if (o.beard === 2 || o.beard === 3) { const t = o.beard === 3 ? 0.013 : 0.006; b.surf(40, 10, (u, v) => { const a = mix(-1.42, 1.42, u), aa = abs(a), top = aa > 1.0 ? mix(0.018, 0.05, ss(1, 1.4, aa)) : mix(-0.0135, 0.018, ss(0.36, 1.0, aa)), y = mix(top, -0.0565, v), p = headPt(a, y, { jaw }), e = Math.min(1, v * 3.2) * ss(1.42, 1.15, aa), l = Math.hypot(p[0], p[1] - 0.05, p[2]), q = (t * e - 0.0012) / l; return z3([p[0] * (1 + q), p[1] + (p[1] - 0.05) * q * 1.1, p[2] * (1 + q)]); }, { ...S, c: u => tint(k.hair, 0.85 + 0.35 * abs(sin(u * 190))), m: HAIRM, open: true, ao: (p, u, v) => mix(1, 0.75, v) }); }
  // hair
  const hs = o.hs, hat = o.head !== 'bare'; if (hs >= 1 && hs !== 5 && o.head !== 'helmet' || hs === 4) {
    const T = hat ? Math.min([0, 0.0055, 0.008, 0.01, 0.012][hs], 0.012) : [0, 0.006, 0.013, 0.021, 0.018][hs], ph = o.seed % 9;
    b.surf(64, 16, (u, v) => { const a = sToA(u * 2 - 1), h0 = hairline(a, hs), t0 = Math.acos(cl(-(h0 - HY) / HR, -1, 1)) / PI, y = HY - HR * cos(PI * mix(t0, 1, v)), aa = abs(a), back = ss(1.5, 2.3, aa); let t = T * Math.sqrt(ss(-0.02, 0.22, v)) * (hs < 4 ? mix(1, 0.62, ss(0.6, 1.2, aa) * ss(0.9, 0.2, v) * 1.75) : (1 + back * 1.1) * (hat && y > 0.09 ? 0.35 : 1)); if (hs >= 2 && !hat) t += (0.5 + 0.5 * sin(a * 9 + ph + v * 5)) * T * 0.28 + ss(1.2, 0, aa) * T * 0.45 * g1(v - 0.25, 0.25); return z3(shell(a, y, t - 0.0005, jaw)); },
      { ...S, open: true, c: (u, v) => tint(k.hair, 0.75 + 0.5 * abs(sin(u * 151 + sin(v * 7) * 2)) + 0.25 * v), m: HAIRM, ao: (p, u, v) => mix(0.8, 1, ss(0, 0.2, v)) });
  }
  const cc = k.capC, badge = (y, z, r) => b.surf(14, 4, (u, v) => { const a = u * 2 * PI, q = v * r; return [sin(a) * q, y + cos(a) * q, z - q * q * 5 - 0.12 * cos(a) * q * 3 + (1 - v) * 0.001]; }, { ...S, c: (u, v) => v < 0.5 ? k.white ? C('#e7c04a') : k.trim : WHITE, m: LEATHER, out: 1, minU: 14, minV: 4 });
  if (hs === 5 && o.head !== 'helmet') { // turban
    b.surf(48, 26, (u, v) => { const a = u * 2 * PI, q = v * PI / 2, c = cos(a), dip = 0.028 * g1(sin(a), 0.35) * (c > 0 ? 1 : 0), r = Math.pow(cos(q), 0.55), w = 0.004 * abs(sin(v * 15 + abs(sin(a)) * 3.2 * (c > 0 ? 1 : -0.4))); return [sin(a) * (0.096 + w) * r, 0.082 + dip * (1 - v) + sin(q) * 0.118, -0.008 + c * (0.112 + w) * r]; }, { ...S, c: (u, v) => tint(cc, 0.72 + 0.4 * abs(sin(v * 15 + abs(sin(u * 2 * PI)) * 3.2 * (cos(u * 2 * PI) > 0 ? 1 : -0.4)))), m: [0.88, 0.2, 0] });
  } else if (o.head === 'helmet') {
    const rim = a => curve([[0, 0.108], [0.7, 0.1], [1.15, 0.045], [1.6, -0.008], [2.2, -0.012], [PI, 0.0]], abs(a))[0];
    b.surf(48, 20, (u, v) => { const a = (u * 2 - 1) * PI, y0 = rim(a), q0 = Math.asin(cl((y0 - 0.075) / 0.135, -1, 1)), q = mix(q0, PI / 2, v), c = Math.pow(cos(q), 0.9), lip = 0.004 * ss(0.08, 0, v), ridge = 0.0045 * ss(0.5, 0.2, abs(sin(a))) * (cos(a) > -0.9 ? 1 : 1) * ss(0.35, 0.6, v); return [sin(a) * (0.101 + lip) * c, 0.075 + sin(q) * 0.135 + ridge, -0.006 + cos(a) * (0.121 + lip) * c]; }, { ...S, open: true, m: (u, v) => v < 0.05 ? PAD : SHELL, c: (u, v) => { const a = (u * 2 - 1) * PI; if (v < 0.05) return tint(cc, 0.4); const vent = v > 0.45 && v < 0.72 && abs(abs(a) - 0.62) < 0.07; return vent ? tint(cc, 0.25) : cc; } });
    b.surf(24, 6, (u, v) => { const a = mix(-0.95, 0.95, u), r = 0.121 + v * 0.058 * Math.pow(cos(a * 1.35), 0.7); return [sin(a) * r * 0.86, 0.108 - 0.016 * v - 0.016 * sin(a) * sin(a), -0.006 + cos(a) * r]; }, { ...S, open: true, c: (u, v) => v > 0.86 ? tint(cc, 0.6) : cc, m: SHELL }); badge(0.142, 0.114, 0.0165);
    const bar = (y, e, dz) => b.tube(t => { const a = mix(-e, e, t); return [sin(a) * 0.106, y + 0.012 * a * a, -0.004 + cos(a) * (0.137 + dz)]; }, 0.0034, 6, 20, { ...S, c: C('#c3c8d0'), m: STEEL }, [0, 1, 0]);
    bar(0.046, 1.25, 0.004); bar(0.022, 1.28, 0.006); bar(-0.002, 1.3, 0.006); bar(-0.026, 1.3, 0.004); bar(-0.05, 1.22, -0.004);
    for (const a of [-0.5, 0, 0.5, -1.22, 1.22]) b.tube(t => { const y = mix(abs(a) > 1 ? 0.075 : 0.046, -0.05, t); return [sin(a) * 0.106, y + 0.012 * a * a, -0.004 + cos(a) * (0.137 + 0.006 * sin(t * PI))]; }, 0.0032, 6, 8, { ...S, c: C('#c3c8d0'), m: STEEL });
    b.tube(t => { const a = mix(-1.45, 1.45, t); return [sin(a) * 0.081, 0.02 - 0.092 * cos(a), 0.0 + 0.05 * cos(a)]; }, [0.0045, 0.008], 6, 18, { ...S, c: C('#16181c'), m: PAD });
  } else if (o.head === 'cap') {
    const bag = o.baggy, y0 = a => 0.107 - 0.022 * ss(0.9, 2.4, abs(a));
    b.surf(44, 16, (u, v) => { const a = (u * 2 - 1) * PI, h0 = y0(a), q = v * PI / 2, c = Math.pow(cos(q), 0.5), pan = 0.0012 * abs(cos(a * 4)), puff = bag ? 0.013 * sin(PI * cl(v * 1.5)) : 0; return [sin(a) * (0.089 + puff + pan) * c, h0 + sin(q) * (0.199 - h0), -0.004 + cos(a) * (0.108 + puff + pan) * c + (bag ? 0.006 * v : 0)]; }, { ...S, open: true, c: (u, v) => tint(cc, 0.86 + 0.14 * Math.pow(abs(cos((u * 2 - 1) * PI * 4)), 0.3)), m: FELT });
    const L = bag ? 0.054 : 0.084; b.surf(24, 8, (u, v) => { const x = u * 2 - 1, a = x * 0.98, e = Math.pow(1 - x * x * 0.96, 0.6); return [sin(a) * (0.0885 + v * L * 0.18 * e), 0.108 - 0.022 * x * x - 0.02 * v * e, -0.004 + cos(a) * 0.107 + v * L * e]; }, { ...S, open: true, c: (u, v) => v > 0.9 && !k.white ? k.trim : cc, m: FELT });
    b.surf(8, 4, (u, v) => { const a = u * 2 * PI, q = v * PI / 2; return [sin(a) * 0.007 * cos(q), 0.197 + sin(q) * 0.005, -0.004 + cos(a) * 0.007 * cos(q)]; }, { ...S, c: k.white ? cc : k.trim, m: FELT }); badge(0.137, bag ? 0.121 : 0.107, 0.0165);
  } else if (o.head === 'hat') {
    b.surf(40, 22, (u, v) => { const a = u * 2 * PI, s = sin(a), c = cos(a); if (v < 0.5) { const t = v / 0.5, r = mix(0.178, 0.094, t); return [s * r * 0.97, 0.104 - 0.02 * (1 - t) - 0.012 * s * s * (1 - t), -0.004 + c * (r + 0.012)]; } const q = (v - 0.5) / 0.5, z = curve([[0, 0.094, 0.104], [0.55, 0.088, 0.165], [0.8, 0.074, 0.192], [1, 0.001, 0.196]], q); return [s * z[0], z[1], -0.004 + c * z[0] * 1.18]; }, { ...S, c: (u, v) => v > 0.52 && v < 0.63 ? k.white && !o.umpire ? cc : C('#20242c') : o.umpire || k.white ? C('#f1efe6') : cc, m: FELT });
  }
  if (o.shades) b.surf(40, 6, (u, v) => { const a = mix(-1.35, 1.35, u), br = 0.35 + 0.65 * ss(0.03, 0.2, abs(a)), h = ss(1.4, 0.85, abs(a)) * 0.0165 * br + 0.0025; return [sin(a) * 0.087, 0.077 + (0.5 - v) * 2 * h - 0.004 * ss(0.1, 0.5, abs(a)) * v, 0.004 + Math.pow(cos(a), 0.8) * 0.107]; }, { ...S, open: true, c: (u, v) => v < 0.12 || abs(u - 0.5) > 0.4 ? C('#101216') : blend(C('#1a2333'), C('#3f5f86'), 1 - v), m: [0.12, 0, 0.25], out: 1 });
}

export function buildBat(o) {
  DETAIL = BASE;
  const b = new Builder(), wood = C('#e6cb95'), dark = C('#c9a566'), grip = C(lum(o.trim) > 0.6 ? '#20242c' : o.trim), st = C(o.capColor), S = { w: 0 };
  b.surf(12, 26, (u, v) => { const a = u * 2 * PI, r = (0.0172 + 0.0012 * abs(sin(v * 60))) * (v > 0.97 || v < 0.02 ? 0.9 : 1); return [sin(a) * r, mix(-0.27, 0.05, v), cos(a) * r * 1.05]; }, { ...S, c: (u, v) => v < 0.12 ? C('#f4f4f4') : grip, m: [0.85, 0, 0] });
  b.surf(12, 2, (u, v) => { const a = u * 2 * PI; return [sin(a) * 0.017 * v, 0.05 + 0.002 * (1 - v), cos(a) * 0.017 * v]; }, { ...S, c: grip, m: [0.85, 0, 0], out: 1 });
  // x is the hitting face, z runs across the blade
  b.surf(32, 34, (u, v) => {
    const y = mix(-0.245, -0.815, v), a = u * 2 * PI, s = sin(a), c = cos(a), w = 0.054 * Math.pow(cl(v / 0.07), 0.45) * (v > 0.95 ? Math.sqrt(Math.max(0, 1 - ((v - 0.95) / 0.05) ** 2 * 0.75)) : 1) * (v < 0.001 ? 0.3 : 1), sp = curve([[0, 0.016], [0.3, 0.024], [0.68, 0.041], [0.88, 0.034], [1, 0.016]], v)[0];
    const z = spow(s, 0.45) * Math.max(0.014, w), q = abs(z) / 0.054; return [c >= 0 ? 0.006 + 0.007 * spow(c, 0.35) * (1 - 0.15 * q * q) : -0.004 - (sp * (1 - 0.8 * Math.pow(q, 1.2)) + 0.004) * Math.pow(-c, 0.3), y, z];
  }, { ...S, m: [0.5, 0, 0], c: (u, v, P) => { const z = P[2], front = P[0] > 0; if (v > 0.1 && v < 0.33 && abs(z) < 0.046) return abs(z) < 0.046 && (v < 0.13 || v > 0.3) ? C('#ffffff') : (Math.floor((z + v * 0.35) * 55) & 1) && v > 0.2 ? grip : st; if (!front && v > 0.42 && v < 0.62 && abs(z) < 0.02) return st; if (v > 0.965) return tint(dark, 0.75); return blend(wood, dark, 0.25 + 0.25 * sin(z * 420) + (abs(z) > 0.047 ? 0.25 : 0)); } });
  return b.geometry(false);
}

export class Atlas {
  constructor(o) { this.o = o; this.cv = document.createElement('canvas'); this.cv.width = BASE < 0.6 ? AW / 2 : AW; this.cv.height = this.cv.width / 2; this.mirror = false; paint(this.cv, o, false); this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; }
  setMirror(m) { if (m === this.mirror || this.o.umpire) return; this.mirror = m; paint(this.cv, this.o, m); this.tex.needsUpdate = true; }
}
