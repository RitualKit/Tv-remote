/* Soft clay-like shapes. Everything that belongs together is merged into one vertex-coloured mesh. */
(function (root) {
'use strict';
const T = THREE, tmp = new T.Object3D(), v = new T.Vector3(), nm = new T.Matrix3(), ca = new T.Color(), cb = new T.Color();
const cache = {}, memo = (k, f) => cache[k] || (cache[k] = f());

// Lambert with a soft light rim, which reads as felt and marzipan.
function soft(o) {
  const m = new T.MeshLambertMaterial(o);
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>',
      'float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.6); outgoingLight += diffuseColor.rgb * rim * 0.45;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'soft';
  return m;
}
const matMain = soft({ vertexColors: true });
const paint = {}; // plain colours, shared
const color = (c, o) => { const k = c + JSON.stringify(o || ''); return paint[k] || (paint[k] = soft(Object.assign({ color: c }, o))); };

function rbox(w, h, d, r) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  return memo(`b${w.toFixed(2)},${h.toFixed(2)},${d.toFixed(2)},${r.toFixed(2)}`, () => {
    const g = new T.BoxGeometry(1, 1, 1, 5, 5, 5), p = g.attributes.position, n = g.attributes.normal;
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
    const pts = [new T.Vector2(0.001, -h)], K = 4;
    for (let i = 0; i <= K; i++) { const a = -Math.PI / 2 + i / K * Math.PI / 2; pts.push(new T.Vector2(r2 - b + Math.cos(a) * b, -h + b + Math.sin(a) * b)); }
    for (let i = 0; i <= K; i++) { const a = i / K * Math.PI / 2; pts.push(new T.Vector2(r - b + Math.cos(a) * b, -b + Math.sin(a) * b)); }
    pts.push(new T.Vector2(0.001, 0));
    return new T.LatheGeometry(pts, r > 3 ? 40 : 24);
  });
}
const ball = (q) => memo('s' + (q || 0), () => new T.SphereGeometry(1, q === 2 ? 28 : q === 1 ? 8 : 16, q === 2 ? 20 : q === 1 ? 6 : 12));
const dome = () => memo('dome', () => new T.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2));
const cone = () => memo('cone', () => new T.ConeGeometry(1, 1, 16));
const cylg = () => memo('cyl', () => new T.CylinderGeometry(1, 1, 1, 16));
const ring = (t, arc) => memo('t' + t + (arc || ''), () => new T.TorusGeometry(1, t, 8, 28, arc || Math.PI * 2));
const cap = (r, l) => memo(`c${r},${l}`, () => new T.CapsuleGeometry(r, l, 5, 12));
function flat(kind) {
  return memo('f' + kind, () => {
    const s = new T.Shape();
    if (kind === 'heart') { s.moveTo(0, -0.95); s.bezierCurveTo(-0.35, -0.6, -1, -0.2, -1, 0.35); s.bezierCurveTo(-1, 1, -0.2, 1.05, 0, 0.5); s.bezierCurveTo(0.2, 1.05, 1, 1, 1, 0.35); s.bezierCurveTo(1, -0.2, 0.35, -0.6, 0, -0.95); }
    else { for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.56 : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); }
    const g = new T.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 3, curveSegments: 10 }); g.translate(0, 0, -0.12); return g;
  });
}

class Batch {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  // o: rx ry rz, s or sx sy sz, to: colour at the bottom for a gradient
  add(g, col, x, y, z, o) {
    o = o || {}; const s = o.s === undefined ? 1 : o.s;
    tmp.position.set(x || 0, y || 0, z || 0); tmp.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'YXZ'); tmp.scale.set(o.sx === undefined ? s : o.sx, o.sy === undefined ? s : o.sy, o.sz === undefined ? s : o.sz); tmp.updateMatrix();
    nm.getNormalMatrix(tmp.matrix); ca.set(col); if (o.to !== undefined) { cb.set(o.to); if (!g.boundingBox) g.computeBoundingBox(); }
    const P = g.attributes.position, N = g.attributes.normal, base = this.p.length / 3;
    const y0 = o.to !== undefined ? g.boundingBox.min.y : 0, yh = o.to !== undefined ? g.boundingBox.max.y - y0 : 1;
    for (let k = 0; k < P.count; k++) {
      v.fromBufferAttribute(P, k); const t = o.to !== undefined ? 1 - (v.y - y0) / yh : 0;
      v.applyMatrix4(tmp.matrix); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, k).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      this.c.push(ca.r + (cb.r - ca.r) * t, ca.g + (cb.g - ca.g) * t, ca.b + (cb.b - ca.b) * t);
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(base + g.index.getX(k)); else for (let k = 0; k < P.count; k++) this.i.push(base + k);
    return this;
  }
  mesh(mat, shadow) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    const m = new T.Mesh(g, mat || matMain); m.castShadow = shadow !== false; m.receiveShadow = true; m.userData.own = true; return m;
  }
}
let seed = 1; const rng = s => { seed = s; }, rand = (a, b) => { seed = (seed * 16807) % 2147483647; const r = seed / 2147483647; return a === undefined ? r : a + (b - a) * r; }, pick = a => a[Math.floor(rand() * a.length)];
root.Shapes = { soft, color, matMain, rbox, drum, ball, dome, cone, cylg, ring, cap, flat, Batch, rng, rand, pick };
})(window);
