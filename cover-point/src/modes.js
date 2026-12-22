// Series, World Cup, player career and challenge scenarios. State is plain JSON.
import * as R from './rules.js';
import * as AI from './ai.js';
import { matchTotals, blankPlayer, addToPlayer } from './stats.js';
import { PITCHES, WEATHER } from './conditions.js';

const pickOf = o => { const k = Object.keys(o); return k[Math.floor(Math.random() * k.length)]; };
export const randomPitch = () => Math.random() < 0.4 ? 'balanced' : pickOf(PITCHES);
export const randomWeather = () => Math.random() < 0.5 ? 'clear' : pickOf(WEATHER);

export function defaultXI(t, fmt) {
  const xi = t.players.filter(p => p.pos[fmt] > 0).sort((a, b) => a.pos[fmt] - b.pos[fmt]).map(p => p.id);
  if (xi.length < 11) { const rest = t.players.filter(p => !xi.includes(p.id)).sort((a, b) => b.ovr - a.ovr); while (xi.length < 11 && rest.length) xi.push(rest.shift().id); }
  return xi.slice(0, 11);
}
export function defaultKeeper(t, xi) {
  const ps = xi.map(id => t.players.find(p => p.id === id)); const wk = ps.filter(p => p.role === 'WK');
  return wk.length ? wk[wk.length - 1].id : ps.slice().sort((a, b) => b.field - a.field)[0].id;
}
export function teamOvr(t, fmt) { const xi = defaultXI(t, fmt); return Math.round(xi.reduce((a, id) => a + t.players.find(p => p.id === id).ovr, 0) / Math.max(1, xi.length)); }

// ---------- headless match ----------
export function stepSim(m, teams, autoAll) {
  const inn = R.curInn(m);
  if (!inn.curBowler) R.setBowler(m, R.aiPickBowler(m, teams));
  if (inn.balls % 6 === 0 && (autoAll || m.focus || m.userTeam !== inn.bat) && R.aiShouldDeclare(m)) { R.declare(m); return null; }
  const o = AI.simBall(m, R.findPlayer(teams, inn.striker), R.findPlayer(teams, inn.curBowler), m.xi[inn.bowl], m.keeper[inn.bowl]);
  return R.applyBall(m, o);
}
export function advanceInnings(m) { // returns false when the match is over
  const nx = R.nextInnings(m); if (nx === null) return false;
  if (typeof nx === 'object') { const e = Math.random() < 0.7; m.followOn = e; R.startInnings(m, e ? 1 - nx.leader : nx.leader); }
  else R.startInnings(m, nx);
  return true;
}
export function simFull(teams, a, b, fmt, overs) {
  const xa = defaultXI(teams[a], fmt), xb = defaultXI(teams[b], fmt);
  const m = R.newMatch({ format: fmt, overs, teamA: a, teamB: b, xiA: xa, xiB: xb, keeperA: defaultKeeper(teams[a], xa), keeperB: defaultKeeper(teams[b], xb), userTeam: -1, pitch: randomPitch(), weather: randomWeather() }, teams);
  R.startInnings(m, Math.random() < 0.5 ? 0 : 1);
  let g = 0; while (!m.result && g++ < 6000) { if (R.curInn(m).done) { if (!advanceInnings(m)) break; } else stepSim(m, teams, true); }
  return m;
}

// ---------- series ----------
export function newSeries(o) { return { type: 'series', id: Date.now(), fmt: o.fmt, overs: o.overs, user: o.user, opp: o.opp, n: o.n, diff: o.diff, results: [], stats: {}, done: false }; }
export function seriesScore(s) { return [s.results.filter(r => r.w === s.user).length, s.results.filter(r => r.w === s.opp).length]; }
function addStats(store, m) { for (const [pid, x] of Object.entries(matchTotals(m))) { const p = store[pid] = store[pid] || blankPlayer(m.names[pid], m.teamIds[x.team]); addToPlayer(p, x); } }
export function seriesResult(s, m, teams) {
  s.results.push({ w: m.result.winner < 0 ? null : m.teamIds[m.result.winner], text: R.resultText(m, teams) });
  addStats(s.stats, m);
  if (s.results.length >= s.n) s.done = true;
  const [a, b] = seriesScore(s);
  return { seriesWon: s.done && a > b };
}

// ---------- world cup ----------
export function newCup(o, teams) {
  let ids = Object.keys(teams).filter(id => teams[id].players.length >= 11).sort((a, b) => teamOvr(teams[b], o.fmt) - teamOvr(teams[a], o.fmt)).slice(0, 12);
  if (!ids.includes(o.user)) ids[ids.length - 1] = o.user;
  if (ids.length % 2) ids.pop();
  // seeded in pairs so the groups stay even
  const G = [[], []];
  for (let i = 0; i < ids.length; i += 2) { const f = Math.random() < 0.5 ? 0 : 1; G[f].push(ids[i]); if (ids[i + 1]) G[1 - f].push(ids[i + 1]); }
  const fixtures = [];
  G.forEach((g, gi) => {
    const L = g.slice(); if (L.length % 2) L.push(null); const n = L.length;
    for (let r = 0; r < n - 1; r++) { for (let i = 0; i < n / 2; i++) { const a = L[i], b = L[n - 1 - i]; if (a && b) fixtures.push({ r, g: gi, a, b, res: null }); } L.splice(1, 0, L.pop()); }
  });
  return { type: 'cup', id: Date.now(), fmt: o.fmt, overs: o.overs, user: o.user, diff: o.diff, groups: G, fixtures, round: 0, stage: 'group', stats: {}, champion: null, done: false };
}
export function cupTable(c, gi) {
  const T = {}; for (const id of c.groups[gi]) T[id] = { id, p: 0, w: 0, l: 0, d: 0, pts: 0, rf: 0, of: 0, ra: 0, oa: 0 };
  for (const f of c.fixtures) if (f.res && f.g === gi) for (const s of ['a', 'b']) {
    const me = T[f[s]], ot = s === 'a' ? 'b' : 'a'; me.p++;
    if (f.res.w === f[s]) { me.w++; me.pts += 2; } else if (!f.res.w) { me.d++; me.pts++; } else me.l++;
    me.rf += f.res[s][0]; me.of += f.res[s][1]; me.ra += f.res[ot][0]; me.oa += f.res[ot][1];
  }
  const L = Object.values(T); for (const t of L) t.nrr = (t.of ? t.rf / t.of : 0) - (t.oa ? t.ra / t.oa : 0);
  return L.sort((x, y) => y.pts - x.pts || y.nrr - x.nrr);
}
export function cupCurrent(c) { return c.fixtures.filter(f => f.r === c.round && !f.res); }
export function cupUserFixture(c) { return cupCurrent(c).find(f => f.a === c.user || f.b === c.user) || null; }
function setRes(c, f, m, teams) {
  const side = id => { const t = m.teamIds.indexOf(id); const inn = m.innings.find(i => i.bat === t); return inn ? [inn.runs, inn.wkts >= 10 ? m.overs : inn.balls / 6, inn.wkts] : [0, 0, 0]; };
  f.res = { w: m.result.winner < 0 ? null : m.teamIds[m.result.winner], a: side(f.a), b: side(f.b), text: R.resultText(m, teams) };
  addStats(c.stats, m);
}
// Knockout ties without a Super Over go to a coin toss between even sides
export function cupPlay(c, teams, m) { // m = the user's finished match, or null to simulate everything left in the round
  const uf = cupUserFixture(c);
  if (m && uf) setRes(c, uf, m, teams);
  for (const f of cupCurrent(c)) { const s = simFull(teams, f.a, f.b, c.fmt, c.overs); setRes(c, f, s, teams); if (!f.res.w && c.stage !== 'group') f.res.w = Math.random() < 0.5 ? f.a : f.b; }
  advanceCup(c);
}
export function superOverResult(c, winner) { const f = c.fixtures.find(x => x.pendingSO); if (f) { f.res.w = winner; f.res.text += ', settled by a Super Over'; delete f.pendingSO; } }
function advanceCup(c) {
  if (cupCurrent(c).length) return;
  c.round++;
  if (cupCurrent(c).length) return;
  if (c.stage === 'group') {
    const A = cupTable(c, 0), B = cupTable(c, 1); c.stage = 'semi';
    c.fixtures.push({ r: c.round, g: 'SF1', a: A[0].id, b: B[1].id, res: null }, { r: c.round, g: 'SF2', a: B[0].id, b: A[1].id, res: null });
  } else if (c.stage === 'semi') {
    const s = c.fixtures.slice(-2); c.stage = 'final'; c.fixtures.push({ r: c.round, g: 'Final', a: s[0].res.w, b: s[1].res.w, res: null });
  } else { c.champion = c.fixtures[c.fixtures.length - 1].res.w; c.stage = 'done'; c.done = true; }
}

// ---------- career ----------
const ROLE_START = { BAT: [66, 18, 66], BAR: [62, 58, 66], BWAR: [56, 63, 66], BOWL: [28, 67, 62], WK: [64, 0, 72] };
const ROLE_POS = { BAT: 4, BAR: 6, BWAR: 7, BOWL: 9, WK: 7 };
export function newCareer(o, teams) {
  const [bs, bw, fl] = ROLE_START[o.role];
  const p = { id: o.tid + '_me' + Date.now().toString(36), name: o.name, num: o.num, age: 19, role: o.role, bat: o.bat, style: o.role === 'WK' ? '-' : o.style, bowlHand: o.hand, ovr: 0, batSkill: bs, bowlSkill: o.style === '-' ? 5 : bw, field: fl, pos: { T20: 0, ODI: 0, TEST: 0 }, me: true };
  p.ovr = careerOvr(p);
  teams[o.tid].players.push(p);
  const c = { type: 'career', id: Date.now(), tid: o.tid, pid: p.id, xp: 0, pts: 3, season: 1, idx: 0, diff: o.diff, short: o.short, fixtures: [], totals: { T20: blankPlayer(p.name, o.tid), ODI: blankPlayer(p.name, o.tid), TEST: blankPlayer(p.name, o.tid) }, log: [], wins: 0, awards: 0 };
  c.fixtures = seasonFixtures(c, teams); return c;
}
export function careerOvr(p) {
  const w = { BAT: [0.85, 0, 0.15], BAR: [0.55, 0.35, 0.1], BWAR: [0.35, 0.55, 0.1], BOWL: [0.05, 0.85, 0.1], WK: [0.65, 0, 0.35] }[p.role];
  return Math.round(p.batSkill * w[0] + p.bowlSkill * w[1] + p.field * w[2]);
}
export function careerPlayer(c, teams) { return R.findPlayer(teams, c.pid); }
function seasonFixtures(c, teams) {
  const opps = Object.keys(teams).filter(id => id !== c.tid && teams[id].players.length >= 11).sort(() => Math.random() - 0.5);
  const F = []; [['T20', 3], ['ODI', 3], ['TEST', 2], ['T20', 2], ['ODI', 2]].forEach(([fmt, n], k) => { const opp = opps[k % opps.length]; for (let i = 0; i < n; i++) F.push({ fmt, opp, i: i + 1, n, pitch: randomPitch(), weather: randomWeather(), time: fmt === 'TEST' ? 'day' : ['day', 'daynight', 'night'][Math.floor(Math.random() * 3)], res: null }); });
  return F;
}
export function careerXI(c, teams, fmt) {
  const t = teams[c.tid], me = careerPlayer(c, teams); let xi = defaultXI(t, fmt).filter(id => id !== c.pid);
  if (xi.length >= 11) {
    const P = id => t.players.find(p => p.id === id);
    const group = r => r === 'BAT' ? ['BAT', 'BAR'] : r === 'BAR' ? ['BAR', 'BAT'] : r === 'BWAR' ? ['BWAR', 'BAR', 'BOWL'] : r === 'WK' ? ['WK'] : ['BOWL', 'BWAR'];
    let cand = xi.filter(id => group(me.role).includes(P(id).role)); if (!cand.length) cand = xi.slice();
    const out = cand.sort((a, b) => P(a).ovr - P(b).ovr)[0]; xi = xi.filter(id => id !== out);
  }
  xi.splice(Math.min(ROLE_POS[me.role] - 1, xi.length), 0, c.pid); return xi.slice(0, 11);
}
export function careerXp(m, pid) {
  const x = matchTotals(m)[pid]; const L = []; if (!x) return { xp: 10, lines: [['Appearance', 10]], x: null };
  const add = (n, v) => { v = Math.round(v); if (v > 0) L.push([n, v]); };
  add('Appearance', 10); add(`${x.runs} runs`, x.runs * (m.format === 'TEST' ? 0.8 : 1)); add('Boundaries', x.f4 + x.s6 * 2);
  add('Milestones', x.inns.reduce((a, i) => a + (i.r >= 100 ? 60 : i.r >= 50 ? 25 : 0), 0));
  add(`${x.w} wicket${x.w === 1 ? '' : 's'}`, x.w * 22); add('Five-wicket hauls', x.spells.filter(s => s.w >= 5).length * 50);
  if (m.overs && x.bb >= 6) add('Economy', Math.max(0, x.bb * 1.35 - x.conc) * 0.8);
  add('Catches and stumpings', (x.ct + x.st) * 8);
  if (m.result && m.result.winner === m.userTeam) add('Team win', 20);
  return { xp: L.reduce((a, l) => a + l[1], 0), lines: L, x };
}
export function careerResult(c, m, teams, isPom) {
  const g = careerXp(m, c.pid); if (isPom) { g.lines.push(['Player of the Match', 50]); g.xp += 50; c.awards++; }
  const before = Math.floor(c.xp / 100); c.xp += g.xp; g.pts = Math.floor(c.xp / 100) - before; c.pts += g.pts;
  if (g.x) addToPlayer(c.totals[m.format], g.x);
  const f = c.fixtures[c.idx]; if (f) f.res = { won: m.result.winner === m.userTeam, text: R.resultText(m, teams), line: g.x ? [g.x.balls ? `${g.x.runs} (${g.x.balls})` : '', g.x.bb ? `${g.x.w}-${g.x.conc}` : ''].filter(Boolean).join(', ') : 'did not feature' };
  if (m.result.winner === m.userTeam) c.wins++;
  c.idx++; g.seasonOver = c.idx >= c.fixtures.length; return g;
}
export function nextSeason(c, teams) { c.season++; c.idx = 0; c.fixtures = seasonFixtures(c, teams); const p = careerPlayer(c, teams); if (p) p.age++; }
export function careerMatches(c) { return ['T20', 'ODI', 'TEST'].reduce((a, f) => a + c.totals[f].m, 0); }

// ---------- challenges ----------
export const SCENARIOS = [
  { id: 'last14', name: 'Fourteen off the last', desc: 'Final over. You need 14 with 4 wickets in hand.', fmt: 'T20', overs: 20, kind: 'chase', target: 172, runs: 158, wkts: 6, balls: 114, time: 'night' },
  { id: 'blitz', name: 'Powerplay blitz', desc: 'A rain-cut chase. 58 from 30 balls, all wickets in hand.', fmt: 'T20', overs: 5, kind: 'chase', target: 58, runs: 0, wkts: 0, balls: 0, time: 'dusk' },
  { id: 'dig', name: 'Digging in', desc: '32 for 4 after 5 overs, chasing 121. Rebuild and win.', fmt: 'T20', overs: 20, kind: 'chase', target: 121, runs: 32, wkts: 4, balls: 30, pitch: 'green', weather: 'overcast' },
  { id: 'tail', name: 'Nine down', desc: '11 needed from 12 balls. The last pair is at the crease.', fmt: 'ODI', overs: 50, kind: 'chase', target: 249, runs: 238, wkts: 9, balls: 288, time: 'night' },
  { id: 'odi90', name: 'The run-a-ball rescue', desc: '84 from 72 balls with 5 wickets left.', fmt: 'ODI', overs: 50, kind: 'chase', target: 287, runs: 203, wkts: 5, balls: 228, time: 'night', pitch: 'flat' },
  { id: 'def9', name: 'Hold your nerve', desc: 'You are bowling. Defend 9 in the final over.', fmt: 'T20', overs: 20, kind: 'defend', target: 165, runs: 156, wkts: 6, balls: 114, time: 'night' },
  { id: 'def30', name: 'Death bowlers', desc: 'Defend 31 from the last 3 overs.', fmt: 'T20', overs: 20, kind: 'defend', target: 180, runs: 149, wkts: 4, balls: 102, time: 'night' },
  { id: 'low', name: 'Low total, big heart', desc: 'You only made 127. Defend it on a dust bowl.', fmt: 'T20', overs: 20, kind: 'defend', target: 128, runs: 0, wkts: 0, balls: 0, pitch: 'dusty' },
  { id: 'day5chase', name: 'Fifth-day chase', desc: 'Test match. 78 more to win, 4 wickets left, cracks opening.', fmt: 'TEST', kind: 'chase', target: 236, runs: 158, wkts: 6, balls: 330, left: 40, pitch: 'cracked' },
  { id: 'day5bowl', name: 'Four to get', desc: 'Test match. Take the last 4 wickets in 12 overs before the draw.', fmt: 'TEST', kind: 'defend', target: 410, runs: 190, wkts: 6, balls: 540, left: 12, pitch: 'dusty' },
];
export function buildScenario(sc, teams, user, opp, diff) {
  const xa = defaultXI(teams[user], sc.fmt), xb = defaultXI(teams[opp], sc.fmt);
  const m = R.newMatch({ format: sc.fmt, overs: sc.overs, teamA: user, teamB: opp, xiA: xa, xiB: xb, keeperA: defaultKeeper(teams[user], xa), keeperB: defaultKeeper(teams[opp], xb), userTeam: 0, difficulty: diff, pitch: sc.pitch || 'balanced', weather: sc.weather || 'clear', time: sc.time || 'day', ctx: { mode: 'scenario', id: sc.id } }, teams);
  const chaser = sc.kind === 'chase' ? 0 : 1;
  const fake = (bat, runs, wkts, balls) => { const i = R.startInnings(m, bat); Object.assign(i, { runs, wkts, balls, done: true, synthetic: true }); return i; };
  if (sc.fmt === 'TEST') { fake(1 - chaser, 312, 10, 610); fake(chaser, 290, 10, 590); fake(1 - chaser, sc.target - 23, 8, 500).declared = true; m.totalBalls = (450 - sc.left) * 6; }
  else fake(1 - chaser, sc.target - 1, 7, sc.overs * 6);
  const inn = R.startInnings(m, chaser);
  Object.assign(inn, { runs: sc.runs, wkts: sc.wkts, balls: sc.balls, target: sc.target, nextIn: sc.wkts + 2 });
  if (sc.runs || sc.wkts) inn.resumed = { r: sc.runs, w: sc.wkts };
  // earlier wickets gone from the top; the two best left are at the crease
  for (let i = 0; i < sc.wkts; i++) { const b = inn.bs[inn.order[i]]; b.out = 'earlier'; b.how = 'out earlier'; }
  inn.striker = inn.order[sc.wkts]; inn.nonStriker = inn.order[sc.wkts + 1] || inn.order[sc.wkts];
  inn.nextIn = Math.min(11, sc.wkts + 2);
  return m;
}
export const STARS = { easy: 1, normal: 2, hard: 3, legend: 3 };

export function buildSuperOver(m, teams) {
  const top = (t) => { const P = id => R.findPlayer(teams, id); return m.xi[t].slice().sort((a, b) => P(b).batSkill - P(a).batSkill); };
  const n = R.newMatch({ format: m.format === 'TEST' ? 'T20' : m.format, overs: 1, teamA: m.teamIds[0], teamB: m.teamIds[1], xiA: top(0), xiB: top(1), keeperA: m.keeper[0], keeperB: m.keeper[1], userTeam: m.userTeam, difficulty: m.difficulty, pitch: m.pitch, weather: m.weather, time: m.time, maxWkts: 2, ctx: m.ctx }, teams);
  n.superOver = true; n.focus = null; R.startInnings(n, m.innings[1].bat); return n;
}
