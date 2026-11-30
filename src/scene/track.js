import * as THREE from 'three';
import { sweep, mesh } from './util.js';
import { railTop } from '../fit.js';
import { ballastTexture } from './resources.js';
import { floorY } from './table.js';

export function buildTrack(group, config, path) {
  const { gauge } = config.train, { roadbed, railColor, sleeperColor } = config.track;
  const y = floorY(config.table), top = y + railTop(config.track);
  const railH = 2, tieH = 0.9, tieTop = top - railH; // code 80 rail

  {
    const tex = ballastTexture();
    const b = roadbed / 2, w = b - 3.5, h = tieTop - tieH * 0.45;
    const geo = sweep(path, [[-b, y + 0.2], [-w, h], [w, h], [b, y + 0.2]], 600, false);
    const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / (gauge * 9); uv[i * 2 + 1] = p.getZ(i) / (gauge * 9); }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    group.add(mesh(geo, new THREE.MeshStandardMaterial({ map: tex, color: '#c9c6c0', roughness: 1, side: THREE.DoubleSide }), { cast: false }));
  }

  const pitch = gauge * 0.42, n = Math.max(8, Math.min(6000, Math.round(path.length / pitch)));
  const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(gauge * 0.17, tieH, gauge * 1.7),
    new THREE.MeshStandardMaterial({ color: sleeperColor, roughness: 0.95 }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < n; i++) {
    const s = (i / n) * path.length, p = path.at(s), t = path.tangent(s);
    q.setFromAxisAngle(up, -Math.atan2(t.z, t.x));
    ties.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, tieTop - tieH / 2, p.z), q, one));
  }
  ties.receiveShadow = true;
  group.add(ties);

  const rail = new THREE.MeshStandardMaterial({ color: railColor, metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide });
  const half = gauge * 0.03;
  for (const side of [-1, 1]) {
    const c = side * (gauge / 2 + half);
    group.add(mesh(sweep(path, [[c - half, tieTop], [c - half, top], [c + half, top], [c + half, tieTop]], 900), rail));
  }
}
