/* Button & Bean: the simulation. No rendering in here, so it also runs in Node for the tests.
 *
 * Units are metres and seconds, fixed 60 Hz step. Levels run towards -z.
 * Players are upright cylinders. Colliders are described by their TOP surface (y) and thickness (h):
 *   box  : axis aligned box            cyl : upright cylinder
 *   beam : box that can yaw            tilt: rectangle whose surface can slope (seesaw, marble table)
 * oneWay colliders can only be landed on from above.
 */
(function (root) {
'use strict';
const DT = 1 / 60, G = 24, R = 0.35, FOOT = 0.22, H = 1.0, SPEED = 6, JUMP = 8.6, JUMP2 = 7.2, STEP = 0.32;
const COYOTE = 0.12, BUFFER = 0.13, MAXFALL = 24;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const approach = (v, t, d) => v < t ? Math.min(v + d, t) : Math.max(v - d, t);

/* ---------- maths that is bit for bit the same in every browser ----------
 * Two devices each run the whole simulation and only exchange button presses, so the results must match exactly.
 * + - * / and sqrt are exact by standard; Math.sin and friends are not. */
const PI = Math.PI, TAU2 = PI * 2;
function sin(x) { x -= TAU2 * Math.floor(x / TAU2 + 0.5); if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x; const q = x * x; return x * (1 + q * (-1 / 6 + q * (1 / 120 + q * (-1 / 5040 + q * (1 / 362880 + q * (-1 / 39916800 + q / 6227020800)))))); }
const cos = x => sin(x + PI / 2);
function atan(x) { let k = 1; for (let i = 0; i < 3; i++) { x = x / (1 + Math.sqrt(1 + x * x)); k *= 2; } const q = x * x; return k * x * (1 + q * (-1 / 3 + q * (1 / 5 + q * (-1 / 7 + q * (1 / 9 - q / 11))))); }
function atan2(y, x) { if (x > 0) return atan(y / x); if (x < 0) return atan(y / x) + (y >= 0 ? PI : -PI); return y > 0 ? PI / 2 : y < 0 ? -PI / 2 : 0; }
const hypot = (a, b, c) => Math.sqrt(a * a + b * b + (c === undefined ? 0 : c * c));

/* ---------- colliders ---------- */
function collider(o) {
  const c = Object.assign({ shape: 'box', x: 0, y: 0, z: 0, h: 1, hw: 1, hd: 1, r: 1, yaw: 0, sx: 0, sz: 0,
    on: true, oneWay: false, bounce: 0, conv: null, only: -1 }, o);
  savePrev(c);
  return c;
}
function savePrev(c) { c.px = c.x; c.py = c.y; c.pz = c.z; c.pyaw = c.yaw; c.psx = c.sx; c.psz = c.sz; }

// Height of the walkable top under a foot at (x,z), or null when the foot misses it.
function topAt(c, x, z, r, prev) {
  const cx = prev ? c.px : c.x, cy = prev ? c.py : c.y, cz = prev ? c.pz : c.z;
  let dx = x - cx, dz = z - cz;
  if (c.shape === 'cyl') return dx * dx + dz * dz <= (c.r + r) * (c.r + r) ? cy : null;
  if (c.shape === 'beam') {
    const a = prev ? c.pyaw : c.yaw, s = sin(a), k = cos(a), lx = dx * k - dz * s, lz = dx * s + dz * k;
    dx = lx; dz = lz;
  }
  const ex = Math.max(Math.abs(dx) - c.hw, 0), ez = Math.max(Math.abs(dz) - c.hd, 0);
  if (ex * ex + ez * ez > r * r) return null;
  if (c.shape === 'tilt') return cy + clamp(dx, -c.hw, c.hw) * (prev ? c.psx : c.sx) + clamp(dz, -c.hd, c.hd) * (prev ? c.psz : c.sz);
  return cy;
}
// Smallest sideways push that moves a circle out of a solid collider, or null.
function sidePush(c, x, z, r) {
  const dx = x - c.x, dz = z - c.z;
  if (c.shape === 'cyl') {
    const d = hypot(dx, dz), pen = c.r + r - d;
    if (pen <= 1e-6) return null;
    return d > 1e-6 ? { nx: dx / d, nz: dz / d, pen } : { nx: 0, nz: 1, pen };
  }
  const qx = clamp(dx, -c.hw, c.hw), qz = clamp(dz, -c.hd, c.hd), ox = dx - qx, oz = dz - qz, d2 = ox * ox + oz * oz;
  if (d2 >= r * r - 1e-9) return null;
  if (d2 > 1e-10) { const d = Math.sqrt(d2); return { nx: ox / d, nz: oz / d, pen: r - d }; }
  const px = c.hw - Math.abs(dx), pz = c.hd - Math.abs(dz);
  return px < pz ? { nx: dx < 0 ? -1 : 1, nz: 0, pen: px + r } : { nx: 0, nz: dz < 0 ? -1 : 1, pen: pz + r };
}

/* ---------- world ---------- */
class World {
  constructor(level) {
    this.level = level; this.t = 0; this.events = []; this.sig = {}; this.latched = {};
    this.cols = []; this.movers = []; this.crates = []; this.rails = []; this.plates = []; this.seesaws = [];
    this.tables = []; this.jacks = []; this.floes = []; this.icewalls = []; this.mallows = []; this.burners = [];
    this.dials = []; this.ghosts = []; this.sweepers = []; this.hooks = []; this.coins = []; this.checkpoints = [];
    this.hints = []; this.views = []; this.decor = []; this.exit = null; this.done = false; this.exitT = 0; this.hugT = 0; this.deaths = 0; this.got = 0; this.tangle = 0;
    this.gravity = G * (level.gravity || 1); this.tether = level.tether || 0; this.killY = level.killY; this.powers = level.powers || null;
    level.build(this.builder());
    this.players = [0, 1].map(i => this.makePlayer(i));
    this.players.forEach(p => this.place(p, 0));
  }
  makePlayer(i) {
    const p = { i, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: Math.PI, ground: null, coyote: 0, buf: 0, air: 1, stun: 0, dead: 0, cp: 0,
      jumping: false, touch: null, power: false, powerP: false, hug: false, hooked: null, zip: false, sang: 0, lit: false, beam: null,
      push: 0, pushing: false, puffing: false, wasGround: false, landedOn: null, launched: false, wait: 0, gvx: 0, gvy: 0, gvz: 0, mx: 0, mz: 0, jumpHeld: false, prevJump: false, prevPower: false };
    p.col = collider({ shape: 'cyl', r: 0.42, h: H, oneWay: true, player: p });
    p.ox = p.oy = p.oz = 0; p.oyaw = p.yaw;
    return p;
  }
  place(p, cp) {
    const c = this.checkpoints[cp];
    Object.assign(p, { x: c.x + (p.i ? 0.9 : -0.9), y: c.y + 0.02, z: c.z, vx: 0, vy: 0, vz: 0, ground: null, dead: 0, stun: 0, hooked: null, zip: false, yaw: Math.PI, air: 1, coyote: 0, buf: 0 });
    p.ox = p.x; p.oy = p.y; p.oz = p.z; p.oyaw = p.yaw;
    this.syncHead(p); savePrev(p.col);
  }
  syncHead(p) { p.col.x = p.x; p.col.y = p.y + H; p.col.z = p.z; p.col.on = !p.dead; }
  emit(t, o) { this.events.push(Object.assign({ t }, o)); }

  /* The small language the levels are written in. All y values are top surfaces. */
  builder() {
    const w = this, add = c => { w.cols.push(c); return c; };
    const B = {
      w,
      box: (x, z, wd, d, y, h, look, o) => add(collider(Object.assign({ x, z, hw: wd / 2, hd: d / 2, y, h, look }, o))),
      cyl: (x, z, r, y, h, look, o) => add(collider(Object.assign({ shape: 'cyl', x, z, r, y, h, look }, o))),
      disc: (x, z, r, y, look, o) => add(collider(Object.assign({ shape: 'cyl', x, z, r, y, h: 0.4, look, oneWay: true }, o))),
      beam: (x, z, wd, d, y, look, o) => add(collider(Object.assign({ shape: 'beam', x, z, hw: wd / 2, hd: d / 2, y, h: 0.5, look, oneWay: true }, o))),
      // signal: go a->b while the signals are on. loop: a<->b forever. dip: mostly down at b, briefly up at a. orbit: circle.
      mover: (c, m) => { const v = Object.assign({ c, mode: 'loop', speed: 3, period: 5, phase: 0, clock: 0, sleep: 0, sleepy: false, latch: false, a: [c.x, c.y, c.z], b: [c.x, c.y, c.z] }, m); c.mover = v; w.movers.push(v); w.moverPose(v, 0); savePrev(c); return v; },
      plate: (x, z, y, sig, o) => { const p = Object.assign({ x, y, z, r: 0.95, sig, down: false }, o); w.plates.push(p); return p; },
      crate: (x, z, size, y, o) => { const c = add(collider(Object.assign({ x, z, hw: size / 2, hd: size / 2, h: size, y: y + size, weight: 1, axis: 'xz', look: 'crate', vy: 0, effort: 0, moving: false, home: [x, y + size, z] }, o))); c.crate = true; c.push = [0, 0]; w.crates.push(c); return c; },
      rail: (c, axis, to) => { const r = { c, axis, a: c[axis], b: to, v: 0, idle: 9, f: 0 }; c.rail = r; w.rails.push(r); return r; },
      seesaw: (x, z, len, wd, y, o) => { const c = add(collider(Object.assign({ shape: 'tilt', x, z, hw: len / 2, hd: wd / 2, y, h: 0.3, look: 'seesaw', oneWay: true }, o))); const s = { c, w: 0, max: 0.24, a: 0 }; c.seesaw = s; w.seesaws.push(s); return s; },
      table: (x, z, half, y, o) => { const c = add(collider({ shape: 'tilt', x, z, hw: half, hd: half, y, h: 0.4, look: 'table', oneWay: true })); const t = Object.assign({ c, u: 0, v: 0, du: 0, dv: 0, br: 0.42, walls: [], hole: [0, 0], hr: 0.62, in: false, spin: 0 }, o); c.table = t; w.tables.push(t); return t; },
      jack: (x, z, y, sig, v, o) => { const c = add(collider(Object.assign({ shape: 'cyl', x, z, r: 1.15, y: y + 0.5, h: 0.5, look: 'jack' }, o))); const j = { c, sig, v, cool: 0, pop: 0 }; c.jack = j; w.jacks.push(j); return j; },
      floe: (x, z, r, y) => { const c = add(collider({ shape: 'cyl', x, z, r, y, h: 0.3, look: 'floe', oneWay: true, on: false })); const f = { c, t: 0 }; c.floe = f; w.floes.push(f); return f; },
      icewall: (x, z, wd, d, y, h) => { const c = add(collider({ x, z, hw: wd / 2, hd: d / 2, y, h, look: 'icewall' })); const f = { c, melt: 0, top: y, full: h }; c.icewall = f; w.icewalls.push(f); return f; },
      mallow: (x, z, r, base, lo, hi, o) => { const c = add(collider(Object.assign({ shape: 'cyl', x, z, r, y: base + lo, h: lo, look: 'mallow' }, o))); const m = { c, base, lo, hi, t: 0, puff: 0, ice: 0, hold: (o && o.hold) || 7, v: (o && o.v) || 16 }; c.mallow = m; w.mallows.push(m); return m; },
      burner: (x, z, wd, d, y) => { const b = { x, z, hw: wd / 2, hd: d / 2, y, cool: 0 }; w.burners.push(b); return b; },
      dial: (kind, x, y, z, sig, o) => { const d = Object.assign({ kind, x, y, z, sig, range: 3, hold: 4, charge: 0, t: 0 }, o); w.dials.push(d); return d; },
      ghost: (c) => { const g = { c, a: 0 }; c.ghost = g; c.on = false; w.ghosts.push(g); return c; },
      sweeper: (x, z, len, y, speed, o) => { const s = Object.assign({ x, y, z, len, speed, a: 0, th: 0.28, arms: 1, sleep: 0 }, o); w.sweepers.push(s); return s; },
      hook: (x, y, z) => w.hooks.push({ x, y, z, by: null, until: -1 }),
      coin: (x, y, z) => w.coins.push({ x, y, z, got: false, id: w.coins.length }),
      checkpoint: (x, z, y, wd, d) => w.checkpoints.push({ x, y, z, hw: (wd || 6) / 2, hd: (d || 3) / 2, lit: false }),
      // From z0 to z1 the camera looks from somewhere else. Only for drawing: nothing in here may use it.
      view: (z0, z1, kind, o) => w.views.push(Object.assign({ z0, z1, kind }, o)),
      hint: (x, z, r, a, b, o) => w.hints.push(Object.assign({ x, z, r, text: [a, b === undefined ? a : b] }, o)),
      exit: (x, y, z, o) => { w.exit = Object.assign({ x, y, z, r: 1.9, count: 0 }, o); },
      decor: (kind, x, y, z, o) => w.decor.push(Object.assign({ kind, x, y, z, s: 1, ry: 0 }, o)),
    };
    return B;
  }

  on(sigs) { return Array.isArray(sigs) ? sigs.every(s => this.sig[s]) : !!this.sig[sigs]; }

  /* ---------- one tick ---------- */
  step(inputs) {
    this.t += DT;
    for (const c of this.cols) savePrev(c);
    for (const p of this.players) { p.ox = p.x; p.oy = p.y; p.oz = p.z; p.oyaw = p.yaw; savePrev(p.col); }
    this.readInput(inputs);
    this.stepPowers();
    this.stepMachines();
    this.stepCrates();
    const [a, b] = this.players, order = a.ground === b.col ? [b, a] : [a, b];
    for (const p of order) { this.stepPlayer(p); this.syncHead(p); } // the carrier goes first, so a rider follows without lag
    this.separate();
    if (this.tether) this.stepTether();
    for (const p of this.players) this.syncHead(p);
    this.stepTriggers();
  }
  readInput(inputs) {
    this.players.forEach((p, i) => {
      const n = inputs[i] || {}, m = hypot(n.x || 0, n.z || 0), k = m > 1 ? 1 / m : 1;
      p.mx = (n.x || 0) * k; p.mz = (n.z || 0) * k;
      p.powerP = !!n.power && !p.prevPower; p.power = !!n.power && !p.dead; p.prevPower = !!n.power;
      p.buf = n.jump && !p.prevJump ? BUFFER : Math.max(0, p.buf - DT);
      p.jumpHeld = !!n.jump; p.prevJump = !!n.jump; p.hug = !!n.hug && !p.dead;
      if (p.dead) { p.mx = p.mz = 0; p.buf = 0; p.powerP = false; }
    });
  }

  /* ---------- powers ---------- */
  stepPowers() {
    const [a, b] = this.players, kind = this.powers;
    for (const p of this.players) { p.beam = null; p.lit = false; p.puffing = false; p.sang = Math.max(0, p.sang - DT); }
    if (kind === 'cocoa') { this.puff(a, 'cold'); this.puff(b, 'heat'); }
    if (kind === 'magnet') { this.magnet(a, 1); this.magnet(b, -1); }
    if (kind === 'moon') {
      a.lit = a.power;
      if (b.powerP && b.sang <= 0) {
        b.sang = 0.8; this.emit('sing', { p: 1, x: b.x, y: b.y, z: b.z });
        const near = (o, r) => hypot(o.x - b.x, o.z - b.z) < r;
        for (const m of this.movers) if (m.sleepy && near(m.c, 17)) m.sleep = 5.5;
        for (const s of this.sweepers) if (s.sleepy && near(s, 17)) s.sleep = 5.5;
        for (const d of this.dials) if (d.kind === 'song' && near(d, d.range + 1.5)) this.charge(d, 1);
      }
      if (a.lit) for (const d of this.dials) if (d.kind === 'light' && hypot(d.x - a.x, d.y - a.y - 0.5, d.z - a.z) < d.range) this.charge(d, DT / 0.5);
    }
    for (const d of this.dials) {
      if (d.t > 0) d.t -= DT; else d.charge = Math.max(0, d.charge - DT * 0.8);
      this.sig[d.sig] = d.t > 0;
    }
    // Floating light platforms are only solid inside Button's lantern light.
    for (const g of this.ghosts) {
      const want = a.lit && hypot(g.c.x - a.x, g.c.z - a.z) < this.lightR + 0.2;
      g.a = approach(g.a, want ? 1 : 0, DT * (want ? 7 : 2.2)); g.c.on = g.a > 0.3;
    }
  }
  get lightR() { return 9; }
  charge(d, v) {
    const was = d.t > 0; d.charge = Math.min(1, d.charge + v);
    if (d.charge >= 1) { d.t = d.hold; if (!was) this.emit('dial', { x: d.x, y: d.y, z: d.z, kind: d.kind }); }
  }
  inPuff(p, x, z, extra) {
    const dx = x - p.x, dz = z - p.z, d = hypot(dx, dz);
    if (d > 7.5 + extra) return false;
    if (d < 1.6 + extra) return true;
    return (dx * sin(p.yaw) + dz * cos(p.yaw)) / d > 0.6;
  }
  puff(p, kind) {
    if (!p.power) return;
    p.puffing = true;
    const near = c => { const x = clamp(p.x, c.x - (c.hw || 0), c.x + (c.hw || 0)), z = clamp(p.z, c.z - (c.hd || 0), c.z + (c.hd || 0)); return this.inPuff(p, x, z, 0.3); };
    if (kind === 'cold') {
      for (const f of this.floes) if (this.inPuff(p, f.c.x, f.c.z, 0.6)) { if (f.t <= 0) this.emit('freeze', { x: f.c.x, y: f.c.y, z: f.c.z }); f.t = 9; }
      for (const b of this.burners) if (near(b)) { if (b.cool <= 0) this.emit('freeze', { x: b.x, y: b.y, z: b.z }); b.cool = 7; }
      for (const m of this.mallows) if (m.puff > 0.8 && !m.ice && this.inPuff(p, m.c.x, m.c.z, 0.8)) { m.ice = 1; this.emit('freeze', { x: m.c.x, y: m.c.y, z: m.c.z }); }
    } else {
      for (const w of this.icewalls) if (w.melt < 1 && near(w.c)) { w.melt += DT / 1.1; if (w.melt >= 1) this.emit('melt', { x: w.c.x, y: w.c.y - w.c.h / 2, z: w.c.z }); }
      for (const m of this.mallows) if (this.inPuff(p, m.c.x, m.c.z, 0.8)) { if (m.t <= 0) this.emit('puffup', { x: m.c.x, y: m.c.y, z: m.c.z }); m.t = m.hold; if (!this.players[0].puffing) m.ice = 0; }
    }
    for (const d of this.dials) if (d.kind === kind && this.inPuff(p, d.x, d.z, 0.3)) this.charge(d, DT / 0.6);
  }
  magnet(p, sign) {
    if (!p.power) return;
    let best = null, score = 1e9;
    for (const r of this.rails) {
      const dx = r.c.x - p.x, dy = r.c.y - p.y, dz = r.c.z - p.z, d = hypot(dx, dy, dz);
      // Aim: whatever you face, and above all whatever your partner is riding.
      const face = (dx * sin(p.yaw) + dz * cos(p.yaw)) / (hypot(dx, dz) || 1), mate = this.players[1 - p.i].ground === r.c;
      const q = d * (1.5 - face) * (mate ? 0.05 : 1);
      if (d < 23 && q < score) { score = q; best = r; }
    }
    if (!best) return;
    p.beam = best;
    const at = best.axis === 'y' ? p.y + 0.5 : p[best.axis], me = best.c[best.axis] - (best.axis === 'y' ? best.c.h / 2 : 0), diff = at - me;
    // Nobody can drag the block they are standing on.
    if (p.ground !== best.c && Math.abs(diff) > 0.3) best.f += Math.sign(diff) * sign;
  }

  /* ---------- moving parts ---------- */
  moverPose(m, dt) {
    const c = m.c, [ax, ay, az] = m.a, [bx, by, bz] = m.b;
    if (m.mode === 'signal') {
      const L = hypot(bx - ax, by - ay, bz - az) || 1;
      let on = this.on(m.sig);
      if (m.latch) { if (on && !this.latched[m.key]) { this.latched[m.key] = true; this.emit('solve', { x: c.x, y: c.y, z: c.z }); } on = !!this.latched[m.key]; }
      if (m.rider) on = on && this.players && this.players.some(p => p.ground === c); // comes down for you, goes up with you
      m.clock = approach(m.clock, on ? 1 : 0, dt * m.speed / L);
      const k = m.clock; c.x = ax + (bx - ax) * k; c.y = ay + (by - ay) * k; c.z = az + (bz - az) * k;
      return;
    }
    if (m.sleep > 0) { m.sleep -= dt; return; }
    m.clock += dt;
    const u = (m.clock / m.period + m.phase) % 1;
    if (m.mode === 'orbit') { const a = u * Math.PI * 2; c.x = ax + cos(a) * m.radius; c.z = az + sin(a) * m.radius; c.y = ay; return; }
    if (m.mode === 'spin') { c.yaw = u * Math.PI * 2; return; }
    let k;
    if (m.mode === 'dip') { const s = x => x * x * (3 - 2 * x); k = u < 0.3 ? 0 : u < 0.42 ? s((u - 0.3) / 0.12) : u < 0.86 ? 1 : 1 - s((u - 0.86) / 0.14); }
    else { const tri = u < 0.5 ? u * 2 : 2 - u * 2, e = clamp((tri - 0.1) / 0.8, 0, 1); k = e * e * (3 - 2 * e); }
    c.x = ax + (bx - ax) * k; c.y = ay + (by - ay) * k; c.z = az + (bz - az) * k;
  }
  stepMachines() {
    for (const m of this.movers) this.moverPose(m, DT);
    for (const r of this.rails) {
      const c = r.c, dir = Math.sign(r.b - r.a);
      let want = 0;
      if (r.f) { want = clamp(r.f, -1, 1) * 6.5; r.idle = 0; } else { r.idle += DT; if (r.idle > 0.7) want = -dir * 3; }
      r.v = approach(r.v, want, DT * 22);
      const n = clamp(c[r.axis] + r.v * DT, Math.min(r.a, r.b), Math.max(r.a, r.b));
      if (n === c[r.axis]) r.v = 0;
      c[r.axis] = n; r.f = 0;
    }
    for (const f of this.floes) { f.t = Math.max(0, f.t - DT); f.c.on = f.t > 0; }
    for (const b of this.burners) b.cool = Math.max(0, b.cool - DT);
    for (const w of this.icewalls) if (w.melt >= 1) w.c.on = false; else { w.c.h = w.full * (1 - 0.35 * w.melt); w.c.y = w.top - w.full * 0.35 * w.melt; }
    for (const m of this.mallows) {
      if (!m.ice) m.t = Math.max(0, m.t - DT);
      m.puff = approach(m.puff, m.t > 0 || m.ice ? 1 : 0, DT * (m.t > 0 ? 2.6 : 1.1));
      m.c.h = m.lo + (m.hi - m.lo) * m.puff; m.c.y = m.base + m.c.h;
      m.c.bounce = m.puff > 0.5 && !m.ice ? m.v : 0;
    }
    for (const j of this.jacks) {
      j.cool = Math.max(0, j.cool - DT); j.pop = Math.max(0, j.pop - DT * 1.6);
      if (this.on(j.sig) && !j.cool) {
        j.cool = 1.4; j.pop = 1; this.emit('jack', { x: j.c.x, y: j.c.y, z: j.c.z });
        for (const p of this.players) if (p.ground === j.c || (p.ground && p.ground.player && p.ground.player.ground === j.c)) this.launch(p, j.v);
      }
    }
    for (const s of this.sweepers) { if (s.sleep > 0) { s.sleep -= DT; continue; } s.a += s.speed * DT; }
    for (const s of this.seesaws) {
      let tq = 0;
      for (const p of this.players) if (p.ground === s.c) tq += clamp((p.x - s.c.x) / s.c.hw, -1, 1);
      s.w += (-tq * 7 - s.a * (tq ? 0 : 6) - s.w * 5) * DT;
      s.a += s.w * DT;
      if (Math.abs(s.a) > s.max) { s.a = Math.sign(s.a) * s.max; s.w = 0; }
      s.c.sx = sin(s.a) / cos(s.a);
    }
    for (const t of this.tables) this.stepTable(t);
  }
  // Marble under glass: the players' weight tilts the table and the marble rolls downhill.
  stepTable(t) {
    let tx = 0, tz = 0;
    if (!t.in) for (const p of this.players) if (p.ground === t.c) { tx += clamp((p.x - t.c.x) / t.c.hw, -1, 1); tz += clamp((p.z - t.c.z) / t.c.hd, -1, 1); }
    t.c.sx = approach(t.c.sx, clamp(-tx * 0.09, -0.15, 0.15), DT * 0.45);
    t.c.sz = approach(t.c.sz, clamp(-tz * 0.09, -0.15, 0.15), DT * 0.45);
    if (t.in) return;
    const roll = this.gravity * 5 / 7;
    t.du += -t.c.sx * roll * DT; t.dv += -t.c.sz * roll * DT;
    const k = (1 - 0.7 * DT); t.du *= k; t.dv *= k;
    const n = Math.max(1, Math.ceil(hypot(t.du, t.dv) * DT / 0.1));
    for (let i = 0; i < n; i++) {
      t.u += t.du * DT / n; t.v += t.dv * DT / n;
      const lim = t.c.hw - 0.3 - t.br, hit = (nx, nz, pen) => {
        t.u += nx * pen; t.v += nz * pen; const vn = t.du * nx + t.dv * nz;
        if (vn < 0) { t.du -= 1.35 * vn * nx; t.dv -= 1.35 * vn * nz; if (vn < -1.2) this.emit('tick', { x: t.c.x + t.u, y: t.c.y, z: t.c.z + t.v }); }
      };
      if (t.u < -lim) hit(1, 0, -lim - t.u); if (t.u > lim) hit(-1, 0, t.u - lim);
      if (t.v < -lim) hit(0, 1, -lim - t.v); if (t.v > lim) hit(0, -1, t.v - lim);
      for (const [x, z, hw, hd] of t.walls) { const s = sidePush({ x, z, hw, hd }, t.u, t.v, t.br); if (s) hit(s.nx, s.nz, s.pen); }
    }
    if (hypot(t.u - t.hole[0], t.v - t.hole[1]) < t.hr) { t.in = true; t.u = t.hole[0]; t.v = t.hole[1]; t.du = t.dv = 0; this.sig[t.sig] = true; this.emit('solve', { x: t.c.x + t.u, y: t.c.y, z: t.c.z + t.v }); }
  }

  /* ---------- crates ---------- */
  crateHits(c, x, z) {
    for (const o of this.cols) {
      if (o === c || !o.on || o.oneWay || o.only >= 0) continue;
      if (o.y <= c.y - c.h + 0.02 || o.y - o.h >= c.y - 0.02) continue;
      const ow = o.shape === 'cyl' ? o.r : o.hw, od = o.shape === 'cyl' ? o.r : o.hd;
      if (Math.abs(x - o.x) < c.hw + ow - 1e-4 && Math.abs(z - o.z) < c.hd + od - 1e-4) return o;
    }
    return null;
  }
  crateBlockedByPlayer(c, x, z) {
    return this.players.some(p => !p.dead && p.ground !== c && p.y < c.y - 0.05 && p.y + H > c.y - c.h && !p.pushing &&
      (Math.abs(p.x - x) < c.hw + R - 0.02 && Math.abs(p.z - z) < c.hd + R - 0.02));
  }
  stepCrates() {
    for (const c of this.crates) {
      const push = [0, 0];
      for (const p of this.players) {
        p.pushing = false;
        const t = p.touch;
        if (!t || t.c !== c || p.dead || !p.ground || p.ground === c) continue;
        const ax = Math.abs(t.nx) > Math.abs(t.nz) ? 0 : 1, m = ax ? p.mz : p.mx, n = ax ? t.nz : t.nx;
        if (m * n < -0.35) { push[ax] -= Math.sign(n); p.pushing = true; }
      }
      c.effort = Math.max(Math.abs(push[0]), Math.abs(push[1]));
      c.moving = false;
      [['x', 0, 'hw'], ['z', 1, 'hd']].forEach(([k, i]) => {
        if (!c.axis.includes(k) || Math.abs(push[i]) < c.weight) return;
        const d = Math.sign(push[i]) * 2.7 * DT, nx = c.x + (k === 'x' ? d : 0), nz = c.z + (k === 'z' ? d : 0);
        if (this.crateHits(c, nx, nz) || this.crateBlockedByPlayer(c, nx, nz)) return;
        c.x = nx; c.z = nz; c.moving = true;
      });
      // gravity
      c.vy = Math.max(c.vy - this.gravity * DT, -MAXFALL);
      let y = c.y - c.h + c.vy * DT, best = -1e9, on = null;
      for (const o of this.cols) {
        if (o === c || !o.on || o.shape === 'tilt' || o.shape === 'beam') continue;
        const ow = o.shape === 'cyl' ? o.r : o.hw, od = o.shape === 'cyl' ? o.r : o.hd;
        if (Math.abs(c.x - o.x) >= c.hw + ow - 1e-4 || Math.abs(c.z - o.z) >= c.hd + od - 1e-4) continue;
        if (c.y - c.h >= Math.min(o.y, o.py) - 0.05 && y <= o.y && o.y > best) { best = o.y; on = o; }
      }
      if (on) { y = best; if (c.vy < -5) this.emit('thud', { x: c.x, y, z: c.z }); c.vy = 0; c.x += on.x - on.px; c.z += on.z - on.pz; }
      c.y = y + c.h;
      if (c.y < this.killY - 1) { [c.x, c.y, c.z] = c.home; c.vy = 0; savePrev(c); this.emit('poof', { x: c.x, y: c.y, z: c.z }); }
    }
    if (!this.crates.length) for (const p of this.players) p.pushing = false;
  }

  /* ---------- players ---------- */
  solidFor(c, p) { return c.on && !c.oneWay && (c.only < 0 || c.only !== p.i); }
  sides(p) {
    for (let it = 0; it < 4; it++) {
      let hit = false;
      for (const c of this.cols) {
        if (!this.solidFor(c, p) || p.y >= c.y - 0.001 || p.y + H <= c.y - c.h + 0.001) continue;
        const s = sidePush(c, p.x, p.z, R);
        if (!s) continue;
        // Low lips are climbed when walked into; a platform rising under your feet lifts you.
        const lip = c.y - p.y <= STEP && p.mx * s.nx + p.mz * s.nz < -0.1, lifted = c.y - p.y <= 0.2 && s.pen > R - FOOT;
        if ((lip || lifted) && p.vy <= 2.5 && (p.wasGround || p.vy <= 0) && !this.blockedAt(p, p.x - s.nx * 0.15, c.y, p.z - s.nz * 0.15)) { p.y = c.y; if (s.pen < R - FOOT + 0.02) { p.x -= s.nx * 0.15; p.z -= s.nz * 0.15; } if (p.vy < 0) p.vy = 0; continue; }
        p.x += s.nx * s.pen; p.z += s.nz * s.pen; hit = true;
        const vn = p.vx * s.nx + p.vz * s.nz;
        if (vn < 0) { p.vx -= vn * s.nx; p.vz -= vn * s.nz; }
        p.touch = { c, nx: s.nx, nz: s.nz };
      }
      if (!hit) return true;
    }
    return !this.blockedAt(p, p.x, p.y, p.z, 0.12);
  }
  blockedAt(p, x, y, z, slack) {
    for (const c of this.cols) {
      if (!this.solidFor(c, p) || y >= c.y - 0.001 || y + H <= c.y - c.h + 0.001) continue;
      const s = sidePush(c, x, z, R); if (s && s.pen > (slack || 0.01)) return true;
    }
    return false;
  }
  supports(p) { const o = this.players[1 - p.i]; return o.dead || p.dead || o.ground === p.col ? this.cols : this.cols.concat(o.col); }
  move(p, dx, dy, dz) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.12));
    let ok = true;
    for (let i = 0; i < n; i++) {
      p.x += dx / n; p.z += dz / n; ok = this.sides(p);
      const oy = p.y; p.y += dy / n;
      if (dy <= 0) {
        let best = -1e9, on = null;
        for (const c of this.supports(p)) {
          if (!c.on || (c.only >= 0 && c.only === p.i)) continue;
          const t = topAt(c, p.x, p.z, FOOT); if (t === null || t <= best) continue;
          const was = i === 0 ? topAt(c, p.x, p.z, FOOT + 0.3, true) : t;
          if (oy >= Math.min(t, was === null ? t : was) - 0.03 && p.y <= t) { best = t; on = c; }
        }
        if (on) { p.y = best; this.land(p, on); if (p.vy > 0) return ok; dy = 0; }
      } else {
        for (const c of this.cols) {
          if (!this.solidFor(c, p)) continue;
          const b = c.y - c.h;
          if (oy + H <= b + 0.03 && p.y + H > b && sidePush(c, p.x, p.z, R - 0.05)) { p.y = b - H; p.vy = Math.min(p.vy, 0); dy = 0; }
        }
      }
    }
    return ok;
  }
  land(p, c) {
    const v = -p.vy;
    if (c.bounce && v >= 0) { p.vy = c.bounce; p.ground = null; p.air = 1; p.jumping = false; p.coyote = 0; this.emit('bounce', { p: p.i, x: p.x, y: p.y, z: p.z }); return; }
    if (!p.ground && v > 3) this.emit('land', { p: p.i, x: p.x, y: p.y, z: p.z, v });
    if (c.seesaw && v > 7.5) {
      const s = c.seesaw, side = Math.sign(p.x - c.x), o = this.players[1 - p.i];
      if (Math.abs(p.x - c.x) > 1) {
        s.w = -side * 3;
        if (o.ground === c && Math.sign(o.x - c.x) === -side && Math.abs(o.x - c.x) > 1.2) { this.launch(o, clamp(v * 0.6 + 9.5, 14, 18)); this.emit('catapult', { x: o.x, y: o.y, z: o.z }); }
      }
    }
    p.ground = c; p.vy = 0; p.air = 1; p.jumping = false;
  }
  launch(p, v) { p.vy = v; p.ground = null; p.coyote = 0; p.jumping = false; p.air = 1; p.launched = true; p.buf = 0; this.emit('launch', { p: p.i, x: p.x, y: p.y, z: p.z }); }
  carry(p) {
    const c = p.ground; if (!c) return;
    if (!c.on) { p.ground = null; return; }
    let dx = c.x - c.px, dz = c.z - c.pz;
    const dyaw = c.yaw - c.pyaw; let a = atan2(sin(dyaw), cos(dyaw)) + (c.spin || 0) * DT;
    if (a) { const rx = p.x - c.px, rz = p.z - c.pz, s = sin(a), k = cos(a); dx += rx * k + rz * s - rx; dz += rz * k - rx * s - rz; p.yaw += a; }
    if (c.conv) { dx += c.conv[0] * DT; dz += c.conv[1] * DT; }
    p.gvx = dx / DT; p.gvz = dz / DT; p.gvy = (c.y - c.py) / DT;
    p.x += dx; p.z += dz;
    const t = topAt(c, p.x, p.z, FOOT + 0.05);
    if (t !== null && !c.bounce) p.y = t; // before sides(), or a rising lift would shove its own rider off
    this.sides(p);
  }
  stepPlayer(p) {
    if (p.dead) { p.dead -= DT; if (p.dead <= 0) this.comeBack(p); return; }
    p.gvx = p.gvz = p.gvy = 0; p.touch = null; p.stun = Math.max(0, p.stun - DT);
    if (this.tether && this.hookLogic(p)) return;
    this.carry(p);
    const was = p.ground; p.wasGround = !!was;
    p.coyote = was ? COYOTE : Math.max(0, p.coyote - DT);
    // steering
    const ctl = p.stun > 0 ? 0 : 1, sp = SPEED * (p.lit ? 0.88 : 1);
    if (ctl) {
      // In the air, extra speed from swings and moving platforms is kept for a while.
      const steer = (v, m) => approach(v, m * sp, DT * (was ? 58 : !m ? 15 : v * m > 0 && Math.abs(v) > Math.abs(m * sp) ? 7 : 30));
      p.vx = steer(p.vx, p.mx); p.vz = steer(p.vz, p.mz);
      if (hypot(p.mx, p.mz) > 0.12) { const t = atan2(p.mx, p.mz), d = atan2(sin(t - p.yaw), cos(t - p.yaw)); p.yaw += clamp(d, -14 * DT, 14 * DT); }
    }
    // jumping
    if (p.buf > 0 && ctl) {
      if (p.coyote > 0) {
        p.vy = JUMP + Math.max(0, p.gvy); p.vx += p.gvx; p.vz += p.gvz; p.ground = null; p.coyote = 0; p.buf = 0; p.jumping = true; p.air = 1; p.launched = false;
        this.emit('jump', { p: p.i, x: p.x, y: p.y, z: p.z });
      } else if (p.air > 0) {
        p.air--; p.vy = Math.max(p.vy, JUMP2); p.buf = 0; p.jumping = true;
        this.emit('jump2', { p: p.i, x: p.x, y: p.y, z: p.z });
      }
    }
    if (p.zip) { p.ground = null; }
    else {
      let g = this.gravity; if (p.jumping && !p.jumpHeld && p.vy > 2) g *= 2.1; else if (p.vy < 0) g *= 1.12;
      p.vy = Math.max(p.vy - g * DT, -MAXFALL);
    }
    // Standing still is a tiny step down, so land() can tell it from a real landing.
    const quiet = !!p.ground, oldY = p.y; p.ground = null; if (quiet) p.vy = -0.5;
    const ok = this.move(p, p.vx * DT, (quiet ? -0.02 : p.vy * DT), p.vz * DT);
    // stay glued to ground that drops away gently (ramps, lifts, seesaws)
    if (quiet && !p.ground && p.vy <= 0) {
      let best = -1e9, on = null;
      for (const c of this.supports(p)) { if (!c.on || c.bounce) continue; const t = topAt(c, p.x, p.z, FOOT); if (t !== null && t <= oldY + 0.05 && t >= oldY - 0.3 && t > best) { best = t; on = c; } }
      if (on) { p.y = best; p.ground = on; p.vy = 0; } else { p.vx += p.gvx; p.vz += p.gvz; p.vy = 0; }
    }
    if (!ok) this.kill(p, 'squish');
    // hot stove
    for (const b of this.burners) if (b.cool <= 0 && p.ground && Math.abs(p.x - b.x) < b.hw + 0.1 && Math.abs(p.z - b.z) < b.hd + 0.1 && Math.abs(p.y - b.y) < 0.2) {
      p.vy = 7; p.vz = 9; p.vx = 0; p.stun = 0.55; p.ground = null; p.jumping = false; p.air = 0; this.emit('ouch', { p: p.i, x: p.x, y: p.y, z: p.z });
    }
    // sweeping arms knock you over unless you jump them
    for (const s of this.sweepers) if (s.sleep <= 0 && p.stun <= 0 && p.y < s.y + s.th * 2 && p.y + H > s.y) for (let k = 0; k < s.arms; k++) {
      const a = s.a + k * Math.PI * 2 / s.arms, dx = p.x - s.x, dz = p.z - s.z, al = clamp(dx * cos(a) + dz * sin(a), 0, s.len), ex = dx - cos(a) * al, ez = dz - sin(a) * al;
      if (hypot(ex, ez) < R + s.th && al > 0.6) {
        const side = Math.sign(s.speed); p.vx = -sin(a) * side * 8; p.vz = cos(a) * side * 8; p.vy = 6; p.stun = 0.4; p.ground = null; p.jumping = false; this.emit('ouch', { p: p.i, x: p.x, y: p.y, z: p.z }); break;
      }
    }
    if (p.y < this.killY) this.kill(p, 'fall');
  }
  comeBack(p) {
    const o = this.players[1 - p.i], cp = Math.min(p.cp, o.cp), c = this.checkpoints[cp];
    if (this.tether && !o.dead && hypot(o.x - c.x, o.y - c.y, o.z - c.z) > this.tether - 2) {
      // Tied together: drop in on the partner as soon as they stand on something.
      if (!o.ground && (p.wait = (p.wait || 0) + DT) < 3) { p.dead = DT / 2; return; }
      p.wait = 0;
      if (o.ground) { this.place(p, cp); p.x = o.x; p.z = o.z; p.y = o.y + 1.6; p.ox = p.x; p.oy = p.y; p.oz = p.z; this.syncHead(p); savePrev(p.col); }
      else { this.kill(o, 'fall'); this.place(p, cp); }
    } else this.place(p, cp); // next to whoever is further back, so nobody gets stranded
    p.wait = 0; this.emit('spawn', { p: p.i, x: p.x, y: p.y, z: p.z });
  }
  separate() {
    const [a, b] = this.players; if (a.dead || b.dead || a.hooked || b.hooked) return;
    if (Math.abs(a.y - b.y) > H - 0.05) return;
    let dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz); const min = 0.62;
    if (d >= min) return;
    if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
    const k = Math.min((min - d) * 0.5, 0.05) / d;
    a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k;
    this.sides(a); this.sides(b);
  }
  kill(p, why) {
    if (p.dead) return;
    p.dead = 0.9; p.hooked = null; p.zip = false; p.ground = null; p.vx = p.vy = p.vz = 0; this.deaths++; p.col.on = false;
    this.emit('die', { p: p.i, x: p.x, y: p.y, z: p.z, why });
    const o = this.players[1 - p.i]; if (o.ground === p.col) o.ground = null;
  }

  /* ---------- ribbon ---------- */
  hookLogic(p) {
    const o = this.players[1 - p.i];
    if (p.hooked) {
      const h = p.hooked, k = 0.25;
      p.x += (h.x - p.x) * k; p.y += (h.y - 1.25 - p.y) * k; p.z += (h.z - p.z) * k; p.vx = p.vy = p.vz = 0; p.ground = null; p.air = 1; p.zip = false;
      if (hypot(p.mx, p.mz) > 0.2) p.yaw = atan2(p.mx, p.mz);
      if (p.powerP) { p.hooked = null; h.by = null; h.until = this.t + 0.6; p.vy = 3; p.powerP = false; return false; }
      if (p.buf > 0) { p.hooked = null; h.by = null; h.until = this.t + 0.6; p.vy = JUMP; p.vx = p.mx * SPEED; p.vz = p.mz * SPEED; p.buf = 0; p.jumping = true; p.air = 1; this.emit('jump', { p: p.i, x: p.x, y: p.y, z: p.z }); return false; }
      return true;
    }
    for (const h of this.hooks) if (h.by && h.by.hooked !== h) h.by = null;
    if (p.powerP) {
      let best = null, bd = 3.2;
      for (const h of this.hooks) { if (h.by || h.until > this.t) continue; const d = hypot(h.x - p.x, h.y - 0.8 - p.y, h.z - p.z); if (d < bd) { bd = d; best = h; } }
      if (best) { p.hooked = best; best.by = p; p.zip = false; this.emit('hook', { p: p.i, x: best.x, y: best.y, z: best.z }); return true; }
    }
    // hold to be reeled in to a partner who has something to hold on to
    const steady = !o.dead && (o.hooked || (o.ground && o.ground !== p.col));
    p.zip = false;
    if (p.power && steady && p.ground !== o.col) {
      const dx = o.x - p.x, dy = o.y + (o.hooked ? 0.2 : 1.3) - p.y, dz = o.z - p.z, flat = hypot(dx, dz), d = hypot(dx, dy, dz);
      if (flat > 1.3 || Math.abs(dy) > 1.6) {
        p.zip = true; p.ground = null; p.air = 1; p.jumping = false; const s = 10, k = 0.16;
        p.vx += (dx / d * s - p.vx) * k; p.vy += (dy / d * s - p.vy) * k; p.vz += (dz / d * s - p.vz) * k;
      }
    }
    return false;
  }
  stepTether() {
    const [a, b] = this.players; if (a.dead || b.dead) return;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = hypot(dx, dy, dz), over = d - this.tether;
    // Both dangling with the ribbon caught on a corner: nobody can climb out, so start again.
    this.tangle = over > 0.05 && !a.ground && !b.ground && !a.hooked && !b.hooked ? (this.tangle || 0) + DT : 0;
    if (this.tangle > 2) { this.kill(a, 'fall'); this.kill(b, 'fall'); this.tangle = 0; return; }
    if (over <= 0) return;
    const nx = dx / d, ny = dy / d, nz = dz / d, firm = p => p.hooked ? 2 : p.ground ? 1 : 0, fa = firm(a), fb = firm(b);
    const wa = fa > fb ? 0 : fa < fb ? 1 : 0.5, pull = (p, s, w) => {
      if (!w || p.hooked) return;
      const vn = (p.vx * nx + p.vy * ny + p.vz * nz) * s; // speed away from the partner
      if (vn < 0) { p.vx -= vn * s * nx; p.vy -= vn * s * ny; p.vz -= vn * s * nz; }
      const g = p.ground, k = Math.min(over * w, 0.35) * s;
      p.x += nx * k; p.z += nz * k; this.sides(p);
      if (!g) { p.y += ny * k; for (const c of this.cols) if (this.solidFor(c, p)) { const t = topAt(c, p.x, p.z, FOOT); if (t !== null && p.y < t && p.y > t - 0.4) p.y = t; } }
    };
    pull(a, 1, wa); pull(b, -1, 1 - wa);
  }

  /* ---------- buttons, coins, checkpoints, exit ---------- */
  stepTriggers() {
    const sums = {};
    for (const q of this.plates) {
      const was = q.down;
      q.down = this.players.some(p => p.ground && !p.dead && Math.abs(p.y - q.y) < 0.25 && hypot(p.x - q.x, p.z - q.z) < q.r) ||
        this.crates.some(c => Math.abs(c.y - c.h - q.y) < 0.2 && Math.abs(c.x - q.x) < c.hw && Math.abs(c.z - q.z) < c.hd);
      if (q.down !== was) this.emit(q.down ? 'press' : 'release', { x: q.x, y: q.y, z: q.z });
      sums[q.sig] = sums[q.sig] || q.down;
    }
    for (const k in sums) this.sig[k] = sums[k];
    for (const p of this.players) {
      if (p.dead) continue;
      for (const c of this.coins) if (!c.got && hypot(c.x - p.x, c.y - p.y - 0.5, c.z - p.z) < 1.05) { c.got = true; this.got++; this.emit('coin', { p: p.i, x: c.x, y: c.y, z: c.z, id: c.id }); }
      if (p.ground) this.checkpoints.forEach((c, i) => { if (i > p.cp && Math.abs(p.x - c.x) < c.hw && Math.abs(p.z - c.z) < c.hd && Math.abs(p.y - c.y) < 1.2) { p.cp = i; if (!c.lit) { c.lit = true; this.emit('checkpoint', { x: c.x, y: c.y, z: c.z }); } } });
    }
    const [a, b] = this.players, close = !a.dead && !b.dead && hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1.6;
    if (close && a.hug && b.hug) { if (!this.hugT) { a.yaw = atan2(b.x - a.x, b.z - a.z); b.yaw = a.yaw + Math.PI; } this.hugT += DT; if (Math.floor(this.hugT / 0.25) !== Math.floor((this.hugT - DT) / 0.25)) this.emit('hug', { x: (a.x + b.x) / 2, y: a.y + 1, z: (a.z + b.z) / 2 }); } else this.hugT = 0;
    const e = this.exit;
    if (e && !this.done) {
      const inn = p => !p.dead && p.ground && hypot(p.x - e.x, p.z - e.z) < e.r && Math.abs(p.y - e.y) < 1.3;
      e.count = this.players.filter(inn).length;
      this.exitT = e.count === 2 && (!e.hug || this.hugT > 0) ? this.exitT + DT : 0;
      if (this.exitT > (e.hug ? 1.2 : 0.5)) { this.done = true; this.emit('done', { x: e.x, y: e.y, z: e.z }); }
    }
  }
  /* Saving, restoring and comparing, for online play. References to other objects are kept as they are. */
  parts() { return this._parts || (this._parts = [this.cols, this.movers, this.rails, this.plates, this.seesaws, this.tables, this.jacks, this.floes, this.icewalls, this.mallows, this.burners, this.dials, this.ghosts, this.sweepers, this.hooks, this.coins, this.checkpoints, this.players, this.players.map(p => p.col), [this.exit]].flat()); }
  save() { return { o: this.parts().map(x => Object.assign({}, x)), sig: Object.assign({}, this.sig), latched: Object.assign({}, this.latched), w: [this.t, this.done, this.exitT, this.hugT, this.deaths, this.got, this.tangle] }; }
  load(s) {
    const P = this.parts(); for (let i = 0; i < P.length; i++) Object.assign(P[i], s.o[i]);
    this.sig = Object.assign({}, s.sig); this.latched = Object.assign({}, s.latched); [this.t, this.done, this.exitT, this.hugT, this.deaths, this.got, this.tangle] = s.w; this.events.length = 0;
  }
  hash() {
    let h = 2166136261; const n = new Float64Array(1), b = new Uint32Array(n.buffer), eat = v => { n[0] = v + 0; h = Math.imul(h ^ b[0], 16777619); h = Math.imul(h ^ b[1], 16777619); };
    for (const p of this.players) [p.x, p.y, p.z, p.vx, p.vy, p.vz, p.yaw, p.cp, p.dead].forEach(eat);
    for (const c of this.cols) { eat(c.x); eat(c.y); eat(c.z); eat(c.yaw); eat(c.on ? 1 : 0); } for (const t of this.tables) { eat(t.u); eat(t.v); } eat(this.t); eat(this.got);
    return h >>> 0;
  }
  // The little that has to survive a restart: checkpoints, coins, opened gates.
  progress() { return { cp: this.players.map(p => p.cp), got: this.coins.filter(c => c.got).map(c => c.id), on: Object.keys(this.latched).filter(k => this.latched[k]) }; }
  resume(k) {
    for (const id of k.got) if (this.coins[id] && !this.coins[id].got) { this.coins[id].got = true; this.got++; }
    const keys = this.movers.filter(m => m.latch).map(m => m.key); for (const key of k.on) if (keys.includes(key)) this.latched[key] = true;
    const cp = Math.min(this.checkpoints.length - 1, k.cp[0], k.cp[1]); this.checkpoints.forEach((c, i) => { if (i && i <= cp) c.lit = true; }); for (const p of this.players) { p.cp = cp; this.place(p, cp); }
  }
  // Way out of any muddle: both players back to the earlier of their two checkpoints, loose crates back home.
  regroup() {
    const cp = Math.min(this.players[0].cp, this.players[1].cp);
    for (const c of this.crates) { [c.x, c.y, c.z] = c.home; c.vy = 0; savePrev(c); }
    for (const p of this.players) { p.cp = cp; this.place(p, cp); this.emit('spawn', { p: p.i, x: p.x, y: p.y, z: p.z }); }
  }
}
const api = { World, DT, H, R, G, SPEED, topAt, sidePush, clamp, hyp: hypot, sin, cos, atan2 };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sim = api;
})(typeof window !== 'undefined' ? window : globalThis);
