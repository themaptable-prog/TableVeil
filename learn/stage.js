// The walkthrough uses bundled definitions and a disposable scene only.
// No session, transport, registry, file picker, or persistent world is opened.
import * as T from '../vendor/three.js'
import { catalogue, model } from '../models.js'
import { buildTerrain } from '../terrain.js'
import { cutRadius } from '../cutaway.js'
import { hideAbove } from '../floors.js'
import { sliceWorld } from '../strata.js'
import { createWorld, largeWorldIndex, sightWorld } from '../world.js'
import { district } from '../district.js'
import { fitFootprint } from '../footprints.js'
import { practiceField } from './field.js'

const defs = new Map(catalogue.map((d) => [d.id, d])),
  get = (id) => defs.get(id)
const locations = {
  hero: [-1, 1, 0.55],
  friend: [-2, -1, 0.48],
  crate: [2, 1, 0.38],
  chest: [2, 1, 0.45],
  door: [0, -1, 0.7],
  wolf: [1, -1, 0.46],
  one: [-1, 0],
  two: [0, 0],
  three: [1, 0],
  far: [2, -1],
  start: [-1, 1],
  end: [1, -1],
  middle: [0, 0],
  high: [0, 0, 1.15],
  side: [1, 0, 1],
  lamp: [0, 0, 0.52],
  boat: [0, 0, 0.2],
  next: [1, 1],
  highGoal: [1, 0, 1],
  left: [-2, 0],
  right: [2, 0],
}
const vec = ([x, z, y = 0]) => new T.Vector3(x, y, z)
const lerp = (x, y, t) => x + (y - x) * t
function dispose(o) {
  if (!o) return
  o.removeFromParent()
  o.traverse((n) => {
    n.geometry?.dispose()
    for (const m of [n.material].flat()) m?.dispose()
  })
}
function build(kind, v) {
  let world = {
    id: 'practice',
    name: 'Mill crossing',
    unit: 5,
    cells: [],
    items: [],
    weather: v.weather || 'clear',
    sun: v.night ? 0.05 : 1,
    ambient: v.night ? 0.1 : 0.8,
  }
  const cell = (x, z, y, mat, extras = {}) =>
    world.cells.push({ id: 'g' + x + '_' + z, x, z, y, mat, ...extras })
  const put = (id, asset, x, z, scale = 1, rot = 12, extras = {}) =>
    world.items.push({ id, asset, role: 'object', x, y: 0, z, scale, rot, ...extras })
  const hero = (x, z, scale) =>
    put('hero', v.actor || 'knight', x, z, scale, v.initialFacing ?? 18, {
      role: 'pc',
      name: 'Bryn',
      sight: v.sight || 'normal',
      ...v.look,
    })
  const studio = kind === 'studio',
    portrait = kind === 'hero',
    reef = kind === 'reef',
    water = kind === 'boat' || reef,
    terrain = kind === 'build',
    forest = kind === 'brook',
    gate = kind === 'gate',
    lamp = kind === 'light'
  const radius = v.radius || (portrait || studio ? 1 : 3)
  for (let x = -radius; x <= radius; x++)
    for (let z = -(v.radius || Math.min(2, radius)); z <= (v.radius || Math.min(2, radius)); z++) {
      const isCentre = z === 0 && Math.abs(x) <= 1,
        edge = Math.abs(x) === radius || Math.abs(z) === (v.radius || 2)
      const river = water || (v.river && isCentre) || (forest && !v.blank && x === 2)
      const tile = terrain && ((z === 0 && x === 0) || (v.extend && x === 1 && z === 0))
      if (tile && v.hole) continue
      let extras = river
        ? { liquid: v.water || 'water', flow: v.flow ?? 60, speed: v.flowSpeed ?? 1, level: -0.06 }
        : {}
      let y =
        river || (v.drained && isCentre)
          ? -(v.depth || 0.45)
          : tile
            ? v.rise || 0
            : (edge || (v.plane && !isCentre)) && terrain
              ? 0.24
              : 0
      if (tile && v.slope) extras.corners = [v.slope, v.slope, 0, 0]
      if (tile && v.face) extras.faces = { top: v.face }
      if (tile && v.openBelow) extras.openBottom = true
      let mat = v.blank
        ? 'grass'
        : river
          ? 'sand'
          : studio
            ? 'planks'
            : tile && v.block
              ? v.block
              : isCentre && v.brush
                ? v.brush
                : v.snow
                  ? 'snow'
                  : v.sand
                    ? 'sand'
                    : z === 0 && !terrain
                      ? 'dirt'
                      : (x * 33 + z) % 3
                        ? 'grass'
                        : 'grass-6'
      cell(x, z, y, mat, extras)
    }
  if (studio) {
    const parts = []
    if (v.part)
      parts.push({ id: 'post', shape: 'cylinder', y: 0.65, h: 1.3, w: 0.14, d: 0.14, color: '#ac7552' })
    if (v.beam)
      parts.push({ id: 'arm', parent: 'post', x: 0.29, y: 0.58, w: 0.8, h: 0.12, d: 0.12, color: '#d99753' })
    if (v.socket)
      parts.push({
        id: 'hook',
        parent: 'arm',
        x: 0.31,
        y: -0.08,
        shape: 'torus',
        w: 0.18,
        d: 0.18,
        h: 0.18,
        color: '#dfbc82',
      })
    if (v.linked)
      parts.push({
        id: 'light',
        asset: 'lantern',
        parent: 'hook',
        scale: 0.91,
        poses: { open: { rx: 28, x: 0.24 } },
        y: -0.62,
      })
    if (v.duplicate)
      parts.push({ id: 'boot', shape: 'cylinder', w: 0.48, h: 0.14, d: 0.48, y: 0.07, color: '#976343' })
    if (parts.length)
      put('lamp', 'lantern', -0.25, 0, 1.1, 0, { shape: 'custom', parts, open: v.open, on: v.lit !== false })
    else put('lamp', v.asset || 'lantern', 0, 0, 1.6, 0, { on: v.lit !== false, ...v.look })
  } else if (portrait) {
    hero(0, 0, 1.15)
    if (v.scene) {
      put('fern', 'fern', -0.78, 0.38, 0.62)
      put('tree', 'pine', 0.88, -0.76, 0.8)
      put('bush', 'bush', -0.84, -0.87, 0.54)
    }
    if (v.sceneProp) put('prop', 'rock', 0.35, 0.85, 0.62)
  } else if (reef) {
    const floor = -(v.depth || 3)
    put('hero', 'ranger', -1, 0.3, 1, 44, { role: 'pc', pose: v.pose || 'tread', y: -0.06 })
    put('ray', 'ray', 1.7, -0.6, 1.3, -20, { pose: 'swim', y: floor + 1 })
    put('coral', 'fan-coral', -1.7, -0.8, 1.6, 20, { y: floor })
    put('shell', 'sea-star', 2, 0.8, 1.1, -20, { y: floor })
    put('stones', 'rock', 1, -1, 1.3, 25, { y: floor })
    put('kelp', 'kelp', -2.5, 0.5, 1.5, 0, { y: floor })
    put('lamp', 'lantern', 0.35, 0.6, 1, 0, { y: floor, on: !!v.lit })
    put('fish', 'goldfish', 0.5, 0.2, 1.25, 40, { pose: 'swim', y: floor + 0.72 })
  } else if (water) {
    put('boat', 'boat', 0, 0, 1, 10)
    hero(0, 0, 0.76)
    world.items.at(-1).y = 0.29
  } else if (gate && !v.empty) {
    hero(0, 1, 1)
    put('friend', 'ranger', -2, 0, 0.96, 30, { role: 'pc', name: 'Ash' })
    put('wolf', 'wolf', 0, -2, 1.1, 155, { role: 'monster', invisible: !!v.invisible })
    if (!v.noDoor) {
      put('door', 'door', 0, -1, 1, 0, { open: v.open, angle: v.open ? 90 : 0 })
      for (let i of [-1, 1, 2]) put('wall' + i, 'stone-wall', i, -1, 1, 0)
    }
    put('torch', 'torch', 0, 1, 1, 0, { range: 1.8, on: true })
    world.items.at(-1).x = -0.6
    put('trap', 'trap', 1, 1, 0.74, 0, { private: true })
  } else if (lamp) {
    put('lamp', 'lantern', 0, 0, 1.5, 12, { on: v.lit !== false, ...v.look })
    put('chest', 'chest', 2, 1, 1.18, -24, { open: v.open, angle: v.angle })
    put('crate', 'crate', -2, 0, 0.94, 32)
  } else if (!terrain) {
    if (!v.empty) hero(-1, 1, 1.14)
    if (!v.empty && !v.solo) put('friend', 'ranger', -2, -1, 0.96, 23, { role: 'pc', name: 'Ash' })
    if (!v.empty && !v.noWolf)
      put('wolf', 'wolf', 1, -1, 1.05, -28, { role: 'monster', invisible: !!v.invisible, hidden: v.hidden })
    if (!forest && !v.empty && !v.noBox) put('crate', 'crate', 2, 1, v.boxScale || 1, -15, { ...v.box })
    if (forest && !v.blank) put('bridge', 'bridge', 2, 0, 0.75, 0)
    if (v.trap) put('trap', 'trap', 1, 1, 0.74, 0, { private: true })
  }
  if (!portrait && !studio && !water && !gate && !v.empty) {
    for (let [i, [a, x, z, s]] of [
      ['pine', -2.85, -1.55, 0.87],
      ['bush', -2.68, -0.6, 0.65],
      ['birch', 2.63, -1.7, 0.79],
      ['rock', -2.7, 1.4, 0.52],
      ['fern', 2.7, 0.27, 0.63],
      ['flower', -2.3, 1.82, 0.62],
    ].entries())
      put('extra' + i, a, x, z, s)
    if (forest) {
      put('house', 'cottage', -0.65, -1.75, 0.7, -11)
      put('sign', 'sign', -2, 0.47, 0.8, -27)
    }
  }
  if (kind === 'chamber')
    for (let x = -radius; x <= radius; x++)
      for (let z = -radius; z <= radius; z++)
        if (x || z) world.cells.push({ x, z, id: 'cap' + x + '_' + z, base: 1.95, y: 2.25, mat: 'stone' })
  if (v.spider) put('spider', 'spider', 1, 1, 1.15, 30, { role: 'monster', invisible: true })
  if (v.wall)
    for (const x of [-1, 0, 1])
      put('wall' + x, !x && v.wall === 'door' ? 'door' : 'stone-wall', x, -0.5, 1, 0)
  if (v.roof) for (const x of [-1, 0, 1]) put('roof' + x, 'straw-roof', x, -0.3, 1, 0, { y: 1.5 })
  if (v.ceiling) world.cells.push({ x: 0, z: 0, y: 3, base: 2.7, id: 'ceiling', mat: 'planks' })
  if (v.layer)
    world.cells.push({
      id: 'layer',
      x: 0,
      z: 0,
      base: v.layerBase,
      y: v.layerTop,
      openTop: !!v.openAbove,
      mat: 'stone',
    })
  if (v.sample) {
    const [x, z] = v.sampleAt || [0, 0]
    put('sample', v.sample, x, z, v.sampleSize || 1, 0, {
      ...v.sampleAttrs,
      ...(v.samplePose ? { pose: v.samplePose } : {}),
    })
    if (v.blocker) put('crate', 'crate', 2, 1, 1, 0)
  }
  if (v.companion) put('companion', v.companion, 0.25, 0.25, 1, -40)
  if (v.hanging) put('lamp', 'lantern', 0, 0, 1, 0, { on: true })
  if (v.brushWide)
    for (const [j, x] of [-2, 0, 2].entries())
      for (const z of [-1, 1]) put('tree' + x + z, 'pine', x, z, 0.53 + 0.19 * (j % 2), x * 30 - 15)
  if (v.brushProp) for (const x of [-1, 0, 1]) put('brush' + x, v.brushProp, x, 0, 0.72)
  if (v.scatter)
    for (const [i, [x, z]] of [
      [-1, 1],
      [0, 1],
      [1, -1],
      [-2, 0],
      [1.7, 1],
    ].entries())
      put('scatter' + i, 'pine', x, z, 0.63 + 0.14 * (i % 2))
  if (v.place) put('place', v.place, 0, 0, 1)
  if (v.copy) put('copy', v.copy, 1, 0, v.boxScale || 0.82, -25, v.box || {})
  if (v.groupCopy) {
    put('clone', 'lantern', 1, 0, 1.5, 12)
    put('copy', 'crate', -1, 0, 0.94, 32)
  }
  if (v.effects) for (const x of v.many ? [-1, 0, 1] : [0]) put('fx' + x, v.effects, x, 0, 1, 0, v.fx || {})
  if (Number.isFinite(v.sampleHeight)) world = hideAbove(world, v.sampleHeight)
  if (Number.isFinite(v.demoSlice))
    world = sliceWorld(world, { x: 0, y: 0, z: 0 }, { mode: 'slice', height: v.demoSlice, scope: 'world' })
  if (v.filtered) world = sightWorld(world, get, v.filtered)
  if (v.privateArea) world.cells = world.cells.filter((c) => c.x < 0 || c.x > 1 || c.z !== 0)
  return world
}
// Generate the practice list from the local scene, including its line of sight.
export function practiceRoster(scene, state, tab, query = '') {
  const w = build(scene, state)
  const source =
    tab === 'Visible monsters' && !state.filtered
      ? sightWorld(w, get, state.eye || 'party', null, 'monsters')
      : w
  const rank = (i) => (i.role === 'pc' ? 0 : i.role === 'npc' ? 1 : i.role === 'monster' ? 2 : 3)
  return source.items
    .filter((i) =>
      tab === 'Characters' ? ['pc', 'npc'].includes(i.role) : tab === 'All pieces' || i.role === 'monster',
    )
    .sort((a, b) => rank(a) - rank(b) || (a.name || a.asset).localeCompare(b.name || b.asset))
    .map((i) => ({
      id: i.id,
      name: i.name || get(i.asset)?.name || i.asset,
      detail: i.hidden
        ? 'Hidden'
        : i.invisible
          ? 'Invisible'
          : i.distant
            ? 'Distant'
            : { pc: 'PC', npc: 'NPC', monster: 'Monster' }[i.role] || 'Prop',
    }))
    .filter((i) => i.name.toLowerCase().includes(query.toLowerCase()))
}
export function createStage(canvas) {
  const field = practiceField(canvas, defs)
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(1.5, devicePixelRatio || 1))
  const scene = new T.Scene(),
    ortho = new T.OrthographicCamera(-4, 4, 4, -4, 0.05, 260),
    perspective = new T.PerspectiveCamera(36, 1, 0.05, 260),
    scenery = district(scene)
  const sun = new T.DirectionalLight('#ffedcf', 2),
    hemi = new T.HemisphereLight('#fffbe5', '#abc1c9', 1.72),
    torch = new T.PointLight('#ffce77', 0, 6, 1.5)
  scene.add(hemi, sun, torch)
  const labels = document.getElementById('labels'),
    curtain = document.getElementById('curtain')
  const meshes = new Map(),
    tags = [],
    markers = new T.Group()
  scene.add(markers)
  let camera = ortho,
    world,
    valley,
    ground,
    terrainKey,
    active,
    kind,
    state = {},
    before = {},
    width = 0,
    height = 0,
    fraction = 0,
    dirty = true
  function tag(point, text, num) {
    const node = document.createElement('span')
    node.className = 'pin' + (num ? ' num' : '')
    node.textContent = text
    labels.append(node)
    tags.push({ node, point })
  }
  function ring(id, colour = '#ffda83', radius = 0.63) {
    let m = new T.Mesh(
      new T.RingGeometry(radius - 0.064, radius, 48),
      new T.MeshBasicMaterial({ color: colour, transparent: true, depthTest: false, side: T.DoubleSide }),
    )
    m.position.copy(vec(resolve(id)))
    m.position.y += 0.04
    m.rotation.x = -Math.PI / 2
    m.renderOrder = 8
    markers.add(m)
    return m
  }
  function line(points, colour, dashed = false) {
    const mat = dashed
      ? new T.LineDashedMaterial({ color: colour, dashSize: 0.13, gapSize: 0.08, depthTest: false })
      : new T.LineBasicMaterial({ color: colour, depthTest: false })
    const line = new T.Line(new T.BufferGeometry().setFromPoints(points.map(vec)), mat)
    line.computeLineDistances()
    line.renderOrder = 7
    markers.add(line)
    return line
  }
  function resolve(key, aim = false) {
    if (Array.isArray(key)) return key
    const row = meshes.get(key)
    if (row) {
      const p = row.mesh.position
      return [p.x, p.z, p.y + (aim ? (locations[key]?.[2] ?? 0.38) : 0)]
    }
    return locations[key] || locations.middle
  }
  function outline(x, z, y, colour, w = 1, d = 1) {
    const edge = [
      [-0.46, -0.46],
      [0.46, -0.46],
      [0.46, 0.46],
      [-0.46, 0.46],
      [-0.46, -0.46],
    ]
    line(
      edge.map(([dx, dz]) => [x + dx * w, z + dz * d, y]),
      colour,
    )
  }
  function previewBase() {
    const sample = world.items.find((i) => i.id === (state.baseTarget || 'sample'))
    // A Studio exercise changes a temporary definition, never the registered model.
    const lookup = (id) =>
      id === sample.asset && state.designBase ? { ...get(id), ...state.designBase } : get(id)
    const base = fitFootprint(world, sample, lookup)
    for (const { x, y, z, conflict, width = 1, depth = 1 } of base.tiles) {
      const colour = conflict ? '#ff665c' : base.solid ? '#42ebbf' : '#76c6ff'
      const tile = new T.Mesh(
        new T.PlaneGeometry(0.92 * width, 0.92 * depth),
        new T.MeshBasicMaterial({
          color: colour,
          transparent: true,
          opacity: conflict ? 0.45 : 0.29,
          depthWrite: false,
        }),
      )
      tile.position.set(x, y + 0.025, z)
      tile.rotation.x = -Math.PI / 2
      markers.add(tile)
      outline(x, z, y + 0.045, colour, width, depth)
      if (conflict)
        for (const dx of [-0.28, 0.28])
          line(
            [
              [x - dx, z - 0.28, y + 0.05],
              [x + dx, z + 0.28, y + 0.05],
            ],
            '#ffc4a0',
          )
    }
  }
  function note() {
    for (let n of [...markers.children]) dispose(n)
    labels.replaceChildren()
    tags.length = 0
    for (let id of state.pick || []) {
      const p = resolve(id)
      const i = state.pick.indexOf(id)
      if (!meshes.has(id)) {
        const s = 0.45,
          h = (world.cells.find((c) => c.x === p[0] && c.z === p[1])?.y || 0) + 0.06
        const edge = [
          [-s, -s],
          [s, -s],
          [s, s],
          [-s, s],
          [-s, -s],
        ]
        line(
          edge.map(([x, z]) =>
            state.side
              ? [p[0] + 0.51, p[1] + x, z + 0.51]
              : [p[0] + x, p[1] + z, h + (z < 0 ? state.slope || 0 : 0)],
          ),
          '#ffe3a4',
        )
      } else ring(id)
      if (state.numbered) tag([p[0], p[1], meshes.has(id) ? 1.24 : 0.25], String(i + 1), true)
    }
    if (state.turnActor) ring(state.turnActor, '#ffad39', 0.76)
    if (state.sample && state.showBase) previewBase()
    if (state.layerSelected) outline(0, 0, state.layerTop + 0.04, '#ffe3a4')
    if (state.localPick) {
      ring(state.localPick, '#9fefff', 0.265)
      ring(state.localPick, '#ffffff', 0.078)
    }
    if (state.pending) tag(resolve(state.pending, true), state.pendingText || '1 · Next corner')
    if (state.labels)
      for (const [k, text] of Object.entries(state.labels)) {
        if (!meshes.has(k) && (!locations[k] || state.filtered)) continue
        const pt = resolve(k, true)
        tag([pt[0], pt[1], pt[2] + 0.73], text)
      }
    if (state.aim || state.pin) {
      const [hx, hz] = resolve('hero')
      if (state.aim) tag([hx, hz, 1.44], 'Pick target')
      ring('hero', '#81edc1', 0.61)
      const y = state.lift || 0
      const p = state.attack ? [1, -1, y + 0.4] : [1, 0, y + 0.12]
      const colour = state.attack ? '#ff9d8a' : state.attention ? '#ffd577' : '#81edc1'
      line([[hx, hz, 0.12], [hx, 0, 0.12], [1, 0, 0.12], ...(state.attack ? [[1, -1, 0.12]] : [])], colour)
      line([[hx, hz, 0.23], p], '#fff4d7', true)
      if (y) line([[1, 0, 0], p], colour, true)
      if (state.pin) {
        ring(p, colour, 0.37)
        tag([p[0], p[1], p[2] + 0.24], state.attack ? 'Attack' : state.attention ? 'Attention' : 'Move')
      }
    }
    if (state.multiMark) {
      ring('one', '#ffbd7b', 0.36)
      tag([-1, 0, 0.2], 'Attention')
    }
    if (state.dial) ring(state.dial, '#ffc66f', 0.86)
    if (state.socket && state.showAnchor !== false) tag([0.43, 0, 1.46], 'Anchor')
  }
  function set(sceneType, old, now, preview) {
    kind = sceneType
    before = old
    state = now
    const map = field.set(kind === 'world' ? now : null)
    world = map || (now.valley ? (valley ??= createWorld(largeWorldIndex)) : build(kind, now))
    if (map && !now.detail) {
      labels.replaceChildren()
      curtain.hidden = true
      active = false
      dirty = true
      return
    }
    const key = now.valley
      ? 'valley'
      : JSON.stringify([
          world.cells,
          world.weather,
          world.items.filter((i) => get(i.asset)?.kind === 'effect'),
          now.grid,
          now.waterView,
          now.waterClarity,
        ])
    if (key !== terrainKey) {
      dispose(ground)
      ground = buildTerrain(world, get, {
        quality: now.detailPreset || 'low',
        grid: now.grid ?? 0.32,
        waterView: now.waterView || 'above',
        waterClarity: now.waterClarity || 0.65,
      })
      scene.add(ground)
      if (now.valley) scenery.update(world.items, get, 'low', 0)
      else if (valley) {
        scenery.update([], get, 'low', 0)
        valley = null
      }
      terrainKey = key
    }
    let seen = new Set()
    for (let i of now.valley ? [] : world.items) {
      const def = get(i.asset)
      if (!def || def.kind === 'effect') continue
      const hash = JSON.stringify(i),
        cached = meshes.get(i.id)
      if (cached?.hash !== hash) {
        if (cached) dispose(cached.mesh)
        const obj = model(def, i, get)
        obj.scale.setScalar(i.scale)
        scene.add(obj)
        const shadow = new T.Mesh(
          new T.CircleGeometry(0.38 * (def.modelSpan || 1), 22),
          new T.MeshBasicMaterial({ color: 0x281e12, transparent: true, opacity: 0.18, depthWrite: false }),
        )
        shadow.position.y = 0.02
        shadow.rotation.x = -Math.PI / 2
        obj.add(shadow)
        meshes.set(i.id, { mesh: obj, hash, info: i })
      }
      seen.add(i.id)
    }
    for (const [id, row] of meshes)
      if (!seen.has(id)) {
        dispose(row.mesh)
        meshes.delete(id)
      }
    sun.color.set(now.warm ? '#ffab64' : '#ffe8c3')
    sun.position.set(now.sunX ?? 6, now.elevation ?? 10, 7)
    sun.intensity = now.work ? 1.75 : now.night ? 0.18 : (now.sun ?? 2)
    hemi.intensity = now.work ? 2.1 : now.night ? 0.35 : (now.ambient ?? 1.8)
    const underwater = kind === 'reef' && now.waterView === 'under'
    if (kind === 'reef') torch.position.set(0.35, -(now.depth || 3) + 0.7, 0.6)
    else torch.position.set(now.cursor ? 1 : 0, 0.87, now.cursor ? 0.3 : 0)
    torch.color.set(now.lightColour || '#ffbf60')
    torch.intensity =
      kind === 'reef'
        ? now.lit
          ? 7
          : 0
        : now.cursor
          ? 5
          : (kind === 'light' || kind === 'studio' || kind === 'gate') && now.lit !== false
            ? (now.brightness ?? 2)
            : 0
    torch.distance = now.reach || 4
    scene.background = underwater ? new T.Color('#206170') : null
    scene.fog = underwater
      ? new T.FogExp2(0x206170, 0.056 - (now.waterClarity || 0.65) * 0.04)
      : now.fog
        ? new T.FogExp2(0xc7ddd7, 0.037)
        : null
    curtain.hidden = !now.blackout
    active = JSON.stringify(before) !== JSON.stringify(state)
    fraction = 0
    dirty = true
    place(1)
    note()
    if (preview) {
      state = { ...now, ...preview }
      active = true
    }
    place(0)
  }
  function place(t) {
    for (const [id, { mesh, info: i }] of meshes) {
      const a = before[id + 'At'] || [i.x, i.z, i.y],
        b = state[id + 'At'] || [i.x, i.z, i.y]
      mesh.position.set(lerp(a[0], b[0], t), lerp(a[2] ?? i.y, b[2] ?? i.y, t), lerp(a[1], b[1], t))
      const k = state.dial || before.dial || 'hero',
        turn = state.groupTurn ? ['lamp', 'crate', 'clone', 'copy'].includes(id) : id === k
      mesh.rotation.y = ((i.rot + (turn ? lerp(before.turn || 0, state.turn || 0, t) : 0)) * Math.PI) / 180
    }
  }
  function project(pt) {
    if (kind === 'world' && !state.detail) return field.point(resolve(pt))
    const c = vec(resolve(pt, true)).project(camera)
    return [((c.x + 1) * width) / 2, ((1 - c.y) * height) / 2]
  }
  function draw(t, ms) {
    if (!world || !canvas.clientWidth || !canvas.clientHeight) return
    if (width !== canvas.clientWidth || height !== canvas.clientHeight) {
      width = canvas.clientWidth
      height = canvas.clientHeight
      renderer.setSize(width, height, false)
      dirty = true
    }
    if (kind === 'world' && !state.detail) {
      if (dirty) field.draw(state, width, height)
      dirty = false
      return
    }
    if (!dirty && (!active || t === fraction) && (!ground.userData.animated || state.still)) return
    dirty = false
    fraction = t
    place(t)
    const value = (field, fallback) => lerp(before[field] ?? fallback, state[field] ?? fallback, t)
    const close = kind === 'hero' || kind === 'studio'
    const angle = value('angleCam', close ? 0.35 : 0.37),
      pitch = value('pitch', close ? 0.3 : 0.7)
    const focus = new T.Vector3(value('panX', 0), value('panY', close ? 0.63 : 0.37), value('panZ', 0))
    const aspect = width / height
    // In the camera lessons, flight changes distance and zoom changes the lens.
    // Other lessons retain their orthographic framing for precise target rings.
    camera = state.perspective ? perspective : ortho
    let distance = state.valley ? 125 : kind === 'world' ? 48 : 18
    if (state.perspective) {
      camera.aspect = aspect
      camera.zoom = 1 / value('zoom', 1)
      distance = (Math.max(8.85 / aspect, 6.7) * value('range', 1)) / (2 * Math.tan(Math.PI / 10))
    } else {
      const span =
        (state.valley
          ? Math.max(110, 110 * aspect)
          : Math.max(close ? 3.45 : 8.85, (close ? 3.15 : 6.7) * aspect)) * value('zoom', 1)
      Object.assign(camera, {
        left: -span / 2,
        right: span / 2,
        top: span / aspect / 2,
        bottom: -span / aspect / 2,
      })
    }
    camera.position
      .copy(focus)
      .add(
        new T.Vector3(
          Math.sin(angle) * Math.cos(pitch),
          Math.sin(pitch),
          Math.cos(angle) * Math.cos(pitch),
        ).multiplyScalar(distance),
      )
    camera.lookAt(focus)
    camera.rotateZ(value('cameraRoll', 0))
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    if (state.valley) scenery.frame(camera, height, { quality: 'low' })
    if (state.focusFloor && state.localPick) {
      const [x, z, y = 0] = resolve(state.localPick)
      ground.userData.setFocus(
        { x, z, y, cellId: 'g' + x + '_' + z },
        cutRadius(state.cutArea),
        camera.position,
      )
    } else ground.userData.setFocus(null)
    for (const { node, point } of tags) {
      const [x, y] = project(point)
      node.style.left =
        Math.max(node.offsetWidth / 2 + 2, Math.min(width - node.offsetWidth / 2 - 2, x)) + 'px'
      node.style.top = Math.max(34, Math.min(height, y)) + 'px'
    }
    ground.userData.tick?.(state.still ? 0 : ms * 0.001)
    renderer.render(scene, camera)
  }
  function cutArea(value) {
    if (state.cutArea === value) return
    state = { ...state, cutArea: value }
    dirty = true
  }
  return { set, draw, project, cutArea }
}
