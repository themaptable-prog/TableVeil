// The sky is drawn at infinity. Its direction depends only on the viewing ray.
import * as T from './vendor/three.js'

export const lunarDay = (world) => Math.max(1, Math.min(30, Math.round(world.moonDay || 16)))
export const lunarAngle = (world) => ((lunarDay(world) - 1) * 2 * Math.PI) / 30
export const daylight = (world) =>
  world.skyTime ||
  (world.sun <= 0.12 && world.ambient <= 0.22
    ? 'night'
    : world.sunColor?.toLowerCase() === '#ff9854'
      ? 'dusk'
      : 'day')
export const moonNames = [
  'New moon',
  'Waxing crescent',
  'First quarter',
  'Waxing gibbous',
  'Full moon',
  'Waning gibbous',
  'Last quarter',
  'Waning crescent',
]
export const moonName = (world) => moonNames[Math.round((lunarAngle(world) * 4) / Math.PI) % 8]
export function moonPreview(world) {
  const angle = lunarAngle(world)
  const radius = Math.abs(14 * Math.cos(angle)).toFixed(2)
  const arc = Math.cos(angle) < 0 ? 1 : 0
  const disk = 'M0,-14 A14,14 0 0 1 0,14 A' + radius + ',14 0 0 ' + arc + ' 0,-14Z'
  return (
    '<svg aria-hidden="true" width="34" height="34" viewBox="-17 -17 34 34"><circle r="14" fill="#263538"/>' +
    '<path fill="#f4e9c6" transform="scale(' +
    (angle > Math.PI ? -1 : 1) +
    ' 1)" d="' +
    disk +
    '"/></svg>' +
    moonName(world)
  )
}
const waterCache = new WeakMap()
function water(room, resolve) {
  const id = room?.c.liquid
  return !!id && (id === true || id === 'water' || resolve?.(id)?.shape === 'water')
}

// Follow water across shared faces at the same surface height. A dry tile or
// a ceiling below the waterline does not connect to open water above it.
function daylightInWater(grid, room, resolve, epoch) {
  if (!room) return 0
  if (!room.roof) return 1
  if (!water(room, resolve)) return 0
  let record = waterCache.get(grid)
  if (!record || record.epoch !== epoch) {
    record = { epoch, values: new Map() }
    waterCache.set(grid, record)
  }
  const cache = record.values
  if (cache.has(room)) return cache.get(room)
  const queue = [[room, 0]],
    seen = new Set([room])
  let light = 0
  for (let n = 0; n < queue.length; n++) {
    const [here, distance] = queue[n]
    if (!here.roof) {
      light = (1 - distance / 10) ** 2
      break
    }
    if (distance >= 9) continue
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      for (const other of grid.at(here.c.x + dx, here.c.z + dz)) {
        if (
          !seen.has(other) &&
          water(other, resolve) &&
          Math.abs(other.c.level - room.c.level) < 0.3 &&
          Math.min(other.hi, here.hi, room.c.level) > Math.max(other.lo, here.lo) + 0.01
        ) {
          seen.add(other)
          queue.push([other, distance + 1])
        }
      }
    }
  }
  cache.set(room, light)
  return light
}

// Use the camera in the original visible terrain, even when the cutaway
// removes the roof or the selected surface is in another room.
export function environmentAt(world, grid, eye, options, resolve) {
  const time = daylight(world)
  const room = grid.find(eye)
  const wet = water(room, resolve)
  const depth = wet ? Math.max(0, room.c.level - eye.y) : 0
  let kind = ['surface', 'water', 'underground'].includes(options.background) ? options.background : 'auto'
  if (kind === 'auto') {
    const covered = room ? !!room.roof : grid.at(eye.x, eye.z).length > 0
    kind = depth > 0.03 ? 'water' : covered ? 'underground' : 'surface'
  }
  if (kind === 'surface') kind = time === 'night' ? 'night' : 'day'
  const glow =
    kind === 'water' && time !== 'night'
      ? daylightInWater(grid, room, resolve, options.epoch) *
        Math.exp(-depth / 10) *
        (time === 'dusk' ? 0.45 : 1)
      : 0
  return { kind, glow }
}

export function makeHorizon(scene) {
  const uniforms = {
    weights: { value: new T.Vector4(1, 0, 0, 0) },
    source: { value: new T.Vector3() },
    tint: { value: new T.Color() },
    phase: { value: 0 },
    dusk: { value: 0 },
    glow: { value: 0 },
    haze: { value: 0 },
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const material = new T.ShaderMaterial({
    uniforms,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    vertexShader: `
      varying vec3 sight;
      void main() {
        sight = vec3((position.xy + vec2(projectionMatrix[2][0],projectionMatrix[2][1])) /
          vec2(projectionMatrix[0][0],projectionMatrix[1][1]), -1.) * mat3(viewMatrix);
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
    fragmentShader: `
      varying vec3 sight;
      uniform vec4 weights;
      uniform vec3 source, tint;
      uniform float phase, dusk, glow, haze;
      float hash(vec3 p) {
        p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p,p.yxz+33.33);
        return fract((p.x+p.y)*p.z);
      }
      void main() {
        vec3 r=normalize(sight);
        float h=r.y, up=max(h,0.), band=exp(-abs(h)*13.);
        vec3 result=vec3(0.), c;
        if (weights.x + weights.y > 0.) {
          float d=length(r-source);
          if (weights.x > 0.) {
            vec3 rim=mix(vec3(.73,.80,.77),vec3(.91,.63,.44),dusk);
            vec3 blue=mix(vec3(.21,.42,.56),vec3(.18,.24,.39),dusk);
            c=h>=0. ? mix(rim,blue,pow(up,.48)) : mix(rim,vec3(.13,.23,.25),pow(-h,.43));
            c=mix(c,rim,haze*.25);
            c+=tint*exp(-d*17.)*.27;
            c=mix(c,mix(vec3(1.),tint,.32),1.-smoothstep(.020,.024,d));
            result+=weights.x*c;
          }
          if (weights.y > 0.) {
            c=mix(vec3(.019,.038,.079),vec3(.12,.17,.23),band);
            vec3 g=r*112.; vec3 cell=floor(g);
            float seed=hash(cell);
            float star=1.-smoothstep(.07,.22,length(fract(g)-.5));
            c+=vec3(.76,.85,1.)*star*step(.78,seed)*smoothstep(-.01,.15,h)*(1.-haze*.55);
            if (d<.035) {
              vec3 right=normalize(cross(abs(source.y)>.995?vec3(0.,0.,1.):vec3(0.,1.,0.),source));
              vec2 p=vec2(dot(r,right),dot(r,cross(source,right)))/.029;
              float radius=length(p);
              float lit=dot(vec3(p,sqrt(max(0.,1.-dot(p,p)))),vec3(sin(phase),0.,-cos(phase)));
              c=mix(c,mix(vec3(.065,.09,.14),vec3(.89,.90,.81),smoothstep(-.05,.05,lit)),1.-smoothstep(.95,1.,radius));
            }
            result+=weights.y*c;
          }
        }
        if (weights.z > 0.) {
          c=mix(vec3(.022,.031,.044),vec3(.12,.14,.16),exp(-abs(h)*(h>0.?11.:25.)));
          result+=weights.z*c;
        }
        if (weights.w > 0.) {
          float layer=(floor((h+1.)*6.)+smoothstep(.2,.85,fract((h+1.)*6.)))/12.;
          c=mix(vec3(.012,.027,.05),vec3(.048,.103,.13),layer);
          c+=vec3(.13,.34,.34)*glow*pow(max(layer,0.),2.);
          result+=weights.w*c;
        }
        gl_FragColor=vec4(result,1.);
      }`,
  })
  const mesh = new T.Mesh(geo, material)
  mesh.renderOrder = -10000
  mesh.frustumCulled = false
  mesh.raycast = () => {}
  scene.add(mesh)
  const weights = uniforms.weights.value
  const target = new T.Vector4()
  let sceneId,
    kind,
    targetDusk,
    targetGlow,
    blending = false,
    last = 0
  // Mix the current four contributions toward the next environment. A turn
  // back through a doorway mid-fade starts from the colours already visible.
  function set(env, w, light) {
    uniforms.source.value.copy(light.position).normalize()
    uniforms.tint.value.copy(light.color).convertLinearToSRGB()
    uniforms.phase.value = lunarAngle(w)
    uniforms.haze.value = Math.min(1, w.weather === 'fog' ? 1 : w.fog || 0)
    const dusk = daylight(w) === 'dusk' ? 1 : 0
    if (sceneId === w.id && kind === env.kind && dusk === targetDusk && env.glow === targetGlow) return
    kind = env.kind
    target.set(0, 0, 0, 0).setComponent(['day', 'night', 'underground', 'water'].indexOf(kind), 1)
    targetGlow = env.glow
    targetDusk = dusk
    if (!blending) last = performance.now()
    blending = sceneId === w.id && sceneId != null
    sceneId = w.id
    if (!blending) finish()
  }
  function finish() {
    weights.copy(target)
    uniforms.glow.value = targetGlow
    uniforms.dusk.value = targetDusk
    blending = false
  }
  function advance(now, reduced) {
    if (!blending) return false
    const amount = 1 - Math.exp(-Math.max(0, now - last) / (reduced ? 75 : 185))
    last = now
    weights.lerp(target, amount)
    const glow = uniforms.glow,
      dusk = uniforms.dusk
    glow.value += (targetGlow - glow.value) * amount
    dusk.value += (targetDusk - dusk.value) * amount
    if (
      weights.dot(target) > 0.999 &&
      Math.abs(glow.value - targetGlow) + Math.abs(dusk.value - targetDusk) < 0.001
    )
      finish()
    return true
  }
  return { set, advance }
}
