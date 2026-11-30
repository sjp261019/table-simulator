import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { formatLength } from '../config.js';

export function clearDims(group) {
  group.traverse((o) => { o.isCSS2DObject && o.element.remove(); o.geometry?.dispose(); o.material?.dispose?.(); });
  group.clear();
}

export function buildDims(group, config) {
  clearDims(group);
  if (!config.view.dims) return;
  const t = config.table, pts = [];
  const x = t.length / 2, z = t.width / 2, off = 90;
  const line = (a, b, tick, text) => {
    pts.push(...a, ...b);
    for (const p of [a, b]) pts.push(p[0] - tick[0], p[1] - tick[1], p[2] - tick[2], p[0] + tick[0], p[1] + tick[1], p[2] + tick[2]);
    const el = document.createElement('div');
    el.className = 'dim-label';
    el.textContent = text;
    const o = new CSS2DObject(el);
    o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    group.add(o);
  };
  const f = (mm) => formatLength(mm, config.units);
  line([-x, t.height, z + off], [x, t.height, z + off], [0, 0, 18], f(t.length));
  line([x + off, t.height, -z], [x + off, t.height, z], [18, 0, 0], f(t.width));
  line([-x - off, 0, z], [-x - off, t.height, z], [18, 0, 0], f(t.height));
  line([x + 40, t.height - t.glass - t.cavity, z + 40], [x + 40, t.height - t.glass, z + 40], [12, 0, 0], `${f(t.cavity)} inside`);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#c8402b' })));
}
