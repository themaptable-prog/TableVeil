import { binding, axis } from './bindings.js'
import { icon } from './icons.js'
import { activeProfile, profileChoices } from './navigation.js'

// The single key survives HUD rebuilds. The map's mode attribute drives
// the icon even for a pin created by touch, a directory choice or a DM.
export function cameraButton(moveFirst) {
  const [glyph, label] = moveFirst ? ['camera', 'Move'] : ['eye', 'View']
  const cell = (type, name, text) =>
    '<span class="' + type + '">' + icon(name, 19) + '<small>' + text + '</small></span>'
  return (
    '<button type="button" class="camera-key icon" data-a="cameraKey" aria-haspopup="dialog" ' +
    'title="Switch Move / View or release Lens · Hold or right-click for controls"><span class="cam-sr">Camera · </span>' +
    cell('pin-alt', glyph, label) +
    cell('release-pin', 'lock', 'Lens') +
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
  const lift = binding(c, 'view', 'twoY').some((token) => axis(token) === 'lift')
  const actions =
    '<div class="cam-actions">' +
    button('swap', 'chevrons-up-down', 'Swap', moveFirst ? 'pin-alt' : 'pin-alt sel') +
    button('pin', 'pin', 'Lock centre', 'pin-alt') +
    button('pin', 'pin-off', 'Unlock', 'release-pin sel') +
    button('selection', 'focus', 'Selection') +
    button('top', 'compass', 'Overhead', 'north') +
    button('frame', 'frame', 'Frame') +
    button('in', 'plus', 'Closer') +
    button('out', 'minus', 'Further') +
    btn('bindings', 'settings-2', 'Map controls') +
    btn(quick ? 'camera' : 'cameraQuick', 'settings-2', quick ? 'Full options' : 'Shortcuts', 'green') +
    '</div>' +
    btn(
      'viewPedestal',
      'chevrons-up-down',
      'View · two-finger pedestal ' + (lift ? 'on' : 'off'),
      lift ? 'sel' : '',
    ) +
    (quick
      ? ''
      : hint(
          'Add height movement to a vertical two-finger slide in View. You can tilt, rise and fly together while spreading your fingers.',
        ))
  const state =
    '<div class="cam-summary">' +
    '<b class="pin-alt">' +
    (moveFirst ? 'Move' : 'View') +
    '</b><b class="release-pin">Lens</b>' +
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
    (quick
      ? slider('padGain', 'Trackpad ×') +
        slider('mouseGain', 'Mouse drag ×', 0.1, 8, 0.1) +
        slider('wheelGain', 'Mouse wheel ×', 0.1, 8, 0.1)
      : '')
  const motion =
    slider('touchTilt', 'Tilt ×') +
    slider('touchArc', 'Vertical orbit ×') +
    slider('touchWalk', 'Walk ×') +
    slider('touchIn', 'Pinch together · fly ×') +
    slider('touchOut', 'Pinch apart · fly ×') +
    slider('touchLift', 'Touch camera height ×') +
    slider('touchLens', 'Lens zoom ×')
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
          slider('zoomGain', 'Lens zoom ×') +
          slider('damping', 'Smoothing · ms', 0, 200, 5),
      ) +
      '</div>'
    )
  }
  return (
    state +
    actions +
    hint(
      'Tap the camera key to switch between Move and View. In Lens, tap to unlock and return to your previous mode. Hold, right-click or press Shift + Enter for shortcuts.',
    ) +
    sub('Horizontal touch rates') +
    horizontal +
    hint(
      'Auto follows device orientation. Changes apply to the named preset. Fix a preset to keep the same rates when you rotate the device. Menus and zoom never scale the gestures.',
    ) +
    sub('Touch inputs') +
    gestures +
    sub('Touch movements') +
    motion
  )
}
