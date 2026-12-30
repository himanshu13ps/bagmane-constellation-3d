// Someone at the handlebars: every scooter and auto that moves in traffic carries a seated rider. Each body is posed once and drawn as instances.
import * as THREE from 'three';
import { patch } from './shaders.js';
import { Pose, bodyMaterial } from './person.js';
import { SPEC } from './vehicle.js';
export class Riders {
  constructor(scene, bodies, M, cap = 40) {
    this.o = new THREE.Object3D(); this.cap = cap; this.of = {}; this.all = [];
    for (const k of [6, 3]) this.of[k] = bodies.map(b => { const g = seated(b, M, k), im = new THREE.InstancedMesh(g, bodyMaterial(b.map, THREE.DoubleSide), cap); this.add(scene, im); return im; });
    const h = new THREE.SphereGeometry(.142, 14, 10, 0, 6.2832, 0, 2.0); h.scale(1.12, 1.08, 1); this.helmet = new THREE.InstancedMesh(h, patch(new THREE.MeshStandardMaterial({ roughness: .3, side: THREE.DoubleSide }), { key: 'helmet' }), cap); this.helmet.setColorAt(0, new THREE.Color(1, 1, 1)); this.add(scene, this.helmet);
    this.tops = [0x15171a, 0xd9dcde, 0xa01c1c, 0x1d4f8f, 0xc98a1a].map(c => new THREE.Color(c));
  }
  add(scene, im) { im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.count = 0; scene.add(im); this.all.push(im); }
  begin() { for (const m of this.all) m.count = 0; }
  put(kind, c, i) {
    const L = this.of[kind]; if (!L) return; const m = L[i % L.length], o = this.o; if (m.count >= this.cap) return; o.scale.setScalar(1); o.position.set(c.x, c.z, -c.y); o.rotation.set(0, c.a, 0); o.updateMatrix(); m.setMatrixAt(m.count++, o.matrix);
    if (kind === 6 && this.helmet.count < this.cap) { const h = m.geometry.userData.head; o.translateX(h.x); o.translateY(h.y); o.translateZ(h.z); o.updateMatrix(); this.helmet.setMatrixAt(this.helmet.count, o.matrix); this.helmet.setColorAt(this.helmet.count++, this.tops[i * 3 % 5]); }
  }
  end() { for (const m of this.all) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
}
// the body in its seat, in the vehicle's own space
function seated(b, M, kind) {
  const p = new Pose(b, M), n = M.bones.length, m = Array.from({ length: n }, () => new THREE.Matrix4()), [f, u, r, s] = SPEC[kind].seat; p.sit(0, .10, kind === 6 ? .9 : .8, .22); p.matrices(m);
  const T = new THREE.Matrix4().compose(new THREE.Vector3(f, u - b.rest[0][1] * s, r), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), new THREE.Vector3(s, s, s)); m.forEach(q => q.premultiply(T));
  const g = b.g, P = g.attributes.position, N = g.attributes.normal, I = g.attributes.skinIndex, W = g.attributes.skinWeight, o = new Float32Array(P.count * 3), q = new Float32Array(P.count * 3), v = new THREE.Vector3(), a = new THREE.Vector3(), c = new THREE.Vector3(), box = new THREE.Box3(), hd = M.bones.indexOf('head');
  for (let i = 0; i < P.count; i++) { a.set(0, 0, 0); c.set(0, 0, 0); let w1 = 0, hw = 0; for (let k = 0; k < 4; k++) { const w = W.getComponent(i, k), j = I.getComponent(i, k); if (!w) continue; w1 += w; if (j === hd) hw += w; a.addScaledVector(v.fromBufferAttribute(P, i).applyMatrix4(m[j]), w); c.addScaledVector(v.fromBufferAttribute(N, i).transformDirection(m[j]), w); } a.divideScalar(w1 || 1); c.normalize(); if (hw > .6 * w1) box.expandByPoint(a); o.set([a.x, a.y, a.z], i * 3); q.set([c.x, c.y, c.z], i * 3); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(o, 3)); G.setAttribute('normal', new THREE.BufferAttribute(q, 3)); G.setAttribute('uv', g.attributes.uv); G.setIndex(g.index); const e = box.getCenter(new THREE.Vector3()); G.userData = { head: { x: e.x - .01, y: box.max.y - .088, z: e.z } }; return G;
}
