// Only the host persists a private scene. No scene or backup is ever sent to a service.
import { zipSync, unzipSync } from './vendor/fflate.js'
import { refs, sameContent } from './registry.js'
import { packAtlas, unpackAtlas, atlasDependencies, atlasEdits, atlasStored, verifyAtlas } from './atlas.js'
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
// The small index lets Home show inactive worlds without hydrating all of
// their geometry. Old site data stays in the original 'worlds' object store.
const regionUsage = new WeakMap()
function usage(w) {
  if (w.atlas) {
    const counts = Object.create(null)
    for (const region of Object.values(w.atlas.regions)) {
      let impact = regionUsage.get(region)
      if (!impact) {
        impact = usage({
          items: Object.values(region.items).filter(Boolean),
          cells: Object.values(region.cells).filter(Boolean),
        })
        regionUsage.set(region, impact)
      }
      for (const [id, n] of Object.entries(impact)) counts[id] = (counts[id] || 0) + n
    }
    return counts
  }
  const counts = Object.create(null)
  const add = (id) => {
    if (typeof id === 'string') counts[id] = (counts[id] || 0) + 1
  }
  const scene = w
  for (const i of scene.items) {
    add(i.asset)
    if (i.weapon !== i.asset) add(i.weapon)
    if (i.armour !== i.asset && i.armour !== i.weapon) add(i.armour)
  }
  for (const c of scene.cells) {
    add(c.mat)
    if (c.liquid !== c.mat) add(c.liquid)
    if (c.faces) for (const f of new Set(Object.values(c.faces))) if (f !== c.liquid && f !== c.mat) add(f)
  }
  return counts
}
export function assetImpact(w, id) {
  const counts = w.summary ? w.usage : usage(w)
  return Object.hasOwn(counts, id) ? counts[id] : 0
}
export function worldSummary(w) {
  if (w.summary) return w
  return {
    id: w.id,
    name: w.name,
    rev: w.rev,
    unit: w.unit,
    summary: true,
    usage: usage(w),
    ...(w.atlas
      ? {
          atlas: {
            size: w.atlas.size,
            blank: w.atlas.blank,
            x: w.atlas.x,
            z: w.atlas.z,
            cells: w.atlas.cells,
            items: w.atlas.items,
          },
        }
      : {}),
    cells: { length: w.atlas?.cells ?? w.cells.length },
    items: { length: w.atlas?.items ?? w.items.length },
  }
}
let ready
function open() {
  return (ready ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(scope, 2)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('worlds')) db.createObjectStore('worlds', { keyPath: 'id' })
      const index = db.createObjectStore('index', { keyPath: 'id' })
      db.createObjectStore('regions')
      const cursor = req.transaction.objectStore('worlds').openCursor()
      cursor.onsuccess = () => {
        const row = cursor.result
        if (!row) return
        const { id, time, world } = row.value
        if (world) index.put({ id, time, world: worldSummary(world) })
        row.continue()
      }
    }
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
// A database save retains references to the current and previous region
// revisions. A tiny edit writes a single changed region and both headers in
// one transaction. Interrupted writes can never create a half-saved world.
const keyFor = (id, k, stamp) => String(id) + '#' + k + '#' + stamp
function indexedWorld(w, objects) {
  if (!w?.atlas || w.atlas.indexed) return w
  const regions = {}
  for (const [k, v] of Object.entries(w.atlas.regions)) {
    const key = keyFor(w.id, k, v.stamp)
    objects.set(key, v)
    regions[k] = key
  }
  return { ...w, atlas: { ...w.atlas, indexed: true, regions } }
}
function regionKeys(w) {
  return w?.atlas?.indexed ? Object.values(w.atlas.regions) : []
}
async function write(id, world) {
  const db = await open()
  const create = (prev, next) => {
    const unchanged =
      prev?.world &&
      prev.world.rev === next.rev &&
      (JSON.stringify(prev.world) === JSON.stringify(next) ||
        (prev.world.atlas &&
          next.atlas &&
          JSON.stringify({ ...prev.world, atlas: { ...prev.world.atlas, x: next.atlas.x, z: next.atlas.z } }) ===
            JSON.stringify(next)))
    lastTime = Math.max(Date.now(), lastTime + 1, (prev?.time || 0) + 1)
    return { id, world: next, time: lastTime, previous: unchanged ? prev.previous : prev?.world || null }
  }
  if (!db) {
    if (world) localStorage.setItem(fallback + id, JSON.stringify(create(readLocal(id), world)))
    else localStorage.removeItem(fallback + id)
    return
  }
  const summary = world && worldSummary(world)
  await new Promise((resolve, reject) => {
    const tx = db.transaction(['worlds', 'index', 'regions'], 'readwrite'),
      store = tx.objectStore('worlds'),
      index = tx.objectStore('index'),
      regions = tx.objectStore('regions')
    tx.oncomplete = resolve
    tx.onabort = () => reject(tx.error || new Error('The world could not be saved.'))
    const read = store.get(id)
    read.onsuccess = () => {
      let prev = read.result
      if (!prev)
        try {
          prev = readLocal(id)
        } catch {}
      const oldKeys = new Set([...regionKeys(prev?.world), ...regionKeys(prev?.previous)])
      if (!world) {
        for (const k of oldKeys) regions.delete(k)
        store.delete(id)
        index.delete(id)
        return
      }
      const objects = new Map(),
        next = indexedWorld(world, objects)
      const row = create(prev, next)
      row.previous = indexedWorld(row.previous, objects)
      const keep = new Set([...regionKeys(row.world), ...regionKeys(row.previous)])
      for (const key of oldKeys) if (!keep.has(key)) regions.delete(key)
      for (const [k, v] of objects) if (!oldKeys.has(k)) regions.put(v, k)
      store.put(row)
      index.put({ id, time: row.time, world: summary })
    }
  })
  try {
    localStorage.removeItem(fallback + id)
  } catch {}
}
async function readWorld(id, field = 'world') {
  const db = await open()
  let cached
  try {
    cached = readLocal(id)
  } catch {}
  if (!db) return unpackAtlas(cached?.[field]) || null
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['worlds', 'regions'])
    const read = tx.objectStore('worlds').get(id)
    tx.onabort = () => reject(tx.error || new Error('Could not read world.'))
    let data
    read.onsuccess = () => {
      const row = !read.result || cached?.time > read.result.time ? cached : read.result
      data = row?.[field]
      if (!data?.atlas?.indexed) return
      const a = data.atlas
      delete a.indexed
      const chunks = tx.objectStore('regions')
      for (const [k, key] of Object.entries(a.regions)) {
        const q = chunks.get(key)
        q.onsuccess = () => {
          if (!q.result) {
            reject(Error('A saved region is missing. Try Previous save.'))
            tx.abort()
            return
          }
          a.regions[k] = q.result
        }
      }
    }
    tx.oncomplete = () => {
      try {
        resolve(unpackAtlas(data) || null)
      } catch (err) {
        reject(err)
      }
    }
  })
}
export async function loadWorld(id) {
  await queue
  return readWorld(id)
}
export async function loadWorlds(lightweight = false) {
  await queue
  const db = await open(),
    rows = new Map(localList().map((r) => [r.id, { ...r, world: worldSummary(r.world) }]))
  if (db)
    for (const r of await request(db.transaction('index').objectStore('index').getAll()))
      if (!rows.has(r.id) || r.time >= rows.get(r.id).time) rows.set(r.id, r)
  const entries = [...rows.values()].sort((a, b) => b.time - a.time)
  if (!entries.length) return []
  if (lightweight) {
    const active = await readWorld(entries[0].id)
    return [active, ...entries.slice(1).map((r) => r.world)].filter(Boolean)
  }
  return (await Promise.all(entries.map((r) => readWorld(r.id)))).filter(Boolean)
}
export async function saveWorld(world) {
  check(world?.id && !world.summary, 'Choose a loaded world first.')
  const data = world.atlas ? packAtlas(world) : cloneData(world)
  return ordered(() => write(data.id, data))
}
export async function deleteWorld(id) {
  return ordered(() => write(id, null))
}
export async function previousWorld(id) {
  await queue
  return readWorld(id, 'previous')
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
function rows(w) {
  return w.atlas ? atlasEdits(w.atlas) : w
}
function validate(w) {
  check(
    w && Array.isArray(w.items) && Array.isArray(w.cells) && typeof w.name === 'string' && w.name.length <= 180,
    'Missing world data.',
  )
  if (w.atlas) {
    check(!w.atlas.indexed && !w.items.length && !w.cells.length, 'An atlas archive must contain sparse regions.')
    verifyAtlas(w.atlas)
  } else
    check(w.items.length <= 30000 && w.cells.length <= 100000, 'This world is too large for the current release.')
  const data = rows(w)
  validateData(w)
  check(Number.isFinite(w.unit) && w.unit > 0 && w.unit < 100000, 'Invalid grid scale.')
  const all = new Set(),
    items = new Map(data.items.map((i) => [i.id, i]))
  for (const o of [...data.cells, ...data.items]) {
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
  for (const c of data.cells) {
    check(isID(c.mat), 'Missing terrain material.')
    check(validBounds(c), 'Invalid block limits, slopes or open surfaces.')
    check(c.base == null || Math.abs(c.base) <= 10000, 'Invalid block height.')
  }
  for (const item of data.items) {
    check(isID(item.asset), 'Missing object definition.')
    for (const k of ['baseWidth', 'baseDepth']) {
      if (item[k] !== undefined)
        check(Number.isInteger(item[k] * 8) && item[k] >= 0.125 && item[k] <= 32, 'Invalid piece footprint.')
    }
    if (item.fixedBase != null) check(typeof item.fixedBase === 'boolean', 'Invalid base setting.')
    let node = item,
      depth = 0
    while (node?.parent) {
      node = items.get(node.parent) || (w.atlas && atlasStored(w.atlas, 'items', node.parent))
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
  if (w.atlas) {
    for (const original of atlasDependencies(w.atlas)) {
      const id = w.atlas.aliases?.[original] || original
      const next = visit(id)
      if (next && next !== id) (w.atlas.aliases ??= {})[original] = next
    }
  }
  const data = rows(w)
  for (const c of data.cells) {
    map(c, 'mat')
    map(c, 'liquid')
    if (c.faces) for (const k of Object.keys(c.faces)) map(c.faces, k)
  }
  for (const i of data.items) {
    for (const k of ['asset', 'weapon', 'armour']) map(i, k)
    if (lookup(i.pose)?.kind === 'pose') map(i, 'pose')
  }
  if (lookup(w.weather)?.kind === 'effect') map(w, 'weather')
}
export async function exportWorld(world, registry) {
  const w = validate(cloneData(packAtlas(world)))
  await registry.ready
  const aliases = new Map(),
    extras = [],
    ids = new Set(),
    pins = []
  // Preserve a second copy of a pinned historical model, including its linked parts.
  for (const i of rows(w).items)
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
  // Generated blocks are reproducible from the versioned recipe. Each edited
  // region gets its own checksummed entry instead of a huge JSON scene.
  const files = {}
  if (w.atlas) {
    const regions = {}
    for (const [key, data] of Object.entries(w.atlas.regions)) {
      const name = 'regions/' + key + '.json'
      files[name] = enc(data)
      regions[key] = name
    }
    files['world.json'] = enc({ ...w, atlas: { ...w.atlas, regions } })
  } else files['world.json'] = enc(w)
  if (ids.size || extras.length)
    files['library.tvpack'] = new Uint8Array(await (await registry.export([...ids], extras)).arrayBuffer())
  const manifest = {
    format: 'TableVeil.World',
    schema: w.atlas ? 2 : 1,
    exported: new Date().toISOString(),
    pins,
    hashes: {},
  }
  const bytes = Object.values(files).reduce((n, b) => n + b.length, 0)
  check(
    bytes <= 254 * MB && Object.values(files).every((b) => b.length <= 32 * MB),
    'This world exceeds the private archive size limit.',
  )
  for (const [name, data] of Object.entries(files)) manifest.hashes[name] = await digest(data)
  files['manifest.json'] = enc(manifest)
  check(
    files['world.json'].length <= 32 * MB && files['manifest.json'].length <= 2 * MB,
    'This world exceeds the backup size limit.',
  )
  const blob = new Blob([zipSync(files, { level: 3 })], { type: 'application/zip' })
  check(blob.size <= 70 * MB, 'This world exceeds the private archive size limit.')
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
  let totalBytes = 0
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter(e) {
      check(
        (['world.json', 'manifest.json', 'library.tvpack'].includes(e.name) ||
          /^regions\/(?:0|[1-9][0-9]{0,3})\.json$/.test(e.name)) &&
          !paths.has(e.name) &&
          paths.size < 1027,
        'Unexpected file inside this world.',
      )
      check(
        e.originalSize > 0 &&
          e.originalSize <= (e.name === 'manifest.json' ? 2 : 32) * MB &&
          (totalBytes += e.originalSize) <= 256 * MB,
        'Invalid size in world backup.',
      )
      paths.add(e.name)
      return true
    },
  })
  check(files['manifest.json'] && files['world.json'], 'Missing world manifest or scene.')
  const meta = dec(files['manifest.json'])
  check(
    meta?.format === 'TableVeil.World' && [1, 2].includes(meta.schema) && meta.hashes && Array.isArray(meta.pins),
    'Unknown world file version.',
  )
  check(Object.keys(meta.hashes).length === paths.size - 1, 'Incomplete world archive.')
  for (const name of paths)
    if (name !== 'manifest.json') {
      check(files[name] && meta.hashes[name] === (await digest(files[name])), 'World backup failed integrity checks.')
    }
  const w = dec(files['world.json'])
  if (meta.schema === 2) {
    check(
      w?.atlas?.regions && typeof w.atlas.regions === 'object' && !Array.isArray(w.atlas.regions),
      'Missing atlas region manifest.',
    )
    const list = Object.entries(w.atlas.regions)
    check(list.length === paths.size - (files['library.tvpack'] ? 3 : 2), 'Atlas region count mismatch.')
    for (const [k, name] of list) {
      check(name === 'regions/' + k + '.json' && files[name], 'Missing atlas region.')
      w.atlas.regions[k] = dec(files[name])
      delete files[name]
    }
  } else check(![...paths].some((s) => s.startsWith('regions/')), 'Unexpected regions in a local world.')
  validate(w)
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
    for (const i of rows(w).items)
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
    const imports = plan.rows.filter((r) => !retarget.has(r.def.id))
    const copies = plan.errors.length || imports.some((r) => r.status === 'older' || r.status === 'conflict')
    const additions = imports.filter((r) => r.status === 'new').length
    const updates = imports.filter((r) => r.status === 'update').length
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
      if (imports.length) {
        const selected = { ...plan, rows: imports }
        if (copies) map = await registry.restoreCopies(selected)
        else await registry.commit(selected)
      }
    }
    for (const i of rows(w).items) {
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
  return unpackAtlas(w)
}
