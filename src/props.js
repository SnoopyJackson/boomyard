// Procedural vegetation & set dressing. Each prop = solid geometry + optional leaf cards.
import * as THREE from 'three';
import { U, GLSL, V3 } from './shared.js';
import { rng } from './noise.js';
const C = h => new THREE.Color(h);
export function bake(parts) { // parts: [geometry, color|fn(p,n)->Color, matrix?, normalMode?]
  const P = [], N = [], K = [], T = [];
  for (const [g0, col, m, puff] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0.clone(); if (m) g.applyMatrix4(m);
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = col.isColor ? col : typeof col === 'function' ? null : C(col), v = V3(), nn = V3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); nn.fromBufferAttribute(n, i); if (puff) nn.lerp(v.clone().sub(puff).normalize(), .85).normalize();
      const k = c || col(v, nn); P.push(v.x, v.y, v.z); N.push(nn.x, nn.y, nn.z); K.push(k.r, k.g, k.b); T.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
  g.computeBoundingSphere(); return g;
}
export const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sy, sz) => new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(s, sy ?? s, sz ?? sy ?? s));
export const cyl = (a, b, h, n = 10, k = 1) => new THREE.CylinderGeometry(a, b, h, n, k);
export const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
export const sph = (r, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b);
export const tor = (r, t, a = 8, b = 20, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, a, b, arc);
export function lathe(pts, n = 20) { return new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n); }
export function tube(pts, r0, r1, seg = 10, rad = 7) {
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, 1, rad), p = g.attributes.position, curve = new THREE.CatmullRomCurve3(pts), v = V3();
  for (let i = 0; i <= seg; i++) { const c = curve.getPointAt(i / seg), r = r0 + (r1 - r0) * (i / seg); for (let j = 0; j <= rad; j++) { const q = i * (rad + 1) + j; v.fromBufferAttribute(p, q).sub(c).multiplyScalar(r).add(c); p.setXYZ(q, v.x, v.y, v.z); } }
  return g;
}
function rockGeo(R, seed, flat = .75) {
  const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, v = V3(), r = rng(seed), pl = [];
  for (let i = 0; i < 13; i++) pl.push([V3(r() - .5, r() - .4, r() - .5).normalize(), .62 + r() * .3]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let d = 1; for (const [n, o] of pl) { const k = v.dot(n); if (k > 0) d = Math.min(d, o / k); } v.multiplyScalar(R * d); p.setXYZ(i, v.x, v.y * flat, v.z); }
  g.computeVertexNormals(); return g;
}
const card = (w, h) => { const g = new THREE.PlaneGeometry(w, h, 2, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -.18 * w * Math.pow(p.getX(i) / w * 2, 2)); g.computeVertexNormals(); return g; };
function leafTex(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), r = rng(kind.length * 77 + kind.charCodeAt(0));
  const leaf = (px, py, a, l, w, sh) => { x.save(); x.translate(px, py); x.rotate(a); const g = x.createLinearGradient(0, -w, 0, w); g.addColorStop(0, `hsl(0 0% ${sh + 12}%)`); g.addColorStop(.5, `hsl(0 0% ${sh}%)`); g.addColorStop(1, `hsl(0 0% ${sh - 16}%)`); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * .45, -w, l, 0); x.quadraticCurveTo(l * .45, w, 0, 0); x.fill(); x.strokeStyle = `hsl(0 0% ${sh + 18}% / .5)`; x.lineWidth = 1; x.beginPath(); x.moveTo(0, 0); x.lineTo(l, 0); x.stroke(); x.restore(); };
  if (kind === 'leaf') for (let i = 0; i < 95; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 88; leaf(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, a + r() - .5, 26 + r() * 16, 8 + r() * 5, 52 + r() * 34); }
  if (kind === 'pine') { x.lineCap = 'round'; for (let i = 0; i < 900; i++) { const t = r(), sx = 128 + (r() - .5) * 26 * (1 - t), sy = 8 + t * 235, s = r() < .5 ? -1 : 1, l = (18 + 90 * (1 - Math.abs(t - .3))) * (.5 + r() * .5); x.strokeStyle = `hsl(0 0% ${45 + r() * 40}%)`; x.lineWidth = 2; x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + s * l * .8, sy + l * .42); x.stroke(); } }
  if (kind === 'palm' || kind === 'fern') { const n = kind === 'palm' ? 34 : 24; for (let i = 0; i < n; i++) { const t = i / n, l = (kind === 'palm' ? 112 : 96) * Math.sin(Math.PI * Math.min(1, .16 + t * .86)); for (const s of [-1, 1]) leaf(128, 250 - t * 240, -Math.PI / 2 + s * (1.05 - t * .5), l, kind === 'palm' ? 6.5 : 8, 50 + r() * 30); } x.strokeStyle = '#ddd'; x.lineWidth = 5; x.beginPath(); x.moveTo(128, 256); x.lineTo(128, 8); x.stroke(); }
  // Bleed colour under transparent texels so mipmaps have no dark fringe
  const im = x.getImageData(0, 0, 256, 256); for (let i = 0; i < im.data.length; i += 4) if (im.data[i + 3] < 8) { im.data[i] = im.data[i + 1] = im.data[i + 2] = 150; im.data[i + 3] = 1; } x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const LT = {}; const tex = k => LT[k] ||= leafTex(k);

const WIND = `uniform float uTime;uniform vec3 uWind;uniform vec4 uBlast;
 vec3 windOff(vec3 w,float k){float g=.55+.45*sin(uTime*.7+w.x*.06+w.z*.05);vec3 o=uWind*(sin(uTime*2.1+w.x*.55+w.z*.4)*.5+.55)*g*k;o.x+=sin(uTime*5.3+w.z*3.)*.05*k;vec3 d=w-uBlast.xyz;float l=length(d);o+=normalize(d+1e-3)*uBlast.w*exp(-l*.13)*k*2.2;return o;}`;
export function foliageMaterial({ map = null, sway = 1, grass = false, glow = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, alphaTest: map ? .42 : 0, side: THREE.DoubleSide, roughness: .72, envMapIntensity: .7 });
  const hook = (s, depth) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = WIND + 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 wp=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;vec3 wo=windOff(wp,${grass ? 'uv.y*uv.y*.34' : `clamp(length(position.xz)*.1+position.y*.03,0.,.5)*${sway.toFixed(2)}`});
      transformed+=(vec4(wo,0.)*modelMatrix*instanceMatrix).xyz/dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz);vW=wp;`);
    if (depth) return;
    s.fragmentShader = 'varying vec3 vW;uniform vec3 uSunDir,uSunCol;uniform float uTime,uCloud;\n' + GLSL + s.fragmentShader
      .replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
      .replace('#include <aomap_fragment>', `float cs=mix(1.,smoothstep(.36,.56,fbm(vW.xz*.013+uTime*.012)),uCloud*.6);
        float tr=pow(max(dot(normalize(vW-cameraPosition),uSunDir),0.),3.);reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*tr*.22;reflectedLight.directDiffuse*=cs;reflectedLight.directSpecular*=.35*cs;
        ${grass ? 'float ga=smoothstep(-.1,.75,vMapUvG.y);reflectedLight.indirectDiffuse*=.35+.65*ga;reflectedLight.directDiffuse*=.45+.55*ga;' : ''}${glow ? `totalEmissiveRadiance+=diffuseColor.rgb*${glow.toFixed(2)};` : ''}`);
    if (grass) { s.vertexShader = 'varying vec2 vMapUvG;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMapUvG=uv;'); s.fragmentShader = 'varying vec2 vMapUvG;\n' + s.fragmentShader; }
  };
  m.onBeforeCompile = s => hook(s, false); m.customProgramCacheKey = () => 'fol' + sway + grass + glow + !!map;
  const d = new THREE.MeshDepthMaterial({ map, alphaTest: map ? .42 : 0, side: THREE.DoubleSide }); d.onBeforeCompile = s => hook(s, true); d.customProgramCacheKey = () => 'fold' + sway + !!map; m.userData.depth = d;
  return m;
}
export function solidMaterial({ rough = .85, metal = 0, glow = 0, bump = 1, clear = 0 } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: rough, metalness: metal, clearcoat: clear, clearcoatRoughness: .25 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'varying vec3 vO;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
    s.fragmentShader = 'varying vec3 vO;uniform float uTime;\n' + GLSL + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat bh=vn3(vO*5.)*.5+vn3(vO*13.)*.3+vn3(vO*31.)*.2;diffuseColor.rgb*=mix(1.,.62+.76*bh,${(bump * .8).toFixed(2)});`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(roughness+(bh-.5)*.35*${bump.toFixed(2)},.04,1.);`)
      .replace('#include <normal_fragment_maps>', `{vec3 q=dFdx(vViewPosition),w=dFdy(vViewPosition);float fd=1.-smoothstep(.006,.03,length(fwidth(vO)));float hx=dFdx(bh)*fd,hy=dFdy(bh)*fd;vec3 r1=cross(w,normal),r2=cross(normal,q);float dt=dot(q,r1);vec3 gr=sign(dt)*(hx*r1+hy*r2);normal=normalize(abs(dt)*normal+gr*${(bump * .09).toFixed(3)});}`)
      .replace('#include <emissivemap_fragment>', glow ? `totalEmissiveRadiance+=diffuseColor.rgb*${glow.toFixed(2)}*(.8+.2*sin(uTime*1.7+vO.x*3.));` : '');
  };
  m.customProgramCacheKey = () => ['sol', glow, bump].join(); return m;
}
const mats = {}; const MAT = (k, f) => mats[k] ||= f();
const wood = 0x5c4630, wd2 = 0x8a6d4a;
const up = (a, b, y0, y1) => { const A = C(a), B = C(b); return v => A.clone().lerp(B, Math.max(0, Math.min(1, (v.y - y0) / (y1 - y0)))); };
function crown(parts, r, cx, cy, cz, R, n, size, c0, c1, squash = .8) {
  const ctr = V3(cx, cy - R * .25, cz), A = C(c0), B = C(c1);
  for (let i = 0; i < n; i++) { const d = V3(r() - .5, r() - .35, r() - .5).normalize().multiplyScalar(R * (.55 + .45 * r())); d.y *= squash; const p = V3(cx, cy, cz).add(d), col = A.clone().lerp(B, Math.max(0, Math.min(1, .5 + d.y / R * .5 + (r() - .5) * .3))); parts.push([card(size, size), col, M(p.x, p.y, p.z, r() * 6, r() * 6, r() * 6), ctr]); }
}
const DEF = {
  oak(r) { const s = [], l = [], H = 3.2 + r(); s.push([tube([V3(), V3(.15, H * .5, 0), V3(-.1, H, .1), V3(.1, H + 1.5, 0)], .42, .16, 10, 9), up(wood, wd2, 0, 4)]);
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + r(), h = H * .7 + r(); const e = V3(Math.cos(a) * 1.7, h + 1.3, Math.sin(a) * 1.7); s.push([tube([V3(0, h, 0), e.clone().multiplyScalar(.5).add(V3(0, h * .5, 0)), e], .17, .05, 5, 6), C(wood)]); crown(l, r, e.x, e.y + .4, e.z, 1.35, 26, 1.25, 0x1d4a10, 0x86b83a); }
    crown(l, r, 0, H + 2.1, 0, 1.8, 46, 1.35, 0x255514, 0x9ccc45); return { solid: bake(s), leaf: bake(l), tex: 'leaf' }; },
  jtree(r) { const s = [], l = []; s.push([tube([V3(), V3(.3, 2.5, 0), V3(-.1, 5, .2), V3(.2, 7, 0)], .5, .2, 12, 9), up(0x3a3a24, 0x7a7452, 0, 7)]); for (let i = 0; i < 5; i++) { const a = i * 1.26; s.push([tube([V3(0, .9, 0), V3(Math.cos(a) * .6, .35, Math.sin(a) * .6), V3(Math.cos(a) * 1.2, -.3, Math.sin(a) * 1.2)], .2, .08, 5, 6), C(0x4a4630)]); crown(l, r, Math.cos(a) * 1.9, 6.6 + r() * 1.2, Math.sin(a) * 1.9, 1.5, 24, 1.5, 0x0f4215, 0x5fae35, .5); } crown(l, r, 0, 7.8, 0, 1.9, 34, 1.5, 0x145018, 0x7cc441, .55); return { solid: bake(s), leaf: bake(l), tex: 'leaf' }; },
  palm(r) { const H = 4.6 + r() * 1.6, t = V3(1.1 + r(), H, .3), s = [[tube([V3(), V3(.1, H * .4, 0), V3(.6, H * .75, .15), t], .27, .15, 16, 9), v => C(0x6b5236).lerp(C(0xa58a5e), Math.abs(Math.sin(v.y * 9)))]], l = []; for (let i = 0; i < 4; i++) s.push([sph(.17), C(0x5a3a1c), M(t.x + Math.cos(i * 1.6) * .22, t.y - .15, t.z + Math.sin(i * 1.6) * .22)]);
    for (let i = 0; i < 13; i++) { const g = new THREE.PlaneGeometry(1.15, 3.1, 2, 9); g.translate(0, 1.55, 0); const p = g.attributes.position, dr = .5 + r() * .55; for (let j = 0; j < p.count; j++) { const y = p.getY(j); p.setZ(j, y * y * .16 * dr * 1.6 + Math.abs(p.getX(j)) * .5); p.setY(j, y * (1 - .035 * y * dr)); } g.computeVertexNormals(); l.push([g, C(0x2c6a1c).lerp(C(0x9cc84a), r()), M(t.x, t.y, t.z, .35 + (i % 3) * .42, 0, 0).premultiply(M(-t.x, 0, -t.z)).premultiply(M(t.x, 0, t.z, 0, i * 2.4 + r() * .3, 0)), t.clone().add(V3(0, -1.5, 0))]); } return { solid: bake(s), leaf: bake(l), tex: 'palm' }; },
  pine(r) { const H = 5.4 + r() * 1.6, s = [[tube([V3(), V3(.05, H * .5, 0), V3(0, H, 0)], .27, .05, 6, 8), C(0x4a3424)]], l = []; for (let k = 0; k < 9; k++) { const t = k / 9, y = .9 + t * (H - 1.1), L = 2.1 * (1 - t) + .45, n = 11 - k * .6 | 0; for (let i = 0; i < n; i++) { const g = new THREE.PlaneGeometry(L * .85, L, 1, 3); g.translate(0, -L / 2, 0); l.push([g, C(0x1c4a3c).lerp(C(i % 3 ? 0xe8f3ff : 0x3f7a5c), i % 3 ? .55 + r() * .45 : r()), M(0, y, 0, -1.12 - t * .1, 0, 0).premultiply(M(0, 0, 0, 0, i / n * 6.28 + k, 0)), V3(0, y - L, 0)]); } } return { solid: bake(s), leaf: bake(l), tex: 'pine' }; },
  bush(r, b) { const l = []; const j = b === 'jungle'; crown(l, r, 0, .45, 0, .75, 34, .8, j ? 0x10401a : 0x1f4a12, j ? 0x5fae35 : 0x82b03a); return { leaf: bake(l), tex: 'leaf' }; },
  shrub(r) { const s = []; for (let i = 0; i < 13; i++) { const a = r() * 6.28, d = .3 + r() * .5; s.push([tube([V3(), V3(Math.cos(a) * d * .6, .4 + r() * .3, Math.sin(a) * d * .6), V3(Math.cos(a) * d, .6 + r() * .6, Math.sin(a) * d)], .03, .008, 4, 4), up(0x6b5230, 0xb59a5e, 0, 1)]); } return { solid: bake(s) }; },
  fern(r, b) { const l = [], g0 = b === 'shroom'; for (let i = 0; i < 9; i++) { const g = new THREE.PlaneGeometry(.62, 1.35, 2, 5); g.translate(0, .67, 0); const p = g.attributes.position; for (let j = 0; j < p.count; j++) { const y = p.getY(j); p.setZ(j, y * y * .42); } g.computeVertexNormals(); l.push([g, C(g0 ? 0x125a6a : 0x1c5a1a).lerp(C(g0 ? 0x4fe0c0 : 0x86c840), r()), M(0, 0, 0, .35 + r() * .4, 0, 0).premultiply(M(0, 0, 0, 0, i * .7 + r() * .3, 0)), V3(0, -.6, 0)]); } return { leaf: bake(l), tex: 'fern' }; },
  flower(r) { const s = [], k = [0xffffff, 0xffd23f, 0xff6b9d, 0xa56bff, 0xff8a3a][r() * 5 | 0]; for (let q = 0; q < 3; q++) { const x = (r() - .5) * .6, z = (r() - .5) * .6, h = .45 + r() * .35; s.push([cyl(.014, .018, h, 4), C(0x3f7a22), M(x, h / 2, z)], [sph(.055, 8, 6), C(0xffc22a), M(x, h, z)]); for (let i = 0; i < 6; i++) s.push([sph(.07, 6, 5), C(k), M(x + Math.cos(i * 1.05) * .1, h, z + Math.sin(i * 1.05) * .1, 0, -i * 1.05, .3, 1, .3, .6)]); } return { solid: bake(s), sway: 1 }; },
  hay() { return { solid: bake([[cyl(.85, .85, 1.25, 28, 3), v => { const a = Math.atan2(v.z, v.x) * 9 + Math.hypot(v.x, v.z) * 12; return C(0xb98c34).lerp(C(0xeecb6a), .5 + .5 * Math.sin(a * 3)); }, M(0, .8, 0, Math.PI / 2)], [tor(.86, .025, 6, 30), C(0xd84a3a), M(0, .8, .3)], [tor(.86, .025, 6, 30), C(0xd84a3a), M(0, .8, -.3)]]) }; },
  fence(r) { const s = []; for (let i = 0; i < 3; i++) s.push([box(.16, 1.2 + r() * .2, .13), C(0x8d6f4d), M(i * 1.1 - 1.1, .5, 0, 0, 0, (r() - .5) * .16)]); for (const y of [.42, .82]) s.push([box(2.7, .13, .06), C(0xa78761), M(0, y, .09, 0, 0, (r() - .5) * .08)]); return { solid: bake(s) }; },
  rock(r, b) { const c = { meadow: [0x5c5a52, 0x8fa060], jungle: [0x444a3c, 0x5d8a3a], desert: [0x9a5230, 0xe0a468], arctic: [0x54708e, 0xffffff], volcano: [0x1c1719, 0x4a3c3a], shroom: [0x3a3f66, 0x3f9a8a], moon: [0x5e626c, 0xc4c7cd] }[b], A = C(c[0]), B = C(c[1]), s = []; for (let i = 0; i < 1 + r() * 3; i++) s.push([rockGeo(.45 + r() * .75, r() * 1e5 | 0), (v, n) => A.clone().lerp(B, THREE.MathUtils.smoothstep(n.y + (r() - .5) * .1, .45, .85)), M((r() - .5) * 1.7, .1, (r() - .5) * 1.7, r(), r() * 6, r())]); return { solid: bake(s) }; },
  ruin(r) { const s = []; const col = (v, n) => C(0x8a8a74).lerp(C(0x4f7a35), n.y > .6 ? .75 : Math.max(0, .5 - v.y * .3)); if (r() < .5) { for (let i = 0; i < 2 + r() * 3; i++) s.push([cyl(.42, .45, .78, 14, 1), col, M((r() - .5) * .08, .4 + i * .8, 0, 0, r() * 6, (r() - .5) * .05)]); s.push([box(1.25, .22, 1.25), col, M(0, .08, 0)]); } else { s.push([box(1.1, 1.5, .95), col, M(0, .75, 0)], [box(1.3, .3, 1.15), col, M(0, 1.62, 0)], [box(.32, .26, .2), C(0x20251a), M(-.27, 1, .45)], [box(.32, .26, .2), C(0x20251a), M(.27, 1, .45)], [box(.7, .16, .2), C(0x20251a), M(0, .42, .45)], [box(.24, .5, .3), col, M(0, .8, .5)]); } return { solid: bake(s) }; },
  cactus(r) { const s = [], H = 2.2 + r() * 1.6, col = v => { const a = Math.atan2(v.z, v.x); return C(0x2f6a35).lerp(C(0x86b55a), .5 + .5 * Math.cos(a * 11)); }; const cap = (g, m) => s.push([g, col, m]); cap(new THREE.CapsuleGeometry(.33, H, 6, 22)); s.at(-1)[2] = M(0, H / 2, 0); for (const k of [-1, 1]) if (r() < .85) { const y = H * (.35 + r() * .25), h = .7 + r() * .6; s.push([tube([V3(0, y, 0), V3(k * .55, y, 0), V3(k * .78, y + .3, 0), V3(k * .8, y + h, 0)], .2, .19, 12, 14), C(0x4a8a42)], [sph(.19, 12, 8), C(0x5a9a4a), M(k * .8, y + h, 0)]); } s.push([sph(.13, 8, 6), C(0xff5f8f), M(.08, H + .33, 0)]); return { solid: bake(s) }; },
  bones(r) { const s = [], c = C(0xe8dcc0); s.push([tube([V3(-1.6, .2, 0), V3(-.5, .55, 0), V3(.8, .5, 0), V3(1.8, .1, 0)], .12, .06, 10, 8), c]); for (let i = 0; i < 6; i++) for (const k of [-1, 1]) { const x = -1.2 + i * .45, h = 1 - Math.abs(i - 2.4) * .13; s.push([tube([V3(x, .45, 0), V3(x, .4 + h, k * .55), V3(x + .1, h * .5, k * .95), V3(x + .1, -.1, k * .7)], .065, .03, 8, 6), c]); } s.push([sph(.42), c, M(2.1, .3, 0, 0, 0, 0, 1, .8, .75)], [sph(.12), C(0x241c14), M(2.3, .42, .22)], [sph(.12), C(0x241c14), M(2.3, .42, -.22)]); return { solid: bake(s) }; },
  cheese(r) { // a wedge with bites taken out of it
    const R = .8 + r() * .9, h = R * (.55 + r() * .25), a = .8 + r() * .5, s = [], hole = C(0xd99018), side = v => C(0xffdc5e).lerp(C(0xffc02e), Math.max(0, .7 - v.y / h)), P = [V3(0, 0, 0)], I = []; for (let i = 0; i <= 14; i++) { const t = (i / 14 - .5) * a; P.push(V3(Math.sin(t) * R * 1.7, 0, Math.cos(t) * R * 1.7)); }
    const n = P.length, pos = [], tri = (...q) => q.forEach(v => pos.push(v.x, v.y, v.z)), T = P.map(p => V3(p.x, h, p.z)); for (let i = 1; i < n - 1; i++) { tri(T[0], T[i], T[i + 1]); tri(P[0], P[i + 1], P[i]); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(P[i], P[j], T[j]); tri(P[i], T[j], T[i]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); s.push([g, (v, n) => n.y > .7 || Math.hypot(v.x, v.z) > R * 1.62 ? C(0xffb63a) : side(v), M(0, -.12, -R * .8)]);
    for (let i = 0; i < 9; i++) { const k = i % 3, t = (k ? (k === 1 ? .5 : -.5) : (r() - .5) * .7) * a, d = R * (.45 + r() * 1.05), q = R * (.07 + r() * .1); s.push([sph(q, 12, 9), hole, M(Math.sin(t) * d, k ? h * (.2 + r() * .6) - .12 : h - .12, Math.cos(t) * d - R * .8, 0, t, 0, k ? .35 : 1, k ? 1 : .3, 1)]); } return { solid: bake(s), mat: ['cheese', { rough: .42, bump: .25, clear: .3 }] };
  },
  flag(r) { const c = C([0xff5d7a, 0x45b4ff, 0x6fdc4a, 0xff9a2e][r() * 4 | 0]), w = C(0xfff4dc), s = [[cyl(.035, .045, 2.7, 8), C(0xc8ccd4), M(0, 1.2, 0)], [cyl(.02, .02, 1.3, 6), C(0xc8ccd4), M(.62, 2.5, 0, 0, 0, Math.PI / 2)], [sph(.07), C(0xffc93a), M(0, 2.58, 0)]]; for (let i = 0; i < 6; i++) s.push([box(.215, .78, .035), c, M(.13 + i * .205, 2.1, Math.sin(i * 1.3) * .045, 0, Math.cos(i * 1.3) * -.25, 0)]); for (const z of [-.05, .05]) { s.push([sph(.14, 12, 8), w, M(.64, 2, z, 0, 0, 0, 1, .85, .25)]); for (let i = 0; i < 4; i++) s.push([sph(.058, 8, 6), w, M(.45 + i * .125, 2.2 + (i % 3 ? .08 : 0), z, 0, 0, 0, 1, 1.2, .4)]); } return { solid: bake(s) }; },
  lander() { // somebody parked badly
    const foil = v => C(0xe8a52a).multiplyScalar(.75 + .5 * Math.abs(Math.sin(v.x * 13 + v.y * 9) * Math.sin(v.z * 12 - v.y * 7))), g = C(0xd4d8de), k = C(0x2a2d35), s = [[cyl(1.15, 1.3, .85, 8), foil, M(0, 1.35, 0)], [cyl(.75, .95, .9, 8), g, M(0, 2.2, 0)], [cyl(.3, .4, .3, 12), k, M(0, 2.78, 0)], [cyl(.3, .55, .5, 16), k, M(0, .75, 0)], [sph(.33, 18, 12), C(0x7fd0ff), M(0, 2.3, .72, 0, 0, 0, 1, .9, .5)], [tor(.33, .05, 8, 24), k, M(0, 2.3, .8, 0, 0, 0, 1, .9, 1)], [box(.62, .7, .06), k, M(0, 1.4, 1.14)], [lathe([[0, 0], [.2, .04], [.42, .18], [.46, .28]], 22), g, M(.65, 2.95, -.2, -.5, 0, -.6)], [cyl(.02, .02, .7, 6), k, M(.45, 2.8, -.15, 0, 0, -.5)]];
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + .785, c = Math.cos(a), z = Math.sin(a); s.push([tube([V3(c * 1.05, 1.5, z * 1.05), V3(c * 1.6, .8, z * 1.6), V3(c * 1.95, .05, z * 1.95)], .07, .06, 8, 8), g], [tube([V3(c * 1.1, 1, z * 1.1), V3(c * 1.7, .65, z * 1.7)], .045, .045, 4, 6), g], [cyl(.32, .36, .1, 16), foil, M(c * 1.95, .05, z * 1.95)]); } for (let i = 0; i < 4; i++) s.push([box(.45, .05, .06), g, M(0, .3 + i * .27, 1.62 - i * .13)]); return { solid: bake(s), mat: ['lander', { rough: .32, metal: .55, bump: .4 }] };
  },
  crystal(r) { const s = []; for (let i = 0; i < 6; i++) { const h = .8 + r() * 1.9; s.push([cyl(.0, .22, .45, 6), C(0xe8fbff), M(0, h + .2, 0).premultiply(M((r() - .5) * .9, -.2, (r() - .5) * .9, (r() - .5) * .8, r() * 3, (r() - .5) * .8))]); s.push([cyl(.22, .26, h, 6), up(0x3f8fc8, 0xbdf0ff, 0, 2), s.at(-1)[2].clone().multiply(M(0, -h / 2 - .22, 0))]); } return { solid: bake(s), mat: ['ice', { rough: .12, glow: .12, bump: .3, clear: 1 }] }; },
  ember(r, b) { const v = b === 'volcano', s = []; for (let i = 0; i < 6; i++) { const h = .5 + r() * 1.4, m = M((r() - .5) * .9, h / 2 - .1, (r() - .5) * .9, (r() - .5) * .9, 0, (r() - .5) * .9); s.push([cyl(.02, .2, h, 6), up(v ? 0xff3a08 : 0x3040ff, v ? 0xffb040 : 0x40ffe0, -.2, 1.4), m]); } return { solid: bake(s), mat: ['ember' + b, { rough: .2, glow: 1.7, bump: .3 }] }; },
  basalt(r) { const s = []; for (let i = 0; i < 9; i++) { const h = .8 + r() * 3; s.push([cyl(.36, .38, h, 6), (v, n) => C(n.y > .8 ? 0x5a4c4a : 0x2a2326), M((i % 3 - 1) * .64 + (Math.floor(i / 3) % 2) * .32, h / 2 - .3, (Math.floor(i / 3) - 1) * .56)]); } return { solid: bake(s) }; },
  deadtree(r) { const s = [], br = (p, d, L, w, n) => { const e = p.clone().addScaledVector(d, L), m = p.clone().lerp(e, .5).add(V3(r() - .5, r() - .5, r() - .5).multiplyScalar(L * .3)); s.push([tube([p, m, e], w, w * .5, 5, 6), up(0x1a1210, 0x4a3830, 0, 5)]); if (n) for (let i = 0; i < 3; i++) br(e, d.clone().add(V3(r() - .5, r() * .5, r() - .5).multiplyScalar(1.6)).normalize(), L * .65, w * .5, n - 1); }; br(V3(0, -.2, 0), V3(.1, 1, 0).normalize(), 1.9, .28, 3); return { solid: bake(s) }; },
  snowman() { const w = C(0xf4f9ff), k = C(0x1a1a1e); return { solid: bake([[sph(.72, 24, 18), w, M(0, .55, 0)], [sph(.52, 24, 18), w, M(0, 1.45, 0)], [sph(.36, 24, 18), w, M(0, 2.12, 0)], [cyl(.01, .07, .45, 8), C(0xff7a1a), M(0, 2.1, .52, Math.PI / 2)], [sph(.05), k, M(-.13, 2.23, .31)], [sph(.05), k, M(.13, 2.23, .31)], [sph(.05), k, M(0, 1.6, .5)], [sph(.05), k, M(0, 1.38, .52)], [cyl(.24, .24, .36, 18), k, M(0, 2.58, 0, 0, 0, .12)], [cyl(.42, .42, .04, 18), k, M(0, 2.41, 0, 0, 0, .12)], [tor(.34, .08), C(0xd8323a), M(0, 1.86, 0, Math.PI / 2)], [cyl(.03, .02, 1, 5), C(0x4a3020), M(.82, 1.65, 0, 0, 0, -1)], [cyl(.03, .02, 1, 5), C(0x4a3020), M(-.82, 1.65, 0, 0, 0, 1)]]) }; },
  bigshroom(r) { const H = 3 + r() * 3.4, R = 1.5 + r() * 1.3, hue = [0xff4fa8, 0x8a5cff, 0x28c8ff][r() * 3 | 0], s = [], c = C(hue); s.push([lathe([[.55, -.3], [.36, .4], [.27, H * .5], [.3, H * .85], [.42, H]], 18), up(0x7a86c8, 0xe0d8ff, 0, H)]); s.push([lathe([[0, H + R * .62], [R * .35, H + R * .56], [R * .7, H + R * .36], [R * .95, H + R * .05], [R, H - R * .12], [R * .93, H - R * .16]], 34), (v) => { const a = Math.atan2(v.z, v.x), sp = Math.sin(a * 5 + v.y * 4) * Math.sin(v.y * 6 + a * 2); return sp > .55 ? C(0xfff2d8) : c.clone().multiplyScalar(.55 + .5 * (v.y - H + R * .2) / R); }]); s.push([lathe([[R * .93, H - R * .16], [R * .6, H + .02], [.3, H + .05]], 34), v => C(0x60ffe0).multiplyScalar(.75 + .25 * Math.sin(Math.atan2(v.z, v.x) * 34))]); return { solid: bake(s), mat: ['shroom', { rough: .38, glow: .42, bump: .3, clear: .5 }] }; },
  shroomlet(r) { const s = [], c = C([0x40ffd8, 0xff6ac8, 0x8a7cff][r() * 3 | 0]); for (let i = 0; i < 4; i++) { const x = (r() - .5) * .8, z = (r() - .5) * .8, h = .2 + r() * .45, R = .1 + r() * .12; s.push([cyl(.03, .045, h, 7), C(0xb8c8ff), M(x, h / 2, z)], [new THREE.SphereGeometry(R, 14, 7, 0, 6.29, 0, 1.6), c, M(x, h - .02, z)]); } return { solid: bake(s), mat: ['shlet', { rough: .4, glow: 1.5, bump: .2 }] }; },
};
export function makeProp(kind, biome, seed) {
  const d = DEF[kind](rng(seed), biome), out = [];
  if (d.solid) out.push({ geo: d.solid, mat: d.sway ? MAT('flower', () => foliageMaterial({ sway: 2.5 })) : d.mat ? MAT(d.mat[0], () => solidMaterial(d.mat[1])) : MAT('solid', () => solidMaterial({})) });
  if (d.leaf) out.push({ geo: d.leaf, mat: MAT(d.tex, () => foliageMaterial({ map: tex(d.tex), sway: d.tex === 'pine' ? .5 : 1.3 })), leaf: true });
  return out;
}
export function grassGeometry() {
  const P = [], N = [], T = [], I = [], K = [], r = rng(5);
  for (let b = 0; b < 7; b++) {
    const a = r() * 6.28, x = (r() - .5) * .62, z = (r() - .5) * .62, h = .55 + r() * .6, w = .034 + r() * .02, ln = .12 + r() * .3, cx = Math.cos(a), cz = Math.sin(a), o = P.length / 3;
    for (let i = 0; i < 4; i++) { const t = i / 3, ww = w * (1 - t * t), lx = cz * ln * t * t, lz = -cx * ln * t * t; for (const s of i < 3 ? [-1, 1] : [0]) { P.push(x + cx * ww * s + lx, h * t * (1 - ln * t * .3), z + cz * ww * s + lz); N.push(cz * .35, 1, -cx * .35); T.push(s, t); K.push(1, 1, 1); } }
    I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4, o + 4, o + 5, o + 6);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); return g;
}
