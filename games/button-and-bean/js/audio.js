/* Everything you hear is made here: a small music box and a handful of toy sounds. */
(function (root) {
'use strict';
let ac = null, out, mus, sfx; const st = { sound: true, music: true }; let song = null, timer = 0, step = 0, next = 0;
const hz = n => 440 * Math.pow(2, (n - 69) / 12);
// bpm, root note, chords (semitones from the root), a 32-step tune (scale degrees, . = rest)
const major = [0, 2, 4, 5, 7, 9, 11], minor = [0, 2, 3, 5, 7, 8, 10];
const songs = {
  title: { bpm: 84, root: 65, sc: major, ch: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], tune: '4.2.4.6.7...6.4.5.3.5.7.8...6...', v: 0.5 },
  meadow: { bpm: 108, root: 67, sc: major, ch: [[0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14]], tune: '0.2.4...5.4.2...4.4.6.5.4.2.1...', v: 0.5, pluck: 1 },
  kitchen: { bpm: 122, root: 60, sc: major, ch: [[0, 4, 9], [2, 5, 9], [7, 11, 14], [0, 4, 7]], tune: '4..5..4.2...0.2.3..4..3.1.......', v: 0.45, pluck: 1 },
  toybox: { bpm: 132, root: 62, sc: major, ch: [[0, 4, 7], [0, 4, 9], [5, 9, 12], [7, 11, 14]], tune: '0.0.4.4.5.5.4...3.3.2.2.1.1.0...', v: 0.42, pluck: 1 },
  forest: { bpm: 76, root: 57, sc: minor, ch: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]], tune: '4...2...3.2.0...2...4...6.......', v: 0.55 },
  sky: { bpm: 92, root: 64, sc: major, ch: [[0, 7, 11], [9, 12, 16], [5, 9, 16], [7, 14, 17]], tune: '7..4..2.4...6...5..4..2.1.......', v: 0.5 },
};
function boot() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); out = ac.createDynamicsCompressor(); out.connect(ac.destination);
  mus = ac.createGain(); sfx = ac.createGain(); const echo = ac.createDelay(1), fb = ac.createGain(), wet = ac.createGain(); echo.delayTime.value = 0.31; fb.gain.value = 0.32; wet.gain.value = 0.28; mus.connect(out); mus.connect(echo); echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(out); sfx.connect(out); apply();
  timer = setInterval(tick, 60);
}
function apply() { if (!ac) return; mus.gain.setTargetAtTime(st.music ? 0.5 : 0, ac.currentTime, 0.1); sfx.gain.setTargetAtTime(st.sound ? 0.7 : 0, ac.currentTime, 0.02); }
function tone(dst, type, f0, f1, t, dur, vol, at) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (at || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(dst); o.start(t); o.stop(t + dur + 0.02); }
let nb; function noise0() { if (!nb) { nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } }
function noise(t, dur, vol, f, q, f2) { noise0(); const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; s.loop = true; b.type = 'bandpass'; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + dur); b.Q.value = q || 1; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b); b.connect(g); g.connect(sfx); s.start(t, Math.random() * 0.5); s.stop(t + dur); }
const bell = (n, t, v) => { tone(mus, 'sine', hz(n), hz(n), t, 1.5, v); tone(mus, 'sine', hz(n) * 3.01, hz(n) * 3.01, t, 0.35, v * 0.22); tone(mus, 'triangle', hz(n) * 2, hz(n) * 2, t, 0.5, v * 0.12); };
function tick() {
  breathe();
  if (!song || !ac || ac.state !== 'running') return; const s = songs[song], d = 60 / s.bpm / 2; if (next < ac.currentTime) next = ac.currentTime + 0.05;
  while (next < ac.currentTime + 0.2) {
    const bar = Math.floor(step / 8) % 4, c = s.ch[bar], i = step % 8, verse = Math.floor(step / 32) % 4;
    if (i === 0) tone(mus, 'triangle', hz(s.root + c[0] - 24), hz(s.root + c[0] - 24), next, d * 6, 0.32, 0.02); if (s.pluck && i === 4) tone(mus, 'triangle', hz(s.root + c[2] - 24), hz(s.root + c[2] - 24), next, d * 3, 0.2, 0.01);
    if (s.pluck ? i % 2 === 1 : i % 2 === 0) bell(s.root + c[[0, 1, 2, 1][i >> 1]] - 12, next, 0.1);
    const ch = s.tune[step % 32]; if (ch !== '.' && verse !== 3) { const k = +ch + (verse === 2 ? 2 : 0); bell(s.root + s.sc[k % 7] + 12 * Math.floor(k / 7) + (verse === 1 ? 12 : 0), next, 0.24 * s.v * (verse === 1 ? 0.8 : 1)); }
    step++; next += d;
  }
}
// The air of each world: a soft bed of noise, and small sounds that come by now and then.
const airs = {
  meadow: { f: 900, q: 0.5, v: 0.035, every: 2.2, make: t => { const n = 2 + Math.floor(Math.random() * 4), f = 2300 + Math.random() * 1500; for (let i = 0; i < n; i++) tone(sfx, 'sine', f, f * (Math.random() < 0.5 ? 1.25 : 0.82), t + i * 0.11, 0.08, 0.022); } },
  kitchen: { f: 240, q: 0.7, v: 0.05, every: 0.5, make: t => { const f = 180 + Math.random() * 240; tone(sfx, 'sine', f, f * 1.9, t, 0.07, 0.035); } },
  toybox: { f: 320, q: 0.5, v: 0.018, every: 1, even: true, make: (t, n) => tone(sfx, 'square', n % 2 ? 1500 : 1900, 900, t, 0.018, 0.016) },
  forest: { f: 420, q: 0.6, v: 0.04, every: 1.3, make: (t, n) => { if (n % 11 === 7) { tone(sfx, 'sine', 410, 380, t, 0.28, 0.05, 0.05); tone(sfx, 'sine', 400, 330, t + 0.42, 0.6, 0.05, 0.08); } else for (let i = 0; i < 5; i++) tone(sfx, 'triangle', 4300, 4200, t + i * 0.055, 0.035, 0.011); } },
  sky: { f: 520, q: 0.8, v: 0.075, every: 3.4, make: t => { const n = [88, 91, 95, 98][Math.floor(Math.random() * 4)]; tone(sfx, 'sine', hz(n), hz(n), t, 1.6, 0.018, 0.02); } },
};
let air = null, bed = null, gust = null, nextAir = 0, airN = 0;
function loop(f, q) { noise0(); const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b); b.connect(g); g.connect(sfx); s.start(); return { b, g }; }
function breathe() { // called with the music clock
  if (!ac || ac.state !== 'running') return; const a = airs[air], t = ac.currentTime; if (!bed) { bed = loop(500, 0.6); gust = loop(700, 0.9); }
  bed.g.gain.setTargetAtTime(a ? a.v * (0.75 + 0.25 * Math.sin(t * 0.37)) : 0, t, 0.8); if (!a) return; bed.b.Q.value = a.q; bed.b.frequency.setTargetAtTime(a.f * (1 + 0.35 * Math.sin(t * 0.23)), t, 0.5);
  if (nextAir < t) { if (st.sound && nextAir > t - 3) a.make(t + 0.02, airN++); nextAir = t + (a.even ? a.every : a.every * (0.4 + Math.random() * 1.5)); }
}
// Feet on the ground. what: soft, wood, cloud or hard.
function foot(what, vol) { if (!ac || ac.state !== 'running' || !st.sound) return; const t = ac.currentTime, r = 0.9 + Math.random() * 0.25; if (what === 'wood') { noise(t, 0.05, 0.11 * vol, 420 * r, 2.5, 220); tone(sfx, 'sine', 210 * r, 120, t, 0.05, 0.05 * vol); } else if (what === 'cloud') noise(t, 0.12, 0.05 * vol, 380 * r, 0.6); else if (what === 'hard') noise(t, 0.035, 0.1 * vol, 1500 * r, 1.6, 700); else noise(t, 0.08, 0.075 * vol, 1900 * r, 0.7, 900); }
function rush(k) { if (gust) { gust.g.gain.setTargetAtTime(k * 0.22, ac.currentTime, 0.08); gust.b.frequency.setTargetAtTime(500 + k * 900, ac.currentTime, 0.1); } }
const seq = (ns, gap, v, type) => ns.forEach((n, i) => tone(sfx, type || 'sine', hz(n), hz(n), ac.currentTime + i * gap, 0.35, v || 0.2));
let coinN = 0, coinT = 0;
const play = {
  jump: (t, e) => tone(sfx, 'sine', e.p ? 260 : 340, e.p ? 480 : 640, t, 0.16, 0.2), jump2: (t, e) => tone(sfx, 'sine', e.p ? 380 : 480, e.p ? 760 : 980, t, 0.17, 0.18), land: (t, e) => { noise(t, 0.09, Math.min(0.25, e.v * 0.02), 300, 0.8); },
  bounce: t => { tone(sfx, 'triangle', 190, 760, t, 0.32, 0.3); }, launch: t => { tone(sfx, 'triangle', 160, 900, t, 0.45, 0.28); noise(t, 0.4, 0.12, 700, 1, 2600); }, jack: t => { tone(sfx, 'square', 220, 520, t, 0.1, 0.07); tone(sfx, 'square', 330, 700, t + 0.09, 0.14, 0.07); },
  coin: () => { coinN = ac.currentTime - coinT < 4 ? coinN + 1 : 0; coinT = ac.currentTime; seq([83 + coinN * 2, 88 + coinN * 2], 0.08, 0.16); }, press: t => tone(sfx, 'triangle', 420, 620, t, 0.1, 0.24), release: t => tone(sfx, 'triangle', 520, 360, t, 0.1, 0.14),
  say: (t, e) => seq([[76, 79, 84], [84, 84], [74, 71], [79, 84, 88]][e.k].map(n => n - e.p * 5), 0.08, 0.17, 'triangle'), solve: () => seq([72, 76, 79, 84], 0.09, 0.2), checkpoint: () => seq([76, 83], 0.1, 0.16), dial: () => seq([79, 84], 0.08, 0.16), done: () => seq([72, 76, 79, 84, 88, 91], 0.12, 0.22), die: t => { tone(sfx, 'sine', 520, 130, t, 0.4, 0.22); noise(t, 0.35, 0.2, 600, 0.6, 200); }, spawn: () => seq([72, 79], 0.07, 0.12), ouch: t => tone(sfx, 'square', 300, 140, t, 0.2, 0.1),
  freeze: () => seq([91, 95, 98], 0.05, 0.1), melt: t => noise(t, 0.6, 0.25, 2600, 1, 500), puffup: t => tone(sfx, 'sine', 180, 420, t, 0.3, 0.25), sing: () => seq([76, 79, 74, 81], 0.14, 0.17, 'triangle'), hook: () => seq([88, 95], 0.06, 0.15), hug: t => { seq([84 + Math.floor(Math.random() * 3) * 2], 0, 0.12); tone(sfx, 'sine', 70, 48, t, 0.12, 0.3); tone(sfx, 'sine', 62, 44, t + 0.17, 0.14, 0.22); }, catapult: t => noise(t, 0.15, 0.3, 200, 0.7), thud: t => noise(t, 0.18, 0.4, 140, 0.7), poof: t => noise(t, 0.2, 0.2, 900, 0.7), tick: t => tone(sfx, 'triangle', 900, 700, t, 0.05, 0.12), ui: t => tone(sfx, 'sine', 620, 760, t, 0.08, 0.14),
};
root.Sound = { boot, st, foot, rush, air(n) { air = airs[n] ? n : null; nextAir = 0; airN = 0; }, set(k, v) { st[k] = v; apply(); }, song(n) { if (song !== n) { song = n; step = 0; next = 0; } }, fx(e) { if (ac && ac.state === 'running' && st.sound && play[e.t]) play[e.t](ac.currentTime, e); } };
})(window);
