// These are ordinary editable maps. Their open passages, stair treads, shafts
// and room slabs exercise the same floor detection as a map built by hand.
export const layerDemos = [
  {
    name: 'The Foxglove Inn',
    mat: 'parquet',
    description: 'A wine cellar, taproom, guest rooms and attic under a tiled roof',
    compose: inn,
  },
  {
    name: 'Lanternfall',
    mat: 'arcane-inlay',
    description: 'Underground quays, a terraced market and a shrine beneath a skylight',
    compose: city,
  },
  {
    name: 'Needlepass',
    mat: 'slate',
    description: 'A mine with crossing tunnels, an upper gallery and a flooded dig',
    compose: mine,
  },
]

export function worldPieces(w, prefix) {
  const cell = (x, z, base, y, mat, extra = {}) =>
    w.cells.push({ id: prefix + '-c' + w.cells.length, x, z, base, y, mat, ...extra })
  const prop = (asset, x, z, y, rot = 0, scale = 1, extra = {}) =>
    w.items.push({ id: prefix + '-p' + w.items.length, asset, role: 'object', x, z, y, scale, rot, ...extra })
  const group = (y, rows) => {
    for (const [asset, x, z, rot, scale, extra] of rows) prop(asset, x, z, y, rot, scale, extra)
  }
  const actor = (role, name, asset, x, z, y, rot = 0, extra = {}) =>
    prop(asset, x, z, y, rot, 1, { id: prefix + '-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), role, name, ...extra })
  function finish() {
    const order = w.items.filter((i) => ['monster', 'npc', 'pc'].includes(i.role)).map((i) => i.id)
    w.encounter = {
      v: 0,
      order,
      seen: [],
      presets: [{ name: w.name, order: [...order], groups: [], scores: [] }],
    }
    return w
  }
  return { cell, prop, group, actor, finish }
}

function inn(w, r) {
  Object.assign(w, {
    demo: 'foxglove',
    sun: 0.96,
    ambient: 0.72,
    azimuth: 144,
    elevation: 51,
    sunColor: '#ffe7b9',
    fog: 0.022,
  })
  const { cell, prop, group, actor, finish } = worldPieces(w, 'fox')
  const { abs, min } = Math
  const stairX = (level) => (level % 2 === 0 ? 5 : -5)
  const flight = (x, z, level) => level >= -1 && level < 2 && x === stairX(level) && z >= -1 && z <= 2
  const tags = (cover, l) => ({
    cover,
    building: 'foxglove',
    storey: l + 1,
    group: 'fox-' + cover + '-' + (l + 1),
  })
  for (let z = -10; z <= 10; z++)
    for (let x = -11; x <= 11; x++) {
      if (abs(x) > 5 || abs(z) > 4) {
        const road = abs(z - 7) <= 1 || (abs(x) <= 1 && z > 4)
        const edge = abs(x) <= 6 && abs(z) <= 5
        cell(
          x,
          z,
          -3,
          0,
          road ? (r() < 0.8 ? 'rough-cobbles' : 'paving') : edge ? 'gravel' : r() < 0.45 ? 'clover' : 'grass',
        )
        continue
      }
      for (let l = -1; l <= 2; l++) {
        // The top landing opens into the stairwell. Its four steps rise from
        // quarter-grid thresholds, leaving the full storey overhead.
        if (flight(x, z, l - 1)) continue
        const y = l * 2
        const stair = flight(x, z, l)
        const mat = l === -1 ? 'stone' : 'wood'
        const top = stair
          ? 'planks'
          : l === -1
            ? 'rough-cobbles'
            : l === 0 && abs(x) <= 1
              ? 'checkers'
              : l === 2
                ? 'planks'
                : 'parquet'
        cell(x, z, l === -1 ? -3 : y - 0.5, y + (stair ? (2 - z) * 0.5 + 0.25 : 0), stair ? 'wood' : mat, {
          faces: { top, bottom: 'planks' },
          ...tags(stair ? 'stairs' : 'floor', l),
        })
      }
      // A continuous hip roof with a flat strip along the ridge.
      const roof = (dx, dz) => 0.43 * min(5.5 - abs(x + dx), 4.5 - abs(z + dz))
      cell(x, z, 5.5, 5.68, 'wood', {
        faces: { top: 'tiles', bottom: 'planks' },
        corners: [roof(-0.5, -0.5), roof(0.5, -0.5), roof(0.5, 0.5), roof(-0.5, 0.5)],
        ...tags('roof', 2),
      })
    }
  for (let l = 0; l <= 2; l++) {
    const y = l * 2
    const wall = (a, x, z, rot, extra = {}) => prop(a, x, z, y, rot, 1, { ...tags('wall', l), ...extra })
    for (const side of [-1, 1]) {
      for (let j = -5; j <= 5; j++) {
        if (!l && !j)
          wall('door', j, 4.5 * side, side > 0 ? 0 : 180, {
            name: side > 0 ? 'Taproom door' : 'Garden door',
            open: side > 0,
          })
        else
          wall(
            abs(j) % 2 === 0 && abs(j) < 5 ? 'window' : l ? 'timber-wall' : 'brick-wall',
            j,
            4.5 * side,
            side > 0 ? 0 : 180,
          )
      }
      for (let j = -4; j <= 4; j++)
        wall(abs(j) === 3 ? 'window' : l ? 'timber-wall' : 'brick-wall', 5.5 * side, j, 90 * side)
    }
    for (let z = -1; z <= 2; z++) wall('railing', stairX(l - 1) * 0.9, z, 90)
    if (l === 1) {
      // Four private rooms with doors facing the central gallery. The
      // eastern and western service corridors lead to the next flight.
      for (const side of [-1, 1]) {
        for (let z = -3; z <= 3; z++) {
          if (abs(z) === 3) wall('door', 0.5 * side, z, 90, { open: z < 0 && side === 1 })
          else wall('timber-wall', 0.5 * side, z, 90)
          wall('timber-wall', 3.5 * side, z, 90)
        }
        for (let k = 1; k <= 3; k++) {
          wall('timber-wall', k * side, 0.5, 0)
          wall('timber-wall', k * side, 3.5, 0)
          wall('timber-wall', k * side, -3.5, 0)
        }
      }
    }
  }
  group(-2, [
    ['lantern', -3, -3],
    ['lamp', 4, 3],
    ['shelf', -2, -4],
    ['shelf', -1, -4],
    ['rack', 1.5, -4],
    ['barrel', 5, -4],
    ['barrel', 5, -3],
    ['barrel', 4, -4],
    ['crate', -4, 4],
    ['basket', -4, 3],
    ['barred-door', 3.5, 1, 90, 1, { name: 'Cellar grate', open: false }],
    ['chest', 5, 2, 270],
    ['iron-gate', 3.5, 0, 90],
    ['iron-gate', 3.5, 2, 90],
    ['iron-gate', 3.5, 3, 90],
    ['iron-gate', 3.5, 4, 90],
    ['iron-gate', 4, -0.5],
    ['iron-gate', 5, -0.5],
  ])
  for (let z = -1; z <= 3; z += 2) for (let x = -3; x <= 1; x += 2) prop('cask', x, z, -2, 0, 0.9)
  group(0, [
    ['hearth', -3, -4, 0, 0.9],
    ['piano', 2.5, -4],
    ['bread-counter', -2.5, -1],
    ['cask', -4, -3, 90],
    ['stool', -3, 0],
    ['stool', -2, 0],
    ['banquet-table', 2.5, 1, 0, 0.92],
    ['chair', 2, 0],
    ['chair', 3, 0],
    ['chair', 2, 2, 180],
    ['chair', 3, 2, 180],
    ['table', -2.5, 3],
    ['chair', -4, 3, 90],
    ['chair', -1, 3, 270],
    ['lantern', -4, 1],
    ['candle', 1.2, -3.8],
    ['rug', 1.5, -2, 0, 0.95],
    ['planter', 4, 4, 0, 0.8],
    ['sign', -1, 5, 12],
    ['streetlight', -2, 5],
    ['streetlight', 2, 5],
    ['cart', -7, 5, 15],
    ['bench', 7, 5],
    ['well', 8, 2],
    ['trough', -7, 1, 90],
    ['hay', -7, -1],
    ['garden-fountain', -0.5, -7.5],
    ['rose-arch', -0.5, -5.5, 0, 0.9],
  ])
  for (const side of [-1, 1]) {
    for (let z = -9; z <= 3; z += 3) {
      prop(z === -3 ? 'blossom-tree' : 'oak', side * (8.8 + r()), z, 0, r() * 360, 0.67 + r() * 0.3)
      prop('bush', side * 10, z + 1, 0, r() * 360, 0.86)
      prop('flower', side * 8.4, z + 0.8, 0, r() * 180, 1.2)
    }
    for (let x = 3; x <= 8; x++) prop('fence', x * side, 8.6, 0)
    prop('bed', 3 * side, -2.5, 2, 0, 0.87)
    prop('bed', 3 * side, 2.5, 2, 180, 0.87)
    prop('chest', side * 2, -1, 2, 180, 0.8)
    prop('dresser', side * 2, 1, 2, 0, 0.85)
    prop('candle', side * 1, -1, 2)
    prop('planter', side * 4, -4, 2, 0, 0.72)
  }
  group(4, [
    ['bookshelf', -3, -4, 0, 0.88],
    ['bookshelf', -2, -4, 0, 0.88],
    ['alchemy-desk', 0.5, -3, 180, 0.86],
    ['stool', 1, -2],
    ['telescope', 4, -4, 135, 0.9],
    ['cot', 5, 1.5, 0, 0.9],
    ['chest', 5, 3],
    ['sack', 2, 4],
    ['herb-rack', -2, 4, 180, 0.85],
    ['bottle', 3, -4],
    ['lantern', -2, 1],
    ['rug', 0.5, 1],
    ['cauldron', -3, 3, 0, 0.95],
    ['potion-stand', -4, 4, 0, 0.82],
  ])
  actor('pc', 'Bryn', 'knight', 0, 6, 0, 180)
  actor('pc', 'Ash', 'ranger', 1, 6, 0, 170, { sight: 'low' })
  actor('npc', 'Fenn', 'bard', -3, -2, 0, 20, { pose: 'wave' })
  actor('monster', 'Mouse', 'mouse', 0, 1, -2, 222)
  actor('npc', 'Iris', 'mage', 2, -2, 2, -35)
  actor('monster', 'Mallow', 'cat', 0, 2, 4, 30)
  return finish()
}

// A port under a natural stone arch. Beyond the two broad staircases is
// a raised temple. Market stalls are open to the rain through a skylight.
function city(w, r) {
  Object.assign(w, {
    demo: 'lanternfall',
    sun: 0.65,
    ambient: 0.64,
    azimuth: 205,
    elevation: 75,
    sunColor: '#f4edda',
    fog: 0.014,
  })
  const { cell, prop, group, actor, finish } = worldPieces(w, 'lantern')
  const { abs } = Math
  for (let z = -15; z <= 15; z++)
    for (let x = -15; x <= 15; x++) {
      const a = abs(x),
        b = abs(z)
      const interior = a <= 13 && z >= -13 && z <= 13 && a + b <= 24
      const mouth = z > 13 && a <= 3
      const well = (x / 8) ** 2 + ((z + 1) / 10) ** 2 < 1
      if (interior || mouth) {
        const stair = a <= 1 && ((z >= 3 && z <= 8) || (z >= -8 && z <= -3))
        const quay = z > 10 && ![5, 6].includes(a)
        const y = quay
          ? -7.25
          : stair
            ? z >= 3
              ? -6 + (8.5 - z) * 0.5
              : -3 + (-2.5 - z) * 0.5
            : z >= 6
              ? -6
              : z >= -5
                ? -3
                : 0
        const mat = quay
          ? 'rippled-sand'
          : stair
            ? 'marble'
            : z > 10
              ? 'planks'
              : y === -6
                ? 'rough-cobbles'
                : y === -3
                  ? a <= 1
                    ? 'mosaic'
                    : 'paving'
                  : a <= 2 || b === 12
                    ? 'carved-marble'
                    : 'slate'
        cell(x, z, -9, y, mat, quay ? { liquid: 'moon-pool', level: -6, speed: 0.09, flow: 30 } : {})
      }
      if (well || mouth) continue
      const wall = interior ? 2.8 : -9
      const path = x === 0 || z === 0
      const rim = (x / 8) ** 2 + ((z + 1) / 10) ** 2 < 1.5
      cell(x, z, wall, 5, 'basalt', {
        faces: {
          top: path ? 'paving' : rim ? 'carved-marble' : r() < 0.65 ? 'moss' : 'grass',
          bottom: 'granite',
        },
      })
      if ((a > 12 || b > 13) && !path && r() < 0.2)
        prop(r() < 0.24 ? 'pine' : r() < 0.64 ? 'rock' : 'fern', x, z, 5, r() * 360, 0.48 + r() * 0.46)
      if (rim && !path && r() < 0.12) prop('flower', x, z, 5, r() * 180, 1.35)
    }
  // Ruined observatory posts on the lip of the cave frame its skylight.
  for (const side of [-1, 1]) {
    for (const z of [-3, 3]) {
      prop('pillar', side * 9, z, 5, 0, 1.2)
      prop('sun-disc', side * 9, z, 7.07, 0, 0.72, { anchorMode: 'fixed' })
      prop('bush', side * 10, z, 5, 0, 0.9)
    }
    for (const z of [-12, 10]) {
      prop('obelisk', side * 2, z, 5, 0, 1.3)
      prop('fireflies', side * 2, z, 5)
      for (let k = 3; k <= 5; k++) prop('ruin-wall', k * side, z, 5, 0, 1)
    }
    for (const z of [-5, 5]) prop('blossom-tree', side * 11, z, 5, 0, 0.95)
    prop('torch', side * 4, 14, 5)
  }
  group(-6, [
    ['streetlight', -3, 9],
    ['streetlight', 3, 9],
    ['anchor', 7, 9],
    ['cask', -9, 8],
    ['barrel', -8, 8],
    ['fish-rack', -8, 10, 180],
    ['crate', -7, 9],
    ['crate', -10, 8],
    ['wheel', 11, 9],
    ['cargo-crane', 9, 10, 160, 0.85],
    ['mooring-post', 6, 12],
    ['mooring-post', -6, 12],
    ['sign', -2, 9],
    ['mushroom', -12, 9, 0, 1.25],
    ['torch', 11, 7],
    ['torch', -11, 7],
  ])
  for (const x of [-3.5, 3.5]) prop('boat', x, 12, -6, 0, 0.81, { anchorMode: 'surface' })
  for (const x of [-10, -8, -1, 1, 8, 10]) prop('lotus', x, 12, -6, r() * 180, 0.9, { anchorMode: 'surface' })
  // Shops sit either side of the avenue. A gate closes over the east vault.
  for (const side of [-1, 1]) {
    for (const z of [-3, 0, 3]) {
      prop('stall', side * 5, z, -3, -90 * side, 0.84, {
        color: z === 0 ? '#4f8278' : z < 0 ? '#a94541' : '#ca8a35',
      })
      prop('basket', side * 6, z, -3)
      prop('lamp', side * 4, z + 1, -3, 0, 0.75)
    }
    for (const x of [3, 9]) {
      prop('banner', side * x, -6, 0, 0, 1.13, { color: '#277985' })
      prop('brazier-stand', side * x, -9, 0)
      prop('pillar', side * x, -11, 0, 0, 1.56)
      prop('pillar', side * x, -8, 0, 0, 1.56)
    }
    for (let x = 2; x <= 12; x++) {
      prop('railing', x * side, 5.5, -3)
      prop('battlement', x * side, -5.5, 0)
    }
    for (const z of [-4, -1, 2, 5]) prop('glow-cap', side * 12, z, -3, 0, 1.35)
    for (let z = -3; z <= 3; z++)
      prop(
        z === 0 ? 'iron-gate' : 'stone-wall',
        side * 9.5,
        z,
        -3,
        90,
        1,
        z === 0 ? { open: side < 0, name: side < 0 ? 'Smithy gate' : 'Treasury gate' } : {},
      )
    for (const z of [-3.5, 3.5]) for (let x = 10; x <= 13; x++) prop('stone-wall', side * x, z, -3)
    for (let j = 0; j < 6; j++)
      prop('crystal', side * (6 + (j % 2)), -10 - Math.floor(j / 2), 0, r() * 360, 0.33 + r() * 0.62, {
        color: '#5fbbd2',
      })
    prop('obelisk', side * 2, -12, 0, 0, 0.95)
    prop('lantern', side * 1.2, -10, 0)
  }
  group(-3, [
    ['garden-fountain', 2.5, 0.5, 0, 0.7],
    ['cart', -7.5, 1, 90],
    ['cheese-wheel', 7, -3],
    ['barrel', 7, -2],
    ['anvil', -11, -1],
    ['forge', -12, -3],
    ['smith-bellows', -11, -3],
    ['ore', -12, 2],
    ['rack', -11.5, 3, 180],
    ['vault', 12, -2, 250],
    ['chest', 12, 1, 270],
    ['brass-idol', 11, 2],
    ['soul-crystal', 10, -1],
  ])
  group(0, [
    ['rune-altar', 0, -12],
    ['shrine-gate', -0.5, -9],
    ['monument', 0, -13, 0, 0.8],
    ['altar', -11, -10],
    ['prayer-stones', 11, -9],
    ['throne', 11, -11],
    ['incense', -10, -10],
    ['ward-circle', 0, -11],
  ])
  prop('flying-lantern', -2, -1, -1, 0, 0.9, { anchorMode: 'fixed' })
  actor('pc', 'Ash', 'ranger', -1, 9, -6, 180, { sight: 'low' })
  actor('pc', 'Bryn', 'knight', 0, 10, -6, 180)
  actor('npc', 'Tide', 'pirate', 5, 11, -6, 217)
  actor('npc', 'Opal', 'dwarf', -4, 0, -3, 95)
  actor('monster', 'Beacon', 'guardian', 0, -11, 0)
  actor('monster', 'Mint', 'ghost', 11, 0, -3, 240)
  return finish()
}

// Underground routes cross without meeting. Both side ramps reach the
// lower pool. Opposite ramps connect the upper tunnel to the junction.
function mine(w, r) {
  Object.assign(w, { demo: 'needlepass', sun: 0.85, ambient: 0.62, azimuth: 165, elevation: 48, fog: 0.018 })
  const { cell, prop, group, actor, finish } = worldPieces(w, 'needle')
  const { abs, max, min, sin, hypot } = Math
  for (let z = -16; z <= 16; z++)
    for (let x = -16; x <= 16; x++) {
      const a = abs(x),
        b = abs(z)
      const rooms = []
      // Open ramp entrances at x ±9 face the main east–west gallery.
      if ((a === 9 || a === 10) && z >= 1 && z <= 8)
        rooms.push({ y: -z * 0.5, hi: -z * 0.5 + 3, mat: 'shale', corners: [0.5, 0.5, 0, 0] })
      if (z >= 9 && z <= 11 && a <= 11) {
        const wet = z > 9 && a <= 5
        rooms.push({ y: wet ? -5.25 : -4, hi: -0.65, mat: wet ? 'sand' : 'slate', wet })
      }
      const southBranch = z === 9 && x >= 1 && x <= 6
      const westRamp = (x === -5 || x === -6) && z >= -8 && z <= -1
      const eastRamp = (x === 5 || x === 6) && z >= 1 && z <= 8
      const junction =
        (a <= 1 || b <= 1 || hypot(x, z) < 3.6 || southBranch) &&
        !(westRamp || eastRamp || ((a === 9 || a === 10) && z === 1))
      if (junction) rooms.push({ y: 0, hi: 2.85, mat: abs(z) <= 1 ? 'rough-cobbles' : 'gravel' })
      if (westRamp || eastRamp) {
        const y = westRamp ? (-z - 1) * 0.5 : (8 - z) * 0.5
        rooms.push({ y, hi: y + 2.85, mat: 'slate', corners: [0.5, 0.5, 0, 0] })
      }
      const highCourt = z <= -9 && z >= -11 && x >= -7 && x <= 7
      const highSpur = (x === 5 || x === 6) && z >= -8 && z <= 0
      if (highCourt || highSpur) rooms.push({ y: 4, hi: 7.2, mat: highCourt ? 'ore-veins' : 'granite' })
      let base = -8
      for (const room of rooms) {
        cell(x, z, base, room.y, room.mat, {
          ...(room.corners ? { corners: room.corners } : {}),
          ...(room.wet ? { liquid: 'glacial-river', flow: 90, speed: 0.1, level: -4 } : {}),
        })
        base = room.hi
      }
      // Rock overburden follows the ridgeline, with four exposed portals.
      const edge = max(a, b)
      if (junction && edge >= 14) continue
      const rise = max(0, (15 - edge) * 1.08 + sin(z * 0.62 + x * 0.2) * 0.78 + r() * 0.78)
      const top = max(base + 1, 0, Math.round(rise * 2) * 0.5)
      const mat =
        top >= 10 ? 'snow' : top >= 7 ? 'granite' : top >= 3 ? 'shale' : r() < 0.6 ? 'pine-floor' : 'moss'
      cell(x, z, base, top, mat)
      if (edge >= 9 && r() < 0.18)
        prop(top < 4 ? 'pine' : top < 7 ? 'rock' : 'crystal', x, z, top, r() * 360, 0.53 + r() * 0.44)
    }
  group(0, [
    ['mine-arch', 0, 13.5],
    ['mine-arch', 0, -13.5],
    ['mine-arch', 13.5, 0, 90],
    ['mine-arch', -13.5, 0, 90],
    ['lantern', -1, 12],
    ['lamp', 1, 12],
    ['barrel', -1, 11],
    ['crate', 1, 10],
    ['sign', -2, 2],
    ['well', 2, -2, 0, 0.72],
    ['ore-cart', -12, -1],
    ['crate', 12, 1],
    ['torch', -2, -2],
    ['torch', 2, 2],
    ['torch', -1, -8],
    ['torch', 1, -12],
    ['minecart', 4, 0, 90],
    ['ore', -3, 1],
    ['ore', -2, -1],
    ['crystal', -1, -5, 0, 0.92],
    ['crystal', -1, -6, 0, 1.3],
    ['geode', 1, 5, 0, 0.86],
    ['rack', -7.5, -1],
    ['barrel', 9, -1],
    ['lantern', 5, -1],
    ['ore', 1, 7],
    ['mushroom', 1, 8],
  ])
  group(-4, [
    ['glow-cap', -10, 11],
    ['crystal', -7, 11, 0, 1.25],
    ['crate', 9, 11],
    ['water-pump', 7, 11],
    ['lantern', 6, 9],
    ['soul-crystal', -6, 9],
    ['ore', -8, 10],
  ])
  prop('bubbles', -1, 11, -5, 0, 0.95)
  prop('bubbles', 3, 10, -5, 0, 0.65)
  for (let x = -4; x <= 4; x += 2) prop('crystal', x, 11, -5.25, r() * 180, 0.7, { anchorMode: 'bed' })
  group(4, [
    ['minecart', -2, -10, 90],
    ['ore', -6, -11],
    ['ore', -5, -10],
    ['geode', -4, -11],
    ['ore-cart', 6, -10],
    ['chest', 7, -10],
    ['crystal', 1, -11],
    ['brazier', 4, -9],
    ['lantern', -3, -9],
    ['torch', 6, -4],
    ['boulder', 1.5, -10.5, 0, 0.66],
  ])
  for (let x = -13; x <= 13; x++) prop('mine-rail', x, 0, 0, 90)
  for (let x = -5; x <= 5; x++) prop('mine-rail', x, -10, 4, 90)
  actor('pc', 'Bryn', 'knight', 0, 15, 0, 180)
  actor('pc', 'Ash', 'ranger', -1, 15, 0, 180, { sight: 'dark' })
  actor('npc', 'Orrin', 'village-guard', 1, 0, 0, 7)
  actor('monster', 'Echo', 'bat', 0, -10, 5, 30, { pose: 'fly', anchorMode: 'fixed' })
  actor('monster', 'Pearl', 'otter', 1, 10, -4, 65, { pose: 'swim', anchorMode: 'surface' })
  actor('monster', 'Flint', 'cave-crawler', -10, 10, -4, 108)
  return finish()
}
