// Shared uniforms, GLSL helpers and the materials that recreate the Blender facade shaders in WebGL.
import * as THREE from 'three';

export const U = {
  uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(3, 2.9, 2.6) },
  uSkyAmb: { value: new THREE.Color() }, uGndAmb: { value: new THREE.Color() },
  uNight: { value: 0 }, uTime: { value: 0 }, uPlayer: { value: new THREE.Vector3() },
  uMats: { value: null }, uPal: { value: null }, uSky: { value: null }, uSkyRows: { value: 0.52 },
  uCube: { value: null }, uCubeOn: { value: 0 }, uFar: { value: null }, uFarMat: { value: new THREE.Matrix4() }, uFarOn: { value: 0 },
  uLamp: { value: null }, uGold: { value: 0 }, uRain: { value: 0 }, uWet: { value: 0 }, uTop: { value: null }, uTopMat: { value: new THREE.Matrix4() }, uTopOn: { value: 0 }, uHeadP: { value: new THREE.Vector4() }, uHeadD: { value: new THREE.Vector3(1, 0, 0) }, uFogCol: { value: new THREE.Color() }, uFogA: { value: new THREE.Vector2(110, 2300) }, uNearR: { value: 55 }
};

export const COMMON = /* glsl */`
uniform float uGold,uRain,uWet,uTopOn; uniform highp sampler2D uTop; uniform mat4 uTopMat; uniform vec4 uHeadP; uniform vec3 uHeadD;
uniform float uNight,uTime,uFarOn,uSkyRows,uCubeOn; uniform vec3 uSun,uSunCol,uSkyAmb,uGndAmb,uFogCol,uPlayer; uniform vec2 uFogA;
uniform sampler2D uSky,uLamp; uniform highp sampler2D uFar; uniform mat4 uFarMat; uniform samplerCube uCube;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h31(vec3 q){q=fract(q*.1031);q+=dot(q,q.zyx+31.32);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float farShadow(vec3 w){
  if(uFarOn<.5)return 1.;
  vec3 p=(uFarMat*vec4(w,1.)).xyz; if(any(lessThan(p,vec3(.002)))||any(greaterThan(p,vec3(.998))))return 1.;
  vec2 t=1./vec2(textureSize(uFar,0)); float s=0.,b=p.z-.0009;
  s+=step(b,texture(uFar,p.xy+t*vec2(-.5,-.5)).r);s+=step(b,texture(uFar,p.xy+t*vec2(.9,-.4)).r);
  s+=step(b,texture(uFar,p.xy+t*vec2(-.4,.9)).r);s+=step(b,texture(uFar,p.xy+t*vec2(.6,.6)).r);
  return s*.25;
}
vec3 skyCol(vec3 d){
  float el=asin(clamp(d.y,-1.,1.));
  vec3 day=pow(textureLod(uSky,vec2(.5-atan(-d.z,d.x)/6.2831853,1.-clamp((.5-el/3.14159265)/uSkyRows,.001,.999)),0.).rgb,vec3(1.))*1.55;
  day=mix(day,uFogCol*1.02,smoothstep(.10,-.01,d.y)*.85);
  float up=max(d.y,0.),lum=dot(day,vec3(.3,.6,.1));
  vec3 gold=mix(vec3(1.25,.50,.20),vec3(.95,.46,.38),smoothstep(0.,.16,up));gold=mix(gold,vec3(.36,.40,.62),smoothstep(.10,.60,up));
  day=mix(day,gold*(.42+.62*smoothstep(.2,1.3,lum))+vec3(.30,.13,.09)*smoothstep(.7,1.4,lum),uGold);
  float s=max(dot(d,uSun),0.);day+=mix(vec3(1.,.93,.8),vec3(1.,.55,.22),uGold)*(pow(s,900.)*14.+pow(s,24.)*.12+pow(s,5.)*.35*uGold)*(1.-uRain);
  day=mix(day,mix(vec3(.50,.54,.58),vec3(.27,.30,.34),smoothstep(0.,.7,up))*(.75+.35*vn(d.xz/(up+.18)*1.4+uTime*.01)),uRain*.96);
  float t=max(d.y,0.);vec3 dusk=mix(vec3(.62,.30,.20),vec3(.17,.15,.30),smoothstep(0.,.2,t));dusk=mix(dusk,vec3(.022,.038,.13),smoothstep(.12,.75,t));
  dusk=mix(dusk,vec3(.10,.10,.13),uRain*.8);return mix(day,dusk*.55,uNight);
}
vec3 aerial(vec3 c,float d){return mix(c,uFogCol,.9*(1.-exp(-max(d-uFogA.x,0.)/uFogA.y)));}
vec3 lampLight(vec3 w){
  vec3 c=uNight*vec3(1.,.70,.40)*texture(uLamp,vec2(w.x,-w.z)/1400.+.5).r*exp(-max(w.y,0.)*.16);
  if(uHeadP.w>.01){vec3 q=w-uHeadP.xyz;float z=dot(q,uHeadD);if(z>0.&&z<60.){vec3 l=q-uHeadD*z;vec3 sd=normalize(cross(uHeadD,vec3(0.,1.,0.)));float a=(abs(dot(l,sd))-.7)/(z*.42+.5),b=l.y/(z*.13+.45);c+=vec3(1.,.95,.84)*uHeadP.w*exp(-max(a,0.)*max(a,0.)*3.-b*b)*smoothstep(0.,2.5,z)*1.5/(1.+z*z*.0045);}}
  return c;}
float openSky(vec3 w){if(uTopOn<.5)return 1.;vec3 p=(uTopMat*vec4(w,1.)).xyz;if(any(lessThan(p.xy,vec2(.002)))||any(greaterThan(p.xy,vec2(.998))))return 1.;return step(p.z-.004,texture(uTop,p.xy).r);}
`;

// AgX with a little more contrast and colour, close to the "medium high contrast" look of the Blender renders
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  /vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/,
  `vec3 CustomToneMapping(vec3 color){color=AgXToneMapping(color);color=pow(max(color,0.),vec3(1.22))*1.10;float l=dot(color,vec3(.2126,.7152,.0722));return clamp(mix(vec3(l),color,1.22),0.,1.);}`);

const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(
  /(directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]*;)/,
  `$1 directLight.color*=farShadow(vW+vNw*.35);`);

export function patch(mat, { vert = '', vertMain = '', frag = '', color = '', rough = '', metal = '', emissive = '', normal = '', key = '' } = {}) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;varying vec3 vNw;\n${vert}`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        { mat4 im=modelMatrix;
        #ifdef USE_INSTANCING
          im=modelMatrix*instanceMatrix;
        #endif
        #ifdef USE_SKINNING
          vW=(modelMatrix*vec4(transformed,1.)).xyz;vNw=normalize(mat3(modelMatrix)*objectNormal);
        #else
          vW=(im*vec4(transformed,1.)).xyz;vNw=normalize(mat3(im)*normal);
        #endif
        }\n${vertMain}`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;varying vec3 vNw;\n${COMMON}\n${frag}`)
      .replace('#include <lights_fragment_begin>', LIGHTS)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb=aerial(gl_FragColor.rgb,length(vW-cameraPosition));')
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${metal}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*lampLight(vW);\n${emissive}`);
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'bm' + key;
  return mat;
}

const TABLE_V = /* glsl */`
flat varying vec4 vM0,vM1,vM2;flat varying vec3 vPal;flat varying float vR;varying vec2 vU;uniform sampler2D uMats,uPal;`;
const SURF = /* glsl */`
 vec3 base=vM0.rgb;float ty=vM0.a,va=vM1.z;
 vec3 aN=abs(vNw);vec2 pl=aN.y>.6?vW.xz:(aN.x>aN.z?vW.zy:vW.xy);
 float px=length(fwidth(vW));
 if(ty<.5)base*=1.+va*(vn(pl*.9)+.6*vn(pl*3.1)*exp(-px*2.)-.8)*1.5;
 else if(ty<1.5){
   float row=floor(vU.y/vM2.y);vec2 q=vec2(vU.x/vM2.x+vM2.z*mod(row,2.),vU.y/vM2.y);vec2 c=floor(q),fr=fract(q);
   base*=1.+va*(h21(c+floor(vR*7.))*2.-1.);
   vec2 d=min(fr,1.-fr)*vM2.xy;float w=max(vM2.w,.004),aa=px*1.1;float j=1.-min(smoothstep(w-aa,w+aa,d.x),smoothstep(w-aa,w+aa,d.y));
   base*=mix(1.,.55,j*clamp(w*3.5/max(px,1e-4),0.,1.));
   base*=.90+.14*vn(vec2(vU.x*1.3,vU.y*.05));
 } else if(ty<2.5){base=vPal*(.80+.26*vn(vec2(pl.x*1.1,pl.y*.12)))*(.94+.1*vn(pl*4.));}
 else if(ty<3.5){vec2 fr=fract(vU*vec2(1.,.5));vec2 d=min(fr,1.-fr)*vec2(1.,2.);base=mix(vec3(.42),base,smoothstep(.02,.05,min(d.x,d.y)));}
 else if(ty<4.5){float n=vn3(vW*5.)*.6+vn3(vW*13.)*.4;base=mix(base*.25,base*1.9,smoothstep(.25,.8,n));}
 if(aN.y<.6)base*=mix(.62,1.,smoothstep(-.2,3.2,vW.y));
 diffuseColor.rgb=base;`;
const SET = {
  frag: `flat varying vec4 vM0,vM1,vM2;flat varying vec3 vPal;flat varying float vR;varying vec2 vU;`,
  color: SURF, rough: 'roughnessFactor=vM1.x;', metal: 'metalnessFactor=vM1.y;',
  emissive: ' if(vM0.a>4.5&&vM0.a<5.5)totalEmissiveRadiance+=vM0.rgb*mix(vM1.z,vM1.w,uNight)*.12;'
};
const fetchM = i => `int mi=int(${i}+.5);vM0=texelFetch(uMats,ivec2(mi,0),0);vM1=texelFetch(uMats,ivec2(mi,1),0);vM2=texelFetch(uMats,ivec2(mi,2),0);`;
export const cladding = () => patch(new THREE.MeshStandardMaterial({ envMapIntensity: 1 }), {
  ...SET, key: 'clad', vert: 'attribute vec4 aMeta;attribute vec2 aUv;' + TABLE_V,
  vertMain: fetchM('aMeta.x') + 'vPal=texelFetch(uPal,ivec2(int(aMeta.z+.5),0),0).rgb;vR=aMeta.y/255.;vU=aUv*.01;'
});
export const solid = () => patch(new THREE.MeshStandardMaterial({ envMapIntensity: 1 }), {
  ...SET, key: 'solid', vert: 'attribute float aMat;' + TABLE_V, vertMain: fetchM('aMat') + 'vPal=vec3(1.);vR=.5;vU=vec2(0.);'
});

export function ground(maps, { scale = 4, tint = [1, 1, 1], sat = 1, second = null, rough = .95, wetness = 1, key }) {
  const m = new THREE.MeshStandardMaterial({ roughness: rough });
  const u = { tA: { value: maps.a }, tN: { value: maps.n || null }, tB: { value: maps.b || null } };
  patch(m, {
    key: 'g' + key,
    frag: `#define PUD ${wetness.toFixed(2)}\nuniform sampler2D tA,tN,tB;vec3 gN;`,
    color: `
      vec2 g=vW.xz/${scale.toFixed(2)};vec3 a=texture(tA,g).rgb,a2=texture(tA,mat2(.76,-.65,.65,.76)*g*.37).rgb;
      a=mix(a,a2,smoothstep(.35,.65,vn(vW.xz*.05)));
      ${maps.b ? `a=mix(a,texture(tB,vW.xz/${(second || 9).toFixed(1)}).rgb,smoothstep(.55,.72,vn(vW.xz*.045)*.7+vn(vW.xz*.2)*.3));` : ''}
      float gl=dot(a,vec3(.3,.6,.1));a=mix(vec3(gl),a,${sat.toFixed(2)})*vec3(${tint.map(x => x.toFixed(3)).join(',')});
      a*=.80+.28*vn(vW.xz*.021)+.10*vn(vW.xz*.31);diffuseColor.rgb=a;float wet=0.,pud=0.;if(uWet>.01){wet=uWet*openSky(vW+vec3(0.,.3,0.));pud=wet*smoothstep(.62-.22*uWet,.74,vn(vW.xz*.16)*.65+vn(vW.xz*.7)*.35)*PUD;diffuseColor.rgb*=mix(1.,.50,wet*(.6+.4*PUD));}`,
    rough: 'roughnessFactor=mix(roughnessFactor,mix(.55,.06,pud),wet);',
    emissive: `if(wet>.01&&PUD>.1){vec3 v=normalize(vW-cameraPosition);float dd=length(vW-cameraPosition);vec2 rp=vec2(0.);if(uRain>.05&&dd<26.){vec2 gc=floor(vW.xz*2.6),gf=fract(vW.xz*2.6)-.5;float hh=h21(gc),tt=fract(uTime*1.3+hh*7.);float rr=length(gf-(vec2(hh,h11(hh*91.))-.5)*.4);rp=normalize(gf+.001)*sin((rr-tt*.45)*42.)*smoothstep(.10,0.,abs(rr-tt*.45))*(1.-tt)*uRain*.35;}
      vec3 nn=normalize(vec3((vn(vW.xz*3.)-.5)*.05*(1.-pud*.8)+rp.x,1.,(vn(vW.zx*3.1+7.)-.5)*.05*(1.-pud*.8)+rp.y));vec3 rr=reflect(v,nn);rr.y=abs(rr.y);
      float fr=.03+.97*pow(1.-max(dot(-v,nn),0.),4.2);vec3 e=uCubeOn>.5?textureLod(uCube,rr,mix(4.,1.2,pud)).rgb:skyCol(rr);
      totalEmissiveRadiance+=e*fr*mix(.32,.9,pud)*wet+lampLight(vW)*.10*wet;}`,
    normal: maps.n ? `{vec3 nt=texture(tN,vW.xz/${scale.toFixed(2)}).xyz*2.-1.;float k=exp(-length(vW-cameraPosition)*.03);normal=normalize(normal+(viewMatrix*vec4(nt.x,0.,-nt.y,0.)).xyz*.55*k);}` : ''
  });
  const o = m.onBeforeCompile; m.onBeforeCompile = s => { o(s); Object.assign(s.uniforms, u); };
  return m;
}

export function glass() {
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `attribute vec4 aMeta;attribute vec2 aUv;${TABLE_V}flat varying float vWide;varying vec3 vW;varying vec3 vN;
      void main(){${fetchM('aMeta.x')}vR=aMeta.y/255.;vWide=aMeta.w;vU=aUv*.01;vPal=vec3(0.);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normal;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `${COMMON}${SET.frag}flat varying float vWide;varying vec3 vW;varying vec3 vN;
      void main(){
        vec3 V=normalize(cameraPosition-vW);float d=length(cameraPosition-vW);vec3 N0=normalize(vN);if(!gl_FrontFacing)N0=-N0;
        vec2 pane=vWide>.5?vec2(floor(vU.x/1.6),0.):vec2(0.);float r=h21(vec2(vR*91.7,1.3)+pane);
        vec3 N=normalize(N0+(vec3(h11(r*77.),h11(r*131.),h11(r*211.))-.5)*.016);
        vec3 R=reflect(-V,N);float c=max(dot(N,V),0.);float F=vM1.z+(1.-vM1.z)*pow(1.-c,5.)*.9+.03;
        vec3 env=uCubeOn>.5?texture(uCube,R).rgb:skyCol(vec3(R.x,abs(R.y),R.z));
        vec3 inner=vec3(vM2.xyz)*(r>.9?2.3:mix(.55,1.05,r));float fz=fract(vW.y/4.1);inner*=.8+.5*fz;
        float sh=farShadow(vW+N0*.4);
        vec3 col=inner*(uSkyAmb*1.3+uSunCol*.12*sh)+env*vM0.rgb*F*mix(1.,.8,uNight);
        col+=uSunCol*vM0.rgb*F*pow(max(dot(R,uSun),0.),1500.)*18.*sh*(1.-uNight);
        vec3 cell=floor(vec3(vW.x/17.,vW.y/4.1,vW.z/17.));float w0=h31(cell+3.7);
        float on=step(.42,w0)*uNight;vec3 lit=mix(vec3(1.,.74,.42),vec3(1.,.88,.70),h31(cell+9.1));
        col+=lit*on*(w0*.34+.10)*(.75+.35*r)*(.45+.75*fz);
        if(vWide>.5){float g=fract(vU.x/1.6);g=min(g,1.-g)*1.6;float px=fwidth(vU.x);col=mix(col,vec3(.03),(1.-smoothstep(.03,.03+px,g))*clamp(.08/max(px,1e-4),0.,1.)*.8);}
        col*=mix(.75,1.,smoothstep(0.,2.5,vW.y));
        gl_FragColor=vec4(aerial(col,d),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

export function skyDome() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 24), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: true,
    vertexShader: `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`,
    fragmentShader: `${COMMON}varying vec3 vD;void main(){gl_FragColor=vec4(skyCol(normalize(vD)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }));
  m.frustumCulled = false; m.renderOrder = 10; m.matrixAutoUpdate = false; return m;
}
