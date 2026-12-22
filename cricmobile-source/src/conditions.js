// Pitch, weather, wear, fatigue and confidence. Pure functions over match state.
import { isSpin } from './data.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const PITCHES = {
  balanced: { name: 'Balanced', desc: 'Something for everyone', seam: 1, turn: 1, bounce: 1, runs: 1, col: '#cdb98a', grass: 0.2, cracks: 0 },
  green: { name: 'Green top', desc: 'Seam movement, quicks on top', seam: 1.7, turn: 0.7, bounce: 1.06, runs: 0.93, col: '#a9b878', grass: 0.75, cracks: 0 },
  flat: { name: 'Flat road', desc: 'True bounce, big scores', seam: 0.55, turn: 0.65, bounce: 1, runs: 1.12, col: '#d9c89a', grass: 0.08, cracks: 0 },
  dusty: { name: 'Dust bowl', desc: 'Grips and turns from ball one', seam: 0.75, turn: 1.55, bounce: 0.92, runs: 0.93, col: '#c79f68', grass: 0, cracks: 0.35 },
  cracked: { name: 'Cracked', desc: 'Uneven bounce, gets worse', seam: 1.25, turn: 1.25, bounce: 0.98, runs: 0.94, col: '#bfa06e', grass: 0, cracks: 1 },
};
export const WEATHER = {
  clear: { name: 'Clear', desc: 'Little swing', swing: 0.9 },
  overcast: { name: 'Overcast', desc: 'The ball swings', swing: 1.45 },
  humid: { name: 'Humid', desc: 'Some swing all day', swing: 1.2 },
};
export const TIMES = { day: 'Day', dusk: 'Evening', daynight: 'Day/Night', night: 'Night' };

export function dayOf(m) { return Math.min(5, Math.floor(m.totalBalls / 540) + 1); }

// What the ball does today: multipliers used by the delivery model and the quick simulator
export function matchMods(m) {
  const p = PITCHES[m.pitch] || PITCHES.balanced, w = WEATHER[m.weather] || WEATHER.clear;
  const wear = m.format === 'TEST' ? (dayOf(m) - 1) / 4 : 0;
  const dew = m.format !== 'TEST' && lightFor(m) === 'night' && m.cur === 1;
  return {
    swing: w.swing, seam: p.seam * (1 - wear * 0.2),
    turn: p.turn * (1 + wear * 0.6) * (dew ? 0.85 : 1),
    bounce: p.bounce * (1 - wear * 0.04), uneven: p.cracks * 0.05 + wear * (0.05 + p.cracks * 0.06), runs: p.runs, dew,
  };
}
// Which light the current innings is played in
export function lightFor(m) {
  if (m.format === 'TEST') return (m.totalBalls % 540) > 450 ? 'dusk' : 'day';
  if (m.time === 'daynight') return m.cur >= 1 ? 'night' : 'dusk';
  return m.time || 'day';
}
export function describeConditions(m) {
  const p = PITCHES[m.pitch] || PITCHES.balanced, w = WEATHER[m.weather] || WEATHER.clear;
  return `${p.name} pitch, ${w.name.toLowerCase()}`;
}

// ---- stamina: 1 fresh, 0 spent ----
export function stamina(m, pid, style) {
  const inn = m.innings[m.cur]; if (!inn) return 1;
  const b = inn.bw[pid]; if (!b) return 1;
  let spell = 0;
  for (let i = inn.overs.length - 1; i >= Math.max(0, inn.overs.length - 14); i--) if (inn.overs[i].bowler === pid) spell++;
  const spin = isSpin(style);
  const total = b.balls / 6;
  return clamp(1 - spell * (spin ? 0.035 : 0.085) - total * (spin ? 0.006 : 0.014), 0.1, 1);
}
// ---- confidence: 0 nervous starter, 1 seeing it like a football ----
export function confidence(m, pid) {
  const inn = m.innings[m.cur]; const b = inn && inn.bs[pid]; if (!b) return 0.25;
  return clamp(0.22 + b.b / 90 + b.r / 90, 0, 1);
}

// Powerplay / fielding restrictions: how many fielders may stand outside the ring
export function fieldLimit(m) {
  if (!m || m.format === 'TEST' || !m.overs) return { name: '', max: 9, key: 'open' };
  const inn = m.innings[m.cur]; const ov = Math.floor(inn.balls / 6);
  const pp = Math.max(1, Math.round(m.overs * (m.format === 'T20' ? 0.3 : 0.2)));
  if (m.overs > 1 && ov < pp) return { name: 'Powerplay', max: 2, key: 'pp', until: pp };
  if (m.format === 'ODI' && ov < m.overs * 0.8) return { name: 'Middle overs', max: 4, key: 'mid' };
  return { name: ov >= m.overs * 0.8 ? 'Death overs' : 'Middle overs', max: 5, key: ov >= m.overs * 0.8 ? 'death' : 'mid' };
}
