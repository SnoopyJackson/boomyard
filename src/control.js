// Player input + camera direction for both the side-on and 3D views
import * as THREE from 'three';
import { V3 } from './shared.js';
import { WEAPONS } from './weapons.js';
import { damp, clamp, rand } from './noise.js';
export class Control {
  constructor(canvas) {
    this.c = canvas; this.cam = new THREE.PerspectiveCamera(50, 1, .3, 1800); this.keys = {}; this.mouse = { x: 0, y: 0, d: false }; this.yaw = 0; this.pitch = -.15; this.zoom = 21; this.pan = V3(); this.pos = V3(0, 20, 60); this.look = V3(); this.t = 0; this.zoom3 = 6; this.sens = 1;
    addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (this.skip()) return; if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (!e.repeat) this.down(e.code, e.key); this.keys[e.code] = true; });
    addEventListener('keyup', e => { this.keys[e.code] = false; if (e.code === 'Enter' || e.code === 'KeyF') this.release(); }); addEventListener('blur', () => { this.keys = {}; });
    addEventListener('mousemove', e => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; const G = this.G; if (!G || G.flat) { if (this.drag) { this.pan.x -= e.movementX * this.zoom * .0011; this.pan.y += e.movementY * this.zoom * .0011; } return; } if (document.pointerLockElement === canvas || this.rot || (this.noLock && e.target === canvas)) { this.yaw -= e.movementX * .0024 * this.sens; this.pitch = clamp(this.pitch - e.movementY * .0022 * this.sens, -1.25, .85); } });
    canvas.addEventListener('mousedown', e => { const G = this.G; if (!G || this.skip()) return; if (e.button === 1) { this.drag = true; e.preventDefault(); return; } if (e.button === 2) { if (G.flat || document.pointerLockElement) G.ui.toggleArsenal(); else this.rot = true; return; }
      if (G.state === 'intro') { G.stateT = 99; return; } if (!G.flat && document.pointerLockElement !== canvas && !this.noLock) { this.lock(); return; } this.press(); });
    addEventListener('mouseup', e => { if (e.button === 1) this.drag = false; if (e.button === 2) this.rot = false; if (e.button === 0) this.release(); }); addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => { const G = this.G; if (!G) return; if (G.flat) this.zoom = clamp(this.zoom * (1 + e.deltaY * .001), 16, 105); else this.zoom3 = clamp(this.zoom3 * (1 + e.deltaY * .001), 3, 22); e.preventDefault(); }, { passive: false });
    document.addEventListener('pointerlockerror', () => { this.noLock = true; });
  }
  lock() { try { const p = this.c.requestPointerLock(); p?.catch?.(() => { this.noLock = true; }); } catch { this.noLock = true; } }
  skip() { const G = this.G; if (G?.state !== 'replay' || !G.rp) return false; G.rp.skip = 1; return true; }
  get mine() { const G = this.G; return G && G.state === 'play' && G.active?.team.human && !G.ui.blocked; }
  press() { const G = this.G; if (!this.mine) return; const W = WEAPONS[G.weapon]; if (W.kind === 'shot') { if (G.canFire) { G.charging = true; G.charge = 0; G.audio.charge(true); } } else G.fire(1, W.kind === 'target' ? this.targetPoint() : null); }
  release() { const G = this.G; if (G?.charging && G.active?.team.human) { G.audio.charge(false); G.fire(clamp(G.charge, .12, 1)); } }
  down(c) {
    const G = this.G; if (!G) return; if (c === 'Escape' || c === 'KeyP') return G.ui.pause(); if (c === 'KeyQ' || c === 'Tab') return G.ui.toggleArsenal(); if (G.state === 'intro') { G.stateT = 99; return; } if (!this.mine) return;
    const u = G.active; if (c === 'Space') { if (u.jet) return; if (u.ground) { const d = u.move.clone(); u.ground = false; u.v.copy(d).multiplyScalar(5.4); u.v.y = 9.6; u.m.bump(3); G.audio.sfx('jump', u.p); } }
    if (c === 'Enter' || c === 'KeyF') this.press(); if (/^Digit[1-5]$/.test(c)) { G.fuse = +c[5]; G.ui.weapon(G.weapon); G.audio.click(); }
    if (c === 'KeyT') return G.taunt(); if (c === 'KeyE' || c === 'KeyR') { const l = Object.keys(u.team.ammo).filter(w => u.team.ammo[w]); G.select(l[(l.indexOf(G.weapon) + (c === 'KeyE' ? 1 : l.length - 1)) % l.length]); }
  }
  onTurn(u) { this.pan.set(0, 0, 0); if (this.touch && this.G.flat) { const foe = this.G.units.filter(x => !x.dead && x.team !== u.team).sort((a, b) => a.p.distanceTo(u.p) - b.p.distanceTo(u.p))[0]; this.mouse.x = innerWidth * (foe && foe.p.x < u.p.x ? .32 : .68); this.mouse.y = innerHeight * .34; } if (!this.G.flat) { const foe = this.G.units.filter(x => !x.dead && x.team !== u.team).sort((a, b) => a.p.distanceTo(u.p) - b.p.distanceTo(u.p))[0]; this.yaw = this.G.yawTo(foe?.p || V3(), u.p); this.yaw = foe ? Math.atan2(u.p.x - foe.p.x, u.p.z - foe.p.z) : this.yaw; this.pitch = -.12; } this.key = {}; }
  hurt() { this.G.pipe.hurt = 1; }
  ray() { const m = new THREE.Vector2(this.mouse.x / innerWidth * 2 - 1, 1 - this.mouse.y / innerHeight * 2), r = new THREE.Raycaster(); r.setFromCamera(this.G.flat ? m : new THREE.Vector2(0, .06), this.cam); return r.ray; }
  targetPoint() { const G = this.G, r = this.ray(); if (G.flat) { const t = -r.origin.z / r.direction.z, p = r.origin.clone().addScaledVector(r.direction, t); p.z = 0; if (G.field.at(p.x, p.y, 0) > 0) { let i = 0; while (G.field.at(p.x, p.y, 0) > 0 && i++ < 120) p.y += .4; } else { const g = G.field.ground(p.x, p.y, 0, 60); p.y = Math.max(g, G.world.level); } return p; } const h = G.field.ray(r.origin.clone().addScaledVector(r.direction, 3), r.direction, 170); return h ? h.clone() : null; }
  update(dt) {
    const G = this.G, K = this.keys; this.t += dt; if (!G) return; const u = G.active;
    if (this.mine && !G.fired || (G.state === 'action' && G.retreat > 0 && u?.team.human && !u.dead)) {
      let x = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0), z = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0);
      const st = this.stick; if (st) { const l = Math.hypot(st.x, st.y); if (G.flat) x = Math.abs(st.x) > .35 ? Math.sign(st.x) : 0; else if (l > .2) { x = st.x / l * Math.min(1, l * 1.25); z = -st.y / l * Math.min(1, l * 1.25); } }
      if (G.flat) u.move.set(x, 0, 0); else { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); u.move.set(-s * z + c * x, 0, -c * z - s * x); if (u.move.length() > 1) u.move.normalize(); }
      if (G.charging || u.m.dance > 0) u.move.set(0, 0, 0); u.jetUp = !!K.Space; u.reel = u.jetUp ? 1 : G.flat ? z : 0;
      if (G.state === 'play') {
        if (G.flat) { const r = this.ray(), t = -r.origin.z / r.direction.z, p = r.origin.clone().addScaledVector(r.direction, t).sub(u.center()); p.z = 0; if (p.length() > .3) G.aimDir.copy(p.normalize()); }
        else { const el = clamp(this.pitch + .3, -1.1, 1.45), W = WEAPONS[G.weapon]; G.aimDir.copy(['gun', 'tongue', 'target', 'cone', 'hook', 'swap'].includes(W.kind) ? this.convergent(u) : G.dirFrom(this.yaw + Math.PI, el)); }
        if (G.charging) { G.charge += dt * .72; if (G.charge >= 1) { G.charge = 1; this.release(); } }
      }
    } else if (u?.team.human) { u.move.set(0, 0, 0); u.jetUp = false; } // panel or pause open: let go of the controls
    this.shot(dt);
  }
  convergent(u) { const r = this.ray(), o = r.origin.clone().addScaledVector(r.direction, this.zoom3 + 1), h = this.G.field.ray(o, r.direction, 60), p = h ? h.clone() : o.addScaledVector(r.direction, 45); return p.sub(u.center()).normalize(); }
  shot(dt) { // choose where the camera wants to be
    const G = this.G, u = G.active, cam = this.cam, f = G.field, F = G.focus, sh = G.fx.shake; let P = V3(), L = V3(), k = 5, fov = 50, dof = 0;
    const act = G.state === 'play' && u && !u.dead && !G.fired;
    if (G.flat) {
      fov = 30; const W = G.world; let t, z = this.zoom;
      if (G.state === 'intro') { const q = clamp(G.stateT / 5); t = V3(Math.cos(q * Math.PI) * 48 * W.k, 19, 0); z = 62; k = 3; } else if (act) { t = u.p.clone(); const ax = clamp((this.mouse.x / innerWidth - .5) * 2, -1, 1), ay = clamp((.5 - this.mouse.y / innerHeight) * 2, -1, 1); if (u.team.human && !this.touch) { t.x += ax * z * .16; t.y += ay * z * .09; } t.y += z * .07; } else { t = (F?.p || u?.p || V3()).clone(); t.y += 2; if (G.state === 'over') z = 24; if (F?.v && !F.team) { z = clamp(z + F.v.length() * .25, 0, 70); k = 8; } }
      if (this.pan.length() && act) t.add(this.pan); t.y = Math.max(t.y, W.level + z * .17); P.set(t.x + Math.sin(this.t * .23) * .5, t.y + z * .1, z * 1.9); L.set(t.x, t.y, 0); dof = .75;
    } else if (G.state === 'intro') { const a = this.t * .22 + 1, q = clamp(G.stateT / 5.2), D = (98 - q * 34) * G.world.k; P.set(Math.sin(a) * D, 42 - q * 14, Math.cos(a) * D); L.set(0, 7, 0); k = 30; }
    else if (G.state === 'over' && F) { const a = this.t * .4; L.copy(F.p).add(V3(0, 1.2, 0)); P.copy(L).add(V3(Math.sin(a) * 6, 1.6, Math.cos(a) * 6)); k = 3; dof = .5; }
    else if (act) {
      const hum = u.team.human, W = WEAPONS[G.weapon], tg = W.kind === 'target' && hum; if (!hum) { const y = Math.atan2(-G.aimDir.x, -G.aimDir.z) + .5; let d = y - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * 1.6); this.pitch = damp(this.pitch, -.2, 2, dt); }
      const D = V3(Math.sin(this.yaw) * Math.cos(this.pitch), -Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)), R = V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); const z = (hum ? this.zoom3 : 8) * (tg ? 1.9 : G.charging ? .82 : 1);
      const piv = u.p.clone().add(V3(0, tg ? 4.5 : 1.75, 0)).addScaledVector(R, hum ? .95 : 0); let L2 = z; const h = f.ray(piv, D, z + .5); if (h) L2 = Math.max(1.1, h.t - .4); P.copy(piv).addScaledVector(D, L2); P.y = Math.max(P.y, G.world.level + .6); L.copy(P).sub(D); k = hum ? 26 : 6; fov = G.charging ? 46 : 55;
    } else {
      const t = (F?.p || u?.p || V3()).clone(), mv = F?.v && !F.team && !F.S?.crate; if (F !== this.key || !this.off) { this.key = F; this.off = this.pos.clone().sub(t).setY(0); if (this.off.length() < .5) this.off.set(1, 0, 1); this.off.normalize(); }
      const dist = mv ? 11 : F?.team ? 7.5 : 15; if (mv && F.v.length() > 4) { const b = F.v.clone().setY(0); if (b.length() > 2) this.off.lerp(b.normalize().negate(), dt * 1.2).normalize(); } else this.off.applyAxisAngle(V3(0, 1, 0), dt * .16);
      P.copy(t).addScaledVector(this.off, dist).add(V3(0, dist * .42, 0)); L.copy(t).add(V3(0, F?.team ? 1 : 0, 0)); const d = P.clone().sub(L), l = d.length(); d.normalize(); const h = f.ray(L.clone().addScaledVector(d, 1.2), d, l); if (h) P.y += (l - h.t) * .8 + 1.5; const g = f.ground(P.x, P.y + 25, P.z, 40); P.y = Math.max(P.y, G.world.level + 1.5, g > -900 && g < P.y + 24 ? g + 1.2 : -99); k = mv ? 4.5 : 3.5; dof = F?.team ? .4 : 0;
    }
    const a = 1 - Math.exp(-k * dt); if (this.cut) { this.pos.copy(P); this.look.copy(L); this.cut = 0; } this.pos.lerp(P, a); this.look.lerp(L, act && !G.flat ? Math.min(1, a * 1.3) : a); cam.position.copy(this.pos); cam.fov = damp(cam.fov, fov, 6, dt); const s = sh * sh * .35 + sh * .1, T = this.t * 31; cam.position.x += Math.sin(T * 1.3) * s; cam.position.y += Math.sin(T * 1.7 + 2) * s; cam.lookAt(this.look); cam.rotation.z += Math.sin(T * 1.1 + 1) * s * .03; cam.updateMatrixWorld();
    G.pipe.dof = damp(G.pipe.dof, dof, 3, dt); G.pipe.focus = cam.position.distanceTo(this.look);
  }
}
