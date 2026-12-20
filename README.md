# aurora-runner-flight

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/kenoxsxs/aurora-runner-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/kenoxsxs/aurora-runner-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

SUNDRIFT COURIER — a golden-hour canyon mail run in real 3D (hand-written WebGL, no library). Thread five checkpoint rings at target speed between volcanic ridges, drop the mail pod into the harbour flare zone, then land on cliff-top runway 36 in a crosswind. Chase, cockpit and tower cameras; full flight HUD with compass tape, airspeed and altitude tapes, artificial horizon, heading, route minimap, throttle/fuel/hull bars and stall/terrain/gear warnings. Stall, fuel burn, hull damage and a touchdown graded on sink rate and centreline. Synthesised WebAudio engine, wind, chimes and alarms. Static and offline, no network requests.

Controls: W/S pitch, A/D bank, Shift/Ctrl throttle, Space drop pod, G gear, V camera, R restart, P pause, M mute, or drag the mouse to steer.

## Run it

```sh
python3 -m http.server 8000 --directory game
```

Then open http://localhost:8000. Source layout: `game/src/engine3d.js` (WebGL renderer), `terrain.js` (island, ocean, town, runway), `aircraft.js` (the courier plane), `physics.js` (flight model), `missions.js` (rings, drop, scoring), `hud.js` (instruments), `audio.js` (synth sound), `main.js` (loop and cameras).

---

<sub>Entered on [make.fun](https://make.fun/?ref=ew1nqp5h&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
