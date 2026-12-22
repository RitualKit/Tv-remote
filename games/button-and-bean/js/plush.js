/* The two plush heroes: Button the bunny (0) and Bean the frog (1). Origin at the feet, facing +z. */
(function (root) {
'use strict';
const T = THREE, { ball, ring, cap, Batch, soft, matHero } = Shapes;
const FUR = Stage.LITE ? 7 : 12, coat = soft({ vertexColors: true }, { fur: FUR }), one = new T.Matrix4();
const SKIN = [{ main: '#fff3e2', low: '#eccab6', belly: '#f8d2cd', dark: '#ff8fa8', scarf: '#d42a55', foot: '#eda3ae' }, { main: '#86d86c', low: '#4aa457', belly: '#e6edb0', dark: '#4fa96a', scarf: '#f0932b', foot: '#46a052' }];
class Plush {
  constructor(i) {
    this.i = i; const k = SKIN[i], g = this.root = new T.Group(), body = this.body = new T.Group(); g.add(body);
    this.shells = [];
    // u: furry pieces, drawn as a body with a dozen thin shells of hair around it. b: everything else.
    const mk = (f, parent, x, y, z) => { const b = new Batch(), u = new Batch(); u.of('fur'); f(b, u); const h = new T.Group(); if (b.p.length) h.add(b.mesh(matHero)); if (u.p.length) { const m = u.mesh(matHero), s = new T.InstancedMesh(m.geometry, coat, FUR); for (let k = 0; k < FUR; k++) s.setMatrixAt(k, one); s.frustumCulled = false; s.receiveShadow = true; this.shells.push(s); h.add(m, s); } h.position.set(x || 0, y || 0, z || 0); (parent || body).add(h); return h; };
    // torso, seam, tummy, scarf
    const torso = mk((b, u) => { u.add(ball(2), k.main, 0, 0.36, 0, { sx: 0.27, sy: 0.29, sz: 0.24, to: k.low }); u.add(ball(2), k.belly, 0, 0.34, 0.06, { sx: 0.2, sy: 0.22, sz: 0.2 }); b.of('knit'); b.add(ring(0.34), k.scarf, 0, 0.56, 0, { rx: Math.PI / 2 + 0.06, sx: 0.205, sy: 0.195, sz: 0.23, tex: 2.2 }); b.add(cap(0.055, 0.18), k.scarf, 0.13, 0.45, 0.215, { rz: 0.35, rx: -0.25, tex: 2.2 }); b.of('felt'); if (!i) u.add(ball(), '#ffffff', 0, 0.26, -0.24, { s: 0.095 }); });
    const head = this.head = new T.Group(); head.position.set(0, 0.6, 0.01); body.add(head);
    if (!i) {
      mk((b, u) => { u.add(ball(2), k.main, 0, 0.23, 0, { sx: 0.31, sy: 0.27, sz: 0.27, to: k.low }); u.add(ball(), '#fffaf4', 0, 0.14, 0.18, { sx: 0.13, sy: 0.09, sz: 0.1 }); b.add(ball(1), '#d9506f', 0, 0.195, 0.302, { sx: 0.035, sy: 0.025, sz: 0.02 }); }, head);
      this.ears = [-1, 1].map(s => { const e = new T.Group(); e.position.set(s * 0.13, 0.44, -0.02); head.add(e); mk((b, u) => { u.add(cap(0.075, 0.26), k.main, 0, 0.2, 0, { sz: 0.6 }); b.add(cap(0.045, 0.22), '#f0a0ae', 0, 0.2, 0.045, { sz: 0.6 }); }, e); const tip = new T.Group(); tip.position.set(0, 0.38, 0); e.add(tip); mk((b, u) => { u.add(cap(0.072, 0.1), k.main, 0, 0.04, 0, { sz: 0.6 }); b.add(cap(0.042, 0.08), '#f0a0ae', 0, 0.03, 0.045, { sz: 0.6 }); }, tip); return { e, tip, s }; });
    } else {
      mk((b, u) => { u.add(ball(2), k.main, 0, 0.2, 0, { sx: 0.34, sy: 0.24, sz: 0.27, to: k.low }); [-1, 1].forEach(s => u.add(ball(), k.main, s * 0.17, 0.4, 0.04, { s: 0.125 })); b.add(cap(0.022, 0.05), '#4fa96a', 0.03, 0.5, -0.1, { rz: -0.4 }); b.add(ball(1), '#a9ec8f', 0.1, 0.56, -0.1, { sx: 0.085, sy: 0.03, sz: 0.05, rz: 0.5 }); }, head);
      this.ears = [];
    }
    const ex = i ? 0.17 : 0.125, ey = i ? 0.415 : 0.255, ez = i ? 0.162 : 0.253;
    this.eyes = [-1, 1].map(s => mk((b, u) => { b.add(ball(), '#140c14', 0, 0, 0, { sx: 0.053, sy: 0.064, sz: 0.04, m: 'gloss', rough: 0.06 }); b.add(ball(1), '#ffffff', 0.017, 0.026, 0.034, { s: 0.015, m: 'glow', glow: 1.2 }); b.add(ball(1), '#ffffff', -0.016, -0.02, 0.036, { s: 0.008, m: 'glow', glow: 0.8 }); }, head, s * ex, ey, ez));
    mk((b, u) => { [-1, 1].forEach(s => b.add(ball(1), '#ff9bb0', s * (i ? 0.235 : 0.21), i ? 0.2 : 0.17, i ? 0.205 : 0.215, { sx: 0.045, sy: 0.03, sz: 0.02, ry: s * 0.8 })); b.add(ring(0.16, Math.PI), '#7a3f55', 0, i ? 0.235 : 0.155, i ? 0.293 : 0.297, { rz: Math.PI, s: i ? 0.055 : 0.036, sz: 0.04 }); }, head);
    this.arms = [-1, 1].map(s => { const a = new T.Group(); a.position.set(s * 0.22, 0.48, 0); body.add(a); mk((b, u) => { u.add(cap(0.065, 0.13), k.main, 0, -0.1, 0); u.add(ball(), k.foot, 0, -0.2, 0, { s: 0.078 }); }, a); return a; });
    this.legs = [-1, 1].map(s => { const a = new T.Group(); a.position.set(s * 0.12, 0.17, 0); g.add(a); mk((b, u) => { u.add(cap(0.08, 0.04), k.main, 0, -0.05, 0); u.add(ball(), k.foot, 0, -0.105, 0.05, { sx: 0.095, sy: 0.065, sz: 0.14 }); }, a); return a; });
    this.own = [torso, head]; // what you do not see of yourself when looking through your own eyes
    this.t = Math.random() * 9; this.sq = 0; this.sqv = 0; this.ear = 0; this.earv = 0; this.blink = 2; this.pvy = 0; this.armP = 0; this.gait = 0; this.speed = 0; this.off = 0;
  }
  squash(v) { this.sqv += v; }
  // s: vx vy vz yaw ground power hug push stun zip hooked dance
  pose(s, dt) {
    this.t += dt; const sp = Math.hypot(s.vx, s.vz); this.speed += (sp - this.speed) * Math.min(1, dt * 14);
    const run = s.ground ? Math.min(1, this.speed / 5) : 0; this.gait += dt * (4 + this.speed * 2.3) * (run > 0.05 ? 1 : 0); const w = Math.sin(this.gait), ease = Math.min(1, dt * 12);
    // springy squash and stretch
    this.sqv += (-this.sq * 260 - this.sqv * 17) * dt; this.sq += this.sqv * dt;
    const st = Math.max(-0.35, Math.min(0.35, this.sq + (s.ground ? 0 : Math.min(0.12, Math.abs(s.vy) * 0.012)))), breathe = s.ground && run < 0.1 ? Math.sin(this.t * 2.6) * 0.012 : 0;
    this.root.scale.set(1 - st * 0.55 - breathe, 1 + st + breathe, 1 - st * 0.55 - breathe);
    this.body.position.y = Math.abs(w) * 0.055 * run; const lean = s.push ? 0.42 : run * 0.16 + (s.zip ? 0.7 : 0);
    this.body.rotation.x += (lean - this.body.rotation.x) * ease; this.body.rotation.z = w * 0.06 * run + (s.dance ? Math.sin(this.t * 4) * 0.16 : 0);
    this.head.rotation.x += ((s.ground ? -lean * 0.6 : Math.max(-0.35, Math.min(0.35, -s.vy * 0.03))) - this.head.rotation.x) * ease; this.head.rotation.z = Math.sin(this.t * 1.3) * 0.03 - this.body.rotation.z * 0.6;
    this.legs.forEach((l, k) => { const q = k ? -1 : 1; l.rotation.x = s.ground ? w * q * 0.95 * run : s.hooked ? Math.sin(this.t * 3 + k) * 0.3 : (s.vy > 0 ? 0.5 * q : -0.5 + 0.2 * q); });
    const up = s.hooked || s.zip ? 3 : s.power ? (this.i ? 1.9 : 2.3) : s.hug ? 1.45 : s.push ? 1.45 : !s.ground ? (s.vy > 0 ? 2.3 : 2.7) : 0;
    this.armP += (up - this.armP) * Math.min(1, dt * 16);
    this.arms.forEach((a, k) => { const q = k ? 1 : -1, free = Math.max(0, 1 - this.armP); a.rotation.x = -this.armP + w * q * 0.9 * run * free + (s.stun ? Math.sin(this.t * 30) * 0.5 : 0); a.rotation.z = q * (0.25 + (s.ground ? 0 : 0.35) - (s.hug || s.push ? 0.5 : 0)) + (s.dance ? q * (0.6 + Math.sin(this.t * 8) * 0.4) : 0); });
    // floppy ears
    const want = -s.vy * 0.055 + run * 0.5; this.earv += ((want - this.ear) * 150 - this.earv * 11) * dt; this.ear += this.earv * dt; this.ear = Math.max(-1.1, Math.min(1.2, this.ear));
    for (const { e, tip, s: q } of this.ears) { e.rotation.set(-0.12 - this.ear * 0.75, 0, -q * (0.16 + Math.max(0, -this.ear) * 0.25)); tip.rotation.set(-0.15 - this.ear * 0.9, 0, -q * 0.25); }
    this.blink -= dt; if (this.blink < -0.13) this.blink = 1.5 + Math.random() * 3; const shut = this.blink < 0 || (s.hug && s.dance !== 2) || s.stun; for (const e of this.eyes) e.scale.y = shut ? 0.12 : 1;
  }
}
root.Plush = Plush;
})(window);
