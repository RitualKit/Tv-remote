# Button and Bean

A co-op platform puzzle game for two people, in split screen on one device or each on their own. Five worlds, each with its own pair of powers. It runs in the browser and has nothing to do with the TV remote app in this repository.

**Play:** open `index.html` in a browser. No build step and no server: any place that serves files will do.

| | Move | Jump (twice for a second hop) | Power | Hug | View |
|---|---|---|---|---|---|
| Button, the bunny | W A S D | Space | E | Q | R |
| Bean, the frog | Arrow keys | Enter | / | . | , |

Gamepads: stick to move, A to jump, X for the power, Y to hug, right stick to look round (press it to change your view), Start to pause. One pad plays Bean, two pads play one each. Touch screens get a stick and buttons on each half. Esc pauses; "Bring us back together" gets you out of any muddle. Keys 1 to 4 (Bean: 7 to 0) say something to your partner.

The camera belongs to the place: behind you, side on, from above, low to the ground, winding round a staircase. Where you have to work as one, the split screen melts into one shared picture. The eye button switches your own view between Story (all that), Close, and Eyes (first person). Drag on the picture to look round.

On two devices one of you presses "Two devices", picks a character and gets a five-character code and a link; the other opens the link or types the code. If the line drops, the same game carries on when it is back. (Inside claude.ai there is no code: both open the page signed in and find each other.) Each sees only their own view, and every control on a device moves its one player. The menu's "Graphics" button sets the level of detail; automatic lowers it until the game runs smoothly. Phones and tablets use a lighter way of drawing the same picture; add `#lite` or `#full` to the address to force either one.

## How it is put together

- `js/sim.js`: all the physics and puzzle rules at a fixed 60 steps a second. No graphics, so it also runs in Node.
- `js/net.js`: two devices. Both run the whole simulation and send each other only button presses; when the partner's arrive late, the world is wound back and replayed. This needs the simulation to give the same result everywhere, so `sim.js` has its own sine and cosine and must never use the clock or random numbers.
- `js/link.js`: how two devices find each other on an ordinary web address. They talk directly over WebRTC; the free public PeerJS server only introduces them, and relays when their networks allow no direct line. `window.LINK_SERVER` (`host`, `port`, `path`, `secure`) points it at another PeerJS server. Inside claude.ai the artifact's live channel (`room`) takes its place.
- `js/levels.js`: the five worlds, and where in each the camera changes (`B.view`). Views are for drawing only: the simulation never reads them.
- `js/stage.js`: light and picture: materials, soft shadows, haze, light shafts, reflections, depth of field, glow, colour. `js/view.js`, `looks.js`, `plush.js`, `shapes.js`: what stands in it, with three.js r160 from `lib/` (PeerJS 1.5.5 is there too, loaded only when needed).
- `js/audio.js`: music and sounds, made in code. `js/input.js`, `js/main.js`: controls, menus, the loop.

## Tests

- `test/all.sh`: two scripted players finish every world using only stick, jump, power and hug; one check per physics rule; then random button mashing from every checkpoint; and every world played over a slow connection that loses messages, which must match the same game played on one device exactly.
- `node test/browser.js`: keyboard, gamepads, touch, menus, all five worlds and two devices in the real page (needs Playwright, and the repository's `npm install` for `ws`; `node test/browser.js "" "two devices"` runs only matching tests).
- `node test/shots.js <folder> <world> <seconds,...>`: pictures of a world part way through.
