// Screen-size independent planning. Keep a single, ordered scene for the full
// stroke so bends, river levels, room spacing and scatter agree across seams.
import { raster } from './cartography.js'
import { applyLandscape, landscapeProfile, landscapeMask } from './landscape.js'
import { atlasRect, atlasEditCopy, regionSide } from './atlas.js'
import { difference } from './world.js'
import { followAnchors } from './depth.js'
import { footprint } from './footprints.js'

const { min, max, round, ceil } = Math
const profileTools = new Set(['river', 'tunnel', 'cave', 'dungeon', 'road', 'ridge', 'valley', 'section'])
const tooWide = 'Select up to 48,000 squares per stroke. Try a narrower brush or a shorter route.'
const tooDense = 'This area contains too many layers or pieces. Try a smaller selection.'
const maxContext = 80000,
  maxRows = 120000
function preflight(p) {
  const points = p.points || []
  if (p.tool === 'town' && points.length >= 2) {
    const x = points.map((q) => round(q.x)),
      z = points.map((q) => round(q.z))
    const count = (max(...x) - min(...x) + 1) * (max(...z) - min(...z) + 1)
    if (count > 10000)
      throw Error(
        'Select a district of up to 10,000 squares, such as 100 × 100. Add adjoining districts in separate steps.',
      )
  }
  // Bound the number of curve subdivisions and the segment index. Inspect
  // long routes without subdividing the atlas into editable sections.
  if (p.tool === 'section') return
  let length = 0
  for (let j = 1; j < points.length; j++) {
    const a = points[j],
      b = points[j - 1]
    length += Math.hypot(a.x - b.x, a.z - b.z)
    if (length > 32000) throw Error('Split this route into shorter strokes.')
  }
}

function contextRadius(p) {
  if (p.tool === 'scatter') return ceil(max(4, p.clearance || 0, p.spacing || 1))
  if (p.tool === 'smooth' || p.tool === 'erode') return min(6, max(1, ceil(Math.sqrt(p.strength || 1))))
  return 2
}

// A one-byte mask per atlas column replaces a full million-column clone.
// The brush knows about riverbanks, irregular caves, corners and dungeon rooms.
// Grow runs horizontally and vertically to include the support neighbourhood.
function selection(a, b, p) {
  const n = a.size,
    half = n / 2
  const bits = new Uint8Array(n * n)
  const boxes = new Set()
  let count = 0,
    context = 0
  const offset = (x, z) => (z + half) * n + x + half
  function mark(x0, x1, z, r) {
    const left = max(-half, x0 - r),
      right = min(half - 1, x1 + r)
    for (let row = max(-half, z - r); row <= min(half - 1, z + r); row++)
      bits.fill(1, offset(left, row), offset(right, row) + 1)
  }
  if (p.tool === 'section') {
    // First ask for the exact sample coordinates with no heights loaded.
    for (const { x, z } of landscapeProfile({ cells: [] }, p)) {
      if (x >= -half && x < half && z >= -half && z < half) bits[offset(x, z)] = 1
    }
  } else {
    const stamp = p.tool === 'building' || p.tool === 'town'
    const hit = stamp ? () => true : landscapeMask(p)
    const pad = stamp ? 0 : contextRadius(p)
    const x0 = max(-half, b.x0),
      x1 = min(half - 1, b.x1)
    for (let z = max(-half, b.z0); z <= min(half - 1, b.z1); z++) {
      let start = null
      for (let x = x0; x <= x1 + 1; x++) {
        if (x <= x1 && hit(x, z)) {
          if (++count > 48000) throw Error(tooWide)
          if (start === null) start = x
        } else if (start !== null) {
          mark(start, x - 1, z, pad)
          start = null
        }
      }
    }
  }
  const cols = ceil(n / regionSide)
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++)
      if (bits[z * n + x]) {
        if (++context > maxContext) throw Error(tooDense)
        boxes.add(Math.floor(z / regionSide) * cols + Math.floor(x / regionSide))
      }
  const wanted = ({ x, z }) => {
    x = round(x)
    z = round(z)
    return x >= -half && x < half && z >= -half && z < half && bits[offset(x, z)] === 1
  }
  return { boxes: [...boxes].sort((a, b) => a - b), wanted, cols, context }
}

function workingArea(w, p, b, get) {
  const a = w.atlas
  if (!a) return w
  const { boxes, wanted, cols, context } = selection(a, b, p)
  const src = { ...w, items: [], cells: [] }
  const profileOnly = p.tool === 'section'
  // Count stacked slabs and edited pieces before expanding the first region.
  // Repainted base squares are already covered by the context budget.
  let rows = context
  for (const k of boxes) {
    const r = a.regions[k]
    if (!r) continue
    let total = 0
    for (const kind of profileOnly ? ['cells'] : ['cells', 'items']) {
      for (const id in r[kind]) {
        const item = r[kind][id]
        if (!item) continue
        if (++total > maxRows) throw Error(tooDense)
        if (!wanted(item)) continue
        if (kind === 'cells' && id === 'ac' + ((item.z + a.size / 2) * a.size + item.x + a.size / 2)) continue
        if (++rows > maxRows) throw Error(tooDense)
      }
    }
  }
  const check = () => {
    if (src.cells.length + src.items.length > maxRows) throw Error(tooDense)
  }
  for (const key of boxes) {
    const x = (key % cols) * regionSide - a.size / 2,
      z = Math.floor(key / cols) * regionSide - a.size / 2
    const part = atlasRect(w, x, z, x + regionSide - 1, z + regionSide - 1)
    for (const c of part.cells) if (wanted(c)) src.cells.push(c)
    if (!profileOnly) for (const i of part.items) if (wanted(i)) src.items.push(i)
    check()
  }
  if (profileOnly) return src
  // A wide creature can cover an affected square while its origin lies
  // beyond the brush. Include those authored bases and linked equipment.
  const ids = new Set(src.items.map((i) => i.id)),
    linked = new Map()
  for (const region of Object.values(a.regions))
    for (const id in region.items) {
      const i = region.items[id]
      if (!i || ids.has(i.id)) continue
      if (i.parent) {
        if (!linked.has(i.parent)) linked.set(i.parent, [])
        linked.get(i.parent).push(i)
      }
      if (i.feature === 'wild' && !i.protected) continue
      const base = footprint(i, get)
      if (base.solid && base.tiles.some(wanted)) {
        ids.add(i.id)
        src.items.push(i)
        check()
      }
    }
  for (const id of ids)
    for (const child of linked.get(id) || [])
      if (!ids.has(child.id)) {
        ids.add(child.id)
        src.items.push(child)
        check()
      }
  return src
}

function preview(w, p, b, defs = {}) {
  preflight(p)
  const get = (id) => defs[id]
  const src = workingArea(w, p, b, get)
  const profile = profileTools.has(p.tool) && p.points.length >= 2 ? landscapeProfile(src, p) : []
  if (p.tool === 'section') return { stats: { message: 'Terrain height along this route' }, ops: [], profile }
  if (src.cells.length + src.items.length > maxRows) throw Error(tooDense)
  const candidate = atlasEditCopy(src)
  const stats = applyLandscape(candidate, profile.length ? { ...p, profile } : p, get) || {}
  let ops = difference(src, candidate)
  if (followAnchors(src, candidate, ops)) ops = difference(src, candidate)
  if (ops.length > (w.zone ? 32768 : 65536))
    throw Error(w.zone ? 'Split this change into smaller areas for live sharing.' : tooDense)
  return { stats, ops, profile }
}

self.onmessage = ({ data: { id, kind, w, b, p, defs } }) => {
  try {
    if (kind === 'draw' || kind === 'strip') {
      const ink = raster(w, b, defs)
      self.postMessage({ id, kind, ink }, [ink.rgba.buffer, ink.h.buffer, ink.types.buffer, ink.flags.buffer])
    } else {
      const result = preview(w, p, b, defs)
      self.postMessage({ id, kind, ...result })
    }
  } catch (err) {
    self.postMessage({ id, kind, error: err.message })
  }
}
