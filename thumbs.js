// Shared GPU preview strip. Only visible catalogue entries need rendering.
import * as T from './vendor/three.js'
import { model } from './models.js'
import { previewGround } from './terrain.js'

const TILE = 168,
  STRIP = 4,
  LIMIT = 256
const cache = new Map()
let studio
const streams = new Map()

function dispose(root) {
  root.removeFromParent()
  root.traverse((o) => {
    o.geometry?.dispose()
    if (o.material) for (const m of [].concat(o.material)) m.dispose()
  })
}

function frame(camera, object, def) {
  const effect = def.kind === 'effect'
  const terrain = def.kind === 'terrain'
  const actor = ['hero', 'pose', 'monster'].includes(def.kind)
  if (def.kind === 'weapon') object.rotation.z = -0.54
  camera.position.set(actor ? 0.39 : 0.69, terrain ? 1.24 : actor ? 0.32 : effect ? 0.6 : 0.67, 1.25)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  object.updateMatrixWorld(true)
  // Measure the projected silhouette instead of framing a rotated world-space box.
  const bounds = new T.Box3(),
    p = new T.Vector3(),
    toView = new T.Matrix4()
  object.traverseVisible((o) => {
    if (!o.geometry) return
    toView.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld)
    const attr = o.geometry.attributes.position
    for (let i = 0; i < attr.count; i++)
      bounds.expandByPoint(p.fromBufferAttribute(attr, i).applyMatrix4(toView))
  })
  if (effect) {
    const height = Math.min(50, def.height || 1),
      radius = Math.min(40, def.radius || 1)
    for (let x of [-radius, radius])
      for (let z of [-radius, radius]) {
        bounds.expandByPoint(p.set(x, height, z).applyMatrix4(camera.matrixWorldInverse))
      }
  }
  const size = bounds.getSize(p),
    r = Math.max(0.02, size.x, size.y) * 0.542
  const center = bounds.getCenter(p)
  Object.assign(camera, {
    left: center.x - r,
    right: center.x + r,
    bottom: center.y - r,
    top: center.y + r,
    near: -bounds.max.z - 1,
    far: -bounds.min.z + 2,
  })
  camera.updateProjectionMatrix()
}

function makeStudio() {
  const gl = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' })
  gl.setSize(TILE * STRIP, TILE, false)
  gl.setClearColor(0x000000, 0)
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera()
  const key = new T.DirectionalLight(0xffeed5, 2.26),
    rim = new T.DirectionalLight(0xc2edff, 1.47)
  key.position.set(4, 7, 3)
  rim.position.set(-4, 3, -4)
  scene.add(new T.HemisphereLight(0xfffbee, 0xd5c9b7, 1.96), key, rim)
  gl.autoClear = false
  const tile = document.createElement('canvas')
  tile.width = tile.height = TILE
  const ctx = tile.getContext('2d', { willReadFrequently: true })
  ctx.globalCompositeOperation = 'copy'
  function render(batch, resolve) {
    gl.setScissorTest(false)
    gl.clear()
    gl.setScissorTest(true)
    const objects = []
    try {
      for (let i = 0; i < batch.length; i++) {
        const { def } = batch[i]
        try {
          const ground = def.kind === 'terrain' || def.kind === 'effect'
          const o = ground
            ? previewGround(def, def.kind === 'effect' ? { scale: 1.42 } : {})
            : model(def, def.encounterInstance || {}, resolve)
          objects.push(o)
          o.userData.tick?.(def.shape === 'lightning' ? 0 : 1.72)
          if (ground) o.userData.setGrid(0.08)
          scene.add(o)
          frame(camera, o, def)
          gl.setViewport(i * TILE, 0, TILE, TILE)
          gl.setScissor(i * TILE, 0, TILE, TILE)
          gl.render(scene, camera)
        } catch (err) {
          console.warn('Preview unavailable', def.id, err)
          batch[i].failed = true
        } finally {
          objects.at(-1)?.removeFromParent()
        }
      }
      // Crop the completed strip. Images stay transparent on every theme.
      for (let i = 0; i < batch.length; i++) {
        const entry = batch[i]
        if (entry.failed) continue
        ctx.drawImage(gl.domElement, i * TILE, 0, TILE, TILE, 0, 0, TILE, TILE)
        const url = tile.toDataURL('image/png')
        if (cache.size >= LIMIT) cache.delete(cache.keys().next().value)
        cache.set(entry.key, url)
        for (const img of entry.images) img.src = url
      }
    } finally {
      objects.forEach(dispose)
    }
  }
  return { render, gl }
}

// A new tab or search replaces the current queue. The caller may also stop it
// explicitly by invoking the returned function or calling thumbnails(null).
export function thumbnails(container, getDef, epoch = 0, stream = 'library') {
  streams.get(stream)?.()
  if (!container) return
  const pending = new Map()
  let observer,
    raf = 0,
    cancelled = false
  const cancel = () => {
    if (cancelled) return
    cancelled = true
    observer?.disconnect()
    if (raf) cancelAnimationFrame(raf)
    pending.clear()
    if (streams.get(stream) === cancel) streams.delete(stream)
  }
  streams.set(stream, cancel)
  function schedule() {
    if (!raf && !cancelled && pending.size) raf = requestAnimationFrame(draw)
  }
  function draw() {
    raf = 0
    if (cancelled || !container.isConnected) return cancel()
    const batch = new Map()
    for (const [img, entry] of pending) {
      pending.delete(img)
      observer?.unobserve(img)
      if (!container.contains(img) || img.dataset.asset !== entry.def.id) continue
      const saved = cache.get(entry.key)
      if (saved) {
        img.src = saved
        continue
      }
      if (!batch.has(entry.key)) batch.set(entry.key, { ...entry, images: [] })
      batch.get(entry.key).images.push(img)
      if (batch.size >= STRIP) break
    }
    if (batch.size) {
      try {
        studio ??= makeStudio()
        if (!studio.gl.getContext().isContextLost()) studio.render([...batch.values()], getDef)
      } catch (err) {
        console.warn('Unable to initialise 3D previews', err)
        return cancel()
      }
    }
    schedule()
  }
  const entries = new WeakMap()
  if (typeof IntersectionObserver === 'function')
    observer = new IntersectionObserver((changes) => {
      for (const { target, isIntersecting } of changes) {
        if (isIntersecting) pending.set(target, entries.get(target))
        else pending.delete(target)
      }
      schedule()
    })
  for (const img of container.querySelectorAll('img[data-asset]')) {
    const def = getDef(img.dataset.asset)
    if (!def) continue
    const key = JSON.stringify([epoch, def.id, def.rev])
    const url = cache.get(key)
    if (url) {
      cache.delete(key)
      cache.set(key, url)
      img.src = url
    } else {
      entries.set(img, { def, key })
      if (observer) observer.observe(img)
      else pending.set(img, { def, key })
    }
  }
  schedule()
  return cancel
}
