/* Soft clay-like shapes. Everything that belongs together is merged into one vertex-coloured mesh. */
(function (root) {
'use strict';
const T = THREE, tmp = new T.Object3D(), v = new T.Vector3(), nm = new T.Matrix3(), ca = new T.Color(), cb = new T.Color(), tv = new T.Vector3();
const cache = {}, memo = (k, f) => cache[k] || (cache[k] = f());

const { tag, tune, G, LITE } = Stage, seg = (n, few) => LITE ? few : n; // corners on round things: normally, on phones
// Every solid thing uses this: a physically based material whose surface is chosen piece by piece.
const soft = (o, t) => tune(new T.MeshStandardMaterial(Object.assign({ roughness: 1, metalness: 1 }, o)), t);
const matMain = soft({ vertexColors: true }, { sway: true }), matLeaf = soft({ vertexColors: true, side: T.DoubleSide }, { sway: true, flip: true, key: 'leaf' });
const matHero = soft({ vertexColors: true }, { hero: true });
const paint = {}; // plain colours, shared
const color = (c, o) => { const k = c + JSON.stringify(o || ''); return paint[k] || (paint[k] = soft(Object.assign({ color: c }, o))); };
const glowing = (c, k, o) => { const m = new T.MeshBasicMaterial(Object.assign({ color: c }, o)); m.color.multiplyScalar(k || 1); return m; };

function rbox(w, h, d, r) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  return memo(`b${w.toFixed(2)},${h.toFixed(2)},${d.toFixed(2)},${r.toFixed(2)}`, () => {
    const g = new T.BoxGeometry(1, 1, 1, seg(5, 3), seg(5, 3), seg(5, 3)), p = g.attributes.position, n = g.attributes.normal;
    const f = (t, half) => { const a = Math.abs(t), s = Math.sign(t); return s * (a > 0.4 ? half : a > 0.2 ? half - r * 0.42 : half - r); };
    for (let i = 0; i < p.count; i++) {
      const x = f(p.getX(i), w / 2), y = f(p.getY(i), h / 2), z = f(p.getZ(i), d / 2);
      const ix = T.MathUtils.clamp(x, r - w / 2, w / 2 - r), iy = T.MathUtils.clamp(y, r - h / 2, h / 2 - r), iz = T.MathUtils.clamp(z, r - d / 2, d / 2 - r);
      v.set(x - ix, y - iy, z - iz); if (v.lengthSq() < 1e-12) v.set(n.getX(i), n.getY(i), n.getZ(i)); v.normalize();
      p.setXYZ(i, ix + v.x * r, iy + v.y * r, iz + v.z * r); n.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  });
}
// Rounded drum. Its top is at y = 0.
function drum(r, h, b, r2) {
  r2 = r2 || r; b = Math.min(b, h / 2, r, r2);
  return memo(`d${[r, h, b, r2].map(x => x.toFixed(2))}`, () => {
    const pts = [new T.Vector2(0.001, -h)], K = seg(4, 2);
    for (let i = 0; i <= K; i++) { const a = -Math.PI / 2 + i / K * Math.PI / 2; pts.push(new T.Vector2(r2 - b + Math.cos(a) * b, -h + b + Math.sin(a) * b)); }
    for (let i = 0; i <= K; i++) { const a = i / K * Math.PI / 2; pts.push(new T.Vector2(r - b + Math.cos(a) * b, -b + Math.sin(a) * b)); }
    pts.push(new T.Vector2(0.001, 0));
    return new T.LatheGeometry(pts, r > 3 ? 40 : seg(24, 16));
  });
}
const ball = (q) => memo('s' + (q || 0), () => new T.SphereGeometry(1, q === 2 ? seg(28, 20) : q === 1 ? seg(8, 6) : seg(16, 13), q === 2 ? seg(20, 14) : q === 1 ? seg(6, 4) : seg(12, 9)));
const dome = () => memo('dome', () => new T.SphereGeometry(1, seg(20, 14), seg(10, 6), 0, Math.PI * 2, 0, Math.PI / 2));
const cone = () => memo('cone', () => new T.ConeGeometry(1, 1, seg(16, 9)));
const cylg = () => memo('cyl', () => new T.CylinderGeometry(1, 1, 1, seg(16, 10)));
const ring = (t, arc) => memo('t' + t + (arc || ''), () => new T.TorusGeometry(1, t, seg(8, 6), seg(28, 20), arc || Math.PI * 2));
const cap = (r, l) => memo(`c${r},${l}`, () => new T.CapsuleGeometry(r, l, seg(5, 2), seg(12, 7)));
function flat(kind) {
  return memo('f' + kind, () => {
    const s = new T.Shape();
    if (kind === 'heart') { s.moveTo(0, -0.95); s.bezierCurveTo(-0.35, -0.6, -1, -0.2, -1, 0.35); s.bezierCurveTo(-1, 1, -0.2, 1.05, 0, 0.5); s.bezierCurveTo(0.2, 1.05, 1, 1, 1, 0.35); s.bezierCurveTo(1, -0.2, 0.35, -0.6, 0, -0.95); }
    else { for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.56 : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); }
    const g = new T.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: seg(3, 1), curveSegments: seg(10, 6) }); g.translate(0, 0, -0.12); return g;
  });
}

// Turned on a lathe: cups, jars, bottles, bells. pts: [radius, height] from the bottom up, smoothed.
const turn = (key, pts, n) => memo('l' + key, () => { const c = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], p[1], 0)), false, 'catmullrom', 0.35); return new T.LatheGeometry(c.getPoints(pts.length * seg(5, 3)).map(p => new T.Vector2(Math.max(0.001, p.x), p.y)), seg(n || 36, Math.min(n || 36, 20))); });
const tube = (key, pts, r, n) => memo('p' + key, () => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), n || 20, r, seg(8, 5)));
// A leaf with a fold down the middle, one unit long, lying along +z.
const leaf = () => memo('leaf', () => { const g = new T.BufferGeometry(), p = [], ix = []; for (let i = 0; i <= 4; i++) { const u = i / 4, w = Math.sin(Math.pow(u, 0.75) * Math.PI) * 0.36, y = Math.sin(u * 2.4) * 0.16; p.push(-w, y + w * 0.3, u, 0, y, u, w, y + w * 0.3, u); if (i) { const a = i * 3; ix.push(a - 3, a, a - 2, a - 2, a, a + 1, a - 2, a + 1, a - 1, a - 1, a + 1, a + 2); } } g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; });
// One tuft of grass, blades one unit high.
const blades = () => memo('blades', () => { const g = new T.BufferGeometry(), p = [], n = [], ix = []; for (let b = 0; b < 6; b++) { const a = b * 1.13, r = 0.03 + (b % 3) * 0.055, x = Math.cos(a * 2.1) * r, z = Math.sin(a * 2.1) * r, h = 0.62 + ((b * 37) % 10) / 26, c = Math.cos(a), s = Math.sin(a), w = 0.022, k = 0.05 + (b % 4) * 0.05, o = p.length / 3; [[-w, 0, 0], [w, 0, 0], [-w * 0.75, h * 0.55, k * 0.35], [w * 0.75, h * 0.55, k * 0.35], [0, h, k]].forEach(([i, y, j]) => { p.push(x + i * c - j * s, y, z + i * s + j * c); n.push(-s, 0.3, c); }); ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); } g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); const t = tag('leaf', { rough: 0.62 }), q = []; for (let i = 0; i < p.length / 3; i++) q.push(...t); g.setAttribute('mt', new T.Float32BufferAttribute(q, 4)); g.setIndex(ix); return g; });

class Batch {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.t = []; this.kind = 'clay'; }
  get f() { return this._f || (this._f = new Batch()); } // thin two-sided pieces: leaves and petals
  // What the following pieces are made of.
  of(kind) { this.kind = kind; return this; }
  // o: rx ry rz, s or sx sy sz, to: colour at the bottom for a gradient, m: surface, axis: grain, rough, glow, tex, from: [x, y, z] shades it as part of a round clump
  add(g, col, x, y, z, o) {
    o = o || {}; const s = o.s === undefined ? 1 : o.s;
    tmp.position.set(x || 0, y || 0, z || 0); tmp.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'YXZ'); tmp.scale.set(o.sx === undefined ? s : o.sx, o.sy === undefined ? s : o.sy, o.sz === undefined ? s : o.sz); tmp.updateMatrix();
    nm.getNormalMatrix(tmp.matrix); ca.set(col); if (o.to !== undefined) { cb.set(o.to); if (!g.boundingBox) g.computeBoundingBox(); }
    const P = g.attributes.position, N = g.attributes.normal, base = this.p.length / 3;
    const tg = tag(o.m || this.kind, o); const y0 = o.to !== undefined ? g.boundingBox.min.y : 0, yh = o.to !== undefined ? g.boundingBox.max.y - y0 : 1;
    for (let k = 0; k < P.count; k++) {
      v.fromBufferAttribute(P, k); const t = o.to !== undefined ? 1 - (v.y - y0) / yh : 0;
      v.applyMatrix4(tmp.matrix); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, k).applyMatrix3(nm).normalize(); if (o.from) { const q = this.p.length - 3; v.multiplyScalar(0.25).add(tv.set(this.p[q] - o.from[0], this.p[q + 1] - o.from[1], this.p[q + 2] - o.from[2]).normalize()).normalize(); } this.n.push(v.x, v.y, v.z); this.t.push(tg[0], tg[1], tg[2], tg[3]);
      this.c.push(ca.r + (cb.r - ca.r) * t, ca.g + (cb.g - ca.g) * t, ca.b + (cb.b - ca.b) * t);
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(base + g.index.getX(k)); else for (let k = 0; k < P.count; k++) this.i.push(base + k);
    return this;
  }
  mesh(mat, shadow) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setAttribute('mt', new T.Float32BufferAttribute(this.t, 4)); g.setIndex(this.i);
    const m = new T.Mesh(g, mat || matMain); m.castShadow = shadow !== false; m.receiveShadow = true; m.userData.own = true; if (this._f) m.add(this._f.mesh(matLeaf, shadow)); return m;
  }
}
let seed = 1; const rng = s => { seed = s; }, rand = (a, b) => { seed = (seed * 16807) % 2147483647; const r = seed / 2147483647; return a === undefined ? r : a + (b - a) * r; }, pick = a => a[Math.floor(rand() * a.length)];
root.Shapes = { soft, color, matMain, rbox, drum, ball, dome, cone, cylg, ring, cap, flat, Batch, rng, rand, pick, turn, tube, leaf, blades, matLeaf, matHero, glowing, G, tune };
})(window);
