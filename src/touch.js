// Thumb controls for phones and tablets. Feeds the same Control object the keyboard and mouse use.
import { WEAPONS } from './weapons.js';
import { clamp } from './noise.js';
export const isTouch = () => navigator.maxTouchPoints > 0 && (matchMedia('(pointer:coarse)').matches || /iPhone|iPad|Android/i.test(navigator.userAgent));
const LOOK = .0052, R = 46;
export class Touch {
  constructor(app) {
    this.app = app; const c = this.c = app.ctl; c.touch = true; c.noLock = true; document.body.classList.add('touch');
    const e = this.el = document.createElement('div'); e.className = 'tc';
    e.innerHTML = `<div class="stick"><div class="base"><i></i></div></div><button class="tb fire" aria-label="Fire">Fire</button><button class="tb jump" aria-label="Jump">Jump</button><button class="tb fuse" aria-label="Fuse time"></button><button class="tb tnt" aria-label="Taunt">Dance</button><button class="tb pz" aria-label="Pause"><i></i></button>`;
    app.ui.hud.insertBefore(e, app.ui.e.ars); const q = s => e.querySelector(s); this.fire = q('.fire'); this.fuse = q('.fuse');
    const r = document.createElement('div'); r.className = 'rot'; r.innerHTML = '<p><b>Turn your phone sideways</b>The battlefield is wider than it is tall. If nothing turns, switch off the rotation lock in Control Centre.</p><button class="pill">Play upright anyway</button>'; r.querySelector('button').onclick = () => r.remove(); document.body.append(r);
    this.stick(q('.stick'), q('.base'), q('.base i'));
    this.hold(this.fire, () => { if (c.G?.state === 'intro') c.G.stateT = 99; else c.press(); }, () => c.release(), (dx, dy) => this.look(dx * .6, dy * .6));
    this.hold(q('.jump'), () => { c.down('Space'); c.keys.Space = true; }, () => { c.keys.Space = false; });
    this.hold(this.fuse, () => { const G = c.G; if (c.mine) c.down('Digit' + (G.fuse % 5 + 1)); });
    this.hold(q('.tnt'), () => { if (c.mine) c.down('KeyT'); });
    q('.pz').onclick = () => app.ui.pause();
    this.canvas(c.c);
    // iOS sometimes never says a finger was lifted, so check every control against the fingers really on the glass
    const live = x => { for (const h of this.holds) if (h.held() && ![...x.touches].some(t => h.el.contains(t.target))) h.free(); };
    for (const k of ['touchstart', 'touchend', 'touchcancel']) document.addEventListener(k, live, { passive: true, capture: true });
    for (const k of ['blur', 'pagehide', 'orientationchange']) addEventListener(k, () => this.reset()); document.addEventListener('visibilitychange', () => this.reset());
    // Safari zooms and scrolls the page unless told not to
    for (const k of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(k, x => x.preventDefault(), { passive: false });
    document.addEventListener('touchmove', x => { if (!x.target.closest?.('#menu,.box,.ov')) x.preventDefault(); }, { passive: false });
  }
  holds = [];
  reset() { const c = this.c; if (c.G?.charging && c.G.active?.team.human) { c.G.charging = false; c.G.charge = 0; c.G.audio.charge(false); } for (const h of this.holds) h.free(); c.stick = null; c.keys.Space = false; }
  hold(b, down, up, move) {
    let id = null, X = 0, Y = 0; const free = () => { if (id === null) return; id = null; b.classList.remove('dn'); up?.(); }, end = e => { if (e.pointerId === id) free(); }; this.holds.push({ el: b, held: () => id !== null, free }); b.addEventListener('lostpointercapture', end);
    b.addEventListener('pointerdown', e => { const again = id !== null && this.c.G?.charging; id = e.pointerId; X = e.clientX; Y = e.clientY; try { b.setPointerCapture(id); } catch { } b.classList.add('dn'); if (!again) down(); });
    b.addEventListener('pointermove', e => { if (e.pointerId !== id) return; move?.(e.clientX - X, e.clientY - Y); X = e.clientX; Y = e.clientY; }); b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
  }
  stick(z, base, nub) {
    let id = null, X = 0, Y = 0; const c = this.c, set = (x, y) => { nub.style.transform = `translate(${x * R}px,${y * R}px)`; c.stick = x || y ? { x, y } : null; };
    const move = e => { let x = (e.clientX - X) / R, y = (e.clientY - Y) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } set(x, y); };
    const free = () => { id = null; z.classList.remove('dn'); set(0, 0); }; this.holds.push({ el: z, held: () => id !== null, free });
    z.addEventListener('pointerdown', e => { id = e.pointerId; try { z.setPointerCapture(id); } catch { } const b = base.getBoundingClientRect(); X = b.left + b.width / 2; Y = b.top + b.height / 2; z.classList.add('dn'); move(e); });
    z.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); }); const end = e => { if (e.pointerId === id) free(); }; for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) z.addEventListener(k, end);
  }
  look(dx, dy) { const c = this.c; if (c.G?.flat) return; c.yaw -= dx * LOOK * c.sens; c.pitch = clamp(c.pitch - dy * LOOK * .8 * c.sens, -1.25, .85); }
  // One finger aims, two fingers pan and pinch
  canvas(cv) {
    const c = this.c, P = new Map(); let gap = 0, mx = 0, my = 0; const mid = () => { const [a, b] = [...P.values()]; return [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(a.x - b.x, a.y - b.y)]; };
    cv.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); // no fake mouse events
    cv.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || c.skip()) return; const G = c.G; if (G?.state === 'intro') { G.stateT = 99; return; } try { cv.setPointerCapture(e.pointerId); } catch { } P.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (P.size === 2) [mx, my, gap] = mid(); else if (G?.flat && P.size === 1) { c.mouse.x = e.clientX; c.mouse.y = e.clientY; } });
    cv.addEventListener('pointermove', e => {
      const p = P.get(e.pointerId), G = c.G; if (!p || !G) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (P.size === 1) { if (G.flat) { c.mouse.x = e.clientX; c.mouse.y = e.clientY; } else this.look(dx, dy); }
      else if (P.size === 2) { const [x, y, g] = mid(), k = gap / Math.max(20, g); if (G.flat) { c.zoom = clamp(c.zoom * k, 14, 80); const s = c.zoom * 1.02 / innerHeight; c.pan.x -= (x - mx) * s; c.pan.y += (y - my) * s; } else c.zoom3 = clamp(c.zoom3 * k, 3, 22); mx = x; my = y; gap = g; }
    });
    const end = e => P.delete(e.pointerId); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(k, end);
    this.holds.push({ el: cv, held: () => P.size > 0, free: () => P.clear() });
    const count = e => { const n = [...e.touches].filter(t => t.target === cv).length; if (P.size > n) for (const k of [...P.keys()].slice(0, P.size - n)) P.delete(k); }; for (const k of ['touchstart', 'touchend', 'touchcancel']) cv.addEventListener(k, count, { passive: true });
  }
  update() {
    const G = this.c.G; if (!G) return; const W = WEAPONS[G.weapon], on = this.c.mine || (G.state === 'action' && G.retreat > 0 && G.active?.team.human && !G.active.dead), key = [on, this.c.mine && !G.fired, G.weapon, G.fuse, !!G.active?.rope].join();
    if (key === this.key) return; this.key = key; this.app.ui.hud.classList.toggle('mine', !!on); this.fire.classList.toggle('off', !(this.c.mine && !G.fired)); this.fuse.style.display = W?.fuse ? '' : 'none'; this.fuse.textContent = G.fuse + 's'; this.fire.textContent = { target: 'Strike', melee: 'Whack', drop: 'Drop', jet: 'Fly', skip: 'Skip', wave: 'Honk', cone: 'Scream', dash: 'Charge', slap: 'Slap', swap: 'Swap', again: 'Drink', hook: G.active?.rope ? 'Let go' : 'Hook' }[W?.kind] || 'Fire';
  }
}
