// Stored profiles contain overrides only. Each physical input can drive
// several axes. Positive values mean right, up, spread or wheel forward.
export const layouts = [
  ['move', 'Move'],
  ['view', 'View'],
  ['lens', 'Lens'],
]
export const axes = {
  touch: { one: 'One finger', two: 'Two fingers', three: 'Three fingers' },
  mouse: {
    left: 'Left drag',
    right: 'Right drag',
    middle: 'Middle drag',
    shift: 'Shift + drag',
    alt: 'Alt + drag',
    ctrl: 'Ctrl + drag',
  },
  pad: { padLeft: 'Click-drag', padRight: 'Right drag', scroll: 'Scroll' },
}
const travel = ['side', 'forward'],
  look = ['yaw', 'pitch'],
  orbit = ['yaw', '-pitch']
const fly = ['flight']
const defaults = {
  move: {
    one: travel,
    two: ['yaw', 'lift'],
    left: travel,
    right: look,
    padLeft: travel,
    padRight: look,
    scroll: look,
  },
  view: {
    one: look,
    two: ['side', 'pitch'],
    left: look,
    right: travel,
    padLeft: look,
    padRight: travel,
    scroll: travel,
  },
  lens: {
    one: orbit,
    two: ['yaw', 'lens'],
    left: orbit,
    right: ['-lens', 'lift'],
    padLeft: orbit,
    padRight: ['yaw', 'lens'],
    scroll: ['yaw', 'lens'],
  },
}
const keys = {
  KeyW: 'forward',
  KeyS: '-forward',
  KeyA: '-side',
  KeyD: 'side',
  ArrowUp: 'pitch',
  ArrowDown: '-pitch',
  ArrowLeft: '-yaw',
  ArrowRight: 'yaw',
  KeyJ: '-yaw',
  KeyL: 'yaw',
  KeyE: 'lift',
  KeyQ: '-lift',
  Equal: 'flight',
  Minus: '-flight',
  NumpadAdd: 'flight',
  NumpadSubtract: '-flight',
  ShiftLeft: 'fast',
  ShiftRight: 'fast',
  AltLeft: 'slow',
  AltRight: 'slow',
  Escape: 'cancel',
  KeyB: 'mode:Build',
  KeyM: 'mode:Move',
  KeyP: 'mode:Play',
  KeyG: 'grid',
  KeyF: 'home',
  Delete: 'remove',
  'Ctrl+KeyZ': 'undo',
  'Ctrl+Shift+KeyZ': 'redo',
}
export const commands = {
  cameraKey: 'Camera mode / unlock',
  lockToggle: 'Lock selection / unlock',
  cameraQuick: 'Camera shortcuts',
  top: 'Overhead',
  home: 'Frame map',
  layerKey: 'Cycle cutaway',
  grid: 'Toggle grid',
  ui: 'Toggle tools',
  'mode:Build': 'Build tools',
  'mode:Move': 'Move tools',
  'mode:Play': 'Play tools',
  undo: 'Undo',
  redo: 'Redo',
  cancel: 'Cancel tool',
  remove: 'Delete selection',
}
export const signed = (token) => (token.startsWith('-') ? -1 : 1)
export const axis = (token) => token.replace(/^-/, '')
export const digital = (id) =>
  !/^(?:one|two|three|left|right|middle|shift|ctrl|alt|padLeft|padRight|scroll|extra\d+)[XY]$/.test(id) &&
  !['wheel', 'pinch', 'padPinch'].includes(id)
export const modifier = (code) => /^(Control|Meta|Alt|Shift)(Left|Right)$/.test(code)
export function keyCode(e) {
  if (modifier(e.code)) return e.code
  return (
    (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + e.code
  )
}
export function activeKey(e, config, layout) {
  const code = keyCode(e)
  // Shift and Alt retain the normal speed modifiers with an ordinary key
  // unless the user has explicitly set (or cleared) this combination.
  if (e.ctrlKey || e.metaKey || Object.hasOwn(config.bindings, layout + '/' + code)) return code
  return e.code
}
export function actions(layout, id) {
  const locked = layout === 'lens'
  const options = locked
    ? { yaw: 'Orbit right', pitch: 'Orbit down', lift: 'Raise', flight: 'Fly closer', lens: 'Zoom in' }
    : {
        side: 'Travel right',
        forward: 'Walk forward',
        yaw: 'Turn right',
        pitch: 'Tilt up',
        lift: 'Pedestal up',
        flight: 'Fly forward',
      }
  const reverse = {
    side: 'Travel left',
    forward: 'Walk backward',
    yaw: locked ? 'Orbit left' : 'Turn left',
    pitch: locked ? 'Orbit up' : 'Tilt down',
    lift: 'Pedestal down',
    flight: locked ? 'Fly further' : 'Fly backward',
    lens: 'Zoom out',
  }
  const pairs = Object.entries(options).flatMap(([key, name]) => [
    [key, name],
    ['-' + key, reverse[key]],
  ])
  return digital(id)
    ? [...pairs, ['fast', 'Speed up'], ['slow', 'Slow down'], ...Object.entries(commands)]
    : pairs
}
function standard(layout, id) {
  const locked = layout === 'lens'
  if (digital(id)) {
    let action = keys[id]
    if (!Object.hasOwn(keys, id)) return []
    if (locked) {
      const reverse = signed(action) < 0 ? '-' : ''
      action =
        reverse +
        ({ side: 'yaw', forward: '-pitch', pitch: '-pitch', flight: 'lens' }[axis(action)] || axis(action))
      if (action.startsWith('--')) action = action.slice(2)
    }
    return [action]
  }
  if (id === 'wheel') return locked ? ['lens'] : fly
  if (id === 'pinch' || id === 'padPinch') return locked ? [] : fly
  const source = id.slice(0, -1)
  const pair =
    defaults[layout][source] ||
    {
      middle: [null, 'lift'],
      alt: [null, 'flight'],
      shift: locked ? orbit : look,
      three: locked ? [] : [null, 'lift'],
    }[source]
  const action = pair?.[id.endsWith('X') ? 0 : 1]
  return action ? [action] : []
}
export function binding(config, layout, id) {
  return config.bindings?.[layout + '/' + id] ?? standard(layout, id)
}
export function validateBindings(data) {
  const clean = {}
  for (const [name, tokens] of Object.entries(data || {})) {
    const [layout, id] = name.split('/')
    if (
      name !== layout + '/' + id ||
      !layouts.some(([k]) => k === layout) ||
      !id ||
      !/^[A-Za-z0-9+]{1,48}$/.test(id) ||
      !Array.isArray(tokens)
    )
      continue
    const valid = new Set(actions(layout, id).map(([v]) => v))
    const group = []
    for (const token of tokens) {
      if (
        valid.has(token) &&
        !group.some(
          (v) => axis(v) === axis(token) || (Object.hasOwn(commands, token) && Object.hasOwn(commands, v)),
        )
      )
        group.push(token)
    }
    if (group.length === tokens.length) clean[layout + '/' + id] = group
  }
  return clean
}
export function inputList(device, config, layout, detected) {
  const list = Object.entries(axes[device] || {}).flatMap(([id, name]) => [
    [id + 'X', name + ' · horizontal'],
    [id + 'Y', name + ' · vertical'],
  ])
  if (device === 'mouse') list.push(['wheel', 'Mouse wheel'])
  if (device === 'touch') list.push(['pinch', 'Spread / pinch'])
  if (device === 'pad') list.push(['padPinch', 'Spread / pinch'])
  const extras = Object.keys(config.bindings || {})
    .filter((k) => k.startsWith(layout + '/'))
    .map((k) => k.split('/')[1])
  if (detected) extras.push(detected)
  if (device === 'keyboard') {
    const codes = new Set([
      ...Object.keys(keys),
      ...extras.filter((k) => digital(k) && !k.startsWith('Mouse')),
    ])
    for (const id of codes) list.push([id, id.replace(/Key(?=[A-Z])/g, '').replace('Digit', '')])
  }
  if (device === 'mouse') {
    const buttons = new Set([
      3,
      4,
      ...extras.map((k) => Number(k.match(/^(?:Mouse|extra)(\d+)/)?.[1])).filter(Number.isInteger),
    ])
    for (const n of buttons) {
      const label = 'Button ' + (n + 1)
      list.push(
        ['Mouse' + n, label + ' · press'],
        ['extra' + n + 'X', label + ' · horizontal'],
        ['extra' + n + 'Y', label + ' · vertical'],
      )
    }
  }
  return list
}
