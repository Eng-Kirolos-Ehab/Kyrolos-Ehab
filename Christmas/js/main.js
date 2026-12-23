import { createFire, HEARTH } from './fire.js?v=1798022341';
import * as THREE from 'three';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
import * as C from './catalog.js?v=1798022341';
import { buildModel, initThumbs, thumbnail, snapshot, gold } from './models.js?v=1798022341';
import * as store from './store.js?v=1798022341';
import { Y0, Y1, spec, radius, pointOn, hang, makeTree, floorShadow, makeBase, makeGarlands, makeLeds } from './tree.js?v=1798022341';
import { connect, makeCode } from './net.js?v=1798022341';

const $ = s => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 10);
const KEY = 'xmas.current', SLOTS = 'xmas.slots';
const rooms = await (await fetch('assets/rooms/rooms.json')).json();

/* ================= state ================= */
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// one number per device, so counting survives a change of name
const myId = localStorage.getItem('xmas.uid') || newId();
localStorage.setItem('xmas.uid', myId);
const fresh = () => ({ v: 1, id: newId(), tree: 'classic', room: 4, base: 'basket', gifts: true, topper: null, garlands: [], led: { style: 'warm', mode: 'twinkle', density: 2 }, mood: 'evening', items: {}, photos: {} });
let state = fresh();
const history = [];
let net = null, code = null, me = localStorage.getItem('xmas.name') || '';

let saveTimer;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch { toast('مساحة المتصفح مليانة، احفظوا في ملف 💾'); }
  }, 400);
  keepSoon();
}

// Every change goes through here so it saves, syncs and can be undone.
function apply(op, local = true) {
  let inverse;
  if (op.t === 'put') { const old = state.items[op.id]; inverse = old ? { t: 'put', id: op.id, item: old } : { t: 'del', id: op.id }; state.items[op.id] = op.item; syncItem(op.id); }
  else if (op.t === 'del') { const old = state.items[op.id]; if (!old) return; inverse = { t: 'put', id: op.id, item: old }; delete state.items[op.id]; syncItem(op.id); }
  else if (op.t === 'set') { inverse = { t: 'set', key: op.key, val: structuredClone(state[op.key]) }; state[op.key] = op.val; syncScene(op.key); }
  else if (op.t === 'photo') { state.photos[op.id] = op.data; renderPanel(); }
  persist();
  if (local && op.t === 'put' && !inverse.item) op.item.by = myId;
  if (local) { if (inverse) history.push(inverse); if (history.length > 80) history.shift(); net?.send(op); }
}
const set = (key, val) => apply({ t: 'set', key, val });
function undo() {
  const op = history.pop(); if (!op) return toast('مفيش حاجة أرجعها');
  apply(op, false); net?.send(op);
}

/* ================= 3D ================= */
const stage = $('#stage'), canvas = $('#view'), roomImg = $('#room');
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
renderer.debug.checkShaderErrors = false;          // lets the phone compile shaders without stalling on each one
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
const envFor = r => new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
const scene = new THREE.Scene();
scene.environment = envFor(renderer); scene.environmentIntensity = 0.9;
const pmrem = new THREE.PMREMGenerator(renderer), envCache = new Map();
function roomEnv(id) {
  const use = t => { if (state.room === id) scene.environment = t; };
  if (envCache.has(id)) return use(envCache.get(id));
  new THREE.TextureLoader().load(`assets/rooms/room${id}.webp`, photo => {
    photo.colorSpace = THREE.SRGBColorSpace; photo.wrapS = THREE.MirroredRepeatWrapping; photo.repeat.x = 2;
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.MeshBasicMaterial({ map: photo, side: THREE.BackSide })));
    for (const [color, power, x, y, z, size] of [['#fff1d6', 9, -5, 5, 6, 2.6], ['#ff9a3c', 6, -8, -1, 3, 2], ['#a9caff', 4, 7, 2, -2, 2.4], ['#ffffff', 5, 3, 7, 3, 1.4]]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
      p.position.set(x, y, z).setLength(9); p.lookAt(0, 0, 0); s.add(p);
    }
    const t = pmrem.fromScene(s, 0.02).texture; envCache.set(id, t); photo.dispose(); use(t);
  });
}
const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 200);
scene.add(new THREE.HemisphereLight('#fff2dd', '#2a1a10', 0.95));
const hemi = scene.children.at(-1);
const key = new THREE.DirectionalLight('#ffe0b0', 1.7); key.position.set(-4, 5, 6); scene.add(key);
const rim = new THREE.DirectionalLight('#9fc4ff', 0.6); rim.position.set(5, 3, -3); scene.add(rim);
const tint = new THREE.PointLight('#ffc56e', 0, 7, 1.6); tint.position.set(0, 1.6, 2.1); scene.add(tint);

const world = new THREE.Group(); scene.add(world);        // rotates with the viewer
scene.add(floorShadow());
const itemsGroup = new THREE.Group(); world.add(itemsGroup);
let treeObj, baseObj, garlandObj, ledObj, topObj, topSeq = 0;
const meshes = new Map(), seqs = new Map();

function place(holder, item) {
  const t = spec(state.tree);
  const size = (item.k === 'frame' ? 0.46 : 0.36) * item.s;
  hang(t, item.h, item.a, size * 0.47 + 0.05, holder.position);        // tied to a real bough
  holder.rotation.set(0, Math.atan2(holder.position.x, holder.position.z), 0);
}
const dotTexture = (stops) => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  stops.forEach(s => g.addColorStop(...s)); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
};
const shadowMat = new THREE.SpriteMaterial({ map: dotTexture([[0, 'rgba(0,0,0,.55)'], [1, 'rgba(0,0,0,0)']]), depthWrite: false, transparent: true });
const sparkMat = new THREE.SpriteMaterial({ map: dotTexture([[0, '#fff'], [0.3, 'rgba(255,214,120,.9)'], [1, 'rgba(255,180,60,0)']]), depthWrite: false, depthTest: false, transparent: true, blending: THREE.AdditiveBlending });
const sparks = [];
function burst(at, count = 22) {
  for (let i = 0; i < count; i++) {
    const s = new THREE.Sprite(sparkMat); s.position.copy(at);
    const a = Math.random() * 6.3, v = 0.5 + Math.random() * 1.3;
    s.userData = { v: new THREE.Vector3(Math.cos(a) * v, Math.sin(a) * v + 0.4, Math.random() * 0.8), born: performance.now(), life: 500 + Math.random() * 600, size: 0.05 + Math.random() * 0.11 };
    s.scale.setScalar(0); sparks.push(s); world.add(s);
  }
}
const threadGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.075, 5).translate(0, 0.0375, 0);
const threadMat = new THREE.MeshStandardMaterial({ color: '#e2b650', metalness: 0.7, roughness: 0.35, emissive: '#3a2805' });
async function syncItem(id) {
  const item = state.items[id], seq = (seqs.get(id) || 0) + 1; seqs.set(id, seq);
  let holder = meshes.get(id);
  if (!item) { if (holder) itemsGroup.remove(holder); meshes.delete(id); if (selected === id) select(null); return; }
  const sig = [item.k, item.shape, item.color, item.photo, item.zoom, item.shift].join('|');
  if (!holder || holder.userData.sig !== sig) {
    const model = await buildModel(item, state.photos);
    if (seqs.get(id) !== seq) return;
    holder = meshes.get(id);
    const born = !holder && ready;
    if (holder) itemsGroup.remove(holder);
    holder = new THREE.Group(); holder.add(model);
    const shade = new THREE.Sprite(shadowMat); shade.position.set(0.03, -0.04, -0.09); holder.add(shade);
    const thread = new THREE.Mesh(threadGeo, threadMat); holder.add(thread);
    holder.userData = { id, sig, born: born ? performance.now() : 0 };
    meshes.set(id, holder); itemsGroup.add(holder);
    if (born === false || born === undefined) holder.userData.born = 0; else setTimeout(() => burst(holder.position), 30);
  }
  const now = state.items[id]; if (!now) return;
  place(holder, now);
  const m = holder.children[0];
  holder.userData.scale = (now.k === 'frame' ? 0.46 : 0.36) * now.s;
  holder.children[1].scale.setScalar(holder.userData.scale * 1.35);
  m.scale.setScalar(holder.userData.scale);
  holder.children[2].position.y = holder.userData.scale * 0.46;
  holder.userData.tilt = now.tilt || 0;
}

async function syncTop() {
  const seq = ++topSeq;
  const m = state.topper ? await buildModel({ k: state.topper }) : null;
  if (seq !== topSeq) return;
  if (topObj) world.remove(topObj);
  topObj = m;
  if (m) { m.scale.setScalar(C.byId[state.topper].type === 'star' ? 0.68 : 0.62); m.position.y = Y1 + 0.2; world.add(m); }
}
function swap(old, next) { if (old) { world.remove(old); old.userData.dispose?.(); } if (next) world.add(next); return next; }
function syncScene(what) {
  const all = !what;
  if (all || what === 'tree') { treeObj = swap(treeObj, makeTree(state.tree)); for (const [id, h] of meshes) state.items[id] && place(h, state.items[id]); }
  if (all || what === 'base' || what === 'gifts') baseObj = swap(baseObj, makeBase(state.base, state.gifts));
  if (all || what === 'tree' || what === 'garlands') garlandObj = swap(garlandObj, makeGarlands(state.tree, state.garlands));
  if (all || what === 'tree' || what === 'led') {
    ledObj = swap(ledObj, makeLeds(state.tree, state.led));
    tint.intensity = ledObj ? 2.2 : 0; if (ledObj) tint.color.set(ledObj.userData.colors[0]);
    sizeGlow();
  }
  if (all || what === 'topper') syncTop();
  if (all || what === 'room') {
    roomEnv(state.room);
  }
  if (all || what === 'mood' || what === 'led') syncMood();
  if (all || what === 'room') { roomImg.src = `assets/rooms/room${state.room}.webp`; $('#backdrop').style.backgroundImage = `url(${roomImg.src})`; layout(); }
  renderPanel();
}
let ready = false;
async function syncAll() {
  ready = false;
  for (const h of meshes.values()) itemsGroup.remove(h);
  meshes.clear(); select(null); syncScene();
  await Promise.all(Object.keys(state.items).map(syncItem));
  ready = true;
}

/* ---------- mood: evening / cosy / night ---------- */
const MOODS = { day: [1, 0.95, 1.7, 0.9, 0.55], evening: [0.62, 0.66, 1.15, 0.7, 1], night: [0.27, 0.3, 0.55, 0.42, 1.5] };  // room, sky light, key light, reflections, halo
function syncMood() {
  const [room, sky, sun, env, halo] = MOODS[state.mood] || MOODS.evening;
  roomImg.style.filter = fireCanvas.style.filter = room === 1 ? 'none' : `brightness(${room}) saturate(1.08)`;
  hemi.intensity = sky; key.intensity = sun; scene.environmentIntensity = env;
  if (ledObj) { ledObj.userData.uniforms.power.value = halo; tint.intensity = 1.6 + halo * 2.4; }
}

/* ---------- framing: the 3D tree stands on the floor of the room photo ---------- */
const contain = () => { const r = rooms.find(x => x.id === state.room), w = stage.clientWidth, h = stage.clientHeight; return Math.min(w / r.w, h / r.h) / Math.max(w / r.w, h / r.h); };   // zoom at which the whole photo shows
let zoom = 1, pan = { x: 0, y: 0 }, ppu = 100;
const fireCanvas = $('#fire'), fire3d = createFire(fireCanvas);
roomImg.addEventListener('load', () => { fire3d.load(roomImg, state.room); layout(); });
const FIRE = { 1: [563, 700], 2: [130, 700], 3: [235, 670], 4: [590, 670] };
function layout() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio, w < 700 ? 1.75 : 2));
  renderer.setSize(w, h, false);
  const r = rooms.find(x => x.id === state.room), t = spec(state.tree);
  const cover = Math.max(w / r.w, h / r.h);
  const treeW = 2 * t.R + 0.5, total = Y1 + 0.62;
  const hpx = Math.min((r.base - r.top) * cover, (h - 62) * 0.97, w * 0.97 * total / treeW);
  // keep the tree centred, never showing past the photo edges
  const left = THREE.MathUtils.clamp(w / 2 - r.x * cover, w - r.w * cover, 0);
  const floor = Math.min(h - hpx * 0.02 - 6, Math.max(r.base * cover, hpx + 58));
  const top = THREE.MathUtils.clamp(floor - r.base * cover, h - r.h * cover, 0);
  const sx = left + r.x * cover, sy = top + r.base * cover;
  const Z = (px, c, p) => c + (px - c) * zoom + p;
  // zooming out slides towards the full photo, centred, with the tree at its true size in the room
  const k = zoom < 1 ? Math.min(1, (1 - zoom) / Math.max(0.001, 1 - contain())) : 0, mix = THREE.MathUtils.lerp;
  const bx = mix(Z(left, w / 2, pan.x), (w - r.w * cover * zoom) / 2, k), by = mix(Z(top, h / 2, pan.y), (h - r.h * cover * zoom) / 2, k);
  roomImg.style.width = r.w + 'px';
  roomImg.style.transform = `translate(${bx}px,${by}px) scale(${cover * zoom})`;
  const [x0, y0, x1, y1] = HEARTH[state.room];
  Object.assign(fireCanvas.style, { width: x1 - x0 + 'px', height: y1 - y0 + 'px', transform: `translate(${bx + x0 * cover * zoom}px,${by + y0 * cover * zoom}px) scale(${cover * zoom})` });
  const fire = FIRE[state.room], glow = $('#glow').style;
  glow.left = bx + fire[0] * cover * zoom + 'px'; glow.top = by + fire[1] * cover * zoom + 'px';
  ppu = mix(hpx / total * zoom, (r.base - r.top) * cover * zoom / total, k);
  const X = bx + r.x * cover * zoom, Y = by + r.base * cover * zoom;
  const dist = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * ppu);
  camera.aspect = w / h;
  camera.position.set(0, 2.1, dist);
  camera.setViewOffset(w, h, w / 2 - X, h / 2 - (Y - 2.1 * ppu), w, h);
  sizeGlow();
}
function sizeGlow() {
  if (ledObj) ledObj.userData.uniforms.size.value = 0.17 * ppu * renderer.getPixelRatio() * camera.position.z;
}
new ResizeObserver(layout).observe(stage);

let yaw = 0, yawTo = 0;
const born0 = performance.now();
renderer.setAnimationLoop(() => {
  const time = (performance.now() - born0) / 1000;
  yaw += (yawTo - yaw) * 0.16;
  world.rotation.y = yaw;
  if (ledObj) {
    const u = ledObj.userData; u.uniforms.time.value = time;
    let lit = 9;
    if (show) {
      const k = (performance.now() - show - 900) / 3800;
      lit = k < 0 ? -1 : Y0 + k * (Y1 - Y0 + 0.2);
      if (topObj) topObj.visible = k > 1;
      if (k > 1.05) { show = 0; lit = 9; burst(topObj ? topObj.position : new THREE.Vector3(0, Y1, 0.2), 90); syncMood(); }
    }
    u.uniforms.reveal.value = lit;
    u.bulbs.count = lit > 8 ? u.total : Math.round(u.total * THREE.MathUtils.clamp((lit - Y0) / (Y1 - Y0), 0, 1));
  }
  for (let n = sparks.length - 1; n >= 0; n--) {
    const s = sparks[n], d = s.userData, k = (performance.now() - d.born) / d.life;
    if (k >= 1) { world.remove(s); sparks.splice(n, 1); continue; }
    s.position.addScaledVector(d.v, 0.012); d.v.y -= 0.025; d.v.multiplyScalar(0.97);
    s.scale.setScalar(d.size * Math.sin(Math.PI * Math.min(1, k * 1.2 + 0.05)));
  }
  const now = performance.now();
  let i = 0;
  for (const h of meshes.values()) {
    const u = h.userData, m = h.children[0];
    const age = u.born ? (now - u.born) / 450 : 1;
    if (age < 1) m.scale.setScalar(u.scale * (1 + Math.sin(age * Math.PI) * 0.3));
    else if (u.born) { m.scale.setScalar(u.scale); u.born = 0; }
    m.rotation.z = u.tilt + Math.sin(time * 1.3 + i++ * 1.7) * 0.025 + (age < 1 ? Math.sin(age * 9) * 0.3 * (1 - age) : 0);
  }
  if (selRing.visible) {
    const h = meshes.get(selected);
    if (h) { selRing.position.copy(h.position); selRing.rotation.copy(h.rotation); selRing.scale.setScalar(h.userData.scale * 1.25 + Math.sin(time * 5) * 0.012); }
  }
  renderer.render(scene, camera);
  fire3d.frame(time);
});
let show = 0;
function ceremony(local = true) {
  if (!state.led.style) return toast('شغّلوا الليد الأول 💡');
  select(null); show = performance.now(); yawTo = Math.round(yawTo / (Math.PI * 2)) * Math.PI * 2;
  roomImg.style.filter = fireCanvas.style.filter = 'brightness(.12)'; hemi.intensity = 0.14; key.intensity = 0.2; scene.environmentIntensity = 0.18; tint.intensity = 0.3;
  setTimeout(() => toast('✨ ميري كريسماس ✨'), 4800);
  if (local) net?.send({ t: 'show' });
}
const selRing = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.018, 8, 48), new THREE.MeshBasicMaterial({ color: '#ffe08a', depthTest: false, transparent: true, opacity: 0.85 }));
selRing.visible = false; selRing.renderOrder = 9; world.add(selRing);
const buddy = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: '#7fd6ff', transparent: true, opacity: 0.9 }));
buddy.visible = false; world.add(buddy);

/* ================= picking ================= */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function cast(x, y) {
  const b = canvas.getBoundingClientRect();
  if (x < b.left || x > b.right || y < b.top || y > b.bottom) return false;
  ndc.set((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2);
  camera.updateMatrixWorld(); world.updateMatrixWorld(true);
  ray.setFromCamera(ndc, camera);
  return true;
}
// Where on the tree surface is the finger? -> {h, a}
function onTree(x, y) {
  if (!cast(x, y)) return null;
  const t = spec(state.tree);
  const o = world.worldToLocal(ray.ray.origin.clone()), d = ray.ray.direction.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, -yaw);
  const p = new THREE.Vector3(), slack = 14 / ppu;
  const f = s => {
    p.copy(o).addScaledVector(d, s);
    const h = (p.y - Y0) / (Y1 - Y0);
    if (h < -0.03 || h > 1.02) return 1;
    return Math.hypot(p.x, p.z) - radius(t, Math.max(0, h), Math.atan2(p.x, p.z)) - slack;
  };
  const from = Math.max(0, o.length() - 4), to = o.length() + 4;
  for (let s = from; s < to; s += 0.025) if (f(s) <= 0) {
    return { h: THREE.MathUtils.clamp((p.y - Y0) / (Y1 - Y0), 0.01, 0.95), a: Math.atan2(p.x, p.z) };
  }
  return null;
}
function itemAt(x, y) {
  if (!cast(x, y)) return null;
  const hit = ray.intersectObjects(itemsGroup.children, true)[0];
  if (!hit) return null;
  let o = hit.object; while (o.parent !== itemsGroup) o = o.parent;
  // ignore pieces hidden on the far side of the tree
  const p = o.position.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
  return p.z > -0.25 ? o.userData.id : null;
}

/* ================= interaction ================= */
let selected = null, armed = null, lastSize = {};
function select(id) {
  selected = id;
  const item = id && state.items[id];
  $('#selected').hidden = !item; selRing.visible = !!item;
  if (!item) { selected = null; return; }
  $('#selName').textContent = (item.k === 'frame' ? 'فريم صورة' : C.byId[item.k]?.name) + (item.by ? ` · ${item.by}` : '');
  $('#selSize').value = item.s; $('#selTilt').value = item.tilt || 0; $('#selZoom').value = item.zoom || 1; $('#selShift').value = item.shift || 0;
  document.querySelectorAll('.frameOnly').forEach(e => e.hidden = item.k !== 'frame');
}
for (const [el, prop] of [['#selSize', 's'], ['#selTilt', 'tilt'], ['#selZoom', 'zoom'], ['#selShift', 'shift']]) {
  $(el).addEventListener('input', e => {
    const item = state.items[selected]; if (!item) return;
    state.items[selected] = { ...item, [prop]: +e.target.value }; syncItem(selected);
  });
  let before;
  $(el).addEventListener('pointerdown', () => before = selected && structuredClone(state.items[selected]));
  $(el).addEventListener('change', () => {
    const item = state.items[selected]; if (!item) return;
    if (prop === 's') lastSize[item.k] = item.s;
    if (before) state.items[selected] = before;
    before = null;
    apply({ t: 'put', id: selected, item: { ...item } });
  });
}

function addItem(proto, spot) {
  const id = uid();
  apply({ t: 'put', id, item: { ...proto, ...spot, s: lastSize[proto.k] || 1, by: me || undefined } });
  navigator.vibrate?.(12);
}

// ghost that follows the finger while dragging
let ghost = null;
async function makeGhost(proto) {
  const g = document.createElement('img');
  g.style.cssText = 'position:fixed;left:-999px;top:0;width:76px;height:76px;object-fit:contain;pointer-events:none;z-index:40;filter:drop-shadow(0 8px 10px #0009)';
  document.body.append(g);
  g.src = await thumbFor(proto);
  return g;
}
const moveGhost = (x, y, touch) => ghost?.then(g => { g.style.left = x - 38 + 'px'; g.style.top = y - (touch ? 92 : 38) + 'px'; });
const dropGhost = () => { ghost?.then(g => g.remove()); ghost = null; };
const lift = e => (e.pointerType === 'touch' ? 54 : 0);   // keep the piece visible above the finger

function overTrash(x, y) {
  const r = $('#trash').getBoundingClientRect();
  return r.width && x > r.left - 20 && x < r.right + 20 && y > r.top - 20 && y < r.bottom + 20;
}

// drag from the tray
function draggable(el, proto) {
  el.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    const sx = e.clientX, sy = e.clientY; let live = false;
    const move = ev => {
      if (ev.pointerId !== e.pointerId) return;
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      const side = getComputedStyle(el).touchAction === 'pan-y';
      if (!live && Math.hypot(dx, dy) > 9 && (e.pointerType !== 'touch' || (side ? Math.abs(dx) > Math.abs(dy) : Math.abs(dy) > Math.abs(dx)))) { live = true; ghost = makeGhost(proto); select(null); }
      if (live) { ev.preventDefault(); moveGhost(ev.clientX, ev.clientY, e.pointerType === 'touch'); cursor(onTree(ev.clientX, ev.clientY - lift(ev))); }
    };
    const stop = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('touchmove', hold); };
    const hold = ev => { if (live) ev.preventDefault(); };
    const cancel = ev => { if (ev.pointerId !== e.pointerId) return; stop(); dropGhost(); cursor(null); };
    const up = ev => {
      if (ev.pointerId !== e.pointerId) return;
      stop();
      if (!live) return arm(proto, el);
      dropGhost(); cursor(null);
      const spot = onTree(ev.clientX, ev.clientY - lift(ev));
      if (spot) addItem(proto, spot); else toast('سيبها على فروع الشجرة 🌲');
    };
    addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', cancel);
    addEventListener('touchmove', hold, { passive: false });
  });
  el.addEventListener('contextmenu', e => e.preventDefault());
}
function arm(proto, el) {
  const same = armed && JSON.stringify(armed) === JSON.stringify(proto);
  armed = same ? null : proto;
  document.querySelectorAll('.it').forEach(e => e.classList.remove('on'));
  if (armed) { el.classList.add('on'); select(null); toast('دوس على المكان في الشجرة'); }
}

// gestures on the stage
const pointers = new Map();
let gesture = null;
stage.addEventListener('pointerdown', e => {
  stage.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    if (gesture?.type === 'move') { syncItem(gesture.id); document.body.classList.remove('moving'); }
    const [a, b] = [...pointers.values()];
    gesture = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, pan: { ...pan } };
    return;
  }
  const id = itemAt(e.clientX, e.clientY);
  gesture = { type: 'tap', id, x: e.clientX, y: e.clientY, yaw: yawTo };
});
stage.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId) || !gesture) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gesture.type === 'pinch') {
    if (pointers.size < 2) return;
    const [a, b] = [...pointers.values()];
    zoom = THREE.MathUtils.clamp(gesture.z * Math.hypot(a.x - b.x, a.y - b.y) / gesture.d, contain(), 3);
    pan = zoom <= 1 ? { x: 0, y: 0 } : { x: gesture.pan.x + (a.x + b.x) / 2 - gesture.mx, y: gesture.pan.y + (a.y + b.y) / 2 - gesture.my };
    return layout();
  }
  const dx = e.clientX - gesture.x;
  if (gesture.type === 'tap' && Math.hypot(dx, e.clientY - gesture.y) > 7) {
    gesture.type = gesture.id && !armed ? 'move' : 'spin';
    if (gesture.type === 'move') { select(null); document.body.classList.add('moving'); }
  }
  if (gesture.type === 'spin') yawTo = gesture.yaw + dx * 0.011;
  if (gesture.type === 'move') {
    const spot = onTree(e.clientX, e.clientY - lift(e)), h = meshes.get(gesture.id), item = state.items[gesture.id];
    $('#trash').classList.toggle('hot', overTrash(e.clientX, e.clientY));
    if (spot && h && item) { place(h, { ...item, ...spot }); cursor(spot); }
  }
});
function release(e, cancelled) {
  if (!pointers.delete(e.pointerId) || !gesture) return;
  const g = gesture;
  if (g.type === 'pinch') { if (!pointers.size) gesture = null; return; }
  gesture = null;
  if (g.type === 'move') {
    document.body.classList.remove('moving'); cursor(null);
    const item = state.items[g.id]; if (!item) return;
    const spot = onTree(e.clientX, e.clientY - lift(e));
    if (!cancelled && overTrash(e.clientX, e.clientY)) apply({ t: 'del', id: g.id });
    else if (!cancelled && spot) apply({ t: 'put', id: g.id, item: { ...item, ...spot } });
    else syncItem(g.id);
    $('#trash').classList.remove('hot');
  } else if (g.type === 'tap' && !cancelled) {
    if (armed) { const spot = onTree(e.clientX, e.clientY); if (spot) return addItem(armed, spot); }
    select(g.id);
  }
}
stage.addEventListener('pointerup', e => release(e, false));
stage.addEventListener('pointercancel', e => release(e, true));
stage.addEventListener('wheel', e => {
  e.preventDefault();
  zoom = THREE.MathUtils.clamp(zoom * (e.deltaY < 0 ? 1.12 : 0.89), contain(), 3);
  if (zoom <= 1) pan = { x: 0, y: 0 };
  else {
    const b = stage.getBoundingClientRect(), k = e.deltaY < 0 ? 0.12 : -0.11;
    pan.x -= (e.clientX - b.left - b.width / 2 - pan.x) * k; pan.y -= (e.clientY - b.top - b.height / 2 - pan.y) * k;
  }
  layout();
}, { passive: false });
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'ArrowLeft') yawTo -= 0.5;
  if (e.key === 'ArrowRight') yawTo += 0.5;
  if ((e.key === 'Delete' || e.key === 'Backspace') && selected) apply({ t: 'del', id: selected });
  if (e.key === 'z' && (e.ctrlKey || e.metaKey)) undo();
  if (e.key === 'Escape') { armed = null; select(null); renderPanel(); }
});
$('#handle').addEventListener('click', () => document.body.classList.toggle('mini'));
$('#spin').addEventListener('click', e => {
  const t = e.target.closest('button')?.dataset.turn; if (!t) return;
  yawTo += t === '2' ? Math.PI : +t * Math.PI / 4;
});

/* ================= panel ================= */
let cat = 'people', ui = { shape: 'round', color: 'gold', photo: null, finish: 'gloss' };
initThumbs(envFor);
const thumbFor = proto => {
  const def = C.byId[proto.k];
  return def?.type === 'img' ? Promise.resolve(`assets/orn/${proto.k}.webp`) : thumbnail(proto, state.photos);
};
function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids); return e;
}
function card(name, visual, on, click, cls = '') {
  const c = el('div', { className: `it ${on ? 'on' : ''} ${cls}` }, visual, el('small', { textContent: name }));
  if (click) c.onclick = click;
  return c;
}
function ornCard(proto, name) {
  const image = el('img', { alt: name, loading: 'lazy' });
  if (C.byId[proto.k]?.type === 'img') image.src = `assets/orn/${proto.k}.webp`;
  else thumbFor(proto).then(s => image.src = s);
  const c = card(name, image, armed && JSON.stringify(armed) === JSON.stringify(proto));
  draggable(c, proto);
  return c;
}
const chip = (text, on, click) => el('button', { textContent: text, className: on ? 'on' : '', onclick: click });
const icon = t => el('b', { textContent: t });
const dot = color => el('span', { className: 'swatch', style: `background:${color};color:${color}` });

let lastCat;
const CAT_ICON = Object.fromEntries(Object.entries({
  people: 'santa', animals: 'fox', glass: 'redball', balls: 'ball-stripes-red', bells: 'goldbell', sweets: 'cupcake', flora: 'poinsettia',
  toys: 'train', decor: 'gingerhouse', trees: 'minitree', top: 'star-gold', garland: 'velvetbow', led: 'lantern', base: 'giftbox',
}).map(([c, k]) => [c, { k }]));
CAT_ICON.frames = { k: 'frame', shape: 'heart', color: 'gold', photo: null };
function renderPanel() {
  const grid = $('#grid'), opts = $('#options'), scroll = [grid.scrollLeft, grid.scrollTop];
  const nav = $('#cats');
  if (!nav.children.length) for (const [id, , name] of C.CATS) {
    const image = el('img', { alt: '' });
    thumbFor(CAT_ICON[id]).then(s => image.src = s);
    nav.append(el('button', { onclick: () => { cat = id; armed = null; document.body.classList.remove('mini'); renderPanel(); } }, image, name));
  }
  $('#catName').textContent = C.CATS.find(c => c[0] === cat)[2];
  [...nav.children].forEach((b, i) => b.classList.toggle('on', C.CATS[i][0] === cat));
  grid.replaceChildren(); opts.replaceChildren();

  if (cat === 'frames') {
    opts.append(chip('➕ ضيف صورنا', false, () => $('#photoIn').click()));
    for (const [id, src] of Object.entries(state.photos))
      opts.append(el('img', { src, className: `ph ${ui.photo === id ? 'on' : ''}`, onclick: () => { ui.photo = id; renderPanel(); } }));
    for (const [id, hex] of C.METALS)
      opts.append(el('button', { className: `dot ${ui.color === id ? 'on' : ''}`, style: `background:${hex}`, title: id, onclick: () => { ui.color = id; renderPanel(); } }));
    if (!ui.photo || !state.photos[ui.photo]) ui.photo = Object.keys(state.photos)[0] || null;
    for (const [shape, name] of C.SHAPES) grid.append(ornCard({ k: 'frame', shape, color: ui.color, photo: ui.photo }, name));
  } else if (cat === 'balls') {
    for (const [f, name] of C.FINISHES) opts.append(chip(name, ui.finish === f, () => { ui.finish = f; renderPanel(); }));
    for (const d of C.ITEMS) if (d.cat === 'balls' && d.finish === ui.finish) grid.append(ornCard({ k: d.id }, d.name));
  } else if (cat === 'top') {
    grid.append(card('من غير', icon('🚫'), !state.topper, () => set('topper', null)));
    for (const id of C.TOPPERS) {
      const image = el('img', { alt: '' });
      thumbFor({ k: id }).then(s => image.src = s);
      grid.append(card(C.byId[id].name, image, state.topper === id, () => set('topper', id)));
    }
  } else if (cat === 'garland') {
    grid.append(card('شيل الكل', icon('🚫'), false, () => set('garlands', [])));
    for (const [id, name, color] of C.GARLANDS) {
      const on = state.garlands.includes(id);
      grid.append(card(name, dot(color), on, () => set('garlands', on ? state.garlands.filter(x => x !== id) : [...state.garlands, id])));
    }
  } else if (cat === 'led') {
    const led = patch => set('led', { ...state.led, ...patch });
    for (const [m, name] of C.LED_MODES) opts.append(chip(name, state.led.mode === m, () => led({ mode: m })));
    for (const [n, name] of [[1, 'خفيف'], [2, 'وسط'], [3, 'كتير']]) opts.append(chip(name, state.led.density === n, () => led({ density: n })));
    grid.append(card('طفي', icon('🌙'), !state.led.style, () => led({ style: null })));
    for (const [id, name, colors] of C.LEDS) {
      const d = dot(colors[0]); if (colors.length > 1) d.style.background = `conic-gradient(${colors.join(',')},${colors[0]})`;
      grid.append(card(name, d, state.led.style === id, () => led({ style: id })));
    }
  } else if (cat === 'base') {
    for (const [id, name] of C.BASES) grid.append(card(name, icon({ basket: '🧺', skirt: '🔴', wood: '🪵', stand: '⚙️' }[id]), state.base === id, () => set('base', id)));
    grid.append(card(state.gifts ? 'شيل الهدايا' : 'حط هدايا', icon('🎁'), state.gifts, () => set('gifts', !state.gifts)));
  } else {
    for (const d of C.ITEMS) if (d.cat === cat) grid.append(ornCard({ k: d.id }, d.name));
  }
  if (lastCat === cat) [grid.scrollLeft, grid.scrollTop] = scroll; else { grid.scrollLeft = 0; grid.scrollTop = 0; }
  lastCat = cat;
}

/* ---------- photos ---------- */
$('#photoIn').addEventListener('change', async e => {
  for (const file of e.target.files) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const k = Math.min(1, 640 / Math.max(bmp.width, bmp.height));
      const c = el('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const id = uid(); ui.photo = id;
      apply({ t: 'photo', id, data: c.toDataURL('image/jpeg', 0.82) });
    } catch { toast('الصورة دي مش بتفتح، جرب صورة تانية'); }
  }
  e.target.value = '';
});

/* ================= saving ================= */
function toast(text) {
  const t = $('#toast'); t.textContent = text; t.classList.add('show');
  clearTimeout(t._); t._ = setTimeout(() => t.classList.remove('show'), 2600);
}
function download(name, href) { el('a', { download: name, href }).click(); }
const stamp = () => new Date().toISOString().slice(0, 10);
function exportFile() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
  download(`shagaretna-${stamp()}.json`, url); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
function compose() {
  const b = stage.getBoundingClientRect(), k = renderer.getPixelRatio();
  const c = el('canvas', { width: Math.round(b.width * k), height: Math.round(b.height * k) }), x = c.getContext('2d');
  const r = roomImg.getBoundingClientRect();
  x.filter = roomImg.style.filter || 'none';
  x.drawImage(roomImg, (r.left - b.left) * k, (r.top - b.top) * k, r.width * k, r.height * k);
  const f = fireCanvas.getBoundingClientRect();
  x.drawImage(fireCanvas, (f.left - b.left) * k, (f.top - b.top) * k, f.width * k, f.height * k);
  x.filter = 'none';
  const ring = selRing.visible; selRing.visible = false;
  renderer.render(scene, camera); x.drawImage(canvas, 0, 0, c.width, c.height); selRing.visible = ring;
  return c;
}
function screenshot() {
  compose().toBlob(async blob => {
    const file = new File([blob], `shagaretna-${stamp()}.png`, { type: 'image/png' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) { try { return await navigator.share({ files: [file] }); } catch { } }
    const url = URL.createObjectURL(blob); download(file.name, url); setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('الصورة اتحفظت 📸');
  });
}
function validState(s) {
  if (!s || s.v !== 1 || typeof s.items !== 'object') return null;
  const out = { ...fresh(), ...s };
  if (!rooms.some(r => r.id === out.room)) out.room = 4;
  // only embedded images are allowed as photos (a shared file must not load remote URLs)
  out.photos = Object.fromEntries(Object.entries(out.photos || {}).filter(([, v]) => typeof v === 'string' && v.startsWith('data:image/')));
  out.items = Object.fromEntries(Object.entries(out.items).filter(([, i]) => i && (i.k === 'frame' || C.byId[i.k]) && Number.isFinite(i.h) && Number.isFinite(i.a) && Number.isFinite(i.s)));
  return out;
}
function load(next, share = true) {
  const s = validState(next); if (!s) return toast('الملف ده مش بتاع شجرتنا');
  state = s; history.length = 0; persist(); syncAll();
  if (share) net?.send({ t: 'state', state });
}
$('#fileIn').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { load(JSON.parse(await f.text())); $('#start').hidden = true; closeModal(); ensureRoom(); }
  catch { toast('مقدرتش أقرا الملف'); }
});

/* ---------- the album: the tree being worked on keeps itself there ---------- */
let keepTimer;
function keepSoon() { clearTimeout(keepTimer); keepTimer = setTimeout(keepNow, 3000); }
async function keepNow() {
  clearTimeout(keepTimer);
  if (!state.id) state.id = newId();
  if (!Object.keys(state.items).length || !ready || !$('#start').hidden) return;
  const full = compose(), thumb = el('canvas', { width: 320, height: Math.round(320 * full.height / full.width) });
  thumb.getContext('2d').drawImage(full, 0, 0, thumb.width, thumb.height);
  const old = await store.getTree(state.id);
  try {
    await store.putTree({ id: state.id, name: old?.name || `شجرة ${new Date().toLocaleDateString('ar-EG')}`, created: old?.created || Date.now(), updated: Date.now(),
      partner: partnerName || old?.partner || '', thumb: thumb.toDataURL('image/jpeg', 0.8), state: structuredClone(state) });
  } catch { toast('مساحة الجهاز مليانة، الشجرة متحفظتش في الألبوم'); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) keepNow(); });
async function bringOldCopies() {                 // trees saved by name before the album existed
  if (localStorage.getItem('xmas.album')) return;
  let at = Date.now();
  for (const s of slots()) if (s?.state?.items) await store.putTree({ id: s.state.id || newId(), name: s.name, created: --at, updated: at, partner: '', thumb: '', state: s.state }).catch(() => {});
  localStorage.setItem('xmas.album', '1');
}

/* ---------- profiles ---------- */
let myCard = { name: me, avatar: '' };
const face = (card, size = 'big') => card.avatar ? el('img', { className: `face ${size}`, src: card.avatar, alt: '' }) : el('span', { className: `face ${size}`, textContent: (card.name || '؟').slice(0, 1) });
const hello = () => ({ t: 'hello', name: me, avatar: myCard.avatar, uid: myId });
function saveMe(change) {
  myCard = { ...myCard, ...change }; me = myCard.name; localStorage.setItem('xmas.name', me); store.putCard('me', myCard);
  net?.send(hello());
}
async function pickAvatar(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }), side = Math.min(bmp.width, bmp.height), c = el('canvas', { width: 200, height: 200 });
  c.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 200, 200);
  saveMe({ avatar: c.toDataURL('image/jpeg', 0.85) }); profileDialog();
}
async function profileDialog(who = 'me') {
  await keepNow();
  const trees = await store.listTrees(), partner = await store.getCard('partner');
  const person = who === 'me' ? { ...myCard, name: me || 'أنا' } : partner;
  const theirs = who === 'me' ? myId : person.uid, used = {};
  let hung = 0;
  for (const t of trees) for (const i of Object.values(t.state.items)) if (i.by === theirs) { hung++; used[i.k] = (used[i.k] || 0) + 1; }
  const favourite = Object.entries(used).sort((p, q) => q[1] - p[1])[0]?.[0];
  const tabs = partner && el('div', { className: 'tabs' }, chip(me || 'أنا', who === 'me', () => profileDialog('me')), chip(partner.name, who !== 'me', () => profileDialog('partner')));
  const head = el('div', { className: 'who' }, face(person));
  if (who === 'me') {
    const file = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: e => e.target.files[0] && pickAvatar(e.target.files[0]).catch(() => toast('مقدرتش أقرا الصورة')) });
    const name = el('input', { value: me, maxLength: 14, placeholder: 'اسمك', onchange: e => saveMe({ name: e.target.value.trim() }) });
    head.append(name, el('button', { textContent: '📷 غيّر صورتك', onclick: () => file.click() }), file);
  } else head.append(el('h3', { textContent: person.name }));
  const stat = (n, label) => el('div', {}, el('b', { textContent: n }), el('span', { textContent: label }));
  const stats = el('div', { className: 'stats' }, stat(trees.length, 'شجرة'), stat(hung, 'زينة علّقها'), stat(favourite ? (C.byId[favourite]?.name || 'فريم صورة') : '—', 'المفضلة'));
  const album = el('div', { className: 'album' }, ...trees.map(t => el('div', { className: t.id === state.id ? 'now' : '' },
    el('button', { onclick: () => { load(t.state); $('#start').hidden = true; closeModal(); ensureRoom(); } }, t.thumb ? el('img', { src: t.thumb, alt: '' }) : el('span', { textContent: '🎄' })),
    el('input', { value: t.name, maxLength: 30, onchange: async e => { await store.putTree({ ...t, name: e.target.value.trim() || t.name }); } }),
    el('small', { textContent: `${Object.keys(t.state.items).length} قطعة${t.partner ? ` · مع ${t.partner}` : ''}` }),
    el('button', { className: 'del', textContent: '✕', title: 'امسح', onclick: async () => { if (!confirm(`تمسح "${t.name}" من الألبوم؟`)) return; await store.removeTree(t.id); profileDialog(who); } }))));
  modal(...[el('h2', { textContent: '👤 البروفايل' }), tabs, head, stats, el('h3', { textContent: 'ألبوم الشجر' }),
    trees.length ? album : el('p', { textContent: 'علّق أول قطعة والشجرة هتتحفظ هنا لوحدها' })].filter(Boolean));
}

const slots = () => { try { return JSON.parse(localStorage.getItem(SLOTS)) || []; } catch { return []; } };
function modal(...kids) { $('#modalBody').replaceChildren(...kids); $('#modal').hidden = false; }
const closeModal = () => $('#modal').hidden = true;
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
const wide = (text, click) => el('button', { className: 'wide', textContent: text, onclick: click });

function saveDialog() {
  const list = slots().map((s, i) => el('div', { className: 'slot' },
    el('button', { textContent: `🎄 ${s.name}`, onclick: () => { load(s.state); closeModal(); } }),
    el('button', { textContent: '✕', onclick: () => { const a = slots(); if (!confirm(`تمسح "${a[i].name}"؟`)) return; a.splice(i, 1); localStorage.setItem(SLOTS, JSON.stringify(a)); saveDialog(); } })));
  modal(el('h2', { textContent: '💾 الحفظ' }),
    el('p', { textContent: 'الشغل بيتحفظ لوحده على الجهاز. الملف بيشيل الشجرة كلها بصوركم.' }),
    wide('⭐ احفظ نسخة باسم', () => {
      const name = prompt('اسم النسخة', `شجرة ${stamp()}`); if (!name) return;
      try { localStorage.setItem(SLOTS, JSON.stringify([{ name, state }, ...slots()])); saveDialog(); }
      catch { toast('المساحة مليانة، نزّل ملف بدالها'); }
    }),
    wide('⬇️ نزّل ملف', exportFile), wide('📂 افتح ملف', () => $('#fileIn').click()), ...list);
}
function treesDialog() {
  modal(el('h2', { textContent: '🎄 شكل الشجرة' }), el('p', { textContent: 'الزينة بتفضل مكانها لما تبدّل' }),
    ...C.TREES.map(t => wide(t.name, () => { set('tree', t.id); layout(); closeModal(); })));
}
function roomsDialog() {
  modal(el('h2', { textContent: '🛋️ الأوضة' }), el('div', { className: 'pick', style: 'flex-wrap:wrap;justify-content:center' },
    ...C.ROOMS.map(([id, name]) => el('button', { onclick: () => { set('room', id); closeModal(); } }, el('img', { src: `assets/rooms/room${id}.webp` }), name))));
}
function menuDialog() {
  modal(el('h2', { textContent: '☰ القائمة' }),
    wide('🏠 شاشة البداية', () => { closeModal(); $('#resumeBtn').hidden = false; $('#start').hidden = false; }),
    wide('⛶ ملء الشاشة', () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); closeModal(); }),
    wide('🧹 شيل كل الزينة', () => {
      if (!confirm('تمسح كل الزينة من الشجرة (عندكم انتو الاتنين)؟')) return;
      for (const id of Object.keys(state.items)) apply({ t: 'del', id });
      closeModal();
    }),
    el('p', { textContent: 'اسحب القطعة على الشجرة، أو دوس عليها وبعدين دوس على المكان. اسحب على الفاضي عشان تلف، وبصباعين تقرّب.' }));
}

/* ================= together ================= */
let status = 'off', partnerName = '', lastCursor = 0, buddyTimer;
function cursor(spot) {
  const now = performance.now();
  if (spot && now - lastCursor < 90) return;
  lastCursor = now; net?.send({ t: 'cursor', spot, name: me });
}
// the room code stays on screen; every visitor has a room a partner can join
function roomBar() { $('#roomCode b').textContent = net ? code : '------'; }
function ensureRoom() { if (!net) together(makeCode(), true); roomBar(); }
async function invite() {
  ensureRoom();
  try { if (navigator.share) return await navigator.share({ title: 'شجرتنا 🎄', text: `تعالى نزيّن الشجرة سوا، الكود ${code}`, url: inviteLink() }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(inviteLink()); toast('لينك الدعوة اتنسخ، ابعته لشريكك 💌'); } catch { shareDialog(); }
}
async function copyCode() {
  ensureRoom();
  try { await navigator.clipboard.writeText(code); toast(`الكود ${code} اتنسخ`); } catch { toast(`الكود: ${code}`); }
}
function setStatus(s) {
  status = s;
  $('#netLabel').textContent = s === 'online' ? 'متوصلين' : s === 'off' ? 'مع بعض' : 'مستني…';
  $('#shareBtn').classList.toggle('on', s === 'online');
  if (s === 'nohost') toast('الكود مش موجود دلوقتي، لازم اللي عمل الدعوة يكون فاتح');
  if (s !== 'online') { $('#partner').hidden = true; buddy.visible = false; }
}
function onData(d) {
  if (!d || typeof d !== 'object') return;
  if (d.t === 'hello') { partnerName = String(d.name || 'شريكك').slice(0, 14); $('#partner').hidden = false; $('#partner').textContent = `💙 ${partnerName} معاك`; toast(`${partnerName} دخل 🎉`);
    const avatar = String(d.avatar || ''); store.putCard('partner', { name: partnerName, uid: String(d.uid || '').slice(0, 24), avatar: avatar.startsWith('data:image/') && avatar.length < 60000 ? avatar : '' }); }
  else if (d.t === 'state') load(d.state, false);
  else if (d.t === 'show') ceremony(false);
  else if (d.t === 'cursor') {
    buddy.visible = !!d.spot;
    if (d.spot) { pointOn(spec(state.tree), d.spot.h, d.spot.a, 0.2, buddy.position); clearTimeout(buddyTimer); buddyTimer = setTimeout(() => buddy.visible = false, 1500); }
  } else if (d.t === 'photo') { if (String(d.data).startsWith('data:image/')) apply(d, false); }
  else if (d.t === 'put') { const i = d.item; if (i && (i.k === 'frame' || C.byId[i.k]) && Number.isFinite(i.h + i.a + i.s)) apply(d, false); }
  else if (d.t === 'del') apply(d, false);
  else if (d.t === 'set' && ['tree', 'room', 'base', 'gifts', 'topper', 'garlands', 'led', 'mood'].includes(d.key)) { apply(d, false); if (d.key === 'tree') layout(); }
}
function together(roomCode, host) {
  net?.close(); code = roomCode; partnerName = '';
  sessionStorage.setItem('xmas.room', JSON.stringify({ code, host }));
  net = connect({
    code, host, onData, onStatus: setStatus,
    onJoin: c => { c.send(hello()); if (host) c.send({ t: 'state', state }); },
  });
  setStatus('waiting');
  roomBar();
}
const inviteLink = () => `${location.origin}${location.pathname}?room=${code}`;
function shareDialog() {
  if (!net) together(makeCode(), true);
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  modal(el('h2', { textContent: '💞 زيّنوا سوا' }),
    el('p', { textContent: 'ابعت الكود أو اللينك لشريكك:' }), el('div', { className: 'code', textContent: code }),
    wide('📤 ابعت اللينك', async () => {
      try { if (navigator.share) return await navigator.share({ title: 'شجرتنا 🎄', text: `تعالى نزيّن الشجرة سوا، الكود ${code}`, url: inviteLink() }); } catch { return; }
      try { await navigator.clipboard.writeText(inviteLink()); toast('اللينك اتنسخ'); } catch { toast(inviteLink()); }
    }),
    el('p', { textContent: status === 'online' ? `✅ متوصلين ${partnerName && 'مع ' + partnerName}` : '⏳ مستني شريكك يدخل… سيب الصفحة مفتوحة' }),
    local ? el('p', { textContent: '⚠️ اللينك ده بيشتغل على الجهاز ده بس. من الموبايل افتح عنوان الشبكة اللي ظهر في السيرفر.' }) : '',
    wide('قطع الاتصال', () => { net.close(); net = null; sessionStorage.removeItem('xmas.room'); setStatus('off'); roomBar(); closeModal(); }));
}

/* ================= boot ================= */
const actions = {
  invite, copyCode, profile: () => profileDialog(),
  wide: () => { zoom = zoom < 1 ? 1 : contain(); pan = { x: 0, y: 0 }; if (zoom === contain() && zoom === 1) toast('الأوضة ظاهرة كلها'); $('#wide').classList.toggle('on', zoom < 1); layout(); },
  show: () => ceremony(), mood: () => { const order = ['day', 'evening', 'night'], next = order[(order.indexOf(state.mood) + 1) % 3]; set('mood', next); toast({ day: '☀️ نور', evening: '🌆 سهرة', night: '🌙 ليل' }[next]); }, menu: menuDialog, trees: treesDialog, rooms: roomsDialog, share: shareDialog, undo, shot: screenshot, save: saveDialog, close: closeModal,
  del: () => selected && apply({ t: 'del', id: selected }), done: () => select(null),
};
document.addEventListener('click', e => { const a = e.target.closest('[data-act]')?.dataset.act; if (a) actions[a](); });

const saved = (() => { try { return validState(JSON.parse(localStorage.getItem(KEY))); } catch { return null; } })();
const choice = { tree: saved?.tree || 'classic', room: saved?.room || 4 };
function startPickers() {
  $('#startTrees').replaceChildren(...C.TREES.map(t => el('button', { className: choice.tree === t.id ? 'on' : '', onclick: () => { choice.tree = t.id; startPickers(); } },
    el('img', { src: `assets/trees/${t.id}.webp`, alt: '' }), t.name)));
  $('#startRooms').replaceChildren(...C.ROOMS.map(([id, name]) => el('button', { className: choice.room === id ? 'on' : '', onclick: () => { choice.room = id; startPickers(); } },
    el('img', { src: `assets/rooms/thumb${id}.webp`, alt: '' }), name)));
}
startPickers();
$('#myName').value = me;
$('#resumeBtn').hidden = !saved || !Object.keys(saved.items).length;
if (saved) state = saved;
if (!state.id) state.id = newId();
store.getCard('me').then(c => { if (c) { myCard = c; me = c.name; $('#myName').value = me; } });
bringOldCopies();
syncAll();

$('#start').addEventListener('click', e => {
  const how = e.target.closest('[data-start]')?.dataset.start; if (!how) return;
  if (how === 'file') return $('#fileIn').click();
  saveMe({ name: $('#myName').value.trim() });
  if (how === 'join') {
    const c = $('#joinCode').value.trim().toUpperCase();
    if (c.length !== 6) return toast('الكود 6 حروف');
    together(c, false);
  } else if (how !== 'resume') {
    // a new tree; the previous one is kept as a named copy first
    if (saved && Object.keys(state.items).length) {
      try { localStorage.setItem(SLOTS, JSON.stringify([{ name: `اللي فاتت ${new Date().toLocaleString('ar-EG')}`, state }, ...slots()].slice(0, 8))); } catch { }
    }
    load({ ...fresh(), tree: choice.tree, room: choice.room, photos: state.photos });
    if (how === 'invite') shareDialog();
  }
  $('#start').hidden = true;
  ensureRoom();
  layout();
});

// invite link, or a reload in the middle of a session
const invited = new URLSearchParams(location.search).get('room');
const session = (() => { try { return JSON.parse(sessionStorage.getItem('xmas.room')); } catch { return null; } })();
if (invited) { $('#joinCode').value = invited.toUpperCase().slice(0, 6); toast('اكتب اسمك ودوس "ادخل"'); }
else if (session) { together(session.code, session.host); $('#start').hidden = true; }

for (const b of document.querySelectorAll('#start button[disabled]')) b.disabled = false;
$('#loading').remove();

window.__tree = { get state() { return state; }, apply, get code() { return code; }, meshes };

// shows what the phone is, so a screenshot tells why a tree looks wrong on it
if (new URLSearchParams(location.search).has('lite')) {
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  document.body.append(el('div', { id: 'devinfo', dir: 'ltr', textContent: `${ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '?'} | tex ${gl.getParameter(gl.MAX_TEXTURE_SIZE)} | aa ${gl.getParameter(gl.SAMPLES)} | ${navigator.userAgent}` }));
}
