import * as THREE from 'three';
import { Pipeline } from './post.js';
import { FX } from './fx.js';
import { World } from './world.js';
import { Game } from './game.js';
import { Control } from './control.js';
import { UI } from './ui.js';
import { AudioSys, Voice } from './audio.js';
import { LINES } from './lines.js';
import { SPECIES, SPECIES_IDS, sculpt, HATS, hatGeo } from './sculpt.js';
import { CritterModel } from './critter.js';
import { WEAPONS, makeIcons, model } from './weapons.js';
import { BIOMES } from './biomes.js';
import { MISSIONS, Mission, missionCfg } from './campaign.js';
import { TALK } from './lines.js';
import { pigeon } from './weapons.js';
import { U, V3 } from './shared.js';
import { Touch, isTouch } from './touch.js';
const wait = () => new Promise(r => setTimeout(r, 0));
class App {
  constructor() {
    this.cfg = { mode: '3d', biome: 'meadow', size: 3, difficulty: 'normal', time: 45, mapsize: 'normal', quality: 'high', voice: 'speech', sfx: .9, music: .4, sudden: 9, teams: [{ species: 'pig', human: true, color: 0xff5d7a }, { species: 'raccoon', human: false, color: 0x45b4ff }] };
    try { const s = JSON.parse(localStorage.getItem('boomyard')); if (s?.teams?.length > 1 && s.teams.every(t => SPECIES[t.species]) && BIOMES[s.biome]) { Object.assign(this.cfg, s); this.phone = s.phone; } } catch { }
    if (isTouch() && !this.phone) { this.cfg.quality = 'phone'; this.phone = 1; }
    const c = document.getElementById('gl'); this.pipe = new Pipeline(c); this.r = this.pipe.r; this.audio = new AudioSys(); this.ui = new UI(this); this.voice = new Voice(this.audio); this.voice.lines = LINES; this.voice.ui = this.ui; this.ctl = new Control(c); this.audio.cam = this.ctl.cam; if (isTouch()) { this.cfg.phone = 1; this.touch = new Touch(this); } for (const k of ['quality', 'voice', 'sfx', 'music']) this.apply(k);
    addEventListener('pointerdown', () => { const f = !this.audio.x; this.audio.start(); if (f && !this.game) this.audio.music(0); });
    for (const k of ['touchend', 'click']) addEventListener(k, () => this.audio.x && this.audio.start()); // Safari only unlocks sound here
    document.addEventListener('visibilitychange', () => { const h = document.hidden; if (h && this.game && !this.ui.paused) this.ui.pause(true); if (this.audio.x) h ? this.audio.x.suspend() : this.audio.x.resume(); this.last = performance.now(); });
    c.addEventListener('webglcontextlost', () => { this.lost = true; const go = () => { if (!document.hidden) location.reload(); }; document.addEventListener('visibilitychange', go); setTimeout(go, 600); }); // the phone reclaimed the graphics memory
  }
  save() { try { localStorage.setItem('boomyard', JSON.stringify(this.cfg)); } catch { } }
  apply(k) { const v = this.cfg[k]; if (k === 'quality' && this.pipe.qn !== v) this.pipe.setQuality(v); if (k === 'voice') this.voice.mode = v; if (k === 'sfx' || k === 'music') this.audio.setVol(k, v); }
  async boot() {
    let i = 0; for (const s of SPECIES_IDS) { this.ui.progress(.05 + i++ * .056, `Sculpting the ${SPECIES[s].name.toLowerCase()}`); await wait(); sculpt(s); }
    this.ui.progress(.62, 'Loading things that go bang'); await wait(); this.ui.icons = makeIcons(this.r); this.ui.hatIcons = makeIcons(this.r, Object.fromEntries(Object.keys(HATS).map(h => [h, hatGeo("raccoon", 0xff5d7a, h)]))); this.portraits(); this.pipe.resize(); this.fx = new FX(this.r); this.dots(); await this.toMenu(); this.last = performance.now(); this.r.setAnimationLoop(() => this.frame()); this.saveVoices();
  }
  // Once installed, quietly fetch every voice so the game works on a plane
  async saveVoices() { if (!await navigator.serviceWorker?.getRegistration()) return; await navigator.serviceWorker.ready; await new Promise(r => setTimeout(r, 4000)); await this.voice.preload(Object.keys(LINES)); }
  portraits(ids = SPECIES_IDS, birds = 1) {
    const S = 220, sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .1, 30); sc.add(new THREE.HemisphereLight(0xe8f0ff, 0x9a7860, 2)); const l = new THREE.DirectionalLight(0xfff0dc, 3.6); l.position.set(2, 3, 4); sc.add(l); cam.layers.enable(1); U.uSunDir.value.set(.4, .6, .7).normalize(); U.uSunCol.value.setRGB(3, 2.8, 2.5); this.r.setSize(S, S, false); this.r.setRenderTarget(null); this.r.setClearColor(0, 0);
    if (birds) for (const s of ['gavin', 'doreen']) { const m = pigeon(s === 'doreen'); sc.add(m); cam.position.set(.7, .25, 3.3); cam.lookAt(0, .02, 0); sc.updateMatrixWorld(true); this.r.clear(); this.r.render(sc, cam); const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d').drawImage(this.r.domElement, 0, 0); this.ui.faces[s] = c.toDataURL(); sc.remove(m); }
    for (const s of ids) { const m = new CritterModel(s, SPECIES[s].color); m.blink = 9; m.talk = .3; m.t = 1.1; for (let i = 0; i < 20; i++) m.update(.016); sc.add(m.root); cam.position.set(1.5, 1.95, 4); cam.lookAt(0, 1.45, .1); sc.updateMatrixWorld(true); this.r.clear(); this.r.render(sc, cam); const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d').drawImage(this.r.domElement, 0, 0); this.ui.faces[s] = c.toDataURL(); sc.remove(m.root); }
    this.r.setClearColor(0, 1);
  }
  dots() { const g = new THREE.SphereGeometry(.09, 10, 8); this.dot = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff }), 26); this.dot.frustumCulled = false; this.dot.material.color.setRGB(2.2, 1.9, 1.1); this.mark = new THREE.Mesh(new THREE.TorusGeometry(1.1, .09, 8, 40), new THREE.MeshBasicMaterial()); this.mark.material.color.setRGB(5, .8, .3); this.mark.rotation.x = Math.PI / 2; }
  async load(biome, flat, stage, size) { this.busy = true; this.world?.dispose(); this.world = null; const w = new World(this.r, biome, flat, Math.random() * 1e6 | 0, this.pipe.q, size); w.stage = stage; await w.build((p, t) => this.ui.progress(p, t)); w.scene.add(this.dot, this.mark); this.dot.visible = this.mark.visible = false; this.world = w; this.fx.attach(w); this.busy = false; this.pipe.frame = 0; this.pipe.calm(); if (this.pipe.q.lite) this.pipe.resize(); }
  async toMenu() { const camp = !!this.game?.mission; this.voice.quiet(); this.game = this.ctl.G = null; await this.load(this.cfg.biome, false, true); this.stage = []; this.lineup(); camp ? this.ui.showCampaign() : this.ui.showMenu(); this.ui.progress(1); if (this.audio.x) this.audio.music(0); this.mt = 0; }
  lineup() { if (!this.world || this.game) return; for (const m of this.stage || []) this.world.scene.remove(m.root); this.stage = []; this.spot = this.world.stage; if (this.spotW !== this.world) { this.spotW = this.world; this.world.clear(this.spot, 1.1); this.world.clear(this.spot.clone().add(V3(2, .5, 6)), 1.8); }
    const wp = ['drain', 'blunder', 'trash', 'pickle'], n = this.cfg.teams.length; this.cfg.teams.forEach((t, i) => { const m = new CritterModel(t.species, t.color, t.human ? this.cfg.hat : null), x = (i - (n - 1) / 2) * 1.75, p = this.spot; const X = p.x + x + .5, Z = p.z - Math.abs(x) * .2; m.root.position.set(X, this.world.field.ground(X, p.y + 4, Z, 15), Z); m.root.rotation.y = -x * .14; const own = Object.entries(WEAPONS).find(([, w]) => w.sp === t.species && ['shot', 'gun'].includes(w.kind)); m.hold(model(own ? own[1].held : wp[i])); m.aim = 0; m.look = -x * .1; this.world.scene.add(m.root); this.stage.push(m); }); }
  async startGame(mission) {
    const cfg = mission ? missionCfg(this.cfg, mission) : this.cfg; const cast = cfg.teams.flatMap(t => t.each || []).filter(Boolean); for (const k of ['sloth', 'dough', 'baron']) if (cast.some(e => e.species === k) && !this.ui.faces[k]) { this.ui.progress(.03, { sloth: 'Waking the sloth', dough: 'Leaving the dough somewhere warm', baron: 'Removing all flavour' }[k]); await wait(); this.portraits([k], 0); this.pipe.resize(); } Object.assign(this.ui.faces, { boss: this.ui.faces.goose, bland: this.ui.faces.baron, hiss: this.ui.faces.kitten });
    this.save(); this.voice.quiet(); this.ui.ov.classList.remove('on'); this.ui.menu.classList.remove('on'); this.game = null; this.ctl.G = null; await this.load(cfg.biome, cfg.mode === '2d', false, cfg.mapsize);
    this.audio.flat = this.world.flat; const G = this.game = new Game({ app: this, cfg: structuredClone(cfg), world: this.world, fx: this.fx, ui: this.ui, audio: this.audio, voice: this.voice, pipe: this.pipe, cam: this.ctl }); this.ctl.G = G; this.ctl.cut = 1; this.ctl.zoom = 21; this.pipe.r.compile(this.world.scene, this.ctl.cam); this.ui.progress(1); this.audio.music(this.world.b.music); if (mission) { new Mission(G, mission); this.ui.goal(mission.text); G.briefing = 1; this.voice.talk(TALK[mission.id], () => { G.briefing = 0; }); } else { const hi = TALK['map_' + cfg.biome], met = this.met ||= new Set(); if (hi && !met.has(cfg.biome)) { met.add(cfg.biome); G.briefing = 1; this.voice.talk(hi, () => { G.briefing = 0; }); } } this.voice.preload([...cfg.teams.map(t => t.species), 'gavin', 'doreen', ...cast.map(e => e.voice).filter(Boolean)]); this.last = performance.now();
  }
  preview() {
    const G = this.game, D = this.dot, on = G && G.state === 'play' && G.active.team.human && !G.fired, W = on && WEAPONS[G.weapon]; D.visible = false; this.mark.visible = false; if (!on || this.ui.blocked) return;
    if (W.kind === 'shot') { const S = W.proj, p = G.active.muzzle(G.aimDir), v = G.aimDir.clone().multiplyScalar(S.speed * (G.charging ? Math.max(.12, G.charge) : .65)), m = new THREE.Matrix4(); let n = 0; const dt = 1 / 60; for (let i = 0; i < 26 * 4 && n < 26; i++) { v.y -= G.gr * (S.grav ?? 1) * dt; if (S.wind) v.addScaledVector(G.wind, S.wind * dt); p.addScaledVector(v, dt); if (G.field.at(p.x, p.y, p.z) > -.1) break; if (i % 4 === 3) { const s = 1 - n / 30; D.setMatrixAt(n++, m.makeScale(s, s, s).setPosition(p)); } } D.count = n; D.instanceMatrix.needsUpdate = true; D.visible = n > 0; }
    else if (['gun', 'tongue', 'cone', 'hook', 'swap'].includes(W.kind)) { if (G.active.rope) return; const o = G.active.muzzle(G.aimDir), h = G.field.ray(o, G.aimDir, W.range || 30), L = h ? h.t : (W.range || 30), m = new THREE.Matrix4(), n = Math.min(26, Math.max(1, L / 1.1 | 0)); for (let i = 0; i < n; i++) D.setMatrixAt(i, m.makeScale(.6, .6, .6).setPosition(o.clone().addScaledVector(G.aimDir, i * 1.1 + .4))); D.count = n; D.instanceMatrix.needsUpdate = true; D.visible = true; if (W.kind === 'hook' && h) { this.mark.visible = true; this.mark.position.copy(h); this.mark.scale.setScalar(.45); } }
    else if (W.kind === 'target') { const p = this.ctl.targetPoint(); if (p) { this.mark.visible = true; this.mark.position.copy(p).add(V3(0, .25, 0)); this.mark.scale.setScalar(1 + Math.sin(U.uTime.value * 6) * .12); } }
  }
  frame() {
    const now = performance.now(), ms = now - this.last, dt = Math.min(.05, ms / 1000); this.last = now; if (this.lost) return; try { this.tick(dt); } catch (e) { if ((this.oops = (this.oops || 0) + 1) < 20) console.error(e); } /* an error here would stop the loop for good */ if (!this.busy) this.pipe.pace(ms);
  }
  tick(dt) {
    if (!this.world || this.busy) return; const G = this.game, cam = this.ctl.cam, p = this.ui.paused; if (!p) U.uTime.value += dt;
    if (G) { if (!p) { this.ctl.update(dt); G.update(dt); } this.preview(); this.ui.update(dt, cam); this.touch?.update(); }
    else { this.mt = (this.mt || 0) + dt; const s = this.spot, a = Math.sin(this.mt * .16) * .22, n = this.stage.length, w = innerWidth < innerHeight * 1.15 ? 0 : Math.max(1, innerWidth / innerHeight / 1.45), D = 7.8 + n * 1.25; for (const m of this.stage) m.update(dt); cam.fov = 38; cam.position.set(s.x + Math.sin(a) * D, s.y + 2.1, s.z + Math.cos(a) * D); const g = this.world.field.ground(cam.position.x, cam.position.y + 6, cam.position.z, 30); cam.position.y = Math.max(cam.position.y, g + 1.1); cam.lookAt(s.x - (1.6 + n * .42) * w, s.y + 1.35, s.z); cam.updateMatrixWorld(); this.pipe.dof = .8; this.pipe.focus = D; }
    this.world.lookAt = G ? this.ctl.look : null; if (!p) { this.world.update(dt, cam); this.fx.update(dt, cam); }
    this.pipe.render(this.world, cam, this.fx, dt);
  }
}
if ('serviceWorker' in navigator && (location.hostname !== 'localhost' || location.search.includes('sw'))) navigator.serviceWorker.register('sw.js').catch(() => { }); // plain localhost skips it so edits show up at once
const app = window.app = new App();
app.boot().catch(e => { console.error(e); document.querySelector('#load p').textContent = 'Something broke while loading: ' + e.message; });
