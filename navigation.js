import { binding, signed, axis, commands } from './bindings.js'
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
  touchGain: 1,
  mouseGain: 3,
  wheelGain: 1,
  bindings: Object.freeze({}),
  padGain: 1,
  profile: 'auto',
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
const phone =
  globalThis.navigator?.userAgentData?.mobile ||
  /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(globalThis.navigator?.userAgent || '')
export const activeProfile = (c) =>
  c.profile === 'auto' ? (verticalScreen?.matches ? 'portrait' : 'landscape') : c.profile
export const profileChoices = [
  ['auto', 'Auto · orientation'],
  ['portrait', 'Portrait'],
  ['landscape', 'Landscape'],
]

const RAD = Math.PI / 180
const clamp = (n, min, max) => Math.max(min, Math.min(n, max))
const scalar = new Set(['pinch', 'padPinch', 'wheel', 'keysZoom'])
const touch = new Set(['one', 'two', 'three', 'pinch'])

// Preserve the response curves of the original gestures even when another
// motion is added. Trackpads use the same distances without phone multipliers.
function response(p, source, action, value, speed, pad, pinned) {
  const profile = activeProfile(p)
  const stroke = source === 'one' ? p.oneGain : source === 'two' ? p.twoGain : 1
  const gain = pad ? 1 : stroke
  const curve = (rate) => clamp(Math.max(0.01, speed) ** rate, 0.125, 8)
  switch (action) {
    case 'side':
      return 6 * gain * (pad ? 1 : p[profile + 'Truck'])
    case 'forward':
      return 6 * gain * (pad ? 1 : p.touchWalk) * curve(1.09)
    case 'yaw':
      return (pinned ? 1 : 0.7) * gain * (pad ? 1 : p[profile + (pinned ? 'Orbit' : 'Pan')])
    case 'pitch':
      return (pinned ? 1 : 0.49) * gain * (pad ? 1 : pinned ? p.touchArc : p.touchTilt)
    case 'lift':
      return pad ? 1 : gain * p.touchLift * (source === 'two' && phone && verticalScreen?.matches ? 8 : 1)
    case 'lens':
      return pad ? 1 : gain * p.touchLens
    case 'flight':
      if (source !== 'pinch' && source !== 'padPinch') return gain
      return (
        6 * curve(value > 0 ? 0.78 : 0.63) * (pad ? 1 : p.pinchGain * (value > 0 ? p.touchOut : p.touchIn))
      )
    default:
      return gain
  }
}

// All input distances are in CSS pixels or log pinch ratios. Neither the
// viewport, projection nor distance to a selected object scales the controls.
export class Navigation {
  constructor(cam, prefs = { ...defaults }) {
    this.cam = cam
    this.prefs = prefs
    for (const [key, value] of Object.entries(defaults)) prefs[key] ??= value
    this.target = new Vector3()
    this.offset = new Vector3()
    this.pending = new Map()
    this.maxDistance = 200
    this.moveFirst = true
    this.crop = 1
    this.reset()
  }

  get busy() {
    return this.pending.size > 0
  }
  get yaw() {
    const eye = this.cam.position
    return Math.atan2(eye.x - this.target.x, eye.z - this.target.z)
  }
  clear() {
    this.pending.clear()
  }

  reset() {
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
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }

  // Use raw event speed before easing so changing the frame rate, panel
  // layout, or a device's gain cannot change the response curve.
  get layout() {
    return this.mode === 'pin' ? 'lens' : this.moveFirst ? 'move' : 'view'
  }
  actions(id) {
    return binding(this.prefs, this.layout, id)
  }
  input({ source, dx = 0, dy = 0, amount = 0, dt = 16, pad = false }) {
    if (source === 'trackpad') source = 'padPinch'
    else if (source === 'pinchIn' || source === 'pinchOut') source = 'pinch'
    else if (pad) source = { left: 'padLeft', right: 'padRight', two: 'scroll' }[source] || source
    const p = this.prefs
    const gain = pad
      ? p.padGain
      : source === 'wheel'
        ? p.wheelGain
        : touch.has(source)
          ? p.touchGain
          : p.mouseGain
    const enqueue = (id, value) => {
      if (!value || !Number.isFinite(value)) return false
      const speed = (Math.abs(value) * 1000) / (Math.max(1, dt || 16) * p.refSpeed)
      let accepted = false
      for (const token of this.actions(id)) {
        const action = axis(token)
        const multiplier =
          (pad && !['shift', 'middle', 'ctrl', 'alt'].includes(source)) || touch.has(source)
            ? response(p, source, action, value, speed, pad, this.mode === 'pin')
            : 1
        const v = value * signed(token) * gain * multiplier
        if (!v || !Number.isFinite(v)) continue
        const key = id + '/' + action
        const q = this.pending.get(key)
        if (q) q.v += v
        else this.pending.set(key, { id, action, v })
        accepted = true
      }
      return accepted
    }
    if (scalar.has(source)) return enqueue(source, amount * 210)
    const x = enqueue(source + 'X', dx)
    return enqueue(source + 'Y', -dy) || x
  }

  tick(dtMs) {
    if (!this.busy) return false
    const damping = this.prefs.damping
    const portion = damping > 0 ? 1 - Math.exp(-clamp(dtMs, 1, 250) / damping) : 1
    let changed = false
    for (const [key, q] of this.pending) {
      const fraction = Math.abs(q.v) < 0.02 ? 1 : portion
      const v = fraction * q.v
      q.v -= v
      if (fraction === 1) this.pending.delete(key)
      if (!v) continue
      this.apply(q.id, q.action, v)
      changed = true
    }
    if (changed) this.project()
    return changed
  }

  key(keys, dtMs) {
    const p = this.prefs
    const held = [...keys].map((code) => [code, this.actions(code)])
    const tokens = held.flatMap(([, actions]) => actions)
    const boost = tokens.includes('fast') ? 3 : tokens.includes('slow') ? 0.25 : 1
    const seconds = (clamp(dtMs, 0, 50) * boost) / 1000
    let changed = false
    for (const [code, actions] of held) {
      // Keep the existing WASD orbit rate when using the built-in Lens layout.
      const orbitKey =
        this.layout === 'lens' && /^Key[WASD]$/.test(code) && !Object.hasOwn(p.bindings, 'lens/' + code)
      for (const token of actions) {
        if (token === 'fast' || token === 'slow' || Object.hasOwn(commands, token)) continue
        const action = axis(token)
        const turn = !orbitKey && (action === 'pitch' || action === 'yaw')
        const zoom = action === 'lens' || action === 'flight'
        const rate = zoom ? 210 : turn ? (p.keyTurn * 100) / p.rotate : (p.keyMove * 100) / p.unit
        this.apply(zoom ? 'keysZoom' : 'key', action, signed(token) * rate * seconds)
        changed = true
      }
    }
    if (changed) this.project()
    return changed
  }

  zoom(k) {
    if (!(k > 0) || !Number.isFinite(k) || k === 1) return false
    this.apply('keysZoom', this.mode === 'pin' ? 'lens' : 'flight', -Math.log(k) * 210)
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
