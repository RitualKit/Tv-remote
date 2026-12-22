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
let nb; function noise(t, dur, vol, f, q, f2) { if (!nb) { nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; s.loop = true; b.type = 'bandpass'; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + dur); b.Q.value = q || 1; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b); b.connect(g); g.connect(sfx); s.start(t, Math.random() * 0.5); s.stop(t + dur); }
const bell = (n, t, v) => { tone(mus, 'sine', hz(n), hz(n), t, 1.5, v); tone(mus, 'sine', hz(n) * 3.01, hz(n) * 3.01, t, 0.35, v * 0.22); tone(mus, 'triangle', hz(n) * 2, hz(n) * 2, t, 0.5, v * 0.12); };
function tick() {
  if (!song || !ac || ac.state !== 'running') return; const s = songs[song], d = 60 / s.bpm / 2; if (next < ac.currentTime) next = ac.currentTime + 0.05;
  while (next < ac.currentTime + 0.2) {
    const bar = Math.floor(step / 8) % 4, c = s.ch[bar], i = step % 8, verse = Math.floor(step / 32) % 4;
    if (i === 0) tone(mus, 'triangle', hz(s.root + c[0] - 24), hz(s.root + c[0] - 24), next, d * 6, 0.32, 0.02); if (s.pluck && i === 4) tone(mus, 'triangle', hz(s.root + c[2] - 24), hz(s.root + c[2] - 24), next, d * 3, 0.2, 0.01);
    if (s.pluck ? i % 2 === 1 : i % 2 === 0) bell(s.root + c[[0, 1, 2, 1][i >> 1]] - 12, next, 0.1);
    const ch = s.tune[step % 32]; if (ch !== '.' && verse !== 3) { const k = +ch + (verse === 2 ? 2 : 0); bell(s.root + s.sc[k % 7] + 12 * Math.floor(k / 7) + (verse === 1 ? 12 : 0), next, 0.24 * s.v * (verse === 1 ? 0.8 : 1)); }
    step++; next += d;
  }
}
const seq = (ns, gap, v, type) => ns.forEach((n, i) => tone(sfx, type || 'sine', hz(n), hz(n), ac.currentTime + i * gap, 0.35, v || 0.2));
let coinN = 0, coinT = 0;
const play = {
  jump: (t, e) => tone(sfx, 'sine', e.p ? 260 : 340, e.p ? 480 : 640, t, 0.16, 0.2), jump2: (t, e) => tone(sfx, 'sine', e.p ? 380 : 480, e.p ? 760 : 980, t, 0.17, 0.18), land: (t, e) => { noise(t, 0.09, Math.min(0.25, e.v * 0.02), 300, 0.8); },
  bounce: t => { tone(sfx, 'triangle', 190, 760, t, 0.32, 0.3); }, launch: t => { tone(sfx, 'triangle', 160, 900, t, 0.45, 0.28); noise(t, 0.4, 0.12, 700, 1, 2600); }, jack: t => { tone(sfx, 'square', 220, 520, t, 0.1, 0.07); tone(sfx, 'square', 330, 700, t + 0.09, 0.14, 0.07); },
  coin: () => { coinN = ac.currentTime - coinT < 4 ? coinN + 1 : 0; coinT = ac.currentTime; seq([83 + coinN * 2, 88 + coinN * 2], 0.08, 0.16); }, press: t => tone(sfx, 'triangle', 420, 620, t, 0.1, 0.24), release: t => tone(sfx, 'triangle', 520, 360, t, 0.1, 0.14),
  say: (t, e) => seq([[76, 79, 84], [84, 84], [74, 71], [79, 84, 88]][e.k].map(n => n - e.p * 5), 0.08, 0.17, 'triangle'), solve: () => seq([72, 76, 79, 84], 0.09, 0.2), checkpoint: () => seq([76, 83], 0.1, 0.16), dial: () => seq([79, 84], 0.08, 0.16), done: () => seq([72, 76, 79, 84, 88, 91], 0.12, 0.22), die: t => { tone(sfx, 'sine', 520, 130, t, 0.4, 0.22); noise(t, 0.35, 0.2, 600, 0.6, 200); }, spawn: () => seq([72, 79], 0.07, 0.12), ouch: t => tone(sfx, 'square', 300, 140, t, 0.2, 0.1),
  freeze: () => seq([91, 95, 98], 0.05, 0.1), melt: t => noise(t, 0.6, 0.25, 2600, 1, 500), puffup: t => tone(sfx, 'sine', 180, 420, t, 0.3, 0.25), sing: () => seq([76, 79, 74, 81], 0.14, 0.17, 'triangle'), hook: () => seq([88, 95], 0.06, 0.15), hug: () => seq([84 + Math.floor(Math.random() * 3) * 2], 0, 0.12), catapult: t => noise(t, 0.15, 0.3, 200, 0.7), thud: t => noise(t, 0.18, 0.4, 140, 0.7), poof: t => noise(t, 0.2, 0.2, 900, 0.7), tick: t => tone(sfx, 'triangle', 900, 700, t, 0.05, 0.12), ui: t => tone(sfx, 'sine', 620, 760, t, 0.08, 0.14),
};
root.Sound = { boot, st, set(k, v) { st[k] = v; apply(); }, song(n) { if (song !== n) { song = n; step = 0; next = 0; } }, fx(e) { if (ac && ac.state === 'running' && st.sound && play[e.t]) play[e.t](ac.currentTime, e); } };
})(window);
