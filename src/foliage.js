// Trees (leaf-card models nearby, billboards further out), hedges and grass around the walker.
import * as THREE from 'three';
import { U, COMMON, solid } from './shaders.js';
import { undelta } from './world.js';

const LIT = /* glsl */`
vec3 leafLight(vec3 alb,vec3 n,vec3 w,vec3 V,float ao){
  float sh=farShadow(w+uSun*1.2+n*.5);float nl=dot(n,uSun);
  vec3 amb=mix(uGndAmb,uSkyAmb,n.y*.5+.5)*ao;
  vec3 dir=uSunCol*(max(nl*.75+.25,0.)*.85+pow(max(dot(-V,uSun),0.),3.)*.55)*mix(.12,1.,sh)*mix(.55,1.,ao);
  return alb*(amb+dir*.3183+lampLight(w)*.8);
}`;
const OUTC = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`;
export function solidGeo(head, m, colors) {
  const n = m.n, p = head.get(m.p), nr = head.get(m.nr), mt = head.get(m.m), P = new Float32Array(n * 3), N = new Int8Array(n * 4), A = new Float32Array(n), C = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { P[i * 3] = p[i * 3] / 500; P[i * 3 + 1] = p[i * 3 + 2] / 500; P[i * 3 + 2] = -p[i * 3 + 1] / 500; N[i * 4] = nr[i * 3]; N[i * 4 + 1] = nr[i * 3 + 2]; N[i * 4 + 2] = -nr[i * 3 + 1]; A[i] = mt[i]; C.set(colors[mt[i]].col, i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(A, 1)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeBoundingSphere(); return g;
}
export class Foliage {
  constructor(scene, core, props, tex, hi) {
    this.scene = scene; this.hi = hi; const H = core.trees, n = this.n = H.n, xy = undelta0(core.get(H.xy), n); this.x = xy.x; this.y = xy.y; this.v = core.get(H.v); this.s = core.get(H.s); this.r = core.get(H.r); this.nin = core.near_trees; this.types = props.trees;
    this.wood = solid(); this.leaf = this.leafMaterial(tex.twigs);
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex.twigs, alphaTest: .45, side: THREE.DoubleSide });
    this.cap = hi ? 90 : 34; this.parts = this.types.map(t => {
      const w = solidGeo(props, t, core.mats); const mk = (g, m) => { const i = new THREE.InstancedMesh(g, m, this.cap); i.count = 0; i.frustumCulled = false; i.castShadow = true; i.receiveShadow = m === this.wood; scene.add(i); return i; };
      const o = { t, wood: mk(w, this.wood), wg: w }; if (t.leaf) { o.lg = this.leafGeo(props, t.leaf); o.leaf = mk(o.lg, this.leaf); o.leaf.customDepthMaterial = depth; } return o;
    });
    // bucket trees in 40 m cells for quick neighbourhood queries
    this.grid = new Map(); for (let i = 0; i < this.nin; i++) { const k = Math.floor(this.x[i] / 40) + ',' + Math.floor(this.y[i] / 40); (this.grid.get(k) || this.grid.set(k, []).get(k)).push(i); }
    this.last = [1e9, 1e9]; this.shrubs(core, tex.twigs);
  }
  leafGeo(props, l) {
    const n = l.n, p = props.get(l.p), nr = props.get(l.nr), uv = props.get(l.uv), P = new Float32Array(n * 3), N = new Int8Array(n * 4), T = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { P[i * 3] = p[i * 3] / 500; P[i * 3 + 1] = p[i * 3 + 2] / 500; P[i * 3 + 2] = -p[i * 3 + 1] / 500; N[i * 4] = nr[i * 3]; N[i * 4 + 1] = nr[i * 3 + 2]; N[i * 4 + 2] = -nr[i * 3 + 1]; T[i * 2] = Math.min(.998, Math.max(.002, uv[i * 2] / 255)); T[i * 2 + 1] = uv[i * 2 + 1] / 255; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.computeBoundingSphere(); return g;
  }
  leafMaterial(map) {
    return new THREE.ShaderMaterial({
      uniforms: { ...U, map: { value: map }, uAlb: { value: 0 } }, side: THREE.DoubleSide,
      vertexShader: `uniform float uTime;varying vec2 vT;varying vec3 vN,vW;varying float vH;
        void main(){vT=uv;vec3 p=position;mat4 im=modelMatrix;
        #ifdef USE_INSTANCING
          im=modelMatrix*instanceMatrix;
        #endif
        vec4 w=im*vec4(p,1.);float a=smoothstep(2.,9.,p.y);w.xz+=a*.07*vec2(sin(uTime*1.3+w.x*.35+p.y),cos(uTime*1.1+w.z*.4+p.x*2.))+uv.y*.03*sin(uTime*3.1+w.x*3.+w.z*2.);
        vW=w.xyz;vN=normalize(mat3(im)*normal);vH=h(im[3].xz);gl_Position=projectionMatrix*viewMatrix*w;}`.replace('void main', 'float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}\nvoid main'),
      fragmentShader: `${COMMON}${LIT}uniform sampler2D map;uniform float uAlb;varying vec2 vT;varying vec3 vN,vW;varying float vH;
        void main(){vec4 t=texture(map,vT);if(t.a<.42)discard;vec3 alb=t.rgb*mix(vec3(.34,.58,.36),vec3(.50,.63,.36),vH);
        if(uAlb>.5){gl_FragColor=vec4(sqrt(alb*(.62+.38*vN.y)),1.);return;}float nr=length(cameraPosition-vW);if(nr<7.&&h21(floor(gl_FragCoord.xy))>smoothstep(2.,7.,nr))discard;
        vec3 V=normalize(cameraPosition-vW);vec3 n=normalize(vN);float d=length(cameraPosition-vW);
        gl_FragColor=vec4(aerial(leafLight(alb,n,vW,V,.55+.45*clamp(n.y*.6+.6,0.,1.)),d),1.);${OUTC}}`
    });
  }
  // draw every species once into an atlas; distant trees are camera-facing quads that sample it
  bake(renderer) {
    const S = this.hi ? 512 : 256, k = this.types.length, rt = new THREE.WebGLRenderTarget(S * k, S, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.NoColorSpace }); rt.texture.anisotropy = 4;
    const cam = new THREE.OrthographicCamera(-1, 1, 1, 0, .1, 60), sc = new THREE.Scene(), wm = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); wm.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor=vec4(sqrt(outgoingLight),1.);'); };
    const old = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha(), ac = renderer.autoClear; renderer.setRenderTarget(rt); renderer.setClearColor(0x223311, 0); renderer.clear(); renderer.autoClear = false; this.leaf.uniforms.uAlb.value = 1; this.size = [];
    this.parts.forEach((p, i) => { const h = p.t.top * 1.02, w = Math.max(p.t.r * 2.04, h * .2); this.size.push(new THREE.Vector2(w, h)); cam.left = -w / 2; cam.right = w / 2; cam.top = h; cam.bottom = 0; cam.position.set(0, 0, 30); cam.updateProjectionMatrix(); sc.clear(); sc.add(new THREE.Mesh(p.wg, wm)); if (p.lg) sc.add(new THREE.Mesh(p.lg, this.leaf)); rt.viewport.set(S * i, 0, S, S); rt.scissor.set(S * i, 0, S, S); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(sc, cam); });
    this.leaf.uniforms.uAlb.value = 0; renderer.setRenderTarget(null); renderer.setClearColor(old, oa); renderer.autoClear = ac; this.atlas = rt; this.billboards(k);
  }
  billboards(k) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(this.n * 4), b = new Float32Array(this.n * 2); for (let i = 0; i < this.n; i++) { a.set([this.x[i], -this.y[i], this.s[i] / 100, this.v[i]], i * 4); b[i * 2] = this.r[i] / 255; b[i * 2 + 1] = i < this.nin ? 0 : 1; }
    g.setAttribute('aT', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aR', new THREE.InstancedBufferAttribute(b, 2)); g.instanceCount = this.n;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, map: { value: this.atlas.texture }, uSz: { value: this.size } }, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aT;attribute vec2 aR;uniform vec2 uSz[${k}];uniform vec3 uPlayer;uniform float uNearR;varying vec2 vT;varying vec3 vN,vW;varying float vH;
        void main(){vec2 d=cameraPosition.xz-aT.xy;float l=length(d),lp=length(uPlayer.xz-aT.xy);d/=max(l,.001);int ty=int(aT.w+.5);vec2 s=uSz[ty]*aT.z;vec3 rt=vec3(d.y,0.,-d.x);float fl=aR.x>.5?1.:-1.;
        vec3 p=vec3(aT.x,.05,aT.y)+rt*position.x*s.x+vec3(0.,position.y*s.y,0.);
        if(lp<uNearR&&aR.y<.5)p=vec3(0.,-50.,0.);
        vT=vec2((float(ty)+clamp(position.x*fl+.5,.004,.996))/${k}.,position.y);float c=position.x*1.7,e=position.y*1.5-.55;vN=rt*c+vec3(0.,e,0.)+vec3(d.x,0.,d.y)*.75;vW=p;vH=aR.x;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `${COMMON}${LIT}uniform sampler2D map;varying vec2 vT;varying vec3 vN,vW;varying float vH;
        void main(){vec4 t=texture(map,vT);if(t.a<.38)discard;vec3 alb=t.rgb/max(t.a,.4);alb*=alb;alb*=mix(vec3(.66,.82,.70),vec3(.80,.88,.70),vH);vec3 V=normalize(cameraPosition-vW);
        gl_FragColor=vec4(aerial(leafLight(alb,normalize(vN),vW+vec3(0.,1.,0.),V,.6+.4*vT.y),length(cameraPosition-vW)),1.);${OUTC}}`
    });
    const q = this.far = new THREE.Mesh(g, m); q.frustumCulled = false; this.scene.add(q);
  }
  // all campus trees as full models, for the one-off long-range shadow map
  shadowCasters(R) {
    const G = new THREE.Group(), by = this.parts.map(() => []); for (let i = 0; i < this.nin; i++) if (Math.abs(this.x[i]) < R && Math.abs(this.y[i]) < R) by[this.v[i]].push(i);
    const dm = new THREE.MeshBasicMaterial({ map: this.leaf.uniforms.map.value, alphaTest: .4, side: THREE.DoubleSide, colorWrite: false }), wm = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false }), o = new THREE.Object3D();
    this.parts.forEach((p, k) => { for (const [g, m] of [[p.wg, wm], [p.lg, dm]]) { if (!g || !by[k].length) continue; const im = new THREE.InstancedMesh(g, m, by[k].length); by[k].forEach((i, j) => { this.pose(o, i); im.setMatrixAt(j, o.matrix); }); im.frustumCulled = false; G.add(im); } }); return G;
  }
  pose(o, i) { o.position.set(this.x[i], .05, -this.y[i]); o.rotation.set(0, this.r[i] / 255 * 6.283, 0); o.scale.setScalar(this.s[i] / 100); o.updateMatrix(); }
  update(x, y, force) {
    if (!force && Math.hypot(x - this.last[0], y - this.last[1]) < 4) return; this.last = [x, y]; const R = U.uNearR.value, c = this.parts.map(() => 0), o = new THREE.Object3D(), e = Math.ceil(R / 40);
    const cx = Math.floor(x / 40), cy = Math.floor(y / 40), L = []; for (let i = -e; i <= e; i++) for (let j = -e; j <= e; j++) for (const t of this.grid.get((cx + i) + ',' + (cy + j)) || []) { const d = Math.hypot(this.x[t] - x, this.y[t] - y); if (d < R) L.push(t); }
    U.uPlayer.value.set(x, 0, -y); this.hedge(x, y);
    for (const t of L) { const k = this.v[t], p = this.parts[k]; if (c[k] >= this.cap) continue; this.pose(o, t); p.wood.setMatrixAt(c[k], o.matrix); p.leaf && p.leaf.setMatrixAt(c[k], o.matrix); c[k]++; }
    this.parts.forEach((p, k) => { p.wood.count = c[k]; p.wood.instanceMatrix.needsUpdate = true; if (p.leaf) { p.leaf.count = c[k]; p.leaf.instanceMatrix.needsUpdate = true; } });
  }
  // hedge plants: a low dome of the same leaf cards, instanced along the pavements
  shrubs(core, map) {
    const S = core.shrubs, n = S.n, xy = undelta0(core.get(S.xy), n), sc = core.get(S.s), r = core.get(S.r), g = new THREE.InstancedBufferGeometry(), P = [], N = [], T = []; let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), cards = this.hi ? 20 : 12;
    for (let i = 0; i < cards; i++) { const a = i * 2.4, u = Math.sqrt((i + .5) / cards), h = .16 + .62 * Math.sqrt(1 - u * u * .85), w = .74 + rnd() * .25, b = i & 1; e.set(-.25 - rnd() * .9, a + Math.PI, (rnd() - .5) * .8, 'YXZ'); q.setFromEuler(e); for (const k of [0, 1, 2, 0, 2, 3]) { v.set((k === 0 || k === 3 ? -.5 : .5) * w, k < 2 ? -.35 * w : .5 * w, 0).applyQuaternion(q); v.x += Math.sin(a) * u * .42; v.z += Math.cos(a) * u * .42; v.y += h; P.push(v.x, Math.max(.0, v.y), v.z); const l = Math.hypot(v.x, v.y - .1, v.z) || 1; N.push(v.x / l, (v.y - .1) / l, v.z / l); T.push(((k === 0 || k === 3 ? .004 : .996) + b) * .5, k < 2 ? 0 : 1); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
    const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([xy.x[i], -xy.y[i], sc[i] / 100, r[i] / 256], i * 4); const cell = new Map(); for (let i = 0; i < n; i++) { const k = Math.floor(xy.x[i] / 20) + ',' + Math.floor(xy.y[i] / 20); (cell.get(k) || cell.set(k, []).get(k)).push(i); } const cap = this.hi ? 5000 : 1500, live = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); live.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aT', live); g.instanceCount = 0;
    this.hedge = (px, py) => { const R = this.hi ? 76 : 42, e = Math.ceil(R / 20), cx = Math.floor(px / 20), cy = Math.floor(py / 20); let c = 0; for (let u = -e; u <= e; u++) for (let v = -e; v <= e; v++) for (const i of cell.get((cx + u) + ',' + (cy + v)) || []) if (c < cap) live.array.set(a.subarray(i * 4, i * 4 + 4), 4 * c++); g.instanceCount = c; live.needsUpdate = true; };
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, map: { value: map } }, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aT;uniform float uTime;uniform vec3 uPlayer;varying vec2 vT;varying vec3 vW,vN;varying float vH;
        void main(){float a=aT.w*6.283,ca=cos(a),sa=sin(a);mat2 R=mat2(ca,sa,-sa,ca);vec3 p=position*aT.z;p.xz=R*p.xz;vN=normal;vN.xz=R*vN.xz;p.x+=p.y*.02*sin(uTime*2.+aT.x);vW=p+vec3(aT.x,.03,aT.y);if(length(uPlayer.xz-aT.xy)>${this.hi ? 74 : 40}.)vW=vec3(0.,-60.,0.);vH=clamp(position.y,0.,1.);vT=uv;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
      fragmentShader: `${COMMON}${LIT}uniform sampler2D map;varying vec2 vT;varying vec3 vW,vN;varying float vH;
        void main(){vec4 t=texture(map,vT);if(t.a<.4)discard;float nr=length(cameraPosition-vW);if(nr<3.5&&h21(floor(gl_FragCoord.xy))>smoothstep(1.2,3.5,nr))discard;vec3 V=normalize(cameraPosition-vW);gl_FragColor=vec4(aerial(leafLight(t.rgb*vec3(.40,.70,.36),normalize(vN),vW,V,.25+.75*vH),length(cameraPosition-vW)),1.);${OUTC}}`
    });
    const k = new THREE.Mesh(g, m); k.frustumCulled = false; this.scene.add(k);
  }
  grass(world, count) {
    const g = new THREE.InstancedBufferGeometry(), P = [], I = []; for (let q = 0; q < 5; q++) { const a = q * 1.9, c = Math.cos(a), s = Math.sin(a), ox = Math.cos(q * 2.4) * .05, oz = Math.sin(q * 2.4) * .05, o = q * 3; P.push(ox - c * .009, 0, oz - s * .009, ox + c * .009, 0, oz + s * .009, ox + s * .05, 1, oz - c * .05); I.push(o, o + 1, o + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const S = 24, a = new Float32Array(count * 3); for (let i = 0; i < count; i++) a.set([Math.random() * S, Math.random() * S, Math.random()], i * 3); g.setAttribute('aO', new THREE.InstancedBufferAttribute(a, 3)); g.instanceCount = count;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, uSurf: { value: world.surfTex }, uC: { value: new THREE.Vector2() } }, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aO;uniform sampler2D uSurf;uniform vec2 uC;uniform float uTime;varying float vH,vR;varying vec3 vW;
        void main(){vec2 q=mod(aO.xy-uC,${S}.)-${S / 2}.+uC;vec2 f=vec2(q.x,-q.y)/${world.half * 2}.+.5;int id=int(texture(uSurf,f).r*255.+.5);float y=id==2?.05:id==3?.06:id==12?.28:id==0?0.:-1.;
        float e=length(q-uC)/${S / 2}.;float h=(.06+.10*aO.z)*(1.-smoothstep(.6,1.,e));if(id==3||id==0)h*=step(.45,aO.z)*1.5;vec3 p=position;p.y*=h;p.x+=position.y*position.y*.03*sin(uTime*2.2+q.x*2.+q.y);if(y<0.)p.y=-9.;
        vH=position.y;vR=aO.z;vW=vec3(q.x,y,q.y)+p;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
      fragmentShader: `${COMMON}${LIT}varying float vH,vR;varying vec3 vW;void main(){vec3 V=normalize(cameraPosition-vW);gl_FragColor=vec4(leafLight(mix(vec3(.045,.08,.022),mix(vec3(.10,.19,.045),vec3(.16,.21,.06),vR),vH),vec3(0.,1.,0.),vW,V,.5+.5*vH),1.);${OUTC}}`
    });
    this.grassM = m; const q = new THREE.Mesh(g, m); q.frustumCulled = false; this.scene.add(q);
  }
}
function undelta0(a, n) { const x = new Float32Array(n), y = new Float32Array(n); for (let i = 0; i < n; i++) { x[i] = a[i] / 10; y[i] = a[n + i] / 10; } return { x, y }; }
