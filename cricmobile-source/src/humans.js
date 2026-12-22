// Procedural low-poly cricketers with simple IK-driven animation
import * as THREE from 'three';

import { buildBody, buildBat, humanMaterial, Atlas, ARMX, GRIP, HEADY } from './body.js';

const UP = 0.29, LO = 0.28; // arm bone lengths
const THIGH = 0.45, SHIN = 0.45, HIP_Y = 0.98, ANKLE = 0.06;
let batMat = null;
const _m = new THREE.Matrix4(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _q1 = new THREE.Quaternion();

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
    this.hips.rotation.set(0, 0, 0); this.hips.position.set(0, 0.98, 0);
    this.chest.rotation.set(0, 0, 0); this.head.rotation.set(0, 0, 0); this.neck.rotation.set(0, 0, 0);
    for (const s of ['L', 'R']) {
      const a = this.arms[s]; a.sh.rotation.set(0, 0, s === 'L' ? 0.08 : -0.08); a.sh.quaternion.setFromEuler(a.sh.rotation); a.el.rotation.set(0, 0, 0); a.hand.quaternion.identity();
      const l = this.legs[s]; l.hp.rotation.set(0, 0, 0); l.hp.position.x = s === 'L' ? 0.095 : -0.095; l.kn.rotation.set(0, 0, 0); l.ft.rotation.set(0, 0, 0);
    }
  }

  // Two-bone IK: place hand at target (in chest-local coords); elbow bends towards pole
  armIK(side, target) {
    const a = this.arms[side];
    const S = a.sh.position;
    const d = new THREE.Vector3().copy(target).sub(S);
    let len = THREE.MathUtils.clamp(d.length(), 0.08, UP + LO - 0.002);
    d.normalize();
    const cosS = (UP * UP + len * len - LO * LO) / (2 * UP * len);
    const sOff = Math.acos(THREE.MathUtils.clamp(cosS, -1, 1));
    const pole = new THREE.Vector3(side === 'L' ? 0.5 : -0.5, -1, -0.35);
    const n = pole.sub(d.clone().multiplyScalar(pole.dot(d)));
    if (n.lengthSq() < 1e-6) n.set(0, 0, -1);
    n.normalize();
    const u = d.clone().multiplyScalar(Math.cos(sOff)).add(n.clone().multiplyScalar(Math.sin(sOff)));
    const E = S.clone().add(u.clone().multiplyScalar(UP));
    const w = new THREE.Vector3().copy(target).sub(E).normalize();
    const Y = u.clone().negate();
    let Z = w.clone().sub(u.clone().multiplyScalar(w.dot(u)));
    if (Z.lengthSq() < 1e-6) Z = n.clone(); 
    Z.normalize().negate();
    const X = new THREE.Vector3().crossVectors(Y, Z).normalize();
    Z.crossVectors(X, Y).normalize();
    const M = new THREE.Matrix4().makeBasis(X, Y, Z);
    a.sh.quaternion.setFromRotationMatrix(M);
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
    const b = Math.sin(t * 2) * 0.015;
    this.chest.rotation.x = b;
    this.armPose('L', 0.05, 0.1, -0.22); this.armPose('R', 0.05, -0.1, -0.22); this.legPose('L', -0.05, 0.08, -0.03, 0.05); this.legPose('R', -0.05, 0.08, -0.03, -0.05); this.ground();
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
    this.hips.rotation.y = s * 0.12;
    this.chest.rotation.x = 0.18 * speed; this.chest.rotation.y = -s * 0.2;
    this.legPose('L', -s * amp, Math.max(0, -c) * 1.4 * speed + 0.25, 0.2);
    this.legPose('R', s * amp, Math.max(0, c) * 1.4 * speed + 0.25, 0.2);
    this.armPose('L', s * amp * 0.9, 0.1, -1.1); this.armPose('R', -s * amp * 0.9, -0.1, -1.1);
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
  stance(t) {
    this.resetJoints();
    this.hips.position.set(0, 0.9, 0);
    this.hips.rotation.set(0.25, 0, 0);
    this.chest.rotation.set(0.15, 0.25, 0);
    this.head.rotation.set(-0.15, 0.95, 0);
    this.plant('L', 0.2, ANKLE, -0.02, 0.35); this.plant('R', -0.2, ANKLE, -0.02, -0.05);
    const tap = Math.max(0, Math.sin(t * 3)) * 0.04;
    const hp = new THREE.Vector3(0.02, 0.87 + tap, 0.33);
    const dir = new THREE.Vector3(-0.25, -1, 0.12);
    this.gripAt(hp, dir);
  }
  // Grip bat handle at hp (root local) with blade direction dir
  gripAt(hp, dir) {
    this.placeBat(hp, dir); this.root.updateMatrixWorld(true);
    _m.copy(this.chest.matrixWorld).invert(); const top = this.bat.localToWorld(new THREE.Vector3(0, -0.02, 0)).applyMatrix4(_m), low = this.bat.localToWorld(new THREE.Vector3(0, -0.135, 0)).applyMatrix4(_m), blade = low.clone().sub(top).normalize();
    this.gripHand('L', top, blade); this.gripHand('R', low, blade);
  }
  // wrap one glove round the handle at point p, thumb towards the blade (chest space)
  gripHand(side, p, blade) {
    const a = this.arms[side], I = side === 'L' ? -1 : 1; _z.copy(blade);
    _y.copy(a.sh.position).sub(p).normalize().add(_a.set(0, 0.15, -0.55)); _y.addScaledVector(_z, -_y.dot(_z)); if (_y.lengthSq() < 0.01) _y.set(0, 0, -1).addScaledVector(_z, _z.z); _y.normalize(); _x.crossVectors(_y, _z).normalize();
    const Q = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); this.armIK(side, new THREE.Vector3(I * GRIP[0], GRIP[1], 0).applyQuaternion(Q).negate().add(p));
    a.hand.quaternion.copy(_q1.copy(a.sh.quaternion).multiply(a.el.quaternion).invert().multiply(Q));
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
  // p: 0..1 progress through swing, shot: {theta, action, short:boolean, front:boolean}
  swing(p, shot, t) {
    this.resetJoints();
    const th = shot.theta || 0;
    const cx = Math.cos(th), sz = Math.sin(th);
    const front = shot.front;
    // stride
    const stride = THREE.MathUtils.smoothstep(p, 0, 0.45);
    const crouch = 0.9 - (shot.short ? 0 : 0.08 * stride);
    this.hips.position.set((front ? 0.28 : -0.18) * stride, crouch, 0);
    this.hips.rotation.set(0.25 + (front ? 0.15 : 0) * stride, -0.2 * stride * Math.sign(th || 1), 0);
    const lift = Math.sin(Math.min(1, p / 0.45) * Math.PI) * 0.07, late = THREE.MathUtils.smoothstep(p, 0.5, 0.95);
    if (front) { this.plant('L', 0.2 + 0.4 * stride, ANKLE + lift, -0.02 + 0.1 * sz * stride, 0.35 + 0.55 * stride); this.plant('R', -0.2 + 0.06 * late, ANKLE + 0.09 * late, -0.02, 0.5 * late, 0.55 * late); }
    else { this.plant('L', 0.2 - 0.2 * stride, ANKLE + 0.03 * late, -0.02, 0.35 + 0.3 * stride, 0.2 * late); this.plant('R', -0.2 - 0.25 * stride, ANKLE + lift, -0.04, -0.05); }
    this.head.rotation.set(-0.2, 0.95 - 0.3 * stride, 0);
    // keyframes for handle position & bat direction
    const K = [];
    K.push([0, new THREE.Vector3(0.02, 0.87, 0.33), new THREE.Vector3(-0.25, -1, 0.12)]);
    K.push([0.3, new THREE.Vector3(-0.28, 1.28, 0.22), new THREE.Vector3(-0.75, 0.85, -0.2)]);
    if (shot.action === 'defend') {
      K.push([0.62, new THREE.Vector3(0.25 + 0.05 * cx, 0.84, 0.36 + 0.05 * sz), new THREE.Vector3(0.35, -1, 0.05 + 0.2 * sz)]);
      K.push([1, new THREE.Vector3(0.27, 0.86, 0.36), new THREE.Vector3(0.3, -1, 0.05)]);
    } else if (shot.action === 'sweep') {
      // down on the back knee, bat across the line
      const kn = stride; this.hips.position.y = 0.9 - 0.36 * kn;
this.plant('L', 0.2 + 0.42 * kn, ANKLE, 0.06 * kn, 0.35 + 0.8 * kn); this.plant('R', -0.2 - 0.3 * kn, ANKLE + 0.06 * kn, -0.04, 0.9 * kn, 1.1 * kn, new THREE.Vector3(0.6 * kn, -0.7 * kn, 1 - 0.7 * kn));
      const ramp = Math.abs(th) > 2.5, sd = sz >= 0 ? 1 : -1;
      K.push([0.62, new THREE.Vector3(0.38, 0.5, 0.4), ramp ? new THREE.Vector3(0.9, 0.1, 0.35) : new THREE.Vector3(0.45, -0.2, sd)]);
      K.push([1, new THREE.Vector3(0.1, ramp ? 1.0 : 0.75, sd > 0 ? 0.5 : -0.05), ramp ? new THREE.Vector3(-0.4, 0.9, 0.1) : new THREE.Vector3(-0.7, 0.25, sd > 0 ? 0.6 : -0.8)]);
    } else if (shot.short) {
      // pull / cut horizontal bat
      K.push([0.62, new THREE.Vector3(0.18, 1.2, 0.42), new THREE.Vector3(cx * 0.3 + 0.1, -0.15, sz >= 0 ? 1 : -1)]);
      K.push([1, new THREE.Vector3(0.1, 1.45, sz >= 0 ? 0.5 : -0.2), new THREE.Vector3(-0.6, 0.5, sz >= 0 ? -0.8 : -0.9)]);
    } else {
      const loft = shot.action === 'loft';
      K.push([0.62, new THREE.Vector3(0.24 + 0.12 * cx, 0.86, 0.38 + 0.12 * sz), new THREE.Vector3(0.45 * cx, -1, 0.45 * sz)]);
      K.push([1, new THREE.Vector3(0.05 + 0.25 * cx, loft ? 1.62 : 1.48, 0.15 + 0.2 * sz), new THREE.Vector3(-0.7 + 0.2 * cx, 0.7, -0.5 + 0.3 * sz)]);
    }
    let i = 0; while (i < K.length - 2 && p > K[i + 1][0]) i++;
    const a = K[i], b = K[i + 1];
    const f = THREE.MathUtils.clamp((p - a[0]) / (b[0] - a[0]), 0, 1);
    const e = f * f * (3 - 2 * f);
    const hp = a[1].clone().lerp(b[1], e);
    const dir = a[2].clone().lerp(b[2], e);
    this.chest.rotation.set(0.15, 0.25 - (p > 0.3 ? (p - 0.3) * 0.9 : -p * 0.6) * (shot.action === 'defend' ? 0.2 : 1), 0);
    this.gripAt(hp, dir);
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
  catchPose(p) {
    this.resetJoints();
    this.armPose('L', -2.2, 0.25, -0.3); this.armPose('R', -2.2, -0.25, -0.3);
    this.head.rotation.x = -0.4;
  }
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
}
