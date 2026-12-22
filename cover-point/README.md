# Cover Point

Offline 3D cricket for iPhone (portrait). T20, ODI, Test, World Cup, series, career, challenges and practice nets with 12 national teams.

## Install on iPhone (works offline after first load)
1. Host the `dist/` folder anywhere static (e.g. drag the folder onto https://app.netlify.com/drop, or GitHub Pages).
2. Open the URL in Safari on the iPhone -> Share -> Add to Home Screen.
3. Launch from the home screen icon once while online; after that it runs fully offline (service worker cache).

`dist/coverpoint.html` is a single self-contained file (no network requests) if you prefer to host only one file.

## Manager career
Run one of 16 fictional clubs: transfers, auction, contracts, scouting, academy, training, staff, facilities, finances and a board. `src/manager.js` holds the simulation, `src/mgrui.js` the screens. Squads are drawn from the player data at the moment you start, so load your own ratings first.

## Saves
Everything is stored on the phone. Settings has Copy backup and Restore.

## Player data
Edit in-game (Teams & Players -> tap a player) or import CSV (Teams & Players -> Import):

team,name,number,age,role,bat_hand,bowl_style,overall,batting,bowling,fielding,t20_pos,odi_pos,test_pos

- role: BAT, BAR (batting all-rounder), BWAR (bowling all-rounder), BOWL, WK
- bowl_style: RF RFM RM LF LFM LM OB LB SLA LWS or - (also accepts words like "Right-arm off-break")
- *_pos: batting position 1-11 in that format's default XI, 0 = not in XI
Built-in defaults live in `src/data.js`.

## Build
npm install && node build.mjs
