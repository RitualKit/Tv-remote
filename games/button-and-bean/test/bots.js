/* Two scripted players that finish every level using only what a person has: stick, jump, power, hug.
 * Used by the headless tests and, inside the real page, by the browser test. */
(function (root) {
'use strict';
class Bot {
  constructor(w, i) { this.w = w; this.i = i; this.power = false; this.hug = false; this.note = ''; }
  get p() { return this.w.players[this.i]; }
  get o() { return this.w.players[1 - this.i]; }
  out(x, z, jump) { return { x: x || 0, z: z || 0, jump: !!jump, power: this.power, hug: this.hug }; }
  steer(x, z, jump) {
    const p = this.p, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), k = d > 0.9 ? 1 / d : d > 0.05 ? 1.1 / 0.99 * 1 : 0;
    // ease off by looking at the speed we already have
    const ax = dx * 2.2 - p.vx * 0.12, az = dz * 2.2 - p.vz * 0.12, m = Math.hypot(ax, az);
    return this.out(k ? ax / Math.max(1, m) : 0, k ? az / Math.max(1, m) : 0, jump);
  }
  *go(x, z, tol) { this.note = `go ${x},${z}`; while (Math.hypot(x - this.p.x, z - this.p.z) > (tol || 0.25) || !this.p.ground) yield this.steer(x, z); }
  *until(f, note) { this.note = 'until ' + (note || f); while (!f()) yield this.out(); }
  *stay(f, x, z, note) { this.note = 'stay until ' + (note || f); while (!f()) yield this.steer(x, z); }
  *rest(s) { this.note = 'rest'; for (let i = 0; i < s * 60; i++) yield this.out(); }
  // one jump (or a double jump) aimed at a point, or at something that moves
  *hop(x, z, double, first) {
    const at = typeof x === 'function' ? x : () => ({ x, z });
    this.note = `hop ${typeof x === 'function' ? 'moving' : x + ',' + z}`;
    let up = 0; yield this.steer(at().x, at().z, false);
    do { const t = at(); yield this.steer(t.x, t.z, true); up++; } while (up < 14 || (!this.p.ground && this.p.vy > 1.2));
    if (double) { yield this.steer(at().x, at().z, false); up = 0; do { const t = at(); yield this.steer(t.x, t.z, true); up++; } while (up < 12); }
    while (!this.p.ground) { const t = at(); yield this.steer(t.x, t.z, up++ < 60 && this.p.vy > 0); }
  }
  *hopWhen(f, x, z, dbl) { this.note = 'waiting to hop'; while (!f()) yield this.out(); yield* this.hop(x, z, dbl); }
  *face(x, z) { for (let i = 0; i < 10; i++) yield this.out(x * 0.2, z * 0.2); }
  *trampoline(x, z, tx, tz, y) {
    this.note = 'trampoline'; let n = 0; while (this.p.vy < 12) yield this.steer(x, z, n++ > 1 && n < 14);
    while (this.p.y < y) yield this.steer(x, z); while (!this.p.ground) yield this.steer(tx, tz);
  }
  *press() { this.power = true; yield this.out(); yield this.out(); this.power = false; yield this.out(); }
}
const near = (p, x, z, r) => Math.hypot(p.x - x, p.z - z) < r && !!p.ground;

const scripts = {
  meadow(w, A, B) {
    const river = function* (b, s) { yield* b.rest(s); yield* b.go(0, -6.2); yield* b.hop(-2, -9.6); yield* b.go(-1.6, -10.4); yield* b.hop(1.4, -12.8); yield* b.go(1, -13.6); yield* b.hop(-1, -16); yield* b.go(-1, -16.8); yield* b.hop(b.i ? 1 : -1, -20); };
    const tower = w.seesaws[0], lift1 = w.movers[1].c, lift2 = w.movers[2].c, bugs = w.movers.slice(3).map(m => m.c);
    const bugRide = function* (b) {
      const seat = b.i ? 0.7 : -0.7, on = (c, x, r) => () => Math.abs(c.x - x) < r;
      yield* b.go(-9 + seat, -82.3); yield* b.hopWhen(on(bugs[0], -9, 0.5), () => ({ x: bugs[0].x + seat, z: bugs[0].z }));
      yield* b.until(() => Math.abs(bugs[0].x - bugs[1].x) < 1.5 && bugs[0].x > -5); yield* b.hop(() => ({ x: bugs[1].x + seat, z: bugs[1].z }), 0, true);
      yield* b.until(() => Math.abs(bugs[1].x - bugs[2].x) < 1.5); yield* b.hop(() => ({ x: bugs[2].x + seat, z: bugs[2].z }), 0, true);
      yield* b.until(() => Math.abs(bugs[2].x) < 3.2); yield* b.hop(seat, -100, true); yield* b.go(seat, -106);
    };
    return [function* () {
      yield* river(A, 0); yield* A.go(-5, -25); yield* A.until(() => w.latched.gate && w.movers[0].clock === 1);
      yield* A.go(-1, -27); yield* A.go(-0.5, -33); yield* A.until(() => near(B.p, 0, -37.2, 0.5)); yield* A.go(0, -35.9);
      yield* A.hop(0, -37.2); yield* A.until(() => A.p.ground === B.p.col, 'on head'); yield* A.hop(0, -40, true);
      yield* A.go(0, -40.5); yield* A.until(() => near(B.p, 6, -37.4, 0.4)); yield* A.go(0, -42); yield* A.until(() => B.p.y > 3.1 && B.p.z < -39.5); yield* A.go(-0.6, -49.4);
      yield* A.until(() => near(B.p, 0.6, -49.4, 0.4)); A.note = 'push'; while (w.crates[0].z > -63.85) yield A.out(0, -1);
      yield* A.go(-3, -61.5); yield* A.go(-0.6, -61.8); yield* A.hop(-0.6, -63.6, true); yield* A.hop(-0.6, -66.6, true);
      yield* A.go(-0.6, -70.5); yield* A.go(-3.9, -71.6); yield* A.hop(-3.9, -74); yield* A.go(-3.9, -74);
      yield* A.until(() => A.p.vy > 8, 'catapult'); A.note = 'fly'; while (!A.p.ground) yield A.steer(A.p.y > 12.9 ? -9.5 : -5.8, -75, true);
      yield* A.go(-9.5, -76); yield* A.until(() => w.latched.lift2); yield* A.go(-10.3, -80); yield* A.until(() => B.p.y > 12.7); yield* bugRide(A);
    }, function* () {
      yield* river(B, 0.7); yield* B.go(5, -25); yield* B.until(() => w.latched.gate && w.movers[0].clock === 1);
      yield* B.go(1, -27); yield* B.go(0.5, -33); yield* B.go(0, -37.2, 0.1); yield* B.until(() => A.p.y > 3.1 && A.p.ground);
      yield* B.go(6, -34.5); yield* B.go(6, -37.4); yield* B.until(() => lift1.y > 3.15); yield* B.go(6, -40); yield* B.go(0.6, -45); yield* B.go(0.6, -49.4);
      yield* B.until(() => near(A.p, -0.6, -49.4, 0.4)); B.note = 'push'; while (w.crates[0].z > -63.85) yield B.out(0, -1);
      yield* B.go(3, -61.5); yield* B.until(() => A.p.y > 7); yield* B.go(0.6, -61.8); yield* B.hop(0.6, -63.6, true); yield* B.hop(0.6, -66.6, true);
      yield* B.go(5.2, -68); yield* B.hop(8, -68, true); yield* B.hop(8, -71, true); yield* B.hop(8, -74.2, true);
      yield* B.until(() => near(A.p, -3.9, -74, 0.4)); yield* B.go(7, -74); yield* B.hop(3.8, -74);
      yield* B.go(3.8, -77); yield* B.go(0, -83); yield* B.until(() => w.latched.lift2); 
      yield* B.go(-2.8, -84.5); yield* B.until(() => lift2.y < 7.4); yield* B.go(-5, -84.5); yield* B.until(() => lift2.y > 12.7); yield* B.go(-7.4, -82.6); yield* bugRide(B);
    }];
  },

  kitchen(w, A, B) {
    const F = w.floes.map(f => f.c), [m0, m1, m2] = w.mallows;
    const over = function* (b, off) { for (const f of F) { yield* b.hop(f.x + off, f.z + 0.2 * (b.i ? 1 : -1)); } yield* b.hop(b.i ? 1.5 : -1.5, -29.6); };
    const jumpArms = function* (b, x) { // cross the whisk plate, jumping whenever an arm is near
      b.note = 'whisk'; const s = w.sweepers[0];
      while (b.p.z > -103) {
        const p = b.p, dx = p.x - s.x, dz = p.z - s.z, a = Math.atan2(dz, dx), r = Math.hypot(dx, dz); let soon = 9;
        for (let k = 0; k < s.arms; k++) { const d = (((a - s.a - k * Math.PI * 2 / s.arms) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); soon = Math.min(soon, d / s.speed); }
        const tz = r > 7.6 && p.z > -95 ? -88 : -104; void tz;
        const inR = r < 7.2; const j = (inR && soon < 0.24) || (!p.ground && p.vy > 0);
        yield b.steer(x, -104, j);
      }
      yield* b.go(x, -104);
    };
    return [function* () {
      yield* A.go(-0.4, -5.8); A.power = true; yield* A.rest(0.3); yield* over(A, -0.5); A.power = false;
      yield* A.go(-1.5, -33); yield* A.until(() => !w.icewalls[0].c.on); yield* A.go(-0.8, -40); A.power = true; yield* A.rest(0.2);
      yield* A.go(-0.8, -54.3); A.power = false; yield* A.go(-3, -55); yield* A.until(() => B.p.y > 5 && B.p.ground); yield* A.until(() => m0.puff > 0.9);
      yield* A.go(-1.6, -55); yield* A.trampoline(0, -57.4, -1, -62.5, 5.3);
      yield* A.go(-0.7, -71.8); yield* A.face(0, -1); A.power = true; yield* A.until(() => m1.ice && m1.puff > 0.98); A.power = false;
      yield* A.hop(-0.7, -77.3, true); A.power = true; yield* A.go(-0.7, -77.3); A.note = 'freeze 2'; while (!m2.ice || m2.puff < 0.98) yield A.steer(-1.0, -78.0); A.power = false;
      yield* A.hop(-2, -83, true); yield* A.hop(-1.6, -87.6, true); yield* jumpArms(A, -1); yield* A.go(-1, -108); yield* A.go(-6, -111.5); yield* A.until(() => near(B.p, 6, -111.5, 0.5));
      A.power = true; yield* A.go(-6, -112.6); yield* A.until(() => w.latched.oven); A.power = false; yield* A.go(-1, -116); yield* A.until(() => w.movers[0].clock > 0.95); yield* A.go(-0.7, -126);
    }, function* () {
      yield* B.go(1, -5); yield* B.until(() => A.p.z < -11.5 && F[1].on); yield* B.go(0.4, -5.8); yield* over(B, 0.5);
      yield* B.go(1, -33); B.power = true; yield* B.until(() => !w.icewalls[0].c.on); B.power = false; yield* B.go(0.8, -40);
      yield* B.until(() => A.p.z < -43); yield* B.go(0.8, -54.3); yield* B.go(0.5, -54.8); B.power = true; yield* B.go(0.5, -55.1); yield* B.until(() => m0.puff > 0.9); B.power = false;
      yield* B.trampoline(0, -57.4, 1, -62.5, 5.3);
      yield* B.go(1.6, -61.0); yield* B.go(1.6, -60.6); B.note = 'warm for A'; B.power = true; while (B.p.yaw && !(A.p.y > 5 && A.p.ground)) yield B.steer(0.6, -60.35);
      B.power = false; yield* B.go(0.7, -71.8); yield* B.face(0, -1); B.power = true; yield* B.until(() => m1.ice); B.power = false; yield* B.until(() => A.p.z < -76 && A.p.ground); yield* B.hop(0.8, -77.2, true);
      B.note = 'warm 2'; B.power = true; while (!m2.ice) yield B.steer(0.6, -77.8); B.power = false; yield* B.until(() => A.p.z < -87 && A.p.ground); yield* B.hop(-1.2, -83, true); yield* B.hop(1, -87.6, true);
      yield* jumpArms(B, 1); yield* B.go(1, -108); yield* B.go(6, -111.5); B.power = true; yield* B.go(6, -112.6); yield* B.until(() => w.latched.oven); B.power = false; yield* B.go(1, -116); yield* B.until(() => w.movers[0].clock > 0.95); yield* B.go(0.7, -126);
    }];
  },

  toybox(w, A, B) {
    const [r1, r2] = w.rails, tr = w.movers.slice(0, 3).map(m => m.c), T = w.tables[0], J = w.jacks[0], S = w.sweepers[0];
    const belts = function* (b, x) {
      yield* b.go(x, -44.2); b.note = 'belts';
      while (b.p.z > -58.6) {
        const p = b.p, dx = p.x - S.x, dz = p.z - S.z, a = Math.atan2(dz, dx); let soon = 9;
        for (let k = 0; k < 2; k++) { const d = (((S.a + k * Math.PI - a) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); soon = Math.min(soon, d / 1.6); }
        yield b.steer(x, -59.6, (Math.hypot(dx, dz) < 4.2 && soon < 0.24) || (!p.ground && p.vy > 0));
      }
      yield* b.go(x, -59.6);
      const s = b.i ? 0.8 : -0.8, aligned = (c) => () => Math.abs(c.x) < 3, meet = (a, c) => () => { const d = a.x - c.x, v = (a.x - a.px) - (c.x - c.px); return Math.abs(d) < 2.4 && d * v < 0; };
      yield* b.go(s, -61.6); yield* b.hopWhen(aligned(tr[0]), () => ({ x: tr[0].x + s, z: tr[0].z }));
      yield* b.until(meet(tr[0], tr[1])); yield* b.hop(() => ({ x: tr[1].x + s, z: tr[1].z }), 0, true);
      yield* b.until(meet(tr[1], tr[2])); yield* b.hop(() => ({ x: tr[2].x + s, z: tr[2].z }), 0, true);
      yield* b.until(() => Math.abs(tr[2].x) < 3); yield* b.hop(s, -77.6, true);
    };
    const path = [[4.8, 4.4], [4.8, 0], [-4.8, 0], [-4.8, -4.2], [4.7, -4.7]]; let leg = 0;
    const tip = function* (b) {
      const side = b.i ? 1 : -1; yield* b.go(side * 7.2, -77.6); yield* b.hop(side * 7.2, -79.6); yield* b.hop(side * 4.6, -82, true); b.note = 'marble';
      while (!T.in) {
        const [tx, tz] = path[leg]; if (Math.hypot(T.u - tx, T.v - tz) < 0.9 && leg < path.length - 1) leg++;
        const ox = Math.max(-5.2, Math.min(5.2, (tx - T.u) * 2.4 - T.du * 2.6)), oz = Math.max(-5.2, Math.min(5.2, (tz - T.v) * 2.4 - T.dv * 2.6));
        yield b.steer(T.c.x + ox + side * 0.4, T.c.z + oz);
      }
    };
    return [function* () {
      yield* A.go(0, -5.9); yield* A.go(0, -8.2); yield* A.until(() => r1.c.z < -22.1); yield* A.hop(0, -25.4); yield* A.go(-1, -27);
      yield* A.until(() => B.p.ground === r1.c && Math.abs(B.p.z - r1.c.z) < 0.6 && r1.c.z > -8.3); A.power = true; yield* A.until(() => B.p.z < -24.5 && B.p.ground); A.power = false;
      yield* A.go(0, -34.8); yield* A.hop(0, -37.9, true); yield* A.until(() => r2.c.y > 5.9); yield* A.go(0, -40.8);
      yield* A.until(() => B.p.ground === r2.c); A.power = true; yield* A.until(() => B.p.y > 5.9 && B.p.z < -39.8); A.power = false; yield* belts(A, -1.6); yield* tip(A);
      yield* A.go(-7.6, -86.5, 0.6); yield* A.go(-7.6, -94.6); yield* A.go(-0.8, -94.8); yield* A.until(() => w.movers[3].clock > 0.95); yield* A.go(-0.8, -99); yield* A.go(-4, -105.2); yield* A.hop(-4, -108); yield* A.go(-4, -108, 0.12);
      yield* A.until(() => A.p.vy > 8); A.note = 'fly'; while (!A.p.ground) yield A.steer(-4, A.p.y > 13.5 ? -115 : -110, true);
      yield* A.go(0, -115.5); yield* A.until(() => near(B.p, -4, -108, 0.3)); yield* A.go(4.5, -116); yield* A.until(() => B.p.y > 13.3 && B.p.ground); yield* A.go(0.7, -122);
    }, function* () {
      yield* B.go(1.8, -5); yield* B.until(() => A.p.ground === r1.c && Math.abs(A.p.z + 8.2) < 0.5); B.power = true; yield* B.until(() => A.p.z < -24.5 && A.p.ground); B.power = false;
      yield* B.until(() => r1.c.z > -8.3); yield* B.go(0, -5.9); yield* B.go(0, -8.2); yield* B.until(() => r1.c.z < -22.1); yield* B.hop(0, -25.4); yield* B.go(3, -30); yield* B.go(3, -36.5);
      yield* B.until(() => A.p.ground === r2.c); B.power = true; yield* B.until(() => A.p.y > 5.9 && A.p.z < -39.8 && A.p.ground); B.power = false; yield* B.go(1.5, -34.8); yield* B.until(() => r2.c.y < 1.35); yield* B.go(0, -34.8); yield* B.hop(0, -37.9, true);
      yield* B.until(() => r2.c.y > 5.9); yield* B.go(0, -40.8); yield* B.rest(1.2); yield* belts(B, 1.6); yield* tip(B);
      yield* B.go(7.6, -86.5, 0.6); yield* B.go(7.6, -94.6); yield* B.go(0.8, -94.8); yield* B.until(() => w.movers[3].clock > 0.95); yield* B.go(0.8, -99); yield* B.until(() => near(A.p, -4, -108, 0.2)); yield* B.go(4.5, -103);
      yield* B.until(() => A.p.y > 13.3 && A.p.ground); yield* B.go(-1, -104); yield* B.until(() => J.cool === 0); yield* B.go(-4, -105.2); yield* B.hop(-4, -108); yield* B.go(-4, -108, 0.12);
      yield* B.until(() => B.p.vy > 8); B.note = 'fly'; while (!B.p.ground) yield B.steer(-4, B.p.y > 13.5 ? -115 : -110, true); yield* B.go(-0.7, -122);
    }];
  },

  forest(w, A, B) {
    const petals = w.ghosts.map(g => g.c), first = petals.slice(0, 5), lane = petals.slice(5, 9), drift = petals.slice(9), log = w.movers[0], turtles = w.movers.slice(1, 5), gate = w.movers[5], dm = w.movers.slice(6);
    const along = function* (b, off) { for (const c of first) yield* b.hop(c.x + off, c.z); yield* b.hop(off, -27); };
    const cross = function* (b, off) { yield* b.go(off, -38.4); yield* b.until(() => log.sleep > 3.2 || (log.sleep > 0 && b.i === 1)); yield* b.hop(off, -41.5); yield* b.go(off, -54); yield* b.hop(off, -57); };
    return [function* () {
      yield* A.go(-0.5, -5.9); A.power = true; yield* A.rest(0.4); yield* along(A, -0.6); A.power = false; yield* cross(A, -0.4);
      yield* A.go(-3.3, -63); yield* A.go(-3.3, -67.2); A.power = true; yield* A.until(() => turtles[0].sleep > 4.8 && turtles[0].c.y > -0.1);
      for (const t of turtles) yield* A.hop(-3.3, t.c.z); yield* A.hop(-3.3, -85.5); A.power = true; yield* A.go(-3.3, -84.4); yield* A.until(() => B.p.z < -84 && B.p.ground); A.power = false;
      yield* A.go(-5.6, -90.4); yield* A.until(() => near(B.p, -5.6, -92.4, 0.35)); yield* A.hop(-5.6, -92.4, false); yield* A.until(() => A.p.ground === B.p.col); yield* A.hop(-5.6, -94.6, true);
      A.power = true; yield* A.until(() => w.latched.bloom); A.power = false; yield* A.go(-3, -93); yield* A.go(-0.8, -96.5); yield* A.until(() => gate.clock > 0.95); yield* A.go(-0.8, -107.9);
      A.power = true; yield* A.until(() => near(B.p, 0.8, -107.9, 0.4) && dm[0].sleep > 4.5); yield* A.rest(0.1); for (const c of drift) yield* A.hop(c.x - 0.6, c.z, true); yield* A.hop(-0.7, -128.2, true); A.power = false; yield* A.go(-0.7, -136);
    }, function* () {
      yield* B.go(0.6, -5.4); yield* B.until(() => first[0].on); yield* along(B, 0.6);
      yield* B.go(0.4, -38.4); yield* B.until(() => { const a = log.c.yaw % Math.PI; return (a < 0.03 || a > Math.PI - 0.06) && near(A.p, -0.4, -38.4, 0.4); }); yield* B.press(); yield* cross(B, 0.4);
      yield* B.go(3.3, -63); yield* B.go(3.3, -67.2); yield* B.until(() => near(A.p, -3.3, -67.2, 0.3) && turtles[0].c.y > -0.02); yield* B.press(); yield* B.until(() => lane[0].on);
      for (const c of lane) yield* B.hop(3.3, c.z); yield* B.hop(3.3, -84.9); yield* B.go(-2, -88); yield* B.go(-5.6, -92.4, 0.12); yield* B.until(() => A.p.y > 3 && A.p.ground);
      yield* B.go(-2, -90); yield* B.go(5.4, -93); while (!w.latched.bloom) { yield* B.press(); yield* B.rest(1); } yield* B.go(0.8, -96.5); yield* B.until(() => gate.clock > 0.95); yield* B.go(0.8, -107.9);
      B.note = 'line up'; yield* B.until(() => near(A.p, -0.8, -107.9, 0.4) && Math.abs(dm[0].c.x) < 0.7); yield* B.press(); yield* B.until(() => drift[0].on); for (const c of drift) yield* B.hop(c.x + 0.6, c.z, true); yield* B.hop(0.7, -128.2, true); yield* B.go(0.7, -136);
    }];
  },

  sky(w, A, B) {
    const moons = w.movers.slice(0, 3).map(m => m.c), stairs = w.movers.slice(3).map(m => m.c), [h] = w.hooks, S = w.sweepers[0], planet = w.cols.find(c => c.look === 'planet');
    const early = function* (b, s, off) { yield* b.rest(s); yield* b.go(off, -5.2); yield* b.hop(-1.5 + off, -11.5, true); yield* b.hop(1.5 + off, -18.5, true); yield* b.hop(off, -25, true); };
    const comet = function* (b, off) {
      yield* b.go(off, -73.6); yield* b.hop(off, -79.2, true); b.note = 'planet';
      const best = () => moons.slice().sort((m, n) => n.z - m.z)[0], ready = () => Math.abs(best().x) < 1.6 && best().z > -92.4;
      for (;;) { // stand near the far rim, hop the comet, leave when a moon comes by
        const p = b.p, dx = p.x - S.x, dz = p.z - S.z, a = Math.atan2(dz, dx), d = (((a - S.a) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2), soon = d / S.speed;
        if (p.ground && p.z < -86 && ready() && soon > 0.6) break;
        yield b.steer(off, -87.2, (p.ground && soon < 0.3) || (!p.ground && p.vy > 3));
      }
      const m = best(); yield* b.hop(() => ({ x: m.x + off, z: m.z }), 0, true); b.note = 'moon'; yield* b.until(() => m.z < -99); yield* b.hop(off, -105.5, true);
    };
    return [function* () {
      yield* early(A, 0, -0.6); yield* A.go(0, -29.6); yield* A.until(() => near(B.p, 0, -32.2, 0.2)); yield* A.hop(0, -32.2); yield* A.until(() => A.p.ground === B.p.col); yield* A.hop(0, -35.4, true);
      yield* A.until(() => B.p.y > 5.8 && B.p.ground); yield* A.go(-0.5, -45.9); A.note = 'to star'; const start = A.hop(0, -54.5, true);
      let r; while (!(r = start.next()).done) { if (Math.hypot(A.p.x - h.x, A.p.y + 0.8 - h.y, A.p.z - h.z) < 2.8) break; yield r.value; }
      yield* A.press(); if (A.p.hooked !== h) throw new Error('missed the star'); yield* A.until(() => B.p.z < -62.6 && B.p.ground, 'B across');
      A.note = 'reel in'; A.power = true; yield A.out(0, -1); while (Math.hypot(A.p.x - B.p.x, A.p.z - B.p.z) > 1.6) yield A.out(0, -1); A.power = false; while (!A.p.ground) yield A.steer(-0.8, -66);
      yield* comet(A, -0.7); yield* A.go(-4, -110); yield* A.until(() => w.latched.stairs && w.movers[6].clock === 1); yield* A.go(-0.5, -112);
      for (const c of stairs) yield* A.hop(c.x - 0.6, c.z, true); yield* A.hop(-1.5, -137, true); yield* A.go(-0.6, -141); yield* A.until(() => near(B.p, 0.6, -141, 0.4)); A.hug = true; yield* A.until(() => w.done);
    }, function* () {
      yield* early(B, 0.5, 0.6); yield* B.go(0, -32.2, 0.1); yield* B.until(() => A.p.y > 5.8 && A.p.ground); B.note = 'reeled up'; B.power = true; while (B.p.y < 6 || B.p.z > -33.8) yield B.out(0, -1); B.power = false; while (!B.p.ground) yield B.steer(0.5, -35.5);
      yield* B.go(0.5, -46.1); yield* B.until(() => A.p.hooked); yield* B.go(0.2, -46.1); B.note = 'swing over';
      for (let i = 0; i < 16; i++) yield B.out(0, -1, true); B.power = true; while (Math.hypot(B.p.x - h.x, B.p.z - h.z) > 1.7) yield B.out(0, -1); B.power = false; yield B.out(0, -1); for (let i = 0; i < 20; i++) yield B.out(0, -1, true);
      while (!B.p.ground) yield B.steer(0.4, -67, B.p.vy > 0); yield* B.go(0.8, -63.1, 0.5); yield* B.until(() => A.p.z < -64 && A.p.ground); yield* B.go(0.8, -66); yield* comet(B, 0.7);
      yield* B.go(4, -110); yield* B.until(() => w.latched.stairs && w.movers[6].clock === 1); yield* B.go(0.5, -112);
      for (const c of stairs) yield* B.hop(c.x + 0.6, c.z, true); yield* B.hop(1.5, -137, true); yield* B.go(0.6, -141); yield* B.until(() => near(A.p, -0.6, -141, 0.4)); B.hug = true; yield* B.until(() => w.done);
    }];
  },
};
// Runs both scripts side by side and hands back one pair of inputs per tick.
function director(w, id) {
  const bots = [new Bot(w, 0), new Bot(w, 1)], runs = scripts[id](w, bots[0], bots[1]).map(f => f());
  return { bots, next: () => runs.map((r, i) => { const n = r.next(); return n.done ? bots[i].out() : n.value; }) };
}
const api = { director, scripts, Bot };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Bots = api;
})(typeof window !== 'undefined' ? window : globalThis);
