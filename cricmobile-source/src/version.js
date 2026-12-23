// The one place the version lives. 1.X.Y: new features bump X and reset Y to 0, a release of only fixes bumps Y.
// Add an entry at the top for every release; the build reads it and the game shows it as "What's new".
export const CHANGES = [
  { v: '1.5.0', title: 'The Balance Update', items: [
    'Scores are far more realistic. The AI looks for gaps, takes singles and builds proper innings instead of blocking, and is run out less.',
    'Batting rewards timing: a perfect hit races away, a decent one gets you runs, and slogging a great ball can find an edge.',
    'Fielders can no longer cover the whole ground, so good placement pays.',
    'See where your last six balls landed while you aim, coloured by what happened.',
    'Your field is remembered, separately for pace and spin.',
    'New version numbers, and this list.',
  ] },
  { v: '1.4.0', title: 'Bowling and fields', items: ['Choose the ball, then its speed. Every bowler keeps their marker and side of the wicket.', 'Twelve more ready-made fields and a much easier field editor.', 'Live map of the field when batting.', 'Edges carry to the slips.'] },
  { v: '1.3.2', title: 'Sound on mute', items: ['Game sounds play on silent without stopping your music.'] },
  { v: '1.3.0', title: 'Running', items: ['Running panel, and a dive for the crease.'] },
  { v: '1.2.0', title: 'Manager career', items: ['Run one of 16 clubs, with new player models and match features.'] },
];
export const VERSION = CHANGES[0].v;
