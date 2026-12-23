// The tree itself, what goes under it, garlands and LED strings.
import * as THREE from 'three';
import { TREES, GARLANDS, LEDS } from './catalog.js?v=1798022341';

export const Y0 = 0.42, Y1 = 3.92;          // foliage bottom / top
export const spec = id => TREES.find(t => t.id === id) || TREES[0];
const cone = (t, h) => t.R * Math.pow(Math.max(0, 1 - h), t.p) + 0.045;   // design silhouette
// radius(): where the needles REALLY are at this height and angle, so nothing floats in the air
export const radius = (t, h, a = 0) => {
  const g = surface(t), y = THREE.MathUtils.clamp(h, 0, 1) * (HB - 1);
  const x = ((a / (Math.PI * 2)) % 1 + 1) % 1 * AB;
  const y0 = Math.floor(y), x0 = Math.floor(x) % AB, y1 = Math.min(y0 + 1, HB - 1), x1 = (x0 + 1) % AB, fy = y - y0, fx = x - Math.floor(x);
  return (g[y0 * AB + x0] * (1 - fx) + g[y0 * AB + x1] * fx) * (1 - fy) + (g[y1 * AB + x0] * (1 - fx) + g[y1 * AB + x1] * fx) * fy;
};
export const pointOn = (t, h, a, out = 0, v = new THREE.Vector3()) => {
  const r = radius(t, h, a) + out;
  return v.set(Math.sin(a) * r, Y0 + h * (Y1 - Y0), Math.cos(a) * r);
};

// ?lite=1: plain cut-out foliage for GPUs that mangle coverage blending or hand-made mip chains
const LITE = new URLSearchParams(location.search).has('lite');
let seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

// Branch texture (rendered needle by needle, see tools/sprig.py), re-coloured per tree.
const sprigImage = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'assets/tex/sprig.webp'; });
function sprigTexture(t) {
  const c = canvas(1024, 720), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(sprigImage, 0, 0);
  if (!['classic', 'royal', 'deep', 'slim', 'snowy'].includes(t.id)) {
    const d = x.getImageData(0, 0, 1024, 720), p = d.data, col = new THREE.Color(t.color), rgb = {};
    col.getRGB(rgb, THREE.SRGBColorSpace);
    for (let i = 0; i < p.length; i += 4) {
      const l = Math.pow((p[i] * 0.3 + p[i + 1] * 0.6 + p[i + 2] * 0.1) / 72, t.id === 'blue' ? 1 : 1.35);
      p[i] = Math.min(255, rgb.r * 255 * l); p[i + 1] = Math.min(255, rgb.g * 255 * l); p[i + 2] = Math.min(255, rgb.b * 255 * l);
    }
    x.putImageData(d, 0, 0);
  }
  if (t.snow) {
    x.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 90; i++) {
      const sx = 380 + rnd() * 640, sy = 160 + rnd() * 400, r = 18 + rnd() * 34;
      const g = x.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, 'rgba(250,253,255,.97)'); g.addColorStop(0.6, 'rgba(235,244,255,.8)'); g.addColorStop(1, 'rgba(230,240,255,0)');
      x.fillStyle = g; x.fillRect(sx - r, sy - r, r * 2, r * 2);
    }
    x.globalCompositeOperation = 'source-over';
  }
  // own mip chain that keeps the needles from vanishing at a distance
  const mips = [c];
  for (let w = 512, h = 360, level = 1; ; level++) {
    const m = canvas(Math.max(1, w), Math.max(1, h)), y = m.getContext('2d', { willReadFrequently: true });
    y.drawImage(mips[level - 1], 0, 0, m.width, m.height);
    const d = y.getImageData(0, 0, m.width, m.height);
    for (let i = 3; i < d.data.length; i += 4) d.data[i] = Math.min(255, d.data[i] * 1.28);
    y.putImageData(d, 0, 0); mips.push(m);
    if (m.width === 1 && m.height === 1) break;
    w >>= 1; h >>= 1;
  }
  if (LITE) return tex(c);
  const out = tex(c); out.mipmaps = mips; out.generateMipmaps = false; out.minFilter = THREE.LinearMipmapLinearFilter; out.anisotropy = 8;
  return out;
}

// One bough: a main frond plus side fronds, so every branch ends in its own tips.
// Unit length along +X.
function boughGeometry() {
  const pos = [], uv = [], nor = [], col = [], idx = [], S = 4;
  const card = (x0, y0, len, half, yaw, roll, droop, lift, dim) => {
    const base = pos.length / 3, c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = 0; i <= S; i++) {
      const u = i / S, y = y0 - droop * Math.sin(u * 2.2) * len + lift * u * u * u * len;
      for (const v of [-1, 1]) {
        const w = v * half, lx = u * len, lz = Math.cos(roll) * w;
        pos.push(x0 + lx * c - lz * s, y + Math.sin(roll) * w, lx * s + lz * c);
        uv.push(u, (v + 1) / 2);
        const k = dim * (0.36 + 0.98 * Math.pow(Math.min(1, x0 + lx * c), 1.4)); col.push(k, k, k);
        nor.push(0.4, 0.9, v * 0.2);
      }
      if (i < S) { const p = base + i * 2; idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
    }
  };
  card(0, 0, 1, 0.25, 0, 0.06, 0.13, 0.17, 1);
  card(0.12, -0.02, 0.8, 0.17, 0, 1.25, 0.1, 0.14, 0.85);
  for (const side of [-1, 1]) {
    card(0.2, -0.04, 0.54, 0.17, side * 0.72, side * 0.3, 0.16, 0.2, 0.92);
    card(0.48, -0.06, 0.42, 0.13, side * 0.6, -side * 0.35, 0.1, 0.3, 1.05);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

// tiers = rows of branches, droop/lift = how lower/upper boughs hang, jitter = irregularity,
// fill = inner density (low = airy layered look), per = boughs per tier
const SHAPES = {
  classic: { tiers: 19, per: 8, droop: 0.16, lift: 0.42, jitter: 0.09, fill: 1 },
  royal: { tiers: 13, per: 10, droop: 0.04, lift: 0.22, jitter: 0.06, fill: 1.15 },
  deep: { tiers: 17, per: 8, droop: 0.3, lift: 0.3, jitter: 0.24, fill: 1 },
  slim: { tiers: 24, per: 7, droop: -0.3, lift: 0.75, jitter: 0.08, fill: 0.9 },
  snowy: { tiers: 16, per: 9, droop: 0.3, lift: 0.35, jitter: 0.12, fill: 1.25 },
  white: { tiers: 18, per: 8, droop: 0.12, lift: 0.45, jitter: 0.08, fill: 0.9 },
  blue: { tiers: 14, per: 10, droop: -0.02, lift: 0.3, jitter: 0.08, fill: 1.2 },
  gold: { tiers: 21, per: 7, droop: -0.12, lift: 0.6, jitter: 0.14, fill: 0.85 },
};

function layoutBoughs(t) {
  const keep = seed; seed = 11;
  const k = SHAPES[t.id];
  const list = [];
  const add = (h, a, len, pitch, dim) => list.push({ h, a, len, pitch, dim });
  for (let tier = 0; tier < k.tiers; tier++) {
    const h = 0.95 * (1 - Math.pow(1 - tier / k.tiers, 1.12)), r = cone(t, h);
    const n = Math.max(4, Math.round(k.per * (0.45 + 0.75 * r / t.R)));
    const pitch = -k.droop + (k.droop + k.lift) * h;
    for (let i = 0; i < n; i++) {
      const a = (i + (rnd() - 0.5) * 0.5) / n * Math.PI * 2 + tier * 2.4;
      add(h + (rnd() - 0.5) * k.jitter * 0.14, a, r * (1.02 + (rnd() - 0.45) * k.jitter * 2), pitch + (rnd() - 0.5) * 0.18, 0.86 + rnd() * 0.28);
    }
    // shorter, darker boughs between tiers give depth
    const next = 0.95 * (1 - Math.pow(1 - (tier + 0.5) / k.tiers, 1.12));
    for (let i = 0, m = Math.round(n * k.fill); i < m; i++)
      add(next, (i + rnd()) / m * Math.PI * 2 + tier, cone(t, next) * (0.58 + rnd() * 0.24), pitch + 0.1 + (rnd() - 0.5) * 0.4, 0.5 + rnd() * 0.2);
  }
  // crown: ever shorter, steeper boughs around one upright leader
  for (let i = 0; i < 14; i++) add(0.9 + i / 14 * 0.085, i * 2.4, 0.27 - i * 0.012, 0.75 + i * 0.035, 1);
  add(0.945, 0, 0.3, Math.PI / 2, 1.1); add(0.945, Math.PI / 2, 0.27, Math.PI / 2, 1);

  // small random twist per bough, fixed here so mesh and surface agree
  for (const b of list) b.roll = (rnd() - 0.5) * 0.35;
  seed = keep;
  return list;
}

// Real places on real boughs where a ring can be tied.
const hookCache = new Map();
function hooks(t) {
  if (hookCache.has(t.id)) return hookCache.get(t.id);
  const out = [], e = new THREE.Euler();
  for (const b of layoutBoughs(t)) {
    if (b.dim < 0.75) continue;
    const len = Math.max(b.len, 0.13), tall = Math.min(len, 0.9), base = Y0 + THREE.MathUtils.clamp(b.h, 0, 0.99) * (Y1 - Y0);
    e.set(b.roll, b.a - Math.PI / 2, b.pitch, 'YZX');
    for (const u of [0.55, 0.66, 0.76]) {
      const p = new THREE.Vector3(u * len, (-0.13 * Math.sin(u * 2.2) + 0.17 * u * u * u) * tall, 0).applyEuler(e);
      p.y += base; out.push(p);
    }
  }
  hookCache.set(t.id, out);
  return out;
}
// Centre of a piece whose ring is `drop` above it, tied to the bough nearest to the wanted spot (h, a).
export function hang(t, h, a, drop, v = new THREE.Vector3()) {
  const want = pointOn(t, Math.max(h, 0.11), a, -0.1); want.y += drop;
  let best = null, score = Infinity;
  for (const p of hooks(t)) {
    const d = (p.x - want.x) ** 2 + (p.y - want.y) ** 2 * 1.6 + (p.z - want.z) ** 2;
    if (d < score) { score = d; best = p; }
  }
  const out = Math.hypot(best.x, best.z) || 1;
  v.set(best.x * (1 - 0.01 / out), best.y - drop, best.z * (1 - 0.01 / out));
  want.y -= drop;
  return v.lerp(want, 0.18);
}

const HB = 48, AB = 36, surfaces = new Map();
function surface(t) {
  if (surfaces.has(t.id)) return surfaces.get(t.id);
  const g = new Float32Array(HB * AB), p = new THREE.Vector3(), e = new THREE.Euler();
  for (const b of layoutBoughs(t)) {
    if (b.dim < 0.75) continue;                      // inner filler never carries ornaments
    const len = Math.max(b.len, 0.13), tall = Math.min(len, 0.9), base = Y0 + THREE.MathUtils.clamp(b.h, 0, 0.99) * (Y1 - Y0);
    e.set(b.roll, b.a - Math.PI / 2, b.pitch, 'YZX');
    for (let u = 0.15; u <= 0.93; u += 0.06) {
      p.set(u * len, (-0.13 * Math.sin(u * 2.2) + 0.17 * u * u * u) * tall, 0).applyEuler(e);
      const row = Math.round((base + p.y - Y0) / (Y1 - Y0) * (HB - 1));
      if (row < 0 || row >= HB) continue;
      const col = Math.round((Math.atan2(p.x, p.z) / (Math.PI * 2) + 1) * AB) % AB, i = row * AB + col;
      g[i] = Math.max(g[i], Math.hypot(p.x, p.z));
    }
  }
  // fill the gaps between boughs, then smooth so garlands run cleanly
  const at = (y, x) => g[THREE.MathUtils.clamp(y, 0, HB - 1) * AB + (x + AB) % AB];
  for (let pass = 0; pass < 4; pass++) {
    const n = g.slice();
    for (let y = 0; y < HB; y++) for (let x = 0; x < AB; x++) {
      let sum = 0, count = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const v = at(y + dy, x + dx); if (v > 0) { sum += v; count++; } }
      if (count) n[y * AB + x] = pass < 2 ? Math.max(g[y * AB + x], sum / count) : sum / count;
    }
    g.set(n);
  }
  for (let y = 0; y < HB; y++) for (let x = 0; x < AB; x++) g[y * AB + x] = Math.max(0.05, Math.min(g[y * AB + x] || 0.05, cone(t, y / (HB - 1)) * 1.1));
  surfaces.set(t.id, g);
  return g;
}

export function makeTree(id) {
  seed = 7;
  const t = spec(id), group = new THREE.Group(), list = layoutBoughs(t);
  const map = sprigTexture(t);
  const pale = t.id === 'white' || t.id === 'gold';
  const mat = new THREE.MeshLambertMaterial({ map, alphaTest: LITE ? 0.22 : 0.3, alphaToCoverage: !LITE, side: THREE.DoubleSide, vertexColors: true, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: pale ? 0.1 : 0.05 });
  // keep normals as authored on both faces so the underside is not black
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
  const geo = boughGeometry(), mesh = new THREE.InstancedMesh(geo, mat, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  list.forEach((b, i) => {
    const h = THREE.MathUtils.clamp(b.h, 0, 0.99), len = Math.max(b.len, 0.13);
    e.set(b.roll, b.a - Math.PI / 2, b.pitch, 'YZX'); q.setFromEuler(e);
    m.compose(new THREE.Vector3(0, Y0 + h * (Y1 - Y0), 0), q, new THREE.Vector3(len, Math.min(len, 0.9), Math.min(len * 1.05, 1.15)));
    mesh.setMatrixAt(i, m); mesh.setColorAt(i, col.setScalar(b.dim));
  });
  group.add(mesh);
  const heart = new THREE.ConeGeometry(1, 1, 40, 20, true), hp = heart.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const h = hp.getY(i) + 0.5, r = cone(t, h) * (0.16 + rnd() * 0.16), a = Math.atan2(hp.getX(i), hp.getZ(i));
    hp.setXYZ(i, Math.sin(a) * r, Y0 + 0.2 + h * (Y1 - Y0 - 0.55), Math.cos(a) * r);
  }
  heart.computeVertexNormals();
  const core = new THREE.Mesh(heart, new THREE.MeshLambertMaterial({ color: new THREE.Color(t.color).multiplyScalar(pale ? 0.45 : 0.36), side: THREE.DoubleSide }));
  group.add(core);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.12, Y1 - 0.2, 10), new THREE.MeshStandardMaterial({ color: '#3b2817', roughness: 1 }));
  trunk.position.y = (Y1 - 0.2) / 2; group.add(trunk);
  group.userData.dispose = () => { heart.dispose(); core.material.dispose(); geo.dispose(); map.dispose(); mat.dispose(); };
  return group;
}

export function floorShadow() {
  const c = canvas(256, 256), x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 10, 128, 128, 128);
  g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(0.6, 'rgba(0,0,0,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.012;
  return m;
}

export function makeBase(kind, gifts) {
  const g = new THREE.Group();
  const lathe = (pts, mat) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 64), mat);
  if (kind === 'basket' || kind === 'wood') {
    const c = canvas(512, 128), x = c.getContext('2d'), wood = kind === 'wood';
    x.fillStyle = wood ? '#6d431f' : '#8a6231'; x.fillRect(0, 0, 512, 128);
    for (let r = 0; r < (wood ? 1 : 8); r++) for (let i = 0; i < 32; i++) {
      const l = 30 + ((i + r) % 2) * 18 + (i * 7 % 9);
      x.fillStyle = `hsl(32,${wood ? 55 : 48}%,${wood ? l * 0.75 : l}%)`;
      x.beginPath(); x.roundRect(i * 16 + 1, r * 16 + 1, 14, wood ? 126 : 14, 5); x.fill();
    }
    g.add(lathe([[0.55, 0.02], [0.68, 0.06], [0.76, wood ? 0.34 : 0.46], [0.72, wood ? 0.36 : 0.49], [0.66, 0.4]], new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.75, side: THREE.DoubleSide })));
  } else if (kind === 'skirt') {
    const geo = new THREE.CylinderGeometry(0.2, 1.3, 0.2, 96, 4, true), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getX(i), p.getZ(i)), k = 1 - (p.getY(i) + 0.1) / 0.2;
      p.setY(i, p.getY(i) + Math.sin(a * 17) * 0.028 * k);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#7d0c1c', roughness: 0.85, side: THREE.DoubleSide }));
    m.position.y = 0.13; g.add(m);
  } else {
    const iron = new THREE.MeshStandardMaterial({ color: '#17171a', metalness: 0.8, roughness: 0.4 });
    for (let i = 0; i < 4; i++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 8), iron);
      const a = i * Math.PI / 2 + 0.6;
      leg.position.set(Math.sin(a) * 0.3, 0.12, Math.cos(a) * 0.3); leg.rotation.set(Math.cos(a) * -1.22, 0, Math.sin(a) * 1.22); g.add(leg);
    }
  }
  if (gifts) {
    const colors = [['#9c1222', '#e9bd55'], ['#14563a', '#f0e6d2'], ['#efe6d4', '#a51325'], ['#c2943a', '#7d0c1c'], ['#1d3f7a', '#dfe6ef'], ['#7d0c1c', '#f0e6d2'], ['#2a6b4f', '#e9bd55']];
    colors.forEach(([c1, c2], i) => {
      const a = i / colors.length * Math.PI * 2 + 0.4, w = 0.3 + (i * 13 % 5) * 0.045, h = 0.2 + (i * 7 % 4) * 0.07;
      const box = new THREE.Group();
      const paper = new THREE.MeshStandardMaterial({ color: c1, roughness: 0.45, metalness: 0.15 });
      const rib = new THREE.MeshStandardMaterial({ color: c2, roughness: 0.3, metalness: 0.5 });
      const add = (sx, sy, sz, mat, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); m.position.y = y; box.add(m); };
      add(w, h, w, paper, h / 2); add(w * 1.015, h * 1.012, w * 0.17, rib, h / 2); add(w * 0.17, h * 1.014, w * 1.015, rib, h / 2);
      for (const s of [-1, 1]) {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(w * 0.15, w * 0.04, 8, 20), rib);
        loop.position.set(s * w * 0.13, h + w * 0.09, 0); loop.rotation.z = s * -0.7; box.add(loop);
      }
      box.position.set(Math.sin(a) * 1.15, 0, Math.cos(a) * 1.15); box.rotation.y = a + (i % 3) * 0.3; g.add(box);
    });
  }
  return g;
}

// Points of a spiral that hugs the tree, with a gentle sag between "hooks".
function spiral(t, turns, n, out, sag, phase) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), a = u * turns * Math.PI * 2 + phase;
    const h = 0.035 + u * 0.88 - Math.abs(Math.sin(a * 2.5)) * sag;
    pts.push(pointOn(t, Math.max(0.01, h), a, out));
  }
  return pts;
}

const strips = new Map(), stripLoader = new THREE.TextureLoader();
function stripTexture(id) {
  if (!strips.has(id)) {
    const t = stripLoader.load(`assets/garland/${id}.webp`);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.MirroredRepeatWrapping; t.anisotropy = 4;
    strips.set(id, t);
  }
  return strips.get(id);
}

export function makeGarlands(treeId, ids) {
  const t = spec(treeId), g = new THREE.Group();
  ids.forEach((id, k) => {
    const def = GARLANDS.find(x => x[0] === id); if (!def) return;
    const color = def[2], phase = k * 1.7;
    const curve = new THREE.CatmullRomCurve3(spiral(t, 4.6, 240, -0.08 + k * 0.014, 0.03, phase));
    const metal = new THREE.MeshStandardMaterial({ color, metalness: id === 'pearls' ? 0.35 : 0.8, roughness: 0.22, emissive: color, emissiveIntensity: 0.08 });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    if (id.startsWith('ribbon') || id.startsWith('tinsel')) {
      // photographed strip wrapped along the spiral; tinsel gets two crossed strips so it is fluffy from any side
      const tinsel = id.startsWith('tinsel'), half = tinsel ? 0.085 : 0.058, n = 600;
      const points = curve.getSpacedPoints(n), length = curve.getLength();
      const tex = stripTexture(id);
      const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.12,
        metalness: tinsel ? 0.35 : 0.25, roughness: 0.42, side: THREE.DoubleSide, alphaTest: tinsel ? 0.35 : 0 });
      for (const flat of tinsel ? [0, 1] : [0]) {
        const pos = [], uv = [], idx = [];
        points.forEach((p, i) => {
          const tw = Math.sin(i * 0.11) * (tinsel ? 0 : 0.028), r = Math.hypot(p.x, p.z) || 1;
          if (flat) { const ox = p.x / r * half, oz = p.z / r * half; pos.push(p.x + ox, p.y, p.z + oz, p.x - ox, p.y, p.z - oz); }
          else pos.push(p.x, p.y + half, p.z, p.x * (1 + tw), p.y - half, p.z * (1 + tw));
          const u = (i / n) * length / (half * 2 * (tinsel ? 9 : 10));
          uv.push(u, 1, u, 0);
          if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx); geo.computeVertexNormals();
        g.add(new THREE.Mesh(geo, mat));
      }
    } else {
      const N = 520, im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.026, 10, 8), metal, N);
      curve.getSpacedPoints(N - 1).forEach((p, i) => { const s = i % 9 === 0 ? 1.7 : 1; im.setMatrixAt(i, m.compose(p, q, new THREE.Vector3(s, s, s))); });
      g.add(im);
    }
  });
  return g;
}

export function makeLeds(treeId, led) {
  const def = LEDS.find(x => x[0] === led.style); if (!def) return null;
  const t = spec(treeId), group = new THREE.Group();
  const turns = 7 + led.density * 2, n = 90 + led.density * 85;
  const pts = spiral(t, turns, n, -0.015, 0.018, 0.9).sort((p, q) => p.y - q.y);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), seq = new Float32Array(n);
  const flame = new THREE.LatheGeometry([[0, -0.052], [0.006, -0.042], [0.0135, -0.022], [0.0145, -0.006], [0.01, 0.008], [0, 0.008]].map(q => new THREE.Vector2(...q)), 8);
  const bulbs = new THREE.InstancedMesh(flame, new THREE.MeshBasicMaterial({ toneMapped: false }), n);
  const sockets = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.009, 0.01, 0.026, 8).translate(0, 0.02, 0), new THREE.MeshStandardMaterial({ color: '#173d22', roughness: 0.5 }), n);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  seed = 5;
  pts.forEach((p, i) => {
    p.x += (rnd() - 0.5) * 0.07; p.y += (rnd() - 0.5) * 0.07; p.z += (rnd() - 0.5) * 0.07;
    pos.set([p.x, p.y - 0.018, p.z], i * 3);
    c.set(def[2][i % def[2].length]); col.set([c.r, c.g, c.b], i * 3); seq[i] = i;
    bulbs.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)); sockets.setMatrixAt(i, m); bulbs.setColorAt(i, c.clone().lerp(new THREE.Color('#fff'), 0.45));
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('seq', new THREE.BufferAttribute(seq, 1));
  const uniforms = { time: { value: 0 }, mode: { value: 0 }, size: { value: 100 }, reveal: { value: 9 }, power: { value: 1 } };
  uniforms.mode.value = ['steady', 'twinkle', 'chase', 'breathe', 'blink'].indexOf(led.mode);
  const glow = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: `attribute float seq; uniform float time,size,reveal; uniform int mode; varying vec3 vC; varying float vI;
      void main(){ vC=color; float i=1.0;
        if(mode==1) i=.25+.75*pow(.5+.5*sin(time*(1.5+fract(seq*.618)*3.)+seq*7.3),3.);
        else if(mode==2) i=.15+.85*pow(.5+.5*sin(time*5.-seq*.45),4.);
        else if(mode==3) i=.2+.8*(.5+.5*sin(time*1.4));
        else if(mode==4) i=mod(seq+floor(time*1.6),2.)<1.?1.:.12;
        vI=i*step(position.y,reveal); vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=size*(.6+.4*i)/-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; varying float vI;
      uniform float power;
      void main(){ float d=length(gl_PointCoord-.5)*2.; float a=exp(-d*d*5.)*vI; if(a<.01) discard; gl_FragColor=vec4(mix(vC,vec3(1.),exp(-d*d*30.)),a); }`,
  }));
  const halo = new THREE.Points(geo, glow.material.clone());
  halo.material.uniforms = uniforms;
  halo.material.vertexShader = glow.material.vertexShader.replace('gl_PointSize=size*', 'gl_PointSize=size*4.6*');
  halo.material.fragmentShader = `uniform float power; varying vec3 vC; varying float vI;
    void main(){ float d=length(gl_PointCoord-.5)*2.; float a=max(0.,1.-d); a=a*a*.2*vI*power; if(a<.004) discard; gl_FragColor=vec4(vC,a); }`;
  group.add(sockets, bulbs, halo, glow);
  group.userData = { uniforms, colors: def[2], bulbs, total: n };
  return group;
}
