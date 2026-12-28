import { Life } from './life.js';
import { fanGates, FAN_SPEED } from '../sim/fun.js';
import * as THREE from 'three';
import { HALF, START, STEP } from '../sim/track.js';
import { clamp, fbm, lerp, noise, rng, smooth } from '../core/math.js';
import { Shape } from './shapes.js';
import { Folk, settle } from './folk.js';
import { Birds, Grass, WIND, plantsKit, surf, windy } from './nature.js';
import { PASTEL, boat, condo, hotels, hut, names, parasol, slab, slabLow } from './miami.js';
import { THEMES } from './themes.js';
import { ROAD, tag } from './post.js';

/** Everything that does not move: sky, sea, land, road and what stands beside it, cut into lengths so only what is near is drawn. */
const ROW = 8, CHUNK = 320, P = {}, col = new THREE.Color(), tmp = new THREE.Color();
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const texture = (c, repeat = true, srgb = true) => { const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

const SKY = {
  vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
  fragmentShader: `varying vec3 d; uniform vec3 top, mid, low, sunC, sunD, r0, r1; uniform float cloud, night, time, flash;
    float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    float f3(vec2 p){ return n(p)*.48 + n(p*2.03+3.1)*.26 + n(p*4.1+1.7)*.15 + n(p*8.3+5.)*.075 + n(p*16.7)*.035; }
    void main(){
      vec3 v = normalize(d); float y = v.y, s = max(dot(v, sunD), 0.);
      vec3 c = mix(low, mid, smoothstep(0., .2, y)); c = mix(c, top, smoothstep(.12, .75, y));
      c += sunC * (pow(s, 6.) * .22 + pow(s, 60.) * .45) * (1. - night * .6);
      c += sunC * smoothstep(.9991, .9995, s) * (night > .5 ? 1.4 : 3.);
      if (y > .015) { vec2 q = v.xz / (y + .16) * 1.25 + time * .006; float k = f3(q), k2 = f3(q + sunD.xz * .16); float a = smoothstep(.62 - cloud * .34, .95 - cloud * .2, k) * smoothstep(.015, .16, y);
        vec3 lit = mix(mix(mid, vec3(1.), .55), mix(low, sunC, .3), clamp((k2 - k) * 4. + .45, 0., 1.)); if (night > .5) lit = mix(top, low, .55); c = mix(c, lit, a * .85); }
      if (night > .5) { vec2 g = v.xz / (abs(y) + .4) * 95.; float st = h(floor(g)); c += step(.9965, st) * smoothstep(.06, .4, y) * (1. - cloud) * (.6 + .4 * sin(time * 2. + st * 900.)) * smoothstep(.5, .1, length(fract(g) - .5)); }
      float az = atan(v.x, -v.z); float a0 = (.035 + .10 * f3(vec2(az * 3.1 + 4., 1.))) , a1 = (.012 + .062 * f3(vec2(az * 6. + 9., 5.)));
      c = mix(c, mix(low, r0, .75), smoothstep(a0 + .002, a0 - .002, y)); c = mix(c, mix(low, r1, .7), smoothstep(a1 + .002, a1 - .002, y)); c = mix(c, low, smoothstep(.05, -.012, y) * .92);
      gl_FragColor = vec4(c, 1.);
    }`,
};
/** The sky is painted once into a cube and looked up from then on. */
const DOME = { vertexShader: SKY.vertexShader, fragmentShader: `varying vec3 d; uniform samplerCube map; uniform float flash; void main(){ gl_FragColor = vec4(textureCube(map, vec3(-d.x, d.yz)).rgb + flash, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` };
const SEA = {
  vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: `varying vec3 w; uniform vec3 deep, low, mid, sunC, sunD; uniform float time, far; uniform sampler2D wave;
    float n(vec2 p){ return texture2D(wave, p * .0625).r; }
    void main(){ vec3 v = normalize(w - cameraPosition); float D = length(w - cameraPosition), k = 1. / (1. + D * .012);
      vec2 a = w.xz * .16 + time * vec2(.35, .2), b = w.xz * .43 - time * vec2(.3, .5); float na = n(a), nb = n(b); vec2 g = 2. * vec2(n(a + vec2(.25, 0.)) - na, n(a + vec2(0., .25)) - na) + 1.2 * vec2(n(b + vec2(.25, 0.)) - nb, n(b + vec2(0., .25)) - nb);
      vec3 N = normalize(vec3(g.x * (.35 * k + .08), 1., g.y * (.35 * k + .08))); float fr = pow(1. - max(dot(-v, N), 0.), 4.); vec3 r = reflect(v, N);
      vec3 c = mix(deep, mix(low, mid, clamp(r.y * 2.5, 0., 1.)), clamp(fr, 0., 1.) * .8 + .08); c += sunC * pow(max(dot(r, sunD), 0.), 120.) * 1.6; c += vec3(.6) * smoothstep(.8, .95, n(w.xz * .5 + time * .4) * n(w.xz * .07 - time * .05) * 1.9) * k;
      gl_FragColor = vec4(mix(c, low, smoothstep(far * .3, far, D)), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

function roadTexture(theme) {
  return texture(canvas(512, 1024, (g, w, h) => {
    const r = rng(5); g.fillStyle = '#' + new THREE.Color(theme.road).getHexString(); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 15000; i++) { const v = r() * 255 | 0; g.fillStyle = `rgba(${v},${v},${v},${0.05 + r() * 0.09})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 3); }
    for (const x of [0.06, 0.19, 0.31, 0.44, 0.56, 0.69, 0.81, 0.94]) { const G = g.createLinearGradient(x * w - 22, 0, x * w + 22, 0); G.addColorStop(0, 'rgba(0,0,0,0)'); G.addColorStop(0.5, 'rgba(0,0,0,.16)'); G.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = G; g.fillRect(x * w - 22, 0, 44, h); }
    g.strokeStyle = 'rgba(12,12,14,.34)'; g.lineWidth = 1.3; for (let i = 0; i < 6; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 12; k++) g.lineTo(x += (r() - 0.5) * 9, y += r() * 17); g.stroke(); } for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '20,20,24' : '120,120,126'},.13)`; g.fillRect(r() * w * 0.8, r() * h, 60 + r() * 90, 90 + r() * 200); }
    const paint = (x, y, a, b, c) => { g.fillStyle = c; g.fillRect(x, y, a, b); for (let i = 0; i < a * b / 60; i++) { g.fillStyle = 'rgba(40,40,44,.35)'; g.fillRect(x + r() * a, y + r() * b, 2, 2); } };
    paint(w * 0.5 - 9, 0, 6, h, '#f0b22a'); paint(w * 0.5 + 3, 0, 6, h, '#f0b22a'); paint(w * 0.018, 0, 7, h, '#e9e6dc'); paint(w * 0.982 - 7, 0, 7, h, '#e9e6dc'); for (const x of [0.25, 0.75]) for (const y of [0.05, 0.55]) paint(w * x - 3.5, h * y, 7, h * 0.24, '#e9e6dc');
  }));
}
/** Smooth noise that repeats, 16 cells across. */
const waves = () => { const N = 256, d = new Uint8Array(N * N * 4), r = rng(21), g = Array.from({ length: 256 }, r), at = (i, j) => g[(j & 15) * 16 + (i & 15)]; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / 16, v = y / 16, i = u | 0, j = v | 0, a = smooth(0, 1, u - i), b = smooth(0, 1, v - j); d[(y * N + x) * 4] = 255 * lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b); } const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
const grain = () => texture(canvas(256, 256, (g, w, h) => { const r = rng(9); g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5200; i++) { const v = 150 + r() * 105 | 0; g.fillStyle = `rgba(${v},${v},${v},.45)`; g.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 4); } }));
const facade = (glow, seed) => canvas(256, 512, (g, w, h) => { const r = rng(seed); g.fillStyle = glow ? '#000' : '#8b8794'; g.fillRect(0, 0, w, h); for (let y = 0; y < 16; y++) { const strip = r() < 0.12; for (let x = 0; x < 8; x++) { const on = strip || r() < 0.4, X = x * 32 + 6, Y = y * 32 + 8; if (glow) { if (on) { g.fillStyle = ['#ffd58a', '#ffbf66', '#cfe4ff', '#ffe9c4', '#ff9d6a'][r() * 5 | 0]; g.globalAlpha = 0.35 + r() * 0.65; g.fillRect(X, Y, 20, 17); g.globalAlpha = 1; } } else { g.fillStyle = on ? '#c9b48c' : '#2b2e3c'; g.fillRect(X, Y, 20, 17); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x * 32, y * 32 + 29, 32, 3); } } } });
const NEON = ['CHAI', 'HOTEL', 'BIRYANI', 'TYRES', '24 HRS', 'CINEMA', 'DOSA', 'RADIO', 'GARAGE', 'PAAN', 'NIGHT', 'JUICE'];
const signs = () => canvas(1024, 512, (g) => { const H = ['#ff4b7d', '#3be0ff', '#ffc23a', '#7dff8a', '#c98bff', '#ff7a3a']; g.fillStyle = '#05050a'; g.fillRect(0, 0, 1024, 512); g.textAlign = 'center'; g.textBaseline = 'middle'; NEON.forEach((t, i) => { const x = (i % 4) * 256 + 128, y = Math.floor(i / 4) * 170 + 85, c = H[i % 6]; g.font = `800 ${t.length > 6 ? 52 : 64}px Bahnschrift, Arial Narrow, sans-serif`; g.shadowColor = c; g.shadowBlur = 26; g.strokeStyle = c; g.lineWidth = 5; g.strokeRect(x - 116, y - 66, 232, 132); g.fillStyle = c; g.fillText(t, x, y); g.shadowBlur = 8; g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText(t, x, y); g.shadowBlur = 0; }); });
const BOARDS = [['BASH & SONS', 'motorcycles mended'], ['SLOW DOWN', 'someone waits for you'], ['CHAI 2 KM', 'you look tired'], ['HORN OK', 'please'], ['MONSOON TYRES', 'grip is a feeling'], ['NIGHT MILE', 'does not exist']];
const boards = () => canvas(1024, 768, (g) => { const C = [['#ffb000', '#1a120c'], ['#1c8f86', '#fff3dc'], ['#d8402a', '#fff3dc'], ['#fff3dc', '#b3261e'], ['#1f3f78', '#ffc857'], ['#17110d', '#ff5d4a']]; BOARDS.forEach(([a, b], i) => { const x = (i % 2) * 512, y = Math.floor(i / 2) * 256, [bg, fg] = C[i]; g.fillStyle = bg; g.fillRect(x, y, 512, 256); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(x + 14, y + 14, 484, 228); g.fillStyle = fg; g.textAlign = 'center'; g.font = `800 ${a.length > 11 ? 64 : 78}px Bahnschrift, Arial Narrow, sans-serif`; g.fillText(a, x + 256, y + 132); g.font = '400 36px Bahnschrift, Arial Narrow, sans-serif'; g.fillText(b, x + 256, y + 196); }); });

/* ------------------------------------------------------------------- props */
function tuft(S, n, y, r, color, squash = 0.7, seed = 1) { const q = rng(seed); for (let i = 0; i < n; i++) { const a = i / n * 6.28, k = 0.3 + q() * 0.5; const g = new THREE.IcosahedronGeometry(r * (0.6 + q() * 0.5), 2), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const x = p.getX(j), y = p.getY(j), z = p.getZ(j), f = 0.78 + 0.5 * noise(x / r * 5 + i * 9 + z / r * 2, y / r * 5 + z / r * 4); p.setXYZ(j, x * f, y * f, z * f); } S.add(g, color, { at: [Math.cos(a) * r * k, y + q() * r * 0.4, Math.sin(a) * r * k], scale: [1, squash, 1], shade: 0.45 }); } return S; }
const PROPS = {
  palm: (low) => { const S = new Shape(); let x = 0, y = 0; for (let i = 0; i < 14; i++) { const nx = x + 0.03 + i * 0.013, ny = y + 0.49; if (low && i % 4) { x = nx; y = ny; continue; } if (low) { S.bar([x, y, 0], [x + 0.12 + i * 0.05 + 0.08, y + 1.96, 0], 0.15 - i * 0.004, 0x84694d, 0.13 - i * 0.004, 4); x = nx; y = ny; continue; } S.bar([x, y, 0], [nx, ny, 0], (i ? 0.135 : 0.24) - i * 0.0035, i % 2 ? 0x8d7455 : 0x7b6347, 0.15 - i * 0.0035, 7); x = nx; y = ny; }
    /* fronds: a bent rib with leaflets hanging off both sides */
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4, lift = i < 5 ? 1.25 : i < 10 ? 0.55 : -0.25, L = 2.9 - (i > 9 ? 0.5 : 0), ca = Math.cos(a), sa = Math.sin(a), rib = (t) => [t * L * (1 - 0.12 * t), lift * Math.sin(t * 1.9) * 0.8 - t * t * (1.35 + (i % 3) * 0.2)], p = [], n = [], put = (r, h, w) => { p.push(ca * r - sa * w, h, sa * r + ca * w); n.push(ca * 0.25, 0.95, sa * 0.25); }, N = low ? 5 : 15;
      for (let k = 0; k < N; k++) { const t = 0.1 + k / N * 0.88, [r, h] = rib(t), [r2, h2] = rib(t + (low ? 0.2 : 0.075)), w = 0.62 * Math.sin(Math.PI * (0.14 + t * 0.8)); for (const q of [-1, 1]) { put(r, h, 0); if (q > 0) { put(r2, h2, 0); put(r2 + 0.16, h2 - w * 0.62, w); } else { put(r2 + 0.16, h2 - w * 0.62, -w); put(r2, h2, 0); } } }
      const g = new THREE.BufferGeometry(), m = p.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); void m; S.add(g, i > 9 ? 0x6b7a34 : i % 2 ? 0x4c8238 : 0x3a6c31, { at: [x, y, 0], shade: 0.4 });
    }
    return S.ball(0.16, 0x7a5428, { at: [x + 0.15, y - 0.12, 0.1] }, 7, 5).ball(0.16, 0x7a5428, { at: [x - 0.12, y - 0.14, -0.08] }, 7, 5).done(); },
  pine: (snow) => { const S = new Shape().tube(0.12, 0.2, 1.6, 0x5a4330, { at: [0, 0.8, 0] }, 6); for (let i = 0; i < 8; i++) { const R0 = 1.85 * (1 - i / 8.6) ** 0.85, g = new THREE.ConeGeometry(R0, 1.25, 14, 1, true), p = g.attributes.position; for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) { const q = Math.round(Math.atan2(p.getZ(k), p.getX(k)) / 6.2832 * 14), j = q % 2 ? 0.66 : 1.1; p.setXYZ(k, p.getX(k) * j, p.getY(k) - (q % 2 ? -0.12 : 0.22), p.getZ(k) * j); } g.computeVertexNormals(); S.add(g, (snow ? [0x9fb8b4, 0xe9f1f6, 0xc4d4d8, 0xffffff] : [0x24472b, 0x294f2f, 0x2e5733, 0x335f37])[i % 4], { at: [0, 1.35 + i * 0.72, 0], turn: [0.03, i * 1.3, 0], shade: 0.55 }); } return S.done(); },
  tree: () => tuft(tuft(new Shape().bar([0, 0, 0], [0.1, 1.6, 0], 0.24, 0x4d3d2d, 0.16).bar([0.1, 1.5, 0], [0.9, 3.0, 0.3], 0.12, 0x4d3d2d, 0.06).bar([0.1, 1.5, 0], [-0.8, 3.1, -0.3], 0.12, 0x4d3d2d, 0.06).bar([0.1, 1.5, 0], [0.1, 3.4, 0.2], 0.13, 0x4d3d2d, 0.06), 6, 3.4, 1.75, 0x3f6a30, 0.72, 3), 4, 4.5, 1.25, 0x4d7a38, 0.72, 8).done(),
  shrub: () => tuft(new Shape(), 3, 0.25, 0.62, 0xffffff, 0.75, 5).done(),
  rock: () => { const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.66 + 0.5 * noise(x * 2.3 + 9, z * 2.3 + y * 1.7 + 5) + 0.16 * noise(x * 7 + y * 5, z * 7 - y * 4); p.setXYZ(i, x * k * 1.25, y * k * 0.85, z * k); } g.computeVertexNormals(); return new Shape().add(g, 0xffffff, { at: [0, 0.35, 0], shade: 0.4 }).done(); },
  cactus: () => new Shape().tube(0.2, 0.24, 3, 0x5a8a4a, { at: [0, 1.5, 0] }, 9).ball(0.2, 0x5a8a4a, { at: [0, 3, 0] }).bar([0.1, 1.5, 0], [0.75, 1.65, 0], 0.13, 0x55843f).bar([0.75, 1.6, 0], [0.78, 2.5, 0], 0.13, 0x5a8a4a).ball(0.13, 0x5a8a4a, { at: [0.78, 2.5, 0] }).bar([-0.1, 1.1, 0], [-0.65, 1.2, 0], 0.12, 0x55843f).bar([-0.65, 1.15, 0], [-0.67, 1.85, 0], 0.12, 0x5a8a4a).ball(0.12, 0x5a8a4a, { at: [-0.67, 1.85, 0] }).done(),
  mesa: () => new Shape().lathe([[0, 0], [58, 0], [44, 12], [36, 17], [34, 38], [30, 40], [28, 56], [25, 58], [0, 59]], 0xc07043, { shade: 0.25, scale: [1.3, 1, 0.8] }, 11).done(),
  house: () => {
    /* a flat-roofed coast house: parapet, balcony, shutters, awning, steps, tank and washing on the roof */
    const S = new Shape(), wall = 0xf0e2c8, trim = 0xcdb48a, wood = 0x2b6a70, dark = 0x1a2a33, win = (x, y, z, w = 1.1, h = 1.3) => { S.box(w + 0.24, h + 0.24, 0.1, trim, { at: [x, y, z + 0.02] }).box(w, h, 0.08, dark, { at: [x, y, z + 0.06] }).box(0.06, h, 0.1, trim, { at: [x, y, z + 0.09] }).box(w, 0.05, 0.1, trim, { at: [x, y + h * 0.18, z + 0.09] }).box(w + 0.4, 0.1, 0.34, trim, { at: [x, y - h / 2 - 0.12, z + 0.14] }); for (const k of [-1, 1]) S.box(w * 0.46, h, 0.05, wood, { at: [x + k * w * 0.8, y, z + 0.14], turn: [0, k * -0.35, 0] }); };
    S.box(8, 4, 7, wall, { at: [0, 2, 0], shade: 0.18 }).box(8.3, 0.5, 7.3, 0xa8875c, { at: [0, 0.25, 0] }).box(8.5, 0.22, 7.6, trim, { at: [0, 4.05, 0] }).box(4.9, 3.1, 5.4, wall, { at: [-1.5, 5.6, -0.5], shade: 0.12 }).box(5.4, 0.2, 5.9, trim, { at: [-1.5, 7.2, -0.5] });
    for (const [x, z, w, d] of [[0, 3.6, 8.3, 0.16], [0, -3.6, 8.3, 0.16], [4.07, 0, 0.16, 7.3]]) S.box(w, 0.5, d, wall, { at: [x, 4.4, z] }); for (const [x, z, w, d] of [[-1.5, 2.3, 5.2, 0.14], [-1.5, -3.3, 5.2, 0.14], [1.1, -0.5, 0.14, 5.6], [-4.1, -0.5, 0.14, 5.6]]) S.box(w, 0.42, d, wall, { at: [x, 7.5, z] });
    win(-2.6, 2.2, 3.5); win(-0.5, 2.2, 3.5); win(-2.9, 5.8, 2.2, 0.95, 1.2); S.box(1.5, 2.3, 0.1, trim, { at: [-0.7, 5.25, 2.22] }).box(1.2, 2.15, 0.08, wood, { at: [-0.7, 5.15, 2.28] }); for (let i = 0; i < 16; i++) S.box(0.05, 0.62, 0.05, 0x3a2f26, { at: [-3.9 + i * 0.31, 4.95, 3.55] }); S.box(4.9, 0.07, 0.09, 0x3a2f26, { at: [-1.55, 5.28, 3.55] });
    S.box(1.7, 2.6, 0.12, trim, { at: [2.2, 1.7, 3.53] }).box(1.35, 2.35, 0.1, wood, { at: [2.2, 1.6, 3.6] }).box(0.05, 2.3, 0.12, 0x1c4a50, { at: [2.2, 1.6, 3.62] }).box(2.2, 0.2, 1.0, 0xa8875c, { at: [2.2, 0.32, 3.9] }).box(2.5, 0.18, 1.5, 0x9a7a52, { at: [2.2, 0.1, 4.1] }); for (let i = 0; i < 8; i++) S.box(0.42, 0.06, 1.7, i % 2 ? 0xe9dfc8 : 0xb8452c, { at: [0.75 + i * 0.42, 3.12, 4.25], turn: [0.3, 0, 0] }); for (const x of [0.62, 3.8]) S.bar([x, 0.1, 5.0], [x, 2.9, 5.0], 0.035, 0x3a2f26);
    S.tube(0.62, 0.66, 1.15, 0x17191d, { at: [2.6, 5.05, -1.9] }, 14).tube(0.2, 0.2, 0.1, 0x17191d, { at: [2.6, 5.68, -1.9] }, 10).bar([1.4, 4.2, 2.8], [1.4, 6.0, 2.8], 0.03, 0x3a2f26).bar([3.8, 4.2, 2.8], [3.8, 6.0, 2.8], 0.03, 0x3a2f26).bar([1.4, 5.9, 2.8], [3.8, 5.9, 2.8], 0.012, 0x3a2f26); [0xc7452c, 0xf2ead6, 0x2f6fb0, 0xe0a52e].forEach((c, i) => S.box(0.42, 0.62 + (i % 2) * 0.2, 0.02, c, { at: [1.75 + i * 0.55, 5.56 - (i % 2) * 0.1, 2.8] })); return S.done();
  },
  pole: () => new Shape().tube(0.09, 0.14, 8.2, 0x6a5138, { at: [0, 4.1, 0] }, 6).box(2.2, 0.12, 0.12, 0x5a442e, { at: [0, 7.6, 0] }).box(1.5, 0.12, 0.12, 0x5a442e, { at: [0, 7.0, 0] }).done(),
  lamp: () => new Shape().tube(0.06, 0.1, 7.4, 0x3a3d48, { at: [0, 3.7, 0] }, 6).bar([0, 7.35, 0], [2.3, 7.75, 0], 0.05, 0x3a3d48).box(0.9, 0.12, 0.3, 0xffe2a8, { at: [2.5, 7.7, 0] }).done(),
  board: () => new Shape().tube(0.14, 0.16, 5, 0x4a4d55, { at: [-2.6, 2.5, -0.1] }, 6).tube(0.14, 0.16, 5, 0x4a4d55, { at: [2.6, 2.5, -0.1] }, 6).box(8.3, 4.3, 0.2, 0x2a2c33, { at: [0, 6.4, -0.14] }).done(),
};

/** Leaves, bark, stone and plaster: broken up per pixel, so that a plain shape does not look plain. */
function plants(m) { m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = position * (length(instanceMatrix[0].xyz));'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR; float hq(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); } float nq(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hq(i), hq(i+vec3(1,0,0)), f.x), mix(hq(i+vec3(0,1,0)), hq(i+vec3(1,1,0)), f.x), f.y), mix(mix(hq(i+vec3(0,0,1)), hq(i+vec3(1,0,1)), f.x), mix(hq(i+vec3(0,1,1)), hq(i+vec3(1,1,1)), f.x), f.y), f.z); }`).replace('#include <color_fragment>', `#include <color_fragment>\n{ vec3 c = diffuseColor.rgb; float leaf = step(c.r * 1.12, c.g) * step(c.b * 1.2, c.g), a = nq(vR * 11.), b = nq(vR * 3.); c *= mix(.86 + .2 * b + .1 * a, .5 + .62 * smoothstep(.25, .75, a) + .4 * b, leaf); c.r += leaf * .03 * b * c.g * 4.; diffuseColor.rgb = c; }`); }; return m; }
export class World {
  constructor(renderer, scene, track, { shadows = true, lite = false } = {}) {
    this.reach = lite ? 0.62 : 1; this.lite = lite;
    this.scene = scene; this.track = track; const T = this.theme = THEMES[track.theme]; this.group = new THREE.Group(); scene.add(this.group); this.chunks = []; this.time = 0; this.flash = 0; this.trash = [];
    scene.fog = new THREE.Fog(T.fog, T.near * (lite ? 0.8 : 1), T.far * this.reach); scene.background = null; const dir = this.sunDir = new THREE.Vector3(...T.sunDir).normalize();
    this.sun = new THREE.DirectionalLight(T.sun, T.light); this.sun.castShadow = shadows; this.sun.shadow.mapSize.set(1024, 1024); const c = this.sun.shadow.camera; c.left = c.bottom = -34; c.right = c.top = 34; c.near = 1; c.far = 190; this.sun.shadow.bias = -0.0002; /* of the 189 m the light sees: more, and shadows come away from the tyres */ this.sun.shadow.normalBias = 0.05; this.hemi = new THREE.HemisphereLight(T.sky, T.ground, T.fill); this.group.add(this.sun, this.sun.target, this.hemi);
    const C = (h) => new THREE.Color(h), paint = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({ ...SKY, side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: C(T.top) }, mid: { value: C(T.mid) }, low: { value: C(T.fog) }, sunC: { value: C(T.sun) }, sunD: { value: dir }, r0: { value: C(T.ridge[0]) }, r1: { value: C(T.ridge[1]) }, cloud: { value: T.cloud }, night: { value: T.night && !T.rain ? 1 : 0 }, time: { value: 0 } } })); paint.frustumCulled = false;
    this.cube = new THREE.WebGLCubeRenderTarget(lite ? 768 : 1024, { type: THREE.HalfFloatType }); { const s = new THREE.Scene(); s.add(paint); new THREE.CubeCamera(0.1, 10, this.cube).update(renderer, s); paint.geometry.dispose(); paint.material.dispose(); }
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({ ...DOME, side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { map: { value: this.cube.texture }, flash: { value: 0 } } })); this.sky.frustumCulled = false; this.sky.renderOrder = 1; this.group.add(this.sky);
    if (T.sea) { this.sea = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...SEA, uniforms: { deep: { value: C(T.sea) }, low: { value: C(T.fog) }, mid: { value: C(T.mid) }, sunC: { value: C(T.sun) }, sunD: { value: dir }, time: { value: 0 }, far: { value: T.far * this.reach }, wave: { value: waves() } } })); this.trash.push(this.sea.material.uniforms.wave.value); this.sea.position.y = this.seaY = T.seaY ?? -3.2; this.group.add(this.sea); }
    this.#ground(); this.#things(); this.life=new Life(this.group,track,T,lite); this.#gates(); this.grass = new Grass(this.group, track, T, { lite }); if (T.miami) this.#miami();
    if (this.sea) for (const ch of this.chunks) ch.g.add(surf(track, ch.from, ch.to, T, this.seaY, this.sea.material.uniforms.wave.value, T.far * this.reach)); this.folk = new Folk(this.group, track, settle(track, T, lite), { lite }); if (T.birds) this.birds = new Birds(this.group, T);
  }
  #ground() {
    const T = this.theme, K = this.track, road = new THREE.MeshPhongMaterial({ map: roadTexture(T), shininess: T.wet ? 70 : 16, specular: new THREE.Color(T.wet ? 0x8a93b0 : 0x2a2622) }), land = new THREE.MeshLambertMaterial({ vertexColors: true, map: grain() }); const NQ = 'varying vec3 vW; float hq(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float nq(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hq(i), hq(i+vec2(1,0)), f.x), mix(hq(i+vec2(0,1)), hq(i+vec2(1,1)), f.x), f.y); }', paint = (m, code) => { m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NQ).replace('#include <color_fragment>', '#include <color_fragment>\n' + code); }; m.customProgramCacheKey = () => code; };
    /* stones in the tar, dark where the tyres run, dusty at the edges; earth and grass in tufts */
    paint(road, '{ float D = length(vViewPosition), k = clamp(1. - D / 40., 0., 1.), a = nq(vW.xz * 46.), b = nq(vW.xz * .7), x = abs(vMapUv.x - .5) * 14.; diffuseColor.rgb *= mix(1., .72 + .56 * a, k); diffuseColor.rgb *= .84 + .3 * b; float t = min(abs(x - 1.0), min(abs(x - 2.6), min(abs(x - 4.4), abs(x - 6.0)))); diffuseColor.rgb *= 1. - .16 * smoothstep(.5, .1, t); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .26, .18), smoothstep(6.3, 7.2, x + b * .8 - .4) * .55); }');
    paint(land, '{ float D = length(vViewPosition), k = clamp(1. - D / 70., 0., 1.), a = nq(vW.xz * 5.3), b = nq(vW.xz * 23.), g = step(diffuseColor.r, diffuseColor.g * 1.15); diffuseColor.rgb *= mix(1., (.7 + .4 * a) * (.72 + .5 * b), k); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.72, .92, .55), smoothstep(.55, .8, nq(vW.xz * .23)) * .6 * g); }'); tag(road, ROAD); this.trash.push(road, road.map, land, land.map);
    const side = [HALF + 0.02, HALF + 1.4, HALF + 2.6, 13, 18, 26, 38, 55, 78, 110, 150, 210, 300], ds = [...side.slice().reverse().map((x) => -x), ...side], grass = new THREE.Color(T.grass), dirt = new THREE.Color(T.dirt), rock = new THREE.Color(T.rock);
    for (let from = 0; from < K.total - ROW; from += CHUNK) {
      const n = Math.min(CHUNK, Math.floor((K.total - from) / ROW) * ROW) / ROW, g = new THREE.Group(), rp = [], ru = [], ri = [], lp = [], lc = [], lu = [], li = [];
      for (let i = 0; i <= n * 2; i++) { const s = from + i * ROW / 2; for (const d of [-HALF, HALF]) { K.place(s, d, P); rp.push(P.x, P.y + 0.03, P.z); ru.push(d < 0 ? 0 : 1, s / 24); } if (i) { const a = i * 2; ri.push(a - 2, a - 1, a, a - 1, a + 1, a); } }
      for (let i = 0; i <= n; i++) {
        const s = from + i * ROW; for (const d of ds) {
          const k = K.bend(s), D = Math.abs(d) > 60 && k * d > 0 ? clamp(d, -0.75 / Math.abs(k), 0.75 / Math.abs(k)) : d; K.place(s, D, P); lp.push(P.x, P.y - (Math.abs(d) < HALF + 1 ? 0 : 0.02), P.z); lu.push(P.x / 7, P.z / 7); const a = Math.abs(d), m = fbm(P.x * 0.03, P.z * 0.03);
          col.copy(grass).lerp(dirt, smooth(0.35, 0.62, m)); if (a < HALF + 3) col.lerp(dirt, 0.85); if (T.night && !T.rain) col.setHex(a < 13 ? 0x5b5a66 : 0x3e3d49); const steep = Math.abs(K.rise(s, d + 2, P) - K.rise(s, d - 2, P)) / 4; col.lerp(rock, smooth(0.42, 0.85, steep)); if (T.miami) { if (d < 0) col.setHex(a < 30 ? 0xb9aca2 : 0x9fb080); else if (a > 13.2) col.copy(tmp.setHex(0xf0dcb4)).lerp(grass, smooth(20, 15, a)); if (d > 0 && P.y < this.seaY + 0.35) col.multiplyScalar(0.72); } else if (T.sea && P.y < 1.4 && d > 0) col.lerp(tmp.setHex(0xe8cf9c), smooth(1.4, -1.2, P.y)); col.multiplyScalar(0.8 + 0.38 * noise(P.x * 0.09, P.z * 0.09)); lc.push(col.r, col.g, col.b);
        }
        if (i) { const w = ds.length, a = (i - 1) * w, b = i * w; for (let j = 0; j < w - 1; j++) { if (j === side.length - 1) continue; li.push(a + j, a + j + 1, b + j, a + j + 1, b + j + 1, b + j); } }
      }
      const mk = (p, u, id, m, c) => { const x = new THREE.BufferGeometry(); x.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); x.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); if (c) x.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); x.setIndex(id); x.computeVertexNormals(); const q = new THREE.Mesh(x, m); q.receiveShadow = true; g.add(q); return q; };
      mk(rp, ru, ri, road); mk(lp, lu, li, land, lc); this.group.add(g); this.chunks.push({ from, to: from + n * ROW, g });
    }
  }
  #place(name, geo, mat, list, shadow, low) {
    /* one InstancedMesh a length of road */
    for (const ch of this.chunks) { const L = list.filter((o) => o.s >= ch.from && o.s < ch.to); if (!L.length) continue; const I = new THREE.InstancedMesh(geo, mat, L.length), o3 = new THREE.Object3D(); L.forEach((o, i) => { this.track.place(o.s, o.d, P); o3.position.set(P.x, P.y + (o.y ?? 0) - (o.sink ?? 0), P.z); o3.rotation.set(0, (o.face === undefined ? o.yaw ?? 0 : -P.h + o.face), o.tilt ?? 0); if (Array.isArray(o.k)) o3.scale.set(...o.k); else o3.scale.setScalar(o.k ?? 1); o3.updateMatrix(); I.setMatrixAt(i, o3.matrix); I.setColorAt(i, col.set(o.tint ?? 0xffffff).multiplyScalar(o.lit ?? 1)); }); I.name = name; I.castShadow = shadow; I.computeBoundingSphere(); ch.g.add(I); if (low) { const J = new THREE.InstancedMesh(low, mat, L.length); J.name = name + '-far'; J.instanceMatrix = I.instanceMatrix; J.instanceColor = I.instanceColor; J.boundingSphere = I.boundingSphere; ch.g.add(J); (ch.pairs ??= []).push([I, J]); } }
  }
  #things() {
    const T = this.theme, K = this.track, r = rng(K.seed * 17 + 3), end = K.total - 60, mat = plants(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), W = T.props, scatter = (per, near, far, more, bias = 1.8) => { const L = []; for (let s = 6; s < end; s += CHUNK / per * (0.5 + r())) { const sd = r() < 0.5 ? -1 : 1, d = sd * (near + r() ** bias * (far - near)); if (T.sea && d > 26) continue; if ((K.theme === 'mountain' || T.snow) && d > 0 && r() < 0.35) continue; L.push({ s, d, yaw: r() * 6.28, k: 0.75 + r() * 0.6, sink: 0.12, ...more?.(d) }); } return L; }; this.trash.push(mat); this.glows = [];
    const LK = plantsKit(), sway = windy(plants(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), 0.0022, 0.012), sway2 = windy(plants(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), 0.0018, 0.003); this.trash.push(sway, sway2);
    // Twin flags and a speed board mark each fan challenge.
    const gates=fanGates(K).map(s=>({s,d:0,face:0}));
    const arch=new Shape();
    for(const x of [-7.85,7.85]){
      arch.bar([x,0,0],[x,6.8,0],.072,0x21252d);
      arch.box(.65,4.8,.08,0x1caca1,{at:[x,3.5,0]});
      for(let i=0;i<4;i++) arch.box(.69,.17,.1,0xffdb64,{at:[x,2+i*.7,0],turn:[0,0,.36]});
    }
    arch.box(15.8,.18,.18,0x18202a,{at:[0,6.4,0]});
    this.#place('fan gate',arch.done(),mat,gates,false);
    const sign=texture(canvas(768,128,(g)=>{
      g.fillStyle='#092c33';g.fillRect(0,0,768,128);
      g.fillStyle='#ffcf46';g.fillRect(0,0,768,6);g.fillRect(0,122,768,6);
      g.textAlign='center';g.font='900 52px sans-serif';g.fillText('CROWD BOOST   '+FAN_SPEED+' KM/H',384,83,714);
    }));
    const board=new THREE.MeshBasicMaterial({map:sign});
    this.trash.push(board,sign);
    this.#place('speed board',new THREE.PlaneGeometry(8,1.33),board,gates.map(o=>({...o,y:6.23,d:0,s:o.s-.15})),false);
    if(K.theme==='forest'){
      const cedars=[];
      for(let s=9;s<end;s+=9+r()*5) for(const side of [-1,1])
        cedars.push({s:s+r()*6,d:side*(14.2+r()*3),yaw:r()*6.28,k:1.45+r()*.95,tint:r()<.5?0x9bd0af:0xc0e49d});
      this.#place('cedars',PROPS.pine(false),sway2,cedars,true);
      const logs=new Shape();
      for(const [x,y] of [[-.42,.43],[.42,.43],[0,1.13]]) {
        logs.bar([x,y,-3],[x,y,3],.42,0x654126,.38,9);
        logs.bar([x,y,2.99],[x,y,3.03],.34,0xe2b57a,.34,9);
      }
      this.#place('lumber',logs.done(),mat,scatter(3,11,14,()=>({face:0})),true);
    }
    if(K.theme==='canyon'||K.theme==='desert'){
      const sandstone=new Shape();
      for(let j=0;j<7;j++){
        const w=9-j*.77;
        sandstone.tube(w-.6,w,3.35,[0x913b29,0xc45e35,0xd8864b,0x9b452d][j%4],{at:[j*.32,1.55+j*3.05,0],shade:.38},8);
      }
      this.#place('sandstone',sandstone.done(),mat,scatter(K.theme==='canyon'?9:3,32,97,()=>({k:[.65+r(),.68+r()*1.6,.78+r()],sink:3})),true);
    }
    if(T.night && !T.rain){
      const line=new Shape(),lit=new THREE.MeshBasicMaterial({vertexColors:true});
      this.trash.push(lit);
      for(let j=-6;j<=6;j++){
        const x=j*1.24,y=7.35+.025*x*x;
        line.bar([x-.63,7.35+.025*(x-.63)**2,0],[x+.63,7.35+.025*(x+.63)**2,0],.023,0x251a25);
        line.ball(.32,[0xff4b36,0xffb330,0xff5398][(j+6)%3],{at:[x,y-.37,0],scale:[1,1.25,1]},9,6);
        line.tube(.14,.14,.14,0xffd46a,{at:[x,y-.77,0]},8);
      }
      const strands=[];
      for(let s=35;s<end;s+=K.theme==='lantern'?50:190){
        strands.push({s,d:0,face:0,lit:1.8});
        if(K.theme==='lantern') strands.push({s:s+8,d:0,face:0,lit:1.4});
      }
      this.#place('lanterns',line.done(),lit,strands,false);
      const poles=new Shape();
      for(const x of [-8.2,8.2]) poles.bar([x,0,0],[x,9.1,0],.07,0x3d2d33);
      this.#place('festival posts',poles.done(),mat,strands,false);
    }
    if (W.palm) this.#place('palm', PROPS.palm(), sway, scatter(W.palm, 10.5, 60, () => ({ tilt: (r() - 0.5) * 0.2, k: 0.85 + r() * 0.5 })), true);
    if (W.pine) this.#place('pine', PROPS.pine(T.snow), sway2, scatter(W.pine, 12, 130, () => ({ k: 0.8 + r() * 1.1, tint: T.snow ? [0xf4faff, 0xdfeaf4, 0xcfdde8][r() * 3 | 0] : [0xffffff, 0xe6f0d0, 0xcfe2d8][r() * 3 | 0] }), 1.4), true);
    if (W.tree) { const L = scatter(W.tree, 12.5, 110, () => ({ k: 1 + r() * 0.9, tint: [0x86a04a, 0x6f9440, 0x97a552, 0x5f8a42][r() * 4 | 0] })); this.#place('leaves', LK.crown.clone(), LK.leaves, L, true); this.#place('trunk', LK.trunk.clone(), mat, L.map((o) => ({ ...o, tint: 0xffffff })), true); }
    if (W.cactus) this.#place('cactus', PROPS.cactus(), mat, scatter(W.cactus, 11, 90, () => ({ k: 0.7 + r() * 0.9 })), true);
    if (W.shrub) this.#place('shrub', LK.bush.clone(), LK.flowers, scatter(W.shrub, T.miami ? 13.6 : 9.6, T.miami ? 17 : 45, () => ({ k: 0.8 + r() * 1.3, tint: r() < (T.bloom ?? 0.08) ? [0xff5fa0, 0xffa0c8, 0xffb648, 0xe86adf][r() * 4 | 0] : new THREE.Color(T.grass).lerp(new THREE.Color(0x5d8a3a), 0.4 + r() * 0.4).multiplyScalar(1.15).getHex() })), false);
    if (W.rock) this.#place('rock', PROPS.rock(), mat, scatter(W.rock, 16, 110, () => ({ k: 0.4 + r() ** 3 * 4.4, sink: 0.3, tint: T.rock })), true);
    if (W.mesa) this.#place('mesa', PROPS.mesa(), mat, scatter(W.mesa, 190, 330, () => ({ k: 0.6 + r() * 0.7, sink: 6 }), 1), false);
    if (W.house) this.#place('house', PROPS.house(), mat, scatter(W.house, 19, 60, (d) => ({ d: T.sea ? -Math.abs(d) : d, face: (T.sea || d < 0) ? Math.PI / 2 * -1 + Math.PI : -Math.PI / 2, k: 0.9 + r() * 0.35, sink: 0.6, tint: [0xffffff, 0xffe0c0, 0xcfe6ea, 0xffd0c4, 0xf4ecc0][r() * 5 | 0] })), false);
    if (W.pole) { const L = []; for (let s = 10; s < end; s += CHUNK / W.pole) L.push({ s, d: -10.4, face: 0 }); this.#place('pole', PROPS.pole(), mat, L, true); const wire = []; for (let i = 0; i < L.length - 1; i++) for (const x of [-1, 1]) for (let k = 0; k < 6; k++) for (const t of [k / 6, (k + 1) / 6]) { K.place(lerp(L[i].s, L[i + 1].s, t), -10.4 + x, P); wire.push(P.x, P.y + 7.6 - 4 * 0.75 * t * (1 - t), P.z); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x2b2622, transparent: true, opacity: 0.65 })); l.frustumCulled = false; this.group.add(l); }
    if (W.wall) { const L = []; for (let s = 4; s < end; s += 4) L.push({ s, d: HALF + 2.1, face: 0, tint: Math.floor(s / 4) % 2 ? 0xfff6e6 : 0xf0e2c8 }); this.#place('wall', new Shape().box(0.42, 0.72, 3.5, 0xffffff, { at: [0, 0.36, 0], shade: 0.25 }).done(), mat, L, false); }
    if (W.rail) { const L = []; for (let s = 4; s < end; s += 4) L.push({ s, d: HALF + 2, face: 0 }); this.#place('rail', new Shape().box(0.07, 0.3, 4.05, 0xd4dade, { at: [0, 0.68, 0], shade: 0.3 }).box(0.12, 0.8, 0.14, 0x8d949a, { at: [0.08, 0.4, 0] }).done(), mat, L, false); }
    /* chevrons on the outside of a bend, billboards */
    { const L = []; for (let s = 90; s < end; s += 16) { const k = K.bend(s); if (Math.abs(k) > 0.0026) L.push({ s, d: -Math.sign(k) * (HALF + 3.1), face: 0, k: [k > 0 ? 1 : -1, 1, 1] }); } const t = texture(canvas(128, 128, (g) => { g.fillStyle = '#17110d'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#ffb000'; g.beginPath(); g.moveTo(26, 14); g.lineTo(62, 14); g.lineTo(104, 64); g.lineTo(62, 114); g.lineTo(26, 114); g.lineTo(68, 64); g.fill(); }), false), m = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: T.night ? 0.75 : 0.12 }); this.trash.push(m, t); this.#place('chev', new THREE.PlaneGeometry(1.1, 1.1).translate(0, 1.35, 0), m, L, false); }
    if (W.sign !== 0) { const L = []; for (let s = 260; s < end; s += CHUNK / (W.sign ?? 1) * (0.7 + r() * 0.6)) L.push({ s, d: -(17 + r() * 3), face: 0.3, sink: 0.2, n: r() * 6 | 0 }); this.#place('boards', PROPS.board(), mat, L, false); const t = texture(boards(), false); this.trash.push(t); for (let i = 0; i < 6; i++) { const g = new THREE.PlaneGeometry(8, 4), u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setXY(k, (i % 2 + u.getX(k)) / 2, 1 - (Math.floor(i / 2) + 1 - u.getY(k)) / 3); const m = new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: T.night ? 0.8 : 0.1 }); this.trash.push(m); this.#place('board' + i, g.translate(0, 6.4, 0), m, L.filter((o) => o.n === i), false); } }
    if (W.tower) {
      for (let v = 0; v < 3; v++) { const L = []; for (const sd of [-1, 1]) for (let s = v * 8; s < end; s += CHUNK / W.tower * 3 * (0.75 + r() * 0.4)) { const h = 12 + r() ** 2 * 60, w = 13 + r() * 8, back = r() < 0.4; L.push({ s, d: sd * ((back ? 44 : 22) + r() * 5), face: 0, k: [w, back ? h * 1.6 : h, 12 + r() * 6], tint: [0xb8a8c8, 0xa8b4d0, 0xd0b0a8, 0x9aa0b8][r() * 4 | 0] }); } const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), a = texture(facade(false, 11 + v), false), e = texture(facade(true, 11 + v), false), m = new THREE.MeshLambertMaterial({ map: a, emissive: 0xffffff, emissiveMap: e, emissiveIntensity: 1.25 }); this.trash.push(m, a, e); this.#place('tower' + v, g, m, L, false); }
      const L = []; for (let s = 12; s < end; s += CHUNK / W.lamp * 2) { L.push({ s, d: -HALF - 1.9, face: 0 }, { s: s + CHUNK / W.lamp, d: HALF + 1.9, face: Math.PI }); } this.#place('lamp', PROPS.lamp(), mat, L, false); for (const o of L) this.glows.push({ s: o.s, d: o.d * 0.72, y: 7.55, size: 3.4, color: 0xffb55a }); this.pools = L.map((o) => ({ s: o.s, d: o.d * 0.66 }));
      const t = texture(signs(), false); this.trash.push(t); for (let i = 0; i < 12; i++) { const N = []; for (let s = 30 + i * 9; s < end; s += CHUNK / W.neon * 12 * (0.7 + r() * 0.5)) { const sd = r() < 0.5 ? -1 : 1; N.push({ s, d: sd * (12.6 + r() * 1.5), face: 0, y: 3.4 + r() * 6, k: 0.8 + r() * 0.7 }); } const g = new THREE.PlaneGeometry(4.4, 2.5), u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setXY(k, (i % 4 + 0.04 + u.getX(k) * 0.92) / 4, 1 - (Math.floor(i / 4) + 1 - u.getY(k)) / 3); const m = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }); m.color.setScalar(1.5); this.trash.push(m); this.#place('neon' + i, g, m, N, false); }
      this.#pools(this.pools.map((o) => ({ ...o, face: 0 })));
    }
  }
  /** Light on the wet road under every lamp. */
  #pools(list) {
      const pt = texture(canvas(64, 64, (g) => { const G = g.createRadialGradient(32, 32, 2, 32, 32, 32); G.addColorStop(0, 'rgba(255,190,110,.75)'); G.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = G; g.fillRect(0, 0, 64, 64); }), false), pm = new THREE.MeshBasicMaterial({ map: pt, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 }); this.trash.push(pt, pm); this.#place('pool', new THREE.PlaneGeometry(11, 17).rotateX(-Math.PI / 2).translate(0, 0.07, 0), pm, list, false);
  }
  /** The strip: hotels on one side, the beach on the other. */
  #miami() {
    const T = this.theme, K = this.track, r = rng(K.seed * 5 + 1), end = K.total - 60, mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), glass = new THREE.MeshStandardMaterial({ color: 0x1b3947, roughness: 0.06, metalness: 0.75, envMapIntensity: 1.6 }), lit = new THREE.MeshBasicMaterial(), kinds = hotels(), rows = kinds.map(() => []), signs = [], face = Math.PI / 2; this.trash.push(mat, glass, lit);
    for (let s = 24, n = 0; s < end; n++) { const i = r() * 3 | 0, w = kinds[i].w; s += w / 2; rows[i].push({ s, d: -21.5, face, tint: PASTEL[(n * 3 + (r() * 2 | 0)) % 7] }); signs.push({ s, d: -21.5 + kinds[i].z + 0.1, y: kinds[i].top, face, n: r() * 8 | 0 }); s += w / 2 + 2.5 + r() * 4; }
    if (T.night) { const L = []; for (let s = 12; s < end; s += 46) L.push({ s, d: -HALF - 1.9, face: 0 }, { s: s + 23, d: HALF + 1.9, face: Math.PI }); this.#place('lamp', PROPS.lamp(), mat, L, false); for (const o of L) this.glows.push({ s: o.s, d: o.d * 0.72, y: 7.55, size: 3.4, color: 0xffb55a }); this.#pools(L.map((o) => ({ s: o.s, d: o.d * 0.66, face: 0, tint: r() < 0.6 ? 0x9a9a9a : 0xa05a88 }))); }
    kinds.forEach((k, i) => { this.#place('hotel' + i, k.wall, mat, rows[i], false); this.#place('panes' + i, k.glass, T.night ? lit : glass, rows[i].map((o) => ({ ...o, tint: T.night ? [0xffb45e, 0xffd08a, 0xff7ac8, 0x6ad8ff, 0x3a3050][r() * 5 | 0] : 0xffffff })), false); });
    const nt = texture(names(), false); this.trash.push(nt); for (let i = 0; i < 8; i++) { const g = new THREE.PlaneGeometry(5.6, 0.7), u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setY(k, 1 - (i + 1 - u.getY(k)) / 8); const m = new THREE.MeshBasicMaterial({ map: nt, transparent: true, depthWrite: false }); m.color.setScalar(2.2); this.trash.push(m); this.#place('name' + i, g, m, signs.filter((o) => o.n === i), false); }
    for (let v = 0; v < 2; v++) { const L = []; for (let s = v * 22; s < end; s += 34 + r() * 34) L.push({ s, d: -(52 + r() * 34), face, k: [17 + r() * 10, 30 + r() ** 2 * 62, 15 + r() * 7], tint: [0xffffff, 0xe8f0f4, 0xfff0e2][r() * 3 | 0] }); const t = texture(condo(5 + v), false), m = new THREE.MeshPhongMaterial({ map: t, specular: 0x445566, shininess: 60 }); if (T.night) { m.emissive.set(0xffffff); m.emissiveMap = texture(facade(true, 31 + v), false); m.emissiveIntensity = 1.1; m.color.set(0x8088a8); this.trash.push(m.emissiveMap); } this.trash.push(t, m); this.#place('condo' + v, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), m, L, false); }
    const walk = []; for (let s = 2; s < end; s += 4) walk.push({ s, d: HALF + 3.35, face: 0 }, { s, d: -HALF - 3.35, face: Math.PI }); this.#place('walk', slab(), mat, walk, false, slabLow());
    const palm = windy(plants(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), 0.0022, 0.012), P2 = []; this.trash.push(palm); for (let s = 14; s < end; s += 17) P2.push({ s: s + r() * 2, d: HALF + 6.3 + r() * 0.8, yaw: r() * 6.28, k: 1.05 + r() * 0.4, tilt: (r() - 0.5) * 0.14 }, { s: s + 8 + r() * 2, d: -HALF - 1.9, yaw: r() * 6.28, k: 1.1 + r() * 0.3, tilt: (r() - 0.5) * 0.08 }); this.#place('palms', PROPS.palm(), palm, P2, true, PROPS.palm(true));
    const many = (every, a, b, more) => { const L = []; for (let s = 20; s < end; s += every * (0.4 + r() * 1.2)) L.push({ s, d: a + r() * (b - a), yaw: r() * 6.28, ...more?.() }); return L; }; this.#place('parasol', parasol(), mat, many(8, 18, 33, () => ({ tint: [0xffffff, 0xffe9a8, 0xb8f0ea, 0xffc4d4][r() * 4 | 0] })), false); this.#place('hut', hut(), mat, many(150, 27, 32, () => ({ yaw: undefined, face: -Math.PI / 2 + Math.PI, tint: [0xffffff, 0xfff0b0, 0xc8f4ff][r() * 3 | 0] })), false); const sails = windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.0016, 0); this.trash.push(sails); this.#place('boat', boat(), sails, many(95, 95, 260, () => ({ k: 1 + r() * 0.5 })).map((o) => { K.place(o.s, o.d, P); return { ...o, y: this.seaY - P.y - 0.1 }; }), false);
  }
  #gates() {
    const K = this.track, make = (s, word, back) => { const t = texture(canvas(1024, 160, (g) => { g.fillStyle = back; g.fillRect(0, 0, 1024, 160); for (let i = 0; i < 32; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#17110d' : '#fff3dc'; g.fillRect(i * 32, j * 16, 32, 16); g.fillRect(i * 32, 128 + j * 16, 32, 16); } g.fillStyle = '#17110d'; g.font = '800 92px Bahnschrift, Arial Narrow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, 512, 84); }), false), G = new THREE.Group(), post = new THREE.Mesh(new Shape().tube(0.22, 0.26, 7.4, 0xffb000, { at: [-9, 3.7, 0] }).tube(0.22, 0.26, 7.4, 0xffb000, { at: [9, 3.7, 0] }).done(), new THREE.MeshLambertMaterial({ vertexColors: true })), b = new THREE.Mesh(new THREE.BoxGeometry(18.4, 2.7, 0.3), new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: this.theme.night ? 0.7 : 0.15 })); b.position.y = 6.6; G.add(post, b); K.place(s, 0, P); G.position.set(P.x, P.y, P.z); G.rotation.y = -P.h; this.group.add(G); this.trash.push(t, b.material);
      const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 2.4).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: texture(canvas(448, 80, (g) => { for (let i = 0; i < 28; i++) for (let j = 0; j < 5; j++) { g.fillStyle = (i + j) % 2 ? '#17181c' : '#f4f1e8'; g.fillRect(i * 16, j * 16, 16, 16); } }), false), polygonOffset: true, polygonOffsetFactor: -3 })); line.position.set(P.x, P.y + 0.05, P.z); line.rotation.y = -P.h; line.receiveShadow = true; this.group.add(line); this.trash.push(line.material.map); };
    make(START + 2.4, 'DRAGON BOOSTER', '#ffb000'); make(K.finish, 'FINISH', '#ff5d4a');
  }
  update(dt, cam, focus, s, rider, race = dt) {
    this.life.update(race,s,rider);
    WIND.value = (WIND.value + dt) % 3600; this.folk.update(race, cam, rider); this.grass.update(s); this.birds?.update(race, this.track, s);
    this.time += dt; const T = this.theme; this.sky.position.copy(cam.position); this.sky.scale.setScalar(cam.far * 0.9); if (this.sea) { this.sea.position.x = cam.position.x; this.sea.position.z = cam.position.z; this.sea.material.uniforms.time.value = this.time; }
    if (T.rain) { this.next = (this.next ?? 5) - dt; if (this.next < 0) { this.next = 5 + Math.random() * 9; this.flash = 1; this.onThunder?.(); } } this.flash = Math.max(0, this.flash - dt * 3.2); const f = this.flash * (Math.sin(this.time * 60) > 0 ? 1 : 0.4); this.sky.material.uniforms.flash.value = f * 0.5; this.hemi.intensity = T.fill + f * 3;
    this.sun.target.position.copy(focus); this.sun.position.copy(focus).addScaledVector(this.sunDir, 90); for (const c of this.chunks) { c.g.visible = c.to > s - 60 && c.from < s + T.far * this.reach * 1.02; if (c.pairs && c.g.visible) { const near = c.from < s + (this.lite ? 60 : 130); for (const [I, J] of c.pairs) { I.visible = near; J.visible = !near; } } }
  }
  dispose() { this.cube.dispose(); this.scene.remove(this.group); /* materials are left alone: letting go of them would throw away the compiled shaders the next race needs */ this.group.traverse((o) => { o.geometry?.dispose(); o.dispose?.(); }); for (const x of this.trash) if (!x.isMaterial) x.dispose(); this.sun.shadow.map?.dispose(); }
}
export { STEP };
