/* Draws a World. Reads the simulation, never changes it. */
(function (root) {
'use strict';
const T = THREE, { rbox, drum, ball, dome, cone, cylg, ring, cap, flat, Batch, rng, rand, pick, soft, color } = Shapes, { themes, L, scenery } = Looks;
const TAU = Math.PI * 2, lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), V = (x, y, z) => new T.Vector3(x, y, z);

/* ---------- particles ---------- */
class Bits {
  constructor(geo, n, scene) { this.n = n; this.list = []; const m = new T.MeshBasicMaterial({ transparent: true, opacity: 0.95 }); this.mesh = new T.InstancedMesh(geo, m, n); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.setColorAt(0, new T.Color('#fff')); scene.add(this.mesh); this.o = new T.Object3D(); this.col = new T.Color(); }
  add(p) { if (this.list.length >= this.n) this.list.shift(); this.list.push(Object.assign({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, life: 1, t: 0, s: 0.1, spin: 0, drag: 1.5, c: '#fff' }, p)); }
  update(dt) {
    this.list = this.list.filter(p => (p.t += dt) < p.life); let i = 0;
    for (const p of this.list) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const u = p.t / p.life, s = p.s * Math.min(1, u * 8) * (1 - u * u); this.o.position.set(p.x, p.y, p.z); this.o.rotation.set(0, Math.sin(p.t * 3 + p.spin) * 0.7, p.spin * 0.3); this.o.scale.setScalar(Math.max(s, 0.0001)); this.o.updateMatrix(); this.mesh.setMatrixAt(i, this.o.matrix); this.mesh.setColorAt(i, this.col.set(p.c)); i++; }
    this.mesh.count = i; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

class View {
  constructor(canvas) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.NoToneMapping; r.setScissorTest(true);
    this.cams = [0, 1].map(() => ({ cam: new T.PerspectiveCamera(52, 1, 0.1, 400), pos: V(0, 5, 12), look: V(0, 1, 0), yaw: 0, pitch: 0, dist: 1, shake: 0, snap: true }));
    this.quality = 2; this.time = 0;
  }
  setQuality(q) { this.quality = q; this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, [1, 1.25, 2][q])); const on = q > 0; if (this.sun && this.sun.castShadow !== on) this.sun.castShadow = on; }
  dispose() { if (!this.scene) return; this.scene.traverse(o => { if (o.userData.own && o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.userData.mat) o.material.dispose(); }); if (this.sun) this.sun.dispose(); }

  load(world) {
    this.dispose(); const th = this.th = themes[world.level.theme], s = this.scene = new T.Scene(); this.w = world; this.name = world.level.theme;
    s.fog = new T.Fog(th.fog, th.near, th.far);
    s.add(new T.HemisphereLight(...th.hemi)); const sun = this.sun = new T.DirectionalLight(th.sun, th.sunI); sun.castShadow = this.quality > 0; sun.shadow.mapSize.set(1536, 1536); const sc = sun.shadow.camera; sc.left = sc.bottom = -17; sc.right = sc.top = 17; sc.near = 1; sc.far = 60; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; s.add(sun, sun.target);
    const zs = world.cols.map(c => c.z - (c.hd || c.r)), zEnd = this.zEnd = Math.min(...zs); rng(4242 + world.level.id.length * 77);
    this.buildSky(th); this.buildLiquid(th, zEnd);
    // static world, cut into slices so off-screen parts are skipped
    this.dyn = []; const cuts = {}, slice = z => { const k = Math.floor(z / 28); return cuts[k] || (cuts[k] = new Batch()); };
    for (const c of world.cols) { if (c.player) continue; if (this.isDynamic(c)) this.addDynamic(c, th); else (L[c.look] || L.block)(slice(c.z), c, th); }
    for (const c of world.checkpoints.slice(1)) this.addFlag(c, th);
    Object.values(cuts).forEach(b => s.add(b.mesh()));
    // scenery, same trick, no shadows
    const far = {}, proxy = { add(g, c, x, y, z, o) { const k = Math.floor(z / 34); (far[k] || (far[k] = new Batch())).add(g, c, x, y, z, o); return proxy; } }; scenery(proxy, this.name, zEnd);
    Object.values(far).forEach(b => { const m = b.mesh(null, false); m.receiveShadow = false; s.add(m); });
    this.addMachines(world, th);
    this.plush = [new Plush(0), new Plush(1)]; this.plush.forEach(p => s.add(p.root));
    this.blobs = [0, 1].map(() => { const m = new T.Mesh(new T.CircleGeometry(0.36, 24), new T.MeshBasicMaterial({ color: '#1a1030', transparent: true, opacity: 0.38, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 2; m.userData.own = m.userData.mat = true; s.add(m); return m; });
    this.dots = new Bits(ball(1), 420, s); this.hearts = new Bits(flat('heart'), 90, s); this.stars = new Bits(flat('star'), 90, s);
    this.addPowers(world, th); this.addAir(th, zEnd);
    this.cams.forEach(c => { c.snap = true; c.yaw = c.pitch = c.zoom = 0; c.board = null; });
  }
  isDynamic(c) { return !!(c.mover || c.crate || c.rail || c.seesaw || c.table || c.jack || c.floe || c.icewall || c.mallow || c.ghost || c.spin || c.only >= 0); }

  buildSky(th) {
    const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new T.Color(th.top) }, b: { value: new T.Color(th.mid) }, c: { value: new T.Color(th.low) } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec3 d; uniform vec3 a,b,c; void main(){ float h = normalize(d).y; vec3 k = h>0.0 ? mix(b,a,smoothstep(0.0,0.55,h)) : mix(b,c,smoothstep(0.0,-0.35,h)); k = mix(k,c,exp(-abs(h)*9.0)*0.75); gl_FragColor = vec4(k,1.0);\n#include <colorspace_fragment>\n}' });
    this.sky = new T.Mesh(new T.SphereGeometry(300, 32, 20), m); this.sky.userData.own = this.sky.userData.mat = true; this.sky.frustumCulled = false; this.scene.add(this.sky);
    const b = new Batch(), lum = this.name === 'forest' || this.name === 'sky'; this.skyBits = new T.Group();
    if (this.name === 'forest') { b.add(ball(2), '#fff6d8', 40, 92, -190, { s: 17 }); [[32, 96, 4], [47, 86, 3], [40, 101, 2.4]].forEach(([x, y, r]) => b.add(ball(1), '#f2e2b4', x, y, -175, { sx: r, sy: r, sz: 1 })); }
    else if (this.name !== 'sky') { b.add(ball(2), '#fffbe2', -60, 95, -200, { s: 15 }); for (let i = 0; i < 26; i++) { const x = rand(-190, 190), y = rand(30, 95), z = -rand(150, 230), q = rand(5, 12); for (let k = 0; k < 4; k++) b.add(ball(), '#ffffff', x + (k - 1.5) * q * 0.8, y + (k % 2) * q * 0.25, z, { sx: q, sy: q * 0.6, sz: q * 0.6 }); } }
    if (b.p.length) { const mm = b.mesh(new T.MeshBasicMaterial({ vertexColors: true, fog: false }), false); mm.userData.mat = true; mm.frustumCulled = false; this.skyBits.add(mm); }
    if (lum) { const p = []; for (let i = 0; i < 900; i++) { const a = rand(0, TAU), h = rand(0.04, 1), r = Math.sqrt(1 - h * h); p.push(Math.cos(a) * r * 270, h * 270, Math.sin(a) * r * 270); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); const st = new T.Points(g, new T.PointsMaterial({ color: '#fff6dc', size: 1.7, fog: false, transparent: true, opacity: 0.85 })); st.userData.own = st.userData.mat = true; st.frustumCulled = false; this.skyBits.add(st); }
    this.scene.add(this.skyBits);
  }
  buildLiquid(th, zEnd) {
    this.liquid = null; if (!th.liquid) return;
    const y = this.name === 'kitchen' ? -0.95 : this.name === 'forest' ? -2.1 : -1.15, g = new T.PlaneGeometry(260, 420, 1, 1); g.rotateX(-Math.PI / 2);
    const m = new T.MeshLambertMaterial({ color: '#ffffff' }), u = this.uTime = { value: 0 }; const [a, b] = th.liquid.map(c => new T.Color(c));
    m.onBeforeCompile = sh => { sh.uniforms.uT = u; sh.uniforms.cA = { value: a }; sh.uniforms.cB = { value: b }; sh.vertexShader = 'varying vec3 wp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n wp = (modelMatrix * vec4(position,1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 wp; uniform float uT; uniform vec3 cA,cB;\n' + sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec2 q = wp.xz*0.42; q += 0.55*vec2(sin(q.y*1.3+uT*0.7),cos(q.x*1.1-uT*0.6)); q += 0.3*vec2(sin(q.y*2.7-uT*0.9),cos(q.x*2.3+uT*0.8)); float f = abs(sin(q.x)*sin(q.y)); float foam = smoothstep(0.13,0.03,f); vec4 diffuseColor = vec4(mix(cA,cB,0.25*sin(q.x*0.7+q.y*0.4)+0.3+foam*0.6), 1.0);'); };
    const p = this.liquid = new T.Mesh(g, m); p.position.set(0, y, zEnd / 2); p.receiveShadow = true; p.userData.own = p.userData.mat = true; this.scene.add(p);
  }
  addAir(th, zEnd) { // fireflies, pollen, sugar dust, star dust
    const cols = { meadow: '#fff7d0', kitchen: '#ffffff', toybox: '#ffffff', forest: '#ffe98a', sky: '#fff0c0' }, n = this.name === 'forest' ? 420 : 260, p = []; for (let i = 0; i < n; i++) p.push(rand(-18, 18), rand(-1, 10), rand(zEnd - 10, 12));
    if (this.name === 'sky' || this.name === 'toybox' || this.name === 'meadow') for (let i = 1; i < p.length; i += 3) p[i] += rand(0, 14);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); this.air = new T.Points(g, new T.PointsMaterial({ color: cols[this.name], size: this.name === 'forest' ? 0.16 : 0.09, transparent: true, opacity: 0.8 })); this.air.userData.own = this.air.userData.mat = true; this.air.frustumCulled = false; this.scene.add(this.air);
    if (this.name === 'meadow') this.flies = Array.from({ length: 12 }, (_, i) => { const g2 = new T.Group(), w = [-1, 1].map(k => { const m = new T.Mesh(ball(1), color(pick(['#ff9ab0', '#ffd66b', '#c7a6f5', '#8fcdf0']))); m.scale.set(0.14, 0.02, 0.1); m.position.x = k * 0.12; const h = new T.Group(); h.add(m); g2.add(h); return h; }); g2.userData = { x: rand(-7, 7), z: rand(zEnd, 4), t: rand(0, 9), w }; this.scene.add(g2); return g2; }); else this.flies = [];
  }
  put(f, shadow, mat) { const b = new Batch(); f(b); const m = b.mesh(mat, shadow); this.scene.add(m); return m; }
  glow(col, o) { return new T.MeshBasicMaterial(Object.assign({ color: col, transparent: true, opacity: 0.6, depthWrite: false }, o)); }

  addDynamic(c, th) {
    const e = { c }; let m;
    if (c.look === 'jack') { m = new T.Group(); const base = new Batch(); toy(base); m.add(base.mesh()); function toy(b) { b.add(rbox(2, 0.5, 2, 0.12), '#ff9aa8', 0, -0.25, 0); b.add(rbox(1.7, 0.06, 1.7, 0.03), '#ffe48a', 0, -0.012, 0); b.add(flat('star'), '#8fcdf0', 0, 0, 0, { rx: -Math.PI / 2, s: 0.6, sz: 0.1 }); } const sp = new Batch(); for (let i = 0; i < 7; i++) sp.add(ring(0.14), i % 2 ? '#8fcdf0' : '#fff', 0, i / 7, 0, { rx: Math.PI / 2, sx: 0.55, sy: 0.55, sz: 0.35 }); sp.add(drum(0.85, 0.12, 0.05), '#ffd36b', 0, 1.06, 0); e.spring = sp.mesh(); m.add(e.spring); this.scene.add(m); }
    else if (c.look === 'seesaw') m = this.put(b => { b.add(rbox(c.hw * 2, 0.26, c.hd * 2, 0.12), '#ffb3c1', 0, -0.13, 0, { to: '#e88a9d' }); [-1, 1].forEach(s => { b.add(rbox(1.6, 0.05, c.hd * 2 - 0.4, 0.02), '#ffe48a', s * (c.hw - 1.05), -0.005, 0); b.add(cap(0.1, c.hd * 1.5), '#fff', s * (c.hw - 0.1), -0.05, 0, { rx: Math.PI / 2 }); }); }), this.put(b => { b.add(cone(), '#8fcdf0', c.x, c.y - 0.72, c.z, { sx: 1.1, sy: 1.15, sz: 1.1, to: '#5b98cf' }); });
    else if (c.look === 'table') m = this.addTable(c, e);
    else if (c.look === 'floe') m = this.put(b => { b.add(drum(c.r, 0.36, 0.12, c.r * 0.86), '#dff6ff', 0, 0, 0, { to: '#8fd0ee' }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; b.add(rbox(0.5, 0.06, 0.09, 0.02), '#ffffff', Math.cos(a) * c.r * 0.5, 0.01, Math.sin(a) * c.r * 0.5, { ry: -a }); } }), e.swirl = this.addSwirl(c);
    else if (c.look === 'icewall') m = this.put(b => { b.add(rbox(c.hw * 2, c.h, c.hd * 2, 0.35), '#d5f3ff', 0, -c.h / 2, 0, { to: '#8fccf2' }); for (let i = 0; i < 9; i++) b.add(ball(1), pick(PASTELS()), rand(-c.hw + 0.4, c.hw - 0.4), -rand(0.5, c.h - 0.5), c.hd - 0.05, { s: rand(0.12, 0.25) }); [-1.6, -0.5, 0.7, 1.7].forEach(x => b.add(cone(), '#ffffff', x, -0.5, c.hd, { rx: Math.PI, sx: 0.22, sz: 0.16, sy: rand(0.8, 1.6) })); }, true, this.clear(0.9));
    else if (c.look === 'mallow') { m = this.put(b => { b.add(drum(c.r, 1, 0.32), '#fffaf6', 0, 0, 0, { to: '#ffd9e0' }); [-1, 1].forEach(s => { b.add(ball(1), '#5b3a4a', s * 0.35, -0.42, c.r - 0.03, { sx: 0.08, sy: 0.11, sz: 0.04 }); b.add(ball(1), '#ff9fb2', s * 0.62, -0.58, c.r - 0.12, { sx: 0.13, sy: 0.08, sz: 0.05 }); }); b.add(ring(0.18, Math.PI), '#5b3a4a', 0, -0.52, c.r, { rz: Math.PI, s: 0.13 }); }); e.frost = this.put(b => { b.add(drum(c.r + 0.06, 1.02, 0.3), '#bfeaff', 0, 0.01, 0, { to: '#8fccf2' }); }, false, new T.MeshBasicMaterial({ color: '#9fdcff', transparent: true, opacity: 0.42, depthWrite: false })); }
    else if (c.look === 'archA' || c.look === 'archB') { const pal = c.look === 'archA' ? ['#ff8fb4', '#ffc4d8'] : ['#7fd98a', '#c9f5b8']; this.put(b => { b.add(ring(0.12, Math.PI), pal[0], c.x, c.y - 2.4, c.z, { sx: c.hw, sy: 2.3, sz: 2 }); [-1, 1].forEach(s => b.add(drum(0.3, 2.2, 0.1), pal[0], c.x + s * c.hw, c.y - 2.3, c.z)); for (let i = 0; i < 9; i++) { const a = i / 8 * Math.PI; b.add(ball(1), pal[1], c.x + Math.cos(a) * c.hw, c.y - 2.4 + Math.sin(a) * 2.3, c.z + 0.3, { s: 0.22 }); } b.add(flat('heart'), pal[1], c.x, c.y + 0.3, c.z, { s: 0.6 }); }); m = new T.Mesh(new T.PlaneGeometry(c.hw * 2 - 0.3, 4), this.glow(pal[1], { opacity: 0.28, side: T.DoubleSide })); m.userData.own = m.userData.mat = true; e.fixedY = c.y - 2.3; this.scene.add(m); }
    else if (c.ghost) { m = this.put(b => L[c.look](b, c, th), false, soft({ vertexColors: true, transparent: true, opacity: 1, emissive: '#ff9fe0', emissiveIntensity: 0.35 })); m.userData.mat = true; m.receiveShadow = false; }
    else m = this.put(b => (L[c.look] || L.crate)(b, c, th));
    if (c.look === 'turtle') { e.z = this.put(b => { [0, 1, 2].forEach(i => { const s = 0.16 + i * 0.07, x = i * 0.3, y = i * 0.4; b.add(rbox(s * 2, 0.07, 0.07, 0.03), '#fff', x, y + s, 0); b.add(rbox(s * 2, 0.07, 0.07, 0.03), '#fff', x, y - s, 0); b.add(rbox(s * 2.6, 0.07, 0.07, 0.03), '#fff', x, y, 0, { rz: 0.8 }); }); }, false); }
    if (c.crate) { e.need = this.put(b => { b.add(ball(), '#ff5f86', -0.3, 0, 0, { s: 0.2 }); b.add(ball(), '#6cc97a', 0.3, 0, 0, { s: 0.2 }); }, false); }
    if (c.rail) { const r = c.rail, len = Math.abs(r.b - r.a); this.put(b => { if (r.axis === 'y') [-1, 1].forEach(s => { b.add(drum(0.13, len + 2.2, 0.05), '#ffcf5f', c.x + s * (c.hw + 0.25), r.b + 0.6, c.z); b.add(ball(), '#ff8a5c', c.x + s * (c.hw + 0.25), r.b + 0.75, c.z, { s: 0.24 }); }); else [-1, 1].forEach(s => { b.add(rbox(0.22, 0.16, len + c.hd * 2, 0.06), '#ffcf5f', c.x + s * 1.1, c.y - c.h - 0.1, (r.a + r.b) / 2); for (let k = 0; k <= len; k += 2) if (s > 0) b.add(rbox(2.7, 0.1, 0.3, 0.04), '#c3aef2', c.x, c.y - c.h - 0.2, Math.min(r.a, r.b) + k); }); }); }
    e.m = m; this.dyn.push(e); return e;
    function PASTELS() { return Looks.PASTEL; }
  }
  clear(o) { return Object.assign(soft({ vertexColors: true, transparent: true, opacity: o }), { userData: {} }); }
  addSwirl(c) { const m = this.put(b => { b.add(ring(0.07), '#c98d63', 0, 0, 0, { rx: Math.PI / 2, s: c.r * 0.95, sz: 0.3 }); b.add(ring(0.1), '#dca67a', 0, 0, 0, { rx: Math.PI / 2, s: c.r * 0.5, sz: 0.3 }); }, false); m.position.set(c.x, -0.93, c.z); return m; }
  addTable(c, e) {
    const t = c.table, g = new T.Group(), b = new Batch(), h = c.hw; b.add(rbox(h * 2, 0.3, h * 2, 0.1), '#7fc4f0', 0, -1.2, 0, { to: '#5b98cf' });
    [[0, h - 0.15, h * 2, 0.3], [0, -h + 0.15, h * 2, 0.3], [h - 0.15, 0, 0.3, h * 2], [-h + 0.15, 0, 0.3, h * 2]].forEach(([x, z, w, d]) => b.add(rbox(w, 1.15, d, 0.1), '#ffd36b', x, -0.6, z));
    for (const [x, z, hw, hd] of t.walls) b.add(rbox(hw * 2, 0.5, hd * 2, 0.12), '#ff9aa8', x, -0.82, z); b.add(ring(0.2), '#fff', t.hole[0], -1.03, t.hole[1], { rx: Math.PI / 2, s: t.hr, sz: 0.6 }); b.add(drum(t.hr, 0.04, 0.02), '#7a5fb8', t.hole[0], -1.02, t.hole[1]); b.add(flat('heart'), '#ff6f91', t.hole[0], -1, t.hole[1], { rx: -Math.PI / 2, s: 0.3, sz: 0.2 }); g.add(b.mesh());
    const glass = new T.Mesh(rbox(h * 2 - 0.5, 0.08, h * 2 - 0.5, 0.03), this.glow('#ffffff', { opacity: 0.17 })); glass.position.y = -0.04; glass.userData.mat = true; g.add(glass);
    const mb = new Batch(); mb.add(ball(2), '#7a4fd0', 0, 0, 0, { s: t.br }); for (let i = 0; i < 3; i++) mb.add(ring(0.12), i ? '#ffe48a' : '#fff', 0, 0, 0, { rx: i, ry: i * 1.3, s: t.br * 0.93 }); e.marble = mb.mesh(); g.add(e.marble); this.put(k => k.add(drum(0.9, 1.05, 0.2, 1.6), '#c3aef2', c.x, c.y - 1.35, c.z)); this.scene.add(g); return g;
  }
  addFlag(c) { const g = new T.Group(), b = new Batch(); b.add(drum(0.06, 1.7, 0.03), '#fff7ea', 0, 1.7, 0); b.add(ball(1), '#ffcf5f', 0, 1.75, 0, { s: 0.11 }); b.add(drum(0.26, 0.12, 0.05), '#ffd9a8', 0, 0.1, 0); g.add(b.mesh()); const f = new T.Mesh(flat('heart'), soft({ color: '#cfc6d8' })); f.scale.set(0.3, 0.3, 0.3); f.userData.mat = true; f.castShadow = true; g.add(f); g.position.set(c.x - Math.min(c.hw - 0.4, 5.6), c.y, c.z); this.scene.add(g); (this.flags = this.flags && this.flags.w === this.w ? this.flags : Object.assign([], { w: this.w })).push({ c, f, up: 0 }); }

  addMachines(w, th) {
    if (!this.flags || this.flags.w !== w) this.flags = Object.assign([], { w });
    this.plates = w.plates.map(p => { this.put(b => { b.add(drum(p.r + 0.16, 0.1, 0.04), '#fff6ea', p.x, p.y + 0.055, p.z); }); const m = this.put(b => { b.add(drum(p.r, 0.22, 0.09), p.star ? '#ffe27a' : '#ff8ea1', 0, 0, 0, { to: p.star ? '#ffb95c' : '#e55f7e' }); b.add(flat(p.star ? 'star' : 'heart'), '#fff', 0, 0, 0, { rx: -Math.PI / 2, s: p.r * 0.48, sz: 0.14 }); }); return { p, m, k: 0 }; });
    this.coins = w.coins.map(c => { const m = this.put(b => { b.add(drum(0.34, 0.12, 0.05), '#ffd257', 0, 0.06, 0, { to: '#f29b3b' }); b.add(ring(0.12), '#ffeaa0', 0, 0.06, 0, { rx: Math.PI / 2, s: 0.29, sz: 0.3 }); b.add(ring(0.12), '#ffeaa0', 0, -0.06, 0, { rx: Math.PI / 2, s: 0.29, sz: 0.3 }); [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([i, j]) => b.add(drum(0.055, 0.16, 0.02), '#8a5030', i * 0.09, 0.08, j * 0.09)); }); return { c, m }; });
    this.sweeps = w.sweepers.map(s => { const m = this.put(b => { for (let k = 0; k < s.arms; k++) { const a = -k * TAU / s.arms, P = (r) => [Math.cos(a) * r, -Math.sin(a) * r]; const bar = (r0, r1, rad, c) => { const [x, z] = P((r0 + r1) / 2); b.add(cylg(), c, x, 0, z, { ry: a, rz: Math.PI / 2, order: 'YXZ', sx: rad, sz: rad, sy: r1 - r0 }); };
          if (s.look === 'whisk') { bar(0.5, s.len * 0.55, 0.13, '#ff9fb0'); for (let q = 0; q < 6; q++) { const [x, z] = P(s.len * 0.76); b.add(ring(0.06), '#e6edf5', x, 0, z, { ry: a, rx: q / 6 * Math.PI, order: 'YXZ', sx: s.len * 0.25, sy: 0.34, sz: 0.7 }); } }
          else if (s.look === 'baton') { for (let q = 0; q < 6; q++) bar(q * s.len / 6, (q + 1) * s.len / 6, 0.2, q % 2 ? '#fff' : '#ff6f91'); const [x, z] = P(s.len); b.add(ball(), '#ffd36b', x, 0, z, { s: 0.36 }); }
          else { for (let q = 0; q < 14; q++) { const [x, z] = P(0.8 + q / 13 * (s.len - 0.8)); b.add(ball(1), q === 13 ? '#fff6c8' : pick(['#ffe27a', '#ffc2dd', '#ffffff']), x, 0, z, { s: 0.14 + q / 13 * 0.24 }); } } }
        b.add(drum(0.55, 0.8, 0.2, 0.7), s.look === 'whisk' ? '#ff9fb0' : '#c3aef2', 0, 0.45, 0); }); return { s, m }; });
    this.hookM = w.hooks.map(h => { const m = this.put(b => { b.add(flat('star'), '#ffe27a', 0, 0, 0, { s: 0.75 }); b.add(ring(0.16), '#fff', 0, -0.85, 0, { s: 0.26 }); }); const halo = new T.Mesh(ring(0.02), this.glow('#fff3bd', { opacity: 0.5 })); halo.userData.mat = true; m.add(halo); m.position.set(h.x, h.y, h.z); return { h, m, halo }; });
    this.burn = w.burners.map(b0 => { const discs = [], g = new T.Group(); this.put(b => b.add(rbox(b0.hw * 2, 0.08, b0.hd * 2, 0.03), '#5b5470', b0.x, b0.y + 0.02, b0.z)); const mat = soft({ color: '#ff5a3c', emissive: '#ff3a10', emissiveIntensity: 1 }); for (let x = -b0.hw + 2.3; x < b0.hw - 1; x += 4.7) for (let z = -b0.hd + 2; z < b0.hd; z += 3.7) [1.5, 1, 0.5].forEach(r => { const m = new T.Mesh(ring(0.1), mat); m.scale.set(r, r, 0.7); m.rotation.x = Math.PI / 2; m.position.set(b0.x + x, b0.y + 0.07, b0.z + z); g.add(m); }); this.scene.add(g); return { b: b0, mat }; });
    this.dials = w.dials.map(d => { let m; const g = new T.Group(); g.position.set(d.x, d.y, d.z); const b = new Batch(), top = new Batch();
      if (d.kind === 'cold') { b.add(drum(1.2, 1.1, 0.25, 0.7), '#ffc56e', 0, 1.1, 0, { to: '#e09a4a' }); for (let q = 0; q < 3; q++) top.add(ball(), ['#ffb3d0', '#fff3e0', '#b9e8d0'][q], [-0.45, 0.45, 0][q], 0.35, [0.2, 0.2, -0.3][q], { s: 0.62 }); top.add(ball(), '#ff4f6d', 0, 1.1, 0, { s: 0.2 }); m = top.mesh(); m.position.y = 1.05; }
      else if (d.kind === 'heat') { b.add(drum(1.15, 1.2, 0.25, 0.95), '#ff6f7f', 0, 1.35, 0, { to: '#c43d5c' }); b.add(drum(1.4, 0.18, 0.06), '#5b5470', 0, 0.2, 0); [-1, 1].forEach(s => b.add(ring(0.2), '#ffd36b', s * 1.2, 0.95, 0, { s: 0.28 })); top.add(drum(1, 0.14, 0.05), '#7a4327', 0, 0, 0); [[0.3, 0.2], [-0.35, 0.1], [0, -0.4]].forEach(([x, z]) => top.add(ball(1), '#fff6ee', x, 0.02, z, { sx: 0.2, sy: 0.12, sz: 0.2 })); m = top.mesh(); m.position.y = 1.38; }
      else if (d.kind === 'light') { b.add(cap(0.09, 1), '#3f9a86', 0, 0.55, 0); [-1, 1].forEach(s => b.add(ball(1), '#5fc3a4', s * 0.4, 0.25, 0, { rz: s * 0.5, sx: 0.4, sy: 0.07, sz: 0.2 })); for (let q = 0; q < 7; q++) { const a = q / 7 * TAU; top.add(ball(), q % 2 ? '#fff2ff' : '#dcd0ff', Math.cos(a) * 0.36, 0.3, Math.sin(a) * 0.36, { ry: -a, rz: 0.95, sx: 0.42, sy: 0.1, sz: 0.26 }); } top.add(ball(), '#ffe98a', 0, 0.16, 0, { s: 0.24 }); m = top.mesh(); m.position.y = 1.1; }
      else { b.add(cap(0.09, 1.7), '#3f9a86', 0, 0.95, 0, { rz: 0.1 }); b.add(cap(0.06, 0.5), '#3f9a86', 0.12, 1.95, 0, { rz: 1.2 }); top.add(drum(0.35, 0.9, 0.2, 0.62), '#8fb4ff', 0, 0, 0, { to: '#c9a6ff' }); top.add(ball(1), '#ffe98a', 0, -0.95, 0, { s: 0.14 }); m = top.mesh(); m.position.set(0.42, 1.95, 0); }
      g.add(b.mesh(), m); const halo = new T.Mesh(ring(0.035), this.glow('#ffffff', { opacity: 0.8 })); halo.userData.mat = true; halo.rotation.x = Math.PI / 2; halo.position.y = 0.06; g.add(halo); this.scene.add(g); return { d, m, g, halo, y: m.position.y }; });
    const e = w.exit; this.exit = { g: new T.Group() }; this.exit.g.position.set(e.x, e.y, e.z); const pc = new Batch(); pc.add(flat('heart'), '#ff5f86', 0, 0, 0, { s: 0.7, to: '#c93a78' }); pc.add(ring(0.08), '#ffe27a', 0, 0, 0, { sx: 0.95, sy: 0.95 }); this.exit.heart = pc.mesh(); this.exit.heart.position.y = 3.1; this.exit.g.add(this.exit.heart);
    this.exit.rings = [0, 1, 2].map(i => { const m = new T.Mesh(ring(0.03), this.glow(['#ff9ab4', '#fff3bd', '#a5dd9b'][i], { opacity: 0.8 })); m.userData.mat = true; m.rotation.x = Math.PI / 2; m.scale.setScalar(e.r); this.exit.g.add(m); return m; }); this.scene.add(this.exit.g);
    this.belts = w.cols.filter(c => c.conv).map(c => { const n = Math.round(c.hw * 2 / 1.4), ms = []; for (let i = 0; i < n; i++) { const m = new T.Mesh(this.chev || (this.chev = (() => { const b = new Batch(); b.add(rbox(0.85, 0.03, 0.2, 0.01), '#fff', 0, 0, -0.27, { ry: -0.65 }); b.add(rbox(0.85, 0.03, 0.2, 0.01), '#fff', 0, 0, 0.27, { ry: 0.65 }); return b.mesh().geometry; })()), color('#9d94c4')); m.rotation.y = c.conv[0] < 0 ? Math.PI : 0; this.scene.add(m); ms.push(m); } return { c, ms }; });
  }
  addPowers(w) {
    const k = w.powers; this.fx = {};
    if (k === 'moon') { this.fx.lamp = this.put(b => { b.add(drum(0.13, 0.05, 0.02), '#ffcf5f', 0, 0.16, 0); b.add(drum(0.15, 0.05, 0.02), '#ffcf5f', 0, -0.12, 0); b.add(ring(0.12), '#ffcf5f', 0, 0.24, 0, { s: 0.08 }); b.add(ball(), '#fff3bd', 0, 0, 0, { s: 0.13 }); }, false, new T.MeshBasicMaterial({ vertexColors: true })); this.fx.light = new T.PointLight('#ffd890', 0, 15, 1.1); this.scene.add(this.fx.light); this.fx.pool = new T.Mesh(ring(0.008), this.glow('#ffe7a0', { opacity: 0.5 })); this.fx.pool.userData.mat = true; this.fx.pool.rotation.x = Math.PI / 2; this.scene.add(this.fx.pool); this.fx.song = [0, 1, 2].map(() => { const m = new T.Mesh(ring(0.012), this.glow('#9ff0c0')); m.userData.mat = true; m.rotation.x = Math.PI / 2; m.visible = false; this.scene.add(m); return m; }); this.fx.songT = 9; }
    if (k === 'magnet') this.fx.mag = [0, 1].map(i => this.put(b => { const c = i ? '#6cc97a' : '#ff5f86'; b.add(ring(0.3, Math.PI), c, 0, 0, 0, { s: 0.16, sz: 0.14 }); [-1, 1].forEach(s => { b.add(rbox(0.095, 0.14, 0.095, 0.02), c, s * 0.16, -0.06, 0); b.add(rbox(0.1, 0.07, 0.1, 0.02), '#fff', s * 0.16, -0.15, 0); }); }));
    if (k === 'ribbon') { const n = 24, g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array((n + 1) * 6), 3)); const ix = []; for (let i = 0; i < n; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix); const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#ff7fa8', side: T.DoubleSide })); m.frustumCulled = false; m.userData.own = m.userData.mat = true; this.scene.add(m); this.fx.ribbon = { m, n }; }
  }

  /* ---------- per frame ---------- */
  burst(kind, x, y, z, n, o) { o = o || {}; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, sp = (o.sp || 2) * (0.4 + Math.random() * 0.8); this[kind].add(Object.assign({ x, y, z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: (o.up || 1.5) * (0.4 + Math.random()), s: (o.s || 0.12) * (0.6 + Math.random() * 0.8), life: (o.life || 0.7) * (0.7 + Math.random() * 0.6), g: o.g === undefined ? 3 : o.g, spin: Math.random() * 6 }, o.c ? { c: Array.isArray(o.c) ? o.c[i % o.c.length] : o.c } : {})); } }
  events(list) {
    const dust = { meadow: ['#fff', '#e4f7c4'], kitchen: ['#fff', '#ffe1c4'], toybox: ['#fff', '#e5deff'], forest: ['#bfe8ff', '#8fd0c4'], sky: ['#fff', '#ffe0f2'] }[this.name], conf = Looks.PASTEL;
    for (const e of list) {
      const { x, y, z } = e, pl = e.p !== undefined && this.plush[e.p];
      if (e.t === 'jump') { this.burst('dots', x, y + 0.05, z, 7, { c: dust, sp: 1.8, up: 0.8, s: 0.11, life: 0.45 }); pl.squash(3.2); }
      if (e.t === 'jump2') { this.burst('dots', x, y, z, 10, { c: conf, sp: 2.2, up: 0.4, s: 0.1, life: 0.5 }); pl.squash(3.5); }
      if (e.t === 'land') { this.burst('dots', x, y + 0.05, z, Math.min(16, 4 + e.v), { c: dust, sp: 1.2 + e.v * 0.14, up: 0.7, s: 0.12, life: 0.5 }); pl.squash(-Math.min(6, e.v * 0.45)); }
      if (e.t === 'bounce' || e.t === 'launch') { this.burst('stars', x, y, z, 9, { c: conf, sp: 3, up: 3, s: 0.13, life: 0.8 }); pl.squash(6); }
      if (e.t === 'coin') this.burst('stars', x, y, z, 12, { c: ['#ffd257', '#fff3bd'], sp: 2.6, up: 3, s: 0.13, life: 0.7 });
      if (e.t === 'die') { const liquid = this.liquid && y < 0.5; this.burst('dots', x, liquid ? this.liquid.position.y + 0.1 : y + 0.5, z, 26, { c: liquid ? this.th.liquid.concat('#fff') : dust, sp: 3, up: 4.5, s: 0.2, life: 0.8, g: 9 }); this.cams[e.p].shake = 0.25; }
      if (e.t === 'spawn') { this.burst('stars', x, y + 0.6, z, 12, { c: conf, sp: 2, up: 2, s: 0.12 }); this.cams[e.p].snap = this.tethered() ? false : true; }
      if (e.t === 'ouch') { this.burst('stars', x, y + 0.6, z, 8, { c: '#ffd257', sp: 3, up: 2, s: 0.13 }); this.cams[e.p].shake = 0.2; }
      if (e.t === 'press') this.burst('dots', x, y + 0.2, z, 8, { c: ['#ffd0d8', '#fff'], sp: 2, up: 1, s: 0.08 });
      if (['solve', 'checkpoint', 'dial', 'catapult', 'done'].includes(e.t)) this.burst('stars', x, y + 0.6, z, e.t === 'done' ? 50 : 22, { c: conf, sp: 4, up: 5, s: 0.17, life: 1.3, g: 6 });
      if (e.t === 'freeze') this.burst('stars', x, y + 0.2, z, 12, { c: ['#dff6ff', '#9fdcf7'], sp: 2.4, up: 2, s: 0.13 });
      if (e.t === 'melt') this.burst('dots', x, y, z, 34, { c: ['#dff6ff', '#9fdcf7', '#fff'], sp: 3, up: 3, s: 0.3, g: 9, life: 0.9 });
      if (e.t === 'puffup') this.burst('dots', x, y, z, 12, { c: '#fff6ee', sp: 2.6, up: 1.5, s: 0.18 });
      if (e.t === 'jack') this.burst('stars', x, y + 0.4, z, 14, { c: conf, sp: 3, up: 4, s: 0.14 });
      if (e.t === 'hook') this.burst('stars', x, y, z, 14, { c: '#ffe27a', sp: 3, up: 2, s: 0.13 });
      if (e.t === 'hug' || e.t === 'done') this.burst('hearts', x, y, z, e.t === 'done' ? 16 : 4, { c: ['#ff5f86', '#ff9ab4', '#ffc4d4'], sp: 1.1, up: 1.6, s: 0.17, life: 1.4, g: -0.6 });
      if (e.t === 'sing') { this.fx.songT = 0; this.fx.songAt = [x, y + 0.1, z]; this.burst('stars', x, y + 1.1, z, 6, { c: ['#9ff0c0', '#fff'], sp: 1.6, up: 2, s: 0.11, g: -0.5, life: 1.1 }); }
      if (e.t === 'thud' || e.t === 'poof') this.burst('dots', x, y, z, 14, { c: dust, sp: 3, up: 1, s: 0.18 });
    }
  }
  tethered() { return !!this.w.tether; }

  sync(al, dt, extra) {
    const w = this.w, t = this.time += dt; if (this.uTime) this.uTime.value = t;
    for (const e of this.dyn) {
      const c = e.c, m = e.m, x = lerp(c.px, c.x, al), y = lerp(c.py, c.y, al), z = lerp(c.pz, c.z, al); m.position.set(x, e.fixedY || y, z);
      if (c.shape === 'beam') { let d = c.yaw - c.pyaw; if (d < -3) d += TAU; m.rotation.y = c.pyaw + d * al; }
      if (c.spin) m.rotation.y += c.spin * dt;
      if (c.shape === 'tilt') { m.rotation.z = Math.atan(lerp(c.psx, c.sx, al)); m.rotation.x = -Math.atan(lerp(c.psz, c.sz, al)); }
      if (c.table) { const q = c.table, b = e.marble; b.position.set(q.u, q.in ? -1.25 : -1.05 + q.br, q.v); b.rotation.x += q.dv * dt / q.br; b.rotation.z -= q.du * dt / q.br; }
      if (c.jack) { const k = c.jack.pop, h = k > 0 ? Math.sin(Math.min(1, (1 - k) * 7) * Math.PI / 2) * (k > 0.75 ? 1 : k / 0.75) * 2.2 : 0; e.spring.visible = h > 0.02; e.spring.scale.y = Math.max(0.01, h); }
      if (c.floe) { const f = c.floe; m.visible = f.t > 0; const k = Math.min(1, f.t / 1.4, (9 - f.t) * 6 + 0.2), warn = f.t < 2 ? Math.sin(t * 24) * 0.04 : 0; m.scale.set(k + warn, 1, k + warn); m.position.y = y + Math.sin(t * 2 + c.x) * 0.03 - (f.t < 1.4 ? (1.4 - f.t) * 0.2 : 0); e.swirl.visible = !m.visible; e.swirl.rotation.y = t * 0.8; }
      if (c.icewall) { m.visible = c.on; m.scale.set(1 - c.icewall.melt * 0.12, c.h / c.icewall.full, 1 - c.icewall.melt * 0.3); }
      if (c.mallow) { const q = c.mallow, wob = q.puff > 0.2 && !q.ice ? Math.sin(t * 9) * 0.02 : 0; m.scale.set(1 + wob - q.puff * 0.04, c.h, 1 + wob - q.puff * 0.04); e.frost.visible = !!q.ice; e.frost.position.copy(m.position); e.frost.scale.set(1, c.h, 1); }
      if (c.ghost) { m.material.opacity = 0.1 + c.ghost.a * 0.88; m.material.emissiveIntensity = 0.25 + Math.sin(t * 3 + c.z) * 0.08; m.rotation.y = Math.sin(t * 0.4 + c.z) * 0.2; }
      if (e.z) { const a = c.mover.sleep > 0; e.z.visible = a; e.z.position.set(x + 0.5, y + 0.9 + Math.sin(t * 2) * 0.1, z + 0.6); }
      if (c.look === 'ladybug') { const go = Math.sign(c.x - c.px) * Math.min(1, Math.abs(c.x - c.px) / 0.02); m.rotation.y = lerp(m.rotation.y, go * 1.35, Math.min(1, dt * 5)); m.position.y += Math.sin(t * 6) * 0.02; }
      if (e.need) { e.need.visible = c.effort > 0 && !c.moving && c.weight > 1; e.need.position.set(x, y + 0.9 + Math.sin(t * 7) * 0.1, z); }
    }
    for (const f of this.flags) { f.up = lerp(f.up, f.c.lit ? 1 : 0, Math.min(1, dt * 6)); f.f.position.set(0.28, 0.55 + f.up * 0.75, 0); f.f.rotation.y = Math.sin(t * 2 + f.c.z) * 0.4 + (1 - f.up) * 0; if (f.c.lit && !f.on) { f.on = true; f.f.material.color.set('#ff5f86'); } }
    for (const q of this.plates) { q.k = lerp(q.k, q.p.down ? 1 : 0, Math.min(1, dt * 18)); q.m.position.set(q.p.x, q.p.y + 0.22 - q.k * 0.14, q.p.z); }
    for (const c of this.coins) { c.m.visible = !c.c.got; c.m.position.set(c.c.x, c.c.y + Math.sin(t * 2.4 + c.c.x) * 0.09, c.c.z); c.m.rotation.set(Math.PI / 2, 0, t * 2 + c.c.z); }
    for (const s of this.sweeps) { s.m.position.set(s.s.x, s.s.y + s.s.th, s.s.z); s.m.rotation.y = -s.s.a; }
    for (const h of this.hookM) { h.m.rotation.y = Math.sin(t * 1.4) * 0.4; h.halo.scale.setScalar(1.2 + Math.sin(t * 3) * 0.12); h.halo.material.opacity = h.h.by ? 0.15 : 0.6; }
    for (const b of this.burn) { const hot = b.b.cool <= 0 ? 1 : b.b.cool < 1.5 ? 0.35 + 0.35 * Math.sin(t * 20) : 0; b.hot = lerp(b.hot || 0, hot, Math.min(1, dt * 8)); b.mat.emissiveIntensity = b.hot * (0.9 + 0.2 * Math.sin(t * 5)); b.mat.color.set('#9fdcf7').lerp(new T.Color('#ff5a3c'), b.hot); if (b.hot > 0.7 && Math.random() < dt * 14) this.dots.add({ x: b.b.x + (Math.random() - 0.5) * b.b.hw * 2, y: b.b.y + 0.1, z: b.b.z + (Math.random() - 0.5) * b.b.hd * 2, vy: 1.2, s: 0.1, life: 0.9, c: '#ffc18a' }); }
    for (const d of this.dials) { const on = d.d.t > 0, k = Math.max(d.d.charge, on ? 1 : 0); d.halo.scale.setScalar(0.7 + k * 0.9); d.halo.material.color.set(on ? '#ffe27a' : '#ffffff'); if (d.d.kind === 'light') { const o = 0.55 + k * 0.6; d.m.scale.set(o, 1.5 - k * 0.5, o); d.m.position.y = d.y; } else if (d.d.kind === 'song') d.m.rotation.z = on ? Math.sin(t * 9) * 0.4 : Math.sin(t) * 0.05; else { d.m.position.y = d.y + (on ? Math.abs(Math.sin(t * 9)) * 0.07 : 0); if (d.d.kind === 'heat' && k > 0.2 && Math.random() < dt * 20) this.dots.add({ x: d.d.x + (Math.random() - 0.5), y: d.d.y + 1.5, z: d.d.z, vy: 1.4, s: 0.2, life: 1, c: '#fff' }); if (d.d.kind === 'cold' && k > 0.2 && Math.random() < dt * 20) this.stars.add({ x: d.d.x + (Math.random() - 0.5) * 2, y: d.d.y + 2, z: d.d.z + 0.5, vy: -0.4, s: 0.1, life: 1, c: '#c9efff' }); } }
    const e = this.exit; e.heart.rotation.y = t * 1.2; e.heart.position.y = 3 + Math.sin(t * 1.8) * 0.16; e.heart.scale.setScalar(1 + (w.exit.count || 0) * 0.12); e.rings.forEach((r, i) => { r.position.y = 0.08 + ((t * 0.35 + i / 3) % 1) * 1.6; r.material.opacity = 0.75 * (1 - ((t * 0.35 + i / 3) % 1)); });
    for (const b of this.belts) b.ms.forEach((m, i) => { const n = b.ms.length, u = (((i / n + t * b.c.conv[0] / (b.c.hw * 2)) % 1) + 1) % 1; m.position.set(b.c.x - b.c.hw + 0.5 + u * (b.c.hw * 2 - 1), b.c.y + 0.012, b.c.z); });
    for (const f of this.flies) { const d = f.userData; d.t += dt; f.position.set(d.x + Math.sin(d.t * 0.7) * 2, groundUnder(w, d.x, d.z) + 1.3 + Math.sin(d.t * 1.9) * 0.4, d.z + Math.cos(d.t * 0.5) * 2); f.rotation.y = d.t * 0.7; d.w.forEach((h, i) => { h.rotation.z = (i ? 1 : -1) * Math.sin(d.t * 16) * 0.8; }); }
    this.air.position.set(Math.sin(t * 0.2) * 0.8, Math.sin(t * 0.33) * 0.5, 0); if (this.name === 'forest') this.air.material.opacity = 0.55 + 0.4 * Math.sin(t * 2);
    this.syncPlayers(al, dt, t, extra || {}); this.dots.update(dt); this.hearts.update(dt); this.stars.update(dt);
  }
  syncPlayers(al, dt, t, extra) {
    const w = this.w;
    w.players.forEach((p, i) => {
      const m = this.plush[i], g = m.root; g.visible = !p.dead; const jump = Math.hypot(p.x - p.ox, p.y - p.oy, p.z - p.oz) > 3; g.position.set(jump ? p.x : lerp(p.ox, p.x, al), jump ? p.y : lerp(p.oy, p.y, al), jump ? p.z : lerp(p.oz, p.z, al));
      let d = p.yaw - p.oyaw; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.y = p.oyaw + d * al;
      m.pose({ vx: p.vx, vy: p.vy, vz: p.vz, ground: !!p.ground, power: p.power && !!w.powers && w.powers !== 'ribbon', hug: p.hug, push: p.pushing, stun: p.stun > 0, zip: p.zip, hooked: !!p.hooked, dance: extra.dance }, dt);
      if (extra.dance) g.rotation.y += Math.sin(t * 2 + i) * 0.3;
      const y = groundUnder(w, g.position.x, g.position.z, g.position.y + 0.1, p); const b = this.blobs[i]; b.visible = !p.dead && y > -900; b.position.set(g.position.x, y + 0.035, g.position.z); const hgt = g.position.y - y; b.scale.setScalar(clamp(1.15 - hgt * 0.05, 0.6, 1.15)); b.material.opacity = clamp(0.42 - hgt * 0.02, 0.2, 0.42);
      if (p.ground && Math.hypot(p.vx, p.vz) > 4.5 && Math.random() < dt * 9) this.dots.add({ x: p.x, y: p.y + 0.06, z: p.z, vy: 0.5, s: 0.09, life: 0.4, c: '#ffffff' });
      const fx = Math.sin(g.rotation.y), fz = Math.cos(g.rotation.y);
      if (p.puffing) for (let k = 0; k < 2; k++) { const sp = 7 + Math.random() * 4, a = (Math.random() - 0.5) * 0.7; const vx = (fx * Math.cos(a) - fz * Math.sin(a)) * sp, vz = (fz * Math.cos(a) + fx * Math.sin(a)) * sp; this[i ? 'dots' : (Math.random() < 0.4 ? 'stars' : 'dots')].add({ x: p.x + fx * 0.4, y: p.y + 0.75, z: p.z + fz * 0.4, vx, vz, vy: (Math.random() - 0.6) * 1.2, drag: 1.1, s: i ? 0.2 + Math.random() * 0.14 : 0.13 + Math.random() * 0.1, life: 0.75, c: i ? pick2(['#ffb35c', '#ff8a5c', '#ffe0a8']) : pick2(['#dff6ff', '#a9e2fb', '#ffffff']) }); }
      if (this.fx.mag) { const q = this.fx.mag[i]; q.visible = !p.dead; q.position.set(g.position.x + fx * 0.34, g.position.y + (p.power ? 0.72 : 0.42), g.position.z + fz * 0.34); q.rotation.set(p.power ? Math.PI / 2 : 0, g.rotation.y, p.power ? Math.PI : 0, 'YXZ'); if (p.beam && Math.random() < dt * 60) { const c = p.beam.c, u = Math.random(), a = [p.x, p.y + 0.7, p.z], b2 = [c.x, c.y - c.h / 2, c.z], dir = i ? 1 : -1, L2 = Math.hypot(b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]) || 1; this.dots.add({ x: lerp(a[0], b2[0], u), y: lerp(a[1], b2[1], u), z: lerp(a[2], b2[2], u), vx: (b2[0] - a[0]) / L2 * 7 * dir, vy: (b2[1] - a[1]) / L2 * 7 * dir, vz: (b2[2] - a[2]) / L2 * 7 * dir, drag: 0, s: 0.13, life: 0.35, c: i ? '#9af0a8' : '#ff8fb0' }); } }
      if (i === 0 && this.fx.lamp) { const on = p.lit; const q = this.fx; q.k = lerp(q.k || 0, on ? 1 : 0, Math.min(1, dt * 9)); q.lamp.position.set(g.position.x + fx * 0.3, g.position.y + 0.55 + q.k * 0.75, g.position.z + fz * 0.3); q.lamp.visible = !p.dead; q.lamp.scale.setScalar(1 + q.k * 0.3); q.light.position.set(g.position.x, g.position.y + 2.7, g.position.z + 0.8); q.light.intensity = 3 + q.k * 26 + Math.sin(t * 11) * q.k; q.pool.position.set(g.position.x, (y > -900 ? y : p.y) + 0.06, g.position.z); q.pool.scale.setScalar(Math.max(0.01, q.k * w.lightR)); q.pool.visible = q.k > 0.02 && !p.dead; }
    });
    if (this.fx.song) { const q = this.fx; q.songT += dt; q.song.forEach((m, i) => { const u = (q.songT - i * 0.12) / 0.9; m.visible = u > 0 && u < 1; if (m.visible) { m.position.set(...q.songAt); m.scale.setScalar(0.5 + u * 16); m.material.opacity = 0.7 * (1 - u); } }); }
    if (this.fx.ribbon) { const { m, n } = this.fx.ribbon, [a, b] = this.plush.map(q => q.root.position), pos = m.geometry.attributes.position, d = a.distanceTo(b), sag = Math.max(0, (w.tether - d) * 0.28), show = !w.players.some(p => p.dead); m.visible = show; if (show) { for (let i = 0; i <= n; i++) { const u = i / n, x = lerp(a.x, b.x, u), z = lerp(a.z, b.z, u) + Math.sin(u * 9 + t * 2) * 0.05 * sag; let y = lerp(a.y, b.y, u) + 0.42 - Math.sin(u * Math.PI) * sag; y = Math.max(y, Math.min(a.y, b.y) + 0.06); const hw = 0.055; pos.setXYZ(i * 2, x, y + hw, z); pos.setXYZ(i * 2 + 1, x + 0.02, y - hw, z + 0.02); } pos.needsUpdate = true; m.material.color.set(d > w.tether - 0.4 ? '#ff4f7c' : '#ff9ab8'); } }
  }

  /* ---------- cameras ---------- */
  follow(i, dt, orbit, aspect) {
    const c = this.cams[i], g = this.plush[i].root.position, p = this.w.players[i], k = c.snap ? 1 : 1 - Math.exp(-dt * 7), ky = c.snap ? 1 : 1 - Math.exp(-dt * (p.ground ? 7 : 3.2));
    if (!p.dead || c.snap) { c.look.x = lerp(c.look.x, g.x, k); c.look.z = lerp(c.look.z, g.z, k); c.look.y = lerp(c.look.y, g.y, Math.abs(g.y - c.look.y) > 3 ? k : ky); }
    // At the marble table, step back and look at the whole board.
    const tb = p.ground && p.ground.table && !p.ground.table.in ? p.ground : null; if (tb) c.board = tb; c.zoom = lerp(c.zoom || 0, tb || (c.board && !p.ground && c.zoom > 0.5) ? 1 : 0, c.snap ? 1 : 1 - Math.exp(-dt * 2.5));
    c.yaw += (orbit.x || 0) * dt * 2.4; c.pitch = clamp(c.pitch + (orbit.y || 0) * dt * 1.6, -0.3, 0.7); if (!orbit.x && !orbit.y && !orbit.keep) { const back = Math.min(1, dt * (Math.hypot(p.vx, p.vz) > 3 ? 0.7 : 0)); c.yaw -= Math.atan2(Math.sin(c.yaw), Math.cos(c.yaw)) * back; c.pitch -= c.pitch * back; }
    const wide = aspect > 1.5 ? 0.92 : aspect < 0.75 ? 1.18 : 1.02, z0 = c.board ? c.zoom * 0.85 : 0, bc = c.board || c.look, far = 9.4 * wide * (1 + 0.75 * z0), el = 0.46 + c.pitch + 0.42 * z0, tx = lerp(c.look.x, bc.x, z0), ty = lerp(c.look.y, bc.y, z0) + 1.15 - z0, tz = lerp(c.look.z, bc.z, z0);
    const dir = V(Math.sin(c.yaw) * Math.cos(el), Math.sin(el), Math.cos(c.yaw) * Math.cos(el)); const free = this.clearance(tx, ty, tz, dir, far); c.dist = c.snap ? free : free < c.dist ? lerp(c.dist, free, 1 - Math.exp(-dt * 16)) : lerp(c.dist, free, 1 - Math.exp(-dt * 3));
    // squeezed against a wall: look from higher up instead of from inside the wall
    const lift = (1 - c.dist / far) * 1.6; c.pos.set(tx + dir.x * c.dist, ty + dir.y * c.dist + lift, tz + dir.z * c.dist); c.shake = Math.max(0, c.shake - dt); const q = c.shake * 0.5 * (this.calm ? 0 : 1);
    c.cam.position.copy(c.pos).add(V((Math.random() - 0.5) * q, (Math.random() - 0.5) * q, 0)); c.cam.lookAt(tx - Math.sin(c.yaw) * 1.6, ty + 0.1, tz - Math.cos(c.yaw) * 1.6); if (Math.abs(c.cam.aspect - aspect) > 1e-3) { c.cam.aspect = aspect; } c.cam.fov = aspect < 0.75 ? 62 : 52; c.cam.updateProjectionMatrix(); c.snap = false;
  }
  clearance(x, y, z, d, far) { // nearest wall between the player and the camera
    let best = far;
    for (const c of this.w.cols) {
      if (!c.on || c.oneWay || c.h < 1.2 || c.crate) continue; const hw = (c.shape === 'cyl' ? c.r : c.hw) + 0.25, hd = (c.shape === 'cyl' ? c.r : c.hd) + 0.25, lo = [c.x - hw, c.y - c.h - 0.2, c.z - hd], hi = [c.x + hw, c.y + 0.2, c.z + hd], o = [x, y, z], v = [d.x, d.y, d.z]; let a = 0, b = far, ok = true;
      for (let i = 0; i < 3 && ok; i++) { if (Math.abs(v[i]) < 1e-6) { ok = o[i] > lo[i] && o[i] < hi[i]; continue; } let t0 = (lo[i] - o[i]) / v[i], t1 = (hi[i] - o[i]) / v[i]; if (t0 > t1) [t0, t1] = [t1, t0]; a = Math.max(a, t0); b = Math.min(b, t1); if (a > b) ok = false; }
      if (ok && a < best && a > 0.05) best = a;
    }
    return Math.max(2.6, best - 0.15);
  }
  render(views, W, H) { // views: [{i, x, y, w, h}] in CSS pixels from the top left
    const size = this.r.getSize(new T.Vector2()); if (size.x !== W || size.y !== H) this.r.setSize(W, H, false);
    for (const v of views) {
      const c = this.cams[v.i], o = c.look, d = this.th.dir; this.r.setViewport(v.x, H - v.y - v.h, v.w, v.h); this.r.setScissor(v.x, H - v.y - v.h, v.w, v.h);
      const sx = Math.round(o.x * 2) / 2, sz = Math.round((o.z - 3) * 2) / 2, sy = Math.round(o.y); this.sun.target.position.set(sx, sy, sz); this.sun.position.set(sx + d[0] * 1.4, sy + d[1] * 1.4, sz + d[2] * 1.4);
      this.sky.position.copy(c.cam.position); this.skyBits.position.set(c.cam.position.x, c.cam.position.y * 0.6, c.cam.position.z); this.r.render(this.scene, c.cam);
    }
  }
}
const pick2 = a => a[Math.floor(Math.random() * a.length)];
function groundUnder(w, x, z, y, me) { let best = -999; if (y === undefined) y = 99; for (const c of w.cols) { if (!c.on) continue; const t = Sim.topAt(c, x, z, 0.1); if (t !== null && t <= y + 0.15 && t > best) best = t; } if (me) { const o = w.players[1 - me.i], t = o.dead ? null : Sim.topAt(o.col, x, z, 0); if (t !== null && t <= y + 0.1 && t > best) best = t; } return best; }
root.View = View;
})(window);
