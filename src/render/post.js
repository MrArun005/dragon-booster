import * as THREE from 'three';

/** From the raw picture to the film: contact shadows or wet-road reflections, glow, shafts of light, motion blur, focus and colour.
 *  The scene writes what a pixel is into alpha: below 0 is road, 1 is the world, 2 rides along with the camera (and so is never smeared). */
export const ROAD = -4, RIDER = 2;
export function tag(m, a) {
  if (m.userData.tag || m.transparent) return m; m.userData.tag = a; const f = m.onBeforeCompile, key = `tag${a}|${m.customProgramCacheKey()}`;
  m.onBeforeCompile = (s, r) => { f.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>\ngl_FragColor.a = ${a.toFixed(1)};`); }; m.customProgramCacheKey = () => key; return m;
}
const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const IGN = 'float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }';
const SPACE = 'uniform sampler2D depth; uniform vec4 lens; /* 1/P00, 1/P11, near, far */ float zAt(vec2 q){ float d = textureLod(depth, q, 0.).r; return lens.z * lens.w / (lens.w - d * (lens.w - lens.z)); } vec3 at(vec2 q, float z){ return vec3((q * 2. - 1.) * lens.xy * z, -z); }';
/* a quarter of the size: what is bright enough to glow; alpha says where the sky is */
const FIRST = `varying vec2 u; uniform sampler2D map, depth; uniform vec2 px; uniform float knee; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1. : 1., i == 0 || i == 2 ? -1. : 1.); c += min(max(textureLod(map, u + o * px, 0.).rgb, 0.), vec3(9.)); } c *= .25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(knee, knee * 2.2, l), step(.99999, textureLod(depth, u, 0.).r)); }`;
const DOWN = 'varying vec2 u; uniform sampler2D map; uniform vec2 px; void main(){ gl_FragColor = (textureLod(map, u + px * vec2(-1., -1.), 0.) + textureLod(map, u + px * vec2(1., -1.), 0.) + textureLod(map, u + px * vec2(-1., 1.), 0.) + textureLod(map, u + px, 0.)) * .25; }';
const SHAFT = `varying vec2 u; uniform sampler2D map; uniform vec2 sun; uniform float wide; ${IGN} void main(){ vec2 d = (sun - u) / 20. * .85; float j = ign(gl_FragCoord.xy), a = 0., w = 1.; vec2 q = u + d * j; for (int i = 0; i < 20; i++) { vec2 e = (q - sun) * vec2(wide, 1.); a += textureLod(map, clamp(q, 0., 1.), 0.).a * w * exp(-dot(e, e) * 7.); w *= .95; q += d; } gl_FragColor = vec4(a / 12.8); }`;
/* half the size. Dry places: how closed in each spot is. Wet ones: what the road mirrors */
const HALF = `varying vec2 u; uniform sampler2D map; uniform samplerCube sky; uniform float wet, time; uniform vec2 px; uniform vec3 up; uniform mat4 proj, back; ${SPACE} ${IGN}
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){
  float z = zAt(u); vec3 P = at(u, z);
  if (wet > 0.) {
    if (textureLod(map, u, 0.).a > -.5 || z > 160.) { gl_FragColor = vec4(0.); return; }
    vec3 W = (back * vec4(P, 1.)).xyz; float pud = smoothstep(.38, .62, n(W.xz * .31) * .7 + n(W.xz * 1.1) * .3 + (wet - .75)); vec2 g = vec2(n(W.xz * 7. + time * .7), n(W.xz * 7. + 40. - time * .6)) - .5; float rough = mix(.13, .022, pud);
    vec3 N = normalize((vec4(normalize(vec3(g.x * rough, 1., g.y * rough)), 0.) * back).xyz), V = normalize(P), R = reflect(V, N); float fr = .06 + .94 * pow(1. - max(dot(-V, N), 0.), 4.), t = .3 + .32 * fract(dot(mod(floor(gl_FragCoord.xy), 4.), vec2(.25, .0625)) + .03), hit = 0.; vec2 q = u;
    for (int i = 0; i < 20; i++) { vec3 Q = P + R * t; if (Q.z > -.1) break; vec4 c = proj * vec4(Q, 1.); q = c.xy / c.w * .5 + .5; if (q.x < 0. || q.x > 1. || q.y > 1. || q.y < 0.) break; float gap = -Q.z - zAt(q); if (gap > 0. && gap < .35 + t * .3) { hit = 1.; break; } t *= 1.27; }
    vec3 w = (back * vec4(R, 0.)).xyz, s = textureCube(sky, vec3(-w.x, abs(w.y), w.z)).rgb; vec3 c = hit > 0. ? mix(s, min(max(textureLod(map, q, 0.).rgb, 0.), vec3(5.)), smoothstep(0., .08, q.x) * smoothstep(1., .92, q.x) * smoothstep(1., .9, q.y)) : s;
    float a = clamp(fr * (.4 + .75 * pud), 0., .85) * smoothstep(160., 60., z); gl_FragColor = vec4(c * a, a); return;
  }
  if (z > 80.) { gl_FragColor = vec4(1.); return; }
  vec3 N = normalize(cross(dFdx(P), dFdy(P))); vec2 cell = mod(floor(gl_FragCoord.xy), 4.); float turn = (cell.x * 4. + cell.y) * 2.399, r = min(.55 / (lens.y * z) * .5, .12), o = 0.;
  for (int i = 0; i < 8; i++) { float k = (float(i) + .6) / 8., a = turn + float(i) * 2.399; vec2 q = u + vec2(cos(a) * px.x / px.y, sin(a)) * r * k; vec3 D = at(q, zAt(q)) - P; o += max(0., dot(D, N) - .012 - z * .0016) / (dot(D, D) + .03) * step(dot(D, D), 2.); }
  gl_FragColor = vec4(mix(clamp(1. - o * .115, .3, 1.), 1., smoothstep(40., 80., z)));
}`;
const LAST = `varying vec2 u; uniform sampler2D map, glow, side, shaft; uniform mat4 was; uniform vec2 px, sun; uniform float wet, extra, shutter, focus, open, rush, time, bloom, rays, wide, rain, sat, con, taps, vig; uniform vec3 sunC, low, high; ${SPACE} ${IGN}
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 drops(vec2 q, float n){ vec2 g = q * vec2(wide, 1.) * n, i = floor(g); float a = h(i + n), t = fract(a * 7. + time * (.05 + .07 * a)), s = .11 + .15 * h(i + 3.); vec2 c = vec2(.3 + .4 * h(i + 9.), .75 - .5 * t * a), d = fract(g) - c; d.y *= .8; float m = smoothstep(s, 0., length(d)) * step(.86, a) * smoothstep(0., .05, t) * smoothstep(1., .6, t); return d * m / n * 2.4; }
void main(){
  vec2 q = u; if (rain > 0.) q = clamp(u - (drops(u, 9.) + drops(u + .37, 15.)) * smoothstep(.12, .42, length(u - .5)), 0., 1.);
  vec4 s = textureLod(map, q, 0.); float z = zAt(q), j = ign(gl_FragCoord.xy + floor(fract(time * 7.) * 8.) * 5.588); vec3 c = max(s.rgb, 0.);
  if (open > 0.) { /* a long lens: sharp where we look, soft behind */
    float r = clamp(abs(1. / focus - 1. / z) * open, 0., 1.) * .013; if (r > .0012) { float w = 1.; for (int i = 0; i < 14; i++) { float k = sqrt((float(i) + j) / 14.), a = float(i) * 2.399 + j * 6.28; vec2 p = q + vec2(cos(a) / wide, sin(a)) * k * r; float y = zAt(p), m = y > focus * 1.12 || y > z - .3 ? 1. : .04; vec3 e = min(max(textureLod(map, p, 0.).rgb, 0.), vec3(8.)); c += e * m; w += m; } c /= w; }
  } else if (shutter > 0. && s.a < 1.5) { /* the world goes by, whoever rides along stays sharp */
    float d = textureLod(depth, q, 0.).r; vec4 b = was * vec4(vec3(q, d) * 2. - 1., 1.); vec2 v = (q - (b.xy / b.w * .5 + .5)) * shutter; float l = length(v); v *= min(1., .045 / max(l, 1e-5)); if (l > .0012) { float w = 1.; for (int i = 0; i < 9; i++) { if (float(i) >= taps) break; vec4 e = texture2D(map, clamp(q + v * ((float(i) + j) / taps - .5), 0., 1.)); float m = step(e.a, 1.5); c += max(e.rgb, 0.) * m; w += m; } c /= w; }
  }
  if (rush > .01) { vec2 o = (q - .5) * dot(q - .5, q - .5) * .035 * rush; vec4 r = textureLod(map, q + o, 0.), b = textureLod(map, q - o, 0.); c.r = mix(c.r, max(r.r, 0.), .8); c.b = mix(c.b, max(b.b, 0.), .8); }
  if (extra > 0.) { vec4 a = (textureLod(side, q + px * vec2(-1., -1.), 0.) + textureLod(side, q + px * vec2(1., -1.), 0.) + textureLod(side, q + px * vec2(-1., 1.), 0.) + textureLod(side, q + px, 0.)) * .25; if (wet > 0.) { for (int i = 0; i < 4; i++) a += .5 * textureLod(side, q + px * vec2(i < 2 ? -.8 : .8, i == 0 || i == 2 ? -4.5 : 4.5), 0.); a /= 3.; float k = clamp(-s.a, 0., 1.); c = c * (1. - a.a * k) + a.rgb * k; } else c *= a.r; }
  c += textureLod(glow, q, 0.).rgb * bloom; if (rays > 0.) { c += sunC * textureLod(shaft, q, 0.).r * rays; vec2 a = vec2(wide, 1.), e = 1. - q - (sun - .5) * .55 - .0; float f = textureLod(shaft, clamp(sun, 0., 1.), 0.).r * rays; e = (q - (.5 - (sun - .5) * .5)) * a; c += vec3(.25, .5, .35) * f * .06 * smoothstep(.08, .04, length(e)); e = (q - (.5 - (sun - .5) * .95)) * a; c += vec3(.5, .3, .2) * f * .05 * smoothstep(.16, .09, length(e)); }
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  c = sRGBTransferOETF(vec4(clamp(gl_FragColor.rgb, 0., 1.), 1.)).rgb;
  float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, sat); c = mix(c, c * c * (3. - 2. * c), con); c += low * (1. - l) * (1. - l) + high * l * l; vec2 e = (u - .5) * vec2(1., .9); c *= 1. - vig * smoothstep(.14, .62, dot(e, e) * 1.7); c += (h(gl_FragCoord.xy + fract(time) * 311.) - .5) * .028 * (1.15 - l);
  gl_FragColor = vec4(c, 1.);
}`;
const PLAIN = { sat: 1.22, con: 0.4, low: [-0.004, 0.006, 0.02], high: [0.03, 0.012, -0.02], rays: 0.28, bloom: 0.34, knee: 1.05 };
export class Post {
  constructor(renderer) {
    this.r = renderer; this.q = 0; this.w = this.h = 0; this.cam = new THREE.Camera(); this.scene = new THREE.Scene(); this.tri = new THREE.Mesh(new THREE.BufferGeometry()); this.tri.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.tri.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); this.tri.frustumCulled = false; this.scene.add(this.tri);
    const U = (o) => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }])), mat = (fragmentShader, u, more) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms: U(u), depthTest: false, depthWrite: false, toneMapped: false, ...more }), v2 = () => new THREE.Vector2(), v3 = () => new THREE.Vector3(), lens = new THREE.Vector4();
    this.first = mat(FIRST, { map: null, depth: null, px: v2(), knee: 1 }); this.down = mat(DOWN, { map: null, px: v2() }); this.up = mat(DOWN, { map: null, px: v2() }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, transparent: true }); this.shaft = mat(SHAFT, { map: null, sun: v2(), wide: 1 });
    this.half = mat(HALF, { map: null, depth: null, sky: null, wet: 0, time: 0, px: v2(), up: v3(), proj: new THREE.Matrix4(), back: new THREE.Matrix4(), lens }); this.last = mat(LAST, { map: null, depth: null, glow: null, side: null, shaft: null, was: new THREE.Matrix4(), px: v2(), sun: v2(), wet: 0, extra: 1, shutter: 0, focus: 5, open: 0, rush: 0, time: 0, bloom: 0.5, rays: 0, wide: 1, rain: 0, sat: 1, con: 0, taps: 8, vig: 0.4, sunC: new THREE.Color(), low: v3(), high: v3(), lens }, { toneMapped: true });
    this.lens = lens; this.vp = new THREE.Matrix4(); this.prev = null; this.old = new THREE.Matrix4(); this.sunP = new THREE.Vector4(); this.rush = 0; this.time = 0;
  }
  /** 0: everything. 1: no reflections or contact shadows. 2: also fewer steps in the blur and softer edges. */
  set quality(q) { if (q === this.q) return; this.q = q; this.w = 0; }
  #fit(w, h) {
    this.w = w; this.h = h; this.dispose(); const T = (k, o) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k)), { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, ...o });
    this.a = T(1, { depthBuffer: true, samples: this.q > 1 ? 2 : 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); this.b = [4, 8, 16, 32, 64].map((k) => T(k)); this.s = T(8); this.c = T(2);
  }
  /** Shaders depend on where they draw to: compile with this set. */
  get target() { const s = this.r.getDrawingBufferSize(new THREE.Vector2()); s.x = Math.max(4, s.x); s.y = Math.max(4, s.y); /* a frame can start with no size at all */ if (!this.a || s.x !== this.w || s.y !== this.h) this.#fit(s.x, s.y); return this.a; }
  #pass(m, to) { this.tri.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  /** `o`: { real, theme, sunDir, sky, rush, focus, open, cut } */
  render(scene, cam, o) {
    const r = this.r, A = this.target, G = { ...PLAIN, ...o.theme.grade }, wet = o.theme.wet ?? 0, auto = r.autoClear, L = this.last.uniforms; this.time = (this.time + o.real) % 1000; r.shadowMap.autoUpdate = true; r.setRenderTarget(A); r.render(scene, cam); const calls = r.info.render.calls, tris = r.info.render.triangles; r.shadowMap.autoUpdate = false; r.autoClear = false;
    this.lens.set(cam.projectionMatrixInverse.elements[0], cam.projectionMatrixInverse.elements[5], cam.near, cam.far); this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const wide = this.w / this.h;
    const F = this.first.uniforms; F.map.value = A.texture; F.depth.value = A.depthTexture; F.px.value.set(1 / this.w, 1 / this.h); F.knee.value = G.knee; this.#pass(this.first, this.b[0]);
    const S = this.sunP.set(o.sunDir.x, o.sunDir.y, o.sunDir.z, 0).applyMatrix4(this.vp), on = S.w > 0.05 ? Math.min(1, S.w * 2) * G.rays : 0, sx = S.x / S.w * 0.5 + 0.5, sy = S.y / S.w * 0.5 + 0.5, out = Math.max(Math.abs(sx - 0.5), Math.abs(sy - 0.5)), rays = on * Math.max(0, Math.min(1, (1.05 - out) * 2)); if (rays > 0) { const u = this.shaft.uniforms; u.map.value = this.b[0].texture; u.sun.value.set(sx, sy); u.wide.value = wide; this.#pass(this.shaft, this.s); }
    for (let i = 1; i < 5; i++) { const p = this.b[i - 1]; this.down.uniforms.map.value = p.texture; this.down.uniforms.px.value.set(1 / p.width, 1 / p.height); this.#pass(this.down, this.b[i]); } for (let i = 4; i > 0; i--) { const p = this.b[i]; this.up.uniforms.map.value = p.texture; this.up.uniforms.px.value.set(0.75 / p.width, 0.75 / p.height); this.#pass(this.up, this.b[i - 1]); }
    const extra = this.q < 1; if (extra) { const u = this.half.uniforms; u.map.value = A.texture; u.depth.value = A.depthTexture; u.sky.value = o.sky; u.wet.value = wet; u.time.value = this.time; u.px.value.set(1 / this.c.width, 1 / this.c.height); u.proj.value.copy(cam.projectionMatrix); u.back.value.copy(cam.matrixWorld); this.#pass(this.half, this.c); }
    const go = this.prev && !o.cut && o.real > 0.001; if (go) L.was.value.multiplyMatrices(this.old, this.vp.clone().invert()); this.old.copy(this.vp); this.prev = true; this.rush += ((o.rush ? 1 : 0) - this.rush) * Math.min(1, o.real * 6);
    L.map.value = A.texture; L.depth.value = A.depthTexture; L.glow.value = this.b[0].texture; L.side.value = this.c.texture; L.shaft.value = this.s.texture; L.px.value.set(1 / this.c.width, 1 / this.c.height); L.sun.value.set(sx, sy); L.wet.value = wet; L.extra.value = extra ? 1 : 0; L.shutter.value = go ? 0.55 * Math.min(1.5, 1 / 60 / o.real) : 0; L.focus.value = o.focus ?? 5; L.open.value = o.open ?? 0; L.rush.value = this.rush; L.time.value = this.time; L.bloom.value = G.bloom / 2.2; L.rays.value = rays; L.wide.value = wide; L.rain.value = o.theme.rain ? 1 : 0; L.sat.value = G.sat; L.con.value = G.con; L.taps.value = this.q > 1 ? 5 : 8; L.vig.value = 0.42 + this.rush * 0.15; L.sunC.value.set(o.theme.sun); L.low.value.set(...G.low); L.high.value.set(...G.high);
    this.#pass(this.last, null); r.autoClear = auto; this.info = { calls, tris };
  }
  dispose() { for (const t of [this.a, this.s, this.c, ...(this.b ?? [])]) { t?.depthTexture?.dispose(); t?.dispose(); } }
}
