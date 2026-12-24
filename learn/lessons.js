// Each entry is a small, replayable sequence of controls and map operations.
// A step can be played forward, practised, or sought to by rebuilding its prior state.
export const roles = {
  all: 'All',
  player: 'Player',
  host: 'Host',
  dm: 'Co-DM',
  table: 'Table',
  studio: 'Studio',
}
export const starts = {
  all: 'aim',
  player: 'aim',
  host: 'move',
  dm: 'queue',
  table: 'display',
  studio: 'parts',
}
export const lessons = []
const all = 'host dm player table studio',
  play = 'host dm player',
  dm = 'host dm',
  host = 'host',
  studio = 'studio',
  guest = 'player dm table',
  screen = 'host dm table'
let group
function topic(id, who, title, icon, scene, steps, initial = {}) {
  const search = [title, group, ...steps.flatMap((s) => [s.label, s.help, ...(s.alts || [])])]
    .join(' ')
    .toLowerCase()
  lessons.push({ id, roles: who.split(' '), title, icon, scene, steps, initial, group, search })
}
function step(type, label, help, effect, extras = {}) {
  return {
    type,
    label,
    help,
    effect: typeof effect === 'string' ? { status: effect } : effect || {},
    ...extras,
  }
}
const press = (label, help, effect, ...alts) => step('button', label, help, effect, { alts })
const pressIcon = (icon, ...args) => ({ ...press(...args), icon })
const cameraSwitch = (current, help, status, ...alts) => ({
  ...pressIcon(current === 'Move' ? 'move' : 'eye', current, help, status, ...alts),
  cameraAfter: current === 'Move' ? 'View' : 'Move',
})
const tap = (label, from, help, effect) => step('tap', label, help, effect, { from })
const drag = (label, from, to, help, effect, type = 'drag') => step(type, label, help, effect, { from, to })
const slide = (label, from, to, max, help, effect, inc = 1, min = 0) =>
  step('slide', label, help, effect, { from, to, max, min, inc })
const type = (label, value, help, effect) => step('text', label, help, effect, { value })
const enterNumber = (label, value, help, effect) =>
  step('text', label, help, effect, { value: String(value), numeric: true })
const rosterRow = (tab, actor, label, help, effect, focus = false, query = '') =>
  step('roster', label, help, effect, { tab, actor, focus, query })
const menu = () => press('Menu', 'Open the menu at the top of the map.', 'TableVeil', 'Session')
const display = () => press('Display', 'Open View settings for this screen.', 'View settings', 'Lighting')
const session = () =>
  press('Session', 'Open Session with the group icon at the top of the map.', 'Session', 'Menu')
const place = () =>
  press('Place', 'Open the catalogue from Move or Build.', 'Place a piece', 'Heroes', 'Pieces')
const chooseHero = () =>
  tap('Select Bryn', 'hero', 'Tap the knight to select this miniature.', {
    pick: ['hero'],
    dial: 'hero',
    labels: { hero: 'Bryn' },
  })
const chooseCrate = () =>
  tap('Select the crate', 'crate', 'Tap the crate and lift your finger before moving it.', {
    pick: ['crate'],
    labels: null,
    dial: null,
    status: 'Crate selected',
  })
const chooseTile = () =>
  tap('Select one tile', 'two', 'Tap a grid face once. The gold outline marks exactly one square.', {
    pick: ['two'],
    status: '1 tile',
  })
const details = () =>
  press(
    'Details',
    'Open the selected piece’s details to change its state.',
    { dial: null, status: 'Piece details' },
    'Move',
  )
const playerAim = () =>
  tap(
    'Tap your hero',
    'hero',
    'Tap Bryn once. Your dial appears and a line points to the target. Tap Bryn again to cancel.',
    { aim: true, attention: true, dial: 'hero', status: 'Aiming', labels: null },
  )
const pin = () =>
  tap(
    'Set the target',
    'three',
    'Tap the end of the line to place a tentative marker. Its controls open now.',
    {
      aim: false,
      dial: null,
      pin: true,
      status: 'Mark a point',
    },
  )
const spin = (limited) =>
  drag(
    'Drag the dial',
    'hero',
    'hero',
    limited
      ? 'Drag around the ring to change your facing. The host shares the turn without moving your miniature.'
      : 'Drag around the ring. DMs can turn a selected piece freely.',
    { turn: 180, dial: 'hero', status: 'Facing changed' },
    'turn',
  )
const send = () =>
  press(
    'Send marker',
    'Send your request. Your hero stays in place until a DM approves a move.',
    { status: 'Sent to DM' },
    'Cancel',
  )

const panel = (heading, detail, status = heading, icon = 'check') => ({
  status,
  card: [heading, detail, icon],
})

group = 'Getting started'
topic(
  'home',
  'host dm player table',
  'Find your way around Home',
  'house',
  'brook',
  [
    press(
      'Continue',
      'Home opens before the map. Continue takes you into the last local world on this device.',
      { card: null, status: 'Local world' },
      'New world',
      'Join a table',
    ),
    menu(),
    press(
      'Home',
      'Choose Home to return to the starting screen. If you host a live game, returning Home ends it for everyone.',
      panel('Home', 'Continue · Worlds · Join a table', 'Home', 'house'),
    ),
    press(
      'View all',
      'Under Worlds, tap View all to browse maps saved on this device. New world starts a separate map.',
      panel('Your worlds', 'Mill Crossing · Saved here', 'Local maps', 'map'),
      'New world',
    ),
    press(
      'Mill Crossing',
      'Choose a saved map to continue editing. Joining someone else’s table leaves this local world in place.',
      { card: null, status: 'Mill Crossing', weather: 'rain' },
    ),
    press(
      'Home',
      'From Menu choose Home. You can prepare a character here before connecting.',
      panel('Home', 'Create a hero · Join a table', 'Home', 'house'),
    ),
    press(
      'Create a hero',
      'Pick an outfit and save a character for later. Use the Miniatures lessons for the full workshop.',
      panel('Character workshop', 'Body · Face · Gear · Scene', 'Local gallery', 'user-round-plus'),
      'Join a table',
    ),
  ],
  { card: ['TableVeil', 'Choose a world or join a session', 'map'], status: 'Home' },
)

group = 'Playing at the table'
topic(
  'aim',
  play,
  'Aim from your hero',
  'crosshair',
  'party',
  [
    playerAim(),
    pin(),
    press(
      'Move',
      'Choose the request type. Move asks the DM to place you at the marked point.',
      { attention: false, status: 'Move · 3 grids by ground' },
      'Attention',
      'Attack',
    ),
    send(),
    press(
      'Marks',
      'Review your open markers. A DM can resolve your request from Requests.',
      '1 request',
      'Hero',
    ),
  ],
  { labels: { hero: 'Bryn' } },
)
topic('last-pick', play, 'Turn a private pick into a marker', 'pin', 'party', [
  tap(
    'Inspect a square',
    'two',
    'With aiming off, tap a visible surface. The blue ring is just for you. No request has gone to the DM.',
    { localPick: 'two', status: 'Local pick · Ground' },
  ),
  tap(
    'Inspect the wolf',
    'wolf',
    'Tap another visible piece to move the ring and read its details. The previous pick disappears.',
    { localPick: 'wolf', labels: { wolf: 'Wolf' }, status: 'Visible creature' },
  ),
  tap(
    'Pick the road',
    'three',
    'Choose a spot on the road. You can still move the camera and inspect the surroundings.',
    { localPick: 'three', labels: null, status: 'Road · 1, 0' },
  ),
  press('Mark here', 'Use Mark here to aim at that exact spot in Play. Your marker is still a preview.', {
    pin: true,
    localPick: null,
    attention: true,
    status: 'Mark a point',
  }),
  press(
    'Attention',
    'Choose Attention to flag the spot. Attack and Move are also requests.',
    { status: 'Attention · 3 grids by ground' },
    'Attack',
    'Move',
  ),
  send(),
])
topic('spin', play, 'Face a new direction', 'rotate-3d', 'party', [
  playerAim(),
  spin(true),
  drag(
    'Keep turning',
    'hero',
    'hero',
    'Player turns start fast. After about ten seconds of sustained spinning the rate slows to 60° per second.',
    { turn: 240, status: 'Slower turn rate' },
    'turn',
  ),
  press(
    'Rest 30 seconds',
    'This rehearsal skips the wait. A 30-second break restores five seconds of fast turning. Further spins postpone it.',
    '30 seconds · Recovering',
  ),
  press(
    'Rest 60 seconds',
    'After a full minute at rest the fast turn allowance resets.',
    'One minute · Full speed',
  ),
  tap('Tap Bryn again', 'hero', 'Dismiss the dial and aiming line without placing a request.', {
    aim: false,
    dial: null,
    status: 'Aim off',
  }),
])
topic('trace', play, 'Drag to aim and measure', 'ruler', 'party', [
  playerAim(),
  press(
    'Attack',
    'Tap the current action to cycle through Attention, Attack and Move. You can also use the action toolbar.',
    { attack: true, attention: false, status: 'Attack' },
  ),
  drag(
    'Drag to the wolf',
    'two',
    'wolf',
    'Drag across the map to preview targets. The direct line and the route over tiles use the world’s grid scale.',
    { aim: false, dial: null, pin: true, status: 'Attack · 4 grids by ground' },
  ),
  press(
    'Cancel',
    'Cancel the point to leave the map unchanged. Attack markers communicate intent without applying game rules.',
    { pin: false, status: 'No request sent' },
    'Send marker',
  ),
])
topic('targets', play, 'Attack, attention and height', 'map-pin', 'party', [
  press(
    'Attention',
    'Choose Attention to point something out. Mark a visible surface, object or character.',
    { attention: true, aim: true },
    'Attack',
    'Move',
  ),
  pin(),
  drag(
    'Drag above the tile',
    'three',
    'highGoal',
    'Drag vertically after placing the point. The upright segment shows how far the point floats above ground.',
    { lift: 1, status: 'Height +1 grid' },
  ),
  slide(
    'Height above target',
    1,
    2,
    4,
    'Fine tune the height to 2 grids. The direct line reaches the floating point. The ground line ends at its anchor.',
    { lift: 2, status: '3 grids · 15 ft direct' },
    0.25,
  ),
  press(
    'Cancel',
    'Dismiss the preview without sending it.',
    { lift: 0, pin: false, attention: false },
    'Send marker',
  ),
  press(
    'Attack',
    'Choose Attack before tapping an enemy, or switch types in the marker panel.',
    { aim: true, attack: true },
    'Attention',
    'Move',
  ),
  tap('Mark the wolf', 'wolf', 'A request can only start on something your character can see.', {
    aim: false,
    pin: true,
  }),
  send(),
])
topic(
  'clear',
  play,
  'Hide or clear markers',
  'eye-off',
  'party',
  [
    press(
      'Markers',
      'Toggle the on-map marker control off. Hiding markers keeps your requests intact.',
      { pin: false, multiMark: false, status: 'Hidden on this screen' },
      'Cutaway',
    ),
    press(
      'Markers',
      'Turn the display back on to see the same markers.',
      { pin: true, multiMark: true, status: '2 requests' },
      'Cutaway',
    ),
    press('Marks', 'Open Marks as a player or Requests as a DM.', 'Move · Attention', 'Hero'),
    press('Find', 'Frame the selected request to check its destination.', { panX: 1, zoom: 0.65 }, 'Clear'),
    press(
      'Clear',
      'Remove just this request.',
      { pin: false, panX: 0, zoom: 1, status: '1 remaining' },
      'Find',
    ),
    press(
      'Clear mine',
      'Clear all of your own markers. A DM with move permission uses Clear all to remove the table’s requests.',
      { multiMark: false, status: 'No requests' },
    ),
  ],
  { pin: true, multiMark: true },
)
topic(
  'requests',
  dm,
  'Resolve movement requests',
  'flag',
  'party',
  [
    press('Requests', 'In Move, check the player name and the action they sent.', 'Bryn · Move', 'Pieces'),
    press(
      'Find',
      'Check the direct distance and the surface path. Review raised markers carefully before moving.',
      { panX: 1, zoom: 0.8, status: 'Surface · 3 grids' },
      'Clear',
    ),
    press(
      'Move character',
      'Approve the requested destination. If the hero or target has changed, ask for a fresh marker.',
      { pin: false, heroAt: [1, 0], zoom: 1, panX: 0, status: 'Bryn moved' },
      'Clear',
    ),
    press(
      'Clear',
      'Attention and Attack are signals. Clear them after the group acts.',
      { multiMark: false, status: 'No requests' },
      'Find',
    ),
  ],
  { pin: true, multiMark: true },
)
topic('focus', 'player', 'Find or edit your character', 'focus', 'party', [
  press(
    'Hero',
    'Open Hero from the Play toolbar. Only your assigned character can turn or send requests.',
    'Character view',
  ),
  press(
    'Bryn',
    'Tap your name to focus on your miniature.',
    { zoom: 0.64, panX: -1, labels: { hero: 'Bryn' } },
    'Edit character',
  ),
  press('Hero', 'Open Hero again to access the miniature editor.', 'Character view'),
  press(
    'Edit character',
    'Change your miniature and choose Send to DM. Only the host can apply the updated appearance.',
    { status: 'Waiting for DM', look: { head: 'hood', color: '#648b76' } },
  ),
])
topic(
  'visible-roster',
  play,
  'Find characters and visible monsters',
  'users-round',
  'gate',
  [
    press(
      'Pieces',
      'In Play, open Pieces. For this exercise you are the player assigned to Bryn.',
      'Bryn’s view',
    ),
    press(
      'Characters',
      'Look for player characters and NPCs in this view. Pick a name to inspect it.',
      'Characters',
    ),
    rosterRow(
      'Characters',
      'friend',
      'Select Ash',
      'Tap Ash’s name. Your camera stays put. Inspecting another hero leaves you in control of Bryn.',
      {
        localPick: 'friend',
        labels: { friend: 'Ash' },
        status: 'Ash selected',
      },
    ),
    press('Pieces', 'Return to the list to check for threats.', 'Pieces'),
    press('Visible monsters', 'Bryn cannot see through the closed door. No monster is listed.', {
      localPick: null,
      labels: null,
      ...panel('Visible monsters', 'None in sight', 'Door closed', 'eye'),
    }),
    press(
      'Watch the door',
      'Watch the DM open the door in this rehearsal. The list updates when Bryn can see through the doorway.',
      {
        card: null,
        open: true,
        status: 'Door opened',
      },
    ),
    rosterRow(
      'Visible monsters',
      'wolf',
      'Select the wolf',
      'Tap the wolf’s name to inspect it. This selects the wolf without moving the camera.',
      {
        localPick: 'wolf',
        labels: { wolf: 'Wolf' },
        status: 'Wolf selected',
      },
    ),
    press('Pieces', 'Reopen the list to try a different way to select a creature.', 'Pieces'),
    press(
      'Visible monsters',
      'Find the wolf again. Look for the focus icon beside its name.',
      'Visible monsters',
    ),
    rosterRow(
      'Visible monsters',
      'wolf',
      'Focus on the wolf',
      'Use the focus icon beside the name to move just your camera. The wolf stays where it is.',
      {
        panZ: -2,
        pitch: 1.04,
        zoom: 0.52,
        status: 'Wolf in view',
      },
      true,
    ),
    press('Frame', 'Bring the whole doorway back into view.', { panZ: 0, zoom: 1, status: 'Map in view' }),
    press('Pieces', 'Return to Pieces to find your own hero.', 'Pieces'),
    press('Characters', 'Choose Characters and look for Bryn.', 'Characters'),
    rosterRow(
      'Characters',
      'hero',
      'Select Bryn',
      'Choose your own hero to start aiming. Tap Bryn on the map again to cancel.',
      {
        localPick: null,
        labels: null,
        aim: true,
        attention: true,
        dial: 'hero',
        status: 'Aiming',
      },
    ),
  ],
  { filtered: 'hero', pitch: 0.96, angleCam: -0.3 },
)
topic(
  'view',
  dm,
  'See through a character’s eyes',
  'scan-eye',
  'gate',
  [
    press(
      'Play',
      'Switch from the full DM scene to a filtered view. The marked trap is private.',
      { filtered: 'party', labels: {}, status: 'Whole party' },
      'Build',
      'Move',
    ),
    press('View as', 'Select a single character to preview only that viewpoint.', 'Character view'),
    press(
      'Bryn',
      'The closed door blocks the wolf. Camera movement never grants sight through a door.',
      { filtered: 'hero', labels: { hero: 'Bryn' } },
      'Whole party',
    ),
    press('Move', 'Return to the DM view to operate the door.', {
      filtered: null,
      labels: { trap: 'Host only' },
    }),
    tap('Select the door', 'door', 'Tap the door to show its state control on the map.', { pick: ['door'] }),
    press('Open', 'Rotate the door out of the sight line.', { open: true, pick: [] }, 'Lock'),
    press('Play', 'Preview Bryn again. An open door now permits sight of the wolf.', {
      filtered: 'hero',
      labels: { wolf: 'Visible' },
    }),
  ],
  { labels: { trap: 'Host only' } },
)

group = 'Camera and display'
const flyIn = (effect) =>
  drag(
    'Fly closer',
    'screen',
    'screenRight',
    'Spread two fingers to fly along your line of sight. Pinch together to fly back. The free lens stays fixed. On a mouse, the wheel rolls the view.',
    effect,
    'flight',
  )
topic(
  'camera',
  play,
  'Free movement, pin and orbit',
  'hand',
  'brook',
  [
    drag(
      'Move sideways',
      'screen',
      'screenRight',
      'Start in free mode. Drag across the map with one finger or the left button to move sideways. Drag vertically to walk at the same height.',
      { panX: 0.65, panZ: -0.25, status: 'Free · Truck' },
    ),
    drag(
      'Look around',
      'screen',
      'screenRight',
      'In Move, slide two fingers sideways to pan. Slide up or down for camera height. Trackpad scrolling and right mouse drags pan and tilt.',
      { angleCam: 0.25, panX: 1.3, panZ: -0.45, status: 'Free · Pan' },
      'orbit',
    ),
    flyIn({ range: 0.81, status: 'Free · Flight' }),
    step(
      'flight',
      'Fly and steer',
      'Slide both fingers up and right while spreading them. Raise the camera, turn and fly at once. Bring your fingers together to fly back.',
      { range: 0.72, angleCam: 0.12, panY: 1.2, panX: 1.9, panZ: -1.1, status: 'Free · Fly and steer' },
      { from: 'screen', steer: true },
    ),
    tap(
      'Pin the wolf',
      'wolf',
      'In Move or Play, tap a visible piece or surface to select it and pin the camera. Finish any placement, edit or marker first.',
      { localPick: 'wolf', labels: { wolf: 'Wolf' }, panX: 1, panZ: -1, panY: 0.46, status: 'Pinned · Wolf' },
    ),
    drag(
      'Orbit the wolf',
      'screen',
      'screenRight',
      'Drag on empty space with one finger or the left button. Move sideways to circle the wolf or vertically to arc above and below it.',
      { angleCam: -0.6, status: 'Pinned · Orbit' },
    ),
    drag(
      'Roll the view',
      'screen',
      'screenRight',
      'While pinned, slide two fingers sideways to roll. On a mouse, turn the wheel to roll in either mode.',
      { cameraRoll: 0.27, status: 'Pinned · Roll' },
      'roll',
    ),
    drag(
      'Zoom in',
      'screen',
      'screenUp',
      'Slide two fingers up to zoom in or down to zoom out. Pinch is off while pinned. With a mouse, right-drag left to zoom in or right to zoom out.',
      { zoom: 0.64, status: 'Pinned · Zoom' },
      'lens',
    ),
    step(
      'hold',
      'Inspect selection',
      'Hold still on the map for just over half a second to see details for the selection.',
      { card: ['Wolf', 'Monster · Visible', 'eye'], status: 'Wolf details' },
      { from: 'wolf' },
    ),
    press('Close', 'Close the details to return to the pinned view.', {
      card: null,
      status: 'Pinned · Wolf',
    }),
    step(
      'double',
      'Release the pin',
      'Double-tap or double-click empty ground. The camera returns to free movement and resets its lens.',
      { zoom: 1, status: 'Free · Lens reset' },
      { from: 'screen' },
    ),
    press(
      'Overhead',
      'Hold the camera button and tap Overhead to look straight down.',
      {
        pitch: 1.566,
        angleCam: 0,
        cameraRoll: 0,
        range: 1,
        zoom: 1,
        panX: 0,
        panZ: 0,
      },
      'Frame',
    ),
    press(
      'Frame',
      'Re-centre the camera whenever you lose your place.',
      { pitch: 0.7, angleCam: 0.37, panY: 0.37, zoom: 1 },
      'Overhead',
    ),
  ],
  { perspective: true },
)
topic(
  'swap',
  play,
  'Trackpad and camera settings',
  'rotate-cw',
  'brook',
  [
    menu(),
    display(),
    press(
      'Camera controls',
      'Find Desktop input in Camera controls. You can also adjust the base speeds here.',
      'Camera controls',
    ),
    press(
      'Trackpad',
      'Start with Auto. If a two-finger scroll rolls the view, choose Trackpad. Choose Mouse for a wheel that always rolls.',
      'Trackpad',
      'Auto',
      'Mouse',
    ),
    drag(
      'Click and drag',
      'screen',
      'screenRight',
      'Press and drag with one finger for the phone’s single-finger action. Just moving the pointer leaves the camera alone.',
      { panX: 0.75, panZ: -0.3, status: 'Free · Truck' },
    ),
    drag(
      'Scroll with two fingers',
      'screen',
      'screenRight',
      'In Move, scroll to pan and tilt. While pinned, the same gesture rolls and zooms. Use Reverse scroll if needed.',
      { angleCam: 0.21, panX: 1.45, panZ: -0.53, status: 'Free · Pan' },
      'orbit',
    ),
    flyIn({ range: 0.72, status: 'Free · Flight' }),
    press(
      'Swap',
      'Hold the camera button and choose Swap to enter View. The eye shows that View is active. The mouse buttons switch too.',
      'One finger · View',
      'Cutaway',
    ),
    drag(
      'Look with one finger',
      'screen',
      'screenRight',
      'In free mode, drag with one finger or the left button to look around. Two fingers or the right button now move along the ground.',
      { angleCam: 0.06, panX: 2.1 },
    ),
    press('Swap', 'Switch back to one-finger and left-button movement.', 'One finger · Move'),
  ],
  { perspective: true },
)
topic(
  'screen',
  play,
  'Grid, names and screenshots',
  'grid-3x3',
  'brook',
  [
    menu(),
    display(),
    slide(
      'Grid opacity',
      0.35,
      0,
      1,
      'Fade the grid to zero for a clean composition. Raise it again to reveal the lines.',
      { grid: 0 },
      0.05,
    ),
    press('Names', 'Switch name labels off for an uncluttered view.', { labels: {} }, 'Grid'),
    press('Fullscreen', 'Use more of the available display where supported.', { zoom: 0.84 }, 'Hide tools'),
    press(
      'Hide tools',
      'Hide the toolbars. The remaining restore icon brings them back.',
      'Tools hidden',
      'Fullscreen',
    ),
    press('Show tools', 'Return to the display options.', 'Tools visible'),
    press(
      'Save image',
      'Save the 3D view. A DM image may show private pieces. This example leaves your files alone.',
      'Example · TableVeil-map.png',
    ),
  ],
  { labels: { hero: 'Bryn', friend: 'Ash' }, grid: 0.35 },
)
topic(
  'detail',
  play,
  'Manage detail and motion',
  'settings-2',
  'brook',
  [
    menu(),
    display(),
    press(
      'Low',
      'Select Low detail to reduce rendering work on a phone. Visibility permissions stay the same.',
      'Detail · Low',
      'Auto',
      'High',
    ),
    press('Still effects', 'Freeze motion locally without changing anyone else’s weather.', {
      still: true,
      status: 'Still effects on',
    }),
    press('Still effects', 'Resume moving water and particles on your screen.', {
      still: false,
      status: 'Motion on',
    }),
  ],
  { weather: 'rain' },
)
topic(
  'keys',
  dm,
  'Desktop shortcuts',
  'laptop',
  'party',
  [
    press('B', 'Press B for Build. G toggles grid lines.', { status: 'Build' }),
    press('G', 'Toggle the grid. Press G again to show it.', { grid: 0, status: 'Grid hidden' }),
    press('M', 'Press M to return to Move.', { status: 'Move' }),
    tap('Select a crate', 'crate', 'Select a piece with a click.', { pick: ['crate'] }),
    press(
      'Delete',
      'Delete removes the selected piece when editing is allowed. Escape closes a sheet or cancels a tool.',
      { pick: [], noBox: true },
    ),
    press('Ctrl + Z', 'Undo with Ctrl or Cmd plus Z. Add Shift for Redo.', { noBox: false }),
    press('P', 'P previews a character or party in Play. F frames the map.', {
      filtered: 'party',
      status: 'Play',
    }),
    press('F', 'Recover the full scene in the current view.', { zoom: 1, angleCam: 0.37 }),
  ],
  { zoom: 0.72 },
)
topic(
  'cutaway',
  dm,
  'Look past roofs and floors',
  'layers',
  'build',
  [
    press('Cutaway', 'Toggle the on-map cutaway control. Centre the camera on the area you need to see.', {
      roof: false,
      status: 'Roof out of the way',
    }),
    press('Cutaway', 'Restore the obstructing roof. This changes your camera only.', { roof: true }),
    display(),
    press(
      'Lower',
      'Under Floors, slice the view below a roof to reach a covered surface.',
      { roof: false, status: 'Lower level' },
      'Raise',
      'All',
    ),
    press('Raise', 'Bring the next height into view.', { roof: true, status: 'Upper level' }, 'Lower', 'All'),
    press('All', 'Restore all levels when you finish editing.', 'All levels'),
  ],
  { wall: true, roof: true },
)

topic(
  'cut-area',
  'host dm player table',
  'Adjust the cutaway area',
  'layers',
  'chamber',
  [
    tap(
      'Pick a floor',
      'two',
      'Tap through the opening to mark the floor. On a table display, centre the camera over the room.',
      {
        localPick: 'two',
        focusFloor: true,
        status: '4× area · Default',
      },
    ),
    press(
      'View settings',
      'Hold Layers and leave Auto selected. You can also use Menu → Display.',
      'View settings',
    ),
    slide(
      'Cutaway area',
      4,
      1,
      16,
      'Slide to 1× to inspect a smaller opening. The ceiling stays in the world.',
      {
        cutArea: 1,
        status: '1× area',
      },
      1,
      1,
    ),
    slide(
      'Cutaway area',
      1,
      9,
      16,
      'Move up to 9× to expose a wider part of the room. This setting never expands what your character can see.',
      {
        cutArea: 9,
        status: '9× area',
      },
      1,
      1,
    ),
    slide(
      'Cutaway area',
      9,
      4,
      16,
      'Return to the 4× default. This device remembers its setting. Other players choose their own.',
      {
        cutArea: 4,
        status: '4× area · Default',
      },
      1,
      1,
    ),
    press('Cutaway', 'Turn off the automatic opening to see the ceiling again.', {
      focusFloor: false,
      localPick: null,
      status: 'Cutaway off',
    }),
    press('Cutaway', 'Turn it back on. The selected area clears again at the size you chose.', {
      focusFloor: true,
      localPick: 'two',
      status: '4× area · On',
    }),
  ],
  { radius: 7, pitch: 1.47, angleCam: 0.07, panY: 0.85, zoom: 1.85, cutArea: 4 },
)
topic(
  'active-surface',
  play,
  'See a chosen surface under cover',
  'layers',
  'build',
  [
    tap(
      'Pick the floor',
      'two',
      'From this low angle, tap the floor below the suspended stone. The blue ring sets your camera’s point of interest.',
      { localPick: 'two', focusFloor: true, status: 'Private pick' },
    ),
    drag(
      'Orbit above the floor',
      'screen',
      'screenUp',
      'With the floor pinned, drag vertically on empty space with one finger or the left button. The covering block clears as you look down.',
      { pitch: 1.28, status: 'Floor in view' },
    ),
    press('Cutaway', 'Turn cutaway off to see the entire upper block. Only your local view changes.', {
      focusFloor: false,
      status: 'Cutaway off',
    }),
    press(
      'Cutaway',
      'Restore the clear view. The camera can never uncover a creature outside your character’s sight.',
      { focusFloor: true, status: 'Cutaway on' },
    ),
    tap(
      'Change focus',
      'left',
      'Tap a second visible surface to move your private pick and update the cutaway.',
      {
        localPick: 'left',
        status: 'New surface',
      },
    ),
  ],
  { layer: true, pitch: 0.27, angleCam: 0.53, panY: 1.04, layerBase: 1.8, layerTop: 2.6 },
)

topic(
  'camera-key',
  'host dm player table',
  'One camera button and touch presets',
  'camera',
  'brook',
  [
    cameraSwitch(
      'Move',
      'Four arrows mean Move is active. Tap this camera button on the right to enter View. The Move tab at the top controls pieces.',
      'View · One finger to look',
      'Cutaway',
    ),
    drag(
      'Look right',
      'screen',
      'screenRight',
      'The eye means View is active. Drag with one finger to turn. Two fingers travel at the same height.',
      { angleCam: 0.95, status: 'View · Pan' },
    ),
    cameraSwitch('View', 'Tap the eye to return to Move. The button changes to four arrows.', 'Move · One finger to travel'),
    press(
      'Hold camera',
      'Hold the camera button for shortcuts. On desktop, right-click it or use Shift + Enter.',
      panel('Camera shortcuts', 'Pin centre · Selection · Frame · Overhead', 'Camera shortcuts', 'camera'),
    ),
    slide(
      'Portrait · Pan ×',
      1.6,
      2,
      3,
      'Adjust horizontal pan while keeping vertical tilt unchanged. Auto recalls a separate setting in landscape.',
      { card: null, angleCam: 1.26, status: 'Portrait · Pan 2×' },
      0.05,
      0.1,
    ),
    press('Pin centre', 'Pin the view at its centre. A pin changes the drag action to orbit.', {
      localPick: 'two',
      zoom: 0.75,
      status: 'Orbit',
    }),
    slide(
      'Portrait · Orbit ×',
      1.6,
      1.35,
      3,
      'Adjust the horizontal orbit rate independently. Moving a sheet leaves the chosen rate alone.',
      { angleCam: 0.7, status: 'Portrait · Orbit 1.35×' },
      0.05,
      0.1,
    ),
    press(
      'Full options',
      'Open the complete camera settings. Choose Cycle for Move, View and Orbit on successive taps.',
      panel('Camera tap', 'Cycle · Move, View, Orbit', 'Personal controls', 'settings-2'),
    ),
  ],
  { perspective: true },
)
topic('detail-device', 'host dm player table', 'Choose a device detail level', 'settings-2', 'brook', [
  press(
    '3D detail',
    'Choose a detail level on Home before opening a map. It is remembered on this device.',
    panel('3D detail', 'Ultra Low · Low · Balanced · High · Auto'),
  ),
  press(
    'Ultra Low',
    'Use this preset for an older tablet. Ambient animation pauses and the map uses fewer pixels. The interface stays sharp.',
    { card: null, still: true, detailPreset: 'ultra', status: 'Ultra Low · Still effects' },
    'Auto',
  ),
  press(
    'High',
    'Compare terrain detail. In a world use Menu → Display. A change to edge smoothing takes effect at the next app launch.',
    { detailPreset: 'high', still: false, status: 'High detail' },
    'Balanced',
  ),
])
topic(
  'move-height',
  'host dm player table',
  'Change camera height without tilting',
  'camera',
  'brook',
  [
    drag(
      'Rise in Move',
      'screen',
      'screenUp',
      'Check for the four arrows on the right. Slide two fingers up together. The camera and its aim rise without tilting.',
      { panY: 1.65, status: 'Move · Rise' },
      'lift',
    ),
    cameraSwitch('Move', 'Tap the four arrows to enter View. The eye appears.', 'View · One finger to look'),
    drag(
      'Tilt the camera',
      'screen',
      'screenUp',
      'In View, drag one finger vertically to tilt from the same spot. Two fingers travel across the ground.',
      { pitch: 1.04, status: 'View · Tilt' },
    ),
    cameraSwitch('View', 'Tap the eye to return to Move. Slide two fingers down together to descend.', 'Move · Two fingers for height'),
  ],
  { perspective: true },
)
topic(
  'layers-key',
  'host dm player table',
  'Hide above, restore and find a floor',
  'layers',
  'chamber',
  [
    press(
      'Auto',
      'Tap the layers button below the camera. Hide above opens the floor slider. Its stops come from visible floors.',
      { status: 'Hide above · Upper room', sampleHeight: 2.25 },
    ),
    slide(
      'Hide above',
      1,
      0,
      1,
      'Drag down to hide the upper room. Small changes in stair height do not need their own stop.',
      { sampleHeight: 0, status: 'Lower room' },
    ),
    press(
      'Find floor',
      'Use the focus icon beside the slider to centre a nearby floor. This is useful if the selected floor is outside the shot.',
      { panY: 0.3, zoom: 0.9, status: 'Lower room in view' },
    ),
    press(
      'Lock floor',
      'Keep the selected height while you inspect another piece. Collapse the slider to save space.',
      { status: 'Locked · Lower room' },
    ),
    press(
      'Hold Layers',
      'Hold for wall height, opening size, fading and Follow selected. Advanced options include Exact slice for DMs.',
      panel('Layers', 'Low walls · Camera-facing section'),
    ),
    slide(
      'Hide above',
      0,
      1,
      1,
      'Drag up to restore the upper floor. All at the top restores the complete permitted view.',
      { sampleHeight: null, card: null, status: 'All floors' },
    ),
    press(
      'Off',
      'Tap the layers button again for Off. A player can only explore surfaces supplied by the host.',
      { status: 'Layers off' },
    ),
    press(
      'Auto again',
      'Tap once more to return to Auto. You can also double-tap the slider value to switch straight to Auto.',
      { focusFloor: true, localPick: 'two', status: 'Auto · Opening' },
    ),
  ],
  { radius: 4, angleCam: 0.14, pitch: 1.1, zoom: 1.6, cutArea: 4 },
)
topic(
  'explore-depth',
  dm,
  'Explore a layer or slice through rock',
  'layers',
  'chamber',
  [
    tap(
      'Select the floor',
      'two',
      'Tap into the opening. In Deep Mountain you can also focus a creature from Encounter.',
      { localPick: 'two', focusFloor: true, status: 'Automatic · Focused' },
    ),
    press(
      'Cutaway settings',
      'Hold Layers and open Advanced options. Set the centre detection radius and grid limit for free camera exploration.',
      panel('Centre detection', '12% of the short edge · 4 grids'),
    ),
    press(
      'Slice',
      'Select Exact slice and choose Loaded world. Switch from Snap to Free for exact heights.',
      {
        card: null,
        localPick: null,
        focusFloor: false,
        status: 'World slice · 3 grids',
      },
    ),
    slide(
      'Slice',
      3,
      0,
      3,
      'Drag down to remove the upper floor. A slice changes only your own view.',
      { demoSlice: 0, status: 'Lower room' },
      0.125,
    ),
    slide(
      'Slice',
      0,
      3,
      3,
      'Raise the slider to restore the upper layer. Tap Automatic to follow the view again.',
      { demoSlice: 3, status: 'Upper layer restored' },
      0.125,
    ),
    press(
      'Isolate layer',
      'Isolate just the connected floor. Lock keeps it steady as you move the camera. Follow layer uses the selected actor.',
      { demoSlice: 0, status: 'Lower layer only' },
    ),
    press('Automatic', 'Return to the usual camera opening. Players receive only their permitted surfaces.', {
      demoSlice: null,
      localPick: 'two',
      focusFloor: true,
      status: 'Automatic',
    }),
  ],
  { radius: 6, pitch: 1.18, angleCam: 0.2, zoom: 1.42, cutArea: 4 },
)

group = 'Encounter organiser'
topic('encounter', play, 'Pick a participant and follow turns', 'rows-3', 'party', [
  press(
    'Encounter',
    'Open the small encounter indicator. While a round is running it shows the acting participant and the next one.',
    { labels: { hero: '▶ Bryn · Now', wolf: '→ Wolf · Next' }, turnActor: 'hero', status: 'Round 1' },
  ),
  press(
    'Ash',
    'Tap a portrait to highlight someone. Your camera, assigned hero and the current turn stay unchanged.',
    {
      pick: ['friend'],
      labels: { hero: '▶ Bryn · Now', wolf: '→ Wolf · Next', friend: 'Ash · Picked' },
      status: 'Ash selected',
    },
    'Bryn',
    'Wolf',
  ),
  press(
    'Focus',
    'Double-tap a visible portrait or choose Focus in its details. A remembered creature has no live location.',
    { panX: -2, panZ: -1, zoom: 0.72, status: 'Ash in view' },
  ),
  press(
    'Ready',
    'As Bryn, press Ready when you have finished. In the default mode the DM approves before the next turn.',
    {
      panX: 0,
      panZ: 0,
      zoom: 1,
      labels: { hero: 'Bryn · Ready', wolf: '→ Wolf · Next' },
      status: 'Waiting for DM',
    },
  ),
  press(
    'DM approves',
    'Observe the handover. A secret participant has no slot or map indicator on your device.',
    {
      turnActor: 'wolf',
      labels: { hero: '✓ Bryn', wolf: '▶ Wolf · Now', friend: '→ Ash · Next' },
      status: 'Wolf acting',
    },
  ),
])
topic('run-encounter', dm, 'Arrange, hold and resume a turn', 'rows-3', 'party', [
  press(
    'Manage',
    'Open Encounter, then expand it. Select participants from the filtered list or start with the Deep Mountain order.',
    panel('Encounter', 'List · Selected · Turns'),
  ),
  press(
    'Add results',
    'Include matching pieces. Drag the handles to reorder or use Turns to arrange by initiative.',
    { card: null, numbered: true, pick: ['hero', 'wolf', 'friend'], status: 'Three participants' },
  ),
  press('Start', 'The first portrait becomes current. The round advances after everyone has finished.', {
    numbered: false,
    pick: [],
    labels: { hero: '▶ Now', wolf: '→ Next' },
    turnActor: 'hero',
    status: 'Round 1',
  }),
  press(
    'Hold',
    'Open Turns. Defer Bryn and continue with the wolf.',
    { turnActor: 'wolf', labels: { hero: 'Ⅱ Held', wolf: '▶ Now', friend: '→ Next' }, status: 'Bryn held' },
    'Skip',
  ),
  press(
    'Resume Bryn',
    'Bring a held participant back. You can also jump to a chosen participant from Selected.',
    { turnActor: 'hero', labels: { hero: '▶ Now', wolf: '→ Next' }, status: 'Bryn acting' },
  ),
  press('Complete turn', 'Advance once. Undo encounter is separate from the map edit history.', {
    turnActor: 'wolf',
    labels: { hero: '✓ Done', wolf: '▶ Now' },
    status: 'Wolf acting',
  }),
])
topic('encounter-height', dm, 'Set height, snap down and manage discovery', 'arrow-down-to-line', 'party', [
  press('Bryn', 'Open Manage and choose a participant for immediate position and pose controls.', {
    pick: ['hero'],
    labels: { hero: 'Bryn' },
  }),
  enterNumber(
    'Height',
    2,
    'Raise Bryn two grids above the ground. Use the quarter-grid buttons for fine adjustment.',
    { heroAt: [-1, 1, 2], labels: { hero: '2 grids above ground' } },
  ),
  press(
    'Snap down',
    'Preview the nearest support. Floor down transfers to a lower level and Fall animates the landing.',
    panel('Height 0 · −2 grids', '10 ft · Clear'),
  ),
  press('Apply', 'Apply the preview as one reversible map edit.', {
    heroAt: [-1, 1, 0],
    card: null,
    labels: { hero: 'Grounded' },
    status: 'Grounded',
  }),
  press('Wolf', 'Select the wolf and open Discovery. Choose one character or the whole party.', {
    pick: ['wolf'],
    labels: { wolf: 'Wolf' },
  }),
  press(
    'Reveal',
    'Share its name. A remembered creature cannot be located until it comes into view again.',
    panel('Wolf · Known', 'Identity only while out of sight', 'Known', 'eye'),
  ),
  press(
    'Conceal',
    'Remove the entry from the organiser. Map visibility is a separate control. Forget clears a remembered sighting until rediscovery.',
    { card: null, pick: [], labels: null, status: 'Concealed from list' },
  ),
])

group = 'Moving pieces'
topic('drag-mode', dm, 'Move the camera or a piece first', 'hand', 'party', [
  drag(
    'Drag across Bryn',
    'hero',
    'screenRight',
    'In Move, drag from the unselected knight. The camera moves and Bryn stays on the same square.',
    {
      panX: 0.75,
      panZ: -0.29,
      status: 'Only the camera moved',
    },
  ),
  tap(
    'Select Bryn',
    'hero',
    'Tap and release on Bryn first. The selection stays active until you choose something else or cancel.',
    {
      pick: ['hero'],
      labels: { hero: 'Bryn' },
      status: 'Bryn selected',
    },
  ),
  drag(
    'Move Bryn',
    'hero',
    'three',
    'Press the selected knight again and drag onto the road. On desktop, click once and then drag.',
    {
      heroAt: [1, 0],
      pick: [],
      labels: {},
      status: 'Bryn moved',
    },
  ),
  menu(),
  display(),
  press(
    'Instant drag',
    'Turn on Instant drag for this device, then close settings. An unselected piece can now move on the first drag.',
    {
      panX: 0,
      panZ: 0,
      status: 'Instant drag on',
    },
  ),
  drag(
    'Move the crate',
    'crate',
    'one',
    'Drag the crate straight onto the road. Drag on empty ground to move the camera.',
    {
      crateAt: [-1, 0],
      status: 'Crate moved',
    },
  ),
  menu(),
  display(),
  press(
    'Instant drag',
    'Turn off Instant drag to restore tap first, then drag. This leaves your camera control swap unchanged.',
    'Tap to select first',
  ),
])
topic('move', dm, 'Move and turn a miniature', 'move', 'party', [
  press('Move', 'Use Move for pieces. Structural changes belong in Build.', 'Move mode', 'Build', 'Play'),
  chooseHero(),
  spin(false),
  drag(
    'Drag Bryn',
    'hero',
    'three',
    'Press the selected miniature again, drag to the target tile and release. Dragging an unselected piece normally moves the camera.',
    { heroAt: [1, 0], dial: null, status: 'Moved · 1 piece' },
  ),
  press(
    'Details',
    'Open Details for precision controls. A tap on a miniature can stay focused on the map.',
    'Bryn · Details',
    'Move',
  ),
  slide(
    'Altitude',
    0,
    1,
    4,
    'Raise the miniature by one grid. In the live map, type the altitude or drag Height directly. X and Z adjust its position on the map.',
    { heroAt: [1, 0, 1] },
    0.125,
  ),
  press('Undo', 'Undo the most recent edit. This returns Bryn to ground level.', { heroAt: [1, 0] }, 'Redo'),
])
topic(
  'quick',
  dm,
  'Pose, lift and turn from the map',
  'person-standing',
  'party',
  [
    press(
      'Move',
      'Use Move and leave Multi off. A single selection displays controls for that piece.',
      'Move',
    ),
    tap('Select Bryn', 'hero', 'Tap Bryn once. Look for the pose control, turn dial and Height handle.', {
      pick: ['hero'],
      dial: 'hero',
      handles: 'Height',
      status: 'Bryn selected',
    }),
    press(
      'Pose',
      'Open Pose on the map. The available controls depend on the selected design.',
      'Choose a pose',
      'Move',
    ),
    press(
      'Kneel',
      'Choose Kneel. Bryn changes pose on the same square.',
      {
        look: { pose: 'kneel' },
        status: 'Bryn · Kneel',
      },
      'Stand',
    ),
    drag(
      'Lift Bryn',
      'lift',
      'liftUp',
      'Drag the Height handle upward. Watch the miniature rise by one grid.',
      {
        heroAt: [-1, 1, 1],
        status: 'Altitude · 1',
      },
    ),
    enterNumber('Height', 2, 'Enter 2 directly in Height to put Bryn two grids above the road.', {
      heroAt: [-1, 1, 2],
      status: 'Altitude · 2',
    }),
    spin(false),
    enterNumber(
      'Turn °',
      90,
      'Enter 90 in the turn field to set an exact facing. The dial follows your change.',
      {
        turn: 90,
        status: 'Facing · 90°',
      },
    ),
    pressIcon(
      'focus',
      'Selection',
      'Hold the camera button and tap Selection to centre the camera on Bryn. The miniature stays two grids above the surface.',
      {
        panX: -1,
        panZ: 1,
        panY: 2.28,
        zoom: 0.59,
        status: 'Bryn in view',
      },
      'Move',
    ),
    press('Details', 'Open Details for equipment, sight and other settings. Use Undo to reverse an edit.', {
      handles: null,
      dial: null,
      status: 'Bryn · Details',
    }),
  ],
  { initialFacing: 0 },
)
topic(
  'quick-state',
  dm,
  'Open a chest or switch a light',
  'lightbulb',
  'light',
  [
    tap(
      'Select the chest',
      'chest',
      'Tap the chest. Its open and closed states are available directly on the map.',
      {
        pick: ['chest'],
        status: 'Chest selected',
      },
    ),
    press(
      'Open',
      'Open the lid. If you see a lock, unlock the chest first.',
      {
        open: true,
        angle: 90,
        status: 'Chest open',
      },
      'Details',
    ),
    press('Close', 'Close the lid. A door uses the same control and can change lines of sight.', {
      open: false,
      angle: 0,
      status: 'Chest closed',
    }),
    tap('Select the lantern', 'lamp', 'Choose a light to swap the open control for a power switch.', {
      pick: ['lamp'],
      status: 'Lantern selected',
    }),
    pressIcon('zap', 'Off', 'Switch off the lantern without opening its details.', {
      lit: false,
      status: 'Lantern off',
    }),
    pressIcon('zap', 'On', 'Turn the light back on. Open Details to adjust its range or brightness.', {
      lit: true,
      status: 'Lantern on',
    }),
  ],
  { night: true, lit: true, brightness: 4 },
)
topic('quick-hide', host, 'Hide and restore a monster', 'eye-off', 'party', [
  tap(
    'Select the wolf',
    'wolf',
    'Select a monster from the map. Keep the wolf in place while changing who can see it.',
    {
      pick: ['wolf'],
      status: 'Wolf selected',
    },
  ),
  pressIcon(
    'eye',
    'Hide piece',
    'Use the visibility control to withhold the wolf from guests, including co-DMs. Players may remember anything already seen.',
    {
      hidden: true,
      labels: { wolf: 'Hidden' },
      status: 'Hidden',
    },
    'Details',
  ),
  press('Pieces', 'Open the roster from Move to find a hidden monster.', {
    pick: [],
    labels: {},
    status: 'Pieces',
  }),
  press(
    'All monsters',
    'The host can find hidden pieces in All monsters. Visible monsters follows character sight.',
    'All monsters',
  ),
  rosterRow('All monsters', 'wolf', 'Select the hidden wolf', 'Tap its row. The camera stays where it is.', {
    pick: ['wolf'],
    labels: { wolf: 'Hidden' },
    status: 'Wolf selected',
  }),
  pressIcon(
    'eye-off',
    'Unhide piece',
    'Switch off Hidden. Each player can see the wolf only if their character has sight and other restrictions permit it.',
    {
      hidden: false,
      labels: { wolf: 'Wolf' },
      status: 'Hidden off',
    },
  ),
  press(
    'Details',
    'Invisible is a sight setting. Host only keeps a piece private to the host. Choose Place privately before adding a secret.',
    'Visibility controls',
  ),
])
topic(
  'bases',
  dm,
  'Fit a growing creature on the grid',
  'grid-3x3',
  'party',
  [
    tap(
      'Select the dragon',
      'sample',
      'A miniature can occupy several squares. This dragon starts with a two-by-two base.',
      { showBase: true, status: '2 × 2 · Clear' },
    ),
    details(),
    slide(
      'Size',
      1,
      2,
      5,
      'Double the size. The base grows to four squares on each side. The red cross marks the square shared with the crate.',
      { sampleSize: 2, status: '4 × 4 · 1 occupied' },
      0.05,
      0.2,
    ),
    press(
      'Close',
      'Check the whole base. Occupied squares, uneven ground or a low ceiling can leave too little room.',
      { status: 'Check the crate' },
    ),
    drag(
      'Shift the dragon',
      'sample',
      'one',
      'Drag the dragon one square left. All sixteen squares now have support and enough room.',
      { sampleAt: [-1, 0], status: '4 × 4 · Clear' },
    ),
    press('Undo', 'Undo the move. The dragon returns to its previous spot and the base warning comes back.', {
      sampleAt: [0, 0],
      status: '4 × 4 · 1 occupied',
    }),
    press('Undo', 'Undo the size change too. The dragon fits in its original four squares again.', {
      sampleSize: 1,
      status: '2 × 2 · Clear',
    }),
  ],
  { empty: true, sample: 'ember-dragon', sampleAt: [0, 0], blocker: true, pitch: 1.03, angleCam: 0.12 },
)
topic('live-history', dm, 'Undo and redo live moves', 'history', 'party', [
  press(
    'Move',
    'Work in Live mode. The host and authorised co-DMs can publish moves. Each device still sees its own permitted view.',
    { status: 'Live · Move' },
    'Build',
    'Play',
  ),
  chooseHero(),
  drag(
    'Move Bryn',
    'hero',
    'one',
    'Drag the knight one square onto the road. Releasing publishes the move.',
    {
      heroAt: [-1, 0],
      dial: null,
      pick: [],
      labels: null,
      status: 'Live · Bryn moved',
    },
  ),
  chooseCrate(),
  drag('Move the crate', 'crate', 'three', 'Move a second piece. Now undo just the crate move.', {
    crateAt: [1, 0],
    pick: [],
    status: 'Live · Crate moved',
  }),
  menu(),
  press(
    'Undo',
    'The crate moves back for everyone who sees it. Bryn stays on the road. The host can also undo accepted co-DM edits.',
    { crateAt: [2, 1], status: 'Undone · Crate' },
    'Redo',
  ),
  press(
    'Redo',
    'Redo puts the crate back on the road. You can also use Ctrl or Cmd + Shift + Z.',
    { crateAt: [1, 0], status: 'Redone · Crate' },
    'Undo',
  ),
  press(
    'Undo',
    'Co-DMs can reverse their own published edits. If a newer change conflicts, check the current map before editing it again.',
    { crateAt: [2, 1], status: 'Undone · Crate' },
    'Redo',
  ),
])
topic('queue', dm, 'Move several pieces in order', 'rows-3', 'party', [
  press(
    'Multi',
    'Enable multiple selection in Move. The order of your taps becomes the placement order.',
    'Select pieces',
  ),
  tap('Choose Bryn', 'hero', 'Select the knight first.', {
    pick: ['hero'],
    numbered: true,
    status: '1 · Bryn',
  }),
  tap(
    'Add the wolf',
    'wolf',
    'Tap the wolf second. Tap a selected piece again to remove it from the group.',
    {
      pick: ['hero', 'wolf'],
      status: '1 Bryn · 2 Wolf',
    },
  ),
  press(
    'Move in order',
    'The first piece waits for a destination. Co-DMs queue moves in a draft.',
    { status: 'Next · Bryn' },
    'Cancel',
  ),
  tap('Place Bryn', 'one', 'Tap a tile to place Bryn. The wolf is now next.', {
    heroAt: [-1, 0],
    pick: ['wolf'],
    status: 'Next · Wolf',
  }),
  press(
    'Undo step',
    'Undo the placement to return Bryn to the front of the queue.',
    { heroAt: [-1, 1], pick: ['hero', 'wolf'], status: 'Next · Bryn' },
    'Cancel',
  ),
  tap('Place Bryn again', 'two', 'Choose a different tile. Cancel stops the remaining placements.', {
    heroAt: [0, 0],
    pick: ['wolf'],
    status: 'Next · Wolf',
  }),
  tap('Place the wolf', 'three', 'Finish the ordered move by selecting the last destination.', {
    wolfAt: [1, 0],
    pick: [],
    status: 'Queue complete',
  }),
  press('Done', 'Choose Done for a live move. In a draft, choose Review draft and Apply when ready.', {
    status: 'Two pieces moved',
  }),
])
topic(
  'skip',
  dm,
  'Skip or cancel queued moves',
  'flag',
  'party',
  [
    press('Group', 'After using Multi, open Group to check placement order.', 'Selected pieces'),
    press(
      '2 · Wolf',
      'Tap a name under Placement order to remove it. Tap that piece on the map to add it back at the end.',
      { pick: ['hero', 'crate'], status: 'Bryn · Crate' },
    ),
    press('Move in order', 'Start with the first piece in the remaining list.', { status: 'Next · Bryn' }),
    press(
      'Skip',
      'Leave the current piece where it is and continue with the next one.',
      { pick: ['crate'], status: 'Next · Crate' },
      'Undo step',
      'Cancel',
    ),
    press(
      'Cancel',
      'Cancel stops placement. Earlier moves stay in the map or draft. Use Undo step before cancelling to undo a placement.',
      { pick: [], status: 'Queue closed' },
      'Skip',
    ),
  ],
  { pick: ['hero', 'wolf', 'crate'], numbered: true },
)
topic(
  'group',
  dm,
  'Edit several pieces at once',
  'layers',
  'light',
  [
    press('Multi', 'Use Multi to collect pieces, including lights and effects.', {
      status: 'Tap each piece',
    }),
    tap('Select the lantern', 'lamp', 'Add the light.', { pick: ['lamp'], numbered: true }),
    tap('Add the crate', 'crate', 'Select the crate. The dial turns a multi-selection together.', {
      pick: ['lamp', 'crate'],
      dial: 'crate',
    }),
    drag(
      'Turn the group',
      'crate',
      'crate',
      'Drag around the dial. Each selected piece rotates around its own centre.',
      { groupTurn: true, turn: 180 },
      'turn',
    ),
    press(
      'Group',
      'Open the group controls. Hide and Show change shared visibility. Host-only restrictions remain in force.',
      { dial: null },
      'Move in order',
    ),
    press(
      'Raise',
      'Raise each piece by one grid step. Lower reverses the direction.',
      { crateAt: [-2, 0, 0.5], lampAt: [0, 0, 0.5] },
      'Lower',
    ),
    press(
      'Lights off',
      'Power changes apply to the selected lights and effects. Other objects keep their state.',
      { lit: false },
      'Lights on',
    ),
    press(
      'Copy',
      'Copy the group. The copies are now selected.',
      { groupCopy: true, pick: ['clone', 'copy'] },
      'Clear',
    ),
    press(
      'Delete',
      'Confirm removal of the copies. Clear would only drop the selection.',
      { groupCopy: false, pick: [] },
      'Clear',
    ),
    menu(),
    press(
      'Undo',
      'An edit made to a whole group can be reversed together. Both copies return.',
      { groupCopy: true, pick: ['clone', 'copy'], status: 'Restored · 2 pieces' },
      'Redo',
    ),
    press(
      'Redo',
      'Redo removes both copies again. The original lamp and crate remain.',
      { groupCopy: false, pick: [], status: 'Group removed' },
      'Undo',
    ),
  ],
  { night: true },
)
topic('destination', dm, 'Choose a destination by tapping', 'map-pin', 'party', [
  chooseHero(),
  press(
    'Move',
    'Instead of dragging a miniature, select Move. A pending tag remains until you choose a destination.',
    { pending: 'hero', pendingText: '1 · Pick destination', pick: [], labels: null, dial: null },
    'Details',
  ),
  tap('Choose a tile', 'three', 'Tap the supporting surface to move. Cancel leaves the piece where it was.', {
    heroAt: [1, 0],
    pending: null,
    status: 'Bryn moved',
  }),
])
topic('catalogue', dm, 'Find and place a prop', 'box', 'build', [
  place(),
  press(
    'Prop',
    'Choose a category. The collection filter narrows the list further.',
    'Category · Prop',
    'Monster',
    'Hero',
  ),
  press(
    'Wilds',
    'Use Wilds for trees and shrubs. The page arrows browse more variations.',
    'Collection · Wilds',
  ),
  type('Search', 'pine', 'Type pine to search across categories.', 'Pine · Wilds'),
  press('Pine', 'Pick a design thumbnail to take it to the map.', 'Tap a surface', 'Birch'),
  tap('Place the pine', 'two', 'Tap a supporting tile. End placement when you have enough copies.', {
    place: 'pine',
    status: 'Pine placed',
  }),
  press(
    'Cancel tool',
    'Leave the placement tool. Recent designs stay available in the catalogue.',
    'Select mode',
  ),
])
topic('details', dm, 'Edit, copy and delete', 'copy', 'party', [
  tap('Select the crate', 'crate', 'Tap the crate, then open Details.', { pick: ['crate'] }),
  details(),
  type('Display name', 'Supplies', 'Name this instance so you can find it through Pieces.', {
    labels: { crate: 'Supplies' },
  }),
  press('Main colour', 'Choose a new colour for this piece.', { box: { color: '#488492' } }),
  slide('Size', 1, 1.5, 3, 'Scale the object without editing its source design.', { boxScale: 1.5 }, 0.05),
  press('Copy', 'Duplicate the selected piece. Move the copy into its own space.', {
    copy: 'crate',
    pick: ['copy'],
  }),
  press('Delete piece', 'Remove the duplicate. Undo and Redo are available from Menu.', {
    copy: null,
    pick: [],
  }),
  press('Undo', 'Restore the deleted copy.', { copy: 'crate' }, 'Redo'),
])
topic(
  'roster',
  dm,
  'Find and highlight pieces',
  'list-filter',
  'party',
  [
    press(
      'Pieces',
      'In Move, open Pieces. You can also use Menu → Pieces while building.',
      'Pieces',
      'Place',
    ),
    press(
      'Characters',
      'Choose Characters for PCs and NPCs on the board. Co-DMs see the pieces shared with them.',
      'Characters',
    ),
    rosterRow(
      'Characters',
      'friend',
      'Select Ash',
      'Tap a name to activate the character while keeping the current framing.',
      {
        pick: ['friend'],
        labels: { friend: 'Ash' },
        status: 'Ash selected',
      },
    ),
    press('Pieces', 'Return to Pieces to compare a hero’s sight with the full list.', 'Pieces'),
    press(
      'Visible monsters',
      'Under In sight of, Whole party lists only the monsters every hero can see.',
      'Visible monsters',
    ),
    press(
      'Bryn',
      'Set In sight of to Bryn. The wolf is in clear sight. The invisible spider stays off this list.',
      { eye: 'hero', status: 'Bryn’s view' },
      'Whole party',
    ),
    rosterRow(
      'Visible monsters',
      'wolf',
      'Focus on the wolf',
      'Tap the focus icon beside the wolf. The camera centres on the monster.',
      {
        pick: ['wolf'],
        labels: { wolf: 'Wolf' },
        panX: 1,
        panZ: -1,
        zoom: 0.62,
        status: 'Wolf in view',
      },
      true,
    ),
    press('Frame', 'Frame the whole board to see the invisible spider again in Move.', {
      pick: [],
      labels: null,
      zoom: 1,
      panX: 0,
      panZ: 0,
      status: 'Map in view',
    }),
    press('Pieces', 'Open Pieces again to find a monster beyond the party’s sight.', 'Pieces'),
    press(
      'All monsters',
      'In Move or Build, this list includes every monster available to you as a DM. Host secrets stay off co-DM devices.',
      'All monsters',
    ),
    rosterRow(
      'All monsters',
      'spider',
      'Select the spider',
      'Tap the spider’s name to activate it. The camera stays put and the creature remains invisible to Bryn.',
      {
        pick: ['spider'],
        labels: { spider: 'Invisible' },
        status: 'Spider selected',
      },
    ),
    details(),
    press('Group', 'Assign a group such as NPC, Monster, Trap or Important.', {
      labels: { spider: 'Important' },
      zoom: 1,
      panX: 0,
    }),
    press(
      'Favourite',
      'Pin the design to Favourites in the catalogue. This is separate from freezing a revision.',
      'Saved to Favourites',
    ),
    display(),
    press(
      'Important',
      'Under Highlight choose one or more groups. Toggle a group again to remove the emphasis.',
      {
        pick: ['spider'],
        labels: { spider: 'Important' },
      },
    ),
  ],
  { spider: true, noBox: true },
)
topic('all-pieces', dm, 'Find a prop in All pieces', 'rows-3', 'party', [
  press('Pieces', 'In Move, open Pieces to find props as well as characters.', 'Pieces'),
  press('All pieces', 'Switch to All pieces. This view includes available scenery and lights.', 'All pieces'),
  type(
    'Search pieces',
    'crate',
    'Type the name of the piece. This filters the list on your screen.',
    'Crate',
  ),
  rosterRow(
    'All pieces',
    'crate',
    'Focus on the crate',
    'Tap the focus icon beside the crate to find it on the map.',
    {
      pick: ['crate'],
      labels: { crate: 'Crate' },
      panX: 2,
      panZ: 1,
      zoom: 0.63,
      status: 'Crate selected',
    },
    true,
    'crate',
  ),
  drag(
    'Move the crate',
    'crate',
    'three',
    'The crate is already selected, so you can drag it onto the road.',
    {
      crateAt: [1, 0],
      pick: [],
      labels: null,
      status: 'Crate moved',
    },
  ),
])
topic(
  'distant',
  dm,
  'Focus on a distant character',
  'focus',
  'party',
  [
    press(
      'Pieces',
      'In Move on an atlas, open Pieces. Here Bryn is in the loaded area and Ash is a hundred grids away.',
      'Pieces',
    ),
    press('Characters', 'Find Ash. Distant marks a character outside this part of the map.', 'Characters'),
    rosterRow(
      'Characters',
      'sample',
      'Select Ash',
      'Tap the name. The selection changes, but the map still shows Bryn.',
      {
        card: ['Ash · Distant', 'Focus to load this region', 'focus'],
        status: 'Ash selected',
      },
    ),
    pressIcon(
      'focus',
      'Load region',
      'Use Load region to load the region around Ash. In a draft, apply or discard your changes before travelling.',
      {
        empty: true,
        snow: true,
        brushWide: true,
        card: null,
        sampleAt: [0, 0],
        sampleAttrs: { role: 'npc', name: 'Ash' },
        pick: ['sample'],
        labels: { sample: 'Ash' },
        zoom: 0.72,
        status: 'Ash in view',
      },
    ),
    press(
      'Details',
      'Open Details for the selected character. Focusing brought your camera here without moving either miniature.',
      'Ash · Details',
    ),
  ],
  {
    solo: true,
    noWolf: true,
    sample: 'ranger',
    sampleAt: [100, 0],
    sampleAttrs: { role: 'npc', name: 'Ash', distant: true },
  },
)
topic('doors', dm, 'Doors, locks and chests', 'door-open', 'light', [
  tap('Select the chest', 'chest', 'Select a chest or door with an opening state.', { pick: ['chest'] }),
  details(),
  press('Lock', 'Lock the moving part. Unlock it before changing the angle.', 'Chest locked', 'Open'),
  press('Unlock', 'Allow the part to move again.', 'Chest unlocked', 'Open'),
  press(
    'Open',
    'Open the lid. Doors can change a character’s sight as they move.',
    { open: true, angle: 90 },
    'Lock',
  ),
  slide('Opening angle', 90, 45, 115, 'Set the opening angle to 45 degrees for a half-open chest.', {
    angle: 45,
  }),
  press('Close', 'Return the lid to its resting state.', { open: false, angle: 0 }),
])
topic('carrier', dm, 'Link a rider to a boat', 'link', 'boat', [
  chooseHero(),
  details(),
  press('Move with another piece', 'Choose the rider first, then select the boat as its carrier.', {
    labels: null,
    pending: 'hero',
    pendingText: '1 · Pick carrier',
  }),
  tap('Tap the boat', [0.63, 0, 0.18], 'The rider now keeps its offset from the boat.', {
    pick: ['boat'],
    pending: null,
    status: 'Rider linked',
  }),
  tap('Select the boat', [0.53, 0, 0.22], 'Tap the carrier directly before dragging it.', {
    pick: ['boat'],
    status: 'Boat selected',
  }),
  drag(
    'Sail together',
    [0.53, 0, 0.22],
    'right',
    'Drag the carrier. Linked pieces travel with it and turn together.',
    { heroAt: [1.5, 0, 0.29], boatAt: [1.5, 0, 0], status: 'Both pieces moved' },
  ),
  press('Detach from carrier', 'Select the rider and detach it in Details to move it independently.', {
    pick: ['hero'],
    status: 'Detached',
  }),
])
topic(
  'senses',
  dm,
  'Lighting and special sight',
  'eye',
  'gate',
  [
    press('Normal', 'In a dark room Bryn sees the nearby lantern. The wolf is outside its normal reach.', {
      filtered: 'hero',
      sight: 'normal',
      status: 'Normal sight',
    }),
    press('Low', 'Give Bryn low light sight. Light sources reach twice as far for that character.', {
      sight: 'low',
      status: 'Low light',
    }),
    press('Dark', 'Dark sight lets a character see nearby targets even in darkness.', {
      sight: 'dark',
      status: 'Dark sight',
    }),
    press('Invisible', 'Set the wolf to Invisible in the DM view. Here is Bryn’s resulting view.', {
      invisible: true,
      status: 'Wolf concealed',
    }),
    press(
      'True',
      'True sight reveals invisible pieces in range. Obstacles and host-only secrets still apply.',
      {
        sight: 'true',
        status: 'Wolf visible',
      },
    ),
  ],
  { night: true, noDoor: true },
)
topic('private', host, 'Keep a surprise private', 'lock', 'party', [
  place(),
  press(
    'Place privately',
    'Enable this before placing a new secret. A previously shared piece may already be known.',
    { status: 'Private placement' },
  ),
  press('Trap', 'Choose a trap from the catalogue.', 'Tap to place privately'),
  tap('Place the trap', 'next', 'The DM gets a private indicator. Even co-DMs do not receive this piece.', {
    trap: true,
    labels: { trap: 'Host only' },
  }),
  press('Preview Table', 'Check the published view. Both the trap and hidden pieces stay off the table.', {
    trap: false,
    labels: {},
    status: 'Public view',
  }),
  press('Pieces', 'Back in Move use Pieces to return to the secret.', {
    trap: true,
    labels: { trap: 'Host only' },
  }),
  press(
    'Host only',
    'Toggle Host only off when ready to share. A hidden piece also needs Hidden switched off.',
    {
      labels: { trap: 'Shared' },
    },
  ),
])

group = 'Building maps'
topic('sculpt', dm, 'Sculpt one grid face', 'mountain', 'build', [
  press(
    'Build',
    'Enter Build. Start with the sculpting tool to change terrain height.',
    'Build mode',
    'Move',
    'Play',
  ),
  tap('Select one tile', 'two', 'Tap one grid face. The Lift and side handles appear on the map.', {
    pick: ['two'],
    handles: 'North',
  }),
  drag(
    'Pull the height handle',
    'lift',
    'liftUp',
    'Drag Lift upward to raise the selected tile. Drag down to lower it, or use the hand tool in Sculpt.',
    { rise: 1, status: 'Height +1 grid' },
  ),
  press(
    'Lower',
    'Use the down control for a smaller adjustment.',
    { rise: 0.75, status: 'Height +¾ grid' },
    'Raise',
  ),
  press(
    'Grid step',
    'In Sculpt set the step to half a grid. A quarter or three-quarter step also works.',
    'Step · ½',
  ),
  press(
    'Raise',
    'Each press now raises the selected tile by half a grid.',
    { rise: 1.25, status: 'Height +1¼ grids' },
    'Lower',
  ),
])
topic(
  'plane',
  dm,
  'Select a connected plane',
  'layers',
  'build',
  [
    chooseTile(),
    tap(
      'Tap the face again',
      'two',
      'Expand to touching faces on this plane. Raised ledges stay outside the selection.',
      { pick: ['one', 'two', 'three'], status: 'Connected plane' },
    ),
    tap(
      'Remove the middle',
      'two',
      'Multi switches on automatically. Tap a selected tile to toggle it out.',
      {
        pick: ['one', 'three'],
        status: '2 tiles',
      },
    ),
    tap('Add a separate tile', 'left', 'Pick another surface to extend the selection.', {
      pick: ['one', 'three', 'left'],
      status: '3 tiles',
    }),
    press('Cancel tool', 'Clear the group before selecting another area.', { pick: [] }),
  ],
  { plane: true },
)
topic('box', dm, 'Select opposite corners', 'square-dashed', 'build', [
  press('Box', 'Use Box to select a rectangle instead of a single tile.', 'Choose first corner', 'Multi'),
  tap(
    'Set the first corner',
    'start',
    'The first corner stays marked while TableVeil waits for the opposite corner.',
    {
      pending: 'start',
      pendingText: '1 · Pick opposite corner',
      pick: ['start'],
      status: 'Choose second corner',
    },
  ),
  tap('Set the second corner', 'end', 'The outline expands to the complete rectangle.', {
    pending: null,
    pick: ['start', 'one', [-1, -1], 'two', [0, 1], [0, -1], 'three', 'next', 'end'],
    status: '9 tiles',
  }),
  press('Cancel tool', 'Clear the completed selection or cancel a pending corner.', { pick: [] }),
])
topic(
  'handle',
  dm,
  'Use the side handle',
  'chevrons-up-down',
  'build',
  [
    tap(
      'Choose the block',
      [0, 0, 1],
      'Select a raised block in Sculpt. The handle next to Lift shows the active edge.',
      { pick: ['two'], handles: 'North' },
    ),
    tap('Tap the edge', 'edge', 'Tap to cycle North, East, South and West. Stop on East.', {
      handles: 'East',
      side: true,
    }),
    drag('Drag right', 'edge', 'edgeOut', 'Drag the edge handle right to pull the block out by one grid.', {
      extend: true,
      pick: ['three'],
      status: 'Pulled out',
    }),
    drag('Drag left', 'edge', 'edgeIn', 'Drag the same handle left to remove the outer layer.', {
      extend: false,
      pick: ['two'],
      status: 'Pushed in',
    }),
  ],
  { rise: 1 },
)
topic(
  'sides',
  dm,
  'Push and pull block sides',
  'cuboid',
  'build',
  [
    tap(
      'Pick a side',
      [0.48, 0, 0.68],
      'Aim at a raised block’s side. The horizontal control follows the chosen face.',
      { pick: ['two'], side: true, status: 'East side' },
    ),
    drag(
      'Pull outward',
      [0.48, 0, 0.66],
      [1.5, 0, 0.66],
      'Pull out one block beyond the selected side. You can also use Pull out in Sculpt.',
      { extend: true, pick: ['three'], status: 'Extended east' },
    ),
    press(
      'Push in',
      'Remove the outside layer from that direction.',
      { extend: false, pick: ['two'] },
      'Pull out',
    ),
  ],
  { rise: 1, angleCam: 0.94 },
)
topic('slope', dm, 'Make a ramp or corner', 'triangle', 'build', [
  chooseTile(),
  press('Sculpt', 'In Gradient, choose the side or corner you want to lift.', 'Gradient', 'Surfaces'),
  press('North side', 'Choose the two north corners together. The other end stays level.', {
    status: 'North side · ½ grid',
  }),
  press('Slope +', 'Raise the north side by half a grid.', { slope: 0.5, status: 'Half slope' }, 'Slope −'),
  press(
    'Slope +',
    'Raise it another half grid to create a full-height ramp.',
    { slope: 1, status: 'One-grid ramp' },
    'Slope −',
  ),
  press('Flatten', 'Reset all four corners to their base elevation.', { slope: 0, status: 'Level surface' }),
])
topic(
  'limits',
  dm,
  'Stack blocks with separate bounds',
  'square-stack',
  'build',
  [
    chooseTile(),
    press(
      'Sculpt',
      'Open Block limits for this tile. Lower is the underside and Upper is the height of the top face.',
      { status: 'Block limits · −1 to 0' },
      'Surfaces',
    ),
    type(
      'Lower',
      '-1',
      'Keep the underside at minus one. A finite block needs space between its lower and upper faces.',
      { status: 'Lower · −1' },
    ),
    type('Upper', '0.5', 'Raise only the upper face to half a grid above zero.', { status: 'Upper · 0.5' }),
    press(
      'Apply bounds',
      'Apply the height range to the selected block. You can see the new top above the road.',
      { rise: 0.5, status: 'Bounded · −1 to 0.5' },
      'Add layer',
    ),
    type(
      'Lower',
      '2',
      'For the second layer, set its underside to two. The gap above the first block will stay open.',
      { status: 'Next lower · 2' },
    ),
    type('Upper', '2.5', 'Set the new top to two and a half to create a half-grid-thick slab.', {
      status: 'Next upper · 2.5',
    }),
    press(
      'Add layer',
      'Add another solid above the same square. Apply bounds would change the original block.',
      {
        layer: true,
        pick: [],
        layerBase: 2,
        layerTop: 2.5,
        layerSelected: true,
        status: 'Two separate blocks',
      },
      'Apply bounds',
    ),
    drag(
      'Look into the gap',
      'screen',
      'screenRight',
      'In View, drag one finger or the left mouse button. Look between the slab and the original floor.',
      { pitch: 0.18, angleCam: 1.21, status: '1.5 grids clear' },
      'orbit',
    ),
  ],
  { pitch: 0.35, panY: 0.75, angleCam: 0.5 },
)

topic(
  'infinite',
  dm,
  'Leave a block open at one end',
  'arrow-up-from-line',
  'build',
  [
    chooseTile(),
    press('Sculpt', 'In Block limits, select which end should extend indefinitely.', {
      status: 'Block limits',
    }),
    press(
      'Open below',
      'Choose this for a floor that extends downwards without a lower face. Its top remains at zero.',
      { status: 'No lower limit' },
      'Open above',
    ),
    press(
      'Apply bounds',
      'The floor now has no underside. Its top is still a usable, selectable surface.',
      { openBelow: true, status: 'Floor · Open below' },
      'Add layer',
    ),
    tap(
      'Select the overhead slab',
      [0, 0, 2.5],
      'Tap the block above the floor. Its underside is two grids above the floor.',
      { pick: [], layerSelected: true, status: 'Upper slab · 2 to 2.5' },
    ),
    press(
      'Open above',
      'Use Open above on a ceiling. Rock fills the space above the underside without a top face.',
      { status: 'No upper limit' },
      'Open below',
    ),
    press(
      'Apply bounds',
      'Look between the floor and ceiling. The gap remains open even though both solids extend away from it.',
      { openAbove: true, layerSelected: false, status: 'Ceiling · Open above' },
    ),
    tap(
      'Inspect the floor',
      'two',
      'Choose the lower surface and use cutaway to see into the opening. The overhead solid is still there.',
      { localPick: 'two', focusFloor: true, pitch: 1.12, status: 'Cutaway · Ground' },
    ),
  ],
  { layer: true, layerBase: 2, layerTop: 2.5, pitch: 0.29, angleCam: 0.65, panY: 0.8 },
)
topic('ceiling', dm, 'Cut a tile and stack floors', 'square-stack', 'build', [
  chooseTile(),
  press('Delete', 'Remove the selected tile. Move any characters clear before removing their support.', {
    hole: true,
    pick: [],
  }),
  tap('Select empty space', 'two', 'Tap the blank cell at the current working height.', { pick: ['two'] }),
  press('Build on empty space', 'Add a block at the empty location.', { hole: false }),
  press('Ceiling +3', 'Stack a ceiling above this tile. Use floor slicing to reach the lower level.', {
    ceiling: true,
    status: 'Upper level · +3',
  }),
])
topic(
  'surface',
  dm,
  'Change a single surface',
  'paint-bucket',
  'build',
  [
    tap('Choose the top', [0, 0, 1], 'Select the top face of a raised block.', { pick: ['two'] }),
    press('Surfaces', 'Browse textures or select a material from the list.', 'Material', 'Sculpt'),
    press('Planks', 'Select planks and keep Face set to Top.', 'Top · Planks', 'Stone'),
    press(
      'One face',
      'Apply wood to the top. The sides keep their original material.',
      { face: 'planks' },
      'Whole block',
    ),
    press(
      'Whole block',
      'Replace the block’s material on every face. Face overrides are cleared.',
      { face: null, block: 'planks' },
      'One face',
    ),
  ],
  { rise: 1 },
)
for (const [id, title, icon, name, source, fx] of [
  ['paint', 'Paint a path', 'paintbrush', 'Paving', 'Surfaces', { brush: 'paving' }],
  ['trees', 'Paint a row of trees', 'trees', 'Pine', 'Place', { brushProp: 'pine' }],
  ['flames', 'Paint fire and effects', 'flame', 'Fire', 'Effects', { effects: 'fire', many: true }],
]) {
  topic(id, dm, title, icon, 'build', [
    press(source, 'In Build, choose the kind of brush you want to use.', source),
    press(name, 'Select ' + name.toLowerCase() + ' as your brush.', 'Brush · ' + name),
    press('Paint', 'Enable continuous painting. Start on the first tile of the stroke.', {
      status: 'Paint on',
    }),
    drag(
      'Paint across three tiles',
      'one',
      'three',
      'Press and drag across the highlighted route. Lift to finish this stroke.',
      { ...fx, status: 'Stroke applied' },
    ),
    press(
      'Undo',
      'Undo the last stroke to recover the previous tiles.',
      { brush: null, brushProp: null, effects: null, status: 'Stroke undone' },
      'Redo',
    ),
    press(
      'Redo',
      'Redo the stroke. Leave Paint when you want to move the camera again.',
      { ...fx, status: 'Stroke restored' },
      'Undo',
    ),
  ])
}
topic('brush', dm, 'Control brush size and spacing', 'brush', 'build', [
  press(
    'Brush settings',
    'Select Pine from Place. Before painting, use the gear beside Paint or the Brush button.',
    'Paint brush',
    'Paint',
  ),
  press(
    '3 tiles',
    'Set Brush width. Choose one, three, five or seven tiles and a round or square shape.',
    { status: '3 tiles' },
    '1 tile',
    '5 tiles',
  ),
  press(
    'Square',
    'Choose Square to reach across the entire brush footprint.',
    { status: '3 × 3 tiles' },
    'Round',
  ),
  press(
    '2 grids',
    'Set Min. spacing so neighbouring trees have room.',
    { status: 'Spacing · 2 grids' },
    '1 grid',
  ),
  press(
    'Vary size & turn',
    'Vary individual trees for a natural line. Allow stacking lets you paint over occupied spots.',
    { status: 'Variation on' },
    'Allow stacking',
  ),
  press('Paint', 'Start the brush. Leave the brush to resume normal camera controls.', 'Paint · Pine'),
  drag('Plant a grove', 'one', 'three', 'Paint a short row. Release to commit the stroke in one edit.', {
    brushWide: true,
    status: 'Grove planted',
  }),
  press('Done', 'Leave painting mode. Use Undo to remove the whole stroke.', 'Brush stopped', 'Undo'),
])
topic('masonry', dm, 'Paint walls and roofs', 'brick-wall', 'build', [
  place(),
  press(
    'Stone wall',
    'In Build, open Place, select the Wall category and choose stone wall.',
    'Tap to place',
  ),
  press('Brush settings', 'Set the brush width and choose the edge for the wall.', 'Grid line', 'Paint'),
  press('North', 'Use the north grid line for each touched tile.', { status: 'North edge' }, 'East'),
  press('Paint', 'Enable the brush. Matching segments follow the selected grid line.', 'Wall brush'),
  drag('Paint the wall', 'one', 'three', 'Drag over the row and release to build the wall.', { wall: true }),
  press(
    'Straw roof',
    'Leave the brush, choose a roof in Place and enable Paint again. Roof height follows the surface.',
    { status: 'Roof brush' },
  ),
  drag('Paint the roof', 'one', 'three', 'Sweep across the row again. Remove unneeded segments from Walls.', {
    roof: true,
  }),
  press('Done', 'Return to ordinary selection.', 'Brush stopped'),
])
topic(
  'river',
  dm,
  'Carve a stream or a pool',
  'waves',
  'build',
  [
    press('Surfaces', 'Start with a line of selected tiles. Open Surfaces.', '3 tiles', 'Sculpt'),
    press('Water', 'Pick water, acid or lava. Each has its own animated surface.', 'Water', 'Acid', 'Lava'),
    slide(
      'Liquid depth',
      0.25,
      0.75,
      2,
      'Set the channel depth to three quarters of a grid.',
      { depth: 0.75 },
      0.05,
    ),
    press(
      'Dig & fill',
      'Dig into the chosen tiles and fill the trench. Fill alone leaves the ground elevation unchanged.',
      { river: true, pick: [], status: 'Water · ¾ grid' },
      'Fill',
    ),
    slide(
      'Current direction',
      60,
      90,
      360,
      'Align the current with the channel. Direction is measured in degrees.',
      { flow: 90 },
      15,
    ),
    slide('Flow speed', 1, 0, 3, 'Set flow speed to zero for a still pool.', { flowSpeed: 0 }, 0.1),
    press('Drain liquid', 'Remove the liquid while retaining the trench.', { river: false, drained: true }),
  ],
  { pick: ['one', 'two', 'three'] },
)
topic(
  'walls',
  dm,
  'Construct a door and roof',
  'brick-wall',
  'build',
  [
    press(
      'Walls',
      'With a row selected, choose the wall type and the grid line to build on.',
      'Walls & roofs',
    ),
    press(
      'North',
      'Choose North for one edge. Perimeter follows the outside of an area.',
      'North edge',
      'Perimeter',
    ),
    press('Build', 'Create one wall segment on each selected grid line.', { wall: true, pick: [] }, 'Remove'),
    tap('Choose the centre', 'two', 'Select the centre tile, then choose Door in Structure.', {
      pick: ['two'],
    }),
    press('Door', 'Use Build on the same grid line to replace that section with a door.', {
      wall: 'door',
      pick: [],
    }),
    press('Roof', 'Select the row again and choose a roof. Build places it above the tiles.', { roof: true }),
    press(
      'Remove',
      'Choose the matching structure type and remove it from those tiles.',
      { roof: false },
      'Build',
    ),
  ],
  { pick: ['one', 'two', 'three'] },
)
topic(
  'stamp',
  dm,
  'Stamp a copied area',
  'copy-plus',
  'build',
  [
    chooseTile(),
    press('More', 'Open Build tools. Selected pieces, materials and heights travel together.', 'Build tools'),
    press(
      'Copy area',
      'Capture the current selection. Here the square contains a pine.',
      '1 tile · 1 piece',
      'Stamp',
    ),
    press(
      'Stamp',
      'Start placement. Stamping replaces the destination surface and adds copies of the pieces.',
      { pending: 'place', pendingText: '1 · Pick stamp location' },
      'Copy area',
    ),
    tap('Choose a destination', 'three', 'Place the duplicate beside the original. Undo reverses the edit.', {
      copy: 'pine',
      pick: [],
      pending: null,
    }),
  ],
  { place: 'pine' },
)
topic(
  'scatter',
  dm,
  'Scatter natural props',
  'trees',
  'build',
  [
    press('More', 'Select an area and open More. Under Scatter choose an object.', 'Scatter'),
    press('Pine', 'Select a pine or another prop that fits the location.', 'Object · Pine'),
    slide(
      'Coverage',
      0.35,
      0.65,
      1,
      'Raise coverage to make an area denser. Leave space for miniatures.',
      { status: '65% coverage' },
      0.05,
    ),
    press('Fill selection', 'Scatter copies through the area. Undo before trying a different density.', {
      scatter: true,
      pick: [],
      status: 'Pines scattered',
    }),
  ],
  { pick: ['start', 'one', [-1, -1], 'two', [0, 1], [0, -1], 'three', 'next', 'end', 'left'] },
)
topic(
  'seal',
  host,
  'Withhold an area',
  'lock',
  'build',
  [
    press('More', 'Select the surfaces to withhold before sharing your world.', 'Build tools'),
    press(
      'Host only',
      'Withhold selected tiles and their current contents. The host keeps the full map.',
      { status: 'Host only · 2 tiles' },
      'Share tiles',
    ),
    press('Preview Table', 'Check the published result. The stored private area stays on the host.', {
      privateArea: true,
      pick: [],
      place: null,
      status: 'Public preview',
    }),
    press(
      'Share tiles',
      'Back in Build, reselect the area and share it. Separately private pieces need their own reveal.',
      { privateArea: false, place: 'chest', status: 'Area shared' },
    ),
  ],
  { pick: ['two', 'three'], place: 'chest' },
)

group = 'Light, weather and effects'
topic('sun', dm, 'Set the sun and work light', 'sun', 'brook', [
  press(
    'Lighting',
    'Open Lighting in Menu. These settings affect the shared scene when published.',
    'Light & weather',
  ),
  press(
    'Dusk',
    'Use a preset as your starting point.',
    { warm: true, sun: 1.1, ambient: 0.92 },
    'Day',
    'Night',
  ),
  slide(
    'Sun direction',
    135,
    270,
    360,
    'Turn the light around the map. Sun colour controls its tint.',
    { sunX: -10 },
    15,
  ),
  slide('Sun elevation', 47, 15, 90, 'Lower the angle for light from the horizon.', { elevation: 2 }),
  slide(
    'Ambient light',
    0.45,
    0.2,
    1.6,
    'Reduce the background light to .2. Sun strength controls the direct light.',
    { ambient: 0.42 },
    0.05,
  ),
  press(
    'Work light',
    'In Build, temporarily brighten your own view while you edit.',
    { work: true, status: 'Builder view' },
    'Cursor lamp',
  ),
  press(
    'Cursor lamp',
    'Turn off Work light and try a cursor lamp. Move the cursor away to inspect the true lighting.',
    { work: false, cursor: true, status: 'Temporary lamp' },
  ),
])
topic('weather', dm, 'Set weather and haze', 'cloud-rain', 'brook', [
  press('Lighting', 'Open Weather inside Light & weather. Choose conditions for the whole scene.', 'Weather'),
  press('Rain', 'Rain falls across exposed tiles.', { weather: 'rain' }, 'Wind', 'Snow'),
  press(
    'Storm',
    'Combine rain and lightning. Choose Still effects in Display to freeze motion.',
    { weather: 'storm', warm: true },
    'Clear',
  ),
  slide('Haze', 0.1, 0.6, 1, 'Increase haze to soften distant objects.', { fog: true }, 0.05),
  press('Clear', 'Return to clear weather. Reset haze separately if needed.', {
    weather: 'clear',
    fog: false,
  }),
])
topic(
  'lamp',
  dm,
  'Adjust a lantern',
  'lightbulb',
  'light',
  [
    tap('Select the lantern', 'lamp', 'Choose an existing light, or use Light sources to place one.', {
      pick: ['lamp'],
    }),
    details(),
    press('Turn on', 'Toggle the light on. Carried torches and lanterns can also be switched.', {
      lit: true,
    }),
    slide(
      'Light reach',
      2,
      6,
      12,
      'Set the range to six grids. Double-check the result from a character’s perspective.',
      { reach: 6 },
      0.5,
    ),
    slide('Intensity', 1, 3, 5, 'Raise intensity for a brighter centre.', { brightness: 6 }, 0.1),
    press('Light colour', 'Choose a cooler tint. Beam width and Falloff further shape a light.', {
      lightColour: '#69cbff',
    }),
    press('Turn off', 'Switch the lantern off without deleting it.', { lit: false }),
  ],
  { night: true, lit: false, reach: 2 },
)
topic('effects', dm, 'Shape a local effect', 'sparkles', 'build', [
  press('Effects', 'Choose an effect in Build. An effect is a movable piece on your map.', 'Effects'),
  press('Smoke', 'Select a smoke volume.', 'Tap a surface', 'Fire', 'Mist'),
  tap('Place smoke', 'two', 'Place one effect at the centre. Find it again through Pieces if needed.', {
    effects: 'smoke',
  }),
  slide(
    'Height',
    1,
    2,
    4,
    'In Details set the effect’s height. Radius controls its width.',
    { fx: { height: 2, radius: 1.2 } },
    0.1,
  ),
  slide(
    'Density',
    0.6,
    1,
    1,
    'Increase particle density. Speed and opacity control movement and transparency.',
    { fx: { height: 2, radius: 1.2, density: 1 } },
    0.05,
  ),
  press('Turn off', 'Turn off the effect to keep it ready for later.', { effects: null }),
])
topic(
  'cues',
  dm,
  'Record and replay a cue',
  'sparkle',
  'light',
  [
    press(
      'Scene cues',
      'In Build → More, capture lighting, weather, poses and supported object states.',
      'Scene cues',
    ),
    press(
      'Save current scene',
      'Save the current lit lantern and shut chest. Cues stay on this device.',
      'Name the cue',
    ),
    type('Name', 'Arrival', 'Choose a memorable cue name.', 'Arrival saved'),
    press('Open', 'Change the chest and switch the lantern off in Details.', {
      open: true,
      lit: false,
      status: 'Changed state',
    }),
    press(
      'Arrival',
      'Run the saved cue. Existing pieces return to the recorded state without changing position or secrecy.',
      { open: false, lit: true, status: 'Cue recalled' },
    ),
    press('Delete cue', 'Remove the cue when it is no longer needed. The map stays as it is.', 'Cue removed'),
  ],
  { night: true },
)

group = 'Miniatures and the waiting room'
const buildA = { body: 'broad', arms: 'bracers', legs: 'greaves', skin: '#a36a48' }
const faceA = { head: 'hair', pose: 'stand', weapon: 'none', hair: '#7b3c1b', eyeColor: '#387e86' }
const lookA = { ...faceA, face: 'smiling', eyeSpacing: 1.2 }
topic('hero', play, 'Make a character', 'user-round-plus', 'hero', [
  press(
    'Hero',
    'Open Choose character while waiting, or Heroes in Move. Start on the Hero tab.',
    'Character creator',
    'Body',
    'Face',
  ),
  press(
    'Mage',
    'Pick Mage as your starting style. Changing styles resets clothing and proportions.',
    { actor: 'mage' },
    'Knight',
    'Scout',
  ),
  type('Name', 'Sage', 'Give the miniature a name. Here we’ll call our mage Sage.', {
    labels: { hero: 'Sage' },
  }),
  press(
    'Wave',
    'Choose a pose. The staff follows the arm when the pose changes.',
    { look: { pose: 'wave' } },
    'Guard',
    'Run',
  ),
  drag(
    'Orbit the model',
    'screen',
    'screenRight',
    'In the character creator, drag to turn the preview. Pinch or use + and − to zoom.',
    { angleCam: 2.9 },
  ),
  press(
    'Frame',
    'Frame returns the miniature to view. Spin rotates the preview automatically.',
    { angleCam: 0.35, zoom: 1 },
    'Spin',
  ),
  press('Save', 'Keep Sage and the scene on this device. You can return to either from Saved.', {
    status: 'Saved locally',
  }),
])
topic(
  'body',
  play,
  'Adjust build and proportions',
  'person-standing',
  'hero',
  [
    press('Body', 'Choose Body to change the silhouette and skin colour.', 'Body', 'Hero', 'Face'),
    press(
      'Broad',
      'Choose Broad in Build. Try different builds before tuning the proportions.',
      { look: { body: 'broad' } },
      'Slim',
      'Stout',
    ),
    press('Bracers', 'Set Arms to Bracers, Legs to Greaves and choose a skin colour.', { look: buildA }),
    slide(
      'Height',
      1,
      1.2,
      1.4,
      'Set height to 1.2 for a taller miniature.',
      { look: { ...buildA, heightScale: 1.2 } },
      0.05,
      0.7,
    ),
    slide(
      'Width',
      1,
      0.8,
      1.4,
      'Narrow the torso to .8. Head size has its own control.',
      { look: { ...buildA, heightScale: 1.2, widthScale: 0.8 } },
      0.05,
      0.7,
    ),
    press(
      'Save',
      'Save the new proportions. You can also keep several versions in Saved.',
      'Proportions saved',
    ),
  ],
  { actor: 'hero' },
)
topic(
  'face',
  play,
  'Sculpt a face',
  'palette',
  'hero',
  [
    press(
      'Face',
      'The Face tab centres the head. The pose and held item are temporarily set aside.',
      { zoom: 0.38, panY: 1.26, look: faceA },
      'Body',
      'Gear',
    ),
    press(
      'Smiling',
      'Choose a head and expression. Hair, eyes and skin each have a colour picker.',
      { look: { ...faceA, face: 'smiling' } },
      'Calm',
      'Stern',
    ),
    slide(
      'Eye spacing',
      1,
      1.2,
      1.3,
      'Widen eye spacing. For a stronger expression also adjust brow tilt.',
      { look: lookA },
      0.05,
      0.75,
    ),
    slide(
      'Hair length',
      1,
      1.45,
      1.5,
      'Lengthen the hair and try a lighter colour. Nose and mouth size adjust independently.',
      { look: { ...lookA, hairLength: 1.45, hair: '#dcaa46' } },
      0.05,
      0.3,
    ),
    press('Hero', 'Return to the full miniature. The held item and pose reappear.', {
      zoom: 1,
      panY: 0.63,
      look: { ...lookA, hairLength: 1.45, hair: '#dcaa46', weapon: 'sword', pose: 'guard' },
    }),
  ],
  { actor: 'hero' },
)
topic('gear', play, 'Dress and equip a hero', 'shield', 'hero', [
  press(
    'Gear',
    'Open Gear in the miniature creator. Choose a weapon or a handheld light.',
    'Gear',
    'Face',
    'Scene',
  ),
  press(
    'Lantern',
    'Equip a lantern in Weapon or light. It follows the hand.',
    { look: { weapon: 'lantern' } },
    'Axe',
    'Sword',
  ),
  press(
    'None',
    'Choose None under Armour to see the entire outfit.',
    { look: { weapon: 'lantern', armour: 'none' } },
    'Leather',
    'Plate',
  ),
  press('Clothing', 'Choose a deep red fabric. Trim controls the accent colour.', {
    look: { weapon: 'lantern', armour: 'none', color: '#95354c', accent: '#ffd07a' },
  }),
  press('Cloak', 'Try a cloak, then turn the miniature to inspect the fit from the back.', {
    look: { weapon: 'lantern', armour: 'cloak', color: '#95354c' },
    angleCam: 2.7,
  }),
  press('Save', 'Keep the new outfit in your local gallery.', 'Outfit saved'),
])
topic(
  'diorama',
  play,
  'Set the scene around a hero',
  'tent-tree',
  'hero',
  [
    press(
      'Scene',
      'The Scene tab lets you stage a portrait independently of the battle map.',
      'Scenery preset',
      'Gear',
      'Saved',
    ),
    press(
      'Glen',
      'Pick a preset to replace the scenery. Ground and sky colours adjust separately.',
      { scene: true },
      'Night camp',
    ),
    press('Add prop', 'Choose a rock under New prop and add it. You can include up to twelve props.', {
      sceneProp: true,
      propAt: [0.35, 0.85],
    }),
    slide(
      'Left / right',
      0.35,
      1,
      1.7,
      'Move the selected rock to the right. Back / front, Turn and Size adjust its placement.',
      { propAt: [1, 0.85] },
      0.05,
      -1.7,
    ),
    press(
      'Remove',
      'Remove just the selected prop. The other scenery stays.',
      { sceneProp: false },
      'Add prop',
    ),
    press(
      'Save',
      'Save a copy of this setting with your character. Only the miniature is sent to a DM.',
      'Portrait saved',
    ),
  ],
  { actor: 'ranger' },
)
topic('gallery', play, 'Manage saved characters', 'archive', 'hero', [
  press(
    'Saved',
    'Save your edits before switching characters. Open Saved to see the local gallery.',
    panel('2 characters', 'Bryn · Sage', 'Gallery', 'archive'),
  ),
  press(
    'Use',
    'Select Use beside Sage to load the character and stage.',
    { actor: 'mage', scene: true, card: null, labels: { hero: 'Sage' } },
    'Delete',
  ),
  press(
    'Save as copy',
    'In Saved, create an independent copy before changing Sage.',
    panel('3 characters', 'Original and copy are separate', 'Copy saved', 'copy'),
    'New hero',
  ),
  press(
    'Delete',
    'Select Delete beside the extra copy. Confirm appears only for that entry.',
    panel('Remove the copy?', 'Bryn and Sage will stay', 'Check entry', 'trash-2'),
    'Use',
  ),
  press(
    'Confirm',
    'Confirm to remove that saved copy from this device.',
    panel('2 characters', 'Bryn · Sage', 'Copy removed', 'archive'),
  ),
  press('New hero', 'Start another miniature with a fresh look. Save it to add it to this gallery.', {
    actor: 'hero',
    scene: false,
    labels: null,
    card: null,
  }),
])
topic('sendhero', 'player', 'Request a seat for your hero', 'user-round', 'hero', [
  press(
    'Choose character',
    'Join as Player. While the host prepares the map, choose a character.',
    'Waiting room',
  ),
  press(
    'Saved',
    'Pick a local character or create a new one.',
    panel('Gallery', 'Bryn · Sage', 'Saved characters', 'archive'),
  ),
  press('Use', 'Use Sage in this example. Check the name and equipment.', {
    actor: 'mage',
    scene: true,
    card: null,
    labels: { hero: 'Sage' },
  }),
  press(
    'Send to DM',
    'Ask the DM to place Sage. Your scenery stays on your device.',
    { scene: false, ...panel('Sage requested', 'Waiting for placement', 'Sent', 'user-round') },
    'Save',
  ),
  press('Edit character', 'Change a waiting miniature and resend if needed. The host assigns the seat.', {
    card: null,
    scene: true,
    status: 'Editing Sage',
  }),
])
topic('equip', dm, 'Fit gear and change poses', 'sword', 'hero', [
  chooseHero(),
  details(),
  press(
    'Weapon',
    'Choose Weapon and select a staff in the catalogue. Supported creatures can equip items too.',
    { look: { weapon: 'staff' } },
    'Armour',
  ),
  press('Armour', 'Choose Armour and select Leather. Inspect the fit from different angles.', {
    look: { weapon: 'staff', armour: 'leather' },
  }),
  press(
    'Kneel',
    'Set Pose to Kneel on a miniature supporting that pose. The equipped items follow.',
    { look: { weapon: 'staff', armour: 'leather', pose: 'kneel' } },
    'Stand',
    'Prone',
  ),
  press(
    'Empty hand',
    'Remove the held item. No armour similarly removes worn gear.',
    { look: { weapon: 'none', armour: 'leather', pose: 'kneel' } },
    'No armour',
  ),
  press(
    'Apply look',
    'For a larger change, use Customise miniature in Details, change the appearance and apply it.',
    { look: { ...buildA, pose: 'stand', weapon: 'none', armour: 'none' } },
  ),
])

group = 'Worlds and publishing'
const worlds = () =>
  press(
    'Worlds',
    'Tap the map name, or choose Worlds from Menu.',
    panel('Your worlds', 'Briarwater · Mill Crossing', 'Saved on this device', 'map'),
  )
topic(
  'valley',
  host,
  'Explore 10,000 squares',
  'mountain-snow',
  'brook',
  [
    press(
      'Copperleaf Valley',
      'Choose Copperleaf Valley from Home. This example has 100 rows and 100 columns, with 5,200 occupied squares.',
      { card: null, valley: true, still: true, zoom: 0.14, status: 'Central village' },
      'Worlds',
    ),
    press(
      'Overhead',
      'Hold the camera button and choose Overhead to fit the full valley in view. Follow the river past the bridges and find the orchard in the north-west.',
      { zoom: 1, pitch: 1.57, angleCam: 0, status: '100 × 100 · 10,000 squares' },
    ),
    flyIn({ zoom: 0.49, status: 'River crossing' }),
    drag(
      'Travel east',
      'screen',
      'screenRight',
      'Drag right to move east towards the river. The valley uses ordinary editable pieces and blocks.',
      { panX: 14, zoom: 0.28, status: 'Eastern bridge' },
    ),
    press(
      'Frame',
      'Return to the central village. On slower phones you can use Menu → Display to reduce detail.',
      {
        zoom: 0.14,
        angleCam: 0.37,
        pitch: 0.7,
        panX: 0,
        status: 'Village centre',
      },
    ),
  ],
  { card: ['Copperleaf Valley', '100 × 100 · Varying heights', 'mountain-snow'], status: 'Home' },
)
topic('worlds', host, 'Start a world and set scale', 'map', 'brook', [
  worlds(),
  press(
    'New world',
    'Create a separate world. Choose a smaller grid on slower devices.',
    panel('New world', '9 × 9 to 100 × 100', 'Grid size', 'grid-3x3'),
    'Import',
  ),
  press(
    '13 × 13',
    'Choose thirteen grids per side. The demonstration shows just the centre.',
    panel('13 × 13', 'Choose a starting arena', '169 tiles', 'grid-3x3'),
    '9 × 9',
    '21 × 21',
  ),
  press(
    'Blank grid',
    'Start empty or choose a themed arena. Players need a public character to see this map.',
    {
      empty: true,
      card: null,
      blank: true,
    },
  ),
  type('Name', 'Meadow', 'Reopen Worlds and name the new map.', { status: 'Meadow' }),
  slide(
    'Feet per grid',
    5,
    10,
    30,
    'Set ten feet per square. Marker distances use this scale.',
    panel('2 grids · 20 ft', 'Scale changed for this map', '10 ft per grid', 'ruler'),
    1,
    1,
  ),
  press(
    'Duplicate',
    'Create another copy before trying changes. Switch maps under On this device.',
    panel('Meadow copy', 'Saved alongside Meadow', '2 versions', 'copy'),
  ),
])
topic('backup', host, 'Back up and recover a world', 'file-archive', 'brook', [
  worlds(),
  press(
    'Back up',
    'Save a private .tvworld file with map, hidden pieces and referenced designs. Keep it off public sites.',
    panel('Mill Crossing.tvworld', 'Private backup · Example only', 'Backed up', 'lock'),
    'Duplicate',
  ),
  press(
    'Import',
    'On another host choose Import. Review any changed designs before accepting.',
    panel('Mill Crossing.tvworld', 'Review the world and designs', 'Import preview', 'file-up'),
  ),
  press('Mill Crossing', 'Select a saved world from the list to load it.', {
    card: null,
    weather: 'snow',
    snow: true,
  }),
  press(
    'Previous save',
    'Use Previous save for limited recovery. A separate backup is the safer way to preserve an old scene.',
    { snow: false, weather: 'clear', status: 'Earlier scene' },
  ),
  press(
    'Delete',
    'Delete removes a saved world. Check the selected world and your backup before confirming.',
    panel('Delete this world?', 'This example stops before deletion', 'Confirm name', 'triangle-alert'),
    'Back up',
  ),
])
topic('draft', dm, 'Stage, apply or undo edits', 'undo-2', 'party', [
  press(
    'Go draft',
    'Use Menu → Go draft to hold changes off the public screen. Other DMs may see a selection preview.',
    'Draft · 0',
    'Undo',
    'Redo',
  ),
  chooseHero(),
  drag(
    'Move Bryn',
    'hero',
    'three',
    'Move a miniature. The public table keeps the old location while you edit.',
    {
      heroAt: [1, 0],
      dial: null,
      pick: [],
      labels: null,
      status: 'Draft · 1',
    },
  ),
  drag('Move the crate', 'crate', 'one', 'Stage another edit. These changes can go out together.', {
    crateAt: [-1, 0],
    pick: [],
    status: 'Draft · 2',
  }),
  press(
    'Undo',
    'Undo the last edit. On desktop use Ctrl or Cmd + Z.',
    { crateAt: [2, 1], status: 'Draft · 1' },
    'Redo',
  ),
  press(
    'Redo',
    'Redo restores it. On desktop add Shift to the undo shortcut.',
    { crateAt: [-1, 0], status: 'Draft · 2' },
    'Undo',
  ),
  press(
    'Apply',
    'Apply together or choose Discard to drop the draft. A co-DM may need host review.',
    { status: 'Edits applied' },
    'Discard',
  ),
  press(
    'Live edits',
    'Session shows whether edits apply immediately. Save or apply drafts before leaving.',
    'Live edits',
  ),
])
topic('collaboration', dm, 'Build while another DM moves', 'users-round', 'party', [
  press('Build', 'As the builder, choose a shared area. A second DM can work elsewhere in Move.', {
    pick: ['two'],
    labels: { two: 'Building', hero: 'Moving' },
  }),
  tap('Select Bryn', 'hero', 'On the second DM’s screen, tap Bryn to select the knight in Move.', {
    pick: ['two', 'hero'],
    status: 'Bryn selected',
  }),
  drag(
    'Move Bryn',
    'hero',
    'one',
    'The second DM moves Bryn. Each device receives the published changes it can see.',
    { heroAt: [-1, 0] },
  ),
  press('Place', 'The builder adds a pine in the selected square. Keep edits on separate pieces and tiles.', {
    place: 'pine',
    pick: [],
    labels: { two: 'Shared edit' },
  }),
  session(),
  press(
    'Review saved draft',
    'If another edit changed your target, review your saved draft against the current map. This replaces any current draft.',
    { pick: ['two'], labels: null, status: 'Check changed area' },
  ),
  press(
    'Discard',
    'Discard a conflicting draft and redo the change on the latest map, or apply it after review.',
    { pick: [], status: 'Latest scene' },
    'Apply',
  ),
])

group = 'Sessions and shared screens'
const invite = () =>
  press(
    'Invite',
    'Start from the host’s map. Keep this device awake throughout play.',
    panel('Host a session', 'Choose a connection', 'Host', 'wifi'),
  )
const join = () =>
  press(
    'Join a table',
    'Choose Join a table from Home or Menu. Use the same TableVeil release as the host.',
    panel('Join a session', 'Choose your seat', 'Guest', 'users-round'),
  )
const cloud = () =>
  press(
    'PeerJS',
    'Choose PeerJS · Wi-Fi with internet. Cloud signalling introduces the devices.',
    'Wi-Fi with internet',
    'Offline',
  )
const manual = () =>
  press(
    'Offline',
    'Choose Offline · two-way pairing. Both devices need a saved offline copy and a shared network.',
    panel('Offline pairing', 'One offer per device', 'No server', 'wifi-off'),
    'PeerJS',
  )
const room = panel('P6QK-8M4N', 'Example room · QR or code', 'Inviting', 'qr-code')
const connect = () =>
  press(
    'Request to join',
    'Send your name and role to the host. Wait for approval.',
    panel('Robin · Player', 'Waiting for host approval', 'Requested', 'user-round'),
  )
const cast = () =>
  press(
    'Table',
    'DMs with camera access open Move → Table or Menu → Table display.',
    'Table display',
    'Pieces',
  )
topic(
  'break',
  'player',
  'Ask for a pause',
  'bell',
  'party',
  [
    session(),
    press(
      'Request pause',
      'Ask a DM to pause. The table stays active until a DM accepts.',
      panel('Pause requested', 'Waiting for a DM', 'Requested', 'bell'),
    ),
    press('Close', 'Return to the scene. This practice DM pauses after seeing your request.', {
      card: null,
      status: 'Paused · Read only',
      sessionState: 'Paused',
    }),
    tap(
      'Inspect the wolf',
      'wolf',
      'While paused you can look at visible pieces. You cannot move, turn or send a new marker.',
      { localPick: 'wolf', labels: { wolf: 'Wolf' }, status: 'Wolf · Visible' },
    ),
    drag(
      'Look around',
      'screen',
      'screenRight',
      'Move the camera without changing the world. When a DM resumes, the regular controls return.',
      { panX: 0.62, status: 'Still paused' },
    ),
  ],
  { filtered: 'hero' },
)

topic('pause', dm, 'Pause and resume a session', 'circle-stop', 'party', [
  session(),
  press(
    'Pause session',
    'Pause from Session, with or without a player request. This stops edits for everyone. Dismiss request leaves play active.',
    { sessionState: 'Paused', status: 'Paused · Read only' },
    'Dismiss request',
  ),
  tap(
    'Inspect Bryn',
    'hero',
    'Tap a visible piece for information while the session is paused. This pick stays on your screen.',
    { localPick: 'hero', labels: { hero: 'Bryn' }, status: 'Bryn · Player' },
  ),
  drag(
    'Look around',
    'screen',
    'screenRight',
    'The map still responds to camera gestures. A paused game keeps its current positions.',
    { panX: 0.78, status: 'Read only' },
  ),
  press('Clear selection', 'Use the cross beside the description to clear your private pick.', {
    localPick: null,
    labels: null,
    status: 'Read only',
  }),
  press('Resume', 'The host or a co-DM can tap Resume beside Paused to restart play for everyone.', {
    sessionState: null,
    status: 'Active',
  }),
  chooseHero(),
  drag('Move Bryn', 'hero', 'one', 'Now drag Bryn to the road. Only this practice map changes.', {
    heroAt: [-1, 0],
    pick: [],
    labels: null,
    dial: null,
    status: 'Active · Bryn moved',
  }),
])

topic(
  'explore',
  guest,
  'Inspect an inactive table',
  'wifi-off',
  'gate',
  [
    press(
      'Explore last session',
      'If a connection drops and you return to Home, choose Explore last session when available. It opens your last shared view on this device.',
      { card: null, empty: false, filtered: 'hero', sessionState: 'Inactive', status: 'Last shared view' },
    ),
    drag(
      'Explore the last view',
      'screen',
      'screenRight',
      'Explore the last scene you received. If the connection is interrupted during play, you can still look around while the app reconnects.',
      { panX: 0.6, status: 'Read only' },
    ),
    tap(
      'Inspect the door',
      'door',
      'Tap the door. The local pick reports the visible piece and its state. Your tap cannot open the door.',
      { localPick: 'door', labels: { door: 'Door · Closed' }, status: 'Door · Closed' },
    ),
    drag(
      'Inspect the doorway',
      'screen',
      'screenRight',
      'Drag with one finger or the left button. The camera cannot uncover anything beyond the view you received.',
      { angleCam: -0.42, panX: 0, panZ: -1, status: 'Last visible scene' },
    ),
    tap(
      'Inspect the floor',
      'two',
      'Tap the floor to replace your private pick. Marker requests stay disabled until you reconnect.',
      { localPick: 'two', labels: null, status: 'Ground · Read only' },
    ),
    press(
      'Home',
      'Return Home to rejoin. If a host removes your seat, the app returns you here without saving the view.',
      {
        empty: true,
        filtered: null,
        localPick: null,
        sessionState: null,
        ...panel('Home', 'Join a table · Worlds', 'Disconnected', 'house'),
      },
    ),
    join(),
  ],
  { empty: true, card: ['Connection lost', 'Explore last session · Read only', 'wifi-off'], status: 'Home' },
)

topic('host', host, 'Invite a group over Wi-Fi', 'wifi', 'brook', [
  invite(),
  cloud(),
  press('Start session', 'The host gets a room code and QR. Keep them within the group.', room),
  press(
    'Copy code',
    'Let a guest scan the QR or give them the code or invite link.',
    { ...room, status: 'Code copied' },
    'Copy invite link',
  ),
  press(
    'Approve',
    'Check each name and role. Approve this player, Robin, or decline an unexpected request.',
    panel('Robin · Player', 'Waiting for a character', '1 connected', 'user-round'),
    'Decline',
  ),
  press(
    'Pause invitations',
    'Stop accepting new guests. Resume invitations when someone else arrives.',
    panel('1 connected', 'New invitations paused', 'Invites paused', 'lock'),
  ),
  press('Resume invitations', 'Reopen the invitation screen while keeping existing guests.', room),
])
topic(
  'join',
  guest,
  'Join by QR, link or code',
  'scan-qr-code',
  'brook',
  [
    join(),
    type(
      'Your name',
      'Robin',
      'Enter a name your host will recognise.',
      panel('Robin', 'Choose a role', 'Guest', 'user-round'),
    ),
    press(
      'Player',
      'In Join as, choose your actual role. For this demonstration use Player.',
      panel('Robin · Player', 'Enter the room invitation', 'Wi-Fi with internet', 'wifi'),
      'Co-DM',
      'Table screen',
    ),
    press(
      'Scan QR',
      'Keep the host’s QR in frame and allow camera access. If you prefer, paste the invitation link or use the code below.',
      room,
    ),
    type(
      'Room code',
      'P6QK8M4N',
      'To enter a room manually, type its eight characters here. A successful scan fills this for you.',
      room,
    ),
    connect(),
    press(
      'Back to the table',
      'After approval, return to the table. Players await placement at the campfire.',
      panel('At the campfire', 'Choose character', 'Connected', 'tent-tree'),
    ),
    press(
      'Leave session',
      'Use Session → Leave session when finished. Only your seat disconnects.',
      panel('Home', 'Return through Join a table', 'Left session', 'wifi-off'),
    ),
  ],
  { empty: true },
)
topic('pair', 'host ' + guest, 'Pair without internet', 'wifi-off', 'brook', [
  invite(),
  manual(),
  press(
    'Start session',
    'The host starts a session and shows a single-use offer QR.',
    panel('Host offer', 'Show this code to the guest', 'Host', 'qr-code'),
  ),
  press(
    'Scan QR',
    'On the guest device, choose Join a table, set name and role, choose Offline and scan the host offer.',
    panel('Offer received', 'Make an answer for this host', 'Guest', 'scan-qr-code'),
  ),
  press(
    'Make answer',
    'The guest generates an answer and shows its QR to the host.',
    panel('Guest answer', 'Show this code to the host', 'Guest', 'qr-code'),
  ),
  press(
    'Scan answer',
    'The host scans the answer. For a text exchange, use Copy pairing text in both directions and choose Connect.',
    panel('Robin · Player', 'Verify before admitting', 'Host', 'user-round'),
    'Connect',
  ),
  press(
    'Approve',
    'Check the name and seat. These two devices now share the map directly.',
    panel('Robin · Player', 'Connected locally', 'Host', 'check'),
    'Decline',
  ),
  press(
    'Create new offer',
    'Use a new offer for every other guest or reconnection. Retry on Wi-Fi that permits local traffic.',
    panel('Fresh offer', 'Ready for the next guest', 'Host', 'qr-code'),
  ),
])
topic('lan', 'host ' + guest, 'Use a local PeerServer', 'globe', 'brook', [
  press(
    'Local PeerServer',
    'Under Connection choose Local PeerServer · LAN. The host needs a trusted HTTPS server reachable by every guest.',
    panel('Local PeerServer', 'Use the host’s LAN address', 'Local network', 'globe'),
    'PeerJS',
  ),
  type(
    'Server URL',
    'https://lan.example',
    'Supply your real server address, including port and path if needed. This is an example only.',
    panel('https://lan.example', 'Example address only', 'Host', 'globe'),
  ),
  press(
    'Start session',
    'The host starts a room. Its QR and link include the chosen server.',
    panel('L4GM-H6T7', 'Local room · Example', 'Inviting', 'qr-code'),
  ),
  press(
    'Scan QR',
    'On a guest device check the server address before joining. With a code, also enter the address separately.',
    panel('L4GM-H6T7', 'https://lan.example', 'Guest', 'scan-qr-code'),
  ),
  connect(),
])
topic('tabs', 'host ' + guest, 'Rehearse in a second tab', 'laptop', 'brook', [
  invite(),
  press(
    'This browser',
    'Choose This browser · second tab. Use a trusted tab in the same browser profile. Saved data is shared.',
    panel('Private rehearsal', 'Two tabs · One browser', 'Host', 'laptop'),
    'PeerJS',
  ),
  press(
    'Start session',
    'Start the rehearsal without an external server.',
    panel('B5TK-9S7Q', 'Example room · Same browser', 'Inviting', 'ticket'),
  ),
  press(
    'Copy invite link',
    'Paste the link in a second tab of this same browser. Keep the first tab open.',
    panel('Second tab', 'Join as Table screen', 'Guest', 'monitor'),
    'Copy code',
  ),
  press(
    'Request to join',
    'Select Table screen to test what the group would see.',
    panel('Table screen', 'Waiting for approval', 'Requested', 'monitor'),
  ),
  press(
    'Approve',
    'Approve on the first tab and compare views. Use a separate device to keep saves private.',
    {
      filtered: 'party',
      card: null,
      status: 'Second tab',
    },
  ),
])
topic('assign', host, 'Assign and place players', 'user-round-plus', 'party', [
  session(),
  press(
    'Character',
    'Find Robin under Connected devices. Each character can have one seat.',
    panel('Robin · Waiting', 'Choose a public character', 'Connected devices', 'user-round'),
  ),
  press(
    'Bryn',
    'Assign Bryn from the list. Robin now receives Bryn’s view.',
    { labels: { hero: 'Robin · Bryn' }, pick: ['hero'], card: null },
    'Waiting',
  ),
  press('Waiting', 'Return the player to the waiting room. The miniature remains on the map.', {
    labels: null,
    pick: [],
    ...panel('Robin · Waiting', 'Requested Sage', 'Waiting room', 'tent-tree'),
  }),
  press('Place Sage', 'With Live edits on, choose Place Sage to use Robin’s requested miniature.', {
    card: null,
    status: 'Choose a public tile',
  }),
  tap('Place Sage', 'two', 'Tap a public tile. The host places Sage and assigns Robin to that character.', {
    place: 'mage',
    labels: { place: 'Robin · Sage' },
    status: 'Assigned',
  }),
  press(
    'Apply requested look',
    'If Robin resends a look while assigned, apply it to their current miniature.',
    {
      place: 'ranger',
      status: 'Look updated',
    },
  ),
])
topic('permissions', dm, 'Grant roles and review edits', 'shield-check', 'party', [
  press(
    'Build shared areas',
    'At approval the host chooses which controls a co-DM receives. Enable shared building.',
    panel('Jules · Co-DM', 'Build', 'Permissions', 'hammer'),
  ),
  press(
    'Move pieces',
    'Allow movement and resolving marker requests. Keep publishing off to review changes first.',
    panel('Jules · Co-DM', 'Build · Move', 'Permissions', 'move'),
  ),
  press(
    'Direct camera',
    'Grant Direct the Table camera if this co-DM should also guide the TV.',
    panel('Jules · Co-DM', 'Build · Move · TV', 'Permissions', 'monitor'),
  ),
  press(
    'Approve',
    'Verify the name. A co-DM can see shared construction beyond player sight. Host-only data stays local.',
    { card: null, status: 'Co-DM admitted' },
    'Decline',
  ),
  session(),
  press(
    'Publish',
    'Review Jules’s proposal under Edit proposals. Publish adds the tree to the shared scene. Decline would discard this proposal.',
    { place: 'pine', status: 'Proposal published' },
    'Decline',
  ),
  press(
    'Publish shared edits',
    'Under Connected devices toggle Publish to allow direct shared changes. Hidden edits still require host review.',
    panel('Jules · Co-DM', 'Build · Move · TV · Publish', 'Connected devices', 'shield-check'),
  ),
])
topic('end', host, 'Disconnect one seat or all', 'circle-stop', 'party', [
  session(),
  press(
    'Remove device',
    'Find the guest in Connected devices and choose Remove device to disconnect just that seat.',
    panel('Robin disconnected', 'One other guest remains', '1 connected', 'user-round'),
  ),
  press(
    'End session',
    'End session affects everyone. Resolve outstanding edits and save your work first.',
    panel('End this session?', 'All guests will disconnect', 'Check before ending', 'triangle-alert'),
  ),
  press(
    'OK',
    'Confirm to end the session. Your saved world remains on this host.',
    panel('Session ended', 'You can invite a new group', 'Offline', 'wifi-off'),
    'Cancel',
  ),
])
topic(
  'tv-controls',
  'table',
  'Use the Table screen controls',
  'monitor',
  'party',
  [
    drag(
      'Move sideways',
      'screen',
      'screenRight',
      'On the shared display, drag with one finger or the left button to move sideways.',
      { panX: 0.8 },
    ),
    drag(
      'Look around',
      'screen',
      'screenRight',
      'Slide two fingers to pan and change height in Move. Right-drag with a mouse to pan and tilt. A directing DM can also reframe this camera.',
      { angleCam: 0.21, panX: 1.45 },
      'orbit',
    ),
    flyIn({ zoom: 0.78, status: 'Free · Flight' }),
    cameraSwitch(
      'Move',
      'Tap the four arrows on the right to enter View. The eye appears. Mouse buttons switch too.',
      'One finger · View',
    ),
    press(
      'Toggle markers',
      'Use the flag icon to hide markers on this display. The group’s requests stay active.',
      {
        pin: false,
        status: 'Markers hidden',
      },
    ),
    press(
      'Cutaway',
      'Cycle Layers to Auto to lift an obstructing roof. Character sight still limits this display.',
      {
        roof: false,
        status: 'Cutaway on',
      },
    ),
    press(
      'Disconnect',
      'Use the exit control to disconnect just this display.',
      panel('Leave the session?', 'The host and players stay connected', 'Table screen', 'monitor'),
    ),
  ],
  { pin: true, roof: true },
)
topic(
  'display',
  screen,
  'Direct a shared TV',
  'monitor',
  'gate',
  [
    press(
      'Table screen',
      'On a laptop connected to the TV, join as Table screen. Show only that window to the group.',
      { filtered: 'party', status: 'TV · Whole party' },
    ),
    cast(),
    press(
      'Whole party',
      'In Broadcast choose Whole party. The table shows only what all placed public characters can see, including unassigned ones.',
      { filtered: 'party', status: 'Party overlap' },
      'Bryn',
    ),
    press(
      'Bryn',
      'Choose Bryn to share just this hero’s sight. This can reveal more to the room.',
      { filtered: 'hero', status: 'TV · Bryn' },
      'Whole party',
    ),
    press(
      'Direct camera',
      'The DM chooses Direct camera. Following you means the TV tracks that DM’s camera.',
      {
        status: 'Following you',
      },
    ),
    drag(
      'Reframe the TV',
      'screen',
      'screenRight',
      'Move the camera on the DM device to reframe the TV. Tap Following you to stop directing.',
      { panX: 0.9, zoom: 0.9 },
    ),
    press(
      'Blackout',
      'Hide the public display before changing a scene. Other devices stay active unless you pause the session.',
      { blackout: true, status: 'TV hidden' },
    ),
    press('Resume TV', 'Restore the selected public view when the group is ready.', {
      blackout: false,
      status: 'TV · Bryn',
    }),
  ],
  { open: true },
)
topic('handover', host, 'Preview or pass one phone', 'smartphone', 'gate', [
  cast(),
  press(
    'Preview Table',
    'Check the current published table view locally. Draft changes stay out of the preview.',
    {
      filtered: 'party',
      status: 'Preview',
    },
  ),
  press('Return to DM', 'Use the return control to get back to the DM map.', {
    filtered: null,
    status: 'DM view',
  }),
  press(
    'Hand over this phone',
    'From Table display, create a temporary 4–12 digit passcode. This rehearsal uses a dummy code.',
    { filtered: 'party', status: 'DM controls locked' },
  ),
  press(
    'Return to DM',
    'Take the phone back, then choose the return control to enter the temporary passcode.',
    panel('Return to the DM view', '••••', 'Locked', 'lock'),
  ),
  press(
    'Unlock',
    'Enter your passcode and unlock. Use a separate device for stronger privacy.',
    { filtered: null, card: null, status: 'DM view' },
    'Back to table',
  ),
])

group = 'Install, update and transfer'
topic('offline', all, 'Install and verify offline files', 'download', 'brook', [
  press(
    'Install & updates',
    'Open TableVeil over HTTPS in Chrome. In Menu choose Install & updates.',
    panel('TableVeil', 'Install on this device', 'Device', 'smartphone'),
  ),
  press(
    'Install TableVeil',
    'Use the install prompt if available, or the install option in Chrome’s menu. Repeat for Studio if needed.',
    panel('Installed', 'Check offline availability', 'App installed', 'download'),
  ),
  press(
    'Verify offline files',
    'Keep the app open until verification finishes. This example finds one missing file.',
    panel('1 file missing', 'Reconnect to repair the cache', 'Repair needed', 'triangle-alert'),
  ),
  press(
    'Repair offline files',
    'While online, repair missing files and verify again. Try reopening the map with the network off.',
    panel('Offline files verified', 'Ready for offline play', 'Verified', 'check'),
  ),
  press(
    'Request persistent storage',
    'If offered, request persistent storage to reduce eviction risk. Continue making private world backups.',
    panel('Storage requested', 'Keep separate backups', 'Device storage', 'database'),
  ),
])
topic('updates', all, 'Check for a new release', 'refresh-cw', 'brook', [
  press(
    'Install & updates',
    'Reconnect to the network and open Install & updates. Verify the version on each device.',
    panel('Current release', 'v2026.12.22.1 · Example', 'Installed build', 'smartphone'),
  ),
  press(
    'Check for updates',
    'Check the published files. Build numbers restart at 1 on a new date.',
    panel('Update available', 'v2026.12.22.2 · Example', 'Ready to install', 'download'),
  ),
  press(
    'Restart & update',
    'Save drafts, finish the live session and return here. Restart only when your work is safe.',
    panel('Restarted', 'v2026.12.22.2 · Example', 'Updated', 'refresh-cw'),
  ),
  press(
    'Verify offline files',
    'Verify the new files. If publishing is still in progress, retry when every file is online.',
    panel('Offline files verified', 'Ready to play', 'Verified', 'check'),
  ),
])
const assets = () =>
  press(
    'Manage assets',
    'Open Menu → Manage assets, or Import / export in Studio.',
    panel('Design library', 'Select a design', 'Library', 'library-big'),
  )
topic('export', 'host studio', 'Export one design or a pack', 'file-down', 'studio', [
  assets(),
  type(
    'Search',
    'lantern',
    'Search by name and filter by category. Select the lantern to send to another editor.',
    {
      card: null,
      status: 'Lantern selected',
    },
  ),
  press(
    'Export',
    'Export a single design as a .tvasset. The registration ID identifies its linked uses.',
    panel('Lantern.tvasset', 'Example export · 1 design', 'Single file', 'file-down'),
    'Clear',
  ),
  press(
    'Select all',
    'Select the matching designs for a bulk transfer. Clear removes the selection.',
    panel('Lantern designs', 'Multiple selected', 'Bulk selection', 'boxes'),
    'Clear',
  ),
  press(
    'Export',
    'Export the selected designs and dependencies as a .tvpack. Check shared designs for private details first.',
    panel('Lanterns.tvpack', 'Designs and dependencies', 'Pack ready', 'file-archive'),
  ),
])
topic(
  'import',
  'host studio',
  'Import and restore revisions',
  'file-up',
  'studio',
  [
    assets(),
    press(
      'Import files',
      'Select the edited .tvasset files or a .tvpack. Review the listed IDs, revisions and conflicts.',
      panel('Lantern · Rev 2', 'Updates linked uses', 'Review import', 'file-up'),
    ),
    press(
      'Apply',
      'Update linked uses. Choose Import copies for independent IDs or conflicting versions.',
      { card: null, lightColour: '#67ccff', look: { color: '#69bdee' }, status: 'Linked uses updated' },
      'Import copies',
    ),
    press(
      'Make a copy',
      'For a separate design without another import, select one entry and choose Make a copy.',
      panel('Lantern copy', 'New ID · Rev 1', 'Independent design', 'copy'),
    ),
    press(
      'Restore previous',
      'Reselect the original. Check which design will be restored.',
      panel('Lantern · Rev 2', 'Restore earlier appearance?', 'Check selection', 'history'),
    ),
    press('Confirm restore', 'Restoring creates another revision. Individual piece states remain in place.', {
      look: {},
      lightColour: '#ffbf60',
      card: null,
      status: 'Lantern · Rev 3',
    }),
  ],
  { night: true },
)
topic(
  'freeze',
  host,
  'Pin a design to one piece',
  'pin',
  'light',
  [
    tap('Select the lantern', 'lamp', 'Select a placed light before updating its design.', {
      pick: ['lamp'],
    }),
    details(),
    press(
      'Freeze design',
      'Pin this instance to the current revision. Other linked instances keep receiving changes.',
      { labels: { lamp: 'Frozen · Rev 1' } },
    ),
    press('Designs', 'The host library gets a new revision. The pinned piece keeps its old appearance.', {
      status: 'Library · Rev 2',
    }),
    press(
      'Follow updates',
      'Reconnect the piece to the latest revision. Guests receive the visible updates they need.',
      { look: { color: '#2880fa' }, lightColour: '#5ebafa', labels: { lamp: 'Linked · Rev 2' } },
    ),
  ],
  { night: true },
)

group = 'TableVeil Studio'
topic(
  'studio-base',
  studio,
  'Set the grid base of a design',
  'grid-3x3',
  'party',
  [
    press(
      'Design',
      'Open a copy of the bridge in Studio. In Design, find Grid base. The bridge’s standard size spans three squares.',
      { showBase: true, status: 'Auto · 3 × 1' },
      'Parts',
    ),
    type(
      'Width in grids',
      '4',
      'Set the width to four squares at normal size. Count the supports on the ground. Rails and decorations can overhang.',
      { designBase: { baseWidth: 4 }, status: '4 × 1 · Shared' },
    ),
    type(
      'Depth in grids',
      '2',
      'Give the base a depth of two squares. This changes its footprint while leaving the visible model alone.',
      { designBase: { baseWidth: 4, baseDepth: 2 }, status: '4 × 2 · Shared' },
    ),
    press(
      'Blocks placement',
      'Enable warnings for other solid pieces that overlap this base. For a walkway you can let pieces share its squares.',
      { designBase: { baseWidth: 4, baseDepth: 2, baseSolid: true }, status: '4 × 2 · Blocking' },
    ),
    press('Blocks placement', 'Restore the shared base so a hero can stand on the bridge.', {
      designBase: { baseWidth: 4, baseDepth: 2, baseSolid: false },
      status: '4 × 2 · Shared',
    }),
    press(
      'Auto size',
      'Restore the model’s default base. On the map, turning this bridge by a quarter turn changes its footprint to one by three.',
      { designBase: null, status: 'Auto · 3 × 1' },
    ),
  ],
  { empty: true, sample: 'bridge', pitch: 0.93, angleCam: 0.22, zoom: 0.8 },
)
const assembly = { part: true, beam: true, socket: true, linked: true }
topic('parts', studio, 'Assemble a hanging lantern', 'component', 'studio', [
  press(
    '+ New',
    'In Studio open Library → New. Select Empty assembly and name the design.',
    panel('Lane light', 'Empty assembly', 'New design', 'component'),
  ),
  press(
    'Create draft',
    'Open Parts. Shape the base into a narrow cylinder and set Height to 1.3 and Y to .65.',
    {
      part: true,
      card: null,
      status: 'Post',
    },
  ),
  press(
    '+ Part',
    'Add a box. Attach it to the post using Attached to. Adjust Width, Height and Depth to form a beam.',
    { beam: true, status: 'Beam added' },
    '+ Socket',
  ),
  press(
    '+ Socket',
    'Name the socket Hook. Attach it to the beam and adjust its X and Y until it sits near the end.',
    { socket: true, status: 'Hook attached' },
    '+ Part',
  ),
  press(
    '+ Asset',
    'Find a published lantern. Set Attached to to Hook and adjust Y, scale and rotation. Replace link swaps its design.',
    { linked: true, status: 'Lantern mounted' },
    '+ Part',
  ),
  press(
    'Duplicate',
    'Select the post, duplicate it and resize the duplicate to make a foot.',
    { duplicate: true, status: 'Foot added' },
    'Remove',
  ),
  press(
    'Remove',
    'Remove the foot to compare the result. Undo and Redo let you revisit changes.',
    { duplicate: false, status: 'Foot removed' },
    'Duplicate',
  ),
])
topic(
  'studio-camera',
  studio,
  'Inspect an assembly',
  'rotate-3d',
  'studio',
  [
    drag(
      'Orbit the preview',
      'screen',
      'screenRight',
      'Drag to orbit this model. Pinch or use + and − for a closer look.',
      { angleCam: 1.9 },
    ),
    press('Front', 'Set a straight-on view to compare heights.', { angleCam: 0, pitch: 0 }, 'Top'),
    press('Top', 'Look down to check depth offsets and alignment.', { pitch: 1.55 }, 'Front'),
    press(
      'Fit',
      'Centre and frame the model. Spin gives an automatic turntable view.',
      { pitch: 0.35, angleCam: 0.64 },
      'Spin',
    ),
    press('Grid', 'Toggle the preview grid when judging dimensions.', { grid: 0 }, 'Fit'),
    press(
      'Anchors',
      'Reveal attachment points to check the position of a child part.',
      { showAnchor: true },
      'Grid',
    ),
    drag(
      'Resize inspector',
      'screen',
      'screenUp',
      'On phones, drag the divider above the inspector tabs to give the fields more room.',
      panel('Inspector', 'Design · Parts · Poses · Data', 'Inspector expanded', 'panel-bottom-close'),
    ),
  ],
  { ...assembly, showAnchor: false },
)
topic(
  'design',
  studio,
  'Create a design variant',
  'swatch-book',
  'studio',
  [
    press(
      'Library',
      'Filter by asset type, Studio drafts or Published changes. Search for a starting design.',
      panel('Asset library', 'Search by name, type or ID', 'Library', 'library-big'),
    ),
    type('Search', 'lantern', 'Open the lantern from the results.', { card: null, status: 'Lantern' }),
    press(
      'Design',
      'Choose Type and Base model. Switching the published type requires a separate copy.',
      'Design parameters',
      'Parts',
      'Poses',
    ),
    type(
      'Design name',
      'Frost light',
      'Give the new design a name. Set Base, Accent and Variant to differentiate it.',
      { look: { color: '#669dee', accent: '#d7f9ff', variant: 2 } },
    ),
    press('Light colour', 'Set a cool emission colour. Lit controls the default power state.', {
      lightColour: '#60c7ff',
    }),
    slide(
      'Brightness',
      1,
      3,
      5,
      'Increase brightness. Reach, Falloff and Beam spread control the pool of light.',
      { brightness: 6 },
      0.1,
    ),
    press(
      'Publish',
      'Review whether existing linked pieces should change.',
      panel('Frost light', 'Update linked uses or fork', 'Review design', 'lightbulb'),
    ),
    press(
      'Publish as copy',
      'Create an independent design and leave existing lanterns untouched.',
      panel('Frost light · Rev 1', 'New registration ID', 'Published', 'check'),
    ),
  ],
  { night: true },
)
topic(
  'studio-actors',
  studio,
  'Set creature defaults',
  'person-standing',
  'hero',
  [
    press(
      'Design',
      'Open a hero or monster design and choose the base model. Appearance options depend on the model.',
      'Appearance',
    ),
    press('Build', 'Set Build, Head, Arms and Legs. Adjust the skin and hair colour.', {
      look: { ...buildA, head: 'horns' },
    }),
    press('Face', 'Set Face and Pose. Additional size controls adjust body, head and facial proportions.', {
      look: { ...buildA, head: 'horns', face: 'stern', pose: 'attack' },
    }),
    press('Weapon', 'Choose the weapon and armour defaults. Rotate the preview to check for overlap.', {
      look: { ...buildA, head: 'horns', face: 'stern', pose: 'attack', weapon: 'hammer', armour: 'leather' },
      angleCam: 1,
    }),
    press('Blocks sight', 'Check the Family and whether this item should block sight before publishing.', {
      status: 'Placement settings',
    }),
  ],
  { actor: 'barbarian' },
)
topic('studio-effects', studio, 'Tune a surface or effect', 'waves', 'build', [
  press(
    'Design',
    'Choose a terrain or effect template in Design. These previews use the terrain renderer.',
    'Surface',
  ),
  press('Liquid', 'For terrain, set Material family, Liquid and Roughness. Try a channel of water.', {
    river: true,
    flowSpeed: 0,
  }),
  slide(
    'Speed',
    0,
    2,
    4,
    'Animate the surface at speed 2. Flow direction sets the travel angle.',
    { flowSpeed: 2, flow: 90 },
    0.1,
  ),
  press('Effect', 'Select an effect template to edit Density, Height and Radius in Effect volume.', {
    river: false,
    effects: 'smoke',
  }),
  slide(
    'Opacity',
    1,
    0.5,
    1,
    'Reduce opacity. Sight attenuation independently affects visibility through the volume.',
    { fx: { opacity: 0.5, radius: 1.1, height: 1.3 } },
    0.05,
  ),
  press(
    'Publish',
    'Review and publish the design. Continuous motion is configured in Design.',
    panel('Smoke', 'Effect volume', 'Review design', 'wind'),
  ),
])
topic(
  'poses',
  studio,
  'Animate a state or pose',
  'rotate-cw',
  'studio',
  [
    press(
      'Parts',
      'Select the hanging lantern. Use State or Pose under Show this part to restrict when it appears.',
      'Lantern selected',
    ),
    press(
      'Poses',
      'Set default Open, Switched on and Body pose. Some models also support an opening angle.',
      'Part animation',
      'Parts',
    ),
    press(
      'Open',
      'Choose Open as the Transform key for this part. Base position is the ordinary placement.',
      { status: 'Editing Open' },
      'Closed',
      'On',
    ),
    slide('Rotation X', 0, 28, 90, 'Adjust an axis to store a transform override for this key.', {
      open: true,
      status: 'Override added',
    }),
    press(
      'Preview selected key',
      'Preview is temporary. Set the defaults separately to publish the starting state.',
      { angleCam: 1.13, status: 'Preview · Open' },
    ),
    press(
      'Remove transform override',
      'Remove the override to restore this part’s base transform for Open.',
      {
        open: false,
        status: 'Base transform',
      },
    ),
  ],
  assembly,
)
topic(
  'data',
  studio,
  'Validate and publish a draft',
  'file-plus',
  'studio',
  [
    press(
      'Data',
      'Use Data to edit the design definition directly. Keep the registration ID and revision history intact.',
      panel('Lane light', 'Local definition · 3 parts', 'Local draft', 'file-plus'),
      'Design',
    ),
    press(
      'Format',
      'Format the definition for inspection. Apply pending changes before switching tabs.',
      panel('Lane light', 'shape · custom   /   parts · 3', 'Formatted', 'rows-3'),
    ),
    press(
      'Apply data',
      'Validate the definition and rebuild the preview. Correct any reported fields before publishing.',
      { card: null, status: 'Data applied' },
    ),
    press(
      'Publish',
      'Review the design. Existing designs can update linked uses or publish as independent copies.',
      panel('Lane light', 'New design · Local draft', 'Review design', 'component'),
    ),
    press(
      'Add to library',
      'Add this new design on the current device. Use Export to transfer it to the host.',
      panel('Lane light · Rev 1', 'Stored on this device', 'Published', 'library-big'),
    ),
    press(
      'Discard local draft',
      'For unwanted later edits choose Discard local draft. Confirm only to remove the draft and its undo history.',
      panel('Discard draft?', 'Published versions are kept', 'Review first', 'triangle-alert'),
      'Export',
    ),
  ],
  assembly,
)
group = 'Cover layers'
topic(
  'covers',
  play,
  'Lift a connected roof and see inside',
  'square-stack',
  'build',
  [
    tap(
      'Pick a roof panel',
      [0, -0.3, 1.65],
      'Tap one roof panel. The eye shortcut hides the connected roof or its named group in one tap.',
      { pick: ['roof0'], status: 'One panel' },
    ),
    menu(),
    press('Cover layers', 'Open Cover layers for more control over what disappears on your device.', {
      status: 'Pick · Connected',
    }),
    press(
      'Connected',
      'Panels of the same type can meet at an edge or corner. Separate buildings and groups stay apart.',
      { pick: ['roof-1', 'roof0', 'roof1'], labels: { roof0: '3 parts' }, status: '3 parts' },
      'One',
    ),
    press(
      'Hide connected',
      'Lift all three roof panels. Cover still blocks sight and hidden creatures remain hidden.',
      { pick: [], labels: null, roof: false, status: '3 hidden' },
      'Shown',
    ),
    press(
      'Restore all',
      'Use the curved arrow to restore your manual changes. Auto inside still follows your focus when cutaway is on.',
      { roof: true, status: 'Restored' },
    ),
    tap(
      'Pick the floor',
      'two',
      'Tap the floor beneath the roof. Auto inside lifts overhead cover, including upper storeys of a marked building.',
      { roof: false, localPick: 'two', status: 'Auto inside' },
    ),
    tap('Pick outside', 'left', 'Change focus to a clear square. Cover returns as you leave.', {
      roof: true,
      localPick: 'left',
      status: 'Outside',
    }),
  ],
  { roof: true, wall: 'door', pitch: 0.49, angleCam: 0.36, panY: 0.7 },
)
topic(
  'cover-paint',
  dm,
  'Paint a named ceiling and lift it later',
  'paintbrush',
  'build',
  [
    press(
      'Build',
      'Use Build with permission to change the map. This rock has a lower face and no upper limit.',
      'Build',
    ),
    press('Cover layers', 'Open Cover layers on the map or from Menu.', 'Cover layers'),
    press(
      'Paint',
      'Choose Paint. You can also assign a Multi or Box selection in one step.',
      'Named group',
      'Sets',
    ),
    type(
      'Cover group name',
      'West cavern',
      'Enter West cavern. Use this name again to include separate pieces in one set.',
      'West cavern',
    ),
    press(
      'Paint group',
      'Keep the original type and choose a brush one grid wide. A single stroke is one undoable edit.',
      { status: 'Brush · 1' },
      'Erase group',
    ),
    tap(
      'Paint rock',
      [0, 0, 2.04],
      'Touch the underside to group this block. Drag across several blocks to include more at once.',
      { layerSelected: true, status: 'West cavern · 1 block' },
    ),
    press('Done', 'Finish the brush stroke. The name stays with this block.', {
      layerSelected: false,
      status: 'Build',
    }),
    press('Cover layers', 'Open Cover layers again, even when nothing is selected.', 'Cover layers'),
    press('Sets', 'Sets lists named groups and whole types available in this view.', 'Sets', 'Pick'),
    press('West cavern', 'Choose the named group. Its outline lets you check the selection first.', {
      layerSelected: true,
      status: 'West cavern · 1 part',
    }),
    press(
      'Hide set',
      'Lift the rock to look down inside. A DM with display access can share a cover view using Send to TV.',
      { layer: false, layerSelected: false, pitch: 1.1, status: '1 hidden' },
      'Isolate',
    ),
    press(
      'Restore all',
      'Restore the ceiling. To change the saved group, paint it again or choose Erase group in Build.',
      { layer: true, pitch: 0.23, status: 'Restored' },
    ),
  ],
  { layer: true, layerBase: 2, layerTop: 2.4, openAbove: true, pitch: 0.23, angleCam: 0.52, panY: 1.1 },
)

group = 'World builder'
const work = (works, trail = null, extra = {}) => ({ works, trail, ...extra })
const worldApply = (status = 'Applied') =>
  press(
    'Apply',
    'Review the highlighted changes first. Apply makes one live edit. In draft mode, use Stage instead.',
    { status, trail: null },
    'Cancel drawing',
  )
const worldDetail = (zoom = 2.4, extra = {}) =>
  press(
    'Detail here',
    'Switch to the 3D map at your chosen point. Use Build for individual faces or Move for pieces.',
    { detail: true, zoom, trail: null, status: '3D detail', ...extra },
  )
const worldSettings = (detail) => press('Settings', detail, 'Brush settings')
const valleyTools = ['ridge', 'river', 'street', 'grove']
topic(
  'world',
  dm,
  'Travel between a world map and 3D detail',
  'map',
  'world',
  [
    press(
      'Build',
      'Start in Build with building access. Menu also offers World builder.',
      'Build',
      'Move',
      'Play',
    ),
    press('World', 'Open the world overview. This practice map is small so you can see the whole crossing.', {
      detail: false,
      status: 'Explore · Travel',
    }),
    drag(
      'Zoom in',
      'screen',
      'screenRight',
      'Spread two fingers or scroll to zoom in. Drag in Travel to pan. When drawing, switch on the hand to pan.',
      { magnify: 1.4, status: 'Closer view' },
      'pinch',
    ),
    tap('Pick the crossing', [0, 3], 'Tap the bridge. The dot marks the centre for your next 3D view.', {
      cursor: [0, 3],
      status: 'Crossing',
    }),
    press(
      'Save location',
      'Use the pin beside Go to. A saved location remembers the coordinates and zoom on this device.',
      panel('Save location', 'Name this view', 'Location', 'pin'),
    ),
    type('Name', 'Ford', 'Give the crossing a short name.', 'Ford'),
    press('Save', 'Use Saved locations to return here or locate a hero. Go to also accepts coordinates.', {
      card: null,
      status: 'Ford saved',
    }),
    press('Fit world', 'See the full map again. The selected point stays marked.', {
      magnify: 1,
      status: 'Full extent',
    }),
    worldDetail(1.15, { panZ: 3, panY: 0, pitch: 0.77 }),
  ],
  { works: valleyTools, detail: true, zoom: 1.15, panZ: 3, panY: 0 },
)
topic(
  'atlas',
  host,
  'Explore a million-square atlas',
  'map',
  'world',
  [
    press(
      'The Verdant Reach',
      'Open the stocked atlas from Home. For another size, choose New world and an Atlas side length of 250, 500 or 1,000.',
      { card: null, status: '1,000 × 1,000' },
    ),
    press(
      'Build',
      'The stocked map spans a million grids. Choose a bare atlas instead when starting with empty terrain.',
      'Build',
    ),
    press(
      'World',
      'Use World to explore beyond the nearby 3D region. This lesson shows a small sample of the atlas.',
      { detail: false, status: 'Local sample' },
    ),
    press(
      'Go to',
      'Under Explore, select Go to. For a 1,000 square side the coordinates run from −500 to 499.',
      panel('Locations', 'Choose a coordinate or a saved point', 'Locations', 'pin'),
    ),
    type('East / west', '100', 'Enter 100 to travel east of the origin.', 'East · 100'),
    type('South / north', '0', 'Enter 0 to stay on the centre line.', 'North / south · 0'),
    press(
      'Locate',
      'Locate centres the map on the new coordinates. The pin saves a location and zoom on this device.',
      { region: [100, 0], cursor: [0, 0], card: null, status: '100, 0' },
    ),
    worldDetail(1.45, { panY: 1.5 }),
  ],
  { detail: true, region: [0, 0], size: 22, zoom: 1.6, card: ['Home', 'The Verdant Reach · Atlas', 'map'] },
)
topic(
  'land',
  dm,
  'Raise a ridge and shape the slopes',
  'mountain',
  'world',
  [
    press(
      'Land',
      'Open Land. Raise and Lower adjust broad areas. Smooth, Erode and Flatten refine them.',
      'Land',
    ),
    press(
      'Mountain range',
      'Choose Mountain range for a ridge. Valley carves a depression along a route.',
      'Path · Mountain range',
      'Raise',
      'Valley',
    ),
    slide(
      'Brush width',
      6,
      7,
      25,
      'Widen the path to seven grids. Brush paints a stroke, Path joins points and Area fills an outline.',
      '7 grids',
      1,
      1,
    ),
    drag(
      'Draw the ridge',
      [-10, -5],
      [10, -6],
      'Drag across the map. The line and handles mark the proposed route. Drag a handle to adjust a bend.',
      work(['ridge'], 'ridge', { status: 'Preview · Mountain range' }),
    ),
    worldSettings(
      'Adjust Strength, Soft edge or Roughness. Choose a Surface to finish the ridge with a particular rock.',
    ),
    press(
      'Done',
      'Close Settings. Cancel drawing discards a preview. Undo removes its most recent point.',
      'Preview ready',
    ),
    worldApply('Ridge applied'),
    press(
      'Terrace',
      'Choose Terrace to step the surrounding slopes. Terrace height controls the vertical spacing.',
      'Terrace',
      'Smooth',
    ),
    drag(
      'Terrace the ridge',
      [-10, -5],
      [10, -6],
      'Follow the ridge again with the terrace brush. Check the edges before applying.',
      work(['ridge', 'terrace'], 'ridge'),
    ),
    worldApply('Stepped ridge'),
    worldDetail(2.45, { panZ: -5, panY: 1, pitch: 0.48 }),
  ],
  { works: [] },
)
topic(
  'section',
  dm,
  'Inspect heights and protect terrain',
  'shield-check',
  'world',
  [
    press('Explore', 'Open Explore to measure land without editing it.', 'Explore'),
    press(
      'Cross-section',
      'A section samples the line from the first point to the last.',
      'Cross-section',
      'Travel',
    ),
    drag(
      'Measure terrain',
      [0, -9],
      [0, 9],
      'Draw from the ridge to the valley. The chart follows your stroke in grid units.',
      { trail: 'profile', profile: true, status: 'Height profile' },
    ),
    press(
      'Inspect',
      'Read the detailed profile. Check the bank height before drawing a river or road.',
      'Height in grids',
    ),
    press('Done', 'Return to the map. Clear removes the measurement.', { trail: null, profile: false }),
    press(
      'Protect',
      'Choose Protect. Draw over any area that a later landscape brush should skip.',
      'Protect',
      'Unprotect',
    ),
    press(
      'Area',
      'Cycle the shape control to Area to select by corners or a closed outline.',
      'Area',
      'Path',
    ),
    tap('Pick a corner', [-2, -6], 'Mark the first corner of the protected patch.', { cursor: [-2, -6] }),
    tap(
      'Pick the opposite corner',
      [2, -2],
      'Choose the opposite corner. Settings can limit the affected layers by height.',
      work(['ridge', 'river', 'protect'], 'protect', { cursor: null, locks: true }),
    ),
    worldApply('Protected'),
    press(
      'Protected areas',
      'Use the shield to check protected squares in gold. To remove protection, apply Unprotect over them.',
      { locks: true, status: 'Gold · protected' },
    ),
  ],
  { works: ['ridge', 'river'] },
)
topic(
  'waterways',
  dm,
  'Bend a river and carve a lake',
  'waves',
  'world',
  [
    press(
      'Water',
      'Open Water and choose River. Start upstream so the route follows the intended flow.',
      'River',
      'Land',
    ),
    tap('Mark the source', [-10, 6], 'Tap to start a route. The first handle marks the source.', {
      cursor: [-10, 6],
    }),
    tap(
      'Mark the outlet',
      [9, 0],
      'Set the downstream end. Tap along a segment to insert another point.',
      work(['ridge', 'channel'], 'channel', { cursor: null, status: 'Preview · River' }),
    ),
    drag(
      'Bend the route',
      [-4, 4],
      [-4, 1],
      'Drag a handle to move the bank and channel together. Smooth bends rounds the turns.',
      work(['ridge', 'river'], 'river'),
    ),
    worldSettings(
      'Choose Liquid, Depth, Bank width and Flow speed. Leave heights empty to follow the terrain or set both ends.',
    ),
    press(
      'Done',
      'Sight clarity affects character vision in this liquid. The camera has its own Water clarity control.',
      'Channel preview',
    ),
    worldApply('Channel cut'),
    press(
      'Lake',
      'Switch to Lake. Choose a surface height and set Ripple speed for the pool.',
      'Lake',
      'River',
    ),
    tap(
      'Place the lake',
      [5, 7],
      'Tap or paint the pool. Choose Area to trace a shoreline.',
      work(['ridge', 'river', 'lake'], 'lake'),
    ),
    worldApply('Lake applied'),
    worldDetail(2.3, { panZ: 3, panY: -0.3 }),
  ],
  { works: ['ridge'] },
)
topic(
  'streets',
  dm,
  'Bridge a river with a street',
  'merge',
  'world',
  [
    press('Roads', 'Choose Roads, then Street. A path follows each point you mark.', 'Street'),
    worldSettings(
      'Turn on Bridge water crossings. Kerbs, Street lights and Grade the road surface are separate options.',
    ),
    press('Done', 'Review the route before applying. A bridge has a deck above the water.', 'Street · Path'),
    drag(
      'Cross the river',
      [0, -10],
      [0, 10],
      'Draw across the water. Inspect the proposed crossing and adjust the width or handles.',
      work(['river', 'street'], 'street', { status: 'Preview · Bridge' }),
    ),
    worldApply('Street applied'),
    tap(
      'Choose the bridge',
      [0, 3],
      'In Explore and Travel, tap the crossing to choose the centre of the 3D view.',
      {
        cursor: [0, 3],
      },
    ),
    worldDetail(1.45, { panZ: 3, pitch: 0.45 }),
  ],
  { works: ['river'] },
)
topic(
  'mixes',
  dm,
  'Scatter woodland and save a brush',
  'trees',
  'world',
  [
    press('Scatter', 'Choose Scatter for a varied mixture of trees, shrubs and rocks.', 'Scatter'),
    press(
      'Woodland',
      'Open the preset by name. Use Ground filter, Spacing and Path margin to leave useful gaps.',
      'Brush preset · Woodland',
    ),
    type(
      'Coverage · 0–1',
      '0.4',
      'Enter 0.4 for a lighter spread. Clustering controls whether plants tend to gather.',
      { density: 0.4, status: 'Coverage · 0.4' },
    ),
    press(
      'Add to mix',
      'Find a design by name and use the plus button. Higher weights make a design more likely.',
      'Weighted mix',
    ),
    type('Preset name', 'Birch pass', 'Give the mixture a distinctive name.', 'Birch pass'),
    press(
      'Save mix',
      'Save the mix on this device. Export and Import transfer presets between devices.',
      'Mix saved',
      'Export',
    ),
    press(
      'Done',
      'Paint the area next. Use the hand if you need to pan while the brush is active.',
      'Brush ready',
    ),
    drag(
      'Plant a woodland',
      [-8, -1],
      [8, -4],
      'Draw through the meadow. The preview shows the proposed positions.',
      work(['river', 'grove'], 'grove', { status: 'Woodland preview' }),
    ),
    press(
      'Reroll',
      'Try another seed before applying. Keep a seed to repeat the arrangement with the same terrain and settings.',
      { seed: 63, status: 'New arrangement' },
    ),
    worldApply('Woodland applied'),
    press(
      'Clear scatter',
      'Choose Clear scatter to remove generated scenery while leaving protected objects and buildings.',
      'Clear scatter',
    ),
    drag(
      'Clear a path',
      [-3, -4],
      [4, -4],
      'Paint a clearing. Check the removal preview and press Apply to keep it.',
      work(['river', 'grove', 'clearing'], 'clearing'),
    ),
    worldApply('Clearing applied'),
    worldDetail(2, { panZ: -3 }),
  ],
  { works: ['river'] },
)
topic(
  'season',
  dm,
  'Change a season on selected layers',
  'paintbrush',
  'world',
  [
    press('Land', 'Use Land to change a surface or seasonal palette across an area.', 'Land'),
    press('Seasons', 'Choose Seasons to select a palette for this area.', 'Seasons', 'Material'),
    worldSettings('Use Affected layers to select the surface, a single level, a height range or all levels.'),
    press('Winter', 'Choose Winter from Palette. Protected areas remain unchanged.', 'Winter', 'Autumn'),
    press('Done', 'Use two corners for a rectangle or add more points around an irregular patch.', 'Area'),
    tap('First corner', [-11, -9], 'Start above the trees.', { cursor: [-11, -9] }),
    tap(
      'Opposite corner',
      [11, 0],
      'Include the woodland and leave the warm riverbank outside.',
      work(['grove', 'river', 'winter'], 'winter', { cursor: null }),
    ),
    worldApply('Winter applied'),
    press(
      'Undo',
      'With no drawing in progress, Undo reverses the last edit. Redo reapplies it.',
      work(['grove', 'river'], null, { status: 'Winter undone' }),
      'Redo',
    ),
  ],
  { works: ['grove', 'river'] },
)
topic(
  'underground',
  dm,
  'Connect rooms below the surface',
  'mountain',
  'world',
  [
    press('Caves', 'Choose Caves for a straight Tunnel, an irregular Cave or linked Dungeon rooms.', 'Caves'),
    press(
      'Dungeon',
      'Dungeon follows your route and adds chambers along the way.',
      'Dungeon',
      'Tunnel',
      'Cave',
    ),
    worldSettings(
      'Set Depth, Headroom, Room size and Room spacing. Floor at start and Floor at end set an explicit grade.',
    ),
    press('Done', 'Keep the entrance ramps and lights on for this exercise.', 'Dungeon · Path'),
    drag(
      'Trace the route',
      [-10, 0],
      [10, 0],
      'Drag the route below the surface. Reroll changes the variation before you commit.',
      work(['dungeon'], 'dungeon', { status: 'Preview · Dungeon' }),
    ),
    worldApply('Rooms linked'),
    worldDetail(2.5, { pitch: 1.24, angleCam: 0 }),
    press(
      'Cover layers',
      'Open Sets and choose the ceiling group or the Ceilings type. The cut leaves the floor intact.',
      'Ceilings',
    ),
    press(
      'Hide set',
      'Look into the rooms. The same control works for a linked ceiling of open-ended rock.',
      { cut: true, panY: -2, status: 'Ceiling lifted' },
      'Shown',
    ),
    press('Restore all', 'Return the surface to view. Hiding a ceiling never changes what a hero can see.', {
      cut: false,
      panY: 0,
      status: 'Surface restored',
    }),
  ],
  { works: [] },
)
topic(
  'caverns',
  dm,
  'Compare a tunnel and a natural cave',
  'mountain',
  'world',
  [
    press('Caves', 'Choose a tunnel for a narrow passage below a route.', 'Caves'),
    press(
      'Tunnel',
      'The width control sets the passage width. Use Settings for headroom and floor heights.',
      'Tunnel',
      'Cave',
    ),
    drag(
      'Plan a tunnel',
      [-10, 0],
      [10, 0],
      'Drag between the entrances. Check the route before committing.',
      work(['tunnel'], 'tunnel'),
    ),
    press('Cancel drawing', 'Clear the preview to try a different passage on the same route.', work([])),
    press('Cave', 'Choose Cave for uneven walls and a wider chamber.', 'Cave', 'Dungeon'),
    drag(
      'Plan the cave',
      [-10, 0],
      [10, 0],
      'Draw across the same area. Adjust the route or reroll before applying.',
      work(['cave'], 'cave'),
    ),
    worldApply('Cave created'),
    worldDetail(2.5, { pitch: 1.12 }),
    press(
      'Cover layers',
      'Open Sets and select the ceiling type. Check the outline before hiding it.',
      'Ceilings',
    ),
    press('Hide set', 'The rock lifts to reveal the tunnel bed, ramps and chamber.', {
      cut: true,
      status: 'Chamber open',
      panY: -1,
    }),
  ],
  { works: [] },
)
topic(
  'building',
  dm,
  'Place and enter a furnished building',
  'house',
  'world',
  [
    press('Towns', 'Open Towns. Choose Building for one enterable plan.', 'Towns'),
    press(
      'Building',
      'The plan button opens the available buildings and saved plans.',
      'Building',
      'Settlement',
    ),
    press(
      'Hearthside cottage',
      'Choose the cottage plan. Check the dimensions and leave room for the doorway.',
      'Cottage',
    ),
    press(
      'Furnished',
      'Choose Furnished under Interior. Shell and Damaged are alternative finishes.',
      'Furnished',
      'Shell',
      'Damaged',
    ),
    press('Done', 'Return to the map. Rotate or mirror the plan to face the street.', 'Plan ready'),
    tap(
      'Place the centre',
      [0, 0],
      'Tap the middle of a clear plot. Check the placement preview before applying.',
      work(['cottage'], null, { cursor: [0, 0] }),
    ),
    press('Rotate a quarter turn', 'Rotate the preview to change the position of the entrance.', {
      rot: 90,
      status: '90°',
    }),
    worldApply('Cottage placed'),
    worldDetail(1.65, { panY: 1 }),
    press(
      'Hide group',
      'Pick a roof panel and use the eye shortcut to lift its group. Look inside before moving pieces.',
      { cut: true, pitch: 1.06, status: 'Interior visible' },
    ),
  ],
  { works: [] },
)
topic(
  'storeys',
  dm,
  'Move between storeys and share a view',
  'square-stack',
  'world',
  [
    press(
      'Cover layers',
      'Practise with a two-storey watermill. Use Cover layers to reach the interior.',
      'Cover layers',
    ),
    press(
      'Sets',
      'Choose the roof group from Sets or use the eye shortcut on a roof panel.',
      'Roof group',
      'Pick',
    ),
    press('Hide set', 'Lift the roof and leave the upper floor visible.', {
      cut: true,
      pitch: 1.1,
      status: 'Upper floor',
    }),
    press(
      'Auto inside',
      'With cutaway enabled, Auto inside follows the active surface or piece.',
      'Auto inside',
    ),
    tap(
      'Select the ground floor',
      [0, 1, 0],
      'Choose a lower floor through a stair opening. Upper furnishings, walls and flooring lift together.',
      { storey: 0, status: 'Ground floor' },
    ),
    press(
      'Send to TV',
      'If you have display control, open Cover layers and send this view to the table. Each screen still respects sight limits.',
      panel('Table display', 'Current cover view sent', 'Sent to TV', 'monitor'),
    ),
    press('Reset TV', 'Return the display to its usual view. Your own camera stays on the ground floor.', {
      card: null,
      status: 'TV reset',
    }),
    press(
      'Restore all',
      'Move your focus outside and restore manual changes to see the complete building again.',
      {
        cut: false,
        storey: null,
        pitch: 0.58,
        status: 'Building restored',
      },
    ),
  ],
  { works: ['mill'], detail: true, zoom: 1.8, panY: 1.4 },
)
topic(
  'settlement',
  dm,
  'Lay out a settlement',
  'castle',
  'world',
  [
    press('Towns', 'Open Towns and choose Settlement to plan several buildings at once.', 'Towns'),
    press('Settlement', 'Choose a district and leave a margin around its plots.', 'Settlement', 'Building'),
    press(
      'Village',
      'Choose a village, town, city or fortress. Adjust Plot gap and the interior finish.',
      'District · Village',
      'City',
      'Fortress',
    ),
    press('Done', 'Select two corners or outline a larger area for the district.', 'District ready'),
    tap('First corner', [-18, -18], 'Tap one corner of an empty district.', { cursor: [-18, -18] }),
    tap(
      'Second corner',
      [18, 18],
      'Review the streets, doorways and buildings inside this boundary.',
      work(['town'], 'town', { cursor: null, status: 'Settlement preview' }),
    ),
    press('Reroll', 'Try another layout. Expand the boundary if a plan cannot fit.', {
      seed: 302,
      status: 'New layout',
    }),
    worldApply('Village applied'),
    press(
      'Undo',
      'Reverse the whole settlement edit at once. Redo restores it.',
      work([], null, { status: 'Settlement undone' }),
      'Redo',
    ),
    press(
      'Redo',
      'Bring back the roads, buildings and interiors from the same edit.',
      work(['town'], null, { status: 'Village restored' }),
      'Undo',
    ),
  ],
  { works: [], size: 21 },
)
topic(
  'save-plan',
  dm,
  'Save and reuse a region',
  'square-dashed',
  'world',
  [
    press('Explore', 'Use Explore to capture a region for later placement.', 'Explore'),
    press(
      'Save region',
      'Select the blocks, structures and furnishings you want in the plan.',
      'Save region',
      'Travel',
    ),
    tap('First corner', [-5, -5], 'Start outside the building.', { cursor: [-5, -5] }),
    tap(
      'Opposite corner',
      [5, 5],
      'Enclose the whole building. The host can also use Backup for a private world with local designs and characters.',
      { trail: 'parcel', cursor: null },
    ),
    press(
      'Save plan',
      'Save this region as a reusable plan on this device.',
      panel('Save a plan', 'Name the selected region', 'Save a plan', 'save'),
    ),
    type('Name', 'Mill yard', 'Use a name you can find later.', 'Mill yard'),
    press('Save plan', 'The plan is now listed in the Building settings.', {
      card: null,
      trail: null,
      status: 'Plan saved',
    }),
    press('Towns', 'Choose Towns, Building, then open the plan settings.', 'Towns'),
    press(
      'Building',
      'Choose Mill yard in Enterable building. Download a saved plan to share it, or Import a plan file.',
      panel('Saved plans', 'Mill yard · Saved', 'Ready to reuse', 'house'),
    ),
  ],
  { works: ['cottage'] },
)

group = 'Altitude and swimming'
topic(
  'height',
  dm,
  'Lift a piece, fly and land',
  'arrow-up-from-line',
  'party',
  [
    press(
      'Move',
      'Use Move to change the position of a creature or prop. Use Build for structural pieces.',
      'Move',
      'Build',
    ),
    tap(
      'Select the wyrmling',
      'hero',
      'Tap the wyrmling. A vertical Height control sits beside its turn dial.',
      {
        pick: ['hero'],
        handles: 'Height',
        status: 'Height · 0',
      },
    ),
    drag(
      'Drag Height',
      'lift',
      'liftUp',
      'Slide up to raise the wyrmling. Drag down to lower it. Height is measured in grids.',
      { heroAt: [-1, 1, 1.25], status: '1.25 grids' },
    ),
    press('Height', 'Tap Height to open the exact Altitude and Anchor controls.', {
      handles: null,
      status: 'Height controls',
    }),
    press(
      'Fixed altitude',
      'Choose Fixed altitude for a constant height over changing terrain. Above ground preserves a clearance instead.',
      'Fixed altitude',
      'Above ground',
    ),
    type('Altitude', '2', 'Enter 2 to raise the wyrmling to the second grid level.', {
      heroAt: [-1, 1, 2],
      status: 'Altitude · 2',
    }),
    press(
      'Fly',
      'Set Pose to Fly in Details. Poses change the model independently of its height.',
      { look: { pose: 'fly' }, status: 'Fly' },
      'Hover',
    ),
    drag(
      'Fly to the right',
      'hero',
      [1, 1, 2],
      'Close the panel and drag the creature. Its fixed altitude stays at two grids.',
      { heroAt: [1, 1, 2], status: 'Altitude · 2' },
    ),
    type(
      'Fall time (s)',
      '1',
      'Reopen Height. Enter the duration for the visible descent in seconds.',
      '1 second',
    ),
    press('Fall to support', 'Drop the wyrmling onto the surface below. Undo restores the last position.', {
      heroAt: [1, 1, 0],
      look: { pose: 'land' },
      status: 'Landed',
    }),
  ],
  {
    actor: 'moon-dragon-wyrmling',
    zoom: 0.67,
    pitch: 0.45,
    panY: 1,
    solo: true,
    noWolf: true,
    noBox: true,
    heroAt: [-1, 1, 0],
  },
)
topic(
  'anchors',
  dm,
  'Hang a light below a ceiling',
  'lamp',
  'build',
  [
    tap(
      'Pick the lantern',
      'lamp',
      'Tap the lantern below the stone ceiling. Open Details and scroll to Height.',
      {
        pick: ['lamp'],
        status: 'Lantern selected',
      },
    ),
    press('Details', 'Open the Anchor menu. Suspended requires an overhead block.', 'Anchor'),
    press(
      'Suspended',
      'Suspend this lantern one grid below the underside. A suspended piece follows the next ceiling when moved beneath it.',
      { lampAt: [0, 0, 1.5], status: 'Drop · 1' },
      'Above ground',
    ),
    type(
      'Drop',
      '0.75',
      'Enter the distance below the underside. A smaller drop brings the lantern closer to the ceiling.',
      { lampAt: [0, 0, 1.75], status: 'Drop · 0.75' },
    ),
    press(
      'Ground or deck',
      'Return the light to its support. Use Above ground and Clearance to keep a fixed gap above a surface.',
      { lampAt: [0, 0, 0], status: 'Resting on ground' },
      'Above ground',
    ),
  ],
  {
    layer: true,
    layerBase: 2.5,
    layerTop: 2.9,
    lampAt: [0, 0, 0],
    hanging: true,
    pitch: 0.21,
    panY: 1.2,
    zoom: 0.6,
  },
)
const reefStart = { depth: 3, pitch: 0.42, panY: -1.1, heroAt: [-1, 0.3, -0.06], zoom: 0.88 }
topic(
  'underwater',
  'host dm player table',
  'Look through water and inspect the bed',
  'waves',
  'reef',
  [
    press(
      'Through surface',
      'Use the waves control to cycle water views. Through surface lets an interactive seat target the bed through the water.',
      { waterView: 'through', status: 'Through surface' },
    ),
    press(
      'Underwater',
      'Switch again to remove the surface and see the camera haze. A player can still see only what the character can see.',
      { waterView: 'under', pitch: 0.7, panY: -2, status: 'Underwater' },
    ),
    press(
      'Above water',
      'Cycle back to the waterline. These camera changes leave the liquid, character vision and positions alone.',
      { waterView: 'above', pitch: 0.42, panY: -1.1, status: 'Above water' },
    ),
  ],
  reefStart,
)
topic(
  'swim',
  dm,
  'Dive, swim and resurface',
  'waves',
  'reef',
  [
    press(
      'Underwater',
      'Choose Underwater in View settings so you can see the swimmer throughout this exercise.',
      {
        waterView: 'under',
        pitch: 0.47,
        status: 'Underwater',
      },
    ),
    tap('Select the ranger', 'hero', 'In Move, tap the ranger and open Details.', {
      pick: ['hero'],
      status: 'Ranger',
    }),
    press(
      'Dive',
      'Choose Dive under Pose. Set the depth separately with the Anchor and Depth controls.',
      { pose: 'dive', status: 'Diving pose' },
      'Swim',
    ),
    press(
      'Below water',
      'Choose Below water for a position measured down from the surface.',
      { heroAt: [-1, 0.3, -1.06], status: 'Depth · 1' },
      'Float on water',
    ),
    type(
      'Depth',
      '2',
      'Enter a positive depth of two grids. The bed limits how far the swimmer can descend.',
      {
        heroAt: [-1, 0.3, -2.06],
        status: 'Depth · 2',
      },
    ),
    press(
      'Swim',
      'Choose Swim under Pose and close the panel. The anchor preserves depth when the next square is deep enough.',
      { pose: 'swim', status: 'Swimming' },
      'Swim up',
    ),
    drag(
      'Swim across',
      'hero',
      [1, 0.3, -2.06],
      'Drag the ranger across the pool. A player would request the destination with a marker.',
      { heroAt: [1, 0.3, -2.06], status: 'Depth · 2' },
    ),
    press(
      'Bed',
      'Open Height and use Bed to move down onto the floor.',
      { heroAt: [1, 0.3, -3], status: 'On the bed' },
      'Surface',
    ),
    press(
      'Swim up',
      'Set Pose to Swim up before raising the miniature.',
      { pose: 'swim-up', status: 'Ascent pose' },
      'Dive',
    ),
    press(
      'Surface',
      'Use Surface to reach the waterline. Float on water keeps the piece at the surface as it moves.',
      { heroAt: [1, 0.3, -0.06], status: 'Surface' },
      'Bed',
    ),
    press(
      'Tread',
      'Choose Tread or Float for a resting pose at the surface.',
      { pose: 'tread', waterView: 'through', status: 'Treading water' },
      'Float',
    ),
  ],
  reefStart,
)
topic(
  'water-light',
  dm,
  'Adjust underwater light and visibility',
  'sun',
  'reef',
  [
    menu(),
    display(),
    press('Underwater', 'Set Water view to Underwater. The camera haze helps distinguish depth.', {
      waterView: 'under',
      panY: -2.2,
      status: 'Underwater',
    }),
    slide(
      'Water clarity',
      0.65,
      0.9,
      1,
      'Raise Water clarity to reduce haze on your screen. The world builder’s Sight clarity separately sets how far characters see through that liquid.',
      { waterClarity: 0.9, status: 'Camera clarity · 0.9' },
      0.05,
      0.1,
    ),
    tap('Select the lantern', 'lamp', 'Return to Move and tap the submerged lantern.', {
      pick: ['lamp'],
      status: 'Lantern',
    }),
    press(
      'Turn on',
      'Use Details to turn on the light. Check the illuminated patch on the bed.',
      { lit: true, status: 'Light on' },
      'Turn off',
    ),
    press('Turn off', 'Switch it off again. Use Play to check the actual view of a particular character.', {
      lit: false,
      status: 'Light off',
    }),
  ],
  { ...reefStart, heroAt: [-1, 0.3, -2], pose: 'swim', night: true, lit: false },
)

group = 'Creatures and scale'
topic(
  'tiny',
  dm,
  'Fit tiny animals inside one grid',
  'grid-2x2',
  'build',
  [
    place(),
    type(
      'Search all designs',
      'Field mouse',
      'Search by name. The field mouse uses one eighth of a grid on each side.',
      'Field mouse',
    ),
    press('Field mouse', 'Choose the mouse and zoom into one square before placing it.', {
      zoom: 0.13,
      status: '⅛ × ⅛ grid',
    }),
    tap(
      'Place the mouse',
      [-0.19, -0.19],
      'Tap inside the square. Small bases align to fractions of a grid.',
      {
        sample: 'mouse',
        sampleAt: [-0.1875, -0.1875],
        showBase: true,
        status: 'Mouse placed',
      },
    ),
    place(),
    type(
      'Search all designs',
      'Tabby kitten',
      'Find a kitten. Its base is one quarter of a grid on each side.',
      'Tabby kitten',
    ),
    press('Tabby kitten', 'Choose another clear part of the same square.', '¼ × ¼ grid'),
    tap(
      'Place the kitten',
      [0.25, 0.25],
      'Tap beside the mouse. Check both bases before confirming a crowded placement.',
      { companion: 'kitten', status: 'Two animals in one square' },
    ),
    press(
      'Details',
      'Tap a small figure and open Details. When several are close together, Nearby lists their names and positions.',
      { baseTarget: 'companion', status: 'Tabby kitten' },
    ),
    press(
      'Nearby (2)',
      'Select Field mouse to switch targets without moving either animal.',
      { baseTarget: 'sample', status: 'Field mouse' },
      'Grid base',
    ),
    press(
      'Undo',
      'Undo removes only the last placement. Other tiny animals and the supporting square stay put.',
      { companion: null, status: 'Kitten removed' },
      'Redo',
    ),
  ],
  { empty: true, zoom: 0.5, pitch: 0.61, panY: 0.05, grid: 0.55 },
)
topic(
  'dragons',
  dm,
  'Compare dragon ages and scale a base',
  'skull',
  'build',
  [
    place(),
    type(
      'Search all designs',
      'Reef Dragon',
      'Search by the dragon family name. Hatchling, Wyrmling, Young, Adolescent, Adult, Elder and Ancient are separate models.',
      'Reef Dragon',
    ),
    press(
      'Young Reef Dragon',
      'Choose the young model. Its base is two grids wide and two grids deep.',
      '2 × 2 grids',
      'Adult',
      'Ancient',
    ),
    tap(
      'Place the dragon',
      [0, 0],
      'Place it near the centre of a clear plot. Check the highlighted base beneath the body.',
      { sample: 'reef-dragon-young', sampleAt: [0, 0], showBase: true, status: '2 × 2 grids' },
    ),
    press(
      'Details',
      'Use Size multiplier to scale the miniature. A design’s normal base controls how much space it reserves.',
      'Details',
    ),
    slide(
      'Size multiplier',
      1,
      2,
      4,
      'Increase Size multiplier to two. The young dragon now reserves four grids on each side. Scaling keeps its current model.',
      { sampleSize: 2, zoom: 1.2, status: '4 × 4 grids' },
      0.0625,
      0.0625,
    ),
    press('Undo', 'Restore the original size, then reopen Details for this dragon.', {
      sampleSize: 1,
      status: '2 × 2 grids',
    }),
    press(
      'Dragon age',
      'Select a different age for the current strain. Check its new base before using it on a crowded map.',
      'Dragon age',
    ),
    press(
      'Adult · 4',
      'An adult reef dragon uses a four by four base at its normal size.',
      { sample: 'reef-dragon-adult', zoom: 1.25, panY: 1, status: '4 × 4 grids' },
      'Young',
      'Elder',
    ),
    press(
      'Ancient · 8',
      'The ancient form reserves eight by eight grids. Its wings and tail can extend beyond the base.',
      { sample: 'reef-dragon-ancient', zoom: 1.95, panY: 2, status: '8 × 8 grids' },
      'Adult',
      'Elder',
    ),
  ],
  { empty: true, radius: 7, zoom: 0.83, pitch: 0.47, panY: 0.8 },
)

topic(
  'sizes',
  dm,
  'Change size while keeping a fixed base',
  'grid-2x2',
  'build',
  [
    tap('Select the dog', 'sample', 'Choose the guard mastiff in Move and open Details.', {
      showBase: true,
      status: '1 × 1 grid',
    }),
    press(
      'Details',
      'Look under Grid base for the size presets and the width and depth fields.',
      'Grid base',
    ),
    press('Lock base', 'Reserve its current one by one space even if the model grows.', {
      sampleAttrs: { baseWidth: 1, baseDepth: 1, fixedBase: true },
      status: 'Base locked',
    }),
    press(
      'Size presets',
      'Presets run from Tiny through Enormous. They adjust the model to the selected span.',
      'Size presets',
    ),
    press(
      'Large · 2',
      'Double the model size. The teal outline still occupies a single square.',
      { sampleSize: 2, status: '1 × 1 locked' },
      'Medium',
      'Huge',
    ),
    press(
      'Unlock base',
      'Return to the design’s scaling. The base expands to two by two grids. Check any red warnings before accepting.',
      { sampleAttrs: null, status: '2 × 2 grids' },
    ),
    type(
      'Base width in grids',
      '0.5',
      'Custom dimensions use eighth-grid steps at normal size. At twice normal size, this width becomes one grid.',
      { sampleAttrs: { baseWidth: 0.5 }, status: '1 × 2 grids' },
    ),
    press('Reset', 'Restore the design base and retain the current model size.', {
      sampleAttrs: null,
      status: '2 × 2 grids',
    }),
  ],
  { sample: 'mastiff', sampleAt: [0, 0], empty: true, radius: 4, zoom: 0.7, panY: 0.46 },
)
