// The section is purely a presentation of the authorised scene. Keep all
// synthetic faces and doorway symbols out of the terrain and sight indices.
import * as T from './vendor/three.js'

const heights = { full: Infinity, reduced: 1, low: 0.25, foundation: 0.08, hidden: 0 }
const stone = new T.Color('#3b4143')
const post = new T.Color('#ddbb7e')
const shut = new T.Color('#dc7644')
const open = new T.Color('#56ceaa')
const glass = new T.Color('#87cadd')
const border = new T.Color('#252d35')
const angle = Math.PI / 180

// One dynamic draw for all lowered walls and intact sections of rock,
// including large maps. A diagonal grain and a dark reveal distinguish
// section faces from walkable terrain without adding another grid.
export function sectionMesh(scene) {
  let mesh,
    count = 0
  const transform = new T.Matrix4(),
    tint = new T.Color()
  const pieces = []
  const hits = []
  const grow = () => {
    const n = mesh ? mesh.instanceMatrix.count * 2 : 128
    const mat = mesh?.material || new T.MeshLambertMaterial()
    mat.customProgramCacheKey = () => 'tv-section'
    mat.onBeforeCompile = (s) => {
      s.vertexShader =
        'varying vec3 cutPos;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        cutPos = (instanceMatrix * vec4(position, 1.)).xyz;`,
        )
      s.fragmentShader =
        'varying vec3 cutPos;\n' +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        float phase = dot(cutPos, vec3(4.7, 2.8, 3.3));
        float ink = (1. - smoothstep(.09,.20,abs(fract(phase)-.5))) * (1.-smoothstep(.12,.53,fwidth(phase)));
        diffuseColor.rgb *= 1. - .28 * ink;`,
        )
    }
    const m = new T.InstancedMesh(mesh?.geometry || new T.BoxGeometry(), mat, n)
    m.name = 'Camera section'
    m.frustumCulled = false
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    // The mesh is rebuilt in world coordinates, as the camera moves.
    m.setColorAt(0, stone)
    m.instanceColor.setUsage(T.DynamicDrawUsage)
    if (mesh) {
      m.instanceMatrix.array.set(mesh.instanceMatrix.array)
      m.instanceColor.array.set(mesh.instanceColor.array)
      mesh.removeFromParent()
      mesh.dispose()
    }
    scene.add(m)
    mesh = m
  }
  function box(x, y, z, w, h, d, a, colour, id) {
    if (!mesh || count >= mesh.instanceMatrix.count) grow()
    transform.makeRotationY(a)
    const e = transform.elements
    e[0] *= w
    e[2] *= w
    e[5] = h
    e[8] *= d
    e[10] *= d
    transform.setPosition(x, y, z)
    mesh.setMatrixAt(count, transform)
    mesh.setColorAt(count, colour)
    pieces[count++] = id
  }
  function rock(b, y) {
    if (y <= b.base + 0.001) return
    tint.copy(b.surf.color).lerp(stone, 0.32).multiplyScalar(0.55)
    box(b.x, (y + b.base) * 0.5, b.z, 1, y - b.base, 1, 0, tint)
  }
  // Only render surfaces that the original mesh culled as fully internal.
  function seam(b, side, y, hi) {
    if (hi <= y + 0.001) return
    const dx = [0, 1, 0, -1][side],
      dz = [-1, 0, 1, 0][side]
    tint.copy(b.surf.color).lerp(stone, 0.38).multiplyScalar(0.58)
    box(b.x - dx * 0.499, (y + hi) * 0.5, b.z - dz * 0.499, dx ? 0.001 : 1, hi - y, dz ? 0.001 : 1, 0, tint)
  }
  function wall(i, p, s, h, definition) {
    if (!(h > 0)) return
    const a = (i.rot || 0) * angle
    const X = s * Math.cos(a),
      Z = s * Math.sin(a)
    const piece = (x, z, width, depth, height, colour, y = 0, yaw = 0) =>
      box(
        p.x + x * X + z * Z,
        p.y + y + height * 0.5,
        p.z + z * X - x * Z,
        s * width,
        height,
        s * depth,
        a + yaw,
        colour,
        i.id,
      )
    const kind = definition.shape || i.asset
    const door = /door|gate/.test(kind)
    const window = /window/.test(kind)
    const color = i.color || definition.color
    if (typeof color === 'string' && /^#[0-9A-F]{6}$/i.test(color)) tint.set(color).lerp(stone, 0.19)
    else tint.copy(stone)
    const lip = Math.min(0.04, h * 0.28)
    if (door || window) {
      // Threshold and jambs are still individually hittable as the original
      // piece. The leaf moves with its actual hinge angle. A closed door
      // crosses the opening and an open one leaves a gap.
      const leaf = -(i.angle ?? (i.open ? 90 : 0)) * angle
      const ledge = window ? glass : Math.abs(leaf) > 0.1 ? open : shut
      piece(0, 0, 0.95, 0.2, lip, border)
      for (const k of [-0.46, 0.46]) {
        piece(k, 0, 0.09, 0.23, h, tint)
        piece(k, 0, 0.1, 0.24, lip, post, h)
      }
      if (window) piece(0, 0, 0.83, 0.14, h, glass)
      else piece(-0.41 + 0.41 * Math.cos(leaf), -0.41 * Math.sin(leaf), 0.82, 0.13, h, ledge, 0, leaf)
      piece(0, 0, 0.86, 0.19, lip * 0.45, ledge, lip)
    } else {
      piece(0, 0, 1, 0.18, h - lip, tint)
      piece(0, 0, 1, 0.194, lip, border, h - lip)
    }
  }
  function finish() {
    if (!mesh) return
    pieces.length = count
    mesh.visible = count > 0
    mesh.count = count
    if (!count) return
    for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, count * attr.itemSize)
      attr.needsUpdate = true
    }
    mesh.boundingSphere = null
  }
  function cast(ray, out) {
    if (!count || !mesh || !pieces.some(Boolean)) return
    hits.length = 0
    mesh.raycast(ray, hits)
    for (const h of hits) {
      const id = pieces[h.instanceId]
      if (id) out.push({ ...h, pieceId: id, section: true })
    }
  }
  return {
    start() {
      count = 0
    },
    finish,
    cast,
    rock,
    seam,
    wall,
    clear() {
      count = 0
      pieces.length = 0
      hits.length = 0
      if (mesh) {
        mesh.removeFromParent()
        mesh.geometry.dispose()
        mesh.material.dispose()
        mesh.dispose()
        mesh = null
      }
    },
  }
}

export function sectionPolicy(pt, camera, ground, radius, opt, draw, grid) {
  const height = heights[opt.wallHeight] ?? heights.low
  const wide = opt.section === 'full',
    narrow = opt.section === 'focus'
  const dx = camera.x - pt.x,
    dz = camera.z - pt.z
  const span = Math.hypot(dx, dz)
  const ux = dx / (span || 1),
    uz = dz / (span || 1)
  const slope = (camera.y - pt.y) / Math.max(0.01, span)
  // Preserve the complete outline in a plan view. From a shallower
  // angle widen the near side, retaining both side walls and far walls.
  const overhead = span < 0.025 || slope > 4
  const amount = Math.max(0, Math.min(1, (4 - slope) / 3))
  const width = narrow ? 0.72 : 0.72 + amount * radius
  const front = (x, z, top, reach = 0.5) => {
    if (overhead) return false
    const bx = x - pt.x,
      bz = z - pt.z
    const along = bx * ux + bz * uz
    if (along < 0.16 || along > span + reach) return false
    if (wide) return true
    const across = Math.abs(bx * uz - bz * ux)
    if (across > width + reach) return false
    return top >= pt.y + (along - reach - Math.max(0, width - 0.72)) * Math.max(0, slope) - 0.06
  }
  const roof = (x, z, base) => {
    if (base <= ground + 0.32 || camera.y <= base) return false
    const t = Math.min(1, Math.max(0, (base - pt.y) / Math.max(0.1, camera.y - pt.y)))
    const bx = x - pt.x,
      bz = z - pt.z
    const reach = Math.max(0.8, radius * (1 - t) + 0.71)
    return (
      (bx - t * dx) ** 2 + (bz - t * dz) ** 2 < reach ** 2 || (!narrow && bx * bx + bz * bz < radius ** 2)
    )
  }
  // When the opening lifts an upper storey, take its supported contents
  // with it. Flying in this room is distinct from standing upstairs.
  const lifted = new Set()
  function upstairs(pos) {
    if (!grid || !lifted.size || pos.y <= ground + 0.45) return false
    const room = grid.find(pos)
    return !!room && room.lo > ground + 0.45 && lifted.has(room.c.id)
  }
  function piece(item, pos, scale, bounds, definition) {
    if (upstairs(pos)) return true
    if (!definition || (item.role && item.role !== 'object')) return
    const arch = definition.kind === 'wall' || ['fence', 'gate', 'barred-door'].includes(definition.shape)
    const cover = definition.kind === 'roof' || item.cover === 'roof'
    if (!arch && !cover) return
    const y = pos.y,
      top = y + scale * bounds.max.y
    if ((cover || y - ground > 1.15) && roof(pos.x, pos.z, y)) return true
    if (cover || top <= ground + 0.06 || !front(pos.x, pos.z, top, 0.5 * scale)) return false
    if (y - ground > 1.15) return true
    const limit = Math.max(0, height + Math.max(0, ground - y))
    if (limit >= top - y - 0.02) return false
    draw.wall(item, pos, scale, limit, definition)
    return true
  }
  return { ground, wide, narrow, height, roof, front, piece, draw, lifted, upstairs }
}
