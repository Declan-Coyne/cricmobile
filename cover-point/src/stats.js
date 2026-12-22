// Persistent records and achievements built from finished matches.
export function emptyStats() { return { v: 1, players: {}, teams: {}, high: [], matches: 0, wins: 0, streak: 0, bestStreak: 0, ach: {} }; }

const blank = (name, tid) => ({ name, tid, m: 0, inn: 0, r: 0, b: 0, no: 0, hs: 0, hsNo: false, c50: 0, c100: 0, f4: 0, s6: 0, bb: 0, br: 0, w: 0, bw: 0, brr: 0, w5: 0, ct: 0 });

// Totals for one match, one entry per player
export function matchTotals(m) {
  const T = {};
  const g = (pid, t) => T[pid] = T[pid] || { team: t, runs: 0, balls: 0, f4: 0, s6: 0, w: 0, conc: 0, bb: 0, ct: 0, st: 0, inns: [], spells: [] };
  for (const inn of m.innings) {
    for (const [pid, b] of Object.entries(inn.bs)) if ((b.b || b.out) && b.out !== 'earlier') { const x = g(pid, inn.bat); x.runs += b.r; x.balls += b.b; x.f4 += b.f4; x.s6 += b.s6; x.inns.push({ r: b.r, b: b.b, no: !b.out }); }
    for (const [pid, b] of Object.entries(inn.bw)) if (b.balls || b.wd || b.nb) { const x = g(pid, inn.bowl); x.w += b.wkts; x.conc += b.runs; x.bb += b.balls; x.spells.push({ w: b.wkts, r: b.runs, b: b.balls }); }
    for (const [pid, f] of Object.entries(inn.fl || {})) { const x = g(pid, inn.bowl); x.ct += f.c; x.st += f.st; }
  }
  return T;
}

export function addToPlayer(p, x) {
  p.m++;
  for (const i of x.inns) {
    p.inn++; p.r += i.r; p.b += i.b; if (i.no) p.no++;
    if (i.r > p.hs || (i.r === p.hs && i.no)) { p.hs = i.r; p.hsNo = i.no; }
    if (i.r >= 100) p.c100++; else if (i.r >= 50) p.c50++;
  }
  p.f4 += x.f4; p.s6 += x.s6; p.w += x.w; p.br += x.conc; p.bb += x.bb; p.ct += x.ct + x.st;
  for (const s of x.spells) { if (s.w > p.bw || (s.w === p.bw && s.r < p.brr)) { p.bw = s.w; p.brr = s.r; } if (s.w >= 5) p.w5++; }
}
export { blank as blankPlayer };

export const ACHIEVEMENTS = [
  ['first', 'Off the mark', 'Win a match', c => c.won],
  ['fifty', 'Raise the bat', 'Score 50 with one player', c => c.maxRuns >= 50],
  ['ton', 'Three figures', 'Score a century', c => c.maxRuns >= 100],
  ['double', 'Daddy hundred', 'Score 200 in one innings', c => c.maxRuns >= 200],
  ['fifer', 'Five-for', 'Take 5 wickets in an innings with one bowler', c => c.maxW >= 5],
  ['tenmatch', 'Ten in the match', 'Take 10 wickets in a Test with one bowler', c => c.m.format === 'TEST' && c.maxMatchW >= 10],
  ['bowlout', 'Clean sweep', 'Bowl the opposition out', c => c.oppAllOut],
  ['sixes', 'Fireworks', 'Hit 10 sixes in one match', c => c.sixes >= 10],
  ['bigwin', 'By a mile', 'Win by 100 runs, 10 wickets or an innings', c => c.won && (c.m.result.by === 'inns' || (c.m.result.by === 'runs' && c.m.result.margin >= 100) || (c.m.result.by === 'wkts' && c.m.result.margin >= 10))],
  ['nail', 'Nail-biter', 'Win by 3 runs or fewer, or by 1 wicket', c => c.won && ((c.m.result.by === 'runs' && c.m.result.margin <= 3) || (c.m.result.by === 'wkts' && c.m.result.margin === 1))],
  ['test', 'The long game', 'Win a Test match', c => c.won && c.m.format === 'TEST'],
  ['legend', 'Legend', 'Win on Legend difficulty', c => c.won && c.m.difficulty === 'legend'],
  ['streak5', 'On a roll', 'Win 5 matches in a row', c => c.stats.streak >= 5],
  ['allround', 'All-rounder', '50 runs and 3 wickets for one player in a match', c => c.allround],
  ['super', 'Nerves of steel', 'Win a Super Over', c => c.won && c.m.superOver],
  ['cup', 'World champions', 'Win a World Cup', c => c.cupWon],
  ['series', 'Series winners', 'Win a bilateral series', c => c.seriesWon],
  ['cap25', 'Regular starter', 'Play 10 career matches with your own player', c => c.careerMatches >= 10],
  ['mgrpromo', 'Going up', 'Win promotion as a manager', c => c.mgr === 'promo'],
  ['mgrcup', 'Cup kings', 'Win the cup as a manager', c => c.mgr === 'cup'],
  ['mgrtitle', 'Dynasty', 'Win Division One as a manager', c => c.mgr === 'title'],
];

export function recordMatch(stats, m, teams, extra = {}) {
  const T = matchTotals(m), u = m.userTeam, club = m.ctx && m.ctx.mode === 'mgr'; // clubs keep their own record books
  if (!club) for (const [pid, x] of Object.entries(T)) {
    const tid = m.teamIds[x.team];
    const p = stats.players[pid] = stats.players[pid] || blank(m.names[pid], tid);
    p.name = m.names[pid]; addToPlayer(p, x);
  }
  const w = m.result ? m.result.winner : -1;
  if (!club) for (const t of [0, 1]) { const id = m.teamIds[t]; const r = stats.teams[id] = stats.teams[id] || { p: 0, w: 0, l: 0, d: 0 }; r.p++; if (w === -1) r.d++; else if (w === t) r.w++; else r.l++; }
  if (!club) for (const inn of m.innings) if (!inn.synthetic) stats.high.push({ tid: m.teamIds[inn.bat], opp: m.teamIds[inn.bowl], r: inn.runs, w: inn.wkts, o: Math.floor(inn.balls / 6) + '.' + inn.balls % 6, f: m.format });
  stats.high.sort((a, b) => b.r - a.r); stats.high = ['T20', 'ODI', 'TEST'].flatMap(f => stats.high.filter(x => x.f === f).slice(0, 8));
  const won = w === u;
  stats.matches++; if (won) { stats.wins++; stats.streak++; stats.bestStreak = Math.max(stats.bestStreak, stats.streak); } else stats.streak = 0;
  const mine = Object.values(T).filter(x => x.team === u);
  const c = {
    m, stats, won,
    maxRuns: Math.max(0, ...mine.flatMap(x => x.inns.map(i => i.r))), maxW: Math.max(0, ...mine.flatMap(x => x.spells.map(i => i.w))), maxMatchW: Math.max(0, ...mine.map(x => x.w)),
    sixes: mine.reduce((a, x) => a + x.s6, 0), oppAllOut: m.maxWkts === 10 && m.innings.some(i => i.bat !== u && i.wkts >= 10 && !i.synthetic),
    allround: mine.some(x => x.runs >= 50 && x.w >= 3), ...extra,
  };
  return unlock(stats, c);
}
export function unlock(stats, c) {
  const got = [];
  for (const [id, name, desc, test] of ACHIEVEMENTS) if (!stats.ach[id]) { let ok = false; try { ok = !!test(c); } catch (e) { } if (ok) { stats.ach[id] = Date.now(); got.push({ id, name, desc }); } }
  return got;
}
