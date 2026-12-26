import * as THREE from 'three';
import { U, skyDome, patch } from './shaders.js';
import { World, load } from './world.js';
import { Foliage } from './foliage.js';
import { Person } from './person.js';
import { Traffic } from './traffic.js';

const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search);
const touch = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const hi = Q.has('q') ? Q.get('q') === 'high' : !touch && (navigator.hardwareConcurrency || 4) > 3;
const fail = (e, t) => { console.error(e); $('start').hidden = true; if (t) { $('fail').querySelector('h2').textContent = 'The campus did not load'; $('failText').textContent = t; } $('fail').hidden = false; };

const NOTES = {
  'Aquila': 'Amazon offices on V-shaped columns', 'Virgo': 'Stacked terracotta boxes and green drums', 'Carina (Qualcomm)': 'Twin blocks joined by a glass link', 'Taurus 1': 'Silver bands with terracotta frames',
  'Taurus 2': 'Glass stair tower and terracotta fin', 'Taurus 3': 'Rounded glass block on stone columns', 'Taurus 4': 'The newest one, with the wavy glass front', 'Phoenix': 'Yellow stone and teal glass', 'Orion': 'Facing the Outer Ring Road'
};
// where you arrive when you pick a building on the map: standing point, and what to look at
const SPOTS = { 'Aquila': [-158, 34.5, -132, 53], 'Virgo': [18, 74, -25, 120], 'Carina (Qualcomm)': [66, 190, 120, 182], 'Taurus 1': [-24, -99, 22, -136], 'Taurus 2': [72, -108, 115, -160], 'Taurus 3': [24, -18, 72, 26], 'Taurus 4': [128, -62, 185, -45], 'Phoenix': [-2, -30, 50, -65], 'Orion': [-222, -30, -165, -80] };

let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance', stencil: false }); } catch (e) { fail(e); throw e; }
renderer.toneMapping = THREE.CustomToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
const DPR = Math.min(devicePixelRatio || 1, hi ? 1.75 : 1.35); let scale = 1;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .12, 7000);
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.setScalar(hi ? 2048 : 1024); const sr = hi ? 46 : 32; Object.assign(sun.shadow.camera, { left: -sr, right: sr, top: sr, bottom: -sr, near: 1, far: 320 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; scene.add(sun, sun.target);
const sky = skyDome(); scene.add(sky);

const P = { x: -158, y: 34.5, z: .1, yaw: .62, v: 0, vx: 0, vy: 0 }, V = { yaw: .62, pitch: .06, dist: 4.4, want: 4.4, first: false, d: 4.4 };   // yaw: compass angle from east, anticlockwise
let world, trees, person, traffic, mode = 'intro', dusk = false, half = 520, core;

// ---------------------------------------------------------------- light
function setLight(d) {
  dusk = d; U.uNight.value = d ? 1 : 0; const f = d ? [.115, .105, .165] : [.60, .70, .84]; U.uFogCol.value.setRGB(...f);
  sun.intensity = d ? .22 : 5.2; sun.color.setRGB(...(d ? [.55, .65, 1] : [1, .95, .86])); U.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity); U.uSkyAmb.value.setRGB(...(d ? [.075, .082, .16] : [.50, .62, .84])); U.uGndAmb.value.setRGB(...(d ? [.03, .028, .035] : [.20, .19, .15]));
  renderer.toneMappingExposure = d ? 1.9 : 1.22; const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(), k = skyDome(); s.add(k); const g = new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: d ? 0x14131a : 0x6d6a5c })); g.position.y = -6; s.add(g);
  const old = scene.environment; scene.environment = pm.fromScene(s, .02, .1, 7000).texture; scene.environmentIntensity = d ? .9 : .92; old && old.dispose(); pm.dispose(); if (world) reflections();
  $('bLight').textContent = d ? 'Daylight' : 'Dusk';
}
const cube = new THREE.CubeCamera(.5, 6500, new THREE.WebGLCubeRenderTarget(hi ? 1024 : 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })); scene.add(cube);
function reflections() {    // one capture of the campus from between the buildings feeds every pane of glass
  const hide = []; world.static.traverse(m => { if (m.userData.glass) { hide.push([m, m.material]); } }); U.uCubeOn.value = 0; const pv = person.root.visible; person.root.visible = false; const sm = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; cube.position.set(10, 13, -35); const nr = U.uNearR.value; U.uNearR.value = 0; cube.update(renderer, scene); U.uNearR.value = nr; renderer.shadowMap.autoUpdate = sm; person.root.visible = pv; U.uCube.value = cube.renderTarget.texture; U.uCubeOn.value = 1;
}
function longShadows() {    // the sun never moves, so distant shadows are rendered once
  const S = hi ? 4096 : 2048, R = hi ? 430 : 360, rt = new THREE.WebGLRenderTarget(S, S, { depthTexture: new THREE.DepthTexture(S, S, THREE.UnsignedIntType), type: THREE.UnsignedByteType }), c = new THREE.OrthographicCamera(-R, R, R, -R, 1, 2200), d = U.uSun.value;
  c.position.copy(d).multiplyScalar(1000).add(new THREE.Vector3(0, 0, 10)); c.lookAt(0, 0, 10); c.updateMatrixWorld(); c.updateProjectionMatrix(); const s = new THREE.Scene(), g = trees.shadowCasters(R * 1.1), par = world.static.parent; s.add(g); const hidden = []; world.static.traverse(m => { if (m.userData.ground || m.userData.far) { hidden.push(m); m.visible = false; } });
  const bm = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false }), sw = []; world.static.traverse(m => { if (m.isMesh) { sw.push([m, m.material]); m.material = bm; } }); s.add(world.static); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(s, c); renderer.setRenderTarget(null); par.add(world.static); sw.forEach(([m, k]) => m.material = k); hidden.forEach(m => m.visible = true); g.traverse(m => m.dispose && m.dispose());
  U.uFar.value = rt.depthTexture; U.uFarMat.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); U.uFarOn.value = 1;
}
function lampMap(lamps) {   // soft pools of light under each street lamp, looked up by every surface after dark
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), k = 1024 / 1400; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.globalCompositeOperation = 'lighter';
  for (const [x, y, a] of lamps) { const X = (x + Math.cos(a) * 2 + 700) * k, Y = (700 - y - Math.sin(a) * 2) * k, r = 17 * k, q = g.createRadialGradient(X, Y, 0, X, Y, r); q.addColorStop(0, 'rgba(255,255,255,.85)'); q.addColorStop(.35, 'rgba(255,255,255,.32)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(X - r, Y - r, r * 2, r * 2); }
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
}
function signs(list) {
  for (const s of list) { const c = document.createElement('canvas'), g = c.getContext('2d'), f = '750 150px "Anek Latin",sans-serif'; g.font = f; const w = c.width = Math.ceil(g.measureText(s.t).width) + 30; c.height = 170; g.font = f; g.fillStyle = { dark: '#15161a', light: '#f1f1ee', blue: '#16339a' }[s.c]; g.textBaseline = 'middle'; g.fillText(s.t, 15, 92); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const h = s.h * 1.55; const m = new THREE.Mesh(new THREE.PlaneGeometry(h * w / 170, h), patch(new THREE.MeshStandardMaterial({ map: t, alphaTest: .4, side: THREE.DoubleSide, roughness: .5 }), { key: 'sign' })); m.position.set(s.p[0], s.p[2] + s.h * .36, -s.p[1]); m.rotation.y = Math.atan2(s.n[0], -s.n[1]); scene.add(m); }
}

// ---------------------------------------------------------------- loading
async function boot() {
  const total = 6.6e6; let got = 0; const tick = n => { got += n; $('bar').style.transform = `scaleX(${Math.min(.96, got / total)})`; }; const tl = new THREE.TextureLoader();
  const img = (n, srgb = true, rep = true) => new Promise((ok, no) => tl.load(`textures/${n}`, t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = hi ? 8 : 4; tick(1.5e5); ok(t); }, undefined, no));
  const names = ['asphalt', 'grass', 'walk', 'plaza', 'dirt', 'forest', 'concrete'], nn = ['asphalt_n', 'walk_n', 'plaza_n'];
  const [c, props, meta, skyT, twigs, ...rest] = await Promise.all([load('data/core.bin', tick), load('data/props.bin', tick), fetch('textures/sky.json').then(r => r.json()), img('sky.jpg'), img('twigs.webp', true, false), ...names.map(n => img(n + '.webp')), ...nn.map(n => img(n + '.webp', false)), document.fonts.load('750 40px "Anek Latin"')]);
  core = c; const tex = { twigs }; names.forEach((n, i) => tex[n] = rest[i]); nn.forEach((n, i) => tex[n] = rest[names.length + i]); skyT.generateMipmaps = false; skyT.minFilter = THREE.LinearFilter; skyT.wrapT = THREE.ClampToEdgeWrapping; U.uSky.value = skyT; U.uSkyRows.value = meta.rows; U.uSun.value.set(meta.sun[0], meta.sun[2], -meta.sun[1]).normalize();
  if (!hi) tex.asphalt_n = tex.walk_n = tex.plaza_n = null;
  $('goText').textContent = 'Placing the buildings'; await frame();
  world = new World(scene); world.init(core, tex); half = core.half; U.uLamp.value = lampMap(core.lamps); signs(core.signs);
  U.uNearR.value = hi ? 60 : 34; trees = new Foliage(scene, core, props, tex, hi); person = new Person(); scene.add(person.root); await frame();
  $('goText').textContent = 'Planting 17,000 trees'; await frame();
  traffic = new Traffic(scene, core, props, world, hi ? 150 : 70); const lamp = props.meshes.find(m => m.name === 'lamp');
  { const { solidGeo } = await import('./foliage.js'); const im = new THREE.InstancedMesh(solidGeo(props, lamp, core.mats), traffic.mat, core.lamps.length), o = new THREE.Object3D(); core.lamps.forEach(([x, y, a], i) => { o.position.set(x, .1, -y); o.rotation.y = a; o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.frustumCulled = false; im.castShadow = true; scene.add(im); }
  { const g = new THREE.Group(), ms = world.addChunk(props, props.chunks[0], g); traffic.setTrain(ms.map(m => { const im = new THREE.InstancedMesh(m.geometry, m.material, 12); im.frustumCulled = false; scene.add(im); return im; })); }
  world.shadow = 1; longShadows(); trees.bake(renderer); trees.grass(world, hi ? 11000 : 2600);
  if (Q.has('x')) { P.x = +Q.get('x'); P.y = +Q.get('y'); } unstick(); trees.update(P.x, P.y, true); setLight(Q.has('dusk')); drawMap(); resize(); 
  $('bar').style.transform = 'scaleX(1)'; $('goText').textContent = 'Start walking'; $('go').disabled = false; world.stream(P.x, P.y, hi ? 330 : 190); requestAnimationFrame(loop); if (Q.has('auto')) begin(); $('go').focus({ preventScroll: true });
}
const frame = () => new Promise(r => setTimeout(r, 16));
function begin() { mode = 'walk'; document.body.className = ''; $('start').hidden = true; $('hud').hidden = false; $('view').focus(); if (Q.has('yaw')) V.yaw = P.yaw = +Q.get('yaw'); if (Q.has('pitch')) V.pitch = +Q.get('pitch'); if (Q.has('first')) toggleView(); tip(touch ? 'Drag on the right to look around' : 'Click the view to look around with the mouse', 5200); }
let tipT; function tip(t, ms = 2600) { const e = $('tip'); e.textContent = t; e.hidden = false; clearTimeout(tipT); tipT = setTimeout(() => e.hidden = true, ms); }
function unstick() { if (world.dist(P.x, P.y) > .5) return; for (let r = 1; r < 60; r += .7) for (let a = 0; a < 6.28; a += .4) { const x = P.x + Math.cos(a) * r, y = P.y + Math.sin(a) * r; if (world.dist(x, y) > .8) { P.x = x; P.y = y; return; } } }

// ---------------------------------------------------------------- input
const K = new Set(), stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, look = { id: null, x: 0, y: 0 }, view = $('view');
const KEYS = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
addEventListener('keydown', e => { if (mode !== 'walk' || $('map').open || e.ctrlKey || e.metaKey) return; if (KEYS[e.code]) { K.add(KEYS[e.code]); if (e.code.startsWith('Arrow')) e.preventDefault(); } else if (!e.repeat && e.code === 'KeyV') toggleView(); else if (!e.repeat && e.code === 'KeyM') openMap(); else if (!e.repeat && e.code === 'KeyL') setLight(!dusk); });
addEventListener('keyup', e => KEYS[e.code] && K.delete(KEYS[e.code])); addEventListener('blur', () => K.clear());
const turn = (dx, dy, k) => { V.yaw -= dx * k; V.pitch = Math.max(-1.15, Math.min(V.first ? 1.3 : .95, V.pitch - dy * k)); };
view.addEventListener('pointerdown', e => {
  if (mode !== 'walk') return; if (e.pointerType === 'mouse') { if (view.requestPointerLock) { const p = view.requestPointerLock(); p && p.catch && p.catch(() => { }); } look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; return; }
  view.setPointerCapture(e.pointerId); if (e.clientX < innerWidth * .45 && stick.id === null) { const r = $('stick').getBoundingClientRect(); stick.id = e.pointerId; stick.ox = r.left + r.width / 2; stick.oy = r.top + r.height / 2; moveStick(e); } else if (look.id === null) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; }
});
function moveStick(e) { let x = (e.clientX - stick.ox) / 62, y = (e.clientY - stick.oy) / 62; const l = Math.hypot(x, y); if (l > 1.35) { x *= 1.35 / l; y *= 1.35 / l; } stick.x = x; stick.y = y; $('stick').firstElementChild.style.transform = `translate(${x * 46}px,${y * 46}px)`; }
addEventListener('pointermove', e => { if (document.pointerLockElement === view) { if (mode === 'walk') turn(e.movementX, e.movementY, .0023); return; } if (e.pointerId === stick.id) moveStick(e); else if (e.pointerId === look.id) { turn(e.clientX - look.x, e.clientY - look.y, touch ? .0058 : .004); look.x = e.clientX; look.y = e.clientY; } });
const up = e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; $('stick').firstElementChild.style.transform = ''; } if (e.pointerId === look.id) look.id = null; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
view.addEventListener('wheel', e => { if (mode === 'walk') { V.want = Math.max(2.2, Math.min(14, V.want * (1 + e.deltaY * .0011))); e.preventDefault(); } }, { passive: false });
function toggleView() { V.first = !V.first; $('bView').setAttribute('aria-pressed', V.first); }
$('go').onclick = begin; $('bView').onclick = () => { toggleView(); view.focus(); }; $('bLight').onclick = () => { setLight(!dusk); $('bLight').setAttribute('aria-pressed', dusk); view.focus(); }; $('mini').onclick = openMap; $('mapX').onclick = () => $('map').close(); $('map').addEventListener('click', e => e.target === $('map') && $('map').close()); $('map').addEventListener('close', () => view.focus());

// ---------------------------------------------------------------- walking
function walk(dt) {
  let f = (K.has('f') ? 1 : 0) - (K.has('b') ? 1 : 0) - stick.y, s = (K.has('r') ? 1 : 0) - (K.has('l') ? 1 : 0) + stick.x, l = Math.hypot(f, s); const run = K.has('run') || l > 1.22; if (l > 1) { f /= l; s /= l; l = 1; } if (l < .08) l = f = s = 0;
  const top = run ? 5.2 : 2.0, c = Math.cos(V.yaw), n = Math.sin(V.yaw), wx = (c * f + n * s) * top, wy = (n * f - c * s) * top, k = 1 - Math.exp(-dt * 9); P.vx += (wx - P.vx) * k; P.vy += (wy - P.vy) * k;
  const steps = Math.ceil(Math.hypot(P.vx, P.vy) * dt / .12) || 1; const ox = P.x, oy = P.y; for (let i = 0; i < steps; i++) { P.x += P.vx * dt / steps; P.y += P.vy * dt / steps; for (let q = 0; q < 3; q++) { const d = world.dist(P.x, P.y); if (d > .34) break; const g = world.grad(P.x, P.y); P.x += g[0] * (.345 - d); P.y += g[1] * (.345 - d); } }
  [P.x, P.y] = traffic.push(P.x, P.y, .32, P.z); const lim = half - 12; P.x = Math.max(-lim, Math.min(lim, P.x)); P.y = Math.max(-lim, Math.min(lim, P.y));
  P.v = Math.hypot(P.x - ox, P.y - oy) / Math.max(dt, 1e-3); const z = world.height(P.x, P.y); P.z += (z - P.z) * (1 - Math.exp(-dt * 14));
  if (V.first) P.yaw = V.yaw; else if (l > 0) { let d = Math.atan2(wy, wx) - P.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); P.yaw += d * (1 - Math.exp(-dt * 10)); }
  person.root.position.set(P.x, P.z, -P.y); person.root.rotation.y = P.yaw + Math.PI / 2; person.animate(dt, P.v); person.root.visible = !V.first;
}
const T = new THREE.Vector3(), D = new THREE.Vector3();
function camera(dt, t) {
  if (mode === 'intro') { const a = calm ? 4.55 : 4.35 + Math.sin(t * .06) * .32, r = 62; cam.position.set(-146 + Math.cos(a) * r, 7.5, -(62 + Math.sin(a) * r)); const w = innerWidth > 900 ? 9 : 0; cam.lookAt(-146 - w, innerWidth > 900 ? 17 : 11, -60); return; }
  const cp = Math.cos(V.pitch); D.set(Math.cos(V.yaw) * cp, Math.sin(V.pitch), -Math.sin(V.yaw) * cp);
  if (V.first) { const b = Math.sin(person.phase * 2) * .018 * person.amt; cam.position.set(P.x, P.z + 1.66 + b, -P.y); T.copy(cam.position).add(D); cam.lookAt(T); return; }
  const side = .38, hx = P.x + Math.sin(V.yaw) * side, hy = P.y - Math.cos(V.yaw) * side, hz = P.z + 1.58; let d = V.want; for (let r = .3; r < V.want; r += .22) if (world.dist(hx - D.x * r, hy + D.z * r) < .22 && hz - D.y * r < 30) { d = Math.max(.7, r - .3); break; }
  if (D.y > 0) d = Math.min(d, (hz - P.z - .25) / D.y); V.d += (d - V.d) * (1 - Math.exp(-dt * (d < V.d ? 22 : 5))); cam.position.set(hx - D.x * V.d, hz - D.y * V.d, -hy - D.z * V.d); T.copy(cam.position).add(D); cam.lookAt(T);
}

// ---------------------------------------------------------------- maps and signs
const mapImg = document.createElement('canvas'); mapImg.width = mapImg.height = 1040;
function drawMap() {
  const g = mapImg.getContext('2d'), w = world.w, im = g.createImageData(w, w), C = [[222, 230, 214], [226, 214, 190], [196, 219, 176], [160, 196, 150], [214, 214, 210], [240, 236, 222], [236, 226, 208], [255, 255, 255], [140, 200, 150], [120, 200, 225], [120, 180, 215], [238, 236, 230], [180, 208, 160]];
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const s = y * w + x, d = ((w - 1 - y) * w + x) * 4, c = C[world.surf[s]] || C[0], b = world.sdf[s] < 118 && world.surf[s] !== 9 && world.surf[s] !== 10; im.data[d] = b ? 188 : c[0]; im.data[d + 1] = b ? 190 : c[1]; im.data[d + 2] = b ? 186 : c[2]; im.data[d + 3] = 255; }
  const t = document.createElement('canvas'); t.width = t.height = w; t.getContext('2d').putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, 1040, 1040);
  for (const [k, p] of Object.entries(core.foot)) { g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + half, half - y)); g.closePath(); g.fillStyle = '#0a5a44'; g.fill(); }
  const box = 300, ox = -20, oy = 25, pins = $('pins'); for (const n of Object.keys(SPOTS)) { const a = core.places.find(p => p.n === n).p, b = document.createElement('button'); b.textContent = n === 'Carina (Qualcomm)' ? 'Qualcomm' : n; b.style.left = ((a[0] - ox + box) / (2 * box) * 100) + '%'; b.style.top = ((oy + box - a[1]) / (2 * box) * 100) + '%'; b.onclick = () => { $('map').close(); goTo(n); }; pins.append(b); }
}
function goTo(n) { const [x, y, tx, ty] = SPOTS[n]; P.x = x; P.y = y; P.vx = P.vy = 0; unstick(); P.z = world.height(P.x, P.y); V.yaw = P.yaw = Math.atan2(ty - P.y, tx - P.x); V.pitch = .12; V.d = V.want; trees.update(P.x, P.y, true); near = null; }
function arrow(g, x, y, r) { g.save(); g.translate(x, y); g.rotate(-V.yaw + Math.PI / 2); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * .72, r * .8); g.lineTo(0, r * .42); g.lineTo(-r * .72, r * .8); g.closePath(); g.fillStyle = '#ffc72c'; g.strokeStyle = '#10201a'; g.lineWidth = r * .2; g.lineJoin = 'round'; g.stroke(); g.fill(); g.restore(); }
function openMap() { document.exitPointerLock && document.exitPointerLock(); K.clear(); const g = $('mapC').getContext('2d'), b = 300; g.drawImage(mapImg, -20 - b + half, half - 25 - b, 2 * b, 2 * b, 0, 0, 1000, 1000); arrow(g, (P.x + 20 + b) / (2 * b) * 1000, (25 + b - P.y) / (2 * b) * 1000, 20); $('map').showModal(); }
function mini() { const g = $('miniC').getContext('2d'), R = 75; g.fillStyle = '#dee6d6'; g.fillRect(0, 0, 264, 264); g.drawImage(mapImg, P.x + half - R, half - P.y - R, 2 * R, 2 * R, 0, 0, 264, 264); g.fillStyle = '#c0392b'; for (const c of traffic.cars) { const x = (c.x - P.x + R) / R * 132, y = (P.y - c.y + R) / R * 132; if (x > 0 && y > 0 && x < 264 && y < 264) g.fillRect(x - 2, y - 2, 4, 4); } arrow(g, 132, 132, 13); }
let near = null; const segD = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
const FN = { carinaW: 'Carina (Qualcomm)', carinaE: 'Carina (Qualcomm)' };
function whereAmI() {
  let best = null, bd = 1e9, bs = 1e9; for (const [k, p] of Object.entries(core.foot)) { let d = 1e9, c = false; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; d = Math.min(d, segD(P.x, P.y, a, b)); if ((a[1] > P.y) !== (b[1] > P.y) && P.x < (b[0] - a[0]) * (P.y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } if (c) d = 0; let mx = 0, my = 0; p.forEach(q => { mx += q[0] / p.length; my += q[1] / p.length; }); const l = Math.hypot(mx - P.x, my - P.y) || 1, sc = d - 26 * ((mx - P.x) * Math.cos(V.yaw) + (my - P.y) * Math.sin(V.yaw)) / l; if (sc < bs) { bs = sc; bd = d; best = k; } }
  const n = FN[best] || best[0].toUpperCase() + best.slice(1).replace(/(\d)/, ' $1'), key = bd < 48 ? n : 'away' + n + Math.round(bd / 10); if (key === near) return; near = key;
  if (bd < 48) { $('hereName').textContent = n; $('hereNote').textContent = NOTES[n] || ''; } else { $('hereName').textContent = 'Around the campus'; $('hereNote').textContent = `${n} is ${Math.round(bd / 10) * 10} m away`; }
}

// ---------------------------------------------------------------- frame
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(DPR * scale); renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 74 : 60; cam.updateProjectionMatrix(); } addEventListener('resize', resize);
let last = 0, slow = 0, ema = 16, cnt = 0;
function loop(now) {
  requestAnimationFrame(loop); if (document.hidden) { last = now; return; } const raw = now - last || 16; last = now; const dt = Math.min(raw / 1000, .05); step(dt, now / 1000);
  ema += (Math.min(raw, 100) - ema) * .04; if (++cnt % 90 === 0 && !Q.has('fixed')) { const s = ema > 24 ? Math.max(.55, scale - .1) : ema < 17.5 && scale < 1 ? Math.min(1, scale + .05) : scale; if (s !== scale) { scale = s; resize(); } }
}
function step(dt, t) {
  U.uTime.value = t % 1000; if (mode === 'walk' && !$('map').open) walk(dt); else { person.root.position.set(P.x, P.z, -P.y); person.root.rotation.y = P.yaw + Math.PI / 2 + (mode === 'intro' ? 1.4 : 0); person.animate(dt, 0); }
  traffic.update(dt, P); camera(dt, t); const f = mode === 'intro' ? [cam.position.x, -cam.position.z] : [P.x, P.y]; trees.update(f[0], f[1]); trees.grassM.uniforms.uC.value.set(f[0], -f[1]);
  if ((slow -= dt) < 0) { slow = .25; world.stream(P.x, P.y, hi ? 330 : 190); if (mode === 'walk') { mini(); whereAmI(); } }
  const s = U.uSun.value, q = sr * 2 / sun.shadow.mapSize.x, cx = Math.round((mode === 'intro' ? -146 : P.x) / (q * 8)) * q * 8, cz = Math.round((mode === 'intro' ? -40 : -P.y) / (q * 8)) * q * 8; sun.target.position.set(cx, 0, cz); sun.position.set(cx, 0, cz).addScaledVector(s, 150);
  renderer.info.reset(); renderer.render(scene, cam);
}
boot().catch(e => fail(e, 'Check your connection and reload the page. If it keeps happening, your browser may be too old for this page.'));
window.app = { P, V, U, step, begin, goTo, setLight, renderer, scene, cam, get world() { return world; }, get traffic() { return traffic; }, get person() { return person; }, get trees() { return trees; }, resize, K };
