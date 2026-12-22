/* Light. Materials with real surface detail, soft sun shadows, and the camera work that happens after the scene is drawn:
 * contact shadows, light shafts, depth of field, bloom and film colour. */
(function (root) {
'use strict';
const T = THREE, V3 = (x, y, z) => new T.Vector3(x, y, z);
// Phones and tablets get the same picture from cheaper parts: one texture read per surface instead of three, still things throw their
// shadow once instead of every frame, fewer corners on round shapes. #lite and #full in the address force one or the other.
const LITE = /lite/.test(location.hash) || (!/full/.test(location.hash) && matchMedia('(pointer: coarse)').matches);

/* ---------- surfaces ----------
 * Every piece of geometry carries a small tag (attribute mt): what it is made of, roughness, metal (or glow when negative), texture scale.
 * layer: detail texture, bump, sheen (cloth fuzz), thru (light shining through), albedo variation, rough, scale (tiles per metre), metal */
const KINDS = [
  ['clay', 0, 0.35, 0.05, 0.05, 0.5, 0.55, 0.5], ['plastic', 0, 0.06, 0, 0.05, 0.15, 0.26, 0.4], ['felt', 1, 0.7, 0.55, 0.1, 0.7, 0.95, 1.1], ['knit', 2, 1.3, 0.5, 0.05, 1, 0.95, 1.2],
  ['wood', 3, 0.5, 0, 0, 1, 0.5, 0.42], ['turf', 4, 1.2, 0.3, 0.2, 1, 0.95, 0.5], ['rock', 5, 1.3, 0, 0, 1, 0.85, 0.3], ['biscuit', 6, 1.3, 0.05, 0.05, 1, 0.8, 0.45],
  ['icing', 7, 0.5, 0.05, 0.3, 0.3, 0.38, 0.4], ['bark', 8, 1.6, 0, 0, 1, 0.9, 0.5], ['weave', 9, 1.6, 0.1, 0.05, 1, 0.7, 0.55], ['fur', 10, 0.4, 0.7, 0.2, 0.5, 0.95, 1.4],
  ['metal', 11, 0.25, 0, 0, 0.5, 0.3, 0.5], ['paper', 12, 0.4, 0.1, 0.1, 0.5, 0.9, 0.7], ['carpet', 13, 1.5, 0.5, 0.1, 1, 0.98, 0.7], ['cloud', 14, 0.7, 0.35, 0.75, 0.25, 1, 0.12],
  ['gloss', 0, 0.02, 0, 0.35, 0.1, 0.1, 0.4], ['ice', 7, 0.35, 0, 0.8, 0.4, 0.08, 0.5], ['leaf', 1, 0.3, 0.1, 0.9, 0.6, 0.55, 0.5], ['gingham', 1, 0.5, 0.3, 0.1, 0.6, 0.95, 1.4], ['glow', 0, 0, 0, 0, 0, 0.6, 0.4], ['tiles', 0, 0.05, 0, 0.05, 0.2, 0.16, 0.3],
];
const KIND = {}; KINDS.forEach((k, i) => { KIND[k[0]] = i; });
const tag = (kind, o) => { const i = KIND[kind], k = KINDS[i]; if (!k) throw new Error('no such surface: ' + kind); return [i + 32 * ((o && o.axis) || 0), o && o.rough !== undefined ? o.rough : k[6], o && o.glow ? -o.glow : k[0] === 'metal' ? 1 : 0, k[7] * ((o && o.tex) || 1)]; };

// Shared by every material, by reference.
const G = { uT: { value: 0 }, uDet: { value: null }, uSun: { value: V3(0, 1, 0) }, uSunC: { value: new T.Color(1, 1, 1) }, uTaps: { value: 14 }, uHaze: { value: new T.Color(1, 1, 1) }, uGlare: { value: new T.Color(1, 1, 1) }, uHz: { value: new T.Vector4(0.004, 0, 0.1, 0) }, uP: { value: [V3(0, -99, 0), V3(0, -99, 0)] }, uNear: { value: 34 }, uSoft: { value: 0.055 }, uWarm: { value: 1 }, uRim: { value: 1 } };

const f1 = x => { const s = String(x); return /[.e]/.test(s) ? s : s + '.0'; };
const COMMON = `
uniform float uT; uniform vec3 uSun; uniform vec3 uSunC; uniform int uTaps; uniform vec3 uHaze; uniform vec3 uGlare; uniform vec4 uHz; uniform float uNear; uniform float uSoft; uniform float uRim;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec2 vogel(int i, float n, float a){ float r = sqrt((float(i) + 0.5) / n), t = float(i) * 2.39996323 + a; return r * vec2(cos(t), sin(t)); }
vec3 hazed(vec3 c, vec3 dir, float len, float camY){
  float h = camY + dir.y * len, k = uHz.x * len * (1.0 + uHz.z * exp(-max(h - uHz.y, 0.0) * 0.35) * 3.0);
  float a = 1.0 - exp(-k * k - k * 0.35), g = pow(max(dot(dir, uSun), 0.0), 6.0);
  return mix(c, uHaze + uGlare * g, a); }`;
const SHADOW = `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
float dep(sampler2D m, vec2 u){ return unpackRGBAToDepth(texture2D(m, u)); }
#ifdef LITE
// Four looks at the corners of a small square, blended by where in it we are: a soft edge without any speckle.
float soft(sampler2D m, vec3 c, vec2 cell){ vec2 g = c.xy / cell - 0.5, i = floor(g), f = smoothstep(0.0, 1.0, g - i); vec4 k = vec4(step(c.z, dep(m, (i + vec2(0.5, 0.5)) * cell)), step(c.z, dep(m, (i + vec2(1.5, 0.5)) * cell)), step(c.z, dep(m, (i + vec2(0.5, 1.5)) * cell)), step(c.z, dep(m, (i + vec2(1.5, 1.5)) * cell))); return mix(mix(k.x, k.y, f.x), mix(k.z, k.w, f.x), f.y); }
float sunShadow(float nl){ // the near map only holds what moves, the far one all that stands still
  vec3 a = vDirectionalShadowCoord[0].xyz, b = vDirectionalShadowCoord[1].xyz; float s = 1.0, f = 1.0;
  if (b.x > 0.0 && b.x < 1.0 && b.y > 0.0 && b.y < 1.0 && b.z < 1.0) { b.z += directionalLightShadows[1].shadowBias; f = soft(directionalShadowMap[1], b, vec2(0.0016, 0.0008)); }
  if (max(abs(a.x - 0.5), abs(a.y - 0.5)) < 0.49) { a.z += directionalLightShadows[0].shadowBias * (1.0 + 2.5 * (1.0 - nl)); s = soft(directionalShadowMap[0], a, vec2(0.0021)); }
  return min(s, f);
}
#else
float sunShadow(float nl){
  vec3 a = vDirectionalShadowCoord[0].xyz, b = vDirectionalShadowCoord[1].xyz; float ang = ign(gl_FragCoord.xy) * 6.2832, n = float(uTaps);
  float e = max(abs(a.x - 0.5), abs(a.y - 0.5)), k = 1.0 - smoothstep(0.40, 0.485, e), near = 1.0, far = 1.0;
  if (k > 0.0) {
    a.z += directionalLightShadows[0].shadowBias * (1.0 + 2.5 * (1.0 - nl)); float span = 150.0, bs = 0.0, bn = 0.0, w = 1.0 / uNear;
    for (int i = 0; i < 7; i++) { float d = dep(directionalShadowMap[0], a.xy + vogel(i, 7.0, ang) * 0.42 * w); if (d < a.z) { bs += d; bn += 1.0; } }
    if (bn > 0.0) { float pen = clamp((a.z - bs / bn) * span * uSoft, 0.028, 0.75) * w; near = 0.0; for (int i = 0; i < uTaps; i++) near += step(a.z, dep(directionalShadowMap[0], a.xy + vogel(i, n, ang) * pen)); near /= n; }
  }
  if (k < 1.0 && b.x > 0.0 && b.x < 1.0 && b.y > 0.0 && b.y < 1.0 && b.z < 1.0) { b.z += directionalLightShadows[1].shadowBias; far = 0.0; for (int i = 0; i < 6; i++) far += step(b.z, dep(directionalShadowMap[1], b.xy + vogel(i, 6.0, ang) * 0.0022)); far /= 6.0; }
  return mix(far, near, k);
}
#endif
#else
float sunShadow(float nl){ return 1.0; }
#endif`;
const DIRLOOP = /#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?#pragma unroll_loop_end\s*#endif/;
const SUNLOOP = `
float gSun = 1.0;
#if NUM_DIR_LIGHTS > 0
  if (receiveShadow) gSun = sunShadow(saturate(dot(geometryNormal, directionalLights[0].direction)));
  directLight.direction = directionalLights[0].direction; directLight.color = directionalLights[0].color * gSun; directLight.visible = true;
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`;
const TABLE = `const vec4 KA[${KINDS.length}] = vec4[](${KINDS.map(k => `vec4(${[k[1], k[2], k[3], k[4]].map(f1)})`).join(',')});\nconst float KB[${KINDS.length}] = float[](${KINDS.map(k => f1(k[5])).join(',')});`;

/* Turns a standard material into one of ours. o.fur: shells. o.grass: blades that bend. o.liquid: handled in view.js through o.body. */
function tune(m, o) {
  o = o || {}; const mode = o.fur ? 'fur' : o.grass ? 'grass' : 'std';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, o.uniforms || {});
    s.vertexShader = `${TABLE}\nflat varying vec4 vKa; flat varying float vKb; attribute vec4 mt; varying vec4 vMt; varying vec3 vPo; varying vec3 vNo; varying vec3 vWp; varying float vK; uniform float uT; uniform vec3 uP[2];\n` + s.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vMt = mt; { int kd = int(mod(mt.x + 0.5, 32.0)); vKa = KA[kd]; vKb = KB[kd]; } vPo = position; vNo = normal; vK = 0.0;
        ${o.fur ? `vK = (float(gl_InstanceID) + 1.0) / ${f1(o.fur)}; transformed += (normal + vec3(0.0, -0.45, 0.0) * vK * vK) * vK * ${f1(o.len || 0.036)};` : ''}
        ${o.grass ? `vK = position.y; vec3 gw = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float gs = sin(gw.x * 0.35 + gw.z * 0.22 + uT * 1.5) * 0.5 + sin(gw.x * 1.1 - gw.z * 0.8 + uT * 2.6) * 0.28;
          vec2 lean = vec2(0.10 + gs * 0.16, gs * 0.09); for (int i = 0; i < 2; i++) { vec3 d = gw - uP[i]; float q = max(0.0, 1.0 - length(d.xz) / 0.75) * step(abs(d.y), 0.7); lean += normalize(d.xz + 0.001) * q * 1.1; }` : ''}
        ${o.sway ? 'if (mod(mt.x, 32.0) > 17.5 && mod(mt.x, 32.0) < 18.5) transformed += vec3(sin(uT * 1.3 + position.z * 0.6 + position.y * 0.5), 0.5 * sin(uT * 1.9 + position.x * 0.8), cos(uT * 1.1 + position.x * 0.5)) * 0.05;' : ''}`)
      .replace('#include <project_vertex>', o.grass ? `vec4 gp = instanceMatrix * vec4(transformed, 1.0); gp.xz += lean * vK * vK * 0.32; gp.y -= dot(lean, lean) * vK * vK * 0.1; vec4 mvPosition = viewMatrix * modelMatrix * gp; gl_Position = projectionMatrix * mvPosition;` : '#include <project_vertex>')
      .replace('#include <fog_vertex>', `#include <fog_vertex>\n vec4 wp0 = vec4(transformed, 1.0);\n #ifdef USE_INSTANCING\n wp0 = instanceMatrix * wp0;\n #endif\n vWp = (modelMatrix * wp0).xyz;`);
    s.fragmentShader = `${LITE ? '#define LITE\n' : ''}precision highp sampler2DArray; flat varying vec4 vKa; flat varying float vKb; uniform sampler2DArray uDet; uniform mat3 normalMatrix; varying vec4 vMt; varying vec3 vPo; varying vec3 vNo; varying vec3 vWp; varying float vK;\n` + s.fragmentShader
      .replace('void main() {', COMMON + SHADOW + '\n' + (o.pars || '') + '\nvoid main() {')
      .replace('#include <color_fragment>', `#include <color_fragment>
        int kd = int(mod(vMt.x + 0.5, 32.0)), ax = int(vMt.x / 32.0 + 0.01); vec4 ka = vKa; float glow = max(-vMt.z, 0.0);
        vec3 on = normalize(vNo), w3 = pow(abs(on), vec3(5.0)); w3 /= w3.x + w3.y + w3.z; vec3 q = vPo * vMt.w;
        vec2 ux = ax == 1 ? q.yz : q.zy, uy = ax == 2 ? q.zx : q.xz, uz = ax == 1 ? q.yx : q.xy; float ly = ka.x;
        ${LITE ? (o.grass || o.fur ? 'vec4 dt = vec4(0.5), dx = dt, dy = dt, dz = dt; float macro = 0.5, cav = 0.6;' : `
        // one read, from the side this spot faces most, with a dithered seam between sides
        vec3 wn = w3 + (ign(gl_FragCoord.xy) - 0.5) * 0.3 * vec3(1.0, 0.0, -1.0), ge = dFdx(q), gf = dFdy(q); int sd3 = wn.x > wn.y && wn.x > wn.z ? 0 : wn.y > wn.z ? 1 : 2; w3 = vec3(sd3 == 0, sd3 == 1, sd3 == 2);
        vec2 uv3 = sd3 == 0 ? ux : sd3 == 1 ? uy : uz, e1 = sd3 == 0 ? (ax == 1 ? ge.yz : ge.zy) : sd3 == 1 ? (ax == 2 ? ge.zx : ge.xz) : (ax == 1 ? ge.yx : ge.xy), e2 = sd3 == 0 ? (ax == 1 ? gf.yz : gf.zy) : sd3 == 1 ? (ax == 2 ? gf.zx : gf.xz) : (ax == 1 ? gf.yx : gf.xy);
        vec4 dt = textureGrad(uDet, vec3(uv3, ly), e1, e2), dx = dt, dy = dt, dz = dt; float macro = texture(uDet, vec3((vPo.xz + vPo.y * 0.7) * 0.043, 15.0)).a, cav = dt.b;`) : `vec4 dx = texture(uDet, vec3(ux, ly)), dy = texture(uDet, vec3(uy, ly)), dz = texture(uDet, vec3(uz, ly)), dt = dx * w3.x + dy * w3.y + dz * w3.z;
        float macro = texture(uDet, vec3((vPo.xz + vPo.y * 0.7) * 0.043, 15.0)).a, cav = dt.b;`}
        diffuseColor.rgb *= mix(1.0, dt.a * 2.0, vKb * 0.75) * mix(0.84, 1.14, macro) * mix(1.0, 0.45 + cav * 0.65, vKb);
        if (kd == 19) { vec2 gq = (abs(on.y) > 0.5 ? vPo.xz : abs(on.x) > 0.5 ? vPo.zy : vPo.xy) * 0.55; vec2 st = smoothstep(vec2(0.24), vec2(0.26), abs(fract(gq) - 0.5)); diffuseColor.rgb = mix(vec3(0.93, 0.9, 0.86), diffuseColor.rgb, (st.x + st.y) * 0.5) * mix(0.8, 1.05, dt.a * 2.0 - 0.5); }
        if (kd == 21) { vec2 gq = (abs(on.y) > 0.5 ? vPo.xz : abs(on.x) > 0.5 ? vPo.zy : vPo.xy) * 0.5; vec2 ed = abs(fract(gq) - 0.5); float gr = smoothstep(0.485, 0.47, max(ed.x, ed.y)); diffuseColor.rgb = mix(vec3(0.55, 0.5, 0.47), diffuseColor.rgb * (0.92 + 0.16 * fract(sin(dot(floor(gq), vec2(12.98, 78.2))) * 437.5)), gr); }
        ${o.fur ? 'float hair = texture(uDet, vec3((w3.x > w3.y && w3.x > w3.z ? vPo.zy : w3.y > w3.z ? vPo.xz : vPo.xy) * 1.9, 10.0)).a; if (hair < vK * 0.86 + 0.06) discard; diffuseColor.rgb *= mix(0.7, 1.25, vK);' : ''}
        ${o.grass ? 'diffuseColor.rgb *= mix(0.42, 1.25, clamp(vK, 0.0, 1.0)); ' : ''}${o.col || ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp((vMt.y > 0.0 ? vMt.y : 0.5) * mix(1.15, 0.85, cav), 0.05, 1.0);' + (o.rgh || ''))
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = max(vMt.z, 0.0);')
      .replace('#include <normal_fragment_maps>', o.grass ? 'normal = normalize(normalMatrix * vec3(0.0, 1.0, 0.0) + 0.35 * normalize(vNormal));' : `
        { vec3 bx = ax == 1 ? vec3(0.0, dx.x - 0.5, dx.y - 0.5) : vec3(0.0, dx.y - 0.5, dx.x - 0.5), by = ax == 2 ? vec3(dy.y - 0.5, 0.0, dy.x - 0.5) : vec3(dy.x - 0.5, 0.0, dy.y - 0.5), bz = ax == 1 ? vec3(dz.y - 0.5, dz.x - 0.5, 0.0) : vec3(dz.x - 0.5, dz.y - 0.5, 0.0);
          vec3 bump = (bx * w3.x + by * w3.y + bz * w3.z) * ka.y * 1.7; normal = normalize(normal + normalMatrix * bump * ${o.flip ? 'faceDirection' : '1.0'}); }${o.nrm || ''}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * glow;' + (o.emit || ''))
      .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace(DIRLOOP, SUNLOOP))
      .replace('#include <lights_fragment_maps>', LITE ? T.ShaderChunk.lights_fragment_maps.replace('radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', o.grass || o.fur ? '' : 'if (material.roughness < 0.62) radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );') : '#include <lights_fragment_maps>')
      .replace('#include <opaque_fragment>', `
        { float nv = saturate(dot(normal, geometryViewDir)); vec3 sd = directionalLights[0].direction, sc = directionalLights[0].color * gSun, amb = reflectedLight.indirectDiffuse;
          float fz = pow(1.0 - nv, 2.4) * ka.z; outgoingLight += (amb * 1.6 + diffuseColor.rgb * sc * 0.30 * saturate(dot(normal, sd) * 0.7 + 0.45)) * fz * uRim;
          float back = saturate(dot(-normal, sd) * 0.75 + 0.25), look = pow(saturate(dot(-geometryViewDir, sd)), 4.0); outgoingLight += diffuseColor.rgb * directionalLights[0].color * mix(0.9, gSun, smoothstep(-0.05, 0.4, dot(normal, sd))) * ka.w * (back * 0.30 + look * 0.35);
        ${o.fur || o.hero ? 'outgoingLight += diffuseColor.rgb * (reflectedLight.indirectDiffuse / max(diffuseColor.rgb, 0.03) * 0.55 + uSunC * 0.055) * (0.35 + 0.65 * nv);' : ''} }
        ${o.body || ''}
        #include <opaque_fragment>`)
      .replace('#include <fog_fragment>', '{ vec3 fd = vWp - cameraPosition; float fl = length(fd); gl_FragColor.rgb = hazed(gl_FragColor.rgb, fd / fl, fl, cameraPosition.y); }');
  };
  m.customProgramCacheKey = () => mode + (o.key || '') + (o.sway ? 's' : '') + (o.hero ? 'h' : '') + (o.fur || ''); m.userData = {}; return m;
}

/* ---------- detail textures, drawn once on the graphics card ---------- */
const TEXFRAG = `precision highp float; varying vec2 uv0; uniform int L;
float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h2(vec2 p){ return vec2(h1(p + 3.1), h1(p + 17.7)); }
float vn(vec2 u, vec2 n){ vec2 p = u * n, i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(mod(i, n)), h1(mod(i + vec2(1, 0), n)), f.x), mix(h1(mod(i + vec2(0, 1), n)), h1(mod(i + vec2(1, 1), n)), f.x), f.y); }
float fbm(vec2 u, vec2 n){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(u, n); n *= 2.0; a *= 0.5; } return s * 1.03; }
vec2 wor(vec2 u, float n){ vec2 p = u * n, i = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), o = h2(mod(i + g, n)); float d = length(g + o * 0.85 - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return vec2(a, b); }
vec2 lay(vec2 u){ // height, colour
  if (L == 0) { float a = fbm(u, vec2(4)), t = sin((fbm(u, vec2(3)) * 14.0 + u.x * 6.2832 * 3.0) * 3.0); return vec2(a * 0.8 + t * 0.03 + vn(u, vec2(90)) * 0.08, 0.5 + (a - 0.5) * 0.35); }
  if (L == 1) { vec2 w = u + 0.03 * vec2(vn(u, vec2(12)), vn(u + 0.5, vec2(12))); float a = max(vn(w, vec2(150, 22)), vn(w, vec2(22, 150))), b = max(vn(w + 0.37, vec2(200, 40)), vn(w + 0.71, vec2(40, 200))); return vec2(a * 0.5 + b * 0.35 + fbm(u, vec2(6)) * 0.4, 0.28 + 0.24 * a + 0.12 * b); }
  if (L == 2) { vec2 p = u * vec2(20, 24); float x = fract(p.x), d = abs(x - 0.5), y = fract(p.y + d * 1.1), s = pow(sin(y * 3.1416), 0.7) * (1.0 - pow(abs(d * 4.0 - 1.0), 3.0)); s = max(s, 0.0); return vec2(s * 0.9 + vn(u, vec2(180)) * 0.12, 0.26 + 0.32 * s); }
  if (L == 3) { float r = u.y * 7.0 + fbm(u, vec2(1, 5)) * 2.2, g = abs(fract(r) - 0.5) * 2.0, f = vn(u, vec2(5, 220)) * 0.6 + vn(u, vec2(12, 400)) * 0.4; return vec2(g * 0.22 + f * 0.4, 0.42 + 0.07 * smoothstep(0.1, 0.9, g) + 0.10 * f); }
  if (L == 4) { float a = vn(u, vec2(130, 40)), b = vn(u + 0.31, vec2(60, 150)), c = fbm(u, vec2(7)); return vec2(max(a, b) * 0.7 + c * 0.5, 0.2 + 0.34 * max(a, b) + 0.16 * c); }
  if (L == 5) { float a = fbm(u, vec2(5)); vec2 w = wor(u + 0.05 * a, 6.0); float c = smoothstep(0.02, 0.14, w.y - w.x); return vec2(a * 1.05 + c * 0.16 + vn(u, vec2(128)) * 0.08, 0.32 + 0.32 * a + 0.04 * c); }
  if (L == 6) { float a = fbm(u, vec2(8)); vec2 w = wor(u, 26.0), v = wor(u + 0.3, 9.0); float g = h1(floor(u * 26.0)), c = mix(1.0, smoothstep(0.05, 0.5, w.x), 0.35 + 0.4 * vn(u, vec2(11))), e = smoothstep(0.0, 0.1, v.y - v.x); return vec2(a * 0.95 + c * 0.22 + e * 0.05 + vn(u, vec2(150)) * 0.12, 0.31 + 0.24 * a + 0.08 * c + 0.03 * e + g * 0.0); }
  if (L == 7) { float a = fbm(u, vec2(3)); return vec2(a * 1.1 + vn(u, vec2(200)) * 0.05, 0.44 + 0.12 * a); }
  if (L == 8) { vec2 w = u + vec2(0.05 * fbm(u, vec2(4, 2)), 0.0); float a = fbm(w, vec2(16, 3)), r = abs(vn(w, vec2(12, 2)) * 2.0 - 1.0); return vec2(a * 0.7 + r * 0.7, 0.18 + 0.26 * a + 0.2 * r); }
  if (L == 9) { vec2 p = u * 14.0, i = floor(p), f = fract(p) - 0.5; float o = mod(i.x + i.y, 2.0); vec2 k = o > 0.5 ? f : f.yx; float s = sqrt(max(0.0, 1.0 - pow(k.y * 2.1, 2.0))) * (0.6 + 0.4 * cos(k.x * 3.1416)); return vec2(s, 0.2 + 0.36 * s * (0.85 + 0.3 * h1(i))); }
  if (L == 10) { vec2 n = vec2(96), p = u * n, i = floor(p); float b = 0.0; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), o = h2(mod(i + g, n)); float d = length(g + 0.15 + o * 0.7 - fract(p)); b = max(b, (0.45 + 0.55 * h1(mod(i + g, n) + 9.0)) * smoothstep(0.85, 0.1, d)); } return vec2(b * 0.6, b); }
  if (L == 11) { float f = vn(u, vec2(3, 300)) * 0.6 + vn(u, vec2(7, 480)) * 0.4; return vec2(f * 0.4 + fbm(u, vec2(4)) * 0.2, 0.4 + 0.18 * f); }
  if (L == 12) { float a = fbm(u, vec2(24)); return vec2(a * 0.5 + vn(u, vec2(160, 60)) * 0.2, 0.42 + 0.16 * a); }
  if (L == 13) { vec2 w = wor(u, 44.0); float s = 1.0 - smoothstep(0.0, 0.75, w.x); return vec2(s * 0.9 + fbm(u, vec2(5)) * 0.4, 0.2 + 0.32 * s + 0.12 * fbm(u, vec2(9))); }
  if (L == 14) { vec2 w = wor(u + 0.04 * fbm(u, vec2(6)), 6.0), v = wor(u, 15.0); float s = 1.0 - w.x * 0.8 + (1.0 - v.x) * 0.3; return vec2(s, 0.38 + 0.12 * s); }
  return vec2(0.5, clamp((fbm(u, vec2(5)) - 0.5) * 1.8 + 0.5, 0.0, 1.0));
}
void main(){ vec2 e = vec2(1.0 / 512.0, 0.0), c = lay(uv0); float dx = lay(uv0 + e.xy).x - lay(uv0 - e.xy).x, dy = lay(uv0 + e.yx).x - lay(uv0 - e.yx).x; vec2 n = clamp(-vec2(dx, dy) * 2.6, -0.5, 0.5); gl_FragColor = vec4(n + 0.5, clamp(c.x, 0.0, 1.0), clamp(c.y, 0.0, 1.0)); }`;
function details(r, quad) {
  const N = 512, LN = 16, data = new Uint8Array(N * N * 4 * LN), rt = new T.WebGLRenderTarget(N, N, { depthBuffer: false }), m = new T.ShaderMaterial({ uniforms: { L: { value: 0 } }, vertexShader: 'varying vec2 uv0; void main(){ uv0 = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: TEXFRAG, depthTest: false, depthWrite: false });
  for (let i = 0; i < LN; i++) { m.uniforms.L.value = i; quad(m, rt); r.readRenderTargetPixels(rt, 0, 0, N, N, data.subarray(i * N * N * 4, (i + 1) * N * N * 4)); }
  rt.dispose(); m.dispose(); const t = new T.DataArrayTexture(data, N, N, LN); t.format = T.RGBAFormat; t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(LITE ? 2 : 4, r.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
}

/* ---------- after the scene ---------- */
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const P = 'precision highp float; varying vec2 vUv;\n';
const HALF = P + `#include <packing>
uniform sampler2D tDepth, tSh; uniform mat4 iproj, iview, shM; uniform vec2 px; uniform vec3 uSun; uniform float near, far, R, shafts; uniform int uTaps, uMarch;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float bay(vec2 p){ return mod(p.x * 2.0 + p.y * 3.0, 4.0); }
float z4(vec2 u){ return -perspectiveDepthToViewZ(texture2D(tDepth, u).x, near, far); }
vec3 at(vec2 u){ u = (floor(clamp(u, vec2(0.0), vec2(0.9999)) / px + 0.25) + 0.5) * px; float z = z4(u); /* always the middle of a depth pixel: this pass is half as large, so it would read exactly on their borders, where rounding tips either way and shows as stripes */ vec4 p = iproj * vec4(u * 2.0 - 1.0, 1.0, 1.0); vec3 d = p.xyz / p.w; return d * (z / -d.z); }
void main(){
  vec3 p = at(vUv); float z = -p.z; vec2 cell = mod(gl_FragCoord.xy, 4.0); float n = (bay(mod(cell, 2.0)) * 4.0 + bay(floor(cell * 0.5)) + 0.5) / 16.0, ao = 1.0; // a pattern that repeats every 4 by 4 pixels, which is exactly what the blur after it evens out
  if (z < 70.0) {
    vec3 r = at(vUv + vec2(px.x, 0.0)), l = at(vUv - vec2(px.x, 0.0)), t = at(vUv + vec2(0.0, px.y)), b = at(vUv - vec2(0.0, px.y));
    vec3 dx = abs(r.z - p.z) < abs(l.z - p.z) ? r - p : p - l, dy = abs(t.z - p.z) < abs(b.z - p.z) ? t - p : p - b, N = normalize(cross(dx, dy)); float s = 0.0, k = float(uTaps);
    float rr = min(R / z, 0.22);
    for (int i = 0; i < uTaps; i++) { float a = (float(i) + n) / k, th = float(i) * 2.39996 + n * 6.2832; vec2 o = vec2(cos(th), sin(th)) * a * rr; o.x *= px.x / px.y; vec3 v = at(vUv + o) - p; float vv = dot(v, v), vn = dot(v, N); s += max(0.0, vn - 0.012 * z * 0.12 - 0.015) / (vv + 0.02) * smoothstep(1.2, 0.3, vv); }
    ao = clamp(1.0 - s * 1.9 / k, 0.0, 1.0); ao = mix(ao, 1.0, smoothstep(45.0, 70.0, z)); }
  float v = 0.0;
  if (shafts > 0.0) { vec3 a = (iview * vec4(0.0, 0.0, 0.0, 1.0)).xyz, e = (iview * vec4(p, 1.0)).xyz, d = e - a; float len = length(d), m = min(len, 34.0); d /= len; float k = float(uMarch);
    for (int i = 0; i < uMarch; i++) { vec3 q = a + d * m * (float(i) + n) / k; vec4 c = shM * vec4(q, 1.0); vec2 e2 = abs(c.xy - 0.5); if (max(e2.x, e2.y) > 0.5) { v += 0.6; continue; } v += step(c.z - 0.002, unpackRGBAToDepth(texture2D(tSh, c.xy))); }
    float g = dot(d, uSun); v = v / k * m * (0.35 + 0.65 * pow(max(g * 0.5 + 0.5, 0.0), 3.0)); }
  gl_FragColor = vec4(ao, v, z, 1.0); }`;
const BLUR4 = P + `uniform sampler2D tA; uniform vec2 px; void main(){ float z = texture2D(tA, vUv).z; vec3 s = vec3(0.0); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec4 c = texture2D(tA, vUv + (vec2(x, y) - 1.5) * px); float w = 1.0 / (0.02 + abs(c.z - z) / z * 12.0); s += vec3(c.xy * w, w); } gl_FragColor = vec4(s.xy / s.z, z, 1.0); }`;
// Depth of field. Alpha carries how far out of focus a spot is.
const COC = `uniform vec4 foc; float coc(float z){ return clamp((z - foc.x) / foc.y, 0.0, 1.0) * foc.w + clamp((foc.z - z) / foc.z, 0.0, 1.0) * 0.9 * foc.w; }`;
const DOF = P + `#include <packing>
uniform sampler2D tC, tDepth; uniform vec2 px; uniform float near, far; uniform int uTaps; ${COC}
float zz(vec2 u){ return -perspectiveDepthToViewZ(texture2D(tDepth, u).x, near, far); }
void main(){ float z = zz(vUv), c = coc(z); vec3 s = min(texture2D(tC, vUv).rgb, 14.0); float w = 1.0, n = float(uTaps);
  if (foc.w > 0.0) for (int i = 0; i < uTaps; i++) { float r = sqrt((float(i) + 0.5) / n), t = float(i) * 2.39996; vec2 u = vUv + vec2(cos(t), sin(t)) * r * 9.0 * px * max(c, 0.15); float q = coc(zz(u)), k = mix(q, 1.0, step(z, zz(u)) * c) + 0.001; s += min(texture2D(tC, u).rgb, 14.0) * k; w += k; }
  gl_FragColor = vec4(s / w, c); }`;
const DOWN = P + `uniform sampler2D tA; uniform vec2 px; uniform float cut; void main(){ vec3 s = vec3(0.0); float w = 0.0; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec3 c = texture2D(tA, vUv + vec2(x, y) * px * 1.1).rgb; float k = (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0); if (cut > 0.0) { float m = max(c.r, max(c.g, c.b)); c *= smoothstep(cut * 0.8, cut * 2.2, m); k /= 1.0 + m * 0.3; } s += c * k; w += k; } gl_FragColor = vec4(s / w, 1.0); }`;
const UP = P + `uniform sampler2D tA, tB; uniform vec2 px; uniform float mixer; void main(){ vec3 s = vec3(0.0); for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) s += texture2D(tA, vUv + vec2(x, y) * px).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0); gl_FragColor = vec4(texture2D(tB, vUv).rgb + s / 16.0 * mixer, 1.0); }`;
const FINAL = P + `uniform sampler2D tC, tA, tD, tB; uniform vec2 px; uniform vec4 on; uniform float expo, bloom, uT, vig, sat, con, sharp; uniform vec3 shaft, lift, gain, aoC;
// The world is drawn a little smaller than the screen. This enlarges it with crisp edges (Catmull-Rom in five reads) and sharpens it a touch.
vec3 squash(vec2 u){ vec3 c = max(texture2D(tC, u).rgb, 0.0); return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 crisp(vec2 uv){
  vec2 p = uv / px, q = floor(p - 0.5) + 0.5, f = p - q, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w = w1 + w2, a = (q - 1.0) * px, b = (q + w2 / w) * px, d = (q + 2.0) * px;
  vec3 m = squash(b), n = squash(vec2(b.x, a.y)), l = squash(vec2(a.x, b.y)), r = squash(vec2(d.x, b.y)), o = squash(vec2(b.x, d.y)); float km = w.x * w.y, kn = w.x * w0.y, kl = w0.x * w.y, kr = w3.x * w.y, ko = w.x * w3.y;
  vec3 c = (m * km + n * kn + l * kl + r * kr + o * ko) / (km + kn + kl + kr + ko); c += (m - (n + l + r + o) * 0.25) * sharp; vec3 lo = min(m, min(min(n, o), min(l, r))), hi = max(m, max(max(n, o), max(l, r))); c = clamp(c, lo, hi); return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.004); }
vec3 neutral(vec3 c){ float x = min(c.r, min(c.g, c.b)), o = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < 0.72) return c; float d = 0.28, q = 1.0 - d * d / (p + d - 0.72); c *= q / p; return mix(c, vec3(q), 1.0 - 1.0 / (0.16 * (p - q) + 1.0)); }
void main(){
  vec4 a = on.x > 0.0 ? texture2D(tA, vUv) : vec4(1.0, 0.0, 1.0, 1.0); vec3 c = sharp > 0.0 ? crisp(vUv) : texture2D(tC, vUv).rgb; vec4 d = on.y > 0.0 ? texture2D(tD, vUv) : vec4(0.0);
  c = mix(c, d.rgb, smoothstep(0.06, 0.4, d.a)); c = max(c, 0.0);
  float ao = pow(a.r, 1.35); float lum = dot(c, vec3(0.3, 0.6, 0.1)); ao = mix(ao, 1.0, smoothstep(1.5, 4.0, lum)); c *= mix(aoC, vec3(1.0), ao); c += shaft * a.g; if (on.z > 0.0) c += texture2D(tB, vUv).rgb * bloom;
  c *= expo; vec2 q = vUv - 0.5; c *= 1.0 - vig * smoothstep(0.15, 0.95, dot(q, q) * 2.2);
  c = neutral(c); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, sat); c = c * mix(lift, gain, smoothstep(0.0, 0.75, l)); c = clamp(c, 0.0, 1.0); c = mix(c, c * c * (3.0 - 2.0 * c), con);
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.0031308), vec3(0.41666)) - 0.055, step(0.0031308, c));
  c += (fract(sin(dot(gl_FragCoord.xy + fract(uT) * 91.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * on.w; gl_FragColor = vec4(c, 1.0); }`;

class Stage {
  constructor(canvas) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', depth: false, stencil: false }); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.NoToneMapping; r.autoClear = false; r.setPixelRatio(1); r.outputColorSpace = T.SRGBColorSpace; r.shadowMap.autoUpdate = true;
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sc = new T.Scene(); this.tri = new T.Mesh(new T.PlaneGeometry(2, 2)); this.tri.frustumCulled = false; this.sc.add(this.tri);
    const quad = this.quad = (m, rt, vp) => { this.tri.material = m; r.setRenderTarget(rt || null); if (vp) { r.setViewport(...vp); r.setScissor(...vp); r.setScissorTest(true); } const was = r.shadowMap.enabled; r.shadowMap.enabled = false; r.render(this.sc, this.cam); r.shadowMap.enabled = was; if (vp) r.setScissorTest(false); };
    G.uDet.value = details(r, quad); const u = o => { const x = {}; for (const k in o) x[k] = { value: o[k] }; return x; }, mk = (fragmentShader, o) => new T.ShaderMaterial({ uniforms: u(o), vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false }); const v2 = () => new T.Vector2();
    this.m = { half: mk(HALF, { tDepth: null, tSh: null, iproj: new T.Matrix4(), iview: new T.Matrix4(), shM: new T.Matrix4(), px: v2(), uSun: G.uSun.value, near: 0.1, far: 400, R: 0.75, shafts: 0, uTaps: 10, uMarch: 10 }), blur: mk(BLUR4, { tA: null, px: v2() }), dof: mk(DOF, { tC: null, tDepth: null, px: v2(), near: 0.1, far: 400, uTaps: 20, foc: new T.Vector4(16, 60, 3, 1) }), down: mk(DOWN, { tA: null, px: v2(), cut: 0 }), up: mk(UP, { tA: null, tB: null, px: v2(), mixer: 1 }),
      final: mk(FINAL, { tC: null, tA: null, tD: null, tB: null, px: v2(), on: new T.Vector4(1, 1, 1, 1), expo: 1, sharp: 0, bloom: 0.12, uT: 0, vig: 0.35, sat: 1.08, con: 0.25, shaft: new T.Color(0, 0, 0), lift: V3(1, 1, 1), gain: V3(1, 1, 1), aoC: V3(0.1, 0.08, 0.12) }) };
    this.mirT = { value: null }; this.mirU = { value: new T.Vector4(1, 1, 0, 0) }; this.mcam = new T.PerspectiveCamera(); this.pm = new T.PMREMGenerator(r); this.scale = 1; this.setQuality(2); this.look = {};
  }
  setQuality(q) { this.q = q; this.o = [{ msaa: 0, ao: 0, dof: 0, march: 0, levels: 3, taps: 5, px: 0.85e6, dpr: 1 }, { msaa: 2, ao: 7, dof: 0, march: 7, levels: 4, taps: 9, px: 1.5e6, dpr: 1.25 }, { msaa: 4, ao: 12, dof: 22, march: 12, levels: 5, taps: 16, px: 2.6e6, dpr: 2, mirror: 0.5 }][q]; if (LITE) this.o = Object.assign({}, this.o, q === 1 ? { ao: 5, march: 5, msaa: 4, px: 1.5e6, dpr: 2 } : q === 2 ? { ao: 7, march: 7, dof: 14, mirror: 0.33, px: 1.7e6 } : { msaa: 4, px: 1.2e6, dpr: 1.75 }); G.uTaps.value = this.o.taps; this.m.half.uniforms.uTaps.value = this.o.ao; this.m.half.uniforms.uMarch.value = this.o.march; this.m.dof.uniforms.uTaps.value = Math.max(1, this.o.dof); this.free(); }
  free() { for (const t of Object.values(this.sets || {})) for (const k in t) [t[k]].flat().forEach(x => { if (x.depthTexture) x.depthTexture.dispose(); x.dispose(); }); this.sets = {}; this.t = null; }
  targets(w, h) {
    const key = w + 'x' + h; if ((this.t = this.sets[key])) return; if (Object.keys(this.sets).length > 5) this.free(); const o = this.o, hf = (a, b, x) => new T.WebGLRenderTarget(Math.max(2, Math.round(a)), Math.max(2, Math.round(b)), Object.assign({ type: T.HalfFloatType, depthBuffer: false }, x));
    const main = hf(w, h, { depthBuffer: true, samples: o.msaa }); if (o.ao || o.dof) { main.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType); main.depthTexture.format = T.DepthFormat; }
    const b = []; for (let i = 0; i < o.levels; i++) b.push(hf(w / 2 ** (i + 1), h / 2 ** (i + 1))); this.t = this.sets[key] = { main, half: hf(w / 2, h / 2), half2: hf(w / 2, h / 2), dof: hf(w / 2, h / 2), b, c: b.slice(0, -1).map(x => hf(x.width, x.height)) };
  }
  // Image based light: the world's own sky, blurred for every roughness.
  environment(scene) { if (this.env) this.env.dispose(); const on = this.r.shadowMap.enabled; this.r.shadowMap.enabled = false; this.env = this.pm.fromScene(scene, 0.02, 0.1, 500); this.r.shadowMap.enabled = on; return this.env.texture; }
  size(W, H) { // d: pixels per point the world is drawn with. D: the same for the finished picture, which is the screen's own as far as it goes
    const own = window.devicePixelRatio || 1; let d = Math.min(own, this.o.dpr) * this.scale; const n = W * H * d * d, most = this.o.px * this.scale ** 2; if (n > most) d *= Math.sqrt(most / n); this.d = d; this.D = Math.max(d, Math.min(own, Math.sqrt(4.2e6 / (W * H))));
    const w = Math.round(W * this.D), h = Math.round(H * this.D), c = this.r.domElement; if (c.width !== w || c.height !== h) this.r.setSize(w, h, false);
  }
  // What the water sees: the scene from below the surface, drawn smaller and without the liquid itself.
  mirror(scene, cam, v, water, hide) {
    const r = this.r, w = Math.max(8, Math.round(v.w * this.d)), h = Math.max(8, Math.round(v.h * this.d)), U = this.mirU.value; U.set(w, h, 0, 0); if (!this.o.mirror) return; const k = this.o.mirror, mw = Math.round(w * k), mh = Math.round(h * k), y = water.position.y;
    const mk = 'm' + mw + 'x' + mh; this.mt = (this.sets[mk] || (this.sets[mk] = { mt: new T.WebGLRenderTarget(mw, mh, { type: T.HalfFloatType }) })).mt;
    const m = this.mcam, p = cam.position, d = cam.getWorldDirection(V3(0, 0, 0)), u = V3(0, 1, 0).applyQuaternion(cam.quaternion); m.position.set(p.x, 2 * y - p.y, p.z); m.up.set(-u.x, u.y, -u.z); m.up.set(u.x, -u.y, u.z).negate(); m.lookAt(p.x + d.x, 2 * y - p.y - d.y, p.z + d.z); m.updateMatrixWorld(); m.projectionMatrix.copy(cam.projectionMatrix);
    // tilt the near plane onto the surface, so nothing under water shows up
    const pl = new T.Plane(V3(0, 1, 0), -y + 0.02).applyMatrix4(m.matrixWorldInverse), c = new T.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = m.projectionMatrix.elements, q = new T.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w; m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    const off = hide.concat(water).filter(o => o && o.visible); off.forEach(o => { o.visible = false; }); const taps = G.uTaps.value; G.uTaps.value = 3; r.setRenderTarget(this.mt); r.clear(true, true, false); r.render(scene, m); const s = r.shadowMap; s.autoUpdate = false; G.uTaps.value = taps; off.forEach(o => { o.visible = true; }); this.mirT.value = this.mt.texture; U.z = 1;
  }
  // Draws one view. v: {x, y, w, h} in CSS pixels from the top left, H: window height.
  draw(scene, cam, v, H, sun) {
    const r = this.r, d = this.d, w = Math.max(8, Math.round(v.w * d)), h = Math.max(8, Math.round(v.h * d)), m = this.m, o = this.o, L = this.look, W = L.weather || 1; this.targets(w, h); const t = this.t;
    r.setRenderTarget(t.main); r.setScissorTest(false); r.clear(true, true, false); r.render(scene, cam); r.shadowMap.autoUpdate = true;
    const px = (u, a) => u.px.value.set(1 / a.width, 1 / a.height); let u;
    if (o.ao) { u = m.half.uniforms; u.tDepth.value = t.main.depthTexture; u.iproj.value.copy(cam.projectionMatrixInverse); u.iview.value.copy(cam.matrixWorld); u.near.value = cam.near; u.far.value = cam.far; px(u, t.main); u.shafts.value = sun && sun.shadow.map && o.march ? 1 : 0; if (u.shafts.value) { u.tSh.value = sun.shadow.map.texture; u.shM.value.copy(sun.shadow.matrix); } this.quad(m.half, t.half); u = m.blur.uniforms; u.tA.value = t.half.texture; px(u, t.half); this.quad(m.blur, t.half2); }
    let src = t.main; if (o.dof) { u = m.dof.uniforms; u.tC.value = t.main.texture; u.tDepth.value = t.main.depthTexture; px(u, t.dof); u.near.value = cam.near; u.far.value = cam.far; u.foc.value.copy(L.focus || new T.Vector4(24, 70, 3, 1)); this.quad(m.dof, t.dof); src = t.dof; }
    u = m.down.uniforms; for (let i = 0; i < t.b.length; i++) { const s = i ? t.b[i - 1] : src; u.tA.value = s.texture; px(u, s); u.cut.value = i ? 0 : (L.cut || 1); this.quad(m.down, t.b[i]); }
    u = m.up.uniforms; for (let i = t.c.length - 1; i >= 0; i--) { const s = i === t.c.length - 1 ? t.b[i + 1] : t.c[i + 1]; u.tA.value = s.texture; u.tB.value = t.b[i].texture; px(u, s); u.mixer.value = 1; this.quad(m.up, t.c[i]); }
    u = m.final.uniforms; u.tC.value = t.main.texture; u.tA.value = t.half2.texture; u.tD.value = t.dof.texture; u.tB.value = t.c[0].texture; u.on.value.set(o.ao ? 1 : 0, o.dof ? 1 : 0, 1, LITE ? 0.009 : 0.018); u.uT.value = G.uT.value; u.expo.value = (L.expo || 1) * W; u.bloom.value = L.bloom === undefined ? 0.1 : L.bloom; u.vig.value = L.vig === undefined ? 0.35 : L.vig; u.sat.value = L.sat || 1.06; u.con.value = L.con === undefined ? 0.25 : L.con; if (L.shaft) u.shaft.value.copy(L.shaft); if (L.lift) u.lift.value.copy(L.lift); if (L.gain) u.gain.value.copy(L.gain); if (L.aoC) u.aoC.value.copy(L.aoC);
    px(u, t.main); const D = this.D; u.sharp.value = D > d * 1.03 ? 0.45 : 0; this.quad(m.final, null, [Math.round(v.x * D), Math.round((H - v.y - v.h) * D), Math.round(v.w * D), Math.round(v.h * D)]);
  }
}
root.Stage = Object.assign(Stage, { LITE, G, KIND, KINDS, tag, tune, COMMON });
})(window);
