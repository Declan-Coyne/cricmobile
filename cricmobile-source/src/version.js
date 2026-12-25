// The one place the version lives. 1.X.Y: new features bump X and reset Y to 0, a release of only fixes bumps Y.
// Add an entry at the top for every release; the build reads it and the game shows it as "What's new".
export const CHANGES = [
  { v: '1.8.1', title: 'Cooler Phone', items: [
    'Your phone should run cooler. The game does about half the drawing work between balls, and redraws shadows less often during play. The run-up, the ball and your shots are as smooth as before.',
    'Still warm? Settings, Graphics, Medium or Saver lightens the load further.',
  ] },
  { v: '1.8.0', title: 'The Player Editor', items: [
    'A proper player editor with a live 3D preview: skin, hair style and colour, facial hair, height, build and sleeves. Find it in Teams, then tap a player.',
    'Change the shirt number and the name on the shirt, and see them on the back.',
    'Every player now has their own ID. Edit someone once and they change in every team they play for, and look the same in all of them.',
    'Your career player can be edited too, from the career page.',
    'Exported players carry their ID and look, and importing matches on the ID.',
  ] },
  { v: '1.7.3', title: 'Safe Hands', items: [
    'Fielders now get their hands to the ball. Catches, stops and throws at the stumps are taken where the ball really is.',
    'A dropped catch comes off the hands and falls, and the fielder has to pick it up before throwing. No more ball jumping back into their hands to run you out.',
    'LBW: the ball drops by the pads, the batter stays where they were hit, and reviews show the batter.',
    'The keeper moves with the ball and takes it in the gloves.',
  ] },
  { v: '1.7.2', title: 'Sound check', items: [
    'If your phone has an older install that goes silent on mute, the game now tells you and shows how to fix it. There is a "Play on mute" switch until then.',
    'Test sound, in Settings under Picture and sound, says what went wrong if you hear nothing.',
    'The sound player recovers by itself if the iPhone stops it.',
  ] },
  { v: '1.7.1', title: 'Bat on Ball', items: [
    'The bat now meets the ball. The batter moves into line, gets down to low ones, and the ball leaves from the bat.',
    'LBWs hit the pads: the ball strikes the front leg and drops off it, instead of stopping in mid air.',
    'When you miss, you can see the bat go past the ball, and the batter finishes the shot.',
  ] },
  { v: '1.7.0', title: 'The World Tour', items: [
    '38 grounds to play at, from the MCG, Lord\'s and Eden Gardens to Galle, Dharamshala and the village green. Each has its own stands, roofs, seats, lights and view.',
    'Pick a ground when you set up a match or a net. Tournaments, careers and manager seasons move around to the home side\'s ground.',
    'New batting animation: a proper backlift, a full swing through the ball and a follow through, with separate drives, cuts, pulls, flicks, sweeps and blocks.',
    'Players now move smoothly from one action to the next instead of snapping, and run, wait and watch the ball more naturally.',
    'Better looking grounds: mowing patterns, seats and aisles, flags in team colours, ribbon screens, sharper player shadows and four-way shadows under lights.',
  ] },
  { v: '1.6.0', title: 'The Big Polish', items: [
    'Much lighter on your phone. The crowd, ground and menus take far less work to draw, and the picture adjusts itself if your phone starts to struggle.',
    'A new main menu, and one page to set up a match: pick two teams and play. Line-up and conditions are there when you want them, and your last choices are remembered.',
    'Tidier settings, tournaments, nets and pause menu. Set one difficulty for everything, or split it in Settings.',
    'Rematch button after a match.',
    'Leaving or skipping ahead after a wicket now counts the wicket.',
    'Fixed the manager transfer search finding nobody after you had batted.',
    'Fixed pausing between balls causing doubled-up screens, swipes before the ball was bowled wasting your shot, and teams with too few players breaking a match.',
  ] },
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
