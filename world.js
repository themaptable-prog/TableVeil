import { aldermere, vesper } from './settlements.js'
import { eightfold } from './eightfold.js'
import { layerDemos } from './layer-demos.js'
import { composeMountain } from './deep-mountain.js'
import { layerTest, visibleSkin } from './strata.js'
import {
  cloneData,
  validBounds,
  lowerBound,
  upperBound,
  supportingSurface,
  ground,
  floor,
  rayTest,
  surfacePath,
} from './volume.js'
import { composeLandscape, landscapes } from './scenery.js'
import { composeValley } from './valley.js'
import { baseSize } from './footprints.js'
export const uid = () => crypto.randomUUID?.() || [Date.now(), Math.random()].join('-')
export const copy = cloneData
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z, (a.y || 0) - (b.y || 0))
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
export const cellKey = (c) => c.x + ',' + c.z
export { validBounds, lowerBound, upperBound, supportingSurface, ground, floor, surfacePath }
const builtWorlds = [
  ...layerDemos,
  { name: 'Aldermere', mat: 'meadow', description: 'Six buildings around a hill temple, a lakeshore and a working forest', compose: aldermere },
  { name: 'The Eightfold Gate', mat: 'shale', description: 'A mountainside trail to eight dungeon floors with sixteen rooms each', compose: eightfold },
  { name: 'Vesper-on-the-Weir', mat: 'paving', description: 'A walled river city of 100 buildings, four watchtowers and a hill keep', compose: vesper },
]
export const arenas = [
  ['Briarwater', 'grass', 'A riverside village with a mill, forest and bridge'],
  ['Blank grid', 'grass', 'An open grid of any supported size'],
  ...landscapes.map(([name, mat, description]) => [name, mat, description]),
  [
    'Copperleaf Valley',
    'grass',
    '100 × 100 · 10,000 blocks and 5,200 pieces, with a village, orchard and river crossings',
  ],
  ['Deep Mountain', 'granite', 'Two sloping passages, a flooded vault and a dragon above the lake'],
  ...builtWorlds.map(({ name, mat, description }) => [name, mat, description]),
]
export const largeWorldIndex = 2 + landscapes.length
function rand(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
export function createWorld(index = 0, size = 17, name, depth = size) {
  size = Math.min(100, Math.max(9, Math.floor(Number(size) || 17)))
  depth = index === 1 ? Math.min(100, Math.max(9, Math.floor(Number(depth) || size))) : size
  let [title, mat] = arenas[index],
    r = rand(4256 + index),
    half = Math.floor(size / 2),
    w = {
      id: uid(),
      name: name || title,
      rev: 1,
      cells: [],
      items: [],
      unit: 5,
      weather: 'clear',
      ambient: 0.85,
      sun: 1,
      azimuth: 135,
      elevation: 47,
      sunColor: '#ffedcf',
      fog: 0.1,
    }
  if (index === largeWorldIndex) return composeValley(w, r)
  if (index === largeWorldIndex + 1) return composeMountain(w, r)
  const demo = builtWorlds[index - largeWorldIndex - 2]
  if (demo) return demo.compose(w, r)
  const used = new Set()
  function add(asset, x, z, scale = 1, rot = 0, more = {}) {
    if (Math.max(Math.abs(x), Math.abs(z)) > half + 0.3) return
    let role = asset === 'trap' ? 'trap' : 'object'
    w.items.push({ id: uid(), asset, x, z, y: floor(w, x, z), rot, scale, role, ...more })
    used.add(Math.round(x) + ',' + Math.round(z))
  }
  const north = index === 1 ? -Math.floor(depth / 2) : -half,
    south = index === 1 ? Math.ceil(depth / 2) - 1 : half
  for (let z = north; z <= south; z++)
    for (let x = -half; x <= half; x++) {
      const c = { id: 'c' + x + '_' + z, x, z, y: 0, mat }
      if (index === 0) {
        const river = Math.abs(x - 1 - Math.round(Math.sin((z - 1) * 0.5) * 0.86)) <= 1
        if (river) Object.assign(c, { y: -0.62, mat: 'sand', liquid: 'water', level: -0.11, flow: 0 })
        else {
          const edge = Math.max(Math.abs(z), Math.abs(x))
          if (z === 1 || (z === 2 && x <= -1) || (x === -3 && z < 1) || (x === 4 && z <= 1))
            c.mat = (x + z) % 4 ? 'dirt' : 'gravel'
          else if (edge > 5) {
            c.y = (edge - 5) * 0.42 + (r() > 0.62 ? 0.25 : 0)
            c.mat = c.y > 1.1 ? 'moss' : 'grass-6'
          } else if (r() > 0.73) c.mat = 'grass-6'
        }
      }
      w.cells.push(c)
    }
  if (index === 0) {
    add('bridge', 1, 1, 1, 0, { y: 0 })
    add('mill', 3.75, -2.8, 1.37, -15)
    add('cottage', -4.75, -2.75, 1.28, 18)
    add('house', -1.35, -5.3, 1.15, -12)
    add('well', -4.6, 0, 0.84)
    add('stall', -2.5, -1.18, 1.1, 5)
    add('cart', -5, 2.4, 0.83, 22)
    add('barrel', -3.58, -1, 0.82)
    add('crate', -2.05, -0.22, 0.6, 9)
    add('lamp', -1.83, 2.26, 0.98)
    add('streetlight', 3.09, 0.36, 0.8)
    add('sign', -1.5, 0.41, 0.9)
    add('fence', -4.4, 3.45, 1.22)
    add('fence', -5.6, 3.45, 1.22)
    add('oak', -5.85, 4.6, 1.1)
    add('tent', 4.7, 3.45, 1.08, -25)
    add('firepit', 3.6, 2.95, 0.8)
    add('fire', 3.6, 2.95, 0.64)
    add('guardian', 5.6, 0.34, 1.05, -51, { role: 'monster', name: 'Stone warden' })
    add('trap', 4, 1, 0.8, 0, { private: true, name: 'Tripwire' })
    for (let i = 0; i < 94; i++) {
      let x = r() * 16 - 8,
        z = r() * 16 - 8,
        c = ground(w, x, z)
      if (
        !c ||
        c.liquid ||
        used.has(cellKey(c)) ||
        c.mat === 'dirt' ||
        Math.abs(z - 1) < 1.4 ||
        Math.max(Math.abs(x), Math.abs(z)) < 5.6
      )
        continue
      let a = r()
      add(
        a < 0.4 ? 'pine' : a < 0.6 ? 'oak' : a < 0.73 ? 'rock' : a < 0.87 ? 'bush' : 'birch',
        x,
        z,
        (0.58 + r() * 0.78) * (z > 4 ? 0.8 : 1),
        r() * 360,
      )
    }
    for (let i = 0; i < 46; i++) {
      let x = r() * 11 - 5.5,
        z = r() * 11 - 5.5,
        c = ground(w, x, z)
      if (!c || c.liquid || used.has(cellKey(c)) || !c.mat.startsWith('grass')) continue
      add(['flower', 'rock', 'fern', 'bush'][i % 4], x, z, 0.36 + r() * 0.47, r() * 360)
    }
    add('knight', -2, 1, 1.13, 48, { role: 'pc', name: 'Bryn', sight: 'normal' })
    add('ranger', -1, 2, 1.14, 28, { role: 'pc', name: 'Ash', sight: 'low' })
  } else if (index !== 1) composeLandscape(w, index, half, r, uid)
  // Existing recipes are centred on a single tile, so trim their extra
  // positive edge on even boards after each recipe has finished composing.
  if (size % 2 === 0) {
    w.cells = w.cells.filter((c) => c.x < half && c.z < Math.ceil(depth / 2))
    w.items = w.items.filter((i) => Math.round(i.x) < half && Math.round(i.z) < half)
  }
  // Materialise the legacy default when creating a map, so moving a new
  // block never infers a different thickness from its new altitude.
  for (const c of w.cells) c.base ??= lowerBound(c)
  return w
}
export function lights(w, get) {
  let out = []
  for (const i of w.items) {
    let d = get(i.asset, i.pin)
    if (!d || i.on === false) continue
    let held = ['torch', 'lantern'].includes(get(i.weapon || d.weapon)?.shape)
    if (held) d = get(i.weapon || d.weapon)
    if (d?.kind === 'light' || d?.shape === 'fire')
      out.push({
        ...i,
        y: i.y + (held ? 0.85 : (d.lightHeight ?? 1.1)) * (i.scale || 1),
        range: i.range ?? d.range ?? 4,
        intensity: i.intensity ?? d.intensity ?? 1,
        tint: i.lightColor || d.lightColor || i.color || d.color,
        falloff: i.falloff ?? d.falloff ?? 2,
        spread: i.spread ?? d.spread ?? 360,
      })
  }
  return out
}
export function canSeePoint(w, get, focus, p) {
  if (!p || ![p.x, p.y, p.z].every(Number.isFinite)) return false
  return sightWorld(w, get, focus, p) === true
}
export function sightWorld(w, get, focus = 'party', target = null, scope = 'world') {
  let party = w.items.filter(
      (i) => i.role === 'pc' && !i.private && !i.hidden && (focus === 'party' || focus === i.id),
    ),
    shown = w.items.filter((i) => !i.private && !i.hidden)
  const empty = { ...w, cells: [], items: [] }
  delete empty.encounter
  delete empty.atlas
  delete empty.roster
  if (!party.length) return empty
  const permitted = layerTest(w, party)
  const clear = rayTest(w.cells, shown, get, baseSize)
  let sources = lights({ ...w, items: shown }, get)
  const eyes = party.map((i) => ({
    ...i,
    y:
      i.y +
      (i.pose === 'prone'
        ? 0.28
        : ['swim', 'dive', 'swim-up', 'sink', 'tread', 'float'].includes(i.pose)
          ? 0.32
          : ['kneel', 'sit'].includes(i.pose)
            ? 0.68
            : 1) *
        (i.scale || 1),
  }))
  function can(p, id) {
    if (!(party.length === 1 && id === party[0].id) && !permitted(p)) return false
    return eyes.every((e) => {
      let n = dist(e, p)
      if (e.id === id) return true
      if (n > (e.sightRange || 40) || !clear(e, p, id)) return false
      if (e.sight === 'true' || n < 1.7 || w.ambient + w.sun * 0.6 >= 0.32) return true
      if (e.sight === 'dark' && n <= 12) return true
      return sources.some((l) => {
        const distance = dist(l, p)
        if (l.intensity <= 0 || distance > l.range * (e.sight === 'low' ? 2 : 1)) return false
        if (l.spread < 355 && distance > 0.1) {
          const angle = ((l.rot || 0) * Math.PI) / 180,
            alignment =
              ((p.x - l.x) * Math.sin(angle) + (p.z - l.z) * Math.cos(angle) - 0.5 * (p.y - l.y)) /
              (Math.sqrt(1.25) * distance)
          if (alignment < Math.cos((l.spread * Math.PI) / 360)) return false
        }
        return clear(l, p, id)
      })
    })
  }
  if (target) {
    // Test the requested point, nudged toward the eye so a marker on
    // a visible wall or underside need not live inside the solid itself.
    const eye = eyes[0],
      len = Math.max(0.1, dist(eye, target))
    const p = {
      x: target.x + ((eye.x - target.x) * 0.04) / len,
      z: target.z + ((eye.z - target.z) * 0.04) / len,
      y: target.y + ((eye.y - target.y) * 0.04) / len,
    }
    const piece = shown.find((i) => dist(i, target) < 0.08 && (!i.invisible || eye.sight === 'true'))
    return can(p, piece?.id)
  }
  // A lower room needs its ceiling even when the upper floor is out of sight.
  // A wall with no top has no horizontal surface to target. Probe a visible
  // point on the near face at eye height instead.
  function visibleCell(c) {
    if (c.private || c.hidden) return false
    const top = supportingSurface(c),
      bottom = lowerBound(c)
    const floorVisible =
      top !== null &&
      (can({ x: c.x, z: c.z, y: top + 0.09 }, null) ||
        (c.liquid &&
          eyes.some((e) => e.y < top) &&
          can({ x: c.x, z: c.z, y: Math.max(c.y + 0.065, Math.min(top - 0.05, eyes[0].y)) }, null)))
    const roofVisible =
      !floorVisible &&
      Number.isFinite(bottom) &&
      eyes.some((e) => e.y < bottom) &&
      can({ x: c.x, z: c.z, y: bottom - 0.035 }, null)
    const sides = []
    for (const e of eyes) {
      const dx = e.x - c.x,
        dz = e.z - c.z,
        extent = Math.max(Math.abs(dx), Math.abs(dz))
      if (extent <= 0.5 || e.y < bottom || (!c.openTop && e.y > top)) continue
      const t = 0.501 / extent
      if (can({ x: c.x + dx * t, z: c.z + dz * t, y: e.y }, null)) {
        const side = Math.abs(dx) > Math.abs(dz) ? (dx < 0 ? 'w' : 'e') : dz < 0 ? 'n' : 's'
        if (!sides.includes(side)) sides.push(side)
      }
    }
    return (
      (floorVisible || roofVisible || sides.length) &&
      visibleSkin(c, floorVisible, roofVisible, sides, eyes[0])
    )
  }
  // Directory queries still test every blocker and light but need no terrain projection.
  const cells = []
  if (scope !== 'monsters' && scope !== 'actors')
    for (const c of w.cells) {
      const skin = visibleCell(c)
      if (skin) cells.push(skin)
    }
  const items = shown.filter(
    (i) =>
      (scope !== 'monsters' || i.role === 'monster') &&
      (scope !== 'actors' || ['pc', 'npc', 'monster'].includes(i.role)) &&
      (!i.invisible || eyes.every((e) => e.sight === 'true')) &&
      can({ x: i.x, z: i.z, y: i.y + (i.pose === 'prone' ? 0.22 : 0.68) * (i.scale || 1) }, i.id),
  )
  return { ...empty, cells, items }
}
// Most edits leave the rows in order. Walk the matching prefix directly
// and allocate maps only for a suffix that gained or lost a row. Nested
// fields (faces and corners, for example) still compare by value.
function sameRow(a, b) {
  if (a === b) return true
  if (!a || !b) return false
  let n = 0
  for (const k in a) {
    n++
    if (a[k] === undefined && !Object.hasOwn(b, k)) return same(a, b)
    if (a[k] !== b[k] && !same(a[k], b[k])) return false
  }
  for (const k in b) n--
  return n === 0 || same(a, b)
}
export function difference(a, b) {
  let out = []
  for (let bucket of ['cells', 'items']) {
    const before = a[bucket],
      after = b[bucket]
    if (before === after) continue
    let p = 0
    while (p < before.length && p < after.length && before[p].id === after[p].id) {
      const old = before[p],
        next = after[p]
      if (!sameRow(old, next)) out.push({ bucket, id: old.id, old, next })
      p++
    }
    if (p === before.length && p === after.length) continue
    const rhs = new Map()
    for (let j = p; j < after.length; j++) rhs.set(after[j].id, after[j])
    for (let j = p; j < before.length; j++) {
      const old = before[j],
        id = old.id,
        next = rhs.get(id) ?? null
      if (!sameRow(old, next)) out.push({ bucket, id, old, next })
      rhs.delete(id)
    }
    for (const [id, next] of rhs) out.push({ bucket, id, old: null, next })
  }
  for (let id of ['weather', 'sun', 'ambient', 'azimuth', 'elevation', 'sunColor', 'unit', 'name', 'fog', 'skyTime', 'moonDay'])
    if (a[id] !== b[id]) out.push({ bucket: 'settings', id, old: a[id], next: b[id] })
  return copy(out)
}
// Facing changes are independent of a DM's move or other unrelated edit.
// Preserve the live facing for both the edit and its inverse. Any other
// difference still goes through the normal conflict check.
export function keepFacing(op, current) {
  const { old, next } = op
  if (
    op.bucket !== 'items' ||
    current?.role !== 'pc' ||
    old?.role !== 'pc' ||
    next?.role !== 'pc' ||
    old.rot === current.rot ||
    old.rot !== next.rot ||
    !same({ ...old, rot: current.rot }, current)
  )
    return op
  return { ...op, old: current, next: { ...next, rot: current.rot } }
}
export function patch(w, ops, force = false) {
  // An item-only edit cannot affect the floor index. Keep untouched
  // arrays by reference so the renderer can also reuse its terrain.
  const out = { ...w },
    maps = Object.create(null)
  for (const op of ops) {
    const { bucket, id } = op
    if (bucket === 'settings') {
      if (!force && w[id] !== op.old) return null
      out[id] = op.next
    } else {
      if (bucket !== 'items' && bucket !== 'cells') return null
      const m = (maps[bucket] ??= new Map(w[bucket].map((i) => [i.id, i])))
      const current = m.get(id) ?? null
      const { old, next } = force ? op : keepFacing(op, current)
      if (!force && !same(current, old)) return null
      next ? m.set(id, next) : m.delete(id)
    }
  }
  for (let b in maps) out[b] = Array.from(maps[b].values())
  return out
}
export const inverse = (ops) =>
  ops.map(({ bucket, id, old, next }) => ({ bucket, id, old: next, next: old })).reverse()
