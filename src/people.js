// Colleagues around the campus. Walk, chat and wave cycles are baked once into textures, so a whole crowd is two draw calls.
import * as THREE from 'three';
import { Person } from './person.js';
import { patch } from './shaders.js';
const F = 20, W = 2048, CLIP = { walk: 0, chat: 1, wave: 2 };
const SKIN = ['#8a5a3c', '#6f4630', '#a87350', '#b98563', '#5b3826', '#9a6848'], SHIRT = ['#d9dee3', '#7fa3c7', '#2f4a6d', '#b5473c', '#e3b04b', '#3f7a5c', '#6a4c80', '#c9c2b4', '#20262f', '#d98aa0', '#4f8f9f', '#efe9dc'], TROU = ['#232a38', '#3a3f46', '#5b4d3e', '#1b1d22', '#7a7058', '#31425e'], HAIR = ['#15110f', '#15110f', '#241912', '#4b4744'];
export const NAMES_ = ['Priya', 'Arjun', 'Meera', 'Karthik', 'Divya', 'Rahul', 'Sneha', 'Vikram', 'Lakshmi', 'Imran', 'Ananth', 'Fatima', 'Joseph', 'Kavya', 'Naveen', 'Ritu', 'Sanjay', 'Deepa'];
const LINES = {
  any: ['The lift is on a tea break again.', 'Is this meeting an email? It is now.', 'I parked on B2. Or B3. Pray for me.', 'The Wi-Fi works best next to the plants.', 'I came for one coffee. That was at ten.', 'My build is running, so I am walking.', 'Have you seen an ID card? Asking for everyone.', 'Filter coffee first, stand-up second.', 'They say the metro will be quick. The metro says so too.', 'I took the stairs once. Never again.', 'Lunch at twelve thirty, before the queue finds us.'],
  rain: ['And my umbrella is safe and dry at home.', 'Bengaluru weather. Four seasons before lunch.', 'The Ring Road will be a river. Work from here?'], night: ['One last deploy, they said.', 'The campus is lovely when the inbox sleeps.', 'If the cab says two minutes, start walking.'], gold: ['Look at that light on Aquila.', 'Best hour of the day for a walk.']
};
const pick = a => a[Math.random() * a.length | 0], rgb = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
function bake(kurta, detail) {
  const p = new Person({ kurta, detail }), g = p.mesh.geometry, n = g.attributes.position.count, H = Math.ceil(n * F * 3 / W), P = new Uint16Array(W * H * 4), N = new Uint16Array(W * H * 4), h = THREE.DataUtils.toHalfFloat, v = new THREE.Vector3(), q = new THREE.Vector3(), pa = g.attributes.position, na = g.attributes.normal, b = p.b; p.root.updateMatrixWorld(true);
  for (let c = 0; c < 3; c++) for (let f = 0; f < F; f++) {
    const t = f / F * Math.PI * 2; if (c === 0) { p.amt = 1; p.run = 0; p.phase = t; p.t = 0; p.animate(0, 1.4); p.amt = 1; p.phase = t; } else { p.amt = 0; p.phase = 0; p.t = 0; p.animate(0, 0); b.chest.rotation.y = Math.sin(t) * .05; b.head.rotation.y = Math.sin(t + 1) * .22; b.head.rotation.x = Math.sin(t * 2) * .05; b.hips.rotation.z = Math.sin(t) * .02; if (c === 1) { b.foreR.rotation.x = -1.15 + Math.sin(t * 2) * .28; b.armR.rotation.x = -.18 + Math.sin(t * 2 + .6) * .12; b.foreL.rotation.x = -1.35; b.armL.rotation.x = -.12; } else { b.armR.rotation.z = -2.35; b.armR.rotation.x = -.15; b.foreR.rotation.x = -.25; b.foreR.rotation.z = -.35 + Math.sin(t * 3) * .38; } }
    p.root.updateMatrixWorld(true); p.mesh.skeleton.update();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(pa, i); q.fromBufferAttribute(na, i).multiplyScalar(.01).add(v); p.mesh.applyBoneTransform(i, v); p.mesh.applyBoneTransform(i, q); q.sub(v).normalize(); const o = ((c * F + f) * n + i) * 4; P[o] = h(v.x); P[o + 1] = h(v.y); P[o + 2] = h(v.z); N[o] = h(q.x); N[o + 1] = h(q.y); N[o + 2] = h(q.z); }
  }
  const tex = a => { const t = new THREE.DataTexture(a, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.needsUpdate = true; return t; }; const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color', 'aRough', 'aPart']) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); return { g: o, n, P: tex(P), N: tex(N) };
}
const VAT = n => `attribute vec4 aAnim,aS,aT;attribute float aPart;uniform highp sampler2D tP,tN;
vec4 vat(sampler2D t,float f){int i=int(f)*${n}+gl_VertexID;return texelFetch(t,ivec2(i%${W},i/${W}),0);}
vec3 vatM(sampler2D t){float f=aAnim.y*${F}.,a=floor(f);return mix(vat(t,aAnim.x*${F}.+mod(a,${F}.)).xyz,vat(t,aAnim.x*${F}.+mod(a+1.,${F}.)).xyz,f-a);}
vec3 body(){vec3 p=vatM(tP);if(aPart>4.5&&aAnim.z<.5)p=vec3(0.,1.25,-.02);return p*aAnim.w;}\n`;
export class People {
  constructor(scene, world, count, hi) {
    this.w = world; this.list = []; this.cap = count + 10; this.bub = null;
    this.sets = [false, true].map(k => {
      const b = bake(k, hi ? .45 : .36), g = b.g, at = {}; for (const a of ['aAnim', 'aS', 'aT']) g.setAttribute(a, at[a] = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4).setUsage(THREE.DynamicDrawUsage)); const u = { tP: { value: b.P }, tN: { value: b.N } }, m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'crowd' + b.n, vert: 'attribute float aRough;varying float vRg;' + VAT(b.n), vertMain: 'vRg=aRough;', frag: 'varying float vRg;', rough: 'roughnessFactor=vRg;' });
      const o = m.onBeforeCompile; m.onBeforeCompile = s => { o(s); Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(vatM(tN));').replace('#include <begin_vertex>', 'vec3 transformed=body();').replace('mat3(im)*normal', 'mat3(im)*objectNormal').replace('#include <color_vertex>', 'vColor.rgb=color;if(aPart>.5&&aPart<1.5)vColor.rgb=aT.w<.5?vec3(.25,.10,.045):aT.w<1.5?vec3(.158,.061,.030):aT.w<2.5?vec3(.392,.171,.080):vec3(.485,.235,.125);else if(aPart>1.5&&aPart<2.5)vColor.rgb=aS.rgb;else if(aPart>2.5&&aPart<3.5)vColor.rgb=aT.rgb;else if(aPart>3.5&&aPart<4.5)vColor.rgb=vec3(aS.w);else if(aPart>4.5)vColor.rgb=aT.rgb*.6+.02;'); };
      const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = VAT(b.n) + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=body();'); }; d.customProgramCacheKey = () => 'crowdd' + b.n;
      const im = new THREE.InstancedMesh(g, m, this.cap); im.customDepthMaterial = d; im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.count = 0; scene.add(im); return { im, at };
    });
    // paths: a 3 m lattice over pavements and plazas, linked where the way is clear
    this.nodes = new Map(); const R = 330, ok = (x, y, m) => { const s = world.surfaceAt(x, y); return (s === 5 || s === 6 || s === 11) && world.dist(x, y) > m; }; this.ok = ok; for (let i = -R / 3; i <= R / 3; i++) for (let j = -R / 3; j <= R / 3; j++) if (ok(i * 3, j * 3, .6)) this.nodes.set(i * 1000 + j, { i, j, x: i * 3, y: j * 3 });
    for (const n of this.nodes.values()) { n.l = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (a || b) { const m = this.nodes.get((n.i + a) * 1000 + n.j + b); if (m && ok((n.x + m.x) / 2, (n.y + m.y) / 2, .5)) n.l.push(m); } } this.arr = [...this.nodes.values()].filter(n => n.l.length > 2); this.count = count;
  }
  make(x, y, o = {}) { const k = o.kurta ?? Math.random() < .45; return Object.assign({ x, y, z: this.w.height(x, y), a: Math.random() * 6.28, v: 0, sp: 1.05 + Math.random() * .55, ph: Math.random(), clip: 'walk', h: .93 + Math.random() * .12 - (k ? .05 : 0), k, bag: Math.random() < .55 ? 1 : 0, shirt: rgb(pick(SHIRT)), trou: rgb(pick(TROU)), hair: rgb(pick(HAIR))[0] * 1.2, skin: Math.random() * 4 | 0, name: pick(NAMES_), sh: 0 }, o); }
  // a person who belongs to an errand: stands and waves until told otherwise
  actor(x, y, o) { const p = this.make(x, y, { fixed: true, clip: 'wave', ...o }); this.list.push(p); return p; }
  drop(p) { this.list = this.list.filter(q => q !== p); }
  release(p) { p.fixed = false; p.clip = 'walk'; p.n = this.near(p.x, p.y); }
  near(x, y) { let b = null, m = 1e9; for (const n of this.arr) { const d = (n.x - x) ** 2 + (n.y - y) ** 2; if (d < m) { m = d; b = n; } } return b; }
  fill(P, wide) {
    const free = this.list.filter(p => !p.fixed).length; if (free >= this.count) return; const c = []; for (const n of this.arr) { const d = Math.hypot(n.x - P.x, n.y - P.y); if (d < 72 && d > (wide ? 7 : 46)) c.push(n); } if (!c.length) return; const n = pick(c);
    if (Math.random() < .3 && free < this.count - 3) { const k = 2 + (Math.random() * 3 | 0), g = []; for (let i = 0; i < k; i++) { const t = i / k * 6.283 + Math.random() * .5, r = .55 + k * .09, x = n.x + Math.cos(t) * r, y = n.y + Math.sin(t) * r; if (this.ok(x, y, .35)) g.push(this.make(x, y, { a: t + Math.PI, clip: 'chat', n })); } if (g.length > 1) this.list.push(...g); } else { const p = this.make(n.x, n.y, { n }); p.to = pick(n.l); this.list.push(p); }
  }
  update(dt, P, cars, day) {
    if (!this.once) { this.once = 1; for (let i = 0; i < this.count * 2; i++) this.fill(P, true); } else if (Math.random() < .25) this.fill(P); const hurry = 1 + day.rain * .7;
    const fast = cars.filter(c => Math.abs(c.v) > .8 && Math.hypot(c.x - P.x, c.y - P.y) < 90);
    this.list = this.list.filter(p => { p.d = Math.hypot(p.x - P.x, p.y - P.y); return p.fixed || p.d < 84; });
    for (const p of this.list) {
      let vx = 0, vy = 0; if (p.look > 0) { p.look -= dt; this.turn(p, Math.atan2(P.y - p.y, P.x - p.x), dt); }
      else if (p.clip === 'walk' && !p.fixed) {
        if (!p.to) p.to = p.n && p.n.l.length ? pick(p.n.l) : this.near(p.x, p.y); const dx = p.to.x - p.x, dy = p.to.y - p.y, l = Math.hypot(dx, dy); if (l < .5) { const o = p.n; p.n = p.to; let b = null, s = -9; for (const m of p.n.l) { if (m === o) continue; const e = ((m.x - p.n.x) * Math.cos(p.a) + (m.y - p.n.y) * Math.sin(p.a)) / Math.hypot(m.x - p.n.x, m.y - p.n.y) + Math.random() * .55; if (e > s) { s = e; b = m; } } p.to = b || o; }
        const s = p.sp * hurry * Math.min(1, l + .3); vx = dx / (l || 1) * s; vy = dy / (l || 1) * s; const ex = p.x - P.x, ey = p.y - P.y, e = Math.hypot(ex, ey); if (!P.ride && e < 1.1 && e > .01) { vx += ex / e * 1.4 - ey / e * .8; vy += ey / e * 1.4 + ex / e * .8; }
      } else if (p.fixed && p.face) this.turn(p, Math.atan2(P.y - p.y, P.x - p.x), dt);
      // anyone in front of a moving vehicle skips out of the way
      if (!p.calm) for (const c of fast) { const ca = Math.cos(c.a) * Math.sign(c.v), sa = Math.sin(c.a) * Math.sign(c.v), dx = p.x - c.x, dy = p.y - c.y, f = dx * ca + dy * sa, s = -dx * sa + dy * ca; if (f > -c.len && f < c.len + 2 + Math.abs(c.v) * 1.1 && Math.abs(s) < 2.1) { const k = (s < 0 ? -1 : 1) * 4.2; vx = -sa * k; vy = ca * k; p.hop = .3; } }
      const nx = p.x + vx * dt, ny = p.y + vy * dt; if (this.w.dist(nx, ny) > .28) { p.x = nx; p.y = ny; } else if (p.to && p.clip === 'walk') p.to = p.n;
      for (const c of cars) { const dx = p.x - c.x, dy = p.y - c.y; if (Math.abs(dx) > 8 || Math.abs(dy) > 8) continue; const ca = Math.cos(c.a), sa = Math.sin(c.a), f = dx * ca + dy * sa, s = -dx * sa + dy * ca, hw = (c.hw || 1) + .3; if (Math.abs(f) < c.len + .25 && Math.abs(s) < hw && Math.abs((c.z || 0) - p.z) < 2) { const k = (hw - Math.abs(s)) * (s < 0 ? -1 : 1); p.x -= sa * k; p.y += ca * k; } }
      p.v = Math.hypot(vx, vy); p.moving = p.v > .25; if (p.moving) { this.turn(p, Math.atan2(vy, vx), dt); p.ph = (p.ph + dt * p.v / 1.45 / p.h) % 1; } else p.ph = (p.ph + dt * (p.clip === 'wave' ? .30 : .17)) % 1; p.z += (this.w.height(p.x, p.y) - p.z) * Math.min(1, dt * 10);
    }
    const o = this.o ||= new THREE.Object3D(); this.sets.forEach((s, k) => { let i = 0; for (const p of this.list) { if (p.hide || +p.k !== k || i >= this.cap || p.d > 150) continue; o.position.set(p.x, p.z, -p.y); o.rotation.set(0, p.a + Math.PI / 2, 0); o.updateMatrix(); s.im.setMatrixAt(i, o.matrix); s.at.aAnim.array.set([p.moving ? 0 : p.look > 0 ? 1 : p.clip === 'walk' ? 1 : CLIP[p.clip], p.ph, p.bag, p.h], i * 4); s.at.aS.array.set([...p.shirt, p.hair], i * 4); s.at.aT.array.set([...p.trou, p.skin], i * 4); i++; } s.im.count = i; s.im.instanceMatrix.needsUpdate = true; for (const a in s.at) s.at[a].needsUpdate = true; });
  }
  turn(p, a, dt) { let d = a - p.a; d = Math.atan2(Math.sin(d), Math.cos(d)); p.a += d * Math.min(1, dt * 7); }
  closest(P, r) { let b = null, m = r; for (const p of this.list) { if (p.hide) continue; const d = Math.hypot(p.x - P.x, p.y - P.y); if (d < m) { m = d; b = p; } } return b; }
  talk(p, day) { p.look = 4.5; const r = Math.random(); return p.line || pick(day.rain > .4 && r < .6 ? LINES.rain : day.phase === 2 && r < .5 ? LINES.night : day.phase === 1 && r < .5 ? LINES.gold : LINES.any); }
}
