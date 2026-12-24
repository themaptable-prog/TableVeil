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
// Walk the columns crossed by a real screen ray. Testing just the upward
// triangles (plus liquid skins) avoids trees, props and narrow wall edges.
// This uses the authorised spatial index rather than the previous frame's
// clipped triangles, so removing a ceiling cannot change the next pick.
function floorTrace(grid, origin, through, depth, opts, preferred) {
  const dx = through.x - origin.x,
    dy = through.y - origin.y,
    dz = through.z - origin.z
  if (dy >= -0.00001) return
  const stepX = Math.sign(dx),
    stepZ = Math.sign(dz)
  const deltaX = dx ? Math.abs(1 / dx) : Infinity,
    deltaZ = dz ? Math.abs(1 / dz) : Infinity
  let x = Math.round(origin.x),
    z = Math.round(origin.z)
  let nextX = dx ? (x + stepX * 0.5 - origin.x) / dx : Infinity
  let nextZ = dz ? (z + stepZ * 0.5 - origin.z) / dz : Infinity
  const manual = opts.cutMode === 'above' && Number.isFinite(opts.floor)
  const u = origin.x + 0.5,
    v = origin.z + 0.5
  let first
  // Exact intersections with both triangles sharing the NW to SE diagonal.
  let start = 0
  for (let count = 0; count < 384 && start <= depth; count++) {
    const end = Math.min(nextX, nextZ, depth)
    const rooms = grid.at(x, z)
    for (let j = rooms.length - 1; j >= 0; j--) {
      const room = rooms[j],
        c = room.c
      if (c.cutCap || c.cover === 'roof' || c.cover === 'ceiling' || c.cover === 'awning') continue
      const wet = c.liquid && !c.hideWater && opts.waterView !== 'under' && opts.waterView !== 'through'
      const level = wet ? (c.level ?? c.y + 0.2) : c.y
      if (manual && level > opts.floor + 0.65) continue
      const r = c.corners
      let t = (level - origin.y) / dy
      if (r && !wet) {
        t = Infinity
        for (let i = 0; i < 2; i++) {
          const ax = i ? r[2] - r[3] : r[1] - r[0]
          const az = i ? r[3] - r[0] : r[2] - r[1]
          const den = dy - dx * ax - dz * az
          if (den >= -0.00001) continue
          const q = (level - origin.y + r[0] + ax * (u - x) + az * (v - z)) / den
          if (q < start - 0.00001 || q > end + 0.00001 || q > t) continue
          const side = u - x + dx * q - (v - z + dz * q)
          if (i ? side <= 0.00001 : side >= -0.00001) t = q
        }
      }
      if (t < start - 0.00001 || t > end + 0.00001) continue
      const y = origin.y + t * dy
      const hit = { x: origin.x + dx * t, y, z: origin.z + dz * t, auto: true }
      if (!first) first = hit
      if (!Number.isFinite(preferred) || Math.abs(preferred - y) < 0.62) return hit
    }
    if (end >= depth) break
    const stepA = nextX <= nextZ,
      stepB = nextZ <= nextX
    if (stepA) {
      x += stepX
      nextX += deltaX
    }
    if (stepB) {
      z += stepZ
      nextZ += deltaZ
    }
    start = end
  }
  return first
}

export function centreFocus(grid, nav, cam, opts, last, height, width) {
  const t = nav.target
  const distance = Math.max(0.001, cam.position.distanceTo(t))
  const metresPerPixel = (2 * Math.tan((cam.fov * Math.PI) / 360) * distance) / Math.max(1, height)
  const radius = Math.min(
    opts.cutLimit ?? 4,
    (Math.min(height, width) * (opts.cutRadiusPct ?? 12) * metresPerPixel) / 100,
  )
  const size = radius / Math.max(metresPerPixel, 0.0001)
  const u = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(radius)
  const v = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1).multiplyScalar(radius)
  const p = new T.Vector3()
  const manual = opts.cutMode === 'above' && Number.isFinite(opts.floor)
  const aim = grid.find(t)
  const prefer = manual
    ? opts.floor
    : opts.cutBias !== 'current'
      ? null
      : aim?.roof && Math.abs(aim.lo - t.y) < 1.2
        ? aim.lo
        : last && Math.abs(last.y - t.y) < 1.5
          ? last.y
          : null
  const candidates = []
  const depth = Math.min(cam.far / distance, Math.max(3, 60 / distance))
  const limit = opts.quality === 'ultra' ? 7 : sample.length
  for (let i = 0; i < limit; i++) {
    const [x, y, w] = sample[i]
    p.copy(t).addScaledVector(u, x).addScaledVector(v, y)
    const hit = floorTrace(grid, cam.position, p, depth, opts, prefer)
    if (!hit) continue
    const prior = prefer != null && Math.abs(hit.y - prefer) < 0.62
    const weight = (i === 0 ? (opts.cutBias === 'central' ? 50 : 12) : w) * (prior ? 2 : 1)
    candidates.push({ hit, w: weight })
  }
  let choice,
    score = 0
  for (const c of candidates) {
    const strength = candidates.reduce(
      (n, b) => n + (Math.abs(c.hit.y - b.hit.y) < 0.72 ? b.w : 0),
      c.w * 0.42,
    )
    if (strength > score) {
      choice = c.hit
      score = strength
    }
  }
  if (!choice) {
    // A horizontal view may see no floor. Keep the effective room height
    // without taking the focus away from the camera as it moves.
    const floor = manual ? opts.floor : (aim?.lo ?? last?.y ?? t.y)
    choice = { x: t.x, y: floor, z: t.z, auto: true }
  }
  return { focus: choice, size }
}

export function cutTracker(canvas, invalidate) {
  let last = null,
    mode,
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
    if (!o.cut || world.id !== worldId || o.cutMode !== mode) clear()
    mode = o.cutMode
    worldId = world.id
    if (guide) guide.hidden = true
    if (!o.cut || !o.cutMode) return explicit || nav.target
    const grid = strata(world)
    const manual = o.cutMode === 'above' && Number.isFinite(o.floor)
    const locked = explicit || (nav.mode === 'pin' && nav.target)
    const onLevel = !manual || (locked && locked.y >= o.floor - 0.6 && locked.y <= o.floor + 1.75)
    if ((locked && onLevel) || o.cutLock || o.cutMode === 'slice' || o.cutMode === 'layer') {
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
    if (!manual && last && Math.abs(focus.y - last.y) > 0.8 && o.cutDelay > 0) {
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
  const u =
    plane > 0.0001 ? ((p.x - origin.x) * direction.x + (p.z - origin.z) * direction.z) / plane : ray.far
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
