import * as THREE from 'three';
import { U, GLSL } from './shared.js';
export function makeSky(b) {
  const s = b.sky, c = h => ({ value: new THREE.Color(h) });
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: { uSunDir: U.uSunDir, uTime: U.uTime, zen: c(s.zen), hor: c(s.hor), sun: c(s.sun), cl: c(s.cloudCol || 0xffffff), cd: c(s.cloudDark || 0x8899bb), amt: { value: s.cloud ?? .5 }, stars: { value: s.stars || 0 }, aur: { value: s.aurora || 0 }, sunI: { value: s.sunI ?? 1 }, gain: { value: s.gain ?? 1.2 } },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*mat3(modelMatrix)*position,1.);gl_Position=p.xyww;}',
    fragmentShader: GLSL + /* glsl */`varying vec3 d;uniform vec3 uSunDir,zen,hor,sun,cl,cd;uniform float uTime,amt,stars,aur,sunI,gain;
    void main(){vec3 v=normalize(d);float y=max(v.y,0.);float mu=max(dot(v,uSunDir),0.);
      vec3 c=mix(hor,zen,pow(y,.48));c=mix(c,sun,.55*pow(mu,5.)*(1.-y)*sunI);
      c+=sun*sunI*(pow(mu,900.)*22.+pow(mu,60.)*.55+pow(mu,9.)*.16);
      if(stars>0.){vec3 q=v*170.;vec3 i=floor(q);float h=h31(i);vec3 f=fract(q)-.5;c+=stars*step(.988,h)*smoothstep(.32,.0,length(f))*(1.5+sin(uTime*2.+h*900.))*smoothstep(0.,.25,v.y);}
      if(aur>0.&&v.y>.02){vec2 p=v.xz/(v.y+.25);float a=0.;for(int k=0;k<14;k++){float fk=float(k);vec2 q=p*(1.+fk*.045);float w=abs(fbm(q*1.1+vec2(uTime*.02,0.))-.5+.12*sin(q.x*1.5+uTime*.05));a+=smoothstep(.055,0.,w)*(1.-fk/14.);}
        c+=aur*a*.11*mix(vec3(.1,1.,.5),vec3(.5,.2,1.),clamp(v.y*1.5,0.,1.))*smoothstep(.02,.3,v.y);}
      if(v.y>.0&&amt>0.){vec2 p=v.xz/(v.y+.12)*1.15+uTime*vec2(.004,.002);float n=fbm(p*1.3+fbm(p*2.3)*.55);float e=1.-amt*.62;float dn=smoothstep(e-.12,e+.22,n+.14);
        vec2 sd=normalize(uSunDir.xz+1e-4)*.14;float n2=fbm((p+sd)*1.3+fbm((p+sd)*2.3)*.55);float li=clamp(.55+(n-n2)*3.4,0.,1.);
        vec3 cc=mix(cd,cl,li)+sun*sunI*pow(mu,6.)*(.35+(1.-dn)*.9);c=mix(c,cc,dn*smoothstep(.0,.16,v.y)*.94);}
      c=mix(c,hor*.55,smoothstep(0.,-.4,v.y));
      gl_FragColor=vec4(c*gain,1.);}`
  });
  const me = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); me.frustumCulled = false; me.renderOrder = -10; return me;
}
export function makeWater(b, heightTex, box) {
  const w = b.water, c = h => ({ value: new THREE.Color(h) });
  // Polar grid: dense near the play area, coarse at the horizon
  const pos = [], idx = [], A = 128, R = 90;
  for (let i = 0; i <= R; i++) for (let j = 0; j < A; j++) { const r = 1500 * Math.pow(i / R, 2.6) + i * .6, a = j / A * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  for (let i = 0; i < R; i++) for (let j = 0; j < A; j++) { const a = i * A + j, q = i * A + (j + 1) % A; idx.push(a, q, a + A, q, q + A, a + A); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: true, toneMapped: false,
    uniforms: { uTime: U.uTime, uSunDir: U.uSunDir, uSunCol: U.uSunCol, sh: c(w.shallow), dp: c(w.deep), fo: c(w.foam || 0xffffff), hor: c(b.sky.hor), zen: c(b.sky.zen), gain: { value: b.sky.gain ?? 1.2 }, lava: { value: b.lava ? 1 : 0 }, hT: { value: heightTex }, box: { value: box }, rT: { value: null }, rM: { value: new THREE.Matrix4() }, rOn: { value: 0 }, lvl: { value: 0 } },
    vertexShader: `uniform float uTime,lvl;varying vec3 vW;uniform mat4 rM;varying vec4 vR;
      void main(){vec3 p=position;float k=exp(-length(p.xz)*.006);p.y+=k*(.13*sin(p.x*.35+uTime*1.1)+.1*sin(p.z*.42+uTime*.9+p.x*.1)+.06*sin((p.x+p.z)*.8-uTime*1.7));vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;vR=rM*w;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: GLSL + /* glsl */`uniform float uTime,gain,lava,rOn,lvl;uniform vec3 uSunDir,uSunCol,sh,dp,fo,hor,zen;uniform sampler2D hT,rT;uniform vec4 box;varying vec3 vW;varying vec4 vR;
      float wv(vec2 p){float t=uTime;return fbm(p*.33+vec2(t*.11,t*.06))*1.+fbm(p*.9-vec2(t*.13,-t*.17))*.42;}
      void main(){vec3 V=normalize(cameraPosition-vW);float dist=length(cameraPosition-vW);float fade=exp(-dist*.004);
        vec2 e=vec2(.18+dist*.003,0.);float h=wv(vW.xz);vec3 N=normalize(vec3((h-wv(vW.xz+e.xy))/e.x*.42*fade,1.,(h-wv(vW.xz+e.yx))/e.x*.42*fade));
        vec2 uv=(vW.xz-box.xy)/box.zw;float dep=8.;if(uv.x>0.&&uv.y>0.&&uv.x<1.&&uv.y<1.)dep=clamp(vW.y-texture2D(hT,uv).r,0.,8.);
        if(lava>.5){vec2 q=vW.xz*.12+vec2(uTime*.02,0.);float f=fbm(q+fbm(q*1.7+uTime*.015)*1.6);float cr=smoothstep(.42,.62,f+.12*(fbm(vW.xz*.8)-.5));
          vec3 hot=mix(vec3(3.2,.5,.04),vec3(6.,2.6,.35),smoothstep(.4,.15,f));vec3 c=mix(hot,vec3(.035,.02,.02)+uSunCol*.01*max(N.y,0.),cr*.94);c+=vec3(3.5,.9,.1)*smoothstep(1.4,.0,dep)*(.6+.4*sin(uTime*2.+vW.x));gl_FragColor=vec4(c,1.);return;}
        float F=.02+.98*pow(1.-max(dot(N,V),0.),5.);vec3 R=reflect(-V,N);R.y=abs(R.y);
        vec3 rf=mix(hor,zen,pow(R.y,.48))*gain;
        if(rOn>.5){vec2 ru=vR.xy/vR.w+N.xz*.06;rf=mix(rf,texture2D(rT,ru).rgb,.92);}
        float a=1.-exp(-dep*.55);vec3 col=mix(sh,dp,1.-exp(-dep*.38));float sss=pow(max(dot(-V,uSunDir)*.5+.5,0.),3.)*max(h-.5,0.);
        col=col*(.35+.65*max(uSunDir.y,.15))*(uSunCol*.16+.25)+sh*sss*.8;
        col=mix(col,rf,F);vec3 Hh=normalize(V+uSunDir);float sp=pow(max(dot(N,Hh),0.),420.)*9.+pow(max(dot(N,Hh),0.),60.)*.18;col+=uSunCol*sp;
        float fn=fbm(vW.xz*1.7+uTime*.12);float edge=smoothstep(1.1,.0,dep+(fn-.5)*1.3);float ring=smoothstep(.62,1.,sin(dep*5.5-uTime*1.6+fn*5.))*smoothstep(1.9,.3,dep)*.6;
        float foam=clamp(edge*.95+ring*step(.42,fn),0.,1.);col=mix(col,fo*(uSunCol*.24+.12),foam);
        gl_FragColor=vec4(col,clamp(max(max(a,F),foam)+.12,0.,1.));}`
  });
  const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 5; return me;
}
