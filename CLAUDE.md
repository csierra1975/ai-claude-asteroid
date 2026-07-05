# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Clon del arcade **Asteroids** en HTML5 Canvas puro. Todo el juego vive en un único archivo, `game.js` (~420 líneas); no hay build step, bundler, framework ni dependencias — `index.html` lo carga directamente con `<script src="game.js">`.

## Running / testing

There is no build, lint, or test tooling in this repo. To run the game:

```bash
npx serve .
```

Then open `http://localhost:3000`, or just double-click `index.html` to open it directly in a browser (`file://`). To verify a change, open the page and play — there's no automated test suite, so manual verification in-browser is the only way to confirm behavior.

## Architecture

Everything (`game.js`) is organized as a single `requestAnimationFrame` loop with a fixed set of module-level entity arrays; there is no ECS, no modules, no imports/exports.

- **Game loop** (bottom of file): `loop(ts)` computes `dt` (clamped to 0.05s to avoid huge steps on tab-switch), calls `update(dt)` then `draw()`, and re-schedules itself. `initGame()` runs once at load.
- **State machine**: a single `state` variable (`'playing' | 'dead' | 'gameover'`) gates behavior in `update()`. `'dead'` is the brief post-collision pause (`deadTimer`) before the ship respawns; `'gameover'` waits for Space to call `initGame()` again.
- **Entities** are plain classes with `update(dt)` and `draw()` methods, each pushed into a module-level array (`bullets`, `asteroids`, `particles`) and filtered out via a `.dead` flag after each update pass (no object pooling):
  - `Ship` — position/velocity/angle physics with drag, invincibility timer (blink-on-respawn), shoot cooldown.
  - `Asteroid` — sized 1–3 (`RADII`/`SPEEDS`/`POINTS` indexed by size); `split()` produces two smaller asteroids on death; irregular shape from a randomly generated polygon (`verts`) so each asteroid looks unique.
  - `Bullet` — fixed speed + `ttl` lifetime.
  - `Particle` — short-lived explosion fragments, alpha-faded by remaining `ttl`.
- **Toroidal space**: all moving entities wrap position via the `wrap(v, max)` helper — the canvas edges connect (left↔right, top↔bottom).
- **Collision detection** is plain circle-distance checks (`dist()` + `.radius`), done pairwise each frame in `update()`: bullets vs asteroids (splits + score), ship vs asteroids (`killShip()`), no spatial partitioning since entity counts stay small.
- **Input**: `keys` (currently held) and `justPressed` (edge-triggered, consumed via `pressed(code)`) are populated from `keydown`/`keyup` listeners at the top of the file. Space uses edge-trigger (`pressed('Space')`) for shooting/restart; arrow keys use held-state for continuous rotation/thrust.
- **Rendering**: everything draws directly to the 2D canvas context in `draw()` — no sprites/images, just `ctx.strokeStyle`/`beginPath`/`lineTo` shapes and `ctx.fillText` for the HUD (score, level, life icons) and overlays (game over screen).

Canvas size is fixed at `W = 800, H = 600` (module-level constants), matching the `<canvas>` element's width/height attributes in `index.html`.
