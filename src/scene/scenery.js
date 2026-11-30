import * as THREE from 'three';
import { innerBounds, sdRoundedRect } from '../path.js';
import { sweepHalfWidth } from '../fit.js';
import { mesh, box, rng, ring, slab } from './util.js';
import { floorY } from './table.js';

const PALETTES = {
  grass: ['#3f6b35', '#54803f', '#2f5733', '#6f8a3f', '#7b8d48'],
  desert: ['#7a8450', '#8d8c55', '#6a7748'],
  snow: ['#c6d6d4', '#a9c0bb', '#dfe8e8'],
  default: ['#3f6b35', '#54803f', '#2f5733'],
};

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

  const lit = scene.light === 'night' ? 2 : scene.light === 'evening' ? 0.9 : 0;
  const win = new THREE.MeshStandardMaterial({ color: '#33414a', emissive: '#ffc873', emissiveIntensity: lit, roughness: 0.2 });
  const walls = ['#d9cdb4', '#b4665a', '#8fa3a0', '#e3e0d6', '#a88d62'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
  const roofs = ['#5b3a31', '#3d444a', '#6b4a36'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true }));
  for (let i = 0; i < scene.houses; i++) {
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
      const h = Math.min(ceiling, ((6000 + rand() * 7000) / ratio));
      const r = h * 0.3, p = spot(r * 0.75, 40);
      if (p) spots.push({ ...p, h, r, round: rand() > 0.45 });
    }
    const pal = PALETTES[scene.ground] ?? PALETTES.default;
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

  if (scene.led) {
    const ly = table.height - table.glass - 5;
    const strip = mesh(slab(ring([bounds.hx, bounds.hz, bounds.r], [bounds.hx - 2.5, bounds.hz - 2.5, Math.max(0, bounds.r - 2.5)]), 3, ly),
      new THREE.MeshStandardMaterial({ color: '#fff4de', emissive: '#ffe0ad', emissiveIntensity: scene.light === 'day' ? 1 : 2.2 }), { cast: false, receive: false });
    group.add(strip);
    const power = { day: 0.5, evening: 2, night: 3.2 }[scene.light] ?? 1;
    const area = (bounds.hx * bounds.hz) / 170000;
    for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) {
      const l = new THREE.PointLight('#ffdfae', power * Math.max(0.3, area), 30, 1.6);
      l.position.set(x * bounds.hx * 1.3, ly - 2, z * bounds.hz * 1.3);
      group.add(l);
    }
  }
}
