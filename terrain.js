// TableVeil • Shared terrain, water and particle renderer for TableVeil and Studio.
// Grid centres are integral. The NW-SE diagonal used for picking is also the render diagonal.
import * as T from './vendor/three.js'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const num = (n, fallback = 0) => (Number.isFinite(n) ? n : fallback)
const hash = (x, z, s = 0) => {
  let n = Math.imul(x | 0, 972663749) ^ Math.imul(z | 0, 1442695041) ^ Math.imul(s | 0, 686847427)
  n = Math.imul(n ^ (n >>> 16), 2246822507)
  n = Math.imul(n ^ (n >>> 13), 3266489909)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
const key = (x, z) => x + ',' + z
const corners = [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ],
  sides = ['n', 'e', 's', 'w']
const directions = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
]
const top = (cell, i) => cell.y + num(cell.corners?.[i])
const bottom = (c) => num(c.base, Math.min(-1, c.y - 0.1))
const plane = (c) => num(c.level, c.y + 0.2)
const lerp = (a, b, t) => a + (b - a) * t
const palette = {
  grass: '#80a15c',
  dirt: '#ad895d',
  stone: '#ac9e8a',
  sand: '#e7c88e',
  wood: '#ae7749',
  snow: '#ebf5f3',
  water: '#339997',
  acid: '#b5e340',
  lava: '#ed5a21',
}
const asColor = (raw, fallback) =>
  new T.Color(
    typeof raw === 'string' && /^#([\da-f]{3}|[\da-f]{6})$/i.test(raw)
      ? raw
      : typeof raw === 'number'
        ? raw
        : fallback,
  )
const WATER = 10,
  LAVA = 11,
  ACID = 12
function family(d, id) {
  const s = String(d.shape || d.family || id || d.name || '').toLowerCase()
  if (/lava|magma|molten/.test(s)) return LAVA
  if (/acid|toxic liquid/.test(s)) return ACID
  if (/water|lagoon|river|ocean|lake|stream|pool/.test(s)) return WATER
  if (/pav|slab|brick|tile|cobble|flagstone|masonry/.test(s)) return 4
  if (/plank|wood|timber|deck|floorboard/.test(s)) return 5
  if (/grass|meadow|moss|fern|pasture|lawn|peat|sod|heath|turf|prairie|field/.test(s)) return 1
  if (/soil|sand|mud|dirt|path|earth|gravel|clay|beach|silt|loam/.test(s)) return 2
  if (/stone|rock|granite|ore|basalt|cliff|cave|shale|slate/.test(s)) return 3
  if (/snow|ice|frost/.test(s)) return 6
  if (/rune/.test(s)) return 8
  if (/metal/.test(s)) return 9
  if (/marble/.test(s)) return 13
  if (/straw/.test(s)) return 14
  if (/coral/.test(s)) return 15
  return 7
}

export function heightAt(cell, x = cell.x, z = cell.z) {
  if (!cell.corners) return cell.y
  const u = clamp(x - cell.x + 0.5, 0, 1),
    v = clamp(z - cell.z + 0.5, 0, 1)
  return (
    (1 - Math.max(u, v)) * top(cell, 0) +
    Math.min(u, v) * top(cell, 2) +
    (u > v ? (u - v) * top(cell, 1) : (v - u) * top(cell, 3))
  )
}
function hidden(cell, focus) {
  return focus.w > 0 && cell.y > focus.y + 1.2 && (cell.x - focus.x) ** 2 + (cell.z - focus.z) ** 2 <= focus.w ** 2
}
export function terrainHit(hit) {
  const data = hit?.object?.userData,
    ref = data?.terrainFaces?.[hit.faceIndex]
  if (!ref || hidden(ref.cell, data.focus)) return null
  const { cell, face, liquid } = ref
  return {
    x: cell.x,
    z: cell.z,
    face,
    cell,
    liquid,
    y: liquid ? plane(cell) : heightAt(cell, hit.point.x, hit.point.z),
  }
}

class Batch {
  p = []
  col = []
  meta = []
  info = []
  faces = []
  tri(a, b, c, A, B, C, ref, meta, info) {
    this.p.push(...a, ...b, ...c)
    this.col.push(A.r, A.g, A.b, B.r, B.g, B.b, C.r, C.g, C.b)
    this.meta.push(...meta, ...meta, ...meta)
    this.info.push(...info, ...info, ...info)
    this.faces.push(ref)
  }
  mesh(mat, focus) {
    const g = new T.BufferGeometry()
    for (const [name, buf, size] of [
      ['position', this.p, 3],
      ['color', this.col, 3],
      ['tvCell', this.meta, 3],
      ['tvStyle', this.info, 4],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(buf, size))
    g.computeVertexNormals()
    const mesh = new T.Mesh(g, mat)
    mesh.userData = { terrain: true, terrainFaces: this.faces, focus }
    mesh.receiveShadow = true
    // Reject hidden roof hits at the source, including in raw ray tests.
    const ray = mesh.raycast
    mesh.raycast = function (r, out) {
      if (!focus.w) return ray.call(this, r, out)
      const hits = []
      ray.call(this, r, hits)
      for (const h of hits) if (terrainHit(h)) out.push(h)
    }
    return mesh
  }
}

// Inject colour and coverage only. The host scene's lights, fog, shadows and colour management still apply.
function terrainMaterial(uniforms, liquid) {
  const mat = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    transparent: liquid,
    depthWrite: true,
  })
  mat.customProgramCacheKey = () => (liquid ? 'tv-liquid-3' : 'tv-ground-3')
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    const shared = `
      varying vec3 tvPos;
      varying vec3 tvPivot;
      varying vec4 tvKind;
      uniform vec4 tvFocus;
      uniform float tvClock;
      uniform float tvGrid;
    `
    s.vertexShader =
      'attribute vec3 tvCell;attribute vec4 tvStyle;' +
      shared +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      tvPos=position;tvPivot=tvCell;tvKind=tvStyle;
    `,
      )
    s.fragmentShader =
      shared +
      `
      float tvHash(vec2 p){
        vec3 k=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
        k+=dot(k,k.yzx+33.33);
        return fract((k.x+k.y)*k.z);
      }
      float tvNoise(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(tvHash(i),tvHash(i+vec2(1.,0.)),f.x),
          mix(tvHash(i+vec2(0.,1.)),tvHash(i+vec2(1.)),f.x),f.y);
      }
    ` +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 uvG=tvPos.xz;
      vec2 delta=uvG-tvPivot.xz;
      if(tvFocus.w>0. && tvPivot.y>tvFocus.y+1.2 && distance(tvPivot.xz,tvFocus.xz)<=tvFocus.w) discard;
      float style=floor(abs(tvKind.x)+.5);
      vec2 pix=max(fwidth(uvG),vec2(.0001));
      vec2 edge=(vec2(.5)-abs(delta))/pix;
      float cellLine=1.-smoothstep(.05,1.1,min(edge.x,edge.y));
      float detail=1.-smoothstep(.025,.14,max(pix.x,pix.y));
      ${
        liquid
          ? `
      // A world-space stream pattern follows the painted current. Calm cells pulse in place.
      vec2 stream=tvKind.yz; float rate=length(stream);
      vec2 along=rate<.0001?normalize(vec2(.72,1.)):stream/rate;
      vec2 ripple=vec2(dot(uvG,vec2(-along.y,along.x)),dot(uvG,along)-tvClock*rate*.42);
      float swell=tvNoise(ripple*vec2(3.,1.3)+.11*tvClock);
      float swell2=tvNoise(ripple*vec2(9.,3.)-.17*tvClock);
      float wave=smoothstep(.73,.88,swell2+.18*swell);
      float light=smoothstep(.88,.93,swell2+.1*swell);
      vec4 banks=mod(floor(abs(tvKind.w)/vec4(1.,2.,4.,8.)),2.);
      vec4 gap=vec4(.5+delta.y,.5-delta.x,.5-delta.y,.5+delta.x);
      vec4 foam=banks*(1.-smoothstep(vec4(0.),vec4(.08+.1*swell2),gap));
      float surf=clamp(max(max(foam.x,foam.y),max(foam.z,foam.w))*(.65+.3*swell),0.,1.);
      if(tvKind.x<0.)surf=0.;
      if(style>10.5 && style<11.5){
        float cracks=smoothstep(.21,.3,abs(swell*.66+swell2*.34-.53));
        float crust=smoothstep(.61,.78,swell*.7+swell2*.3);
        diffuseColor.rgb=mix(diffuseColor.rgb*(.47+swell*.82),vec3(.083,.039,.026),crust);
        totalEmissiveRadiance=(vec3(1.,.12,.02)*(.16+.38*swell)+vec3(1.,.55,.045)*cracks)*(1.-crust);
      }else{
        float highlight=clamp(.14*wave+.16*light+.47*surf,0.,.84);
        diffuseColor.rgb=mix(diffuseColor.rgb*(.8+swell*.42),style>11.5?vec3(.94,1.,.32):vec3(.74,.98,1.),highlight);
        totalEmissiveRadiance+=diffuseColor.rgb*(style>11.5?.38:.047)+vec3(.14*light);
      }
      diffuseColor.a=tvKind.w<0.?1.:clamp(fract(tvKind.w)*2.+surf*.14,0.,1.);
      `
          : `
      bool sidewall=tvKind.x<0.;
      vec2 stoneUV=sidewall?vec2(uvG.x+uvG.y,tvPos.y):uvG;
      float fleck=tvHash(floor(stoneUV*vec2(25.,28.)));
      float broad=tvNoise(stoneUV*3.3);
      float paint=(floor(broad*5.)-2.)*.022+(fleck-.5)*detail*.065;
      if(style==4. || style==5.){
        vec2 brick=stoneUV*(style==4.?vec2(2.,3.):vec2(.4,4.));
        brick.x+=floor(brick.y)*.5;
        vec2 rim=abs(fract(brick)-.5);
        float grout=smoothstep(.444,.494,max(rim.x,rim.y));
        paint+=((tvHash(floor(brick))-.5)*.2-grout*.3)*detail;
        if(style==5.)paint+=.05*detail*sin(stoneUV.y*115.+broad*8.);
      }else if(style==8.){
        vec2 mark=abs(fract(stoneUV+.5)-.5);
        float glyph=min(abs(mark.x+mark.y-.33),abs(length(mark)-.33));
        totalEmissiveRadiance=vec3(.34,.11,.55)*(1.-smoothstep(.003,.018,glyph))*detail;
      }else if(style==9.){
        vec2 edge=abs(fract(stoneUV+.5)-.5);
        float stud=1.-smoothstep(.018,.032,length(edge-.42));
        paint+=detail*(.12*sin(dot(stoneUV,vec2(2.,4.)))+.36*stud-.32*smoothstep(.47,.50,max(edge.x,edge.y)));
      }else if(style==13.){
        float vein=abs(sin(dot(stoneUV,vec2(7.,5.))+3.1*broad));
        paint-=.19*detail*(1.-smoothstep(.0,.27,vein));
      }else if(style==14.){
        vec2 fibre=vec2(4.*stoneUV.x+stoneUV.y,31.*stoneUV.y+2.*stoneUV.x);
        paint+=detail*(tvHash(floor(fibre))-.5)*.44;
      }else if(style==15.){
        paint+=.18*detail*cos(15.*tvNoise(stoneUV*5.));
      }else if(sidewall){
        float depth=tvPivot.y-tvPos.y;
        paint+=.052*sin(floor(depth*5.+broad)*4.8);
        if(style==1.)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.31,.18,.085),smoothstep(.06,.16,depth-.07*broad));
        if(style==3.)paint+=.065*(tvHash(floor(stoneUV*vec2(3.,4.)+broad*.12))-.5);
      }else if(style==1.||style==2.){
        paint+=.067*(floor(tvNoise(stoneUV*9.)*3.)-1.);
      }
      diffuseColor.rgb*=1.+paint*(.57+.77*tvKind.w);
      if(tvKind.z>.5 && tvKind.y>tvPos.y)cellLine=0.;
      `
      }
      if(tvKind.x>0.)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.99,.93,.71),tvGrid*.6*cellLine);
    `,
      )
  }
  return mat
}

// Clip each side against all neighbouring occupied intervals. Include the crossing of
// two ramps, so opposite slopes meet in a triangle instead of leaving a gap.
function visibleBands(a, b, floor, adj, i, render) {
  const L = (p, t) => lerp(p[0], p[1], t)
  const own = [a[1], b[1]],
    low = [floor, floor],
    lines = [own, low],
    intervals = []
  for (const n of adj) {
    const nBottom = [n.base, n.base],
      nTop = [n.heights[(i + 3) % 4], n.heights[(i + 2) % 4]]
    if (nBottom[0] >= Math.max(...own) || Math.max(...nTop) <= floor) continue
    intervals.push([nBottom, nTop])
    lines.push(nBottom, nTop)
  }
  const cuts = [0, 1]
  for (let j = 0; j < lines.length; j++)
    for (let k = j + 1; k < lines.length; k++) {
      const u = lines[j][0] - lines[k][0],
        v = lines[j][1] - lines[k][1]
      if (u * v < 0) cuts.push(u / (u - v))
    }
  cuts.sort((a, b) => a - b)
  for (let j = 1; j < cuts.length; j++) {
    const left = cuts[j - 1],
      right = cuts[j],
      m = (left + right) / 2
    if (right - left < 1e-5) continue
    let lower = low
    function draw(limit) {
      const upper = L(limit, m) < L(own, m) ? limit : own
      if (L(lower, m) >= L(upper, m) - 1e-5) return
      const loc = (u, line) => [lerp(a[0], b[0], u), L(line, u), lerp(a[2], b[2], u)]
      render(loc(left, upper), loc(right, upper), loc(right, lower), loc(left, lower))
    }
    for (const [bot, cap] of intervals) {
      draw(bot)
      if (L(cap, m) > L(lower, m)) lower = cap
    }
    draw(own)
  }
}
function projectWater(vertices, h) {
  // Plane / ramp intersection with the exact same diagonal as the solid face.
  const out = []
  for (let i = 0; i < 3; i++) {
    const [x, y, z] = vertices[i],
      [X, Y, Z] = vertices[(i + 1) % 3]
    if (y < h) out.push([x, h, z])
    if (y < h !== Y < h) {
      const u = (h - y) / (Y - y)
      out.push([lerp(x, X, u), h, lerp(z, Z, u)])
    }
  }
  return out
}

export function buildTerrain(world, getDef = () => null, options = {}) {
  const group = new T.Group(),
    ground = new Batch(),
    water = new Batch(),
    stacks = new Map(),
    all = [],
    defs = new Map()
  const short = options.quality === 'low',
    large = world.cells.length > 3800
  const uniforms = {
    tvGrid: { value: clamp(num(options.grid, 0.24), 0, 1) },
    tvClock: { value: 0 },
    tvFocus: { value: new T.Vector4(0, 0, 0, 0) },
  }
  const timeSteps = []
  const focus = uniforms.tvFocus.value
  group.name = 'Terrain'
  const definition = (id) => {
    if (defs.has(id)) return defs.get(id)
    const d = getDef(id) || {},
      type = family(d, id),
      color = asColor(d.color, palette[id] || '#908570')
    const obj = {
      id,
      d,
      type,
      color,
      rough: clamp(num(d.roughness, 0.55), 0, 1),
      liquid: d.liquid ?? (type >= WATER && type <= ACID),
    }
    defs.set(id, obj)
    return obj
  }
  let minX = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxZ = -Infinity,
    maxY = -Infinity
  for (const cell of world.cells) {
    const { x, y, z } = cell
    if (![x, y, z].every(Number.isFinite)) continue
    const base = bottom(cell),
      heights = corners.map((_, i) => top(cell, i)),
      surf = definition(cell.faces?.top || cell.mat || 'grass')
    const liquid = cell.liquid ? definition(cell.liquid === true ? 'water' : cell.liquid) : null
    const data = { cell, x, y, z, base, heights, surf, liquid, level: liquid ? plane(cell) : null }
    const k = key(x, z)
    if (!stacks.has(k)) stacks.set(k, [])
    stacks.get(k).push(data)
    all.push(data)
    minX = Math.min(x, minX)
    maxX = Math.max(x, maxX)
    minZ = Math.min(z, minZ)
    maxZ = Math.max(z, maxZ)
    maxY = Math.max(maxY, y)
  }
  for (const stack of stacks.values()) if (stack.length > 1) stack.sort((a, b) => a.base - b.base)
  const at = (x, z) => stacks.get(key(x, z)) || []
  for (const data of all) {
    const { cell, x, y, z, base, heights, surf, liquid, level } = data
    const salt = hash(x, z),
      meta = [x, y, z]
    const points = corners.map(([dx, dz], i) => [x + dx, heights[i], z + dz])
    const near = directions.map(([dx, dz]) => at(x + dx, z + dz))
    const ref = { cell, face: 'top', liquid: false }
    const source = surf.color.clone().multiplyScalar(0.91 + salt * 0.16)
    const edgeStyles = near.map((stack, i) => {
      let closest,
        dist = 1e7,
        waterline
      const mid = (heights[i] + heights[(i + 1) % 4]) * 0.5
      for (const other of stack) {
        const edge = (other.heights[(i + 2) % 4] + other.heights[(i + 3) % 4]) * 0.5,
          delta = Math.abs(mid - edge)
        if (delta < dist) {
          closest = other
          dist = delta
        }
        if (other.liquid && Math.abs(other.level - mid) < 0.45) waterline = other.liquid
      }
      const natural = [1, 2, 3, 6].includes(surf.type)
      const mix = natural && dist < 0.26 && [1, 2, 3, 6].includes(closest.surf.type) && closest.surf.id !== surf.id
      let color = source.clone()
      if (mix) color.lerp(closest.surf.color, 0.43)
      if (waterline) {
        if (waterline.type === LAVA) color.lerp(new T.Color('#6b3722'), 0.44)
        else if (waterline.type === ACID) color.lerp(waterline.color, 0.22)
        else color.multiplyScalar(0.68)
      }
      return { mix: mix || waterline, color }
    })
    // Planks, paved floors and other deliberate hard joins keep their own edge.
    const blended = !short && !large && edgeStyles.some((e) => e.mix)
    const colorAt = (i) => (blended ? edgeStyles[i].color.clone().lerp(edgeStyles[(i + 3) % 4].color, 0.5) : source)
    const surfaceInfo = [
      surf.type,
      liquid ? level : surf.liquid ? Math.max(...heights) + 0.02 : 0,
      liquid || surf.liquid ? 1 : 0,
      surf.rough,
    ]
    if (!blended) {
      for (const [a, b, c] of [
        [0, 2, 1],
        [0, 3, 2],
      ])
        ground.tri(points[a], points[b], points[c], source, source, source, ref, meta, surfaceInfo)
    } else {
      const middle = [x, heightAt(cell, x, z), z]
      const inside = points.map(([X, Y, Z]) => [lerp(X, x, 0.36), lerp(Y, middle[1], 0.36), lerp(Z, z, 0.36)])
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4,
          a = points[i],
          b = points[j],
          c = inside[i],
          d = inside[j]
        ground.tri(a, c, b, colorAt(i), source, colorAt(j), ref, meta, surfaceInfo)
        ground.tri(b, c, d, colorAt(j), source, source, ref, meta, surfaceInfo)
        ground.tri(c, middle, d, source, source, source, ref, meta, surfaceInfo)
      }
    }
    const sideInfo = [-surf.type, 0, 0, 0]
    for (let i = 0; i < 4; i++) {
      const side = sides[i],
        a = points[i],
        b = points[(i + 1) % 4]
      const material = definition(cell.faces?.[side] || cell.mat || surf.id)
      const bright = material.color.clone().multiplyScalar(0.91 + hash(x, z, i + 32) * 0.12),
        dark = bright.clone().multiplyScalar(0.69)
      const hit = { cell, face: side, liquid: false }
      sideInfo[0] = -material.type
      sideInfo[3] = material.rough
      visibleBands(a, b, base, near[i], i, (p, q, r, s) => {
        if (q[1] - r[1] > 0.00001) ground.tri(p, q, r, bright, bright, dark, hit, meta, sideInfo)
        if (p[1] - s[1] > 0.00001) ground.tri(p, r, s, bright, dark, dark, hit, meta, sideInfo)
      })
    }
    // Bottoms of overhangs and map borders remain independently selectable.
    if (!at(x, z).some((n) => n !== data && n.heights.every((h) => h === base))) {
      const pointsB = points.map(([X, Y, Z]) => [X, base, Z])
      const lower = definition(cell.faces?.bottom || cell.mat || surf.id)
      const bottomRef = { cell, face: 'bottom', liquid: false },
        C = lower.color
      for (const [a, b, c] of [
        [0, 1, 2],
        [0, 2, 3],
      ])
        ground.tri(pointsB[a], pointsB[b], pointsB[c], C, C, C, bottomRef, meta, [-lower.type, 0, 0, lower.rough])
    }
    if (liquid || surf.liquid) {
      const d = liquid || surf,
        info = d.d,
        tint = d.color,
        type = d.type >= WATER && d.type <= ACID ? d.type : WATER
      const h = liquid ? level : y + 0.011
      const flow = cell.flow ?? info.flow
      const speed = num(cell.speed, num(info.speed, flow == null ? 0.0 : type === LAVA ? 0.45 : 1))
      const rad = (num(flow) * Math.PI) / 180
      const bank = near.reduce(
        (m, stack, i) =>
          stack.some(
            (n) =>
              (n.liquid?.type === type && Math.abs(n.level - h) < 0.07) ||
              (n.surf.type === type && Math.abs(n.y - h) < 0.07),
          )
            ? m
            : m + (1 << i),
        0,
      )
      const alpha = clamp(num(info.opacity, type === WATER ? 0.8 : 0.95), 0.025, 1)
      const params = [type, speed * Math.sin(rad), speed * Math.cos(rad), bank + alpha * 0.5]
      const hit = { cell, face: 'top', liquid: !!liquid }
      for (const [a, b, c] of [
        [0, 2, 1],
        [0, 3, 2],
      ]) {
        const clipped = liquid
          ? projectWater([points[a], points[b], points[c]], h)
          : [points[a], points[b], points[c]].map(([X, Y, Z]) => [X, Y + 0.011, Z])
        for (let j = 1; j < clipped.length - 1; j++)
          water.tri(clipped[0], clipped[j], clipped[j + 1], tint, tint, tint, hit, meta, params)
      }
      if (liquid)
        for (let i = 0; i < 4; i++) {
          if (!(bank & (1 << i))) continue
          const a = points[i],
            b = points[(i + 1) % 4]
          const floorH = Math.max(
            Math.min(a[1], b[1]),
            ...near[i].filter((n) => n.level != null && n.level < h).map((n) => n.level),
          )
          if (floorH >= h) continue
          visibleBands([a[0], h, a[2]], [b[0], h, b[2]], floorH, near[i], i, (p, q, r, s) => {
            const param = [-type, 0, 1, -1]
            water.tri(p, q, r, tint, tint, tint, hit, meta, param)
            water.tri(p, r, s, tint, tint, tint, hit, meta, param)
          })
        }
    }
    // Tiny triangular tufts, flowers and pebbles share the same terrain draw call.
    if (!short && !large && !liquid && (surf.type === 1 || surf.type === 2) && salt > 0.29) {
      const count = surf.type === 1 ? 1 + Math.floor(hash(x, z, 6) * 3) : 1
      for (let j = 0; j < count; j++) {
        const X = x + 0.79 * (hash(x, z, 21 + j) - 0.5),
          Z = z + 0.79 * (hash(x, z, 31 + j) - 0.5),
          Y = heightAt(cell, X, Z)
        const seed = hash(x, z, 42 + j),
          length = 0.055 + 0.096 * seed
        const blade = surf.type === 1
        const ca = source.clone().multiplyScalar(0.82),
          cc = asColor(surf.d.accent, surf.color).multiplyScalar(blade ? 1.2 : 0.86)
        for (let k = 0; k < (blade ? 3 : 1); k++) {
          const phi = k * 2.1 + seed * 6.28,
            dx = 0.03 * Math.sin(phi),
            dz = 0.03 * Math.cos(phi)
          ground.tri(
            [X - dx, Y - 0.01, Z - dz],
            [X + dx, Y - 0.01, Z + dz],
            [X - dz * 1.55, Y + (blade ? length : 0.036), Z + dx * 1.55],
            ca,
            ca,
            cc,
            ref,
            meta,
            [-7, 0, 0, 0],
          )
        }
        if (blade && seed > 0.88) {
          const petal = asColor(seed > 0.93 ? '#fee496' : '#fffbe0')
          ground.tri(
            [X - 0.04, Y + length - 0.03, Z],
            [X + 0.023, Y + length - 0.02, Z + 0.02],
            [X + 0.02, Y + length + 0.032, Z],
            petal,
            petal,
            petal,
            ref,
            meta,
            [-7, 0, 0, 0],
          )
        }
      }
    }
  }
  if (ground.faces.length) group.add(ground.mesh(terrainMaterial(uniforms, false), focus))
  if (water.faces.length) group.add(water.mesh(terrainMaterial(uniforms, true), focus))
  const extent = all.length ? { minX, minZ, maxX, maxZ, maxY } : { minX: -2, maxX: 2, minZ: -2, maxZ: 2, maxY: 0 }
  addEffects(group, world, getDef, options, timeSteps, extent, at)
  group.userData.animated = water.faces.length > 0 || timeSteps.length > 0
  group.userData.setGrid = (v) => (uniforms.tvGrid.value = clamp(num(v), 0, 1))
  group.userData.setFocus = (pt, radius = 4) => (pt ? focus.set(pt.x, pt.y, pt.z, radius) : focus.set(0, 0, 0, 0))
  group.userData.tick = (t) => {
    uniforms.tvClock.value = t % 4096
    for (const step of timeSteps) step(t)
  }
  return group
}

// One GPU particle batch per effect. Time is the only vertex data that changes.
const effectIndex = {
  rain: 0,
  storm: 0,
  snowfall: 1,
  snow: 1,
  wind: 2,
  fog: 3,
  mist: 3,
  smoke: 4,
  fire: 5,
  embers: 6,
  sparkles: 7,
  bubbles: 8,
  waterfall: 9,
}
const particleVertex = `
 attribute vec4 tvSeed;
 uniform float tvTime;
 uniform float tvHeight;
 uniform float tvSpeed;
 uniform float tvScale;
 uniform float tvWidth;
 uniform float tvFlow;
 uniform float tvPixels;
 uniform int tvType;
 varying float vAlpha;
 varying float vAge;
 varying float vScale;
 void main(){
   float life=tvTime*tvSpeed;
   float phase=fract(tvSeed.x+life*(.78+.45*tvSeed.y));
   vec3 p=position;
   float h=tvHeight;
   float size=tvScale*(.65+.75*tvSeed.z);
   float pulse=.5+.5*sin(life*2.+tvSeed.y*77.);
   vAlpha=smoothstep(0.,.08,phase)*(1.-smoothstep(.7,1.,phase));
   vec2 dir=vec2(sin(tvFlow),cos(tvFlow));
   if(tvType==0||tvType==9){
     p.y+=h*(1.-phase);
     p.xz+=dir*phase*(tvType==0?.25:.06);
   }else if(tvType==1){
     p.y+=h*(1.-phase);
     p.xz+=vec2(cos(tvSeed.z*50.+life*3.),sin(life*5.+tvSeed.y*33.))*.24;
   }else if(tvType==2){
     p.y+=h*(.25+.5*tvSeed.w+.09*sin(phase*7.4));
     p.xz+=dir*(phase-.5)*tvWidth*1.05;
   }else if(tvType==3){
     p.xz+=dir*(phase-.5)*tvWidth*.49;
     p.y+=h*(tvSeed.w*.81+.14*pulse);
     size*=.85+pulse*.7;
   }else if(tvType==4){
     p.xz*=.15+phase*.71;
     p.xz+=dir*phase*phase*.38;
     p.y+=h*phase;
     size*=.55+phase;
   }else if(tvType==5){
     p.xz*=.26*(1.-phase);
     p.x+=.067*tvWidth*sin(phase*6.+tvSeed.y*14.+life*4.);
     p.y+=h*(.045+phase*.87)*(.6+.45*tvSeed.z);
     size*=1.-phase*.6;
   }else if(tvType==6||tvType==8){
     p.xz+=dir*phase*.29;
     p.y+=h*phase;
   }else{
     p.y+=h*(tvSeed.w*.82+.14*phase);
     vAlpha*=pulse;
   }
   vec4 mv=modelViewMatrix*vec4(p,1.);
   gl_Position=projectionMatrix*mv;
   float distanceFactor=projectionMatrix[2][3]==-1.?max(.1,-mv.z):1.;
   float projected=tvPixels*projectionMatrix[1][1]*size/(2.*distanceFactor);
   gl_PointSize=clamp(projected,2.,144.);
   vAlpha*=clamp(projected*.67,0.,1.);
   vScale=gl_PointSize;vAge=phase;
 }
`
const particleFragment = `
 uniform int tvType;
 uniform vec3 tvTint;
 uniform float tvOpacity;
 varying float vAlpha;
 varying float vAge;
 varying float vScale;
 void main(){
   vec2 p=gl_PointCoord.xy*2.-1.;
   float alpha=vAlpha*tvOpacity;
   vec3 tint=tvTint;
   float r=length(p);
   float aa=1./max(vScale,1.);
   if(tvType==0||tvType==9){
     float span=tvType==0?.05:.13;
     alpha*=(1.-smoothstep(span,span+aa*1.45,abs(p.x+p.y*(tvType==0?.15:.025))))*(1.-abs(p.y));
   }else if(tvType==2){
     alpha*=(1.-smoothstep(.02,.04+aa,abs(p.y+.17*p.x)))*(1.-abs(p.x));
   }else if(tvType==3||tvType==4)alpha*=.36*(1.-smoothstep(.05,.98,r));
   else if(tvType==5){
     alpha*=1.-smoothstep(.11,.94,r);
     tint=mix(tvTint*1.35+vec3(.35,.27,.08),tvTint*vec3(.97,.32,.15),vAge);
   }else if(tvType==8)alpha*=1.-smoothstep(.09,.12+aa,abs(r-.72));
   else if(tvType==7)alpha*=(1.-smoothstep(.01,.08+aa,min(abs(p.x),abs(p.y))))*(1.-smoothstep(.1,1.,r));
   else alpha*=1.-smoothstep(.42,.83,r);
   if(alpha<.008)discard;
   gl_FragColor=vec4(tint,alpha);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`
function addEffects(group, world, getDef, options, steps, extent, at) {
  const { minX, minZ, maxX, maxZ, maxY } = extent,
    W = maxX - minX + 1,
    D = maxZ - minZ + 1
  const reduced = options.quality === 'low' || options.reducedMotion
  const roofMap = new Map()
  for (const item of world.items || []) {
    const def = getDef(item.asset, item.pin)
    if (def?.kind === 'roof' || def?.shape === 'house' || def?.shape === 'cottage') {
      const h = item.y + clamp(num(item.scale, 1), 0.05, 20) * (def.kind === 'roof' ? 0.2 : 1.75)
      const k = key(Math.round(item.x), Math.round(item.z))
      roofMap.set(k, Math.max(h, roofMap.get(k) ?? -Infinity))
    }
  }
  function effect(it, def, global, seed) {
    const e = { ...def, ...it },
      kind = e.shape || e.asset,
      scale = clamp(num(it.scale, 1), 0.04, 40)
    const radius = global ? Math.max(W, D) * 0.5 : clamp(num(e.radius, 1), 0.05, 40) * scale
    const h = global ? (kind === 'fog' || kind === 'mist' ? 1.6 : 6) : clamp(num(e.height, 1), 0.05, 50) * scale
    const opacity = clamp(num(e.opacity, 0.85), 0, 1),
      rate = clamp(num(e.speed, 1), 0, 8)
    const intensity = clamp(num(e.density, 0.75), 0, 1)
    const disabled = it.on === false || e.enabled === false || !intensity || !opacity
    if (disabled && (!options.build || global)) return
    const anchor = new T.Group()
    anchor.position.set(it.x, it.y, it.z)
    group.add(anchor)
    if (!global) {
      const target = new T.Mesh(
        new T.SphereGeometry(0.35, 8, 5),
        new T.MeshBasicMaterial({ transparent: true, opacity: 0.32, wireframe: true, depthWrite: false }),
      )
      // Raycaster still sees an invisible target without making an empty draw call.
      target.visible = disabled
      target.position.y = Math.min(h * 0.32, 0.42 * scale)
      target.scale.setScalar(Math.min(scale * 1.8, Math.max(scale, radius)))
      target.name = 'Effect target'
      target.userData = { item: it, itemId: it.id }
      anchor.userData = { item: it, itemId: it.id }
      anchor.add(target)
    }
    if (disabled) return
    if (kind === 'lightning' || kind === 'storm') {
      const boltPos = []
      let X = 0,
        Z = 0,
        Y = h
      for (let j = 1; j <= 12; j++) {
        const x = radius * 0.34 * (hash(j, seed, 2) - 0.5),
          z = radius * 0.34 * (hash(j, seed, 4) - 0.5)
        const y = h * (1 - j / 12)
        boltPos.push(X, Y, Z, x, y, z)
        if (j % 3 === 0) boltPos.push(x, y, z, x + radius * 0.25, y - h * 0.16, z + 0.16)
        X = x
        Y = y
        Z = z
      }
      const line = new T.LineSegments(
        new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(boltPos, 3)),
        new T.LineBasicMaterial({
          color: asColor(e.color, '#dae7ff'),
          transparent: true,
          opacity,
          depthWrite: false,
        }),
      )
      line.raycast = () => {}
      anchor.add(line)
      steps.push((t) => {
        const pulse = t * rate * 0.2
        line.material.opacity = options.reducedMotion ? 0.35 : opacity * Math.exp(-(pulse % 1) * 16)
        if (global) {
          line.position.x = (hash(seed, Math.floor(pulse)) - 0.5) * W * 0.7
          line.position.z = (hash(seed, Math.floor(pulse), 13) - 0.5) * D * 0.7
        }
      })
      if (kind === 'lightning') return
    }
    const type = effectIndex[kind] ?? 7
    const count = Math.ceil(
      (global ? Math.min(3600, W * D * (type === 3 ? 0.76 : 4.8)) : type === 9 ? 108 : 56) *
        intensity *
        (reduced ? 0.44 : 1),
    )
    const positions = [],
      seeds = []
    for (let i = 0; i < count; i++) {
      const theta = hash(seed, i, 1) * Math.PI * 2,
        dist = Math.sqrt(hash(seed, i, 2)) * radius
      let x = dist * Math.cos(theta),
        z = dist * Math.sin(theta),
        y = 0
      if (global) {
        x = (hash(seed, i, 1) - 0.5) * W
        z = (hash(seed, i, 2) - 0.5) * D
        const X = Math.round(x + it.x),
          Z = Math.round(z + it.z)
        const stack = at(X, Z),
          c = stack[stack.length - 1]
        if (!c) continue
        y = Math.max(roofMap.get(key(X, Z)) ?? -Infinity, c.level ?? c.y)
      } else if (type === 9) {
        const angle = (num(e.rot) * Math.PI) / 180
        x = (hash(seed, i, 1) - 0.5) * radius
        z = -Math.sin(angle) * x
        x *= Math.cos(angle)
      }
      positions.push(x, y, z)
      seeds.push(hash(seed, i, 3), hash(seed, i, 4), hash(seed, i, 5), hash(seed, i, 6))
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('tvSeed', new T.Float32BufferAttribute(seeds, 4))
    const tint = [
      '#bbdef5',
      '#f1f5fc',
      '#fff2ca',
      '#bfd8d0',
      '#797475',
      '#ff992b',
      '#ffac6a',
      '#fce29b',
      '#b8e2ff',
      '#9cd8eb',
    ][type]
    const size = [0.36, 0.099, 0.57, 2, 1.1, 0.54, 0.052, 0.22, 0.19, 0.47][type]
    const speed = [1.25, 0.4, 0.48, 0.105, 0.31, 1.02, 0.88, 0.7, 0.55, 1.7][type]
    const uniforms = {
      tvTime: { value: 0 },
      tvType: { value: type },
      tvPixels: { value: 720 },
      tvHeight: { value: h },
      tvTint: { value: asColor(e.color, tint) },
      tvOpacity: { value: opacity },
      tvFlow: { value: (num(e.flow, num(e.rot, 0)) * Math.PI) / 180 },
      tvWidth: { value: global ? radius * 0.3 : radius },
      tvSpeed: { value: speed * rate },
      tvScale: { value: size * scale },
    }
    const particles = new T.Points(
      geometry,
      new T.ShaderMaterial({
        uniforms,
        vertexShader: particleVertex,
        fragmentShader: particleFragment,
        transparent: true,
        depthWrite: false,
        blending: [6, 7].includes(type) ? T.AdditiveBlending : T.NormalBlending,
      }),
    )
    particles.renderOrder = 4
    particles.onBeforeRender = (renderer) => {
      uniforms.tvPixels.value = renderer.domElement.height || 720
    }
    particles.raycast = () => {}
    particles.frustumCulled = false
    anchor.add(particles)
    steps.push((t) => {
      uniforms.tvTime.value = options.reducedMotion ? 0.5 : t % 4096
    })
  }
  let idx = 0
  for (const item of world.items || []) {
    const d = getDef(item.asset, item.pin)
    if (d?.kind === 'effect') effect(item, d, false, ++idx)
  }
  const weather = world.weather
  if (weather && weather !== 'clear' && world.cells.length) {
    effect(
      { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, y: 0, asset: weather, shape: weather, on: true },
      getDef(weather) || {},
      true,
      5000,
    )
  }
}

export function previewGround(def, instance = {}) {
  const d = { ...def, ...instance },
    cells = [],
    items = []
  const isEffect = d.kind === 'effect',
    type = family(d, d.id),
    liquid = d.liquid ?? (type >= WATER && type <= ACID)
  const name = d.id || 'preview'
  for (let z = -1; z <= 1; z++)
    for (let x = -1; x <= 1; x++) {
      const cell = { x, z, y: 0, base: -0.27, mat: isEffect ? 'stone' : name }
      if (!isEffect && liquid)
        Object.assign(cell, { mat: 'sand', liquid: name, y: -0.21, level: 0, flow: num(d.flow) })
      cells.push(cell)
    }
  if (isEffect) items.push({ id: 'preview', asset: name, x: 0, z: 0, y: 0.02, scale: 1, ...instance })
  return buildTerrain({ cells, items }, (id) => (id === name ? d : null), { grid: 0.18, quality: 'high' })
}
