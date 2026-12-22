// TableVeil World • zoomable field map. Only published edits cross the session boundary.
import { icon as I } from './icons.js'
import { uid, copy, inverse } from './world.js'
import { atlasRect, atlasPatch, packAtlas } from './atlas.js'
import { plans, decodePlan, encodePlan, capturePlan } from './plans.js'
import { scatterPresets, landscapeBounds } from './landscape.js'
import { makeInk, drawInk, tintFor, boundsOf } from './cartography.js'
const groups = [
  ['explore', 'Explore', 'compass', ['explore', 'section', 'capture']],
  [
    'land',
    'Land',
    'mountain-snow',
    ['raise', 'lower', 'ridge', 'valley', 'smooth', 'erode', 'flatten', 'terrace', 'paint', 'season'],
  ],
  ['rivers', 'Water', 'waves', ['river', 'lake']],
  ['nature', 'Scatter', 'trees', ['scatter', 'erase']],
  ['roads', 'Roads', 'sign', ['road']],
  ['sites', 'Towns', 'castle', ['town', 'building']],
  ['depths', 'Caves', 'mountain', ['tunnel', 'cave', 'dungeon']],
  ['guard', 'Protect', 'shield-check', ['protect', 'unprotect']],
]
const verbs = {
  explore: 'Travel',
  section: 'Cross-section',
  capture: 'Save region',
  ridge: 'Mountain range',
  paint: 'Material',
  season: 'Seasons',
  road: 'Street',
  town: 'Settlement',
  building: 'Building',
  erase: 'Clear scatter',
  unprotect: 'Unprotect',
}
const names = (t) => verbs[t] || t[0].toUpperCase() + t.slice(1)
const neutral = ['explore', 'section', 'capture']
const paths = ['river', 'road', 'tunnel', 'cave', 'dungeon', 'ridge', 'valley', 'section']
const areas = ['town', 'season', 'capture']
const tones = {
  river: '#61eeff',
  lake: '#61eeff',
  road: '#ffd67a',
  scatter: '#9df889',
  erase: '#ff9680',
  building: '#ffc489',
  protect: '#ffeab2',
  unprotect: '#ff9680',
  dungeon: '#d6b9ff',
  cave: '#d6b9ff',
  tunnel: '#d6b9ff',
}
const shapeOptions = ['brush', 'path', 'area']
const clamp = (a, b, c) => Math.min(c, Math.max(a, b))
const fmt = (n) => Number(n || 0).toLocaleString('en-AU', { maximumFractionDigits: 2 })
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const dist = (p, v) => Math.hypot(p.x - v.x, p.z - v.z)
const random = () => Math.floor(Math.random() * 1e8)
const pick = (arr, selected) =>
  arr
    .map((a) => {
      const [id, name] = Array.isArray(a) ? a : [a, names(a)]
      return (
        '<option value="' +
        esc(id) +
        '" ' +
        (String(id) === String(selected) ? 'selected' : '') +
        '>' +
        esc(name) +
        '</option>'
      )
    })
    .join('')
const btn = (code, icon = '', label = '', cls = '', title = '') =>
  '<button type="button" class="' +
  cls +
  '" data-e="' +
  esc(code) +
  '" aria-label="' +
  esc(title || label || code) +
  '" title="' +
  esc(title || label || code) +
  '">' +
  (icon ? I(icon, 19) : '') +
  (label ? '<span>' + esc(label) + '</span>' : '') +
  '</button>'
const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem('tableveil.' + key)) || []
  } catch {
    return []
  }
}
const save = (key, v) => localStorage.setItem('tableveil.' + key, JSON.stringify(v))
const file = (n, data) => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  a.download = n.replace(/[^a-zA-Z0-9._ -]/g, '_')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
const historyFor = new Map(),
  memory = new Map()
let cache = null
function rememberFeature(id, entry) {
  const rows = historyFor.get(id) || []
  const all = [entry, ...rows.filter((v) => v.p.feature !== entry.p.feature)]
  let n = 0
  historyFor.set(
    id,
    all.filter((e, j) => {
      n += e.ops.length
      return j === 0 || (j < 16 && n <= 70000)
    }),
  )
  if (historyFor.size > 4) historyFor.delete(historyFor.keys().next().value)
}
function extent(r) {
  return (r.x1 - r.x0 + 1) * (r.z1 - r.z0 + 1)
}
function rect(points) {
  const x = points.map((v) => v.x),
    z = points.map((v) => v.z)
  return { x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z) }
}
function chart(profile) {
  if (!profile?.length) return ''
  const n = profile.length,
    a = profile.flatMap((p) => [p.y, p.level]).filter(Number.isFinite),
    lo = Math.min(...a),
    hi = Math.max(...a)
  function line(k) {
    return profile
      .map(
        (p, i) =>
          (i ? ' L' : 'M') +
          ((i * 225) / Math.max(n - 1, 1)).toFixed(2) +
          ' ' +
          (42 - (38 * ((p[k] ?? p.y) - lo)) / Math.max(0.5, hi - lo)).toFixed(2),
      )
      .join('')
  }
  return (
    '<div class="we-chart"><small>' +
    fmt(hi) +
    '<br>' +
    fmt(lo) +
    '</small><svg viewBox="0 0 225 46" preserveAspectRatio="none"><path d="' +
    line('y') +
    ' L225 46 H0 Z" stroke="#c6dc9c" stroke-width="1.3" fill="#acc88742"/><path d="' +
    line('level') +
    '" stroke="#7ef0ff" stroke-width="1.7" fill="none"/></svg></div>'
  )
}
function preset(tool, b) {
  const shape = areas.includes(tool)
    ? 'area'
    : paths.includes(tool)
      ? 'path'
      : tool === 'building'
        ? 'stamp'
        : 'brush'
  const large = b.W > 140
  return {
    tool,
    shape,
    feature: 'f' + uid(),
    width: Math.min(
      large ? 45 : Math.max(3, Math.floor(b.W / 4)),
      { road: 3, river: large ? 8 : 3, tunnel: 3, dungeon: 3, cave: 5, scatter: large ? 22 : 7 }[tool] ||
        (large ? 27 : 7),
    ),
    points: [],
    seed: random(),
    strength: ['ridge', 'valley'].includes(tool) ? 6 : 1,
    depth: ['river', 'lake'].includes(tool) ? 1.5 : 4,
    height: 2.5,
    roomSize: 7,
    falloff: 0.6,
    roughness: ['ridge', 'valley'].includes(tool) ? 0.35 : 0,
    bankWidth: 1.5,
    liquid: 'water',
    flow: 1,
    clarity: 0.65,
    lights: true,
    kerbs: true,
    bridge: true,
    grade: true,
    entrance: true,
    smoothPath: true,
    replace: !['scatter', 'erase'].includes(tool),
    target: 'surface',
    lower: -5,
    upper: 5,
    level: 0,
    season: 'autumn',
    plan: 'cottage',
    finish: 'furnished',
    district: 'village',
    rot: 0,
    mirror: false,
    spacing: 2,
    ...(tool === 'scatter' ? { ...copy(scatterPresets[0]), clearance: 1 } : {}),
    ...(tool === 'paint' ? { mat: 'grass' } : {}),
  }
}
function leanWorld(w) {
  if (w.atlas) return packAtlas(w)
  return w
}
export function openWorldEditor(api, initial) {
  const d = document.createElement('dialog')
  d.id = 'worldEditor'
  const uidWorld = api.world().id
  const recent = () => (api.host() ? historyFor.get(uidWorld) || [] : [])
  const latest = () => recent()[0]
  const b = boundsOf(api.world())
  const count = b.W * b.H
  let S = 1,
    C = { x: b.x0 + (b.W - 1) / 2, z: b.z0 + (b.H - 1) / 2 },
    areaW = 0,
    areaH = 0
  const $ = (s) => d.querySelector(s)
  const defs = api.list(),
    defsByID = Object.fromEntries(defs.map((def) => [def.id, def]))
  let ink,
    paintFrame,
    drawID = 0,
    pendingDraw,
    noticeTimer,
    job = 0,
    activeJob,
    settings = false,
    pointsHeld = new Map(),
    moving = null,
    tracking,
    review,
    pan = false,
    locks = false,
    closed = false,
    place = null,
    relief = null
  const viewKey = uidWorld + (api.world().zone ? '@' + api.world().zone.x + ',' + api.world().zone.z : '')
  let camera = memory.get(viewKey),
    p = preset('explore', b),
    group = groups[0]
  let brushes = read('mixes5'),
    stamps = read('plans5'),
    bookmarks = read('where5.' + uidWorld)
  let total = api.world().atlas?.size || api.world().zone?.size || b.W
  let travelKey = ''

  const icon = (a, i, t, cl = '') => btn(a, i, '', cl, t)
  const worldTitle = () => esc(api.world().name)
  const work = () => new Worker(new URL('./world-worker.js', import.meta.url), { type: 'module' })
  d.innerHTML = `
 <div class="we-paper"></div>
 <canvas id="worldMap" aria-label="Editable world overview"></canvas>
 <header class="we-top we-glass">${icon('back', 'chevron-left', 'Back to 3D')}<div><small>WORLD BUILDER</small><h2>${worldTitle()}</h2></div>
 ${icon('undo', 'undo-2', 'Undo')}${icon('redo', 'redo-2', 'Redo')}${icon('bookmarks', 'pin', 'Saved locations')}${btn('detail', 'box', 'Detail here', 'we-gold', 'Open 3D detail at the cursor')}</header>
 <div class="we-compass"><span>N</span><svg width="41" height="48" viewBox="0 0 44 51"><path fill="#de8b50" d="M22 1 35 44 22 35 9 44Z"/><path fill="#fff3cc" d="M22 1 22 35 9 44Z"/></svg></div>
 <div class="we-tools we-glass">${icon('in', 'plus', 'Zoom in')}${icon('fit', 'frame', 'Fit world')}${icon('out', 'minus', 'Zoom out')}${icon('hand', 'hand', 'Pan while drawing')}${icon('tilt', 'rotate-3d', 'Preview terrain in 3D')}${icon('locks', 'shield', 'Protected areas')}${icon('help', 'circle-help', 'World guide')}</div>
 <div class="we-ruler"><span></span><b></b></div>
 <span class="we-pos"></span><div class="we-note" role="status" hidden></div>
 <nav class="we-nav we-glass"></nav>
 <section id="worldTray" class="we-glass"></section>
 <aside id="worldProps" class="we-glass" hidden></aside>
 <input id="worldFile" type="file" hidden>
 `
  document.body.append(d)
  d.showModal()
  const canvas = $('canvas'),
    ctx = canvas.getContext('2d')
  const mapWorker = work()
  const atlasAtOpen = api.world().atlas
  if (atlasAtOpen && cache?.id === uidWorld && cache.regions === atlasAtOpen.regions) ink = cache.ink
  const note = (s, time = 3200) => {
    clearTimeout(noticeTimer)
    $('.we-note').hidden = !s
    $('.we-note').textContent = s
    if (time)
      noticeTimer = setTimeout(() => {
        if (!closed) $('.we-note').hidden = true
      }, time)
  }
  const keyHere = () => place || snap(C)
  const offset = () => ({ x: areaW / 2 - C.x * S, z: centreY() - C.z * S })
  const centreY = () => areaH * 0.5 + (areaH <= 500 ? -14 : areaW < 720 ? -51 : -25)
  const at = (v) => ({ x: S * v.x + offset().x, z: S * v.z + offset().z })
  const from = (v) => ({ x: (v.x - offset().x) / S, z: (v.z - offset().z) / S })
  const dot = (e) => {
    const q = canvas.getBoundingClientRect()
    return { x: e.clientX - q.left, z: e.clientY - q.top }
  }
  function snap(v) {
    return { x: clamp(Math.round(v.x), b.x0, b.x0 + b.W - 1), z: clamp(Math.round(v.z), b.z0, b.z0 + b.H - 1) }
  }
  function zoom(f, anchor = { x: areaW / 2, z: centreY() }) {
    const before = from(anchor)
    S = clamp(S * f, minScale() * 0.66, 100)
    const after = from(anchor)
    C.x += before.x - after.x
    C.z += before.z - after.z
    paint()
  }
  function minScale() {
    return Math.max(
      0.03,
      Math.min((areaW - (areaW < 720 ? 32 : 210)) / b.W, Math.max(85, areaH - (areaH <= 500 ? 160 : 283)) / b.H),
    )
  }
  function fit() {
    S = Math.min(minScale(), 58)
    C = { x: b.x0 + (b.W - 1) / 2, z: b.z0 + (b.H - 1) / 2 }
    paint()
  }
  function size() {
    const q = canvas.getBoundingClientRect(),
      ratio = Math.min(2, devicePixelRatio || 1),
      first = !areaW
    areaW = q.width
    areaH = q.height
    canvas.width = areaW * ratio
    canvas.height = areaH * ratio
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    if (first) {
      if (camera) {
        S = camera.S
        C = { ...camera.C }
        place = camera.place
      } else if (api.world().zone) {
        const { x, z } = api.world().zone
        C = { x, z }
        S = Math.max(minScale(), Math.min(areaW - 42, Math.max(100, areaH - 285)) / 96)
      } else fit()
    }
    paint()
  }
  function paint() {
    if (!paintFrame && !closed) paintFrame = requestAnimationFrame(render)
  }
  function mark(x, z, r, col, line = '#143430', th = 1.5) {
    ctx.beginPath()
    ctx.arc(x, z, r, 0, Math.PI * 2)
    ctx.fillStyle = col
    ctx.fill()
    ctx.lineWidth = th
    ctx.strokeStyle = line
    ctx.stroke()
  }
  function outline(bounds, col, dash = false) {
    const a = at({ x: bounds.x0 - 0.5, z: bounds.z0 - 0.5 })
    ctx.save()
    ctx.strokeStyle = col
    ctx.lineWidth = 1.6
    ctx.setLineDash(dash ? [5, 5] : [])
    ctx.strokeRect(a.x, a.z, (bounds.x1 - bounds.x0 + 1) * S, (bounds.z1 - bounds.z0 + 1) * S)
    ctx.restore()
  }
  function render() {
    paintFrame = 0
    const origin = offset()
    ctx.clearRect(0, 0, areaW, areaH)
    if (ink) {
      ctx.save()
      ctx.shadowBlur = 22
      ctx.shadowColor = '#071c22aa'
      ctx.fillStyle = '#264944'
      ctx.fillRect(origin.x + (b.x0 - 0.5) * S, origin.z + (b.z0 - 0.5) * S, b.W * S, b.H * S)
      ctx.restore()
      drawInk(ctx, ink, origin, S, areaW, areaH, locks || group[0] === 'guard')
      outline({ ...b, x1: b.x0 + b.W - 1, z1: b.z0 + b.H - 1 }, '#f4d49f9c')
    }
    const w = api.world(),
      a = w.atlas || w.zone
    if (a && S < 4) outline({ x0: a.x - 48, z0: a.z - 48, x1: a.x + 47, z1: a.z + 47 }, '#fff4c99c', true)
    if (review?.ops?.length && review.job === job) {
      ctx.save()
      ctx.globalAlpha = 0.85
      for (const op of review.ops) {
        const q = op.next || op.old
        const x = origin.x + (q.x - 0.5) * S,
          z = origin.z + (q.z - 0.5) * S
        if (x < -S || z < -S || x > areaW || z > areaH) continue
        ctx.fillStyle = !op.next
          ? '#973d32'
          : op.bucket === 'items'
            ? q.role === 'monster'
              ? '#f38457'
              : q.building
                ? '#673d28'
                : '#135d45'
            : q.building
              ? '#c1794e'
              : tintFor(q)
        ctx.fillRect(x, z, Math.max(1, S), Math.max(1, S))
        if (S > 3) {
          ctx.fillStyle = '#fff9be'
          ctx.fillRect(x, z, Math.max(0.7, S * 0.085), S)
        }
      }
      ctx.restore()
    }
    const ps = p.points,
      inkColor = tones[p.tool] || '#ffdd89'
    if (ps.length) {
      const pts = ps.map(at),
        isArea = p.shape === 'area'
      ctx.save()
      ctx.lineCap = ctx.lineJoin = 'round'
      ctx.beginPath()
      if (isArea && pts.length === 2) ctx.rect(pts[0].x, pts[0].z, pts[1].x - pts[0].x, pts[1].z - pts[0].z)
      else {
        pts.forEach((a, j) => (j ? ctx.lineTo(a.x, a.z) : ctx.moveTo(a.x, a.z)))
        if (pts.length === 1 && p.tool !== 'building') ctx.lineTo(pts[0].x + 0.01, pts[0].z)
        if (isArea) ctx.closePath()
      }
      if (p.tool === 'building') {
        const design = plans.find((q) => q.id === p.plan) || p.plan
        const ww = (p.rot % 180 ? design.depth : design.width) || 5,
          hh = (p.rot % 180 ? design.width : design.depth) || 5
        ctx.rect(pts[0].x - (ww * S) / 2, pts[0].z - (hh * S) / 2, ww * S, hh * S)
      }
      if (isArea || p.tool === 'building') {
        ctx.fillStyle = inkColor + '39'
        ctx.fill()
      } else if (p.tool !== 'section') {
        ctx.lineWidth = Math.min(5000, Math.max(4, S * p.width))
        ctx.strokeStyle = inkColor + '69'
        ctx.stroke()
      }
      ctx.lineWidth = 4
      ctx.strokeStyle = '#1838329f'
      ctx.stroke()
      ctx.lineWidth = 2
      ctx.strokeStyle = inkColor
      ctx.setLineDash(isArea ? [6, 4] : [])
      ctx.stroke()
      ctx.restore()
      for (let j = 0; j < pts.length; j++)
        if (p.shape !== 'brush' || j === 0 || j === pts.length - 1)
          mark(pts[j].x, pts[j].z, j ? 5 : 7, j ? inkColor : '#fef6dc')
    }
    if (p.tool === 'explore' || !ps.length) {
      const v = at(keyHere())
      mark(v.x, v.z, 11, '#172e2a55', '#fff7d6', 2)
      mark(v.x, v.z, 4, '#ffce78')
    }
    ctx.save()
    ctx.font = 'bold 12px DM'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let tags = []
    for (const r of [...bookmarks, ...w.items.filter((i) => i.role === 'pc')]) {
      const v = at(r),
        text = (r.name || 'Hero').slice(0, 22),
        width = ctx.measureText(text).width + 16
      if (v.x < 0 || v.z < 0 || v.x > areaW || v.z > areaH) continue
      if (tags.some((t) => Math.abs(v.x - t.x) < width && Math.abs(v.z - t.z) < 42)) continue
      tags.push(v)
      ctx.fillStyle = '#102e29ea'
      ctx.beginPath()
      ctx.roundRect(v.x - width / 2, v.z - 37, width, 23, 7)
      ctx.fill()
      ctx.fillStyle = '#fff4da'
      ctx.fillText(text, v.x, v.z - 25)
      mark(v.x, v.z, 4, r.role ? '#8fffd3' : '#ffce78')
    }
    ctx.restore()
    const stride = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((i) => i * S >= 38) || 1000
    $('.we-ruler span').style.width = stride * S + 'px'
    $('.we-ruler b').textContent = fmt(stride) + ' grids'
    const f = ps.at(-1) || keyHere(),
      i = (f.z - b.z0) * b.W + f.x - b.x0
    $('.we-pos').textContent =
      fmt(f.x) + ' , ' + fmt(f.z) + (ink?.h[i] > -99999 ? '  ·  ' + fmt(ink.h[i]) + ' high' : '')
  }
  function background() {
    const w = api.world()
    if (!ink) note('Drawing ' + fmt(count) + ' squares…', 0)
    const lite = Object.fromEntries(defs.filter((a) => a.kind === 'wall').map((a) => [a.id, { kind: 'wall' }]))
    mapWorker.postMessage({ id: ++drawID, kind: 'draw', w: leanWorld(w), b, defs: lite })
  }
  mapWorker.onmessage = ({ data }) => {
    if (data.id !== drawID || closed) return
    if (data.error) return note(data.error)
    if (!ink) note('')
    ink = makeInk(data.ink)
    const w = api.world()
    if (w.atlas) cache = { id: uidWorld, regions: w.atlas.regions, ink }
    paint()
  }
  mapWorker.onerror = (e) => note('Could not prepare the overview. ' + (e.message || 'Check offline files.'), 0)
  function refreshInk(ops) {
    if (!ops?.length || !ink || !api.world().atlas) return background()
    const w = api.world(),
      rows = new Set()
    for (const op of ops)
      for (const o of [op.next, op.old]) if (o && o.z != null) rows.add(Math.floor((o.z - b.z0) / 32))
    if (rows.size > 5) return background()
    if (rows.size) cache = null
    for (const row of rows) {
      const start = b.z0 + row * 32,
        H = Math.min(32, b.H - row * 32)
      if (H > 0)
        mapWorker.postMessage({ kind: 'strip', id: drawID, w: leanWorld(w), b: { ...b, z0: start, H }, defs: {} })
    }
  }
  const oldHandler = mapWorker.onmessage
  mapWorker.onmessage = (e) => {
    const a = e.data
    if (a.kind !== 'strip') return oldHandler(e)
    if (closed || !ink || a.id !== drawID || a.error) return
    const i = (a.ink.b.z0 - b.z0) * b.W
    for (const k of ['types', 'flags', 'h']) ink[k].set(a.ink[k], i)
    ink.canvas.getContext('2d').putImageData(new ImageData(a.ink.rgba, b.W, a.ink.b.H), 0, a.ink.b.z0 - b.z0)
    paint()
  }
  function tools() {
    const offset = $('.we-nav').scrollLeft,
      top = $('.we-nav').scrollTop
    $('.we-nav').innerHTML = groups
      .map(([id, name, i]) => btn('group:' + id, i === 'sign' ? 'merge' : i, name, id === group[0] ? 'we-on' : ''))
      .join('')
    $('.we-nav').scrollLeft = offset
    $('.we-nav').scrollTop = top
    $('.we-nav .we-on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
    $('[data-e=hand]').classList.toggle('we-on', pan)
    $('[data-e=locks]').classList.toggle('we-on', locks)
    history()
    canvas.style.cursor = pan ? 'grab' : p.tool === 'explore' ? 'pointer' : 'crosshair'
  }
  function history() {
    $('[data-e=undo]').disabled = !p.points.length && !api.canUndo()
    $('[data-e=redo]').disabled = !api.canRedo() || !!p.points.length
  }
  function tray() {
    const old = $('.we-variants')?.scrollLeft || 0
    const t = p.tool,
      picks = p.points.length
    const dsc =
      t === 'explore'
        ? 'Tap a location, then open Detail here'
        : t === 'capture'
          ? 'Enclose an area to save it as a plan'
          : t === 'section'
            ? 'Draw a line to inspect the terrain height'
            : t === 'building'
              ? 'Tap the centre of the new building'
              : p.shape === 'area'
                ? 'Mark two corners or outline an area'
                : p.shape === 'path'
                  ? 'Tap a route or drag a path'
                  : 'Drag to paint or tap once'
    let params = btn(
      'settings',
      'settings-2',
      t === 'building'
        ? plans.find((v) => v.id === p.plan)?.name || p.plan?.name || 'Plan'
        : t === 'town'
          ? names(p.district)
          : t === 'scatter'
            ? p.name || 'Mix'
            : 'Settings',
      'we-light',
    )
    const toolsRow = group[3].map((k) => btn('tool:' + k, '', names(k), k === t ? 'we-on' : '')).join('')
    const preview = review?.job === job ? review : null
    const sketch = picks > 0 && t !== 'explore'
    const short = preview?.stats
    const msg =
      preview?.error ||
      (!picks
        ? dsc
        : activeJob
          ? 'Preparing preview…'
          : preview?.ops?.length
            ? fmt(preview.ops.length) +
              ' changes' +
              (short?.placed ? ' · ' + fmt(short.placed) + ' placed' : '') +
              (short?.skipped ? ' · ' + fmt(short.skipped) + ' skipped' : '') +
              (short?.crossings ? ' · ' + fmt(short.crossings) + ' crossings' : '')
            : short?.message || dsc)
    let variant = '<div class="we-variants">' + toolsRow + '</div>'
    let more = ''
    if (!neutral.includes(t)) {
      if (['building', 'town'].includes(t))
        more = params + icon('turn', 'rotate-cw', 'Rotate a quarter turn') + icon('reroll', 'refresh-cw', 'Reroll')
      else
        more =
          btn(
            'shape',
            p.shape === 'area' ? 'square-dashed' : p.shape === 'path' ? 'merge' : 'paintbrush',
            names(p.shape),
            'we-shape',
          ) +
          '<label class="we-width"><span>' +
          p.width +
          ' grid' +
          (p.width === 1 ? '' : 's') +
          '</span><input aria-label="Brush width" type="range" data-k="width" min="1" max="' +
          Math.min(180, Math.max(b.W, 16)) +
          '" value="' +
          p.width +
          '"></label>' +
          params
    } else if (t === 'explore') {
      more =
        '<span class="we-dim">' +
        I('grid-2x2', 16) +
        ' ' +
        fmt(total) +
        ' × ' +
        fmt(api.world().zone?.size || b.H) +
        '</span>' +
        btn('go', 'focus', 'Go to') +
        icon('bookmark', 'pin', 'Save location')
      if (latest()) more += btn('revise', 'history', 'Edit last')
    } else
      more =
        btn('clear', 'x', 'Clear') +
        (t === 'capture'
          ? btn('savePlan', 'save', 'Save plan', 'we-gold') + (api.host() ? btn('backup', 'download', 'Backup') : '')
          : btn('settings', 'ruler', 'Inspect'))
    $('#worldTray').innerHTML =
      variant +
      '<div class="we-values">' +
      more +
      '</div>' +
      (t === 'section' && preview?.profile ? chart(preview.profile) : '') +
      '<div class="we-commit"><span class="we-hint" role="status">' +
      esc(msg) +
      '</span>' +
      (sketch && !neutral.includes(t)
        ? icon('clear', 'x', 'Cancel drawing') +
          (t === 'scatter' || t === 'dungeon' || t === 'cave' || t === 'ridge'
            ? icon('reroll', 'refresh-cw', 'Reroll')
            : '') +
          btn('apply', 'check', api.live() ? 'Apply' : 'Stage', 'we-gold')
        : '') +
      '</div>'
    if ($('[data-e=apply]')) $('[data-e=apply]').disabled = !preview?.ops?.length || !!activeJob
    $('.we-variants').scrollLeft = old
    $('.we-variants .we-on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
    tools()
  }
  function info(text) {
    return '<p>' + esc(text) + '</p>'
  }
  function select(k, name, values) {
    return '<label>' + esc(name) + '<select data-k="' + k + '">' + pick(values, p[k]) + '</select></label>'
  }
  function num(k, name, min = -1000, max = 1000, step = 0.125) {
    return (
      '<label>' +
      esc(name) +
      '<input type="number" data-k="' +
      k +
      '" inputmode="decimal" step="' +
      step +
      '" min="' +
      min +
      '" max="' +
      max +
      '" placeholder="Auto" value="' +
      esc(p[k]) +
      '"></label>'
    )
  }
  function toggle(k, name) {
    return (
      '<label class="we-toggle"><input type="checkbox" data-k="' +
      k +
      '" ' +
      (p[k] ? 'checked' : '') +
      '>' +
      esc(name) +
      '</label>'
    )
  }
  function row(...parts) {
    return '<div class="we-cols">' + parts.join('') + '</div>'
  }
  function sub(s) {
    return '<h4>' + esc(s) + '</h4>'
  }
  const optionKinds = new Set(['prop', 'hero', 'monster', 'effect', 'light', 'roof', 'wall'])
  const optionsOf = (filter) => defs.filter(filter).map((i) => [i.id, i.name])
  const available = optionsOf((i) => optionKinds.has(i.kind) && i.kind !== 'hero')
  function drawer(type, keep = false) {
    settings = type
    const panel = $('#worldProps'),
      old = keep ? panel.scrollTop : 0
    panel.hidden = !type
    if (!type) return
    const t = p.tool,
      current = keyHere()
    let header = names(t),
      body = ''
    if (type === 'help') {
      header = 'World builder'
      body =
        info(
          'Tap the map to choose a location. Open Detail here to work in 3D. Pinch or scroll to zoom. Drag to pan in Travel, or switch on the hand when a brush is active.',
        ) +
        info(
          'Swipe the tool strip for more groups. Use the 3D button on the right to inspect relief and compare a preview with the original terrain.',
        ) +
        sub('Sketch and refine') +
        info(
          'Brush follows a stroke. Path joins taps with a smooth route. Drag any handle to bend the line, or tap a segment to add a point. Area fills two opposite corners or a closed outline.',
        ) +
        info(
          'Apply commits one preview. Undo removes the last point before it reverses a published change. Edit last reopens a published feature while its affected squares and pieces remain unchanged. Use Locations to find other recent features.',
        ) +
        sub('Inspect terrain') +
        info(
          'Use Cross-section to measure a route. The shield outlines protected squares in gold. Only touched regions are edited. Large previews can take longer on phones.',
        ) +
        '<a target="_blank" rel="noopener" href="./learn/#world">Open the walkthrough ' +
        I('arrow-up-right', 17) +
        '</a>'
    } else if (type === 'bookmarks' || type === 'go') {
      header = 'Locations'
      const lim = api.world().zone?.size || api.world().atlas?.size
      p.gotoX = current.x
      p.gotoZ = current.z
      const list = [...bookmarks, ...api.world().items.filter((i) => i.role === 'pc')]
      body =
        info(
          lim
            ? 'Coordinates from ' + -lim / 2 + ' to ' + (lim / 2 - 1) + ' on each axis.'
            : 'Choose a square or save your current view.',
        ) +
        row(
          num('gotoX', 'East / west', lim ? -lim / 2 : b.x0, lim ? lim / 2 - 1 : b.x0 + b.W - 1, 1),
          num('gotoZ', 'South / north', lim ? -lim / 2 : b.z0, lim ? lim / 2 - 1 : b.z0 + b.H - 1, 1),
        ) +
        row(btn('find', 'focus', 'Locate', 'we-gold'), btn('bookmark', 'pin', 'Save location')) +
        sub('Saved views and heroes') +
        list
          .map(
            (a, j) =>
              '<div class="we-book">' +
              btn('loc:' + j, a.role ? 'user-round' : 'pin', a.name + ' · ' + a.x + ', ' + a.z) +
              (a.role ? '' : icon('drop:' + j, 'trash-2', 'Remove location')) +
              '</div>',
          )
          .join('')
      if (recent().length)
        body +=
          sub('Edit recent features') +
          info('Available on this host until the page reloads. Changed records are protected.') +
          recent()
            .map(
              ({ p, ops }, n) =>
                '<div class="we-book">' +
                btn('feature:' + n, 'history', names(p.tool) + ' · ' + fmt(ops.length) + ' changes') +
                '</div>',
            )
            .join('')
    } else if (type === 'savePlan') {
      header = 'Save a plan'
      body =
        info(
          'Save public blocks, structures and furnishings on this device. Custom designs travel separately. Back up a region as a private world to retain local designs and characters.',
        ) +
        '<label>Name<input id="newPlan" placeholder="Mill yard" maxlength="50"></label>' +
        row(btn('commitPlan', 'check', 'Save plan', 'we-gold'))
    } else if (type === 'bookmark') {
      header = 'Save location'
      body =
        info('Save the selected coordinates and zoom on this device.') +
        '<label>Name<input id="newSpot" maxlength="45" placeholder="North crossing"></label>' +
        row(btn('commitSpot', 'check', 'Save', 'we-gold'))
    } else if (t === 'section') {
      header = 'Cross-section'
      body =
        info('Height along the line from the first point to the last. Numbers use grid units.') +
        chart(review?.profile) +
        profileRows()
    } else {
      const cuts = ['tunnel', 'cave', 'dungeon'].includes(t),
        water = ['river', 'lake'].includes(t)
      if (t === 'building') {
        body =
          select('plan', 'Enterable building', [
            ...plans.map((a) => [a.id, a.name + ' · ' + a.width + ' × ' + a.depth]),
            ...stamps.map((a, n) => ['saved-' + n, a.name + ' · Saved']),
          ]) +
          row(
            select('rot', 'Rotation', [
              [0, '0°'],
              [90, '90°'],
              [180, '180°'],
              [270, '270°'],
            ]),
            toggle('mirror', 'Mirror plan'),
          ) +
          select('finish', 'Interior', ['furnished', 'shell', 'damaged']) +
          row(btn('capture', 'square-dashed', 'Capture'), btn('importPlan', 'upload', 'Import')) +
          (stamps.length
            ? sub('Saved plans') +
              stamps
                .map(
                  (a, n) =>
                    '<div class="we-book">' +
                    btn('exportPlan:' + n, 'download', a.name) +
                    icon('deletePlan:' + n, 'trash-2', 'Remove plan') +
                    '</div>',
                )
                .join('')
            : '')
      } else if (t === 'town') {
        body =
          select('district', 'District', ['village', 'town', 'city', 'fortress']) +
          row(num('spacing', 'Plot gap', 1, 8, 1), select('finish', 'Interiors', ['furnished', 'shell', 'damaged'])) +
          info(
            'Outline a district. Streets and doorways use the space between lots. Reroll the layout before applying.',
          )
      } else if (t === 'scatter') {
        const presets = [...scatterPresets, ...brushes]
        body =
          select(
            'id',
            'Brush preset',
            presets.map((a) => [a.id, a.name]),
          ) +
          row(num('density', 'Coverage · 0–1', 0, 1, 0.05), num('clusters', 'Clustering · 0–1', 0, 1, 0.05)) +
          row(num('spacing', 'Spacing', 0, 12, 0.25), num('clearance', 'Path margin', 0, 14, 0.5)) +
          select('filter', 'Ground filter', ['any', 'grass', 'rock', 'shore', 'water', 'forest']) +
          sub('Weighted mix') +
          p.mix
            .map(
              (m, n) =>
                '<div class="we-mix"><span>' +
                esc(defsByID[m.id]?.name || m.id) +
                '</span><input aria-label="Weight for ' +
                esc(m.id) +
                '" type="number" data-weight="' +
                n +
                '" min="1" max="999" value="' +
                m.weight +
                '">' +
                icon('leaveMix:' + n, 'x', 'Remove design') +
                '</div>',
            )
            .join('') +
          '<label>Find a design<input id="weSearch" placeholder="Oak, fern, light, creature…" type="search"></label><div class="we-add"><select id="weAsset" aria-label="Add a design">' +
          pick(available.slice(0, 90)) +
          '</select>' +
          icon('addMix', 'plus', 'Add to mix', 'we-gold') +
          '</div>' +
          row(num('minScale', 'Minimum size', 0.125, 8), num('maxScale', 'Maximum size', 0.125, 8)) +
          toggle('vary', 'Vary size and turn') +
          row(num('minHeight', 'Lowest ground'), num('maxHeight', 'Highest ground')) +
          num('maxSlope', 'Maximum slope', 0, 120) +
          sub('Save and share') +
          '<label>Preset name<input id="weMixName" value="' +
          esc(p.name) +
          '" maxlength="40"></label>' +
          row(
            btn('saveMix', 'save', 'Save mix'),
            btn('exportMix', 'download', 'Export'),
            btn('importMix', 'upload', 'Import'),
          )
      } else if (t === 'erase') {
        body =
          info('Remove generated scenery in this area. Protected objects and buildings stay in place.') +
          (latest() ? toggle('recentOnly', 'Only the last applied feature') : '')
      } else if (t === 'season') body = select('season', 'Palette', ['spring', 'summer', 'autumn', 'winter'])
      else if (t === 'road') {
        body =
          row(toggle('kerbs', 'Kerbs'), toggle('lights', 'Street lights')) +
          toggle('bridge', 'Bridge water crossings') +
          toggle('grade', 'Grade the road surface')
      } else if (cuts) {
        body =
          row(num('depth', 'Depth', 0.5, 160), num('height', 'Headroom', 0.5, 160)) +
          row(num('y', 'Floor at start'), num('endY', 'Floor at end')) +
          (t === 'dungeon'
            ? row(num('roomSize', 'Room size', 3, 96, 1), num('roomSpacing', 'Room spacing', 2, 160, 1))
            : '') +
          toggle('entrance', 'Ramp to a surface at each end') +
          toggle('lights', 'Add light sources')
      } else if (water) {
        body =
          select(
            'liquid',
            'Liquid',
            optionsOf((a) => a.liquid && a.kind === 'terrain'),
          ) +
          row(num('depth', 'Depth', 0.125, 200), num('bankWidth', 'Bank width', 0, 12, 0.25)) +
          row(
            num('y', 'Surface height'),
            t === 'river' ? num('endY', 'End height') : num('flow', 'Ripple speed', 0, 5, 0.1),
          ) +
          row(
            t === 'river' ? num('flow', 'Flow speed', 0, 5, 0.1) : '',
            num('clarity', 'Sight clarity', 0.05, 1, 0.05),
          ) +
          info('Leave heights empty to follow the terrain. Clarity controls character sight in this liquid.')
      } else if (t === 'flatten') body = num('y', 'Target height')
      else if (!['protect', 'unprotect', 'paint'].includes(t))
        body = num('strength', t === 'terrace' ? 'Terrace height' : 'Strength', 0.125, 240)
      if (!['scatter', 'town', 'building', 'erase', 'protect', 'unprotect', 'season'].includes(t)) {
        body +=
          select('mat', 'Surface', [
            ['', 'Keep natural finish'],
            ...optionsOf((a) => a.kind === 'terrain' && !a.liquid),
          ]) + row(num('falloff', 'Soft edge · 0–1', 0, 1, 0.05), num('roughness', 'Roughness · 0–1', 0, 1, 0.05))
      }
      if (!['town', 'building'].includes(t))
        body += num('width', 'Width in squares', 1, Math.min(180, Math.max(b.W, 16)), 1)
      if (p.shape === 'path') body += toggle('smoothPath', 'Smooth bends')
      if (!['town', 'building'].includes(t)) {
        body +=
          sub('Affected layers') +
          select('target', 'Selection', [
            ['surface', 'Surface'],
            ['level', 'This level'],
            ['between', 'Between heights'],
            ['all', 'All levels'],
          ])
        if (p.target === 'level') body += num('level', 'Level')
        if (p.target === 'between') body += row(num('lower', 'Lower'), num('upper', 'Upper'))
      }
      if (!['protect', 'unprotect', 'erase'].includes(t)) {
        body +=
          toggle('replace', 'Clear generated scenery') +
          row(num('seed', 'Random seed', 0, 2147483647, 1), btn('reroll', 'refresh-cw', 'Reroll'))
      }
      if (review?.profile?.length)
        body +=
          sub('Height profile') +
          chart(review.profile) +
          info('Green shows the terrain. Blue shows the proposed height along the path.')
      if (review?.stats?.message) body += info(review.stats.message)
      if (t === 'river') {
        body += info(
          'Automatic flow follows falling ground and cuts through rises. Set an end height above the source for an uphill channel.',
        )
        if (review?.profile?.at(-1)?.level > review?.profile?.[0]?.level)
          body += info('This channel flows uphill. Clear the end height to follow the terrain.')
      }
    }
    panel.innerHTML =
      '<div class="we-title"><h3>' +
      esc(header) +
      '</h3>' +
      icon('dismiss', 'x', 'Close settings') +
      '</div><section>' +
      body +
      '</section>' +
      btn('dismiss', 'check', 'Done', 'we-done')
    if (typeof p.plan === 'object' && $('[data-k=plan]'))
      $('[data-k=plan]').value = 'saved-' + stamps.findIndex((v) => v.id === p.plan.id)
    panel.scrollTop = old
  }
  function profileRows() {
    const profile = review?.profile || []
    return profile
      .filter((a, i) => i % Math.max(1, Math.ceil(profile.length / 30)) === 0 || i === profile.length - 1)
      .map((v) => '<div class="we-book">' + v.x + ', ' + v.z + '<b>' + fmt(v.y) + ' grids</b></div>')
      .join('')
  }
  let prior = null
  function cancelPreview() {
    job++
    activeJob?.terminate()
    activeJob = review = null
  }
  function drawReset(keep = true) {
    cancelPreview()
    p.points = []
    p.feature = 'f' + uid()
    prior = null
    if (!keep) place = null
    drawer(false)
    tray()
    paint()
  }
  function intersect(B) {
    const x0 = Math.max(b.x0, B.x0),
      z0 = Math.max(b.z0, B.z0),
      x1 = Math.min(b.x0 + b.W - 1, B.x1),
      z1 = Math.min(b.z0 + b.H - 1, B.z1)
    return { x0, z0, x1, z1 }
  }
  function updatePreview() {
    cancelPreview()
    paint()
    if (
      !p.points.length ||
      p.tool === 'explore' ||
      p.tool === 'capture' ||
      (p.shape === 'area' && p.points.length < 2)
    ) {
      tray()
      return
    }
    if (p.tool === 'section' && p.points.length < 2) {
      tray()
      return
    }
    const area = intersect(landscapeBounds(p))
    if (extent(area) > 125000 && ['building', 'town'].includes(p.tool)) {
      note('Select a smaller district to fit its rooms and furniture.')
      tray()
      return
    }
    const w = api.world(),
      id = job
    const base = prior ? atlasPatch(w, inverse(prior.ops)) : w
    if (!base) {
      prior = null
      drawReset()
      return note('This area changed. Make a new selection.')
    }
    if (p.recentOnly) p.eraseFeature = latest()?.p.feature
    else delete p.eraseFeature
    activeJob = work()
    activeJob.onmessage = ({ data }) => {
      if (data.id !== job || closed) return
      activeJob.terminate()
      activeJob = null
      review = { ...data, job: id }
      if (data.error) {
        note(data.error)
      } else if (prior) {
        const entries = new Map()
        for (const a of inverse(prior.ops)) entries.set(a.bucket + '/' + a.id, a)
        for (const a of data.ops) {
          const key = a.bucket + '/' + a.id
          const earlier = entries.get(key)
          entries.set(key, earlier ? { ...a, old: earlier.old } : a)
        }
        review.ops = Array.from(entries.values()).filter((a) => JSON.stringify(a.old) !== JSON.stringify(a.next))
        review.originOps = data.ops
        if (review.ops.length > 65536) {
          review.error = 'Split this change into smaller areas.'
          review.ops = []
        }
      }
      tray()
      paint()
    }
    activeJob.onerror = (e) => {
      cancelPreview()
      tray()
      note('Preview unavailable. ' + (e.message || 'Check offline files.'))
    }
    activeJob.postMessage({ kind: 'preview', id, w: leanWorld(base), b: area, p, defs: defsByID })
    tray()
  }
  function choose(t, preserve = false) {
    const old = p
    cancelPreview()
    prior = null
    pan = false
    group = groups.find((g) => g[3].includes(t)) || groups[0]
    p = preset(t, b)
    if (preserve) p.points = old.points
    if (!p.points.length && t === 'building') drawer('settings')
    else drawer(false)
    tray()
    paint()
  }
  function go(v) {
    const pt = { x: Math.round(v.x), z: Math.round(v.z) }
    if (api.world().zone && (Math.abs(pt.x - api.world().zone.x) > 44 || Math.abs(pt.z - api.world().zone.z) > 44)) {
      if (!api.travel(pt)) return note('Apply or discard your draft before travelling.')
      return close()
    }
    C = place = snap(pt)
    C = { ...C }
    S = clamp(v.S || Math.max(S, 12), minScale() * 0.66, 95)
    choose('explore')
    paint()
  }
  function areaWorld() {
    if (p.points.length < 2) throw Error('Select two opposite corners first.')
    const r = rect(p.points)
    if (extent(r) > 32768) throw Error('Choose an area of up to 32,768 squares for regional export.')
    const w = api.world(),
      part = w.atlas ? atlasRect(w, r.x0 - 1, r.z0 - 1, r.x1 + 1, r.z1 + 1) : w
    const inBox = (o) => o.x >= r.x0 - 0.5 && o.x <= r.x1 + 0.5 && o.z >= r.z0 - 0.5 && o.z <= r.z1 + 0.5
    const section = {
      ...part,
      id: uid(),
      rev: 1,
      name: w.name + ' · Region',
      cells: part.cells.filter(inBox),
      items: part.items.filter(inBox),
    }
    delete section.atlas
    delete section.zone
    return copy(section)
  }
  function keepMix(m) {
    if (
      !Array.isArray(m.mix) ||
      !m.mix.length ||
      m.mix.length > 200 ||
      m.mix.some((i) => !i || !optionKinds.has(defsByID[i.id]?.kind) || !Number.isFinite(i.weight) || i.weight <= 0)
    )
      throw Error('Choose at least one available design with a positive weight. Import missing designs first.')
    const out = {
      id: 'mix-' + uid(),
      name: String(m.name || 'Custom brush').slice(0, 40),
      mix: m.mix.map((a) => ({ id: a.id, weight: Math.min(999, a.weight) })),
    }
    for (const k of [
      'density',
      'spacing',
      'minScale',
      'maxScale',
      'clusters',
      'clearance',
      'minHeight',
      'maxHeight',
      'maxSlope',
      'seed',
    ])
      if (Number.isFinite(m[k])) out[k] = m[k]
    if (['any', 'grass', 'rock', 'shore', 'water', 'forest'].includes(m.filter)) out.filter = m.filter
    out.vary = !!m.vary
    return out
  }
  function openFile(plan) {
    const input = $('#worldFile')
    input.value = ''
    input.accept = plan ? '.tvplan,.json' : '.tvbrush,.json'
    input.onchange = async () => {
      try {
        const f = input.files[0]
        if (!f) return
        if (f.size > 6000000) throw Error('File exceeds the 6 MB preset limit.')
        const text = await f.text()
        if (closed) return
        if (plan) {
          const a = decodePlan(text)
          stamps = [a, ...stamps.filter((v) => v.id !== a.id)]
          save('plans5', stamps)
          p.plan = a
        } else {
          const env = JSON.parse(text)
          if (env.format !== 'TableVeil.Brush' || env.version !== 1) throw Error('Choose a TableVeil brush preset.')
          const a = keepMix(env.brush)
          if (/^mix-[-a-zA-Z0-9.]{1,80}$/.test(env.id)) a.id = env.id
          if (brushes.some((b) => b.id === a.id) && !confirm('Update the brush saved under this ID?')) return
          brushes = [a, ...brushes.filter((m) => m.id !== a.id)]
          save('mixes5', brushes)
          Object.assign(p, copy(a))
        }
        drawer('settings')
        updatePreview()
        note('Imported on this device.')
      } catch (e) {
        note(e.message)
      }
    }
    input.click()
  }
  function action(code) {
    const [a, id] = code.split(':')
    const w = api.world()
    if (a === 'group' && id === group[0]) return
    if (a === 'tool' && id === p.tool) return
    if (a === 'group') return choose(groups.find((g) => g[0] === id)[3][0])
    if (a === 'tool') return choose(id)
    if (a === 'tilt') {
      if (!ink) return note('Wait for the terrain to finish drawing.')
      const where = p.points.length ? p.points[Math.floor(p.points.length / 2)] : keyHere()
      const params = [
        ink,
        review?.ops || [],
        where,
        Math.min(Math.max(b.W, b.H), Math.max(9, Math.min(areaW, areaH) / S)),
        api.world().name,
      ]
      import('./relief.js')
        .then((m) => {
          if (!closed && api.ready()) relief = m.openRelief(...params)
        })
        .catch((e) => note(e.message))
      return
    }
    if (a === 'hand' || a === 'locks') {
      if (a === 'hand') pan = !pan
      else locks = !locks
      tools()
      paint()
      return
    }
    if (a === 'dismiss') return drawer(false)
    if (['settings', 'help', 'bookmarks', 'go', 'bookmark', 'savePlan'].includes(a)) return drawer(a)
    if (a === 'commitSpot') {
      const name = $('#newSpot').value.trim() || 'Location ' + (bookmarks.length + 1)
      bookmarks.push({ ...keyHere(), S, name })
      save('where5.' + uidWorld, bookmarks)
      drawer('bookmarks')
      return paint()
    }
    if (a === 'drop') {
      bookmarks.splice(+id, 1)
      save('where5.' + uidWorld, bookmarks)
      drawer('bookmarks')
      return paint()
    }
    if (a === 'loc') return go([...bookmarks, ...w.items.filter((i) => i.role === 'pc')][+id])
    if (a === 'find') return go({ x: p.gotoX || 0, z: p.gotoZ || 0 })
    if (a === 'turn') {
      p.rot = (p.rot + 90) % 360
      return updatePreview()
    }
    if (a === 'in' || a === 'out') return zoom(a === 'in' ? 1.65 : 0.61)
    if (a === 'fit') {
      place = null
      return fit()
    }
    if (a === 'clear') return drawReset()
    if (a === 'shape') {
      p.shape = shapeOptions[(shapeOptions.indexOf(p.shape) + 1) % 3]
      p.points = []
      return drawReset()
    }
    if (a === 'reroll') {
      p.seed = random()
      if (settings) drawer(settings, true)
      return updatePreview()
    }
    if (a === 'undo' && p.points.length) {
      if (p.shape === 'brush') return drawReset()
      p.points.pop()
      return updatePreview()
    }
    if (a === 'undo' || a === 'redo') {
      if (a === 'redo' && p.points.length) return
      cancelPreview()
      api.reverse(a === 'undo')
      tools()
      return
    }
    if (a === 'capture') {
      choose('capture')
      return
    }
    if (a === 'commitPlan') {
      const area = areaWorld()
      const plan = capturePlan(area, {
        ...p,
        name: $('#newPlan').value.trim() || 'Saved plan ' + (stamps.length + 1),
      })
      save('plans5', [plan, ...stamps])
      stamps.unshift(plan)
      choose('building')
      p.plan = plan
      drawer('settings')
      tray()
      return note('Plan saved to Buildings')
    }
    if (a === 'backup') {
      const area = areaWorld(),
        ids = new Set(area.items.map((i) => i.id))
      for (const i of area.items) if (!ids.has(i.parent)) delete i.parent
      api
        .backup(area)
        .then(() => note('Private region backup saved.'))
        .catch((e) => note(e.message))
      return
    }
    if (a === 'exportPlan') {
      const v = stamps[+id]
      return file(v.name + '.tvplan', encodePlan(v))
    }
    if (a === 'deletePlan' && confirm('Remove this saved plan from this device?')) {
      stamps.splice(+id, 1)
      save('plans5', stamps)
      p.plan = 'cottage'
      drawer('settings')
      return updatePreview()
    }
    if (a === 'importPlan' || a === 'importMix') return openFile(a === 'importPlan')
    if (a === 'addMix' || a === 'leaveMix') {
      const asset = $('#weAsset').value
      if (a === 'leaveMix') p.mix.splice(+id, 1)
      else if (asset && !p.mix.some((m) => m.id === asset)) p.mix.push({ id: asset, weight: 10 })
      drawer('settings', true)
      return updatePreview()
    }
    if (a === 'saveMix' || a === 'exportMix') {
      const v = keepMix({ ...p, name: $('#weMixName').value })
      if (p.id?.startsWith('mix-')) v.id = p.id
      if (a === 'exportMix')
        return file(
          v.name + '.tvbrush',
          JSON.stringify(
            {
              format: 'TableVeil.Brush',
              version: 1,
              id: v.id,
              revision: 1,
              brush: v,
              dependencies: v.mix.map((a) => a.id),
            },
            null,
            2,
          ),
        )
      brushes = [v, ...brushes.filter((m) => m.id !== v.id)]
      save('mixes5', brushes)
      Object.assign(p, v)
      drawer('settings', true)
      note('Mix saved on this device.')
      return
    }
    if (a === 'apply' && review?.ops?.length) {
      if (!api.ready()) return note('The session is read-only.')
      if (!api.host() && review.ops.length > 32768)
        return note('Split this change into smaller areas for live sharing.')
      const current = review
      if (!api.submit(current.ops, 'World · ' + names(p.tool))) {
        note('This area changed or is outside the draft. Check the preview in Live mode.')
        updatePreview()
        return
      }
      if (api.host() && api.live()) {
        rememberFeature(uidWorld, { p: copy(p), ops: current.originOps || current.ops, rev: api.world().rev })
      }
      const text = current.stats?.message || fmt(current.ops.length) + ' changes'
      place = { ...p.points[Math.floor(p.points.length / 2)] }
      drawReset()
      note(api.host() ? text : api.live() ? 'Submitted to the host.' : text)
      return
    }
    if (a === 'revise' || a === 'feature') {
      const prev = recent()[+(id || 0)]
      if (!prev || !api.live()) return note('Return to Live to edit a recent feature.')
      if (!atlasPatch(w, inverse(prev.ops)))
        return note('This feature has changed since it was applied. Other work has been preserved.', 4300)
      choose(prev.p.tool)
      prior = prev
      p = copy(prev.p)
      const r = rect(p.points)
      C = { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }
      place = snap(C)
      S = Math.max(
        minScale(),
        Math.min(
          S,
          (areaW - 100) / (r.x1 - r.x0 + 1 + p.width),
          Math.max(90, areaH - 310) / (r.z1 - r.z0 + 1 + p.width),
        ),
      )
      drawer(false)
      updatePreview()
      return
    }
    if (a === 'back' || a === 'detail') {
      if (p.points.length && !neutral.includes(p.tool) && !confirm('Discard the uncommitted preview?')) return
      const v = a === 'detail' ? p.points.at(-1) || keyHere() : null
      if (v && w.atlas && !api.live()) return note('Finish the draft before travelling. Use Back to return.')
      if (v && w.zone && (Math.abs(v.x - w.zone.x) > 44 || Math.abs(v.z - w.zone.z) > 44)) return go(v)
      close(v)
    }
  }
  function input(el) {
    if (el.id === 'weSearch') {
      const q = el.value.toLowerCase()
      $('#weAsset').innerHTML = pick(
        available.filter(([id, name]) => (name + ' ' + id).toLowerCase().includes(q)).slice(0, 100),
      )
      return
    }
    if (el.type === 'range') el.previousElementSibling.textContent = el.value + ' grids'
  }
  function change(el) {
    if (el.dataset.weight != null) {
      const v = p.mix[+el.dataset.weight]
      if (v) v.weight = clamp(+el.value, 1, 999)
      return updatePreview()
    }
    const k = el.dataset.k
    if (!k) return
    let v = el.type === 'checkbox' ? el.checked : el.value
    if (el.type === 'number' || el.type === 'range') {
      if (v === '') {
        delete p[k]
        return updatePreview()
      }
      v = clamp(+v, Number(el.min), Number(el.max))
      el.value = v
    }
    if (k === 'rot') v = +v
    if (k === 'plan' && v.startsWith('saved-')) v = stamps[+v.slice(6)]
    if (k === 'id') Object.assign(p, copy([...scatterPresets, ...brushes].find((a) => a.id === v)))
    p[k] = v
    if (k === 'gotoX' || k === 'gotoZ') return
    if (['target', 'plan', 'id'].includes(k)) drawer('settings', true)
    updatePreview()
  }
  function safely(fn) {
    try {
      fn()
    } catch (e) {
      note(e.message || 'Action unavailable.', 4200)
    }
  }
  d.addEventListener('input', (e) => input(e.target))
  d.addEventListener('change', (e) => safely(() => change(e.target)))
  d.addEventListener('click', (e) => {
    const el = e.target.closest('[data-e]')
    if (el) safely(() => action(el.dataset.e))
  })
  d.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !['INPUT', 'SELECT'].includes(e.target.tagName)) {
      e.preventDefault()
      e.stopPropagation()
      action(e.shiftKey ? 'redo' : 'undo')
    }
  })
  d.oncancel = (e) => {
    e.preventDefault()
    if (settings) drawer(false)
    else action('back')
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoom(Math.exp(-e.deltaY * 0.0015), dot(e))
  }
  canvas.onpointerdown = (e) => {
    if (settings) {
      drawer(false)
      return
    }
    const q = dot(e),
      a = snap(from(q))
    canvas.setPointerCapture(e.pointerId)
    pointsHeld.set(e.pointerId, q)
    if (pointsHeld.size > 1) {
      if (moving?.saved) p.points = moving.saved
      moving = null
      const [one, two] = Array.from(pointsHeld.values())
      tracking = {
        S,
        dist: Math.max(4, dist(one, two)),
        at: from({ x: (one.x + two.x) / 2, z: (one.z + two.z) / 2 }),
      }
      paint()
      return
    }
    const isPan = pan || p.tool === 'explore' || e.button !== 0
    moving = {
      q,
      start: { ...C },
      pan: isPan,
      saved: p.points.slice(),
      startSquare: a,
      idx: -1,
      gesture: false,
      pen: e.pointerId,
    }
    if (isPan) return
    cancelPreview()
    let idx = -1
    if (p.shape !== 'brush' && p.shape !== 'stamp')
      idx = p.points.findIndex((pt) => dist(at(pt), q) < Math.min(15, Math.max(6, S * 0.7)))
    if (idx >= 0) moving.idx = idx
    else if (p.shape === 'stamp' || p.shape === 'brush') {
      p.points = [a]
      moving.idx = 0
    } else {
      let j = p.points.length
      if (p.shape === 'path' && j > 1) {
        for (let n = 1; n < j; n++) {
          const u = at(p.points[n - 1]),
            v = at(p.points[n]),
            dx = v.x - u.x,
            dz = v.z - u.z
          const t = clamp(((q.x - u.x) * dx + (q.z - u.z) * dz) / (dx * dx + dz * dz || 1), 0, 1)
          if (t > 0.02 && t < 0.98 && Math.hypot(q.x - u.x - dx * t, q.z - u.z - dz * t) < 8) {
            j = n
            break
          }
        }
      }
      p.points.splice(j, 0, a)
      moving.idx = j
      moving.fresh = true
    }
    paint()
  }
  canvas.onpointermove = (e) => {
    if (!pointsHeld.has(e.pointerId)) return
    const q = dot(e)
    pointsHeld.set(e.pointerId, q)
    if (tracking && pointsHeld.size >= 2) {
      const [a, b] = Array.from(pointsHeld.values())
      S = clamp((tracking.S * dist(a, b)) / tracking.dist, minScale() * 0.66, 100)
      C = {
        x: tracking.at.x - ((a.x + b.x) / 2 - areaW / 2) / S,
        z: tracking.at.z - ((a.z + b.z) / 2 - centreY()) / S,
      }
      place = null
      paint()
      return
    }
    if (!moving || moving.pen !== e.pointerId) return
    const x = q.x - moving.q.x,
      z = q.z - moving.q.z
    moving.gesture ||= Math.hypot(x, z) > 5
    if (!moving.gesture) return
    if (moving.pan) {
      C = { x: moving.start.x - x / S, z: moving.start.z - z / S }
      place = null
    } else {
      const a = snap(from(q))
      if (p.shape === 'brush' || (moving.fresh && p.shape === 'path' && moving.idx === moving.saved.length)) {
        if (dist(p.points.at(-1), a) >= Math.max(1, (p.shape === 'path' ? 12 : 3) / S) && p.points.length < 1800)
          p.points.push(a)
      } else if (moving.fresh && p.shape === 'area' && !moving.saved.length) p.points = [moving.startSquare, a]
      else p.points[moving.idx] = a
    }
    paint()
  }
  function up(e, cancel = false) {
    if (!pointsHeld.has(e.pointerId)) return
    pointsHeld.delete(e.pointerId)
    if (tracking) {
      if (!pointsHeld.size) {
        tracking = null
        if (!review && p.points.length) updatePreview()
      }
      return
    }
    const m = moving
    moving = null
    if (!m) return
    if (cancel) {
      p.points = m.saved
      if (p.points.length) updatePreview()
      return paint()
    }
    if (m.pan) {
      if (!m.gesture) {
        place = m.startSquare
        paint()
      }
      return
    }
    if (m.idx >= 0 && !m.gesture && !m.fresh && p.shape !== 'brush' && p.shape !== 'stamp' && p.points.length > 1) {
      // A stationary tap removes an existing path handle.
      p.points.splice(m.idx, 1)
    }
    updatePreview()
  }
  canvas.onpointerup = (e) => up(e)
  canvas.onpointercancel = (e) => up(e, true)
  const watcher = new ResizeObserver(size)
  function close(v) {
    if (closed) return
    closed = true
    clearTimeout(noticeTimer)
    clearTimeout(pendingDraw)
    memory.set(viewKey, { S, C, place })
    if (memory.size > 30) memory.delete(memory.keys().next().value)
    watcher.disconnect()
    cancelAnimationFrame(paintFrame)
    mapWorker.terminate()
    cancelPreview()
    if (typeof relief === 'function') relief()
    else relief?.close?.()
    d.close()
    d.remove()
    api.onclose(v)
  }
  function sync(ops) {
    if (closed) return
    const w = api.world()
    if (!api.ready() || uidWorld !== w.id) return close()
    if (w.zone && travelKey !== [w.zone.x, w.zone.z].join()) return close(w.zone)
    if (ops?.length) refreshInk(ops)
    else {
      clearTimeout(pendingDraw)
      pendingDraw = setTimeout(background, 220)
    }
    tools()
  }
  const z = api.world().zone
  if (z) travelKey = [z.x, z.z].join()
  size()
  watcher.observe(canvas)
  choose(initial || 'explore')
  if (!ink) background()
  return { sync, close, history }
}
