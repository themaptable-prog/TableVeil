import { Vector3 } from './vendor/three.js'

export const defaults = Object.freeze({
  unit: 1,
  rotate: 22,
  zoomGain: 1,
  refSpeed: 250,
  damping: 40,
  freeLens: 36,
  keyMove: 4,
  keyTurn: 55,
  rollGain: 1,
  touchGain: 1,
  mouseGain: 1,
  padGain: 1,
  profile: 'auto',
  tapAction: 'smart',
  portraitPan: 1.6,
  portraitOrbit: 1.6,
  portraitTruck: 1.15,
  landscapePan: 1.25,
  landscapeOrbit: 1.25,
  landscapeTruck: 1.1,
  touchWalk: 1,
  touchTilt: 1,
  touchArc: 1,
  touchLift: 1,
  touchRoll: 1,
  touchLens: 1,
  touchIn: 1,
  touchOut: 1,
  oneGain: 1,
  twoGain: 1,
  pinchGain: 1,
})

// The window orientation chooses one saved set of rates. Panels, zoom,
// backing-store resolution and the dimensions of the canvas play no part.
export const verticalScreen = globalThis.matchMedia?.('(orientation: portrait)')
export const activeProfile = (c) =>
  c.profile === 'auto' ? (verticalScreen?.matches ? 'portrait' : 'landscape') : c.profile
export const profileChoices = [
  ['auto', 'Auto · orientation'],
  ['portrait', 'Portrait'],
  ['landscape', 'Landscape'],
]
export const tapChoices = [
  ['smart', 'Swap or release pin'],
  ['cycle', 'Move → View → Orbit'],
  ['quick', 'Open shortcuts'],
  ['swap', 'Swap controls'],
  ['pin', 'Pin / release centre'],
  ['selection', 'Go to selection'],
  ['top', 'Overhead view'],
  ['frame', 'Frame map'],
  ['level', 'Level roll'],
  ['in', 'Fly / zoom in'],
  ['out', 'Fly / zoom out'],
]

// The right-hand camera key describes these controls. The top toolbar's
// piece tool and the user's tap shortcut are independent of this choice.
const move = {
  label: 'Move', icon: 'move',
  hint: 'One finger travels. Slide two fingers sideways to pan or up and down to change height.',
  toast: 'Move · Two fingers up or down for height',
}
const view = {
  label: 'View', icon: 'eye',
  hint: 'One finger pans and tilts. Two fingers travel across the ground at the same height.',
  toast: 'View · One finger to pan and tilt',
}
const orbit = {
  label: 'Orbit', icon: 'pin',
  hint: 'One finger orbits the pin. Two fingers roll and zoom.',
  toast: 'Orbit · One finger to circle the pin',
}
const lens = {
  label: 'Lens', icon: 'pin',
  hint: 'One finger rolls and zooms. Two fingers orbit the pin.',
  toast: 'Lens · One finger to roll and zoom',
}
export function cameraControl(moveFirst, pinned = false) {
  if (pinned) return moveFirst ? orbit : lens
  return moveFirst ? move : view
}
const swapped = { one: 'two', two: 'one', left: 'right', right: 'left' }

function touchResponse(p, id, source, pinned) {
  const profile = activeProfile(p)
  const stroke = source === 'one' ? p.oneGain : source === 'two' ? p.twoGain : 1
  switch (id) {
    case 'oneX':
      return stroke * p[profile + (pinned ? 'Orbit' : 'Truck')]
    case 'oneY':
      return stroke * (pinned ? p.touchArc : p.touchWalk)
    case 'twoX':
      return stroke * (pinned ? p.touchRoll : p[profile + 'Pan'])
    case 'twoY':
      return stroke * (pinned ? p.touchLens : p.touchTilt)
    case 'heightY':
      return stroke * p.touchLift
    case 'pinchIn':
      return p.pinchGain * p.touchIn
    case 'pinchOut':
      return p.pinchGain * p.touchOut
    default:
      return 1
  }
}

const RAD = Math.PI / 180
const clamp = (n, min, max) => Math.max(min, Math.min(n, max))

// Camera Lab A · Roam. Each axis has an action, signed gain and optional
// speed exponent. A negative gain reverses an axis. Missing axes are inactive.
const common = {
  middleY: ['lift'],
  altY: ['flight'],
  wheel: ['roll'],
  rise: ['lift'],
  bank: ['roll'],
}
const routes = {
  free: {
    ...common,
    oneX: ['side', 6],
    oneY: ['forward', 6, 1.09],
    pinchIn: ['flight', 6, 0.63],
    pinchOut: ['flight', 6, 0.78],
    twoX: ['yaw', 0.7],
    twoY: ['pitch', 0.49],
    heightY: ['lift'],
    leftX: ['side'],
    leftY: ['forward'],
    rightX: ['yaw'],
    rightY: ['pitch'],
    shiftX: ['yaw'],
    shiftY: ['pitch'],
    keysX: ['side'],
    keysY: ['forward'],
    arrowsX: ['yaw'],
    arrowsY: ['pitch'],
    keysZoom: ['flight'],
  },
  pin: {
    ...common,
    oneX: ['yaw'],
    oneY: ['pitch', -1],
    twoX: ['roll'],
    twoY: ['lens'],
    leftX: ['yaw'],
    leftY: ['pitch', -1],
    rightX: ['lens', -1],
    rightY: ['lift'],
    shiftX: ['yaw'],
    shiftY: ['pitch', -1],
    keysX: ['yaw'],
    keysY: ['pitch', -1],
    arrowsX: ['yaw'],
    arrowsY: ['pitch', -1],
    keysZoom: ['lens'],
  },
}
const scalar = new Set(['pinchIn', 'pinchOut', 'wheel', 'keysZoom'])
const touch = new Set(['one', 'two', 'three', 'pinchIn', 'pinchOut'])

// All input distances are in CSS pixels or log pinch ratios. Neither the
// viewport, projection nor distance to a selected object scales the controls.
export class Navigation {
  constructor(cam, prefs = { ...defaults }) {
    this.cam = cam
    this.moveFirst = true
    this.prefs = prefs
    for (const [key, value] of Object.entries(defaults)) prefs[key] ??= value
    this.target = new Vector3()
    this.offset = new Vector3()
    this.pending = new Map()
    this.maxDistance = 200
    this.crop = 1
    this.reset()
  }

  get busy() {
    return this.pending.size > 0
  }
  get control() {
    return cameraControl(this.moveFirst, this.mode === 'pin')
  }
  get yaw() {
    const eye = this.cam.position
    return Math.atan2(eye.x - this.target.x, eye.z - this.target.z)
  }
  clear() {
    this.pending.clear()
  }

  reset() {
    this.roll = 0
    this.release()
  }

  release() {
    this.clear()
    this.mode = 'free'
    this.lens = this.prefs.freeLens
    this.project()
  }

  pin(point) {
    if (
      !point ||
      ![point.x, point.y, point.z].every(Number.isFinite) ||
      this.cam.position.distanceToSquared(point) < 0.0001
    )
      return false
    this.clear()
    this.target.copy(point)
    this.mode = 'pin'
    this.project()
    return true
  }

  project() {
    const { cam, lens, crop } = this
    cam.fov = crop === 1 ? lens : (2 * Math.atan(Math.tan((lens * RAD) / 2) * crop)) / RAD
    cam.up.set(0, 1, 0)
    cam.lookAt(this.target)
    if (this.roll) cam.rotateZ(this.roll)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }

  // Use raw event speed before easing so changing the frame rate, panel
  // layout, or a device's gain cannot change the response curve.
  input({ source, dx = 0, dy = 0, amount = 0, dt = 16, pad = false }) {
    const physical = source
    if (!this.moveFirst) source = swapped[physical] || physical
    if (source === 'trackpad') {
      pad = true
      source = amount > 0 ? 'pinchOut' : 'pinchIn'
    }
    if (pad && source === 'left') source = 'one'
    if (pad && source === 'right') source = 'two'
    const p = this.prefs
    const gain = pad ? p.padGain : touch.has(source) ? p.touchGain : p.mouseGain
    const enqueue = (id, value) => {
      const route = routes[this.mode][id]
      if (!route || !value || !Number.isFinite(value)) return false
      const [action, scale = 1, rate = 0] = route
      const speed = (Math.abs(value) * 1000) / (Math.max(1, dt || 16) * p.refSpeed)
      const response = !pad && touch.has(source) ? touchResponse(p, id, physical, this.mode === 'pin') : 1
      const v = value * scale * gain * response * clamp(Math.max(0.01, speed) ** rate, 0.125, 8)
      if (!v || !Number.isFinite(v)) return false
      const q = this.pending.get(id)
      if (q) q.v += v
      else this.pending.set(id, { action, v })
      return true
    }
    if (scalar.has(source)) return enqueue(source, amount * 210)
    const x = enqueue(source + 'X', dx)
    // Only the Move key permits touchscreen lift. Check actual contacts,
    // before any swap, so a View drag or trackpad scroll can't trigger it.
    const lift = !pad && this.control === move && (physical === 'two' || physical === 'three')
    return enqueue(lift ? 'heightY' : source + 'Y', -dy) || x
  }

  tick(dtMs) {
    if (!this.busy) return false
    const damping = this.prefs.damping
    const portion = damping > 0 ? 1 - Math.exp(-clamp(dtMs, 1, 250) / damping) : 1
    let changed = false
    for (const [id, q] of this.pending) {
      const fraction = Math.abs(q.v) < 0.02 ? 1 : portion
      const v = fraction * q.v
      q.v -= v
      if (fraction === 1) this.pending.delete(id)
      if (!v) continue
      this.apply(id, q.action, v)
      changed = true
    }
    if (changed) this.project()
    return changed
  }

  key(keys, dtMs) {
    const p = this.prefs
    const held = (code) => Number(keys.has(code))
    const boost = held('ShiftLeft') || held('ShiftRight') ? 3 : held('AltLeft') || held('AltRight') ? 0.25 : 1
    const seconds = (clamp(dtMs, 0, 50) * boost) / 1000
    const move = (seconds * p.keyMove * 100) / p.unit
    const turn = (seconds * p.keyTurn * 100) / p.rotate
    let changed = false
    const run = (id, value) => {
      if (!value || !Number.isFinite(value)) return
      const [action, gain = 1] = routes[this.mode][id]
      this.apply(id, action, value * gain)
      changed = true
    }
    run('keysX', (held('KeyD') - held('KeyA')) * move)
    run('keysY', (held('KeyW') - held('KeyS')) * move)
    run('arrowsX', (held('ArrowRight') - held('ArrowLeft')) * turn)
    run('arrowsY', (held('ArrowUp') - held('ArrowDown')) * turn)
    run('rise', (held('KeyE') - held('KeyQ')) * move)
    run('bank', (held('KeyL') - held('KeyJ')) * turn)
    const zoom = held('Equal') - held('Minus') + held('NumpadAdd') - held('NumpadSubtract')
    run('keysZoom', zoom * seconds * 210)
    if (changed) this.project()
    return changed
  }

  zoom(k) {
    if (!(k > 0) || !Number.isFinite(k) || k === 1) return false
    this.apply('keysZoom', routes[this.mode].keysZoom[0], -Math.log(k) * 210)
    this.project()
    return true
  }

  apply(id, action, v) {
    const { target, offset, prefs: p } = this
    const eye = this.cam.position
    const pinned = this.mode === 'pin'
    const mag = scalar.has(id) ? (v * 350) / 210 : v
    const distance = (mag * p.unit) / 100
    const angle = (mag * p.rotate * RAD) / 100
    switch (action) {
      case 'roll': {
        const roll = this.roll + (id === 'wheel' ? v / 210 : angle) * p.rollGain
        this.roll = Math.atan2(Math.sin(roll), Math.cos(roll))
        break
      }
      case 'lens': {
        const factor = Math.exp(clamp((-v / 210) * p.zoomGain, -3, 3))
        this.lens = clamp((2 * Math.atan(Math.tan((this.lens * RAD) / 2) * factor)) / RAD, 8, 110)
        break
      }
      case 'yaw':
      case 'pitch': {
        offset.subVectors(eye, target)
        const range = offset.length()
        const yaw = this.yaw - (action === 'yaw' ? angle : 0)
        let pitch = Math.atan2(offset.y, Math.hypot(offset.x, offset.z))
        if (action === 'pitch') pitch = clamp(pitch - angle, -88 * RAD, 89.9 * RAD)
        const flat = Math.cos(pitch) * range
        offset.set(Math.sin(yaw) * flat, Math.sin(pitch) * range, Math.cos(yaw) * flat)
        if (pinned) eye.copy(target).add(offset)
        else target.copy(eye).sub(offset)
        break
      }
      case 'side':
      case 'forward': {
        const yaw = this.yaw
        if (action === 'side') offset.set(Math.cos(yaw), 0, -Math.sin(yaw))
        else offset.set(-Math.sin(yaw), 0, -Math.cos(yaw))
        eye.addScaledVector(offset, distance)
        target.addScaledVector(offset, distance)
        break
      }
      case 'lift':
        if (pinned) {
          // Pedestalling directly over a pin must not cross the focus and
          // reverse the view. Preserve close or distant views set externally.
          offset.subVectors(eye, target)
          const radius = Math.min(0.5, offset.length())
          const gap = radius ** 2 - offset.x ** 2 - offset.z ** 2
          const sign = Math.sign(offset.y)
          if (gap > 0 && sign) {
            eye.y = target.y + sign * Math.max(Math.sqrt(gap), sign * (offset.y + distance))
          } else eye.y += distance
        } else {
          eye.y += distance
          target.y += distance
        }
        break
      case 'flight':
        offset.subVectors(eye, target)
        if (pinned) {
          const before = offset.length()
          const range = clamp(before - distance, Math.min(before, 0.5), Math.max(before, this.maxDistance))
          eye.copy(target).add(offset.setLength(range))
        } else {
          offset.setLength(-distance)
          eye.add(offset)
          target.add(offset)
        }
        break
    }
  }
}
