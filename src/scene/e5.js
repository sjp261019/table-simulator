import * as THREE from 'three';
import { mesh, box, cyl } from './util.js';
import { canvasTexture, once } from './resources.js';

// KATO N-scale E5 bodies. Proportions (stripe, windows, nose profile, pantograph shields) were
// read off photos of the model. Bodies face +x, rail head at y = 0, origin at the body centre.
const TEAL = '#0a8476', PINK = '#e45cb4', GREY = '#c3c8cd', GLASS = '#0b1012';
const SKIRT = 2, ROOF = 22.8, H = ROOF - SKIRT, TEX = 24, PX = 13;
const lerp = (table, t) => {
  let i = 1;
  while (i < table.length - 1 && table[i][0] < t) i++;
  const [a, ya] = table[i - 1], [b, yb] = table[i];
  return ya + (yb - ya) * Math.min(1, Math.max(0, (t - a) / (b - a)));
};
/** Smooth curve through the control points (monotone x). */
const curve = (pts) => {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal');
  const s = c.getPoints(200).map((p) => [p.x, p.y]);
  return (t) => lerp(s, t);
};

// Nose car, against distance from the rear end (0) to the tip (1)
const noseTop = curve([[0, 1], [0.3, 1], [0.474, 0.99], [0.531, 0.92], [0.579, 0.855], [0.617, 0.8], [0.663, 0.735], [0.72, 0.66], [0.78, 0.58], [0.84, 0.515], [0.887, 0.49], [0.93, 0.46], [0.965, 0.41], [0.983, 0.37], [0.994, 0.32], [1, 0.27]]);
const noseWide = curve([[0, 1], [0.6, 1], [0.86, 0.985], [0.915, 0.94], [0.95, 0.85], [0.975, 0.7], [0.991, 0.45], [0.998, 0.2], [1, 0.02]]);
const noseEdge = curve([[0, 5], [0.45, 5], [0.6, 4], [0.75, 3], [0.9, 2.5], [1, 2.1]]); // squareness of the shoulders
const noseChin = curve([[0, 0], [0.9, 0], [0.96, 0.03], [0.985, 0.08], [1, 0.22]]);
// Where the pink stripe runs, and the teal/grey edge after it fades out near the nose
const noseStripe = curve([[0, 0.57], [0.45, 0.57], [0.617, 0.555], [0.73, 0.505], [0.78, 0.45], [0.815, 0.38], [0.85, 0.32], [0.9, 0.31], [1, 0.28]]);
const STRIPE_Y = SKIRT + 0.57 * H;

/** Loft cross-sections along x. section(t) gives { top, half, n, low } in mm. */
function loft(length, stations, section) {
  const pos = [], uv = [], idx = [], ring = 45;
  stations.forEach((t) => {
    const { top, half, n, low } = section(t), x = (t - 0.5) * length;
    const belt = low + (top - low) * 0.36, pts = [];
    const side = [[half * 0.9, low], [half * 0.965, low + (belt - low) * 0.35], [half, belt]];
    const up = [];
    for (let i = 1; i <= 19; i++) {
      const a = (i / 20) * (Math.PI / 2);
      up.push([half * Math.cos(a) ** (2 / n), belt + (top - belt) * Math.sin(a) ** (2 / n)]);
    }
    const right = [...side, ...up];
    pts.push(...right, [0, top], ...right.slice().reverse().map(([z, y]) => [-z, y]));
    for (const [z, y] of pts) { pos.push(x, y, z); uv.push(t, y / TEX); }
  });
  for (let i = 0; i < stations.length - 1; i++)
    for (let j = 0; j < ring - 1; j++) {
      const a = i * ring + j, b = a + ring;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Side artwork. With `glow` it draws only the lit windows, for the emissive map. */
function livery(kind, L, glow) {
  return once(`e5:${kind}:${glow}`, () => canvasTexture(Math.round(L * PX), TEX * PX, (g, w, h) => {
    const X = (mm) => mm * PX, Y = (mm) => (TEX - mm) * PX;
    const rect = (x, y, rw, rh, r, color, stroke) => {
      g.beginPath();
      g.roundRect(X(x - rw / 2), Y(y + rh / 2), rw * PX, rh * PX, r * PX);
      if (color) { g.fillStyle = color; g.fill(); }
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.6; g.stroke(); }
    };
    const nose = kind === 'nose';
    const edge = (x) => (nose ? SKIRT + noseStripe(x / L) * H : STRIPE_Y);
    g.fillStyle = glow ? '#000' : GREY;
    g.fillRect(0, 0, w, h);
    const wy = 16.9; // window centre
    if (!glow) {
      g.fillStyle = TEAL;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0);
      for (let x = L; x >= -1; x -= 0.5) g.lineTo(X(x), Y(edge(Math.max(0, x))));
      g.closePath(); g.fill();
      // Metallic flake
      for (let i = 0; i < 9000; i++) {
        const x = (i * 7919) % w, y = (i * 104729) % Math.round(Y(STRIPE_Y));
        // The roof samples only the top rows, so flakes there would smear into stripes.
        if (y / PX < 3.5 || y / PX > TEX - edge(x / PX) - 0.6) continue;
        g.fillStyle = i % 2 ? 'rgba(120,230,215,.16)' : 'rgba(0,50,45,.14)';
        g.fillRect(x, y, 2, 2);
      }
      // Pink stripe, tapering to nothing on the nose
      const end = nose ? 0.79 * L : L;
      g.fillStyle = PINK;
      g.beginPath();
      for (let x = 0; x <= end; x += 0.5) g.lineTo(X(x), Y(edge(x) + 0.5));
      for (let x = end; x >= 0; x -= 0.5) g.lineTo(X(x), Y(edge(x) - 0.5 * (nose ? Math.min(1, (end - x) / 25) : 1)));
      g.closePath(); g.fill();
      // Skirt seam and louvre panels
      const skirtEnd = nose ? L * 0.85 : L;
      g.strokeStyle = '#8e959b'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, Y(6)); g.lineTo(X(skirtEnd), Y(6)); g.stroke();
      for (let x = 5, i = 0; x < skirtEnd - 6; x += 9.2, i++) {
        rect(x + 3.6, 4.1, 7.6, 2.3, 0.2, null, '#a0a7ad');
        if (i % 3 === 1) for (let k = -3; k <= 3; k++) rect(x + 3.6 + k, 4.1, 0.35, 1.7, 0.1, '#a3aab0');
        else if (i % 3 === 0) for (let k = -1; k <= 1; k++) rect(x + 3.6, 4.1 + k * 0.65, 6.6, 0.22, 0.1, '#a3aab0');
      }
      if (!nose) { g.fillStyle = TEAL; g.fillRect(0, 0, 5, Y(6)); g.fillRect(w - 5, 0, 5, Y(6)); }
    }
    const win = (x, ww, wh, y = wy) => {
      if (glow) return rect(x, y, ww - 0.5, wh - 0.5, 0.5, '#fff');
      rect(x, y, ww + 0.4, wh + 0.4, 0.7, '#0a6a60');
      rect(x, y, ww, wh, 0.6, GLASS);
    };
    const door = (x) => {
      if (!glow) rect(x, 14.2, 5.2, 12.4, 0.8, null, 'rgba(20,50,50,.55)');
      win(x, 1.9, 3.9, 17.4);
    };
    const sign = (x) => { if (!glow) { rect(x, 20.2, 4, 1.1, 0.1, GLASS); rect(x - 1, 20.2, 1.8, 0.8, 0.1, '#2fae4e'); } };
    if (nose) {
      for (let i = 0; i < 6; i++) win(22 + i * 8, 3.5, 3.1);
      door(77); sign(63);
      if (!glow) rect(84, 14.8, 3.6, 11, 0.6, null, 'rgba(20,50,50,.55)');
      win(84, 2, 3.2, 16.9);
      if (!glow) { // wing emblem, simplified
        g.lineCap = 'round';
        g.strokeStyle = 'rgba(225,240,245,.85)'; g.lineWidth = 4;
        g.beginPath(); g.ellipse(X(9), Y(17.6), 5.4 * PX, 2.4 * PX, 0, Math.PI * 0.9, Math.PI * 1.75); g.stroke();
        g.fillStyle = 'rgba(215,235,245,.9)';
        g.beginPath(); g.moveTo(X(4), Y(16.4)); g.quadraticCurveTo(X(8), Y(18.4), X(14), Y(17)); g.quadraticCurveTo(X(9), Y(16.9), X(8.5), Y(15.6)); g.closePath(); g.fill();
      }
    } else {
      for (let i = 0; i < 16; i++) win(30.9 + i * 6.57, 3.6, 3.1);
      door(22.9); door(145); sign(31.5);
    }
  }));
}

function paint(kind, L, lit) {
  return new THREE.MeshPhysicalMaterial({
    map: livery(kind, L, false), emissiveMap: livery(kind, L, true), emissive: '#ffd9a0', emissiveIntensity: lit,
    roughness: 0.45, metalness: 0.2, clearcoat: 0.3, clearcoatRoughness: 0.2, side: THREE.DoubleSide,
  });
}

const range = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);

export function buildBody(v, train, lit, mats) {
  const g = new THREE.Group(), { length: L, width: W } = v;
  const nose = v.kind === 'nose';
  const M = paint(nose ? 'nose' : 'middle', L, lit);
  const teal = new THREE.MeshPhysicalMaterial({ color: TEAL, roughness: 0.45, metalness: 0.2, clearcoat: 0.3 });
  // Nose stations bunch up toward the tip, where the shape changes fastest
  const st = nose ? range(150).map((t) => 1 - (1 - t) ** 1.8) : range(8);
  g.add(mesh(loft(L, st, nose
    ? (t) => ({ top: SKIRT + noseTop(t) * H, half: (W / 2) * noseWide(t), n: noseEdge(t), low: SKIRT + noseChin(t) * H })
    : () => ({ top: ROOF, half: W / 2, n: 5, low: SKIRT })), M));

  // Underframe and closed ends
  const front = nose ? L * 0.36 : L * 0.49;
  g.add(box(front + L * 0.49, 1.6, W * 0.8, mats.dark, (front - L * 0.49) / 2, SKIRT + 1, 0));
  for (const s of nose ? [-1] : [-1, 1]) {
    g.add(box(0.4, H * 0.86, W * 0.86, teal, s * (L / 2 - 0.25), SKIRT + H * 0.5, 0));
    g.add(box(train.gap * 0.5, H * 0.72, W * 0.6, mats.dark, s * (L / 2 + train.gap * 0.24), SKIRT + H * 0.48, 0)); // gangway
  }

  if (nose) {
    // Cab canopy: teal fairing behind, black glass in front
    const top = curve([[0.585, 0.7], [0.617, 0.79], [0.663, 0.812], [0.7, 0.8], [0.74, 0.735], [0.78, 0.63], [0.805, 0.5]]);
    const wide = curve([[0.585, 1], [0.617, 3.4], [0.663, 4.3], [0.74, 4.3], [0.78, 3.6], [0.805, 1]]);
    const part = (a, b, mat, grow = 0) => g.add(mesh(loft(L, range(24).map((t) => a + (b - a) * t),
      (t) => ({ top: SKIRT + top(t) * H + grow, half: wide(t) + grow, n: 2.6, low: SKIRT + (noseTop(t) - 0.12) * H })), mat));
    part(0.585, 0.805, teal);
    part(0.695, 0.804, mats.glass, 0.12);
    // Lights low on the nose: white when leading, red when trailing
    for (const s of [-1, 1]) {
      const lamp = mesh(new THREE.SphereGeometry(0.75, 12, 8), v.dir > 0 ? mats.headlight : mats.taillight, { cast: false });
      lamp.scale.set(2, 0.6, 0.6);
      lamp.position.set(L * 0.452, SKIRT + 0.365 * H, s * W * 0.31);
      g.add(lamp);
    }
    g.userData.lamp = new THREE.Vector3(L * 0.49, SKIRT + 0.3 * H, 0);
  } else {
    for (const s of [-1, 1]) g.add(box(1.4, 0.2, W * 0.55, mats.yellow, s * (L / 2 - 2), ROOF - 0.02, 0));
    for (const z of [-0.26, 0.26, -0.1, 0.1]) g.add(box(L * 0.7, 0.12, 0.25, teal, L * 0.06, ROOF, z * W));
  }

  if (v.kind === 'pantograph') {
    // Noise shields either side of the pantograph, at the rear end of the car
    const x = (mm) => mm - L / 2, rise = v.height - ROOF;
    const s = new THREE.Shape([[2.3, -2.2], [14, rise], [33, rise], [43.8, -2.2]].map(([a, b]) => new THREE.Vector2(x(a), b)));
    for (const z of [-1, 1]) {
      const sh = mesh(new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false }), mats.shield);
      sh.position.set(0, ROOF, z * W * 0.455 - 0.25);
      g.add(sh);
    }
    g.add(box(38, 0.5, W * 0.42, teal, x(24), ROOF + 0.1, 0));
    const fairing = mesh(new THREE.SphereGeometry(1, 16, 10), mats.shield);
    fairing.scale.set(6, 1.2, 1.3); fairing.position.set(x(22), ROOF + 0.9, 2.4);
    g.add(fairing, box(6, 1.1, 1.6, mats.dark, x(27), ROOF + 0.8, -2.2));
    const arm = (x0, y0, x1, y1) => {
      const m = cyl(0.28, 0.28, Math.hypot(x1 - x0, y1 - y0), mats.red, 'x', (x0 + x1) / 2, (y0 + y1) / 2, 0, 8);
      m.rotation.z = Math.atan2(y1 - y0, x1 - x0);
      g.add(m);
    };
    arm(x(26), ROOF + 0.8, x(21), ROOF + 2.6);
    arm(x(21), ROOF + 2.6, x(17), ROOF + 4.2);
    g.add(box(0.7, 0.35, 8, mats.red, x(17), ROOF + 4.4, 0));
    for (const z of [-1, 1]) { const horn = box(0.6, 0.3, 1.8, mats.red, x(17), ROOF + 4.1, z * 4.7); horn.rotation.x = z * 0.4; g.add(horn); }
  }
  return g;
}
