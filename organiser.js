import {
  encounterState,
  hostedEncounter,
  encounterProjection,
  nextActor,
  encounterHistory,
} from './encounter.js'
import { atlasRoster } from './atlas.js'
import { renderControls, control } from './encounter-controls.js'
import { icon } from './icons.js'

const esc = (s) => String(s ?? '').replace(/[<>&"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const roles = { pc: 'Player', npc: 'NPC', monster: 'Creature' }
const action = (key, body, id = '', cls = '', hint = '') =>
  '<button type="button" class="' +
  cls +
  '" data-enc="' +
  key +
  '" data-id="' +
  esc(id) +
  '"' +
  (hint ? ' aria-label="' + esc(hint) + '" title="' + esc(hint) + '"' : '') +
  '>' +
  body +
  '</button>'
const select = (key, options, current, title) =>
  '<select aria-label="' +
  esc(title) +
  '" data-option="' +
  key +
  '">' +
  options
    .map((q) => {
      const [v, t] = Array.isArray(q) ? q : [q, q]
      return (
        '<option value="' + esc(v) + '"' + (v === current ? ' selected' : '') + '>' + esc(t) + '</option>'
      )
    })
    .join('') +
  '</select>'
const bar = (...items) => '<div class="enc-row">' + items.join('') + '</div>'
const label = (title, body) => '<label class="enc-field">' + esc(title) + body + '</label>'
const hint = (s) => '<small class="enc-hint">' + esc(s) + '</small>'
const input = (id, placeholder, type = 'text', value = '') =>
  '<input id="enc-' +
  id +
  '" aria-label="' +
  esc(placeholder) +
  '" placeholder="' +
  esc(placeholder) +
  '" maxlength="50" type="' +
  type +
  '" value="' +
  esc(value) +
  '">'
const rowIndex = (rows) => new Map(rows.map((r) => [r.id, r]))
const historyKey = 'tableveil.encounter.v1'
const directions = [
  ['auto', 'Auto dock'],
  ['top', 'Top'],
  ['left', 'Left'],
  ['right', 'Right'],
  ['bottom', 'Bottom'],
]
const statuses = [
  'Alert',
  'Prone',
  'Flying',
  'Swimming',
  'Invisible',
  'Unconscious',
  'Dead',
  'Mounted',
  'Stunned',
  'Poisoned',
  'Concentrating',
  'Restrained',
  'Unaware',
]
const roleIcon = (i) => (i?.role === 'monster' ? 'skull' : i?.role === 'pc' ? 'shield' : 'user-round')

export class Organiser {
  constructor(api) {
    this.api = api
    this.root = document.createElement('aside')
    this.root.id = 'encounter'
    this.root.hidden = true
    this.root.setAttribute('aria-label', 'Encounter organiser')
    document.getElementById('app').append(this.root)
    this.prefs = { dock: 'auto', notify: false, auto: false }
    try {
      Object.assign(this.prefs, JSON.parse(localStorage.getItem(historyKey) || '{}'))
    } catch {}
    this.reset()
    matchMedia('(orientation: landscape)').addEventListener('change', () => {
      if (this.level === 1) this.redraw(true)
    })
    const r = this.root
    r.addEventListener('click', (e) => {
      const b = e.target.closest('button')
      if (!b || !r.contains(b)) return
      e.stopPropagation()
      if (this.ignoreUntil > performance.now()) return
      if (b.dataset.control) return this.actorControl(b)
      if (b.dataset.enc) this.run(b.dataset.enc, b.dataset.id)
    })
    r.addEventListener('change', (e) => {
      e.stopPropagation()
      if (e.target.dataset.control) return this.actorControl(e.target)
      if (e.target.id === 'enc-score')
        return this.send('score', { id: this.chosen, value: e.target.valueAsNumber })
      if (e.target.id === 'enc-radius') {
        this.radius = Math.min(500, Math.max(1, e.target.valueAsNumber || 10))
        this.redraw(true)
        return
      }
      if (e.target.dataset.option) this.option(e.target.dataset.option, e.target.value)
    })
    r.addEventListener('input', (e) => {
      e.stopPropagation()
      if (e.target.id === 'enc-search') {
        const at = e.target.selectionStart
        this.query = e.target.value
        this.page = 0
        this.redraw(true)
        const n = r.querySelector('#enc-search')
        n?.focus({ preventScroll: true })
        n?.setSelectionRange(at, at)
      }
    })
    r.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.run('fold')
        e.preventDefault()
      }
      e.stopPropagation()
    })
    r.addEventListener('contextmenu', (e) => {
      if (!e.target.closest('input,select')) e.preventDefault()
    })
    r.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('[data-enc=tile],[data-enc=reorder]')
      if (!el) return
      const { id, enc } = el.dataset
      const drag = enc === 'reorder'
      if (drag) {
        el.setPointerCapture(e.pointerId)
        e.preventDefault()
      }
      this.gesture = { x: e.clientX, y: e.clientY, id, drag, el }
      if (!drag)
        this.hold = setTimeout(() => {
          this.ignoreUntil = performance.now() + 450
          this.gesture = null
          this.run('detail', id)
        }, 480)
    })
    r.addEventListener('pointermove', (e) => {
      const g = this.gesture
      if (!g) return
      if (g.drag) {
        e.preventDefault()
        const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.enc-item')
        r.querySelector('.enc-over')?.classList.remove('enc-over')
        if (target) {
          target.classList.add('enc-over')
          g.target = target.dataset.actor
        }
        if (this.body) {
          const rect = this.body.getBoundingClientRect()
          this.body.scrollTop += e.clientY > rect.bottom - 35 ? 12 : e.clientY < rect.top + 35 ? -12 : 0
        }
      } else if (Math.hypot(g.x - e.clientX, g.y - e.clientY) > 8) this.cancel()
    })
    r.addEventListener('pointerup', () => {
      const g = this.gesture
      this.cancel()
      if (g?.drag && g.target && g.target !== g.id) this.send('reorder', { id: g.id, value: g.target })
    })
    r.addEventListener('pointercancel', () => this.cancel())
  }
  get body() {
    return this.root.querySelector('.enc-body')
  }
  cancel() {
    clearTimeout(this.hold)
    this.gesture = null
    this.root.querySelector('.enc-over')?.classList.remove('enc-over')
  }
  reset() {
    this.cancel()
    this.level = 0
    this.tab = 'list'
    this.filter = 'all'
    this.query = ''
    this.chosen = null
    this.lastMap = null
    this.recent = []
    this.picked = new Set()
    this.eye = ''
    this.follow = null
    this.position = null
    this.back = null
    this.previousTurn = null
    this.notifyAt = null
    this.html = ''
    this.root.replaceChildren()
    this.root.hidden = true
    this.key = null
    this.stop?.()
  }
  save() {
    try {
      localStorage.setItem(historyKey, JSON.stringify(this.prefs))
    } catch {}
  }
  sync() {
    const c = this.api.context()
    this.context = c
    const { base, shown, rendered, session, role, party, dm, host, restricted, disabled } = c
    const key = [base.id, role, restricted, restricted ? party : '', session.assigned].join('/')
    if (key !== this.key) {
      this.reset()
      this.key = key
    }
    if (disabled) {
      this.root.hidden = true
      return {}
    }
    const raw = host ? hostedEncounter(base) : session.encounter
    let e = raw
    if (dm && restricted)
      e = encounterProjection({ ...base, encounter: raw }, shown, this.api.get, { role: 'table' }, party)
    this.e = e || encounterState({})
    const f = this.e
    this.dm = dm && !restricted
    this.edit = this.dm && !c.frozen && this.api.can('move') && this.api.can('publish')
    this.host = this.edit && host
    this.playable = role === 'player' && !!session.assigned && !c.frozen
    const live = f.live && new Set(f.live)
    const visible = shown.items.filter((i) => Object.hasOwn(roles, i.role) && (!live || live.has(i.id)))
    this.visible = rowIndex(visible)
    const actors = this.dm
      ? atlasRoster(rendered, base)
      : [...visible, ...(f.known || []).map((i) => ({ ...i, remembered: true }))]
    this.rows = rowIndex(actors)
    this.order = f.order.filter((id) => this.rows.has(id))
    this.orderSet = new Set(this.order)
    this.groups = rowIndex(f.groups || [])
    this.scores = rowIndex(f.scores || [])
    this.tags = f.status || []
    this.next = nextActor({ ...f, order: this.order })
    if (!this.rows.has(this.chosen)) this.chosen = null
    if (this.follow && !this.rows.has(this.follow)) this.follow = null
    this.recent = this.recent.filter((id) => this.rows.has(id))
    this.picked = new Set([...this.picked].filter((id) => this.rows.has(id)))
    if (!this.rows.has(this.eye)) this.eye = ''
    const nameCounts = new Map(),
      indices = new Map()
    this.names = new Map()
    for (const i of actors) {
      const n = this.api.nameOf(i)
      nameCounts.set(n, (nameCounts.get(n) || 0) + 1)
    }
    for (const i of actors) {
      const n = this.api.nameOf(i),
        j = (indices.get(n) || 0) + 1
      indices.set(n, j)
      this.names.set(i.id, nameCounts.get(n) > 1 ? n + ' ' + j : n)
    }
    if (c.mapId !== this.lastMap && this.rows.has(c.mapId)) this.choose(c.mapId, true)
    this.lastMap = c.mapId
    if (this.previousTurn !== f.current && f.running) {
      if (this.previousTurn && this.prefs.notify && session.assigned && session.assigned === f.current) {
        this.api.note('Your turn')
        navigator.vibrate?.(70)
      }
      if (this.prefs.auto) this.follow = f.current
    }
    this.previousTurn = f.current
    const anchor = this.visible.get(this.follow)
    if (anchor && !c.frozen) {
      const pos = [anchor.id, anchor.x, anchor.y, anchor.z].join('|')
      if (this.position !== pos) {
        this.position = pos
        requestAnimationFrame(() => {
          if (
            this.follow === anchor.id &&
            this.visible.has(anchor.id) &&
            this.position === pos &&
            !this.api.context().disabled
          )
            this.api.follow(this.visible.get(anchor.id))
        })
      }
    } else this.follow = null
    const shownId = (id) => (this.visible.has(id) ? id : null)
    return {
      selected: shownId(this.chosen),
      current: shownId(f.current),
      next: shownId(this.next),
      mine: shownId(session.assigned),
    }
  }
  choose(id, fromMap = false) {
    this.chosenFromMap = fromMap
    if (this.chosen && this.chosen !== id)
      this.recent = [this.chosen, ...this.recent.filter((k) => k !== this.chosen)].slice(0, 8)
    this.chosen = id
  }
  send(op, extra = {}) {
    const { session, base } = this.context
    if (this.context.frozen || (!this.edit && !(op === 'ready' && this.playable))) return
    const packet = { op, wid: base.id, v: this.e.v, ticket: this.e.ticket, ...extra }
    if (!session.encounterCommand(packet)) return
    this.redraw(true)
  }
  actorControl(el) {
    const c = this.api.context()
    if (!this.dm || c.disabled || c.restricted || c.frozen || !this.api.can('move')) return
    control(el.dataset.control, el, this.rows.get(this.chosen), c.rendered, {
      ...this.api,
      redraw: () => this.redraw(true),
    })
  }
  name(id) {
    return this.names.get(id) || ''
  }
  portrait(i) {
    return (
      '<span class="enc-face ' +
      (i?.role || '') +
      '">' +
      icon(roleIcon(i), 17) +
      (i?.asset ? '<img loading="lazy" alt="" data-asset="' + esc(i.id) + '">' : '') +
      '</span>'
    )
  }
  statuses(id, editable = false) {
    return this.tags
      .filter((t) => t.id === id)
      .map((t) => {
        const text = esc(t.value) + (t.rounds ? ' · ' + t.rounds : '') + (this.dm && !t.public ? ' ◈' : '')
        return editable
          ? action('untag', text + ' ×', t.value, 'enc-tag ' + esc(t.color))
          : '<span class="enc-tag ' + esc(t.color) + '">' + text + '</span>'
      })
      .join('')
  }
  status(id) {
    const e = this.e
    if (!e.running) return ''
    return id === e.current
      ? e.ready
        ? 'Ready'
        : 'Current'
      : e.held.includes(id)
        ? 'Held'
        : e.done.includes(id)
          ? 'Done'
          : id === this.next
            ? 'Next'
            : this.orderSet.has(id)
              ? 'Pending'
              : ''
  }
  flag(id) {
    const f = this.status(id)
    return f ? '<span class="enc-flag ' + f + '">' + f + '</span>' : ''
  }
  tile(id) {
    const i = this.rows.get(id)
    if (!i) return ''
    return action(
      'tile',
      this.portrait(i) + '<span>' + esc(this.name(id)) + '</span>' + this.flag(id),
      id,
      'enc-tile' + (this.chosen === id ? ' chosen' : '') + (id === this.e.current ? ' now' : ''),
      this.name(id) + (i.remembered ? ' · Remembered' : ''),
    )
  }
  compact() {
    const f = this.e,
      selected = this.rows.get(this.chosen),
      current = this.rows.get(f.current),
      next = this.rows.get(this.next)
    const mini = (row, label) =>
      row
        ? '<span class="enc-mini">' +
          this.portrait(row) +
          '<span><small>' +
          label +
          '</small><b>' +
          esc(this.name(row.id)) +
          '</b></span></span>'
        : ''
    const now = current
      ? mini(current, f.ready ? 'Ready' : 'Now')
      : '<b>' + (this.dm && f.held.length ? 'Held' : 'Waiting for DM') + '</b>'
    if (!this.level) {
      const overview = f.running
        ? '<strong>' +
          (f.paused ? 'Ⅱ' : 'R' + f.round) +
          '</strong>' +
          (selected && selected !== current ? mini(selected, 'Picked') : '') +
          now +
          mini(next, 'Next')
        : selected
          ? mini(selected, 'Picked')
          : '<b>Encounter</b>'
      return action(
        'open',
        icon('rows-3', 17) + overview + icon('chevron-down', 14),
        '',
        'enc-toggle',
        'Open encounter organiser',
      )
    }
    const ids = f.running ? this.order : this.order.length ? this.order : [...this.rows.keys()]
    const heading = f.running ? 'R' + f.round : this.dm ? 'Manage' : 'List'
    const ready =
      this.playable &&
      f.running &&
      !f.paused &&
      f.current === this.context.session.assigned &&
      f.mode !== 'dm' &&
      !f.ready
    return (
      action(
        'expand',
        icon('rows-3', 16) + '<small>' + heading + '</small>',
        '',
        'enc-tool',
        'Expand encounter organiser',
      ) +
      '<div class="enc-strip">' +
      (ids.length ? ids.map((id) => this.tile(id)).join('') : hint('No known participants')) +
      '</div>' +
      (ready
        ? action('ready', f.mode === 'player' ? 'End' : 'Ready', '', 'enc-tool enc-gold', 'Finish my turn')
        : '') +
      (this.edit && f.running && !f.paused && current
        ? action(
            'advance',
            icon('play', 15) + '<small>Next</small>',
            '',
            'enc-tool enc-gold',
            'Complete current turn',
          )
        : '') +
      action('fold', icon('x', 16), '', 'enc-tool', 'Collapse encounter organiser')
    )
  }
  matches(i) {
    const id = i.id
    if (this.query && !this.name(id).toLowerCase().includes(this.query.toLowerCase())) return false
    switch (this.filter) {
      case 'all':
        return true
      case 'order':
        return this.orderSet.has(id)
      case 'visible':
        return this.dm ? this.sight.has(id) : this.visible.has(id)
      case 'memory':
        return this.dm ? this.known.has(id) : i.remembered
      case 'unknown':
        return !this.known.has(id) && !this.sight.has(id)
      case 'hidden':
        return i.hidden || i.private || i.invisible
      case 'pending':
        return this.orderSet.has(id) && !this.e.done.includes(id)
      case 'done':
        return this.e.done.includes(id)
      case 'near': {
        const target = this.rows.get(this.chosen)
        return target && Math.hypot(i.x - target.x, i.z - target.z) <= this.radius
      }
      default:
        return this.filter === i.role
    }
  }
  findVisible() {
    if (!this.dm) return
    this.known = new Set(this.e.seen.filter((t) => !this.eye || this.eye === t.pc).map((t) => t.id))
    for (const t of this.e.rules)
      if (!t.pc || !this.eye || this.eye === t.pc) {
        if (t.value === 'reveal') this.known.add(t.id)
        else if (!t.pc || this.eye) this.known.delete(t.id)
      }
    this.sight = new Set()
    if (['visible', 'unknown'].includes(this.filter)) this.sight = this.api.visible(this.eye)
  }
  eyeChoice() {
    return select(
      'eye',
      [
        ['', 'Everyone'],
        ...[...this.rows.values()]
          .filter((i) => i.role === 'pc' && !i.private && !i.hidden)
          .map((i) => [i.id, this.name(i.id)]),
      ],
      this.eye,
      'Player knowledge',
    )
  }
  list() {
    const f = this.e
    this.findVisible()
    this.radius ??= 10
    const candidates = [...this.order, ...[...this.rows.keys()].filter((id) => !this.orderSet.has(id))]
      .map((id) => this.rows.get(id))
      .filter((i) => this.matches(i))
    this.candidates = candidates.map((i) => i.id)
    const filters = [
      ['all', 'All'],
      ['order', 'Participants'],
      ['pc', 'Players'],
      ['monster', 'Creatures'],
      ['npc', 'NPCs'],
      ['visible', 'Visible now'],
      ['memory', 'Seen before'],
      ['pending', 'Pending'],
      ['done', 'Completed'],
    ]
    if (this.dm) filters.push(['unknown', 'Unseen'], ['hidden', 'Hidden'], ['near', 'Near selected'])
    const filter = bar(
      input('search', 'Search characters', 'search', this.query),
      select('filter', filters, this.filter, 'Filter encounter'),
    )
    const extra =
      this.dm && ['memory', 'unknown', 'visible'].includes(this.filter)
        ? bar(this.eyeChoice())
        : this.filter === 'near'
          ? label('Radius in grids', input('radius', 'Grids', 'number', this.radius))
          : ''
    const keys = [...this.picked]
    const ordered = new Set(this.order)
    const bulk = this.edit
      ? bar(
          action('check', keys.length ? 'Clear ' + keys.length : 'Select results'),
          action('add', keys.length ? 'Add selected' : 'Add results', '', 'enc-gold'),
          action('start', f.running ? 'Turns' : 'Start'),
        )
      : ''
    const multi =
      this.edit && keys.length
        ? bar(input('group', 'Group name'), action('group', 'Group'), action('groupMove', 'Move')) +
          bar(
            this.eyeChoice(),
            action('bulkRule', 'Reveal', 'reveal'),
            action('bulkRule', 'Conceal', 'conceal'),
          )
        : ''
    const page = Math.min(Math.max(0, this.page || 0), Math.max(0, Math.ceil(candidates.length / 40) - 1))
    this.page = page
    const pages =
      candidates.length > 40
        ? bar(
            page ? action('prev', 'Back') : '',
            hint(
              1 + page * 40 + '–' + Math.min(candidates.length, 40 + page * 40) + ' / ' + candidates.length,
            ),
            candidates.length > 40 + page * 40 ? action('more', 'More') : '',
          )
        : ''
    const list = candidates
      .slice(page * 40, page * 40 + 40)
      .map((i) => {
        const id = i.id,
          here = ordered.has(id)
        const sub = [
          i.remembered ? 'Out of sight' : roles[i.role],
          i.hidden ? 'Hidden' : i.private ? 'Private' : i.invisible ? 'Invisible' : '',
          this.groups.get(id)?.value,
          this.scores.get(id)?.value,
        ]
          .filter((v) => v || v === 0)
          .map(esc)
          .join(' · ')
        const mark = this.picked.has(id)
        const edit = this.edit
          ? action(
              'pick',
              mark ? icon('check', 16) : '<span class="enc-box"></span>',
              id,
              'enc-small' + (mark ? ' chosen' : ''),
              'Select ' + this.name(id),
            )
          : ''
        const pos =
          here && this.edit
            ? action('reorder', '≡', id, 'enc-drag', 'Drag to reorder')
            : this.edit
              ? action('include', '+', id, 'enc-small', 'Add to order')
              : ''
        const focus = i.remembered
          ? ''
          : action('focus', icon('focus', 16), id, 'enc-small', 'Focus ' + this.name(id))
        return (
          '<div data-actor="' +
          esc(id) +
          '" class="enc-item' +
          (this.chosen === id ? ' chosen' : '') +
          (f.current === id ? ' now' : '') +
          '">' +
          edit +
          action(
            'detail',
            this.portrait(i) +
              '<span><b>' +
              esc(this.name(id)) +
              '</b><small>' +
              sub +
              '</small>' +
              this.statuses(id) +
              '</span>',
            id,
            'enc-name',
          ) +
          this.flag(id) +
          focus +
          pos +
          '</div>'
        )
      })
      .join('')
    return (
      filter +
      extra +
      bulk +
      multi +
      pages +
      (list || hint('No matching participants.')) +
      (this.edit ? hint('Tap a name for details. Drag ≡ to reorder. Filters only affect this list.') : '')
    )
  }
  details() {
    const i = this.rows.get(this.chosen),
      s = this.e
    if (!i) return hint('Choose a character in the list.')
    const id = i.id,
      k = this.order.indexOf(id)
    const head =
      '<div class="enc-detail">' +
      this.portrait(i) +
      '<b>' +
      esc(this.name(id)) +
      '</b>' +
      this.flag(id) +
      '</div>'
    const back = this.back ? action('back', 'Return') : ''
    const go = i.remembered
      ? hint('Previously encountered · live location unavailable.')
      : bar(
          action('focus', 'Focus', id, 'enc-gold'),
          action('follow', this.follow === id ? 'Stop following' : 'Follow', id),
          back,
        )
    const tags = '<div class="enc-tags">' + this.statuses(id, this.edit) + '</div>'
    const nav = this.edit
      ? bar(
          k < 0 ? action('include', 'Join order', id) : action('remove', 'Leave order', id),
          s.running && k >= 0 && s.current !== id
            ? action('jump', s.held.includes(id) ? 'Resume' : 'Make current', id, 'enc-gold')
            : '',
          k > 0 ? action('up', '↑', id) : '',
          k >= 0 && k < this.order.length - 1 ? action('down', '↓', id) : '',
        )
      : ''
    const tools = this.dm && !this.context.frozen ? renderControls(i, this.context.rendered, this.api) : ''
    if (!this.edit) return head + go + tools + tags
    const group = this.groups.get(id)?.value || ''
    const manage = bar(
      label('Initiative', input('score', 'Score', 'number', this.scores.get(id)?.value ?? 0)),
      label('Group', input('group', 'Group name', 'text', group)),
      action('group', 'Apply group', id),
    )
    const rule =
      s.rules.find((t) => t.id === id && t.pc === this.eye) || s.rules.find((t) => t.id === id && !t.pc)
    const seen = s.seen
      .filter((t) => t.id === id && (!this.eye || t.pc === this.eye))
      .map((t) => this.name(t.pc))
      .filter(Boolean)
    const know =
      '<h3>Discovery</h3>' +
      bar(this.eyeChoice(), hint(rule ? rule.value : 'Automatic')) +
      hint(seen.length ? 'Seen by ' + seen.join(', ') : 'No sighting recorded') +
      bar(
        ...['auto', 'reveal', 'conceal', 'forget'].map((v) =>
          action('rule', v[0].toUpperCase() + v.slice(1), v, rule?.value === v ? 'chosen' : ''),
        ),
      ) +
      hint(
        'Reveal shares a name. Conceal removes the organiser entry. Forget clears memory until rediscovery. Map sight stays separate.',
      )
    const tagsEdit =
      '<h3>Status</h3>' +
      tags +
      bar(input('tag', 'New status'), select('tag', [['', 'Presets'], ...statuses], '', 'Status preset')) +
      bar(
        select('color', ['mint', 'gold', 'rose', 'sky'], 'mint', 'Badge colour'),
        input('rounds', 'Rounds', 'number'),
        select(
          'who',
          [
            ['dm', 'DM only'],
            ['public', 'Public'],
          ],
          'dm',
          'Badge visibility',
        ),
        action('tag', 'Add'),
      ) +
      hint('Leave rounds empty to keep the status. A diamond means DM only.')
    return head + go + tools + nav + manage + know + tagsEdit
  }
  turns() {
    const s = this.e
    const current = this.rows.get(s.current),
      next = this.rows.get(this.next)
    const line = (i) => (i ? action('detail', this.portrait(i) + esc(this.name(i.id)), i.id) : hint('—'))
    const header = s.running
      ? '<h3>Round ' +
        s.round +
        (s.paused ? ' · Paused' : '') +
        (s.ready ? ' · Player ready' : '') +
        '</h3>' +
        (current
          ? bar(label('Current', line(current)), label('Next', line(next)))
          : hint(this.dm && s.held.length ? 'Resume a held turn or begin a new round.' : 'Waiting for DM'))
      : hint(this.order.length + ' in order · tracking off')
    if (!this.edit) return header
    const grp = this.groups.get(s.current)?.value
    const main = s.running
      ? bar(action('pause', s.paused ? 'Resume' : 'Pause'), action('end', 'End encounter')) +
        (!s.paused
          ? (current
              ? bar(
                  action('previous', 'Previous'),
                  action('advance', s.ready ? 'Approve' : 'Complete turn', '', 'enc-gold'),
                  action('skip', 'Skip'),
                  action('hold', 'Hold'),
                )
              : '') +
            bar(grp ? action('completeGroup', 'Complete ' + esc(grp)) : '', action('round', 'New round')) +
            (s.held.length
              ? bar(...s.held.map((id) => action('jump', 'Resume ' + esc(this.name(id)), id)))
              : '')
          : '')
      : bar(
          action('addEveryone', 'Add all'),
          action('start', 'Start encounter', '', 'enc-gold'),
          action('clear', 'Clear'),
        )
    const h = encounterHistory(this.context.base)
    const order = label(
      'Arrange turns',
      select(
        'sort',
        [
          ['', 'Manual order'],
          ['initiative', 'Highest initiative first'],
          ['alphabet', 'Alphabetical'],
          ['group', 'By group'],
          ['players', 'Players first'],
          ['creatures', 'Creatures first'],
          ['reverse', 'Reverse order'],
          ['random', 'Shuffle'],
        ],
        '',
        'Arrange turns',
      ),
    )
    const mode = label(
      'Completion',
      select(
        'mode',
        [
          ['dm', 'DM controlled'],
          ['ready', 'DM approval'],
          ['player', 'Player ends turn'],
        ],
        s.mode,
        'Completion',
      ),
    )
    const presets = this.host
      ? '<h3>Saved orders</h3>' +
        bar(input('save', 'Encounter name'), action('save', 'Save')) +
        s.presets
          .map((t) =>
            bar(
              hint(t.name),
              !s.running ? action('load', 'Load', t.name) : '',
              action('forgetPreset', 'Delete', t.name),
            ),
          )
          .join('') +
        hint('Saved orders include groups and initiative. End the current encounter to load one.')
      : ''
    return (
      header +
      main +
      bar(order, mode) +
      (this.host
        ? bar(
            h?.undo.length ? action('undo', 'Undo encounter') : '',
            h?.redo.length ? action('redo', 'Redo encounter') : '',
          )
        : '') +
      presets +
      (s.log.length
        ? '<h3>Recent actions</h3>' +
          s.log
            .slice(0, 20)
            .map((t) => hint('Round ' + t.round + ' · ' + t.text))
            .join('')
        : '')
    )
  }
  drawer() {
    const active = this.tab
    const tab = (k, t) => action('tab', t, k, k === active ? 'chosen' : '')
    const prefs = bar(
      label('Dock', select('dock', directions, this.prefs.dock, 'Dock')),
      action('auto', 'Follow turns', '', this.prefs.auto ? 'chosen' : ''),
      this.playable ? action('notify', 'Vibrate', '', this.prefs.notify ? 'chosen' : '') : '',
    )
    const recent = bar(...this.recent.map((id) => action('detail', esc(this.name(id)), id)))
    const options =
      prefs +
      hint('Select a portrait to highlight. Double tap to focus. Hold for details.') +
      (this.recent.length ? '<h3>Recent selections</h3>' + recent : '')
    const title =
      '<div class="enc-head"><h2>Encounter</h2>' +
      action('compact', 'Strip') +
      action('fold', icon('x', 18), '', '', 'Close organiser') +
      '</div>'
    return (
      title +
      bar(
        tab('list', 'List'),
        tab('detail', 'Selected'),
        tab('turns', 'Turns'),
        tab('settings', icon('settings-2', 17)),
      ) +
      '<section class="enc-body">' +
      (active === 'list'
        ? this.list()
        : active === 'detail'
          ? this.details()
          : active === 'turns'
            ? this.turns()
            : options) +
      '</section>'
    )
  }
  redraw(force = false) {
    const r = this.root,
      c = this.context
    if (!c || c.disabled || this.api.context().covered || this.api.context().disabled) {
      r.hidden = true
      return
    }
    r.hidden = false
    const kind = this.level === 2 ? 'drawer' : this.level === 1 ? 'bar' : 'chip'
    r.className =
      'enc-' +
      kind +
      ' enc-' +
      (this.prefs.dock === 'auto' && kind === 'bar' && innerWidth > innerHeight ? 'side' : this.prefs.dock) +
      (c.dm && !c.display ? ' enc-dm' : '') +
      (this.e.running ? ' enc-running' : '')
    const html = this.level === 2 ? this.drawer() : this.compact()
    const epoch = c.epoch
    if (!force && this.html === html && epoch === this.epoch) return
    if (
      !force &&
      this.dm &&
      r.contains(document.activeElement) &&
      document.activeElement?.matches('input,select') &&
      this.focusId === this.chosen &&
      this.lock === this.edit
    )
      return
    this.html = html
    this.epoch = epoch
    this.focusId = this.chosen
    this.lock = this.edit
    const pos = this.body?.scrollTop || 0,
      strip = r.querySelector('.enc-strip')
    this.stop?.()
    r.innerHTML = html
    if (this.body && this.oldTab === this.tab) this.body.scrollTop = pos
    this.oldTab = this.tab
    const newStrip = r.querySelector('.enc-strip')
    if (newStrip && strip) {
      newStrip.scrollTop = strip.scrollTop
      newStrip.scrollLeft = strip.scrollLeft
    }
    if (newStrip && this.displayTurn !== this.e.current) {
      this.displayTurn = this.e.current
      newStrip.querySelector('.now')?.scrollIntoView({ block: 'nearest', inline: 'center' })
    }
    if (!r.querySelector('img[data-asset]') || c.quality === 'ultra') return
    import('./thumbs.js').then((m) => {
      if (r.hidden || this.html !== html || this.api.context().covered) return
      this.stop = m.thumbnails(
        r,
        (key) => {
          const i = this.rows.get(key)
          if (!i) return this.api.get(key)
          const d = this.api.get(i.asset, i.pin)
          if (d)
            return {
              ...d,
              id: key,
              rev: JSON.stringify([
                d.id,
                d.rev,
                i.color,
                i.hair,
                i.skin,
                i.armour,
                i.weapon,
                i.pose,
                i.head,
                i.face,
                i.body,
                i.accent,
              ]),
              encounterInstance: i,
            }
        },
        epoch,
        'encounter',
      )
    })
  }
  val(k) {
    return this.root.querySelector('#enc-' + k)?.value || ''
  }
  ids() {
    return [...this.picked]
  }
  option(key, val) {
    if (key === 'tag') {
      this.root.querySelector('#enc-tag').value = val
      return
    }
    if (key === 'sort' || key === 'mode') {
      if (val) this.send(key, { value: val })
      return
    }
    if (key === 'dock') {
      this.prefs.dock = val
      this.save()
    }
    if (key === 'filter') {
      this.filter = val
      this.page = 0
    }
    if (key === 'eye') this.eye = val
    this.redraw(true)
  }
  stopFollowing() {
    this.follow = null
    this.position = null
    this.redraw()
  }
  focus(i) {
    if (!i || i.remembered) return
    this.level = 0
    this.back = this.api.snap()
    this.redraw(true)
    this.api.focus(i)
  }
  run(op, id) {
    const i = this.rows.get(id),
      a = this.api,
      c = this.context,
      s = this.e
    if (c.disabled || this.api.context().disabled) return
    switch (op) {
      case 'fold':
        this.level = 0
        break
      case 'open':
        this.level = 1
        this.displayTurn = null
        break
      case 'compact':
        this.level = 1
        break
      case 'expand':
        this.level = 2
        this.tab = 'list'
        break
      case 'tab':
        this.tab = id
        break
      case 'prev':
        this.page--
        break
      case 'more':
        this.page++
        break
      case 'auto':
      case 'notify':
        this.prefs[op] = !this.prefs[op]
        if (op === 'auto') this.follow = this.prefs.auto ? s.current : null
        this.save()
        a.mark()
        break
      case 'tile':
        if (!i) return
        if (this.tapped?.id === id && performance.now() - this.tapped.time < 350) {
          this.tapped = null
          return this.focus(i)
        }
        this.tapped = { time: performance.now(), id }
        this.choose(this.chosen === id ? null : id)
        a.mark()
        break
      case 'detail':
        if (i) {
          this.choose(id)
          this.level = 2
          this.tab = 'detail'
          a.mark()
          if (this.body) this.body.scrollTop = 0
        }
        break
      case 'focus':
        this.choose(id)
        a.mark()
        return this.focus(i)
      case 'follow':
        this.follow = this.follow === id ? null : id
        this.position = null
        if (this.follow) return this.focus(i)
        a.release()
        break
      case 'back':
        if (this.back) {
          this.level = 0
          a.restore(this.back)
          this.back = null
          this.follow = null
        }
        break
      case 'pick':
        if (this.picked.has(id)) this.picked.delete(id)
        else this.picked.add(id)
        break
      case 'check':
        this.picked = this.picked.size ? new Set() : new Set(this.candidates)
        break
      case 'add':
      case 'addEveryone': {
        const ids =
          op === 'addEveryone' ? [...this.rows.keys()] : this.picked.size ? this.ids() : this.candidates
        this.picked.clear()
        this.filter = 'order'
        this.query = ''
        this.send('add', { ids })
        break
      }
      case 'include':
        return this.send('add', { ids: [id] })
      case 'start':
        if (!this.order.length) return a.note('Add characters to the order first.')
        this.tab = 'turns'
        if (s.running) return this.redraw(true)
        return this.send('start')
      case 'bulkRule':
        return this.send('rule', { value: id, ids: this.ids(), pc: this.eye || null })
      case 'rule':
        return this.send('rule', { value: id, ids: [this.chosen], pc: this.eye || null })
      case 'group':
        return this.send('group', { value: this.val('group'), ids: id ? [id] : this.ids() })
      case 'groupMove':
        this.level = 0
        this.redraw()
        return a.groupMove(this.ids())
      case 'untag':
        return this.send('untag', { id: this.chosen, value: id })
      case 'tag': {
        const opt = (k) => this.root.querySelector('[data-option="' + k + '"]').value
        if (!this.val('tag')) return a.note('Choose a status or enter a name.')
        return this.send('tag', {
          id: this.chosen,
          value: this.val('tag'),
          public: opt('who') === 'public',
          rounds: +this.val('rounds'),
          color: opt('color'),
        })
      }
      case 'save':
        return this.send('save', { value: this.val('save') })
      case 'load':
      case 'forgetPreset':
        return this.send(op, { value: id })
      case 'up':
      case 'down':
        return this.send('reorder', {
          id,
          value: this.order[this.order.indexOf(id) + (op === 'up' ? -1 : 1)],
        })
      case 'reorder':
        return
      case 'clear':
        if (!confirm('Clear the turn order? Pieces stay on the map.')) return
        this.send(op)
        break
      default:
        return this.send(op, id ? { id } : {})
    }
    this.redraw(true)
  }
}
