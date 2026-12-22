/* Draws a World. Reads the simulation, never changes it. */
(function (root) {
'use strict';
const T = THREE, { rbox, drum, ball, dome, cone, cylg, ring, cap, flat, Batch, rng, rand, pick, soft, color, blades, glowing, tune, G } = Shapes, { themes, L, scenery } = Looks;
const LITE = Stage.LITE, TAU = Math.PI * 2, lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), V = (x, y, z) => new T.Vector3(x, y, z);

/* ---------- particles ---------- */
const PUFF = new T.PlaneGeometry(2, 2);
class Bits { // puffs are soft round sprites, the rest little solid shapes
  constructor(geo, n, scene, glow) {
    this.n = n; this.list = []; this.k = glow || 1; const puff = !geo, m = new T.MeshBasicMaterial({ transparent: true, opacity: puff ? 0.75 : 1, depthWrite: !puff });
    if (puff) { m.onBeforeCompile = s => { s.vertexShader = 'varying vec2 vQ;\n' + s.vertexShader.replace('#include <project_vertex>', 'vQ = position.xy; vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); mvPosition.xy += position.xy * length(instanceMatrix[0].xyz) * 1.5; gl_Position = projectionMatrix * mvPosition;'); s.fragmentShader = 'varying vec2 vQ;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n float vr = dot(vQ, vQ); if (vr > 1.0) discard; diffuseColor.a *= pow(1.0 - vr, 1.5);'); }; m.customProgramCacheKey = () => 'puff'; }
    this.mesh = new T.InstancedMesh(geo || PUFF, m, n); this.mesh.renderOrder = 5; this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.setColorAt(0, new T.Color('#fff')); scene.add(this.mesh); this.o = new T.Object3D(); this.col = new T.Color();
  }
  add(p) { if (this.list.length >= this.n) this.list.shift(); this.list.push(Object.assign({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, life: 1, t: 0, s: 0.1, spin: 0, drag: 1.5, c: '#fff' }, p)); }
  update(dt) {
    this.list = this.list.filter(p => (p.t += dt) < p.life); let i = 0;
    for (const p of this.list) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const u = p.t / p.life, s = p.s * Math.min(1, u * 8) * (1 - u * u); this.o.position.set(p.x, p.y, p.z); this.o.rotation.set(0, Math.sin(p.t * 3 + p.spin) * 0.7, p.spin * 0.3); this.o.scale.setScalar(Math.max(s, 0.0001)); this.o.updateMatrix(); this.mesh.setMatrixAt(i, this.o.matrix); this.mesh.setColorAt(i, this.col.set(p.c).multiplyScalar(this.k)); i++; }
    this.mesh.count = i; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

/* Ways of looking at the pair. yaw: 0 is from behind, a quarter turn is from the side. el: height as an angle. far: metres. */
const EYE = {
  behind: { yaw: 0, el: 0.46, far: 9.4, up: 1.15, fov: 52, ahead: 1.6 }, low: { yaw: 0, el: 0.13, far: 6.6, up: 1.25, fov: 60, ahead: 2.2 }, wide: { yaw: 0, el: 0.5, far: 13, up: 1.2, fov: 52, ahead: 2 },
  side: { yaw: 1.42, el: 0.17, far: 11.5, up: 1.7, fov: 46, ahead: 0, lead: 1.8 }, top: { yaw: 0, el: 1.15, far: 12.5, up: 0.4, fov: 48, ahead: 0, lead: 1.2 }, round: { yaw: 0, el: 0.3, far: 11.5, up: 1.6, fov: 56, ahead: 0.6, lead: 0.8 }, finale: { yaw: 0.5, el: 0.2, far: 8.6, up: 1.35, fov: 48, ahead: 0.4 },
  close: { yaw: 0, el: 0.26, far: 4.6, up: 1.2, fov: 60, ahead: 1.4 }, eyes: { yaw: 0, el: 0, far: 0, up: 0.95, fov: 74, ahead: 1 },
};
const VIEWS = ['Story', 'Close', 'Eyes'], turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
class View {
  constructor(canvas) {
    this.stage = new Stage(canvas); this.r = this.stage.r;
    this.cams = [0, 1].map(() => ({ cam: new T.PerspectiveCamera(52, 1, 0.1, 400), pos: V(0, 5, 12), look: V(0, 1, 0), yaw: 0, pitch: 0, dist: 1, shake: 0, snap: true, mode: 0, held: 0, dip: 0, dipv: 0, v: Object.assign({}, EYE.behind) })); this.join = 0; this.joined = false;
    this.quality = 2; this.time = 0; this.focus = new T.Vector4(32, 95, 3.2, 0.7);
  }
  setQuality(q) {
    this.quality = q; this.stage.setQuality(q); if (!this.scene) return; const near = (LITE ? [768, 1024, 1536] : [1024, 1536, 2048])[q]; if (this.sun.shadow.mapSize.x !== near) { this.sun.shadow.mapSize.set(near, near); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    const dens = (LITE ? [0.35, 0.55, 0.8] : [0.35, 0.7, 1])[q]; for (const g of this.lawn) g.count = Math.floor(g.userData.n * dens); for (const p of this.plush) for (const s of p.shells) s.visible = q > 0; if (this.fx && this.fx.light) this.fx.light.castShadow = q > 1;
  }
  dispose() { if (!this.scene) return; this.scene.traverse(o => { if (o.userData.own && o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.userData.mat) o.material.dispose(); }); this.sun.dispose(); this.sun2.dispose(); if (this.shore) this.shore.dispose(); this.shore = null; }

  load(world) {
    this.dispose(); const th = this.th = themes[world.level.theme], s = this.scene = new T.Scene(); this.w = world; this.name = world.level.theme; this.lights = []; this.lawn = []; this.veils = [];
    const zEnd = this.zEnd = Math.min(...world.cols.map(c => c.z - (c.hd || c.r))), [sx, sy, sz, sc, si] = th.sun, dir = this.sunDir = V(sx, sy, sz).normalize(); rng(4242 + world.level.id.length * 77);
    // two suns in one: a sharp shadow map that follows the players, and one baked for the whole valley
    const mk = (n, bias, nb) => { const l = new T.DirectionalLight(sc, si); l.castShadow = true; l.shadow.mapSize.set(...n); l.shadow.bias = bias; l.shadow.normalBias = nb; s.add(l, l.target); return l; }, nr = (LITE ? [768, 1024, 1536] : [1024, 1536, 2048])[this.quality];
    this.sun = mk([nr, nr], -0.0004, 0.05); const c1 = this.sun.shadow.camera; c1.left = c1.bottom = -17; c1.right = c1.top = 17; c1.near = 0; c1.far = 150; this.sun2 = mk([2048, 4096], -0.0011, 0.12); this.sun2.shadow.autoUpdate = false; this.fitValley(zEnd);
    s.add(new T.HemisphereLight(...th.hemi)); G.uSun.value.copy(dir); G.uSunC.value.set(sc).multiplyScalar(si); const hz = th.haze; G.uHaze.value.set(hz[0]); G.uGlare.value.set(hz[4]).multiplyScalar(th.night === 1 ? 0.12 : 0.4); G.uHz.value.set(hz[1], hz[2], hz[3], 0); this.stage.look = Object.assign({ focus: this.focus }, th.look); s.fog = new T.Fog(hz[0], 40, 220);
    this.buildSky(th); s.environment = this.stage.environment(this.envScene); this.buildLiquid(th, zEnd);
    // static world, cut into slices so off-screen parts are skipped
    this.dyn = []; const cuts = {}, slice = z => { const k = Math.floor(z / 28); return cuts[k] || (cuts[k] = new Batch()); };
    for (const c of world.cols) { if (c.player) continue; if (this.isDynamic(c)) this.addDynamic(c, th); else (L[c.look] || L.block)(slice(c.z), c, th); }
    for (const c of world.checkpoints.slice(1)) this.addFlag(c, th);
    Object.values(cuts).forEach(b => s.add(b.mesh()));
    // the surroundings, same trick
    const far = {}, at = (z, x) => { const k = Math.floor(z / 34) + (x * this.sunDir.x > 0 ? 'a' : 'b'); return far[k] || (far[k] = new Batch()); }, spots = [], proxy = { kind: 'clay', of(k) { proxy.kind = k; return proxy; }, add(g, c, x, y, z, o) { at(z, x).add(g, c, x, y, z, Object.assign({ m: proxy.kind }, o)); return proxy; }, f: { add(g, c, x, y, z, o) { at(z, x).f.add(g, c, x, y, z, Object.assign({ m: proxy.kind }, o)); } } };
    scenery(proxy, this.name, zEnd, { grass: (x, y, z, h, c) => spots.push([x, y, z, h, c]), light: (x, y, z, c, i, d) => this.lights.push({ x, y, z, c: new T.Color(c), i, d }) }); this.shade = []; for (const k in far) { const m = far[k].mesh(); s.add(m); if (/b$/.test(k)) this.shade.push(m); } // side b stands away from the sun: its shadows never reach the path
    this.addLawn(world, spots); this.addMachines(world, th);
    this.plush = [new Plush(0), new Plush(1)]; this.plush.forEach(p => s.add(p.root));
    this.blobs = [0, 1].map(() => { const m = new T.Mesh(new T.CircleGeometry(0.36, 24), new T.MeshBasicMaterial({ color: '#0c0612', transparent: true, opacity: 0.3, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 2; m.userData.own = m.userData.mat = true; s.add(m); return m; });
    const pk = th.night === 1 ? 0.9 : 1.15; this.dots = new Bits(null, 420, s, pk); this.hearts = new Bits(flat('heart'), 90, s, 1.5); this.stars = new Bits(flat('star'), 90, s, 1.9);
    this.addPowers(world, th); this.addAir(th, zEnd);
    this.lamps = Array.from({ length: this.lights.length ? LITE ? 2 : 4 : 0 }, () => { const l = new T.PointLight('#fff', 0, 12, 1.6); s.add(l); return l; });
    this.cams.forEach(c => { c.snap = true; c.yaw = c.pitch = c.zoom = 0; c.fly = 0; c.zone = null; c.held = 0; c.stick = null; }); this.join = 0; this.joined = false; this.setQuality(this.quality); this.bake();
  }
  isDynamic(c) { return !!(c.mover || c.crate || c.rail || c.seesaw || c.table || c.jack || c.floe || c.icewall || c.mallow || c.ghost || c.spin || c.only >= 0); }
  basis() { const m = new T.Matrix4().lookAt(this.sunDir, V(0, 0, 0), V(0, 1, 0)), x = V(0, 0, 0), y = V(0, 0, 0), z = V(0, 0, 0); m.extractBasis(x, y, z); return [x, y, z]; }
  fitValley(zEnd) {
    const l = this.sun2, up = V(0, 0, -1), m = new T.Matrix4().lookAt(this.sunDir, V(0, 0, 0), up), inv = m.clone().invert(), b = new T.Box3(), top = this.th.room ? 40 : 34; for (const x of [-24, 24]) for (const y of [-6, 22]) for (const z of [18, zEnd - 25]) b.expandByPoint(V(x, y, z).applyMatrix4(inv)); void top;
    const c = b.getCenter(V(0, 0, 0)), q = b.getSize(V(0, 0, 0)), w = c.clone().applyMatrix4(m), cam = l.shadow.camera; cam.up.copy(up); cam.left = -q.x / 2; cam.right = q.x / 2; cam.bottom = -q.y / 2; cam.top = q.y / 2; cam.near = 0; cam.far = q.z + 130; cam.updateProjectionMatrix(); l.target.position.copy(w); l.position.copy(w).addScaledVector(this.sunDir, q.z / 2 + 90);
  }
  bake() { // everything that stands still throws its shadow once; and everything is drawn once, so nothing has to be prepared mid-game
    const seen = []; this.scene.traverse(o => { seen.push([o, o.visible, o.frustumCulled]); o.frustumCulled = false; if (o !== this.liquid) o.visible = true; });
    const move = this.dyn.map(e => e.m).concat(this.plush.map(p => p.root)), off = []; for (const m of move) m.traverse(o => { if (o.castShadow && o.isMesh) { o.castShadow = false; off.push(o); } }); this.sun2.shadow.needsUpdate = true; this.aim(V(0, 0, 0));
    const t = new T.WebGLRenderTarget(4, 4), c = this.cams[0].cam; this.r.setRenderTarget(t); this.r.render(this.scene, c); this.r.setRenderTarget(null); for (const o of off) o.castShadow = true; if (LITE) { const moves = new Set(off); this.scene.traverse(o => { if (o.isMesh && !moves.has(o)) o.castShadow = false; }); } this.r.setRenderTarget(t); this.r.render(this.scene, c); this.r.setRenderTarget(null); t.dispose(); for (const [o, vis, cull] of seen) { o.visible = vis; o.frustumCulled = cull; } for (const m of this.shade) m.traverse(o => { o.castShadow = false; });
  }
  aim(o, h, el) { // keep the shadow map on whole texels, so edges do not crawl
    const [x, y] = this.bas || (this.bas = this.basis()), l = this.sun, t = 34 / l.shadow.mapSize.x, fw = 5 * Math.cos(el || 0), p = V(o.x - Math.sin(h || 0) * fw, o.y, o.z - Math.cos(h || 0) * fw), a = p.dot(x), b = p.dot(y); p.addScaledVector(x, Math.round(a / t) * t - a).addScaledVector(y, Math.round(b / t) * t - b); l.target.position.copy(p); l.position.copy(p).addScaledVector(this.sunDir, 80); l.target.updateMatrixWorld(); l.updateMatrixWorld();
  }

  buildSky(th) {
    this.bas = null; const [a, b, c, g, lit] = th.sky, u = { a: { value: new T.Color(a) }, b: { value: new T.Color(b) }, c: { value: new T.Color(c) }, g: { value: new T.Color(g) }, gnd: { value: new T.Color(th.hemi[1]) }, sun: { value: this.sunDir }, det: G.uDet, uT: G.uT, clouds: { value: th.clouds }, night: { value: th.night || 0 }, room: { value: th.room || 0 }, k: { value: 1 }, sc: { value: G.uSunC.value } };
    const mk = env => new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: Object.assign({}, u, { k: { value: env ? lit : 1 }, env: { value: env ? 1 : 0 } }), vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `precision highp sampler2DArray; varying vec3 d; uniform vec3 a, b, c, g, sun, gnd, sc; uniform float uT, clouds, night, room, k, env; uniform sampler2DArray det;
      float cl(vec2 p){ return texture(det, vec3(p * 0.11, 15.0)).a * 0.55 + texture(det, vec3(p * 0.31 + 0.3, 15.0)).a * 0.29 + texture(det, vec3(p * 0.9, 15.0)).a * 0.16; }
      void main(){ vec3 e = normalize(d); float h = e.y, m = max(dot(e, sun), 0.0); vec3 k0 = mix(b, a, smoothstep(0.02, 0.62, h)); k0 = mix(k0, c, exp(-abs(h) * 6.5) * 0.85);
        k0 += g * (pow(m, 7.0) * 0.28 + pow(m, 60.0) * 0.5) * (1.0 - night * 0.6); if (env < 0.5) k0 += g * smoothstep(0.9988, 0.9994, m) * 22.0 * (1.0 - night * 0.7);
        if (clouds > 0.0 && h > 0.0) { vec2 p = e.xz / (h + 0.16) * 1.6 + uT * 0.004; float n = cl(p), n2 = cl(p + normalize(sun.xz) * 0.16), q = smoothstep(1.02 - clouds * 0.8, 1.32 - clouds * 0.8, n + 0.12) * smoothstep(0.0, 0.14, h); float li = clamp((n - n2) * 3.2 + 0.62, 0.0, 1.3); vec3 cc = mix(mix(a, c, 0.55) * 0.75, g * 1.25 + 0.12, li); cc = mix(cc, mix(b, g, 0.35) * (0.5 + li * 0.5), night); k0 = mix(k0, cc, q * 0.94); }
        if (night > 0.0 && h > 0.0 && night < 0.9) { vec2 p = e.xz / (h + 0.4); float n = cl(p * 1.4 + 3.0); k0 += mix(vec3(0.5, 0.12, 0.5), vec3(0.1, 0.25, 0.7), cl(p * 0.8)) * smoothstep(0.42, 0.85, n) * 0.55 * smoothstep(0.0, 0.3, h); }
        if (h < 0.0) k0 = mix(k0, gnd * 0.55, smoothstep(0.0, -0.25, h) * (env > 0.5 ? 1.0 : 0.0));
        if (room > 0.0 && env > 0.5) { vec3 wall = mix(gnd * 0.5, b * 0.62, smoothstep(-0.5, 0.35, h)); float az = dot(normalize(e.xz), normalize(sun.xz)), w = smoothstep(0.35, 0.42, az) * smoothstep(0.0, 0.05, h) * smoothstep(0.98, 0.9, h), bars = smoothstep(0.03, 0.05, abs(fract(atan(e.z, e.x) * 3.4) - 0.5)) * smoothstep(0.03, 0.05, abs(fract(h * 3.2) - 0.5)); k0 = wall + (g * 5.5) * w * bars; }
        gl_FragColor = vec4(k0 * k, 1.0); }` });
    this.sky = new T.Mesh(new T.SphereGeometry(300, 40, 24), mk(false)); this.sky.renderOrder = -5; this.sky.frustumCulled = false; this.sky.userData.own = this.sky.userData.mat = true; this.scene.add(this.sky); if (this.envScene) this.envScene.children[0].material.dispose(); else { this.envScene = new T.Scene(); this.envScene.add(new T.Mesh(new T.SphereGeometry(100, 32, 20))); } this.envScene.children[0].material = mk(true);
    this.skyBits = new T.Group(); if (th.night) {
      const n = 1500, p = [], z = []; for (let i = 0; i < n; i++) { const a2 = rand(0, TAU), h = rand(0.03, 1), r = Math.sqrt(1 - h * h); p.push(Math.cos(a2) * r * 270, h * 270, Math.sin(a2) * r * 270); z.push(Math.pow(rand(), 5) * 3.4 + 1.1); } const g2 = new T.BufferGeometry(); g2.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g2.setAttribute('sz', new T.Float32BufferAttribute(z, 1));
      const st = new T.Points(g2, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uT: G.uT }, vertexShader: 'attribute float sz; varying float tw; uniform float uT; void main(){ tw = 0.6 + 0.4 * sin(uT * (1.0 + sz) + position.x); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = sz * 1.5; }', fragmentShader: 'varying float tw; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.93, 0.8) * tw * 2.2, smoothstep(0.5, 0.1, r)); }' })); st.renderOrder = -4; st.frustumCulled = false; st.userData.own = st.userData.mat = true; this.skyBits.add(st);
      if (th.night === 1) { const m = new T.Mesh(new T.CircleGeometry(15, 48), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { det: G.uDet }, vertexShader: 'varying vec2 u; void main(){ u = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'precision highp sampler2DArray; varying vec2 u; uniform sampler2DArray det; void main(){ float r = length(u) * 2.0, n = texture(det, vec3(u * 0.45 + 0.2, 15.0)).a * 0.6 + texture(det, vec3(u * 1.4, 5.0)).a * 0.5; gl_FragColor = vec4(vec3(1.0, 0.95, 0.82) * (0.9 + n * 1.5) * mix(1.0, 0.7, r * r), smoothstep(1.0, 0.97, r)); }' })); m.position.set(-62, 74, -210); m.lookAt(0, 0, 0); m.renderOrder = -3; m.frustumCulled = false; m.userData.own = m.userData.mat = true; this.skyBits.add(m); }
    } this.scene.add(this.skyBits);
  }
  // How far every spot of water is from the nearest bank.
  shoreMap(zEnd) {
    const W = 128, H = Math.ceil((40 - zEnd) * 2), x0 = -32, z0 = zEnd - 20, data = new Uint8Array(W * H), cs = this.w.cols.filter(c => !c.player && !this.isDynamic(c) && c.y - c.h < -0.9 && c.y > -1);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + (i + 0.5) / 2, z = z0 + (j + 0.5) / 2; let d = 4; for (const c of cs) { const e = c.shape === 'cyl' ? Math.hypot(x - c.x, z - c.z) - c.r : Math.hypot(Math.max(0, Math.abs(x - c.x) - c.hw), Math.max(0, Math.abs(z - c.z) - c.hd)); if (e < d) d = e; } data[j * W + i] = Math.max(0, Math.min(255, d * 63.75)); }
    const t = this.shore = new T.DataTexture(data, W, H, T.RedFormat); t.minFilter = t.magFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return { t, box: new T.Vector4(x0, z0, W / 2, H / 2) };
  }
  buildLiquid(th, zEnd) {
    this.liquid = null; if (!th.liquid) return; const choc = this.name === 'kitchen', y = choc ? -0.95 : this.name === 'forest' ? -2.1 : -1.15, g = new T.PlaneGeometry(choc ? 66 : 420, 460); g.rotateX(-Math.PI / 2); const sh = this.shoreMap(zEnd), [a, b, clear] = th.liquid;
    const m = soft({ color: '#ffffff', transparent: true }, { key: choc ? 'choc' : 'water', uniforms: { tMir: this.stage.mirT, mir: this.stage.mirU, tShore: { value: sh.t }, sb: { value: sh.box }, cA: { value: new T.Color(a) }, cB: { value: new T.Color(b) }, clr: { value: clear } }, body: `{ float fm = 0.05 + 0.95 * pow(1.0 - saturate(dot(normal, geometryViewDir)), 4.0); vec3 nw = inverseTransformDirection(normal, viewMatrix); vec2 mu = gl_FragCoord.xy / mir.xy; mu.x = 1.0 - mu.x; vec3 mr = texture2D(tMir, clamp(mu + vec2(-nw.x, nw.z) * 0.10, 0.002, 0.998)).rgb; outgoingLight = mix(outgoingLight, mr, mir.z * clamp(fm * ${choc ? '1.5' : '1.35'} + ${choc ? '0.03' : '0.06'}, 0.0, 0.85) * (1.0 - ${choc ? '0.0' : 'fo'})); diffuseColor.a = mix(diffuseColor.a, 1.0, mir.z * fm); }`, pars: 'uniform sampler2D tMir; uniform vec4 mir; uniform sampler2D tShore; uniform vec4 sb; uniform vec3 cA, cB; uniform float clr;',
      col: `vec2 su = (vWp.xz - sb.xy) / sb.zw; float sd = su.x > 0.0 && su.x < 1.0 && su.y > 0.0 && su.y < 1.0 ? texture2D(tShore, su).r * 4.0 : 4.0; vec2 wq = vWp.xz;
        ${choc ? `vec2 wr = vec2(texture(uDet, vec3(wq * 0.03 + uT * 0.004, 15.0)).a, texture(uDet, vec3(wq * 0.03 + 0.5 - uT * 0.003, 15.0)).a) - 0.5; float sw = texture(uDet, vec3(wq * 0.045 + wr * 0.7, 15.0)).a; diffuseColor = vec4(mix(cA, cB, smoothstep(0.45, 0.95, sw) + 0.35 * smoothstep(0.5, 0.0, sd)), 1.0);`
        : `float wv = texture(uDet, vec3(wq * 0.09 + uT * 0.012, 15.0)).a, fo = smoothstep(0.24, 0.10, abs(sd - 0.24 - 0.16 * sin(uT * 0.9 + wv * 7.0))) * (0.5 + wv) + smoothstep(0.12, 0.0, sd); fo = clamp(fo, 0.0, 1.0) * 0.8; diffuseColor = vec4(mix(mix(cB, cA, smoothstep(0.0, 2.6, sd)), vec3(0.85, 0.95, 0.95), fo * ${th.night ? '0.3' : '0.85'}), mix(1.0 - clr, 0.96, smoothstep(0.1, 3.2, sd)) + fo * 0.5);`}`,
      rgh: choc ? 'roughnessFactor = 0.13;' : 'roughnessFactor = 0.07 + fo * 0.6;',
      nrm: choc ? `{ vec2 n1 = texture(uDet, vec3(wq * 0.05 + wr * 0.5, 7.0)).xy - 0.5, n2 = texture(uDet, vec3(wq * 0.13 - uT * 0.006, 7.0)).xy - 0.5; normal = normalize((viewMatrix * vec4(n1.x * 1.1 + n2.x * 0.4, 1.0, n1.y * 1.1 + n2.y * 0.4, 0.0)).xyz); }` : `{ vec2 n1 = texture(uDet, vec3(wq * 0.13 + vec2(uT * 0.018, uT * 0.01), 7.0)).xy - 0.5, n2 = texture(uDet, vec3(wq * 0.31 - vec2(uT * 0.02, -uT * 0.016), 7.0)).xy - 0.5, n3 = texture(uDet, vec3(wq * 0.8 + uT * 0.03, 7.0)).xy - 0.5; vec2 nn = n1 * 0.55 + n2 * 0.45 + n3 * 0.22; normal = normalize((viewMatrix * vec4(nn.x, 1.0, nn.y, 0.0)).xyz); }` });
    const p = this.liquid = new T.Mesh(g, m); p.position.set(0, y, zEnd / 2); p.receiveShadow = true; p.renderOrder = 1; p.userData.own = p.userData.mat = true; this.scene.add(p);
  }
  addLawn(w, spots) { // real blades of grass on every green deck, and tall ones on the banks
    const grass = this.name === 'meadow', moss = this.name === 'forest'; if (!grass && !moss) return; const mat = this.blade || (this.blade = soft({ color: '#ffffff', side: T.DoubleSide }, { grass: true })), o = new T.Object3D(), col = new T.Color(), cols = grass ? ['#7ab24a', '#8cc257', '#6aa540', '#a4cc62'] : ['#3a9a7c', '#2f8a72', '#4bb08c', '#2a7a68'];
    const make = l => { if (!l.length) return; const m = new T.InstancedMesh(blades(), mat, l.length); l.forEach(([x, y, z, h, c], i) => { o.position.set(x, y, z); o.rotation.set(0, (i * 2.399) % TAU, 0); o.scale.set(h > 1 ? h * 0.8 : 1.15, h, h > 1 ? h * 0.8 : 1.15); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, col.set(c)); }); m.receiveShadow = true; m.userData.n = l.length; m.computeBoundingSphere(); this.scene.add(m); this.lawn.push(m); };
    for (const c of w.cols) { if (c.look !== 'grass' && c.look !== 'moss') continue; const l = [], n = Math.floor(c.hw * c.hd * 4 * (grass ? 11 : 9)), over = w.cols.filter(q => q !== c && !q.player && q.shape !== 'beam' && Math.abs(q.x - c.x) < c.hw + 4 && Math.abs(q.z - c.z) < c.hd + 4 && q.y > c.y - 0.05 && q.y - q.h < c.y + 0.7 && !q.crate);
      for (let i = 0; i < n; i++) { const x = c.x + rand(-c.hw - 0.02, c.hw + 0.02), z = c.z + rand(-c.hd - 0.02, c.hd + 0.02); if (over.some(q => q.shape === 'cyl' ? Math.hypot(x - q.x, z - q.z) < q.r : Math.abs(x - q.x) < q.hw && Math.abs(z - q.z) < q.hd) || w.plates.some(q => Math.abs(q.y - c.y) < 0.5 && Math.hypot(x - q.x, z - q.z) < q.r + 0.22) || Math.hypot(x - w.exit.x, z - w.exit.z) < 1.2) continue; const bald = Math.sin(x * 0.7 + 1.3) * Math.cos(z * 0.45) ; l.push([x, c.y - 0.01, z, rand(0.13, 0.25) * (1 + bald * 0.3), pick(cols)]); } make(l); }
    const by = {}; spots.forEach(q => { const k = Math.floor(q[2] / 40); (by[k] || (by[k] = [])).push(q); }); Object.values(by).forEach(make);
  }
  addAir(th, zEnd) { // fireflies, pollen, sugar dust, star dust: they catch the light
    const cols = { meadow: ['#fff0b8', 1.6], kitchen: ['#fff0d8', 1.5], toybox: ['#fff2d8', 1.4], forest: ['#e8ff7a', 5], sky: ['#ffe6b0', 2.4] }[this.name], fly = this.name === 'forest', n = fly ? 520 : 900, p = [], z = []; for (let i = 0; i < n; i++) { p.push(rand(-17, 17), rand(-1, fly ? 6 : 20), rand(zEnd - 8, 14)); z.push(fly ? rand(0.05, 0.13) : Math.pow(rand(), 3) * 0.075 + 0.018); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('sz', new T.Float32BufferAttribute(z, 1)); this.airU = { px: { value: 700 }, uT: G.uT, col: { value: new T.Color(cols[0]).multiplyScalar(cols[1]) }, fly: { value: fly ? 1 : 0 } };
    this.air = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: this.airU, vertexShader: 'attribute float sz; uniform float uT, px, fly; varying float k; void main(){ vec3 q = position; float s = position.x * 13.7 + position.z; q += vec3(sin(uT * 0.35 + s), sin(uT * 0.5 + s * 1.7) * 0.6, cos(uT * 0.3 + s * 0.6)) * (0.6 + fly); vec4 m = modelViewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = clamp(sz * px / -m.z, 0.0, 26.0); k = mix(0.45 + 0.55 * sin(uT * 0.8 + s * 3.0), pow(0.5 + 0.5 * sin(uT * 1.6 + s * 2.0), 3.0), fly) * smoothstep(1.0, 3.0, -m.z) * smoothstep(60.0, 25.0, -m.z); }', fragmentShader: 'uniform vec3 col; varying float k; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(col, k * pow(max(0.0, 1.0 - r), 1.6)); }' })); this.air.renderOrder = 6; this.air.userData.own = this.air.userData.mat = true; this.air.frustumCulled = false; this.scene.add(this.air);
    if (this.name === 'meadow') this.flies = Array.from({ length: 16 }, () => { const g2 = new T.Group(), c = pick(['#f2708c', '#f5bd3e', '#a585e8', '#5aa9dc', '#ffffff']), w = [-1, 1].map(k => { const h = new T.Group(), b = new Batch(); b.of('leaf'); b.add(ball(1), c, k * 0.13, 0, 0.04, { sx: 0.14, sy: 0.012, sz: 0.11 }); b.add(ball(1), c, k * 0.1, 0, -0.1, { sx: 0.1, sy: 0.012, sz: 0.08 }); b.add(ball(1), '#2b1d26', k * 0.2, 0.006, 0.06, { sx: 0.035, sy: 0.01, sz: 0.035 }); h.add(b.mesh()); g2.add(h); return h; }); g2.userData = { x: rand(-7, 7), z: rand(zEnd, 4), t: rand(0, 9), w }; this.scene.add(g2); return g2; }); else this.flies = [];
  }
  put(f, shadow, mat) { const b = new Batch(); f(b); const m = b.mesh(mat, shadow); this.scene.add(m); return m; }
  glow(col, o) { const m = new T.MeshBasicMaterial(Object.assign({ color: col, transparent: true, opacity: 0.6, depthWrite: false }, o)); m.color.multiplyScalar(1.7); return m; }

  addDynamic(c, th) {
    const e = { c }; let m;
    if (c.look === 'jack') { m = new T.Group(); const base = new Batch(); toy(base); m.add(base.mesh()); function toy(b) { b.add(rbox(2, 0.5, 2, 0.12), '#ff9aa8', 0, -0.25, 0); b.add(rbox(1.7, 0.06, 1.7, 0.03), '#ffe48a', 0, -0.012, 0); b.add(flat('star'), '#8fcdf0', 0, 0, 0, { rx: -Math.PI / 2, s: 0.6, sz: 0.1 }); } const sp = new Batch(); for (let i = 0; i < 7; i++) sp.add(ring(0.14), i % 2 ? '#8fcdf0' : '#fff', 0, i / 7, 0, { rx: Math.PI / 2, sx: 0.55, sy: 0.55, sz: 0.35 }); sp.add(drum(0.85, 0.12, 0.05), '#ffd36b', 0, 1.06, 0); e.spring = sp.mesh(); m.add(e.spring); this.scene.add(m); }
    else if (c.look === 'seesaw') m = this.put(b => { b.add(rbox(c.hw * 2, 0.26, c.hd * 2, 0.12), '#ffb3c1', 0, -0.13, 0, { to: '#e88a9d' }); [-1, 1].forEach(s => { b.add(rbox(1.6, 0.05, c.hd * 2 - 0.4, 0.02), '#ffe48a', s * (c.hw - 1.05), -0.005, 0); b.add(cap(0.1, c.hd * 1.5), '#fff', s * (c.hw - 0.1), -0.05, 0, { rx: Math.PI / 2 }); }); }), this.put(b => { b.add(cone(), '#8fcdf0', c.x, c.y - 0.72, c.z, { sx: 1.1, sy: 1.15, sz: 1.1, to: '#5b98cf' }); });
    else if (c.look === 'table') m = this.addTable(c, e);
    else if (c.look === 'floe') m = this.put(b => { b.of('ice'); b.add(drum(c.r, 0.36, 0.12, c.r * 0.86), '#a9dcf5', 0, 0, 0, { to: '#4fa3d8', glow: 0.12 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; b.add(rbox(0.5, 0.06, 0.09, 0.02), '#e9f8ff', Math.cos(a) * c.r * 0.5, 0.01, Math.sin(a) * c.r * 0.5, { ry: -a }); } }), e.swirl = this.addSwirl(c);
    else if (c.look === 'icewall') m = this.put(b => { b.of('ice'); b.add(rbox(c.hw * 2, c.h, c.hd * 2, 0.35), '#a6dbf5', 0, -c.h / 2, 0, { to: '#4b9fd6', glow: 0.1 }); for (let i = 0; i < 9; i++) b.add(ball(1), pick(PASTELS()), rand(-c.hw + 0.4, c.hw - 0.4), -rand(0.5, c.h - 0.5), c.hd - 0.05, { s: rand(0.12, 0.25) }); [-1.6, -0.5, 0.7, 1.7].forEach(x => b.add(cone(), '#ffffff', x, -0.5, c.hd, { rx: Math.PI, sx: 0.22, sz: 0.16, sy: rand(0.8, 1.6) })); }, true, this.clear(0.9));
    else if (c.look === 'mallow') { m = this.put(b => { b.add(drum(c.r, 1, 0.32), '#fffaf6', 0, 0, 0, { to: '#ffd9e0', m: 'icing' }); [-1, 1].forEach(s => { b.add(ball(1), '#5b3a4a', s * 0.35, -0.42, c.r - 0.03, { sx: 0.08, sy: 0.11, sz: 0.04 }); b.add(ball(1), '#ff9fb2', s * 0.62, -0.58, c.r - 0.12, { sx: 0.13, sy: 0.08, sz: 0.05 }); }); b.add(ring(0.18, Math.PI), '#5b3a4a', 0, -0.52, c.r, { rz: Math.PI, s: 0.13 }); }); e.frost = this.put(b => { b.add(drum(c.r + 0.06, 1.02, 0.3), '#bfeaff', 0, 0.01, 0, { to: '#8fccf2' }); }, false, new T.MeshBasicMaterial({ color: '#9fdcff', transparent: true, opacity: 0.42, depthWrite: false })); }
    else if (c.look === 'archA' || c.look === 'archB') { const pal = c.look === 'archA' ? ['#ff8fb4', '#ffc4d8'] : ['#7fd98a', '#c9f5b8']; this.put(b => { b.add(ring(0.12, Math.PI), pal[0], c.x, c.y - 2.4, c.z, { sx: c.hw, sy: 2.3, sz: 2 }); [-1, 1].forEach(s => b.add(drum(0.3, 2.2, 0.1), pal[0], c.x + s * c.hw, c.y - 2.3, c.z)); for (let i = 0; i < 9; i++) { const a = i / 8 * Math.PI; b.add(ball(1), pal[1], c.x + Math.cos(a) * c.hw, c.y - 2.4 + Math.sin(a) * 2.3, c.z + 0.3, { s: 0.22 }); } b.add(flat('heart'), pal[1], c.x, c.y + 0.3, c.z, { s: 0.6 }); }); m = new T.Mesh(new T.PlaneGeometry(c.hw * 2 - 0.3, 4), this.glow(pal[0], { opacity: 0.1, side: T.DoubleSide })); m.userData.own = m.userData.mat = true; e.fixedY = c.y - 2.3; (this.veils || (this.veils = [])).push(m); this.scene.add(m); }
    else if (c.ghost) { m = this.put(b => L[c.look](b, c, th), false, soft({ vertexColors: true, transparent: true, opacity: 1, emissive: '#d060b0', emissiveIntensity: 0.2 })); m.userData.mat = true; m.receiveShadow = false; }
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
  addFlag(c) { const g = new T.Group(), b = new Batch(); b.of('metal'); b.add(drum(0.05, 1.7, 0.03), '#e8b95a', 0, 1.7, 0); b.add(ball(1), '#ffcf5f', 0, 1.75, 0, { s: 0.11 }); b.add(drum(0.26, 0.12, 0.05), '#ffd9a8', 0, 0.1, 0); g.add(b.mesh()); const f = new T.Mesh(flat('heart'), soft({ color: '#d9cfe0' })); f.scale.set(0.3, 0.3, 0.3); f.userData.mat = true; f.castShadow = true; g.add(f); g.position.set(c.x - Math.min(c.hw - 0.4, 5.6), c.y, c.z); this.scene.add(g); (this.flags = this.flags && this.flags.w === this.w ? this.flags : Object.assign([], { w: this.w })).push({ c, f, up: 0 }); }

  addMachines(w, th) {
    if (!this.flags || this.flags.w !== w) this.flags = Object.assign([], { w });
    this.plates = w.plates.map(p => { this.put(b => { b.add(drum(p.r + 0.16, 0.1, 0.04), '#fff6ea', p.x, p.y + 0.055, p.z); }); const m = this.put(b => { b.add(drum(p.r, 0.22, 0.09), p.star ? '#ffe27a' : '#ff8ea1', 0, 0, 0, { to: p.star ? '#ffb95c' : '#e55f7e' }); b.add(flat(p.star ? 'star' : 'heart'), '#fff', 0, 0, 0, { rx: -Math.PI / 2, s: p.r * 0.48, sz: 0.14 }); }); return { p, m, k: 0 }; });
    this.coins = w.coins.map(c => { const m = this.put(b => { b.of('gloss'); b.add(drum(0.34, 0.12, 0.05), '#ffc93c', 0, 0.06, 0, { glow: 0.35 }); b.add(ring(0.12), '#ffdf7a', 0, 0.06, 0, { rx: Math.PI / 2, s: 0.29, sz: 0.3, glow: 0.35 }); b.add(ring(0.12), '#ffdf7a', 0, -0.06, 0, { rx: Math.PI / 2, s: 0.29, sz: 0.3, glow: 0.35 }); [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([i, j]) => b.add(drum(0.055, 0.16, 0.02), '#8a5030', i * 0.09, 0.08, j * 0.09)); }); return { c, m }; });
    this.sweeps = w.sweepers.map(s => { const m = this.put(b => { for (let k = 0; k < s.arms; k++) { const a = -k * TAU / s.arms, P = (r) => [Math.cos(a) * r, -Math.sin(a) * r]; const bar = (r0, r1, rad, c) => { const [x, z] = P((r0 + r1) / 2); b.add(cylg(), c, x, 0, z, { ry: a, rz: Math.PI / 2, order: 'YXZ', sx: rad, sz: rad, sy: r1 - r0 }); };
          if (s.look === 'whisk') { bar(0.5, s.len * 0.55, 0.13, '#ff9fb0'); for (let q = 0; q < 6; q++) { const [x, z] = P(s.len * 0.76); b.add(ring(0.06), '#e6edf5', x, 0, z, { ry: a, rx: q / 6 * Math.PI, order: 'YXZ', sx: s.len * 0.25, sy: 0.34, sz: 0.7 }); } }
          else if (s.look === 'baton') { for (let q = 0; q < 6; q++) bar(q * s.len / 6, (q + 1) * s.len / 6, 0.2, q % 2 ? '#fff' : '#ff6f91'); const [x, z] = P(s.len); b.add(ball(), '#ffd36b', x, 0, z, { s: 0.36 }); }
          else { for (let q = 0; q < 14; q++) { const [x, z] = P(0.8 + q / 13 * (s.len - 0.8)); b.add(ball(1), q === 13 ? '#fff6c8' : pick(['#ffe27a', '#ffc2dd', '#ffffff']), x, 0, z, { s: 0.14 + q / 13 * 0.24 }); } } }
        b.add(drum(0.55, 0.8, 0.2, 0.7), s.look === 'whisk' ? '#ff9fb0' : '#c3aef2', 0, 0.45, 0); }); return { s, m }; });
    this.hookM = w.hooks.map(h => { const m = this.put(b => { b.add(flat('star'), '#ffe27a', 0, 0, 0, { s: 0.75 }); b.add(ring(0.16), '#fff', 0, -0.85, 0, { s: 0.26 }); }); const halo = new T.Mesh(ring(0.02), this.glow('#fff3bd', { opacity: 0.5 })); halo.userData.mat = true; m.add(halo); m.position.set(h.x, h.y, h.z); return { h, m, halo }; });
    this.burn = w.burners.map(b0 => { const discs = [], g = new T.Group(); this.put(b => b.add(rbox(b0.hw * 2, 0.08, b0.hd * 2, 0.03), '#5b5470', b0.x, b0.y + 0.02, b0.z)); const mat = soft({ color: '#ff5a3c', emissive: '#ff4a14', emissiveIntensity: 1 }); for (let x = -b0.hw + 2.3; x < b0.hw - 1; x += 4.7) for (let z = -b0.hd + 2; z < b0.hd; z += 3.7) [1.5, 1, 0.5].forEach(r => { const m = new T.Mesh(ring(0.1), mat); m.scale.set(r, r, 0.7); m.rotation.x = Math.PI / 2; m.position.set(b0.x + x, b0.y + 0.07, b0.z + z); g.add(m); }); this.scene.add(g); const out = { b: b0, mat }; [-0.5, 0.5].forEach(k => this.lights.push({ x: b0.x + k * b0.hw, y: b0.y + 0.9, z: b0.z, c: new T.Color('#ff6a2a'), i: 30, d: 12, k: () => out.hot || 0 })); return out; });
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
    if (k === 'moon') { this.fx.lamp = this.put(b => { b.add(drum(0.13, 0.05, 0.02), '#ffcf5f', 0, 0.16, 0); b.add(drum(0.15, 0.05, 0.02), '#ffcf5f', 0, -0.12, 0); b.add(ring(0.12), '#ffcf5f', 0, 0.24, 0, { s: 0.08 }); b.add(ball(), '#ffdf9a', 0, 0, 0, { s: 0.13, m: 'glow', glow: 6 }); }, false); this.fx.light = new T.PointLight('#ffc47a', 0, 16, 1.25); this.fx.light.shadow.mapSize.set(512, 512); this.fx.light.shadow.bias = -0.004; this.fx.light.shadow.normalBias = 0.05; this.fx.light.shadow.camera.near = 0.35; this.scene.add(this.fx.light); this.fx.pool = new T.Mesh(new T.TorusGeometry(1, 0.007, 6, 120), this.glow('#ffd98a', { opacity: 0.4 })); this.fx.pool.userData.mat = true; this.fx.pool.rotation.x = Math.PI / 2; this.scene.add(this.fx.pool); this.fx.song = [0, 1, 2].map(() => { const m = new T.Mesh(ring(0.012), this.glow('#9ff0c0')); m.userData.mat = true; m.rotation.x = Math.PI / 2; m.visible = false; this.scene.add(m); return m; }); this.fx.songT = 9; }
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
      if (e.t === 'land') { this.burst('dots', x, y + 0.05, z, Math.min(16, 4 + e.v), { c: dust, sp: 1.2 + e.v * 0.14, up: 0.7, s: 0.12, life: 0.5 }); pl.squash(-Math.min(6, e.v * 0.45)); this.cams[e.p].dipv -= Math.min(2.6, e.v * 0.12); }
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
    const w = this.w, t = this.time += dt; G.uT.value = t; w.players.forEach((p, i) => { if (p.dead) G.uP.value[i].set(0, -99, 0); else G.uP.value[i].set(p.x, p.y, p.z); });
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
      if (c.ghost) { m.material.opacity = 0.1 + c.ghost.a * 0.88; m.material.emissiveIntensity = 0.10 + Math.sin(t * 3 + c.z) * 0.04; m.rotation.y = Math.sin(t * 0.4 + c.z) * 0.2; }
      if (e.z) { const a = c.mover.sleep > 0; e.z.visible = a; e.z.position.set(x + 0.5, y + 0.9 + Math.sin(t * 2) * 0.1, z + 0.6); }
      if (c.look === 'ladybug') { const go = Math.sign(c.x - c.px) * Math.min(1, Math.abs(c.x - c.px) / 0.02); m.rotation.y = lerp(m.rotation.y, go * 1.35, Math.min(1, dt * 5)); m.position.y += Math.sin(t * 6) * 0.02; }
      if (e.need) { e.need.visible = c.effort > 0 && !c.moving && c.weight > 1; e.need.position.set(x, y + 0.9 + Math.sin(t * 7) * 0.1, z); }
    }
    for (const f of this.flags) { f.up = lerp(f.up, f.c.lit ? 1 : 0, Math.min(1, dt * 6)); f.f.position.set(0.28, 0.55 + f.up * 0.75, 0); f.f.rotation.y = Math.sin(t * 2 + f.c.z) * 0.4 + (1 - f.up) * 0; if (f.c.lit && !f.on) { f.on = true; f.f.material.color.set('#ff5f86'); } }
    for (const q of this.plates) { q.k = lerp(q.k, q.p.down ? 1 : 0, Math.min(1, dt * 18)); q.m.position.set(q.p.x, q.p.y + 0.22 - q.k * 0.14, q.p.z); }
    for (const c of this.coins) { c.m.visible = !c.c.got; c.m.position.set(c.c.x, c.c.y + Math.sin(t * 2.4 + c.c.x) * 0.09, c.c.z); c.m.rotation.set(Math.PI / 2, 0, t * 2 + c.c.z); }
    for (const s of this.sweeps) { s.m.position.set(s.s.x, s.s.y + s.s.th, s.s.z); s.m.rotation.y = -s.s.a; }
    for (const h of this.hookM) { h.m.rotation.y = Math.sin(t * 1.4) * 0.4; h.halo.scale.setScalar(1.2 + Math.sin(t * 3) * 0.12); h.halo.material.opacity = h.h.by ? 0.15 : 0.6; }
    for (const b of this.burn) { const hot = b.b.cool <= 0 ? 1 : b.b.cool < 1.5 ? 0.35 + 0.35 * Math.sin(t * 20) : 0; b.hot = lerp(b.hot || 0, hot, Math.min(1, dt * 8)); b.mat.emissiveIntensity = b.hot * 5 * (0.9 + 0.2 * Math.sin(t * 5)); b.mat.color.set('#9fdcf7').lerp(new T.Color('#ff5a3c'), b.hot); if (b.hot > 0.7 && Math.random() < dt * 14) this.dots.add({ x: b.b.x + (Math.random() - 0.5) * b.b.hw * 2, y: b.b.y + 0.1, z: b.b.z + (Math.random() - 0.5) * b.b.hd * 2, vy: 1.2, s: 0.1, life: 0.9, c: '#ffc18a' }); }
    for (const d of this.dials) { const on = d.d.t > 0, k = Math.max(d.d.charge, on ? 1 : 0); d.halo.scale.setScalar(0.7 + k * 0.9); d.halo.material.color.set(on ? '#ffe27a' : '#ffffff'); if (d.d.kind === 'light') { const o = 0.55 + k * 0.6; d.m.scale.set(o, 1.5 - k * 0.5, o); d.m.position.y = d.y; } else if (d.d.kind === 'song') d.m.rotation.z = on ? Math.sin(t * 9) * 0.4 : Math.sin(t) * 0.05; else { d.m.position.y = d.y + (on ? Math.abs(Math.sin(t * 9)) * 0.07 : 0); if (d.d.kind === 'heat' && k > 0.2 && Math.random() < dt * 20) this.dots.add({ x: d.d.x + (Math.random() - 0.5), y: d.d.y + 1.5, z: d.d.z, vy: 1.4, s: 0.2, life: 1, c: '#fff' }); if (d.d.kind === 'cold' && k > 0.2 && Math.random() < dt * 20) this.stars.add({ x: d.d.x + (Math.random() - 0.5) * 2, y: d.d.y + 2, z: d.d.z + 0.5, vy: -0.4, s: 0.1, life: 1, c: '#c9efff' }); } }
    const e = this.exit; e.heart.rotation.y = t * 1.2; e.heart.position.y = 3 + Math.sin(t * 1.8) * 0.16; e.heart.scale.setScalar(1 + (w.exit.count || 0) * 0.12); e.rings.forEach((r, i) => { r.position.y = 0.08 + ((t * 0.35 + i / 3) % 1) * 1.6; r.material.opacity = 0.75 * (1 - ((t * 0.35 + i / 3) % 1)); });
    for (const b of this.belts) b.ms.forEach((m, i) => { const n = b.ms.length, u = (((i / n + t * b.c.conv[0] / (b.c.hw * 2)) % 1) + 1) % 1; m.position.set(b.c.x - b.c.hw + 0.5 + u * (b.c.hw * 2 - 1), b.c.y + 0.012, b.c.z); });
    for (const f of this.flies) { const d = f.userData; d.t += dt; f.position.set(d.x + Math.sin(d.t * 0.7) * 2, groundUnder(w, d.x, d.z) + 1.3 + Math.sin(d.t * 1.9) * 0.4, d.z + Math.cos(d.t * 0.5) * 2); f.rotation.y = d.t * 0.7; d.w.forEach((h, i) => { h.rotation.z = (i ? 1 : -1) * Math.sin(d.t * 16) * 0.8; }); }
        this.syncPlayers(al, dt, t, extra || {}); this.dots.update(dt); this.hearts.update(dt); this.stars.update(dt);
  }
  syncPlayers(al, dt, t, extra) {
    const w = this.w;
    w.players.forEach((p, i) => {
      const m = this.plush[i], g = m.root; g.visible = !p.dead; const jump = Math.hypot(p.x - p.ox, p.y - p.oy, p.z - p.oz) > 3; g.position.set(jump ? p.x : lerp(p.ox, p.x, al), jump ? p.y : lerp(p.oy, p.y, al), jump ? p.z : lerp(p.oz, p.z, al)); if (extra.fix) { const f = extra.fix[i]; g.position.x += f[0]; g.position.y += f[1]; g.position.z += f[2]; }
      let d = p.yaw - p.oyaw; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.y = p.oyaw + d * al;
      m.pose({ vx: p.vx, vy: p.vy, vz: p.vz, ground: !!p.ground, power: p.power && !!w.powers && w.powers !== 'ribbon', hug: p.hug, push: p.pushing, stun: p.stun > 0, zip: p.zip, hooked: !!p.hooked, dance: extra.dance }, dt);
      if (extra.dance) g.rotation.y += Math.sin(t * 2 + i) * 0.3;
      const y = groundUnder(w, g.position.x, g.position.z, g.position.y + 0.1, p); const b = this.blobs[i]; b.visible = !p.dead && y > -900; b.position.set(g.position.x, y + 0.035, g.position.z); const hgt = g.position.y - y; b.scale.setScalar(clamp(1.15 - hgt * 0.05, 0.6, 1.15)); b.material.opacity = clamp(0.2 + hgt * 0.06, 0.2, 0.42);
      const foot = Math.floor(m.gait / Math.PI); if (foot !== m.foot) { m.foot = foot; if (p.ground && m.speed > 1.2 && this.onstep) this.onstep(i, p.ground.look || ''); }
      if (p.ground && Math.hypot(p.vx, p.vz) > 4.5 && Math.random() < dt * 9) this.dots.add({ x: p.x, y: p.y + 0.06, z: p.z, vy: 0.5, s: 0.09, life: 0.4, c: '#ffffff' });
      const fx = Math.sin(g.rotation.y), fz = Math.cos(g.rotation.y);
      if (p.puffing) for (let k = 0; k < 2; k++) { const sp = 7 + Math.random() * 4, a = (Math.random() - 0.5) * 0.7; const vx = (fx * Math.cos(a) - fz * Math.sin(a)) * sp, vz = (fz * Math.cos(a) + fx * Math.sin(a)) * sp; this[i ? 'dots' : (Math.random() < 0.4 ? 'stars' : 'dots')].add({ x: p.x + fx * 0.4, y: p.y + 0.75, z: p.z + fz * 0.4, vx, vz, vy: (Math.random() - 0.6) * 1.2, drag: 1.1, s: i ? 0.2 + Math.random() * 0.14 : 0.13 + Math.random() * 0.1, life: 0.75, c: i ? pick2(['#ffb35c', '#ff8a5c', '#ffe0a8']) : pick2(['#dff6ff', '#a9e2fb', '#ffffff']) }); }
      if (this.fx.mag) { const q = this.fx.mag[i]; q.visible = !p.dead; q.position.set(g.position.x + fx * 0.34, g.position.y + (p.power ? 0.72 : 0.42), g.position.z + fz * 0.34); q.rotation.set(p.power ? Math.PI / 2 : 0, g.rotation.y, p.power ? Math.PI : 0, 'YXZ'); if (p.beam && Math.random() < dt * 60) { const c = p.beam.c, u = Math.random(), a = [p.x, p.y + 0.7, p.z], b2 = [c.x, c.y - c.h / 2, c.z], dir = i ? 1 : -1, L2 = Math.hypot(b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]) || 1; this.dots.add({ x: lerp(a[0], b2[0], u), y: lerp(a[1], b2[1], u), z: lerp(a[2], b2[2], u), vx: (b2[0] - a[0]) / L2 * 7 * dir, vy: (b2[1] - a[1]) / L2 * 7 * dir, vz: (b2[2] - a[2]) / L2 * 7 * dir, drag: 0, s: 0.13, life: 0.35, c: i ? '#9af0a8' : '#ff8fb0' }); } }
      if (i === 0 && this.fx.lamp) { const on = p.lit; const q = this.fx; q.k = lerp(q.k || 0, on ? 1 : 0, Math.min(1, dt * 9)); q.lamp.position.set(g.position.x + fx * 0.3, g.position.y + 0.55 + q.k * 0.75, g.position.z + fz * 0.3); q.lamp.visible = !p.dead; q.lamp.scale.setScalar(1 + q.k * 0.3); q.light.position.set(g.position.x + fx * 0.3, g.position.y + 1.7 + q.k * 0.5, g.position.z + fz * 0.3 + 0.2); q.light.intensity = 4 + q.k * 30 + Math.sin(t * 11) * q.k * 0.5; q.pool.position.set(g.position.x, (y > -900 ? y : p.y) + 0.06, g.position.z); q.pool.scale.setScalar(Math.max(0.01, q.k * w.lightR)); q.pool.visible = q.k > 0.02 && !p.dead; }
    });
    if (this.fx.song) { const q = this.fx; q.songT += dt; q.song.forEach((m, i) => { const u = (q.songT - i * 0.12) / 0.9; m.visible = u > 0 && u < 1; if (m.visible) { m.position.set(...q.songAt); m.scale.setScalar(0.5 + u * 16); m.material.opacity = 0.7 * (1 - u); } }); }
    if (this.fx.ribbon) { const { m, n } = this.fx.ribbon, [a, b] = this.plush.map(q => q.root.position), pos = m.geometry.attributes.position, d = a.distanceTo(b), sag = Math.max(0, (w.tether - d) * 0.28), show = !w.players.some(p => p.dead); m.visible = show; if (show) { for (let i = 0; i <= n; i++) { const u = i / n, x = lerp(a.x, b.x, u), z = lerp(a.z, b.z, u) + Math.sin(u * 9 + t * 2) * 0.05 * sag; let y = lerp(a.y, b.y, u) + 0.42 - Math.sin(u * Math.PI) * sag; y = Math.max(y, Math.min(a.y, b.y) + 0.06); const hw = 0.055; pos.setXYZ(i * 2, x, y + hw, z); pos.setXYZ(i * 2 + 1, x + 0.02, y - hw, z + 0.02); } pos.needsUpdate = true; m.material.color.set(d > w.tether - 0.4 ? '#ff4f7c' : '#ff9ab8'); } }
  }

  /* ---------- cameras ---------- */
  zoneFor(c, p) { // with a little give at the edges, so standing on the line does not flicker
    const z = p.z, k = c.zone; if (k && z < k.z0 + 0.8 && z > k.z1 - 0.8) return k; return this.w.views.find(q => z <= q.z0 && z > q.z1) || null;
  }
  // The way the stick points. Keeps its meaning while it is held, even when the camera swings round meanwhile.
  heading(i, x, z) {
    const c = this.cams[i], on = Math.hypot(x, z) > 0.2; if (!on) { c.stick = null; c.held = c.goal || 0; } else { const a = Math.atan2(x, z); if (c.stick === null || c.stick === undefined) { c.stick = a; c.held = c.goal || 0; } else if (Math.abs(turnTo(c.stick, a)) > 0.6 || c.flow) { c.stick = a; c.held = c.goal || 0; } } return c.held + c.yaw;
  }
  setMode(i, m) { const c = this.cams[i]; c.mode = m; c.yaw = c.pitch = 0; c.stick = null; c.goal = 0; }
  follow(i, dt, orbit, aspect) {
    const c = this.cams[i], g = this.plush[i].root.position, p = this.w.players[i], snap = c.snap, ease = r => snap ? 1 : 1 - Math.exp(-dt * r), k = ease(7), ky = ease(p.ground ? 7 : 3.2), sp = Math.hypot(p.vx, p.vz), calm = this.calm ? 0 : 1;
    if (!p.dead || snap) { c.look.x = lerp(c.look.x, g.x, k); c.look.z = lerp(c.look.z, g.z, k); c.look.y = lerp(c.look.y, g.y, Math.abs(g.y - c.look.y) > 3 ? k : ky); }
    // which way of looking: the place decides, unless the player has picked one
    if (!p.dead || snap) c.zone = c.mode ? null : this.zoneFor(c, p); const q = c.zone, e0 = Object.assign({}, EYE[c.mode === 2 ? 'eyes' : c.mode === 1 ? 'close' : q ? q.kind : 'behind'], q || {}); c.flow = !!q && q.kind === 'round'; if (c.flow) e0.yaw = lerp(1.35, -1.35, clamp((q.z0 - g.z) / (q.z0 - q.z1), 0, 1)); if (q && q.kind === 'finale' && !c.stick) e0.yaw += Math.sin(this.time * 0.25) * 0.25; c.goal = e0.yaw;
    const v = c.v, r = ease(c.flow ? 3 : 2.3); v.yaw = lerp(v.yaw, v.yaw + turnTo(v.yaw, e0.yaw), r); for (const f of ['el', 'far', 'up', 'fov', 'ahead']) v[f] = lerp(v[f], e0[f], r); v.lead = lerp(v.lead || 0, e0.lead || 0, r); const at = q && q.at; v.at = lerp(v.at || 0, at ? 1 : 0, r); if (at) c.atp = at;
    // looking round: right stick, dragging, and in the two chosen views also the way you walk
    c.yaw += (orbit.x || 0) * dt * 2.4 + (orbit.tx || 0); c.pitch = clamp(c.pitch + (orbit.y || 0) * dt * 1.6 + (orbit.ty || 0), c.mode === 2 ? -1.1 : -0.3, c.mode === 2 ? 1.2 : 0.7); const free = !orbit.x && !orbit.y && !orbit.tx && !orbit.ty && !orbit.keep;
    if (c.mode === 2) { c.yaw -= (orbit.sx || 0) * dt * 1.9; if (free) c.pitch = lerp(c.pitch, !p.ground && p.vy < 2 ? 0.55 : 0.08, 1 - Math.exp(-dt * (p.ground ? (sp > 2 ? 1.5 : 0) : 3))); }
    else if (c.mode === 1) { if (sp > 2 && p.ground && (orbit.sz || 0) < 0.5) { const d = turnTo(c.yaw, Math.atan2(-p.vx, -p.vz)); if (Math.abs(d) < 2.4) c.yaw += d * Math.min(1, dt * 1.5); } if (free && sp > 2) c.pitch -= c.pitch * Math.min(1, dt * 0.7); }
    else if (free && sp > 3) { const back = Math.min(1, dt * 0.7); c.yaw -= turnTo(0, c.yaw) * back; c.pitch -= c.pitch * back; }
    // springs: a dip on landing, a breath of movement, a wider lens at speed
    c.dipv += (-c.dip * 130 - c.dipv * 15) * Math.min(dt, 0.033); c.dip += c.dipv * Math.min(dt, 0.033); c.rush = lerp(c.rush || 0, clamp((Math.hypot(sp, Math.min(0, p.vy)) - 7) / 10, 0, 1), ease(4)); c.shake = Math.max(0, c.shake - dt); const sh = c.shake * 0.5 * calm, t = this.time, yaw = v.yaw + c.yaw, cam = c.cam; c.h = yaw;
    if (c.mode === 2) { // from between the ears
      const pl = this.plush[i], f = 0.33, bob = Math.sin(pl.gait * 2) * 0.03 * Math.min(1, pl.speed / 5) * calm, s = pl.root.scale.y; if (!p.dead) pl.root.rotation.y = yaw + Math.PI; const fx = -Math.sin(yaw), fz = -Math.cos(yaw); c.dist = 0.4; c.pos.set(g.x + fx * f, g.y + 0.93 * s + bob + c.dip * 0.4 * calm, g.z + fz * f); cam.position.copy(c.pos); const cp = Math.cos(c.pitch); cam.lookAt(c.pos.x + fx * cp, c.pos.y - Math.sin(c.pitch), c.pos.z + fz * cp);
    } else {
      const wide = aspect > 1.5 ? 0.92 : aspect < 0.75 ? 1.18 : 1.02, el = clamp(v.el + c.pitch, 0.04, 1.42), far = v.far * (c.mode ? 1 : wide), A = c.atp || [0, 0, 0], tx = lerp(c.look.x, A[0], v.at), ty = lerp(c.look.y, A[1], v.at) + v.up, tz = lerp(c.look.z, A[2], v.at) - v.lead * (1 - v.at);
      const dir = V(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el)), room = v.at > 0.5 ? far : this.clearance(tx, ty, tz, dir, far, c.mode ? 1.6 : 2.6); c.dist = snap ? room : room < c.dist ? lerp(c.dist, room, 1 - Math.exp(-dt * 16)) : lerp(c.dist, room, 1 - Math.exp(-dt * 3));
      // squeezed against a wall: look from higher up instead of from inside the wall
      const lift = Math.max(0, 1 - c.dist / far) * 1.6; c.pos.set(tx + dir.x * c.dist, ty + dir.y * c.dist + lift, tz + dir.z * c.dist);
      c.fly = Math.max(0, (c.fly || 0) - dt / 3.6 * (orbit.skip ? 5 : 1)); const e = c.fly * c.fly * (3 - 2 * c.fly), hand = calm * 0.035; // fly: the opening shot, back through the world to the two of them
      cam.position.copy(c.pos).add(V((Math.random() - 0.5) * sh + 5 * e + Math.sin(t * 0.7) * hand, (Math.random() - 0.5) * sh + 8.5 * e + Math.sin(t * 0.9 + 1) * hand + c.dip * calm, -36 * e)); cam.lookAt(tx - Math.sin(yaw) * v.ahead * (1 - v.at), ty + 0.1 - 1.5 * e + c.dip * calm * 0.6, tz - Math.cos(yaw) * v.ahead * (1 - v.at) - 52 * e);
    }
    cam.near = c.mode === 2 ? 0.06 : 0.1; cam.aspect = aspect; cam.fov = v.fov + (aspect < 0.75 ? 9 : 0) + c.rush * 7 * calm; cam.updateProjectionMatrix(); c.snap = false;
  }
  // Split screen melts into one picture where both have to work as one. halves: the two views, W, H: the window.
  together(dt, halves, W, H) {
    const [a, b] = this.cams, [p, q] = this.w.players, z = a.zone, apart = Math.hypot(p.x - q.x, p.z - q.z), ok = z && z.share && b.zone === z && !a.fly && !b.fly && !a.mode && !b.mode && !(p.dead && q.dead) && (z.at || apart < (this.join ? 13 : 11)) && Math.abs(p.y - q.y) < 6;
    this.apart = ok ? 0 : (this.apart || 0) + dt; this.join = clamp(this.join + (this.apart < 0.35 && (ok || this.join) ? dt / 1.1 : -dt / 0.8), 0, 1); const k = this.join * this.join * (3 - 2 * this.join); this.joined = this.join >= 1; if (!this.join) return;
    if (ok) this.jz = z; const s = Object.assign({}, EYE[this.jz.kind], this.jz), asp = W / H, A = s.at, yaw = s.yaw + turnTo(0, a.yaw + b.yaw) * 0.5, el = clamp(s.el + (a.pitch + b.pitch) / 2, 0.04, 1.42), far = Math.max(s.far * (asp < 0.75 ? 1.25 : 0.92), apart * (asp < 1 ? 1.5 : 0.95) + 5.5), mx = A ? A[0] : (a.look.x + b.look.x) / 2, my = (A ? A[1] : (a.look.y + b.look.y) / 2) + s.up, mz = A ? A[2] : (a.look.z + b.look.z) / 2 - (s.lead || 0);
    const S = this.sc || (this.sc = new T.PerspectiveCamera()); S.position.set(mx + Math.sin(yaw) * Math.cos(el) * far, my + Math.sin(el) * far, mz + Math.cos(yaw) * Math.cos(el) * far); S.lookAt(mx - Math.sin(yaw) * s.ahead * (A ? 0 : 1), my + 0.1, mz - Math.cos(yaw) * s.ahead * (A ? 0 : 1)); S.fov = s.fov + (asp < 0.75 ? 9 : 0); S.aspect = asp; S.near = 0.1; S.far = 400;
    this.cams.forEach((c, i) => { const h = halves[i], cam = c.cam; if (this.joined) { if (!i) { cam.position.copy(S.position); cam.quaternion.copy(S.quaternion); S.clearViewOffset(); S.updateProjectionMatrix(); cam.projectionMatrix.copy(S.projectionMatrix); } return; }
      cam.position.lerp(S.position, k); cam.quaternion.slerp(S.quaternion, k); S.setViewOffset(W, H, h.x, h.y, h.w, h.h); const m = cam.projectionMatrix.elements, n = S.projectionMatrix.elements; for (let j = 0; j < 16; j++) m[j] = lerp(m[j], n[j], k); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); });
    if (this.joined) { const cam = a.cam; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }
  }
  clearance(x, y, z, d, far, least) { // nearest wall between the player and the camera
    let best = far;
    for (const c of this.w.cols) {
      if (!c.on || c.oneWay || c.h < 1.2 || c.crate) continue; const hw = (c.shape === 'cyl' ? c.r : c.hw) + 0.25, hd = (c.shape === 'cyl' ? c.r : c.hd) + 0.25, lo = [c.x - hw, c.y - c.h - 0.2, c.z - hd], hi = [c.x + hw, c.y + 0.2, c.z + hd], o = [x, y, z], v = [d.x, d.y, d.z]; let a = 0, b = far, ok = true;
      for (let i = 0; i < 3 && ok; i++) { if (Math.abs(v[i]) < 1e-6) { ok = o[i] > lo[i] && o[i] < hi[i]; continue; } let t0 = (lo[i] - o[i]) / v[i], t1 = (hi[i] - o[i]) / v[i]; if (t0 > t1) [t0, t1] = [t1, t0]; a = Math.max(a, t0); b = Math.min(b, t1); if (a > b) ok = false; }
      if (ok && a < best && a > 0.05) best = a;
    }
    return Math.max(least, best - 0.15);
  }
  lamplight(o) { // the nearest few lamps shine, fading in and out as you pass
    if (!this.lamps.length) return; const l = this.lights.map(q => { const d = Math.hypot(q.x - o.x, q.z - o.z + 3); return [d, q]; }).sort((a, b) => a[0] - b[0]); const edge = l[this.lamps.length] ? l[this.lamps.length][0] : 99;
    this.lamps.forEach((p, i) => { const e = l[i]; if (!e) { p.intensity = 0; return; } const [d, q] = e; p.position.set(q.x, q.y, q.z); p.color.copy(q.c); p.distance = q.d; p.intensity = q.i * (q.k ? q.k() : 1) * clamp((edge - d) / 2.5, 0, 1) * (0.94 + 0.06 * Math.sin(this.time * 7 + q.x)); });
  }
  render(views, W, H) { // views: [{i, x, y, w, h}] in CSS pixels from the top left
    this.stage.size(W, H, views);
    for (const v of views) {
      const c = this.cams[v.i], self = c.mode === 2 && !this.joined ? this.plush[v.i].own : []; self.forEach(m => { m.visible = false; }); const o = this.joined ? c.look.clone().lerp(this.cams[1].look, 0.5) : c.look; this.aim(o, c.h, c.v.el); this.focus.z = c.mode === 2 ? 0.3 : 3.2; for (const m of this.veils) m.visible = c.look.z > m.position.z + 0.3 && c.cam.position.z > m.position.z + 1; this.lamplight(o); this.sky.position.copy(c.cam.position); this.skyBits.position.set(c.cam.position.x, c.cam.position.y * 0.6, c.cam.position.z);
      this.airU.px.value = v.h * this.stage.d / (2 * Math.tan(c.cam.fov * Math.PI / 360)); c.cam.updateMatrixWorld(); if (this.liquid) this.stage.mirror(this.scene, c.cam, v, this.liquid, this.lawn.concat(this.air, this.blobs, this.dots.mesh)); this.stage.draw(this.scene, c.cam, v, H, LITE ? this.sun2 : this.sun); self.forEach(m => { m.visible = true; });
    }
  }
}
const pick2 = a => a[Math.floor(Math.random() * a.length)];
function groundUnder(w, x, z, y, me) { let best = -999; if (y === undefined) y = 99; for (const c of w.cols) { if (!c.on) continue; const t = Sim.topAt(c, x, z, 0.1); if (t !== null && t <= y + 0.15 && t > best) best = t; } if (me) { const o = w.players[1 - me.i], t = o.dead ? null : Sim.topAt(o.col, x, z, 0); if (t !== null && t <= y + 0.1 && t > best) best = t; } return best; }
root.View = Object.assign(View, { VIEWS });
})(window);
