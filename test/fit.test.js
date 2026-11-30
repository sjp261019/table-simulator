import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, mergeConfig, toUnit, fromUnit } from '../src/config.js';
import { buildPath, sdRoundedRect, innerBounds, trackSize } from '../src/path.js';
import { lapKeyframes } from '../src/arMotion.js';
import { measureFit, fitChecks, consist } from '../src/fit.js';

const make = (edit = () => {}) => { const c = structuredClone(DEFAULTS); edit(c); return c; };
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('oval and circle match their analytic lengths and radii', () => {
  const o = buildPath(make());
  near(o.length, 2 * Math.PI * 315 + 2 * 124, 2);
  near(o.minRadius, 315, 2);
  const c = buildPath(make((c) => { c.track.shape = 'circle'; }));
  near(c.length, 2 * Math.PI * 315, 2);
  near(c.minRadius, 315, 2);
});

test('both track shapes pass every check in the default table', () => {
  for (const shape of ['oval', 'circle']) {
    const c = make((c) => { c.track.shape = shape; });
    for (const r of fitChecks(c, buildPath(c), String)) assert.equal(r.status, 'ok', `${shape} ${r.id}`);
  }
});

test('the semi-oval uses as much of the set’s straight track as the long side holds', () => {
  const at = (long, short = 800) => make((c) => { c.table.length = long; c.table.width = short; });
  let last = 0;
  for (let long = 850; long <= 2400; long += 10) {
    const c = at(long), { straight } = trackSize(c);
    assert.ok(straight % 62 === 0 && straight >= last && straight <= 682);
    assert.ok(measureFit(c, buildPath(c)).wall >= 5, `clear at ${long}`);
    last = straight;
  }
  assert.equal(last, 682); // never more than the set contains
  assert.equal(trackSize(make()).straight, 124);
  assert.equal(trackSize(at(800, 1200)).straight, trackSize(at(1200, 800)).straight);
  near(2 * 315 + 682 + 25, 1337, 1e-9); // KATO's published length for the full oval
});

test('border never gets narrower than the legs', () => {
  near(innerBounds(make((c) => { c.table.border = 5; }).table).hx, 457.2 - 50.8, 1e-9);
});

test('the layout is hidden behind the apron by default, and flagged when too deep', () => {
  const c = make();
  assert.ok(measureFit(c, buildPath(c)).hidden > 0);
  c.table.cavity = 260;
  assert.ok(measureFit(c, buildPath(c)).hidden < 0);
});

test('points are evenly spaced for every shape', () => {
  for (const shape of ['oval', 'circle']) {
    const p = buildPath(make((c) => { c.track.shape = shape; }));
    const step = p.length / p.points.length;
    p.points.forEach((a, i) => {
      const b = p.points[(i + 1) % p.points.length];
      near(Math.hypot(a.x - b.x, a.z - b.z), step, step * 0.02);
    });
  }
});

test('signed distance', () => {
  const b = { hx: 100, hz: 50, r: 0 };
  assert.equal(sdRoundedRect(0, 0, b), -50);
  assert.equal(sdRoundedRect(110, 0, b), 10);
});

test('headroom is cavity minus rail minus train', () => {
  const c = make();
  near(measureFit(c, buildPath(c)).headroom, 114.3 - 7 - 28.1, 1e-9);
});

test('wall clearance on a circle matches the nose overhang geometry', () => {
  const c = make((c) => { c.track.shape = 'circle'; });
  const half = 54.7, inset = 315 - Math.sqrt(315 ** 2 - half ** 2), front = 82.8 + 4.675;
  near(measureFit(c, buildPath(c)).wall, 406.4 - Math.hypot(315 - inset + 10.45, front), 0.8);
});

test('longer cars swing closer to the wall', () => {
  const a = make(), b = make((c) => { c.train.carLength = 260; });
  assert.ok(measureFit(b, buildPath(b)).wall < measureFit(a, buildPath(a)).wall);
});

test('checks flag impossible setups', () => {
  const c = make((c) => { c.table.cavity = 20; c.table.length = c.table.width = 770; c.train.formation = Array(20).fill('middle').join(); });
  const r = Object.fromEntries(fitChecks(c, buildPath(c), String).map((x) => [x.id, x.status]));
  assert.equal(r.headroom, 'bad');
  assert.equal(r.wall, 'bad');
  assert.equal(r.train, 'bad');
});

test('six-car train: two noses facing outward, gaps between cars only', () => {
  const { vehicles, length } = consist(DEFAULTS.train);
  near(length, 2 * 165.6 + 4 * 156.25 + 5 * 5, 1e-9);
  assert.deepEqual(vehicles.map((v) => v.dir), [1, 1, 1, 1, 1, -1]);
});

test('merge drops junk and keeps real values', () => {
  const c = mergeConfig({ units: 'in', table: { cavity: 90, glass: 'x', nope: 1 }, track: { shape: 'figure8' }, train: { scale: 'ZZ', gauge: NaN } });
  assert.equal(c.table.cavity, 90);
  assert.equal(c.table.glass, DEFAULTS.table.glass);
  assert.equal(c.table.nope, undefined);
  assert.equal(c.track.shape, 'oval');
});

test('units round-trip', () => near(fromUnit(toUnit(1219.2, 'in'), 'in'), 1219.2, 0.02));

test('saved data can change the track shape but nothing else about the train', () => {
  const c = mergeConfig({ train: { formation: 'nose' }, track: { shape: 'circle', straight: 9 }, run: { speed: 1, playing: false } });
  assert.deepEqual(c.train, DEFAULTS.train);
  assert.deepEqual(c.track, { ...DEFAULTS.track, shape: 'circle' });
  assert.deepEqual(c.run, { ...DEFAULTS.run, playing: false });
});

test('saved data can change the table size but not its base', () => {
  const size = { length: 1000, width: 900, height: 500, top: 40 };
  const c = mergeConfig({ table: { leg: 90, apron: 10, rail: 10, slats: 5, slatFill: 0.3, shelfHeight: 0, shelf: 0, ...size } });
  assert.deepEqual(c.table, { ...DEFAULTS.table, ...size });
});

test('the smallest selectable table fits the circle, and a short one flags the semi-oval', () => {
  const small = (shape) => make((c) => { c.track.shape = shape; c.table.length = c.table.width = 770; });
  assert.ok(measureFit(small('circle'), buildPath(small('circle'))).wall >= 0);
  assert.ok(measureFit(small('oval'), buildPath(small('oval'))).wall < 0);
});

test('the AR lap closes on itself, turns smoothly and keeps real speed', () => {
  for (const shape of ['oval', 'circle']) {
    const c = make((c) => { c.track.shape = shape; }), p = buildPath(c);
    const lap = lapKeyframes(c, p, 123, 7);
    near(lap.duration, p.length / c.run.speed, 1e-9);
    assert.equal(lap.cars.length, 6);
    for (const { positions, quaternions } of lap.cars) {
      const n = positions.length;
      near(Math.hypot(positions[0] - positions[n - 3], positions[2] - positions[n - 1]), 0, 1e-6);
      for (let i = 4; i < quaternions.length; i += 4)
        assert.ok(quaternions[i + 1] * quaternions[i - 3] + quaternions[i + 3] * quaternions[i - 1] > 0.99);
    }
  }
});

test('the semi-oval runs along the longer side of the table', () => {
  const span = (length, width) => {
    const c = make((c) => { Object.assign(c.table, { length, width }); }), p = buildPath(c);
    const size = (k) => Math.max(...p.points.map((q) => q[k])) - Math.min(...p.points.map((q) => q[k]));
    return { x: size('x'), z: size('z'), wall: measureFit(c, p).wall, p };
  };
  const long = 2 * 315 + 372, short = 2 * 315;
  const wide = span(1200, 800), deep = span(800, 1200), square = span(914.4, 914.4);
  near(wide.x, long, 1); near(wide.z, short, 1);
  near(square.x, 2 * 315 + 124, 1);
  near(deep.z, long, 1); near(deep.x, short, 1);
  near(wide.wall, deep.wall, 0.5);
  // Same way round in both
  const area = (p) => p.points.reduce((a, q, i) => { const n = p.points[(i + 1) % p.points.length]; return a + q.x * n.z - n.x * q.z; }, 0);
  assert.ok(area(wide.p) * area(deep.p) > 0);
});
