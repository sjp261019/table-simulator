// Track centre-line as a closed, evenly spaced polyline in table-plan coordinates (mm).

/** Border around the glass; never narrower than the legs, so the corner posts stay outside the box. */
export const borderWidth = (table) => Math.max(table.border, table.leg);

export function innerBounds(table) {
  const b = borderWidth(table);
  return { hx: Math.max(20, table.length / 2 - b), hz: Math.max(20, table.width / 2 - b), r: 0 };
}

/** Signed distance to a rounded rectangle; negative inside. */
export function sdRoundedRect(x, z, { hx, hz, r }) {
  const qx = Math.abs(x) - (hx - r);
  const qz = Math.abs(z) - (hz - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}

/** Two half-circles joined by straights; a circle is the same thing with no straights. */
function rawPoints(r, straight) {
  const pts = [];
  for (const [cx, from] of [[straight / 2, -Math.PI / 2], [-straight / 2, Math.PI / 2]])
    for (let i = 0; i <= 4000; i++) {
      const t = from + (i / 4000) * Math.PI;
      pts.push([cx + r * Math.cos(t), r * Math.sin(t)]);
    }
  return pts;
}

/** Curve radius, and the longest straight per side that the set's pieces make and the table's longer side holds. */
export function trackSize({ track, table }) {
  if (track.shape === 'circle') return { r: track.radius, straight: 0 };
  const { hx, hz } = innerBounds(table);
  const room = 2 * (Math.max(hx, hz) - track.endGap - track.radius);
  const units = Math.floor(Math.min(room, track.straightMax) / track.straightUnit + 1e-9);
  return { r: track.radius, straight: Math.max(1, units) * track.straightUnit };
}

export function buildPath(config) {
  const { r, straight } = trackSize(config);
  // The straights follow the table's longer side. Turning (not mirroring) keeps the train's direction.
  const turn = config.table.width > config.table.length;
  const raw = rawPoints(r, straight).map(([x, z]) => (turn ? [-z, x] : [x, z]));

  const cum = [0];
  for (let i = 1; i <= raw.length; i++) {
    const p = raw[i - 1], q = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  const length = cum[raw.length];
  const N = 1200;
  const points = [];
  for (let i = 0, j = 0; i < N; i++) {
    const s = (i / N) * length;
    while (cum[j + 1] < s) j++;
    const f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    const p = raw[j], q = raw[(j + 1) % raw.length];
    points.push({ x: p[0] + (q[0] - p[0]) * f, z: p[1] + (q[1] - p[1]) * f });
  }

  const at = (s) => {
    const k = ((((s / length) % 1) + 1) % 1) * N;
    const i = Math.floor(k) % N;
    const f = k - Math.floor(k);
    const p = points[i], q = points[(i + 1) % N];
    return { x: p.x + (q.x - p.x) * f, z: p.z + (q.z - p.z) * f };
  };
  const tangent = (s) => {
    const p = at(s - length / N), q = at(s + length / N);
    const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    return { x: (q.x - p.x) / l, z: (q.z - p.z) / l };
  };

  // Three-point curvature over a wider stencil, so resampling noise does not read as a kink.
  let minRadius = Infinity;
  const w = 8;
  for (let i = 0; i < N; i++) {
    const p = points[(i - w + N) % N], q = points[i], r = points[(i + w) % N];
    const A = Math.hypot(q.x - p.x, q.z - p.z), B = Math.hypot(r.x - q.x, r.z - q.z), C = Math.hypot(r.x - p.x, r.z - p.z);
    const area2 = Math.abs((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x));
    if (area2 > 1e-6) minRadius = Math.min(minRadius, (A * B * C) / (2 * area2));
  }
  return { points, length, at, tangent, minRadius };
}

/** Where a vehicle sits when its two bogies ride the curve. */
export function pose(path, s, bogieBase) {
  const f = path.at(s + bogieBase / 2), r = path.at(s - bogieBase / 2);
  const dx = f.x - r.x, dz = f.z - r.z;
  const l = Math.hypot(dx, dz) || 1;
  return { x: (f.x + r.x) / 2, z: (f.z + r.z) / 2, dx: dx / l, dz: dz / l };
}
