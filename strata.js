// A room is an interval of free space above one solid in a column.
// No authored storey numbers are required. Half-open intervals also keep
// characters under a bridge separate from those on it.
import { upperBound, lowerBound } from './volume.js'

const key = (x, z) => Math.round(x) * 65536 + Math.round(z)
const edges = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]
const cache = new WeakMap()
const EPS = 0.025
function index(cells) {
  const columns = new Map()
  for (const c of cells) {
    if (c.private || c.hidden) continue
    const k = key(c.x, c.z)
    const list = columns.get(k)
    if (list) list.push(c)
    else columns.set(k, [c])
  }
  return columns
}

export function strata(world, publicOnly = false) {
  const cells = world.cells
  let prior = cache.get(cells)
  if (
    prior &&
    prior.size === cells.length &&
    prior.rev === world.rev &&
    prior.publicOnly === publicOnly &&
    (!publicOnly ||
      cells.every(
        (c, i) =>
          c === prior.references[i] && upperBound(c) === prior.top[i] && lowerBound(c) === prior.low[i],
      ))
  )
    return prior
  // Public and authoring indices must never share private surfaces.
  const columns = publicOnly ? index(cells) : new Map()
  if (!publicOnly)
    for (const c of cells) {
      const k = key(c.x, c.z)
      const list = columns.get(k)
      if (list) list.push(c)
      else columns.set(k, [c])
    }
  const spaces = new Map(),
    ids = new Map()
  let stacked = false
  for (const [k, list] of columns) {
    if (list.length > 1) {
      stacked = true
      list.sort((a, b) => lowerBound(a) - lowerBound(b))
    }
    const rooms = []
    let high = -Infinity
    for (let j = 0; j < list.length; j++) {
      const c = list[j],
        lo = upperBound(c),
        roof = list[j + 1],
        hi = roof ? lowerBound(roof) : Infinity
      if (lo >= high && lo < hi - EPS) {
        const s = { k, c, lo, hi, roof }
        rooms.push(s)
        ids.set(c.id, s)
      }
      high = Math.max(high, lo)
    }
    spaces.set(k, rooms)
  }
  const at = (x, z) => spaces.get(key(x, z)) || []
  function find(p, nearest = false) {
    if (!p) return
    let best,
      d = Infinity
    for (const s of at(p.x, p.z)) {
      const h = upperBound(s.c, p.x, p.z)
      if (p.y >= h - EPS && p.y < s.hi + 0.00001) return s
      if (nearest && Math.abs(h - p.y) < d) {
        best = s
        d = Math.abs(h - p.y)
      }
    }
    return best
  }
  function linked(from, limit = Infinity) {
    const seen = new Map()
    if (!from) return seen
    const queue = [from]
    seen.set(from.k, from)
    for (let n = 0; n < queue.length; n++) {
      const a = queue[n],
        { x, z } = a.c
      for (const [dx, dz] of edges) {
        const k = key(x + dx, z + dz)
        if (seen.has(k) || Math.abs(x + dx - from.c.x) > limit || Math.abs(z + dz - from.c.z) > limit)
          continue
        let best,
          gap = Infinity
        const h = upperBound(a.c, x + dx * 0.5, z + dz * 0.5)
        for (const b of spaces.get(k) || []) {
          const y = upperBound(b.c, x + dx * 0.5, z + dz * 0.5)
          const step = Math.abs(y - h)
          // Compare heights at their shared edge, not tile centres. One
          // sloping stairway forms a transition instead of flattening an
          // entire winding cave and every landing into one room.
          if (step > 1.01 || step >= gap || Math.min(a.hi, b.hi) - Math.max(h, y) < 0.3) continue
          if (
            (Number.isFinite(from.hi) || Number.isFinite(b.hi)) &&
            (b.lo > from.lo + 2.01 || b.lo < from.lo - 2.01) &&
            !(a.c.liquid && b.c.liquid && Math.abs((a.c.level ?? a.lo) - (b.c.level ?? b.lo)) < 0.25)
          )
            continue
          best = b
          gap = step
        }
        if (best) {
          seen.set(k, best)
          queue.push(best)
        }
      }
    }
    return seen
  }
  prior = { columns, spaces, ids, at, find, linked, stacked, size: cells.length, rev: world.rev, publicOnly }
  if (publicOnly) {
    prior.references = cells.slice()
    prior.top = cells.map((c) => upperBound(c))
    prior.low = cells.map((c) => lowerBound(c))
  }
  cache.set(cells, prior)
  return prior
}

// Return only the actor's connected space. Every request still goes
// through the physical light & sight tests with all blockers present.
export function layerTest(world, party) {
  const grid = strata(world, true)
  if (!grid.stacked) return () => true
  const permitted = party.map((actor) => {
    const here = grid.find(actor)
    return { here, rooms: grid.linked(here, Math.ceil(actor.sightRange || 40) + 1) }
  })
  return (p) => {
    const k = key(p.x, p.z)
    for (const { rooms, here } of permitted) {
      if (!here) {
        // Flying over an empty column. Never assume access to a covered
        // room when there is no supporting floor to identify a level.
        const spaces = grid.spaces.get(k)
        if (spaces?.length && (spaces.length > 1 || spaces[0].roof)) return false
        continue
      }
      const s = rooms.get(k)
      if (!s) {
        // A bare shaft contains no floor; the empty space itself can still
        // be targeted. Do not expose another landing through the opening.
        if (!grid.columns.has(k) && p.y >= here.lo - EPS && p.y < here.hi) continue
        return false
      }
      if (p.y < upperBound(s.c, p.x, p.z) - EPS || p.y >= s.hi) return false
    }
    return true
  }
}

// Only the side that can actually be seen is transmitted. Open backs and
// a plain cut surface mask the true vertical extent of the slab. Do not
// copy layer names, upper materials, roof metadata or hidden liquid into
// the public scene. Unbounded rock is already a safe opaque cap.
export function visibleSkin(c, top, bottom, sides, eye) {
  const pick = (face) => c.faces?.[face] || c.mat || 'stone'
  const skin = { id: c.id, x: c.x, z: c.z, mat: 'stone' }
  const faces = {}
  if (top) {
    skin.y = c.y
    skin.base = c.y + Math.min(0, ...(c.corners || [])) - 0.25
    skin.openBottom = true
    faces.top = pick('top')
    for (const f of [
      'corners',
      'liquid',
      'clarity',
      'level',
      'flow',
      'speed',
      'slope',
      'dir',
      'surface',
      'tint',
      'color',
      'pin',
    ])
      if (c[f] != null) skin[f] = c[f]
  } else if (bottom) {
    if (
      c.openTop &&
      !c.faces &&
      Object.keys(c).every((f) => ['x', 'z', 'y', 'id', 'mat', 'base', 'openTop'].includes(f))
    )
      return c
    skin.base = lowerBound(c)
    skin.y = skin.base + 0.25
    skin.openTop = true
    faces.bottom = pick('bottom')
  } else {
    // The outline of a wall mustn't reveal the rooms on its far side.
    const y = Math.floor(eye.y)
    Object.assign(skin, { base: y - 1, y: y + 2, openTop: true, openBottom: true })
  }
  for (const s of sides) faces[s] = pick(s)
  skin.faces = faces
  return skin
}

export const cutDefaults = {
  cutMode: 'auto',
  cutSense: 'auto',
  cutRadiusPct: 12,
  cutLimit: 4,
  cutDelay: 300,
  section: 'camera',
  wallHeight: 'low',
  cutBias: 'current',
  cutGuide: false,
  actorFade: true,
  actorOpacity: 15,
  actorRadius: 1.25,
  actorTime: 175,
  actorRing: true,
  actorPass: true,
}

export function layerStops(w, p, scope, r) {
  const local = new Map(),
    grid = strata(w)
  let nearest = Infinity
  for (const list of grid.spaces.values())
    for (const s of list) {
      const d = Math.hypot(s.c.x - p.x, s.c.z - p.z)
      if (scope !== 'world' && d > r + 1 && d > nearest) continue
      nearest = Math.min(nearest, d)
      const y = Math.round(s.lo * 8) / 8
      const old = local.get(y)
      if (!old || d < old.d) local.set(y, { d, y, s })
    }
  const rows = Array.from(local.values())
    .filter(({ d }) => scope === 'world' || d <= Math.max(r + 1, nearest + 0.01))
    .sort((a, b) => a.y - b.y)
  return rows
}

// Slicing is a private drawing operation. Never give the clipped clones to
// the editor, persistence or sight tests.
export function sliceWorld(w, p, options) {
  const { mode, height, radius, scope, forced } = options
  if (!p || !['slice', 'layer'].includes(mode) || height == null) return w
  const grid = strata(w)
  const seed = grid.find({ ...p, y: height }, true)
  const local = grid.linked(seed)
  const isolate = mode === 'layer'
  const at = (c) => local.get(key(c.x, c.z))
  const near = (c) =>
    scope === 'world' || (scope === 'connected' ? !!at(c) : Math.hypot(c.x - p.x, c.z - p.z) <= radius + 0.71)
  const cells = []
  for (const c of w.cells) {
    if (forced?.has(c.id)) {
      cells.push(c)
      continue
    }
    if (!near(c)) {
      if (!isolate) cells.push(c)
      continue
    }
    const room = at(c)
    if (isolate) {
      if (room?.c === c) cells.push(c)
      continue
    }
    if (lowerBound(c) >= height - 0.00001) continue
    if (upperBound(c) <= height + EPS) {
      cells.push(c.liquid && c.level > height + EPS ? { ...c, hideWater: true } : c)
    } else {
      // Retain the remainder of a very thick or open-ended block.
      // Synthetic faces are visual only and can't be painted by mistake.
      cells.push({
        id: c.id,
        x: c.x,
        z: c.z,
        base: lowerBound(c) === -Infinity ? height - 0.25 : lowerBound(c),
        openBottom: !!c.openBottom,
        y: height,
        mat: 'stone',
        cutCap: true,
      })
    }
  }
  const items = w.items.filter((i) => {
    if (forced?.has(i.id)) return true
    if (!near(i)) return !isolate
    const s = at(i)
    if (isolate) return s && i.y >= s.lo - EPS && i.y < s.hi - 0.01
    return i.y <= height + EPS
  })
  return { ...w, cells, items }
}
