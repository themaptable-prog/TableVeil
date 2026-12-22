import * as T from '../vendor/three.js'
import { OrbitControls } from '../vendor/orbit.js'
import { catalogue, model, choices } from '../models.js'
import { baseSize, footprint } from '../footprints.js'
import { previewGround } from '../terrain.js'
import { thumbnails } from '../thumbs.js'
import { Registry, openRegistry, validateDefinition } from '../registry.js'
import { openInstall, VERSION } from '../pwa.js'
const $ = (id) => document.getElementById(id)
const h = (v) =>
  String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const label = (v) =>
  String(v)
    .replace(/-/g, ' ')
    .replace(/^(.)/, (s) => s.toUpperCase())
const copy = (o) => structuredClone(o)
const id = () => crypto.randomUUID?.() || 'tv-' + crypto.getRandomValues(new Uint32Array(4)).join('-')
const j = (o) => JSON.stringify(o)
const reg = new Registry(catalogue)
const types = [...new Set(catalogue.map((o) => o.kind))]
const built = new Map(catalogue.map((o) => [o.id, o]))
const scope = new URL('.', import.meta.url).pathname
const prefix = 'tableveil.studio.draft.1.' + scope,
  activeKey = 'tableveil.studio.active.1.' + scope
const drafts = new Map()
const draftVersions = new Map()
const loadLocal = (k) => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
let def,
  undo = [],
  redo = [],
  tab = 'design',
  sel = '',
  focusKey = 'base',
  limit = 60,
  searchResults = [],
  axis = false,
  isPublishing = false
let messageTimer, draftTimer
function notify(text, ms = 4000) {
  $('note').textContent = text
  clearTimeout(messageTimer)
  messageTimer = setTimeout(() => ($('note').textContent = ''), ms)
}
function readDrafts() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k.startsWith(prefix)) {
        try {
          const v = JSON.parse(localStorage.getItem(k))
          if (v?.id && v?.kind && v?.name != null) drafts.set(v.id, v)
        } catch {}
      }
    }
  } catch {}
}
function saveDraft(immediate = false) {
  clearTimeout(draftTimer)
  const commit = () => {
    const existing = reg.get(def.id)
    const dirty = !existing || j(existing) !== j(def)
    if (dirty) {
      if (j(drafts.get(def.id)) !== j(def)) draftVersions.set(def.id, (draftVersions.get(def.id) || 0) + 1)
      drafts.set(def.id, copy(def))
    } else drafts.delete(def.id)
    let saved = true
    try {
      if (dirty) localStorage.setItem(prefix + def.id, j(def))
      else localStorage.removeItem(prefix + def.id)
      localStorage.setItem(activeKey, def.id)
    } catch {
      saved = false
    }
    $('status').textContent = dirty
      ? (saved ? 'Local draft' : 'Draft in memory') +
        (existing && existing.rev !== def.rev ? ' · newer revision available' : '')
      : 'Published design'
    if (!saved && dirty) notify('Storage full. Export before leaving this page.')
  }
  if (immediate) commit()
  else draftTimer = setTimeout(commit, 240)
}
function syncHead() {
  const current = reg.get(def.id)
  $('title').textContent = def.name || 'Untitled'
  $('tag').textContent = label(def.kind) + '   /   ' + (current ? 'Rev ' + (def.rev ?? current.rev) : 'New design')
  $('save').disabled = isPublishing
  $('undo').disabled = !undo.length
  $('redo').disabled = !redo.length
}
function setDef(d) {
  if (def) saveDraft(true)
  def = copy(d)
  undo = []
  redo = []
  sel = ''
  focusKey = 'base'
  tab = 'design'
  $('library').classList.remove('open')
  syncHead()
  saveDraft(true)
  refreshList()
  fields(true)
  buildPreview(true)
}
function edit(fn, { reset = false, inspector = false, instant = false } = {}) {
  const old = copy(def)
  fn()
  if (j(old) === j(def)) return
  undo.push(old)
  if (undo.length > 50) undo.shift()
  redo = []
  syncHead()
  saveDraft(instant)
  if (inspector) fields()
  buildPreview(reset)
}
function step(src, dst) {
  if (!src.length) return
  dst.push(def)
  def = src.pop()
  syncHead()
  saveDraft(true)
  buildPreview()
  fields()
  refreshList()
}
$('undo').onclick = () => step(undo, redo)
$('redo').onclick = () => step(redo, undo)
function show(title, body) {
  $('dialogTitle').textContent = title
  $('dialogBody').innerHTML = body
  if (!$('dialog').open) $('dialog').showModal()
}
const close = () => $('dialog').close()
function fail(e) {
  show(
    'Unable to continue',
    '<p class="warn">' + h(e.message || e) + '</p><button id="dismiss">Back to editor</button>',
  )
  $('dismiss').onclick = close
}
function help() {
  show(
    'Studio guide',
    '<h3>Start a design</h3><p>Choose a library entry or tap New for an original assembly. Use Design to edit its visual recipe. Parts adds objects and attachment points to any miniature. Drag the edge of the phone inspector to resize it.</p><h3>Preview and fit</h3><p>Orbit with one finger, pinch to zoom or pan with two. Y is up, +Z is forward. One unit equals one grid. Rotation is in degrees. Use Anchors to inspect mounts. Select a part, enter its local position or use the nudge buttons.</p><h3>Grid base</h3><p>Design shows the squares reserved at the current scale. Amber bases warn about overlap. Mint bases can share space. Auto size follows ground-level supports, leaving room beneath overhangs. Enter normal width and depth for a fixed design base. The DM can also resize a single copy on the map.</p><h3>Poses</h3><p>Set the starting pose and switches in Design or Poses. Select a part in Poses and choose a transform key. Changes at that key leave its base position intact. Use visible states to swap components during movement.</p><h3>Publish safely</h3><p>Studio autosaves drafts on this browser. Publish puts a revision into the local TableVeil library. Use Publish as copy to preserve the original. Use Import / export for bulk packs and rollback. Back up your work before clearing browser data.</p><p>TableVeil Studio · ' +
      h(VERSION) +
      '</p><button id="install">Installation and updates</button><button id="understood">Close guide</button>',
  )
  $('install').onclick = () => {
    close()
    openInstall()
  }
  $('understood').onclick = close
}
$('help').onclick = $('guide').onclick = help
$('browse').onclick = () => $('library').classList.add('open')
$('closeLibrary').onclick = () => $('library').classList.remove('open')
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#library,#browse')) $('library').classList.remove('open')
})
function openPack() {
  if (!approveLeavingData()) return
  saveDraft(true)
  openRegistry(reg, {
    id: reg.get(def.id) ? def.id : undefined,
    onselect: (obj) => {
      let i = typeof obj === 'string' ? obj : obj.id
      let v = reg.get(i)
      if (v) setDef(drafts.get(i) || v)
    },
    onchange: () => refreshList(),
  })
}
$('transfer').onclick = openPack
function beacon() {
  const parts = []
  const add = (name, shape, x, y, z, w, h, d, color, ext = {}) =>
    parts.push({ id: 'p' + (parts.length + 1), name, shape, x, y, z, w, h, d, color, ...ext })
  const base = '#605856',
    stone = '#958675',
    pine = '#387366',
    wood = '#885029',
    brass = '#d2994b',
    iron = '#36524a',
    lit = '#ffdc81'
  add('Stone footing', 'cylinder', 0, 0.08, 0, 1.32, 0.16, 1.32, base)
  add('Bevelled step', 'cylinder', 0, 0.2, 0, 1.19, 0.1, 1.19, stone)
  add('Timber sill', 'box', 0, 0.33, 0, 0.97, 0.16, 0.97, wood)
  add('Brass plinth', 'box', 0, 0.43, 0, 1.02, 0.06, 1.02, brass)
  add('Golden glass', 'box', 0, 1.02, 0, 0.74, 1.05, 0.74, lit, { state: 'on' })
  add('Dark glass', 'box', 0, 1.02, 0, 0.74, 1.05, 0.74, '#40586a', { state: 'off' })
  for (let a of [-1, 1])
    for (let b of [-1, 1]) {
      add('Carved post', 'box', a * 0.415, 1.005, b * 0.415, 0.12, 1.11, 0.12, wood)
      add('Post collar', 'box', a * 0.415, 0.59, b * 0.415, 0.14, 0.19, 0.14, brass)
    }
  for (let y of [0.52, 1.03, 1.5]) add('Lantern rail', 'box', 0, y, 0, 0.88, 0.05, 0.88, iron)
  for (let r of [0, 90, 180, 270]) {
    let x = Math.sin((r * Math.PI) / 180) * 0.393,
      z = Math.cos((r * Math.PI) / 180) * 0.393
    add('Front mullion', 'box', x, 1.02, z, 0.055, 1.04, 0.055, iron)
    add('Gold star', 'octahedron', x * 1.07, 1.03, z * 1.07, 0.26, 0.36, 0.26, brass)
  }
  add('Ceiling', 'box', 0, 1.58, 0, 1.05, 0.12, 1.05, wood)
  add('Canopy rim', 'cylinder', 0, 1.69, 0, 1.6, 0.1, 1.6, brass)
  add('Patinated canopy', 'cone', 0, 1.99, 0, 1.6, 0.52, 1.6, pine)
  add('Finial', 'sphere', 0, 2.25, 0, 0.2, 0.2, 0.2, brass)
  add('Hanging loop', 'torus', 0, 2.48, 0, 0.4, 0.4, 0.13, brass)
  return {
    id: id(),
    kind: 'light',
    name: 'Wayside lantern',
    shape: 'custom',
    color: '#ffd78a',
    lightColor: '#ffd083',
    intensity: 1.2,
    range: 4,
    on: true,
    parts,
    sockets: [{ id: 'mount', name: 'Top ring', x: 0, y: 2.49, z: 0 }],
  }
}
const opt = (v, n, selected) =>
  '<option value="' + h(v) + '"' + (String(v) === String(selected) ? ' selected' : '') + '>' + h(n) + '</option>'
const options = (list, v) => list.map((x) => (Array.isArray(x) ? opt(x[0], x[1], v) : opt(x, label(x), v))).join('')
const typeOpts = options(types, '')
$('category').insertAdjacentHTML('beforeend', typeOpts)
function newDesign() {
  if (!approveLeavingData()) return
  show(
    'New design',
    '<label>Starting point<select id="template"><option value="custom">Empty assembly</option><option value="current">Copy current design</option><option value="beacon">Wayside lantern</option>' +
      types.map((t) => opt(t, label(t) + ' template')).join('') +
      '</select></label><label>Name<input id="newName" placeholder="Untitled design" maxlength="120"></label><button id="start" class="gold">Create draft</button>',
  )
  $('start').onclick = () => {
    let type = $('template').value
    let d =
      type === 'custom'
        ? {
            kind: 'prop',
            shape: 'custom',
            name: 'New assembly',
            color: '#a77549',
            parts: [
              { id: id(), name: 'Base', shape: 'box', color: '#a77549', x: 0, y: 0.25, z: 0, w: 1, h: 0.5, d: 1 },
            ],
          }
        : type === 'beacon'
          ? beacon()
          : copy(type === 'current' ? def : catalogue.find((a) => a.kind === type))
    d.id = id()
    delete d.rev
    delete d.hash
    delete d.baseRev
    delete d.lineage
    d.name =
      $('newName').value.trim() || (type === 'beacon' || type === 'custom' ? d.name : d.name.slice(0, 113) + ' copy')
    close()
    setDef(d)
    if (type === 'custom') {
      tab = 'parts'
      fields(true)
    }
  }
}
$('new').onclick = newDesign
const icons = {
  terrain: 'M2 9 12 4 22 9 12 14ZM2 14l10 5 10-5',
  hero: 'M7 8a5 5 0 1 0 10 0 5 5 0 1 0-10 0M4 22a8 8 0 0 1 16 0',
  light: 'M5 10a7 7 0 1 1 14 0l-4 7H9ZM9 21h6',
  monster: 'M7 7 3 3v9l4 7 5 2 5-2 4-7V3l-4 4ZM7 11l3 2m4 0 3-2',
  effect: 'M3 8h11a3 3 0 1 0-3-3M4 13h14a3 3 0 1 1-3 3M2 18h7',
  weapon: 'M4 20 19 5 22 2 21 8 10 18M5 13l7 7',
  wall: 'M3 5h18v14H3ZM3 12h18M12 5v7m-5 0v7m10-7v7',
}
function listPage() {
  let old = $('more')
  if (old) old.remove()
  const start = $('list').querySelectorAll('.libitem').length
  let html = searchResults
    .slice(start, limit)
    .map((a) => {
      let icon = icons[a.kind] || 'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10'
      return (
        '<button class="libitem ' +
        (a.id === def.id ? 'selected' : '') +
        '" data-def="' +
        h(a.id) +
        '"><span class="chip" style="--c:' +
        (/^#[0-9a-f]{6}$/i.test(a.color) ? a.color : '#417166') +
        '"><img alt="" data-asset="' +
        h(a.id) +
        '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="' +
        icon +
        '"/></svg></span><span><strong>' +
        h(a.name) +
        '</strong><small>' +
        h(label(a.kind)) +
        ' · ' +
        (drafts.has(a.id) ? 'Draft' : 'Rev ' + Number(a.rev || 1)) +
        '</small></span></button>'
      )
    })
    .join('')
  if (searchResults.length > limit) html += '<button id="more">Show more</button>'
  if (!searchResults.length) html = '<p class="caption">No matches. Clear the search or choose another category.</p>'
  $('list').insertAdjacentHTML('beforeend', html)
  if (renderer)
    thumbnails(
      $('list'),
      (key) =>
        drafts.has(key) ? { ...drafts.get(key), rev: 'draft-' + (draftVersions.get(key) || 0) } : reg.get(key),
      reg.epoch,
    )
}
function refreshList() {
  const key = $('search').value.toLowerCase().trim(),
    kind = $('category').value
  const live = reg.list()
  const items = new Map([...drafts.entries()])
  for (const a of [...reg.overrides(), ...live]) if (!items.has(a.id)) items.set(a.id, a)
  searchResults = Array.from(items.values()).filter((a) => {
    if (kind === 'drafts') {
      if (!drafts.has(a.id)) return false
    } else if (kind === 'edited') {
      if (!reg.get(a.id) || (built.has(a.id) && reg.get(a.id)?.rev === built.get(a.id).rev)) return false
    } else if (kind && a.kind !== kind) return false
    return !key || [a.name, a.id, a.family, a.kind, a.shape].join(' ').toLowerCase().includes(key)
  })
  if (key) {
    const score = (a) =>
      [a.name, a.id].some((v) => v?.toLowerCase() === key)
        ? 0
        : [a.name, a.id].some((v) => v?.toLowerCase().startsWith(key))
          ? 1
          : 2
    searchResults.sort((a, b) => score(a) - score(b))
  }
  $('libraryCount').textContent = searchResults.length.toLocaleString('en-AU') + ' designs'
  const old = $('list').scrollTop
  $('list').replaceChildren()
  limit = Math.max(60, Math.ceil((old + 800) / 55))
  listPage()
  $('list').scrollTop = old
}
$('category').onchange = $('search').oninput = () => {
  $('list').scrollTop = 0
  refreshList()
}
$('list').onclick = (e) => {
  const target = e.target.closest('[data-def]')
  if (target) {
    if (!approveLeavingData()) return
    const k = target.dataset.def
    setDef(drafts.get(k) || reg.get(k))
  }
  if (e.target.id === 'more') {
    limit += 60
    listPage()
  }
}
function validate() {
  if (!def.name?.trim()) throw Error('Give this design a name.')
  if (def.shape === 'custom' && !def.parts?.length) throw Error('An assembly needs at least one part.')
}
async function publish(fork, download = false) {
  if (isPublishing) return
  try {
    validate()
    isPublishing = true
    syncHead()
    saveDraft(true)
    const old = def.id
    const result = await reg.save(fork ? { ...def, name: def.name.slice(0, 113) + ' copy' } : def, { fork })
    close()
    if (!fork) {
      drafts.delete(old)
      try {
        localStorage.removeItem(prefix + old)
      } catch {}
      def = null
    }
    setDef(result)
    notify('Published ' + result.name + ' · revision ' + result.rev)
    if (download) await reg.download([result.id])
  } catch (e) {
    fail(e)
  } finally {
    isPublishing = false
    syncHead()
  }
}
function askPublish(download = false) {
  saveDraft(true)
  if (tab === 'data' && $('jsonSource') && $('jsonSource').value !== JSON.stringify(def, null, 2)) {
    notify('Apply the edited data first.')
    return
  }
  const stored = reg.get(def.id)
  const dirty = drafts.has(def.id)
  if (!dirty && download) {
    reg.download([def.id]).catch(fail)
    return
  }
  const stale = stored && stored.rev !== def.rev
  const changedType = stored && stored.kind !== def.kind
  show(
    'Publish design',
    '<p><b>' +
      h(def.name) +
      '</b> · ' +
      h(label(def.kind)) +
      '</p><p>' +
      (stale
        ? 'There is a newer version in TableVeil. Publish a separate copy or reload the current revision.'
        : changedType
          ? 'Changing the design type requires an independent copy. Existing uses will keep their original design.'
          : !stored
            ? 'Add this design to the library on this device.'
            : dirty
              ? 'All linked uses in this local library will receive the new design. Pinned versions stay unchanged.'
              : 'This design is already published. You can make an independent copy.') +
      '</p>' +
      (dirty && !stale && !changedType
        ? '<button id="commit" class="gold">' +
          (stored ? 'Update linked uses' : 'Add to library') +
          (download ? ' and export' : '') +
          '</button>'
        : '') +
      (stored ? '<button id="fork">Publish as copy' + (download ? ' and export' : '') + '</button>' : '') +
      '<button id="cancel">Cancel</button>',
  )
  if ($('commit')) $('commit').onclick = () => publish(false, download)
  if ($('fork')) $('fork').onclick = () => publish(true, download)
  $('cancel').onclick = close
}
$('save').onclick = () => askPublish()
// Editors represent a definition without mutating published objects.
const row = (...s) => '<div class="row">' + s.join('') + '</div>'
const group = (t, ...s) => '<div class="group"><h3>' + h(t) + '</h3>' + s.join('') + '</div>'
const btn = (key, n, c = '') => '<button data-action="' + key + '" class="' + c + '">' + h(n) + '</button>'
const text = (o, k, n, placeholder = '') =>
  '<label>' +
  h(n) +
  '<input type="text" data-field="' +
  k +
  '" maxlength="120" value="' +
  h(o[k]) +
  '" placeholder="' +
  h(placeholder) +
  '"></label>'
const select = (k, n, list, value) =>
  '<label>' + h(n) + '<select data-field="' + k + '">' + options(list, value) + '</select></label>'
const color = (o, k, n, defaultValue = '#d4a57b') =>
  '<label>' + h(n) + '<input data-field="' + k + '" type="color" value="' + h(o[k] || defaultValue) + '"></label>'
const check = (k, n, v) =>
  '<label class="check"><input type="checkbox" data-field="' +
  k +
  '" ' +
  (v ? 'checked' : '') +
  '>' +
  h(n) +
  '</label>'
const num = (k, n, v, low = -100, high = 100, step = 0.05) =>
  '<label>' +
  h(n) +
  '<input type="number" data-field="' +
  k +
  '" step="' +
  step +
  '" min="' +
  low +
  '" max="' +
  high +
  '" value="' +
  h(v ?? 0) +
  '"></label>'
const range = (k, n, v, low, high, step = 0.05) =>
  '<label>' +
  h(n) +
  '<span class="pairfield"><input type="range" aria-label="' +
  h(n) +
  '" data-field="' +
  k +
  '" step="' +
  step +
  '" min="' +
  low +
  '" max="' +
  high +
  '" value="' +
  h(v) +
  '"><input type="number" data-field="' +
  k +
  '" step="' +
  step +
  '" min="' +
  low +
  '" max="' +
  high +
  '" value="' +
  h(v) +
  '"></span></label>'
const xyz = (o, p = '') => row(...['x', 'y', 'z'].map((k) => num(p + k, k.toUpperCase(), o[k], -100, 100, 0.05)))
const angles = (o, p = '') =>
  row(...['rx', 'ry', 'rz'].map((k) => num(p + k, k[1].toUpperCase() + '°', o[k], -720, 720, 5)))
const items = (kind) => [
  ['none', 'None'],
  ...reg
    .list()
    .filter((a) => a.kind === kind && a.id !== def.id)
    .map((a) => [a.id, a.name]),
]
const nodes = () => [...(def.parts || []), ...(def.sockets || [])]
const node = () => nodes().find((a) => a.id === sel)
const isSocket = (n) => (def.sockets || []).includes(n)
const selNodes = () =>
  select(
    '$select',
    'Editing',
    nodes().map((a, i) => [
      a.id,
      (isSocket(a) ? 'Socket · ' : '') + (i + 1) + '  ' + (a.name || label(a.shape || 'Anchor')),
    ]),
    sel,
  )
const isActor = () => ['hero', 'monster', 'pose'].includes(def.kind)
const hasBase = () => !['terrain', 'effect', 'pose'].includes(def.kind)
const getDesign = (key, pin) => reg.get(key, pin)
function baseText(instance) {
  const { width, depth } = footprint(instance, getDesign)
  const auto = def.baseWidth === undefined && def.baseDepth === undefined
  return (auto ? 'Auto' : 'Custom') + ' · ' + width + ' × ' + depth + ' at current scale'
}
function designHtml() {
  const d = def,
    k = d.kind
  const shapes = [
    ...new Set(
      [
        ...catalogue.filter((a) => a.kind === k).map((a) => a.shape),
        !['effect', 'terrain'].includes(k) && 'custom',
        d.shape,
      ].filter(Boolean),
    ),
  ]
  let html =
    text(d, 'name', 'Design name') +
    row(
      select('kind', 'Type', types.includes(k) ? types : [k, ...types], k),
      select('shape', 'Base model', shapes, d.shape),
    ) +
    row(
      color(d, 'color', 'Base'),
      color(d, 'accent', 'Accent', '#deaf6f'),
      num('variant', 'Variant', d.variant ?? 0, 0, k === 'light' ? 19 : 9, 1),
    )
  if (d.shape === 'custom') html += '<p>Use Parts to change the geometry and colours of individual pieces.</p>'
  if (hasBase()) {
    const base = baseSize(d, getDesign)
    html += group(
      'Grid base',
      row(
        num('baseWidth', 'Width in grids', base.width, 0.125, 32, 0.125),
        num('baseDepth', 'Depth in grids', base.depth, 0.125, 32, 0.125),
      ),
      row(check('baseSolid', 'Blocks placement', base.solid), btn('autoBase', 'Auto size')),
      check('fixedBase', 'Keep base size when model scales', !!d.fixedBase),
      '<p><strong id="baseReadout">' +
        baseText(d) +
        '</strong><br>Base size accepts eighth-grid steps, from ⅛ to 32 grids. Quarter turns rotate the base. Blocking pieces warn the DM when bases overlap.</p>',
    )
  }
  if (isActor()) {
    html += group(
      'Appearance',
      row(color(d, 'skin', 'Skin', '#d59e75'), color(d, 'hair', 'Hair', '#4c2b1a')),
      row(select('body', 'Build', choices.body, d.body), select('head', 'Head', choices.head, d.head)),
      row(select('arms', 'Arms', choices.arms, d.arms), select('legs', 'Legs', choices.legs, d.legs)),
      row(select('face', 'Face', choices.face, d.face), select('pose', 'Pose', choices.pose, d.pose)),
      row(
        select('weapon', 'Weapon', items('weapon'), d.weapon),
        select('armour', 'Armour', items('armour'), d.armour),
      ),
      ...[
        ['heightScale', 'Height'],
        ['widthScale', 'Width'],
        ['headScale', 'Head size'],
        ['eyeSpacing', 'Eye spacing'],
        ['noseScale', 'Nose'],
      ].map(([f, n]) => range(f, n, d[f] ?? 1, 0.5, 1.6)),
    )
  }
  if (k === 'light')
    html += group(
      'Emission',
      row(check('on', 'Lit', d.on !== false), color(d, 'lightColor', 'Light colour', d.color)),
      range('intensity', 'Brightness', d.intensity ?? 1, 0, 5),
      range('range', 'Reach in grids', d.range ?? 4, 0.25, 30, 0.25),
      range('falloff', 'Falloff', d.falloff ?? 2, 0, 5, 0.1),
      range('spread', 'Beam spread (°)', d.spread ?? 360, 5, 360, 5),
    )
  if (k === 'terrain' || k === 'effect') {
    html += group(
      k === 'effect' ? 'Effect volume' : 'Surface',
      text(d, 'family', 'Material family'),
      k === 'terrain'
        ? row(check('liquid', 'Liquid', d.liquid), num('roughness', 'Roughness', d.roughness ?? 0.5, 0, 1))
        : range('density', 'Density', d.density ?? 0.5, 0, 1),
      range('speed', 'Speed', d.speed ?? 1, 0, 4),
      range('flow', 'Flow direction (°)', d.flow ?? 0, 0, 360, 5),
      k === 'effect'
        ? row(num('radius', 'Radius', d.radius ?? 2, 0.2, 8), num('height', 'Height', d.height ?? 2, 0.1, 8))
        : '',
      range('opacity', 'Opacity', d.opacity ?? 1, 0, 1),
      range('sightLoss', 'Sight attenuation', d.sightLoss ?? 0, 0, 1),
    )
  }
  if (!['terrain', 'effect'].includes(k))
    html += group(
      'Placement',
      text(d, 'family', 'Family'),
      check('blocker', 'Blocks sight', d.blocker ?? k === 'wall'),
    )
  html += group('Library', btn('download', 'Export this design'), btn('transfer', 'Manage files and revisions'))
  return html
}
function allowedParents(n, all) {
  return all.filter((a) => {
    let b = a
    const used = new Set()
    while (b && !used.has(b)) {
      if (b === n) return false
      used.add(b)
      b = all.find((x) => x.id === (b.parent || b.socket))
    }
    return true
  })
}
function partHtml() {
  if (['effect', 'terrain'].includes(def.kind))
    return '<p>Surfaces and effects use the terrain renderer. Edit the material and motion in Design. To add a separate model, create a prop and place it on this surface in TableVeil.</p>'
  const n = node()
  let html = row(btn('part', '+ Part', 'accent'), btn('socket', '+ Socket'), btn('link', '+ Asset'))
  if (!n)
    return (
      html +
      '<p>Add a primitive, attach any published model or create a named socket. A socket is a mount for another part. Its children follow its transforms.</p>'
    )
  const socket = isSocket(n)
  const valid = allowedParents(n, nodes())
  html += selNodes() + text({ '@name': n.name }, '@name', socket ? 'Socket name' : 'Part name')
  if (!socket) {
    if (n.asset)
      html += group(
        'Linked design',
        '<p>' + h(reg.get(n.asset)?.name ?? n.asset) + '</p>',
        row(num('@scale', 'Scale', n.scale ?? 1, 0.01, 10), btn('changeLink', 'Replace link')),
      )
    else
      html += row(
        select('@shape', 'Shape', choices.primitive, n.shape),
        color({ ['@color']: n.color }, '@color', 'Colour', def.color),
      )
  }
  html += select(
    '$parent',
    'Attached to',
    [
      ['', 'Model origin'],
      ...valid
        .filter((a) => !socket || !isSocket(a))
        .map((a) => [a.id, (isSocket(a) ? 'Socket · ' : '') + (a.name || a.id)]),
    ],
    n.parent || n.socket || '',
  )
  html += group(
    'Position · grid units',
    xyz(n, '@'),
    row(...['x', 'y', 'z'].map((k) => btn('-' + k, '−' + k.toUpperCase()))),
    row(...['x', 'y', 'z'].map((k) => btn('+' + k, '+' + k.toUpperCase()))),
  )
  if (!socket && !n.asset)
    html += group(
      'Dimensions',
      row(
        ...[
          ['w', 'Width'],
          ['h', 'Height'],
          ['d', 'Depth'],
        ].map(([k, l]) => num('@' + k, l, n[k] ?? 1, 0.01, 100)),
      ),
    )
  html += group('Rotation · degrees', angles(n, '@'))
  if (!socket)
    html += group(
      'Show this part',
      row(
        select('@state', 'State', [['', 'Any'], 'open', 'closed', 'on', 'off'], n.state),
        select('@pose', 'Pose', [['', 'Any'], ...choices.pose], n.pose),
      ),
    )
  html += row(btn('duplicate', 'Duplicate'), btn('remove', 'Remove', 'danger'))
  return html
}
function poseHtml() {
  if (['effect', 'terrain'].includes(def.kind))
    return '<p>These animations run continuously. Edit their speed and direction in Design.</p>'
  const d = def
  let html = group(
    'Default state',
    row(check('open', 'Open', d.open), check('on', 'Switched on', d.on !== false)),
    select('pose', 'Body pose', choices.pose, d.pose ?? 'stand'),
  )
  if (['door', 'gate', 'iron-gate', 'chest', 'bridge'].includes(d.shape) || d.angle != null) {
    html += check('$angle', 'Override opening angle', d.angle != null)
    if (d.angle != null) html += range('angle', 'Angle (°)', d.angle, 0, 120, 1)
  }
  if (!node())
    return (
      html +
      '<p>Open Parts to add movable components. You can then define different positions for each of their poses.</p>'
    )
  const n = node()
  const pose = n.poses?.[focusKey]
  const source = { ...n, ...pose }
  html += group(
    'Part animation',
    selNodes(),
    select(
      '$key',
      'Transform key',
      [['base', 'Base position'], 'open', 'closed', 'on', 'off', ...choices.pose],
      focusKey,
    ),
    '<p>' +
      (focusKey === 'base'
        ? 'Edits change the base transform.'
        : pose
          ? 'A transform override is stored for this key.'
          : 'Change an axis to create an override for this key.') +
      '</p>',
    xyz(source, ':'),
    angles(source, ':'),
    pose ? btn('clearPose', 'Remove transform override') : '',
    btn('poseTest', 'Preview selected key'),
  )
  html += '<p>Preview is temporary. Change the defaults above to publish a particular pose or state.</p>'
  return html
}
function rawHtml() {
  return (
    '<p>Inspect the complete design recipe. ID and revision are managed by the library. Edit data, then apply before switching tabs.</p><div id="readid">' +
    h(def.id) +
    ' · ' +
    (def.rev ? 'revision ' + def.rev : 'unpublished') +
    '</div><label>Definition<textarea id="jsonSource" spellcheck="false">' +
    h(JSON.stringify(def, null, 2)) +
    '</textarea></label>' +
    row(btn('applyData', 'Apply data', 'accent'), btn('format', 'Format')) +
    row(btn('download', 'Export'), btn('transfer', 'Import / export')) +
    btn('discard', 'Discard local draft', 'danger')
  )
}
function fields(top = false) {
  if (!def) return
  if (!node()) sel = nodes()[0]?.id || ''
  const y = $('tools').scrollTop
  $('tools').innerHTML =
    tab === 'design' ? designHtml() : tab === 'parts' ? partHtml() : tab === 'pose' ? poseHtml() : rawHtml()
  $('tools').scrollTop = top ? 0 : y
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab))
}
$('tabs').onclick = (e) => {
  const next = e.target.dataset.tab
  if (!next || next === tab) return
  if (!approveLeavingData()) return
  tab = next
  focusKey = 'base'
  fields(true)
  buildPreview()
}
function approveLeavingData() {
  let src = $('jsonSource')
  if (!src || src.value === JSON.stringify(def, null, 2)) return true
  try {
    if (j(JSON.parse(src.value)) === j(def)) return true
  } catch {}
  return confirm('Leave without applying the typed data?')
}
function applyField(k, v) {
  if (k === '$select') {
    sel = v
    focusKey = 'base'
    fields()
    buildPreview()
    return
  }
  if (k === '$key') {
    focusKey = v
    fields()
    buildPreview()
    return
  }
  const n = node()
  edit(
    () => {
      if (k === '$angle') {
        if (v) def.angle = def.open ? 90 : 0
        else delete def.angle
      } else if (k === '$parent') {
        delete n.socket
        delete n.parent
        if (v) n[isSocket(nodes().find((a) => a.id === v)) ? 'socket' : 'parent'] = v
      } else if (k[0] === '@') {
        if (v === '') delete n[k.slice(1)]
        else n[k.slice(1)] = v
      } else if (k[0] === ':') {
        let target = n
        if (focusKey !== 'base') {
          n.poses ??= {}
          target = n.poses[focusKey] ??= {}
        }
        target[k.slice(1)] = v
      } else if (k === 'kind') {
        def.kind = v
        if (!['custom', 'assembly'].includes(def.shape) || ['effect', 'terrain'].includes(v)) {
          const template = catalogue.find((d) => d.kind === v)
          def.shape = template?.shape || 'custom'
          def.family = template?.family || ''
        }
      } else {
        def[k] = v
        if (k === 'open' && def.angle != null) delete def.angle
        if (k === 'shape' && def.kind === 'terrain') def.liquid = ['water', 'lava', 'acid'].includes(v)
        if (k === 'shape' && ['prop', 'terrain', 'weapon', 'armour', 'light'].includes(def.kind))
          def.family = catalogue.find((a) => a.kind === def.kind && a.shape === v)?.family || 'Custom'
      }
    },
    {
      reset: ['kind', 'shape', 'baseWidth', 'baseDepth'].includes(k),
      inspector: ['kind', 'shape', 'open', '$angle', '$parent', '@shape'].includes(k),
    },
  )
}
let dragChange = null
$('tools').oninput = (e) => {
  const el = e.target,
    k = el.dataset.field
  if (!k || el.tagName === 'SELECT' || el.type === 'checkbox') return
  if (el.type === 'number' && (!el.value || !Number.isFinite(el.valueAsNumber))) return
  const numeric = ['range', 'number'].includes(el.type)
  let value = numeric ? Math.max(+el.min, Math.min(+el.max, el.valueAsNumber)) : el.value
  if (k === 'baseWidth' || k === 'baseDepth') value = Math.round(value * 8) / 8
  const last = dragChange === el ? undo.at(-1) : null
  const before = j(def)
  applyField(k, value)
  if (before !== j(def)) {
    if (last) undo.splice(-2, 1)
    dragChange = el
  }
  if (numeric)
    for (const other of $('tools').querySelectorAll('[data-field]'))
      if (other !== el && other.dataset.field === k) other.value = value
}
$('tools').onchange = (e) => {
  dragChange = null
  const el = e.target,
    k = el.dataset.field
  if (!k) return
  if (el.tagName === 'SELECT' || el.type === 'checkbox') applyField(k, el.type === 'checkbox' ? el.checked : el.value)
  else if (el.type === 'number') {
    if (!el.value || !Number.isFinite(el.valueAsNumber)) fields()
    else if (k === 'baseWidth' || k === 'baseDepth') el.value = def[k]
    else el.value = Math.max(+el.min, Math.min(+el.max, el.valueAsNumber))
  }
  saveDraft(true)
  refreshList()
}
function linkDialog(existing = false) {
  show(
    existing ? 'Replace linked design' : 'Link a published design',
    '<input id="query" placeholder="Search models and equipment" aria-label="Search models and equipment"><div id="hits"></div>',
  )
  const query = () => {
    const q = $('query').value.trim().toLowerCase()
    const items = reg
      .list()
      .filter(
        (a) =>
          a.id !== def.id &&
          !['terrain', 'effect'].includes(a.kind) &&
          [a.id, a.kind, a.name].join(' ').toLowerCase().includes(q),
      )
      .slice(0, 40)
    $('hits').innerHTML =
      items
        .map(
          (a) =>
            '<button class="libitem" data-pick="' +
            h(a.id) +
            '">' +
            h(a.name) +
            '<small>' +
            h(label(a.kind)) +
            '</small></button>',
        )
        .join('') || '<p>No matches</p>'
  }
  $('query').oninput = query
  query()
  $('hits').onclick = (e) => {
    const key = e.target.closest('[data-pick]')?.dataset.pick
    if (!key) return
    try {
      if (reg.resolve([key]).some((a) => a.id === def.id)) throw Error('This would create a circular reference.')
    } catch (err) {
      fail(err)
      return
    }
    close()
    if (existing) {
      edit(
        () => {
          node().asset = key
          node().name = reg.get(key).name
        },
        { inspector: true, reset: true },
      )
    } else addNode(false, { asset: key, name: reg.get(key).name, scale: 1 })
  }
}
function addNode(socket, o) {
  const k = socket ? 'sockets' : 'parts',
    newNode = { id: id(), x: 0, y: 0.5, z: 0, ...o }
  if (socket) {
    axis = true
    $('axis').setAttribute('aria-pressed', 'true')
  }
  edit(
    () => {
      ;(def[k] ??= []).push(newNode)
      sel = newNode.id
    },
    { reset: true, inspector: true },
  )
  $('tools').scrollTop = 0
}
$('tools').onclick = (e) => {
  const a = e.target.dataset.action
  if (!a) return
  if (a === 'autoBase')
    return edit(
      () => {
        delete def.baseWidth
        delete def.baseDepth
      },
      { inspector: true, reset: true },
    )
  const n = node()
  if (a === 'link' || a === 'changeLink') return linkDialog(a === 'changeLink')
  if (a === 'part')
    return addNode(false, { name: 'New part', shape: 'box', w: 0.4, h: 0.4, d: 0.4, color: '#e0a75c' })
  if (a === 'socket') return addNode(true, { name: 'New attachment' })
  if (a === 'duplicate')
    return addNode(isSocket(n), {
      ...copy(n),
      id: id(),
      name: (n.name || n.shape || 'Part').slice(0, 114) + ' copy',
      x: (n.x || 0) + 0.15,
    })
  if (a === 'remove') {
    if (nodes().some((o) => o.parent === sel || o.socket === sel)) return notify('Detach any child components first.')
    const k = isSocket(n) ? 'sockets' : 'parts'
    edit(
      () => {
        def[k] = def[k].filter((o) => o.id !== sel)
        sel = ''
      },
      { inspector: true },
    )
    return
  }
  if (/^[-+][xyz]$/.test(a)) {
    const k = a[1]
    edit(
      () => {
        n[k] = +((n[k] || 0) + (a[0] === '+' ? 0.05 : -0.05)).toFixed(4)
      },
      { inspector: true },
    )
    return
  }
  if (a === 'clearPose')
    return edit(
      () => {
        delete n.poses[focusKey]
      },
      { inspector: true },
    )
  if (a === 'poseTest') {
    buildPreview()
    notify(focusKey === 'base' ? 'Previewing the default settings' : 'Previewing ' + focusKey)
    return
  }
  if (a === 'transfer') return openPack()
  if (a === 'download') return askPublish(true)
  if (a === 'discard') {
    show(
      'Discard draft?',
      '<p>This removes this Studio draft and its local undo history. Published designs remain in the library.</p><button id="discardYes" class="danger">Discard draft</button>',
    )
    $('discardYes').onclick = () => {
      close()
      clearTimeout(draftTimer)
      const k = def.id
      drafts.delete(k)
      try {
        localStorage.removeItem(prefix + k)
      } catch {}
      def = null
      setDef(reg.get(k) || catalogue[0])
    }
    return
  }
  if (a === 'applyData' || a === 'format') {
    try {
      const d = JSON.parse($('jsonSource').value)
      if (a === 'format') {
        $('jsonSource').value = JSON.stringify(d, null, 2)
        return
      }
      if (d.id !== def.id || d.rev !== def.rev || j(d.lineage) !== j(def.lineage))
        throw Error('Use Publish as copy to change a registration ID. Revision history cannot be edited.')
      validateDefinition({ ...d, rev: d.rev ?? 1 })
      edit(() => (def = d), { reset: true, inspector: true })
      notify('Design data applied')
    } catch (err) {
      fail(err)
    }
  }
}
// A single scene keeps the phone GPU at rest between edits.
const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-2, 2, 2, -2, 0.01, 500)
const stage = $('surface')
let renderer,
  orbit,
  object,
  markers,
  grid,
  under,
  previewLight,
  box,
  diameter = 3,
  repaint = true,
  spinning = false,
  shadow,
  drag = null,
  selectedMarker = null
const V = (...a) => new T.Vector3(...a)
const rad = Math.PI / 180
const dispose = (o) =>
  o?.traverse((mesh) => {
    mesh.geometry?.dispose()
    for (let m of [mesh.material].flat()) m?.dispose()
  })
function localMatrix(n, instance = def, seen = new Set()) {
  if (seen.has(n) || !n) return object?.userData.poseMatrix?.clone() || new T.Matrix4()
  seen.add(n)
  const p = {
    ...n,
    ...n.poses?.[instance.pose || 'stand'],
    ...n.poses?.[instance.open ? 'open' : 'closed'],
    ...n.poses?.[instance.on === false ? 'off' : 'on'],
  }
  const parent = nodes().find((a) => a.id === (n.socket || n.parent))
  return localMatrix(parent, instance, seen).multiply(
    new T.Matrix4().compose(
      V(p.x || 0, p.y || 0, p.z || 0),
      new T.Quaternion().setFromEuler(new T.Euler((p.rx || 0) * rad, (p.ry || 0) * rad, (p.rz || 0) * rad)),
      V(1, 1, 1).multiplyScalar(p.scale ?? 1),
    ),
  )
}
function previewInstance() {
  const i = { ...def }
  if (tab === 'pose' && focusKey !== 'base') {
    if (['open', 'closed'].includes(focusKey)) {
      i.open = focusKey === 'open'
      i.angle = i.open ? 90 : 0
    } else if (['off', 'on'].includes(focusKey)) i.on = focusKey === 'on'
    else i.pose = focusKey
  }
  return i
}
function drawBase(instance) {
  if (!hasBase() || tab !== 'design' || !grid.visible) return
  const base = footprint(instance, getDesign)
  const { width, depth, x, z } = base
  const color = base.solid ? 0xfec270 : 0x87e0ca
  const surface = new T.Mesh(
    new T.PlaneGeometry(width, depth),
    new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, depthWrite: false, side: T.DoubleSide }),
  )
  surface.rotation.x = -Math.PI / 2
  surface.position.set(x, grid.position.y + 0.008, z)
  markers.add(surface)
  const points = []
  for (let i = 0; i < width; i++) points.push(V(i, 0, 0), V(i, 0, depth))
  for (let i = 0; i < depth; i++) points.push(V(0, 0, i), V(width, 0, i))
  points.push(V(width, 0, 0), V(width, 0, depth), V(0, 0, depth), V(width, 0, depth))
  const outline = new T.LineSegments(
    new T.BufferGeometry().setFromPoints(points),
    new T.LineBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }),
  )
  outline.position.set(x - width / 2, grid.position.y + 0.01, z - depth / 2)
  markers.add(outline)
}
function refreshMarkers(instance) {
  if (markers) {
    scene.remove(markers)
    dispose(markers)
  }
  markers = new T.Group()
  selectedMarker = null
  scene.add(markers)
  drawBase(instance)
  for (const n of nodes()) {
    const selected = (tab === 'parts' || tab === 'pose') && n === node()
    if (!selected && (!axis || !isSocket(n))) continue
    const where = localMatrix(n, instance)
    const p = V().setFromMatrixPosition(where)
    const dot = new T.Mesh(
      new T.OctahedronGeometry(diameter * (selected ? 0.032 : 0.025)),
      new T.MeshBasicMaterial({ color: selected ? 0xffcb7f : 0x67edd1, transparent: true, depthTest: false }),
    )
    dot.position.copy(p)
    dot.renderOrder = 2000
    markers.add(dot)
    if (selected) {
      selectedMarker = dot
      const axes = new T.AxesHelper(0.17 * diameter)
      axes.matrixAutoUpdate = false
      axes.matrix.copy(where)
      axes.material.depthTest = false
      axes.material.transparent = true
      axes.renderOrder = 1999
      markers.add(axes)
      if (!isSocket(n) && !n.asset) {
        const outline = new T.LineSegments(
          new T.EdgesGeometry(new T.BoxGeometry(n.w || 1, n.h || 1, n.d || 1)),
          new T.LineBasicMaterial({ color: 0xffcd6b, opacity: 0.85, transparent: true, depthTest: false }),
        )
        outline.matrixAutoUpdate = false
        outline.matrix.copy(where)
        outline.renderOrder = 1998
        markers.add(outline)
      }
    }
  }
}
function size() {
  if (!renderer) return
  let w = Math.max(1, stage.clientWidth),
    ht = Math.max(1, stage.clientHeight),
    aspect = w / ht
  renderer.setSize(w, ht, false)
  const half = diameter * (ht < 280 ? 1.03 : ht < 400 ? 0.86 : 0.72) * Math.max(1, 1 / aspect)
  camera.left = -half * aspect
  camera.right = half * aspect
  camera.top = half
  camera.bottom = -half
  camera.updateProjectionMatrix()
  repaint = true
}
function home(dir = V(4.65, 3.65, 7.9)) {
  if (!renderer || !box) return
  camera.zoom = 1
  orbit.target.copy(box.getCenter(V()))
  camera.position.copy(orbit.target).add(dir.normalize().multiplyScalar(Math.max(10, diameter * 3)))
  camera.far = Math.max(200, diameter * 10)
  camera.lookAt(orbit.target)
  orbit.update()
  size()
}
function buildPreview(reset = false) {
  if ($('baseReadout') && hasBase()) {
    $('baseReadout').textContent = baseText(def)
    const base = baseSize(def, getDesign)
    for (const [key, value] of [
      ['baseWidth', base.width],
      ['baseDepth', base.depth],
    ])
      if (def[key] === undefined) $('tools').querySelector('[data-field=' + key + ']').value = value
  }
  if (!renderer) return
  const old = object
  try {
    const instance = previewInstance()
    const ground = ['terrain', 'effect'].includes(def.kind)
    object = ground ? previewGround(def, instance) : model(def, instance, (key) => reg.get(key))
    if (old) {
      scene.remove(old)
      dispose(old)
    }
    scene.add(object)
    box = new T.Box3().setFromObject(object)
    if (box.isEmpty()) box = new T.Box3(V(-0.5, 0, -0.5), V(0.5, 1, 0.5))
    const dimensions = box.getSize(V())
    if (reset || diameter == null) {
      const base = hasBase() && tab === 'design' ? footprint(instance, getDesign) : null
      diameter = Math.max(
        0.125,
        base ? Math.hypot(base.width, base.depth) * 0.85 : 0,
        dimensions.y,
        dimensions.x,
        dimensions.z,
        Math.hypot(dimensions.x, dimensions.z) * 0.79,
      )
      home()
    }
    grid.position.y = Math.min(-0.008, box.min.y - 0.012)
    const centre = box.getCenter(V())
    shadow.scale.set(Math.max(0.05, dimensions.x) * 1.8, Math.max(0.05, dimensions.z) * 1.8, 1)
    shadow.position.set(centre.x, grid.position.y + 0.004, centre.z)
    shadow.visible = !ground
    previewLight.visible = def.kind === 'light' && instance.on !== false
    if (previewLight.visible) {
      previewLight.position.copy(centre).add(V(0.1, 0, 0.42 * dimensions.z))
      previewLight.intensity = def.intensity ?? 1
      previewLight.color.set(def.lightColor || def.color || '#ffda83')
      previewLight.distance = def.range ?? 4
      previewLight.decay = def.falloff ?? 2
    }
    refreshMarkers(instance)
    repaint = true
  } catch (e) {
    notify('Preview unavailable. ' + e.message)
    console.error(e)
  }
}
function initView() {
  try {
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  } catch (e) {
    stage.innerHTML =
      '<div class="fail">A WebGL 2 capable browser is needed for the 3D preview. You can still edit, import and export designs.</div>'
    return
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
  renderer.outputColorSpace = T.SRGBColorSpace
  stage.appendChild(renderer.domElement)
  orbit = new OrbitControls(camera, renderer.domElement)
  orbit.minZoom = 0.18
  orbit.maxZoom = 14
  orbit.autoRotateSpeed = 1.8
  orbit.addEventListener('change', () => {
    repaint = true
  })
  const hemi = new T.HemisphereLight(0xfff8ed, 0xa5bfbd, 1.56)
  const key = new T.DirectionalLight(0xffe2b6, 2.12)
  key.position.set(5, 8, 4)
  const rim = new T.DirectionalLight(0x9adae1, 1.7)
  rim.position.set(-3, 5, -6)
  previewLight = new T.PointLight(0xffeeab, 1.5, 4)
  scene.add(hemi, key, rim, previewLight)
  grid = new T.GridHelper(48, 48, 0x88a79d, 0x88a79d)
  grid.position.x = grid.position.z = 0.5
  grid.material.opacity = 0.25
  grid.material.transparent = true
  scene.add(grid)
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d'),
    grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, '#00140ee8')
  grad.addColorStop(0.36, '#031c18a0')
  grad.addColorStop(1, '#05171200')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  shadow = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), depthWrite: false, transparent: true, opacity: 0.84 }),
  )
  shadow.rotation.x = -Math.PI / 2
  scene.add(shadow)
  new ResizeObserver(size).observe(stage)
  size()
  const ray = new T.Raycaster()
  function setRay(evt) {
    const b = renderer.domElement.getBoundingClientRect()
    ray.setFromCamera(
      { x: (2 * (evt.clientX - b.left)) / b.width - 1, y: 1 - (2 * (evt.clientY - b.top)) / b.height },
      camera,
    )
  }
  function dragStart(e) {
    if (drag || !selectedMarker || tab !== 'parts' || e.button !== 0) return
    const p = selectedMarker.position.clone().project(camera),
      rect = stage.getBoundingClientRect()
    if (
      Math.hypot(
        rect.left + ((p.x + 1) * rect.width) / 2 - e.clientX,
        rect.top + ((1 - p.y) * rect.height) / 2 - e.clientY,
      ) > 21
    )
      return
    setRay(e)
    const n = node(),
      plane = new T.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(V()), selectedMarker.position)
    const start = ray.ray.intersectPlane(plane, V())
    if (!start) return
    const parent = nodes().find((v) => v.id === (n.parent || n.socket))
    drag = {
      pointer: e.pointerId,
      start,
      plane,
      offset: selectedMarker.position.clone().sub(start),
      before: copy(def),
      inverse: localMatrix(parent).invert(),
    }
    renderer.domElement.setPointerCapture(e.pointerId)
    orbit.enabled = false
    e.stopImmediatePropagation()
    e.preventDefault()
  }
  function dragMove(e) {
    if (!drag || e.pointerId !== drag.pointer) return
    setRay(e)
    const p = ray.ray.intersectPlane(drag.plane, V())
    if (!p) return
    p.add(drag.offset).applyMatrix4(drag.inverse)
    const n = node()
    for (const k of ['x', 'y', 'z']) n[k] = Math.round(p[k] * 100) / 100
    buildPreview()
  }
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.pointer) return
    if (e.type === 'pointercancel') def = drag.before
    else if (j(def) !== j(drag.before)) {
      undo.push(drag.before)
      redo = []
    }
    drag = null
    orbit.enabled = true
    saveDraft(true)
    syncHead()
    buildPreview()
    fields()
  }
  renderer.domElement.addEventListener('pointerdown', dragStart, true)
  renderer.domElement.addEventListener('pointermove', dragMove, true)
  for (const e of ['pointerup', 'pointercancel', 'lostpointercapture'])
    renderer.domElement.addEventListener(e, endDrag, true)
  $('spin').onclick = () => {
    spinning = !spinning
    orbit.autoRotate = spinning
    $('spin').setAttribute('aria-pressed', spinning)
  }
  $('grid').onclick = () => {
    grid.visible = !grid.visible
    refreshMarkers(previewInstance())
    $('grid').setAttribute('aria-pressed', grid.visible)
    repaint = true
  }
  $('axis').onclick = () => {
    axis = !axis
    $('axis').setAttribute('aria-pressed', axis)
    refreshMarkers(previewInstance())
    repaint = true
    if (!def.sockets?.length && axis) notify('Add a socket in Parts to see its anchor.')
  }
  $('above').onclick = () => home(V(0, 10, 0.001))
  $('front').onclick = () => home(V(0, 0.001, 10))
  $('home').onclick = () => home()
  for (const [key, mul] of [
    ['minus', 0.8],
    ['plus', 1.25],
  ])
    $(key).onclick = () => {
      camera.zoom = Math.min(14, Math.max(0.18, camera.zoom * mul))
      camera.updateProjectionMatrix()
      repaint = true
    }
  let lastTime = 0
  function animate(t) {
    requestAnimationFrame(animate)
    if (document.hidden) return
    const dt = Math.min(0.1, (t - lastTime) * 0.001)
    if (!repaint && dt < 0.03) return
    lastTime = t
    if (spinning) orbit.update(dt)
    if (object?.userData.tick) {
      object.userData.tick(t * 0.001)
      repaint = true
    }
    if (repaint) {
      renderer.render(scene, camera)
      repaint = false
    }
  }
  requestAnimationFrame(animate)
}
$('grip').onpointerdown = (e) => {
  const grip = e.currentTarget
  grip.setPointerCapture(e.pointerId)
  const start = $('view').offsetHeight,
    sy = e.clientY
  grip.onpointermove = (ev) =>
    document.documentElement.style.setProperty(
      '--scene',
      Math.min(document.querySelector('main').offsetHeight - 165, Math.max(155, start + ev.clientY - sy)) + 'px',
    )
  grip.onlostpointercapture = () => (grip.onpointermove = null)
}
window.addEventListener('resize', () => {
  if (parseFloat(document.documentElement.style.getPropertyValue('--scene')) > innerHeight - 195)
    document.documentElement.style.removeProperty('--scene')
})
window.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return
  if (e.key === 'Escape') $('library').classList.remove('open')
  if (!(e.ctrlKey || e.metaKey)) return
  if (e.key.toLowerCase() === 's') {
    e.preventDefault()
    askPublish()
    return
  }
  if (e.target.matches('textarea,input[type=text],input[type=search]')) return
  if (e.key.toLowerCase() === 'z') {
    e.preventDefault()
    $(e.shiftKey ? 'redo' : 'undo').click()
  }
  if (e.key.toLowerCase() === 'y') {
    e.preventDefault()
    $('redo').click()
  }
})
window.addEventListener('pagehide', () => {
  if (def) saveDraft(true)
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && def) saveDraft(true)
})
async function boot() {
  await reg.ready
  readDrafts()
  initView()
  const params = new URLSearchParams(location.search),
    key = params.get('asset') || loadLocal(activeKey)
  setDef(drafts.get(key) || reg.get(key) || beacon())
  reg.onchange = (ids) => {
    if (isPublishing) return
    const latest = reg.get(def.id)
    if (ids.includes(def.id) && latest && !drafts.has(def.id) && !undo.length) {
      def = null
      setDef(latest)
      notify('The library has a new revision.')
    } else {
      refreshList()
      buildPreview()
      syncHead()
    }
  }
  window.studioReady = true
  if (reg.storageError) notify(reg.storageError, 9000)
}
boot().catch((e) => {
  $('fatal').hidden = false
  $('fatal').textContent = 'Studio failed to start. ' + e.message
  console.error(e)
})
