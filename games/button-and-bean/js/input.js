/* Two players: shared keyboard, up to two gamepads, or a touch pad on each half of the screen. */
(function (root) {
'use strict';
// Physical key positions, so it works on QWERTY, AZERTY and QWERTZ alike.
const KEYS = [{ up: ['KeyW'], left: ['KeyA'], down: ['KeyS'], right: ['KeyD'], jump: ['Space'], power: ['KeyE'], hug: ['KeyQ'], view: ['KeyR'] },
  { up: ['ArrowUp'], left: ['ArrowLeft'], down: ['ArrowDown'], right: ['ArrowRight'], jump: ['Enter', 'NumpadEnter', 'Numpad0'], power: ['Slash', 'NumpadDecimal', 'Numpad1'], hug: ['Period', 'Numpad2'], view: ['Comma', 'Numpad3'] }];
const NAMES = { Space: 'Space', Enter: 'Enter', Slash: '/', Period: '.', KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D', KeyE: 'E', KeyQ: 'Q', KeyR: 'R', Comma: ',' };
const down = new Set(), hit = new Set(), touch = [0, 1].map(() => ({ x: 0, z: 0, jump: false, power: false, hug: false })), turn = [[0, 0], [0, 0]], stick = [false, false]; let swap = false, touching = false, used = ['keys', 'keys'];
if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then(m => { for (const k in NAMES) if (m.get(k)) NAMES[k] = m.get(k).toUpperCase(); I.onlabels && I.onlabels(); }).catch(() => {});
const all = new Set(KEYS.flatMap(k => Object.values(k).flat()));
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (all.has(e.code)) { down.add(e.code); if (!e.repeat) hit.add(e.code); const p = Object.values(KEYS[0]).flat().includes(e.code) ? 0 : 1; if (used[p] !== 'keys' || I.solo && used.includes('pad')) { used[p] = 'keys'; if (I.solo) used.fill('keys'); I.onlabels && I.onlabels(); } if (I.capture) e.preventDefault(); } if (I.capture && !e.repeat) KEYS.forEach((k, i) => { if (k.view.includes(e.code)) I.onview && I.onview(i); }); const em = /^Digit([0-9])$/.exec(e.code); if (em && !e.repeat && I.capture) { const n = +em[1]; if (n >= 1 && n <= 4) I.onemote && I.onemote(0, n - 1); else if (n >= 7 || n === 0) I.onemote && I.onemote(1, n ? n - 7 : 3); } if (e.code === 'Escape' || e.code === 'KeyP') { I.onpause && I.onpause(); } });
addEventListener('keyup', e => { down.delete(e.code); }); addEventListener('blur', () => { down.clear(); hit.clear(); I.onblur && I.onblur(); });
const pads = () => { try { return [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(p => p && p.connected && p.axes.length >= 2); } catch (e) { return []; } };
// One pad goes to Bean, so Button keeps the keyboard. Two pads: one each.
const padFor = i => { const p = pads(); const k = p.length === 1 ? (swap ? 0 : 1) : null; return p.length === 0 ? null : p.length === 1 ? (k === i ? p[0] : null) : p[swap ? 1 - i : i]; };
const dead = v => Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82;
const I = {
  capture: false, onpause: null, onlabels: null, onblur: null, onemote: null, onview: null, // 1 to 4 for Button, 7 to 0 for Bean
  solo: false, // online: every control on this device moves one player
  read(i) {
    const k = KEYS[i], on = n => (I.solo ? KEYS[0][n].concat(KEYS[1][n]) : k[n]).some(c => down.has(c) || hit.has(c)), o = { x: (on('right') ? 1 : 0) - (on('left') ? 1 : 0), z: (on('down') ? 1 : 0) - (on('up') ? 1 : 0), jump: on('jump'), power: on('power'), hug: on('hug'), ox: 0, oy: 0, tx: turn[i][0], ty: turn[i][1] }; turn[i][0] = turn[i][1] = 0;
    const p = I.solo ? pads()[0] : padFor(i); if (p) { const b = n => p.buttons[n] && p.buttons[n].pressed, x = dead(p.axes[0] || 0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0), z = dead(p.axes[1] || 0) + (b(13) ? 1 : 0) - (b(12) ? 1 : 0); if (x || z || b(0) || b(2)) { if (used[i] !== 'pad') { used[i] = 'pad'; I.onlabels && I.onlabels(); } } o.x += x; o.z += z; o.jump = o.jump || b(0); o.power = o.power || b(2) || b(5) || b(7); o.hug = o.hug || b(3) || b(1); o.ox = dead(p.axes[2] || 0); o.oy = dead(p.axes[3] || 0); const click = !!(b(11) || b(8)); if (click && !stick[i]) I.onview && I.onview(i); stick[i] = click; }
    for (const t of I.solo ? touch : [touch[i]]) { o.x += t.x; o.z += t.z; o.jump = o.jump || t.jump; o.power = o.power || t.power; o.hug = o.hug || t.hug; } return o;
  },
  drag(i, dx, dy) { turn[i][0] -= dx * 0.0055; turn[i][1] += dy * 0.004; }, // looking round with a finger or the mouse
  endFrame() { hit.clear(); },
  touch, isTouch: () => touching, setTouch(v) { touching = v; I.onlabels && I.onlabels(); }, swap() { swap = !swap; I.onlabels && I.onlabels(); },
  padCount: () => pads().length, padOwner: i => !!padFor(i),
  menu() { const r = { up: false, down: false, ok: false, start: false }; for (const p of pads()) { const b = n => p.buttons[n] && p.buttons[n].pressed; if (b(12) || b(14) || p.axes[1] < -0.6 || p.axes[0] < -0.6) r.up = true; if (b(13) || b(15) || p.axes[1] > 0.6 || p.axes[0] > 0.6) r.down = true; if (b(0)) r.ok = true; if (b(9)) r.start = true; } return r; },
  label(i, what) {
    if (what === 'view' && used[i] === 'pad') return 'right stick click'; if (what === 'emote') return i && !I.solo ? '7 8 9 0' : '1 2 3 4';
    if (touching) return { move: 'the stick', jump: 'Jump', power: 'Power', hug: 'Hug' }[what]; if (used[i] === 'pad') return { move: 'the left stick', jump: 'A', power: 'X', hug: 'Y' }[what];
    const k = KEYS[I.solo ? 0 : i]; if (what === 'move') return i && !I.solo ? 'the arrow keys' : [k.up, k.left, k.down, k.right].map(c => NAMES[c[0]]).join(' '); return NAMES[k[what][0]];
  },
};
root.Input = I;
})(window);
