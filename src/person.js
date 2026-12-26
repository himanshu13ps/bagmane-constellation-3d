// The walker: a skinned figure lofted from cross-sections, with a procedural walk and run cycle.
import * as THREE from 'three';
import { patch } from './shaders.js';

const J = { hips: [0, .94, 0], spine: [0, 1.08, -.01], chest: [0, 1.27, -.015], neck: [0, 1.49, -.01], head: [0, 1.57, .005] };
for (const [s, k] of [['L', 1], ['R', -1]]) Object.assign(J, { ['arm' + s]: [.185 * k, 1.43, -.01], ['fore' + s]: [.215 * k, 1.155, -.015], ['hand' + s]: [.225 * k, .905, .01], ['leg' + s]: [.092 * k, .91, 0], ['shin' + s]: [.098 * k, .50, .005], ['foot' + s]: [.100 * k, .095, -.015] });
const PARENT = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', armL: 'chest', armR: 'chest', foreL: 'armL', foreR: 'armR', handL: 'foreL', handR: 'foreR', legL: 'hips', legR: 'hips', shinL: 'legL', shinR: 'legR', footL: 'shinL', footR: 'shinR' };
const NAMES = Object.keys(J), ID = Object.fromEntries(NAMES.map((n, i) => [n, i]));

class Loft {
  constructor(q = 1) { this.q = q; this.t = []; this.parts = new Map(); this.p = []; this.i = []; this.w = []; this.j = []; this.c = []; this.r = []; }
  // rings: [{c:[x,y,z], a, b, w:[[bone,weight]..], pow}], a = half-width, b = half-depth
  tube(rings, col, rough, n = 18, cap0 = true, cap1 = true, shape) {
    n = Math.max(6, Math.round(n * this.q));
    const base = this.p.length / 3;
    rings.forEach((r, k) => { for (let q = 0; q < n; q++) { const t = q / n * Math.PI * 2; let x = Math.cos(t), z = Math.sin(t); const e = r.pow || 1; x = Math.sign(x) * Math.abs(x) ** e * r.a; z = Math.sign(z) * Math.abs(z) ** e * r.b; let v = [r.c[0] + x, r.c[1], r.c[2] + z]; if (shape) v = shape(v, t, k); this.push(v, r.w, col, rough); } });
    for (let k = 0; k < rings.length - 1; k++) for (let q = 0; q < n; q++) { const a = base + k * n + q, b = base + k * n + (q + 1) % n, c = a + n, d = b + n; this.i.push(a, b, d, a, d, c); }
    const up = rings[rings.length - 1].c[1] > rings[0].c[1]; if (!up) for (let q = this.i.length - (rings.length - 1) * n * 6; q < this.i.length; q += 3)[this.i[q], this.i[q + 1]] = [this.i[q + 1], this.i[q]];
    const cap = (k, f) => { const r = rings[k], m = this.p.length / 3; this.push([...r.c], r.w, col, rough); for (let q = 0; q < n; q++) { const a = base + k * n + q, b = base + k * n + (q + 1) % n; f ? this.i.push(m, b, a) : this.i.push(m, a, b); } }; if (cap0) cap(0, up); if (cap1) cap(rings.length - 1, !up); 
    // tubes are wound so that faces point outwards for upward lofts
    for (let q = 0; q < 0; q++);
  }
  push(v, w, c, r) { this.p.push(...v); const W = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4); while (W.length < 4) W.push(['hips', 0]); const s = W.reduce((a, b) => a + b[1], 0) || 1; this.j.push(...W.map(x => ID[x[0]])); this.w.push(...W.map(x => x[1] / s)); this.c.push(...c); this.r.push(r); this.t.push(this.parts.get(c) || 0); }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.j, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.w, 4)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aRough', new THREE.Float32BufferAttribute(this.r, 1)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.t, 1)); g.setIndex(this.i); g.computeVertexNormals(); return g;
  }
}
const lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const col = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export class Person {
  constructor({ detail = 1, kurta = false } = {}) {
    const L = new Loft(detail), skin = col('#8a5a3c'), shirt = col('#d9dee3'), trouser = col('#232a38'), shoe = col('#e8e6e0'), sole = col('#b9b4a8'), hair = col('#15110f'), bag = col('#1d3a34'), bag2 = col('#16201f'), belt = col('#2a1c14');
    [[skin, 1], [shirt, 2], [trouser, 3], [hair, 4], [bag, 5], [bag2, 5]].forEach(([c, i]) => L.parts.set(c, i));
    const ring = (x, y, z, a, b, w, pow) => ({ c: [x, y, z], a, b, w, pow });
    // torso and shirt
    const tw = y => { const s = sm(1.0, 1.14, y), c = sm(1.14, 1.32, y); return [['hips', 1 - s], ['spine', s * (1 - c)], ['chest', s * c]]; };
    L.tube([[.958, .150, .106], [.966, .161, .115], [1.0, .161, .114], [1.08, .156, .107], [1.16, .163, .110], [1.25, .175, .118], [1.33, .184, .121], [1.39, .185, .115], [1.435, .168, .100], [1.468, .125, .082], [1.49, .078, .066], [1.505, .066, .062]].map(([y, a, b]) => ring(0, y, -.008 + (y > 1.2 ? -.006 : 0), a, b, tw(y), .88)), shirt, .85, 26);
    L.tube([[1.495, .064, .060], [1.522, .064, .061], [1.524, .058, .055]].map(([y, a, b]) => ring(0, y, -.008, a, b, [['neck', .5], ['chest', .5]])), shirt, .85, 20, false, false);          // collar
    L.tube([[.930, .161, .1155], [.962, .161, .1155]].map(([y, a, b]) => ring(0, y, -.008, a, b, [['hips', 1]], .88)), belt, .5, 26, false, false);
    L.tube([[.80, .118, .098], [.86, .152, .112], [.92, .158, .113], [.955, .156, .111]].map(([y, a, b]) => ring(0, y, -.006, a, b, [['hips', 1]], .9)), trouser, .9, 26);
    if (kurta) { L.tube([[1.02, .163, .117], [.95, .172, .125], [.86, .182, .134], [.75, .192, .146], [.64, .200, .158], [.575, .204, .164]].map(([y, a, b]) => { const h = sm(.62, .98, y); return ring(0, y, -.004, a, b, [['hips', .25 + .75 * h], ['legL', (1 - h) * .375], ['legR', (1 - h) * .375]], .92); }), shirt, .85, 26, false, false);
      L.tube([[1.80, .060, .050, -.040], [1.70, .084, .050, -.066], [1.58, .088, .044, -.080], [1.46, .096, .036, -.098], [1.36, .088, .028, -.122], [1.27, .050, .016, -.130]].map(([y, a, b, z]) => ring(0, y, z, a, b, [['head', sm(1.38, 1.62, y)], ['chest', 1 - sm(1.38, 1.62, y)]])), hair, .6, 18); }
    // neck and head
    L.tube([[1.47, .054, .056], [1.53, .050, .053], [1.60, .050, .056]].map(([y, a, b]) => ring(0, y, -.004, a, b, [['neck', 1 - sm(1.5, 1.6, y)], ['head', sm(1.5, 1.6, y)]])), skin, .6, 18, false, false);
    const H = [[1.555, .026, .034, .042], [1.568, .044, .056, .034], [1.59, .056, .076, .020], [1.62, .064, .088, .010], [1.66, .070, .094, .004], [1.70, .073, .097, 0], [1.74, .072, .096, -.003], [1.775, .064, .086, -.006], [1.80, .046, .064, -.009], [1.814, .020, .030, -.010]];
    L.tube(H.map(([y, a, b, z]) => ring(0, y, z, a, b, [['head', 1]])), skin, .55, 26, true, true, (v, t, k) => { const f = Math.max(0, Math.sin(t)); if (v[1] > 1.625 && v[1] < 1.68) v[2] += .022 * f ** 30; if (v[1] > 1.69 && v[1] < 1.73) v[2] -= .006 * f ** 4; return v; });
    L.tube([[1.60, .066, .058, -.042], [1.65, .074, .070, -.036], [1.70, .079, .083, -.024], [1.74, .080, .098, -.010], [1.785, .073, .096, -.007], [1.815, .054, .074, -.009], [1.832, .024, .036, -.011]].map(([y, a, b, z]) => ring(0, y, z, a, b, [['head', 1]])), hair, .7, 26);
    for (const k of [1, -1]) { L.tube([[1.625, .008, .014], [1.645, .013, .021], [1.672, .013, .022], [1.69, .007, .013]].map(([y, a, b]) => ring(.074 * k, y, -.006, a, b, [['head', 1]])), skin, .55, 10); L.tube([[1.688, .004, .002], [1.694, .009, .004], [1.70, .004, .002]].map(([y, a, b]) => ring(.027 * k, y, .092, a, b, [['head', 1]])), hair, .2, 8); }
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      const A = J['arm' + s], F = J['fore' + s], Hd = J['hand' + s], G = J['leg' + s], S = J['shin' + s], Ft = J['foot' + s];
      const at = (P, Q, t) => P.map((v, i) => lerp(v, Q[i], t));
      const aw = y => { const e = sm(F[1] + .05, F[1] - .05, y), h = sm(Hd[1] + .03, Hd[1] - .02, y), c = sm(A[1] - .07, A[1] + .035, y) * .65; return [['chest', c], ['arm' + s, (1 - c) * (1 - e)], ['fore' + s, e * (1 - h)], ['hand' + s, h]]; };
      const line = y => y > F[1] ? at(A, F, (A[1] - y) / (A[1] - F[1])) : at(F, Hd, (F[1] - y) / (F[1] - Hd[1]));
      const arm = (L0, c, r, n, ...cap) => L.tube(L0.map(([y, a, b]) => { const p = line(y); return ring(p[0], y, p[2], a, b, aw(y)); }), c, r, n, ...cap);
      arm([[1.468, .030, .046], [1.45, .050, .060], [1.42, .057, .064], [1.36, .058, .062], [1.28, .055, .058], [1.21, .055, .057], [1.195, .054, .056]], shirt, .85, 16, true, false);
      arm([[1.23, .042, .044], [1.155, .039, .041], [1.09, .041, .042], [1.02, .037, .037], [.95, .029, .031], [.905, .026, .031]], skin, .6, 14);
      arm([[.912, .024, .031], [.885, .024, .040], [.855, .023, .044], [.825, .020, .042], [.79, .016, .036], [.755, .011, .026], [.745, .006, .012]], skin, .6, 12);
      L.tube([[.875, .010, .012], [.845, .012, .013], [.815, .010, .011], [.80, .005, .006]].map(([y, a, b], i) => ring(Hd[0] - .012 * k, y, Hd[2] + .040 + i * .008, a, b, [['hand' + s, 1]])), skin, .6, 8);
      if (s === 'L') arm([[.945, .034, .036], [.925, .034, .036]], col('#111111'), .3, 14, true, true);             // watch
      const lw = y => { const h = sm(.86, .96, y), n = sm(S[1] + .07, S[1] - .07, y), f = sm(.10, .05, y); return [['hips', h * .5], ['leg' + s, (1 - h * .5) * (1 - n)], ['shin' + s, n * (1 - f)], ['foot' + s, n * f]]; };
      const ll = y => y > S[1] ? at(G, S, (G[1] - y) / (G[1] - S[1])) : at(S, Ft, (S[1] - y) / (S[1] - Ft[1]));
      L.tube([[.93, .070, .100], [.87, .084, .103], [.80, .085, .097], [.70, .078, .088], [.60, .069, .077], [.53, .063, .070], [.50, .062, .069], [.45, .062, .069], [.36, .060, .066], [.26, .056, .061], [.16, .054, .060], [.085, .056, .066]].map(([y, a, b]) => { const p = ll(y); return ring(p[0], y, p[2] - (y < .45 && y > .2 ? .008 : 0), a, b, lw(y)); }), trouser, .9, 18);
      // trainers: lofted along the foot
      const fr = [[-.075, .030, .030, .045], [-.055, .038, .052, .058], [0, .040, .058, .062], [.06, .044, .040, .046], [.11, .048, .031, .037], [.155, .044, .026, .031], [.185, .028, .020, .025], [.195, .010, .010, .016]], n = 14, base = L.p.length / 3;
      fr.forEach(([z, a, b, y]) => { for (let q = 0; q < n; q++) { const t = q / n * Math.PI * 2; let yy = y + Math.sin(t) * b; yy = Math.max(yy, .012); L.push([Ft[0] + Math.cos(t) * a, yy, Ft[2] + z], [['foot' + s, 1]], yy < .034 ? sole : shoe, .7); } });
      for (let r = 0; r < fr.length - 1; r++) for (let q = 0; q < n; q++) { const a = base + r * n + q, b = base + r * n + (q + 1) % n; L.i.push(a, b, a + n, b, b + n, a + n); }
    }
    // office backpack with straps, plus an ID lanyard
    L.tube([[1.03, .115, .050], [1.045, .138, .068], [1.10, .145, .078], [1.22, .146, .080], [1.34, .138, .072], [1.41, .112, .054], [1.43, .070, .030]].map(([y, a, b]) => ring(0, y, -.185, a, b, [['chest', .75], ['spine', .25]], .55)), bag, .8, 24);
    L.tube([[1.07, .100, .024], [1.08, .112, .036], [1.20, .112, .038], [1.215, .100, .024]].map(([y, a, b]) => ring(0, y, -.262, a, b, [['chest', .75], ['spine', .25]], .55)), bag2, .8, 20);
    for (const k of [1, -1]) { const P = [[.085, 1.40, -.135], [.092, 1.462, -.075], [.095, 1.478, -.01], [.098, 1.44, .062], [.105, 1.36, .100], [.115, 1.26, .108], [.135, 1.16, .085], [.155, 1.09, .01], [.140, 1.06, -.10]]; const base = L.p.length / 3; P.forEach(([x, y, z]) => { for (const o of [-.019, .019]) { const l = Math.hypot(x, z + .01) || 1, e = .008; L.push([(x + o) * k + x / l * e * k, y + e * .6, z + z / l * e], [['chest', .8], ['spine', .2]], bag2, .8); } }); for (let r = 0; r < P.length - 1; r++) { const a = base + r * 2; L.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    { const y = '#ffc72c', c = col(y); for (const k of [1, -1]) { const P = [[.062, 1.505, .02], [.050, 1.44, .086], [.026, 1.32, .121], [.004, 1.20, .122]], base = L.p.length / 3; P.forEach(([x, Y, z]) => { for (const o of [-.006, .006]) L.push([x * k + o, Y, z + .004], [['chest', 1]], c, .7); }); for (let r = 0; r < P.length - 1; r++) { const a = base + r * 2; L.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a, a + 2, a + 1, a + 1, a + 2, a + 3); } } L.tube([[1.12, .027, .002], [1.20, .027, .002]].map(([Y, a, b]) => ring(0, Y, .122, a, b, [['chest', .6], ['spine', .4]], .3)), col('#f4f4f2'), .4, 12); }
    const g = L.build();
    const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'person', vert: 'attribute float aRough;varying float vRg;', vertMain: 'vRg=aRough;', frag: 'varying float vRg;', rough: 'roughnessFactor=vRg;' });
    const bones = NAMES.map(n => { const b = new THREE.Bone(); b.name = n; return b; }); NAMES.forEach((n, i) => { const p = PARENT[n], o = J[n], q = p ? J[p] : [0, 0, 0]; bones[i].position.set(o[0] - q[0], o[1] - q[1], o[2] - q[2]); if (p) bones[ID[p]].add(bones[i]); });
    const m = this.mesh = new THREE.SkinnedMesh(g, mat); m.add(bones[0]); m.bind(new THREE.Skeleton(bones)); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; this.b = Object.fromEntries(NAMES.map((n, i) => [n, bones[i]])); this.root = new THREE.Group(); this.root.add(m); this.phase = 0; this.amt = 0; this.run = 0; this.t = 0;
  }
  // seated: 'car' style chair pose for the auto and the scooter
  sit(steer = 0) { this.animate(0, 0); const b = this.b; for (const [s, k] of [['L', 1], ['R', -1]]) { b['leg' + s].rotation.x = -1.42; b['leg' + s].rotation.z = k * .13; b['shin' + s].rotation.x = 1.36; b['foot' + s].rotation.x = .05; b['arm' + s].rotation.x = -.86 + k * steer * .22; b['arm' + s].rotation.z = k * .10; b['fore' + s].rotation.x = -.42; } b.hips.position.y = .94; b.spine.rotation.x = .03; b.head.rotation.x = 0; b.head.rotation.y = steer * .35; }
  // v: ground speed in m/s
  animate(dt, v) {
    this.b.head.rotation.y = 0;
    this.t += dt; const b = this.b, target = Math.min(1, v / 1.3), r = sm(2.6, 4.6, v); this.amt += (target - this.amt) * Math.min(1, dt * 9); this.run += (r - this.run) * Math.min(1, dt * 6); const a = this.amt, k = this.run;
    const stride = lerp(1.45, 2.5, k); this.phase += dt * v / stride * Math.PI * 2; const p = this.phase;
    for (const [s, o] of [['L', 0], ['R', Math.PI]]) {
      const q = p + o, sw = Math.sin(q);
      const hip = (sw * lerp(.44, .78, k) + lerp(.04, .22, k)) * a;                               // + is forward
      const bend = Math.max(0, Math.sin(q + 1.05 + Math.PI * .5 - 1.35)); const load = Math.max(0, Math.sin(q - .15)) * Math.max(0, Math.cos(q - .2));
      const knee = (.06 + Math.pow(Math.max(0, Math.cos(q + .25)), lerp(2.3, 1.6, k)) * lerp(.92, 1.75, k) + load * lerp(.22, .5, k)) * a;
      b['leg' + s].rotation.x = -hip; b['shin' + s].rotation.x = knee; b['foot' + s].rotation.x = (hip * .5 - knee * .32 + (.25 * Math.max(0, -Math.sin(q - .5))) + .02) * a;
      b['leg' + s].rotation.z = (s === 'L' ? 1 : -1) * .012;
      const g = Math.sin(q + Math.PI) * lerp(.36, .75, k) * a, sg = s === 'L' ? 1 : -1; b['arm' + s].rotation.x = -g + .03 + Math.sin(this.t * 1.1 + o) * .012; b['arm' + s].rotation.z = sg * lerp(.085, .16, k); b['fore' + s].rotation.x = -(.16 + lerp(.20, 1.35, k) * a + Math.max(0, g) * .45); b['hand' + s].rotation.z = -sg * .06;
    }
    if (this.carry) for (const [s, k] of [['L', 1], ['R', -1]]) { b['arm' + s].rotation.x = -.42; b['arm' + s].rotation.z = -k * .02; b['fore' + s].rotation.x = -1.12; }
    const bob = Math.cos(p * 2) * lerp(.018, .035, k) * a; b.hips.position.y = J.hips[1] - .010 * a - .03 * k * a + bob; b.hips.position.x = Math.sin(p) * -.014 * a; b.hips.rotation.y = Math.sin(p) * .10 * a; b.hips.rotation.z = Math.sin(p) * .025 * a;
    b.spine.rotation.x = lerp(.02, .13, k) * a; b.chest.rotation.y = -Math.sin(p) * .15 * a; b.chest.rotation.x = Math.sin(this.t * 1.5) * .008 + .02; b.neck.rotation.y = Math.sin(p) * .05 * a; b.head.rotation.x = -lerp(.02, .10, k) * a;
  }
}
