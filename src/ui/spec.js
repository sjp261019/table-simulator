const len = (path, label, min, max, extra) => ({ type: 'len', path, label, min, max, hard: max * 4, ...extra });
const num = (path, label, min, max, step, unit) => ({ type: 'num', path, label, min, max, step, unit });
const pick = (path, label, options, extra) => ({ type: 'choice', path, label, options, ...extra });
const flag = (path, label) => ({ type: 'toggle', path, label });
const tint = (path, label) => ({ type: 'color', path, label });

export const spec = {
  Table: [
    ['Outside', [
      len('table.length', 'Length', 400, 2000), len('table.width', 'Width', 400, 2000), len('table.height', 'Height', 250, 900),
      len('table.top', 'Top thickness', 12, 80),
    ]],
    ['Inside and glass', [
      len('table.cavity', 'Inside depth', 10, 400), len('table.border', 'Border width', 20, 200),
      len('table.glass', 'Glass thickness', 3, 20), tint('table.glassTint', 'Glass tint'),
      pick('table.glassQuality', 'Rendering', { real: 'Realistic', fast: 'Fast' }),
      { type: 'note', text: 'The wood border is never narrower than the legs.' },
    ]],
    ['Finish', [
      tint('table.wood', 'Stain'), len('table.woodTile', 'Grain size', 100, 2000), num('table.finish', 'Gloss', 0, 1, 0.01),
    ]],
  ],
  Scene: [
    ['Room', [
      pick('scene.light', 'Light', { day: 'Day', evening: 'Evening', night: 'Night' }),
      flag('scene.led', 'LED strip in table'), tint('scene.room', 'Room color'),
    ]],
    ['Inside the table', [
      pick('scene.ground', 'Ground', { grass: 'Grass', desert: 'Desert', snow: 'Snow', gravel: 'Gravel', felt: 'Felt', wood: 'Table wood' }),
      num('scene.trees', 'Trees', 0, 250, 1), num('scene.houses', 'Houses', 0, 30, 1), flag('scene.pond', 'Pond'),
      num('scene.seed', 'Arrangement', 1, 60, 1),
    ]],
  ],
};
