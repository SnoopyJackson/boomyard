// HDR pipeline: MSAA scene -> SSAO + god rays -> fog composite -> soft particles -> bloom/DoF -> grade
import * as THREE from 'three';
import { U, GLSL, pass, blit, V3 } from './shared.js';
import { setFur, setDetail } from './sculpt.js';
export const QUALITY = {
  // Phones: cheap lighting, shadows every other frame, and resolution that follows the frame rate
  phone: { shadow: 2048, props: .55, grass: .22, msaa: 0, scale: 1, refl: 0, ao: 0, bloom: 5, lite: 1, fur: 5, vox: .052, tex: 512 },
  low: { shadow: 1024, props: .5, grass: .3, msaa: 0, scale: .75, refl: 0, ao: 0, bloom: 5 },
  medium: { shadow: 2048, props: .8, grass: .6, msaa: 2, scale: .9, refl: 0, ao: 1, bloom: 6 },
  high: { shadow: 4096, props: 1, grass: 1, msaa: 4, scale: 1, refl: .5, ao: 1, bloom: 6 },
  ultra: { shadow: 4096, props: 1.25, grass: 1.7, msaa: 4, scale: 1.35, refl: .75, ao: 1, bloom: 7 },
};
const POS = `uniform sampler2D tD;uniform mat4 iP;uniform vec2 nf;vec3 vp(vec2 uv){float d=texture2D(tD,uv).r;vec4 p=iP*vec4(vec3(uv,d)*2.-1.,1.);return p.xyz/p.w;}`;
export class Pipeline {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.info.autoReset = false; r.setPixelRatio(1);
    this.shocks = [V3(), V3(), V3()].map(() => new THREE.Vector4(0, 0, 9, 0)); this.shockW = []; this.flash = 0; this.sat = 1; this.dof = 0; this.focus = 30; this.fade = 1; this.hurt = 0;
    const T = () => ({ value: null }), v2 = () => ({ value: new THREE.Vector2() });
    this.mAO = pass(GLSL + POS + /* glsl */`uniform sampler2D tC;uniform mat4 P;uniform vec2 px;uniform vec3 sun;uniform float aoOn;
      void main(){float d=texture2D(tD,vUv).r;float ao=1.;float n0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if(d<1.&&aoOn>.5){vec3 p=vp(vUv);vec3 a=vp(vUv+vec2(px.x,0.))-p,a2=p-vp(vUv-vec2(px.x,0.));vec3 b=vp(vUv+vec2(0.,px.y))-p,b2=p-vp(vUv-vec2(0.,px.y));if(abs(a2.z)<abs(a.z))a=a2;if(abs(b2.z)<abs(b.z))b=b2;vec3 n=normalize(cross(a,b));
          float R=1.5,rr=clamp(R*P[1][1]*.5/-p.z,.004,.16);float o=0.;for(int i=0;i<14;i++){float t=(float(i)+n0)/14.;float an=float(i)*2.39996+n0*6.2831;vec2 of=vec2(cos(an)*px.y/px.x*1.,sin(an))*rr*t;of.x*=px.x/px.y;vec3 q=vp(vUv+of)-p;float l=length(q);o+=max(0.,dot(q,n)/l-.12)*smoothstep(R*1.6,R*.2,l);}ao=clamp(1.-o/14.*2.1,0.,1.);}
        float ray=0.;if(sun.z>0.){vec2 s=(sun.xy-vUv)/22.;vec2 u=vUv+s*n0;float w=1.;for(int i=0;i<22;i++){if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.)ray+=step(1.,texture2D(tD,u).r)*w*min(1.,dot(texture2D(tC,u).rgb,vec3(.3)));w*=.955;u+=s;}ray=ray/14.*sun.z*exp(-length((sun.xy-vUv)*vec2(px.y/px.x,1.))*1.7);}
        gl_FragColor=vec4(ao,ray,0.,1.);}`, { tD: T(), tC: T(), iP: { value: new THREE.Matrix4() }, P: { value: new THREE.Matrix4() }, px: v2(), nf: v2(), sun: { value: V3() }, aoOn: { value: 1 } });
    this.mBlur = pass(POS + `uniform sampler2D t;uniform vec2 dir;void main(){float z=vp(vUv).z;vec2 s=vec2(0.);float w=0.;for(int i=-3;i<=3;i++){vec2 u=vUv+dir*float(i);float k=exp(-float(i*i)*.16)*exp(-abs(vp(u).z-z)*1.6/(1.-z*.05));s+=texture2D(t,u).rg*k;w+=k;}gl_FragColor=vec4(s/w,0.,1.);}`, { t: T(), dir: v2(), tD: T(), iP: { value: new THREE.Matrix4() }, nf: v2() });
    this.mComp = pass(GLSL + POS + /* glsl */`uniform sampler2D tC,tA;uniform mat4 iV;uniform vec3 cam,fc,uSunDir,uSunCol;uniform vec3 fog;uniform float uTime;
      void main(){vec3 c=texture2D(tC,vUv).rgb;float d=texture2D(tD,vUv).r;vec2 a=texture2D(tA,vUv).rg;
        if(d<1.){vec3 p=vp(vUv);vec3 w=(iV*vec4(p,1.)).xyz;float L=length(p);vec3 V=(w-cam)/L;c*=mix(vec3(1.),mix(vec3(a.r),vec3(1.),c*.25),.9);
          float hd=exp(-max(w.y,0.)*fog.y);float dens=fog.x*(.55+1.5*hd*(.6+.8*vn3(w*.045+vec3(uTime*.12,0.,uTime*.05))));float f=1.-exp(-pow(max(0.,L-fog.z)*dens,1.25));float mu=max(dot(V,uSunDir),0.);
          vec3 fcol=fc+uSunCol*(.05*pow(mu,4.)+.09*pow(mu,24.));c=mix(c,fcol,clamp(f,0.,.97));}
        c+=uSunCol*a.g*.13;gl_FragColor=vec4(min(c,vec3(60.)),1.);}`, { tC: T(), tA: T(), tD: T(), iP: { value: new THREE.Matrix4() }, iV: { value: new THREE.Matrix4() }, nf: v2(), cam: { value: V3() }, fc: { value: new THREE.Color() }, fog: { value: V3() }, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uTime: U.uTime });
    this.mDown = pass(`uniform sampler2D t;uniform vec2 px;uniform float first;vec3 s(float x,float y){vec3 c=texture2D(t,vUv+px*vec2(x,y)).rgb;return first>.5?c/(1.+max(c.r,max(c.g,c.b))*.12):c;}
      void main(){vec3 c=s(0.,0.)*.125;c+=(s(-2.,2.)+s(2.,2.)+s(-2.,-2.)+s(2.,-2.))*.03125;c+=(s(0.,2.)+s(-2.,0.)+s(2.,0.)+s(0.,-2.))*.0625;c+=(s(-1.,1.)+s(1.,1.)+s(-1.,-1.)+s(1.,-1.))*.125;gl_FragColor=vec4(max(c,0.),1.);}`, { t: T(), px: v2(), first: { value: 0 } });
    this.mUp = pass(`uniform sampler2D t;uniform vec2 px;uniform float k;vec3 s(float x,float y){return texture2D(t,vUv+px*vec2(x,y)).rgb;}void main(){vec3 c=s(0.,0.)*4.+(s(-1.,0.)+s(1.,0.)+s(0.,1.)+s(0.,-1.))*2.+s(-1.,1.)+s(1.,1.)+s(-1.,-1.)+s(1.,-1.);gl_FragColor=vec4(c/16.*k,1.);}`, { t: T(), px: v2(), k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.mFinal = pass(GLSL + /* glsl */`uniform sampler2D tC,tB,tS,tD;uniform float uTime,flash,sat,dof,focus,fade,asp,hurt,wet;uniform vec2 nf;uniform vec3 grade;uniform vec4 sh[3];uniform float bn;
      vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081;v=a/b;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
      float lin(float d){return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}
      void main(){vec2 uv=vUv;for(int i=0;i<3;i++){vec2 d=(uv-sh[i].xy)*vec2(asp,1.);float l=length(d),r=sh[i].z;float w=smoothstep(.09,.0,abs(l-r))*sh[i].w;uv-=d/max(l,1e-3)*w*.035/vec2(asp,1.);}
        vec2 q=uv-.5;float ca=dot(q,q)*.0035+hurt*.006;vec3 c=vec3(texture2D(tC,uv+q*ca).r,texture2D(tC,uv).g,texture2D(tC,uv-q*ca).b);
        if(dof>0.){float z=lin(texture2D(tD,uv).r);float coc=clamp((abs(z-focus)-focus*.45)/focus*dof,0.,1.);c=mix(c,texture2D(tS,uv).rgb,coc);}
        c=mix(c,texture2D(tB,uv).rgb*bn,.11)+flash*vec3(1.,.85,.6);
        c*=grade*.98;float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sat);
        c=aces(c*1.5);c=mix(c,c*c*(3.-2.*c),.42);c=pow(c,vec3(1./2.2));
        float v=1.-dot(q*vec2(1.05,1.15),q*vec2(1.05,1.15))*.75;c*=v;c=mix(c,vec3(.8,.05,.02),hurt*dot(q,q)*1.3);c+=(h21(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.013;gl_FragColor=vec4(c*fade,1.);}`,
      { tC: T(), tB: T(), tS: T(), tD: T(), uTime: U.uTime, flash: { value: 0 }, sat: { value: 1 }, dof: { value: 0 }, focus: { value: 30 }, fade: { value: 1 }, asp: { value: 1 }, hurt: { value: 0 }, bn: { value: .17 }, wet: { value: 0 }, nf: v2(), grade: { value: V3(1, 1, 1) }, sh: { value: this.shocks } });
    this.white = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1); this.white.needsUpdate = true; this.auto = 1; this.vcam = new THREE.PerspectiveCamera(); this.setQuality('high');
  }
  setQuality(q) { this.q = QUALITY[q] || QUALITY.high; this.qn = q; this.r.shadowMap.autoUpdate = !this.q.lite; setFur(this.q.fur || 13); setDetail(this.q.vox || .036); this.calm(); this.resize(); }
  // Keep phones smooth: when frames run long, draw fewer pixels. If that does not help (low power mode caps at 30), go back to sharp.
  calm() { this.auto = 1; this.ts = []; this.bad = 0; this.first = 0; this.done = false; }
  pace(ms) {
    if (!this.q.lite || this.done || this.frame < 30) return; if (ms > 200) { this.ts.length = 0; return; } this.ts.push(ms); if (this.ts.length < 45) return; const m = this.ts.sort((a, b) => a - b)[22]; this.ts.length = 0;
    if (m < 19) { this.bad = 0; return; } if (++this.bad < 2) return; this.bad = 0; this.first ||= m; if (this.auto > .62) { this.auto = Math.max(.6, this.auto - .14); this.resize(); } else { this.done = true; if (m > this.first * .93) { this.auto = .85; this.resize(); } }
  }
  resize(w = innerWidth, h = innerHeight) {
    w = Math.max(320, w); h = Math.max(200, h); this.cw = w; this.ch = h; this.r.setSize(w, h, false); const s = this.q.lite ? Math.min(devicePixelRatio, 1.7, 1500 / Math.max(w, h)) * this.auto : Math.min(1.5, this.q.scale * Math.min(devicePixelRatio, 1.25)); w = Math.round(w * s); h = Math.round(h * s); this.w = w; this.h = h;
    this.all?.forEach(t => { t.depthTexture?.dispose(); t.dispose(); }); this.all = [];
    const RT = (W, H, o = {}) => { const t = new THREE.WebGLRenderTarget(Math.max(1, W), Math.max(1, H), { type: THREE.HalfFloatType, depthBuffer: false, ...o }); this.all.push(t); return t; };
    this.main = RT(w, h, { depthBuffer: true, samples: this.q.msaa }); this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.comp = RT(w, h); const a = w >> 1, b = h >> 1; this.ao = RT(a, b); this.ao2 = RT(a, b); this.mips = []; for (let i = 1; i <= this.q.bloom; i++) this.mips.push(RT(w >> i, h >> i)); this.soft = RT(w >> 2, h >> 2);
    this.refl = this.q.refl ? RT(w * this.q.refl | 0, h * this.q.refl | 0, { depthBuffer: true }) : null;
  }
  shock(p, s = 1) { this.shockW.push({ p: p.clone(), t: 0, s }); if (this.shockW.length > 3) this.shockW.shift(); }
  reflect(world, cam) {
    const w = world.water, u = w.material.uniforms, on = this.refl && !world.b.lava && cam.position.y > world.level + .3; u.rOn.value = on ? 1 : 0; if (!on) return;
    const v = this.vcam, L = world.level, d = cam.getWorldDirection(V3()), up = V3(0, 1, 0).applyQuaternion(cam.quaternion); v.position.set(cam.position.x, 2 * L - cam.position.y, cam.position.z); v.up.set(up.x, -up.y, up.z); v.lookAt(v.position.x + d.x, v.position.y - d.y, v.position.z + d.z); v.near = cam.near; v.far = cam.far; v.updateMatrixWorld(); v.projectionMatrix.copy(cam.projectionMatrix); v.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    u.rM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    const r = this.r; w.visible = false; r.clippingPlanes = [new THREE.Plane(V3(0, 1, 0), -L + .15)]; const sv = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; world.sky.position.copy(v.position); r.setRenderTarget(this.refl); r.clear(); r.render(world.scene, v); world.sky.position.copy(cam.position); r.shadowMap.autoUpdate = sv; r.clippingPlanes = []; w.visible = true; u.rT.value = this.refl.texture;
  }
  render(world, cam, fx, dt) {
    const r = this.r, b = world.b, D = this.main.depthTexture, set = (m, o) => { for (const k in o) { const u = m.uniforms[k]; u.value && u.value.copy && o[k] && !o[k].isTexture ? u.value.copy(o[k]) : u.value = o[k]; } return m; };
    r.info.reset(); if (this.cw !== innerWidth || this.ch !== innerHeight) if (innerWidth > 0 && innerHeight > 0 && (Math.max(320, innerWidth) !== this.cw || Math.max(200, innerHeight) !== this.ch)) this.resize();
    const asp = this.w / this.h; if (cam.aspect !== asp) { cam.aspect = asp; } cam.updateProjectionMatrix(); cam.updateMatrixWorld(); cam.layers.enable(1);
    this.frame = (this.frame || 0) + 1; if (this.q.lite) { r.shadowMap.needsUpdate = this.frame < 4 || this.frame % 2 === 0; } if (this.frame > 2) this.reflect(world, cam);
    r.setRenderTarget(this.main); r.clear(); r.render(world.scene, cam);
    const nf = new THREE.Vector2(cam.near, cam.far), px = new THREE.Vector2(1 / this.w, 1 / this.h);
    const sp = U.uSunDir.value.clone().multiplyScalar(500).add(cam.position).project(cam), face = cam.getWorldDirection(V3()).dot(U.uSunDir.value); const sun = V3(sp.x * .5 + .5, sp.y * .5 + .5, THREE.MathUtils.smoothstep(face, .15, .6));
    const cm = { tD: D, iP: cam.projectionMatrixInverse, nf };
    const lite = this.q.lite, dof = lite ? 0 : this.dof; if (!lite) { blit(r, set(this.mAO, { ...cm, tC: this.main.texture, P: cam.projectionMatrix, px, sun, aoOn: this.q.ao }), this.ao);
    blit(r, set(this.mBlur, { ...cm, t: this.ao.texture, dir: new THREE.Vector2(2 * px.x, 0) }), this.ao2); blit(r, set(this.mBlur, { t: this.ao2.texture, dir: new THREE.Vector2(0, 2 * px.y) }), this.ao); }
    blit(r, set(this.mComp, { ...cm, tC: this.main.texture, tA: lite ? this.white : this.ao.texture, iV: cam.matrixWorld, cam: cam.position, fc: new THREE.Color(b.fog.c), fog: V3(b.fog.d * (world.flat ? .8 : 1), b.fog.h, world.flat ? cam.position.z + 8 : 6) }), this.comp);
    fx.setDepth(D, nf, this.w, this.h); r.setRenderTarget(this.comp); r.render(fx.scene, cam);
    let src = this.comp; this.mips.forEach((m, i) => { blit(r, set(this.mDown, { t: src.texture, px: new THREE.Vector2(1 / src.width, 1 / src.height), first: i ? 0 : 1 }), m); src = m; if (i === 1) { } });
    if (dof > 0) blit(r, set(this.mDown, { t: this.mips[1].texture, px: new THREE.Vector2(1.3 / this.mips[1].width, 1.3 / this.mips[1].height), first: 0 }), this.soft);
    for (let i = this.mips.length - 1; i > 0; i--) blit(r, set(this.mUp, { t: this.mips[i].texture, px: new THREE.Vector2(1 / this.mips[i].width, 1 / this.mips[i].height), k: 1 }), this.mips[i - 1]);
    this.mFinal.uniforms.tB.value = this.mips[0].texture; for (let i = 0; i < 3; i++) { const s = this.shockW[i], o = this.shocks[i]; if (!s) { o.w = 0; continue; } s.t += dt; const p = s.p.clone().project(cam), dist = s.p.distanceTo(cam.position); o.set(p.x * .5 + .5, p.y * .5 + .5, s.t * 34 / dist, p.z < 1 ? s.s * Math.max(0, 1 - s.t * 1.9) : 0); }
    this.shockW = this.shockW.filter(s => s.t < .6); this.flash *= Math.exp(-dt * 9); this.hurt *= Math.exp(-dt * 3);
    const g = b.grade; this.mComp.uniforms.nf.value.copy(nf);
    set(this.mFinal, { tC: this.comp.texture, tS: this.soft.texture, tD: D, nf, asp, flash: this.flash, sat: 1.13 * this.sat, dof, focus: this.focus, fade: this.fade, hurt: this.hurt, bn: 1 / this.q.bloom, grade: V3(...g) }); this.mUp.uniforms.k.value = 1;
    blit(r, this.mFinal, null);
  }
}
