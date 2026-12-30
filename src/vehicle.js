// Driving: an arcade car model on the same obstacle map the walker uses. Everything is shared, nothing breaks.
import * as THREE from 'three';
import { solid } from './shaders.js';
import { solidGeo } from './foliage.js';
import { instanced, loadCar } from './cars.js';
// kind: name, power, top speed (m/s), wheelbase, grip, chase distance, driver seat for open vehicles
export const TWO = k => k === 6 || k === 8;   // two-wheelers
export const SPEC = {  // seat: hip point forwards, up and to the right, then body scale; eye: where a driver looks from
  0: { name: 'hatchback', acc: 4.6, top: 27, wb: 2.27, grip: 8, cam: 5.8, seat: [.02, .60, .34, .96], eye: [.12, 1.22, .34] }, 1: { name: 'sedan', acc: 6.2, top: 34, wb: 2.63, grip: 7.5, cam: 6.8, eye: [1.0, 1.16, 0] }, 2: { name: 'SUV', acc: 5.6, top: 30, wb: 2.45, grip: 7, cam: 6.6, seat: [-.05, .66, .36, .96], eye: [.12, 1.26, .36] },
  3: { name: 'auto', acc: 3.8, top: 15.5, wb: 1.9, grip: 9, cam: 5.2, seat: [.28, .64, 0, .82], eye: [.45, 1.3, 0] }, 4: { name: 'bus', acc: 2.4, top: 19, wb: 6.6, grip: 8, cam: 12.5, seat: [4.1, 1.15, .72, .95], eye: [4.3, 1.9, .72] }, 5: { name: 'MPV', acc: 4.8, top: 29, wb: 2.77, grip: 6.5, cam: 7.4, seat: [.25, .66, .38, .96], eye: [.42, 1.32, .38] },
  6: { name: 'scooter', acc: 5.2, top: 18, wb: 1.29, grip: 9.5, cam: 4.4, seat: [-.12, .80, 0, .95], eye: [.05, 1.5, 0] },
  7: { name: 'electric SUV', acc: 7.4, top: 38, wb: 2.775, grip: 8.5, cam: 6.9, seat: [-.17, .62, .38, .95], eye: [-.14, 1.22, .38] },
  8: { name: 'super bike', acc: 10.5, top: 47, wb: 1.47, grip: 9.5, cam: 4.7, seat: [-.27, .90, 0, .95], eye: [.12, 1.36, 0] }, 9: { name: 'sports coupe', acc: 9.2, top: 50, wb: 2.66, grip: 9, cam: 6.6, seat: [-.20, .44, .36, .92], eye: [-.12, 1.04, .36] },
  10: { name: 'desert buggy', acc: 7.4, top: 33, wb: 2.70, grip: 7.5, cam: 6.6, seat: [-.12, .68, -.27, .94], eye: [-.02, 1.30, -.27], off: .92, offgrip: .9 }   // off: share of its speed it keeps on grass and earth
};
// axle positions, wheel radius, half track and half tyre width, from the vehicle builder in tools/props.py
const AXLES = { 0: [[-1.18, 1.2], .32, .78, .1], 1: [[-1.33, 1.38], .32, .80, .1], 2: [[-1.28, 1.32], .37, .82, .1], 3: [[-.72, 1.05], .21, .52, .065], 4: [[-3.6, 3.7], .5, 1.08, .15], 5: [[-1.6, 1.75], .37, .87, .1], 6: [[-.6, .62], .25, 0, .05] };
export class Drive {
  constructor(scene, traffic, world, props, mats) { this.scene = scene; this.t = traffic; this.w = world; this.props = props; this.mats = mats; this.mat = solid(); this.cache = new Map(); this.c = null; this.bumps = 0; }
  // a full tyre with a rim and spokes, axle along z
  wheel(r, h, spokes) {
    const id = n => Math.max(0, this.mats.findIndex(m => m.name === n)), P = [], A = [], rub = id('rubber'), al = id('alu_white'), dk = id('alu_dark'), n = 26, q = (a, b, c, d, m) => { for (const v of [a, b, c, a, c, d]) { P.push(...v); A.push(m); } }, C = (k, R, z) => [Math.cos(k / n * 6.28319) * R, Math.sin(k / n * 6.28319) * R, z];
    for (let k = 0; k < n; k++) { const S = [[r * .66, h * .9, rub], [r * .9, h, rub], [r, h * .72, rub], [r, -h * .72, rub], [r * .9, -h, rub], [r * .66, -h * .9, rub]]; for (let i = 0; i < 5; i++) q(C(k, S[i][0], S[i][1]), C(k, S[i + 1][0], S[i + 1][1]), C(k + 1, S[i + 1][0], S[i + 1][1]), C(k + 1, S[i][0], S[i][1]), rub); for (const s of [1, -1]) { const f = (a, b, c, d, m) => s > 0 ? q(a, b, c, d, m) : q(d, c, b, a, m); f(C(k, r * .56, h * .86 * s), C(k, r * .67, h * .92 * s), C(k + 1, r * .67, h * .92 * s), C(k + 1, r * .56, h * .86 * s), al); f([0, 0, h * .45 * s], C(k, r * .57, h * .45 * s), C(k + 1, r * .57, h * .45 * s), [0, 0, h * .45 * s], dk); } }
    for (let i = 0; i < spokes; i++) for (const s of [1, -1]) { const a = i / spokes * 6.28319, c = Math.cos(a), d = Math.sin(a), w = r * .075, z = h * .84 * s, v = (R, o) => [c * R - d * o, d * R + c * o, z], f = [v(0, -w * 1.5), v(r * .6, -w), v(r * .6, w), v(0, w * 1.5)]; s > 0 ? q(...f, al) : q(...f.reverse(), al); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(A, 1)); g.computeVertexNormals(); return g;
  }
  // split the wheels off a merged vehicle mesh so they can roll and steer
  // the driven vehicle uses the detailed model, with clear glass and a cabin, as soon as it has arrived
  async detail(ti) { const t = this.t.types[ti]; if (!t.f || t.hi) return t.hi; t.hi = 'loading'; try { const { g } = await loadCar(t.f.name, 0); t.hi = instanced(g, t.f.wh, 1, true, t.f.map); t.hi.count = 1; t.hi.setMatrixAt(0, new THREE.Matrix4()); } catch (e) { t.hi = null; console.warn('detail', e); return; } const m = this.cache.get(ti); if (m) { m.root.remove(m.im); m.im = t.hi; m.root.add(m.im); } return t.hi; }
  fleetModel(ti) { const t = this.t.types[ti], root = new THREE.Group(); let im = t.hi && t.hi !== 'loading' ? t.hi : null; if (!im) { im = instanced(t.f.near, t.f.wh, 1, false, t.f.map); im.count = 1; im.setMatrixAt(0, new THREE.Matrix4()); } root.add(im); const o = { root, im, fleet: true, wh: [], half: t.half, hw: t.w, h: t.m.dim[2] }; this.cache.set(ti, o); this.detail(ti); return o; }
  model(ti) {
    if (this.cache.has(ti)) return this.cache.get(ti); if (this.t.types[ti].f) return this.fleetModel(ti); const t = this.t.types[ti], g = solidGeo(this.props, t.m, this.mats), P = g.attributes.position, A = g.attributes.aMat, n = P.count;
    const [xs, r, z, h] = AXLES[t.m.kind], W = [], body = []; xs.forEach((x, i) => (z && !(t.m.kind === 3 && i) ? [1, -1] : [0]).forEach(q => W.push({ r, c: [x, r, q * z], z: h, i: [] })));
    for (let i = 0; i < n; i += 3) { const w = W.find(w => { for (let q = i; q < i + 3; q++) if (Math.hypot(P.getX(q) - w.c[0], P.getY(q) - w.c[1]) > w.r * 1.03 || Math.abs(P.getZ(q) - w.c[2]) > w.z + .03) return false; return true; }); (w ? w.i : body).push(i, i + 1, i + 2); }
    const cut = (I, o) => { const h = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'aMat']) { const a = g.attributes[k], s = a.itemSize, b = new a.array.constructor(I.length * s); I.forEach((v, j) => { for (let q = 0; q < s; q++) b[j * s + q] = a.array[v * s + q]; }); h.setAttribute(k, new THREE.BufferAttribute(b, s, a.normalized)); } if (o) h.translate(-o[0], -o[1], -o[2]); h.computeBoundingSphere(); return h; };
    const root = new THREE.Group(), tilt = new THREE.Group(), mk = (geo, par) => { const m = new THREE.Mesh(geo, this.mat); m.castShadow = m.receiveShadow = true; par.add(m); return m; }; root.add(tilt); mk(cut(body), tilt); const wh = W.map(w => { const p = new THREE.Group(); p.position.set(...w.c); root.add(p); return { p, m: mk(this.wheel(w.r * 1.012, w.z + .02, t.m.kind === 6 ? 7 : t.m.kind > 2 ? 6 : 5), p), r: w.r, front: w.c[0] > 0 }; });
    const o = { root, tilt, wh, half: t.half, hw: t.w, h: t.m.dim[2] }; this.cache.set(ti, o); return o;
  }
  // nearest thing you could get into: moving traffic, vehicles left standing, or parked ones
  find(P, r = 2.4) {
    let b = null, m = r; const T = this.t, seek = (L, kind) => { for (const c of L) { const dx = P.x - c.x, dy = P.y - c.y; if (Math.abs(dx) > 10 || Math.abs(dy) > 10 || Math.abs((c.z || .1) - P.z) > 1.5) continue; const t = T.types[c.t], ca = Math.cos(c.a), sa = Math.sin(c.a), d = Math.hypot(Math.max(0, Math.abs(dx * ca + dy * sa) - t.half), Math.max(0, Math.abs(-dx * sa + dy * ca) - t.w)); if (d < m) { m = d; b = { c, kind, k: t.m.kind }; } } };
    seek(T.left, 'left'); seek(T.cars, 'cars'); seek(T.parked, 'parked'); return b;
  }
  enter(f) {
    const T = this.t, c = f.c, t = T.types[c.t]; if (f.kind === 'parked') { T.parked = T.parked.filter(p => p !== c); T.tick = 0; this.w.free(c.x, c.y, c.a, t.half, t.w); } else if (f.kind === 'left') T.left = T.left.filter(p => p !== c); else T.cars = T.cars.filter(p => p !== c);
    this.mount({ x: c.x, y: c.y, z: c.z || .1, a: c.a, t: c.t, col: c.col, keep: c.keep, dist: c.dist || 0, v: f.kind === 'cars' ? c.v * .5 : 0, was: f.kind === 'cars' }); 
  }
  mount(c) { const m = this.model(c.t), k = this.t.types[c.t].m.kind; this.c = { ...c, vx: Math.cos(c.a) * c.v, vy: Math.sin(c.a) * c.v, len: m.half, hw: m.hw, kind: k, s: SPEC[k], m, steer: 0, roll: 0, pit: 0, spin: 0, shake: 0, thr: 0, slip: 0, hit: 0, still: 0 }; this.scene.add(m.root); this.pose(0); return this.c; }
  leave() {
    const c = this.c; this.scene.remove(c.m.root); const o = { x: c.x, y: c.y, z: c.z, a: c.a, t: c.t, col: c.col, dist: c.dist % 62.83, st: c.steer * .4, len: c.len, hw: c.hw, v: 0, age: 0, keep: c.kind === 8 || c.kind === 10 }; this.t.left.push(o); this.c = null;
    for (const [f, s] of [[.1, 1], [.1, -1], [-1, 0], [1, 0]]) for (const e of [.55, .9, 1.3]) { const l = s * (c.hw + e), q = f * (s ? 1 : c.len + e), x = c.x + Math.cos(c.a) * q - Math.sin(c.a) * l, y = c.y + Math.sin(c.a) * q + Math.cos(c.a) * l; if (this.w.dist(x, y) > .4 || c.z > .7) return [x, y, o]; } return [c.x, c.y, o];
  }
  // thr -1..1, st -1..1 (left is +), hand brake
  update(dt, thr, st, hand, people) {
    const c = this.c, s = c.s, T = this.t, W = this.w; c.hit = 0; c.thr = thr; const N = Math.max(1, Math.ceil(Math.hypot(c.vx, c.vy) * dt / .22)), h = dt / N;
    for (let n = 0; n < N; n++) {
      const ca = Math.cos(c.a), sa = Math.sin(c.a); let v = c.vx * ca + c.vy * sa, l = -c.vx * sa + c.vy * ca; const sf = W.surfaceAt(c.x, c.y), dk = c.z > .3 && W.deck(c.x, c.y, c.z), soft = !dk && Math.abs(c.x) < 512 && Math.abs(c.y) < 512 && (sf < 4 || sf === 12), top = s.top * (soft ? s.off || .38 : 1);
      if (thr > 0) v += (v < 0 ? 13 : s.acc * Math.max(0, 1 - v / top)) * thr * h; else if (thr < 0) v += (v > .3 ? 12 : s.acc * .7 * Math.max(0, 1 + v / 6)) * thr * h; if (!thr) v -= Math.sign(v) * Math.min(Math.abs(v), 1.5 * h); if (v > top) v -= (v - top) * 1.6 * h; if (hand) v -= Math.sign(v) * Math.min(Math.abs(v), 6.5 * h);
      c.steer += (st - c.steer) * (1 - Math.exp(-h * (Math.abs(st) > Math.abs(c.steer) ? 5 : 9))); const mx = .60 / (1 + Math.abs(v) * .085); let yaw = v / s.wb * Math.tan(c.steer * mx); if (hand && Math.abs(v) > 4) yaw *= 1.55; yaw = Math.max(-2.4, Math.min(2.4, yaw)); c.a += yaw * h;
      const g = (hand ? 1.5 : s.grip) * (soft ? s.offgrip || .6 : 1); l *= Math.exp(-g * h); c.slip = Math.abs(l); const cb = Math.cos(c.a), sb = Math.sin(c.a); // momentum carries on while the nose turns
      const ox = v * ca - l * sa, oy = v * sa + l * ca, vf = ox * cb + oy * sb, vl = -ox * sb + oy * cb; c.vx = vf * cb - vl * sb; c.vy = vf * sb + vl * cb; c.x += c.vx * h; c.y += c.vy * h; c.yaw = yaw;
      this.walls(dk);
    }
    for (const o of [...T.cars, ...T.left]) this.bump(o);
    const dk = W.deck(c.x, c.y, c.z), z = dk ? dk[0] : W.height(c.x, c.y), oz = c.z; c.z += (z - c.z) * Math.min(1, dt * 12); const ca = Math.cos(c.a), sa = Math.sin(c.a); c.v = c.vx * ca + c.vy * sa; if (Math.abs(z - oz) > .06 && Math.abs(c.v) > 3 && !dk) c.shake = Math.min(1, c.shake + .25);
    c.dist = (c.dist || 0) + c.v * dt; c.roll += (Math.max(-.8, Math.min(.8, (c.yaw || 0) * c.v * .011 * (TWO(c.kind) ? -3.6 : 1))) - c.roll) * Math.min(1, dt * 7); const acc = (c.v - (c.pv ?? c.v)) / Math.max(dt, .001); c.pv = c.v; c.pit += (Math.max(-.05, Math.min(.05, acc * .0045)) + (dk ? Math.atan2(z - oz, Math.max(.05, Math.abs(c.v) * dt)) * Math.sign(c.v) * .5 : 0) - c.pit) * Math.min(1, dt * 6); c.shake *= Math.exp(-dt * 7); this.pose(dt);
    c.still = Math.abs(c.v) < .5 ? c.still + dt : 0; return c;
  }
  walls(dk) {
    const c = this.c, W = this.w, ca = Math.cos(c.a), sa = Math.sin(c.a);
    if (dk) { const e = dk[1] - c.hw; if (e < 0) { const nx = -Math.sin(dk[2]) * dk[3], ny = Math.cos(dk[2]) * dk[3]; c.x += nx * -e; c.y += ny * -e; this.stop(nx, ny, 0); } return; }
    const n = Math.ceil(c.len / c.hw), rr = c.hw * .8; for (let i = 0; i <= n; i++) { const f = (c.len - rr) * (i / n * 2 - 1), px = c.x + ca * f, py = c.y + sa * f, d = W.dist(px, py); if (d > rr) continue; const g = W.grad(px, py), k = Math.min(.35, rr - d); c.x += g[0] * k; c.y += g[1] * k; this.stop(g[0], g[1], f * (ca * g[1] - sa * g[0])); }
    for (const [f, l] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [.4, 1], [.4, -1], [-.4, 1], [-.4, -1]]) { const lf = f * (c.len - .1), ll = l * (c.hw - .12), px = c.x + ca * lf - sa * ll, py = c.y + sa * lf + ca * ll, d = W.dist(px, py); if (d > .12) continue; const g = W.grad(px, py), k = Math.min(.35, .12 - d); c.x += g[0] * k; c.y += g[1] * k; this.stop(g[0], g[1], lf * (ca * g[1] - sa * g[0]) - ll * (ca * g[0] + sa * g[1])); }
  }
  stop(nx, ny, arm) { const c = this.c, vn = c.vx * nx + c.vy * ny; if (vn >= 0) return; c.vx -= nx * vn * 1.15; c.vy -= ny * vn * 1.15; c.vx *= .985; c.vy *= .985; c.a += Math.max(-.02, Math.min(.02, arm * -vn * .0016)); c.hit = Math.max(c.hit, -vn); if (-vn > 1.5) c.shake = Math.min(1.4, -vn * .12); }
  bump(o) {
    const c = this.c; if (Math.abs(o.x - c.x) > 13 || Math.abs(o.y - c.y) > 13 || Math.abs((o.z || .1) - c.z) > 2) return; const ow = o.hw || 1, K = (q, w) => { const n = Math.max(1, Math.ceil(q.len / w)), R = []; for (let i = 0; i < n; i++) { const f = n > 1 ? (q.len - w) * (i / (n - 1) * 2 - 1) : 0; R.push([q.x + Math.cos(q.a) * f, q.y + Math.sin(q.a) * f]); } return R; };
    for (const a of K(c, c.hw)) for (const b of K(o, ow)) { const dx = a[0] - b[0], dy = a[1] - b[1], d = Math.hypot(dx, dy) || .01, m = c.hw + ow; if (d >= m) continue; const nx = dx / d, ny = dy / d; c.x += nx * (m - d); c.y += ny * (m - d); if (o.wait !== undefined) { o.stun = 1.6; o.v *= .3; } this.stop(nx, ny, 0); }
  }
  pose(dt) { const c = this.c, m = c.m, j = c.shake * .02; if (m.fleet) { const A = m.im.geometry.attributes, q = this.t.colour(this.t.types[c.t], c), lean = TWO(c.kind); m.root.rotation.order = 'YXZ'; m.root.position.set(c.x, c.z + (Math.random() - .5) * j, -c.y); m.root.rotation.set(lean ? c.roll : 0, c.a, 0); A.aSp.setXYZW(0, (c.dist || 0) % 62.83, c.steer * .5, lean ? 0 : c.roll, c.pit); A.aCol.setXYZW(0, q[0], q[1], q[2], c.thr < 0 && c.v > .5 ? 2 : 1); A.aSp.needsUpdate = A.aCol.needsUpdate = true; return; } m.root.position.set(c.x, c.z + (Math.random() - .5) * j, -c.y); m.root.rotation.y = c.a; if (c.kind === 6) { m.root.rotation.order = 'YXZ'; m.root.rotation.x = c.roll; } else m.tilt.rotation.x = c.roll; m.tilt.rotation.z = c.pit + (Math.random() - .5) * j * .3; for (const w of m.wh) { w.m.rotation.z -= (c.v || 0) * dt / w.r; w.p.rotation.y = w.front ? c.steer * .45 : 0; } }
}
