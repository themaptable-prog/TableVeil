// Versioned terrain recipes and sparse 32-square regions. The host owns this
// metadata. Only the already-filtered, materialised arrays are sent to guests.
import { patch, keepFacing, same, uid, copy } from './world.js'

export const regionSide = 32
const { max, min, floor, round, sin, cos, abs, hypot, imul } = Math
const sizeOptions = [250, 500, 1000]
const clamp = (x, a, b) => max(a, min(x, b))
const bound = (a, x) => clamp(round(x), -a.size / 2, a.size / 2 - 1)
const inside = (a, x, z) => x >= -a.size / 2 && x < a.size / 2 && z >= -a.size / 2 && z < a.size / 2
const address = (a, x, z) => (z + a.size / 2) * a.size + x + a.size / 2
const columns = (a) => Math.ceil(a.size / regionSide)
const col = (a, v) => floor((bound(a, v) + a.size / 2) / regionSide)
const chunk = (a, x, z) => col(a, x) + columns(a) * col(a, z)
const fieldKinds = ['cells', 'items']
const homeID = (a, bucket, x, z) => (bucket === 'cells' ? 'ac' : 'ai') + address(a, x, z)
function source(a, bucket, id) {
  const code = bucket === 'cells' ? 'ac' : 'ai'
  if (!id.startsWith(code)) return null
  const index = +id.slice(2)
  if (!Number.isInteger(index) || index < 0 || index >= a.size * a.size || id !== code + index) return null
  const x = (index % a.size) - a.size / 2,
    z = floor(index / a.size) - a.size / 2
  return { x, z, key: chunk(a, x, z) }
}
const hash = (x, z, seed) => {
  let v = imul(x, 0x45d9f3b) ^ imul(z, 0x27d4eb2d) ^ seed
  v = imul(v ^ (v >>> 16), 0x7feb352d)
  v = imul(v ^ (v >>> 15), 0x846ca68b)
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296
}
const woodland = ['oak', 'birch', 'oak-6', 'pine', 'cedar', 'stump', 'fern', 'mushroom', 'bush']
const upland = ['pine', 'pine', 'spruce', 'rock', 'rock-3', 'cairn', 'bush']
const lowland = ['flower', 'flower-5', 'fern', 'bush', 'rock', 'flower-7', 'stump']
const banks = ['fern', 'willow', 'bush', 'reed', 'reed', 'rock', 'flower']
const peaks = ['rock', 'rock-3', 'cairn', 'rock', 'spruce']
const lightForest = ['birch', 'oak', 'oak-6', 'flower', 'bush']
const waterPlants = ['reed', 'reed', 'rock', 'fern']
const settlement = [
  [0, 0, 'knight', 43, 1, { role: 'pc', name: 'Bryn', sight: 'normal' }],
  [-1, 1, 'ranger', 71, 1, { role: 'pc', name: 'Ash', sight: 'low' }],
  [2, -2, 'well', -8],
  [-5, -5, 'cottage', 31, 1.2],
  [-4, -1, 'sign', 54, 0.74],
  [4, -5, 'house', -9, 1.23],
  [-5, 3, 'stall', 66, 1],
  [-4, 5, 'barrel', 12, 0.6],
  [4, 3, 'cart', -47, 1],
  [-3, 2, 'streetlight', 55, 0.85],
  [3, 1, 'lamp', 13, 0.82],
  [-2, -2, 'flower', 53, 0.73],
  [-6, -2, 'oak', 14, 1.05],
  [6, 0, 'birch', 36, 0.95],
  [2, 6, 'horse', 66, 1, { role: 'npc', name: 'Sorrel' }],
  [-6, 6, 'bush', 14, 0.76],
  [7, -3, 'fern', 8, 0.65],
]
const presets = new Map(settlement.map((row) => [row[0] * 65536 + row[1], row]))
const isActor = (i) => i?.role === 'pc' || i?.role === 'npc' || i?.role === 'monster'
const townActors = settlement.filter((row) => isActor(row[5]))
const generatedMaterials = [
  'grass',
  'rough-cobbles',
  'meadow',
  'grass-6',
  'water',
  'sand',
  'gravel',
  'dirt',
  'moss',
  'pine-floor',
  'moorland',
  'tundra',
  'scree',
  'granite',
  'snow',
  'clay',
  'orchard-grass',
]
export function atlasDependencies(a) {
  if (a.blank) return ['grass']
  return [
    ...new Set([
      ...generatedMaterials,
      ...woodland,
      ...upland,
      ...lowland,
      ...banks,
      ...peaks,
      ...lightForest,
      ...waterPlants,
      ...settlement.map((row) => row[2]),
    ]),
  ]
}
function biome(x, z, y, bank, grove, wave, road) {
  if (road) return 'dirt'
  if (bank < 1.3) return 'gravel'
  if (y > 10) return 'snow'
  if (y > 8) return 'granite'
  if (y > 6) return 'scree'
  if (y > 4.5) return 'tundra'
  if (bank < 2.5) return 'moss'
  if (grove > 0.82) return 'pine-floor'
  if (grove > 0.39) return 'moss'
  if (grove < -0.62) return 'meadow'
  if (wave > 1.3) return 'moorland'
  if (wave < -0.8) return 'grass-6'
  if (x > 75 && z > 45 && grove < -0.2) return 'clay'
  return 'grass'
}
function scenery(g) {
  if (g.liquid) return waterPlants
  if (g.bank < 2.5) return banks
  if (g.y > 8) return peaks
  if (g.y > 4.5) return upland
  if (g.grove > 0.49) return woodland
  if (g.grove > 0.22) return lightForest
  return lowland
}
const midstream = (z) => 15 + 12 * sin(z * 0.039) + 24 * sin(z * 0.016) + 7 * sin(z * 0.079)
const crossroad = (x) => 4 * sin(x * 0.09) * min(1, abs(x) * 0.075) + 6 * sin(x * 0.023)
// Keep the river and roads continuous at region boundaries. Source coordinates
// drive every contour, including samples used on the distant overview.
function geography(a, x, z, sample = false) {
  if (a.blank) return { mat: 'grass', y: 0 }
  const plaza = x * x + z * z
  if (plaza <= 64)
    return { mat: plaza <= 10 ? 'rough-cobbles' : abs(x) <= 1 || abs(z) <= 1 ? 'dirt' : 'orchard-grass', y: 0 }
  const stream = midstream(z),
    side = x - stream
  const width = 2.1 + (0.5 + 0.5 * sin(z * 0.14)) * 1.45 + max(0, 12 - abs(z - 78) * 0.5)
  const d = abs(side) - width
  // Branch west from the main course. Rocky beds, deeper at mid-channel.
  const branch = 90 + 22 * sin(0.046 * x) + 7 * sin(x * 0.115)
  const creek = x < stream ? abs(z - branch) - 1.4 : Infinity
  const bank = min(d, creek)
  const together = abs(z - 3 - round(crossroad(x))) <= 1
  const ford = together && abs(x - stream) < 9
  if (bank <= 0 && !ford) {
    const direction =
      d < creek ? Math.atan2(midstream(z + 1) - stream, 1) : Math.atan2(1, cos(x * 0.046) + 0.8 * cos(x * 0.115))
    return {
      mat: 'sand',
      y: -0.5 - round(min(5, -bank * 0.57) * 4) / 4,
      liquid: 'water',
      level: -0.08,
      flow: round((direction * 180) / Math.PI),
      speed: width > 5 ? 0.17 : 0.68,
    }
  }
  const distance = hypot(x, z)
  const wave = sin(x * 0.08 + z * 0.023) + 0.65 * cos(z * 0.121 - x * 0.017) + sin((x + z) * 0.037) * 0.7
  const slope = abs(sin(x * 0.019 + sin(z * 0.03) * 0.71) - cos(z * 0.032 - x * 0.013) * 0.5)
  const ridges = 10 * max(0, 0.84 - slope) + 2.1 * sin(x * 0.037 - z * 0.05)
  const massif = max(
    0,
    16 - hypot(x + 63, z + 58) * 0.39,
    20 - hypot(x - 91, z + 79) * 0.42,
    11 - hypot(x + 52, z - 39) * 0.24,
  )
  const y =
    round(max(0, min((distance - 8) * 0.22, bank * 0.37, max(massif, 1.25 + wave * 1.5, ridges + wave * 1.4))) * 4) /
    4
  const road =
    abs(x - round(7 * sin(z * 0.038) + 3 * sin(z * 0.086))) <= 1 ||
    together ||
    abs(((x + 1545 + round(5 * sin(z * 0.054))) % 129) - 64) < 1.5 ||
    abs(((z + 1642 + round(8 * sin(x * 0.046))) % 137) - 68) < 1.5
  const grove = 0.49 * cos(x * 0.095 - z * 0.023) + 0.34 * sin(z * 0.128) + 0.66 * sin(z * 0.051 + x * 0.056)
  const mat = biome(x, z, y, bank, grove, wave, road)
  if (sample) return { mat, y }
  return { mat, y, bank, grove, road }
}
function cell(a, x, z, g = geography(a, x, z, true)) {
  const c = { id: homeID(a, 'cells', x, z), x, z, mat: a.aliases?.[g.mat] || g.mat, y: g.y, base: -16 }
  if (g.liquid)
    Object.assign(c, { liquid: a.aliases?.[g.liquid] || g.liquid, level: g.level, flow: g.flow, speed: g.speed })
  return c
}
function placed(a, c, asset, rot, scale = 1, extra = {}) {
  return {
    id: homeID(a, 'items', c.x, c.z),
    asset: a.aliases?.[asset] || asset,
    x: c.x,
    y: c.liquid ? c.level : c.y,
    z: c.z,
    scale,
    rot,
    role: 'object',
    ...extra,
  }
}
function regionBounds(a, key) {
  const left = (key % columns(a)) * regionSide,
    top = floor(key / columns(a)) * regionSide
  return {
    x: left - a.size / 2,
    z: top - a.size / 2,
    width: min(regionSide, a.size - left),
    height: min(regionSide, a.size - top),
    left,
    top,
  }
}
const originalCache = new Map()
function original(a, key) {
  const tag = [a.version, a.seed, a.size, a.blank, key, a.aliases && JSON.stringify(a.aliases)].join('/')
  let region = originalCache.get(tag)
  if (region) {
    originalCache.delete(tag)
    originalCache.set(tag, region)
    return region
  }
  const { x: x0, z: z0, width, height, left, top } = regionBounds(a, key)
  const cells = [],
    items = [],
    candidates = []
  for (let z = z0; z < z0 + height; z++)
    for (let x = x0; x < x0 + width; x++) {
      const g = geography(a, x, z)
      const c = cell(a, x, z, g)
      cells.push(c)
      if (a.blank) continue
      const site = presets.get(x * 65536 + z)
      if (site) {
        items.push(placed(a, c, ...site.slice(2)))
        continue
      }
      const noise = hash(x, z, a.seed)
      const score =
        noise +
        (g.grove || 0) * 0.29 +
        (g.bank < 2.5 ? 0.18 : 0) -
        (g.road ? 3 : g.liquid ? 4 : x * x + z * z <= 64 ? 6 : 0)
      if (g.grove === undefined && !g.liquid) continue
      candidates.push({ c, score, pool: scenery(g) })
    }
  if (!a.blank) {
    // Distribute rounding by cumulative area, allowing four partial edge strips.
    // A 1,000 square side therefore yields exactly 520,000 distinct anchors.
    const start = top * a.size + left * height
    const quota = round((start + width * height) * 0.52) - round(start * 0.52)
    candidates.sort((u, v) => v.score - u.score)
    for (let k = 0; items.length < quota && k < candidates.length; k++) {
      const { c, pool } = candidates[k],
        v = hash(c.x, c.z, a.seed + 5)
      const asset = pool[floor(v * pool.length)]
      items.push(
        placed(
          a,
          c,
          asset,
          floor(360 * hash(c.x, c.z, a.seed + 9)),
          round(36 + 52 * hash(c.x, c.z, a.seed + 22)) / 100,
          { feature: 'wild' },
        ),
      )
    }
  }
  region = { cells, items }
  if (originalCache.size >= 40) originalCache.delete(originalCache.keys().next().value)
  originalCache.set(tag, region)
  return region
}
function generated(a, bucket, id) {
  const src = source(a, bucket, id)
  if (!src) return null
  if (bucket === 'cells') return cell(a, src.x, src.z)
  const r = original(a, src.key)
  if (!r.byID) r.byID = new Map(r.items.map((i) => [i.id, i]))
  return r.byID.get(id) || null
}
// Region overlays hold only edited rows. A null record suppresses a generated
// row, including when a prop has moved into a different region.
function appendRegion(a, key, out, accept) {
  const initial = original(a, key),
    delta = a.regions[key]
  for (const b of fieldKinds) {
    const overlay = delta?.[b]
    for (const q of initial[b]) {
      if (overlay && Object.hasOwn(overlay, q.id)) continue
      if (accept(q)) out[b].push({ ...q })
    }
    if (overlay) for (const q of Object.values(overlay)) if (q && accept(q)) out[b].push(copy(q))
  }
}
function box(a, x0, z0, x1, z1) {
  const x = bound(a, min(x0, x1)),
    z = bound(a, min(z0, z1)),
    right = bound(a, max(x0, x1)),
    bottom = bound(a, max(z0, z1))
  return { x, z, right, bottom }
}
function collect(w, boxes) {
  const a = w.atlas
  const out = { ...w, cells: [], items: [] }
  const regions = new Map()
  for (const b of boxes) {
    for (let j = col(a, b.z); j <= col(a, b.bottom); j++)
      for (let k = col(a, b.x); k <= col(a, b.right); k++) {
        const id = k + columns(a) * j
        if (!regions.has(id)) regions.set(id, [])
        regions.get(id).push(b)
      }
  }
  for (const [key, rects] of regions) {
    appendRegion(a, key, out, (q) => {
      const x = bound(a, q.x),
        z = bound(a, q.z)
      for (const b of rects) if (x >= b.x && x <= b.right && z >= b.z && z <= b.bottom) return true
      return false
    })
  }
  return out
}
export function atlasRect(w, x0, z0, x1, z1) {
  if (!w.atlas) return w
  const a = w.atlas
  if (
    min(x0, x1) >= a.size / 2 ||
    max(x0, x1) < -a.size / 2 ||
    min(z0, z1) >= a.size / 2 ||
    max(z0, z1) < -a.size / 2
  )
    return { ...w, cells: [], items: [] }
  return collect(w, [box(a, x0, z0, x1, z1)])
}
// Only the settlement recipe can supply default actors. Recreate those few
// rows directly, respecting the same removals and moves as appendRegion.
// Edited regions are immutable, so subsequent edits only scan the changed
// item overlays. This index stays off both the saved world and the wire.
const actorCache = new WeakMap()
const regionActors = new WeakMap()
function actorIndex(a) {
  const prior = actorCache.get(a.regions)
  if (prior && prior.aliases === a.aliases) return prior
  const actors = []
  if (!a.blank)
    for (const [x, z, ...args] of townActors) {
      const id = homeID(a, 'items', x, z)
      if (!Object.hasOwn(a.regions[chunk(a, x, z)]?.items || {}, id)) actors.push(placed(a, cell(a, x, z), ...args))
    }
  for (const r of Object.values(a.regions)) {
    let local = regionActors.get(r.items)
    if (!local) {
      local = Object.values(r.items).filter(isActor)
      regionActors.set(r.items, local)
    }
    for (const i of local) actors.push(i)
  }
  const players = actors.filter((i) => i.role === 'pc' && !i.private && !i.hidden)
  const index = { actors, players, aliases: a.aliases }
  actorCache.set(a.regions, index)
  return index
}

// Read-only rows for a DM's directory. A local draft replaces the original
// loaded items, including deletions. A co-DM has only the host's public
// summaries outside that device's current window.
export function atlasRoster(world, baseline = world) {
  const indexed = world.atlas ? actorIndex(world.atlas).actors : world.zone && world.roster
  if (!indexed?.length) return world.items.filter(isActor)
  if (world.atlas && world.items === baseline.items) return indexed.slice()
  const rows = world.items.filter(isActor)
  const ids = new Set(rows.map((i) => i.id))
  if (world.atlas) for (const i of baseline.items) if (isActor(i)) ids.add(i.id)
  for (const i of indexed) if (!ids.has(i.id)) rows.push(i)
  return rows
}
function activeBoxes(a) {
  const boxes = [box(a, a.x - 48, a.z - 48, a.x + 47, a.z + 47)]
  // Keep a contiguous sight neighbourhood around remote party members. A DM
  // travelling to a distant location does not displace a player's current view.
  for (const p of actorIndex(a).players) {
    const d = clamp(Math.ceil(p.sightRange || 40) + 1, 2, 48)
    const b = box(a, p.x - d, p.z - d, p.x + d, p.z + d)
    if (!boxes.some((q) => b.x >= q.x && b.z >= q.z && b.right <= q.right && b.bottom <= q.bottom)) boxes.push(b)
  }
  return boxes
}
export function atlasWindow(w, x, z) {
  if (!w.atlas) return w
  const a = { ...w.atlas, x: bound(w.atlas, x), z: bound(w.atlas, z) }
  return collect({ ...w, atlas: a }, activeBoxes(a))
}
export function createAtlas(size = 1000, blank = false, seed = 51499) {
  if (!sizeOptions.includes(size)) throw Error('Choose a 250, 500 or 1,000 square atlas.')
  const atlas = {
    size,
    blank: !!blank,
    seed: seed >>> 0,
    version: 1,
    x: 0,
    z: 0,
    regions: {},
    cells: size * size,
    items: blank ? 0 : round(size * size * 0.52),
  }
  const w = {
    id: uid(),
    rev: 1,
    name: blank ? 'Blank atlas' : 'The Verdant Reach',
    sunColor: '#ffedcf',
    unit: 5,
    weather: 'clear',
    ambient: 0.85,
    sun: 1,
    azimuth: 135,
    elevation: 42,
    fog: 0.023,
    atlas,
  }
  return atlasWindow(w, 0, 0)
}
const surfaceCache = new WeakMap()
export function sampleAtlas(w, x, z) {
  const a = w.atlas
  x = round(x)
  z = round(z)
  if (!a || !inside(a, x, z)) return null
  const region = a.regions[chunk(a, x, z)]
  if (!region) return cell(a, x, z)
  let columns = surfaceCache.get(region)
  if (!columns) {
    columns = new Map()
    for (const row of Object.values(region.cells)) {
      if (!row) continue
      const k = address(a, row.x, row.z)
      const prior = columns.get(k)
      if (
        !prior ||
        (row.openTop ? Infinity : (row.level ?? row.y)) > (prior.openTop ? Infinity : (prior.level ?? prior.y))
      )
        columns.set(k, row)
    }
    surfaceCache.set(region, columns)
  }
  const id = homeID(a, 'cells', x, z)
  const upper = columns.get(address(a, x, z))
  if (Object.hasOwn(region.cells, id)) return upper || null
  const lower = cell(a, x, z)
  return upper && (upper.openTop || (upper.level ?? upper.y) > (lower.level ?? lower.y)) ? upper : lower
}
export function atlasEditCopy(w) {
  if (!w.atlas) return copy(w)
  const { atlas, ...other } = w
  return { ...copy(other), atlas }
}

// Use normal field conflict checks even when the selected district is outside
// the host's camera. Undoing an operation rehydrates only its touched regions.
const locationIndex = new WeakMap()
function findRows(a) {
  if (locationIndex.has(a.regions)) return locationIndex.get(a.regions)
  const out = { cells: new Map(), items: new Map() }
  for (const r of Object.values(a.regions))
    for (const kind of fieldKinds) {
      for (const [id, row] of Object.entries(r[kind])) if (row) out[kind].set(id, row)
    }
  locationIndex.set(a.regions, out)
  return out
}
export function atlasStored(a, b, id) {
  const src = source(a, b, id)
  if (src) {
    const own = a.regions[src.key]?.[b]?.[id]
    if (own) return own
    if (own === undefined) {
      const row = generated(a, b, id)
      if (row) return row
    }
  }
  // A generated row deleted from its home may have moved to a remote
  // region. Its destination and all custom IDs share a lazily built index.
  return findRows(a)[b].get(id) || null
}
// Edited regions are immutable. The storage layer compares their revision
// stamps to avoid writing untouched blocks or copying previously visited areas.
function withChanges(a, ops) {
  const regions = { ...a.regions },
    totals = { items: a.items, cells: a.cells }
  const changed = new Set()
  function edit(key, kind, id, value) {
    if (!changed.has(key)) {
      changed.add(key)
      const prior = regions[key]
      regions[key] = {
        stamp: uid(),
        rev: (prior?.rev || 0) + 1,
        cells: { ...prior?.cells },
        items: { ...prior?.items },
      }
    }
    if (value === undefined) delete regions[key][kind][id]
    else regions[key][kind][id] = value
  }
  for (const { bucket: b, id, old, next } of ops) {
    if (b === 'settings') continue
    const src = source(a, b, id)
    const from = old && chunk(a, old.x, old.z),
      to = next && chunk(a, next.x, next.z)
    if (old && from !== to) edit(from, b, id, src?.key === from && generated(a, b, id) ? null : undefined)
    if (next) {
      const restored = src?.key === to && same(next, generated(a, b, id))
      edit(to, b, id, restored ? undefined : copy(next))
    }
    totals[b] += Number(!!next) - Number(!!old)
  }
  for (const k of changed) {
    const r = regions[k]
    if (!Object.keys(r.cells).length && !Object.keys(r.items).length) delete regions[k]
  }
  return { ...a, ...totals, regions }
}
// Purely remote edits leave both active arrays and the local render cache
// untouched. Moves across the edge, or a changed party, refresh the window.
function windowChanges(a, ops) {
  const boxes = activeBoxes(a)
  let local = false,
    remote = false
  for (const { bucket, old, next } of ops) {
    if (bucket === 'settings') continue
    if (
      (old?.role === 'pc' || next?.role === 'pc') &&
      (!old ||
        !next ||
        old.x !== next.x ||
        old.z !== next.z ||
        old.private !== next.private ||
        old.hidden !== next.hidden ||
        old.role !== next.role ||
        old.sightRange !== next.sightRange)
    )
      return 'refresh'
    for (const q of [old, next]) {
      if (!q) continue
      const x = bound(a, q.x),
        z = bound(a, q.z)
      if (boxes.some((b) => x >= b.x && x <= b.right && z >= b.z && z <= b.bottom)) local = true
      else remote = true
      if (local && remote) return 'refresh'
    }
  }
  return remote ? 'distant' : 'local'
}
export function atlasCommit(previous, next, ops) {
  if (!next || !previous.atlas) return next
  const a = previous.atlas
  const atlas = withChanges(a, ops)
  const updated = { ...next, atlas }
  return windowChanges(a, ops) === 'local' ? updated : atlasWindow(updated, atlas.x, atlas.z)
}
export function atlasPatch(w, ops, force = false) {
  if (!w.atlas) return patch(w, ops, force)
  const a = w.atlas
  if (!ops.length) return { ...w }
  // When replacing a stale draft, remove the actual previous location
  // and count the actual transition, even after another DM moved a piece.
  if (force) ops = ops.map((o) => (fieldKinds.includes(o.bucket) ? { ...o, old: atlasStored(a, o.bucket, o.id) } : o))
  const scope = windowChanges(a, ops)
  const areaChanged = scope !== 'local'
  const normal = areaChanged ? null : patch(w, ops, force)
  if (!areaChanged && !normal) return null
  let result = normal || { ...w }
  const applied = []
  for (const op of ops) {
    const { bucket: b, id } = op
    if (b === 'settings') {
      if (!force && w[id] !== op.old) return null
      result[id] = op.next
      continue
    }
    if (!fieldKinds.includes(b) || typeof id !== 'string' || !id || (op.next && op.next.id !== id)) return null
    if (op.next) {
      const { x, z } = op.next
      const radius = a.size / 2
      const margin = b === 'items' ? 0.5 : 0
      if (
        (b === 'cells' && (!Number.isInteger(x) || !Number.isInteger(z))) ||
        !Number.isFinite(x) ||
        !Number.isFinite(z) ||
        x < -radius - margin ||
        z < -radius - margin ||
        x > radius - 1 + margin ||
        z > radius - 1 + margin
      )
        return null
    }
    let change = op
    // Remote rows and object additions require a global conflict check.
    if (areaChanged || !op.old) {
      const row = atlasStored(a, b, id)
      change = keepFacing(op, row)
      if (!force && !same(change.old, row)) return null
    } else if (b === 'items' && op.old?.role === 'pc' && op.next?.role === 'pc') {
      change = keepFacing(
        op,
        w.items.find((q) => q.id === id),
      )
    }
    applied.push(change)
  }
  if (!applied.length) return result
  const atlas = withChanges(a, applied)
  result.atlas = atlas
  return scope === 'refresh' ? atlasWindow(result, a.x, a.z) : result
}

// Authoring data only, ready for the local database or a private backup.
// No transient terrain or generated scenery is included.
export function packAtlas(w) {
  if (!w.atlas) return w
  return { ...w, cells: [], items: [] }
}
export function unpackAtlas(w) {
  return w?.atlas ? atlasWindow(w, w.atlas.x, w.atlas.z) : w
}
export function atlasEdits(a) {
  const result = { cells: [], items: [] }
  for (const region of Object.values(a.regions))
    for (const k of fieldKinds) {
      for (const q of Object.values(region[k])) if (q) result[k].push(q)
    }
  return result
}
export function verifyAtlas(a) {
  const fail = () => {
    throw Error('Invalid atlas recipe, region or edit.')
  }
  if (
    a?.version !== 1 ||
    !sizeOptions.includes(a.size) ||
    typeof a.blank !== 'boolean' ||
    a.seed !== a.seed >>> 0 ||
    !Number.isInteger(a.x) ||
    !Number.isInteger(a.z) ||
    !inside(a, a.x, a.z) ||
    !a.regions ||
    typeof a.regions !== 'object' ||
    Array.isArray(a.regions)
  )
    fail()
  if (a.aliases) {
    const known = atlasDependencies(a)
    if (
      typeof a.aliases !== 'object' ||
      Array.isArray(a.aliases) ||
      !Object.entries(a.aliases).every(
        ([k, v]) => known.includes(k) && typeof v === 'string' && /^[a-zA-Z0-9_.:-]{1,180}$/.test(v),
      )
    )
      fail()
  }
  const seen = new Set()
  const totals = { cells: a.size * a.size, items: a.blank ? 0 : round(a.size * a.size * 0.52) }
  for (const [name, r] of Object.entries(a.regions)) {
    const key = Number(name)
    if (
      !Number.isInteger(key) ||
      key < 0 ||
      key >= columns(a) ** 2 ||
      name !== String(key) ||
      !r ||
      !Number.isSafeInteger(r.rev) ||
      r.rev < 1 ||
      typeof r.stamp !== 'string' ||
      !/^[a-zA-Z0-9._-]{1,180}$/.test(r.stamp)
    )
      fail()
    for (const k of fieldKinds) {
      if (!r[k] || typeof r[k] !== 'object' || Array.isArray(r[k])) fail()
      for (const [id, q] of Object.entries(r[k])) {
        const src = source(a, k, id)
        const present = src?.key === key && !!generated(a, k, id)
        if (q === null) {
          if (!present) fail()
          totals[k]--
          continue
        }
        const margin = k === 'items' ? 0.5 : 0
        if (
          !q ||
          id !== q.id ||
          seen.has(id) ||
          !Number.isFinite(q.x) ||
          !Number.isFinite(q.z) ||
          (k === 'cells' && (!Number.isInteger(q.x) || !Number.isInteger(q.z))) ||
          chunk(a, q.x, q.z) !== key ||
          q.x < -a.size / 2 - margin ||
          q.z < -a.size / 2 - margin ||
          q.x > a.size / 2 - 1 + margin ||
          q.z > a.size / 2 - 1 + margin
        )
          fail()
        if (src && src.key !== key && generated(a, k, id) && a.regions[src.key]?.[k]?.[id] !== null) fail()
        if (!present) totals[k]++
        seen.add(id)
      }
    }
  }
  if (a.items !== totals.items || a.cells !== totals.cells) fail()
  return true
}
