// Procedural low-poly cricketers with simple IK-driven animation
import * as THREE from 'three';

import { buildBody, buildBat, humanMaterial, Atlas, ARMX, GRIP, HEADY } from './body.js';

import { sample, feet, GUARD, READY, HIT } from './batting.js';

const UP = 0.29, LO = 0.28; // arm bone lengths
const THIGH = 0.45, SHIN = 0.45, HIP_Y = 0.98, ANKLE = 0.06;
let batMat = null;
const _m = new THREE.Matrix4(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _q1 = new THREE.Quaternion();

const _FWD = new THREE.Vector3(0, 0, 1), _q2 = new THREE.Quaternion(), _d = new THREE.Vector3(), _n = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3(), _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3(), _M = new THREE.Matrix4();

const _inv = new THREE.Matrix4(), _t = new THREE.Vector3(), _l = new THREE.Vector3(), _bl = new THREE.Vector3(), _sh = new THREE.Vector3(), _wr = new THREE.Vector3(), _Q = new THREE.Quaternion();
const _p = new THREE.Vector3(), _dir = new THREE.Vector3(), _S = { hp: new THREE.Vector3(), dir: new THREE.Vector3(), body: [0, 0, 0, 0, 0] };
const _tk = new THREE.Vector3(), _tl = new THREE.Vector3(), _tw = new THREE.Vector3(), _te = new THREE.Vector3(), _ca = new THREE.Vector3(), _cb = new THREE.Vector3();
const _qa = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _UP = new THREE.Vector3(0, 1, 0);
// how long each kind of movement takes to ease in from whatever came before it
const EASE = { swing: 0.07, stance: 0.24, leave: 0.1, bowlAction: 0.09, run: 0.17, dejected: 0.4, watch: 0.45, idle: 0.32, crouch: 0.28, celebrate: 0.22, raiseBat: 0.4, take: 0.16, throwAction: 0.12, dive: 0.1, batDive: 0.08, umpireOut: 0.45, umpireSignal: 0.35 };

export class Human {
  // o: { shirt, pants, trim, capColor, skin, hair, hs, beard, seed, cm, build, name, num, team, head, pads, gloves, keeper, bat, longSleeve, umpire, shades, baggy }
  constructor(o) {
    o = this.o = { seed: 3, hs: 1, beard: 0, hair: '#1b120b', build: 1, cm: 184, seedTeam: 0, ...o };
    const root = this.root = new THREE.Group(), bone = (parent, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); parent.add(b); return b; };
    this.hips = bone(root, 0, HIP_Y, 0); this.chest = bone(this.hips, 0, 0.08, 0); this.neck = bone(this.chest, 0, 0.55, 0); this.head = bone(this.neck, 0, HEADY - 1.61, 0);
    this.arms = {}; this.legs = {};
    for (const s of ['L', 'R']) {
      const sx = s === 'L' ? 1 : -1; // left = +x
      const sh = bone(this.chest, ARMX * sx, 0.47, 0), el = bone(sh, 0, -UP, 0), hand = bone(el, 0, -LO, 0); this.arms[s] = { sh, el, hand };
      const hp = bone(this.hips, 0.095 * sx, -0.02, 0), kn = bone(hp, 0, -THIGH, 0), ft = bone(kn, 0, -SHIN, 0); this.legs[s] = { hp, kn, ft };
    }
    const A = this.arms, L = this.legs, bones = [this.hips, this.chest, this.neck, this.head, A.L.sh, A.L.el, A.L.hand, A.R.sh, A.R.el, A.R.hand, L.L.hp, L.L.kn, L.L.ft, L.R.hp, L.R.kn, L.R.ft];
    root.updateMatrixWorld(true); this.atlas = new Atlas(o);
    const mesh = this.mesh = new THREE.SkinnedMesh(buildBody(o), humanMaterial(this.atlas.tex)); mesh.castShadow = true; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 1.7);
    root.add(mesh); mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
    if (o.bat) {
      this.bat = new THREE.Group(); batMat = batMat || humanMaterial(null); const bm = this.batMesh = new THREE.Mesh(buildBat(o), batMat); bm.castShadow = true; this.bat.add(bm); root.add(this.bat);
    }
    // taller and shorter players; softened for those whose reach matters to the ball
    this.size = 1 + (o.cm / 186 - 1) * (o.bat || o.keeper ? 0.45 : 0.85); this.setMirror(false);
    this.t = 0; this.pose = {};
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.skeleton.dispose(); this.atlas.tex.dispose(); if (this.batMesh) this.batMesh.geometry.dispose(); }

  setMirror(m) { const s = this.size; this.root.scale.set(m ? -s : s, s, s); this.atlas.setMirror(!!m); }
  // keep the lower foot (or knee) on the turf
  ground(knees) {
    this.root.updateMatrixWorld(true); const s = this.size, y0 = this.root.getWorldPosition(_a).y; let lo = 9;
    for (const k of ['L', 'R']) { const l = this.legs[k]; lo = Math.min(lo, l.ft.getWorldPosition(_a).y - y0 - ANKLE * s); if (knees) lo = Math.min(lo, l.kn.getWorldPosition(_a).y - y0 - 0.075 * s); }
    this.hips.position.y -= lo / s;
  }

  // ----- basic joint posing -----
  resetJoints() {
    this.elbow = 0;
    this.hips.rotation.set(0, 0, 0); this.hips.position.set(0, 0.98, 0);
    this.chest.rotation.set(0, 0, 0); this.head.rotation.set(0, 0, 0); this.neck.rotation.set(0, 0, 0);
    for (const s of ['L', 'R']) {
      const a = this.arms[s]; a.sh.rotation.set(0, 0, s === 'L' ? 0.08 : -0.08); a.sh.quaternion.setFromEuler(a.sh.rotation); a.el.rotation.set(0, 0, 0); a.hand.quaternion.identity();
      const l = this.legs[s]; l.hp.rotation.set(0, 0, 0); l.hp.position.x = s === 'L' ? 0.095 : -0.095; l.kn.rotation.set(0, 0, 0); l.ft.rotation.set(0, 0, 0);
    }
  }

  // Two-bone IK: place hand at target (in chest-local coords); elbow bends towards pole
  armIK(side, target) {
    const a = this.arms[side], S = a.sh.position, d = _d.copy(target).sub(S), len = THREE.MathUtils.clamp(d.length(), 0.08, UP + LO - 0.002);
    d.normalize();
    const sOff = Math.acos(THREE.MathUtils.clamp((UP * UP + len * len - LO * LO) / (2 * UP * len), -1, 1));
    // the bend goes down and out with the arm held forward, and is carried round with the arm, so the elbow never flips over
    const lift = side === 'L' ? (this.elbow || 0) * 1.5 : 0, I = side === 'L' ? 1 : -1, k = 0.45 + lift, n = _n.set(I * Math.sin(k), -Math.cos(k), 0).applyQuaternion(_q2.setFromUnitVectors(_FWD, d));
    const u = _u.copy(d).multiplyScalar(Math.cos(sOff)).addScaledVector(n, Math.sin(sOff));
    const w = _w.copy(target).sub(S).addScaledVector(u, -UP).normalize();
    const Y = _Y.copy(u).negate(), Z = _Z.copy(w).addScaledVector(u, -w.dot(u));
    if (Z.lengthSq() < 1e-6) Z.copy(n);
    Z.normalize().negate();
    const X = _X.crossVectors(Y, Z).normalize();
    Z.crossVectors(X, Y).normalize();
    a.sh.quaternion.setFromRotationMatrix(_M.makeBasis(X, Y, Z));
    a.el.rotation.set(Math.acos(THREE.MathUtils.clamp(u.dot(w), -1, 1)), 0, 0);
  }

  legPose(side, hip, knee, ankle = 0, abd = 0) {
    const l = this.legs[side]; l.hp.rotation.set(hip, 0, abd); l.kn.rotation.set(knee, 0, 0); l.ft.rotation.set(ankle, 0, 0);
  }
  armPose(side, shX, shZ, el) {
    const a = this.arms[side]; a.sh.rotation.set(shX, 0, shZ); a.sh.quaternion.setFromEuler(a.sh.rotation); a.el.rotation.set(el, 0, 0);
  }

  // ----- animations -----
  idle(t) {
    this.resetJoints();
    const b = Math.sin(t * 2) * 0.015, w = Math.sin(t * 0.45 + this.o.seed) * 0.5, sw = w * Math.abs(w) * 0.05; // breathing, and weight moving from foot to foot
    this.chest.rotation.set(b, w * 0.08, -sw); this.head.rotation.y = Math.sin(t * 0.31 + this.o.seed * 1.7) * 0.35;
    this.armPose('L', 0.05, 0.1, -0.22); this.armPose('R', 0.05, -0.1, -0.22); this.legPose('L', -0.05, 0.08 + Math.max(0, sw) * 3, -0.03, 0.05); this.legPose('R', -0.05, 0.08 + Math.max(0, -sw) * 3, -0.03, -0.05); this.ground();
    if (this.bat) this.holdBatDown();
  }
  crouch(t, depth = 0.5) {
    this.resetJoints();
    const d = depth;
    this.hips.position.y = 0.98 - 0.32 * d;
    this.hips.rotation.x = 0.35 * d;
    this.chest.rotation.x = 0.15 * d;
    this.legPose('L', -0.9 * d, 1.5 * d, -0.6 * d, 0.25 * d);
    this.legPose('R', -0.9 * d, 1.5 * d, -0.6 * d, -0.25 * d);
    this.armPose('L', -0.8 * d, 0.2, -0.6 * d); this.armPose('R', -0.8 * d, -0.2, -0.6 * d);
    this.head.rotation.x = -0.3 * d; this.ground();
  }
  keeperCrouch(t, depth = 1) {
    this.crouch(t, depth);
    this.armPose('L', -1.0, 0.1, -0.4); this.armPose('R', -1.0, -0.1, -0.4);
  }
  run(phase, speed = 1) {
    this.resetJoints();
    const s = Math.sin(phase), c = Math.cos(phase);
    const amp = 0.55 + 0.35 * speed;
    this.hips.position.y = 0.96 + Math.abs(c) * 0.05 * speed;
    this.hips.rotation.set(0.06 * speed, s * 0.16, c * 0.035); this.chest.rotation.set(0.16 * speed, -s * 0.3, -c * 0.03); this.head.rotation.set(-0.14 * speed, s * 0.14, 0);
    this.legPose('L', -s * amp, Math.max(0, -c) * 1.4 * speed + 0.25, 0.2);
    this.legPose('R', s * amp, Math.max(0, c) * 1.4 * speed + 0.25, 0.2);
    this.armPose('L', s * amp * 1.05 + 0.1, 0.12, -1.45 + s * 0.35); this.armPose('R', -s * amp * 1.05 + 0.1, -0.12, -1.45 - s * 0.35);
    this.ground(); this.hips.position.y += Math.pow(Math.abs(s), 3) * 0.07 * speed;
    if (this.bat) this.carryBat(phase);
  }
  holdBatDown() {
            this.gripAt(new THREE.Vector3(-0.05, 0.95, 0.3), new THREE.Vector3(0.1, -1, 0.15));
  }
  carryBat(phase) {
    this.holdBat('R', new THREE.Vector3(0.12, -0.35 + Math.sin(phase) * 0.12, 0.9));
  }
  // place bat with handle at root-local position hp, blade direction dir (root-local)
  placeBat(hp, dir) {
    if (!this.bat) return;
    this.bat.position.copy(hp);
    this.bat.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());
  }

  // ----- batting -----
  // shot frame: local +x = towards bowler, +z = off side (facing), batter right-handed (mirror for left)
  // k: 0 settled over the bat, 1 bat up and moving as the bowler lets go
  stance(t, k = 0) {
    this.resetJoints(); const e = k * k * (3 - 2 * k), m = (a, b) => a + (b - a) * e, br = Math.sin(t * 1.9) * 0.006;
    this.hips.position.set(-0.03 * e, 0.87 - 0.02 * e + br, 0); this.hips.rotation.set(0.25, 0, 0);
    this.chest.rotation.set(m(GUARD.body[2], READY.body[2]), m(GUARD.body[0], READY.body[0]), 0);
    this.head.rotation.set(-0.15, m(0.95, 1.08), 0);
    const step = Math.sin(e * Math.PI) * 0.025 + (this.shuffle || 0); this.plant('L', 0.21, ANKLE + step * 0.6, -0.02, 0.35); this.plant('R', -0.21 - 0.02 * e, ANKLE + step, -0.02 + 0.02 * e, -0.05);
    // two little taps of the bat, then still
    const w = (t * 0.9) % 2.4, tap = (w < 0.8 ? Math.abs(Math.sin(w * Math.PI / 0.4)) : 0) * 0.045 * (1 - e);
    _p.set(m(GUARD.hp[0], READY.hp[0]), m(GUARD.hp[1], READY.hp[1]) + tap + br, m(GUARD.hp[2], READY.hp[2])); const q = -0.27 + (-2.06 + 0.27) * e, az = 0.35 * e; // blade swings up through an arc
    this.gripAt(_p, _dir.set(Math.cos(az) * Math.sin(q), -Math.cos(q), Math.sin(az) * Math.sin(q) + 0.12 * (1 - e)));
  }
  // Grip bat handle at hp (root local) with blade direction dir
  gripAt(hp, dir) {
    this.placeBat(hp, dir); this.root.updateMatrixWorld(true); _inv.copy(this.chest.matrixWorld).invert();
    const top = this.bat.localToWorld(_t.set(0, -0.02, 0)).applyMatrix4(_inv), low = this.bat.localToWorld(_l.set(0, -0.135, 0)).applyMatrix4(_inv), line = _bl.copy(low).sub(top).normalize();
    // a bat out of arm's reach comes in to the hands, never the other way round
    _sh.set(0, 0, 0);
    for (let n = 0; n < 5; n++) { let far = 0; for (const s of ['L', 'R']) { this.wristFor(s, _c.copy(s === 'L' ? top : low).add(_sh), line); _c.copy(_wr).sub(this.arms[s].sh.position); const over = _c.length() - (UP + LO - 0.008); if (over > 0.0005) { _sh.addScaledVector(_c.normalize(), -over); far = 1; } } if (!far) break; }
    if (_sh.lengthSq() > 0) { top.add(_sh); low.add(_sh); this.bat.position.add(_sh.applyQuaternion(this.chest.quaternion).applyQuaternion(this.hips.quaternion)); }
    this.gripHand('L', top, line); this.gripHand('R', low, line);
  }
  // where the wrist has to be, and how the hand is turned, to hold the handle at p (chest space)
  wristFor(side, p, blade) {
    const a = this.arms[side], I = side === 'L' ? -1 : 1; _z.copy(blade);
    _y.copy(a.sh.position).sub(p).normalize().add(_a.set(0, 0.15, -0.55)); _y.addScaledVector(_z, -_y.dot(_z)); if (_y.lengthSq() < 0.01) _y.set(0, 0, -1).addScaledVector(_z, _z.z); _y.normalize(); _x.crossVectors(_y, _z).normalize();
    _Q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); return _wr.set(I * GRIP[0], GRIP[1], 0).applyQuaternion(_Q).negate().add(p);
  }
  gripHand(side, p, blade) {
    const a = this.arms[side]; this.armIK(side, this.wristFor(side, p, blade));
    a.hand.quaternion.copy(_q1.copy(a.sh.quaternion).multiply(a.el.quaternion).invert().multiply(_Q));
  }
  // plant a foot: ankle at (x, y, z) in root space, toes turned by yaw (0 = facing) and dropped by pitch
  plant(side, x, y, z, yaw = 0, pitch = 0, pole) {
    const l = this.legs[side], hq = this.hips.quaternion, inv = _q1.copy(hq).invert(), S = l.hp.position, d = new THREE.Vector3(x, y, z).sub(this.hips.position).applyQuaternion(inv).sub(S);
    const len = THREE.MathUtils.clamp(d.length(), 0.25, THIGH + SHIN - 0.004); d.normalize(); const n = (pole ? pole.clone() : new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))).applyQuaternion(inv); n.addScaledVector(d, -n.dot(d)).normalize();
    const k = Math.acos(THREE.MathUtils.clamp((THIGH * THIGH + len * len - SHIN * SHIN) / (2 * THIGH * len), -1, 1)), u = d.clone().multiplyScalar(Math.cos(k)).addScaledVector(n, Math.sin(k)), w = d.multiplyScalar(len).addScaledVector(u, -THIGH).normalize();
    const Y = u.clone().negate(), Z = n.addScaledVector(Y, -n.dot(Y)).normalize(), X = new THREE.Vector3().crossVectors(Y, Z);
    l.hp.quaternion.setFromRotationMatrix(_m.makeBasis(X, Y, Z)); l.kn.rotation.set(Math.acos(THREE.MathUtils.clamp(u.dot(w), -1, 1)), 0, 0);
    const F = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')); l.ft.quaternion.copy(hq.clone().multiply(l.hp.quaternion).multiply(l.kn.quaternion).invert().multiply(F));
  }
  // bat carried in one hand, blade along dir (root space)
  holdBat(side, dir) {
    if (!this.bat) return; const a = this.arms[side], I = side === 'L' ? -1 : 1; this.root.updateMatrixWorld(true);
    _m.copy(this.root.matrixWorld).invert(); const w = a.hand.getWorldPosition(new THREE.Vector3()).applyMatrix4(_m), e = a.el.getWorldPosition(_b).applyMatrix4(_m);
    _z.copy(dir).normalize(); _y.copy(e).sub(w).normalize(); _y.addScaledVector(_z, -_y.dot(_z)); if (_y.lengthSq() < 0.01) _y.set(0, 1, 0.3).addScaledVector(_z, -_y.dot(_z)); _y.normalize(); _x.crossVectors(_y, _z).normalize();
    const Q = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(_x, _y, _z)), g = new THREE.Vector3(I * GRIP[0], GRIP[1], 0).applyQuaternion(Q).add(w); this.placeBat(g.addScaledVector(_z, -0.06), _z);
    const P = this.hips.quaternion.clone().multiply(this.chest.quaternion).multiply(a.sh.quaternion).multiply(a.el.quaternion); a.hand.quaternion.copy(P.invert().multiply(Q));
  }
  // p: 0.62 is contact, 1.2 the top of the follow through, held after that. shot: { theta, action, short, front }
  swing(p, shot, t) {
    this.resetJoints(); const S = sample(shot, p, _S), F = feet(shot, p), B = S.body, br = p > 1.2 ? Math.sin(t * 2.4) * 0.006 : 0;
    if (shot.aim) { // move to the ball, then bring the middle of the bat through it
      const A = shot.aim, go = THREE.MathUtils.smoothstep(p, 0.02, HIT - 0.04), w = THREE.MathUtils.smoothstep(p, 0.28, HIT - 0.02) * (1 - THREE.MathUtils.smoothstep(p, HIT + 0.05, 0.95)), hop = Math.sin(go * Math.PI) * Math.min(0.06, Math.hypot(A.sx, A.sz) * 0.2);
      S.hp.x += A.sx * go; S.hp.z += A.sz * go; S.hp.y += A.y * w; S.dir.lerp(A.dir, w).normalize(); F.hy -= A.low * w; B[2] += A.low * 0.9 * w;
      F.hx += A.sx * go; F.hz += A.sz * go; F.L[0] += A.sx * go; F.L[2] += A.sz * go; F.R[0] += A.sx * go; F.R[2] += A.sz * go; F.L[1] += hop; F.R[1] += hop * 0.6;
    }
    this.padTo(shot, p, F);
    this.hips.position.set(F.hx, F.hy + br, F.hz); this.hips.rotation.set(0.22, B[1], -B[3]); this.chest.rotation.set(B[2], B[0], -B[3] * 0.6);
    this.plant('L', F.L[0], ANKLE + F.L[1], F.L[2], F.L[3], F.L[4]); this.plant('R', F.R[0], ANKLE + F.R[1], F.R[2], F.R[3], F.R[4], F.pole ? _d.set(F.pole[0], F.pole[1], F.pole[2]) : undefined);
    // eyes on the ball: watch it on to the bat, then follow it away
    const k = THREE.MathUtils.smoothstep(p, 0.68, 1.2), away = Math.PI / 2 - THREE.MathUtils.clamp(shot.theta || 0, -1.5, 1.5), look = 1.15 + (away - 1.15) * k, turn = THREE.MathUtils.clamp(look - B[0] - B[1], -1.15, 1.15), down = Math.sin(THREE.MathUtils.clamp((p - 0.2) / 0.75, 0, 1) * Math.PI) * 0.3;
    this.neck.rotation.set(-0.1 - B[2] * 0.3, turn * 0.4, 0); this.head.rotation.set(-0.12 + down - (shot.action === 'loft' ? 0.25 : 0.05) * k, turn * 0.6, 0);
    this.elbow = B[4]; this.gripAt(S.hp, S.dir);
  }
  // front leg into the line of a ball that is going to hit it
  padTo(shot, p, F) { const P = shot.pad; if (!P) return; const k = THREE.MathUtils.smoothstep(p, 0.02, HIT - 0.06); F.L[0] += (P.fx - F.L[0]) * k; F.L[2] += (P.fz - F.L[2]) * k; F.L[1] *= 1 - k; F.L[4] *= 1 - k; F.L[3] += (1.25 - F.L[3]) * k; F.R[0] += Math.min(0, P.fx - 0.46 - F.R[0]) * k; F.hx += (P.fx - 0.23 - F.hx) * k * 0.8; F.hz += (P.fz - 0.06 - F.hz) * k * 0.55; }
  // nearest part of the front leg to p (root space), pads included
  legNear(p, out) {
    const L = this.legs.L; let best = 9; this.root.updateMatrixWorld(true);
    const A = this.root.worldToLocal(L.ft.getWorldPosition(new THREE.Vector3())), K = this.root.worldToLocal(L.kn.getWorldPosition(new THREE.Vector3())), H = this.root.worldToLocal(L.hp.getWorldPosition(new THREE.Vector3()));
    for (const [a, b] of [[A, K], [K, H]]) for (let i = 0; i <= 10; i++) { _t.copy(a).lerp(b, i / 10); const d = Math.abs(_t.y - p.y) + _t.distanceTo(p) * 0.001; if (d < best) { best = d; out.copy(_t); } }
    return out;
  }
  // Work out the step and the reach that put bat on ball. ball and pad are world points; miss is how far outside the ball the bat goes by
  aimAt(shot, ball, miss, pad) {
    const c = THREE.MathUtils.clamp, face = 0.055, near = new THREE.Vector3(), at = new THREE.Vector3(); this.root.updateMatrixWorld(true); shot.aim = shot.pad = null;
    if (pad) { // foot first: the ball meets the front of the pad
      const P = this.root.worldToLocal(pad.clone()); shot.pad = { fx: P.x - 0.21, fz: P.z };
      const pose = () => { if (shot.leave) this.leave(HIT, shot); else this.swing(HIT, shot, 0); };
      for (let i = 0; i < 6; i++) { pose(); this.legNear(P, near); shot.pad.fx = c(shot.pad.fx + (P.x - (shot.leave ? 0.2 : 0.23) - near.x), -0.5, 0.85); shot.pad.fz = c(shot.pad.fz + (P.z - near.z), -0.5, 0.75); }
    }
    if (shot.leave || !ball) return;
    const to = this.root.worldToLocal(ball.clone()); to.x -= face * (this.root.scale.y > 0 ? 1 / this.size : 1); to.z += miss || 0;
    // keep the stroke's own swing, but tilt the blade and bend the knees so the middle of the bat is at the ball's height
    sample(shot, HIT, _S); const down = shot.kind === 'sweep' || shot.kind === 'ramp', n = _S.dir, hy = c(to.y - 0.6 * n.y, down ? 0.46 : 0.68, 1.36), dy = c((to.y - hy) / 0.6, -0.97, 0.9), k = Math.sqrt(1 - dy * dy) / Math.max(0.05, Math.hypot(n.x, n.z));
    const dir = new THREE.Vector3(n.x * k, dy, n.z * k).normalize(), lim = pad ? 0.35 : 1, A = shot.aim = { dir, low: down ? 0 : c((0.84 - hy) * 0.9, 0, 0.16), sx: 0, sz: 0, y: hy - _S.hp.y };
    A.sx = to.x - dir.x * 0.6 - _S.hp.x; A.sz = to.z - dir.z * 0.6 - _S.hp.z;
    for (let i = 0; i < 9; i++) {
      A.sx = c(A.sx, -0.75 * lim, 0.55 * lim); A.sz = c(A.sz, -0.65 * lim, 1 * lim); this.swing(HIT, shot, 0); this.root.updateMatrixWorld(true);
      this.root.worldToLocal(this.bat.localToWorld(at.set(0, -0.6, 0))); if (at.distanceTo(to) < 0.006) break;
      A.sx += to.x - at.x; A.sz += to.z - at.z; A.y = c(A.y + (to.y - at.y) * 0.7, -0.85, 0.7);
    }
  }
  // shoulder arms: bat high and out of the way, front leg across
  leave(p, shot) {
    this.resetJoints(); const e = THREE.MathUtils.smoothstep(p, 0, 0.45), back = THREE.MathUtils.smoothstep(p, 1.6, 2.8), up = e * (1 - back * 0.6);
    const F = { hx: 0.1 * e, hz: 0.04 * e, L: [0.2 + 0.24 * e, Math.sin(e * Math.PI) * 0.06, -0.02 + 0.12 * e, 0.35 + 0.35 * e, 0], R: [-0.23, 0, 0, -0.05, 0] }; if (shot) this.padTo(shot, p, F);
    this.hips.position.set(F.hx, 0.86 - 0.02 * e, F.hz); this.hips.rotation.set(0.22, 0.05 * e, 0); this.chest.rotation.set(0.13, 0.12 - 0.25 * up, 0);
    this.plant('L', F.L[0], ANKLE + F.L[1], F.L[2], F.L[3], F.L[4]); this.plant('R', F.R[0], ANKLE, 0, -0.05);
    this.head.rotation.set(-0.1, 1.05 - 0.75 * THREE.MathUtils.smoothstep(p, 0.45, 1), 0); // watch it through to the keeper
    const q = -2.06 - 0.75 * up; this.gripAt(_p.set(-0.13 - 0.02 * up, 1.08 + 0.36 * up, 0.3 - 0.04 * up), _dir.set(Math.sin(q) * 0.94, -Math.cos(q), Math.sin(q) * 0.34));
  }
  // relaxed after the shot, bat in one hand, looking where the ball went
  watch(t, th = 0) {
    this.resetJoints(); const b = Math.sin(t * 1.7) * 0.012, y = THREE.MathUtils.clamp(Math.PI / 2 - th, -0.6, 2.4);
    this.hips.position.set(0.05, 0.96, 0); this.hips.rotation.y = 0.7; this.chest.rotation.set(0.04 + b, 0.25, 0); this.head.rotation.set(-0.08, THREE.MathUtils.clamp(y - 0.95, -1, 1), 0);
    this.plant('L', 0.17, ANKLE, 0.05, 1); this.plant('R', -0.14, ANKLE, -0.03, 0.5);
    this.armPose('L', -0.25, 0.22, -1.1); this.armPose('R', 0.02 + b, -0.14, -0.28); this.holdBat('R', _dir.set(0.25, -1, 0.42));
  }

  // ----- bowling (right-arm; mirror for left-arm) -----
  // p: 0..1 through delivery stride; release at p=0.62
  bowlAction(p, spin) {
    this.resetJoints();
    const e = (x) => THREE.MathUtils.clamp(x, 0, 1);
    // body: gather (0-0.3), coil (0.3-0.5), release (0.62), follow through (to 1)
    const coil = e(p / 0.45);
    const rel = e((p - 0.45) / 0.25);
    const ft = e((p - 0.62) / 0.38);
    this.hips.position.y = 0.98 + Math.sin(e(p / 0.4) * Math.PI) * 0.25 - ft * 0.12;
    this.hips.rotation.y = (-0.9 * coil + 1.3 * rel) * (spin ? 0.6 : 1);
    this.chest.rotation.y = (-0.6 * coil + 0.9 * rel) * (spin ? 0.6 : 1);
    this.chest.rotation.x = -0.25 * coil + 0.75 * rel + 0.2 * ft;
    this.chest.rotation.z = 0.25 * coil - 0.35 * rel;
    // bowling arm (R): rotates from down-back to over the top to down-front
    const armAng = p < 0.3 ? 0.4 * (p / 0.3) : 0.4 + (Math.PI * 1.75 - 0.4) * e((p - 0.3) / 0.55);
    this.armPose('R', armAng, -0.15, 0);
    // front arm (L): reaches up then pulls down
    const la = p < 0.45 ? -Math.PI * 0.95 * coil : -Math.PI * 0.95 + (Math.PI * 1.1) * e((p - 0.45) / 0.3);
    this.armPose('L', la, 0.15, -0.2);
    // legs: front leg (L) plants at ~0.5
    const st = e((p - 0.2) / 0.3);
    this.legPose('L', -0.62 * st + 0.35 * ft, 0.6 * (1 - st) + 0.1, 0.1 + 0.3 * st - 0.3 * ft);
    this.legPose('R', 0.6 * st - 1.0 * ft, 0.9 * st + 0.4 * ft, 0.3);
    this.head.rotation.y = -0.4 * coil + 0.5 * rel;
    // airborne through the gather, then land on a braced front leg
    const y = this.hips.position.y, land = THREE.MathUtils.smoothstep(p, 0.36, 0.5); this.ground(); this.hips.position.y += (y - this.hips.position.y) * (1 - land) * (p < 0.12 ? p / 0.12 : 1);
  }
  handWorld(side, out) { return this.arms[side].hand.getWorldPosition(out); }

  throwAction(p) {
    this.resetJoints();
    const e = THREE.MathUtils.clamp;
    const back = e(p / 0.5, 0, 1), fw = e((p - 0.5) / 0.3, 0, 1);
    this.chest.rotation.y = -0.8 * back + 1.3 * fw;
    this.chest.rotation.x = 0.2 * fw;
    this.armPose('R', 0.8 * back + 0.5 - (2.6 * fw), -0.9 + 0.6 * fw, -0.6 * (1 - fw));
    this.armPose('L', -1.2 * back + 0.6 * fw, 0.4, -0.3);
    this.legPose('L', -0.5 * back, 0.3, 0); this.legPose('R', 0.3 * back, 0.4, 0);
  }
  // both hands to the ball at w (world space): up for a high one, down for a low one, full stretch when it is wide. k: 0 getting ready, 1 there
  take(w, k = 1) {
    this.resetJoints(); this.root.updateMatrixWorld(true); const c = THREE.MathUtils.clamp, p = this.root.worldToLocal(_tk.copy(w)), low = c((1.25 - p.y) / 1.1, 0, 1), wide = Math.hypot(p.x, Math.max(0, Math.abs(p.z - 0.35) - 0.2)), dive = c((wide - 0.5) / 0.6, 0, 1) * k, I = p.x >= 0 ? 1 : -1, H = this.hips;
    H.position.y = 0.98 - 0.4 * low * (1 - dive) - 0.45 * dive * low; H.rotation.set(0.6 * low * (1 - dive), 0, -I * 1.25 * dive); this.chest.rotation.set(0.55 * low * (1 - dive * 0.6), 0, 0);
    this.head.rotation.x = p.y > 1.5 ? -0.5 : -0.35 * low; const y0 = H.position.y;
    for (let n = 0; n < 5; n++) {
      this.root.updateMatrixWorld(true); const q = this.chest.worldToLocal(_tl.copy(w));
      for (const s of ['L', 'R']) { const S = this.arms[s].sh.position; _tw.copy(q); _tw.x += s === 'L' ? 0.045 : -0.045; _tw.addScaledVector(_te.copy(_tw).sub(S).normalize(), -0.09); this.armIK(s, _tw); }
      const e = this.root.worldToLocal(this.cup(_te)).sub(p).negate(); if (e.lengthSq() < 4e-5) break; H.position.addScaledVector(e, k); H.position.y = Math.max(0.16, H.position.y);
    }
    const x = H.position.x, z = H.position.z;
    if (dive > 0.25 || H.position.y > 1.02) { this.legPose('L', 0.15 + 0.2 * dive, 0.35, 0.4); this.legPose('R', -0.25, 0.55, 0.4); }
    else { const b = low * 0.12; this.plant('L', x + 0.17 + b, ANKLE, z + 0.04 + b * 0.5, 0.25); this.plant('R', x - 0.17 - b, ANKLE, z - 0.06 - b * 0.4, -0.25); }
  }
  // the middle of the cupped hands, a palm's length beyond the wrists
  cup(out) {
    const A = this.arms; this.root.updateMatrixWorld(true); A.L.hand.getWorldPosition(out).add(A.R.hand.getWorldPosition(_ca)).multiplyScalar(0.5);
    A.L.sh.getWorldPosition(_ca).add(A.R.sh.getWorldPosition(_cb)).multiplyScalar(0.5); return out.addScaledVector(_cb.copy(out).sub(_ca).normalize(), 0.09 * this.size);
  }
  // where a held ball sits: between the hands while they are together, in the right hand once they part
  heldBall(out) {
    const A = this.arms; this.cup(out); A.R.hand.getWorldPosition(_ca); const gap = _ca.distanceTo(A.L.hand.getWorldPosition(_cb)); A.R.el.getWorldPosition(_cb);
    return out.lerp(_ca.addScaledVector(_te.copy(_ca).sub(_cb).normalize(), 0.09 * this.size), THREE.MathUtils.smoothstep(gap, 0.18, 0.42));
  }
  // keep the pose as shown, to bring back later
  snap() { const N = [this.root, ...this.nodes]; return N.map(n => [n.position.clone(), n.quaternion.clone()]); }
  unsnap(S) { [this.root, ...this.nodes].forEach((n, i) => { n.position.copy(S[i][0]); n.quaternion.copy(S[i][1]); }); this.posed = false; }
  // see-through, so what is behind can be seen
  ghost(o) { this.root.traverse(n => { if (!n.isMesh) return; const M = n.material, t = o < 1; if (M.transparent !== t) { M.transparent = t; M.needsUpdate = true; } M.opacity = o; }); }
  celebrate(t) {
    this.resetJoints();
    const j = Math.abs(Math.sin(t * 7));
    this.hips.position.y = 0.98 + j * 0.12;
    this.armPose('L', -2.8, 0.4, 0); this.armPose('R', -2.8 + Math.sin(t * 9) * 0.3, -0.4, 0);
    this.legPose('L', -0.3 * j, 0.6 * j); this.legPose('R', -0.3 * j, 0.6 * j);
  }
  raiseBat(t) {
    this.resetJoints();
    this.head.rotation.set(-0.25, Math.sin(t * 0.8) * 0.4, 0);
    this.armPose('L', -2.5 + Math.sin(t * 2.2) * 0.12, 0.45, -0.15); this.armPose('R', -2.7 + Math.sin(t * 2.2) * 0.12, -0.35, -0.1);
    this.holdBat('R', new THREE.Vector3(-0.2, 1, 0.12));
  }
  dejected(t) {
    this.resetJoints();
    this.chest.rotation.x = 0.35; this.head.rotation.x = 0.5;
    this.armPose('L', 0, 0.1, -0.2); this.armPose('R', 0, -0.1, -0.2);
    this.holdBat('R', new THREE.Vector3(0.05, -1, 0.35));
  }
  dive(p) {
    this.resetJoints();
    this.hips.position.y = 0.98 - 0.7 * p;
    this.hips.rotation.z = 1.3 * p;
    this.armPose('L', -2.6, 0.2, 0); this.armPose('R', -2.6, -0.2, 0);
    this.legPose('L', 0.2, 0.3); this.legPose('R', -0.2, 0.5);
  }
  // full-length dive for the crease, bat stretched out in front (k: 0 running, 1 flat on the turf)
  batDive(k) {
    this.resetJoints(); const e = k * k * (3 - 2 * k);
    this.hips.position.y = 0.96 - 0.8 * e + Math.sin(Math.PI * k) * 0.12;
    this.hips.rotation.x = 0.2 + 1.3 * e; this.chest.rotation.x = 0.1 - 0.16 * e; this.neck.rotation.x = -0.45 * e; this.head.rotation.x = -0.35 * e;
    this.armPose('R', -1 - 1.85 * e, -0.1, -0.5 * (1 - e)); this.armPose('L', -1 - 1.5 * e, 0.3, -0.7 + 0.3 * e);
    this.legPose('L', 0.15 * e, 0.12 + 0.3 * e, 0.8 * e, 0.06); this.legPose('R', 0.05 * e, 0.12, 0.8 * e, -0.06);
    if (this.bat) this.holdBat('R', new THREE.Vector3(0, -0.6 + 0.52 * e, 1));
  }
  umpireOut(t) {
    this.resetJoints();
    this.armPose('R', -2.9, -0.05, 0); this.armPose('L', 0, 0.1, 0);
  }
  umpireSignal(kind, t) {
    this.resetJoints();
    if (kind === 6) { this.armPose('L', -3.0, 0.1, 0); this.armPose('R', -3.0, -0.1, 0); }
    else if (kind === 4) { const w = Math.sin(t * 6) * 0.6; this.armPose('R', -1.5 + w, -0.3, 0); this.armPose('L', 0, 0.1, 0); }
    else if (kind === 'wd') { this.armPose('L', 0, 1.5, 0); this.armPose('R', 0, -1.5, 0); }
    else if (kind === 'nb') { this.armPose('R', 0, -1.5, 0); this.armPose('L', 0, 0.1, 0); }
    else this.idle(t);
  }
  // Ease from the last pose shown into the new one, so nobody snaps between movements. Call once a frame after posing.
  settle(dt) {
    if (!this.posed) return; this.posed = false; const N = this.nodes || (this.nodes = [this.hips, this.chest, this.neck, this.head, this.arms.L.sh, this.arms.L.el, this.arms.L.hand, this.arms.R.sh, this.arms.R.el, this.arms.R.hand, this.legs.L.hp, this.legs.L.kn, this.legs.L.ft, this.legs.R.hp, this.legs.R.kn, this.legs.R.ft, ...(this.bat ? [this.bat] : [])]);
    const R = this.root, first = !this.shown; if (first) { this.shown = new Float32Array(N.length * 7); this.from = new Float32Array(N.length * 7); this.seen = { x: 0, z: 0, y: 0 }; this.fade = 1; this.turn = 0; }
    const S = this.seen, moved = Math.abs(R.position.x - S.x) + Math.abs(R.position.z - S.z) > 1.5;
    if (first || moved) this.fade = 1; // put somewhere new, nothing to ease from
    else if (this.kind !== this.lastKind) { this.from.set(this.shown); this.fade = 0; _c.set(S.x - R.position.x, 0, S.z - R.position.z).applyQuaternion(_qa.copy(R.quaternion).invert()).divide(R.scale); if (_c.length() < 0.08) _c.set(0, 0, 0); this.ox = _c.x; this.oz = _c.z; let d = S.y - R.rotation.y; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; this.turn = d * Math.sign(R.scale.x); }
    this.lastKind = this.kind; S.x = R.position.x; S.z = R.position.z; S.y = R.rotation.y;
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / (EASE[this.kind] || 0.2)); const e = this.fade * this.fade * (3 - 2 * this.fade), F = this.from;
      for (let i = 0, o = 0; i < N.length; i++, o += 7) {
        const n = N[i], p = n.position; if (i === 0 || n === this.bat) { const c = Math.cos(this.turn), s = Math.sin(this.turn), x = F[o] * c + F[o + 2] * s, z = F[o + 2] * c - F[o] * s; const X = x + this.ox, Z = z + this.oz; p.set(X + (p.x - X) * e, F[o + 1] + (p.y - F[o + 1]) * e, Z + (p.z - Z) * e); }
        _qa.set(F[o + 3], F[o + 4], F[o + 5], F[o + 6]); if (i === 0 || n === this.bat) _qa.premultiply(_qy.setFromAxisAngle(_UP, this.turn)); n.quaternion.copy(_qa.slerp(n.quaternion, e));
      }
    }
    const O = this.shown; for (let i = 0, o = 0; i < N.length; i++, o += 7) { const p = N[i].position, q = N[i].quaternion; O[o] = p.x; O[o + 1] = p.y; O[o + 2] = p.z; O[o + 3] = q.x; O[o + 4] = q.y; O[o + 5] = q.z; O[o + 6] = q.w; }
    if (this.fade < 1) S.y = R.rotation.y; else this.turn = 0;
  }
}
for (const k of Object.keys(EASE)) { const f = Human.prototype[k]; Human.prototype[k] = function (...a) { f.apply(this, a); this.kind = k; this.posed = true; }; }
