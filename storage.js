// Only the host persists a private scene. No scene or backup is ever sent to a service.
import { zipSync, unzipSync } from './vendor/fflate.js'
import { refs, sameContent } from './registry.js'
import { validBounds, cloneData } from './volume.js'
const scope = 'TableVeil.worlds.1:' + new URL('.', import.meta.url).pathname
const fallback = scope + ':'
const check = (ok, message) => {
  if (!ok) throw new Error(message)
}
const uid = () =>
  crypto.randomUUID?.() ||
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('')
const enc = (d) => new TextEncoder().encode(JSON.stringify(d))
const dec = (b) => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(b))
const request = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
let ready
function open() {
  return (ready ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(scope, 1)
    req.onupgradeneeded = () => req.result.createObjectStore('worlds', { keyPath: 'id' })
    req.onsuccess = () => {
      req.result.onversionchange = () => {
        req.result.close()
        ready = null
      }
      resolve(req.result)
    }
    req.onerror = () => reject(req.error)
  }).catch(() => null))
}
function readLocal(id) {
  return JSON.parse(localStorage.getItem(fallback + id) || 'null')
}
function localList() {
  const rows = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(fallback)) rows.push(readLocal(key.slice(fallback.length)))
    }
  } catch {}
  return rows.filter((row) => row?.world)
}
let queue = Promise.resolve()
let lastTime = 0
function ordered(job) {
  const result = queue.then(job)
  queue = result.catch(() => {})
  return result
}
async function write(id, world) {
  const db = await open()
  const create = (prev) => {
    const unchanged =
      prev?.world && prev.world.rev === world.rev && JSON.stringify(prev.world) === JSON.stringify(world)
    lastTime = Math.max(Date.now(), lastTime + 1, (prev?.time || 0) + 1)
    return { id, world, time: lastTime, previous: unchanged ? prev.previous : prev?.world || null }
  }
  if (!db) {
    if (world) localStorage.setItem(fallback + id, JSON.stringify(create(readLocal(id))))
    else localStorage.removeItem(fallback + id)
    return
  }
  await new Promise((resolve, reject) => {
    const tx = db.transaction('worlds', 'readwrite'),
      store = tx.objectStore('worlds')
    tx.oncomplete = resolve
    tx.onabort = () => reject(tx.error || new Error('The world could not be saved.'))
    if (!world) {
      store.delete(id)
      return
    }
    const read = store.get(id)
    read.onsuccess = () => {
      let prev = read.result
      if (!prev)
        try {
          prev = readLocal(id)
        } catch {}
      store.put(create(prev))
    }
  })
  try {
    localStorage.removeItem(fallback + id)
  } catch {}
}
export async function loadWorlds() {
  await queue
  const db = await open(),
    rows = new Map(localList().map((r) => [r.id, r]))
  if (db)
    for (const r of await request(db.transaction('worlds').objectStore('worlds').getAll()))
      if (!rows.has(r.id) || r.time >= rows.get(r.id).time) rows.set(r.id, r)
  return [...rows.values()].sort((a, b) => b.time - a.time).map((r) => r.world)
}
export async function saveWorld(world) {
  check(world?.id, 'This world needs an ID.')
  const copy = cloneData(world)
  return ordered(() => write(copy.id, copy))
}
export async function deleteWorld(id) {
  return ordered(() => write(id, null))
}
export async function previousWorld(id) {
  await queue
  const db = await open()
  let row = db ? await request(db.transaction('worlds').objectStore('worlds').get(id)) : null
  if (!row)
    try {
      row = readLocal(id)
    } catch {}
  return row?.previous || null
}

const MB = 1024 * 1024
const idPattern = /^[A-Za-z0-9_.:-]{1,180}$/
const isID = (v) =>
  typeof v === 'string' && idPattern.test(v) && !['__proto__', 'prototype', 'constructor'].includes(v)
async function digest(data) {
  check(crypto.subtle, 'Use HTTPS or localhost for offline backup checks.')
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('')
}
function validateData(o, depth = 0) {
  check(depth < 22, 'The world has unsupported nested data.')
  if (o == null || typeof o === 'boolean') return
  if (typeof o === 'number') return check(Number.isFinite(o), 'Invalid numeric field.')
  if (typeof o === 'string')
    return check(o.length <= 8192 && !/[<>\x00]/.test(o), 'Invalid text or markup in a world field.')
  for (const key of Object.keys(o)) {
    check(isID(key), 'Unexpected field in private world data.')
    validateData(o[key], depth + 1)
  }
}
function validate(w) {
  check(
    w && Array.isArray(w.items) && Array.isArray(w.cells) && typeof w.name === 'string' && w.name.length <= 180,
    'Missing world data.',
  )
  check(w.items.length <= 30000 && w.cells.length <= 100000, 'This world is too large for the current release.')
  validateData(w)
  check(Number.isFinite(w.unit) && w.unit > 0 && w.unit < 100000, 'Invalid grid scale.')
  const all = new Set(),
    items = new Map(w.items.map((i) => [i.id, i]))
  for (const o of [...w.cells, ...w.items]) {
    check(isID(o.id) && !all.has(o.id), 'Missing or repeated placement ID.')
    all.add(o.id)
    for (const k of ['x', 'y', 'z'])
      check(Number.isFinite(o[k]) && Math.abs(o[k]) <= 10000, 'Invalid world coordinates.')
    if (o.pin != null) check(Number.isSafeInteger(o.pin) && o.pin > 0, 'Invalid asset version.')
    if (o.scale != null) check(Number.isFinite(o.scale) && o.scale > 0 && o.scale <= 1000, 'Invalid item scale.')
    if (o.corners)
      check(
        Array.isArray(o.corners) && o.corners.length === 4 && o.corners.every(Number.isFinite),
        'Invalid terrain corners.',
      )
    if (o.faces)
      check(
        typeof o.faces === 'object' && Object.values(o.faces).every((v) => !v || isID(v)),
        'Invalid surface references.',
      )
    for (const k of ['color', 'accent', 'lightColor', 'skin', 'hair'])
      if (o[k]) check(/^#[a-f0-9]{3,8}$/i.test(o[k]), 'Invalid colour in world.')
  }
  for (const c of w.cells) {
    check(isID(c.mat), 'Missing terrain material.')
    check(validBounds(c), 'Invalid block limits, slopes or open surfaces.')
    check(c.base == null || Math.abs(c.base) <= 10000, 'Invalid block height.')
  }
  for (const item of w.items) {
    check(isID(item.asset), 'Missing object definition.')
    for (const k of ['baseWidth', 'baseDepth']) {
      if (item[k] !== undefined)
        check(Number.isInteger(item[k]) && item[k] >= 1 && item[k] <= 32, 'Invalid piece footprint.')
    }
    let node = item,
      depth = 0
    while (node?.parent) {
      node = items.get(node.parent)
      check(node && ++depth < 50, 'An attached item has an invalid parent.')
    }
  }
  return w
}
// Reuse the same set of reference fields for export, verification and ID remapping.
function assetFields(w, visit, lookup = () => undefined) {
  const map = (o, k) => {
    const v = o[k]
    if (v && v !== true && v !== 'none' && v !== 'default') {
      const next = visit(v)
      if (next) o[k] = next
    }
  }
  for (const c of w.cells) {
    map(c, 'mat')
    map(c, 'liquid')
    if (c.faces) for (const k of Object.keys(c.faces)) map(c.faces, k)
  }
  for (const i of w.items) {
    for (const k of ['asset', 'weapon', 'armour']) map(i, k)
    if (lookup(i.pose)?.kind === 'pose') map(i, 'pose')
  }
  if (lookup(w.weather)?.kind === 'effect') map(w, 'weather')
}
export async function exportWorld(world, registry) {
  const w = validate(cloneData(world))
  await registry.ready
  const aliases = new Map(),
    extras = [],
    ids = new Set(),
    pins = []
  // Preserve a second copy of a pinned historical model, including its linked parts.
  for (const i of w.items)
    if (i.pin && i.pin !== registry.get(i.asset)?.rev) {
      const d = registry.get(i.asset, i.pin)
      check(d, 'A pinned model is missing. Restore its library version first.')
      const key = d.id + '@' + d.rev
      if (!aliases.has(key)) {
        const alias = 'backup-' + uid(),
          frozen = { ...d, id: alias, rev: 1 }
        delete frozen.lineage
        extras.push(frozen)
        refs(d).forEach((x) => ids.add(x))
        aliases.set(key, alias)
        pins.push({ alias, id: d.id, rev: d.rev })
      }
      i.asset = aliases.get(key)
      i.pin = 1
    }
  const frozen = new Set(aliases.values())
  assetFields(
    w,
    (id) => {
      if (!frozen.has(id)) ids.add(id)
    },
    (id) => registry.get(id),
  )
  const files = { 'world.json': enc(w) }
  if (ids.size || extras.length)
    files['library.tvpack'] = new Uint8Array(await (await registry.export([...ids], extras)).arrayBuffer())
  const manifest = { format: 'TableVeil.World', schema: 1, exported: new Date().toISOString(), pins, hashes: {} }
  for (const [name, data] of Object.entries(files)) manifest.hashes[name] = await digest(data)
  files['manifest.json'] = enc(manifest)
  check(
    files['world.json'].length <= 32 * MB && files['manifest.json'].length <= 2 * MB,
    'This world exceeds the backup size limit.',
  )
  const blob = new Blob([zipSync(files, { level: 3 })], { type: 'application/zip' })
  const a = document.createElement('a')
  a.download =
    (w.name
      .replace(/[^a-z0-9_-]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'TableVeil') + '-private.tvworld'
  a.href = URL.createObjectURL(blob)
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  return blob
}
export async function importWorld(file, registry) {
  check(file?.size >= 22 && file.size <= 70 * MB, 'Choose a TableVeil .tvworld backup under 70 MB.')
  const paths = new Set()
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter(e) {
      check(
        ['world.json', 'manifest.json', 'library.tvpack'].includes(e.name) && !paths.has(e.name),
        'Unexpected file inside this world.',
      )
      check(
        e.originalSize > 0 && e.originalSize <= (e.name === 'manifest.json' ? 2 : 32) * MB,
        'Invalid size in world backup.',
      )
      paths.add(e.name)
      return true
    },
  })
  check(files['manifest.json'] && files['world.json'], 'Missing world manifest or scene.')
  const meta = dec(files['manifest.json'])
  check(
    meta?.format === 'TableVeil.World' && meta.schema === 1 && meta.hashes && Array.isArray(meta.pins),
    'Unknown world file version.',
  )
  for (const name of ['world.json', 'library.tvpack']) {
    if (!files[name] && !meta.hashes[name]) continue
    check(files[name] && meta.hashes[name] === (await digest(files[name])), 'World backup failed integrity checks.')
  }
  const w = validate(dec(files['world.json']))
  await registry.ready
  if (files['library.tvpack']) {
    const plan = await registry.inspect(new Blob([files['library.tvpack']]))
    check(plan.rows.length, plan.errors[0] || 'Invalid world library.')
    const incoming = new Map(plan.rows.map((r) => [r.def.id, r.def]))
    assetFields(
      w,
      (id) => {
        check(incoming.has(id), 'Missing design ' + id + ' in backup.')
      },
      (id) => incoming.get(id),
    )
    for (const i of w.items)
      if (i.pin) check(incoming.get(i.asset).rev === i.pin, 'Missing pinned revision in backup.')
    const retarget = new Map()
    for (const p of meta.pins) {
      check(
        p && isID(p.alias) && isID(p.id) && Number.isSafeInteger(p.rev) && incoming.has(p.alias),
        'Invalid pinned design.',
      )
      const original = registry.get(p.id, p.rev),
        embedded = incoming.get(p.alias)
      if (!original) continue
      if (sameContent(original, { ...embedded, id: original.id })) retarget.set(p.alias, p)
    }
    const rows = plan.rows.filter((r) => !retarget.has(r.def.id))
    const copies = plan.errors.length || rows.some((r) => r.status === 'older' || r.status === 'conflict')
    const additions = rows.filter((r) => r.status === 'new').length
    const updates = rows.filter((r) => r.status === 'update').length
    let map
    if (copies || updates || additions) {
      const text = copies
        ? 'This backup uses different design versions. Restore those as independent copies? Existing worlds will keep their designs.'
        : 'This private backup adds ' +
          additions +
          ' designs and updates ' +
          updates +
          ' linked designs. ' +
          (updates ? 'Updates also affect other worlds that use these designs. ' : '') +
          'Restore it?'
      if (!window.confirm(text)) throw new Error('Restore cancelled.')
      if (rows.length) {
        const selected = { ...plan, rows }
        if (copies) map = await registry.restoreCopies(selected)
        else await registry.commit(selected)
      }
    }
    for (const i of w.items) {
      if (retarget.has(i.asset)) {
        const p = retarget.get(i.asset)
        i.asset = p.id
        i.pin = p.rev
      } else if (i.pin && map?.has(i.asset)) i.pin = 1
    }
    if (map)
      assetFields(
        w,
        (id) => map.get(id),
        (id) => incoming.get(id),
      )
  }
  assetFields(w, (id) => {
    check(registry.get(id), 'Required design ' + id + ' could not be found.')
  })
  w.id = uid()
  w.rev = 1
  return w
}
