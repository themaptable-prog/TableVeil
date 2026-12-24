import { captureSightings, encounterProjection, changeEncounter } from './encounter.js'
import { atlasWindow, atlasPatch, atlasRoster } from './atlas.js'
// TableVeil session. The transport authenticates seats; the host alone evaluates edits,
// illumination, focus, protected layers, placement and what each device needs to draw.
import { Link } from './link.js'
import {
  copy,
  uid,
  same,
  patch,
  difference,
  sightWorld,
  canSeePoint,
  dist,
  keepFacing,
  lights,
  inverse,
  validBounds,
  lowerBound,
  supportingSurface,
} from './world.js'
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
  ['pos', 'at'].every(
    (k) => Array.isArray(p[k]) && p[k].length === 3 && p[k].every((v) => numeric(v, 50000)),
  ) &&
  (p.mode === undefined || p.mode === 'free' || p.mode === 'pin') &&
  (p.roll === undefined || numeric(p.roll, Math.PI)) &&
  (p.lens === undefined || (numeric(p.lens, 110) && p.lens >= 8))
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
const settings = ['ambient', 'sun', 'sunColor', 'azimuth', 'elevation', 'weather', 'fog', 'unit', 'skyTime', 'moonDay']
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
const organisation = ['building', 'group', 'cover', 'storey', 'feature', 'protected']
const cells = [
  ...organisation,
  'clarity',
  'id',
  'x',
  'y',
  'z',
  'mat',
  'faces',
  'corners',
  'base',
  'openTop',
  'openBottom',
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
  ...organisation,
  'anchorMode',
  'offsetY',
  'fallID',
  'fallTime',
  'fixedBase',
  'id',
  'x',
  'y',
  'z',
  'rot',
  'scale',
  'baseWidth',
  'baseDepth',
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
const fieldSets = new WeakMap()
function pick(source, keys) {
  if (!fieldSets.has(keys)) fieldSets.set(keys, new Set(keys))
  const allowed = fieldSets.get(keys),
    data = {}
  for (const k of Object.keys(source)) if (allowed.has(k) && source[k] !== undefined) data[k] = source[k]
  return data
}

// Use only the seat's filtered scene here. Face picks carry the tile centre
// and actual contact height, including the underside of an overhead slab.
export function visiblePoint(scene, p) {
  if (!scene || !pos(p)) return false
  return (
    scene.cells.some((c) => {
      if (c.private || c.hidden || Math.abs(c.x - p.x) > 0.55 || Math.abs(c.z - p.z) > 0.55) return false
      const top = c.openTop
        ? Infinity
        : Math.max(c.y + Math.max(0, ...(c.corners || [])), c.liquid ? (c.level ?? c.y) : -Infinity)
      return p.y >= lowerBound(c) - 0.1 && p.y <= top + 0.1
    }) ||
    scene.items.some(
      (i) =>
        !i.private &&
        !i.hidden &&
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
    if (k === 'baseWidth' || k === 'baseDepth') {
      if (!Number.isFinite(v) || v < 0.125 || v > 32 || !Number.isInteger(v * 8)) return false
      continue
    }
    if (['group', 'cover', 'building', 'feature', 'fallID'].includes(k)) {
      if (!validName(v)) return false
      continue
    }
    if (
      k === 'anchorMode' &&
      !['ground', 'fixed', 'clearance', 'surface', 'depth', 'bed', 'ceiling'].includes(v)
    )
      return false
    if (k === 'clarity' && (!numeric(v, 1) || v < 0.05)) return false
    if (k === 'fallTime' && (!numeric(v, 10) || v < 0)) return false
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
    if (k === 'scale') {
      if (!numeric(v, 64) || v < 1 / 64) return false
      continue
    }
    if (k.endsWith('Scale') || k === 'eyeSpacing') {
      if (!numeric(v, 24) || v < 0.02) return false
      continue
    }
    if (
      [
        'fixedBase',
        'protected',
        'openTop',
        'openBottom',
        'open',
        'on',
        'invisible',
        'hidden',
        'locked',
        'important',
        'private',
      ].includes(k)
    ) {
      if (typeof v !== 'boolean') return false
      continue
    }
    if (
      [
        'x',
        'y',
        'z',
        'base',
        'storey',
        'offsetY',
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
function atSeat(world, m) {
  if (!world?.atlas || m?.role !== 'dm' || !m.zone) return world
  return atlasWindow(world, m.zone.x, m.zone.z)
}
function cleanCover(s, scene) {
  if (!s || !scene) return null
  const allowed = new Set()
  for (const c of scene.cells) allowed.add(c.id)
  for (const i of scene.items) allowed.add(i.id)
  const ids = (k) => (Array.isArray(s[k]) ? s[k].filter((v) => allowed.has(v)).slice(0, 32768) : [])
  return { hidden: ids('hidden'), shown: ids('shown'), solo: ids('solo'), auto: !!s.auto }
}
// A co-DM can locate a distant actor without first loading its district. Share
// only directory fields. Definitions, equipment, private notes and the terrain
// recipe never travel as part of the directory.
const directoryFields = ['id', 'role', 'asset', 'pin', 'x', 'y', 'z', 'invisible']
function publicRoster(scene, loaded, reg) {
  const rows = []
  for (const i of atlasRoster(scene)) {
    if (i.private || i.hidden || loaded.has(i.id)) continue
    const entry = pick(i, directoryFields)
    entry.name = text(i.name || reg.get(i.asset, i.pin)?.name, 120)
    rows.push(entry)
  }
  return rows
}
function rosterChanges(prior, next) {
  const old = new Map(prior.map((i) => [i.id, i]))
  const rows = []
  for (const i of next) {
    if (!same(i, old.get(i.id))) rows.push(i)
    old.delete(i.id)
  }
  if (rows.length || old.size) return { rows, remove: [...old.keys()] }
}
function serialWorld(world, reg, member, focus, blackout) {
  if (!world) return null
  if (member.role === 'player' && !member.pc) return null
  if (member.role === 'table' && blackout) return blank()
  const dm = member.role === 'dm'
  const publicRow = (row, keys) => {
    const v = pick(row, keys)
    if (!dm) {
      if (v.group?.startsWith('paint:')) delete v.group
      delete v.feature
      delete v.protected
    }
    return v
  }
  let scene = dm
    ? atSeat(world, member)
    : sightWorld(world, (id, rev) => reg.get(id, rev), member.role === 'table' ? focus : member.pc)
  if (!dm && !scene.cells.length && !scene.items.length) return blank()
  let visibleItems = scene.items.filter((i) => !i.private && !i.hidden)
  const has = new Set(visibleItems.map((i) => i.id))
  const publicItems = visibleItems.map((i) => {
    const item = publicRow(i, items)
    if (item.parent && !has.has(item.parent)) {
      delete item.parent
      delete item.socket
    }
    return item
  })
  return {
    ...pick(scene, ['id', 'rev', ...settings]),
    name: dm ? text(scene.name, 100) : 'TableVeil',
    ...(dm && scene.atlas
      ? {
          zone: { size: scene.atlas.size, x: scene.atlas.x, z: scene.atlas.z },
          roster: publicRoster(scene, has, reg),
        }
      : {}),
    items: publicItems,
    cells: scene.cells.filter((c) => !c.private && !c.hidden).map((c) => publicRow(c, cells)),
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
    this.initStatus()
    this.reg = registry
    this.api = api
    this.coverState = null
    this.assetEpoch = 0
    this.remote = null
    this.encounter = null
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
      (packet) => this.assigned === packet.pc && this.remote?.id === packet.wid && this.sendAction(packet),
    )
    this.link = new Link({
      stageOnClose: !!api.closed,
      onJoin: (m) => {
        this.cache.delete(m.id)
        this.push(m, true)
        this.notice(m.name + ' joined')
        this.change()
      },
      onLeave: (id) => {
        for (const row of this.turns.values()) if (row.seat === id) row.stream.cancel()
        this.cache.delete(id)
        if (this.pauseRequests.some((p) => p.id === id)) {
          this.pauseRequests = this.pauseRequests.filter((p) => p.id !== id)
          this.broadcastStatus()
        }
        if (this.paused && [...this.link.resumes.values()].some((r) => r.seat.id === id)) {
          // An interrupted seat can resume without losing its submitted requests.
          this.change()
          return
        }
        this.pending = this.pending.filter((p) => p.author !== id)
        this.markers = this.markers.filter((p) => p.owner !== id)
        this.publish()
        this.change()
      },
      onReady: () => {
        // No input until the host has supplied both the projection and its state.
        this.initStatus('inactive')
        this.outgoingTurns.cancel()
        this.sequence = 0
        this.received.clear()
        this.remote = null
        this.encounter = null
        this.markers = []
        this.pending = []
        this.reg.adopt([], [])
        this.change()
      },
      onClose: (reason, info) => this.end(reason, info),
      onStatus: () => {
        if (this.link.mode === 'host' && this.link.connected && !this.hosted) {
          this.hosted = true
          this.change()
        }
        if (this.me && !this.link.connected && this.status !== 'inactive') {
          // Preserve only this seat's last projection while Link retries. The
          // host is authoritative again after a fresh, filtered state arrives.
          this.status = 'inactive'
          this.stopInput()
          this.change()
        }
      },
      onData: (id, m) => {
        if (id === 'host' && this.me) this.receive(m)
        else if (this.members.has(id) && this.link.mode === 'host') this.command(this.members.get(id), m)
      },
    })
  }
  initStatus(status = 'active') {
    this.status = status
    this.statusEpoch = 0
    this.pausedBy = ''
    this.pauseRequests = []
    this.histories = new WeakMap()
    this.historyVersion = 0
    this.canUndo = this.canRedo = false
  }
  get active() {
    return this.status === 'active' && (!this.me || this.link.connected)
  }
  get paused() {
    return this.status === 'paused'
  }
  stopInput() {
    this.outgoingTurns.cancel()
    // Keep the spin allowances, cancel only unsent changes.
    for (const row of this.turns.values()) row.stream.cancel()
    this.turnDelta = null
    this.ghost = null
    clearTimeout(this.ghostTimer)
  }
  statusFor(member) {
    const dm = member.role === 'dm'
    const history = dm && this.histories.get(member)
    return {
      status: this.status,
      epoch: this.statusEpoch,
      pausedBy: this.pausedBy,
      pauseRequests: dm ? this.pauseRequests : this.pauseRequests.filter((p) => p.id === member.id),
      canUndo: !!(history && member.caps?.publish && history.undo.length),
      canRedo: !!(history && member.caps?.publish && history.redo.length),
      historyVersion: history?.version || 0,
    }
  }
  notifyStatus(member) {
    if (this.members.get(member.id) === member)
      this.link.send(member.id, { t: 'status', id: member.id, ...this.statusFor(member) })
  }
  broadcastStatus() {
    // Status changes are independent of map size and never carry world data.
    for (const m of this.members.values()) this.notifyStatus(m)
  }
  applyStatus(msg) {
    if (
      !Number.isSafeInteger(msg.epoch) ||
      msg.epoch < this.statusEpoch ||
      !['active', 'paused'].includes(msg.status)
    )
      return false
    if (msg.t === 'status') {
      // A reconnect must install its fresh filtered world before taking
      // input. A late status update by itself cannot reactivate a seat.
      if (!this.sequence || !this.link.connected || this.status === 'inactive') return false
      if (
        msg.epoch === this.statusEpoch &&
        msg.status === this.status &&
        msg.historyVersion === this.historyVersion &&
        msg.canUndo === this.canUndo &&
        msg.canRedo === this.canRedo &&
        same(msg.pauseRequests, this.pauseRequests)
      )
        return false
    }
    if (msg.epoch !== this.statusEpoch || msg.status === 'paused') this.stopInput()
    this.status = msg.status
    this.statusEpoch = msg.epoch
    this.pausedBy = text(msg.pausedBy)
    this.pauseRequests = Array.isArray(msg.pauseRequests)
      ? msg.pauseRequests.filter((p) => idOK(p?.id)).map((p) => ({ id: p.id, name: text(p.name) }))
      : []
    this.canUndo = !!msg.canUndo
    this.canRedo = !!msg.canRedo
    this.historyVersion = msg.historyVersion || 0
    return true
  }
  sendAction(data) {
    return this.active && !!this.me && this.link.send('host', { ...data, epoch: this.statusEpoch })
  }
  requestPause() {
    if (this.me?.role !== 'player' || this.pauseRequests.length) return false
    return this.sendAction({ t: 'askPause' })
  }
  dismissPause(id) {
    if (!this.active || !idOK(id)) return false
    if (this.me) return this.me.role === 'dm' && this.sendAction({ t: 'dismissPause', id })
    if (!this.pauseRequests.some((p) => p.id === id)) return false
    this.pauseRequests = this.pauseRequests.filter((p) => p.id !== id)
    this.broadcastStatus()
    this.tell(id, 'The DM dismissed your pause request.')
    this.change()
    return true
  }
  setPaused(paused) {
    if (typeof paused !== 'boolean' || this.status === 'inactive' || paused === this.paused) return false
    if (this.me)
      return (
        this.me.role === 'dm' &&
        this.link.connected &&
        this.link.send('host', { t: 'pause', value: paused, epoch: this.statusEpoch })
      )
    return this.applyPause(paused, 'Host')
  }
  applyPause(paused, actor) {
    if (this.me || paused === this.paused) return false
    this.status = paused ? 'paused' : 'active'
    this.pausedBy = paused ? text(actor) : ''
    this.statusEpoch++
    this.pauseRequests = []
    this.stopInput()
    this.broadcastStatus()
    this.change()
    this.notice(text(actor) + (paused ? ' paused the session.' : ' resumed the session.'))
    return true
  }
  historyFor(m) {
    if (!this.histories.has(m)) this.histories.set(m, { undo: [], redo: [], version: 0 })
    return this.histories.get(m)
  }
  liveUndo(back = true) {
    if (!this.active || !this.remote || this.me?.role !== 'dm') return false
    if (!this.me.caps?.publish) {
      this.notice('Only published edits with live access can be reversed.')
      return false
    }
    if (!(back ? this.canUndo : this.canRedo)) {
      this.notice(back ? 'Nothing to undo.' : 'Nothing to redo.')
      return false
    }
    return this.sendAction({ t: 'history', back: !!back, wid: this.remote.id, version: this.historyVersion })
  }
  applyHistory(m, packet) {
    // The guest asks only for a direction. The authoritative journal stays
    // on the host, including any private fields to restore after a deletion.
    if (
      !this.active ||
      !m.caps?.publish ||
      packet.wid !== this.world()?.id ||
      typeof packet.back !== 'boolean'
    )
      return false
    const history = this.historyFor(m),
      back = packet.back
    const from = back ? history.undo : history.redo,
      to = back ? history.redo : history.undo
    const entry = from.at(-1)
    if (!entry || history.version !== packet.version) {
      this.notifyStatus(m)
      return false
    }
    const ops = back ? inverse(entry.ops) : entry.ops
    const projection = ops.map(({ bucket, id, old, next }) => {
      const project = (v) => (!v || bucket === 'settings' ? v : pick(v, bucket === 'cells' ? cells : items))
      return { bucket, id, old: project(old), next: project(next) }
    })
    // Re-evaluate current visibility, capabilities and support rules. Also
    // reject a divergence in fields omitted from the shared projection.
    if (!this.check(m, projection, back, entry.zone) || !atlasPatch(this.world(), ops)) {
      this.tell(m.id, 'A newer change or your access prevents this undo or redo.')
      return false
    }
    const label = (back ? 'Undo · ' : 'Redo · ') + entry.label
    from.pop()
    to.push(entry)
    history.version++
    if (!this.commit(ops, label, m.id, false, true)) {
      history.version--
      from.push(to.pop())
      this.tell(m.id, 'The scene changed. Review the current position.')
      return false
    }
    this.notifyStatus(m)
    this.tell(m.id, label)
    return true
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
  end(reason, { mode, seat, voluntary = true, revoked = false, retain = true } = {}) {
    const role = seat?.role || (mode === 'host' ? 'host' : null)
    const keep =
      retain &&
      !voluntary &&
      !revoked &&
      seat &&
      this.remote &&
      this.remote.id !== 'lobby' &&
      (role !== 'player' || seat.pc) &&
      (role !== 'table' || !this.blackout)
    const snapshot = {
      role,
      reason,
      voluntary,
      revoked,
      status: 'inactive',
      seat: keep ? this.who(seat) : null,
      world: keep ? this.remote : null,
      markers: keep ? this.markers : [],
      definitions: new Map(keep ? this.received : []),
    }
    this.initStatus()
    this.resetTurns()
    this.coverState = null
    this.hosted = false
    this.remote = null
    this.encounter = null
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
    try {
      this.api.closed?.(snapshot)
    } finally {
      this.change()
    }
  }
  reset() {
    if (this.me || !this.active) return false
    this.histories = new WeakMap()
    this.pauseRequests = []
    this.coverState = null
    for (const m of this.members.values()) delete m.zone
    // A world switch cancels queued commands, including requests with no
    // object IDs. The fresh state below carries the new epoch to all seats.
    this.statusEpoch++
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
    if (!this.active) return false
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
    if (pc)
      for (const { seat } of this.link.resumes.values()) if (seat !== member && seat.pc === pc) seat.pc = null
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
    if (!this.active) return false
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
    const rotating =
      turn && world.id === turn.wid && world.rev === turn.rev + 1 && world.items.includes(turn.next)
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
        ...this.statusFor(m),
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
    const key = m.role + ':' + (m.pc || '') + (w.atlas && m.role === 'dm' ? ':' + m.id : '')
    if (!fresh.has(key)) fresh.set(key, serialWorld(w, this.reg, m, this.focus, this.blackout))
    const next = fresh.get(key),
      old = this.cache.get(m.id),
      prior = old?.world
    const snapshot = full || !old || !prior || !next || prior.id !== next.id || !same(prior.zone, next.zone)
    const versions = needed(this.reg, next),
      keys = [...versions.keys()],
      defs = []
    for (const [k, d] of versions) if (snapshot || !old.keys.has(k)) defs.push([k, d])
    const markers = this.markers.filter((a) => {
      if (!next || (m.role === 'table' && this.blackout)) return false
      if (m.role === 'player' && (a.owner !== m.id || m.pc !== a.pc)) return false
      if (a.pc && !next.items.some((i) => i.id === a.pc)) return false
      if (!visiblePoint(next, a.anchor || a.target)) return false
      if (!a.pc && m.role !== 'dm' && !visiblePoint(next, a.start)) return false
      return true
    })
    const get = (id, rev) => this.reg.get(id, rev)
    if (captureSightings(w, get)) this.api.saveEncounter?.()
    const state = {
      encounter: encounterProjection(w, next, get, m, this.focus),
      seat: this.who(m),
      markers,
      blackout: m.role !== 'player' && this.blackout,
      focus: m.role === 'dm' ? this.focus : undefined,
      cover: m.role === 'table' && !this.blackout ? cleanCover(this.coverState, next) : null,
    }
    if (!full && old && !prior && !next && same(state, old.state)) return
    const seq = (old?.seq || 0) + 1
    const msg = { t: 'state', seq, ...state, ...this.statusFor(m), keys, defs, rev: next?.rev }
    if (snapshot) msg.world = next
    else {
      msg.ops = difference(prior, next)
      if (m.role === 'dm' && next.roster) {
        const delta = rosterChanges(prior.roster || [], next.roster)
        if (delta) msg.roster = delta
      }
      if (
        !msg.ops.length &&
        !msg.roster &&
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
    if (msg.t === 'status' && msg.id === this.me.id) {
      if (this.applyStatus(msg)) this.change()
      return
    }
    if (msg.t === 'note') {
      if (msg.action) this.inFlight.delete(msg.action)
      this.notice(text(msg.msg, 160))
      return
    }
    if (this.active && msg.t === 'camera') {
      if (this.me.role === 'table' && !this.blackout && cameraOK(msg.cam)) this.api.camera?.(msg.cam)
      return
    }
    if (this.active && msg.t === 'preview') {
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
      if (!full && next.zone && msg.seat.role === 'dm' && msg.roster) {
        const rows = new Map((next.roster || []).map((i) => [i.id, i]))
        for (const id of msg.roster.remove) rows.delete(id)
        for (const i of msg.roster.rows) rows.set(i.id, i)
        next.roster = [...rows.values()]
      }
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
      this.encounter = msg.encounter || null
      this.coverState = msg.cover || null
      this.markers = msg.markers
      this.blackout = !!msg.blackout
      this.focus = msg.focus || 'party'
      if (this.assigned !== msg.seat.pc) this.outgoingTurns.cancel()
      Object.assign(this.me, msg.seat)
      this.applyStatus(msg)
      this.change()
    } catch (e) {
      this.remote = null
      this.encounter = null
      this.status = 'inactive'
      this.stopInput()
      this.markers = []
      this.change()
      if (!full) this.link.send('host', { t: 'refresh' })
      this.notice('Could not display the updated scene. Rejoin to request it again.')
      console.warn(e)
    }
  }
  encounterCommand(packet, member = null) {
    if (!this.active) return false
    if (this.me) return this.sendAction({ ...packet, t: 'encounter', wid: this.remote?.id })
    const world = this.world()
    if (!changeEncounter(world, (id, rev) => this.reg.get(id, rev), packet, member)) {
      if (member) this.tell(member.id, 'Check the current turn and your permissions.')
      else this.notice('This action is unavailable in the current turn.')
      return false
    }
    this.api.saveEncounter?.()
    this.publish()
    this.change()
    return true
  }
  tell(id, msg, action) {
    return this.link.send(id, { t: 'note', msg, action })
  }
  command(m, packet) {
    if (!plain(packet) || this.members.get(m?.id) !== m) return
    if (packet.t === 'refresh') return this.push(m, true)
    if ((packet.epoch ?? 0) !== this.statusEpoch) {
      // Packets queued before a pause must not replay after a resume.
      if (packet.t === 'edit' || packet.t === 'history')
        this.tell(m.id, 'The session changed. Check the scene before trying again.')
      return
    }
    if (packet.t === 'pause' && m.role === 'dm' && typeof packet.value === 'boolean')
      return this.applyPause(packet.value, m.name)
    if (!this.active) return
    if (packet.t === 'askPause' && m.role === 'player') {
      if (this.pauseRequests.some((p) => p.id === m.id)) return
      this.pauseRequests.push({ id: m.id, name: m.name })
      this.notice(m.name + ' requested a pause.')
      this.broadcastStatus()
      this.change()
      return
    }
    if (packet.t === 'dismissPause' && m.role === 'dm') return this.dismissPause(packet.id)
    if (packet.t === 'history' && m.role === 'dm') return this.applyHistory(m, packet)
    const dm = m.role === 'dm',
      cap = m.caps || {}
    switch (packet.t) {
      case 'encounter':
        return this.encounterCommand(packet, m)
      case 'zone': {
        const a = this.world()?.atlas
        if (!dm || !a || packet.wid !== this.world().id || !numeric(packet.x) || !numeric(packet.z)) return
        m.zone = { x: Math.round(packet.x), z: Math.round(packet.z) }
        return this.push(m, true)
      }
      case 'cover': {
        if (dm && cap.tv) this.sendCover(cleanCover(packet.value, this.cache.get(m.id)?.world))
        return
      }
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
          this.pending.push({
            id: packet.action,
            label,
            name: m.name,
            ops,
            author: m.id,
            zone: this.cache.get(m.id)?.world?.zone,
          })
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
          this.relayGhost(
            { ...pos(packet.value), label: m.name + ' · ' + text(packet.value.label, 32) },
            m.id,
          )
    }
  }
  check(m, raw, undoing = false, zone = null) {
    const world = this.world(),
      cached = this.cache.get(m?.id)
    if (
      !world ||
      !cached?.world ||
      m?.role !== 'dm' ||
      cached.world.id !== world.id ||
      !Array.isArray(raw) ||
      !raw.length ||
      raw.length > 32768
    )
      return null
    // The host records the area where the edit was made. For a review or
    // reversal, project that area afresh with today's permissions. The guest
    // cannot supply an override or get sent any of these temporary records.
    const src = atSeat(world, zone ? { ...m, zone } : m),
      scope = zone
        ? serialWorld(src, this.reg, { ...m, zone: null }, this.focus, this.blackout)
        : cached.world,
      assetKeys = zone ? new Set(needed(this.reg, scope).keys()) : cached.keys
    const caps = m.caps || {},
      seen = new Set(),
      out = []
    const allowed = new Set(this.reg.base.keys())
    for (const key of assetKeys) allowed.add(key.slice(key.indexOf(':') + 1, key.lastIndexOf('@')))
    const allowedAsset = (id, pin) =>
      allowed.has(id) &&
      !!this.reg.get(id, pin) &&
      (!pin ||
        pin === this.reg.get(id)?.rev ||
        pin === this.reg.base.get(id)?.rev ||
        assetKeys.has('pin:' + id + '@' + pin))
    const projected = {
      cells: new Map(scope.cells.map((i) => [i.id, i])),
      items: new Map(scope.items.map((i) => [i.id, i])),
    }
    const master = {
      cells: new Map(src.cells.map((i) => [i.id, i])),
      items: new Map(src.items.map((i) => [i.id, i])),
    }
    // Index the batch once. A floor lift can touch 10,000 different tiles
    // with thousands of pieces, including several levels in each column.
    const column = (x, z) => Math.round(x) * 65536 + Math.round(z)
    const addTo = (map, key, value) => {
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(value)
    }
    const movedFloors = new Map(),
      additions = new Set()
    for (const op of raw) {
      if (op?.bucket === 'items' && op.next) additions.add(op.id)
      if (
        !caps.move &&
        op?.bucket === 'cells' &&
        op.next &&
        op.old &&
        Number.isInteger(op.old.x) &&
        Number.isInteger(op.old.z)
      ) {
        addTo(movedFloors, column(op.old.x, op.old.z), op)
      }
    }
    for (const change of raw) {
      if (!plain(change)) return null
      const { bucket, id, old, next } = keepFacing(change, projected.items.get(change.id))
      if (!idOK(id) || seen.has(bucket + ':' + id) || !['items', 'cells', 'settings'].includes(bucket))
        return null
      seen.add(bucket + ':' + id)
      if (bucket === 'settings') {
        if (!caps.build || !settings.includes(id) || src[id] !== old) return null
        if (id === 'skyTime') {
          if (next != null && !['day','dusk','night'].includes(next)) return null
        } else if (id === 'moonDay') {
          if (next != null && (!Number.isInteger(next) || next < 1 || next > 30)) return null
        } else if (id === 'weather' || id === 'sunColor') {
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
        // A builder can reverse placement of a piece they created. Only
        // the host's exact saved inverse can exercise that exception.
        const remove = structure ? caps.build : caps.move || (undoing && caps.build)
        if (next !== null || !existing || (!terrain && !remove)) return null
        out.push({ bucket, id, old: existing, next: null })
        continue
      }
      if (!validFields(next, [...keys, 'hidden', 'private']) || next.id !== id || !pos(next) || next.private)
        return null
      if (terrain) {
        if (
          !validBounds(next) ||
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
            !movedFloors
              .get(column(old.x, old.z))
              ?.some(
                (op) =>
                  !op.old.openTop &&
                  Math.abs(old.y - supportingSurface(op.old, old.x, old.z)) < 0.59 &&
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
        if (next.parent && !projected.items.has(next.parent) && !additions.has(next.parent)) return null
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
        !o.old.openTop &&
        (!o.next || o.next.openTop || o.next.y !== o.old.y || o.next.x !== o.old.x || o.next.z !== o.old.z),
    )
    if (touches.length) {
      const stationary = new Map()
      for (const item of revised.items)
        if (!seen.has('items:' + item.id)) addTo(stationary, column(item.x, item.z), item)
      for (const { old } of touches) {
        if (
          stationary
            .get(column(old.x, old.z))
            ?.some((i) => Math.abs(i.y - supportingSurface(old, i.x, i.z)) < 0.01)
        )
          return null
      }
    }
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
  commit(ops, label, author, turning = false, reversing = false, zone = this.cache.get(author)?.world?.zone) {
    if (!this.active) return false
    const before = this.publications
    const member = this.members.get(author)
    let history
    if (
      !turning &&
      !reversing &&
      member?.role === 'dm' &&
      member.caps?.publish &&
      !ops.some((o) => o.next?.hidden || o.old?.hidden)
    ) {
      history = this.historyFor(member)
      history.undo.push({ ops, label, zone })
      history.version++
    }
    const accepted = this.api.commit?.(ops, label, author, !turning)
    if (history) {
      if (!accepted) {
        history.undo.pop()
        history.version--
      } else {
        history.redo = []
        let size = 0
        for (let i = history.undo.length - 1; i >= 0; i--) {
          size += history.undo[i].ops.length
          if (size > 40000 || history.undo.length - i > 60) {
            history.undo.splice(0, i + 1)
            break
          }
        }
        this.notifyStatus(member)
      }
    }
    if (accepted) {
      if (before === this.publications) {
        this.publish()
        this.change()
      } else if (!turning) this.change()
    }
    return !!accepted
  }
  character(value) {
    if (!this.active) return false
    if (this.me?.role !== 'player') return false
    return this.sendAction({ t: 'character', value: pick(value, ['name', 'asset', ...look]) })
  }
  resetTurns() {
    this.outgoingTurns.cancel()
    this.turnDelta = null
    for (const row of this.turns.values()) row.stream.cancel()
    this.turns.clear()
  }
  turn(pc, degrees) {
    if (!this.active) return false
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
    if (!this.active) return false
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
        if (!this.active || seat !== this.members.get(seat.id) || seat.pc !== pc || seat.role !== 'player')
          return false
        const w = this.world()
        if (!w || w.id !== world || !this.cache.get(seat.id)?.world?.items.some((i) => i.id === pc))
          return false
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
    if (!this.active) return false
    if (!this.me) return this.commit(ops, label, 'host')
    if (!this.remote || this.me.role !== 'dm' || !ops?.length) return false
    return this.sendAction({ t: 'edit', action: uid(), wid: this.remote.id, ops, label })
  }
  review(id, accepted) {
    if (!this.active) return false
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
          old:
            op.old && op.bucket !== 'settings' ? pick(op.old, op.bucket === 'cells' ? cells : items) : op.old,
          next:
            op.next && op.bucket !== 'settings'
              ? pick(op.next, [...(op.bucket === 'cells' ? cells : items), 'hidden'])
              : op.next,
        })),
        false,
        request.zone,
      )
    if (
      accepted &&
      (!valid || !this.commit(valid, request.label, request.author, false, false, request.zone))
    ) {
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
    if (!this.active) return false
    if (this.me) {
      if (this.me.role === 'table') return false
      return this.sendAction({ t: 'mark', value: marker })
    }
    return this.addMarker(marker)
  }
  addMarker(raw, m = null) {
    if (!this.active) return false
    if (!plain(raw) || !pos(raw.target) || !['Attention', 'Move', 'Attack'].includes(raw.type)) return false
    const scene = m ? this.cache.get(m.id)?.world : this.world(),
      pc = m?.role === 'player' ? m.pc : raw.pc
    const piece = scene?.items.find((i) => i.id === pc),
      anchor = pos(raw.anchor) || pos(raw.target)
    if (
      m &&
      (!scene ||
        (m.role === 'player' && (!piece || (raw.pc && raw.pc !== pc))) ||
        !visiblePoint(scene, anchor) ||
        (m.role === 'player' &&
          !canSeePoint(this.world(), (id, pin) => this.reg.get(id, pin), pc, raw.target)) ||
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
    if (!this.active) return false
    if (this.me) return this.sendAction({ t: 'dismiss', id })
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
    if (!this.active) return false
    if (this.me) {
      if (this.me.role === 'table' || !this.remote) return false
      return this.sendAction({ t: 'clearMarkers', wid: this.remote.id })
    }
    return this.clearOwnedMarkers(null)
  }
  clearOwnedMarkers(owner) {
    if (!this.active) return false
    const kept = owner ? this.markers.filter((m) => m.owner !== owner) : []
    if (kept.length === this.markers.length) return true
    this.markers = kept
    this.publish()
    this.change()
    return true
  }
  camera(v) {
    if (!this.active) return false
    if (!cameraOK(v)) return false
    if (this.me) return this.me.role === 'dm' && this.me.caps.tv && this.sendAction({ t: 'camera', cam: v })
    this.cam = { at: [...v.at], pos: [...v.pos] }
    for (const k of ['mode', 'roll', 'lens']) if (v[k] !== undefined) this.cam[k] = v[k]
    if (!this.blackout)
      for (const m of this.members.values())
        if (m.role === 'table') this.link.send(m.id, { t: 'camera', cam: this.cam })
    return true
  }
  travelAtlas(x, z) {
    if (!this.active || this.me?.role !== 'dm' || !this.remote?.zone || !numeric(x) || !numeric(z))
      return false
    return this.sendAction({ t: 'zone', wid: this.remote.id, x, z })
  }
  sendCover(value) {
    if (!this.active) return false
    if (this.me) return this.me.role === 'dm' && this.me.caps.tv && this.sendAction({ t: 'cover', value })
    this.coverState = value
    this.publish()
    this.change()
    return true
  }
  table(focus = 'party', blackout = false) {
    if (!this.active) return false
    if (this.me)
      return this.me.role === 'dm' && this.me.caps.tv && this.sendAction({ t: 'table', focus, blackout })
    this.focus = focus || 'party'
    this.blackout = !!blackout
    this.publish()
    this.change()
    return true
  }
  preview(value) {
    if (!this.active) return false
    if (!pos(value)) return false
    const v = { ...pos(value), label: text(value.label || 'Editing', 32) }
    if (this.me) return this.me.role === 'dm' && this.sendAction({ t: 'preview', value: v })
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
    if (!this.active) return false
    if (from !== 'host') this.showGhost(value)
    for (const m of this.members.values())
      if (m.role === 'dm' && m.id !== from) this.link.send(m.id, { t: 'preview', value })
    return true
  }
  showGhost(value) {
    if (!this.active) return false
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
