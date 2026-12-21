// TableVeil's miniature geometry compiler. Collect the parts of an assembly into
// one indexed mesh and a second mesh only when it has self-lit surfaces.
// UV and normal data are baked in part coordinates, before gear and pose transforms.
import * as T from './vendor/three.js'

const TAU = Math.PI * 2
const shapes = new Map()
const { sin, cos, abs, min, max } = Math

// Vertices along each arris are shared between the face, edge and corner.
// The inset is applied in physical units per part so a long plank has an
// even bevel on its sides and its ends.
function bevelBox() {
  const vertices = [],
    normals = [],
    faces = []
  for (let face = 0; face < 3; face++)
    for (let k = 0; k < 8; k++) {
      const signs = [1, 2, 4].map((bit) => (k & bit ? 1 : -1))
      vertices.push(...signs.map((n) => n * 0.5))
      normals.push(...signs.map((n, axis) => (axis === face ? n : 0)))
    }
  const ix = (n, a) => n * 8 + a
  function tri(a, b, c) {
    const at = (i) =>
      new T.Vector3(...vertices.slice(i * 3, i * 3 + 3))
        .multiplyScalar(0.72)
        .addScaledVector(new T.Vector3(...normals.slice(i * 3, i * 3 + 3)), 0.14)
    const va = at(a),
      vb = at(b),
      vc = at(c)
    if (vb.sub(va).cross(vc.sub(va)).dot(va) > 0) faces.push(a, b, c)
    else faces.push(a, c, b)
  }
  function quad(a, b, c, d) {
    tri(a, b, c)
    tri(c, d, a)
  }
  for (let i = 0; i < 3; i++) {
    let j = (i + 1) % 3,
      k = (i + 2) % 3
    for (let sign of [0, 1 << i])
      quad(ix(i, sign), ix(i, sign | (1 << j)), ix(i, sign | (1 << j) | (1 << k)), ix(i, sign | (1 << k)))
    for (let bits = 0; bits < 8; bits++)
      if (!(bits & (1 << i))) quad(ix(j, bits), ix(j, bits | (1 << i)), ix(k, bits | (1 << i)), ix(k, bits))
  }
  for (let k = 0; k < 8; k++) tri(ix(0, k), ix(1, k), ix(2, k))
  return { vertices, normals, faces, bevel: true }
}

// Smooth normals across shared edges of ellipsoids without smoothing the
// boundaries of stones, crystals, clothing, or the caps of cylinders.
function ellipsoid(detail) {
  const geo = new T.IcosahedronGeometry(0.5, detail),
    points = geo.getAttribute('position')
  const vertices = [],
    normals = [],
    faces = [],
    idx = new Map()
  for (let j = 0; j < points.count; j++) {
    const x = points.getX(j),
      y = points.getY(j),
      z = points.getZ(j)
    const k = [x, y, z].map((n) => Math.round(n * 1e5)).join()
    if (!idx.has(k)) {
      idx.set(k, idx.size)
      vertices.push(x, y, z)
      normals.push(2 * x, 2 * y, 2 * z)
    }
    faces.push(idx.get(k))
  }
  return { vertices, normals, faces }
}
function primitive(shape, top, n) {
  const key = shape === 'cylinder' ? shape + ':' + top + ':' + n : shape
  if (shapes.has(key)) return shapes.get(key)
  let g, data
  switch (shape) {
    case 'edge':
      data = bevelBox()
      break
    case 'box':
      g = new T.BoxGeometry()
      break
    case 'torus':
      g = new T.TorusGeometry(0.423, 0.077, 6, 18)
      break
    case 'round':
      data = ellipsoid(1)
      break
    case 'orb':
      data = ellipsoid(3)
      break
    case 'sphere':
      data = ellipsoid(0)
      break
    case 'cone':
      g = new T.ConeGeometry(0.5, 1, 12)
      break
    case 'cylinder':
      g = new T.CylinderGeometry(top, 0.5, 1, n)
      break
    case 'plane':
      g = new T.PlaneGeometry()
      break
    case 'rock':
      g = new T.IcosahedronGeometry(0.5, 1)
      break
    case 'crystal': {
      // Sloped facets down to a long point; keep the hard polish of cut quartz.
      g = new T.LatheGeometry(
        [new T.Vector2(0, -0.5), new T.Vector2(0.47, -0.14), new T.Vector2(0.42, 0.18), new T.Vector2(0, 0.5)],
        6,
      )
      g = g.toNonIndexed()
      g.computeVertexNormals()
      break
    }
    default:
      g = new T.OctahedronGeometry(0.5)
  }
  if (g)
    data = {
      vertices: g.attributes.position.array,
      normals: g.attributes.normal.array,
      faces: g.index?.array || Array.from({ length: g.attributes.position.count }, (_, i) => i),
    }
  if (shapes.size > 220) shapes.clear()
  shapes.set(key, data)
  return data
}

// Four repeating surface finishes in a single texture. A single filtered
// sample in the standard shader supplies wood grain, mineral speckle,
// fabric weave or leaf stipple. No image files or network requests.
let patina
function finishes() {
  if (patina) return patina
  const size = 128,
    pixels = new Uint8Array(size * size * 4)
  let seed = 218
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296 - 0.5
  }
  const channel = (x) => Math.round(min(255, max(0, 127.5 + 127.5 * x)))
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (x + y * size) * 4,
        u = (TAU * x) / size,
        v = (TAU * y) / size
      const phase = 13 * v + 1.67 * sin(u + 2 * v) + 0.39 * sin(3 * u + 5 * v) + 0.4 * sin(4 * v)
      const speckle = rand(),
        stone = 0.26 * sin(4 * u + 3 * v + 1.17 * sin(v * 7)) + 0.22 * cos(5 * u - 7 * v) + 0.2 * sin(u * 14 + v * 13)
      const knot = Math.exp(-55 * (2 - cos(u - 0.91) - cos(v - 4.27)))
      pixels[i] = channel(
        0.43 * sin(phase + 6 * knot) +
          0.24 * cos(phase * 2 + sin(3 * u + v)) +
          0.16 * cos(phase * 3 + 7 * knot) -
          0.7 * knot +
          0.46 * speckle,
      )
      pixels[i + 1] = channel(0.84 * stone + speckle * 0.97 + 0.25 * rand())
      pixels[i + 2] = channel(0.34 * sin(u * 28) + 0.32 * cos(v * 30) + 0.25 * sin(16 * (u + v)) + 0.33 * speckle)
      pixels[i + 3] = channel(
        0.45 * stone +
          0.4 * sin(17 * u + 8 * v + 3 * cos(v * 4 - u * 2)) +
          0.3 * cos(7 * u - 16 * v) +
          0.41 * speckle,
      )
    }
  const tex = new T.DataTexture(pixels, size, size)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return (patina = tex)
}

function finishShader(shader) {
  shader.uniforms.tvPatina = { value: finishes() }
  shader.vertexShader =
    'attribute vec3 tvFinish; varying vec3 tvSurface;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n tvSurface=tvFinish*16.;')
  shader.fragmentShader =
    'uniform sampler2D tvPatina; varying vec3 tvSurface;\n' +
    shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
  #include <color_fragment>
  vec4 pigment = texture2D(tvPatina, tvSurface.xy)-0.5;
  float layer=tvSurface.z;
  float wear=layer<0.5?0.:layer<1.5?pigment.r*.67:layer<2.5?pigment.g*.54:layer<3.5?pigment.b*.31:layer<4.5?pigment.a*.55:pigment.g*.23;
  diffuseColor.rgb*=1.+wear;
 `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
  #include <roughnessmap_fragment>
  if(layer>4.5)roughnessFactor=.4-wear*.4;
 `,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `
  #include <metalnessmap_fragment>
  if(layer>4.5)metalnessFactor=.26;
 `,
      )
}
const palette = new Map()
function paint(c) {
  if (!palette.has(c)) {
    if (palette.size > 1600) palette.clear()
    palette.set(c, new T.Color(typeof c === 'string' && /^#[a-f\d]{6}$/i.test(c) ? c : '#b49573'))
  }
  return palette.get(c)
}
const timber = new Set(
  'tree birch pine oak bamboo cedar palm willow spruce sapling fruit-tree log stump house cottage windmill mill'.split(
    ' ',
  ),
)
const stone = new Set(
  'rock boulder stalagmite arch cairn rubble geode ore spire wall altar monument stone-wall ruin-wall brick-wall tower tomb grave'.split(
    ' ',
  ),
)
const textile = new Set('rug screen couch tent banner canopy sail cloak robes'.split(' '))
const metal = new Set(['#586064', '#dfad56', '#697c85', '#b6c5cb'])
function finish(d, c, C, shape) {
  if (metal.has(c) || (d.kind === 'weapon' && c === d.color) || (d.kind === 'armour' && !textile.has(d.shape)))
    return 5
  const brown = C.r > C.g * 1.32 && C.g > C.b * 1.27 && C.r < 0.7
  if (shape === 'leaf' || (d.kind === 'prop' && C.g > C.r * 1.12 && C.g > C.b * 1.16)) return 4
  if (d.kind === 'part' || d.kind === 'hero' || d.kind === 'pose' || d.kind === 'monster')
    return c === d.color ? 3 : 0
  if (textile.has(d.shape) || d.kind === 'roof') return 3
  if (d.kind === 'light' || d.shape === 'iron-gate') return 5
  if (stone.has(d.shape) || (d.kind === 'wall' && !brown)) return 2
  if (d.kind === 'prop' && brown) return 1
  if (timber.has(d.shape)) return 2
  return d.kind === 'prop' || d.kind === 'wall' ? 3 : 0
}

export function miniatureMesh(root, def, quality) {
  const low = quality === 'low',
    high = quality === 'high',
    actor = def.kind === 'hero' || def.kind === 'pose' || def.kind === 'monster'
  const buffers = [0, 1].map(() => ({ p: [], c: [], n: [], f: [], index: [] }))
  const normal = new T.Matrix3()
  let seed = 0
  function part(shape, c, w, h, d, top = 0.5, n = 8, m, glow) {
    const large = max(abs(w), abs(h), abs(d)),
      small = min(abs(w), abs(h), abs(d))
    const C = paint(c),
      surface = finish(def, c, C, shape)
    const bevel = min(0.026, small * (actor ? 0.17 : 0.093), large * 0.03)
    if (shape === 'box' && !glow && small > (low ? 0.135 : actor ? 0.041 : 0.052) && large > (low ? 0.32 : 0.09))
      shape = 'edge'
    if (shape === 'sphere' && large > (low ? 0.7 : actor ? 0.13 : 0.25)) shape = 'round'
    if (shape === 'round' && large < (low ? 0.71 : 0.11)) shape = 'sphere'
    if (shape === 'orb' && low) shape = 'round'
    if (shape === 'round' && actor && large > (high ? 0.25 : 0.385) && !low) shape = 'orb'
    if (shape === 'leaf') shape = low ? 'sphere' : 'round'
    if (shape === 'rock' && low) shape = 'sphere'
    if (shape === 'crystal' && (low || small < 0.05)) shape = 'octahedron'
    if (shape === 'cylinder' && !low && n >= 7) n = max(n, large > 0.4 ? 13 : 10)
    const g = primitive(shape, top, n)
    const B = buffers[+glow],
      p = g.vertices,
      normals = g.normals,
      e = m.elements,
      nm = normal.getNormalMatrix(m).elements
    const off = B.p.length / 3
    const tx = (seed++ * 0.413) % 1,
      ty = (seed * 0.659) % 1
    const rc = g.bevel ? bevel / w : 0,
      ry = g.bevel ? bevel / h : 0,
      rz = g.bevel ? bevel / d : 0
    for (let i = 0; i < p.length; i += 3) {
      let x = p[i],
        y = p[i + 1],
        z = p[i + 2]
      let a = normals[i],
        b = normals[i + 1],
        k = normals[i + 2]
      if (g.bevel) {
        if (!a) x *= 1 - 2 * rc
        if (!b) y *= 1 - 2 * ry
        if (!k) z *= 1 - 2 * rz
      }
      if (shape === 'rock') {
        const factor = 1 + 0.1 * sin(8 * x + 13 * z + 6 * tx) * cos(9 * y - 4 * x)
        x *= factor
        y *= factor
        z *= factor
      }
      const X = x * e[0] + y * e[4] + z * e[8] + e[12],
        Y = x * e[1] + y * e[5] + z * e[9] + e[13],
        Z = x * e[2] + y * e[6] + z * e[10] + e[14]
      B.p.push(X, Y, Z)
      if (!glow) {
        let nx = a * nm[0] + b * nm[3] + k * nm[6],
          ny = a * nm[1] + b * nm[4] + k * nm[7],
          nz = a * nm[2] + b * nm[5] + k * nm[8]
        const inv = 32767 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1)
        B.n.push(Math.round(nx * inv), Math.round(ny * inv), Math.round(nz * inv))
        if (!low) {
          const dx = x * w,
            dy = y * h,
            dz = z * d
          let u = dx + 0.37 * dz,
            v = dy - 0.47 * dz
          if (g.bevel || shape === 'box') {
            if (abs(b) > 0.8) {
              u = dx
              v = dz
            } else if (abs(a) > 0.8) {
              u = dz
              v = dy
            } else {
              u = dx
              v = dy
            }
            if (surface === 1 && (abs(b) > 0.8 ? d : h) > (abs(a) > 0.8 ? d : w)) {
              const tmp = u
              u = v
              v = tmp
            }
          }
          B.f.push(tx + u * (surface === 1 ? 1.06 : 1.86), ty + v * 1.86, surface)
        }
      }
      // Hand-painted miniature gradient from a cool foot to a warm lit crown.
      const occlusion = glow ? 1 : max(0.69, min(1, 0.72 + Y * 0.87))
      const wash = glow
        ? 1 + 0.28 * y
        : occlusion *
          (0.97 + min(0.11, max(0, Y) * 0.063) + (surface === 4 ? 0.42 : surface === 2 ? 0.18 : 0.114) * y)
      B.c.push(C.r * wash, C.g * wash, C.b * wash * (1 + 0.1 * (1 - occlusion)))
    }
    for (const ix of g.faces) B.index.push(ix + off)
  }

  // Small triangular cloth panels and stretched wing membranes share the
  // same draw buffers as the rest of the miniature.
  function panel(c, pts, m) {
    const B = buffers[0],
      off = B.p.length / 3,
      C = paint(c)
    const points = pts.map((v) => new T.Vector3(...v).applyMatrix4(m))
    const norm = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])).normalize()
    for (const [j, v] of points.entries()) {
      B.p.push(v.x, v.y, v.z)
      const wash = 0.89 + 0.23 * (j % 2)
      B.c.push(C.r * wash, C.g * wash, C.b * wash)
      B.n.push(Math.round(norm.x * 32767), Math.round(norm.y * 32767), Math.round(norm.z * 32767))
      if (!low) B.f.push(v.x + v.z * 0.43, v.y - v.z * 0.37, 3)
      if (j >= 2) B.index.push(off, off + j - 1, off + j)
    }
  }
  function finishMesh() {
    for (let i = 0; i < buffers.length; i++) {
      const b = buffers[i]
      if (!b.p.length) continue
      const g = new T.BufferGeometry()
      g.setIndex(b.index)
      g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3))
      // Compact static attributes. Positions and HDR glow stay full precision.
      if (i) {
        g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3))
      } else {
        const colors = new Uint8Array(b.c.length)
        for (let j = 0; j < colors.length; j++) colors[j] = min(255, Math.round(b.c[j] * 255))
        g.setAttribute('color', new T.BufferAttribute(colors, 3, true))
        g.setAttribute('normal', new T.Int16BufferAttribute(b.n, 3, true))
        if (!low) {
          // Signed texture coordinates range from -16 to 16 in the shader.
          const finish = new Int16Array(b.f.length)
          for (let j = 0; j < finish.length; j++) {
            finish[j] = Math.round(max(-32767, min(32767, b.f[j] * (32767 / 16))))
          }
          g.setAttribute('tvFinish', new T.BufferAttribute(finish, 3, true))
        }
      }
      g.computeBoundingBox()
      g.computeBoundingSphere()
      const options = { vertexColors: true, side: T.DoubleSide }
      const material = i
        ? new T.MeshBasicMaterial(options)
        : low
          ? new T.MeshLambertMaterial(options)
          : new T.MeshStandardMaterial({ ...options, roughness: 0.81, metalness: 0.018 })
      if (!i && !low) material.onBeforeCompile = finishShader
      const mesh = new T.Mesh(g, material)
      mesh.castShadow = mesh.receiveShadow = !i
      mesh.name = def.name || def.id || 'Custom'
      root.add(mesh)
    }
    return root
  }
  return { part, finishMesh, panel }
}
