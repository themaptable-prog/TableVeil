// A disposable top-surface preview. Work from the editor's filtered raster so
// inspecting a distant district never loads another full 3D scene or actor.
import * as T from './vendor/three.js'
import { OrbitControls } from './vendor/orbit.js'
import { icon } from './icons.js'
import { tintFor } from './cartography.js'

const { min, max, round, ceil, abs } = Math
const clamp = (v, a, b) => max(a, min(b, v))
const fmt = (n) => Number(n).toLocaleString('en-AU', { maximumFractionDigits: 2 })
const missing = -99999
const altitude = (c) => (c.openTop ? (c.base ?? c.y) : c.liquid ? (c.level ?? c.y) : c.y)

// Limit the crop as well as the mesh. Even a million-square atlas needs
// only a few megabytes of texture memory, and a zoomed detail uses less.
function crop(ink, centre, span) {
  const { x0, z0, W, H } = ink.b
  const size = max(8, ceil((span || W) * 1.15))
  const w = min(W, size),
    h = min(H, size)
  return {
    x: clamp(round(centre.x - (w - 1) / 2), x0, x0 + W - w),
    z: clamp(round(centre.z - (h - 1) / 2), z0, z0 + H - h),
    w,
    h,
  }
}

function reliefData(ink, ops, area) {
  const { x, z, w, h } = area,
    { x0, z0, W } = ink.b
  const pixels = document.createElement('canvas')
  pixels.width = w
  pixels.height = h
  const ctx = pixels.getContext('2d')
  ctx.drawImage(ink.canvas, x - x0, z - z0, w, h, 0, 0, w, h)
  const heights = new Float32Array(w * h)
  for (let j = 0; j < h; j++) {
    const start = (z - z0 + j) * W + x - x0
    heights.set(ink.h.subarray(start, start + w), j * w)
  }
  const here = (c) => c && round(c.x) >= x && round(c.x) < x + w && round(c.z) >= z && round(c.z) < z + h
  const cell = (c) => (round(c.z) - z) * w + round(c.x) - x
  const paint = (k, color) => {
    ctx.fillStyle = color
    ctx.fillRect(k % w, Math.floor(k / w), 1, 1)
  }
  // Clear the old visible face first. Lower storeys stay hidden under an
  // unchanged roof, regardless of the order in which edits arrived.
  for (const { bucket, old, next } of ops) {
    if (!here(old)) continue
    const k = cell(old)
    if (bucket === 'cells' && abs(heights[k] - altitude(old)) < 0.001) {
      heights[k] = missing
      ctx.clearRect(k % w, Math.floor(k / w), 1, 1)
    } else if (bucket === 'items' && (!next || old.x !== next.x || old.z !== next.z)) paint(k, '#b6a577')
  }
  for (const { bucket, next: c } of ops) {
    if (bucket !== 'cells' || !here(c)) continue
    const i = cell(c),
      y = altitude(c)
    if (y < heights[i] && !c.openTop) continue
    heights[i] = y
    paint(i, c.building ? '#c17c4d' : tintFor(c))
  }
  for (const { bucket, old, next: i } of ops) {
    if (bucket !== 'items' || !here(i) || i.hidden) continue
    if (old && old.x === i.x && old.z === i.z && old.asset === i.asset && old.color === i.color) continue
    const k = cell(i)
    if (i.y >= heights[k] - 0.4 && heights[k] > missing)
      paint(
        k,
        i.role === 'monster' ? '#df835f' : i.building ? '#994a30' : i.color?.startsWith?.('#') ? i.color : '#306846',
      )
  }
  let low = Infinity,
    high = -Infinity
  for (const y of heights)
    if (y > missing) {
      low = min(low, y)
      high = max(high, y)
    }
  if (!Number.isFinite(low)) low = high = 0
  return { pixels, heights, low, high }
}

const css = `
#tvRelief{position:fixed;inset:0;max-width:none;max-height:none;width:100%;height:100%;padding:0;border:0;margin:auto;overflow:hidden;color:#f8f6eb;background:radial-gradient(ellipse at center,#456a59,#153934 66%,#0b2224);font:14px/1.4 DM,sans-serif;user-select:none;--edge:14px}
#tvRelief canvas{width:100%;height:100%;touch-action:none;display:block;cursor:grab}
#tvRelief canvas:active{cursor:grabbing}
#tvRelief header,#tvRelief footer{display:flex;align-items:center;gap:10px;position:absolute;left:calc(var(--edge) + env(safe-area-inset-left));right:calc(var(--edge) + env(safe-area-inset-right));pointer-events:none}
#tvRelief header{top:calc(var(--edge) + env(safe-area-inset-top));text-shadow:0 1px 4px #122b24}
#tvRelief header div{min-width:0}
#tvRelief h2{font:23px/1.25 Veil,serif;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin:0}
#tvRelief small{font-weight:700;font-size:10px;letter-spacing:2px;color:#a2eccd}
#tvRelief footer{bottom:calc(var(--edge) + env(safe-area-inset-bottom));flex-direction:column;text-align:center}
#tvRelief nav,#tvRelief output,#tvRelief header button{border-radius:17px;border:1px solid #cfedd239;background:#0d2929f5;box-shadow:0 5px 17px #04151935,0 1px 0 #fff1 inset}
#tvRelief output{padding:5px 12px;font-size:13px;font-variant-numeric:tabular-nums}
#tvRelief nav{pointer-events:auto;padding:5px;display:flex;align-items:center;justify-content:center;gap:4px;max-width:100%;flex-wrap:wrap}
#tvRelief button{pointer-events:auto;font:700 14px DM,sans-serif;min-height:44px;min-width:44px;padding:0 11px;border:0;display:flex;align-items:center;justify-content:center;gap:6px;border-radius:11px;color:inherit;background:#d9ffe80d;cursor:pointer;white-space:nowrap}
#tvRelief button:hover{background:#375951}
#tvRelief button[aria-pressed=true]{background:#89dfbf;color:#0c3129}
#tvRelief button:focus-visible{outline:2px solid #ffce78}
#tvRelief button[hidden]{display:none}
@media(max-width:560px),(max-height:430px){#tvRelief{--edge:8px}#tvRelief h2{font-size:19px}#tvRelief button{font-size:13px;padding:0 8px}#tvRelief footer{gap:4px}#tvRelief output{font-size:12px}}
`

export function openRelief(ink, ops = [], centre, span, title) {
  if (!ink?.canvas || !ink.h || !ink.b) return
  if (document.getElementById('tvRelief')) return
  const dialog = document.createElement('dialog')
  dialog.id = 'tvRelief'
  dialog.setAttribute('aria-labelledby', 'tvReliefName')
  dialog.innerHTML = `<style>${css}</style><canvas aria-label="Terrain relief"></canvas>
 <header><button type="button" id="trBack">${icon('chevron-left', 17)} Back to World</button><div><small>3D RELIEF</small><h2 id="tvReliefName"></h2></div></header>
 <footer><output aria-live="polite"></output><nav>
 <button type="button" id="trPreview" aria-pressed="true">Preview</button>
 <button type="button" id="trScale" title="Change vertical scale"></button>
 <button type="button" id="trReset" title="Reset camera">${icon('focus', 17)} Reset</button></nav></footer>`
  const el = (s) => dialog.querySelector(s)
  el('h2').textContent = title || 'Terrain'
  document.body.append(dialog)
  dialog.showModal()
  const canvas = el('canvas'),
    hint = el('output')
  el('#trBack').onclick = () => dialog.close()
  let renderer
  try {
    renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  } catch {
    hint.textContent = '3D relief needs an available WebGL canvas. Your sketch is still in World.'
    el('nav').remove()
    dialog.onclose = () => {
      dialog.remove()
      dialog.replaceChildren()
      dialog.onclose = null
    }
    return dialog
  }
  const box = crop(ink, centre, span)
  const { w, h } = box,
    d = max(w, h)
  const before = reliefData(ink, [], box)
  let preview = !!ops?.length
  const after = preview ? reliefData(ink, ops, box) : before
  const lo = min(before.low, after.low),
    hi = max(before.high, after.high),
    mid = (lo + hi) / 2
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(38, 1, d * 0.001, d * 50)
  const controls = new OrbitControls(camera, canvas)
  controls.minDistance = d * 0.045
  controls.maxDistance = d * 9
  controls.maxPolarAngle = Math.PI * 0.487
  controls.screenSpacePanning = false
  const sky = new T.HemisphereLight(0xf6fff6, 0x9ba89b, 1.65),
    sun = new T.DirectionalLight(0xffefd2, 2.12)
  sun.position.set(-0.86, 1.4, -0.68)
  scene.add(sky, sun)
  // Keep the maximum vertex count below 65k. Recalculate normals only
  // when toggling the proposal or adjusting the relief exaggeration.
  const nx = min(w + 1, 250),
    nz = min(h + 1, 250)
  const surface = new T.PlaneGeometry(w, h, nx, nz)
  surface.rotateX(-Math.PI / 2)
  const texture = new T.CanvasTexture(after.pixels)
  texture.colorSpace = T.SRGBColorSpace
  texture.magFilter = T.NearestFilter
  texture.anisotropy = min(4, renderer.capabilities.getMaxAnisotropy())
  const top = new T.Mesh(
    surface,
    new T.MeshStandardMaterial({ map: texture, roughness: 1, alphaTest: 0.4, side: T.DoubleSide }),
  )
  scene.add(top)
  const rim = []
  for (let x = 0; x < nx; x++) rim.push(x)
  for (let z = 0; z < nz; z++) rim.push(z * (nx + 1) + nx)
  for (let x = nx; x > 0; x--) rim.push(nz * (nx + 1) + x)
  for (let z = nz; z > 0; z--) rim.push(z * (nx + 1))
  const skirt = new T.BufferGeometry(),
    indices = []
  const side = new T.BufferAttribute(new Float32Array(rim.length * 6), 3)
  skirt.setAttribute('position', side)
  for (let j = 0; j < rim.length; j++) {
    const a = j * 2,
      b = (a + 2) % (2 * rim.length)
    indices.push(a, a + 1, b, b, a + 1, b + 1)
  }
  skirt.setIndex(indices)
  scene.add(new T.Mesh(skirt, new T.MeshLambertMaterial({ color: 0x78654e, side: T.DoubleSide, flatShading: true })))
  const marker = new T.Mesh(
    new T.SphereGeometry(0.01, 16, 10),
    new T.MeshBasicMaterial({ color: 0xffdb87, depthTest: false }),
  )
  marker.renderOrder = 10
  scene.add(marker)
  let scale = (hi - lo) * 5 < d ? 2 : 1,
    frame = 0,
    closed = false
  function draw() {
    if (closed || frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      if (!closed) renderer.render(scene, camera)
    })
  }
  function elevation(y) {
    return (y - mid) * scale
  }
  function refresh() {
    marker.visible = false
    const data = preview ? after : before
    const pos = surface.attributes.position
    for (let j = 0; j < pos.count; j++) {
      const x = clamp(Math.floor(pos.getX(j) + w / 2), 0, w - 1)
      const z = clamp(Math.floor(pos.getZ(j) + h / 2), 0, h - 1)
      const y = data.heights[z * w + x]
      pos.setY(j, elevation(y > missing ? y : lo))
    }
    rim.forEach((k, j) => {
      side.setXYZ(2 * j, pos.getX(k), pos.getY(k), pos.getZ(k))
      side.setXYZ(2 * j + 1, pos.getX(k), elevation(lo) - d * 0.043, pos.getZ(k))
    })
    texture.image = data.pixels
    texture.needsUpdate = pos.needsUpdate = side.needsUpdate = true
    for (const g of [surface, skirt]) {
      g.computeVertexNormals()
      g.computeBoundingSphere()
    }
    hint.textContent = matchMedia('(pointer: coarse)').matches
      ? 'Drag to orbit · Pinch to zoom · Two fingers to pan · Tap a height'
      : 'Drag to orbit · Scroll to zoom · Right-drag to pan · Click for height'
    el('#trScale').textContent = 'Height ×' + scale
    el('#trPreview').setAttribute('aria-pressed', String(preview))
    el('#trPreview').textContent = preview ? 'Preview' : 'Original'
    draw()
  }
  function reset() {
    const spread = max((hi - lo) * scale, d * 0.02)
    const range =
      max((w + 0.43 * h) / (max(0.1, camera.aspect) * 0.68), (0.65 * h + 0.37 * w + spread) / 0.52) * 1.025
    controls.target.set(0, 0, 0)
    controls.maxDistance = max(d * 9, range * 2.5)
    camera.far = max(d * 50, range * 5)
    camera.updateProjectionMatrix()
    camera.position.set(0.4, 0.86, 1).normalize().multiplyScalar(range)
    controls.update()
    draw()
  }
  function resize() {
    const W = canvas.clientWidth,
      H = canvas.clientHeight
    if (!W || !H) return
    renderer.setPixelRatio(min(window.devicePixelRatio || 1, 1.8, Math.sqrt(2200000 / (W * H))))
    renderer.setSize(W, H, false)
    camera.aspect = W / H
    reset()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  controls.addEventListener('change', draw)
  el('#trPreview').hidden = !preview
  el('#trPreview').onclick = () => {
    preview = !preview
    refresh()
  }
  el('#trScale').onclick = () => {
    scale = scale === 4 ? 1 : scale * 2
    refresh()
    if ((hi - lo) * scale > d * 0.4) reset()
  }
  el('#trReset').onclick = () => {
    marker.visible = false
    reset()
    refresh()
  }
  let start
  canvas.addEventListener('pointerdown', (e) => {
    start = e.isPrimary ? [e.clientX, e.clientY] : null
  })
  canvas.addEventListener('pointerup', (e) => {
    if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5) return
    const b = canvas.getBoundingClientRect()
    const ray = new T.Raycaster()
    ray.setFromCamera(
      { x: ((e.clientX - b.left) / b.width) * 2 - 1, y: 1 - ((e.clientY - b.top) / b.height) * 2 },
      camera,
    )
    const hit = ray.intersectObject(top, false)[0]
    if (!hit) return
    const x = clamp(Math.floor(hit.uv.x * w), 0, w - 1),
      z = clamp(Math.floor((1 - hit.uv.y) * h), 0, h - 1)
    const i = z * w + x,
      y = (preview ? after : before).heights[i]
    if (y <= missing) return
    marker.position.copy(hit.point)
    marker.scale.setScalar(hit.distance * 0.53)
    marker.visible = true
    const dy = after.heights[i] - before.heights[i]
    hint.textContent =
      'X ' +
      (x + box.x) +
      ' · Z ' +
      (z + box.z) +
      ' · Height ' +
      fmt(y) +
      (preview && before.heights[i] > missing && dy ? ' (' + (dy > 0 ? '+' : '') + fmt(dy) + ')' : '')
    draw()
  })
  dialog.onclose = () => {
    closed = true
    cancelAnimationFrame(frame)
    observer.disconnect()
    controls.removeEventListener('change', draw)
    controls.dispose()
    scene.traverse((obj) => {
      obj.geometry?.dispose()
      obj.material?.dispose()
    })
    texture.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    dialog.remove()
    dialog.replaceChildren()
    dialog.onclose = null
  }
  refresh()
  resize()
  return dialog
}
