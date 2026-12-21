import * as T from './vendor/three.js'
import { OrbitControls } from './vendor/orbit.js'
import { model } from './models.js'
import { buildTerrain, heightAt, terrainHit } from './terrain.js'
import { lights, surfacePath } from './world.js'
const vec = (p, y = 0) => new T.Vector3(p.x, p.y + y, p.z)
function dispose(el) {
  if (!el) return
  el.removeFromParent()
  el.traverse((n) => {
    n.geometry?.dispose()
    if (n.material)
      for (let m of [].concat(n.material)) {
        m.map?.dispose()
        m.dispose()
      }
  })
}
export function createView(canvas, tap, sendCam, sculpt, adjustLift) {
  const gl = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  })
  gl.shadowMap.enabled = true
  gl.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(32, 1, 0.1, 210),
    orbit = new OrbitControls(cam, canvas)
  orbit.enableDamping = true
  orbit.dampingFactor = 0.13
  orbit.maxPolarAngle = Math.PI * 0.489
  orbit.minDistance = 2
  orbit.maxDistance = 100
  orbit.zoomToCursor = true
  const sun = new T.DirectionalLight(),
    sky = new T.HemisphereLight(0xfffaef, 0xb4b6ac, 1.7),
    fill = new T.DirectionalLight(0xa5ceff, 0.4)
  fill.position.set(-6, 4, 8)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  sun.shadow.normalBias = 0.018
  sun.shadow.bias = -0.0002
  Object.assign(sun.shadow.camera, { left: -15, right: 15, bottom: -15, top: 15, near: 0.1, far: 80 })
  sun.shadow.camera.updateProjectionMatrix()
  const pieces = new T.Group(),
    points = new T.Group(),
    marks = new T.Group(),
    mouse = new T.PointLight(0xffe8ad, 0, 5, 1.5),
    ray = new T.Raycaster()
  scene.add(pieces, sky, sun, fill, points, marks, mouse)
  let terrain,
    w,
    opt = {},
    get,
    aspect,
    dirty = true,
    prevFrame = 0,
    prevMove = 0,
    gesture = false,
    drag,
    cache = new Map(),
    interactions = 0
  const labels = document.getElementById('labels')
  function size() {
    let { clientWidth: x, clientHeight: y } = canvas
    if (!x || !y) return
    const ratio = Math.min(window.devicePixelRatio || 1, opt.quality === 'low' ? 1 : opt.quality === 'high' ? 2 : 1.5)
    if (gl.getPixelRatio() !== ratio) gl.setPixelRatio(ratio)
    if (canvas.width !== Math.floor(x * ratio) || canvas.height !== Math.floor(y * ratio)) gl.setSize(x, y, false)
    aspect = cam.aspect = x / y
    cam.updateProjectionMatrix()
    dirty = true
  }
  size()
  new ResizeObserver(size).observe(canvas)
  function home(top = false, small = false) {
    let span = w?.cells?.length
      ? Math.max(...w.cells.map((c) => Math.abs(c.x)), ...w.cells.map((c) => Math.abs(c.z)))
      : 8
    let d = small ? 6.5 : Math.min(56, Math.max(12, span * 2.42)) * (aspect < 0.83 ? 1.13 : 1.04)
    orbit.target.set(0, small ? 0.5 : 0.45, 0)
    cam.position
      .copy(orbit.target)
      .addScaledVector(new T.Vector3(...(top ? [0, 1, 0.001] : [0.42, 0.82, 1])).normalize(), d)
    orbit.update()
    dirty = true
  }
  home()
  const snap = () => ({ pos: cam.position.toArray(), at: orbit.target.toArray() })
  function setCam(v) {
    if (!v?.pos || !v?.at) return
    cam.position.fromArray(v.pos)
    orbit.target.fromArray(v.at)
    orbit.update()
    dirty = true
  }
  function look(p, size) {
    if (!p) return
    let offset = cam.position.clone().sub(orbit.target)
    if (size) offset.setLength(size)
    orbit.target.copy(vec(p, 0.3))
    cam.position.copy(orbit.target).add(offset)
    orbit.update()
  }
  function zoom(k) {
    cam.position.sub(orbit.target).multiplyScalar(k).add(orbit.target)
    orbit.update()
    sendCam(snap())
  }
  const aim = (e) => {
    let b = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2((2 * (e.clientX - b.left)) / b.width - 1, 1 - (2 * (e.clientY - b.top)) / b.height),
      cam,
    )
    for (let h of ray.intersectObjects([pieces, terrain].filter(Boolean), true)) {
      let n = h.object,
        item,
        t
      while (n && n !== scene) {
        if (n.userData.itemId) item = w.items.find((i) => i.id === n.userData.itemId)
        n = n.parent
      }
      if (item && !opt.passThrough && !cache.get(item.id)?.m.userData.faded) return { item, point: h.point }
      if ((t = terrainHit(h)))
        return { ...t, cell: t.cell.id ? w.cells.find((c) => c.id === t.cell.id) : t.cell, point: h.point }
    }
    let p = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -Number(opt.floor ?? 0)), new T.Vector3())
    return p ? { x: Math.round(p.x), z: Math.round(p.z), y: p.y, point: p, face: 'top' } : null
  }
  // Keep OrbitControls' pointer capture and two-finger controls in sculpt mode.
  let panning = false,
    aimStart = null,
    stroke,
    selection,
    readout,
    selectionKey,
    terrainKey
  const canSculpt = () => sculpt && opt.sculpt && opt.cells?.length
  function controls() {
    orbit.mouseButtons.LEFT = canSculpt() || opt.aimHeight != null ? -1 : panning ? T.MOUSE.PAN : T.MOUSE.ROTATE
    orbit.touches.ONE = canSculpt() || opt.aimHeight != null ? -1 : panning ? T.TOUCH.PAN : T.TOUCH.ROTATE
  }
  function offset(y) {
    const d = drag[1] - y
    return Math.sign(d) * Math.round(Math.abs(d) / 24) * stroke.step
  }
  function preview(amount) {
    if (selection.position.y === amount) return
    stroke.delta = amount
    selection.position.y = amount
    dirty = true
    if (!amount) {
      readout?.remove()
      readout = null
      return
    }
    if (!readout) readout = label(opt.cells[0], 0, '', 'active')
    readout.pos.y = opt.cells[0].y + amount + 0.43
    readout.textContent = 'Height ' + (amount > 0 ? '+' : '') + Number(amount.toFixed(3))
  }
  function cancel() {
    if (stroke) preview(0)
    stroke = drag = null
    gesture = true
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return cancel()
    drag = [e.clientX, e.clientY]
    aimStart = opt.aimHeight
    gesture = false
    if (canSculpt()) stroke = { id: e.pointerId, step: Number(opt.step) || 0.25, delta: 0 }
  })
  canvas.addEventListener('pointermove', (e) => {
    if (drag && Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) > 6) gesture = true
    if (gesture && drag && aimStart != null && opt.aimHeight != null) {
      adjustLift?.(aimStart + (drag[1] - e.clientY) / 45)
      return
    }
    if (stroke && stroke.id === e.pointerId) return preview(offset(e.clientY))
    if (opt.cursor) {
      let hit = aim(e)
      if (hit) {
        mouse.position.copy(hit.point).y += 1
        mouse.intensity = 4
        dirty = true
      }
    }
  })
  canvas.addEventListener('pointerleave', () => {
    mouse.intensity = 0
    dirty = true
  })
  canvas.addEventListener('pointercancel', cancel)
  canvas.addEventListener('lostpointercapture', cancel)
  window.addEventListener('blur', cancel)
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch') {
      mouse.intensity = 0
      dirty = true
    }
    if (stroke && stroke.id === e.pointerId) {
      const dy = offset(e.clientY)
      preview(0)
      stroke = null
      if (dy) {
        drag = null
        sculpt(dy)
        return
      }
    }
    if (!gesture && drag && e.button === 0 && Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) < 7) tap(aim(e))
    drag = null
  })
  orbit.addEventListener('start', () => (interactions = 1))
  orbit.addEventListener('end', () => {
    if (interactions) sendCam(snap())
    interactions = 0
  })
  orbit.addEventListener('change', () => {
    dirty = true
    let n = performance.now()
    if (interactions && n - prevMove > 110) {
      prevMove = n
      sendCam(snap())
    }
  })
  function show(world, resolve, settings) {
    get = resolve
    opt = settings
    w = world
    const constrained = (navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) < 4
    if (settings.quality === 'auto' && (constrained || w.items.length > 280)) opt = { ...settings, quality: 'low' }
    size()
    gl.shadowMap.enabled = opt.quality !== 'low'
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    // Moving a miniature leaves the terrain mesh and its GPU buffers intact.
    const effects = w.items.filter((i) => {
      const d = get(i.asset, i.pin)
      return (
        d?.kind === 'effect' ||
        (w.weather !== 'clear' && (d?.kind === 'roof' || ['house', 'cottage'].includes(d?.shape)))
      )
    })
    const key = JSON.stringify([
      w.id,
      w.cells,
      w.weather,
      effects,
      opt.epoch,
      opt.build,
      opt.quality,
      opt.reducedMotion,
    ])
    if (key !== terrainKey) {
      dispose(terrain)
      terrain = buildTerrain(w, get, opt)
      scene.add(terrain)
      terrainKey = key
    } else terrain.userData.setGrid(opt.grid ?? 0.24)
    let seen = new Set()
    for (let i of w.items) {
      const d = get(i.asset, i.pin)
      if (!d || d.kind === 'effect') continue
      const key = JSON.stringify([d, i, opt.epoch])
      let stored = cache.get(i.id),
        m
      if (stored?.key === key) m = stored.m
      else {
        if (stored) dispose(stored.m)
        try {
          m = model(d, i, get)
        } catch (err) {
          console.warn(err)
          continue
        }
        m.userData.itemId = i.id
        m.position.set(i.x, i.y, i.z)
        m.rotation.y = ((i.rot || 0) * Math.PI) / 180
        m.scale.setScalar(i.scale || 1)
        m.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = o.receiveShadow = true
            o.userData.itemId = i.id
          }
        })
        pieces.add(m)
        cache.set(i.id, { key, m })
      }
      seen.add(i.id)
    }
    for (let [id, row] of cache)
      if (!seen.has(id)) {
        dispose(row.m)
        cache.delete(id)
      }
    lighting()
    highlight()
    dirty = true
  }
  function lighting() {
    for (let el of [...points.children]) dispose(el)
    let a = (w.azimuth * Math.PI) / 180,
      t = (w.elevation * Math.PI) / 180
    sun.position.set(32 * Math.cos(t) * Math.sin(a), 32 * Math.sin(t), 32 * Math.cos(t) * Math.cos(a))
    sky.intensity = opt.work ? 2.5 : w.ambient * 1.92
    sun.color.set(w.sunColor)
    sun.intensity = opt.work ? 1.65 : w.sun * 2.12
    fill.intensity = opt.work ? 0.45 : w.ambient * 0.52
    mouse.intensity = 0
    for (let l of lights(w, get).slice(0, opt.quality === 'low' ? 3 : opt.quality === 'high' ? 14 : 7)) {
      let p =
        l.spread < 355
          ? new T.SpotLight(l.tint, l.intensity * 5, l.range, (l.spread * Math.PI) / 360, 0.4, l.falloff)
          : new T.PointLight(l.tint, l.intensity * 3.2, l.range, l.falloff)
      p.position.copy(vec(l))
      if (p.target) {
        let a = ((l.rot || 0) * Math.PI) / 180
        p.target.position.set(l.x + Math.sin(a), l.y - 0.5, l.z + Math.cos(a))
        points.add(p.target)
      }
      points.add(p)
    }
    scene.fog = new T.FogExp2(
      w.weather === 'fog' ? 0xd0dbcd : 0x789b9b,
      w.weather === 'fog' ? 0.038 : (w.fog ?? 0.1) * 0.043,
    )
  }
  function line(path, col, dashed = false, parent = marks) {
    let mat = dashed
      ? new T.LineDashedMaterial({ color: col, dashSize: 0.14, gapSize: 0.08, depthTest: false })
      : new T.LineBasicMaterial({ color: col, depthTest: false })
    let obj = new T.Line(new T.BufferGeometry().setFromPoints(path), mat)
    obj.computeLineDistances()
    obj.renderOrder = 12
    parent.add(obj)
  }
  function ring(i, r, color, opaque = true) {
    let m = new T.Mesh(
      new T.RingGeometry(Math.max(0.02, r - 0.062), r, 40),
      new T.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: opaque ? 0.98 : 0.6,
        side: T.DoubleSide,
        depthTest: false,
      }),
    )
    m.position.copy(vec(i, 0.06))
    m.rotation.x = -Math.PI / 2
    m.renderOrder = 9
    marks.add(m)
  }
  function label(i, h, text, cl = '') {
    let a = document.createElement('span')
    a.className = 'tag ' + cl
    a.textContent = text
    a.pos = vec(i, h)
    labels.append(a)
    return a
  }
  function highlight() {
    controls()
    const key = canSculpt() ? JSON.stringify([w.id, opt.cells, opt.step]) : null
    if (stroke && key !== selectionKey) cancel()
    selectionKey = key
    for (let el of [...marks.children]) dispose(el)
    labels.replaceChildren()
    readout = null
    for (let i of w.items) {
      let sel = i.id === opt.selected
      if (sel || i.role === 'pc' || opt.highlights?.includes(i.role) || i.private || i.hidden) {
        let col = sel
          ? '#fff3b3'
          : i.private || i.hidden
            ? '#d992ff'
            : i.role === 'pc'
              ? '#7bf7de'
              : i.role === 'monster'
                ? '#ff7f62'
                : '#ffd775'
        ring(i, sel ? 0.62 : 0.45, col, sel)
        if (sel || i.private || i.hidden || opt.highlights?.includes(i.role) || (opt.names && i.role === 'pc'))
          label(
            i,
            1.4 * i.scale,
            (i.private || i.hidden ? '◆ ' : '') + (i.name || get(i.asset)?.name || 'Piece'),
            sel ? 'active' : '',
          )
      }
    }
    selection = new T.Group()
    marks.add(selection)
    for (let c of opt.cells || []) {
      const edge = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(
        ([x, z]) =>
          new T.Vector3(
            c.x + x * 0.49,
            (c.liquid ? c.level : heightAt(c, c.x + x * 0.49, c.z + z * 0.49)) + 0.04,
            c.z + z * 0.49,
          ),
      )
      const g = new T.BufferGeometry().setFromPoints(edge)
      g.setIndex([0, 2, 1, 0, 3, 2])
      let m = new T.Mesh(
        g,
        new T.MeshBasicMaterial({
          color: 0xffcc63,
          transparent: true,
          opacity: 0.38,
          side: T.DoubleSide,
          depthTest: false,
          depthWrite: false,
        }),
      )
      m.renderOrder = 8
      selection.add(m)
      line([...edge, edge[0]], 0xffeb98, false, selection)
      const face = ['n', 'e', 's', 'w'].indexOf(opt.aimFace)
      if (face >= 0) {
        const a = edge[face],
          b = edge[(face + 1) % 4],
          h = Math.max(c.base ?? Math.min(-1, c.y - 0.1), c.y - 1)
        const points = [a, b, new T.Vector3(b.x, h, b.z), new T.Vector3(a.x, h, a.z)]
        line([...points, a], 0x74eadd, false, selection)
        const side = new T.BufferGeometry().setFromPoints(points)
        side.setIndex([0, 2, 1, 0, 3, 2])
        const panel = new T.Mesh(
          side,
          new T.MeshBasicMaterial({
            color: 0x4de4dc,
            transparent: true,
            opacity: 0.37,
            side: T.DoubleSide,
            depthTest: false,
            depthWrite: false,
          }),
        )
        panel.renderOrder = 8
        selection.add(panel)
      }
    }
    if (stroke?.delta) preview(stroke.delta)
    for (let a of opt.markers || []) {
      const c = { Attack: '#ff795d', Move: '#6ff2c9', Attention: '#ffd479' }[a.type]
      ring(a.target, 0.36, c)
      label(a.target, 0.44, a.type + ' · ' + a.sender, 'marker')
      if (a.start) {
        line([vec(a.start, 0.14), vec(a.target, 0.14)], 0xffe6a2, true)
        const path = surfacePath(w, a.start, a.anchor)
        if (path)
          line(
            path.map((n) => vec(n, 0.09)),
            c,
          )
      }
      if (a.anchor) line([vec(a.target, 0.1), vec(a.anchor, 0.1)], c, true)
    }
    if (opt.ghost) {
      let g = opt.ghost
      ring(g, 0.47, '#ffd77a')
      label(g, 0.32, g.label, 'active')
    }
    dirty = true
  }

  function hide() {
    let f = w.items.find((i) => i.id === opt.selected) || orbit.target,
      target = vec(f, 0.35)
    let r = new T.Raycaster(
      cam.position,
      target.clone().sub(cam.position).normalize(),
      0,
      cam.position.distanceTo(target) - 0.35,
    )
    let ids = new Set(opt.cut ? r.intersectObjects(pieces.children, true).map((h) => h.object.userData.itemId) : [])
    terrain.userData.setFocus?.(opt.cut ? f : null, 2.1)
    for (let [id, { m }] of cache) {
      const active = ids.has(id) && id !== opt.selected && w.items.find((i) => i.id === id)?.role !== 'pc'
      if (active === !!m.userData.faded) continue
      m.userData.faded = active
      m.traverse((n) => {
        if (n.isMesh)
          for (let mat of [].concat(n.material)) {
            if (mat.userData.ori === undefined) mat.userData.ori = [mat.opacity, mat.transparent, mat.depthWrite]
            ;[mat.opacity, mat.transparent, mat.depthWrite] = active ? [0.16, true, false] : mat.userData.ori
          }
      })
    }
  }
  function frame(ms) {
    requestAnimationFrame(frame)
    orbit.update()
    if (!terrain || document.hidden || ms - prevFrame < (opt.quality === 'low' ? 32 : 16) - 1) return
    if (
      !dirty &&
      (opt.reducedMotion || !terrain.userData.animated || ms - prevFrame < (opt.quality === 'low' ? 60 : 33))
    )
      return
    prevFrame = ms
    if (dirty) {
      hide()
      for (let a of labels.children) {
        let p = a.pos.clone().project(cam)
        a.style.display = p.z > 1 ? 'none' : ''
        a.style.left = (p.x + 1) * 50 + '%'
        a.style.top = (1 - p.y) * 50 + '%'
      }
      document.documentElement.style.setProperty('--bearing', orbit.getAzimuthalAngle() + 'rad')
    }
    terrain.userData.tick?.(opt.reducedMotion ? 0 : ms / 1000)
    gl.render(scene, cam)
    dirty = false
  }
  requestAnimationFrame(frame)
  return {
    show,
    home,
    look,
    zoom,
    snap,
    setCam,
    mark(o) {
      Object.assign(opt, o)
      highlight()
    },
    grid(v) {
      terrain?.userData.setGrid?.(v)
      dirty = true
    },
    pan(v) {
      panning = v
      controls()
    },
    shot() {
      gl.render(scene, cam)
      return canvas.toDataURL('image/png')
    },
  }
}
