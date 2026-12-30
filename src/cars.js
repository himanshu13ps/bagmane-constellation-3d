// The vehicle fleet: seven downloaded models, and our own electric SUV, super bike, sports coupe and desert buggy, in three detail levels. Credits are in data/CREDITS.md.
import * as THREE from 'three';
import { patch } from './shaders.js';
import { bin } from './person.js';
const rgb = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, W = '#e9ebec', S = '#b9bdc0', G = '#5b6065', B = '#15171a';
export const FLEET = {
  tata_nano: { label: 'tiny hatchback', paint: [W, S, '#c9471f', '#d9b32a', '#7d1218', '#2c5c9e'] }, honda_city: { label: 'sedan', paint: [W, W, S, G, B, '#5c1a1f', '#8a7a66'] }, tata_punch: { label: 'compact SUV', paint: [W, W, '#3d5a48', '#1f4f8c', G, '#a33a1f', B] },
  innova: { label: 'family MPV', paint: [W, W, W, S, '#a59c8c', G] }, city_bus: { label: 'city bus', paint: ['#1d5fa8', '#1d5fa8', '#d8dde0', '#2e7a4d'] }, vespa: { label: 'scooter', paint: ['#a01c1c', '#d9d2bd', '#3f8f8c', '#2b2e33', '#d8a92b', '#6f8fb0'] }, auto: { label: 'auto', paint: ['#ffffff'] },
  be6: { label: 'electric SUV', paint: ['#e75c28', '#e75c28', W, B, '#e75c28', '#2f4238', '#8f1a1c'] },
  superbike: { label: 'super bike', paint: ['#0330e7', '#0330e7', '#c21a12', '#0330e7', '#e0a012'] }, coupe: { label: 'sports coupe', paint: ['#0f6a73', '#0f6a73', W, '#0f6a73', '#a8161a', B] }, buggy: { label: 'desert buggy', paint: ['#d08a1c'] }
};
for (const f of Object.values(FLEET)) f.paint = f.paint.map(rgb);
const VERT = `attribute vec4 aM,aSp,aCol;attribute vec3 aC;uniform vec4 uWh[4],uSt;vec3 pt=vec3(0.);varying vec4 vM,vCol;varying vec3 vBase;
mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
// a bike's fork, bars and front wheel turn about the raked steering head (part 9); its stand (10) shows only while it is parked
mat3 rk(float a){vec3 k=vec3(-sin(uSt.z),cos(uSt.z),0.);float c=cos(a),s=sin(a),t=1.-c;return mat3(t*k.x*k.x+c,t*k.x*k.y+s*k.z,t*k.x*k.z-s*k.y,t*k.x*k.y-s*k.z,t*k.y*k.y+c,t*k.y*k.z+s*k.x,t*k.x*k.z+s*k.y,t*k.y*k.z-s*k.x,t*k.z*k.z+c);}
mat3 part(out vec3 o){int w=int(aM.w*255.+.5);vec3 hd=vec3(uSt.xy,0.);if(w==9){o=hd;return rk(aSp.y);}if(w==10){o=vec3(0.);return aCol.w>0.?mat3(0.):mat3(1.);}if(w==1&&uSt.y>0.){o=uWh[0].xyz;mat3 S=rk(aSp.y);pt=S*(o-hd)+hd-o;return S*rz(-aSp.x/uWh[0].w);}if(w>0){vec4 h=uWh[w-1];o=h.xyz;return (h.x>0.?ry(aSp.y):mat3(1.))*rz(-aSp.x/h.w);}o=vec3(0.,.35,0.);return rx(aSp.z)*rz(aSp.w);}\n`;
const COL = `vM=aM;vCol=aCol;vBase=pow(aC,vec3(2.2));`;
function material(wheels, glass, map, lined) {
  const u = { uWh: { value: wheels }, uSt: { value: wheels.steer || new THREE.Vector4() } }, m = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, transparent: glass, depthWrite: !glass, map: map || null }), {
    key: 'car' + (glass ? 'g' : '') + (map ? 'm' : '') + (lined ? 'l' : ''), vert: VERT, vertMain: COL, frag: 'varying vec4 vM,vCol;varying vec3 vBase;float kd;',
    color: `kd=floor(vM.z*255.+.5);${map ? '' : 'diffuseColor.rgb=vBase;'}if(kd==1.)diffuseColor.rgb=${lined ? 'gl_FrontFacing?vCol.rgb:vec3(.02)' : 'vCol.rgb'};${glass ? 'diffuseColor.a=.38;' : ''}`,
    rough: 'roughnessFactor=kd==1.?.42:kd==2.?.06:max(.1,vM.x);', metal: 'metalnessFactor=vM.y;',
    emissive: `{vec3 v=normalize(vW-cameraPosition),n=normalize(vNw);n=faceforward(n,v,n);float fr=pow(1.-max(dot(-v,n),0.),5.);if(kd>0.&&length(vW-cameraPosition)<90.){vec3 r=reflect(v,n);vec3 e=uCubeOn>.5&&r.y<.5?textureLod(uCube,r,2.5).rgb:skyCol(vec3(r.x,abs(r.y),r.z));if(r.y<0.)e*=smoothstep(-.5,.05,r.y)*.7+.1;totalEmissiveRadiance+=e*(.035+.75*fr)*(kd==1.?.8:1.);${glass ? 'diffuseColor.a=length(vW-cameraPosition)<1.9?.05:min(1.,.34+fr);if(length(vW-cameraPosition)<1.9)totalEmissiveRadiance*=.05;' : ''}}
      float on=max(uNight,uRain*.6);if(kd==3.)totalEmissiveRadiance+=vec3(1.,.95,.85)*2.4*on*vCol.w;if(kd==4.)totalEmissiveRadiance+=vec3(1.,.03,.02)*(.55*on*min(vCol.w,1.)+1.6*max(0.,vCol.w-1.));}`
  }), o = m.onBeforeCompile;
  m.onBeforeCompile = s => { o(s); Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 po;mat3 pm=part(po);vec3 objectNormal=pm*normal;').replace('#include <begin_vertex>', 'vec3 transformed=pm*(position-po)+po+pt;').replace('mat3(im)*normal', 'mat3(im)*objectNormal'); }; return m;
}
export async function loadCar(name, lod) {
  const f = await bin(`data/v/${name}_${lod}.bin`), { n, i, solid } = f.h, p = f.take(Int16Array, n * 3), q = f.take(Int8Array, n * 3), c = f.take(Uint8Array, n * 7), uv = f.h.uv ? f.take(Uint16Array, n * 2) : null; f.align(); const I = f.take(n < 65536 ? Uint16Array : Uint32Array, i), P = new Float32Array(n * 3), N = new Int8Array(n * 4), C = new Uint8Array(n * 4), M = new Uint8Array(n * 4);
  for (let k = 0; k < n; k++) { P[k * 3] = p[k * 3] / 2000; P[k * 3 + 1] = p[k * 3 + 2] / 2000; P[k * 3 + 2] = -p[k * 3 + 1] / 2000; N[k * 4] = q[k * 3]; N[k * 4 + 1] = q[k * 3 + 2]; N[k * 4 + 2] = -q[k * 3 + 1]; C.set(c.subarray(k * 7, k * 7 + 3), k * 4); M.set(c.subarray(k * 7 + 3, k * 7 + 7), k * 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(M, 4, true)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.userData = { solid, n: i, lined: f.h.kind === 7 || f.h.kind === 9 }; return { g, h: f.h };
}
export function instanced(g, wheels, cap, glass, map) {
  g = Object.assign(new THREE.BufferGeometry(), { userData: g.userData }).copy(g); for (const k of ['aSp', 'aCol']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage)); let m = material(wheels, false, map, g.userData.lined); const { solid, n } = g.userData; if (glass && solid < n) { g.addGroup(0, solid, 0); g.addGroup(solid, n - solid, 1); m = [m, material(wheels, true, map, g.userData.lined)]; } const im = new THREE.InstancedMesh(g, m, cap); im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.count = 0; return im;
}
const wheels = h => { const w = h.wheels.map(a => new THREE.Vector4(a[0], a[1], -a[3], a[2])); while (w.length < 4) w.push(w[0].clone()); if (h.steer) w.steer = new THREE.Vector4(h.steer[0], h.steer[1], h.steer[2] * Math.PI / 180, 0); return w; };
export async function loadFleet(names, tick) { return Promise.all(names.map(async name => { const [a, b] = await Promise.all([loadCar(name, 1), loadCar(name, 2)]); tick && tick(6e4); let map = null; if (a.h.uv) { map = await new THREE.TextureLoader().loadAsync(`textures/v_${name}.webp`); map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; map.anisotropy = 4; } return { name, ...FLEET[name], h: a.h, wh: wheels(a.h), near: a.g, far: b.g, map }; })); }
