// Extra screens: modes, records, charts, field editor, live overlays. Mixed into UI.
import { homeVenue } from './venues.js';
import * as THREE from 'three';
import * as R from './rules.js';
import * as M from './modes.js';
import * as SR from './series.js';
import * as C from './conditions.js';
import { ACHIEVEMENTS, matchTotals } from './stats.js';
import { ROLE_NAMES, STYLE_NAMES, styleHand } from './data.js';
import { FIELD_PRESETS, FIELD_GROUPS, FIELD_SPOTS, spotAt, fieldPositions, posLabel, nearestPos, outsideRing, PITCH, FIELD_CZ, BOUNDARY_R, BALL_R } from './physics.js';

const $ = s => document.querySelector(s);
const FM = { T20: 'T20', ODI: 'ODI', TEST: 'Test' };
const DIFFS = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['legend', 'Legend']];
const OVERS = { T20: [2, 5, 10, 20], ODI: [10, 20, 30, 50], TEST: [] };
const svg = (tag, at = {}, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(at)) if (k === 'on') for (const [n, f] of Object.entries(v)) e.addEventListener(n, f); else e.setAttribute(k, v); for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k)); return e; };
const sur = n => { const p = (n || '').split(' '); return p.length > 1 ? p.slice(1).join(' ') : n; };
const SER = ['#3987e5', '#d95926']; // two-team pair, validated on the dark panel
const INK = '#f4f7ff', MUTE = '#9fb0cf', GRID = 'rgba(255,255,255,.12)', SURF = '#0a142c';

export function installHub(UI, h) {
  const chips = (opts, cur, fn) => h('div', { class: 'chips' }, opts.map(([v, l]) => h('button', { class: 'chip ' + (cur === v ? 'sel' : ''), onclick: () => fn(v) }, l)));
  const sect = (t, ...k) => h('div', { class: 'section' }, h('h3', {}, t), ...k);
  const stat = (v, l) => h('div', { class: 'stat' }, h('b', {}, String(v)), h('span', {}, l));

  Object.assign(UI.prototype, {
    favNation() { const t = this.teams[this.app.settings.fav]; return t && t.cat === 'International' ? t.id : 'AUS'; },
    chipRow: (o, c, f) => chips(o, c, f), sect: (t, ...k) => sect(t, ...k),
    teamSelect(cur, fn, not) { return h('select', { class: 'sel-input', onchange: e => fn(e.target.value) }, Object.values(this.teams).filter(t => t.id !== not && t.cat === 'International' && t.players.length >= 11).map(t => { const o = h('option', { value: t.id }, `${t.name} (${M.teamOvr(t, 'T20')})`); if (t.id === cur) o.selected = true; return o; })); },
    bottom(label, fn, extra) { return h('div', { class: 'bottom-bar' }, extra || null, h('button', { class: 'btn gold wide', onclick: fn }, label)); },

    // ================= launch a match that belongs to a mode =================
    launch(cfg) { // { fmt, overs, user, opp, diff, pitch, weather, time, ctx, xi?, focus? }
      const go = () => {
        this.setup = { format: cfg.fmt, overs: cfg.fmt === 'TEST' ? null : cfg.overs, difficulty: cfg.diff, time: cfg.time || 'day', pitch: cfg.pitch || 'balanced', weather: cfg.weather || 'clear', user: cfg.user, opp: cfg.opp, ctx: cfg.ctx, focus: cfg.focus || null, venue: cfg.venue || '', back: cfg.back };
        const t = this.teams[cfg.user];
        if (cfg.xi) { this.setup.xi = cfg.xi; this.setup.locked = true; this.setup.keeper = cfg.keeper || this.defaultKeeper(t, cfg.xi); this.toss(); } else this.lineup();
      };
      if (cfg.force) go(); else this.replacing(go);
    },

    // ================= career =================
    careerHub(tab = 'next') {
      const c = this.app.modes.career; const p = c && M.careerPlayer(c, this.teams);
      if (!c || !p) { if (c) { this.app.modes.career = null; this.app.saveModes(); } this.careerSetup(); return; }
      p.ovr = M.careerOvr(p); const f = c.fixtures[c.idx], T = this.teams;
      const bar = (k, label, cap = 99) => h('div', { class: 'skill' }, h('span', {}, label), h('div', { class: 'track' }, h('i', { style: `width:${p[k]}%` })), h('b', {}, String(p[k])), h('button', { class: 'plus' + (c.pts > 0 && p[k] < cap ? '' : ' off'), 'aria-label': 'Improve ' + label, onclick: () => { if (c.pts <= 0 || p[k] >= cap) return; c.pts--; p[k]++; p.ovr = M.careerOvr(p); this.app.saveTeams(); this.app.saveModes(); this.careerHub(tab); } }, '+'));
      const t = c.totals, tot = fm => { const x = t[fm]; const o = x.inn - x.no; return h('tr', {}, [FM[fm], x.m, x.r, x.inn ? x.hs + (x.hsNo ? '*' : '') : '-', o > 0 ? (x.r / o).toFixed(1) : '-', x.b ? (x.r * 100 / x.b).toFixed(0) : '-', `${x.c100}/${x.c50}`].map(v => h('td', {}, String(v)))); };
      const bow = fm => { const x = t[fm]; return h('tr', {}, [FM[fm], (x.bb / 6).toFixed(0), x.w, x.w ? (x.br / x.w).toFixed(1) : '-', x.bb ? (x.br * 6 / x.bb).toFixed(2) : '-', x.w ? `${x.bw}-${x.brr}` : '-', x.ct].map(v => h('td', {}, String(v)))); };
      const card = h('div', { class: 'hero me-card' }, h('div', { class: 'me-num', style: `background:${T[c.tid].kit[0]};color:${T[c.tid].kit[1]}` }, String(p.num)), h('div', { class: 'me-main' }, h('h2', {}, p.name), h('small', {}, `${T[c.tid].name} · ${ROLE_NAMES[p.role]} · age ${p.age}`), h('div', { class: 'xp' }, h('i', { style: `width:${c.xp % 100}%` })), h('small', {}, `Level ${Math.floor(c.xp / 100) + 1} · ${c.xp % 100}/100 XP`)), h('div', { class: 'me-ovr' }, String(p.ovr)));
      const body = tab === 'stats' ? h('div', {}, h('table', { class: 'card' }, h('tr', {}, ['Batting', 'M', 'R', 'HS', 'Avg', 'SR', '100/50'].map(x => h('th', {}, x))), ['T20', 'ODI', 'TEST'].map(tot)), h('table', { class: 'card' }, h('tr', {}, ['Bowling', 'O', 'W', 'Avg', 'Econ', 'Best', 'Ct'].map(x => h('th', {}, x))), ['T20', 'ODI', 'TEST'].map(bow)), h('div', { class: 'stats' }, stat(c.wins, 'Wins'), stat(c.awards, 'Match awards'), stat(c.season, 'Season')))
        : tab === 'season' ? h('div', {}, c.fixtures.map((x, i) => h('div', { class: 'fix ' + (i === c.idx ? 'me' : '') }, this.teamBadge(T[x.opp], 28), h('div', { class: 'fix-m' }, h('b', {}, `${FM[x.fmt]} ${x.i} of ${x.n} v ${T[x.opp].name}`), h('small', {}, x.res ? `${x.res.text} · you: ${x.res.line}` : `${C.PITCHES[x.pitch].name}, ${C.WEATHER[x.weather].name.toLowerCase()}`)))))
          : h('div', {}, sect(`Skills · ${c.pts} point${c.pts === 1 ? '' : 's'} to spend`, bar('batSkill', 'Batting'), p.style !== '-' ? bar('bowlSkill', 'Bowling') : null, bar('field', 'Fielding')),
            f ? sect('Next match', h('div', { class: 'fix me' }, this.teamBadge(T[f.opp], 34), h('div', { class: 'fix-m' }, h('b', {}, `${FM[f.fmt]} v ${T[f.opp].name}`), h('small', {}, `Match ${f.i} of ${f.n} · ${C.PITCHES[f.pitch].name} pitch, ${C.WEATHER[f.weather].name.toLowerCase()}, ${C.TIMES[f.time].toLowerCase()}`)))) : sect('Season complete', h('p', { class: 'note' }, `Season ${c.season} is done. A new schedule is ready.`)));
      this.screen(h('div', {}, this.header('Player career', () => this.mainMenu()), card, h('div', { class: 'chips center' }, [['next', 'Player'], ['season', 'Season'], ['stats', 'Stats']].map(([k, l]) => h('button', { class: 'chip ' + (k === tab ? 'sel' : ''), onclick: () => this.careerHub(k) }, l))), body,
        h('button', { class: 'btn wide', onclick: () => this.playerEditor(c.tid, c.pid, 'T20', { own: true, back: () => this.careerHub(tab) }) }, 'Edit look and shirt'),
        tab === 'next' ? h('p', { class: 'note' }, 'You play only your own part. Everything else is simulated until you are on strike or have the ball.') : null,
        h('button', { class: 'btn ghost wide', onclick: () => this.confirm('Retire this player? The career is deleted.', () => { this.teams[c.tid].players = this.teams[c.tid].players.filter(x => x.id !== c.pid); this.app.saveTeams(); this.app.modes.career = null; this.app.saveModes(); this.mainMenu(); }) }, 'Retire'),
        f ? this.bottom('Play next match', () => { const xi = M.careerXI(c, T, f.fmt); this.launch({ fmt: f.fmt, overs: f.fmt === 'TEST' ? null : c.short ? (f.fmt === 'T20' ? 10 : 20) : f.fmt === 'T20' ? 20 : 50, user: c.tid, opp: f.opp, diff: c.diff, pitch: f.pitch, weather: f.weather, time: f.time, ctx: { mode: 'career' }, venue: c.idx % 2 ? homeVenue(f.opp, T[f.opp], c.idx) : homeVenue(c.tid, T[c.tid], c.idx), xi, focus: c.pid, back: () => this.careerHub() }); })
          : this.bottom(`Start season ${c.season + 1}`, () => { M.nextSeason(c, T); this.app.saveTeams(); this.app.saveModes(); this.careerHub(); })));
    },
    careerSetup() {
      const o = this._ca = this._ca || { name: '', num: 7, tid: this.favNation(), role: 'BAT', bat: 'R', style: 'OB', diff: (this.app.settings.diffBatPace || 'normal'), short: false }; const re = () => { this.careerSetup(); };
      const name = h('input', { class: 'sel-input', type: 'text', maxlength: '24', placeholder: 'First and last name', value: o.name, id: 'car-name', oninput: e => { o.name = e.target.value; } }), num = h('input', { class: 'sel-input', type: 'number', id: 'car-num', value: o.num, oninput: e => { o.num = Math.max(0, Math.min(999, parseInt(e.target.value, 10) || 0)); } });
      this.screen(h('div', {}, this.header('New player career', () => this.mainMenu()), h('p', { class: 'note' }, 'Create a 19-year-old cricketer, earn your place, and build your skills over the seasons.'),
        sect('Name', name), sect('Shirt number', num), sect('Country', this.teamSelect(o.tid, v => { o.tid = v; })),
        sect('Role', chips(Object.entries(ROLE_NAMES), o.role, v => { o.role = v; re(); })), sect('Batting hand', chips([['R', 'Right'], ['L', 'Left']], o.bat, v => { o.bat = v; re(); })),
        o.role !== 'WK' ? sect('Bowling style', h('select', { class: 'sel-input', onchange: e => { o.style = e.target.value; } }, Object.entries(STYLE_NAMES).filter(([k]) => k !== '-' || o.role === 'BAT').map(([k, l]) => { const e = h('option', { value: k }, l); if (k === o.style) e.selected = true; return e; }))) : null,
        sect('Match length', chips([[false, 'Full (20 / 50 overs)'], [true, 'Short (10 / 20)']], o.short, v => { o.short = v; re(); })), sect('Difficulty', chips(DIFFS, o.diff, v => { o.diff = v; re(); })),
        this.bottom('Begin career', () => { if (!o.name.trim()) { this.toast('Give your player a name'); return; } o.name = o.name.trim().replace(/\s+/g, ' '); this.app.modes.career = M.newCareer({ ...o, hand: styleHand(o.style) }, this.teams); this.app.saveTeams(); this.app.saveModes(); this.careerHub(); })));
    },

    // ================= challenges =================
    challenges() {
      const o = this._ch = this._ch || { user: this.favNation(), opp: null, diff: 'normal' }; if (!o.opp || o.opp === o.user) o.opp = o.user === 'IND' ? 'AUS' : 'IND';
      const got = this.app.modes.stars = this.app.modes.stars || {}, re = () => this.challenges(); const total = Object.values(got).reduce((a, b) => a + b, 0);
      this.screen(h('div', {}, this.header('Challenges', () => this.mainMenu()), h('p', { class: 'center big-note' }, `${total} of ${M.SCENARIOS.length * 3} stars`), h('div', { class: 'grid2' }, this.teamSelect(o.user, v => { o.user = v; re(); }, o.opp), this.teamSelect(o.opp, v => { o.opp = v; re(); }, o.user)),
        h('div', { class: 'section' }, chips(DIFFS, o.diff, v => { o.diff = v; re(); }), h('p', { class: 'note' }, 'Easy earns 1 star, Normal 2, Hard and Legend 3.')),
        h('div', { class: 'list' }, M.SCENARIOS.map(s => h('button', { class: 'ch-row', onclick: () => { const go = () => { const m = M.buildScenario(s, this.teams, o.user, o.opp, o.diff); m.name = s.name; this.clearScreens(); this.app.startMatch(m); this.banner(s.name, 'info'); }; this.replacing(go); } },
          h('div', { class: 'p-main' }, h('b', {}, s.name), h('span', {}, s.desc), h('small', {}, `${FM[s.fmt]} · ${s.kind === 'chase' ? 'Batting' : 'Bowling'}`)), h('span', { class: 'stars', 'aria-label': `${got[s.id] || 0} of 3 stars` }, '★'.repeat(got[s.id] || 0), h('i', {}, '★'.repeat(3 - (got[s.id] || 0)))))))));
    },

    // ================= records =================
    recordsScreen(tab = 'bat') {
      const s = this.app.stats, L = Object.values(s.players);
      const tbl = (hd, rows) => rows.length ? h('table', { class: 'card' }, h('tr', {}, hd.map(x => h('th', {}, x))), rows.map(r => h('tr', {}, r.map(x => h('td', {}, String(x)))))) : h('p', { class: 'note center' }, 'Finish a match to start the record books.');
      const av = p => p.inn - p.no > 0 ? (p.r / (p.inn - p.no)).toFixed(1) : '-';
      const body = tab === 'bat' ? tbl(['Batter', 'M', 'Runs', 'HS', 'Avg', '100/50'], L.filter(p => p.r).sort((a, b) => b.r - a.r).slice(0, 25).map(p => [`${p.name} (${p.tid})`, p.m, p.r, p.hs + (p.hsNo ? '*' : ''), av(p), `${p.c100}/${p.c50}`]))
        : tab === 'bowl' ? tbl(['Bowler', 'M', 'Wkts', 'Best', 'Avg', 'Econ'], L.filter(p => p.w).sort((a, b) => b.w - a.w || a.br - b.br).slice(0, 25).map(p => [`${p.name} (${p.tid})`, p.m, p.w, `${p.bw}-${p.brr}`, (p.br / p.w).toFixed(1), (p.br * 6 / Math.max(1, p.bb)).toFixed(2)]))
          : tab === 'team' ? h('div', {}, tbl(['Team', 'P', 'W', 'L', 'D/T'], Object.entries(s.teams).sort((a, b) => b[1].w - a[1].w).map(([id, t]) => [this.teams[id] ? this.teams[id].name : id, t.p, t.w, t.l, t.d])), ['T20', 'ODI', 'TEST'].map(f => { const x = s.high.filter(q => q.f === f).slice(0, 5); return x.length ? sect(`Highest ${FM[f]} totals`, x.map(q => h('div', { class: 'ln big' }, h('span', {}, `${q.tid} v ${q.opp}`), h('b', {}, `${R.score(q.r, q.w)} (${q.o})`)))) : null; }))
            : h('div', { class: 'list' }, ACHIEVEMENTS.map(([id, n, d]) => h('div', { class: 'p-row ' + (s.ach[id] ? '' : 'locked') }, h('span', { class: 'medal' }, s.ach[id] ? '★' : '☆'), h('div', { class: 'p-main' }, h('b', {}, n), h('small', {}, d)))));
      this.screen(h('div', {}, this.header('Records', () => this.mainMenu()), h('div', { class: 'stats' }, stat(s.matches, 'Matches'), stat(s.wins, 'Wins'), stat(s.bestStreak, 'Best streak'), stat(Object.keys(s.ach).length + '/' + ACHIEVEMENTS.length, 'Awards')),
        h('div', { class: 'chips center' }, [['bat', 'Batting'], ['bowl', 'Bowling'], ['team', 'Teams'], ['ach', 'Awards']].map(([k, l]) => h('button', { class: 'chip ' + (k === tab ? 'sel' : ''), onclick: () => this.recordsScreen(k) }, l))), body, h('p', { class: 'note' }, 'Records cover every match you finish, including any overs you simulated.')));
    },

    // ================= charts =================
    analysis(m, opts = {}) {
      const body = h('div', {}); let tab = 'worm', cur = m.cur, who = -1;
      const col = i => SER[m.innings[i].bat], nm = i => this.teams[m.teamIds[m.innings[i].bat]].short + (m.format === 'TEST' ? (i > 1 ? ' 2nd' : ' 1st') : '');
      const overs = i => { const n = m.innings[i]; let t = n.resumed ? n.resumed.r : 0; const L = n.overs.map(o => ({ runs: o.balls.reduce((a, x) => a + (x === 'W' ? 0 : /^\d+$/.test(x) ? +x : (parseInt(x, 10) || 0) + (/wd|nb/.test(x) ? 1 : 0)), 0), w: o.balls.filter(x => x === 'W').length })); if (!n.done && n.overBalls.length) L.push({ runs: n.overBalls.reduce((a, x) => a + (x === 'W' ? 0 : (parseInt(x, 10) || 0) + (/wd|nb/.test(x) ? 1 : 0)), 0), w: n.overBalls.filter(x => x === 'W').length }); return L.map(o => ({ ...o, total: t += o.runs })); };
      const tipEl = h('div', { class: 'tip' }, '\u00a0');
      const W = 340, Hh = 210, X0 = 32, Y0 = 184, PW = W - X0 - 34, PH = 164;
      const nice = v => { const p = 10 ** Math.floor(Math.log10(Math.max(1, v / 4))); return [1, 2, 5, 10].map(k => k * p).find(s => v / s <= 5) || p; };
      const frame = (ymax, xmax, base = 0) => { const g = [], st = Math.max(1, nice(ymax)); for (let y = 0; y <= ymax; y += st) { const yy = Y0 - y / ymax * PH; g.push(svg('line', { x1: X0, x2: X0 + PW, y1: yy, y2: yy, stroke: GRID })); g.push(svg('text', { x: X0 - 6, y: yy + 3.5, 'text-anchor': 'end' }, String(y))); } const sx = Math.max(1, nice(xmax)); for (let x = sx; x <= xmax; x += sx) g.push(svg('text', { x: X0 + x / xmax * PW, y: Y0 + 15, 'text-anchor': 'middle' }, String(Math.round(x + base)))); return g; };
      const legend = L => h('div', { class: 'legend' }, L.map(([c, l, s]) => h('span', {}, h('i', { style: `background:${c}`, class: s || '' }), l)));
      const render = () => {
        body.innerHTML = ''; tipEl.textContent = 'Tap the chart for details';
        body.append(h('div', { class: 'chips tabs' }, [['worm', 'Totals'], ['bars', 'Overs'], ['wagon', 'Shots'], ['pitch', 'Pitch'], ['com', 'Text']].map(([k, l]) => h('button', { class: 'chip ' + (tab === k ? 'sel' : ''), onclick: () => { tab = k; who = -1; render(); } }, l))));
        if (tab !== 'worm') body.append(h('div', { class: 'chips center' }, m.innings.map((n, i) => n.synthetic ? null : h('button', { class: 'chip ' + (cur === i ? 'sel' : ''), onclick: () => { cur = i; who = -1; render(); } }, `${nm(i)} ${R.score(n.runs, n.wkts)}`))));
        const n = m.innings[cur];
        if (tab === 'worm') {
          const all = m.innings.map((x, i) => ({ i, d: x.synthetic ? [] : overs(i), base: x.resumed ? Math.floor((x.balls / 6) - x.overs.length) : 0, r0: x.resumed ? x.resumed.r : 0 })).filter(s => s.d.length); if (m.format === 'TEST') all.splice(0, Math.max(0, all.length - 2));
          if (!all.length) { body.append(h('p', { class: 'note center' }, 'Nothing bowled yet.')); return; }
          const base = Math.min(...all.map(s => s.base)), xm = Math.max(m.overs ? m.overs - base : 0, ...all.map(s => s.d.length)), ym = Math.max(20, ...all.map(s => s.d[s.d.length - 1].total)) * 1.08; const px = x => X0 + x / xm * PW, py = y => Y0 - y / ym * PH;
          const s = svg('svg', { viewBox: `0 0 ${W} ${Hh}`, class: 'chart', role: 'img', 'aria-label': 'Cumulative runs by over' }, frame(ym, xm, base)); const ends = [];
          all.forEach((a, k) => { const c = m.format === 'TEST' ? SER[k] : col(a.i); a.c = c; const P = [[0, a.r0], ...a.d.map((o, j) => [j + 1, o.total])]; s.append(svg('path', { d: P.map((q, j) => (j ? 'L' : 'M') + px(q[0]).toFixed(1) + ' ' + py(q[1]).toFixed(1)).join(''), fill: 'none', stroke: c, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })); a.d.forEach((o, j) => { if (o.w) s.append(svg('circle', { cx: px(j + 1), cy: py(o.total), r: 4, fill: c, stroke: SURF, 'stroke-width': 2 })); }); let y = py(a.d[a.d.length - 1].total); if (ends.some(e => Math.abs(e - y) < 13)) y += 13; ends.push(y); s.append(svg('text', { x: Math.min(W - 30, px(a.d.length) + 6), y: y + 4, class: 'val' }, String(a.d[a.d.length - 1].total))); });
          const cross = svg('line', { y1: Y0 - PH, y2: Y0, stroke: MUTE, 'stroke-width': 1, visibility: 'hidden' }); s.append(cross);
          const mv = e => { const b = s.getBoundingClientRect(); const x = Math.max(1, Math.min(xm, Math.round(((e.clientX - b.left) / b.width * W - X0) / PW * xm))); cross.setAttribute('x1', px(x)); cross.setAttribute('x2', px(x)); cross.setAttribute('visibility', 'visible'); tipEl.textContent = `Over ${x + base}: ` + all.map(a => a.d[x - 1] ? `${nm(a.i)} ${a.d[x - 1].total}` : null).filter(Boolean).join(', '); }; s.addEventListener('pointerdown', mv); s.addEventListener('pointermove', mv);
          body.append(legend([...all.map(a => [a.c, nm(a.i)]), [MUTE, 'Dot: wicket in the over', 'dot']]), s, tipEl);
        } else if (tab === 'bars') {
          const d = overs(cur); if (!d.length) { body.append(h('p', { class: 'note center' }, 'Nothing bowled yet.')); return; }
          const show = d.slice(-60), off = d.length - show.length, ym = Math.max(12, ...show.map(o => o.runs)) * 1.1, bw = Math.min(24, PW / show.length - 2), c = m.format === 'TEST' ? SER[0] : col(cur); const s = svg('svg', { viewBox: `0 0 ${W} ${Hh}`, class: 'chart', role: 'img', 'aria-label': 'Runs scored in each over' }, frame(ym, show.length, off));
          show.forEach((o, j) => { const x = X0 + (j + 0.5) * PW / show.length, H = o.runs / ym * PH, r = Math.min(4, bw / 2, H); const g = svg('g', { on: { pointerdown: () => { tipEl.textContent = `Over ${off + j + 1}: ${o.runs} run${o.runs === 1 ? '' : 's'}${o.w ? `, ${o.w} wicket${o.w > 1 ? 's' : ''}` : ''}`; } } }, svg('rect', { x: X0 + j * PW / show.length, y: Y0 - PH, width: PW / show.length, height: PH, fill: 'transparent' }), H > 0 ? svg('path', { d: `M${x - bw / 2} ${Y0}V${Y0 - H + r}Q${x - bw / 2} ${Y0 - H} ${x - bw / 2 + r} ${Y0 - H}H${x + bw / 2 - r}Q${x + bw / 2} ${Y0 - H} ${x + bw / 2} ${Y0 - H + r}V${Y0}Z`, fill: c }) : null); for (let k = 0; k < o.w; k++) g.append(svg('circle', { cx: x, cy: Y0 - H - 7 - k * 9, r: 3.5, fill: INK })); s.append(g); });
          body.append(legend([[c, 'Runs in the over'], [INK, 'Wicket', 'dot']]), s, tipEl);
        } else if (tab === 'com') { const L = n.com.slice().reverse(); body.append(L.length ? h('div', { class: 'com' }, L.map(c => h('div', { class: 'com-l' }, h('small', {}, c[0]), h('i', { class: 'bl b' + c[1] }, c[1] === '0' ? '•' : c[1]), h('span', {}, c[2])))) : h('p', { class: 'note center' }, 'Commentary appears for balls you play, not simulated overs.')); } else {
          const key = tab === 'wagon' ? 0 : 1, names = tab === 'wagon' ? n.order : n.bowlerOrder; const present = [...new Set(n.log.map(x => x[key]))];
          if (who < 0 || !present.includes(who)) who = -1; const D = n.log.filter(x => who < 0 || x[key] === who);
          if (!n.log.length) { body.append(h('p', { class: 'note center' }, 'Maps are drawn from balls you play, not simulated overs.')); return; }
          body.append(h('select', { class: 'sel-input', onchange: e => { who = +e.target.value; render(); } }, [h('option', { value: '-1' }, tab === 'wagon' ? 'All batters' : 'All bowlers'), ...present.map(i => { const o = h('option', { value: String(i) }, m.names[names[i]]); if (i === who) o.selected = true; return o; })]));
          const K = x => x[3] ? ['#e66767', 'Wicket'] : x[2] === 6 ? ['#d95926', 'Six'] : x[2] === 4 ? ['#3987e5', 'Four'] : ['#8a97b3', 'Other'];
          if (tab === 'wagon') {
            const cx = 170, cy = 158, sc = 1.9, s = svg('svg', { viewBox: '0 0 340 272', class: 'chart', role: 'img', 'aria-label': 'Where runs were scored' }, svg('circle', { cx, cy: cy - 10.06 * sc, r: 66 * sc, fill: '#17351c', stroke: 'rgba(255,255,255,.5)' }), svg('rect', { x: cx - 2.5, y: cy - 20 * sc, width: 5, height: 20 * sc, fill: '#cdb98a' }));
            const S = D.filter(x => x[5] > 0 && (x[2] > 0 || x[3])); S.forEach(x => { const [c] = K(x), q = [cx + Math.sin(x[4]) * x[5] * sc, cy - Math.cos(x[4]) * x[5] * sc]; s.append(svg('line', { x1: cx, y1: cy, x2: q[0], y2: q[1], stroke: c, 'stroke-width': x[2] >= 4 || x[3] ? 2 : 1, 'stroke-opacity': x[2] >= 4 || x[3] ? 0.95 : 0.6, 'stroke-linecap': 'round' })); if (x[3]) s.append(svg('path', { d: `M${q[0] - 4} ${q[1] - 4}l8 8m0 -8l-8 8`, stroke: c, 'stroke-width': 2 })); });
            s.append(svg('text', { x: 24, y: 20 }, 'Leg'), svg('text', { x: 316, y: 20, 'text-anchor': 'end' }, 'Off')); const off = S.filter(x => x[4] > 0).reduce((a, x) => a + x[2], 0), all = S.reduce((a, x) => a + x[2], 0);
            body.append(legend([['#8a97b3', '1, 2, 3'], ['#3987e5', 'Four'], ['#d95926', 'Six'], ['#e66767', 'Out (cross)']]), s, h('p', { class: 'note center' }, all ? `${all} runs: ${Math.round(off / all * 100)}% off side, ${100 - Math.round(off / all * 100)}% leg side. Batter at the bottom of the pitch, off side always on the right.` : 'No scoring shots yet.'));
          } else {
            const cx = 170, y0 = 26, sc = 19, xs = 58, s = svg('svg', { viewBox: '0 0 340 300', class: 'chart', role: 'img', 'aria-label': 'Where deliveries pitched' }, svg('rect', { x: cx - 1.5 * xs, y: y0 - 14, width: 3 * xs, height: 274, fill: '#8f7f5b' }));
            [[0, 1.6, 'Yorker'], [1.6, 4, 'Full'], [4, 7.5, 'Good'], [7.5, 12.8, 'Short']].forEach(([a, b, l], i) => { if (i % 2) s.append(svg('rect', { x: cx - 1.5 * xs, y: y0 + a * sc, width: 3 * xs, height: (b - a) * sc, fill: 'rgba(0,0,0,.13)' })); s.append(svg('text', { x: 76, y: y0 + (a + b) / 2 * sc + 4, 'text-anchor': 'end' }, l)); });
            for (const x of [-0.1, 0, 0.1]) s.append(svg('rect', { x: cx + x * xs * 1.1 - 1.5, y: y0 - 20, width: 3, height: 18, fill: '#fff' }));
            D.forEach(x => { const [c] = K(x), px = cx - Math.max(-1.4, Math.min(1.4, x[7])) * xs, py = y0 + Math.max(0, Math.min(12.6, x[6])) * sc; s.append(x[3] ? svg('path', { d: `M${px - 5} ${py - 5}l10 10m0 -10l-10 10`, stroke: '#fff', 'stroke-width': 3 }) : svg('circle', { cx: px, cy: py, r: 4.5, fill: x[2] ? c : '#1b2742', stroke: SURF, 'stroke-width': 1.5 })); });
            const good = D.filter(x => x[6] >= 4 && x[6] < 7.5).length; body.append(legend([['#1b2742', 'Dot ball'], ['#8a97b3', '1, 2, 3'], ['#3987e5', 'Four'], ['#d95926', 'Six'], ['#fff', 'Wicket (cross)']]), s, h('p', { class: 'note center' }, `${D.length} ball${D.length === 1 ? '' : 's'}, ${Math.round(good / D.length * 100)}% on a good length. As the bowler sees it, off side on the left.`));
          }
        }
      };
      render(); this.modal('Match centre', body, [{ label: 'Close', cls: 'gold' }], { cls: 'wide tall', hold: opts.hold });
    },

    // ================= field editor =================
    fieldMenu(done) {
      const g = this.game, st = this.app.settings; st.customFields = st.customFields || {};
      const lim = C.fieldLimit(g.m); const mini = (k) => { const cf = st.customFields[k]; const pos = cf ? cf.map(([u, z]) => ({ x: u, z })) : fieldPositions(g.m.format, g.spin, lim, 1, k); const s = svg('svg', { viewBox: '-70 -80 140 140', class: 'mini-f' }, svg('circle', { cx: 0, cy: -FIELD_CZ * -1, r: 66, fill: '#235c2a' }), svg('rect', { x: -2, y: -20, width: 4, height: 20, fill: '#cdb98a' })); for (const p of pos) s.append(svg('circle', { cx: p.x, cy: p.z, r: 4.2, fill: '#fff' })); return s; };
      const tile = k => { const c = /^Custom/.test(k), has = !c || st.customFields[k]; return h('div', { class: 'f-tile ' + (g.fieldPreset === k ? 'sel' : '') }, h('button', { class: 'f-pick', onclick: () => { md.close(); if (!has) { this.fieldEditor(k, done); return; } g.fieldPreset = k; done(); } }, has ? mini(k) : h('div', { class: 'f-new' }, '+'), h('span', {}, k)), c && has ? h('button', { class: 'f-edit', onclick: () => { md.close(); this.fieldEditor(k, done); } }, 'Edit') : null); };
      const [any, pace, spin] = FIELD_GROUPS, groups = [...(g.spin ? [spin, any, pace] : [pace, any, spin]), ['Your own', ['Custom 1', 'Custom 2', 'Custom 3']]];
      const md = this.modal('Set the field', h('div', {}, lim.name ? h('p', { class: 'note' }, `${lim.name}: up to ${lim.max} fielders outside the ring.`) : null, groups.map(([t, keys]) => [h('h3', { class: 'f-h' }, t), h('div', { class: 'f-grid' }, keys.map(tile))]).flat()), [{ label: 'Close' }], { cls: 'wide' });
    },
    // Tap a fielder, then tap a spot or a named position. Dragging moves the fielder without it sitting under the finger.
    fieldEditor(key, done) {
      const g = this.game, st = this.app.settings, lim = C.fieldLimit(g.m), clampTo = (x, z) => {
        const d = Math.hypot(x, z - FIELD_CZ); if (d > 63.5) { x *= 63.5 / d; z = FIELD_CZ + (z - FIELD_CZ) * 63.5 / d; }
        if (Math.abs(x) < 2.6 && z > -21.5 && z < 1.5) x = x < 0 ? -2.6 : 2.6; return [+x.toFixed(1), +z.toFixed(1)];
      };
      const preset = k => fieldPositions(g.m.format, g.spin, lim, 1, k).map(p => [p.x, p.z]);
      let pos = (st.customFields[key] || preset(/^Custom/.test(g.fieldPreset) ? 'Balanced' : g.fieldPreset)).map(p => p.slice()), sel = 0, zoom = false;
      const info = h('p', { class: 'note center' }), who = h('b', {}), s = svg('svg', { class: 'f-ed' }, svg('circle', { cx: 0, cy: FIELD_CZ, r: 66, fill: '#235c2a', stroke: '#fff', 'stroke-width': 0.6 }), svg('path', { d: `M-27.4 ${-PITCH}A27.4 27.4 0 0 1 27.4 ${-PITCH}V0A27.4 27.4 0 0 1 -27.4 0Z`, fill: 'none', stroke: 'rgba(255,255,255,.6)', 'stroke-width': 0.5, 'stroke-dasharray': '2 2' }), svg('rect', { x: -1.5, y: -20, width: 3, height: 20, fill: '#cdb98a' }), svg('circle', { cx: 0.3, cy: 17, r: 1.2, fill: '#8a97b3' }));
      const sides = [svg('text', { class: 'ft' }, 'Leg'), svg('text', { 'text-anchor': 'end', class: 'ft' }, 'Off')]; s.append(...sides);
      const dots = pos.map(() => { const halo = svg('circle', { fill: 'none', stroke: '#fff' }), c = svg('circle', {}), t = svg('text', { class: 'ft', 'text-anchor': 'middle' }), G = svg('g', {}, halo, c, t); s.append(G); return { G, halo, c, t }; });
      const view = () => zoom ? [-24, -23, 48] : [-72, -82, 144], near = (x, z) => pos.map((p, i) => [Math.hypot(p[0] - x, p[1] - z), i]).filter(d => d[0] < view()[2] * 0.075).sort((a, b) => a[0] - b[0]).map(d => d[1]);
      const zb = h('button', { class: 'chip', onclick: () => { zoom = !zoom; draw(); } }), spots = [];
      const go = name => { const to = spotAt(name), j = pos.findIndex((p, i) => i !== sel && Math.hypot(p[0] - to[0], p[1] - to[1]) < 0.5); if (j >= 0) pos[j] = pos[sel]; pos[sel] = to; draw(); };
      const draw = () => {
        const [vx, vy, vw] = view(), k = vw / 144; s.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vw}`); zb.textContent = zoom ? 'Whole field' : 'Zoom in on slips';
        sides.forEach((t, i) => { t.setAttribute('x', i ? vx + vw - 4 * k : vx + 4 * k); t.setAttribute('y', vy + 8 * k); t.style.fontSize = 4.6 * k + 'px'; });
        let out = 0;
        pos.forEach((p, i) => {
          const o = outsideRing(p[0], p[1]), d = dots[i], on = i === sel; if (o) out++;
          d.G.setAttribute('transform', `translate(${p[0]} ${p[1]})`); d.c.setAttribute('r', (on ? 4.2 : 3.2) * k); d.c.setAttribute('fill', on ? '#ff8a00' : o ? '#ffd23f' : '#fff');
          d.halo.setAttribute('r', on ? 6.4 * k : 0); d.halo.setAttribute('stroke-width', 0.8 * k);
          const crowd = pos.some((q, j) => j !== i && (j === sel || j < i) && !on && Math.abs(q[0] - p[0]) < 15 * k && Math.abs(q[1] - p[1]) < 5 * k);
          const low = p[1] < vy + 14 * k || pos.some((q, j) => j !== i && Math.abs(q[0] - p[0]) < 17 * k && p[1] - q[1] > 0 && p[1] - q[1] < 13 * k);
          d.t.style.fontSize = 4.6 * k + 'px'; d.t.setAttribute('y', (low ? (on ? 11.5 : 8) : (on ? -7.5 : -5)) * k); d.t.textContent = crowd ? '' : posLabel(nearestPos(p[0], p[1]));
        });
        s.append(dots[sel].G); // selected on top
        who.textContent = posLabel(nearestPos(...pos[sel]));
        for (const [b, n] of spots) { const to = spotAt(n), at = pos.findIndex(p => Math.hypot(p[0] - to[0], p[1] - to[1]) < 0.5); b.classList.toggle('sel', at === sel); b.classList.toggle('used', at >= 0 && at !== sel); }
        info.textContent = `${out} outside the ring` + (g.m.format === 'TEST' ? '' : out > lim.max ? `, only ${lim.max} allowed right now. Extras will come in to the ring` : `, ${lim.max} allowed right now`); info.classList.toggle('warn-t', out > lim.max);
      };
      let d = null; const at = e => { const b = s.getBoundingClientRect(), v = view(); return [(e.clientX - b.left) / b.width * v[2] + v[0], (e.clientY - b.top) / b.height * v[2] + v[1]]; };
      s.addEventListener('pointerdown', e => { if (d) return; e.preventDefault(); s.setPointerCapture(e.pointerId); const [x, z] = at(e); d = { id: e.pointerId, x, z, cx: e.clientX, cy: e.clientY, near: near(x, z), moved: false }; });
      s.addEventListener('pointermove', e => {
        if (!d || e.pointerId !== d.id) return;
        if (!d.moved) { if (Math.hypot(e.clientX - d.cx, e.clientY - d.cy) < 7) return; d.moved = true; if (d.near.length && !d.near.includes(sel)) sel = d.near[0]; d.from = pos[sel].slice(); }
        const [x, z] = at(e); pos[sel] = clampTo(d.from[0] + x - d.x, d.from[1] + z - d.z); draw();
      });
      s.addEventListener('pointerup', e => {
        if (!d || e.pointerId !== d.id) return; const q = d; d = null; if (q.moved) return;
        if (q.near.length) sel = q.near[(q.near.indexOf(sel) + 1) % q.near.length]; else pos[sel] = clampTo(q.x, q.z); // tapping a bunch again picks the next one
        draw();
      });
      s.addEventListener('pointercancel', () => { d = null; });
      const rows = FIELD_SPOTS.map(([l, L]) => h('div', { class: 'f-row' }, h('span', {}, l), h('div', { class: 'chips scroll' }, L.map(([t, n]) => { const b = h('button', { class: 'chip', onclick: () => go(n) }, t); spots.push([b, n]); return b; }))));
      this.modal(key, h('div', { class: 'f-edit-b' }, h('p', { class: 'note' }, 'Tap a fielder, then tap where they should go. Or drag to fine-tune.'), s, info,
        h('div', { class: 'f-row top' }, h('span', { class: 'f-who' }, 'Moving ', who), zb), rows,
        h('div', { class: 'f-row' }, h('span', {}, 'Reset'), h('div', { class: 'chips scroll' }, FIELD_PRESETS.map(k => h('button', { class: 'chip', onclick: () => { pos = preset(k); draw(); } }, k))))),
        [{ label: 'Cancel', fn: done }, { label: 'Save field', cls: 'gold', fn: () => { st.customFields[key] = pos; this.app.saveSettings(); g.fieldPreset = key; done(); } }], { cls: 'wide' });
      draw();
    },

    // ================= in-play overlays =================
    liveUI(kind, n) {
      const e = $('#live'); if (!e || (!kind && !e.dataset.k)) return; e.innerHTML = ''; e.dataset.k = kind || ''; if (!kind) { this.catchRing(null); return; }
      const b = (l, c, f) => h('button', { class: 'live-b ' + c, onpointerdown: ev => { ev.stopPropagation(); ev.preventDefault(); f(); } }, l), g = this.game;
      if (kind === 'run') { $('#controls').innerHTML = ''; e.append(b('BACK', 'no', () => g.callBack()), b('RUN', 'go', () => g.callRun()), b('DIVE', 'dive off', () => g.callDive())); }
      if (kind === 'review') { $('#controls').innerHTML = ''; e.append(b(`REVIEW (${n} left)`, 'rev', () => g.startReview())); }
    },
    // Batting: a small live map of the field, turned the way the camera looks. Tap it for a bigger one with names.
    miniField(g) {
      const e = $('#mini'); if (!e) return; const on = !!g.m && g.userRole() === 'bat' && ['wait', 'runup', 'flight', 'live'].includes(g.phase);
      if (on !== (e.className === 'show')) e.className = on ? 'show' : ''; if (!on || (this._mini = (this._mini || 0) + 1) % 3) return;
      const c = e.getContext('2d'), k = 104 / 68, X = x => 108 - x * k, Y = z => 108 - (z - FIELD_CZ) * k, dot = (p, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(X(p.x), Y(p.z), r, 0, 7); c.fill(); };
      c.clearRect(0, 0, 216, 216); c.fillStyle = 'rgba(26,82,36,.88)'; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(108, 108, 66 * k, 0, 7); c.fill(); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.45)'; c.setLineDash([5, 5]); c.beginPath(); c.arc(108, Y(0), 27.4 * k, Math.PI, 0); c.arc(108, Y(-PITCH), 27.4 * k, 0, Math.PI); c.closePath(); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#cdb98a'; c.fillRect(105, Y(0), 6, PITCH * k);
      for (const f of g.fielders) dot(f.h.root.position, 5.5, '#fff'); dot(g.hKeeper.root.position, 4.5, '#b9c6de'); dot(g.hBowler.root.position, 4.5, '#b9c6de');
      if (g.phase === 'live') dot(g.ballMesh.position, 5, '#ff4d63');
    },
    fieldView() {
      const g = this.game; if (!g.m || !['wait', 'runup'].includes(g.phase)) return;
      const P = g.fielders.map(f => ({ x: -f.home.x, y: -f.home.z, n: posLabel(f.name) })), s = svg('svg', { viewBox: '-72 -62 144 144', class: 'f-ed' }, svg('circle', { cx: 0, cy: -FIELD_CZ, r: 66, fill: '#235c2a', stroke: '#fff', 'stroke-width': 0.6 }), svg('path', { d: `M-27.4 0A27.4 27.4 0 0 1 27.4 0V${PITCH}A27.4 27.4 0 0 1 -27.4 ${PITCH}Z`, fill: 'none', stroke: 'rgba(255,255,255,.6)', 'stroke-width': 0.5, 'stroke-dasharray': '2 2' }), svg('rect', { x: -1.5, y: 0, width: 3, height: 20, fill: '#cdb98a' }), svg('circle', { cx: 0, cy: 1, r: 1.8, fill: '#ffd23f' }));
      const slips = P.filter(p => p.n === 'Slip').length;
      P.forEach((p, i) => {
        s.append(svg('circle', { cx: p.x, cy: p.y, r: 3, fill: outsideRing(p.x, -p.y) ? '#ffd23f' : '#fff' })); if (p.n === 'Slip' && P.findIndex(q => q.n === 'Slip') !== i) return;
        const low = P.some(q => q !== p && Math.abs(q.x - p.x) < 17 && p.y - q.y > 0 && p.y - q.y < 12) || p.y < -48;
        s.append(svg('text', { x: Math.max(-58, Math.min(58, p.x)), y: p.y + (low ? 8 : -4.6), class: 'ft', 'text-anchor': 'middle' }, p.n === 'Slip' && slips > 1 ? `${slips} slips` : p.n));
      });
      this.modal('Their field', h('div', {}, h('p', { class: 'note' }, 'Turned the way you see it. You are the gold dot, facing down the screen. Swipe towards the gaps.'), s), [{ label: 'Back to batting', cls: 'gold' }], { cls: 'wide', hold: true });
    },
    // the two batters crossing, runs completed, and the throw coming in
    runPanel(v) {
      const e = $('#runp'); if (!e) return; if (!v) { if (e.className) e.className = ''; return; }
      if (!e.firstChild) e.append(h('div', { class: 'rp-h' }, h('b', {}), h('span', {})), h('div', { class: 'rp-t' }, h('i', { class: 'rp-e' }), h('i', { class: 'rp-e r' }), h('i', { class: 'rp-d n' }), h('i', { class: 'rp-d s' })), h('div', { class: 'rp-l' }, h('span', {}, 'Batting end'), h('span', {}, 'Bowling end')), h('div', { class: 'rp-b' }, h('span', {}, 'Throw'), h('div', {}, h('i', {}))));
      const q = s => e.querySelector(s), set = (el, t) => { if (el.textContent !== t) el.textContent = t; };
      const txt = v.out ? 'RUN OUT' : v.dive ? 'Diving!' : v.back ? 'Going back' : v.going ? `Running ${v.n + 1}${['st', 'nd', 'rd'][v.n] || 'th'}${v.queue ? ', then again' : ''}` : v.dead ? 'Safe' : v.thrown ? 'Throw coming in' : v.n ? 'Safe, run again?' : 'Run?';
      e.className = 'show' + (v.out ? ' out' : '') + (v.going || v.dive ? ' go' : ''); set(q('.rp-h b'), `${v.n} run${v.n === 1 ? '' : 's'}`); set(q('.rp-h span'), txt);
      const x = v.swap ? 1 - v.p : v.p; q('.rp-d.s').style.left = x * 100 + '%'; q('.rp-d.n').style.left = (1 - x) * 100 + '%';
      const E = e.querySelectorAll('.rp-e'); E[0].classList.toggle('hot', v.end === 0); E[1].classList.toggle('hot', v.end === 1);
      q('.rp-b').style.opacity = v.thrown ? 1 : 0.35; q('.rp-b i').style.width = v.ball * 100 + '%';
      const d = $('#live .dive'); if (d) d.classList.toggle('off', !this.game.canDive());
    },
    catchRing(k, pos, cam) {
      const e = $('#ring'); if (!e) return; if (k == null) { e.style.display = 'none'; return; }
      const v = (this._rv = this._rv || new THREE.Vector3()).copy(pos).project(cam); const x = Math.max(70, Math.min(innerWidth - 70, (v.x + 1) / 2 * innerWidth)), y = Math.max(230, Math.min(innerHeight - 190, (1 - v.y) / 2 * innerHeight));
      e.style.display = 'block'; e.style.transform = `translate(${x}px,${y}px)`; e.firstChild.style.transform = `scale(${1 + k * 2.4})`;
    },
    shotLabel(n) { n = n[0].toUpperCase() + n.slice(1); this.timing2 = n; const e = $('#shot'); e.textContent = n; e.className = 'show'; clearTimeout(this._sl); this._sl = setTimeout(() => e.className = '', 1500); },
    commentary(t) { const e = $('#com'); e.textContent = t; e.className = 'show'; clearTimeout(this._cm); this._cm = setTimeout(() => e.className = '', 4200); },
    replayTag(clip) { const e = $('#rtag'); if (!e) return; e.innerHTML = ''; e.className = clip ? 'show' : ''; $('#hud').classList.toggle('cine', !!clip); if (clip) e.append(h('b', {}, 'REPLAY'), h('span', {}, clip.title), h('small', {}, 'Tap to skip')); },
    milestone(big, sub) { const e = $('#mile'); if (!e) return; e.innerHTML = ''; e.className = big ? 'show' : ''; $('#hud').classList.toggle('cine', !!big); if (big) e.append(h('b', {}, big), h('span', {}, sub)); },
    reviewPanel(o) {
      const e = $('#drs'); if (!e) return; if (!o) { if (e.className) { e.className = ''; e.innerHTML = ''; } return; }
      if (o.rows) { this._rr = o; e.innerHTML = ''; e.className = 'show'; e.append(h('div', { class: 'drs-t' }, o.title), ...o.rows.map(r => h('div', { class: 'drs-r' }, h('span', {}, r[0]), h('b', {}, '...'))), h('div', { class: 'drs-v' })); return; }
      const rows = this._rr.rows; e.querySelectorAll('.drs-r').forEach((x, i) => { if (i <= o.step && i < 3) { x.lastChild.textContent = rows[i][1]; x.lastChild.className = rows[i][2]; } }); if (o.verdict) { const v = e.querySelector('.drs-v'); v.textContent = o.verdict; v.className = 'drs-v ' + (o.verdict === 'OUT' ? 'r' : 'g'); }
    },
    dayBreak(m, cb) {
      const inn = R.curInn(m), d = C.dayOf(m) - 1, tot = R.teamTotals(m), lead = tot[inn.bat] - tot[inn.bowl]; const T = this.teams[m.teamIds[inn.bat]];
      this.modal(`Stumps, day ${d}`, h('div', {}, this.inningsSummary(m, inn), h('p', { class: 'center big-note' }, m.cur ? (lead >= 0 ? `${T.name} lead by ${lead}` : `${T.name} trail by ${-lead}`) : `${T.name} ${R.score(inn.runs, inn.wkts)}`), h('p', { class: 'note center' }, 'The pitch will wear a little more tomorrow.')), [{ label: 'Match centre', keep: true, fn: () => this.analysis(m) }, { label: `Start day ${d + 1}`, cls: 'gold', fn: cb }], { cls: 'wide' });
    },
    pickBatter(m, cb) {
      const inn = R.curInn(m), k = inn.nextIn - 1, cur = inn.order[k]; const L = inn.order.slice(k).map(id => R.findPlayer(this.teams, id)).filter(Boolean);
      const choose = id => { if (id !== cur) { const j = inn.order.indexOf(id); inn.order[j] = cur; inn.order[k] = id; if (inn.striker === cur) inn.striker = id; else inn.nonStriker = id; this.game.save(); } md.close(); cb(); };
      const md = this.modal('Next batter', h('div', {}, this.miniScore(m), h('div', { class: 'list' }, L.map(p => h('div', { class: 'p-row ' + (p.id === cur ? 'sel' : ''), onclick: () => choose(p.id) }, h('div', { class: 'p-main' }, h('b', {}, p.name), h('small', {}, `${ROLE_NAMES[p.role]} · ${p.bat === 'L' ? 'Left' : 'Right'}-hander${p.id === cur ? ' · next in the order' : ''}`)), h('span', { class: 'ovr o-silver' }, String(p.batSkill)))))), [], { cls: 'wide' });
    },

    // ================= after the match =================
    finishSeries(m, ex) { // a tied knockout is only settled by a Super Over, which can itself be tied
      const app = this.app, s = app.series, f = s.fixtures[m.seriesFix]; ex.label = 'Continue series'; ex.fn = () => this.seriesHub();
      if (m.superOver ? m.result.winner < 0 : f && f.ko && m.result.winner < 0) {
        if (!m.superOver) { s.tie = { teamIds: m.teamIds, innings: m.innings.map(({ bat, bowl, runs, wkts, balls, bs, bw }) => ({ bat, bowl, runs, wkts, balls, bs, bw })), overs: m.overs, names: m.names, result: m.result }; app.saveSeries(); }
        ex.mustSO = true; return ex;
      }
      if (m.superOver) { if (s.tie) { const t = s.tie; delete s.tie; t.superOver = m.teamIds[m.result.winner]; t.seriesFix = m.seriesFix; t.seriesId = m.seriesId; app.recordSeriesMatch(t); } } else { delete s.tie; app.recordSeriesMatch(m); }
      const left = s.fixtures.some(q => !q.done); if (s.bilateral ? !left : f && f.ko && f.name === 'Final') {
        let won; if (s.bilateral) { const r = SR.seriesScore(s).w; won = r[s.user] > r[s.opp]; } else won = f.res.w === s.user;
        if (won) { ex.ach[s.bilateral ? 'seriesWon' : 'cupWon'] = true; ex.nodes.push(h('p', { class: 'center big-note' }, s.bilateral ? 'You win the series!' : 'You are the champions!')); }
      }
      return ex;
    },
    finishMode(m, pom) { // updates the owning mode, returns { extra nodes, next label, next fn }
      const app = this.app, x = m.ctx, ex = { nodes: [], label: 'Main menu', fn: () => this.mainMenu(), ach: {} }, S0 = app.settings;
      ex.ach.legend = (m.difficulty || (S0.diffBatPace === S0.diffBowl && S0.diffBatSpin === S0.diffBowl ? S0.diffBowl : '')) === 'legend';
      if (m.seriesFix != null && app.series && app.series.id === m.seriesId) return this.finishSeries(m, ex);
      if (!x) {
        if (!m.superOver) ex.again = () => { const c = { format: m.format, overs: m.overs, time: m.time, pitch: m.pitch, weather: m.weather, user: m.teamIds[0], opp: m.teamIds[1], back: null, ctx: null, focus: null, locked: false }; this.setup = c; this.toss(); };
        return ex;
      }
      if (x.mode === 'mgr') return this.finishMgr(m, ex);
      const won = m.result.winner === m.userTeam;
      if (x.mode === 'career' && app.modes.career && !m.superOver) { const c = app.modes.career, g = M.careerResult(c, m, this.teams, pom && pom.id === c.pid); ex.ach.careerMatches = M.careerMatches(c); ex.nodes.push(h('div', { class: 'xp-box' }, h('h3', { class: 'sub' }, `+${g.xp} XP` + (g.pts ? ` · ${g.pts} skill point${g.pts > 1 ? 's' : ''} earned` : '')), g.lines.map(l => h('div', { class: 'ln' }, h('span', {}, l[0]), h('b', {}, '+' + l[1]))))); app.saveTeams(); }
      if (x.mode === 'career') { ex.label = 'Player career'; ex.fn = () => this.careerHub(); }
      if (x.mode === 'scenario') { const s = app.modes.stars = app.modes.stars || {}; if (won) { const n = M.STARS[m.difficulty] || 1; s[x.id] = Math.max(s[x.id] || 0, n); ex.nodes.push(h('p', { class: 'center stars big' }, '★'.repeat(n))); } ex.label = 'Challenges'; ex.fn = () => this.challenges(); const sc = M.SCENARIOS.find(q => q.id === x.id); if (sc) ex.retry = () => { const n = M.buildScenario(sc, this.teams, m.teamIds[0], m.teamIds[1], m.difficulty); n.name = sc.name; app.startMatch(n); }; }
      app.saveModes(); return ex;
    },
  });
}
