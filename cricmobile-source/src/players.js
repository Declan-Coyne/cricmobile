// Who a player is. p.id is one place in one team's squad; p.uid is the person, the same in every team they play for.
import { buildDefaultTeams, HAIR } from './data.js';
import { baseLook, lookFor, LOOK_KEYS } from './looks.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const newUid = () => 'U' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 7).toUpperCase().padEnd(5, '0');

// Fills in IDs for saves and imports made before players had them. Returns true if anything changed.
export function ensureUids(teams) {
  const all = Object.values(teams).flatMap(t => t.players); if (all.every(p => p.uid)) return false;
  const def = buildDefaultTeams(), byName = new Map();
  for (const t of Object.values(def)) for (const p of t.players) { const u = byName.get(p.name); byName.set(p.name, u === undefined || u === p.uid ? p.uid : null); } // null: two people share the name
  for (const t of Object.values(teams)) {
    const D = def[t.id] ? def[t.id].players : [], used = new Set(t.players.map(p => p.uid));
    const give = (p, u) => { if (!p.uid && u && !used.has(u)) { p.uid = u; used.add(u); } };
    for (const p of t.players) if (!p.me) give(p, (D.find(x => x.name === p.name) || {}).uid);
    for (const p of t.players) if (!p.me) give(p, (D.find(x => x.id === p.id) || {}).uid || byName.get(p.name)); // the first is someone renamed in the editor
    for (const p of t.players) give(p, newUid());
  }
  return true;
}

export const teamsWith = (teams, uid) => Object.values(teams).filter(t => t.players.some(p => p.uid === uid));

// ---------- looks ----------
export const HAIR_STYLES = ['Shaved', 'Very short', 'Short', 'Fuller', 'Long', 'Turban'];
export const BEARDS = ['None', 'Stubble', 'Short', 'Full', 'Moustache'];
export const HAIR_COLOURS = { ...HAIR, 'Ginger': '#b5541f', 'Grey': '#8b8b88', 'White': '#dcdad4' };
export const CM = [150, 215], BUILD = [0.9, 1.12];

// Only real changes are stored, so untouched players keep following the database
export function setLook(p, look, tid) {
  const b = baseLook(p, tid); if (LOOK_KEYS.every(k => look[k] === b[k])) delete p.look; else p.look = Object.fromEntries(LOOK_KEYS.map(k => [k, look[k]]));
}
const hex = v => /^#?[0-9a-f]{6}$/i.test(v || '') ? '#' + v.replace('#', '').toLowerCase() : undefined;
const oneOf = (L, v) => { v = String(v ?? '').trim().toLowerCase(); if (!v) return undefined; const i = /^\d$/.test(v) ? +v : L.findIndex(x => x.toLowerCase() === v); return L[i] ? i : undefined; };
const num = (v, [a, b]) => v === '' || v == null || !isFinite(+v) ? undefined : clamp(+v, a, b);
// Turns loose values (spreadsheet text, pasted JSON) into a safe look, leaving out whatever makes no sense
export function readLook(o) {
  const cm = num(o.cm, CM), build = num(o.build, BUILD), sl = String(o.longSleeve ?? '').toLowerCase();
  const colour = Object.entries(HAIR_COLOURS).find(([k]) => k.toLowerCase() === String(o.hair ?? '').toLowerCase());
  const r = { skin: hex(o.skin), hs: oneOf(HAIR_STYLES, o.hs), hair: colour ? colour[1] : hex(o.hair), beard: oneOf(BEARDS, o.beard), cm: cm && Math.round(cm), build: build && Math.round(build * 100) / 100,
    longSleeve: ['long', 'true'].includes(sl) ? true : ['short', 'false'].includes(sl) ? false : undefined, seed: Number.isInteger(o.seed) && o.seed >= 0 ? o.seed : undefined };
  for (const k of LOOK_KEYS) if (r[k] === undefined) delete r[k];
  return r;
}
export function lookColumns(p, tid) { const l = lookFor(p, tid); return [l.cm, l.build, l.skin, HAIR_STYLES[l.hs], l.hair, BEARDS[l.beard], l.longSleeve ? 'long' : 'short']; }

// ---------- saving an edit ----------
const PERSON = ['name', 'shirt', 'age', 'role', 'bat', 'style', 'bowlHand', 'ovr', 'batSkill', 'bowlSkill', 'field']; // shirt number and batting positions belong to the team
// Moving into a taken batting position swaps the two players, so an XI never has two at the same number
export function setPos(t, p, fmt, to) {
  const from = p.pos[fmt] || 0; if (to === from) return;
  const q = to && t.players.find(x => x !== p && x.pos[fmt] === to); if (q) q.pos[fmt] = from; p.pos[fmt] = to;
}
// d is the edited copy with a full d.look
export function applyEdit(teams, t, p, d, everywhere) {
  if (!t.players.includes(p)) t.players.push(p);
  p.num = d.num; for (const f of ['T20', 'ODI', 'TEST']) setPos(t, p, f, d.pos[f]);
  for (const x of everywhere ? Object.values(teams) : [t]) for (const q of x.players) if (q === p || q.uid === p.uid) {
    for (const k of PERSON) if (d[k] === undefined || d[k] === '') delete q[k]; else q[k] = d[k];
    setLook(q, d.look, x.id);
  }
}
