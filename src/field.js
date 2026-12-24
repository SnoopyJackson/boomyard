// Destructible terrain: a density field (positive = solid, roughly metres to surface)
// polygonised with surface nets, one mesh per chunk. 2D mode is simply a thin field.
import * as THREE from 'three';
import { clamp } from './noise.js';
const CH = 20, LIM = 4;

export class Field {
  constructor(o) {
    Object.assign(this, o); // nx ny nz s ox oy oz flat
    this.d = new Float32Array(this.nx * this.ny * this.nz).fill(-LIM);
    this.dug = new Uint8Array(this.d.length);
    this.group = new THREE.Group(); this.chunks = new Map(); this.dirty = new Set();
    this.n = new THREE.Vector3();
  }
  fill(fn) {
    let i = 0;
    for (let z = 0; z < this.nz; z++) for (let y = 0; y < this.ny; y++) for (let x = 0; x < this.nx; x++, i++) {
      const edge = x === 0 || x === this.nx - 1 || z === 0 || z === this.nz - 1 || y === this.ny - 1;
      this.d[i] = edge ? -LIM : clamp(fn(this.ox + x * this.s, this.oy + y * this.s, this.oz + z * this.s), -LIM, LIM);
    }
  }
  at(x, y, z) {
    x = (x - this.ox) / this.s; y = (y - this.oy) / this.s; z = (z - this.oz) / this.s;
    if (x < 0 || y < 0 || z < 0 || x >= this.nx - 1 || y >= this.ny - 1 || z >= this.nz - 1) return -LIM;
    const X = x | 0, Y = y | 0, Z = z | 0; x -= X; y -= Y; z -= Z;
    const d = this.d, a = this.nx, b = a * this.ny, i = X + a * Y + b * Z;
    const c00 = d[i] + (d[i + 1] - d[i]) * x, c10 = d[i + a] + (d[i + a + 1] - d[i + a]) * x;
    const c01 = d[i + b] + (d[i + b + 1] - d[i + b]) * x, c11 = d[i + a + b] + (d[i + a + b + 1] - d[i + a + b]) * x;
    const c0 = c00 + (c10 - c00) * y, c1 = c01 + (c11 - c01) * y;
    return c0 + (c1 - c0) * z;
  }
  dugAt(x, y, z) {
    x = Math.round((x - this.ox) / this.s); y = Math.round((y - this.oy) / this.s); z = Math.round((z - this.oz) / this.s);
    if (x < 0 || y < 0 || z < 0 || x >= this.nx || y >= this.ny || z >= this.nz) return 0;
    return this.dug[x + this.nx * (y + this.ny * z)] / 255;
  }
  // Outward surface normal
  normal(x, y, z, out = this.n) {
    const e = this.s * .8;
    out.set(this.at(x - e, y, z) - this.at(x + e, y, z), this.at(x, y - e, z) - this.at(x, y + e, z), this.flat ? 0 : this.at(x, y, z - e) - this.at(x, y, z + e));
    const l = out.length(); return l > 1e-6 ? out.multiplyScalar(1 / l) : out.set(0, 1, 0);
  }
  region(c, R, fn) {
    const { s, nx, ny, nz } = this, a = v => Math.floor(v), m = R + s * 2;
    const x0 = Math.max(1, a((c.x - m - this.ox) / s)), x1 = Math.min(nx - 2, a((c.x + m - this.ox) / s) + 1);
    const y0 = Math.max(0, a((c.y - m - this.oy) / s)), y1 = Math.min(ny - 2, a((c.y + m - this.oy) / s) + 1);
    const z0 = this.flat ? 1 : Math.max(1, a((c.z - m - this.oz) / s)), z1 = this.flat ? nz - 2 : Math.min(nz - 2, a((c.z + m - this.oz) / s) + 1);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const wx = this.ox + x * s, wy = this.oy + y * s, wz = this.oz + z * s;
      fn(x + nx * (y + ny * z), Math.hypot(wx - c.x, wy - c.y, this.flat ? 0 : wz - c.z), wx, wy, wz);
    }
    for (let z = Math.floor((z0 - 1) / CH); z <= Math.floor((z1 + 1) / CH); z++) for (let y = Math.floor(Math.max(0, y0 - 1) / CH); y <= Math.floor((y1 + 1) / CH); y++) for (let x = Math.floor((x0 - 1) / CH); x <= Math.floor((x1 + 1) / CH); x++) this.dirty.add(x + ',' + y + ',' + z);
  }
  carve(c, R, scorch = 1) {
    this.region(c, R + 1.6, (i, dist, x, y, z) => {
      const w = R * (1 + .07 * Math.sin(x * 2.1 + z * 1.7) * Math.cos(y * 2.3 - z));
      this.d[i] = Math.min(this.d[i], clamp(dist - w, -LIM, LIM));
      const k = clamp(1 - (dist - R) / 1.6) * 255 * scorch; if (k > this.dug[i]) this.dug[i] = k;
    });
  }
  add(c, R) {
    this.region(c, R + 1, (i, dist, x, y, z) => {
      const v = this.flat ? Math.min(R - dist, 3.6 - Math.abs(z)) : R - dist;
      if (v > this.d[i]) { this.d[i] = clamp(v, -LIM, LIM); this.dug[i] = 90; }
    });
  }
  ray(o, d, max = 200, out = new THREE.Vector3()) {
    let t = 0;
    while (t < max) {
      const f = this.at(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t);
      if (f > 0) { t -= .08; out.copy(d).multiplyScalar(t).add(o); out.t = t; return out; }
      t += clamp(-f * .5, .12, 1.6);
    }
    return null;
  }
  ground(x, y, z, max = 80) {
    for (let t = 0; t < max;) { const f = this.at(x, y - t, z); if (f > 0) return y - t + Math.min(f, .3); t += clamp(-f * .5, .08, 1.5); if (y - t < this.oy) break; }
    return -Infinity;
  }
  buildAll() { for (let z = 0; z * CH < this.nz; z++) for (let y = 0; y * CH < this.ny; y++) for (let x = 0; x * CH < this.nx; x++) this.dirty.add(x + ',' + y + ',' + z); this.flush(); }
  flush() { for (const k of this.dirty) this.mesh(k); this.dirty.clear(); }
  mesh(key) {
    const [cx, cy, cz] = key.split(',').map(Number);
    if (cx < 0 || cy < 0 || cz < 0 || cx * CH >= this.nx || cy * CH >= this.ny || cz * CH >= this.nz) return;
    const { nx, ny, nz, s, d } = this, a = nx, b = nx * ny, N = CH + 1;
    const x0 = cx * CH, y0 = cy * CH, z0 = cz * CH, vi = Field.vi ||= new Int32Array(N * N * N); vi.fill(-1);
    const pos = [], nor = [], aux = [], idx = [], n = new THREE.Vector3();
    const co = [0, 1, a, a + 1, b, b + 1, a + b, a + b + 1];
    for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const X = x0 + i - 1, Y = y0 + j - 1, Z = z0 + k - 1;
      if (X < 0 || Y < 0 || Z < 0 || X >= nx - 1 || Y >= ny - 1 || Z >= nz - 1) continue;
      const o = X + a * Y + b * Z; let m = 0;
      for (let q = 0; q < 8; q++) if (d[o + co[q]] > 0) m |= 1 << q;
      if (m === 0 || m === 255) continue;
      let px = 0, py = 0, pz = 0, c = 0;
      for (let q = 0; q < 8; q++) for (let ax = 1; ax < 8; ax <<= 1) {
        if (q & ax) continue; const r = q | ax; if (((m >> q) & 1) === ((m >> r) & 1)) continue;
        const A = d[o + co[q]], t = A / (A - d[o + co[r]]);
        px += (q & 1) + (ax === 1 ? t : 0); py += ((q >> 1) & 1) + (ax === 2 ? t : 0); pz += ((q >> 2) & 1) + (ax === 4 ? t : 0); c++;
      }
      const wx = this.ox + (X + px / c) * s, wy = this.oy + (Y + py / c) * s, wz = this.oz + (Z + pz / c) * s;
      vi[i + N * (j + N * k)] = pos.length / 3; pos.push(wx, wy, wz);
      const e = s * .9;
      n.set(this.at(wx - e, wy, wz) - this.at(wx + e, wy, wz), this.at(wx, wy - e, wz) - this.at(wx, wy + e, wz), this.at(wx, wy, wz - e) - this.at(wx, wy, wz + e)).normalize();
      nor.push(n.x, n.y, n.z);
      let occ = 0; for (const r of [1, 2.2, 3.6]) occ += clamp((r + this.at(wx + n.x * r, wy + n.y * r, wz + n.z * r)) / r);
      let sky = 0; for (const r of [2, 4.5, 8, 13]) if (this.at(wx + n.x, wy + r, wz + n.z) > 0) sky++;
      let cover = 0; for (const r of [.7, 1.3, 2]) if (this.at(wx - n.x * .6, wy + r, wz - n.z * .6) > 0) cover += 1 / 3;
      aux.push(this.dugAt(wx, wy, wz), (1 - occ / 3 * .8) * (1 - sky * .13), cover);
    }
    const V = (X, Y, Z) => vi[X - x0 + 1 + N * (Y - y0 + 1 + N * (Z - z0 + 1))];
    const quad = (p, q, r, t, f) => { if (p < 0 || q < 0 || r < 0 || t < 0) return; f ? idx.push(p, q, r, p, r, t) : idx.push(p, r, q, p, t, r); };
    for (let Z = z0; Z < Math.min(z0 + CH, nz); Z++) for (let Y = y0; Y < Math.min(y0 + CH, ny); Y++) for (let X = x0; X < Math.min(x0 + CH, nx); X++) {
      const o = X + a * Y + b * Z, A = d[o] > 0;
      if (X < nx - 1 && Y && Z && A !== d[o + 1] > 0) quad(V(X, Y - 1, Z - 1), V(X, Y, Z - 1), V(X, Y, Z), V(X, Y - 1, Z), A);
      if (Y < ny - 1 && X && Z && A !== d[o + a] > 0) quad(V(X - 1, Y, Z - 1), V(X - 1, Y, Z), V(X, Y, Z), V(X, Y, Z - 1), A);
      if (Z < nz - 1 && X && Y && A !== d[o + b] > 0) quad(V(X - 1, Y - 1, Z), V(X, Y - 1, Z), V(X, Y, Z), V(X - 1, Y, Z), A);
    }
    let me = this.chunks.get(key);
    if (!idx.length) { if (me) { this.group.remove(me); me.geometry.dispose(); this.chunks.delete(key); } return; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aux', new THREE.Float32BufferAttribute(aux, 3)); g.setIndex(idx);
    if (me) { me.geometry.dispose(); me.geometry = g; } else { me = new THREE.Mesh(g, this.material); me.castShadow = me.receiveShadow = true; this.chunks.set(key, me); this.group.add(me); }
    g.computeBoundingSphere();
  }
  dispose() { for (const m of this.chunks.values()) m.geometry.dispose(); this.chunks.clear(); }
}
