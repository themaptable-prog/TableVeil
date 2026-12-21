import { composeLandscape, landscapes } from './scenery.js'
import { heightAt } from './terrain.js'
export const uid = () => crypto.randomUUID?.() || [Date.now(), Math.random()].join('-')
export const copy = (o) => structuredClone(o)
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z, (a.y || 0) - (b.y || 0))
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
export const cellKey = (c) => c.x + ',' + c.z
export const ground = (w, x, z, y = Infinity) =>
  w.cells
    .filter((c) => c.x === Math.round(x) && c.z === Math.round(z) && c.y <= y + 0.58)
    .sort((a, b) => b.y - a.y)[0]
export const floor = (w, x, z, y) => {
  let c = ground(w, x, z, y)
  return c ? heightAt(c, x, z) : 0
}
export const arenas = [
  ['Briarwater', 'grass', 'A riverside village with a mill, forest and bridge'],
  ['Blank grid', 'grass', 'An open square map'],
  ...landscapes.map(([name, mat, description]) => [name, mat, description]),
]
function rand(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
export function createWorld(index = 0, size = 17, name) {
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
  const used = new Set()
  function add(asset, x, z, scale = 1, rot = 0, more = {}) {
    if (Math.max(Math.abs(x), Math.abs(z)) > half + 0.3) return
    let role = asset === 'trap' ? 'trap' : 'object'
    w.items.push({ id: uid(), asset, x, z, y: floor(w, x, z), rot, scale, role, ...more })
    used.add(Math.round(x) + ',' + Math.round(z))
  }
  for (let z = -half; z <= half; z++)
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
export function sightWorld(w, get, focus = 'party') {
  let party = w.items.filter(
      (i) => i.role === 'pc' && !i.private && !i.hidden && (focus === 'party' || focus === i.id),
    ),
    shown = w.items.filter((i) => !i.private && !i.hidden)
  const empty = { ...w, cells: [], items: [] }
  if (!party.length) return empty
  let columns = new Map(),
    blocks = []
  for (const c of w.cells) {
    let k = cellKey(c)
    if (!columns.has(k)) columns.set(k, [])
    columns.get(k).push(c)
  }
  for (const i of shown) {
    let d = get(i.asset, i.pin)
    if (!d) continue
    if (
      (d.blocker ?? (d.kind === 'wall' || d.kind === 'roof' || ['smoke', 'fog'].includes(d.shape))) &&
      !(i.open || i.angle >= 50 || i.on === false || d.shape === 'window' || d.shape === 'railing')
    ) {
      let a = (i.rot * Math.PI) / 180 || 0,
        s = i.scale || 1
      blocks.push({
        ...i,
        cs: Math.cos(a),
        sn: Math.sin(a),
        hw: (d.kind === 'prop' ? 0.93 : 0.49) * s,
        hd: (d.kind === 'wall' ? 0.1 : d.kind === 'prop' ? 0.9 : 0.49) * s,
        hy: i.y + (d.height ?? (d.kind === 'prop' ? 2 : 1.5)) * s,
      })
    }
  }
  function clear(from, to, ignore) {
    let dx = to.x - from.x,
      dy = to.y - from.y,
      dz = to.z - from.z,
      n = Math.ceil(Math.hypot(dx, dy, dz) * 4)
    for (let j = 1; j < n; j++) {
      let u = j / n,
        x = from.x + u * dx,
        z = from.z + u * dz,
        y = from.y + dy * u
      for (let c of columns.get(Math.round(x) + ',' + Math.round(z)) || [])
        if (y < (c.corners ? heightAt(c, x, z) : c.y) - 0.02 && y > (c.base ?? -1)) return false
    }
    for (let b of blocks) {
      if (b.id === ignore || b.id === from.id) continue
      let x = from.x - b.x,
        z = from.z - b.z,
        lo = 0.001,
        hi = 0.999
      for (const [p, q, r] of [
        [x * b.cs - z * b.sn, dx * b.cs - dz * b.sn, b.hw],
        [x * b.sn + z * b.cs, dx * b.sn + dz * b.cs, b.hd],
        [from.y - (b.hy + b.y) / 2, dy, (b.hy - b.y) / 2],
      ]) {
        if (Math.abs(q) < 1e-8) {
          if (Math.abs(p) > r) {
            lo = 2
            break
          }
        } else {
          let a = (-r - p) / q,
            e = (r - p) / q
          lo = Math.max(lo, Math.min(a, e))
          hi = Math.min(hi, Math.max(a, e))
        }
      }
      if (lo <= hi) return false
    }
    return true
  }
  let sources = lights({ ...w, items: shown }, get)
  const eyes = party.map((i) => ({
    ...i,
    y: i.y + (i.pose === 'prone' ? 0.28 : ['kneel', 'sit'].includes(i.pose) ? 0.68 : 1) * i.scale,
  }))
  function can(p, id) {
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
  let cells = w.cells.filter(
      (c) => !c.private && can({ x: c.x, z: c.z, y: (c.liquid ? c.level : heightAt(c, c.x, c.z)) + 0.09 }, null),
    ),
    items = shown.filter(
      (i) =>
        (!i.invisible || eyes.every((e) => e.sight === 'true')) &&
        can({ x: i.x, z: i.z, y: i.y + (i.pose === 'prone' ? 0.22 : 0.68) * i.scale }, i.id),
    )
  return { ...w, cells, items }
}
export function surfacePath(w, a, b) {
  const map = new Map(),
    near = (i) => {
      let best,
        score = 1e9
      for (let c of map.get(Math.round(i.x) + ',' + Math.round(i.z)) || []) {
        let d = Math.abs(c.y - i.y)
        if (d < score) {
          score = d
          best = c
        }
      }
      return best
    }
  for (let c of w.cells) {
    let p = { x: c.x, y: c.liquid ? c.level : heightAt(c, c.x, c.z), z: c.z },
      k = cellKey(c)
    if (!map.has(k)) map.set(k, [])
    map.get(k).push(p)
  }
  let start = near(a),
    end = near(b)
  if (!start || !end) return null
  let q = [start],
    cost = new Map([[start, 0]]),
    prev = new Map()
  while (q.length) {
    q.sort((x, y) => cost.get(y) + dist(y, end) - cost.get(x) - dist(x, end))
    let u = q.pop()
    if (u === end) {
      let path = [u]
      while (prev.has(u)) {
        u = prev.get(u)
        path.unshift(u)
      }
      if (dist(path[0], a) > 0.01) path.unshift(a)
      if (dist(path.at(-1), b) > 0.01) path.push(b)
      return path
    }
    for (let [dx, dz] of [
      [0, -1],
      [0, 1],
      [1, 0],
      [-1, 0],
    ])
      for (let v of map.get(u.x + dx + ',' + (u.z + dz)) || []) {
        if (Math.abs(v.y - u.y) > 1.05) continue
        let t = cost.get(u) + dist(u, v)
        if (t < (cost.get(v) ?? Infinity)) {
          q.push(v)
          cost.set(v, t)
          prev.set(v, u)
        }
      }
  }
  return null
}
export function difference(a, b) {
  let out = []
  for (let bucket of ['cells', 'items']) {
    const lhs = new Map(a[bucket].map((i) => [i.id, i])),
      rhs = new Map(b[bucket].map((i) => [i.id, i]))
    for (const id of new Set([...lhs.keys(), ...rhs.keys()])) {
      let old = lhs.get(id) ?? null,
        next = rhs.get(id) ?? null
      if (!same(old, next)) out.push({ bucket, id, old, next })
    }
  }
  for (let id of ['weather', 'sun', 'ambient', 'azimuth', 'elevation', 'sunColor', 'unit', 'name', 'fog'])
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
  const out = { ...w },
    maps = { items: new Map(w.items.map((i) => [i.id, i])), cells: new Map(w.cells.map((i) => [i.id, i])) }
  for (const op of ops) {
    const { bucket, id, old, next } = force ? op : keepFacing(op, maps.items.get(op.id))
    if (bucket === 'settings') {
      if (!force && w[id] !== old) return null
      out[id] = next
    } else {
      const m = maps[bucket]
      if (!m || (!force && !same(m.get(id) ?? null, old))) return null
      next ? m.set(id, next) : m.delete(id)
    }
  }
  for (let b in maps) out[b] = Array.from(maps[b].values())
  return out
}
export const inverse = (ops) =>
  ops.map(({ bucket, id, old, next }) => ({ bucket, id, old: next, next: old })).reverse()
