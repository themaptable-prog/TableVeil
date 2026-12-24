import { icon } from '../icons.js'
import { lessons, roles, starts } from './lessons.js'
import { createStage, practiceRoster } from './stage.js'

const $ = (id) => document.getElementById(id)
const el = (tag, text, cls) => {
  const n = document.createElement(tag)
  if (text) n.textContent = text
  if (cls) n.className = cls
  return n
}
const bind = (id, fn) => $(id).addEventListener('click', fn)
const mobile = matchMedia('(max-width:920px), (max-height:590px) and (orientation:landscape)')
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
for (const i of document.querySelectorAll('[data-icon]')) i.innerHTML = icon(i.dataset.icon)
const query = new URLSearchParams(location.search)
let role = Object.hasOwn(roles, query.get('role')) ? query.get('role') : 'all'
let topic,
  step,
  at = 0,
  stage,
  playing = !reduced,
  practice = false,
  finished = false,
  elapsed = 0,
  duration,
  applied = false,
  done = new Set(),
  speed = 1
let prevState,
  state,
  tracked,
  input,
  dragStart,
  lastTap,
  points = [],
  preview,
  motionStart,
  manualProgress = 0,
  touches = new Map(),
  resume = false,
  visible = [],
  ready = false
const result = (step) => step.effect?.status || step.label
const isSpread = (s) => s.type === 'pinch' || s.type === 'flight'
const pairedDrag = (s) => ['orbit', 'roll', 'lens', 'lift'].includes(s.type)
const isPress = (s) => ['tap', 'hold', 'double'].includes(s.type)
const sliderValue = (s, value) => String(value) + (s.effect.cutArea ? '×' : '')
function card(state) {
  $('badge').lastChild.textContent = state.sessionState ? 'Practice · ' + state.sessionState : 'Practice map'
  $('badge').classList.toggle('held', !!state.sessionState)
  $('handles').hidden = !state.handles
  $('edge').querySelector('b').textContent = state.handles || ''
  $('edge').hidden = state.handles === 'Height'
  $('lift').lastChild.textContent = state.handles === 'Height' ? 'Height' : 'Lift'
  $('dial').hidden = !state.dial
  const box = $('card')
  box.hidden = !state.card
  if (!state.card) return
  const [title, copy, i] = state.card
  const badge = el('i')
  badge.innerHTML = icon(i, 23)
  const content = el('div')
  content.append(el('b', title), el('span', copy))
  box.replaceChildren(badge, content)
}
const norm = (n) => Math.max(0, Math.min(1, n))
const ease = (v) => v * v * (3 - 2 * v)
const locate = (n, x, y) => {
  n.style.left = x + 'px'
  n.style.top = y + 'px'
}
const hint = (t) => ($('hint').textContent = t)
try {
  stage = createStage($('canvas'))
} catch (e) {
  console.warn(e)
  $('fallback').hidden = false
}
function iconButton(n, label, i) {
  n.innerHTML = icon(i, 18)
  n.append(el('span', label))
}
function route() {
  const id = location.hash.slice(1)
  choose(lessons.find((l) => l.id === id) || lessons.find((l) => l.id === starts[role]) || lessons[0], false)
}
function filtered() {
  const terms = $('search').value.toLowerCase().trim().split(/\s+/)
  return lessons.filter((l) => (role === 'all' || l.roles.includes(role)) && terms.every((t) => l.search.includes(t)))
}
function refreshList() {
  const topics = $('topics')
  visible = filtered()
  $('count').textContent = visible.length + ' lessons'
  $('roles').replaceChildren()
  for (let [key, name] of Object.entries(roles)) {
    const b = el('button', name)
    b.setAttribute('aria-pressed', key === role)
    b.onclick = () => {
      role = key
      refreshList()
      topics.scrollTop = 0
    }
    $('roles').append(b)
  }
  const list = document.createDocumentFragment()
  let group = ''
  for (let l of visible) {
    if (l.group !== group) {
      group = l.group
      list.append(el('h3', group))
    }
    const b = el('button')
    b.innerHTML = icon(l.icon, 18)
    b.append(el('span', l.title))
    b.insertAdjacentHTML('beforeend', icon(done.has(l.id) ? 'check' : 'chevron-right', 16))
    b.setAttribute('aria-current', l === topic)
    b.dataset.lesson = l.id
    b.onclick = () => choose(l)
    list.append(b)
  }
  if (!visible.length) list.append(el('p', 'No matching lessons. Try another role or a shorter search.'))
  topics.replaceChildren(list)
  $('forward').disabled = visible.length === 0
}
function menu(open) {
  const modal = open && mobile.matches
  $('library').classList.toggle('open', modal)
  $('lessons').setAttribute('aria-expanded', modal)
  $('shade').hidden = !modal
  $('lesson').inert = modal
  document.querySelector('header').inert = modal
  if (modal) {
    resume = playing
    playing = false
    update()
    $('close').focus()
    $('topics').querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' })
  } else if (resume) {
    playing = true
    resume = false
    update()
  }
}
function choose(l, write = true) {
  menu(false)
  topic = l
  if (role !== 'all' && !l.roles.includes(role)) role = 'all'
  if (write) {
    const url = new URL(location.href)
    url.hash = l.id
    url.searchParams.set('role', role)
    history.replaceState(null, '', url)
  }
  playing = !reduced && !practice
  $('title').textContent = topic.title
  $('section').textContent =
    topic.group + '  /  ' + (role === 'all' ? l.roles.map((k) => roles[k]).join(' · ') : roles[role])
  document.title = l.title + ' · TableVeil'
  refreshList()
  if (!mobile.matches) $('topics').querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' })
  $('scrub').replaceChildren()
  topic.steps.forEach((s, i) => {
    const b = el('button')
    b.innerHTML = '<i><b></b></i>'
    b.title = i + 1 + ' · ' + s.label
    b.setAttribute('aria-label', b.title)
    b.onclick = () => {
      if (practice) playing = false
      seek(i)
    }
    $('scrub').append(b)
  })
  seek(0)
}
function renderSim() {
  const tray = $('sim')
  tray.replaceChildren()
  input = null
  tracked = null
  if (step.type === 'roster') {
    const list = el('div', null, 'practiceRows')
    list.append(el('strong', step.tab))
    for (const row of practiceRoster(topic.scene, prevState, step.tab, step.query)) {
      const entry = el('div', null, 'practiceRow')
      const select = el('button'),
        focus = el('button')
      select.append(el('span', row.name), el('small', row.detail))
      select.dataset.actor = row.id
      focus.dataset.focus = row.id
      focus.innerHTML = icon('focus', 18)
      focus.setAttribute('aria-label', 'Focus on ' + row.name)
      for (const b of [select, focus]) {
        if (row.id === step.actor && (b === focus) === step.focus) {
          tracked = b
          b.classList.add('lit')
          b.onclick = commit
        } else b.onclick = () => hint('Try “' + step.label + '”')
      }
      entry.append(select, focus)
      list.append(entry)
    }
    tray.append(list)
  } else if (step.type === 'button') {
    const choices = step.alts || []
    const labels = [...choices]
    labels.splice(Math.round(choices.length / 2), 0, step.label)
    for (const name of labels) {
      const b = el('button', name, name === step.label ? 'lit' : '')
      if (name === step.label) {
        tracked = b
        if (step.icon) iconButton(b, name, step.icon)
      }
      b.onclick = () => {
        if (name === step.label) commit()
        else hint('Try “' + step.label + '”')
      }
      tray.append(b)
    }
  } else if (step.type === 'slide') {
    input = el('input')
    input.type = 'range'
    input.min = step.min
    input.max = step.max
    input.step = step.inc
    input.value = step.from
    input.setAttribute('aria-label', step.label)
    const out = el('output', sliderValue(step, step.from))
    const label = el('label', null, 'slide')
    label.append(el('span', step.label), input, out)
    tray.append(label)
    tracked = input
    // On a phone the target can fall between adjacent screen pixels.
    const inRange = () => {
      const tolerance = Math.min((step.max - step.min) * 0.035, Math.abs(step.to - step.from) * 0.25)
      return Math.abs(+input.value - step.to) <= Math.max(step.inc * 0.5, tolerance)
    }
    input.oninput = () => {
      if (playing) {
        playing = false
        update()
        visual(norm(elapsed / duration))
      }
      out.textContent = sliderValue(step, input.value)
      if (step.effect.cutArea) stage?.cutArea(+input.value)
      if (inRange()) hint('Release to apply')
      else hint(promptFor(step))
    }
    input.onchange = () => {
      if (inRange()) commit()
      else hint(promptFor(step))
    }
  } else if (step.type === 'text') {
    input = el('input')
    input.type = step.numeric ? 'number' : 'text'
    if (step.numeric) input.inputMode = 'decimal'
    input.autocomplete = 'off'
    input.setAttribute('aria-label', step.label)
    input.placeholder = step.value
    input.maxLength = 45
    const label = el('label')
    label.append(el('span', step.label), input)
    tray.append(label)
    tracked = input
    input.oninput = () => {
      playing = false
      update()
      if (input.value.toLowerCase().trim() === step.value.toLowerCase()) commit()
      else hint('Type “' + step.value + '”')
    }
    input.onfocus = () => {
      if (playing) {
        playing = false
        update()
        visual(norm(elapsed / duration))
      }
    }
  } else {
    const label = el('span', null, 'gesture')
    iconButton(label, step.label, isPress(step) ? 'pointer' : step.type === 'turn' ? 'rotate-cw' : 'hand')
    tray.append(label)
  }
  $('surface').classList.toggle('active', !tracked)
  $('surface').style.bottom = Math.max(68, tray.offsetHeight + 16) + 'px'
}
function seek(index) {
  at = Math.max(0, Math.min(topic.steps.length - 1, index))
  step = topic.steps[at]
  finished = applied = false
  elapsed = 0
  touches.clear()
  dragStart = null
  lastTap = null
  duration = Math.max(3900, Math.min(8800, step.help.length * 43 + 1400))
  prevState = Object.assign({}, topic.initial, ...topic.steps.slice(0, at).map((s) => s.effect))
  state = { ...prevState, ...step.effect }
  $('counter').textContent = 'Step ' + (at + 1) + ' / ' + topic.steps.length
  $('action').textContent = step.label
  $('instruction').textContent = step.help
  $('status').textContent = at ? result(topic.steps[at - 1]) : topic.initial.status || 'Ready'
  card(prevState)
  for (const [i, b] of [...$('scrub').children].entries()) {
    b.setAttribute('aria-current', at === i)
    b.firstElementChild.firstElementChild.style.width = i < at ? '100%' : '0%'
  }
  // Move the camera or piece with a demonstrated gesture, keeping the source
  // and goal fixed on screen. Surface changes land together when the brush lifts.
  preview = null
  motionStart = null
  manualProgress = 0
  if (step.type === 'drag' || step.type === 'turn' || pairedDrag(step) || isSpread(step)) {
    const keys = Object.keys(step.effect).filter(
      (k) =>
        k.endsWith('At') ||
        ['panX', 'panY', 'panZ', 'pitch', 'angleCam', 'cameraRoll', 'turn', 'groupTurn', 'zoom', 'range'].includes(k),
    )
    if (keys.length) preview = Object.fromEntries(keys.map((k) => [k, step.effect[k]]))
  }
  stage?.set(topic.scene, prevState, prevState, preview)
  stage?.draw(0, 0)
  renderSim()
  hint(practice ? promptFor(step) : '')
  $('bottom').scrollTop = 0
  update()
  visual(0)
}
function promptFor(s) {
  if (s.type === 'slide') return 'Set ' + sliderValue(s, s.to)
  if (s.type === 'text') return 'Type “' + s.value + '”'
  if (s.type === 'button' || s.type === 'roster') return 'Press the highlighted control'
  if (s.type === 'tap') return 'Tap inside the ring'
  if (s.type === 'double') return 'Double-tap inside the ring'
  if (s.type === 'hold') return 'Hold inside the ring for 0.52 s'
  if (s.steer) return 'Spread and slide diagonally or press + to preview'
  if (s.type === 'flight') return 'Spread two fingers or press +'
  if (s.type === 'roll') return 'Slide two fingers or turn the wheel'
  if (s.type === 'lens') return 'Slide two fingers up or right-drag left'
  if (s.type === 'pinch') return 'Spread two fingers or scroll'
  if (s.type === 'lift') return 'Slide two fingers up together or drag up with the middle mouse button'
  if (s.type === 'orbit') return 'Two fingers or right-drag'
  return 'Drag along the trail'
}
function apply() {
  if (applied) return
  applied = true
  stage?.set(topic.scene, preview ? { ...prevState, ...preview } : prevState, state)
  card(state)
  $('status').textContent = result(step)
  if (tracked && step.cameraAfter) {
    iconButton(tracked, step.cameraAfter, step.cameraAfter === 'Move' ? 'move' : 'eye')
  }
  if (step.type === 'slide') {
    input.value = step.to
    input.nextElementSibling.textContent = sliderValue(step, step.to)
  }
  if (step.type === 'text') input.value = step.value
  hint(practice ? 'Done · ' + result(step) : '')
}
function commit() {
  if (finished) {
    seek(0)
    return
  }
  if (applied) return
  playing = true
  elapsed = duration * 0.58
  apply()
  update()
}
function advance() {
  if (at < topic.steps.length - 1) {
    if (practice) playing = false
    seek(at + 1)
  } else {
    if (!applied) apply()
    elapsed = duration
    finished = true
    playing = false
    done.add(topic.id)
    hint('Lesson complete')
    refreshList()
    update()
    visual(1)
  }
}
function update() {
  $('prev').disabled = at === 0
  $('next').disabled = finished
  $('practice').setAttribute('aria-pressed', practice)
  iconButton($('practice'), practice ? 'Watch' : 'Try it', practice ? 'circle-play' : 'hand')
  const control = $('play')
  if (finished) iconButton(control, 'Replay', 'rotate-ccw')
  else if (practice && !playing) iconButton(control, 'Show step', 'play')
  else if (playing) {
    control.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><rect x="3" y="2" width="4" height="14" rx="1"/><rect x="11" y="2" width="4" height="14" rx="1"/></svg><span>Pause</span>'
  } else iconButton(control, 'Play', 'play')
  $('note').textContent = practice
    ? 'Follow the rings or use Show step.'
    : 'Practice only · Your files and session stay unchanged.'
}
function paths() {
  const w = $('surface').clientWidth,
    h = $('surface').clientHeight
  function get(p) {
    if (['lift', 'liftUp', 'edge', 'edgeIn', 'edgeOut', 'dial'].includes(p)) {
      const el = $(p.startsWith('edge') ? 'edge' : p.startsWith('lift') ? 'lift' : 'dial')
      const a = $('surface').getBoundingClientRect(),
        r = el.getBoundingClientRect()
      return [
        r.left - a.left + r.width / 2 + (p === 'edgeIn' ? -62 : p === 'edgeOut' ? 76 : 0),
        r.top - a.top + r.height / 2 - (p === 'liftUp' ? Math.min(85, h * 0.3) : 0),
      ]
    }
    if (p === 'screen') return [w * 0.45, h * 0.55]
    if (p === 'screenRight') return [w * 0.7, h * 0.55]
    if (p === 'screenUp') return [w * 0.45, h * 0.26]
    return stage?.project(p) || [w * 0.5, h * 0.5]
  }
  let a = get(step.from),
    b = step.to ? get(step.to) : a
  if (preview?.[step.from + 'At'] || preview?.panX !== undefined) {
    if (!motionStart || motionStart.w !== w || motionStart.h !== h) motionStart = { w, h, point: a }
    a = motionStart.point
  }
  const mid = get('screen')
  if (step.type === 'turn') {
    const centre = get('dial'),
      radius = $('dial').clientWidth * 0.4
    a = [centre[0] - radius, centre[1]]
    b = [centre[0] + radius, centre[1]]
    mid[0] = centre[0]
    mid[1] = centre[1] - radius * 2
  }
  if (step.steer) {
    const shift = Math.min(w * 0.1, 55)
    const spread = Math.min(w * 0.17, 85)
    a = [w / 2 + 20, h * 0.6]
    b = [a[0] + shift + spread, h * 0.39]
    const side = [w / 2 - 20, a[1]]
    const end = [side[0] + shift - spread, b[1]]
    if (!applied) $('path').setAttribute('d', `M${a} L${b} M${side} L${end}`)
    return [a, b, mid, side, end]
  }
  if (isSpread(step)) {
    a = [w * 0.5 + 14, h * 0.5]
    b = [w * 0.5 + Math.min(90, w * 0.26), h * 0.5]
  }
  const d = step.type === 'turn' ? ' Q' + mid.join(' ') + ' ' : ' L'
  const side = isSpread(step)
    ? [w - a[0], a[1]]
    : pairedDrag(step)
      ? step.type === 'lens' || step.type === 'lift'
        ? [a[0] + 40, a[1]]
        : [a[0] + 8, a[1] - 37]
      : null
  if (!applied) $('path').setAttribute('d', 'M' + a.join(' ') + d + b.join(' '))
  return [a, b, mid, side]
}
function progress(t) {
  if (preview) return applied ? 1 : dragStart ? manualProgress : ease(norm((t - 0.12) / 0.39))
  return ease(norm((t - 0.54) / 0.32))
}
function visual(t) {
  const k = progress(t)
  stage?.draw(k, performance.now())
  if (!$('dial').hidden) {
    const angle = Math.round(lerp(prevState.turn || 0, state.turn || 0, k)) % 360
    $('dial').querySelector('output').textContent = angle + '°'
    $('dial').style.setProperty('--angle', -angle + 'deg')
    $('dial').querySelector('small').textContent = angle === 240 ? 'Slow' : 'Turn'
  }
  $('scrub').children[at].querySelector('b').style.width = 100 * t + '%'
  const show = !applied && !finished
  const pointer = show && playing
  $('pointer').hidden = !pointer
  $('other').hidden = true
  $('trail').style.display = !show || tracked ? 'none' : ''
  $('start').hidden = !show || !!tracked
  $('destination').hidden = !show || !!tracked || isPress(step)
  if (!show) return
  const stepProgress = ease(norm((t - 0.12) / 0.39))
  const sr = $('stage').getBoundingClientRect(),
    area = $('surface').getBoundingClientRect()
  if (tracked) {
    const r = tracked.getBoundingClientRect()
    let x = r.width / 2
    if (playing) {
      if (step.type === 'slide') {
        const n = lerp(step.from, step.to, stepProgress)
        input.value = n
        input.nextElementSibling.textContent = sliderValue(step, input.value)
        if (step.effect.cutArea) stage?.cutArea(+input.value)
        x = 9 + ((r.width - 18) * (+input.value - step.min)) / (step.max - step.min)
      }
      if (step.type === 'text') {
        input.value = step.value.slice(0, Math.ceil(stepProgress * step.value.length))
        x = 14 + Math.min(r.width * 0.75, stepProgress * step.value.length * 8)
      }
    }
    locate($('pointer'), r.left - sr.left + x, r.top - sr.top - 13 + (r.height * 0.46 + 13) * stepProgress)
  } else {
    const [a, b, m, side, end] = paths()
    points = [a, b]
    locate($('start'), ...a)
    locate($('destination'), ...b)
    const pos = (i) =>
      step.type === 'turn'
        ? (1 - stepProgress) ** 2 * a[i] + 2 * (1 - stepProgress) * stepProgress * m[i] + stepProgress ** 2 * b[i]
        : lerp(a[i], b[i], stepProgress)
    const x = pos(0),
      y = pos(1)
    locate($('pointer'), x + area.left - sr.left, y + area.top - sr.top)
    if (side && pointer) {
      $('other').hidden = false
      locate(
        $('other'),
        (end ? lerp(side[0], end[0], stepProgress) : side[0] + (x - a[0]) * (isSpread(step) ? -1 : 1)) +
          area.left - sr.left,
        side[1] + y - a[1] + area.top - sr.top,
      )
    }
  }
  const pressed =
    (step.type === 'double' && t > 0.31 && t < 0.37) || (t > (step.type === 'hold' ? 0.22 : 0.4) && t < 0.55)
  $('pointer').style.scale = String(pressed ? 0.83 : 1)
}
const lerp = (a, b, k) => a + (b - a) * k
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const surface = $('surface')
const point = (e) => {
  const r = surface.getBoundingClientRect()
  return [e.clientX - r.left, e.clientY - r.top]
}
surface.oncontextmenu = (e) => e.preventDefault()
surface.addEventListener('pointerdown', (e) => {
  if (tracked || applied || finished) return
  surface.setPointerCapture(e.pointerId)
  const p = point(e)
  touches.set(e.pointerId, p)
  if (!dragStart) {
    manualProgress = 0
    dragStart = { id: e.pointerId, pos: p, button: e.button, peak: 1, time: e.timeStamp }
  }
  dragStart.peak = Math.max(dragStart.peak, touches.size)
  if (touches.size === 2) {
    const [a, b] = touches.values()
    dragStart.span = distance(a, b)
    dragStart.mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  }
})
surface.addEventListener('pointermove', (e) => {
  if (!dragStart || !touches.has(e.pointerId)) return
  touches.set(e.pointerId, point(e))
  if (preview && practice && points.length && e.pointerId === dragStart.id) {
    const [a, b] = points,
      p = point(e)
    if (distance(dragStart.pos, a) < 50) {
      manualProgress = norm(1 - distance(p, b) / Math.max(1, distance(a, b)))
      visual(0)
    }
  }
  if (step.steer && touches.size === 2) {
    const [a, b] = touches.values()
    const dx = (a[0] + b[0]) / 2 - dragStart.mid[0]
    const dy = (a[1] + b[1]) / 2 - dragStart.mid[1]
    manualProgress = norm(Math.min(dx / 10, -dy / 10, (distance(a, b) - dragStart.span) / 25))
    visual(0)
  } else if (isSpread(step) && touches.size === 2 && distance(...touches.values()) > dragStart.span + 25) {
    commit()
    dragStart = null
    touches.clear()
  }
})
surface.addEventListener('pointerup', (e) => {
  // Wait until both fingers have reported their positions. Half a parallel
  // swipe can momentarily look like a spread.
  if (step.steer && dragStart && touches.size === 2 && manualProgress === 1) {
    touches.clear()
    dragStart = null
    return commit()
  }
  touches.delete(e.pointerId)
  if (!dragStart || e.pointerId !== dragStart.id || !points.length || applied) return
  const [a, b] = points,
    p = point(e)
  const tap = distance(dragStart.pos, a) < 36 && distance(p, a) < 41
  const drag =
    distance(dragStart.pos, a) < 50 &&
    distance(p, b) < 50 &&
    distance(p, dragStart.pos) > Math.max(9, distance(a, b) * 0.4)
  let ok = drag
  if (step.type === 'tap') ok = tap
  if (step.type === 'hold') ok = tap && e.timeStamp - dragStart.time >= 520
  if (step.type === 'double') {
    ok = tap && lastTap !== null && e.timeStamp - lastTap < 290
    lastTap = tap ? e.timeStamp : null
  }
  if (isSpread(step)) ok = false
  if (pairedDrag(step)) {
    ok = dragStart.peak >= 2 && drag
    if (step.type === 'lift') ok = (dragStart.peak === 2 || dragStart.button === 1) && drag
    if (dragStart.button === 2) {
      if (step.type === 'orbit') ok = drag
      if (step.type === 'lens') ok = distance(dragStart.pos, a) < 50 && dragStart.pos[0] - p[0] > 26
    }
  }
  dragStart = null
  if (ok) commit()
  else {
    hint(promptFor(step))
    visual(norm(elapsed / duration))
  }
})
surface.addEventListener('pointercancel', () => {
  touches.clear()
  dragStart = null
  visual(norm(elapsed / duration))
})
surface.onwheel = (e) => {
  if (tracked || applied || finished) return
  if (!isSpread(step) && !pairedDrag(step)) return
  e.preventDefault()
  if (
    step.type === 'pinch' ||
    (step.type === 'flight' && e.ctrlKey && e.deltaY < 0) ||
    (!e.ctrlKey && (step.type === 'roll' || (step.type === 'orbit' && e.deltaX) || (step.type === 'lens' && e.deltaY)))
  )
    commit()
  else hint(promptFor(step))
}
function play() {
  if (finished) {
    playing = !practice
    seek(0)
  } else if (practice && !playing) {
    playing = true
    seek(at)
  } else {
    playing = !playing
    update()
    visual(norm(elapsed / duration))
  }
}
bind('play', play)
bind('again', () => {
  playing = !practice
  seek(0)
})
bind('next', advance)
bind('prev', () => seek(at - 1))
bind('speed', () => {
  speed = speed === 1 ? 1.5 : speed === 1.5 ? 2 : speed === 2 ? 0.75 : 1
  $('speed').textContent = speed + '×'
})
bind('practice', () => {
  practice = !practice
  playing = !practice
  seek(finished ? 0 : at)
})
bind('forward', () => choose(visible[(visible.indexOf(topic) + 1) % visible.length]))
bind('lessons', () => menu(true))
bind('close', () => menu(false))
bind('shade', () => menu(false))
$('search').oninput = refreshList
mobile.addEventListener('change', () => menu(false))
window.addEventListener('hashchange', route)
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') menu(false)
  if (
    step.type === 'flight' &&
    !e.target.closest('input') &&
    !applied &&
    $('shade').hidden &&
    !e.ctrlKey &&
    !e.metaKey &&
    ['+', '='].includes(e.key)
  ) {
    e.preventDefault()
    commit()
    return
  }
  if (e.target.closest('input,button,a') || !$('shade').hidden) return
  if (
    topic.id === 'keys' &&
    step.type === 'button' &&
    !applied &&
    (e.key.toLowerCase() === step.label.toLowerCase() ||
      ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && step.label === 'Ctrl + Z'))
  ) {
    e.preventDefault()
    commit()
    return
  }
  if (e.code === 'Space') {
    e.preventDefault()
    play()
  }
  if (e.key === 'ArrowLeft') $('prev').click()
  if (e.key === 'ArrowRight') $('next').click()
})
if (role === 'studio') {
  $('exit').href = '../studio/'
  $('exit').querySelector('span').textContent = 'Back to Studio'
}
$('exit').setAttribute('aria-label', $('exit').textContent)
for (const n of document.querySelectorAll('header a'))
  n.onclick = () => {
    if (window.history.length === 1 && document.referrer.startsWith(location.origin + '/')) window.close()
  }
let last = 0,
  frame = 0
function tick(ms) {
  requestAnimationFrame(tick)
  if (!ready || ms - frame < 38) return
  frame = ms
  if (document.hidden) {
    last = 0
    return
  }
  if (playing) {
    elapsed += last ? Math.min(ms - last, 190) * speed : 0
    if (elapsed >= duration * 0.54 && !applied) apply()
    if (elapsed >= duration || (practice && applied && elapsed >= duration * 0.82)) advance()
  }
  last = ms
  if (playing) visual(norm(elapsed / duration))
  else stage?.draw(progress(elapsed / duration), ms)
}
route()
ready = window.guideReady = true
new ResizeObserver(() => visual(norm(elapsed / duration))).observe($('surface'))
new ResizeObserver(() => {
  $('surface').style.bottom = Math.max(68, $('sim').offsetHeight + 16) + 'px'
}).observe($('sim'))
requestAnimationFrame(tick)
