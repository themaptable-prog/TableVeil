// Disposable, reproducible brushes shared by Watch and Try it. Use the same
// map raster and landscape operations as the editor, with no session or store.
import { applyLandscape, landscapeProfile, scatterPresets } from '../landscape.js'
import { boundsOf, raster, makeInk, drawInk } from '../cartography.js'
import { CoverLayers } from '../covers.js'
import { atlasRect } from '../atlas.js'

const ridge = [
  [-10, -5],
  [-3, -4],
  [1, -6],
  [10, -6],
]
const river = [
  [-10, 6],
  [-4, 1],
  [2, 4],
  [9, 0],
]
const trench = [
  [-10, 0],
  [-4, -1],
  [4, 1],
  [10, 0],
]
const brush = {
  ridge: ['ridge', ridge, 7, { strength: 4, roughness: 0.33, mat: 'rock' }],
  terrace: ['terrace', ridge, 6, { strength: 1 }],
  valley: [
    'valley',
    [
      [-8, -5],
      [0, -2],
      [9, -6],
    ],
    4,
    { strength: 2 },
  ],
  river: ['river', river, 4, { depth: 1.5, bankWidth: 1, flow: 1, clarity: 0.65 }],
  channel: [
    'river',
    [
      [-10, 6],
      [9, 0],
    ],
    4,
    { depth: 1.5, bankWidth: 1, flow: 1, clarity: 0.65 },
  ],
  lake: ['lake', [[5, 7]], 6, { depth: 2, bankWidth: 1 }],
  street: [
    'road',
    [
      [0, -10],
      [0, 10],
    ],
    3,
    { lights: true, bridge: true, kerbs: true, grade: true },
  ],
  grove: [
    'scatter',
    [
      [-8, -1],
      [-6, -5],
      [8, -4],
    ],
    7,
    { ...scatterPresets[0], density: 0.48 },
  ],
  clearing: [
    'erase',
    [
      [-3, -4],
      [4, -4],
    ],
    5,
  ],
  cave: ['cave', trench, 6, { depth: 4, height: 2.5, lights: true, entrance: true }],
  tunnel: ['tunnel', trench, 3, { depth: 4, height: 2.5, lights: true, entrance: true }],
  dungeon: [
    'dungeon',
    trench,
    3,
    { depth: 4, height: 2.5, roomSize: 6, roomSpacing: 7, lights: true, entrance: true },
  ],
  protect: [
    'protect',
    [
      [-2, -6],
      [2, -2],
    ],
    3,
    { shape: 'area' },
  ],
  winter: [
    'season',
    [
      [-11, -9],
      [11, 0],
    ],
    1,
    { shape: 'area', season: 'winter' },
  ],
  cottage: ['building', [[0, 0]], 1, { shape: 'stamp', plan: 'cottage', finish: 'furnished' }],
  mill: ['building', [[0, 0]], 1, { shape: 'stamp', plan: 'mill', finish: 'furnished' }],
  town: [
    'town',
    [
      [-18, -18],
      [18, 18],
    ],
    1,
    { shape: 'area', district: 'village', spacing: 2, finish: 'furnished' },
  ],
  profile: [
    'section',
    [
      [0, -9],
      [0, 9],
    ],
    1,
  ],
  parcel: [
    'capture',
    [
      [-5, -5],
      [5, 5],
    ],
    1,
    { shape: 'area' },
  ],
}
function command(name, v) {
  const [tool, route, width, extras] = brush[name]
  return {
    tool,
    width,
    shape: 'path',
    points: route.map(([x, z]) => ({ x, z })),
    seed: v.seed || 116,
    feature: 'practice_' + name,
    smoothPath: true,
    falloff: 0.6,
    replace: true,
    liquid: 'water',
    ...extras,
    ...(name === 'cottage' ? { rot: v.rot || 0 } : {}),
    ...(name === 'grove' && v.density ? { density: v.density } : {}),
  }
}
export function practiceField(canvas, defs) {
  const panel = document.createElement('canvas')
  panel.setAttribute('aria-label', 'Practice world overview')
  panel.hidden = true
  canvas.after(panel)
  const get = (id) => defs.get(id),
    lookup = Object.fromEntries(defs)
  let world,
    last = '',
    ink,
    profile,
    origin,
    scale
  function set(v) {
    panel.hidden = !v || !!v.detail
    canvas.style.visibility = panel.hidden ? '' : 'hidden'
    if (!v) return
    const key = JSON.stringify([
      v.works,
      v.size,
      v.cut,
      v.rot,
      v.seed,
      v.density,
      v.storey,
      v.region,
      v.region && v.detail,
    ])
    if (key === last) return world
    const radius = v.size || 12
    world = {
      id: 'rehearsal',
      name: 'Green Vale',
      unit: 5,
      cells: [],
      items: [],
      weather: 'clear',
      sun: 1,
      ambient: 0.8,
    }
    if (v.region) {
      // Sample a real patch of the stocked atlas. Avoid materialising its
      // million cells just to practise jumping to a set of coordinates.
      const [X, Z] = v.region,
        n = v.detail ? 6 : radius
      const atlas = { version: 1, seed: 51499, size: 1000, blank: false, regions: {} }
      const region = atlasRect({ atlas }, X - n, Z - n, X + n, Z + n)
      for (const bucket of ['cells', 'items'])
        world[bucket] = region[bucket].map((row) => ({ ...row, x: row.x - X, z: row.z - Z }))
    } else
      for (let x = -radius; x <= radius; x++)
        for (let z = -radius; z <= radius; z++)
          world.cells.push({
            id: 'p' + x + '_' + z,
            x,
            z,
            y: 0,
            base: -1,
            mat: (x * 3 - z) % 5 ? 'grass' : 'grass-6',
          })
    for (const name of v.works || []) applyLandscape(world, command(name, v), get)
    if (v.cut) {
      const layers = new CoverLayers(get)
      layers.set(
        layers
          .groups(world)
          .filter((g) => ['k:ceiling', 'k:roof'].includes(g.key))
          .flatMap((g) => g.rows),
        'hide',
      )
      world = layers.draw(world, null)
    }
    if (Number.isInteger(v.storey)) {
      const floor = world.cells
        .filter((c) => c.building && c.storey === v.storey && c.cover !== 'roof')
        .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]
      if (floor) world = new CoverLayers(get).draw(world, floor)
    }
    profile = landscapeProfile(world, command('profile', v))
    ink = makeInk(raster(world, boundsOf(world), lookup))
    last = key
    return world
  }
  function point([x, z]) {
    return [origin.x + x * scale, origin.z + z * scale]
  }
  function draw(v, w, h) {
    const px = Math.min(2, devicePixelRatio || 1)
    if (panel.width !== Math.round(w * px) || panel.height !== Math.round(h * px)) {
      panel.width = Math.round(w * px)
      panel.height = Math.round(h * px)
    }
    const c = panel.getContext('2d')
    c.setTransform(px, 0, 0, px, 0, 0)
    c.fillStyle = '#173b35'
    c.fillRect(0, 0, w, h)
    scale = Math.min((w - 24) / ink.b.W, (h - 85) / ink.b.H) * (v.magnify || 1)
    origin = { x: w / 2 - (v.east || 0) * scale, z: h / 2 - 17 - (v.south || 0) * scale }
    drawInk(c, ink, origin, scale, w, h, v.locks)
    function dot(pt, col, r = 4) {
      c.beginPath()
      c.arc(...point(pt), r, 0, Math.PI * 2)
      c.fillStyle = col
      c.strokeStyle = '#193632'
      c.lineWidth = 1.5
      c.fill()
      c.stroke()
    }
    if (v.trail) {
      const p = command(v.trail, v),
        pts = p.points.map((q) => [q.x, q.z])
      const col = ['river', 'lake'].includes(p.tool) ? '#77ffff' : p.tool === 'scatter' ? '#bdff9b' : '#ffda7a'
      c.save()
      c.beginPath()
      c.lineCap = c.lineJoin = 'round'
      if (p.shape === 'area') {
        const [a, b] = pts.map(point)
        c.rect(a[0], a[1], b[0] - a[0], b[1] - a[1])
        c.fillStyle = col + '44'
        c.fill()
      } else {
        for (const pt of pts) c.lineTo(...point(pt))
        c.strokeStyle = col + '66'
        c.lineWidth = p.width * scale
        c.stroke()
      }
      c.strokeStyle = '#193c38'
      c.lineWidth = 3
      c.stroke()
      c.setLineDash([5, 3])
      c.strokeStyle = col
      c.lineWidth = 2
      c.stroke()
      c.restore()
      pts.forEach((pt, j) => dot(pt, j ? col : '#ffffff'))
    }
    if (v.cursor) {
      dot(v.cursor, '#ffffed', 9)
      dot(v.cursor, '#efac4b')
    }
    if (v.profile && profile.length) {
      const levels = profile.map((p) => p.y),
        lo = Math.min(...levels),
        range = Math.max(...levels) - lo || 1
      c.fillStyle = '#113432ed'
      c.fillRect(15, h - 130, w - 30, 65)
      c.strokeStyle = '#abe69a'
      c.lineWidth = 2
      c.beginPath()
      levels.forEach((y, j) =>
        c.lineTo(24 + ((w - 48) * j) / Math.max(1, levels.length - 1), h - 74 - ((y - lo) / range) * 30),
      )
      c.stroke()
      c.font = 'bold 11px sans-serif'
      c.fillStyle = '#f3f3d9'
      c.fillText('Height   ' + lo + ' to ' + Math.max(...levels) + ' grids', 24, h - 114)
    }
  }
  return { set, draw, point }
}
