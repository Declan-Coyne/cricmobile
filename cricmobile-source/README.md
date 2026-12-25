# CricMobile

Offline 3D cricket for iPhone (portrait). T20 / ODI / Test / Practice nets, plus series & tournaments:
Test / ODI / T20I bilateral series, ODI World Cup, T20 World Cup, IPL, Big Bash, PSL, SA20, CPL, BPL and LPL.
35 national teams and 51 league teams, built from `../MalePlayers.csv`.
Also: Manager career (16 clubs, transfers, auction, training, finances), a player career, challenges, records,
reviews, replays, manual running and catching, field editor, pitch and weather conditions, and Super Overs.

## Install on iPhone (works offline after first load)
1. Host the `dist/` folder anywhere static (e.g. drag the folder onto https://app.netlify.com/drop, or GitHub Pages).
2. Open the URL in Safari on the iPhone -> Share -> Add to Home Screen.
3. Launch from the home screen icon once while online; after that it runs fully offline (service worker cache).

`dist/cricmobile.html` is a single self-contained file (no network requests) if you prefer to host only one file.

## Player data
`../MalePlayers.csv` is bundled at build time. Edit it and rebuild to change players. Teams come from the
"Associated teams" column; the team list, kits and categories are in `TEAMS` in `src/data.js`.
Default XIs per format are picked from the ratings and the CSV batting positions (league XIs respect overseas limits).
Unknown skin colours are guessed from players of the same nationality. Fielding is derived from overall + age.

Every person has a permanent `Player ID` (CM0001...) in the last CSV column. Never change or reuse one: saved edits follow it.
Leave it blank on a new row, or give it the next free number. The same ID (`uid` in the code) is used in every team the person plays for;
`id` is only their place in one squad.

In-game edits (Teams -> tap a player: look, details, skills) and CSV import/export use these columns, all optional after test_pos:
team,name,number,age,role,bat_hand,bowl_style,overall,batting,bowling,fielding,t20_pos,odi_pos,test_pos,player_id,shirt_name,height_cm,build,skin,hair_style,hair_colour,beard,sleeves

## Build
npm install && node build.mjs
