// Left-hand traffic on the mapped lanes, parked vehicles, and two metro trains. The super bike and the buggy (kinds 8 and 10) are never part of the traffic.
import * as THREE from 'three';
import { solid, patch } from './shaders.js';
import { solidGeo } from './foliage.js';
import { instanced } from './cars.js';
const key = p => p[0].toFixed(1) + ',' + p[1].toFixed(1);
export class Traffic {
  constructor(scene, core, props, world, count, fleet) {
    this.world = world; this.mat = solid(); this.kinds = {}; this.types = []; const lowG = low(); this.lowM = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4 }), { key: 'low' });
    for (const f of fleet) { const [half, w, hh] = f.h.dim, t = { m: { kind: f.h.kind, name: f.name, dim: [half, w, hh] }, half, w, f, paint: f.paint, ims: [instanced(f.near, f.wh, 70, false, f.map), instanced(f.far, f.wh, 220, false, f.map)] }; t.ims.forEach(i => scene.add(i)); (this.kinds[f.h.kind] ||= []).push(this.types.length); this.types.push(t); }
    const old = props.meshes.filter(m => m.kind !== undefined && !this.kinds[m.kind]); for (const m of old) { const im = new THREE.InstancedMesh(solidGeo(props, m, core.mats), this.mat, 140); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; scene.add(im); (this.kinds[m.kind] ||= []).push(this.types.length); this.types.push({ m, half: m.dim[0], w: m.dim[1], ims: [im, im], paint: [m.kind === 3 ? [.6, .4, .03] : [.6, .6, .6]] }); }
    this.low = new THREE.InstancedMesh(lowG, this.lowM, 1800); this.low.frustumCulled = false; this.low.count = 0; this.low.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(this.low);
    const P = core.parked, v = core.get(P.v), a = core.get(P.a), k = core.get(P.k); this.parked = []; for (let i = 0; i < P.n; i++) { const kd = k[i] === 2 && i % 4 === 1 && this.kinds[7] ? 7 : k[i] === 2 && i % 24 === 3 && this.kinds[9] ? 9 : k[i], L = this.kinds[kd]; this.parked.push({ x: v[i] / 10, y: v[P.n + i] / 10, a: a[i] / 1000, t: L[i * 7 % L.length], col: i * 31 % 97 }); }
    // lane graph
    this.edges = []; this.out = new Map(); const add = (p, l, rev) => { const q = rev ? [...p].reverse() : p, S = [0]; for (let i = 1; i < q.length; i++) S.push(S[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])); const n = l.o ? Math.max(1, Math.round(l.w / 3.4)) : 1; const offs = l.o ? [...Array(n)].map((_, i) => -l.w / 2 + l.w * (i + .5) / n) : [l.w / 4]; const e = { p: q, S, L: S[S.length - 1], offs, h: l.h, id: this.edges.length, from: key(q[0]), to: key(q[q.length - 1]) }; if (e.L < 1) return; this.edges.push(e); (this.out.get(e.from) || this.out.set(e.from, []).get(e.from)).push(e); };
    for (const l of core.lanes) { add(l.p, l, false); if (!l.o) add(l.p, l, true); }
    for (const f of core.fly) add(f, { w: 10.2, o: 1, h: 0 }, false);
    const wt = this.edges.map(e => e.L * [3.2, 2.2, .45, .35][e.h]), tot = wt.reduce((x, y) => x + y, 0); this.pick = () => { let r = Math.random() * tot; for (let i = 0; i < wt.length; i++) if ((r -= wt[i]) < 0) return this.edges[i]; return this.edges[0]; };
    this.left = []; this.obs = []; this.cars = []; for (let i = 0; i < count; i++) { const c = {}; this.spawn(c); this.cars.push(c); }
    this.tick = 0; this.o = new THREE.Object3D(); this.metro(scene, props, core); 
  }
  spawn(c, away) {
    c.stun = 0; c.sw = 0; for (let t = 0; t < 40; t++) { const e = c.e = this.pick(); c.s = Math.random() * e.L; c.lane = Math.random(); const q = this.at(e, c.s); c.x = q[0]; c.y = q[1]; const far = away ? Math.hypot(c.x - away[0], c.y - away[1]) : 200; if (far > (t < 20 ? 170 : 130) && far < (away ? 560 : 700)  && !this.cars.some(o => o !== c && Math.hypot(o.x - c.x, o.y - c.y) < 12)) break; }
    const r = Math.random(), k = r < .26 ? 0 : r < .46 ? 1 : r < .58 ? 2 : r < .605 ? 9 : r < .66 ? 7 : r < .80 ? 3 : r < .90 ? 6 : r < .95 && c.e.h < 2 ? 4 : 5, L = this.kinds[k]; c.t = L[Math.random() * L.length | 0]; c.col = Math.random() * 97 | 0; c.len = this.types[c.t].half; c.hw = this.types[c.t].w; c.v = 5; c.wait = 0; const q = this.pose(c); c.x = q[0]; c.y = q[1]; c.z = q[2]; c.a = q[3];
  }
  at(e, s) { const S = e.S; let i = 1; while (i < S.length - 1 && S[i] < s) i++; const a = e.p[i - 1], b = e.p[i], t = Math.min(1, Math.max(0, (s - S[i - 1]) / (S[i] - S[i - 1] || 1))); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a.length > 2 ? a[2] + (b[2] - a[2]) * t : .1, Math.atan2(b[1] - a[1], b[0] - a[0])]; }
  pose(c) { const q = this.at(c.e, c.s), o = c.e.offs[Math.min(c.e.offs.length - 1, c.lane * c.e.offs.length | 0)]; return [q[0] - Math.sin(q[3]) * (o - (c.sw || 0)), q[1] + Math.cos(q[3]) * (o - (c.sw || 0)), q[2], q[3]]; }
  update(dt, P) {
    dt = Math.min(dt, .05); const C = this.cars, O = P.ride ? [P.ride, ...this.left] : this.left;
    // a vehicle left standing rejoins the traffic once nobody is near
    for (const o of this.left) if ((o.age += dt) > 60 && !o.keep && Math.hypot(o.x - P.x, o.y - P.y) > 160) { this.left = this.left.filter(q => q !== o); const c = {}; this.spawn(c, [P.x, P.y]); C.push(c); }
    for (const c of C) {
      const e = c.e, lim = [12.5, 8.5, 4.5, 5][e.h], hx = Math.cos(c.a), hy = Math.sin(c.a); let gap = 99;
      // pull out to the right around anything left standing at the kerb, unless something is coming
      let sw = 0; if (this.left.length) { const q = this.pose(c), lx = q[0] - Math.sin(q[3]) * (c.sw || 0), ly = q[1] + Math.cos(q[3]) * (c.sw || 0); for (const o of this.left) { if (Math.abs(o.x - c.x) > 30 || Math.abs(o.y - c.y) > 30 || Math.abs(o.z - c.z) > 2) continue; const dx = o.x - lx, dy = o.y - ly, f = dx * Math.cos(q[3]) + dy * Math.sin(q[3]), l = -dx * Math.sin(q[3]) + dy * Math.cos(q[3]), wd = Math.abs(Math.cos(o.a - q[3])) * o.hw + Math.abs(Math.sin(o.a - q[3])) * o.len, need = wd + c.hw + .55 - l; if (f > -o.len - c.len - 1 && f < 26 && l > -.7 && need > 0 && need < 4.2) sw = Math.max(sw, need); }
        if (sw > (c.sw || 0) && C.some(o => { if (o === c || Math.cos(o.a - c.a) > -.5) return false; const dx = o.x - c.x, dy = o.y - c.y, f = dx * hx + dy * hy; return f > -4 && f < 34 && Math.abs(-dx * hy + dy * hx) < 5.5; })) sw = c.sw || 0; }
      const ds = sw - (c.sw || 0), mx = dt * (.25 + c.v * .45); c.sw = (c.sw || 0) + Math.max(-mx, Math.min(mx, ds));
      const seen = (x, y, r, z) => { if (Math.abs(z - c.z) > 2.5) return; const dx = x - c.x, dy = y - c.y, f = dx * hx + dy * hy, l = Math.abs(-dx * hy + dy * hx); if (f > 0 && f < 18 && l < 1.05 + r) gap = Math.min(gap, f - c.len); };
      if (c.wait < 7) for (const o of C) if (o !== c && Math.abs(o.x - c.x) < 18 && Math.abs(o.y - c.y) < 18) { const d = Math.cos(o.a - c.a); seen(o.x - Math.cos(o.a) * o.len * Math.sign(d) * .8, o.y - Math.sin(o.a) * o.len * Math.sign(d) * .8, .55, o.z); }
      if (!P.ride) seen(P.x, P.y, .7, P.z); for (const o of O) if (Math.abs(o.x - c.x) < 26 && Math.abs(o.y - c.y) < 26) for (const k of [-1, 0, 1]) seen(o.x + Math.cos(o.a) * o.len * k, o.y + Math.sin(o.a) * o.len * k, o.hw * .8, o.z);
      if (c.stun > 0) { c.stun -= dt; gap = 0; } if (gap < 2.5 && c.v > 1.5 && !P.ride && Math.hypot(P.x - c.x, P.y - c.y) < 9) this.honk = c;
      const left = e.L - c.s, turn = left < 9 && e.h ? Math.min(lim, 4.5) : lim, want = gap < 1.6 ? 0 : Math.min(turn, (gap - 1.4) * .9 + .2); c.v += Math.max(-9 * dt, Math.min(2.6 * dt, want - c.v)); if (c.v < .15) { c.v = Math.max(0, c.v); c.wait += dt; } else c.wait = Math.max(0, c.wait - dt * 2);
      c.s += c.v * dt;
      if (c.s >= e.L) { const O = (this.out.get(e.to) || []).filter(o => o.to !== e.from || o.L > 400), a0 = this.at(e, e.L)[3], ok = O.map(o => [o, Math.cos(o0(o) - a0)]).filter(x => x[1] > -.35); if (!ok.length || Math.hypot(c.x - P.x, c.y - P.y) > 680) { this.spawn(c, [P.x, P.y]); continue; } let w = ok.map(x => (.25 + Math.max(0, x[1])) * [2, 2, .5, .4][x[0].h]), r = Math.random() * w.reduce((p, q) => p + q, 0), i = 0; while (i < w.length - 1 && (r -= w[i]) > 0) i++; c.s -= e.L; c.e = ok[i][0]; }
      if (c.wait > 25 && Math.hypot(c.x - P.x, c.y - P.y) > 150) { this.spawn(c, [P.x, P.y]); continue; }
      const q = this.pose(c), k = 1 - Math.exp(-dt * Math.max(2.2, c.v * .9)); let px = c.x, py = c.y; c.x += (q[0] - c.x) * k; c.y += (q[1] - c.y) * k; c.z += (q[2] - c.z) * k; if (Math.hypot(q[0] - c.x, q[1] - c.y) > 25) { c.x = q[0]; c.y = q[1]; }
      let da = (Math.hypot(c.x - px, c.y - py) > .01 ? Math.atan2(c.y - py, c.x - px) : c.a) - c.a; da = Math.atan2(Math.sin(da), Math.cos(da)); c.a += da * Math.min(1, dt * 6); c.dist = ((c.dist || 0) + c.v * dt) % 62.83; c.st = (c.st || 0) + (Math.max(-.5, Math.min(.5, da * 2.2)) - (c.st || 0)) * Math.min(1, dt * 5);
    }
    this.draw(P, dt); this.trains(dt);
  }
  colour(t, c) { const p = t.paint; return p[(c.col || 0) % p.length]; }
  draw(P, dt) {
    const o = this.o, R = 125, near = 34, T = this.types, put = (t, l, n, c, z) => { const im = t.ims[l], i = n[l]; if (i >= im.instanceMatrix.count) return; n[l]++; if (t.ims[0] === t.ims[1]) n[1 - l] = n[l]; o.position.set(c.x, z, -c.y); o.rotation.set(t.m.kind === 8 ? -.15 : 0, c.a, 0, 'YXZ'); o.updateMatrix(); im.setMatrixAt(i, o.matrix); if (!t.f) return; const q = this.colour(t, c), A = im.geometry.attributes, live = c.v !== undefined && c.age === undefined; A.aSp.setXYZW(i, c.dist || 0, c.st || 0, 0, 0); A.aCol.setXYZW(i, q[0], q[1], q[2], live ? (c.v < 1.2 || c.stun > 0 ? 2 : 1) : 0); };
    const box = (l, t, c, z) => { o.position.set(c.x, z, -c.y); o.rotation.set(0, c.a, 0); o.scale.set(t.half / 2, t.m.dim[2] / 1.5, t.w / .9); o.updateMatrix(); this.low.setMatrixAt(l, o.matrix); o.scale.set(1, 1, 1); this.low.setColorAt(l, this.C.setRGB(...this.colour(t, c))); }; this.C ||= new THREE.Color();
    if ((this.tick -= dt) < 0) { this.tick = .3; this.base = T.map(() => [0, 0]); let l = 0; for (const c of this.parked) { const d = Math.hypot(c.x - P.x, c.y - P.y), t = T[c.t]; if (d < R) put(t, d < near ? 0 : 1, this.base[c.t], c, .1); else if (d < 650 && l < 1500) box(l++, t, c, .1); } this.lbase = l; }
    const n = this.base.map(b => [...b]); let l = this.lbase; this.riders && this.riders.begin(); let i = -1; for (const c of [...this.cars, ...this.left]) { i++; const t = T[c.t], d = Math.hypot(c.x - P.x, c.y - P.y); if (d < R * 1.35) { put(t, d < near ? 0 : 1, n[c.t], c, c.z); if (this.riders && c.age === undefined && d < 115) this.riders.put(t.m.kind, c, i); } else box(l++, t, c, c.z); }
    this.riders && this.riders.end(); T.forEach((t, i) => t.ims.forEach((im, k) => { im.count = n[i][k]; im.instanceMatrix.needsUpdate = true; if (t.f) { im.geometry.attributes.aSp.needsUpdate = true; im.geometry.attributes.aCol.needsUpdate = true; } })); this.low.count = l; this.low.instanceMatrix.needsUpdate = true; this.low.instanceColor.needsUpdate = true;
  }
  // keep the walker out of moving vehicles
  push(x, y, r, z) { for (const c of [...this.cars, ...this.left]) { const dx = x - c.x, dy = y - c.y; if (Math.abs(dx) > 8 || Math.abs(dy) > 8 || Math.abs(c.z - z) > 2) continue; const h = Math.cos(c.a), s = Math.sin(c.a), f = dx * h + dy * s, l = -dx * s + dy * h, L = c.len + r, W = (c.hw || 1) + r; if (Math.abs(f) < L && Math.abs(l) < W) { const pf = L - Math.abs(f), pl = W - Math.abs(l); if (pl < pf) { const d = pl * Math.sign(l || 1); x -= s * d; y += h * d; } else { const d = pf * Math.sign(f || 1); x += h * d; y += s * d; } } } return [x, y]; }
  metro(scene, props, core) { this.mp = core.metro; this.mS = [0]; for (let i = 1; i < this.mp.length; i++) this.mS.push(this.mS[i - 1] + Math.hypot(this.mp[i][0] - this.mp[i - 1][0], this.mp[i][1] - this.mp[i - 1][1])); this.me = { p: this.mp, S: this.mS, L: this.mS[this.mS.length - 1] }; this.tr = [{ s: this.me.L * .42, d: 1 }, { s: this.me.L * .75, d: -1 }]; }
  setTrain(meshes) { this.tm = meshes; }
  trains(dt) {
    if (!this.tm) return; const o = this.o; let i = 0;
    for (const t of this.tr) { t.s += t.d * 15 * dt; if (t.s > this.me.L - 10) t.s = 130; if (t.s < 130) t.s = this.me.L - 10; for (let c = 0; c < 6; c++) { const s = t.s - c * 20.2, a = this.at(this.me, s - 7), b = this.at(this.me, s + 7), an = Math.atan2(b[1] - a[1], b[0] - a[0]), off = t.d > 0 ? 2.17 : -2.17; o.position.set((a[0] + b[0]) / 2 - Math.sin(an) * off, a[2] + 0, -((a[1] + b[1]) / 2 + Math.cos(an) * off)); o.rotation.set(0, an, 0); o.scale.setScalar(.01); o.updateMatrix(); this.tm.forEach(m => m.setMatrixAt(i, o.matrix)); i++; } }
    o.scale.setScalar(1); this.tm.forEach(m => { m.count = i; m.instanceMatrix.needsUpdate = true; });
  }
}
const o0 = e => Math.atan2(e.p[1][1] - e.p[0][1], e.p[1][0] - e.p[0][0]);
function low() { // body + cabin, 4 x 1.5 x 1.8 m, for vehicles too far away to show detail
  const g = new THREE.BufferGeometry(), P = [], C = [], b = (x0, x1, y0, y1, z, c, t = 0) => { const v = [[x0, y0, z], [x1, y0, z], [x1 - t, y1, z * .85], [x0 + t, y1, z * .85], [x0, y0, -z], [x1, y0, -z], [x1 - t, y1, -z * .85], [x0 + t, y1, -z * .85]]; for (const q of [[0, 1, 2, 3], [5, 4, 7, 6], [3, 2, 6, 7], [1, 5, 6, 2], [4, 0, 3, 7]]) for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...v[q[i]]); C.push(...c); } };
  b(-2, 2, .3, .95, .9, [1, 1, 1]); b(-1.6, 1.1, .95, 1.4, .82, [.04, .045, .05], .35); b(-1.2, .7, 1.4, 1.5, .7, [1, 1, 1]); b(-1.9, 1.9, 0, .3, .8, [.02, .02, .02]); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
}
