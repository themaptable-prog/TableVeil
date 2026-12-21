// TableVeil session. The transport authenticates seats; the host alone evaluates edits,
// illumination, focus, protected layers, placement and what each device needs to draw.
import { Link } from './link.js'
import { copy, uid, same, patch, difference, sightWorld, dist, keepFacing, lights } from './world.js'
import { SpinLimiter, heading } from './spin.js'

// Immediate first turn, then just the newest sample per interval. The final
// angle is delivered even when the user lets go between network updates.
class TurnStream {
  constructor(send) {
    this.send = send
    this.due = 0
    this.timer = null
    this.latest = null
  }
  enqueue(value) {
    this.latest = value
    if (this.timer !== null) return true
    const delay = this.due - performance.now()
    if (delay <= 0) return this.flush()
    this.timer = setTimeout(() => this.flush(), delay)
    return true
  }
  flush() {
    const value = this.latest
    this.timer = this.latest = null
    this.due = performance.now() + 100
    return this.send(value)
  }
  cancel() {
    clearTimeout(this.timer)
    this.timer = this.latest = null
    this.due = 0
  }
}

const numeric = (v, bound = 5000) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= bound
const plain = (o) => o && typeof o === 'object' && !Array.isArray(o)
const text = (s, n = 64) =>
  typeof s === 'string' ? s.replace(/[<>\u0000-\u001f\u007f\u202a-\u202e]/g, '').slice(0, n) : ''
const idOK = (v) =>
  typeof v === 'string' &&
  /^[-a-zA-Z0-9_,.:]{1,144}$/.test(v) &&
  !['__proto__', 'prototype', 'constructor'].includes(v)
const axes = ['x', 'y', 'z']
const pos = (p) => (plain(p) && axes.every((k) => numeric(p[k])) ? { x: p.x, y: p.y, z: p.z } : null)
const cameraOK = (p) =>
  plain(p) &&
  ['pos', 'at'].every((k) => Array.isArray(p[k]) && p[k].length === 3 && p[k].every((v) => numeric(v, 50000)))
const blank = () => ({
  id: 'lobby',
  name: 'Waiting for DM',
  items: [],
  cells: [],
  weather: 'clear',
  sun: 1,
  ambient: 1,
  azimuth: 135,
  elevation: 47,
  sunColor: '#ffedcf',
  fog: 0,
  unit: 5,
  rev: 0,
})
const settings = ['ambient', 'sun', 'sunColor', 'azimuth', 'elevation', 'weather', 'fog', 'unit']
const weather = ['clear', 'rain', 'storm', 'wind', 'snow', 'fog', 'lightning']
const look = [
  'color',
  'accent',
  'skin',
  'hair',
  'body',
  'face',
  'head',
  'arms',
  'legs',
  'weapon',
  'armour',
  'pose',
  'heightScale',
  'widthScale',
  'headScale',
  'eyeSpacing',
  'noseScale',
  'eyeColor',
  'mouthScale',
  'browTilt',
  'hairLength',
]
const cells = [
  'id',
  'x',
  'y',
  'z',
  'mat',
  'faces',
  'corners',
  'base',
  'liquid',
  'level',
  'flow',
  'speed',
  'pin',
  'color',
  'surface',
  'slope',
  'dir',
  'tint',
  'rev',
]
const items = [
  'id',
  'x',
  'y',
  'z',
  'rot',
  'scale',
  'asset',
  'role',
  'name',
  'invisible',
  'sight',
  'sightRange',
  'parent',
  'socket',
  'pin',
  'on',
  'open',
  'angle',
  'lightColor',
  'spread',
  'intensity',
  'falloff',
  'range',
  'rev',
  'locked',
  'damage',
  'important',
  'partPose',
  'variant',
  'brightness',
  'speed',
  'width',
  'depth',
  'height',
  'density',
  'opacity',
  'radius',
  'direction',
  'power',
  'state',
  'amount',
  ...look,
]
const pick = (source, keys) =>
  Object.fromEntries(Object.entries(source).filter(([k, v]) => keys.includes(k) && v !== undefined))
const visible = (scene, p) => {
  if (!p || !scene) return false
  return (
    scene.cells.some(
      (c) =>
        Math.abs(c.x - p.x) <= 0.55 &&
        Math.abs(c.z - p.z) <= 0.55 &&
        Math.abs((c.liquid ? c.level : c.y) - p.y) <= 1.6,
    ) ||
    scene.items.some(
      (i) =>
        Math.abs(i.x - p.x) <= (i.scale || 1) * 0.9 &&
        Math.abs(i.z - p.z) <= (i.scale || 1) * 0.9 &&
        Math.abs(i.y - p.y) <= 2.2 * (i.scale || 1),
    )
  )
}
const validName = (s) => typeof s === 'string' && s.length <= 120 && text(s, 120) === s
function validFields(obj, keys) {
  if (!plain(obj) || Object.keys(obj).length > keys.length) return false
  for (const [k, v] of Object.entries(obj)) {
    if (!keys.includes(k)) return false
    if (v == null) continue
    if (k === 'corners') {
      if (!Array.isArray(v) || v.length !== 4 || v.some((n) => !numeric(n))) return false
      continue
    }
    if (k === 'faces') {
      if (!plain(v) || Object.keys(v).length > 10 || !Object.entries(v).every(([a, b]) => idOK(a) && idOK(b)))
        return false
      continue
    }
    if (k === 'pin' || k === 'rev') {
      if (!Number.isSafeInteger(v) || v < 0 || v > 2147483647) return false
      continue
    }
    if (k === 'scale' || k.endsWith('Scale') || k === 'eyeSpacing') {
      if (!numeric(v, 24) || v < 0.02) return false
      continue
    }
    if (['open', 'on', 'invisible', 'hidden', 'locked', 'important', 'private'].includes(k)) {
      if (typeof v !== 'boolean') return false
      continue
    }
    if (
      [
        'x',
        'y',
        'z',
        'base',
        'flow',
        'rot',
        'angle',
        'level',
        'falloff',
        'range',
        'intensity',
        'spread',
        'speed',
        'sightRange',
        'density',
        'opacity',
        'brightness',
        'radius',
        'hairLength',
        'browTilt',
      ].includes(k)
    ) {
      if (!numeric(v)) return false
      continue
    }
    if (!validName(v) && typeof v !== 'boolean' && !numeric(v)) return false
  }
  return true
}
function character(obj, reg) {
  if (!plain(obj)) return null
  const allowed = ['name', 'asset', ...look]
  const out = pick(obj, allowed)
  out.name = text(obj.name || 'Traveller', 48) || 'Traveller'
  if (!validFields(out, allowed) || reg.get(out.asset)?.kind !== 'hero') return null
  for (const k of ['weapon', 'armour'])
    if (out[k] && !['none', 'default', 'torch', 'lantern'].includes(out[k]) && !reg.get(out[k])) return null
  return out
}
function serialWorld(world, reg, member, focus, blackout) {
  if (!world) return null
  if (member.role === 'player' && !member.pc) return null
  if (member.role === 'table' && blackout) return blank()
  const dm = member.role === 'dm'
  let scene = dm
    ? world
    : sightWorld(world, (id, rev) => reg.get(id, rev), member.role === 'table' ? focus : member.pc)
  if (!dm && !scene.cells.length && !scene.items.length) return blank()
  let visibleItems = scene.items.filter((i) => !i.private && !i.hidden)
  const has = new Set(visibleItems.map((i) => i.id))
  const publicItems = visibleItems.map((i) => {
    const item = pick(i, items)
    if (item.parent && !has.has(item.parent)) {
      delete item.parent
      delete item.socket
    }
    return item
  })
  return {
    ...pick(scene, ['id', 'rev', ...settings]),
    name: dm ? text(scene.name, 100) : 'TableVeil',
    items: publicItems,
    cells: scene.cells.filter((c) => !c.private && !c.hidden).map((c) => pick(c, cells)),
  }
}
// Track definitions by revision, never send a catalogue index or an unrelated dependency.
function needed(reg, w) {
  const versions = new Map()
  const visit = (id, pin) => {
    if (!id || typeof id !== 'string' || id === 'none' || id === 'default') return
    const d = reg.get(id, pin)
    if (!d) return
    const key = (pin ? 'pin:' : 'def:') + id + '@' + d.rev
    if (versions.has(key)) return
    versions.set(key, d)
    for (const child of d.dependencies || []) visit(typeof child === 'string' ? child : child.id)
    for (const part of d.parts || []) visit(part.asset)
    visit(d.armour)
    visit(d.weapon)
  }
  if (w) {
    for (const it of w.items) {
      visit(it.asset, it.pin)
      visit(it.weapon)
      visit(it.armour)
    }
    for (const c of w.cells) {
      visit(c.mat, c.pin)
      visit(c.liquid)
      for (const face of Object.values(c.faces || {})) visit(face)
    }
    visit(w.weather)
  }
  for (const [k, d] of versions) if (reg.base.get(d.id)?.rev === d.rev) versions.delete(k)
  return versions
}

export class Session {
  constructor(registry, api = {}) {
    this.reg = registry
    this.api = api
    this.assetEpoch = 0
    this.remote = null
    this.markers = []
    this.pending = []
    this.focus = 'party'
    this.blackout = false
    this.ghost = null
    this.cache = new Map()
    this.received = new Map()
    this.sequence = 0
    this.publications = 0
    this.cam = null
    this.inFlight = new Set()
    this.turns = new Map()
    this.outgoingTurns = new TurnStream(
      (packet) => this.assigned === packet.pc && this.remote?.id === packet.wid && this.link.send('host', packet),
    )
    this.link = new Link({
      onJoin: (m) => {
        this.cache.delete(m.id)
        this.push(m, true)
        this.notice(m.name + ' joined')
        this.change()
      },
      onLeave: (id) => {
        for (const row of this.turns.values()) if (row.seat === id) row.stream.cancel()
        this.cache.delete(id)
        this.pending = this.pending.filter((p) => p.author !== id)
        this.markers = this.markers.filter((p) => p.owner !== id)
        this.publish()
        this.change()
      },
      onReady: () => {
        this.outgoingTurns.cancel()
        this.sequence = 0
        this.received.clear()
        this.remote = null
        this.markers = []
        this.pending = []
        this.reg.adopt([], [])
        this.change()
      },
      onClose: () => this.end(),
      onStatus: () => {
        if (this.link.mode === 'host' && this.link.connected && !this.hosted) {
          this.hosted = true
          this.change()
        }
        if (this.me && !this.link.connected && this.remote) {
          this.outgoingTurns.cancel()
          this.remote = null
          this.markers = []
          this.ghost = null
          this.change()
        }
      },
      onData: (id, m) => {
        if (id === 'host' && this.me) this.receive(m)
        else if (this.members.has(id) && this.link.mode === 'host') this.command(this.members.get(id), m)
      },
    })
  }
  get members() {
    return this.link.members
  }
  get me() {
    return this.link.me
  }
  get assigned() {
    return this.me?.pc || null
  }
  notice(msg) {
    this.api.note?.(msg)
  }
  change() {
    this.api.changed?.()
  }
  world() {
    return this.api.world?.()
  }
  end() {
    this.resetTurns()
    this.hosted = false
    this.remote = null
    this.markers = []
    this.pending = []
    this.focus = 'party'
    this.blackout = false
    this.cam = null
    this.ghost = null
    this.reg.release()
    this.assetEpoch++
    this.received.clear()
    this.cache.clear()
    this.inFlight.clear()
    clearTimeout(this.ghostTimer)
    this.change()
  }
  reset() {
    if (this.me) return false
    this.resetTurns()
    // Clear suspended seats as well. A reconnect must never restore an old character.
    for (const { seat } of this.link.resumes.values()) seat.pc = null
    this.pending = []
    this.markers = []
    this.focus = 'party'
    this.blackout = false
    this.ghost = null
    this.cam = null
    this.cache.clear()
    this.publish()
    this.change()
    return true
  }
  assign(id, pc) {
    const member = this.members.get(id)
    if (!member || member.role !== 'player') return false
    if (pc && !this.world().items.some((i) => i.id === pc && i.role === 'pc' && !i.hidden && !i.private)) {
      this.notice('Choose a public player miniature.')
      return false
    }
    if (pc && [...this.members.values()].some((m) => m !== member && m.pc === pc)) {
      this.notice('That miniature is already assigned.')
      return false
    }
    if (pc) for (const { seat } of this.link.resumes.values()) if (seat !== member && seat.pc === pc) seat.pc = null
    if (member.pc !== pc) this.turns.get(member.pc)?.stream.cancel()
    member.pc = pc || null
    const previous = this.markers.length
    this.markers = this.markers.filter((m) => m.owner !== id)
    this.push(member, true)
    if (previous !== this.markers.length) this.publish()
    this.change()
    return true
  }
  grant(id, caps) {
    const member = this.members.get(id)
    if (!member || member.role !== 'dm') return false
    member.caps = Object.fromEntries(
      ['build', 'move', 'publish', 'tv'].map((k) => [k, !!(caps?.[k] ?? member.caps[k])]),
    )
    this.push(member, true)
    this.change()
    return true
  }
  who(member) {
    return { id: member.id, name: member.name, role: member.role, caps: member.caps, pc: member.pc || null }
  }
  publish() {
    if (this.link.mode !== 'host') return
    this.publications++
    const turn = this.turnDelta
    this.turnDelta = null
    if (this.markers.length) {
      const alive = new Set(this.world().items.map((i) => i.id))
      this.markers = this.markers.filter((a) => !a.pc || alive.has(a.pc))
    }
    const fresh = new Map()
    const world = this.world()
    const rotating = turn && world.id === turn.wid && world.rev === turn.rev + 1 && world.items.includes(turn.next)
    for (const m of this.members.values()) {
      if (!rotating || !this.pushHeading(m, turn)) this.push(m, false, fresh)
    }
  }
  // Only ever patch a miniature that is already in this seat's filtered
  // scene. Copy from that projection so host-only fields cannot be sent.
  pushHeading(m, { wid, rev, next }) {
    const row = this.cache.get(m.id)
    const scene = row?.world
    if (!scene || scene.id !== wid || scene.rev !== rev) return false
    const index = scene.items.findIndex((i) => i.id === next.id)
    if (index >= 0) {
      const old = scene.items[index]
      const updated = { ...old, rot: next.rot }
      const packet = {
        t: 'state',
        ...row.state,
        seq: row.seq + 1,
        rev: rev + 1,
        keys: [...row.keys],
        defs: [],
        ops: [{ bucket: 'items', id: old.id, old, next: updated }],
      }
      if (!this.link.send(m.id, packet)) return true
      row.seq++
      scene.items[index] = updated
    }
    scene.rev = rev + 1
    return true
  }
  push(m, full = false, fresh = new Map()) {
    const w = this.world()
    if (m.pc && !w?.items.some((i) => i.id === m.pc && i.role === 'pc' && !i.hidden && !i.private)) {
      this.turns.get(m.pc)?.stream.cancel()
      m.pc = null
      full = true
    }
    const key = m.role + ':' + (m.pc || '')
    if (!fresh.has(key)) fresh.set(key, serialWorld(w, this.reg, m, this.focus, this.blackout))
    const next = fresh.get(key),
      old = this.cache.get(m.id),
      prior = old?.world
    const snapshot = full || !old || !prior || !next || prior.id !== next.id
    const versions = needed(this.reg, next),
      keys = [...versions.keys()],
      defs = []
    for (const [k, d] of versions) if (snapshot || !old.keys.has(k)) defs.push([k, d])
    const markers = this.markers.filter((a) => {
      if (!next || (m.role === 'table' && this.blackout)) return false
      if (m.role === 'player' && (a.owner !== m.id || m.pc !== a.pc)) return false
      if (a.pc && !next.items.some((i) => i.id === a.pc)) return false
      if (!visible(next, a.anchor || a.target)) return false
      if (!a.pc && m.role !== 'dm' && !visible(next, a.start)) return false
      return true
    })
    const state = {
      seat: this.who(m),
      markers,
      blackout: m.role !== 'player' && this.blackout,
      focus: m.role === 'dm' ? this.focus : undefined,
    }
    if (!full && old && !prior && !next && same(state, old.state)) return
    const seq = (old?.seq || 0) + 1
    const msg = { t: 'state', seq, ...state, keys, defs, rev: next?.rev }
    if (snapshot) msg.world = next
    else {
      msg.ops = difference(prior, next)
      if (
        !msg.ops.length &&
        !defs.length &&
        same(state, old.state) &&
        prior.rev === next.rev &&
        old.keys.size === keys.length
      )
        return
    }
    if (this.link.send(m.id, msg)) {
      this.cache.set(m.id, { world: copy(next), seq, keys: new Set(keys), state: copy(state) })
      if (snapshot && this.cam && m.role === 'table' && !this.blackout)
        this.link.send(m.id, { t: 'camera', cam: this.cam })
    }
  }
  receive(msg) {
    if (!plain(msg)) return
    if (msg.t === 'note') {
      if (msg.action) this.inFlight.delete(msg.action)
      this.notice(text(msg.msg, 160))
      return
    }
    if (msg.t === 'camera') {
      if (this.me.role === 'table' && !this.blackout && cameraOK(msg.cam)) this.api.camera?.(msg.cam)
      return
    }
    if (msg.t === 'preview') {
      if (this.me.role === 'dm') this.showGhost(msg.value)
      return
    }
    if (msg.t !== 'state' || msg.seat?.id !== this.me.id) return
    const full = Object.hasOwn(msg, 'world')
    if (!full && (this.sequence + 1 !== msg.seq || !this.remote)) {
      this.link.send('host', { t: 'refresh' })
      return
    }
    try {
      const next = full ? msg.world : patch(this.remote, msg.ops, true)
      if (next) next.rev = msg.rev
      if (!next && !full) throw Error('Missing snapshot')
      const sets = new Map(full ? [] : this.received)
      for (const [k, d] of msg.defs) sets.set(k, d)
      const live = new Map(),
        defs = [],
        pins = []
      for (const k of msg.keys) {
        const def = sets.get(k)
        if (!def) throw Error('Missing design')
        live.set(k, def)
        ;(k.startsWith('pin:') ? pins : defs).push(def)
      }
      if (full || msg.defs.length || live.size !== this.received.size) {
        this.reg.adopt(defs, pins)
        this.assetEpoch++
      }
      this.received = live
      this.sequence = msg.seq
      this.remote = next
      this.markers = msg.markers
      this.blackout = !!msg.blackout
      this.focus = msg.focus || 'party'
      if (this.assigned !== msg.seat.pc) this.outgoingTurns.cancel()
      Object.assign(this.me, msg.seat)
      this.change()
    } catch (e) {
      this.remote = null
      this.markers = []
      this.change()
      if (!full) this.link.send('host', { t: 'refresh' })
      this.notice('Could not display the updated scene. Rejoin to request it again.')
      console.warn(e)
    }
  }
  tell(id, msg, action) {
    return this.link.send(id, { t: 'note', msg, action })
  }
  command(m, packet) {
    if (!plain(packet)) return
    const dm = m.role === 'dm',
      cap = m.caps || {}
    switch (packet.t) {
      case 'refresh':
        this.push(m, true)
        break
      case 'character': {
        if (m.role !== 'player') return
        const c = character(packet.value, this.reg)
        if (
          !c ||
          [c.asset, c.weapon, c.armour].some(
            (id) =>
              id &&
              id !== 'none' &&
              id !== 'default' &&
              !this.reg.base.has(id) &&
              ![...(this.cache.get(m.id)?.keys || [])].some((k) => k.startsWith('def:' + id + '@')),
          )
        )
          return this.tell(m.id, 'Choose a character available on the host.')
        m.character = c
        this.notice(m.name + ' requested ' + c.name)
        this.change()
        this.tell(m.id, 'Character sent to the DM.')
        break
      }
      case 'mark':
        if (m.role !== 'table') this.addMarker(packet.value, m)
        break
      case 'turn':
        this.receiveTurn(m, packet)
        break
      case 'clearMarkers':
        if (packet.wid === this.world()?.id && (m.role === 'player' || dm))
          this.clearOwnedMarkers(dm && cap.move ? null : m.id)
        break
      case 'dismiss': {
        const a = this.markers.find((x) => x.id === packet.id)
        if (a && (a.owner === m.id || (dm && cap.move))) this.dismiss(packet.id)
        break
      }
      case 'edit': {
        if (!dm || !idOK(packet.action)) return
        if (packet.wid !== this.world()?.id) {
          this.tell(m.id, 'The host changed worlds. Try again in the active scene.')
          this.push(m, true)
          return
        }
        if (this.inFlight.has(packet.action)) return
        if (this.inFlight.size >= 4096) this.inFlight.delete(this.inFlight.values().next().value)
        this.inFlight.add(packet.action)
        const label = text(packet.label, 60) || 'Shared edit'
        const ops = this.check(m, packet.ops)
        if (!ops) {
          this.tell(m.id, 'That edit needs review. Check the current area and your access.', packet.action)
          this.push(m, true)
          return
        }
        const direct = cap.publish && !ops.some((op) => op.next?.hidden)
        if (direct) {
          if (this.commit(ops, label, m.id)) this.tell(m.id, 'Applied · ' + label, packet.action)
          else {
            this.tell(m.id, 'The area changed. Check the current scene and retry.', packet.action)
            this.push(m, true)
          }
        } else {
          if (this.pending.length >= 100) {
            this.tell(m.id, 'The review queue is full. Ask the host to clear requests.', packet.action)
            return
          }
          this.pending.push({ id: packet.action, label, name: m.name, ops, author: m.id })
          this.notice(m.name + ' submitted ' + label)
          this.change()
          this.tell(m.id, 'Sent to the host for review.', packet.action)
        }
        break
      }
      case 'camera':
        if (dm && cap.tv && cameraOK(packet.cam)) this.camera(packet.cam)
        break
      case 'table':
        if (
          dm &&
          cap.tv &&
          (packet.focus === 'party' ||
            this.cache.get(m.id)?.world?.items.some((i) => i.role === 'pc' && i.id === packet.focus))
        )
          this.table(packet.focus, !!packet.blackout)
        break
      case 'preview':
        if (dm && (cap.move || cap.build) && pos(packet.value))
          this.relayGhost({ ...pos(packet.value), label: m.name + ' · ' + text(packet.value.label, 32) }, m.id)
    }
  }
  check(m, raw) {
    const src = this.world(),
      scope = this.cache.get(m?.id)?.world
    if (
      !src ||
      !scope ||
      m?.role !== 'dm' ||
      scope.id !== src.id ||
      !Array.isArray(raw) ||
      !raw.length ||
      raw.length > 8192
    )
      return null
    const caps = m.caps || {},
      seen = new Set(),
      out = []
    const allowed = new Set(this.reg.base.keys())
    for (const key of this.cache.get(m.id).keys) allowed.add(key.slice(key.indexOf(':') + 1, key.lastIndexOf('@')))
    const allowedAsset = (id, pin) =>
      allowed.has(id) &&
      !!this.reg.get(id, pin) &&
      (!pin ||
        pin === this.reg.get(id)?.rev ||
        pin === this.reg.base.get(id)?.rev ||
        this.cache.get(m.id).keys.has('pin:' + id + '@' + pin))
    const projected = {
      cells: new Map(scope.cells.map((i) => [i.id, i])),
      items: new Map(scope.items.map((i) => [i.id, i])),
    }
    const master = {
      cells: new Map(src.cells.map((i) => [i.id, i])),
      items: new Map(src.items.map((i) => [i.id, i])),
    }
    for (const change of raw) {
      if (!plain(change)) return null
      const { bucket, id, old, next } = keepFacing(change, projected.items.get(change.id))
      if (!idOK(id) || seen.has(bucket + ':' + id) || !['items', 'cells', 'settings'].includes(bucket)) return null
      seen.add(bucket + ':' + id)
      if (bucket === 'settings') {
        if (!caps.build || !settings.includes(id) || src[id] !== old) return null
        if (id === 'weather' || id === 'sunColor') {
          if (
            !validName(next) ||
            (id === 'weather' &&
              !weather.includes(next) &&
              (!allowedAsset(next) || this.reg.get(next)?.kind !== 'effect')) ||
            (id === 'sunColor' && !/^#[0-9a-f]{6}$/i.test(next))
          )
            return null
        } else if (!numeric(next) || (id === 'unit' && next <= 0)) return null
        out.push({ bucket, id, old, next })
        continue
      }
      const terrain = bucket === 'cells',
        existing = master[bucket].get(id) ?? null
      if (terrain ? !caps.build : !caps.move && !caps.build) return null
      if (
        !same(old, projected[bucket].get(id) ?? null) ||
        !!old !== !!existing ||
        existing?.private ||
        existing?.hidden
      )
        return null
      const keys = terrain ? cells : items
      if (existing && !same(pick(existing, keys), old)) return null
      const structure =
        !terrain && existing && ['wall', 'roof'].includes(this.reg.get(existing.asset, existing.pin)?.kind)
      if (!next) {
        if (next !== null || !existing || (!terrain && (structure ? !caps.build : !caps.move))) return null
        out.push({ bucket, id, old: existing, next: null })
        continue
      }
      if (!validFields(next, [...keys, 'hidden', 'private']) || next.id !== id || !pos(next) || next.private)
        return null
      if (terrain) {
        if (
          !Number.isInteger(next.x) ||
          !Number.isInteger(next.z) ||
          !allowedAsset(next.mat, next.pin) ||
          (next.liquid && !allowedAsset(next.liquid)) ||
          next.hidden
        )
          return null
        if (next.faces && Object.values(next.faces).some((v) => !allowedAsset(v))) return null
      } else {
        const d = this.reg.get(next.asset, next.pin)
        if (!d || !allowedAsset(next.asset, next.pin)) return null
        if (existing && !caps.move && !structure) {
          // A builder can lift pieces together with their floor but cannot move them independently.
          if (
            !same({ ...old, y: next.y }, next) ||
            !raw.some(
              (op) =>
                op?.bucket === 'cells' &&
                op.old &&
                op.next &&
                Math.round(old.x) === op.old.x &&
                Math.round(old.z) === op.old.z &&
                Math.abs(old.y - (op.old.liquid ? op.old.level : op.old.y)) < 0.59 &&
                Math.abs(op.next.y - op.old.y - (next.y - old.y)) < 0.001,
            )
          )
            return null
        }
        for (const key of ['weapon', 'armour'])
          if (next[key] && !['none', 'default'].includes(next[key]) && !allowedAsset(next[key])) return null
        if (
          !caps.build &&
          (structure || ['wall', 'roof'].includes(d.kind)) &&
          (!existing || ['asset', 'scale', 'rot', 'x', 'y', 'z', 'parent'].some((k) => old[k] !== next[k]))
        )
          return null
        if (
          next.parent &&
          !projected.items.has(next.parent) &&
          !raw.some((op) => op.bucket === 'items' && op.id === next.parent && op.next)
        )
          return null
        if (next.parent === next.id) return null
      }
      // Retain host-only per-instance fields while applying shared field edits.
      const data = copy(next)
      for (const [k, v] of Object.entries(existing || {}))
        if (!keys.includes(k) && k !== 'hidden' && k !== 'private') data[k] = v
      out.push({ bucket, id, old: existing, next: data })
    }
    const revised = patch(src, out)
    if (!revised) return null
    const touches = out.filter(
      (o) =>
        o.bucket === 'cells' &&
        o.old &&
        (!o.next || o.next.y !== o.old.y || o.next.x !== o.old.x || o.next.z !== o.old.z),
    )
    if (
      touches.some((o) =>
        revised.items.some(
          (i) =>
            Math.round(i.x) === o.old.x &&
            Math.round(i.z) === o.old.z &&
            Math.abs(i.y - o.old.y) < 0.01 &&
            !seen.has('items:' + i.id),
        ),
      )
    )
      return null
    const hierarchy = new Map(revised.items.map((i) => [i.id, i.parent]))
    for (const o of out) {
      if (o.bucket === 'items' && o.next?.parent) {
        let p = o.id,
          depth = 0
        while (p) {
          if (++depth > 64 || !hierarchy.has(p)) return null
          p = hierarchy.get(p)
        }
      }
    }
    return copy(out)
  }
  commit(ops, label, author, turning = false) {
    const before = this.publications
    const accepted = this.api.commit?.(ops, label, author)
    if (accepted) {
      if (before === this.publications) {
        this.publish()
        this.change()
      } else if (!turning) this.change()
    }
    return !!accepted
  }
  character(value) {
    if (this.me?.role !== 'player') return false
    return this.link.send('host', { t: 'character', value: pick(value, ['name', 'asset', ...look]) })
  }
  resetTurns() {
    this.outgoingTurns.cancel()
    this.turnDelta = null
    for (const row of this.turns.values()) row.stream.cancel()
    this.turns.clear()
  }
  turn(pc, degrees) {
    if (
      this.me?.role !== 'player' ||
      !this.link.connected ||
      !pc ||
      this.assigned !== pc ||
      !Number.isFinite(degrees) ||
      !this.remote?.items.some((i) => i.id === pc && i.role === 'pc')
    )
      return false
    return this.outgoingTurns.enqueue({ t: 'turn', wid: this.remote.id, pc, rot: heading(degrees) })
  }
  receiveTurn(m, packet) {
    // Read only the angle. A turn cannot change coordinates, a parent, a
    // carried item, or any other property even if the guest sends one.
    const pc = m.pc
    if (
      m.role !== 'player' ||
      !pc ||
      pc !== packet.pc ||
      packet.wid !== this.world()?.id ||
      !numeric(packet.rot, 360) ||
      packet.rot < 0
    )
      return false
    let row = this.turns.get(pc)
    if (!row) {
      const limiter = new SpinLimiter(false)
      const stream = new TurnStream(({ seat, world, angle }) => {
        if (seat !== this.members.get(seat.id) || seat.pc !== pc || seat.role !== 'player') return false
        const w = this.world()
        if (!w || w.id !== world || !this.cache.get(seat.id)?.world?.items.some((i) => i.id === pc)) return false
        const old = w.items.find((i) => i.id === pc && i.role === 'pc' && !i.hidden && !i.private)
        if (!old) return false
        const rot = limiter.turn(old.rot || 0, angle)
        if (rot === old.rot) return true
        const next = { ...old, rot }
        const get = (id, revision) => this.reg.get(id, revision)
        const d = get(old.asset, old.pin)
        // Facing has no effect on sight for ordinary miniatures. Rotating a
        // beam, sight blocker or unusual PC still needs a full visibility pass.
        if (
          d?.kind === 'hero' &&
          !d.blocker &&
          !['smoke', 'fog'].includes(d.shape) &&
          !lights({ items: [old] }, get).some((light) => light.spread < 355)
        )
          this.turnDelta = { wid: w.id, rev: w.rev, next }
        try {
          return this.commit([{ bucket: 'items', id: pc, old, next }], 'Turn miniature', seat.id, true)
        } finally {
          this.turnDelta = null
        }
      })
      row = { stream }
      this.turns.set(pc, row)
    }
    row.seat = m.id
    return row.stream.enqueue({ seat: m, world: packet.wid, angle: packet.rot })
  }
  edit(ops, label = 'Shared edit') {
    if (!this.me) return this.commit(ops, label, 'host')
    if (!this.remote || this.me.role !== 'dm' || !ops?.length) return false
    return this.link.send('host', { t: 'edit', action: uid(), wid: this.remote.id, ops, label })
  }
  review(id, accepted) {
    if (this.me) return false
    const index = this.pending.findIndex((p) => p.id === id)
    if (index < 0) return false
    const request = this.pending[index],
      member = this.members.get(request.author)
    if (!member) {
      this.pending.splice(index, 1)
      this.change()
      return false
    }
    const valid =
      accepted &&
      this.check(
        member,
        request.ops.map((op) => ({
          ...op,
          old: op.old && op.bucket !== 'settings' ? pick(op.old, op.bucket === 'cells' ? cells : items) : op.old,
          next:
            op.next && op.bucket !== 'settings'
              ? pick(op.next, [...(op.bucket === 'cells' ? cells : items), 'hidden'])
              : op.next,
        })),
      )
    if (accepted && (!valid || !this.commit(valid, request.label, request.author))) {
      this.notice('The area or permissions changed. Review the draft or decline it.')
      this.tell(member.id, 'The edit conflicts with a newer change. Review it with the host.')
      return false
    }
    this.pending.splice(index, 1)
    this.change()
    this.tell(member.id, (accepted ? 'Applied · ' : 'Declined · ') + request.label, request.id)
    return true
  }
  mark(marker) {
    if (this.me) {
      if (this.me.role === 'table') return false
      return this.link.send('host', { t: 'mark', value: marker })
    }
    return this.addMarker(marker)
  }
  addMarker(raw, m = null) {
    if (!plain(raw) || !pos(raw.target) || !['Attention', 'Move', 'Attack'].includes(raw.type)) return false
    const scene = m ? this.cache.get(m.id)?.world : this.world(),
      pc = m?.role === 'player' ? m.pc : raw.pc
    const piece = scene?.items.find((i) => i.id === pc),
      anchor = pos(raw.anchor) || pos(raw.target)
    if (
      m &&
      (!scene ||
        (m.role === 'player' && (!piece || (raw.pc && raw.pc !== pc))) ||
        !visible(scene, anchor) ||
        dist(anchor, raw.target) > 160)
    ) {
      this.tell(m.id, 'Place a marker on a visible surface or object.')
      return false
    }
    const start = m?.role === 'player' ? pos(piece) : pos(raw.start) || pos(piece) || anchor
    const record = {
      id: !m && idOK(raw.id) ? raw.id : uid(),
      type: raw.type,
      owner: m?.id || 'host',
      sender: m?.name || text(raw.sender || 'DM'),
      pc: piece?.id || null,
      start,
      target: pos(raw.target),
      anchor,
    }
    if (this.markers.length >= 128) this.markers.shift()
    this.markers.push(record)
    this.publish()
    this.change()
    return record
  }
  dismiss(id) {
    if (this.me) return this.link.send('host', { t: 'dismiss', id })
    const n = this.markers.length
    this.markers = this.markers.filter((m) => m.id !== id)
    if (n !== this.markers.length) {
      this.publish()
      this.change()
      return true
    }
    return false
  }
  clearMarkers() {
    if (this.me) {
      if (this.me.role === 'table' || !this.remote) return false
      return this.link.send('host', { t: 'clearMarkers', wid: this.remote.id })
    }
    return this.clearOwnedMarkers(null)
  }
  clearOwnedMarkers(owner) {
    const kept = owner ? this.markers.filter((m) => m.owner !== owner) : []
    if (kept.length === this.markers.length) return true
    this.markers = kept
    this.publish()
    this.change()
    return true
  }
  camera(v) {
    if (!cameraOK(v)) return false
    if (this.me) return this.me.role === 'dm' && this.me.caps.tv && this.link.send('host', { t: 'camera', cam: v })
    this.cam = { at: [...v.at], pos: [...v.pos] }
    if (!this.blackout)
      for (const m of this.members.values())
        if (m.role === 'table') this.link.send(m.id, { t: 'camera', cam: this.cam })
    return true
  }
  table(focus = 'party', blackout = false) {
    if (this.me)
      return this.me.role === 'dm' && this.me.caps.tv && this.link.send('host', { t: 'table', focus, blackout })
    this.focus = focus || 'party'
    this.blackout = !!blackout
    this.publish()
    this.change()
    return true
  }
  preview(value) {
    if (!pos(value)) return false
    const v = { ...pos(value), label: text(value.label || 'Editing', 32) }
    if (this.me) return this.me.role === 'dm' && this.link.send('host', { t: 'preview', value: v })
    if (!this.members.size) return false
    const c = this.world()
    if (
      c.items.some((i) => (i.private || i.hidden) && dist(v, i) < 0.8) ||
      c.cells.some((i) => i.private && dist(v, i) < 1.5)
    )
      return false
    return this.relayGhost({ ...v, label: 'Host · ' + v.label }, 'host')
  }
  relayGhost(value, from) {
    if (from !== 'host') this.showGhost(value)
    for (const m of this.members.values())
      if (m.role === 'dm' && m.id !== from) this.link.send(m.id, { t: 'preview', value })
    return true
  }
  showGhost(value) {
    if (!pos(value)) return
    clearTimeout(this.ghostTimer)
    this.ghost = { ...pos(value), label: text(value.label, 70) }
    this.change()
    this.ghostTimer = setTimeout(() => {
      this.ghost = null
      this.change()
    }, 3200)
  }
}
