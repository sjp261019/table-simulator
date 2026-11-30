// Every length is in millimetres. The UI converts to cm / inches for display only.
// To make real measurements the starting point for everyone, edit DEFAULTS.

export const DEFAULTS = {
  units: 'in',
  // CO2786 coffee table, white oak in OCS-228 Rich Tobacco. Length, width, height and top
  // thickness are from the spec sheet; the rest is measured from the product photo.
  table: {
    length: 914.4, width: 914.4, height: 457.2, top: 31.75,
    leg: 50.8, apron: 131, rail: 47, slats: 25, slatFill: 0.69,
    shelf: 31.75, shelfHeight: 43,
    border: 50.8, cavity: 114.3, floor: 12,
    glass: 9.5, glassTint: '#e6f3ee', glassQuality: 'real',
    wood: '#735235', woodTile: 500, finish: 0.35,
  },
  // Track in KATO's M1-type starter set: eight R315-45 curves and straights of 4 x 248, 2 x 124 (one a
  // rerailer) and 2 x 62 mm (one the feeder). Those make two equal sides of any multiple of 62 up to 682,
  // feeder included. endGap is kept between the track's middle and the wall at the ends of the semi-oval.
  // The rail height above the layout is approximate.
  track: { shape: 'oval', radius: 315, straightUnit: 62, straightMax: 682, endGap: 24, roadbed: 25, railHeight: 7, railColor: '#c9c4b6', sleeperColor: '#4b4641' },
  // KATO E5 Shinkansen "Hayabusa": basic set (two noses, pantograph car) plus add-on set A 10-1970
  // (three middle cars). Body sizes are the full-size train at 1:160; R315 is KATO's stated minimum.
  // Wheels, bogies, coupling gap and shield height are estimated from photos and typical stock.
  train: {
    ratio: 160, gauge: 9, minRadius: 315, gap: 5,
    formation: 'nose,middle,middle,pantograph,middle,nose',
    noseLength: 165.6, carLength: 156.25, width: 20.9, height: 22.8, shieldHeight: 28.1,
    bogieBase: 109.4, wheelbase: 15.6, wheel: 5.4,
  },
  scene: {
    light: 'day', sunAngle: 0, brightness: 1, room: '#cfd3cf', floor: 'plain', rug: false, rugColor: '#7d8a84',
    led: true, ledColor: '#ffdfae', ledPower: 1,
    ground: 'grass', hills: 0, pond: true, falling: 'none',
    trees: 60, treeType: 'mixed', foliage: 'auto', treeSize: 1,
    houses: 6, buildings: 'village',
    station: true, catenary: false, people: 0, lamps: 0, seed: 7,
  },
  run: { playing: true, speed: 220, lift: 0 },
  view: { dims: false },
};

/**
 * Keys a user can change in the limited sections. The train is fixed apart from the track shape,
 * and so is the table's base (legs, slats, rail and shelf). Sections not listed are fully editable.
 */
const EDITABLE = {
  table: ['length', 'width', 'height', 'top', 'border', 'cavity', 'glass', 'glassTint', 'glassQuality', 'wood', 'woodTile', 'finish'],
  train: [],
  track: ['shape'],
  run: ['playing', 'lift'],
};
export const editable = (section, key) => !EDITABLE[section] || EDITABLE[section].includes(key);

/** Merge saved data over defaults, keeping only known keys with the right type. */
export function mergeConfig(saved) {
  const out = structuredClone(DEFAULTS);
  if (!saved || typeof saved !== 'object') return out;
  if (['mm', 'cm', 'in'].includes(saved.units)) out.units = saved.units;
  for (const section of Object.keys(out)) {
    if (section === 'units' || typeof saved[section] !== 'object' || !saved[section]) continue;
    for (const key of Object.keys(out[section])) {
      if (!editable(section, key)) continue;
      const v = saved[section][key];
      if (typeof v !== typeof out[section][key]) continue;
      if (typeof v === 'number' && !Number.isFinite(v)) continue;
      out[section][key] = v;
    }
  }
  if (!['oval', 'circle'].includes(out.track.shape)) out.track.shape = DEFAULTS.track.shape;
  return out;
}

const MM_PER = { mm: 1, cm: 10, in: 25.4 };
const DIGITS = { mm: 1, cm: 2, in: 3 };
export const toUnit = (mm, unit) => Number((mm / MM_PER[unit]).toFixed(DIGITS[unit]));
export const fromUnit = (v, unit) => v * MM_PER[unit];
export const formatLength = (mm, unit) =>
  `${Number((mm / MM_PER[unit]).toFixed(unit === 'mm' ? 0 : 1))} ${unit}`;
