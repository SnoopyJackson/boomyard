import * as THREE from 'three';
import { sculpt, SPECIES, BONES as B, PARENT, hatGeo, scarfGeo, eyeMaterial, ghostMat } from './sculpt.js';
import { solidMaterial } from './props.js';
import { V3 } from './shared.js';
import { damp, clamp, rand } from './noise.js';
const gearMats = {}, gear = k => gearMats[k] ||= solidMaterial({ rough: ['penguin', 'raccoon', 'goose', 'hamster', 'octopus', 'sloth'].includes(k) ? .8 : .38, metal: k === 'pig' || k === 'kitten' ? .45 : 0, bump: .35, clear: k === 'pig' ? .4 : 0 });
const mouthMat = new THREE.MeshStandardMaterial({ color: 0x4a0d12, roughness: .4 }), toothMat = new THREE.MeshStandardMaterial({ color: 0xfff8e4, roughness: .25 }), tongueMat = new THREE.MeshStandardMaterial({ color: 0xe0566a, roughness: .35 });
const iceMat = new THREE.MeshPhysicalMaterial({ color: 0x9fe4ff, roughness: .08, transparent: true, opacity: .5, clearcoat: 1, emissive: 0x1a5a80, emissiveIntensity: .4 });

export class CritterModel {
  constructor(species, team, hat) {
    const S = this.S = SPECIES[species], K = sculpt(species); this.species = species;
    this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt); this.tilt.position.y = .7; this.inner = new THREE.Group(); this.inner.position.y = -.7; this.tilt.add(this.inner);
    const names = Object.keys(B), J = names.map(n => V3(...K.joints[n]));
    this.bones = names.map(n => { const b = new THREE.Bone(); b.name = n; return b; });
    this.bones.forEach((b, i) => { const p = PARENT[i]; b.position.copy(J[i]); if (p >= 0) { b.position.sub(J[p]); this.bones[p].add(b); } });
    this.rest = this.bones.map(b => b.position.clone()); this.inner.add(this.bones[0]); this.inner.updateMatrixWorld(true);
    const inv = J.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)), sk = new THREE.Skeleton(this.bones, inv);
    const mk = (g, m) => { const s = new THREE.SkinnedMesh(g, m); s.bind(sk, new THREE.Matrix4()); s.frustumCulled = false; this.inner.add(s); return s; };
    this.mesh = mk(K.geo, K.mat); this.mesh.castShadow = this.mesh.receiveShadow = true; if (K.fur) { const f = mk(K.fur, K.furMat); f.receiveShadow = true; f.layers.set(1); }
    const at = (b, o) => { const G = new THREE.Group(); G.position.copy(J[b]).negate(); G.add(o); this.bones[b].add(G); return o; };
    for (const [g, b] of [[hatGeo(species, team, hat), B.head], [scarfGeo(team), B.chest]]) { const m = new THREE.Mesh(g, gear(species)); m.castShadow = m.receiveShadow = true; at(b, m); }
    const e = S.eye, em = eyeMaterial(S), lidM = new THREE.MeshStandardMaterial({ color: S.name === 'Penguins' ? 0xe8e6e0 : S.name === 'Geese' ? 0xe2dccc : S.name === 'Raccoons' ? 0x2a2526 : S.prims.find(p => p.b === B.head).c, roughness: .6 }); this.eyes = []; this.lids = [];
    for (const k of [1, -1]) { const g = new THREE.Mesh(new THREE.SphereGeometry(e.r, 28, 20), em); g.position.set(k * e.x, e.y, e.z); at(B.head, g); this.eyes.push(g); const l = new THREE.Mesh(new THREE.SphereGeometry(e.r * 1.09, 22, 10, 0, 6.2832, 0, Math.PI / 2), lidM); l.position.copy(g.position); at(B.head, l); l.castShadow = true; this.lids.push(l); }
    if (S.mouth) { const [x, y, z, w] = S.mouth; this.mouth = new THREE.Mesh(new THREE.SphereGeometry(w, 20, 14), mouthMat); this.mouth.position.set(x, y, z); if (species !== 'croc') { at(B.head, this.mouth); const t = new THREE.Mesh(new THREE.SphereGeometry(w * .6, 12, 8), tongueMat); t.position.set(0, -w * .45, w * .35); t.scale.set(1, .5, .7); this.mouth.add(t); } }
    if (species === 'croc') for (const k of [-1, 1]) for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(new THREE.ConeGeometry(.022, .085, 6), toothMat); t.position.set(k * (.165 - i * .009), 1.29, .36 + i * .1); t.rotation.x = Math.PI; at(B.head, t); }
    if (species === 'kitten' || species === 'raccoon' || species === 'hamster') { const wm = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55 }), P = []; for (const k of [-1, 1]) for (let i = -1; i < 2; i++) P.push(k * .12, 1.29 + i * .025, .4, k * .5, 1.29 + i * .09, .36); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); at(B.head, new THREE.LineSegments(g, wm)); }
    this.gun = new THREE.Group(); this.gun.position.set(0, .86, 0); this.gunIn = new THREE.Group(); this.gunIn.position.set(-.13, -.16, .46); this.gun.add(this.gunIn); this.inner.add(this.gun);
    this.t = rand(100); this.blink = rand(3); this.walk = 0; this.walkAmt = 0; this.aim = 0; this.aimS = 0; this.armed = 0; this.armS = 0; this.talk = 0; this.cheer = 0; this.scared = 0; this.squash = 0; this.sqV = 0; this.look = 0; this.spin = 0; this.air = 0; this.dizzy = 0; this.swing = 0; this.hurt = 0; this.recoil = 0;
  }
  hold(obj) { this.gunIn.clear(); if (obj) this.gunIn.add(obj); this.armed = obj ? 1 : 0; }
  freeze(on) { if (on && !this.ice) { this.ice = new THREE.Mesh(new THREE.IcosahedronGeometry(1.28, 1), iceMat); this.ice.position.y = 1.05; this.ice.scale.set(.85, 1.02, .85); this.root.add(this.ice); } else if (!on && this.ice) { this.root.remove(this.ice); this.ice.geometry.dispose(); this.ice = null; } }
  bump(v) { this.sqV += v; }
  bigHead(k = 1.75) { this.bones[B.head].scale.setScalar(k); }
  haunt() { this.mesh.material = ghostMat(this.S); this.mesh.castShadow = false; for (const c of this.inner.children) if (c.isSkinnedMesh && c !== this.mesh) c.visible = false; }
  update(dt) {
    if (this.ice) { return; }
    this.t += dt; const t = this.t, b = this.bones, w = this.walkAmt, ph = this.walk, S = Math.sin, d = (bone, x, y, z, k = 14) => { const r = b[bone].rotation; r.x = damp(r.x, x, k, dt); r.y = damp(r.y, y, k, dt); r.z = damp(r.z, z, k, dt); };
    this.sqV += (-this.squash * 190 - this.sqV * 13) * dt; this.squash += this.sqV * dt; this.squash = clamp(this.squash, -.4, .4);
    const br = S(t * 2.4) * .018, sq = this.squash; this.inner.scale.set(1 - sq * .5 + br * .4, 1 + sq + br, 1 - sq * .5 + br * .4);
    this.armS = damp(this.armS, this.armed && !this.cheer && !this.air ? 1 : 0, 12, dt); this.aimS = damp(this.aimS, this.aim, 18, dt); this.swing = Math.max(0, this.swing - dt * 3.2); this.recoil = damp(this.recoil, 0, 9, dt); this.hurt = Math.max(0, this.hurt - dt);
    const a = this.dance > 0 ? 0 : this.armS, st = S(ph), ch = this.cheer ? 1 : 0, air = this.air;
    b[0].position.y = this.rest[0].y + Math.abs(S(ph)) * .07 * w + (ch ? Math.abs(S(t * 9)) * .22 : 0);
    d(B.hips, .05 * w, st * .16 * w, S(ph) * .07 * w); d(B.chest, .1 * w + S(t * 1.7) * .02 - this.recoil * .25, -st * .2 * w, S(t * 1.1) * .03);
    d(B.legL, st * .95 * w + (air ? S(t * 17) * .8 : 0), 0, air ? .25 : 0, 24); d(B.legR, -st * .95 * w + (air ? -S(t * 17) * .8 : 0), 0, air ? -.25 : 0, 24);
    const sw = this.swing > 0 ? S(this.swing * Math.PI) * 1.9 : 0;
    const da = this.dance > 0; if (da) { this.dance -= dt; const q = S(t * 11); d(B.hips, 0, q * .45, q * .3, 22); d(B.chest, 0, -q * .5, -q * .25, 22); this.inner.position.x = q * .14; this.inner.rotation.y = this.dance < 1.1 ? this.dance * 11.42 : 0; } else if (this.inner.rotation.y || this.inner.position.x) { this.inner.rotation.y = 0; this.inner.position.x = 0; }
    if (da) { const q = S(t * 11); d(B.armL, 0, 0, 1.3 + q * 1, 22); d(B.armR, 0, 0, -1.3 + q * 1, 22); d(B.foreL, 0, 0, .6); d(B.foreR, 0, 0, -.6); b[0].position.y += Math.abs(S(t * 11)) * .13; }
    else if (air) { d(B.armL, S(t * 19) * .5, 0, 1.7 + S(t * 21) * .5, 24); d(B.armR, S(t * 18) * .5, 0, -1.7 + S(t * 20) * .5, 24); d(B.foreL, 0, 0, .3); d(B.foreR, 0, 0, -.3); }
    else if (ch) { d(B.armL, 0, 0, 2 + S(t * 10) * .35); d(B.armR, 0, 0, -2 - S(t * 10 + 1) * .35); d(B.foreL, 0, 0, .5); d(B.foreR, 0, 0, -.5); }
    else { const up = -this.aimS * a; d(B.armL, a * (-1.05 + up) - st * .6 * w * (1 - a) + S(t * 2) * .05, -a * .85, a * -.1 - .12 * (1 - a) + this.scared * .9, 20); d(B.armR, a * (-1.05 + up) + st * .6 * w * (1 - a) - sw, a * .55, a * .1 + .12 * (1 - a) - this.scared * .9, 20); d(B.foreL, -a * .55 - this.scared * 1.2, -a * .5, 0); d(B.foreR, -a * .55 - this.scared * 1.2, a * .35, 0); }
    this.gun.rotation.x = -this.aimS - sw * .9; this.gunIn.position.z = .46 - this.recoil * .3; this.gun.scale.setScalar(Math.max(.001, a)); this.gun.visible = a > .03;
    const tk = this.talk > 0 ? Math.abs(S(t * 19) * S(t * 7.3 + 1)) : 0; this.talk = Math.max(0, this.talk - dt);
    d(B.head, -this.aimS * .45 * a + S(t * 1.3) * .035 + tk * .12 + this.scared * .2, clamp(this.look, -.9, .9) + S(t * .7) * .1, S(t * .9) * .05 + (this.dizzy ? S(t * 6) * .2 : 0), 10);
    d(B.earL, S(t * 3.1) * .05 - w * st * .12 - this.scared * .5, 0, S(t * 2.3) * .06 + this.scared * .3 + this.sqV * .03); d(B.earR, S(t * 3) * .05 + w * st * .12 - this.scared * .5, 0, -S(t * 2.4) * .06 - this.scared * .3 - this.sqV * .03);
    d(B.tail, S(t * 1.5) * .08, S(t * 2.6) * .28 + st * .3 * w, 0); d(B.tail2, S(t * 1.5 + 1) * .13, S(t * 2.6 - .8) * .4, 0);
    const open = Math.max(tk, ch ? .6 : 0, air ? .8 : 0, this.hurt > 0 ? 1 : 0); b[B.jaw].rotation.x = damp(b[B.jaw].rotation.x, open * .55, 25, dt);
    if (this.mouth) { const o = damp(this.mouth.scale.y, .1 + open * .85, 25, dt); this.mouth.scale.set(1 - o * .15, o, .42); }
    this.blink -= dt; if (this.blink < -.13) this.blink = rand(1.2, 5); const cl = this.blink < 0 || this.hurt > .5 ? 1 : this.scared ? -.25 : ch ? .3 : .12;
    for (let i = 0; i < 2; i++) { this.lids[i].rotation.x = damp(this.lids[i].rotation.x, -.75 + cl * 1.75, 30, dt); this.lids[i].rotation.z = (i ? -1 : 1) * (a > .5 ? -.28 : .08); const e = this.eyes[i].rotation; e.y = damp(e.y, clamp(this.look * .5, -.35, .35) + S(t * .6 + S(t * .23) * 4) * .13, 12, dt); e.x = damp(e.x, -this.aimS * .25 * a, 12, dt); }
  }
}
