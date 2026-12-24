// Seeded randomness + gradient noise
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);

export class Noise {
  constructor(seed) {
    const r = rng(seed), p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; }
    this.p = new Uint8Array(512); for (let i = 0; i < 512; i++) this.p[i] = p[i & 255];
  }
  g(h, x, y, z) { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); }
  n3(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), p = this.p;
    x -= X; y -= Y; z -= Z;
    const xi = X & 255, yi = Y & 255, zi = Z & 255;
    const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10);
    const A = p[xi] + yi, AA = p[A] + zi, AB = p[A + 1] + zi, B = p[xi + 1] + yi, BA = p[B] + zi, BB = p[B + 1] + zi, g = this.g;
    return lerp(
      lerp(lerp(g(p[AA], x, y, z), g(p[BA], x - 1, y, z), u), lerp(g(p[AB], x, y - 1, z), g(p[BB], x - 1, y - 1, z), u), v),
      lerp(lerp(g(p[AA + 1], x, y, z - 1), g(p[BA + 1], x - 1, y, z - 1), u), lerp(g(p[AB + 1], x, y - 1, z - 1), g(p[BB + 1], x - 1, y - 1, z - 1), u), v), w);
  }
  n2(x, y) { return this.n3(x, y, 7.31); }
  fbm2(x, y, o = 4) { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * this.n2(x, y); x = x * 2.03 + 11.3; y = y * 2.03 - 5.7; a *= .5; } return s; }
  fbm3(x, y, z, o = 3) { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * this.n3(x, y, z); x = x * 2.03 + 3.1; y *= 2.03; z = z * 2.03 - 7.7; a *= .5; } return s; }
  ridge2(x, y, o = 4) { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * (1 - Math.abs(this.n2(x, y)) * 2); x = x * 2.1 + 4.2; y = y * 2.1 + 9.1; a *= .5; } return s; }
}
