// The organiser operates on authorised pieces only. Each committed edit goes
// through the same placement, attachment and history pipeline as map tools.
import { choices } from './models.js'
import { fitFootprint } from './footprints.js'
import { anchorChoices, verticalSpan, landing, altitudeEdit, heightSummary, setAnchor } from './depth.js'
import { upperBound } from './volume.js'

const esc = (s) => String(s ?? '').replace(/[<>&"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const num = (n) => Math.round(n * 1000) / 1000
const button = (action, label, active = false) =>
  `<button type="button" data-control="${action}" class="${active ? 'sel' : ''}">${esc(label)}</button>`
const field = (name, key, value) =>
  `<label>${name}<input type="number" step="any" value="${num(value)}" data-control="${key}" aria-label="${name}"></label>`
const list = (name, key, rows, value) =>
  `<label>${name}<select data-control="${key}">${rows
    .map((r) => {
      const [id, title] = Array.isArray(r) ? r : [r, r.charAt(0).toUpperCase() + r.slice(1)]
      return `<option value="${esc(id)}" ${value === id ? 'selected' : ''}>${esc(title)}</option>`
    })
    .join('')}</select></label>`

// A transfer crosses solid geometry only by explicit request. Snap and Fall
// use the nearest support in this space (including decks and liquid skins).
export function elevationTarget(i, world, action) {
  const span = verticalSpan(i, world)
  if (action === 'fall') {
    const v = landing(i, world, i.fallTime ?? 1)
    return v && { ...v, pose: 'land' }
  }
  if (action === 'down' || action === 'up') {
    const floors = new Set()
    for (const c of world.cells) {
      if (c.x !== Math.round(i.x) || c.z !== Math.round(i.z) || c.openTop) continue
      const y = upperBound(c, i.x, i.z)
      if (Number.isFinite(y)) floors.add(y)
      if (c.liquid) floors.add(c.level ?? c.y + 0.2)
    }
    // Resolve decks independently of the current height.
    for (const a of world.items) {
      if (
        a.id === i.id ||
        !['bridge', 'bridge-rope', 'dock', 'sky-dock', 'gangplank', 'raft', 'theatre-stage'].includes(a.asset)
      )
        continue
      const y = a.y + 0.16 * (a.scale || 1)
      if (Math.abs(verticalSpan({ ...i, y }, world).support - y) < 0.001) floors.add(y)
    }
    const goingUp = action === 'up'
    const levels = [...floors]
      .filter((y) => (goingUp ? y > i.y + 0.015 : y < span.support - 0.015))
      .sort((a, b) => (goingUp ? a - b : b - a))
    for (const y of levels) {
      const s = verticalSpan({ ...i, y }, world)
      if (s.ceiling <= y + 0.015) continue
      return {
        y,
        offsetY: 0,
        anchorMode: s.liquid ? (Math.abs(y - s.surface) < 0.001 ? 'surface' : 'bed') : 'ground',
      }
    }
    return null
  }
  if (action === 'snap') {
    if (!Number.isFinite(span.support) || span.support >= i.y - 0.001) return null
    return {
      y: span.support,
      offsetY: 0,
      anchorMode:
        span.liquid && span.support === span.surface
          ? 'surface'
          : span.liquid && span.support === span.bed
            ? 'bed'
            : 'ground',
    }
  }
  if (action === 'ground') {
    if (!Number.isFinite(span.bed)) return null
    return { y: span.bed, offsetY: 0, anchorMode: span.liquid ? 'bed' : 'ground' }
  }
  return setAnchor(i, action, world)
}

export function renderControls(i, world, api) {
  if (!i || !world.items.some((a) => a.id === i.id) || !api.can('move')) return ''
  const s = verticalSpan(i, world)
  const title = Number.isFinite(s.bed)
    ? 'Floor ' + num(s.bed) + (Number.isFinite(s.ceiling) ? ' · Ceiling ' + num(s.ceiling) : ' · Outdoors')
    : 'No floor'
  return `<section class="actor-tools" data-owner="${esc(i.id)}">
    <div class="act-caption">${esc(heightSummary(i, world))}<small>${title}</small></div>
    <div class="act-row">${button('move', 'Move')}${button('minus', '− ¼')}${button('plus', '+ ¼')}${button('snap', 'Snap down')}</div>
    <div class="act-preview" aria-live="polite" hidden></div>
    <div class="act-grid">${field('X', 'x', i.x)}${field('Z', 'z', i.z)}${field('Height', 'y', i.y)}${field('Facing °', 'rot', i.rot || 0)}</div>
    <div class="act-grid double">${list('Pose', 'pose', choices.pose, i.pose || api.get(i.asset, i.pin)?.pose || 'stand')}${list('Anchor', 'anchor', anchorChoices, i.anchorMode || 'ground')}</div>
    <div class="act-row">${button('down', 'Floor ↓')}${button('up', 'Floor ↑')}${button('fall', 'Fall')}${button('ground', 'Ground')}</div>
    ${s.liquid ? '<div class="act-row">' + button('surface', 'Waterline') + button('bed', 'Bed') + '</div>' : ''}
    <div class="act-row">${button('hidden', i.hidden ? 'Show piece' : 'Hide piece', i.hidden)}${button('invisible', i.invisible ? 'Invisible' : 'Visible', i.invisible)}${button('details', 'Details')}</div>
  </section>`
}

export function control(action, el, i, world, api) {
  const tools = el.closest('.actor-tools')
  if (!tools || !i || i.id !== tools.dataset.owner || !api.can('move')) return
  const current = world.items.find((a) => a.id === i.id)
  if (!current) return api.note('Focus this piece to load its area.')
  i = current
  const preview = tools.querySelector('.act-preview')
  const commit = (value, label) => {
    if (api.updateItem(value, label, i.id) !== false) api.redraw()
  }
  if (action === 'details') return api.inspect(i)
  if (action === 'move') return api.move(i)
  if (action === 'cancel') {
    preview.hidden = true
    return
  }
  if (action === 'hidden' || action === 'invisible') {
    if (
      action === 'hidden' &&
      !i.hidden &&
      api.assigned(i) &&
      !confirm(
        'Hiding this hero returns the player to the waiting screen. You will need to reassign them. Hide this hero?',
      )
    )
      return
    return commit({ [action]: !i[action] }, 'Change map visibility')
  }
  if (action === 'pose' && choices.pose.includes(el.value)) return commit({ pose: el.value }, 'Change pose')
  if (['x', 'y', 'z', 'rot', 'minus', 'plus'].includes(action)) {
    const v = action === 'minus' ? i.y - 0.25 : action === 'plus' ? i.y + 0.25 : el.valueAsNumber
    if (!Number.isFinite(v) || Math.abs(v) > 5000) {
      api.note('Enter a value from −5000 to 5000.')
      api.redraw()
      return
    }
    if (action === 'rot') return commit({ rot: ((v % 360) + 360) % 360 }, 'Change facing')
    if (action === 'x' || action === 'z')
      return commit({ [action]: v, ...altitudeEdit(i, i.y, world) }, 'Move piece')
    return commit(altitudeEdit(i, v, world), 'Adjust altitude')
  }
  const apply = action === 'apply'
  const key = apply ? preview.dataset.action : action === 'anchor' ? 'anchor-' + el.value : action
  if (action === 'anchor') el.value = i.anchorMode || 'ground'
  const target = key.startsWith('anchor-')
    ? setAnchor(i, key.slice(7), world)
    : elevationTarget(i, world, key)
  if (!target) {
    preview.hidden = true
    return api.note(
      key === 'snap' || key === 'fall'
        ? 'Already grounded or no support below.'
        : 'No matching surface at this location.',
    )
  }
  const fit = fitFootprint(world, { ...i, ...target }, api.get)
  const delta = num(target.y - i.y)
  const sig = [i.x, i.z, i.y, i.scale, i.rot, target.y, key, fit.message].join('|')
  if (apply && preview.dataset.sig === sig && fit.ok) return commit(target, 'Change support')
  preview.hidden = false
  preview.dataset.action = key
  preview.dataset.sig = sig
  preview.innerHTML = `<strong>Height ${num(target.y)} · ${delta > 0 ? '+' : ''}${delta} grids</strong><small>${num(Math.abs(delta) * (world.unit || 5))} ft · ${esc(fit.message)}</small><div class="act-row">${fit.ok ? button('apply', key === 'fall' ? 'Fall here' : 'Apply', true) : ''}${button('cancel', 'Cancel')}</div>`
}
