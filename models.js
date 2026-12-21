// TableVeil • shared low-poly miniature foundry. All shapes generated locally.
// X right, Y up, Z towards viewer. Root origin sits on the supporting surface.
import * as T from './vendor/three.js'
export const choices = {
  body: ['slim', 'regular', 'broad', 'stout'],
  face: ['calm', 'smiling', 'stern', 'scarred', 'bearded'],
  head: ['hair', 'hood', 'helm', 'horns', 'hat', 'crown', 'bald'],
  arms: ['sleeves', 'bare', 'bracers', 'plate'],
  legs: ['boots', 'bare', 'greaves', 'robe'],
  pose: ['stand', 'sit', 'kneel', 'prone', 'attack', 'guard', 'cast', 'wave', 'run'],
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
const byID = new Map(catalogue.map((d) => [d.id, d]))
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
const PI = Math.PI,
  D = PI / 180,
  TAU = PI * 2,
  { sin, cos } = Math
const geomCache = new Map(),
  colorCache = new Map()
function primitive(shape, top = 0.5, n = 8) {
  const key = shape === 'cylinder' ? shape + ':' + top + ':' + n : shape
  if (!geomCache.has(key)) {
    const g =
      shape === 'box'
        ? new T.BoxGeometry()
        : shape === 'torus'
          ? new T.TorusGeometry(0.423, 0.077, 5, 12)
          : shape === 'sphere'
            ? new T.IcosahedronGeometry(0.5, 0)
            : shape === 'round'
              ? new T.DodecahedronGeometry(0.5, 0)
              : shape === 'orb'
                ? new T.SphereGeometry(0.5, 10, 7)
                : shape === 'cone'
                  ? new T.ConeGeometry(0.5, 1, 7)
                  : shape === 'cylinder'
                    ? new T.CylinderGeometry(top, 0.5, 1, n)
                    : shape === 'plane'
                      ? new T.PlaneGeometry()
                      : new T.OctahedronGeometry(0.5)
    geomCache.set(key, (g.index ? g.toNonIndexed() : g).attributes.position.array)
  }
  return geomCache.get(key)
}
function rgb(c) {
  if (!colorCache.has(c)) {
    if (colorCache.size > 1400) colorCache.clear()
    colorCache.set(c, new T.Color(hex(c)))
  }
  return colorCache.get(c)
}
export function model(def, instance = {}, resolve) {
  const get = (x) => (typeof x === 'string' ? resolve?.(x) || byID.get(x) : x)
  def = get(def) || {}
  const root = new T.Group(),
    buffers = [
      { p: [], c: [] },
      { p: [], c: [] },
    ]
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
    const v = primitive(shape, top, n),
      e = transform(x, y, z, a, b, k, w, h, d).premultiply(mat).elements,
      B = buffers[+glow],
      C = rgb(c)
    for (let i = 0; i < v.length; i += 3) {
      const X = v[i],
        Y = v[i + 1],
        Z = v[i + 2]
      B.p.push(
        X * e[0] + Y * e[4] + Z * e[8] + e[12],
        X * e[1] + Y * e[5] + Z * e[9] + e[13],
        X * e[2] + Y * e[6] + Z * e[10] + e[14],
      )
      B.c.push(C.r, C.g, C.b)
    }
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
  const halo = (fn) => {
    glow = true
    fn()
    glow = false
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
      for (let k = 0; k < 4; k++)
        cyl(
          metal,
          x + r * 0.47 * sin((PI / 2) * k + 0.7),
          y,
          z + r * 0.47 * cos((PI / 2) * k + 0.7),
          0.08 * r,
          r * 1.18,
        )
      ring(a, x, y + r * 0.94, z, r * 0.43)
    }
    switch (t) {
      case 'torch':
        cyl(bark, 0, 0.43, 0, 0.08, 0.86, 1.6, 7)
        for (let j = 0; j < 3; j++) cyl(metal, 0, 0.71 + j * 0.08, 0, 0.16 + j * 0.04, 0.073, 1, n)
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
        for (let j = 0; j < 4; j++) wick(0.14 * sin(j * 1.6), y + 0.21, 0.14 * cos(j * 1.6), 0.33 + 0.09 * (j % 2))
        break
      }
      case 'chandelier':
        cyl(a, 0, 1.5, 0, 0.041, 1)
        ring(a, 0, 1, 0, 1, PI / 2)
        for (let j = 0; j < n; j++) {
          let x = 0.43 * sin((j * TAU) / n),
            z = 0.43 * cos((j * TAU) / n)
          beam(a, 0, 1, 0, x, 1, z, 0.04)
          cyl(ivory, x, 1.07, z, 0.066, 0.15)
          wick(x, 1.22, z, 0.15)
        }
        break
      case 'globe':
        cyl(metal, 0, 0.35, 0, 0.35, 0.7, 0.4, n)
        ring(a, 0, 0.93, 0, 0.72)
        if (lit) halo(() => ball(c, 0, 0.96, 0, 0.46, 0.46, 0.46))
        else ball(a, 0, 0.96, 0, 0.46, 0.46, 0.46)
        break
      case 'obelisk':
        cyl(a, 0, 0.51, 0, 0.51, 1.02, 0.62, 4)
        for (let j = 0; j < 3; j++) cyl(metal, 0, 0.08 + j * 0.36, 0, 0.54 - j * 0.06, 0.07, 1, 4)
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
        for (let j = 0; j < layers; j++)
          cone(
            j === 0 ? b : j === layers - 1 ? l : c,
            0,
            0.83 + (j * 1.17) / layers,
            0,
            (t === 'cedar' ? 1.47 : 1.17) * (1 - (j / layers) * 0.6),
            1.1 - (j * 0.3) / layers,
            1.2 - (j * 0.73) / layers,
            0,
            j * 0.65,
          )
      } else {
        for (let j = 0; j < n; j++) {
          const a = (j * TAU) / n + 0.33 * i,
            w = sin(a) * root,
            z = cos(a) * root,
            y = 1.14 + 0.17 * sin(j * 4)
          beam(trunk, 0, 0.67, 0, w * 0.85, y, z * 0.85, 0.092)
          if (t === 'palm') bud(j % 2 ? c : l, w, 1.39, z, 0.43, 0.19, 1.42, 0.4, a)
          else {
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
            if (t === 'willow')
              for (let k = 0; k < 3; k++)
                bud(j % 2 ? b : c, w * 0.97 + 0.18 * sin(k * 2), 0.86, z * 1.03 + 0.14 * cos(k * 2), 0.26, 1.23, 0.34)
            if (t === 'fruit-tree') bud(wine, w * 1.4, y, z * 1.4, 0.13, 0.16, 0.13)
          }
        }
        if (t !== 'palm') ball(l, 0, 1.68, 0, 1.16, t === 'oak' ? 0.94 : 1.14, 1.09, 0.3, 0, 0.2)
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
        if (t === 'fern') bud(j % 2 ? c : l, x, 0.2, z, 0.17, 0.61, 0.12, 0.88, a)
        if (t === 'bamboo' || t === 'reed') {
          h *= t === 'bamboo' ? 3.6 : 1.7
          cyl(c, x, h / 2, z, 0.056, h, 0.81)
          for (let k = 0; k < 3; k++) bud(l, x + 0.053, h * (0.6 + 0.15 * k), z, 0.14, 0.38, 0.08, 0, a, 0.5)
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
        bud(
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
          if (!d) box(c, 0, 0.407, side * 0.48, 2.86, 0.075, 0.074)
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
          for (let k = 0; k < 7; k++)
            box(tint(tile, k % 2 ? 0.87 : 1.08), (k - 3) * 0.22, 0.082, 0, 0.221, 0.05, 2.098)
          for (let end of [-1, 1]) box(b, 0, 0.014, end * 1.04, 1.56, 0.175, 0.064)
        })
      }
      box(b, 0, 2.414, 0, 0.114, 0.096, 2.16)
      box(grey, -0.53, 2.013, -0.43, 0.32, 1.17, 0.38)
      box(rockColors[5], -0.53, 2.57, -0.43, 0.42, 0.12, 0.44)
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
      })
    } else if (t === 'rug') {
      box(c, 0, 0.015, 0, 1.61, 0.03, 0.91)
      box(a, 0, 0.034, 0, 1.48, 0.018, 0.804)
      box(c, 0, 0.049, 0, 1.359, 0.016, 0.69)
      box(ivory, 0, 0.06, 0, 0.398, 0.02, 0.398, 0, 0.78)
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
  function weapon(v) {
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
          box(c, 0, 0.079 + h * 0.39, 0, 0.083, h * 0.78, 0.035)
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
          if (t === 'crossbow') box(bark, 0, 0.041, 0.058, 0.057, 0.061, 0.422)
        } else {
          cyl(bark, 0, 0.136, 0, 0.044, h + 0.218, 1, 7)
          cyl(a, 0, 0.393, 0, 0.057, 0.034)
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
    const t = v.shape,
      c = v.color,
      a = v.accent || gold,
      i = v.variant || 0
    if (['cloak', 'robes'].includes(t)) {
      box(c, 0, -0.033, -0.168, 0.391, 0.719, 0.066, 0.172)
      for (let k of [-1, 1]) box(a, k * 0.177, -0.03, -0.171, 0.019, 0.721, 0.077, 0.172)
    }
    if (t !== 'pauldrons' && t !== 'cloak') {
      ball(c, 0, -0.034, 0.031, 0.429, 0.367, 0.329)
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
          for (let j = 0; j < 4; j++) {
            const x = k * (0.209 + 0.082 * j),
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
            if (bat) beam(dark, 0, 0.12, -0.071, 2 * x, 0.489 - j * 0.033, -0.131, 0.028)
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
    const fitted = v.arms === 'plate' ? iron : v.arms === 'bare' ? skin : c
    let sit = pose === 'sit',
      kneel = pose === 'kneel',
      run = pose === 'run',
      attack = pose === 'attack',
      h = sit ? 0.296 : kneel ? 0.251 : run ? 0.345 : 0.398
    function torso() {
      for (let k of [-1, 1]) {
        const boot = v.legs === 'bare' ? skin : v.legs === 'greaves' ? iron : tint(bark, 0.64)
        const footZ = kneel ? (k > 0 ? 0.183 : -0.216) : run ? k * 0.235 : sit ? 0.217 : k * 0.054
        const kneeZ = kneel ? (k > 0 ? 0.194 : 0.02) : sit ? 0.217 : run ? 0.129 + k * 0.143 : 0.033
        let kneeY = kneel ? (k > 0 ? 0.258 : 0.069) : sit ? 0.25 : run ? 0.234 : 0.207
        beam(t === 'skeleton' ? ivory : tint(c, 0.48), k * 0.087, h + 0.066, 0, k * 0.101, kneeY, kneeZ, 0.115)
        beam(boot, k * 0.101, kneeY, kneeZ, k * 0.101, 0.069, footZ, 0.119)
        box(boot, k * 0.102, 0.057, footZ + 0.04, 0.136, 0.108, 0.203)
        if (v.legs === 'greaves') bud(a, k * 0.104, kneeY, kneeZ + 0.059, 0.105, 0.118, 0.08)
      }
      const H = h + 0.281
      if (v.legs === 'robe' && !sit && !kneel) cyl(c, 0, h * 0.55, 0, 0.485, h, 0.677)
      ball(c, 0, h + 0.172, 0, 0.387, 0.486, 0.291)
      box(dark, 0, h + 0.038, 0, 0.36, 0.068, 0.282)
      box(a, 0, h + 0.038, 0.148, 0.074, 0.051, 0.021)
      if (t === 'skeleton')
        for (let j = 0; j < 4; j++) box(ivory, 0, h + 0.128 + j * 0.052, 0.132, 0.307, 0.028, 0.028)
      if (arm) group(0, H, 0, 0, 0, 0, () => worn(arm, armour))
      if (['angel', 'demon', 'imp'].includes(t))
        wings(t === 'angel' ? ivory : v.color, H - 0.029, -0.141, 1, t !== 'angel')
      for (let k of [-1, 1]) {
        const hold = k === 1 && equip,
          cast = pose === 'cast',
          raised = cast || (pose === 'wave' && k === 1)
        const X = k * (attack ? 0.222 : raised ? 0.363 : 0.282),
          Y = H + (cast ? 0.164 : raised ? 0.259 : attack ? 0.039 : hold ? -0.09 : -0.241),
          Z = raised ? 0.161 : attack ? 0.397 : pose === 'guard' ? 0.27 : hold ? 0.253 : 0.093
        const ex = k * (raised ? 0.366 : 0.282),
          ey = H + (raised ? 0.099 : -0.129),
          ez = attack ? 0.19 : 0.034
        beam(fitted, k * 0.159, H + 0.022, 0, ex, ey, ez, 0.136)
        bud(fitted, k * 0.202, H + 0.014, 0, 0.173, 0.182, 0.191)
        beam(['bracers', 'plate'].includes(v.arms) ? iron : fitted, ex, ey, ez, X, Y, Z, 0.114)
        ball(skin, X, Y, Z, 0.136, 0.138, 0.148)
        if (hold)
          group(X, Y, Z, attack ? 1.08 : pose === 'guard' ? -0.114 : 0.138, 0, -0.281, () =>
            worn({ ...hold, on: v.on ?? hold.on }, weapon),
          )
        if (k < 0 && pose === 'guard')
          group(X, Y, Z + 0.074, PI / 2, 0, 0, () => {
            cyl(a, 0, 0, 0, 0.452, 0.043, 1, 8)
            cyl(c, 0, 0.024, 0, 0.383, 0.064, 1, 8)
            cyl(a, 0, 0.073, 0, 0.132, 0.063, 1, 8)
          })
        if (cast && !hold) halo(() => gem(a, X, Y + 0.103, Z, 0.131, 0.175, 0.131))
      }
      const headY = h + 0.544
      group(
        0,
        headY,
        0.02,
        0,
        0,
        0,
        () => {
          const eyeSpace = clamp(v.eyeSpacing, 0.7, 1.3, 1),
            size = clamp(v.noseScale, 0.5, 1.7, 1),
            length = clamp(v.hairLength, 0.3, 1.6, 1)
          if (hat === 'hood' || hat === 'helm') {
            ball(hat === 'helm' ? iron : c, 0, 0.024, -0.035, 0.526, 0.54, 0.49)
            ball(tint(c, 0.46), 0, -0.01, 0.142, 0.426, 0.428, 0.175)
          }
          ball(skin, 0, 0, 0.038, 0.419, 0.424, 0.391)
          if (!['hood', 'helm', 'bald'].includes(hat)) {
            ball(hair, 0, 0.122, -0.014, 0.461, 0.246, 0.44)
            box(hair, 0, 0.068 - 0.075 * length, -0.113, 0.327, 0.261 * length, 0.122)
            for (let k of [-1, 1]) bud(hair, k * 0.126, 0.124, 0.112, 0.218, 0.15, 0.178, 0, 0, k * 0.382)
          }
          if (hat === 'helm') {
            box(iron, 0, 0.093, 0.186, 0.411, 0.092, 0.065)
            box(a, 0, 0.028, 0.233, 0.04, 0.172, 0.047)
            bud(c, 0, 0.254, 0, 0.083, 0.179, 0.393)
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
              ball(v.eyeColor || black, x, 0.009, 0.217, 0.047, 0.059, 0.029)
              box(
                hair,
                x,
                0.063,
                0.215,
                0.075,
                0.017,
                0.023,
                0,
                0,
                k * ((face === 'stern' ? 0.27 : 0) + clamp(v.browTilt, -1, 1, 0) * 0.241),
              )
            }
            if (face === 'smiling') box(dark, k * 0.027, -0.085, 0.21, 0.055, 0.017, 0.018, 0, 0, k * 0.25)
            if (t === 'orc' || t === 'vampire')
              cone(ivory, k * 0.055, -0.091, 0.218, 0.042, 0.085, 0.032, t === 'vampire' ? PI : 0)
          }
          if (face === 'scarred') box(wine, -0.077, -0.014, 0.224, 0.016, 0.174, 0.014, 0, 0, 0.418)
          if (face === 'bearded') bud(hair, 0, -0.139, 0.117, 0.31, 0.231, 0.2)
          if (face !== 'smiling') box(black, 0, -0.083, 0.215, 0.073 * clamp(v.mouthScale, 0.5, 1.6, 1), 0.012, 0.015)
          bud(tint(skin, 0.799), 0, -0.033, 0.237, 0.042 * size, 0.056 * size, 0.046 * size)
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
      for (let k of [-1, 1]) halo(() => bud(v.eyeColor || '#ffe29b', width * k, y, z, 0.066, 0.063, 0.054))
    }
    if (t === 'golem') {
      for (let k of [-1, 1]) {
        box(b, k * 0.164, 0.19, 0, 0.213, 0.388, 0.239)
        box(c, k * 0.182, 0.089, 0.051, 0.256, 0.178, 0.344)
        box(c, k * 0.164, 0.311, 0.029, 0.236, 0.179, 0.294)
        box(b, k * 0.156, 0.448, 0, 0.181, 0.199, 0.217)
        beam(b, k * 0.397, 0.867, 0, k * 0.523, 0.48 + phase, phase, 0.185)
        bud(l, k * 0.402, 0.918, 0.012, 0.468, 0.421, 0.492)
        box(c, k * 0.528, 0.477 + phase, phase, 0.293, 0.29, 0.308)
        for (let j = -1; j < 2; j++) box(b, k * 0.529 + j * 0.081, 0.329 + phase, phase + 0.07, 0.072, 0.161, 0.192)
        if (!i || i === 2) bud(green, k * 0.419, 1.043, -0.068, 0.321, 0.176, 0.369)
      }
      box(b, 0, 0.696, 0, 0.515, 0.414, 0.382)
      ball(c, 0, 0.868, 0, 0.816, 0.577, 0.529)
      box(b, 0, 1.151, 0.014, 0.434, 0.291, 0.381)
      box(l, 0, 1.297, -0.027, 0.441, 0.121, 0.412)
      box(c, 0, 1.076, 0.162, 0.298, 0.11, 0.112)
      eyes(1.197, 0.209, 0.1)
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
      eyes(0.306, 0.493)
      for (let k of [-1, 1])
        for (let j = 0; j < 4; j++) {
          let z = j * 0.241 - 0.382,
            x = (0.587 + 0.083 * sin(j)) * k
          beam(b, 0, 0.331, z * 0.71, x, 0.491, z, 0.064)
          beam(c, x, 0.491, z, x * 1.243, 0, z * 1.344, 0.062)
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
      eyes(0.918, 0.535)
    } else if (t === 'owl' || t === 'bat') {
      ball(c, 0, 0.624, 0, 0.534, 0.743, 0.547)
      ball(l, 0, 0.914, 0.065, 0.587, 0.48, 0.457)
      eyes(0.951, 0.25)
      gem(gold, 0, 0.834, 0.296, 0.138, 0.211, 0.14)
      wings(c, 0.456, -0.095, 1, t === 'bat')
      for (let k of [-1, 1]) cone(c, 0.213 * k, 1.133, 0, 0.151, 0.289, 0.227)
    } else {
      const dragon = ['dragon', 'drake', 'wyvern'].includes(t),
        big = ['bear', 'bull', 'boar', 'lion', 'dragon', 'griffin'].includes(t)
      const legs = t === 'horse' || t === 'stag' || t === 'pegasus' ? 0.51 : 0.298
      ball(c, 0, legs + 0.193, 0, big ? 0.715 : 0.544, big ? 0.632 : 0.511, 1.098)
      for (let k of [-1, 1])
        for (let j of [-1, 1]) {
          const x = k * (big ? 0.205 : 0.163),
            z = j * 0.279,
            move = v.pose === 'run' ? k * j * 0.134 : 0
          beam(b, x, legs + 0.174, z, x, 0.089, z + move, 0.134)
          box(l, x, 0.068, z + move + 0.036, 0.151, 0.128, 0.204)
        }
      if (['pegasus', 'dragon', 'wyvern', 'griffin'].includes(t))
        wings(t === 'pegasus' ? ivory : c, legs + 0.307, -0.228, 1.1, dragon)
      const y = legs + 0.403 + (dragon ? 0.184 : 0),
        z = 0.512
      bud(c, 0, y - 0.158, 0.355, 0.449, 0.578, 0.444, 0.29)
      if (t === 'lion' || t === 'griffin') ball(b, 0, y, 0.36, 0.714, 0.752, 0.548)
      ball(t === 'griffin' ? ivory : c, 0, y, z, 0.46, 0.479, 0.483)
      ball(t === 'griffin' ? gold : l, 0, y - 0.096, z + 0.169, 0.334, 0.23, 0.376)
      bud(black, 0, y - 0.051, z + 0.349, 0.111, 0.087, 0.079)
      eyes(y + 0.027, z + 0.199)
      for (let k of [-1, 1]) {
        cone(
          t === 'fox' ? b : c,
          0.155 * k,
          y + 0.218,
          z - 0.031,
          0.176,
          t === 'fox' ? 0.338 : 0.196,
          0.125,
          0,
          0,
          -k * 0.263,
        )
        if (['stag', 'bull'].includes(t) || dragon) {
          beam(ivory, k * 0.123, y + 0.129, 0.463, k * 0.278, y + 0.429, 0.33, 0.056)
          if (t === 'stag')
            for (let j = 0; j < 3; j++)
              beam(
                ivory,
                k * (0.156 + 0.052 * j),
                y + 0.208 + 0.076 * j,
                0.393,
                k * (0.236 + 0.058 * j),
                y + 0.326 + 0.078 * j,
                0.521,
                0.04,
              )
        }
        if (t === 'boar' || t === 'bull' || dragon)
          cone(ivory, k * 0.162, y - 0.052, 0.793, 0.087, 0.222, 0.085, -0.156)
      }
      if (dragon) {
        for (let j = 0; j < 7; j++) {
          const w = 0.323 - j * 0.037
          bud(c, 0.152 * sin(j * 0.56), legs + 0.166 - j * 0.029, -0.41 - j * 0.112, w, w, 0.303)
          cone(a, 0.152 * sin(j * 0.56), legs + 0.422 - j * 0.056, -0.41 - j * 0.112, 0.132, 0.236, 0.173)
        }
      } else
        bud(
          t === 'fox' ? ivory : b,
          0,
          legs + 0.221,
          -0.541,
          t === 'fox' ? 0.269 : 0.127,
          0.137,
          0.564,
          t === 'horse' ? -0.948 : 0.593,
        )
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
  draw({ ...def, ...instance })
  for (let i = 0; i < 2; i++) {
    const b = buffers[i]
    if (!b.p.length) continue
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3))
    g.computeVertexNormals()
    g.computeBoundingBox()
    g.computeBoundingSphere()
    const material = i
      ? new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
      : new T.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.87,
          metalness: 0.035,
          flatShading: true,
          side: T.DoubleSide,
        })
    const mesh = new T.Mesh(g, material)
    mesh.castShadow = mesh.receiveShadow = !i
    mesh.name = def.name || def.id || 'Custom'
    root.add(mesh)
  }
  return root
}
