import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { innerBounds, borderWidth } from '../path.js';
import { roundedRect, ring, slab, mesh, grain, rng } from './util.js';
import { userTexture, userModel, woodGrain, groundTexture } from './resources.js';

/** y of the layout floor the track sits on. */
export const floorY = (t) => t.height - t.glass - t.cavity;

const LIP = 10;     // how far the glass rests on the border
const RECESS = 3;   // rails and shelf sit back from the leg faces
const SLAT_SET = 5; // slats sit back further

function woodMaterial(t) {
  const photo = userTexture('wood');
  const map = (photo ?? woodGrain()).clone();
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1 / t.woodTile, 1 / t.woodTile); // board UVs are in mm
  const m = new THREE.MeshPhysicalMaterial({
    map, color: photo ? '#ffffff' : t.wood, vertexColors: true,
    roughness: 0.85 - t.finish * 0.6, clearcoat: t.finish * 0.5, clearcoatRoughness: 0.4,
  });
  m.addEventListener('dispose', () => map.dispose());
  return m;
}

export function glassMaterial(t, thickness) {
  // Transmission renders the scene behind the pane; "fast" is plain blending for weaker GPUs.
  return t.glassQuality === 'real'
    ? new THREE.MeshPhysicalMaterial({ color: t.glassTint, transmission: 1, thickness: thickness * 0.5, ior: 1.5, roughness: 0.01, attenuationColor: new THREE.Color(t.glassTint), attenuationDistance: 4, specularIntensity: 0.45 })
    : new THREE.MeshPhysicalMaterial({ color: t.glassTint, transparent: true, opacity: 0.16, roughness: 0.02, specularIntensity: 0.6, depthWrite: false });
}

/** The slatted coffee table, as lists of boards. Returns { wood, dark } merged geometries. */
function buildBoards(t) {
  const hl = t.length / 2, hw = t.width / 2, rand = rng(9);
  const wood = [], dark = [];
  const under = t.height - t.top; // underside of the wood top
  const railTop = under - t.apron, railBottom = railTop - t.rail;
  const border = borderWidth(t), { hx, hz } = innerBounds(t);
  const tone = (spread = 0.12) => 1 - spread / 2 + rand() * spread;
  const board = (x0, x1, y0, y1, z0, z1, axis, { list = wood, ease = 1.2, spread } = {}) => {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    if (w <= 0.1 || h <= 0.1 || d <= 0.1) return;
    const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(ease, w / 3, h / 3, d / 3));
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    list.push(grain(g, axis, rand() * 20, tone(spread)));
  };
  // Boards along all four sides, given distances in from the outer face and end setbacks.
  const sides = (from, to, y0, y1, end, opts) => {
    for (const s of [-1, 1]) {
      const z = [s * (hw - from), s * (hw - to)].sort((a, b) => a - b);
      board(-hl + end, hl - end, y0, y1, z[0], z[1], 'x', opts);
      const x = [s * (hl - from), s * (hl - to)].sort((a, b) => a - b);
      board(x[0], x[1], y0, y1, -hw + end, hw - end, 'z', opts);
    }
  };

  // Legs, flush with the outside of the top
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = [sx * hl, sx * (hl - t.leg)].sort((a, b) => a - b), z = [sz * hw, sz * (hw - t.leg)].sort((a, b) => a - b);
    board(x[0], x[1], 0, under - 0.6, z[0], z[1], 'y', { ease: 4 });
  }

  // Top: four mitred boards, stepped so the glass drops in flush
  const mitre = (inset, y0, y1) => {
    const ix = hl - inset, iz = hw - inset;
    const flat = (pts, axis) => {
      const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
      wood.push(grain(slab(s, y1 - y0, y0, 0.5), axis, rand() * 20, tone()));
    };
    flat([[-hl, -hw], [hl, -hw], [ix, -iz], [-ix, -iz]], 'x');
    flat([[hl, hw], [-hl, hw], [-ix, iz], [ix, iz]], 'x');
    flat([[hl, -hw], [hl, hw], [ix, iz], [ix, -iz]], 'z');
    flat([[-hl, hw], [-hl, -hw], [-ix, -iz], [-ix, iz]], 'z');
  };
  const seat = t.height - t.glass;
  if (seat > under + 1) mitre(border, under, seat);
  mitre(border - LIP, Math.min(seat, t.height - 2), t.height);

  // Apron: slats over a dark panel, with a rail below
  sides(RECESS, 24, railBottom, railTop, t.leg - 1);
  sides(SLAT_SET + 5, border - 6, railBottom + 1, under, t.leg / 2, { list: dark });
  const slatRow = (half, put) => {
    const a = -half + t.leg, pitch = (2 * half - 2 * t.leg) / t.slats, w = pitch * t.slatFill;
    for (let i = 0; i < t.slats; i++) put(a + pitch * i + (pitch - w) / 2, a + pitch * i + (pitch + w) / 2);
  };
  const o = { spread: 0.22, ease: 0.8 };
  for (const s of [-1, 1]) {
    const z = [s * (hw - SLAT_SET), s * (hw - SLAT_SET - 5.5)].sort((a, b) => a - b), x = [s * (hl - SLAT_SET), s * (hl - SLAT_SET - 5.5)].sort((a, b) => a - b);
    slatRow(hl, (a, b) => board(a, b, railTop, under - 2, z[0], z[1], 'y', o));
    slatRow(hw, (a, b) => board(x[0], x[1], railTop, under - 2, a, b, 'y', o));
  }

  // Inside lining, from the layout floor up to the top
  const fb = floorY(t) - t.floor, ly = Math.min(fb, under - 2);
  for (const s of [-1, 1]) {
    const z = [s * hz, s * (hz + 6)].sort((a, b) => a - b), x = [s * hx, s * (hx + 6)].sort((a, b) => a - b);
    board(-hx - 6, hx + 6, ly, under, z[0], z[1], 'x', { ease: 0.2 });
    board(x[0], x[1], ly, under, -hz - 6, hz + 6, 'z', { ease: 0.2 });
  }

  // Shelf
  if (t.shelf > 0) board(-hl + RECESS, hl - RECESS, t.shelfHeight, t.shelfHeight + t.shelf, -hw + RECESS, hw - RECESS, 'x', { ease: 1 });

  const merge = (list) => { const g = mergeGeometries(list); list.forEach((x) => x.dispose()); return g; };
  return { wood: merge(wood), dark: merge(dark) };
}

export function buildTable(group, config) {
  const t = config.table;
  const wood = woodMaterial(t);
  const inner = innerBounds(t), inn = [inner.hx, inner.hz, 0];
  const fy = floorY(t), bottom = fy - t.floor;

  const custom = userModel('tableModel', [t.length, t.height, t.width]);
  if (custom) group.add(custom);
  else {
    const b = buildBoards(t);
    group.add(mesh(b.wood, wood), mesh(b.dark, new THREE.MeshStandardMaterial({ color: '#080503', roughness: 1 })));
  }

  // Layout floor
  const g = config.scene.ground;
  const photo = userTexture('ground');
  let floorMat;
  if (photo) {
    const map = photo.clone();
    map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
    map.repeat.set(1 / (inner.hx * 2), 1 / (inner.hz * 2)); // stretch once across the layout
    map.offset.set(0.5, 0.5);
    floorMat = new THREE.MeshStandardMaterial({ map, roughness: 0.95 });
    floorMat.addEventListener('dispose', () => map.dispose());
  } else if (g === 'wood') floorMat = wood;
  else {
    const map = groundTexture(g).clone();
    map.repeat.set(1 / 320, 1 / 320);
    floorMat = new THREE.MeshStandardMaterial({ map, roughness: 1 });
    floorMat.addEventListener('dispose', () => map.dispose());
  }
  const plate = slab(roundedRect(...inn), t.floor, bottom);
  group.add(mesh(floorMat === wood ? grain(plate, 'x') : plate, floorMat));

  // Glass top; returned so "lift glass" can move it without a rebuild
  const o = [inner.hx + LIP - 1, inner.hz + LIP - 1, 0];
  const glass = new THREE.Group();
  const pane = mesh(slab(roundedRect(...o), t.glass, 0, Math.min(1.2, t.glass / 4)), glassMaterial(t, t.glass), { cast: false, receive: false });
  pane.renderOrder = 2;
  // Tempered glass reads as glass mostly through its green edge.
  const edge = mesh(slab(ring(o, [o[0] - 1, o[1] - 1, 0]), t.glass * 0.9, t.glass * 0.05),
    new THREE.MeshStandardMaterial({ color: '#7fb3a0', transparent: true, opacity: 0.35, roughness: 0.1 }), { cast: false, receive: false });
  edge.renderOrder = 3;
  glass.add(pane, edge);
  glass.position.y = t.height - t.glass;
  group.add(glass);
  return glass;
}
