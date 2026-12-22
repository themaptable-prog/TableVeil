// Bulk brushes work on ordinary terrain records. Preview and commit use the
// same seed, path and feature identity. The caller decides what to publish.
import { lowerBound, supportingSurface, validBounds } from './volume.js'
import { footprint, footprintIndex, fitFootprint } from './footprints.js'
import { plans, stampPlan, stampTown } from './plans.js'

const { min, max, abs, hypot, floor, round, ceil, imul } = Math
const n = (v, fallback) => (Number.isFinite(v) ? v : fallback)
const clamp = (v, lo, hi) => max(lo, min(v, hi))
const unit = (v) => clamp(v, 0, 1)
const q = (v) => round(clamp(v, -4999, 4999) * 8) / 8
const mix = (a, b, t) => a + (b - a) * t
const ease = (v) => (3 - 2 * v) * v * v
const key = (x, z) => round(x) * 65536 + round(z)
const at = (o) => key(o.x, o.z)
const neighbours = [
  [0, -1, 's'],
  [1, 0, 'w'],
  [0, 1, 'n'],
  [-1, 0, 'e'],
]
const spanTop = (c) =>
  c.openTop ? Infinity : max(c.y + (c.corners ? max(...c.corners) : 0), c.liquid ? supportingSurface(c) : -Infinity)
const yOf = (c) => (c.openTop ? lowerBound(c) : supportingSurface(c))
const point = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.z)
const widthOf = (p) => clamp(n(p.width, 5), 1, 2048)
const roomSize = (p) => clamp(n(p.roomSize, max(7, widthOf(p) + 4)), 3, 96)
const isCave = (tool) => ['tunnel', 'cave', 'dungeon'].includes(tool)
const seasons = {
  spring: ['clover', 'meadow', 'grass-1', '#9fc55b', '#cbe989'],
  summer: ['grass', 'grass-6', 'meadow', '#6aa452', '#b6cc55'],
  autumn: ['leaf-litter', 'straw', 'moorland', '#ba4d22', '#e79c34'],
  winter: ['snow', 'snow-1', 'tundra', '#719b88', '#c6e0df'],
}
const natural = /^(grass|meadow|clover|moss|tundra|leaf-litter|pine-floor|moorland|snow|orchard-grass|straw)(-|$)/
const stone = /^(granite|stone|slate|shale|limestone|basalt|scree|ore-veins|gravel|striated-stone|ash)(-|$)/
const roads = /^(dirt|paving|rough-cobbles|tiles|gravel|wood|planks|brick|parquet|checkers|marble)(-|$)/
const wild =
  /^(tree|oak|birch|pine|cedar|spruce|willow|bush|flower|fern|sapling|fruit-tree|hedge|palm|reed|bamboo|grass|blossom-tree)(-|$)/
const preset = (id, name, density, spacing, clusters, filter, weights) => ({
  id,
  name,
  density,
  spacing,
  clusters,
  filter,
  vary: true,
  minScale: 0.65,
  maxScale: 1.15,
  mix: Object.entries(weights).map(([id, weight]) => ({ id, weight })),
})
export const scatterPresets = [
  preset('woodland', 'Woodland', 0.52, 1, 0.68, 'any', {
    oak: 38,
    pine: 22,
    birch: 9,
    bush: 14,
    fern: 8,
    rock: 5,
    log: 4,
  }),
  preset('wet', 'Wet woodland', 0.56, 1, 0.63, 'grass', { oak: 50, willow: 20, bush: 20, log: 10 }),
  preset('bloom', 'Wildflowers', 0.59, 1, 0.82, 'grass', {
    flower: 24,
    'flower-3': 23,
    'flower-6': 26,
    fern: 20,
    'moon-flower': 7,
  }),
  preset('shore', 'Riverbank', 0.58, 1, 0.56, 'shore', { willow: 12, reed: 33, fern: 21, rock: 12, 'palm-fern': 22 }),
  preset('rock', 'High slopes', 0.42, 1, 0.66, 'rock', { boulder: 19, rock: 36, 'rock-2': 18, spruce: 24, cairn: 3 }),
  preset('reef', 'Sunken reef', 0.52, 1, 0.67, 'water', {
    'fan-coral': 24,
    kelp: 19,
    'coral-branch': 29,
    'sea-star': 13,
    'barrel-sponge': 12,
    bubbles: 3,
  }),
  preset('market', 'Market square', 0.65, 2, 0.28, 'any', {
    stall: 30,
    crate: 12,
    barrel: 14,
    basket: 15,
    sack: 10,
    cart: 5,
    planter: 8,
    lamp: 6,
  }),
  preset('ruin', 'Fallen masonry', 0.45, 1, 0.72, 'any', {
    rubble: 36,
    rock: 26,
    pillar: 9,
    pot: 5,
    arch: 7,
    'ruin-wall': 12,
    fern: 5,
  }),
  preset('beasts', 'Wolf pack', 0.3, 2, 0.78, 'any', { wolf: 78, fox: 15, hellhound: 7 }),
]
function textSeed(value) {
  let out = 2166136261
  for (const c of String(value)) out = imul(out ^ c.charCodeAt(0), 16777619)
  return out >>> 0
}
function hash(x, z, s) {
  let h = imul(x | 0, 0x51cc0731) ^ imul(z | 0, 0x632be5ab) ^ imul(s | 0, 0x9e3779b1)
  h = imul(h ^ (h >>> 16), 0x7feb352d)
  h = imul(h ^ (h >>> 15), 0x846ca68b)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function noise(x, z, size, s) {
  const a = floor(x / size),
    b = floor(z / size),
    u = ease(x / size - a),
    v = ease(z / size - b)
  return mix(mix(hash(a, b, s), hash(a + 1, b, s), u), mix(hash(a, b + 1, s), hash(a + 1, b + 1, s), u), v)
}

// Smooth the route through every handle. Short tangents prevent loops
// at tightly spaced bends. Freehand brushes keep the original samples.
function route(p) {
  const points = (p.points || []).filter(point)
  const area = p.shape === 'area' && points.length >= 2
  if (area && points.length === 2) {
    const [a, b] = points
    points.splice(1, 1, { x: b.x, z: a.z }, b, { x: a.x, z: b.z })
  }
  const curve = !area && p.shape !== 'brush' && p.smoothPath !== false && points.length > 2
  const nodes = points.length ? [{ x: points[0].x, z: points[0].z, s: 0 }] : []
  const len = (a, b) => hypot(a.x - b.x, a.z - b.z)
  function tangent(a, b, c) {
    const k = min(len(a, b), len(b, c)) / max(0.001, len(a, c))
    return { x: (c.x - a.x) * k, z: (c.z - a.z) * k }
  }
  function push(x, z) {
    const last = nodes.at(-1),
      d = hypot(last.x - x, last.z - z)
    if (d > 0.001) nodes.push({ x, z, s: last.s + d })
  }
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    if (curve) {
      const count = clamp(ceil(len(a, b) / 2), 2, 64)
      const t0 = tangent(points[i - 2] || a, a, b),
        t1 = tangent(a, b, points[i + 1] || b)
      for (let j = 1; j < count; j++) {
        const f = j / count,
          g = 1 - f,
          t = ease(f),
          d0 = f * g * g,
          d1 = -f * f * g
        push(mix(a.x, b.x, t) + t0.x * d0 + t1.x * d1, mix(a.z, b.z, t) + t0.z * d0 + t1.z * d1)
      }
    }
    push(b.x, b.z)
  }
  if (area) push(points[0].x, points[0].z)
  return { points, nodes, area, length: nodes.at(-1)?.s || 0 }
}
function onRoute(line, s, index) {
  const { nodes } = line
  while (index + 1 < nodes.length - 1 && s > nodes[index + 1].s) index++
  const a = nodes[index],
    b = nodes[index + 1] || a,
    t = (s - a.s) / max(0.001, b.s - a.s)
  return { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), index }
}

export function landscapeBounds(p) {
  const { nodes } = route(p)
  const plan = typeof p.plan === 'object' ? p.plan : plans.find((a) => a.id === p.plan)
  const pad =
    ceil(
      max(
        (widthOf(p) / 2) * (p.tool === 'tunnel' || p.tool === 'cave' ? 1.22 : 1),
        p.tool === 'dungeon' ? roomSize(p) * 0.7 : 0,
        p.tool === 'building' ? max(6, max(plan?.width || 20, plan?.depth || 20) / 2) : 0,
        p.tool === 'town' ? 12 : 0,
        p.tool === 'smooth' || p.tool === 'erode' ? 6 : 0,
        0,
      ),
    ) +
    3 +
    (p.tool === 'scatter' ? ceil(max(n(p.clearance, 0), n(p.spacing, 1), 4)) : 0) +
    (p.tool === 'river' || p.tool === 'lake' ? ceil(n(p.bankWidth, 1.5)) : 0)
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity
  for (const { x, z } of nodes) {
    x0 = min(x0, x)
    z0 = min(z0, z)
    x1 = max(x1, x)
    z1 = max(z1, z)
  }
  if (!nodes.length) return { x0: 0, z0: 0, x1: 0, z1: 0 }
  return { x0: floor(x0) - pad, z0: floor(z0) - pad, x1: ceil(x1) + pad, z1: ceil(z1) + pad }
}

// An area uses even-odd scanlines. A path brush tests just the segments
// intersecting the local bin, rather than each point for every world cell.
export function landscapeMask(p, line = route(p)) {
  const { nodes, area, length } = line,
    tool = p.tool,
    seed = textSeed(p.seed ?? 1)
  // Even brushes are centred on a grid intersection. A two-grid street
  // then occupies exactly two rows rather than grabbing both boundary rows.
  const shift = !area && widthOf(p) % 2 === 0 ? 0.5 : 0
  const r = widthOf(p) / 2,
    bankWidth = tool === 'river' || tool === 'lake' ? clamp(n(p.bankWidth, 1.5), 0, 12) : 0
  const jitter = tool === 'tunnel' || tool === 'cave' ? clamp(n(p.roughness, 0.23), 0, 1) * 0.22 : 0
  // Navigation connects horizontal and vertical neighbours. On a thin
  // diagonal, add just one elbow wherever a stroke crosses a cell corner.
  const spine = new Set()
  if (!area && r < 1) {
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1],
        b = nodes[i]
      let x = round(a.x),
        z = round(a.z)
      const count = ceil((b.s - a.s) * 2)
      for (let j = 1; j <= count; j++) {
        const u = mix(a.x, b.x, j / count),
          v = mix(a.z, b.z, j / count)
        const nextX = round(u),
          nextZ = round(v)
        if (x !== nextX && z !== nextZ) {
          const dx = b.x - a.x,
            dz = b.z - a.z
          const offset = (x, z) => abs((x - a.x) * dz - (z - a.z) * dx)
          if (offset(x, nextZ) < offset(nextX, z) || (offset(x, nextZ) === offset(nextX, z) && x < nextX))
            spine.add(key(x, nextZ))
          else spine.add(key(nextX, z))
        }
        x = nextX
        z = nextZ
        spine.add(key(x, z))
      }
    }
  }
  const radius = r * (1 + jitter) + bankWidth + 0.25
  const bin = max(8, ceil(radius * 1.3)),
    segments = [],
    byBin = new Map(),
    lines = new Map(),
    rooms = []
  const feather = clamp(
    n(
      p.falloff,
      ['ridge', 'valley'].includes(tool)
        ? 0.94
        : ['raise', 'lower', 'smooth', 'erode', 'flatten', 'terrace'].includes(tool)
          ? 0.55
          : 0,
    ),
    0,
    1,
  )
  if (!nodes.length) return () => null
  if (tool === 'dungeon' && !area) {
    const d = roomSize(p),
      count = max(1, round(length / max(d + 2, n(p.roomSpacing, d * 1.8))))
    let index = 0
    for (let j = 0; j <= count; j++) {
      const a = onRoute(line, (length * j) / count, index)
      index = a.index
      rooms.push({ x: round(a.x), z: round(a.z), w: floor(d / 2), h: floor(d * (0.4 + 0.16 * hash(j, 7, seed))) })
    }
  }
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1],
      b = nodes[i],
      dx = b.x - a.x,
      dz = b.z - a.z
    const segment = {
      a,
      b,
      dx,
      dz,
      ds: b.s - a.s,
      inv: 1 / (dx * dx + dz * dz),
      angle: round(((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360),
    }
    segments.push(segment)
    if (nodes.length > 14) {
      const x0 = floor((min(a.x, b.x) - radius) / bin),
        x1 = floor((max(a.x, b.x) + radius) / bin)
      const z0 = floor((min(a.z, b.z) - radius) / bin),
        z1 = floor((max(a.z, b.z) + radius) / bin)
      for (let x = x0; x <= x1; x++)
        for (let z = z0; z <= z1; z++) {
          const k = key(x, z)
          if (!byBin.has(k)) byBin.set(k, [])
          byBin.get(k).push(segment)
        }
    }
  }
  function contains(x, z) {
    if (!lines.has(z)) {
      const hits = []
      for (const { a, b, dx, dz } of segments) if (a.z > z !== b.z > z) hits.push(a.x + (dx * (z - a.z)) / dz)
      lines.set(
        z,
        hits.sort((a, b) => a - b),
      )
    }
    const hits = lines.get(z)
    let i = 0
    while (i < hits.length && hits[i] <= x) i++
    return !!(i % 2)
  }
  return (x, z) => {
    x -= shift
    z -= shift
    let d2 = Infinity,
      s = 0,
      angle = 0,
      side = 0
    const list = byBin.size ? byBin.get(key(floor(x / bin), floor(z / bin))) || [] : segments
    if (nodes.length === 1) d2 = (x - nodes[0].x) ** 2 + (z - nodes[0].z) ** 2
    for (const { a, dx, dz, inv, ds, angle: dir } of list) {
      const u = x - a.x,
        v = z - a.z,
        t = unit((u * dx + v * dz) * inv),
        d = (u - dx * t) ** 2 + (v - dz * t) ** 2
      if (d < d2) {
        d2 = d
        s = a.s + ds * t
        angle = dir
        side = dx * v - dz * u
      }
    }
    const distance = Math.sqrt(d2)
    let room = false,
      roomEdge = 0
    for (const b of rooms) {
      const gap = min(b.w - abs(x - b.x), b.h - abs(z - b.z))
      if (gap >= 0) {
        room = true
        roomEdge = max(roomEdge, gap + 0.5)
      }
    }
    const reach = jitter ? r * (1 + jitter * (2 * noise(x, z, max(2, r * 0.68), seed) - 1)) : r
    const inside = area ? distance < 0.01 || contains(x, z) : room || distance <= reach + 1e-7 || spine.has(key(x, z))
    const bank = inside ? 0 : area ? distance : distance - reach
    if (!inside && (!bankWidth || bank > bankWidth)) return null
    const edge = area ? distance : max(roomEdge, reach - distance)
    // Use the grid square centre for all brushes. Half a square of softness
    // keeps a one-grid brush continuous around turns and diagonal strokes.
    const weight = !inside ? 0 : feather ? ease(unit((edge + 0.25) / (reach * feather + 0.25))) : 1
    const t = length ? s / length : 0
    return { distance: min(distance, reach + bankWidth + 1), weight, t, s, angle, room, bank, side, edge }
  }
}

function terrainIndex(w) {
  const cells = new Map(),
    extra = new Map()
  for (const c of w.cells) {
    const k = at(c),
      prev = cells.get(k)
    if (!prev) cells.set(k, c)
    else {
      if (!extra.has(k)) extra.set(k, [prev])
      extra.get(k).push(c)
      if (spanTop(c) > spanTop(prev)) cells.set(k, c)
    }
  }
  return { cells, extra }
}

// The plotted centreline follows the same smoothed route used for carving.
// Reservoir levels never climb downstream unless an explicit end is supplied.
export function landscapeProfile(w, p, line = route(p), columns = terrainIndex(w).cells) {
  const { length, nodes } = line
  if (!nodes.length) return []
  const m = min(8192, max(1, ceil(length)))
  let last = 0,
    index = 0
  const profile = []
  for (let j = 0; j <= m; j++) {
    const t = j / m,
      a = onRoute(line, length * t, index),
      x = round(a.x),
      z = round(a.z)
    index = a.index
    const c = columns.get(key(x, z))
    if (c && !c.openTop) last = yOf(c)
    profile.push({ x, z, t, y: last, level: last, liquid: !!c?.liquid })
  }
  const first = profile[0],
    end = profile.at(-1)
  const cave = isCave(p.tool),
    wet = ['river', 'lake'].includes(p.tool)
  const height = clamp(n(p.height, 2.5), 0.5, 160)
  const depth = clamp(n(p.depth, cave ? 4 : 1.5), 0.125, 200)
  const lowPoint = profile.reduce((low, a) => min(low, a.y), first.y)
  const start = n(
    p.y,
    cave ? lowPoint - max(depth, height + 0.5) : wet ? first.y - (first.liquid ? 0 : 0.125) : first.y,
  )
  const rampLength = min(length * 0.4, max(3, depth * 1.6, (max(first.y, end.y) - start) * 1.1))
  let current = start
  const fixed = Number.isFinite(p.endY) || Number.isFinite(p.drop)
  for (let j = 0; j < profile.length; j++) {
    const a = profile[j]
    const offset = length * min(a.t, 1 - a.t)
    if (p.tool === 'river') {
      const desired = fixed ? mix(start, n(p.endY, start - n(p.drop, 0)), a.t) : a.y - (a.liquid ? 0 : 0.125)
      current = fixed ? desired : min(current, desired)
      a.level = q(current)
    } else if (p.tool === 'lake') {
      a.level = q(start)
    } else if (cave) {
      const ramp = p.entrance !== false && length > 0 && !line.area ? unit(offset / rampLength) : 1
      a.level = q(mix(a.t < 0.5 ? first.y : end.y, mix(start, n(p.endY, start), a.t), ramp))
    } else if (p.tool === 'road' && p.grade) {
      const sample = profile.slice(max(0, j - 2), j + 3)
      a.level = q(sample.reduce((v, o) => v + o.y, 0) / sample.length)
    } else if (p.tool === 'flatten') a.level = q(start)
    else if (p.tool === 'ridge' || p.tool === 'valley')
      a.level = q(a.y + (p.tool === 'ridge' ? 1 : -1) * n(p.strength, 6))
  }
  return profile
}

function featureFor(p) {
  const label = String(
    p.feature || 'f' + textSeed([p.seed, p.tool, ...p.points.map((v) => v.x + ',' + v.z)].join(':')).toString(36),
  )
  return label.replace(/[^A-Za-z0-9_.:-]/g, '-').slice(0, 88)
}
const identity = (feature, c, suffix) =>
  'lg_' +
  textSeed(feature).toString(36) +
  '_' +
  c.x.toString(36) +
  '_' +
  c.z.toString(36) +
  '_' +
  textSeed(c.id).toString(36) +
  '_' +
  suffix

function touches(c, i) {
  const y = yOf(c)
  return (
    (i.cover === 'roof' && i.feature && abs(i.y - y - 1.5) < 0.05) ||
    abs(i.y - y) < 0.5 ||
    (c.liquid && i.y >= c.y - 0.03 && i.y <= y + 0.2)
  )
}
function target(c, p, columns) {
  if (p.target === 'all') return true
  const y = yOf(c)
  if (p.target === 'between') return y >= min(p.lower, p.upper) && y <= max(p.lower, p.upper)
  if (p.target === 'level') return abs(y - n(p.level, 0)) < 0.126 || (c.liquid && abs(c.y - n(p.level, 0)) < 0.126)
  return columns.get(at(c)) === c
}
function occupied(c, next, columns) {
  if (!validBounds(next) || abs(next.y) > 5000 || abs(next.base || 0) > 5000) return true
  const stack = columns.get(at(c))
  if (!stack) return false
  const low = lowerBound(next),
    high = spanTop(next)
  return stack.some((v) => v !== c && spanTop(v) > low + 0.00001 && lowerBound(v) < high - 0.00001)
}
function surface(c, id) {
  if (!id) return
  if (c.mat !== id) delete c.pin
  c.mat = id
  if (c.faces) c.faces = { ...c.faces, top: id }
}
function translate(c, y) {
  const dy = y - c.y
  if (!dy) return
  if (c.liquid) c.level = supportingSurface(c) + dy
  c.y = y
  if (!c.openBottom) c.base = min(lowerBound(c), c.y + min(0, ...(c.corners || [])) - 0.25)
}
function solid(c) {
  delete c.liquid
  delete c.level
  delete c.flow
  delete c.speed
  delete c.clarity
  delete c.corners
}
function hint(stats) {
  let lines = [
    stats.changed && stats.changed.toLocaleString() + ' blocks',
    stats.placed && stats.placed.toLocaleString() + ' pieces placed',
    stats.removed && stats.removed.toLocaleString() + ' pieces removed',
    stats.crossings && stats.crossings.toLocaleString() + ' water squares',
    stats.skipped && stats.skipped.toLocaleString() + ' skipped',
  ].filter(Boolean)
  return lines.join(' · ') || 'No changes in this area'
}
function indexItems(items, get) {
  const map = new Map()
  for (const i of items) {
    const register = (k) => {
      if (!map.has(k)) map.set(k, [])
      map.get(k).push(i)
    }
    const wall = i.feature && i.z % 1 !== 0 && i.rot === 0 && get(i.asset)?.kind === 'wall'
    register(wall ? key(i.x, i.z - 0.5) : at(i))
    // A river touching a dragon's wing may pass beneath it, but carving a
    // channel through an occupied support square must leave the base alone.
    if (i.feature === 'wild' && !i.protected) continue
    const base = footprint(i, get)
    if (!base.solid || base.tiles.length === 1) continue
    for (const tile of base.tiles) if (at(tile) !== at(i)) register(at(tile))
  }
  return map
}

function scatter(w, p, get, ctx) {
  const { sample, seed, feature, columns, stats, byPlace, deleted, children, ids } = ctx
  const entries = []
  let total = 0
  for (const v of p.mix || scatterPresets[0].mix) {
    const id = typeof v === 'string' ? v : v?.id
    const def = id && get(id),
      weight = n(v?.weight, 1)
    if (!def || weight <= 0 || !['prop', 'effect', 'monster', 'wall', 'roof', 'light'].includes(def.kind)) continue
    total += weight
    entries.push({ id, def, cap: total })
  }
  if (!entries.length) {
    stats.message = 'Choose a design with a positive weight.'
    return
  }
  const density = unit(n(p.density, 0.5)),
    clusters = unit(n(p.clusters, 0.4))
  const clearance = clamp(n(p.clearance, 0), 0, 14),
    gap = clamp(n(p.spacing, 1), 0, 48)
  const minScale = clamp(n(p.minScale, 0.7), 0.125, 8),
    maxScale = clamp(n(p.maxScale, 1.2), minScale, 8)
  const out = [],
    accepted = new Map()
  const wet = p.filter === 'water',
    shore = p.filter === 'shore'
  const wetNeighbours = (x, z) => {
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++) if (columns.get(key(x + dx, z + dz))?.liquid) return true
    return false
  }
  function clear(c, x, z) {
    if (!clearance) return true
    for (let i = -ceil(clearance); i <= clearance; i++)
      for (let j = -ceil(clearance); j <= clearance; j++) {
        if (i * i + j * j > clearance * clearance) continue
        const k = key(x + i, z + j),
          near = columns.get(k)
        if (!near || abs(yOf(near) - yOf(c)) > 1.6) continue
        if (
          near.protected ||
          near.building ||
          roads.test(near.mat) ||
          byPlace.get(k)?.some((i) => i.protected || i.building || i.role === 'pc' || i.asset === 'door')
        )
          return false
      }
    return true
  }
  function spacingOK(i) {
    if (gap <= 1) return true
    const x = floor(i.x / gap),
      z = floor(i.z / gap),
      r2 = gap * gap
    for (let a = x - 1; a <= x + 1; a++)
      for (let b = z - 1; b <= z + 1; b++) {
        const points = accepted.get(key(a, b))
        if (points?.some((v) => (i.x - v.x) ** 2 + (i.z - v.z) ** 2 + (i.y - v.y) ** 2 < r2 - 1e-8)) return false
      }
    return true
  }
  function reserve(i) {
    if (gap <= 1) return
    const k = key(floor(i.x / gap), floor(i.z / gap))
    if (!accepted.has(k)) accepted.set(k, [])
    accepted.get(k).push(i)
  }
  const removable = (i) =>
    i.feature &&
    (i.feature === feature || (p.replace && i.feature === 'wild')) &&
    !i.protected &&
    !i.building &&
    !i.hidden &&
    !i.private &&
    !i.invisible &&
    !i.parent &&
    i.role !== 'pc' &&
    !children.has(i.id)
  for (const c of w.cells) {
    if (c.openTop || !target(c, p, columns)) continue
    const { x, z } = c,
      hit = sample(x, z)
    if (!hit || !hit.weight) continue
    const existing = byPlace.get(at(c))
    if (
      c.protected ||
      c.building ||
      existing?.some(
        (i) =>
          touches(c, i) && (i.protected || i.role === 'pc' || i.building || i.private || i.hidden || i.invisible),
      )
    ) {
      stats.skipped++
      continue
    }
    if (existing)
      for (const i of existing) if (i.feature === feature && removable(i) && touches(c, i)) deleted.add(i.id)
    if (c.liquid ? !wet && p.filter !== 'all' : wet) continue
    if (
      (p.filter === 'grass' && !natural.test(c.mat)) ||
      (p.filter === 'rock' && !stone.test(c.mat)) ||
      (p.filter === 'forest' && !/^(moss|grass|pine-floor|leaf-litter|orchard-grass)/.test(c.mat)) ||
      (shore && !wetNeighbours(x, z))
    )
      continue
    if (c.y < n(p.minHeight, -Infinity) || c.y > n(p.maxHeight, Infinity)) continue
    if (Number.isFinite(p.maxSlope)) {
      let slope = c.corners ? max(...c.corners) - min(...c.corners) : 0
      for (const [dx, dz] of neighbours) {
        const v = columns.get(key(x + dx, z + dz))
        if (v) slope = max(slope, abs(v.y - c.y))
      }
      if (slope > p.maxSlope) continue
    }
    // Broad noise controls clearings. The independently hashed local draw
    // avoids the regular pattern produced by a grid of jittered tree stamps.
    const cluster = noise(x, z, max(3, widthOf(p) * 0.23), seed + 1) * 0.65 + noise(x, z, 4, seed + 2) * 0.35
    const chance = density + min(density, 1 - density) * (cluster - 0.5) * 3.5 * clusters
    if (hash(x, z, seed + 3) >= unit(chance) * hit.weight || !clear(c, x, z)) continue
    const choice = hash(x, z, seed + 4) * total
    const { id, def } = entries.find((v) => v.cap > choice) || entries.at(-1)
    const scale = p.vary === false ? 1 : round(mix(minScale, maxScale, hash(x, z, seed + 5)) * 100) / 100
    const y = wet && p.bed !== false ? c.y : yOf(c)
    const piece = {
      id: identity(feature, c, 'p'),
      asset: id,
      x,
      z,
      y: y + (def.kind === 'roof' ? 1.5 : 0),
      scale,
      rot: p.vary === false ? 0 : floor(hash(x, z, seed + 6) * 360),
      feature,
      role: def.kind === 'monster' ? 'monster' : id === 'trap' ? 'trap' : 'object',
      ...(c.private ? { private: true } : {}),
    }
    if (wet) Object.assign(piece, { anchorMode: p.bed === false ? 'surface' : 'bed', offsetY: 0 })
    if (def.kind === 'roof') {
      piece.cover = 'roof'
      piece.group = feature + '_roof'
    }
    if (def.kind === 'wall') {
      piece.z += 0.5
      piece.rot = 0
    }
    const base = footprint(piece, get)
    const order = base.width * base.depth * 4 + hash(x, z, seed + 7)
    const remove = p.replace ? existing?.filter((i) => i.feature === 'wild' && removable(i) && touches(c, i)) : null
    if (!ids.has(piece.id) || deleted.has(piece.id)) out.push({ piece, order, remove })
  }
  const remaining = { cells: w.cells, items: w.items.filter((i) => !deleted.has(i.id)) }
  const index = footprintIndex(remaining, get)
  for (const i of remaining.items)
    if ((!p.replace || i.feature !== 'wild') && entries.some((v) => v.id === i.asset)) reserve(i)
  w.items = remaining.items
  for (const { piece, remove } of out.sort((a, b) => b.order - a.order || a.piece.id.localeCompare(b.piece.id))) {
    // Tentatively release wild scenery only for its replacement. A sparse
    // spacing rule or an uneven base must not clear a failed candidate.
    if (remove) for (const i of remove) index.release(i.id)
    const fit = fitFootprint(remaining, piece, get, index)
    if (
      !fit.ok ||
      !spacingOK(piece) ||
      fit.tiles.some((t) => {
        const c = columns.get(at(t))
        if (!c || (wet && !c.liquid)) return true
        return (c.protected || c.building || (c.private && !piece.private)) && touches(c, piece)
      })
    ) {
      if (remove) for (const i of remove) if (!deleted.has(i.id)) index.reserve(i)
      stats.skipped++
      continue
    }
    if (remove) for (const i of remove) deleted.add(i.id)
    index.reserve(piece)
    reserve(piece)
    w.items.push(piece)
    stats.placed++
  }
  // A reroll reuses the previous IDs. Retain newly generated rows with
  // those IDs, discarding only the displaced wild scenery.
  if (p.replace && deleted.size) w.items = w.items.filter((i) => i.feature !== 'wild' || !deleted.has(i.id))
  stats.removed = deleted.size
}

export function applyLandscape(w, p, get) {
  const stats = { changed: 0, placed: 0, removed: 0, skipped: 0, crossings: 0, message: '' }
  const line = route(p),
    tool = p.tool
  if (!line.nodes.length) return { ...stats, message: 'Pick a location to preview.' }
  const feature = featureFor(p)
  if (tool === 'building' || tool === 'town') {
    const stamp = tool === 'building' ? stampPlan : stampTown
    return { ...stats, ...stamp(w, { ...p, feature }, get) }
  }
  const sample = landscapeMask(p, line),
    { cells: columns, extra } = terrainIndex(w)
  const byPlace = indexItems(w.items, get),
    seed = textSeed(p.seed ?? 1)
  const deleted = new Set(),
    children = new Set(w.items.map((i) => i.parent).filter(Boolean)),
    ids = new Set(w.items.map((i) => i.id))
  if (tool === 'scatter') {
    scatter(w, p, get, { sample, seed, feature, columns, stats, byPlace, deleted, children, ids })
    stats.message ||= hint(stats)
    return stats
  }
  const cave = isCave(tool),
    road = tool === 'road',
    water = tool === 'river' || tool === 'lake'
  const profile = p.profile?.length ? p.profile : landscapeProfile(w, p, line, columns)
  const strength = clamp(n(p.strength, tool === 'ridge' || tool === 'valley' ? 6 : 1), 0, 240)
  const rough = unit(n(p.roughness, tool === 'ridge' || tool === 'valley' ? 0.38 : 0))
  const height = clamp(n(p.height, 2.5), 0.5, 160),
    depth = clamp(n(p.depth, 1.5), 0.125, 200)
  const radius = widthOf(p) / 2
  const material = get(p.mat)?.kind === 'terrain' && !get(p.mat)?.liquid ? p.mat : undefined
  const liquid = get(p.liquid)?.liquid ? p.liquid : 'water'
  const levels = new Map(),
    walls = new Map(),
    created = [],
    carved = new Set(),
    lampSites = new Map()
  const palette = seasons[p.season] || seasons.autumn
  const maskEdit = tool === 'protect' || tool === 'unprotect'
  const generated = (i) =>
    i.feature &&
    !i.protected &&
    !i.private &&
    !i.hidden &&
    !i.invisible &&
    !i.building &&
    i.role !== 'pc' &&
    !i.parent &&
    !children.has(i.id)
  const yStart = profile[0]?.y ?? 0
  const soften = tool === 'smooth' || tool === 'erode'
  if (soften)
    for (const c of w.cells)
      if (target(c, p, columns)) {
        const k = at(c)
        if (!levels.has(k)) levels.set(k, c.y)
        else {
          const prior = levels.get(k)
          if (Array.isArray(prior)) prior.push(c.y)
          else levels.set(k, [prior, c.y])
        }
      }
  const place = (c, asset, y, suffix, rot = 0, scale = 1) => {
    const id = identity(feature, c, suffix)
    if (ids.has(id) || !get(asset)) return
    ids.add(id)
    w.items.push({
      asset,
      id,
      x: c.x,
      z: c.z,
      y,
      rot,
      scale,
      role: 'object',
      feature,
      ...(c.private ? { private: true } : {}),
    })
    stats.placed++
  }
  function canAdd(c, other) {
    return (
      validBounds(other) &&
      !occupied(c, other, extra) &&
      !(spanTop(c) > lowerBound(other) + 1e-6 && spanTop(other) > lowerBound(c) + 1e-6)
    )
  }
  const sideTex = material || (tool === 'dungeon' ? 'stone' : 'shale')
  for (const c of w.cells) {
    if (!target(c, p, columns)) continue
    const hit = sample(c.x, c.z)
    if (!hit || (!hit.bank && hit.weight <= 0)) continue
    const occupants = byPlace.get(at(c)) || []
    const items = occupants.filter((i) => touches(c, i))
    if (maskEdit) {
      const protect = tool === 'protect'
      for (const o of [c, ...items]) {
        if (!!o.protected === protect) continue
        if (protect) o.protected = true
        else delete o.protected
        stats.changed++
      }
      continue
    }
    if (c.protected) {
      stats.skipped++
      continue
    }
    if (tool === 'erase') {
      for (const i of items) if (generated(i) && (!p.eraseFeature || p.eraseFeature === i.feature)) deleted.add(i.id)
      continue
    }
    if ((c.openTop && !cave) || c.building) {
      stats.skipped++
      continue
    }
    if (
      items.some(
        (i) =>
          i.protected ||
          i.role === 'pc' ||
          i.hidden ||
          i.private ||
          i.invisible ||
          i.building ||
          i.parent ||
          children.has(i.id) ||
          at(i) !== at(c) ||
          (!i.feature && tool !== 'season'),
      )
    ) {
      stats.skipped++
      continue
    }
    if (!Number.isFinite(yOf(c)) && !cave) continue
    const { x, z } = c
    const oldY = yOf(c)
    const o = { ...c }
    const r = hash(x, z, seed)
    const hi = profile[round(hit.t * (profile.length - 1))] || profile[0]
    let clear = false,
      extraCell = null,
      lamp = false
    if (tool === 'paint') {
      if (r >= hit.weight || !material) continue
      surface(o, material)
    } else if (tool === 'season') {
      if (r >= hit.weight) continue
      if (natural.test(o.mat)) surface(o, palette[floor(r * 3)])
      for (const i of items)
        if (wild.test(i.asset) && !i.protected) {
          const tint = r < 0.6 ? palette[3] : palette[4]
          if (i.color !== tint) {
            i.color = tint
            stats.changed++
          }
        }
    } else if (tool === 'raise' || tool === 'lower' || tool === 'ridge' || tool === 'valley') {
      const variation = mix(
        1,
        0.4 + noise(x, z, max(2, radius * 0.63), seed + 1) * 0.85 + noise(x, z, 2, seed + 2) * 0.35,
        rough,
      )
      const sign = tool === 'lower' || tool === 'valley' ? -1 : 1
      const amount = q(hit.weight * variation * strength)
      if (!amount) continue
      translate(o, o.y + sign * amount)
      if (material) surface(o, material)
      else if (tool === 'ridge' && !c.liquid && amount > strength * 0.32) {
        surface(o, amount > strength * 0.83 && amount > 4 ? 'snow' : amount > strength * 0.55 ? 'granite' : 'scree')
      }
    } else if (tool === 'flatten' || tool === 'terrace' || soften) {
      let targetY
      if (tool === 'flatten') targetY = n(p.y, yStart)
      else if (tool === 'terrace') {
        const step = max(0.125, strength)
        targetY = round(o.y / step) * step
      } else {
        const reach = clamp(ceil(Math.sqrt(strength)), 1, 6)
        let count = (reach + 1) ** 2,
          sum = c.y * count,
          sediment = 0
        for (let a = -reach; a <= reach; a++)
          for (let b = -reach; b <= reach; b++) {
            if (!a && !b) continue
            const k = key(x + a, z + b)
            const samples = levels.get(k)
            if (samples === undefined) continue
            const v = Array.isArray(samples)
              ? samples.reduce((a, b) => (abs(a - c.y) <= abs(b - c.y) ? a : b))
              : samples
            const weight = (reach + 1 - abs(a)) * (reach + 1 - abs(b))
            count += weight
            sum += weight * v
            const diff = v - c.y
            sediment += Math.sign(diff) * max(0, abs(diff) - 0.5 * hypot(a, b)) * weight
          }
        targetY = mix(c.y, tool === 'smooth' ? sum / count : c.y + sediment / count, unit(strength))
      }
      const next = q(mix(c.y, targetY, hit.weight))
      if (tool === 'flatten' && hit.weight > 0.8) delete o.corners
      translate(o, next)
      if (material) surface(o, material)
    } else if (water) {
      if (hit.bank) {
        if (c.liquid || roads.test(o.mat)) continue
        const slope = unit(hit.bank / max(0.01, n(p.bankWidth, 1.5)))
        const y = q(max(hi.level + 0.125, mix(hi.level + 0.125, o.y, ease(slope))))
        translate(o, y)
        surface(o, material || (r > 0.68 ? 'gravel' : 'sand'))
      } else {
        // Joining an existing stream at either end leaves its flow intact.
        if (
          tool === 'river' &&
          c.liquid === liquid &&
          !line.area &&
          line.length > radius * 2 &&
          !Number.isFinite(p.y) &&
          !Number.isFinite(p.endY) &&
          min(hit.s, line.length - hit.s) <= radius
        ) {
          stats.crossings++
          continue
        }
        const level = hi.level
        const reach = line.area ? 1 : unit(1 - hit.distance / radius)
        const cut = q(max(0.125, depth * (line.area ? 1 : 0.26 + 0.74 * ease(reach)) * (1 + (r - 0.5) * rough)))
        solid(o)
        translate(o, level - cut)
        o.level = level
        o.flow = hit.angle
        o.speed = clamp(n(p.flow, tool === 'lake' ? 0 : 1), 0, 5)
        if (Number.isFinite(p.clarity)) o.clarity = clamp(p.clarity, 0.05, 1)
        o.liquid = liquid
        surface(o, material || (/lava|magma/.test(liquid) ? 'basalt' : 'sand'))
        clear = true
      }
    } else if (road) {
      const kerb = p.kerbs !== false && radius >= 1.45 && hit.edge < 0.86
      const lane = material || 'rough-cobbles'
      if (c.liquid) {
        stats.crossings++
        if (p.bridge === false) continue
        const high = q(max(yOf(c) + 0.375, hi.level + 0.375))
        extraCell = {
          id: identity(feature, c, 'bridge'),
          x,
          z,
          base: high - 0.25,
          y: high,
          mat: kerb ? 'wood' : 'planks',
          cover: 'bridge',
          group: feature + '_bridge',
          feature,
          ...(c.private ? { private: true } : {}),
        }
        if (!canAdd(c, extraCell)) {
          stats.skipped++
          continue
        }
      } else {
        if (kerb && roads.test(c.mat) && c.feature && c.feature !== feature) continue
        delete o.corners
        translate(o, (p.grade ? hi.level : o.y) + (kerb && o.mat !== 'slate' ? 0.125 : 0))
        surface(o, kerb ? 'slate' : lane)
        if (p.lights && hit.edge <= 0.94 && hit.s > 2 && line.length - hit.s > 2) lamp = true
        clear = true
      }
    } else if (cave) {
      const bottom = hi.level
      const arch = tool === 'dungeon' ? 0 : clamp(1 - hit.distance / max(0.5, radius), 0, 1) * 0.48
      const ceiling = q(bottom + height + arch)
      const outer = c.openTop ? Infinity : c.y + min(0, ...(c.corners || []))
      const opening = ceiling > outer - 0.125
      if (
        (c.liquid && opening) ||
        bottom > outer + 0.01 ||
        c.cover ||
        extra.get(at(c))?.some((v) => v !== c && spanTop(v) > bottom - 0.25 && lowerBound(v) < ceiling + 0.125)
      ) {
        stats.skipped++
        continue
      }
      if (opening) {
        solid(o)
        translate(o, bottom)
        surface(o, sideTex)
        clear = true
      } else {
        extraCell = {
          id: identity(feature, c, 'floor'),
          x,
          z,
          y: bottom,
          base: min(n(c.base, -1), bottom - 0.5),
          mat: sideTex,
          feature,
          ...(c.private ? { private: true } : {}),
          ...(c.openBottom ? { openBottom: true } : {}),
        }
        if (occupied(c, extraCell, extra)) {
          stats.skipped++
          continue
        }
        delete o.openBottom
        o.base = ceiling
        o.cover = 'ceiling'
        o.group = feature + '_roof'
        o.faces = { ...o.faces, bottom: tool === 'dungeon' ? 'stone' : 'shale' }
        if (p.openTop && !c.liquid) o.openTop = true
        lamp = p.lights && hit.edge < 1 && hit.s > 1
      }
    } else continue

    // An airborne character need not stand on the edited surface. Keep
    // new solids, ceilings and rising water out of its occupied height.
    const engulfed =
      occupants.length > items.length &&
      occupants.some((i) => {
        if (items.includes(i)) return false
        const a = i.y,
          b = a + max(0.1, n(i.scale, 1) * 0.85)
        if (extraCell && a < spanTop(extraCell) && b > lowerBound(extraCell)) return true
        return (a >= spanTop(c) && a < spanTop(o)) || (b <= lowerBound(c) && b > lowerBound(o))
      })
    if (engulfed || occupied(c, o, extra) || (clear && p.replace === false && items.some(generated))) {
      stats.skipped++
      continue
    }
    // Underwater banks and deep cuts also need supporting side faces below
    // the previous base. Never merge overlapping storeys into a single block.
    if (cave || (!o.openBottom && o.y < lowerBound(c))) {
      carved.add(at(c))
      for (const [dx, dz, face] of neighbours) {
        const k = key(x + dx, z + dz)
        const y = extraCell?.y ?? o.y
        const pending = walls.get(k)
        if (!pending) walls.set(k, { y, faces: [face] })
        else {
          pending.y = min(pending.y, y)
          pending.faces.push(face)
        }
      }
    }
    if (extraCell) {
      created.push(extraCell)
      stats.changed++
    }
    if (lamp) {
      const k = round(hit.s / (road ? 9 : 6))
      const score = abs(hit.edge - 0.44) + abs(hit.s - k * (road ? 9 : 6)) + (hit.side * (k % 2 ? -1 : 1) < 0 ? 3 : 0)
      const last = lampSites.get(k)
      if (!last || score < last.score) lampSites.set(k, { score, c: extraCell || o, angle: hit.angle })
    }
    const delta = yOf(o) - oldY
    for (const i of items) {
      if (clear && generated(i)) {
        deleted.add(i.id)
      } else if (i.anchorMode !== 'fixed' && Number.isFinite(delta) && delta) i.y += delta
    }
    if (
      Object.keys(o).length === Object.keys(c).length &&
      Object.keys(o).every(
        (k) => o[k] === c[k] || (k === 'faces' && JSON.stringify(c.faces) === JSON.stringify(o.faces)),
      )
    )
      continue
    o.feature = feature
    if (o !== c) {
      for (const k of Object.keys(c)) if (!(k in o)) delete c[k]
      Object.assign(c, o)
    }
    stats.changed++
  }
  // A shallow one-block landscape may have a void immediately underneath.
  // Sustain the bank around a cut so the player sees walls, not sky below it.
  for (const [k, row] of walls) {
    if (carved.has(k)) continue
    const c = columns.get(k)
    if (!c || c.protected || c.building || extra.has(k) || c.openBottom || lowerBound(c) <= row.y) continue
    c.base = min(lowerBound(c), row.y - 0.25)
    c.faces = { ...c.faces }
    for (const f of row.faces) c.faces[f] = cave ? sideTex : material || (water ? 'sand' : c.mat)
    stats.changed++
  }
  for (const c of created) w.cells.push(c)
  if (deleted.size) {
    w.items = w.items.filter((i) => !deleted.has(i.id))
    for (const id of deleted) ids.delete(id)
  }
  for (const { c, angle } of lampSites.values())
    place(c, road ? 'streetlight' : 'torch', c.y, 'l', angle, road ? 1 : 0.75)
  stats.removed = deleted.size
  stats.message = hint(stats)
  return stats
}
