import { Vector3 } from './vendor/three.js'

// Actor rows come from the current seat's live roster. Remembered rows have
// no position and never enter this list, even if a local preference names one.
export function bearingTargets(map, options) {
  const targets = new Map()
  const add = (key, p, style, name) => {
    if (![p?.x, p?.y, p?.z].every(Number.isFinite)) return
    let row = targets.get(key)
    if (!row) targets.set(key, (row = { key, p, name, styles: [] }))
    row.styles.push(style)
  }
  const watched = new Set(options.watched)
  const encounter = new Set(options.order)
  for (const actor of options.actors.values()) {
    if (options.turn && options.current === actor.id) add(actor.id, actor, 'turn', options.name(actor))
    if (actor.role === 'pc' && watched.has(actor.id)) add(actor.id, actor, 'tracked', options.name(actor))
    if (options.group === 'all' || (options.group === 'encounter' && encounter.has(actor.id)))
      add(actor.id, actor, 'creature', options.name(actor))
  }
  if (options.selection) {
    const pick = options.pick
    const id = pick?.itemId || (!pick && options.selected)
    if (id) {
      const item = map.items.find((i) => i.id === id) || options.actors.get(id)
      if (item && (!['npc', 'pc', 'monster'].includes(item.role) || options.actors.has(id)))
        add(id, item, 'selection', options.name(item))
    } else if (pick && map.cells.some((c) => c.id === pick.cellId)) {
      add('point/' + pick.cellId, pick, 'selection', 'Selected point')
    }
  }
  return [...targets.values()].sort((a, b) => priority(b) - priority(a))
}

const priority = (row) =>
  row.styles.includes('selection')
    ? 3
    : row.styles.includes('turn')
      ? 2
      : row.styles.includes('tracked')
        ? 1
        : 0
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
export function makeBearings(canvas, invalidate) {
  const root = document.createElement('div')
  root.className = 'map-bearings'
  root.setAttribute('aria-hidden', 'true')
  canvas.after(root)
  const p = new Vector3(),
    nodes = new Map()
  let bounds
  const changed = () => {
    bounds = null
    invalidate()
  }
  // Panel changes can happen while the camera is perfectly still.
  const observe = new MutationObserver(changed)
  for (const id of ['panel', 'hud', 'curtain', 'lobby']) {
    const el = document.getElementById(id)
    if (el)
      observe.observe(el, {
        attributes: true,
        childList: true,
        subtree: true,
        attributeFilter: ['hidden', 'class', 'open'],
      })
  }
  let organiser
  const resize = new ResizeObserver(changed)
  resize.observe(canvas)
  if (document.getElementById('panel')) resize.observe(document.getElementById('panel'))
  function usable() {
    const element = document.getElementById('encounter')
    if (element && element !== organiser) {
      organiser = element
      observe.observe(element, { attributes: true, attributeFilter: ['hidden', 'class'] })
      resize.observe(element)
    }
    const box = canvas.getBoundingClientRect()
    let left = box.left + 14,
      right = box.right - 14,
      top = box.top + 18,
      bottom = box.bottom - 18
    const panel = document.getElementById('panel')?.getBoundingClientRect()
    if (panel?.width && panel.height) {
      if (panel.width > box.width * 0.76) bottom = Math.min(bottom, panel.top - 13)
      else right = Math.min(right, panel.left - 13)
    }
    for (const el of document.querySelectorAll('#hud .float,#hud .dock,#encounter,.cut-depth')) {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height || (r.width >= box.width * 0.98 && r.height >= box.height * 0.98)) continue
      if (el.matches('.enc-drawer') && r.height > box.height * 0.65 && r.width < box.width * 0.75) {
        if (r.left < box.left + 25) left = Math.max(left, r.right + 12)
        else right = Math.min(right, r.left - 12)
      } else if (el.matches('.leftbar')) left = Math.max(left, r.right + 11)
      else if (el.matches('.rightbar,.cut-depth')) right = Math.min(right, r.left - 11)
      else if (r.top < box.top + 50 || (el.matches('#encounter') && r.top < box.top + box.height * 0.3))
        top = Math.max(top, r.bottom + 10)
      else if (r.bottom > box.bottom - 35) bottom = Math.min(bottom, r.top - 10)
    }
    return { left, right, top, bottom, box }
  }
  function clear() {
    root.replaceChildren()
    nodes.clear()
  }
  return {
    clear,
    draw(rows, camera, grid, focus, floor, items, cells, locate) {
      if (!rows?.length) {
        if (nodes.size) clear()
        return
      }
      const { left, right, top, bottom, box } = (bounds ||= usable())
      const keep = new Set(),
        placed = []
      const origin = grid.find(focus, true)
      if (right - left > 32 && bottom - top > 25)
        for (const row of rows) {
          const pos = locate(row) || row.p
          p.set(pos.x, pos.y, pos.z).applyMatrix4(camera.matrixWorldInverse)
          const behind = p.z >= 0
          const z = Math.max(0.001, Math.abs(p.z))
          const x = box.left + (box.width * (1 + (p.x * camera.projectionMatrix.elements[0]) / z)) / 2
          const y = box.top + (box.height * (1 - (p.y * camera.projectionMatrix.elements[5]) / z)) / 2
          const room = grid.find(row.p, true)
          const delta = room && origin ? room.lo - (floor ?? origin.lo) : 0
          const clipped = row.p.cellId ? !cells.has(row.p.cellId) : !items.has(row.key)
          const level =
            Math.abs(delta) > 0.5 && (clipped || Math.hypot(row.p.x - focus.x, row.p.z - focus.z) < 1.5)
          const outside = behind || x < left || x > right || y < top || y > bottom
          if (!outside && !level) continue
          let px = x,
            py = y,
            angle = 0
          if (outside) {
            const cx = (left + right) / 2,
              cy = (top + bottom) / 2
            let dx = x - cx,
              dy = y - cy
            if (behind && Math.abs(p.x) + Math.abs(p.y) < 0.001) {
              dx = 0
              dy = 1
            }
            const scale =
              1 / Math.max(0.00001, Math.abs(dx) / ((right - left) / 2), Math.abs(dy) / ((bottom - top) / 2))
            px = clamp(cx + dx * scale, left, right)
            py = clamp(cy + dy * scale, top, bottom)
            angle = (Math.atan2(dy, dx) * 180) / Math.PI
          }
          // Keep the active turn and selection legible when a group is together.
          const nearby = placed.find((other) => Math.hypot(other.x - px, other.y - py) < 21)
          if (nearby) {
            nearby.count++
            nearby.node.dataset.extra = '+' + nearby.count
            continue
          }
          let el = nodes.get(row.key)
          if (!el) {
            el = document.createElement('span')
            el.className = 'map-bearing'
            const arrow = document.createElement('i'),
              symbol = document.createElement('b'),
              height = document.createElement('small')
            el.append(arrow, symbol, height)
            root.append(el)
            nodes.set(row.key, el)
          }
          placed.push({ x: px, y: py, count: 0, node: el })
          delete el.dataset.extra
          keep.add(row.key)
          el.dataset.styles = row.styles.join(' ')
          el.dataset.target = row.key
          el.title = row.name
          el.style.transform =
            'translate(' + Math.round(px - box.left) + 'px,' + Math.round(py - box.top) + 'px)'
          el.firstChild.hidden = !outside
          el.firstChild.style.transform = 'rotate(' + angle + 'deg)'
          el.children[1].textContent = row.styles.includes('turn')
            ? '›'
            : row.styles.includes('selection')
              ? '◇'
              : row.name?.trim()[0] || '•'
          el.lastChild.textContent = level ? (delta > 0 ? '↑' : '↓') : ''
        }
      for (const [id, el] of nodes)
        if (!keep.has(id)) {
          el.remove()
          nodes.delete(id)
        }
    },
  }
}
