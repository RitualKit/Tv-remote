# Button and Bean

A split-screen co-op platform puzzle game for two people on one screen. Five worlds, each with its own pair of powers. It runs in the browser and has nothing to do with the TV remote app in this repository.

**Play:** open `index.html` in a browser. No build step and no server.

| | Move | Jump (twice for a second hop) | Power | Hug |
|---|---|---|---|---|
| Button, the bunny | W A S D | Space | E | Q |
| Bean, the frog | Arrow keys | Enter | / | . |

Gamepads: stick to move, A to jump, X for the power, Y to hug, right stick to look round, Start to pause. One pad plays Bean, two pads play one each. Touch screens get a stick and buttons on each half. Esc pauses; "Bring us back together" gets you out of any muddle.

## How it is put together

- `js/sim.js`: all the physics and puzzle rules at a fixed 60 steps a second. No graphics, so it also runs in Node.
- `js/levels.js`: the five worlds. `js/view.js`, `looks.js`, `plush.js`, `shapes.js`: drawing, with three.js r160 from `lib/`.
- `js/audio.js`: music and sounds, made in code. `js/input.js`, `js/main.js`: controls, menus, the loop.

## Tests

- `test/all.sh`: two scripted players finish every world using only stick, jump, power and hug; one check per physics rule; then random button mashing from every checkpoint.
- `node test/browser.js`: keyboard, gamepads, touch, menus and all five worlds in the real page (needs Playwright).
