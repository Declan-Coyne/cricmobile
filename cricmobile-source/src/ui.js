// DOM user interface: menus, HUD, modals, editor
import { VENUES, COUNTRIES, homeVenue } from './venues.js';
import * as R from './rules.js';
import { ROLE_NAMES, STYLE_NAMES, isSpin, styleHand, CSV_HEADER, defaultXI, defaultKeeper } from './data.js';
import * as S from './series.js';
import { installHub } from './hub.js';
import * as C from './conditions.js';
import * as M from './modes.js';
import { recordMatch } from './stats.js';
import { installManager } from './mgrui.js';
import { VERSION, CHANGES } from './version.js';
import { oldInstall } from './audio.js';
import { deliveryTypes, deliverySpeeds } from './physics.js';

const $ = (s, r = document) => r.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null) continue;
    if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
};
// line icons, drawn in the text colour
const ICONS = {
  bat: '<path d="M14.5 3.5l6 6-9.5 9.5a3 3 0 0 1-4.2 0l-1.8-1.8a3 3 0 0 1 0-4.2z"/><path d="M5.5 18.5L3 21"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.900l-5.2 2.8 1-5.900L3.5 9.700l5.9-.8z"/>',
  chart: '<path d="M4 20V11M10 20V4M16 20v-6M21 20H3"/>',
  team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6"/><path d="M16 4.800a3.5 3.5 0 0 1 0 6.400M18 14.500c2 .8 3.2 2.7 3.5 5.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.500v3M12 18.500v3M2.5 12h3M18.5 12h3M5.3 5.300l2.1 2.100M16.6 16.600l2.1 2.100M18.7 5.300l-2.1 2.100M7.4 16.600l-2.1 2.1"/>',
  brief: '<rect x="3" y="7.5" width="18" height="12" rx="2.5"/><path d="M8.5 7.500V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1.500M3 12.500h18"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.500c.7-4.3 3.4-6.5 7.5-6.500s6.8 2.2 7.5 6.5"/>',
  cup: '<path d="M7.5 4h9v5.500a4.5 4.5 0 0 1-9 0zM7.5 5.500H4c0 3.5 1.5 5 4 5M16.5 5.500H20c0 3.5-1.5 5-4 5M12 14v3.500M8.5 20.500h7M9.5 17.500h5"/>',
};
const icon = n => h('span', { class: 'ico', html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[n]}</svg>` });
const LEVELS = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['legend', 'Legend']];
const fmtName = f => f === 'TEST' ? 'Test' : f;
const sur = n => { const p = n.split(' '); return p.length > 1 ? p.slice(1).join(' ') : n; };
const ovrClass = v => v >= 88 ? 'o-elite' : v >= 82 ? 'o-gold' : v >= 76 ? 'o-silver' : 'o-bronze';
// National flags as emoji (drawn by iOS, no image files). West Indies has no single flag, so it keeps its colour badge.
const FLAG_ISO = { AUS: 'AU', IND: 'IN', NZ: 'NZ', SA: 'ZA', PAK: 'PK', SL: 'LK', BAN: 'BD', AFG: 'AF', IRE: 'IE', ZIM: 'ZW', NED: 'NL', USA: 'US', CAN: 'CA', NAM: 'NA', NEP: 'NP', OMA: 'OM', UAE: 'AE', ITA: 'IT', PNG: 'PG', UGA: 'UG', HK: 'HK', KEN: 'KE', MAS: 'MY', SIN: 'SG', THA: 'TH', QAT: 'QA', KUW: 'KW', DEN: 'DK', GER: 'DE', JER: 'JE', BER: 'BM', VAN: 'VU', ENG: 'gbeng', SCO: 'gbsct' };
const flagFor = id => {
  const c = FLAG_ISO[id]; if (!c) return null;
  if (c.length > 2) return '\u{1F3F4}' + [...c].map(ch => String.fromCodePoint(0xE0000 + ch.charCodeAt(0))).join('') + '\u{E007F}'; // England / Scotland subdivision flags
  return String.fromCodePoint(...[...c].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65));
};

export class UI {
  constructor(app) {
    this.app = app;
    this.root = $('#ui');
    this.shotMode = 'drive';
    this.buildHUD();
    this.bindTouch();
  }
  get game() { return this.app.game; }
  get teams() { return this.app.teams; }

  // ================= generic =================
  clearScreens() { $('#screens').innerHTML = ''; $('#screens').style.display = 'none'; this.covered = this.onScreen = false; this._title = null; }
  screen(content, cls = '') {
    const s = $('#screens'), title = ((content.querySelector && content.querySelector('.hdr h1')) || {}).textContent, top = title && title === this._title ? s.scrollTop : 0;
    s.innerHTML = ''; s.style.display = 'flex'; this._title = title;
    const panel = h('div', { class: 'screen ' + cls }, content), home = cls === 'home';
    s.classList.toggle('see', home); this.onScreen = true; this.covered = !home; // a full page hides the ground, so the 3D view can rest
    s.append(panel); s.scrollTop = top; return panel; // choosing something on a page keeps your place
  }
  // one choice out of a few, side by side
  seg(opts, cur, fn) { return h('div', { class: 'sg' }, opts.map(([v, l]) => h('button', { class: cur === v ? 'sel' : '', 'aria-pressed': String(cur === v), onclick: () => fn(v) }, l))); }
  opt(label, control, note) { return h('div', { class: 'opt' }, h('div', { class: 'opt-l' }, label, note ? h('small', {}, note) : null), control); }
  group(title, ...kids) { return h('div', { class: 'section' }, title ? h('h3', {}, title) : null, h('div', { class: 'group' }, ...kids)); }
  link(ic, title, sub, fn) { return h('button', { class: 'lrow', onclick: fn }, ic ? icon(ic) : null, h('span', { class: 'lrow-m' }, h('b', {}, title), sub ? h('small', {}, sub) : null), h('i', { class: 'chev' }, '›')); }
  // ask before replacing a match that is still in progress
  replacing(go) { if (this.app.loadMatch()) this.confirm('Another match is in progress. Starting this one replaces it.', go); else go(); }
  modal(title, body, buttons = [], opts = {}) {
    const wrap = h('div', { class: 'modal-wrap' + (opts.top ? ' top' : '') });
    if (opts.hold) this.game.paused = true;
    const close = () => { wrap.remove(); if (opts.hold) this.game.paused = false; };
    const m = h('div', { class: 'modal ' + (opts.cls || '') }, title ? h('h2', {}, title) : null, body,
      buttons.length ? h('div', { class: 'btn-row' }, buttons.map(b => h('button', { class: 'btn ' + (b.cls || ''), onclick: () => { if (!b.keep) close(); b.fn && b.fn(); } }, b.label))) : null);
    wrap.append(m); $('#modals').append(wrap);
    return { close, el: m };
  }
  toast(text, ms = 1600) {
    const t = h('div', { class: 'toast' }, text); $('#modals').append(t); setTimeout(() => t.remove(), ms);
  }
  teamBadge(t, size = 44) {
    const box = `width:${size}px;height:${size}px;`;
    if (t.logo) return h('div', { class: 'badge', style: box + `background:#fff center/cover no-repeat url(${t.logo})` });
    const flag = flagFor(t.id);
    if (flag) return h('div', { class: 'badge', style: box + `background:${t.kit[0]};font-size:${Math.round(size * 0.6)}px` }, h('span', { style: 'line-height:1;text-shadow:none' }, flag));
    return h('div', { class: 'badge', style: `width:${size}px;height:${size}px;background:linear-gradient(135deg, ${t.kit[0]} 0 55%, ${t.kit[1]} 55% 100%);font-size:${size * 0.3}px` }, h('span', {}, t.short));
  }

  // ================= main menu =================
  mainMenu() {
    this.app.game.stop();
    this.showHUD(false);
    const sv = this.app.loadMatch(), md = this.app.modes, sr = this.app.series, ca = md.career && M.careerPlayer(md.career, this.teams);
    const inn = sv && sv.innings[sv.cur], T = this.teams;
    const nav = (ic, label, fn) => h('button', { onclick: fn }, icon(ic), h('span', {}, label));
    this.screen([
      h('button', { class: 'help-b', 'aria-label': 'How to play', onclick: () => this.howToPlay() }, '?'),
      h('div', { class: 'logo' }, h('div', {}, 'CRIC', h('b', {}, 'MOBILE'))),
      h('div', { class: 'home-b' },
        sv ? h('button', { class: 'cta', onclick: () => this.app.resumeMatch() }, h('small', {}, 'Continue match'), h('b', {}, `${T[sv.teamIds[inn.bat]].name} ${R.score(inn.runs, inn.wkts)}`), h('span', {}, `v ${T[sv.teamIds[inn.bowl]].name} · ${fmtName(sv.format)} · ${R.oversStr(inn.balls)} overs`)) : null,
        h('button', { class: 'cta' + (sv ? ' alt' : ''), onclick: () => this.setupFormat() }, h('b', {}, sv ? 'New match' : 'Play a match'), h('span', {}, 'T20, ODI or Test')),
        h('div', { class: 'group' },
          this.link('brief', 'Manager career', this.app.mgr ? this.mgrLine() : 'Run a club', () => this.mgrHome()),
          this.link('user', 'Player career', ca ? `${ca.name}, rated ${M.careerOvr(ca)}` : 'Create your own cricketer', () => this.careerHub()),
          this.link('cup', 'Tournaments', sr ? `${sr.name}${sr.done ? ', finished' : ''}` : 'World Cups, series and leagues', () => sr ? this.seriesHub() : this.seriesSetup())),
        h('nav', { class: 'nav' }, nav('bat', 'Nets', () => this.practiceSetup()), nav('star', 'Challenges', () => this.challenges()), nav('chart', 'Records', () => this.recordsScreen()), nav('team', 'Teams', () => this.teamsScreen()), nav('gear', 'Settings', () => this.settingsScreen()))),
    ], 'home');
  }

  howToPlay() {
    this.modal('How to play', h('div', { class: 'help' },
      h('h3', {}, 'Batting'),
      h('p', {}, 'Pick a shot type: DEFEND, GROUND, SWEEP or LOFT. Swipe as the ball arrives, in the direction you want to hit it on screen. Down (towards you) is straight back past the bowler, left and right are the two sides, up goes behind the wicket.'),
      h('p', {}, 'Timing comes first, but the shot has to suit the ball. Cut and pull short balls, drive full ones, play straight to straight ones. Sweep slow, full spin. Sweep almost straight up for a ramp. Do not swipe at all to leave the ball.'),
      h('p', {}, 'New batters are nervous and have a smaller timing window. The bar under the name shows confidence growing.'),
      h('h3', {}, 'Running'),
      h('p', {}, 'After you hit it, tap RUN for each run and tap it again mid-run to call another. BACK sends the batters back if they are not too far down. The panel shows both batters crossing (gold is the one who hit it) and the throw coming in, with the danger end in red. DIVE lights up near the crease and gets you home quicker, but go too early and you fall short, and you cannot run again until the batter is up. You can be run out. Settings has automatic running if you prefer.'),
      h('h3', {}, 'Bowling'),
      h('p', {}, 'Choose the ball, then its speed, and drag anywhere to move the pitch marker (right up for a yorker, well short for a bouncer), press BOWL, then tap when the needle is in the green. The far-right red is a no-ball. Tired bowlers lose pace and accuracy, so watch the bar next to their name.'),
      h('p', {}, 'Each bowler keeps their marker and side of the wicket until you change them. Tap Field for presets or to place your own. In limited overs only 2 fielders may be outside the ring in the powerplay, then 4 (ODI) or 5.'),
      h('h3', {}, 'Catching and reviews'),
      h('p', {}, 'When the ball is in the air to one of your fielders, tap as the white ring closes on the gold one. If an LBW goes against you, tap REVIEW before the next ball. Umpires do get some wrong.'),
      h('h3', {}, 'Conditions'),
      h('p', {}, 'Green pitches seam, dust bowls spin, cracked ones misbehave. Overcast skies help swing. Test pitches wear every day.'),
      h('h3', {}, 'Manager career'),
      h('p', {}, 'Run one of 16 clubs. Sign players in the transfer windows, at the auction or on free transfers, keep wages under the limit, train and develop youngsters, and meet the board\'s targets. Play each match yourself, coach it from the dugout, or take the instant result.'),
      h('h3', {}, 'Other'),
      h('p', {}, 'Tap during play to speed it up or skip a replay. Pause (top right) has the scorecard, match centre, declarations and simulating overs. Matches save after every ball.'),
    ), [{ label: 'Got it', cls: 'gold' }], { cls: 'wide' });
  }

  // ================= match setup =================
  setupFormat(keep) {
    const S0 = this.app.settings, L = S0.last || {}, oversOpts = { T20: [2, 5, 10, 20], ODI: [10, 20, 30, 50], TEST: [] }, ok = id => this.playable(this.teams[id]);
    if (!keep || !this.setup) {
      const format = oversOpts[L.format] ? L.format : 'T20', user = ok(L.user) ? L.user : ok(S0.fav) ? S0.fav : 'AUS';
      this.setup = { format, overs: oversOpts[format].includes(L.overs) ? L.overs : format === 'TEST' ? null : format === 'ODI' ? 50 : 20, time: C.TIMES[L.time] ? L.time : 'day', pitch: C.PITCHES[L.pitch] ? L.pitch : 'balanced', weather: C.WEATHER[L.weather] ? L.weather : 'clear', user, opp: ok(L.opp) && L.opp !== user ? L.opp : null, venue: VENUES[L.venue] ? L.venue : '', back: null, ctx: null, focus: null, locked: false };
    }
    const st = this.setup, set = o => { Object.assign(st, o); this.setupFormat(true); };
    if (!st.opp) st.opp = this.otherTeam(st.user);
    const names = o => Object.entries(o).map(([k, v]) => [k, v.name]);
    this.screen(h('div', {},
      this.header('New match', () => this.mainMenu()),
      this.versus(st, st.format, set),
      this.group('Match',
        this.opt('Format', this.seg([['T20', 'T20'], ['ODI', 'ODI'], ['TEST', 'Test']], st.format, f => set({ format: f, overs: f === 'TEST' ? null : f === 'ODI' ? 50 : 20 }))),
        st.format !== 'TEST' ? this.opt('Overs', this.seg(oversOpts[st.format].map(o => [o, String(o)]), st.overs, o => set({ overs: o }))) : null,
        this.opt('Difficulty', this.quickDiff(() => this.setupFormat(true)))),
      h('div', { class: 'section' }, h('div', { class: 'group' },
        h('button', { class: 'lrow', onclick: () => this.groundPicker(st.venue, st.user, v => set({ venue: v }), () => set({})) }, h('span', { class: 'lrow-m' }, h('b', {}, 'Ground'), h('small', {}, `${VENUES[this.groundFor(st)].name}${st.venue ? '' : ' (home)'}`)), h('i', { class: 'chev' }, '›')),
        h('button', { class: 'lrow', 'aria-expanded': String(!!st.more), onclick: () => set({ more: !st.more }) }, h('span', { class: 'lrow-m' }, h('b', {}, 'Conditions'), h('small', {}, `${C.PITCHES[st.pitch].name} pitch, ${C.WEATHER[st.weather].name.toLowerCase()}${st.format === 'TEST' ? '' : ', ' + C.TIMES[st.time].toLowerCase()}`)), h('i', { class: 'chev' + (st.more ? ' open' : '') }, '›')),
        st.more ? h('div', { class: 'more' },
          h('h4', {}, 'Pitch'), this.chipRow(names(C.PITCHES), st.pitch, v => set({ pitch: v })), h('p', { class: 'note' }, C.PITCHES[st.pitch].desc),
          h('h4', {}, 'Sky'), this.chipRow(names(C.WEATHER), st.weather, v => set({ weather: v })), h('p', { class: 'note' }, C.WEATHER[st.weather].desc),
          st.format !== 'TEST' ? [h('h4', {}, 'Time'), this.chipRow(Object.entries(C.TIMES), st.time, v => set({ time: v }))] : null) : null)),
      h('div', { class: 'bottom-bar' }, h('button', { class: 'btn', onclick: () => this.lineup() }, 'Line-up'), h('button', { class: 'btn gold wide', onclick: () => this.replacing(() => this.toss()) }, 'Play')),
    ));
  }
  // the ground a match is played on: the one picked, or the user's home
  groundFor(st) { return VENUES[st.venue] ? st.venue : homeVenue(st.user, this.teams[st.user]); }
  // a little plan of a ground: taller stands are drawn thicker, covered ones brighter
  groundPlan(v) {
    const W = { '.': 0, b: 5, s: 5, m: 8, d: 11, D: 14, t: 17, p: 8 }, P = (r, a) => `${(40 + Math.cos(a) * r).toFixed(1)} ${(40 - Math.sin(a) * r).toFixed(1)}`; let s = '';
    [...v.plan].forEach((k, i) => { const w = W[k]; if (!w) return; const a = Math.PI / 2 + (i - 0.5) * Math.PI / 12, b = a + Math.PI / 12 - 0.02, r = 21, q = r + w, c = k === 'b' ? '#4d8a35' : k === 'p' ? v.pav || '#a4553c' : v.seats[i % v.seats.length]; s += `<path fill="${c}" d="M${P(r, a)}A${r} ${r} 0 0 0 ${P(r, b)}L${P(q, b)}A${q} ${q} 0 0 1 ${P(q, a)}Z"/>`; if (v.roof && v.roof[k] && w > 6) s += `<path fill="none" stroke="${v.rc}" stroke-width="2.4" d="M${P(q - 1, a)}A${q} ${q} 0 0 0 ${P(q - 1, b)}"/>`; });
    const e = h('span', { class: 'plan' }); e.innerHTML = `<svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="20" fill="${v.dry ? '#5f9a3a' : '#459336'}"/><rect x="38.8" y="35" width="2.4" height="10" fill="#d9c79a"/>${s}</svg>`; return e; // built only from venues.js
  }
  groundPicker(cur, user, pick, back) {
    const home = homeVenue(user, this.teams[user]), tile = (id, v, name, sub) => h('button', { class: 'ground ' + ((cur || '') === id ? 'sel' : ''), onclick: () => pick(id) }, this.groundPlan(v), h('span', {}, h('b', {}, name), h('small', {}, sub)));
    const by = {}; for (const [id, v] of Object.entries(VENUES)) (by[v.c] = by[v.c] || []).push([id, v]);
    this.screen(h('div', {}, this.header('Ground', back),
      h('div', { class: 'section' }, h('div', { class: 'grounds' }, tile('', VENUES[home], 'Home ground', VENUES[home].name), h('button', { class: 'ground', onclick: () => { const L = Object.keys(VENUES); pick(L[(Math.random() * L.length) | 0]); } }, h('span', { class: 'plan q' }, '?'), h('span', {}, h('b', {}, 'Surprise me'), h('small', {}, 'Any ground'))))),
      Object.entries(COUNTRIES).filter(([c]) => by[c]).map(([c, n]) => h('div', { class: 'section' }, h('h3', {}, n), h('div', { class: 'grounds' }, by[c].map(([id, v]) => tile(id, v, v.name, v.city)))))));
  }
  playable(t) { return !!t && t.players.length >= 11; }
  otherTeam(id) { const L = this.catIds((this.teams[id] || {}).cat || 'Custom').filter(x => x !== id && this.playable(this.teams[x])); return L.find(x => x === 'IND') || L.find(x => x === 'AUS') || L[0] || Object.keys(this.teams).find(x => x !== id && this.playable(this.teams[x])); }
  // your side against theirs, tap either to change it
  versus(st, fmt, set, ids) {
    const side = (key, label) => { const t = this.teams[st[key]]; return h('button', { class: 'side', onclick: () => this.teamPicker(label, { cur: st[key], not: key === 'opp' ? st.user : null, fmt, ids }, id => { const o = { [key]: id }; if (key === 'user' && (id === st.opp || (!ids && this.teams[id].cat !== this.teams[st.opp].cat))) o.opp = ids ? ids.find(x => x !== id) : this.otherTeam(id); set(o); }, () => set({})) }, h('small', {}, label), this.teamBadge(t, 60), h('b', {}, t.name), h('span', {}, `Rated ${this.teamOvr(t, fmt)}`)); };
    return h('div', { class: 'versus' }, side('user', 'Your team'), st.opp ? [h('i', {}, 'v'), side('opp', 'Opponent')] : null);
  }
  teamPicker(title, o, pick, back) {
    const all = o.ids || Object.keys(this.teams); let cat = (this.teams[o.not || o.cur] || {}).cat || 'Custom';
    const render = () => {
      const cats = [...new Set(all.map(id => this.teams[id].cat || 'Custom'))];
      this.screen(h('div', {}, this.header(title, back),
        cats.length > 1 ? h('div', { class: 'chips scroll' }, cats.map(c => h('button', { class: 'chip ' + (c === cat ? 'sel' : ''), onclick: () => { cat = c; render(); } }, c))) : null,
        h('div', { class: 'team-grid' }, all.filter(id => (this.teams[id].cat || 'Custom') === cat).map(id => {
          const t = this.teams[id], off = id === o.not || !this.playable(t);
          return h('button', { class: 'team-tile ' + (o.cur === id ? 'sel' : '') + (off ? ' dis' : ''), onclick: () => { if (off) { if (id !== o.not) this.toast('This team needs at least 11 players'); return; } pick(id); } }, this.teamBadge(t, 40), h('span', {}, t.name), h('small', {}, t.players.length ? String(this.teamOvr(t, o.fmt)) : '-'));
        }))));
    };
    render();
  }
  catChips(cur, fn) {
    const cats = [...new Set(Object.values(this.teams).map(t => t.cat || 'Custom'))];
    return h('div', { class: 'chips scroll' }, cats.map(c => h('button', { class: 'chip ' + (c === cur ? 'sel' : ''), onclick: () => fn(c) }, c)));
  }
  catIds(cat) { return Object.keys(this.teams).filter(id => (this.teams[id].cat || 'Custom') === cat); }
  diffRows(after) {
    const s = this.app.settings;
    return [['diffBatPace', 'Batting v pace'], ['diffBatSpin', 'Batting v spin'], ['diffBowl', 'Bowling']].map(([k, label]) => this.opt(label, this.seg(LEVELS, s[k] || 'normal', v => { s[k] = v; this.app.saveSettings(); after(); })));
  }
  // one level for everything; Settings can set batting and bowling apart
  quickDiff(after) {
    const s = this.app.settings, same = s.diffBatPace === s.diffBatSpin && s.diffBatSpin === s.diffBowl;
    return h('div', {}, this.seg(LEVELS, same ? s.diffBowl : null, v => { s.diffBatPace = s.diffBatSpin = s.diffBowl = v; this.app.saveSettings(); after(); }), same ? null : h('small', { class: 'hint' }, 'Set separately in Settings'));
  }
  header(title, back) {
    return h('div', { class: 'hdr' }, back ? h('button', { class: 'icon-btn', onclick: back }, '‹') : h('span'), h('h1', {}, title), h('span'));
  }
  teamOvr(t, fmt) {
    const xi = this.defaultXI(t, fmt);
    const ps = xi.map(id => t.players.find(p => p.id === id));
    return ps.length ? Math.round(ps.reduce((a, p) => a + p.ovr, 0) / ps.length) : 0;
  }
  defaultXI(t, fmt) { return defaultXI(t, fmt); }
  defaultKeeper(t, xi, fmt) { return defaultKeeper(t, xi, fmt); }
  saveDefaultXI(t, fmt, xi, keeper) {
    for (const p of t.players) p.pos[fmt] = 0;
    xi.forEach((id, i) => t.players.find(p => p.id === id).pos[fmt] = i + 1);
    t.keepers = { ...t.keepers, [fmt]: keeper };
    this.app.saveTeams(); this.toast(`Default ${fmt === 'TEST' ? 'Test' : fmt} XI saved`);
  }
  // edit = { tid, fmt } edits a team's saved default XI instead of picking one for a match
  lineup(edit) {
    const st = edit ? { user: edit.tid, format: edit.fmt } : this.setup; const t = this.teams[st.user];
    const key = st.user + st.format; if (edit || st.xiFor !== key) { st.xi = this.defaultXI(t, st.format); st.keeper = this.defaultKeeper(t, st.xi, st.format); st.xiFor = key; }
    let selected = null;
    const render = () => {
      const P = id => t.players.find(p => p.id === id);
      const row = (p, i, inXI) => h('div', { class: 'p-row ' + (selected === p.id ? 'sel' : '') + (inXI ? '' : ' bench'), onclick: () => {
        if (!selected) { selected = p.id; render(); return; }
        if (selected === p.id) { selected = null; render(); return; }
        const a = st.xi.indexOf(selected), b = st.xi.indexOf(p.id);
        if (a >= 0 && b >= 0) { st.xi[a] = p.id; st.xi[b] = selected; }
        else if (a >= 0) st.xi[a] = p.id; else if (b >= 0) st.xi[b] = selected;
        if (!st.xi.includes(st.keeper)) st.keeper = this.defaultKeeper(t, st.xi, st.format);
        selected = null; render();
      } },
        h('span', { class: 'p-num' }, inXI ? String(i + 1) : '-'),
        h('div', { class: 'p-main' }, h('b', {}, p.name + (st.keeper === p.id ? ' †' : '') + (inXI && i === 0 ? '' : '')), h('small', {}, `${ROLE_NAMES[p.role]} · ${p.bat}HB · ${p.style === '-' ? 'does not bowl' : p.style}`)),
        h('span', { class: 'mini' }, 'BAT ' + p.batSkill), h('span', { class: 'mini' }, 'BWL ' + p.bowlSkill),
        h('span', { class: 'ovr ' + ovrClass(p.ovr) }, String(p.ovr)));
      const bench = t.players.filter(p => !st.xi.includes(p.id));
      this.screen(h('div', {},
        this.header(t.name + (edit ? ` ${fmtName(st.format)} XI` : ' XI'), () => edit ? this.squadScreen(edit.tid, edit.fmt) : st.back ? st.back() : this.setupFormat(true)),
        h('div', { class: 'note' }, 'Tap two players to swap them. † keeps wicket.'),
        h('div', { class: 'list' }, st.xi.map((id, i) => row(P(id), i, true))),
        h('div', { class: 'section' }, h('h3', {}, 'Wicket-keeper'),
          h('select', { class: 'sel-input', onchange: e => { st.keeper = e.target.value; render(); } }, st.xi.map(id => { const o = h('option', { value: id }, P(id).name); if (id === st.keeper) o.selected = true; return o; }))),
        h('h3', { class: 'sub' }, 'Bench'),
        h('div', { class: 'list' }, bench.map(p => row(p, 0, false))),
        edit ? h('div', { class: 'bottom-bar' }, h('button', { class: 'btn gold wide', onclick: () => { this.saveDefaultXI(t, st.format, st.xi, st.keeper); this.squadScreen(edit.tid, edit.fmt); } }, 'Save default XI'))
          : h('div', { class: 'bottom-bar' }, h('button', { class: 'btn', onclick: () => this.saveDefaultXI(t, st.format, st.xi, st.keeper) }, 'Save as default'), h('button', { class: 'btn gold wide', onclick: () => st.back ? this.toss(true) : this.replacing(() => this.toss(true)) }, 'Go to the toss')),
      ));
    };
    render();
  }
  toss(picked) {
    const st = this.setup, key = st.user + st.format;
    if (!st.locked && st.xiFor !== key) { const t = this.teams[st.user]; st.xi = this.defaultXI(t, st.format); st.keeper = this.defaultKeeper(t, st.xi, st.format); st.xiFor = key; }
    const opp = this.teams[st.opp];
    st.oppXI = this.defaultXI(opp, st.format); st.oppKeeper = this.defaultKeeper(opp, st.oppXI, st.format);
    const doToss = (call) => {
      const res = Math.random() < 0.5 ? 'Heads' : 'Tails';
      const won = res === call;
      const coin = h('div', { class: 'coin spin' }, res === 'Heads' ? 'H' : 'T');
      if (won) {
        this.modal('You won the toss!', h('div', { class: 'center' }, coin, h('p', {}, `It's ${res}. What will you do?`)), [
          { label: 'Bat first', cls: 'gold', fn: () => this.begin(true) },
          { label: 'Bowl first', fn: () => this.begin(false) },
        ]);
      } else {
        const batFirst = Math.random() < (st.format === 'TEST' ? 0.75 : 0.5);
        this.modal(opp.name + ' won the toss', h('div', { class: 'center' }, coin, h('p', {}, `It's ${res}. ${opp.name} elect to ${batFirst ? 'bat' : 'bowl'} first.`)), [
          { label: 'Start match', cls: 'gold', fn: () => this.begin(!batFirst) },
        ]);
      }
    };
    this.screen(h('div', {},
      this.header('Toss', () => st.locked ? st.back() : picked ? this.lineup() : this.setupFormat(true)),
      h('div', { class: 'toss' },
        h('div', { class: 'vs' }, this.teamBadge(this.teams[st.user], 70), h('b', {}, 'vs'), this.teamBadge(opp, 70)),
        h('p', { class: 'note' }, `${VENUES[this.groundFor(st)].name}. ${st.format === 'TEST' ? 'Test match' : st.format + ', ' + st.overs + ' overs'}. ${C.PITCHES[st.pitch || 'balanced'].name} pitch, ${C.WEATHER[st.weather || 'clear'].name.toLowerCase()}`),
        h('p', { class: 'big-note' }, 'Your call'),
        h('div', { class: 'btn-row' }, h('button', { class: 'btn big gold', onclick: () => doToss('Heads') }, 'Heads'), h('button', { class: 'btn big', onclick: () => doToss('Tails') }, 'Tails')),
      )));
  }
  begin(userBatsFirst) {
    const st = this.setup;
    this.app.settings.time = st.time; if (!st.ctx && !st.back) { this.app.settings.fav = st.user; this.app.settings.last = { format: st.format, overs: st.overs, time: st.time, pitch: st.pitch, weather: st.weather, user: st.user, opp: st.opp, venue: st.venue || '' }; } this.app.saveSettings();
    const cfg = { format: st.format, overs: st.overs, teamA: st.user, teamB: st.opp, xiA: st.xi, xiB: st.oppXI, keeperA: st.keeper, keeperB: st.oppKeeper, userTeam: 0, difficulty: st.difficulty, pitch: st.pitch, weather: st.weather, time: st.format === 'TEST' ? 'day' : st.time, ctx: st.ctx, focus: st.focus, venue: this.groundFor(st) };
    const m = R.newMatch(cfg, this.teams); if (st.intent) m.intent = st.intent;
    if (st.seriesFix != null) { m.seriesFix = st.seriesFix; m.seriesId = this.app.series.id; }
    m.toss = { userBatsFirst };
    R.startInnings(m, userBatsFirst ? 0 : 1);
    this.clearScreens();
    this.app.startMatch(m);
  }

  // ================= series & tournaments =================
  seriesSetup() {
    const st = { key: 'TEST', count: 5 };
    const render = (o = {}) => {
      Object.assign(st, o);
      const c = S.COMPS[st.key], ps = S.participants(st.key, this.teams).filter(id => this.playable(this.teams[id])), fav = this.app.settings.fav;
      if (!ps.includes(st.user)) st.user = ps.includes(fav) ? fav : ps.includes('AUS') ? 'AUS' : ps[0];
      if (c.bilateral && (!ps.includes(st.opp) || st.opp === st.user)) st.opp = ps.find(id => id !== st.user && id === 'IND') || ps.find(id => id !== st.user);
      if (c.bilateral && !c.bilateral.includes(st.count)) st.count = c.dflt;
      this.screen(h('div', {},
        this.header('Tournaments', () => this.mainMenu()),
        h('div', { class: 'section' }, h('div', { class: 'comps' }, Object.entries(S.COMPS).map(([k, v]) => h('button', { class: 'card-btn ' + (st.key === k ? 'sel' : ''), onclick: () => render({ key: k }) }, h('b', {}, v.name), h('small', {}, R.FORMATS[v.format].name))))),
        c.note ? h('p', { class: 'note' }, c.note) : null,
        c.bilateral ? this.group(null, this.opt('Matches', this.seg(c.bilateral.map(n => [n, String(n)]), st.count, n => render({ count: n })))) : null,
        this.versus({ user: st.user, opp: c.bilateral ? st.opp : null }, c.format, render, ps),
        h('div', { class: 'bottom-bar' }, h('button', { class: 'btn gold wide', onclick: () => { this.app.series = S.newSeries(st.key, st.user, st.opp, st.count, this.teams); this.app.saveSeries(); this.seriesHub(); } }, c.bilateral ? 'Start series' : 'Start tournament')),
      ));
    };
    render();
  }
  seriesHub() {
    const s = this.app.series; if (!s) return this.seriesSetup();
    this.app.game.stop(); this.showHUD(false);
    const T = this.teams;
    const idx = S.advance(s, T); this.app.saveSeries();
    const f = idx >= 0 ? s.fixtures[idx] : null;
    if (f && !f.pitch) { f.pitch = M.randomPitch(); f.weather = M.randomWeather(); f.time = s.format === 'TEST' ? 'day' : ['day', 'daynight', 'night'][idx % 3]; this.app.saveSeries(); }
    const short = id => T[id] ? T[id].short : S.refLabel(id);
    const statLine = x => `${x.r} runs (HS ${x.hs}) · ${x.w} wkts`;
    const quit = () => { this.app.series = null; this.app.saveSeries(); this.mainMenu(); };
    const play = () => {
      const go = () => { this.setup = { format: s.format, overs: s.overs, time: f.time, pitch: f.pitch, weather: f.weather, user: s.user, opp: f.a === s.user ? f.b : f.a, venue: homeVenue(f.a, T[f.a], idx), seriesFix: idx, back: () => this.seriesHub() }; this.lineup(); };
      this.replacing(go);
    };
    const sim = () => { const m = S.simFixture(s, f, T); S.record(s, f, m, T); this.app.saveSeries(); this.toast(f.res.text, 2500); this.seriesHub(); };
    const parts = [this.header(s.name, () => this.mainMenu())];
    if (s.bilateral) { const { w, d } = S.seriesScore(s); parts.push(h('p', { class: 'center big-note' }, `${T[s.user].short} ${w[s.user]} - ${w[s.opp]} ${T[s.opp].short}` + (d ? ` · ${d} drawn` : ''))); }
    if (s.done) {
      const champ = s.champion && T[s.champion];
      parts.push(h('div', { class: 'section center' }, champ ? this.teamBadge(champ, 70) : null,
        h('p', { class: 'big-note' }, s.bilateral ? (champ ? `${champ.name} win the series` : 'Series drawn') : `${champ.name} are champions!`),
        s.pos ? h('div', { class: 'pom' }, h('small', {}, 'Player of the Series'), h('b', {}, s.stats[s.pos].name), h('span', {}, statLine(s.stats[s.pos]))) : null));
    } else {
      parts.push(h('div', { class: 'section' }, h('h3', {}, 'Next · ' + f.name),
        h('div', { class: 'vs' }, this.teamBadge(T[f.a], 56), h('b', {}, 'vs'), this.teamBadge(T[f.b], 56)),
        h('p', { class: 'note center' }, `${C.PITCHES[f.pitch].name} pitch, ${C.WEATHER[f.weather].name.toLowerCase()}, ${C.TIMES[f.time].toLowerCase()}`),
        h('div', { class: 'btn-row' }, h('button', { class: 'btn gold', onclick: play }, 'Play'), h('button', { class: 'btn', onclick: sim }, 'Simulate'))));
    }
    // points tables of the latest group stage
    for (let i = s.stage; i >= 0; i--) if (s.groups[i]) {
      for (const g of Object.keys(s.groups[i])) {
        const tb = h('table', { class: 'card' }, h('tr', {}, ['Team', 'P', 'W', 'L', 'NR', 'Pts', 'NRR'].map(x => h('th', {}, x))));
        S.table(s, i, g).forEach((r, k) => tb.append(h('tr', { style: r.id === s.user ? 'font-weight:800;color:var(--gold)' : '' }, h('td', {}, `${k + 1}. ${short(r.id)}`), ...[r.p, r.w, r.l, r.nr, r.pts, (r.nrr >= 0 ? '+' : '') + r.nrr.toFixed(2)].map(x => h('td', {}, String(x))))));
        parts.push(h('h3', { class: 'sub' }, S.COMPS[s.key].stages[i].name + (Object.keys(s.groups[i]).length > 1 ? ' · Group ' + g : '')), tb);
      }
      break;
    }
    const ko = s.fixtures.filter(x => x.ko);
    if (ko.length) parts.push(h('h3', { class: 'sub' }, 'Knockouts'), h('div', { class: 'list' }, ko.map(x => h('div', { class: 'p-row' }, h('div', { class: 'p-main' }, h('b', {}, `${x.name}: ${short(x.a)} v ${short(x.b)}`), h('small', {}, x.done ? x.res.score + ' · ' + x.res.text : 'To be played'))))));
    const done = s.fixtures.filter(x => x.done && !x.ko).slice(-8).reverse();
    if (done.length) parts.push(h('h3', { class: 'sub' }, 'Latest results'), h('div', { class: 'list' }, done.map(x => h('div', { class: 'p-row' }, h('div', { class: 'p-main' }, h('b', {}, `${short(x.a)} v ${short(x.b)} · ${x.name}`), h('small', {}, x.res.score + ' · ' + x.res.text))))));
    const lead = (k, fmt) => Object.values(s.stats).sort((a, b) => b[k] - a[k]).slice(0, 5).filter(x => x[k] > 0).map(x => h('div', { class: 'ln' }, h('span', {}, `${x.name} (${short(x.team)})`), h('b', {}, fmt(x))));
    if (Object.keys(s.stats).length) parts.push(h('h3', { class: 'sub' }, 'Most runs'), h('div', {}, lead('r', x => `${x.r} (HS ${x.hs})`)), h('h3', { class: 'sub' }, 'Most wickets'), h('div', {}, lead('w', x => `${x.w} wkts · ${x.rc} runs`)));
    parts.push(h('div', { class: 'section btn-col' }, s.done ? h('button', { class: 'btn gold', onclick: quit }, 'Finish') : h('button', { class: 'btn danger', onclick: () => this.confirm('Abandon this series?', quit) }, 'Abandon series')));
    this.screen(h('div', {}, parts));
  }

  // ================= practice =================
  practiceSetup() {
    const st = { mode: 'bat', userTeam: this.playable(this.teams[this.app.settings.fav]) ? this.app.settings.fav : 'AUS', oppTeam: this.app.settings.fav === 'IND' ? 'AUS' : 'IND', more: false, user: null, opp: null, pitch: 'balanced', weather: 'clear' };
    const render = () => {
      const ut = this.teams[st.userTeam], ot = this.teams[st.oppTeam];
      const users = ut.players.filter(p => st.mode === 'bat' ? true : p.style !== '-').sort((a, b) => (st.mode === 'bat' ? b.batSkill - a.batSkill : b.bowlSkill - a.bowlSkill));
      const opps = ot.players.filter(p => st.mode === 'bat' ? p.style !== '-' : true).sort((a, b) => (st.mode === 'bat' ? b.bowlSkill - a.bowlSkill : b.batSkill - a.batSkill));
      if (!users.find(p => p.id === st.user)) st.user = users[0].id;
      if (!opps.find(p => p.id === st.opp)) st.opp = opps[0].id;
      const sel = (list, key, skill) => h('select', { class: 'sel-input', onchange: e => { st[key] = e.target.value; } }, list.map(p => { const o = h('option', { value: p.id }, `${p.name} (${skill(p)})`); if (p.id === st[key]) o.selected = true; return o; }));
      const teamSel = (key) => h('select', { class: 'sel-input', onchange: e => { st[key] = e.target.value; render(); } }, Object.values(this.teams).filter(t => this.playable(t) && t.players.some(p => p.style !== '-')).map(t => { const o = h('option', { value: t.id }, t.name); if (t.id === st[key]) o.selected = true; return o; }));
      this.screen(h('div', {},
        this.header('Nets', () => this.mainMenu()),
        h('div', { class: 'section' }, this.seg([['bat', 'Batting'], ['bowl', 'Bowling']], st.mode, v => { st.mode = v; render(); })),
        h('div', { class: 'section' }, h('h3', {}, st.mode === 'bat' ? 'Your batter' : 'Your bowler'), teamSel('userTeam'), sel(users, 'user', p => st.mode === 'bat' ? 'BAT ' + p.batSkill : p.style + ' ' + p.bowlSkill)),
        h('div', { class: 'section' }, h('h3', {}, st.mode === 'bat' ? 'Opposition bowler' : 'Opposition batter'), teamSel('oppTeam'), sel(opps, 'opp', p => st.mode === 'bat' ? p.style + ' ' + p.bowlSkill : 'BAT ' + p.batSkill)),
        this.sect('Pitch', this.chipRow(Object.entries(C.PITCHES).map(([k, v]) => [k, v.name]), st.pitch, v => { st.pitch = v; render(); })),
        this.sect('Sky', this.chipRow(Object.entries(C.WEATHER).map(([k, v]) => [k, v.name]), st.weather, v => { st.weather = v; render(); })),
        this.group(null, h('button', { class: 'lrow', onclick: () => this.groundPicker(st.venue, st.userTeam, v => { st.venue = v; render(); }, render) }, h('span', { class: 'lrow-m' }, h('b', {}, 'Ground'), h('small', {}, VENUES[st.venue || homeVenue(st.userTeam, ut)].name)), h('i', { class: 'chev' }, '›'))),
        h('div', { class: 'bottom-bar' }, h('button', { class: 'btn gold wide', onclick: () => { this.clearScreens(); this.app.startPractice({ venue: st.venue || homeVenue(st.userTeam, ut), pitch: st.pitch, weather: st.weather, mode: st.mode, batter: st.mode === 'bat' ? st.user : st.opp, bowler: st.mode === 'bat' ? st.opp : st.user }); } }, 'Start')),
      ));
    };
    render();
  }

  // ================= teams & editor =================
  teamsScreen(cat = this._teamsCat || 'International') {
    this._teamsCat = cat;
    this.screen(h('div', {},
      this.header('Teams', () => this.mainMenu()),
      this.catChips(cat, c => this.teamsScreen(c)),
      h('div', { class: 'team-grid' }, this.catIds(cat).map(id => this.teams[id]).map(t => h('button', { class: 'team-tile', onclick: () => this.squadScreen(t.id) }, this.teamBadge(t, 40), h('span', {}, t.name), h('small', {}, t.players.length + ' players')))),
      this.group('Player data',
        this.link(null, 'Import players', 'Paste a spreadsheet as CSV', () => this.importDialog()),
        this.link(null, 'Export players', 'Copy every squad as CSV', () => this.exportDialog()),
        this.link(null, 'Reset to defaults', 'Undo all player edits', () => this.modal('Reset all players?', h('p', {}, 'This restores the built-in database and removes your edits.'), [{ label: 'Cancel' }, { label: 'Reset', cls: 'danger', fn: () => { this.app.resetTeams(); this.toast('Players reset'); this.teamsScreen(); } }]))),
    ));
  }
  squadScreen(tid, fmt = 'T20') {
    const t = this.teams[tid];
    const list = t.players.slice().sort((a, b) => (a.pos[fmt] || 99) - (b.pos[fmt] || 99) || b.ovr - a.ovr);
    this.screen(h('div', {},
      this.header(t.name, () => this.teamsScreen()),
      h('div', { class: 'section', style: 'display:flex;align-items:center;gap:12px' }, this.teamBadge(t, 56),
        h('label', { class: 'btn' }, 'Set logo', h('input', { type: 'file', accept: 'image/*', style: 'display:none', onchange: e => this.setLogo(t, e.target.files[0], () => this.squadScreen(tid, fmt)) })),
        t.logo ? h('button', { class: 'btn ghost', onclick: () => { delete t.logo; this.app.saveTeams(); this.squadScreen(tid, fmt); } }, 'Remove') : null),
      h('div', { class: 'chips center' }, ['T20', 'ODI', 'TEST'].map(f => h('button', { class: 'chip ' + (f === fmt ? 'sel' : ''), onclick: () => this.squadScreen(tid, f) }, f === 'TEST' ? 'Test' : f))),
      h('div', { class: 'list' }, list.map(p => h('div', { class: 'p-row', onclick: () => this.editPlayer(tid, p.id, fmt) },
        h('span', { class: 'p-num' }, p.pos[fmt] ? String(p.pos[fmt]) : '-'),
        h('div', { class: 'p-main' }, h('b', {}, `#${p.num} ${p.name}`), h('small', {}, `${ROLE_NAMES[p.role]} · ${p.bat}HB · ${STYLE_NAMES[p.style] || p.style} · ${p.age}y`)),
        h('span', { class: 'mini' }, 'BAT ' + p.batSkill), h('span', { class: 'mini' }, 'BWL ' + p.bowlSkill),
        h('span', { class: 'ovr ' + ovrClass(p.ovr) }, String(p.ovr))))),
      h('div', { class: 'bottom-bar' }, h('button', { class: 'btn', onclick: () => this.editPlayer(tid, null, fmt) }, 'Add player'), h('button', { class: 'btn gold wide', onclick: () => this.playable(t) ? this.lineup({ tid, fmt }) : this.toast('This team needs at least 11 players') }, `Edit ${fmtName(fmt)} XI`)),
    ));
  }
  // Picked from the phone's photos, shrunk to 128px and kept only on this device (in the saved teams)
  setLogo(t, file, done) {
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'), k = Math.max(128 / img.width, 128 / img.height);
      g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
      g.drawImage(img, (128 - img.width * k) / 2, (128 - img.height * k) / 2, img.width * k, img.height * k);
      t.logo = c.toDataURL('image/png'); URL.revokeObjectURL(img.src);
      this.app.saveTeams(); this.toast('Logo saved'); done();
    };
    img.onerror = () => this.toast('Could not read that image');
    img.src = URL.createObjectURL(file);
  }
  editPlayer(tid, pid, fmt) {
    const t = this.teams[tid];
    const p = pid ? t.players.find(x => x.id === pid) : { id: tid + '_n' + Date.now(), name: 'New Player', num: 0, age: 25, role: 'BAT', bat: 'R', style: '-', bowlHand: 'R', ovr: 70, batSkill: 70, bowlSkill: 10, field: 70, pos: { T20: 0, ODI: 0, TEST: 0 } };
    const f = {};
    const inp = (k, label, type = 'number', val) => h('label', { class: 'fld' }, h('span', {}, label), f[k] = h('input', { type, value: val ?? p[k] }));
    const sel = (k, label, opts, val) => h('label', { class: 'fld' }, h('span', {}, label), f[k] = h('select', {}, Object.entries(opts).map(([v, l]) => { const o = h('option', { value: v }, l); if (v === (val ?? p[k])) o.selected = true; return o; })));
    const body = h('div', { class: 'form' },
      inp('name', 'Name', 'text'), inp('num', 'Shirt number'), inp('age', 'Age'), inp('ovr', 'Overall'), inp('batSkill', 'Batting'), inp('bowlSkill', 'Bowling'), inp('field', 'Fielding'),
      sel('role', 'Role', ROLE_NAMES), sel('bat', 'Batting hand', { R: 'Right', L: 'Left' }), sel('style', 'Bowling style', STYLE_NAMES),
      inp('pT20', 'T20 bat pos (0 = not in XI)', 'number', p.pos.T20), inp('pODI', 'ODI bat pos', 'number', p.pos.ODI), inp('pTEST', 'Test bat pos', 'number', p.pos.TEST));
    const save = () => {
      const n = v => Math.max(0, Math.min(99, parseInt(v, 10) || 0));
      Object.assign(p, { name: f.name.value.trim() || p.name, num: n(f.num.value), age: n(f.age.value), ovr: n(f.ovr.value), batSkill: n(f.batSkill.value), bowlSkill: n(f.bowlSkill.value), field: n(f.field.value), role: f.role.value, bat: f.bat.value, style: f.style.value });
      p.bowlHand = styleHand(p.style);
      p.pos = { T20: Math.min(11, n(f.pT20.value)), ODI: Math.min(11, n(f.pODI.value)), TEST: Math.min(11, n(f.pTEST.value)) };
      if (!pid) t.players.push(p);
      this.app.saveTeams(); this.toast('Saved'); this.squadScreen(tid, fmt);
    };
    const btns = [{ label: 'Cancel' }, { label: 'Save', cls: 'gold', fn: save }];
    if (pid) btns.unshift({ label: 'Delete', cls: 'danger', fn: () => { if (t.players.length <= 11 && t.cat !== 'Custom') { this.toast('A team needs at least 11 players', 2400); return; } t.players = t.players.filter(x => x.id !== pid); this.app.saveTeams(); this.squadScreen(tid, fmt); } });
    this.modal(pid ? 'Edit player' : 'Add player', body, btns, { cls: 'wide' });
  }
  importDialog() {
    const ta = h('textarea', { class: 'ta', placeholder: CSV_HEADER + '\nAUS,Steve Smith,49,37,BAT,R,LB,90,91,28,86,0,0,4' });
    this.modal('Import players', h('div', {},
      h('p', { class: 'note' }, 'Paste CSV with this header (teams: ' + Object.keys(this.teams).join(', ') + ', or a new code). Players are matched by team and name and updated, new names are added. A new team needs 11 players before it can play.'),
      h('code', { class: 'code' }, CSV_HEADER), ta,
      h('label', { class: 'fld row' }, h('input', { type: 'checkbox', id: 'imp-replace' }), h('span', {}, 'Replace whole squads of teams in the import'))),
      [{ label: 'Cancel' }, { label: 'Import', cls: 'gold', fn: () => { const n = this.app.importPlayers(ta.value, $('#imp-replace') && $('#imp-replace').checked); this.toast(n >= 0 ? `Imported ${n} players` : 'Could not read data', 2500); this.teamsScreen(); } }], { cls: 'wide' });
  }
  exportDialog() {
    const csv = this.app.exportCSV();
    const ta = h('textarea', { class: 'ta' }); ta.value = csv;
    this.modal('Export players', h('div', {}, h('p', { class: 'note' }, 'Copy this CSV, edit it in a spreadsheet and import it back.'), ta), [
      { label: 'Copy', cls: 'gold', keep: true, fn: () => { ta.select(); this.copy(csv); } }, { label: 'Close' }], { cls: 'wide' });
  }

  // ================= settings =================
  settingsScreen(tab = this._stab || 'game') {
    this._stab = tab;
    const s = this.app.settings, re = () => this.settingsScreen();
    const tog = (k, label, note) => h('label', { class: 'opt tog' }, h('div', { class: 'opt-l' }, label, note ? h('small', {}, note) : null), h('input', { type: 'checkbox', class: 'sw', ...(s[k] ? { checked: '' } : {}), onchange: e => { s[k] = e.target.checked; this.app.saveSettings(); } }));
    const pick = (k, label, opts, note) => this.opt(label, this.seg(opts, s[k], v => { s[k] = v; this.app.saveSettings(); re(); }), note);
    const body = tab === 'game' ? [
      this.group('Difficulty', this.diffRows(re)),
      this.group('Control', pick('running', 'Running', [['manual', 'You call'], ['auto', 'Auto']]), pick('catching', 'Catching', [['manual', 'You tap'], ['auto', 'Auto']]), tog('pickBatter', 'Choose the next batter')),
      this.group('Batting help', tog('batAssist', 'Timing assist', 'A wider window to hit the ball'), tog('pitchMarker', 'Pitch marker', 'Shows lengths and where the ball lands')),
    ] : tab === 'show' ? [
      this.group('Picture', pick('quality', 'Graphics', [['high', 'High'], ['medium', 'Medium'], ['low', 'Saver']]), s.quality !== this.app.bootQuality ? h('button', { class: 'lrow', onclick: () => location.reload() }, h('span', { class: 'lrow-m' }, h('b', { class: 'accent' }, 'Restart now'), h('small', {}, 'Graphics change when the app restarts')), h('i', { class: 'chev' }, '›')) : null, pick('camera', 'Batting camera', [['broadcast', 'Broadcast'], ['close', 'Close']])),
      this.group('Match', tog('replays', 'Replays', 'Wickets and sixes'), tog('commentary', 'Text commentary'), tog('trail', 'Ball trail')),
      this.group('Sound', tog('sound', 'Sound effects'), tog('crowdNoise', 'Crowd noise'),
        oldInstall() ? tog('loud', 'Play on mute', 'Pauses your music') : null, oldInstall() ? this.link(null, 'No sound on mute?', 'Your app needs reinstalling once', () => this.oldSound()) : null,
        this.link(null, 'Test sound', '', async () => { if (!s.sound) return this.toast('Sound effects are off', 2500); this.toast(await this.app.audio.test(), 4000); })),
    ] : [
      this.group('Your saves', this.link(null, 'Copy backup', 'Everything, as one piece of text', () => this.backupDialog()), this.link(null, 'Restore backup', 'Replaces what is on this phone', () => this.restoreDialog())),
      h('p', { class: 'note' }, 'Saves live on this phone only, so keep a backup somewhere safe.'),
      this.group('CricMobile ' + VERSION + (__BUILD__ ? '' : ' (dev)'), this.link(null, 'How to play', '', () => this.howToPlay()), this.link(null, "What's new", '', () => this.whatsNew(true)),
        this.link(null, 'Check for updates', this.app.updateStatus, async () => { const p = this.app.checkUpdate(); re(); await p; if ($('#screens .about-mark')) re(); })),
      h('span', { class: 'about-mark' }),
    ];
    this.screen(h('div', {}, this.header('Settings', () => this.mainMenu()), h('div', { class: 'section' }, this.seg([['game', 'Gameplay'], ['show', 'Picture and sound'], ['about', 'Saves and help']], tab, v => this.settingsScreen(v))), body));
  }

  oldSound() {
    this.modal('No sound on mute?', h('div', { class: 'help' }, h('p', {}, 'This phone has an older install of CricMobile, without the sound player that works on mute. Updates inside the app cannot add it.'),
      h('p', {}, 'To fix it for good, make a backup in Settings, then install the newest CricMobile.ipa over this app with Sideloadly. Use the same Apple ID and do not delete the app first, or your saves go with it.'),
      h('p', {}, 'Until then, "Play on mute" in Settings, Picture and sound, turns the sound on, but it pauses your music.')),
      [{ label: 'Turn on Play on mute', fn: () => { this.app.settings.loud = true; this.app.saveSettings(); this.toast('Sound now plays on mute', 2500); if ($('#screens .sw')) this.settingsScreen(); } }, { label: 'Got it', cls: 'gold' }], { cls: 'wide' });
  }
  whatsNew(all) {
    this.modal(`What's new in ${VERSION}`, h('div', { class: 'help' }, (all ? CHANGES : CHANGES.slice(0, 1)).map((c, i) => [h('h3', {}, i ? `${c.v} · ${c.title}` : c.title), ...c.items.map(t => h('p', {}, t))]).flat()), [{ label: 'Got it', cls: 'gold' }], { cls: 'wide' });
  }
  copy(text) { // the box holding the text is already selected, for phones without the newer clipboard
    const old = () => { let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } this.toast(ok ? 'Copied' : 'Select the text and copy it', 2200); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => this.toast('Copied'), old); else old();
  }
  backupDialog() {
    const data = this.app.backup(); const ta = h('textarea', { class: 'ta', readonly: '' }); ta.value = data;
    this.modal('Backup', h('div', {}, h('p', { class: 'note' }, 'Teams, settings, career, tournaments and records in one piece of text.'), ta), [{ label: 'Copy', cls: 'gold', keep: true, fn: () => { ta.select(); this.copy(data); } }, { label: 'Close' }], { cls: 'wide' });
  }
  restoreDialog() {
    const ta = h('textarea', { class: 'ta', placeholder: 'Paste your backup text here' });
    this.modal('Restore', h('div', {}, h('p', { class: 'note' }, 'This replaces everything currently on this phone.'), ta), [{ label: 'Cancel' }, { label: 'Restore', cls: 'gold', fn: () => { if (this.app.restore(ta.value)) location.reload(); else this.toast('That is not a valid backup', 2400); } }], { cls: 'wide' });
  }

  // ================= HUD =================
  buildHUD() {
    this.hud = h('div', { id: 'hud' },
      h('div', { class: 'sb' },
        h('div', { class: 'sb-top' }, h('div', { class: 'sb-team', id: 'sb-team' }), h('div', { class: 'sb-score', id: 'sb-score' }), h('div', { class: 'sb-overs', id: 'sb-overs' }), h('button', { class: 'pause', 'aria-label': 'Pause', onclick: () => this.pauseMenu() }, h('i', {}), h('i', {}))),
        h('div', { class: 'sb-info', id: 'sb-info' }),
        h('div', { class: 'sb-players' }, h('div', { id: 'sb-bat1' }), h('div', { id: 'sb-bat2' }), h('div', { id: 'sb-bowl' })),
        h('div', { class: 'sb-over', id: 'sb-over' })),
      h('div', { id: 'banner' }), h('div', { id: 'timing' }), h('div', { id: 'speed' }),
      h('div', { id: 'meter' }, h('div', { class: 'm-bar' }, h('div', { class: 'm-z z1' }), h('div', { class: 'm-z z2' }), h('div', { class: 'm-z z3' }), h('div', { class: 'm-z z2' }), h('div', { class: 'm-z z1' }), h('div', { class: 'm-z z0' }), h('div', { class: 'm-needle', id: 'm-needle' })), h('div', { class: 'm-label' }, 'TAP IN THE GREEN')),
      h('div', { id: 'com' }), h('div', { id: 'shot' }), h('div', { id: 'rtag' }), h('div', { id: 'mile' }), h('div', { id: 'drs' }), h('div', { id: 'ring' }, h('i', {}), h('b', {})), h('div', { id: 'runp' }), h('canvas', { id: 'mini', width: 216, height: 216, onclick: () => this.fieldView() }), h('div', { id: 'live' }),
      h('div', { id: 'controls' }));
    this.root.append(this.hud);
    this.showHUD(false);
  }
  showHUD(v) { this.hud.style.display = v ? 'block' : 'none'; }
  updateHUD(m, practice) {
    if (!m) return;
    const inn = R.curInn(m); const teams = this.teams;
    const bt = teams[m.teamIds[inn.bat]];
    $('#sb-team').innerHTML = ''; $('#sb-team').append(this.teamBadge(bt, 30));
    if (practice) {
      $('#sb-score').textContent = R.score(practice.runs, practice.outs);
      $('#sb-overs').textContent = `${practice.balls} ball${practice.balls === 1 ? '' : 's'}`;
      $('#sb-info').textContent = `NETS · 4s ${practice.f4} · 6s ${practice.s6} · SR ${practice.balls ? Math.round(practice.runs * 100 / practice.balls) : 0}`;
      const b = R.findPlayer(teams, inn.striker), bw = R.findPlayer(teams, inn.curBowler);
      $('#sb-bat1').replaceChildren(h('b', {}, '● ' + b.name)); $('#sb-bat2').textContent = '';
      $('#sb-bowl').replaceChildren(h('span', {}, bw.name), ' ', h('small', {}, bw.style));
      $('#sb-over').innerHTML = practice.log.map(x => `<i class="bl b${x}">${x === '0' ? '•' : x}</i>`).join('');
      return;
    }
    $('#sb-score').textContent = R.score(inn.runs, inn.wkts);
    $('#sb-overs').textContent = m.overs ? `${R.oversStr(inn.balls)}/${m.overs}` : R.oversStr(inn.balls);
    let info = '';
    if (m.format === 'TEST') {
      const tot = R.teamTotals(m); const lead = tot[inn.bat] - tot[inn.bowl];
      info = `Day ${R.testDay(m)} · Inns ${m.cur + 1}` + (m.cur > 0 ? ` · ${lead >= 0 ? 'Lead' : 'Trail'} ${Math.abs(lead)}` : '') + (inn.target ? ` · Target ${inn.target}` : '');
    } else if (inn.target) {
      const rr = R.requiredRate(m);
      info = `Target ${inn.target} · Need ${Math.max(0, rr.need)} off ${rr.balls} · RRR ${rr.rrr.toFixed(2)}`;
    } else info = `${bt.name} · RR ${inn.balls ? (inn.runs * 6 / inn.balls).toFixed(2) : '0.00'}` + (m.toss ? '' : '');
    const lim = C.fieldLimit(m); if (lim.key === 'pp' && !m.superOver) info += ' · Powerplay';
    if (m.superOver) info = 'Super Over · ' + info;
    if (inn.freeHit) info = 'FREE HIT · ' + info;
    $('#sb-info').textContent = info;
    const bar = (v, c) => h('i', { class: 'cf' + c }, h('i', { style: `width:${Math.round(v * 100)}%` }));
    const bline = (pid, star) => { if (!pid) return []; const s = inn.bs[pid]; return [h('b', {}, (star ? '● ' : '') + sur(m.names[pid])), ` ${s.r}`, h('small', {}, `(${s.b})`), bar(C.confidence(m, pid), '')]; };
    $('#sb-bat1').replaceChildren(...bline(inn.striker, true)); $('#sb-bat2').replaceChildren(...bline(inn.nonStriker, false));
    if (inn.curBowler) { const b = inn.bw[inn.curBowler]; $('#sb-bowl').replaceChildren(h('span', {}, sur(m.names[inn.curBowler])), ` ${b.wkts}-${b.runs} `, h('small', {}, `(${R.oversStr(b.balls)})`), bar(C.stamina(m, inn.curBowler, m.styles[inn.curBowler]), ' st')); }
    $('#sb-over').innerHTML = inn.overBalls.map(x => `<i class="bl b${x.replace(/\d/g, '') || x}">${x === '0' ? '•' : x}</i>`).join('');
  }

  // ----- controls -----
  hideControls() { $('#controls').innerHTML = ''; this.showMeter(false); }
  showBatControls(game) {
    const c = $('#controls'); c.innerHTML = '';
    const seg = h('div', { class: 'seg' }, [['defend', 'DEFEND'], ['drive', 'GROUND'], ['sweep', 'SWEEP'], ['loft', 'LOFT']].map(([k, l]) => h('button', { class: 'seg-b ' + (this.shotMode === k ? 'sel' : ''), onpointerdown: (e) => { e.stopPropagation(); this.shotMode = k; [...seg.children].forEach(b => b.classList.toggle('sel', b.textContent === l)); } }, l)));
    c.append(h('div', { class: 'bat-hint', id: 'bat-hint' }, 'Swipe to play · ↓ straight · ← → sides · ↑ behind'), seg);
  }
  hideBatHint() { const e = $('#bat-hint'); if (e) e.style.opacity = 0; }
  showBowlControls(game) {
    const c = $('#controls'); c.innerHTML = '';
    const plan = game.plan(), style = game.bowler.style;
    const pick = (label, key, opts) => {
      if (!opts[plan[key]]) plan[key] = Object.keys(opts).find(k => k === 'stock' || k === 'normal');
      const row = h('div', { class: 'seg fit-n' }, Object.entries(opts).map(([k, l]) => h('button', { class: 'seg-b ' + (plan[key] === k ? 'sel' : ''), 'data-k': k, onpointerdown: (e) => { e.stopPropagation(); plan[key] = k; [...row.children].forEach(b => b.classList.toggle('sel', b.dataset.k === k)); } }, l)));
      return h('div', { class: 'pick' }, h('span', {}, label), row);
    };
    const fp = h('button', { class: 'chip', onclick: () => { this.fieldMenu(() => game.setupBall()); } }, 'Field: ' + game.fieldPreset);
    const rw = h('button', { class: 'chip', onpointerdown: (e) => { e.stopPropagation(); const a = game.plan(); a.round = !a.round; game.setupBall(); } }, game.plan().round ? 'Round the wicket' : 'Over the wicket');
    const bowl = h('button', { class: 'btn gold bowl-btn', onpointerdown: (e) => { e.stopPropagation(); this.hideControls(); game.startRunUp(); } }, 'BOWL');
    c.append(h('div', { class: 'bat-hint' }, h('b', { id: 'aim-l' }, game.aimText()), h('span', {}, 'Drag anywhere to move the marker')), h('div', { class: 'chips' }, fp, rw), pick('Ball', 'type', deliveryTypes(style)), pick('Speed', 'speed', deliverySpeeds(style)), h('div', { class: 'row-b' }, bowl));
  }
  aimLabel(t) { const e = $('#aim-l'); if (e) e.textContent = t; }
  showMeter(v) { if (v) $('#controls').innerHTML = ''; $('#meter').style.display = v ? 'block' : 'none'; if (v) { $('#meter').classList.remove('locked'); } }
  updateMeter(v) { $('#m-needle').style.left = (v * 100) + '%'; }
  meterLocked(v) { $('#meter').classList.add('locked'); }
  timing(text, cls) {
    const e = $('#timing'); e.textContent = text; e.className = 'show ' + cls;
    clearTimeout(this._tt); this._tt = setTimeout(() => e.className = '', 1300);
  }
  speed(kmh) { const e = $('#speed'); e.textContent = kmh + ' km/h'; e.className = 'show'; clearTimeout(this._st); this._st = setTimeout(() => e.className = '', 2200); }
  banner(text, kind) {
    const e = $('#banner'); e.textContent = text; e.className = ''; void e.offsetWidth; e.className = 'show ' + (kind || '');
    clearTimeout(this._bt); this._bt = setTimeout(() => e.className = '', 2000);
  }

  // ----- touch handling -----
  bindTouch() {
    const layer = $('#touch');
    let st = null;
    layer.addEventListener('pointerdown', (e) => {
      const g = this.game; if (!g || !g.m) return;
      this.app.audio.init();
      if (st && g.phase === 'aim') return; // a second finger must not move the marker
      st = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), fired: g.phase === 'aim' };
      if (g.phase === 'runup' && g.userRole() === 'bowl') g.lockMeter();
      else if (g.catchTap()) st.fired = true;
      layer.setPointerCapture && layer.setPointerCapture(e.pointerId);
    });
    layer.addEventListener('pointermove', (e) => {
      const g = this.game; if (!st || !g || !g.m) return;
      if (g.phase === 'aim') { if (e.pointerId !== st.id) return; g.dragAim((e.clientX - st.x) / innerWidth, (e.clientY - st.y) / innerWidth); st.x = e.clientX; st.y = e.clientY; return; }
      const dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (!st.fired && Math.hypot(dx, dy) > 22 && g.userRole() === 'bat') { st.fired = true; g.onSwipe(dx, dy); }
    });
    const up = (e) => {
      const g = this.game; if (!st || !g || !g.m) { st = null; return; }
      if (!st.fired && g.phase !== 'aim') {
        const dx = e.clientX - st.x, dy = e.clientY - st.y;
        if (Math.hypot(dx, dy) > 22 && g.userRole() === 'bat') g.onSwipe(dx, dy);
        else g.skip();
      }
      st = null;
    };
    layer.addEventListener('pointerup', up); layer.addEventListener('pointercancel', () => st = null);
  }

  // ----- in-match modals -----
  pickBowler(m, cb) {
    const inn = R.curInn(m);
    const list = m.xi[inn.bowl].map(id => R.findPlayer(this.teams, id)).filter(Boolean).sort((a, b) => b.bowlSkill - a.bowlSkill);
    const rows = list.map(p => {
      const b = inn.bw[p.id]; const ok = R.canBowl(m, p.id);
      const ov = b ? R.oversStr(b.balls) : '0.0';
      return h('div', { class: 'p-row ' + (ok ? '' : 'dis'), onclick: () => { if (!ok) return; md.close(); cb(p.id); } },
        h('div', { class: 'p-main' }, h('b', {}, p.name), h('small', {}, `${STYLE_NAMES[p.style] || '-'} · BWL ${p.bowlSkill}`)),
        h('span', { class: 'mini' }, b ? `${b.wkts}-${b.runs}` : '0-0'), h('span', { class: 'mini' }, `${ov}${m.overs ? '/' + m.maxBowlerOvers : ''} ov`),
        h('span', { class: 'fit' }, h('i', { style: `width:${Math.round(C.stamina(m, p.id, p.style) * 100)}%` })),
        p.id === inn.lastOverBowler ? h('span', { class: 'mini warn' }, 'last over') : (p.id === m.keeper[inn.bowl] ? h('span', { class: 'mini warn' }, 'keeper') : null));
    });
    const over = Math.floor(inn.balls / 6) + 1;
    const md = this.modal(`Over ${over} · choose bowler`, h('div', {}, this.miniScore(m), h('div', { class: 'list' }, rows)), [], { cls: 'wide' });
  }
  miniScore(m) {
    const inn = R.curInn(m);
    return h('div', { class: 'mini-score' }, `${this.teams[m.teamIds[inn.bat]].short} ${R.score(inn.runs, inn.wkts)} (${R.oversStr(inn.balls)})` + (inn.target ? ` · need ${inn.target - inn.runs}` : ''));
  }
  overBreak(m, cb) {
    const inn = R.curInn(m);
    const last = inn.overs[inn.overs.length - 1];
    if (!last) { cb(); return; }
    this.toast(`End of over ${inn.overs.length}: ${last.runs} run${last.runs === 1 ? '' : 's'} · ${this.teams[m.teamIds[inn.bat]].short} ${R.score(inn.runs, inn.wkts)}`, 1700);
    this.game.after(0.9, cb);
  }
  wicketCard(m, o) {
    const inn = R.curInn(m);
    const lastOut = inn.fow[inn.fow.length - 1]; if (!lastOut) return;
    const b = inn.bs[lastOut.pid];
    this.toast(`${m.names[lastOut.pid]} ${b.how} ${b.r} (${b.b}) · ${b.f4}x4 ${b.s6}x6`, 2600);
  }
  inningsBreak(m, cb) {
    const prev = m.innings[m.cur - 1]; const cur = R.curInn(m);
    const t = this.teams;
    let msg = '';
    if (m.format !== 'TEST') msg = `${t[m.teamIds[cur.bat]].name} need ${cur.target} to win from ${m.overs} overs`;
    else {
      const tot = R.teamTotals(m); const lead = tot[cur.bowl] - tot[cur.bat];
      msg = (m.followOn && m.cur === 2 ? `${t[m.teamIds[cur.bat]].name} follow on. ` : '') + (cur.target ? `${t[m.teamIds[cur.bat]].name} need ${cur.target} to win` : `${t[m.teamIds[cur.bat]].name} ${lead > 0 ? 'trail by ' + lead : lead < 0 ? 'lead by ' + -lead : 'level'}`);
    }
    this.modal('Innings break', h('div', {}, this.inningsSummary(m, prev), h('p', { class: 'center big-note' }, msg)), [
      { label: 'Scorecard', keep: true, fn: () => this.scorecard(m) }, { label: 'Continue', cls: 'gold', fn: cb }], { cls: 'wide' });
  }
  followOn(m, cb) {
    const lead = m.innings[0].runs - m.innings[1].runs;
    this.modal('Enforce the follow-on?', h('p', {}, `You lead by ${lead}. Make them bat again?`), [{ label: 'Bat again ourselves', fn: () => cb(false) }, { label: 'Enforce', cls: 'gold', fn: () => cb(true) }]);
  }
  inningsSummary(m, inn) {
    const t = this.teams[m.teamIds[inn.bat]];
    const bats = inn.order.filter(id => inn.bs[id].b > 0 || inn.bs[id].out).map(id => ({ id, ...inn.bs[id] })).sort((a, b) => b.r - a.r).slice(0, 3);
    const bowls = Object.entries(inn.bw).map(([id, b]) => ({ id, ...b })).sort((a, b) => b.wkts - a.wkts || a.runs - b.runs).slice(0, 3);
    return h('div', { class: 'inn-sum' },
      h('div', { class: 'inn-head' }, this.teamBadge(t, 34), h('b', {}, t.name), h('span', { class: 'big' }, `${R.score(inn.runs, inn.wkts)}${inn.declared ? 'd' : ''}`), h('small', {}, `(${R.oversStr(inn.balls)} ov)`)),
      h('div', { class: 'two' }, h('div', {}, bats.map(b => h('div', { class: 'ln' }, h('span', {}, sur(m.names[b.id])), h('b', {}, `${b.r}${b.out ? '' : '*'} (${b.b})`)))),
        h('div', {}, bowls.map(b => h('div', { class: 'ln' }, h('span', {}, sur(m.names[b.id])), h('b', {}, `${b.wkts}-${b.runs}`))))));
  }
  scorecard(m, hold) {
    const tabs = m.innings.map((inn, i) => inn);
    let cur = m.cur;
    const body = h('div', {});
    const render = () => {
      body.innerHTML = '';
      const inn = m.innings[cur]; const t = this.teams[m.teamIds[inn.bat]];
      const pre = inn.synthetic || inn.resumed;
      body.append(h('div', { class: 'chips center' }, tabs.map((x, i) => h('button', { class: 'chip ' + (i === cur ? 'sel' : ''), onclick: () => { cur = i; render(); } }, `${this.teams[m.teamIds[x.bat]].short} ${R.score(x.runs, x.wkts)}`))));
      const tb = h('table', { class: 'card' }, h('tr', {}, h('th', {}, 'Batter'), h('th', {}, ''), h('th', {}, 'R'), h('th', {}, 'B'), h('th', {}, '4s'), h('th', {}, '6s'), h('th', {}, 'SR')));
      inn.order.forEach(id => {
        const b = inn.bs[id];
        const status = b.out ? b.how : (id === inn.striker || id === inn.nonStriker) && !inn.done ? 'not out' : (b.b > 0 ? 'not out' : 'dnb');
        tb.append(h('tr', { class: status === 'dnb' ? 'dim' : '' }, h('td', {}, sur(m.names[id]) + (id === m.keeper[inn.bat] ? ' †' : '')), h('td', { class: 'how' }, status), h('td', {}, String(b.r)), h('td', {}, String(b.b)), h('td', {}, String(b.f4)), h('td', {}, String(b.s6)), h('td', {}, b.b ? (b.r * 100 / b.b).toFixed(0) : '-')));
      });
      const ex = inn.extras;
      const tot = h('div', { class: 'ln' }, h('span', {}, `Extras ${ex.w + ex.nb + ex.b + ex.lb} (w ${ex.w}, nb ${ex.nb}, b ${ex.b}, lb ${ex.lb})`), h('b', {}, `${R.score(inn.runs, inn.wkts)}${inn.declared ? 'd' : ''} (${R.oversStr(inn.balls)})`));
      const bw = h('table', { class: 'card' }, h('tr', {}, h('th', {}, 'Bowler'), h('th', {}, 'O'), h('th', {}, 'M'), h('th', {}, 'R'), h('th', {}, 'W'), h('th', {}, 'Econ')));
      inn.bowlerOrder.forEach(id => { const b = inn.bw[id]; bw.append(h('tr', {}, h('td', {}, sur(m.names[id])), h('td', {}, R.oversStr(b.balls)), h('td', {}, String(b.maidens)), h('td', {}, String(b.runs)), h('td', {}, String(b.wkts)), h('td', {}, b.balls ? (b.runs * 6 / b.balls).toFixed(2) : '-'))); });
      const fow = h('p', { class: 'note' }, 'FoW: ' + inn.fow.map(f => `${f.wkt}-${f.score} (${sur(m.names[f.pid])}, ${f.over})`).join(', '));
      if (pre) body.append(h('p', { class: 'note' }, inn.synthetic ? 'Played before the challenge began. Only the total is known.' : `The challenge began at ${inn.resumed.r}/${inn.resumed.w}. Individual scores count from there.`));
      if (inn.synthetic) { body.append(tot); return; }
      body.append(h('h3', { class: 'sub' }, t.name), tb, tot, inn.fow.length ? fow : null, bw);
    };
    render();
    this.modal('Scorecard', body, [{ label: 'Close', cls: 'gold' }], { cls: 'wide tall', hold });
  }
  pauseMenu() {
    const g = this.game, m = g.m; if (!m) return;
    const prac = !!g.practice;
    const inn = R.curInn(m);
    const userBat = !prac && m.userTeam === inn.bat;
    g.paused = true;
    if (g.phase === 'replay' || g.phase === 'cut') g.skip();
    const go = fn => () => { g.paused = false; md.close(); fn(); };
    const btn = (label, fn, cls = '') => h('button', { class: 'btn ' + cls, onclick: go(fn) }, label);
    const test = m.format === 'TEST', sim = (label, k, ask) => btn(label, () => ask ? this.confirm(ask, () => g.simulate(k)) : g.simulate(k), 'sm');
    const difficulty = () => { g.paused = true; const body = h('div', { class: 'group' }); const fill = () => body.replaceChildren(...this.diffRows(fill)); fill(); this.modal('Difficulty', body, [{ label: 'Done', cls: 'gold', fn: () => { g.paused = false; } }], { cls: 'wide' }); };
    const sound = h('button', { class: 'btn', onclick: () => { const s = this.app.settings; s.sound = !s.sound; this.app.saveSettings(); sound.textContent = 'Sound ' + (s.sound ? 'on' : 'off'); } }, 'Sound ' + (this.app.settings.sound ? 'on' : 'off'));
    const items = prac ? [btn('Resume', () => { }, 'gold big'), h('div', { class: 'grid2' }, btn('Difficulty', difficulty), sound), btn('Leave the nets', () => this.mainMenu())] : [
      this.miniScore(m), btn('Resume', () => { }, 'gold big'),
      h('div', { class: 'grid2' }, btn('Scorecard', () => this.scorecard(m, true)), btn('Match centre', () => this.analysis(m, { hold: true }))),
      h('h3', { class: 'sub' }, 'Skip ahead'),
      h('div', { class: 'grid4' }, sim('1 over', 'over'), sim(test ? '15 overs' : '5 overs', test ? '15' : '5'), sim('Innings', 'innings', 'Simulate the rest of this innings?'), sim('Match', 'match', 'Simulate the rest of the match?')),
      test && userBat && !inn.done && !m.focus ? btn('Declare', () => this.confirm('Declare now at ' + R.score(inn.runs, inn.wkts) + '?', () => { g.settle(); if (!inn.done && !m.result) R.declare(m); g.save(); g.clearHumans(); g.phase = 'idle'; g.nextBall(); })) : null,
      h('h3', { class: 'sub' }, 'Options'),
      h('div', { class: 'grid2' }, m.difficulty ? null : btn('Difficulty', difficulty), sound),
      btn('Save and leave', () => this.mainMenu()),
      h('button', { class: 'lnk bad', onclick: go(() => this.confirm('Abandon this match? It cannot be resumed.', () => { g.drop(); this.app.clearMatch(); this.mainMenu(); })) }, 'Abandon match')];
    const md = this.modal('Paused', h('div', { class: 'btn-col' }, items), []);
  }
  confirm(text, fn) { this.modal(text, null, [{ label: 'Cancel' }, { label: 'Yes', cls: 'gold', fn }], { hold: true }); }

  matchOver(m) {
    this.app.clearMatch(); if (m.recorded) return; m.recorded = true;
    const res = R.resultText(m, this.teams), g = this.app.game;
    const pom = this.playerOfMatch(m);
    const userWon = m.result.winner === m.userTeam;
    g.stadium.drawBoard({ l1: 'RESULT', l2: m.result.winner >= 0 ? this.teams[m.teamIds[m.result.winner]].short + ' WIN' : (m.result.by === 'tie' ? 'TIE' : 'DRAW'), l3: '' });
    const ex = this.finishMode(m, pom);
    const got = recordMatch(this.app.stats, m, this.teams, ex.ach); this.app.saveStats();
    if (userWon) { this.app.audio.roar(1.5, 4); g.stadium.cheer = 1; const k = this.teams[m.teamIds[m.userTeam]].kit; g.fx.confetti([k[0], k[1], '#ffffff', '#ffd23f']); g.fx.show([k[0], '#ffd23f', '#ffffff'], 6); }
    const show = () => {
      const canSO = m.result.by === 'tie' && m.overs && !ex.noSO, btns = [];
      if (g.clips.length) btns.push({ label: `Highlights (${g.clips.length})`, fn: () => { this.showHUD(true); g.playHighlights(show); } });
      btns.push({ label: 'Scorecard', keep: true, fn: () => this.scorecard(m) }, { label: 'Match centre', keep: true, fn: () => this.analysis(m) });
      if (ex.retry && !userWon) btns.push({ label: 'Try again', fn: ex.retry });
      if (ex.again) btns.push({ label: 'Rematch', fn: ex.again });
      if (canSO) btns.push({ label: 'Super Over', cls: 'gold', fn: () => this.app.startMatch(M.buildSuperOver(m, this.teams)) });
      if (!ex.mustSO) btns.push({ label: ex.label, cls: canSO ? '' : 'gold', fn: ex.fn });
      this.modal(userWon ? 'Victory!' : m.result.winner === -1 ? 'Match over' : 'Defeat', h('div', {},
        h('p', { class: 'center big-note' }, res), ex.nodes,
        got.length ? h('div', { class: 'got' }, got.map(a => h('div', {}, h('b', {}, '★ ' + a.name), h('span', {}, a.desc)))) : null,
        m.innings.filter(i => !i.synthetic).map(inn => this.inningsSummary(m, inn)),
        pom ? h('div', { class: 'pom' }, h('small', {}, 'Player of the Match'), h('b', {}, m.names[pom.id]), h('span', {}, pom.line)) : null,
      ), btns, { cls: 'wide tall' });
    };
    show();
  }
  playerOfMatch(m) {
    const sc = {};
    const add = (id, v, line) => { sc[id] = sc[id] || { id, v: 0, bat: 0, w: 0, r: 0 }; sc[id].v += v; };
    for (const inn of m.innings) {
      for (const [id, b] of Object.entries(inn.bs)) { add(id, b.r + (b.r >= 50 ? 15 : 0) + (b.r >= 100 ? 25 : 0)); sc[id].bat += b.r; }
      for (const [id, b] of Object.entries(inn.bw)) { add(id, b.wkts * 22 - (m.overs ? Math.max(0, b.runs - b.balls * 1.2) * 0.3 : 0)); sc[id].w += b.wkts; sc[id].r += b.runs; }
    }
    const win = m.result.winner;
    let best = null;
    for (const s of Object.values(sc)) { const team = m.xi[0].includes(s.id) ? 0 : 1; const v = s.v * (team === win ? 1.25 : 1); if (!best || v > best.vv) best = { ...s, vv: v }; }
    if (!best) return null;
    best.line = [best.bat ? best.bat + ' runs' : '', best.w ? best.w + '/' + best.r : ''].filter(Boolean).join(' · ');
    return best;
  }
}

installHub(UI, h);
installManager(UI, h);
