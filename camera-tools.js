import { icon } from './icons.js'
import { activeProfile, profileChoices, tapChoices } from './navigation.js'

// The single key survives HUD rebuilds. The map's mode attribute drives
// the icon even for a pin created by touch, a directory choice or a DM.
export function cameraButton(c, moveFirst) {
  const [glyph, label] =
    {
      quick: ['settings-2', 'Adjust'],
      pin: ['pin', 'Pin'],
      selection: ['focus', 'Focus'],
      top: ['compass', 'Top'],
      frame: ['frame', 'Frame'],
      level: ['compass', 'Level'],
      in: ['plus', 'In'],
      out: ['minus', 'Out'],
    }[c.tapAction] || (moveFirst ? ['camera', 'Move'] : ['eye', 'Look'])
  const pinLabel = ['smart', 'cycle', 'pin', 'swap'].includes(c.tapAction)
  const caption = tapChoices.find(([key]) => key === c.tapAction)?.[1] || 'Camera'
  const cell = (type, name, text) =>
    '<span class="' + type + '">' + icon(name, 19) + '<small>' + text + '</small></span>'
  return (
    '<button type="button" class="camera-key icon" data-a="cameraKey" aria-haspopup="dialog" title="Camera · ' +
    caption +
    ' · Hold or right-click for controls"><span class="cam-sr">Camera · </span>' +
    cell('pin-alt', glyph, label) +
    cell('release-pin', pinLabel ? 'pin' : glyph, pinLabel ? (moveFirst ? 'Orbit' : 'Lens') : label) +
    '</button>'
  )
}

// Attach to the parent because status and selection updates can replace a
// toolbar. Opening on hold must never trigger the tap action on release.
export function bindCameraKey(hud, open, selector = '.camera-key') {
  let press
  let timer
  let suppressRelease = false
  const key = (e) => e.target.closest?.(selector)
  const clear = () => {
    clearTimeout(timer)
    press = null
  }
  const show = () => {
    clear()
    suppressRelease = true
    open()
  }
  hud.addEventListener('pointerdown', (e) => {
    const b = key(e)
    if (!b || e.button !== 0) return
    clear()
    press = { id: e.pointerId, x: e.clientX, y: e.clientY }
    timer = setTimeout(() => {
      if (b.isConnected && b.getClientRects().length) show()
      else clear()
    }, 420)
  })
  window.addEventListener(
    'pointermove',
    (e) => {
      if (press && press.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12) {
        clear()
        suppressRelease = true
      }
    },
    { passive: true },
  )
  for (const event of ['pointerup', 'pointercancel'])
    window.addEventListener(
      event,
      (e) => {
        if (press && press.id === e.pointerId) clear()
      },
      true,
    )
  window.addEventListener('blur', clear)
  // Touch Chrome hit-tests the synthetic click *after* the tray opens.
  // Guard that release even if a different control now covers the key.
  // A genuine new tap always starts with another pointerdown.
  document.addEventListener(
    'pointerdown',
    () => {
      suppressRelease = false
    },
    true,
  )
  hud.addEventListener(
    'touchend',
    (e) => {
      if (suppressRelease && e.cancelable) e.preventDefault()
    },
    { passive: false },
  )
  document.addEventListener(
    'click',
    (e) => {
      if (suppressRelease && e.detail > 0) {
        suppressRelease = false
        e.preventDefault()
        e.stopPropagation()
      }
    },
    true,
  )
  hud.addEventListener('contextmenu', (e) => {
    if (!key(e)) return
    e.preventDefault()
    show()
  })
  hud.addEventListener('keydown', (e) => {
    if (key(e) && e.shiftKey && e.key === 'Enter') {
      e.preventDefault()
      show()
    }
  })
}

export function cameraTools(c, moveFirst, ui, quick = false) {
  const { btn, select, range, sub, hint } = ui
  const profile = activeProfile(c)
  const label = profile === 'portrait' ? 'Portrait' : 'Landscape'
  const slider = (key, name, min = 0.1, max = 3, step = 0.05) =>
    range('nav.' + key, name, c[key], min, max, step)
  const button = (id, glyph, name, cls = '') => btn('camDo:' + id, glyph, name, cls)
  const actions =
    '<div class="cam-actions">' +
    button('swap', 'chevrons-up-down', 'Swap', moveFirst ? '' : 'sel') +
    button('pin', 'pin', 'Pin centre', 'pin-alt') +
    button('pin', 'pin-off', 'Release', 'release-pin sel') +
    button('selection', 'focus', 'Selection') +
    button('top', 'compass', 'Overhead', 'north') +
    button('frame', 'frame', 'Frame') +
    button('level', 'rotate-ccw', 'Level roll') +
    button('in', 'plus', 'Closer') +
    button('out', 'minus', 'Further') +
    btn(quick ? 'camera' : 'cameraQuick', 'settings-2', quick ? 'Full options' : 'Shortcuts', 'green') +
    '</div>'
  const state =
    '<div class="cam-summary">' +
    '<b class="pin-alt">' +
    (moveFirst ? 'Move' : 'Look') +
    ' first</b>' +
    '<b class="release-pin">' +
    (moveFirst ? 'Orbit' : 'Roll & zoom') +
    ' first</b>' +
    '<span>' +
    label +
    ' · ' +
    (c.profile === 'auto' ? 'Auto' : 'Fixed') +
    '</span></div>'
  const horizontal =
    select('nav.profile', 'Touch preset', profileChoices, c.profile) +
    slider(profile + 'Pan', label + ' · Pan ×') +
    slider(profile + 'Orbit', label + ' · Orbit ×') +
    slider(profile + 'Truck', label + ' · Sideways ×')
  const gestures =
    slider('touchGain', 'All touch ×') +
    slider('oneGain', 'One finger ×') +
    slider('twoGain', 'Two fingers ×') +
    slider('pinchGain', 'Pinch ×') +
    (quick ? slider('padGain', 'Trackpad ×') + slider('mouseGain', 'Mouse ×') : '')
  const motion =
    slider('touchLift', 'Camera height ×') +
    slider('touchTilt', 'Tilt ×') +
    slider('touchArc', 'Vertical orbit ×') +
    slider('touchWalk', 'Walk ×') +
    slider('touchIn', 'Pinch together · fly ×') +
    slider('touchOut', 'Pinch apart · fly ×') +
    slider('touchRoll', 'Pinned roll ×') +
    slider('touchLens', 'Pinned zoom ×')
  const assignment = select('nav.tapAction', 'Camera tap', tapChoices, c.tapAction)
  if (quick) {
    const section = (name, rows, opened = false) =>
      '<details' + (opened ? ' open' : '') + '><summary>' + name + '</summary>' + rows + '</details>'
    return (
      '<div class="cam-mini">' +
      state +
      actions +
      section('Sideways sensitivity', horizontal, true) +
      section('Input strength', gestures) +
      section('Touch movements', motion) +
      section(
        'General movement',
        slider('unit', 'Grids / 100 px', 0.1, 6, 0.1) +
          slider('rotate', 'Degrees / 100 px', 2, 90, 1) +
          slider('rollGain', 'Roll ×') +
          slider('zoomGain', 'Pinned zoom ×') +
          slider('damping', 'Smoothing · ms', 0, 200, 5),
      ) +
      assignment +
      '</div>'
    )
  }
  return (
    state +
    actions +
    assignment +
    hint(
      'Tap the camera key to use this action. Hold, right-click or press Shift + Enter for shortcuts. In Cycle, three taps switch between Move, Look and Orbit around the centre.',
    ) +
    sub('Horizontal touch rates') +
    horizontal +
    hint(
      'Auto follows device orientation. Changes apply to the named preset. Fix a preset to keep the same rates when you rotate the device. Menus and zoom never scale the gestures.',
    ) +
    sub('Touch inputs') +
    select(
      'nav.moveVertical',
      'Move · two fingers up/down',
      [
        ['height', 'Camera height'],
        ['tilt', 'Tilt'],
      ],
      c.moveVertical,
    ) +
    hint(
      'Camera height lifts or lowers the view without changing its angle. This also applies to trackpad scrolling. In Look, drag one finger to pan and tilt.',
    ) +
    gestures +
    sub('Touch movements') +
    motion
  )
}
