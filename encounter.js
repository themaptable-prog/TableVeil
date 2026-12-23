// Encounter state lives on the host's committed world. No client sends a replacement
// order or whole state. Commands use actor IDs, and a stale advance cannot skip a turn.
import { atlasRoster } from './atlas.js'
import { sightWorld, uid } from './world.js'

const clean = (v, n = 50) =>
  typeof v === 'string'
    ? v
        .replace(/[<>\x00-\x1f]/g, '')
        .trim()
        .slice(0, n)
    : ''
const label = (i, get) => clean(i.name || get(i.asset, i.pin)?.name || 'Creature', 100)
const unique = (ids) => [...new Set(ids)]
const actor = (i) => ['pc', 'npc', 'monster'].includes(i.role)
const publicActor = (i) => actor(i) && !i.private && !i.hidden
const recorded = new WeakMap()
const empty = () => ({
  v: 0,
  mode: 'ready',
  running: false,
  round: 1,
  current: null,
  ready: false,
  paused: false,
  order: [],
  held: [],
  done: [],
  scores: [],
  groups: [],
  status: [],
  seen: [],
  rules: [],
  log: [],
  presets: [],
})
export function encounterState(w) {
  const e = w?.encounter
  if (!e && w?.demo === 'deep-mountain') {
    const order = [
      'dm-bryn',
      'dm-goblin1',
      'dm-goblin2',
      'dm-ash',
      'dm-wolf1',
      'dm-wolf2',
      'dm-guardian',
      'dm-dragon',
      'dm-sentry',
    ]
    const groups = order
      .filter((id) => /wolf|goblin/.test(id))
      .map((id) => ({ id, value: id.includes('wolf') ? 'Wolves' : 'Goblins' }))
    return { ...empty(), order, groups, presets: [{ name: 'Deep Mountain', order, groups, scores: [] }] }
  }
  if (!e || !Array.isArray(e.order) || !Array.isArray(e.seen) || !Number.isSafeInteger(e.v)) return empty()
  const s = { ...empty(), ...e }
  for (const [k, v] of Object.entries(empty())) {
    if (
      Array.isArray(v) &&
      (!Array.isArray(s[k]) ||
        s[k].some((t) =>
          ['order', 'held', 'done'].includes(k) ? typeof t !== 'string' : !t || typeof t !== 'object',
        ))
    )
      return empty()
  }
  return s
}
function resetRound(s, inc = false) {
  if (inc) {
    s.round++
    s.status = s.status
      .map((t) => (t.rounds ? { ...t, rounds: t.rounds - 1 } : t))
      .filter((t) => t.rounds !== 0)
  }
  s.held = []
  s.done = []
  s.current = s.order[0] ?? null
  s.ready = false
}
function trim(s, valid) {
  const ok = (id) => valid.has(id)
  s.order = unique(s.order.filter(ok))
  const pool = new Set(s.order)
  s.done = s.done.filter((id) => pool.has(id))
  s.held = s.held.filter((id) => pool.has(id))
  for (const key of ['scores', 'groups', 'rules', 'seen', 'status'])
    s[key] = s[key].filter((t) => ok(t.id) && (!t.pc || ok(t.pc)))
  if (!s.order.length) {
    s.running = false
    s.current = null
    s.ready = false
    s.paused = false
  }
  if (s.running && s.current && !pool.has(s.current)) {
    s.current = s.order.find((id) => !s.done.includes(id) && !s.held.includes(id)) ?? null
    s.ready = false
  }
  return s
}
export function hostedEncounter(w) {
  return trim(encounterState(w), new Set(atlasRoster(w).map((i) => i.id)))
}
export function nextActor(s, except = []) {
  if (!s.running || !s.current) return null
  const after = s.order.indexOf(s.current) + 1
  const skip = new Set([...s.done, ...s.held, s.current, ...except])
  return [...s.order.slice(after), ...s.order.slice(0, after)].find((id) => !skip.has(id)) || null
}
function complete(s, op) {
  const group = s.groups.find((t) => t.id === s.current)?.value
  const ids =
    op === 'completeGroup' && group
      ? s.groups.filter((t) => t.value === group && s.order.includes(t.id)).map((t) => t.id)
      : [s.current]
  const next = nextActor(s, ids)
  if (op === 'hold') s.held.push(s.current)
  else s.done = unique([...s.done, ...ids])
  s.held = s.held.filter((id) => !s.done.includes(id))
  s.current = next
  s.ready = false
  if (!s.current && !s.held.length) resetRound(s, true)
}
export function captureSightings(w, get) {
  if (!w || recorded.has(w)) return false
  recorded.set(w, true)
  const players = w.items.filter((i) => publicActor(i) && i.role === 'pc')
  if (!players.length || (players.length === 1 && !w.items.some((i) => publicActor(i) && i.role !== 'pc')))
    return false
  const s = encounterState(w),
    seen = new Map(s.seen.map((row) => [row.pc + '|' + row.id, row]))
  let changed = false
  for (const pc of players) {
    const scene = sightWorld(w, get, pc.id, null, 'actors')
    for (const i of scene.items) {
      if (!publicActor(i) || i.id === pc.id) continue
      const k = pc.id + '|' + i.id
      const name = label(i, get)
      if (seen.get(k)?.name !== name) {
        seen.set(k, { pc: pc.id, id: i.id, name, role: i.role })
        changed = true
      }
    }
  }
  if (changed) {
    const h = history.get(w.encounter)
    w.encounter = { ...s, seen: [...seen.values()] }
    if (h) history.set(w.encounter, h)
  }
  return changed
}
const byId = (list) => new Map(list.map((t) => [t.id, t]))
function permitted(s, ids) {
  const valid = (t) => ids.has(t.id) && (!t.pc || ids.has(t.pc))
  const result = trim({ ...s }, ids)
  if (s.current && !ids.has(s.current)) {
    result.current = null
    result.ready = false
    delete result.ticket
  }
  result.rules = s.rules.filter(valid)
  result.seen = s.seen.filter(valid)
  result.presets = []
  result.log = []
  return result
}
// For a remembered creature the client may retain the public name, never the
// live model, coordinates, statuses, or even the number of undiscovered slots.
export function encounterProjection(w, scene, get, seat, focus = 'party') {
  if (!scene || scene.id === 'lobby') return null
  const state = trim(encounterState(w), new Set(atlasRoster(w).map((i) => i.id)))
  if (seat.role === 'dm') {
    const allowed = new Set(atlasRoster(scene).map((i) => i.id))
    return permitted(state, allowed)
  }
  const pc = seat.role === 'player' ? seat.pc : focus
  const eyes = w.items
    .filter((i) => i.role === 'pc' && publicActor(i) && (pc === 'party' || i.id === pc))
    .map((i) => i.id)
  if (!eyes.length) return null
  const visible = byId(scene.items.filter(publicActor))
  const known = [],
    ids = new Set(),
    live = new Set()
  const memory = new Map(state.seen.map((t) => [t.pc + '|' + t.id, t]))
  const rules = new Map(state.rules.map((t) => [(t.pc || '') + '|' + t.id, t]))
  for (const i of atlasRoster(w)) {
    if (!publicActor(i)) continue
    const looks = visible.has(i.id)
    const records = eyes.map((p) => {
      const rule = rules.get(p + '|' + i.id) || rules.get('|' + i.id)
      if (rule?.value === 'conceal') return null
      if (looks) return { name: label(i, get), role: i.role }
      if (rule?.value === 'reveal') return rule
      return memory.get(p + '|' + i.id)
    })
    if (!records.every(Boolean)) continue
    ids.add(i.id)
    if (looks) live.add(i.id)
    else known.push({ id: i.id, name: records[0].name, role: records[0].role })
  }
  const allowed = (id) => ids.has(id)
  const current = allowed(state.current) ? state.current : null
  const order = state.order.filter(allowed)
  const result = {
    order,
    known,
    live: [...live],
    running: state.running,
    round: state.round,
    paused: state.paused,
    current,
    mode: state.mode,
    ready: !!current && state.ready,
    done: state.done.filter(allowed),
    held: state.held.filter(allowed),
    status: state.status
      .filter((t) => live.has(t.id) && t.public)
      .map(({ id, value, rounds, color }) => ({ id, value, rounds, color })),
  }
  if (current && current === seat.pc && seat.role === 'player') result.ticket = state.ticket
  return result
}

const logNames = {
  start: 'Started',
  end: 'Ended',
  hold: 'Held turn',
  advance: 'Completed',
  skip: 'Skipped',
  ready: 'Player ready',
  jump: 'Turn assigned',
  round: 'New round',
  pause: 'Pause changed',
  add: 'Added participants',
  remove: 'Removed',
  rule: 'Discovery adjusted',
  tag: 'Added status',
  untag: 'Removed status',
  completeGroup: 'Group completed',
  clear: 'Cleared order',
  group: 'Grouped',
  score: 'Initiative updated',
  reorder: 'Order adjusted',
  sort: 'Sorted',
  mode: 'Turn controls changed',
  save: 'Encounter saved',
  load: 'Encounter restored',
  forgetPreset: 'Saved order removed',
  previous: 'Returned to previous turn',
}
const history = new WeakMap()
export function changeEncounter(w, get, packet, member = null) {
  const { op, id, value, pc } = packet
  if (
    !w ||
    packet.wid !== w.id ||
    typeof op !== 'string' ||
    !Object.hasOwn({ ...logNames, undo: 1, redo: 1 }, op)
  )
    return false
  const all = atlasRoster(w)
  const rows = all.filter((i) => !member || publicActor(i))
  const actors = byId(rows)
  const valid = new Set(all.map((i) => i.id))
  const prev = trim(encounterState(w), valid)
  const s = structuredClone(prev)
  const self = member?.role === 'player'
  if (self) {
    if (
      op !== 'ready' ||
      !member.pc ||
      member.pc !== prev.current ||
      packet.ticket !== prev.ticket ||
      !prev.ticket ||
      !actors.has(member.pc) ||
      !s.running ||
      s.paused ||
      s.ready ||
      s.mode === 'dm'
    )
      return false
  } else if (
    packet.v !== s.v ||
    (member && (member.role !== 'dm' || !member.caps?.move || !member.caps?.publish))
  )
    return false
  if (id != null && !actors.has(id)) return false
  if (member && !self && s.current && !actors.has(s.current)) return false
  const h = history.get(w.encounter) || { undo: [], redo: [] }
  const allowedCommand = op === 'undo' || op === 'redo'
  if (allowedCommand) {
    if (member) return false
    const src = op === 'undo' ? h.undo : h.redo,
      dest = op === 'undo' ? h.redo : h.undo
    if (!src.length) return false
    dest.push(prev)
    w.encounter = trim({ ...src.pop(), ticket: uid(), v: prev.v + 1 }, valid)
    history.set(w.encounter, h)
    return true
  }
  const selected = unique((Array.isArray(packet.ids) ? packet.ids : []).filter((i) => actors.has(i)))
  if (
    s.paused &&
    ['hold', 'advance', 'skip', 'jump', 'completeGroup', 'previous', 'round', 'start'].includes(op)
  )
    return false
  if (
    member &&
    !self &&
    s.order.some((id) => !actors.has(id)) &&
    ['clear', 'sort', 'previous', 'completeGroup'].includes(op)
  )
    return false
  if (member && ['save', 'load', 'forgetPreset'].includes(op)) return false
  const target = actors.get(id)
  switch (op) {
    case 'add':
      if (!selected.length) return false
      s.order = unique([...s.order, ...selected])
      break
    case 'remove':
      if (!s.order.includes(id)) return false
      s.order = s.order.filter((v) => v !== id)
      trim(s, valid)
      break
    case 'clear':
      s.order = []
      trim(s, valid)
      break
    case 'start':
      if (!s.order.length || s.running) return false
      s.running = true
      s.paused = false
      s.round = 1
      resetRound(s)
      break
    case 'end':
      s.running = false
      s.paused = false
      s.current = null
      s.done = []
      s.held = []
      s.ready = false
      break
    case 'pause':
      if (!s.running) return false
      s.paused = !s.paused
      break
    case 'mode':
      if (!['dm', 'ready', 'player'].includes(value)) return false
      s.mode = value
      s.ready = false
      break
    case 'ready':
      if (!self) return false
      if (s.mode === 'player') complete(s, 'advance')
      else s.ready = true
      break
    case 'previous': {
      if (!s.running) return false
      let previous = s.done.at(-1)
      if (!previous && s.round > 1) {
        s.round--
        previous = s.order.at(-1)
        s.done = s.order.slice(0, -1)
        s.held = []
      }
      if (!previous) return false
      s.current = previous
      s.ready = false
      s.done = s.done.filter((i) => i !== previous)
      break
    }
    case 'completeGroup':
    case 'skip':
    case 'advance':
    case 'hold':
      if (!s.running || !s.current) return false
      complete(s, op)
      break
    case 'round':
      if (!s.running) return false
      resetRound(s, true)
      break
    case 'jump':
      if (!s.running || !s.order.includes(id)) return false
      s.current = id
      s.ready = false
      s.held = s.held.filter((i) => i !== id)
      s.done = s.done.filter((i) => i !== id)
      break
    case 'score':
      if (!target || !Number.isFinite(value) || Math.abs(value) > 99999) return false
      s.scores = [...s.scores.filter((t) => t.id !== id), { id, value }]
      break
    case 'group':
      if (!selected.length) return false
      s.groups = s.groups.filter((t) => !selected.includes(t.id))
      if (clean(value)) s.groups.push(...selected.map((id) => ({ id, value: clean(value) })))
      break
    case 'sort': {
      const scores = byId(s.scores),
        groups = byId(s.groups)
      const sorts = {
        initiative: (a, b) => (scores.get(b)?.value || 0) - (scores.get(a)?.value || 0),
        alphabet: (a, b) => label(actors.get(a), get).localeCompare(label(actors.get(b), get)),
        players: (a, b) => Number(actors.get(b).role === 'pc') - Number(actors.get(a).role === 'pc'),
        creatures: (a, b) => Number(actors.get(a).role === 'pc') - Number(actors.get(b).role === 'pc'),
        group: (a, b) => (groups.get(a)?.value || '').localeCompare(groups.get(b)?.value || ''),
      }
      if (value === 'reverse') s.order.reverse()
      else if (value === 'random') {
        for (let j = s.order.length - 1; j > 0; j--) {
          const k = Math.floor(Math.random() * (j + 1))
          ;[s.order[j], s.order[k]] = [s.order[k], s.order[j]]
        }
      } else if (Object.hasOwn(sorts, value)) s.order.sort(sorts[value])
      else return false
      break
    }
    case 'reorder': {
      if (!s.order.includes(id) || !actors.has(value) || !s.order.includes(value)) return false
      const index = s.order.indexOf(value)
      s.order.splice(s.order.indexOf(id), 1)
      s.order.splice(index, 0, id)
      break
    }
    case 'rule': {
      if (
        !selected.length ||
        !['auto', 'reveal', 'conceal', 'forget'].includes(value) ||
        (pc != null && actors.get(pc)?.role !== 'pc')
      )
        return false
      const retain = (t) => !selected.includes(t.id) || (pc && pc !== t.pc)
      s.rules = s.rules.filter(retain)
      if (value === 'forget') s.seen = s.seen.filter(retain)
      if (value === 'reveal' || value === 'conceal') {
        for (const i of selected) {
          const a = actors.get(i)
          s.rules.push({ id: i, pc: pc || null, value, name: label(a, get), role: a.role })
        }
      }
      break
    }
    case 'tag': {
      if (!target || !clean(value)) return false
      const rounds =
        Number.isInteger(packet.rounds) && packet.rounds > 0 ? Math.min(packet.rounds, 999) : null
      s.status = s.status.filter((t) => t.id !== id || t.value !== clean(value))
      if (s.status.filter((t) => t.id === id).length >= 20) return false
      s.status.push({
        id,
        value: clean(value),
        public: packet.public === true,
        rounds,
        color: ['mint', 'gold', 'rose', 'sky'].includes(packet.color) ? packet.color : 'mint',
      })
      break
    }
    case 'untag':
      if (!target) return false
      s.status = s.status.filter((t) => t.id !== id || t.value !== value)
      break
    case 'save':
      if (!clean(value) || !s.order.length) return false
      s.presets = [
        ...s.presets.filter((t) => t.name !== clean(value)),
        { name: clean(value), order: s.order, scores: s.scores, groups: s.groups },
      ].slice(-32)
      break
    case 'load': {
      const q = s.presets.find((t) => t.name === value)
      if (!q || !Array.isArray(q.order) || !Array.isArray(q.scores) || !Array.isArray(q.groups) || s.running)
        return false
      s.order = q.order.filter((id) => valid.has(id))
      s.scores = q.scores
      s.groups = q.groups
      s.done = []
      s.held = []
      break
    }
    case 'forgetPreset':
      s.presets = s.presets.filter((t) => t.name !== value)
      break
    default:
      return false
  }
  const name =
    target || (['hold', 'advance', 'ready', 'skip', 'completeGroup'].includes(op) && actors.get(prev.current))
  s.log = [
    { round: prev.round, text: logNames[op] + (name ? ' · ' + label(name, get) : '') },
    ...s.log,
  ].slice(0, 80)
  if (
    prev.current !== s.current ||
    prev.round !== s.round ||
    op === 'start' ||
    op === 'mode' ||
    op === 'pause'
  )
    s.ticket = uid()
  s.v++
  h.undo.push(prev)
  if (h.undo.length > 45) h.undo.shift()
  h.redo = []
  w.encounter = s
  history.set(s, h)
  return true
}
export function encounterHistory(w) {
  return history.get(w?.encounter)
}
