import * as THREE from 'three';

export function roundedRect(hx, hz, r) {
  r = Math.max(0, Math.min(r, hx, hz));
  const s = new THREE.Shape();
  if (r < 0.5) {
    s.moveTo(-hx, -hz); s.lineTo(hx, -hz); s.lineTo(hx, hz); s.lineTo(-hx, hz); s.closePath();
    return s;
  }
  s.moveTo(-hx + r, -hz);
  s.lineTo(hx - r, -hz); s.absarc(hx - r, -hz + r, r, -Math.PI / 2, 0, false);
  s.lineTo(hx, hz - r); s.absarc(hx - r, hz - r, r, 0, Math.PI / 2, false);
  s.lineTo(-hx + r, hz); s.absarc(-hx + r, hz - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-hx, -hz + r); s.absarc(-hx + r, -hz + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

export const ring = (outer, inner) => {
  const s = roundedRect(...outer);
  s.holes.push(new THREE.Path(roundedRect(...inner).getPoints(24).reverse()));
  return s;
};

/** Plan-view shape extruded upward from y. */
export function slab(shape, height, y, bevel = 0) {
  const g = new THREE.ExtrudeGeometry(shape, bevel
    ? { depth: Math.max(0.1, height - 2 * bevel), bevelEnabled: true, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 24 }
    : { depth: Math.max(0.1, height), bevelEnabled: false, curveSegments: 24 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y + bevel, 0);
  return g;
}

/** Sweep a closed plan curve with a cross-section of [sideways, up] points. */
export function sweep(path, profile, count = 600, closeProfile = true) {
  const pos = [], idx = [], m = profile.length;
  for (let i = 0; i < count; i++) {
    const s = (i / count) * path.length, p = path.at(s), t = path.tangent(s);
    for (const [o, y] of profile) pos.push(p.x - t.z * o, y, p.z + t.x * o);
  }
  for (let i = 0; i < count; i++) {
    const n = (i + 1) % count;
    for (let j = 0; j < (closeProfile ? m : m - 1); j++) {
      const k = (j + 1) % m;
      idx.push(i * m + j, n * m + j, i * m + k, n * m + j, n * m + k, i * m + k);
    }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g = g.toNonIndexed();
  g.computeVertexNormals();
  return g;
}

export function mesh(geometry, material, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast; m.receiveShadow = receive;
  return m;
}
export const box = (w, h, d, mat, x = 0, y = 0, z = 0) => {
  const m = mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
};
/**
 * Planar UVs in mm with u along the grain, so every board's grain runs its own length.
 * `tone` darkens or lightens the whole board; `seed` picks a different part of the texture.
 */
export function grain(geometry, axis, seed = 0, tone = 1) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), col = new Float32Array(p.count * 3).fill(tone);
  const A = { x: 0, y: 1, z: 2 }[axis], get = (i, k) => p.array[i * 3 + k];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const n = b.sub(a).cross(c.sub(a)).toArray().map(Math.abs), d = n.indexOf(Math.max(...n));
    const rest = [0, 1, 2].filter((k) => k !== d && k !== A);
    // Faces across the grain (board ends) have two free axes.
    const [u, v] = d === A ? rest : [A, rest[0]];
    for (let k = i; k < i + 3; k++) {
      uv[k * 2] = get(k, u) + seed * 137.3;
      uv[k * 2 + 1] = get(k, v) + seed * 71.9;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
/** axis: 'x' | 'y' | 'z' */
export const cyl = (r1, r2, len, mat, axis = 'y', x = 0, y = 0, z = 0, seg = 24) => {
  const g = new THREE.CylinderGeometry(r1, r2, len, seg);
  if (axis === 'x') g.rotateZ(-Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  const m = mesh(g, mat);
  m.position.set(x, y, z);
  return m;
};

export function clear(group) {
  group.traverse((o) => {
    // Geometry and materials cloned from a user's model are shared with the cache.
    if (o.userData.shared) return;
    o.geometry?.dispose();
    for (const m of [].concat(o.material ?? [])) m.dispose();
    if (o.isInstancedMesh) o.dispose();
  });
  group.clear();
}

export function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
