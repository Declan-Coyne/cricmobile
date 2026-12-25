import * as THREE from 'three';
import { buildDefaultTeams, styleHand, CSV_HEADER } from './data.js';
import { Stadium } from './scene.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { createAudio, oldInstall } from './audio.js';
import * as R from './rules.js';
import * as S from './series.js';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

// In the iPhone app: fetch newer game builds published as GitHub release assets. Applied the next time the app opens.
const UPDATE_BASE = 'https://github.com/Declan-Coyne/cricmobile/releases/latest/download/';
// app.updateStatus is shown in Settings > About so you can see each step of the updater
async function checkForUpdate(app) {
  const step = t => { app.updateStatus = t; };
  let stage = 'start';
  try {
    stage = 'ready'; await CapacitorUpdater.notifyAppReady(); // this build started fine (else the plugin rolls back)
    stage = 'version check'; step('Checking for updates…');
    const r = await CapacitorHttp.get({ url: UPDATE_BASE + 'version.json', responseType: 'text' });
    if (r.status !== 200) throw new Error('HTTP ' + r.status);
    const info = typeof r.data === 'string' ? JSON.parse(r.data) : r.data, build = +info.build, name = info.version || 'build ' + build;
    if (!(build > __BUILD__)) return step(`Up to date (latest is ${name})`);
    const version = '1.0.' + build;
    stage = 'download'; step(`Downloading ${name}…`);
    const have = (await CapacitorUpdater.list()).bundles.find(x => x.version === version && x.status !== 'error');
    const bundle = have || await CapacitorUpdater.download({ url: `https://github.com/Declan-Coyne/cricmobile/releases/download/build-${build}/bundle.zip`, version, checksum: info.checksum }); // SHA-256 of the zip, required by the updater
    stage = 'install';
    if (app.game.m) { // mid-match: don't reload under the player, install on next launch
      await CapacitorUpdater.next({ id: bundle.id });
      step(`${name} downloaded · close and reopen the app to play it`);
      app.ui.toast(`Update ${name} downloaded · close and reopen CricMobile to play it`, 4000);
    } else {
      step(`Installing ${name}…`);
      await CapacitorUpdater.set({ id: bundle.id }); // reloads the app straight into the new build
    }
  } catch (e) { console.warn('update failed', e); step(`Update failed at ${stage}: ${(e && e.message) || e}`); } // keep playing the current build
}
import { VERSION } from './version.js';
import { emptyStats } from './stats.js';
import { homeVenue } from './venues.js';
import { attach } from './manager.js';
import { setDetail } from './body.js';
import { ensureUids, newUid, setLook, readLook, lookColumns } from './players.js';
import { lookFor } from './looks.js';

const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { console.warn('save failed', k, e); if (window.app && !this.full) { this.full = true; window.app.ui.toast('This phone is out of space, so progress is not being saved', 4000); } return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { } },
};

const DEFAULT_SETTINGS = { diffBatPace: 'normal', diffBatSpin: 'normal', diffBowl: 'normal', quality: 'high', camera: 'broadcast', sound: true, loud: false, crowdNoise: false, pitchMarker: true, batAssist: false, trail: true, time: 'day', running: 'manual', catching: 'manual', replays: true, commentary: true, pickBatter: true, customFields: {} };
const KEYS = ['cm_settings', 'cm_teams', 'cm_match', 'cm_series', 'cm_modes', 'cm_stats', 'cm_manager'];

class App {
  constructor() {
    const saved = LS.get('cm_settings', {}), d = saved.difficulty; // older saves had one difficulty for everything
    this.settings = { ...DEFAULT_SETTINGS, ...(d ? { diffBatPace: d, diffBatSpin: d, diffBowl: d } : {}), ...saved };
    this.teams = LS.get('cm_teams', null) || buildDefaultTeams(); if (ensureUids(this.teams)) this.saveTeams();
    this.series = LS.get('cm_series', null);
    this.modes = LS.get('cm_modes', {}); this.stats = { ...emptyStats(), ...LS.get('cm_stats', {}) };
    this.mgr = LS.get('cm_manager', null); attach(this.teams, this.mgr);
    this.audio = createAudio(); this.audio.setLoud(this.settings.loud); this.audio.setOn(this.settings.sound); this.audio.setCrowd(this.settings.crowdNoise);
    this.initRenderer();
    this.stadium = new Stadium(this.scene, this.settings.quality, this.homeGround());
    this.ui = new UI(this);
    this.game = new Game({ renderer: this.renderer, scene: this.scene, camera: this.camera, stadium: this.stadium, audio: this.audio, ui: this.ui, settings: this.settings, getTeams: () => this.teams, save: () => this.saveMatch(), saveSettings: () => this.saveSettings() });
    this.ui.mainMenu();
    if (LS.get('cm_seen', '') !== VERSION) { if (LS.get('cm_settings', null) || this.stats.matches) this.ui.whatsNew(); LS.set('cm_seen', VERSION); } // not for brand new players
    if (oldInstall() && !LS.get('cm_oldsound', false)) { LS.set('cm_oldsound', true); this.ui.oldSound(); }
    this.last = performance.now();
    this.renderer.setAnimationLoop(() => this.frame());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.audio.sleep(); this.saveMatch(); } else this.audio.wake(); });
    const unlock = () => { this.audio.init(); };
    // iOS only lets audio start on touchend/click, not pointerdown
    for (const ev of ['pointerdown', 'touchend', 'click']) window.addEventListener(ev, unlock, { passive: true });
    const ld = document.getElementById('loading'); if (ld) ld.remove();
    this.updateStatus = 'Updates only work in the iPhone app';
    if (Capacitor.isNativePlatform()) this.checkUpdate();
  }
  homeGround() { const id = this.settings.fav || 'AUS'; return homeVenue(id, this.teams[id]); }
  initRenderer() {
    const q = this.bootQuality = this.settings.quality; setDetail(q);
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: q !== 'low', powerPreference: 'high-performance' });
    r.debug.checkShaderErrors = !__BUILD__; // checking makes the phone wait for every shader
    this.res = Math.min(window.devicePixelRatio, q === 'high' ? 2 : q === 'medium' ? 1.5 : 1); r.setPixelRatio(this.res); // >2x is invisible on a phone but heats it up
    r.setSize(innerWidth, innerHeight);
    r.shadowMap.enabled = q !== 'low'; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; // frame() asks for them
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.outputColorSpace = THREE.SRGBColorSpace;
    document.getElementById('app').prepend(r.domElement);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#c9dcf0', 250, 520);
    this.camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.3, 1200); // larger near plane = better depth precision, less flicker
    this.camera.position.set(0, 40, -120);
    const resize = () => { r.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); };
    window.addEventListener('resize', resize); window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  }
  // If the phone cannot hold a smooth rate in play, draw at a slightly lower resolution instead of stuttering
  adapt(ms) {
    if (ms > 200 || this.adaptOff) return; // a pause, not a slow frame
    const a = this.ad = this.ad || { n: 0, sum: 0 }; a.sum += ms; if (++a.n < 120) return;
    const avg = a.sum / a.n; a.n = a.sum = 0;
    if (a.was && avg > a.was * 0.93) { this.res = a.res; this.renderer.setPixelRatio(this.res); this.adaptOff = true; return; } // resolution was not the problem (low power mode, for one), so keep the sharp picture
    a.was = 0;
    if (avg > 20 && this.res > 1) { a.was = avg; a.res = this.res; this.res = Math.max(1, this.res - 0.25); this.renderer.setPixelRatio(this.res); }
  }
  frame() {
    // Frame cap to keep the phone cool: 30fps on menus, pause and between balls, 60fps from the run-up on (ProMotion screens would otherwise run 120)
    const idle = !this.game.m || this.game.paused || this.ui.onScreen;
    const calm = idle || (!this.game.meter && ['idle', 'aim', 'wait', 'cut'].includes(this.game.phase)); // nothing here needs quick timing
    const now = performance.now();
    if (now - this.last < (calm ? 1000 / 30 : 1000 / 60) - 2) return;
    if (this.ui.covered && !this.game.m) { this.last = now; return; } // a full page is on top, nothing to draw
    if (idle) this.ad = null; else if (!calm) this.adapt(now - this.last);
    let dt = (now - this.last) / 1000; this.last = now; dt = Math.min(dt, 1 / 20);
    if (this.game.m) { if (!this.game.paused) this.game.update(dt); else this.stadium.update(this.game.time, dt); }
    else {
      // menu flyover
      this.game.time += dt; this.stadium.update(this.game.time, dt);
      const t = this.game.time * 0.05;
      this.camera.position.set(Math.sin(t) * 58, 15 + Math.sin(t * 0.7) * 4, -10 + Math.cos(t) * 58);
      this.camera.lookAt(0, -7, -10); // the ground sits in the top half, above the menu
      if (this.camera.fov !== 50) { this.camera.fov = 50; this.camera.updateProjectionMatrix(); }
    }
    this.game.fx.update(this.game.paused ? 0 : dt, innerHeight * this.renderer.getPixelRatio() / (2 * Math.tan(this.camera.fov * Math.PI / 360)));
    this.scene.fog.color.set(this.stadium.fogCol || '#c9dcf0');
    const G = this.game; this.stadium.groundShadows(G.m ? [G.humans.values(), G.umpires] : [], !G.m || G.phase === 'replay' || G.camMode === 'follow');
    if (calm || (this.odd = !this.odd)) this.renderer.shadowMap.needsUpdate = true; // in play, redraw the shadows on every second frame: half the work, and too quick to notice
    this.renderer.render(this.scene, this.camera);
  }

  // ----- persistence -----
  saveSettings() { LS.set('cm_settings', this.settings); this.audio.setLoud(this.settings.loud); this.audio.setOn(this.settings.sound); this.audio.setCrowd(this.settings.crowdNoise); }
  saveTeams() { LS.set('cm_teams', this.teams); attach(this.teams, this.mgr); } // clubs in the manager career show edited looks too
  resetTeams() { // a career player survives a squad reset
    const c = this.modes.career, me = c && R.findPlayer(this.teams, c.pid);
    this.teams = buildDefaultTeams(); attach(this.teams, this.mgr); if (me && this.teams[c.tid]) { this.teams[c.tid].players.push(me); this.saveTeams(); } else LS.del('cm_teams');
  }
  saveModes() { LS.set('cm_modes', this.modes); }
  saveMgr() { if (this.restoring) return; if (this.mgr) LS.set('cm_manager', this.mgr); else LS.del('cm_manager'); attach(this.teams, this.mgr); }
  clearMgrMatch() { const m = LS.get('cm_match', null); if (m && m.ctx && m.ctx.mode === 'mgr') this.clearMatch(); }
  saveStats() { LS.set('cm_stats', this.stats); }
  backup() { const o = { app: 'cricmobile', v: 1 }; for (const k of KEYS) { const v = LS.get(k, null); if (v) o[k] = v; } return JSON.stringify(o); }
  restore(text) { try { const o = JSON.parse(text); if (o.app !== 'cricmobile') return false; this.restoring = true; for (const k of KEYS) if (o[k]) LS.set(k, o[k]); else LS.del(k); return true; } catch (e) { return false; } }
  saveMatch() { if (!this.restoring && this.game.m && !this.game.practice && !this.game.m.recorded) LS.set('cm_match', this.game.m); }
  loadMatch() { const m = LS.get('cm_match', null); return m && m.innings && m.innings[m.cur] && m.teamIds.every(t => this.teams[t]) && m.xi.flat().every(id => R.findPlayer(this.teams, id)) ? R.migrate(m) : null; }
  clearMatch() { LS.del('cm_match'); }

  checkUpdate() { return Capacitor.isNativePlatform() ? checkForUpdate(this) : Promise.resolve(); }
  saveSeries() { if (this.series) LS.set('cm_series', this.series); else LS.del('cm_series'); }
  recordSeriesMatch(m) {
    const s = this.series, f = s && s.id === m.seriesId && s.fixtures[m.seriesFix];
    if (f) { S.record(s, f, m, this.teams); this.saveSeries(); }
  }
  // building the players takes a moment, so say so rather than freezing on the last page
  loading(fn) {
    const el = document.createElement('div'); el.id = 'loading'; el.append(Object.assign(document.createElement('i'), { className: 'spin' }), 'Players walking out'); document.body.append(el);
    requestAnimationFrame(() => setTimeout(() => { try { fn(); } finally { el.remove(); } }, 0));
  }
  startMatch(m) { this.audio.init(); this.loading(() => { this.game.startMatch(m); this.saveMatch(); }); }
  resumeMatch() {
    const m = this.loadMatch(); if (!m) return;
    this.ui.clearScreens();
    this.audio.init();
    this.loading(() => this.game.startMatch(m));
  }
  startPractice(cfg) { this.audio.init(); this.loading(() => this.game.startPractice(cfg)); }

  // ----- import / export -----
  exportCSV() {
    const rows = [CSV_HEADER];
    for (const t of Object.values(this.teams)) for (const p of t.players)
      rows.push([t.id, p.name, p.num, p.age, p.role, p.bat, p.style, p.ovr, p.batSkill, p.bowlSkill, p.field, p.pos.T20, p.pos.ODI, p.pos.TEST, p.uid, p.shirt || '', ...lookColumns(p, t.id)].map(v => String(v).includes(',') ? `"${v}"` : v).join(','));
    return rows.join('\n');
  }
  importPlayers(text, replace) {
    text = (text || '').trim(); if (!text) return -1;
    try {
      if (text[0] === '{') {
        const obj = JSON.parse(text);
        for (const [id, t] of Object.entries(obj)) if (t.players) { this.teams[id] = t; for (const p of t.players) if (p.look) setLook(p, { ...lookFor({ ...p, look: null }, id), ...readLook(p.look) }, id); }
        ensureUids(this.teams);
        this.saveTeams(); return Object.values(obj).reduce((a, t) => a + (t.players ? t.players.length : 0), 0);
      }
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      const split = l => { const out = []; let cur = '', q = false; for (const c of l) { if (c === '"') q = !q; else if ((c === ',' || c === '\t' || c === ';') && !q) { out.push(cur.trim()); cur = ''; } else cur += c; } out.push(cur.trim()); return out; };
      let header = split(lines[0]).map(s => s.toLowerCase().replace(/[^a-z0-9]/g, '_'));
      let start = 1;
      if (!header.includes('name')) { header = CSV_HEADER.split(','); start = 0; }
      const idx = k => { const alts = { team: ['team', 'country', 'nation'], name: ['name', 'player'], number: ['number', 'num', 'no', 'shirt', 'shirt_no', 'jersey'], age: ['age'], role: ['role', 'player_role'], bat_hand: ['bat_hand', 'batting_hand', 'bats', 'bat'], bowl_style: ['bowl_style', 'bowling_style', 'style', 'bowling'], overall: ['overall', 'ovr', 'rating'], batting: ['batting', 'bat_skill', 'batting_skill', 'batting_rating'], bowling: ['bowling', 'bowl_skill', 'bowling_skill', 'bowling_rating'], fielding: ['fielding', 'field', 'fld'], t20_pos: ['t20_pos', 't20', 't20_position'], odi_pos: ['odi_pos', 'odi', 'odi_position'], test_pos: ['test_pos', 'test', 'test_position'], player_id: ['player_id', 'id', 'uid'], shirt_name: ['shirt_name', 'name_on_shirt'], height_cm: ['height_cm', 'height', 'height__cm_'], skin: ['skin', 'skin_colour', 'skin_color'], hair_style: ['hair_style', 'hair'], hair_colour: ['hair_colour', 'hair_color'] }[k] || [k]; for (const a of alts) { const i = header.indexOf(a); if (i >= 0) return i; } return -1; };
      const I = {}; for (const k of CSV_HEADER.split(',')) I[k] = idx(k);
      const roleMap = r => { r = (r || '').toUpperCase().replace(/[^A-Z]/g, ''); if (['BAT', 'BATTER', 'BATSMAN'].includes(r)) return 'BAT'; if (['WK', 'WICKETKEEPER', 'KEEPER', 'WKBAT', 'WICKETKEEPERBATTER'].includes(r)) return 'WK'; if (['BAR', 'BATAR', 'BATTINGALLROUNDER', 'BATALLROUND', 'BATALLROUNDER'].includes(r)) return 'BAR'; if (['BWAR', 'BOWLAR', 'BOWLINGALLROUNDER', 'BOWLALLROUND', 'BOWLALLROUNDER', 'AR', 'ALLROUNDER'].includes(r)) return 'BWAR'; if (['BOWL', 'BOWLER'].includes(r)) return 'BOWL'; return 'BAT'; };
      const styleMap = s => { s = (s || '-').toUpperCase().replace(/\s+/g, ''); const ok = ['RF', 'RFM', 'RM', 'LF', 'LFM', 'LM', 'OB', 'LB', 'SLA', 'LWS', '-']; if (ok.includes(s)) return s; if (s.includes('OFF')) return 'OB'; if (s.includes('LEG')) return 'LB'; if (s.includes('ORTHODOX')) return 'SLA'; if (s.includes('WRIST') || s.includes('CHINAMAN')) return 'LWS'; if (s.startsWith('LEFT') || s.startsWith('L')) return s.includes('MED') ? (s.includes('FAST') ? 'LFM' : 'LM') : 'LF'; if (s.startsWith('RIGHT') || s.startsWith('R')) return s.includes('MED') ? (s.includes('FAST') ? 'RFM' : 'RM') : 'RF'; return '-'; };
      const cleared = new Set(), done = new Set(); let n = 0;
      for (let li = start; li < lines.length; li++) {
        const f = split(lines[li]);
        const g = k => I[k] >= 0 ? f[I[k]] : undefined;
        const tid = (g('team') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); const name = g('name'); if (!tid || !name) continue;
        if (!this.teams[tid]) this.teams[tid] = { id: tid, name: tid, short: tid.slice(0, 3), cat: 'Custom', kit: ['#334', '#ccc', '#223'], cap: '#223', players: [] };
        const t = this.teams[tid];
        if (replace && !cleared.has(tid)) { t.players = []; cleared.add(tid); }
        const uid = (g('player_id') || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
        let p = (uid && t.players.find(x => x.uid === uid)) || t.players.find(x => x.name.toLowerCase() === name.toLowerCase() && !(uid && done.has(x))); // two people can share a name if they have their own IDs
        if (p && p.name !== name) { const l = lookFor(p, tid); p.name = name; setLook(p, l, tid); } // a new name keeps the old face
        if (!p) { p = { uid: uid || newUid(), id: tid + '_i' + Date.now().toString(36) + li, name, num: 0, age: 25, role: 'BAT', bat: 'R', style: '-', bowlHand: 'R', ovr: 70, batSkill: 70, bowlSkill: 10, field: 70, pos: { T20: 0, ODI: 0, TEST: 0 } }; t.players.push(p); }
        const num = v => { const x = parseInt(v, 10); return isNaN(x) ? undefined : x; };
        const set = (k, v) => { if (v !== undefined && v !== '') p[k] = v; };
        set('num', num(g('number'))); set('age', num(g('age')));
        if (g('role')) p.role = roleMap(g('role'));
        if (g('bat_hand')) p.bat = /^l/i.test(g('bat_hand')) ? 'L' : 'R';
        if (g('bowl_style')) { const st = styleMap(g('bowl_style')); if (st !== p.style) { p.style = st; p.bowlHand = styleHand(st); } }
        set('ovr', num(g('overall'))); set('batSkill', num(g('batting'))); set('bowlSkill', num(g('bowling'))); set('field', num(g('fielding')));
        const pos = { ...p.pos };
        if (num(g('t20_pos')) !== undefined) pos.T20 = num(g('t20_pos'));
        if (num(g('odi_pos')) !== undefined) pos.ODI = num(g('odi_pos'));
        if (num(g('test_pos')) !== undefined) pos.TEST = num(g('test_pos'));
        p.pos = pos; done.add(p);
        if (g('shirt_name') !== undefined) { if (g('shirt_name')) p.shirt = g('shirt_name').slice(0, 14); else delete p.shirt; }
        const lk = readLook({ cm: g('height_cm'), build: g('build'), skin: g('skin'), hs: g('hair_style'), hair: g('hair_colour'), beard: g('beard'), longSleeve: g('sleeves') });
        if (Object.keys(lk).length) setLook(p, { ...lookFor(p, tid), ...lk }, tid);
        n++;
      }
      this.saveTeams();
      return n;
    } catch (e) { console.error(e); return -1; }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  // let the loading screen appear before the heavy work starts
  requestAnimationFrame(() => setTimeout(() => {
    try { window.app = new App(); }
    catch (e) { const ld = document.getElementById('loading'); if (ld) ld.textContent = 'Something went wrong: ' + e.message; console.error(e); }
  }, 0));
});
