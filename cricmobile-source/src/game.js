// Ball-by-ball game controller: ties match rules, physics, AI, rendering and input together
import * as THREE from 'three';
import { Human } from './humans.js';
import { lookFor, hash, SKINS } from './looks.js';
import * as P from './physics.js';
import * as R from './rules.js';
import * as AI from './ai.js';
import { isSpin } from './data.js';
import { homeVenue } from './venues.js';
import * as C from './conditions.js';
import { FX } from './fx.js';
import { Recorder, Player } from './replay.js';
import { describe, shotName } from './commentary.js';
import { stepSim } from './modes.js';

const { PITCH, BALL_R } = P;
const AIM_CAM = { pos: new THREE.Vector3(0, 6.6, -29), look: new THREE.Vector3(0, 0, -9), fov: 25 }; // higher and closer while placing the marker
const BOWL_CAM = { pos: new THREE.Vector3(0, 3.6, -30), look: new THREE.Vector3(0, 0.7, -2.2), fov: 27 };
const CLOSE_CAM = { pos: new THREE.Vector3(0, 2.4, -26), look: new THREE.Vector3(0, 0.8, -2), fov: 30 };
const DIVE_FROM = 0.4, DIVE_LEN = 0.2, DIVE_DOWN = 0.9; // when a dive may start and how far it carries (share of a run), then seconds to get up
const SWING_T = 0.13; // time from swipe to bat arriving
const TIMING_MUL = { easy: 1.5, normal: 0.94, hard: 0.8, legend: 0.68 };
const AI_BOWL_ERR = { easy: 0.65, normal: 0.38, hard: 0.22, legend: 0.12 };
const METER_SPEED = { easy: 0.75, normal: 1.0, hard: 1.25, legend: 1.5 };


export class Game {
  constructor(ctx) {
    Object.assign(this, ctx); // renderer, scene, camera, stadium, audio, ui, settings, getTeams, save
    this.humans = new Map();
    this.time = 0;
    this.phase = 'idle';
    this.camPos = BOWL_CAM.pos.clone(); this.camLook = BOWL_CAM.look.clone(); this.camFov = BOWL_CAM.fov;
    this.camMode = 'bowl';
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 12), new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.35 }));
    this.ballMesh.castShadow = true; this.scene.add(this.ballMesh); this.ballMesh.visible = false;
    const shTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(0,0,0,0.55)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    this.ballShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }));
    this.ballShadow.rotation.x = -Math.PI / 2; this.scene.add(this.ballShadow); this.ballShadow.visible = false;
    // trail
    this.trailN = 24; this.trailPts = new Float32Array(this.trailN * 3);
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(this.trailPts, 3));
    const tc = new Float32Array(this.trailN * 3); for (let i = 0; i < this.trailN; i++) { const a = 1 - i / this.trailN; tc.set([a, a, a], i * 3); }
    tg.setAttribute('color', new THREE.BufferAttribute(tc, 3));
    this.trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.trail.frustumCulled = false; this.scene.add(this.trail); this.trail.visible = false;
    // pitch target marker (bowling) & pitch marker (batting assist)
    this.target = this.makeMarker('#ffd23f', 0.26); this.target.scale.z = 1.5; this.scene.add(this.target); this.target.visible = false;
    this.pitchMark = this.makeMarker('#ffffff', 0.14); this.scene.add(this.pitchMark); this.pitchMark.visible = false;
    this.zones = this.makeZones(); this.scene.add(this.zones); this.zones.visible = false;
    this.umpires = [this.makeUmpire(), this.makeUmpire()];
    this.umpires.forEach(u => { u.root.visible = false; this.scene.add(u.root); });
    this.speedMul = 1;
    this.fx = new FX(this.scene); this.rec = new Recorder(); this.clips = [];
    this.stadium.onBreak = (end, x, speed) => { this.rec.event({ k: 'stumps', end, x, speed }); if (this.stadium.led) this.fx.bails(end ? -PITCH : 0); };
  }

  // the chosen field is kept between matches, one for pace and one for spin
  get fieldPreset() { return (this.settings.fields || {})[this.spin ? 'spin' : 'pace'] || 'Balanced'; }
  set fieldPreset(k) { (this.settings.fields = this.settings.fields || {})[this.spin ? 'spin' : 'pace'] = k; this.saveSettings(); }

  // where this bowler's last six balls pitched: white dot ball, blue runs, orange boundary, red wicket
  showLanded(on) {
    const L = on ? (this.landed || {})[this.bowler.id] || [] : [];
    if (!this.landMarks) this.landMarks = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.09, 14), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -16 })); m.rotation.x = -Math.PI / 2; m.scale.y = 1.6; m.position.y = 0.018; this.scene.add(m); return m; });
    this.landMarks.forEach((m, i) => { const b = L[i]; m.visible = !!b; if (b) { m.position.x = b.x; m.position.z = b.z; m.material.color.set(b.col); m.material.opacity = 0.65 + 0.35 * (i + 1) / L.length; } });
  }

  makeMarker(col, r) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.7, r, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -16, }) /* must out-pull the pitch polygonOffset in scene.js */);
    ring.rotation.x = -Math.PI / 2; g.add(ring);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(r * 0.25, 16), ring.material); dot.rotation.x = -Math.PI / 2; g.add(dot);
    g.position.y = 0.02; g.renderOrder = 5;
    return g;
  }
  makeZones() {
    const g = new THREE.Group();
    const zones = [[0, 1.6, '#e8590c'], [1.6, 4, '#2f9e44'], [4, 7.5, '#1971c2'], [7.5, 12, '#c2255c']];
    for (const [a, b, c] of zones) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.05, b - a), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -16 }));
      m.rotation.x = -Math.PI / 2; m.position.set(0, 0.015, -(a + b) / 2); g.add(m);
    }
    return g;
  }
  makeUmpire() {
    const h = new Human({ shirt: '#f2f2f0', pants: '#1d1f24', skin: SKINS[this.umpires ? 1 : 2], hair: '#5a5550', hs: 1, seed: 11, build: 1.05, cm: 181, umpire: true, head: 'hat', capColor: '#f2f2f0', trim: '#1d1f24', shoes: '#15161a', longSleeve: true });
    return h;
  }

  // ---------- setup ----------
  teamOf(pid) { return pid.split('_')[0]; }
  player(pid) { return R.findPlayer(this.getTeams(), pid); }
  kitFor(pid, role) {
    const teams = this.getTeams(); const t = teams[this.teamOf(pid)]; const p = this.player(pid);
    const test = this.m && this.m.format === 'TEST';
    const shirt = test ? '#f4f3ee' : t.kit[0], pants = test ? '#efeee6' : t.kit[2], trim = t.kit[1];
    return { shirt, pants, trim, capColor: t.cap, ...lookFor(p, t.id) };
  }
  getHuman(pid, role) {
    const key = pid + ':' + role;
    const was = this.humans.get(key); if (was) { this.humans.delete(key); this.humans.set(key, was); return was; } // most recently used last
    const k = this.kitFor(pid, role); const p = this.player(pid); const t = this.getTeams()[this.teamOf(pid)];
    const test = this.m && this.m.format === 'TEST';
    const club = t.div != null, o = { ...k, num: p.num, name: (p.name.split(' ').slice(-1)[0] || '').toUpperCase(), team: (club ? t.name.split(' ').pop() : t.name).toUpperCase(), seedTeam: hash(t.id) };
    if (role === 'bat') Object.assign(o, { head: 'helmet', pads: true, gloves: true, bat: true });
    else if (role === 'keep') Object.assign(o, { head: 'helmet', pads: true, gloves: true, keeper: true });
    else { const r = o.seed % 10; Object.assign(o, { head: role === 'bowl' && o.hs !== 5 ? 'bare' : r < 7 || test ? (test && r > 6 ? 'hat' : 'cap') : 'bare', baggy: test, shades: role === 'field' && r % 4 === 1 && !this.stadium.night, far: role === 'field' }); }
    const h = new Human(o);
    h.pid = pid; h.role = role;
    this.humans.set(key, h);
    return h;
  }
  // players nobody has needed for a while are let go, so a long innings does not fill the phone's memory
  trimHumans() {
    if (this.humans.size <= 22) return;
    for (const [k, h] of this.humans) { if (this.humans.size <= 18) break; if (h.root.parent) continue; h.dispose(); this.humans.delete(k); }
  }
  clearHumans() {
    for (const h of this.humans.values()) { this.scene.remove(h.root); h.dispose(); }
    this.humans.clear();
  }

  // ---------- match control ----------
  startMatch(m) {
    this.pending = null; this.replay = null; this.cut = null; this.paused = false;
    this.landed = {};
    this.paceSeen = null;
    this.m = m; this.practice = null;
    this.clearHumans();
    const teams = this.getTeams();
    R.migrate(m); this.clips = []; this._light = null; this.applyConditions();
    if (m.format === 'TEST') m.lastDay = C.dayOf(m);
    this.stadium.setVenue(m.venue || homeVenue(m.teamIds[0], teams[m.teamIds[0]]));
    this.stadium.colourCrowd(teams[m.teamIds[0]].kit[0], teams[m.teamIds[1]].kit[0]);
    this.ballMesh.material.color.set(m.format === 'TEST' ? '#a3121e' : '#f6f6f6');
    this.ui.showHUD(true);
    this.nextBall();
  }
  applyConditions() {
    const m = this.m, key = [C.lightFor(m), m.weather, m.format].join();
    if (this._light !== key) { this._light = key; this.stadium.setMode(C.lightFor(m), R.FORMATS[m.format].ball, m.weather); }
    this.stadium.paintPitch(m.pitch, m.format === 'TEST' ? (C.dayOf(m) - 1) / 4 : 0);
  }
  startPractice(cfg) {
    this.pending = null; this.replay = null; this.cut = null; this.paused = false;
    // cfg: { mode:'bat'|'bowl', batter, bowler, format }
    const teams = this.getTeams();
    const fake = R.newMatch({ format: cfg.format || 'T20', overs: 999, teamA: this.teamOf(cfg.batter), teamB: this.teamOf(cfg.bowler), xiA: [cfg.batter, ...teams[this.teamOf(cfg.batter)].players.filter(p => p.id !== cfg.batter).slice(0, 10).map(p => p.id)], xiB: [cfg.bowler, ...teams[this.teamOf(cfg.bowler)].players.filter(p => p.id !== cfg.bowler).slice(0, 10).map(p => p.id)], keeperA: null, keeperB: null, userTeam: cfg.mode === 'bat' ? 0 : 1, pitch: cfg.pitch, weather: cfg.weather, time: this.settings.time === 'daynight' ? 'dusk' : this.settings.time }, teams);
    const kb = teams[this.teamOf(cfg.bowler)].players.find(p => p.role === 'WK' && fake.xi[1].includes(p.id));
    fake.keeper[1] = kb ? kb.id : fake.xi[1][fake.xi[1].length - 1];
    if (fake.keeper[1] === cfg.bowler) fake.keeper[1] = fake.xi[1][1];
    R.startInnings(fake, 0);
    R.setBowler(fake, cfg.bowler);
    this.m = fake;
    this.landed = {}; this.practice = { ...cfg, runs: 0, balls: 0, outs: 0, f4: 0, s6: 0, log: [] };
    this.clearHumans(); this.stadium.setVenue(cfg.venue || homeVenue(this.teamOf(cfg.batter), teams[this.teamOf(cfg.batter)]));
    this._light = null; this.applyConditions();
    this.ballMesh.material.color.set('#f6f6f6');
    this.ui.showHUD(true);
    this.nextBall();
  }
  stop() { this.settle(); this.pending = null; this.ballMesh.scale.setScalar(1); if (this.bowler) this.showLanded(false); this.endReview(); this.replay = null; this.cut = null; this.ui.liveUI(null); this.paused = false; this.phase = 'idle'; this.m = null; this.practice = null; this.clearHumans(); this.ballMesh.visible = false; this.ballShadow.visible = false; this.trail.visible = false; this.target.visible = false; this.zones.visible = false; this.umpires.forEach(u => { u.root.visible = false; }); this.ui.hideControls(); }

  userRole() {
    const inn = R.curInn(this.m), f = this.m.focus;
    if (f && !this.practice) return inn.striker === f ? 'bat' : inn.curBowler === f ? 'bowl' : 'none';
    if (this.m.userTeam === inn.bat) return 'bat';
    if (this.m.userTeam === inn.bowl) return 'bowl';
    return 'none';
  }

  // The one pending 'then carry on' step. It runs on game time, so pausing holds it, and leaving or simulating drops it.
  after(sec, fn) { this.pending = { t: sec, fn }; }

  nextBall() {
    const m = this.m; if (!m) return; this.pending = null;
    const inn = R.curInn(m);
    this.ui.updateHUD(m, this.practice);
    if (!this.practice) {
      if (m.result) { this.phase = 'idle'; this.ui.matchOver(m); return; }
      if (inn.done) { this.phase = 'idle'; this.handleInningsEnd(); return; }
      this.applyConditions();
      if (!inn.curBowler) {
        if (m.format === 'TEST' && C.dayOf(m) > (m.lastDay || 1)) { m.lastDay = C.dayOf(m); this.phase = 'idle'; this.ui.dayBreak(m, () => this.nextBall()); return; }
        if ((m.focus || m.userTeam !== inn.bat) && R.aiShouldDeclare(m)) { R.declare(m); this.save(); this.phase = 'idle'; this.ui.toast(`${this.getTeams()[m.teamIds[inn.bat]].name} declare at ${R.score(inn.runs, inn.wkts)}`, 2600); this.after(1.4, () => this.nextBall()); return; }
      }
      if (m.focus && this.userRole() === 'none') { this.skipToFocus(); return; }
      if (!inn.curBowler) {
        this.phase = 'idle';
        if (this.userRole() === 'bowl') {
          this.ui.pickBowler(m, (pid) => { R.setBowler(m, pid); this.save(); this.nextBall(); });
        } else {
          R.setBowler(m, R.aiPickBowler(m, this.getTeams()));
          this.ui.overBreak(m, () => this.nextBall());
        }
        return;
      }
    } else if (!inn.curBowler) R.setBowler(m, this.practice.bowler);
    this.setupBall();
  }

  // Career mode: play on quickly until our player is on strike or has the ball
  skipToFocus() {
    const m = this.m, inn = R.curInn(m), teams = this.getTeams(); const from = inn.balls;
    let guard = 0;
    while (!inn.done && guard++ < 6000) {
      if (!inn.curBowler) R.setBowler(m, R.aiPickBowler(m, teams));
      if (this.userRole() !== 'none') break;
      stepSim(m, teams);
      if (m.format === 'TEST' && C.dayOf(m) > (m.lastDay || 1)) m.lastDay = C.dayOf(m);
    }
    this.save(); this.clearHumans(); this.ui.updateHUD(m);
    if (inn.balls - from > 1 && !inn.done) this.ui.toast(`${this.userRole() === 'bowl' ? 'You have the ball' : 'You are on strike'} · ${R.score(inn.runs, inn.wkts)} (${R.oversStr(inn.balls)})`, 2000);
    this.phase = 'idle'; this.after(inn.balls - from > 1 ? 0.7 : 0.05, () => this.nextBall());
  }

  handleInningsEnd() {
    const m = this.m;
    const nx = R.nextInnings(m);
    if (nx === null) { if (m.result) this.ui.matchOver(m); return; }
    if (typeof nx === 'object' && nx.followOnOption) {
      const leader = nx.leader;
      const decide = (enforce) => {
        m.followOn = enforce;
        R.startInnings(m, enforce ? 1 - leader : leader);
        this.clearHumans(); this.save();
        this.ui.inningsBreak(m, () => this.nextBall());
      };
      if (m.userTeam === leader && !m.focus) this.ui.followOn(m, decide);
      else decide(Math.random() < 0.7);
      return;
    }
    R.startInnings(m, nx);
    this.clearHumans(); this.save();
    this.ui.inningsBreak(m, () => this.nextBall());
  }

  // ---------- per ball ----------
  setupBall() {
    const m = this.m, inn = R.curInn(m);
    const teams = this.getTeams();
    this.stadium.resetStumps();
    this.ball = null; this.hit = null; this.field = null; this.runPlan = null; this.shot = null; this.outcome = null;
    this.mr = null; this.qte = null; this.rv = null; this.reviewed = false; this.lastShot = null; this.dropped = false; this.leftAlone = false; this.ui.liveUI(null); this.ui.runPanel(null); this.endReview();
    this.signal = null; this.boundaryDone = this.stumpsBroken = this.throwCaught = this.playedOn = this.missDone = false; this.batAnim = null; this.judged = null; this.hold = 0; this.fall = null; this.padded = false; this.impact = null; this.held = false; this.missed = false; this.slide = null;
    this.swipe = null; this.meter = null; this.events = []; this.resolved = false; this.speedMul = 1;
    this.ballMesh.visible = false; this.ballShadow.visible = false; this.trail.visible = false; this.pitchMark.visible = false;
    this.striker = this.player(inn.striker); this.nonStriker = this.player(inn.nonStriker); this.bowler = this.player(inn.curBowler);
    this.s = this.striker.bat === 'L' ? -1 : 1;
    const spin = isSpin(this.bowler.style);
    this.spin = spin;
    // remove all humans then add needed
    for (const h of this.humans.values()) this.scene.remove(h.root);
    // batters
    this.hStriker = this.getHuman(this.striker.id, 'bat');
    this.hNon = this.getHuman(this.nonStriker.id, 'bat');
    this.hStriker.setMirror(this.s < 0); this.hNon.setMirror(this.nonStriker.bat === 'L');
    this.scene.add(this.hStriker.root, this.hNon.root);
    this.hStriker.root.position.set(-this.s * 0.42, 0, -1.02); this.hStriker.shuffle = 0;
    this.hStriker.root.rotation.set(0, this.s > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
    // bowler
    this.hBowler = this.getHuman(this.bowler.id, 'bowl');
    this.hBowler.setMirror(this.bowler.bowlHand === 'L');
    this.scene.add(this.hBowler.root);
    this.isRound = this.userRole() === 'bowl' ? !!this.plan().round : this.aiRound();
    this.releaseSide = (this.bowler.bowlHand === 'L' ? 1 : -1) * (this.isRound ? -1 : 1);
    const kmh = { RF: 1, LF: 1, RFM: 0.85, LFM: 0.85, RM: 0.65, LM: 0.65 }[this.bowler.style] || 0.3;
    this.runLen = spin ? 6 : 8 + kmh * 14;
    this.runTime = spin ? 1.5 : 1.2 + kmh * 1.5;
    this.strideTime = 0.55;
    this.hBowler.root.position.set(this.releaseSide * 0.9, 0, -PITCH + P.CREASE - 0.6 - this.runLen);
    this.hBowler.root.rotation.set(0, 0, 0);
    this.hNon.root.position.set(-this.releaseSide * 2.3, 0, -PITCH + 0.6);
    this.hNon.root.rotation.set(0, 0, 0);
    // keeper
    const kid = m.keeper[inn.bowl] || m.xi[inn.bowl].find(p => p !== this.bowler.id);
    this.keeperId = kid;
    this.hKeeper = this.getHuman(kid, 'keep'); this.scene.add(this.hKeeper.root);
    const standUp = spin || (P.planDelivery({ style: this.bowler.style, bowlSkill: this.bowler.bowlSkill, bowlHand: 'R', type: 'stock', target: { u: 0, len: 6 }, offSign: 1 }).kmh < 118);
    this.keeperZ = standUp ? 0.9 : (kmh > 0.9 ? 17 : 14);
    this.hKeeper.root.position.set(0.3 * this.s, 0, this.keeperZ); this.hKeeper.root.rotation.set(0, Math.PI, 0);
    // fielders
    const others = m.xi[inn.bowl].filter(p => p !== this.bowler.id && p !== kid);
    const limit = C.fieldLimit(m); this.fieldLim = limit;
    const mine = this.userRole() === 'bowl'; const cf = mine && /^Custom/.test(this.fieldPreset) ? (this.settings.customFields || {})[this.fieldPreset] : null;
    const over = cf ? P.countOutside(cf.map(([u, z]) => ({ x: u, z }))) - limit.max : 0, note = over > 0 ? [this.fieldPreset, limit.key, m.cur].join() : '';
    if (note && note !== this._fieldNote) this.ui.toast(`${limit.name}: ${over} of your deep fielders brought inside the ring`, 2600);
    this._fieldNote = note;
    const preset = mine ? (/^Custom/.test(this.fieldPreset) ? 'Balanced' : this.fieldPreset) : this.aiField(inn);
    const pos = P.fieldPositions(m.format, spin, limit, this.s, preset, cf, this.keeperZ);
    // assign best fielders to catching positions
    const sorted = others.map(id => this.player(id)).sort((a, b) => b.field - a.field);
    this.fielders = [];
    pos.forEach((fp, i) => {
      const p = sorted[i]; if (!p) return;
      const h = this.getHuman(p.id, 'field'); h.setMirror(false);
      this.scene.add(h.root);
      h.root.position.set(fp.x, 0, fp.z);
      h.root.lookAt(0, 0, -3);
      this.fielders.push({ h, p, home: new THREE.Vector3(fp.x, 0, fp.z), name: fp.name });
    });
    // umpires
    for (const u of this.umpires) { u.root.visible = true; if (!u.root.parent) this.scene.add(u.root); }
    this.umpires[0].root.position.set(-this.releaseSide * 1.25, 0, -PITCH - 2.2); this.umpires[0].root.rotation.set(0, 0, 0);
    this.umpires[1].root.position.set(-this.s * 24, 0, -1.2); this.umpires[1].root.lookAt(0, 0, -1.2);
    this.trimHumans(); this.setCam('bowl', true);
    // scoreboard screen
    const tn = teams[m.teamIds[inn.bat]].short;
    if (!this.practice) this.stadium.drawBoard({ l1: tn + (inn.target ? `  need ${Math.max(0, inn.target - inn.runs)}` : ''), l2: R.score(inn.runs, inn.wkts), l3: `${R.oversStr(inn.balls)} overs` });
    else this.stadium.drawBoard({ l1: 'NETS', l2: R.score(this.practice.runs, this.practice.outs), l3: `${this.practice.balls} balls` });

    this.t0 = this.time;
    const role = this.userRole(); this.showLanded(role === 'bowl');
    if (role === 'bowl') {
      this.phase = 'aim';
      this.updateTargetMarker();
      this.target.visible = true;
      this.camPos.copy(AIM_CAM.pos); this.camLook.copy(AIM_CAM.look); this.camFov = AIM_CAM.fov;
      this.ui.showBowlControls(this);
    } else {
      this.phase = 'wait';
      this.waitUntil = this.time + 0.9;
      this.aiDel = AI.aiDelivery(m, this.bowler, this.striker, inn.balls);
      this.ui.showBatControls(this);
    }
    // length bands: always when bowling, and when batting with the pitch marker setting on
    this.zones.visible = role === 'bowl' || (role === 'bat' && this.settings.pitchMarker !== false);
    this.animateIdle();
  }

  aiField(inn) {
    // spread the field when the batters are flogging it
    if (this.m.format === 'TEST' && inn.partnership.balls >= 12 && inn.partnership.runs / inn.partnership.balls > 0.8) return 'Defensive';
    if (this.m.format === 'TEST') return inn.balls < 150 || inn.wkts >= 7 ? 'Attacking' : R.curInn(this.m).target && inn.target - inn.runs < 60 ? 'Defensive' : 'Balanced';
    const sp = inn.partnership; return sp.balls > 36 && sp.runs / sp.balls > 1.6 ? 'Defensive' : inn.wkts >= 8 || (sp.balls < 5 && inn.wkts > 2) ? 'Attacking' : 'Balanced';
  }
  aiRound() { const inn = R.curInn(this.m); return !this.practice && (this.bowler.bowlHand === 'R') === (this.striker.bat === 'L') && inn.overs.length % 4 === 3; }
  shotRecorder() {
    const L = [[`${this.striker.id}:bat`, this.hStriker], [`${this.nonStriker.id}:bat`, this.hNon], [`${this.bowler.id}:bowl`, this.hBowler], [`${this.keeperId}:keep`, this.hKeeper], ...this.fielders.map(f => [`${f.p.id}:field`, f.h]), ['u0', this.umpires[0]], ['u1', this.umpires[1]]];
    this.rec.start(L.map(([key, h]) => ({ key, h }))); this.rec.mark('side', this.s);
  }

  // Each bowler keeps their own marker, side of the wicket, ball and speed for the whole match (saved with it)
  plan() {
    const all = this.m.plans || (this.m.plans = {}), id = this.bowler.id;
    return all[id] || (all[id] = { u: 0.15, len: this.spin ? 4.6 : 6.2, round: false, type: 'stock', speed: 'normal' });
  }
  updateTargetMarker() { const a = this.plan(); this.target.position.set(a.u * this.s, 0.02, -a.len); }
  // Drag anywhere: the marker moves with the finger instead of jumping under it. fx, fy = share of the screen width moved.
  dragAim(fx, fy) {
    const a = this.plan();
    a.u = P.clamp(a.u - fx * 3.4 * this.s, -1.6, 1.6); a.len = P.clamp(a.len + fy * 11, 0.1, 12.5);
    this.updateTargetMarker(); this.ui.aimLabel(this.aimText());
  }
  aimText() {
    const { u, len } = this.plan();
    return (len < 1.6 ? 'Yorker' : len < 4 ? 'Full' : len < 7.5 ? 'Good length' : len < 9.5 ? 'Short' : 'Bouncer') + ' · ' + (u > 0.75 ? 'wide of off' : u > 0.14 ? 'outside off' : u > -0.14 ? 'at the stumps' : 'down leg');
  }
  // Batters settle to a bowler's recent pace, so a change of speed upsets their timing and loses its bite if overused
  paceSurprise(kmh) {
    const all = this.paceSeen || (this.paceSeen = {}), id = this.bowler.id, was = all[id]; all[id] = was ? was * 0.65 + kmh * 0.35 : kmh;
    return was ? P.clamp((Math.abs(kmh / was - 1) - 0.04) * 0.75, 0, 0.1) : 0;
  }

  // user pressed BOWL
  startRunUp() {
    if (this.phase !== 'aim') return;
    this.phase = 'runup'; this.t0 = this.time; this.showLanded(false);
    this.target.visible = true;
    this.meter = { v: 0, dir: 1, locked: null, speed: METER_SPEED[this.diffBowl()] || 1 };
    this.ui.showMeter(true);
  }
  lockMeter() {
    if (!this.meter || this.meter.locked != null) return;
    this.meter.locked = this.meter.v;
    this.ui.meterLocked(this.meter.v);
    this.audio.click();
  }

  // ----- input: batting swipe -----
  onSwipe(dx, dy) {
    if (this.userRole() !== 'bat') return;
    if (this.phase !== 'flight' || this.swipe || this.resolved) return; // nothing to hit until the ball is out of the hand
    const len = Math.hypot(dx, dy); if (len < 1) return;
    // world direction follows the screen: right => -x, up (dy<0) => +z (up the screen, behind the batter), down => towards the bowler
    const wx = -dx / len, wz = -dy / len;
    const theta = Math.atan2(wx * this.s, -wz);
    const action = this.ui.shotMode || 'drive';
    this.swipe = { t: this.time - this.tRelease, theta, action, real: this.time };
    // the shot is settled now, so the bat can be seen to do what the scorebook will say
    const b = this.ball, c = b.sim.cross.contact, shot = { theta, action, front: b.front, short: b.short }; let at = this.time + SWING_T, miss = null;
    if (c && b.t <= c.t) {
      const w = this.timingWindow(), dtE = this.swipe.t + SWING_T - c.t;
      if (dtE >= -4.5 * w) { this.judged = this.judge({ dtE, w }); if (this.judged.res.kind !== 'miss') at = this.time + Math.max(0.06, c.t - b.t); }
      miss = !this.judged || this.judged.res.kind === 'miss';
    } else miss = true;
    this.startStroke(shot, at, miss);
  }

  // ---------- main update ----------
  update(dt) {
    this.time += dt;
    if (this.pending && (this.pending.t -= dt) <= 0) { const fn = this.pending.fn; this.pending = null; fn(); }
    const m = this.m; if (!m || this.phase === 'idle') { this.stadium.update(this.time, dt); return; }
    const sdt = dt * this.speedMul;
    const t = this.time;
    switch (this.phase) {
      case 'aim': this.animateIdle(); break;
      case 'wait': this.animateIdle(); if (t > this.waitUntil) { this.phase = 'runup'; this.t0 = t; } break;
      case 'runup': this.updateRunUp(); break;
      case 'flight': this.updateFlight(sdt); break;
      case 'live': this.updateLive(sdt); break;
      case 'dead': this.updateDead(sdt); break;
      case 'review': this.updateReview(dt); break;
      case 'replay': this.updateReplay(dt); return;
      case 'cut': this.updateCut(dt); this.settlePoses(dt); this.stadium.update(t, dt); return;
    }
    this.settlePoses(sdt);
    if ((this.phase === 'flight' || this.phase === 'live' || this.phase === 'dead') && this.ballMesh.visible) this.rec.tick(sdt, this.ballMesh.position);
    this.updateMeter(dt);
    this.ui.miniField(this);
    this.updateCamera(dt);
    this.stadium.update(t, dt);
  }

  settlePoses(dt) { for (const h of this.humans.values()) if (h.root.parent) h.settle(dt); for (const u of this.umpires) if (u.root.parent) u.settle(dt); }
  animateIdle() {
    const t = this.time;
    if (this.hStriker) this.hStriker.stance(t);
    if (this.hNon) this.hNon.idle(t);
    if (this.hKeeper) this.hKeeper.keeperCrouch(t, 0.3);
    if (this.hBowler && this.phase !== 'runup') this.hBowler.idle(t);
    for (const f of this.fielders || []) f.h.idle(t + f.home.x);
    this.umpires.forEach(u => u.idle(t));
  }

  updateMeter(dt) {
    const mt = this.meter; if (!mt) return;
    if (mt.locked == null) {
      mt.v += mt.dir * dt * 1.25 * mt.speed;
      if (mt.v > 1) { mt.v = 1; mt.dir = -1; } if (mt.v < 0) { mt.v = 0; mt.dir = 1; }
    }
    this.ui.updateMeter(mt.locked != null ? mt.locked : mt.v);
  }

  updateRunUp() {
    const t = this.time - this.t0;
    const hb = this.hBowler;
    const startZ = -PITCH + P.CREASE - 0.6 - this.runLen;
    const endZ = -PITCH + P.CREASE - 0.6;
    if (t < this.runTime) {
      const f = t / this.runTime;
      const e = f * (0.6 + 0.4 * f); // accelerate
      hb.root.position.z = startZ + (endZ - startZ) * e;
      hb.root.position.x = this.releaseSide * (0.9 - 0.35 * f);
      hb.run(t * (this.spin ? 9 : 12), this.spin ? 0.6 : 1);
      // fielders walk in during last part
      for (const fl of this.fielders) { fl.h.crouch(this.time, 0.25 + 0.2 * f); const dir = fl.home.clone().negate().setY(0).normalize(); fl.h.root.position.copy(fl.home).addScaledVector(dir, f * 1.5); }
      this.hKeeper.keeperCrouch(this.time, 0.6 + 0.4 * f);
      this.hStriker.stance(this.time);
      this.hNon.idle(this.time);
    } else {
      const p = (t - this.runTime) / this.strideTime;
      hb.root.position.z = endZ + Math.min(p, 1) * 0.6;
      hb.bowlAction(Math.min(p, 1), this.spin);
      this.hStriker.stance(this.time, THREE.MathUtils.smoothstep(p, 0.1, 0.62));
      if (p >= 0.62 && !this.ball) this.release();
      // non-striker backs up
      this.hNon.root.position.z = -PITCH + 0.4 + Math.max(0, p - 0.4) * 1.2;
    }
    if (this.ball) this.phase = 'flight';
  }

  release() {
    const m = this.m, inn = R.curInn(m);
    const role = this.userRole();
    let type, speed, target, err, pace = 1, noBall = false;
    if (role === 'bowl') {
      const a = this.plan(); type = a.type; speed = a.speed; target = { u: a.u, len: a.len };
      const v = this.meter && this.meter.locked != null ? this.meter.locked : (0.5 + (Math.random() < 0.5 ? -1 : 1) * 0.45);
      err = Math.min(1, Math.abs(v - 0.5) / 0.45);
      if (this.meter && this.meter.locked == null) err = Math.max(err, 0.8);
      noBall = v > 0.955;
      pace = 1 - err * 0.25;
      this.ui.showMeter(false);
      this.meter = null;
      this.ui.timing(err < 0.12 ? 'PERFECT DELIVERY' : err < 0.4 ? 'GOOD' : err < 0.75 ? 'LOOSE' : 'WAYWARD', err < 0.12 ? 'good' : err < 0.4 ? 'ok' : 'bad');
    } else {
      type = this.aiDel.type; speed = this.aiDel.speed; target = this.aiDel.target;
      err = AI_BOWL_ERR[this.diffBat()] ?? 0.35;
      if (role !== 'bat') err = 0.35;
      noBall = Math.random() < 0.006;
    }
    const ballAge = inn.balls / 6 % 80;
    const pl = P.planDelivery({ style: this.bowler.style, bowlSkill: this.bowler.bowlSkill, bowlHand: this.bowler.bowlHand, type, speed, target, offSign: this.s, err, pace, ballAge, round: this.isRound, mods: C.matchMods(m), stamina: C.stamina(m, this.bowler.id, this.bowler.style) });
    this.shotRecorder();
    // release from bowler's hand position
    const hp = new THREE.Vector3(); this.hBowler.root.updateMatrixWorld(true); this.hBowler.handWorld('R', hp);
    const sim = P.simulateDelivery(pl, this.keeperZ);
    this.ball = { pl, sim, noBall, t: 0, front: pl.len < 4.8 || pl.fullToss, short: !pl.fullToss && pl.len > 7.8 };
    this.tRelease = this.time;
    this.ballMesh.visible = true; this.ballShadow.visible = true;
    this.trailIdx = 0; this.trailPts.fill(0); this.trail.visible = this.settings.trail !== false;
    this.ui.speed(pl.kmh, pl.spin ? null : null);
    // AI batter decides
    if (role !== 'bat') {
      const c = sim.cross.contact;
      if (c) {
        const info = { ...this.ballInfo(pl, sim), surprise: this.paceSurprise(pl.kmh), field: this.fielders.map(f => Math.atan2(f.home.x * this.s, -f.home.z)) };
        this.aiShot = AI.aiShot(m, this.striker, this.bowler, info, this.diffBowl());
      } else this.aiShot = { action: 'leave' };
    } else this.aiShot = null;
    // pitch marker assist for user batting
    if (role === 'bat' && this.settings.pitchMarker && sim.bounce) {
      this.pitchMark.position.set(sim.bounce.x, 0.02, sim.bounce.z); this.pitchMark.visible = true;
      this.pitchMarkUntil = this.time + sim.bounce.t + 0.25;
    }
    if (role === 'bowl') this.target.visible = true;
  }

  ballInfo(pl, sim) {
    const c = sim.cross.contact; const s = this.s;
    const swingDisp = 0.5 * pl.swing * Math.pow((sim.bounce ? sim.bounce.t : 0.5), 2) * s;
    const st = sim.cross.stumps;
    return { u: c.x * s, y: c.y, len: pl.len, fullToss: pl.fullToss || !c.bounced, kmh: pl.kmh, spin: pl.spin, swingDisp, turnDisp: pl.dev * 0.12, uStumps: st ? st.x * s : 1 };
  }

  ballPosAt(t) { return P.sampleAt(this.ball.sim.samples, t); }

  updateFlight(dt) {
    const b = this.ball, sim = b.sim, c = sim.cross.contact, going = this.judged && this.judged.res.kind !== 'miss' && !this.resolved;
    b.t += dt; if (going && b.t > c.t) b.t = c.t; // the bat is on its way: the ball waits for it for a frame or two at most
    const p = this.ballPosAt(b.t);
    this.placeBall(p);
    // bowler follow through
    const ft = (this.time - this.t0 - this.runTime) / this.strideTime;
    if (ft < 1) this.hBowler.bowlAction(Math.min(1, ft), this.spin);
    else {
      // follow through, peeling away to the side so the view of the batter is clear
      const k = Math.min(1, (ft - 1) * 0.5);
      this.hBowler.run(this.time * 10, 0.7 * (1 - k));
      this.hBowler.root.position.z += dt * 4.5 * (1 - k);
      this.hBowler.root.position.x += dt * this.releaseSide * 3.2 * (1 - k * 0.5);
      this.hBowler.root.rotation.y = this.releaseSide * 0.6 * k;
    }
    if (this.pitchMark.visible && this.time > this.pitchMarkUntil) this.pitchMark.visible = false;
    if (sim.bounce && !b.bounced && b.t >= sim.bounce.t) { b.bounced = true; this.audio.bounce(); this.fx.dust(sim.bounce.x, sim.bounce.z, 8, this.m.pitch === 'green' ? '#a8b878' : '#dcc794'); if (this.userRole() === 'bowl') this.target.visible = false; }
    // fielders crouch
    for (const fl of this.fielders) fl.h.crouch(this.time, 0.45);
    this.keepUp(b, sim);
    // batter
    const role = this.userRole();
    if (!this.batAnim) this.readLine(); else if (this.slide) this.readLine();
    if (role !== 'bat' && this.aiShot && !this.batAnim && c && b.t >= c.t - 0.27) {
      const a = this.aiShot, at = this.time + c.t - b.t;
      if (a.action === 'leave') this.startStroke({ leave: true }, at, true);
      else { this.judged = this.judge({ ai: true }); this.startStroke({ theta: a.theta, action: a.action, front: b.front, short: b.short }, at, this.judged.res.kind === 'miss'); }
    }
    // no shot offered: pad up or let it go
    if (role === 'bat' && !this.batAnim && c && b.t >= c.t - 0.12) this.startStroke({ leave: true }, this.time + c.t - b.t, true);
    // contact, on the frame bat and ball are together
    if (!this.resolved && c && b.t >= c.t) {
      if (going) {
        if (this.time >= this.batAnim.at - 1e-4) {
          this.batAnim.at = this.time; this.animateBatter(); this.placeBall(c); this.applyContact(this.judged, c); if (this.phase === 'live') { this.hold = 0.05; this.rec.acc = 1; } return;
        }
      } else {
        this.resolved = true; if (this.judged) this.showTiming(this.judged);
        else if (role === 'bat' && this.swipe) this.ui.timing(this.swipe.t < c.t ? 'TOO EARLY' : 'TOO LATE', 'bad');
      }
    }
    this.animateBatter();
    if (this.phase !== 'flight') return;
    // missed ball: pad / stumps / keeper
    if (this.resolved && !this.missDone) {
      const pad = sim.cross.pad, st = sim.cross.stumps;
      if (!b.missA) b.missA = P.missAnalysis(sim, b.pl, this.m.format);
      const ma = b.missA;
      if (ma.hitsPad && pad && b.t >= pad.t) { this.missDone = true; this.batAnim && (this.batAnim.at = Math.min(this.batAnim.at, this.time)); this.placeBall(pad); this.animateBatter(); this.rec.acc = 1; this.padded = true; this.fall = { x: this.s * 0.12, y: 0.15, z: -0.55, wait: 0.05 }; this.audio.pad(); this.deadAfterMiss(ma, pad); return; }
      if (ma.bowled && st && b.t >= st.t) { this.missDone = true; this.placeBall(st); this.rec.acc = 1; this.fall = { x: st.vx * 0.3, y: 1, z: st.vz * 0.22, wait: 0.03 }; this.deadAfterMiss(ma, st); return; }
    }
    const kp = this.keep;
    if (this.resolved && kp && kp.ok && b.t >= kp.t) {
      if (!b.missA) b.missA = P.missAnalysis(sim, b.pl, this.m.format);
      this.held = true; this.placeBall(kp); this.rec.acc = 1; this.audio.gloves(); this.deadAfterMiss(b.missA, null); return;
    }
    if (b.t >= sim.duration) {
      if (!this.resolved) this.resolved = true;
      if (!b.missA) b.missA = P.missAnalysis(sim, b.pl, this.m.format);
      this.audio.gloves();
      this.deadAfterMiss(b.missA, null);
    }
  }

  // the keeper moves with the line of the ball and has the gloves there if it gets through
  keepUp(b, sim) {
    const h = this.hKeeper; let k = this.keep;
    if (!k || k.b !== b) {
      const x0 = h.root.position.x, q = sim.samples.find(s => s.z >= this.keeperZ - 0.4), at = q && x0 + P.clamp(q.x - x0, -2, 2);
      k = this.keep = q ? { b, t: q.t, x: q.x, y: q.y, z: q.z, x0, x1: at, ok: q.y < 2.7 && Math.abs(q.x - at) < 1.3 } : { b, ok: false };
    }
    if (!k.ok) { h.keeperCrouch(this.time, 1); return; }
    const t0 = sim.bounce ? Math.min(sim.bounce.t, k.t - 0.35) : k.t - 0.4; h.root.position.x = k.x0 + (k.x1 - k.x0) * THREE.MathUtils.smoothstep(b.t, t0, k.t - 0.05);
    if (b.t > k.t - 0.28) h.take(new THREE.Vector3(k.x, k.y, k.z), THREE.MathUtils.smoothstep(b.t, k.t - 0.28, k.t - 0.03)); else h.keeperCrouch(this.time, 1);
  }

  // modes that fix a difficulty at the start carry it on the match, everything else follows the settings
  diffBowl() { return this.m.difficulty || this.settings.diffBowl || 'normal'; }
  diffBat() { return this.m.difficulty || this.settings[this.spin ? 'diffBatSpin' : 'diffBatPace'] || 'normal'; }
  timingWindow() {
    const skill = this.striker.batSkill / 100;
    const thr = this.ball ? AI.threatOf(this.ballInfo(this.ball.pl, this.ball.sim)) : 0.5;
    // slower balls (spin) give more time to judge, so the window scales with flight time (~0.5s for a quick)
    const c = this.ball && this.ball.sim.cross.contact;
    const flight = c ? P.clamp(c.t / 0.55, 0.85, 1.6) : 1;
    return (0.022 + 0.03 * skill) * flight * (TIMING_MUL[this.diffBat()] || 1) * (0.95 + 0.2 * C.confidence(this.m, this.striker.id)) * (1.15 - thr * 0.3) * (this.settings.batAssist ? 1.25 : 1) * (this.m.format === 'TEST' ? 0.88 : 1);
  }

  // decide what the shot does to the ball: tr is { ai } or the swipe's { dtE, w }
  judge(tr) {
    const b = this.ball, c = b.sim.cross.contact, s = this.s, uC = c.x * s, yC = c.y; let q, action, theta, late, nick, soft, label = null, poor = false;
    if (tr.ai) ({ q, action, theta, late, nick, soft } = this.aiShot);
    else {
      action = this.swipe.action; theta = this.swipe.theta;
      const suit = P.suitability(theta, uC, yC, action, b.pl), early = tr.dtE < 0, r = P.userQuality({ a: Math.abs(tr.dtE), w: tr.w, suit, thr: AI.threatOf(this.ballInfo(b.pl, b.sim)), bat: this.striker.batSkill, action });
      q = r.q; nick = r.nick; late = tr.dtE > 0;
      label = { PERFECT: ['PERFECT', 'good'], GOOD: [early ? 'GOOD · A TOUCH EARLY' : 'GOOD · A TOUCH LATE', 'good'], SLIGHTLY: [early ? 'SLIGHTLY EARLY' : 'SLIGHTLY LATE', 'ok'], BAD: [early ? 'EARLY' : 'LATE', 'bad'], TOO: [early ? 'TOO EARLY' : 'TOO LATE', 'bad'] }[r.label];
      if (suit < 0.5 && r.label !== 'BAD' && r.label !== 'TOO') label = [label[0] + ' · POOR SHOT CHOICE', 'bad'];
    }
    if (Math.abs(uC - 0.05) > 1.05 && action !== 'leave') q = Math.min(q, 0.1); // out of reach
    return { q, action, theta, label, res: P.resolveContact({ action, theta, q, late, nick, soft, ballV: { x: c.vx, y: c.vy, z: c.vz }, offSign: s, batSkill: this.striker.batSkill }) };
  }
  showTiming(j) { if (j.label) this.ui.timing(j.label[0], j.label[1]); }
  applyContact(j, p) {
    this.resolved = true; this.showTiming(j); const { res, action, theta, q } = j, b = this.ball;
    if (res.kind === 'edge' && res.inside) {
      // inside edge onto the stumps
      this.audio.edge();
      const st = b.sim.cross.stumps;
      if (st && Math.abs(st.x) < P.STUMP_HALF + 0.05 && Math.random() < 0.45) {
        b.missA = { bowled: true, playedOn: true }; this.playedOn = true; this.shotMade(res, action, theta); this.startHit(res, p, 0.4); return;
      }
    }
    this.shotMade(res, action, theta); this.startHit(res, p, q);
  }
  shotMade(res, action, theta) {
    const th = Math.atan2(res.v.x * this.s, -res.v.z);
    this.lastShot = { name: shotName(theta, action, { short: this.ball.short }), theta: th, kind: res.kind };
    if (res.kind === 'hit' && this.userRole() === 'bat') this.ui.shotLabel(this.lastShot.name);
  }

  startHit(res, p, q) {
    const b = this.ball;
    this.phase = 'live';
    this.hitT = 0; this.hitQ = q; this.zones.visible = false;
    if (res.kind === 'hit') this.audio.bat(q); else this.audio.edge();
    const p0 = { x: p.x, y: Math.max(p.y, 0.15), z: p.z };
    this.hit = P.simulateHit(p0, res.v);
    this.hit.kind = res.kind;
    // fielders (include keeper and bowler)
    const fl = this.fielders.map((f, i) => ({ idx: i, x: f.h.root.position.x, z: f.h.root.position.z, speed: 6.4 + (f.p.field - 70) * 0.04 - Math.max(0, f.p.age - 33) * 0.05, fld: f.p.field, keeper: false, ref: f }));
    fl.push({ idx: 'k', x: this.hKeeper.root.position.x, z: this.hKeeper.root.position.z, speed: 6, fld: this.player(this.keeperId).field, keeper: true, ref: { h: this.hKeeper, p: this.player(this.keeperId), home: this.hKeeper.root.position.clone() } });
    fl.push({ idx: 'b', x: this.hBowler.root.position.x, z: this.hBowler.root.position.z, speed: 5.5, fld: this.bowler.field, keeper: false, ref: { h: this.hBowler, p: this.bowler, home: this.hBowler.root.position.clone() } });
    for (const f of fl) f.start = new THREE.Vector3(f.x, 0, f.z);
    if (this.playedOn) {
      this.field = { kind: 'playedOn', t: 0.25 };
    } else {
      this.field = P.planFielding(this.hit, fl);
    }
    this.fieldList = fl; this.rec.mark('hit');
    const role = this.userRole();
    if (role === 'bowl' && this.settings.catching !== 'auto' && (this.field.kind === 'catch' || this.field.kind === 'drop')) {
      const f = this.field, roll = f.kind === 'catch'; if (!roll) { f.t = f.tc; f.p = f.pc; } f.kind = 'catch'; this.qte = { t: f.t, roll, state: 'wait' };
    }
    // runs
    const A = AI.aggression(this.m, this.striker);
    const speed = P.clamp((32 - this.striker.age) * 0.03 + (this.striker.role === 'BOWL' ? -0.05 : 0.05), -0.3, 0.3);
    if (this.field.kind === 'stop' || this.field.kind === 'drop') this.runPlan = P.planRuns(this.field, { speed, aggression: A });
    else this.runPlan = null;
    this.runSpeed = speed; this.runA = A;
    if (role === 'bat' && this.settings.running !== 'auto' && this.field.kind !== 'playedOn') {
      this.mr = { n: 0, going: false, p: 0, dir: 1, queue: false, thrown: false, dead: false, dur: 2.5 - speed * 0.55 };
      if (this.runPlan) this.runPlan = { runs: 0, runOut: false, cum: [0], throwSpeed: this.runPlan.throwSpeed, endIdx: 0, manual: true };
      this.ui.liveUI('run');
    }
    if (this.field.kind === 'catch' && !this.qte) { this.events.push({ t: this.field.t, fn: () => { this.audio.gloves(); this.audio.roar(1.2); this.stadium.cheer = 1; } }); }
    this.camMode = (Math.hypot(res.v.x, res.v.z) > 9 || res.v.y > 6) ? 'follow' : 'bowl';
    // batter run animation timing
    this.liveEnd = null;
    this.ui.hideBatHint();
  }

  // position ball + shadow + trail
  placeBall(p) {
    this.ballMesh.position.set(p.x, p.y, p.z);
    this.ballShadow.position.set(p.x, 0.012, p.z);
    const s = 1 + p.y * 0.6; this.ballShadow.scale.set(s, s, 1); this.ballShadow.material.opacity = Math.max(0.15, 1 - p.y * 0.12);
    // trail shift
    this.trailPts.copyWithin(3, 0, (this.trailN - 1) * 3);
    this.trailPts[0] = p.x; this.trailPts[1] = p.y; this.trailPts[2] = p.z;
    if (this.trailIdx++ < 2) for (let i = 1; i < this.trailN; i++) { this.trailPts[i * 3] = p.x; this.trailPts[i * 3 + 1] = p.y; this.trailPts[i * 3 + 2] = p.z; }
    this.trail.geometry.attributes.position.needsUpdate = true;
  }

  // p of the stroke: contact comes exactly at ba.at, however long the batter had to get there
  strokeP(ba) { const HIT = 0.62, n = ba.at - ba.start; return this.time < ba.at ? (n > 0.22 ? 0 : 0.14) + (HIT - (n > 0.22 ? 0 : 0.14)) * (this.time - ba.start) / n : HIT + (this.time - ba.at) / 0.6; }
  startStroke(shot, at, miss) {
    this.batAnim = { start: this.time, at, shot }; this.aimStroke(shot, miss);
  }
  aimStroke(shot, miss) {
    const b = this.ball, c = b.sim.cross.contact, h = this.hStriker, s = this.s, ma = miss ? (b.missA = b.missA || P.missAnalysis(b.sim, b.pl, this.m.format)) : null, pad = ma && ma.hitsPad ? b.sim.cross.pad : null;
    if (!c) return; const V = q => new THREE.Vector3(q.x, q.y, q.z), was = h.root.position.clone(); if (this.slide) h.root.position.copy(this.slide.to); // aim from where the batter will be standing
    h.aimAt(shot, V(c), !miss ? 0 : pad ? 0.27 : c.x * s > 0.2 ? -0.17 : 0.17, pad && V(pad)); h.root.position.copy(was);
  }
  // the batter reads the line and shuffles across or back while the ball is on its way
  readLine() {
    const b = this.ball, c = b.sim.cross.contact, h = this.hStriker; if (!c) return;
    if (!this.slide) { const u = c.x * this.s, from = h.root.position.clone(), to = from.clone(); to.x += this.s * P.clamp(u - 0.02, -0.28, 0.4); if (b.short) to.z += 0.12; this.slide = { from, to }; }
    const k = THREE.MathUtils.smoothstep(b.t / c.t, 0.15, 0.7), L = this.slide; h.root.position.lerpVectors(L.from, L.to, k); h.shuffle = Math.abs(Math.sin(k * Math.PI * 2)) * Math.min(0.05, L.from.distanceTo(L.to) * 0.2);
  }
  animateBatter() {
    const ba = this.batAnim, h = this.hStriker;
    if (!ba) { h.stance(this.time, this.phase === 'live' || this.phase === 'dead' ? 0 : 1); return; }
    let p = this.strokeP(ba); if (this.padded) p = Math.min(p, 1.3); // struck on the pad: stay there while it is decided
    if (ba.shot.leave) { if (p < 3) h.leave(p, ba.shot); else h.watch(this.time, 0); return; }
    if (p < (ba.shot.action === 'defend' ? 2.4 : 3)) h.swing(p, ba.shot, this.time); else h.watch(this.time, ba.shot.theta);
  }

  updateLive(dt) {
    if (this.hold > 0) { this.hold -= dt; this.batAnim && (this.batAnim.at += dt); this.animateBatter(); return; } // a beat on the bat, so you see it meet the ball
    this.hitT += dt;
    const T = this.hitT, f = this.field, H = this.hit;
    // events
    for (const e of this.events) if (!e.done && T >= e.t) { e.done = true; e.fn(); }
    if (this.qte) this.updateCatch(T);
    if (this.mr) this.updateManualRun(dt, T);
    this.animateBatter();
    this.hBowler.idle(this.time);
    // ball position
    let bp;
    if (f.kind === 'catch' && T >= f.t) {
      bp = f.f.ref.h.heldBall(new THREE.Vector3());
    } else if (f.kind === 'playedOn') {
      bp = P.sampleAt(H.samples, Math.min(T, 0.3));
      if (T >= 0.3 && !this.stumpsBroken) { this.stumpsBroken = true; this.stadium.breakStumps(0, 0, 10); this.audio.stumps(); }
    } else if ((f.kind === 'stop' || f.kind === 'drop') && T >= f.t) {
      bp = this.throwPos(T);
    } else if (f.kind === 'drop' && T >= f.tc) bp = P.sampleAt(f.fum.samples, T - f.tc); // off the hands
    else bp = P.sampleAt(H.samples, T);
    this.placeBall(bp);
    // fielders movement
    this.animateFielders(T);
    // runners
    this.animateRunners(T);
    if (this.userRole() === 'bat') this.ui.runPanel(f.kind === 'playedOn' || this.boundaryDone || (f.kind === 'catch' && T >= f.t) ? null : this.runView(T)); // up for as long as there is running to do
    // completion
    if (this.liveEnd == null) {
      let end = null;
      if (f.kind === 'boundary') {
        if (T >= f.t) { end = f.t + 1.6; this.onBoundary(f.runs); }
      } else if (f.kind === 'catch') { if (T >= f.t && !(this.qte && this.qte.state === 'wait')) { end = Math.max(T, f.t) + 1.9; this.rec.mark('key'); this.rec.mark('at', [f.p.x, f.p.z]); this.ui.liveUI(null); } }
      else if (f.kind === 'playedOn') { if (T >= 0.35) { end = 2.4; this.rec.mark('key'); } }
      else if (this.mr) {
        const r = this.mr; if (r.out) end = T + 1.7; else if (r.dead && !r.going) end = T + Math.max(0.7, (r.down || 0) + 0.15);
        if (end != null) this.ui.liveUI(null);
      } else {
        const rp = this.runPlan;
        const tThrowEnd = this.throwArrive();
        const tRuns = rp.runOut ? rp.tOut : (rp.runs ? rp.cum[rp.runs] : 0);
        if (T >= Math.max(tThrowEnd, tRuns)) end = Math.max(tThrowEnd, tRuns) + (rp.runOut ? 1.8 : 0.9);
        if (rp.runOut && T >= rp.tOut && !this.stumpsBroken) { this.stumpsBroken = true; this.rec.mark('key'); this.stadium.breakStumps(rp.endIdx, 0.05, 6); this.audio.stumps(); this.audio.roar(1); this.stadium.cheer = 1; }
      }
      if (end != null) this.liveEnd = end;
    } else if (T >= this.liveEnd) {
      this.finishBall();
    }
  }

  // ---- catching: tap as the ring closes ----
  updateCatch(T) {
    const q = this.qte; if (q.state !== 'wait') return;
    const lead = 0.75;
    if (T > q.t - lead) { this.speedMul = 0.45; this.ui.catchRing(Math.max(0, (q.t - T) / lead), this.ballMesh.position, this.camera); }
    if (T >= q.t + 0.16) this.resolveCatch(q.roll && Math.random() < 0.7, 'NO REACTION');
  }
  catchTap() {
    const q = this.qte; if (!q || q.state !== 'wait' || this.phase !== 'live') return false;
    const d = Math.abs(this.hitT - q.t); if (this.hitT < q.t - 0.75) return true;
    if (d < 0.075) this.resolveCatch(true, 'GREAT HANDS', 'good'); else if (d < 0.17) this.resolveCatch(q.roll, 'JUGGLED', 'ok'); else this.resolveCatch(false, 'MISTIMED', 'bad');
    return true;
  }
  resolveCatch(ok, label, cls) {
    const q = this.qte, f = this.field; q.state = 'done'; this.speedMul = 1; this.ui.catchRing(null); this.ui.timing(label, cls || (ok ? 'ok' : 'bad'));
    if (ok) { this.audio.gloves(); this.audio.roar(1.2); this.stadium.cheer = 1; }
    else { f.kind = 'drop'; f.t = Math.max(this.hitT, q.t); if (this.hitT > q.t) { const b = this.ballMesh.position; f.p = { x: b.x, y: b.y, z: b.z }; } P.fumble(f); this.runPlan = P.planRuns(f, { speed: this.runSpeed, aggression: this.runA }); }
  }

  // ---- running between the wickets ----
  callRun() {
    const r = this.mr; if (!r || r.out || this.phase !== 'live') return;
    if (r.dive) return;
    if (r.going) { if (r.dir < 0) r.dir = 1; else r.queue = true; return; }
    if (r.dead || this.liveEnd != null) return;
    if (r.down > 0) { r.queue = true; return; } // still getting up
    r.going = true; r.p = 0; r.dir = 1; r.queue = false; this.audio.click();
  }
  callBack() { const r = this.mr; if (r && r.going && !r.dive) { if (r.p < 0.62) r.dir = -1; r.queue = false; this.audio.click(); } }
  runLeft() { const r = this.mr; return r.dir > 0 ? 1 - r.p : r.p; }
  canDive() { const r = this.mr; return !!(r && r.going && !r.dive && !r.out && this.runLeft() <= DIVE_FROM); }
  // Quicker over the last few metres, but there is no second run until the batter is up, and going too early falls short
  callDive() {
    if (!this.canDive() || this.phase !== 'live') return; const r = this.mr, f = this.field; r.queue = false;
    const stop = f.kind === 'stop' || f.kind === 'drop', E = !stop ? null : r.thrown ? this.runPlan.endIdx : Math.hypot(f.p.x, f.p.z) < Math.hypot(f.p.x, f.p.z + PITCH) ? 0 : 1;
    const strikerTo = (r.dir > 0 ? r.n + 1 : r.n) % 2; // the batter running to the danger end is the one who dives
    r.dive = { t: 0, from: this.runLeft() }; r.diver = E == null || strikerTo === E; this.audio.click();
  }
  updateManualRun(dt, T) {
    const r = this.mr, f = this.field;
    if (r.out) return;
    if (r.going) {
      let v = 1; if (r.dive) { r.dive.t += dt; v = r.dive.from - this.runLeft() < DIVE_LEN ? 1.6 : 0.35; }
      r.p += dt / r.dur * r.dir * v;
      if (r.dive && (r.p >= 1 || r.p <= 0)) {
        r.down = DIVE_DOWN; r.dive = null;
        if (r.thrown && !r.dead && this.throwArrive() - T < 0.3) { this.ui.timing('JUST IN!', 'good'); this.stadium.cheer = Math.max(this.stadium.cheer || 0, 0.5); }
      }
      if (r.p >= 1) { r.n++; r.p = 0; r.going = false; if (r.queue && !r.dead) { r.going = true; r.queue = false; r.dur = 2.35 - this.runSpeed * 0.5; } }
      else if (r.p <= 0) { r.p = 0; r.going = false; r.dir = 1; }
    } else if (r.down > 0) {
      r.down -= dt; if (r.down <= 0 && r.queue && !r.dead) { r.queue = false; r.going = true; r.p = 0; r.dir = 1; r.dur = 2.35 - this.runSpeed * 0.5; }
    }
    if (f.kind !== 'stop' && f.kind !== 'drop') return;
    const rp = this.runPlan;
    if (!r.thrown && T >= this.throwStart()) {
      r.thrown = true; const d = e => Math.hypot(f.p.x, f.p.z - (e ? -PITCH : 0)); rp.endIdx = d(0) < d(1) ? 0 : 1;
    }
    if (r.thrown && !r.dead && T >= this.throwArrive()) {
      r.dead = true; r.queue = false;
      if (r.going && r.p > 0.04 && r.p < 0.95 && Math.random() < 0.9) {
        // the batter nearest the broken wicket is the one out
        const E = rp.endIdx, strikerLeft = r.n % 2 === E; rp.whoStriker = r.p < 0.5 ? strikerLeft : !strikerLeft;
        r.out = true; rp.runOut = true; rp.tOut = T; this.rec.mark('key');
        this.stumpsBroken = true; this.stadium.breakStumps(E, 0.05, 6); this.audio.stumps(); this.audio.roar(1); this.stadium.cheer = 1;
      }
    }
    rp.runs = r.n;
  }
  animateManualRun(T) {
    const r = this.mr, ends = [-1.1, -PITCH + 1.1];
    const place = (h, startEnd, x, isStriker) => {
      const a = (startEnd + r.n) % 2, b = 1 - a, mine = isStriker === r.diver;
      if (mine && !r.going && r.down > 0) { this.diveAt(h, x, ends[a], a, Math.min(1, r.down / 0.45)); return true; }
      if (mine && r.dive && !(r.out && T > this.runPlan.tOut + 0.9)) { this.diveAt(h, x, ends[a] + (ends[b] - ends[a]) * r.p, r.dir > 0 ? b : a, Math.min(1, r.dive.t / 0.24)); return true; }
      if (!r.going && !r.out) { if (r.n === 0) return false; h.root.position.set(x, 0, ends[a]); h.root.rotation.set(0, a ? 0 : Math.PI, 0); h.idle(this.time); return true; }
      h.root.position.set(x, 0, ends[a] + (ends[b] - ends[a]) * r.p);
      if (r.out) { if (isStriker === this.runPlan.whoStriker) h.dejected(this.time); else h.idle(this.time); return true; }
      h.root.rotation.set(0, (b === 1) === (r.dir > 0) ? Math.PI : 0, 0); h.run(this.time * 12, 1); return true;
    };
    if (!place(this.hStriker, 0, -0.9 * this.s, true)) this.animateBatter();
    if (!place(this.hNon, 1, 0.9 * this.s, false)) this.hNon.idle(this.time);
  }

  // lay the batter out short of z, reaching towards end e, so the bat is over the line and the boots are not
  diveAt(h, x, z, e, k) { h.root.rotation.set(0, e ? Math.PI : 0, 0); h.root.position.set(x, 0, z + (e ? 1 : -1) * 1.5 * k); h.batDive(k); }
  // what the running panel shows: share of the current run, and how far the throw has come
  runView(T) {
    const f = this.field, live = f.kind === 'stop' || f.kind === 'drop', rp = this.runPlan; let v;
    if (this.mr) { const r = this.mr; v = { n: r.n, p: r.p, going: r.going, back: r.dir < 0, queue: r.queue, dive: !!r.dive || r.down > 0, out: !!r.out, dead: r.dead, thrown: r.thrown }; }
    else if (rp) {
      const N = rp.runOut ? rp.runs + 1 : rp.runs, tt = T - 0.25; let k = 0; while (k < N && tt > rp.cum[k + 1]) k++;
      const out = rp.runOut && T >= rp.tOut, go = k < N && tt > 0 && !out; v = { n: Math.min(k, rp.runs), p: go ? P.clamp((tt - rp.cum[k]) / (rp.cum[k + 1] - rp.cum[k]), 0, 1) : 0, going: go, out, dead: T >= this.throwArrive(), thrown: T >= this.throwStart() };
    } else return null;
    v.swap = v.n % 2 === 1; v.end = live && v.thrown ? rp.endIdx : null;
    v.ball = live && v.thrown ? P.clamp((T - this.throwStart()) / Math.max(0.05, this.throwArrive() - this.throwStart()), 0, 1) : 0; return v;
  }

  throwStart() { return this.field.t + (this.field.f && this.field.f.keeper ? 0.15 : 0.35); }
  throwArrive() {
    const f = this.field, rp = this.runPlan;
    const end = rp.runOut ? rp.endIdx : rp.endIdx;
    const ez = end === 0 ? 0 : -PITCH;
    const d = Math.hypot(f.p.x, f.p.z - ez);
    return this.throwStart() + (d < 3 ? 0.4 : d / rp.throwSpeed + 0.25);
  }
  throwPos(T) {
    const f = this.field, rp = this.runPlan;
    const ts = this.throwStart(), ta = this.throwArrive();
    const ez = rp.endIdx === 0 ? 0 : -PITCH;
    const hh = f.f.ref.h;
    if (T < ts) return hh.heldBall(new THREE.Vector3());
    if (!f.rel) f.rel = hh.heldBall(new THREE.Vector3()); // it leaves from the hand
    const k = Math.min(1, (T - ts) / Math.max(0.05, ta - ts));
    const from = f.rel, to = this.throwTo();
    const pos = from.clone().lerp(to, k);
    pos.y += Math.sin(k * Math.PI) * Math.min(8, from.distanceTo(to) * 0.08);
    if (k >= 1) {
      const c = this.catcher(); if (!this.throwCaught) { this.throwCaught = true; if (c.ok) this.audio.gloves(); }
      if (!c.ok) pos.y = Math.max(P.BALL_R, to.y - 4.9 * (T - ta) ** 2); // nobody there in time, so it drops
    }
    return pos;
  }
  throwTo() { const e = this.runPlan.endIdx; return new THREE.Vector3(0.15, 0.8, e === 0 ? 0.4 : -PITCH - 0.4); }
  // who takes the throw at the stumps, and whether they are close enough to
  catcher() {
    const e = this.runPlan.endIdx, L = this.fieldList, fl = L.find(x => x.idx === (e === 0 ? 'k' : 'b')), h = fl.ref.h, to = this.throwTo();
    return { fl, h, ok: this.field.f !== fl && Math.hypot(h.root.position.x - to.x, h.root.position.z - to.z) < 1.5 };
  }
  // where to stand to take a ball at p: just behind its line, as far as they can get in the time
  standFor(p, from, dir, t) {
    let bx = dir ? dir.x : from.x - p.x, bz = dir ? dir.z : from.z - p.z; const L = Math.hypot(bx, bz) || 1, off = p.y > 1.9 ? 0.22 : 0.4; bx = bx / L; bz = bz / L;
    const to = new THREE.Vector3(p.x + bx * off, 0, p.z + bz * off), d = to.distanceTo(from), max = 8 * Math.max(0, t); if (d > max) to.lerpVectors(from, to, max / d);
    return { to, face: new THREE.Vector3(to.x - bx * 5, 0, to.z - bz * 5) };
  }
  // run to the ball and get hands to it: from a to where p can be taken at time t1, setting off at t0
  goTake(h, T, t0, t1, a, p, dir, y = p.y) {
    const s = this.standFor({ x: p.x, y, z: p.z }, a, dir, t1 - t0), d = a.distanceTo(s.to), spare = Math.max(0, t1 - t0 - d / 7), end = t1 - Math.min(0.3, spare), k = P.clamp((T - t0) / Math.max(0.01, end - t0), 0, 1);
    h.root.position.lerpVectors(a, s.to, k); const near = T > t1 - 0.3;
    if (near || k >= 1 || d < 0.6) h.root.lookAt(s.face); else h.root.lookAt(s.to.x, 0, s.to.z);
    if (near) h.take(new THREE.Vector3(p.x, p.y, p.z), THREE.MathUtils.smoothstep(T, t1 - 0.3, t1 - 0.03)); else if (k > 0 && k < 1 && d > 0.6) h.run(this.time * 11, 1); else h.crouch(this.time, p.y > 1.6 ? 0.15 : 0.5);
    return s.to;
  }

  animateFielders(T) {
    const f = this.field;
    for (const fl of this.fieldList) {
      const h = fl.ref.h;
      const chaser = f.f === fl || (f.kind === 'boundary' && f.chaser === fl);
      if (!chaser) {
        // watch the ball, small movement
        const rp = this.runPlan, thrown = rp && (f.kind === 'stop' || f.kind === 'drop') && T > f.t && fl.idx === (rp.endIdx === 0 ? 'k' : 'b');
        if (thrown) { // to the stumps for the throw
          const to = this.throwTo(), ta = this.throwArrive(), e = rp.endIdx, st = new THREE.Vector3(to.x + 0.1, 0, to.z + (e === 0 ? 0.4 : -0.4)), d = fl.start.distanceTo(st), v = P.clamp(d / Math.max(0.1, ta - 0.15 - f.t), 4, 8);
          this.moveTo(h, fl.start, st, T - f.t, v); const there = Math.hypot(h.root.position.x - st.x, h.root.position.z - st.z) < 1.2;
          if (there && T > ta - 0.3) { h.root.lookAt(f.p.x, 0, f.p.z); if (Math.hypot(f.p.x - h.root.position.x, f.p.z - h.root.position.z) < 0.5) h.root.rotation.set(0, e === 0 ? Math.PI : 0, 0); h.take(to, THREE.MathUtils.smoothstep(T, ta - 0.3, ta - 0.04)); }
          else if (!there) { h.root.lookAt(st.x, 0, st.z); h.run(this.time * 11, 1); } else { h.root.lookAt(f.p.x, 0, f.p.z); h.crouch(this.time, 0.4); }
          continue;
        }
        if (fl.keeper) {
          h.keeperCrouch(this.time, 0.5);
        } else if (fl.idx === 'b') {
          h.idle(this.time);
        } else {
          h.crouch(this.time, Math.max(0, 0.45 - T * 0.4));
        }
        const bp = this.ballMesh.position; h.root.lookAt(bp.x, 0, bp.z);
        continue;
      }
      // chaser
      let target, tArr;
      if (f.kind === 'boundary') {
        const e = this.hit.samples[this.hit.samples.length - 1];
        target = new THREE.Vector3(e.x * 0.97, 0, e.z * 0.97 + P.FIELD_CZ * 0.03); tArr = f.t + 0.8;
      } else { this.fieldIt(fl, T); continue; }
      const react = fl.keeper ? 0.12 : 0.28;
      const start = fl.start;
      const total = Math.max(0.01, tArr - react);
      const k = P.clamp((T - react) / total, 0, 1);
      // offset so hands meet ball: stand ~0.4m from ball line
      const pos = start.clone().lerp(target, k);
      h.root.position.copy(pos);
      const moving = k > 0 && k < 1 && start.distanceTo(target) > 0.6;
      {
        if (moving) { h.root.lookAt(target.x, 0, target.z); h.run(this.time * 11, 1); }
        else { const bp = this.ballMesh.position; h.root.lookAt(bp.x, 0, bp.z); h.crouch(this.time, 0.5); }
      }
    }
  }
  // the fielder on the ball: get there, take it, then throw, celebrate or chase what was dropped
  fieldIt(fl, T) {
    const f = this.field, h = fl.ref.h, react = fl.keeper ? 0.12 : 0.28, drop = f.kind === 'drop', t1 = drop ? f.tc : f.t; let p1 = drop ? f.pc : f.p;
    if (T > t1 && p1.y > 1.6) p1 = { ...p1, y: Math.max(1.6, p1.y - 5 * (T - t1)) }; // back down to earth with it
    if (T < t1 + (drop ? 0.12 : f.kind === 'catch' ? 0.4 : 0.1)) { f.at = this.goTake(h, T, react, t1, fl.start, p1, f.dir, (drop ? f.pc : f.p).y); return; }
    if (f.kind === 'catch') { if (this.qte && this.qte.state === 'wait') h.take(new THREE.Vector3(p1.x, p1.y, p1.z), 1); else h.celebrate(this.time); return; }
    if (drop && T < f.t + 0.1) { this.goTake(h, T, f.tc + 0.3, f.t, f.at || fl.start, f.p, null); return; }
    // gathered: turn, wind up and let go exactly at throwStart
    const ts = this.throwStart(), g0 = f.t + (ts - f.t) * 0.3; h.root.lookAt(0, 0, this.runPlan.endIdx === 0 ? 0 : -PITCH); h.throwAction(Math.min(1, 0.68 * Math.max(0, T - g0) / (ts - g0)));
  }
  moveTo(h, from, to, t, speed) {
    const d = from.distanceTo(to); const k = Math.min(1, t * speed / Math.max(d, 0.01));
    h.root.position.copy(from).lerp(to, k);
  }

  animateRunners(T) {
    if (this.mr && this.field.kind !== 'catch') { this.animateManualRun(T); return; }
    const rp = this.runPlan;
    const sAt = -1.02, nAt = -PITCH + 0.4;
    const ends = [-1.1, -PITCH + 1.1];
    if (!rp || (rp.runs === 0 && !rp.runOut)) {
      if (this.field.kind === 'boundary' || this.field.kind === 'catch' || this.field.kind === 'playedOn') {
        if (T > 0.6) { this.hNon.idle(this.time); }
        if (this.field.kind === 'playedOn' || (this.field.kind === 'catch' && T > this.field.t)) { /* striker dejected */ if (T > 0.6) this.hStriker.dejected(this.time); }
      } else this.hNon.idle(this.time);
      return;
    }
    const nRuns = rp.runOut ? rp.runs + 1 : rp.runs;
    const startT = 0.25;
    const close = se => nRuns > 0 && (se + nRuns) % 2 === rp.endIdx && Math.abs(this.throwArrive() - startT - rp.cum[nRuns]) < 0.4;
    const runner = (h, startEnd, xOff, isStriker) => {
      // run k goes from end (startEnd + k-1)%2 to (startEnd+k)%2
      const tt = T - startT;
      if (tt < 0) return false;
      let k = 0;
      while (k < nRuns && tt > rp.cum[k + 1] - startT * 0) k++;
      if (k >= nRuns) {
        const endIdx = (startEnd + nRuns) % 2;
        const outEnd = rp.runOut, up = tt - rp.cum[nRuns];
        if (!outEnd && up < DIVE_DOWN && close(startEnd)) { this.diveAt(h, xOff, ends[endIdx], endIdx, Math.min(1, (DIVE_DOWN - up) / 0.45)); return true; }
        h.root.position.set(xOff, 0, ends[endIdx]);
        if (outEnd && isStriker === this.runOutIsStriker()) { h.root.position.z = ends[endIdx] + (endIdx === 0 ? -1.4 : 1.4); h.dejected(this.time); }
        else h.idle(this.time);
        return true;
      }
      const a = (startEnd + k) % 2, b = (startEnd + k + 1) % 2;
      const seg0 = rp.cum[k], seg1 = rp.cum[k + 1];
      const f = P.clamp((tt - seg0) / (seg1 - seg0), 0, 1);
      h.root.position.set(xOff, 0, ends[a] + (ends[b] - ends[a]) * f);
      if (k === nRuns - 1 && f > 0.84 && !rp.runOut && close(startEnd)) { this.diveAt(h, xOff, h.root.position.z, b, (f - 0.84) / 0.16); return true; }
      h.root.rotation.set(0, b === 1 ? Math.PI : 0, 0);
      h.run(this.time * 12, 1);
      return true;
    };
    const sm = this.hStriker.root.scale.x, nm = this.hNon.root.scale.x;
    if (!runner(this.hStriker, 0, -0.9 * this.s, true)) this.animateBatter();
    runner(this.hNon, 1, 0.9 * this.s, false);
    this.hStriker.root.scale.x = sm; this.hNon.root.scale.x = nm;
  }
  runOutIsStriker() {
    const rp = this.runPlan; if (rp.manual) return rp.whoStriker; const k = rp.runs + 1; // failed run number
    const strikerTo = k % 2 === 1 ? 1 : 0;
    return rp.endIdx === strikerTo;
  }

  onBoundary(runs) {
    if (this.boundaryDone) return; this.boundaryDone = true; this.ui.runPanel(null); this.rec.mark('key'); this.ui.liveUI(null);
    if (runs === 6 && this.stadium.night && this.settings.quality !== 'low') this.fx.show([this.getTeams()[this.teamOf(this.striker.id)].kit[0], '#ffd23f', '#ffffff'], 3);
    this.audio.roar(runs === 6 ? 1.6 : 1.2, 3); this.stadium.cheer = 1;
    this.ui.banner(runs === 6 ? 'SIX!' : 'FOUR!', runs === 6 ? 'six' : 'four');
    this.stadium.drawBoard({ big: runs === 6 ? 'SIX' : 'FOUR', col: runs === 6 ? '#ff3d7f' : '#3dd6ff' });
  }

  voided() { return !!(this.ball.noBall || (R.curInn(this.m).freeHit && !this.practice)); }
  deadAfterMiss(ma, at) {
    // decide outcome for a missed / left ball
    const b = this.ball, inn = R.curInn(this.m), safe = this.voided();
    const o = { runs: 0, extra: null, boundary: 0, wicket: null };
    let banner = null, kind = 'info';
    this.rec.mark('key'); this.leftAlone = this.userRole() === 'bat' ? !this.swipe : !!(this.aiShot && this.aiShot.action === 'leave');
    if (ma.bowled) {
      this.stadium.breakStumps(0, at ? at.x : 0, 30); this.audio.stumps(); this.audio.roar(1.3); this.stadium.cheer = 1;
      if (safe) banner = b.noBall ? 'BOWLED · NO BALL' : 'BOWLED · FREE HIT';
      else { o.wicket = { type: 'bowled', who: 'striker' }; banner = 'BOWLED!'; kind = 'out'; }
    } else if (ma.hitsPad) {
      this.audio.appeal();
      if (ma.lbw && !safe) { o.wicket = { type: 'lbw', who: 'striker' }; banner = 'OUT! LBW'; kind = 'out'; this.audio.roar(1.1); this.stadium.cheer = 0.8; }
      else banner = safe ? null : 'NOT OUT';
    } else if (this.spin && this.keeperZ < 2 && !safe && this.aiShotAttack() && Math.random() < 0.12) {
      o.wicket = { type: 'stumped', who: 'striker', fielder: this.keeperId }; banner = 'STUMPED!'; kind = 'out';
      this.stadium.breakStumps(0, 0, 3); this.audio.stumps();
    } else if (ma.wide) { o.extra = { type: 'wd', runs: 1 }; banner = 'WIDE'; this.signal = 'wd'; }
    if (b.noBall) {
      o.extra = { type: 'nb', runs: 1 }; banner = ma.bowled ? banner : 'NO BALL' + (this.m.format !== 'TEST' ? ' · FREE HIT' : ''); kind = 'info'; this.signal = 'nb';
    }
    if (banner) this.ui.banner(banner, kind);
    this.outcome = o;
    this.phase = 'dead'; this.missed = true; this.deadT = 0; this.deadDur = o.wicket ? 2.6 : 1.4; this.zones.visible = false;
    this.camMode = 'bowl';
    if (ma.hitsPad && !safe && !this.practice) this.offerReview(ma, inn);
  }
  // ---- decision reviews ----
  offerReview(ma, inn) {
    const m = this.m, side = ma.lbw ? 0 : 1; // 0 batting side, 1 bowling side
    if (inn.reviews[side] <= 0 || !ma.track) return;
    const mine = m.userTeam === (side ? inn.bowl : inn.bat) && this.userRole() !== 'none';
    this.rv = { ma, side, onfield: ma.lbw };
    if (mine) { this.deadDur = 4.5; this.ui.liveUI('review', inn.reviews[side]); }
    else if (Math.random() < (ma.lbw ? (ma.trueOut ? 0.04 : ma.lbwClose ? 0.3 : 0.75) : (ma.trueOut ? 0.75 : ma.lbwClose ? 0.25 : 0.03))) { this.rv.ai = true; this.deadDur = 9; }
  }
  startReview() {
    if (!this.rv || this.phase !== 'dead') return;
    const rv = this.rv, b = this.ball, pad = b.sim.cross.pad; this.phase = 'review'; this.reviewed = true; rv.t = 0; rv.step = -1;
    this.ui.liveUI(null);
    const t = rv.ma.track; const out = t.pitch !== 'leg' && t.impact !== 'outside' && t.wkt !== 'missing'; const call = out && (t.impact === 'umpire' || t.wkt === 'umpire');
    rv.final = call ? rv.onfield : out; rv.call = call;
    const col = { line: 'IN LINE', off: 'OUTSIDE OFF', leg: 'OUTSIDE LEG', full: 'NO PITCH', outside: 'OUTSIDE', umpire: "UMPIRE'S CALL", hitting: 'HITTING', missing: 'MISSING' };
    rv.rows = [['Pitching', col[t.pitch], t.pitch === 'leg' ? 'g' : 'r'], ['Impact', col[t.impact], t.impact === 'outside' ? 'g' : t.impact === 'umpire' ? 'y' : 'r'], ['Wickets', col[t.wkt], t.wkt === 'missing' ? 'g' : t.wkt === 'umpire' ? 'y' : 'r']];
    const S = b.sim.samples; const tube = (pts, c) => { const v = pts.map(q => new THREE.Vector3(q.x, q.y, q.z)); const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v.length > 1 ? v : [v[0], v[0].clone().addScalar(0.01)]), Math.max(8, v.length), BALL_R, 10), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.88 })); mesh.visible = false; this.scene.add(mesh); return mesh; };
    const pre = S.filter((q, i) => q.t <= pad.t && (i % 3 === 0)), post = S.filter(q => q.t >= pad.t - 0.01 && q.z < 0.02);
    rv.pre = pre; rv.tubes = [tube(pre, '#ff4d4d'), tube(post.length > 1 ? post : [S[S.length - 2], S[S.length - 1]], '#4dabf7')];
    for (const h of [this.hStriker, this.hKeeper, this.hBowler, this.hNon, this.umpires[0]]) h.root.visible = false;
    if (this.impact) { this.hStriker.unsnap(this.impact); this.hStriker.root.visible = true; } // the batter as they were when it hit them
    this.stadium.resetStumps(); this.trail.visible = false; this.ballShadow.visible = false;
    this.ui.reviewPanel({ title: (rv.ai ? (rv.side ? 'Bowling side' : 'Batter') + ' reviews' : 'You review') + ' · on-field: ' + (rv.onfield ? 'OUT' : 'NOT OUT'), rows: rv.rows, step: -1 });
  }
  updateReview(dt) {
    const rv = this.rv; rv.t += dt; const S = this.ball.sim.samples, pad = this.ball.sim.cross.pad;
    const k = P.clamp((rv.t - 0.4) / 1.5, 0, 1); const q = P.sampleAt(S, pad.t * k); this.ballMesh.position.set(q.x, q.y, q.z);
    rv.tubes[0].visible = k > 0; rv.tubes[0].geometry.setDrawRange(0, Math.floor(rv.tubes[0].geometry.index.count * k / 60) * 60);
    rv.tubes[1].visible = rv.t > 3.4; const gh = 1 - 0.78 * THREE.MathUtils.smoothstep(rv.t, 3, 3.4); if (gh !== rv.gh) { rv.gh = gh; this.hStriker.ghost(gh); } // see through to the stumps
    const step = rv.t < 2.1 ? -1 : rv.t < 2.9 ? 0 : rv.t < 3.8 ? 1 : rv.t < 4.8 ? 2 : 3;
    if (step !== rv.step) { rv.step = step; this.audio.click(); this.ui.reviewPanel({ step, verdict: step === 3 ? (rv.final ? 'OUT' : 'NOT OUT') : null }); }
    if (rv.t > 6.6) this.finishReview();
  }
  finishReview() {
    const rv = this.rv, inn = R.curInn(this.m), o = this.outcome;
    const lost = rv.final === rv.onfield && !rv.call; if (lost) inn.reviews[rv.side]--;
    o.wicket = rv.final ? { type: 'lbw', who: 'striker' } : null;
    this.endReview(); this.phase = 'dead'; this.deadT = 0; this.deadDur = 1.3; this.rv = null;
    this.ui.banner(rv.final ? 'OUT! LBW' : 'NOT OUT', rv.final ? 'out' : 'info');
    this.ui.toast(rv.final !== rv.onfield ? 'Decision overturned, review kept' : lost ? 'Review lost' : "Umpire's call, review kept", 2200);
  }
  endReview() {
    if (this.hStriker) this.hStriker.ghost(1);
    if (this.rv && this.rv.tubes) { for (const t of this.rv.tubes) { this.scene.remove(t); t.geometry.dispose(); t.material.dispose(); } this.rv.tubes = null; for (const h of [this.hStriker, this.hKeeper, this.hBowler, this.hNon, this.umpires[0]]) if (h) h.root.visible = true; }
    this.ui.reviewPanel(null);
  }
  aiShotAttack() {
    if (this.userRole() === 'bat') return this.swipe && this.swipe.action !== 'defend';
    return this.aiShot && (this.aiShot.action === 'loft' || this.aiShot.action === 'drive');
  }

  finishBall() {
    this.ui.runPanel(null);
    const f = this.field; const b = this.ball;
    const o = { runs: 0, extra: null, boundary: 0, wicket: null };
    let banner = null, kind = 'info';
    const safe = this.voided(); this.dropped = f.kind === 'drop';
    if (f.kind === 'boundary') { o.runs = f.runs; o.boundary = f.runs; }
    else if (f.kind === 'catch' && safe) banner = 'CAUGHT, BUT NOT OUT';
    else if (f.kind === 'playedOn' && safe) banner = 'PLAYED ON, NOT OUT';
    else if (f.kind === 'catch') {
      const fid = f.f.ref.p.id;
      o.wicket = { type: 'caught', who: 'striker', fielder: fid };
      banner = 'CAUGHT! ' + this.short(f.f.ref.p.name); kind = 'out';
    } else if (f.kind === 'playedOn') { o.wicket = { type: 'bowled', who: 'striker' }; banner = 'PLAYED ON!'; kind = 'out'; this.audio.roar(1.1); }
    else {
      const rp = this.runPlan;
      o.runs = rp.runs;
      if (rp.runOut) {
        const fid = f.f.ref.p.id;
        o.wicket = { type: 'runout', who: this.runOutIsStriker() ? 'striker' : 'nonstriker', fielder: fid };
        banner = 'RUN OUT!'; kind = 'out';
      } else if (f.kind === 'drop') { banner = 'DROPPED!'; kind = 'info'; this.audio.groan(); }
      else if (rp.runs > 0) { banner = rp.runs + (rp.runs === 1 ? ' RUN' : ' RUNS'); kind = 'runs'; }
    }
    if (b.noBall) { o.extra = { type: 'nb', runs: 1 }; banner = (banner ? banner + ' · ' : '') + 'NO BALL'; this.signal = 'nb'; }
    if (banner && !this.boundaryDone) this.ui.banner(banner, kind);
    this.outcome = o;
    this.phase = 'dead'; this.deadT = 0; this.deadDur = 0.5;
  }

  updateDead(dt) {
    this.deadT += dt;
    if (this.padded && !this.impact) this.impact = this.hStriker.snap(); // for the review
    if (this.missed) this.animateBatter(); // finish the stroke
    if (this.held) { const k = this.keep; this.hKeeper.take(new THREE.Vector3(k.x, k.y, k.z), 1); this.placeBall(this.hKeeper.heldBall(new THREE.Vector3())); }
    const d = this.fall; // off the pad or through the stumps, the ball does not hang in the air
    if (d && (d.wait -= dt) <= 0) { const q = this.ballMesh.position; d.y -= 9.8 * dt; let y = q.y + d.y * dt; if (y < P.BALL_R) { y = P.BALL_R; d.y = Math.abs(d.y) * 0.35; d.x *= 0.7; d.z *= 0.7; } this.placeBall({ x: q.x + d.x * dt, y, z: q.z + d.z * dt }); }
    if (this.signal) this.umpires[0].umpireSignal(this.signal, this.time);
    else if (this.outcome && this.outcome.wicket && this.outcome.wicket.type !== 'runout') { if (this.deadT > 0.6) this.umpires[0].umpireOut(this.time); }
    else if (this.outcome && this.outcome.boundary) this.umpires[0].umpireSignal(this.outcome.boundary, this.time);
    if (this.outcome && this.outcome.wicket) {
      if (this.padded ? this.deadT > 1.7 && !this.rv : !this.missed || this.deadT > 0.7) (this.outcome.wicket.who === 'nonstriker' ? this.hNon : this.hStriker).dejected(this.time);
      this.hBowler.celebrate(this.time);
    }
    if (this.rv && this.rv.ai && this.deadT > 1.5) { this.startReview(); return; }
    if (this.deadT >= this.deadDur) this.ballOver();
  }

  // keep the good bits, show a replay when it was worth one
  ballOver() {
    this.ui.liveUI(null);
    const o = this.outcome, clip = this.rec.take(); const w = o.wicket;
    if (clip && clip.frames.length > 8 && !this.practice && (w || o.boundary === 6 || (o.boundary === 4 && this.clips.length < 4))) {
      const inn = R.curInn(this.m);
      clip.angle = w ? ({ bowled: 'stump', lbw: 'side', stumped: 'side', caught: 'catch' }[w.type] || 'chase') : 'chase';
      clip.title = w ? `${this.striker.name} · ${w.type === 'lbw' ? 'LBW' : w.type === 'runout' ? 'run out' : w.type}` : `${this.striker.name} · ${o.boundary}`;
      clip.sub = `${this.getTeams()[this.m.teamIds[inn.bat]].short} ${R.score(inn.runs, inn.wkts)}`; clip.big = w ? 2 : o.boundary === 6 ? 1 : 0; clip.stadium = this._light;
      this.clips.push(clip);
      if (this.clips.length > 10) { let k = 0; for (let i = 1; i < this.clips.length - 1; i++) if (this.clips[i].big < this.clips[k].big) k = i; this.clips.splice(k, 1); }
      if (this.settings.replays !== false && clip.big && !(this.reviewed)) { this.playClip(clip, () => { this.phase = 'dead'; this.commitBall(); }); return; }
    }
    this.commitBall();
  }
  playClip(clip, done) {
    for (const h of this.humans.values()) this.scene.remove(h.root);
    const hs = clip.who.map(w => { let h; if (w.key[0] === 'u' && w.key.length === 2) h = this.umpires[+w.key[1]]; else { const i = w.key.lastIndexOf(':'); h = this.getHuman(w.key.slice(0, i), w.key.slice(i + 1)); } h.setMirror(w.mirror); h.root.visible = true; this.scene.add(h.root); return h; });
    this.stadium.resetStumps(); this.trail.visible = false; this.target.visible = false; this.zones.visible = false; this.pitchMark.visible = false; this.ballMesh.visible = true; this.ballShadow.visible = true;
    this.replay = { pl: new Player(clip, hs, clip.angle), done, t: 0 }; this.phase = 'replay'; this.ui.replayTag(clip);
  }
  updateReplay(dt) {
    const r = this.replay; r.t += dt; r.pl.step(dt, e => { if (e.k === 'stumps') { this.stadium.breakStumps(e.end, e.x, e.speed); this.audio.stumps(); } });
    const b = r.pl.ball; this.ballMesh.position.copy(b); this.ballMesh.scale.setScalar(Math.max(1, Math.min(4, this.camera.position.distanceTo(b) * this.camera.fov / 420))); this.ballShadow.position.set(b.x, 0.012, b.z);
    const fov = r.pl.camera(this.camPos, this.camLook); this.camera.position.copy(this.camPos); this.camera.lookAt(this.camLook);
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.stadium.update(this.time, dt * r.pl.speed());
    if (r.pl.done) this.endReplay();
  }
  endReplay() { const r = this.replay; if (!r) return; this.ballMesh.scale.setScalar(1); this.replay = null; this.ui.replayTag(null); this.phase = 'idle'; r.done(); }
  playHighlights(done) { const L = this.clips.slice(); const next = () => { const c = L.shift(); if (!c) { this.highlighting = false; done(); return; } this.playClip(c, next); }; this.highlighting = true; next(); }

  commitBall() {
    if (this.phase !== 'dead') return;
    this.phase = 'idle';
    const o = this.outcome;
    if (this.practice) {
      this.addMeta(o);
      const pr = this.practice;
      if (!(o.extra && o.extra.type === 'wd')) pr.balls++;
      pr.runs += o.runs; if (o.wicket) pr.outs++; if (o.boundary === 4) pr.f4++; if (o.boundary === 6) pr.s6++;
      pr.log.push(o.wicket ? 'W' : o.extra ? o.extra.type : String(o.runs)); if (pr.log.length > 12) pr.log.shift();
      this.after(0.7, () => this.nextBall());
      return;
    }
    const inn = R.curInn(this.m), sid = inn.striker, bid = inn.curBowler, r0 = inn.bs[sid].r, w0 = inn.wkts, bw0 = inn.bw[bid].wkts;
    const { ev, text } = this.scoreBall();
    if (this.settings.commentary !== false) this.ui.commentary(text);
    this.save();
    this.ui.updateHUD(this.m);
    const fell = inn.wkts > w0; if (fell) this.ui.wicketCard(this.m, o);
    let go = () => this.nextBall();
    const m = this.m, r1 = inn.bs[sid].r, bw1 = inn.bw[bid].wkts;
    if (fell && !inn.done && m.userTeam === inn.bat && !m.focus && this.settings.pickBatter !== false && inn.nextIn < inn.order.length) { const g0 = go; go = () => { if (this.m === m) this.ui.pickBatter(m, g0); }; }
    if (Math.floor(r1 / 50) > Math.floor(r0 / 50)) { this.startCut(this.hStriker, 'raiseBat', Math.floor(r1 / 50) * 50 + (inn.bs[sid].out ? '' : '*'), `${this.striker.name} · ${inn.bs[sid].b} balls`, go); return; }
    if (bw1 === 5 && bw0 === 4) { this.startCut(this.hBowler, 'celebrate', 'FIVE WICKETS', `${this.bowler.name} · ${bw1}-${inn.bw[bid].runs}`, go); return; }
    this.after(ev.matchDone || ev.inningsDone ? 1.2 : o.wicket ? 1.3 : 0.6, go);
  }

  // put the finished ball in the book
  scoreBall() {
    const o = this.outcome; this.outcome = null; this.addMeta(o);
    const inn = R.curInn(this.m), ov = `${Math.floor(inn.balls / 6)}.${inn.balls % 6 + 1}`, f = this.field, fid = (o.wicket && o.wicket.fielder) || (f && f.f && f.f.ref && f.f.ref.p.id);
    const text = describe({ bat: this.striker.name, bowl: this.bowler.name, outcome: o, shot: this.lastShot, ball: this.ball ? this.ball.pl : { len: 6 }, dropped: this.dropped, fielder: fid && this.player(fid) ? this.player(fid).name : null, left: this.leftAlone, pad: this.ball && this.ball.missA && this.ball.missA.hitsPad });
    inn.com.push([ov, o.wicket ? 'W' : o.extra ? o.extra.type : String(o.runs), text]); if (inn.com.length > 90) inn.com.shift();
    return { ev: R.applyBall(this.m, o), text };
  }
  drop() { this.ball = null; this.outcome = null; this.phase = 'idle'; } // walk away without counting the ball
  // Leaving or simulating once a ball is decided still counts it, so a wicket cannot be dodged
  settle() {
    if (!this.m || this.practice || !this.ball) return;
    if (this.phase === 'live' && ['catch', 'playedOn', 'boundary'].includes(this.field.kind) && !(this.qte && this.qte.state === 'wait')) this.finishBall();
    if (this.phase === 'live' && this.runPlan && this.runPlan.runOut) this.finishBall();
    if (this.phase === 'review' && this.rv) this.finishReview();
    if (this.outcome && (this.phase === 'dead' || this.phase === 'replay')) { this.scoreBall(); this.phase = 'idle'; this.save(); }
  }

  addMeta(o) {
    const b = this.ball; if (!b || (o.extra && o.extra.type === 'wd')) return;
    if (b.sim.bounce) { const L = this.landed[this.bowler.id] || (this.landed[this.bowler.id] = []); L.push({ x: b.sim.bounce.x, z: b.sim.bounce.z, col: o.wicket ? '#ff4d63' : o.boundary ? '#ff8a00' : o.runs ? '#5aa7ff' : '#ffffff' }); if (L.length > 6) L.shift(); }
    const u = b.sim.bounce ? b.sim.bounce.x * this.s : b.pl.u; let th = 0, d = 0;
    if (this.lastShot && this.hit) { const f = this.field; const e = f && f.kind !== 'boundary' && f.p ? f.p : this.hit.samples[this.hit.samples.length - 1]; d = Math.round(Math.hypot(e.x, e.z)); th = +Math.atan2(e.x * this.s, -e.z).toFixed(2); }
    o.meta = { th, d, len: +b.pl.len.toFixed(1), u: +u.toFixed(2) };
  }
  startCut(h, pose, big, sub, done) { this.phase = 'cut'; this.cut = { h, pose, t: 0, done, a0: Math.random() * 6 }; this.ballMesh.visible = this.ballShadow.visible = false; this.ui.milestone(big, sub); this.audio.roar(1.4, 3); this.stadium.cheer = 1; }
  updateCut(dt) {
    const c = this.cut; c.t += dt; c.h[c.pose](this.time); for (const f of this.fielders) f.h.idle(this.time + f.home.x);
    const p = c.h.root.position, a = c.a0 + c.t * 0.35; this.camPos.set(p.x + Math.sin(a) * 4.4, 1.9, p.z + Math.cos(a) * 4.4); this.camera.position.copy(this.camPos); this.camera.lookAt(p.x, 1.45, p.z); this.camera.fov = 42; this.camera.updateProjectionMatrix();
    c.h.root.rotation.y = a; if (c.t > 3.4) this.endCut();
  }
  endCut() { const c = this.cut; if (!c) return; this.cut = null; this.ui.milestone(null); this.phase = 'idle'; c.done(); }

  short(n) { const p = n.split(' '); return p[p.length - 1]; }

  // tap to skip
  skip() {
    if (this.phase === 'replay') { this.endReplay(); return; }
    if (this.phase === 'cut') { this.endCut(); return; }
    if (this.phase === 'review') { if (this.rv.t > 1) this.rv.t = Math.max(this.rv.t, this.rv.step < 3 ? 4.8 : 9); return; }
    if (this.qte && this.qte.state === 'wait') return;
    if (this.phase === 'live' && this.mr && this.field.kind !== 'boundary') return;
    if (this.phase === 'live' && this.hitT > 0.6) this.speedMul = 4;
    else if (this.phase === 'dead') this.deadT = this.deadDur;
  }

  // ---------- quick sim ----------
  simulate(mode) {
    // mode: 'over' | 'innings' | 'match'
    const m = this.m; if (!m || this.practice || m.recorded) return;
    this.settle(); this.pending = null; this.ballMesh.scale.setScalar(1); this.ui.hideControls(); this.ui.runPanel(null);
    const teams = this.getTeams();
    let guard = 0; const nOv = mode === 'over' ? 1 : /^\d+$/.test(mode) ? +mode : 0; this.endReview(); this.replay = null; this.cut = null; this.ui.liveUI(null); this.ui.replayTag(null); this.ui.milestone(null);
    const startInn = m.cur; const inn0 = R.curInn(m); const startOverBalls = inn0.balls;
    while (!m.result && guard++ < 20000) {
      const inn = R.curInn(m);
      if (inn.done) {
        if (mode !== 'match') break;
        const nx = R.nextInnings(m);
        if (nx === null) break;
        if (typeof nx === 'object') { const enforce = Math.random() < 0.7; m.followOn = enforce; R.startInnings(m, enforce ? 1 - nx.leader : nx.leader); }
        else R.startInnings(m, nx);
        continue;
      }
      if (!inn.curBowler) {
        if (nOv && Math.floor(inn.balls / 6) - Math.floor(startOverBalls / 6) >= nOv) break;
        R.setBowler(m, R.aiPickBowler(m, teams));
      }
      if (m.format === 'TEST' && !(inn.balls % 6) && (m.focus || m.userTeam !== inn.bat) && R.aiShouldDeclare(m)) { R.declare(m); continue; }
      const o = AI.simBall(m, this.player(inn.striker), this.player(inn.curBowler), m.xi[inn.bowl], m.keeper[inn.bowl]);
      R.applyBall(m, o);
      if (mode === 'innings' && inn.done) break;
    }
    if (m.format === 'TEST') m.lastDay = C.dayOf(m);
    this.save();
    this.clearHumans();
    this.nextBall();
  }

  // ---------- camera ----------
  setCam(mode, snap) {
    this.camMode = mode;
    if (snap) { this.camPos.copy(BOWL_CAM.pos); this.camLook.copy(BOWL_CAM.look); this.camFov = BOWL_CAM.fov; }
  }
  updateCamera(dt) {
    let tp, tl, fov;
    const cam = this.settings.camera || 'broadcast';
    const base = cam === 'close' ? CLOSE_CAM : BOWL_CAM;
    if (this.phase === 'review') {
      const k = 1 - Math.exp(-dt * 3.5), close = this.rv && this.rv.t > 3; this.camPos.lerp(new THREE.Vector3(0, close ? 1.25 : 2.4, close ? -5.2 : -13), k); this.camLook.lerp(new THREE.Vector3(0, 0.45, -0.4), k); this.camFov += (34 - this.camFov) * k;
    } else if (this.camMode === 'follow' && (this.phase === 'live' || this.phase === 'dead')) {
      const b = this.ballMesh.position;
      const d = Math.hypot(b.x, b.z);
      tp = new THREE.Vector3(b.x * 0.35, 14 + d * 0.32, -26 + b.z * 0.3 - d * 0.1);
      tl = new THREE.Vector3(b.x, Math.max(0, b.y * 0.5), b.z);
      fov = 42;
      const k = 1 - Math.exp(-dt * 2.5);
      this.camPos.lerp(tp, k); this.camLook.lerp(tl, 1 - Math.exp(-dt * 6)); this.camFov += (fov - this.camFov) * k;
    } else {
      const v = this.phase === 'aim' ? AIM_CAM : base; tp = v.pos; tl = v.look; fov = v.fov;
      const k = 1 - Math.exp(-dt * 3);
      this.camPos.lerp(tp, k); this.camLook.lerp(tl, k); this.camFov += (fov - this.camFov) * k;
    }
    // portrait: widen vertical fov a little on very tall screens
    const aspect = this.camera.aspect;
    const adj = aspect < 0.6 ? 1 + (0.6 - aspect) * 0.9 : 1;
    this.camera.position.copy(this.camPos); this.camera.lookAt(this.camLook);
    const f = this.camFov * adj;
    if (Math.abs(this.camera.fov - f) > 0.01) { this.camera.fov = f; this.camera.updateProjectionMatrix(); }
  }
}
