import * as THREE from 'three';
import { U, skyDome, patch } from './shaders.js';
import { World, load } from './world.js';
import { Foliage } from './foliage.js';
import { Person } from './person.js';
import { Traffic } from './traffic.js';
import { Day, PHASES, rainfall, Glow } from './day.js';
import { People } from './people.js';
import { Drive, SPEC } from './vehicle.js';
import { Sound, STATIONS } from './sound.js';
import { Play, ERRANDS } from './play.js';
import { Post } from './post.js';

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
renderer.toneMapping = THREE.CustomToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = false;
const DPR = Math.min(devicePixelRatio || 1, hi ? 1.75 : 1.35); let scale = 1;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .12, 7000);
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.setScalar(hi ? 2048 : 1024); const sr = hi ? 46 : 32; Object.assign(sun.shadow.camera, { left: -sr, right: sr, top: sr, bottom: -sr, near: 1, far: 320 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; scene.add(sun, sun.target);
const sky = skyDome(); scene.add(sky);

const P = { x: -158, y: 34.5, z: .1, yaw: .62, v: 0, vx: 0, vy: 0 }, V = { yaw: .62, pitch: .06, dist: 4.4, want: 4.4, first: false, d: 4.4 };   // yaw: compass angle from east, anticlockwise
let world, trees, person, traffic, mode = 'intro', half = 520, core, day, people, drive, play, rain, glow, post = null, cine = false, drone = null, photo = null;
const snd = new Sound();
const weak = () => { try { const g = renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return /intel|swiftshader|llvmpipe|basic render|mali|adreno|powervr/i.test(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''); } catch { return true; } };

// ---------------------------------------------------------------- light
let envRT = null, settled = '';
function light(force) {      // read the clock, and refresh the slower parts only when they have changed enough to see
  const c = day.apply(sun, renderer); if (c.moved && !force) longShadows(); if (c.env || force) { environment(); settled = ''; } if (c.still && settled !== day.key) { settled = day.key; reflections(); }
}
function environment() {
  const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(), k = skyDome(), n = day.night; s.add(k); const g = new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6d6a5c).lerp(new THREE.Color(0x14131a), n) })); g.position.y = -6; s.add(g);
  const old = envRT; envRT = pm.fromScene(s, .02, .1, 7000); scene.environment = envRT.texture; scene.environmentIntensity = .92 * (1 + day.gold * (1 - day.night) * .55); old && old.dispose(); pm.dispose(); k.geometry.dispose(); k.material.dispose(); g.geometry.dispose(); g.material.dispose();
}
function skip(i) { day.jump(PHASES[i][1]); day.apply(sun, renderer); longShadows(); light(true); label(); }
const label = () => { const n = PHASES[(day.phase + 1) % 3][0]; if ($('bLight').textContent !== n) $('bLight').textContent = n; };
const cube = new THREE.CubeCamera(.5, 6500, new THREE.WebGLCubeRenderTarget(hi ? 1024 : 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })); scene.add(cube);
function reflections() {    // one capture of the campus from between the buildings feeds every pane of glass and every puddle
  if (!world) return; const hide = [person.root, rain, glow.mesh, play && play.pin, ...people.sets.map(s => s.im), ...traffic.types.map(t => t.im), traffic.low].filter(o => o && o.visible); hide.forEach(o => o.visible = false); U.uCubeOn.value = 0; U.uCube.value = null; const wet = U.uWet.value; U.uWet.value = 0; renderer.shadowMap.needsUpdate = false; cube.position.set(10, 13, -35); const nr = U.uNearR.value; U.uNearR.value = 0; cube.update(renderer, scene); U.uNearR.value = nr; U.uWet.value = wet; hide.forEach(o => o.visible = true); U.uCube.value = cube.renderTarget.texture; U.uCubeOn.value = 1;
}
const BIAS = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), RT = {};
function depthFrom(name, S, R, dir, withTrees, up) {   // the scenery seen from one direction, as a depth map
  const rt = RT[name] ||= new THREE.WebGLRenderTarget(S, S, { depthTexture: new THREE.DepthTexture(S, S, THREE.UnsignedIntType), type: THREE.UnsignedByteType }), c = new THREE.OrthographicCamera(-R, R, R, -R, 1, 2200); if (up) c.up.copy(up);
  c.position.copy(dir).multiplyScalar(1000).add(new THREE.Vector3(0, 0, 10)); c.lookAt(0, 0, 10); c.updateMatrixWorld(); c.updateProjectionMatrix(); const s = new THREE.Scene(), g = withTrees ? trees.shadowCasters(R * 1.1) : new THREE.Group(), par = world.static.parent; s.add(g); const hidden = []; world.static.traverse(m => { if (m.userData.ground || m.userData.far) { hidden.push([m, m.visible]); m.visible = false; } });
  const bm = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false }), sw = []; world.static.traverse(m => { if (m.isMesh) { sw.push([m, m.material]); m.material = bm; } }); s.add(world.static); renderer.shadowMap.needsUpdate = false; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(s, c); renderer.setRenderTarget(null); par.add(world.static); sw.forEach(([m, k]) => m.material = k); hidden.forEach(([m, v]) => m.visible = v); g.traverse(m => m.dispose && m.dispose()); bm.dispose();
  return [rt.depthTexture, BIAS.clone().multiply(c.projectionMatrix).multiply(c.matrixWorldInverse)];
}
function longShadows() { U.uFar.value = null; U.uFarOn.value = 0; const [t, m] = depthFrom('sun', hi ? 4096 : 2048, hi ? 430 : 360, U.uSun.value, true); U.uFar.value = t; U.uFarMat.value.copy(m); U.uFarOn.value = 1; }
function coverMap() { const [t, m] = depthFrom('top', hi ? 2048 : 1024, 330, new THREE.Vector3(0, 1, 0), false, new THREE.Vector3(0, 0, -1)); U.uTop.value = t; U.uTopMat.value.copy(m); U.uTopOn.value = 1; }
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
  traffic = new Traffic(scene, core, props, world, hi ? 150 : 70); drive = new Drive(scene, traffic, world, props, core.mats); $('goText').textContent = 'Inviting the colleagues'; await frame(); people = new People(scene, world, hi ? 46 : 18, hi); rain = rainfall(hi ? 9000 : 3500); glow = new Glow(core.lamps, 900); scene.add(rain, glow.mesh); const lamp = props.meshes.find(m => m.name === 'lamp');
  { const { solidGeo } = await import('./foliage.js'); const im = new THREE.InstancedMesh(solidGeo(props, lamp, core.mats), traffic.mat, core.lamps.length), o = new THREE.Object3D(); core.lamps.forEach(([x, y, a], i) => { o.position.set(x, .1, -y); o.rotation.y = a; o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.frustumCulled = false; im.castShadow = true; scene.add(im); }
  { const g = new THREE.Group(), ms = world.addChunk(props, props.chunks[0], g); traffic.setTrain(ms.map(m => { const im = new THREE.InstancedMesh(m.geometry, m.material, 12); im.frustumCulled = false; scene.add(im); return im; })); }
  world.shadow = 1; day = new Day(U.uSun.value); if (Q.has('dusk')) day.t = 20.5; if (Q.has('t')) day.t = +Q.get('t'); if (Q.has('rain')) { day.want = day.rain = day.wet = 1; } if (Q.has('fixed')) { day.rate = 0; day.auto = false; } day.apply(sun, renderer); longShadows(); coverMap(); trees.bake(renderer); trees.grass(world, hi ? 11000 : 2600);
  if (Q.has('x')) { P.x = +Q.get('x'); P.y = +Q.get('y'); } unstick(); trees.update(P.x, P.y, true); drawMap(); setup(); light(true); label(); setCine(Q.has('post') || !Q.has('nopost') && (saved.cine ?? (hi && !weak()))); resize(); 
  $('bar').style.transform = 'scaleX(1)'; $('goText').textContent = 'Start walking'; $('go').disabled = false; world.stream(P.x, P.y, hi ? 330 : 190); requestAnimationFrame(loop); if (Q.has('auto')) begin(); $('go').focus({ preventScroll: true });
}
const frame = () => new Promise(r => setTimeout(r, 16));
function begin() { mode = 'walk'; document.body.className = ''; snd.start(); $('start').hidden = true; $('hud').hidden = false; $('view').focus(); if (Q.has('yaw')) V.yaw = P.yaw = +Q.get('yaw'); if (Q.has('pitch')) V.pitch = +Q.get('pitch'); if (Q.has('first')) toggleView(); tip(touch ? 'Drag on the right to look around. Errands are on your phone' : 'Click the view to look around. Press P for your phone', 6500); }
let tipT; function tip(t, ms = 2600) { const e = $('tip'); e.textContent = t; e.hidden = false; clearTimeout(tipT); tipT = setTimeout(() => e.hidden = true, ms); }
function unstick() { if (world.dist(P.x, P.y) > .5) return; for (let r = 1; r < 60; r += .7) for (let a = 0; a < 6.28; a += .4) { const x = P.x + Math.cos(a) * r, y = P.y + Math.sin(a) * r; if (world.dist(x, y) > .8) { P.x = x; P.y = y; return; } } }

// ---------------------------------------------------------------- input
const K = new Set(), stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, look = { id: null, x: 0, y: 0 }, view = $('view');
const KEYS = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
addEventListener('keydown', e => { if (mode !== 'walk' || $('map').open || e.ctrlKey || e.metaKey) return; if (e.target.matches && e.target.matches('input')) return; if (KEYS[e.code]) { K.add(KEYS[e.code]); if (e.code.startsWith('Arrow')) e.preventDefault(); } else if (e.code === 'Space') { K.add('hand'); if (e.target === view || e.target === document.body) e.preventDefault(); } else if (!e.repeat) { const f = { KeyV: toggleView, KeyM: openMap, KeyL: nextTime, KeyE: act, KeyH: horn, KeyP: () => phone(), KeyR: () => radio(1), KeyC: () => setPhoto(!photo), KeyG: () => setDrone(!drone), Escape: () => { photo ? setPhoto(false) : drone ? setDrone(false) : phone(false); } }[e.code]; f && f(); } });
addEventListener('keyup', e => { KEYS[e.code] && K.delete(KEYS[e.code]); if (e.code === 'Space') K.delete('hand'); }); addEventListener('blur', () => K.clear()); addEventListener('visibilitychange', () => { if (snd.ac && snd.ac.suspend) document.hidden ? snd.ac.suspend() : snd.ac.resume(); }); addEventListener('pointerdown', () => { if (snd.ac && snd.ac.state === 'suspended') snd.ac.resume(); });
const turn = (dx, dy, k) => { V.idle = 0; if (photo) k *= photo.fov / 60; V.yaw -= dx * k; V.pitch = Math.max(-1.15, Math.min(V.first ? 1.3 : .95, V.pitch - dy * k)); };
view.addEventListener('pointerdown', e => {
  if (mode !== 'walk') return; if (e.pointerType === 'mouse') { if (view.requestPointerLock) { const p = view.requestPointerLock(); p && p.catch && p.catch(() => { }); } look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; return; }
  view.setPointerCapture(e.pointerId); if (e.clientX < innerWidth * .45 && stick.id === null) { const r = $('stick').getBoundingClientRect(); stick.id = e.pointerId; stick.ox = r.left + r.width / 2; stick.oy = r.top + r.height / 2; moveStick(e); } else if (look.id === null) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; }
});
function moveStick(e) { let x = (e.clientX - stick.ox) / 62, y = (e.clientY - stick.oy) / 62; const l = Math.hypot(x, y); if (l > 1.35) { x *= 1.35 / l; y *= 1.35 / l; } stick.x = x; stick.y = y; $('stick').firstElementChild.style.transform = `translate(${x * 46}px,${y * 46}px)`; }
addEventListener('pointermove', e => { if (document.pointerLockElement === view) { if (mode === 'walk') turn(e.movementX, e.movementY, .0023); return; } if (e.pointerId === stick.id) moveStick(e); else if (e.pointerId === look.id) { turn(e.clientX - look.x, e.clientY - look.y, touch ? .0058 : .004); look.x = e.clientX; look.y = e.clientY; } });
const up = e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; $('stick').firstElementChild.style.transform = ''; } if (e.pointerId === look.id) look.id = null; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
view.addEventListener('wheel', e => { if (mode === 'walk') { V.want = Math.max(2.2, Math.min(14, V.want * (1 + e.deltaY * .0011))); e.preventDefault(); } }, { passive: false });
function toggleView() { V.first = !V.first; $('bView').setAttribute('aria-pressed', V.first); }
$('go').onclick = begin; $('bView').onclick = () => { toggleView(); view.focus(); }; $('bLight').onclick = () => { nextTime(); view.focus(); }; $('mini').onclick = openMap; $('mapX').onclick = () => $('map').close(); $('map').addEventListener('click', e => e.target === $('map') && $('map').close()); $('map').addEventListener('close', () => view.focus());

// ---------------------------------------------------------------- walking
function walk(dt) {
  let f = (K.has('f') ? 1 : 0) - (K.has('b') ? 1 : 0) - stick.y, s = (K.has('r') ? 1 : 0) - (K.has('l') ? 1 : 0) + stick.x, l = Math.hypot(f, s); const run = K.has('run') || l > 1.22; if (l > 1) { f /= l; s /= l; l = 1; } if (l < .08) l = f = s = 0;
  const top = run ? 5.2 : 2.0, c = Math.cos(V.yaw), n = Math.sin(V.yaw), wx = (c * f + n * s) * top, wy = (n * f - c * s) * top, k = 1 - Math.exp(-dt * 9); P.vx += (wx - P.vx) * k; P.vy += (wy - P.vy) * k;
  const steps = Math.ceil(Math.hypot(P.vx, P.vy) * dt / .12) || 1; const ox = P.x, oy = P.y; for (let i = 0; i < steps; i++) { P.x += P.vx * dt / steps; P.y += P.vy * dt / steps; for (let q = 0; q < 3; q++) { const d = world.dist(P.x, P.y); if (d > .34) break; const g = world.grad(P.x, P.y), e = Math.min(.3, .345 - d); P.x += g[0] * e; P.y += g[1] * e; } }
  [P.x, P.y] = traffic.push(P.x, P.y, .32, P.z); const lim = 1080; P.x = Math.max(-lim, Math.min(lim, P.x)); P.y = Math.max(-lim, Math.min(lim, P.y));
  P.v = Math.hypot(P.x - ox, P.y - oy) / Math.max(dt, 1e-3); const dk = P.z > .3 && world.deck(P.x, P.y, P.z), z = dk ? dk[0] : world.height(P.x, P.y); P.z += (z - P.z) * (1 - Math.exp(-dt * 14));
  if (V.first) P.yaw = V.yaw; else if (l > 0) { let d = Math.atan2(wy, wx) - P.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); P.yaw += d * (1 - Math.exp(-dt * 10)); }
  person.root.position.set(P.x, P.z, -P.y); person.root.rotation.y = P.yaw + Math.PI / 2; person.animate(dt, P.v); person.root.visible = !V.first; const st = Math.floor(person.phase / Math.PI); if (st !== P.st) { P.st = st; if (P.v > .6) snd.step_(); }
}
const T = new THREE.Vector3(), D = new THREE.Vector3();
function camera(dt, t) {
  if (mode === 'intro') { const a = calm ? 4.55 : 4.35 + Math.sin(t * .06) * .32, r = 62; cam.position.set(-146 + Math.cos(a) * r, 7.5, -(62 + Math.sin(a) * r)); const w = innerWidth > 900 ? 9 : 0; cam.lookAt(-146 - w, innerWidth > 900 ? 17 : 11, -60); return; }
  const cp = Math.cos(V.pitch); D.set(Math.cos(V.yaw) * cp, Math.sin(V.pitch), -Math.sin(V.yaw) * cp);
  if (drone || photo) { cam.position.lerp(T.set(...(drone || photo).p), drone ? 1 - Math.exp(-dt * 9) : 1); T.copy(cam.position).add(D); cam.lookAt(T); return; }
  if (P.ride) return chase(dt, D);
  if (V.first) { const b = Math.sin(person.phase * 2) * .018 * person.amt; cam.position.set(P.x, P.z + 1.66 + b, -P.y); T.copy(cam.position).add(D); cam.lookAt(T); return; }
  const side = .38, hx = P.x + Math.sin(V.yaw) * side, hy = P.y - Math.cos(V.yaw) * side, hz = P.z + 1.58; let d = V.want; for (let r = .3; r < V.want; r += .22) if (world.dist(hx - D.x * r, hy + D.z * r) < .22 && hz - D.y * r < 30) { d = Math.max(.7, r - .3); break; }
  if (D.y > 0) d = Math.min(d, (hz - P.z - .25) / D.y); V.d += (d - V.d) * (1 - Math.exp(-dt * (d < V.d ? 22 : 5))); cam.position.set(hx - D.x * V.d, hz - D.y * V.d, -hy - D.z * V.d); T.copy(cam.position).add(D); cam.lookAt(T);
}

// ---------------------------------------------------------------- vehicles, drone, photos, phone
let saved = {}; try { saved = JSON.parse(localStorage.getItem('bagmane-3d-set')) || {}; } catch { } const keep = () => { try { localStorage.setItem('bagmane-3d-set', JSON.stringify(saved)); } catch { } };
const pedal = { gas: 0, brake: 0 }, moving = () => P.ride ? [P.ride, ...traffic.cars, ...traffic.left] : [...traffic.cars, ...traffic.left];
function roof() { if (day && P.rt === (P.x | 0) * 4096 + (P.y | 0)) return P.roof; P.rt = (P.x | 0) * 4096 + (P.y | 0); let r = false; for (const p of Object.values(core.foot)) { let c = false; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if ((a[1] > P.y) !== (b[1] > P.y) && P.x < (b[0] - a[0]) * (P.y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } r ||= c; } return P.roof = r; }
function ridealong(dt) {
  const thr = Math.max(-1, Math.min(1, (K.has('f') ? 1 : 0) - (K.has('b') ? 1 : 0) + pedal.gas - pedal.brake)), st = Math.max(-1, Math.min(1, (K.has('l') ? 1 : 0) - (K.has('r') ? 1 : 0) - stick.x)), c = drive.update(dt, thr, st, K.has('hand')); P.x = c.x; P.y = c.y; P.z = c.z; P.yaw = c.a; P.v = Math.abs(c.v); P.vx = c.vx; P.vy = c.vy; if (c.hit > 1.2) snd.thud(c.hit);
  // wedged against something for a few seconds: set the vehicle back on the road
  if (thr && Math.hypot(c.x - (c.jx ?? 1e9), c.y - (c.jy ?? 1e9)) < 1.6) { if ((c.jam = (c.jam || 0) + dt) > 5) { const q = road(c.x, c.y); if (q && c.z < .5) { const f = Math.cos(q[2] - c.a) < 0 ? Math.PI : 0; c.x = q[0]; c.y = q[1]; c.a = q[2] + f; c.vx = c.vy = 0; c.steer = 0; tip('Back on the road'); } c.jam = 0; } } else { c.jam = 0; c.jx = c.x; c.jy = c.y; }
  const o = c.s.seat; if (o) { person.root.visible = !V.first; person.root.position.set(o[0], o[1], o[2]); person.root.scale.setScalar(o[3]); person.root.rotation.y = Math.PI / 2; person.sit(-c.steer); } else person.root.visible = false;
  const k = Math.round(Math.abs(c.v) * 3.6); if (k !== P.kmh) { P.kmh = k; $('kmh').textContent = k; }
}
function chase(dt, D) {
  const c = P.ride, S = c.s, sp = Math.min(1, Math.abs(c.v) / 26); V.idle = (V.idle ?? 9) + dt; const back = c.v < -1.5 ? Math.PI : 0; if (V.idle > 1.1 && Math.abs(c.v) > 1.2 || V.first) { let d = c.a + (V.first ? 0 : back) - V.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); V.yaw += d * (1 - Math.exp(-dt * (V.first ? (V.idle > 1 ? 8 : 0) : 2.2 + sp * 2.4))); if (V.idle > 2.5) V.pitch += ((V.first ? 0 : -.13) - V.pitch) * Math.min(1, dt * 1.6); }
  const cp = Math.cos(V.pitch); D.set(Math.cos(V.yaw) * cp, Math.sin(V.pitch), -Math.sin(V.yaw) * cp); const want = calm ? 0 : sp * 15; if (Math.abs(want - kick) > .15) { kick += (want - kick) * Math.min(1, dt * 3); cam.fov = (innerWidth < innerHeight ? 74 : 60) + kick; cam.updateProjectionMatrix(); } if (post) post.out.uniforms.speed.value = calm ? 0 : Math.max(0, sp - .45);
  if (V.first) { const f = S.seat ? .15 : c.len * .52, h = S.seat ? 1.42 : c.kind === 4 ? 2.3 : 1.16, ca = Math.cos(c.a), sa = Math.sin(c.a); cam.position.set(c.x + ca * f, c.z + h, -(c.y + sa * f)); T.copy(cam.position).add(D); cam.lookAt(T); cam.rotateZ(-c.roll * .6); return; }
  const hz = c.z + 1.35 + c.m.h * .22, w = (S.cam + sp * 1.6) * V.want / 4.4; let d = w; for (let r = 1; r < w; r += .3) if (world.dist(c.x - D.x * r, c.y + D.z * r) < .2 && hz - D.y * r < 12 && c.z < .6 && r > c.len) { d = Math.max(c.len + .6, r - .3); break; } if (D.y > 0) d = Math.min(d, (hz - c.z - .3) / D.y);
  V.d += (d - V.d) * (1 - Math.exp(-dt * (d < V.d ? 14 : 4))); const j = calm ? 0 : c.shake * .05; cam.position.set(c.x - D.x * V.d + (Math.random() - .5) * j, hz - D.y * V.d + (Math.random() - .5) * j, -c.y - D.z * V.d); T.copy(cam.position).add(D); cam.lookAt(T);
}
let cand = null; const kindName = k => ({ 0: 'hatchback', 1: 'sedan', 2: 'SUV', 3: 'auto', 4: 'bus', 5: 'van', 6: 'scooter' })[k];
function prompt() {
  let t = ''; cand = null; if (!photo && !drone) { if (P.ride) { if (Math.abs(P.ride.v) < 3) t = 'Get out'; } else { const p = people.closest(P, 1.9), f = drive.find(P); if (p && !(p.look > 0)) { cand = { p }; t = `Talk to ${p.name}`; } else if (f) { cand = { f }; t = `Get in the ${kindName(f.k)}`; } } } const e = $('act'); if (e.dataset.t !== t) { e.dataset.t = t; e.hidden = !t; $('actT').textContent = t; }
}
function act(force) {
  if (photo || drone && force !== true) return; if (P.ride) { if (Math.abs(P.ride.v) > 3 && force !== true) return tip('Slow down to get out'); const [x, y] = drive.leave(); P.ride = null; scene.add(person.root); person.root.scale.setScalar(1); P.x = x; P.y = y; P.vx = P.vy = 0; V.d = 3; kick = 0; if (post) post.out.uniforms.speed.value = 0; document.body.classList.remove('driving'); resize(); prompt(); return; }
  prompt(); if (!cand) return; if (cand.p) { say(cand.p.name, people.talk(cand.p, day)); return; }
  const was = cand.f.kind, k = cand.f.k; drive.enter(cand.f); P.ride = drive.c; if (P.ride.s.seat) { P.ride.m.root.add(person.root); } P.yaw = P.ride.a; V.idle = 9; V.d = 3; document.body.classList.add('driving'); snd.tap(); if (was === 'cars') say('Driver', ['Take it, I was going for chai anyway.', 'Mind the speed breakers!', 'Sure, boss. Keys are inside.'][Math.random() * 3 | 0]); tip(touch ? 'Left thumb steers, pedals are on the right' : 'W A S D to drive, Space for handbrake, H to honk', 4200); prompt();
}
function horn() { if (mode !== 'walk') return; if (!P.ride) return; snd.horn(P.ride.kind); for (const p of people.list) if (!p.fixed && Math.hypot(p.x - P.x, p.y - P.y) < 12) p.look = 1.2; for (const c of traffic.cars) if (Math.hypot(c.x - P.x, c.y - P.y) < 16) c.wait = Math.max(0, c.wait - 1); }
function lights() {
  const on = Math.max(day.night, day.rain * .5), R = P.ride; U.uHeadP.value.w = 0; if (R && on > .2) { const ca = Math.cos(R.a), sa = Math.sin(R.a); U.uHeadP.value.set(R.x + ca * R.len, R.z + .72, -(R.y + sa * R.len), 1.5 * on); U.uHeadD.value.set(ca, -.045, -sa).normalize(); }
  glow.begin(); if (on > .05) for (const c of moving()) { const d = Math.hypot(c.x - P.x, c.y - P.y); if (d > 330 || c.age !== undefined) continue; const ca = Math.cos(c.a), sa = Math.sin(c.a), w = (c.hw || 1) * .72, br = c === R ? R.thr < 0 || K.has('hand') : c.stun > 0 || c.v < 1.5, one = w < .3, n = one ? c.len * .62 : c.len + .06; for (const s of one ? [0] : [w, -w]) { glow.add(c.x + ca * n - sa * s, c.y + sa * n + ca * s, (c.z || .1) + (one ? .82 : .68), 1.25, 1.15, 1, .62); glow.add(c.x - ca * (c.len + .06) - sa * s, c.y - sa * (c.len + .06) + ca * s, (c.z || .1) + .78, br ? 1.8 : .8, .05, .03, br ? .6 : .38); } } glow.end(); glow.mesh.visible = on > .05;
}
function setDrone(v) { v = !!v; if (v === !!drone) return; if (v) { if (!play.s.drone) return tip('Rent the drone from your phone first'); if (P.ride && Math.abs(P.ride.v) > 1) return tip('Stop the vehicle to launch the drone'); drone = { p: [P.x, P.z + 3, -P.y], v: [0, 0, 0] }; V.pitch = -.15; tip(touch ? 'Stick flies where you look' : 'W A S D to fly where you look, Space for up, Shift for speed, G to land', 5200); } else { drone = null; V.d = 3; V.pitch = -.05; } document.body.classList.toggle('drone', v); person.root.visible = true; }
function fly(dt) { const f = (K.has('f') ? 1 : 0) - (K.has('b') ? 1 : 0) - stick.y, s = (K.has('r') ? 1 : 0) - (K.has('l') ? 1 : 0) + stick.x, sp = K.has('run') ? 24 : 11, cp = Math.cos(V.pitch), c = Math.cos(V.yaw), n = Math.sin(V.yaw), w = [(c * cp * f + n * s) * sp, (Math.sin(V.pitch) * f + (K.has('hand') ? .7 : 0)) * sp, (-n * cp * f + c * s) * sp], k = 1 - Math.exp(-dt * 2.6), o = drone.p; for (let i = 0; i < 3; i++) drone.v[i] += (w[i] - drone.v[i]) * k; const x = o[0] + drone.v[0] * dt, z = o[2] + drone.v[2] * dt, y = Math.max(1.2, Math.min(140, o[1] + drone.v[1] * dt)); if (Math.abs(x) < 505 && Math.abs(z) < 505 && (y > 48 || world.dist(x, -z) > .5 || world.dist(o[0], -o[2]) <= .5)) { o[0] = x; o[2] = z; } o[1] = y; P.vx = P.vy = P.v = 0; }
function setPhoto(v) { v = !!v; if (v === !!photo || mode !== 'walk') return; phone(false); if (v) { photo = { p: cam.position.toArray(), fov: 50 }; $('fov').value = 50; } else photo = null; document.body.classList.toggle('photo', v); $('photo').hidden = !v; resize(); if (v && document.pointerLockElement) document.exitPointerLock(); }
function snap() { const s = scale; scale = 1; resize(); const pin = play.pin.visible; play.pin.visible = false; step(0, performance.now() / 1000); $('view').toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `bagmane-${Date.now()}.jpg`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); }, 'image/jpeg', .93); play.pin.visible = pin; scale = s; resize(); snd.shutter(); const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
function setCine(v) { cine = !!v; if (v && !post) post = new Post(renderer); $('sCine').setAttribute('aria-pressed', cine); resize(); }
function phone(v) { const e = $('phone'); v = v ?? e.hidden; if (mode !== 'walk') return; e.hidden = !v; document.body.classList.toggle('calling', v); $('bPhone').setAttribute('aria-expanded', v); if (v) { document.exitPointerLock && document.exitPointerLock(); fillPhone(); snd.tap(); } else view.focus({ preventScroll: true }); }
function fillPhone() {
  const S = play.s, L = $('errands'); L.replaceChildren(...ERRANDS.map(e => { const b = document.createElement('button'), on = play.m && play.m.id === e.id; b.innerHTML = `<b>${e.name}</b><span>${e.note}</span><i>${on ? 'Tap to stop' : e.id === 'dash' && S.best ? `Best ${Math.floor(S.best / 60)}:${String(Math.floor(S.best % 60)).padStart(2, '0')}` : e.pay}</i>`; b.setAttribute('aria-pressed', !!on); b.onclick = () => { if (on) { tray(false); play.stop('Errand stopped', ''); fillPhone(); } else { tray(false); setDrone(false); play.start(e.id); phone(false); } }; return b; }));
  $('pCards').textContent = `${S.cards.length} of 10 lost ID cards found`; $('sDrone').querySelector('span').textContent = S.drone ? 'Fly' : 'Rent for 150 coins'; $('sRadio').querySelector('span').textContent = snd.st ? STATIONS[snd.st][0] : 'Off'; $('sRain').setAttribute('aria-pressed', day.want === 1); $('sSound').setAttribute('aria-pressed', snd.on); coins();
}
function radio(d) { const s = snd.tune(snd.st + d); tip(snd.st ? `${s[0]}: ${s[1]}` : 'Radio off'); if (!$('phone').hidden) fillPhone(); }
const coins = () => { for (const i of ['coins', 'pCoins']) $(i).textContent = play.s.coins; };
function nextTime() { skip((day.phase + 1) % 3); tip(`${day.clock()}`); }
let toT, sayT; function toast(t, sub = '') { const e = $('toast'); e.innerHTML = ''; const b = document.createElement('b'), s = document.createElement('span'); b.textContent = t; s.textContent = sub; e.append(b, s); e.hidden = false; clearTimeout(toT); toT = setTimeout(() => e.hidden = true, 3600); }
function say(n, t) { const e = $('say'); e.innerHTML = ''; const b = document.createElement('b'); b.textContent = n; e.append(b, ' ' + t); e.hidden = false; clearTimeout(sayT); sayT = setTimeout(() => e.hidden = true, 4600); }
function goal(t, time = null, hot = false, bar = null) { const e = $('goal'); e.hidden = !t; if (!t) return; if ($('goalT').textContent !== t) $('goalT').textContent = t; $('goalC').textContent = time || ''; e.classList.toggle('hot', !!hot); $('goalB').hidden = bar === null; if (bar !== null) $('goalB').firstElementChild.style.transform = `scaleX(${bar})`; }
let cups = null; function tray(v) { if (v && !cups) { cups = new THREE.Group(); const m = c => new THREE.MeshStandardMaterial({ color: c, roughness: .4 }); const d = new THREE.Mesh(new THREE.CylinderGeometry(.17, .15, .02, 24), m(0xb9bec0)); cups.add(d); for (let i = 0; i < 3; i++) { const a = i * 2.09, g = new THREE.Mesh(new THREE.CylinderGeometry(.032, .025, .085, 12), m(0xb5652e)); g.position.set(Math.cos(a) * .08, .05, Math.sin(a) * .08); cups.add(g); } cups.position.set(0, 1.08, .42); } if (cups) v ? person.root.add(cups) : cups.removeFromParent(); person.carry = v; }
// nearest point on the mapped roads: [x, y, heading, width]
function road(x, y) { let b = null, m = 1e9; for (const l of core.lanes) for (let i = 1; i < l.p.length; i++) { const p = l.p[i - 1], q = l.p[i], dx = q[0] - p[0], dy = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1))), X = p[0] + dx * t, Y = p[1] + dy * t, d = (X - x) ** 2 + (Y - y) ** 2; if (d < m && l.w > 3 && world.dist(X, Y) > 1.2) { m = d; b = [X, Y, Math.atan2(dy, dx), l.w]; } } return b; }
let gps = null;
function route(t) {     // shortest way along the lanes, for the line on the map; lanes too tight for a car are a last resort
  if (!gps) { gps = { E: [], out: new Map() }; const add = e => { e.id = gps.E.length; gps.E.push(e); (gps.out.get(e.from) || gps.out.set(e.from, []).get(e.from)).push(e); }, two = new Set(traffic.edges.map(e => e.from + '|' + e.to + '|' + e.L.toFixed(1)));
    for (const o of traffic.edges) { const e = { p: o.p, S: o.S, L: o.L, h: o.h, from: o.from, to: o.to, k: 1 }; for (let s = 1; s < o.L; s += 1.5) { const q = traffic.at(o, s); if (q[2] < 1 && Math.abs(q[0]) < 508 && Math.abs(q[1]) < 508 && world.dist(q[0], q[1]) < 1.35) { e.k = 25; break; } } add(e); if (!two.has(o.to + '|' + o.from + '|' + o.L.toFixed(1))) add({ ...e, p: [...o.p].reverse(), S: [...o.S].reverse().map(v => o.L - v), from: o.to, to: o.from, k: e.k * (o.h < 2 ? 7 : 1.4) }); } }
  if (!P.ride && Math.hypot(t.x - P.x, t.y - P.y) < 90) return [[P.x, P.y], [t.x, t.y]]; const near = (x, y) => { const L = []; let m = 1e9; for (const e of gps.E) for (let i = 1; i < e.p.length; i++) { const p = e.p[i - 1], q = e.p[i], dx = q[0] - p[0], dy = q[1] - p[1], k = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(p[0] + dx * k - x, p[1] + dy * k - y); if (d < m + .5) { L.push([d, e, i, e.S[i - 1] + k * (e.S[i] - e.S[i - 1])]); m = Math.min(m, d); } } return L.filter(l => l[0] < m + .5); };
  const A = near(P.x, P.y), B = near(t.x, t.y), D = new Map(), H = [], C = { 0: .8, 1: .85, 2: 1, 3: 1.25 }; for (const a of A) { const b = B.find(b => b[1] === a[1] && b[3] >= a[3]); if (b) return [[P.x, P.y], ...a[1].p.slice(a[2], b[2]), [t.x, t.y]]; H.push([(a[1].L - a[3]) * C[a[1].h] * a[1].k, a[1], null]); }
  while (H.length) { let mi = 0; for (let i = 1; i < H.length; i++) if (H[i][0] < H[mi][0]) mi = i; const [c, e, f] = H.splice(mi, 1)[0]; if (D.has(e.id)) continue; D.set(e.id, f); const hit = B.find(b => b[1] === e); if (hit && f) { const L = []; let q = f; const seq = [e.p.slice(0, hit[2])]; while (q) { const a = !D.get(q.id) && A.find(a => a[1] === q); seq.unshift(a ? q.p.slice(a[2]) : q.p); q = D.get(q.id); } for (const s of seq) L.push(...s); return [[P.x, P.y], ...L, [t.x, t.y]]; } for (const n of gps.out.get(e.to) || []) if (!D.has(n.id)) H.push([c + n.L * C[n.h] * n.k, n, e]); }
  return [[P.x, P.y], [t.x, t.y]];
}
function summon(kind) { let b = null; for (let r = 0; r < 60 && !b; r += 4) for (let a = 0; a < 6.28 && !b; a += .8) { const q = road(P.x + Math.cos(a) * r, P.y + Math.sin(a) * r); if (!q || q[3] < 5) continue; const o = q[3] / 2 - 1.15, x = q[0] - Math.sin(q[2]) * o, y = q[1] + Math.cos(q[2]) * o; if (Math.hypot(x - P.x, y - P.y) < 5 || world.dist(x, y) < 1 || moving().some(c => Math.hypot(c.x - x, c.y - y) < 6)) continue; b = [x, y, q[2]]; } b ||= [P.x + 5, P.y, 0]; const t = traffic.kinds[kind][0], T = traffic.types[t], c = { x: b[0], y: b[1], z: world.height(b[0], b[1]), a: b[2], t, len: T.half, hw: T.w, v: 0, age: -120 }; traffic.left.push(c); return c; }
function bay() { const L = traffic.parked.filter(p => { const k = traffic.types[p.t].m.kind, d = Math.hypot(p.x - P.x, p.y - P.y); return k < 3 && d > 50 && d < 260 && Math.abs(p.x) < 260 && Math.abs(p.y) < 260; }).filter(p => { for (const s of [1, -1]) { let ok = true; for (let r = 3; r < 9; r += 1) if (world.dist(p.x + Math.cos(p.a) * r * s, p.y + Math.sin(p.a) * r * s) < 1.1) ok = false; if (ok) return true; } return false; }), p = L[Math.random() * L.length | 0] || traffic.parked[0], T = traffic.types[p.t]; traffic.parked = traffic.parked.filter(q => q !== p); traffic.tick = 0; world.free(p.x, p.y, p.a, T.half, T.w); return { x: p.x, y: p.y, a: p.a }; }
function setup() {
  play = new Play({ P, scene, world, people, day, snd, spots: SPOTS, coins, toast, say, goal, tray, road, route, summon, bay, roof, cars: moving, busy: () => !!(drone || photo) }); coins(); snd.on = saved.sound ?? true;
  for (const [k, x, y] of [[6, -166, 26], [3, -186, 19], [1, -118, 21]]) { const q = road(x, y), o = q[3] / 2 - 1.1, t = traffic.kinds[k][0], T = traffic.types[t]; traffic.left.push({ x: q[0] - Math.sin(q[2]) * o, y: q[1] + Math.cos(q[2]) * o, z: .1, a: q[2], t, len: T.half, hw: T.w, v: 0, age: 0, keep: true }); }
}
$('act').onclick = () => act(); $('bPhone').onclick = () => phone(); $('pX').onclick = () => phone(false); $('sRadio').onclick = () => radio(1); $('sCam').onclick = () => setPhoto(true); $('sTime').onclick = nextTime; $('sRain').onclick = () => { day.want = day.want ? 0 : 1; day.nextRain = 200; fillPhone(); tip(day.want ? 'Clouds are gathering' : 'The rain is easing'); }; $('sSound').onclick = () => { snd.mute(snd.on); saved.sound = snd.on; keep(); fillPhone(); }; $('sCine').onclick = () => { setCine(!cine); saved.cine = cine; keep(); };
$('sDrone').onclick = () => { if (!play.s.drone) { if (play.s.coins < 150) return tip(`You need ${150 - play.s.coins} more coins`); play.s.coins -= 150; play.s.drone = true; play.save(); } phone(false); setDrone(true); }; $('bLand').onclick = () => setDrone(false); $('snap').onclick = snap; $('photoX').onclick = () => setPhoto(false); $('fov').oninput = e => { photo.fov = +e.target.value; resize(); };
for (const [i, k] of [['gas', 'gas'], ['brake', 'brake']]) { const e = $(i), s = v => ev => { ev.preventDefault(); pedal[k] = v; if (v) e.setPointerCapture(ev.pointerId); }; e.addEventListener('pointerdown', s(1)); e.addEventListener('pointerup', s(0)); e.addEventListener('pointercancel', s(0)); } $('horn').onpointerdown = horn;

// ---------------------------------------------------------------- maps and signs
const mapImg = document.createElement('canvas'); mapImg.width = mapImg.height = 1040;
function drawMap() {
  const g = mapImg.getContext('2d'), w = world.w, im = g.createImageData(w, w), C = [[222, 230, 214], [226, 214, 190], [196, 219, 176], [160, 196, 150], [214, 214, 210], [240, 236, 222], [236, 226, 208], [255, 255, 255], [140, 200, 150], [120, 200, 225], [120, 180, 215], [238, 236, 230], [180, 208, 160]];
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const s = y * w + x, d = ((w - 1 - y) * w + x) * 4, c = C[world.surf[s]] || C[0], b = world.sdf[s] < 118 && world.surf[s] !== 9 && world.surf[s] !== 10; im.data[d] = b ? 188 : c[0]; im.data[d + 1] = b ? 190 : c[1]; im.data[d + 2] = b ? 186 : c[2]; im.data[d + 3] = 255; }
  const t = document.createElement('canvas'); t.width = t.height = w; t.getContext('2d').putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, 1040, 1040);
  for (const [k, p] of Object.entries(core.foot)) { g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + half, half - y)); g.closePath(); g.fillStyle = '#0a5a44'; g.fill(); }
  const box = 300, ox = -20, oy = 25, pins = $('pins'); for (const n of Object.keys(SPOTS)) { const a = core.places.find(p => p.n === n).p, b = document.createElement('button'); b.textContent = n === 'Carina (Qualcomm)' ? 'Qualcomm' : n; b.style.left = ((a[0] - ox + box) / (2 * box) * 100) + '%'; b.style.top = ((oy + box - a[1]) / (2 * box) * 100) + '%'; b.onclick = () => { $('map').close(); goTo(n); }; pins.append(b); }
}
function goTo(n) { if (P.ride) act(true); setDrone(false); const [x, y, tx, ty] = SPOTS[n]; P.x = x; P.y = y; P.vx = P.vy = 0; unstick(); P.z = world.height(P.x, P.y); V.yaw = P.yaw = Math.atan2(ty - P.y, tx - P.x); V.pitch = .12; V.d = V.want; trees.update(P.x, P.y, true); near = null; }
function arrow(g, x, y, r) { g.save(); g.translate(x, y); g.rotate(-V.yaw + Math.PI / 2); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * .72, r * .8); g.lineTo(0, r * .42); g.lineTo(-r * .72, r * .8); g.closePath(); g.fillStyle = '#ffc72c'; g.strokeStyle = '#10201a'; g.lineWidth = r * .2; g.lineJoin = 'round'; g.stroke(); g.fill(); g.restore(); }
function openMap() { document.exitPointerLock && document.exitPointerLock(); K.clear(); const g = $('mapC').getContext('2d'), b = 300; g.drawImage(mapImg, -20 - b + half, half - 25 - b, 2 * b, 2 * b, 0, 0, 1000, 1000); if (play.target) { const m = (x, y) => [(x + 20 + b) / (2 * b) * 1000, (25 + b - y) / (2 * b) * 1000]; for (const [w, c] of [[14, '#0a5a44'], [8, '#ffc72c']]) { g.beginPath(); play.route.forEach(q => g.lineTo(...m(q[0], q[1]))); g.lineWidth = w; g.strokeStyle = c; g.lineJoin = 'round'; g.stroke(); } g.beginPath(); g.arc(...m(play.target.x, play.target.y), 15, 0, 7); g.fillStyle = '#ffc72c'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#10201a'; g.stroke(); } arrow(g, (P.x + 20 + b) / (2 * b) * 1000, (25 + b - P.y) / (2 * b) * 1000, 20); $('map').showModal(); }
function mini() { const g = $('miniC').getContext('2d'), R = P.ride ? 110 : 75; g.fillStyle = '#dee6d6'; g.fillRect(0, 0, 264, 264); g.drawImage(mapImg, P.x + half - R, half - P.y - R, 2 * R, 2 * R, 0, 0, 264, 264); const M = (x, y) => [(x - P.x + R) / R * 132, (P.y - y + R) / R * 132], line = (p, w, c) => { g.beginPath(); p.forEach(q => g.lineTo(...M(q[0], q[1]))); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }; g.lineJoin = g.lineCap = 'round'; if (Math.max(Math.abs(P.x), Math.abs(P.y)) > half - R) for (const l of core.lanes) line(l.p, l.w / R * 132, '#fff'); const tg = play.target; if (tg) { line(play.route, 9, '#0a5a44'); line(play.route, 5, '#ffc72c'); let [x, y] = M(tg.x, tg.y); x = Math.max(12, Math.min(252, x)); y = Math.max(12, Math.min(252, y)); g.beginPath(); g.arc(x, y, 9, 0, 7); g.fillStyle = '#ffc72c'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#10201a'; g.stroke(); } g.fillStyle = '#c0392b'; for (const c of traffic.cars) { const x = (c.x - P.x + R) / R * 132, y = (P.y - c.y + R) / R * 132; if (x > 0 && y > 0 && x < 264 && y < 264) g.fillRect(x - 2, y - 2, 4, 4); } arrow(g, 132, 132, 13); }
let near = null; const segD = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
const FN = { carinaW: 'Carina (Qualcomm)', carinaE: 'Carina (Qualcomm)' };
function whereAmI() {
  let best = null, bd = 1e9, bs = 1e9; for (const [k, p] of Object.entries(core.foot)) { let d = 1e9, c = false; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; d = Math.min(d, segD(P.x, P.y, a, b)); if ((a[1] > P.y) !== (b[1] > P.y) && P.x < (b[0] - a[0]) * (P.y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } if (c) d = 0; let mx = 0, my = 0; p.forEach(q => { mx += q[0] / p.length; my += q[1] / p.length; }); const l = Math.hypot(mx - P.x, my - P.y) || 1, sc = d - 26 * ((mx - P.x) * Math.cos(V.yaw) + (my - P.y) * Math.sin(V.yaw)) / l; if (sc < bs) { bs = sc; bd = d; best = k; } }
  const n = FN[best] || best[0].toUpperCase() + best.slice(1).replace(/(\d)/, ' $1'), key = bd < 48 ? n : 'away' + n + Math.round(bd / 10); if (key === near) return; near = key;
  if (bd < 48) { $('hereName').textContent = n; $('hereNote').textContent = NOTES[n] || ''; } else { $('hereName').textContent = 'Around the campus'; $('hereNote').textContent = `${n} is ${Math.round(bd / 10) * 10} m away`; }
}

// ---------------------------------------------------------------- frame
function resize() { const z = photo ? photo.fov : 0; const w = innerWidth, h = innerHeight; renderer.setPixelRatio(DPR * scale); renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = z || (w < h ? 74 : 60) + kick; cam.updateProjectionMatrix(); const r = renderer.getPixelRatio(); post && post.size(Math.round(w * r), Math.round(h * r)); if (glow) glow.m.uniforms.uH.value = h * r; } addEventListener('resize', resize);
let kick = 0, odd = 0, last = 0, slow = 0, ema = 16, cnt = 0;
function loop(now) {
  requestAnimationFrame(loop); if (document.hidden) { last = now; return; } const raw = now - last || 16; last = now; const dt = Math.min(raw / 1000, .05); step(dt, now / 1000);
  ema += (Math.min(raw, 100) - ema) * .04; if (++cnt % 90 === 0 && !Q.has('fixed')) { const s = ema > 24 ? Math.max(.5, scale - .1) : ema < 17.5 && scale < 1 ? Math.min(1, scale + .05) : scale; if (s !== scale) { scale = s; resize(); } }
}
function step(dt, t) {
  U.uTime.value = t % 1000; const live = mode === 'walk' && !$('map').open && !photo; if (live && drone) fly(dt); if (live && P.ride) ridealong(dt); else if (live && !drone) walk(dt); else if (!P.ride) { person.root.position.set(P.x, P.z, -P.y); person.root.rotation.y = P.yaw + Math.PI / 2 + (mode === 'intro' ? 1.4 : 0); person.animate(dt, 0); }
  if (!photo) { traffic.update(dt, P); people.update(dt, P, moving(), day); if (mode === 'walk') day.update(dt); if (traffic.honk) { snd.horn(traffic.types[traffic.honk.t].m.kind, .05); traffic.honk = null; } } light(); rain.visible = day.rain > .02; if (mode === 'walk' && !photo) play.update(dt, t); camera(dt, t); lights(); const f = mode === 'intro' ? [cam.position.x, -cam.position.z] : [P.x, P.y]; trees.update(f[0], f[1]); trees.grassM.uniforms.uC.value.set(f[0], -f[1]);
  if ((slow -= dt) < 0) { slow = .12; world.stream(P.x, P.y, hi ? 330 : 190); if (mode === 'walk') { mini(); whereAmI(); prompt(); label(); if ($('pClock').textContent !== day.clock()) $('pClock').textContent = day.clock(); } }
  const s = U.uSun.value, q = sr * 2 / sun.shadow.mapSize.x, cx = Math.round((mode === 'intro' ? -146 : P.x) / (q * 8)) * q * 8, cz = Math.round((mode === 'intro' ? -40 : -P.y) / (q * 8)) * q * 8; sun.target.position.set(cx, 0, cz); sun.position.set(cx, 0, cz).addScaledVector(s, 150);
  renderer.info.reset(); renderer.shadowMap.needsUpdate = (odd ^= 1) === 1 || ema < 15; cine && post ? post.render(scene, cam) : renderer.render(scene, cam);
  snd.frame({ ride: P.ride, v: P.ride ? P.ride.v : 0, thr: P.ride ? P.ride.thr : 0, slip: P.ride ? P.ride.slip : 0, rain: day.rain, roof: roof(), night: day.night, speed: P.ride ? Math.abs(P.ride.v) : 0 });
}
boot().catch(e => fail(e, 'Check your connection and reload the page. If it keeps happening, your browser may be too old for this page.'));
window.app = { P, V, U, step, begin, goTo, skip, act, phone, setDrone, setPhoto, setCine, snd, get day() { return day; }, get people() { return people; }, get drive() { return drive; }, get play() { return play; }, get post() { return post; }, renderer, scene, cam, get world() { return world; }, get traffic() { return traffic; }, get person() { return person; }, get trees() { return trees; }, resize, K };
