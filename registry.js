// TableVeil's registry stores immutable design revisions. Scene state stays in the world.
import * as zip from './vendor/fflate.js'

const MB = 1024 * 1024
const MAX_FILES = 6000,
  MAX_SIZE = 32 * MB,
  MAX_ITEM = 2 * MB
const DB = 'TableVeil.assets.1:' + new URL('.', import.meta.url).pathname
const encode = (text) => new TextEncoder().encode(text)
const parse = (bytes) => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
const slug = /^[A-Za-z0-9_-]{1,128}$/
const reserved = new Set(['__proto__', 'constructor', 'prototype', '__defineGetter__', '__defineSetter__'])
const kinds = new Set([
  'terrain',
  'hero',
  'monster',
  'prop',
  'light',
  'weapon',
  'armour',
  'effect',
  'wall',
  'roof',
  'part',
  'pose',
  'surface',
  'material',
  'seam',
  'actor',
  'character',
  'creature',
  'assembly',
  'prefab',
  'arena',
  'rig',
  'transition',
  'equipment',
  'liquid',
  'weather',
])
const clone = (obj) => JSON.parse(JSON.stringify(obj))
const ensure = (ok, message) => {
  if (!ok) throw new Error(message)
}
const validID = (value) => typeof value === 'string' && slug.test(value) && !reserved.has(value)
const validRev = (n) => Number.isSafeInteger(n) && n > 0 && n < 2147483647
const arr = (x) => (Array.isArray(x) ? x : [x])
const freshId = () =>
  'tv-' +
  (crypto.randomUUID?.() ||
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join(''))
const stamp = (d) => d.id + '@' + d.rev
const stable = (x) =>
  x && typeof x === 'object'
    ? Array.isArray(x)
      ? '[' + x.map(stable).join(',') + ']'
      : '{' +
        Object.keys(x)
          .sort()
          .map((k) => JSON.stringify(k) + ':' + stable(x[k]))
          .join(',') +
        '}'
    : JSON.stringify(x)
export const sameContent = (a, b) => {
  const body = (d) => {
    const { rev, lineage, ...rest } = d
    return stable(rest)
  }
  return body(a) === body(b)
}
const asBytes = (d) => encode(stable(d))
async function hash(b) {
  ensure(crypto.subtle, 'Use HTTPS or localhost for library file checks.')
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}
async function batches(items, fn) {
  for (let i = 0; i < items.length; i += 64) await Promise.all(items.slice(i, i + 64).map(fn))
}

// Whitelist data and bounded geometry. Imported code, filenames and markup are never executed.
function safeData(value, depth = 0) {
  ensure(depth < 22, 'Too many nested fields.')
  if (value == null || typeof value === 'boolean') return
  if (typeof value === 'number') return ensure(Number.isFinite(value), 'Invalid numeric value.')
  if (typeof value === 'string') {
    ensure(
      value.length <= 8192 && !/[<>\x00]|javascript\s*:|data:text\/html/i.test(value),
      'Unsupported text or embedded markup.',
    )
    return
  }
  ensure(typeof value === 'object', 'Only data fields are supported.')
  for (const key of Object.keys(value)) {
    ensure(!reserved.has(key) && key.length < 129 && !/[<>\x00]/.test(key), 'Invalid field name.')
    safeData(value[key], depth + 1)
  }
}
function checkGraph(map, edges) {
  const done = new Map(),
    chain = new Set()
  const visit = (id, depth) => {
    ensure(depth < 50, 'Connections are nested too deeply.')
    ensure(!chain.has(id), 'Circular connection at ' + id + '.')
    if (done.has(id)) return done.get(id)
    chain.add(id)
    let count = 1
    for (const next of edges(map.get(id))) {
      ensure(map.has(next), 'Required part ' + next + ' is missing.')
      count += visit(next, depth + 1)
      ensure(count <= 2048, 'Too many nested parts in a design.')
    }
    chain.delete(id)
    done.set(id, count)
    return count
  }
  for (const id of map.keys()) visit(id, 0)
}
function checkTransform(p) {
  for (const k of ['x', 'y', 'z', 'w', 'h', 'd', 'rx', 'ry', 'rz', 'scale'])
    if (p[k] != null)
      ensure(typeof p[k] === 'number' && Math.abs(p[k]) <= 10000, 'Invalid ' + k + ' on a part or pose.')
}
export function validateDefinition(d) {
  ensure(d && typeof d === 'object' && !Array.isArray(d), 'Expected one design per file.')
  safeData(d)
  ensure(validID(d.id), 'A registration ID is missing or invalid.')
  ensure(validRev(d.rev), 'Missing revision for ' + d.id + '.')
  ensure(
    typeof d.name === 'string' && d.name.trim() && d.name.length <= 120,
    'Enter a design name up to 120 characters.',
  )
  ensure(kinds.has(d.kind), 'Unsupported design type for ' + d.name + '.')
  for (const k of ['baseWidth', 'baseDepth']) {
    if (d[k] !== undefined)
      ensure(
        Number.isFinite(d[k]) && Number.isInteger(d[k] * 8) && d[k] >= 0.125 && d[k] <= 32,
        'Grid base dimensions must be between ⅛ and 32 in eighth-grid steps.',
      )
  }
  if (d.fixedBase !== undefined) ensure(typeof d.fixedBase === 'boolean', 'Invalid fixed base setting.')
  for (const k of ['bodyHeight', 'eyeHeight', 'modelSpan'])
    if (d[k] !== undefined) ensure(Number.isFinite(d[k]) && d[k] > 0 && d[k] <= 100, 'Invalid ' + k + ' in design.')
  if (d.baseSolid !== undefined) ensure(typeof d.baseSolid === 'boolean', 'Invalid grid base occupancy.')
  if (d.shape != null) ensure(validID(d.shape), 'Invalid model shape.')
  if (d.pose != null && d.pose !== '') ensure(validID(d.pose), 'Invalid pose name.')
  for (const key of ['color', 'accent', 'lightColor', 'skin', 'hair'])
    if (d[key] != null && d[key] !== '')
      ensure(
        typeof d[key] === 'string' && /^(?:#[a-f0-9]{3,8}|[a-z]+)$/i.test(d[key]),
        'Invalid colour in ' + d.name + '.',
      )
  if (d.lineage != null)
    ensure(
      Array.isArray(d.lineage) &&
        d.lineage.length <= 64 &&
        d.lineage.every((a) => validRev(a.rev) && a.rev < d.rev && /^[0-9a-f]{64}$/.test(a.hash)),
      'Invalid revision history.',
    )
  if (d.dependencies != null)
    ensure(
      Array.isArray(d.dependencies) &&
        d.dependencies.length <= 512 &&
        d.dependencies.every((dep) =>
          typeof dep === 'string' ? validID(dep) : validID(dep.id) && (dep.rev == null || validRev(dep.rev)),
        ),
      'Invalid dependency list.',
    )
  for (const key of ['weapon', 'armour']) if (d[key]) ensure(validID(d[key]), 'Invalid item reference.')
  const nodes = new Map()
  for (const group of ['parts', 'sockets']) {
    if (d[group] == null) continue
    ensure(Array.isArray(d[group]) && d[group].length <= 512, 'Up to 512 parts or sockets per design.')
    for (const p of d[group]) {
      ensure(p && validID(p.id) && !nodes.has(p.id), 'Each part or socket must have a unique ID.')
      nodes.set(p.id, p)
      checkTransform(p)
      if (p.poses)
        for (const pose of Object.values(p.poses)) if (pose && typeof pose === 'object') checkTransform(pose)
      if (p.asset) ensure(validID(p.asset), 'Invalid part reference.')
      if (p.shape) ensure(validID(p.shape), 'Invalid part shape.')
      if (p.color)
        ensure(
          typeof p.color === 'string' && /^(?:#[a-f0-9]{3,8}|[a-z]+)$/i.test(p.color),
          'Invalid colour on a part.',
        )
      ensure(!p.parent || !p.socket, 'Each part can attach to a single parent or socket.')
    }
  }
  checkGraph(nodes, (p) => [p.parent, p.socket].filter(Boolean))
  if (d.parts)
    for (const p of d.parts)
      if (p.socket)
        ensure(
          (d.sockets || []).some((x) => x.id === p.socket),
          'Missing socket on ' + d.name + '.',
        )
  ensure(asBytes(d).length <= MAX_ITEM, 'A single design exceeds 2 MB.')
  return d
}
export function refs(d) {
  const ids = (d.dependencies || []).map((v) => (typeof v === 'string' ? v : v.id))
  for (const p of d.parts || []) if (p.asset) ids.push(p.asset)
  for (const key of ['weapon', 'armour']) if (d[key] && !['none', 'default'].includes(d[key])) ids.push(d[key])
  return ids
}
function verifyLinks(defs) {
  checkGraph(defs, refs)
  for (const def of defs.values())
    for (const dep of def.dependencies || [])
      if (typeof dep === 'object' && dep.rev)
        ensure(defs.get(dep.id)?.rev === dep.rev, def.name + ' requires a different version of ' + dep.id + '.')
}
function rekey(d, mapping) {
  const copy = clone(d)
  const key = (id) => mapping.get(id) || id
  copy.id = key(copy.id)
  copy.rev = 1
  delete copy.lineage
  if (copy.dependencies)
    copy.dependencies = copy.dependencies.map((dep) =>
      typeof dep === 'string'
        ? key(dep)
        : { ...dep, id: key(dep.id), ...(mapping.has(dep.id) && dep.rev ? { rev: 1 } : {}) },
    )
  for (const p of copy.parts || []) if (p.asset) p.asset = key(p.asset)
  for (const k of ['weapon', 'armour']) if (copy[k]) copy[k] = key(copy[k])
  return copy
}
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('assets')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(new Error('Close the other library window, then reopen TableVeil.'))
  })
}
const io = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
async function decodeFiles(files) {
  let total = 0,
    count = 0
  const items = new Map(),
    roots = new Set()
  ensure(files.length > 0, 'Select at least one file.')
  ensure(files.reduce((n, f) => n + f.size, 0) <= MAX_SIZE, 'Import up to 32 MB at a time.')
  for (const file of files) {
    const data = new Uint8Array(await file.arrayBuffer())
    ensure(data.length >= 22 && data[0] === 80 && data[1] === 75, 'Choose a TableVeil design or pack.')
    const names = new Set()
    const payload = zip.unzipSync(data, {
      filter(e) {
        ensure(
          e.name === 'manifest.json' || /^assets\/[A-Za-z0-9_-]{1,128}\.json$/.test(e.name),
          'Unexpected archive path.',
        )
        ensure(!names.has(e.name), 'Duplicate archive member.')
        names.add(e.name)
        ensure(e.originalSize >= 0 && e.originalSize <= MAX_ITEM && e.size <= MAX_SIZE, 'Invalid design size.')
        total += e.originalSize
        ensure(++count <= MAX_FILES * 2 && total <= MAX_SIZE, 'The unpacked files exceed the import limit.')
        return true
      },
    })
    ensure(payload['manifest.json'], 'Missing design manifest.')
    const meta = parse(payload['manifest.json'])
    ensure(
      meta?.format === 'TableVeil' &&
        meta.schema === 1 &&
        Array.isArray(meta.assets) &&
        meta.assets.length > 0 &&
        Array.isArray(meta.roots) &&
        meta.roots.length > 0 &&
        meta.roots.every(validID),
      'Unknown TableVeil file version.',
    )
    ensure(meta.assets.length === names.size - 1, 'Pack contents do not match the manifest.')
    const records = new Map()
    await batches(meta.assets, async (row) => {
      ensure(validID(row.id) && validRev(row.rev), 'A pack entry is missing its ID or revision.')
      const bytes = payload['assets/' + row.id + '.json']
      ensure(bytes && (await hash(bytes)) === row.sha256, 'File check failed for ' + row.id + '.')
      ensure(!records.has(row.id), 'Duplicate ID in pack.')
      const d = validateDefinition(parse(bytes))
      ensure(d.id === row.id && d.rev === row.rev, 'Registration mismatch.')
      records.set(d.id, d)
      const known = items.get(d.id)
      ensure(
        !known || stable(known) === stable(d),
        'Different versions of ' + d.name + ' in one batch. Import these separately.',
      )
      items.set(d.id, d)
    })
    verifyLinks(records)
    const used = new Set()
    const visit = (id) => {
      ensure(records.has(id), 'Missing root design.')
      if (used.has(id)) return
      used.add(id)
      refs(records.get(id)).forEach(visit)
    }
    meta.roots.forEach((id) => {
      visit(id)
      roots.add(id)
    })
    ensure(used.size === records.size, 'The archive includes unrelated designs.')
  }
  ensure(items.size <= MAX_FILES, 'Choose up to 6,000 designs at a time.')
  return { defs: [...items.values()], roots: [...roots] }
}

export class Registry {
  constructor(catalogue = []) {
    this.base = new Map(catalogue.map((d) => [d.id, clone({ ...d, rev: d.rev || 1 })]))
    this.current = new Map(this.base)
    this.versions = new Map()
    this.session = null
    this.epoch = 0
    this.ready = this._init()
  }
  async _init() {
    try {
      this.db = await openDB()
      await this._reload()
      this.db.onversionchange = () => this.db.close()
      if (typeof BroadcastChannel !== 'undefined') {
        this.bc = new BroadcastChannel(DB)
        this.bc.onmessage = async (e) => {
          if (e.data?.epoch > this.epoch) {
            await this._reload()
            this._notify(e.data.ids || [])
          }
        }
      }
    } catch (err) {
      this.storageError = 'Local storage is unavailable. Export your work before closing this window.'
      this.db = null
    }
    return this
  }
  async _reload() {
    const all = await io(this.db.transaction('assets').objectStore('assets').getAll())
    const epoch = all.find((v) => v.epoch != null && !v.id)?.epoch || 0
    if (epoch < this.epoch) return
    this.epoch = epoch
    this.current = new Map(this.base)
    this.versions.clear()
    for (const d of all)
      if (d.id) {
        this.versions.set(stamp(d), d)
        if ((this.current.get(d.id)?.rev || 0) < d.rev) this.current.set(d.id, d)
      }
  }
  close() {
    this.bc?.close()
    this.db?.close()
  }
  _notify(ids) {
    try {
      this.onchange?.(ids)
    } catch (err) {
      console.error('Library observer', err)
    }
  }
  get(id, rev) {
    const d = this.session ? this.session.get(id) || this.base.get(id) : this.current.get(id)
    if (!rev || d?.rev === rev) return d
    return (
      (this.session ? this.pinned?.get(id + '@' + rev) : this.versions.get(id + '@' + rev)) ||
      (this.base.get(id)?.rev === rev ? this.base.get(id) : undefined)
    )
  }
  list() {
    return [...(this.session ? new Map([...this.base, ...this.session]) : this.current).values()]
  }
  overrides() {
    return this.session
      ? [...this.session.values()]
      : [...this.current.values()].filter((d) => d !== this.base.get(d.id))
  }
  history(id) {
    return [...this.versions.values()]
      .filter((d) => d.id === id)
      .concat(this.base.get(id) || [])
      .sort((a, b) => b.rev - a.rev)
  }
  // A guest registry never commits host definitions to that device's local library.
  adopt(defs, pinnedDefs = []) {
    const session = new Map(defs.map((d) => [d.id, validateDefinition(clone(d))]))
    verifyLinks(new Map([...this.base, ...session]))
    const pinned = new Map(pinnedDefs.map((d) => [stamp(d), validateDefinition(clone(d))]))
    for (const d of pinned.values())
      for (const id of refs(d))
        ensure(session.has(id) || this.base.has(id), 'Missing a required design for a pinned object.')
    this.session = session
    this.pinned = pinned
  }
  release() {
    this.session = null
    this.pinned = null
  }
  resolve(ids) {
    const out = new Map()
    const visit = (id) => {
      if (out.has(id)) return
      const def = this.get(id)
      ensure(def, 'Missing design ' + id + '.')
      out.set(id, def)
      refs(def).forEach(visit)
    }
    arr(ids).forEach(visit)
    return [...out.values()]
  }
  affected(ids) {
    const uses = new Set(arr(ids))
    let changed = true
    while (changed) {
      changed = false
      for (const d of this.current.values())
        if (!uses.has(d.id) && refs(d).some((id) => uses.has(id))) {
          uses.add(d.id)
          changed = true
        }
    }
    return [...uses]
  }
  async _write(defs, expected) {
    ensure(!this.session, 'Only the host can update the library.')
    ensure(this.epoch === expected, 'The library changed. Check your edits again.')
    if (!defs.length) return []
    const byId = new Map(this.current)
    for (const def of defs) {
      validateDefinition(def)
      const last = byId.get(def.id)
      ensure(!last || (last.kind === def.kind && last.rev < def.rev), 'Use a new ID to change a design’s type.')
      byId.set(def.id, def)
    }
    verifyLinks(byId)
    if (this.db) {
      try {
        await new Promise((resolve, reject) => {
          const tx = this.db.transaction('assets', 'readwrite')
          const store = tx.objectStore('assets')
          const lock = store.get('epoch')
          let cause
          tx.oncomplete = () => resolve()
          tx.onabort = () => reject(cause || tx.error || new Error('Changes could not be saved.'))
          lock.onsuccess = () => {
            if ((lock.result?.epoch || 0) !== expected) {
              cause = new Error('Another window changed the library. Review before applying.')
              tx.abort()
              return
            }
            for (const d of defs) store.add(d, stamp(d))
            store.put({ epoch: expected + 1 }, 'epoch')
          }
        })
      } catch (e) {
        await this._reload()
        throw e
      }
    }
    this.epoch = expected + 1
    this.current = byId
    const ids = defs.map((d) => {
      this.versions.set(stamp(d), d)
      return d.id
    })
    this.bc?.postMessage({ epoch: this.epoch, ids })
    this._notify(ids)
    return ids
  }
  async save(def, { fork = false } = {}) {
    await this.ready
    const epoch = this.epoch
    const d = clone(def)
    if (fork || !d.id) d.id = freshId()
    const prev = this.current.get(d.id)
    if (prev) {
      ensure(d.rev === prev.rev, 'This design has changed. Reload or save an independent copy.')
      if (sameContent(d, prev)) return clone(prev)
      d.rev = prev.rev + 1
      d.lineage = [...(prev.lineage || []), { rev: prev.rev, hash: await hash(asBytes(prev)) }]
      if (d.lineage.length > 64) d.lineage.splice(1, 1)
    } else {
      d.rev = 1
      delete d.lineage
    }
    await this._write([d], epoch)
    return clone(d)
  }
  async rollback(id, rev) {
    const current = this.get(id),
      prev = rev ? this.get(id, rev) : this.history(id)[1]
    ensure(prev && current, 'No stored version is available to restore.')
    return this.save({ ...prev, rev: current.rev })
  }
  async export(ids, extras = []) {
    await this.ready
    const roots = [...new Set([...arr(ids), ...extras.map((d) => d.id)])],
      defs = [...this.resolve(arr(ids)), ...extras]
    ensure(roots.length > 0, 'Select a design first.')
    ensure(defs.length <= MAX_FILES, 'Select up to 6,000 designs.')
    const files = {},
      assets = []
    let total = 0
    await batches(defs, async (d) => {
      validateDefinition(d)
      const bytes = asBytes(d)
      total += bytes.length
      ensure(total <= MAX_SIZE, 'Choose a smaller set to stay within the 32 MB size limit.')
      files['assets/' + d.id + '.json'] = bytes
      assets.push({ id: d.id, rev: d.rev, sha256: await hash(bytes) })
    })
    assets.sort((a, b) => a.id.localeCompare(b.id))
    files['manifest.json'] = asBytes({ format: 'TableVeil', schema: 1, roots, assets })
    ensure(total + files['manifest.json'].length <= MAX_SIZE, 'This pack exceeds the 32 MB import limit.')
    return new Blob([zip.zipSync(files, { level: 4 })], { type: 'application/zip' })
  }
  async download(ids) {
    const selected = arr(ids)
    const blob = await this.export(selected)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = selected.length === 1 ? selected[0] + '.tvasset' : 'TableVeil-' + selected.length + '-designs.tvpack'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    return blob
  }
  async inspect(files) {
    await this.ready
    try {
      const { defs, roots } = await decodeFiles(files instanceof Blob ? [files] : Array.from(files))
      return await this._plan(defs, roots)
    } catch (e) {
      return { rows: [], roots: [], errors: [e.message || 'Import failed.'], epoch: this.epoch }
    }
  }
  async _plan(defs, roots) {
    const epoch = this.epoch,
      rows = [],
      errors = []
    await batches(defs, async (d) => {
      const prev = this.current.get(d.id)
      let status = 'new',
        message = 'Ready to add'
      if (prev) {
        if (stable(prev) === stable(d)) {
          status = 'unchanged'
          message = 'Already available'
        } else if (
          prev.kind === d.kind &&
          d.rev > prev.rev &&
          d.lineage?.find((a) => a.rev === prev.rev)?.hash === (await hash(asBytes(prev)))
        ) {
          status = 'update'
          message = 'Replace linked design'
        } else if (
          prev.rev > d.rev &&
          prev.lineage?.find((a) => a.rev === d.rev)?.hash === (await hash(asBytes(d)))
        ) {
          status = 'older'
          message = 'Keep newer local version'
        } else {
          status = 'conflict'
          message = 'Different edits. Import as an independent copy.'
          errors.push(d.name + ' has competing changes.')
        }
      }
      rows.push({ def: d, status, message })
    })
    const active = rows.filter((r) => ['new', 'update'].includes(r.status))
    try {
      verifyLinks(new Map([...this.current, ...active.map((r) => [r.def.id, r.def])]))
    } catch (e) {
      errors.push(e.message)
    }
    const priorities = ['conflict', 'update', 'new', 'older', 'unchanged']
    rows.sort(
      (a, b) => priorities.indexOf(a.status) - priorities.indexOf(b.status) || a.def.name.localeCompare(b.def.name),
    )
    return { roots, rows, errors, epoch }
  }
  // Import a private backup with conflicting designs isolated under fresh IDs.
  // Descendant references must be remapped too or an unchanged assembly would
  // unexpectedly inherit the host's different dependency.
  async restoreCopies(plan) {
    const mapping = new Map()
    for (const { def, status } of plan.rows)
      if (['older', 'conflict', 'update'].includes(status)) mapping.set(def.id, freshId())
    let expanded
    do {
      expanded = false
      for (const { def } of plan.rows)
        if (!mapping.has(def.id) && refs(def).some((id) => mapping.has(id))) {
          mapping.set(def.id, freshId())
          expanded = true
        }
    } while (expanded)
    const updates = []
    for (const { def, status } of plan.rows) {
      if (mapping.has(def.id)) updates.push(rekey(def, mapping))
      else if (status === 'new') updates.push(def)
    }
    await this._write(updates, plan.epoch)
    return mapping
  }
  async commit(plan, { copies = false } = {}) {
    await this.ready
    ensure(plan.epoch === this.epoch, 'The library changed. Select the files again.')
    ensure(plan.rows.length, 'No designs to import.')
    if (copies) {
      const mapping = new Map(plan.rows.map((r) => [r.def.id, freshId()]))
      const defs = plan.rows.map((r) => rekey(r.def, mapping))
      for (const d of defs) d.name = d.name.slice(0, 113) + ' copy'
      return this._write(defs, plan.epoch)
    }
    const checked = await this._plan(
      plan.rows.map((r) => clone(r.def)),
      plan.roots,
    )
    ensure(!checked.errors.length, checked.errors.join(' '))
    return this._write(
      checked.rows.filter((r) => ['new', 'update'].includes(r.status)).map((r) => r.def),
      plan.epoch,
    )
  }
}

const managerStyle = `
:host{all:initial;color-scheme:dark}
*{box-sizing:border-box}
dialog{font:15px/1.4 DM,system-ui,sans-serif;color:#edf5ee;width:min(710px,100vw - 20px);height:min(760px,100dvh - 20px);max-width:none;max-height:none;background:#112e2c;color-scheme:dark;border:1px solid #65867a;border-radius:21px;box-shadow:0 30px 90px #03171698;overflow:hidden;padding:0;margin:auto}
dialog::backdrop{background:#061617bb;backdrop-filter:blur(3px)}
form{height:100%;margin:0;display:flex;flex-flow:column}
section,header,footer{padding:16px 20px}
header,.actions,.filters,.tools,.spread{display:flex;align-items:center;gap:8px}
header,.spread{justify-content:space-between}
header{padding-bottom:10px}
h2{font:normal 29px/1.1 Story,Georgia,serif;letter-spacing:-.035em;margin:0;color:#fff5d7}
h3{font-size:16px;margin:0;color:#efefce}
small{display:block;color:#abcbc1;font-size:13px}
b,span,small,h3{overflow-wrap:anywhere}
button,select,input{font:inherit;font-size:14px;line-height:1.2;border-radius:11px;padding:11px 13px;min-height:46px;color:inherit;background:#244d48;border:1px solid #4a7267;min-width:0;touch-action:manipulation}
button,select{cursor:pointer;font-weight:600}
button.primary{background:#ffcf85;color:#172e2c;border-color:transparent}
button[disabled]{opacity:.5;cursor:default}
button.quiet{background:transparent}
button.tiny{font-size:22px;width:46px;height:46px;padding:0}
button:hover:not([disabled]){filter:brightness(1.1)}
:focus-visible{outline:3px solid #ffdaa4;outline-offset:1px}
#search{background:#0b2423;flex:auto;width:100%;font-size:16px}
#kind{width:152px}
.tools{margin-top:8px}
.tools button,.actions button{flex:auto}
#controls{padding-top:4px;padding-bottom:10px}
#list{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:5px 16px;background:#0d2625;border-block:1px solid #365652;min-height:90px}
.item{display:flex;align-items:center;gap:12px;padding:10px;border-radius:10px;margin:2px 0;min-height:58px}
label.item{cursor:pointer}
.item:hover{background:#173735}
.item.chosen{background:#214b45}
.item div{flex:1;min-width:0}
input[type=checkbox]{height:22px;width:22px;min-height:22px;accent-color:#ffcb77;cursor:pointer;margin:0;flex:none}
.swatch{width:32px;height:32px;border-radius:8px;box-shadow:inset 0 0 0 1px #ffffff2b;background:#6a8d86;flex:none}
.status{font-size:12px;letter-spacing:.035em;text-transform:uppercase;color:#bad9d1}
footer{padding:10px 20px 15px}
footer h3{margin-bottom:2px}
footer small{margin:0 0 9px}
#result{font-size:13px;max-height:72px;overflow:auto;color:#ffdb9c}
.actions{flex-wrap:wrap}
#preview{padding-top:4px;padding-bottom:8px}
#preview small{margin-top:4px}
#busy{margin:auto}
[hidden]{display:none!important}
@media(max-width:500px){
dialog{width:calc(100vw - 10px);height:calc(100dvh - 10px);border-radius:17px}
header,section,footer{padding-inline:12px}
header{padding-top:12px}
#kind{width:118px;flex:none}
#list{padding-inline:7px}
.item{gap:9px;padding:9px 6px}
.tools,.actions{gap:6px}
button{padding:8px;font-size:13px}
.actions button{flex:1 1 auto}
.swatch{width:26px;height:26px}
#preview{font-size:14px}
h2{font-size:26px}
}
@media(max-height:495px){
header{padding:6px 12px}h2{font-size:22px}
#controls{padding:4px 10px 7px;display:flex;gap:8px;flex-wrap:wrap}
.filters{flex:1 1 200px}.tools{margin:0;flex:1 1 270px}
footer{display:grid;grid-template-columns:1fr 2fr;gap:7px;padding:6px 12px;align-items:center}
#result{grid-column:1/-1}#result:empty{display:none}
footer small{margin:0}
}
`
export function openRegistry(registry, options = {}) {
  if (registry.session) throw new Error('Only the host can open the design library.')
  const host = document.createElement('div')
  const root = host.attachShadow({ mode: 'open' })
  root.innerHTML = `<style>${managerStyle}</style>
    <dialog aria-labelledby="title"><form>
      <header><h2 id="title">Design library</h2><button type="button" class="quiet tiny" id="close" aria-label="Close library">×</button></header>
      <section id="controls">
        <div class="filters"><input type="search" id="search" aria-label="Search designs" placeholder="Find a design"><select id="kind" aria-label="Filter by type"></select></div>
        <div class="tools"><button id="import">Import files</button><button id="toggle">Select all</button><button id="clear" class="quiet">Clear</button></div>
      </section>
      <section id="preview" hidden><h3 id="summary"></h3><small id="impact"></small></section>
      <input id="files" hidden multiple type="file" accept=".tvasset,.tvpack,.zip,application/zip">
      <div id="list" tabindex="0" role="group" aria-label="Available designs"></div>
      <footer>
        <div><h3 id="selection"></h3><small id="usage"></small></div>
        <div id="actions" class="actions">
          <button id="use">Choose</button><button id="copy" class="quiet">Make a copy</button><button id="undo" class="quiet">Restore previous</button><button class="primary" id="export">Export</button>
        </div>
        <div id="commit" class="actions" hidden><button id="back" class="quiet">Cancel</button><button id="fork">Import copies</button><button id="apply" class="primary">Apply</button></div>
        <div id="result" role="status" aria-live="polite"></div>
      </footer>
    </form></dialog>`
  document.body.append(host)
  const el = (id) => root.getElementById(id),
    dialog = root.querySelector('dialog')
  root.querySelector('form').onsubmit = (e) => e.preventDefault()
  for (const b of root.querySelectorAll('button')) b.type = 'button'
  const selected = new Set()
  let matching = [],
    cursor = 0,
    plan = null,
    locked = false,
    notice = '',
    confirmation = ''
  if (options.id && registry.get(options.id)) selected.add(options.id)
  const single = () => (selected.size === 1 ? registry.get([...selected][0]) : null)
  function result(msg = '') {
    notice = msg
    el('result').textContent = msg || registry.storageError || ''
  }
  function countImpact(ids) {
    if (!options.impact || ids.length > 200) return ''
    const amount = registry.affected(ids).reduce((sum, id) => sum + (Number(options.impact(id)) || 0), 0)
    return amount + ' linked placement' + (amount === 1 ? '' : 's')
  }
  function updateSelection() {
    const d = single()
    el('selection').textContent = d
      ? d.name
      : selected.size
        ? selected.size.toLocaleString() + ' designs selected'
        : 'Choose designs'
    const count = matching.length.toLocaleString() + ' shown'
    el('usage').textContent = d
      ? [countImpact([d.id]), 'Includes required parts'].filter(Boolean).join(' · ')
      : selected.size
        ? count + ' · One file with all dependencies'
        : count + ' · Import .tvasset or .tvpack'
    el('use').hidden = !options.onselect || !d
    el('copy').hidden = !d
    el('undo').hidden = !d || registry.history(d.id).length < 2
    el('undo').textContent = confirmation === 'undo' ? 'Confirm restore' : 'Restore previous'
    el('export').disabled = !selected.size || locked
    el('clear').disabled = !selected.size || locked
    el('toggle').disabled = !matching.length || locked
    el('toggle').textContent =
      matching.length && matching.every((r) => selected.has(r.def.id)) ? 'Unselect all' : 'Select all'
  }
  function item(row) {
    const { def: d } = row
    const label = document.createElement(plan ? 'div' : 'label')
    label.className = 'item'
    if (!plan) {
      const box = document.createElement('input')
      box.type = 'checkbox'
      box.value = d.id
      box.checked = selected.has(d.id)
      label.classList.toggle('chosen', box.checked)
      box.onchange = () => {
        if (box.checked) selected.add(d.id)
        else selected.delete(d.id)
        label.classList.toggle('chosen', box.checked)
        confirmation = ''
        result()
        updateSelection()
      }
      label.append(box)
    }
    const sw = document.createElement('span')
    sw.className = 'swatch'
    sw.setAttribute('aria-hidden', 'true')
    if (/^#[\da-f]{6}$/i.test(d.color)) sw.style.backgroundColor = d.color
    const text = document.createElement('div'),
      title = document.createElement('b'),
      sub = document.createElement('small')
    title.textContent = d.name
    sub.textContent = plan ? row.message : [d.kind, d.family].filter(Boolean).join(' · ')
    text.append(title, sub)
    label.append(sw, text)
    const status = document.createElement('span')
    status.className = 'status'
    status.textContent = plan ? row.status : registry.base.get(d.id) !== d ? 'Local' : ''
    label.append(status)
    return label
  }
  function next() {
    const fragment = document.createDocumentFragment()
    const end = Math.min(cursor + 70, matching.length)
    while (cursor < end) fragment.append(item(matching[cursor++]))
    el('list').append(fragment)
  }
  function render(reset = false) {
    el('controls').hidden = !!plan
    el('actions').hidden = !!plan
    el('preview').hidden = !plan
    el('commit').hidden = !plan
    el('title').textContent = plan ? 'Review import' : 'Design library'
    const filter = el('kind').value,
      text = el('search').value.trim().toLowerCase()
    if (plan) {
      matching = plan.rows
      const changing = matching.filter((r) => ['new', 'update'].includes(r.status))
      const updates = changing.filter((r) => r.status === 'update')
      el('summary').textContent =
        changing.length -
        updates.length +
        ' new · ' +
        updates.length +
        ' updates · ' +
        matching.filter((r) => r.status === 'unchanged' || r.status === 'older').length +
        ' kept'
      el('impact').textContent = plan.errors.length
        ? plan.errors.slice(0, 2).join(' ')
        : [updates.length && countImpact(updates.map((r) => r.def.id)), 'Positions and active states are preserved.']
            .filter(Boolean)
            .join(' · ')
      el('selection').textContent = plan.errors.length
        ? 'The original designs will be kept'
        : matching.length + ' designs checked'
      el('usage').textContent = 'Copies get new IDs and leave existing designs unchanged.'
      el('apply').disabled = !!plan.errors.length || !changing.length || locked
      el('fork').disabled = !matching.length || locked
    } else {
      const defs = registry.list()
      if (reset) {
        const key = el('kind').value
        el('kind').replaceChildren()
        for (const value of ['', 'local', ...new Set(defs.map((d) => d.kind).sort())]) {
          const op = document.createElement('option')
          op.value = value
          op.textContent = value ? value[0].toUpperCase() + value.slice(1) : 'All types'
          el('kind').append(op)
        }
        el('kind').value = key
        el('kind').selectedIndex = Math.max(0, el('kind').selectedIndex)
      }
      matching = defs
        .filter(
          (d) =>
            (!filter || (filter === 'local' ? registry.base.get(d.id) !== d : d.kind === filter)) &&
            (!text || [d.name, d.family, d.kind, d.id].join(' ').toLowerCase().includes(text)),
        )
        .sort(
          (a, b) =>
            Number(selected.has(b.id)) - Number(selected.has(a.id)) ||
            Number(b !== registry.base.get(b.id)) - Number(a !== registry.base.get(a.id)) ||
            a.name.localeCompare(b.name),
        )
        .map((def) => ({ def }))
      updateSelection()
    }
    el('list').replaceChildren()
    el('list').scrollTop = 0
    cursor = 0
    next()
    if (!matching.length) el('list').textContent = plan ? 'No changes were applied.' : 'No matching designs.'
  }
  function run(fn) {
    return async () => {
      if (locked) return
      confirmation = ''
      locked = true
      el('list').inert = true
      const controls = [...root.querySelectorAll('button,input,select')].filter(
        (c) => !c.disabled && c.id !== 'close',
      )
      for (const c of controls) c.disabled = true
      result('Working…')
      try {
        await fn()
      } catch (e) {
        result(e?.message || 'Could not complete this action.')
      } finally {
        locked = false
        el('list').inert = false
        for (const c of controls) c.disabled = false
        if (dialog.open) {
          if (plan) render()
          else updateSelection()
        }
      }
    }
  }
  function changed(ids) {
    plan = null
    selected.clear()
    if (ids[0]) selected.add(ids[0])
    el('search').value = ''
    el('kind').value = ''
    render(true)
    if (ids.length) options.onchange?.(ids)
  }
  dialog.onclose = () => {
    document.removeEventListener('keydown', handleEscape, true)
    host.remove()
  }
  function handleEscape(e) {
    if (e.key === 'Escape' && dialog.open) {
      e.preventDefault()
      e.stopPropagation()
      if (plan) {
        plan = null
        render(true)
        result()
      } else dialog.close()
    }
  }
  document.addEventListener('keydown', handleEscape, true)
  el('close').onclick = () => dialog.close()
  el('search').oninput = el('kind').onchange = () => {
    confirmation = ''
    render()
  }
  el('list').onscroll = () => {
    const area = el('list')
    if (cursor < matching.length && area.scrollTop + area.clientHeight >= area.scrollHeight - 180) next()
  }
  el('clear').onclick = () => {
    selected.clear()
    confirmation = ''
    render()
    result()
  }
  el('toggle').onclick = () => {
    const action = matching.every((r) => selected.has(r.def.id)) ? 'delete' : 'add'
    for (const row of matching) selected[action](row.def.id)
    render()
    confirmation = ''
    result()
  }
  el('export').onclick = run(async () => {
    const ids = [...selected]
    await registry.download(ids)
    result(ids.length === 1 ? 'Design file downloaded.' : 'Pack downloaded with its required parts.')
  })
  el('import').onclick = () => el('files').click()
  el('files').onchange = run(async () => {
    const files = Array.from(el('files').files)
    el('files').value = ''
    if (!files.length) {
      result()
      return
    }
    plan = await registry.inspect(files)
    render()
    result()
  })
  el('back').onclick = () => {
    plan = null
    render(true)
    result()
  }
  for (const action of ['fork', 'apply'])
    el(action).onclick = run(async () => {
      const ids = await registry.commit(plan, { copies: action === 'fork' })
      changed(ids)
      result(ids.length + ' designs saved.')
    })
  el('use').onclick = () => {
    const d = single()
    if (d) {
      dialog.close()
      options.onselect(d.id)
    }
  }
  el('copy').onclick = run(async () => {
    const d = single()
    const copy = await registry.save({ ...d, name: d.name.slice(0, 114) + ' copy' }, { fork: true })
    changed([copy.id])
    result('Independent copy created.')
  })
  el('undo').onclick = () => {
    if (confirmation !== 'undo') {
      confirmation = 'undo'
      result('Restore the previous design for all linked uses? Individual states will be kept.')
      updateSelection()
      return
    }
    run(async () => {
      const d = await registry.rollback(single().id)
      changed([d.id])
      result('Previous design restored.')
    })()
  }
  dialog.showModal()
  render(true)
  result()
  registry.ready.then(() => {
    if (dialog.open && !plan) {
      render(true)
      result(notice)
    }
  })
  return dialog
}
