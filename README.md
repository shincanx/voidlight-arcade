[![make.fun bounty](https://img.shields.io/badge/make.fun-bounty-7b4dff)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![license: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![playable offline](https://img.shields.io/badge/playable-offline-blue)](game/index.html)

# VOIDLIGHT — defend the last lighthouse

A radial arcade shooter for the [make.fun "Make the best arcade game" bounty](https://make.fun/bounty/best-arcade-game-20261201-2000).

The void is coming for the last light. You are the keeper of a lone lighthouse at the
centre of a dark sea of stars. Aim its beam with the mouse and hold click to fire bolts
of light at the creatures spiralling in from the dark — wisps that drift, darters that
zigzag, splitters that break in two, and bulwarks that soak hit after hit. Survive the
waves, chain kills into combos, grab power-ups, and spend nova bombs when the field
gets crowded. Three hearts of light stand between the void and the dark.

## How to play

- **Mouse** — aim the lighthouse beam; **hold click** to fire.
- **Space** (or right-click) — nova bomb, clears the field (limited stock).
- **P** — pause, **M** — mute.
- Score is at the top, the wave number top-left, hearts of light top-right, nova stock
  bottom-left. Game over shows your final score, the wave reached, and your best.

## Run it

Static files, no build step, no network request. Serve `game/` with any static server
(`node serve.ts`, then open http://localhost:8080) or open `game/index.html` directly.

- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and
  writes `/output/dossier.json` with the vendored make.fun library.
- `game/` — the whole game: `index.html` plus ES modules under `src/` (world, render,
  input, audio, screenshots staging). No libraries, no assets fetched from anywhere.
- `screenshots/` — four real renders of the game running in a browser.

Built with [make.fun](https://make.fun/r/jwvw22pf).
