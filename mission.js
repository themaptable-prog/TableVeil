// A hand-authored encounter made of ordinary, editable plans, blocks and pieces.
// The village and its hidden rooms share coordinates and actual solid ceilings.
import { createWorld } from './world.js'
import { stampPlan } from './plans.js'

export function floodedMill(get) {
  const w = createWorld(1, 57, 'The Flooded Mill')
  Object.assign(w, { sun: 1.04, sunColor: '#ffe7bb', ambient: 0.79, elevation: 34, azimuth: 123, fog: 0.05 })
  let seed = 32291
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const choice = (values) => values[Math.floor(rng() * values.length)]
  const key = (x, z) => x + ',' + z
  const ground = new Map(w.cells.map((c) => [key(c.x, c.z), c]))
  const at = (x, z) => ground.get(key(x, z))
  const stream = (z) => -6 + Math.round(2.4 * Math.sin(Math.max(0, Math.abs(z) - 6) * 0.31))
  const lane = (x, z) =>
    Math.abs(z - 4) <= 1 || (z > 4 && Math.abs(x - 7) <= 1) || (z >= 2 && Math.abs(x) <= 1 && z < 4)
  for (const c of w.cells) {
    const { x, z } = c
    c.base = -20
    const river = Math.abs(x - stream(z))
    const rim = Math.max(0, Math.max(Math.abs(z), Math.abs(x)) - 18)
    const crest = Math.max(0, 7 - Math.hypot(x - 17, z + 11) * 0.7)
    c.y = Math.round(Math.max(crest, rim * (0.38 + 0.21 * Math.cos(0.42 * x + 0.16 * z))) * 4) / 4
    c.mat = c.y > 3.5 ? 'granite' : c.y > 1.5 ? 'moss' : rng() > 0.67 ? 'grass-6' : 'grass'
    if (lane(x, z)) {
      c.y = 0
      c.mat = rng() > 0.8 ? 'gravel' : Math.abs(x) <= 4 && z <= 5 ? 'rough-cobbles' : 'dirt'
    }
    if (river <= 1 || (z >= -4 && z <= 0 && x === -4)) {
      Object.assign(c, {
        mat: 'sand',
        y: river === 0 ? -2 : -1.25,
        liquid: 'clear-stream',
        level: -0.15,
        flow: 0,
        speed: 0.68,
      })
    } else if (river === 2 && !lane(x, z)) {
      c.mat = rng() < 0.4 ? 'gravel' : 'moss'
      c.y = 0
    }
  }
  for (const [plan, x, z, rot] of [
    ['mill', 0, -2, 0],
    ['cottage', -14, 0, 0],
    ['watchtower', -14, -14, 0],
    ['barn', -15, 12, 180],
    ['cottage', 12, 10, 180],
    ['shop', 1, 10, 180],
  ]) {
    const result = stampPlan(w, { plan, points: [{ x, z }], rot, feature: 'mill_village', seed: x * 2 + z }, get)
    if (!result.buildings) throw Error(result.message)
  }
  const mill = at(0, 0).building
  const lower = (cover, group = cover) => ({
    building: mill,
    storey: -1,
    cover,
    group: mill + '_' + group,
    feature: 'mill_depths',
  })
  const used = new Set()
  function add(asset, x, z, y = 0, rot = 0, scale = 1, props = {}) {
    const i = { id: 'mill_' + w.items.length, asset, x, z, y, rot, scale, role: 'object', ...props }
    w.items.push(i)
    used.add(key(Math.round(x), Math.round(z)))
    return i
  }
  // The first three treads remain open. The final three have a solid floor
  // overhead, supporting the rear wall and isolating the wine cellar.
  for (let z = 0; z >= -5; z--) {
    const c = at(0, z)
    Object.assign(c, lower('stairs', 'descent'), { mat: 'stone', y: (z - 1) * 0.5 })
    if (z <= -3)
      w.cells.push({
        id: 'landing' + z,
        x: 0,
        z,
        y: 0,
        base: -0.25,
        mat: 'planks',
        building: mill,
        storey: 0,
        cover: 'floor',
        group: mill + '_floor0',
      })
  }
  add('door', 0, -5.5, -3, 0, 1, { ...lower('wall'), name: 'Cellar door', open: false })
  add('barrel', -2, -6, -3, 5, 0.82, lower('furnishing'))
  add('cask', -2, -7, -3, 0, 0.85, lower('furnishing'))
  add('chest', -2, -9, -3, 90, 1, { ...lower('furnishing'), name: 'The miller’s strongbox', open: false })
  add('lantern', -1, -6, -2.49, 0, 0.6, { ...lower('furnishing'), lightColor: '#ffb46b', range: 5 })
  add('globe', 2, -9, -2.5, 0, 0.55, { ...lower('furnishing'), lightColor: '#4ee9e9', range: 5 })
  const bed = new Map()
  for (const c of ground.values()) {
    const { x, z } = c
    const radius = Math.hypot(x - 16, (z + 9) * 1.05)
    const cellar = x >= -2 && x <= 2 && z >= -9 && z <= -6
    const dive = x >= 3 && x <= 10 && z >= -9 && z <= -7
    if (!cellar && !dive && radius > 9.8 + 0.5 * Math.sin(0.87 * x + z)) continue
    const tunnel = dive && x >= 5 && x <= 7
    Object.assign(c, lower('ceiling', cellar ? 'cellar_cap' : 'reef_cap'), {
      base: cellar ? -1.4 : tunnel ? -5.45 : -1.36,
      faces: { top: c.mat, bottom: 'granite' },
      mat: 'stone',
    })
    const y = cellar
      ? -3
      : dive && x <= 8
        ? -4.35 - (x - 3) * 1.71
        : -15 + Math.max(0, Math.round((radius - 6) * 2)) * 0.5
    const floor = {
      id: 'bed' + x + '_' + z,
      x,
      z,
      y,
      base: -20,
      mat: cellar ? 'rough-cobbles' : radius > 8 ? 'granite' : 'sand',
      ...lower('floor', cellar ? 'cellar' : 'reef'),
    }
    if (!cellar)
      Object.assign(floor, {
        cover: 'water',
        liquid: 'reef-water',
        level: Math.min(-3.32, c.base - 0.04),
        flow: 90,
        speed: 0.2,
      })
    w.cells.push(floor)
    bed.set(key(x, z), floor)
  }
  const swim = (asset, name, x, z, depth, rot, pose, role = 'npc') =>
    add(asset, x, z, bed.get(key(x, z)).level - depth, rot, 1, {
      ...lower('creature'),
      role,
      name,
      pose,
      anchorMode: 'depth',
      offsetY: -depth,
    })
  swim('reef-dragon-ancient', 'Nacre, ancient reef dragon', 16, -9, 9, 270, 'swim', 'monster')
  swim('otter', 'Kelp', 9, -8, 4, 270, 'swim-up')
  swim('sea-turtle', 'Lichen', 20, -3, 3.5, 124, 'dive')
  for (const c of bed.values()) {
    if (!c.liquid) continue
    const { x, z, y } = c
    const radius = Math.hypot(x - 16, z + 9)
    const stone = x > 8 && radius > 7.35
    const props = { ...lower('furnishing', 'reef_dress'), anchorMode: 'bed', offsetY: 0 }
    if ((x === 4 || x === 7 || x === 10) && z === -9) {
      add('soul-crystal', x, z, y, 0, 1, { ...props, lightColor: '#64ffdc', range: 6 })
      add('bubbles', x, z, y + 0.49, 0, 1, lower('effect'))
    } else if (stone && rng() < 0.48) {
      const asset = choice([
        'kelp',
        'kelp',
        'fan-coral',
        'sea-anemone',
        'coral-branch',
        'barrel-sponge',
        'stalagmite',
        'soul-crystal',
      ])
      add(asset, x, z, y, rng() * 360, 0.72 + rng() * 0.78, props)
    } else if (x > 8 && rng() < 0.065) {
      add(choice(['pearl-clam', 'sea-star', 'bubbles']), x, z, y, 0, 0.66 + rng() * 0.48, props)
    }
  }
  add('kitten', -1, -2, 1.75, 40, 1, {
    name: 'Pip, the mill cat',
    role: 'npc',
    pose: 'sit',
    building: mill,
    storey: 1,
    cover: 'furnishing',
    group: mill + '_furnishing1',
  })
  add('knight', 0, 3, 0, 175, 1, { name: 'Bryn', role: 'pc', sight: 'normal' })
  add('ranger', -2, 3, 0, 157, 1, { name: 'Ash', role: 'pc', sight: 'low' })
  add('bridge', -6, 4)
  add('streetlight', -4, 2, 0, 0, 0.93)
  add('streetlight', -8, 6, 0, 180, 0.93)
  add('sign', 1.7, 2.26, 0, -17, 0.95, { name: 'The Flooded Mill' })
  add('cart', 3, 2.56, 0, 47, 0.81)
  add('barrel', 3.72, 1.98, 0, 7, 0.89)
  add('well', -10, 1)
  add('stall', 10, 6, 0, 180, 1.13)
  add('stall', 13, 6, 0, 180, 1.02)
  add('lamp', 5, 6)
  add('bench', -11, 6, 0, 180)
  add('willow', -9, -3, 0, 31, 1.25)
  for (let x = -18; x <= -11; x++) if (x !== -15 && x !== -14) add('fence', x, 6)
  for (const c of ground.values()) {
    const { x, z, y } = c
    if ((c.building && c.cover !== 'ceiling') || used.has(key(x, z))) continue
    if (c.liquid) {
      if (Math.abs(z - 4) < 2 || x === -4) continue
      if (rng() < 0.12) add('lily-pad', x, z, c.level, 44, 0.87, { anchorMode: 'surface', offsetY: 0 })
      continue
    }
    if (lane(x, z) || Math.abs(z - 4) <= 2) continue
    if (Math.abs(x - stream(z)) === 2 && rng() < 0.62) {
      add('reed', x, z, y, 360 * rng(), 0.64 + rng() * 0.48)
      continue
    }
    if (Math.max(Math.abs(x), Math.abs(z)) < 6) continue
    if (
      [
        [-14, 3],
        [-14, -11],
        [-15, 7],
        [12, 7],
        [1, 6],
      ].some(([a, b]) => Math.abs(x - a) < 2 && Math.abs(z - b) < 2)
    )
      continue
    const woods = Math.max(Math.abs(x), Math.abs(z)) >= 18 || z < -10
    if (rng() > (woods ? 0.24 : 0.119)) continue
    const tree = woods && rng() < 0.6
    const asset = tree
      ? choice(['oak', 'pine', 'pine', 'birch'])
      : choice(['fern', 'rock', 'bush', 'flower', 'flower', 'mushroom'])
    add(
      asset,
      x,
      z,
      y,
      360 * rng(),
      (tree ? 0.78 : 0.44) + rng() * 0.52,
      c.cover === 'ceiling' ? { building: mill, cover: 'canopy', storey: 0, group: c.group } : {},
    )
  }
  return w
}
