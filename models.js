// TableVeil • shared low-poly miniature foundry. All shapes generated locally.
// X right, Y up, Z towards viewer. Root origin sits on the supporting surface.
import * as T from './vendor/three.js'
import { registerFauna, motionPoses, drawFauna, swimming, flying } from './fauna.js'
import { miniatureMesh } from './miniatures.js'
import { expandCatalogue, drawExpansion } from './expansion.js'
import { registerTerrainExtras } from './biomes.js'
export const choices = {
  body: ['slim', 'regular', 'broad', 'stout'],
  face: ['calm', 'smiling', 'stern', 'scarred', 'bearded'],
  head: ['hair', 'hood', 'helm', 'horns', 'hat', 'crown', 'bald'],
  arms: ['sleeves', 'bare', 'bracers', 'plate'],
  legs: ['boots', 'bare', 'greaves', 'robe'],
  pose: ['stand', 'sit', 'kneel', 'prone', 'attack', 'guard', 'cast', 'wave', 'run', ...motionPoses],
  primitive: ['box', 'sphere', 'cylinder', 'cone', 'torus', 'crystal', 'plane', 'octahedron'],
}
export const catalogue = []
const clamp = (n, a, b, f = a) => (Number.isFinite(+n) ? Math.max(a, Math.min(b, +n)) : f)
const hex = (c) => (typeof c === 'string' && /^#[a-f\d]{6}$/i.test(c) ? c : '#b49573')
const tint = (c, f) => '#' + new T.Color(hex(c)).multiplyScalar(Math.max(0.01, f)).getHexString()
const title = (s) => s.replace(/-/g, ' ').replace(/\b[a-z]/g, (s) => s.toUpperCase())
const add = (kind, id, name, shape, color, extra = {}) =>
  catalogue.push({ id, name, kind, shape, color, rev: 1, ...extra })
const woods = [
  '#9b6944',
  '#a67848',
  '#74513e',
  '#b57743',
  '#98805d',
  '#784537',
  '#9b836e',
  '#cc9564',
  '#78594b',
  '#775537',
]
const leaves = [
  '#4e8646',
  '#6f923e',
  '#467550',
  '#aac04c',
  '#a85436',
  '#659f68',
  '#ba8d3e',
  '#527c39',
  '#788f50',
  '#659057',
]
const cloth = [
  '#2e7975',
  '#b85339',
  '#bd8b35',
  '#415d81',
  '#798e49',
  '#8e4e61',
  '#d4ba8e',
  '#434350',
  '#a24e3d',
  '#8b6768',
]
const rockColors = [
  '#817f76',
  '#827a6a',
  '#91958d',
  '#7c858b',
  '#9d8471',
  '#8e745f',
  '#655951',
  '#716d75',
  '#948d8d',
  '#626269',
]
const metals = [
  '#697c85',
  '#97865c',
  '#767677',
  '#ad7b5b',
  '#68726d',
  '#4a5159',
  '#96744c',
  '#938e87',
  '#8a6c56',
  '#776984',
]
const jewel = [
  '#e1a842',
  '#66dcc4',
  '#b594ec',
  '#82beff',
  '#f17370',
  '#c5ed8e',
  '#f0bb73',
  '#b8eeff',
  '#ec87ad',
  '#8eb1b9',
]
const sets = [
  [
    'Wilds',
    'tree pine oak birch cedar palm willow mushroom bush hedge log stump cactus reed flower fern bamboo fruit-tree spruce sapling',
    leaves,
  ],
  ['Geology', 'rock boulder crystal spire arch cairn ore stalagmite geode rubble', rockColors],
  [
    'Furnishings',
    'table chair stool bench bed wardrobe cupboard bookshelf chest desk throne cot rug screen shelf dresser tub lectern mirror couch',
    woods,
  ],
  [
    'Market',
    'crate barrel cask sack basket bottle jug pot forge anvil cart wagon stall rack sign well trough planter wheel hay',
    woods,
  ],
  [
    'Buildings',
    'house cottage tower windmill mill tent canopy bridge stairs fence gate pillar monument steps ladder dock boat ship raft sail',
    woods,
  ],
  ['Adventure', 'trap spikes tomb grave altar shrine portal cage camp banner', rockColors],
]
const qualifiers = ['', 'Highland', 'Riverside', 'Coastal', 'Old', 'Woodland', 'Autumn', 'Lowland', 'Garden', 'Wild']
const made = ['', 'Tall', 'Wide', 'Grand', 'Low', 'Heavy', 'Fine', 'Compact', 'Noble', 'Ornate']
for (const [family, group, palette] of sets)
  for (const shape of group.split(' '))
    for (let v = 0; v < 10; v++) {
      const natural = family === 'Wilds' || family === 'Geology'
      const color = (
        ['log', 'stump'].includes(shape)
          ? woods
          : ['tent', 'canopy', 'rug', 'sail', 'banner', 'screen'].includes(shape)
            ? cloth
            : ['crystal', 'geode', 'ore', 'portal'].includes(shape)
              ? jewel
              : palette
      )[v]
      add(
        'prop',
        shape + (v ? '-' + v : ''),
        ((natural ? qualifiers : made)[v] + ' ' + title(shape)).trim(),
        shape,
        color,
        { family, variant: v, accent: (natural ? leaves : cloth)[(v + 3) % 10] },
      )
    }
const terrains = {
  grass: '#799557',
  dirt: '#98714f',
  stone: '#8f9288',
  sand: '#d7ba81',
  wood: '#a37142',
  snow: '#e0edf1',
  water: '#378e99',
  lava: '#ea632b',
  acid: '#99c637',
  moss: '#607840',
  peat: '#5a4836',
  paving: '#a39a86',
  marble: '#c1bcae',
  slate: '#596978',
  brick: '#a35f46',
  gravel: '#908271',
  ice: '#8bced8',
  mud: '#72543f',
  granite: '#857f79',
  basalt: '#4d4652',
  limestone: '#c3af86',
  shale: '#666461',
  clay: '#ba7d52',
  straw: '#c9a554',
  tiles: '#99614d',
  planks: '#956040',
  metal: '#7d8d94',
  ash: '#676568',
  coral: '#d67861',
  runes: '#635183',
}
for (const [shape, c] of Object.entries(terrains))
  for (let v = 0; v < 10; v++) {
    const prefix = ['', 'Pale', 'Deep', 'Faded', 'Dark', 'Bright', 'Muted', 'Sunlit', 'Shaded', 'Weathered'][v],
      liquid = ['water', 'acid', 'lava'].includes(shape)
    add(
      'terrain',
      shape + (v ? '-' + v : ''),
      (prefix + ' ' + title(shape)).trim(),
      shape,
      tint(c, [1, 1.42, 0.61, 1.18, 0.43, 1.75, 0.86, 1.3, 0.72, 0.95][v]),
      {
        variant: v,
        liquid,
        roughness: liquid ? 0.12 : 0.55 + 0.045 * v,
        family: liquid ? 'Liquid' : 'Ground',
        accent: tint(c, 1.3 + 0.08 * v),
      },
    )
  }
const lights = [
  'torch',
  'lamp',
  'brazier',
  'candle',
  'chandelier',
  'beacon',
  'sconce',
  'firepit',
  'streetlight',
  'lantern',
  'globe',
  'obelisk',
]
for (const [j, shape] of lights.entries())
  for (let v = 0; v < 20; v++) {
    add(
      'light',
      shape + (v ? '-' + v : ''),
      (v
        ? (v >= 10 ? 'High ' : '') +
          ['Amber', 'Jade', 'Violet', 'Azure', 'Rose', 'Lime', 'Copper', 'Frost', 'Pink', 'Moon'][v % 10] +
          ' '
        : '') + title(shape),
      shape,
      jewel[v % 10],
      {
        variant: v,
        family: [
          'Handheld',
          'Table',
          'Standing',
          'Table',
          'Ceiling',
          'Standing',
          'Wall',
          'Table',
          'Standing',
          'Handheld',
          'Arcane',
          'Arcane',
        ][j],
        accent: metals[v % 10],
        range: shape === 'candle' ? 2 : shape === 'beacon' ? 7 : 4,
        intensity: 1,
        on: true,
      },
    )
  }
for (const [family, shapes] of Object.entries({
  wall: 'wall door window brick-wall timber-wall stone-wall iron-gate hedge-wall railing ruin-wall',
  roof: 'roof tiles-roof straw-roof slate-roof flat-roof peak-roof',
  effect: 'rain wind snowfall fire fog smoke embers sparkles lightning mist waterfall bubbles',
})) {
  for (const [i, shape] of shapes.split(' ').entries()) {
    add(
      family,
      shape,
      title(shape),
      shape,
      family === 'effect'
        ? [
            '#8cc0df',
            '#e6f8ff',
            '#f7faff',
            '#ffae41',
            '#bfc5bb',
            '#767775',
            '#ff8f45',
            '#e2c1ff',
            '#b4caff',
            '#bad5da',
            '#3aa5cd',
            '#a1d5e8',
          ][i]
        : family === 'roof'
          ? ['#ad5b3f', '#b96340', '#cb9649', '#626779', '#898177', '#507885'][i]
          : ['door', 'timber-wall', 'railing'].includes(shape)
            ? woods[1]
            : shape === 'hedge-wall'
              ? leaves[1]
              : shape === 'brick-wall'
                ? '#ab6551'
                : rockColors[i],
      { variant: i, accent: woods[5], ...(['door', 'iron-gate'].includes(shape) ? { open: false } : {}) },
    )
  }
}
const weaponTypes = ['sword', 'axe', 'spear', 'bow', 'staff', 'hammer', 'dagger', 'mace', 'crossbow', 'scythe']
for (const shape of weaponTypes)
  for (let v = 0; v < 8; v++)
    add(
      'weapon',
      shape + (v ? '-' + v : ''),
      ['', 'Elven ', 'Royal ', 'Iron ', 'Ancient ', 'Orcish ', 'Sun ', 'Moon '][v] + title(shape),
      shape,
      ['#b6c5cb', '#9cc5c3', '#e4bd71', '#737773', '#998a73', '#6f7c67', '#f4d68e', '#98b1e6'][v],
      { family: title(shape), variant: v, accent: jewel[v] },
    )
for (const [j, shape] of [
  'leather',
  'scale-mail',
  'plate',
  'cloak',
  'chain',
  'guard-mail',
  'robes',
  'pauldrons',
].entries())
  for (let v = 0; v < 5; v++)
    add(
      'armour',
      shape + (v ? '-' + v : ''),
      ['', 'Light ', 'Heavy ', 'Noble ', 'Battle '][v] + title(shape),
      shape,
      (['leather', 'cloak', 'robes'].includes(shape) ? cloth : metals)[(v + j) % 10],
      { family: title(shape), variant: v, accent: jewel[v] },
    )
for (const [id, head, color, weapon, pose, legs, armour] of [
  ['hero', 'hair', '#387e86', 'sword', 'stand', 'boots', 'leather'],
  ['ranger', 'hood', '#558354', 'bow', 'stand', 'boots', 'cloak'],
  ['knight', 'helm', '#465a7b', 'sword', 'guard', 'greaves', 'plate'],
  ['mage', 'hat', '#735692', 'staff', 'cast', 'robe', 'robes'],
  ['scout', 'hood', '#a75c45', 'dagger', 'run', 'boots', 'none'],
  ['monk', 'bald', '#bb7541', 'staff', 'stand', 'robe', 'none'],
  ['bard', 'crown', '#864d58', 'sword', 'wave', 'boots', 'cloak'],
  ['barbarian', 'horns', '#675650', 'axe', 'attack', 'bare', 'pauldrons'],
])
  add('hero', id, title(id), 'humanoid', color, {
    head,
    weapon,
    pose,
    legs,
    armour,
    hair: '#5c3927',
    skin: '#dca173',
    accent: '#efc16b',
    body: 'regular',
    face: 'calm',
    arms: 'sleeves',
  })
const monsters = {
  Aberration:
    'rift-eye:eye deep-watcher:eye dream-worm:worm star-hound:wolf moon-lurker:spider mind-coral:plant echo-orb:eye pale-one:humanoid void-eel:worm seer:humanoid',
  Beast: 'wolf:wolf bear:bear boar:boar stag:stag lion:lion horse:horse fox:fox spider:spider owl:owl snake:worm',
  Celestial:
    'dawn-angel:angel sun-stag:stag star-lion:lion moon-owl:owl halo:eye winged-horse:pegasus guardian-angel:angel dawn-serpent:worm astral-knight:humanoid cloud-eagle:owl',
  Construct:
    'guardian:golem brass-golem:golem stone-hound:wolf gear-spider:spider watcher:eye bronze-bull:bull clockwork-sentinel:humanoid living-armour:humanoid iron-drake:dragon relic:orb',
  Dragon:
    'ember-dragon:dragon frost-dragon:dragon jade-drake:drake sand-wyrm:worm reef-dragon:dragon dusk-wyvern:wyvern storm-wyvern:wyvern forest-drake:drake rock-dragon:dragon moon-dragon:dragon',
  Elemental:
    'flame-spirit:spirit ice-titan:golem earth-golem:golem air-djinn:spirit water-sprite:spirit thunderbird:owl cinder-wolf:wolf storm-eye:eye magma-giant:golem snow-lion:lion',
  Fey: 'wood-sprite:angel thorn-fawn:stag dryad:plant briar-wolf:wolf meadow-fairy:angel flower-imp:imp glade-fox:fox mushroom-kin:fungus pixie:angel mossling:plant',
  Fiend:
    'imp:imp devil:demon hellhound:wolf horned-beast:bull red-demon:demon fire-bat:bat ash-wyrm:worm infernal-knight:humanoid night-terror:bat thorn-devil:demon',
  Giant:
    'hill-giant:giant mountain-giant:giant troll:troll frost-giant:giant storm-giant:giant cave-troll:troll cyclops:cyclops ogre:giant fire-giant:giant sand-giant:giant',
  Humanoid:
    'goblin:goblin orc:orc bandit:humanoid village-guard:humanoid dwarf:dwarf elf:elf hunter:humanoid apprentice:humanoid pirate:humanoid mercenary:humanoid',
  Monstrosity:
    'griffin:griffin manticore:griffin cave-crawler:spider tusk-boar:boar winged-lion:griffin basilisk:drake minotaur:minotaur swamp-horror:worm three-eyes:eye dune-beetle:beetle',
  Ooze: 'amber-ooze:ooze cave-jelly:ooze acid-cube:cube tar-ooze:ooze sea-gel:ooze crystal-cube:cube blue-slime:ooze rust-mass:ooze moss-cube:cube violet-jelly:ooze',
  Plant:
    'treant:ent spore-cap:fungus thorn-vine:plant carnivore:plant walking-oak:ent root-stalker:plant mire-fungus:fungus mandrake:ent bloom:plant warden-tree:ent',
  Undead:
    'skeleton:skeleton zombie:zombie ghost:spirit wraith:spirit bone-dragon:dragon vampire:vampire revenant:skeleton mummy:zombie ghoul:zombie lich:humanoid',
}
for (const [j, [family, names]] of Object.entries(monsters).entries())
  for (const [v, entry] of names.split(' ').entries()) {
    const [id, shape] = entry.split(':'),
      c = [
        '#826996',
        '#7d6752',
        '#eee1b8',
        '#83857a',
        '#ad4d36',
        '#ed8b39',
        '#74a44b',
        '#a04842',
        '#967667',
        '#718e55',
        '#bd9850',
        '#b1c24c',
        '#629647',
        '#b8bfa9',
      ][j]
    const color =
      family === 'Dragon' || family === 'Ooze' || family === 'Elemental'
        ? [
            '#bc4838',
            '#92c7d9',
            '#689353',
            '#bd9368',
            '#48b3a4',
            '#82566e',
            '#5579b6',
            '#88a852',
            '#876858',
            '#a480c2',
          ][v]
        : tint(c, 0.78 + v * 0.053)
    add('monster', id, title(id), shape, color, { variant: v, family, accent: jewel[(v + j) % 10] })
  }
for (const pose of choices.pose) add('pose', 'pose-' + pose, title(pose), 'humanoid', '#3d8382', { pose })
for (const shape of choices.primitive) add('part', 'part-' + shape, title(shape), shape, '#b78359')
const propFamily = new Map(catalogue.filter((d) => d.kind === 'prop').map((d) => [d.shape, d.family]))
for (const d of catalogue) {
  if (d.kind === 'terrain') d.family = d.shape
  if (d.kind === 'effect')
    Object.assign(d, {
      speed: 0.7,
      radius: 1,
      height: 1,
      opacity: 0.7,
      flow: 0,
      density: 0.6,
      sightLoss: ['smoke', 'fog'].includes(d.shape) ? 0.5 : 0,
    })
  if (d.kind === 'light')
    d.lightHeight =
      ({
        torch: 1.08,
        lamp: 0.5,
        brazier: 0.75,
        candle: 0.5,
        chandelier: 1.22,
        beacon: 1.58,
        sconce: 0.8,
        firepit: 0.37,
        streetlight: 1.53,
        lantern: 0.48,
        globe: 0.96,
        obelisk: 1.35,
      }[d.shape] || 1.1) * (d.variant >= 10 ? 1.27 : 1)
  if (d.kind === 'wall' || ['house', 'cottage', 'tower', 'windmill', 'mill'].includes(d.shape)) d.blocker = true
}
expandCatalogue(add)
registerFauna(add)
registerTerrainExtras(add)
const byID = new Map(catalogue.map((d) => [d.id, d]))
const PI = Math.PI,
  D = PI / 180,
  TAU = PI * 2,
  { sin, cos } = Math
export function model(def, instance = {}, resolve, quality = 'auto') {
  const get = (x) => (typeof x === 'string' ? resolve?.(x) || byID.get(x) : x)
  def = get(def) || {}
  const mesh = miniatureMesh(new T.Group(), def, quality)
  const low = quality === 'low'
  let gearDepth = 0
  function worn(d, render) {
    if (gearDepth > 4) return
    gearDepth++
    if (d.shape !== 'custom' && d.shape !== 'assembly') render(d)
    if (d.parts) assemble(d, gearDepth)
    gearDepth--
  }
  let mat = new T.Matrix4(),
    m = new T.Matrix4(),
    q = new T.Quaternion(),
    p = new T.Vector3(),
    r = new T.Euler(),
    s = new T.Vector3(),
    count = 0,
    glow = false
  const transform = (x, y, z, a, b, c, w, h, d) =>
    m.compose(p.set(x, y, z), q.setFromEuler(r.set(a, b, c)), s.set(w, h, d))
  function group(x, y, z, a, b, c, fn, w = 1, h = w, d = w) {
    const old = mat
    mat = old.clone().multiply(transform(x, y, z, a, b, c, w, h, d))
    fn()
    mat = old
  }
  function piece(shape, c, x, y, z, w, h, d, a = 0, b = 0, k = 0, top, n) {
    if (++count > 900 || !Number.isFinite(x + y + z + w + h + d + a + b + k)) return
    mesh.part(shape, c, w, h, d, top, n, transform(x, y, z, a, b, k, w, h, d).premultiply(mat), glow)
  }
  const box = (...t) => piece('box', ...t),
    ball = (...t) => piece('round', ...t),
    bud = (...t) => piece('sphere', ...t),
    cone = (...t) => piece('cone', ...t),
    gem = (...t) => piece('crystal', ...t)
  const cyl = (c, x, y, z, w, h, top = 1, n = 8, a = 0, b = 0, k = 0) =>
    piece('cylinder', c, x, y, z, w, h, w, a, b, k, Math.round(top * 50) / 100, n)
  const ring = (c, x, y, z, w, a = 0, b = 0) => piece('torus', c, x, y, z, w, w, w, a, b)
  const beam = (c, x, y, z, X, Y, Z, w) => {
    const dx = X - x,
      dy = Y - y,
      dz = Z - z
    group(x, y, z, 0, Math.atan2(dx, dz), 0, () =>
      box(c, 0, dy / 2, Math.hypot(dx, dz) / 2, w, Math.hypot(dx, dy, dz), w, Math.atan2(Math.hypot(dx, dz), dy)),
    )
  }
  // Joint endpoints remain anchored to the pose and to any worn equipment.
  function limb(c, x, y, z, X, Y, Z, width, tip = 0.81) {
    const dx = X - x,
      dy = Y - y,
      dz = Z - z,
      L = Math.hypot(dx, dy, dz)
    if (L < 0.0001) return
    group((x + X) * 0.5, (y + Y) * 0.5, (z + Z) * 0.5, 0, Math.atan2(dx, dz), 0, () =>
      cyl(c, 0, 0, 0, width, L, tip, 8, Math.atan2(Math.hypot(dx, dz), dy)),
    )
  }
  function panel(c, ...points) {
    if (++count <= 900) mesh.panel(c, points, mat)
  }
  const halo = (fn) => {
    const wasLit = glow
    glow = true
    fn()
    glow = wasLit
  }
  const bark = '#73432e',
    dark = '#402f2c',
    oak = '#bb8051',
    iron = '#586064',
    gold = '#dfad56',
    ivory = '#f3ddb3',
    green = '#568647',
    grey = '#a59782',
    wine = '#b74c3d',
    black = '#241f25'
  function fire(c, x, y, z, h) {
    halo(() => {
      gem(c, x, y, z, h * 0.46, h, h * 0.42, 0.07, 0, -0.17)
      gem('#fff2b5', x, y - 0.1 * h, z + 0.1 * h, h * 0.32, h * 0.5, h * 0.3, -0.3)
      for (const k of [-1, 1]) {
        cone(
          tint(c, 1.24),
          x + h * k * 0.137,
          y - h * 0.06,
          z - h * 0.011,
          h * 0.22,
          h * 0.58,
          h * 0.19,
          0,
          0,
          -k * 0.31,
        )
        bud('#ffebaa', x + k * h * 0.2, y + h * (0.55 + k * 0.06), z, h * 0.041, h * 0.089, h * 0.048, 0, 0, k * 0.14)
      }
    })
  }
  function lamp(v) {
    const { shape: t, color: c, variant: i = 0 } = v,
      a = v.accent || iron,
      lit = v.on !== false,
      metal = tint(a, 0.47),
      n = 5 + Math.trunc(i % 6)
    function wick(x, y, z, h) {
      if (lit) fire(c, x, y, z, h)
      else cyl(dark, x, y - h * 0.23, z, 0.025, h * 0.28)
    }
    function globe(x, y, z, r) {
      cyl(metal, x, y - r * 0.62, z, r * 1.2, r * 0.18, 1, n)
      cyl(metal, x, y + r * 0.6, z, r * 1.4, r * 0.32, 0.68, n)
      if (lit) halo(() => cyl(c, x, y, z, r, 0.98 * r, 0.97, n))
      else cyl('#71736c', x, y, z, r, 0.98 * r, 0.97, n)
      for (let k = 0; k < n; k++) {
        const angle = (TAU * k) / n,
          dx = sin(angle),
          dz = cos(angle)
        cyl(metal, x + 0.51 * r * dx, y, z + 0.51 * r * dz, 0.071 * r, r * 1.074, 1, 6)
        if (!low) bud(gold, x + 0.522 * r * dx, y, z + 0.522 * r * dz, 0.119 * r, 0.12 * r, 0.115 * r)
      }
      for (let k of [-1, 1]) {
        cyl(gold, x, y + k * r * 0.49, z, r * 1.16, r * 0.055, 1, n)
        if (!low)
          for (let j = 0; j < n; j++) {
            const angle = (TAU * j) / n
            const point = (q) => [x + sin(q) * r * 0.553, y + k * r * 0.47, z + cos(q) * r * 0.553]
            const middle = [x + sin(angle) * r * 0.542, y + k * r * 0.216, z + cos(angle) * r * 0.542]
            panel(metal, point(angle - 0.223), point(angle + 0.223), middle)
          }
      }
      cyl(gold, x, y + r * 0.776, z, r * 0.31, r * 0.079, 0.72, n)
      ring(a, x, y + r * 0.94, z, r * 0.43)
    }
    switch (t) {
      case 'torch':
        cyl(bark, 0, 0.43, 0, 0.08, 0.86, 1.6, 7)
        for (let j = 0; j < 3; j++) cyl(metal, 0, 0.71 + j * 0.08, 0, 0.16 + j * 0.04, 0.073, 1, n)
        for (let j = 0; j < 5; j++)
          cyl(j % 2 ? oak : gold, 0, 0.138 + j * 0.095, 0, 0.102 + 0.005 * j, 0.038, 1, 8, 0.14)
        wick(0, 1.08, 0, 0.46)
        break
      case 'lamp':
      case 'lantern':
        cyl(a, 0, 0.13, 0, 0.32, 0.25, 0.56, n)
        globe(0, 0.48, 0, 0.34)
        if (t === 'lantern') ring(metal, 0, 0.72, 0, 0.32)
        break
      case 'streetlight':
      case 'beacon':
        cyl(metal, 0, 0.12, 0, 0.36, 0.24, 0.68, n)
        cyl(a, 0, 0.7, 0, 0.14, 1.26, 0.64, n)
        for (let j = 0; j < 3; j++) cyl(metal, 0, 0.27 + j * 0.47, 0, 0.18, 0.055, 1, n)
        for (let h of [0.073, 0.225, 1.15]) cyl(gold, 0, h, 0, h > 0.3 ? 0.169 : 0.354, 0.021, 1, n)
        if (t === 'beacon') {
          cyl(metal, 0, 1.3, 0, 0.2, 0.24, 2.55, n)
          wick(0, 1.6, 0, 0.53)
        } else {
          globe(0, 1.53, 0, 0.35)
          if (i % 2) {
            beam(metal, -0.4, 1.1, 0, 0.4, 1.1, 0, 0.072)
            for (let j of [-1, 1]) globe(j * 0.37, 1.25, 0, 0.21)
          }
        }
        break
      case 'brazier':
      case 'firepit': {
        const y = t === 'firepit' ? 0.15 : 0.53
        for (let j = 0; j < n; j++)
          if (t === 'firepit')
            bud(rockColors[j % 7], 0.35 * sin((j * TAU) / n), 0.12, 0.35 * cos((j * TAU) / n), 0.3, 0.27, 0.27)
          else if (j % 2 === 0)
            beam(
              metal,
              0.25 * sin((j * TAU) / n),
              0,
              0.25 * cos((j * TAU) / n),
              0.13 * sin((j * TAU) / n),
              y,
              0.13 * cos((j * TAU) / n),
              0.071,
            )
        cyl(metal, 0, y - 0.07, 0, 0.34, 0.2, 1.86, n)
        cyl(dark, 0, y + 0.04, 0, 0.53, 0.05, 1, n)
        if (t === 'firepit') {
          for (let j = 0; j < 3; j++)
            group(0, y + 0.072, 0, 0, j * 1.05, 0, () => cyl(bark, 0, 0, 0, 0.081, 0.61, 0.88, 7, 1.35))
        } else cyl(gold, 0, y + 0.021, 0, 0.671, 0.032, 0.95, n)
        for (let j = 0; j < 4; j++) wick(0.14 * sin(j * 1.6), y + 0.21, 0.14 * cos(j * 1.6), 0.33 + 0.09 * (j % 2))
        break
      }
      case 'chandelier':
        cyl(a, 0, 1.5, 0, 0.041, 1)
        ring(a, 0, 1, 0, 1, PI / 2)
        gem(c, 0, 0.872, 0, 0.103, 0.246, 0.104)
        for (let j = 0; j < 3; j++) beam(a, 0, 1.485, 0, 0.418 * sin(j * 2.094), 1, 0.418 * cos(j * 2.094), 0.018)
        for (let j = 0; j < n; j++) {
          let x = 0.43 * sin((j * TAU) / n),
            z = 0.43 * cos((j * TAU) / n)
          beam(a, 0, 1, 0, x, 1, z, 0.04)
          cyl(ivory, x, 1.07, z, 0.066, 0.15)
          gem(c, x, 0.891, z, 0.066, 0.186, 0.067)
          wick(x, 1.22, z, 0.15)
        }
        break
      case 'globe':
        cyl(metal, 0, 0.35, 0, 0.35, 0.7, 0.4, n)
        ring(a, 0, 0.93, 0, 0.72)
        ring(gold, 0, 0.938, 0, 0.773, 1.195, 0.365)
        if (lit) halo(() => ball(c, 0, 0.96, 0, 0.46, 0.46, 0.46))
        else ball(a, 0, 0.96, 0, 0.46, 0.46, 0.46)
        break
      case 'obelisk':
        cyl(a, 0, 0.51, 0, 0.51, 1.02, 0.62, 4)
        for (let j = 0; j < 3; j++) cyl(metal, 0, 0.08 + j * 0.36, 0, 0.54 - j * 0.06, 0.07, 1, 4)
        for (let j = 0; j < 4; j++)
          group(0, 0, 0, 0, j * PI * 0.5 + 0.785, 0, () => gem(c, 0, 0.649, 0.153, 0.074, 0.318, 0.057, 0.168))
        if (lit) halo(() => gem(c, 0, 1.35, 0, 0.42, 0.64, 0.42))
        else gem(a, 0, 1.35, 0, 0.42, 0.64, 0.42)
        break
      case 'sconce':
        box(a, 0, 0.54, -0.12, 0.2, 0.65, 0.09)
        beam(metal, 0, 0.31, -0.12, 0, 0.57, 0.12, 0.09)
        globe(0, 0.8, 0.12, 0.33)
        break
      default:
        cyl(metal, 0, 0.055, 0, 0.31, 0.11, 0.78, n)
        cyl('#edcf97', 0, 0.25, 0, 0.14, 0.34)
        cyl(a, 0, 0.088, 0, 0.285, 0.018, 1, n)
        for (let j = 0; j < 5; j++)
          bud(
            ivory,
            0.062 * sin(j * 1.256),
            0.373,
            0.062 * cos(j * 1.256),
            0.046,
            0.088 + 0.052 * cos(j * 1.817),
            0.046,
          )
        wick(0, 0.5, 0, 0.2)
    }
  }
  function wild(v) {
    const t = v.shape,
      c = v.color,
      i = v.variant || 0,
      b = tint(c, 0.71),
      l = tint(c, 1.31),
      n = 4 + (i % 4),
      root = 0.54 + i * 0.025
    if (['tree', 'pine', 'oak', 'birch', 'cedar', 'willow', 'palm', 'spruce', 'sapling', 'fruit-tree'].includes(t)) {
      const trunk = t === 'birch' ? '#ede1c7' : bark
      cyl(trunk, 0, 0.59, 0, 0.195, 1.18, 0.57, 7)
      for (let j = 0; j < 4; j++) beam(trunk, 0, 0.32, 0, sin(j * 1.57) * 0.23, 0.02, cos(j * 1.57) * 0.23, 0.077)
      if (t === 'birch') for (let j = 0; j < 6; j++) box(dark, 0, 0.2 + 0.13 * j, 0.083, 0.085, 0.03, 0.016)
      if (['pine', 'cedar', 'spruce'].includes(t)) {
        const layers = (t === 'pine' ? 3 : t === 'cedar' ? 4 : 5) + (i % 2)
        // Twin fans form each evergreen tier. The scalloped edge dips at
        // the branch tips and turns up where the branch joins the next.
        for (let j = 0; j < layers; j++) {
          const center = 0.45 + (j * 1.08) / layers
          const width = (t === 'cedar' ? 0.792 : t === 'spruce' ? 0.48 : 0.651) * (1 - (j / layers) * 0.664)
          const N = low ? 10 : 18,
            angle = j * 0.431 + i * 0.712
          const tip = [0.027 * sin(j), center + 0.882 - (j * 0.142) / layers, 0.027 * cos(j)]
          const tone = tint(c, 0.71 + (0.67 * (j + 1)) / layers)
          const rim = Array.from({ length: N }, (_, k) => {
            const a = (TAU * k) / N + angle,
              ray = width * (k % 2 ? 0.82 : 1.03) * (0.92 + 0.108 * cos(k * 5.148 + j * 3))
            return [sin(a) * ray, center + (k % 2 ? 0.085 : -0.037) + 0.041 * sin(5.891 * k + j), cos(a) * ray]
          })
          for (let k = 0; k < N; k++) {
            const pt = rim[k],
              next = rim[(k + 1) % N]
            panel(k % 3 ? tone : tint(tone, 1.15), tip, pt, next)
            panel(tint(tone, 0.52), [0, center + 0.105, 0], next, pt)
          }
        }
        cone(l, 0, 1.974, 0, 0.278, 0.551, 0.29, 0, 0, 0.032)
      } else {
        for (let j = 0; j < n; j++) {
          const a = (j * TAU) / n + 0.33 * i,
            w = sin(a) * root,
            z = cos(a) * root,
            y = 1.14 + 0.17 * sin(j * 4)
          limb(trunk, 0, 0.67, 0, w * 0.85, y, z * 0.85, 0.106, 0.5)
          if (t === 'palm') {
            for (const angle of [a, a + PI / n])
              group(0, 1.37, 0, 0, angle, 0, () => {
                const mid = [0, 0.246, 0.49]
                for (const k of [-1, 1]) {
                  const side = [0.157 * k, 0.114, 0.518]
                  panel(k < 0 ? b : c, [0, 0, 0], mid, side)
                  panel(k < 0 ? c : l, mid, side, [0, -0.176, 0.972])
                }
              })
            bud(bark, w * 0.24, 1.271, z * 0.24, 0.192, 0.229, 0.187)
          } else {
            ball(
              j % 3 === 0 ? b : j % 3 === 1 ? c : l,
              w * 0.8,
              y + 0.15,
              z * 0.8,
              0.94,
              t === 'willow' ? 1.1 : 0.86,
              0.92,
              0.14 * j,
              a,
            )
            if (!low)
              for (let q = 0; q < 3; q++) {
                const angle = a + (q - 1) * 0.739
                const x = w * 0.8 + 0.303 * sin(angle),
                  Z = z * 0.8 + 0.31 * cos(angle)
                const H = y + 0.124 + 0.28 * sin(q * 2.06 + j * 0.489)
                const col = tint(c, 1.06 + 0.235 * sin(j + 2 * q))
                bud(col, x, H, Z, 0.376, 0.355, 0.411, 0.23, q)
                for (let k = 0; k < 3; k++) {
                  const A = angle + 0.5 * (k - 1)
                  panel(
                    k % 2 ? l : col,
                    [x + 0.066 * cos(A), H + 0.107, Z - 0.066 * sin(A)],
                    [x - 0.072 * cos(A), H + 0.127, Z + 0.066 * sin(A)],
                    [x + 0.217 * sin(A), H + 0.188 + 0.069 * cos(A), Z + 0.23 * cos(A)],
                  )
                }
              }
            if (t === 'willow')
              for (let k = 0; k < 3; k++)
                bud(j % 2 ? b : c, w * 0.97 + 0.18 * sin(k * 2), 0.86, z * 1.03 + 0.14 * cos(k * 2), 0.26, 1.23, 0.34)
            if (t === 'fruit-tree') bud(wine, w * 1.4, y, z * 1.4, 0.13, 0.16, 0.13)
          }
        }
        if (t !== 'palm') {
          ball(l, 0, 1.68, 0, 1.16, t === 'oak' ? 0.94 : 1.14, 1.09, 0.3, 0, 0.2)
          if (!low)
            for (let j = 0; j < 6; j++)
              bud(
                j % 2 ? l : tint(c, 1.485),
                sin(j * 1.05) * 0.362,
                1.948 + 0.114 * sin(j * 4.111),
                cos(j * 1.05) * 0.362,
                0.476,
                0.339,
                0.463,
                0.328,
                j,
              )
        }
      }
    } else if (['bush', 'hedge', 'flower', 'fern', 'reed', 'bamboo'].includes(t)) {
      for (let j = 0; j < n + 2; j++) {
        let a = (TAU * j) / (n + 2),
          x = 0.26 * sin(a),
          z = 0.26 * cos(a),
          h = 0.34 + 0.16 * sin(3.7 * j + 0.6)
        if (t === 'flower') {
          beam(green, x * 0.7, 0, z * 0.7, x, h, z, 0.032)
          for (let k = 0; k < 5; k++)
            bud(cloth[(i + 1) % 10], x + 0.08 * sin(k * 1.26), h, z + 0.08 * cos(k * 1.26), 0.12, 0.094, 0.12)
          bud(gold, x, h + 0.04, z, 0.074, 0.07, 0.074)
        }
        if (t === 'fern') {
          group(0, 0, 0, 0, a, 0, () => {
            limb(c, 0, 0.034, 0, 0, h, 0.462, 0.026, 0.23)
            for (let k = 0; k < 5; k++)
              for (const sign of [-1, 1]) {
                const u = k * 0.16 + 0.14
                panel(
                  k % 2 ? l : c,
                  [0, h * u, 0.462 * u],
                  [sign * (0.142 - 0.016 * k), h * u + 0.05, 0.462 * u + 0.087],
                  [0, h * (u + 0.181), 0.462 * (u + 0.181)],
                )
              }
          })
        }
        if (t === 'bamboo' || t === 'reed') {
          h *= t === 'bamboo' ? 3.6 : 1.7
          cyl(c, x, h / 2, z, 0.056, h, 0.81)
          for (let k = 0; k < 3; k++) bud(l, x + 0.053, h * (0.6 + 0.15 * k), z, 0.14, 0.38, 0.08, 0, a, 0.5)
        }
        if (!low && (t === 'bush' || t === 'hedge')) {
          for (const k of [-1, 1])
            bud(
              k === 1 ? l : b,
              x * 1.366,
              (t === 'hedge' ? 0.81 : 0.311) + 0.068 * k,
              z * 1.337,
              0.256,
              0.26,
              0.275,
              k * 0.44,
              a,
            )
          if (j % 2)
            for (let k = 0; k < 3; k++)
              bud(
                k === 1 ? gold : wine,
                x * 1.693 + 0.041 * k,
                t === 'hedge' ? 0.767 : 0.377 + 0.039 * sin(k * 3.59),
                z * 1.691,
                0.069,
                0.083,
                0.07,
              )
        }
        if (t === 'bush' || t === 'hedge')
          bud([l, c, b][j % 3], x, t === 'hedge' ? 0.5 : 0.22, z, 0.48, t === 'hedge' ? 1.02 : 0.32 + h, 0.55)
      }
    } else if (t === 'mushroom') {
      for (let j = 0; j < 3; j++)
        group(
          0.21 * sin(j * 2),
          0,
          0.23 * cos(j * 2),
          0,
          j,
          0.08,
          () => {
            cyl(ivory, 0, 0.22, 0, 0.14, 0.48, 0.65)
            ball(cloth[(i + 1) % 10], 0, 0.49, 0, 0.59, 0.34, 0.6)
            for (let k = 0; k < 4; k++) bud(ivory, 0.17 * sin(k * 1.6), 0.6, 0.16 * cos(k * 1.6), 0.084, 0.05, 0.1)
          },
          1 - j * 0.22,
        )
    } else if (t === 'cactus') {
      cyl(c, 0, 0.56, 0, 0.25, 1.12)
      ball(c, 0, 1.12, 0, 0.25, 0.26, 0.25)
      for (let k of [-1, 1]) {
        beam(b, 0, 0.26, 0, k * 0.24, 0.41, 0, 0.13)
        cyl(c, k * 0.24, 0.59, k * 0.08, 0.15, 0.4)
        bud(wine, k * 0.24, 0.81, k * 0.08, 0.14, 0.12, 0.14)
      }
    } else if (t === 'log') {
      cyl(c, 0, 0.23, 0, 0.46, 1.26, 1, 8, 0, 0, PI / 2)
      for (let k of [-1, 1]) cyl(ivory, k * 0.64, 0.23, 0, 0.37, 0.02, 1, 8, 0, 0, PI / 2)
    } else if (t === 'stump') {
      cyl(c, 0, 0.24, 0, 0.63, 0.48, 0.78)
      cyl(ivory, 0, 0.49, 0, 0.39, 0.025)
      ring(oak, 0, 0.51, 0, 0.23, PI / 2)
    } else if (t === 'crystal' || t === 'geode' || t === 'ore') {
      if (t !== 'crystal') ball(grey, 0, 0.3, 0, 0.93, 0.71, 0.86)
      for (let k = 0; k < n; k++)
        gem(
          k % 2 ? l : c,
          0.21 * sin(k * 2),
          t === 'crystal' ? 0.4 : 0.45,
          0.24 * cos(k * 2),
          0.26,
          t === 'crystal' ? 0.7 + 0.3 * sin(k) : 0.42,
          0.3,
          0.41 * sin(k),
          0,
          0.31 * cos(k),
        )
    } else if (t === 'arch') {
      for (let k = 0; k < 9; k++)
        bud(k % 2 ? c : b, cos((k * PI) / 8) * 0.79, sin((k * PI) / 8) * 1.27 + 0.18, 0, 0.65, 0.64, 0.63, 0, k)
    } else if (t === 'cairn') {
      for (let k = 0; k < 5; k++)
        ball(k % 2 ? b : c, sin(k * 6) * 0.13, 0.1 + k * 0.18, 0, 0.81 - 0.13 * k, 0.3, 0.69 - 0.1 * k, 0, k)
    } else if (t === 'spire' || t === 'stalagmite') {
      for (let k = 0; k < n; k++) {
        const h = 0.9 + 0.57 * sin(k * 1.96)
        cone(k % 2 ? b : c, sin(k * 2) * 0.21, h * 0.5, cos(k * 2) * 0.21, 0.45, h, 0.4, 0.08 * k)
      }
    } else {
      const w = t === 'boulder' ? 1.45 : t === 'rock' ? 0.9 : 0.42
      for (let k = 0; k < (t === 'rubble' ? 7 : 3); k++)
        piece(
          'rock',
          [c, b, l][k % 3],
          0.28 * sin(k * 2),
          w * 0.22,
          0.23 * cos(k * 2),
          w * (0.95 - k * 0.08),
          w * (0.83 - k * 0.06),
          w,
          0.31,
          k,
          0.17,
        )
    }
  }
  function wheel(x, y, z, r, spokes = 7) {
    ring(dark, x, y, z, r * 2)
    cyl(oak, x, y, z, r * 0.46, 0.18, 1, 8, PI / 2)
    for (let j = 0; j < spokes; j++)
      beam(bark, x, y, z, x + r * 0.84 * sin((j * TAU) / spokes), y + r * 0.84 * cos((j * TAU) / spokes), z, 0.048)
  }
  function building(v) {
    const t = v.shape,
      c = v.color,
      a = v.accent || wine,
      i = v.variant || 0,
      l = tint(c, 1.37),
      b = tint(c, 0.6)
    if (t === 'bridge' || t === 'dock' || t === 'raft') {
      let r = t === 'raft',
        d = t === 'dock',
        w = r ? 6 : 12
      for (let j = 0; j < w; j++) {
        if (!r) box(j % 2 ? l : c, (j + 0.5 - w * 0.5) * 0.25, 0.095, 0, 0.247, 0.13, d ? 1.7 : 1)
        else cyl(c, (j + 0.5 - w * 0.5) * 0.2, 0.1, 0, 0.2, 1.85, 0.92, 8, PI / 2)
      }
      for (let side of [-1, 1]) {
        box(b, 0, r ? 0.18 : 0.04, 0.39 * side, w * 0.25 - 0.12, 0.08, 0.07)
        if (!r) {
          for (let k of [-1.35, -0.45, 0.45, 1.35]) {
            cyl(b, k, 0.16, side * (d ? 0.79 : 0.48), 0.119, 0.77, 0.92, 7)
            cyl(l, k, 0.55, side * (d ? 0.79 : 0.48), 0.116, 0.036, 0.94, 7)
          }
          if (!low)
            for (let k of [-1.35, -0.45, 0.45, 1.35]) {
              for (let h of [0.278, 0.313, 0.348]) cyl(oak, k, h, side * (d ? 0.79 : 0.48), 0.142, 0.036, 1, 8)
              cyl(iron, k, 0.572, side * (d ? 0.79 : 0.48), 0.041, 0.024, 1, 8)
            }
          if (!d) {
            box(c, 0, 0.407, side * 0.48, 2.86, 0.075, 0.074)
            for (let x of [-1.35, -0.45, 0.45]) {
              beam(b, x, 0.15, side * 0.47, x + 0.45, 0.389, side * 0.47, 0.032)
              beam(b, x + 0.45, 0.389, side * 0.47, x + 0.9, 0.15, side * 0.47, 0.032)
            }
          }
        }
      }
    } else if (t === 'house' || t === 'cottage' || t === 'mill' || t === 'windmill') {
      let mill = t === 'mill' || t === 'windmill',
        plaster = t === 'cottage' ? '#f6d59c' : t === 'mill' ? '#eddbb6' : '#eccb97',
        tile = t === 'mill' ? '#39626a' : t === 'cottage' ? '#ad5139' : '#a46141'
      if (i || a !== cloth[3]) tile = a
      box(grey, 0, 0.13, 0, 1.96, 0.26, 1.74)
      box(plaster, 0, 0.865, 0, 1.84, 1.28, 1.58)
      for (let k = 0; k < 8; k++) box(plaster, 0, 1.55 + k * 0.1, 0, 1.85 - k * 0.23, 0.105, 1.56)
      for (let side of [-1, 1]) {
        for (let x of [-0.9, -0.34, 0.34, 0.9]) box(b, x, 0.88, side * 0.8, 0.085, 1.36, 0.093)
        for (let z of [-0.79, 0, 0.79]) box(b, 0.92 * side, 0.88, z, 0.093, 1.36, 0.085)
        for (let y of [0.28, 1.36, 1.5]) {
          box(b, 0, y, side * 0.8, 1.95, 0.082, 0.099)
          box(b, side * 0.93, y, 0, 0.075, 0.082, 1.62)
        }
        box(b, 0, 1.87, side * 0.801, 0.095, 0.76, 0.095)
        for (let x of [-0.62, 0.62]) {
          box(dark, x, 0.92, side * 0.808, 0.404, 0.53, 0.096)
          halo(() => box('#f7b659', x, 0.92, side * 0.86, 0.31, 0.425, 0.023))
          box(b, x, 0.92, side * 0.881, 0.04, 0.46, 0.029)
          box(b, x, 0.96, side * 0.881, 0.35, 0.049, 0.034)
          box(c, x, 0.63, side * 0.9, 0.48, 0.073, 0.2)
        }
        for (let z of [-0.38, 0.38]) {
          box(dark, side * 0.955, 0.93, z, 0.09, 0.53, 0.4)
          halo(() => box('#f3af59', side * 1, 0.93, z, 0.017, 0.38, 0.298))
          box(c, side * 1.02, 0.93, z, 0.044, 0.47, 0.04)
        }
        group(side * 0.559, 1.892, 0, 0, 0, -side * 0.692, () => {
          box(tile, 0, 0, 0, 1.54, 0.142, 2.052)
          for (let k = 0; k < 7; k++) {
            if (low) box(tint(tile, k % 2 ? 0.87 : 1.08), (k - 3) * 0.22, 0.082, 0, 0.221, 0.05, 2.098)
            else
              for (let j = 0; j < 7; j++) {
                const shift = k % 2 === 0 ? 0 : j === 0 ? -0.04 : j === 6 ? -0.05 : -0.078
                const tone = 0.955 + 0.145 * cos(k * 4.723 + j * 8.126 + i)
                const width = k % 2 === 0 ? 0.297 : j === 0 ? 0.217 : j === 6 ? 0.377 : 0.297
                box(
                  tint(tile, tone),
                  (k - 3) * 0.219 * side,
                  0.103,
                  (j - 3) * 0.3 + shift,
                  0.243,
                  0.044,
                  width,
                  0,
                  0,
                  side * 0.134,
                )
              }
          }
          for (let end of [-1, 1]) box(b, 0, 0.014, end * 1.04, 1.56, 0.175, 0.064)
        })
      }
      box(b, 0, 2.414, 0, 0.114, 0.096, 2.16)
      for (let j = 0; j < 8; j++) cyl(tint(tile, 1.21), 0, 2.438, (j - 3.5) * 0.264, 0.106, 0.269, 0.94, 7, PI / 2)
      for (let k of [-1, 1]) {
        beam(b, 0.163 * k, 1.523, 0.81, 0.517 * k, 1.812, 0.81, 0.066)
        if (!low) {
          box(tint(c, 0.72), k * 0.621, 0.684, 0.91, 0.419, 0.091, 0.154)
          for (let j = -2; j <= 2; j++) {
            const x = k * 0.621 + j * 0.077,
              y = 0.746 + 0.012 * sin(j * 5)
            bud(j % 2 ? '#789e50' : '#5b8036', x, y, 0.933, 0.119, 0.103, 0.109)
            bud(j % 2 ? '#e05f47' : '#f3c352', x + 0.016, y + 0.047, 0.95, 0.064, 0.063, 0.062)
          }
        }
      }
      for (let j = -2; j <= 2; j++) {
        box(tint(c, 0.972 + 0.115 * sin(3.93 * j)), 0.083 * j, 0.688, 0.953, 0.078, 0.848, 0.014)
        if (j !== 0) for (let h of [0.292, 1.065]) bud(iron, j * 0.081, h, 0.971, 0.023, 0.026, 0.016)
      }
      box(grey, -0.53, 2.013, -0.43, 0.32, 1.17, 0.38)
      box(rockColors[5], -0.53, 2.57, -0.43, 0.42, 0.12, 0.44)
      box(dark, -0.53, 2.633, -0.43, 0.268, 0.014, 0.273)
      for (let j = 0; j < 4; j++) box(rockColors[(j + 1) % 5], -0.53, 2.121 + 0.109 * j, -0.43, 0.333, 0.098, 0.385)
      for (let sign of [-1, 1])
        for (let j = 0; j < 5; j++)
          box(rockColors[(j + 1) % 5], (j - 2) * 0.386, 0.141, sign * 0.871, 0.376, 0.193, 0.051)
      box(dark, 0, 0.69, 0.86, 0.56, 1.08, 0.068)
      box(c, 0, 0.678, 0.911, 0.438, 1.04, 0.08)
      for (let y of [0.29, 1.06]) box(b, 0, y, 0.954, 0.43, 0.064, 0.023)
      bud(gold, 0.139, 0.682, 0.974, 0.062, 0.062, 0.061)
      box(rockColors[1], 0, 0.1, 0.946, 0.72, 0.2, 0.43)
      if (t === 'mill') {
        group(-1.12, 0.66, 0, 0, -PI / 2, 0, () => {
          wheel(0, 0, 0, 0.84, 10)
          wheel(0, 0, 0.3, 0.84, 10)
          for (let k = 0; k < 12; k++)
            box(c, 0.739 * sin((PI * k) / 6), 0.739 * cos((PI * k) / 6), 0.15, 0.19, 0.085, 0.45, 0, 0, (-PI * k) / 6)
        })
      } else if (t === 'windmill') {
        group(0, 1.94, 1.145, 0, 0, 0.52, () => {
          for (let k = 0; k < 4; k++)
            group(0, 0, 0, 0, 0, (k * PI) / 2, () => {
              box(b, 0, 0.794, 0, 0.076, 1.61, 0.09)
              box(ivory, 0.16, 0.995, 0, 0.29, 1.155, 0.044)
              for (let j = 0; j < 4; j++) box(c, 0.16, 0.52 + 0.295 * j, 0.028, 0.31, 0.046, 0.033)
            })
          cyl(oak, 0, 0, 0, 0.247, 0.31, 1, 8, PI / 2)
        })
      } else {
        ring(b, 0, 1.81, 0.842, 0.291)
        halo(() => cyl('#ffd476', 0, 1.81, 0.84, 0.217, 0.052, 1, 9, PI / 2))
      }
    } else if (t === 'tower') {
      cyl(grey, 0, 1.14, 0, 1.47, 2.28, 0.92, 10)
      for (let y of [0.12, 1.25, 2.26]) cyl(b, 0, y, 0, 1.57, 0.17, 1, 10)
      for (let k = 0; k < 10; k++)
        group(0, 0, 0, 0, k * 0.628, 0, () => {
          box(grey, 0, 2.47, 0.64, 0.296, 0.37, 0.25)
          box(dark, 0, 1.73, 0.702, 0.089, 0.408, 0.03)
          if (!low)
            for (let j = 0; j < 7; j++)
              box(rockColors[(j + k) % 6], j % 2 ? 0.098 : -0.069, j * 0.293 + 0.185, 0.685, 0.221, 0.104, 0.04)
          box(b, 0, 2.657, 0.64, 0.323, 0.067, 0.271)
        })
      box(c, 0, 0.48, 0.713, 0.44, 0.98, 0.125)
      if (i % 2) cone(a, 0, 3, 0, 1.8, 1.38, 1.8)
    } else if (t === 'tent' || t === 'canopy') {
      if (t === 'tent') {
        for (let k of [-1, 1]) {
          box(k === 1 ? c : l, k * 0.399, 0.59, 0, 0.065, 1.495, 1.68, 0, 0, k * 0.587)
          for (let z of [-0.838, 0.838]) beam(bark, 0.91 * k, 0, z, -0.1 * k, 1.37, z, 0.07)
          for (let j = 0; j < 7; j++)
            box(c, k * (0.4 - j * 0.032), 0.09 + j * 0.173, -0.788, 0.745 - j * 0.11, 0.18, 0.078)
          beam(ivory, k * 0.91, 0, 1.013, 0, 1.17, 0.85, 0.023)
        }
        box(oak, 0, 1.199, 0, 0.09, 0.075, 1.85)
        for (let k of [-1, 1]) {
          panel(k > 0 ? c : tint(c, 0.79), [0, 1.174, 0.84], [k * 0.812, 0.003, 0.84], [k * 0.536, 0.015, 0.945])

          beam(oak, 1.013 * k, 0, 1.073, 0.969 * k, 0.217, 1.056, 0.042)
          for (const z of [-0.704, 0.716]) beam(ivory, 0.473 * k, 0.544, z, 1.151 * k, 0.015, z, 0.014)
        }
      } else {
        for (let k of [-1, 1]) for (let j of [-1, 1]) box(oak, k * 0.76, 0.774, j * 0.76, 0.086, 1.54, 0.085)
        cone(c, 0, 1.765, 0, 2.62, 0.597, 2.62, 0, 0.5)
      }
    } else if (t === 'stairs' || t === 'steps' || t === 'ladder') {
      if (t === 'ladder') {
        for (let k of [-1, 1]) box(c, 0.29 * k, 0.91, 0, 0.07, 1.82, 0.075, -0.185)
        for (let j = 0; j < 8; j++) box(l, 0, 0.15 + 0.213 * j, 0.139 - j * 0.04, 0.58, 0.06, 0.069)
      } else {
        let n = t === 'steps' ? 4 : 8
        for (let k = 0; k < n; k++)
          box(k % 2 ? l : c, 0, ((k + 1) / n) * 0.5, 0.5 - (k + 0.5) / n, 1, (k + 1) / n, 1 / n)
      }
    } else if (t === 'fence' || t === 'gate') {
      for (let k of [-1, 1]) box(b, 0.459 * k, 0.38, 0, 0.092, 0.76, 0.122)
      group(-0.422, 0, 0, 0, t === 'gate' ? (v.angle ?? (v.open ? 88 : 0)) * D : 0, 0, () => {
        for (let y of [0.282, 0.547]) box(c, 0.422, y, 0, 0.89, 0.097, 0.078)
        if (t === 'gate') beam(l, 0, 0.28, 0.068, 0.84, 0.55, 0.068, 0.052)
      })
    } else if (t === 'pillar' || t === 'monument') {
      cyl(grey, 0, 0.83, 0, 0.46, 1.66, 0.9, 9)
      for (let k of [0, 1]) {
        box(b, 0, k * 1.56 + 0.08, 0, 0.72, 0.16, 0.72)
        cyl(l, 0, 0.212 + 1.28 * k, 0, 0.572, 0.16, 1, 8)
      }
      if (t === 'monument') gem(a, 0, 2.17, 0, 0.569, 0.899, 0.569)
    } else {
      if (t !== 'sail') {
        cyl(c, 0, 0.202, 0, 1, 0.31, 1.36, 8)
        for (let k of [-1, 1]) {
          box(b, k * 0.524, 0.375, 0, 0.147, 0.357, 1.84, 0, 0, -0.212 * k)
          for (let j of [-1, 1]) box(c, k * 0.383, 0.388, 0.996 * j, 0.119, 0.396, 0.664, 0, 0.703 * k * j)
        }
      }
      if (t !== 'boat') {
        cyl(oak, 0, 1, 0, 0.086, 2)
        for (let k = 0; k < 8; k++)
          box(k % 3 === 0 ? a : ivory, 0, 0.767 + 0.145 * k, 0.18 * sin(k * 0.41), 1.234 - 0.056 * k, 0.147, 0.062)
        box(a, 0.213, 1.91, 0, 0.422, 0.177, 0.048)
      }
    }
  }
  function furnishings(v) {
    const t = v.shape,
      c = v.color,
      b = tint(c, 0.59),
      l = tint(c, 1.31),
      a = v.accent || cloth[0],
      s = v.variant || 0
    if (['chair', 'table', 'desk', 'bench', 'stool', 'throne', 'couch', 'bed', 'cot', 'lectern'].includes(t)) {
      const bed = ['bed', 'cot'].includes(t),
        seat = ['chair', 'bench', 'stool', 'throne', 'couch'].includes(t),
        w = bed ? 0.93 : seat ? (t === 'bench' || t === 'couch' ? 1.32 : 0.62) : t === 'lectern' ? 0.6 : 1.24,
        h = bed ? 0.37 : seat ? 0.46 : 0.73,
        d = bed ? 1.6 : seat ? 0.58 : 0.74
      for (let k of [-1, 1])
        for (let j of [-1, 1]) box(b, k * (w / 2 - 0.082), h / 2, j * (d / 2 - 0.08), 0.11, h, 0.11)
      box(c, 0, h, 0, w, 0.112, d, t === 'lectern' ? 0.27 : 0)
      if (!low) {
        for (let k of [-1, 1]) {
          box(b, 0, h - 0.085, k * (d * 0.5 - 0.078), w - 0.107, 0.086, 0.074)
          for (let j of [-1, 1]) box(l, j * (w * 0.5 - 0.082), 0.062, k * (d * 0.5 - 0.08), 0.136, 0.065, 0.141)
        }
        if (!bed && t !== 'lectern')
          for (let j = 0; j < 4; j++)
            box(tint(c, 0.926 + 0.185 * cos(j * 3.2)), 0, h + 0.057, (d * (j - 1.5)) / 4, w - 0.027, 0.019, d * 0.244)
        if (t === 'throne') {
          for (const k of [-1, 1]) {
            cyl(gold, k * w * 0.5, h + 0.394, -d * 0.5, 0.075, 0.881)
            gem(a, k * w * 0.5, h + 0.842, -d * 0.5, 0.119, 0.215, 0.122)
          }
          gem(gold, 0, h + 0.556, -d * 0.433, 0.172, 0.291, 0.12)
        }
      }
      if (bed) {
        box(ivory, 0, h + 0.11, 0, w, 0.167, d)
        box(a, 0, h + 0.21, 0.245, w + 0.049, 0.084, d - 0.46)
        ball('#efdfbd', 0, h + 0.22, -0.533, 0.755, 0.235, 0.405)
      }
      if (['chair', 'throne', 'couch', 'bed'].includes(t)) {
        box(b, 0, h + 0.295, -d / 2, w, 0.628, 0.11)
        box(a, 0, h + 0.327, -d / 2 + 0.055, w - 0.097, 0.491, 0.087)
      }
      if (['throne', 'couch'].includes(t)) {
        for (let k of [-1, 1]) box(l, (k * w) / 2, h + 0.125, 0, 0.112, 0.247, d)
        box(a, 0, h + 0.11, 0, w - 0.09, 0.15, d - 0.057)
      }
      if (t === 'desk')
        for (let j = 0; j < 3; j++) box(cloth[j], -0.34, h + 0.1 + 0.06 * j, 0, 0.29, 0.064, 0.4, 0, j * 0.095)
    } else if (['wardrobe', 'cupboard', 'shelf', 'bookshelf', 'dresser'].includes(t)) {
      const h = t === 'dresser' ? 0.8 : 1.5
      box(b, 0, h / 2, -0.211, 1, h, 0.057)
      for (let k of [-1, 1]) box(c, k * 0.483, h / 2, 0, 0.084, h, 0.495)
      for (let j = 0; j < 5; j++) {
        box(l, 0, (h * j) / 4, 0, 1.056, 0.075, 0.492)
        if (j < 4) {
          if (t === 'bookshelf')
            for (let k = 0; k < 8; k++) {
              const H = 0.22 + 0.035 * ((k * j + s + k) % 3)
              box(cloth[(s + k * 3 + j) % 10], -0.375 + 0.108 * k, (h * j) / 4 + 0.04 + H * 0.5, 0, 0.098, H, 0.32)
            }
          if (t === 'dresser') {
            box(c, 0, 0.1 + j * 0.2, 0.187, 0.89, 0.16, 0.132)
            bud(gold, 0, 0.1 + j * 0.2, 0.27, 0.07, 0.068, 0.065)
          }
        }
      }
      if (t === 'wardrobe' || t === 'cupboard')
        for (let k of [-1, 1])
          group(k * 0.495, 0, 0.244, 0, k * (v.angle ?? (v.open ? 87 : 0)) * D, 0, () => {
            box(c, -k * 0.25, h / 2, 0, 0.487, h, 0.07)
            box(l, -k * 0.25, h / 2, 0.043, 0.368, h - 0.17, 0.024)
            bud(gold, -k * 0.388, h / 2, 0.088, 0.081, 0.081, 0.081)
          })
    } else if (t === 'chest') {
      box(c, 0, 0.205, 0, 0.901, 0.41, 0.57)
      for (let k of [-1, 1]) box(iron, k * 0.291, 0.203, 0, 0.086, 0.414, 0.59)
      box(dark, 0, 0.412, 0, 0.757, 0.015, 0.417)
      group(0, 0.41, -0.276, -(v.angle ?? (v.open ? 94 : 0)) * D, 0, 0, () => {
        box(l, 0, 0.107, 0.272, 0.91, 0.213, 0.597)
        for (let k of [-1, 1]) box(iron, k * 0.291, 0.106, 0.272, 0.09, 0.23, 0.607)
        box(gold, 0, 0.012, 0.575, 0.147, 0.177, 0.04)
        bud(black, 0, 0.03, 0.599, 0.041, 0.041, 0.015)
        box(black, 0, 0.006, 0.599, 0.017, 0.046, 0.015)
        for (const x of [-0.291, 0.291]) for (const z of [0.059, 0.493]) bud(gold, x, 0.221, z, 0.041, 0.029, 0.041)
      })
    } else if (t === 'rug') {
      box(c, 0, 0.015, 0, 1.61, 0.03, 0.91)
      box(a, 0, 0.034, 0, 1.48, 0.018, 0.804)
      box(c, 0, 0.049, 0, 1.359, 0.016, 0.69)
      box(ivory, 0, 0.06, 0, 0.398, 0.02, 0.398, 0, 0.78)
      for (const k of [-1, 1]) {
        box(a, k * 0.491, 0.06, 0, 0.184, 0.018, 0.184, 0, 0.785)
        for (let j = -6; j <= 6; j++) box(ivory, k * 0.842, 0.012, 0.063 * j, 0.119, 0.015, 0.021)
      }
      box(a, 0, 0.071, 0, 0.205, 0.014, 0.205, 0, 0.785)
    } else if (t === 'tub') {
      cyl(c, 0, 0.234, 0, 0.92, 0.481, 1.22, 12)
      cyl('#459ca5', 0, 0.477, 0, 0.977, 0.027, 1, 12)
      ring(b, 0, 0.37, 0, 1.135, PI / 2)
    } else if (t === 'mirror') {
      box(b, 0, 0.69, 0, 0.701, 1.38, 0.112)
      box('#b0d7de', 0, 0.767, 0.07, 0.584, 1.11, 0.04)
      box(c, 0, 0.084, 0, 0.875, 0.168, 0.48)
    } else
      for (let k of [-1, 0, 1]) {
        box(c, k * 0.433, 0.718, Math.abs(k) * 0.132, 0.49, 1.435, 0.058, 0, -k * 0.52)
        box(ivory, k * 0.433, 0.718, 0.035 + Math.abs(k) * 0.132, 0.4, 1.248, 0.03, 0, -k * 0.52)
      }
  }
  function market(v) {
    const t = v.shape,
      c = v.color,
      a = v.accent || wine,
      l = tint(c, 1.34),
      b = tint(c, 0.5),
      i = v.variant || 0
    if (t === 'crate' || t === 'hay') {
      box(t === 'hay' ? '#cc9844' : c, 0, 0.391, 0, 0.781, 0.781, 0.781)
      for (let k of [-1, 1])
        for (let j of [-1, 1]) {
          box(t === 'hay' ? b : l, k * 0.314, 0.395, j * 0.4, 0.088, 0.79, 0.064)
          box(t === 'hay' ? b : l, k * 0.314, 0.802, 0, 0.086, 0.035, 0.801)
          if (t === 'crate') {
            box(l, 0, 0.392 + j * 0.324, k * 0.405, 0.821, 0.092, 0.054)
            box(l, 0.405 * k, 0.392 + j * 0.324, 0, 0.055, 0.093, 0.83)
          }
        }
      if (t === 'crate' && !low)
        for (const side of [-1, 1]) {
          for (let j = -2; j <= 2; j++) {
            box(tint(c, j % 2 ? 0.88 : 1.09), 0.152 * j, 0.4, side * 0.391, 0.148, 0.694, 0.009)
            box(tint(c, j % 2 ? 0.88 : 1.09), side * 0.391, 0.4, 0.152 * j, 0.009, 0.694, 0.148)
            if (side > 0) box(tint(c, j % 2 ? 0.88 : 1.1), 0, 0.783, 0.152 * j, 0.771, 0.013, 0.146)
          }
          for (const x of [-0.316, 0.316])
            for (const y of [0.072, 0.702]) bud(iron, x, y, 0.437 * side, 0.043, 0.043, 0.028)
        }
      if (t === 'crate') for (let k of [-1, 1]) box(l, 0, 0.398, k * 0.399, 0.079, 0.879, 0.047, 0, 0, 0.776)
    } else if (t === 'barrel' || t === 'cask') {
      group(0, t === 'cask' ? 0.362 : 0, 0, 0, 0, t === 'cask' ? PI / 2 : 0, () => {
        const x = t === 'cask' ? -0.443 : 0
        cyl(c, 0, x + 0.226, 0, 0.574, 0.45, 1.16, 11)
        cyl(c, 0, x + 0.676, 0, 0.663, 0.45, 0.865, 11)
        for (let [y, w] of [
          [0.089, 0.611],
          [0.439, 0.682],
          [0.789, 0.631],
        ])
          cyl(iron, 0, x + y, 0, w, 0.061, 1, 11)
        cyl(l, 0, x + 0.902, 0, 0.51, 0.014, 1, 11)
        if (!low) {
          for (let j = 0; j < 13; j++)
            group(0, x, 0, 0, (j * TAU) / 13, 0, () => {
              beam(b, 0, 0.013, 0.286, 0, 0.452, 0.334, 0.009)
              beam(b, 0, 0.452, 0.334, 0, 0.888, 0.289, 0.009)
              bud('#938877', 0, 0.439, 0.343, 0.033, 0.036, 0.024)
            })
          for (let j = -1; j <= 1; j++) box(b, 0.127 * j, x + 0.911, 0, 0.014, 0.01, 0.488 - 0.078 * Math.abs(j))
          cyl(bark, 0.053, x + 0.917, 0.11, 0.081, 0.031)
        }
      })
    } else if (['bottle', 'jug', 'pot', 'basket', 'sack', 'planter'].includes(t)) {
      const pot = t === 'jug' || t === 'bottle',
        w = pot ? 0.33 : 0.68,
        hh = t === 'sack' ? 0.756 : 0.43
      if (pot || t === 'sack') ball(t === 'sack' ? ivory : a, 0, hh * 0.49, 0, w, hh, w)
      else cyl(c, 0, 0.215, 0, 0.521, 0.43, 1.3, 11)
      cyl(pot ? a : l, 0, hh, 0, pot ? 0.12 : t === 'sack' ? 0.18 : 0.693, pot ? 0.251 : 0.086)
      if (t === 'basket' || t === 'jug') ring(c, pot ? 0.175 : 0, hh, 0, pot ? 0.23 : 0.56)
      if (t === 'planter') {
        cyl(dark, 0, 0.467, 0, 0.576, 0.041)
        group(0, 0.47, 0, 0, 0, 0, () => wild({ ...v, shape: 'flower' }), 0.77)
      }
    } else if (t === 'wheel') {
      wheel(0, 0.463, 0, 0.52)
    } else if (t === 'cart' || t === 'wagon') {
      box(c, 0, 0.42, 0, 1.28, 0.157, 0.827)
      for (let k of [-1, 1]) {
        box(l, 0, 0.649, 0.39 * k, 1.278, 0.319, 0.082)
        wheel(0, 0.372, 0.476 * k, 0.424)
        box(c, 0.98, 0.362, k * 0.236, 0.98, 0.085, 0.09)
        box(c, k * 0.601, 0.643, 0, 0.079, 0.31, 0.83)
      }
      if (t === 'wagon') {
        for (let k = -4; k <= 4; k++)
          box(
            k % 2 ? ivory : a,
            0,
            0.84 + 0.578 * cos(k * 0.346),
            0.535 * sin(k * 0.346),
            1.53,
            0.052,
            0.216,
            -k * 0.346,
          )
      } else group(0, 0.498, 0, 0, 0.25, 0, () => market({ ...v, shape: 'crate' }), 0.64)
    } else if (t === 'stall' || t === 'rack') {
      for (let x of [-0.692, 0.692]) for (let z of [-0.326, 0.326]) box(b, x, 0.733, z, 0.084, 1.466, 0.091)
      box(c, 0, 0.37, 0, 1.494, 0.616, 0.789)
      box(l, 0, 0.697, 0, 1.548, 0.089, 0.85)
      if (t === 'stall') {
        for (let j = 0; j < 9; j++) {
          const col = j % 2 ? '#faf1cd' : a
          for (let k of [-1, 1]) box(col, (j - 4) * 0.197, 1.503, k * 0.257, 0.198, 0.062, 0.59, k * 0.514)
          box(col, (j - 4) * 0.197, 1.286, 0.508, 0.198, 0.185, 0.06)
          bud(col, (j - 4) * 0.197, 1.204, 0.513, 0.197, 0.109, 0.063)
        }
        for (let j = 0; j < 3; j++) {
          box(b, 0.442 * (j - 1), 0.76, 0, 0.423, 0.087, 0.63)
          for (let k = 0; k < 6; k++)
            bud(
              [wine, gold, green][j],
              0.442 * (j - 1) + ((k % 2) - 0.5) * 0.162,
              0.839,
              0.179 * (Math.floor(k / 2) - 1),
              0.168,
              0.142,
              0.159,
            )
        }
      } else {
        box(l, 0, 1.428, 0, 1.438, 0.107, 0.25)
        for (let j = -2; j < 3; j++) box(iron, j * 0.268, 1.07, 0.085, 0.089, 0.505, 0.061)
      }
    } else if (t === 'well') {
      for (let j = 0; j < 12; j++)
        box(
          j % 2 ? grey : '#8b806e',
          0.456 * sin(j * 0.524),
          0.268,
          0.456 * cos(j * 0.524),
          0.24,
          0.535,
          0.178,
          0,
          j * 0.524,
        )
      cyl('#437079', 0, 0.386, 0, 0.711, 0.034)
      for (let k of [-1, 1]) {
        box(c, 0.427 * k, 0.797, 0, 0.092, 1.49, 0.111)
        box(a, 0, 1.49, 0.256 * k, 1.42, 0.073, 0.675, k * 0.58)
      }
      box(b, 0, 1.178, 0, 1.081, 0.095, 0.091)
      for (let j = 0; j < 12; j++) {
        const a = (j * TAU) / 12
        box(rockColors[j % 7], 0.451 * sin(a), 0.552, 0.451 * cos(a), 0.243, 0.084, 0.227, 0, a)
      }
      for (let j = -3; j <= 3; j++) cyl(oak, j * 0.035, 1.174, 0, 0.152, 0.033, 1, 9, 0, 0, PI / 2)
      beam(b, 0.518, 1.176, 0, 0.518, 1.025, 0.14, 0.053)
      cyl(oak, 0.574, 1.025, 0.14, 0.069, 0.146, 0.84, 8, 0, 0, PI / 2)
      cyl(b, 0, 0.823, 0, 0.026, 0.692)
      cyl(c, 0, 0.566, 0, 0.218, 0.23, 1.245)
    } else if (t === 'trough') {
      box(c, 0, 0.23, 0, 1.25, 0.46, 0.546)
      box('#4992a0', 0, 0.462, 0, 1.109, 0.023, 0.412)
    } else if (t === 'sign') {
      box(b, 0, 0.577, 0, 0.093, 1.154, 0.107)
      for (let k of [-1, 1]) {
        box(l, k * 0.087, 0.886 + k * 0.145, 0, 0.773, 0.216, 0.112, 0, 0, k * 0.064)
        box(b, k * 0.098, 0.89 + k * 0.145, 0.061, 0.487, 0.047, 0.01)
        for (let j of [-1, 1])
          box(b, k * 0.31, 0.89 + k * 0.145 + 0.03 * j, 0.061, 0.133, 0.038, 0.012, 0, 0, -k * j * 0.641)
      }
    } else if (t === 'forge') {
      box(grey, 0, 0.371, 0, 0.984, 0.742, 0.727)
      box(dark, 0, 0.719, 0, 0.831, 0.071, 0.632)
      fire('#ff7032', 0, 0.922, 0, 0.483)
    } else {
      box(c, 0, 0.263, 0, 0.564, 0.527, 0.473)
      box(iron, 0, 0.632, 0, 0.395, 0.248, 0.277)
      box(iron, 0, 0.802, 0, 0.789, 0.12, 0.311)
      gem(iron, 0.393, 0.763, 0, 0.478, 0.197, 0.293)
    }
  }
  function dungeon(v) {
    const t = v.shape,
      c = v.color,
      b = tint(c, 0.48),
      a = v.accent || gold
    if (t === 'trap' || t === 'spikes') {
      box(t === 'trap' ? b : c, 0, 0.036, 0, 0.883, 0.072, 0.883)
      for (let j = 0; j < 3; j++)
        for (let k = -1; k <= 1; k++)
          cone(
            t === 'trap' ? gold : iron,
            k * 0.26,
            0.129,
            (j - 1) * 0.26,
            0.162,
            t === 'trap' ? 0.171 : 0.459,
            0.158,
          )
    } else if (t === 'tomb' || t === 'grave') {
      box(c, 0, 0.149, 0, 0.711, 0.293, t === 'grave' ? 0.422 : 1.478)
      box(c, 0, 0.523, -0.16, 0.58, 0.763, 0.18)
      ball(c, 0, 0.904, -0.16, 0.584, 0.37, 0.192)
      box(b, 0, 0.716, -0.06, 0.082, 0.377, 0.023)
      box(b, 0, 0.782, -0.059, 0.276, 0.066, 0.024)
    } else if (t === 'portal') {
      box(c, 0, 0.123, 0, 1.537, 0.236, 0.699)
      ring(grey, 0, 0.972, 0, 1.85)
      halo(() => {
        ring(c, 0, 0.981, 0, 1.447)
        gem(a, 0, 0.985, 0, 0.398, 0.758, 0.294)
      })
    } else if (t === 'banner') {
      box(c, 0, 0.068, 0, 0.49, 0.14, 0.49)
      cyl(bark, 0, 0.919, 0, 0.085, 1.836)
      box(oak, 0, 1.672, 0, 0.961, 0.073, 0.084)
      box(a, 0, 1.242, 0.09, 0.705, 0.848, 0.042)
      box(gold, 0, 1.269, 0.121, 0.274, 0.274, 0.041, 0, 0, 0.785)
    } else if (t === 'cage') {
      for (let y of [0.08, 1.42]) box(b, 0, y, 0, 1.127, 0.137, 1.127)
      for (let k of [-1, 1])
        for (let i = -2; i <= 2; i++) {
          box(iron, k * 0.5, 0.76, i * 0.25, 0.061, 1.346, 0.061)
          if (Math.abs(i) !== 2 && !(k === 1 && v.open)) box(iron, i * 0.25, 0.76, k * 0.5, 0.061, 1.346, 0.061)
        }
    } else if (t === 'camp') {
      building({ ...v, shape: 'tent', color: cloth[0] })
      group(0, 0, 1.482, 0, 0, 0, () => lamp({ shape: 'firepit', color: '#f9793a' }))
    } else {
      box(c, 0, 0.071, 0, 1.13, 0.142, 0.789)
      box(b, 0, 0.405, 0, 0.834, 0.737, 0.533)
      box(c, 0, 0.793, 0, 1.115, 0.124, 0.771)
      if (t === 'shrine') {
        for (let k of [-1, 1]) box(c, k * 0.414, 1.329, 0, 0.108, 1.101, 0.13)
        box(b, 0, 1.801, 0, 1.227, 0.16, 0.659)
      }
      gem(a, 0, 1.163, 0, 0.337, 0.467, 0.337)
    }
  }
  function partition(v) {
    const t = v.shape,
      c = v.color,
      a = v.accent || bark,
      b = tint(c, 0.65)
    if (v.kind === 'roof') {
      if (t === 'peak-roof') cyl(c, 0, 0.38, 0, 1.566, 0.76, 0, 4, 0, PI / 4)
      else if (t === 'flat-roof') box(c, 0, 0.077, 0, 1, 0.154, 1)
      else
        for (let k of [-1, 1])
          for (let j = 0; j < 4; j++)
            box(
              tint(c, 1 - 0.062 * j),
              k * (0.067 + 0.131 * j),
              0.491 - 0.119 * j,
              0,
              0.206,
              0.079,
              1.017,
              0,
              0,
              -k * 0.735,
            )
    } else if (t === 'wall' || t === 'timber-wall' || t === 'railing') {
      const h = t === 'railing' ? 0.71 : 1.5
      for (let j = 0; j < 8; j++)
        box(j % 2 ? c : tint(c, 0.901), (j - 3.5) * 0.125, h * 0.5, 0, t === 'railing' ? 0.063 : 0.122, h, 0.137)
      for (let k of [0.12, h - 0.12]) box(b, 0, k, 0, 1, 0.14, 0.191)
    } else if (t === 'door' || t === 'iron-gate' || t === 'window') {
      for (let x of [-0.459, 0.459]) box(a, x, 0.75, 0, 0.082, 1.5, 0.221)
      box(a, 0, 1.447, 0, 1, 0.107, 0.221)
      if (t === 'window') {
        box(c, 0, 0.37, 0, 0.891, 0.74, 0.189)
        for (let x of [-0.295, 0, 0.295]) box(a, x, 1.04, 0, 0.053, 0.71, 0.071)
        box(a, 0, 1.086, 0, 0.867, 0.054, 0.069)
      } else
        group(-0.411, 0, 0, 0, -(v.angle ?? (v.open ? 90 : 0)) * D, 0, () => {
          for (let j = 0; j < 6; j++)
            box(j % 2 ? c : tint(c, 1.154), 0.069 + j * 0.137, 0.681, 0, t === 'door' ? 0.136 : 0.072, 1.359, 0.083)
          for (let y of [0.161, 1.183]) box(iron, 0.41, y, 0, 0.818, 0.092, 0.133)
          for (let k of [-1, 1]) {
            box(dark, 0.693, 0.659, 0.055 * k, 0.099, 0.246, 0.018)
            for (const h of [0.161, 1.183])
              for (let j = 0; j < 4; j++) bud(gold, 0.082 + j * 0.212, h, k * 0.071, 0.041, 0.04, 0.018)
            if (t === 'door') box(tint(c, 0.876), 0.412, 0.691, k * 0.052, 0.619, 0.212, 0.026, 0, 0, 0.306)
          }
          for (let k of [-1, 1]) bud(gold, 0.699, 0.677, 0.082 * k, 0.101, 0.101, 0.074)
        })
    } else if (t === 'hedge-wall') {
      for (let j = 0; j < 5; j++) bud(j % 2 ? b : c, 0.181 * (j - 2), 0.702, 0, 0.477, 1.516, 0.52)
    } else
      for (let j = 0; j < 6; j++) {
        let n = j % 2 === 0 ? 2 : 3
        for (let k = 0; k < n; k++) {
          if (t === 'ruin-wall' && j > 4 - k) continue
          let width = n === 3 ? (k === 1 ? 0.496 : 0.246) : 0.496
          box(
            k % 2 ? c : tint(c, 0.91),
            n === 3 ? (k - 1) * 0.375 : k * 0.5 - 0.25,
            j * 0.25 + 0.123,
            0,
            width,
            0.246,
            0.211,
          )
        }
      }
  }
  const kit = {
    group,
    limb,
    panel,
    low,
    box,
    ball,
    bud,
    cone,
    gem,
    cyl,
    ring,
    beam,
    fire,
    halo,
    tint,
    actor,
    lamp,
    worn,
    weapon,
    get,
    piece,
    armour,
    wild,
    market,
    building,
    furnishings,
    dungeon,
    partition,
    draw,
    PI,
    D,
    TAU,
    clamp,
    sin,
    cos,
    bark,
    dark,
    oak,
    iron,
    gold,
    ivory,
    green,
    grey,
    wine,
    black,
  }
  function weapon(v) {
    if (drawExpansion(v, kit, true)) return
    let t = v.shape,
      c = v.color,
      a = v.accent || gold,
      i = v.variant || 0
    if (v.kind === 'light') return group(0, -0.16, 0, 0, 0, 0, () => lamp(v), 0.48)
    const h = ['spear', 'staff', 'scythe'].includes(t) ? 0.77 : t === 'dagger' ? 0.28 : 0.495
    group(
      0,
      0,
      0,
      0,
      0,
      0,
      () => {
        if (t === 'sword' || t === 'dagger') {
          cyl(bark, 0, -0.035, 0, 0.042, 0.211)
          bud(a, 0, -0.145, 0, 0.063, 0.079, 0.07)
          box(a, 0, 0.079, 0, 0.237, 0.048, 0.07)
          for (let j = 0; j < 3; j++) cyl(j === 1 ? a : tint(bark, 1.5), 0, -0.102 + 0.066 * j, 0, 0.048, 0.017)
          for (const sign of [-1, 1]) {
            limb(a, sign * 0.063, 0.084, 0, sign * 0.14, 0.124, 0, 0.04, 0.72)
            bud(gold, sign * 0.14, 0.124, 0, 0.039, 0.04, 0.038)
          }
          gem(gold, 0, 0.084, 0.039, 0.066, 0.075, 0.04)
          box(c, 0, 0.079 + h * 0.39, 0, 0.083, h * 0.78, 0.035)
          for (const sign of [-1, 1])
            panel(
              tint(c, sign > 0 ? 1.44 : 0.86),
              [0, 0.112, 0.028],
              [sign * 0.042, 0.109, 0.018],
              [sign * 0.042, 0.079 + h * 0.78, 0.018],
              [0, 0.079 + h * 0.78, 0.028],
            )
          gem(c, 0, 0.079 + h * 0.78, 0, 0.104, 0.222, 0.042)
          box(tint(c, 1.42), 0.03, 0.079 + h * 0.39, 0.019, 0.014, h * 0.78, 0.008)
          if (i % 2) for (let k of [-1, 1]) gem(a, k * 0.109, 0.106, 0, 0.043, 0.134, 0.06)
        } else if (t === 'bow' || t === 'crossbow') {
          group(
            0,
            t === 'bow' ? 0 : 0.058,
            0.013,
            0,
            0,
            t === 'bow' ? 0 : PI / 2,
            () => {
              for (let k of [-1, 1]) {
                beam(bark, 0, 0, 0.035, 0, 0.227 * k, 0.023, 0.036)
                beam(c, 0, 0.223 * k, 0.021, 0, 0.383 * k, -0.111, 0.026)
                beam(ivory, 0, 0.377 * k, -0.117, 0, 0, -0.146, 0.007)
              }
            },
            t === 'bow' ? 1 : 0.8,
          )
          cyl(bark, 0, 0, 0.033, 0.057, 0.163)
          for (const sign of [-1, 1]) cyl(a, 0, sign * 0.071, 0.033, 0.066, 0.023)
          if (t === 'bow') {
            beam(oak, 0, 0.009, -0.14, 0, 0.009, 0.304, 0.014)
            gem(iron, 0, 0.009, 0.305, 0.056, 0.119, 0.046, PI / 2)
          }
          if (t === 'crossbow') box(bark, 0, 0.041, 0.058, 0.057, 0.061, 0.422)
        } else {
          cyl(bark, 0, 0.136, 0, 0.044, h + 0.218, 1, 7)
          cyl(a, 0, 0.393, 0, 0.057, 0.034)
          for (let j = 0; j < 3; j++) cyl(j === 1 ? a : gold, 0, -0.104 + j * 0.107, 0, 0.051, 0.021)
          gem(a, 0, 0.025 - h * 0.5, 0, 0.067, 0.094, 0.062)
          if (t === 'hammer')
            for (const k of [-1, 1]) {
              box(a, k * 0.133, 0.42, 0, 0.036, 0.168, 0.156)
              gem(gold, 0, 0.42, k * 0.08, 0.104, 0.102, 0.04)
            }
          if (t === 'hammer') box(c, 0, 0.42, 0, 0.317, 0.153, 0.141)
          if (t === 'spear') gem(c, 0, 0.71, 0, 0.117, 0.342, 0.077)
          if (t === 'axe') {
            for (let k of i % 2 ? [-1, 1] : [1]) {
              box(c, 0.072 * k, 0.393, 0, 0.145, 0.118, 0.061)
              gem(c, 0.136 * k, 0.391, 0, 0.126, 0.314, 0.085)
            }
          }
          if (t === 'mace') {
            ball(c, 0, 0.429, 0, 0.173, 0.193, 0.176)
            for (let j = 0; j < 5; j++)
              gem(a, 0.083 * sin(j * 1.26), 0.436, 0.083 * cos(j * 1.26), 0.078, 0.139, 0.081)
          }
          if (t === 'staff') {
            ring(c, 0, 0.674, 0, 0.236)
            halo(() => gem(a, 0, 0.687, 0, 0.114, 0.19, 0.099))
          }
          if (t === 'scythe') {
            beam(c, 0, 0.622, 0, 0.283, 0.57, 0, 0.063)
            beam(c, 0.286, 0.575, 0, 0.426, 0.341, 0, 0.036)
          }
        }
      },
      0.858 + i * 0.044,
      0.893 + i * 0.038,
      0.936 + i * 0.022,
    )
  }
  function armour(v) {
    if (drawExpansion(v, kit, true)) return
    const t = v.shape,
      c = v.color,
      a = v.accent || gold,
      i = v.variant || 0
    if (['cloak', 'robes'].includes(t)) {
      const top = (k) => [k * 0.044, 0.076, -0.114 - 0.025 * cos(k * 0.39)]
      const hem = (k) => [k * 0.065, -0.557 + 0.027 * cos(k * 1.2), -0.292 + 0.029 * cos(k * 3)]
      for (let j = -4; j < 4; j++) {
        panel(j % 2 ? c : tint(c, 0.77), top(j), top(j + 1), hem(j + 1), hem(j))
        beam(a, ...hem(j), ...hem(j + 1), 0.017)
      }
      for (let k of [-4, 4]) beam(a, ...top(k), ...hem(k), 0.019)
      for (const k of [-1, 1]) limb(c, k * 0.154, 0.06, -0.105, k * 0.075, 0.05, 0.135, 0.095, 0.65)
    }
    if (t !== 'pauldrons' && t !== 'cloak') {
      ball(c, 0, -0.034, 0.031, 0.429, 0.367, 0.329)
      if (t === 'plate' || t === 'guard-mail' || t === 'leather') {
        for (let j = 0; j < 3; j++)
          cyl(tint(c, j % 2 ? 0.72 : 0.92), 0, -0.186 + j * 0.039, 0.025, 0.309 + j * 0.013, 0.057, 1.07, 12)
        for (let k of [-1, 1]) {
          beam(a, k * 0.143, 0.063, 0.123, 0, -0.014, 0.209, 0.021)
          limb(tint(c, 0.62), k * 0.108, 0.071, 0.156, k * 0.024, 0.144, 0.018, 0.037, 0.82)
        }
      }
      box(a, 0, -0.057, 0.182, 0.059, 0.185, 0.03)
      if (t === 'scale-mail' || t === 'chain')
        for (let j = 0; j < 3; j++)
          for (let k = -2; k <= 2; k++)
            bud(
              j % 2 ? c : tint(c, 1.29),
              k * 0.064,
              0.044 - 0.055 * j,
              0.171 - 0.012 * Math.abs(k),
              0.085,
              0.089,
              0.039,
            )
    }
    if (t !== 'robes')
      for (let k of [-1, 1]) {
        bud(c, k * 0.207, 0.043, 0, 0.165 + i * 0.014, 0.177 + i * 0.019, 0.235)
        box(a, k * 0.224, 0.034, 0.067, 0.07, 0.046, 0.097)
        if (t !== 'cloak') {
          cyl(a, k * 0.212, 0.03, 0, 0.215, 0.029, 0.94, 10, 0, 0, k * 0.24)
          for (const j of [-1, 1]) bud(gold, k * 0.22 + j * 0.042, 0.068, 0.103, 0.025, 0.028, 0.02)
        }
        if (i === 2 || i === 4) cone(a, k * 0.244, 0.165, 0, 0.084, 0.201, 0.088, 0, 0, -k * 0.288)
      }
    gem(a, 0, 0.042, 0.206, 0.113, 0.114, 0.045)
  }
  function wings(c, y, z, w, bat) {
    for (let k of [-1, 1])
      group(
        0.132 * k,
        y,
        z,
        0,
        -k * 0.292,
        0,
        () => {
          if (bat) {
            const wrist = [0.54 * k, 0.787, -0.11],
              root = [0, 0.06, -0.022],
              fingers = [[1.09 * k, 0.549, -0.218], [0.887 * k, 0.063, -0.168], [0.46 * k, -0.081, -0.198], root]
            limb(tint(c, 0.58), ...root, ...wrist, 0.104, 0.64)
            limb(ivory, ...wrist, 0.611 * k, 0.92, -0.117, 0.06, 0.02)
            for (let i = 0; i < 3; i++) {
              const f = fingers[i],
                g = fingers[i + 1],
                mid = [(f[0] + g[0]) / 2, (f[1] + g[1]) / 2 + 0.103, (f[2] + g[2]) / 2 + 0.04]
              limb(tint(c, 0.55), ...wrist, ...f, 0.063, 0.26)
              panel(tint(c, 0.71), wrist, f, mid)
              panel(tint(c, 0.9), wrist, mid, g)
            }
            return
          }
          for (let j = 0; j < 6; j++) {
            const x = k * (0.171 + 0.073 * j),
              h = 0.287 + 0.094 * j
            bud(
              j % 2 ? c : tint(c, 0.78),
              x,
              h - j * 0.102,
              -0.088,
              0.189,
              0.783 - j * 0.033,
              0.11,
              0,
              0,
              -k * (0.583 + 0.195 * j),
            )
            bud(tint(c, 1.18), x * 0.83, h - j * 0.119, -0.022, 0.147, 0.442, 0.104, 0, 0, -k * (0.48 + j * 0.185))
          }
        },
        w,
      )
  }
  function person(v) {
    const t = v.shape,
      i = v.variant || 0,
      pose = v.pose || 'stand',
      c = v.color,
      a = v.accent || gold,
      skin = v.skin || (v.kind === 'monster' ? (t === 'skeleton' ? ivory : t === 'elf' ? '#e7b891' : c) : '#d89b73'),
      hair = v.hair || dark
    const body = { slim: 0.83, broad: 1.21, stout: 1.31 }[v.body] || 1,
      head = clamp(v.headScale, 0.65, 1.4, 1)
    const equip = get(
        v.weapon || (['orc', 'minotaur', 'dwarf'].includes(t) ? 'axe' : t === 'skeleton' ? 'sword' : null),
      ),
      arm = get(v.armour)
    let hat =
      v.head ||
      (['orc', 'demon', 'imp', 'minotaur'].includes(t)
        ? 'horns'
        : ['zombie', 'troll', 'skeleton', 'cyclops'].includes(t)
          ? 'bald'
          : i % 2
            ? 'helm'
            : 'hair')
    let face =
      v.face || (t === 'dwarf' ? 'bearded' : ['troll', 'orc', 'goblin', 'minotaur'].includes(t) ? 'stern' : 'calm')
    const fitted = t === 'skeleton' ? ivory : v.arms === 'plate' ? iron : v.arms === 'bare' ? skin : c
    const paddle = swimming(pose),
      air = flying(pose),
      stretch = ['swim-up', 'dive', 'fly'].includes(pose)
    let sit = pose === 'sit',
      kneel = pose === 'kneel' || pose === 'land',
      run = pose === 'run',
      attack = pose === 'attack',
      h = sit ? 0.296 : kneel ? 0.251 : run ? 0.345 : 0.398
    function torso() {
      for (let k of [-1, 1]) {
        const boot =
          t === 'skeleton' ? ivory : v.legs === 'bare' ? skin : v.legs === 'greaves' ? iron : tint(bark, 0.64)
        const footZ =
          paddle || air
            ? -0.084 + k * (pose === 'dive' ? 0.025 : 0.127)
            : kneel
              ? k > 0
                ? 0.183
                : -0.216
              : run
                ? k * 0.235
                : sit
                  ? 0.217
                  : k * 0.054
        const kneeZ =
          paddle || air
            ? 0.04 + k * 0.057
            : kneel
              ? k > 0
                ? 0.194
                : 0.02
              : sit
                ? 0.217
                : run
                  ? 0.129 + k * 0.143
                  : 0.033
        let kneeY = kneel ? (k > 0 ? 0.258 : 0.069) : sit ? 0.25 : run ? 0.234 : 0.207
        limb(t === 'skeleton' ? ivory : tint(c, 0.48), k * 0.087, h + 0.066, 0, k * 0.101, kneeY, kneeZ, 0.146)
        limb(boot, k * 0.101, kneeY, kneeZ, k * 0.101, 0.069, footZ, 0.137)
        bud(boot, k * 0.101, kneeY, kneeZ, 0.13, 0.107, 0.141)
        if (v.legs !== 'bare') {
          box(dark, k * 0.102, 0.016, footZ + 0.041, 0.143, 0.032, 0.212)
          bud(tint(boot, 1.32), k * 0.102, 0.063, footZ + 0.103, 0.147, 0.096, 0.117)
          limb(
            v.legs === 'greaves' ? a : oak,
            k * 0.101,
            kneeY,
            kneeZ,
            k * 0.101,
            kneeY * 0.86 + 0.00966,
            kneeZ * 0.86 + footZ * 0.14,
            0.143,
            0.98,
          )
        }
        if (v.legs === 'bare') ball(boot, k * 0.102, 0.057, footZ + 0.044, 0.136, 0.12, 0.227)
        else box(boot, k * 0.102, 0.057, footZ + 0.04, 0.136, 0.108, 0.203)
        if (v.legs === 'greaves') bud(a, k * 0.104, kneeY, kneeZ + 0.059, 0.105, 0.118, 0.08)
      }
      const H = h + 0.281
      if (v.legs === 'robe' && !sit && !kneel) {
        cyl(c, 0, h * 0.55, 0, 0.555, h, 0.592, 14)
        cyl(a, 0, h * 0.132, 0, 0.554, 0.022, 0.971, 14)
        for (let j = 0; j < 10; j++) {
          const arc = j * TAU * 0.1
          limb(
            tint(c, 1.162),
            sin(arc) * 0.254,
            h * 0.154,
            cos(arc) * 0.254,
            sin(arc) * 0.159,
            h,
            cos(arc) * 0.159,
            0.033,
            0.38,
          )
        }
        panel(
          tint(c, 0.683),
          [-0.043, h, 0.181],
          [0.043, h, 0.181],
          [0.058, h * 0.15, 0.279],
          [-0.058, h * 0.15, 0.279],
        )
        gem(a, 0, h * 0.323, 0.275, 0.053, 0.074, 0.034)
      }
      ball(t === 'skeleton' ? dark : c, 0, h + 0.172, 0, 0.387, 0.486, 0.291)
      box(dark, 0, h + 0.038, 0, 0.36, 0.068, 0.282)
      box(a, 0, h + 0.038, 0.148, 0.074, 0.051, 0.021)
      box(dark, 0, h + 0.038, 0.162, 0.042, 0.027, 0.012)
      if (t !== 'skeleton') {
        box(bark, -0.17, h + 0.014, 0.081, 0.107, 0.112, 0.097)
        box(oak, -0.17, h + 0.052, 0.129, 0.113, 0.046, 0.023)
        bud(gold, -0.17, h + 0.033, 0.143, 0.022, 0.022, 0.02)
        cyl(a, 0, H + 0.103, 0.019, 0.257, 0.054, 0.88)
        if (!arm) {
          for (let j = 0; j < 3; j++) bud(a, 0, h + 0.123 + j * 0.059, 0.142, 0.029, 0.032, 0.024)
          for (const k of [-1, 1]) beam(a, k * 0.121, H + 0.073, 0.064, 0, H - 0.017, 0.151, 0.026)
        }
      }
      if (t === 'skeleton')
        for (let j = 0; j < 4; j++) box(ivory, 0, h + 0.128 + j * 0.052, 0.132, 0.307, 0.028, 0.028)
      if (arm) group(0, H, 0, 0, 0, 0, () => worn(arm, armour))
      if (['angel', 'demon', 'imp'].includes(t))
        wings(t === 'angel' ? ivory : v.color, H - 0.029, -0.141, 1, t !== 'angel')
      for (let k of [-1, 1]) {
        const hold = k === 1 && equip,
          cast = pose === 'cast',
          raised = cast || (pose === 'wave' && k === 1)
        const X = k * (stretch ? 0.12 : paddle || air ? 0.398 : attack ? 0.222 : raised ? 0.363 : 0.282),
          Y =
            H +
            (stretch
              ? 0.41
              : pose === 'swim'
                ? 0.18 * k
                : pose === 'float'
                  ? -0.041
                  : paddle
                    ? 0.055
                    : air
                      ? 0.17
                      : cast
                        ? 0.164
                        : raised
                          ? 0.259
                          : attack
                            ? 0.039
                            : hold
                              ? -0.09
                              : -0.241),
          Z = stretch
            ? 0.175
            : paddle || air
              ? 0.113
              : raised
                ? 0.161
                : attack
                  ? 0.397
                  : pose === 'guard'
                    ? 0.27
                    : hold
                      ? 0.253
                      : 0.093
        const ex = k * (stretch ? 0.234 : paddle || air ? 0.339 : raised ? 0.366 : 0.282),
          ey = H + (stretch ? 0.225 : paddle || air ? 0.035 : raised ? 0.099 : -0.129),
          ez = stretch ? 0.144 : attack ? 0.19 : 0.034
        limb(fitted, k * 0.159, H + 0.022, 0, ex, ey, ez, 0.163)
        bud(fitted, k * 0.202, H + 0.014, 0, 0.173, 0.182, 0.191)
        const sleeve = ['bracers', 'plate'].includes(v.arms) ? iron : fitted
        bud(sleeve, ex, ey, ez, 0.133, 0.136, 0.14)
        limb(sleeve, ex, ey, ez, X, Y, Z, 0.133, 0.69)
        if (v.arms !== 'bare')
          limb(
            a,
            X * 0.68 + ex * 0.32,
            Y * 0.68 + ey * 0.32,
            Z * 0.68 + ez * 0.32,
            X * 0.83 + ex * 0.17,
            Y * 0.83 + ey * 0.17,
            Z * 0.83 + ez * 0.17,
            0.118,
            0.97,
          )
        ball(skin, X, Y, Z, 0.136, 0.138, 0.148)
        bud(tint(skin, 0.9), X - k * 0.056, Y + 0.012, Z + 0.031, 0.057, 0.081, 0.064)
        if (hold) for (let j = -1; j <= 1; j++) bud(skin, X, Y + 0.033 * j, Z + 0.045, 0.112, 0.036, 0.064)
        if (hold)
          group(X, Y, Z, attack ? 1.08 : pose === 'guard' ? -0.114 : 0.138, 0, -0.281, () =>
            worn({ ...hold, on: v.on ?? hold.on }, weapon),
          )
        if (k < 0 && pose === 'guard')
          group(X, Y, Z + 0.074, PI / 2, 0, 0, () => {
            cyl(a, 0, 0, 0, 0.452, 0.043, 1, 8)
            cyl(c, 0, 0.024, 0, 0.383, 0.064, 1, 8)
            cyl(a, 0, 0.073, 0, 0.132, 0.063, 1, 8)
            for (let j = 0; j < 8; j++) {
              const ang = (j * PI) / 4
              bud(ivory, sin(ang) * 0.207, 0.028, cos(ang) * 0.207, 0.028, 0.025, 0.028)
              if (j % 2 === 0) beam(a, 0, 0.059, 0, 0.172 * sin(ang), 0.059, 0.172 * cos(ang), 0.019)
            }
            gem(iron, 0, 0.104, 0, 0.09, 0.053, 0.097)
          })
        if (cast && !hold) halo(() => gem(a, X, Y + 0.103, Z, 0.131, 0.175, 0.131))
      }
      const headY = h + 0.544
      group(
        0,
        headY,
        0.02,
        paddle || air ? (pose === 'swim' ? -0.81 : pose === 'float' ? 0.41 : -0.38) : 0,
        0,
        0,
        () => {
          const eyeSpace = clamp(v.eyeSpacing, 0.7, 1.3, 1),
            size = clamp(v.noseScale, 0.5, 1.7, 1),
            length = clamp(v.hairLength, 0.3, 1.6, 1)
          if (hat === 'hood' || hat === 'helm') {
            piece('orb', hat === 'helm' ? iron : c, 0, 0.024, -0.035, 0.526, 0.54, 0.49)
            ball(tint(c, 0.43), 0, -0.006, 0.092, 0.44, 0.449, 0.15)
            for (let k of [-1, 1]) {
              bud(hat === 'hood' ? c : iron, k * 0.192, -0.017, 0.128, 0.086, 0.302, 0.12, 0, 0, -k * 0.108)
              limb(hat === 'hood' ? tint(c, 1.32) : a, k * 0.198, 0.112, 0.142, k * 0.17, -0.127, 0.169, 0.034, 0.8)
            }
            if (hat === 'hood') {
              for (let k of [-1, 1]) {
                limb(tint(c, 1.36), 0, 0.19, 0.196, k * 0.192, 0.121, 0.144, 0.061, 0.86)
                bud(tint(c, 0.74), k * 0.099, -0.151, 0.117, 0.258, 0.098, 0.172, 0, 0, k * 0.18)
              }
              gem(a, 0, -0.194, 0.204, 0.076, 0.094, 0.044)
            }
          }
          piece('orb', skin, 0, 0, 0.039, 0.421, 0.429, 0.398)
          for (let k of [-1, 1])
            if (!['hood', 'helm'].includes(hat)) {
              bud(skin, k * 0.195, -0.011, 0.04, 0.085, 0.115, 0.075)
              bud(tint(skin, 0.72), k * 0.207, -0.013, 0.071, 0.031, 0.056, 0.02)
            }
          if (!['hood', 'helm', 'bald'].includes(hat)) {
            ball(hair, 0, 0.122, -0.014, 0.461, 0.246, 0.44)
            for (let j = 0; j < 7; j++) {
              const angle = (j - 3) * 0.46
              bud(
                tint(hair, j % 2 ? 0.81 : 1.16),
                sin(angle) * 0.19,
                0.095 - 0.074 * length,
                -cos(angle) * 0.17,
                0.141,
                (0.252 + 0.017 * cos(3 * j)) * length + 0.048,
                0.135,
                0.106,
                angle,
              )
            }
            for (let k of [-1, 1]) bud(hair, k * 0.126, 0.124, 0.112, 0.218, 0.15, 0.178, 0, 0, k * 0.382)
          }
          if (hat === 'helm') {
            box(iron, 0, 0.093, 0.186, 0.411, 0.092, 0.065)
            box(a, 0, 0.028, 0.233, 0.04, 0.172, 0.047)
            for (const k of [-1, 1])
              for (let j = 0; j < 2; j++) bud(gold, (0.099 + j * 0.068) * k, 0.097, 0.221, 0.027, 0.023, 0.021)
            for (let j = 0; j < 6; j++)
              bud(
                tint(c, j % 2 ? 1.1 : 0.87),
                0,
                0.269 - 0.046 * j,
                0.116 - j * 0.069,
                0.099,
                0.217,
                0.169,
                j * -0.349,
              )
            beam(a, 0, 0.12, 0.206, 0, 0.271, 0.038, 0.035)
          }
          if (hat === 'crown') {
            cyl(gold, 0, 0.188, 0, 0.442, 0.099, 1.072)
            for (let j = 0; j < 6; j++)
              cone(gold, 0.187 * sin((j * PI) / 3), 0.277, 0.187 * cos((j * PI) / 3), 0.111, 0.161, 0.095)
          }
          if (hat === 'hat') {
            cyl(c, 0, 0.159, 0, 0.634, 0.056, 0.935)
            cone(c, 0.023, 0.342, 0, 0.471, 0.448, 0.47, 0, 0, -0.166)
            cyl(a, 0, 0.211, 0, 0.429, 0.064, 0.917)
          }
          if (t === 'cyclops') ball(black, 0, 0.016, 0.225, 0.126, 0.111, 0.064)
          for (let k of [-1, 1]) {
            if (hat === 'horns' || t === 'minotaur') {
              cone(ivory, k * 0.211, 0.197, 0, 0.142, 0.318, 0.124, 0, 0, -k * 0.568)
            }
            if (t === 'elf' || t === 'goblin') gem(skin, k * 0.205, 0.043, 0, 0.102, 0.263, 0.1, 0, 0, -k * 1.096)
            if (t !== 'cyclops') {
              let x = k * 0.083 * eyeSpace
              const front = 0.039 + 0.199 * Math.sqrt(1 - (x / 0.211) ** 2)
              ball('#fae9cb', x, 0.01, front - 0.003, 0.067, 0.057, 0.034)
              ball(v.eyeColor || black, x, 0.01, front + 0.01, 0.041, 0.052, 0.02)
              bud(black, x - 0.001, 0.011, front + 0.019, 0.02, 0.038, 0.011)
              bud('#fff9e8', x + 0.006, 0.022, front + 0.026, 0.012, 0.012, 0.008)
              box(
                hair,
                x,
                0.063,
                front - 0.001,
                0.075,
                0.017,
                0.023,
                0,
                0,
                k * ((face === 'stern' ? 0.27 : 0) + clamp(v.browTilt, -1, 1, 0) * 0.241),
              )
            }
            if (face === 'smiling') box(dark, k * 0.027, -0.085, 0.219, 0.055, 0.012, 0.018, 0, 0, k * 0.25)
            if (t === 'orc' || t === 'vampire')
              cone(ivory, k * 0.055, -0.091, 0.218, 0.042, 0.085, 0.032, t === 'vampire' ? PI : 0)
          }
          if (t === 'skeleton') {
            for (let k of [-1, 1]) {
              ball(black, k * 0.079, 0.02, 0.217, 0.127, 0.144, 0.055)
              halo(() => bud('#acffd5', k * 0.081, 0.022, 0.246, 0.036, 0.034, 0.021))
            }
            box(dark, 0, -0.095, 0.217, 0.18, 0.067, 0.033)
            for (let j = -2; j <= 2; j++) box(ivory, j * 0.034, -0.094, 0.237, 0.028, 0.057, 0.023)
            gem(dark, 0, -0.044, 0.245, 0.048, 0.059, 0.048)
          }
          if (face === 'scarred') box(wine, -0.077, -0.014, 0.224, 0.016, 0.174, 0.014, 0, 0, 0.418)
          if (face === 'bearded')
            for (let j = -3; j <= 3; j++)
              bud(
                tint(hair, j % 2 ? 0.86 : 1.16),
                j * 0.045,
                -0.151 + 0.012 * Math.abs(j),
                0.156 - 0.018 * Math.abs(j),
                0.085,
                0.216,
                0.098,
                0,
                0,
                j * 0.101,
              )
          if (face !== 'smiling') box(black, 0, -0.083, 0.222, 0.073 * clamp(v.mouthScale, 0.5, 1.6, 1), 0.012, 0.015)
          if (t !== 'skeleton') bud(tint(skin, 0.799), 0, -0.033, 0.237, 0.042 * size, 0.056 * size, 0.046 * size)
        },
        head,
      )
    }
    let monsterScale = ['giant', 'troll', 'cyclops'].includes(t)
      ? 1.48
      : ['dwarf', 'goblin', 'imp'].includes(t)
        ? 0.78
        : 1
    group(
      0,
      pose === 'prone' ? 0.29 : 0,
      pose === 'prone' ? -h * 0.96 : 0,
      pose === 'prone' ? PI / 2 : 0,
      0,
      0,
      torso,
      body * monsterScale,
      monsterScale * (v.body === 'stout' ? 0.908 : 1),
      monsterScale,
    )
  }
  function beast(v) {
    const t = v.shape,
      c = v.color,
      a = v.accent || gold,
      i = v.variant || 0,
      b = tint(c, 0.54),
      l = tint(c, 1.35),
      attack = v.pose === 'attack',
      lying = v.pose === 'prone',
      up = v.pose === 'cast' || v.pose === 'wave',
      phase = attack ? 0.35 : up ? 0.49 : 0
    const eyes = (y, z, width = 0.117) => {
      for (let k of [-1, 1]) {
        bud(black, width * k, y, z - 0.015, 0.103, 0.091, 0.061)
        halo(() => bud(v.eyeColor || '#ffe29b', width * k, y, z + 0.011, 0.056, 0.055, 0.035))
      }
    }
    if (t === 'golem') {
      for (let k of [-1, 1]) {
        box(b, k * 0.164, 0.19, 0, 0.213, 0.388, 0.239)
        box(c, k * 0.182, 0.089, 0.051, 0.256, 0.178, 0.344)
        box(c, k * 0.164, 0.311, 0.029, 0.236, 0.179, 0.294)
        box(b, k * 0.156, 0.448, 0, 0.181, 0.199, 0.217)
        beam(b, k * 0.397, 0.867, 0, k * 0.523, 0.48 + phase, phase, 0.185)
        piece('rock', l, k * 0.402, 0.918, 0.012, 0.468, 0.421, 0.492)
        cyl(b, k * 0.417, 0.765, 0.03, 0.343, 0.081, 0.963, 8)
        box(l, k * 0.53, 0.525 + phase, phase + 0.159, 0.198, 0.113, 0.029)
        gem(a, k * 0.53, 0.525 + phase, phase + 0.176, 0.083, 0.084, 0.051)
        box(l, k * 0.18, 0.083, 0.227, 0.153, 0.062, 0.034)
        for (let j = 0; j < 2; j++)
          beam(
            gold,
            k * (0.244 + 0.055 * j),
            0.94 - 0.067 * j,
            0.18,
            k * (0.177 + 0.036 * j),
            0.844 - 0.063 * j,
            0.245,
            0.038,
          )
        box(c, k * 0.528, 0.477 + phase, phase, 0.293, 0.29, 0.308)
        for (let j = -1; j < 2; j++) box(b, k * 0.529 + j * 0.081, 0.329 + phase, phase + 0.07, 0.072, 0.161, 0.192)
        if (!i || i === 2) bud(green, k * 0.419, 1.043, -0.068, 0.321, 0.176, 0.369)
      }
      box(b, 0, 0.696, 0, 0.515, 0.414, 0.382)
      ball(c, 0, 0.868, 0, 0.816, 0.577, 0.529)
      box(b, 0, 1.151, 0.014, 0.434, 0.291, 0.381)
      box(l, 0, 1.297, -0.027, 0.441, 0.121, 0.412)
      box(c, 0, 1.076, 0.162, 0.298, 0.11, 0.112)
      for (let j of [-1, 1]) {
        box(l, j * 0.109, 1.249, 0.202, 0.212, 0.061, 0.078, 0, 0, j * 0.196)
        box(c, j * 0.161, 1.129, 0.209, 0.086, 0.126, 0.05, 0, 0, j * 0.163)
      }
      eyes(1.183, 0.214, 0.096)
      gem(gold, 0, 0.799, 0.236, 0.284, 0.368, 0.13)
      halo(() => gem(a, 0, 0.804, 0.293, 0.161, 0.229, 0.076))
      for (let j = -1; j <= 1; j++)
        gem(i === 0 ? green : a, j * 0.083, 1.375, 0, 0.138, 0.17 + (j + 1) * 0.055, 0.138, 0, 0, -j * 0.6)
    } else if (['eye', 'orb', 'ooze', 'cube', 'spirit', 'fungus', 'ent', 'plant'].includes(t)) {
      if (t === 'eye' || t === 'orb') {
        ball(c, 0, 0.753, 0, 0.921, 0.951, 0.872)
        ball(ivory, 0, 0.741, 0.339, 0.639, 0.648, 0.271)
        ball(a, 0, 0.741, 0.448, 0.379, 0.392, 0.087)
        ball(black, 0, 0.737, 0.481, 0.161, 0.364, 0.047)
        bud(ivory, 0.049, 0.817, 0.512, 0.063, 0.069, 0.049)
        for (let j = 0; j < 6 + (i % 4); j++) {
          let x = 0.57 * sin((j * TAU) / (6 + (i % 4))),
            y = 0.596 * cos((j * TAU) / (6 + (i % 4)))
          if (t === 'eye') {
            beam(b, x * 0.46, 0.75 + y * 0.46, 0, x, 0.752 + y, 0.114, 0.105)
            ball(l, x, 0.754 + y, 0.123, 0.192, 0.192, 0.192)
            bud(ivory, x, 0.754 + y, 0.202, 0.122, 0.114, 0.059)
            bud(black, x, 0.754 + y, 0.23, 0.047, 0.082, 0.022)
          } else gem(a, x, 0.75 + y, 0, 0.139, 0.212, 0.14)
        }
      } else if (t === 'ooze' || t === 'cube') {
        if (t === 'cube') box(c, 0, 0.441, 0, 0.881, 0.881, 0.881)
        else {
          ball(c, 0, 0.338, 0, 1.124, 0.788, 1.227)
          for (let j = 0; j < 7; j++)
            ball(j % 2 ? b : c, 0.486 * sin(j * 0.898), 0.128, 0.48 * cos(j * 0.898), 0.421, 0.267, 0.45)
        }
        for (let j = 0; j < 5; j++)
          bud(
            l,
            0.278 * cos(j * 1.26),
            t === 'cube' ? 0.882 : 0.643 + 0.067 * sin(j),
            0.17 * sin(j * 1.26),
            0.211,
            0.186,
            0.184,
          )
        eyes(0.351, t === 'cube' ? 0.448 : 0.579, 0.19)
      } else if (t === 'spirit') {
        for (let j = 0; j < 7; j++)
          bud(j % 2 ? c : l, sin(j) * 0.094, j * 0.145 + 0.114, 0, 0.14 + j * 0.076, 0.373, 0.14 + j * 0.069)
        for (let k of [-1, 1]) gem(a, k * 0.421, 0.692 + phase, 0.11, 0.266, 0.57, 0.248, 0, 0, -0.3 * k)
        for (let k of [-1, 1]) {
          limb(l, k * 0.139, 0.782, 0.011, k * 0.393, 0.641 + phase, 0.083, 0.129, 0.52)
          cone(k === 1 ? l : b, 0.14 * k, 1.145, -0.026, 0.193, 0.513, 0.209, -0.369, 0, -k * 0.306)
          bud(a, 0.253 * k, 1.123, -0.049, 0.061, 0.157, 0.051, -0.409)
        }
        eyes(0.94, 0.245)
      } else {
        for (let k of [-1, 1]) {
          beam(b, k * 0.1, 0.45, 0, k * 0.182, 0.067, 0, 0.14)
          beam(green, k * 0.12, 0.36, 0, k * 0.46, 0.58 + phase, 0, 0.12)
          bud(c, k * 0.48, 0.69 + phase, 0, 0.245, 0.31, 0.27)
        }
        if (t === 'fungus') {
          wild({ ...v, shape: 'mushroom' })
          cyl(ivory, 0, 0.456, 0, 0.45, 0.671, 0.79)
          ball(c, 0, 0.883, 0, 1.067, 0.57, 0.973)
          eyes(0.548, 0.207)
        }
        if (t === 'ent') {
          wild({ ...v, shape: 'oak', color: green })
          cyl(bark, 0, 0.648, 0, 0.461, 0.862)
          eyes(0.828, 0.218)
        }
        if (t === 'plant') {
          ball(b, 0, 0.48, 0, 0.51, 0.73, 0.472)
          for (let j = 0; j < 6; j++)
            bud(l, 0.264 * sin(j * 1.047), 0.917 + 0.29 * cos(j * 1.047), 0, 0.239, 0.39, 0.223, 0, 0, j * -1.047)
          ball(a, 0, 0.914, 0.127, 0.394, 0.414, 0.231)
          eyes(0.925, 0.229)
        }
      }
    } else if (['spider', 'beetle'].includes(t)) {
      ball(c, 0, 0.344, -0.147, 0.673, 0.61, 0.8)
      ball(b, 0, 0.277, 0.317, 0.414, 0.423, 0.426)
      for (let k of [-1, 1]) {
        cone(ivory, k * 0.081, 0.19, 0.518, 0.069, 0.197, 0.079, 2.77)
        bud(black, k * 0.061, 0.388, 0.49, 0.044, 0.05, 0.044)
        gem(v.accent || wine, k * 0.092, 0.62, -0.049, 0.129, 0.102, 0.221, 0.165)
      }
      eyes(0.306, 0.493)
      for (let k of [-1, 1])
        for (let j = 0; j < 4; j++) {
          let z = j * 0.241 - 0.382,
            x = (0.587 + 0.083 * sin(j)) * k
          limb(b, 0, 0.331, z * 0.71, x, 0.491, z, 0.088, 0.671)
          bud(tint(c, 0.83), x, 0.491, z, 0.102, 0.101, 0.101)
          limb(c, x, 0.491, z, x * 1.243, 0, z * 1.344, 0.076, 0.18)
        }
      if (t === 'beetle') for (let k of [-1, 1]) bud(a, k * 0.167, 0.487, -0.137, 0.389, 0.421, 0.751)
    } else if (t === 'worm') {
      for (let j = 0; j < 12; j++)
        ball(
          j % 2 ? b : c,
          0.233 * sin(0.569 * j),
          0.115 + Math.max(0, j - 5) * 0.132,
          0.351 * cos(0.572 * j),
          0.227 + j * 0.017,
          0.282,
          0.359,
        )
      for (let k of [-1, 1]) {
        cone(ivory, k * 0.073, 0.801, 0.531, 0.042, 0.13, 0.051, PI)
        beam(l, k * 0.081, 0.954, 0.435, k * 0.141, 0.975, 0.362, 0.045)
      }
      eyes(0.918, 0.496, 0.098)
    } else if (t === 'owl' || t === 'bat') {
      ball(c, 0, 0.624, 0, 0.534, 0.743, 0.547)
      ball(l, 0, 0.914, 0.065, 0.587, 0.48, 0.457)
      for (let k of [-1, 1]) {
        bud(t === 'bat' ? b : ivory, k * 0.112, 0.938, 0.249, 0.234, 0.254, 0.103)
        ball(t === 'bat' ? a : gold, k * 0.112, 0.951, 0.292, 0.143, 0.154, 0.056)
        ball(black, k * 0.112, 0.951, 0.319, 0.089, 0.102, 0.027)
        bud(ivory, k * 0.112 + 0.02, 0.971, 0.334, 0.032, 0.034, 0.019)
        limb(b, k * 0.038, 1.05, 0.305, k * 0.26, 1.14, 0.125, 0.061, 0.72)
        for (let j = -1; j <= 1; j++) bud(gold, 0.108 * k + 0.035 * j, 0.329, 0.149, 0.045, 0.082, 0.182, -0.277)
      }
      if (t === 'bat') {
        bud(b, 0, 0.821, 0.29, 0.149, 0.066, 0.089)
        for (let k of [-1, 1]) cone(ivory, 0.041 * k, 0.786, 0.291, 0.045, 0.106, 0.033, PI)
      } else gem(gold, 0, 0.834, 0.296, 0.138, 0.211, 0.14)
      wings(c, 0.456, -0.095, 1, t === 'bat')
      for (let k of [-1, 1]) cone(c, 0.213 * k, 1.133, 0, 0.151, 0.289, 0.227)
    } else {
      // Quadruped proportions, gait, joints and muzzle depend on anatomy.
      const dragon = ['dragon', 'drake', 'wyvern'].includes(t)
      const heavy = ['bear', 'bull', 'boar', 'lion', 'dragon', 'griffin'].includes(t)
      const horse = t === 'horse' || t === 'pegasus',
        deer = t === 'stag',
        hooves = horse || deer || t === 'bull' || t === 'boar'
      const legs = horse || deer ? 0.52 : t === 'boar' ? 0.233 : heavy ? 0.346 : 0.312
      const radius = heavy ? 0.328 : horse ? 0.277 : 0.239,
        fy = legs + 0.197,
        fur = dragon ? l : ivory
      const feather = t === 'griffin',
        cat = t === 'lion',
        canine = t === 'fox' || t === 'wolf'
      ball(c, 0, fy, 0, radius * 2.19, radius * 1.91, 1.059)
      ball(tint(c, 1.256), 0, fy - 0.09, 0.029, radius * 1.6, radius * 1.364, 0.769)
      for (const k of [-1, 1])
        for (const j of [-1, 1]) {
          const x = radius * 0.671 * k,
            z = j * 0.296,
            step = swimming(v.pose)
              ? k * j * 0.162 - 0.072
              : flying(v.pose)
                ? -0.163
                : v.pose === 'run'
                  ? k * j * 0.186
                  : k * j * 0.031,
            ankle = z + step
          const knee = z + step * 0.532 + (j > 0 ? 0.046 : -0.084),
            H = legs * (swimming(v.pose) ? 0.831 : flying(v.pose) ? 0.775 : 0.584),
            width = radius * (hooves ? 0.432 : 0.556)
          bud(j > 0 ? c : tint(c, 0.884), x, fy - 0.043, z, 0.254 + 0.09 * Number(heavy), legs + 0.095, 0.337)
          limb(c, x, fy, z, x, H, knee, width * 1.32, 0.702)
          bud(b, x, H, knee, width * 0.93, width, 0.121)
          limb(b, x, H, knee, x, 0.073, ankle, width * 0.783, 0.73)
          if (hooves) cyl(black, x, 0.055, ankle + 0.023, 0.136, 0.113, 0.741, 8, 0.165)
          else {
            bud(c, x, 0.079, ankle + 0.041, 0.185, 0.139, 0.248)
            for (let toe = -1; toe <= 1; toe++) {
              bud(tint(c, 1.16), x + 0.044 * toe, 0.057, ankle + 0.13, 0.063, 0.085, 0.087)
              if (dragon || feather || t === 'bear')
                cone(ivory, x + 0.045 * toe, 0.042, ankle + 0.183, 0.039, 0.104, 0.037, PI / 2 + 0.226)
            }
          }
        }
      if (['pegasus', 'dragon', 'wyvern', 'griffin'].includes(t))
        wings(t === 'pegasus' ? ivory : c, legs + 0.318, -0.147, t === 'wyvern' ? 1.336 : 1.123, dragon)
      const y = fy + (dragon ? 0.495 : horse || deer ? 0.468 : t === 'boar' ? 0.083 : 0.249) + (attack ? -0.057 : 0)
      const z = (horse || deer ? 0.472 : dragon ? 0.613 : 0.546) + (attack ? 0.114 : 0)
      const face = feather ? ivory : c
      const reach = horse || deer ? 0.296 : dragon ? 0.334 : feather ? 0.248 : t === 'bear' ? 0.16 : 0.213
      const snoutY = y - (horse ? 0.165 : deer ? 0.134 : 0.083)
      limb(c, 0, fy, 0.222, 0, y, z, radius * 1.684, 0.745)
      ball(face, 0, y, z, horse || deer ? 0.382 : 0.486, 0.482, 0.483)
      if (cat || feather || canine || horse) {
        const m = feather ? ivory : horse || cat ? b : fur
        if (horse) {
          for (let j = 0; j < 8; j++)
            bud(j % 2 ? b : tint(c, 0.33), 0, fy + 0.174 + j * 0.068, 0.142 + j * 0.039, 0.143, 0.193, 0.198, 0.168)
        } else {
          for (let j = -4; j <= 4; j++) {
            const ang = j * (cat ? 0.671 : 0.438)
            const d = cat ? 0.275 : 0.194
            bud(
              tint(m, 1 + 0.126 * sin(j * 5)),
              d * sin(ang),
              y - d * cos(ang),
              z - 0.084,
              0.215,
              cat ? 0.335 : 0.266,
              0.243,
              0,
              0,
              ang,
            )
          }
        }
      }
      if (feather) {
        bud(gold, 0, y - 0.061, z + 0.223, 0.218, 0.137, 0.25)
        cone(gold, 0, y - 0.129, z + 0.304, 0.076, 0.142, 0.09, 2.804)
      } else {
        const jaw = canine ? ivory : dragon ? c : t === 'boar' ? b : l
        if (horse || deer) limb(l, 0, y, z + 0.082, 0, snoutY, z + reach, 0.278, 0.694)
        ball(
          jaw,
          0,
          snoutY,
          z + reach,
          horse || deer ? 0.243 : dragon ? 0.348 : 0.294,
          dragon ? 0.182 : 0.196,
          dragon ? 0.333 : 0.259,
          horse ? 0.39 : 0,
        )
        if (dragon) {
          bud(black, 0, snoutY - 0.046, z + reach + 0.031, 0.311, 0.094, 0.293)
          bud(l, 0, snoutY - 0.106, z + reach - 0.032, 0.323, 0.118, 0.371, -0.19)
          for (let k of [-1, 1]) {
            for (let j = 0; j < 3; j++)
              cone(
                ivory,
                k * (0.142 - 0.018 * j),
                snoutY - 0.069,
                z + reach - 0.022 + 0.051 * j,
                0.035,
                0.066,
                0.037,
                3.251,
              )
            bud(b, k * 0.08, snoutY + 0.044, z + reach + 0.119, 0.063, 0.049, 0.058)
            for (let j = 0; j < 3; j++)
              gem(a, 0.215 * k, y + 0.03 * j, z + 0.072 - 0.076 * j, 0.104, 0.233, 0.136, -0.47, 0, -k * 0.765)
          }
        } else if (hooves) {
          if (t === 'bull' || t === 'boar') bud('#bb7764', 0, snoutY, z + reach + 0.097, 0.244, 0.133, 0.106)
          for (const k of [-1, 1]) bud(black, k * 0.054, snoutY + 0.012, z + reach + 0.124, 0.049, 0.052, 0.056)
          if (t === 'bull') ring(gold, 0, snoutY - 0.064, z + reach + 0.166, 0.114)
        } else {
          bud(black, 0, snoutY + 0.044, z + reach + 0.11, 0.119, 0.076, 0.074)
          for (let k of [-1, 1])
            beam(b, 0, snoutY - 0.037, z + reach + 0.127, k * 0.077, snoutY - 0.045, z + reach + 0.101, 0.014)
        }
      }
      for (let k of [-1, 1]) {
        const x = (deer || horse ? 0.115 : 0.13) * k,
          Z = z + (horse || deer ? 0.161 : 0.195)
        ball(black, x, y + 0.034, Z, 0.072, 0.087, 0.059)
        if (dragon || feather) halo(() => bud(v.eyeColor || gold, x, y + 0.029, Z + 0.026, 0.048, 0.053, 0.023))
        bud(ivory, x + 0.009, y + 0.054, Z + 0.029, 0.021, 0.022, 0.018)
        if (canine || dragon || feather || cat)
          limb(dragon ? b : l, x * 0.56, y + 0.073, Z + 0.018, x * 1.53, y + 0.135, Z - 0.089, 0.053, 0.85)
        if (t === 'bear') {
          ball(c, k * 0.181, y + 0.179, z - 0.043, 0.181, 0.198, 0.118)
          bud(b, k * 0.18, y + 0.181, z + 0.014, 0.105, 0.115, 0.031)
        } else if (!feather && !dragon) {
          const H = canine ? 0.344 : horse ? 0.224 : 0.177
          cone(t === 'fox' ? b : c, k * 0.158, y + 0.199, z - 0.059, 0.169, H, 0.152, 0, 0, -k * 0.306)
          cone(b, k * 0.158, y + 0.195, z - 0.019, 0.095, H * 0.653, 0.094, 0, 0, -k * 0.306)
        }
        if (t === 'bull' || deer || dragon) {
          const X = deer ? 0.287 : t === 'bull' ? 0.398 : 0.289
          limb(ivory, k * 0.115, y + 0.14, z - 0.073, k * X, y + 0.282, z - 0.174, 0.117, 0.559)
          limb(
            ivory,
            k * X,
            y + 0.282,
            z - 0.174,
            k * (X + 0.064),
            y + (deer ? 0.538 : 0.469),
            z + (dragon ? -0.418 : -0.116),
            0.072,
            0.047,
          )
          if (deer)
            for (let j = 0; j < 3; j++)
              limb(
                ivory,
                k * (0.186 + j * 0.06),
                y + 0.174 + j * 0.081,
                z - 0.087 - j * 0.026,
                k * (0.265 + j * 0.073),
                y + 0.343 + j * 0.073,
                z + 0.074,
                0.041,
                0.068,
              )
        }
        if (t === 'boar') limb(ivory, k * 0.104, y - 0.118, z + 0.244, k * 0.184, y + 0.057, z + 0.316, 0.071, 0.08)
      }
      if (dragon) {
        for (let j = 0; j < 8; j++) {
          const w = 0.315 - j * 0.036
          bud(c, 0.173 * sin(j * 0.564), fy - 0.017 - j * 0.029, -0.392 - j * 0.108, w, w, 0.291)
          cone(a, 0.173 * sin(j * 0.564), fy + 0.196 - j * 0.047, -0.392 - j * 0.108, 0.119, 0.224, 0.133, -0.406)
        }
        for (let j = 0; j < 5; j++)
          cone(a, 0, y + 0.163 - j * 0.071, z - 0.132 - j * 0.094, 0.119, 0.192, 0.145, -0.572)
      } else if (horse) {
        for (let j = -1; j <= 1; j++) bud(b, j * 0.056, fy - 0.166, -0.585, 0.106, 0.657, 0.178, 0.344, 0, -j * 0.105)
      } else if (t !== 'bear') {
        const thick = t === 'fox' ? 0.264 : 0.144
        bud(c, 0, fy + 0.09, -0.634, thick, thick, 0.502, 0.44)
        bud(t === 'fox' ? ivory : b, 0, fy + 0.196, -0.854, thick * 0.786, thick * 0.803, 0.272, 0.53)
      }
    }
    const gear = get(v.weapon),
      suit = get(v.armour)
    if (gear) group(0.394, 0.496 + phase, 0.296, 0, 0, -0.147, () => worn(gear, weapon), 0.92)
    if (suit) group(0, 0.624, 0, 0, 0, 0, () => worn(suit, armour), 1.8, 1.35, 1.68)
  }
  function actor(v) {
    const t = v.shape,
      human = [
        'humanoid',
        'elf',
        'goblin',
        'orc',
        'minotaur',
        'dwarf',
        'skeleton',
        'zombie',
        'vampire',
        'angel',
        'imp',
        'demon',
        'giant',
        'troll',
        'cyclops',
      ].includes(t)
    const w = clamp(v.widthScale, 0.5, 2, 1),
      h = clamp(v.heightScale, 0.5, 2, 1),
      z = human ? 1 : 0.9
    const y = human ? 1 : v.pose === 'prone' ? 0.365 : v.pose === 'sit' || v.pose === 'kneel' ? 0.687 : 1
    group(0, 0, 0, 0, 0, 0, () => (human ? person(v) : beast(v)), w, h * y, z)
  }
  function assemble(v, depth) {
    if (!Array.isArray(v.parts) || !v.parts.length || depth > 12) return
    const tree = new Map(),
      moving = [v.pose || 'stand', v.open ? 'open' : 'closed', v.on === false ? 'off' : 'on']
    for (const [arr, isSocket] of [
      [v.sockets || [], true],
      [v.parts, false],
    ])
      for (const p of arr) {
        let parent = p.parent || p.socket || ''
        if (!tree.has(parent)) tree.set(parent, [])
        tree.get(parent).push([p, isSocket])
      }
    function branch(id, level) {
      if (level > 50 || count > 900) return
      for (const [part, isSocket] of tree.get(id) || []) {
        if (
          (part.pose && part.pose !== 'all' && !moving.includes(part.pose)) ||
          (part.state && part.state !== 'all' && !moving.includes(part.state)) ||
          part.hidden
        )
          continue
        const P = Object.assign({}, part, ...moving.map((k) => part.poses?.[k] || {}))
        group(
          +P.x || 0,
          +P.y || 0,
          +P.z || 0,
          (P.rx || 0) * D,
          (P.ry || 0) * D,
          (P.rz || 0) * D,
          () => {
            if (!isSocket) {
              if (P.asset) {
                const linked = get(P.asset)
                if (linked)
                  draw(
                    {
                      ...linked,
                      ...(v.pose ? { pose: v.pose } : {}),
                      ...(v.open != null ? { open: v.open } : {}),
                      ...(v.on != null ? { on: v.on } : {}),
                    },
                    depth + 1,
                  )
              } else
                piece(
                  P.shape || 'box',
                  P.color || v.color,
                  0,
                  0,
                  0,
                  P.w ?? P.sx ?? 0.25,
                  P.h ?? P.sy ?? 0.25,
                  P.d ?? P.sz ?? 0.25,
                )
            }
            if (part.id) branch(part.id, level + 1)
          },
          clamp(P.scale, 0.001, 1000, 1),
        )
      }
    }
    branch('', 0)
  }
  function draw(v, depth = 0) {
    if (depth > 12 || count > 900) return
    const i = Math.trunc(clamp(v.variant, 0, 99, 0)),
      t = v.shape,
      k = v.kind
    v = { ...v, color: hex(v.color), variant: i }
    if (t !== 'custom' && t !== 'assembly') {
      if (drawFauna(v, kit) || drawExpansion(v, kit, false)) return assemble(v, depth)
      if (k === 'hero' || k === 'monster' || k === 'pose') actor(v)
      else if (k === 'wall' || k === 'roof') partition(v)
      else if (k === 'light')
        group(0, 0, 0, 0, 0, 0, () => lamp(v), 1 + 0.032 * (i % 10), i >= 10 ? 1.27 : 1, 1 + 0.04 * (i % 10))
      else if (k === 'weapon') group(0, 0.25, 0, 0, 0, 0, () => weapon(v))
      else if (k === 'armour') group(0, 0.23, 0, 0, 0, 0, () => armour(v))
      else if (k === 'terrain') box(v.color, 0, 0.045, 0, 1, 0.09, 1)
      else if (k === 'effect') fire(v.color, 0, 0.42, 0, 0.82)
      else if (k === 'prop') {
        const f =
          {
            Wilds: wild,
            Geology: wild,
            Furnishings: furnishings,
            Market: market,
            Buildings: building,
            Adventure: dungeon,
          }[propFamily.get(t) || v.family] || market
        const w = [1, 0.89, 1.31, 1.41, 0.98, 1.27, 0.79, 0.75, 1.25, 1.38][i] || 1,
          h = [1, 1.44, 0.91, 1.37, 0.63, 1.16, 1.26, 0.72, 1.58, 1.28][i] || 1
        const u = t === 'sapling' ? 0.51 : 1
        const angle = t === 'bridge' ? (v.angle ?? (v.open ? 72 : 0)) * D : 0
        group(
          0,
          0,
          0,
          0,
          0,
          0,
          () => (angle ? group(-1.5, 0, 0, 0, 0, angle, () => group(1.5, 0, 0, 0, 0, 0, () => f(v))) : f(v)),
          w * u,
          h * u,
          (0.66 + 0.34 * w) * u,
        )
      } else if (k === 'part' || !v.parts) piece(t, v.color, 0, 0.25, 0, 0.5, 0.5, 0.5)
    }
    assemble(v, depth)
  }
  const recipe = { ...def, ...instance }
  draw(recipe)
  const result = mesh.finishMesh()
  if (
    ['hero', 'monster', 'pose', 'actor', 'creature', 'character'].includes(recipe.kind) &&
    motionPoses.includes(recipe.pose)
  ) {
    // Keep feet, equipment and custom sockets together in the pose. Baking
    // the tilt into the mesh also supports instanced actors in dense scenes.
    const upright =
      [
        'humanoid',
        'elf',
        'goblin',
        'orc',
        'minotaur',
        'dwarf',
        'skeleton',
        'zombie',
        'vampire',
        'angel',
        'imp',
        'demon',
        'giant',
        'troll',
        'cyclops',
        'golem',
        'cog-bot',
        'ent',
      ].includes(recipe.shape) || recipe.kind !== 'monster'
    const index = motionPoses.indexOf(recipe.pose)
    const pitch =
      (upright ? [67, 124, 31, 6, -68, 153, 57, 15, -32, 8] : [6, 43, -44, -19, -4, 61, -10, -22, 32, 7])[index] * D
    const roll = [8, -2, 2, -5, 13, -19, -3, 5, 26, 0][index] * D
    const bounds = new T.Box3().setFromObject(result)
    if (!bounds.isEmpty()) {
      const pivot = bounds.getCenter(new T.Vector3())
      // Rotate about the chest. The position handle continues to describe
      // the lowest point of the posed miniature, even below the waterline.
      const matrix = new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch, 0, roll))
      matrix.multiply(new T.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z))
      result.traverse((o) => o.geometry?.applyMatrix4(matrix))
      const low = new T.Box3().setFromObject(result).min.y
      result.traverse((o) => o.geometry?.translate(pivot.x, -low, pivot.z))
      // Studio's attachment handles use this same transform for picking and dragging.
      result.userData.poseMatrix = matrix.premultiply(new T.Matrix4().makeTranslation(pivot.x, -low, pivot.z))
    }
  }
  return result
}
