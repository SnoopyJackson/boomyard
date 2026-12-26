// Soft lit particles, debris, blast lights and beams
import * as THREE from 'three';
import { U, GLSL, V3, pass, blit } from './shared.js';
import { rand, clamp, pick } from './noise.js';
const MAX = 5000, SMOKE = 0, FIRE = 1, SPARK = 2, RING = 3, GLOW = 4, DROP = 5, STAR = 6, LEAF = 7;
export const STYLES = {
  fire: { fire: 1, smoke: 0x2c2622, spark: 0xffb050, light: 0xffa040 }, mud: { fire: .15, smoke: 0x4a3018, spark: 0x7a5028, light: 0x8a6030, drops: 0x4a2c12 }, ice: { fire: 0, smoke: 0xcfeeff, spark: 0xaaf0ff, light: 0x80d8ff, drops: 0xd8f6ff }, water: { fire: 0, smoke: 0xa8d8e8, spark: 0xd8f8ff, light: 0x80c8ff, drops: 0xb8ecff },
  junk: { fire: .6, smoke: 0x4a5234, spark: 0xc8e060, light: 0xc0ff60 }, yarn: { fire: .5, smoke: 0xff9ac0, spark: 0xffd0f0, light: 0xff80c0, stars: 1 }, laser: { fire: .5, smoke: 0x402028, spark: 0xff4060, light: 0xff2040 }, nuke: { fire: 1.6, smoke: 0x3a2c24, spark: 0xffd070, light: 0xffc060 }, corn: { fire: .5, smoke: 0xe8d8a8, spark: 0xfff0b0, light: 0xffe080, drops: 0xfff4cc }, void: { fire: .6, smoke: 0x2a1644, spark: 0xc890ff, light: 0xa050ff }, ink: { fire: 0, smoke: 0x1a1230, spark: 0x5a3a9a, light: 0x503090, drops: 0x0e0818 }, green: { fire: .3, smoke: 0x5a9a3a, spark: 0xb0ff60, light: 0x90ff50, drops: 0x7ad040 },
};
const PUFF = `float ph(vec2 p,float s){return h21(p+s*37.);}float n2(vec2 p,float s){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ph(i,s),ph(i+vec2(1,0),s),f.x),mix(ph(i+vec2(0,1),s),ph(i+vec2(1,1),s),f.x),f.y);}
float D(vec2 p,float s){float a=.5,n=0.,q=3.;vec2 w=p;for(int i=0;i<5;i++){n+=a*(1.-abs(n2(w*q+s,s)*2.-1.));q*=2.03;a*=.5;}return clamp((1.-length(p)*1.18)*1.35+(n-.62)*1.25,0.,1.);}
void main(){vec2 g=floor(vUv*4.),p=fract(vUv*4.)*2.-1.;float s=g.x+g.y*4.+1.;float d=D(p,s)*smoothstep(1.,.86,max(abs(p.x),abs(p.y)));float e=.05;vec2 n=vec2(D(p-vec2(e,0),s)-D(p+vec2(e,0),s),D(p-vec2(0,e),s)-D(p+vec2(0,e),s))*1.6+p*.55;gl_FragColor=vec4(clamp(n,-1.,1.)*.5+.5,d,1.);}`;
export class FX {
  constructor(renderer) {
    this.scene = new THREE.Scene(); this.list = []; this.shake = 0; this.quality = 1;
    const rt = new THREE.WebGLRenderTarget(1024, 1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false }); blit(renderer, pass(GLSL + PUFF, {}), rt); renderer.setRenderTarget(null);
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = {}; for (const [n, s] of [['iP', 4], ['iC', 4], ['iD', 4], ['iV', 4]]) { const b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * s), s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); this.a[n] = b; }
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tP: { value: rt.texture }, tD: { value: null }, nf: { value: new THREE.Vector2() }, res: { value: new THREE.Vector2() }, uSunDir: U.uSunDir, uSunCol: U.uSunCol, amb: { value: new THREE.Color(.5, .55, .6) } },
      vertexShader: `attribute vec4 iP,iC,iD,iV;varying vec2 vU;varying vec4 vC,vD;varying float vZ,vH;varying vec2 vR;void main(){vU=position.xy;vC=iC;vD=iD;vH=iV.w;vec4 c=viewMatrix*vec4(iP.xyz,1.);float s=sin(iD.y),k=cos(iD.y);vec2 q=position.xy;
        if(iD.x>1.5&&iD.x<2.5||iD.x>4.5&&iD.x<5.5){vec3 v=(viewMatrix*vec4(iV.xyz,0.)).xyz;vec2 d=length(v.xy)>.01?normalize(v.xy):vec2(0,1);float L=1.+length(v.xy)*(iD.x<3.?.09:.05);c.xy+=(d*q.y*L+vec2(d.y,-d.x)*q.x)*iP.w;vR=vec2(0,1);}
        else if(iD.x>2.5&&iD.x<3.5&&iV.w>.5){c=viewMatrix*vec4(iP.xyz+vec3(q.x,0.,q.y)*iP.w,1.);}
        else{c.xy+=vec2(q.x*k-q.y*s,q.x*s+q.y*k)*iP.w;vR=vec2(s,k);}vZ=-c.z;gl_Position=projectionMatrix*c;}`,
      fragmentShader: GLSL + /* glsl */`uniform sampler2D tP,tD;uniform vec2 nf,res;uniform vec3 uSunDir,uSunCol,amb;varying vec2 vU;varying vec4 vC,vD;varying float vZ,vH;varying vec2 vR;
        void main(){float sd=texture2D(tD,gl_FragCoord.xy/res).r;float z=nf.x*nf.y/(nf.y-sd*(nf.y-nf.x));float t=vD.x;float soft=clamp((z-vZ)/(t<1.5?1.1:.15),0.,1.);if(soft<=0.)discard;float age=vD.z;float r=length(vU);
          if(t<1.5){vec2 g=vec2(mod(vD.w,4.),floor(vD.w/4.));vec4 p=texture2D(tP,(g+vU*.5+.5)/4.);float e=smoothstep(age*.75-.05,age*.75+.4,p.z+.08);float a=e*vC.a*soft;if(a<.004)discard;
            vec2 n=p.xy*2.-1.;n=vec2(n.x*vR.y-n.y*vR.x,n.x*vR.x+n.y*vR.y);vec3 N=normalize(vec3(n,.7));vec3 L=normalize((viewMatrix*vec4(uSunDir,0.)).xyz);float li=max(0.,dot(N,L)*.6+.4);
            vec3 c=vC.rgb*(uSunCol*li*.3+amb*(.55+.45*N.y));
            if(t>.5){float h=clamp(vH*(1.25-age*1.35)*(.35+p.z*1.1),0.,1.4);vec3 f=vec3(smoothstep(0.,.35,h)*1.6,pow(h,1.7)*1.1,pow(h,4.)*.75)*13.*h;c=mix(c,f,smoothstep(.02,.3,h));a=min(1.,a*1.25);}
            gl_FragColor=vec4(c*a,a);}
          else if(t<2.5){float a=smoothstep(1.,0.,abs(vU.x))*smoothstep(1.,.2,abs(vU.y))*vC.a*soft;gl_FragColor=vec4(vC.rgb*a*6.,0.);}
          else if(t<3.5){float a=smoothstep(.1,0.,abs(r-.88))*vC.a*soft;gl_FragColor=vec4(vC.rgb*a*2.,a*.15);}
          else if(t<4.5){float a=pow(max(0.,1.-r),2.2)*vC.a*soft;gl_FragColor=vec4(vC.rgb*a*3.,0.);}
          else if(t<5.5){if(r>1.)discard;float a=smoothstep(1.,.6,r)*vC.a*soft;vec3 c=vC.rgb*(uSunCol*.2+amb)*(.7+.5*(1.-r))+pow(max(0.,1.-length(vU-vec2(.3,.3))*2.4),2.)*uSunCol*.3;gl_FragColor=vec4(c*a,a);}
          else if(t<6.5){float an=atan(vU.y,vU.x);float s=.5+.32*cos(an*5.);float a=smoothstep(s,s-.12,r)*vC.a;gl_FragColor=vec4(vC.rgb*a*1.8,a);}
          else{float a=smoothstep(.45,.3,abs(vU.x)/(1.02-vU.y*vU.y)*.8)*step(abs(vU.y),.98)*vC.a*soft;gl_FragColor=vec4(vC.rgb*(uSunCol*.25+amb)*a,a);}}`,
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    this.lights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffaa55, 0, 34, 1.7); l.t = 9; return l; });
    const dg = new THREE.DodecahedronGeometry(1, 0), dp = dg.attributes.position; for (let i = 0; i < dp.count; i++) { const k = Math.sin(dp.getX(i) * 9.1 + dp.getY(i) * 5.3 + dp.getZ(i) * 3.7) * .2 + .85; dp.setXYZ(i, dp.getX(i) * k, dp.getY(i) * k * .8, dp.getZ(i) * k); } dg.computeVertexNormals();
    this.debris = new THREE.InstancedMesh(dg, new THREE.MeshStandardMaterial({ roughness: .9 }), 260); this.debris.castShadow = true; this.debris.frustumCulled = false; this.debris.setColorAt(0, new THREE.Color()); this.deb = []; this.dm = new THREE.Matrix4(); this.keys = new Float32Array(MAX); this.beams = [];
  }
  attach(world) { this.world = world; for (const l of this.lights) world.scene.add(l); world.scene.add(this.debris); this.list = []; this.deb = []; const s = new THREE.Color(world.b.sky.hor); this.mat.uniforms.amb.value.copy(s).multiplyScalar(.5).addScalar(.1); }
  setDepth(d, nf, w, h) { const u = this.mat.uniforms; u.tD.value = d; u.nf.value.copy(nf); u.res.value.set(w, h); }
  add(t, p, v, life, s0, s1, color, a = 1, o = {}) {
    if (this.list.length >= MAX) return; const c = color.isColor ? color : new THREE.Color(color);
    this.list.push({ t, x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, life, age: -(o.delay || 0), s0, s1, r: c.r, g: c.g, b: c.b, a, rot: rand(6.28), rv: o.rv ?? rand(-1, 1), g0: o.g || 0, drag: o.drag ?? 1.2, seed: Math.floor(rand(16)), heat: o.heat ?? 1, hit: o.hit });
  }
  dir(s) { const v = V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)); return v.normalize().multiplyScalar(s); }
  light(p, c, I) { const l = this.lights.reduce((a, b) => b.t > a.t ? b : a); l.t = 0; l.I = I; l.position.copy(p); l.color.set(c); }
  boom(p, R, style = 'fire') {
    const S = STYLES[style], big = R / 4, n = Math.round(15 + R * 5), flat = this.world.flat, base = p.clone();
    this.light(p.clone().add(V3(0, 1, flat ? 3 : 0)), S.light, 260 * big * big + 60); this.shake = Math.min(1.6, this.shake + R * .13);
    if (S.fire) { for (let i = 0; i < n * S.fire; i++) { const d = this.dir(R * rand(.8, 2.6)); d.y = Math.abs(d.y) * 1.1; this.add(FIRE, base.clone().addScaledVector(d, .12), d, rand(.45, 1), R * .16, R * rand(.38, .62), S.smoke, 1, { drag: 3.6, g: -2.4, heat: rand(.9, 1.35) }); } this.add(GLOW, p, V3(), .22, R * 2.6, R * 3.4, S.light, 1.6); }
    for (let i = 0; i < n * 1.1; i++) { const d = this.dir(R * rand(.5, 1.9)); d.y = Math.abs(d.y) * 1.4 + 1; this.add(SMOKE, base.clone().addScaledVector(d, .2), d, rand(1.3, 3.2), R * .2, R * rand(.45, .95), S.smoke, .8, { drag: 1.9, g: -1.1, delay: rand(.12) }); }
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28; this.add(SMOKE, base, V3(Math.cos(a) * R * 3, rand(.2, 1), Math.sin(a) * R * 3), rand(.7, 1.3), R * .1, R * .42, this.world.b.under.c[2], .45, { drag: 2.8 }); }
    for (let i = 0; i < 24 + R * 9; i++) { const d = this.dir(R * rand(2.2, 6.5)); d.y = Math.abs(d.y) + 2; this.add(SPARK, p, d, rand(.5, 1.5), rand(.035, .08), .01, S.spark, 1, { g: 13, drag: .7, hit: 1 }); }
    if (S.drops) for (let i = 0; i < 60; i++) { const d = this.dir(R * rand(1.5, 4)); d.y = Math.abs(d.y) * 1.4 + 3; this.add(DROP, p, d, rand(.8, 1.8), rand(.06, .2), .03, S.drops, 1, { g: 17, drag: .3, hit: 1 }); }
    if (S.stars) for (let i = 0; i < 26; i++) { const d = this.dir(R * rand(1.5, 3)); this.add(STAR, p, d, rand(.8, 1.6), .28, .05, pick([0xff8ac8, 0xffe070, 0x8ad8ff]), 1, { g: 5, rv: 5 }); }
    this.add(RING, p.clone().add(V3(0, .3, 0)), V3(), .42, R * .4, R * 2.2, S.light, .26, { heat: flat ? 0 : 1 });
    if (style !== 'water') this.chunks(p, R * 5, 10 + R * 3, R);
  }
  chunks(p, sp, n, R) { const c = this.world.b; for (let i = 0; i < n; i++) { if (this.deb.length >= 260) this.deb.shift(); const v = this.dir(sp * rand(.35, 1)); v.y = Math.abs(v.y) + 3; this.deb.push({ p: p.clone().add(this.dir(R * .4)), v, q: new THREE.Quaternion().random(), w: this.dir(9), s: rand(.07, .3) * (R > 3 ? 1.2 : .9), t: 0, c: new THREE.Color(pick(i % 3 ? c.under.c : c.side.c)) }); } }
  splash(p, s = 1) { const L = this.world.b.lava, W = this.world.b.water.drop; for (let i = 0; i < 50 * s; i++) { const a = rand(6.28), r = rand(.5, 4) * s; this.add(L ? SPARK : DROP, p, V3(Math.cos(a) * r, rand(4, 13) * s, Math.sin(a) * r), rand(.8, 1.5), L ? .08 : rand(.05, .2), .03, L ? 0xff7020 : W || 0xd8f4ff, 1, { g: 17, drag: .2 }); } for (let i = 0; i < 14; i++) this.add(SMOKE, p, V3(rand(-2, 2), rand(1, 5) * s, rand(-2, 2)), rand(.7, 1.6), .3, 1.5 * s, L ? 0x50403a : W || 0xdff4ff, .5); this.add(RING, p.clone().setY(this.world.level + .15), V3(), 1.1, .4, 4 * s, L ? 0xff8030 : 0xffffff, .5, { heat: 1 }); if (L) this.light(p, 0xff6020, 120); }
  puff(p, c, n = 5, s = .5, sp = 1.5) { for (let i = 0; i < n; i++) this.add(SMOKE, p, this.dir(sp).add(V3(0, .6, 0)), rand(.4, 1), s * .35, s, c, .5); }
  trail(p, kind, v) {
    if (kind === 'rocket') { this.add(FIRE, p, V3(rand(-.4, .4), rand(-.4, .4), rand(-.4, .4)), .3, .28, .1, 0x555555, 1, { heat: 1.3 }); this.add(SMOKE, p, V3(rand(-.3, .3), rand(.1, .5), rand(-.3, .3)), rand(.8, 1.5), .16, .6, 0xc9c4bd, .55); }
    else if (kind === 'fuse') this.add(SPARK, p, this.dir(2.5), .25, .03, .01, 0xffc860, 1, { g: 5 });
    else if (kind === 'mud') this.add(DROP, p, this.dir(.8), .6, .11, .04, 0x5a3818, 1, { g: 12 });
    else if (kind === 'yarn') this.add(STAR, p, this.dir(.6), .5, .13, .02, pick([0xff8ac8, 0xffd070]), .9, { rv: 6 });
    else if (kind === 'ink') this.add(DROP, p, this.dir(.8), .6, .11, .04, 0x140c22, 1, { g: 12 });
    else if (kind === 'ice') this.add(SMOKE, p, this.dir(.3), .7, .12, .4, 0xd8f4ff, .5);
    else if (kind === 'drill') { this.add(DROP, p, this.dir(5), .6, .1, .04, this.world.b.under.c[1], 1, { g: 14 }); this.add(SMOKE, p, this.dir(1), .8, .2, .7, this.world.b.under.c[2], .5); }
    else if (kind === 'jet') { const d = V3(rand(-.6, .6), -5, rand(-.6, .6)); this.add(SMOKE, p, d, .7, .13, .65, 0x9acb4a, .6, { drag: 3 }); if (Math.random() < .5) this.add(FIRE, p, d, .2, .2, .05, 0x777777, 1); }
    else this.add(SMOKE, p, V3(), .5, .08, .28, 0xeeeeee, .4);
  }
  stars(p, n = 8, c = [0xffe070, 0xffffff]) { for (let i = 0; i < n; i++) { const d = this.dir(4); d.y = Math.abs(d.y) + 1; this.add(STAR, p, d, rand(.4, .8), .22, .03, pick(c), 1, { rv: 7, g: 6 }); } }
  beam(a, b, color, w = .5, life = .4) { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 14, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, k: { value: 1 }, uTime: U.uTime, tD: this.mat.uniforms.tD, nf: this.mat.uniforms.nf, res: this.mat.uniforms.res }, vertexShader: 'varying vec3 n,v;varying vec2 u;varying float vZ;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=-p.xyz;vZ=-p.z;u=uv;gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform vec3 c;uniform float k,uTime;uniform sampler2D tD;uniform vec2 nf,res;varying vec3 n,v;varying vec2 u;varying float vZ;void main(){float sd=texture2D(tD,gl_FragCoord.xy/res).r;float z=nf.x*nf.y/(nf.y-sd*(nf.y-nf.x));if(z<vZ)discard;float f=abs(dot(normalize(n),normalize(v)));float a=pow(f,3.);float s=.75+.25*sin(u.y*90.-uTime*60.);gl_FragColor=vec4((c*a*3.+vec3(1.)*pow(f,14.)*5.)*k*s,1.);}' })); const d = b.clone().sub(a), L = d.length(); m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); m.scale.set(w, L, w); m.frustumCulled = false; this.scene.add(m); this.beams.push({ m, t: 0, life, w }); }
  ambient(dt, cam) {
    const k = this.world.b.amb_fx, n = { snow: 120, ember: 42, pollen: 16, dust: 22, spore: 34, moondust: 14, wisp: 13, crumbs: 8, spice: 34, glint: 12, magic: 20, firefly: 18, leaves: 12 }[k] * dt * this.quality; for (let i = 0; i < n || Math.random() < n - i; i++) { if (i > n) break; const p = cam.position.clone().addScaledVector(cam.getWorldDirection(V3()), rand(5, 42)).add(V3(rand(-26, 26), rand(-9, 16), rand(-20, 20)));
      if (k === 'spice') this.add(GLOW, p, V3(rand(3, 7), rand(-.3, .5), rand(-.6, .6)), 3, .07, .03, pick([0xff9a4a, 0xffc860, 0xe8582a]), .55, { drag: 0 }); if (k === 'glint') this.add(GLOW, p, V3(rand(-.3, .3), rand(-.1, .2), rand(-.3, .3)), 5, .06, .03, pick([0x70f0ff, 0xff80d0, 0xffffff]), .7, { drag: 0 }); if (k === 'magic') this.add(Math.random() < .3 ? STAR : GLOW, p, V3(rand(-.5, .5), rand(.1, .7), rand(-.5, .5)), 4, .13, .03, pick([0xffd070, 0xc0a0ff, 0xff90d0]), .85, { drag: 0, rv: 1 });
      if (k === 'firefly') this.add(GLOW, p, V3(rand(-.8, .8), rand(-.3, .5), rand(-.8, .8)), 4, .11, .04, pick([0xd8ff60, 0xffd860]), .95, { drag: 0 }); if (k === 'leaves') this.add(LEAF, p.add(V3(0, 4, 0)), V3(rand(.6, 2.4), rand(-1.5, -.6), rand(-.5, .5)), 5, .13, .13, pick([0xe8a02a, 0xffc84a, 0xc8601c]), .95, { drag: 0, rv: 3 });
      if (k === 'wisp') this.add(GLOW, p, V3(rand(-.6, .6), rand(.1, .7), rand(-.6, .6)), 5, .17, .05, pick([0x70ffb0, 0x9ad8ff]), .8, { drag: 0 }); if (k === 'crumbs') this.add(GLOW, p, V3(rand(-.3, .3), rand(-.3, .1), rand(-.3, .3)), 5, .05, .04, 0xfff0d0, .5, { drag: 0 }); if (k === 'moondust') this.add(GLOW, p, V3(rand(-.3, .3), rand(-.05, .25), rand(-.3, .3)), 6, .05, .03, 0xdfe6ff, .5, { drag: 0 }); if (k === 'snow') this.add(GLOW, p.add(V3(0, 5, 0)), V3(rand(-1, 2), rand(-3, -1.7), rand(-1, 1)), 5, .07, .07, 0xe8f2ff, .5, { drag: 0 }); if (k === 'ember') this.add(GLOW, p, V3(rand(-1, 1), rand(.6, 2.6), rand(-1, 1)), rand(2, 4), .1, .02, 0xff7a20, 1.3, { drag: .1 }); if (k === 'pollen') { if (Math.random() < .75) this.add(GLOW, p, V3(rand(-.4, .8), rand(-.2, .3), rand(-.4, .4)), 5, .055, .04, 0xfff2a8, .55, { drag: 0 }); else this.add(LEAF, p.add(V3(0, 4, 0)), V3(rand(.5, 2), rand(-1.4, -.6), rand(-.5, .5)), 5, .12, .12, 0x9ab83a, .9, { drag: 0, rv: 3 }); } if (k === 'dust') this.add(GLOW, p, V3(rand(2, 5), rand(-.2, .4), rand(-.5, .5)), 3, .06, .03, 0xffdca0, .4, { drag: 0 }); if (k === 'spore') this.add(GLOW, p, V3(rand(-.4, .4), rand(.1, .6), rand(-.4, .4)), 5, .13, .04, pick([0x40ffe0, 0xb070ff, 0xff70d0]), .8, { drag: 0 }); }
  }
  update(dt, cam) {
    this.ambient(dt, cam); const W = this.world, f = W.field, L = this.list; this.shake *= Math.exp(-dt * 3.4);
    let n = 0; const w = U.uWind.value;
    for (let i = 0; i < L.length; i++) { const p = L[i]; p.age += dt; if (p.age >= p.life) continue; if (p.age > 0) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.g0 * dt; if (p.t < 2) { p.vx += w.x * dt * 1.6; p.vz += w.z * dt * 1.6; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.rv * dt; if (p.hit && p.vy < 0 && f.at(p.x, p.y, p.z) > 0) { p.vy *= -.35; p.vx *= .5; p.vz *= .5; p.y += .1; } } L[n++] = p; } L.length = n;
    const e = cam.matrixWorldInverse.elements, keys = this.keys, ord = this.ord ||= []; ord.length = 0; for (let i = 0; i < n; i++) { const p = L[i]; if (p.age < 0) continue; keys[i] = e[2] * p.x + e[6] * p.y + e[10] * p.z; ord.push(i); } ord.sort((a, b) => keys[a] - keys[b]);
    const { iP, iC, iD, iV } = this.a; ord.forEach((q, i) => { const p = L[q], t = p.age / p.life, s = p.t < 2 ? p.s0 + (p.s1 - p.s0) * (1 - Math.pow(1 - t, 2.4)) : p.t === RING ? p.s0 + (p.s1 - p.s0) * (1 - Math.pow(1 - t, 3)) : p.s0 + (p.s1 - p.s0) * t, a = p.a * (p.t < 2 ? Math.min(1, p.age * 22) * (1 - t * t) : p.t === GLOW ? Math.min(1, p.age * 9 + (p.life < .5 ? 1 : 0)) * (1 - t) : 1 - t * t); iP.setXYZW(i, p.x, p.y, p.z, s); iC.setXYZW(i, p.r, p.g, p.b, a); iD.setXYZW(i, p.t, p.rot, t, p.seed); iV.setXYZW(i, p.vx, p.vy, p.vz, p.heat); });
    this.geo.instanceCount = ord.length; for (const k in this.a) { const A = this.a[k]; A.clearUpdateRanges(); A.addUpdateRange(0, ord.length * A.itemSize); A.needsUpdate = true; }
    for (const l of this.lights) { l.t += dt; l.intensity = l.t < 1.2 && l.I ? l.I * Math.exp(-l.t * 6.5) : 0; }
    this.deb = this.deb.filter(d => d.t < 5); this.deb.forEach((d, i) => { d.t += dt; if (!d.rest) { d.v.y -= 20 * dt; d.p.addScaledVector(d.v, dt); const h = f.at(d.p.x, d.p.y, d.p.z); if (h > -d.s * .5) { const N = f.normal(d.p.x, d.p.y, d.p.z), vn = d.v.dot(N); d.p.addScaledVector(N, h + d.s * .5); if (vn < 0) { d.v.addScaledVector(N, -vn * 1.35); d.v.multiplyScalar(.62); d.w.multiplyScalar(.6); } if (d.v.length() < .8) d.rest = 1; } d.q.multiply(new THREE.Quaternion(d.w.x * dt * .5, d.w.y * dt * .5, d.w.z * dt * .5, 1).normalize()); } const s = d.s * clamp((5 - d.t) * 1.5); this.debris.setMatrixAt(i, this.dm.compose(d.p, d.q, V3(s, s, s))); this.debris.setColorAt(i, d.c); }); this.debris.count = this.deb.length; this.debris.instanceMatrix.needsUpdate = true; this.debris.instanceColor.needsUpdate = true;
    this.beams = this.beams.filter(b => { b.t += dt; const k = 1 - b.t / b.life; b.m.material.uniforms.k.value = Math.max(0, k); b.m.scale.x = b.m.scale.z = b.w * (.4 + .6 * k); if (k > 0) return true; this.scene.remove(b.m); b.m.geometry.dispose(); b.m.material.dispose(); return false; });
  }
}
