// 3D builders for ornaments. Every model is ~1 unit tall, centred, front = +Z.
import * as THREE from 'three';
import { byId, METALS } from './catalog.js?v=1798022341';

const cache = new Map();
export const gold = new THREE.MeshStandardMaterial({ color: '#d9ab4a', metalness: 0.95, roughness: 0.25 });

const loadImage = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

function texture(source) {
  const t = new THREE.Texture(source);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
function photoMaterial(tex, extra = {}) {
  // bump from the painted detail = carved relief; clearcoat = glazed ornament
  const bump = new THREE.Texture(tex.image); bump.needsUpdate = true;
  return new THREE.MeshPhysicalMaterial({
    map: tex, bumpMap: bump, bumpScale: 3, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.06,
    color: '#dddddd', roughness: 0.4, metalness: 0.16, clearcoat: 0.8, clearcoatRoughness: 0.18, alphaTest: 0.5, alphaToCoverage: !new URLSearchParams(location.search).has('lite'), ...extra,
  });
}
function goldSide(material) {
  material.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float rim; varying float vRim; varying vec3 vON;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRim = rim; vON = objectNormal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRim; varying vec3 vON;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float side = smoothstep(.35, .75, vRim);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.56, .36, .08), side);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, .85, side);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(.06, .04, .01), side);');
  };
  material.customProgramCacheKey = () => 'gold-side';
  return material;
}
const goldWall = new THREE.MeshStandardMaterial({ color: '#c9962f', metalness: 0.75, roughness: 0.38, emissive: '#2a1c05', side: THREE.DoubleSide });
// true 3D figures (tools/hull.py): a mesh plus the four views, blended on by surface direction
async function viewsModel(id) {
  const [meta, buf, img] = await Promise.all([fetch(`assets/model/${id}.json?v=1798022341`).then(r => { if (!r.ok) throw 0; return r.json(); }),
    fetch(`assets/model/${id}.bin?v=1798022341`).then(r => r.arrayBuffer()), loadImage(`assets/model/${id}.webp?v=1798022341`)]);
  const [nv, nt] = new Uint32Array(buf, 0, 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(buf, 8, nv * 3), q => q / 20000), 3));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, 8 + nv * 6, nt * 3), 1));
  geo.computeVertexNormals();
  const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true;
  const mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.48, metalness: 0.05, clearcoat: 0.3, clearcoatRoughness: 0.4 });
  const rects = meta.rects.map(r => new THREE.Vector3(...r));
  mat.onBeforeCompile = sh => {
    sh.uniforms.rects = { value: rects };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = objectNormal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON; uniform vec3 rects[4];')
      .replace('#include <map_fragment>', `
        vec3 n = normalize(vON);
        vec4 w = pow(max(vec4(n.z, -n.x, -n.z, n.x), 0.), vec4(18.)) + vec4(1e-4, 0., 0., 0.);
        w.x *= 14.;
        w /= dot(w, vec4(1.));
        float v = clamp(vOP.y + .5, .002, .998);
        vec4 across = vec4(vOP.x, vOP.z, -vOP.x, -vOP.z);
        vec3 c = vec3(0.);
        for (int i = 0; i < 4; i++) {
          float u = clamp(across[i] / rects[i].z + .5, .004, .996);
          c += w[i] * texture2D(map, vec2(rects[i].x + u * rects[i].y, v)).rgb;
        }
        diffuseColor.rgb *= c;`);
  };
  mat.customProgramCacheKey = () => 'views';
  const g = new THREE.Group(); g.add(new THREE.Mesh(geo, mat));
  return g;
}
const VIEWS = await fetch('assets/model/list.json?v=1798022341').then(r => r.json()).catch(() => []);
function alphaOf(image, gw, gh) {
  const c = document.createElement('canvas'); c.width = gw; c.height = gh;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0, gw, gh);
  const d = g.getImageData(0, 0, gw, gh).data, a = new Uint8Array(gw * gh);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  return a;
}

// Puffed solid following the exact silhouette of the cut-out.
function inflate(image, depth, relief) {
  const aspect = image.width / image.height, N = 128;
  const gw = Math.max(12, Math.round(aspect >= 1 ? N : N * aspect)) + 2;
  const gh = Math.max(12, Math.round(aspect >= 1 ? N / aspect : N)) + 2;
  const inner = alphaOf(image, gw - 2, gh - 2);
  const a = new Uint8Array(gw * gh);
  for (let y = 0; y < gh - 2; y++) for (let x = 0; x < gw - 2; x++) a[(y + 1) * gw + x + 1] = inner[y * (gw - 2) + x];
  const d = new Float32Array(gw * gh);
  for (let i = 0; i < d.length; i++) d[i] = a[i] > 127 ? 1e4 : 0;
  const relax = (i, j, c) => { if (d[j] + c < d[i]) d[i] = d[j] + c; };
  for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) { const i = y * gw + x; relax(i, i - 1, 1); relax(i, i - gw, 1); relax(i, i - gw - 1, 1.41); relax(i, i - gw + 1, 1.41); }
  for (let y = gh - 2; y > 0; y--) for (let x = gw - 2; x > 0; x--) { const i = y * gw + x; relax(i, i + 1, 1); relax(i, i + gw, 1); relax(i, i + gw + 1, 1.41); relax(i, i + gw - 1, 1.41); }
  let max = 1; for (const v of d) if (v > max) max = v;
  const R = Math.min(max, 4.5);                 // only the edge is rounded: faces stay flat
  let z = new Float32Array(d.length);
  for (let i = 0; i < d.length; i++) { const k = Math.min(d[i] / R, 1); z[i] = Math.sqrt(k * (2 - k)); }
  for (let pass = 0; pass < 3; pass++) {
    const n = z.slice();
    for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) { const i = y * gw + x; if (d[i] > 0) n[i] = (z[i] * 2 + z[i - 1] + z[i + 1] + z[i - gw] + z[i + gw]) / 6; }
    z = n;
  }
  const snap = [], paint = [];
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const i = y * gw + x;
    let px = x, py = y;
    if (a[i] <= 127) {                       // just outside: slide to where alpha crosses 50%
      let best = 0, bx = 0, by = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const j = (y + dy) * gw + x + dx;
        if (x + dx >= 0 && x + dx < gw && y + dy >= 0 && y + dy < gh && a[j] > best) { best = a[j]; bx = dx; by = dy; }
      }
      if (best > 127) { const k = (127 - a[i]) / (best - a[i]); px += bx * k; py += by * k; }
    }
    let tx = x, ty = y;                      // walk a few cells inward for the colour
    for (let step = 0; step < 4 && d[ty * gw + tx] < 3; step++) {
      let best = d[ty * gw + tx], nx = tx, ny = ty;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = tx + dx, Y = ty + dy;
        if (X >= 0 && X < gw && Y >= 0 && Y < gh && d[Y * gw + X] > best) { best = d[Y * gw + X]; nx = X; ny = Y; }
      }
      if (nx === tx && ny === ty) break;
      tx = nx; ty = ny;
    }
    snap.push([px, py]); paint.push(a[i] > 127 && d[i] >= 3 ? [x, y] : [tx, ty]);
  }
  const w = aspect, h = 1, T = 0.025 + depth * 0.035;
  // depth map resampled onto the grid, lightly smoothed
  let bulge = new Float32Array(gw * gh);
  if (relief) {
    const c = document.createElement('canvas'); c.width = gw - 2; c.height = gh - 2;
    const g2 = c.getContext('2d', { willReadFrequently: true }); g2.drawImage(relief, 0, 0, gw - 2, gh - 2);
    const px = g2.getImageData(0, 0, gw - 2, gh - 2).data;
    for (let y = 0; y < gh - 2; y++) for (let x = 0; x < gw - 2; x++) bulge[(y + 1) * gw + x + 1] = px[(y * (gw - 2) + x) * 4] / 255;
    for (let pass = 0; pass < 2; pass++) {
      const n = bulge.slice();
      for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) { const i = y * gw + x; if (a[i] > 127) n[i] = (bulge[i] * 4 + bulge[i - 1] + bulge[i + 1] + bulge[i - gw] + bulge[i + gw]) / 8; }
      bulge = n;
    }
  }
  const lift = Math.min(w, h) * (0.03 + depth * 0.065), D = T + lift * 0.9, rim = [];
  const pos = [], uv = [], idx = [];
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const [px, py] = snap[y * gw + x], [tx, ty] = paint[y * gw + x];
      const i = y * gw + x, ease = Math.min(1, d[i] / 5);
      pos.push(((px - 0.5) / (gw - 2) - 0.5) * w, (0.5 - (py - 0.5) / (gh - 2)) * h, side * (d[i] < 1.5 ? D : z[i] * T + bulge[i] * lift * 0.9 * ease * (2 - ease)));
      rim.push(d[i] < 2.2 ? 1 : 0);
      uv.push((tx - 0.5) / (gw - 2), 1 - (ty - 0.5) / (gh - 2));
    }
    for (let y = 0; y < gh - 1; y++) for (let x = 0; x < gw - 1; x++) {
      const i = y * gw + x;
      if (!(a[i] > 40 || a[i + 1] > 40 || a[i + gw] > 40 || a[i + gw + 1] > 40)) continue;
      const p = base + i, q = p + 1, r = p + gw, s = r + 1;
      if (side > 0) idx.push(p, r, q, q, r, s); else idx.push(p, q, r, q, s, r);
    }
  }
  const used = (x, y) => x >= 0 && y >= 0 && x < gw - 1 && y < gh - 1 &&
    (a[y * gw + x] > 127 || a[y * gw + x + 1] > 127 || a[(y + 1) * gw + x] > 127 || a[(y + 1) * gw + x + 1] > 127);
  const sp = [], si = [], wall = new Map();
  const post = i => {                      // shared front/back pair per outline point, so the wall shades smoothly
    let n = wall.get(i);
    if (n === undefined) {
      n = sp.length / 3;
      const [px, py] = snap[i];
      for (const side of [1, -1]) sp.push(((px - 0.5) / (gw - 2) - 0.5) * w, (0.5 - (py - 0.5) / (gh - 2)) * h, side * D);
      wall.set(i, n);
    }
    return n;
  };
  for (let y = 0; y < gh - 1; y++) for (let x = 0; x < gw - 1; x++) {
    if (!used(x, y)) continue;
    const tl = y * gw + x, tr = tl + 1, bl = tl + gw, br = bl + 1;
    for (const [open, from, to] of [[!used(x - 1, y), tl, bl], [!used(x, y + 1), bl, br], [!used(x + 1, y), br, tr], [!used(x, y - 1), tr, tl]]) {
      if (!open) continue;
      const u = post(from), v = post(to);
      si.push(u, u + 1, v + 1, u, v + 1, v);
    }
  }
  const side = new THREE.BufferGeometry();
  side.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  side.setIndex(si);
  side.computeVertexNormals();
  const geo = geometry(pos, uv, idx);
  geo.setAttribute('rim', new THREE.Float32BufferAttribute(rim, 1));
  geo.userData.side = side;
  return geo;
}
function geometry(pos, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// True solid of revolution for symmetric glass pieces and bells.
function lathe(image) {
  const H = 120, W = Math.max(16, Math.round(H * image.width / image.height));
  const a = alphaOf(image, W, H), rows = [];
  for (let y = 0; y < H; y++) {
    let l = -1, r = -1;
    for (let x = 0; x < W; x++) if (a[y * W + x] > 110) { if (l < 0) l = x; r = x; }
    rows.push(l < 0 ? null : [l, r]);
  }
  const wid = rows.map(r => r ? r[1] - r[0] + 1 : 0), maxW = Math.max(...wid);
  const centres = rows.filter(r => r && r[1] - r[0] > maxW * 0.5).map(r => (r[0] + r[1] + 1) / 2).sort((p, q) => p - q);
  const cx = centres[centres.length >> 1] ?? W / 2;
  // skip the thin hanging ring at the top: it gets a real torus instead
  let top = 0; while (top < H * 0.2 && wid[top] < maxW * 0.24) top++;
  let bottom = H - 1; while (bottom > 0 && !wid[bottom]) bottom--;
  const prof = [];
  for (let y = bottom; y >= top; y--) {
    let s = 0, n = 0;
    for (let k = -1; k <= 1; k++) if (rows[y + k]) { s += Math.min(cx - rows[y + k][0], rows[y + k][1] + 1 - cx); n++; }
    prof.push([n ? Math.max(s / n, 0.3) : 0.3, y]);
  }
  prof.unshift([0.01, bottom + 0.5]); prof.push([0.01, top - 0.5]);
  const SEG = 36, pos = [], uv = [], idx = [];
  for (let j = 0; j <= SEG; j++) {
    const phi = j / SEG * Math.PI * 2;
    for (const [r, y] of prof) {
      const x = r * Math.sin(phi);
      pos.push(x / H, 0.5 - y / H, r * Math.cos(phi) / H);
      uv.push((cx + x * 0.96) / W, 1 - y / H);
    }
  }
  const n = prof.length;
  for (let j = 0; j < SEG; j++) for (let i = 0; i < n - 1; i++) {
    const p = j * n + i, q = p + n;
    idx.push(p, q, p + 1, q, q + 1, p + 1);
  }
  return { geo: geometry(pos, uv, idx), ringY: 0.5 - top / H };
}

async function imageModel(def) {
  if (VIEWS.includes(def.id)) return viewsModel(def.id);
  const image = await loadImage(`assets/orn/${def.id}.webp`);
  const relief = def.lathe ? null : await loadImage(`assets/depth/${def.id}.png`).catch(() => null);
  const tex = texture(image), g = new THREE.Group();
  if (def.lathe) {
    const { geo, ringY } = lathe(image);
    g.add(new THREE.Mesh(geo, photoMaterial(tex, { side: THREE.DoubleSide })));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 8, 20), gold);
    ring.position.y = ringY + 0.03; g.add(ring);
  } else {
    const geo = inflate(image, def.depth ?? 0.6, relief);
    g.add(new THREE.Mesh(geo, goldSide(photoMaterial(tex))), new THREE.Mesh(geo.userData.side, goldWall));
  }
  return g;
}

export function ballTexture(color, finish) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = color; x.fillRect(0, 0, 512, 256);
  const light = /#(f|e|d|c)/i.test(color);
  const accent = light ? '#b3101f' : '#f3d489';
  if (finish === 'glitter') for (let i = 0; i < 5000; i++) {
    x.fillStyle = `rgba(255,${230 + Math.random() * 25},${180 + Math.random() * 75},${Math.random() * 0.8})`;
    x.fillRect(Math.random() * 512, Math.random() * 256, 1.6, 1.6);
  }
  if (finish === 'stripes') for (const [y, h] of [[62, 10], [86, 36], [134, 36], [184, 10]]) { x.fillStyle = accent; x.fillRect(0, y, 512, h); }
  if (finish === 'stars') {
    x.fillStyle = accent;
    for (let i = 0; i < 16; i++) {
      const sx = i * 32 + 16, sy = 128 + (i % 2 ? 34 : -34), r = i % 2 ? 12 : 20;
      x.beginPath();
      for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, q = k % 2 ? r * 0.42 : r; x.lineTo(sx + Math.cos(a) * q, sy + Math.sin(a) * q); }
      x.fill();
    }
  }
  return texture(c);
}
let sparkle;
function sparkleNormals() {
  if (!sparkle) {
    const d = new Uint8Array(256 * 128 * 4);
    for (let i = 0; i < d.length; i += 4) d.set([60 + Math.random() * 135, 60 + Math.random() * 135, 255, 255], i);
    sparkle = new THREE.DataTexture(d, 256, 128); sparkle.wrapS = sparkle.wrapT = THREE.RepeatWrapping; sparkle.needsUpdate = true;
  }
  return sparkle;
}
function ballModel(def) {
  const g = new THREE.Group(), matte = def.finish === 'matte', glit = def.finish === 'glitter';
  const map = ballTexture(def.color, def.finish);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.4, 48, 32), new THREE.MeshPhysicalMaterial({
    clearcoat: matte ? 0 : 1, clearcoatRoughness: 0.06, normalMap: glit ? sparkleNormals() : null,
    map, metalness: matte ? 0.05 : glit ? 0.55 : 0.75, roughness: matte ? 0.8 : glit ? 0.42 : 0.14,
    emissive: def.color, emissiveIntensity: 0.07,
  }));
  ball.position.y = -0.07;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.105, 0.1, 18), gold); cap.position.y = 0.36;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 8, 22), gold); ring.position.y = 0.455;
  g.add(ball, cap, ring);
  return g;
}

/* ---------- 3D stars ---------- */
let haloMap;
function halo(color, size, opacity) {
  if (!haloMap) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); haloMap = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloMap, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size); s.raycast = () => { };
  return s;
}
// faceted star: points around the rim, raised centre front and back
function facetStar(points, outer, inner, depth) {
  const rim = [], pos = [], uv = [], n = points * 2;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + Math.PI / 2, r = i % 2 ? inner : points > 6 && i % 4 ? outer * 0.68 : outer;
    rim.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
  }
  for (let i = 0; i < n; i++) {
    const p = rim[i], q = rim[(i + 1) % n];
    pos.push(0, 0, depth, ...p, ...q, 0, 0, -depth, ...q, ...p);
  }
  for (let i = 0; i < pos.length / 3; i++) uv.push(pos[i * 3] * 3, pos[i * 3 + 1] * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
function starModel(def) {
  const g = new THREE.Group(), glow = def.style === 'glow' || def.style === 'rays' || def.style === 'comet';
  const mat = new THREE.MeshStandardMaterial({
    color: def.color, metalness: glow ? 0.35 : 0.92, roughness: def.style === 'glitter' ? 0.38 : 0.2, flatShading: true,
    normalMap: def.style === 'glitter' ? sparkleNormals() : null, emissive: def.color, emissiveIntensity: glow ? 0.32 : 0.12,
  });
  g.add(new THREE.Mesh(facetStar(def.points, 0.48, 0.48 * def.inner, 0.13), mat));
  if (def.style === 'double') {
    const back = new THREE.Mesh(facetStar(def.points, 0.4, 0.4 * def.inner, 0.07), mat.clone());
    back.material.color.set('#dfe6f0'); back.material.emissive.set('#dfe6f0'); back.rotation.z = Math.PI / def.points; back.position.z = -0.04; g.add(back);
  }
  if (def.style === 'rays') {
    for (let i = 0; i < 16; i++) {
      const long = i % 4 === 0, ray = new THREE.Mesh(new THREE.ConeGeometry(0.012, long ? 0.42 : 0.24, 6), mat);
      const a = i / 16 * Math.PI * 2 + Math.PI / 16, d = long ? 0.44 : 0.36;
      ray.position.set(Math.cos(a) * d, Math.sin(a) * d, 0); ray.rotation.z = a - Math.PI / 2; g.add(ray);
    }
  }
  if (def.style === 'comet') {
    for (let k = 0; k < 3; k++) {
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.05, -0.05 - k * 0.05, -0.06), new THREE.Vector3(0.55, 0.12 - k * 0.14, -0.06), new THREE.Vector3(0.85 - k * 0.1, -0.35 - k * 0.14, -0.06));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.022 - k * 0.004, 8), mat));
    }
  }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.6, roughness: 0.05, emissive: '#fff3c8', emissiveIntensity: 0.5, flatShading: true }));
  gem.position.z = 0.14; g.add(gem);
  g.add(halo(def.color, glow ? 1.75 : 1.1, glow ? 0.75 : 0.28));
  return g;
}

/* ---------- photo frames ---------- */
function framePath(shape) {
  const s = new THREE.Shape(), poly = (n, r) => {
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2 + Math.PI / 2, q = typeof r === 'function' ? r(i, a) : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  };
  if (shape === 'round') poly(64, 0.46);
  else if (shape === 'oval') s.absellipse(0, 0, 0.37, 0.47, 0, Math.PI * 2);
  else if (shape === 'hexagon') poly(6, 0.48);
  else if (shape === 'star') poly(10, i => (i % 2 ? 0.34 : 0.56));
  else if (shape === 'scallop') poly(120, (i, a) => 0.44 + 0.04 * Math.abs(Math.sin(a * 6)));
  else if (shape === 'heart') {
    s.moveTo(0, 0.24);
    s.bezierCurveTo(0.12, 0.52, 0.54, 0.46, 0.52, 0.12); s.bezierCurveTo(0.5, -0.14, 0.18, -0.3, 0, -0.48);
    s.bezierCurveTo(-0.18, -0.3, -0.5, -0.14, -0.52, 0.12); s.bezierCurveTo(-0.54, 0.46, -0.12, 0.52, 0, 0.24);
  } else {
    const [w, h] = shape === 'polaroid' ? [0.38, 0.47] : [0.43, 0.43];
    s.moveTo(-w, -h); s.lineTo(w, -h); s.lineTo(w, h); s.lineTo(-w, h); s.lineTo(-w, -h);
  }
  return s;
}
const EMPTY = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 256, 256); g.addColorStop(0, '#f6e7d0'); g.addColorStop(1, '#e8c7b4');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.fillStyle = '#8a3b3b'; x.font = '90px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('♥', 128, 132);
  return c;
})();

async function frameModel(item, photos) {
  const image = item.photo && photos[item.photo] ? await loadImage(photos[item.photo]) : EMPTY;
  const shape = framePath(item.shape), pts = shape.getSpacedPoints(160);
  const metal = new THREE.MeshStandardMaterial({ color: Object.fromEntries(METALS)[item.color] || '#d9ab4a', metalness: item.color === 'white' ? 0.2 : 0.85, roughness: 0.28 });
  const g = new THREE.Group();
  const polaroid = item.shape === 'polaroid';
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 3, curveSegments: 40 }), metal);
  body.position.z = -0.03; g.add(body);

  // photo face, "cover" fitted with user zoom / shift
  const inner = polaroid
    ? [[-0.32, -0.27], [0.32, -0.27], [0.32, 0.41], [-0.32, 0.41]].map(p => new THREE.Vector2(...p))
    : pts.map(p => p.clone().multiplyScalar(0.86));
  const face = new THREE.ShapeGeometry(new THREE.Shape(inner), 1);
  face.computeBoundingBox();
  const bb = face.boundingBox, bw = bb.max.x - bb.min.x, bh = bb.max.y - bb.min.y;
  const zoom = item.zoom || 1, k = Math.max(bw / image.width, bh / image.height) * zoom;
  const uv = face.attributes.uv, p = face.attributes.position;
  const mx = (bb.min.x + bb.max.x) / 2, my = (bb.min.y + bb.max.y) / 2;
  const room = 0.5 - bh / k / image.height / 2;
  for (let i = 0; i < p.count; i++)
    uv.setXY(i, 0.5 + (p.getX(i) - mx) / k / image.width, 0.5 + (p.getY(i) - my) / k / image.height + (item.shift || 0) * room);
  const tex = texture(image);
  const mat = new THREE.MeshStandardMaterial({ color: '#666', map: tex, emissive: '#fff', emissiveMap: tex, emissiveIntensity: 0.62, roughness: 0.25 });
  for (const side of [1, -1]) {
    const m = new THREE.Mesh(face, mat);
    m.position.z = side * 0.056; if (side < 0) m.rotation.y = Math.PI; g.add(m);
  }
  // beaded rim
  if (!polaroid && item.shape !== 'square') {
    const beads = shape.getSpacedPoints(56).slice(0, -1);
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 8, 6), metal, beads.length * 2), m = new THREE.Matrix4();
    beads.forEach((b, i) => { im.setMatrixAt(i * 2, m.makeTranslation(b.x * 0.94, b.y * 0.94, 0.055)); im.setMatrixAt(i * 2 + 1, m.makeTranslation(b.x * 0.94, b.y * 0.94, -0.055)); });
    g.add(im);
  }
  const box = new THREE.Box3().setFromObject(body);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.011, 8, 20), gold);
  ring.position.y = (item.shape === 'heart' ? 0.3 : box.max.y) + 0.045; g.add(ring);
  return g;
}

// item: {k, shape, color, photo, zoom, shift}
export async function buildModel(item, photos = {}) {
  if (item.k === 'frame') return frameModel(item, photos);
  const def = byId[item.k];
  if (!def) return new THREE.Group();
  if (!cache.has(def.id)) cache.set(def.id, def.type === 'ball' ? Promise.resolve(ballModel(def)) : def.type === 'star' ? Promise.resolve(starModel(def)) : imageModel(def));
  return (await cache.get(def.id)).clone();
}

/* ---------- thumbnails for the tray ---------- */
let thumbR, thumbScene, thumbCam;
const thumbs = new Map();
export function initThumbs(envMapMaker) {
  thumbR = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  thumbR.debug.checkShaderErrors = false;
  thumbR.setSize(150, 150);
  thumbScene = new THREE.Scene();
  thumbScene.environment = envMapMaker(thumbR);
  const sun = new THREE.DirectionalLight('#fff4e0', 1.4); sun.position.set(1, 2, 3); thumbScene.add(sun);
  thumbCam = new THREE.PerspectiveCamera(20, 1, 0.1, 20); thumbCam.position.set(0, 0, 3.4);
}
export function snapshot(object, height = 3.4) {
  const k = 1.2 / height;
  object.scale.setScalar(k); object.position.y = -k * height / 2 - 0.02;
  thumbScene.add(object); thumbR.render(thumbScene, thumbCam); thumbScene.remove(object);
  return thumbR.domElement.toDataURL();
}
export async function thumbnail(item, photos) {
  const key = JSON.stringify(item);
  if (!thumbs.has(key)) {
    const m = await buildModel(item, photos);
    m.rotation.y = -0.25; thumbScene.add(m); thumbR.render(thumbScene, thumbCam);
    thumbs.set(key, thumbR.domElement.toDataURL()); thumbScene.remove(m);
  }
  return thumbs.get(key);
}
