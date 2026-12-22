// Enterable buildings are authored in local coordinates. The same transformation
// applies to the envelope, material-bearing faces, ramps, furniture and doorways.
import { footprint } from './footprints.js'
const presets = [
  ['cottage', 'Hearthside cottage', 'Village', 5, 5, 1, 'timber-wall', 'planks', 'straw', 'gable'],
  ['farmhouse', 'Farmhouse', 'Village', 7, 7, 2, 'timber-wall', 'planks', 'tiles', 'hip'],
  ['barn', 'Hay barn', 'Village', 7, 9, 2, 'timber-wall', 'wood', 'straw', 'gable'],
  ['mill', 'Watermill', 'Village', 7, 7, 2, 'stone-wall', 'planks', 'slate', 'gable'],
  ['inn', 'Coaching inn', 'Town', 9, 7, 2, 'brick-wall', 'parquet', 'tiles', 'hip'],
  ['shop', 'Bakery', 'Town', 5, 7, 1, 'brick-wall', 'checkers', 'tiles', 'gable'],
  ['smithy', 'Blacksmith', 'Town', 7, 5, 1, 'stone-wall', 'rough-cobbles', 'metal', 'shed'],
  ['stable', 'Stable yard', 'Town', 7, 7, 1, 'timber-wall', 'dirt', 'straw', 'gable'],
  ['townhouse', 'Townhouse', 'City', 5, 7, 3, 'brick-wall', 'parquet', 'slate', 'gable'],
  ['warehouse', 'Warehouse', 'City', 9, 7, 2, 'brick-wall', 'planks', 'metal', 'shed'],
  ['bathhouse', 'Bathhouse', 'City', 7, 7, 1, 'stone-wall', 'mosaic', 'mosaic', 'hip'],
  ['guildhall', 'Guildhall', 'City', 9, 9, 2, 'stone-wall', 'marble', 'dragon-scales', 'hip'],
  ['guardhouse', 'Guardhouse', 'Defences', 5, 5, 1, 'stone-wall', 'paving', 'granite', 'parapet'],
  ['jail', 'Prison cells', 'Defences', 9, 7, 1, 'stone-wall', 'rough-cobbles', 'slate', 'parapet'],
  ['watchtower', 'Watchtower', 'Defences', 5, 5, 3, 'stone-wall', 'planks', 'granite', 'parapet'],
  ['gatehouse', 'Gatehouse', 'Defences', 9, 5, 2, 'stone-wall', 'paving', 'granite', 'parapet'],
  ['shrine', 'Wayside shrine', 'Sanctuary', 5, 7, 1, 'stone-wall', 'carved-marble', 'mosaic', 'hip'],
  ['mage-tower', 'Mage tower', 'Sanctuary', 7, 7, 3, 'brick-wall', 'arcane-inlay', 'starfield', 'spire'],
  ['crypt', 'Burial crypt', 'Underground', 7, 9, 1, 'stone-wall', 'bone-floor', 'soil', 'vault'],
  ['sewer', 'Sewer entrance', 'Underground', 7, 7, 1, 'brick-wall', 'grate-floor', 'soil', 'vault'],
  ['vault', 'Underground vault', 'Underground', 7, 7, 1, 'stone-wall', 'metal', 'soil', 'vault'],
  ['hideout', 'Smugglers’ den', 'Underground', 7, 7, 1, 'timber-wall', 'planks', 'soil', 'vault'],
]
export const plans = presets.map(([id, name, family, width, depth, storeys, wall, floor, roof, profile]) => ({
  id,
  name,
  family,
  width,
  depth,
  storeys,
  wall,
  floor,
  roof,
  profile,
  rev: 1,
}))

const { abs, min, max, round, floor, ceil } = Math
const step = 1.75
const directions = ['n', 'e', 's', 'w']
const offsets = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [0.5, 0.5],
  [-0.5, 0.5],
]
const nameOf = (v) =>
  String(v ?? '')
    .replace(/[<>\x00-\x1f\x7f\u202a-\u202e]/g, '')
    .slice(0, 64)
    .trim()
const sign = (x, z) => x + ',' + z
const hash = (s) => {
  let h = 0x811c9dc5
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return h >>> 0
}
function random(s) {
  let h = hash(s)
  return () => (h = (Math.imul(h, 1664525) + 1013904223) >>> 0) / 4294967296
}
const tag = (cover, storey = 0) => ({ cover, storey, group: cover + storey })

// Furniture coordinates use the front entrance as the centreline. Keep the
// three-square stairwell, the landing and the shared passage free on each floor.
// A list separated by | describes one storey per section, rear first.
const contents = {
  cottage: 'hearth -2 -2; bookshelf 2 -2; bed -2 0; chair 1 0 90; table 2 0 90 .78; planter -1 2; chest 2 2',
  farmhouse:
    'hearth -2 -3; rack 1 -3; shelf 3 -3; bench -3 0 90; table -2 0 90; chair -1 0 90; basket -3 3; barrel 3 3|bed -2 -2; bed -2 2; wardrobe -3 0 90; chest 3 -3; desk 2 3; chair 1 2; rug -1 0',
  barn: 'hay -3 -3; hay -2 -3; hay -3 -2; trough -2 2 90; cart -2 0 90 .8; rack 2.5 -3; basket 2 3; barrel 3 3|sack -2 -2; hay -2 -3; hay 2 3; hay -3 3; hay -2 3; crate 3 3; sack 2 -3',
  mill: 'gear-wheel -3 -2 90 1.28; gear-wheel -3 -1 90 .76; shelf 2 -3; barrel -2 2; sack -3 2; sack -3 3; crate 3 3; trough 3 -2 90|crate -3 -2; sack -3 -3; hay 0 -3 0 .75; chest -3 3; bed -2 2; desk 2 3; stool 2 2',
  inn: 'hearth -4 -3; cask -3 -3; cask -2 -3; bread-counter -2 -1; barrel -4 -2; piano 2 -3; table -2 2 0 .71; chair -3 2 270; chair -1 2 90; stool -2 1; bench 3 3|bed -3 2; bed -3 -2; chest -4 0; desk 2 3; chair 2 2; bed 4 -2; wardrobe 1 -3',
  shop: 'hearth -2 -3; cupboard 2 -3; sack -1 -3; basket 1 -2; bread-counter -1 0; barrel -2 1; rack 2 1 90; planter 2 3',
  smithy:
    'forge -3 -2; anvil -2 0; smith-bellows -3 -1 90; trough 2 -2; ore 3 -1; rack 3 .5 90; barrel -3 2; crate 3 2',
  stable: 'trough -2 -3; hay 3 -3; hay 2 -3; barrel -3 3; rack 2.5 3; sack 2 2',
  townhouse:
    'hearth -2 -3; cupboard 2 -3; chair -1 0 90; table -2 0 90 .75; stool -1 -1; barrel 2 3|bookshelf 2 -3; bench 1 -2; desk -1.5 3 180; chair -2 2; chest 1 3|bed -2 0; wardrobe 2 -3; dresser -1 -3; rug -1 2; chest 2 3',
  warehouse:
    'crate -3 -2; crate -3 -1; crate -2 -2; crate -2 2; sack -3 2; cask 2 -2; cask 3 -2; barrel 3 3; cart 1 2 90 .82|crate -3 -2; crate -3 2; basket 1 -3; cask -1 0; barrel 2 3; barrel 3 3; chest 4 -3',
  bathhouse: 'bench -3 0 90; bench 3 0 270; tub 2 -3; jug -2 -3; planter 3 3; planter -3 3',
  guildhall:
    'throne 0 -4; rug 0 -3; pillar -2 -2 0 .85; pillar 2 -2 0 .85; pillar -2 2 0 .85; pillar 2 2 0 .85; bench -2 0 90; bench 2 0 270; harp -4 -3; banner 3 4 180 .8|banquet-table 0 -3; piano -3 -3; shelf 4 -3; desk 2 3; stool 2 2; bookshelf -3 3',
  guardhouse: 'rack -2 -1 90; desk 1 -2; chair 1 -1; stool 2 2; chest -2 2',
  jail: 'cot -3 -2 90; cot -3 2 90; cot 3 -2 270; cot 3 2 270; stool 0 -3',
  watchtower:
    'rack -1.5 -2; crate -2 2; barrel 2 -2|desk 1 2; chair 1 1; cot 2 -1; shelf -2 -2|telescope -1 -2 180; chest -2 2',
  gatehouse:
    'rack -4 -1 90; cage -3 1; barrel 4 -2; stool -2 2|cask -4 -2; crate -3 -2; crate 3 -2; chest 4 2; telescope 0 2',
  shrine:
    'altar 0 -2; prayer-stones 0 -3; bench -1 0 90; bench 1 0 270; incense -1 -2; censer 1 -2; planter 2 3; planter -2 3',
  'mage-tower':
    'rune-altar -1 -2; bookshelf -3 -3; herb-rack -3 1 90; cauldron -2 2; bottled-venom 3 3; chest 2 -3|alchemy-desk 1 -2; potion-stand 2 2; bookshelf 3 -3; specimen-case -2 3|astrolabe 0 -2; telescope 2 2; bed -2 0; lectern -1 -2; shelf -3 3',
  crypt: 'sarcophagus -2 -2 90; sarcophagus 2 -2 270; altar 0 -4; grave -2 2; grave 2 2; crystal -3 -4',
  sewer: 'water-pump -3 -3; barrel 3 2; crate 2 -3; ore -3 2',
  vault: 'vault 0 -3; chest -2 -2; chest 2 -2; crate -2 2; cage 2 2; brass-idol 3 -3; barrel -3 3',
  hideout: 'cot -3 -2; table 2 -2 90; chair 1 -2 90; rack 2.5 2; chest -3 2; jug -2 0',
}
const palettes = {
  Village: ['#a0673c', '#d19a5d', '#814225', '#ac7951'],
  Town: ['#b07a51', '#bd7550', '#7f5947', '#b4533b'],
  City: ['#b18267', '#b47563', '#835963', '#796166'],
  Defences: ['#827f73', '#88816f', '#7e7a6f', '#797a78'],
  Sanctuary: ['#dfc990', '#897176', '#708f93', '#ae9f7c'],
  Underground: ['#5a6968', '#5f524a', '#6e6e71', '#67766f'],
}
function compile(d, p) {
  const r = d.width >> 1,
    b = d.depth >> 1,
    cells = [],
    items = []
  const voids = d.profile === 'vault',
    damaged = p.finish === 'damaged'
  const rng = random(p.seed + '_' + d.id),
    swatch = palettes[d.family]
  const accent = swatch[floor(rng() * swatch.length)],
    stairs = (l) => (l % 2 ? 1 - r : r - 1)
  const twin = d.id === 'barn' || d.id === 'gatehouse' || d.id === 'warehouse' || d.id === 'stable'
  const inStair = (x, z, l) =>
    abs(z) <= 1 && ((l !== d.storeys - 1 && x === stairs(l)) || (l > 0 && x === stairs(l - 1)))
  let n = 0
  const add = (asset, x, z, y, rot = 0, scale = 1, cover = 'furnishing', storey = 0, more = {}) => {
    items.push({ asset, x, z, y, rot, scale, role: 'object', id: 'f' + n++, ...tag(cover, storey), ...more })
  }
  for (let l = 0; l < d.storeys; l++) {
    const floorY = voids ? -2.5 : l * step
    const wall = (asset, x, z, a = 0, y = floorY, more = {}) => {
      if (damaged && rng() < 0.19 && !['door', 'iron-gate'].includes(asset)) asset = 'ruin-wall'
      const wooden = ['door', 'timber-wall', 'window'].includes(asset)
      const door = ['door', 'iron-gate', 'barred-door', 'secret-bookcase'].includes(asset)
      add(asset, x, z, y, a, 1, 'wall', l, {
        ...(!door && asset === d.wall ? { color: accent } : {}),
        ...(wooden ? { accent: '#573c2d' } : {}),
        ...(door ? { open: false } : {}),
        ...more,
      })
    }
    const exterior = (side, j) => {
      const back = side === 0,
        front = side === 2
      if (l === 0 && (front || (back && d.id === 'gatehouse')) && abs(j) <= (twin ? 1 : 0)) {
        if (voids) return null
        return ['jail', 'gatehouse', 'guardhouse'].includes(d.id) ? 'iron-gate' : 'door'
      }
      if (!voids && abs(j) % 2 === 0 && abs(j) < (side % 2 ? b : r) && d.id !== 'jail' && d.id !== 'barn') {
        return d.family === 'Sanctuary' ? 'stained-glass' : 'window'
      }
      return d.wall
    }
    for (let side = 0; side < 4; side++) {
      const e = side % 2 ? b : r
      for (let j = -e; j <= e; j++) {
        const x = side % 2 ? (side === 1 ? 1 : -1) * (r + 0.5) : j
        const z = side % 2 ? j : (side === 2 ? 1 : -1) * (b + 0.5)
        const asset = exterior(side, j)
        if (!asset) continue
        const centre = side === 2 && j === 0 && l === 0
        wall(asset, x, z, side % 2 ? 90 : 0, floorY, centre ? { name: d.name + ' door' } : {})
      }
    }
    for (let x = -r; x <= r; x++)
      for (let z = -b; z <= b; z++) {
        const entry = voids && x === 0 && z > b - 4
        const shaft = l > 0 && x === stairs(l - 1) && abs(z) <= 1
        if (!shaft) {
          const y = entry ? -0.5 * (1 + b - z) : floorY
          const pool = d.id === 'bathhouse' && abs(x) <= 1 && abs(z) <= 1
          const channel = d.id === 'sewer' && abs(x) === 1 && abs(z) < b
          const wet = pool || channel
          cells.push({
            x,
            z,
            y: wet ? y - 0.875 : y,
            base: l === 0 ? y - 1.25 : y - 0.25,
            mat: wet ? 'mosaic' : entry ? 'stone' : d.floor,
            ...(wet
              ? { liquid: pool ? 'clear-stream' : 'bog-water', level: y - 0.06, speed: pool ? 0 : 0.4, flow: 0 }
              : {}),
            ...tag('floor', l),
          })
        }
        if (l < d.storeys - 1 && x === stairs(l) && abs(z) <= 1) {
          // Three selectable half-height treads and a final quarter step to the landing.
          const y = floorY + (2 - z) * 0.5
          cells.push({ x, z, base: floorY, y, mat: 'wood', faces: { top: 'planks' }, ...tag('stairs', l) })
        }
        if (l !== d.storeys - 1 || entry) continue
        if (damaged && x <= -r + 1 && z <= -b + 2 && rng() < 0.7) continue
        if (voids) {
          cells.push({
            x,
            z,
            y: 0,
            base: floorY + 1.5,
            mat: 'stone',
            faces: { top: 'grass', bottom: 'granite' },
            ...tag('ceiling', l),
          })
        } else {
          const eave = floorY + 1.5
          const height = (u, v) => {
            const w = r + 0.5 - abs(u),
              h = b + 0.5 - abs(v)
            switch (d.profile) {
              case 'gable':
                return w * 0.46
              case 'hip':
                return min(w, h) * 0.55
              case 'spire':
                return min(w, h) * 0.93
              case 'shed':
                return (v + b + 0.5) * 0.135
              default:
                return 0
            }
          }
          const corners = offsets.map(([dx, dz]) => height(x + dx, z + dz))
          const y = eave + 0.19
          cells.push({
            x,
            z,
            y,
            base: eave,
            mat: d.family === 'Defences' ? 'stone' : 'wood',
            faces: { top: d.roof, bottom: 'planks' },
            ...(corners.some((v) => v !== 0) ? { corners } : {}),
            ...tag('roof', l),
          })
        }
      }
    if (l === 0) {
      if (voids) wall(d.id === 'vault' ? 'iron-gate' : 'door', 0, b - 3.5, 0, floorY, { name: d.name + ' door' })
      if (['jail', 'stable', 'gatehouse'].includes(d.id)) {
        for (const s of [-1, 1]) {
          for (let z = -b; z <= b; z++) {
            const opening = abs(z) === b - 1
            wall(
              opening ? (d.id === 'jail' ? 'iron-gate' : 'door') : d.id === 'stable' ? 'railing' : d.wall,
              1.5 * s,
              z,
              90,
            )
          }
          if (d.id !== 'gatehouse')
            for (let x = 2; x <= r; x++) wall(d.id === 'jail' ? 'stone-wall' : 'railing', s * x, 0.5)
        }
      }
      if (d.id === 'mill') {
        // A toothed overshot wheel outside the side wall, visible from the millrace.
        add('gear-wheel', -r - 0.85, 0.4, -0.35, 90, 2.9, 'wall', 0, {
          color: '#74492e',
          accent: '#b88953',
          name: 'Mill wheel',
        })
      }
    }
    if (l > 0 && ['inn', 'townhouse', 'farmhouse'].includes(d.id)) {
      for (let x = -r; x <= r; x++) {
        if (inStair(x, 0, l) || x === stairs(l - 1) + 1) continue
        wall(x === 0 ? 'door' : d.wall, x, 0.5)
      }
    }
    if (!voids && l === d.storeys - 1) {
      const h = floorY + 1.69
      if (d.profile === 'parapet') {
        for (let x = -r; x <= r; x++)
          for (const side of [-1, 1]) add('battlement', x, (b + 0.42) * side, h, 0, 1, 'roof', l)
        for (let z = -b; z <= b; z++)
          for (const side of [-1, 1]) add('battlement', (r + 0.42) * side, z, h, 90, 1, 'roof', l)
      } else if (d.profile === 'spire') {
        add('globe', 0, 0, h + r * 0.93, 0, 1.2, 'roof', l, { lightColor: '#90d9ff', range: 6 })
      } else if (!['stable', 'barn', 'warehouse'].includes(d.id)) {
        add('pillar', -r + 1, -b + 1, h + 0.1, 0, 0.99, 'roof', l, { color: '#825949', name: 'Chimney' })
      }
    }
    if (p.finish === 'shell') continue
    const list = contents[d.id]?.split('|')[l] || ''
    for (const row of list.split(';')) {
      const [asset, a, t, turn = '0', size = '1'] = row.trim().split(/\s+/)
      if (!asset || inStair(+a, +t, l)) continue
      if (damaged && rng() < 0.38) continue
      add(asset, +a, +t, floorY, +turn, +size, 'furnishing', l)
    }
    const light = d.family === 'Sanctuary' ? 'globe' : voids ? 'torch' : 'lantern'
    add(light, voids ? 1 : -1, b - 0.17, floorY + 0.71, 180, 0.6, 'furnishing', l, {
      range: 5,
      intensity: 1.25,
      lightColor: d.family === 'Sanctuary' ? '#afd7fd' : '#ffd689',
    })
    if (damaged) add('rubble', -r, -b, floorY, 0, 0.76, 'furnishing', l)
  }
  return { cells, items }
}

// One lookup table per stroke, reused for every lot. No partially placed houses.
function siteIndex(w, p, get) {
  const occupied = new Set(),
    terrain = new Map(),
    locked = new Set(),
    vegetation = new Map(),
    deleted = new Set()
  const ids = new Set()
  const stats = { buildings: 0, changed: 0, placed: 0, removed: 0, skipped: 0, crossings: 0, message: '' }
  const feature = nameOf(p.feature) || 'district_' + hash(p.seed || 0).toString(36)
  const blocked = (o) =>
    o.protected ||
    o.private ||
    o.hidden ||
    o.invisible ||
    o.building ||
    o.parent ||
    o.role === 'pc' ||
    o.role === 'trap'
  for (const c of w.cells) {
    const k = sign(c.x, c.z)
    if (terrain.has(k) || blocked(c) || c.openTop || c.liquid) locked.add(k)
    terrain.set(k, c)
    ids.add(c.id)
  }
  const carries = new Set(w.items.filter((o) => o.parent).map((o) => o.parent))
  for (const i of w.items) {
    ids.add(i.id)
    const k = sign(round(i.x), round(i.z))
    if (!blocked(i) && !carries.has(i.id) && (p.replace || i.feature === 'wild')) {
      if (!vegetation.has(k)) vegetation.set(k, [])
      vegetation.get(k).push(i.id)
    } else {
      for (const t of footprint(i, get).tiles) locked.add(sign(round(t.x), round(t.z)))
      locked.add(k)
      // Edge-aligned walls bound two cells and both sides must stay protected.
      if (abs(i.x - round(i.x)) > 0.49) locked.add(sign(floor(i.x), round(i.z)))
      if (abs(i.z - round(i.z)) > 0.49) locked.add(sign(round(i.x), floor(i.z)))
    }
  }
  function clear(k) {
    for (const id of vegetation.get(k) || []) deleted.add(id)
  }
  function finish() {
    if (deleted.size) w.items = w.items.filter((i) => !deleted.has(i.id))
    stats.removed = deleted.size
    stats.cells = stats.changed
    stats.items = stats.placed
    return stats
  }
  function identity(key) {
    let id = key,
      version = 0
    while (ids.has(id)) id = key + '_' + (++version).toString(36)
    ids.add(id)
    return id
  }
  const clearSite = (k) => terrain.has(k) && !locked.has(k) && !occupied.has(k)
  return { occupied, terrain, stats, feature, get, finish, clear, identity, clearSite }
}
function transform(rot, mirror) {
  const turn = ((round((+rot || 0) / 90) % 4) + 4) % 4
  const rel = (x, z) => {
    if (mirror) x = -x
    return [
      [x, z],
      [z, -x],
      [-x, -z],
      [-z, x],
    ][turn]
  }
  function angle(deg) {
    return (((turn * 90 + (mirror ? -deg : deg)) % 360) + 360) % 360
  }
  const spin = (list) => {
    const out = []
    for (let i = 0; i < 4; i++) {
      const [x, z] = rel(...offsets[i])
      out[offsets.findIndex(([a, b]) => a === x && b === z)] = list[i]
    }
    return out
  }
  function faces(entry) {
    const out = {}
    for (const [key, mat] of Object.entries(entry)) {
      const j = directions.indexOf(key)
      out[j === -1 ? key : directions[((mirror ? -j : j) - turn + 8) % 4]] = mat
    }
    return out
  }
  return { rel, angle, spin, faces }
}
function put(w, p, site, d, centre) {
  const { occupied, terrain, stats, feature, get, identity, clearSite, clear } = site
  const cx = round(centre.x),
    cz = round(centre.z)
  const origin = terrain.get(sign(cx, cz))
  const fail = (msg) => {
    stats.skipped++
    stats.message = msg
    return false
  }
  if (!origin) return fail('Tap a point on the map.')
  const custom = d.cells && d.items
  const pieces = custom ? d : compile(d, p)
  const { rel, spin, angle, faces } = transform(p.rot, !!p.mirror)
  const land = new Map(),
    turf = new Map()
  for (const c of pieces.cells) {
    const [dx, dz] = rel(c.x, c.z)
    const k = sign(cx + dx, cz + dz)
    if (!clearSite(k))
      return fail(
        'The plan needs a clear, dry ' +
          d.width +
          ' × ' +
          d.depth +
          ' site. Check edges, levels and protected pieces.',
      )
    if (get && (!get(c.mat) || (c.liquid && !get(c.liquid)) || Object.values(c.faces || {}).some((id) => !get(id))))
      return fail('Import the missing terrain designs before placing this plan.')
    if (!land.has(k) || c.y < land.get(k).y) land.set(k, c)
    if (d.profile === 'vault' && c.cover === 'ceiling') {
      const target = terrain.get(k)
      turf.set(k, target.faces?.top || target.mat)
    }
  }
  for (const item of pieces.items) {
    if (get && !get(item.asset, item.pin)) return fail('Missing design · ' + item.asset)
  }
  const building = 'b_' + hash([feature, d.id, cx, cz]).toString(36)
  const dy = Number.isFinite(p.foundation) ? p.foundation : origin.y
  // Authored local group names get a new namespace on every placement.
  const shared = (o) => ({
    building,
    feature,
    storey: o.storey ?? 0,
    group: building + '_' + (o.group || o.cover || 'floor').slice(0, 48),
  })
  let n = 0
  for (const c of pieces.cells) {
    const [dx, dz] = rel(c.x, c.z),
      x = cx + dx,
      z = cz + dz,
      k = sign(x, z)
    const target = terrain.get(k),
      floorBlock = land.get(k) === c
    const row = { ...structuredClone(c), ...shared(c), x, y: c.y + dy, z, base: c.base + dy }
    if (c.level != null) row.level = c.level + dy
    if (c.flow != null) row.flow = angle(c.flow)
    if (c.corners) row.corners = spin(c.corners)
    if (c.faces) row.faces = faces(c.faces)
    if (c.cover === 'ceiling' && d.profile === 'vault') row.faces.top = turf.get(k)
    if (floorBlock) {
      row.id = target.id
      row.base = min(target.base ?? min(-1, target.y - 0.1), row.base)
      if (target.openBottom) row.openBottom = true
      for (const key of Object.keys(target)) delete target[key]
      Object.assign(target, row)
      occupied.add(k)
      clear(k)
    } else {
      row.id = identity(building + '_c' + n++)
      w.cells.push(row)
    }
    stats.changed++
  }
  const map = new Map(pieces.items.map((i) => [i.id, identity(building + '_p' + n++)]))
  for (const i of pieces.items) {
    if (custom && p.finish === 'shell' && !['roof', 'wall', 'stairs', 'ceiling'].includes(i.cover)) continue
    const [dx, dz] = rel(i.x, i.z)
    const row = {
      ...structuredClone(i),
      ...shared(i),
      id: map.get(i.id),
      x: cx + dx,
      y: i.y + dy,
      z: cz + dz,
      rot: angle(i.rot || 0),
    }
    if (i.parent && map.has(i.parent) && p.finish !== 'shell') row.parent = map.get(i.parent)
    else delete row.parent
    w.items.push(row)
    stats.placed++
  }
  stats.buildings++
  stats.message =
    d.name + ' · ' + d.width + ' × ' + d.depth + ' · ' + d.storeys + (d.storeys === 1 ? ' storey' : ' storeys')
  return true
}
export function stampPlan(w, p = {}, get) {
  const site = siteIndex(w, p, get)
  let d =
    typeof p.plan === 'object' && p.plan?.cells
      ? decodePlan(p.plan)
      : plans.find((a) => a.id === (p.plan?.id || p.plan || 'cottage'))
  if (!d) site.stats.message = 'Choose a building plan.'
  else put(w, p, site, d, p.points?.[0] || { x: 0, z: 0 })
  return site.finish()
}

function bounds(points) {
  if (!points?.length) throw Error('Select a site first.')
  const xs = points.map((v) => round(v.x)),
    zs = points.map((v) => round(v.z))
  const x0 = min(...xs),
    x1 = max(...xs),
    z0 = min(...zs),
    z1 = max(...zs)
  const contains = (x, z) => {
    if (x < x0 || x > x1 || z < z0 || z > z1) return false
    if (points.length <= 2) return true
    let inside = false
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i],
        b = points[j]
      if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside
    }
    return inside
  }
  return { x0, x1, z0, z1, width: x1 - x0 + 1, depth: z1 - z0 + 1, contains }
}
const mixes = {
  village: ['cottage', 'farmhouse', 'barn', 'cottage', 'stable', 'shrine', 'mill'],
  town: ['inn', 'shop', 'smithy', 'shop', 'stable', 'townhouse', 'cottage'],
  city: ['townhouse', 'warehouse', 'bathhouse', 'guildhall', 'townhouse', 'shop', 'mage-tower'],
  fortress: ['guardhouse', 'jail', 'watchtower', 'gatehouse', 'smithy', 'watchtower'],
}
export function stampTown(w, p = {}, get) {
  const site = siteIndex(w, p, get)
  const { clearSite, stats, feature, terrain, occupied, clear, identity } = site
  if (!p.points || p.points.length < 2) {
    stats.message = 'Outline the district with at least two points.'
    return site.finish()
  }
  const toWorld = transform(p.rot, false).rel,
    fromWorld = transform(-p.rot, false).rel
  const worldKey = (a, b) => sign(...toWorld(a, b))
  const { x0, x1, z0, z1, width, depth, contains } = bounds(
    p.points.map((v) => {
      const [x, z] = fromWorld(v.x, v.z)
      return { x, z }
    }),
  )
  if (width < 5 || depth < 7) {
    stats.message = 'Outline at least 5 × 7 squares for one building and a lane.'
    return site.finish()
  }
  const mix = mixes[p.district] || mixes.village
  const rng = random(p.seed ?? 1),
    gap = max(1, min(8, round(p.spacing || 2)))
  const b = depth < 17 ? 5 : depth < 24 ? 7 : 9,
    h = width < 13 ? 5 : width < 19 ? 7 : 9
  const roadW = depth < 18 ? 1 : 3,
    verge = depth < 14 ? 0 : 1
  const roadZ = [],
    roadX = []
  const stepX = (h + gap) * 3 + 3,
    rowSpan = roadW + 2 * (b + verge) + gap
  const rows = max(1, floor((depth + gap) / rowSpan))
  const zMid = round((z1 + z0) / 2)
  for (let i = 0; i < rows; i++) roadZ.push(depth < 11 ? z1 : zMid + round((i - (rows - 1) / 2) * rowSpan))
  if (width >= 24) {
    const cols = max(1, floor((width + 2) / stepX))
    for (let i = 0; i < cols; i++) roadX.push(round((x1 + x0) / 2 + (i - (cols - 1) / 2) * stepX))
  }
  const roadMat = p.district === 'village' ? 'dirt' : p.district === 'fortress' ? 'paving' : 'rough-cobbles'
  const streets = new Set()
  const half = roadW >> 1
  const dx = roadX.length ? round(roadX[(roadX.length - 1) >> 1]) : round((x0 + x1) / 2)
  const streetY = terrain.get(worldKey(dx, roadZ[(roadZ.length - 1) >> 1]))?.y ?? 0
  const floorY = (x, z) => round((terrain.get(worldKey(x, z))?.y ?? streetY) * 2) / 2
  // Create the right of way first. Buildings front it and never occupy it.
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      const k = worldKey(x, z)
      if (!clearSite(k) || !contains(x, z)) continue
      const d = min(...roadZ.map((v) => abs(v - z)), ...roadX.map((v) => abs(v - x)))
      if (d > half + verge) continue
      const t = terrain.get(k),
        pavement = d > half
      const y = floorY(x, z)
      t.base = min(t.base ?? -1, y - 0.125)
      t.y = y
      delete t.corners
      delete t.faces
      delete t.pin
      t.mat = pavement ? 'paving' : roadMat
      t.feature = feature
      occupied.add(k)
      streets.add(k)
      clear(k)
      stats.changed++
      if (pavement && p.lights !== false && (x - x0) % 8 === 0 && (z - z0) % 2 === 0) {
        w.items.push({
          asset: 'streetlight',
          x: t.x,
          y,
          z: t.z,
          feature,
          role: 'object',
          scale: 0.84,
          rot: 0,
          id: identity('lamp_' + hash([feature, x, z]).toString(36)),
          range: 3.5,
          intensity: 0.5,
        })
        stats.placed++
      }
    }
  }
  const sections = []
  let left = x0
  for (const x of roadX) {
    sections.push([left, x - half - verge - 1])
    left = x + half + verge + 1
  }
  sections.push([left, x1])
  for (const az of roadZ)
    for (const s of [-1, 1]) {
      const edge = az + s * (half + verge + 1)
      const depthHere = min(b, s === 1 ? z1 - edge + 1 : edge - z0 + 1)
      if (depthHere < 5) continue
      for (const [start, end] of sections) {
        let x = start
        while (x <= end - 4) {
          const stock = mix
            .map((id) => plans.find((v) => v.id === id))
            .filter((d) => d.width <= end - x + 1 && d.depth <= depthHere)
          const d = stock[floor(rng() * stock.length)] || plans[0]
          const cx = x + (d.width >> 1),
            cz = edge + s * (d.depth >> 1)
          if (
            ![
              [x, edge],
              [x + d.width - 1, edge],
              [cx, cz],
              [x, edge + s * (d.depth - 1)],
              [x + d.width - 1, edge + s * (d.depth - 1)],
            ].every(([a, b]) => contains(a, b))
          ) {
            x++
            continue
          }
          const path = worldKey(cx, edge - s)
          if (!streets.has(path)) {
            x++
            continue
          }
          if (
            put(
              w,
              {
                ...p,
                foundation: terrain.get(path).y,
                rot: (+p.rot || 0) + (s === 1 ? 180 : 0),
                mirror: rng() < 0.5,
                seed: hash([p.seed, cx, cz]),
              },
              site,
              d,
              terrain.get(worldKey(cx, cz)) || { x: Infinity, z: Infinity },
            )
          )
            x += d.width + gap
          else x += 2
        }
      }
    }
  stats.message =
    stats.buildings +
    ' enterable ' +
    (stats.buildings === 1 ? 'building' : 'buildings') +
    ' · ' +
    streets.size +
    ' street squares' +
    (stats.skipped ? ' · ' + stats.skipped + ' blocked sites' : '')
  return site.finish()
}

// Portable plans store public geometry only. Keep characters, concealed props,
// private notes, guest IDs and other session metadata out of shared presets.
const simpleFields = ['x', 'y', 'z', 'storey', 'cover', 'group', 'pin']
const terrainFields = simpleFields.concat([
  'mat',
  'base',
  'openTop',
  'openBottom',
  'corners',
  'faces',
  'liquid',
  'flow',
  'speed',
  'level',
])
const objectFields = simpleFields.concat([
  'id',
  'asset',
  'name',
  'rot',
  'scale',
  'socket',
  'parent',
  'color',
  'accent',
  'baseWidth',
  'baseDepth',
  'partPose',
  'on',
  'open',
  'angle',
  'lightColor',
  'spread',
  'intensity',
  'falloff',
  'range',
  'locked',
  'variant',
  'brightness',
  'speed',
  'width',
  'depth',
  'height',
  'density',
  'opacity',
  'radius',
  'direction',
  'power',
  'amount',
  'anchorMode',
  'offsetY',
])
const check = (ok, msg = 'Choose a valid TableVeil building plan.') => {
  if (!ok) throw Error(msg)
}
const cleanId = (value) =>
  typeof value === 'string' &&
  /^[a-zA-Z0-9._:-]{1,96}$/.test(value) &&
  !['__proto__', 'constructor', 'prototype'].includes(value)
const finite = (v) => Number.isFinite(v) && abs(v) < 5000
const select = (o, keys) =>
  Object.fromEntries(keys.filter((k) => Object.hasOwn(o, k) && o[k] != null).map((k) => [k, o[k]]))
const position = (o, cx, cy, cz) => ({ x: o.x - cx, y: o.y - cy, z: o.z - cz })
const isPublic = (o) => !o.private && !o.hidden && !o.invisible
const isObject = (o) => isPublic(o) && (!o.role || o.role === 'object' || o.role === 'important')

export function capturePlan(w, p = {}) {
  const rect = bounds(p.points)
  const { x0, x1, z0, z1, contains, width, depth } = rect
  check(width <= 96 && depth <= 96, 'Choose a plan up to 96 × 96 squares. Use a region backup for larger areas.')
  const selected = w.cells.filter((c) => contains(c.x, c.z) && isPublic(c))
  check(selected.length, 'Choose an area with at least one public block.')
  const cx = round((x0 + x1) / 2),
    cz = round((z0 + z1) / 2)
  const under = new Map()
  for (const c of selected) {
    const k = sign(c.x, c.z)
    if (!under.has(k) || under.get(k) > c.y) under.set(k, c.y)
  }
  const tops = Array.from(under.values()).sort((a, b) => a - b)
  const cy = tops[floor(tops.length / 2)]
  const groups = new Map()
  function classify(o, cover) {
    const storey = o.storey ?? 0
    const key = o.group || o.cover + ':' + storey
    if (!groups.has(key)) groups.set(key, 'g' + groups.size)
    return { cover: o.cover || cover, storey, group: groups.get(key) }
  }
  const cells = selected.map((c) => ({
    ...select(c, terrainFields),
    ...position(c, cx, cy, cz),
    ...classify(c, 'floor'),
    base: (c.base ?? min(-1, c.y - 0.1)) - cy,
    ...(c.liquid ? { level: (c.level ?? c.y + 0.2) - cy } : {}),
  }))
  // Retain an attached exterior wheel or similar trim just beyond its wall
  // only when that particular building is included in full.
  const complete = new Set(selected.map((c) => c.building).filter(Boolean))
  for (const c of w.cells) if (c.building && !contains(c.x, c.z)) complete.delete(c.building)
  const rows = w.items.filter((i) => {
    const margin = i.cover === 'wall' && complete.has(i.building) ? 0.99 : 0.5
    return (
      isObject(i) &&
      i.x >= x0 - margin &&
      i.x <= x1 + margin &&
      i.z >= z0 - margin &&
      i.z <= z1 + margin &&
      [floor(i.x), ceil(i.x)].some((x) => [floor(i.z), ceil(i.z)].some((z) => under.has(sign(x, z))))
    )
  })
  const localIds = new Map(rows.map((o, n) => [o.id, 'p' + n]))
  const items = rows.map((i) => {
    const wall = /^(wall|door|window|railing|iron-gate|.*-wall|portcullis|barred-door|stained-glass)$/.test(i.asset)
    const entry = {
      ...select(i, objectFields),
      ...position(i, cx, cy, cz),
      ...classify(i, wall ? 'wall' : i.asset.endsWith('roof') ? 'roof' : 'furnishing'),
      id: localIds.get(i.id),
    }
    if (localIds.has(i.parent)) entry.parent = localIds.get(i.parent)
    else delete entry.parent
    return entry
  })
  const name = nameOf(p.name) || 'Custom building'
  const id = 'saved-' + hash([name, w.id, cx, cz]).toString(36)
  return decodePlan({ id, rev: max(1, Math.trunc(w.rev || 1)), name, width, depth, cells, items })
}

export function decodePlan(value) {
  if (typeof value === 'string') {
    check(value.length < 6000000, 'Choose a building plan below 6 MB.')
    const envelope = JSON.parse(value)
    check(envelope?.format === 'TableVeil.Plan' && envelope.version === 1)
    value = envelope.plan
  }
  check(value && cleanId(value.id) && Array.isArray(value.cells) && Array.isArray(value.items))
  const { id, width, depth } = value
  check([width, depth].every((v) => Number.isInteger(v) && v > 0 && v <= 96))
  check(value.cells.length > 0 && value.cells.length <= 16000 && value.items.length <= 12000)
  const ids = new Set(),
    columns = new Map()
  let storeys = 1
  function record(v, cell) {
    check(v && typeof v === 'object' && !Array.isArray(v))
    const row = select(v, cell ? terrainFields : objectFields)
    for (const [k, o] of Object.entries(row)) {
      if (k === 'corners') {
        check(Array.isArray(o) && o.length === 4 && o.every(finite))
        row.corners = o.slice()
      } else if (k === 'faces') {
        check(o && typeof o === 'object' && !Array.isArray(o))
        for (const [face, mat] of Object.entries(o))
          check(['n', 'e', 's', 'w', 'top', 'bottom'].includes(face) && cleanId(mat))
        row.faces = { ...o }
      } else if (['name', 'group', 'cover', 'anchorMode', 'partPose'].includes(k))
        check(typeof o === 'string' && nameOf(o) === o)
      else if (['id', 'asset', 'socket', 'parent', 'mat', 'liquid'].includes(k)) check(cleanId(o))
      else if (['color', 'accent', 'lightColor'].includes(k))
        check(typeof o === 'string' && /^#[0-9A-Fa-f]{6}$/.test(o))
      else if (['openTop', 'openBottom', 'open', 'on', 'locked'].includes(k)) check(typeof o === 'boolean')
      else check(finite(o))
    }
    check([row.x, row.y, row.z].every(finite))
    const margin = !cell && row.cover === 'wall' ? 0.99 : 0.5
    check(
      row.x >= -floor(width / 2) - margin &&
        row.x <= ceil(width / 2) - 1 + margin &&
        row.z >= -floor(depth / 2) - margin &&
        row.z <= ceil(depth / 2) - 1 + margin,
    )
    if (row.pin !== undefined) check(Number.isInteger(row.pin) && row.pin > 0)
    if (row.storey !== undefined) {
      check(Number.isInteger(row.storey))
      storeys = max(storeys, row.storey + 1)
    }
    if (!cell) {
      check(cleanId(row.asset) && cleanId(row.id) && !ids.has(row.id))
      ids.add(row.id)
      check(row.scale === undefined || (row.scale > 0.01 && row.scale <= 24))
      for (const k of ['baseWidth', 'baseDepth']) check(row[k] == null || (row[k] >= 0.125 && row[k] <= 32))
      row.role = 'object'
      row.scale ??= 1
      row.rot ??= 0
    } else {
      check(cleanId(row.mat) && Number.isInteger(row.x) && Number.isInteger(row.z) && finite(row.base))
      const corners = row.corners || [0]
      check(row.openBottom || row.openTop || row.base < row.y + min(...corners))
      if (row.liquid) check(!row.openTop && finite(row.level))
      const k = sign(row.x, row.z),
        records = columns.get(k) || []
      records.push([
        row.openBottom ? -Infinity : row.base,
        row.openTop ? Infinity : max(row.y + max(...corners), row.level ?? -Infinity),
      ])
      columns.set(k, records)
    }
    return row
  }
  const cells = value.cells.map((c) => record(c, true)),
    items = value.items.map((i) => record(i, false))
  for (const group of columns.values()) {
    group.sort((a, b) => a[0] - b[0])
    for (let n = 1; n < group.length; n++)
      check(group[n - 1][1] <= group[n][0] + 1e-6, 'This plan contains overlapping blocks.')
  }
  const parents = new Map(items.map((i) => [i.id, i.parent]))
  for (const i of items) {
    let curr = i,
      n = 0
    while (curr.parent) {
      check(++n < 64 && parents.has(curr.parent))
      curr = { parent: parents.get(curr.parent) }
    }
  }
  return {
    id,
    rev: Number.isSafeInteger(value.rev) && value.rev > 0 ? value.rev : 1,
    name: nameOf(value.name) || 'Saved plan',
    family: 'Saved',
    width,
    depth,
    storeys,
    cells,
    items,
  }
}
export function encodePlan(plan) {
  return JSON.stringify({ format: 'TableVeil.Plan', version: 1, plan: decodePlan(plan) })
}
