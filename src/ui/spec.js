const len = (path, label, min, max, extra) => ({ type: 'len', path, label, min, max, hard: max * 4, ...extra });
const num = (path, label, min, max, step, unit) => ({ type: 'num', path, label, min, max, step, unit });
const pick = (path, label, options, extra) => ({ type: 'choice', path, label, options, ...extra });
const flag = (path, label) => ({ type: 'toggle', path, label });
const tint = (path, label) => ({ type: 'color', path, label });

export const spec = {
  Table: [
    // 770 mm is the smallest side the fixed train's circle fits in.
    ['Outside', [
      len('table.length', 'Length', 770, 2400), len('table.width', 'Width', 770, 2400), len('table.height', 'Height', 340, 1100),
      len('table.top', 'Top thickness', 12, 80),
      { type: 'note', text: 'The semi-oval follows the longer side and uses as much of the set’s straight track as fits. That side must be about 33 in (84 cm) or more.' },
    ]],
    ['Inside and glass', [
      len('table.cavity', 'Inside depth', 10, 400), len('table.border', 'Border width', 50.8, 120),
      len('table.glass', 'Glass thickness', 3, 20), tint('table.glassTint', 'Glass tint'),
      pick('table.glassQuality', 'Rendering', { real: 'Realistic', fast: 'Fast' }),
    ]],
    ['Finish', [
      tint('table.wood', 'Stain'), len('table.woodTile', 'Grain size', 100, 2000), num('table.finish', 'Gloss', 0, 1, 0.01),
    ]],
  ],
  Scene: [
    ['Light', [
      pick('scene.light', 'Time', { day: 'Day', morning: 'Morning', overcast: 'Overcast', evening: 'Evening', night: 'Night' }),
      num('scene.sunAngle', 'Sun direction', 0, 360, 5, '°'), num('scene.brightness', 'Brightness', 0.4, 2, 0.05),
      flag('scene.led', 'LED strip in table'),
      { ...tint('scene.ledColor', 'LED color'), when: (c) => c.scene.led },
      { ...num('scene.ledPower', 'LED brightness', 0, 3, 0.05), when: (c) => c.scene.led },
    ]],
    ['Room', [
      tint('scene.room', 'Room color'),
      pick('scene.floor', 'Floor', { plain: 'Plain', planks: 'Wood planks', concrete: 'Concrete', carpet: 'Carpet' }),
      flag('scene.rug', 'Rug'), { ...tint('scene.rugColor', 'Rug color'), when: (c) => c.scene.rug },
    ]],
    ['Landscape', [
      pick('scene.ground', 'Ground', { grass: 'Grass', moss: 'Moss', autumn: 'Autumn', desert: 'Desert', sand: 'Sand', snow: 'Snow', gravel: 'Gravel', felt: 'Felt', wood: 'Table wood' }),
      num('scene.hills', 'Hills', 0, 8, 1), flag('scene.pond', 'Pond'),
      pick('scene.falling', 'Falling', { none: 'Nothing', snow: 'Snow', petals: 'Cherry petals', leaves: 'Leaves' }),
      num('scene.seed', 'Arrangement', 1, 60, 1),
    ]],
    ['Trees', [
      num('scene.trees', 'Number', 0, 250, 1),
      pick('scene.treeType', 'Type', { mixed: 'Mixed', broadleaf: 'Broadleaf', conifer: 'Conifer' }),
      pick('scene.foliage', 'Foliage', { auto: 'Match ground', green: 'Green', blossom: 'Cherry blossom', autumn: 'Autumn', snow: 'Snowy' }),
      num('scene.treeSize', 'Size', 0.5, 1.8, 0.05),
    ]],
    ['Buildings', [
      num('scene.houses', 'Number', 0, 30, 1), pick('scene.buildings', 'Style', { village: 'Village', city: 'City' }),
      flag('scene.station', 'Station platform'),
    ]],
    ['Details', [
      flag('scene.catenary', 'Overhead wires'), num('scene.people', 'People', 0, 60, 1), num('scene.lamps', 'Street lamps', 0, 24, 1),
    ]],
  ],
};
