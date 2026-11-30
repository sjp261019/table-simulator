import * as THREE from 'three';
import { innerBounds, sdRoundedRect } from '../path.js';
import { sweepHalfWidth, railTop } from '../fit.js';
import { mesh, box, cyl, rng, ring, slab, sweep } from './util.js';
import { floorY } from './table.js';

const PALETTES = {
  grass: ['#3f6b35', '#54803f', '#2f5733', '#6f8a3f', '#7b8d48'],
  desert: ['#7a8450', '#8d8c55', '#6a7748'],
  snow: ['#c6d6d4', '#a9c0bb', '#dfe8e8'],
  autumn: ['#b5532a', '#c9822f', '#8f3d22', '#d6a43c', '#7a5a2c'],
  blossom: ['#f3c1d3', '#f7d7e2', '#e9a9c2', '#fbe6ec'],
  moss: ['#35582f', '#466f38', '#2b4a2a'],
  sand: ['#5f7f48', '#7a9050', '#8f9a5a'],
  default: ['#3f6b35', '#54803f', '#2f5733'],
};

const HILLS = { grass: '#5c7a3c', moss: '#44663a', autumn: '#8d7038', desert: '#b98f5c', sand: '#d8c08f', snow: '#e6edf0', gravel: '#85827a', felt: '#2a5242' };

export function buildScenery(group, config, path) {
  const { scene, table, train, track } = config;
  const y = floorY(table), bounds = innerBounds(table), rand = rng(scene.seed);
  const ratio = train.ratio;
  const ceiling = table.cavity - 6;
  const keep = Math.max(sweepHalfWidth(train, path.minRadius), track.roadbed / 2) + 5;
  const samples = Array.from({ length: 300 }, (_, i) => path.at((i / 300) * path.length));
  const toTrack = (x, z) => { let m = Infinity; for (const p of samples) m = Math.min(m, Math.hypot(p.x - x, p.z - z)); return m; };
  const taken = [];
  const free = (x, z, r) => sdRoundedRect(x, z, bounds) < -r - 2 && toTrack(x, z) > keep + r && taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + r);
  const spot = (r, tries = 60) => {
    for (let i = 0; i < tries; i++) {
      const x = (rand() * 2 - 1) * bounds.hx, z = (rand() * 2 - 1) * bounds.hz;
      if (free(x, z, r)) { taken.push({ x, z, r }); return { x, z }; }
    }
    return null;
  };

  const railY = y + railTop(track), m4 = (mm) => (mm * 1000) / ratio; // metres at scale
  const night = scene.light === 'night' ? 2 : scene.light === 'evening' ? 0.9 : scene.light === 'overcast' ? 0.2 : 0;
  const standing = []; // places people can stand on the platform

  if (scene.station && railTop(track) + m4(1.25) + m4(4.2) < ceiling) buildStation();
  if (scene.catenary && railTop(track) + m4(6) < ceiling) buildCatenary();

  function buildStation() {
    // A platform along the inside of the track, clear of the stock's overhang.
    const side = insideSign(), near = keep - 3, far = near + 20, from = path.length * 0.06, len = path.length * 0.24;
    const part = { length: len, at: (s) => path.at(from + Math.min(len, Math.max(0, s))), tangent: (s) => path.tangent(from + Math.min(len, Math.max(0, s))) };
    const deck = railY + m4(1.25), slabMat = new THREE.MeshStandardMaterial({ color: '#b4b2ac', roughness: 0.95, side: THREE.DoubleSide });
    const strip = (a, b, y0, y1, mat) => group.add(mesh(openSweep(part, [[a * side, y0], [a * side, y1], [b * side, y1], [b * side, y0]]), mat));
    strip(near, far, y, deck, slabMat);
    strip(near + 1.6, near + 2.8, deck, deck + 0.15, new THREE.MeshStandardMaterial({ color: '#e3b51f', roughness: 0.8, side: THREE.DoubleSide }));
    strip(near + 3, far + 1, deck + m4(3.6), deck + m4(3.6) + 1, new THREE.MeshStandardMaterial({ color: '#59636b', roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide }));
    const post = new THREE.MeshStandardMaterial({ color: '#3d4449', roughness: 0.6 });
    for (let s = 15; s < len; s += 55) {
      const p = offset(part, s, side * (near + 12));
      group.add(cyl(0.6, 0.6, m4(3.6), post, 'y', p.x, deck + m4(1.8), p.z, 8));
    }
    for (let s = 0; s <= len; s += 8) {
      const p = offset(part, s, side * (near + 10));
      taken.push({ x: p.x, z: p.z, r: 12 });
      if (s > 8 && s < len - 8) for (const d of [5.5, 8, 14.5, 17]) { const q = offset(part, s, side * (near + d)); standing.push({ ...q, y: deck }); }
    }
  }

  function buildCatenary() {
    const side = -insideSign(), off = keep - 2.5, wireY = railY + m4(5.1), n = Math.round(path.length / 150);
    const steel = new THREE.MeshStandardMaterial({ color: '#6c757b', roughness: 0.5, metalness: 0.5 });
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) / n) * path.length, p = offset(path, s, side * off), t = path.tangent(s), h = railTop(track) + m4(6);
      group.add(cyl(0.6, 0.6, h, steel, 'y', p.x, y + h / 2, p.z, 8));
      const arm = box(0.6, 0.6, off, steel, 0, 0, 0), mid = offset(path, s, (side * off) / 2);
      arm.position.set(mid.x, wireY + 0.9, mid.z);
      arm.rotation.y = -Math.atan2(t.z, t.x);
      group.add(arm);
      taken.push({ x: p.x, z: p.z, r: 2 });
    }
    const wire = new THREE.MeshStandardMaterial({ color: '#2b2f31', roughness: 0.6, side: THREE.DoubleSide });
    for (const dy of [0, 4]) group.add(mesh(sweep(path, [[-0.15, wireY + dy], [0, wireY + dy + 0.25], [0.15, wireY + dy]], 400), wire, { receive: false }));
  }

  /** Which side of the track (sweep's sideways axis) faces the middle of the loop. */
  function insideSign() {
    const p = path.at(0), t = path.tangent(0);
    return -t.z * p.x + t.x * p.z > 0 ? -1 : 1;
  }
  function offset(pth, s, d) {
    const p = pth.at(s), t = pth.tangent(s);
    return { x: p.x - t.z * d, z: p.z + t.x * d };
  }
  /** Sweep along part of the track, with end caps. */
  function openSweep(part, profile, count = 80) {
    const pos = [], idx = [], m = profile.length;
    for (let i = 0; i <= count; i++) {
      const s = (i / count) * part.length;
      for (const [o, py] of profile) { const p = offset(part, s, o); pos.push(p.x, py, p.z); }
    }
    for (let i = 0; i < count; i++) for (let j = 0; j < m; j++) {
      const k = (j + 1) % m, a = i * m, b = a + m;
      idx.push(a + j, b + j, a + k, b + j, b + k, a + k);
    }
    for (const a of [0, count * m]) for (let j = 1; j < m - 1; j++) idx.push(a, a + j, a + j + 1);
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g = g.toNonIndexed();
    g.computeVertexNormals();
    return g;
  }

  if (scene.hills) {
    for (let i = 0; i < scene.hills; i++) {
      for (let r = 60 + rand() * 50; r > 22; r *= 0.8) {
        const p = spot(r, 60);
        if (!p) continue;
        const h = Math.min(ceiling * 0.8, r * (0.45 + rand() * 0.4)), k = rand() * 6;
        const rings = 10, seg = 40, pos = [], idx = [];
        for (let a = 0; a <= rings; a++) for (let b = 0; b <= seg; b++) {
          const f = a / rings, t = (b / seg) * Math.PI * 2, wob = 1 - 0.08 * (1 + Math.sin(t * 3 + k)) - 0.05 * (1 + Math.sin(t * 5 + k * 2));
          pos.push(Math.cos(t) * r * f * wob, h * (0.5 + 0.5 * Math.cos(Math.PI * f)) * (1 - 0.12 * f * (1 + Math.sin(t * 4 + k))) + 0.2, Math.sin(t) * r * f * wob);
        }
        for (let a = 0; a < rings; a++) for (let b = 0; b < seg; b++) {
          const q = a * (seg + 1) + b, w = q + seg + 1;
          idx.push(q, q + 1, w, q + 1, w + 1, w);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        const m = mesh(g, new THREE.MeshStandardMaterial({ color: HILLS[scene.ground] ?? HILLS.grass, roughness: 1, side: THREE.DoubleSide }));
        m.position.set(p.x, y, p.z);
        group.add(m);
        break;
      }
    }
  }

  if (scene.pond) {
    for (let r = Math.min(bounds.hx, bounds.hz) * 0.32; r > 15; r *= 0.8) {
      const p = spot(r, 80);
      if (!p) continue;
      const s = new THREE.Shape(), n = 28, k = rand() * 6;
      const pts = Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2, q = r * (0.78 + 0.12 * Math.sin(a * 2 + k) + 0.06 * Math.sin(a * 3 + k * 2));
        return new THREE.Vector2(Math.cos(a) * q, Math.sin(a) * q);
      });
      s.setFromPoints(new THREE.SplineCurve([...pts, pts[0]]).getPoints(90));
      const flat = (k2, yy, mat) => {
        const m = mesh(new THREE.ShapeGeometry(s), mat, { cast: false });
        m.rotation.x = -Math.PI / 2; m.position.set(p.x, y + yy, p.z); m.scale.setScalar(k2);
        group.add(m);
      };
      flat(1.1, 0.3, new THREE.MeshStandardMaterial({ color: '#a08d66', roughness: 1 }));
      flat(1, 0.6, new THREE.MeshPhysicalMaterial({ color: scene.ground === 'snow' ? '#b9d3de' : '#27525c', roughness: 0.06, clearcoat: 1 }));
      break;
    }
  }

  const win = new THREE.MeshStandardMaterial({ color: '#33414a', emissive: '#ffc873', emissiveIntensity: night, roughness: 0.2 });
  const walls = ['#d9cdb4', '#b4665a', '#8fa3a0', '#e3e0d6', '#a88d62'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
  const roofs = ['#5b3a31', '#3d444a', '#6b4a36'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true }));
  const dark = new THREE.MeshStandardMaterial({ color: '#26323a', roughness: 0.2 });
  const towers = ['#b9bcbb', '#8b8f92', '#cdc4b4', '#7d8c99', '#a6826c'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
  for (let i = 0; i < scene.houses; i++) {
    if (scene.buildings === 'city') {
      const w = m4(9 + rand() * 6), d = m4(8 + rand() * 5), h = Math.min(ceiling, m4(9 + rand() * rand() * 22));
      const p = spot((Math.hypot(w, d) / 2) * 1.08);
      if (!p) continue;
      const g = new THREE.Group(), floors = Math.max(2, Math.round(h / m4(3.3))), fh = h / floors;
      g.add(box(w, h, d, towers[i % towers.length], 0, h / 2, 0), box(w * 0.3, Math.min(m4(1.6), Math.max(0.2, ceiling - h)), d * 0.3, towers[1], w * 0.15, h, 0));
      for (let f = 0; f < floors; f++) for (const x of [-0.33, -0.11, 0.11, 0.33]) {
        const pane = rand() > 0.35 ? win : dark;
        g.add(box(w * 0.15, fh * 0.5, d * 1.01, pane, x * w, (f + 0.55) * fh, 0));
        if (Math.abs(x) > 0.2) g.add(box(w * 1.01, fh * 0.5, d * 0.2, pane, 0, (f + 0.55) * fh, x * d * 0.8));
      }
      g.position.set(p.x, y, p.z);
      g.rotation.y = Math.round(rand() * 3) * 0.12;
      group.add(g);
      continue;
    }
    const k = Math.min(1, ceiling / (8500 / ratio));
    const w = ((7000 + rand() * 5000) / ratio) * k, d = ((6500 + rand() * 2500) / ratio) * k, h = (4800 / ratio) * k, rh = (3200 / ratio) * k;
    const p = spot(Math.hypot(w, d) / 2 * 1.1);
    if (!p) continue;
    const g = new THREE.Group();
    g.add(box(w, h, d, walls[i % walls.length], 0, h / 2, 0));
    const tri = new THREE.Shape([new THREE.Vector2(-d * 0.6, 0), new THREE.Vector2(d * 0.6, 0), new THREE.Vector2(0, rh)]);
    const rg = new THREE.ExtrudeGeometry(tri, { depth: w * 1.1, bevelEnabled: false });
    rg.translate(0, 0, -w * 0.55); rg.rotateY(Math.PI / 2);
    const roof = mesh(rg, roofs[i % roofs.length]);
    roof.position.y = h;
    g.add(roof, box(w * 0.1, rh * 0.8, w * 0.1, walls[1], w * 0.25, h + rh * 0.55, d * 0.1));
    for (const x of [-0.28, 0.28]) for (const yy of [0.3, 0.72]) g.add(box(w * 0.16, h * 0.2, d * 1.01, win, x * w, yy * h, 0));
    g.add(box(w * 0.12, h * 0.34, d * 1.012, roofs[0], 0, h * 0.17, 0));
    g.position.set(p.x, y, p.z);
    // Face the nearest bit of track
    const n = samples.reduce((a, b) => (Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a));
    g.rotation.y = Math.atan2(n.x - p.x, n.z - p.z);
    group.add(g);
  }

  if (scene.trees) {
    const spots = [];
    for (let i = 0; i < scene.trees; i++) {
      const h = Math.min(ceiling, ((6000 + rand() * 7000) / ratio) * scene.treeSize);
      const r = h * 0.3, p = spot(r * 0.75, 40);
      if (p) spots.push({ ...p, h, r, round: ({ broadleaf: true, conifer: false })[scene.treeType] ?? rand() > 0.45 });
    }
    const pal = PALETTES[{ auto: scene.ground, green: 'grass' }[scene.foliage] ?? scene.foliage] ?? PALETTES.default;
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.05, 1, 7), new THREE.MeshStandardMaterial({ color: '#5a4330', roughness: 1 }), spots.length);
    const leafMat = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
    const blobs = [], cones = [];
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    spots.forEach((t, i) => {
      const th = t.h * 0.45;
      trunk.setMatrixAt(i, M.compose(new THREE.Vector3(t.x, y + th / 2, t.z), q.identity(), new THREE.Vector3(t.h, th, t.h)));
      const color = new THREE.Color(pal[Math.floor(rand() * pal.length)]).offsetHSL(0, 0, (rand() - 0.5) * 0.06);
      const turn = rand() * 6;
      if (t.round) {
        for (const [dx, dy, dz, k] of [[0, 0.68, 0, 1], [0.35, 0.52, 0.2, 0.68], [-0.32, 0.55, -0.18, 0.66], [0.02, 0.56, -0.38, 0.6]])
          blobs.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(t.x + dx * t.r, y + dy * t.h, t.z + dz * t.r), new THREE.Quaternion().setFromAxisAngle(Y, turn), new THREE.Vector3(t.r * k, t.r * k * 1.02, t.r * k)), color });
      } else {
        for (const [dy, k, hh] of [[0.36, 1, 0.42], [0.58, 0.76, 0.36], [0.8, 0.5, 0.38]])
          cones.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(t.x, y + dy * t.h, t.z), new THREE.Quaternion().setFromAxisAngle(Y, turn), new THREE.Vector3(t.r * k * 0.8, hh * t.h, t.r * k * 0.8)), color });
      }
    });
    const add = (geo, list) => {
      const im = new THREE.InstancedMesh(geo, leafMat, list.length);
      list.forEach((o, i) => { im.setMatrixAt(i, o.m); im.setColorAt(i, o.color); });
      im.castShadow = im.receiveShadow = true;
      group.add(im);
    };
    if (spots.length) { trunk.castShadow = true; group.add(trunk); } else trunk.geometry.dispose();
    if (blobs.length) add(new THREE.IcosahedronGeometry(1, 1), blobs);
    if (cones.length) add(new THREE.ConeGeometry(1, 1, 9), cones);
  }

  if (scene.lamps) {
    const pole = new THREE.MeshStandardMaterial({ color: '#2d3336', roughness: 0.5, metalness: 0.5 });
    const bulb = new THREE.MeshStandardMaterial({ color: '#fff2d2', emissive: '#ffd28a', emissiveIntensity: 0.2 + night * 2 });
    const pool = new THREE.MeshBasicMaterial({ color: '#ffc979', transparent: true, opacity: 0.1 * night, depthWrite: false });
    const h = Math.min(ceiling - 3, m4(5));
    for (let i = 0; i < scene.lamps; i++) {
      const p = spot(5);
      if (!p) continue;
      const head = mesh(new THREE.SphereGeometry(1.3, 12, 8), bulb, { cast: false });
      head.position.set(p.x, y + h + 1, p.z);
      group.add(cyl(0.3, 0.45, h, pole, 'y', p.x, y + h / 2, p.z, 8), head);
      if (night) { // a soft disc of light; real lights for every lamp would be slow
        const disc = new THREE.Mesh(new THREE.CircleGeometry(h * 0.6, 24), pool);
        disc.rotation.x = -Math.PI / 2;
        disc.position.set(p.x, y + 0.4, p.z);
        group.add(disc);
      }
    }
  }

  if (scene.people) {
    const spots = [];
    for (let i = 0; i < scene.people; i++) {
      // Most people wait on the platform, if there is one
      if (standing.length && rand() < 0.7) spots.push(standing.splice(Math.floor(rand() * standing.length), 1)[0]);
      else { const p = spot(2.5); if (p) spots.push({ ...p, y }); }
    }
    if (spots.length) {
      const h = m4(1.7);
      const bodies = new THREE.InstancedMesh(new THREE.CapsuleGeometry(h * 0.14, h * 0.5, 3, 8), new THREE.MeshStandardMaterial({ roughness: 0.9 }), spots.length);
      const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(h * 0.1, 8, 6), new THREE.MeshStandardMaterial({ color: '#d9a883', roughness: 0.9 }), spots.length);
      const M = new THREE.Matrix4(), c = new THREE.Color();
      spots.forEach((p, i) => {
        const k = 0.88 + rand() * 0.2;
        bodies.setMatrixAt(i, M.makeScale(1, k, 1).setPosition(p.x, p.y + h * 0.39 * k, p.z));
        heads.setMatrixAt(i, M.makeTranslation(p.x, p.y + h * 0.88 * k, p.z));
        bodies.setColorAt(i, c.setHSL(rand(), 0.15 + rand() * 0.4, 0.25 + rand() * 0.4));
      });
      bodies.castShadow = heads.castShadow = true;
      group.add(bodies, heads);
    }
  }

  if (scene.led) {
    const ly = table.height - table.glass - 5;
    const strip = mesh(slab(ring([bounds.hx, bounds.hz, bounds.r], [bounds.hx - 2.5, bounds.hz - 2.5, Math.max(0, bounds.r - 2.5)]), 3, ly),
      new THREE.MeshStandardMaterial({ color: scene.ledColor, emissive: scene.ledColor, emissiveIntensity: (scene.light === 'day' ? 1 : 2.2) * scene.ledPower }), { cast: false, receive: false });
    group.add(strip);
    const power = ({ day: 0.5, morning: 0.8, overcast: 1, evening: 2, night: 3.2 }[scene.light] ?? 1) * scene.ledPower;
    const area = (bounds.hx * bounds.hz) / 170000;
    for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) {
      const l = new THREE.PointLight(scene.ledColor, power * Math.max(0.3, area), 30, 1.6);
      l.position.set(x * bounds.hx * 1.3, ly - 2, z * bounds.hz * 1.3);
      group.add(l);
    }
  }

  return { update: falling(group, scene, bounds, y, ceiling, rand) };
}

const FALL = {
  snow: { color: '#ffffff', size: 2.2, n: 350, speed: 14, sway: 5 },
  petals: { color: '#f6bdd0', size: 2.6, n: 220, speed: 9, sway: 12 },
  leaves: { color: '#c77a2c', size: 3, n: 160, speed: 13, sway: 14 },
};
/** Drifting particles inside the box. Returns a per-frame update. */
function falling(group, scene, bounds, y, height, rand) {
  const f = FALL[scene.falling];
  if (!f || height < 5) return () => {};
  const { hx, hz } = bounds, pos = new Float32Array(f.n * 3);
  const base = Array.from({ length: f.n }, (_, i) => {
    const b = { x: (rand() * 2 - 1) * (hx - f.sway - 3), z: (rand() * 2 - 1) * (hz - f.sway - 3), h: rand() * height, k: rand() * 6.28, v: 0.7 + rand() * 0.6 };
    pos.set([b.x, y + b.h, b.z], i * 3);
    return b;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: f.color, size: f.size * 0.01, sizeAttenuation: true }));
  pts.frustumCulled = false;
  group.add(pts);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let t = 0;
  return (dt) => {
    if (still) return;
    t += dt;
    base.forEach((b, i) => {
      const h = (((b.h - t * f.speed * b.v) % height) + height) % height;
      pos[i * 3] = b.x + Math.sin(t * b.v + b.k) * f.sway;
      pos[i * 3 + 1] = y + h;
      pos[i * 3 + 2] = b.z + Math.cos(t * 0.8 * b.v + b.k) * f.sway;
    });
    geo.attributes.position.needsUpdate = true;
  };
}
