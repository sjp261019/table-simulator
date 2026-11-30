import { innerBounds, sdRoundedRect, pose, trackSize } from './path.js';

/** Height of the rail head above the layout floor. */
export const railTop = (track) => track.railHeight;

/**
 * The train as an ordered list of vehicles, front to back. `dir` is -1 for the rear-facing nose.
 * `pivot` is how far the midpoint between the bogies sits ahead of the body centre.
 */
export function consist(train) {
  const kinds = train.formation.split(',');
  let offset = 0;
  const vehicles = kinds.map((kind, i) => {
    const length = kind === 'nose' ? train.noseLength : train.carLength;
    const v = {
      kind, length, width: train.width,
      height: kind === 'pantograph' ? train.shieldHeight : train.height,
      dir: kind === 'nose' && i > 0 ? -1 : 1,
      // Nose cars keep a middle car's rear overhang, so the extra length is all ahead of the front bogie.
      pivot: kind === 'nose' ? -(train.noseLength - train.carLength) / 2 : 0,
      offset: offset + length / 2,
    };
    offset += length + train.gap;
    return v;
  });
  return { vehicles, length: offset - train.gap };
}

/** Body ends along the direction of travel, relative to the bogie midpoint. */
const ends = (v) => [v.length / 2 - v.dir * v.pivot, -v.length / 2 - v.dir * v.pivot];

/** How far the stock reaches sideways from the track centre on the tightest curve. */
export function sweepHalfWidth(train, minRadius) {
  const half = train.bogieBase / 2, R = Math.max(minRadius, half + 1);
  const inset = R - Math.sqrt(R * R - half * half);
  return Math.max(inset + train.width / 2, ...consist(train).vehicles.flatMap((v) =>
    ends(v).map((e) => Math.hypot(R - inset + v.width / 2, e) - R)));
}

/** Numbers behind the fit check. Pure, so it is unit-tested. */
export function measureFit(config, path) {
  const { table, train, track } = config;
  const bounds = innerBounds(table);
  const { vehicles, length } = consist(train);
  let wall = Infinity;
  for (const v of vehicles) {
    for (let i = 0; i < 240; i++) {
      const p = pose(path, (i / 240) * path.length, train.bogieBase);
      for (const lx of [...ends(v), 0]) for (const lz of [v.width / 2, -v.width / 2])
        wall = Math.min(wall, -sdRoundedRect(p.x + p.dx * lx - p.dz * lz, p.z + p.dz * lx + p.dx * lz, bounds));
    }
  }
  // The roadbed has to fit too.
  for (const p of path.points) wall = Math.min(wall, -sdRoundedRect(p.x, p.z, bounds) - track.roadbed / 2);
  const tallest = Math.max(...vehicles.map((v) => v.height));
  return {
    wall,
    headroom: table.cavity - railTop(track) - tallest,
    radius: path.minRadius,
    minRadius: train.minRadius,
    trainLength: length,
    trackLength: path.length,
    straight: trackSize(config).straight,
    maxTrain: path.length - train.gap,
    // Spare height between the layout's underside and the bottom of the apron rail.
    hidden: table.top + table.apron + table.rail - table.glass - table.cavity - table.floor,
  };
}

export function fitChecks(config, path, fmt) {
  const m = measureFit(config, path);
  const row = (id, label, value, status, note) => ({ id, label, value, status, note });
  return [
    row('headroom', 'Headroom under glass', fmt(m.headroom), m.headroom < 0 ? 'bad' : m.headroom < 8 ? 'warn' : 'ok',
      m.headroom < 0 ? 'The train hits the glass. Deepen the cavity.' : m.headroom < 8 ? 'Under 8 mm to spare.' : ''),
    row('wall', 'Clearance to side wall', fmt(m.wall), m.wall < 0 ? 'bad' : m.wall < 5 ? 'warn' : 'ok',
      m.wall < 0 ? 'The train or track hits the wall. Make the table larger or the border narrower.' : m.wall < 5 ? 'Under 5 mm to spare.' : ''),
    row('radius', 'Tightest curve radius', fmt(m.radius), m.radius < m.minRadius * 0.8 ? 'bad' : m.radius < m.minRadius * 0.995 ? 'warn' : 'ok',
      m.radius < m.minRadius * 0.995 ? `Below this train’s ${fmt(m.minRadius)} minimum.` : ''),
    row('train', 'Train length', `${fmt(m.trainLength)} of ${fmt(m.trackLength)}`, m.trainLength > m.maxTrain ? 'bad' : m.trainLength > m.maxTrain * 0.8 ? 'warn' : 'ok',
      m.trainLength > m.maxTrain ? 'The train is too long for this track.' : ''),
    ...(m.straight ? [row('straight', 'Straight track per side', fmt(m.straight), 'ok', '')] : []),
    row('hidden', 'Box hidden by apron', `${fmt(m.hidden)} spare`, m.hidden < 0 ? 'bad' : 'ok',
      m.hidden < 0 ? 'The layout hangs below the rail. Reduce inside depth.' : ''),
  ];
}
