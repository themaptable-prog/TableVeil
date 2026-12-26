import { binding, axis } from './bindings.js'
import { mappingPanel, startMapping, editMapping, detectInput } from './control-editor.js'
import { bearingTargets } from './bearings.js'
import { daylight, moonPreview, lunarDay } from './horizon.js'
import { floorsFor, nearestFloor, roomHeight, hideAbove } from './floors.js'
import { Organiser } from './organiser.js'
import { captureSightings } from './encounter.js'
import { cutDefaults, layerStops, sliceWorld, strata } from './strata.js'
import { cutRadius } from './cutaway.js'
import { verticalScreen } from './navigation.js'
import { cameraButton, cameraTools, bindCameraKey } from './camera-tools.js'
import { ages as dragonAges } from './fauna.js'
import { openWorldEditor } from './world-editor.js'
import { createAtlas, atlasRoster, atlasPatch, atlasEditCopy, atlasWindow, sampleAtlas } from './atlas.js'
import { loadWorld, worldSummary, assetImpact } from './storage.js'
import { CoverLayers, paintCover, coverLabel } from './covers.js'
import {
  followAnchors,
  anchorChoices,
  waterChoices,
  bedAt,
  waterTarget,
  verticalSpan,
  setAnchor,
  moveWithAnchor,
  landing,
  altitudeEdit,
  heightSummary,
} from './depth.js'
import { snapBase } from './footprints.js'
import { baseSize, footprint, fitFootprint, footprintIndex } from './footprints.js'
import { lobbyMarkup } from './lobby.js'
import { rectangle, joinedFaces, strokeTiles, facingDial } from './map-tools.js'
import { heading, SpinLimiter } from './spin.js'
import { catalogue, choices } from './models.js'
import { Registry, openRegistry } from './registry.js'
import { loadWorlds, saveWorld, deleteWorld, previousWorld, exportWorld, importWorld } from './storage.js'
import {
  createWorld,
  largeWorldIndex,
  validBounds,
  lowerBound,
  upperBound,
  supportingSurface,
  copy,
  uid,
  dist,
  patch,
  inverse,
  difference,
  sightWorld,
  surfacePath,
  ground,
  floor,
  arenas,
  same,
} from './world.js'
import { createView } from './view.js'
import { Session, visiblePoint } from './sync.js'
import { icon as I } from './icons.js'
import { openInstall, setSessionActive, VERSION } from './pwa.js'

const $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
    ),
  title = (s) =>
    String(s)
      .replace(/[-_]/g, ' ')
      .replace(/^./, (c) => c.toUpperCase()),
  num = (x) => Math.round(x * 100) / 100
const panel = $('panel'),
  hud = $('hud'),
  curtain = $('curtain')
let notice
function note(text) {
  $('notice').textContent = text
  clearTimeout(notice)
  notice = setTimeout(() => ($('notice').textContent = ''), 3400)
}
window.addEventListener('unhandledrejection', (e) => {
  note(e.reason?.message || 'Could not finish that action.')
  console.error(e.reason)
  if ($('boot')) $('boot').querySelector('p').textContent = e.reason?.message || 'Could not start.'
})
const btn = (a, ic, label = '', cls = '', tip = '') =>
    '<button type="button" data-a="' +
    esc(a) +
    '" class="' +
    cls +
    (!label ? ' icon' : '') +
    '" title="' +
    esc(tip || label || a) +
    '" aria-label="' +
    esc(tip || label || a) +
    '">' +
    (ic ? I(ic) : '') +
    (label ? '<span>' + esc(label) + '</span>' : '') +
    '</button>',
  ib = (a, ic, tip, cls = '') => btn(a, ic, '', cls, tip),
  full = (a, ic, label, desc = '', cl = '') =>
    '<button data-a="' +
    esc(a) +
    '" class="full ' +
    cl +
    '">' +
    I(ic, 21) +
    '<span>' +
    esc(label) +
    (desc ? '<small>' + esc(desc) + '</small>' : '') +
    '</span>' +
    I('chevron-right', 16) +
    '</button>',
  row = (...arr) => '<div class="row">' + arr.join('') + '</div>',
  sub = (t) => '<div class="sub">' + esc(t) + '</div>',
  hint = (t) => '<p class="hint">' + esc(t) + '</p>',
  grid = (list, n = 2) => '<div class="grid ' + (n === 3 ? 'three' : '') + '">' + list.join('') + '</div>',
  range = (field, name, v, min, max, step = 1) =>
    '<label class="range">' +
    esc(name) +
    '<output>' +
    num(v) +
    '</output><input type="range" data-f="' +
    esc(field) +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" value="' +
    v +
    '"></label>',
  field = (f, name, val, type = 'text') =>
    '<label class="field">' +
    esc(name) +
    '<input type="' +
    type +
    '" maxlength="56" data-f="' +
    esc(f) +
    '" value="' +
    esc(val) +
    '"></label>',
  select = (f, name, values, val) =>
    '<label class="field">' +
    esc(name) +
    '<select data-f="' +
    esc(f) +
    '">' +
    values
      .map((a) => {
        let [v, t] = Array.isArray(a) ? a : [a, title(a)]
        return '<option value="' + esc(v) + '" ' + (v === val ? 'selected' : '') + '>' + esc(t) + '</option>'
      })
      .join('') +
    '</select></label>',
  tag = (b) => (b ? 'sel' : ''),
  sep = '<div class="sep"></div>',
  line = '<div class="line"></div>'
let registry = new Registry(catalogue),
  get = (id, rev) => registry.get(id, rev)
let editor = null,
  panTimer,
  worldSource = null,
  worldOps = null
let worlds = await loadWorlds(true)
await registry.ready
let local = worlds[0] || createWorld(),
  base = local,
  edited = null,
  rendered = base,
  shown = base
let mode = 'Move',
  sheet = '',
  tool = 'select',
  selected = null,
  party = 'party',
  cells = [],
  anchor = null,
  face = 'top',
  viewFloor = null,
  clip = null,
  stamp = null,
  asset = 'tree',
  paint = 'grass',
  step = 0.25,
  corner = 0,
  flow = 0,
  privatePlace = false,
  kind = 'prop',
  search = '',
  family = '',
  page = 0,
  who = null
let pan = true,
  live = true,
  undo = [],
  redo = [],
  draftUndo = [],
  draftRedo = [],
  guestID = null,
  guestSent = false,
  ghostMark = null,
  markerType = 'Move',
  lift = 0,
  display = '',
  hiddenHud = false,
  driving = false,
  lockCode = '',
  locked = false,
  homeOnJoin = false,
  size = 17,
  epoch = 1
let opts = {
    grid: 0.27,
    waterView: 'above',
    waterClarity: 0.65,
    panFirst: true,
    showMarkers: true,
    background: 'auto',
    turnBearing: true,
    selectionBearing: true,
    creatureBearings: 'off',
    watchedCharacters: {},
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    work: false,
    cursor: false,
    cut: true,
    cutArea: 4,
    ...cutDefaults,
    instantDrag: false,
    names: true,
    highlights: [],
    quality: 'auto',
  },
  fav = [],
  recent = []
try {
  let u = JSON.parse(localStorage.getItem('tableveil.prefs') || '{}')
  Object.assign(opts, u.opts || {})
  fav = u.fav || []
  recent = u.recent || []
} catch {}
const detailOptions = [
  ['auto', 'Auto'],
  ['ultra', 'Ultra Low'],
  ['low', 'Low'],
  ['balanced', 'Balanced'],
  ['high', 'High'],
]
function detailControl() {
  return select('quality', '3D detail', detailOptions, opts.quality)
}
function prefs() {
  try {
    localStorage.setItem('tableveil.prefs', JSON.stringify({ opts, fav, recent }))
  } catch {}
}
const view = createView(
  $('map'),
  tap,
  (v) => {
    if (driving && can('tv')) session.camera(v)
    scheduleTravel(v)
  },
  sculptBy,
  adjustLift,
  {
    elevate: (i, y) => {
      const current = item()
      if (
        !mayEdit() ||
        mode === 'Play' ||
        !can('move') ||
        current?.id !== i.id ||
        dist(i, current) > 0.001 ||
        (isStructure(i) && mode !== 'Build')
      )
        return
      updateItem(altitudeEdit(current, y, shown), 'Change elevation', i.id)
    },
    altitudePanel: (i) => {
      if (!mayEdit() || mode === 'Play' || !can('move') || item()?.id !== i.id) return
      openSheet('inspect')
      panel.querySelector('[data-f=anchorMode]')?.scrollIntoView({ block: 'center' })
    },
    enabled: () => !onStage && curtain.hidden && !editor,
    canKey: () => !sheet && !document.querySelector('dialog[open], #tv-portraits'),
    browse: () =>
      !onStage &&
      curtain.hidden &&
      (frozen() ||
        display ||
        hiddenHud ||
        role() === 'table' ||
        (mode !== 'Build' && tool === 'select' && !multi && !queue && !painting && !ghostMark)),
    menu: cameraMenu,
    shortcut: (action) => {
      if (display || locked || role() === 'table') return
      if (action === 'remove' && (!item() || mode === 'Play')) return
      if (action === 'cancel') return run(hiddenHud ? 'ui' : 'stop')
      if (action === 'lockToggle') return run($('map').dataset.mode === 'pin' ? 'focusUnlock' : 'focusLock')
      run(action)
    },
    wants: () => pointerActions.wants(),
    begin: (...args) => pointerActions.begin(...args),
    move: (...args) => pointerActions.move(...args),
    end: (...args) => pointerActions.end(...args),
    cancel: (...args) => pointerActions.cancel(...args),
    hover: traceTarget,
  },
)
pan = opts.panFirst !== false
view.pan(pan)
// Old preferences saved every default, including the previous 1× mouse gain.
if (opts.camera?.wheelGain == null && opts.camera?.mouseGain === 1) delete opts.camera.mouseGain
opts.camera = view.navigation(opts.camera)
const session = new Session(registry, {
  world: () => local,
  saveEncounter: persist,
  commit,
  changed: sessionChanged,
  closed: sessionClosed,
  note,
  camera: (v) => {
    if (role() === 'table') view.setCam(v)
  },
})
const link = session.link,
  role = () => inactiveView?.role || session.me?.role || 'host',
  host = () => role() === 'host',
  dm = () => ['host', 'dm'].includes(role()),
  can = (k) => host() || !!(role() === 'dm' && session.me?.caps?.[k]),
  pcs = () => rendered.items.filter((i) => i.role === 'pc' && !i.private && !i.hidden),
  item = () => rendered.items.find((i) => i.id === selected),
  nameOf = (i) => i?.name || get(i?.asset)?.name || 'Piece',
  pos = (i) => ({ x: i.x, y: i.y, z: i.z }),
  selectedCells = () => {
    if (!cells.length) return []
    const ids = new Set(cells)
    return rendered.cells.filter((c) => ids.has(c.id))
  }
setSessionActive(() => link.mode !== 'idle')
// Home and read-only exploration are device states. A disconnected guest never
// falls through to their private DM editor while looking at a shared projection.
let onStage = true,
  inactiveView = null,
  lastSession = null,
  arrival = '',
  activePick = null
let lastStatus = 'active',
  requestsCount = 0,
  closingToHome = false
const frozen = () => !!inactiveView || session.status !== 'active'
const mayEdit = () => !onStage && !frozen() && !display && !locked
const lobby = $('lobby')
// Highlighting a portrait does not arm placement, change the viewing PC,
// or drag another user's camera. Only explicit focus/edit actions do more.
const organiser = new Organiser({
  get,
  nameOf,
  note,
  host,
  can,
  act,
  updateItem,
  context: () => ({
    session,
    local,
    base,
    shown,
    rendered,
    party,
    mode,
    display,
    role: role(),
    dm: dm(),
    host: host(),
    frozen: frozen(),
    quality: opts.quality,
    restricted: !!display || mode === 'Play',
    covered: !!sheet,
    disabled:
      onStage ||
      !!editor ||
      hiddenHud ||
      !!inactiveView ||
      !!(session.me && !session.remote) ||
      display === 'unlock' ||
      !!((display || role() === 'table') && session.blackout) ||
      shown.id === 'lobby',
    epoch: epoch + session.assetEpoch,
    mapId: display ? null : activePick?.itemId || selected,
  }),
  assigned: (i) => Array.from(session.members.values()).some((m) => m.pc === i.id),
  visible: (eye) => new Set(sightWorld(rendered, get, eye || 'party', null, 'actors').items.map((i) => i.id)),
  mark: markAndShow,
  snap: () => view.snap(),
  restore: (v) => view.setCam(v),
  release: () => view.release(),
  follow: (i) => {
    if (shown.items.some((a) => a.id === i.id)) view.look(i, null, true)
  },
  focus: (i) => {
    const row = shown.items.find((a) => a.id === i.id)
    if (row) return lookAtPiece(row)
    if (fullDirectory() && !queue) {
      distantId = i.id
      focusActive()
    }
  },
  inspect: (i) => editActor(i, 'inspect'),
  move: (i) => editActor(i, 'move'),
  groupMove: (ids) => {
    if (!fullDirectory() || !can('move') || queue) return note('Finish your move sequence first.')
    if (!ids.length || ids.some((id) => !shown.items.some((a) => a.id === id)))
      return note('Select pieces in the loaded area.')
    organiser.level = 0
    resetTools()
    multi = true
    order = ids
    beginQueue()
  },
})
function editActor(i, action) {
  if (!fullDirectory() || queue || !can('move')) return note('Finish your move sequence first.')
  organiser.level = 0
  resetTools()
  pickPiece(i)
  if (action === 'inspect') openSheet('inspect')
  else run('move')
}
function drawLobby() {
  lobby.innerHTML = lobbyMarkup(local, worlds, lastSession, arrival, largeWorldIndex, detailControl())
}
function stageVisible(state) {
  if (state) organiser.reset()
  if (state) {
    clearDepth()
    floorPeek.hidden = depthRail.hidden = true
  }
  onStage = state
  $('app').classList.toggle('on-stage', state)
  lobby.hidden = !state
  if (state) {
    view.clear()
    setHud('')
    drawLobby()
    lobby.scrollTop = 0
  } else {
    lobby.replaceChildren()
  }
}
function enterWorld() {
  if (!onStage || session.me || locked) return
  stageVisible(false)
  reset()
  live = true
  mode = 'Move'
  base = local
  refresh()
  frameLocal()
}
function returnHome() {
  if (locked || display) return
  if (edited && !confirm('Discard this draft and return home?')) return
  if (link.mode !== 'idle') {
    if (
      !confirm(
        host() ? 'End this session for everyone and return home?' : 'Leave this session and return home?',
      )
    )
      return
    closingToHome = true
    return link.close()
  }
  if (session.paused) session.setPaused(false)
  goHome()
}
function goHome() {
  editor?.close()
  clearTimeout(panTimer)
  layers.clear()
  coverName = ''
  coverKind = 'auto'
  if (inactiveView) {
    registry.release()
    epoch++
  }
  inactiveView = null
  if (document.getElementById('tv-portraits')) import('./portraits.js').then((m) => m.closePortrait())
  reset()
  cleanDraft()
  conflict = null
  guestID = null
  guestSent = false
  live = true
  driving = false
  hiddenHud = false
  homeOnJoin = false
  mode = 'Move'
  base = rendered = shown = local
  lastStatus = 'active'
  requestsCount = 0
  curtain.hidden = true
  curtain.replaceChildren()
  stageVisible(true)
}
function sessionClosed(data) {
  editor?.close()
  if (data.role === 'host' && !closingToHome) return
  closingToHome = false
  if (locked) return
  lastSession = data.world ? data : null
  arrival = data.voluntary
    ? ''
    : data.revoked
      ? 'Your access to the session ended.'
      : data.reason || 'Session ended.'
  goHome()
}
function exploreLast() {
  if (!lastSession?.world || !onStage || link.mode !== 'idle') return
  const defs = [],
    pins = []
  for (const [k, v] of lastSession.definitions || []) (k.startsWith('pin:') ? pins : defs).push(v)
  registry.adopt(defs, pins)
  epoch++
  inactiveView = lastSession
  base = rendered = shown = inactiveView.world
  stageVisible(false)
  reset()
  mode = 'Play'
  live = true
  party = inactiveView.seat?.pc || 'party'
  refresh()
  const centre = shown.items.find((i) => i.id === party) || shown.items.find((i) => i.role === 'pc')
  if (centre) view.look(centre, 12)
  else frameLocal()
}
function changeStatus() {
  if (session.status !== lastStatus) {
    lastStatus = session.status
    // Cancel staged input before any captured pointer can commit on release.
    if (frozen()) {
      const priorParty = party,
        handing = display
      liftDrag = sideDrag = null
      driving = false
      hiddenHud = false
      resetTools()
      tool = 'select'
      selected = null
      cells = []
      anchor = anchorSurface = null
      ghostMark = null
      stamp = null
      who = null
      dragSculpt = false
      party = priorParty
      display = handing
      closeSheet()
      if ($('tv-portraits')) import('./portraits.js').then((m) => m.closePortrait())
    } else {
      closeSheet()
      if (!inactiveView) note('Session active')
    }
  }
  if (session.pauseRequests.length > requestsCount && dm() && !display && !locked)
    note((session.pauseRequests.at(-1)?.name || 'Player') + ' requested a pause.')
  requestsCount = session.pauseRequests.length
}
function pauseTools() {
  const asks = session.pauseRequests
  return (
    '<div class="pause-panel">' +
    '<div class="status-copy"><i></i><b>Session active</b></div>' +
    (dm()
      ? btn('pause', null, 'Pause session')
      : role() === 'player'
        ? btn('askpause', 'bell', asks.length ? 'Pause requested' : 'Request pause', tag(asks.length))
        : '') +
    '</div>' +
    (dm()
      ? asks
          .map(
            (p) =>
              '<div class="pause-panel"><span>' +
              esc(p.name) +
              ' asked to pause</span>' +
              ib('declinePause:' + p.id, 'x', 'Dismiss request') +
              '</div>',
          )
          .join('')
      : '')
  )
}
function waterAction() {
  if (!shown?.cells.some((c) => c.liquid)) return ''
  return ib(
    'waterView',
    'waves',
    (waterChoices.find(([k]) => k === opts.waterView)?.[1] || 'Above water') + ' · Switch water view',
    tag(opts.waterView !== 'above'),
  )
}
function changeWater(mode) {
  opts.waterView = mode
  prefs()
  refresh()
  note(waterChoices.find(([k]) => k === mode)?.[1] || 'Above water')
}
function heightPanel(i) {
  if (!i || !can('move') || (isStructure(i) && mode !== 'Build')) return ''
  const s = verticalSpan(i, shown)
  const key = i.anchorMode || 'ground'
  const input = (field, name, value, min = -5000, max = 5000, step = 0.125) =>
    '<label class="field" style="grid-template-columns:minmax(0,1fr);gap:4px">' +
    name +
    '<input type="number" data-f="' +
    field +
    '" step="' +
    step +
    '" min="' +
    min +
    '" max="' +
    max +
    '" value="' +
    +value.toFixed(3) +
    '"></label>'
  const relative = ['depth', 'clearance', 'ceiling'].includes(key)
  return (
    sub('Height · ' + heightSummary(i, shown)) +
    select('anchorMode', 'Anchor', anchorChoices, key) +
    row(
      input('altitude', 'Altitude', i.y),
      relative
        ? input(
            'offsetY',
            key === 'depth' ? 'Depth' : key === 'ceiling' ? 'Drop' : 'Clearance',
            Math.abs(i.offsetY || 0),
            0,
          )
        : '',
    ) +
    (s.liquid
      ? row(
          btn('waterView', 'waves', waterChoices.find(([k]) => k === opts.waterView)?.[1] || 'Above water'),
          btn('levelSnap:surface', 'arrow-up', 'Surface'),
          btn('levelSnap:bed', 'arrow-down', 'Bed'),
        )
      : '') +
    row(
      input('fallTime', 'Fall time (s)', i.fallTime ?? 1, 0.2, 8, 0.1),
      btn('landNow', 'arrow-down-to-line', 'Fall to support'),
    ) +
    hint('Altitude is in grids. Drag Height beside the turn dial, or tap it to return here.')
  )
}
function changeAnchor(i, key, offset) {
  if (!i || !mayEdit() || !can('move') || mode === 'Play' || (isStructure(i) && mode !== 'Build')) return
  const value = setAnchor(i, key, shown, offset)
  if (value) updateItem(value, 'Set height anchor')
  else
    note(
      key === 'ceiling'
        ? 'Select a piece under a ceiling.'
        : key === 'ground' || key === 'clearance'
          ? 'There is no floor here.'
          : 'Choose a piece in or above liquid.',
    )
  reopen()
}
function pickRow() {
  if (!activePick) return null
  return activePick.itemId
    ? shown.items.find((i) => i.id === activePick.itemId)
    : shown.cells.find((c) => c.id === activePick.cellId)
}
function syncPick() {
  if (!activePick) return
  const r = pickRow()
  if (!r || display || activePick.world !== shown.id) {
    activePick = null
    return
  }
  if (r.asset) Object.assign(activePick, pos(r))
  else if (activePick.face === 'top') {
    if (r.openTop) {
      activePick = null
      return
    }
    activePick.y = r.liquid && activePick.bed ? bedAt(r, activePick.x, activePick.z) : supportingSurface(r)
  } else if (activePick.face === 'bottom') {
    if (r.openBottom) {
      activePick = null
      return
    }
    activePick.y = lowerBound(r)
  } else if (activePick.y < lowerBound(r) || activePick.y > upperBound(r) + 1) activePick = null
}
function rememberPick(t) {
  if (!t?.cell && !t?.item) {
    activePick = null
    return
  }
  const r = t.item || t.cell,
    face = t.face || 'top'
  activePick = { ...pos(r), world: shown.id }
  if (t.item) activePick.itemId = r.id
  else {
    activePick.cellId = r.id
    activePick.face = face
    activePick.bed = !!(
      face === 'top' &&
      r.liquid &&
      (t.liquid === false || r.hideWater || opts.waterView !== 'above')
    )
    if (!['top', 'bottom'].includes(face) && t.point) {
      activePick.x = t.point.x
      activePick.z = t.point.z
    }
    activePick.y =
      face === 'bottom'
        ? lowerBound(r)
        : face === 'top'
          ? activePick.bed
            ? bedAt(r)
            : supportingSurface(r)
          : (t.point?.y ?? t.y ?? r.y)
    if (!Number.isFinite(activePick.y)) activePick.y = r.y
  }
}
function pickDescription() {
  const r = pickRow()
  if (!r) return ''
  if (r.asset) {
    const d = get(r.asset, r.pin)
    const states = [nameOf(r)]
    if (r.open != null || opens(d)) states.push((r.open ?? d?.open) ? 'Open' : 'Closed')
    if (r.on != null || ['effect', 'light'].includes(d?.kind)) states.push(r.on === false ? 'Off' : 'On')
    if (r.pose || ['hero', 'monster'].includes(d?.kind)) states.push(title(r.pose || d?.pose || 'stand'))
    if (r.anchorMode || verticalSpan(r, shown).liquid) states.push(heightSummary(r, shown))
    else states.push('Height ' + num(r.y))
    states.push(num(r.rot || 0) + '°')
    const size = footprint(r, get)
    states.push(size.width + ' × ' + size.depth)
    return states.join(' · ')
  }
  const bed = r.liquid && activePick.face === 'top' && activePick.bed
  const id =
    (!bed && r.liquid && activePick.face === 'top' && r.liquid) || r.faces?.[activePick.face] || r.mat
  return (
    (get(id)?.name || 'Surface') +
    ' · ' +
    (bed
      ? 'Bed · Depth ' + num(r.level - activePick.y)
      : faces.find((f) => f[0] === activePick.face)?.[1] || 'Surface') +
    ' · Height ' +
    num(activePick.y)
  )
}
function pickText() {
  const from = shown.items.find((i) => i.id === (session.assigned || inactiveView?.seat?.pc || party))
  const delta = from ? dist(from, activePick) : 0
  return pickDescription() + (delta > 0.01 ? ' · ' + num(delta * shown.unit) + ' ft' : '')
}
function markLast() {
  syncPick()
  const hero = ownHero()
  if (!activePick || !hero || frozen() || display || onStage)
    return note('Select a visible point and a hero first.')
  if (dm()) {
    const known = sightWorld(rendered, get, hero.id)
    if (
      !(activePick.itemId
        ? known.items.some((i) => i.id === activePick.itemId)
        : known.cells.some((c) => c.id === activePick.cellId))
    )
      return note('That point is outside this character’s sight.')
    party = hero.id
  }
  const at = pos(activePick)
  selected = hero.id
  tool = 'marker'
  markerType = 'Attention'
  ghostMark = {
    id: uid(),
    type: markerType,
    pc: hero.id,
    start: pos(hero),
    target: { ...at },
    anchor: { ...at },
    sender: nameOf(hero),
  }
  lift = 0
  view.trace()
  refresh()
  openSheet('aim')
}
function frozenHud() {
  const paused = session.paused && !inactiveView
  const status = paused ? 'Paused' : 'Inactive'
  const by = paused ? session.pausedBy : ''
  const extra = paused
    ? (by ? 'By ' + by + ' · ' : '') + 'Explore only'
    : inactiveView
      ? 'Last shared view'
      : 'Connection interrupted'
  return (
    '<div class="float frozen-info"><i></i><span><b>' +
    status +
    '</b><small>' +
    esc(extra) +
    '</small></span>' +
    (paused && dm() && !display && !locked ? btn('resume', 'play', 'Resume', 'gold') : '') +
    ib('backstage', 'house', 'Home') +
    '</div>' +
    '<div class="rightbar float">' +
    cameraCluster() +
    layerButton() +
    waterAction() +
    ib('markersVisible', opts.showMarkers ? 'flag' : 'eye-off', 'Toggle markers', tag(!opts.showMarkers)) +
    '</div>' +
    '<div class="read-hint float">' +
    I('eye', 18) +
    '<span>' +
    esc(activePick ? pickText() : 'Tap a visible surface or piece to inspect it') +
    '</span>' +
    (activePick ? ib('clearPick', 'x', 'Clear selection') : '') +
    '</div>'
  )
}

// Keep the placement index local to the active projection. A host preview,
// a clipped level or a co-DM's feed can each contain different geometry.
let fitCache
function clearFit() {
  fitCache = null
}
function fitFor(i) {
  const assets = epoch + (session.assetEpoch || 0)
  if (fitCache?.world !== shown || fitCache.assets !== assets) {
    fitCache = { world: shown, assets, index: footprintIndex(shown, get) }
  }
  return fitFootprint(shown, i, get, fitCache.index)
}
function fitInfo(i) {
  if (!i || !dm() || mode === 'Play' || display) return ''
  const fit = fitFor(i)
  return fit.width + ' × ' + fit.depth + ' · ' + fit.message
}
function fitTiles() {
  if (!selected || !dm() || mode === 'Play' || display || hiddenHud) return []
  const piece = shown.items.find((i) => i.id === selected)
  if (!piece || get(piece.asset, piece.pin)?.kind === 'effect') return []
  const candidate = dragPreview?.id === selected ? { ...piece, ...dragPreview } : piece
  return fitFor(candidate).tiles
}
function fitAllowed(i) {
  if (!i || !dm() || mode === 'Play' || display) return true
  const base = footprint(i, get)
  if (!base.solid || base.tiles.length < 2) return true
  const fit = fitFor(i)
  if (fit.ok) return true
  return confirm(
    nameOf(i) +
      ' · ' +
      fit.width +
      ' × ' +
      fit.depth +
      ' base\n' +
      fit.message +
      '\n\nPlace here anyway? Cancel to choose another spot.',
  )
}
// Scale presets describe the model. An independent lock reserves a fixed
// rectangle on the table even when wings, horns or a pose extend past it.
const figureSizes = [
  [0.125, 'Tiny · ⅛'],
  [0.25, 'Little · ¼'],
  [0.5, 'Small · ½'],
  [1, 'Medium · 1'],
  [2, 'Large · 2'],
  [3, 'Huge · 3'],
  [4, 'Giant · 4'],
  [6, 'Colossal · 6'],
  [8, 'Enormous · 8'],
]
const isFigure = (d) => ['hero', 'monster', 'actor', 'character', 'creature'].includes(d?.kind)
function naturalSpan(d) {
  if (!d) return 1
  const size = baseSize(d, get)
  return Math.max(0.125, Math.min(8, d.modelSpan || Math.max(size.width, size.depth)))
}
function figureSlider(i, d) {
  if (!isFigure(d)) return range('i.scale', 'Size', i.scale || 1, 0.2, 5, 0.05)
  const span = naturalSpan(d)
  return range('i.scale', 'Size multiplier', i.scale || 1, 0.125 / span, 8 / span, 0.125 / span)
}
function ageOptions(d) {
  if (d?.kind !== 'monster') return []
  const root = d.age && d.id.endsWith('-' + d.age) ? d.id.slice(0, -d.age.length - 1) : d.id
  if (!get(root + '-hatchling')?.strain) return []
  return [root, ...dragonAges.map((age) => root + '-' + age)]
    .map((id) => get(id))
    .filter((a) => a?.kind === 'monster')
}
function growthControls(i, d) {
  if (!isFigure(d)) return ''
  const relatives = ageOptions(d)
  const growth =
    relatives.length > 1
      ? select(
          'dragonAge',
          'Dragon age',
          relatives.map((def) => [def.id, def.age ? title(def.age) + ' · ' + def.modelSpan : 'Classic']),
          i.asset,
        )
      : ''
  const span = naturalSpan(d) * (i.scale || 1)
  const preset = figureSizes.find(([n]) => Math.abs(n - span) < 0.00001)
  const values = figureSizes.map(([n, label]) => [String(n), label])
  if (!preset) values.unshift(['', 'Custom · ' + num(span)])
  return growth + select('figureSize', 'Size presets', values, preset ? String(preset[0]) : '')
}
function nearbyFigures(i) {
  // Limit the list to the same visible area and vertical level. A DM can
  // unambiguously select even two mice that share an enlarged touch target.
  if (!i || !dm() || mode === 'Play' || display) return []
  return shown.items
    .filter((a) => {
      if (Math.abs(a.y - i.y) > 0.5 || Math.hypot(a.x - i.x, a.z - i.z) > 1.25 || layers.effective.has(a.id))
        return false
      const def = get(a.asset, a.pin)
      if (!isFigure(def)) return false
      return naturalSpan(def) * (a.scale || 1) < 0.875
    })
    .sort((a, b) => a.z - b.z || a.x - b.x || a.y - b.y)
}
function nearbyControl(i, d) {
  if (!isFigure(d) || naturalSpan(d) * (i.scale || 1) >= 0.875) return ''
  const actors = nearbyFigures(i)
  const xyz = (x) => Number(x.toFixed(4))
  return (
    (actors.length > 1
      ? select(
          'nearbyFigure',
          'Nearby (' + actors.length + ')',
          actors.map((other, n) => [
            other.id,
            n +
              1 +
              '. ' +
              nameOf(other) +
              ' · ' +
              xyz(other.x) +
              ', ' +
              xyz(other.z) +
              ' · Y ' +
              xyz(other.y),
          ]),
          i.id,
        )
      : '') +
    hint(
      'Tap near a tiny figure to select it. Use Nearby in Details to switch between figures close together.',
    )
  )
}
function fitPanel(i) {
  if (!i || !dm() || mode === 'Play' || display || !shown.items.some((piece) => piece.id === i.id)) return ''
  const d = get(i.asset, i.pin)
  if (d?.kind === 'effect') return ''
  const size = baseSize(i, get)
  const overridden = i.baseWidth != null || i.baseDepth != null || i.fixedBase != null
  const fixed = i.fixedBase ?? d?.fixedBase ?? false
  const input = (key, name, value) =>
    '<label class="field" title="' +
    name +
    ' in grids">' +
    name[0] +
    '<input type="number" min="0.125" max="32" step="0.125" inputmode="decimal" aria-label="Base ' +
    name.toLowerCase() +
    ' in grids" data-f="' +
    key +
    '" value="' +
    value +
    '"></label>'
  return (
    nearbyControl(i, d) +
    sub('Grid base · ' + fitInfo(i)) +
    growthControls(i, d) +
    row(input('baseWidth', 'Width', size.width), input('baseDepth', 'Depth', size.depth)) +
    row(
      btn('lockBase', 'lock', fixed ? 'Unlock base' : 'Lock base', tag(fixed)),
      overridden ? btn('baseReset', 'undo-2', 'Reset', '', 'Restore design base') : '',
    ) +
    hint(
      fixed
        ? 'The base stays this size when the model changes. Unlock to use the design’s scaling.'
        : 'Width and depth at normal size, in ⅛-grid steps. A quarter turn swaps them. Lock to keep the current footprint.',
    ) +
    (ageOptions(d).length > 1
      ? hint('Choosing an age restores its natural size. A locked base stays in place.')
      : '')
  )
}
function fixedSize(i) {
  const b = footprint({ ...i, rot: 0 }, get)
  if (b.width > 32 || b.depth > 32) return null
  return { baseWidth: b.width, baseDepth: b.depth, fixedBase: true }
}
function adjustFigure(i, key, value) {
  if (!i || mode === 'Play' || !can('move') || !mayEdit() || !shown.items.some((a) => a.id === i.id)) return
  const d = get(i.asset, i.pin)
  if (!isFigure(d)) return
  if (key === 'nearbyFigure') {
    const actor = nearbyFigures(i).find((a) => a.id === value)
    if (actor) {
      pickPiece(actor)
      return openSheet('inspect')
    }
  }
  if (key === 'figureSize' && figureSizes.some(([n]) => n === +value)) {
    updateItem({ scale: +value / naturalSpan(d) }, 'Resize miniature')
  }
  if (key === 'dragonAge') {
    const next = ageOptions(d).find((a) => a.id === value)
    if (next && next.id !== d.id) {
      const keep = i.fixedBase ?? d.fixedBase ?? false
      const patch = keep ? fixedSize(i) : { baseWidth: undefined, baseDepth: undefined }
      if (!patch) return note('Choose a base of 32 grids or less first.')
      updateItem(
        { ...patch, asset: next.id, pin: i.pin ? next.rev : undefined, scale: 1 },
        'Change dragon age',
      )
    }
  }
  // Restore the prior choice when the DM cancelled a collision prompt.
  lastPanel = ''
  return reopen()
}

// Keep the numeric reference when a limit is open. Closing a side later
// restores its last finite height, including for an enclosed room.
const blockBase = (c) => c.base ?? Math.min(-1, c.y - 0.1)
const blockCeiling = (c) =>
  c.openTop
    ? Infinity
    : Math.max(c.y + (c.corners ? Math.max(...c.corners) : 0), c.liquid ? supportingSurface(c) : -Infinity)
const blockColumn = (c) => Math.round(c.x) + ',' + Math.round(c.z)
function blockLimits(c) {
  if (!c) return ''
  const group = c.id ? selectedCells() : [c]
  if (!group.length) return ''
  const input = (id, title, read) => {
    const v = read(c),
      same = group.every((b) => read(b) === v)
    return (
      '<label>' +
      title +
      '<input type="number" id="block-' +
      id +
      '" min="-5000" max="5000" step="any" value="' +
      (same ? esc(Number(v.toFixed(6))) : '') +
      '" placeholder="Mixed" data-target="' +
      esc(c.id || '') +
      '"></label>'
    )
  }
  const toggle = (id, title, field) => {
    const checked = !!c[field],
      mixed = group.some((b) => !!b[field] !== checked)
    const attr = 'id="block-' + id + '"'
    if (mixed)
      return (
        '<label>' +
        title +
        '<select ' +
        attr +
        '><option value="">Mixed</option><option value="1">Yes</option><option value="0">No</option></select></label>'
      )
    return (
      '<label style="display:flex;align-items:center;gap:6px;min-height:40px"><input type="checkbox" ' +
      attr +
      (checked ? ' checked' : '') +
      ' style="width:20px;height:20px;accent-color:var(--g)">' +
      title +
      '</label>'
    )
  }
  const stack =
    group.length === 1
      ? rendered.cells.filter((b) => b.x === c.x && b.z === c.z).sort((a, b) => lowerBound(b) - lowerBound(a))
      : []
  return (
    sub('Block limits') +
    row(
      input('base', 'Lower · minimum', blockBase),
      input('top', 'Upper · maximum', (b) => b.y),
    ) +
    row(toggle('down', 'Open below', 'openBottom'), toggle('up', 'Open above', 'openTop')) +
    (c.id
      ? row(btn('bounds', 'check', 'Apply bounds', 'gold'), btn('layer', 'layers', 'Add layer'))
      : btn('bounds', 'plus', 'Build on empty space', 'gold')) +
    hint(
      'An open side has no height limit. ' +
        (group.length > 1 ? 'Mixed values stay unchanged. ' : '') +
        (c.id
          ? 'Add layer with unchanged heights to place a ¼-grid slab 3 grids higher.'
          : 'Set the heights in grids.'),
    ) +
    (stack.length > 1
      ? sub('Layers at ' + c.x + ', ' + c.z) +
        grid(
          stack.map((b) =>
            btn(
              'layerpick:' + b.id,
              '',
              (b.openBottom ? '−∞' : num(blockBase(b))) + ' to ' + (b.openTop ? '∞' : num(b.y)),
              tag(b.id === c.id),
            ),
          ),
        )
      : '')
  )
}
function selectBlockLayers(rows) {
  const target = rows[0]
  if (!target) return
  anchor = anchorSurface = null
  selected = null
  cells = rows.map((c) => c.id)
  selectMode = rows.length === 1 ? 'one' : 'multi'
  face = target.openTop ? (target.openBottom ? 'n' : 'bottom') : 'top'
  if (directions[face]) edge = face
  rememberPick({ cell: target, face, y: target.y })
  if (!cuttingAbove && viewFloor !== null && rows.some((c) => c.y > viewFloor + 0.1)) {
    viewFloor = null
    refresh()
  } else markAndShow()
  reopen()
}
function pickLayer(id) {
  if (!mayEdit() || !can('build') || mode !== 'Build') return
  const c = rendered.cells.find((v) => v.id === id)
  if (c) selectBlockLayers([c])
}
function applyBounds(addLayer = false, autoDeck = false) {
  if (!mayEdit() || !can('build') || mode !== 'Build') return
  const sel = selectedCells(),
    blank = !sel.length
  if (blank && !anchor) return note('Select a block or an empty square first.')
  const lo = $('block-base'),
    hi = $('block-top')
  if (!lo || !hi || lo.dataset.target !== (sel[0]?.id || '')) return note('Select the block again.')
  for (const el of [lo, hi]) {
    if (!el.validity.valid || (!el.value && el.defaultValue)) {
      el.focus()
      return note('Use a height between −5,000 and 5,000.')
    }
  }
  const changed = (el) => !autoDeck && el.value !== '' && el.valueAsNumber !== Number(el.defaultValue || NaN)
  const opening = (id, initial) => {
    const el = $('block-' + id)
    return el.type === 'checkbox' ? el.checked : el.value === '' ? !!initial : el.value === '1'
  }
  if (blank)
    sel.push({
      x: Math.round(anchor.x),
      z: Math.round(anchor.z),
      y: anchor.y,
      mat: get(paint)?.liquid ? 'grass' : paint,
    })
  const creating = addLayer || blank,
    placed = [],
    updates = new Map(),
    columns = new Map(),
    shifts = new Map()
  for (const c of sel) columns.set(blockColumn(c), { before: [], after: [] })
  for (const c of rendered.cells) columns.get(blockColumn(c))?.before.push(c)
  // Stage every proposed span first. A conflict on any square cancels the
  // entire batch, including the motion of the pieces that stand on it.
  for (const c of sel) {
    const stack = columns.get(blockColumn(c))
    if (addLayer && stack.after.length) continue
    const next = creating
      ? {
          id: uid(),
          x: c.x,
          z: c.z,
          mat: c.mat,
          ...(c.private ? { private: true } : {}),
          ...(c.pin ? { pin: c.pin } : {}),
        }
      : { ...c }
    let base = changed(lo) ? lo.valueAsNumber : blockBase(c)
    let y = changed(hi) ? hi.valueAsNumber : c.y
    let down = opening('down', c.openBottom),
      up = opening('up', c.openTop)
    if (addLayer && !blank) {
      // Make an ordinary deck even if the reference floor has an open end.
      if (autoDeck || $('block-down').defaultChecked === down || $('block-down').value === '') down = false
      if (autoDeck || $('block-up').defaultChecked === up || $('block-up').value === '') up = false
      if (!changed(lo) && !changed(hi)) {
        let roof = Infinity,
          floor = -Infinity
        for (const b of stack.before) {
          if (b.openTop) roof = Math.min(roof, lowerBound(b))
          else floor = Math.max(floor, blockCeiling(b))
        }
        y = down
          ? Math.min(...stack.before.map(lowerBound)) - 3
          : Math.min(roof - 0.25, Number.isFinite(floor) ? floor + 3 : roof - 3)
        base = y - 0.25
      } else if (!changed(lo)) base = y - 0.25
      else if (!changed(hi)) y = base + 0.25
    }
    if (down !== !!next.openBottom) next.openBottom = down
    if (up !== !!next.openTop) next.openTop = up
    if (next.openTop && next.liquid) return note('Drain the liquid before removing this upper limit.')
    if (next.liquid) next.level = supportingSurface(c) + (y - c.y)
    next.y = y
    next.base = base
    if (!validBounds(next) || Math.abs(y) > 5000 || Math.abs(base) > 5000)
      return note('Keep the minimum below the entire top surface and both heights within 5,000 grids.')
    placed.push(next)
    stack.after.push(next)
    if (!creating) updates.set(c.id, next)
  }
  for (const stack of columns.values()) {
    for (const c of stack.before) if (!updates.has(c.id)) stack.after.push(c)
    stack.after.sort((a, b) => lowerBound(a) - lowerBound(b))
    for (let j = 1; j < stack.after.length; j++) {
      const b = stack.after[j]
      if (blockCeiling(stack.after[j - 1]) > lowerBound(b) + 1e-6)
        return note('Another layer occupies this height at ' + b.x + ', ' + b.z + '. Choose a clear span.')
    }
  }
  for (const i of rendered.items) {
    const stack = columns.get(blockColumn(i))
    if (!stack || i.parent) continue
    let support,
      gap = 0.59
    for (const c of stack.before) {
      const top = supportingSurface(c, i.x, i.z)
      if (top === null) continue
      const d = Math.abs(i.y - top)
      if (d < gap) {
        support = c
        gap = d
      }
    }
    const moved = updates.get(support?.id)
    if (moved?.openTop) return note('Move the pieces on this surface before removing its upper limit.')
    const dy = moved ? moved.y - support.y : 0
    if (dy) shifts.set(i.id, dy)
    const y = i.y + dy
    if (
      stack.after.some((c) => c !== moved && lowerBound(c) < y + 0.01 && upperBound(c, i.x, i.z) > y + 0.01)
    )
      return note('A piece would be inside this block. Move it first or choose a different height.')
  }
  if (shifts.size) {
    const byId = new Map(rendered.items.map((i) => [i.id, i]))
    for (const i of rendered.items)
      if (i.parent) {
        let carrier = i
        for (let n = 0; n < 50 && carrier?.parent; n++) carrier = byId.get(carrier.parent)
        if (shifts.has(carrier?.id)) shifts.set(i.id, shifts.get(carrier.id))
      }
  }
  const ok = edit(creating ? 'Add block layer' : 'Change block limits', (w) => {
    if (creating) w.cells.push(...placed)
    else w.cells = w.cells.map((c) => updates.get(c.id) || c)
    if (shifts.size) for (const i of w.items) if (shifts.has(i.id)) i.y += shifts.get(i.id)
  })
  if (ok && (host() || !live)) selectBlockLayers(placed)
}

// Local tool state lives outside world data. Guest-only aiming and unpublished
// brush previews never enter a world diff.
let multi = false,
  order = [],
  queue = null,
  selectMode = 'one',
  anchorSurface = null
let painting = false,
  paintStroke = null,
  radius = 0,
  spacing = 1,
  brushShape = 'round',
  scatterStyle = false,
  replacePaint = false
let dragPreview = null,
  rotateStart = null,
  limiters = new Map()
const toolHost = document.createElement('div')
toolHost.id = 'touchTools'
toolHost.innerHTML =
  '<div id="facing" role="slider" tabindex="0" aria-label="Drag to rotate" aria-valuemin="0" aria-valuemax="359" hidden><div class="rim"></div><div class="needle"></div><output>0°</output><small>Turn</small></div><div id="liftHandle" role="slider" tabindex="0" aria-label="Drag to raise or lower selection" hidden>' +
  I('chevrons-up-down', 24) +
  '<output>Lift</output></div>'
toolHost.innerHTML +=
  '<button id="sideHandle" type="button" aria-label="Choose side. Drag left to push in or right to pull out" title="Tap to change side. Drag left to push, right to pull." hidden>' +
  I('chevrons-up-down', 24) +
  '<output>North</output></button>'
$('app').append(toolHost)
function ownHero() {
  return (
    pcs().find((p) => p.id === (session.assigned || party)) ||
    (!session.me || dm() ? pcs().find((i) => i.id === selected) || pcs()[0] : null)
  )
}
function limiterFor(id) {
  if (!limiters.has(id)) limiters.set(id, new SpinLimiter())
  return limiters.get(id)
}
function dialTarget() {
  if (!mayEdit()) return
  if (display || role() === 'table' || hiddenHud || sheet || queue || !curtain.hidden) return
  const i = item()
  if (!i || !shown.items.some((v) => v.id === i.id)) return
  if (mode === 'Play')
    return tool === 'marker' && ((dm() && can('move')) || (role() === 'player' && i.id === session.assigned))
      ? i
      : null
  if (tool !== 'select' || !can('move') || (mode !== 'Build' && isStructure(i))) return
  return i
}
function turnPreview(id, angle) {
  const rows = rotateStart?.rows
  if (!rows || rotateStart.id !== id) return
  for (const i of rows) view.transform(i.id, { rot: heading(i.rot + angle - rotateStart.start) })
}
let dialRecovery
const dial = facingDial($('facing'), {
  move(id, current, desired) {
    const target = dialTarget()
    if (target?.id !== id) return
    if (!rotateStart) {
      const ids = multi ? order : [id]
      rotateStart = {
        id,
        start: target.rot || 0,
        rows: rendered.items
          .filter((i) => ids.includes(i.id) && (!isStructure(i) || mode === 'Build'))
          .map((i) => ({ id: i.id, rot: i.rot || 0 })),
      }
    }
    const limiter = role() === 'player' ? limiterFor(id) : null
    const angle = limiter ? limiter.turn(current, desired) : heading(desired)
    if (limiter) {
      session.turn(id, angle)
      clearTimeout(dialRecovery)
      if (limiter.slow)
        dialRecovery = setTimeout(() => {
          if (dialTarget()?.id === id) showControls()
        }, 30050)
    }
    turnPreview(id, angle)
    return { angle, slow: !!limiter?.slow }
  },
  finish(id, angle, cancel) {
    const start = rotateStart
    rotateStart = null
    if (!start || start.id !== id) return
    if (role() === 'player') {
      if (!cancel && session.assigned === id) session.turn(id, angle)
      if (cancel && item()?.id === id) view.transform(id, item())
      return
    }
    const restore = () => {
      for (const p of start.rows) {
        const v = rendered.items.find((i) => i.id === p.id)
        if (v) view.transform(v.id, v)
      }
    }
    if (cancel || !can('move') || dialTarget()?.id !== id) return restore()
    if (start.rows.length === 1) {
      if (!updateItem({ rot: heading(angle) }, 'Turn ' + nameOf(item()), id)) restore()
    } else
      edit('Turn selection', (w) => {
        for (const row of start.rows) {
          const i = w.items.find((v) => v.id === row.id)
          if (i) i.rot = heading(row.rot + angle - start.start)
        }
      })
    if (!host() && live && !can('publish')) restore()
  },
})
function resetTools() {
  distantId = pendingFocus = null
  activePick = null
  clearFit()
  view.cancel()
  view.trace()
  order = []
  queue = null
  multi = false
  selectMode = 'one'
  anchorSurface = null
  painting = false
  paintStroke = null
  rotateStart = null
  dragPreview = null
}
function pending() {
  if (!mayEdit() || hiddenHud) return
  if (mode === 'Build' && tools.includes(tool) && anchorSurface && selectMode === 'box') {
    const c = anchorSurface
    return {
      at: activePick || { x: c.x, y: c.liquid ? c.level : c.y, z: c.z },
      text: '1 · Pick opposite corner',
    }
  }
  if (tool === 'paste' && clip) return { at: clip.origin, text: '1 · Pick stamp location' }
  if (tool === 'attach' && item()) return { at: item(), text: '1 · Pick carrier' }
  if ((tool === 'move' || tool === 'sequence') && item())
    return { at: item(), text: (queue ? queue.index + 1 : '1') + ' · Pick destination' }
  if (tool === 'marker' && !ghostMark && item()) return { at: item(), text: 'Pick target' }
}
function canPaint() {
  if (paintingCover()) return coverCanPaint()
  if (tool === 'paint') return mode === 'Build' && can('build')
  return (
    tool === 'place' &&
    !stamp &&
    !who &&
    !['hero', 'pose', 'terrain'].includes(get(asset)?.kind) &&
    (!['wall', 'roof'].includes(get(asset)?.kind) || (mode === 'Build' && can('build')))
  )
}
function showControls() {
  const target = dialTarget()
  const limiter = role() === 'player' && target ? limiterFor(target.id) : null
  dial.show(target, !!limiter && limiter.slow && performance.now() - limiter.last < 30000)
  view.elevate(mode !== 'Play' && !multi && !dragPreview ? target : null)
  if (dial.active && rotateStart) turnPreview(dial.active.id, dial.active.angle)
  if (dragPreview) view.transform(dragPreview.id, dragPreview)
  const handle = $('liftHandle')
  const active =
    mayEdit() &&
    mode === 'Build' &&
    tools.includes(tool) &&
    cells.length &&
    !painting &&
    !sheet &&
    !display &&
    !hiddenHud &&
    !anchorSurface &&
    can('build')
  handle.hidden = !active
  const side = $('sideHandle')
  side.hidden = !active || tool !== 'terrain'
  if (!side.hidden && !sideDrag) side.querySelector('output').textContent = sideName()
  if (active) handle.setAttribute('aria-valuenow', num(selectedCells()[0]?.y || 0))
}
const sideButton = $('sideHandle')
let sideDrag = null
const sideName = () => edges.find(([k]) => k === edge)?.[1] || 'North'
function beginSide(e, k, cell) {
  const [x, z] = directions[k]
  let dx = 1,
    dy = 0
  if (cell) {
    const p = view.project(cell),
      q = view.project({ ...cell, x: cell.x + x, z: cell.z + z })
    const length = Math.hypot(q.x - p.x, q.y - p.y) || 1
    dx = (q.x - p.x) / length
    dy = (q.y - p.y) / length
  }
  return {
    kind: 'side',
    k,
    x,
    z,
    dx,
    dy,
    id: e.pointerId,
    cell,
    startX: e.clientX,
    startY: e.clientY,
    delta: 0,
    key: cells.join('/'),
  }
}
function moveSide(v, e) {
  const amount = (e.clientX - v.startX) * v.dx + (e.clientY - v.startY) * v.dy
  const delta = Math.abs(amount) >= 19 ? Math.sign(amount) : 0
  if (delta === v.delta) return
  v.delta = delta
  sideButton.querySelector('output').textContent = delta > 0 ? 'Pull' : delta < 0 ? 'Push' : sideName()
  view.ghostSide(v.x * delta, v.z * delta)
  sideButton.dataset.op = delta < 0 ? 'push' : delta > 0 ? 'pull' : ''
}
function endSide(v, cancel = false) {
  sideButton.dataset.op = ''
  sideButton.querySelector('output').textContent = sideName()
  view.ghostSide(0, 0)
  if (cancel || sideButton.hidden || !v.delta || v.key !== cells.join('/')) return
  edge = face = v.k
  build(v.delta > 0 ? 'pull' : 'push')
}
function cycleSide() {
  if (sideButton.hidden) return
  edge = face = edges[(edges.findIndex(([k]) => k === edge) + 1) % 4][0]
  markAndShow()
  note(sideName() + ' · Drag left to push or right to pull.')
}
sideButton.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0 || sideButton.hidden) return
  e.preventDefault()
  sideButton.setPointerCapture(e.pointerId)
  sideDrag = beginSide(e, directions[edge] ? edge : 'n')
})
sideButton.addEventListener('pointermove', (e) => {
  if (e.pointerId === sideDrag?.id) moveSide(sideDrag, e)
})
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
  sideButton.addEventListener(type, (e) => {
    if (e.pointerId !== sideDrag?.id) return
    const v = sideDrag
    sideDrag = null
    endSide(v, type !== 'pointerup')
    if (type === 'pointerup' && Math.hypot(e.clientX - v.startX, e.clientY - v.startY) < 7 && !v.delta)
      cycleSide()
  })
sideButton.addEventListener('click', (e) => {
  if (e.detail === 0) cycleSide()
})
sideButton.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    build(e.key === 'ArrowLeft' ? 'push' : 'pull')
  }
})
let liftDrag
const handle = $('liftHandle')
handle.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !e.isPrimary || handle.hidden) return
  e.preventDefault()
  handle.setPointerCapture(e.pointerId)
  liftDrag = { id: e.pointerId, y: e.clientY, dy: 0, key: cells.join('/') }
})
handle.addEventListener('pointermove', (e) => {
  if (liftDrag?.id !== e.pointerId) return
  const d = (liftDrag.dy = Math.round((liftDrag.y - e.clientY) / 22) * step)
  handle.querySelector('output').textContent = (d > 0 ? '+' : '') + num(d)
  view.ghostHeight(d)
})
function releaseHandle(e) {
  if (!liftDrag || e.pointerId !== liftDrag.id) return
  const s = liftDrag
  liftDrag = null
  view.ghostHeight(0)
  handle.querySelector('output').textContent = 'Lift'
  if (e.type === 'pointerup' && s.key === cells.join('/') && !handle.hidden && s.dy) sculptBy(s.dy)
}
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
  handle.addEventListener(t, releaseHandle)
handle.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault()
    sculptBy(e.key === 'ArrowUp' ? step : -step)
  }
})
// Cover selection is local. Only changes to named group membership enter history.
const layers = new CoverLayers(get)
let coverTab = '',
  coverScope = '',
  coverName = '',
  coverKind = 'auto',
  coverRows = [],
  coverSetKey = '',
  coverQuery = '',
  coverPaintRadius = 0
const coverCanPaint = () => mode === 'Build' && can('build') && mayEdit()
const coverPicked = () => activePick?.itemId || activePick?.cellId || selected || cells[0]
const coverPaintSelection = () =>
  order.length ? order : cells.length ? cells : [coverPicked()].filter(Boolean)
function coverFocus(w) {
  if (display || role() === 'table') return null
  const id =
    session.assigned || inactiveView?.seat?.pc || (mode === 'Play' && party !== 'party' ? party : null)
  return activePick || (selected || id ? w.items.find((i) => i.id === (selected || id)) : null)
}
const coverFocusKey = (p) => (p ? [p.cellId || p.itemId || p.id, p.x, p.y, p.z].join('|') : '')
function coverMap(w) {
  const p = coverFocus(w)
  const map = layers.draw(
    w,
    p,
    opts.cut && !cutScene() && opts.cutMode !== 'surface',
    display || role() === 'table' ? session.coverState || { hidden: [], shown: [] } : null,
  )
  layers.focus = coverFocusKey(p)
  return map
}
function coverFocusChanged() {
  if (
    !shown ||
    onStage ||
    display ||
    !opts.cut ||
    !layers.auto ||
    (!layers.focus && !activePick && !selected && !session.assigned && party === 'party')
  )
    return false
  const p = coverFocus(shown)
  return layers.focusChanged(shown, p, coverFocusKey(p))
}
function coverOptions() {
  const s = { shownCovers: layers.forced }
  if (sheet === 'covers' && coverRows.length) {
    const index = layers.read(shown).all
    const rows = coverRows.map((id) => index.get(id)).filter(Boolean)
    s.cells = rows.filter((a) => !a.row.asset).map((a) => a.row)
    s.footprint = rows.filter((a) => a.row.asset).map((a) => ({ x: a.x, z: a.z, y: a.y }))
    s.sculpt = false
  }
  return s
}
function coverPreview() {
  view.mark(markOpts())
}
function clearCoverPreview() {
  if (sheet !== 'covers') return
  coverTab = coverScope = coverSetKey = coverQuery = ''
  coverRows = []
  view.mark(markOpts())
}
function coverShortcut() {
  if (painting || queue || hiddenHud) return ''
  const id = coverPicked()
  if (id && tool !== 'marker' && !multi && cells.length < 2 && ['select', 'terrain'].includes(tool)) {
    const a = layers.apparent(shown, id)
    if (
      a &&
      !layers.effective.has(a.id) &&
      (a.row.group || ['roof', 'ceiling', 'floor', 'canopy', 'water', 'awning'].includes(a.type))
    )
      return ib('cover:fast', 'eye-off', a.row.group ? 'Hide group' : 'Hide connected', 'cv-hot')
  }
  if (layers.changed) return ib('cover:restore', 'rotate-ccw', 'Restore all cover layers', 'cv-hot')
  return ib('covers', 'square-stack', 'Cover layers', tag(sheet === 'covers'))
}
function coverList() {
  const query = coverQuery.trim().toLowerCase()
  const rows = layers.groups(shown).filter((g) => !query || g.name.toLowerCase().includes(query))
  const cards = rows.slice(0, 65).map((g) => {
    const count = g.rows.reduce((n, a) => n + Number(layers.effective.has(a.id)), 0)
    const detail =
      (g.bulk ? 'All · ' : '') + g.rows.length + ' parts' + (count ? ' · ' + count + ' hidden' : '')
    return full('cover:open:' + g.key, count ? 'eye-off' : g.bulk ? 'layers' : 'square-stack', g.name, detail)
  })
  return (
    cards.join('') +
    (rows.length > 65
      ? hint('Showing 65 results. Search for a name or coordinate to narrow this list.')
      : rows.length
        ? ''
        : hint('No matching sets in this view.'))
  )
}
panel.addEventListener('input', (e) => {
  if (e.target.id === 'cv-search') {
    coverQuery = e.target.value
    $('cv-list').innerHTML = coverList()
  } else if (e.target.id === 'cv-name') coverName = e.target.value
  else if (e.target.id === 'cv-kind') coverKind = e.target.value
})
function coverPanel() {
  const picked = coverPicked(),
    idx = layers.read(shown)
  const a = idx.all.get(picked),
    chosen = coverPaintSelection()
      .map((id) => idx.all.get(id))
      .filter(Boolean)
  if (!coverTab) coverTab = a || chosen.length ? 'pick' : 'groups'
  if (coverTab === 'paint' && !coverCanPaint()) coverTab = 'groups'
  let body = '',
    rows = []
  const tabs = [['pick', 'Pick'], ['groups', 'Sets'], ...(coverCanPaint() ? [['paint', 'Paint']] : [])]
  let content =
    '<div class="cv-tools">' +
    row(...tabs.map(([id, label]) => btn('cover:tab:' + id, '', label, tag(coverTab === id)))) +
    '<div class="cv-summary"><div><b>' +
    layers.effective.size +
    ' hidden</b><small>On this device</small></div>' +
    btn('cover:autoInside', 'house', 'Auto inside', tag(layers.auto && opts.cut)) +
    ib('cover:restore', 'rotate-ccw', 'Restore all') +
    '</div>'
  if (coverTab === 'groups' && !coverSetKey) {
    body =
      '<label class="cv-search">' +
      I('search', 18) +
      '<input id="cv-search" type="search" placeholder="Find a set or type" maxlength="60" aria-label="Find a cover group" value="' +
      esc(coverQuery) +
      '"></label>' +
      '<div id="cv-list">' +
      coverList() +
      '</div>'
  } else if (coverTab === 'paint') {
    rows = chosen
    const manual = Array.from(idx.groups.keys())
      .filter((k) => k.startsWith('paint:'))
      .map((k) => k.slice(6))
    body =
      sub('Named group') +
      '<label class="cv-edit"><input maxlength="36" id="cv-name" placeholder="e.g. West cavern" aria-label="Cover group name" list="cv-known" value="' +
      esc(coverName) +
      '"><datalist id="cv-known">' +
      manual.map((name) => '<option value="' + esc(name) + '"></option>').join('') +
      '</datalist></label>' +
      '<label class="field">Cover type<select id="cv-kind">' +
      [
        ['auto', 'Keep original'],
        ['roof', 'Roof'],
        ['ceiling', 'Ceiling'],
        ['floor', 'Upper floor'],
        ['canopy', 'Canopy'],
        ['wall', 'Wall'],
        ['awning', 'Awning'],
        ['bridge', 'Bridge'],
        ['cover', 'Other cover'],
      ]
        .map(
          ([k, v]) =>
            '<option value="' + k + '" ' + (coverKind === k ? 'selected' : '') + '>' + v + '</option>',
        )
        .join('') +
      '</select></label>' +
      (rows.length
        ? row(
            btn('cover:assign', 'check', 'Assign ' + rows.length, 'gold'),
            btn('cover:remove', 'split', 'Ungroup'),
          )
        : '') +
      sub('Paint on blocks') +
      row(
        ...[0, 1, 2, 3].map((r) =>
          btn(
            'cover:radius:' + r,
            '',
            String(2 * r + 1),
            tag(coverPaintRadius === r),
            'Brush width ' + (2 * r + 1) + ' squares',
          ),
        ),
      ) +
      row(
        btn('cover:brush', 'paintbrush', 'Paint group', 'gold'),
        btn('cover:erase', 'brush', 'Erase group'),
      ) +
      hint(
        'Paint on the map or assign a Multi or Box selection. Reuse the same name to combine separate parts. Group edits are undoable. Keep secret clues out of shared names.',
      )
  } else {
    let label = '',
      what = ''
    if (coverTab === 'groups') {
      const g = idx.list.find((g) => g.key === coverSetKey)
      rows = g?.rows || []
      label = g?.name || 'Set outside view'
      what = g?.bulk ? 'All visible parts of this type' : 'Named set'
      body = btn('cover:tab:groups', 'layers', 'All sets')
    } else if (a) {
      const scopes = [
        ...(chosen.length > 1 ? [['selected', 'Selection']] : []),
        ...(a.row.group ? [['group', 'Group']] : []),
        ['connected', 'Connected'],
        ['one', 'One'],
        ...(a.row.building ? [['level', 'Storey']] : []),
      ]
      if (!scopes.some(([s]) => s === coverScope)) coverScope = scopes[0][0]
      rows = coverScope === 'selected' ? chosen : layers.scope(shown, a.id, coverScope)
      label = coverLabel(a)
      what = {
        connected: 'Adjacent edges and corners',
        group: a.row.group?.startsWith('paint:') ? a.row.group.slice(6) : 'Whole set',
        one: 'Picked part',
        selected: 'Selection',
        level: 'Building storey',
      }[coverScope]
      body =
        '<div class="cv-scopes">' +
        scopes.map(([k, v]) => btn('cover:scope:' + k, '', v, tag(coverScope === k))).join('') +
        '</div>'
    }
    if (rows.length) {
      const hidden = rows.filter((r) => layers.effective.has(r.id)).length
      const vis = rows.filter((r) => layers.shown.has(r.id)).length
      body +=
        '<div class="cv-pick"><b>' +
        esc(label) +
        '</b><small>' +
        esc(what) +
        ' · ' +
        rows.length +
        ' part' +
        (rows.length === 1 ? '' : 's') +
        (hidden ? ' · ' + hidden + ' hidden' : '') +
        '</small></div>' +
        row(
          btn(
            'cover:hide',
            'eye-off',
            coverScope === 'connected' && coverTab === 'pick' ? 'Hide connected' : 'Hide set',
            'gold',
          ),
          btn('cover:show', 'eye', 'Shown', tag(vis === rows.length)),
        ) +
        row(
          btn('cover:normal', '', 'Auto', tag(!vis && !hidden)),
          btn('cover:solo', 'focus', 'Isolate', tag(!!layers.solo.size)),
        )
      if (coverTab === 'pick' && a) {
        const overhead = layers.above(shown, activePick || a.row)
        if (overhead.length)
          body += full('cover:above', 'house', 'Hide overhead', overhead.length + ' parts above this spot')
        body += full(
          'cover:slice',
          'layers',
          'Hide above this height',
          'Slice the current map at ' + num(activePick?.y ?? a.y) + ' grids',
        )
      }
      if (coverCanPaint() && coverTab === 'groups' && coverSetKey.startsWith('g:paint:'))
        body += full('cover:reuse', 'paintbrush', 'Extend group', 'Use the same name to paint more blocks')
    } else body += hint('Tap a roof, ceiling, tree, liquid or block first, or choose a named set.')
  }
  coverRows = rows.map((r) => r.id)
  const tv =
    can('tv') && link.mode !== 'idle' && session.sendCover
      ? row(btn('cover:tv', 'monitor', 'Send to TV'), btn('cover:tvReset', '', 'Reset TV'))
      : ''
  return [
    'Cover layers',
    content +
      body +
      sub('View controls') +
      row(btn('cover:restore', 'rotate-ccw', 'Restore all'), btn('close', 'check', 'Done')) +
      tv +
      hint(
        'Auto inside lifts roofs and upper floors over your focus. Hidden cover still blocks sight. Isolate keeps your chosen set and the terrain.',
      ) +
      '</div>',
  ]
}
function coverUpdate(rows, mode) {
  if (!rows.length) return note('Choose a visible set or surface first.')
  layers.set(rows, mode)
  if (mode === 'hide' || mode === 'solo') {
    const ids = new Set(rows.map((a) => a.id))
    if (
      mode === 'solo' ||
      ids.has(coverPicked()) ||
      cells.some((id) => ids.has(id)) ||
      order.some((id) => ids.has(id))
    )
      return stop()
  }
  closeSheet()
  refresh()
}
function coverPaintApply(ids, remove = false) {
  if (!coverCanPaint() || !ids.size) return false
  if (!remove && !coverName.trim()) return note('Enter a group name.')
  const index = layers.read(shown).all
  if (!can('move') && [...ids].some((id) => index.get(id)?.row.asset && !isStructure(index.get(id).row)))
    return note('Moving permission is required to group pieces.')
  return edit(remove ? 'Remove from cover group' : 'Paint cover group', (w) =>
    paintCover(w, ids, coverName, coverKind, remove),
  )
}
function coverStroke(v) {
  const ids = new Set()
  for (const c of shown.cells) {
    if (v.stroke.covered.has(c.id) && same(c, v.stroke.covered.get(c.id)) && !layers.effective.has(c.id))
      ids.add(c.id)
  }
  const changed = coverPaintApply(ids, tool === 'coverErase')
  if (changed) note(ids.size + ' blocks · ' + (tool === 'coverErase' ? 'Ungrouped' : coverName))
  else note('No group change on this stroke.')
  markAndShow()
}
const paintingCover = () => tool === 'coverPaint' || tool === 'coverErase'
function coverAction(code) {
  const [a, ...tail] = code.split(':'),
    id = tail.join(':')
  const index = layers.read(shown).all
  if (a === 'fast') {
    const item = index.get(coverPicked())
    if (item) return coverUpdate(layers.scope(shown, item.id, item.row.group ? 'group' : 'connected'), 'hide')
    return
  }
  if (a === 'restore') {
    layers.reset()
    closeSheet()
    refresh()
    return note('Cover layers restored.')
  }
  if (a === 'autoInside') {
    if (!opts.cut) {
      opts.cut = true
      layers.auto = true
      prefs()
    } else layers.auto = !layers.auto
    refresh()
    return reopen()
  }
  if (a === 'tv' || a === 'tvReset') {
    if (can('tv') && link.mode !== 'idle' && session.sendCover) {
      const sent = session.sendCover(a === 'tv' ? layers.state() : null)
      note(
        sent === false
          ? 'Table display unavailable.'
          : a === 'tv'
            ? 'Cover view sent to table.'
            : 'Table cover view reset.',
      )
    }
    return
  }
  if (a === 'above' || a === 'slice') {
    const a0 = activePick || index.get(coverPicked())?.row
    return coverUpdate(layers.above(shown, a0, a === 'slice'), 'hide')
  }
  const rows = coverRows.map((id) => index.get(id)).filter(Boolean)
  if (a === 'tab') {
    coverTab = id
    coverScope = coverSetKey = ''
    return openSheet('covers')
  }
  if (a === 'scope') {
    coverScope = id
    return reopen()
  }
  if (a === 'open') {
    coverSetKey = id
    return openSheet('covers')
  }
  if (['hide', 'show', 'normal', 'solo'].includes(a)) return coverUpdate(rows, a)
  if (!coverCanPaint()) return
  if (a === 'reuse') {
    coverName = coverSetKey.slice(8)
    coverTab = 'paint'
    coverSetKey = ''
    return openSheet('covers')
  }
  if (a === 'radius') {
    coverPaintRadius = +id
    return reopen()
  }
  if (a === 'assign' || a === 'remove') {
    if (coverPaintApply(new Set(rows.map((a) => a.id)), a === 'remove')) {
      note(a === 'remove' ? 'Selection ungrouped.' : 'Grouped · ' + coverName)
      coverTab = 'pick'
      coverScope = 'group'
      return openSheet('covers')
    }
    return
  }
  if (a === 'brush' || a === 'erase') {
    if (a === 'brush' && !coverName.trim()) {
      note('Enter a group name.')
      $('cv-name')?.focus()
      return
    }
    resetTools()
    selected = null
    tool = a === 'brush' ? 'coverPaint' : 'coverErase'
    brushToggle(true)
  }
}

function markAndShow() {
  if (coverFocusChanged()) return refresh()
  view.mark(markOpts())
  updateHud()
}
function toggleAim(hero) {
  activePick = null
  const disarm = tool === 'marker' && selected === hero.id
  closeSheet()
  ghostMark = null
  view.trace()
  if (disarm) {
    selected = null
    tool = 'select'
  } else {
    if (dm()) party = hero.id
    selected = hero.id
    markerType = 'Attention'
    tool = 'marker'
  }
  if (dm()) refresh()
  else markAndShow()
}
function traceTarget(t) {
  const a = ownHero()
  if (!a || !t || (!t.cell && !t.item) || t.item?.id === a.id) return view.trace()
  view.trace(pos(a), movePoint(t), markerType)
}
function pickPiece(i) {
  distantId = pendingFocus = null
  if (!i || !mayEdit()) return
  rememberPick({ item: i })
  closeSheet()
  tool = 'select'
  if (multi) {
    if (isStructure(i) && mode !== 'Build') return note('Use Build to select structures.')
    order = order.includes(i.id) ? order.filter((id) => id !== i.id) : [...order, i.id]
    selected = order.at(-1) || null
  } else {
    selected = i.id
    order = []
  }
  markAndShow()
}
function selectTile(t) {
  rememberPick(t)
  const c = t.cell
  if (!c) {
    if (selectMode === 'box' && anchorSurface) return note('Choose the opposite corner on the map.')
    anchor = { x: t.x, y: t.y, z: t.z }
    if (!Number.isFinite(anchor.x)) return
    cells = []
    tool = 'terrain'
    markAndShow()
    return openSheet('terrain')
  }
  const f = t.face || 'top',
    sameFace = f === face
  anchor = null
  face = f
  if (directions[f]) edge = f
  if (selectMode === 'box') {
    if (!anchorSurface) {
      anchorSurface = c
      cells = [c.id]
    } else {
      cells = rectangle(shown.cells, anchorSurface, c, face)
      anchorSurface = null
    }
  } else if (selectMode === 'multi') {
    cells = cells.includes(c.id) ? cells.filter((id) => id !== c.id) : [...cells, c.id]
  } else if (sameFace && cells.length === 1 && cells[0] === c.id) {
    cells = joinedFaces(shown.cells, c, f)
    selectMode = 'multi'
    note(cells.length + ' connected · Multi on')
  } else cells = [c.id]

  markAndShow()
  if (tools.includes(sheet)) openSheet(tool, true)
}
function beginQueue() {
  if (!multi || !order.length || !can('move')) return
  if (!host() && live) {
    live = false
    note('Move in a draft. Apply when ready.')
  }
  queue = { ids: [...order], index: 0, history: [], draft: !live }
  selected = order[0]
  tool = 'sequence'
  closeSheet()
  markAndShow()
}
function placeNext(t, p) {
  if (!queue || queue.index >= queue.ids.length || !can('move')) return
  const i = item()
  if (!i || i.id !== queue.ids[queue.index]) return note('That piece changed. Skip it or cancel.')
  if (!t.item && !t.cell) return note('Tap a supporting surface.')
  if (t.item && get(t.item.asset)?.shape === 'bridge') p.y += 0.16
  p = moveWithAnchor(i, p, shown)
  const changed = dist(i, p) > 0.001
  if (changed && !updateItem(p, 'Place ' + nameOf(i), i.id)) return
  advanceQueue(changed)
}
function advanceQueue(changed = false) {
  if (!queue || queue.index >= queue.ids.length) return
  queue.history.push(changed ? (live ? undo : draftUndo).at(-1) : null)
  queue.index++
  selected = queue.ids[queue.index] || null
  markAndShow()
}
function undoQueue() {
  if (!queue?.index) return note('Place a piece first.')
  const entry = queue.history.at(-1)
  const stack = live ? undo : draftUndo
  if (entry) {
    if (stack.at(-1) !== entry) return note('Undo the more recent change first.')
    reverse(true)
    if (stack.at(-1) === entry) return
  }
  queue.history.pop()
  queue.index--
  selected = queue.ids[queue.index]
  markAndShow()
}
function groupAction(a) {
  if (!multi || !can('move') || !order.length || queue) return
  const ids = new Set(order)
  if (a === 'remove' && !confirm('Delete ' + order.length + ' selected pieces?')) return
  const newIds = []
  edit('Group · ' + title(a), (w) => {
    const rows = w.items.filter((i) => ids.has(i.id))
    if (a === 'remove') {
      w.items = w.items.filter((i) => !ids.has(i.id))
      for (const i of w.items) if (ids.has(i.parent)) delete i.parent
    } else if (a === 'duplicate') {
      const mapping = new Map(order.map((id) => [id, uid()]))
      const spans = rows.map((i) => footprint(i, get))
      const stride =
        spans.reduce((max, b) => Math.max(max, b.left + b.width), -Infinity) -
        spans.reduce((min, b) => Math.min(min, b.left), Infinity)
      const copies = []
      for (const i of rows) {
        const v = { ...copy(i), x: i.x + stride, id: mapping.get(i.id) }
        if (mapping.has(i.parent)) v.parent = mapping.get(i.parent)
        else delete v.parent
        copies.push(v)
      }
      const issues = copies.filter((v) => !fitFor(v).ok)
      if (
        issues.length &&
        !confirm(issues.length + ' copies have occupied or unsupported squares. Place the group anyway?')
      )
        return
      w.items.push(...copies)
      for (const id of order) newIds.push(mapping.get(id))
    } else if (['hide', 'show', 'poweron', 'poweroff', 'raise', 'lower'].includes(a)) {
      for (const i of rows) {
        if (a === 'hide' || a === 'show') i.hidden = a === 'hide'
        if ((a === 'poweron' || a === 'poweroff') && ['light', 'effect'].includes(get(i.asset)?.kind))
          i.on = a === 'poweron'
        if (a === 'raise' || a === 'lower')
          Object.assign(i, altitudeEdit(i, i.y + (a === 'raise' ? step : -step), shown))
      }
    }
  })
  if (a === 'remove') return stop()
  if (newIds.length) {
    order = newIds
    selected = order.at(-1)
  }
  markAndShow()
  reopen()
}
function orderPanel() {
  return [
    'Selected pieces',
    row(btn('sequence', 'move', 'Move in order', 'gold'), btn('stop', 'x', 'Clear')) +
      grid(
        [
          ['duplicate', 'copy', 'Copy'],
          ['remove', 'trash-2', 'Delete'],
          ['hide', 'eye-off', 'Hide'],
          ['show', 'eye', 'Show'],
          ['raise', 'arrow-up', 'Raise'],
          ['lower', 'arrow-down', 'Lower'],
          ['poweron', 'zap', 'Lights on'],
          ['poweroff', 'moon', 'Lights off'],
        ].map(([a, ic, t]) => btn('bulk:' + a, ic, t)),
      ) +
      sub('Placement order') +
      hint('Tap a name to remove it. Tap pieces on the map to add them to the end.') +
      order
        .map((id, n) =>
          full('drop:' + id, 'x', n + 1 + ' · ' + nameOf(rendered.items.find((i) => i.id === id))),
        )
        .join(''),
  ]
}
function paintSettings() {
  const material = tool === 'paint',
    kind = get(material ? paint : asset)?.kind
  return [
    'Paint brush',
    sub(get(material ? paint : asset)?.name || 'Brush') +
      select(
        'radius',
        'Brush width',
        [
          [0, '1 tile'],
          [1, '3 tiles'],
          [2, '5 tiles'],
          [3, '7 tiles'],
        ],
        radius,
      ) +
      select('brushShape', 'Shape', ['round', 'square'], brushShape) +
      (kind === 'wall' ? select('edge', 'Grid line', edges, edge === 'all' ? 'n' : edge) : '') +
      (!material
        ? select(
            'spacing',
            'Min. spacing',
            [1, 2, 3, 4].map((n) => [n, n + ' grid' + (n > 1 ? 's' : '')]),
            spacing,
          ) +
          (['wall', 'roof'].includes(kind)
            ? hint('Matching segments use the selected grid line or ceiling height.')
            : row(
                btn('vary', 'rotate-cw', 'Vary size & turn', tag(scatterStyle)),
                btn('replacePaint', 'layers', 'Allow stacking', tag(replacePaint)),
              ))
        : hint(
            get(paint)?.liquid
              ? 'Fills each touched tile with this liquid using the selected depth, direction and speed.'
              : 'Coats the touched face. Drag along a wall to change its finish.',
          )) +
      hint(
        'Drag across surfaces. Each stroke is one edit. Use two fingers to move the camera or pause the brush.',
      ) +
      row(btn('brushstart', 'paintbrush', 'Paint', 'gold'), btn('brushend', 'x', 'Stop')),
  ]
}
function brushToggle(value) {
  if (value && !canPaint()) return
  painting = value
  paintStroke = null
  cells = []
  anchor = anchorSurface = null
  dragSculpt = false
  selectMode = 'one'
  closeSheet()
  refresh()
}
function brushSample(v, t) {
  if (!v.stroke.sample(t?.cell)) return
  paintStroke = Array.from(v.stroke.covered.values())
  view.mark(markOpts())
  const n = $('strokeCount')
  if (n) n.textContent = paintStroke.length + ' tiles'
}
function finishBrush(v) {
  const covered = v.stroke.covered
  paintStroke = null
  if (!covered.size) return markAndShow()
  if (paintingCover()) return coverStroke(v)
  const material = tool === 'paint',
    id = material ? paint : asset,
    d = get(id)
  if (!d || !canPaint() || !painting) return markAndShow()
  const changed = edit('Paint ' + d.name, (w) => {
    const occupancy = material || replacePaint ? null : footprintIndex(w, get)
    const seen = new Set(
      w.items
        .filter((i) => i.asset === id)
        .map((i) => Math.round(i.x) + ',' + Math.round(i.z) + ',' + Math.round(i.y * 4)),
    )
    for (const c of w.cells) {
      if (!covered.has(c.id) || !same(covered.get(c.id), c)) continue
      if (c.openTop && (!material || d.liquid)) continue
      if (material) {
        if (d.liquid) {
          c.liquid = id
          c.level = c.y + depth
          c.flow = flow
          c.speed = current
        } else {
          c.faces ??= {}
          c.faces[v.face] = id
        }
      } else if (d.kind === 'wall' || d.kind === 'roof') {
        const roof = d.kind === 'roof',
          [dx, dz] = roof ? [0, 0] : directions[edge] || directions.n
        const p = { x: c.x + dx * 0.5, y: c.y + (roof ? 1.5 : 0), z: c.z + dz * 0.5 }
        if (!w.items.some((i) => get(i.asset)?.kind === d.kind && dist(p, i) < 0.02))
          w.items.push({
            id: uid(),
            asset: id,
            ...p,
            rot: dx ? 90 : 0,
            scale: 1,
            role: 'object',
            ...(host() && (privatePlace || c.private) ? { private: true } : {}),
          })
      } else {
        const p = { x: c.x, z: c.z, y: c.liquid ? c.level : floor(w, c.x, c.z, c.y) }
        if (c.liquid && opts.waterView !== 'above')
          Object.assign(p, { y: bedAt(c), anchorMode: 'bed', offsetY: 0 })
        if (!replacePaint && seen.has(c.x + ',' + c.z + ',' + Math.round(p.y * 4))) continue
        const candidate = {
          id: uid(),
          asset: id,
          ...p,
          rot: scatterStyle ? Math.random() * 360 : 0,
          scale: scatterStyle ? 0.8 + Math.random() * 0.4 : 1,
          role: d.kind === 'monster' ? 'monster' : id === 'trap' ? 'trap' : 'object',
          ...(host() && (privatePlace || id === 'trap' || c.private) ? { private: true } : {}),
        }
        if (occupancy && !fitFootprint(w, candidate, get, occupancy).ok) continue
        occupancy?.reserve(candidate)
        w.items.push(candidate)
      }
    }
  })
  if (!changed) note('No clear tiles to paint. Check support and stacking.')
  markAndShow()
}
function canInteract() {
  return mayEdit() && !hiddenHud && role() !== 'table' && curtain.hidden && !queue
}
function dropPoint(t, moving) {
  if (!t?.cell || t.cell.openTop) return null
  const point = movePoint(t, moving)
  const bridge = shown.items.find(
    (i) =>
      get(i.asset)?.shape === 'bridge' && Math.abs(i.z - point.z) < 0.55 && Math.abs(i.x - point.x) < 1.7,
  )
  if (bridge && opts.waterView === 'above') point.y = Math.max(point.y, bridge.y + 0.16 * (bridge.scale || 1))
  return moveWithAnchor(moving, point, shown)
}
const pointerActions = {
  wants() {
    return (
      canInteract() &&
      (!sideButton.hidden ||
        painting ||
        tool === 'marker' ||
        (mode === 'Move' && tool === 'select' && !multi && can('move')))
    )
  },
  begin(t, e) {
    if (!t) return
    if (!sideButton.hidden && directions[t.face] && t.cell && cells.includes(t.cell.id))
      return beginSide(e, t.face, t.cell)
    if (painting && canPaint()) {
      const v = {
        kind: 'brush',
        stroke: paintingCover()
          ? strokeTiles(
              shown.cells.filter((c) => !layers.effective.has(c.id)),
              coverPaintRadius,
              1,
              'round',
              t.face || 'top',
            )
          : strokeTiles(shown.cells, radius, tool === 'paint' ? 1 : spacing, brushShape, t.face || 'top'),
        face: t.face || 'top',
      }
      brushSample(v, t)
      return v
    }
    if (tool === 'marker') {
      if (t.item && t.item.id === ownHero()?.id) return { kind: 'aim', origin: true }
      traceTarget(t)
      return { kind: 'aim' }
    }
    if (
      mode === 'Move' &&
      t.item &&
      (opts.instantDrag || selected === t.item.id) &&
      !isStructure(t.item) &&
      !multi &&
      can('move')
    ) {
      return { kind: 'drag', i: t.item, origin: pos(t.item), last: 0 }
    }
  },
  hover: traceTarget,
  move(v, t, e) {
    if (!canInteract()) return
    if (v.kind === 'side') return moveSide(v, e)
    if (v.kind === 'brush') return brushSample(v, t)
    if (v.kind === 'aim') return traceTarget(t)
    const p = dropPoint(t, v.i)
    if (!p) return
    if (!v.active) {
      v.active = true
      activePick = null
      selected = v.i.id
      closeSheet()
      markAndShow()
    }
    const moved = !dragPreview || dist(dragPreview, p) > 0.001
    dragPreview = { id: v.i.id, ...p }
    if (moved) {
      view.mark(markOpts())
      const title = hud.querySelector('.context-title')
      if (title) title.textContent = fitInfo({ ...v.i, ...p })
    }
    view.transform(v.i.id, p)
    view.trace(v.origin, p, 'Move')
    if (!v.i.private && !v.i.hidden && !t?.cell?.private && performance.now() - v.last > 120) {
      session.preview({ ...p, label: 'Moving' })
      v.last = performance.now()
    }
  },
  end(v, t, gesture) {
    if (!canInteract()) return this.cancel(v)
    if (v.kind === 'side') {
      endSide(v, !gesture)
      if (!gesture) tap(t)
      return
    }
    if (v.kind === 'brush') {
      brushSample(v, t)
      return finishBrush(v)
    }
    if (v.kind === 'aim') {
      view.trace()
      return tap(t)
    }
    if (!gesture) return pickPiece(v.i)
    dragPreview = null
    view.trace()
    const p = dropPoint(t, v.i),
      i = rendered.items.find((i) => i.id === v.i.id)
    if (!i || !p || !can('move') || mode !== 'Move' || dist(v.origin, i) > 0.001) {
      if (i) view.transform(i.id, i)
      return note('Drop cancelled. Choose an unchanged piece and a visible surface.')
    }
    selected = i.id
    if (!updateItem(p, 'Move ' + nameOf(i), i.id) || (!host() && live)) view.transform(i.id, i)
    markAndShow()
  },
  cancel(v) {
    if (v.kind === 'side') return endSide(v, true)
    const i = rendered.items.find((i) => i.id === v.i?.id)
    if (i) view.transform(i.id, i)
    view.trace()
    dragPreview = paintStroke = null
    if (v.kind === 'brush' || v.kind === 'drag') markAndShow()
  },
}
const areaFactor = (v) => Math.max(1, Math.min(16, Math.round(Number(v)) || 4))
// Layer settings only operate on the current seat's projection.
let railDrag = null,
  cutPoint = null,
  cutFollow = '',
  cutScope = 'local',
  cutSolo = false,
  cutSnap = true,
  cutLock = null,
  cuttingAbove = false,
  allAbove = false,
  foldedRail = false,
  cutFrame = 0,
  depthOwner = '',
  valueTimer = 0
const cutDM = () => mayEdit() && dm() && mode !== 'Play'
const cutLocal = () => !onStage && !display && !locked && !(role() === 'table' && session.blackout)
const cutScene = () => (cuttingAbove ? cutLocal() : cutDM()) && opts.cut && viewFloor !== null
const depthName = () =>
  !opts.cut ? 'off' : cutScene() ? (cuttingAbove ? 'above' : cutSolo ? 'layer' : 'slice') : opts.cutMode
const layerNames = {
  auto: 'Auto',
  surface: 'Surface',
  above: 'Hide above',
  layer: 'Isolate',
  slice: 'Slice',
  off: 'Off',
}
const floorLabel = (n) => (n > 0 ? '+' + num(n) : String(num(n)).replace('-', '−'))
const cutSheet = () => ['cutSettings', 'cutAdvanced', 'floorEntry'].includes(sheet)
const lockedDepth = () => cutLock && cuttingAbove
function cutOrigin() {
  const cam = view.cutFocus?.(),
    [x, y, z] = view.snap().at
  return cutLock || ($('map').dataset.mode === 'pin' && cam) || coverFocus(shown) || cam || { x, y, z }
}
function cutSteps() {
  if (cuttingAbove) return floorsFor(shown)
  return layerStops(shown, cutPoint || cutOrigin(), cutScope, cutRadius(opts.cutArea))
}
function clearDepth() {
  if (cutFrame) cancelAnimationFrame(cutFrame)
  clearTimeout(valueTimer)
  cutFrame = valueTimer = 0
  railDrag = null
  cutPoint = cutLock = null
  cutFollow = ''
  cuttingAbove = allAbove = cutSolo = foldedRail = false
  viewFloor = null
}
function startDepth(solo = false, above = false) {
  if (!cutLocal() || (!above && !cutDM())) return
  const p = cutScene() ? { ...(cutPoint || cutOrigin()), y: viewFloor } : cutOrigin()
  clearDepth()
  cutPoint = pos(p)
  opts.cut = true
  cutSolo = solo
  cuttingAbove = above
  const room = strata(shown).find(p, true)
  const floor = room?.lo ?? p.y
  if (above) {
    const stops = cutSteps()
    if (!stops.length) {
      clearDepth()
      opts.cutMode = 'auto'
      return note('No visible floor to select.')
    }
    const y = roomHeight(shown, p) ?? floor
    viewFloor = nearestFloor(stops, y).y
  } else viewFloor = floor
}
function chooseRoom(i) {
  cutPoint = pos(i)
  const floor = roomHeight(shown, i) ?? i.y
  if (cuttingAbove) {
    allAbove = false
    viewFloor = nearestFloor(cutSteps(), floor)?.y ?? floor
  } else viewFloor = cutSolo ? floor : Math.max(i.y, floor)
}
function revealLayer(i) {
  if (!i || !cutLocal() || (!cutLock && !cutScene() && !cutFollow) || lockedDepth()) return
  if (cutLock && !cutScene()) {
    cutLock = pos(i)
    refresh()
    return
  }
  if (!cutScene()) return
  cutLock = null
  cutFollow = ''
  chooseRoom(i)
  refresh()
}
function depthMap(map) {
  if (!cutScene()) return map
  if (cutFollow) {
    const i = shown.items.find((i) => i.id === cutFollow)
    if (i) chooseRoom(i)
    else cutFollow = ''
  }
  if (cuttingAbove) {
    const stops = cutSteps()
    if (!stops.length) {
      clearDepth()
      return map
    }
    // Changing a seat, travelling, or losing sight can't retain a private
    // elevation as an option in the public slider.
    if (!cutDM()) viewFloor = nearestFloor(stops, viewFloor).y
    return allAbove ? map : hideAbove(map, viewFloor, new Set(layers.forced))
  }
  return sliceWorld(map, cutPoint || cutOrigin(), {
    mode: cutSolo ? 'layer' : 'slice',
    height: viewFloor,
    scope: cutScope,
    radius: cutRadius(opts.cutArea),
    forced: new Set(layers.forced),
  })
}
function depthSetting() {
  const stops = cutSteps()
  const snapped = (cutSnap || cuttingAbove) && !!stops.length
  const lo = stops[0]?.y ?? viewFloor,
    hi = stops.at(-1)?.y ?? viewFloor
  const value = allAbove ? stops.length : snapped ? stops.indexOf(nearestFloor(stops, viewFloor)) : viewFloor
  const spec = snapped
    ? [0, Math.max(1, stops.length - (cuttingAbove ? 0 : 1)), 1]
    : [Math.min(lo - 1, viewFloor), Math.max(hi + 2, viewFloor), 0.125]
  return { value, spec, stops, snapped }
}
function depthControl(rail = false) {
  if (!cutScene()) return ''
  const { value, spec } = depthSetting()
  const text = allAbove ? 'All' : floorLabel(viewFloor)
  const label = layerNames[depthName()]
  const valueButton = rail
    ? '<button type="button" class="depth-label" data-a="depth:value" title="Set height · Double-tap for Auto" aria-label="Floor ' +
      text +
      ' · double-tap for Auto">' +
      text +
      '</button>'
    : ''
  return (
    '<div class="cut-slider">' +
    valueButton +
    range('cutDepth', label, value, ...spec)
      .replace('<output>' + num(value) + '</output>', '<output>' + text + '</output>')
      .replace('type="range"', 'type="range" aria-label="' + label + '" aria-valuetext="' + text + '"') +
    '</div>'
  )
}
function findFloor() {
  if (!cutScene() || !cuttingAbove || allAbove) return
  const [x, , z] = view.snap().at
  const stop = nearestFloor(cutSteps(), viewFloor)
  if (!stop) return
  let best = null,
    distance = Infinity
  for (const { c } of stop.tiles.values()) {
    const d = (x - c.x) ** 2 + (z - c.z) ** 2
    if (d < distance) {
      best = c
      distance = d
    }
  }
  if (!best) return
  cutPoint = { x: best.x, y: stop.y, z: best.z }
  if (cutLock) cutLock = { ...cutPoint }
  if (sheet) closeSheet()
  view.look(cutPoint, Math.max(8, Math.min(20, Math.sqrt(stop.tiles.size) * 1.25)), true)
  refresh()
}
function layerButton() {
  const mode = depthName(),
    manual = cutScene()
  const title =
    'Layers · ' +
    layerNames[mode] +
    (manual ? ' ' + (allAbove ? 'All' : floorLabel(viewFloor)) : '') +
    ' · Hold for controls'
  const caption = manual
    ? allAbove
      ? 'All'
      : floorLabel(viewFloor)
    : mode === 'surface'
      ? 'Top'
      : layerNames[mode]
  return (
    '<button type="button" aria-haspopup="dialog" data-a="layerKey" class="layer-key icon ' +
    (manual ? 'on' : opts.cut ? 'auto' : '') +
    '" title="' +
    title +
    '" aria-label="' +
    title +
    '"><span>' +
    I('layers', 18) +
    '<small>' +
    esc(caption) +
    '</small></span></button>'
  )
}
const cutChoice = (name, label) => btn('depth:' + name, 'layers', label, tag(depthName() === name))
const avatarForCut = () =>
  shown.items.find((i) => i.id === (activePick?.itemId || selected || session.assigned || organiser.chosen))
const cutB = (key, icon, label) => btn('depth:' + key, icon, label, tag(opts[key]))
function cutPanel() {
  const avatar = avatarForCut()
  const follow = avatar && cutFollow === avatar.id
  return (
    '<div class="layer-quick">' +
    grid([cutChoice('auto', 'Auto'), cutChoice('above', 'Hide above'), cutChoice('off', 'Off')], 3) +
    (cutScene()
      ? depthControl() +
        row(
          cuttingAbove && !allAbove ? btn('depth:find', 'focus', 'Find floor') : '',
          btn('depth:lock', cutLock ? 'lock' : 'pin', cutLock ? 'Unlock' : 'Lock', tag(!!cutLock)),
          btn('depth:done', 'check', 'Show slider', 'gold'),
        )
      : hint('Tap Layers to cycle through Auto, Hide above and Off. Hold for these controls.')) +
    select(
      'wallHeight',
      'Foreground walls',
      [
        ['full', 'Full height'],
        ['reduced', 'Reduced · 1 grid'],
        ['low', 'Low · ¼ grid'],
        ['foundation', 'Foundation · 0.08'],
        ['hidden', 'Hidden'],
      ],
      opts.wallHeight,
    ) +
    range('cutArea', 'Opening size', areaFactor(opts.cutArea), 1, 16).replace('</output>', '×</output>') +
    grid([
      cutB('actorFade', 'eye', 'Fade creatures'),
      avatar
        ? btn('depth:follow', 'focus', follow ? 'Following' : 'Follow selected', tag(follow))
        : '<button disabled>Select to follow</button>',
    ]) +
    btn('depth:advanced', 'settings-2', 'Advanced options') +
    '</div>'
  )
}
function cutAdvanced() {
  return (
    btn('cutSettings', 'layers', 'Quick controls') +
    grid([
      cutChoice('auto', 'Auto'),
      cutChoice('surface', 'Surface'),
      ...(cutDM() ? [cutChoice('layer', 'Isolate layer'), cutChoice('slice', 'Exact slice')] : []),
      btn('depth:reset', 'undo-2', 'Reset'),
    ]) +
    (cutDM() && cutScene() && !cuttingAbove
      ? depthControl() +
        row(
          btn('lowerfloor', 'minus', 'Lower'),
          btn('depth:snap', 'layers', cutSnap ? 'Snap' : 'Free', tag(cutSnap)),
          btn('upperfloor', 'plus', 'Raise'),
        ) +
        select(
          'cutScope',
          'Extent',
          [
            ['local', 'Local'],
            ['connected', 'Connected'],
            ['world', 'Loaded world'],
          ],
          cutScope,
        ) +
        hint(
          cutSolo
            ? 'Only the connected floor and its occupants are visible.'
            : 'Exact slice cuts at a fixed height. Switch to Free for fractional heights.',
        ) +
        btn('depth:done', 'check', 'Show map & depth slider', 'gold')
      : '') +
    select(
      'section',
      'Vertical section',
      [
        ['camera', 'Camera-facing'],
        ['focus', 'Focus opening'],
        ['full', 'Full cross section'],
      ],
      opts.section,
    ) +
    cutAreaControl() +
    select(
      'cutSense',
      'Strength',
      ['auto', 'minimal', 'conservative', 'standard', 'wide', 'maximum'],
      opts.cutSense,
    ) +
    sub('Centre detection') +
    hint(
      'In free view, nearby floor samples guide the cutaway through split passages. A pin or selected miniature takes precedence.',
    ) +
    select(
      'cutBias',
      'Preference',
      [
        ['current', 'Current layer'],
        ['nearest', 'Nearest'],
        ['central', 'Centre'],
      ],
      opts.cutBias,
    ) +
    range('cutRadiusPct', 'Radius · % of short edge', opts.cutRadiusPct, 2, 40) +
    range('cutLimit', 'Radius limit · grids', opts.cutLimit, 1, 30) +
    range('cutDelay', 'Change delay · ms', opts.cutDelay, 0, 1500, 50) +
    cutB('cutGuide', 'focus', 'Show sample area') +
    sub('Foreground creatures') +
    grid([
      cutB('actorFade', 'eye', 'Fade'),
      cutB('actorRing', 'circle', 'Base ring'),
      cutB('actorPass', 'hand', 'Tap through'),
    ]) +
    range('actorOpacity', 'Minimum opacity · %', opts.actorOpacity, 5, 95, 5) +
    range('actorRadius', 'Fade radius · grids', opts.actorRadius, 0.25, 5, 0.25) +
    range('actorTime', 'Transition · ms', opts.actorTime, 0, 1000, 25) +
    hint('Tap through applies to creatures below half opacity. Selected creatures remain solid.')
  )
}
function depthAction(id) {
  if (!cutLocal()) return
  if (id === 'done') {
    foldedRail = false
    return closeSheet()
  }
  if (id === 'advanced') return openSheet('cutAdvanced')
  if (id === 'fold') {
    foldedRail = !foldedRail
    return depthHUD()
  }
  if (id === 'find') return findFloor()
  if (id === 'value') {
    if (valueTimer) {
      clearTimeout(valueTimer)
      valueTimer = 0
      return depthAction('auto')
    }
    valueTimer = setTimeout(() => {
      valueTimer = 0
      if (!cutScene()) return
      if (!cutDM()) return openSheet('cutSettings')
      openSheet('floorEntry')
      const entry = $('depth-number')
      entry.focus()
      entry.select()
    }, 290)
    return
  }
  if (id === 'set' && cutScene() && cutDM()) {
    const v = $('depth-number')?.valueAsNumber
    if (!Number.isFinite(v) || Math.abs(v) > 5000) return note('Enter a height from −5000 to 5000.')
    cutFollow = ''
    viewFloor = v
    allAbove = false
    if (cutLock) cutLock.y = v
    if (!cuttingAbove) cutSnap = false
    closeSheet()
  } else if (id === 'above') startDepth(false, true)
  else if (['auto', 'surface', 'off', 'reset'].includes(id)) {
    clearDepth()
    if (id === 'reset') {
      Object.assign(opts, cutDefaults, { cutArea: 4 })
      cutScope = 'local'
      cutSnap = true
    }
    opts.cut = id !== 'off'
    opts.cutMode = id === 'surface' ? 'surface' : 'auto'
  } else if (['actorFade', 'actorRing', 'actorPass', 'cutGuide'].includes(id)) opts[id] = !opts[id]
  else if (id === 'lock') {
    if (cutLock) cutLock = null
    else {
      cutFollow = ''
      const p = cutScene() ? { ...(cutPoint || cutOrigin()), y: viewFloor } : cutOrigin()
      cutLock = pos(p)
      opts.cut = true
    }
  } else if (id === 'follow') {
    const avatar = avatarForCut()
    if (avatar) {
      if (!cutScene()) startDepth(false, true)
      cutFollow = cutFollow === avatar.id ? '' : avatar.id
      cutLock = null
    }
  } else if (cutDM()) {
    if (id === 'snap') cutSnap = !cutSnap
    if (id === 'slice' || id === 'layer') {
      if (cutScene() && !cuttingAbove) cutSolo = id === 'layer'
      else startDepth(id === 'layer')
    }
  }
  prefs()
  refresh()
  reopen()
}
function stepFloor(up) {
  if (!cutLocal() || (!cutScene() && !cutDM())) return
  if (!cutScene()) startDepth()
  const stops = cutSteps()
  cutFollow = ''
  if (allAbove) {
    if (up) return
    allAbove = false
    viewFloor = stops.at(-1)?.y ?? viewFloor
  } else if (!cutSnap && !cuttingAbove) viewFloor += up ? 1 : -1
  else {
    const next = up
      ? stops.find((r) => r.y > viewFloor + 0.001)
      : stops
          .slice()
          .reverse()
          .find((r) => r.y < viewFloor - 0.001)
    if (next) viewFloor = next.y
    else if (up) {
      if (cuttingAbove) allAbove = true
      else {
        clearDepth()
        opts.cut = false
        prefs()
      }
    }
  }
  if (cutLock) cutLock.y = viewFloor
  refresh()
  reopen()
}
function depthValue(el, live = false) {
  if (!cutScene()) return
  cutFollow = ''
  const { stops, snapped } = depthSetting(),
    n = +el.value
  allAbove = cuttingAbove && n >= stops.length
  viewFloor = snapped ? stops[Math.max(0, Math.min(stops.length - 1, Math.round(n)))].y : n
  if (cutLock) cutLock.y = viewFloor
  const text = allAbove ? 'All' : floorLabel(viewFloor)
  el.previousElementSibling.value = text
  el.setAttribute('aria-valuetext', text)
  const badge = el.closest('.cut-slider')?.querySelector('.depth-label')
  if (badge) badge.textContent = text
  if (cutFrame) cancelAnimationFrame(cutFrame)
  cutFrame = 0
  // Scrubbing does not change focus or reset the camera. Coalesce input,
  // showing the resulting plan while slower devices wait for release.
  if (live) {
    if (cuttingAbove) previewFloor()
    if (shown.cells.length > 2500 || opts.quality === 'ultra') return
    cutFrame = requestAnimationFrame(() => {
      cutFrame = 0
      refresh()
    })
  } else {
    floorPeek.hidden = true
    refresh()
    depthHUD()
  }
}
const depthRail = document.createElement('aside'),
  floorPeek = document.createElement('div')
depthRail.className = 'cut-depth float'
depthRail.hidden = floorPeek.hidden = true
floorPeek.className = 'floor-peek float'
floorPeek.innerHTML = '<canvas width="136" height="136"></canvas><strong></strong>'
$('app').append(depthRail, floorPeek)
function previewFloor() {
  const { stops } = depthSetting()
  const row = nearestFloor(stops, viewFloor)
  if (!row || !row.tiles.size || sheet) return
  const canvas = floorPeek.firstElementChild,
    ctx = canvas.getContext('2d')
  floorPeek.hidden = false
  floorPeek.lastElementChild.textContent = allAbove ? 'All floors' : 'Floor ' + floorLabel(viewFloor)
  canvas.hidden = allAbove
  if (allAbove) return
  ctx.clearRect(0, 0, 136, 136)
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity
  for (const { c } of row.tiles.values()) {
    minX = Math.min(minX, c.x)
    maxX = Math.max(maxX, c.x)
    minZ = Math.min(minZ, c.z)
    maxZ = Math.max(maxZ, c.z)
  }
  const scale = 128 / Math.max(maxX - minX + 1, maxZ - minZ + 1)
  const x = (n) => 68 + (n - (minX + maxX) / 2) * scale,
    z = (n) => 68 + (n - (minZ + maxZ) / 2) * scale
  for (const { c } of row.tiles.values()) {
    ctx.fillStyle = c.liquid ? '#60b8de' : '#9ad6bc'
    ctx.fillRect(x(c.x) - scale / 2, z(c.z) - scale / 2, Math.ceil(scale), Math.ceil(scale))
  }
}
function depthHUD() {
  depthRail.hidden = !cutScene() || hiddenHud || !!editor
  if (depthRail.hidden) {
    floorPeek.hidden = true
    depthRail.replaceChildren()
    return
  }
  if (railDrag || depthRail.querySelector('input:active')) return
  const html = foldedRail
    ? ib('depth:fold', 'chevrons-up-down', 'Show floor slider')
    : ib('upperfloor', 'plus', 'Raise depth') +
      depthControl(true) +
      ib('lowerfloor', 'minus', 'Lower depth') +
      ib('depth:lock', cutLock ? 'lock' : 'pin', cutLock ? 'Unlock floor' : 'Lock floor', tag(!!cutLock)) +
      ib('depth:fold', 'chevrons-up-down', 'Collapse floor slider') +
      (cuttingAbove && !allAbove ? ib('depth:find', 'focus', 'Find floor', 'find-level') : '')
  depthRail.classList.toggle('folded', foldedRail)
  if (depthRail.dataset.content !== html || !depthRail.firstChild) {
    const restore = document.activeElement?.closest('.cut-depth') && document.activeElement?.type === 'range'
    depthRail.dataset.content = html
    depthRail.innerHTML = html
    if (restore) depthRail.querySelector('input')?.focus({ preventScroll: true })
  }
}
function cutAreaControl() {
  return (
    range('cutArea', 'Cutaway area', areaFactor(opts.cutArea), 1, 16).replace('</output>', '×</output>') +
    hint(
      (opts.cut ? '' : 'Cutaway is off. ') +
        '1× is the original opening. 4× is the default. This changes only your camera, never character sight.',
    )
  )
}
const opens = (d) =>
  d?.open != null ||
  ['door', 'iron-gate', 'chest', 'cupboard', 'wardrobe', 'bridge', 'gate'].includes(d?.shape)
const powered = (i, d) =>
  ['light', 'effect'].includes(d?.kind) || ['torch', 'lantern'].includes(get(i.weapon || d?.weapon)?.shape)
function canQuick(i) {
  return (
    i &&
    i.id === selected &&
    mayEdit() &&
    dm() &&
    mode !== 'Play' &&
    tool === 'select' &&
    !multi &&
    !queue &&
    (can('move') || (isStructure(i) && mode === 'Build' && can('build')))
  )
}
const canTransform = (i) => !isStructure(i) || (mode === 'Build' && can('build'))
function cameraCluster() {
  const available = activePick || cells.length || distantId ||
    shown.items.some(i => i.id === selected || i.id === organiser.chosen)
  return (
    '<div class="camera-cluster">' +
    cameraButton(pan) +
    (available ? ib('focusLock', 'focus', 'Focus and lock camera on selection', 'pin-alt') : '') +
    ib('focusUnlock', 'lock', 'Unlock camera', 'release-pin sel') +
    '</div>'
  )
}
function pieceControls(i, d, description) {
  const edit = canQuick(i),
    transform = edit && canTransform(i),
    actor = ['hero', 'monster'].includes(d?.kind),
    articulated = !actor && d?.parts?.length,
    open = i.open ?? d?.open,
    hasPose = actor || articulated,
    visibility = i.private ? 'Host only' : i.hidden ? 'Hidden' : i.invisible ? 'Invisible' : '',
    text = (visibility ? visibility + ' · ' : '') + description
  const number = (key, label, v) =>
    '<label class="piece-field">' +
    label +
    '<input aria-label="' +
    label +
    '" data-quick="' +
    key +
    '" type="number" step="any" value="' +
    esc(Math.round(v * 1000) / 1000) +
    '"></label>'
  const pose = hasPose
    ? select('pose', 'Pose', choices.pose, i.pose || d?.pose || 'stand')
        .replace('class="field"', 'class="piece-field pose"')
        .replace('data-f="pose"', 'data-quick="pose" aria-label="Pose"')
    : ''
  const state =
    (opens(d) || articulated
      ? i.locked
        ? ib('quick:lock', 'lock', 'Unlock', 'sel')
        : btn(
            'quick:toggleopen',
            open ? 'door-closed' : 'door-open',
            hasPose ? '' : open ? 'Close' : 'Open',
            '',
            open ? 'Close piece' : 'Open piece',
          )
      : '') +
    (powered(i, d) || articulated
      ? btn(
          'quick:power',
          'zap',
          hasPose ? '' : i.on === false ? 'On' : 'Off',
          tag(i.on !== false),
          i.on === false ? 'Turn on' : 'Turn off',
        )
      : '')
  return (
    '<div class="piece-quick" data-piece="' +
    esc(i.id) +
    '">' +
    '<div class="piece-line"><div class="context-title" title="' +
    esc(text) +
    '"><b>' +
    esc(nameOf(i)) +
    '</b><small>' +
    esc(visibility || description.split(' · ').slice(1).join(' · ')) +
    '</small></div>' +
    (edit
      ? ib(
          'quick:hidden',
          i.hidden ? 'eye-off' : 'eye',
          i.hidden ? 'Unhide piece' : 'Hide piece',
          tag(i.hidden),
        )
      : '') +
    btn('inspect', 'settings-2', 'Details') +
    ib('stop', 'x', 'Cancel selection') +
    '</div>' +
    (transform
      ? '<div class="piece-line fields">' +
        btn('move', 'move', hasPose && state ? '' : 'Move', 'gold', 'Move') +
        pose +
        state +
        number('height', 'Height', i.y) +
        number('rotation', 'Turn °', i.rot || 0) +
        '</div>'
      : edit && state
        ? '<div class="piece-line structural">' +
          state +
          '<small>Height ' +
          num(i.y) +
          ' · ' +
          num(i.rot || 0) +
          '° · Move in Build</small></div>'
        : '') +
    '</div>'
  )
}
function changeQuick(el) {
  const i = item()
  if (
    !el.isConnected ||
    sheet ||
    !canQuick(i) ||
    !canTransform(i) ||
    el.closest('[data-piece]')?.dataset.piece !== i.id
  )
    return
  const key = el.dataset.quick,
    v = el.value
  if (key === 'pose' && choices.pose.includes(v)) return updateItem({ pose: v }, 'Change pose')
  const prior = key === 'height' ? i.y : i.rot || 0
  if (v.trim() !== '' && Number.isFinite(+v)) {
    if (key === 'height' && updateItem(altitudeEdit(i, +v, shown), 'Change elevation')) return
    if (key === 'rotation' && updateItem({ rot: heading(+v) }, 'Turn ' + nameOf(i))) return
  }
  el.value = prior
}

function quickBar() {
  let build = mode === 'Build',
    play = mode === 'Play',
    picked = item(),
    actions = '',
    msg = '',
    rail = '',
    extra = ''
  const stopBtn = ib('stop', 'x', 'Cancel tool')
  const short = (s, n = 20) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
  const planeName = () => faces.find(([k]) => k === face)?.[1] || title(face)
  if (!live && dm() && !queue)
    extra =
      '<div class="float drafts">' +
      btn('apply', 'check', 'Apply ' + draftUndo.length, 'gold') +
      ib('discard', 'x', 'Discard draft') +
      '</div>'
  if (!play && !queue && !painting) {
    if (
      can('move') &&
      ((mode === 'Move' && tool === 'select') || (build && tool === 'select' && (picked || multi)))
    ) {
      rail += btn('multi', 'square-check', build ? 'Pieces' : 'Multi', tag(multi))
    }
    if (build && !picked && !multi && !['place', 'paste', 'attach', 'move'].includes(tool)) {
      rail +=
        btn('tilemulti', 'grid-2x2', 'Multi', tag(selectMode === 'multi')) +
        btn('tilebox', 'square-dashed', 'Box', tag(selectMode === 'box'))
    }
    if (dm()) rail += ib('undo', 'undo-2', 'Undo last edit', 'small-undo')
    if (dm() && (!live ? draftRedo.length : host() ? redo.length : session.canRedo))
      rail += ib('redo', 'redo-2', 'Redo last edit', 'small-undo')
  }
  if (queue) {
    const complete = queue.index >= queue.ids.length
    msg = complete
      ? 'All destinations chosen'
      : queue.index + 1 + ' of ' + queue.ids.length + ' · ' + short(nameOf(picked)) + ' · Tap destination'
    actions =
      btn('backstep', 'undo-2', 'Undo step') +
      (complete
        ? btn('stop', 'check', live ? 'Done' : 'Review draft', 'gold')
        : btn('skipstep', 'chevron-right', 'Skip')) +
      (!complete ? btn('stop', 'x', 'Cancel') : '')
  } else if (multi) {
    msg = order.length
      ? order.length + ' selected · Tap a piece to change the order'
      : 'Tap pieces in placement order'
    if (order.length)
      actions = btn('sequence', 'move', 'Move in order', 'gold') + btn('group', 'layers', 'Group')
    actions += stopBtn
  } else if (painting && paintingCover()) {
    msg = tool === 'coverPaint' ? 'Paint · ' + short(coverName) : 'Erase group membership'
    actions =
      btn('cover:tab:paint', 'settings-2', 'Brush ' + (2 * coverPaintRadius + 1)) +
      '<b id="strokeCount">Ready</b>' +
      btn('stop', 'check', 'Done', 'gold')
  } else if (painting) {
    msg = 'Drag to paint · ' + short(get(tool === 'paint' ? paint : asset)?.name || 'Brush', 22)
    actions =
      btn('brushsettings', 'settings-2', 'Brush ' + (radius * 2 + 1)) +
      '<b id="strokeCount">Ready</b>' +
      btn('brushend', 'check', 'Done', 'gold') +
      stopBtn
  } else if (tool === 'place') {
    const bounds = footprint({ asset, ...stamp }, get)
    msg =
      (privatePlace ? 'Private · ' : '') +
      'Tap to place ' +
      short(stamp?.name || get(asset)?.name || 'piece') +
      (bounds.solid ? ' · ' + bounds.width + ' × ' + bounds.depth : '')
    if (canPaint())
      actions =
        btn('brushstart', 'paintbrush', 'Paint', 'gold') + ib('brushsettings', 'settings-2', 'Brush settings')
    actions += stopBtn
  } else if (tool === 'marker') {
    msg = (picked ? short(nameOf(picked), 16) + ' · ' : '') + 'Tap a target or drag to aim'
    actions =
      btn(
        'markercycle',
        markerType === 'Move' ? 'footprints' : markerType === 'Attack' ? 'swords' : 'map-pin',
        markerType,
        'gold',
      ) +
      btn('pc', 'user-round', 'Hero') +
      stopBtn
  } else if (play && activePick) {
    msg = pickText()
    actions =
      (ownHero() ? btn('markLast', 'map-pin', 'Mark here', 'gold') : '') +
      ib('clearPick', 'x', 'Clear selection')
  } else if (play) msg = dm() ? 'Tap a hero to aim · Choose a view below' : 'Tap your hero to aim and turn'
  else if (['attach', 'move', 'paste'].includes(tool)) {
    msg =
      tool === 'paste'
        ? 'Tap to stamp the copied area'
        : tool === 'attach'
          ? 'Tap the carrier'
          : 'Tap a destination for ' + short(nameOf(picked))
    actions = stopBtn
  } else if (build && tools.includes(tool)) {
    msg = anchorSurface
      ? 'Choose the opposite corner'
      : cells.length
        ? cells.length +
          ' selected · ' +
          planeName() +
          ' · ' +
          (selectMode === 'one' ? 'Tap again to join' : selectMode === 'box' ? 'Box' : 'Multi')
        : 'Tap a surface to select'
    if (cells.length && !anchorSurface) {
      if (tool === 'terrain')
        actions =
          ib('down', 'arrow-down', 'Lower by ' + step) +
          btn('cycleStep', '', step + ' grid') +
          ib('up', 'arrow-up', 'Raise by ' + step) +
          ib('push', 'arrow-down-to-line', 'Push in') +
          ib('pull', 'arrow-up-from-line', 'Pull out')
      else if (tool === 'paint')
        actions = btn('coat', 'paint-bucket', 'Apply') + btn('brushstart', 'paintbrush', 'Paint', 'gold')
      else if (tool === 'wall')
        actions = btn('walladd', 'plus', 'Build', 'gold') + ib('wallremove', 'trash-2', 'Remove wall')
      else actions = btn('capture', 'copy', 'Copy') + (clip ? btn('paste', 'layers', 'Stamp') : '')
    } else if (tool === 'paint') actions = btn('brushstart', 'paintbrush', 'Paint', 'gold')
    actions += ib(tool, 'settings-2', 'Edit selection') + stopBtn
  } else if (distantId && fullDirectory() && tool === 'select' && !picked && !multi) {
    const far = atlasRoster(rendered, base).find((i) => i.id === distantId)
    if (far) {
      msg = short(nameOf(far)) + ' · Outside this region'
      actions = btn('focusActive', 'map', 'Load region', 'gold') + stopBtn
    } else distantId = pendingFocus = null
  } else if (picked) {
    const d = get(picked.asset, picked.pin)
    msg = short(nameOf(picked), 22) + ' · ' + fitInfo(picked)
    if (isFigure(d) && naturalSpan(d) * (picked.scale || 1) < 0.875 && nearbyFigures(picked).length > 1)
      msg = short(nameOf(picked), 17) + ' · Nearby in Details'
    actions = pieceControls(picked, d, msg)
    msg = ''
  } else if (activePick) {
    msg = pickText()
    actions = ib('clearPick', 'x', 'Clear selection')
  }
  const msgHtml = msg ? '<div class="context-title">' + esc(msg) + '</div>' : ''
  return (
    extra +
    (rail ? '<div class="float selection-rail">' + rail + '</div>' : '') +
    (actions || msg
      ? '<div class="context">' +
        msgHtml +
        (actions ? '<div class="float toolrow">' + actions + '</div>' : '') +
        '</div>'
      : '')
  )
}

function persist() {
  worlds = [local, ...worlds.filter((w) => w.id !== local.id).map(worldSummary)]
  saveWorld(local).catch((e) => note('Save failed · ' + e.message))
}
if (!worlds.length) persist()
function reset(clearSheet = true) {
  resetTools()
  dragSculpt = false
  who = null
  equipId = null
  selected = null
  anchor = null
  cells = []
  ghostMark = null
  tool = 'select'
  stamp = null
  clearDepth()
  clip = null
  privatePlace = false
  display = ''
  party = 'party'
  if (clearSheet) closeSheet()
}
function cleanDraft() {
  edited = null
  draftUndo = []
  draftRedo = []
}
function sessionChanged() {
  keepAwake()
  if (session.me && onStage) {
    stageVisible(false)
    closeSheet()
  }
  if (session.me) {
    lastSession = null
    arrival = ''
  }
  if (onStage) return
  changeStatus()
  if (editor && (!worldReady() || (session.me && !session.remote))) editor.close()
  const oldZone = base.zone
  const id = session.me?.id || ''
  if ((guestID || '') !== id) {
    guestID = id
    guestSent = false
    homeOnJoin = true
    reset()
    cleanDraft()
    undo = []
    redo = []
    live = true
    conflict = null
    mode = can('move') ? 'Move' : can('build') ? 'Build' : 'Play'
    driving = false
    hiddenHud = false
  }
  if ((order.length || queue) && !can('move')) reset()
  if (mode !== 'Play' && !can(mode.toLowerCase())) {
    mode = can('move') ? 'Move' : can('build') ? 'Build' : 'Play'
    reset()
  }
  if (!host() && session.remote && base !== session.remote) {
    if (base.id !== session.remote.id) {
      reset()
      cleanDraft()
      conflict = null
      homeOnJoin = true
    }
    if (edited) {
      let delta = difference(base, edited),
        updated = patch(session.remote, delta)
      if (updated) edited = updated
      else {
        conflict = delta
        cleanDraft()
        note('The area changed. Review your saved draft in Session.')
      }
    }
    epoch += base?.id !== session.remote.id ? 1 : 0
    base = session.remote
  } else if (host()) base = local
  if (session.assigned) {
    party = session.assigned
    if (guestSent) {
      import('./portraits.js').then((m) => m.closePortrait())
      guestSent = false
    }
  }
  if (!host() && !session.remote) {
    closeSheet()
    view.clear()
    organiser.reset()
    setHud('')
    curtainView()
    return
  }
  refresh()
  editor?.history()
  if (base.zone && oldZone && (oldZone.x !== base.zone.x || oldZone.z !== base.zone.z) && !editor)
    focusDetail(base.zone)
  if (homeOnJoin && (!session.me || session.remote?.cells.length)) {
    homeOnJoin = false
    const hero = shown.items.find((i) => i.id === session.assigned)
    if (hero && Math.hypot(hero.x, hero.z) > 12) view.look(hero, 11)
    else frameLocal()
  }
  if (pendingFocus && base.zone && oldZone && (oldZone.x !== base.zone.x || oldZone.z !== base.zone.z))
    resolveTravel()
  if (sheet === 'roster') refreshDirectory()
  if (
    ['session', 'marks', 'cast', 'inspect'].includes(sheet) &&
    !panel.querySelector('input:focus,select:focus')
  )
    openSheet(sheet, true)
}
let conflict = null
function curtainView() {
  let html = ''
  if (
    session.me &&
    (!session.remote ||
      (role() === 'table' && session.blackout) ||
      (role() === 'player' && !session.assigned))
  ) {
    let wait = role() === 'player' && !session.assigned && link.connected,
      blank = role() === 'table' && session.blackout
    html =
      '<img src="icons/mark.svg" width="74" alt=""><h1>' +
      (blank
        ? 'Intermission'
        : wait
          ? session.paused
            ? 'Session paused'
            : 'At the campfire'
          : link.connected
            ? 'Joining the table'
            : 'Waiting for the host') +
      '</h1><p>' +
      (wait
        ? session.paused
          ? 'The DM can resume this session.'
          : guestSent
            ? 'Character sent. The DM can now place your miniature.'
            : 'Create a miniature or choose a saved character while the DM sets the scene.'
        : blank
          ? 'The DM has paused the table display.'
          : 'The scene will appear when the host is ready.') +
      '</p>' +
      (wait && !frozen()
        ? btn('portrait', 'user-round', guestSent ? 'Edit character' : 'Choose character', 'gold')
        : '') +
      (wait ? guideLink('player', 'Player walkthrough') : '') +
      btn('leave', 'x', 'Leave session')
  } else if (locked && display === 'unlock') {
    html =
      '<h1>Return to the DM view</h1><input id="pin" type="password" inputmode="numeric" placeholder="Passcode" maxlength="18">' +
      btn('unlock', 'lock-open', 'Unlock', 'gold') +
      btn('stay', 'monitor', 'Back to table')
  }
  curtain.hidden = !html
  curtain.innerHTML = html
}
function commit(ops, label, author = 'host', record = true) {
  if (frozen() || !host() || !ops.length) return false
  let next = atlasPatch(local, ops)
  if (!next) return false
  const heroes = ops.some((o) => o.bucket === 'cells') ? next.items.filter((i) => i.role === 'pc') : []
  for (let op of ops)
    if (op.bucket === 'cells' && op.old && (!op.next || op.next.y < op.old.y - 1.1)) {
      let c = op.old
      if (
        heroes.some(
          (i) => Math.abs(i.x - c.x) < 0.51 && Math.abs(i.z - c.z) < 0.51 && Math.abs(i.y - c.y) < 0.3,
        )
      ) {
        note('Move the character off that tile first.')
        return false
      }
    }
  if (record) {
    undo.push({ ops, label })
    let total = 0
    for (let n = undo.length - 1; n >= 0; n--) {
      total += undo[n].ops.length
      if ((total > 40000 || undo.length - n > 60) && n < undo.length - 1) {
        undo.splice(0, n + 1)
        break
      }
    }
    redo = []
  }
  if (edited && author !== 'host') {
    let d = difference(local, edited),
      t = patch(next, d)
    if (t) edited = t
    else {
      conflict = d
      cleanDraft()
      note('An overlapping edit needs review in Session.')
    }
  }
  next.rev = local.rev + 1
  local = base = next
  captureSightings(local, get)
  if (editor) worldOps = ops
  persist()
  session.publish()
  refresh()
  return true
}
function edit(label, fn) {
  if (!mayEdit() || !dm()) return false
  let w = atlasEditCopy(edited || base)
  fn(w)
  let ops = difference(edited || base, w)
  const changed = { cells: new Set(), items: new Set() }
  for (const op of ops)
    if (
      op.old?.feature &&
      op.next &&
      !op.old.protected &&
      ['x', 'y', 'z', 'mat', 'asset', 'scale', 'rot', 'faces'].some((k) => !same(op.old[k], op.next[k]))
    ) {
      op.next.protected = true
      changed[op.bucket].add(op.id)
    }
  for (const bucket of ['cells', 'items'])
    if (changed[bucket].size)
      for (const row of w[bucket]) if (changed[bucket].has(row.id)) row.protected = true
  if (followAnchors(edited || base, w, ops)) ops = difference(edited || base, w)
  if (!ops.length) return false
  const affected = new Set(
    ops
      .filter(
        (o) =>
          o.bucket === 'cells' &&
          o.next &&
          (!o.old ||
            blockCeiling(o.next) !== blockCeiling(o.old) ||
            lowerBound(o.next) !== lowerBound(o.old)),
      )
      .map((o) => blockColumn(o.next)),
  )
  if (affected.size) {
    const columns = new Map()
    for (const c of w.cells) {
      const key = blockColumn(c)
      if (!affected.has(key)) continue
      const group = columns.get(key) || []
      if (
        group.some((b) => blockCeiling(b) > lowerBound(c) + 1e-6 && blockCeiling(c) > lowerBound(b) + 1e-6)
      ) {
        note('Another block occupies this height. Edit Block limits to separate the layers.')
        return false
      }
      group.push(c)
      columns.set(key, group)
    }
  }
  if (ops.some((op) => op.bucket === 'cells' && op.next && !validBounds(op.next))) {
    note('Check block limits. Open tops cannot hold liquids.')
    return false
  }
  if (!live) {
    draftUndo.push({ ops, label })
    draftRedo = []
    edited = w
    let p = ops[0].next
    if (p && !p.private && !p.hidden && Number.isFinite(p.x)) session.preview({ ...pos(p), label })
    refresh()
    return true
  }
  if (!host()) {
    if (dm() && session.edit(ops, label)) return true
    note('Reconnect to submit this edit.')
    return false
  }
  return commit(ops, label)
}
function applyDraft() {
  if (!mayEdit() || !edited) return
  let ops = difference(base, edited),
    d = edited
  cleanDraft()
  if (ops.length && host() && !commit(ops, 'Apply draft')) {
    edited = d
    return
  }
  if (!host() && ops.length && !session.edit(ops, 'Apply draft')) {
    edited = d
    note('Draft retained. Reconnect to publish.')
    return
  }
  live = true
  refresh()
}
function reverse(back) {
  if (!mayEdit()) return
  let s = live ? (back ? undo : redo) : back ? draftUndo : draftRedo,
    t = live ? (back ? redo : undo) : back ? draftRedo : draftUndo
  let e = s.at(-1)
  if (!e) return note('Nothing to ' + (back ? 'undo' : 'redo'))
  let ops = back ? inverse(e.ops) : e.ops
  if (live) {
    if (!commit(ops, e.label, 'host', false)) return note('A newer edit depends on that change.')
  } else {
    const next = patch(edited || base, ops)
    if (!next) return note('The draft has changed.')
    edited = next
  }
  t.push(s.pop())
  refresh()
  note((back ? 'Undid · ' : 'Redid · ') + e.label)
}
function markerVisible(a) {
  if (!display && mode !== 'Play') return true
  const q = a.anchor || a.target
  return shown.items.some((i) => i.id === a.pc) && visiblePoint(shown, q)
}
function markOpts() {
  const encounter = organiser.sync()
  const available = !organiser.context.disabled
  const dmMarkers = fullDirectory()
  const bearings = available
    ? bearingTargets(shown, {
        actors: dmMarkers ? organiser.rows : organiser.visible,
        current: dmMarkers ? organiser.e.current : encounter.current,
        turn: opts.turnBearing && organiser.e.running,
        group: dmMarkers ? opts.creatureBearings : 'off',
        order: organiser.order,
        watched: opts.watchedCharacters?.[shown.id] || [],
        selection: opts.selectionBearing && !display,
        pick: activePick,
        selected: selected || (!organiser.chosenFromMap && (dmMarkers ? organiser.chosen : encounter.selected)),
        name: nameOf,
      })
    : []
  return {
    encounter,
    bearings,
    orientationWorld: shown,
    cutLock: cutLocal() ? cutLock : null,
    cut: opts.cut && !allAbove,
    cutMode: cutScene() ? depthName() : opts.cutMode,
    activePick: display ? null : activePick,
    tinyTargets: !display && !painting && !['place', 'move', 'paste', 'sequence'].includes(tool),
    footprint: mayEdit() && mode !== 'Play' ? fitTiles() : [],
    step,
    ordered: display ? [] : order,
    pending: pending(),
    painting: painting && !display,
    aiming: tool === 'marker' && !ghostMark && !display,
    aimHeight: ghostMark && !display ? lift : null,
    aimFace: mode === 'Build' && !display && tools.includes(tool) ? (tool === 'wall' ? edge : face) : null,
    sculpt: dragSculpt && tool === 'terrain' && !display && mode === 'Build',
    selected: display ? null : selected || (mode === 'Play' ? activePick?.itemId : null),
    cells: display ? [] : paintStroke || (mode === 'Build' ? selectedCells() : []),
    markers: [
      ...(opts.showMarkers ? (inactiveView?.markers || session.markers).filter(markerVisible) : []),
      ...(!display && ghostMark ? [ghostMark] : []),
    ],
    ghost: !frozen() && dm() && !display && mode !== 'Play' ? session.ghost : null,
    names: opts.names,
    highlights: dm() && !display && mode !== 'Play' ? opts.highlights : [],
    ...coverOptions(),
  }
}
function refresh() {
  directoryCache = null
  if (onStage) return
  if (session.me && !session.remote) {
    curtainView()
    return
  }
  // Seed the first sighting in memory. Opening an existing world after an
  // upgrade must not write a new revision or replace its recovery snapshot.
  // The next world edit or encounter command saves sightings with that change.
  if (host() && !frozen()) captureSightings(local, get)
  rendered = frozen() ? base : edited || base
  let restricted = display || (!inactiveView && mode === 'Play' && dm())
  if (!display && restricted && party !== 'party' && !pcs().some((p) => p.id === party)) party = 'party'
  if (display) party = session.focus
  shown = restricted ? sightWorld(display ? base : rendered, get, party) : rendered
  if (!shown.items.some((i) => i.id === selected)) selected = null
  if (multi) order = order.filter((id) => shown.items.some((i) => i.id === id))
  if (cells.length) {
    const ids = new Set(shown.cells.map((c) => c.id))
    cells = cells.filter((id) => ids.has(id))
  }
  if (anchorSurface && !shown.cells.some((c) => c.id === anchorSurface.id)) anchorSurface = null
  if (role() === 'player' && tool === 'marker' && selected !== session.assigned) {
    selected = null
    tool = 'select'
    ghostMark = null
    closeSheet()
  }
  if (ghostMark && !shown.items.some((i) => i.id === ghostMark.pc)) {
    ghostMark = null
    closeSheet()
  }
  if (cutSheet() && ((role() === 'table' && session.blackout) || display || locked)) closeSheet()
  const owner = [
    shown.id,
    role(),
    restricted ? party : '',
    session.assigned,
    cutDM(),
    !!display,
    !!locked,
  ].join('|')
  if (depthOwner && depthOwner !== owner) {
    clearDepth()
    if (cutSheet()) closeSheet()
  }
  depthOwner = owner
  if (display && session.blackout) shown = { ...shown, cells: [], items: [] }
  if (editor) {
    if (worldSource !== rendered || !worldReady()) {
      worldSource = rendered
      const ops = worldOps
      worldOps = null
      editor.sync(ops)
    }
    return
  }
  syncPick()
  view.show(depthMap(coverMap(shown)), get, {
    ...opts,
    ...markOpts(),
    floor: cutScene() && !allAbove ? viewFloor : null,
    work: mayEdit() && opts.work && mode === 'Build',
    cursor: mayEdit() && opts.cursor && mode === 'Build',
    epoch: epoch + (session.assetEpoch || 0),
    build: mayEdit() && mode === 'Build',
    passThrough: mayEdit() && mode === 'Build' && (tools.includes(tool) || paintingCover()),
  })
  curtainView()
  updateHud()
}
let lastHud = ''
function setHud(content) {
  if (content === lastHud) return
  // An incoming marker can change a badge between touchstart and click.
  // Retain identical toolbars, including pointer targets and keyboard focus.
  const next = document.createElement('template')
  next.innerHTML = content
  const children = Array.from(next.content.children)
  for (let j = 0; j < children.length; j++) {
    const previous = hud.children[j],
      child = children[j]
    if (!previous) hud.append(child)
    else if (!previous.isEqualNode(child)) previous.replaceWith(child)
  }
  while (hud.children.length > children.length) hud.lastElementChild.remove()
  lastHud = content
}
function updateHud() {
  organiser.redraw()
  depthHUD()
  if (onStage) {
    setHud('')
    return
  }
  showControls()
  if (frozen() && !locked && !display) {
    setHud(frozenHud())
    return
  }
  if (display || role() === 'table' || hiddenHud) {
    setHud(
      '<div class="float exit">' +
        ib(
          display ? 'exitview' : role() === 'table' ? 'leave' : 'ui',
          display && locked ? 'lock' : role() === 'table' ? 'x' : 'minimize',
          display ? 'Return to DM' : role() === 'table' ? 'Disconnect' : 'Show tools',
        ) +
        '</div>' +
        (role() === 'table'
          ? '<div class="float viewer-tools">' +
            ib(
              'markersVisible',
              opts.showMarkers ? 'flag' : 'eye-off',
              'Toggle markers',
              tag(!opts.showMarkers),
            ) +
            layerButton() +
            waterAction() +
            cameraButton(pan) +
            '<a href="./learn/?role=table" target="_blank" rel="noopener" class="icon" aria-label="Table walkthrough">' +
            I('circle-play') +
            '</a></div>'
          : '') +
        (display || role() === 'table'
          ? '<div class="float tabletitle">' +
            I('monitor', 17) +
            esc(
              display
                ? session.blackout
                  ? 'Intermission'
                  : party === 'party'
                    ? 'Party view'
                    : nameOf(shown.items.find((p) => p.id === party))
                : 'TableVeil',
            ) +
            '</div>'
          : ''),
    )
    return
  }
  let build = mode === 'Build',
    play = mode === 'Play',
    picked = item(),
    cnt =
      session.markers.length +
      session.pauseRequests.length +
      session.pending.length +
      Array.from(session.members.values()).filter((m) => m.character && !m.pc).length
  let actions = build
    ? [
        ['terrain', 'mountain', 'Sculpt'],
        ['paint', 'paintbrush', 'Surfaces'],
        ['wall', 'brick-wall', 'Walls'],
        ['place', 'box', 'Place'],
        ['worldEdit', 'map', 'World'],
        ['morebuild', 'ellipsis', 'More'],
      ]
    : play
      ? [
          ['pc', 'user-round', dm() ? 'View as' : 'Hero'],
          ['ping', 'map-pin', 'Attention'],
          ['attack', 'swords', 'Attack'],
          ['moveask', 'footprints', 'Move'],
          ['marks', 'flag', 'Marks'],
          ['roster', 'rows-3', 'Pieces'],
        ]
      : [
          ['place', 'box', 'Place'],
          ['portrait', 'user-round', 'Heroes'],
          ['roster', 'rows-3', 'Pieces'],
          ['marks', 'flag', 'Requests'],
          ['cast', 'monitor', 'Table'],
        ]
  const brand =
    '<div class="brand float"><button class="worldname" data-a="' +
    (host() ? 'worlds' : 'session') +
    '"><img src="icons/mark.svg" alt=""><span><em>TableVeil</em><b>' +
    esc(base.name) +
    '</b></span>' +
    I('chevron-down', 16) +
    '</button></div>'
  setHud(
    brand +
      (dm()
        ? '<div class="mode float">' +
          [
            ['Build', 'hammer'],
            ['Move', 'move'],
            ['Play', 'play'],
          ]
            .filter(([m]) => m === 'Play' || can(m.toLowerCase()))
            .map(([m, i]) => btn('mode:' + m, i, m, tag(m === mode)))
            .join('') +
          '</div>'
        : '') +
      '<div class="actions float">' +
      (dm()
        ? ib('undo', 'undo-2', 'Undo', 'wide') +
          ib('redo', 'redo-2', 'Redo', 'wide') +
          '<span class="wide sep"></span>'
        : '') +
      (host()
        ? '<button class="gold invite" data-a="invite" aria-label="Invite">' +
          I('user-round-plus') +
          '<span>Invite</span></button>'
        : '') +
      ib('session', 'users-round', 'Session') +
      (cnt ? '<b class="badge">' + cnt + '</b>' : '') +
      ib('menu', 'menu', 'Menu') +
      '</div>' +
      '<div class="leftbar float">' +
      ib('grid', 'grid-3x3', 'Toggle grid', tag(opts.grid > 0)) +
      ib('light', 'sun', 'Lighting & weather') +
      ib('settings', 'settings-2', 'View settings') +
      '</div>' +
      '<div class="rightbar float">' +
      cameraCluster() +
      sep +
      coverShortcut() +
      layerButton() +
      waterAction() +
      ib(
        'markersVisible',
        opts.showMarkers ? 'flag' : 'eye-off',
        opts.showMarkers ? 'Hide markers' : 'Show markers',
        tag(!opts.showMarkers),
      ) +
      '</div>' +
      '<div class="dock">' +
      actions
        .map(([a, i, n], j) =>
          btn(
            a,
            i,
            n,
            tool === a ||
              sheet === a ||
              (tool === 'marker' &&
                { Attention: 'ping', Attack: 'attack', Move: 'moveask' }[markerType] === a)
              ? 'sel'
              : j === 0
                ? 'primary'
                : '',
          ),
        )
        .join('') +
      '</div>' +
      '<div class="status float"><button data-a="session"><i class="dot"></i>' +
      esc(
        host()
          ? link.mode === 'host'
            ? 'Hosting · ' + link.members.size
            : 'Local world'
          : role() === 'dm'
            ? 'Co-DM'
            : 'Player',
      ) +
      '</button></div>' +
      (dm()
        ? '<div class="live float">' +
          btn(
            'draft',
            live ? 'circle-dot' : 'pencil',
            live ? 'Live' : 'Draft · ' + draftUndo.length,
            live ? 'green' : 'gold',
          ) +
          '</div>'
        : '') +
      (dm() && session.pauseRequests.length
        ? '<div class="float pause-alert">' + btn('session', 'bell', 'Pause requested', 'gold') + '</div>'
        : '') +
      quickBar(),
  )
}
let lastPanel = ''
function closeSheet() {
  directoryCache = null
  clearCoverPreview()
  lastPanel = ''
  sheet = ''
  panel.hidden = true
  panel.innerHTML = ''
  panel.className = ''
  $('app').classList.remove('sheet-open')
  showControls()
}
function lessonButton(name) {
  const id = {
    worlds: 'worlds',
    covers: 'covers',
    new: 'worlds',
    session: host() ? 'host' : 'join',
    light: can('build') ? 'sun' : 'detail',
    settings: 'detail-device',
    cameraQuick: 'camera-key',
    camera: 'camera-key',
    cast: 'display',
    inspect: 'details',
    roster: mode === 'Play' ? 'visible-roster' : 'roster',
    cutSettings: 'layers-key',
    cutAdvanced: cutDM() ? 'explore-depth' : 'cut-area',
    place: 'catalogue',
    pc: dm() ? 'focus' : 'aim',
    aim: 'targets',
    marks: can('move') ? 'requests' : 'clear',
    group: 'queue',
    brushsettings: 'brush',
    terrain: 'sculpt',
    wall: 'walls',
    paint: 'paint',
    morebuild: 'stamp',
    cue: 'cues',
  }[name]
  if (!id) return ''
  return (
    '<a class="lesson-launch" href="./learn/?role=' +
    role() +
    '#' +
    id +
    '" target="_blank" rel="noopener" aria-label="Watch this tool" title="Watch this tool">' +
    I('circle-play', 19) +
    '</a>'
  )
}
function openSheet(s, keep = false) {
  if (s === 'roster' && !keep) directory = { tab: 'characters', search: '', page: 0, eye: 'party' }
  let prev = panel.querySelector('#sheet')?.scrollTop || 0
  sheet = s
  let [titleText, body] = contents(s)
  if (!body) {
    closeSheet()
    return
  }
  panel.hidden = false
  $('app').classList.add('sheet-open')
  if (!keep) panel.classList.remove('big')
  const content =
    '<div class="panelhead"><h2>' +
    esc(titleText) +
    '</h2>' +
    lessonButton(s) +
    ib('expand', 'chevrons-up-down', 'Expand or collapse', 'sm') +
    ib('close', 'x', 'Close') +
    '</div><section id="sheet">' +
    body +
    '</section>'
  if (keep && ['session', 'marks', 'cast', 'inspect', 'roster'].includes(s) && lastPanel === content)
    return updateHud()
  lastPanel = panel.innerHTML = content
  if (keep) $('sheet').scrollTop = prev
  let y
  panel.firstChild.onpointerdown = (e) => {
    y = e.clientY
  }
  panel.firstChild.onpointerup = (e) => {
    if (y - e.clientY > 30) panel.classList.add('big')
    else if (y - e.clientY < -35) panel.classList.remove('big')
  }
  updateHud()
  if (s === 'covers') coverPreview()
  if (s === 'place') loadTiles()
}
function reopen() {
  if (sheet) openSheet(sheet, true)
  else updateHud()
}
function stop() {
  resetTools()
  dragSculpt = false
  tool = 'select'
  selected = null
  anchor = null
  cells = []
  ghostMark = null
  stamp = null
  who = null
  closeSheet()
  refresh()
}
function switchMode(m) {
  if (!dm() || (m === 'Build' && !can('build')) || (m === 'Move' && !can('move'))) return
  mode = m
  reset()
  refresh()
}
function startPlace(id, app = null) {
  resetTools()
  cells = []
  anchor = null
  asset = id
  if (get(id)?.kind === 'wall' && edge === 'all') edge = 'n'
  stamp = app
  selected = null
  tool = 'place'
  closeSheet()
  recent = [id, ...recent.filter((x) => x !== id)].slice(0, 24)
  prefs()
  refresh()
}
function movePoint(t, moving) {
  if (t.item) return pos(t.item)
  const c = t.cell || (t.point && ground(shown, t.point.x, t.point.z))
  if (!c) return { x: t.x, y: t.y, z: t.z }
  let point = {
    x: c.x,
    y: c.liquid ? waterTarget({ ...t, cell: c }, opts.waterView) : floor(shown, c.x, c.z, c.y),
    z: c.z,
  }
  const piece =
    moving ||
    (tool === 'marker'
      ? ownHero()
      : tool === 'place'
        ? { asset, ...stamp }
        : ['move', 'sequence'].includes(tool)
          ? item()
          : null)
  if (piece && t.point && (t.face || 'top') === 'top') {
    const snapped = snapBase(piece, get, t.point)
    if (snapped) {
      point.x = snapped.x
      point.z = snapped.z
      if (!c.liquid || t.liquid === false || opts.waterView !== 'above') point.y = bedAt(c, point.x, point.z)
    }
  }
  return point
}
function spawn(id, p, d = {}) {
  const def = get(id)
  if (!def) return
  let it = {
    id: uid(),
    asset: id,
    ...p,
    scale: 1,
    rot: 0,
    role: def.kind === 'hero' ? 'pc' : def.kind === 'monster' ? 'monster' : id === 'trap' ? 'trap' : 'object',
    ...d,
  }
  if (host() && (privatePlace || id === 'trap' || ground(rendered, p.x, p.z, p.y)?.private)) it.private = true
  if (who && it.private) {
    note('Choose a shared tile for the player.')
    return
  }
  const support = verticalSpan(it, shown)
  if (support.liquid && Math.abs(it.y - support.bed) < 0.01 && !it.anchorMode)
    Object.assign(it, { anchorMode: 'bed', offsetY: 0 })
  if (!fitAllowed(it)) return
  if (edit('Place ' + def.name, (w) => w.items.push(it))) return it.id
}
function tap(t) {
  if (!t || onStage || display || hiddenHud || !curtain.hidden) return
  if (frozen()) {
    rememberPick(t)
    return markAndShow()
  }
  if (role() === 'table') return
  if (tool === 'select') {
    distantId = pendingFocus = null
    rememberPick(t)
  }
  let p = movePoint(t)
  if (mode === 'Play' || tool === 'marker') {
    const hero =
      t.item ??
      (t.cell &&
        t.point &&
        shown.items.find(
          (i) =>
            i.role === 'pc' &&
            Math.hypot(i.x - t.point.x, i.z - t.point.z) < 0.38 &&
            Math.abs(i.y - t.point.y) < 0.45,
        ))
    if (hero?.role === 'pc' && (dm() || hero.id === session.assigned) && !ghostMark) {
      if (tool !== 'marker' || hero.id === selected) return toggleAim(hero)
    }
    if (tool !== 'marker') return markAndShow()
    const a = ownHero()
    if (!a) return note('Place a player character first.')
    if (!t.cell && !t.item) return note('Choose a visible target.')
    if (t.cell && t.face && t.face !== 'top') {
      rememberPick(t)
      p = pos(activePick)
    }
    view.trace()
    ghostMark = {
      id: uid(),
      type: markerType,
      pc: a.id,
      start: pos(a),
      target: { ...p },
      anchor: { ...p },
      sender: nameOf(a),
    }
    lift = 0
    view.mark(markOpts())
    openSheet('aim')
    return
  }
  if (t.cell?.openTop && ['sequence', 'move', 'place', 'paste'].includes(tool))
    return note('Choose a floor or another supporting surface.')
  if (tool === 'sequence') return placeNext(t, p)
  if (multi) {
    if (t.item) pickPiece(t.item)
    return
  }
  if (tool === 'attach' && item()) {
    const parent = t.item
    if (!parent || parent.id === selected) return note('Choose another piece.')
    let v = parent,
      depth = 0
    while (v) {
      if (v.id === selected || ++depth > 40) return note('Pieces cannot carry each other in a loop.')
      v = rendered.items.find((i) => i.id === v.parent)
    }
    if (parent.private && !item().private) return note('Make the attached piece private first.')
    updateItem({ parent: parent.id }, 'Link movement')
    tool = 'select'
    refresh()
    return openSheet('inspect')
  }
  if (tool === 'move' && item()) {
    let it = item()
    if (t.item && t.item.id === selected) return
    if (t.item && get(t.item.asset)?.shape === 'bridge') p.y += 0.16
    if (!updateItem(moveWithAnchor(it, p, shown), 'Move ' + nameOf(it))) return
    tool = 'select'
    closeSheet()
    refresh()
    return
  }
  if (tool === 'place') {
    if (!t.cell && !t.item) return note('Choose a supporting surface.')
    let d = get(asset)
    if (t.item && t.item.asset === 'bridge') p.y += 0.16
    if (d?.kind === 'roof') p.y += 1.5
    if (d?.kind === 'wall' && t.cell && !stamp) {
      const [dx, dz] = directions[edge] || directions.n
      p = { x: t.cell.x + dx / 2, y: t.cell.y, z: t.cell.z + dz / 2, rot: dx ? 90 : 0 }
    }
    let id = spawn(asset, p, stamp || {})
    if (!id) return
    if (who && id && live) {
      session.assign(who, id)
      who = null
    }
    if (stamp || d?.kind === 'hero') {
      stop()
      selected = id
      updateHud()
    }
    return
  }
  if (tool === 'paste') {
    pasteAt(p)
    return
  }
  if (mode === 'Build' && tool !== 'select') return selectTile(t)
  if (t.item) return pickPiece(t.item)
  if (mode === 'Build') {
    selected = null
    tool = 'terrain'
    refresh()
    selectTile(t)
  } else {
    stop()
    rememberPick(t)
    markAndShow()
  }
}
function guideLink(r = role(), label = 'Live walkthrough', lesson = '') {
  return (
    '<a class="full guide-link" href="./learn/?role=' +
    r +
    (lesson ? '#' + lesson : '') +
    '" target="_blank" rel="noopener">' +
    I('circle-play', 20) +
    '<span>' +
    esc(label) +
    '</span>' +
    I('arrow-up-right', 16) +
    '</a>'
  )
}
function updateItem(values, label = 'Edit piece', id = selected) {
  const original = shown.items.find((i) => i.id === id)
  if (
    original &&
    ['asset', 'scale', 'x', 'y', 'z', 'fixedBase', 'baseDepth', 'baseWidth', 'rot'].some(
      (k) => k in values,
    ) &&
    !fitAllowed({ ...original, ...values })
  )
    return false
  return edit(label, (w) => {
    const v = w.items.find((a) => a.id === id)
    if (!v) return
    let old = pos(v),
      turn = v.rot || 0
    Object.assign(v, values)
    for (let k in v) if (v[k] === undefined) delete v[k]
    if (old.x !== v.x || old.y !== v.y || old.z !== v.z || turn !== v.rot) {
      const group = new Set([id])
      let again = true
      while (again) {
        again = false
        for (let a of w.items)
          if (group.has(a.parent) && !group.has(a.id)) {
            group.add(a.id)
            again = true
          }
      }
      const degree = (v.rot || 0) - turn,
        theta = (degree * Math.PI) / 180
      for (let a of w.items)
        if (a !== v && group.has(a.id)) {
          const x = a.x - old.x,
            z = a.z - old.z
          a.x = v.x + x * Math.cos(theta) + z * Math.sin(theta)
          a.z = v.z + z * Math.cos(theta) - x * Math.sin(theta)
          a.y += v.y - old.y
          a.rot = ((a.rot || 0) + degree + 360) % 360
        }
    }
  })
}
// A hold acts on the existing selection. It never opens a private editor
// in a player projection, at the table or while a session is paused.
function cameraMenu(hit, fingers, hold) {
  if (onStage || locked || display || !curtain.hidden) return
  if (canInteract()) {
    if (fingers === 2 && hold) return openSheet('settings')
    if (fingers === 3 && !hold) return openSheet('roster')
    if (fingers === 1) {
      if (!activePick && !item() && hit) {
        if (hit.item && mode === 'Move') pickPiece(hit.item)
        else {
          rememberPick(hit)
          markAndShow()
        }
      }
      if (mode === 'Move' && item() && can('move')) return openSheet('inspect')
    }
  }
  openSheet('camera')
}
function cameraSheet() {
  return sheet === 'camera' || sheet === 'cameraQuick' || sheet === 'bindings'
}
function unlockCamera() {
  organiser.stopFollowing()
  view.release()
}
function cameraAction(action) {
  const pinned = $('map').dataset.mode === 'pin'
  if (action === 'swap') {
    if (pinned) return unlockCamera()
    opts.panFirst = pan = !pan
    view.pan(pan)
    prefs()
    if (!cameraSheet()) {
      const layout = pan ? 'move' : 'view'
      const label = Object.keys(opts.camera.bindings).some(name=>name.startsWith(layout+'/'))
        ? (pan ? 'Move' : 'View') + ' · Custom controls'
        : pan ? 'Drag to move' : 'Drag to look'
      note(label + ' · Hold camera for controls')
      const toast = notice
      setTimeout(() => {
        if (notice === toast) $('notice').textContent = ''
      }, 1250)
    }
    return reopen()
  }
  if (action === 'pin') {
    if (pinned) unlockCamera()
    else if (view.pinCentre()) organiser.stopFollowing()
    else return note('Choose a point to lock onto.')
  } else if (action === 'selection') {
    // Camera locks use only positions available in this seat's projection.
    const pick = activePick?.itemId ? pickRow() : activePick
    const target =
      pick ||
      shown.items.find((v) => v.id === selected) ||
      shown.cells.find((v) => v.id === cells[0]) ||
      shown.items.find((v) => v.id === organiser.chosen)
    if (distantId && fullDirectory()) focusActive()
    else if (!target) return note('Select a character, piece or surface first.')
    else if (view.lockSelection(target)) organiser.stopFollowing()
    else return note('Choose a point away from the camera.')
  } else if (action === 'frame' || action === 'top') {
    frameLocal(action === 'top')
    if (!frozen() && driving && can('tv')) session.camera(view.snap())
  } else if (action === 'in' || action === 'out') return view.zoom(action === 'in' ? 0.8 : 1.25)
  if (cameraSheet()) closeSheet()
}
const cameraUI = { btn, range, select, sub, hint, row }
function saveBindings(bindings) {
  opts.camera = view.navigation({ bindings })
  prefs()
}
function captureBinding(e) {
  if (sheet !== 'bindings' || locked || display || onStage) return
  if (detectInput(e)) reopen()
}
document.addEventListener('keydown', captureBinding, true)
document.addEventListener('keyup', captureBinding, true)
document.addEventListener('mousedown', captureBinding, true)
function cameraPanel() {
  const c = opts.camera
  const speed = (key, label, min = 0.1, max = 3, step = 0.05) =>
    range('nav.' + key, label, c[key], min, max, step)
  const picked = activePick && !display && role() !== 'table' && !locked
  const left = pan ? 'Left' : 'Right',
    right = pan ? 'Right' : 'Left'
  return (
    (picked
      ? sub('Selection') +
        hint(pickText()) +
        (canInteract() && mode === 'Play' && ownHero() ? row(btn('markLast', 'map-pin', 'Mark here')) : '')
      : '') +
    cameraTools(c, pan, cameraUI) +
    hint(
      'Tap a surface or piece to select it. Use Focus to lock the camera. Tap the lock or Lens to return to your previous mode.',
    ) +
    sub('Desktop input') +
    select(
      'nav.device',
      'Device',
      [
        ['auto', 'Auto'],
        ['mouse', 'Mouse'],
        ['trackpad', 'Trackpad'],
      ],
      c.device,
    ) +
    hint(
      'Auto estimates the device from scrolling. Choose Trackpad for touch-style gestures or Mouse for wheel flight and Lens zoom.',
    ) +
    row(btn('cameraReverse', 'chevrons-up-down', 'Reverse scroll', tag(c.reversePad))) +
    sub('Sensitivity') +
    speed('padGain', 'Trackpad ×') +
    speed('mouseGain', 'Mouse drag ×', 0.1, 8, 0.1) +
    speed('wheelGain', 'Mouse wheel ×', 0.1, 8, 0.1) +
    sub('Motion') +
    speed('unit', 'Move · grids / 100 px', 0.1, 6, 0.1) +
    speed('rotate', 'Turn · degrees / 100 px', 2, 90, 1) +
    speed('zoomGain', 'Lens zoom ×') +
    speed('refSpeed', 'Reference speed · px/s', 50, 1000, 10) +
    hint(
      'Lower reference speeds give a faster response to quick walks and pinches. Distance and zoom never scale your drag.',
    ) +
    speed('damping', 'Smoothing · ms', 0, 200, 5) +
    speed('freeLens', 'Free field of view · °', 20, 90, 1) +
    speed('keyMove', 'Keys · grids / s', 0.5, 20, 0.5) +
    speed('keyTurn', 'Keys · degrees / s', 5, 180, 5) +
    full(
      'cameraReset',
      'rotate-ccw',
      'Restore camera defaults',
      'Reset all mappings, rates, smoothing and lens on this device',
    ) +
    sub('Default phone and trackpad controls') +
    hint(
      (pan
        ? 'In Move, one finger travels. Slide two fingers sideways to pan or vertically to raise and lower the camera. On a portrait phone this height gesture has 8× response. Trackpad scrolling pans and tilts.'
        : 'In View, one finger pans and tilts. Slide two fingers vertically to tilt or sideways to move sideways. Trackpad scrolling travels across the ground.') +
        ' Spread or pinch while dragging to fly. A vertical three-finger drag adjusts height in either free-camera layout.',
    ) +
    hint(
      'In Lens, drag one finger on empty space to orbit. Slide two fingers sideways to orbit and vertically to zoom. Trackpad scrolling orbits and zooms the same way.',
    ) +
    sub('Default mouse and keyboard controls') +
    hint(
      left +
        ' drag to move. ' +
        right +
        ' drag to look. In Lens, left-drag to orbit and right-drag to zoom horizontally or change height vertically. The wheel flies in Move and View and zooms in Lens. Middle-drag to lift. Alt-drag to fly.',
    ) +
    hint(
      'WASD moves and arrows turn. Both orbit in Lens. J and L turn left and right. Q and E change height. Use + and − to fly or zoom. Shift speeds up, Alt slows down.',
    )
  )
}
function contents(s) {
  let i = item(),
    d = i && get(i.asset, i.pin),
    scene = rendered,
    def = get(asset),
    canEdit = can('move') || can('build')
  const worldPick = host() ? full('worlds', 'map', 'Worlds', worlds.length + ' saved on this device') : ''
  switch (s) {
    case 'covers':
      return coverPanel()
    case 'group':
      return orderPanel()
    case 'brushsettings':
      return paintSettings()
    case 'menu':
      return [
        'TableVeil',
        full(
          'backstage',
          'house',
          'Home',
          link.mode === 'idle'
            ? 'Worlds, heroes and joining a table'
            : host()
              ? 'End this session and return home'
              : 'Leave this session and return home',
        ) +
          guideLink() +
          full(
            'roster',
            'rows-3',
            'Pieces',
            fullDirectory()
              ? 'Characters, visible monsters and the full board'
              : 'Characters and monsters in sight',
          ) +
          (can('build')
            ? full('worldEdit', 'map', 'World builder', 'Terrain, rivers, districts and travel')
            : '') +
          worldPick +
          full(
            'session',
            'users-round',
            'Session',
            role() === 'host'
              ? 'Invite, assign characters and manage permissions'
              : 'Your connection and character',
          ) +
          (host() && link.mode === 'idle'
            ? full('join', 'scan-qr-code', 'Join a table', 'QR, room code or invite link')
            : '') +
          (dm()
            ? row(
                btn('undo', 'undo-2', 'Undo'),
                btn('redo', 'redo-2', 'Redo'),
                btn('draft', 'pencil', live ? 'Go draft' : 'Go live', live ? '' : 'gold'),
              )
            : '') +
          sub('View') +
          full(
            'covers',
            'square-stack',
            'Cover layers',
            'Lift roofs, hide connected surfaces or restore the view',
          ) +
          grid([
            btn('settings', 'settings-2', 'Display'),
            btn('light', 'sun', 'Lighting'),
            btn('cameraQuick', 'camera', 'Camera'),
            btn('ui', 'maximize', 'Hide tools'),
            btn('photo', 'camera', 'Save image'),
          ]) +
          (can('tv')
            ? full('cast', 'monitor', 'Table display', 'Direct the public camera or pass this phone around')
            : '') +
          (host()
            ? sub('Collection') +
              full(
                'registry',
                'package-open',
                'Manage assets',
                registry.list().length + ' designs · Import, export and restore',
              ) +
              '<a class="full" href="./studio/" target="_blank" rel="noopener">' +
              I('component') +
              'Open TableVeil Studio ' +
              I('arrow-up-right', 16) +
              '</a>'
            : '') +
          sub('Device') +
          full('install', 'download', 'Install & updates', VERSION) +
          full('help', 'circle-help', 'How to play'),
      ]
    case 'help':
      return [
        'Quick guide',
        guideLink() +
          sub('Explore') +
          hint(
            'Drag to walk and truck. In Move, slide two fingers sideways to pan or vertically to change height. Right-drag to look around. Pinch to fly. Tap a piece or surface, then use Focus to lock. Drag to orbit. Tap Lens to unlock. The mouse wheel flies or zooms in Lens. Adjust speeds in View settings → Camera controls.',
          ) +
          sub('Build') +
          hint(
            'Choose Sculpt, Surfaces or Walls. Tap one tile, tap again for a connected plane, or use Multi. Use Box for opposite corners. Set the step to ¼ for fine adjustments. Drag Lift up and down. Tap the side handle to change direction. Drag it left to push or right to pull. Copy a selection in More, then stamp it elsewhere.',
          ) +
          sub('Move') +
          hint(
            'Tap a piece first, then drag it to move. Dragging any other piece pans the map. Switch on Instant drag in View settings to skip selection. Use the quick controls to turn, raise, pose or hide your selection. With Multi on, tap pieces in placement order, then Move in order. Undo step reverses the last placement. Cancel ends the remaining moves. Heroes opens the miniature workshop. Use Pieces to recover a hidden prop.',
          ) +
          sub('Play') +
          hint(
            'Tap your hero once to aim and turn, again to cancel. Tap a visible location to choose the action. Raise the marker into the air before sending it. Use the flag to hide markers on this device. Requests offers Clear mine for players and Clear all for DMs with move access.',
          ) +
          sub('Share') +
          hint(
            'Invite devices over Wi-Fi or use This browser for a second tab. The host approves every seat. Assign a character under Session. The Table seat gets the party view. Only authorised DMs see the shared construction. Keep the host awake and keep private backups off public sites.',
          ) +
          sub('Shortcuts') +
          hint(
            'B Build · M Move · P Play · G Grid · F Frame · Delete Remove · Esc Close · Ctrl / Cmd Z Undo · Shift Z Redo',
          ) +
          full('install', 'download', 'Offline readiness', VERSION),
      ]
    case 'worlds':
      if (onStage)
        return [
          'Your worlds',
          row(btn('new', 'plus', 'New world', 'gold'), btn('restore', 'file-up', 'Import')) +
            sub('On this device') +
            worlds
              .map((w) =>
                full(
                  'load:' + w.id,
                  'map',
                  w.name,
                  w.cells.length + ' blocks · ' + w.items.length + ' pieces',
                ),
              )
              .join(''),
        ]
      return [
        'Your worlds',
        row(btn('new', 'plus', 'New world', 'gold'), btn('restore', 'file-up', 'Import')) +
          sub('Current world') +
          field('rename', 'Name', local.name) +
          range('unit', 'Feet per grid', local.unit, 1, 30) +
          row(btn('clone', 'copy', 'Duplicate'), btn('backup', 'download', 'Back up')) +
          hint(
            'A .tvworld backup contains private areas, hidden pieces and custom designs. Keep it on your device.',
          ) +
          row(btn('recover', 'history', 'Previous save'), btn('deleteworld', 'trash-2', 'Delete', 'danger')) +
          sub('On this device') +
          worlds
            .map((a) =>
              full(
                'load:' + a.id,
                a.id === local.id ? 'check' : 'map',
                a.name,
                (a.atlas?.cells ?? a.cells.length).toLocaleString('en-AU') +
                  ' blocks · ' +
                  (a.atlas?.items ?? a.items.length).toLocaleString('en-AU') +
                  ' pieces',
                a.id === local.id ? 'green' : '',
              ),
            )
            .join(''),
      ]
    case 'new':
      return [
        'New world',
        select(
          'size',
          'Grid size',
          [9, 10, 13, 17, 21, 25, 33, 50, 75, 100].map((n) => [n, n + ' × ' + n]),
          size,
        ) +
          full('rect', 'grid-3x3', '1,000 squares', 'Blank grid · 40 × 25') +
          sub('Large atlases') +
          [250, 500, 1000]
            .map((n) =>
              row(
                btn('atlas:' + n, 'trees', 'Atlas ' + n.toLocaleString('en-AU')),
                btn('blankatlas:' + n, 'grid-2x2', 'Bare ' + n.toLocaleString('en-AU')),
              ),
            )
            .join('') +
          full('mill', 'waves', 'The Flooded Mill', 'Explore rooms, heights and water') +
          sub('Arenas') +
          hint('Choose an arena for a new world. Copperleaf Valley always uses 100 × 100 squares.') +
          arenas.map(([n, m, t], idx) => full('arena:' + idx, 'mountain', n, t)).join(''),
      ]
    case 'bindings':
      return ['Map controls', mappingPanel(opts.camera, cameraUI)]
    case 'cameraQuick':
      return ['Camera', cameraTools(opts.camera, pan, cameraUI, true)]
    case 'camera':
      return ['Camera controls', cameraPanel()]
    case 'cutSettings':
      return ['Layers', cutPanel()]
    case 'cutAdvanced':
      return ['Advanced layers', cutAdvanced()]
    case 'floorEntry':
      return cutDM() && cutScene()
        ? [
            'Floor height',
            '<label class="field">Height in grids<input id="depth-number" type="number" step="any" min="-5000" max="5000" value="' +
              viewFloor +
              '"></label>' +
              hint(
                'Choose the highest floor to show. Use Advanced → Exact slice to cut through the geometry itself.',
              ) +
              btn('depth:set', 'check', 'Apply height', 'gold'),
          ]
        : ['', '']
    case 'settings':
      return [
        'View settings',
        full('camera', 'camera', 'Camera controls', 'Mouse, trackpad, touch and movement speeds') +
          detailControl() +
          hint(
            'Ultra Low favours older devices. Reduces resolution and pauses ambient animation. Edge smoothing changes on the next app launch.',
          ) +
          sub('Orientation') +
          select('background', 'Background', [['auto','Auto · camera position'],['surface','Above ground · world lighting'],
            ['underground','Underground'],['water','Underwater']], opts.background) +
          row(btn('turnBearing','chevron-right','Active turn',tag(opts.turnBearing)),
              btn('selectionBearing','focus','Selected target',tag(opts.selectionBearing))) +
          (fullDirectory() ? select('creatureBearings','DM creature indicators',
            [['off','Off'],['encounter','Creatures in encounter'],['all','All creatures on map']],opts.creatureBearings) : '') +
          hint('In Pieces, tap the compass beside a character to track them on this device.') +
          range('grid', 'Grid opacity', opts.grid, 0, 1, 0.05) +
          cutAreaControl() +
          full(
            'cutSettings',
            'layers',
            'Cutaway settings',
            'Layer depth, centre detection and creature fading',
          ) +
          (can('move')
            ? row(btn('instantDrag', 'hand', 'Instant drag', tag(opts.instantDrag))) +
              hint(
                opts.instantDrag
                  ? 'Drag any movable piece straight away in Move.'
                  : 'In Move, tap a piece to select it before dragging. Drag elsewhere to control the camera.',
              )
            : '') +
          select('waterView', 'Water view', waterChoices, opts.waterView) +
          range('waterClarity', 'Water clarity', opts.waterClarity, 0.1, 1, 0.05) +
          hint('Through surface picks the bed. Underwater adds depth haze. This only changes your camera.') +
          grid([
            btn('cut', 'layers', 'Cutaway', tag(opts.cut)),
            btn('names', 'user-round', 'Names', tag(opts.names)),
            btn('markersVisible', opts.showMarkers ? 'flag' : 'eye-off', 'Markers', tag(opts.showMarkers)),
            btn('reducedMotion', 'wind', 'Still effects', tag(opts.reducedMotion)),
          ]) +
          hint(
            pan
              ? 'Drag to move. Slide two fingers sideways to pan or vertically to change height. Right-drag to look. Use Focus to lock, then drag to orbit.'
              : 'In View, slide two fingers vertically to tilt. Spread or pinch to fly as you tilt. Right-drag to move. Use Focus to lock, then drag to orbit.',
          ) +
          (dm()
            ? sub('Highlight') +
              grid(
                ['pc', 'monster', 'object', 'npc', 'trap', 'important'].map((r) =>
                  btn(
                    'highlight:' + r,
                    'eye',
                    r === 'pc' ? 'Players' : title(r),
                    tag(opts.highlights.includes(r)),
                  ),
                ),
              )
            : '') +
          sub('Controls') +
          row(btn('screen', 'maximize', 'Fullscreen'), btn('ui', 'eye-off', 'Hide tools')) +
          full(
            'photo',
            'camera',
            'Save a map image',
            'Captures the current 3D view including DM-only pieces',
          ),
      ]
    case 'light':
      return [
        'Light & weather',
        can('build')
          ? select(
              'weather',
              'Weather',
              [
                'clear',
                'rain',
                'storm',
                'wind',
                'snow',
                'fog',
                'lightning',
                ...[
                  'fireflies',
                  'leaf-fall',
                  'petals',
                  'ashfall',
                  'blizzard',
                  'sandstorm',
                  'spores',
                  'swarming-bats',
                ].filter((id) => get(id)),
              ],
              scene.weather,
            ) +
            row(btn('day', 'sun', 'Day'), btn('dusk', 'sunset', 'Dusk'), btn('night', 'moon', 'Night')) +
            (daylight(scene) === 'night' ? '<div class="moon-preview">' + moonPreview(scene) + '</div>' + range('moonDay', 'Lunar day', lunarDay(scene), 1, 30, 1) : '') +
            range('ambient', 'Ambient light', scene.ambient, 0, 1.6, 0.05) +
            range('sun', (daylight(scene) === 'night' ? 'Moon' : 'Sun') + ' strength', scene.sun, 0, 2, 0.05) +
            range('azimuth', (daylight(scene) === 'night' ? 'Moon' : 'Sun') + ' direction', scene.azimuth, 0, 360) +
            range('elevation', (daylight(scene) === 'night' ? 'Moon' : 'Sun') + ' elevation', scene.elevation, 1, 90) +
            field('sunColor', (daylight(scene) === 'night' ? 'Moon' : 'Sun') + ' colour', scene.sunColor, 'color') +
            range('fog', 'Haze', scene.fog || 0, 0, 1, 0.05) +
            sub('Builder only') +
            row(
              btn('work', 'sun', 'Work light', tag(opts.work)),
              btn('cursor', 'pointer', 'Cursor lamp', tag(opts.cursor)),
            ) +
            hint(
              'Temporary work lights only apply in Build mode. Place individual lights or effects from the catalogue.',
            ) +
            full('lights', 'lightbulb', 'Light sources')
          : hint('Lighting and weather follow the host. Adjust your device display settings separately.'),
      ]
    case 'place':
      return [equipId ? 'Choose ' + slot : 'Place a piece', library()]
    case 'roster':
      return ['Pieces', directorySheet()]
    case 'inspect':
      return [i ? nameOf(i) : 'Piece', i ? inspector(i, d) : hint('Select a miniature or object.')]
    case 'pc':
      return [
        'Character view',
        (dm()
          ? full(
              'focus:party',
              'users-round',
              'Whole party',
              'Only what all placed characters can see',
              tag(party === 'party'),
            )
          : '') +
          pcs()
            .filter((i) => dm() || i.id === session.assigned)
            .map((i) =>
              full(
                'focus:' + i.id,
                'user-round',
                nameOf(i),
                title(i.sight || 'normal') + ' sight',
                tag(party === i.id),
              ),
            )
            .join('') +
          (!pcs().length ? hint('Place a player miniature to enter the scene.') : '') +
          (role() === 'player'
            ? full('portrait', 'palette', 'Edit character', 'Send your appearance to the DM')
            : ''),
      ]
    case 'aim':
      return [
        'Mark a point',
        ghostMark
          ? hint('Drag vertically on the map to change the height, or use the slider.') +
            grid(
              ['Attention', 'Attack', 'Move'].map((k) =>
                btn('marktype:' + k, null, k, tag(ghostMark.type === k)),
              ),
              3,
            ) +
            range('lift', 'Height above target', lift, -6, 16, 0.25) +
            '<div class="pad" id="lengths">' +
            measure(ghostMark) +
            '</div>' +
            row(btn('stop', 'x', 'Cancel'), btn('send', 'flag', 'Send marker', 'gold'))
          : hint('Tap a target.'),
      ]
    case 'marks':
      return [
        'Requests',
        row(
          btn(
            'markersVisible',
            opts.showMarkers ? 'eye' : 'eye-off',
            opts.showMarkers ? 'Hide markers' : 'Show markers',
          ),
          btn('clearMarkers', 'trash-2', can('move') ? 'Clear all' : 'Clear mine', 'danger'),
        ) +
          hint(
            can('move')
              ? 'Clearing removes everyone’s requests. Hiding affects this screen only.'
              : 'Clearing removes only your requests. Hiding affects this screen only.',
          ) +
          (session.markers.length
            ? session.markers
                .map(
                  (m) =>
                    '<div class="pad"><h3>' +
                    esc(m.sender) +
                    ' · ' +
                    esc(m.type) +
                    '</h3>' +
                    measure(m) +
                    row(btn('lookmark:' + m.id, 'focus', 'Find'), btn('dismiss:' + m.id, 'x', 'Clear')) +
                    (can('move') && m.pc && m.type === 'Move'
                      ? btn('approve:' + m.id, 'check', 'Move character', 'gold')
                      : '') +
                    '</div>',
                )
                .join('')
            : hint('No open requests. In Play mode, tap Attention, Attack or Move to send a marker.')),
      ]
    case 'cast':
      return [
        'Table display',
        hint(
          'The shared view defaults to the overlap of all placed player characters. A single-character view can reveal more to the group.',
        ) +
          select(
            'cast',
            'Broadcast',
            [['party', 'Whole party'], ...pcs().map((i) => [i.id, nameOf(i)])],
            session.focus,
          ) +
          row(
            btn('direct', 'camera', driving ? 'Following you' : 'Direct camera', tag(driving)),
            btn(
              'blackout',
              session.blackout ? 'eye' : 'eye-off',
              session.blackout ? 'Resume TV' : 'Blackout',
              session.blackout ? 'gold' : '',
            ),
          ) +
          full('preview', 'monitor', 'Preview Table', 'View the current published world here') +
          (host()
            ? full('handover', 'lock', 'Hand over this phone', 'Lock DM controls behind a temporary passcode')
            : '') +
          (host()
            ? full(
                'invite',
                'user-round-plus',
                'Connect a display',
                'Join the Table seat on a laptop attached to the TV',
              )
            : '') +
          hint(
            'Handover prevents accidental access. A separate Table device keeps private files off the shared screen.',
          ),
      ]
    case 'cue':
      return cuePanel()
    case 'session':
      return ['Session', sessionPanel()]
    case 'terrain':
    case 'paint':
    case 'wall':
    case 'morebuild':
      return [
        { terrain: 'Sculpt terrain', paint: 'Surfaces', wall: 'Walls & roofs', morebuild: 'Build tools' }[s],
        (s === 'morebuild'
          ? row(btn('fx', 'sparkles', 'Effects'), btn('worldEdit', 'map', 'World builder'))
          : '') + builder(s),
      ]
    default:
      return ['TableVeil', hint('Choose a tool.')]
  }
}
function kindIcon(k) {
  return (
    {
      terrain: 'layers',
      hero: 'user-round',
      monster: 'skull',
      prop: 'box',
      wall: 'brick-wall',
      roof: 'house',
      light: 'lightbulb',
      effect: 'sparkles',
      weapon: 'sword',
      armour: 'shield',
      pose: 'person-standing',
      part: 'shapes',
    }[k] || 'box'
  )
}
const categories = [
  'prop',
  'hero',
  'monster',
  'light',
  'effect',
  'wall',
  'roof',
  'terrain',
  'weapon',
  'armour',
  'part',
  'pose',
  'favourites',
  'recent',
]
function library() {
  let list = registry.list().filter((d) => d.kind === kind),
    groups = [...new Set(list.map((d) => d.family).filter(Boolean))]
  return (
    '<input type="search" id="find" autocomplete="off" placeholder="Search all designs…" value="' +
    esc(search) +
    '" aria-label="Search catalogue">' +
    select(
      'kind',
      'Category',
      (equipId ? (slot === 'weapon' ? ['weapon', 'light'] : ['armour']) : categories).map((k) => [
        k,
        title(k),
      ]),
      kind,
    ) +
    (groups.length ? select('family', 'Collection', [['', 'All'], ...groups], family) : '') +
    (!equipId && can('build') && kind === 'prop'
      ? full('enterable', 'castle', 'Enterable buildings', 'Furnished plans, shells and ruins')
      : '') +
    (host() && !equipId
      ? row(
          btn('priv', 'eye-off', 'Place privately', tag(privatePlace)),
          btn('registry', 'package-open', 'Manage'),
        )
      : '') +
    '<div id="tiles"></div>'
  )
}
function loadTiles() {
  let e = $('tiles')
  if (!e) return
  const query = search.trim().toLowerCase(),
    list = registry
      .list()
      .filter(
        (d) => !equipId || d.kind === slot || (slot === 'weapon' && ['lantern', 'torch'].includes(d.shape)),
      )
      .filter((d) =>
        query
          ? (d.name + ' ' + d.kind + ' ' + (d.family || '') + ' ' + d.id).toLowerCase().includes(query)
          : kind === 'recent'
            ? recent.includes(d.id)
            : kind === 'favourites'
              ? fav.includes(d.id)
              : d.kind === kind && (!family || d.family === family),
      )
  if (!query) list.sort((a, b) => (a.variant || 0) - (b.variant || 0))
  if (kind === 'recent' && !query) list.sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id))
  let max = Math.max(1, Math.ceil(list.length / 18))
  page = Math.min(page, max - 1)
  e.innerHTML =
    '<div class="row pages">' +
    ib('prev', 'chevron-left', 'Previous page') +
    '<span>' +
    list.length +
    ' · ' +
    (page + 1) +
    ' / ' +
    max +
    '</span>' +
    ib('next:' + max, 'chevron-right', 'Next page') +
    '</div><div class="grid three tiles">' +
    list
      .slice(page * 18, page * 18 + 18)
      .map(
        (d) =>
          '<button data-a="use:' +
          esc(d.id) +
          '" title="' +
          esc(d.name) +
          '"><img class="tilepic" alt="" data-asset="' +
          esc(d.id) +
          '"><span>' +
          esc(d.name) +
          '</span></button>',
      )
      .join('') +
    '</div>' +
    (!list.length ? hint('No matching designs. Try a different search.') : '')
  import('./thumbs.js').then((m) => {
    if (e.isConnected) m.thumbnails(e, get, epoch + (session.assetEpoch || 0))
  })
}
// Only a DM outside Play may enumerate the underlying board. Everyone else
// uses the same projected pieces that the renderer received.
let directoryCache = null
let directory = { tab: 'characters', search: '', page: 0, eye: 'party' },
  distantId = null,
  pendingFocus = null
const fullDirectory = () => mayEdit() && dm() && mode !== 'Play'
const directoryTabs = () => [
  ['characters', 'users-round', 'Characters'],
  ['visible', 'eye', 'Visible monsters'],
  ...(fullDirectory()
    ? [
        ['monsters', 'skull', 'All monsters'],
        ['all', 'rows-3', 'All pieces'],
      ]
    : []),
]
const roles = { pc: 'Player character', npc: 'NPC', monster: 'Monster' }
function directoryRows() {
  const full = fullDirectory(),
    tab = directory.tab
  if (!full)
    return shown.items.filter((i) =>
      tab === 'characters' ? ['pc', 'npc'].includes(i.role) : tab === 'visible' && i.role === 'monster',
    )
  if (tab === 'visible') {
    if (!pcs().some((i) => i.id === directory.eye)) directory.eye = 'party'
    return sightWorld(rendered, get, directory.eye, null, 'monsters').items
  }
  const actors = atlasRoster(rendered, base)
  if (tab === 'all') {
    const ids = new Set(rendered.items.map((i) => i.id))
    return [...rendered.items, ...actors.filter((i) => !ids.has(i.id))]
  }
  return actors.filter((i) =>
    tab === 'characters' ? i.role !== 'monster' : tab === 'monsters' && i.role === 'monster',
  )
}
function directoryBody() {
  const full = fullDirectory(),
    tabs = directoryTabs()
  if (!tabs.some(([id]) => id === directory.tab)) directory.tab = 'characters'
  const q = directory.search.trim().toLowerCase()
  // Reuse the sight projection and sort order across keystrokes and pages.
  // Every scene refresh clears this cache. Actions validate against live data.
  if (
    !directoryCache ||
    directoryCache.full !== full ||
    directoryCache.tab !== directory.tab ||
    directoryCache.eye !== directory.eye
  ) {
    const rank = (i) => (i.role === 'pc' ? 0 : i.role === 'npc' ? 1 : i.role === 'monster' ? 2 : 3)
    const rows = directoryRows().sort((a, b) => rank(a) - rank(b) || nameOf(a).localeCompare(nameOf(b)))
    directoryCache = {
      full,
      tab: directory.tab,
      eye: directory.eye,
      rows,
      nearby: full && (base.atlas || base.zone) ? new Set(rendered.items.map((i) => i.id)) : null,
    }
  }
  const { rows, nearby } = directoryCache
  const filtered = q
    ? rows.filter((i) => (nameOf(i) + ' ' + (roles[i.role] || i.role)).toLowerCase().includes(q))
    : rows
  const per = 40,
    pages = Math.ceil(filtered.length / per)
  directory.page = Math.max(0, Math.min(directory.page, pages - 1))
  const page = directory.page,
    start = page * per
  const current = distantId || (mode === 'Play' ? activePick?.itemId : selected) || selected
  const cards = filtered
    .slice(start, start + per)
    .map((i) => {
      const active = current === i.id || order.includes(i.id)
      const info = [
        roles[i.role] || title(i.role || 'object'),
        full && i.private ? 'Host only' : '',
        full && i.hidden ? 'Hidden' : '',
        full && i.invisible ? 'Invisible' : '',
        nearby && !nearby.has(i.id) ? 'Distant' : '',
        'Height ' + num(i.y),
      ]
        .filter(Boolean)
        .join(' · ')
      const icon =
        i.role === 'monster'
          ? 'skull'
          : i.role === 'pc'
            ? 'shield'
            : i.role === 'npc'
              ? 'user-round'
              : kindIcon(get(i.asset)?.kind)
      return (
        '<div class="directory-row ' +
        (active ? 'active' : '') +
        '"><button type="button" data-a="activatePiece:' +
        esc(i.id) +
        '" aria-pressed="' +
        active +
        '">' +
        I(active ? 'check' : icon, 19) +
        '<span>' +
        esc(nameOf(i)) +
        '<small>' +
        esc(info) +
        '</small></span></button>' +
        (i.role === 'pc'
          ? ib('watchCharacter:' + i.id, 'compass',
              ((opts.watchedCharacters?.[shown.id] || []).includes(i.id) ? 'Stop tracking ' : 'Track ') + nameOf(i),
              tag((opts.watchedCharacters?.[shown.id] || []).includes(i.id)))
          : '') +
        ib('focusPiece:' + i.id, 'focus', 'Focus camera on ' + nameOf(i)) +
        '</div>'
      )
    })
    .join('')
  const controls =
    pages > 1
      ? '<div class="directory-pages">' +
        (page ? ib('rosterPage:prev', 'chevron-left', 'Previous page') : '') +
        (start + 1) +
        '–' +
        Math.min(start + per, filtered.length) +
        ' of ' +
        filtered.length +
        (page < pages - 1 ? ib('rosterPage:next', 'chevron-right', 'Next page') : '') +
        '</div>'
      : ''
  const description =
    directory.tab === 'visible'
      ? 'No monsters in sight.'
      : directory.tab === 'characters'
        ? 'No characters in this view.'
        : 'No pieces in this list.'
  return (
    '<div class="directory-tabs">' +
    tabs.map(([id, icon, label]) => btn('rosterTab:' + id, icon, label, tag(directory.tab === id))).join('') +
    '</div>' +
    (full && directory.tab === 'visible'
      ? select(
          'rosterEye',
          'In sight of',
          [['party', 'Whole party · everyone sees it'], ...pcs().map((i) => [i.id, nameOf(i)])],
          directory.eye,
        )
      : '') +
    hint(filtered.length + ' · Tap a name to select, or the focus icon to centre the camera.') +
    (directory.tab === 'all' && nearby
      ? hint('Actors across the board and objects in the loaded area.')
      : '') +
    '<div id="roster">' +
    (cards || hint(q ? 'No matching pieces.' : description)) +
    '</div>' +
    controls
  )
}
function directorySheet() {
  return (
    '<input type="search" id="rosterSearch" placeholder="Search pieces…" aria-label="Search pieces" value="' +
    esc(directory.search) +
    '">' +
    '<div id="directoryBody">' +
    directoryBody() +
    '</div>'
  )
}
function refreshDirectory() {
  if (sheet !== 'roster') return
  if (!mayEdit() || !curtain.hidden || role() === 'table') return closeSheet()
  const body = $('directoryBody')
  if (!body) return
  const markup = directoryBody()
  if (body._previous !== markup) {
    body.innerHTML = markup
    body._previous = markup
  }
}
function directoryAction(a, id) {
  if (a === 'rosterPage' || a === 'rosterTab') {
    if (a === 'rosterTab') {
      if (!directoryTabs().some(([key]) => key === id)) return
      directory.tab = id
      directory.page = 0
      directory.search = $('rosterSearch').value = ''
    } else directory.page += id === 'prev' ? -1 : 1
    $('sheet').scrollTop = 0
    return refreshDirectory()
  }
  if (queue) return note('Finish the move sequence or cancel it first.')
  const row = directoryRows().find((i) => i.id === id)
  if (!row) return refreshDirectory()
  const focus = a === 'focusPiece'
  if (!fullDirectory()) {
    const hero = row.role === 'pc' && (dm() || session.assigned === row.id)
    resetTools()
    ghostMark = null
    selected = null
    tool = 'select'
    closeSheet()
    if (hero) toggleAim(row)
    else {
      rememberPick({ item: row })
      markAndShow()
    }
    if (focus) lookAtPiece(shown.items.find((i) => i.id === row.id))
    return
  }
  const i = rendered.items.find((i) => i.id === id)
  if (multi && !i) return note('Finish this group before changing regions.')
  if (!multi) stop()
  if (i) {
    activateLocal(i, focus)
  } else {
    distantId = id
    updateHud()
    if (focus) focusActive()
  }
}
function activateLocal(i, focus) {
  if (!cuttingAbove && !focus && viewFloor !== null && i.y > viewFloor + 0.1) {
    clearDepth()
    refresh()
  }
  pickPiece(i)
  if (focus) lookAtPiece(i)
}
function lookAtPiece(i) {
  if (!i) return
  revealLayer(i)
  clearTimeout(panTimer)
  const span = footprint(i, get)
  view.look(i, Math.max(8, Math.max(span.width, span.depth) * 3), true)
}
function focusActive() {
  if (!fullDirectory()) return lookAtPiece(shown.items.find((i) => i.id === selected) || pickRow())
  if (!distantId) return lookAtPiece(item())
  const localItem = rendered.items.find((i) => i.id === distantId)
  if (localItem) return activateLocal(localItem, true)
  const i = atlasRoster(rendered, base).find((i) => i.id === distantId)
  if (!i) return stop()
  if (!live) return note('Apply or discard the draft before changing regions.')
  if (!travelTo(i.x, i.z)) return note('This region is unavailable.')
  pendingFocus = i.id
  if (host()) {
    refresh()
    resolveTravel()
  } else note('Loading the selected region…')
}
function resolveTravel() {
  const target = pendingFocus
  pendingFocus = null
  if (!fullDirectory() || !target || distantId !== target) return
  const i = rendered.items.find((i) => i.id === target)
  if (i) activateLocal(i, true)
  else note('This piece has moved or left the board.')
}

function inspector(i, d) {
  let hero = d?.kind === 'hero',
    actor = hero || d?.kind === 'monster',
    canOpen = opens(d)
  return (
    sub((d?.name || 'Piece') + ' · ' + title(i.role)) +
    row(
      btn('move', 'move', 'Move here', 'gold'),
      btn('duplicate', 'copy', 'Copy'),
      ib('favourite', fav.includes(i.asset) ? 'pin-off' : 'pin', 'Favourite', tag(fav.includes(i.asset))),
    ) +
    fitPanel(i) +
    (canOpen
      ? row(
          btn(
            'toggleopen',
            (i.open ?? d?.open) ? 'door-closed' : 'door-open',
            (i.open ?? d?.open) ? 'Close' : 'Open',
          ),
          btn('lock', 'lock', i.locked ? 'Unlock' : 'Lock', tag(i.locked)),
        ) + range('i.angle', 'Opening angle', i.angle ?? (i.open ? 90 : 0), 0, 115)
      : '') +
    (powered(i, d)
      ? row(
          btn('power', 'zap', i.on === false ? 'Turn on' : 'Turn off'),
          btn('cue', 'sparkles', 'Scene cues'),
        ) +
        (d?.kind !== 'effect'
          ? range('i.range', 'Light reach', i.range ?? d.range ?? 4, 0.5, 25, 0.5) +
            range('i.intensity', 'Intensity', i.intensity ?? 1, 0, 5, 0.1) +
            range('i.spread', 'Beam width', i.spread ?? 360, 15, 360) +
            range('i.falloff', 'Falloff', i.falloff ?? 2, 0, 3, 0.1) +
            field('i.lightColor', 'Light colour', i.lightColor || d.lightColor || d.color, 'color')
          : range('i.speed', 'Speed', i.speed ?? d.speed ?? 1, 0, 4, 0.1) +
            range('i.height', 'Height', i.height ?? d.height ?? 1, 0.15, 12, 0.05) +
            range('i.radius', 'Radius', i.radius ?? d.radius ?? 1, 0.1, 12, 0.1) +
            range('i.density', 'Density', i.density ?? d.density ?? 0.6, 0.05, 1, 0.05) +
            range('i.opacity', 'Opacity', i.opacity ?? d.opacity ?? 0.7, 0.05, 1, 0.05))
      : '') +
    (actor
      ? select('i.pose', 'Pose', choices.pose, i.pose || d.pose || 'stand') +
        select('i.sight', 'Sight', ['normal', 'low', 'dark', 'true'], i.sight || 'normal') +
        range('i.sightRange', 'Sight distance', i.sightRange || 40, 1, 60) +
        (hero ? full('dress', 'palette', 'Customise miniature') : '') +
        row(btn('equipweapon', 'sword', 'Weapon'), btn('equiparmour', 'shield', 'Armour')) +
        row(btn('unarm', 'x', 'Empty hand'), btn('unarmour', 'x', 'No armour'))
      : '') +
    (!actor && d?.parts?.length
      ? select('i.pose', 'Pose', choices.pose, i.pose || 'stand') +
        row(
          btn('power', 'zap', i.on === false ? 'Turn on' : 'Turn off'),
          btn('toggleopen', 'door-open', i.open ? 'Close' : 'Open'),
        )
      : '') +
    (!isStructure(i)
      ? full(
          'attach',
          'layers',
          i.parent ? 'Detach from carrier' : 'Move with another piece',
          i.parent
            ? nameOf(rendered.items.find((p) => p.id === i.parent))
            : 'Keep the current offset when that piece moves or turns',
        )
      : '') +
    sub('Details') +
    field('i.name', 'Display name', nameOf(i)) +
    select('i.role', 'Group', ['pc', 'npc', 'monster', 'object', 'trap', 'important'], i.role) +
    grid([
      ...(host() ? [btn('private', 'lock', 'Host only', tag(i.private))] : []),
      btn('hidden', 'eye-off', 'Hidden', tag(i.hidden)),
      btn('invisible', 'ghost', 'Invisible', tag(i.invisible)),
    ]) +
    row(btn('turnL', 'rotate-ccw', '−45°'), btn('turnR', 'rotate-cw', '+45°')) +
    figureSlider(i, d) +
    heightPanel(i) +
    field('i.color', 'Main colour', i.color || d?.color || '#ae8251', 'color') +
    row(field('i.x', 'X', i.x, 'number'), field('i.z', 'Z', i.z, 'number')) +
    (host()
      ? row(
          btn('pin', 'pin', i.pin ? 'Follow updates' : 'Freeze design', tag(i.pin)),
          btn('registry', 'library-big', 'Designs'),
        )
      : '') +
    full('remove', 'trash-2', 'Delete piece', 'Undo remains available', 'danger')
  )
}
function measure(m) {
  const a = m.start,
    b = m.anchor,
    t = m.target,
    path = surfacePath(shown, a, b),
    format = (n) => num(n) + (Number(num(n)) === 1 ? ' grid · ' : ' grids · ') + num(n * base.unit) + ' ft'
  return (
    '<p>Direct &nbsp; <b>' +
    format(dist(a, t)) +
    '</b></p><p>Surface &nbsp; <b>' +
    (path ? format(path.slice(1).reduce((n, c, i) => n + dist(c, path[i]), 0)) : 'No route') +
    '</b></p>' +
    hint(
      'Height ' +
        num(t.y - b.y) +
        (Math.abs(Number(num(t.y - b.y))) === 1 ? ' grid · one grid is ' : ' grids · one grid is ') +
        base.unit +
        ' ft',
    )
  )
}
function sessionPanel() {
  let members = Array.from(session.members.values())
  return (
    pauseTools() +
    (host()
      ? link.mode === 'idle'
        ? row(btn('invite', 'user-round-plus', 'Host', 'gold'), btn('join', 'scan-qr-code', 'Join'))
        : full('invite', 'share-2', 'Invite devices', link.code || 'Connection options')
      : full('connection', 'wifi', session.me.name, title(role()) + ' · Connection options')) +
    (dm()
      ? sub('Publishing') +
        row(
          btn('draft', live ? 'circle-dot' : 'pencil', live ? 'Live edits' : 'Drafting', tag(live)),
          btn('apply', 'check', 'Apply'),
          ib('discard', 'x', 'Discard'),
        ) +
        hint(
          'Draft edits stay off the public table. Other DMs can see a selection preview when you edit shared areas.',
        )
      : '') +
    (conflict
      ? full(
          'recoverdraft',
          'history',
          'Review saved draft',
          conflict.length + ' changes · Reapply on the current scene',
        )
      : '') +
    (session.pending.length
      ? sub('Edit proposals') +
        session.pending
          .map(
            (p) =>
              '<div class="pad">' +
              esc(p.name + ' · ' + p.label) +
              '<p>' +
              p.ops.length +
              ' changes</p>' +
              row(btn('accept:' + p.id, 'check', 'Publish', 'gold'), btn('reject:' + p.id, 'x', 'Decline')) +
              '</div>',
          )
          .join('')
      : '') +
    (host()
      ? sub('Connected devices') +
        (members.length
          ? members
              .map(
                (m) =>
                  '<div class="pad"><h3>' +
                  esc(m.name) +
                  ' · ' +
                  title(m.role) +
                  '</h3>' +
                  (m.role === 'player'
                    ? select(
                        'assign:' + m.id,
                        'Character',
                        [['', 'Waiting'], ...pcs().map((i) => [i.id, nameOf(i)])],
                        m.pc || '',
                      ) +
                      (m.character
                        ? full(
                            'spawnpc:' + m.id,
                            'user-round-plus',
                            m.pc ? 'Apply requested look' : 'Place ' + m.character.name,
                            'Character requested by ' + m.name,
                          )
                        : '')
                    : m.role === 'dm'
                      ? grid(
                          ['build', 'move', 'publish', 'tv'].map((k) =>
                            btn('grant:' + m.id + ':' + k, null, title(k), tag(m.caps[k])),
                          ),
                        )
                      : '') +
                  btn('kick:' + m.id, 'x', 'Remove device', 'danger') +
                  '</div>',
              )
              .join('')
          : hint('No other devices connected. Host a session to invite players, co-DMs and the TV.'))
      : '') +
    (role() === 'player' ? full('portrait', 'user-round', 'My character') : '') +
    full('marks', 'flag', 'Markers', session.markers.length + ' open') +
    (link.mode !== 'idle'
      ? full('leave', 'circle-stop', host() ? 'End session' : 'Leave session', '', 'danger')
      : '')
  )
}

let edge = 'n',
  wall = 'stone-wall',
  depth = 0.25,
  current = 1,
  dragSculpt = false,
  equipId = null,
  slot = '',
  brush = 'tree',
  density = 0.35
const directions = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] },
  edges = [
    ['n', 'North'],
    ['e', 'East'],
    ['s', 'South'],
    ['w', 'West'],
  ],
  faces = [['top', 'Top'], ...edges, ['bottom', 'Underside']]
const tools = ['terrain', 'paint', 'wall', 'morebuild']
const designs = (...types) =>
  registry
    .list()
    .filter((d) => types.includes(d.kind))
    .sort((a, b) => (a.variant || 0) - (b.variant || 0))
    .map((d) => [d.id, d.name])
function builder(s) {
  const sel = selectedCells(),
    count = sel.length
  const intro =
    grid(
      [
        btn('singleTile', '', 'Single', tag(selectMode === 'one')),
        btn('tilemulti', '', 'Multi', tag(selectMode === 'multi')),
        btn('tilebox', '', 'Box', tag(selectMode === 'box')),
      ],
      3,
    ) +
    (count
      ? row(
          sub(
            count +
              ' ' +
              (count === 1 ? 'tile' : 'tiles') +
              ' · ' +
              (faces.find((v) => v[0] === face)?.[1] || 'Top'),
          ),
          btn('reselect', 'focus', 'Select again'),
        )
      : hint(
          'Tap once for one face, twice for its connected plane. Multi toggles tiles. Box selects opposite corners.',
        ))
  if (s === 'terrain')
    return (
      intro +
      select(
        'step',
        'Grid step',
        [0.25, 0.5, 0.75, 1, 2].map((n) => [n, String(n)]),
        step,
      ) +
      row(
        btn('up', 'plus', 'Raise', 'gold'),
        btn('down', 'minus', 'Lower'),
        ib('drag', 'hand', 'Drag to sculpt', tag(dragSculpt)),
      ) +
      hint(
        'Use Lift to drag vertically. Tap the side handle to change direction. Drag left to push or right to pull. You can also drag a selected side directly.',
      ) +
      blockLimits(sel[0] || anchor) +
      sub('Gradient') +
      select(
        'corner',
        'Lift point',
        [
          'North west',
          'North east',
          'South east',
          'South west',
          'North side',
          'East side',
          'South side',
          'West side',
        ].map((k, i) => [i, k]),
        corner,
      ) +
      row(
        btn('slopeup', 'plus', 'Slope'),
        btn('slopedown', 'minus', 'Slope'),
        btn('flat', 'layers', 'Flatten'),
      ) +
      sub('Extend a face') +
      select('edge', 'Direction', edges, edge) +
      row(btn('push', 'minus', 'Push in'), btn('pull', 'plus', 'Pull out')) +
      hint('Pull to extend a side by one block. Push to remove its outer layer.') +
      row(btn('stack', 'layers', 'Ceiling +3'), btn('cuttiles', 'trash-2', 'Delete', 'danger'))
    )
  if (s === 'paint')
    return (
      intro +
      select('paint', 'Material', designs('terrain'), paint) +
      row(
        btn('brushstart', 'paintbrush', 'Paint', 'gold'),
        btn('brushsettings', 'settings-2', 'Brush settings'),
      ) +
      full('browse', 'palette', 'Browse textures', get(paint)?.name) +
      (get(paint)?.liquid
        ? range('depth', 'Liquid depth', depth, 0.05, 3, 0.05) +
          range('flow', 'Current direction', flow, 0, 360, 15) +
          range('current', 'Flow speed', current, 0, 3, 0.1) +
          row(btn('coat', 'check', 'Fill', 'gold'), btn('dig', 'minus', 'Dig & fill'))
        : select('face', 'Face', faces, face) +
          row(btn('coat', 'paintbrush', 'One face', 'gold'), btn('coatall', 'box', 'Whole block'))) +
      sub('Water, acid & lava') +
      grid(
        ['water', 'acid', 'lava'].map((v) => btn('liquid:' + v, '', title(v), tag(paint === v))),
        3,
      ) +
      btn('drain', 'x', 'Drain liquid')
    )
  if (s === 'wall')
    return (
      intro +
      select('wall', 'Structure', designs('wall', 'roof'), wall) +
      (get(wall)?.kind === 'roof'
        ? hint('Roof tiles sit 1½ grids above the selected surfaces.')
        : select('edge', 'Grid line', [...edges, ['all', 'Perimeter']], edge)) +
      row(btn('walladd', 'plus', 'Build', 'gold'), btn('wallremove', 'trash-2', 'Remove')) +
      hint('Build on a grid line to replace an existing section. Select a door in Move to open or close it.')
    )
  return (
    intro +
    row(
      btn('capture', 'copy', 'Copy area'),
      btn('paste', 'layers', 'Stamp' + (clip ? ' · ' + clip.cells.length : '')),
    ) +
    hint(
      'Includes pieces, materials and elevations. Stamping replaces the destination surface and adds copies of the pieces.',
    ) +
    full('covers', 'square-stack', 'Cover layers', 'Hide sets or paint named groups') +
    sub('Scatter') +
    select('brush', 'Object', designs('prop'), brush) +
    range('density', 'Coverage', density, 0.05, 1, 0.05) +
    btn('scatter', 'sparkles', 'Fill selection') +
    sub('Scene') +
    grid([
      btn('cue', 'sparkles', 'Scene cues'),
      btn('light', 'sun', 'Lighting'),
      btn('lights', 'lightbulb', 'Lights'),
      btn('roster', 'rows-3', 'Pieces'),
      btn('undo', 'undo-2', 'Undo'),
      btn('redo', 'redo-2', 'Redo'),
    ]) +
    (host()
      ? row(btn('seal', 'lock', 'Host only'), btn('reveal', 'lock-open', 'Share tiles')) +
        hint(
          'Host only also hides pieces on these tiles. Share tiles restores pieces hidden with the area. Other private pieces stay private.',
        )
      : '')
  )
}
function sculptBy(delta) {
  if (!can('build') || mode !== 'Build' || !cells.length || !delta || display) return
  const chosen = new Set(cells)
  edit('Sculpt terrain', (w) => {
    const tiles = w.cells.filter((c) => chosen.has(c.id))
    for (let i of w.items) {
      const c = ground(w, i.x, i.z, i.y)
      if (c && chosen.has(c.id) && Math.abs(i.y - supportingSurface(c, i.x, i.z)) < 0.59) i.y += delta
    }
    for (let c of tiles) {
      c.y += delta
      if (c.liquid) c.level += delta
      if (c.base != null) c.base += delta
    }
  })
  anchor = null
  reopen()
}
function build(a) {
  if (!can('build') || mode !== 'Build') return
  if (a === 'stack' && cells.length) return applyBounds(true, true)
  if (a === 'reselect') {
    activePick = null
    anchorSurface = null
    cells = []
    anchor = null
    dragSculpt = false
    closeSheet()
    return refresh()
  }
  if (a === 'paste' && clip) {
    anchorSurface = null
    tool = 'paste'
    closeSheet()
    return refresh()
  }
  if (a === 'add' && anchor) return applyBounds()
  if (!cells.length) return note('Select tiles on the map first.')
  anchor = null
  anchorSurface = null
  if (a === 'up' || a === 'down') return sculptBy(a === 'up' ? step : -step)
  if (a === 'drag') {
    dragSculpt = !dragSculpt
    closeSheet()
    refresh()
    return note(dragSculpt ? 'Drag up or down to sculpt.' : 'Orbit controls restored.')
  }
  let sel = selectedCells(),
    ids = new Set(cells)
  if (a === 'capture') {
    const origin = sel[0]
    if (!origin) return
    // Copy the contents of the selected surfaces, keeping other floors intact.
    const pieces = rendered.items.filter((i) => {
      const c = ground(rendered, i.x, i.z, i.y)
      return c && ids.has(c.id) && Math.abs(i.y - supportingSurface(c, i.x, i.z)) < 2.2
    })
    clip = copy({
      cells: sel,
      origin,
      items: pieces,
    })
    note('Copied ' + sel.length + ' tiles and ' + clip.items.length + ' pieces.')
    return reopen()
  }
  if (a === 'paste') return note('Copy a selection first.')
  let next = []
  edit(title(a), (w) => {
    let targets = w.cells.filter((c) => ids.has(c.id))
    const targetKeys = new Set(targets.map(blockColumn))
    const scatterSpace = a === 'scatter' ? footprintIndex(w, get) : null
    let outside = (c, k) => !targetKeys.has(c.x + directions[k][0] + ',' + (c.z + directions[k][1]))
    for (let c of targets) {
      if (a === 'flat') delete c.corners
      if (a === 'slopeup' || a === 'slopedown') {
        c.corners ??= [0, 0, 0, 0]
        for (let n of corner < 4 ? [corner] : [corner - 4, (corner - 3) % 4])
          c.corners[n] += (a === 'slopeup' ? 1 : -1) * step
        if (c.y + Math.min(...c.corners) <= (c.base ?? -1)) c.base = c.y + Math.min(...c.corners) - 0.25
      }
      if (a === 'push' || a === 'pull') {
        let k = edge === 'all' ? 'n' : edge
        if (!outside(c, k)) continue
        if (a === 'push') {
          w.cells = w.cells.filter((v) => v.id !== c.id)
          continue
        }
        let [dx, dz] = directions[k],
          x = c.x + dx,
          z = c.z + dz,
          other = replacementSlot(w, { ...c, x, z })
        let v = { ...copy(c), x, z, id: other?.id || uid() }
        if (other) w.cells[w.cells.indexOf(other)] = v
        else w.cells.push(v)
        next.push(v.id)
      }
      if (a === 'seal' && host()) {
        c.private = true
        for (const v of w.items)
          if (
            !v.private &&
            Math.abs(v.x - c.x) <= 0.5 &&
            Math.abs(v.z - c.z) <= 0.5 &&
            Math.abs(v.y - c.y) < 2.2
          ) {
            v.private = true
            v.sealedBy = c.id
          }
      }
      if (a === 'reveal' && host()) {
        delete c.private
        for (const v of w.items)
          if (v.sealedBy === c.id) {
            delete v.sealedBy
            delete v.private
          }
      }
      if (a === 'coat' || a === 'coatall' || a === 'dig') {
        if (get(paint)?.liquid) {
          if (c.openTop) continue
          if (a === 'dig') {
            c.y -= depth
            if (!c.openBottom) c.base = Math.min(blockBase(c), c.y + Math.min(0, ...(c.corners || [])) - 0.25)
          }
          c.liquid = paint
          c.level = c.y + depth
          c.flow = flow
          c.speed = current
        } else if (a === 'coatall') {
          c.mat = paint
          delete c.faces
          delete c.pin
        } else {
          c.faces ??= {}
          c.faces[face] = paint
        }
      }
      if (a === 'drain') {
        delete c.liquid
        delete c.level
        delete c.flow
        delete c.speed
      }
      if (a === 'scatter' && !c.openTop && Math.random() <= density) {
        const proposal = {
          id: uid(),
          asset: brush,
          role: 'object',
          x: c.x,
          y: c.liquid ? c.level : c.y,
          z: c.z,
          rot: Math.round(Math.random() * 360),
          scale: 0.7 + Math.random() * 0.45,
          ...(c.private ? { private: true } : {}),
        }
        proposal.y = supportingSurface(c)
        if (c.liquid && opts.waterView !== 'above')
          Object.assign(proposal, { y: bedAt(c), anchorMode: 'bed', offsetY: 0 })
        if (fitFootprint(w, proposal, get, scatterSpace).ok) {
          w.items.push(proposal)
          scatterSpace.reserve(proposal)
        }
      }
      if (a === 'walladd' || a === 'wallremove') {
        let roof = get(wall)?.kind === 'roof'
        for (let k of roof
          ? ['n']
          : edge === 'all'
            ? Object.keys(directions).filter((k) => outside(c, k))
            : [edge]) {
          let [dx, dz] = roof ? [0, 0] : directions[k],
            p = { x: c.x + dx / 2, z: c.z + dz / 2, y: c.y + (roof ? 1.5 : 0) }
          w.items = w.items.filter(
            (i) => get(i.asset)?.kind !== (roof ? 'roof' : 'wall') || dist(i, p) > 0.02,
          )
          if (a === 'walladd')
            w.items.push({
              id: uid(),
              asset: wall,
              role: 'object',
              ...p,
              scale: 1,
              rot: dx ? 90 : 0,
              ...(c.private ? { private: true } : {}),
            })
        }
      }
    }
    if (a === 'cuttiles') w.cells = w.cells.filter((c) => !ids.has(c.id))
  })
  if (next.length) cells = next
  else if (host()) cells = selectedCells().map((c) => c.id)
  view.mark(markOpts())
  reopen()
}
// Side pulls and stamps replace the intersecting span, never a floor below
// a bridge or above a tunnel. Reject ambiguous replacements as one batch.
function replacementSlot(w, c) {
  let slot
  for (const b of w.cells) {
    if (b.x !== c.x || b.z !== c.z) continue
    if (blockCeiling(b) <= lowerBound(c) + 1e-6 || blockCeiling(c) <= lowerBound(b) + 1e-6) continue
    if (slot) return null
    slot = b
  }
  return slot
}
function pasteAt(p) {
  if (!clip || !can('build')) return
  const dx = Math.round(p.x) - clip.origin.x,
    dz = Math.round(p.z) - clip.origin.z,
    dy = p.y - clip.origin.y,
    relocate = (v) => ({ ...copy(v), id: uid(), x: v.x + dx, y: v.y + dy, z: v.z + dz })
  const placed = edit('Stamp selection', (w) => {
    for (let c of clip.cells) {
      let v = relocate(c)
      if (v.liquid) v.level += dy
      if (v.base != null) v.base += dy
      const old = replacementSlot(w, v)
      if (old) w.cells[w.cells.indexOf(old)] = { ...v, id: old.id }
      else w.cells.push(v)
    }
    const ids = new Map(clip.items.map((i) => [i.id, uid()]))
    for (let i of clip.items) {
      let v = relocate(i)
      v.id = ids.get(i.id)
      if (v.parent) {
        if (ids.has(v.parent)) v.parent = ids.get(v.parent)
        else delete v.parent
      }
      w.items.push(v)
    }
  })
  if (placed) stop()
}
function worldReady() {
  return mayEdit() && dm() && can('build') && mode === 'Build' && (!session.me || !!session.remote)
}
function focusDetail(v, dist = 20) {
  const y = sampleAtlas(rendered, v.x, v.z)?.y ?? ground(rendered, v.x, v.z)?.y ?? 0
  view.look({ x: v.x, z: v.z, y }, dist, false)
}
function frameLocal(top = false) {
  const a = shown.atlas || shown.zone
  if (a && dm() && !display && mode !== 'Play') {
    view.home(top, true)
    focusDetail(a, top ? 45 : 26)
  } else view.home(top)
}
function travelTo(x, z) {
  if (!host()) return session.travelAtlas(x, z)
  if (!local.atlas || !live || !mayEdit()) return false
  local = base = atlasWindow(local, x, z)
  persist()
  session.publish()
  return true
}
function scheduleTravel(v) {
  if (
    !v.at ||
    !(base.atlas || base.zone) ||
    onStage ||
    editor ||
    !dm() ||
    mode === 'Play' ||
    !live ||
    !mayEdit()
  )
    return
  const w = base,
    a = w.atlas || w.zone
  clearTimeout(panTimer)
  const [x, z] = [v.at[0], v.at[2]].map((t) => Math.max(-a.size / 2, Math.min(a.size / 2 - 1, Math.round(t))))
  if (Math.max(Math.abs(x - a.x), Math.abs(z - a.z)) <= 27) return
  panTimer = setTimeout(() => {
    if (
      base === w &&
      live &&
      mayEdit() &&
      !sheet &&
      !editor &&
      mode !== 'Play' &&
      !dragPreview &&
      !painting &&
      !cells.length &&
      !queue &&
      travelTo(x, z) &&
      host()
    )
      refresh()
  }, 200)
}
function submitLandscape(ops, label) {
  if (!worldReady() || !ops.length) return false
  if (live) return host() ? commit(ops, label) : session.edit(ops, label)
  const prev = edited || base
  if (
    prev.atlas &&
    ops.some(({ next, old }) => {
      const r = next || old
      return Math.abs(r.x - prev.atlas.x) > 45 || Math.abs(r.z - prev.atlas.z) > 45
    })
  )
    return false
  const next = patch(prev, ops)
  if (!next) return false
  draftUndo.push({ ops, label })
  draftRedo = []
  edited = next
  refresh()
  return true
}
function enterWorldEditor(initial) {
  if (!mayEdit() || !dm() || !can('build') || editor) return
  if (mode !== 'Build') switchMode('Build')
  stop()
  clearTimeout(panTimer)
  worldSource = edited || base
  // A builder working on this region should not follow the host's next trip.
  if (!host() && base.zone && live) session.travelAtlas(base.zone.x, base.zone.z)
  let priorDraft, draftAtlas
  function currentWorld() {
    if (!edited?.atlas) return edited || base
    if (edited !== priorDraft) {
      draftAtlas = atlasPatch(base, difference(base, edited)) || edited
      priorDraft = edited
    }
    return draftAtlas
  }
  editor = openWorldEditor(
    {
      world: currentWorld,
      list: () => registry.list(),
      ready: worldReady,
      host,
      live: () => live,
      canUndo: () => (!live ? draftUndo.length : host() ? undo.length : session.canUndo),
      canRedo: () => (!live ? draftRedo.length : host() ? redo.length : session.canRedo),
      reverse(back) {
        if (live && !host()) return session.liveUndo(back)
        reverse(back)
      },
      travel: (v) => live && session.travelAtlas(v.x, v.z),
      submit: submitLandscape,
      backup: (w) => exportWorld(w, registry),
      onclose(v) {
        editor = worldOps = worldSource = null
        if (v && worldReady() && host() && base.atlas && live) travelTo(v.x, v.z)
        refresh()
        if (v && worldReady()) focusDetail(v)
      },
    },
    initial,
  )
  view.clear()
  organiser.reset()
}
function setWorld(w) {
  if (frozen() || !host() || !w) return
  if (onStage) {
    stageVisible(false)
    mode = 'Move'
  }
  conflict = null
  reset()
  cleanDraft()
  live = true
  driving = false
  undo = []
  redo = []
  local = base = w
  persist()
  session.reset()
  refresh()
  frameLocal()
}
function canSwitch() {
  if (!host()) return false
  if (edited && !confirm('Discard this draft and change worlds?')) return false
  return !session.members.size || confirm('Change the live world? Players will wait for reassignment.')
}
function catalogueFor(k, target = null) {
  equipId = target
  slot = target ? k : ''
  kind = k
  search = family = ''
  page = 0
  openSheet('place')
}
function useDesign(id) {
  let d = get(id)
  if (!d) return
  if (d.kind === 'terrain') {
    if (!can('build')) return note('A builder can apply materials.')
    if (mode !== 'Build') switchMode('Build')
    resetTools()
    paint = id
    tool = 'paint'
    refresh()
    return openSheet('paint')
  }
  if (d.kind === 'pose') {
    if (!item() || !['hero', 'monster'].includes(get(item().asset)?.kind))
      return note('Select a character or creature first.')
    updateItem({ pose: d.pose })
    return openSheet('inspect')
  }
  if (equipId && (d.kind === slot || (slot === 'weapon' && ['torch', 'lantern'].includes(d.shape)))) {
    selected = equipId
    updateItem({ [slot]: id }, 'Equip ' + d.name, equipId)
    equipId = null
    return openSheet('inspect')
  }
  if (equipId) return note('Choose compatible equipment or close the catalogue.')
  if (['roof', 'wall'].includes(d.kind) && mode !== 'Build') {
    if (!can('build')) return note('A builder can place structures.')
    switchMode('Build')
  }
  who = null
  startPlace(id)
}
function cues() {
  try {
    return JSON.parse(localStorage.getItem('tableveil.cues.' + base.id) || '[]')
  } catch {
    return []
  }
}
function cuePanel() {
  return [
    'Scene cues',
    hint(
      'Record light, weather, object states and poses on this device. Replay the cue on pieces that still exist. Positions and visibility stay as they are.',
    ) +
      full('savecue', 'plus', 'Save current scene') +
      cues()
        .map((c) =>
          row(btn('runcue:' + c.id, 'play', c.name), ib('dropcue:' + c.id, 'trash-2', 'Delete cue')),
        )
        .join(''),
  ]
}
function cueAction(a, id) {
  let list = cues(),
    c = list.find((c) => c.id === id)
  if (a === 'savecue') {
    let name = prompt('Name the cue', 'Scene ' + (list.length + 1))
    if (!name) return
    let pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k] ?? null]))
    let settings = { skyTime: daylight(rendered), moonDay: lunarDay(rendered), ...pick(rendered, ['sun', 'azimuth', 'sunColor', 'elevation', 'weather', 'ambient', 'fog']) }
    let states = rendered.items.map((i) =>
      pick(i, [
        'id',
        'on',
        'angle',
        'open',
        'pose',
        'lightColor',
        'range',
        'intensity',
        'falloff',
        'spread',
        'speed',
      ]),
    )
    list.unshift({ name: name.slice(0, 50), settings, states, id: uid() })
  } else if (a === 'runcue' && c) {
    edit('Cue · ' + c.name, (w) => {
      Object.assign(w, c.settings)
      if (!c.settings.skyTime) w.skyTime = daylight({ ...w, skyTime: null })
      for (let i of w.items) {
        let state = c.states.find((p) => p.id === i.id)
        if (state)
          for (let [k, v] of Object.entries(state)) {
            if (v === null) delete i[k]
            else i[k] = v
          }
      }
    })
    return note('Cue · ' + c.name)
  } else list = list.filter((v) => v.id !== id)
  localStorage.setItem('tableveil.cues.' + base.id, JSON.stringify(list))
  reopen()
}
function isStructure(i) {
  return ['wall', 'roof'].includes(get(i?.asset)?.kind)
}
async function act(code) {
  const [a, ...suffix] = code.split(':'),
    id = suffix.join(':'),
    i = item(),
    d = i && get(i.asset, i.pin),
    m = session.markers.find((m) => m.id === id)
  if (cameraSheet() && a === 'close') return closeSheet()
  if (!onStage && !locked && !display && curtain.hidden) {
    if (a === 'cameraKey') return cameraAction('swap')
    if (a === 'focusLock') return cameraAction('selection')
    if (a === 'focusUnlock') return unlockCamera()
    if (a === 'bindings' && cameraSheet()) {
      startMapping($('map').dataset.mode === 'pin' ? 'lens' : pan ? 'move' : 'view')
      return openSheet('bindings')
    }
    if (a === 'binding' && sheet === 'bindings') {
      editMapping(opts.camera, id, null, saveBindings)
      return reopen()
    }
    if (a === 'viewPedestal' && cameraSheet()) {
      const current = binding(opts.camera, 'view', 'twoY')
      const other = current.filter(token => axis(token) !== 'lift')
      if (other.length === current.length) other.push('lift')
      saveBindings({...opts.camera.bindings, 'view/twoY': other})
      return reopen()
    }
    if (a === 'cameraQuick') return openSheet('cameraQuick')
    if (a === 'camDo' && cameraSheet()) return cameraAction(id)
    if (a === 'camera') return openSheet('camera')
    if (cameraSheet()) {
      if (a === 'expand') return panel.classList.toggle('big')
      if (a === 'cameraReset' || a === 'cameraReverse') {
        if (a === 'cameraReset') {
          opts.panFirst = pan = true
          view.pan(pan)
          opts.camera = view.navigation(null)
          unlockCamera()
        } else opts.camera = view.navigation({ reversePad: !opts.camera.reversePad })
        prefs()
        return reopen()
      }
    }
  }
  if (cutLocal()) {
    if (a === 'layerKey') return depthAction(!opts.cut ? 'auto' : cutScene() ? 'off' : 'above')
    if (a === 'cutSettings') return openSheet('cutSettings')
    if (a === 'depth') return depthAction(id)
    if (cutSheet() && a === 'close') return closeSheet()
    if (cutSheet() && a === 'expand') return panel.classList.toggle('big')
    if (a === 'upperfloor' || a === 'lowerfloor') return stepFloor(a === 'upperfloor')
    if (a === 'cut') return depthAction(opts.cut ? 'off' : 'auto')
  }
  if (
    !frozen() &&
    role() === 'table' &&
    ['cut', 'markersVisible', 'pan'].includes(a) &&
    session.remote &&
    !session.blackout
  ) {
    if (a === 'pan') {
      pan = !pan
      opts.panFirst = pan
      view.pan(pan)
    } else {
      const key = a === 'cut' ? 'cut' : 'showMarkers'
      opts[key] = !opts[key]
    }
    prefs()
    return refresh()
  }
  if (locked && !['exitview', 'unlock', 'stay'].includes(a)) return
  if (display && !['exitview', 'unlock', 'stay'].includes(a)) return
  if (onStage) {
    if (a === 'continue') return enterWorld()
    if (a === 'forget') {
      lastSession = null
      arrival = ''
      return drawLobby()
    }
    if (a === 'snapshot') return exploreLast()
    if (a === 'createHero') {
      const { openPortrait } = await import('./portraits.js')
      if (!onStage) return
      return openPortrait(registry, {
        button: 'Save & finish',
        saveOnPick: true,
        onpick: (look) => note(look.name + ' saved on this device.'),
      })
    }
    if (
      ![
        'install',
        'registry',
        'worlds',
        'new',
        'load',
        'arena',
        'atlas',
        'blankatlas',
        'mill',
        'rect',
        'restore',
        'join',
        'expand',
        'close',
      ].includes(a)
    )
      return
  }
  if (a === 'watchCharacter' && sheet === 'roster') {
    if ((fullDirectory() ? organiser.rows : organiser.visible)?.get(id)?.role !== 'pc') return
    const ids = new Set(opts.watchedCharacters?.[shown.id] || [])
    if (ids.has(id)) ids.delete(id)
    else ids.add(id)
    opts.watchedCharacters = { ...opts.watchedCharacters, [shown.id]: [...ids] }
    prefs()
    view.mark(markOpts())
    return refreshDirectory()
  }
  if (a === 'turnBearing' || a === 'selectionBearing') {
    opts[a] = !opts[a]
    prefs()
    view.mark(markOpts())
    return reopen()
  }
  if (a === 'waterView') {
    changeWater(
      waterChoices[(waterChoices.findIndex(([k]) => k === opts.waterView) + 1) % waterChoices.length][0],
    )
    return reopen()
  }
  if (a === 'backstage') return returnHome()
  if (!onStage && !frozen() && role() !== 'table' && curtain.hidden) {
    if (a === 'worldEdit' || a === 'enterable')
      return enterWorldEditor(a === 'enterable' ? 'building' : undefined)
    if (a === 'covers') return openSheet('covers')
    if (a === 'cover') return coverAction(id)
  }
  if (a === 'clearPick') {
    activePick = null
    return markAndShow()
  }
  if (frozen() && !locked && !display) {
    if (a === 'resume' && dm() && session.paused && !inactiveView) return session.setPaused(false)
    if (a === 'leave') return returnHome()
    if (['in', 'out'].includes(a)) return view.zoom(a === 'in' ? 0.8 : 1.25)
    if (['top', 'home'].includes(a)) return frameLocal(a === 'top')
    if (a === 'pan') {
      opts.panFirst = pan = !pan
      view.pan(pan)
    } else if (a === 'cut') opts.cut = !opts.cut
    else if (a === 'markersVisible') opts.showMarkers = !opts.showMarkers
    else return
    prefs()
    return refresh()
  }
  if (a === 'pause' && dm()) return session.setPaused(true)
  if (a === 'askpause' && role() === 'player') {
    if (session.requestPause()) note('Pause requested.')
    return
  }
  if (a === 'declinePause' && dm()) return session.dismissPause(id)
  if (a === 'markLast' && mode === 'Play' && role() !== 'table') return markLast()
  if (
    session.me &&
    (!session.remote || role() === 'table' || (role() === 'player' && !session.assigned)) &&
    !['leave', 'portrait'].includes(a)
  )
    return
  if (mayEdit() && role() !== 'table' && curtain.hidden) {
    if (a === 'roster') return openSheet('roster')
    if (a === 'focusActive') return focusActive()
    if (sheet === 'roster' && ['rosterTab', 'rosterPage', 'activatePiece', 'focusPiece'].includes(a))
      return directoryAction(a, id)
  }
  if (
    !dm() &&
    ![
      'markersVisible',
      'clearMarkers',
      'markercycle',
      'reducedMotion',
      'portrait',
      'send',
      'marks',
      'aim',
      'marktype',
      'dismiss',
      'lookmark',
      'ping',
      'moveask',
      'attack',
      'pc',
      'focus',
      'menu',
      'session',
      'leave',
      'settings',
      'pan',
      'top',
      'home',
      'grid',
      'in',
      'out',
      'cut',
      'names',
      'ui',
      'stop',
      'photo',
      'screen',
      'expand',
      'close',
      'help',
      'light',
      'connection',
      'install',
    ].includes(a)
  )
    return
  if (
    [
      'menu',
      'worlds',
      'new',
      'settings',
      'light',
      'session',
      'cast',
      'pc',
      'marks',
      'inspect',
      'help',
      'cue',
    ].includes(a)
  )
    return openSheet(a)
  if (a === 'quick' && !sheet && canQuick(i)) {
    if (['hidden', 'toggleopen', 'power', 'lock'].includes(id)) return act(id)
    return
  }
  if (['group', 'brushsettings'].includes(a)) return openSheet(a)
  if (tools.includes(a)) {
    if (!can('build') || mode !== 'Build') return
    dragSculpt = false
    multi = false
    order = []
    painting = false
    paintStroke = null
    queue = null
    selected = null
    tool = a
    if (tool === 'terrain' && edge === 'all') edge = 'n'
    refresh()
    return openSheet(a)
  }
  if (
    [
      'up',
      'down',
      'slopeup',
      'slopedown',
      'flat',
      'push',
      'pull',
      'stack',
      'cuttiles',
      'drag',
      'coat',
      'coatall',
      'dig',
      'drain',
      'walladd',
      'wallremove',
      'capture',
      'paste',
      'scatter',
      'seal',
      'reveal',
      'add',
      'reselect',
    ].includes(a)
  )
    return build(a)
  switch (a) {
    case 'levelSnap':
      return changeAnchor(i, id)
    case 'landNow': {
      if (!i || !can('move') || mode === 'Play' || (isStructure(i) && mode !== 'Build')) return
      const drop = landing(i, shown, i.fallTime ?? 1)
      if (!drop) return note('There is no lower supporting surface here.')
      if (['hero', 'monster'].includes(d?.kind)) drop.pose = 'land'
      if (updateItem(drop, 'Fall to support')) closeSheet()
      return updateHud()
    }
    case 'lockBase':
    case 'baseReset': {
      if (!i || mode === 'Play' || !can('move') || !mayEdit() || (isStructure(i) && mode !== 'Build')) return
      const fixed = i.fixedBase ?? d?.fixedBase ?? false
      const reset = a === 'baseReset'
      const patch =
        reset || fixed
          ? {
              baseWidth: undefined,
              baseDepth: undefined,
              fixedBase: reset ? undefined : false,
            }
          : fixedSize(i)
      if (!patch) return note('Choose a base of 32 grids or less first.')
      updateItem(patch, reset ? 'Restore design base' : fixed ? 'Unlock base' : 'Lock base')
      return reopen()
    }
    case 'bounds':
    case 'layer':
      if (mode === 'Build' && can('build')) return applyBounds(a === 'layer')
      return
    case 'layerpick':
      if (mode === 'Build' && can('build')) return pickLayer(id)
      return
    case 'multi':
      if (!can('move') || mode === 'Play') return
      multi = !multi
      order = multi && item() && (mode === 'Build' || !isStructure(item())) ? [selected] : []
      if (multi && !order.length) selected = null
      cells = []
      anchor = anchorSurface = null
      selectMode = 'one'
      tool = 'select'
      closeSheet()
      return refresh()
    case 'tilemulti':
    case 'tilebox':
    case 'singleTile': {
      if (!can('build') || mode !== 'Build') return
      const k = { tilemulti: 'multi', tilebox: 'box', singleTile: 'one' }[a]
      selectMode = selectMode === k ? 'one' : k
      if (selectMode === 'box' || selectMode === 'one') cells = []
      if (tool === 'select') tool = 'terrain'
      selected = null
      anchor = anchorSurface = null
      multi = false
      order = []
      dragSculpt = false
      closeSheet()
      return refresh()
    }
    case 'cycleStep':
      step = { 0.25: 0.5, 0.5: 0.75, 0.75: 1, 1: 2, 2: 0.25 }[step] || 0.25
      return markAndShow()
    case 'drop':
      order = order.filter((p) => p !== id)
      selected = order.at(-1) || null
      markAndShow()
      return order.length ? reopen() : stop()
    case 'bulk':
      return groupAction(id)
    case 'sequence':
      return beginQueue()
    case 'backstep':
      return undoQueue()
    case 'skipstep':
      return advanceQueue()
    case 'brushstart':
      return brushToggle(true)
    case 'brushend':
      return brushToggle(false)
    case 'vary':
      scatterStyle = !scatterStyle
      return reopen()
    case 'replacePaint':
      replacePaint = !replacePaint
      return reopen()
    case 'markercycle':
      markerType = { Move: 'Attention', Attention: 'Attack', Attack: 'Move' }[markerType]
      view.trace()
      return markAndShow()
    case 'markersVisible':
      opts.showMarkers = !opts.showMarkers
      prefs()
      markAndShow()
      return reopen()
    case 'clearMarkers':
      session.clearMarkers()
      note(can('move') ? 'All requests cleared.' : 'Your requests cleared.')
      return reopen()
    case 'close':
      if (sheet === 'aim') {
        ghostMark = null
        view.mark(markOpts())
      }
      if (sheet === 'place') equipId = null
      closeSheet()
      return updateHud()
    case 'expand':
      return panel.classList.toggle('big')
    case 'stop':
      return stop()
    case 'install':
      closeSheet()
      return openInstall()
    case 'invite':
    case 'join':
    case 'connection':
      closeSheet()
      return link.open(a === 'invite' ? 'host' : 'join')
    case 'leave':
      if (confirm(host() ? 'End this session for everyone?' : 'Leave this session?')) {
        closeSheet()
        link.close()
      }
      return
    case 'mode':
      return switchMode(id)
    case 'undo':
    case 'redo':
      if (queue) return a === 'undo' ? undoQueue() : note('Finish the move sequence to redo.')
      if (!host() && live) return session.liveUndo(a === 'undo')
      reverse(a === 'undo')
      return reopen()
    case 'draft':
      if (queue) return note('Finish the move sequence or cancel it first.')
      if (edited) return openSheet('session')
      live = !live
      reopen()
      return
    case 'apply':
      if (queue) stop()
      if (edited) applyDraft()
      else {
        live = true
        refresh()
      }
      return reopen()
    case 'discard':
      if (queue) stop()
      cleanDraft()
      live = true
      refresh()
      return reopen()
    case 'recoverdraft':
      if (
        conflict &&
        confirm('Review these changes on top of the current map? Any current draft will be replaced.')
      ) {
        cleanDraft()
        edited = patch(base, conflict, true)
        conflict = null
        live = false
        closeSheet()
        refresh()
      }
      return
    case 'home':
    case 'top':
      frameLocal(a === 'top')
      if (driving && can('tv')) session.camera(view.snap())
      closeSheet()
      return
    case 'in':
    case 'out':
      return view.zoom(a === 'in' ? 0.8 : 1.25)
    case 'pan':
      pan = !pan
      opts.panFirst = pan
      prefs()
      view.pan(pan)
      return reopen()
    case 'grid':
      opts.grid = opts.grid > 0 ? 0 : 0.27
      view.grid(opts.grid)
      prefs()
      return reopen()
    case 'highlight':
      opts.highlights = opts.highlights.includes(id)
        ? opts.highlights.filter((x) => x !== id)
        : [...opts.highlights, id]
      view.mark(markOpts())
      prefs()
      return reopen()
    case 'instantDrag':
    case 'reducedMotion':
    case 'cut':
    case 'names':
    case 'work':
    case 'cursor':
      opts[a] = !opts[a]
      prefs()
      refresh()
      return reopen()
    case 'allfloors':
      if (cutDM()) {
        clearDepth()
        refresh()
        reopen()
      }
      return
    case 'ui':
      hiddenHud = !hiddenHud
      closeSheet()
      return updateHud()
    case 'screen':
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen()
      else note('Try installing the app for a full-screen view.')
      return
    case 'photo': {
      let l = document.createElement('a')
      l.href = view.shot()
      l.download = 'TableVeil-map.png'
      l.click()
      return
    }
    case 'day':
    case 'dusk':
    case 'night':
      if (can('build'))
        edit(title(a), (w) => {
          w.skyTime = a
          ;[w.sun, w.ambient, w.elevation, w.sunColor] = {
            day: [1, 0.85, 47, '#ffedcf'],
            dusk: [0.65, 0.42, 15, '#ff9854'],
            night: [0.06, 0.12, 43, '#859ad0'],
          }[a]
        })
      return reopen()
    case 'mill':
      if (canSwitch()) {
        const { floodedMill } = await import('./mission.js')
        setWorld(floodedMill(get))
      }
      return
    case 'blankatlas':
    case 'atlas':
      if (canSwitch()) setWorld(createAtlas(+id, a === 'blankatlas'))
      return
    case 'rect':
      if (canSwitch()) setWorld(createWorld(1, 40, undefined, 25))
      return
    case 'arena':
      if (canSwitch()) setWorld(createWorld(+id, size))
      return
    case 'load':
      if (id === local.id) return onStage ? enterWorld() : closeSheet()
      if (canSwitch()) setWorld(await loadWorld(id))
      return
    case 'clone':
      if (canSwitch())
        setWorld({ ...copy(rendered), id: uid(), name: rendered.name.slice(0, 50) + ' copy', rev: 1 })
      return
    case 'deleteworld':
      if (host() && confirm('Delete “' + local.name + '” and its previous save from this device?')) {
        await deleteWorld(local.id)
        worlds = worlds.filter((w) => w.id !== local.id)
        setWorld(worlds[0] ? await loadWorld(worlds[0].id) : createWorld())
      }
      return
    case 'backup':
      if (host()) {
        await exportWorld(local, registry)
        note('Private backup ready. Keep it off public sites.')
      }
      return
    case 'restore':
      if (canSwitch()) {
        let f = document.createElement('input')
        f.type = 'file'
        f.accept = '.tvworld,.zip'
        f.onchange = async () => {
          if (f.files[0]) setWorld(await importWorld(f.files[0], registry))
        }
        f.click()
      }
      return
    case 'recover':
      if (host()) {
        let old = await previousWorld(local.id)
        if (!old) return note('No previous save yet.')
        if (canSwitch()) setWorld({ ...old, id: uid(), name: old.name + ' recovered' })
      }
      return
    case 'place':
    case 'fx':
    case 'lights':
    case 'browse':
      return catalogueFor({ place: 'prop', fx: 'effect', lights: 'light', browse: 'terrain' }[a])
    case 'equipweapon':
    case 'equiparmour':
      return catalogueFor(a.slice(5), selected)
    case 'prev':
    case 'next':
      page = a === 'prev' ? Math.max(0, page - 1) : Math.min(page + 1, +id - 1)
      loadTiles()
      return
    case 'use':
      return useDesign(id)
    case 'priv':
      privatePlace = !privatePlace
      return reopen()
    case 'liquid':
      paint = id
      return reopen()
    case 'registry':
      if (host()) {
        closeSheet()
        openRegistry(registry, {
          id: i?.asset || asset,
          impact: (x) => worlds.reduce((n, w) => n + assetImpact(w, x), 0),
          onselect: (x) => {
            if (onStage) enterWorld()
            useDesign(x)
          },
        })
      }
      return
    case 'portrait':
    case 'dress': {
      const target = a === 'dress' ? i?.id : null,
        waiting = role() === 'player',
        seat = guestID
      const { openPortrait } = await import('./portraits.js')
      closeSheet()
      return openPortrait(registry, {
        initial: target ? i : waiting ? pcs().find((v) => v.id === session.assigned) : undefined,
        waiting,
        button: waiting ? 'Send to DM' : target ? 'Apply look' : 'Place hero',
        onpick: (look) => {
          if (seat !== guestID || frozen() || onStage) return
          look.name = look.name.replace(/[<>]/g, '').trim() || 'Hero'
          if (waiting) {
            guestSent = session.character(look)
            curtainView()
            note(guestSent ? 'Character sent to your DM.' : 'Reconnect and try again.')
          } else if (target) {
            updateItem({ ...look, pin: undefined }, 'Customise miniature', target)
            openSheet('inspect')
          } else {
            privatePlace = false
            who = null
            startPlace(look.asset, look)
          }
        },
      })
    }
    case 'pick':
      if (queue) return note('Finish the move sequence or cancel it first.')
      painting = false
      cells = []
      anchor = anchorSurface = null
      if (multi) return pickPiece(rendered.items.find((i) => i.id === id))
      selected = id
      tool = 'select'
      if (!cuttingAbove && viewFloor !== null && item()?.y > viewFloor + 0.1) viewFloor = null
      refresh()
      if (item()) rememberPick({ item: item() })
      view.mark(markOpts())
      return openSheet('inspect')
    case 'move':
    case 'duplicate':
    case 'remove':
      if (!i) return stop()
      if (isStructure(i) && mode !== 'Build') return note('Use Build to reposition or delete structures.')
      if (a === 'move') {
        activePick = null
        tool = 'move'
        closeSheet()
        return markAndShow()
      }
      if (a === 'duplicate') {
        let v = { ...copy(i), id: uid(), x: i.x + footprint(i, get).width }
        delete v.parent
        if (!fitAllowed(v)) return
        if (edit('Copy piece', (w) => w.items.push(v))) {
          selected = v.id
          rememberPick({ item: v })
        }
        view.mark(markOpts())
        return reopen()
      }
      if (
        edit('Delete ' + nameOf(i), (w) => {
          w.items = w.items.filter((p) => p.id !== i.id)
          for (let p of w.items) if (p.parent === i.id) delete p.parent
        })
      )
        stop()
      return
    case 'attach':
      if (!i || isStructure(i)) return
      if (i.parent) {
        updateItem({ parent: undefined }, 'Detach piece')
        return reopen()
      }
      tool = 'attach'
      closeSheet()
      return refresh()
    case 'unarm':
      updateItem({ weapon: 'none' })
      return reopen()
    case 'unarmour':
      updateItem({ armour: 'none' })
      return reopen()
    case 'pin':
      updateItem({ pin: i.pin ? undefined : d.rev })
      return reopen()
    case 'toggleopen':
      if (i.locked) return note('Unlock it first.')
      updateItem({ open: !(i.open ?? d?.open), angle: (i.open ?? d?.open) ? 0 : 90 })
      return reopen()
    case 'lock':
      updateItem({ locked: !i.locked })
      return reopen()
    case 'power':
      updateItem({ on: i.on === false })
      return reopen()
    case 'private':
    case 'hidden':
    case 'invisible':
      if (
        a === 'hidden' &&
        host() &&
        !i.hidden &&
        Array.from(session.members.values()).some((m) => m.pc === i.id) &&
        !confirm(
          'Hiding ' +
            nameOf(i) +
            ' returns its player to the waiting screen. You will need to assign the hero again. Hide it?',
        )
      )
        return
      updateItem({ [a]: !i[a], ...(a === 'private' ? { sealedBy: undefined } : {}) })
      return reopen()
    case 'turnL':
    case 'turnR':
      if (isStructure(i) && mode !== 'Build') return note('Use Build to rotate structures.')
      updateItem({ rot: (i.rot + (a === 'turnL' ? 315 : 45)) % 360 })
      return reopen()
    case 'favourite':
      fav = fav.includes(i.asset) ? fav.filter((x) => x !== i.asset) : [...fav, i.asset]
      prefs()
      return reopen()
    case 'savecue':
    case 'runcue':
    case 'dropcue':
      return cueAction(a, id)
    case 'focus':
      activePick = null
      selected = null
      view.trace()
      party = dm() ? id : session.assigned
      ghostMark = null
      tool = 'select'
      closeSheet()
      refresh()
      const hero = party !== 'party' && shown.items.find((p) => p.id === party)
      if (hero) {
        rememberPick({ item: hero })
        markAndShow()
      }
      return
    case 'ping':
    case 'attack':
    case 'moveask':
      markerType = { ping: 'Attention', attack: 'Attack', moveask: 'Move' }[a]
      ghostMark = null
      selected = ownHero()?.id || null
      view.trace()
      tool = 'marker'
      closeSheet()
      view.mark(markOpts())
      return updateHud()
    case 'marktype':
      if (ghostMark) {
        ghostMark.type = markerType = id
        view.mark(markOpts())
        reopen()
      }
      return
    case 'send':
      if (ghostMark && session.mark(ghostMark)) {
        stop()
        note('Marker sent.')
      } else note('Could not send. Check your connection.')
      return
    case 'lookmark':
      if (m) {
        view.look(m.target, 7, true)
        closeSheet()
      }
      return
    case 'dismiss':
      session.dismiss(id)
      return reopen()
    case 'approve': {
      if (!m || !can('move')) return
      let pc = rendered.items.find((i) => i.id === m.pc)
      if (!pc || dist(m.start, pc) > 0.1)
        return note('The character moved since this request. Ask for a new marker.')
      const visible = sightWorld(rendered, get, m.pc),
        c = ground(visible, m.anchor.x, m.anchor.z, m.anchor.y)
      if (
        !visiblePoint(visible, m.anchor) ||
        (!(
          c &&
          (Math.abs(supportingSurface(c, m.anchor.x, m.anchor.z) - m.anchor.y) < 0.3 ||
            (c.liquid && Math.abs(bedAt(c, m.anchor.x, m.anchor.z) - m.anchor.y) < 0.3))
        ) &&
          !visible.items.some((i) => dist(i, m.anchor) < 0.15))
      )
        return note('The target changed. Check the location and move manually.')
      if (
        dist(m.target, pc) < 0.001 ||
        updateItem(
          { ...pos(m.target), ...altitudeEdit({ ...pc, ...pos(m.target) }, m.target.y, rendered) },
          'Move ' + nameOf(pc),
          m.pc,
        )
      ) {
        if (live && host()) session.dismiss(id)
        else note('Clear the request after the edit is published.')
      }
      return reopen()
    }
    case 'spawnpc': {
      let member = session.members.get(id)
      if (!member?.character) return
      if (!live) return note('Apply or discard the draft before assigning a player.')
      if (member.pc) {
        updateItem({ ...member.character, pin: undefined }, 'Update hero', member.pc)
        return reopen()
      }
      switchMode('Move')
      privatePlace = false
      who = id
      return startPlace(member.character.asset, member.character)
    }
    case 'grant': {
      let key = suffix.pop(),
        member = session.members.get(suffix.join(':'))
      if (member) session.grant(member.id, { [key]: !member.caps[key] })
      return
    }
    case 'kick':
      return link.kick(id)
    case 'accept':
    case 'reject':
      session.review(id, a === 'accept')
      return reopen()
    case 'direct':
      if (can('tv')) {
        driving = !driving
        if (driving) session.camera(view.snap())
      }
      return reopen()
    case 'blackout':
      if (can('tv')) session.table(session.focus, !session.blackout)
      return reopen()
    case 'handover':
    case 'preview':
      if (a === 'handover') {
        let v = prompt('Choose a temporary 4–12 digit passcode for DM controls.')
        if (v === null) return
        if (!/^\d{4,12}$/.test(v)) return note('Use 4–12 digits.')
        lockCode = v
        locked = true
        try {
          sessionStorage.setItem('tableveil.handover', lockCode)
        } catch {}
      }
      party = session.focus
      resetTools()
      display = 'table'
      ghostMark = null
      tool = 'select'
      closeSheet()
      return refresh()
    case 'exitview':
      if (locked) {
        display = 'unlock'
        curtainView()
        $('pin')?.focus()
        return
      }
      display = ''
      return refresh()
    case 'stay':
      display = 'table'
      return curtainView()
    case 'unlock':
      if ($('pin')?.value !== lockCode) return note('Incorrect passcode.')
      locked = false
      display = lockCode = ''
      try {
        sessionStorage.removeItem('tableveil.handover')
      } catch {}
      return refresh()
  }
}
function adjustLift(v) {
  if (!ghostMark) return
  lift = Math.max(-6, Math.min(16, Math.round(v * 4) / 4))
  ghostMark.target.y = ghostMark.anchor.y + lift
  view.mark(markOpts())
  const slider = panel.querySelector('[data-f="lift"]')
  if (slider) {
    slider.value = lift
    slider.previousElementSibling.value = lift
    $('lengths').innerHTML = measure(ghostMark)
  }
}
function change(el) {
  let f = el.dataset.f,
    v = el.value
  if (sheet === 'bindings' && f?.startsWith('bind.') && !onStage && !locked && !display) {
    editMapping(opts.camera, f.slice(5), v, saveBindings)
    return reopen()
  }
  if (cameraSheet() && f?.startsWith('nav.') && !onStage && !locked && !display) {
    const key = f.slice(4)
    opts.camera = view.navigation({ [key]: el.tagName === 'SELECT' ? v : +v })
    prefs()
    if (key === 'profile') reopen()
    return
  }
  if (cutLocal()) {
    if (f === 'cutDepth') return depthValue(el)
    if (f === 'cutScope' && cutDM()) {
      cutScope = v
      refresh()
      return reopen()
    }
    if (
      [
        'cutSense',
        'cutBias',
        'wallHeight',
        'section',
        'cutRadiusPct',
        'cutLimit',
        'cutDelay',
        'actorOpacity',
        'actorRadius',
        'actorTime',
      ].includes(f)
    ) {
      opts[f] = el.type === 'range' ? +v : v
      prefs()
      refresh()
      return
    }
  }
  if (f === 'cutArea' && cutLocal()) {
    opts.cutArea = areaFactor(v)
    view.cutArea(opts.cutArea)
    if (cutScene()) {
      refresh()
      reopen()
    }
    prefs()
    return
  }
  if ((f === 'background' && ['auto','surface','water','underground'].includes(v)) ||
      (f === 'creatureBearings' && fullDirectory() && ['off','all','encounter'].includes(v))) {
    opts[f] = v
    prefs()
    return refresh()
  }
  if (f === 'quality' && detailOptions.some(([k]) => k === v)) {
    opts.quality = v
    prefs()
    if (!onStage) refresh()
    return
  }
  if (el.dataset.quick) return changeQuick(el)
  if (f === 'rosterEye' && sheet === 'roster' && fullDirectory()) {
    directory.eye = v
    directory.page = 0
    return refreshDirectory()
  }
  if (!f || frozen() || locked || display || (onStage && f !== 'size') || role() === 'table') return
  if (['number', 'range'].includes(el.type)) {
    if (v === '' || !Number.isFinite(+v)) return
    v = Math.max(-5000, Math.min(5000, +v))
  }
  if (f === 'waterView') return changeWater(v)
  if (f === 'waterClarity') {
    opts.waterClarity = Math.max(0.1, Math.min(1, +v))
    prefs()
    return refresh()
  }
  if (f === 'grid') {
    opts[f] = v
    prefs()
    view.grid(v)
    return
  }
  if (!dm()) return
  if (['anchorMode', 'altitude', 'offsetY', 'fallTime'].includes(f)) {
    const i = item()
    if (!i || !can('move') || mode === 'Play' || (isStructure(i) && mode !== 'Build')) return
    if (f === 'anchorMode') return changeAnchor(i, v)
    if (f === 'offsetY')
      return changeAnchor(i, i.anchorMode, (i.anchorMode === 'clearance' ? 1 : -1) * Math.abs(v))
    if (f === 'altitude') updateItem(altitudeEdit(i, v, shown), 'Change altitude')
    if (f === 'fallTime') updateItem({ fallTime: Math.max(0.2, Math.min(8, v)) }, 'Adjust fall time')
    return reopen()
  }
  if (f.startsWith('assign:')) {
    session.assign(f.slice(7), v)
    return reopen()
  }
  if (['figureSize', 'dragonAge', 'nearbyFigure'].includes(f)) return adjustFigure(item(), f, v)
  if (['baseWidth', 'baseDepth'].includes(f) && item() && can('move')) {
    if (mode === 'Play' || (isStructure(item()) && mode !== 'Build')) return
    updateItem({ [f]: Math.min(32, Math.max(0.125, Math.round(v * 8) / 8)) }, 'Resize base')
    lastPanel = ''
    return reopen()
  }
  if (f.startsWith('i.') && item()) {
    let key = f.slice(2)
    if (key === 'scale') {
      const d = get(item().asset, item().pin)
      if (isFigure(d)) v = Math.max(0.125 / naturalSpan(d), Math.min(8 / naturalSpan(d), v))
      lastPanel = ''
    }
    if (isStructure(item()) && mode !== 'Build' && ['scale', 'x', 'y', 'z'].includes(key)) {
      note('Use Build to move structures.')
      return reopen()
    }
    if (key === 'angle' && item().locked) {
      note('Unlock it first.')
      return reopen()
    }
    if (key === 'name') v = v.replace(/[<>]/g, '').trim() || get(item().asset)?.name
    if (['x', 'z'].includes(key)) {
      const next = { ...pos(item()), [key]: v },
        c = ground(shown, next.x, next.z, next.y)
      if (c) next.y = supportingSurface(c, next.x, next.z)
      updateItem(moveWithAnchor(item(), next, shown))
    } else updateItem({ [key]: v, ...(key === 'angle' ? { open: v >= 50 } : {}) })
    if (['scale', 'rot', 'x', 'y', 'z'].includes(key)) return reopen()
    return
  }
  switch (f) {
    case 'radius':
      radius = +v
      return
    case 'spacing':
      spacing = +v
      return
    case 'brushShape':
      brushShape = v
      return
    case 'kind':
      kind = v
      family = search = ''
      page = 0
      return reopen()
    case 'family':
      family = v
      search = ''
      page = 0
      return reopen()
    case 'cast':
      return session.table(v, session.blackout)
    case 'size':
      size = +v
      return
    case 'step':
      step = +v
      view.mark(markOpts())
      return
    case 'corner':
      corner = +v
      return
    case 'paint':
      paint = v
      return reopen()
    case 'wall':
      wall = v
      return reopen()
    case 'edge':
      edge = v
      if (tool === 'terrain') face = v
      view.mark(markOpts())
      return
    case 'face':
      face = v
      view.mark(markOpts())
      return
    case 'current':
      current = v
      return
    case 'flow':
      flow = v
      return
    case 'depth':
      depth = v
      return
    case 'density':
      density = v
      return
    case 'brush':
      brush = v
      return
    case 'rename':
      v = v.replace(/[<>]/g, '').trim() || 'Untitled'
      f = 'name'
      break
    case 'sun':
    case 'ambient':
    case 'moonDay':
    case 'sunColor':
    case 'azimuth':
    case 'elevation':
    case 'fog':
    case 'unit':
    case 'weather':
      if (!can('build')) return
      break
    default:
      return
  }
  edit('Change ' + f, (w) => (w[f] = v))
  if (f === 'moonDay') reopen()
}
$('app').addEventListener('input', (e) => {
  const el = e.target
  if (el.id === 'find') {
    search = el.value
    page = 0
    loadTiles()
  }
  if (el.id === 'rosterSearch' && sheet === 'roster') {
    directory.search = el.value
    directory.page = 0
    refreshDirectory()
  }
  if (el.type !== 'range') return
  el.previousElementSibling.value = num(+el.value)
  if (el.dataset.f === 'cutDepth') return depthValue(el, true)
  if (el.dataset.f === 'cutArea' && cutLocal()) {
    el.previousElementSibling.value = el.value + '×'
    view.cutArea(areaFactor(el.value))
  }
  if (el.dataset.f === 'lift' && ghostMark) adjustLift(+el.value)
  if (el.dataset.f === 'moonDay') {
    const preview = panel.querySelector('.moon-preview')
    if (preview) preview.innerHTML = moonPreview({ moonDay: +el.value })
  }
  if (el.dataset.f === 'grid') view.grid(+el.value)
  if (el.dataset.f?.startsWith('nav.')) change(el)
})
$('app').addEventListener('change', (e) => change(e.target))
const run = (a) =>
  act(a).catch((e) => {
    console.error(e)
    note(e.message || 'Action unavailable.')
  })
bindCameraKey(hud, () => run('cameraQuick'))
bindCameraKey(hud, () => run('cutSettings'), '.layer-key')
// A tap on the track advances by one landing. Only an actual drag
// scrubs directly to the touched height. Leave native keyboard input intact.

function thumbBounds(input) {
  const rect = input.getBoundingClientRect()
  const min = +input.min,
    max = +input.max,
    travel = Math.max(1, rect.height - 16)
  const centre = rect.bottom - 8 - ((+input.value - min) * travel) / (max - min || 1)
  return { min, max, travel, centre, bottom: rect.bottom - 8 }
}
// Android's range control otherwise performs a second absolute seek on
// touchstart, even after a cancelled pointerdown.
depthRail.addEventListener(
  'touchstart',
  (e) => {
    if (cuttingAbove && e.target.closest('input[data-f="cutDepth"]') && e.cancelable) e.preventDefault()
  },
  { passive: false },
)
depthRail.addEventListener('pointerdown', (e) => {
  const input = e.target.closest('input[data-f="cutDepth"]')
  if (!input || !cutScene() || !cuttingAbove || e.button !== 0 || railDrag) return
  e.preventDefault()
  const bounds = thumbBounds(input)
  const offset = e.clientY - bounds.centre
  railDrag = {
    id: e.pointerId,
    input,
    from: e.clientY,
    moved: false,
    offset: Math.abs(offset) < 10 ? offset : 0,
    bounds,
  }
  input.setPointerCapture(e.pointerId)
  input.focus({ preventScroll: true })
})
depthRail.addEventListener('pointermove', (e) => {
  const d = railDrag
  if (!d || e.pointerId !== d.id) return
  if (!d.moved && Math.abs(e.clientY - d.from) < 4) return
  d.moved = true
  const { min, max, bottom, travel } = d.bounds
  const next = Math.round(min + ((bottom - e.clientY + d.offset) * (max - min)) / travel)
  const old = d.input.value
  d.input.value = next
  if (old !== d.input.value) depthValue(d.input, true)
})
function endFloorDrag(e) {
  const d = railDrag
  if (!d || d.id !== e.pointerId) return
  railDrag = null
  floorPeek.hidden = true
  if (!cutScene() || !d.input.isConnected) return
  if (d.moved) return depthValue(d.input)
  if (e.type === 'pointerup' && Math.abs(d.from - d.bounds.centre) > 5) stepFloor(d.from < d.bounds.centre)
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
  depthRail.addEventListener(type, endFloorDrag)

panel.addEventListener('keydown', (e) => {
  if (e.target.id === 'depth-number' && e.key === 'Enter') {
    e.preventDefault()
    run('depth:set')
  }
})
verticalScreen?.addEventListener('change', () => {
  if (cameraSheet() && opts.camera.profile === 'auto') reopen()
})
$('app').addEventListener('click', (e) => {
  let b = e.target.closest('[data-a]')
  if (b) run(b.dataset.a)
})
document.addEventListener('keydown', (e) => {
  if (
    e.defaultPrevented ||
    e.composedPath().some((p) => p.tagName === 'DIALOG') ||
    document.querySelector('dialog[open], #tv-portraits') ||
    display ||
    role() === 'table' ||
    !curtain.hidden ||
    e.target.closest('input,select,textarea,[contenteditable]')
  )
    return
  if (sheet && e.key === 'Escape') {
    e.preventDefault()
    run('close')
  }
})
registry.onchange = () => {
  epoch++
  refresh()
  if (host()) session.publish()
  if (sheet === 'place') loadTiles()
}
let wake = null
async function keepAwake() {
  if (link.mode === 'idle' || document.hidden) {
    await wake?.release()
    wake = null
    return
  }
  if (!wake || wake.released)
    try {
      wake = await navigator.wakeLock?.request('screen')
    } catch {}
}
document.addEventListener('visibilitychange', keepAwake)
window.addEventListener('hashchange', () => {
  if (!locked) link.open('auto')
})
try {
  lockCode = sessionStorage.getItem('tableveil.handover') || ''
  if (lockCode) {
    locked = true
    display = 'table'
  }
} catch {}
if (locked) {
  stageVisible(false)
  refresh()
  frameLocal()
} else stageVisible(true)
$('boot').remove()
if (!locked) link.open('auto')
