// Each base shape has a stable registration ID. Fine variants share the model
// recipe but change assemblies, proportions, ornament and material palettes.
const collections = [
  [
    'prop',
    'Sky harbour',
    'airship sky-dock cargo-crane mooring-post gangplank anchor ship-wheel signal-mast telescope life-ring fish-rack lighthouse',
  ],
  ['prop', 'Reef', 'shell pearl-clam fan-coral sea-anemone barrel-sponge kelp sea-star coral-branch flooded-ruin'],
  [
    'prop',
    'Garden',
    'palm-fern lotus lily-pad blossom-tree wisteria rose-arch sundial beehive greenhouse vineyard flour-mill garden-fountain pumpkin-patch scarecrow carrot-bed hedge-arch',
  ],
  [
    'prop',
    'Apothecary',
    'herb-rack cauldron potion-stand alchemy-desk mortar alembic specimen-case bottled-venom crystal-press',
  ],
  [
    'prop',
    'Sanctuary',
    'astrolabe rune-altar standing-stones shrine-gate brass-idol incense censer prayer-stones vault sarcophagus',
  ],
  [
    'prop',
    'Foundry',
    'minecart mine-rail mine-arch ore-cart steam-engine gear-wheel blast-furnace smith-bellows water-pump pressure-dial',
  ],
  [
    'prop',
    'Frontier',
    'trapdoor bridge-rope barricade pavise bedroll expedition-tent watchtower training-dummy siege-ram target totem camp-kettle',
  ],
  ['prop', 'Playhouse', 'theatre-stage piano harp drum music-stand lute organ velvet-seat scenery-flat'],
  [
    'prop',
    'Great hall',
    'banquet-table wedding-cake pie bread-counter hearth tankard cheese-wheel roast-platter tapestry',
  ],
  [
    'wall',
    'Masonry',
    'portcullis barred-door stone-screen secret-bookcase folding-screen rope-rail battlement stained-glass',
  ],
  ['roof', 'Canopies', 'glass-roof copper-roof woven-roof coffered-roof'],
  [
    'light',
    'Wonders',
    'brazier-stand moon-flower glow-cap sun-disc storm-coil soul-crystal star-chandelier flying-lantern',
  ],
  ['weapon', 'Relics', 'trident rapier halberd flail wand sickle sceptre buckler'],
  ['armour', 'Vestments', 'plume-coat shell-cuirass rune-mail dragon-scale field-jacket sun-mantle'],
  [
    'monster',
    'Beast',
    'giant-crab sea-turtle seahorse jellyfish octopus moth scorpion snail frog ram armadillo penguin raccoon hare crane-bird',
  ],
  ['monster', 'Construct', 'cog-bot'],
]
const models = new Map()
for (const [kind, family, list] of collections) for (const id of list.split(' ')) models.set(id, { kind, family })
const moving = new Set(
  'portcullis barred-door secret-bookcase pearl-clam trapdoor vault sarcophagus piano specimen-case blast-furnace'.split(
    ' ',
  ),
)
const solid = new Set(
  'portcullis barred-door secret-bookcase stone-screen folding-screen greenhouse theatre-stage blast-furnace steam-engine expedition-tent watchtower flour-mill lighthouse organ hearth'.split(
    ' ',
  ),
)
const colors = {
  'Sky harbour': ['#965531', '#317b87'],
  Reef: ['#d56062', '#f6c782'],
  Garden: ['#4d924c', '#ec91b4'],
  Apothecary: ['#845239', '#759f97'],
  Sanctuary: ['#777885', '#e6b557'],
  Foundry: ['#596771', '#cf8043'],
  Frontier: ['#945c36', '#da9550'],
  Playhouse: ['#633c2f', '#ba4052'],
  'Great hall': ['#935e40', '#af424b'],
  Masonry: ['#8a7d71', '#674840'],
  Canopies: ['#62999b', '#93613e'],
  Wonders: ['#fdc26e', '#83653d'],
  Relics: ['#c4dcde', '#d29448'],
  Vestments: ['#366976', '#edae4b'],
  Beast: ['#c78657', '#e2cfa1'],
  Construct: ['#37928f', '#e49449'],
}
const palette = {
  'giant-crab': '#d35036',
  'sea-turtle': '#748a49',
  seahorse: '#f3a640',
  jellyfish: '#a77dc5',
  octopus: '#914e7e',
  moth: '#577fb7',
  scorpion: '#794e42',
  snail: '#c1803d',
  frog: '#7caf46',
  ram: '#e2d3b9',
  armadillo: '#916c56',
  penguin: '#263853',
  raccoon: '#786964',
  hare: '#ad815b',
  'crane-bird': '#e5e3d7',
  shell: '#eca986',
  'barrel-sponge': '#e6b047',
  kelp: '#50865f',
  'sea-anemone': '#ba677b',
  'lily-pad': '#377858',
  wisteria: '#986abb',
  'copper-roof': '#be784c',
  'woven-roof': '#d99c42',
  'coffered-roof': '#754936',
  cauldron: '#52626a',
  sundial: '#989088',
  lotus: '#f3b9bf',
  'rose-arch': '#b64366',
  'blossom-tree': '#ec91a9',
  'pumpkin-patch': '#cf7437',
  'sea-star': '#df7833',
  anchor: '#465062',
  'expedition-tent': '#b56136',
  pavise: '#3b627e',
  'stained-glass': '#4e98b6',
  'sun-disc': '#fff0b4',
  'moon-flower': '#87ddeb',
  'glow-cap': '#a2e37b',
  'storm-coil': '#81c8ed',
  'soul-crystal': '#cd87ef',
  'brass-idol': '#cc9249',
  'garden-fountain': '#aa9b87',
  sarcophagus: '#bba47f',
}
const lights = {
  'brazier-stand': 0.98,
  'moon-flower': 0.64,
  'glow-cap': 0.45,
  'sun-disc': 1.14,
  'storm-coil': 1.19,
  'soul-crystal': 0.96,
  'star-chandelier': 1.28,
  'flying-lantern': 1.18,
}
const title = (id) =>
  id
    .split('-')
    .map((x) => x[0].toUpperCase() + x.slice(1))
    .join(' ')
const editions = [
  ['', '', ''],
  ['Frost', '#548ca7', '#ace2e9'],
  ['Ember', '#a0442e', '#f5b84e'],
  ['Imperial', '#483960', '#e5c06e'],
]
const mix = (a, b, t) =>
  '#' +
  [1, 3, 5]
    .map((j) =>
      Math.round(parseInt(a.slice(j, j + 2), 16) * (1 - t) + parseInt(b.slice(j, j + 2), 16) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
export function expandCatalogue(add) {
  for (const [shape, { kind, family }] of models) {
    let [base, accent] = colors[family]
    base = palette[shape] || base
    editions.forEach(([name, color, detail], variant) => {
      const id = shape + (variant ? '-' + variant : '')
      const extra = { family, variant, accent: detail || accent }
      if (solid.has(shape)) extra.blocker = true
      if (moving.has(shape)) extra.open = false
      if (kind === 'light')
        Object.assign(extra, { lightHeight: lights[shape], on: true, range: 4 + variant * 0.5, intensity: 1 })
      add(
        kind,
        id,
        (name ? name + ' ' : '') + title(shape),
        shape,
        variant ? mix(base, color, kind === 'light' ? 0.24 : 0.66) : base,
        extra,
      )
    })
  }
}

export function drawExpansion(v, k, fitted = false) {
  const t = v.shape,
    spec = models.get(t)
  if (!spec || spec.kind !== v.kind) return false
  const {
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
    group,
    piece,
    worn,
    weapon,
    armour,
    get,
    PI,
    D,
    TAU,
    sin,
    cos,
    dark,
    oak,
    iron,
    gold,
    ivory,
    green,
    grey,
    wine,
    black,
    bark,
  } = k
  const c = v.color,
    a = v.accent || gold,
    i = Math.max(0, Math.trunc(v.variant || 0)) % 4,
    b = tint(c, 0.62),
    l = tint(c, 1.34),
    trim = i ? a : gold,
    F = PI / 2,
    signs = [-1, 1],
    tau = TAU
  const angle = (v.angle ?? (v.open ? 90 : 0)) * D
  const circle = (n, r, y, fn, phase = 0) => {
    for (let j = 0; j < n; j++) {
      const rot = (j * tau) / n + phase
      group(r * sin(rot), y, r * cos(rot), 0, rot, 0, () => fn(j))
    }
  }
  const discs = (x, y, z, size, mat = trim) => {
    cyl(mat, x, y, z, size, 0.028, 1, 12, F)
    cyl(iron, x, y, z + 0.019, 0.6 * size, 0.016, 1, 10, F)
  }
  const edge = (x, y, z, w, d, wood = oak) => {
    for (let s of signs) {
      box(wood, x + s * w * 0.5, y, z, 0.05, 0.075, d)
      box(wood, x, y, z + s * d * 0.5, w + 0.05, 0.075, 0.05)
    }
  }
  const posts = (x, z, h, r = 0.08, mat = bark, y = 0) => {
    for (let s of signs) for (let d of signs) box(mat, s * x, y + h * 0.5, d * z, r, h, r)
  }
  const planks = (w, d, y, n, mat = c) => {
    for (let j = 0; j < n; j++)
      box(tint(mat, 0.94 + 0.07 * (j % 3)), 0, y, d * ((j + 0.5) / n - 0.5), w, 0.079, (d / n) * 0.975)
  }
  const strut = (x, y, z, h, m = c) => {
    cyl(m, x, y + h / 2, z, 0.116, h, 0.8)
    for (let q of [0.05, h - 0.05]) cyl(trim, x, y + q, z, 0.14, 0.047)
  }
  const postbase = (h = 0.55, m = c) => {
    cyl(m, 0, 0.074, 0, 0.63, 0.147, 0.79)
    cyl(m, 0, h * 0.5, 0, 0.36, h, 0.76)
    cyl(m, 0, h, 0, 0.39, 0.101, 1.41)
    cyl(trim, 0, h - 0.065, 0, 0.34, 0.036)
  }
  const flower = (x, y, z, m, r = 0.13) =>
    group(
      x,
      y,
      z,
      0,
      0,
      0,
      () => {
        circle(5, 0.062, 0, (j) => bud(j % 2 ? m : tint(m, 1.24), 0, 0, 0, 0.1, 0.07, 0.145, 0.24))
        bud('#ffcf5a', 0, 0.022, 0, 0.085, 0.09, 0.085)
      },
      r / 0.13,
    )
  const eye = (x, y, z, r = 0.049) => {
    ball(ivory, x, y, z, r * 1.32, r * 1.4, r)
    ball(black, x, y, z + r * 0.34, r * 0.93, r * 1.07, r * 0.65)
    bud('#ffffff', x - r * 0.18, y + r * 0.24, z + r * 0.61, r * 0.29, r * 0.28, r * 0.25)
  }
  const bottle = (x, y, z, m, r = 0.1) => {
    ball(m, x, y + r * 0.65, z, r * 1.22, r * 1.41, r * 1.22)
    cyl(m, x, y + r * 1.38, z, r * 0.55, r * 0.76, 0.85, 8)
    cyl(gold, x, y + r * 1.69, z, r * 0.7, r * 0.19)
    cyl(oak, x, y + r * 1.89, z, r * 0.47, r * 0.25)
  }
  const pipes = (x, y, z, h, r = 0.14, m = c) => {
    cyl(m, x, y + h * 0.5, z, r, h, 1, 10)
    for (let j of [0, h]) cyl(trim, x, y + j, z, r * 1.3, 0.045)
  }
  const emblem = (x, y, z, w = 0.12) => {
    gem(trim, x, y, z, w, w * 1.44, w * 0.4)
    gem(i ? b : a, x, y, z + w * 0.12, w * 0.59, w * 0.84, w * 0.38)
  }
  const trunk = (x, y, z, h, r = 0.12) => {
    cyl(bark, x, y + h * 0.5, z, r, h, 0.7)
    cyl(dark, x, y + 0.05, z, r * 1.18, 0.1)
  }
  const pot = (x, y, z, r = 0.3) => {
    cyl('#ae6241', x, y + r * 0.43, z, r * 0.72, r * 0.86, 1.4, 12)
    cyl('#d9885d', x, y + r * 0.83, z, r * 1.09, r * 0.16, 1, 12)
    cyl(dark, x, y + r * 0.915, z, r * 0.88, r * 0.04, 1, 12)
  }
  const spokeWheel = (r, n, m = c) => {
    ring(m, 0, 0, 0, r * 2)
    for (let j = 0; j < n; j++) {
      let q = (j * PI) / n
      box(m, 0, 0, 0, 0.04, r * 2.28, 0.04, 0, 0, q)
    }
    discs(0, 0, 0.02, r * 0.44)
  }
  const panel = (w, h, z, m = c) => {
    for (let j = 0; j < 6; j++)
      box(tint(m, 1 + 0.07 * (j % 2)), w * ((j + 0.5) / 6 - 0.5), h * 0.5, z, w / 6 - 0.006, h, 0.08)
    for (let s of signs) box(b, 0, h * (0.5 + s * 0.39), z + 0.055, w, 0.082, 0.05)
  }
  const lattice = (x, y, z, w, h, mat = bark) => {
    for (let j = -1; j <= 1; j++) {
      box(mat, x + (w * j) / 2, y, z, 0.032, h, 0.032)
      box(mat, x, y + (h * j) / 2, z, w, 0.032, 0.032)
    }
  }
  const finish = (x, y, z, w = 0.11) => {
    cyl(trim, x, y, z, w, w * 0.44)
    if (i === 1) gem(a, x, y + w * 0.83, z, w * 0.89, w * 1.65, w * 0.89)
    if (i === 2) cone(a, x, y + w * 0.67, z, w * 1.28, w * 1.44, w * 1.28)
    if (i === 3) ball(trim, x, y + w * 0.73, z, w * 1.03, w * 1.14, w * 1.03)
  }
  const scenic = spec.kind === 'prop'
  const shape = () => {
    switch (t) {
      case 'airship': {
        // A sewn envelope, suspension net, rudder and planked gondola.
        for (let j = 0; j < 12; j++)
          group(0, 1.61, 0, 0, 0, (j * PI) / 6, () =>
            piece('orb', j % 2 ? ivory : a, 0, 0.368, 0, 0.43, 0.594, 2.586),
          )
        piece('orb', c, 0, 1.61, 0, 1.16, 1.18, 2.82)
        for (let z of [-0.73, 0, 0.73]) ring(trim, 0, 1.61, z, z ? 1.29 : 1.48)
        for (let s of signs) {
          for (let j of signs) beam(bark, s * 0.25, 0.41, 0.48 * j, s * 0.45, 1.22, 0.71 * j, 0.026)
          bud(a, s * 0.49, 1.6, -1.03, 0.96, 0.09, 0.53, 0, s * -0.46)
        }
        bud(a, 0, 1.95, -1.09, 0.1, 0.71, 0.51, 0.36)
        for (let j = 0; j < 4; j++)
          bud(j === 3 ? a : c, 0, 0.095 + j * 0.1, 0, 0.44 + j * 0.09, 0.23, 0.96 + j * 0.15)
        edge(0, 0.41, 0, 0.56, 1.04, trim)
        box(ivory, 0, 0.47, -0.13, 0.41, 0.18, 0.47)
        for (let s of signs) for (let j = -1; j <= 1; j++) ring(gold, s * 0.301, 0.29, j * 0.27, 0.11, 0, F)
        break
      }
      case 'sky-dock':
      case 'gangplank':
      case 'bridge-rope': {
        const dock = t === 'sky-dock',
          rope = t === 'bridge-rope',
          len = dock ? 2 : 3,
          w = dock ? 1.95 : 0.95,
          n = dock ? 9 : 13
        for (let j = 0; j < n; j++) {
          const u = (j + 0.5) / n,
            z = (u - 0.5) * len,
            y = dock ? 0.35 : rope ? 0.212 - 0.15 * sin(PI * u) : 0.035
          box(j % 3 ? c : l, 0, y, z, w, 0.078, len / n - 0.009)
          for (let s of signs) box(b, s * w * 0.4, y - 0.055, z, 0.074, 0.06, len / n + 0.008)
        }
        for (let s of signs)
          for (let d of signs) {
            let x = s * w * 0.49,
              z = d * (len / 2 - 0.08)
            if (!rope && !dock) continue
            trunk(x, 0, z, 0.86, 0.14)
            finish(x, 0.86, z, 0.145)
            if (rope)
              for (let j = 0; j < 6; j++) {
                const r = len / 12 - 0.014,
                  prev = 0.77 - 0.23 * sin((j * PI) / 12),
                  next = 0.77 - 0.23 * sin(((j + 1) * PI) / 12)
                beam(ivory, x, prev, z - j * r * d, x, next, z - (j + 1) * r * d, 0.034)
                if (j % 2 === 1) beam(ivory, x, next, z - (j + 1) * r * d, x, 0.13, z - (j + 1) * r * d, 0.023)
              }
          }
        break
      }
      case 'cargo-crane':
        postbase(0.22)
        strut(0, 0.27, 0, 1.38)
        beam(c, -0.39, 0.83, 0, 0.97, 1.62, 0, 0.13)
        beam(b, 0, 1.55, 0, 0.88, 1.56, 0, 0.082)
        beam(b, 0, 0.7, 0, 0.54, 1.39, 0, 0.081)
        box(iron, -0.36, 0.68, 0, 0.37, 0.41, 0.38)
        for (let x of [0, 0.91]) {
          discs(x, 1.57, 0.084, 0.21)
          beam(ivory, x, 1.62, 0.084, 0.91, 1.62, 0.084, 0.024)
        }
        beam(ivory, 0.98, 1.56, 0.084, 0.98, 0.73, 0.084, 0.021)
        ring(iron, 0.98, 0.68, 0.084, 0.169)
        box(oak, 0.98, 0.418, 0.084, 0.44, 0.42, 0.44)
        edge(0.98, 0.53, 0.084, 0.44, 0.44, bark)
        edge(0.98, 0.3, 0.084, 0.44, 0.44, bark)
        break
      case 'mooring-post':
        trunk(0, 0, 0, 0.7, 0.34)
        for (let j = 0; j < 4; j++) ring(j % 2 ? ivory : a, 0, 0.31 + j * 0.059, 0, 0.378, F)
        box(c, 0, 0.46, 0, 0.72, 0.1, 0.1)
        finish(0, 0.7, 0, 0.29)
        break
      case 'anchor':
        cyl(c, 0, 0.67, 0, 0.093, 1.03)
        ring(trim, 0, 1.23, 0, 0.25)
        box(a, 0, 1.01, 0, 0.66, 0.085, 0.11)
        for (let s of signs) {
          beam(c, 0, 0.08, 0, s * 0.26, 0.177, 0, 0.101)
          beam(c, s * 0.26, 0.177, 0, s * 0.43, 0.43, 0, 0.085)
          gem(c, s * 0.432, 0.464, 0, 0.19, 0.31, 0.12, 0, 0, -s * 0.33)
        }
        ring(trim, 0, 0.65, 0, 0.153, F)
        break
      case 'ship-wheel':
        postbase(0.47)
        group(0, 0.788, 0.19, 0, 0, 0, () => spokeWheel(0.435, 4))
        break
      case 'signal-mast':
        strut(0, 0, 0, 1.78)
        box(c, 0, 1.34, 0, 1.12, 0.073, 0.073)
        finish(0, 1.77, 0)
        for (let j = 0; j < 3; j++) {
          const x = 0.352 * (j - 1)
          beam(ivory, x, 1.36, 0, x, 0.96 + j * 0.12, 0, 0.016)
          box([wine, ivory, a][j], x, 0.83 + j * 0.12, 0, 0.256, 0.26, 0.025)
          emblem(x, 0.83 + j * 0.12, 0.023, 0.09)
        }
        break
      case 'telescope':
        circle(3, 0.314, 0.042, () => beam(c, 0, 0, 0, 0, 0.733, -0.316, 0.055))
        group(0, 0.845, 0, 1.12, 0, 0, () => {
          for (let j = 0; j < 3; j++) pipes(0, 0.27 * j - 0.4, 0, 0.275, 0.088 + 0.055 * j, j === 1 ? b : gold)
          cyl(a, 0, 0.438, 0, 0.169, 0.022, 1, 16)
        })
        break
      case 'life-ring':
        trunk(0, 0, 0, 1.03)
        box(c, 0, 0.82, 0, 0.58, 0.065, 0.14)
        ring(wine, 0, 0.542, 0.103, 0.634)
        for (let j = 0; j < 4; j++)
          group(0, 0.542, 0.102, 0, 0, j * F + 0.41, () => box(ivory, 0, 0.267, 0, 0.087, 0.104, 0.103))
        break
      case 'fish-rack':
        for (let x of [-0.56, 0.56]) strut(x, 0, 0, 1)
        box(c, 0, 0.999, 0, 1.26, 0.06, 0.074)
        for (let j = 0; j < 5; j++) {
          let x = (j - 2) * 0.2,
            y = 0.48 + (j % 2) * 0.145
          beam(ivory, x, 1, 0, x, y + 0.174, 0, 0.012)
          bud(j % 2 ? a : '#a5b1bc', x, y, 0, 0.172, 0.441, 0.104)
          gem(a, x, y + 0.183, 0, 0.212, 0.129, 0.064)
          bud(black, x, y - 0.103, 0.052, 0.033, 0.033, 0.03)
        }
        break
      case 'lighthouse':
        cyl(ivory, 0, 1.16, 0, 1.1, 2.32, 0.58, 14)
        for (let j of [0, 1, 2])
          cyl(j === 0 ? grey : wine, 0, 0.14 + j * 0.73, 0, 1.122 - 0.145 * j, 0.289, 0.953, 14)
        cyl(b, 0, 2.32, 0, 0.91, 0.088, 1, 16)
        cyl('#ffd380', 0, 2.562, 0, 0.56, 0.42, 1, 12)
        circle(8, 0.305, 2.547, () => box(iron, 0, 0, 0, 0.041, 0.432, 0.04))
        cone(a, 0, 2.925, 0, 0.935, 0.38, 0.935)
        finish(0, 3.103, 0)
        box(c, 0, 0.279, 0.537, 0.348, 0.549, 0.1)
        for (let j = 0; j < 3; j++) discs(0, 0.89 + j * 0.534, 0.464 - j * 0.051, 0.182)
        break
      case 'shell':
      case 'pearl-clam': {
        for (let j = 0; j <= (t === 'shell' ? 0 : 1); j++)
          group(0, 0.071, -0.232, j ? -angle * 0.96 : 0, 0, 0, () => {
            for (let n = -5; n <= 5; n++)
              group(0, 0, 0, 0, n * 0.21, 0, () => bud(n % 2 ? l : c, 0, 0.107 * j, 0.238, 0.152, 0.156, 0.527))
            bud(b, 0, 0.092 * j, 0.211, 0.56, 0.143, 0.39)
          })
        if (t === 'pearl-clam') piece('orb', '#fff4ed', 0, 0.166, 0.044, 0.203, 0.204, 0.203)
        break
      }
      case 'fan-coral':
      case 'coral-branch': {
        bud(grey, 0, 0.078, 0, 0.678, 0.211, 0.389)
        const branch = (x, y, z, r, h, n) => {
          let X = x + sin(r) * h,
            Y = y + cos(r) * h,
            Z = z + (t === 'fan-coral' ? 0 : 0.071 * (n % 2 ? 1 : -1))
          beam(n ? c : l, x, y, z, X, Y, Z, 0.028 + n * 0.023)
          if (n) {
            for (let s of signs) branch(X, Y, Z, r + s * 0.497, h * 0.796, n - 1)
          } else bud(a, X, Y, Z, 0.066, 0.094, 0.067)
        }
        if (t === 'fan-coral') for (let j = -1; j <= 1; j++) branch(j * 0.102, 0.123, 0, j * 0.61, 0.26, 3)
        else circle(4, 0.117, 0.091, (j) => branch(0, 0, 0, j % 2 ? 0.508 : 0.137, j % 2 ? 0.225 : 0.379, 2))
        break
      }
      case 'barrel-sponge':
      case 'sea-anemone':
        circle(5, 0.186, 0.002, (j) => {
          const h = 0.36 + 0.091 * ((j + 2 * i) % 4)
          group(0, 0, 0, 0.23, 0, 0, () => {
            if (t === 'barrel-sponge') {
              cyl(j % 2 ? l : c, 0, h / 2, 0, 0.162, h, 1.31, 12)
              cyl(b, 0, h, 0, 0.15, 0.002, 1, 12)
              ring(a, 0, h, 0, 0.218, F)
            } else {
              for (let n of [-1, 0, 1]) {
                bud(c, 0.074 * n, h * 0.45, 0, 0.092, h, 0.098, 0, 0, -n * 0.28)
                bud(a, 0.146 * n, h * 0.86, 0, 0.104, 0.117, 0.105)
              }
            }
          })
        })
        break
      case 'kelp':
      case 'palm-fern':
        circle(7, 0.077, 0, (j) => {
          if (t === 'kelp')
            for (let n = 0; n < 5 + (j % 4); n++) {
              const x = 0.071 * sin(n * 0.95 + j),
                y = n * 0.112,
                z = 0.03 * n
              bud(n % 2 ? c : l, x, y + 0.09, z, 0.119, 0.239, 0.072, 0.121, 0, -0.338 * cos(n * 0.95 + j))
            }
          else {
            beam(b, 0, 0, 0, 0, 0.29, 0.48, 0.02)
            for (let n = 0; n < 6; n++)
              for (let s of signs)
                bud(
                  (j + n) % 2 ? c : l,
                  s * 0.066,
                  0.07 + n * 0.044,
                  n * 0.071 + 0.071,
                  0.07,
                  0.052,
                  0.21,
                  -0.38,
                  s * 0.92,
                )
          }
        })
        break
      case 'sea-star':
        circle(5, 0.24, 0.071, () => {
          bud(c, 0, 0, 0, 0.203, 0.129, 0.542, 0.12)
          for (let j = 0; j < 3; j++) bud(a, 0, 0.067 - j * 0.011, j * 0.063, 0.036, 0.036, 0.036)
        })
        ball(l, 0, 0.074, 0, 0.316, 0.17, 0.316)
        break
      case 'flooded-ruin':
        box(grey, 0, 0.077, 0, 0.96, 0.154, 0.63)
        for (let s of signs) {
          const h = s === 1 ? 0.52 : 1.21
          cyl(c, 0.3 * s, h / 2, 0, 0.25, h, 0.91, 10)
          cyl(b, 0.3 * s, h, 0, 0.301, 0.079)
          for (let j = 0; j < 5; j++)
            bud(j % 2 ? green : a, s * 0.287 + 0.078 * sin(j), h - j * 0.086, 0.117, 0.121, 0.194, 0.071)
        }
        break
      case 'lotus':
      case 'lily-pad':
        cyl(t === 'lotus' ? green : c, 0, 0.012, 0, 0.658, 0.025, 1, 16)
        circle(9, 0.15, 0.028, () => box('#87b259', 0, 0, 0, 0.014, 0.009, 0.29))
        if (t === 'lotus') {
          for (let j = 0; j < 2; j++)
            circle(
              8,
              0.121 - j * 0.049,
              0.089 + j * 0.059,
              () => bud(j ? a : c, 0, 0, 0, 0.115, 0.101, 0.183, -0.49 - j * 0.29),
              j * 0.4,
            )
          ball('#ffd84e', 0, 0.177, 0, 0.117, 0.143, 0.117)
        }
        break
      case 'blossom-tree':
      case 'wisteria': {
        trunk(0, 0, 0, 0.954, 0.238)
        circle(7, 0, 0.639, (j) => {
          const h = 0.53 + 0.174 * (j % 3),
            r = 0.49 + 0.114 * (j % 2)
          beam(bark, 0, 0, 0, 0, h, r, 0.118)
          for (let x of [-0.182, 0.163]) ball(j % 2 ? c : l, x, h + 0.206, r, 0.594, 0.53, 0.624)
          for (let n = 0; n < 4; n++) {
            let z = r + 0.166 + 0.126 * sin(n),
              x = (n - 1.5) * 0.159
            if (t === 'wisteria') bud(n % 2 ? l : c, x, h - 0.139, z, 0.184, 0.78 + 0.242 * sin(n + j), 0.173)
            else {
              bud(a, x, h + 0.401, z, 0.16, 0.151, 0.18)
              bud(l, x, h + 0.226, z + 0.091, 0.211, 0.181, 0.149)
            }
          }
        })
        ball(l, 0, 1.882, 0, 0.96, 0.794, 1.03)
        break
      }
      case 'rose-arch':
      case 'hedge-arch': {
        for (let x of [-0.81, 0.81]) {
          for (let z of [-0.12, 0.12]) box(bark, x, 0.662, z, 0.097, 1.324, 0.077)
          for (let j = 0; j < 5; j++) {
            ball(t === 'rose-arch' ? green : c, x, 0.187 + j * 0.244, 0, 0.412, 0.398, 0.55)
            if (t === 'rose-arch')
              group(x + 0.097 * cos(j * 3.57), 0.187 + j * 0.244, 0.224, 0.918, 0, 0, () => flower(0, 0, 0, c, 0.151))
          }
        }
        for (let j = 0; j <= 12; j++) {
          let phi = (j * PI) / 12,
            x = 0.81 * cos(phi),
            y = 1.258 + 0.684 * sin(phi)
          ball(j % 2 ? green : '#638e43', x, y, 0, 0.39, 0.39, 0.534)
          if (t === 'rose-arch') group(x, y + 0.127, 0.214, 0.856, 0, 0, () => flower(0, 0, 0, j % 2 ? c : l, 0.144))
        }
        break
      }
      case 'sundial':
        postbase(0.677)
        cyl(c, 0, 0.757, 0, 0.709, 0.099, 1, 20)
        circle(12, 0.276, 0.818, () => box(a, 0, 0, 0, 0.026, 0.018, 0.081))
        gem(trim, 0, 0.907, 0, 0.053, 0.276, 0.321, 0.686)
        break
      case 'beehive':
        posts(0.209, 0.211, 0.291)
        planks(0.618, 0.606, 0.296, 5, oak)
        for (let n = 0; n < 8; n++)
          cyl(n % 2 ? '#eaaa44' : '#d38c36', 0, 0.364 + n * 0.074, 0, 0.579 - 0.005 * n * n, 0.078, 0.98, 14)
        cyl(dark, 0, 0.475, 0.266, 0.112, 0.072, 1, 10, F)
        finish(0, 0.938, 0, 0.126)
        break
      case 'greenhouse':
        posts(0.887, 0.797, 1.151, 0.1, c)
        edge(0, 1.178, 0, 1.791, 1.612, b)
        for (let s of signs) {
          group(s * 0.866, 0.042, 0, 0, F, 0, () => {
            lattice(0, 0.596, 0, 1.566, 1.127, ivory)
            box(c, 0, 0.166, 0, 1.612, 0.292, 0.099)
          })
          for (let j = -2; j <= 2; j++) beam(ivory, 0.902 * s, 1.168, 0.4 * j, 0, 1.746, 0.4 * j, 0.047)
          for (let j = -1; j <= 1; j++) {
            pot(0.49 * s, 0, 0.48 * j)
            bud(green, 0.49 * s, 0.499, 0.48 * j, 0.409, 0.653, 0.388)
            flower(0.49 * s, 0.791, 0.48 * j, a)
          }
        }
        box(b, 0, 1.745, 0, 0.09, 0.09, 1.756)
        lattice(0, 0.614, -0.788, 1.749, 1.132, c)
        break
      case 'vineyard':
        for (let x of [-0.78, 0.0, 0.78]) strut(x, 0, 0, 1.01, bark)
        for (let j = 0; j < 2; j++) {
          box(bark, 0, 0.442 + j * 0.437, 0, 1.691, 0.046, 0.05)
          for (let n = 0; n < 7; n++) {
            let x = (n - 3) * 0.23,
              y = 0.484 + j * 0.439
            bud(n % 2 ? c : l, x, y, 0, 0.326, 0.277, 0.32)
            for (let s of signs) bud(i ? a : '#614381', x + s * 0.038, y - 0.127, 0.119, 0.109, 0.232, 0.113)
          }
        }
        break
      case 'flour-mill':
        cyl(ivory, 0, 1, 0, 1.718, 2, 0.721, 12)
        cone(b, 0, 2.454, 0, 1.89, 1.05, 1.89)
        finish(0, 2.935, 0)
        box(bark, 0, 0.43, 0.837, 0.471, 0.854, 0.097)
        for (let j = 0; j < 4; j++)
          group(0, 1.727, 0.99, 0, 0, j * F + 0.638, () => {
            box(bark, 0, 0.746, 0, 0.076, 1.601, 0.09)
            for (let n = 0; n < 7; n++)
              box(n % 2 ? ivory : '#e6cba6', 0.177, 0.496 + n * 0.154, 0, 0.349, 0.142, 0.045)
            box(bark, 0.351, 0.953, 0, 0.04, 1.08, 0.073)
          })
        discs(0, 1.727, 1.041, 0.24)
        break
      case 'garden-fountain':
        for (let j = 0; j < 2; j++) {
          const h = 0.188 + j * 0.52,
            r = 1.542 - j * 0.754
          cyl(c, 0, h - 0.082, 0, r * 0.79, 0.196, 1.274, 18)
          cyl('#51acae', 0, h + 0.019, 0, r * 0.91, 0.011, 1, 18)
          ring(l, 0, h + 0.036, 0, r, F)
          cyl(b, 0, h + 0.232, 0, 0.273 - j * 0.113, 0.421, 0.686, 10)
        }
        circle(7, 0.346, 0.688, () => {
          beam('#79cecf', 0, 0, 0, 0, -0.49, 0.121, 0.038)
          bud('#a9ede6', 0, -0.44, 0.117, 0.124, 0.083, 0.094)
        })
        ball(trim, 0, 1.166, 0, 0.236, 0.236, 0.236)
        break
      case 'pumpkin-patch':
      case 'carrot-bed':
        box('#614130', 0, 0.049, 0, 0.932, 0.103, 0.925)
        for (let z of [-0.217, 0.219])
          for (let x of [-0.217, 0.219])
            group(x, 0.099, z, 0, x * 6, 0, () => {
              if (t === 'pumpkin-patch') {
                circle(7, 0.085, 0.116, () => bud(i ? c : '#e58331', 0, 0, 0, 0.166, 0.266, 0.177))
                cyl(green, 0, 0.261, 0, 0.069, 0.105, 0.71)
              } else {
                bud('#e67824', 0, 0.041, 0, 0.113, 0.134, 0.133)
                circle(6, 0.061, 0.166, () => bud(c, 0, 0, 0, 0.081, 0.261, 0.068, 0.611))
              }
            })
        break
      case 'scarecrow':
        strut(0, 0, 0, 1.62, bark)
        box(bark, 0, 1, 0, 1.151, 0.071, 0.084)
        cyl(c, 0, 0.837, 0, 0.46, 0.512, 0.758)
        for (let s of signs) {
          box(c, s * 0.305, 0.958, 0, 0.352, 0.21, 0.207, 0, 0, -s * 0.21)
          eye(s * 0.072, 1.29, 0.149, 0.034)
        }
        ball('#dbaf65', 0, 1.305, 0, 0.359, 0.364, 0.357)
        cyl(oak, 0, 1.473, 0, 0.588, 0.047, 0.95, 16)
        cone(trim, 0, 1.629, 0, 0.398, 0.316, 0.416)
        break
      case 'herb-rack':
      case 'potion-stand':
      case 'specimen-case': {
        const tall = t === 'specimen-case',
          h = tall ? 1.19 : 0.72
        posts(0.512, 0.189, h, 0.074, c)
        if (tall) {
          box(b, 0, h / 2, -0.189, 1.04, h, 0.064)
          group(-0.511, 0, 0.216, 0, -angle, 0, () =>
            group(0.512, 0, 0, 0, 0, 0, () => {
              panel(1.039, h, 0, c)
              emblem(0.398, 0.599, 0.076, 0.105)
              lattice(0, h * 0.5, 0.051, 0.731, h * 0.601, trim)
            }),
          )
        }
        for (let j = 0; j < 3; j++) {
          let y = 0.104 + j * (h - 0.14) * 0.5
          box(c, 0, y, 0, 1.108, 0.064, 0.472)
          for (let n = -2; n <= 2; n++) {
            let x = n * 0.187,
              m = [a, wine, '#65a2ac', '#dbb65b', green][n + 2]
            if (t === 'herb-rack') {
              if (j === 2) continue
              for (let u of [-1, 0, 1])
                bud(n % 2 ? green : '#92a453', x + 0.041 * u, y + 0.156, 0.024, 0.078, 0.224, 0.095, 0, 0, -0.331 * u)
              box(ivory, x, y + 0.092, 0, 0.118, 0.052, 0.135)
            } else if (!tall) bottle(x, y + 0.036, 0, m, 0.104 + 0.013 * sin(n))
            else if (j < 2) gem(m, x, y + 0.218, 0, 0.171, 0.351, 0.173)
          }
        }
        break
      }
      case 'cauldron':
      case 'mortar': {
        const large = t === 'cauldron',
          r = large ? 0.793 : 0.387
        cyl(b, 0, r * 0.276, 0, r * 0.619, r * 0.561, 1.571, 14)
        cyl(c, 0, r * 0.586, 0, r * 0.977, r * 0.273, 0.788, 14)
        ring(a, 0, r * 0.722, 0, r * 0.881, F)
        cyl(large ? a : green, 0, r * 0.726, 0, r * 0.706, 0.009, 1, 16)
        if (large) {
          for (let s of signs) ring(iron, 0.398 * s, 0.408, 0, 0.195)
          circle(5, 0.174, r * 0.742, (j) => bud(a, 0, 0, 0, 0.082 + 0.04 * sin(j), 0.102, 0.081))
        } else {
          beam(ivory, 0, 0.259, 0, 0.195, 0.503, 0, 0.064)
          ball(ivory, 0.195, 0.503, 0, 0.119, 0.117, 0.11)
        }
        break
      }
      case 'alchemy-desk':
      case 'bread-counter':
      case 'banquet-table': {
        const feast = t === 'banquet-table',
          w = feast ? 1.094 : 0.754
        posts(w - 0.094, 0.321, 0.642, 0.103, c)
        planks(w * 2, 0.872, 0.659, 7)
        edge(0, 0.67, 0, w * 2, 0.866, b)
        if (t === 'alchemy-desk') {
          for (let j = 0; j < 4; j++) bottle(0.335 + j * 0.093, 0.699, -0.242, [a, wine, green, trim][j], 0.096)
          box(ivory, 0.195, 0.719, 0.171, 0.336, 0.041, 0.296, 0, 0.19)
          box(bark, 0.164, 0.758, 0.146, 0.012, 0.011, 0.317, 0, 0.6)
          group(-0.384, 0.7, 0, 0, 0, 0, () => drawExpansion({ ...v, shape: 'alembic' }, k), 0.621)
        } else if (feast) {
          box(a, 0, 0.706, 0, 2.214, 0.026, 0.313)
          for (let s of signs)
            for (let j = -2; j <= 2; j++) {
              const x = 0.436 * j,
                z = 0.263 * s
              cyl(ivory, x, 0.715, z, 0.252, 0.023, 1, 14)
              ring(trim, x, 0.731, z, 0.222, F)
              cyl(trim, x + 0.15, 0.773, z, 0.063, 0.116, 1.441)
            }
          for (let x of [-0.66, 0, 0.66]) bottle(x, 0.722, 0, wine, 0.152)
        } else {
          for (let s of signs)
            for (let j = -2; j <= 2; j++) {
              let x = 0.271 * j,
                z = s * 0.189
              bud(oak, x, 0.786, z, 0.218, 0.171, 0.363, 0, 0.173)
              for (let n of [-1, 0, 1]) box('#efc388', x, 0.862, z + n * 0.072, 0.125, 0.022, 0.026, 0, 0.326)
            }
        }
        break
      }
      case 'alembic':
        circle(3, 0.209, 0.281, () => box(bark, 0, 0, 0, 0.054, 0.552, 0.061))
        ring(trim, 0, 0.501, 0, 0.507, F)
        cone('#d47e46', 0, 0.44, 0, 0.455, 0.513, 0.452)
        ball(a, 0, 0.567, 0, 0.429, 0.497, 0.425)
        pipes(0, 0.777, 0, 0.177, 0.087, trim)
        beam(trim, 0, 0.944, 0, 0.494, 0.647, 0, 0.041)
        beam(trim, 0.494, 0.647, 0, 0.494, 0.441, 0, 0.042)
        bottle(0.496, 0, 0, '#9acaca', 0.216)
        break
      case 'bottled-venom':
        bottle(0, 0, 0, c, 0.347)
        ring(trim, 0, 0.428, 0, 0.243, F)
        emblem(0, 0.236, 0.212, 0.129)
        break
      case 'crystal-press':
        box(c, 0, 0.05, 0, 0.758, 0.1, 0.515)
        for (let x of [-0.288, 0.288]) strut(x, 0.098, 0, 0.766, c)
        box(c, 0, 0.895, 0, 0.789, 0.092, 0.226)
        cyl(a, 0, 0.888, 0, 0.062, 0.499)
        box(iron, 0, 1.156, 0, 0.503, 0.061, 0.069)
        box(iron, 0, 0.617, 0, 0.366, 0.095, 0.311)
        gem(a, 0, 0.326, 0, 0.313, 0.437, 0.329)
        break
      case 'astrolabe':
        postbase(0.409)
        for (let j = 0; j < 4; j++) ring(j % 2 ? c : a, 0, 0.886, 0, 0.897 - j * 0.108, 0.31 * j, 0.716 * j)
        ball(gold, 0, 0.889, 0, 0.178, 0.18, 0.173)
        for (let s of signs) gem(a, s * 0.297, 0.887, 0, 0.14, 0.138, 0.139)
        break
      case 'rune-altar':
        postbase(0.611)
        planks(1.033, 0.689, 0.716, 1)
        edge(0, 0.716, 0, 1.012, 0.698, a)
        for (let j = -2; j <= 2; j++) emblem(j * 0.196, 0.706, 0.379, 0.084)
        gem(a, 0, 1.119, 0, 0.279, 0.52, 0.287)
        circle(5, 0.224, 1.118, () => gem(a, 0, 0, 0, 0.081, 0.149, 0.071))
        break
      case 'standing-stones':
      case 'prayer-stones': {
        const tall = t === 'standing-stones'
        circle(tall ? 5 : 3, tall ? 0.747 : 0.346, 0, (j) => {
          if (tall) {
            let h = 1.213 + 0.291 * cos(j + i)
            box(c, 0, h / 2, 0, 0.459, h, 0.382, 0, 0.102, 0.069 * sin(j))
            bud(l, 0, h, 0, 0.526, 0.286, 0.442)
            for (let n = 0; n < 3; n++) emblem(0, h * (0.31 + n * 0.226), 0.211, 0.096)
          } else
            for (let n = 0; n < 5; n++)
              bud(n % 2 ? c : l, 0, 0.059 + 0.094 * n, 0, 0.385 - n * 0.053, 0.14, 0.283 - n * 0.039, 0, n * 0.481)
        })
        break
      }
      case 'shrine-gate':
        for (let x of [-0.719, 0.719]) {
          pipes(x, 0, 0, 1.979, 0.185, wine)
          cyl(grey, x, 0.112, 0, 0.326, 0.227, 0.83)
        }
        for (let j = 0; j < 2; j++) box(wine, 0, 1.578 + j * 0.332, 0, 2.059 + j * 0.445, 0.127, 0.154)
        box(c, 0, 2.031, 0, 2.666, 0.103, 0.229)
        box(a, 0, 1.761, 0.096, 0.193, 0.353, 0.082)
        for (let s of signs) beam(c, s * 1.21, 2.034, 0, s * 1.472, 2.128, 0, 0.095)
        break
      case 'brass-idol':
        postbase(0.247)
        group(
          0,
          0.322,
          0,
          0,
          0,
          0,
          () =>
            k.actor({
              kind: 'monster',
              shape: 'angel',
              pose: 'guard',
              color: c,
              skin: c,
              accent: a,
              hair: b,
              armour: 'plate',
            }),
          0.811,
        )
        ring(trim, 0, 1.163, -0.14, 0.6)
        break
      case 'incense':
      case 'censer':
        if (t === 'incense') {
          cyl(c, 0, 0.062, 0, 0.551, 0.117, 0.796, 12)
          for (let j = -2; j <= 2; j++) beam(bark, 0, 0.094, 0, j * 0.094, 0.48, 0, 0.024)
        } else {
          postbase(0.213)
          cyl(a, 0, 0.341, 0, 0.342, 0.218, 0.483, 12)
          ring(c, 0, 0.478, 0, 0.114)
          circle(5, 0.126, 0.343, () => bud(dark, 0, 0, 0, 0.06, 0.068, 0.06))
        }
        break
      case 'vault':
      case 'sarcophagus': {
        const safe = t === 'vault'
        if (safe) {
          for (let s of signs) {
            box(c, s * 0.47, 0.526, 0, 0.092, 1.052, 0.813)
            box(c, 0, 0.525 + s * 0.475, 0, 0.958, 0.094, 0.815)
          }
          box(b, 0, 0.513, -0.355, 0.934, 0.956, 0.095)
          for (let j = 0; j < 5; j++) cyl(trim, 0.142 * (j - 2), 0.204, 0.063, 0.122, 0.213 + j * 0.019)
          group(-0.479, 0.526, 0.401, 0, -angle, 0, () => {
            box(c, 0.479, 0, 0, 0.967, 0.931, 0.113)
            box(b, 0.479, 0, 0.062, 0.86, 0.81, 0.04)
            group(0.479, 0, 0.153, 0, 0, 0, () => spokeWheel(0.248, 3, trim))
          })
        } else {
          box(b, 0, 0.092, 0, 0.852, 0.171, 1.569)
          for (let s of signs) {
            box(c, s * 0.373, 0.312, 0, 0.086, 0.339, 1.532)
            box(c, 0, 0.312, s * 0.72, 0.781, 0.341, 0.096)
          }
          group(-0.433, 0.484, 0, 0, 0, angle, () => {
            box(c, 0.433, 0, 0, 0.862, 0.131, 1.613)
            bud(a, 0.433, 0.112, -0.408, 0.302, 0.238, 0.32)
            bud(a, 0.433, 0.103, 0.144, 0.447, 0.226, 0.843)
            for (let j = -2; j <= 2; j++) box(trim, 0.433, 0.206, 0.132 + j * 0.113, 0.263, 0.027, 0.026)
          })
        }
        break
      }
      case 'minecart':
      case 'ore-cart':
        for (let s of signs)
          for (let d of signs) group(0.33 * s, 0.122, 0.299 * d, 0, F, 0, () => spokeWheel(0.129, 3, iron))
        planks(0.718, 0.933, 0.262, 5, b)
        for (let j = 0; j < 4; j++) edge(0, 0.359 + j * 0.087, 0, 0.682 + j * 0.032, 0.909 + j * 0.023, j % 2 ? c : l)
        for (let s of signs) for (let d of signs) box(a, s * 0.38, 0.485, d * 0.486, 0.071, 0.474, 0.071)
        if (t === 'ore-cart')
          for (let j = 0; j < 13; j++)
            gem(
              j % 3 ? grey : a,
              0.228 * sin(j * 2.51),
              0.671,
              0.289 * cos(j * 1.571),
              0.278,
              0.326 + 0.217 * sin(j),
              0.263,
            )
        break
      case 'mine-rail':
        for (let j = -2; j <= 2; j++) box(bark, 0, 0.024, j * 0.2, 0.953, 0.049, 0.119)
        for (let s of signs) box(c, s * 0.322, 0.079, 0, 0.072, 0.066, 1)
        break
      case 'mine-arch':
        for (let s of signs) {
          box(oak, s * 0.872, 0.768, 0, 0.164, 1.527, 0.18)
          beam(bark, s * 0.869, 0.954, 0, s * 0.36, 1.517, 0, 0.148)
          box(iron, s * 0.867, 0.207, 0, 0.187, 0.27, 0.211)
        }
        box(oak, 0, 1.605, 0, 2.106, 0.214, 0.199)
        for (let x of [-0.836, 0.836]) discs(x, 1.596, 0.107, 0.132)
        break
      case 'steam-engine':
        for (let x of [-0.46, 0.46])
          for (let z of [-0.379, 0.379]) group(x, 0.234, z, 0, F, 0, () => spokeWheel(0.226, 3, b))
        box(a, 0, 0.466, 0, 1.011, 0.131, 1.719)
        cyl(c, 0, 0.845, 0.15, 0.738, 1.356, 1, 14, F)
        for (let j = -1; j <= 1; j++) ring(a, 0, 0.845, 0.456 + j * 0.333, 0.794)
        cyl(b, 0, 0.852, 0.847, 0.532, 0.073, 1, 14, F)
        emblem(0, 0.851, 0.891, 0.229)
        pipes(0, 1.161, 0.459, 0.446, 0.19)
        group(0, 0.512, -0.56, 0, 0, 0, () => posts(0.423, 0.27, 0.934, 0.072, a))
        box(b, 0, 1.486, -0.553, 1.031, 0.113, 0.762)
        break
      case 'gear-wheel':
        group(0, 0.581, 0, 0, 0, 0, () => {
          spokeWheel(0.421, 4)
          for (let j = 0; j < 12; j++)
            group(0, 0, 0, 0, 0, (PI * j) / 6, () => box(b, 0, 0.435, 0, 0.104, 0.144, 0.119))
        })
        break
      case 'blast-furnace':
        cyl(c, 0, 0.639, 0, 1.102, 1.276, 0.791, 14)
        cyl(b, 0, 1.437, 0, 0.891, 0.343, 0.337, 12)
        pipes(0, 1.593, 0, 0.571, 0.369)
        for (let y of [0.083, 0.973]) ring(a, 0, y, 0, 1.132 - 0.167 * y, F)
        box(black, 0, 0.483, 0.507, 0.591, 0.674, 0.071)
        if (v.open || angle > 0.1) fire('#fe7b26', 0, 0.425, 0.581, 0.39)
        group(-0.311, 0.485, 0.56, 0, -angle, 0, () => {
          box(b, 0.308, 0, 0, 0.616, 0.662, 0.058)
          for (let j = -2; j <= 2; j++) box(iron, 0.309 + j * 0.109, 0, 0.05, 0.046, 0.587, 0.041)
        })
        break
      case 'smith-bellows':
        for (let j = 0; j < 5; j++) bud(j % 2 ? oak : c, 0, 0.071 + j * 0.073, 0, 0.663, 0.175, 0.951)
        cyl(a, 0, 0.175, 0.477, 0.122, 0.346, 0.476, 9, F)
        for (let j of [0.083, 0.364]) box(bark, 0, j, -0.553, 0.082, 0.056, 0.479)
        break
      case 'water-pump':
        pipes(0, 0.071, 0, 0.84, 0.191)
        cyl(c, 0, 0.074, 0, 0.364, 0.15, 0.71)
        beam(c, 0, 0.602, 0, 0, 0.606, 0.298, 0.083)
        cyl(a, 0, 0.561, 0.298, 0.101, 0.141)
        beam(bark, 0, 0.923, 0, 0.434, 0.607, 0, 0.062)
        discs(0, 0.899, 0.077, 0.176)
        break
      case 'pressure-dial':
        pipes(0, 0.015, 0, 0.44, 0.132)
        cyl(c, 0, 0.542, 0, 0.562, 0.169, 1, 18, F)
        cyl(ivory, 0, 0.542, 0.1, 0.462, 0.036, 1, 18, F)
        for (let j = -3; j <= 3; j++)
          group(0, 0.542, 0.121, 0, 0, j * 0.603, () => box(black, 0, 0.171, 0, 0.021, 0.053, 0.024))
        beam(wine, 0, 0.542, 0.129, 0.103, 0.651, 0.129, 0.027)
        discs(0, 0.542, 0.141, 0.071)
        break
      case 'trapdoor':
        box(black, 0, 0.016, 0, 0.996, 0.031, 0.991)
        edge(0, 0.049, 0, 0.951, 0.948, iron)
        group(0, 0.082, -0.429, -angle, 0, 0, () => {
          group(0, 0, 0.428, 0, 0, 0, () => planks(0.849, 0.837, 0, 6))
          for (let x of [-0.266, 0.266]) box(iron, x, 0.058, 0.42, 0.071, 0.032, 0.821)
          ring(trim, 0, 0.082, 0.661, 0.14, F)
        })
        break
      case 'barricade':
        for (let s of signs)
          for (let x of [-0.483, 0.486]) {
            beam(c, x, 0.034, 0.419 * s, x, 0.868, -0.332 * s, 0.121)
            cone(ivory, x, 0.936, -0.389 * s, 0.171, 0.251, 0.164, -0.729 * s)
          }
        box(bark, 0, 0.443, 0, 1.431, 0.144, 0.164)
        for (let x of [-0.495, 0.498]) ring(a, x, 0.451, 0, 0.288, 0, F)
        break
      case 'pavise':
        panel(0.626, 0.922, 0)
        box(a, 0, 0.514, 0.064, 0.092, 0.74, 0.032)
        emblem(0, 0.562, 0.098, 0.241)
        beam(bark, 0, 0.65, 0, 0, 0.026, -0.55, 0.061)
        break
      case 'bedroll':
        bud(c, 0, 0.073, 0, 0.782, 0.173, 1.236)
        bud(ivory, 0, 0.126, -0.436, 0.556, 0.151, 0.329)
        box(c, 0, 0.119, 0.156, 0.631, 0.086, 0.761)
        box(a, 0, 0.176, -0.138, 0.658, 0.033, 0.145)
        for (let x of [-0.203, 0.203]) box(b, x, 0.164, 0.206, 0.034, 0.026, 0.636)
        break
      case 'expedition-tent':
        for (let s of signs) {
          box(c, 0.518 * s, 0.693, 0, 0.076, 1.736, 1.844, 0, 0, 0.644 * s)
          for (let z of [-0.893, 0.892]) {
            beam(bark, 0, 1.478, z, 1.006 * s, 0.031, z, 0.069)
            beam(ivory, 0.667 * s, 0.534, z, s * 1.32, 0.027, z * 1.311, 0.023)
            cyl(oak, s * 1.318, 0.085, z * 1.313, 0.079, 0.173)
          }
          bud(a, s * 0.477, 0.576, 0.91, 0.266, 1.006, 0.116, 0, 0, s * 0.612)
        }
        planks(1.831, 1.795, 0.046, 7, bark)
        box(bark, 0, 1.394, 0, 0.093, 0.081, 2.016)
        break
      case 'watchtower':
        posts(0.536, 0.541, 2.424, 0.138, c)
        planks(1.447, 1.441, 1.502, 8)
        for (let s of signs)
          for (let j of signs) {
            beam(c, s * 0.523, 0.072, j * 0.552, -s * 0.523, 1.462, j * 0.551, 0.079)
            beam(c, j * 0.554, 0.08, s * 0.522, j * 0.553, 1.461, -s * 0.523, 0.079)
          }
        edge(0, 1.873, 0, 1.151, 1.149, oak)
        edge(0, 2.382, 0, 1.227, 1.236, b)
        for (let x of [-0.163, 0.163]) beam(oak, x, 0.018, 0.957, x, 1.661, 0.716, 0.056)
        for (let n = 0; n < 7; n++) box(oak, 0, 0.161 + n * 0.206, 0.935 - 0.03 * n, 0.369, 0.041, 0.051)
        cyl(a, 0, 2.734, 0, 2.312, 0.713, 0.074, 4, 0, PI / 4)
        finish(0, 3.047, 0, 0.165)
        break
      case 'siege-ram':
        for (let s of signs)
          for (let d of signs) {
            group(0.544 * s, 0.21, 0.697 * d, 0, F, 0, () => spokeWheel(0.192, 3, iron))
            beam(c, s * 0.416, 0.246, 0.69 * d, 0, 1.218, 0.692 * d, 0.116)
          }
        edge(0, 0.26, 0, 0.873, 1.476, c)
        box(c, 0, 1.221, 0, 0.14, 0.166, 1.755)
        for (let z of [-0.497, 0.498]) beam(iron, 0, 0.497, z, 0, 1.19, z, 0.046)
        cyl(bark, 0, 0.646, 0.206, 0.323, 2.207, 1, 11, F)
        cyl(iron, 0, 0.646, 1.248, 0.366, 0.311, 1.109, 11, F)
        break
      case 'training-dummy':
      case 'target':
        box(c, 0, 0.069, 0, 0.778, 0.126, 0.144)
        box(c, 0, 0.069, 0, 0.139, 0.117, 0.596)
        cyl(bark, 0, 0.55, 0, 0.102, 1.114)
        if (t === 'target') {
          for (let j = 0; j < 5; j++)
            cyl(j % 2 ? ivory : wine, 0, 0.901, 0.057 + 0.041 * j, 0.846 - 0.169 * j, 0.055, 1, 16, F)
          for (let s of signs) beam(oak, 0.102 * s, 0.846, 0.27, 0.165 * s, 0.94, 0.58, 0.024)
        } else {
          box(bark, 0, 0.896, 0, 1.034, 0.076, 0.074)
          ball(a, 0, 1.183, 0, 0.312, 0.322, 0.309)
          cyl(c, 0, 0.758, 0, 0.413, 0.521, 1.157, 10)
          ring(a, 0, 0.722, 0, 0.466, F)
          emblem(0, 0.871, 0.235, 0.137)
        }
        break
      case 'totem':
        for (let j = 0; j < 3; j++) {
          const y = 0.257 + j * 0.477
          cyl(j % 2 ? a : c, 0, y, 0, 0.401, 0.484, 1, 8)
          for (let s of signs) {
            eye(0.078 * s, y + 0.079, 0.182)
            bud(a, 0.328 * s, y - 0.052, 0, 0.598, 0.121, 0.163, 0, 0, 0.346 * s)
          }
          gem(ivory, 0, y, 0.226, 0.105, 0.29, 0.253)
        }
        finish(0, 1.504, 0, 0.362)
        break
      case 'camp-kettle':
        circle(3, 0.417, 0, () => beam(bark, 0, 0, 0, 0, 0.952, -0.452, 0.041))
        beam(iron, 0, 0.574, 0, 0, 0.885, 0, 0.019)
        ring(iron, 0, 0.509, 0, 0.254)
        ball(c, 0, 0.385, 0, 0.388, 0.311, 0.379)
        cyl(a, 0, 0.522, 0, 0.228, 0.042)
        beam(c, 0.133, 0.379, 0, 0.276, 0.522, 0, 0.079)
        ring(iron, -0.207, 0.384, 0, 0.168)
        circle(7, 0.249, 0.062, () => bud(grey, 0, 0, 0, 0.212, 0.126, 0.151))
        fire('#ff8c34', 0, 0.155, 0, 0.256)
        break
      case 'theatre-stage':
        box(c, 0, 0.191, 0, 3, 0.38, 1.781)
        planks(3, 1.822, 0.424, 11, oak)
        for (let s of signs) {
          box(c, s * 1.39, 1.307, -0.696, 0.144, 1.856, 0.137)
          for (let j = 0; j < 4; j++)
            bud(
              j % 2 ? a : tint(a, 0.69),
              s * (1.393 - 0.092 * j),
              1.338,
              -0.541,
              0.238,
              1.917,
              0.17,
              0,
              0,
              -s * 0.048 * j,
            )
          ring(trim, s * 1.3, 1.357, -0.508, 0.431, F)
          bud(a, s * 0.675, 2.119, -0.499, 1.576, 0.398, 0.317)
        }
        box(c, 0, 2.293, -0.619, 3.095, 0.167, 0.218)
        emblem(0, 2.171, -0.283, 0.282)
        for (let j = 0; j < 2; j++) box(c, 0, 0.081 + j * 0.137, 1.153 - j * 0.155, 1.241, 0.173, 0.301)
        break
      case 'piano':
      case 'organ':
        box(c, 0, 0.539, -0.131, 1.352, 1.078, 0.529)
        box(b, 0, 0.603, 0.228, 1.357, 0.124, 0.413)
        for (let j = 0; j < 22; j++) {
          const x = (j - 10.5) * 0.054
          box(ivory, x, 0.675, 0.238, 0.05, 0.043, 0.273)
          if (![2, 6].includes(j % 7)) box(black, x + 0.026, 0.709, 0.19, 0.026, 0.044, 0.171)
        }
        for (let x of [-0.601, 0.602]) strut(x, 0, 0.349, 0.537)
        if (t === 'organ')
          for (let j = -5; j <= 5; j++) pipes(j * 0.11, 1.051, -0.191, 0.36 + Math.abs(j) * 0.138, 0.096, trim)
        else group(0, 0.701, 0.106, -angle, 0, 0, () => box(c, 0, 0.046, 0.174, 1.331, 0.064, 0.368))
        emblem(0, 0.902, 0.143, 0.143)
        break
      case 'harp':
        box(c, 0, 0.068, 0, 0.768, 0.136, 0.216)
        pipes(-0.312, 0.093, 0, 1.156, 0.078)
        beam(c, 0.326, 0.079, 0, -0.302, 1.279, 0, 0.096)
        beam(a, -0.29, 1.288, 0, 0.396, 0.893, 0, 0.081)
        beam(c, 0.396, 0.893, 0, 0.321, 0.096, 0, 0.113)
        for (let n = 0; n < 10; n++) {
          let x = -0.251 + n * 0.061
          beam(trim, x, 1.204 - 0.034 * n, 0, x, 1.14 - 0.114 * n, 0, 0.009)
        }
        break
      case 'drum':
        cyl(a, 0, 0.292, 0, 0.707, 0.513, 1, 16)
        for (let y of [0.068, 0.537]) cyl(y > 0.2 ? ivory : c, 0, y, 0, 0.771, 0.076, 1, 16)
        circle(12, 0.354, 0.301, (j) => box(trim, 0, 0, 0, 0.025, 0.509, 0.024, 0, 0, j % 2 ? 0.336 : -0.336))
        for (let s of signs) box(oak, 0.113 * s, 0.609, 0, 0.027, 0.024, 0.511, 0, 0.41 * s)
        break
      case 'music-stand':
        postbase(0.815)
        box(c, 0, 1.017, 0, 0.761, 0.489, 0.037, -0.36)
        box(a, 0, 0.796, 0.114, 0.813, 0.062, 0.112)
        box(ivory, 0, 1.028, 0.033, 0.526, 0.372, 0.021, -0.36)
        for (let j = 0; j < 5; j++) box(black, 0, 0.953 + 0.041 * j, 0.082 - 0.015 * j, 0.374, 0.009, 0.008)
        break
      case 'lute':
        ball(c, 0, 0.246, 0, 0.473, 0.527, 0.184)
        cyl(black, 0, 0.289, 0.082, 0.137, 0.016, 1, 12, F)
        box(bark, 0, 0.667, 0, 0.127, 0.693, 0.069)
        box(a, 0, 1.018, 0, 0.166, 0.158, 0.089)
        for (let j = -1; j <= 1; j++) beam(ivory, j * 0.028, 0.136, 0.107, j * 0.016, 1.037, 0.06, 0.006)
        for (let s of signs)
          for (let j = 0; j < 3; j++) ball(trim, 0.096 * s, 0.96 + j * 0.058, 0, 0.05, 0.042, 0.052)
        break
      case 'velvet-seat':
        posts(0.277, 0.228, 0.356, 0.071)
        bud(a, 0, 0.356, 0, 0.767, 0.196, 0.703)
        bud(a, 0, 0.692, -0.291, 0.764, 0.828, 0.165, -0.16)
        for (let s of signs) {
          strut(0.342 * s, 0.361, 0.244, 0.259)
          box(c, 0.334 * s, 0.629, 0, 0.117, 0.087, 0.65)
        }
        finish(0, 1.119, -0.362, 0.127)
        break
      case 'scenery-flat':
      case 'tapestry':
        if (t === 'scenery-flat')
          for (let x of [-0.721, 0.721]) {
            strut(x, 0, 0, 1.716, c)
            box(c, x, 0.045, 0, 0.096, 0.083, 0.716)
          }
        box(trim, 0, 1.598, 0, 1.537, 0.062, 0.061)
        box(a, 0, 0.932, 0, 1.294, 1.331, 0.046)
        for (let x of [-0.594, 0.594]) box(trim, x, 0.914, 0.027, 0.046, 1.336, 0.024)
        if (t === 'tapestry') emblem(0, 0.978, 0.049, 0.678)
        else {
          cyl('#f5cc62', -0.28, 1.258, 0.044, 0.398, 0.034, 1, 18, F)
          for (let j = -1; j <= 1; j++) gem(green, 0.338 * j, 0.511, 0.071 + 0.024 * j, 0.602, 1.003, 0.035)
        }
        break
      case 'wedding-cake':
        for (let j = 0; j < 3; j++) {
          const r = 0.698 - j * 0.161
          cyl(ivory, 0, 0.114 + j * 0.216, 0, r, 0.222, 1, 17)
          cyl(a, 0, 0.048 + j * 0.216, 0, r + 0.012, 0.054, 1, 17)
          circle(8, r * 0.471, 0.207 + j * 0.216, () => bud(wine, 0, 0, 0, 0.076, 0.076, 0.076))
        }
        flower(0, 0.691, 0, a)
        break
      case 'pie':
        cyl(oak, 0, 0.062, 0, 0.513, 0.113, 1.19, 18)
        cyl(wine, 0, 0.119, 0, 0.536, 0.014, 1, 18)
        for (let x of [-0.114, 0, 0.114])
          for (let s of signs)
            group(0, 0.142, 0, 0, 0.785 * s, 0, () => box(ivory, x, 0, 0, 0.037, 0.031, x ? 0.444 : 0.534))
        ring(oak, 0, 0.131, 0, 0.637, F)
        break
      case 'hearth':
        box(black, 0, 0.46, -0.149, 1.194, 0.929, 0.16)
        for (let s of signs)
          for (let j = 0; j < 5; j++) box(j % 2 ? grey : c, s * 0.518, 0.102 + j * 0.206, 0, 0.283, 0.197, 0.617)
        box(grey, 0, 0.966, 0, 1.179, 0.177, 0.589)
        box(b, 0, 1.102, 0, 1.467, 0.125, 0.737)
        for (let j = -1; j < 2; j++) {
          box(bark, 0.144 * j, 0.112, 0.183, 0.111, 0.12, 0.353, 0, j * 0.786)
          fire('#ff913e', j * 0.177, 0.339, 0.116, 0.511)
        }
        break
      case 'tankard':
        pipes(0, 0.017, 0, 0.237, 0.197, oak)
        ring(a, 0.11, 0.122, 0, 0.16)
        cyl('#e6992a', 0, 0.248, 0, 0.169, 0.009, 1, 12)
        break
      case 'cheese-wheel':
        cyl('#eeab36', 0, 0.102, 0, 0.458, 0.203, 1, 14)
        cyl('#f9d872', 0, 0.211, 0, 0.427, 0.023, 1, 14)
        for (let n = 0; n < 6; n++) cyl('#d29a38', 0.142 * sin(n), 0.224, 0.106 * cos(n), 0.041, 0.007, 0.96, 8)
        break
      case 'roast-platter':
        cyl(ivory, 0, 0.042, 0, 0.679, 0.065, 1.132, 17)
        ring(trim, 0, 0.078, 0, 0.764, F)
        ball('#af5022', 0, 0.216, 0, 0.426, 0.336, 0.459)
        for (let s of signs) {
          bud('#d37a38', s * 0.186, 0.146, 0.147, 0.202, 0.188, 0.398, 0, -s * 0.606)
          ball(ivory, s * 0.314, 0.153, 0.269, 0.094, 0.091, 0.087)
        }
        circle(8, 0.287, 0.114, () => bud(green, 0, 0, 0, 0.135, 0.071, 0.108))
        break
      case 'portcullis':
      case 'barred-door':
      case 'secret-bookcase':
      case 'stone-screen':
      case 'folding-screen':
      case 'rope-rail':
      case 'battlement':
      case 'stained-glass': {
        const short = t === 'rope-rail' || t === 'battlement',
          h = short ? 0.71 : 1.53
        for (let s of signs) {
          box(b, s * 0.458, h * 0.5, 0, 0.085, h, 0.163)
          finish(0.458 * s, h, 0, 0.103)
        }
        if (!short) box(b, 0, 1.489, 0, 1, 0.088, 0.165)
        const grate = () => {
          for (let j = -3; j <= 3; j++) {
            box(iron, j * 0.119, 0.766, 0, 0.042, 1.343, 0.077)
            cone(iron, j * 0.119, 0.102, 0, 0.077, 0.154, 0.077, PI)
          }
          for (let y of [0.244, 1.209]) box(iron, 0, y, 0, 0.814, 0.067, 0.092)
        }
        if (t === 'rope-rail')
          for (let h of [0.32, 0.64]) for (let d of signs) beam(ivory, d * 0.421, h, 0, 0, h - 0.12, 0, 0.037)
        if (t === 'portcullis') group(0, Math.min(1.41, angle * 0.879), 0, 0, 0, 0, grate)
        if (t === 'barred-door' || t === 'secret-bookcase')
          group(-0.414, 0, 0, 0, -angle, 0, () =>
            group(0.414, 0, 0, 0, 0, 0, () => {
              if (t === 'barred-door') {
                grate()
                box(a, 0.231, 0.711, 0.067, 0.179, 0.242, 0.072)
                discs(0.231, 0.719, 0.11, 0.066)
              } else {
                box(b, 0, 0.724, -0.096, 0.826, 1.449, 0.064)
                for (let j = 0; j < 5; j++) {
                  box(c, 0, j * 0.284 + 0.044, 0, 0.819, 0.046, 0.204)
                  for (let n = -4; n <= 4; n++) {
                    const m = (n + j + 6) % 5
                    box(
                      [a, wine, green, ivory, oak][m],
                      n * 0.086,
                      j * 0.284 + 0.175,
                      0.012,
                      0.079,
                      0.194 + 0.013 * m,
                      0.113,
                    )
                  }
                }
              }
            }),
          )
        if (t === 'stone-screen' || t === 'battlement') {
          const n = short ? 3 : 8
          for (let j = 0; j < n; j++)
            for (let x of [-0.207, 0.207])
              box(x < 0 === (j % 2 === 0) ? c : l, x, 0.09 + j * 0.179, 0, 0.409, 0.173, 0.142)
          if (short) for (let x of [-0.293, 0, 0.293]) box(c, x, 0.634, 0, 0.179, 0.203, 0.159)
        }
        if (t === 'folding-screen')
          for (let j = -1; j < 2; j++)
            group(j * 0.272, 0, j === 0 ? 0.076 : 0, 0, j * 0.383, 0, () => {
              box(a, 0, 0.72, 0, 0.288, 1.421, 0.045)
              lattice(0, 0.723, 0.022, 0.28, 1.411, bark)
              for (let y of [0.373, 1.068]) emblem(0, y, 0.047, 0.178)
            })
        if (t === 'stained-glass') {
          box(c, 0, 0.736, 0, 0.823, 1.413, 0.048)
          for (let s of signs)
            group(0, 0, 0, 0, s < 0 ? PI : 0, 0, () => {
              lattice(0, 0.723, 0.033, 0.822, 1.449, trim)
              for (let y of [0.387, 1.074]) for (let x of [-0.211, 0.211]) gem(a, x, y, 0.03, 0.334, 0.626, 0.051)
              ring(gold, 0, 0.736, 0.056, 0.402)
              cyl(wine, 0, 0.736, 0.053, 0.298, 0.041, 1, 14, F)
            })
        }
        break
      }
      case 'glass-roof':
      case 'copper-roof':
      case 'woven-roof':
      case 'coffered-roof':
        if (t === 'glass-roof') {
          for (let d of signs)
            group(0.25 * d, 0.136, 0, 0, 0, -d * 0.441, () => {
              box(c, 0, 0, 0, 0.564, 0.038, 1)
              for (let j = -2; j <= 2; j++) box(a, 0, 0.034, j * 0.242, 0.557, 0.039, 0.027)
            })
          box(b, 0, 0.253, 0, 0.071, 0.072, 1)
        } else if (t === 'coffered-roof') {
          box(b, 0, 0.093, 0, 1, 0.075, 1)
          for (let j = -1; j <= 1; j++)
            for (let n = -1; n <= 1; n++) {
              const x = j * 0.33,
                z = n * 0.33
              box(c, x, 0.083, z, 0.307, 0.132, 0.307)
              box(a, x, 0.082, z, 0.244, 0.147, 0.241)
              box(b, x, 0.079, z, 0.181, 0.156, 0.181)
            }
        } else {
          const weave = t === 'woven-roof'
          for (let j = -3; j <= 3; j++)
            for (let n = -2; n <= 2; n++)
              box(
                (j + n) % 2 ? c : l,
                j / 7,
                0.042,
                n / 5,
                0.141,
                0.084,
                0.214,
                weave ? 0.091 : 0.156,
                0,
                weave ? 0.031 : 0,
              )
          if (weave) for (let x of [-0.324, 0, 0.324]) box(a, x, 0.114, 0, 0.044, 0.037, 1)
        }
        break
      case 'brazier-stand':
      case 'moon-flower':
      case 'glow-cap':
      case 'sun-disc':
      case 'storm-coil':
      case 'soul-crystal':
      case 'star-chandelier':
      case 'flying-lantern': {
        const y = lights[t],
          lit = v.on !== false
        const luminous = (fn) => (lit ? halo(() => fn(v.lightColor || c)) : fn(tint(a, 0.44)))
        if (t === 'brazier-stand') {
          circle(3, 0.231, 0.015, () => beam(a, 0, 0, 0, 0, 0.662, -0.164, 0.067))
          cyl(a, 0, 0.693, 0, 0.296, 0.23, 2.11, 12)
          ring(iron, 0, 0.795, 0, 0.632, F)
          if (lit) circle(5, 0.126, y, (j) => fire(c, 0, 0, 0, 0.369 + 0.121 * sin(j)))
        }
        if (t === 'moon-flower' || t === 'glow-cap') {
          cyl(t === 'moon-flower' ? green : ivory, 0, y * 0.5, 0, 0.107, y, 0.62)
          circle(5, 0.09, 0.103, () => bud(green, 0, 0, 0, 0.163, 0.077, 0.364, -0.47))
          if (t === 'moon-flower')
            luminous((m) => {
              circle(7, 0.157, y, () => bud(m, 0, 0, 0, 0.162, 0.115, 0.331, -0.568))
              ball(ivory, 0, y, 0, 0.224, 0.264, 0.222)
            })
          else {
            luminous((m) => ball(m, 0, y, 0, 0.712, 0.371, 0.71))
            circle(7, 0.214, y + 0.132, () => bud(ivory, 0, 0, 0, 0.094, 0.059, 0.097))
          }
        }
        if (t === 'sun-disc') {
          postbase(0.708, a)
          ring(a, 0, y, 0, 0.881)
          for (let j = 0; j < 12; j++)
            group(0, y, 0, 0, 0, (j * tau) / 12, () => gem(trim, 0, 0.46, 0, 0.114, 0.198, 0.077))
          luminous((m) => ball(m, 0, y, 0, 0.629, 0.639, 0.376))
        }
        if (t === 'storm-coil') {
          postbase(0.352, a)
          pipes(0, 0.39, 0, 0.738, 0.223, iron)
          for (let j = 0; j < 7; j++) ring(a, 0, 0.389 + j * 0.098, 0, 0.373, F)
          luminous((m) => {
            ball(m, 0, y, 0, 0.346, 0.348, 0.341)
            if (lit)
              for (let s of signs) {
                beam(m, 0.127 * s, y, 0, 0.368 * s, y + 0.116, 0, 0.026)
                beam(m, 0.368 * s, y + 0.116, 0, 0.312 * s, y + 0.222, 0, 0.019)
              }
          })
        }
        if (t === 'soul-crystal') {
          postbase(0.436, a)
          circle(5, 0.182, 0.549, () => gem(a, 0, 0, 0, 0.115, 0.41, 0.111))
          luminous((m) => gem(m, 0, y, 0, 0.347, 0.639, 0.34))
        }
        if (t === 'star-chandelier') {
          ring(a, 0, y, 0, 1.119, F)
          circle(7, 0.477, y, () => {
            beam(a, 0, 0, 0, 0, 0.537, -0.467, 0.027)
            luminous((m) => gem(m, 0, -0.089, 0, 0.152, 0.396, 0.156))
          })
          ring(trim, 0, y + 0.569, 0, 0.156)
        }
        if (t === 'flying-lantern') {
          luminous((m) => piece('orb', m, 0, y, 0, 0.517, 0.731, 0.517))
          for (let j = -2; j <= 2; j++) ring(a, 0, y + j * 0.127, 0, 0.54 - 0.037 * j * j, F)
          for (let s of signs) cyl(a, 0, y + 0.341 * s, 0, 0.244, 0.081)
          beam(gold, 0, y - 0.341, 0, 0, y - 0.58, 0, 0.034)
          bud(wine, 0, y - 0.604, 0, 0.081, 0.14, 0.078)
        }
        break
      }
      case 'trident':
      case 'rapier':
      case 'halberd':
      case 'flail':
      case 'wand':
      case 'sickle':
      case 'sceptre':
      case 'buckler': {
        const pole = t === 'trident' || t === 'halberd',
          h = pole ? 0.53 : 0.268
        if (t === 'buckler') {
          cyl(c, 0, 0, 0.061, 0.511, 0.058, 1, 16, F)
          ring(a, 0, 0, 0.09, 0.519)
          ball(a, 0, 0, 0.097, 0.176, 0.169, 0.125)
          emblem(0, 0, 0.162, 0.078)
          break
        }
        cyl(bark, 0, (h - 0.18) / 2, 0, 0.044, h + 0.18, 0.866)
        ball(a, 0, -0.174, 0, 0.068, 0.088, 0.062)
        cyl(a, 0, 0.114, 0, 0.071, 0.044)
        if (t === 'trident') {
          for (let j = -1; j <= 1; j++) {
            beam(c, 0, 0.442, 0, 0.139 * j, 0.528, 0, 0.041)
            cyl(c, 0.139 * j, 0.609, 0, 0.041, 0.189)
            gem(c, 0.139 * j, 0.739, 0, 0.081, 0.188, 0.062)
          }
        }
        if (t === 'rapier') {
          ring(a, 0, 0.005, 0, 0.251)
          cyl(a, 0, 0.117, 0, 0.216, 0.071, 0.478)
          cyl(c, 0, 0.459, 0, 0.044, 0.692, 0.111)
        }
        if (t === 'halberd') {
          gem(c, 0, 0.639, 0, 0.092, 0.311, 0.062)
          box(c, 0.081, 0.471, 0, 0.176, 0.106, 0.036)
          gem(c, 0.177, 0.488, 0, 0.146, 0.366, 0.054)
          gem(c, -0.093, 0.479, 0, 0.243, 0.062, 0.054)
        }
        if (t === 'flail') {
          for (let j = 0; j < 6; j++) ring(iron, 0.041 * j, 0.276 + 0.057 * sin(j * 0.411), 0, 0.069, 0, j * F)
          ball(c, 0.264, 0.309, 0, 0.167, 0.171, 0.167)
          for (let j = 0; j < 6; j++)
            group(0.264, 0.309, 0, 0, 0, (j * PI) / 3, () => cone(a, 0, 0.092, 0, 0.052, 0.087, 0.054))
        }
        if (t === 'wand' || t === 'sceptre') {
          cyl(c, 0, 0.362, 0, 0.046, 0.36, 0.49)
          if (t === 'sceptre') ring(a, 0, 0.566, 0, 0.22)
          halo(() => gem(a, 0, 0.553, 0, 0.104, 0.17, 0.095))
        }
        if (t === 'sickle')
          for (let j = 0; j < 8; j++) {
            let r = j * 0.471 - 1.529
            box(c, 0.191 + 0.191 * sin(r), 0.286 + 0.194 * cos(r), 0, 0.065 - j * 0.004, 0.107, 0.041, 0, 0, -F - r)
          }
        break
      }
      case 'plume-coat':
      case 'shell-cuirass':
      case 'rune-mail':
      case 'dragon-scale':
      case 'field-jacket':
      case 'sun-mantle':
        if (t !== 'sun-mantle') ball(c, 0, -0.035, 0.025, 0.441, 0.392, 0.339)
        for (let s of signs) {
          bud(c, s * 0.206, 0.058, 0, 0.167, 0.151, 0.211)
          if (t === 'plume-coat' || t === 'sun-mantle')
            for (let j = 0; j < 4; j++)
              bud(
                j % 2 ? a : c,
                s * (0.243 + j * 0.025),
                0.112,
                -0.031 * j,
                0.053,
                0.132 + 0.044 * j,
                0.086,
                0,
                0,
                -s * 0.47,
              )
          if (t === 'field-jacket') box(b, s * 0.086, -0.075, 0.17, 0.124, 0.094, 0.068)
          if (t === 'shell-cuirass')
            for (let n = 0; n < 4; n++)
              bud(
                n % 2 ? b : c,
                s * (0.051 + n * 0.039),
                -0.014,
                0.163 - n * 0.012,
                0.081,
                0.324 - n * 0.037,
                0.096,
                0,
                0,
                -s * n * 0.15,
              )
          if (t === 'sun-mantle') box(c, s * 0.113, -0.198, -0.164, 0.232, 0.57, 0.051, 0.19, 0, s * -0.078)
        }
        if (t === 'rune-mail') {
          for (let s of signs) beam(a, 0.161 * s, 0.072, 0.122, 0, -0.141, 0.198, 0.024)
          for (let j = -1; j < 2; j++) emblem(0, j * 0.067 - 0.086, 0.198, 0.049)
          for (let s of signs)
            for (let j = 0; j < 3; j++) bud(j % 2 ? c : l, s * 0.229, 0.121 - j * 0.041, 0.05, 0.124, 0.073, 0.182)
        }
        if (t === 'dragon-scale') {
          for (let n = 0; n < 3; n++)
            for (let j = -2; j <= 2; j++)
              gem(n % 2 ? a : c, j * 0.062, -0.021 - n * 0.057, 0.194 - 0.019 * Math.abs(j), 0.077, 0.123, 0.046)
          for (let s of signs) {
            cone(a, s * 0.234, 0.16, 0, 0.082, 0.173, 0.079, 0, 0, -s * 0.415)
            gem(a, s * 0.303, 0.072, 0.01, 0.133, 0.053, 0.067)
          }
        }
        emblem(0, 0.044, 0.207, 0.089)
        break
      // The local frame for a creature follows its pose. Equipment mounts use
      // this same frame, including for kneeling, charging and prone positions.
      case 'giant-crab':
      case 'scorpion': {
        const crab = t === 'giant-crab'
        ball(c, 0, 0.382, 0, crab ? 0.882 : 0.531, 0.379, crab ? 0.592 : 0.821)
        for (let s of signs) {
          for (let j = 0; j < 4; j++) {
            const z = j * 0.156 - 0.241,
              x = 0.551 + 0.125 * cos(j - 1.5)
            beam(b, s * 0.164, 0.325, z, s * x, 0.338, z * 1.73, 0.102)
            beam(c, s * x, 0.338, z * 1.73, s * (x + 0.091), 0.021, z * 2.12, 0.063)
          }
          const y = v.pose === 'attack' ? 0.752 : 0.453
          beam(c, s * 0.197, 0.379, 0.166, s * 0.411, y, 0.491, 0.133)
          bud(c, s * 0.461, y, 0.566, 0.303, 0.236, 0.385)
          for (let d of signs) bud(l, s * (0.441 + d * 0.068), y, 0.753, 0.081, 0.169, 0.263, 0, -s * d * 0.407)
          cyl(b, s * 0.115, 0.491, 0.219, 0.046, 0.171)
          eye(s * 0.115, 0.573, 0.231, 0.079)
        }
        if (!crab) {
          for (let j = 0; j < 11; j++) {
            const r = j * 0.287
            bud(c, 0, 0.679 - 0.369 * cos(r), -0.372 - 0.339 * sin(r), 0.203 - j * 0.007, 0.205, 0.222)
          }
          cone(a, 0, 0.949, -0.271, 0.155, 0.279, 0.161, 2.273)
        } else circle(7, 0.229, 0.491, () => gem(l, 0, 0, 0, 0.086, 0.115, 0.125))
        break
      }
      case 'sea-turtle':
      case 'armadillo':
      case 'snail': {
        const slug = t === 'snail',
          marine = t === 'sea-turtle'
        ball(a, 0, 0.182, 0.023, 0.596, 0.356, 1.091)
        if (slug) {
          bud(a, 0, 0.362, 0.389, 0.316, 0.626, 0.319, 0.242)
          ball(c, 0, 0.589, -0.116, 0.664, 0.754, 0.759)
          for (let s of signs) {
            ring(b, s * 0.251, 0.568, -0.106, 0.528, 0, F)
            ring(l, s * 0.321, 0.572, -0.101, 0.278, 0, F)
            beam(a, s * 0.088, 0.586, 0.477, s * 0.191, 0.849, 0.573, 0.048)
            eye(s * 0.191, 0.849, 0.573, 0.078)
          }
          break
        }
        ball(c, 0, 0.377, -0.074, 0.877, 0.599, 1.133)
        for (let n = -3; n <= 3; n++)
          bud(
            n % 2 ? b : l,
            0,
            0.461 - 0.013 * n * n,
            -0.041 + 0.141 * n,
            0.887 - 0.034 * n * n,
            0.452 - 0.012 * n * n,
            0.201,
          )
        if (marine)
          for (let n = 0; n < 6; n++) {
            let q = (n * PI) / 3
            bud(n % 2 ? c : b, 0.216 * sin(q), 0.608, -0.041 + 0.296 * cos(q), 0.248, 0.105, 0.308, 0, q)
          }
        bud(a, 0, 0.313, 0.528, 0.349, 0.317, 0.482, 0.105)
        for (let s of signs) {
          eye(0.137 * s, 0.367, 0.634, 0.055)
          for (let j of signs) {
            const z = 0.294 * j,
              x = 0.391 * s
            if (marine) bud(a, x, 0.141, z, 0.256, 0.117, 0.512, 0.14, s * 0.91)
            else bud(a, s * 0.286, 0.133, z, 0.166, 0.261, 0.206)
          }
          if (!marine) bud(l, s * 0.092, 0.466, 0.48, 0.126, 0.171, 0.084, 0, 0, -s * 0.42)
        }
        if (!marine) {
          bud(b, 0, 0.269, 0.721, 0.192, 0.107, 0.111)
          bud(c, 0, 0.181, -0.692, 0.146, 0.154, 0.514, -0.363)
        }
        break
      }
      case 'seahorse':
        for (let j = 0; j < 16; j++) {
          let u = j * 0.384,
            r = 0.226 - 0.011 * j
          bud(
            j % 2 ? c : l,
            0,
            0.265 + r * cos(u),
            -0.095 - r * sin(u),
            0.159 - 0.006 * j,
            0.148 - 0.003 * j,
            0.157 - 0.005 * j,
          )
        }
        ball(c, 0, 0.623, 0.064, 0.303, 0.522, 0.333)
        for (let n = 0; n < 5; n++)
          bud(n % 2 ? c : l, 0, 0.726 + 0.072 * n, 0.044 - 0.071 * sin(n * 0.81), 0.245, 0.225, 0.229)
        bud(c, 0, 1.089, 0.088, 0.3, 0.287, 0.426)
        cyl(l, 0, 1.049, 0.337, 0.097, 0.237, 0.823, 10, F)
        for (let s of signs) {
          eye(s * 0.121, 1.127, 0.165, 0.055)
          bud(a, 0.134 * s, 0.776, -0.057, 0.083, 0.303, 0.177, -0.556)
        }
        for (let n = 0; n < 4; n++) gem(a, 0, 0.941 + 0.101 * n, -0.172 + n * 0.051, 0.098, 0.142, 0.151)
        break
      case 'jellyfish':
      case 'octopus': {
        const jelly = t === 'jellyfish'
        circle(8, 0.105, 0, (n) => {
          if (jelly)
            for (let j = 0; j < 5; j++)
              bud(
                n % 2 ? a : b,
                0.044 * sin(j + n),
                0.174 + j * 0.129,
                0.111,
                0.063,
                0.179,
                0.071,
                0,
                0,
                0.344 * cos(j + n),
              )
          else
            for (let j = 0; j < 5; j++) {
              const y =
                0.299 - 0.069 * j + 0.119 * sin(j * -1.146) + (v.pose === 'attack' && n % 3 === 1 ? 0.14 * j : 0)
              bud(j % 2 ? l : c, 0.062 * sin(j + n), y, 0.131 * j, 0.171 - j * 0.019, 0.195 - j * 0.016, 0.212)
              bud(a, 0.062 * sin(j + n), y + 0.057, 0.131 * j, 0.066, 0.051, 0.066)
            }
        })
        if (jelly) {
          ball(c, 0, 0.849, 0, 0.827, 0.537, 0.832)
          ring(a, 0, 0.752, 0, 0.799, F)
          circle(8, 0.245, 1.039, () => bud(l, 0, 0, 0, 0.111, 0.084, 0.14))
        } else {
          ball(c, 0, 0.574, -0.037, 0.653, 0.724, 0.613)
          for (let s of signs) eye(0.144 * s, 0.493, 0.219, 0.11)
          ring(b, 0, 0.394, 0.248, 0.121)
        }
        break
      }
      case 'moth':
        bud(c, 0, 0.513, 0, 0.167, 0.152, 0.627)
        ball(b, 0, 0.54, 0.287, 0.217, 0.207, 0.203)
        for (let s of signs) {
          eye(s * 0.066, 0.547, 0.355, 0.072)
          beam(b, s * 0.058, 0.597, 0.287, s * 0.209, 0.767, 0.407, 0.021)
          group(0, 0.526, 0, 0, 0, s * (v.pose === 'cast' ? 0.962 : 0.341), () => {
            for (let d of signs) {
              const r = d === 1 ? 0.49 : 0.379,
                z = d * 0.175
              bud(d === 1 ? c : b, r * s, 0, z, r * 2, 0.102, 0.476, 0, -s * d * 0.377)
              for (let j = 0; j < 3; j++)
                bud(
                  [a, b, ivory][j],
                  r * s * 1.34,
                  0.041 + 0.015 * j,
                  z * 1.37,
                  0.283 - j * 0.082,
                  0.031,
                  0.214 - j * 0.064,
                )
              for (let j = 0; j < 3; j++)
                beam(l, 0.106 * s, 0.041, 0.071 * d, s * (0.521 + 0.063 * j), 0.049, d * (0.031 + j * 0.05), 0.015)
            }
          })
        }
        break
      case 'frog':
        ball(c, 0, 0.274, 0.018, 0.617, 0.442, 0.657)
        ball(a, 0, 0.246, 0.146, 0.481, 0.358, 0.486)
        bud(c, 0, 0.457, 0.13, 0.641, 0.297, 0.648)
        bud(wine, 0, 0.392, 0.358, 0.369, 0.054, 0.149)
        for (let s of signs) {
          ball(c, 0.192 * s, 0.581, 0.239, 0.211, 0.24, 0.236)
          eye(0.192 * s, 0.626, 0.328, 0.091)
          bud(l, 0.291 * s, 0.193, -0.141, 0.246, 0.319, 0.447)
          beam(c, s * 0.15, 0.357, 0.247, s * 0.228, 0.089, 0.363, 0.111)
          for (let j = -1; j <= 1; j++) {
            let x = 0.297 * s + j * 0.075
            beam(c, s * 0.225, 0.081, 0.349, x, 0.046, 0.496, 0.032)
            bud(trim, x, 0.046, 0.496, 0.071, 0.061, 0.074)
          }
        }
        break
      case 'penguin':
      case 'crane-bird': {
        const peng = t === 'penguin',
          h = peng ? 0.496 : 0.853
        ball(c, 0, h, 0, peng ? 0.553 : 0.46, peng ? 0.795 : 0.469, peng ? 0.477 : 0.611)
        ball(ivory, 0, h, 0.079, 0.426, peng ? 0.691 : 0.373, peng ? 0.369 : 0.576)
        const y = peng ? 0.856 : 1.583,
          z = peng ? 0.062 : 0.254
        if (!peng) {
          beam(ivory, 0, 0.835, 0.225, 0, 1.272, 0.022, 0.109)
          beam(ivory, 0, 1.272, 0.022, 0, y, z, 0.098)
          bud(wine, 0, y + 0.126, z, 0.142, 0.056, 0.151)
        }
        ball(c, 0, y, z, peng ? 0.441 : 0.27, peng ? 0.414 : 0.273, peng ? 0.416 : 0.291)
        cone('#eda02c', 0, y - 0.042, z + (peng ? 0.244 : 0.329), 0.146, peng ? 0.211 : 0.463, 0.111, F + 0.086)
        for (let s of signs) {
          eye(s * (peng ? 0.124 : 0.08), y + 0.024, z + (peng ? 0.156 : 0.116), peng ? 0.062 : 0.042)
          const raised = v.pose === 'attack' || v.pose === 'wave'
          bud(
            peng ? c : iron,
            s * (raised ? 0.386 : 0.242),
            h,
            0,
            0.147,
            0.546,
            0.301,
            -0.316,
            0,
            s * (raised ? -1.241 : 0.326),
          )
          if (!peng) cyl(iron, s * 0.103, 0.415, 0, 0.043, 0.747)
          bud('#eba045', s * 0.112, 0.048, 0.049, 0.196, 0.095, 0.268, 0, s * 0.226)
        }
        break
      }
      case 'raccoon':
      case 'hare':
      case 'ram': {
        const rabbit = t === 'hare',
          ram = t === 'ram',
          m = ram ? ivory : c
        const walk = v.pose === 'run'
        ball(m, 0, 0.461, -0.034, ram ? 0.694 : 0.532, ram ? 0.659 : 0.521, 0.82)
        if (ram)
          for (let n = -1; n <= 1; n++)
            circle(7, 0.267, 0.459, (j) => bud(j % 2 ? l : c, 0, n * 0.167, 0, 0.321, 0.303, 0.279))
        for (let s of signs)
          for (let d of signs) {
            let h = walk ? s * d * 0.112 : 0
            bud(b, s * 0.163, 0.274, d * 0.224 + h * 0.5, 0.184, 0.341, 0.192, -h * 1.69)
            bud(ram ? dark : b, s * 0.163, 0.103, d * 0.224 + h, 0.175, 0.203, rabbit ? 0.296 : 0.199)
          }
        ball(ram ? b : c, 0, 0.726, 0.359, 0.474, 0.427, 0.462)
        if (!rabbit && !ram) bud(black, 0, 0.739, 0.521, 0.483, 0.175, 0.153)
        bud(a, 0, 0.648, 0.554, 0.273, 0.211, 0.254)
        bud(black, 0, 0.682, 0.659, 0.115, 0.079, 0.069)
        for (let s of signs) {
          eye(s * 0.126, 0.774, ram || rabbit ? 0.544 : 0.579, 0.061)
          if (ram)
            for (let n = 0; n < 11; n++) {
              const r = 0.224 - 0.014 * n,
                u = 0.478 * n
              bud(trim, s * (0.26 + 0.01 * n), 0.796 + r * cos(u), 0.34 - r * sin(u), 0.118, 0.142, 0.124)
            }
          else {
            const h = rabbit ? 0.503 : 0.171,
              y = 0.919 + h * 0.266
            bud(c, s * 0.145, y, 0.322, 0.177, h, 0.111, -0.172, 0, -s * 0.301)
            bud(a, s * 0.145, y, 0.372, 0.096, 0.766 * h, 0.063, -0.172, 0, -s * 0.301)
          }
        }
        if (!rabbit && !ram)
          for (let j = 0; j < 6; j++)
            bud(j % 2 ? black : a, 0.107 * sin(j * 0.652), 0.436 + 0.072 * j, -0.36 - 0.068 * j, 0.217, 0.214, 0.225)
        else bud(ivory, 0, 0.519, -0.429, 0.238, 0.211, 0.226)
        break
      }
      case 'cog-bot':
        cyl(c, 0, 0.618, 0, 0.431, 0.476, 1.343, 10)
        discs(0, 0.606, 0.266, 0.216)
        box(c, 0, 0.981, 0, 0.642, 0.347, 0.387)
        box(black, 0, 0.993, 0.199, 0.526, 0.196, 0.063)
        pipes(0, 1.182, 0, 0.171, 0.036)
        ball(a, 0, 1.389, 0, 0.113, 0.111, 0.118)
        for (let s of signs) {
          halo(() => bud('#a6f5df', s * 0.143, 0.993, 0.238, 0.122, 0.119, 0.061))
          group(0.337 * s, 1.003, 0, 0, F, 0, () => spokeWheel(0.142, 3, a))
          pipes(0.135 * s, 0.109, 0, 0.289, 0.104)
          box(c, 0.135 * s, 0.077, 0.034, 0.196, 0.14, 0.25)
          let y = v.pose === 'attack' ? 0.739 : 0.348,
            z = v.pose === 'attack' ? 0.394 : 0.161
          ball(a, 0.314 * s, 0.75, 0, 0.187, 0.185, 0.194)
          beam(iron, 0.314 * s, 0.734, 0, 0.394 * s, y, z, 0.109)
          ring(c, s * 0.394, y, z, 0.196)
        }
        break
    }
  }
  if (spec.kind === 'monster') {
    const prone = v.pose === 'prone',
      kneel = v.pose === 'kneel' || v.pose === 'sit'
    const y = prone ? 0.341 : kneel ? 0.758 : 1
    const high = ['crane-bird', 'seahorse', 'cog-bot'].includes(t)
    const variance = 1 + [0, 0.04, -0.065, 0.102][i]
    group(
      0,
      0,
      0,
      0,
      0,
      0,
      () => {
        shape()
        const pos = high ? 0.793 : t === 'frog' ? 0.378 : 0.498,
          x = high ? 0.382 : 0.441
        const gear = get(v.weapon),
          suit = get(v.armour)
        if (gear)
          group(
            x,
            pos + (v.pose === 'wave' || v.pose === 'cast' ? 0.291 : 0),
            0.311,
            v.pose === 'attack' ? 1.12 : 0,
            0,
            -0.124,
            () => worn({ ...gear, on: v.on ?? gear.on }, weapon),
            0.876,
          )
        if (suit) group(0, pos, 0.025, 0, 0, 0, () => worn(suit, armour), high ? 1.238 : 1.625, 1.277, 1.849)
        if (i === 3) {
          ring(trim, 0, pos + 0.19, 0, 0.738, F)
          emblem(0, pos + 0.208, 0.354, 0.056)
        }
      },
      (v.widthScale || 1) * variance,
      (v.heightScale || 1) * y * variance,
      variance,
    )
  } else if (spec.kind === 'armour' || spec.kind === 'weapon') {
    group(
      0,
      fitted ? 0 : t === 'sun-mantle' ? 0.51 : 0.274,
      0,
      0,
      0,
      0,
      shape,
      [1, 0.889, 1.082, 1.042][i],
      [1, 1.121, 0.942, 1.073][i],
      1,
    )
  } else if (scenic && !['mine-rail', 'trapdoor', 'bridge-rope', 'sky-dock', 'gangplank'].includes(t)) {
    group(
      0,
      0,
      0,
      0,
      0,
      0,
      shape,
      [1, 0.866, 1.114, 1.025][i],
      [1, 1.187, 0.941, 1.131][i],
      [1, 0.89, 1.078, 1.025][i],
    )
  } else shape()
  return true
}
