// TableVeil placement rules. The model's supporting base occupies squares.
// Overhangs such as foliage, sails, ornaments and equipped weapons do not.
// Rules keyed by shape preserve the original catalogue revisions and pins.
// Studio may override either axis and the occupancy rule on a design.
import { Box3, Euler, Matrix4, Quaternion, Vector3 } from './vendor/three.js'
import { lowerBound, upperBound, supportingSurface } from './volume.js'

const groups = [
  [
    2,
    1,
    'arch table bench desk couch rug rack cart wagon stall trough portal rose-arch hedge-arch vineyard alchemy-desk shrine-gate mine-arch barricade piano organ scenery-flat banquet-table bread-counter tapestry spider beetle',
  ],
  [1, 2, 'bed cot tomb sarcophagus steam-engine siege-ram armadillo horse bull stag pegasus drake'],
  [
    2,
    2,
    'boulder house cottage tower windmill tent canopy raft sky-dock greenhouse flour-mill garden-fountain standing-stones watchtower giant-crab octopus scorpion giant troll cyclops golem ent minotaur dragon wyvern griffin',
  ],
  [3, 1, 'bridge'],
  [1, 3, 'bridge-rope gangplank'],
  [3, 2, 'mill dock theatre-stage expedition-tent'],
  [2, 3, 'boat ship camp airship'],
]
const shapes = new Map()
for (const [w, d, keys] of groups) for (const key of keys.split(' ')) shapes.set(key, [w, d])
const sharedKinds = new Set([
  'light',
  'wall',
  'roof',
  'terrain',
  'weather',
  'effect',
  'weapon',
  'armour',
  'pose',
  'material',
  'surface',
  'liquid',
])
const overlays = new Set(
  'flower fern reed mushroom moss grass spikes trap trapdoor mine-rail rug carpet shell sea-star lotus lily-pad anchor tapestry sail gate fence banner'.split(
    ' ',
  ),
)
const decks = new Set('bridge bridge-rope dock sky-dock gangplank raft theatre-stage'.split(' '))
const bodies = new Set(['hero', 'monster', 'creature', 'actor', 'character'])
const variantWidths = [1, 0.89, 1.31, 1.41, 0.98, 1.27, 0.79, 0.75, 1.25, 1.38]
const variation = new Set(['Wilds', 'Geology', 'Furnishings', 'Market', 'Buildings', 'Adventure'])
const maxBase = 32
const num = (v, fallback) => (Number.isFinite(v) ? v : fallback)
const dimension = (v, cap = maxBase) => Math.max(1, Math.min(cap, Math.round(num(v, 1))))
const eighth = (v, cap = maxBase) => Math.max(0.125, Math.min(cap, Math.round(num(v, 1) * 8) / 8))
const registered = (i, get) => (i.asset ? get?.(i.asset, i.pin) || {} : i)
const positive = (v, fallback) => Math.max(0.001, num(v, fallback))
const rad = Math.PI / 180
const zero = () => new Vector3()
const key = (x, z) => x * 65536 + z

// Match the rendering transforms of linked parts, attachments, and sockets.
// Only parts touching the support plane enlarge the default base. An explicit
// width or depth wins, e.g. a suspended vehicle on a small transparent stand.
function assembly(d, i, get, seen, baseWidth, baseDepth) {
  if (!d.parts?.length || seen.size > 12 || seen.has(d)) return null
  seen.add(d)
  const states = [
    i.pose || d.pose || 'stand',
    (i.open ?? d.open) ? 'open' : 'closed',
    (i.on ?? d.on) === false ? 'off' : 'on',
  ]
  const parts = new Map([...d.parts, ...(d.sockets || [])].map((p) => [p.id, p]))
  const transforms = new Map()
  function pose(n, depth = 0) {
    if (!n || depth > 50) return null
    if (transforms.has(n)) return transforms.get(n)
    transforms.set(n, null)
    if (n.hidden || [n.pose, n.state].some((k) => k && k !== 'all' && !states.includes(k))) return null
    const p = Object.assign({}, n, ...states.map((k) => n.poses?.[k]))
    const parent = n.parent || n.socket
    const matrix = parent ? pose(parts.get(parent), depth + 1)?.matrix.clone() : new Matrix4()
    if (!matrix) return null
    matrix.multiply(
      new Matrix4().compose(
        new Vector3(p.x || 0, p.y || 0, p.z || 0),
        new Quaternion().setFromEuler(new Euler((p.rx || 0) * rad, (p.ry || 0) * rad, (p.rz || 0) * rad)),
        zero().setScalar(Math.min(1000, positive(p.scale, 1))),
      ),
    )
    transforms.set(n, { p, matrix })
    return transforms.get(n)
  }
  const bounds = new Box3()
  for (const part of d.parts) {
    const at = pose(part)
    if (!at) continue
    const { p, matrix } = at
    const linked = p.asset ? get?.(p.asset) : null
    const size = linked
      ? resolve(
          linked,
          {
            ...linked,
            pose: i.pose ?? d.pose ?? linked.pose,
            open: i.open ?? d.open ?? linked.open,
            on: i.on ?? d.on ?? linked.on,
          },
          get,
          seen,
        )
      : null
    const w = size?.width ?? positive(p.w ?? p.sx, 0.25),
      depth = size?.depth ?? positive(p.d ?? p.sz, 0.25),
      height = linked ? 1 : positive(p.h ?? p.sy, 0.25)
    const centre = new Vector3(size?.offsetX || 0, linked ? 0.5 : 0, size?.offsetZ || 0)
    const b = new Box3().setFromCenterAndSize(centre, new Vector3(w, height, depth)).applyMatrix4(matrix)
    if (b.min.y <= 0.08 && b.max.y >= -0.08) bounds.union(b)
  }
  seen.delete(d)
  if (bounds.isEmpty()) return null
  // The selected anchor stays in the base. Preserve the side on which
  // off-centre supports extend, even through rotated, nested assemblies.
  function span(lo, hi, normal) {
    lo = Math.min(-normal / 2, lo)
    hi = Math.max(normal / 2, hi)
    const size = dimension(Math.ceil(hi - lo - 0.001))
    const reach = (size - 1) / 2
    const offset = Math.max(-reach, Math.min(reach, (lo + hi) / 2))
    return { size, offset: Math.abs(offset) < 0.001 ? 0 : offset }
  }
  return { x: span(bounds.min.x, bounds.max.x, baseWidth), z: span(bounds.min.z, bounds.max.z, baseDepth) }
}
function resolve(d, i, get, seen) {
  const shape = d.shape || i.asset
  let [w, h] = shapes.get(shape) || [1, 1]
  if (d.kind === 'prop' && variation.has(d.family)) {
    const factor = variantWidths[Math.trunc(i.variant ?? d.variant)] || 1
    w = dimension(w * factor)
    h = dimension(h * (0.66 + 0.34 * factor))
  }
  const explicitWidth = i.baseWidth ?? d.baseWidth,
    explicitDepth = i.baseDepth ?? d.baseDepth
  const assembled =
    d.parts?.length && (explicitWidth == null || explicitDepth == null)
      ? assembly(d, i, get, seen || new Set(), w, h)
      : null
  return {
    width: eighth(explicitWidth ?? assembled?.x.size ?? w),
    depth: eighth(explicitDepth ?? assembled?.z.size ?? h),
    offsetX: explicitWidth == null && assembled ? assembled.x.offset : 0,
    offsetZ: explicitDepth == null && assembled ? assembled.z.offset : 0,
    solid: d.baseSolid ?? (!sharedKinds.has(d.kind) && !overlays.has(shape) && !decks.has(shape)),
  }
}
export function baseSize(i, get) {
  const { width, depth, solid } = resolve(registered(i, get), i, get)
  return { width, depth, solid }
}

// World coordinates stay at the selected anchor. Saving a piece never
// changes its position as a side effect of loading, scaling, or turning it.
// Snap an even span toward the east/south on ties. Half-grid centres also work.
function dimensions(i, d, get) {
  const base = resolve(d, i, get)
  const fixed = i.fixedBase ?? d.fixedBase ?? false
  const scale = fixed ? 1 : positive(i.scale, 1)
  const actor = bodies.has(d.kind)
  const breadth = actor && !fixed ? Math.max(0.5, Math.min(2, num(i.widthScale ?? d.widthScale, 1))) : 1
  // Legacy full-square bases retain their usual rounded reservation.
  // Tiny actors and authored fractional dimensions use an eighth-grid lattice.
  const resized = (axis, multiplier, max) =>
    (!Number.isInteger(axis) || (actor && axis * multiplier < 0.875) ? eighth : dimension)(axis * multiplier, max)
  let width = resized(base.width, scale * breadth, 320),
    depth = resized(base.depth, scale, 160)
  const turn = ((Math.round(num(i.rot, 0) / 90) % 4) + 4) % 4
  if (turn % 2) [width, depth] = [depth, width]
  let dx = base.offsetX * scale * breadth,
    dz = base.offsetZ * scale
  if (turn === 1) [dx, dz] = [dz, -dx]
  if (turn === 2) [dx, dz] = [-dx, -dz]
  if (turn === 3) [dx, dz] = [-dz, dx]
  function edge(value, offset, span) {
    const reach = (span - 1) / 2
    if (!Number.isInteger(span)) return num(value, 0) + offset - reach
    return Math.round(num(value, 0) + Math.max(-reach, Math.min(reach, offset)) - reach) || 0
  }
  const left = edge(i.x, dx, width),
    north = edge(i.z, dz, depth)
  return { width, depth, solid: base.solid, left, north, x: left + (width - 1) / 2, z: north + (depth - 1) / 2 }
}
// Align the base edges to eighth-grid intervals so eight tiny creatures
// can stand shoulder-to-shoulder. Use this only for placement on a cell.
export function snapBase(i, get, point) {
  const b = dimensions(i, registered(i, get), get)
  const snap = (v, span) => (span >= 1 ? Math.round(v) : Math.round((v - span / 2) * 8) / 8 + span / 2)
  return { x: snap(point.x, b.width), z: snap(point.z, b.depth) }
}

export function footprint(i, get) {
  const bounds = dimensions(i, registered(i, get), get)
  const tiles = []
  const y = num(i.y, 0)
  const { left, north, width, depth } = bounds
  // Split only where the selected support rectangle actually meets a grid line.
  // Half-open ranges allow touching neighbours without double occupancy.
  for (let z = Math.floor(north); z < north + depth; z++) {
    const a = Math.max(north, z),
      b = Math.min(north + depth, z + 1)
    for (let x = Math.floor(left); x < left + width; x++) {
      const l = Math.max(left, x),
        r = Math.min(left + width, x + 1)
      tiles.push({ x: (l + r - 1) / 2, y, z: (a + b - 1) / 2, width: r - l, depth: b - a })
    }
  }
  return { ...bounds, tiles }
}

// Vertical occupancy is a coarse placement aid. It only discourages overlaps
// with pieces in the same volume, leaving other levels and linked pieces free.
const tall = new Set(
  'house cottage windmill mill tower watchtower lighthouse tree pine oak willow birch palm blossom-tree wisteria spruce cedar airship'.split(
    ' ',
  ),
)
const short = new Set('log stump rock crate chest bench cot bed mushroom bush hedge'.split(' '))
function clearance(i, d) {
  let h = tall.has(d.shape) ? 2.25 : short.has(d.shape) ? 0.65 : 1
  if (bodies.has(d.kind)) {
    h = (d.bodyHeight || 1.25) * Math.max(0.5, Math.min(2, num(i.heightScale ?? d.heightScale, 1)))
    if ((i.pose ?? d.pose) === 'prone') h *= 0.35
    if (['sit', 'kneel'].includes(i.pose ?? d.pose)) h *= 0.7
    if (['swim', 'float', 'fly'].includes(i.pose ?? d.pose))
      h *= d.kind === 'hero' || d.shape === 'humanoid' ? 0.48 : 0.8
  }
  return Math.max(0.05, h * positive(i.scale, 1))
}
function add(map, k, value) {
  const bucket = map.get(k)
  if (bucket) bucket.push(value)
  else map.set(k, [value])
}
export function footprintIndex(w, get) {
  const columns = new Map(),
    occupied = new Map(),
    ids = new Map(),
    large = []
  for (const c of w.cells) add(columns, key(Math.round(c.x), Math.round(c.z)), c)
  // Support queued moves on a shared preview index. Reserving a new position
  // for an existing piece vacates its earlier squares for following pieces.
  function release(id) {
    const row = ids.get(id)
    if (!row) return
    row.removed = true
    ids.delete(id)
  }
  function reserve(i) {
    if (i.id) release(i.id)
    const d = registered(i, get)
    const bounds = dimensions(i, d, get)
    const deck = decks.has(d.shape)
    if (!bounds.solid && !deck) return
    const row = { i, bounds, deck, top: num(i.y, 0) + clearance(i, d) }
    if (i.id) ids.set(i.id, row)
    // Very large imported bases occupy one reference each, so map indexing
    // stays bounded even for exaggerated dimensions on a phone.
    const { left, north, width, depth } = bounds
    if (width * depth > 64) {
      large.push(row)
      return
    }
    for (let z = Math.floor(north); z < north + depth; z++)
      for (let x = Math.floor(left); x < left + width; x++) add(occupied, key(x, z), row)
  }
  for (const i of w.items) reserve(i)
  return { columns, occupied, large, reserve, release }
}

function conflictAt(tile, index, i, height) {
  const { x, y, z } = tile,
    k = key(Math.round(x), Math.round(z))
  const rows = index.columns.get(k)
  let supported = false
  if (rows)
    for (const c of rows) {
      if (lowerBound(c) < y + height - 0.01 && upperBound(c, x, z) > y + 0.01) return 'Blocked by terrain'
      const floor = supportingSurface(c, x, z)
      if (floor !== null && Math.abs(floor - y) < 0.06) supported = true
    }
  function collision(row) {
    const other = row.i
    if (
      row.removed ||
      other === i ||
      (i.id && other.id === i.id) ||
      (i.parent && other.id === i.parent) ||
      (i.id && other.parent === i.id)
    )
      return false
    // Whole tiles share their index bucket with any tiny bases on them.
    // Test the precise intersection before accepting a collision.
    if (
      Math.abs(row.bounds.x - x) * 2 >= row.bounds.width + tile.width - 1e-8 ||
      Math.abs(row.bounds.z - z) * 2 >= row.bounds.depth + tile.depth - 1e-8
    )
      return false
    if (row.deck && Math.abs(num(other.y, 0) + 0.16 * positive(other.scale, 1) - y) < 0.1) supported = true
    return row.bounds.solid && num(other.y, 0) < y + height - 0.01 && row.top > y + 0.01
  }
  if (index.occupied.get(k)?.some(collision)) return 'Occupied'
  for (const a of index.large) if (collision(a)) return 'Occupied'
  if (!supported && !i.parent && (!i.anchorMode || i.anchorMode === 'ground'))
    return rows ? 'Uneven support' : 'Outside terrain'
  return ''
}

// Always pass the viewer's already-filtered world. Returning counts and
// reasons, rather than the other piece's details, also avoids disclosing names.
export function fitFootprint(w, i, get, index) {
  const base = footprint(i, get)
  let conflicts = 0
  const reasons = new Set()
  if (base.solid) {
    index ??= footprintIndex(w, get)
    const height = clearance(i, registered(i, get))
    for (const tile of base.tiles) {
      tile.reason = conflictAt(tile, index, i, height)
      tile.conflict = !!tile.reason
      if (tile.conflict) {
        conflicts++
        reasons.add(tile.reason)
      }
    }
  } else for (const tile of base.tiles) tile.conflict = false
  const message = conflicts
    ? [...reasons].join(' · ') + ' (' + conflicts + ' of ' + base.tiles.length + ')'
    : base.solid
      ? 'Clear'
      : 'Shared base'
  return { ...base, ok: !conflicts, conflicts, message }
}
