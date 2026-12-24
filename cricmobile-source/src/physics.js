// Ball physics, contact model, fielding & running.
// World: striker's stumps at z=0, bowler's stumps at z=-PITCH. Ball travels +z on delivery.
// x: for a right-handed batter off side is +x (offSign = +1), left-hander offSign = -1.
import { isSpin } from './data.js';

export const G = 9.81;
export const BALL_R = 0.036;
export const PITCH = 20.12;
export const CREASE = 1.22;
export const STUMP_HALF = 0.114;
export const STUMP_H = 0.711;
export const FIELD_CZ = -PITCH / 2;
export const BOUNDARY_R = 66;
const AIR_K = 0.0092;           // quadratic drag coefficient (per metre)
const GROUND_A = 0.27, GROUND_B = 1.0; // rolling deceleration: a*v + b

export const rnd = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

export function distToCentre(x, z) { const dz = z - FIELD_CZ; return Math.sqrt(x * x + dz * dz); }

// ---------------- Deliveries ----------------
// Two choices make a ball: what it does (type) and how quickly it is sent down (speed).
const PACE_TYPES = { stock: 'Stock', out: 'Outswing', in: 'Inswing', cutter: 'Cutter' };
export function deliveryTypes(style) {
  if (!isSpin(style)) return PACE_TYPES;
  // a left-arm orthodox's variation is the arm ball, so it is only listed once
  return style === 'SLA' ? { stock: 'Stock', arm: 'Arm ball' } : { stock: 'Stock', arm: 'Arm ball', wrong: spinVariationName(style) };
}
export const deliverySpeeds = style => isSpin(style) ? { flight: 'Flight', slow: 'Slower', normal: 'Normal', fast: 'Faster' } : { slow: 'Slower', normal: 'Normal', fast: 'Faster' };
export function spinVariationName(style) {
  return { OB: 'Doosra', LB: 'Googly', SLA: 'Arm ball', LWS: 'Googly' }[style] || 'Variation';
}

const BASE_KMH = { RF: 143, RFM: 135, RM: 126, LF: 141, LFM: 134, LM: 125, OB: 86, LB: 84, SLA: 85, LWS: 82, '-': 110 };

// spin turn sign relative to off side (+1 = turns towards off side, i.e. away from right-hander)
function turnDir(style) { return { OB: -1, LB: 1, SLA: 1, LWS: -1 }[style] || 0; }

// d: { style, bowlSkill, bowlHand, type, target:{u,len}, offSign, err (0..1 meter error), pace (0..1 meter power), round:false }
export function planDelivery(d) {
  const spin = isSpin(d.style);
  const skill = d.bowlSkill / 100;
  const s = d.offSign;
  let kmh = BASE_KMH[d.style] || 120;
  kmh += (skill - 0.8) * 18 + rnd(-2.5, 2.5);
  kmh *= 0.94 + 0.06 * (d.pace == null ? 1 : d.pace);
  let swing = 0, dev = 0, cor = spin ? 0.42 : 0.5, fric = spin ? 0.78 : 0.86;
  const t = d.type, sp = d.speed || 'normal';
  const M = d.mods || { swing: 1, seam: 1, turn: 1, bounce: 1, uneven: 0 };
  const st = d.stamina == null ? 1 : d.stamina;
  if (!spin) kmh *= 0.94 + 0.06 * st;
  if (!spin) {
    const swingMag = (1.2 + 2.2 * skill) * (d.ballAge != null ? clamp(1.3 - d.ballAge / 25, 0.35, 1.3) : 1);
    if (t === 'stock') { swing = rnd(-0.5, 0.5); dev = rnd(-0.45, 0.45) * (0.5 + skill); }
    if (t === 'out') { swing = s * swingMag; dev = rnd(-0.2, 0.3) * s; kmh -= 2; }
    if (t === 'in') { swing = -s * swingMag; dev = rnd(-0.3, 0.2) * s; kmh -= 2; }
    if (t === 'cutter') { dev = (Math.random() < 0.5 ? 1 : -1) * s * (0.6 + 0.8 * skill); kmh -= 12; }
    if (sp === 'slow') kmh *= t === 'cutter' ? 0.88 : 0.81;
    if (sp === 'fast') { kmh += 5; swing *= 0.8; dev *= 0.85; } // quicker through the air, so it does less
    if (sp !== 'slow') cor += 0.08 * clamp((d.target.len - 8.5) / 1.5, 0, 1); // dug in short, it climbs
  } else {
    const turn = (0.5 + 0.7 * skill) * turnDir(d.style); // ~15-30cm of turn by the time it reaches the bat
    if (t === 'stock') { dev = turn * s; }
    if (t === 'arm') { dev = 0; swing = turnDir(d.style) * s * -0.6; kmh += 5; }
    if (t === 'wrong') { dev = -turn * s * 0.9; }
    if (sp === 'flight') { dev *= 1.25; kmh -= 18; swing += s * turnDir(d.style) * -0.5; } // tossed up: loops, drifts and turns most
    if (sp === 'slow') { dev *= 1.1; kmh -= 6; }
    if (sp === 'fast') { dev *= 0.6; kmh += 9; }
    dev += rnd(-0.12, 0.12);
  }
  swing *= spin ? 1 : M.swing; dev *= spin ? M.turn : M.seam;
  cor *= M.bounce * (1 + clamp(gauss(), -2.2, 2.2) * M.uneven);
  // accuracy scatter
  const acc = (1 - skill);
  const errMul = (0.45 + 2.2 * (d.err || 0)) * (1 + (1 - st) * 0.5) * (sp === 'fast' ? 1.25 : 1); // straining for pace costs control
  let len = d.target.len + gauss() * (0.08 + 0.75 * acc) * errMul;
  let u = d.target.u + gauss() * (0.035 + 0.3 * acc) * errMul;
  len = clamp(len, -0.5, 14);
  const fullToss = len < 0.35;
  const v = kmh / 3.6;
  const releaseSide = (d.bowlHand === 'L' ? 1 : -1) * (d.round ? -1 : 1);
  const p0 = { x: releaseSide * 0.55, y: spin ? 2.0 : 2.15 + skill * 0.1, z: -PITCH + CREASE + 0.25 };
  let x1 = u * s;
  let z1 = -len, y1 = BALL_R;
  if (fullToss) { z1 = -0.9; y1 = rnd(0.6, 1.1); }
  const D = z1 - p0.z;
  const vz = v * 0.985;
  const T = D / vz;
  const vy = (y1 - p0.y + 0.5 * G * T * T) / T;
  const vx = (x1 - p0.x - 0.5 * swing * T * T) / T;
  return { p0, v0: { x: vx, y: vy, z: vz }, swing, dev, cor, fric, kmh: Math.round(kmh), len, u, fullToss, style: d.style, type: t, spin, offSign: s };
}

// Simulate a delivery from release until it passes the keeper.
export function simulateDelivery(pl, keeperZ) {
  const dt = 1 / 240;
  const p = { ...pl.p0 }, v = { ...pl.v0 };
  const out = { samples: [], bounce: null, cross: {} };
  let t = 0, bounced = false, step = 0;
  const zc = -1.42; // just in front of the batter, where the bat really is
  out.zc = zc;
  const watch = [['contact', zc], ['pad', -1.37], ['stumps', 0]];
  while (t < 3 && p.z < keeperZ + 1) {
    const prevZ = p.z, prevY = p.y, prevX = p.x;
    if (!bounced) v.x += pl.swing * dt;
    v.y -= G * dt;
    p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
    if (p.y <= BALL_R && v.y < 0) {
      p.y = BALL_R;
      if (!bounced) {
        bounced = true;
        out.bounce = { t, x: p.x, z: p.z };
        v.y = -v.y * pl.cor; v.z *= pl.fric; v.x = v.x * 0.92 + pl.dev;
      } else { v.y = -v.y * 0.35; v.z *= 0.75; v.x *= 0.75; }
    }
    t += dt;
    for (const [k, z] of watch) {
      if (!out.cross[k] && prevZ < z && p.z >= z) {
        const f = (z - prevZ) / (p.z - prevZ);
        out.cross[k] = { t: t - dt + f * dt, x: prevX + (p.x - prevX) * f, y: prevY + (p.y - prevY) * f, z, vx: v.x, vy: v.y, vz: v.z, bounced };
      }
    }
    if (step++ % 2 === 0) out.samples.push({ t, x: p.x, y: p.y, z: p.z });
  }
  out.duration = t;
  return out;
}

export function sampleAt(samples, t) {
  if (!samples.length) return { x: 0, y: 0, z: 0 };
  if (t <= samples[0].t) return samples[0];
  let lo = 0, hi = samples.length - 1;
  if (t >= samples[hi].t) return samples[hi];
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (samples[mid].t <= t) lo = mid; else hi = mid; }
  const a = samples[lo], b = samples[hi]; const f = (t - a.t) / (b.t - a.t);
  return { t, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, air: a.air };
}

// Analyse a missed / left delivery: pad, stumps, wide.
// res.track holds what ball tracking would show, res.trueOut the correct decision and
// res.lbw the on-field call, which can be wrong.
export function missAnalysis(sim, pl, format) {
  const s = pl.offSign;
  const pad = sim.cross.pad, st = sim.cross.stumps;
  const res = { hitsPad: false, bowled: false, lbw: false, lbwClose: false, wide: false };
  if (pad) {
    const u = pad.x * s;
    if (u > -0.24 && u < 0.07 && pad.y < 0.75) {
      res.hitsPad = true;
      const bounceU = sim.bounce && sim.bounce.t < pad.t ? sim.bounce.x * s : null;
      const R = STUMP_HALF + BALL_R;
      const pitch = bounceU == null ? 'full' : bounceU < -R ? 'leg' : bounceU > R ? 'off' : 'line';
      const ax = Math.abs(pad.x);
      const impact = ax < STUMP_HALF ? 'line' : ax < R + 0.02 ? 'umpire' : 'outside';
      let wkt = 'missing';
      if (st) {
        const hitting = Math.abs(st.x) < R && st.y < STUMP_H + BALL_R;
        const clear = Math.abs(st.x) < STUMP_HALF - 0.02 && st.y < STUMP_H - 0.04;
        wkt = clear ? 'hitting' : hitting ? 'umpire' : 'missing';
      }
      res.track = { pitch, impact, wkt };
      const dead = pitch === 'leg' || impact === 'outside' || wkt === 'missing';
      const marginal = !dead && (impact === 'umpire' || wkt === 'umpire');
      res.lbwClose = marginal;
      res.trueOut = !dead && !marginal;
      res.lbw = Math.random() < (res.trueOut ? 0.93 : marginal ? 0.45 : 0.05);
      return res;
    }
  }
  if (st) {
    if (Math.abs(st.x) < STUMP_HALF + BALL_R && st.y < STUMP_H + BALL_R) { res.bowled = true; return res; }
    const u = st.x * s;
    const lo = format !== 'TEST';
    if (lo && (u > 0.9 || u < -0.55)) res.wide = true;
    if (!lo && (u > 1.25 || u < -1.1)) res.wide = true;
    if (lo && st.y > 1.9) res.wide = true;
  }
  return res;
}

// Natural shot direction (theta, off-positive radians; 0 = straight back) for a ball
export function naturalAngle(ballU, ballY) {
  if (ballY > 0.95) return ballU > 0.12 ? 1.55 : -1.35; // cut / pull
  return clamp(ballU * 1.9, -1.25, 1.3);
}

// Suitability of chosen direction thetaS for this ball (0..1)
export function suitability(thetaS, ballU, ballY, action, info) {
  if (action === 'sweep') {
    // best to a full-ish ball from a slow bowler; anything quick or short is a gamble
    const len = info ? info.len : 4, kmh = info ? info.kmh : 90;
    let v = 1 - Math.max(0, len - 5.2) * 0.22 - Math.max(0, kmh - 95) * 0.011;
    if (thetaS > 0.4) v -= 0.18;                         // reverse
    if (Math.abs(ballU) > 0.55) v -= (Math.abs(ballU) - 0.55) * 0.9;
    return clamp(v, 0.12, 1);
  }
  const tn = naturalAngle(ballU, ballY);
  let m = Math.abs(thetaS - tn);
  // straight-bat shots are reasonably safe to straight balls
  if (Math.abs(ballU) < 0.2 && Math.abs(thetaS) < 0.45 && ballY < 0.95) m = Math.min(m, 0.3);
  if (action === 'defend') m *= 0.4;
  return clamp(1 - Math.max(0, m - 0.45) / 1.6, 0.15, 1);
}

// How well the player's own swing met the ball. a: timing error (s), w: timing window (s), thr: how good the ball was.
export function userQuality({ a, w, suit, thr, bat, action }) {
  const k = a / w; let tf, label;
  if (k < 0.4) { tf = 1; label = 'PERFECT'; }
  else if (k < 1) { tf = 1 - (k - 0.4) / 0.6 * 0.2; label = 'GOOD'; }
  else if (k < 2.5) { tf = 0.78 - (k - 1) / 1.5 * 0.2; label = 'SLIGHTLY'; }
  else if (k < 4.5) { tf = 0.35 - (k - 2.5) / 2 * 0.2; label = 'BAD'; }
  else { tf = 0; label = 'TOO'; }
  let q = tf * (0.5 + 0.5 * suit) + (bat - 75) / 220 - 0.04 - thr * 0.3 + gauss() * 0.05;
  if (tf >= 0.75 && suit > 0.7) q = Math.max(q, 0.4);
  if (action === 'loft') q -= Math.max(0, thr - 0.45) * 0.3;
  if (tf === 0) q = 0;
  if (action === 'defend' && tf > 0.2) q = Math.max(q, 0.35);
  // going hard at a very good ball without quite middling it can find the edge
  const risk = tf && action !== 'defend' && action !== 'sweep' ? Math.max(0, thr - 0.55) * clamp(k + 0.1, 0, 1.6) * 0.24 : 0;
  const nick = Math.random() < risk; if (nick) q = rnd(0.13, 0.26);
  return { q: clamp(q, 0, 1), nick, label };
}

// Convert shot to initial ball velocity.  Returns { kind:'miss'|'edge'|'hit', v, inside }
export function resolveContact(o) {
  // o: { action, theta, q, late(bool), ballV:{x,y,z}, offSign, batSkill, power }
  const s = o.offSign;
  const ballSpeed = Math.hypot(o.ballV.x, o.ballV.y, o.ballV.z);
  if (o.q < 0.12) return { kind: 'miss' };
  if (o.q < 0.27) {
    const r = Math.random();
    if (r < 0.28) return { kind: 'edge', inside: true, v: dirVec(-(Math.PI - rnd(0.3, 1.2)), ballSpeed * 0.3, -0.08, s) };
    if (o.late || r < 0.75) {
      if (o.nick) {
        // genuine nick: mostly fine and quick, some carry to the cordon and some drop short
        const fine = Math.random() < 0.78;
        return { kind: 'edge', v: dirVec(Math.PI - (fine ? rnd(0.0, 0.3) * (ballSpeed < 24 ? 1.35 : 1) : rnd(0.3, 0.8)), ballSpeed * rnd(0.62, 0.85), rnd(-0.04, 0.24), s) };
      }
      // outside edge, flies behind on off side
      const th = Math.PI - rnd(0.15, 0.85);
      const sp = ballSpeed * rnd(0.45, 0.75);
      const up = rnd(-0.06, 0.18);
      return { kind: 'edge', v: dirVec(th, sp, up, s) };
    }
    // leading edge / top edge
    if (o.action === 'loft' || Math.random() < 0.5) return { kind: 'edge', v: dirVec(o.theta + rnd(-0.7, 0.7), rnd(10, 18), rnd(0.55, 1.1), s) };
    return { kind: 'edge', v: dirVec(rnd(0.6, 1.5), rnd(9, 16), rnd(0.2, 0.5), s) };
  }
  const q = o.q;
  const pow = (o.power != null ? o.power : o.batSkill) / 100;
  const theta = o.theta + gauss() * (1 - q) * 0.45;
  let speed, up;
  if (o.action === 'defend') { speed = 2.5 + 4 * q; up = -0.15; }
  else if (o.soft) { speed = 9 + 8 * q * rnd(0.7, 1.2); up = -0.1; } // worked into a gap for one
  else if (o.action === 'drive') {
    speed = 9 + 22 * q * rnd(0.7, 1.12) + (pow - 0.75) * 9 + ballSpeed * 0.1;
    up = -0.07 + (1 - q) * (1 - q) * rnd(0, 0.55) + (Math.random() < 0.06 ? 0.08 : 0);
  } else if (o.action === 'sweep') {
    speed = 13 + 15 * q + (pow - 0.75) * 8 + ballSpeed * 0.1;
    up = Math.abs(o.theta) > 2.5 ? 0.62 + rnd(-0.1, 0.12) : 0.02 + (1 - q) * rnd(0, 0.6) + (Math.random() < 0.12 ? 0.35 : 0);
  } else {
    speed = 21 + 21 * q * rnd(0.8, 1.05) + (pow - 0.75) * 12 + ballSpeed * 0.07;
    up = 0.4 + (1 - q) * rnd(0.15, 0.75);
  }
  speed = Math.max(3, speed);
  return { kind: 'hit', v: dirVec(theta, speed, up, s) };
}

// theta off-positive, 0 = straight down the ground towards bowler (-z); up = launch angle (rad)
export function dirVec(theta, speed, up, s) {
  const h = Math.cos(up) * speed;
  return { x: Math.sin(theta) * s * h, y: Math.sin(up) * speed, z: -Math.cos(theta) * h };
}

// Simulate a hit ball until it stops, crosses rope, or 12s.
export function simulateHit(p0, v0) {
  const dt = 1 / 120;
  const p = { ...p0 }, v = { ...v0 };
  const samples = [];
  let t = 0, bounced = false, rolling = false, boundary = 0, tBoundary = null, firstBounce = null;
  samples.push({ t: 0, x: p.x, y: p.y, z: p.z, air: true });
  while (t < 14) {
    if (!rolling) {
      const sp = Math.hypot(v.x, v.y, v.z);
      v.x -= AIR_K * sp * v.x * dt; v.y -= AIR_K * sp * v.y * dt + G * dt; v.z -= AIR_K * sp * v.z * dt;
      p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
      if (p.y <= BALL_R && v.y < 0) {
        p.y = BALL_R;
        if (!bounced) { bounced = true; firstBounce = { t, x: p.x, z: p.z }; }
        if (Math.abs(v.y) > 1.6) { const k = Math.abs(v.y) > 8 ? 0.62 : 0.82; v.y = -v.y * 0.32; v.x *= k; v.z *= k; }
        else { v.y = 0; rolling = true; }
      }
    } else {
      const sp = Math.hypot(v.x, v.z);
      if (sp < 0.15) { v.x = v.z = 0; samples.push({ t, x: p.x, y: p.y, z: p.z, air: false }); break; }
      const ns = Math.max(0, sp - (GROUND_A * sp + GROUND_B) * dt);
      v.x *= ns / sp; v.z *= ns / sp;
      p.x += v.x * dt; p.z += v.z * dt;
    }
    t += dt;
    samples.push({ t, x: p.x, y: p.y, z: p.z, air: !bounced });
    if (distToCentre(p.x, p.z) > BOUNDARY_R) { boundary = bounced ? 4 : 6; tBoundary = t; break; }
  }
  return { samples, boundary, tBoundary, firstBounce, duration: t, end: { ...p } };
}

// --------------- Fielding ---------------
// fielders: [{ idx, x, z, speed, fld, keeper }]
export function planFielding(hit, fielders) {
  const S = hit.samples;
  let best = null;
  const b0 = S[Math.min(5, S.length - 1)], wk = fielders.find(f => f.keeper), up = wk && wk.z < 3; // up to the stumps there is no time to dive for a nick
  for (const f of fielders) {
    const react = f.keeper ? 0.12 : 0.28;
    const cordon = f.z > 4 && Math.hypot(f.x, f.z) < 18 && b0.z > S[0].z, slip = wk && !up && !f.keeper && f.z > 8 && Math.abs(f.x - wk.x) < 5 && Math.abs(f.z - wk.z) < 4;
    let missUntil = -1;
    for (let i = 1; i < S.length; i++) {
      const b = S[i];
      if (b.t < missUntil) continue;
      if (b.t < react + 0.05) continue;
      if (f.keeper && b.z < S[i - 1].z && b.t < 1.2) continue; // ball moving away from keeper
      if (best && b.t >= best.t) break;
      if (b.y > 3.0) continue;
      if (slip && b.air && Math.abs(b.x - wk.x) < Math.abs(b.x - f.x)) continue; // the keeper's catch
      const reach = f.keeper ? (up && b.t < 0.6 ? 0.3 : 1.6) : 1.25, d = Math.hypot(b.x - f.x, b.z - f.z);
      const low = !b.air && !f.keeper, need = Math.max(0, d - (low ? 0.95 : reach));
      const avail = Math.max(0, b.t - (low ? 0.45 : react)) * f.speed * (b.air ? 0.9 : 1);
      if (need > avail) continue;
      // ball speed here
      const a = S[i - 1];
      const bs = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / Math.max(1e-4, b.t - a.t);
      const effort = avail > 0 ? need / avail : (need > 0 ? 1 : 0);
      if (b.air && b.y > 0.12) {
        if (b.y > 2.6 && !f.keeper) continue;
        // catch chance
        let pc = 0.93 + (f.fld - 78) / 150 - Math.max(0, bs - 18) * 0.012 - effort * effort * 0.3 - (need > 0.6 ? 0.08 : 0);
        if (b.y < 0.35) pc -= 0.18;
        if (f.keeper) pc += 0.04; else if (cordon) pc += 0.1; // slips are specialists
        pc = clamp(pc, 0.08, 0.98);
        const caught = Math.random() < pc;
        // no need to leap for one that is dropping to them: let it come down to the chest if they can still get there
        let j = i; if (b.y > 1.6 && b.y < a.y) { for (let n = i; n < S.length && S[n].air && S[n].y > 1; n++) { const c = S[n]; if (Math.max(0, Math.hypot(c.x - f.x, c.z - f.z) - 0.5) > Math.max(0, c.t - react) * f.speed * 0.9) break; j = n; if (c.y <= 1.55) break; } }
        const c = S[j]; best = { kind: caught ? 'catch' : 'drop', f, t: c.t, p: { x: c.x, y: c.y, z: c.z }, pc, i: j };
        break;
      } else if (b.y <= 1.4) {
        // ground stop
        let ps = 0.97 + (f.fld - 78) / 200 - Math.max(0, bs - 16) * 0.025 - effort * 0.3;
        if (need < 0.3) ps += 0.1;
        ps = clamp(ps, 0.1, 0.995);
        if (Math.random() < ps) { best = { kind: 'stop', f, t: b.t, p: { x: b.x, y: b.y, z: b.z }, i, dive: need > 0.4 && effort > 0.8 }; break; }
        missUntil = b.t + 0.5;
      }
    }
  }
  if (hit.boundary && (!best || best.t > hit.tBoundary)) {
    return { kind: 'boundary', runs: hit.boundary, t: hit.tBoundary, chaser: nearestChaser(hit, fielders) };
  }
  if (!best) {
    // ball stopped without fielder getting to it before stop: nearest fielder retrieves
    const e = hit.end; let nf = null, nd = 1e9;
    for (const f of fielders) { const d = Math.hypot(e.x - f.x, e.z - f.z); if (d < nd) { nd = d; nf = f; } }
    const tArrive = Math.max(hit.duration, 0.3 + nd / nf.speed);
    return { kind: 'stop', f: nf, t: tArrive, p: { x: e.x, y: BALL_R, z: e.z }, i: S.length - 1 };
  }
  const a = S[Math.max(0, best.i - 8)], dx = best.p.x - a.x, dz = best.p.z - a.z, L = Math.hypot(dx, dz); if (L > 0.05) best.dir = { x: dx / L, z: dz / L }; // the way the ball is travelling
  if (best.kind === 'drop') fumble(best);
  return best;
}

// Put down: at f.t the ball comes off the hands at f.p, falls and rolls. The fielder has to go after it, so f.t and f.p become when and where it is picked up.
export function fumble(f) {
  f.tc = f.t; f.pc = { ...f.p }; const D = f.dir || { x: 0, z: 1 }; let a = Math.atan2(D.x, D.z) + rnd(-1.1, 1.1), v = rnd(1.2, 2.6);
  if (distToCentre(f.p.x, f.p.z) > BOUNDARY_R - 6) a = Math.atan2(-f.p.x, FIELD_CZ - f.p.z) + rnd(-0.7, 0.7); // not over the rope
  f.fum = simulateHit(f.p, { x: Math.sin(a) * v, y: f.p.y < 1.5 ? rnd(1.2, 2.4) : rnd(0.2, 1), z: Math.cos(a) * v });
  const S = f.fum.samples, tg = f.fum.firstBounce ? f.fum.firstBounce.t : 0; let g = Math.max(tg + 0.45, 1.25 + Math.random() * 0.4), p = sampleAt(S, g);
  while (p.y > 0.3 && g < 4) { g += 0.05; p = sampleAt(S, g); }
  f.t = f.tc + g; f.p = { x: p.x, y: p.y, z: p.z }; return f;
}

function nearestChaser(hit, fielders) {
  const e = hit.samples[hit.samples.length - 1];
  let nf = null, nd = 1e9;
  for (const f of fielders) { if (f.keeper) continue; const d = Math.hypot(e.x - f.x, e.z - f.z); if (d < nd) { nd = d; nf = f; } }
  return nf;
}

// Running between wickets. Returns { runs, runOut:bool, outEnd, throwEnd, tThrow, tArrive, runTimes[] }
export function planRuns(field, opts) {
  // opts: { speedStriker, speedNon, aggression, isKeeperStop }
  const first = 2.85 - opts.speed * 0.6;
  const next = 2.5 - opts.speed * 0.5;
  const pick = field.t + (field.f && field.f.keeper ? 0.15 : 0.35);
  const throwSpeed = 27 + (field.f ? (field.f.fld - 75) * 0.15 : 0);
  const ends = [{ x: 0, z: 0 }, { x: 0, z: -PITCH }];
  const cum = [0];
  for (let n = 1; n <= 4; n++) cum[n] = first + (n - 1) * next;
  // run n ends at: odd -> striker reaches bowler end (z=-PITCH); keeper end danger for non-striker too.
  const arrive = (endIdx) => {
    const e = ends[endIdx];
    const d = Math.hypot(field.p.x - e.x, field.p.z - e.z);
    return pick + (d < 3 ? 0.4 : d / throwSpeed + 0.25);
  };
  // fielder throws to the end that is most dangerous; batter safe if completes before arrival
  let runs = 0;
  for (let n = 1; n <= 4; n++) {
    const tArr = Math.min(arrive(0), arrive(1));
    const slack = tArr - cum[n];
    if (slack > 0.22) runs = n;
    else if (slack > -0.25 && Math.random() < opts.aggression * 0.09 && n <= 3) {
      // risky run
      const out = slack + gauss() * 0.15 < -0.12;
      if (out) return { runs: n - 1, runOut: true, tOut: tArr, cum, pick, throwSpeed, endIdx: arrive(0) < arrive(1) ? 0 : 1 };
      runs = n; break;
    } else break;
  }
  if (field.f && field.f.keeper && runs > 0 && Math.hypot(field.p.x, field.p.z) < 6) runs = Math.min(runs, 1);
  // choose throw end: the end the batter is running to on last run
  const endIdx = runs % 2 === 1 ? 1 : 0;
  return { runs, runOut: false, cum, pick, throwSpeed, endIdx: runs === 0 ? (Math.abs(field.p.z) < Math.abs(field.p.z + PITCH) ? 0 : 1) : endIdx };
}

// Field placements: returns 9 positions (excluding bowler & keeper) as {name, u, z} with u off-positive.
const POS = {
  slip1: [1.2, 16], slip2: [2.2, 15.6], slip3: [3.2, 15], gully: [6.5, 11], point: [20, -2], backPoint: [19, 6],
  cover: [18, -12], extraCover: [14, -18], midOff: [8, -24], midOn: [-8, -24], midWicket: [-18, -10],
  squareLeg: [-20, -1], fineLeg: [-25, 50], shortFine: [-10, 14], thirdMan: [22, 46], shortThird: [12, 13], longOn: [-22, -68],
  longOff: [22, -68], deepCover: [52, -30], deepMid: [-52, -32], deepSquare: [-58, -4], deepPoint: [58, -2],
  cowCorner: [-46, -50], shortLeg: [-3.2, -2], sillyPoint: [3, -2.5], legSlip: [-1.8, 12], deepFine: [-36, 48], sweeper: [56, -40],
  legGully: [-6, 9], fly: [-30, 40],
};
// Every limited-overs set respects the ring: 2 out in the powerplay, 4 (ODI) or 5 later.
const FIELDS = {
  T20: {
    pp: { pace: ['slip1', 'point', 'cover', 'midOff', 'midOn', 'midWicket', 'squareLeg', 'fineLeg', 'thirdMan'], spin: ['slip1', 'point', 'cover', 'midOff', 'midOn', 'midWicket', 'shortFine', 'deepSquare', 'longOn'] },
    mid: { pace: ['point', 'cover', 'midOff', 'midOn', 'deepMid', 'deepSquare', 'fineLeg', 'thirdMan', 'deepCover'], spin: ['point', 'cover', 'midWicket', 'shortFine', 'deepMid', 'longOn', 'longOff', 'deepSquare', 'deepCover'] },
    death: { pace: ['backPoint', 'cover', 'midWicket', 'shortFine', 'deepCover', 'longOff', 'longOn', 'deepMid', 'deepSquare'], spin: ['point', 'cover', 'midWicket', 'shortFine', 'deepMid', 'longOn', 'longOff', 'deepSquare', 'deepCover'] },
  },
  ODI: {
    pp: { pace: ['slip1', 'slip2', 'point', 'cover', 'midOff', 'midOn', 'midWicket', 'fineLeg', 'thirdMan'], spin: ['slip1', 'point', 'cover', 'extraCover', 'midOff', 'midOn', 'midWicket', 'deepSquare', 'longOn'] },
    mid: { pace: ['slip1', 'point', 'cover', 'midOff', 'midOn', 'midWicket', 'thirdMan', 'fineLeg', 'deepSquare'], spin: ['slip1', 'point', 'cover', 'midOff', 'midWicket', 'deepMid', 'longOn', 'deepPoint', 'deepSquare'] },
    death: { pace: ['backPoint', 'cover', 'midWicket', 'shortFine', 'deepCover', 'longOff', 'longOn', 'deepMid', 'deepSquare'], spin: ['point', 'cover', 'midWicket', 'shortFine', 'deepMid', 'longOn', 'longOff', 'deepSquare', 'deepCover'] },
  },
  TEST: {
    pace: ['slip1', 'slip2', 'slip3', 'gully', 'point', 'cover', 'midOff', 'midOn', 'fineLeg'],
    spin: ['slip1', 'shortLeg', 'sillyPoint', 'point', 'cover', 'midOff', 'midOn', 'midWicket', 'deepSquare'],
    balPace: ['slip1', 'slip2', 'gully', 'point', 'cover', 'midOff', 'midOn', 'squareLeg', 'fineLeg'],
    balSpin: ['slip1', 'shortLeg', 'point', 'cover', 'midOff', 'midOn', 'midWicket', 'deepSquare', 'longOn'],
    defPace: ['point', 'cover', 'midWicket', 'deepCover', 'longOff', 'longOn', 'deepSquare', 'fineLeg', 'thirdMan'],
    defSpin: ['shortFine', 'point', 'cover', 'midWicket', 'longOff', 'longOn', 'deepMid', 'deepSquare', 'deepPoint'],
  },
};
// Attacking / defensive variants for limited overs, by how many may stand outside the ring
const LO_ATT = {
  pace: { 2: ['slip1', 'slip2', 'gully', 'point', 'cover', 'midOff', 'midOn', 'midWicket', 'fineLeg'] },
  spin: { 2: ['slip1', 'shortLeg', 'point', 'cover', 'midOff', 'midOn', 'midWicket', 'shortFine', 'deepSquare'] },
};
const LO_DEF = {
  pace: { 2: ['point', 'cover', 'extraCover', 'midOff', 'midOn', 'midWicket', 'shortFine', 'deepSquare', 'thirdMan'], 4: ['point', 'cover', 'midWicket', 'midOff', 'midOn', 'deepSquare', 'deepCover', 'fineLeg', 'thirdMan'], 5: ['point', 'cover', 'midWicket', 'shortFine', 'deepCover', 'longOff', 'longOn', 'deepMid', 'deepSquare'] },
  spin: { 2: ['point', 'cover', 'extraCover', 'midOff', 'midOn', 'midWicket', 'shortFine', 'deepSquare', 'longOn'], 4: ['point', 'cover', 'midWicket', 'shortFine', 'midOff', 'longOn', 'deepMid', 'deepCover', 'deepSquare'], 5: ['point', 'cover', 'midWicket', 'shortFine', 'deepCover', 'longOff', 'longOn', 'deepMid', 'deepSquare'] },
};
// Is a point outside the 30-yard ring (two semicircles joined by straight lines)?
export function outsideRing(x, z) { const cz = clamp(z, -PITCH, 0); return Math.hypot(x, z - cz) > 27.43; }
export function countOutside(pos) { return pos.filter(p => outsideRing(p.x, p.z)).length; }
// Nearest standard name for any spot on the field (u off-positive)
export function nearestPos(u, z) {
  let best = '', d = 1e9;
  for (const [n, p] of Object.entries(POS)) { const e = Math.hypot(p[0] - u, p[1] - z); if (e < d) { d = e; best = n; } }
  return best;
}
// Named spots for the field editor, [label, name]
export const FIELD_SPOTS = [
  ['Close', [['1st slip', 'slip1'], ['2nd slip', 'slip2'], ['3rd slip', 'slip3'], ['Gully', 'gully'], ['Silly point', 'sillyPoint'], ['Short leg', 'shortLeg'], ['Leg slip', 'legSlip'], ['Leg gully', 'legGully']]],
  ['Ring', [['Point', 'point'], ['Back. point', 'backPoint'], ['Cover', 'cover'], ['Extra cover', 'extraCover'], ['Mid off', 'midOff'], ['Mid on', 'midOn'], ['Midwicket', 'midWicket'], ['Square leg', 'squareLeg'], ['Short fine', 'shortFine'], ['Short third', 'shortThird']]],
  ['Deep', [['Third man', 'thirdMan'], ['Deep point', 'deepPoint'], ['Sweeper', 'sweeper'], ['Deep cover', 'deepCover'], ['Long off', 'longOff'], ['Long on', 'longOn'], ['Cow corner', 'cowCorner'], ['Deep mid', 'deepMid'], ['Deep square', 'deepSquare'], ['Fine leg', 'fineLeg']]],
];
export const spotAt = name => POS[name].slice();
export const FIELD_PRESETS = ['Attacking', 'Balanced', 'Defensive'];
// Ready-made fields for a plan. Deep fielders listed first are the last to come in when the ring limit bites.
const PLANS = {
  'Slip cordon': ['slip1', 'slip2', 'slip3', 'gully', 'point', 'cover', 'midOff', 'midOn', 'fineLeg'],
  'All-out attack': ['slip1', 'slip2', 'slip3', 'gully', 'sillyPoint', 'shortLeg', 'cover', 'midOff', 'midOn'],
  'Outside off': ['thirdMan', 'slip1', 'slip2', 'gully', 'point', 'cover', 'extraCover', 'midOff', 'midOn'],
  'Bouncer plan': ['deepSquare', 'fineLeg', 'deepMid', 'slip1', 'shortLeg', 'point', 'cover', 'midOff', 'midWicket'],
  'Death overs': ['longOn', 'longOff', 'deepMid', 'deepSquare', 'deepCover', 'point', 'cover', 'midWicket', 'shortFine'],
  'Wide yorkers': ['deepPoint', 'longOff', 'deepCover', 'thirdMan', 'longOn', 'point', 'extraCover', 'midWicket', 'shortFine'],
  'Around the bat': ['slip1', 'sillyPoint', 'shortLeg', 'legSlip', 'point', 'cover', 'midOff', 'midOn', 'midWicket'],
  'Turn to leg': ['deepMid', 'deepSquare', 'longOn', 'slip1', 'midWicket', 'shortFine', 'point', 'cover', 'midOff'],
  'Turn to off': ['longOff', 'deepCover', 'deepPoint', 'slip1', 'shortThird', 'cover', 'extraCover', 'midOn', 'midWicket'],
  'Bait the slog': ['longOn', 'longOff', 'cowCorner', 'deepSquare', 'slip1', 'point', 'cover', 'midWicket', 'shortFine'],
  'Stop the single': ['shortThird', 'point', 'cover', 'extraCover', 'midOff', 'midOn', 'midWicket', 'squareLeg', 'shortFine'],
  'Protect the rope': ['longOn', 'longOff', 'deepMid', 'deepCover', 'deepSquare', 'thirdMan', 'fineLeg', 'point', 'cover'],
};
export const FIELD_GROUPS = [
  ['Any bowler', [...FIELD_PRESETS, 'Stop the single', 'Protect the rope', 'Death overs']],
  ['Pace', ['Slip cordon', 'All-out attack', 'Outside off', 'Bouncer plan', 'Wide yorkers']],
  ['Spin', ['Around the bat', 'Turn to leg', 'Turn to off', 'Bait the slog']],
];
const RING_FOR = { thirdMan: ['shortThird'], deepPoint: ['point', 'backPoint'], sweeper: ['cover', 'extraCover'], deepCover: ['extraCover', 'cover'], longOff: ['midOff'], longOn: ['midOn'], cowCorner: ['midOn', 'midWicket'], deepMid: ['midWicket', 'squareLeg'], deepSquare: ['squareLeg', 'midWicket'], fineLeg: ['shortFine'] };
// bring deep fielders in to the matching ring spot until the field is legal
function planNames(plan, max) {
  const L = plan.slice(), deep = L.filter(n => outsideRing(...POS[n]));
  for (const n of deep.slice(max)) L[L.indexOf(n)] = [...RING_FOR[n], 'midOff', 'midOn', 'squareLeg', 'extraCover', 'shortThird', 'backPoint'].find(r => !L.includes(r));
  return L;
}

// limit: { key, max } from conditions.fieldLimit. custom: [[u, z] x 9] overrides the preset; if too many are
// out for the current limit, the ones nearest the ring come in. keeperZ brings the slips up with the keeper.
export function fieldPositions(format, spin, limit, offSign, preset, custom, keeperZ) {
  const kind = spin ? 'spin' : 'pace', K = spin ? 'Spin' : 'Pace';
  let spots;
  if (custom) {
    spots = custom.map(([u, z]) => ({ name: nearestPos(u, z), x: u, z }));
    const depth = p => Math.hypot(p.x, p.z - clamp(p.z, -PITCH, 0));
    const out = spots.filter(p => outsideRing(p.x, p.z)).sort((a, b) => depth(a) - depth(b));
    for (const p of out.slice(0, Math.max(0, out.length - limit.max))) { const cz = clamp(p.z, -PITCH, 0), k = 26.5 / depth(p); p.x *= k; p.z = cz + (p.z - cz) * k; p.name = nearestPos(p.x, p.z); }
  } else {
    let names;
    if (PLANS[preset]) names = planNames(PLANS[preset], limit.max);
    else if (format === 'TEST') names = preset === 'Attacking' ? FIELDS.TEST[kind] : preset === 'Defensive' ? FIELDS.TEST['def' + K] : FIELDS.TEST['bal' + K];
    else {
      const set = FIELDS[format][limit.key] || FIELDS[format].mid;
      names = preset === 'Attacking' ? LO_ATT[kind][2] : preset === 'Defensive' ? (LO_DEF[kind][limit.max] || LO_DEF[kind][5]) : set[kind];
    }
    spots = names.map(n => ({ name: n, x: POS[n][0], z: POS[n][1] }));
  }
  return spots.map(p => {
    let z = p.z;
    if (keeperZ != null && /^(slip\d|gully)$/.test(p.name) && Math.hypot(p.x - POS[p.name][0], z - POS[p.name][1]) < 3) z *= keeperZ < 5 ? (p.name === 'gully' ? 0.45 : 0.32) : (keeperZ - 1) / 16;
    return { name: p.name, x: p.x * offSign, z };
  });
}

export function posLabel(name) {
  return name.replace(/([A-Z])/g, ' $1').toLowerCase().replace(/^./, c => c.toUpperCase()).replace(/[123]/, '');
}
