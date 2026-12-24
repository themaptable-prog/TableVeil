// Dense maps reuse one pair of buffers per appearance. Frustum and cutaway
// checks run before submission, so scenery outside the view has no draw cost.
import * as T from './vendor/three.js'
import { model } from './models.js'

const degrees = Math.PI / 180
const trees = new Set([
  'tree',
  'oak',
  'birch',
  'willow',
  'pine',
  'spruce',
  'cedar',
  'fruit-tree',
  'sapling',
  'palm',
])
const evergreens = new Set(['pine', 'spruce', 'cedar'])
const clumps = new Set([
  'flower',
  'fern',
  'bush',
  'hedge',
  'reed',
  'bamboo',
  'mushroom',
  'rock',
  'boulder',
  'rubble',
  'stump',
  'hay',
  'cairn',
  'crystal',
])

// Silhouettes retain the authored height, colour, spread and position while
// avoiding detailed branch and petal geometry at a handful of pixels per tile.
function grove(d, bounds, colour) {
  const shape = d.shape
  if (d.parts?.length || (!trees.has(shape) && !clumps.has(shape))) return
  const positions = [],
    colors = []
  const size = bounds.getSize(new T.Vector3()),
    center = bounds.getCenter(new T.Vector3())
  const leaf = new T.Color(colour || d.color || '#72914f')
  const bark = new T.Color(shape === 'birch' ? '#d5c3a2' : '#77472c')
  const green = new T.Color('#637d3c')
  const pt = (x, y, z) => [center.x + x * size.x, bounds.min.y + y * size.y, center.z + z * size.z]
  function tri(a, b, c, color, gain) {
    positions.push(...a, ...b, ...c)
    for (const n of [1, 0.95, 1.04]) colors.push(color.r * gain * n, color.g * gain * n, color.b * gain * n)
  }
  function bud(x, z, r, y0, ym, y1, color, n = 5, phase = 0) {
    const A = pt(x, y1, z),
      B = pt(x, y0, z),
      rim = []
    for (let j = 0; j < n; j++) {
      const a = phase + (2 * Math.PI * j) / n
      rim.push(pt(x + r * Math.sin(a), ym + 0.024 * Math.cos(j * 4 + phase), z + r * Math.cos(a)))
    }
    for (let j = 0; j < n; j++) {
      const a = rim[j],
        b = rim[(j + 1) % n]
      tri(a, b, A, color, 0.99 + 0.12 * Math.sin(phase + j))
      tri(b, a, B, color, 0.73 + 0.05 * Math.sin(phase + j))
    }
  }
  if (trees.has(shape)) {
    bud(0, 0, 0.09, 0, 0.09, 0.75, bark, 3)
    if (evergreens.has(shape)) {
      bud(0, 0, 0.5, 0.16, 0.22, 0.77, leaf, 6)
      bud(0, 0, 0.35, 0.42, 0.51, 1, leaf, 5, 0.34)
    } else {
      bud(-0.1, 0.08, 0.4, 0.29, 0.57, 0.95, leaf, 5)
      bud(0.15, -0.11, 0.37, 0.31, 0.64, 1, leaf, 5, 1.73)
      if (shape === 'willow') bud(0.17, 0.24, 0.2, 0.16, 0.58, 0.81, leaf, 4)
    }
  } else if (shape === 'mushroom') {
    bud(0, 0, 0.17, 0, 0.21, 0.78, new T.Color('#e9cf9a'), 4)
    bud(0, 0, 0.5, 0.56, 0.66, 1, leaf)
  } else if (shape === 'flower') {
    bud(0, 0, 0.49, 0, 0.24, 0.68, green)
    const flowers = new T.Color(['#d66f44', '#d8aa3e', '#5a72a9', '#c7abcb'][d.variant % 4 || 0])
    for (let j = 0; j < 3; j++)
      bud(
        Math.sin(2.1 * j) * 0.32,
        Math.cos(2.1 * j) * 0.32,
        0.2,
        0.25,
        0.71 - j * 0.1,
        1 - j * 0.1,
        flowers,
        3,
        j,
      )
  } else if (['fern', 'reed', 'bamboo'].includes(shape)) {
    for (let j = 0; j < 6; j++) {
      let a = j * 1.047,
        x = Math.sin(a),
        z = Math.cos(a)
      tri(
        pt(-z * 0.17, 0, x * 0.17),
        pt(z * 0.17, 0, -x * 0.17),
        pt(x * 0.48, 1 - 0.21 * (j % 3), z * 0.48),
        leaf,
        0.81 + 0.16 * (j % 3),
      )
    }
  } else {
    bud(-0.12, 0, 0.39, 0, 0.38, 1, leaf, 5, 0.31)
    bud(0.19, 0.12, 0.32, 0, 0.34, 0.74, leaf, 4)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return [new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))]
}

const orientation = new T.Quaternion(),
  vertical = new T.Vector3(0, 1, 0),
  uniform = new T.Vector3()
function position(row, p) {
  const a = row.scale
  if (Number.isFinite(p.x)) row.pos.set(p.x, p.y, p.z)
  if (Number.isFinite(p.rot)) row.rot = p.rot
  orientation.setFromAxisAngle(vertical, row.rot * degrees)
  row.matrix.compose(row.pos, orientation, uniform.setScalar(a))
  row.bound.copy(row.group.sphere).applyMatrix4(row.matrix)
}

class Batch {
  constructor(root, parts) {
    this.root = root
    this.parts = parts
    this.draws = []
    this.capacity = 0
  }
  reset(n) {
    if (this.capacity < n) {
      this.clear()
      this.capacity = Math.max(n, Math.ceil(this.capacity * 1.35))
      this.draws = this.parts.map((part) => {
        const m = new T.InstancedMesh(part.geometry, part.material, this.capacity)
        m.instanceMatrix.setUsage(T.DynamicDrawUsage)
        m.frustumCulled = false
        m.receiveShadow = part.receiveShadow
        m.castShadow = part.castShadow
        m.count = 0
        this.root.add(m)
        return m
      })
    }
    this.count = 0
  }
  add(matrix) {
    for (const m of this.draws) m.setMatrixAt(this.count, matrix)
    this.count++
  }
  finish() {
    for (const m of this.draws) {
      m.count = this.count
      m.visible = this.count > 0
      m.instanceMatrix.needsUpdate = true
    }
  }
  clear() {
    for (const m of this.draws) {
      m.removeFromParent()
      m.dispose()
    }
  }
  dispose() {
    this.clear()
    for (const part of this.parts) {
      part.geometry.dispose()
      part.material.dispose()
    }
  }
}

function makeGroup(root, d, instance, resolve, quality) {
  const rendered = model(d, instance, resolve, quality)
  const parts = rendered.children.filter((child) => child.isMesh)
  if (!parts.length) return
  const bounds = new T.Box3()
  for (const part of parts) {
    if (!part.geometry.boundingBox) part.geometry.computeBoundingBox()
    bounds.union(part.geometry.boundingBox)
  }
  const sphere = bounds.getBoundingSphere(new T.Sphere())
  const low = !instance.parts?.length && grove(d, bounds, instance.color)
  return {
    definition: d,
    rows: [],
    sphere,
    bounds,
    near: new Batch(root, parts),
    far: low ? new Batch(root, low) : null,
  }
}

function castRow(row, ray, results) {
  const start = results.length
  if (!ray.ray.intersectsSphere(row.bound)) return false
  if (ray.ray.origin.distanceTo(row.bound.center) - row.bound.radius > ray.far) return false
  for (const part of row.batch.parts) {
    part.matrixWorld.copy(row.matrix)
    part.raycast(ray, results)
  }
  for (let j = start; j < results.length; j++) results[j].pieceId = row.item.id
  return results.length !== start
}

export function district(scene) {
  const root = new T.Group()
  root.name = 'Scenery'
  scene.add(root)
  const groups = new Map(),
    rows = new Map()
  const frustum = new T.Frustum(),
    projection = new T.Matrix4(),
    scratch = []
  function update(items, get, quality, epoch) {
    if (!items.length) visible = detail = 0
    for (const group of groups.values()) group.rows.length = 0
    const old = new Map(rows)
    rows.clear()
    for (const item of items) {
      // Every window, door and prop in a district can be picked separately.
      // Partition and anchor metadata should not multiply identical geometry.
      const {
        id,
        x,
        y,
        z,
        rot,
        scale,
        role,
        name,
        hidden,
        private: secret,
        invisible,
        parent,
        group: coverGroup,
        building,
        storey,
        cover,
        feature,
        protected: preserved,
        anchorMode,
        offsetY,
        ...look
      } = item
      const signature = JSON.stringify([look, quality, epoch])
      let group = groups.get(signature)
      if (!group) {
        const d = get(item.asset, item.pin)
        if (!d) continue
        try {
          group = makeGroup(root, d, item, get, quality)
        } catch (e) {
          console.warn(e)
          continue
        }
        if (!group) continue
        groups.set(signature, group)
      }
      const row = old.get(id) || { matrix: new T.Matrix4(), bound: new T.Sphere(), pos: new T.Vector3() }
      row.group = group
      row.item = item
      row.scale = scale || 1
      row.rot = rot || 0
      row.visible = false
      position(row, item)
      group.rows.push(row)
      rows.set(id, row)
    }
    for (const [key, group] of groups)
      if (!group.rows.length) {
        group.near.dispose()
        group.far?.dispose()
        groups.delete(key)
      }
  }
  let visible = 0,
    detail = 0
  function frame(cam, viewport, opt, cutRay, inWindow, section) {
    if (!groups.size) {
      visible = detail = 0
      return
    }
    cam.updateMatrixWorld()
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    const pixelFocal = cam.fov ? (viewport * 0.5) / Math.tan(cam.fov * degrees * 0.5) : 0
    const fullSize =
      opt.quality === 'ultra' ? 80 : opt.quality === 'high' ? 29 : opt.quality === 'low' ? 55 : 40
    const nearGrid = pixelFocal / fullSize
    visible = detail = 0
    for (const g of groups.values()) {
      g.near.reset(g.rows.length)
      g.far?.reset(g.rows.length)
      for (const row of g.rows) {
        row.visible = false
        if (!frustum.intersectsSphere(row.bound)) continue
        const id = row.item.id
        const d2 = cam.position.distanceToSquared(row.bound.center)
        const chosen = id === opt.selected || id === opt.activePick?.itemId || opt.orderedSet?.has(id)
        const range = nearGrid ? Math.max(9, nearGrid * row.scale * Math.min(1.5, g.sphere.radius * 1.7)) : 0
        row.batch = g.far && !chosen && d2 > range * range ? g.far : g.near
        if (cutRay && !chosen && !opt.shownSet?.has(id) && row.item.role !== 'pc') {
          const clipped = section?.piece(row.item, row.pos, row.scale, g.bounds, g.definition)
          if (clipped) continue
          if (clipped !== false) {
            if (inWindow?.(row.item, row.pos, row.scale, g.bounds)) continue
            scratch.length = 0
            if (castRow(row, cutRay, scratch)) continue
          }
        }
        row.visible = true
        visible++
        if (row.batch === g.near) detail++
        row.batch.add(row.matrix)
      }
      g.near.finish()
      g.far?.finish()
    }
  }
  function cast(ray, hits) {
    for (const row of rows.values()) if (row.visible) castRow(row, ray, hits)
  }
  function transform(id, p) {
    const row = rows.get(id)
    if (row) position(row, p)
  }
  return {
    update,
    frame,
    cast,
    transform,
    visiblePoint(item) {
      const row = rows.get(item.id)
      return row ? (row.visible ? row.pos : null) : item
    },
    stats: () => ({ batched: rows.size, visible, detail, appearances: groups.size }),
  }
}
