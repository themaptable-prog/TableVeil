// Logical volumes are independent of their finite WebGL drawing proxies.
// A cell's X/Z is its horizontal centre. Slopes are two triangles meeting
// on the north-west/south-east diagonal, as in the terrain renderer.
import { heightAt } from './terrain.js'

export const lowerBound = (c) => (c.openBottom ? -Infinity : (c.base ?? Math.min(-1, c.y - 0.1)))
export const upperBound = (c, x = c.x, z = c.z) => (c.openTop ? Infinity : heightAt(c, x, z))
export const supportingSurface = (c, x = c.x, z = c.z) =>
  c.openTop ? null : c.liquid ? (Number.isFinite(c.level) ? c.level : c.y + 0.2) : heightAt(c, x, z)

// The same checks are used for a live edit and an imported world. Retain
// numeric references on open-ended solids so a DM can close them again.
export function validBounds(c) {
  if (!c || !Number.isFinite(c.y)) return false
  if (c.base !== undefined && !Number.isFinite(c.base)) return false
  if (c.openTop !== undefined && typeof c.openTop !== 'boolean') return false
  if (c.openBottom !== undefined && typeof c.openBottom !== 'boolean') return false
  if (c.level != null && !Number.isFinite(c.level)) return false
  if (c.corners != null && (!Array.isArray(c.corners) || c.corners.length !== 4 || !c.corners.every(Number.isFinite)))
    return false
  if (c.openTop && c.liquid) return false
  if (c.base !== undefined && !c.openBottom && !c.openTop && c.base >= c.y + (c.corners ? Math.min(...c.corners) : 0))
    return false
  return true
}

// Most large-world records contain only numbers and short strings. Copy
// those directly, retaining deep isolation for every nested appearance,
// face coating, corner array, attachment or custom design field.
function cloneRecord(row) {
  const next = { ...row }
  for (const k in row) {
    const v = row[k]
    if (v && typeof v === 'object') next[k] = structuredClone(v)
  }
  return next
}
export function cloneData(data) {
  if (
    data?.rev != null &&
    Array.isArray(data.cells) &&
    Array.isArray(data.items) &&
    data.cells.length + data.items.length >= 2000
  ) {
    const next = { ...data }
    for (const k in data) {
      if (k === 'cells' || k === 'items') next[k] = data[k].map(cloneRecord)
      else if (data[k] && typeof data[k] === 'object') next[k] = structuredClone(data[k])
    }
    return next
  }
  return structuredClone(data)
}

// Imported coordinates are limited to ±10,000. One numeric key avoids
// allocating coordinate strings for every column crossed by a sight ray.
const key = (x, z) => x * 65536 + z
const eps = 1e-6
const floors = new WeakMap()
function index(cells, fresh = false) {
  let saved = floors.get(cells)
  if (!fresh && saved?.length === cells.length) return saved.byCell
  const byCell = new Map()
  for (let n = 0; n < cells.length; n++) {
    const c = cells[n],
      k = key(Math.round(c.x), Math.round(c.z))
    let list = byCell.get(k)
    if (list) list.push(n)
    else byCell.set(k, [n])
  }
  floors.set(cells, { byCell, length: cells.length })
  return byCell
}
// A cap inside a taller block or sealed by an adjoining upper block
// cannot be used as a supporting surface or as a waypoint.
function exposedTop(c, cells, indices, x = c.x, z = c.z) {
  const y = supportingSurface(c, x, z)
  if (y === null || indices.length === 1) return y
  for (const j of indices) {
    const other = cells[j]
    if (other !== c && lowerBound(other) <= y + eps && upperBound(other, x, z) > y + eps) return null
  }
  return y
}
export function ground(w, x, z, y = Infinity) {
  const indices = index(w.cells).get(key(Math.round(x), Math.round(z)))
  if (!indices) return
  let best,
    height = -Infinity,
    score = Infinity
  for (const n of indices) {
    const c = w.cells[n]
    const top = exposedTop(c, w.cells, indices, x, z)
    if (top === null) continue
    if (y === Infinity) {
      if (top > height) {
        best = c
        height = top
      }
      continue
    }
    // Ground calls arrive either from a selected block's reference height
    // or from an actual hit on top of its ramp or fluid.
    const d = Math.min(Math.abs(c.y - y), Math.abs(top - y))
    if (d < score && (c.y <= y + 0.58 || top <= y + 0.58)) {
      best = c
      score = d
    }
  }
  return best
}
export function floor(w, x, z, y) {
  const c = ground(w, x, z, y)
  return c ? heightAt(c, x, z) : 0
}
// The part of one ray segment inside a single grid square is [a,b].
// Clip it to the solid's lower bound before testing the two top triangles.
// This catches even a paper-thin ceiling that fixed increments can miss.
function hits(c, from, dx, dy, dz, a, b) {
  const base = lowerBound(c)
  if (dy > eps) a = Math.max(a, (base + eps - from.y) / dy)
  else if (dy < -eps) b = Math.min(b, (base + eps - from.y) / dy)
  else if (from.y <= base + eps) return false
  if (a >= b) return false
  if (c.openTop) return true
  if (!c.corners) return from.y + dy * (dy < 0 ? b : a) < c.y - eps
  const under = (t) => from.y + t * dy < heightAt(c, from.x + dx * t, from.z + dz * t) - eps
  if (under(a) || under(b)) return true
  if (dx === dz) return false
  const diagonal = (c.x - c.z + from.z - from.x) / (dx - dz)
  return diagonal > a && diagonal < b && under(diagonal)
}
function hitsPiece(b, from, dx, dy, dz) {
  const x = from.x - b.x,
    z = from.z - b.z
  let lo = eps,
    hi = 1 - eps
  for (let k = 0; k < 3; k++) {
    const p = k === 0 ? x * b.cs - z * b.sn : k === 1 ? x * b.sn + z * b.cs : from.y - b.cy
    const q = k === 0 ? dx * b.cs - dz * b.sn : k === 1 ? dx * b.sn + dz * b.cs : dy
    const r = k === 0 ? b.hw : k === 1 ? b.hd : b.hh
    if (Math.abs(q) < 1e-8) {
      if (Math.abs(p) > r) return false
    } else {
      const a = (-r - p) / q,
        e = (r - p) / q
      lo = Math.max(lo, Math.min(a, e))
      hi = Math.min(hi, Math.max(a, e))
      if (lo > hi) return false
    }
  }
  return true
}
export function rayTest(cells, items, get, sizeOf) {
  // Always index the current host state. Cutaways and cosmetic hiding
  // in the viewport have no bearing on whether an eye can see a target.
  const columns = index(cells, true),
    solids = new Map(),
    wide = []
  let serial = 0
  for (const i of items) {
    const d = get(i.asset, i.pin)
    if (
      !d ||
      !(d.blocker ?? (d.kind === 'wall' || d.kind === 'roof' || d.shape === 'smoke' || d.shape === 'fog')) ||
      i.open ||
      i.angle >= 50 ||
      i.on === false ||
      d.shape === 'window' ||
      d.shape === 'railing'
    )
      continue
    const angle = ((i.rot || 0) * Math.PI) / 180,
      s = i.scale || 1,
      cs = Math.cos(angle),
      sn = Math.sin(angle)
    // A blocking prop follows its model centre and continuous rotation.
    // Its registered or overridden base is in local axes, before scale.
    const base = sizeOf?.(i, get)
    const width = base?.width ?? i.baseWidth ?? d.baseWidth ?? 1
    const depth = base?.depth ?? i.baseDepth ?? d.baseDepth ?? 1
    const hw = (d.kind === 'prop' ? 0.465 : 0.5) * width * (i.fixedBase ? 1 : s)
    const hd = (d.kind === 'wall' ? 0.1 : d.kind === 'prop' ? 0.45 : 0.5) * depth * (i.fixedBase ? 1 : s)
    const hh = ((d.height ?? (d.kind === 'prop' ? 2 : 1.5)) * s) / 2
    const block = { id: i.id, x: i.x, z: i.z, cs, sn, hw, hd, cy: i.y + hh, hh, tested: 0 }
    const rx = Math.abs(cs) * hw + Math.abs(sn) * hd,
      rz = Math.abs(sn) * hw + Math.abs(cs) * hd
    if (rx > 16 || rz > 16) {
      wide.push(block)
      continue
    }
    for (let x = Math.round(i.x - rx); x <= Math.round(i.x + rx); x++)
      for (let z = Math.round(i.z - rz); z <= Math.round(i.z + rz); z++) {
        const k = key(x, z),
          group = solids.get(k)
        if (group) group.push(block)
        else solids.set(k, [block])
      }
  }
  return (from, to, ignore) => {
    const dx = to.x - from.x,
      dy = to.y - from.y,
      dz = to.z - from.z
    for (const b of wide) if (b.id !== ignore && b.id !== from.id && hitsPiece(b, from, dx, dy, dz)) return false
    // Step exactly to the next grid line on either axis.
    let x = Math.round(from.x),
      z = Math.round(from.z)
    const sx = Math.sign(dx),
      sz = Math.sign(dz),
      stepX = dx ? Math.abs(1 / dx) : Infinity,
      stepZ = dz ? Math.abs(1 / dz) : Infinity
    let tx = dx ? (x + sx * 0.5 - from.x) / dx : Infinity,
      tz = dz ? (z + sz * 0.5 - from.z) / dz : Infinity
    // Integrate the submerged portion of each sight ray between the
    // waterline and bed. Camera opacity never changes the physical range.
    let t = 0,
      absorption = 0
    const length = Math.hypot(dx, dy, dz)
    serial++
    while (t < 1) {
      const next = Math.min(1, tx, tz),
        k = key(x, z),
        blocks = columns.get(k),
        obstacles = solids.get(k)
      if (blocks)
        for (let n = 0; n < blocks.length; n++) {
          const c = cells[blocks[n]]
          if (hits(c, from, dx, dy, dz, t, next)) return false
          if (c.liquid) {
            const level = supportingSurface(c)
            let a = t,
              b = next
            if (Math.abs(dy) < 1e-7) {
              if (from.y >= level) continue
            } else if (dy > 0) b = Math.min(b, (level - from.y) / dy)
            else a = Math.max(a, (level - from.y) / dy)
            if (b > a) {
              const clarity = Math.max(
                0.05,
                Math.min(1, c.clarity ?? (c.liquid === 'lava' ? 0.06 : c.liquid === 'acid' ? 0.18 : 0.64)),
              )
              absorption += ((b - a) * length) / (1 + 24 * clarity)
              if (absorption > 1) return false
            }
          }
        }
      if (obstacles)
        for (const b of obstacles) {
          if (b.tested === serial || b.id === ignore || b.id === from.id) continue
          b.tested = serial
          if (hitsPiece(b, from, dx, dy, dz)) return false
        }
      if (next >= 1) break
      if (tx === next) {
        x += sx
        tx += stepX
      }
      if (tz === next) {
        z += sz
        tz += stepZ
      }
      t = next
    }
    return true
  }
}
const neighbours = [
  [0, -1],
  [0, 1],
  [1, 0],
  [-1, 0],
]
const euclidean = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export function surfacePath(w, from, to) {
  const columns = index(w.cells)
  // Water is a second, independently pickable layer over the same slab.
  // If a marker endpoint is in the liquid, trace the surface leg over the
  // bed. Keep the exact initial and final offsets (e.g. a swimming piece).
  function submerged(p) {
    const ids = columns.get(key(Math.round(p.x), Math.round(p.z))) || []
    return ids.some((id) => {
      const c = w.cells[id]
      return c.liquid && !c.openTop && p.y < supportingSurface(c) - eps && p.y >= heightAt(c, p.x, p.z) - eps
    })
  }
  const traceBed = submerged(from) || submerged(to)
  const waypoint = (c) => (traceBed && c.liquid ? upperBound(c) : supportingSurface(c))
  function exposed(c, indices) {
    if (!traceBed || !c.liquid) return exposedTop(c, w.cells, indices)
    if (c.openTop) return null
    const y = waypoint(c)
    for (const j of indices) {
      const other = w.cells[j]
      if (other !== c && lowerBound(other) <= y + eps && upperBound(other, c.x, c.z) > y + eps) return null
    }
    return y
  }
  function near(p) {
    let index = -1,
      score = Infinity
    const indices = columns.get(key(Math.round(p.x), Math.round(p.z))) || []
    for (const n of indices) {
      const y = exposed(w.cells[n], indices)
      if (y === null) continue
      const d = Math.abs(y - p.y)
      if (d < score) {
        index = n
        score = d
      }
    }
    return index
  }
  const start = near(from),
    end = near(to)
  if (start < 0 || end < 0) return null
  const points = new Map()
  function point(i) {
    let p = points.get(i)
    if (!p) {
      const c = w.cells[i]
      p = { x: c.x, z: c.z, y: waypoint(c) }
      points.set(i, p)
    }
    return p
  }
  const goal = point(end),
    q = [],
    cost = new Map([[start, 0]]),
    prev = new Map(),
    done = new Set()
  // Binary heap keeps long, interactive marker previews responsive.
  function push(id, score) {
    let i = q.length
    q.push(null)
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (q[parent].score <= score) break
      q[i] = q[parent]
      i = parent
    }
    q[i] = { id, score }
  }
  function pop() {
    const u = q[0].id,
      tail = q.pop()
    let i = 0
    if (q.length) {
      while (i * 2 + 1 < q.length) {
        let child = i * 2 + 1
        if (child + 1 < q.length && q[child + 1].score < q[child].score) child++
        if (tail.score <= q[child].score) break
        q[i] = q[child]
        i = child
      }
      q[i] = tail
    }
    return u
  }
  push(start, euclidean(point(start), goal))
  while (q.length) {
    let u = pop()
    if (done.has(u)) continue
    if (u === end) {
      const result = [point(u)]
      while (prev.has(u)) {
        u = prev.get(u)
        result.push(point(u))
      }
      result.reverse()
      if (euclidean(result[0], from) > 0.01) result.unshift(from)
      if (euclidean(result.at(-1), to) > 0.01) result.push(to)
      return result
    }
    done.add(u)
    const a = point(u)
    for (const [dx, dz] of neighbours) {
      const indices = columns.get(key(a.x + dx, a.z + dz))
      if (!indices) continue
      for (const v of indices) {
        if (done.has(v)) continue
        const y = exposed(w.cells[v], indices)
        if (y === null || Math.abs(y - a.y) > 1.05) continue
        const b = point(v)
        // Do not transition through a deck to its upper floor.
        const low = a.y < y ? u : v,
          high = low === u ? v : u
        const c = w.cells[low]
        if (
          columns
            .get(key(c.x, c.z))
            .some(
              (j) =>
                j !== low &&
                lowerBound(w.cells[j]) <= point(high).y + eps &&
                upperBound(w.cells[j]) > point(low).y + eps,
            )
        )
          continue
        const value = cost.get(u) + euclidean(a, b)
        if (value < (cost.get(v) ?? Infinity)) {
          cost.set(v, value)
          prev.set(v, u)
          push(v, value + euclidean(b, goal))
        }
      }
    }
  }
  return null
}
