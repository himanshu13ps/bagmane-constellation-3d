// People: downloaded characters rebound to 21 plain bones, moved by motion capture clips. See data/CREDITS.md.
import * as THREE from 'three';
import { patch } from './shaders.js';
// data files carry the release of the script that asks for them, so an old copy is never mixed in
const REL = new URL(import.meta.url).search;
export async function bin(url, tick) {       // gzip file: length, JSON header, then typed arrays read in order
  const r = await fetch(url + REL); if (!r.ok) throw new Error(url); const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); tick && tick(b.byteLength * .5); const n = new DataView(b).getUint32(0, true); let o = 4 + n; return { h: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), take: (T, k) => { o = Math.ceil(o / T.BYTES_PER_ELEMENT) * T.BYTES_PER_ELEMENT; const a = new T(b, o, k); o += a.byteLength; return a; }, align: () => { o = Math.ceil(o / 4) * 4; } };
}
export async function loadMotion() { const f = await bin('data/motion.bin'), B = f.h.bones.length, M = { bones: f.h.bones, par: f.h.parents }; for (const c of f.h.clips) { const q = f.take(Int16Array, c.n * B * 4), p = f.take(Int16Array, c.n * 3); if ((q.length + p.length) % 2) f.take(Int16Array, 1); M[c.name] = { ...c, q: Float32Array.from(q, v => v / 32767), p: Float32Array.from(p, v => v / 8192) }; } return M; }
export async function loadBody(name, lod, map) {
  const f = await bin(`data/v/p_${name}_${lod}.bin`), { n, i } = f.h, P = f.take(Int16Array, n * 3), uv = f.take(Uint16Array, n * 2), N = f.take(Int8Array, n * 3), S = f.take(Uint8Array, n * 9); f.align(); const I = f.take(Uint16Array, i), g = new THREE.BufferGeometry(), nn = new Int8Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), pt = new Float32Array(n);
  for (let k = 0; k < n; k++) { nn.set(N.subarray(k * 3, k * 3 + 3), k * 4); pt[k] = S[k * 9]; si.set(S.subarray(k * 9 + 1, k * 9 + 5), k * 4); sw.set(S.subarray(k * 9 + 5, k * 9 + 9), k * 4); }
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P, v => v / 8000), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setAttribute('aPart', new THREE.BufferAttribute(pt, 1)); g.setIndex(new THREE.BufferAttribute(I, 1)); return { g, rest: f.h.rest, fix: f.h.fix, map, name };
}
const Qa = new THREE.Quaternion(), Qb = new THREE.Quaternion(), Qc = new THREE.Quaternion(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), ID = new THREE.Quaternion(), sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export class Pose {      // world turn of every bone, plus where the hips are
  constructor(body, M) { this.M = M; this.body = body; this.q = M.bones.map(() => new THREE.Quaternion()); this.id = Object.fromEntries(M.bones.map((b, i) => [b, i])); this.hip = new THREE.Vector3(); this.leg = body.rest[this.id.legL][1] - body.rest[this.id.footL][1]; }
  clear() { this.w = 0; this.hip.set(0, 0, 0); }
  add(c, t, w) { // t: 0..1 round the clip
    if (w < .002) return; const f = (t - Math.floor(t)) * c.n, i = Math.floor(f) % c.n, j = (i + 1) % c.n, k = f - Math.floor(f), B = this.q.length; this.w += w; const r = w / this.w; for (let b = 0; b < B; b++) { Qa.fromArray(c.q, (i * B + b) * 4); Qb.fromArray(c.q, (j * B + b) * 4); Qa.slerp(Qb, k); this.w === w ? this.q[b].copy(Qa) : this.q[b].slerp(Qa, r); } for (let a = 0; a < 3; a++) { const v = c.p[i * 3 + a] * (1 - k) + c.p[j * 3 + a] * k; this.hip.setComponent(a, this.hip.getComponent(a) * (1 - r) + v * this.leg * r); }
  }
  // point an arm or leg part (in body space) and bend it slightly towards the clip
  aim(b, x, y, z, w = 1) { const i = this.id[b], s = b.endsWith('L') ? 1 : -1, arm = /arm|fore|hand/.test(b); V1.set(arm ? s : 0, arm ? 0 : -1, 0); V2.set(x, y, z).normalize(); Qa.setFromUnitVectors(V1, V2); this.q[i].slerp(Qa, w); }
  // bone matrices relative to the rest shape
  matrices(out) {
    const B = this.q.length, R = this.body.rest, F = this.body.fix, T = this.T ||= Array.from({ length: B }, () => new THREE.Vector3()), W = this.W ||= Array.from({ length: B }, () => new THREE.Quaternion());
    for (let b = 0; b < B; b++) { const p = this.M.par[b]; W[b].copy(this.q[b]).multiply(Qc.fromArray(F[b])); if (p < 0) T[b].fromArray(R[b]).add(this.hip); else T[b].set(R[b][0] - R[p][0], R[b][1] - R[p][1], R[b][2] - R[p][2]).applyQuaternion(W[p]).add(T[p]); const m = out[b]; m.makeRotationFromQuaternion(W[b]); V1.fromArray(R[b]).applyQuaternion(W[b]); m.setPosition(T[b].x - V1.x, T[b].y - V1.y, T[b].z - V1.z); } return out;
  }
  sit(steer = 0, wide = .13, hold = 1, fold = .22) { const { M } = this; this.clear(); this.add(M.idle, 0, 1); this.hip.set(0, 0, 0); this.q[0].identity(); this.q[this.id.spine].setFromAxisAngle(V1.set(1, 0, 0), -.10); this.q[this.id.chest].setFromAxisAngle(V1, .02); for (const [s, k] of [['L', 1], ['R', -1]]) { this.aim('leg' + s, k * wide, -.10, 1); this.aim('shin' + s, k * .02, -1, fold); this.q[this.id['foot' + s]].identity(); this.q[this.id['toe' + s]].identity(); this.aim('arm' + s, k * .30, -.78, .62 + k * steer * .16); this.aim('fore' + s, -k * .12, .16 * hold, 1); this.aim('hand' + s, -k * .1, .1, 1); this.q[this.id['clav' + s]].identity(); } this.q[this.id.head].setFromAxisAngle(V1.set(0, 1, 0), steer * .3); }
  // a sports bike: leaning over the tank, hands on low bars, feet back on the pegs
  tuck(steer = 0) { this.sit(steer); this.q[this.id.spine].setFromAxisAngle(V1.set(1, 0, 0), .48); this.q[this.id.chest].setFromAxisAngle(V1, .66); for (const [s, k] of [['L', 1], ['R', -1]]) { this.aim('leg' + s, k * .32, -.52, .86); this.aim('shin' + s, k * .06, -.80, -.62); this.aim('arm' + s, k * .34, -.62, .72 + k * steer * .12); this.aim('fore' + s, -k * .02, -.42, .90 + k * steer * .12); this.aim('hand' + s, 0, -.30, 1); this.q[this.id['clav' + s]].setFromAxisAngle(V1.set(1, 0, 0), .5); } this.q[this.id.head].setFromAxisAngle(V1.set(1, 0, 0), .10); }
  carry() { for (const [s, k] of [['L', 1], ['R', -1]]) { this.aim('arm' + s, k * .16, -1, .10); this.aim('fore' + s, -k * .10, -.02, 1); this.aim('hand' + s, -k * .1, .05, 1); } }
  wave(t) { this.aim('armR', -.75, .55, .2); this.aim('foreR', -.25 + Math.sin(t) * .38, 1, .15); this.aim('handR', -.2 + Math.sin(t) * .5, 1, .1); }
}
export function bodyMaterial(map, side = THREE.DoubleSide) { return patch(new THREE.MeshStandardMaterial({ map, roughness: .78, side, alphaTest: .5 }), { key: 'body' }); }
const GAIT = [['walk', 1.4], ['brisk', 2.0], ['run', 3.1], ['sprint', 5.2]];
export class Person {
  constructor(body, M) {
    this.root = new THREE.Group(); this.M = M; this.pose = new Pose(body, M); const bones = M.bones.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; return b; }); this.mesh = new THREE.SkinnedMesh(body.g, bodyMaterial(body.map)); this.bones = bones; bones.forEach(b => this.root.add(b)); this.mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4()); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.root.add(this.mesh); this.phase = 0; this.t = 0; this.v = 0; this.amt = 0; this.carrying = 0;
  }
  put() { this.pose.matrices(this.bones.map(b => b.matrix)); for (const b of this.bones) b.matrixWorldNeedsUpdate = true; }
  sit(steer, wide, hold, fold) { this.pose.sit(steer, wide, hold, fold); this.put(); }
  tuck(steer) { this.pose.tuck(steer); this.put(); }
  animate(dt, v) {
    // stroll, brisk walk, jog and sprint are separate recordings, each mixed in around the speed it was recorded at, so arms and legs keep their natural beat
    const { M, pose } = this; this.t += dt; this.v += (v - this.v) * (1 - Math.exp(-dt * 9)); const s = this.v, mv = sm(.08, .9, s), G = GAIT, w = [0, 0, 0, 0]; let i = 0; while (i < 2 && s > G[i + 1][1]) i++; const k = sm(G[i][1], G[i + 1][1], s); w[i] = 1 - k; w[i + 1] = k; const stride = (M[G[i][0]].stride * (1 - k) + M[G[i + 1][0]].stride * k) * pose.leg * (.72 + .28 * Math.min(1, s / 1.4)); this.amt = mv; this.phase += dt * s / stride * Math.PI * 2; const p = this.phase / (Math.PI * 2);
    pose.clear(); pose.add(M.idle, this.t / M.idle.dur, 1 - mv); G.forEach((g, j) => pose.add(M[g[0]], p, mv * w[j])); this.carrying += ((this.carry ? 1 : 0) - this.carrying) * Math.min(1, dt * 8 + (dt ? 0 : 1)); if (this.carrying > .5) pose.carry(); this.put();
  }
}
