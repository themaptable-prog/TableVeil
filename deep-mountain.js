// The mountain has no floor numbers, cover groups or named layers. Its
// overlapping passages exercise the same auto detection as hand-built maps.
export function composeMountain(w, r) {
  Object.assign(w, {
    demo: 'deep-mountain',
    sun: 0.88,
    ambient: 0.53,
    azimuth: 155,
    elevation: 42,
    fog: 0.035,
  })
  const prop = (asset, x, y, z, scale = 1, rot = 0, extra = {}) =>
    w.items.push({
      id: 'dm-p' + w.items.length,
      role: 'object',
      asset,
      x,
      y,
      z,
      scale,
      rot,
      ...extra,
    })
  const actor = (id, name, asset, x, y, z, rot = 0, extra = {}) =>
    prop(asset, x, y, z, 1, rot, {
      id: 'dm-' + id,
      name,
      role: id === 'ash' || id === 'bryn' ? 'pc' : 'monster',
      ...extra,
    })
  const cell = (x, z, y, base, mat, extra = {}) => {
    const block = { id: 'dm-c' + w.cells.length, x, z, y, base, mat, ...extra }
    w.cells.push(block)
    return block
  }
  const distance = (x, z, a, b) => Math.hypot(x - a, z - b)
  for (let z = -18; z <= 12; z++)
    for (let x = -16; x <= 16; x++) {
      const a = Math.abs(x)
      const edge = Math.max(a / 16, Math.abs(z + 8) / 13)
      const ridge = Math.max(0, Math.min(1, (1 - edge) * 2.2))
      const ledge = Math.min(1, Math.max(0, (4 - z) / 3))
      const ridgeHeight =
        (9.5 + 1.7 * Math.sin(x * 0.59) + 0.6 * Math.cos(z * 0.47) + 2.5 * r()) * ridge * ledge
      let top = z >= 4 ? 0 : Math.round(ridgeHeight * 2) * 0.5
      const rooms = []
      // The approach widens into a vaulted fork.
      if ((a <= 1 && z >= 0 && z < 4) || (a <= 5 && z >= -1 && z <= 1))
        rooms.push({ y: 0, roof: 3, mat: 'gravel' })
      // West climbs four grids. East descends four, with matched edge heights.
      if (a >= 3 && a <= 5 && z <= -2 && z >= -9) {
        const west = x < 0,
          k = -z - 2
        const y = west ? k * 0.5 : -(k + 1) * 0.5
        rooms.push({ y, roof: y + 3.5, mat: 'slate', corners: west ? [0.5, 0.5, 0, 0] : [0, 0, 0.5, 0.5] })
      }
      if (z <= -10 && z >= -16 && a <= 7) {
        const shaft = x === -2 && (z === -13 || z === -14)
        const deep = distance(x, z, 1, -13) < 2.8
        rooms.push({ y: deep ? -6 : -4, roof: shaft ? 8 : -0.5, mat: deep ? 'sand' : 'granite', wet: deep })
        if (!shaft) rooms.push({ y: 4, roof: 8, mat: 'slate' })
      }
      // A second hidden vault and a short neck on the eastern flank.
      if ((x >= 8 && x <= 10 && z === -12) || distance(x, z, 11, -12) < 2.5)
        rooms.push({ y: -4, roof: -0.6, mat: 'stone' })
      let base = -8
      for (const room of rooms) {
        cell(x, z, room.y, base, room.mat, {
          ...(room.corners ? { corners: room.corners } : {}),
          ...(room.wet ? { liquid: 'water', level: -4, flow: 0, speed: 0.08 } : {}),
        })
        base = room.roof
        top = Math.max(top, Math.ceil((base + 0.75) * 2) * 0.5)
      }
      // Keep the outside face of the mountain continuous alongside the cavity.
      if (z < 4 && a < 8) top = Math.max(top, z <= -9 ? 9 : z <= -2 ? Math.max(5, 5 + (-z - 2) * 0.5) : 4)
      if (z < -9 && z >= -16 && a <= 9) top = Math.max(9, top)
      if (a >= 2 && a < 5 && z === 3) top = Math.max(top, 4)
      const path = z >= 4 && (a <= 1 || Math.abs(z - 7) <= 1)
      let mat =
        top >= 11
          ? 'snow'
          : top >= 7
            ? 'granite'
            : top >= 2
              ? 'slate'
              : path
                ? 'dirt'
                : r() > 0.3
                  ? 'grass'
                  : 'moss'
      cell(x, z, top, base, mat)
      if (!path && (a > 10 || z < -6 || (z > 9 && a > 3)) && r() < 0.27) {
        const type =
          top > 8 ? (r() < 0.5 ? 'rock' : 'boulder') : r() < 0.63 ? 'pine' : r() < 0.52 ? 'bush' : 'rock'
        prop(type, x, top, z, 0.48 + r() * 0.7, 360 * r())
      }
    }
  for (const side of [-1, 1]) {
    prop('torch', side * 1.38, 0, 4, 0.85)
    prop('lantern', side * 2, 0, 0.8, 0.9)
    for (let n = 0; n < 4; n++) {
      const z = -2 - n * 2,
        x = 5 * side
      prop('crystal', x, (n + 0.25) * -side, z, 0.6 + n * 0.09, 90 * n)
      prop('stalagmite', side * 6, 4, -11 - n, 0.7 + r(), 100 * n)
    }
    prop('lamp', side * 5, 4, -15)
    prop('stalagmite', side * 6, -4, -15, 0.8)
    prop('crystal', side * 4, -4, -12, 1.3)
  }
  for (const [asset, x, z, rot] of [
    ['cottage', -6, 5, 20],
    ['house', 6, 5, -30],
    ['tent', 5, 10, 175],
    ['well', -4, 9, 0],
    ['cart', -7, 7, 90],
    ['barrel', -5, 7, 0],
    ['lamp', 3, 7, 0],
    ['firepit', 2, 9, 0],
    ['sign', -2, 5, 0],
    ['stall', -8, 9, 155],
  ])
    prop(asset, x, 0, z, 1, rot)
  prop('bridge', 1, -4.16, -13, 1, 90)
  prop('chest', 12, -4, -13, 1.2, -55)
  prop('lantern', 10, -4, -12)
  prop('crystal', 0, -6, -14, 1.6)
  prop('bubbles', 2, -5.7, -14, 0.66)
  prop('firepit', -1, 4, -11)
  actor('bryn', 'Bryn', 'knight', 0, 0, 5, 180)
  actor('ash', 'Ash', 'ranger', -1, 0, 6, 169, { sight: 'low' })
  actor('goblin1', 'Pip', 'goblin', -3, 0, 0, 26)
  actor('goblin2', 'Reed', 'goblin', 3, 0, 0, -26)
  actor('wolf1', 'Frost', 'wolf', -4, 4, -11, 40)
  actor('wolf2', 'Flint', 'wolf', -3, 4, -12, 26)
  actor('guardian', 'Vault keeper', 'guardian', -4, -4, -14, 85)
  actor('dragon', 'Skyrime', 'frost-dragon-young', 2.5, 5, -13.5, -42, { pose: 'fly', anchorMode: 'fixed' })
  actor('sentry', 'Silent sentry', 'goblin', 11, -4, -11, -45, { hidden: true })
  return w
}
