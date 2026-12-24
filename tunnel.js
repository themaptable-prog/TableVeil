// Screen samples use the projection through the centre of the canvas and
// its image plane. Query a bounded number of columns even on a huge world.
import * as T from './vendor/three.js'
import { strata } from './strata.js'

const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const sample = [[0, 0, 5]]
for (const [n, r, w] of [
  [6, 0.45, 2],
  [12, 0.94, 1],
]) {
  for (let i = 0; i < n; i++)
    sample.push([Math.cos((i * 2 * Math.PI) / n) * r, Math.sin((i * 2 * Math.PI) / n) * r, w])
}
export function centreFocus(grid, nav, cam, opts, last, height, width) {
  const t = nav.target
  const metresPerPixel = (2 * Math.tan((cam.fov * Math.PI) / 360) * cam.position.distanceTo(t)) / height
  const radius = Math.min(
    opts.cutLimit ?? 4,
    (Math.min(height, width) * (opts.cutRadiusPct ?? 12) * metresPerPixel) / 100,
  )
  const size = radius / Math.max(metresPerPixel, 0.0001)
  if (!grid.stacked) return { focus: t, size }
  const u = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(radius)
  const v = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1).multiplyScalar(radius)
  const p = new T.Vector3()
  // Vote for contiguous elevations first, then use the most central
  // supporting floor of that band. Never feed the sampled point into the
  // camera controller: a moving cutaway cannot shift the camera itself.
  const candidates = []
  for (const [x, y, w] of sample) {
    p.copy(t).addScaledVector(u, x).addScaledVector(v, y)
    const rooms = grid.at(p.x, p.z)
    if (!rooms.length) continue
    const target = rooms.find((s) => s.lo <= p.y + 0.025 && s.hi > p.y)
    let best,
      low = Infinity
    for (const s of rooms) {
      if (s.c.cutCap) continue
      let d = Math.abs(s.lo - p.y)
      if (opts.cutBias === 'nearest') d = cam.position.distanceTo(new T.Vector3(s.c.x, s.lo, s.c.z))
      else {
        if (s === target) d *= 0.2
        if (last && opts.cutBias === 'current' && Math.abs(last.y - s.lo) < 0.65) d -= 0.42
      }
      if (d < low) {
        low = d
        best = s
      }
    }
    if (!best) continue
    const weight = opts.cutBias === 'central' && w === 5 ? 40 : w
    candidates.push({ s: best, w: weight, x: p.x, z: p.z })
  }
  let choice,
    score = 0
  for (const c of candidates) {
    const strength = candidates.reduce((n, b) => n + (Math.abs(c.s.lo - b.s.lo) < 0.8 ? b.w : 0), c.w * 0.2)
    if (strength > score) {
      choice = c
      score = strength
    }
  }
  if (!choice) return { focus: t, size }
  const s = choice.s
  return {
    focus: {
      x: choice.x,
      z: choice.z,
      y: s.c.liquid && opts.waterView !== 'under' ? (s.c.level ?? s.lo) : s.lo,
      auto: true,
    },
    size,
  }
}

export function cutTracker(canvas, invalidate) {
  let last = null,
    pending = null,
    worldId,
    guide,
    timeout = 0
  function clear() {
    clearTimeout(timeout)
    pending = last = null
    if (guide) guide.hidden = true
  }
  function focus(world, nav, cam, o, explicit) {
    if (!o.cut || world.id !== worldId) clear()
    worldId = world.id
    if (guide) guide.hidden = true
    if (!o.cut || !o.cutMode) return explicit || nav.target
    const grid = strata(world)
    if (explicit || nav.mode === 'pin' || o.cutLock || o.cutMode === 'slice' || o.cutMode === 'layer') {
      clear()
      return o.cutLock || explicit || nav.target
    }
    const { focus, size } = centreFocus(grid, nav, cam, o, last, canvas.clientHeight, canvas.clientWidth)
    if (o.cutGuide) {
      if (!guide) {
        guide = document.createElement('div')
        guide.className = 'cut-guide'
        guide.setAttribute('aria-hidden', 'true')
        canvas.parentNode.append(guide)
      }
      guide.hidden = false
      guide.style.width = guide.style.height = 2 * size + 'px'
    }
    if (last && Math.abs(focus.y - last.y) > 0.8 && o.cutDelay > 0) {
      const now = performance.now()
      if (!pending || Math.abs(pending.y - focus.y) > 0.8) {
        pending = { time: now, y: focus.y }
        clearTimeout(timeout)
        timeout = setTimeout(invalidate, o.cutDelay + 12)
      }
      if (now - pending.time < o.cutDelay) return last
    }
    pending = null
    last = { x: focus.x, y: focus.y, z: focus.z, auto: true }
    return focus
  }
  return { focus, clear }
}

// Use model bounds along the viewing ray, so giants stay readable when
// only a wing or a shoulder clips the view. No player coordinates are sent.
export function actorOpacity(model, ray, direct, o) {
  if (!ray || !o.actorFade) return 1
  const box = model.userData.localBounds
  const pos = model.position,
    scale = model.scale.y
  const r = Math.max(0.08, Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * scale * 0.41)
  const p = pos.clone()
  const floor = p.y + scale * box.min.y,
    top = p.y + scale * box.max.y
  const { origin, direction } = ray.ray
  const plane = direction.x ** 2 + direction.z ** 2
  const u = plane > 0.0001 ? ((p.x - origin.x) * direction.x + (p.z - origin.z) * direction.z) / plane : ray.far
  p.y = clamp(origin.y + direction.y * clamp(u, 0, ray.far), floor, top)
  const along = p.clone().sub(origin).dot(direction)
  if (!direct && (along < 0 || along > ray.far + 0.025)) return 1
  const ratio = clamp(along / Math.max(0.1, ray.far), 0.1, 1)
  const d = Math.sqrt(ray.ray.distanceSqToPoint(p))
  const gap = Math.max(0, d - r * 0.5)
  const influence = clamp(1 - gap / (r * 0.75 + (o.actorRadius ?? 1.25) * ratio), 0, 1)
  const min = (o.actorOpacity ?? 15) / 100
  return 1 - Math.max(direct ? 0.85 : 0, influence) * (1 - min)
}
export function fadeTo(m, opacity) {
  m.traverse((n) => {
    if (!n.isMesh) return
    for (const mat of [].concat(n.material)) {
      const orig = (mat.userData.ori ??= [mat.opacity, mat.transparent, mat.depthWrite])
      const transparent = opacity < 1 || orig[1]
      if (transparent !== mat.transparent) mat.needsUpdate = true
      mat.opacity = orig[0] * opacity
      mat.transparent = transparent
      mat.depthWrite = opacity < 1 ? false : orig[2]
    }
  })
}
