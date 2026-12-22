// Spatial anchors are evaluated against the current authorised scene.
// A terrain slab has two different landing heights in water. A deck and a
// suspended ceiling can also share the same horizontal square.
import { heightAt } from './terrain.js'
import { baseSize } from './footprints.js'

export const anchorChoices = [
  ['ground', 'Ground or deck'],
  ['fixed', 'Fixed altitude'],
  ['clearance', 'Above ground'],
  ['surface', 'Float on water'],
  ['depth', 'Below water'],
  ['bed', 'Bed'],
  ['ceiling', 'Suspended'],
]
export const waterChoices = [
  ['above', 'Above water'],
  ['through', 'Through surface'],
  ['under', 'Underwater'],
]
export const bedAt = (c, x = c.x, z = c.z) => heightAt(c, x, z)
const cap = (v) => Math.max(-5000, Math.min(5000, v))
const limited = (v, a, b) => Math.max(a, Math.min(v, b))
const nominal = (c) => (Number.isFinite(c.level) ? c.level : c.y + 0.2)
const below = (c) => (c.openBottom ? -Infinity : (c.base ?? Math.min(-1, c.y - 0.1)))
const sameColumn = (x, z) => Math.round(x) * 65536 + Math.round(z)
const cached = new WeakMap(),
  decks = new WeakMap()
const deckAssets = new Set('bridge bridge-rope dock sky-dock gangplank raft theatre-stage'.split(' '))
function deckList(items) {
  let rows = decks.get(items)
  if (!rows || rows.length !== items.length) {
    rows = { length: items.length, list: items.filter((i) => deckAssets.has(i.asset)) }
    decks.set(items, rows)
  }
  return rows.list
}
const isWet = (c, y) => !!(c.liquid && !c.openTop && nominal(c) > y + 0.001)
function column(cells, x, z) {
  let rows = cached.get(cells)
  if (!rows || rows.length !== cells.length) {
    const cols = new Map()
    rows = { length: cells.length, cols }
    cached.set(cells, rows)
    for (const c of cells) {
      const k = sameColumn(c.x, c.z)
      if (cols.has(k)) cols.get(k).push(c)
      else cols.set(k, [c])
    }
  }
  return rows.cols.get(sameColumn(x, z)) || []
}

export function waterTarget(t, view = 'above') {
  const c = t.cell
  if (!c) return t.y
  if (!c.liquid || c.openTop) return heightAt(c)
  const x = t.point?.x ?? c.x,
    z = t.point?.z ?? c.z
  const floor = heightAt(c, x, z)
  if (!isWet(c, floor) || view === 'through' || view === 'under' || c.hideWater || t.liquid === false) return floor
  return nominal(c)
}

// A contact below a bridge belongs to the cavity underneath the deck.
// Selecting the closest top below the piece keeps stacked layers independent.
export function verticalSpan(p, w) {
  const rows = column(w.cells, p.x, p.z)
  let c,
    overhead,
    bed = -Infinity,
    ceiling = Infinity
  const y = Number.isFinite(p.y) ? p.y : Infinity
  for (const row of rows) {
    const top = row.openTop ? Infinity : heightAt(row, p.x, p.z)
    if (Number.isFinite(top) && top <= y + 0.015 && top > bed) {
      bed = top
      c = row
    }
    const base = below(row)
    // A zero-drop fixture still belongs to the underside it touches.
    if (base >= y - 0.001 && base < ceiling) {
      ceiling = base
      overhead = row
    }
  }
  const wet = !!c && isWet(c, bed)
  const surface = wet ? Math.min(ceiling, nominal(c)) : bed
  const liquid = wet && surface > bed + 0.001 ? c.liquid : null
  let support = liquid && y >= surface - 0.015 ? surface : bed
  if (w.items && Number.isFinite(y) && (!liquid || y >= surface - 0.015)) {
    // Decks are scenery rather than terrain. The app treats a standard deck
    // as a walkable surface 0.16 grids above the model origin.
    for (const deck of deckList(w.items)) {
      if (deck.id === p.id) continue
      const dx = p.x - deck.x,
        dz = p.z - deck.z,
        a = ((deck.rot || 0) * Math.PI) / 180
      const scale = deck.scale || 1
      const span = baseSize(deck)
      const width = span.width * 0.5 + 0.015,
        length = span.depth * 0.5 + 0.015
      if (
        Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) > width * scale ||
        Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) > length * scale
      )
        continue
      const top = deck.y + 0.16 * scale
      if (top <= y + 0.015 && top > support) support = top
    }
  }
  return { cell: c, overhead, bed, surface, ceiling, support, liquid, depth: liquid ? surface - bed : 0 }
}

export function setAnchor(i, kind, w, offset) {
  const s = verticalSpan(i, w)
  let y = i.y,
    offsetY = 0
  const old = i.anchorMode === kind ? i.offsetY : undefined
  const off = (value) => (Number.isFinite(offset) ? offset : Number.isFinite(old) ? old : value)
  if (kind === 'ground') {
    if (!Number.isFinite(s.support)) return null
    y = s.support
  } else if (kind === 'ceiling') {
    if (!Number.isFinite(s.ceiling)) return null
    offsetY = limited(off(-1), Number.isFinite(s.support) ? Math.min(0, s.support - s.ceiling) : -5000, 0)
    y = s.ceiling + offsetY
  } else if (kind === 'clearance') {
    if (!Number.isFinite(s.support)) return null
    offsetY = limited(off(Math.max(1, i.y - s.support)), 0, 5000)
    y = s.support + offsetY
  } else if (['surface', 'depth', 'bed'].includes(kind)) {
    if (!s.liquid) return null
    if (kind === 'bed') y = s.bed
    else if (kind === 'surface') y = s.surface
    else {
      offsetY = limited(off(i.y < s.surface - 0.001 ? i.y - s.surface : -Math.min(1, s.depth / 2)), -s.depth, 0)
      y = s.surface + offsetY
    }
  } else if (kind !== 'fixed') return null
  return { anchorMode: kind, offsetY, y: cap(y) }
}

export function altitudeEdit(i, next, w) {
  const y = cap(next)
  const s = verticalSpan({ ...i, y }, w)
  if (i.anchorMode === 'clearance' && Number.isFinite(s.support))
    return { anchorMode: 'clearance', offsetY: y - s.support, y }
  if (i.anchorMode === 'ceiling' && Number.isFinite(s.ceiling))
    return { anchorMode: 'ceiling', offsetY: y - s.ceiling, y }
  if (i.anchorMode !== 'fixed' && s.liquid && y >= s.bed && y <= s.surface) {
    if (Math.abs(y - s.surface) < 0.001) return { anchorMode: 'surface', offsetY: 0, y }
    if (Math.abs(y - s.bed) < 0.001) return { anchorMode: 'bed', offsetY: 0, y }
    return { anchorMode: 'depth', offsetY: y - s.surface, y }
  }
  if (i.anchorMode !== 'fixed' && Math.abs(s.support - y) < 0.001) return { anchorMode: 'ground', offsetY: 0, y }
  return { anchorMode: 'fixed', offsetY: 0, y }
}

export function moveWithAnchor(i, p, w) {
  if (!i || !p) return p
  const mode = i.anchorMode
  if (mode === 'fixed') return { ...p, y: i.y }
  if (mode === 'ground' || mode == null) return p
  const s = verticalSpan({ ...i, ...p }, w)
  let y = p.y
  if (mode === 'ceiling') {
    y = Number.isFinite(s.ceiling) ? Math.max(s.support, s.ceiling + (i.offsetY ?? -1)) : i.y
  } else if (mode === 'clearance') y = p.y + (i.offsetY ?? 1)
  else if (s.liquid) {
    if (mode === 'surface') y = s.surface
    if (mode === 'depth') y = limited(s.surface + (i.offsetY ?? -1), s.bed, s.surface)
    if (mode === 'bed') y = s.bed
  }
  return { ...p, y: cap(y) }
}
export function landing(i, w, duration = 1) {
  const s = verticalSpan(i, w)
  if (!Number.isFinite(s.support) || s.support >= i.y - 0.001) return null
  return {
    y: s.support,
    offsetY: 0,
    anchorMode: s.liquid && s.support === s.surface ? 'surface' : s.liquid && s.support === s.bed ? 'bed' : 'ground',
    fallTime: limited(duration, 0.2, 8),
    fallID: crypto.randomUUID?.() || 'fall-' + Date.now(),
  }
}

export function heightSummary(i, w) {
  const s = verticalSpan(i, w)
  const n = (v) => +v.toFixed(3)
  const depth = s.liquid && i.y <= s.surface ? s.surface - i.y : null
  if (depth === 0) return 'Waterline · ' + n(s.depth) + ' deep'
  if (depth != null) return n(depth) + ' down · ' + n(depth * (w.unit ?? 5)) + ' ft · ' + n(s.depth) + ' deep'
  if (!Number.isFinite(s.support)) return 'Altitude ' + n(i.y) + ' · ' + n(i.y * (w.unit ?? 5)) + ' ft'
  const h = i.y - s.support
  return n(h) + ' above · ' + n(h * (w.unit ?? 5)) + ' ft'
}

// Resolve an edit against the original layer by ID. Columns can contain a
// bridge, a river, a cellar and a roof. Re-searching by the new elevation
// here would sometimes jump to a neighbouring storey. This function mutates
// only the caller's draft. The enclosing history operation owns the change.
export function followAnchors(before, after, ops) {
  const changed = new Map()
  for (const op of ops) {
    const c = op.old,
      next = op.next
    if (op.bucket !== 'cells' || !c || !next || c.x !== next.x || c.z !== next.z) continue
    if (
      c.y === next.y &&
      c.base === next.base &&
      c.openBottom === next.openBottom &&
      c.openTop === next.openTop &&
      c.level === next.level &&
      c.liquid === next.liquid &&
      JSON.stringify(c.corners) === JSON.stringify(next.corners)
    )
      continue
    changed.set(c.id, next)
  }
  if (!changed.size || !after.items.length) return false
  const original = new Map(before.items.map((i) => [i.id, i]))
  const children = new Map(),
    drift = new Map()
  let moved = false
  for (const i of after.items) {
    if (i.parent) {
      if (!children.has(i.parent)) children.set(i.parent, [])
      children.get(i.parent).push(i)
      continue
    }
    if (!i.anchorMode) continue
    const old = original.get(i.id)
    if (!old || i.x !== old.x || i.z !== old.z || old.anchorMode !== i.anchorMode) continue
    const s = verticalSpan(old, before),
      kind = i.anchorMode
    const c = changed.get(kind === 'ceiling' ? s.overhead?.id : s.cell?.id)
    if (!c) continue
    const bed = heightAt(c, i.x, i.z)
    const surface = isWet(c, bed) ? nominal(c) : bed
    let y
    if (kind === 'fixed') y = old.y
    else if (kind === 'ceiling' && !c.openBottom) y = below(c) + (i.offsetY ?? -1)
    else if (c.openTop) continue
    else if (kind === 'bed') y = bed
    else if (kind === 'surface') y = surface
    else if (kind === 'depth') y = limited(surface + (i.offsetY ?? -1), bed, surface)
    else if (kind === 'ground' || kind === 'clearance') {
      if (s.support > s.surface + 0.015) continue // independently placed deck
      y = (s.liquid && s.support === s.bed ? bed : surface) + (kind === 'ground' ? 0 : (i.offsetY ?? 1))
    }
    if (!Number.isFinite(y)) continue
    y = cap(y)
    if (i.y !== y) {
      moved = true
      i.y = y
    }
    drift.set(i.id, y - old.y)
  }
  // Linked equipment follows its carrier once, including nested assemblies.
  for (const [parent, dy] of drift) {
    for (const i of children.get(parent) || []) {
      const old = original.get(i.id)
      if (!old || old.parent !== i.parent || drift.has(i.id)) continue
      const y = cap(old.y + dy)
      if (i.y !== y) {
        moved = true
        i.y = y
      }
      drift.set(i.id, y - old.y)
    }
  }
  return moved
}

// Screen-space control remains reachable when the piece itself is too high,
// too small, or outside the current framing.
export function elevationDial(root, actions) {
  const el = document.createElement('div')
  el.id = 'elevationHandle'
  el.hidden = true
  el.tabIndex = 0
  el.setAttribute('role', 'slider')
  el.setAttribute('aria-label', 'Elevation. Drag up or down. Tap for anchors.')
  el.setAttribute('aria-valuemin', '-5000')
  el.setAttribute('aria-valuemax', '5000')
  el.style.cssText =
    'position:fixed;pointer-events:auto;touch-action:none;user-select:none;cursor:ns-resize;background:#103633f7;border:1px solid #dde9be44;box-shadow:0 5px 24px #09202445;width:56px;padding:7px 0;place-items:center;border-radius:17px;color:#ade9dc;text-align:center;font-size:10px;z-index:1;line-height:1.25;'
  const arrows =
    '<svg width="19" height="12" viewBox="0 0 19 12" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="m3 9 6.5-6 6.5 6"/></svg>'
  el.innerHTML =
    arrows +
    '<output style="display:block;color:#ffdc96;font-size:13px;font-weight:700;font-variant-numeric:tabular-nums"></output><span style="display:block;margin:1px 0 3px">Height</span>' +
    arrows.replace('<svg ', '<svg style="transform:rotate(180deg)" ')
  root.append(el)
  let item,
    hold = null
  const text = el.querySelector('output')
  function place() {
    if (!item) return
    const peer = document.getElementById('facing')
    const box = peer && !peer.hidden && peer.getBoundingClientRect()
    const tall = innerHeight > 630
    if (tall && innerWidth <= 820) {
      el.style.left = 'var(--m, 8px)'
      el.style.bottom =
        box && box.height ? 'calc(' + (innerHeight - box.top + 8) + 'px)' : 'calc(var(--bottom, 8px) + 274px)'
    } else {
      el.style.left = (box && box.width ? box.right + 8 : innerWidth <= 820 ? 103 : 125) + 'px'
      el.style.bottom =
        (box && box.height
          ? Math.max(8, innerHeight - box.bottom + (box.height - el.offsetHeight) * 0.5)
          : innerHeight < 530
            ? 60
            : 126) + 'px'
    }
  }
  function paint(y) {
    text.textContent = String(+y.toFixed(3))
    text.style.fontSize = text.textContent.length > 6 ? '10px' : '13px'
    el.setAttribute('aria-valuenow', String(y))
    el.setAttribute('aria-valuetext', String(+y.toFixed(3)) + ' grids')
  }
  function end(e, cancel = false) {
    if (!hold || (e?.pointerId != null && e.pointerId !== hold.pointer)) return
    const h = hold
    hold = null
    el.style.borderColor = '#dde9be44'
    actions.restore(h.i)
    if (!cancel) {
      if (h.y !== h.i.y) actions.commit(h.i, h.y)
      else if (!h.moved) actions.tap(h.i)
    }
    if (item) paint(item.y)
  }
  function show(i) {
    if (hold && (!i || i.id !== hold.i.id || i.x !== hold.i.x || i.z !== hold.i.z || i.y !== hold.i.y))
      end(null, true)
    item = i
    el.hidden = !item
    if (!item) return
    paint(hold?.y ?? i.y)
    if (hold) actions.preview(hold.i, hold.y)
    place()
    if (document.getElementById('facing')?.hidden) requestAnimationFrame(place)
  }
  el.addEventListener('pointerdown', (e) => {
    if (!item || hold || e.button !== 0) return
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    hold = { pointer: e.pointerId, i: item, start: e.clientY, y: item.y, moved: false }
    el.style.borderColor = '#ffdc96'
  })
  el.addEventListener('pointermove', (e) => {
    if (!hold || hold.pointer !== e.pointerId) return
    const dy = hold.start - e.clientY
    if (Math.abs(dy) < 5 && !hold.moved) return
    hold.moved = true
    const y = cap(hold.i.y + Math.round(dy / 6) / 8)
    if (y !== hold.y) {
      hold.y = y
      paint(y)
      actions.preview(hold.i, y)
    }
  })
  el.addEventListener('pointerup', (e) => end(e))
  for (const ev of ['pointercancel', 'lostpointercapture']) el.addEventListener(ev, (e) => end(e, true))
  el.addEventListener('keydown', (e) => {
    if (!item) return
    if (e.key === 'Escape') return end(null, true)
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      actions.tap(item)
      return
    }
    if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    actions.commit(item, cap(item.y + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 1 : 0.125)))
  })
  window.addEventListener('resize', place)
  window.addEventListener('blur', () => end(null, true))
  return { show, cancel: () => end(null, true) }
}
