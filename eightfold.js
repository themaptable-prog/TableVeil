import { worldPieces } from './layer-demos.js'

// Each entry describes walkable air inside the mountain. After the rooms
// and passages are joined, fill only the solid intervals between them.
const storeys = [
  ['Gateworks', 'rough-cobbles', 'crate', 'rack'],
  ['Cisterns', 'limestone', 'water-pump', 'cask'],
  ['Ember Foundry', 'rust-plate', 'anvil', 'smith-bellows'],
  ['Archive', 'parquet', 'bookshelf', 'desk'],
  ['Hall of Echoes', 'mosaic', 'organ', 'bench'],
  ['Crystal Works', 'ore-veins', 'geode', 'crystal-press'],
  ['Royal Crypt', 'carved-marble', 'sarcophagus', 'brazier-stand'],
  ['Star Vault', 'arcane-inlay', 'soul-crystal', 'rune-altar'],
]
const roomNames = [
  'Receiving hall',
  'Porters’ room',
  'Tally office',
  'Watch station',
  'West gallery',
  'Chapter house',
  'Long hall',
  'East gallery',
  'Strongroom',
  'Workshop',
  'Sanctuary',
  'Robing room',
  'Wayhouse',
  'Mess hall',
  'Council room',
  'Treasury',
]
const stairs = [
  [0, 3],
  [3, 0],
  [1, 2],
  [2, 0],
  [0, 1],
  [3, 3],
  [1, 0],
]
const center = (col, row) => ({ x: -21 + col * 14, z: -18 + row * 12 })
const address = (x, z) => x + ',' + z

export function eightfold(w, r) {
  const { cell, prop, actor } = worldPieces(w, 'fold')
  Object.assign(w, { elevation: 38, azimuth: 154, ambient: 0.67, fog: 0.018 })
  const plans = storeys.map(() => new Map())
  for (let level = 0; level < 8; level++) {
    const [theme, mat, fixture, detail] = storeys[level],
      y = -4 * level
    const plan = plans[level]
    const carve = (x, z, name, material, ceiling = 2.85) =>
      plan.set(address(x, z), { y, hi: y + ceiling, mat: material, name })
    // Rows meet via a different spine on each storey, plus a second
    // crossing on alternate aisles. Remaining gaps are solid rock.
    for (let row = 0; row < 4; row++) {
      for (let x = -21; x <= 21; x++) carve(x, center(0, row).z, theme + ' passage', 'slate', 2.25)
      if (row === 3) continue
      const spine = (level + row * 3) % 4
      for (const col of [spine, (spine + 2) % 4])
        for (let z = center(col, row).z; z <= center(col, row + 1).z; z++)
          carve(center(col, row).x, z, theme + ' passage', 'slate', 2.25)
    }
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 4; col++) {
        const { x, z } = center(col, row),
          idx = row * 4 + col
        const stairHall = [stairs[level - 1], stairs[level]].some((s) => s && s[0] === col && s[1] === row)
        const great = stairHall || idx === (level * 5 + 2) % 16
        const rx = great ? 5 : 2 + ((level + col) % 2),
          rz = great ? 4 : 2 + ((level + row) % 2)
        const name = theme + ' · ' + roomNames[idx]
        for (let dz = -rz; dz <= rz; dz++)
          for (let dx = -rx; dx <= rx; dx++) carve(x + dx, z + dz, name, mat, great ? 3.48 : 2.85)
        prop(fixture, x - rx + 1, z + rz - 1, y, 90, 0.7, { name })
        prop(detail, x + rx - 1, z + rz - 1, y, 270, 0.73)
        if (great) {
          for (const dx of [-3, 3]) prop('pillar', x + dx, z + 2, y, 0, 1.2)
          prop('banner', x - rx + 0.25, z - 1, y, 90, 0.82, { name })
        }
      }
    const land = center(0, 3)
    if (level === 0)
      for (let z = land.z + 5; z <= 25; z++)
        for (let dx = -1; dx <= 1; dx++) carve(land.x + dx, z, 'Mountain gate', 'rough-cobbles', 2.75)
    // Each landing has a resident that can be located from Pieces.
    const p = center((level + 1) % 4, 1)
    actor(
      'npc',
      ['Harl', 'Minnow', 'Rusk', 'Keeper Vale', 'Edda', 'Flint', 'Ysol', 'Aster'][level],
      ['scout', 'monk', 'knight', 'mage', 'bard', 'scout', 'knight', 'mage'][level],
      p.x + 1,
      p.z,
      y,
      90,
      { note: theme + ' guide' },
    )
  }

  // A two-wide flight along the north wall of a grand room. Remove the
  // corresponding tiles on both levels before carving its continuous void.
  for (let l = 0; l < stairs.length; l++) {
    const { x, z } = center(...stairs[l]),
      top = -4 * l
    for (const dz of [-4, -3])
      for (let step = 0; step < 8; step++) {
        const k = address(x - 4 + step, z + dz)
        plans[l + 1].delete(k)
        plans[l].set(k, {
          y: top - (step + 1) * 0.5,
          hi: top + 3.48,
          mat: 'granite',
          corners: [0.5, 0, 0, 0.5],
          name: storeys[l][0] + ' descent',
        })
      }
    prop('sign', x - 5, z - 2, top, 90, 0.72, { name: 'Down to ' + storeys[l + 1][0] })
    prop('lantern', x + 5, z - 2, top - 4, 270, 0.65, { name: 'Up to ' + storeys[l][0] })
  }
  for (let z = -25; z <= 33; z++)
    for (let x = -31; x <= 31; x++) {
      const k = address(x, z)
      let base = -32
      for (let l = 7; l >= 0; l--) {
        const room = plans[l].get(k)
        if (!room) continue
        cell(x, z, base, room.y, room.mat, {
          building: room.name,
          ...(room.corners ? { corners: room.corners } : { cover: 'floor' }),
        })
        base = room.hi
      }
      // Only the mountain side covers the mouth. The approach turns and
      // climbs along the exposed southern face before reaching the arch.
      if (z === 25 && plans[0].has(k)) continue
      const approach = z >= 25
      const trailZ = 27 + Math.min(4, Math.max(0, Math.round((x + 20) / 7)))
      const trail = approach && (Math.abs(z - trailZ) <= 1 || (Math.abs(x + 21) <= 1 && z <= trailZ))
      const trailY = -Math.max(0, Math.round((x + 17) / 5) * 0.5)
      const ridge = 6 + 11 * Math.exp(-((x + 3) ** 2 / 240 + (z + 5) ** 2 / 170)) + 3 * Math.cos((x - z) / 9)
      const y = approach
        ? trailY + (trail ? 0 : Math.min(2, Math.abs(z - trailZ)) * 0.5)
        : Math.max(base + 0.55, Math.round(ridge * 2) / 2)
      cell(
        x,
        z,
        base,
        y,
        trail ? 'gravel' : approach ? 'pine-floor' : y > 15 ? 'snow' : y > 9 ? 'shale' : 'granite',
      )
      if (!trail && r() < 0.065)
        prop(approach ? 'pine' : y > 13 ? 'rock' : 'pine', x, z, y, r() * 360, 0.54 + r() * 0.48)
    }
  prop('mine-arch', -21, 24.5, 0, 0, 1.25, { name: 'The Eightfold Gate' })
  prop('sign', -19, 26, 0, 0, 0.8, { name: 'The Eightfold Gate · mountain entrance' })
  actor('pc', 'Tarn', 'knight', -21, 27, 0, 180)
  actor('pc', 'Lio', 'ranger', -20, 27, 0, 180)
  return w
}
