// Loads the compact campus files and turns them into meshes. File space is metres: x east, y north, z up.
import * as THREE from 'three';
import { U, cladding, glass, ground, patch } from './shaders.js';

const T = { int8: Int8Array, uint8: Uint8Array, int16: Int16Array, int32: Int32Array, float32: Float32Array };
export async function load(url, onBytes) {
  const res = await fetch(url); if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const parts = []; const rd = res.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes && onBytes(value.length); }
  let buf = await new Blob(parts).arrayBuffer(); const h = new Uint8Array(buf, 0, 2);
  if (h[0] === 0x1f && h[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const jl = new DataView(buf).getUint32(0, true); const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jl))); const base = 4 + jl;
  head.get = ([o, len, t]) => new T[t](buf, base + o, len); return head;
}
export const undelta = (a, n, ch) => { for (let c = 0; c < ch; c++) { let s = 0; for (let i = c * n, e = i + n; i < e; i++) { s += a[i]; a[i] = s; } } return a; };

const quadIndex = new Map();
function qIndex(n) {               // shared index buffers, by power-of-two size
  let k = 256; while (k < n) k *= 2;
  if (!quadIndex.has(k)) { const I = k * 4 > 65535 ? new Uint32Array(k * 6) : new Uint16Array(k * 6); for (let i = 0, j = 0, v = 0; i < k; i++, v += 4) { I[j++] = v; I[j++] = v + 1; I[j++] = v + 2; I[j++] = v; I[j++] = v + 2; I[j++] = v + 3; } quadIndex.set(k, new THREE.BufferAttribute(I, 1)); }
  return quadIndex.get(k);
}
export function quads(head, part) {
  const n = part.n, N = n * 4, v = undelta(head.get(part.v), N, 5), m = head.get(part.m), r = head.get(part.r), c = head.get(part.c);
  const pos = new Int16Array(N * 4), nor = new Int8Array(N * 4), uv = new Int16Array(N * 2), meta = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) { pos[i * 4] = v[i]; pos[i * 4 + 1] = v[2 * N + i]; pos[i * 4 + 2] = -v[N + i]; uv[i * 2] = v[3 * N + i]; uv[i * 2 + 1] = v[4 * N + i]; }
  for (let q = 0; q < n; q++) {
    const a = q * 16, k = q * 4; let ax = pos[a + 4] - pos[a], ay = pos[a + 5] - pos[a + 1], az = pos[a + 6] - pos[a + 2], bx = pos[a + 8] - pos[a], by = pos[a + 9] - pos[a + 1], bz = pos[a + 10] - pos[a + 2];
    if (!ax && !ay && !az) { ax = bx; ay = by; az = bz; bx = pos[a + 12] - pos[a]; by = pos[a + 13] - pos[a + 1]; bz = pos[a + 14] - pos[a + 2]; }
    let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = 127 / (Math.hypot(x, y, z) || 1); x *= l; y *= l; z *= l;
    const wide = Math.max(Math.abs(uv[k * 2 + 2] - uv[k * 2]), 0) > 300 ? 1 : 0;
    for (let j = 0; j < 4; j++) { const o = (k + j) * 4; nor[o] = x; nor[o + 1] = y; nor[o + 2] = z; meta[o] = m[q]; meta[o + 1] = r[q]; meta[o + 2] = c[q]; meta[o + 3] = wide; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 4)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));
  g.setIndex(qIndex(n)); g.setDrawRange(0, n * 6); return g;
}
export class World {
  constructor(scene) { this.scene = scene; this.static = new THREE.Group(); scene.add(this.static); this.clad = cladding(); this.glass = glass(); this.glass.side = THREE.FrontSide; this.tiles = new Map(); }
  addChunk(head, h, parent = this.static) {
    const out = [];
    for (const k of ['opaque', 'glass']) {
      if (!h[k]) continue; const g = quads(head, h[k]); const [a, b] = [h.lo, h.hi];
      const box = new THREE.Box3(new THREE.Vector3(a[0], a[2], -b[1]).multiplyScalar(100), new THREE.Vector3(b[0], b[2], -a[1]).multiplyScalar(100)); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, k === 'glass' ? this.glass : this.clad); m.position.set(h.o[0], 0, -h.o[1]); m.scale.setScalar(.01); m.matrixAutoUpdate = false; m.updateMatrix(); m.updateMatrixWorld(true);
      m.castShadow = k === 'opaque' && h.name !== 'far'; m.receiveShadow = k === 'opaque'; m.name = h.name; if (k === 'glass') m.userData.glass = 1; if (h.name === 'far') m.userData.far = 1; parent.add(m); out.push(m);
    }
    return out;
  }
  init(core, tex) {
    this.core = core; const M = core.mats, W = 128, d = new Float32Array(W * 3 * 4);
    M.forEach((m, i) => { d.set([...m.col, m.type], i * 4); d.set([m.rough, m.metal, m.var, m.emit], (W + i) * 4); d.set([m.pw, m.ph, m.off, m.joint], (2 * W + i) * 4); });
    const mk = (a, w, h) => { const t = new THREE.DataTexture(a, w, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
    U.uMats.value = mk(d, W, 3); const p = new Float32Array(256 * 4); core.pal.forEach((c, i) => p.set([...c, 1], i * 4)); U.uPal.value = mk(p, 256, 1);
    for (const h of core.chunks) { const ms = this.addChunk(core, h); if (h.tile) { const t = this.tiles.get(h.tile) || { lite: [], full: null }; t.lite.push(...ms); this.tiles.set(h.tile, t); } }
    for (const f of core.full) Object.assign(this.tiles.get(f.key) || this.tiles.set(f.key, { lite: [] }).get(f.key), { file: f.f, c: f.c });
    this.buildGround(core, tex);
    this.half = core.half; const n = this.n = core.half * 4; this.surf = core.get(core.surf); const s = this.sdf = core.get(core.sdf).slice(); const w = core.half * 2 * 1;
    this.w = Math.round(Math.sqrt(s.length)); for (let y = 0; y < this.w; y++) { let a = 0; for (let x = 0; x < this.w; x++) { a = (a + s[y * this.w + x]) & 255; s[y * this.w + x] = a; } }
    const st = this.surfTex = new THREE.DataTexture(this.surf, this.w, this.w, THREE.RedFormat, THREE.UnsignedByteType); st.needsUpdate = true;
  }
  buildGround(core, t) {
    const mats = {
      base: ground({ a: t.grass, b: t.dirt }, { scale: 4, tint: [.56, .74, .48], sat: .8, second: 9, key: 'base' }), dirt: ground({ a: t.dirt, b: t.grass }, { scale: 9, tint: [.95, .86, .74], second: 5, key: 'dirt' }),
      grass: ground({ a: t.grass }, { scale: 3, tint: [.50, .80, .46], sat: .9, key: 'grass' }), forest: ground({ a: t.forest, b: t.grass }, { scale: 4, tint: [.62, .72, .52], second: 3, key: 'forest' }),
      parking: ground({ a: t.concrete }, { scale: 6, tint: [.7, .7, .7], sat: .5, key: 'park' }), plaza: ground({ a: t.plaza, n: t.plaza_n }, { scale: 2.8, tint: [1.0, .94, .88], sat: .6, rough: .85, key: 'plaza' }),
      walk: ground({ a: t.walk, n: t.walk_n }, { scale: 2.6, tint: [.92, .89, .86], sat: .7, key: 'walk' }), road: ground({ a: t.asphalt, n: t.asphalt_n }, { scale: 4.5, tint: [.62, .63, .65], sat: .5, rough: .9, key: 'road' })
    };
    mats.foot = mats.walk; mats.median = mats.grass;
    const flat = (c, r) => { return patch(new THREE.MeshStandardMaterial({ color: new THREE.Color(...c), roughness: r }), { key: 'flat' }); };
    mats.pitch = ground({ a: t.concrete }, { scale: 6, tint: [.12, .42, .20], sat: .2, key: 'pitch' });
    mats.pool = flat([.03, .42, .52], .05); mats.water = flat([.02, .05, .04], .05);
    const add = (geo, mat, z) => { const m = new THREE.Mesh(geo, mat); m.position.y = z; m.matrixAutoUpdate = false; m.updateMatrix(); m.receiveShadow = true; m.userData.ground = 1; this.static.add(m); return m; };
    add(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), mats.base, 0);
    for (const g of core.ground) {
      const n = g.n, v = undelta(core.get(g.v).slice(), n, 2), I = core.get(g.i), p = new Float32Array(n * 3), nr = new Int8Array(n * 4), ix = n > 65535 ? new Uint32Array(I.length) : new Uint16Array(I.length);
      for (let i = 0; i < n; i++) { p[i * 3] = v[i] * .01; p[i * 3 + 2] = -v[n + i] * .01; nr[i * 4 + 1] = 127; } let s = 0; for (let i = 0; i < I.length; i++) { s += I[i]; ix[i] = s; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nr, 4, true)); geo.setIndex(new THREE.BufferAttribute(ix, 1));
      const m = add(geo, mats[g.k], g.z); m.frustumCulled = false;
    }
  }
  // distance to the nearest obstacle in metres (negative inside), bilinear
  dist(x, y) {
    const w = this.w, fx = (x + this.half) * 2 - .5, fy = (y + this.half) * 2 - .5; if (fx < 1 || fy < 1 || fx > w - 2 || fy > w - 2) return -1;
    const i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, s = this.sdf, k = j * w + i; return (((s[k] * (1 - a) + s[k + 1] * a) * (1 - b) + (s[k + w] * (1 - a) + s[k + w + 1] * a) * b) - 128) / 24;
  }
  grad(x, y) { const e = .4, gx = this.dist(x + e, y) - this.dist(x - e, y), gy = this.dist(x, y + e) - this.dist(x, y - e), l = Math.hypot(gx, gy) || 1; return [gx / l, gy / l]; }
  surfaceAt(x, y) { const i = Math.floor((x + this.half) * 2), j = Math.floor((y + this.half) * 2); return i < 0 || j < 0 || i >= this.w || j >= this.w ? 0 : this.surf[j * this.w + i]; }
  height(x, y) { return this.core.surfZ[this.surfaceAt(x, y)]; }
  // swap in detailed houses around the walker
  stream(x, y, R, onChange) {
    for (const t of this.tiles.values()) {
      if (!t.file) continue; const d = Math.hypot(t.c[0] - x, t.c[1] - y);
      if (d < R && !t.full && !t.busy) { t.busy = 1; load('data/' + t.file).then(h => { t.full = h.chunks.flatMap(c => this.addChunk(h, c)); t.show = null; onChange && onChange(); }).catch(() => { setTimeout(() => t.busy = 0, 5000); }); }
      if (t.full) { const show = d < R * 1.15; if (show !== t.show) { t.show = show; t.full.forEach(m => m.visible = show); t.lite.forEach(m => m.visible = !show); } }
    }
  }
}
