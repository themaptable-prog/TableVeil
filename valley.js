// Copperleaf Valley. Build a reproducible 100 × 100 scene from ordinary,
// individually editable blocks and pieces. IDs stay small on the wire.
const { abs, min, max, round, hypot, sin, cos } = Math
const span = 100
const at = (x, z) => (z + 50) * span + x + 50
const river = (z) => 14 + 5 * sin(z * 0.14) + 3 * sin(z * 0.067)
const highRoad = (z) => sin(z * 0.1) * 4 * min(1, max(0, (abs(z) - 5) / 10))
const crossRoad = (x) => sin(x * 0.17) * 3 * min(1, max(0, (abs(x) - 20) / 10))
const lane = (n) => abs(n) <= 1
const cropField = (x, z) => x >= -23 && x <= -12 && z >= 18 && z <= 30
const appleOrchard = (x, z) => x >= -28 && x <= -17 && z >= -25 && z <= -14
const terraced = (x, z, bank) => {
  if (bank < 3 || hypot(x, z) < 8 || cropField(x, z) || appleOrchard(x, z)) return 0
  const ridge = 1.2 + 1.4 * cos(0.12 * x - 0.027 * z) + 1.1 * sin(0.13 * z + 0.02 * x)
  const peak = max(
    0,
    8 - hypot(x + 36, z + 30) * 0.51,
    6.5 - hypot(x - 35, z - 24) * 0.5,
    5 - hypot(x + 36, z - 17) * 0.41,
  )
  let h = max(0, peak, ridge)
  h = min(h, (bank - 3) * 0.32, (hypot(x, z) - 8) * 0.24)
  h = min(
    h,
    max(0, abs(x + 17.5) - 5.5, abs(z - 24) - 6) * 0.38,
    max(0, abs(x + 22.5) - 5.5, abs(z + 19.5) - 5.5) * 0.38,
  )
  return round(h * 2) / 2
}
export function composeValley(w, r) {
  const rows = w.cells,
    used = new Set(),
    cleared = new Set(),
    candidates = []
  const choose = (list) => list[Math.floor(r() * list.length)]
  w.fog = 0.023
  w.elevation = 42
  for (let z = -50; z < 50; z++)
    for (let x = -50; x < 50; x++) {
      const id = at(x, z),
        bank = abs(x - round(river(z))),
        distance = hypot(x, z),
        wet = bank <= 1
      const path =
        lane(x - highRoad(z)) ||
        lane(z - crossRoad(x)) ||
        (lane(z + 24) && x > -22 && x < 34) ||
        (lane(z - 24) && x >= -32 && x <= 3) ||
        (lane(x + 32) && z >= -24 && z <= 24)
      const y = wet ? -0.75 : terraced(x, z, bank)
      const blend = sin(x * 0.29) * 0.4 + cos(z * 0.31) * 0.4 + sin((x + z) * 0.171)
      const grove = blend > 0.4 || distance > 42
      let mat = wet
        ? 'sand'
        : distance < 3
          ? 'rough-cobbles'
          : path
            ? 'dirt'
            : bank < 3
              ? 'gravel'
              : cropField(x, z)
                ? x % 3
                  ? 'clay-4'
                  : 'straw'
                : appleOrchard(x, z)
                  ? 'orchard-grass'
                  : y >= 5
                    ? 'granite'
                    : y >= 4
                      ? 'scree'
                      : grove
                        ? blend > 1
                          ? 'pine-floor'
                          : 'moss'
                        : blend < -0.7
                          ? 'meadow'
                          : blend < 0
                            ? 'grass-6'
                            : 'grass'
      const c = { id: 'c' + x + '_' + z, x, z, y, base: -1, mat }
      if (wet)
        Object.assign(c, {
          liquid: 'water',
          level: -0.12,
          flow: round((Math.atan2(river(z + 1) - river(z), 1) * 180) / Math.PI),
          speed: 0.65,
        })
      rows.push(c)
      if (!wet && !path && distance > 8) {
        const score = r() + (grove ? 0.22 : 0) + (bank === 2 ? 0.25 : 0)
        candidates.push({ id, score, grove, bank })
      }
    }
  // These destinations need a level pad on otherwise rolling ground.
  for (const [x, z] of [
    [-36, -30],
    [35, 24],
    [-32, 15],
    [-16, 16],
    [30, 23],
  ]) {
    const h = rows[at(x, z)].y
    for (let a = x - 1; a <= x + 1; a++) for (let b = z - 1; b <= z + 1; b++) rows[at(a, b)].y = h
  }
  function place(asset, x, z, scale = 1, rot = 0, props = {}, buffer = 0) {
    const n = at(x, z),
      c = rows[n]
    if (used.has(n)) return
    used.add(n)
    for (let a = x - buffer; a <= x + buffer; a++)
      for (let b = z - buffer; b <= z + buffer; b++) cleared.add(at(a, b))
    w.items.push({ id: 'p' + n, asset, x, z, y: c.liquid ? c.level : c.y, scale, rot, role: 'object', ...props })
  }
  const home = (a, x, z, s = 1, angle = 0) => place(a, x, z, s, angle, {}, 2)
  // Player-safe stone plaza, both river crossings and a series of destinations.
  place('knight', 0, 0, 1, 42, { name: 'Bryn', role: 'pc', sight: 'normal' })
  place('ranger', -1, 1, 1, 68, { name: 'Ash', role: 'pc', sight: 'low' })
  home('house', -4, -4, 1.18, 16)
  home('cottage', 3, -6, 1.19, 1)
  home('mill', 5, -3, 1.4, -12)
  home('stall', -4, 1, 1.13, 38)
  home('well', 2, -2)
  home('cart', 3, 3, 1, -18)
  home('sign', -2, -1, 0.78, 26)
  place('streetlight', -2, 3, 0.92)
  place('streetlight', 3, -1, 0.88)
  place('bush', -4, -2, 0.8)
  place('flower', -3, 2, 0.62)
  place('barrel', -5, 1, 0.54)
  place('oak', -5, 4, 1.1)
  place('birch', 6, 4, 0.83)
  place('horse', 5, 2, 1, -108, { name: 'Chestnut', role: 'npc' })
  for (const z of [0, -24]) {
    const x = round(river(z))
    place('bridge', x, z, 1.22, 0, { y: 0 }, 2)
    place('lamp', x - 2, z + 1, 0.92)
    place('lamp', x + 2, z - 1, 0.92)
  }
  home('tower', -36, -30, 1.2)
  home('tower', 35, 24, 1.15)
  home('tent', -32, 15, 1.15, 36)
  home('windmill', -16, 16, 1.34, -22)
  home('cottage', -10, 22, 1.22, 12)
  home('house-3', -21, 31, 1.2, 18)
  home('arch', -28, -23, 1.2)
  place('guardian', 30, 23, 1.25, 250, { name: 'Ridge warden', role: 'monster' }, 1)
  place('wolf', -34, -18, 1, 48, { name: 'Greyback', role: 'monster' }, 1)
  for (let x = -28; x <= -17; x += 3)
    for (let z = -25; z <= -14; z += 3) {
      if (!cleared.has(at(x, z)) && !lane(z + 24)) place('fruit-tree', x, z, 0.97, round(360 * r()))
    }
  for (let z = 18; z <= 30; z++)
    for (let x = -23; x <= -12; x++) {
      if (z % 3 === 0 || lane(z - 24) || cleared.has(at(x, z))) continue
      place(x % 4 === 0 ? 'pumpkin-patch' : 'carrot-bed', x, z, 0.74)
    }
  // Select by ecological suitability with a fixed occupancy target. No
  // invisible fillers, stacked duplicates or baked-in decoration.
  candidates.sort((a, b) => b.score - a.score)
  for (const { id, grove, bank } of candidates) {
    if (w.items.length >= 5200) break
    if (used.has(id) || cleared.has(id)) continue
    const c = rows[id]
    let asset
    if (bank <= 2) asset = choose(['reed', 'reed', 'fern', 'willow', 'rock'])
    else if (c.y >= 4) asset = choose(['rock', 'rock-3', 'boulder', 'spruce', 'pine', 'cairn'])
    else if (cropField(c.x, c.z)) asset = choose(['hay', 'flower', 'bush'])
    else if (appleOrchard(c.x, c.z)) asset = choose(['fern', 'flower', 'mushroom'])
    else if (grove)
      asset = choose(['pine', 'pine', 'spruce', 'cedar', 'oak-6', 'birch', 'fern', 'bush', 'mushroom', 'stump'])
    else asset = choose(['bush', 'rock', 'fern', 'flower', 'flower-7', 'flower-5', 'mushroom', 'oak', 'birch'])
    const scale = round((0.41 + r() * 0.45) * 100) / 100
    place(asset, c.x, c.z, asset === 'boulder' ? min(scale, 0.72) : scale, round(r() * 359), { feature: 'wild' })
  }
  return w
}
