import { catalogue, choices } from './models.js'
import { Registry, openRegistry } from './registry.js'
import { loadWorlds, saveWorld, deleteWorld, previousWorld, exportWorld, importWorld } from './storage.js'
import {
  createWorld,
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
import { Session } from './sync.js'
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
let worlds = await loadWorlds()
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
let pan = false,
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
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    work: false,
    cursor: false,
    cut: true,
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
  },
  sculptBy,
  adjustLift,
)
const session = new Session(registry, {
  world: () => local,
  commit,
  changed: sessionChanged,
  note,
  camera: (v) => {
    if (role() === 'table') view.setCam(v)
  },
})
const link = session.link,
  role = () => session.me?.role || 'host',
  host = () => role() === 'host',
  dm = () => ['host', 'dm'].includes(role()),
  can = (k) => host() || !!(role() === 'dm' && session.me?.caps?.[k]),
  pcs = () => rendered.items.filter((i) => i.role === 'pc' && !i.private && !i.hidden),
  item = () => rendered.items.find((i) => i.id === selected),
  nameOf = (i) => i?.name || get(i?.asset)?.name || 'Piece',
  pos = (i) => ({ x: i.x, y: i.y, z: i.z }),
  selectedCells = () => rendered.cells.filter((c) => cells.includes(c.id))
setSessionActive(() => link.mode !== 'idle')
function persist() {
  worlds = [local, ...worlds.filter((w) => w.id !== local.id)]
  saveWorld(local).catch((e) => note('Save failed · ' + e.message))
}
if (!worlds.length) persist()
function reset(clearSheet = true) {
  dragSculpt = false
  who = null
  equipId = null
  selected = null
  anchor = null
  cells = []
  ghostMark = null
  tool = 'select'
  stamp = null
  viewFloor = null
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
    curtainView()
    return
  }
  refresh()
  if (homeOnJoin && (!session.me || session.remote?.cells.length)) {
    homeOnJoin = false
    view.home()
  }
  if (
    ['session', 'marks', 'cast', 'inspect', 'roster'].includes(sheet) &&
    !panel.querySelector('input:focus,select:focus')
  )
    openSheet(sheet, true)
}
let conflict = null
function curtainView() {
  let html = ''
  if (
    session.me &&
    (!session.remote || (role() === 'table' && session.blackout) || (role() === 'player' && !session.assigned))
  ) {
    let wait = role() === 'player' && !session.assigned && link.connected,
      blank = role() === 'table' && session.blackout
    html =
      '<img src="icons/mark.svg" width="74" alt=""><h1>' +
      (blank
        ? 'Intermission'
        : wait
          ? 'At the campfire'
          : link.connected
            ? 'Joining the table'
            : 'Waiting for the host') +
      '</h1><p>' +
      (wait
        ? guestSent
          ? 'Character sent. The DM can now place your miniature.'
          : 'Create a miniature or choose a saved character while the DM sets the scene.'
        : blank
          ? 'The DM has paused the table display.'
          : 'The scene will appear when the host is ready.') +
      '</p>' +
      (wait ? btn('portrait', 'user-round', guestSent ? 'Edit character' : 'Choose character', 'gold') : '') +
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
  if (!host() || !ops.length) return false
  let next = patch(local, ops)
  if (!next) return false
  for (let op of ops)
    if (op.bucket === 'cells' && op.old && (!op.next || op.next.y < op.old.y - 1.1)) {
      let c = op.old
      if (
        next.items.some(
          (i) =>
            i.role === 'pc' && Math.abs(i.x - c.x) < 0.51 && Math.abs(i.z - c.z) < 0.51 && Math.abs(i.y - c.y) < 0.3,
        )
      ) {
        note('Move the character off that tile first.')
        return false
      }
    }
  if (record && author === 'host') {
    undo.push({ ops, label })
    if (undo.length > 60) undo.shift()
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
  persist()
  session.publish()
  refresh()
  return true
}
function edit(label, fn) {
  let w = copy(edited || base)
  fn(w)
  let ops = difference(edited || base, w)
  if (!ops.length) return false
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
  if (!edited) return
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
  return (
    shown.items.some((i) => i.id === a.pc) &&
    (shown.items.some((i) => dist(i, q) < 0.2) ||
      shown.cells.some(
        (c) => Math.round(q.x) === c.x && Math.round(q.z) === c.z && Math.abs((c.liquid ? c.level : c.y) - q.y) < 1.2,
      ))
  )
}
function markOpts() {
  return {
    step,
    aimHeight: ghostMark && !display ? lift : null,
    aimFace: mode === 'Build' && !display && tools.includes(tool) ? (tool === 'wall' ? edge : face) : null,
    sculpt: dragSculpt && tool === 'terrain' && !display && mode === 'Build',
    selected: display ? null : selected,
    cells: mode === 'Build' && !display ? selectedCells() : [],
    markers: [...session.markers.filter(markerVisible), ...(!display && ghostMark ? [ghostMark] : [])],
    ghost: dm() && !display && mode !== 'Play' ? session.ghost : null,
    names: opts.names,
    highlights: dm() && !display && mode !== 'Play' ? opts.highlights : [],
  }
}
function refresh() {
  if (session.me && !session.remote) {
    curtainView()
    return
  }
  rendered = edited || base
  let restricted = display || (mode === 'Play' && dm())
  if (!display && restricted && party !== 'party' && !pcs().some((p) => p.id === party)) party = 'party'
  if (display) party = session.focus
  shown = restricted ? sightWorld(display ? base : rendered, get, party) : rendered
  if (viewFloor !== null && !restricted && dm())
    shown = {
      ...shown,
      cells: shown.cells.filter((c) => c.y <= viewFloor + 0.1),
      items: shown.items.filter((i) => i.y <= viewFloor + 0.1),
    }
  if (!shown.items.some((i) => i.id === selected)) selected = null
  if (display && session.blackout) shown = { ...shown, cells: [], items: [] }
  view.show(shown, get, {
    ...opts,
    ...markOpts(),
    floor: viewFloor,
    work: !display && opts.work && mode === 'Build',
    cursor: !display && opts.cursor && mode === 'Build',
    epoch: epoch + (session.assetEpoch || 0),
    build: !display && mode === 'Build',
    passThrough: mode === 'Build' && tool !== 'place' && tool !== 'select',
  })
  updateHud()
  curtainView()
}
function updateHud() {
  if (display || role() === 'table' || hiddenHud) {
    hud.innerHTML =
      '<div class="float exit">' +
      ib(
        display ? 'exitview' : role() === 'table' ? 'leave' : 'ui',
        display && locked ? 'lock' : role() === 'table' ? 'x' : 'minimize',
        display ? 'Return to DM' : role() === 'table' ? 'Disconnect' : 'Show tools',
      ) +
      '</div>' +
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
        : '')
    return
  }
  let build = mode === 'Build',
    play = mode === 'Play',
    picked = item(),
    cnt =
      session.markers.length +
      session.pending.length +
      Array.from(session.members.values()).filter((m) => m.character && !m.pc).length
  let actions = build
    ? [
        ['terrain', 'mountain', 'Sculpt'],
        ['paint', 'paintbrush', 'Surfaces'],
        ['wall', 'brick-wall', 'Walls'],
        ['place', 'box', 'Place'],
        ['fx', 'sparkles', 'Effects'],
        ['morebuild', 'ellipsis', 'More'],
      ]
    : play
      ? [
          ['pc', 'user-round', dm() ? 'View as' : 'Hero'],
          ['ping', 'map-pin', 'Attention'],
          ['attack', 'swords', 'Attack'],
          ['moveask', 'footprints', 'Move'],
          ['marks', 'flag', 'Marks'],
        ]
      : [
          ['place', 'box', 'Place'],
          ['portrait', 'user-round', 'Heroes'],
          ['roster', 'rows-3', 'Pieces'],
          ['marks', 'flag', 'Requests'],
          ['cast', 'monitor', 'Table'],
        ]
  let msg =
    tool === 'place'
      ? (privatePlace ? 'Private · Tap to place ' : 'Tap a surface to place ') +
        (stamp?.name || get(asset)?.name || 'piece')
      : tool === 'attach'
        ? 'Tap the piece that should carry ' + nameOf(item())
        : tool === 'move'
          ? 'Tap a destination for ' + nameOf(item())
          : tool === 'paste'
            ? 'Tap a surface to stamp your selection'
            : tool === 'marker'
              ? 'Tap a visible target · ' + markerType
              : tool === 'select' && play
                ? 'Choose a marker, then tap a target'
                : tool === 'select'
                  ? 'Tap a piece to inspect · Drag to orbit'
                  : cells.length
                    ? cells.length + ' selected · ' + face + ' face'
                    : 'Tap two opposite corners or a single tile'
  if (picked && tool === 'select' && !play) msg = nameOf(picked) + ' selected'
  const brand =
    '<div class="brand float"><button class="worldname" data-a="' +
    (host() ? 'worlds' : 'session') +
    '"><img src="icons/mark.svg" alt=""><span><em>TableVeil</em><b>' +
    esc(base.name) +
    '</b></span>' +
    I('chevron-down', 16) +
    '</button></div>'
  hud.innerHTML =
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
      ? ib('undo', 'undo-2', 'Undo', 'wide') + ib('redo', 'redo-2', 'Redo', 'wide') + '<span class="wide sep"></span>'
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
    ib('home', 'focus', 'Frame map') +
    ib('top', 'layers', 'Top-down view') +
    ib('pan', 'hand', 'Drag to pan', tag(pan)) +
    sep +
    ib('grid', 'grid-3x3', 'Toggle grid', tag(opts.grid > 0)) +
    ib('light', 'sun', 'Lighting & weather') +
    ib('settings', 'settings-2', 'View settings') +
    '</div>' +
    '<div class="rightbar float">' +
    ib('top', 'compass', 'North • top view', 'north') +
    sep +
    ib('in', 'plus', 'Zoom in') +
    ib('out', 'minus', 'Zoom out') +
    sep +
    ib('home', 'focus', 'Frame map') +
    '</div>' +
    '<div class="dock">' +
    actions
      .map(([a, i, n], j) => btn(a, i, n, tool === a || sheet === a ? 'sel' : j === 0 ? 'primary' : ''))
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
    (tool !== 'select' || picked || mode !== 'Move' ? '<div class="tip">' + esc(msg) + '</div>' : '')
  if (!live || tool !== 'select' || picked) {
    const extra =
      (!live ? btn('apply', 'check', 'Apply', 'gold') + ib('discard', 'x', 'Discard draft') : '') +
      (picked && tool === 'select' && !play ? btn('inspect', 'settings-2', nameOf(picked).slice(0, 16)) : '') +
      (tool !== 'select' && build && cells.length
        ? btn(['place', 'paste'].includes(tool) ? 'morebuild' : tool, 'settings-2', 'Edit')
        : '') +
      (tool !== 'select' || picked ? ib('stop', 'x', 'Clear selection') : '')
    hud.insertAdjacentHTML('beforeend', '<div class="float quick">' + extra + '</div>')
  }
}
function closeSheet() {
  sheet = ''
  panel.hidden = true
  panel.innerHTML = ''
  panel.className = ''
  $('app').classList.remove('sheet-open')
}
function openSheet(s, keep = false) {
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
  panel.innerHTML =
    '<div class="panelhead"><h2>' +
    esc(titleText) +
    '</h2>' +
    ib('expand', 'chevrons-up-down', 'Expand or collapse', 'sm') +
    ib('close', 'x', 'Close') +
    '</div><section id="sheet">' +
    body +
    '</section>'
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
  if (s === 'place') loadTiles()
}
function reopen() {
  if (sheet) openSheet(sheet, true)
  else updateHud()
}
function stop() {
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
  asset = id
  stamp = app
  selected = null
  tool = 'place'
  closeSheet()
  recent = [id, ...recent.filter((x) => x !== id)].slice(0, 24)
  prefs()
  refresh()
}
function movePoint(t) {
  let c = t.cell || ground(shown, t.point.x, t.point.z),
    i = t.item
  if (i) return pos(i)
  if (!c) return { x: t.x, y: t.y, z: t.z }
  return { x: c.x, y: c.liquid ? c.level : floor(shown, c.x, c.z, c.y), z: c.z }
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
  if (edit('Place ' + def.name, (w) => w.items.push(it))) return it.id
}
function tap(t) {
  if (!t || display || role() === 'table' || hiddenHud) return
  let p = movePoint(t)
  if (mode === 'Play' || tool === 'marker') {
    if (tool !== 'marker') {
      if (dm() && t.item?.role === 'pc') {
        party = t.item.id
        refresh()
        note('Viewing as ' + nameOf(t.item))
      } else {
        markerType = 'Attention'
        tool = 'marker'
        tap(t)
      }
      return
    }
    let a =
      pcs().find((i) => i.id === (session.assigned || party)) || pcs().find((i) => i.id === selected) || pcs()[0]
    if (!a) return note('Place a player character first.')
    if (!t.cell && !t.item) return note('Choose a visible surface or piece.')
    ghostMark = {
      id: uid(),
      type: markerType,
      pc: a.id,
      start: pos(a),
      target: { ...p },
      anchor: { ...p },
      sender: a.name || nameOf(a),
    }
    lift = 0
    view.mark(markOpts())
    openSheet('aim')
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
    updateItem(p, 'Move ' + nameOf(it))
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
  if (mode === 'Build' && tool !== 'select') {
    let c = t.cell || { x: p.x, z: p.z, y: p.y, id: null },
      at = { x: c.x, z: c.z, y: c.y }
    face = t.face || 'top'
    if (directions[face]) edge = face
    let other = anchor || at
    let list = rendered.cells.filter(
      (n) =>
        n.x >= Math.min(c.x, other.x) &&
        n.x <= Math.max(c.x, other.x) &&
        n.z >= Math.min(c.z, other.z) &&
        n.z <= Math.max(c.z, other.z) &&
        (n.id === ground(rendered, n.x, n.z, viewFloor ?? Infinity)?.id || n.id === c.id),
    )
    if ((!anchor && c.id) || (c.id && anchor?.x === c.x && anchor?.z === c.z)) list = [c]
    anchor = anchor ? null : at
    cells = list.map((n) => n.id)
    if (!c.id && !list.length) {
      anchor = at
      tool = 'terrain'
    }
    session.preview({ ...p, label: tool })
    view.mark(markOpts())
    updateHud()
    if (!anchor || !c.id || sheet) openSheet(tool, true)
    else note('Tap the opposite corner, or Edit for this tile.')
    return
  }
  if (t.item) {
    selected = t.item.id
    openSheet('inspect')
    view.mark(markOpts())
  } else {
    if (mode === 'Build') {
      tool = 'terrain'
      refresh()
      tap(t)
    } else stop()
  }
}
function updateItem(values, label = 'Edit piece', id = selected) {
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
function contents(s) {
  let i = item(),
    d = i && get(i.asset, i.pin),
    scene = rendered,
    def = get(asset),
    canEdit = can('move') || can('build')
  const worldPick = host() ? full('worlds', 'map', 'Worlds', worlds.length + ' saved on this device') : ''
  switch (s) {
    case 'menu':
      return [
        'TableVeil',
        worldPick +
          full(
            'session',
            'users-round',
            'Session',
            role() === 'host' ? 'Invite, assign characters and manage permissions' : 'Your connection and character',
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
          grid([
            btn('settings', 'settings-2', 'Display'),
            btn('light', 'sun', 'Lighting'),
            btn('home', 'focus', 'Frame map'),
            btn('pan', 'hand', pan ? 'Orbit mode' : 'Pan mode'),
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
        sub('Explore') +
          hint(
            'Drag to orbit. Pinch or scroll to zoom, use two fingers or right-drag to pan. For one hand, switch to Pan in the menu. Tap the compass for overhead and the framing icon to return.',
          ) +
          sub('Build') +
          hint(
            'Choose Sculpt, Surfaces or Walls. Tap two opposite tiles. For one tile tap it twice or press Edit. Set the step to ¼ for fine adjustments. Select a side face to push or pull a block. Copy a selection in More, then stamp it elsewhere.',
          ) +
          sub('Move') +
          hint(
            'Tap a piece to change its state or pose. Choose Move here, then tap a surface. Heroes opens the miniature workshop. Use Pieces to recover a hidden prop.',
          ) +
          sub('Play') +
          hint(
            'Choose a character perspective, then pick an action and tap a visible location. Raise the marker into the air before sending it. The DM reviews requests and moves pieces.',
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
                a.cells.length + ' tiles · ' + a.items.length + ' pieces',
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
          [9, 13, 17, 21, 25, 33].map((n) => [n, n + ' × ' + n]),
          size,
        ) +
          hint('Choose an arena to create a separate world. Every material works in every arena.') +
          arenas.map(([n, m, t], idx) => full('arena:' + idx, 'mountain', n, t)).join(''),
      ]
    case 'settings':
      return [
        'View settings',
        select('quality', 'Detail', ['low', 'auto', 'high'], opts.quality) +
          range('grid', 'Grid opacity', opts.grid, 0, 1, 0.05) +
          grid([
            btn('cut', 'layers', 'Cutaway', tag(opts.cut)),
            btn('names', 'user-round', 'Names', tag(opts.names)),
            btn('pan', 'hand', 'Pan', tag(pan)),
            btn('top', 'compass', 'Overhead'),
            btn('reducedMotion', 'wind', 'Still effects', tag(opts.reducedMotion)),
          ]) +
          (dm()
            ? sub('Highlight') +
              grid(
                ['pc', 'monster', 'object', 'npc', 'trap', 'important'].map((r) =>
                  btn('highlight:' + r, 'eye', r === 'pc' ? 'Players' : title(r), tag(opts.highlights.includes(r))),
                ),
              ) +
              sub('Floors') +
              row(
                btn('lowerfloor', 'minus', 'Lower'),
                btn('allfloors', 'layers', viewFloor === null ? 'All' : '≤ ' + viewFloor),
                btn('upperfloor', 'plus', 'Raise'),
              ) +
              hint('Slice the map at the chosen height to reach covered tiles.')
            : '') +
          sub('Controls') +
          row(btn('screen', 'maximize', 'Fullscreen'), btn('ui', 'eye-off', 'Hide tools')) +
          full('photo', 'camera', 'Save a map image', 'Captures the current 3D view including DM-only pieces'),
      ]
    case 'light':
      return [
        'Light & weather',
        can('build')
          ? select(
              'weather',
              'Weather',
              ['clear', 'rain', 'storm', 'wind', 'snow', 'fog', 'lightning'],
              scene.weather,
            ) +
            row(btn('day', 'sun', 'Day'), btn('dusk', 'sunset', 'Dusk'), btn('night', 'moon', 'Night')) +
            range('ambient', 'Ambient light', scene.ambient, 0, 1.6, 0.05) +
            range('sun', 'Sun strength', scene.sun, 0, 2, 0.05) +
            range('azimuth', 'Sun direction', scene.azimuth, 0, 360) +
            range('elevation', 'Sun elevation', scene.elevation, 1, 90) +
            field('sunColor', 'Sun colour', scene.sunColor, 'color') +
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
      return [
        'Scene pieces',
        '<input id="rosterSearch" placeholder="Find a piece…" aria-label="Search pieces">' +
          sub(scene.items.length + ' pieces') +
          '<div id="roster">' +
          [...scene.items]
            .sort((a, b) => Number(b.role === 'pc') - Number(a.role === 'pc'))
            .map((a) =>
              full(
                'pick:' + a.id,
                a.private || a.hidden ? 'eye-off' : kindIcon(get(a.asset)?.kind),
                nameOf(a),
                title(a.role) +
                  ' · ' +
                  a.x.toFixed(1) +
                  ', ' +
                  a.z.toFixed(1) +
                  (a.private ? ' · Private' : a.hidden ? ' · Hidden' : ''),
              ),
            )
            .join('') +
          '</div>',
      ]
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
              ['Attention', 'Attack', 'Move'].map((k) => btn('marktype:' + k, null, k, tag(ghostMark.type === k))),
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
        session.markers.length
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
          : hint('No open requests. In Play mode, tap Attention, Attack or Move to send a marker.'),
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
        builder(s),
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
      (equipId ? (slot === 'weapon' ? ['weapon', 'light'] : ['armour']) : categories).map((k) => [k, title(k)]),
      kind,
    ) +
    (groups.length ? select('family', 'Collection', [['', 'All'], ...groups], family) : '') +
    (host() && !equipId
      ? row(btn('priv', 'eye-off', 'Place privately', tag(privatePlace)), btn('registry', 'package-open', 'Manage'))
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
      .filter((d) => !equipId || d.kind === slot || (slot === 'weapon' && ['lantern', 'torch'].includes(d.shape)))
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
function inspector(i, d) {
  let hero = d?.kind === 'hero',
    actor = hero || d?.kind === 'monster',
    shape = d?.shape,
    canOpen = ['door', 'iron-gate', 'chest', 'cupboard', 'wardrobe', 'bridge', 'gate'].includes(shape)
  return (
    sub((d?.name || 'Piece') + ' · ' + title(i.role)) +
    row(
      btn('move', 'move', 'Move here', 'gold'),
      btn('duplicate', 'copy', 'Copy'),
      ib('favourite', fav.includes(i.asset) ? 'pin-off' : 'pin', 'Favourite', tag(fav.includes(i.asset))),
    ) +
    (canOpen
      ? row(
          btn('toggleopen', i.open ? 'door-closed' : 'door-open', i.open ? 'Close' : 'Open'),
          btn('lock', 'lock', i.locked ? 'Unlock' : 'Lock', tag(i.locked)),
        ) + range('i.angle', 'Opening angle', i.angle ?? (i.open ? 90 : 0), 0, 115)
      : '') +
    (d?.kind === 'light' || d?.kind === 'effect' || ['torch', 'lantern'].includes(get(i.weapon || d?.weapon)?.shape)
      ? row(btn('power', 'zap', i.on === false ? 'Turn on' : 'Turn off'), btn('cue', 'sparkles', 'Scene cues')) +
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
    range('i.scale', 'Size', i.scale, 0.2, 5, 0.05) +
    range('i.y', 'Elevation', i.y, -5, 22, 0.25) +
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
    format = (n) => num(n) + ' grids · ' + num(n * base.unit) + ' ft'
  return (
    '<p>Direct &nbsp; <b>' +
    format(dist(a, t)) +
    '</b></p><p>Surface &nbsp; <b>' +
    (path ? format(path.slice(1).reduce((n, c, i) => n + dist(c, path[i]), 0)) : 'No route') +
    '</b></p>' +
    hint('Height ' + num(t.y - b.y) + ' grids · one grid is ' + base.unit + ' ft')
  )
}
function sessionPanel() {
  let members = Array.from(session.members.values())
  return (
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
    (link.mode !== 'idle' ? full('leave', 'circle-stop', host() ? 'End session' : 'Leave session', '', 'danger') : '')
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
  const intro = count
    ? row(
        sub(
          count + ' ' + (count === 1 ? 'tile' : 'tiles') + ' · ' + (faces.find((v) => v[0] === face)?.[1] || 'Top'),
        ),
        btn('reselect', 'focus', 'Select again'),
      )
    : hint(
        'Tap one tile, then the opposite corner. Tap the same tile twice for a single square. You can close this panel to see more of the map.',
      )
  if (s === 'terrain')
    return (
      intro +
      (!count && anchor ? full('add', 'plus', 'Build on empty space') : '') +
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
      hint('Use the hand to drag a selection vertically. Switch tools to orbit again.') +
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
      row(btn('slopeup', 'plus', 'Slope'), btn('slopedown', 'minus', 'Slope'), btn('flat', 'layers', 'Flatten')) +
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
      const c = tiles.find(
        (c) =>
          Math.round(i.x) === c.x && Math.round(i.z) === c.z && Math.abs(i.y - (c.liquid ? c.level : c.y)) < 0.59,
      )
      if (c) i.y += delta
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
  if (a === 'reselect') {
    cells = []
    anchor = null
    dragSculpt = false
    closeSheet()
    return refresh()
  }
  if (a === 'paste' && clip) {
    tool = 'paste'
    closeSheet()
    return refresh()
  }
  if (a === 'add' && anchor) {
    let cell = { ...anchor, id: uid(), mat: get(paint)?.liquid ? 'grass' : paint }
    if (edit('Add block', (w) => w.cells.push(cell))) cells = [cell.id]
    anchor = null
    refresh()
    return reopen()
  }
  if (!cells.length) return note('Select tiles on the map first.')
  anchor = null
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
    clip = copy({
      cells: sel,
      origin,
      items: rendered.items.filter((i) =>
        sel.some((c) => Math.round(i.x) === c.x && Math.round(i.z) === c.z && Math.abs(i.y - c.y) < 2.2),
      ),
    })
    note('Copied ' + sel.length + ' tiles and ' + clip.items.length + ' pieces.')
    return reopen()
  }
  if (a === 'paste') return note('Copy a selection first.')
  let next = []
  edit(title(a), (w) => {
    let targets = w.cells.filter((c) => ids.has(c.id))
    let outside = (c, k) => !targets.some((t) => t.x === c.x + directions[k][0] && t.z === c.z + directions[k][1])
    for (let c of targets) {
      if (a === 'flat') delete c.corners
      if (a === 'slopeup' || a === 'slopedown') {
        c.corners ??= [0, 0, 0, 0]
        for (let n of corner < 4 ? [corner] : [corner - 4, (corner - 3) % 4])
          c.corners[n] += (a === 'slopeup' ? 1 : -1) * step
        if (c.y + Math.min(...c.corners) <= (c.base ?? -1)) c.base = c.y + Math.min(...c.corners) - 0.25
      }
      if (a === 'stack') {
        if (w.cells.some((v) => v.x === c.x && v.z === c.z && Math.abs(v.y - c.y - 3) < 0.2)) continue
        w.cells.push({ id: uid(), x: c.x, z: c.z, mat: c.mat, y: c.y + 3, base: c.y + 2.75 })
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
          other = ground(w, x, z, c.y)
        let v = { ...copy(c), x, z, id: other?.id || uid() }
        if (other) w.cells[w.cells.indexOf(other)] = v
        else w.cells.push(v)
        next.push(v.id)
      }
      if (a === 'seal' && host()) {
        c.private = true
        for (const v of w.items)
          if (!v.private && Math.abs(v.x - c.x) <= 0.5 && Math.abs(v.z - c.z) <= 0.5 && Math.abs(v.y - c.y) < 2.2) {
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
          if (a === 'dig') c.y -= depth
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
      if (
        a === 'scatter' &&
        Math.random() <= density &&
        !w.items.some((i) => Math.round(i.x) === c.x && Math.round(i.z) === c.z)
      ) {
        w.items.push({
          id: uid(),
          asset: brush,
          role: 'object',
          x: c.x,
          y: c.liquid ? c.level : c.y,
          z: c.z,
          rot: Math.round(Math.random() * 360),
          scale: 0.7 + Math.random() * 0.45,
          ...(c.private ? { private: true } : {}),
        })
      }
      if (a === 'walladd' || a === 'wallremove') {
        let roof = get(wall)?.kind === 'roof'
        for (let k of roof ? ['n'] : edge === 'all' ? Object.keys(directions).filter((k) => outside(c, k)) : [edge]) {
          let [dx, dz] = roof ? [0, 0] : directions[k],
            p = { x: c.x + dx / 2, z: c.z + dz / 2, y: c.y + (roof ? 1.5 : 0) }
          w.items = w.items.filter((i) => get(i.asset)?.kind !== (roof ? 'roof' : 'wall') || dist(i, p) > 0.02)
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
function pasteAt(p) {
  if (!clip || !can('build')) return
  const dx = Math.round(p.x) - clip.origin.x,
    dz = Math.round(p.z) - clip.origin.z,
    dy = p.y - clip.origin.y,
    relocate = (v) => ({ ...copy(v), id: uid(), x: v.x + dx, y: v.y + dy, z: v.z + dz })
  edit('Stamp selection', (w) => {
    for (let c of clip.cells) {
      let v = relocate(c)
      if (v.liquid) v.level += dy
      if (v.base != null) v.base += dy
      const old = ground(w, v.x, v.z, p.y)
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
  stop()
}
function setWorld(w) {
  if (!host() || !w) return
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
  view.home()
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
        .map((c) => row(btn('runcue:' + c.id, 'play', c.name), ib('dropcue:' + c.id, 'trash-2', 'Delete cue')))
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
    let settings = pick(rendered, ['sun', 'azimuth', 'sunColor', 'elevation', 'weather', 'ambient', 'fog'])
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
  if (locked && !['exitview', 'unlock', 'stay'].includes(a)) return
  if (display && !['exitview', 'unlock', 'stay'].includes(a)) return
  if (
    session.me &&
    (!session.remote || role() === 'table' || (role() === 'player' && !session.assigned)) &&
    !['leave', 'portrait'].includes(a)
  )
    return
  if (
    !dm() &&
    ![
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
      'roster',
      'help',
      'cue',
    ].includes(a)
  )
    return openSheet(a)
  if (tools.includes(a)) {
    if (!can('build') || mode !== 'Build') return
    dragSculpt = false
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
      if (!host() && live) return note('Use a draft to undo before sending.')
      reverse(a === 'undo')
      return reopen()
    case 'draft':
      if (edited) return openSheet('session')
      live = !live
      reopen()
      return
    case 'apply':
      if (edited) applyDraft()
      else {
        live = true
        refresh()
      }
      return reopen()
    case 'discard':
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
      view.home(a === 'top')
      if (driving && can('tv')) session.camera(view.snap())
      closeSheet()
      return
    case 'in':
    case 'out':
      return view.zoom(a === 'in' ? 0.8 : 1.25)
    case 'pan':
      pan = !pan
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
    case 'reducedMotion':
    case 'cut':
    case 'names':
    case 'work':
    case 'cursor':
      opts[a] = !opts[a]
      prefs()
      refresh()
      return reopen()
    case 'lowerfloor':
    case 'upperfloor':
    case 'allfloors':
      viewFloor =
        a === 'allfloors' ? null : (viewFloor ?? (a === 'lowerfloor' ? 1 : 0)) + (a === 'lowerfloor' ? -1 : 1)
      refresh()
      return reopen()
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
          ;[w.sun, w.ambient, w.elevation, w.sunColor] = {
            day: [1, 0.85, 47, '#ffedcf'],
            dusk: [0.65, 0.42, 15, '#ff9854'],
            night: [0.06, 0.12, 43, '#859ad0'],
          }[a]
        })
      return reopen()
    case 'arena':
      if (canSwitch()) setWorld(createWorld(+id, size))
      return
    case 'load':
      if (id === local.id) return closeSheet()
      if (canSwitch()) setWorld(worlds.find((v) => v.id === id))
      return
    case 'clone':
      if (canSwitch()) setWorld({ ...copy(rendered), id: uid(), name: rendered.name.slice(0, 50) + ' copy', rev: 1 })
      return
    case 'deleteworld':
      if (host() && confirm('Delete “' + local.name + '” and its previous save from this device?')) {
        await deleteWorld(local.id)
        worlds = worlds.filter((w) => w.id !== local.id)
        setWorld(worlds[0] || createWorld())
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
          impact: (x) =>
            worlds.reduce(
              (n, w) =>
                n +
                w.items.filter((p) => [p.asset, p.weapon, p.armour].includes(x)).length +
                w.cells.filter((p) => [p.mat, p.liquid, ...Object.values(p.faces || {})].includes(x)).length,
              0,
            ),
          onselect: useDesign,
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
          if (seat !== guestID) return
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
      selected = id
      tool = 'select'
      if (viewFloor !== null && item()?.y > viewFloor + 0.1) viewFloor = null
      refresh()
      view.look(item(), 8)
      view.mark(markOpts())
      return openSheet('inspect')
    case 'move':
    case 'duplicate':
    case 'remove':
      if (!i) return stop()
      if (isStructure(i) && mode !== 'Build') return note('Use Build to reposition or delete structures.')
      if (a === 'move') {
        tool = 'move'
        closeSheet()
        return updateHud()
      }
      if (a === 'duplicate') {
        let v = { ...copy(i), id: uid(), x: i.x + 1 }
        delete v.parent
        if (edit('Copy piece', (w) => w.items.push(v))) selected = v.id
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
      updateItem({ open: !i.open, angle: i.open ? 0 : 90 })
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
      party = dm() ? id : session.assigned
      ghostMark = null
      tool = 'select'
      closeSheet()
      refresh()
      if (party !== 'party')
        view.look(
          shown.items.find((p) => p.id === party),
          11,
        )
      return
    case 'ping':
    case 'attack':
    case 'moveask':
      markerType = { ping: 'Attention', attack: 'Attack', moveask: 'Move' }[a]
      ghostMark = null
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
        view.look(m.target, 7)
        closeSheet()
      }
      return
    case 'dismiss':
      session.dismiss(id)
      return reopen()
    case 'approve': {
      if (!m || !can('move')) return
      let pc = rendered.items.find((i) => i.id === m.pc)
      if (!pc || dist(m.start, pc) > 0.1) return note('The character moved since this request. Ask for a new marker.')
      const visible = sightWorld(rendered, get, m.pc),
        c = ground(visible, m.anchor.x, m.anchor.z, m.anchor.y)
      if (
        !(c && Math.abs((c.liquid ? c.level : c.y) - m.anchor.y) < 1.1) &&
        !visible.items.some((i) => dist(i, m.anchor) < 0.15)
      )
        return note('The target changed. Check the location and move manually.')
      if (dist(m.target, pc) < 0.001 || updateItem(pos(m.target), 'Move ' + nameOf(pc), m.pc)) {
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
  if (!f || locked || display || role() === 'table') return
  if (['number', 'range'].includes(el.type)) {
    if (v === '' || !Number.isFinite(+v)) return
    v = Math.max(-5000, Math.min(5000, +v))
  }
  if (f === 'grid' || f === 'quality') {
    opts[f] = v
    prefs()
    if (f === 'grid') view.grid(v)
    else refresh()
    return
  }
  if (!dm()) return
  if (f.startsWith('assign:')) {
    session.assign(f.slice(7), v)
    return reopen()
  }
  if (f.startsWith('i.') && item()) {
    let key = f.slice(2)
    if (isStructure(item()) && mode !== 'Build' && ['scale', 'x', 'y', 'z'].includes(key)) {
      note('Use Build to move structures.')
      return reopen()
    }
    if (key === 'angle' && item().locked) {
      note('Unlock it first.')
      return reopen()
    }
    if (key === 'name') v = v.replace(/[<>]/g, '').trim() || get(item().asset)?.name
    updateItem({ [key]: v, ...(key === 'angle' ? { open: v >= 50 } : {}) })
    return
  }
  switch (f) {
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
}
$('app').addEventListener('input', (e) => {
  const el = e.target
  if (el.id === 'find') {
    search = el.value
    page = 0
    loadTiles()
  }
  if (el.id === 'rosterSearch')
    for (let b of $('roster').children)
      b.hidden = !b.textContent.toLowerCase().includes(el.value.trim().toLowerCase())
  if (el.type !== 'range') return
  el.previousElementSibling.value = num(+el.value)
  if (el.dataset.f === 'lift' && ghostMark) adjustLift(+el.value)
  if (el.dataset.f === 'grid') view.grid(+el.value)
})
$('app').addEventListener('change', (e) => change(e.target))
const run = (a) =>
  act(a).catch((e) => {
    console.error(e)
    note(e.message || 'Action unavailable.')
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
  let k = e.key.toLowerCase(),
    a =
      e.ctrlKey || e.metaKey
        ? k === 'z'
          ? e.shiftKey
            ? 'redo'
            : 'undo'
          : null
        : {
            escape: sheet ? 'close' : hiddenHud ? 'ui' : 'stop',
            g: 'grid',
            b: 'mode:Build',
            m: 'mode:Move',
            p: 'mode:Play',
            f: 'home',
            delete: item() && mode !== 'Play' ? 'remove' : null,
          }[k]
  if (a) {
    e.preventDefault()
    run(a)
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
refresh()
view.home()
$('boot').remove()
if (!locked) link.open('auto')
