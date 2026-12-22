// Topology and rasterisation are independent of the active camera and the editor UI.
const cardinal = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
]
const key = (x, z) => x + ',' + z
const equal = (a, b) => Math.abs(a - b) < 0.0001
const lower = (c) => (c.openBottom ? -Infinity : (c.base ?? Math.min(-1, c.y - 0.1)))
const layer = (c, face) => (face === 'bottom' ? lower(c) : face === 'top' && c.openTop ? Infinity : c.y)
function nearestLayer(layers, face, aim) {
  let best = null,
    distance = Infinity
  for (const c of layers) {
    const d = Math.abs(layer(c, face) - aim)
    if (d < distance) {
      best = c
      distance = d
    }
  }
  return best
}
const heights = (c) =>
  c.liquid ? [c.level, c.level, c.level, c.level] : (c.corners || [0, 0, 0, 0]).map((h) => c.y + h)
function plane(c, face) {
  if (face === 'bottom') return c.openBottom ? null : [0, 0, lower(c)]
  if (c.openTop) return null
  const [a, b, d, e] = heights(c)
  if (!equal(d, a + (b - a) + (e - a))) return null
  return [b - a, e - a, a - (b - a) * (c.x - 0.5) - (e - a) * (c.z - 0.5)]
}
function columns(cells) {
  const map = new Map()
  for (const c of cells) {
    const name = key(c.x, c.z)
    if (!map.has(name)) map.set(name, [])
    map.get(name).push(c)
  }
  return map
}
export function joinedFaces(cells, seed, face = 'top') {
  const stack = columns(cells),
    side = ['n', 'e', 's', 'w'].indexOf(face),
    reference = plane(seed, face)
  if (side < 0 && !reference) return [seed.id]
  const [nx, nz] = cardinal[side] || [0, 0]
  const strips = new Map()
  // Subtract the occupied intervals on the far side of the edge. A hovering
  // slab can hide the centre of a wall while leaving both ends connected.
  function stripsOf(c) {
    if (strips.has(c)) return strips.get(c)
    const h = heights(c)
    const bottom = lower(c),
      top = c.openTop ? Infinity : (h[side] + h[(side + 1) % 4]) * 0.5
    let bands = bottom < top ? [[bottom, top]] : []
    for (const n of stack.get(key(c.x + nx, c.z + nz)) || []) {
      const v = heights(n),
        lo = lower(n),
        hi = n.openTop ? Infinity : (v[(side + 2) % 4] + v[(side + 3) % 4]) * 0.5
      const remaining = []
      for (const [a, b] of bands) {
        if (lo >= b || hi <= a) remaining.push([a, b])
        else {
          if (a < lo) remaining.push([a, lo])
          if (b > hi) remaining.push([hi, b])
        }
      }
      bands = remaining
      if (!bands.length) break
    }
    strips.set(c, bands)
    return bands
  }
  function adjacent(a, b) {
    if (a.id === b.id) return false
    if (side < 0) {
      const p = plane(b, face)
      return !!p && p.every((v, i) => equal(v, reference[i]))
    }
    if ((a.x - b.x) * nx + (a.z - b.z) * nz !== 0) return false
    const tolerance = a.x === b.x && a.z === b.z ? -0.0001 : 0.0001
    return stripsOf(a).some(([lo, hi]) => stripsOf(b).some(([l, h]) => Math.min(hi, h) - Math.max(lo, l) > tolerance))
  }
  const seen = new Set([seed.id]),
    queue = [seed]
  for (let head = 0; head < queue.length; head++) {
    const a = queue[head]
    for (const [x, z] of side < 0
      ? cardinal
      : [
          [nz, nx],
          [-nz, -nx],
          [0, 0],
        ]) {
      for (const b of stack.get(key(x + a.x, z + a.z)) || []) {
        if (!seen.has(b.id) && adjacent(a, b)) {
          queue.push(b)
          seen.add(b.id)
        }
      }
    }
  }
  return [...seen]
}
export function rectangle(cells, start, end, face = start.openTop ? 'bottom' : 'top') {
  const ref = layer(start, face)
  const tiles = new Map()
  for (const c of cells) {
    if (
      c.x < Math.min(start.x, end.x) ||
      c.x > Math.max(start.x, end.x) ||
      c.z < Math.min(start.z, end.z) ||
      c.z > Math.max(start.z, end.z)
    )
      continue
    const name = key(c.x, c.z),
      other = tiles.get(name)
    if (c.id === start.id || c.id === end.id) tiles.set(name, c)
    else if (
      other?.id !== start.id &&
      other?.id !== end.id &&
      Number.isFinite(layer(c, face)) &&
      (!other || Math.abs(layer(c, face) - ref) < Math.abs(layer(other, face) - ref))
    )
      tiles.set(name, c)
  }
  return Array.from(tiles.values(), (c) => c.id)
}
// Resample at cell centres to avoid breaks in the trail during a fast swipe.
// On stacked floors the layer closest to the sampled height wins.
export function strokeTiles(cells, radius = 0, spacing = 1, shape = 'round', face = 'top') {
  const stack = columns(cells),
    covered = new Map(),
    minDistance = spacing * spacing
  const used = new Set()
  function tooClose(c) {
    if (spacing <= 1) return false
    for (let dz = 1 - spacing; dz < spacing; dz++)
      for (let dx = 1 - spacing; dx < spacing; dx++) {
        if (dx * dx + dz * dz < minDistance && used.has(key(c.x + dx, c.z + dz))) return true
      }
    return false
  }
  let last = null
  function add(x, z, y, exact) {
    for (let dz = -radius; dz <= radius; dz++)
      for (let dx = -radius; dx <= radius; dx++) {
        if (shape === 'round' && dx * dx + dz * dz > radius * radius + 0.01) continue
        const layers = stack.get(key(x + dx, z + dz))
        if (!layers) continue
        const c = dx === 0 && dz === 0 && exact ? exact : nearestLayer(layers, face, y)
        if (!c || !Number.isFinite(layer(c, face)) || covered.has(c.id) || tooClose(c)) continue
        covered.set(c.id, c)
        if (spacing > 1) used.add(key(c.x, c.z))
      }
  }
  return {
    covered,
    sample(c) {
      if (!c) {
        last = null
        return false
      }
      const size = covered.size,
        at = layer(c, face)
      if (last) {
        const dx = c.x - last.x,
          dz = c.z - last.z,
          n = Math.max(Math.abs(dx), Math.abs(dz))
        for (let j = 1; j < n; j++)
          add(
            last.x + Math.round((j * dx) / n),
            last.z + Math.round((j * dz) / n),
            layer(last, face) + (j * (at - layer(last, face))) / n,
          )
      }
      add(c.x, c.z, at, c)
      last = c
      return covered.size > size
    },
  }
}
// Dial input is relative to the initial grab position so tapping a character
// never silently sets a different heading. Keep capture across network updates.
export function facingDial(element, callbacks) {
  const out = element.querySelector('output')
  let drag = null,
    model = null
  function paint(angle, slow = false) {
    angle = ((Math.round(angle) % 360) + 360) % 360
    out.textContent = angle + '°'
    element.style.setProperty('--angle', -angle + 'deg')
    element.classList.toggle('limited', slow)
    element.setAttribute('aria-valuenow', angle)
    element.setAttribute('aria-valuetext', angle + ' degrees' + (slow ? ', reduced rate' : ''))
  }
  function move(value) {
    let result = callbacks.move(drag.id, drag.angle, value)
    if (!result) return
    drag.angle = result.angle
    drag.changed = true
    paint(drag.angle, result.slow)
  }
  function end(cancel = false) {
    if (!drag) return
    const old = drag
    drag = null
    if (old.changed) callbacks.finish(old.id, old.angle, cancel)
    element.classList.remove('turning')
  }
  const angleAt = (e, rect) =>
    (Math.atan2(e.clientX - rect.left - rect.width / 2, e.clientY - rect.top - rect.height / 2) * 180) / Math.PI
  element.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || !model || drag) return
    const rect = element.getBoundingClientRect()
    drag = {
      id: model.id,
      rect,
      angle: model.rot || 0,
      start: model.rot || 0,
      from: angleAt(e, rect),
      pointer: e.pointerId,
    }
    element.setPointerCapture(e.pointerId)
    element.classList.add('turning')
    e.preventDefault()
  })
  element.addEventListener('pointermove', (e) => {
    if (e.pointerId !== drag?.pointer) return
    const r = drag.rect
    if (Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < 8) return
    move(drag.start + angleAt(e, r) - drag.from)
  })
  element.addEventListener('pointerup', (e) => {
    if (drag?.pointer === e.pointerId) end()
  })
  for (const type of ['lostpointercapture', 'pointercancel'])
    element.addEventListener(type, (e) => {
      if (drag?.pointer === e.pointerId) end(true)
    })
  element.addEventListener('keydown', (e) => {
    if (!model || drag || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    drag = { id: model.id, angle: model.rot || 0 }
    move(drag.angle + (['ArrowLeft', 'ArrowUp'].includes(e.key) ? 1 : -1) * (e.shiftKey ? 45 : 5))
    end()
  })
  window.addEventListener('blur', () => end(true))
  return {
    show(piece, slow = false) {
      if (drag && piece?.id !== drag.id) end(true)
      model = piece
      element.hidden = !piece
      if (piece && !drag) paint(piece.rot || 0, slow)
    },
    get active() {
      return drag
    },
  }
}
