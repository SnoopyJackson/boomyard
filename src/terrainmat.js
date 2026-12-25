// GPU-baked tileable PBR textures + triplanar terrain shader
import * as THREE from 'three';
import { U, GLSL, pass, blit } from './shared.js';
export const T = { GRASS: 0, DIRT: 1, STRATA: 2, SAND: 3, SNOW: 4, LAVA: 5, LEAF: 6 };
// Each ground type is compiled on its own (TYPE), height first, then colour and normals read it back.
// One big shader for everything took Windows drivers 40 seconds to compile.
const BAKE = /* glsl */`
#define type float(TYPE)
uniform vec3 c0,c1,c2; uniform sampler2D tH;
float ph(vec2 i,float per){return h21(mod(i,per)+type*17.);}
vec2 ph2(vec2 i,float per){return h22(mod(i,per)+type*31.);}
float pn(vec2 p,float per){p*=per;vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(ph(i,per),ph(i+vec2(1,0),per),f.x),mix(ph(i+vec2(0,1),per),ph(i+vec2(1,1),per),f.x),f.y);}
float pf(vec2 p,float per){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*pn(p,per);per*=2.;a*=.52;}return s;}
vec3 vor(vec2 p,float per){p*=per;vec2 n=floor(p),f=fract(p);float a=9.,b=9.;float id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 o=ph2(n+g,per);float d=length(g+o-f);if(d<a){b=a;a=d;id=ph(n+g+3.,per);}else if(d<b)b=d;}return vec3(a,b,id);}
vec2 warp(vec2 p,float k,float per){return p+k*(vec2(pf(p,per),pf(p+.37,per))-.5);}
float H(vec2 p){
#if TYPE==0
 {vec3 v=vor(warp(p,.05,8.)*vec2(1.,1.),48.);vec3 w=vor(warp(p.yx,.06,8.),90.);return .35*pf(p,6.)+.4*(1.-v.x)*v.z+.3*(1.-w.x);}
#elif TYPE==1
 {vec3 v=vor(warp(p,.03,8.),14.);vec3 w=vor(p,40.);float st=smoothstep(.55,.2,v.x)*step(.45,v.z);return .55*pf(p,5.)+.4*st*(1.-v.x*.6)+.12*(1.-w.x);}
#elif TYPE==2
 {vec2 q=warp(p,.12,4.);vec3 v=vor(q,5.);vec3 w=vor(warp(p,.05,9.),17.);float cr=smoothstep(.0,.13,v.y-v.x),c2=smoothstep(0.,.12,w.y-w.x);float lay=abs(fract(q.y*9.+v.z*.6)-.5)*2.;return .2*cr*(.5+.5*v.z)+.07*c2+.5*pf(q,6.)+.22*smoothstep(.0,.6,lay);}
#elif TYPE==3
 {float r=sin((p.y*14.+pf(p,4.)*2.2)*6.28318);r=pow(.5+.5*r,1.4);return .32*r+.42*pf(p,5.)+.1*pn(p,220.);}
#elif TYPE==4
 {return .75*pf(p,3.)+.06*pn(p,150.)+.1*pow(pn(p,24.),3.);}
#elif TYPE==5
 {vec2 q=warp(p,.1,5.);vec3 v=vor(q,7.);vec3 w=vor(q,21.);float cr=smoothstep(0.,.2,v.y-v.x);return .5*cr*(.7+.3*v.z)+.12*smoothstep(0.,.15,w.y-w.x)*cr+.35*pf(p,9.)*cr;}
#else
 vec3 v=vor(warp(p,.05,7.),26.);vec3 w=vor(warp(p+.31,.05,7.),44.);return .4*(1.-v.x)*(.4+.6*v.z)+.25*(1.-w.x)*w.z+.3*pf(p,6.);
#endif
}
void main(){
#if PASS==0
 gl_FragColor=vec4(H(vUv),0.,0.,1.);
#else
 float h=texture2D(tH,vUv).r;
#if PASS==1
  float t=smoothstep(.18,.78,h+(pf(vUv+.5,3.)-.5)*.5);
  vec3 c=t<.5?mix(c0,c1,t*2.):mix(c1,c2,t*2.-1.);
#if TYPE==6||TYPE==0
  {vec3 v=vor(warp(vUv,.05,7.),26.);c*=.78+.44*v.z;}
#else
  c*=.88+.24*pn(vUv,64.);
#endif
  gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),clamp(h,0.,1.));
#else
  float e=1./SIZE;float s=type>2.5&&type<4.5?10.:15.;
  float dx=texture2D(tH,vUv-vec2(e,0)).r-texture2D(tH,vUv+vec2(e,0)).r,dy=texture2D(tH,vUv-vec2(0,e)).r-texture2D(tH,vUv+vec2(0,e)).r;
  vec3 n=normalize(vec3(dx*s,dy*s,1.));
  float rough=type<.5?.9:type<1.5?.93-.2*h:type<2.5?.86-.25*h:type<3.5?.9:type<4.5?.55+.2*pn(vUv,120.):type<5.5?.7:.8;
  float em=type>4.5&&type<5.5?smoothstep(.2,.04,h):0.;
  gl_FragColor=vec4(n.xy*.5+.5,rough,em);
#endif
#endif
}`;
export function bakeLayer(r, l, size = 1024) {
  const u = { c0: { value: new THREE.Color(l.c[0]) }, c1: { value: new THREE.Color(l.c[1]) }, c2: { value: new THREE.Color(l.c[2]) }, tH: { value: null } }, out = [];
  const run = (n, rt) => { const m = pass(`#define TYPE ${l.type}\n#define PASS ${n}\n#define SIZE ${size}.\n` + GLSL + BAKE, u); blit(r, m, rt); m.dispose(); };
  const H = new THREE.WebGLRenderTarget(size, size, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, type: r.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }); run(0, H); u.tH.value = H.texture;
  for (let i = 0; i < 2; i++) {
    const rt = new THREE.WebGLRenderTarget(size, size, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8, depthBuffer: false });
    run(i + 1, rt); out.push(rt);
  }
  r.setRenderTarget(null); H.dispose(); return out;
}
export function terrainMaterial(r, b, flat, q = {}) {
  const rts = [b.top, b.side, b.under].map(l => bakeLayer(r, l, q.tex)), uni = {};
  rts.forEach((q, i) => { uni['tA' + i] = { value: q[0].texture }; uni['tB' + i] = { value: q[1].texture }; });
  uni.uScale = { value: new THREE.Vector3(b.top.s || .16, b.side.s || .09, b.under.s || .14) };
  uni.uBeach = { value: new THREE.Color(b.beach) }; uni.uGlow = { value: new THREE.Color(b.glow || 0) }; uni.uBand = { value: b.band ?? .35 };
  const ships = b.gen.ships ? 4 : 0; uni.uShip = { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, -99)) }; uni.uSoft = { value: b.sky.tiles ? 1 : 0 };
  uni.uTopMin = { value: b.topMin ?? .62 }; uni.uWet = { value: b.lava ? 0 : 1 };
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 1 });
  m.userData.ships = uni.uShip.value; m.customProgramCacheKey = () => 'terrain' + !!q.lite + ships;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni, U);
    s.vertexShader = 'attribute vec3 aux;varying vec3 vW,vN,vAux;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vN=normal;vAux=aux;');
    s.fragmentShader = `varying vec3 vW,vN,vAux;uniform sampler2D tA0,tB0,tA1,tB1,tA2,tB2;uniform vec3 uScale,uBeach,uGlow,uSunDir;uniform float uBand,uTopMin,uTime,uCloud,uWet,uSoft;uniform vec4 uShip[4];\n` + GLSL + /* glsl */`
      vec3 tN;float tR,tAO;vec3 tE;
      void tri(sampler2D A,sampler2D B,vec3 p,vec3 w,vec3 n,out vec4 a,out vec4 b,out vec3 nn){
        vec4 ax=texture2D(A,p.zy),ay=texture2D(A,p.xz),az=texture2D(A,p.xy);a=ax*w.x+ay*w.y+az*w.z;a.rgb*=a.rgb;
        vec4 bx=texture2D(B,p.zy),by=texture2D(B,p.xz),bz=texture2D(B,p.xy);b=bx*w.x+by*w.y+bz*w.z;
        vec2 x=bx.xy*2.-1.,y=by.xy*2.-1.,z=bz.xy*2.-1.;
        nn=n+vec3(0.,x.y,x.x)*w.x+vec3(y.x,0.,y.y)*w.y+vec3(z.x,z.y,0.)*w.z;}
    ` + s.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`
      { vec3 n=normalize(vN);vec3 w=pow(abs(n),vec3(5.));w/=w.x+w.y+w.z;
        float mac=fbm(vW.xz*.045+vW.y*.03),mac2=vn3(vW*.35);
        vec4 a0,b0,a1,b1,a2,b2;vec3 n0,n1,n2;
        tri(tA1,tB1,vW*uScale.y,w,n,a1,b1,n1);
        ${q.lite ? '' : '{ vec4 q,qb;vec3 qn;tri(tA1,tB1,vW*uScale.y*.31+.4,w,n,q,qb,qn);a1.rgb=mix(a1.rgb,q.rgb,.4);n1=mix(n1,qn,.35); }'}
        tri(tA2,tB2,vW*uScale.z,w,n,a2,b2,n2);
        vec2 tu=vW.xz*uScale.x;a0=texture2D(tA0,tu);a0.rgb*=a0.rgb;b0=texture2D(tB0,tu);vec2 tu2=mat2(.8,.6,-.6,.8)*tu*.37;vec4 a02=texture2D(tA0,tu2);a0.rgb=mix(a0.rgb,a02.rgb*a02.rgb,.45);
        vec2 t0=b0.xy*2.-1.+(texture2D(tB0,tu2).xy*2.-1.)*.7;n0=n+vec3(t0.x,0.,t0.y);
        float band=sin(vW.y*1.5+mac*7.+vn(vW.xz*.2)*1.5)*.5+.5;a1.rgb*=mix(1.,.55+.8*band,uBand)*(.75+.5*mac2);
        float cover=1.-smoothstep(.0,.5,vAux.z+(mac2-.5)*.5);
        float k=smoothstep(uTopMin-.16,uTopMin+.16,n.y+(a0.a-a1.a)*.35+(mac-.5)*.3);
        k=max(k,smoothstep(.55,.8,cover*.62+(a0.a)*.5)*step(-.25,n.y));
        k*=mix(1.,cover,.6);
        a0.rgb*=.72+.62*mac;
        vec3 col=mix(a1.rgb,a0.rgb,k);tN=mix(n1,n0,k);tR=mix(b1.z,b0.z,k);float em=b1.w*(1.-k);
        float sh=(1.-smoothstep(1.1,2.6,vW.y+(mac2-.5)*2.))*(1.-smoothstep(.9,1.,vAux.x));col=mix(col,uBeach*(.65+.7*a2.a),sh*uWet);tN=mix(tN,n2,sh*uWet*.6);
        float wd=0.;
        ${ships ? `for(int i=0;i<4;i++){vec4 S=uShip[i];if(S.w<-50.)continue;vec2 l=vW.xz-S.xy;if(S.z>.5)l=l.yx;if(abs(l.x)<16.5&&abs(l.y)<7.5){wd=1.;float yy=vW.y-S.w;float dk=step(.6,n.y);vec2 p=mix(vec2(l.x,yy),l,dk);float r=p.y*1.7,id=floor(r),x=p.x*.22+h11(id)*3.;float g=min(smoothstep(0.,.09,fract(r))*smoothstep(1.,.91,fract(r)),smoothstep(0.,.012,min(fract(x),1.-fract(x))));
          vec3 c=mix(vec3(.17,.075,.028),vec3(.36,.18,.07),h21(vec2(id,floor(x))+.5));c*=.72+.5*vn(vec2(p.x*1.2,r*9.));if(dk<.5&&yy>2.6&&yy<3.4)c=vec3(.62,.36,.05);if(dk<.5&&yy<.4)c*=vec3(.55,.62,.6);col=c*(.25+.75*g)*(.8+.4*a1.a);tN=normalize(n+vec3(0.,(1.-g)*.3,0.));tR=.62;em=0.;}}` : ''}
        float dg=smoothstep(.25,.6,vAux.x+(a2.a-.4)*.5);${ships ? 'if(wd>.5){col=mix(col,vec3(.42,.25,.12)*(.4+1.1*vn3(vW*vec3(1.,7.,1.)*1.6)),dg);dg=0.;}' : ''}col=mix(col,a2.rgb*(.8+.4*mac2),dg);tN=mix(tN,n2,dg);tR=mix(tR,b2.z,dg);
        float sc=smoothstep(.75,1.,vAux.x+(mac2-.5)*.35);col*=mix(1.,.38,sc);
        em=max(em*(1.-dg*.4),0.);
        float wet=(1.-smoothstep(.1,.9,vW.y))*uWet;col*=mix(1.,.5,wet);tR=mix(tR,.22,wet*.8);
        tE=uGlow*em*(1.6+.9*sin(uTime*1.3+mac*20.));tN=normalize(tN);
        tAO=vAux.y*mix(.55,1.,smoothstep(.1,.55,mix(a1.a,a0.a,k)));
        diffuseColor.rgb=col; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(tR,.05,1.);')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(tN,0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=tE;')
      .replace('#include <aomap_fragment>', /* glsl */`reflectedLight.indirectDiffuse*=tAO;reflectedLight.indirectSpecular*=tAO*tAO;
        { float cs=mix(1.,smoothstep(.36,.56,fbm(vW.xz*.013+uTime*.012)),uCloud*.6);reflectedLight.directDiffuse*=cs;reflectedLight.directSpecular*=cs; }`);
  };
  m.userData.dispose = () => { rts.flat().forEach(t => t.dispose()); m.dispose(); };
  return m;
}
