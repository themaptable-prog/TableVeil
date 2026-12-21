// Each scene is built from editable pieces, ordinary tiles and local effects.
// Coordinates in a recipe describe the centre of a 17x17 board. Compact boards
// reduce the footprint. Larger boards extend the paths, landscape and scatter.
import { heightAt } from './terrain.js'

export const landscapes = [
  ['Sewers', 'brick', 'Sluice gates, a corrosive canal and two narrow crossings', sewers],
  ['Farm', 'orchard-grass', 'Windmill yard, fenced pasture and apple trees', farm],
  ['Town', 'rough-cobbles', 'A busy market street with stalls around a public well', town],
  ['City', 'slate', 'Guard towers flank a raised civic plaza', city],
  ['Forest', 'moss', 'A secret pond in an old-growth glade', forest],
  ['Cliffs', 'limestone', 'A high escarpment and a trail beneath the beacon', cliffs],
  ['Caves', 'shale', 'A crystal grotto under a curtain of falling water', caves],
  ['Dungeon', 'stone', 'A locked treasure room, forgotten tombs and a hidden trap', dungeon],
  ['Jail', 'brick', 'Twin cell blocks, barred gates and the jailer’s desk', jail],
  ['Inferno', 'basalt', 'A broken causeway over a winding lava flow', inferno],
  ['Astral plane', 'starfield', 'Four bridges to a floating portal', astral],
  ['Mage tower', 'marble', 'Circular study, a ring of books and a summoning dais', tower],
  ['Hills', 'meadow', 'Rolling slopes dotted with cairns and old oaks', hills],
  ['Mountains', 'granite', 'A twisting snowy pass and a sheltered climbing camp', mountains],
  ['Ocean', 'sand', 'A castaway island and an approaching sail', ocean],
  ['Boats', 'planks', 'Working wharf with cargo, cranes and three vessels', boats],
  ['Road', 'grass', 'A merchant wagon at the crossroads', road],
  ['Plains', 'grass', 'A patrol camp on the open steppe', plains],
  ['Fields', 'straw', 'Furrowed fields, wildflowers and a harvest barn', fields],
  ['Frozen lake', 'ice', 'Ice fishing, open water and a frost giant', lake],
  ['Desert', 'rippled-sand', 'A caravan trail between red dunes and a spring', desert],
  ['Ruins', 'moss', 'A crumbling cloister reclaimed by the forest', ruins],
  ['Coast', 'sand', 'Palm-fringed cove, sea caves and an old boat', coast],
  ['Blossom sanctuary', 'clover', 'A vermilion shrine beyond a lotus pond', blossom],
  ['Clockwork foundry', 'rust-plate', 'An industrial assembly floor lit by molten metal', foundry],
  ['Lantern reef', 'coral-shelf', 'Tidal pools, pink coral and bioluminescent sea life', reef],
  ['Sky harbour', 'starfield', 'An airship suspended beside a floating departure pier', sky],
  ['Bellglass observatory', 'carved-marble', 'A brass telescope and the rings of a celestial atlas', observatory],
  ['Midnight stage', 'parquet', 'An open-air concert with footlights and a backstage door', concert],
  ['Amber hives', 'meadow', 'A flower garden, honeycomb paths and an orchard apiary', hives],
  ['Mossfen causeway', 'peat', 'Twisting boardwalks across a firefly marsh', fen],
  ['Well of echoes', 'bone-floor', 'Concentric crypt steps descend to a haunted well', crypt],
  ['Spice caravanserai', 'clay', 'An oasis trading court with lamps and fabric canopies', bazaar],
  ['Winter crossing', 'tundra', 'A glacier split by a narrow river and an ice bridge', crossing],
  ['Goldrush tunnels', 'ore-veins', 'Mining carts, timber supports and a branching rail line', mines],
  ['Moonlit graveyard', 'leaf-litter', 'A burial ground in the shadow of a mossy mausoleum', graveyard],
  ['Glasshouse apothecary', 'tiles', 'An alchemist’s workshop beside a greenhouse garden', alchemy],
  ['Sunken library', 'mosaic', 'Flooded reading rooms and a dry island of manuscripts', library],
  ['Opal springs', 'striated-stone', 'Terraced turquoise baths fed by a geyser', springs],
  ['Windward vineyard', 'orchard-grass', 'Rows of grapevines around a hillside winery', vineyard],
  ['Ember crown', 'dragon-scales', 'A volcanic caldera and a dragon’s hoard', dragon],
  ['Rose tournament', 'grass', 'A fenced jousting lane, banners and a royal dais', tourney],
]

const { abs, hypot, sin, cos, max, min, round, floor, PI } = Math
const q = (n) => round(n * 4) / 4
const pick = (list, r) => list[floor(r() * list.length)]
const stepHeight = (v, start, amount = 1) => max(0, min(amount, q((v - start) * 0.5)))
const stone = ['rock', 'rock-3', 'rock-5', 'rubble', 'boulder']
const grove = ['oak', 'birch', 'tree', 'pine', 'cedar', 'bush', 'oak-2']
const flowers = ['fern', 'flower', 'flower-3', 'flower-7', 'flower-5', 'mushroom', 'bush']
const frost = ['spruce', 'pine', 'spruce-2', 'rock-3', 'spruce-4']
const shore = ['reed', 'palm', 'fern', 'palm-fern', 'rock-3']
const compass = [-1, 1]
const square = (x, z) => max(abs(x), abs(z))
const pool = (c, liquid = 'water', speed = 0, flow = 0, level = -0.12, depth = 0.5) => {
  Object.assign(c, { liquid, level, y: level - depth, speed, flow })
}
const raised = (c, y, mat, wall = 'stone') => {
  c.y = y
  c.mat = mat
  c.faces = { top: mat, n: wall, e: wall, s: wall, w: wall }
}
function arenaKit(w, half, r, uid) {
  const unit = min(1, half / 8),
    scale = (n) => Math.round(n * unit * 1000) / 1000
  const at = (x, z) => w.cells[(z + half) * (2 * half + 1) + x + half]
  const terrain = (fn) => {
    for (const c of w.cells) fn(c, c.x / unit, c.z / unit, hypot(c.x, c.z) / unit)
  }
  const smooth = (c, fn) => {
    const h = (dx, dz) => q(fn((c.x + dx) / unit, (c.z + dz) / unit) * unit)
    const corners = [h(-0.5, -0.5), h(0.5, -0.5), h(0.5, 0.5), h(-0.5, 0.5)]
    c.y = min(...corners)
    if (max(...corners) !== c.y) c.corners = corners.map((y) => y - c.y)
  }
  const reservations = []
  function piece(asset, x, z, size = 1, rot = 0, options = {}) {
    const X = scale(x),
      Z = scale(z)
    if (square(X, Z) > half + 0.38) return null
    const c = at(round(X), round(Z))
    const { lift = 0, ...more } = options
    const y = (c.liquid ? c.level : heightAt(c, X, Z)) + lift * unit
    const a = { id: uid(), asset, x: X, z: Z, y, rot, scale: max(0.2, scale(size)), role: 'object', ...more }
    w.items.push(a)
    reservations.push([x, z, max(0.54, min(size * 0.8, 1.58))])
    return a
  }
  // Decorations are placed last, clear of all architecture and the starting area.
  const groups = []
  function scatter(ids, test, density = 0.35, size = 0.8, wet = false) {
    groups.push({ ids, test, density, size, wet })
  }
  function scatterAll() {
    const shuffled = [...w.cells]
    for (let n = shuffled.length - 1; n > 0; n--) {
      let k = floor(r() * (n + 1))
      ;[shuffled[k], shuffled[n]] = [shuffled[n], shuffled[k]]
    }
    for (const { ids, test, density, size, wet } of groups) {
      const count = min(56, round(half * 3.6 + 10)),
        start = w.items.length
      for (const c of shuffled) {
        if (w.items.length >= min(155, 90 + half * 4) || w.items.length - start >= count) break
        if (!!c.liquid !== wet || r() > density * min(1, 9 / half)) continue
        let x = c.x / unit,
          z = c.z / unit
        if (hypot(x, z) < 1.65 || !test(x, z, c)) continue
        x += (r() - 0.5) * 0.6
        z += (r() - 0.5) * 0.6
        const s = size * (0.66 + r() * 0.61)
        if (reservations.some(([a, b, h]) => hypot(x - a, z - b) < h + s * 0.52)) continue
        piece(pick(ids, r), x, z, s, round(r() * 360))
      }
    }
  }
  function set(...rows) {
    for (const row of rows) piece(...row)
  }
  function ring(asset, x, z, radius, count, size = 1, offset = 0, options = {}) {
    for (let i = 0; i < count; i++) {
      const a = (i * 360) / count + offset,
        t = (a * PI) / 180
      piece(asset, x + radius * sin(t), z + radius * cos(t), size, (a + 180) % 360, options)
    }
  }
  function row(asset, x, z, n, vertical = false, gate = null, size = 1) {
    for (let i = 0; i < n; i++)
      piece(
        gate && i === floor(n / 2) ? gate : asset,
        x + (vertical ? 0 : i) * size,
        z + (vertical ? i : 0) * size,
        size,
        vertical ? 90 : 0,
      )
  }
  function light(ambient, sun, sunColor, elevation = 35, fog = 0.14, weather = 'clear') {
    Object.assign(w, { ambient, sun, sunColor, elevation, fog, weather })
  }
  function fx(asset, x, z, size = 1, more = {}) {
    return piece(asset, x, z, size, 0, more)
  }
  function actor(asset, x, z, rot, name, role = 'monster', extra = {}) {
    return piece(asset, x, z, extra.scale || 1, rot, { role, name, ...extra })
  }
  function start(x, z, hero = 'ranger', name = 'Ash', rot = 160) {
    // Snap the start to the closest free, dry and preferably level square.
    let best = Infinity,
      target = null
    for (let c of w.cells) {
      if (c.liquid || c.private) continue
      const X = c.x / unit,
        Z = c.z / unit
      const penalty = reservations.some(([a, b, h]) => hypot(X - a, Z - b) < 0.31 / unit + h * 0.58) ? 8 : 0
      const score = hypot(x - X, z - Z) + (c.corners ? 0.4 : 0) + penalty
      if (score < best) {
        target = c
        best = score
      }
    }
    if (target) piece(hero, target.x / unit, target.z / unit, 1, rot, { role: 'pc', name, sight: 'low', scale: 1 })
  }
  return { terrain, smooth, piece, set, row, ring, scatter, scatterAll, light, fx, actor, start }
}
export function composeLandscape(w, index, half, r, uid) {
  const kit = arenaKit(w, half, r, uid)
  landscapes[index - 2][3](kit)
  kit.scatterAll()
}

// Older arena slots retain their order. Every theme has distinct routes,
// landmarks and a hero at a playable distance from the main feature.
function sewers({ terrain, light, piece, row, set, fx, actor, start, scatter }) {
  terrain((c, x, z) => {
    if (abs(x) < 1.46) {
      c.mat = 'cracked-mud'
      pool(c, 'acid', 0.77)
    } else if (abs(x) < 2.7) c.mat = 'grate-floor'
    else if (abs(x) > 5.5) raised(c, 0.5, 'brick-4', 'brick')
    else c.mat = c.z & 1 ? 'rough-cobbles' : 'stone-2'
  })
  light(0.38, 0.28, '#7ecdbc', 24, 0.25)
  for (const z of [-2, 4]) piece('bridge', 0, z, 1.16, 0, { y: 0 })
  for (const side of compass) {
    row('brick-wall', side * 5.2, -5, 11, true)
    for (const z of [-4, 0, 4]) piece('pillar', side * 4.85, z, 0.76)
    piece('torch', side * 4.5, -1, 0.92)
  }
  set(
    ['portcullis', 0, -5, 1.7],
    ['arch', 0, -5.1, 1.9],
    ['crate', -3.8, 2],
    ['cask', -3, 2.9, 0.89],
    ['barrel', 3.6, -3.2],
    ['ladder', 3.85, 1.3, 0.86, -70],
  )
  fx('poison-cloud', 0, 0.9, 1.04)
  fx('bubbles', 0, -3, 0.72)
  actor('acid-cube', 2.9, -2.1, -55, 'Sluice ooze')
  scatter(['rubble', 'rock', 'bottle'], (x, z) => abs(x) > 3 && abs(z) > 2, 0.18, 0.56)
  start(-2, 1)
}
function farm({ terrain, set, piece, row, scatter, start, actor }) {
  terrain((c, x, z) => {
    if (abs(x) < 0.95 || abs(z - 0.4) < 0.85) c.mat = 'dirt'
    else if (x > 1.55 && z < -0.9) c.mat = c.x % 2 ? 'straw' : 'clay-4'
    else if (x < -2 && z > 2) c.mat = 'meadow'
  })
  set(
    ['windmill', -3.7, -3.75, 1.37, 8],
    ['cottage', -1.2, -5.7, 1.04, 13],
    ['hay', -2.7, -1.86],
    ['cart', 1.9, -1.2, 0.95, -26],
    ['well', -2.75, 0.42, 0.9],
    ['trough', 3.3, 3.1],
    ['beehive', -5.9, 2, 0.82],
    ['basket', -2, 0.6, 0.5],
  )
  for (let x of [-4.8, -2.6]) for (let z of [3, 5.5]) piece('fruit-tree', x, z, 0.94)
  row('fence', 1.7, 1.75, 6, false, 'gate')
  row('fence', 1.7, 2.75, 4, true)
  actor('horse', 4.6, 3.8, -122, 'Chestnut', 'npc')
  scatter(['hay', 'flower', 'bush', 'hedge'], (x, z) => square(x, z) > 5.5, 0.38, 0.72)
  start(0, 1)
}
function town({ terrain, set, piece, actor, scatter, start }) {
  terrain((c, x, z) => {
    c.mat = abs(x) < 1.5 || abs(z) < 1.14 ? 'rough-cobbles' : hypot(x, z + 2) < 2 ? 'mosaic' : 'paving-3'
  })
  for (const side of compass) {
    for (let j = 0; j < 3; j++)
      piece(j === 1 ? 'cottage' : 'house-' + (j + 1), 5.6 * side, -4.6 + j * 3.55, 1.13, -side * 65)
    piece('streetlight', side * 1.75, 2.8, 0.85)
    piece('planter', side * 1.75, -3.75, 0.79)
  }
  set(
    ['well', 0, -2.6, 1.04],
    ['stall', -2.9, -1.68, 1.15, 28],
    ['stall-3', 3, -1.7, 1.05, -35],
    ['stall-2', 2.9, 1.4, 0.95, -70],
    ['cart', -2.9, 2.35, 0.94, -18],
    ['barrel', -2.2, 0.3, 0.76],
    ['basket', 2.13, -0.53],
    ['rack', 3.9, 3.45, 0.89, 24],
    ['sign', 0.97, -1.7, 0.78],
  )
  actor('bard', 1.9, -1.6, -69, 'Market caller', 'npc', { pose: 'wave' })
  scatter(['basket', 'cask', 'crate', 'planter', 'bush'], (x, z) => abs(x) > 2.1, 0.21, 0.7)
  start(0, 1)
}
function city({ terrain, piece, set, row, actor, start, scatter }) {
  terrain((c, x, z) => {
    if (z < -2.5) raised(c, stepHeight(-z, 2.14), 'carved-marble', 'limestone')
    else c.mat = abs(x) < 1.55 ? 'tiles' : abs(z) < 1 ? 'rough-cobbles' : square(x, z) < 4.5 ? 'mosaic' : 'slate'
  })
  for (const side of compass) {
    piece('tower-1', 4.7 * side, -4.3, 1.42)
    row('stone-wall', side < 0 ? -3 : 1, -5, 3)
    piece('banner', side * 1.4, -3, 0.94, 0, { accent: '#1a6985' })
    piece('house-6', side * 5.85, 0.6, 1.24, -side * 75)
    for (const z of [-1.55, 2.85]) piece('streetlight', 2.65 * side, z)
  }
  set(
    ['portcullis', 0, -5],
    ['monument', 0, -1.48, 1.12],
    ['bench', -3.16, 1.35, 0.9, 65],
    ['bench', 3.16, 1.35, 0.9, -65],
    ['wagon', -4.9, 3.8, 0.88, -20],
  )
  actor('village-guard', 1.56, -1.8, -28, 'Gate captain', 'npc', { weapon: 'spear', armour: 'plate' })
  scatter(['streetlight', 'planter', 'crate', 'barrel'], (x, z) => abs(x) > 3 && abs(z) > 3, 0.22, 0.62)
  start(0, 1)
}
function forest({ terrain, piece, light, actor, fx, scatter, start }) {
  terrain((c, x, z) => {
    let d = hypot(x - 2.8, z + 1.6)
    if (d < 2) {
      pool(c, 'clear-stream')
      c.mat = 'reeds-bed'
    } else if (d < 3) c.mat = 'clover'
    else if (abs(x + 1.75 + sin(z * 0.65)) < 0.9) c.mat = 'leaf-litter'
    else if (hypot(x, z) > 5) c.mat = 'pine-floor'
  })
  light(0.74, 0.72, '#fff2b4', 34, 0.15)
  piece('willow', 4.6, -3.6, 1.37)
  piece('log', 0.8, -0.48, 0.86, -22)
  piece('oak', -3.5, -2.1, 1.42)
  piece('mushroom-1', -2.38, -1.6, 0.86)
  piece('lily-pad', 2, -2, 0.92)
  fx('sunbeam', 1.45, -2, 1.45, { height: 4 })
  fx('fireflies', -0.25, -1, 1.45)
  actor('stag', 1.6, 1.4, -50, 'Whitefoot', 'npc')
  scatter(grove, (x, z) => hypot(x, z) > 4.1 && (z < 3 || abs(x) > 3.5), 0.72, 1.04)
  scatter(flowers, (x, z) => hypot(x, z) > 1.7, 0.63, 0.62)
  start(-1.35, 1)
}
function cliffs({ terrain, smooth, piece, actor, fx, scatter, start }) {
  const ledge = (x, z) => x + 1.3 * sin(z * 0.65)
  terrain((c, x, z) => {
    if (ledge(x, z) < -4) {
      c.mat = 'shale'
      pool(c, 'deep-sea', 0.55, 160, -0.54)
    } else {
      smooth(c, (X, Z) => max(0, min(3.75, ledge(X, Z) - 0.5)))
      c.mat = ledge(x, z) > 4 ? 'moorland' : ledge(x, z) < -0.7 ? 'scree' : 'limestone'
      if (abs(ledge(x, z) + 1.52) < 0.7) c.mat = 'gravel'
    }
  })
  piece('beacon', 4.9, -3, 1.45)
  piece('watchtower', 5.8, 1.6, 0.97)
  piece('cairn', -1.7, -1, 0.93)
  piece('ladder', 1.7, 1.4, 1.5, -90)
  fx('spray', -4.72, -1.5, 1.15)
  actor('griffin', 4.7, -1, 233, 'Coast watcher')
  scatter(stone, (x, z) => ledge(x, z) < -2.54 || abs(z) > 4.5, 0.44, 0.86)
  scatter(['pine', 'bush', 'fern'], (x, z) => ledge(x, z) > 4, 0.47, 0.76)
  start(-1, 1)
}
function caves({ terrain, piece, set, fx, light, actor, scatter, start }) {
  terrain((c, x, z) => {
    const d = hypot(x * 0.88, z)
    if (d > 5.9) {
      raised(c, min(2.65, q((d - 5.9) * 1.52)), 'ore-veins', 'shale')
    } else if (hypot(x - 1, z + 3.5) < 2.2) {
      pool(c, 'moon-pool')
      c.mat = 'ore-veins'
    } else if (abs(x) < 1.45) c.mat = 'scree'
  })
  light(0.35, 0.32, '#94caff', 27, 0.27)
  set(
    ['geode', -2.9, -1.8, 1.34],
    ['crystal', -3.1, -0.5, 1.07],
    ['crystal-3', 3.4, -1.3, 1.4],
    ['stalagmite', 4.2, -2.4, 1.17],
    ['mine-arch', -1.4, -4.5, 1.33],
    ['globe-1', -1.94, -0.9, 0.81],
    ['globe-3', 2, -2, 0.72],
    ['torch', -1.45, 1.55, 0.83],
  )
  fx('waterfall', 0.82, -5.3, 1.18, { height: 2.36 })
  fx('mist-column', 1, -4, 0.8)
  actor('cave-crawler', -3.7, 1.38, -70, 'Crystal crawler')
  scatter(['stalagmite', 'rock', 'geode', 'crystal-6'], (x, z) => hypot(x, z) > 4, 0.6, 0.94)
  start(0, 1)
}
function dungeon({ terrain, set, row, piece, light, start, actor, scatter }) {
  terrain((c, x, z) => {
    if (z < -1 && abs(x) < 4) c.mat = 'checkers'
    if (abs(x) < 0.6 && z >= -1) c.mat = 'tiles'
  })
  light(0.19, 0.095, '#ffd599', 26, 0.18)
  for (const s of compass) {
    row('stone-wall', 4 * s, -5, 10, true)
    row('stone-wall', s < 0 ? -3 : 1, -1.5, 3)
    piece('torch', 2.18 * s, -0.85, 0.92)
    piece('tomb', 2.8 * s, -3.28, 1.1)
    piece('pillar', 2.12 * s, 2.24, 0.8)
  }
  row('brick-wall', -3, -5, 7)
  set(
    ['door', 0, -1.5],
    ['chest', 0, -4.17, 1.18, 0, { locked: true, role: 'important', name: 'Sealed relic' }],
    ['brazier', 0, -3.03, 0.83],
    ['barrel', -3.24, 1.52],
    ['crate', -3.01, 2.47],
    ['trap', 1.35, 1.1, 0.91, 0, { private: true, role: 'trap', name: 'Pressure plate' }],
    ['trapdoor', 3.1, 2.96],
    ['spikes', 2.94, 0.47, 0.82],
  )
  actor('skeleton', 1.12, -2.95, 0, 'Burial guard')
  scatter(['rubble', 'rock'], (x, z) => abs(x) > 4.4, 0.3, 0.71)
  start(0, 1)
}
function jail({ terrain, row, piece, set, light, actor, start, scatter }) {
  terrain((c, x, z) => {
    if (abs(x) < 1.5) c.mat = 'grate-floor'
    else if (abs(x) < 5) c.mat = 'stone-4'
  })
  light(0.4, 0.38, '#c5d4ff', 28, 0.13)
  for (let s of compass) {
    row('brick-wall', 5 * s, -5, 10, true)
    for (let k of [-4, -1, 2]) {
      row('stone-wall', s < 0 ? -4 : 2, k - 1, 3)
      row('railing', s * 1.5, k, 2, true, 'iron-gate')
      piece('cot', s * 3.92, k + 0.36, 0.77, 90)
    }
    piece('sconce', s * 1.9, -2.98, 0.87)
  }
  set(
    ['cage', 2.9, 3, 0.83],
    ['desk', -2.98, 3.3, 0.92],
    ['stool', -3, 2.5, 0.87],
    ['lamp', -2.51, 3.31, 0.66, 0, { lift: 0.74 }],
    ['portcullis', 0, -5, 1.52],
    ['lantern', 0.96, 1.6],
  )
  actor('bandit', 2.85, -0.34, -60, 'Prisoner', 'npc', { pose: 'sit' })
  scatter(['crate', 'barrel', 'rubble'], (x, z) => abs(x) > 5, 0.22, 0.7)
  start(0, 1)
}
function inferno({ terrain, set, piece, fx, light, actor, scatter, start }) {
  terrain((c, x, z) => {
    if (abs(x - 1.8 * sin(z * 0.46)) < 1.45) {
      c.mat = 'ash'
      pool(c, 'lava', 0.58, 10, -0.2)
    } else c.mat = square(x, z) > 5 ? 'basalt' : 'ash-4'
  })
  light(0.49, 0.67, '#ff915f', 21, 0.22)
  piece('bridge', 0, 0, 1.18, 0, { y: 0, color: '#554c4a' })
  set(
    ['arch', -3.9, -2.4, 1.6, 19],
    ['spire', -4, -0.7, 1.35],
    ['brazier-4', -2.03, -1.1],
    ['spire', 4.4, 1.4, 1.3],
    ['brazier-4', 2, 0.65],
  )
  fx('ashfall', 0, -2, 1.33, { radius: 3 })
  fx('embers', 0.7, 1, 0.67)
  actor('hellhound', 2.9, -0.5, -61, 'Ash hound')
  scatter(['spire', 'boulder', 'rock-5', 'rubble'], (x, z) => square(x, z) > 3.5, 0.41, 0.86)
  start(-2, 1)
}
function astral({ terrain, light, piece, ring, fx, actor, scatter, start }) {
  terrain((c, x, z, d) => {
    if (d < 3.6 || min(abs(x), abs(z)) < 0.9) {
      raised(c, 0, d < 2.1 ? 'arcane-inlay' : 'carved-marble', 'runes')
      c.base = -0.36
    } else {
      c.mat = 'starfield'
      pool(c, 'ghost-river', 0.3, 112, -1.5, 0.25)
      c.base = -2
    }
  })
  light(0.55, 0.48, '#c8a7ff', 30, 0.22)
  ring('crystal-2', 0, 0, 3, 4, 0.88, 45)
  piece('portal', 0, -2.5, 1.35)
  piece('globe-2', -0.75, -2, 0.85)
  piece('globe-3', 0.75, -2, 0.85)
  fx('portal-stars', 0, -2.45, 1.51)
  fx('ward-circle', 0, 0, 1.4)
  actor('moon-owl', 1.95, 0.22, -45, 'Moon messenger', 'npc', { lift: 0.5 })
  scatter(['crystal', 'spire'], (x, z) => abs(x) > 3.6 && abs(z) > 3.6, 0.14, 1.2, true)
  start(0, 1)
}
function tower({ terrain, light, piece, ring, set, fx, actor, start, scatter }) {
  terrain((c, x, z, d) => {
    if (d > 5.5) c.mat = 'slate-4'
    else c.mat = d < 2 ? 'arcane-inlay' : d > 4 ? 'parquet' : 'marble'
  })
  light(0.46, 0.22, '#959eff', 46, 0.11)
  for (let i = 3; i <= 13; i++) {
    const a = (i * 2 * PI) / 16
    piece(i % 4 ? 'bookshelf' : 'window', sin(a) * 5, cos(a) * 5, 1.22, i * 22.5 + 180)
  }
  ring('candle-2', 0, 0, 2.55, 4, 0.89, 45)
  set(
    ['lectern', 0, -1.77, 1.07],
    ['astrolabe', -2.63, -1.7, 1.18],
    ['alchemy-desk', 2.98, -1.65, 1, -30],
    ['rug', 0, 2.54, 1.4],
    ['globe-3', -2.75, 1.75],
    ['chest', 3.45, 1.33],
  )
  fx('ward-circle', 0, 0, 1.32)
  actor('apprentice', 1.12, -1.2, -26, 'Archivist', 'npc', { pose: 'cast' })
  scatter(['spire', 'crystal-2'], (x, z) => hypot(x, z) > 5.8, 0.19, 0.85)
  start(0, 1)
}
function hills({ terrain, smooth, piece, set, actor, start, scatter }) {
  const height = (x, z) => max(0, 0.36 + 0.83 * sin(0.6 * x - 0.27 * z) + 0.72 * cos(0.67 * z + 0.34 * x))
  terrain((c, x, z) => {
    smooth(c, height)
    c.mat = abs(x + sin(z * 0.68) * 1.8) < 0.65 ? 'dirt' : c.y > 1.25 ? 'moorland' : c.y > 0.5 ? 'meadow' : 'grass'
  })
  set(
    ['cairn', -2.55, -2.5, 1.2],
    ['cairn', 2.96, 1.1],
    ['oak', 2.9, -4.2, 1.31],
    ['birch', 4.45, -4.4],
    ['stump', -4.35, 2.4, 0.89],
  )
  for (let i = 0; i < 5; i++) piece('fence', -4.3 + i * 0.98, -4.9, 0.97, 8)
  actor('ram', 1.8, -0.84, -40, 'Bracken', 'npc')
  scatter(['tree', 'rock', 'bush', 'stump'], (x, z) => square(x, z) > 4.64, 0.38, 0.76)
  scatter(flowers, (x, z, c) => c.mat !== 'dirt', 0.34, 0.56)
  start(0, 0)
}
function mountains({ terrain, smooth, light, set, piece, fx, actor, scatter, start }) {
  const valley = (x, z) => abs(x - 1.1 * sin(z * 0.61))
  terrain((c, x, z) => {
    smooth(c, (X, Z) => min(3.75, max(0, valley(X, Z) - 1.77) * (0.69 + 0.24 * cos(Z * 0.56))))
    c.mat = c.y > 1.5 ? 'snow' : c.y > 0.5 ? 'granite' : valley(x, z) > 0.8 ? 'tundra' : 'scree'
  })
  light(0.83, 0.88, '#e1eeff', 42, 0.22, 'snow')
  set(
    ['expedition-tent', -1.65, -2.22, 0.95, 14],
    ['camp-kettle', -0.68, -1.37, 0.66],
    ['firepit', -1.3, -0.59, 0.78],
    ['cairn', 1.82, 1.52, 0.9],
    ['bedroll', -1.45, 1.63, 0.83, 50],
  )
  piece('beacon', -5.4, -4.2)
  fx('embers', -1.3, -0.59, 0.58)
  actor('snow-lion', 0.5, -4, 0, 'Snow stalker')
  scatter(frost, (x, z) => valley(x, z) > 2.6, 0.56, 0.93)
  scatter(stone, (x, z) => valley(x, z) > 1.41, 0.28, 0.67)
  start(0, 1)
}
function ocean({ terrain, set, piece, fx, actor, scatter, start }) {
  terrain((c, x, z, d) => {
    const edge = d + sin(x + z * 0.42) * 0.43
    if (edge > 3.28) {
      c.mat = 'coral-shelf'
      pool(c, edge > 5 ? 'deep-sea' : 'reef-water', 0.69, 60)
    } else c.mat = edge < 1.65 ? 'clover' : edge < 2.58 ? 'sand' : 'seashells'
  })
  set(
    ['ship', 4.8, -3, 1.31, -23],
    ['raft', -3.62, 1.64, 0.97, 35],
    ['palm', -1.65, -1.54, 1.32, 22],
    ['palm', -0.62, -2.49, 0.99, -25],
    ['chest', -1.61, 0.32, 0.89, 19],
    ['camp', 1.45, -0.96, 0.68, -42],
    ['sign', 1.6, 0.77, 0.67],
    ['anchor', -2.27, 1, 0.55],
  )
  piece('barrel', -4.24, 3.32, 0.83, 12, { lift: -0.45 })
  fx('spray', -3.49, -1, 0.86)
  actor('giant-crab', 1.37, 2.38, -44, 'Coconut thief')
  scatter(['shell', 'rock', 'palm-fern'], (x, z) => hypot(x, z) > 1.9, 0.65, 0.49)
  scatter(['coral-branch', 'kelp', 'sea-star'], (x, z) => hypot(x, z) > 5, 0.12, 0.64, true)
  start(0, 1)
}
function boats({ terrain, set, row, piece, light, actor, fx, scatter, start }) {
  terrain((c, x, z) => {
    if (x > 1 && !(x < 4.6 && abs(z) < 1.32)) {
      pool(c, 'deep-sea', 0.49, 128)
      c.mat = 'sand'
    } else c.mat = x < -3 ? 'rough-cobbles' : 'planks'
  })
  light(0.81, 0.94, '#ffd195', 28)
  set(
    ['cargo-crane', -0.82, -2.64, 1.25, 56],
    ['signal-mast', -0.45, 3.41],
    ['ship', 3.88, -3.21, 1.26, -8],
    ['boat', 3.4, 2.77, 0.92, 12],
    ['raft', 5.96, 4.89, 1.12],
    ['fish-rack', -2.46, 2.64],
    ['house', -5.37, -1.7, 1.32, 46],
    ['stall', -4.37, 1.87, 1, 60],
    ['anchor', -1.43, -1.26, 0.89],
    ['streetlight', -2.81, -0.68],
    ['barrel', 1.7, 0.61, 0.75],
    ['cask', -1.52, 2.07, 0.72],
    ['life-ring', 3.93, 0.87, 0.64],
  )
  for (let z of [-4.6, -1.63, 1.5, 4.65]) piece('mooring-post', 0.59, z, 0.89)
  row('crate', -4.21, -4.7, 4)
  fx('spray', 5.64, 0.4, 0.86)
  actor('pirate', 2.92, 0, -90, 'Dockmaster', 'npc')
  scatter(['crate', 'barrel', 'sack', 'basket', 'cask'], (x, z) => x < -1 && abs(z) > 2, 0.35, 0.7)
  start(0, 0)
}
function road({ terrain, set, piece, actor, scatter, start }) {
  terrain((c, x, z) => {
    const path = abs(x - 1.29 * sin(z * 0.48))
    c.mat = path < 1.22 || abs(z + 1.35) < 0.9 ? 'dirt' : path < 1.88 ? 'gravel' : 'meadow'
  })
  set(
    ['wagon', -1.57, -3.12, 1.14, 17],
    ['horse', -1.16, -1.74, 0.93, 17, { role: 'npc', name: 'Bramble' }],
    ['sign', 1.95, -0.52],
    ['barrel', -2.24, -0.44, 0.73],
    ['lantern', -1.66, -0.38, 0.75],
    ['watchtower', 3.87, -3.49, 1.1, -22],
    ['cottage', -4.96, 1.55, 1.05, 52],
  )
  for (let j = 0; j < 5; j++) piece('fence', 3.7, 1.23 + j, 1, 90)
  actor('mercenary', 0.43, -1.75, -21, 'Courier', 'npc', { weapon: 'sword' })
  scatter(grove, (x, z, c) => c.mat === 'meadow' && abs(x) > 3.25, 0.48, 1.1)
  scatter(flowers, (x, z, c) => c.mat === 'meadow', 0.26, 0.59)
  start(0, 1)
}
function plains({ terrain, set, row, piece, fx, actor, scatter, start }) {
  terrain((c, x, z, d) => {
    c.mat = d < 2.5 ? 'dirt' : d > 5 ? 'meadow' : c.x % 5 ? 'grass' : 'grass-6'
  })
  set(
    ['tent', -2.5, -2.7, 1, 21],
    ['expedition-tent', 1.1, -3.3, 1.02, -13],
    ['firepit', -1.55, -0.8, 0.84],
    ['bedroll', -2.8, 0.34, 0.77, 59],
    ['crate', 2.68, -1.52, 0.85],
    ['barrel', 3.43, -0.8, 0.82],
    ['target', 4.4, 2, 0.76, -43],
    ['banner', -4.35, -1.58, 0.92],
    ['camp-kettle', -1.94, -0.02, 0.69],
    ['stump', 1.87, 1.93, 0.8],
  )
  row('barricade', -1.3, -5, 3)
  piece('wagon', -4.8, 2.9, 1.05, 32)
  fx('embers', -1.55, -0.8, 0.63)
  actor('hare', -2.18, 2.48, 63, 'Clover', 'npc')
  scatter(['bush', 'rock', 'flower', 'fern'], (x, z) => square(x, z) > 3.5, 0.17, 0.62)
  // Keep the hero in the middle of the low-detail training board.
  start(0, 0, 'ranger', 'Ash', 0)
}
function fields({ terrain, set, piece, row, actor, scatter, start }) {
  terrain((c, x, z) => {
    if (abs(x) < 1.4 || abs(z) < 0.85) c.mat = 'dirt'
    else if (abs(x) > 5.7) c.mat = 'meadow'
    else if (z > 0) c.mat = c.x % 2 ? 'clay' : 'cracked-mud'
    else c.mat = c.x % 2 ? 'straw' : 'straw-4'
  })
  set(
    ['flour-mill', -4.52, -4, 1.4, 26],
    ['scarecrow', 2.55, -2.25, 1, -23],
    ['cart', -1.74, -1.22, 0.9, 36],
    ['hay', -2.96, -1.08, 0.84],
    ['hay', -3.83, -1.47, 0.95],
    ['hay', 2.09, -4.12, 0.96],
    ['hay', 3.78, -5.06, 1.22],
  )
  for (const s of compass) {
    row('hedge', s * 5.88, -4, 5, true)
    for (const x of [2, 4])
      for (const z of [1.55, 3.44, 5.38]) piece(s < 0 ? 'pumpkin-patch' : 'carrot-bed', s * x, z, 0.87)
  }
  actor('raccoon', -2.81, 1.18, 40, 'Garden raider')
  scatter(['flower', 'flower-1', 'bush', 'birch'], (x, z) => abs(x) > 6, 0.45, 0.78)
  start(0, 1)
}
function lake({ terrain, set, fx, light, actor, scatter, start }) {
  terrain((c, x, z, d) => {
    if (hypot(x - 2, z + 1.8) < 1.29 || hypot(x + 2.77, z - 3) < 0.86) {
      pool(c, 'glacial-river', 0.15)
      return
    }
    c.mat = d + sin(x) > 5 ? 'snow' : (c.x + c.z) % 6 ? 'ice' : 'glacier'
    if (d > 6) c.y = min(1, q((d - 6) * 0.43))
  })
  light(0.88, 0.9, '#cee7ff', 32, 0.18, 'snow')
  set(
    ['tent-3', -3.62, -2.55, 0.96, 26],
    ['fish-rack', -2.5, -1.3, 0.9],
    ['firepit', -3.24, -0.47, 0.81],
    ['stool', 0.79, -1.52, 0.78],
    ['basket', 0.54, -2.52, 0.62],
    ['lantern', -1.24, -1.39, 0.9],
    ['boat', 3.67, 1.71, 0.81, 45],
  )
  fx('frost-spray', 2, -2, 0.88)
  actor('ice-titan', 1.45, -4.37, 8, 'Shelf breaker', 'monster', { scale: 1.35 })
  scatter(frost, (x, z, c) => c.mat === 'snow', 0.58, 0.96)
  start(0, 0)
}
function desert({ terrain, smooth, set, piece, light, actor, fx, scatter, start }) {
  terrain((c, x, z) => {
    if (hypot(x + 3, z + 1.8) < 1.61) {
      c.mat = 'sand'
      pool(c, 'clear-stream')
      return
    }
    if (x > 1.5 || x < -5 || z < -4) {
      smooth(c, (X, Z) => min(1.75, max(0, (abs(X - 1) - 4) * 0.39, (-Z - 4) * 0.42)) * (1 + 0.39 * sin(X + Z)))
    }
    if (abs(x - sin(z * 0.5)) < 1) c.mat = 'sand-4'
    if (c.y > 1) c.mat = 'striated-stone'
  })
  light(0.78, 1.25, '#ffe2a4', 39, 0.2)
  set(
    ['palm', -4.9, -2.1, 1.33],
    ['palm', -3.75, -4, 0.98],
    ['palm-fern', -1.3, -2.45, 0.83],
    ['canopy', -2.87, 1.57, 1.13],
    ['basket', -2.16, 2.1, 0.75],
    ['wagon', 1.91, 1.81, 1, -18],
    ['cactus', 3.3, -2.4, 1.26],
    ['sign', 1.67, -1.04, 0.82],
  )
  piece('sack', 2.8, 1.5)
  actor('sand-wyrm', 2.2, -3.54, 20, 'Burrowing wyrm')
  fx('sandstorm', 5.3, -3.1, 1.1, { radius: 2.4 })
  scatter(['cactus', 'rock-1', 'cairn', 'boulder'], (x, z) => square(x, z) > 4, 0.22, 0.8)
  start(0, 0)
}
function ruins({ terrain, row, set, piece, fx, actor, scatter, start }) {
  terrain((c, x, z) => {
    if (square(x, z) < 4.55) c.mat = (c.x + c.z) % 3 ? 'paving-3' : 'moss-3'
    if (abs(x) < 2 && z < -1.56) raised(c, 0.5, 'mosaic')
  })
  for (let side of compass) {
    row('ruin-wall', side * 4, -4, 5, true)
    row('ruin-wall', side === 1 ? 1 : -3, -4, 3)
    for (let z of [-2.7, -0.22, 2.38]) piece('pillar', side * 2.82, z, z > 2 ? 0.53 : 0.93)
    piece('rubble', side * 2.17, 2.9, 0.8)
  }
  set(
    ['arch', 0, -4, 1.3],
    ['altar', 0, -2.72],
    ['steps', 0, -1, 0.54],
    ['bush', 3.34, 1],
    ['log', -3.61, 1.26, 0.9, 37],
  )
  fx('leaf-fall', -2.57, -1.29, 1.3)
  actor('walking-oak', -4.3, 2.5, 57, 'Ivy guardian')
  scatter(grove, (x, z) => square(x, z) > 5, 0.56, 1.09)
  scatter(flowers, (x, z) => abs(x) > 1.22, 0.32, 0.58)
  start(0, 1)
}
function coast({ terrain, smooth, set, piece, actor, scatter, fx, start }) {
  terrain((c, x, z) => {
    const d = x - 1.53 * sin(z * 0.52) - 0.6
    if (d > 0.5) {
      c.mat = 'coral-shelf'
      pool(c, d > 3 ? 'deep-sea' : 'reef-water', 0.7, -64)
    } else if (d > -0.85) c.mat = 'seashells'
    else if (x < -2.54) {
      smooth(c, (X, Z) => min(2, max(0, -X - 2.5) * 0.5))
      c.mat = c.y > 0.55 ? 'moorland' : 'limestone'
    }
  })
  set(
    ['lighthouse', -4.5, -3.5, 1.14, 26],
    ['boat', 2.15, -1.7, 1.16, 48],
    ['palm', -2.76, -1.2, 1.23],
    ['palm', -3.08, 2.35, 0.84],
    ['arch', -4.4, 0.66, 1.14, 70],
    ['chest', -1.41, -2.05, 0.9, 23],
    ['shell', 1.16, 1.94, 0.77],
    ['life-ring', -1.06, 2.32, 0.77],
    ['fish-rack', -2.3, 3.75, 0.92],
  )
  piece('anchor', 0.91, -1.44, 0.85, 9, { lift: -0.22 })
  fx('spray', 1.15, 0.27, 1.12)
  actor('sea-turtle', 2.82, 1.6, 211, 'Sea turtle', 'npc')
  scatter(shore, (x, z) => x < -2.8, 0.47, 0.73)
  scatter(['shell', 'sea-star', 'rock'], (x, z, c) => c.mat === 'seashells', 0.45, 0.46)
  start(-1, 1)
}

// TableVeil's second collection. Double as examples for the extended catalogue.
function blossom({ terrain, piece, set, fx, actor, scatter, start, light }) {
  terrain((c, x, z) => {
    if (abs(z + 1.92) < 1.31 && abs(x) < 5.3) {
      c.mat = 'reeds-bed'
      pool(c, 'clear-stream', 0.15, 90)
    } else if (abs(x) < 1.1) c.mat = 'carved-marble'
    else if (z < -3.3) raised(c, 0.5, 'rough-cobbles')
    else c.mat = abs(x) > 4 ? 'orchard-grass' : 'clover'
  })
  light(0.91, 0.93, '#ffdbb2', 28)
  set(
    ['bridge', 0, -1.97, 1.04, 90, { y: 0, color: '#b33626' }],
    ['shrine-gate', 0, -3.57, 1.38],
    ['shrine', 0, -5.68, 1.25],
    ['incense', 1.22, -5.08, 0.9],
    ['prayer-stones', -1.5, -5.06, 0.93],
    ['lily-pad', 1.73, -2.5],
    ['lily-pad', -2.69, -1.57, 0.84],
    ['lotus', -1.3, -2.16, 0.94],
    ['lotus', 3.59, -1.49, 0.94],
  )
  for (let s of compass) {
    piece('blossom-tree', s * 3.29, -0.1, 1.23)
    piece('wisteria', s * 4.3, -4.26, 1.02)
    piece('lantern', s * 1.3, -0.23, 0.92)
    piece('bamboo', s * 5.59, 1.55, 1.22)
    piece('bench', s * 2.51, 2.64, 1, -s * 22)
    fx('petals', s * 2.85, 0.32, 1.34)
  }
  actor('crane-bird', -2.61, -2.4, 48, 'Pond keeper', 'npc')
  scatter(['bamboo', 'blossom-tree', 'bush', 'fern'], (x, z) => abs(x) > 5.6, 0.55, 0.8)
  scatter(flowers, (x, z) => abs(x) > 2.28 && z > 0.6, 0.32, 0.53)
  start(0, 1)
}
function foundry({ terrain, set, piece, row, fx, light, actor, scatter, start }) {
  terrain((c, x, z) => {
    if (abs(abs(x) - 3.2) < 0.9 && abs(z) > 1.15) {
      c.mat = 'basalt'
      pool(c, 'molten-steel', 0.56, 0, -0.3)
    } else if (abs(z) <= 1.15) c.mat = 'grate-floor'
    else c.mat = abs(x) < 1.22 ? 'circuit' : 'rust-plate'
  })
  light(0.35, 0.35, '#ffa268', 24, 0.24)
  set(
    ['blast-furnace', 0, -4.35, 1.53, 0, { open: true, angle: 58 }],
    ['smith-bellows', 1.2, -2.97, 0.9],
    ['anvil', -0.92, -1.93, 1.15],
    ['gear-wheel', -4.83, -2.39, 1.36, 26],
    ['steam-engine', 4.85, -2, 1.41, -38],
    ['pressure-dial', 4.43, 0.4, 0.85],
    ['ore-cart', -4.86, 1, 1.1, 90],
    ['water-pump', 4.49, 2.8],
    ['trapdoor', -0.25, 3.65, 0.92],
  )
  for (let s of compass) {
    row('railing', s * 2.32, -4, 3, true)
    piece('storm-coil', s * 1.73, -1.12)
    piece('brazier-4', s * 4.41, -3.85)
    piece('barricade', s * 2.2, 2.38, 0.93, 90)
    fx('cinders', s * 3.3, -2.1, 1.23)
  }
  fx('mist-column', 4.91, -2.16, 0.78, { lift: 1.56 })
  actor('cog-bot', 1.48, -0.14, -58, 'Clockwork porter', 'npc')
  scatter(['crate', 'ore', 'barrel', 'rubble'], (x, z) => abs(x) > 4 && abs(z) > 2, 0.24, 0.69)
  start(0, 1)
}
function reef({ terrain, set, piece, light, fx, actor, scatter, start }) {
  terrain((c, x, z, d) => {
    const west = hypot(x + 4, z + 2),
      east = hypot(x - 3, z - 1)
    if (west < 2 || east < 1.8 || d > 5.8) {
      c.mat = 'seashells'
      pool(c, d > 6 ? 'deep-sea' : 'reef-water', 0.44, 75)
    } else c.mat = d < 2.17 ? 'sand' : d < 4.4 ? 'seashells' : 'coral-shelf'
  })
  light(0.64, 0.55, '#bde5ff', 25, 0.2)
  set(
    ['flooded-ruin', 0.52, -3.8, 1.4, 14],
    ['pearl-clam', -0.34, -1.63, 1.22, 8, { role: 'important', name: 'Moon pearl' }],
    ['sea-star', -1.25, -1.1, 0.63],
    ['fan-coral', 1.55, -2.74, 1.09],
    ['barrel-sponge', -2, 2.2],
    ['coral-branch', -2.8, 2.86, 1.14],
    ['sea-anemone', 2.15, 2.66, 0.79],
    ['moon-flower', -1.91, -1.46],
    ['moon-flower-1', 1.44, -1.35],
  )
  for (let s of compass) {
    piece('jellyfish', s * 3.24, -0.8 + s * 0.91, 0.84, 22, { role: 'npc', lift: 0.24 })
    fx('bubbles', s * 3.01, s * 1.42, 0.99)
  }
  actor('seahorse', -3.91, -2, 70, 'Little surfer', 'npc')
  actor('octopus', 3, 0.99, -37, 'Eight bells')
  scatter(['coral-branch', 'fan-coral', 'kelp', 'sea-anemone'], (x, z) => hypot(x, z) > 5, 0.37, 0.75, true)
  scatter(['sea-star', 'shell', 'barrel-sponge', 'rock-1'], (x, z) => hypot(x, z) > 2.7, 0.45, 0.5)
  start(0, 1)
}
function sky({ terrain, piece, set, row, fx, light, actor, scatter, start }) {
  terrain((c, x, z) => {
    if ((x < 1.6 && x > -5.75 && abs(z) < 5.5) || (abs(z) < 0.94 && x < 4.4)) {
      raised(c, 0, x < -3 ? 'rough-cobbles' : 'planks', 'metal')
      c.base = -0.65
    } else {
      c.mat = 'starfield'
      c.base = -2.36
      pool(c, 'ghost-river', 0.24, 81, -1.87, 0.29)
    }
  })
  light(0.79, 0.88, '#ffd1a9', 27, 0.28, 'wind')
  set(
    ['airship', 4.47, -2.35, 1.42, -27, { y: 0.45 }],
    ['airship-1', -3.45, -8, 0.85, 126, { y: 0.15 }],
    ['sky-dock', -2.9, -2.23, 1.09],
    ['cargo-crane', -2.79, -2.22, 1.03, 27, { lift: 0.42 }],
    ['mooring-post', 0.86, -2.22],
    ['mooring-post', 0.86, 2],
    ['signal-mast', -4.27, 2.03, 1.25],
    ['ship-wheel', -1.93, 1.58, 0.81, 15],
    ['barrel', -1.51, -1.54, 0.82],
    ['crate', -2.08, -0.58, 0.78],
    ['cask', -2.92, -0.67, 0.73],
    ['telescope', -1.52, -3.65, 0.89, 75],
  )
  row('rope-rail', -5.42, -4, 9, true)
  row('rope-rail', -4.42, -5, 6)
  piece('flying-lantern', 2.93, -4.3, 0.87, 0, { y: 1 })
  fx('aurora', 1.4, -5.97, 1.53, { y: 0.04 })
  fx('mist', 2, 2, 1.49, { y: -1, radius: 2.5 })
  actor('pirate', 1.85, 0, -66, 'Airship pilot', 'npc', { weapon: 'rapier' })
  scatter(['flying-lantern-3', 'spire'], (x, z) => abs(x) > 5 && z < 0, 0.071, 0.76, true)
  start(0, 0)
}
function observatory({ terrain, piece, set, ring, fx, light, actor, scatter, start }) {
  terrain((c, x, z, d) => {
    c.mat =
      d < 1.5
        ? 'starfield'
        : d < 2.7
          ? 'arcane-inlay'
          : d < 3.71
            ? 'carved-marble'
            : d < 4.86
              ? 'mosaic'
              : d < 6
                ? 'slate'
                : 'starfield'
    if (d > 5.8) c.y = -0.48
    if (z < -2.56 && abs(x) < 1.63) raised(c, 0.47, 'parquet')
  })
  light(0.48, 0.41, '#9289f6', 43, 0.2)
  set(
    ['telescope', 0, -3.67, 1.63, 23],
    ['steps', 0, -2.12, 0.54],
    ['astrolabe', -2.5, -1.53, 1.24, 17],
    ['lectern', 2.48, -1.56, 1, -42],
    ['desk', 3.52, 0.5, 0.82, -76],
    ['sundial', -2.69, 0.48, 0.84],
    ['star-chandelier', 0, -0.66, 0.8, 0, { lift: 2.4 }],
  )
  ring('pillar', 0, 0, 5.3, 12, 0.81, 15)
  ring('globe-3', 0, 0, 3.89, 4, 0.82, 45)
  fx('aurora', 0.32, -5.44, 1.78)
  fx('portal-stars', -2.59, -1.55, 0.64)
  actor('apprentice', 1.39, -1, -36, 'Stargazer', 'npc', { weapon: 'wand' })
  scatter(['crystal-2', 'crystal-6', 'rock-5'], (x, z) => hypot(x, z) > 6.8, 0.18, 0.75)
  start(0, 1)
}
function concert({ terrain, set, piece, row, actor, fx, light, start, scatter }) {
  terrain((c, x, z) => {
    if (z < -1.42 && abs(x) < 4.34) raised(c, 0.58, 'parquet', 'wood')
    else c.mat = abs(x) < 0.92 ? 'velvet' : abs(x) < 5 ? 'parquet' : 'rough-cobbles'
  })
  light(0.52, 0.33, '#ffc886', 34, 0.18)
  set(
    ['theatre-stage', 0, -4.73, 1.72, 0],
    ['piano', -2.73, -2.45, 1.06, 24, { open: true, angle: 43 }],
    ['harp', 1.58, -2.7, 1.14, -12],
    ['drum', 2.99, -2.12],
    ['music-stand', -0.79, -2.02, 0.89, 12],
    ['lute', 1.04, -2.05, 0.71],
    ['steps', 0, -1, 0.64],
    ['door', 4.36, -4.73, 1, 90],
  )
  for (let s of compass) {
    piece('scenery-flat', 3.34 * s, -4.72, 1.12)
    piece('brazier-stand', 4.06 * s, -1.13, 1.05)
    for (let z of [0.36, 1.82, 3.29]) for (let x of [1.67, 2.79, 3.91]) piece('velvet-seat', x * s, z, 0.92, 180)
    piece('flying-lantern', 4.87 * s, 0.52, 0.82, 0, { lift: 1.04 })
    row('hedge', 5.46 * s, -3.5, 8, true)
  }
  actor('bard', 0, -2.58, 5, 'Soloist', 'npc', { pose: 'wave', weapon: 'none' })
  fx('sunbeam', 0.15, -2.53, 1.18, { color: '#ffe6a1' })
  scatter(['wisteria', 'rose-arch', 'bush'], (x, z) => abs(x) > 5.88, 0.25, 0.86)
  start(0, 1)
}
function hives({ terrain, piece, set, row, fx, actor, scatter, start }) {
  terrain((c, x, z, d) => {
    c.mat =
      abs(x) < 0.87 || abs(z) < 0.9 || (d > 2.6 && d < 3.8) ? 'honeycomb' : d > 5.55 ? 'orchard-grass' : 'meadow'
  })
  for (let side of compass) {
    for (let i = 0; i < 3; i++) {
      piece('beehive', (1.76 + i * 1.51) * side, -2.84, 1, 15 * side)
      piece('fruit-tree', (1.57 + i * 2.17) * side, -5.02, 1.13)
    }
    row('fence', side * 5.31, -1.5, 5, true)
    piece('flower-1', side * 1.79, -1.52, 0.77)
  }
  set(
    ['hedge-arch', 0, -4.66, 1.21],
    ['well', -2.63, 1.64, 0.85],
    ['sundial', 2.84, 1.34],
    ['cart', -4, 2.41, 0.88, 30],
    ['basket', -3.31, 2.94, 0.8],
    ['bread-counter', 4, 2.64, 0.9, -40],
  )
  fx('fireflies', -2.48, -2.46)
  fx('petals', 2.38, -3.41)
  actor('moth', 1.6, -0.64, -49, 'Honey moth', 'npc', { lift: 0.62 })
  scatter(flowers, (x, z, c) => c.mat === 'meadow', 0.75, 0.71)
  scatter(['fruit-tree', 'hedge', 'bush'], (x, z) => square(x, z) > 6, 0.41, 0.94)
  start(0, 1)
}
function fen({ terrain, set, piece, actor, fx, light, scatter, start }) {
  terrain((c, x, z) => {
    if (
      abs(x - (z < -2 ? 2 : z > 2 ? -2 : 0)) < 0.93 ||
      (abs(z + 2) < 0.65 && x >= 0 && x <= 2) ||
      (abs(z - 2) < 0.65 && x <= 0 && x >= -2)
    ) {
      raised(c, 0, 'planks', 'wood')
      c.base = -0.36
    } else if (abs(x) > 4.7 || hypot(x + 3, z + 2) < 1.63 || hypot(x - 3, z - 3) < 1.96) c.mat = 'reeds-bed'
    else {
      c.mat = 'peat'
      pool(c, 'bog-water', 0.15, -32, -0.23)
    }
  })
  light(0.49, 0.34, '#c3ebbe', 28, 0.37)
  set(
    ['willow', -3.37, -2.08, 1.4],
    ['mushroom', -2.54, -1, 0.84],
    ['totem', 3.29, 2.36, 1.27],
    ['lily-pad', 2, 0.35],
    ['lily-pad', -1.61, -0.2, 0.82],
    ['lotus', -1.74, 1.18, 0.8],
    ['boat', -3.97, 1.37, 0.83, 23],
    ['glow-cap', -2.28, -2.36, 0.9],
    ['glow-cap', 2.59, 2.56],
    ['lantern', 1.7, -2.56, 0.8],
  )
  for (let s of compass) {
    piece('mooring-post', s * 0.73, s * 1.32, 0.68)
    fx('fireflies', s * 2.64, s * 2.46, 1.29)
  }
  actor('frog', 1.44, 0.65, -48, 'Bog frog', 'npc')
  actor('swamp-horror', -3.6, 3.27, 52, 'Mire swimmer')
  scatter(['willow', 'reed', 'bush', 'stump', 'mushroom'], (x, z) => abs(x) > 4.61, 0.51, 0.95)
  scatter(['reed', 'lily-pad', 'lotus'], (x, z) => abs(x) > 1.25, 0.29, 0.63, true)
  start(0, 0)
}
function crypt({ terrain, set, piece, ring, light, fx, actor, scatter, start }) {
  terrain((c, x, z, d) => {
    raised(c, min(1.5, max(0, q((d - 2.34) * 0.5))), d < 2 ? 'bone-floor' : d < 4 ? 'slate' : 'stone-4', 'brick')
    if (abs(x) < 0.95) c.mat = c.faces.top = 'rough-cobbles'
  })
  light(0.29, 0.26, '#96bdd5', 23, 0.29)
  ring('pillar', 0, 0, 4.72, 8, 0.86, 22.5)
  ring('candle-1', 0, 0, 2, 4, 0.93, 45)
  set(
    ['well', 0, -1.14, 1.29, 0, { role: 'important', name: 'Echo well' }],
    ['sarcophagus', -2.93, -1.72, 1.14, 18],
    ['sarcophagus-1', 2.93, -1.72, 1.14, -18],
    ['grave', 3.44, 0.36],
    ['grave', -3.44, 0.36],
    ['door', 0, -5.6],
    ['arch', 0, -5.7, 1.5],
    ['rubble', 1.88, 0.16, 0.71],
  )
  piece('soul-crystal', 0, -1.13, 0.65, 0, { lift: 1.21 })
  fx('ghost-wisps', 0, -1, 1.16, { lift: 0.76 })
  fx('swarming-bats', -2.49, -3.92, 0.91, { lift: 0.83 })
  actor('wraith', 0, -3.3, 8, 'Choir of one')
  scatter(['rubble', 'tomb', 'grave'], (x, z) => square(x, z) > 5.7, 0.31, 0.79)
  start(0, 1)
}
function bazaar({ terrain, piece, set, row, actor, light, scatter, start }) {
  terrain((c, x, z, d) => {
    if (d < 1.51) {
      pool(c, 'clear-stream')
      c.mat = 'mosaic'
    } else c.mat = d < 2.34 ? 'carved-marble' : square(x, z) < 5 ? 'rough-cobbles' : 'sand'
  })
  light(0.69, 1.05, '#ffb972', 21, 0.2)
  for (let s of compass) {
    piece('canopy-' + (s > 0 ? 4 : 1), s * 3.35, -1.86, 1.32)
    piece('stall-' + (s > 0 ? 1 : 5), s * 3.26, 1.96, 0.99, -s * 47)
    piece('palm', s * 1.86, -3.5, 1.19)
    piece('sack', s * 2.86, -1.66, 0.91)
    piece('basket', s * 3.86, -1.65, 0.88)
    piece('lantern', s * 2, 1.54)
    row('brick-wall', s * 5.7, -5, 10, true)
  }
  set(
    ['fountain', 0, 0, 0.68],
    ['shrine-gate-2', 0, -5.14, 1.4],
    ['wagon', -3.63, 4.25, 1.16, 38],
    ['bread-counter', 4.07, -4.42, 1.12],
    ['armadillo', -2, -0.33, 0.72, 83, { role: 'npc', name: 'Spice thief' }],
  )
  row('brick-wall', -5, -5, 4)
  row('brick-wall', 2, -5, 4)
  actor('bard', 1.69, 2.35, -60, 'Spice trader', 'npc')
  scatter(['cactus', 'palm', 'cairn', 'rock'], (x, z) => square(x, z) > 6, 0.24, 0.69)
  start(0, 2.25)
}
function crossing({ terrain, smooth, set, piece, light, fx, actor, scatter, start }) {
  terrain((c, x, z) => {
    if (abs(x) < 1.34 && abs(z) > 0.9) {
      pool(c, 'glacial-river', 1.25, 0, -0.28)
      c.mat = 'glacier'
    } else if (abs(x) < 2.3) c.mat = 'glacier'
    else {
      smooth(c, (X, Z) => max(0, min(2.25, (abs(X) - 3.51) * 0.68)) * (0.84 + 0.31 * sin(Z * 0.58)))
      c.mat = c.y > 1 ? 'snow' : 'tundra'
    }
  })
  light(0.92, 0.96, '#bceaff', 31, 0.21, 'snow')
  set(
    ['beacon', -2.48, -1.74, 0.83],
    ['beacon', 2.48, 1.74, 0.83],
    ['boulder', 2.58, -1.34, 0.9],
    ['tent-3', -3.49, 2.04, 1, -28],
    ['sack', -2.76, 1.09, 0.82],
    ['sign', -1.94, -0.76, 0.92],
  )
  for (let x of [-1.2, 0, 1.2]) piece('crystal-3', x, 1, 0.57, 28, { y: -0.15 })
  fx('blizzard', 3.8, -2.95, 1.53)
  fx('spray', 0, -1.2, 0.72)
  actor('penguin', 1.67, -0.5, -45, 'Floater', 'npc')
  actor('penguin', 2, -1.35, -32, 'Ice diver', 'npc', { scale: 0.69 })
  scatter(frost, (x, z) => abs(x) > 4, 0.46, 0.97)
  start(0, 0)
}
function mines({ terrain, set, piece, row, actor, light, fx, scatter, start }) {
  terrain((c, x, z) => {
    if (abs(x) < 1.23 || (abs(z + 1.1) < 0.96 && x < 0.7)) c.mat = 'gravel'
    else if (abs(x) > 3.61 || abs(z) > 5.9) raised(c, min(2, max(0.25, q((abs(x) - 3) * 0.68))), 'scree', 'ore-veins')
    else c.mat = 'shale'
  })
  light(0.37, 0.33, '#ffc886', 24, 0.24)
  for (let z = -7; z <= 7; z++) piece('mine-rail', 0, z)
  for (let x = -5; x <= -1; x++) piece('mine-rail', x, -1, 1, 90)
  for (let z of [-4.95, 3.97]) piece('mine-arch', 0, z, 1.47)
  set(
    ['minecart', 0, -2.89, 1.04, 0, { lift: 0.05 }],
    ['minecart', -2.43, -1, 1, 90, { lift: 0.05 }],
    ['ore-cart', 1.98, 1.11, 1, -14],
    ['ore', 2.95, 0.62, 0.88],
    ['ore', 3.09, 1.38, 0.79],
    ['sack', -2.38, 1.69],
    ['crate', -2.61, 2.62],
    ['lantern', -1.28, 0.6],
    ['torch', 2.88, -2.17],
    ['glow-cap', -3.11, -3.14],
  )
  fx('swarming-bats', 0.24, -5.28, 0.92, { lift: 1.29 })
  actor('dwarf', 1.7, -1.4, -28, 'Prospector', 'npc', { weapon: 'hammer' })
  scatter(['stalagmite', 'ore', 'rock', 'geode'], (x, z) => abs(x) > 3, 0.58, 1.02)
  start(1, 0)
}
function graveyard({ terrain, piece, row, set, actor, light, fx, scatter, start }) {
  terrain((c, x, z) => {
    if (z < -3.54 && abs(x) < 2.14) raised(c, 0.53, 'carved-marble', 'stone')
    else if (abs(x) < 0.78 || abs(z + 0.83) < 0.64) c.mat = 'rough-cobbles'
    else c.mat = hypot(x, z) < 5.64 ? 'leaf-litter' : 'moss-4'
  })
  light(0.35, 0.37, '#859dfc', 27, 0.34)
  for (let s of compass) {
    row('railing', s * 5.58, -5, 10, true)
    row('stone-wall', s < 0 ? -5 : 1, -5, 5)
    for (let z of [-2.52, 0.42, 2.57])
      for (let x of [1.9, 3.67]) piece(z < 0 ? 'tomb' : 'grave', s * x, z, 0.81, s * x * 2)
    piece('willow', s * 4.49, -3.9, 1.12)
    piece('soul-crystal', s * 1.36, -2.97, 0.98)
    fx('ghost-wisps', s * 2.69, 0.25, 0.82)
  }
  set(
    ['barred-door', 0, -5],
    ['arch', 0, -5.2, 1.73],
    ['steps', 0, -3.22, 0.53],
    ['rubble', -1.12, -1.33, 0.72],
    ['flying-lantern-3', 0.84, 0.59, 0.77],
  )
  actor('ghost', 2.72, -1.76, 0, 'The caretaker', 'npc', { lift: 0.26 })
  scatter(['stump', 'rock', 'bush', 'fern'], (x, z) => abs(x) > 1, 0.44, 0.58)
  scatter(['willow', 'cedar', 'pine'], (x, z) => abs(x) > 5.83, 0.46, 0.94)
  start(0, 1)
}
function alchemy({ terrain, set, piece, row, fx, actor, scatter, start }) {
  terrain((c, x, z) => {
    if (square(x, z) > 4.65) c.mat = 'clover'
    else if (x > 2) c.mat = 'grate-floor'
    else if (abs(x) < 1.55 && abs(z) < 1.74) c.mat = 'mosaic'
    else c.mat = 'tiles-3'
  })
  row('timber-wall', -4, -4.66, 9, false, 'door')
  // Partial glass canopy, leaving the workbench accessible.
  for (let i = 0; i < 8; i++) piece('glass-roof', -3.5 + i, -3.8, 1, 0, { lift: 1.5 })
  set(
    ['greenhouse', 3.58, -1.96, 1.39, -21],
    ['herb-rack', -3.66, -2.58, 1, 56],
    ['alchemy-desk', -1.63, -2.86, 1.17, 21],
    ['alembic', 0.62, -2.57, 1.14],
    ['potion-stand', 2.03, -2.86, 0.9],
    ['cauldron', -1.7, -0.62, 1.11],
    ['specimen-case', -3.7, 1.61, 1.09, 73],
    ['crystal-press', 1.83, 0.63, 1.08],
    ['mortar', 1.75, 1.75, 0.68],
    ['planter', 3.42, 0.65],
    ['bottled-venom', -1.67, 1.39, 0.71],
    ['sconce', -0.84, -4.07],
    ['glow-cap', -2.93, 0.67],
    ['sundial', 3.44, 2.51, 0.8],
  )
  fx('spores', -1.57, -0.69, 0.85, { lift: 0.79 })
  fx('sunbeam', 2.67, -0.85, 0.89)
  actor('mage', -2.8, -1.69, 37, 'Herbalist', 'npc', { weapon: 'wand' })
  scatter(['herb-rack', 'bamboo', 'fruit-tree', 'bush', 'hedge'], (x, z) => abs(x) > 5.11, 0.35, 0.93)
  scatter(flowers, (x, z) => square(x, z) > 5, 0.39, 0.61)
  start(0, 1)
}
function library({ terrain, piece, set, row, light, actor, fx, scatter, start }) {
  terrain((c, x, z, d) => {
    if (d < 2.75 || abs(x) < 1 || abs(z) < 0.83) {
      raised(c, 0, d < 2.75 ? 'mosaic' : 'planks', 'brick')
    } else if (square(x, z) < 5.62) {
      pool(c, 'moon-pool', 0.15, 50, -0.21)
      c.mat = 'tiles'
    } else c.mat = 'parquet'
  })
  light(0.47, 0.45, '#89bbff', 34, 0.17)
  for (let s of compass) {
    for (let k = 0; k < 6; k++) piece('bookshelf', 5.98 * s, k * 1.78 - 4.46, 1.14, -s * 90)
    for (let z of [-3.08, 3.08]) {
      piece('pillar', 3.86 * s, z, 1.12)
      piece('lily-pad', 2.81 * s, z - 0.45, 0.81)
    }
    piece('globe-3', 1.71 * s, -1, 0.9)
    piece('bench', s * 1.86, 0.86, 0.8, -s * 90)
    piece('stained-glass', s * 1.32, -5.9, 0.97)
  }
  row('bookshelf', -3.93, -6.43, 6, false, 'secret-bookcase', 1.55)
  set(
    ['lectern', 0, -1.54, 1.12, 0, { role: 'important', name: 'The last dry book' }],
    ['boat', -2.87, -2, 0.85, 46],
    ['candle-3', -1.23, -0.54, 0.74],
    ['vault', 3.93, -1.52, 0.82, 35],
  )
  fx('bubbles', 2.56, -2, 0.74)
  fx('ghost-wisps', -3.63, 1.8, 0.87)
  actor('water-sprite', -1.2, 0.5, 69, 'Page keeper', 'npc', { lift: 0.18 })
  scatter(['rubble', 'stool', 'cask'], (x, z) => square(x, z) > 6.73, 0.21, 0.61)
  start(0, 1)
}
function springs({ terrain, set, piece, light, fx, actor, scatter, start }) {
  terrain((c, x, z) => {
    const h = z < -3.5 ? 1 : z < -1.44 ? 0.5 : 0
    if (abs(x) < 1.04) {
      raised(c, h, 'rough-cobbles', 'limestone')
      return
    }
    if (hypot(x - 3, z + 3.23) < 2.67 || hypot(x + 3.36, z + 0.17) < 2.39 || hypot(x - 3.66, z - 2.88) < 1.94) {
      pool(c, x < 0 ? 'reef-water' : z > 1 ? 'clear-stream' : 'sulphur', 0.11, 25, h - 0.17)
      c.mat = 'limestone'
    } else raised(c, h, abs(x) > 5.67 ? 'moorland' : 'striated-stone', 'limestone')
  })
  light(0.77, 0.86, '#ffcaa9', 28, 0.28)
  set(
    ['bamboo', -5.75, -1.37, 1.25],
    ['bamboo', -4.83, -3.21, 1.14],
    ['blossom-tree', -2.06, -3.65, 1.28],
    ['prayer-stones', -1.53, -0.59, 0.84],
    ['cairn', 1.57, 0.71, 0.91],
    ['bench', -2.97, 2.94, 0.95, 152],
    ['lantern', -0.85, -1.46, 0.88],
    ['lantern', 0.89, -3.31, 0.78],
    ['basket', -1.82, 3.43, 0.67],
  )
  piece('shrine-gate', 0, -5, 1.19)
  fx('geyser', 2.94, -3.52, 1.26)
  fx('mist-column', -3.14, -0.33, 1)
  fx('mist-column', 3.52, 2.83, 0.69)
  actor('crane-bird', -3.6, 1.6, 47, 'Marsh visitor', 'npc')
  scatter(['boulder', 'rock-3', 'fern', 'bamboo'], (x, z) => abs(x) > 4.92, 0.51, 0.83)
  start(0, 1)
}
function vineyard({ terrain, set, piece, row, actor, scatter, start, light }) {
  terrain((c, x, z) => {
    const terrace = min(1.25, max(0, q((-z - 1) * 0.28)))
    raised(
      c,
      terrace,
      abs(x) < 1.18 || abs(z) < 0.88 ? 'gravel' : abs(x) > 5.75 ? 'orchard-grass' : 'dirt',
      'limestone',
    )
  })
  light(0.76, 1.04, '#ffc991', 25, 0.13)
  for (let s of compass) {
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 2; j++) {
        piece('vineyard', s * (1.87 + i * 1.63), 1.48 + j * 2.14, 0.96, 90)
        if (j === 0) piece('vineyard', s * (1.87 + i * 1.63), -1.69, 0.96, 90)
      }
    row('fence', s * 5.93, -3.4, 8, true)
  }
  set(
    ['cottage', -3.16, -4.9, 1.38, 22],
    ['flour-mill', 3.85, -4.78, 1.15, -17],
    ['cask', -1.57, -3.96, 0.88],
    ['cask', -2.74, -3.45, 0.92],
    ['wagon', 1.42, -3.34, 0.89, 52],
    ['sign', 0.95, -0.73, 0.81],
    ['basket', -1.26, 0.11, 0.84],
    ['cheese-wheel', 2.54, -0.45, 0.74],
    ['sack', -1.6, -2.96, 0.83],
  )
  actor('ram', -2.09, -0.24, 47, 'Grape thief', 'npc')
  scatter(['fruit-tree', 'oak', 'cedar', 'bush'], (x, z) => abs(x) > 6, 0.42, 0.89)
  scatter(flowers, (x, z) => abs(x) > 1.7 && abs(z) > 4.65, 0.36, 0.65)
  start(0, 1)
}
function dragon({ terrain, ring, set, piece, light, fx, actor, scatter, start }) {
  terrain((c, x, z, d) => {
    if (d > 3.1 && d < 5.17 && min(abs(x), abs(z)) > 0.84) {
      c.mat = 'basalt'
      pool(c, z < 0 ? 'gold-magma' : 'black-lava', 0.35, 90, -0.33)
    } else if (d > 5.18) raised(c, min(1.12, q((d - 5.18) * 0.35)), 'basalt', 'ash')
    else c.mat = d < 2.75 ? 'dragon-scales' : 'ash-4'
  })
  light(0.59, 0.62, '#ff8c56', 31, 0.22)
  ring('spire', 0, 0, 5.7, 8, 1.09, 22.5)
  ring('brazier-4', 0, 0, 2.62, 4, 0.8, 45)
  set(
    ['vault', -1.47, -2, 0.86, 41],
    ['chest', 1.28, -2.23, 0.95, -18],
    ['ore', 0.22, -2.46, 0.87],
    ['geode', -2.26, -0.81, 0.73],
    ['brass-idol', 2.3, -0.76, 0.77],
  )
  piece('arch', 0, -5.81, 1.74)
  fx('cinders', 2.85, -2.54, 1.33)
  fx('ashfall', -2, -2.5, 1.54)
  actor('ember-dragon', 0, -0.74, 12, 'The keeper', 'monster', { scale: 1.45 })
  scatter(['boulder', 'rock', 'rubble', 'ore'], (x, z) => hypot(x, z) > 5.74, 0.45, 0.83)
  start(0, 2.1, 'knight', 'Bryn', 174)
}
function tourney({ terrain, row, set, piece, actor, scatter, start, light }) {
  terrain((c, x, z) => {
    if (abs(x) < 2.5 && abs(z) < 5.74) c.mat = abs(x) < 0.63 ? 'straw' : 'dirt'
    else if (abs(x) < 4 && abs(z) < 5.86) c.mat = 'clover'
    else c.mat = 'meadow'
  })
  light(0.88, 1.07, '#ffefc2', 41, 0.11)
  for (let s of compass) {
    row('fence', 2.69 * s, -4, 9, true)
    for (let z of [-4.5, -1.5, 1.5, 4.5])
      piece('banner', s * 3.3, z, 0.89, -s * 40, { accent: s > 0 ? '#3e59ac' : '#9e2f48' })
    piece('rose-arch', 1.37 * s, -5, 0.96)
    piece('target', 4.73 * s, 3.26, 1, -s * 47)
    piece('canopy', 4.78 * s, -1.86, 1.23, -s * 90, { color: s > 0 ? '#456bb3' : '#bb3957' })
    piece('velvet-seat', 4.69 * s, -1.85, 0.97, -s * 90)
  }
  row('fence', 0, -3, 7, true)
  set(
    ['horse', 1.35, -2.45, 1.17],
    ['horse', -1.26, 3.28, 1.17, 177],
    ['training-dummy', -4.49, 0.47, 0.95, 54],
    ['pavise', 4.51, 0.46, 0.95, -68],
    ['banquet-table', 4.21, -4.76, 1, -20],
    ['scenery-flat', -4.1, -4.71, 0.83, 19],
  )
  actor('village-guard', 1.47, -0.8, -42, 'Blue champion', 'npc', {
    pose: 'guard',
    weapon: 'spear',
    armour: 'plume-coat',
  })
  scatter(['oak', 'hedge', 'flower-1', 'birch'], (x, z) => square(x, z) > 6, 0.38, 0.9)
  start(-1.4, 1, 'knight', 'Bryn', 154)
}
