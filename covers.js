// A cover is a drawing choice. This module only receives the authorised
// projection. Never use its output as the world for sight, edits or network sync.
const canopy = new Set('tree pine palm spruce oak fruit-tree willow cedar birch bamboo sapling'.split(' '))
const labels = {
  roof: 'Roofs',
  floor: 'Upper floors',
  foundation: 'Ground floors',
  stairs: 'Stairs',
  wall: 'Walls',
  canopy: 'Tree canopy',
  water: 'Water surfaces',
  ceiling: 'Ceilings',
  furnishing: 'Furnishings',
  awning: 'Awnings',
  bridge: 'Bridges',
  ground: 'Terrain',
  block: 'Blocks',
  piece: 'Pieces',
  cover: 'Cover',
}
const n = (v) => Math.round(v * 100) / 100
const col = (x, z) => Math.round(x) * 65536 + Math.round(z)
const list = (map, key, v) => {
  let a = map.get(key)
  if (!a) map.set(key, (a = []))
  a.push(v)
}
const typeName = (k) => (Object.hasOwn(labels, k) ? labels[k] : 'Cover')
const low = (c) => (c.openBottom ? -Infinity : (c.base ?? Math.min(-1, c.y - 0.1)))
const pos = (c) => c.x + ', ' + c.z
const upper = (c) => (c.openTop ? Infinity : c.y)
const rank = (i) => (Number.isFinite(i.storey) ? i.storey : 0)
const autoKinds = new Set(['roof', 'floor', 'ceiling', 'awning', 'bridge'])
const internal = (w, id) => w.all.get(id)
const groupTitle = (g, t, c) =>
  g.startsWith('paint:')
    ? g.slice(6)
    : c.building || c.feature || /^b_|^veil/.test(g)
      ? typeName(t) + ' · ' + pos(c)
      : g.replace(/[_-]/g, ' ')

function card(w, c, get, layers) {
  if (c.group && typeof c.group !== 'string') c = { ...c, group: undefined }
  if (c.cover && typeof c.cover !== 'string') c = { ...c, cover: undefined }
  const d = c.asset ? get(c.asset, c.pin) : null
  const t =
    (c.cover === 'floor' && c.building && !rank(c) ? (c.liquid ? 'water' : 'foundation') : c.cover) ||
    (c.asset
      ? d?.kind === 'roof'
        ? 'roof'
        : d?.kind === 'wall'
          ? 'wall'
          : canopy.has(d?.shape || c.asset)
            ? 'canopy'
            : ['canopy', 'tent'].includes(d?.shape)
              ? 'awning'
              : d?.shape === 'bridge'
                ? 'bridge'
                : 'piece'
      : c.openTop
        ? 'ceiling'
        : c.liquid
          ? 'water'
          : layers.length > 1 && layers.some((b) => b !== c && upper(b) < low(c) + 0.001)
            ? 'floor'
            : 'ground')
  const h =
    t === 'ceiling' && Number.isFinite(low(c)) && !c.asset
      ? low(c)
      : t === 'water' && Number.isFinite(c.level)
        ? c.level
        : c.y
  const a = { id: c.id, row: c, type: t, y: h, x: c.x, z: c.z, level: rank(c), label: typeName(t) }
  w.all.set(c.id, a)
  if (t !== 'piece' && t !== 'ground') list(w.kinds, t, a)
  if (c.group) list(w.groups, c.group, a)
  if (c.building) list(w.buildings, c.building, a)
  list(w.byPos, col(c.x, c.z), a)
}

function makeIndex(world, get) {
  const w = {
    cells: world.cells,
    items: world.items,
    all: new Map(),
    kinds: new Map(),
    groups: new Map(),
    buildings: new Map(),
    byPos: new Map(),
    list: [],
  }
  const layers = new Map()
  for (const c of world.cells) list(layers, col(c.x, c.z), c)
  for (const c of world.cells) card(w, c, get, layers.get(col(c.x, c.z)))
  for (const i of world.items) card(w, i, get, [])
  for (const [g, rows] of w.groups) {
    const first = rows[0]
    w.list.push({ key: 'g:' + g, name: groupTitle(g, first.type, first.row), rows })
  }
  w.list.sort((a, b) => a.name.localeCompare(b.name))
  for (const [t, rows] of w.kinds) w.list.push({ key: 'k:' + t, name: typeName(t), rows, bulk: true })
  return w
}

function linked(a, b) {
  if (a.type !== b.type || a.level !== b.level || a.row.building !== b.row.building || a.row.group !== b.row.group)
    return false
  // Deliberately include diagonal neighbours. Compare the actual contact
  // height on sloping tops and the finite underside of open-ended rock.
  const dx = b.x - a.x,
    dz = b.z - a.z
  if (Math.abs(dx) > 1.001 || Math.abs(dz) > 1.001) return false
  if ((a.type === 'ground' || a.type === 'block') && a.row.mat !== b.row.mat) return false
  if (a.type === 'piece' && a.row.asset !== b.row.asset) return false
  if (a.type === 'water' && a.row.liquid !== b.row.liquid) return false
  const delta = Math.abs(a.y - b.y)
  if (Math.abs(dx) + Math.abs(dz) < 0.01 && delta > 0.02) return false
  if (a.type === 'ground' || a.type === 'floor' || a.type === 'block' || a.type === 'foundation') {
    const edges = (p, x, z) => {
      const h = p.row.corners || [0, 0, 0, 0]
      if (!x) return z > 0 ? [h[3], h[2]] : [h[0], h[1]]
      if (!z) return x > 0 ? [h[1], h[2]] : [h[0], h[3]]
      return [x > 0 ? (z > 0 ? h[2] : h[1]) : z > 0 ? h[3] : h[0]]
    }
    const ref = edges(b, -dx, -dz)
    return edges(a, dx, dz).some((v, j) => Math.abs(a.y + v - b.y - ref[j]) < 0.02)
  }
  return delta <= (a.type === 'water' ? 0.5 : 1) + 0.001
}

function connected(w, p) {
  if (!p) return []
  const seen = new Set([p.id]),
    queue = [p]
  for (let i = 0; i < queue.length; i++) {
    const a = queue[i]
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        for (const b of w.byPos.get(col(a.x + dx, a.z + dz)) || []) {
          if (!seen.has(b.id) && linked(a, b)) {
            seen.add(b.id)
            queue.push(b)
          }
        }
      }
  }
  return queue
}

function atFocus(w, p) {
  if (!p) return null
  const picked = internal(w, p.cellId || p.itemId || p.id)
  if (picked?.row.building) return picked
  // A free-moving PC has no building ID. Locate the closest marked
  // supporting floor in that column without following a ceiling above it.
  const here = w.byPos.get(col(p.x, p.z)) || []
  let floor = null
  for (const a of here) {
    if (!a.row.building || a.row.asset || a.row.openTop || a.y > p.y + 0.08 || a.type === 'roof') continue
    if (!floor || a.y > floor.y) floor = a
  }
  return floor || picked || null
}

function higher(w, p, whole = false) {
  if (!p) return []
  const base = atFocus(w, p)
  if (base?.row.building && !whole) {
    return (w.buildings.get(base.row.building) || []).filter(
      (a) =>
        a.id !== base.id &&
        (a.level > base.level ||
          (a.level === base.level && ['roof', 'ceiling', 'awning'].includes(a.type) && a.y > p.y + 0.05)),
    )
  }
  if (whole) return [...w.all.values()].filter((a) => a.y > p.y + 0.05 && a.id !== p.cellId && a.id !== p.itemId)
  const overhead = (w.byPos.get(col(p.x, p.z)) || []).filter(
    (a) =>
      (autoKinds.has(a.type) || a.type === 'canopy') &&
      a.id !== base?.id &&
      (a.type === 'canopy' ? a.y <= p.y + 0.1 && a.y > p.y - 3.5 : a.y > p.y + 0.08),
  )
  const found = new Set()
  for (const a of overhead) {
    // Hide tagged overhead rock or the contiguous run above the user.
    // One tree should not clear the forest.
    const rows = a.row.group ? w.groups.get(a.row.group) : a.type === 'canopy' ? [a] : connected(w, a)
    for (const b of rows) if (b.id !== base?.id) found.add(b)
  }
  return [...found]
}

export class CoverLayers {
  constructor(get = () => null) {
    this.get = get
    this.clear()
  }
  clear() {
    this.hidden = new Set()
    this.shown = new Set()
    this.solo = new Set()
    this.effective = new Set()
    this.forced = []
    this.auto = true
    this.index = null
    this.worldId = null
    this.focus = ''
    this.lastAuto = new Set()
  }
  bind(world) {
    if (this.worldId !== world.id) {
      this.clear()
      this.worldId = world.id
    }
    if (this.index?.cells !== world.cells || this.index?.items !== world.items) this.index = null
  }
  read(world) {
    this.bind(world)
    return (this.index ??= makeIndex(world, this.get))
  }
  apparent(world, id) {
    return this.read(world).all.get(id)
  }
  groups(world) {
    return this.read(world).list
  }
  scope(world, seed, what = 'connected') {
    const w = this.read(world)
    const a = w.all.get(seed)
    if (!a) return []
    if (what === 'one') return [a]
    if (what === 'type') return w.kinds.get(a.type) || []
    if (what === 'level' && a.row.building) return w.buildings.get(a.row.building).filter((r) => r.level === a.level)
    if (what === 'group' && a.row.group) return w.groups.get(a.row.group)
    return connected(w, a)
  }
  above(world, p, whole = false) {
    return higher(this.read(world), p, whole)
  }
  // Moving the focus across open ground or between adjacent squares of
  // one house should only update the cursor and camera, not rebuild a map.
  focusChanged(world, p, key) {
    this.bind(world)
    if (this.focus === key) return false
    const next = p ? this.above(world, p) : []
    if (next.length !== this.lastAuto.size || next.some((a) => !this.lastAuto.has(a.id))) return true
    this.focus = key
    return false
  }
  set(rows, mode) {
    if (mode === 'solo') {
      this.solo = new Set(rows.map((a) => a.id))
      for (const a of rows) this.hidden.delete(a.id)
      return
    }
    this.solo.clear()
    for (const a of rows) {
      this.hidden.delete(a.id)
      this.shown.delete(a.id)
      if (mode === 'hide') this.hidden.add(a.id)
      if (mode === 'show') this.shown.add(a.id)
    }
  }
  reset() {
    this.hidden.clear()
    this.shown.clear()
    this.solo.clear()
  }
  get changed() {
    return !!(this.hidden.size || this.shown.size || this.solo.size)
  }
  // Broadcast only the resulting local choices. Never send painted names,
  // region information or another participant's previously retained IDs.
  state() {
    return { hidden: [...this.effective], shown: [...this.forced], solo: [], auto: false }
  }
  draw(world, p, cut = true, remote = null) {
    this.bind(world)
    const auto = !remote && this.auto && cut
    this.lastAuto.clear()
    const hide = new Set(),
      shown = new Set(remote?.shown || this.shown)
    for (const id of remote?.hidden || this.hidden) hide.add(id)
    const w = hide.size || shown.size || this.solo.size || (auto && p) ? this.read(world) : null
    if (w) {
      if (auto && p)
        for (const a of higher(w, p)) {
          this.lastAuto.add(a.id)
          if (!shown.has(a.id)) hide.add(a.id)
        }
      if (!remote && this.solo.size) {
        for (const a of w.all.values()) {
          if ((a.row.group || w.kinds.has(a.type)) && !this.solo.has(a.id) && a.type !== 'foundation') hide.add(a.id)
          if (this.solo.has(a.id)) {
            shown.add(a.id)
            hide.delete(a.id)
          }
        }
      }
      for (const id of hide) if (!w.all.has(id)) hide.delete(id)
    }
    this.effective = hide
    this.forced = w ? [...shown].filter((id) => w.all.has(id) && !hide.has(id)) : []
    if (!hide.size) return world
    const cells = []
    for (const c of world.cells) {
      if (!hide.has(c.id)) cells.push(c)
      else if (c.liquid && w.all.get(c.id)?.type === 'water') cells.push({ ...c, hideWater: true })
    }
    return { ...world, cells, items: world.items.filter((i) => !hide.has(i.id)) }
  }
}

export function paintCover(world, ids, name, type = 'auto', remove = false) {
  const label = String(name || '')
    .replace(/[<>\u0000-\u001f\u007f\u202a-\u202e]/g, '')
    .trim()
    .slice(0, 36)
  if (!remove && !label) return 0
  let count = 0
  const paint = (a) => {
    if (!ids.has(a.id)) return
    if (remove) {
      delete a.group
    } else {
      a.group = 'paint:' + label
      if (type !== 'auto') a.cover = type
    }
    count++
  }
  world.cells.forEach(paint)
  world.items.forEach(paint)
  return count
}

export function coverLabel(a) {
  const r = a.row
  return a.label + ' · ' + pos(r) + ' · ' + (r.openTop ? 'Underside ' : 'Height ') + n(a.y)
}
