// Words for what just happened. Everything is generated from the actual ball.
const pick = a => a[Math.floor(Math.random() * a.length)];
const sur = n => { const p = (n || '').split(' '); return p.length > 1 ? p.slice(1).join(' ') : n; };

export function shotName(theta, action, b) {
  const th = theta, a = Math.abs(th);
  if (action === 'defend') return b.short ? 'back-foot defence' : 'forward defence';
  if (action === 'sweep') return a > 2.5 ? 'ramp' : th > 0.4 ? 'reverse sweep' : 'sweep';
  let n;
  if (b.short) n = th > 2 ? 'upper cut' : th > 1.05 ? 'cut' : th > 0.35 ? 'back-foot punch' : th > -0.45 ? 'straight punch' : th > -1.9 ? 'pull' : 'hook';
  else n = a < 0.2 ? 'straight drive' : th > 0 ? (th < 0.5 ? 'off drive' : th < 1.2 ? 'cover drive' : th < 1.85 ? 'square drive' : 'late cut') : (th > -0.6 ? 'on drive' : th > -1.45 ? 'flick' : 'leg glance');
  return action === 'loft' ? 'lofted ' + n : n;
}
export function regionName(th) {
  const a = Math.abs(th), off = th > 0;
  if (a < 0.28) return 'straight back past the bowler';
  if (a < 0.62) return off ? 'through mid off' : 'through mid on';
  if (a < 1.15) return off ? 'through the covers' : 'through mid-wicket';
  if (a < 1.6) return off ? 'through point' : 'square on the leg side';
  if (a < 2.2) return off ? 'behind point' : 'behind square';
  return off ? 'down to third' : 'down to fine leg';
}
export function lengthWord(b) { return b.fullToss ? 'a full toss' : b.len < 1.6 ? 'right up in the blockhole' : b.len < 4 ? 'full' : b.len < 7.6 ? 'on a good length' : b.len < 9.5 ? 'back of a length' : 'banged in short'; }

// c: { bat, bowl, outcome, shot:{name,theta,kind,q}|null, ball:{len,fullToss,kmh,short}, field, dropped, fielder, left }
export function describe(c) {
  const B = sur(c.bat), W = sur(c.bowl), o = c.outcome, s = c.shot;
  const fl = c.fielder ? sur(c.fielder) : 'the fielder';
  if (o.wicket) {
    switch (o.wicket.type) {
      case 'bowled': return pick([`Through the gate! ${W} knocks back the stumps and ${B} is on the way.`, `Timber! ${lengthWord(c.ball)}, ${B} misses, ${W} hits.`, `${B} is bowled at ${c.ball.kmh} km/h. ${W} is delighted.`]);
      case 'lbw': return pick([`Trapped in front! ${B} played around it and ${W} has the decision.`, `Stone dead. ${lengthWord(c.ball)}, straight, and ${B} has to go lbw.`]);
      case 'caught': return s && s.kind === 'edge' ? pick([`Edged and taken! ${fl} holds on and ${W} strikes.`, `A nick, and ${fl} does the rest. ${B} departs.`]) : pick([`In the air... and taken by ${fl}! ${B} goes for the ${s ? s.name : 'shot'} and pays for it.`, `${fl} judges it well. The ${s ? s.name : 'shot'} was never quite there.`]);
      case 'stumped': return `Beaten in the flight and stumped! Sharp work by ${fl}.`;
      case 'runout': return pick([`Run out! Never enough time for that one, and ${fl} makes no mistake.`, `Disaster in the middle. ${fl} gathers, throws, and the bails are off.`]);
    }
  }
  if (o.extra && o.extra.type === 'wd') return pick([`Too wide from ${W}. An extra to the total.`, `${W} loses the radar, wide called.`]);
  const nb = o.extra && o.extra.type === 'nb' ? 'No ball. ' : '';
  if (c.dropped) return nb + pick([`Put down! ${fl} will not want to see that again.`, `Dropped by ${fl}. A life for ${B}.`]);
  if (!s) return nb + (c.pad ? pick([`Thuds into the pads, big appeal, not given.`, `Struck on the pad. The umpire is unmoved.`]) : c.left ? pick([`${B} shoulders arms and lets it go.`, `Left alone outside off.`]) : pick([`Beaten! ${W} finds the edge of nothing at all.`, `Past the bat at ${c.ball.kmh} km/h.`, `${B} plays and misses.`]));
  const where = regionName(s.theta);
  if (o.boundary === 6) return nb + pick([`That is enormous! The ${s.name} sails over the rope.`, `Six! ${B} picks the length early and launches it.`, `Clean as you like. ${W} can only watch that ${s.name} disappear.`]);
  if (o.boundary === 4) return s.kind === 'edge' ? nb + `Four off the edge! ${W} has hands on head.` : nb + pick([`Four! A crisp ${s.name} ${where}.`, `${B} leans into the ${s.name} and it races ${where}.`, `Gorgeous ${s.name}, ${where}, and nobody is stopping that.`]);
  if (o.runs >= 2) return nb + pick([`${s.name[0].toUpperCase() + s.name.slice(1)} ${where}, they come back for ${o.runs}.`, `Good running, ${o.runs} more ${where}.`]);
  if (o.runs === 1) return nb + pick([`Worked ${where} for a single.`, `${B} takes one ${where}.`, `A single with the ${s.name}.`]);
  if (s.kind === 'edge') return nb + pick([`A thick edge, no run.`, `Off the edge and safe.`]);
  return nb + pick([`Solid ${s.name}, no run.`, `${lengthWord(c.ball)[0].toUpperCase() + lengthWord(c.ball).slice(1)}, ${s.name}, straight to the field.`, `Well fielded. Dot ball.`]);
}
