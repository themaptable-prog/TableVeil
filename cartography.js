// Compact relief and land-cover raster. Remote scenes pass only their filtered rows.
import { atlasRect } from './atlas.js'
const pigments = {
  grass: '9fb574',
  meadow: 'c4c777',
  moss: '829e64',
  'pine-floor': '587f5c',
  'orchard-grass': '9db465',
  'grass-6': '9eae66',
  dirt: 'd7af76',
  gravel: 'b6aa8d',
  sand: 'e1c58b',
  'rough-cobbles': 'b0a393',
  stone: '908d82',
  planks: 'bb855c',
  granite: '9d9c93',
  scree: 'b1ab87',
  snow: 'e4eee2',
  moorland: 'b19a72',
  tundra: 'a9af89',
  clay: 'bd8063',
  water: '419da4',
  acid: '92c947',
  lava: 'e1603a',
  ice: 'a9d3d7',
  mud: '947958',
  wood: 'bf9362',
  rock: '919082',
}
export const tintFor = (c) => {
  let id = c.liquid || c.faces?.top || c.mat || 'grass'
  if (c.liquid)
    return /lava|magma|ember|molten/.test(id)
      ? '#e96430'
      : /acid|venom|toxic|slime/.test(id)
        ? '#93cb4e'
        : /swamp|murk|bog/.test(id)
          ? '#709376'
          : /ocean|deep/.test(id)
            ? '#286c8b'
            : /stream|river|spring/.test(id)
              ? '#46b8c2'
              : '#4098a8'
  return (
    '#' +
    (pigments[id] ||
      pigments[id.replace(/-\d+$/, '')] ||
      (/wood|plank|timber|floor|pave|brick/.test(id)
        ? 'b08b68'
        : /sand|dune|beach/.test(id)
          ? 'ddc88d'
          : /stone|tile|rock|cave|cobble|marble/.test(id)
            ? '9e9d90'
            : /water|lake|ocean/.test(id)
              ? '4094a0'
              : '90a664'))
  )
}
export function boundsOf(w) {
  if (w.atlas) return { x0: -w.atlas.size / 2, z0: -w.atlas.size / 2, W: w.atlas.size, H: w.atlas.size }
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity
  for (const c of w.cells) {
    x0 = Math.min(c.x, x0)
    x1 = Math.max(c.x, x1)
    z0 = Math.min(c.z, z0)
    z1 = Math.max(c.z, z1)
  }
  if (!isFinite(x0)) return { x0: -8, z0: -8, W: 17, H: 17 }
  return { x0, z0, W: 1 + x1 - x0, H: 1 + z1 - z0 }
}
const mask = (id, d) =>
  /^(oak|tree|birch|willow|cedar|sapling|palm|pine|spruce|fruit-tree)/.test(id)
    ? 1
    : /^(bush|flower|fern|bamboo|mushroom|reed|rock|stump|cairn)/.test(id)
      ? 2
      : /^(house|mill|cottage|barn|tower|tent|stall|windmill)/.test(id)
        ? 3
        : /^bridge/.test(id)
          ? 5
          : d?.kind === 'wall'
            ? 6
            : 4
export function raster(w, b, definitions = {}) {
  const { x0, z0, W, H } = b,
    n = W * H
  if (n > 4200000) throw Error('This map spans too many disconnected locations for a flat overview.')
  const h = new Float32Array(n).fill(-1e5),
    tint = new Int32Array(n),
    types = new Uint8Array(n),
    flags = new Uint8Array(n),
    palette = new Map(),
    table = new Map()
  function add(part) {
    for (const c of part.cells) {
      if (c.x < x0 || c.x >= x0 + W || c.z < z0 || c.z >= z0 + H) continue
      const i = (c.z - z0) * W + c.x - x0
      if (i < 0 || i >= n) continue
      let y = c.openTop ? (c.base ?? c.y) : c.liquid ? (c.level ?? c.y) : c.y
      if (h[i] > y && !c.openTop) continue
      h[i] = y
      let id = c.liquid || c.faces?.top || c.mat
      if (!palette.has(id)) palette.set(id, parseInt(tintFor(c).slice(1), 16))
      tint[i] = palette.get(id)
      flags[i] =
        (c.liquid ? 1 : 0) |
        (c.protected ? 2 : 0) |
        (c.building && c.storey >= 0 && !c.liquid ? 4 : 0) |
        (c.openTop ? 8 : 0) |
        (c.private ? 16 : 0)
    }
    for (const a of part.items) {
      const x = Math.round(a.x) - x0,
        z = Math.round(a.z) - z0
      if (x < 0 || z < 0 || x >= W || z >= H || a.hidden) continue
      const i = z * W + x
      if ((a.y ?? 0) < h[i] - 1.25 && !a.protected) continue
      if (!table.has(a.asset)) table.set(a.asset, mask(a.asset, definitions[a.asset]))
      const v = table.get(a.asset)
      if (!types[i] || v === 3 || v === 5) types[i] = v
      if (a.protected) flags[i] |= 2
    }
  }
  if (w.atlas) {
    for (let z = z0; z < z0 + H; z += 32) add(atlasRect(w, x0, z, x0 + W - 1, Math.min(z + 31, z0 + H - 1)))
  } else add(w)
  const rgba = new Uint8ClampedArray(n * 4)
  for (let j = 0; j < n; j++) {
    if (h[j] < -99999) continue
    const x = j % W,
      z = (j / W) | 0,
      d = (a) => (h[a] > -99999 ? h[a] : h[j])
    const dx = (x ? d(j - 1) : h[j]) - (x + 1 < W ? d(j + 1) : h[j]),
      dz = (z ? d(j - W) : h[j]) - (z + 1 < H ? d(j + W) : h[j])
    const noise = (((Math.imul(j + 73, 1091231479) >>> 17) % 20) - 10) / 195
    const amount = 1 + noise - Math.min(0.29, Math.max(-0.26, (dx + dz * 1.4) * 0.17)) + Math.min(h[j], 12) / 120
    const green = types[j] === 1,
      built = flags[j] & 4,
      water = flags[j] & 1
    const edge = !water && Math.floor(h[j] / 1.5) !== Math.floor(d(j - W) / 1.5)
    let c = built ? 0xb37246 : types[j] === 3 ? 0xb75b38 : types[j] === 5 ? 0xa16e48 : green ? 0x42734d : tint[j]
    if (water && !types[j]) c = tint[j]
    const m = amount * (edge ? 0.91 : 1) * (flags[j] & 16 ? 0.71 : 1)
    rgba[4 * j] = ((c >>> 16) & 255) * m
    rgba[4 * j + 1] = ((c >>> 8) & 255) * m
    rgba[4 * j + 2] = (c & 255) * m
    rgba[4 * j + 3] = 255
  }
  return { rgba, h, types, flags, b }
}
export function makeInk(data) {
  const {
    b: { W, H },
    rgba,
  } = data
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  canvas.getContext('2d').putImageData(new ImageData(rgba, W, H), 0, 0)
  return { ...data, canvas }
}
export function drawInk(ctx, ink, pos, S, width, height, showLocks) {
  const {
    canvas,
    h,
    types,
    flags,
    b: { x0, z0, W, H },
  } = ink
  const X = pos.x + (x0 - 0.5) * S,
    Z = pos.z + (z0 - 0.5) * S
  ctx.imageSmoothingEnabled = S < 1.6
  ctx.drawImage(canvas, X, Z, W * S, H * S)
  if (S < 2.6 && !showLocks) return
  ctx.save()
  const minx = Math.max(0, Math.floor(-X / S)),
    minz = Math.max(0, Math.floor(-Z / S)),
    maxx = Math.min(W, Math.ceil((width - X) / S)),
    maxz = Math.min(H, Math.ceil((height - Z) / S))
  for (let z = minz; z < maxz; z++)
    for (let x = minx; x < maxx; x++) {
      const j = z * W + x,
        v = types[j],
        f = flags[j],
        L = X + S * x,
        T = Z + S * z
      if (h[j] < -99999) continue
      if (showLocks && f & 2) {
        ctx.fillStyle = '#ffcf54a0'
        ctx.fillRect(L, T, S, S)
      }
      if (S < 3) continue
      if (S >= 10) {
        ctx.strokeStyle = 'rgba(23,47,29,.125)'
        ctx.lineWidth = 0.6
        ctx.strokeRect(L, T, S, S)
        if (f & 1) {
          ctx.strokeStyle = '#c8fffb80'
          ctx.beginPath()
          ctx.moveTo(L + S * 0.14, T + S * 0.6)
          ctx.lineTo(L + S * 0.52, T + S * 0.57)
          ctx.stroke()
        }
        if (f & 4) {
          ctx.fillStyle = '#ffda9d45'
          ctx.fillRect(L + 0.5, T + 0.5, S * 0.96, S * 0.95)
        }
      }
      if (!v) continue
      const r = (Math.imul(j + 11, 1274126177) >>> 0) / 4294967296
      const cx = L + (0.4 + 0.2 * r) * S,
        cz = T + 0.53 * S
      if (v === 1 || v === 2) {
        const R = S * (v === 1 ? 0.34 + 0.16 * r : 0.14 + 0.095 * r)
        ctx.fillStyle = '#213d3090'
        ctx.beginPath()
        ctx.arc(cx + R * 0.23, cz + R * 0.34, R, 0, 6.29)
        ctx.fill()
        ctx.fillStyle =
          v === 1 ? (r < 0.35 ? '#24644e' : r < 0.7 ? '#3c7950' : '#486b3d') : r < 0.55 ? '#618643' : '#7b9260'
        ctx.beginPath()
        ctx.arc(cx, cz - R * 0.1, R, 0, 6.29)
        ctx.fill()
        if (S >= 6) {
          ctx.beginPath()
          ctx.arc(cx - 0.18 * R, cz - 0.32 * R, R * 0.71, 0, 6.29)
          ctx.fillStyle = v === 1 ? '#96bd655c' : '#d0cb7d80'
          ctx.fill()
        }
      } else if (v === 3 || v === 5) {
        ctx.fillStyle = '#493d326b'
        ctx.fillRect(L, T + S * 0.14, S, S * 0.9)
        ctx.fillStyle = v === 5 ? '#7b5336' : '#823c26'
        ctx.fillRect(L, T, S, S * 0.82)
        ctx.fillStyle = v === 5 ? '#c19264' : '#de8e58'
        ctx.fillRect(L, T, S, S * 0.4)
      } else if (S > 6) {
        ctx.fillStyle = v === 6 ? '#5d3b2a' : '#3a493989'
        ctx.fillRect(cx - 0.17 * S, cz - 0.17 * S, S * 0.34, S * 0.34)
      }
    }
  ctx.restore()
}
