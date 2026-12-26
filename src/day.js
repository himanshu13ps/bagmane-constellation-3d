// The clock: moves the light from morning to golden hour to night, and brings the monsoon in and out.
import * as THREE from 'three';
import { U } from './shaders.js';
const mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const L = {   // fog, sun colour, sky fill, ground fill, sun strength, exposure
  day: [[.60, .70, .84], [1, .95, .86], [.50, .62, .84], [.20, .19, .15], 5.2, 1.22], gold: [[1.02, .66, .44], [1, .60, .28], [.86, .70, .74], [.34, .25, .19], 7.6, 1.5],
  night: [[.115, .105, .165], [.55, .65, 1], [.075, .082, .16], [.03, .028, .035], .22, 1.9], wet: [[.50, .55, .60], [.80, .88, 1], [.52, .58, .66], [.17, .17, .17], .55, 1.18]
};
export const PHASES = [['Day', 11], ['Golden hour', 17.1], ['Night', 20.5]];
export class Day {
  constructor(sunHigh) { this.t = 11; this.rate = 1 / 60; this.rain = 0; this.want = 0; this.wet = 0; this.high = sunHigh.clone(); const az = Math.atan2(sunHigh.z, sunHigh.x), e = .23; this.low = new THREE.Vector3(Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e)); this.side = null; this.key = ''; this.nextRain = 150 + Math.random() * 240; this.auto = true; }
  get night() { return Math.max(sm(18.3, 19.3, this.t), 1 - sm(5.6, 6.6, this.t)); }
  get gold() { const t = this.t; return Math.max(sm(15.9, 16.9, t) * (1 - sm(18.5, 19.3, t)), sm(5.8, 6.4, t) * (1 - sm(7.2, 8.2, t))); }
  get phase() { const t = this.t; return t >= 18.9 || t < 6 ? 2 : t >= 16.3 || t < 7.6 ? 1 : 0; }
  get lowSun() { return this.t > 16.2 && this.t < 19.1 || this.t > 6 && this.t < 7.7; }
  // the sun changes place behind a passing cloud, so the long shadows only need drawing twice a day
  get cloud() { return Math.min(1, ...[6, 7.7, 16.2, 19.1].map(h => Math.abs(this.t - h) / .12)); }
  jump(h) { this.t = h; this.side = null; this.key = ''; }
  update(dt) {
    this.t = (this.t + dt * this.rate) % 24; if (this.auto && (this.nextRain -= dt) < 0) { this.want = this.want ? 0 : 1; this.nextRain = this.want ? 80 + Math.random() * 70 : 260 + Math.random() * 300; }
    this.rain += Math.max(-dt / 9, Math.min(dt / 9, this.want - this.rain)); this.wet = Math.max(0, Math.min(1, this.wet + dt * (this.rain > .25 ? .10 * this.rain : -.012)));
  }
  apply(sun, renderer) {
    const n = this.night, g = this.gold, r = this.rain; let P = L.day.map((v, i) => Array.isArray(v) ? mix3(v, L.gold[i], g) : mix(v, L.gold[i], g)); P = P.map((v, i) => Array.isArray(v) ? mix3(v, L.wet[i], r * .92) : mix(v, L.wet[i], r * .92)); P = P.map((v, i) => Array.isArray(v) ? mix3(v, i === 0 && r ? mix3(L.night[i], [.09, .09, .11], r) : L.night[i], n) : mix(v, L.night[i], n));
    U.uNight.value = n; U.uGold.value = g; U.uRain.value = r; U.uWet.value = this.wet; U.uFogCol.value.setRGB(...P[0]); U.uFogA.value.set(mix(110, 25, r), mix(mix(2300, 1500, g), 520, r)); sun.color.setRGB(...P[1]); sun.intensity = P[4] * mix(.12, 1, this.cloud); U.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity); U.uSkyAmb.value.setRGB(...P[2]); U.uGndAmb.value.setRGB(...P[3]); renderer.toneMappingExposure = P[5];
    const side = this.lowSun ? 1 : 0, moved = side !== this.side; if (moved) { this.side = side; U.uSun.value.copy(side ? this.low : this.high); }
    const key = [Math.round(n * 4), Math.round(g * 3), Math.round(r * 3)].join(), env = key !== this.key; this.key = key; const still = (n === 0 || n === 1) && (g === 0 || g > .99) && (r === 0 || r === 1); return { moved, env, still };
  }
  clock() { const h = Math.floor(this.t), m = Math.floor((this.t % 1) * 6) * 10; return `${(h + 11) % 12 + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; }
}
// falling streaks in a box that follows the camera; none under a roof
export function rainfall(count) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = new Float32Array(count * 4); for (let i = 0; i < count * 4; i++) a[i] = Math.random(); g.setAttribute('aO', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = count;
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aO;uniform float uTime,uRain,uTopOn;uniform highp sampler2D uTop;uniform mat4 uTopMat;varying float vA;varying vec3 vW;
      void main(){vec3 B=vec3(26.,15.,26.),o=aO.xyz*B;o.y-=uTime*(13.+aO.w*4.);o.x+=uTime*1.6;vec3 c=cameraPosition;vec3 q=mod(o-c,B)-B*.5+c;vec3 dir=normalize(vec3(-.11,1.,0.));vec3 sd=normalize(cross(dir,q-c));float d=length(q-c);vec3 p=q+dir*position.y*(.34+.3*aO.w)+sd*position.x*(.0026+d*.00085);
      vec3 t=(uTopMat*vec4(q,1.)).xyz;float open=uTopOn<.5?1.:step(t.z-.002,texture2D(uTop,t.xy).r);vA=smoothstep(13.,6.,d)*smoothstep(.5,1.6,d)*uRain;if(open<.5||q.y<.05||aO.w>uRain+.1)p=vec3(0.,-99.,0.);vW=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float uNight;varying float vA;varying vec3 vW;void main(){gl_FragColor=vec4(mix(vec3(.78,.83,.88),vec3(.30,.30,.36),uNight),vA*.42);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }); const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = 20; q.visible = false; return q;
}
// soft halos on street lamps, headlights and tail lights
export class Glow {
  constructor(lamps, cap) {
    this.cap = cap; this.fixed = lamps.length; const n = cap + lamps.length, g = this.g = new THREE.BufferGeometry(), p = this.p = new Float32Array(n * 3), c = this.c = new Float32Array(n * 4); lamps.forEach(([x, y, a], i) => { p.set([x + Math.cos(a) * 2, 8.35, -y - Math.sin(a) * 2], i * 3); c.set([1, .72, .40, 1.1], i * 4); });
    g.setAttribute('position', new THREE.BufferAttribute(p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aC', new THREE.BufferAttribute(c, 4).setUsage(THREE.DynamicDrawUsage)); this.n = this.fixed;
    const m = this.m = new THREE.ShaderMaterial({ uniforms: { ...U, uH: { value: 720 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute vec4 aC;uniform float uH,uNight,uRain;varying vec3 vC;void main(){vec4 q=viewMatrix*vec4(position,1.);q.xyz*=1.-.35/max(-q.z,.5);float on=max(uNight,uRain*.35*step(aC.w,.99));vC=aC.rgb*on*exp(q.z*.0022);gl_Position=projectionMatrix*q;gl_PointSize=on<.02?0.:clamp(uH*aC.w*(1.+uRain*.5)/-q.z,2.,uH*.22);}`, fragmentShader: `varying vec3 vC;void main(){float r=length(gl_PointCoord-.5)*2.;float a=max(0.,1.-r);gl_FragColor=vec4(vC*(a*a*a*.55+smoothstep(.22,.0,r)*1.6),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }); this.mesh = new THREE.Points(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 15;
  }
  begin() { this.n = this.fixed; }
  add(x, y, z, r, g, b, s) { if (this.n >= this.cap + this.fixed) return; const i = this.n++; this.p[i * 3] = x; this.p[i * 3 + 1] = z; this.p[i * 3 + 2] = -y; this.c[i * 4] = r; this.c[i * 4 + 1] = g; this.c[i * 4 + 2] = b; this.c[i * 4 + 3] = s; }
  end() { this.g.setDrawRange(0, this.n); this.g.attributes.position.needsUpdate = true; this.g.attributes.aC.needsUpdate = true; }
}
