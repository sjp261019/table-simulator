import * as THREE from 'three';
import { box, cyl } from './util.js';
import { consist, railTop } from '../fit.js';
import { pose } from '../path.js';
import { floorY } from './table.js';
import { buildBody } from './e5.js';

const std = (color, roughness = 0.5, metalness = 0.1, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });

function bogie(train, M, spin) {
  const g = new THREE.Group(), r = train.wheel / 2, half = train.wheelbase / 2, { gauge } = train;
  for (const x of [-half, half]) {
    const w = new THREE.Group();
    w.position.set(x, r, 0);
    for (const z of [-1, 1]) {
      w.add(cyl(r, r, 0.9, M.steel, 'z', 0, 0, z * gauge * 0.52, 20), cyl(r * 0.35, r * 0.35, 1.2, M.dark, 'z', 0, 0, z * gauge * 0.55, 8));
    }
    w.add(cyl(r * 0.2, r * 0.2, gauge, M.steel, 'z', 0, 0, 0, 8));
    spin.push(w);
    g.add(w);
  }
  for (const z of [-1, 1]) g.add(box(train.wheelbase * 1.35, r * 0.7, 1.1, M.dark, 0, r * 1.1, z * gauge * 0.66));
  return g;
}

export function buildTrain(group, config) {
  const { train, track, table, scene } = config;
  const railY = floorY(table) + railTop(track);
  const glow = { day: 0.04, morning: 0.1, overcast: 0.15, evening: 0.7, night: 1.5 }[scene.light] ?? 0;
  const M = {
    dark: std('#1b1d1f', 0.6, 0.3), steel: std('#a59f94', 0.25, 0.9), red: std('#d3261f', 0.4),
    yellow: std('#e6b800', 0.5), shield: std('#9ba1a3', 0.45, 0.2),
    glass: new THREE.MeshPhysicalMaterial({ color: '#07090a', roughness: 0.06, clearcoat: 1 }),
    headlight: std('#fffbe8', 0.3, 0, { emissive: '#fff0c8', emissiveIntensity: 2.5 }),
    taillight: std('#a01010', 0.3, 0, { emissive: '#ff1a10', emissiveIntensity: 1.6 }),
  };
  const spin = [];
  const cars = consist(train).vehicles.map((v) => {
    const g = new THREE.Group(); // origin midway between the bogies
    const body = buildBody(v, train, glow, M);
    body.rotation.y = v.dir > 0 ? 0 : Math.PI;
    body.position.x = -v.dir * v.pivot;
    g.add(body);
    const bogies = [1, -1].map((s) => {
      const b = bogie(train, M, spin);
      b.position.x = (s * train.bogieBase) / 2;
      g.add(b);
      return b;
    });
    group.add(g);
    return { g, v, body, bogies };
  });

  const lead = cars[0];
  const p = lead.body.userData.lamp;
  const lamp = new THREE.SpotLight('#ffefcc', scene.light === 'night' ? 12 : 3, 6, 0.4, 0.7, 1.6);
  lamp.position.copy(p);
  lamp.target.position.set(p.x + 150, 0, 0);
  lead.body.add(lamp, lamp.target);

  return {
    lead,
    cars,
    /** Place the whole train with its nose at distance s. ds is this frame's travel, for wheels. */
    update(path, s, ds) {
      for (const { g, v, bogies } of cars) {
        const mid = s - v.offset + v.dir * v.pivot;
        const at = pose(path, mid, train.bogieBase);
        g.position.set(at.x, railY, at.z);
        g.rotation.y = -Math.atan2(at.dz, at.dx);
        for (const b of bogies) {
          const t = path.tangent(mid + b.position.x);
          b.rotation.y = -Math.atan2(t.z, t.x) - g.rotation.y;
        }
      }
      for (const w of spin) w.rotation.z -= ds / (train.wheel / 2);
    },
  };
}
