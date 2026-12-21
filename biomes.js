// Portable definitions for the terrain renderer. Attribute names are shared with Studio.
const materials = [
  // Meadow, woodland and wetlands
  ['meadow', 'Wildflower meadow', '89a64c', 'ffd14e'],
  ['clover', 'Clover', '54834e', 'f8eed7'],
  ['moorland', 'Heather moor', '7d7854', 'ca9ccd'],
  ['orchard-grass', 'Orchard turf', '729758', 'ee835e'],
  ['leaf-litter', 'Fallen leaves', '975f3f', 'f0aa49'],
  ['pine-floor', 'Pine needles', '66663d', 'bf8a54'],
  ['tundra', 'Alpine tundra', '819589', 'c0d4d6'],
  ['reeds-bed', 'Reed bed', '627f58', 'd9c57a'],
  // Exposed earth, mineral and frost
  ['rippled-sand', 'Windblown dunes', 'dcaf71', 'ffdf98'],
  ['cracked-mud', 'Cracked mud', 'a58060', '5c3b26'],
  ['salt-flat', 'Salt crust', 'd4cabc', 'fffde7'],
  ['scree', 'Loose scree', '827b74', 'c1b6a6'],
  ['striated-stone', 'Banded sandstone', 'b97049', 'ffce8a'],
  ['ore-veins', 'Copper seam', '60585a', 'f6a569'],
  ['glacier', 'Glacier', '85bdcc', 'e2ffff'],
  ['rough-cobbles', 'River cobbles', '888078', 'c2bba9'],
  // Fitted floors
  ['honeycomb', 'Hexagonal tiles', 'a1875c', 'f3d38d'],
  ['checkers', 'Chequered tiles', 'eadcbc', '584450'],
  ['parquet', 'Parquet', 'a26e49', 'db9d5d'],
  ['rush-mat', 'Woven rushes', 'c29552', 'efd6a0'],
  ['mosaic', 'Star mosaic', '407c87', 'ffdc93'],
  ['carved-marble', 'Inlaid marble', 'e9e3cf', 'ac8136'],
  ['velvet', 'Embroidered carpet', '943149', 'e29858'],
  ['starfield', 'Astral glass', '302a56', 'a493ff'],
  // Ruins, laboratories and seabed
  ['circuit', 'Aether conduits', '364059', '72f7d9'],
  ['arcane-inlay', 'Arcane seals', '513a63', 'ffca69'],
  ['dragon-scales', 'Dragon scales', '90372d', 'df9844'],
  ['bone-floor', 'Fossil bed', '857664', 'e3d2ac'],
  ['rust-plate', 'Weathered iron', '694a41', 'cf783e'],
  ['grate-floor', 'Steel grate', '626d72', '242629'],
  ['coral-shelf', 'Coral shelf', 'cc806b', 'ffe0ab'],
  ['seashells', 'Shell beach', 'd8b889', 'fff6da'],
]
// Stable IDs for shader selection. Names, colours and motion remain editable data.
export const materialIndex = new Map(materials.map(([id], index) => [id, index + 16]))
const collections = ['Wild ground', 'Minerals', 'Fine floors', 'Relics']
const finishes = [
  ['', '', '', ''],
  ['Spring', 'Pale', 'Ivory', 'Sunlit'],
  ['Autumn', 'Ochre', 'Gilded', 'Ancient'],
  ['Frosted', 'Glacial', 'Pearl', 'Mist'],
  ['Dusky', 'Iron', 'Obsidian', 'Twilight'],
  ['Fey', 'Amethyst', 'Rose', 'Otherworldly'],
]
const fluids = [
  ['deep-sea', 'Deep ocean', 'water', '144b73', 0.94, 1.4],
  ['clear-stream', 'Clear stream', 'water', '5ebdb7', 0.57, 1.3],
  ['reef-water', 'Tropical shallows', 'water', '19b3b8', 0.66, 0.55],
  ['bog-water', 'Stagnant bog', 'water', '576b3c', 0.9, 0],
  ['moon-pool', 'Moonlit pool', 'water', '727aba', 0.73, 0.12],
  ['gold-magma', 'Molten gold', 'lava', 'ffb929', 0.96, 0.35],
  ['black-lava', 'Obsidian flow', 'lava', 'a72b12', 1, 0.23],
  ['brine', 'Pink brine', 'water', 'd28796', 0.86, 0.12],
  ['witch-brew', 'Witch’s brew', 'acid', 'ae54c9', 0.87, 0.33],
  ['ghost-river', 'Ghost river', 'water', '79c7ed', 0.58, 0.7],
  ['tannin', 'Tea creek', 'water', '965431', 0.75, 0.62],
  ['aether', 'Liquid aether', 'acid', '53f7ca', 0.71, 0.9],
  ['sulphur', 'Sulphur spring', 'acid', 'e6ce4d', 0.85, 0.39],
  ['spill', 'Caustic spill', 'acid', '60bd3a', 0.96, 0.5],
  ['molten-steel', 'Molten steel', 'lava', 'ffefb8', 0.98, 0.4],
  ['glacial-river', 'Snowmelt', 'water', '74bed6', 0.68, 1.65],
]
// Tint, radius, height, opacity, density and animation rate.
const effects = [
  ['fireflies', 'Fireflies', 'cdf87b', 1.6, 1.3, 0.94, 0.72, 0.7],
  ['aurora', 'Aurora curtain', '60edb4', 2, 3.1, 0.64, 0.82, 0.5],
  ['mist-column', 'Steam vent', 'ddd8ce', 0.62, 2.6, 0.69, 0.85, 0.7],
  ['leaf-fall', 'Autumn leaves', 'ee9446', 1.75, 2.7, 1, 0.61, 0.59],
  ['petals', 'Cherry blossom', 'ffcadc', 1.55, 2.6, 0.95, 0.68, 0.55],
  ['sandstorm', 'Sandstorm', 'd29c65', 2, 1.8, 0.8, 0.95, 1.3],
  ['frost-spray', 'Diamond dust', 'a7e7ff', 1.15, 1.35, 0.84, 0.78, 0.93],
  ['spores', 'Drifting spores', 'cc9cdd', 1.5, 1.5, 0.69, 0.64, 0.5],
  ['ghost-wisps', 'Will-o’-the-wisps', '64edff', 1.22, 1.44, 0.92, 0.62, 0.55],
  ['vortex', 'Arcane vortex', 'b395ff', 1.5, 1.92, 0.88, 0.85, 0.67],
  ['ashfall', 'Falling ash', 'cbbeae', 1.9, 2.2, 0.86, 0.68, 0.57],
  ['blizzard', 'Blizzard', 'f4fbff', 1.8, 3, 0.91, 1, 1.35],
  ['geyser', 'Geyser', 'b2fbff', 0.91, 3.4, 0.79, 0.86, 1.35],
  ['fountain', 'Fountain spray', '9edfff', 0.99, 1.8, 0.83, 1, 0.87],
  ['tornado', 'Dust devil', 'b59a78', 1.1, 3, 0.84, 1, 0.81],
  ['ward-circle', 'Protective ward', '77e7ff', 1.35, 0.87, 0.97, 0.86, 0.72],
  ['portal-stars', 'Star gate', 'fcbb68', 1, 2.12, 0.96, 0.9, 0.82],
  ['swarming-bats', 'Bat swarm', '4e3341', 1.81, 2.45, 0.98, 0.43, 0.89],
  ['sunbeam', 'Sun shaft', 'ffe8ae', 0.7, 3.3, 0.6, 0.76, 0.37],
  ['cinders', 'Flying cinders', 'ffa758', 0.81, 1.72, 0.97, 0.7, 0.83],
  ['spray', 'Ocean spray', 'e4fdff', 1.24, 1.1, 0.93, 0.97, 1.2],
  ['healing-aura', 'Healing light', '81ffa3', 0.97, 1.35, 0.91, 0.83, 0.76],
  ['shockwave', 'Expanding rings', 'ff9a68', 1.6, 0.6, 0.97, 0.94, 0.68],
  ['poison-cloud', 'Poison cloud', 'bcdc5c', 1.46, 1.2, 0.84, 0.92, 0.69],
]
export const effectTypes = new Map(effects.map(([id], index) => [id, index + 10]))
const element = (id) =>
  ['geyser', 'fountain', 'mist-column', 'spray'].includes(id)
    ? 'Waterworks'
    : [
          'ghost-wisps',
          'vortex',
          'ward-circle',
          'portal-stars',
          'healing-aura',
          'shockwave',
          'poison-cloud',
          'cinders',
        ].includes(id)
      ? 'Arcana'
      : ['fireflies', 'spores', 'leaf-fall', 'petals', 'swarming-bats'].includes(id)
        ? 'Wildlife'
        : 'Atmosphere'

function colour(hex, v) {
  const tints = [
    [1, 1, 1],
    [1.08, 1.17, 0.95],
    [1.23, 0.89, 0.65],
    [0.84, 1.09, 1.22],
    [0.64, 0.64, 0.79],
    [1.12, 0.79, 1.29],
  ]
  const add = [0, 10, 7, 22, -4, 6][v]
  return (
    '#' +
    hex
      .match(/../g)
      .map((c, i) =>
        Math.round(Math.max(0, Math.min(255, parseInt(c, 16) * tints[v][i] + add)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
export function registerTerrainExtras(add) {
  for (const [n, [id, name, hue, accent]] of materials.entries()) {
    const group = n >> 3
    for (let v = 0; v < finishes.length; v++) {
      const prefix = finishes[v][group]
      add('terrain', id + (v ? '-' + v : ''), prefix ? prefix + ' ' + name.toLowerCase() : name, id, colour(hue, v), {
        family: collections[group],
        variant: v,
        liquid: false,
        accent: colour(accent, v),
        roughness: [0.79, 0.94, 0.58, 0.85][group] - 0.03 * v,
      })
    }
  }
  for (const [id, name, shape, hue, opacity, speed] of fluids) {
    add('terrain', id, name, shape, '#' + hue, {
      family: 'Liquids',
      liquid: true,
      roughness: 0.16,
      opacity,
      speed,
      flow: 0,
      accent: colour(hue, 3),
    })
  }
  for (const [id, name, hue, radius, height, opacity, density, speed] of effects) {
    add('effect', id, name, id, '#' + hue, {
      family: element(id),
      radius,
      height,
      opacity,
      density,
      speed,
      flow: 0,
    })
  }
}
