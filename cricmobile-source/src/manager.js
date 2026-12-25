// Club management career: 16 fictional clubs in two divisions, contracts, transfers, auction, scouting,
// academy, training, staff, facilities, finances and a board. State is plain JSON. Money is in thousands.
import * as R from './rules.js';
import * as AI from './ai.js';
import { matchTotals, blankPlayer, addToPlayer } from './stats.js';
import { styleHand, isSpin, csvExtra } from './data.js';
import { careerOvr, randomPitch, randomWeather, advanceInnings } from './modes.js';

const rnd = (a, b) => a + Math.random() * (b - a), ri = (a, b) => Math.floor(rnd(a, b + 1)), pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = ri(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const money = k => { const s = k < 0 ? '-' : ''; k = Math.abs(k); return s + '$' + (k >= 999.5 ? (k / 1000).toFixed(k >= 9995 ? 1 : 2) + 'M' : k >= 100 ? Math.round(k) + 'k' : k.toFixed(k < 10 ? 1 : 0) + 'k'); };

const CLUBS = [ // id, name, kit, division, reputation
  ['HER', 'Harbourside Herons', ['#0E6BA8', '#F2F7FF', '#0A3C62'], 1, 88], ['STG', 'Stonehaven Stags', ['#14532D', '#EAB308', '#0B3A1E'], 1, 87],
  ['VIP', 'Silverlake Vipers', ['#4C1D95', '#A3E635', '#2E1065'], 1, 86], ['RAM', 'Ironbridge Rams', ['#B91C1C', '#111827', '#7F1D1D'], 1, 85],
  ['KES', 'Kingsport Kestrels', ['#0F766E', '#FDE68A', '#134E4A'], 1, 84], ['WOL', 'Westmere Wolves', ['#374151', '#38BDF8', '#1F2937'], 1, 83],
  ['FAL', 'Redcliff Falcons', ['#C2410C', '#FFF7ED', '#7C2D12'], 1, 82], ['ASH', 'Ashcombe Comets', ['#1E3A8A', '#F97316', '#172554'], 1, 81],
  ['COB', 'Copperfield Cobras', ['#92400E', '#FCD34D', '#5B2A08'], 2, 78], ['MAR', 'Millbrook Mariners', ['#075985', '#F43F5E', '#0C4A6E'], 2, 77],
  ['PEL', 'Palm Bay Pelicans', ['#DB2777', '#FDF2F8', '#831843'], 2, 76], ['HWK', 'Highmoor Hawks', ['#3F6212', '#F8FAFC', '#263F0A'], 2, 75],
  ['RAI', 'Riverton Raiders', ['#111827', '#EF4444', '#030712'], 2, 74], ['BDG', 'Thornbury Badgers', ['#52525B', '#FAFAFA', '#18181B'], 2, 73],
  ['EGL', 'Eastvale Eagles', ['#CA8A04', '#1E293B', '#854D0E'], 2, 72], ['SCN', 'Sandgate Scorpions', ['#9F1239', '#FDBA74', '#4C0519'], 2, 71],
];
export const FACS = { ground: ['Stadium', 'More seats, bigger gates'], training: ['Training centre', 'Faster player development'], academy: ['Youth academy', 'Better and more prospects each year'], medical: ['Medical centre', 'Fewer injuries, quicker recovery'] };
export const STAFF = { bat: ['Batting coach', 'Batting growth'], bowl: ['Bowling coach', 'Bowling growth'], field: ['Fielding coach', 'Fielding growth'], physio: ['Physio', 'Fitness and injuries'], scout: ['Chief scout', 'More assignments, faster reports'] };
export const FOCUS = { balanced: 'Balanced', bat: 'Batting', bowl: 'Bowling', field: 'Fielding', rest: 'Recovery' };
export const INTENS = { light: 'Light', normal: 'Normal', hard: 'Hard' };
export const STATUS = { key: 'Key player', first: 'First team', squad: 'Squad player', young: 'Prospect' };
export const INTENT = { careful: ['Careful', -0.1], normal: ['Balanced', 0], attack: ['Attacking', 0.1] };
export const SQUAD_MAX = 25, SQUAD_MIN = 14;
const PRIZE = { 1: [2000, 1400, 1000, 800, 600, 450, 300, 200], 2: [900, 600, 400, 300, 220, 170, 130, 100] };
const CAL = ['pre', 'auc', 'pre', 'lg', 'lg', 'lg', 'lg', 'cup', 'lg', 'lg', 'lg', 'cup', 'lgw', 'lgw', 'lg', 'lg', 'cup', 'lg', 'lg', 'lg', 'cup'];
export const CUPN = ['Round of 16', 'Quarter-final', 'Semi-final', 'Final'];

// ---------- players ----------
const FIRST = {
  AUS: 'Jack Lachlan Cooper Riley Harrison Angus Mitch Darcy Bailey Hamish', ENG: 'Oliver George Alfie Freddie Tom Harvey Luke Ned Archie Will', NZ: 'Finn Liam Ollie Reuben Caleb Nico Hunter Ben Theo Jesse',
  IND: 'Arjun Rohan Karan Aditya Vivek Nikhil Pranav Ishaan Manav Dev', PAK: 'Hamza Usman Bilal Faisal Zain Asad Taimur Saad Junaid Imran', SL: 'Kasun Nuwan Sahan Dilan Ravindu Isuru Tharindu Chamath Lahiru Pasan',
  BAN: 'Rakib Tanvir Sabbir Nayeem Shanto Rifat Arif Imrul Fahim Jubair', AFG: 'Naveed Samim Zubair Yusuf Karim Farid Wahid Idris Nasir Qais', SA: 'Johan Themba Ruan Lwazi Kyle Sipho Pieter Andile Wian Kagiso',
  WI: 'Jevon Kemar Tariq Andre Dwayne Keon Shamal Romario Nathan Jaden', IRE: 'Conor Cian Rory Sean Eoin Declan Padraig Niall Oisin Shane', ZIM: 'Tafadzwa Tinashe Brandon Takudzwa Ryan Kudzai Tendai Blessing Craig Wesley',
};
const LAST = {
  AUS: 'Whitford Carlisle Brennan Hartigan Maddern Pascoe Tranter Wickham Doyle Farrant', ENG: 'Ashworth Pemberton Hale Whitlock Garside Fenwick Colby Thorne Radcliffe Marlow', NZ: 'Rutland Tamati Prescott Hemi Lockhart Sutton Marsden Keane Paterson Rewi',
  IND: 'Malhotra Deshmukh Rathore Kulkarni Bhatt Menon Saxena Chauhan Naidu Joshi', PAK: 'Qureshi Butt Chaudhry Mirza Sheikh Awan Baig Cheema Lodhi Siddiqui', SL: 'Wijesinghe Jayasuriya Bandara Rajapaksha Gunathilaka Senanayake Perera Dissanayake Herath Weerakoon',
  BAN: 'Chowdhury Sarkar Talukdar Mridha Bhuiyan Sikder Khandaker Molla Biswas Akhter', AFG: 'Zahir Stanikzai Ahmadi Safi Noori Wardak Hotak Popal Karimi Sherzad', SA: 'Vermeulen Dlamini Botha Nkosi Steenkamp Mokoena Coetzee Zulu Fourie Khoza',
  WI: 'Baptiste Charles Alleyne Greenidge Cumberbatch Francis Joseph Lashley Pierre Browne', IRE: 'Gallagher Keogh Mulvaney Fitzgerald Brannigan Tierney Dolan Rafferty Hanlon Quigley', ZIM: 'Moyo Chikwanha Sibanda Mutasa Gumbo Kaseke Nyathi Marimo Chirwa Banda',
};
const NATS = Object.keys(FIRST);
const formula = p => careerOvr({ role: p.role, batSkill: p.bs, bowlSkill: p.bw, field: p.fl });
export const ovr = p => clamp(Math.round(formula(p) + p.off), 30, 99);
export const potOf = p => Math.max(p.pot, ovr(p));
const mgrUid = (g, n) => 'M' + g.id.toString(36).toUpperCase() + '-' + n; // players invented for this career
function mk(g, o) { const p = { id: 'p' + g.nid, uid: mgrUid(g, g.nid++), num: ri(1, 99), off: 0, club: null, wage: 0, yrs: 0, fit: 100, mor: 65, form: 50, inj: 0, known: 40, st: 'squad', ...o }; g.players[p.id] = p; return p; }
export function genPlayer(g, o = {}) {
  const nat = o.nat || pick(NATS), role = o.role || pick(['BAT', 'BAT', 'BAT', 'BAR', 'BWAR', 'BOWL', 'BOWL', 'BOWL', 'WK']), age = o.age || ri(19, 33), q = o.q || rnd(62, 74);
  const lead = { IND: .55, SL: .55, BAN: .55, AFG: .6, PAK: .4 }[nat] || .3, left = Math.random() < .28;
  let style = Math.random() < lead ? (left ? 'SLA' : pick(['OB', 'LB'])) : (left ? pick(['LF', 'LFM', 'LM']) : pick(['RF', 'RFM', 'RFM', 'RM']));
  if (role === 'WK') style = '-';
  const b = { BAT: [q + 1, ri(8, 40)], BAR: [q, q - rnd(4, 12)], BWAR: [q - rnd(6, 16), q], BOWL: [ri(15, 48), q + 1], WK: [q - 1, 0] }[role];
  const p = mk(g, { name: pick(FIRST[nat].split(' ')) + ' ' + pick(LAST[nat].split(' ')), nat, role, age, bat: Math.random() < .3 ? 'L' : 'R', style, bs: b[0] + rnd(-1.5, 1.5), bw: role === 'WK' ? 0 : b[1] + rnd(-1.5, 1.5), fl: clamp(q + rnd(-6, 10), 50, 92), lead: clamp(Math.round(rnd(20, 60) + (age - 20) * 1.8), 10, 95), known: ri(20, 45) });
  p.pot = clamp(Math.round(ovr(p) + (o.up != null ? o.up : age <= 21 ? rnd(4, 14) : age <= 25 ? rnd(1, 7) : 0)), 40, 95); return p;
}
export function value(p) {
  const o = ovr(p), a = p.age, up = Math.max(0, potOf(p) - o), k = a <= 21 ? 1.3 : a <= 28 ? 1.15 : a <= 31 ? 1 : a <= 33 ? .75 : a <= 35 ? .5 : .28;
  return Math.round(30 * Math.exp((o + up * (a <= 23 ? .55 : .25) - 55) * .13) * k);
}
export const fairWage = p => Math.round(6 * Math.exp((ovr(p) - 55) * .1)) / 10;
export const squad = (g, id) => Object.values(g.players).filter(p => p.club === id && !p.youth);
export const youths = (g, id = g.user) => Object.values(g.players).filter(p => p.club === id && p.youth);
export const freeAgents = g => Object.values(g.players).filter(p => !p.club && !p.prospect);
export const wages = (g, id) => squad(g, id).reduce((a, p) => a + p.wage, 0);
export const me = g => g.clubs[g.user];
export const windowOpen = g => ['pre', 'auc', 'lgw'].includes(CAL[g.step]);
export const phase = g => CAL[g.step] || 'end';
export const weekLabel = g => { const k = phase(g); if (k === 'pre' || k === 'auc') return `Pre-season, week ${g.step + 1}`; return `Season ${g.season}, week ${g.step - 2}`; };
export function news(g, title, text, x = {}) { g.news.unshift({ id: g.nid++, s: g.season, w: g.step, title, text, ...x }); if (g.news.length > 70) g.news.length = 70; }

const WANT = { WK: 2, BAT: 5, BAR: 3, BWAR: 2, BOWL: 6 };
export function need(g, cid, role) { const n = squad(g, cid).filter(p => p.role === role).length; return WANT[role] - n; }
function sign(g, p, cid, wage, yrs, st) { if (p.club && g.clubs[p.club]) clearFromTactics(g.clubs[p.club], p.id); p.club = cid; p.wage = wage; p.yrs = yrs; p.st = st || 'squad'; p.list = false; p.youth = false; delete p.prospect; delete p.promise; p.mor = Math.max(p.mor, 65); p.known = cid === g.user ? 100 : p.known; if (cid === g.user) p.known = 100; }
function release(g, p) { if (p.club && g.clubs[p.club]) clearFromTactics(g.clubs[p.club], p.id); p.club = null; p.wage = 0; p.yrs = 0; p.list = false; p.youth = false; delete p.promise; }
function clearFromTactics(c, pid) { for (const f of ['T20', 'ODI']) if (c.tac.xi[f]) c.tac.xi[f] = c.tac.xi[f].filter(x => x !== pid); if (c.tac.cap === pid) c.tac.cap = null; if (c.tac.keeper === pid) c.tac.keeper = null; }

const SPREAD = [[88, 18], [84, 45], [80, 73], [76, 79], [72, 40], [64, 85]]; // [lowest overall, how many]

// ---------- new game ----------
export function newManager(o, nations) {
  const g = { v: 1, id: Date.now(), nid: 1, season: 1, step: 0, user: o.club, name: o.name, diff: o.diff, len: o.len, clubs: {}, players: {}, news: [], rep: 40, trophies: [], history: [], fin: {}, finLog: [], scouting: [], shortlist: [], deals: {}, block: {}, staffPool: [], boards: { conf: 60 }, record: { p: 0, w: 0, l: 0, t: 0 } };
  for (const [id, name, kit, div, rep] of CLUBS) g.clubs[id] = {
    id, name, short: id, kit, cap: kit[2], div, rep, bal: div === 1 ? 1500 + (rep - 80) * 320 : 600 + (rep - 70) * 120, fans: 50 + (rep - 70), price: div === 1 ? 18 : 14, seats: div === 1 ? 16000 + (rep - 80) * 900 : 7000 + (rep - 70) * 500,
    fac: { ground: div === 1 ? 2 : 1, training: rep > 84 ? 3 : div === 1 ? 2 : 1, academy: rep > 85 ? 3 : div === 1 ? 2 : 1, medical: div === 1 ? 2 : 1 }, build: null,
    staff: Object.fromEntries(Object.keys(STAFF).map(k => [k, div === 1 ? 2 : 1])), tac: { xi: {}, cap: null, keeper: null, intent: 'normal' }, train: { focus: 'balanced', intensity: 'normal' }, sponsor: null,
  };
  // Real internationals from the squads on the phone, including any edits. The database is far bigger than the league needs,
  // so each new career draws a different set with the same spread of quality (the money is balanced around it).
  const real = [], seen = new Set(), all = [];
  for (const [nat, t] of Object.entries(nations)) if (!t.cat || t.cat === 'International') for (const p of t.players) if (!p.me && !seen.has(p.name)) { seen.add(p.name); all.push([nat, p]); }
  let top = 100; const drawn = [];
  for (const [lo, n] of SPREAD) { const L = shuffle(all.filter(([, p]) => p.ovr >= lo && p.ovr < top)); drawn.push(...L.slice(0, n)); top = lo; }
  for (const [nat, p] of drawn) {
    const q = mk(g, { uid: p.uid, name: p.name, num: p.num, nat, role: p.role, age: p.age, bat: p.bat, style: p.style, bs: p.batSkill, bw: p.bowlSkill, fl: p.field, lead: clamp(Math.round(25 + (p.age - 20) * 2.2 + rnd(-12, 18)), 10, 97), known: 75 });
    const x = csvExtra(p);
    q.off = p.ovr - formula(q); q.pot = clamp(x && x.pot ? x.pot : p.ovr + (p.age <= 23 ? ri(3, 9) : p.age <= 27 ? ri(0, 4) : 0), p.ovr, 97); real.push(q);
  }
  const pool = real.sort((a, b) => ovr(b) + rnd(-2, 2) - ovr(a) - rnd(-2, 2)).filter(() => Math.random() > .11); // the rest are free agents for the first auction
  const ids = d => CLUBS.filter(c => c[3] === d).map(c => c[0]);
  const draft = (cids, rounds, want) => { for (let r = 0; r < rounds; r++) for (const cid of r % 3 === 2 ? cids.slice().reverse() : cids) {
    const sq = squad(g, cid), miss = Object.keys(want).filter(k => sq.filter(p => p.role === k).length < want[k]); let i = pool.findIndex(p => miss.includes(p.role)); let p;
    if (i >= 0) p = pool.splice(i, 1)[0]; else p = genPlayer(g, { role: miss[0] || 'BAT', q: rnd(62, 73) });
    sign(g, p, cid, 0, pick([1, 2, 2, 3]));
  } };
  draft(ids(1), 11, { WK: 1, BAT: 4, BAR: 1, BWAR: 1, BOWL: 4 }); draft(ids(2), 11, { WK: 1, BAT: 4, BAR: 1, BWAR: 1, BOWL: 4 }); draft([...ids(1), ...ids(2)], 7, WANT);
  for (const c of Object.values(g.clubs)) { const s = squad(g, c.id).sort((a, b) => ovr(b) - ovr(a)); s.forEach((p, i) => { p.wage = +(fairWage(p) * rnd(.9, 1.1)).toFixed(1); p.st = p.age <= 21 && i > 10 ? 'young' : i < 4 ? 'key' : i < 11 ? 'first' : 'squad'; p.mor = ri(55, 80); p.fit = ri(88, 100); if (c.id === g.user) p.known = 100; }); c.wageCap = Math.round(wages(g, c.id) * 1.2 + 6); }
  for (let i = 0; i < 26; i++) genPlayer(g, { q: rnd(62, 74) });
  intake(g); startSeason(g);
  news(g, `Welcome to ${me(g).name}`, `The board has appointed ${g.name} as manager. Check your squad, meet the board's targets and get your transfer business done before the season starts. The free agent auction is next week.`);
  return g;
}

function robin(ids) { const L = shuffle(ids), n = L.length, out = []; for (let r = 0; r < n - 1; r++) { const x = []; for (let i = 0; i < n / 2; i++) { const a = L[i], b = L[n - 1 - i]; x.push((r + i) % 2 ? [a, b] : [b, a]); } out.push(x); L.splice(1, 0, L.pop()); } return [...out, ...out.map(x => x.map(([a, b]) => [b, a]))]; }
const divIds = (g, d) => Object.values(g.clubs).filter(c => c.div === d).map(c => c.id);
const fx = (g, comp, r, a, b, x) => ({ id: g.nid++, comp, r, a, b, res: null, pitch: randomPitch(), weather: randomWeather(), time: pick(['day', 'dusk', 'daynight', 'night']), ...x });
function startSeason(g) {
  g.step = 0; g.fixtures = []; g.fin = {}; g.finLog = [];
  for (const d of [1, 2]) robin(divIds(g, d)).forEach((rd, r) => rd.forEach(([a, b]) => g.fixtures.push(fx(g, 'lg', r, a, b, { d }))));
  const c = shuffle(Object.keys(g.clubs)); for (let i = 0; i < 16; i += 2) g.fixtures.push(fx(g, 'cup', 0, c[i], c[i + 1]));
  for (const p of Object.values(g.players)) { delete p.sea; delete p.start; }
  for (const p of Object.values(g.players)) p.start = ovr(p);
  const u = me(g), rank = divIds(g, u.div).sort((a, b) => g.clubs[b].rep - g.clubs[a].rep).indexOf(g.user) + 1;
  g.boards.goals = [
    { k: 'league', n: clamp(rank + (rank > 5 ? -1 : 1), 1, 7) }, { k: 'cup', n: u.div === 1 ? (rank <= 3 ? 2 : 1) : 1 }, { k: 'money', n: 0 }, { k: 'youth', n: 6 },
  ];
  sponsorOffers(g); staffMarket(g);
}
export function goalText(x) { return { league: x.n === 1 ? 'Win the division' : `Finish ${ord(x.n)} or higher`, cup: `Reach the cup ${['last 16', 'quarter-finals', 'semi-finals', 'final'][x.n]}`, money: 'End the season with money in the bank', youth: `Give players aged 21 or under ${x.n} appearances` }[x.k]; }
export const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
export function goalState(g, x) {
  if (x.k === 'league') { const p = position(g); return { ok: p <= x.n, now: started(g) ? `Now ${ord(p)}` : 'Not started' }; }
  if (x.k === 'cup') { const f = g.fixtures.filter(f => f.comp === 'cup' && (f.a === g.user || f.b === g.user)); const r = Math.max(...f.map(q => q.r + (q.res && q.res.w === g.user ? 1 : 0))); const out = f.some(q => q.res && q.res.w !== g.user); return { ok: r >= x.n, now: out ? `Out in the ${CUPN[f[f.length - 1].r].toLowerCase()}` : 'Still in' }; }
  if (x.k === 'money') return { ok: me(g).bal >= 0, now: money(me(g).bal) };
  const n = squad(g, g.user).filter(p => p.age <= 21).reduce((a, p) => a + (p.sea ? p.sea.m : 0), 0); return { ok: n >= x.n, now: `${n} so far` };
}
const started = g => g.fixtures.some(f => f.comp === 'lg' && f.res);

function sponsorOffers(g) {
  const c = me(g), b = c.div === 1 ? 42 + (c.rep - 80) * 3.2 : 20 + (c.rep - 70) * 1.6; const N = shuffle(['Northwind Energy', 'Bluepeak Bank', 'Orchard Foods', 'Tidal Telecom', 'Summit Motors', 'Lantern Insurance', 'Crane Logistics']);
  c.sponsor = null; g.sponsors = [{ n: N[0], wk: Math.round(b * 1.25), win: 0, title: 0, d: 'Steady weekly money' }, { n: N[1], wk: Math.round(b * .8), win: Math.round(b * 1.6), title: 0, d: 'Pays more for every win' }, { n: N[2], wk: Math.round(b * .65), win: 0, title: Math.round(b * 30), d: 'Large bonus for a top two finish' }];
}
export function chooseSponsor(g, i) { me(g).sponsor = g.sponsors[i]; g.sponsors = null; }

// ---------- team selection ----------
export const avail = p => p.inj <= 0;
export function autoXI(g, cid, fmt) {
  const all = squad(g, cid); let L = all.filter(avail); if (L.length < 11) L = L.concat(youths(g, cid).filter(avail)); if (L.length < 11) L = L.concat(all.filter(p => !avail(p)));
  const e = p => ovr(p) + (p.form - 50) * .06 - Math.max(0, 75 - p.fit) * .25 + (p.promise ? 3 : 0), S = L.slice().sort((a, b) => e(b) - e(a)), xi = [];
  const take = (f, n) => { for (const p of S) { if (n <= 0 || xi.length >= 11) break; if (!xi.includes(p) && f(p)) { xi.push(p); n--; } } };
  take(p => p.role === 'WK', 1); take(p => ['BOWL', 'BWAR'].includes(p.role), 4); take(p => p.role === 'BAR' || p.role === 'BWAR', 2); take(p => p.role === 'BAT' || p.role === 'BAR' || p.role === 'WK', 4); take(() => true, 11);
  return xi.sort((a, b) => b.bs + (b.role === 'BAT' ? 3 : 0) - a.bs - (a.role === 'BAT' ? 3 : 0)).map(p => p.id);
}
export function pickXI(g, cid, fmt) { // the manager's saved side, with gaps filled
  const c = g.clubs[cid], s = (cid === g.user && c.tac.xi[fmt]) || null, auto = autoXI(g, cid, fmt); if (!s) return auto;
  const ok = s.map(id => { const p = g.players[id]; return p && p.club === cid && !p.youth && avail(p) ? id : null; }); while (ok.length < 11) ok.push(null);
  for (let i = 0; i < 11; i++) if (!ok[i]) { const was = g.players[s[i]]; const L = auto.filter(x => !ok.includes(x)).concat(squad(g, cid).filter(p => avail(p) && !ok.includes(p.id) && !auto.includes(p.id)).map(p => p.id)); ok[i] = (was && L.find(x => g.players[x].role === was.role)) || L[0]; }
  return ok.filter(Boolean).slice(0, 11);
}
export function keeperOf(g, cid, xi) { const t = g.clubs[cid].tac.keeper; if (t && xi.includes(t)) return t; const w = xi.filter(id => g.players[id].role === 'WK').sort((a, b) => g.players[b].fl - g.players[a].fl); return w[0] || xi.slice().sort((a, b) => g.players[b].fl - g.players[a].fl).find(id => g.players[id].role !== 'BOWL') || xi[0]; }
export function captainOf(g, cid, xi) { const t = g.clubs[cid].tac.cap; return t && xi.includes(t) ? t : xi.slice().sort((a, b) => g.players[b].lead - g.players[a].lead)[0]; }
export const eid = (cid, pid) => cid + '_' + pid; export const rid = e => e.split('_')[1];

// Clubs the match engine can use: ratings already include form, fitness, morale and the captain
export function clubTeam(g, cid, home) {
  const c = g.clubs[cid], xT = pickXI(g, cid, 'T20'), xO = pickXI(g, cid, 'ODI'), cap = g.players[captainOf(g, cid, xT)], ld = cap ? (cap.lead - 50) * .025 : 0;
  const all = [...squad(g, cid), ...youths(g, cid).filter(p => xT.includes(p.id) || xO.includes(p.id))];
  return { id: cid, name: c.name, short: c.short, kit: c.kit, cap: c.cap, club: true, players: all.map(p => {
    const mul = p.inj > 0 ? .75 : .9 + p.fit / 1000, add = (p.form - 50) * .07 + (p.mor - 50) * .04 + ld + (home ? .8 : 0), f = v => Math.round(clamp(v * mul + add, 1, 99));
    return { id: eid(cid, p.id), uid: p.uid, name: p.name, num: p.num, age: p.age, nat: p.nat, role: p.role, bat: p.bat, style: p.style, bowlHand: styleHand(p.style), ovr: ovr(p), batSkill: f(p.bs), bowlSkill: p.style === '-' ? 0 : f(p.bw), field: f(p.fl), pos: { T20: xT.indexOf(p.id) + 1, ODI: xO.indexOf(p.id) + 1, TEST: 0 } };
  }) };
}
export function attach(teams, g) { // hidden from every national team list, but the match engine can look them up
  for (const c of CLUBS) if (Object.prototype.hasOwnProperty.call(teams, c[0]) && !Object.keys(teams).includes(c[0])) delete teams[c[0]];
  if (!g) return;
  const edited = {}; for (const t of Object.values(teams)) for (const p of t.players) if (p.uid && (p.look || p.shirt)) edited[p.uid] = p;
  for (const p of Object.values(g.players)) if (!p.uid) { const n = teams[p.nat] && teams[p.nat].players.find(x => x.name === p.name); p.uid = n && n.uid || mgrUid(g, p.id.slice(1)); } // careers from before 1.8
  const f = stepFixtures(g).find(x => x.a === g.user || x.b === g.user);
  for (const id of Object.keys(g.clubs)) {
    const t = clubTeam(g, id, f && f.a === id); for (const p of t.players) { const e = edited[p.uid]; if (e) { p.look = e.look; p.shirt = e.shirt; } }
    Object.defineProperty(teams, id, { value: t, enumerable: false, configurable: true, writable: true });
  }
}

// ---------- matches ----------
export const oversOf = (g, comp) => ({ full: { lg: 20, cup: 50 }, mid: { lg: 10, cup: 20 }, short: { lg: 5, cup: 10 } }[g.len][comp]);
export const fmtOf = comp => comp === 'cup' ? 'ODI' : 'T20';
export const stepFixtures = g => { const k = phase(g); if (!k.startsWith('lg') && k !== 'cup') return []; const comp = k === 'cup' ? 'cup' : 'lg'; const r = CAL.slice(0, g.step).filter(x => comp === 'cup' ? x === 'cup' : x.startsWith('lg')).length; return g.fixtures.filter(f => f.comp === comp && f.r === r); };
export const userFixture = g => stepFixtures(g).find(f => !f.res && (f.a === g.user || f.b === g.user)) || null;
export function buildMatch(g, f, userSide, teams) { // userSide first so the user is always team 0
  const h = userSide && f.b === g.user ? [f.b, f.a] : [f.a, f.b], T = teams || Object.fromEntries(h.map(id => [id, clubTeam(g, id, id === f.a)])), fmt = fmtOf(f.comp), X = h.map(id => pickXI(g, id, fmt));
  const m = R.newMatch({ format: fmt, overs: oversOf(g, f.comp), teamA: h[0], teamB: h[1], xiA: X[0].map(p => eid(h[0], p)), xiB: X[1].map(p => eid(h[1], p)), keeperA: eid(h[0], keeperOf(g, h[0], X[0])), keeperB: eid(h[1], keeperOf(g, h[1], X[1])), userTeam: userSide ? 0 : -1, difficulty: g.diff, pitch: f.pitch, weather: f.weather, time: f.time, ctx: { mode: 'mgr', fid: f.id, gid: g.id } }, T);
  m.intent = h.map(id => id === g.user ? INTENT[g.clubs[id].tac.intent][1] : 0); return { m, T };
}
export function simBall(m, T) {
  const inn = R.curInn(m); if (inn.done) return advanceInnings(m) ? null : null;
  if (!inn.curBowler) { const n = m.nextB; m.nextB = null; R.setBowler(m, n && inn.bowl === m.userTeam && R.canBowl(m, n) ? n : R.aiPickBowler(m, T)); }
  const o = AI.simBall(m, R.findPlayer(T, inn.striker), R.findPlayer(T, inn.curBowler), m.xi[inn.bowl], m.keeper[inn.bowl]); const who = [inn.striker, inn.curBowler]; R.applyBall(m, o); return { o, inn, who };
}
export function finishSim(m, T) { let n = 0; while (!m.result && n++ < 9000) simBall(m, T); return m; }
function quick(g, f) { const { m, T } = buildMatch(g, f, false); R.startInnings(m, ri(0, 1)); return finishSim(m, T); }

export function applyResult(g, f, m) { // results, player records, form, fitness, injuries, gate money
  const side = id => { const t = m.teamIds.indexOf(id), i = m.innings.find(x => x.bat === t); return i ? [i.runs, i.wkts >= 10 ? m.overs : i.balls / 6, i.wkts] : [0, 0, 0]; };
  const w = m.result.winner < 0 ? null : m.teamIds[m.result.winner];
  f.res = { w, a: side(f.a), b: side(f.b), text: R.resultText(m, { [f.a]: g.clubs[f.a], [f.b]: g.clubs[f.b] }) };
  const T = matchTotals(m), k = 20 / m.overs;
  for (const t of [0, 1]) for (const e of m.xi[t]) {
    const p = g.players[rid(e)], cid = m.teamIds[t], c = g.clubs[cid]; if (!p) continue; const x = T[e] || { runs: 0, balls: 0, f4: 0, s6: 0, w: 0, conc: 0, bb: 0, ct: 0, st: 0, inns: [], spells: [] };
    p.sea = p.sea || blankPlayer(p.name, cid); p.sea.tid = cid; p.car = p.car || blankPlayer(p.name, cid); addToPlayer(p.sea, x); addToPlayer(p.car, x); p.last = g.step; p.lastS = g.season;
    let pts = 0, n = 0; if (x.balls) { n++; pts += clamp((x.runs * Math.min(k, 2.5) - 24) * .55 + (x.runs / x.balls - (m.format === 'T20' ? 1.35 : .9)) * 12, -14, 28); } if (x.bb) { n++; pts += x.w * 11 - 10 + ((m.format === 'T20' ? 8.3 : 5.6) - x.conc * 6 / x.bb) * 1.8; }
    p.rat = clamp(6 + (n ? pts / n / 8 : 0) + x.ct * .3, 2, 10); p.sea.rt = (p.sea.rt || 0) + p.rat;
    p.form = clamp(p.form * .75 + (50 + (n ? pts : 0) * 1.5) * .25, 5, 95); p.mor = clamp(p.mor + (w === cid ? 2.5 : w ? -2 : 0) + (p.rat > 7 ? 1.5 : 0), 5, 100);
    p.fit = clamp(p.fit - rnd(7, 11) - (x.bb / 6) * k * (isSpin(p.style) ? .6 : 1.5) - (p.age > 33 ? 3 : 0), 20, 100);
    if (Math.random() < .018 * (1 + Math.max(0, 80 - p.fit) / 18) * (1.25 - c.fac.medical * .1) * (cid === g.user ? 1 : .7)) { const [nm, a, b] = pick([['a tight hamstring', 1, 2], ['a side strain', 2, 4], ['a sore shoulder', 1, 3], ['a sprained ankle', 2, 4], ['a broken finger', 3, 6], ['a back spasm', 1, 3], ['a stress fracture', 6, 12]]); p.inj = ri(a, b); p.injN = nm; if (cid === g.user) news(g, `${p.name} injured`, `${p.name} has ${nm} and will miss about ${p.inj} week${p.inj > 1 ? 's' : ''}.`, { pid: p.id }); }
  }
  // home gate
  const c = g.clubs[f.a], o = g.clubs[f.b], sold = Math.round(c.seats * clamp(.18 + c.fans / 135 + (o.rep - 78) * .008 + (f.comp === 'cup' ? .04 + f.r * .06 : 0) - (c.price - (c.div === 1 ? 18 : 14)) * .035, .08, 1)); f.att = sold;
  if (f.a === g.user) cash(g, 'Gate receipts', sold * c.price / 1000);
  for (const id of [f.a, f.b]) g.clubs[id].fans = clamp(g.clubs[id].fans + (w === id ? 1.4 : w ? -1.3 : 0), 12, 100);
  if (f.a === g.user || f.b === g.user) {
    const won = w === g.user; g.record.p++; if (won) { g.record.w++; if (me(g).sponsor && me(g).sponsor.win) cash(g, 'Sponsor bonuses', me(g).sponsor.win); } else if (w) g.record.l++; else g.record.t++;
    const opp = g.clubs[f.a === g.user ? f.b : f.a], ex = (opp.rep - me(g).rep) * .15; g.boards.conf = clamp(g.boards.conf + (won ? 3 + ex : w ? -3 + ex : 0), 0, 100); g.rep = clamp(g.rep + (won ? .5 : w ? -.35 : 0), 5, 100);
  }
}
export function settleTie(g, f, w) { f.res.w = w; f.res.text += `, ${g.clubs[w].name} win the Super Over`; }
// Never let the club turn up short: the board brings in cheap cover
export function ensureSquad(g) { const n = squad(g, g.user).filter(avail).length, pre = phase(g) === 'pre' || phase(g) === 'auc'; if (pre && g.step < 2) return; if (n >= 11 && (pre || squad(g, g.user).length >= 12)) return; const c = me(g), before = new Set(squad(g, g.user).map(p => p.id)); while (squad(g, g.user).filter(avail).length < 12) aiFill(g, c, squad(g, g.user).length + 1); const add = squad(g, g.user).filter(p => !before.has(p.id)); for (const p of add) { p.known = 100; p.yrs = 1; } news(g, 'Emergency signings', `The squad was too thin, so the board signed ${add.map(p => p.name).join(', ')} on one-year deals.`); }
export function userSim(g) { const f = userFixture(g); if (!f) return null; const { m, T } = buildMatch(g, f, true); R.startInnings(m, ri(0, 1)); finishSim(m, T); applyResult(g, f, m); return m; }

function cash(g, cat, v) { me(g).bal += v; g.fin[cat] = (g.fin[cat] || 0) + v; }
export { cash };

export function table(g, d) {
  const T = Object.fromEntries(divIds(g, d).map(id => [id, { id, p: 0, w: 0, l: 0, d: 0, pts: 0, rf: 0, of: 0, ra: 0, oa: 0, last: [] }]));
  for (const f of g.fixtures) if (f.comp === 'lg' && f.d === d && f.res) for (const s of ['a', 'b']) { const t = T[f[s]], o = s === 'a' ? 'b' : 'a'; if (!t) continue; t.p++; const r = f.res.w === f[s] ? 'W' : f.res.w ? 'L' : 'T'; t.last.push(r); if (r === 'W') { t.w++; t.pts += 2; } else if (r === 'T') { t.d++; t.pts++; } else t.l++; t.rf += f.res[s][0]; t.of += f.res[s][1]; t.ra += f.res[o][0]; t.oa += f.res[o][1]; }
  const L = Object.values(T); for (const t of L) t.nrr = (t.of ? t.rf / t.of : 0) - (t.oa ? t.ra / t.oa : 0); return L.sort((a, b) => b.pts - a.pts || b.nrr - a.nrr || g.clubs[b.id].rep - g.clubs[a.id].rep);
}
export const position = (g, id = g.user) => table(g, g.clubs[id].div).findIndex(t => t.id === id) + 1;

export function playOthers(g) { for (const f of stepFixtures(g)) if (!f.res) applyResult(g, f, quick(g, f)); }
// ---------- a week passes ----------
// Call once the user's own match, if any, has a result.
export function advance(g) {
  if (g.over) return; const k = phase(g); ensureSquad(g);
  playOthers(g);
  if (k === 'cup') { const L = stepFixtures(g); for (const f of L) if (!f.res.w) settleTie(g, f, Math.random() < .5 ? f.a : f.b); if (L.length > 1) { const w = shuffle(L.map(f => f.res.w)); for (let i = 0; i < w.length; i += 2) g.fixtures.push(fx(g, 'cup', L[0].r + 1, w[i], w[i + 1], L.length === 2 ? { time: 'night' } : {})); } else { const f = L[0]; cupPrize(g, f); } }
  if (k === 'auc' && !(g.auction && g.auction.done)) { newAuction(g); while (!g.auction.done) auctionSkip(g); } g.auction = null;
  weekly(g); g.step++;
  if (g.boards.conf < 14 && g.step > 7) { sack(g); return; }
  if (me(g).bal < -900) { g.boards.conf = Math.max(0, g.boards.conf - 6); if (g.boards.conf < 14) { sack(g); return; } }
  if (g.step >= CAL.length) endSeason(g);
  else if (phase(g) === 'lgw' && CAL[g.step - 1] !== 'lgw') news(g, 'Transfer window open', 'The mid-season window is open for two weeks.');
  else if (phase(g) === 'auc') news(g, 'Auction day', 'The free agent auction takes place this week. Every club is allowed to bid.', { go: 'auction' });
}
function cupPrize(g, f) { const w = f.res.w, l = w === f.a ? f.b : f.a; g.clubs[w].rep += .6; for (const [id, v] of [[w, 800], [l, 350]]) if (id === g.user) cash(g, 'Prize money', v); else g.clubs[id].bal += v; if (w === g.user) { g.trophies.push({ s: g.season, n: 'Cup', c: w }); g.rep += 5; g.pendAch = 'cup'; g.boards.conf = clamp(g.boards.conf + 12, 0, 100); } news(g, `${g.clubs[w].name} win the cup`, f.res.text + '.'); g.cupW = w; }

function weekly(g) {
  const u = me(g), playing = phase(g).startsWith('lg') || phase(g) === 'cup';
  // money
  cash(g, 'Television', u.div === 1 ? 82 : 46); if (u.sponsor) cash(g, 'Sponsorship', u.sponsor.wk); cash(g, 'Merchandise', u.fans * (u.div === 1 ? .3 : .16));
  cash(g, 'Player wages', -wages(g, g.user)); cash(g, 'Staff wages', -Object.values(u.staff).reduce((a, l) => a + l * 1.6, 0)); cash(g, 'Upkeep', -Object.values(u.fac).reduce((a, l) => a + l * 1.8, 0) - youths(g).length * .3);
  g.finLog.push(Math.round(u.bal)); if (u.bal < 0) { g.boards.conf = clamp(g.boards.conf - 2.5, 0, 100); if (!(g.step % 3)) news(g, 'In the red', `The club is ${money(-u.bal)} overdrawn. The board wants wages cut or players sold.`); }
  for (const c of Object.values(g.clubs)) if (c.id !== g.user) c.bal += (c.div === 1 ? 38 : 13) + rnd(-10, 14);
  if (u.build && --u.build.wk <= 0) { const k = u.build.k; u.fac[k]++; if (k === 'ground') u.seats += 4500; u.build = null; news(g, `${FACS[k][0]} finished`, `The upgrade to level ${u.fac[k]} is complete.`); }
  // players
  for (const p of Object.values(g.players)) {
    const c = p.club && g.clubs[p.club], mine = p.club === g.user, tr = mine ? u.train : { focus: 'balanced', intensity: 'normal' }, phys = c ? c.staff.physio : 1;
    if (p.inj > 0) { p.inj--; if (mine && c.fac.medical >= 3 && Math.random() < .12 * (c.fac.medical - 2)) p.inj = Math.max(0, p.inj - 1); if (p.inj === 0 && mine) news(g, `${p.name} is fit again`, 'Available for selection.', { pid: p.id }); }
    p.fit = clamp(p.fit + 9 + phys * 1.6 + (tr.intensity === 'light' ? 4 : tr.intensity === 'hard' ? -3.5 : 0) + (tr.focus === 'rest' ? 5 : 0) - (p.age > 33 ? 2 : 0), 20, 100);
    if (mine && !p.youth && tr.intensity === 'hard' && !p.inj && Math.random() < .006) { p.inj = ri(1, 3); p.injN = 'a training knock'; news(g, `${p.name} hurt in training`, `Out for about ${p.inj} week${p.inj > 1 ? 's' : ''}.`, { pid: p.id }); }
    grow(g, p, c, tr, mine); p.form += (50 - p.form) * .04;
    if (c && !p.youth && playing) { const off = p.last !== g.step || p.lastS !== g.season; if (off && p.inj <= 0) p.mor -= p.st === 'key' ? 4 : p.st === 'first' ? 2 : .2; else p.mor += (60 - p.mor) * .03; if (p.promise) { if (p.last === g.step && p.lastS === g.season) p.promise.n--; if (p.promise.n <= 0) { delete p.promise; p.mor += 10; news(g, `Promise kept to ${p.name}`, 'They appreciate the game time.', { pid: p.id }); } else if (--p.promise.w <= 0) { delete p.promise; p.mor -= 22; news(g, `${p.name} feels let down`, 'You promised game time and it did not come.', { pid: p.id }); } } }
    p.mor = clamp(p.mor, 5, 100);
    if (mine && !p.youth && p.mor < 26 && !p.list) { p.list = true; news(g, `${p.name} wants to leave`, 'They are unhappy and have asked to be transfer listed.', { pid: p.id }); }
    if (p.chat > 0) p.chat--;
  }
  // scouting
  g.scouting = g.scouting.filter(s => { if (s.pid) { const p = g.players[s.pid]; if (!p || p.club === g.user) return false; p.known = Math.min(100, p.known + 14 + u.staff.scout * 7); if (p.known >= 100) { news(g, `Scout report: ${p.name}`, `Full report ready. Rated ${ovr(p)}, potential ${potOf(p)}, valued at ${money(value(p))}.`, { pid: p.id }); return false; } return true; }
    if (--s.wk > 0) return true; const L = []; for (let i = 0; i < 2; i++) { const p = genPlayer(g, { nat: s.nat || undefined, age: ri(17, 20), q: rnd(52, 60) + u.staff.scout * 1.4, up: rnd(8, 16) + u.staff.scout * 1.4 }); p.known = 70; p.prospect = g.step + 5; p.ps = g.season; L.push(p); } news(g, 'Scouts found two prospects', L.map(p => `${p.name}, ${p.age}`).join(' and ') + '. Offer them academy places before another club does.', { pros: L.map(p => p.id) }); return false; });
  for (const p of Object.values(g.players)) if (p.prospect && (p.prospect <= g.step || p.ps !== g.season)) { delete p.prospect; }
  for (const k of Object.keys(g.block)) if (--g.block[k] <= 0) delete g.block[k];
  if (g.step % 4 === 3) staffMarket(g);
  if (windowOpen(g)) aiMarket(g); g.deals = windowOpen({ ...g, step: g.step + 1 }) ? g.deals : {}; g.news = g.news.map(n => n.bid && !n.done && n.exp <= g.step ? { ...n, done: 'Expired' } : n);
  // nudge about contracts
  if (g.step === 9) { const L = squad(g, g.user).filter(p => p.yrs === 1); if (L.length) news(g, 'Contracts running out', `${L.length} player${L.length > 1 ? 's' : ''} will leave for free at the end of the season unless you renew: ${L.map(p => p.name).join(', ')}.`, { go: 'squad' }); }
}
function grow(g, p, c, tr, mine) {
  const o = ovr(p), gap = potOf(p) - o, af = p.age <= 21 ? 1.25 : p.age <= 24 ? .95 : p.age <= 28 ? .5 : p.age <= 31 ? .15 : 0, played = p.last === g.step && p.lastS === g.season;
  if (gap > 0 && af && c) {
    const r = gap * .0105 * af * (1 + c.fac.training * .1) * (played ? 1.35 : .85) * (tr.intensity === 'hard' ? 1.25 : tr.intensity === 'light' ? .75 : 1) * (tr.focus === 'rest' ? .5 : 1), f = p.focus || (tr.focus !== 'rest' ? tr.focus : 'balanced'), S = c.staff, m = k => (f === k ? 1.5 : f === 'balanced' ? 1 : .7) * (.8 + S[k] * .1);
    if (p.role !== 'BOWL' || f === 'bat') p.bs = Math.min(99, p.bs + r * m('bat') * (p.role === 'BOWL' ? .5 : 1)); if (p.style !== '-' && (p.role !== 'BAT' || f === 'bowl')) p.bw = Math.min(99, p.bw + r * m('bowl') * (p.role === 'BAT' ? .5 : 1)); p.fl = Math.min(97, p.fl + r * m('field'));
  }
  if (p.age >= 33) { const d = (p.age - 32) * .017; if (p.role !== 'BOWL') p.bs -= d; if (p.role !== 'BAT' && p.role !== 'WK') p.bw -= d * (isSpin(p.style) ? .6 : 1.25); p.fl -= d * 1.2; }
}
export const TALKS = [['praise', 'Praise recent form'], ['push', 'Ask for more'], ['promise', 'Promise game time']];
export function talk(g, p, k) {
  if (p.chat > 0) return 'You spoke recently. Give it a few weeks.'; p.chat = 3;
  if (k === 'praise') { if (p.form >= 48) { p.mor = clamp(p.mor + 7, 5, 100); return `${p.name} leaves with a spring in their step.`; } p.mor -= 1; return `${p.name} knows form has been poor and is not convinced.`; }
  if (k === 'push') { if (p.form < 48 && Math.random() < .45 + p.lead / 250) { p.form = clamp(p.form + 9, 5, 95); return `${p.name} takes it well and trains hard all week.`; } p.mor = clamp(p.mor - 6, 5, 100); return `${p.name} did not appreciate that.`; }
  if (p.promise) return 'You already have an open promise.'; p.promise = { n: 3, w: 6 }; p.mor = clamp(p.mor + 9, 5, 100); return `${p.name} expects to play 3 of the next 6 matches.`;
}

// ---------- transfers ----------
export function askPrice(g, p) { const s = squad(g, p.club).sort((a, b) => ovr(b) - ovr(a)), r = s.indexOf(p); return Math.round(value(p) * (p.list ? .95 : r < 4 ? 1.65 : r < 11 ? 1.3 : 1.08) * (p.yrs <= 1 ? .75 : 1)); }
export function canSign(g, p, wage) { const c = me(g); if (squad(g, g.user).length >= SQUAD_MAX) return `Your squad is full (${SQUAD_MAX}).`; if (wages(g, g.user) - (p.club === g.user && !p.youth ? p.wage : 0) + wage > c.wageCap) return `The board will not go past the ${money(c.wageCap)} weekly wage limit.`; return null; }
export function bid(g, p, fee) {
  if (!windowOpen(g)) return { no: 'The transfer window is closed.' }; if (g.block[p.id]) return { no: `${g.clubs[p.club].name} will not talk for ${g.block[p.id]} more week${g.block[p.id] > 1 ? 's' : ''}.` }; if (fee > me(g).bal) return { no: 'You do not have that much in the bank.' };
  if (squad(g, p.club).length <= SQUAD_MIN) return { no: `${g.clubs[p.club].name} have too few players to sell.` };
  const a = askPrice(g, p); if (fee >= a) { g.deals[p.id] = { fee, pat: 3 }; return { ok: true }; }
  p.bids = (p.bids || 0) + 1; if (p.bids >= 4) { p.bids = 0; g.block[p.id] = 3; return { no: 'They have run out of patience and ended talks.' }; }
  return fee >= a * .72 ? { counter: Math.round(a * rnd(1, 1.04)) } : { no: 'They reject the offer as far too low.', low: true };
}
export function demand(g, p, renew) { // what the player wants from your club
  const c = me(g), o = ovr(p), s = squad(g, g.user).filter(x => x !== p).sort((a, b) => ovr(b) - ovr(a)), rank = s.filter(x => ovr(x) > o).length, st = p.age <= 20 && rank > 10 ? 'young' : rank < 4 ? 'key' : rank < 11 ? 'first' : 'squad';
  let w = fairWage(p) * (1 + clamp((o - c.rep) * .035, -.05, .5)) * (renew ? 1.08 - (p.mor - 60) * .004 : p.club ? 1.1 : .97); if (renew) w = Math.max(w, p.wage * (p.age >= 34 ? .85 : 1)); return { wage: +w.toFixed(1), yrs: p.age >= 34 ? 1 : p.age <= 23 ? 3 : 2, st, keen: renew ? p.mor >= 30 : o <= c.rep + 8 + (p.club ? 0 : 3) };
}
export function offer(g, p, x, renew) { // x: { wage, yrs, st } -> { ok } | { no, end }
  const d = demand(g, p, renew), key = renew ? 'rn' : 'dl', t = renew ? (p[key] = p[key] || { pat: 3 }) : g.deals[p.id] || (g.deals[p.id] = { fee: 0, pat: 3 });
  if (renew && p.rnb && p.rnb.s === g.season && p.rnb.w > g.step) return { no: 'They have walked away from talks for now.', end: true };
  if (!d.keen) { delete g.deals[p.id]; return { no: renew ? `${p.name} is unhappy here and will not discuss a new deal.` : `${p.name} does not see your club as a step they want to take.`, end: true }; }
  const lim = canSign(g, p, x.wage); if (lim && !(renew && /squad is full/.test(lim))) return { no: lim }; if (t.fee > me(g).bal) return { no: 'The transfer fee is more than you have in the bank.' };
  const R0 = { young: 0, squad: 1, first: 2, key: 3 }, score = (x.wage / d.wage - 1) * 10 + (R0[x.st] - R0[d.st]) * .7 + (p.age >= 32 ? (x.yrs - d.yrs) * .5 : -Math.abs(x.yrs - d.yrs) * .35) + rnd(-.25, .35);
  if (score >= -.15) { const from = p.club; if (renew) { p.wage = x.wage; p.yrs = x.yrs + 0; p.st = x.st; p.mor = clamp(p.mor + 8, 5, 100); delete p.rn; p.renewed = g.season; return { ok: true }; } if (t.fee) { cash(g, 'Transfers in', -t.fee); if (from) g.clubs[from].bal += t.fee; } sign(g, p, g.user, x.wage, x.yrs, x.st); delete g.deals[p.id]; g.shortlist = g.shortlist.filter(i => i !== p.id); news(g, `${p.name} signs`, `${p.name} joins ${from ? `from ${g.clubs[from].name} for ${money(t.fee)}` : 'as a free agent'} on ${money(x.wage)} a week.`, { pid: p.id }); return { ok: true }; }
  if (--t.pat <= 0) { if (renew) { p.rnb = { s: g.season, w: g.step + 4 }; delete p.rn; } else { delete g.deals[p.id]; g.block[p.id] = 4; } return { no: `${p.name} ends the talks.`, end: true }; }
  return { no: score < -3 ? 'That is a long way short of what they want.' : R0[x.st] < R0[d.st] ? `They see themselves as a ${STATUS[d.st].toLowerCase()}, or want better money.` : `Close. They are looking for around ${money(d.wage)} a week.`, left: t.pat };
}
export function sellReply(g, n, k) { // answer a bid for one of your players: yes | no | more
  const p = g.players[n.bid.pid], c = g.clubs[n.bid.cid]; if (!p || p.club !== g.user || n.done) { n.done = n.done || 'Expired'; return 'That bid is no longer valid.'; }
  if (k === 'no') { n.done = 'Rejected'; if (c.rep > me(g).rep + 4 && p.lead < 60) p.mor -= 7; return 'Bid rejected.'; }
  if (k === 'more') { if (n.bid.asked || Math.random() < .42) { n.done = 'Withdrawn'; return `${c.name} walk away.`; } n.bid.asked = true; n.bid.fee = Math.round(n.bid.fee * rnd(1.08, 1.22)); return `${c.name} raise their bid to ${money(n.bid.fee)}.`; }
  if (squad(g, g.user).length <= SQUAD_MIN) return `You must keep at least ${SQUAD_MIN} players.`;
  n.done = 'Accepted'; cash(g, 'Transfers out', n.bid.fee); c.bal -= n.bid.fee; const o = ovr(p); sign(g, p, c.id, fairWage(p), 2, 'first'); if (o >= me(g).rep) me(g).fans = Math.max(10, me(g).fans - 3); news(g, `${p.name} sold`, `${p.name} joins ${c.name} for ${money(n.bid.fee)}.`); return `${p.name} is sold for ${money(n.bid.fee)}.`;
}
export function releaseCost(p) { return Math.round(p.youth ? 0 : p.wage * 8 * Math.max(1, p.yrs)); }
export function releasePlayer(g, p) { if (!p.youth && squad(g, g.user).length <= SQUAD_MIN) return `You must keep at least ${SQUAD_MIN} players.`; const c = releaseCost(p); if (c) cash(g, 'Contract payoffs', -c); release(g, p); return null; }
function aiMarket(g) {
  const cs = Object.values(g.clubs).filter(c => c.id !== g.user);
  for (const p of squad(g, g.user)) { // interest in the user's players
    if (g.news.some(n => n.bid && n.bid.pid === p.id && !n.done)) continue; const v = value(p), ch = p.list ? .5 : p.st === 'key' ? .035 : .02; if (Math.random() > ch) continue;
    const L = cs.filter(c => c.bal > v * .8 && squad(g, c.id).length < 23 && Math.abs(c.rep - ovr(p)) < 11); if (!L.length) continue; const c = pick(L), fee = Math.round(v * (p.list ? rnd(.7, 1.02) : rnd(1.05, 1.5)) * (p.yrs <= 1 ? .8 : 1));
    news(g, `Bid for ${p.name}`, `${c.name} offer ${money(fee)}. You value them at about ${money(v)}.`, { bid: { pid: p.id, cid: c.id, fee }, exp: g.step + 1, pid: p.id });
  }
  for (let i = 0; i < 2; i++) { // business between other clubs
    const b = pick(cs), role = Object.keys(WANT).sort((x, y) => need(g, b.id, y) - need(g, b.id, x) + rnd(-1, 1))[0]; if (squad(g, b.id).length >= 22) continue;
    const L = Object.values(g.players).filter(p => p.club && p.club !== b.id && p.club !== g.user && !p.youth && p.role === role && !p.moved && value(p) * 1.25 < b.bal * .6 && Math.abs(ovr(p) - b.rep) < 7 && squad(g, p.club).length > 16); if (!L.length) continue;
    const p = L.sort((x, y) => ovr(y) - ovr(x))[ri(0, Math.min(3, L.length - 1))], from = g.clubs[p.club], fee = Math.round(value(p) * rnd(1, 1.35)); b.bal -= fee; from.bal += fee; sign(g, p, b.id, fairWage(p), ri(2, 3), 'first'); p.moved = true; news(g, `${p.name} to ${b.name}`, `${b.name} pay ${from.name} ${money(fee)}.`, { minor: true });
  }
  for (const c of cs) if (squad(g, c.id).length < 17) aiFill(g, c, 17);
}
function aiFill(g, c, n) { let k = 0; while (squad(g, c.id).length < n && k++ < 25) { const role = Object.keys(WANT).sort((x, y) => need(g, c.id, y) - need(g, c.id, x))[0]; const L = freeAgents(g).filter(p => p.role === role && ovr(p) <= c.rep + 5 && !g.deals[p.id]).sort((a, b) => ovr(b) - ovr(a)); const p = L[0] && ovr(L[0]) > c.rep - 18 ? L[0] : genPlayer(g, { role, q: rnd(c.rep - 14, c.rep - 5) }); sign(g, p, c.id, fairWage(p), ri(1, 3), 'squad'); } }

// ---------- auction ----------
export function newAuction(g) { const L = freeAgents(g).sort((a, b) => ovr(b) - ovr(a)).slice(0, 24); g.auction = { lots: shuffle(L.slice(0, 8)).concat(shuffle(L.slice(8))).map(p => p.id), i: 0, sold: [], done: !L.length }; lot(g); }
const stepUp = v => v < 100 ? 10 : v < 400 ? 25 : v < 1200 ? 50 : 100;
function lot(g) { const a = g.auction, p = g.players[a.lots[a.i]]; if (!p) { a.done = true; return; } a.base = Math.max(10, Math.round(value(p) * .4 / 10) * 10); a.price = 0; a.lead = null; a.out = false;
  a.max = {}; for (const c of Object.values(g.clubs)) if (c.id !== g.user && squad(g, c.id).length < 22) { const nd = need(g, c.id, p.role), best = squad(g, c.id).filter(x => x.role === p.role).sort((x, y) => ovr(y) - ovr(x))[1], gain = best ? ovr(p) - ovr(best) : 5; const m = value(p) * rnd(.45, 1.15) * (nd > 0 ? 1.15 : .8) * (gain > 0 ? 1.1 : .5); if (ovr(p) > c.rep - 12) a.max[c.id] = Math.min(m, c.bal * .55); } }
export const nextBid = g => { const a = g.auction; return a.lead ? a.price + stepUp(a.price) : a.base; };
export function auctionAI(g) { const a = g.auction, n = nextBid(g), L = Object.keys(a.max).filter(id => id !== a.lead && a.max[id] >= n); if (!L.length) return false; a.lead = pick(L); a.price = n; return true; }
export function auctionUser(g) { const a = g.auction, n = nextBid(g), p = g.players[a.lots[a.i]]; if (n > me(g).bal) return 'Not enough money in the bank.'; const e = canSign(g, p, fairWage(p)); if (e) return e; a.lead = g.user; a.price = n; return null; }
export function auctionClose(g) { const a = g.auction, p = g.players[a.lots[a.i]], r = { pid: p.id, name: p.name, c: a.lead, fee: a.price }; if (a.lead) { if (a.lead === g.user) cash(g, 'Transfers in', -a.price); else g.clubs[a.lead].bal -= a.price; sign(g, p, a.lead, fairWage(p), 2, a.lead === g.user ? demandSt(g, p) : 'first'); g.shortlist = a.lead === g.user ? g.shortlist.filter(x => x !== p.id) : g.shortlist; } a.sold.unshift(r); a.i++; if (a.i >= a.lots.length) { a.done = true; const L = a.sold.filter(x => x.c).sort((x, y) => y.fee - x.fee); if (L[0]) news(g, 'Auction results', `${L.length} of ${a.sold.length} players sold. Top price: ${L[0].name} to ${g.clubs[L[0].c].name} for ${money(L[0].fee)}.`); } else lot(g); return r; }
const demandSt = (g, p) => demand(g, p).st;
export function auctionSkip(g) { let n = 0; if (g.auction.lead !== g.user || true) while (auctionAI(g) && n++ < 200); return auctionClose(g); }

// ---------- club ----------
export const buildCost = (c, k) => [0, 450, 900, 1700, 3000][c.fac[k]];
export function build(g, k) { const c = me(g), v = buildCost(c, k); if (c.fac[k] >= 5) return 'Already at the top level.'; if (c.build) return 'Builders are already at work.'; if (v > c.bal) return 'Not enough money in the bank.'; cash(g, 'Building work', -v); c.build = { k, wk: 5 + c.fac[k] }; return null; }
function staffMarket(g) { const u = me(g), top = u.div === 1 ? 5 : 4; g.staffPool = Object.keys(STAFF).flatMap(k => [0, 1].map(() => { const nat = pick(NATS); return { id: g.nid++, k, lvl: clamp(ri(1, top), 1, 5), name: pick(FIRST[nat].split(' ')) + ' ' + pick(LAST[nat].split(' ')) }; })); }
export const staffFee = l => l * l * 22;
export function hire(g, s) { const c = me(g), v = staffFee(s.lvl); if (v > c.bal) return 'Not enough money in the bank.'; cash(g, 'Staff hiring', -v); c.staff[s.k] = s.lvl; c.staffN = { ...(c.staffN || {}), [s.k]: s.name }; g.staffPool = g.staffPool.filter(x => x !== s); return null; }
export function scoutSlots(g) { return 1 + me(g).staff.scout; }
export function scoutPlayer(g, p) { if (g.scouting.length >= scoutSlots(g)) return 'All your scouts are busy.'; if (g.scouting.some(s => s.pid === p.id)) return 'Already being scouted.'; g.scouting.push({ pid: p.id }); return null; }
export function scoutYouth(g, nat) { if (g.scouting.length >= scoutSlots(g)) return 'All your scouts are busy.'; if (me(g).bal < 25) return 'A youth search costs $25k.'; cash(g, 'Scouting', -25); g.scouting.push({ nat, wk: 3 }); return null; }
export function toAcademy(g, p) { if (youths(g).length >= 10) return 'The academy is full.'; p.club = g.user; p.youth = true; delete p.prospect; p.known = 100; p.wage = 0; p.yrs = 0; return null; }
export function promote(g, p) { const w = +(fairWage(p) * .8).toFixed(1), e = canSign(g, p, w); if (e) return e; sign(g, p, g.user, w, 3, 'young'); p.known = 100; return null; }
// What you can see about a player depends on how well they are scouted
export function seen(g, p, v, seed = 0) { if (p.known >= 100 || p.club === g.user) return String(Math.round(v)); const w = Math.ceil((100 - p.known) / 9), h = ((parseInt(p.id.slice(1), 10) * 7 + seed * 13) % (w * 2 + 1)) - w; const a = clamp(Math.round(v + h - w), 1, 99), b = clamp(Math.round(v + h + w), 1, 99); return `${a}-${b}`; }
function intake(g) { const u = me(g), n = 2 + Math.ceil(u.fac.academy / 2); const L = []; for (let i = 0; i < n && youths(g).length < 10; i++) { const p = genPlayer(g, { age: ri(16, 18), q: rnd(47, 56) + u.fac.academy * 1.7, up: rnd(9, 19) + u.fac.academy * 1.6 }); p.club = g.user; p.youth = true; p.known = 100; L.push(p); } if (g.season > 1 && L.length) news(g, 'Academy intake', `${L.length} new prospects have joined: ${L.map(p => p.name).join(', ')}.`, { go: 'academy' }); }

// ---------- season end ----------
export function awards(g) { const L = Object.values(g.players).filter(p => p.sea && p.sea.m >= 5), top = f => L.slice().sort((a, b) => f(b) - f(a))[0], x = (p, l) => p && { pid: p.id, name: p.name, c: p.sea.tid, l }; const r = top(p => p.sea.r), w = top(p => p.sea.w - p.sea.br / 5000), v = top(p => p.sea.r + p.sea.w * 22 + p.sea.ct * 6), y = L.filter(p => p.age <= 22).sort((a, b) => b.sea.r + b.sea.w * 22 - a.sea.r - a.sea.w * 22)[0]; return { mvp: x(v, v && `${v.sea.r} runs, ${v.sea.w} wickets`), bat: x(r, r && `${r.sea.r} runs`), bowl: x(w, w && `${w.sea.w} wickets`), young: x(y, y && `${y.sea.r} runs, ${y.sea.w} wickets`) }; }
function endSeason(g) {
  const T = { 1: table(g, 1), 2: table(g, 2) }, u = me(g), d0 = u.div, pos = T[d0].findIndex(t => t.id === g.user) + 1, rv = { s: g.season, club: g.user, div: d0, pos, champ: [T[1][0].id, T[2][0].id], cup: g.cupW, up: [T[2][0].id, T[2][1].id], down: [T[1][6].id, T[1][7].id], awards: awards(g), goals: [], out: [], ret: [] };
  let met = 0; for (const x of g.boards.goals) { const s = goalState(g, x); rv.goals.push({ t: goalText(x), ok: s.ok }); if (s.ok) met++; }
  g.boards.conf = clamp(g.boards.conf + (rv.goals[0].ok ? 14 : -22) + (met - 1) * 4, 0, 100);
  const pr = PRIZE[d0][pos - 1]; cash(g, 'Prize money', pr); rv.prize = pr; if (u.sponsor && u.sponsor.title && pos <= 2) cash(g, 'Sponsor bonuses', u.sponsor.title);
  rv.fin = g.fin; rv.bal = u.bal; g.rep = clamp(g.rep + (8 - pos) * .8 + (d0 === 1 ? 3 : 0) - 1, 5, 100);
  if (pos === 1) { g.trophies.push({ s: g.season, n: d0 === 1 ? 'Division One' : 'Division Two', c: g.user }); g.pendAch = d0 === 1 ? 'title' : g.pendAch || 'promo'; g.rep += d0 === 1 ? 8 : 4; } else if (d0 === 2 && pos === 2) g.pendAch = g.pendAch || 'promo';
  for (const id of rv.up) { g.clubs[id].div = 1; g.clubs[id].rep += 2.5; g.clubs[id].fans = clamp(g.clubs[id].fans + 8, 10, 100); } for (const id of rv.down) { g.clubs[id].div = 2; g.clubs[id].rep -= 2.5; g.clubs[id].fans = clamp(g.clubs[id].fans - 8, 10, 100); }
  for (const d of [1, 2]) T[d].forEach((t, i) => { const c = g.clubs[t.id]; c.rep = clamp(c.rep + (3.5 - i) * .22 + (((d === 1 ? 83 : 75) - c.rep) * .06), 64, 93); if (t.id !== g.user) c.bal = clamp(c.bal + PRIZE[d][i] * .7, 200, 5200); });
  // contracts, ageing, retirement
  for (const p of Object.values(g.players)) {
    p.age++; delete p.moved; delete p.renewed; delete p.rnb; p.form = 50; p.fit = 100; p.inj = Math.max(0, p.inj - 8); p.bids = 0;
    if (p.age >= 36 && Math.random() < (p.age - 35) * .16 + (p.club ? 0 : .3) || p.age > 42) { if (p.club === g.user) rv.ret.push(p.name); release(g, p); delete g.players[p.id]; genPlayer(g, { age: ri(18, 20), q: rnd(58, 68), up: rnd(12, 30) }); continue; }
    if (p.youth && p.age > 20) { if (p.club === g.user) rv.out.push(p.name + ' (academy)'); release(g, p); continue; }
    if (p.club && !p.youth && --p.yrs <= 0) { if (p.club !== g.user && Math.random() < .74) { p.yrs = ri(1, 3); p.wage = fairWage(p); } else { if (p.club === g.user) rv.out.push(p.name); release(g, p); } }
    if (!p.club && !p.youth && p.age > 24 && ovr(p) < 64 && Math.random() < .4) delete g.players[p.id];
  }
  g.season++; g.step = 0; for (const c of Object.values(g.clubs)) if (c.id !== g.user) { if (Math.random() < .5) { const p = genPlayer(g, { age: ri(18, 20), q: rnd(c.rep - 20, c.rep - 11), up: rnd(9, 24) }); sign(g, p, c.id, fairWage(p), 3, 'young'); } aiFill(g, c, 17); const over = squad(g, c.id).sort((a, b) => ovr(a) + potOf(a) - ovr(b) - potOf(b)); while (over.length > 22) release(g, over.shift()); }
  const old = freeAgents(g).sort((a, b) => ovr(b) + potOf(b) - ovr(a) - potOf(a)); while (old.length > 60) delete g.players[old.pop().id];
  const fa = freeAgents(g).length; for (let i = fa; i < 34; i++) genPlayer(g, { q: rnd(60, 75) });
  intake(g); u.wageCap = wageLimit(g);
  g.history.unshift({ s: rv.s, club: rv.club, div: d0, pos, cup: rv.cup, champ: rv.champ }); g.cupW = null; g.review = rv; g.block = {}; g.deals = {}; startSeason(g);
  if (g.boards.conf < 20) { sack(g); return; }
  g.boards.conf = clamp(g.boards.conf * .6 + 26, 0, 100);
  if (g.rep > 45 && rv.goals[0].ok) { const L = Object.values(g.clubs).filter(c => c.id !== g.user && c.rep > u.rep + 1.5 && c.rep < g.rep + 40); if (L.length && Math.random() < .6) { const c = pick(L); news(g, `Job offer from ${c.name}`, `${c.name} (Division ${c.div === 1 ? 'One' : 'Two'}) want you as their manager.`, { job: c.id, exp: 2 }); } }
}
// The limit follows what rivals in the division pay, so a thin squad does not shrink it
function wageLimit(g) { const u = me(g), R = Object.values(g.clubs).filter(c => c.div === u.div && c.id !== u.id), avg = R.reduce((a, c) => a + wages(g, c.id), 0) / R.length; return Math.round(Math.max(avg * (1.1 + clamp((u.rep - (u.div === 1 ? 83 : 75)) * .015, -.1, .15)), wages(g, u.id) * 1.02) + clamp(u.bal, 0, 5000) * .006); }
function sack(g) { g.over = true; g.boards.sacked = true; g.rep = clamp(g.rep - 12, 5, 100); g.offers = Object.values(g.clubs).filter(c => c.id !== g.user).sort((a, b) => Math.abs(a.rep - (me(g).rep - 5)) - Math.abs(b.rep - (me(g).rep - 5))).slice(0, 3).map(c => c.id); }
export function takeJob(g, cid) { // move club, keep the world
  for (const p of youths(g)) release(g, p); aiFill(g, me(g), 17); g.user = cid; g.over = false; g.offers = null; g.boards = { conf: 60 }; g.deals = {}; g.block = {}; g.scouting = []; g.shortlist = []; g.fin = {}; g.finLog = [];
  const c = me(g); c.tac = { xi: {}, cap: null, keeper: null, intent: 'normal' }; for (const p of squad(g, cid)) { p.known = 100; p.list = false; } c.wageCap = Math.max(wageLimit(g), Math.round(wages(g, cid) * 1.1)); intake(g);
  const rank = divIds(g, c.div).sort((a, b) => g.clubs[b].rep - g.clubs[a].rep).indexOf(cid) + 1; g.boards.goals = [{ k: 'league', n: clamp(rank + 1, 1, 7) }, { k: 'money', n: 0 }]; sponsorOffers(g); staffMarket(g); for (const n of g.news) { delete n.job; if (n.bid && !n.done) n.done = 'Expired'; } news(g, `Welcome to ${c.name}`, `${g.name} takes charge.`);
}
