# SKYFORGE — build it, break it, fly it

![make.fun bounty](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)
![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/calebakinjomo/best-physics-sandbox-game-20261129-0300/rank.svg)
![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/calebakinjomo/best-physics-sandbox-game-20261129-0300/reward.svg)

A complete, original 2D physics sandbox game, built for the
[make.fun "Make the best physics sandbox game" bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300).
It runs offline in a desktop browser from static files — no build step, no network request.

## The game

Build structures and vehicles from parts on a grid — wood and steel beams, wheels,
thrusters, balloons and a cargo pod — then put them to the test:

- **Drop Test** — a one-tonne anvil falls on your build. The cargo must survive and most
  beams must hold.
- **Wind Storm** — gale-force gusts for 8 seconds. The structure must still be standing.
- **Launch** — roll down the launch ramp, fly the gap, and deliver the cargo pod to the
  flag.

Each test ends with a visible result card: pass/fail, score, beams intact, time — and a
running total across all three tests. Beams strain visibly before they snap, wheels roll,
thrusters fire with flame, balloons lift, and the anvil leaves dust where it lands.

The physics is a small custom deterministic 2D rigid-body engine in vanilla JavaScript
(Verlet point masses + distance constraints, seeded random), so the same build always
behaves the same way.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

- **Q / W** — wood / steel beam (drag between two grid points)
- **E** — wheel (click a joint) · **R** — thruster (click a joint) · **T** — balloon
- **Y** — cargo pod (click a joint) · **X** — eraser
- **1 / 2 / 3** — Drop Test / Wind Storm / Launch
- **Space** — fire thrusters during a test · **P / Esc** — pause
- **D** — demo bridge · **V** — demo rover · **C** — clear · **B** — rebuild after a test

## Layout

- `game/index.html` — the page
- `game/src/config.js` — every tuning number and colour
- `game/src/random.js` — seeded RNG and the deterministic gust curve
- `game/src/physics.js` — the Verlet rigid-body engine (nodes, beams, breakage, ground)
- `game/src/parts.js` — the build system and the demo builds
- `game/src/goals.js` — the three tests and the score
- `game/src/render.js` — the canvas renderer and the toolbar
- `game/src/input.js` — keyboard and pointer input
- `game/src/shots.js` — the staged screenshot scenes
- `game/src/main.js` — boot and the game loop
- `main.ts` — the hand-in program (copies `game/` + `screenshots/`, writes `dossier.json`)

## License

MIT. See [LICENSE](LICENSE).
