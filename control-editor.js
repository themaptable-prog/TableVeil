import { layouts, actions, axis, binding, commands, inputList, keyCode, modifier } from './bindings.js'

const devices = [
  ['touch', 'Touch'],
  ['mouse', 'Mouse'],
  ['pad', 'Trackpad'],
  ['keyboard', 'Keyboard'],
]
const state = { layout: 'move', device: 'touch', id: 'twoY', recording: false }

export function startMapping(layout) {
  state.layout = layout
  state.detected = null
  state.recording = false
}

export function mappingPanel(config, { btn, select, hint, row, sub }) {
  const { layout, device } = state
  const inputs = inputList(device, config, layout, state.detected)
  if (!inputs.some(([key]) => key === state.id)) state.id = inputs[0][0]
  const id = state.id
  const current = binding(config, layout, id)
  const choices = actions(layout, id)
  const available = choices.filter(
    ([token]) =>
      !current.some(
        (v) => axis(v) === axis(token) || (Object.hasOwn(commands, token) && Object.hasOwn(commands, v)),
      ),
  )
  const summary = inputs.map(([key, name]) => {
    const labels = new Map(actions(layout, key))
    const assigned = binding(config, layout, key)
      .map((token) => labels.get(token))
      .join(' + ')
    return [key, name + ' · ' + (assigned || 'Unassigned')]
  })
  const labels = new Map(choices)
  let html =
    '<div class="binding-editor">' +
    select('bind.layout', 'Camera mode', layouts, layout) +
    '<div class="binding-tabs">' +
    devices.map(([key, name]) => btn('binding:' + key, '', name, device === key ? 'sel' : '')).join('') +
    '</div>' +
    select('bind.id', 'Input', summary, id)
  if (device === 'keyboard' || device === 'mouse') {
    html += btn(
      'binding:record',
      'focus',
      state.recording ? 'Cancel recording' : 'Detect key or extra button',
      state.recording ? 'gold' : '',
    )
    if (state.recording)
      html += hint(
        'Press a key, key combination or extra mouse button. Release a modifier by itself to assign it.',
      )
  }
  html +=
    sub('Assigned actions') +
    (current.length
      ? current
          .map((token, index) =>
            btn(
              'binding:drop' + index,
              'x',
              labels.get(token),
              'binding-remove',
              'Remove ' + labels.get(token),
            ),
          )
          .join('')
      : hint('Unassigned')) +
    (available.length
      ? select('bind.add', 'Add action', [['', 'Choose an action…'], ...available], '')
      : '') +
    hint(
      'Actions on one input run together. For drags, choose the action for right or up. Reverse the gesture to reverse the motion.',
    ) +
    row(btn('binding:restore', 'rotate-ccw', 'Reset input'), btn('binding:clear', 'x', 'Clear input')) +
    btn('camera', 'chevron-left', 'Camera controls', 'green') +
    '</div>'
  return html
}
export function editMapping(config, op, value, save) {
  const { layout, id } = state
  const name = layout + '/' + id
  const bindings = { ...config.bindings }
  const current = binding(config, layout, id)
  if (op === 'record') state.recording = !state.recording
  else {
    state.recording = false
    if (devices.some(([key]) => key === op)) state.device = op
    else if (op === 'layout' || op === 'id') state[op] = value
    else {
      if (op === 'restore') delete bindings[name]
      else if (op === 'clear') bindings[name] = []
      else if (op === 'add' && value) bindings[name] = [...current, value]
      else if (op.startsWith('drop')) bindings[name] = current.filter((_, i) => i !== Number(op.slice(4)))
      else return
      save(bindings)
    }
  }
}
export function detectInput(e) {
  if (!state.recording) return false
  const mouse = e.type === 'mousedown'
  if (mouse && e.button < 3) return false
  if (e.type === 'keyup' && !modifier(e.code)) return false
  e.preventDefault()
  e.stopImmediatePropagation()
  if (
    e.repeat ||
    (!mouse && (!e.code || e.code === 'Unidentified' || (modifier(e.code) && e.type === 'keydown')))
  )
    return true
  const code = mouse ? 'Mouse' + e.button : keyCode(e)
  state.device = mouse ? 'mouse' : 'keyboard'
  state.id = code
  state.recording = false
  // Inspecting a shortcut must not change how it behaves.
  state.detected = code
  return true
}
