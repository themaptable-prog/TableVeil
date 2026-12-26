// Editable architecture: the ground, stair treads, upper floors and roofs
// are ordinary terrain. Each exterior has a walk-through entrance.
import { worldPieces } from './layer-demos.js'

const edgeDistance = (x, z, b) => Math.max(0, Math.abs(x - b.x) - b.rx, Math.abs(z - b.z) - b.rz)
const key = (x, z) => x + ',' + z

function settlement(w, prefix) {
  const { cell, prop, actor } = worldPieces(w, prefix)
  const land = new Map()
  function ground(x, z, y, mat, extra) {
    cell(x, z, -7, y, mat, extra)
    land.set(key(x, z), w.cells.at(-1))
  }
  const at = (x, z) => land.get(key(Math.round(x), Math.round(z)))
  function building(b) {
    const { x, z, rx, rz, name } = b
    const y = at(x, z).y
    const levels = b.levels || 1
    const tags = (cover, storey) => ({
      building: name,
      cover,
      storey,
      group: name + '/' + cover + '/' + storey,
    })
    // Consecutive flights switch sides. A landing at either end joins
    // the walking surface and the previous flight has an open stairwell.
    const flight = (l, dx, dz) => l >= 0 && l < levels - 1 && dx === (l % 2 ? -rx : rx) && dz >= -2 && dz <= 1
    for (let dz = -rz; dz <= rz; dz++)
      for (let dx = -rx; dx <= rx; dx++) {
        const tile = at(x + dx, z + dz)
        tile.y = y
        tile.mat = b.floor || 'planks'
        Object.assign(tile, tags('floor', 0))
        for (let l = 0; l < levels; l++) {
          if (flight(l - 1, dx, dz)) continue
          const h = y + 2 * l,
            tread = flight(l, dx, dz)
          if (l || tread) {
            const top = tread ? h + (2 - dz) * 0.5 : h
            if (!l) {
              tile.y = top
              tile.corners = [0, 0, -0.5, -0.5]
            } else
              cell(x + dx, z + dz, h - 0.43, top, 'wood', {
                ...tags('floor', l),
                faces: { top: 'planks' },
                ...(tread ? { corners: [0, 0, -0.5, -0.5] } : {}),
              })
          }
        }
        const eave = y + 2 * (levels - 1) + 1.56
        const hip = (a, c) =>
          Math.min(rx + 0.5 - Math.abs(dx + a), rz + 0.5 - Math.abs(dz + c)) * (b.flat ? 0 : 0.33)
        cell(x + dx, z + dz, eave, eave + 0.16, 'wood', {
          ...tags('roof', levels),
          faces: { top: b.roof || 'tiles', bottom: 'planks' },
          corners: [hip(-0.5, -0.5), hip(0.5, -0.5), hip(0.5, 0.5), hip(-0.5, 0.5)],
        })
      }
    if (b.flat) {
      const cap = y + 2 * (levels - 1) + 1.72
      const trim = { ...tags('roof', levels), anchorMode: 'fixed' }
      for (const side of [-1, 1]) {
        for (let dx = -rx; dx <= rx; dx++) prop('battlement', x + dx, z + side * rz, cap, 0, 0.8, trim)
        for (let dz = -rz + 1; dz < rz; dz++) prop('battlement', x + side * rx, z + dz, cap, 90, 0.8, trim)
      }
    }
    for (let l = 0; l < levels; l++) {
      const h = y + 2 * l
      for (const side of [-1, 1]) {
        for (let dx = -rx; dx <= rx; dx++) {
          if (!l && side === (b.entrySide ?? 1) && Math.abs(dx - (b.entryX || 0)) < (b.wide ? 2 : 1)) continue
          const a = Math.abs(dx) % 3 === 1 ? b.glass || 'window' : b.wall || 'brick-wall'
          prop(a, x + dx, z + side * (rz + 0.5), h, side === 1 ? 0 : 180, 1, tags('wall', l))
        }
        for (let dz = -rz; dz <= rz; dz++)
          prop(
            dz % 3 === 0 ? 'window' : b.wall || 'brick-wall',
            x + side * (rx + 0.5),
            z + dz,
            h,
            side * 90,
            1,
            tags('wall', l),
          )
      }
    }
    // Cut a shallow doorstep into an uphill street so the main entrance
    // meets its level floor even when the rest of the block is terraced.
    const entryX = x + (b.entryX || 0),
      side = b.entrySide ?? 1
    for (let dx = -2; dx <= 2; dx++) {
      const approach = at(entryX + dx, z + side * (rz + 1))
      const grade = Math.max(0, Math.abs(dx) - (b.wide ? 1 : 0)) * 0.5
      approach.y = Math.max(y - grade, Math.min(y + grade, approach.y))
      approach.mat = 'paving'
    }
    prop('sign', entryX - 1, z + side * (rz + 0.68), y, side > 0 ? 0 : 180, 0.63, { name })
    for (const [asset, dx, dz, scale = 0.8, l = 0, rot = 0] of b.furnish || [])
      prop(asset, x + dx, z + dz, y + l * 2, rot, scale)
  }
  function fence(asset, x1, z1, x2, z2, gaps, name, crenels = false) {
    const alongX = z1 === z2
    for (let n = alongX ? x1 : z1; n <= (alongX ? x2 : z2); n++) {
      if (gaps(n)) continue
      const x = alongX ? n : x1,
        z = alongX ? z1 : n,
        y = at(x, z).y
      prop(asset, x, z, y, alongX ? 0 : 90, 1, { name })
      if (crenels) prop('battlement', x, z, y + 1.45, alongX ? 0 : 90, 1, { name, anchorMode: 'fixed' })
    }
  }
  return { ground, at, building, fence, prop, actor }
}

export function aldermere(w, r) {
  const { ground, at, building, prop, actor } = settlement(w, 'mere')
  Object.assign(w, { sunColor: '#ffe1b9', azimuth: 122, elevation: 37, fog: 0.025 })
  const sites = [
    {
      name: 'Temple of the Three Springs',
      x: -6,
      z: -12,
      rx: 6,
      rz: 4,
      h: 4,
      wide: true,
      glass: 'stained-glass',
      floor: 'mosaic',
      roof: 'carved-marble',
      wall: 'stone-wall',
      furnish: [
        ['rune-altar', 0, -3, 1.3],
        ['organ', -4, -3],
        ['brazier-stand', 4, -3],
        ...[-3, 3].flatMap((x) => [-1, 1].map((z) => ['bench', x, z, 1])),
        ...[-5, 5].flatMap((x) => [-2, 0, 2].map((z) => ['pillar', x, z, 1])),
      ],
    },
    {
      name: 'Reed & Copper Inn',
      x: -8,
      z: 3,
      rx: 4,
      rz: 3,
      h: 2,
      levels: 2,
      roof: 'slate',
      wall: 'timber-wall',
      furnish: [
        ['hearth', -2, -2],
        ['table', 1, -1],
        ['stool', 2, 0],
        ['bed', -2, -2, 1, 1],
        ['chest', 0, -2, 0.8, 1],
      ],
    },
    {
      name: 'The Weigh House',
      x: 2,
      z: 12,
      rx: 4,
      rz: 3,
      h: 1,
      wide: true,
      wall: 'brick-wall',
      roof: 'tiles',
      furnish: [
        ['bread-counter', -2, -1],
        ['crate', 2, -2],
        ['basket', 2, 1],
        ['desk', -2, 2],
      ],
    },
    {
      name: 'Charter Hall',
      x: 5,
      z: -3,
      rx: 3,
      rz: 3,
      h: 2,
      wall: 'stone-wall',
      floor: 'checkers',
      roof: 'slate',
      furnish: [
        ['banquet-table', 0, -1],
        ['chair', -2, 0],
        ['bookshelf', 2, -2],
      ],
    },
    {
      name: 'Lakeside Boatworks',
      x: -16,
      z: 12,
      rx: 3,
      rz: 3,
      h: 0,
      wide: true,
      wall: 'timber-wall',
      roof: 'straw',
      furnish: [
        ['boat', 0, -1, 0.85],
        ['rack', -2, -2],
        ['cask', 2, 1],
      ],
    },
    {
      name: 'Foresters’ Lodge',
      x: 15,
      z: -10,
      rx: 3,
      rz: 3,
      h: 3,
      wall: 'timber-wall',
      roof: 'wood',
      furnish: [
        ['cot', -2, -2],
        ['hearth', 1, -2],
        ['bench', -2, 1],
      ],
    },
  ]
  for (let z = -23; z <= 23; z++)
    for (let x = -27; x <= 25; x++) {
      const lake = ((x + 19) / 6.8) ** 2 + ((z - 1) / 7.7) ** 2
      const plot = sites.find((b) => edgeDistance(x, z, b) === 0)
      const hill = Math.max(
        0,
        ...sites.map((b) => b.h - 0.5 * edgeDistance(x, z, b)),
        4 - 0.5 * Math.hypot(x - 20, z + 18),
        3 - 0.5 * Math.hypot(x + 23, z + 19),
      )
      const h = plot ? plot.h : Math.round(hill * 2) / 2
      const wet = lake < 1 && !plot
      const road =
        Math.abs(x + 1) <= 1 ||
        Math.abs(z - 7) <= 1 ||
        sites.some((b) => x === b.x && z > b.z + b.rz && z <= b.z + b.rz + 5)
      ground(
        x,
        z,
        wet ? -1.5 - Math.floor((1 - lake) * 2) * 0.5 : h,
        wet
          ? 'rippled-sand'
          : road
            ? 'rough-cobbles'
            : lake < 1.24
              ? 'sand'
              : r() < 0.19
                ? 'clover'
                : 'meadow',
        wet ? { liquid: 'reef-water', level: -0.35 } : undefined,
      )
      if (
        !wet &&
        !road &&
        !sites.some((b) => edgeDistance(x, z, b) < 2) &&
        ((x > 11 && (z > 0 || z < -14)) || z < -19) &&
        r() < 0.44
      )
        prop(r() < 0.55 ? 'pine' : 'oak', x, z, h, r() * 360, 0.7 + r() * 0.42)
    }
  sites.forEach(building)
  const temple = sites[0]
  prop('sun-disc', temple.x, temple.z, temple.h + 1.72 + temple.rz * 0.33, 0, 1.1, {
    building: temple.name,
    cover: 'roof',
    storey: 1,
    group: temple.name + '/roof/1',
    anchorMode: 'fixed',
  })
  for (const dx of [-3, 3]) prop('pillar', temple.x + dx, -7, at(temple.x + dx, -7).y)
  for (let z = 9; z <= 11; z++)
    for (let x = -22; x <= -20; x++) {
      const shore = at(x, z)
      if (shore.liquid) prop('mooring-post', x, z, shore.level, 0, 0.76)
    }
  prop('well', -1, 7, at(-1, 7).y)
  for (const [role, name, asset, x, z] of [
    ['pc', 'Pip', 'ranger', 0, 8],
    ['pc', 'Una', 'knight', 1, 8],
    ['npc', 'Cantor Sal', 'bard', -5, -13],
    ['npc', 'Ferrier Jo', 'scout', -15, 13],
    ['npc', 'Mara Reed', 'monk', -10, 3],
    ['npc', 'Town clerk', 'mage', 5, -3],
  ])
    actor(role, name, asset, x, z, at(x, z).y)
  return w
}

const trades = [
  ['Bakery', 'bread-counter', 'basket'],
  ['Chandler', 'candle', 'crate'],
  ['Apothecary', 'herb-rack', 'bottle'],
  ['Bindery', 'bookshelf', 'desk'],
  ['Chophouse', 'hearth', 'table'],
  ['Cooper', 'cask', 'barrel'],
  ['Smithy', 'anvil', 'smith-bellows'],
  ['Tailor', 'tapestry', 'stool'],
  ['Joiner', 'rack', 'bench'],
  ['Lodgings', 'bed', 'chest'],
  ['Glassworks', 'crystal-press', 'crate'],
  ['Pantry', 'basket', 'sack'],
]
const wards = ['Willow', 'Copper', 'Lark', 'Reed', 'Ivory', 'Aster', 'Bell', 'Amber', 'Sable', 'Pearl']

export function vesper(w, r) {
  const { ground, at, building, fence, prop, actor } = settlement(w, 'ves')
  Object.assign(w, { sunColor: '#ffe8cb', azimuth: 145, elevation: 47, fog: 0.018 })
  const riverX = (z) => 48 + Math.round(1.4 * Math.sin(z / 7))
  const height = (x, z) =>
    Math.max(
      0,
      ...[-24, -8, 14].map((edge, i) => (3 - i) * 1 - Math.max(0, z - edge) * 0.5),
      5 - 0.5 * Math.max(0, Math.abs(x - 32) - 7, Math.abs(z + 28) - 3),
    )
  for (let z = -45; z <= 45; z++)
    for (let x = -45; x <= 54; x++) {
      const water = Math.abs(x - riverX(z)) <= 2,
        y = height(x, z)
      const lane = Math.abs(x) <= 1 || Math.abs(z) <= 1 || x % 8 === 0 || z % 8 === 0
      ground(
        x,
        z,
        water ? -2.5 : y,
        water
          ? 'rippled-sand'
          : Math.abs(x) <= 41 && Math.abs(z) <= 41
            ? lane
              ? 'rough-cobbles'
              : 'paving'
            : r() < 0.16
              ? 'clover'
              : 'grass',
        water ? { liquid: 'clear-stream', level: -0.75, flow: 0, speed: 0.2 } : undefined,
      )
      if (water && Math.abs(z) <= 1) {
        const deck = height(x, 0)
        w.cells.push({
          id: 'ves-bridge-' + x + '-' + z,
          x,
          z,
          base: deck - 0.3,
          y: deck,
          mat: 'planks',
          cover: 'bridge',
        })
        if (z && x % 2 === 0) prop('mooring-post', x, z, deck, 0, 0.72)
      }
    }
  for (let row = 0; row < 10; row++)
    for (let col = 0; col < 10; col++) {
      // Three pairs of lots hold the larger civic buildings and one is a public square.
      if ((row === 1 && [2, 9].includes(col)) || (row === 7 && col === 3) || (row === 5 && col === 5))
        continue
      let x = -36 + 8 * col,
        z = -36 + 8 * row,
        b
      if (row === 1 && col === 1) {
        b = {
          name: 'Palace of the River Seals',
          x: x + 4,
          z,
          rx: 6,
          rz: 3,
          wide: true,
          levels: 2,
          wall: 'stone-wall',
          roof: 'carved-marble',
          floor: 'mosaic',
          furnish: [
            ['throne', 0, -2, 1.15],
            ['tapestry', 2, -2],
            ['pillar', -3, 0],
            ['pillar', 3, 0],
            ['banquet-table', 0, 0, 1, 1],
          ],
        }
      } else if (row === 7 && col === 2) {
        b = {
          name: 'Southgate Barracks',
          x: x + 4,
          z,
          rx: 6,
          rz: 3,
          wide: true,
          wall: 'brick-wall',
          roof: 'slate',
          floor: 'rough-cobbles',
          furnish: [...[-4, -2, 2, 4].map((a) => ['cot', a, -2]), ['rack', -4, 1], ['chest', 4, 1]],
        }
      } else if (row === 3 && col === 7) {
        b = {
          name: 'Meridian Wizard’s Tower',
          x,
          z,
          rx: 2,
          rz: 3,
          levels: 4,
          wall: 'stone-wall',
          roof: 'arcane-inlay',
          floor: 'runes',
          furnish: [
            ['alchemy-desk', 0, -2],
            ['bookshelf', 0, -2, 1, 1],
            ['crystal', 0, 0, 0.8, 2],
            ['telescope', 0, -2, 1, 3],
          ],
        }
      } else if (row === 1 && col === 8) {
        b = {
          name: 'High Lantern Keep',
          x: x + 4,
          z,
          rx: 3,
          rz: 2,
          levels: 1,
          wall: 'stone-wall',
          roof: 'slate',
          floor: 'marble',
          flat: true,
          furnish: [
            ['desk', -2, -1],
            ['banner', 2, -1],
            ['chest', -2, 1],
          ],
        }
      } else {
        const t = trades[(col * 5 + row * 7) % trades.length]
        const h = (col + row) % 3
        b = {
          name: wards[row] + ' ' + t[0] + ' · ' + (col + 1),
          x,
          z,
          rx: h === 0 ? 1 : 2,
          rz: h === 1 ? 1 : 2,
          wall: h === 0 ? 'brick-wall' : h === 1 ? 'stone-wall' : 'timber-wall',
          roof: ['tiles', 'slate', 'straw'][(row + col * 2) % 3],
          floor: h === 1 ? 'paving' : 'parquet',
          furnish: [
            [t[1], -1, -1, 0.65],
            [t[2], 1, 0, 0.57],
          ],
        }
      }
      building(b)
      if (b.name === 'High Lantern Keep') {
        for (const s of [-1, 1]) {
          fence(
            'stone-wall',
            b.x - 7,
            z + s * 4,
            b.x + 7,
            z + s * 4,
            (n) => s === 1 && Math.abs(n - b.x) <= 1,
            'Keep curtain',
          )
          fence('stone-wall', b.x + s * 7, z - 3, b.x + s * 7, z + 3, () => false, 'Keep curtain')
        }
      }
      const px = b.x + 1,
        pz = z + b.rz + 1
      const trade = trades[(col * 5 + row * 7) % trades.length][0]
      actor(
        'npc',
        wards[row] + ' ' + ['Ari', 'Bryn', 'Cato', 'Dara', 'Elin', 'Fen', 'Gio', 'Hana', 'Ivo', 'Joss'][col],
        ['bard', 'scout', 'monk', 'mage', 'knight'][(col + row) % 5],
        px,
        pz,
        at(px, pz).y,
        r() * 360,
        { note: b.name.includes(' · ') ? trade + ' resident' : 'Attendant at ' + b.name },
      )
    }
  for (const s of [-1, 1]) {
    fence('stone-wall', -38, s * 41, 38, s * 41, (n) => Math.abs(n) <= 1, 'City wall', true)
    fence('stone-wall', s * 41, -38, s * 41, 38, (n) => Math.abs(n) <= 1, 'City wall', true)
    for (const t of [-1, 1]) {
      building({
        name: (s < 0 ? 'West' : 'East') + ' ' + (t < 0 ? 'North' : 'South') + ' Watchtower',
        entryX: -s,
        entrySide: -t,
        x: s * 41,
        z: t * 41,
        rx: 2,
        rz: 3,
        levels: 2,
        wall: 'stone-wall',
        floor: 'slate',
        roof: 'slate',
        flat: true,
        furnish: [
          ['rack', 0, -2],
          ['telescope', 0, 0, 0.7, 1],
        ],
      })
    }
  }
  prop('garden-fountain', 4, 4, at(4, 4).y)
  for (const [x, z] of [
    [1, 39],
    [-1, -39],
    [39, 1],
    [-39, -1],
    [31, -23],
    [-24, -23],
    [-16, 24],
  ])
    actor('npc', 'Watch ' + (x + 45) + '-' + (z + 45), 'village-guard', x, z, at(x, z).y, 180, {
      pose: 'guard',
      note: 'City watch on duty',
    })
  actor('pc', 'Tess', 'ranger', 0, 38, at(0, 38).y)
  actor('pc', 'Corin', 'bard', 1, 38, at(1, 38).y)
  return w
}
