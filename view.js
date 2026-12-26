import { commands, activeKey, validateBindings } from './bindings.js'
import { actorOpacity, fadeTo, cutTracker } from './tunnel.js'
import { makeHorizon, environmentAt, daylight, lunarAngle } from './horizon.js'
import { makeBearings } from './bearings.js'
import { strata } from './strata.js'
import { sectionPolicy, sectionMesh } from './section.js'
import * as T from './vendor/three.js'
import { Navigation, defaults, profileChoices } from './navigation.js'
import { attachInput } from './camera-input.js'
import { model } from './models.js'
import { district } from './district.js'
import { cutRadius, sceneryWindow } from './cutaway.js'
import { buildTerrain, heightAt, terrainHit } from './terrain.js'
import { elevationDial, verticalSpan, heightSummary } from './depth.js'
import { lights, surfacePath } from './world.js'
const vec = (p, y = 0) => new T.Vector3(p.x, p.y + y, p.z)
function dispose(el) {
  if (!el) return
  el.removeFromParent()
  el.traverse((n) => {
    if (n.isInstancedMesh) n.dispose()
    n.geometry?.dispose()
    if (n.material)
      for (let m of [].concat(n.material)) {
        m.map?.dispose()
        m.dispose()
      }
  })
}
export function createView(canvas, tap, sendCam, sculpt, adjustLift, input = {}) {
  // WebGL locks antialiasing at context creation. Wait for the first
  // world, so a device can opt into Ultra Low on Home before that point.
  let gl
  function renderer(quality) {
    if (gl) return
    gl = new T.WebGLRenderer({
      canvas,
      antialias: quality !== 'ultra',
      alpha: true,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    })
    gl.shadowMap.type = T.PCFSoftShadowMap
  }
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(defaults.freeLens, 1, 0.04, 210),
    navPrefs = { ...defaults, device: 'auto', reversePad: false },
    nav = new Navigation(cam, navPrefs)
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
  const horizon = makeHorizon(scene)
  const dense = district(scene)
  const sectionDraw = sectionMesh(scene)
  let lastFocus = null
  let itemsByID = new Map(),
    cellsByID = new Map(),
    fogStrength = 0,
    drawInfo = { calls: 0, triangles: 0 }
  let terrain,
    w,
    opt = {},
    get,
    aspect,
    framed = false,
    dirty = true,
    arranged = false,
    prevFrame = 0,
    prevMove = 0,
    gesture = false,
    drag,
    cache = new Map(),
    interactions = 0,
    prevTick = 0,
    lockedItem = null,
    browse = false,
    primaryEdit = false
  const keys = new Set()
  const bearings = makeBearings(canvas, () => { dirty = true })
  const labels = document.getElementById('labels')
  const guide = new T.Group(),
    falling = new Map(),
    followers = new Map(),
    effectAnchors = new Map(),
    rings = new Map()
  scene.add(guide)
  let guideLabel = null,
    tiny = [],
    liftPreview = null
  function drawGuide(i, preview = false) {
    for (const obj of [...guide.children]) dispose(obj)
    guideLabel?.remove()
    guideLabel = null
    if (!i || !w) return
    const s = verticalSpan(i, w)
    const bed = s.support
    const above = Number.isFinite(bed) && i.y > bed + 0.02
    const below = s.liquid && i.y < s.surface - 0.02
    if (above) {
      const foot = { ...i, y: bed }
      line([vec(foot, 0.07), vec(i, 0.05)], '#ffdf9b', true, guide)
      ring(foot, 0.35, '#ffdfa2', false, guide)
    }
    if (below) {
      const surface = { ...i, y: s.surface }
      line([vec(surface, 0.035), vec(i, 0.045)], '#8ff1ff', true, guide)
      ring(surface, 0.28, '#8ff1ff', false, guide)
    }
    if (preview) {
      ring(i, 0.47, '#ffecad', true, guide)
      guideLabel = label(i, -0.18, heightSummary(i, w), 'active')
      guideLabel.style.marginTop = '34px'
    }
    dirty = true
  }
  function moveVertical(i, y) {
    const group = new Set([i.id])
    const delta = y - i.y
    for (const id of group) {
      const child = itemsByID.get(id)
      if (child) transform(id, { ...child, y: child.y + delta })
      for (const q of followers.get(id) || []) group.add(q)
    }
  }
  // Network and undo state always contain the exact landing transform.
  // Only interpolate from a position that this client already possessed.
  function trackFalls(world) {
    if (world.id !== w?.id || opt.reducedMotion) falling.clear()
    const old = itemsByID
    itemsByID = new Map()
    followers.clear()
    tiny = []
    for (const i of world.items) {
      itemsByID.set(i.id, i)
      if (i.parent) {
        if (!followers.has(i.parent)) followers.set(i.parent, [])
        followers.get(i.parent).push(i.id)
      }
      if (!i.fallID || world.id !== w?.id || opt.reducedMotion) continue
      const prev = old.get(i.id)
      if (!prev || prev.fallID === i.fallID || prev.y <= i.y || prev.x !== i.x || prev.z !== i.z) continue
      falling.set(i.id, {
        from: prev.y,
        to: i,
        start: performance.now(),
        duration: 1000 * Math.max(0.2, Math.min(8, i.fallTime ?? 1)),
      })
    }
    for (const [id, { to }] of falling) {
      const cur = itemsByID.get(id)
      if (!cur || cur.fallID !== to.fallID || cur.x !== to.x || cur.y !== to.y || cur.z !== to.z)
        falling.delete(id)
    }
  }
  function animateFalls(ms) {
    for (const [id, f] of falling) {
      const t = Math.max(0, Math.min(1, (ms - f.start) / f.duration))
      const to = itemsByID.get(id)
      moveVertical(to, f.from + (to.y - f.from) * t * t)
      if (t === 1) {
        falling.delete(id)
        gl.shadowMap.needsUpdate = true
      }
    }
  }
  function canEnlarge(i, d) {
    // Small random variations of a full-size tree or house are still
    // scenery. Do not turn the spaces between them into sticky tap pads.
    const actor = ['hero', 'monster', 'creature', 'actor', 'character'].includes(d.kind)
    const body = d.modelSpan ?? Math.max(d.baseWidth ?? 1, d.baseDepth ?? 1)
    if (actor && body * (i.scale || 1) < 0.875) return true
    if (!actor && Math.max(i.baseWidth ?? d.baseWidth ?? 1, i.baseDepth ?? d.baseDepth ?? 1) >= 0.875)
      return false
    const scale = (i.fixedBase ?? d.fixedBase) ? 1 : i.scale || 1
    const width = (i.baseWidth ?? d.baseWidth ?? 1) * scale
    const depth = (i.baseDepth ?? d.baseDepth ?? 1) * scale
    return Math.max(width, depth) < 0.875
  }
  // A screen-space hit pad makes eighth-size figures tappable, but never
  // overrides a direct model hit or selects through blocking geometry.
  function nearTiny(e, box, limit) {
    if (!opt.tinyTargets || !tiny.length) return null
    const x = e.clientX - box.left,
      y = e.clientY - box.top
    let closest = e.pointerType === 'mouse' ? 11 : 19,
      chosen
    for (const row of tiny) {
      const { i, h } = row
      if (
        (opt.aiming && i.id === opt.selected) ||
        !dense.visiblePoint(i) ||
        cache.get(i.id)?.m.userData.faded
      )
        continue
      const p = project(i, h)
      if (!p.visible) continue
      const d = Math.hypot(x - p.x, y - p.y)
      if (d >= closest || cam.position.distanceTo(vec(i, h)) > limit + 0.4) continue
      closest = d
      chosen = row
    }
    if (!chosen) return null
    const pt = vec(chosen.i, chosen.h)
    const ray2 = new T.Raycaster(
      cam.position,
      pt.clone().sub(cam.position).normalize(),
      0,
      cam.position.distanceTo(pt) - 0.01,
    )
    const barriers = ray2.intersectObjects([terrain, pieces], true)
    dense.cast(ray2, barriers)
    for (const h of barriers) {
      if (terrainHit(h)) return null
      const id = h.pieceId || h.object.userData.itemId
      if (id && id !== chosen.i.id && !cache.get(id)?.m.userData.faded) return null
    }
    return { item: chosen.i, point: pt }
  }
  const liftDial = input.elevate
    ? elevationDial(document.getElementById('app'), {
        preview(i, y) {
          falling.delete(i.id)
          liftPreview = { ...i, y }
          moveVertical(i, y)
          drawGuide(liftPreview, true)
        },
        restore(i) {
          liftPreview = null
          const current = itemsByID.get(i.id)
          if (current) moveVertical(current, current.y)
          drawGuide(itemsByID.get(opt.selected))
        },
        commit: input.elevate,
        tap: input.altitudePanel,
      })
    : null
  function size() {
    let { clientWidth: x, clientHeight: y } = canvas
    if (!x || !y || !gl) return
    const refit = framed && aspect !== x / y
    const density = window.devicePixelRatio || 1
    const ratio =
      opt.quality === 'ultra'
        ? Math.min(density, 1) * 0.7
        : Math.min(density, opt.quality === 'low' ? 1 : opt.quality === 'high' ? 2 : 1.5)
    if (gl.getPixelRatio() !== ratio) gl.setPixelRatio(ratio)
    if (canvas.width !== Math.floor(x * ratio) || canvas.height !== Math.floor(y * ratio))
      gl.setSize(x, y, false)
    aspect = cam.aspect = x / y
    cam.updateProjectionMatrix()
    arranged = false
    if (refit) home(true)
    dirty = true
  }
  size()
  new ResizeObserver(size).observe(canvas)
  function settle() {
    nav.clear()
    keys.clear()
  }
  function describeControls() {
    const custom = Object.keys(navPrefs.bindings).some(name=>name.startsWith(nav.layout+'/'))
    const help = custom
      ? ({ move:'Move', view:'View', lens:'Lens' }[nav.layout] + '. Custom controls. Hold the camera button and choose Map controls to review them.')
      : nav.mode === 'pin'
        ? 'Lens. Drag to orbit. Slide two fingers sideways to orbit and vertically to zoom. Wheel to zoom. Use Lens to unlock.'
        : !nav.moveFirst
          ? 'View. Drag to look. Slide two fingers vertically to tilt or sideways to move sideways. Right-drag to move. Pinch or wheel to fly.'
          : 'Move. Drag to move. Slide two fingers sideways to pan or vertically to change height. Right-drag to look. Pinch or wheel to fly.'
    canvas.setAttribute('aria-label', '3D battle map. ' + help + ' Tap to select. Use Focus to lock.')
  }
  function changed(notify = true) {
    arranged = false
    dirty = true
    canvas.dataset.mode = nav.mode
    describeControls()
    if (notify) {
      interactions = 0
      sendCam(snap())
    }
  }
  function navigation(values = {}) {
    if (values === null) values = { ...defaults, device: 'auto', reversePad: false }
    if (['mouse', 'trackpad', 'auto'].includes(values.device)) {
      stopInput.resetDevice()
      navPrefs.device = values.device
    }
    if (values.bindings) {
      settle()
      navPrefs.bindings = validateBindings(values.bindings)
      describeControls()
    }
    if (typeof values.reversePad === 'boolean') navPrefs.reversePad = values.reversePad
    if (profileChoices.some(([v]) => values.profile === v)) navPrefs.profile = values.profile
    for (const key of Object.keys(defaults)) {
      if (typeof defaults[key] !== 'number') continue
      const v = values[key]
      if (Number.isFinite(v) && (v > 0 || (key === 'damping' && v === 0))) navPrefs[key] = v
    }
    if (nav.mode === 'free' && values.freeLens != null && nav.lens !== navPrefs.freeLens) {
      nav.release()
      changed(!!w)
    }
    return { ...navPrefs }
  }
  function cameraRange(fit = 0) {
    nav.maxDistance = Math.max(200, fit * 1.4)
    cam.far = Math.max(210, nav.maxDistance * 2)
    cam.updateProjectionMatrix()
  }
  function home(top = false, small = false) {
    settle()
    lockedItem = null
    nav.reset()
    cameraRange()
    framed = top && !small
    let cx = 0,
      cz = 0,
      cy = small ? 0.5 : 0.45,
      d = small ? 6.5 : 20
    if (!small && w?.cells?.length) {
      let x0 = Infinity,
        x1 = -Infinity,
        z0 = Infinity,
        z1 = -Infinity,
        peak = -Infinity,
        base = Infinity
      for (const c of w.cells) {
        x0 = Math.min(x0, c.x)
        x1 = Math.max(x1, c.x)
        z0 = Math.min(z0, c.z)
        z1 = Math.max(z1, c.z)
        base = Math.min(base, c.y)
        peak = Math.max(peak, c.y)
      }
      const span = Math.max(Math.abs(x0), Math.abs(x1), Math.abs(z0), Math.abs(z1))
      if (!top && span <= 18 && x0 <= 0 && x1 >= 0 && z0 <= 0 && z1 >= 0) {
        d = Math.min(56, Math.max(12, span * 2.42)) * (aspect < 0.83 ? 1.13 : 1.04)
      } else {
        cx = (x0 + x1) / 2
        cz = (z0 + z1) / 2
        const centre = w.cells.find((c) => Math.round(cx) === c.x && Math.round(cz) === c.z && !c.openTop)
        cy = (centre?.y ?? base) + 0.45
        const fit = Math.max((x1 - x0 + 1) / (aspect || 1), z1 - z0 + 1)
        const overview = Math.max(12, peak - cy + (0.54 * fit) / Math.tan((cam.fov * Math.PI) / 360))
        cameraRange(overview)
        d = top
          ? overview
          : Math.max(14, Math.min(aspect < 0.83 ? 34 : 44, Math.max(x1 - x0, z1 - z0) * 1.35))
      }
    }
    nav.target.set(cx, cy, cz)
    cam.position
      .copy(nav.target)
      .addScaledVector(new T.Vector3(...(top ? [0, 1, 0.001] : [0.42, 0.82, 1])).normalize(), d)
    nav.project()
    changed(false)
  }
  home()
  const snap = () => ({
    pos: cam.position.toArray(),
    at: nav.target.toArray(),
    mode: nav.mode,
    roll: 0,
    lens: nav.lens,
  })
  function setCam(v) {
    if (![v?.pos, v?.at].every((a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite))) return
    if (v.pos.every((n, i) => n === v.at[i])) return
    framed = false
    settle()
    interactions = 0
    lockedItem = null
    cam.position.fromArray(v.pos)
    nav.target.fromArray(v.at)
    nav.mode = v.mode === 'pin' ? 'pin' : 'free'
    nav.lens = Number.isFinite(v.lens) && v.lens >= 8 && v.lens <= 110 ? v.lens : navPrefs.freeLens
    const distance = cam.position.distanceTo(nav.target)
    if (distance > nav.maxDistance) cameraRange(distance)
    nav.project()
    changed(false)
  }
  function look(p, size, pinned = false) {
    if (!p) return
    framed = false
    settle()
    const offset = cam.position.clone().sub(nav.target)
    if (size) offset.setLength(size)
    nav.target.copy(vec(p, 0.3))
    cam.position.copy(nav.target).add(offset)
    lockedItem = pinned && p.asset ? p.id : null
    if (pinned) nav.pin(nav.target)
    else nav.release()
    changed()
  }
  function release() {
    lockedItem = null
    settle()
    nav.release()
    changed()
  }
  function lockSelection(point) {
    const target = vec(point, point.asset ? 0.3 : 0)
    if (!nav.pin(target)) return false
    settle()
    lockedItem = point.asset ? point.id : null
    const distance = cam.position.distanceTo(target)
    if (distance > nav.maxDistance) cameraRange(distance)
    framed = false
    changed()
    return true
  }
  function followLock() {
    if (!lockedItem) return
    const item = itemsByID.get(lockedItem)
    if (!item) return release()
    const delta = vec(item, 0.3).sub(nav.target)
    if (delta.lengthSq() < 1e-12) return
    cam.position.add(delta)
    nav.target.add(delta)
    nav.project()
    changed()
  }
  function zoom(k) {
    framed = false
    settle()
    if (nav.zoom(k)) changed()
  }
  const aim = (e, groundOnly = false) => {
    if (!w) return null
    // A second tap may arrive before the first frame of a new world or view.
    arrange()
    let b = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2((2 * (e.clientX - b.left)) / b.width - 1, 1 - (2 * (e.clientY - b.top)) / b.height),
      cam,
    )
    const hits = ray.intersectObjects(
      (groundOnly || opt.passThrough ? [terrain] : [pieces, terrain]).filter(Boolean),
      true,
    )
    if (!groundOnly && !opt.passThrough) {
      const terrainCount = hits.length
      dense.cast(ray, hits)
      sectionDraw.cast(ray, hits)
      if (hits.length > terrainCount) hits.sort((a, b) => a.distance - b.distance)
    }
    for (let h of hits) {
      let n = h.object,
        item = h.pieceId && itemsByID.get(h.pieceId),
        t
      while (!item && n && n !== scene) {
        if (n.userData.itemId) item = itemsByID.get(n.userData.itemId)
        n = n.parent
      }
      if (item && !groundOnly && !opt.passThrough && (h.section || !cache.get(item.id)?.m.userData.faded))
        return { item, point: h.point }
      if ((t = terrainHit(h))) {
        const padded = !groundOnly && !opt.passThrough && nearTiny(e, b, h.distance)
        return padded || { ...t, cell: t.cell.id ? cellsByID.get(t.cell.id) : t.cell, point: h.point }
      }
    }
    if (!groundOnly && !opt.passThrough) {
      const padded = nearTiny(e, b, Infinity)
      if (padded) return padded
    }
    let p = ray.ray.intersectPlane(
      new T.Plane(new T.Vector3(0, 1, 0), -Number(opt.floor ?? 0)),
      new T.Vector3(),
    )
    return p ? { x: Math.round(p.x), z: Math.round(p.z), y: p.y, point: p, face: 'top' } : null
  }
  let capturing = null,
    hoverEvent = null,
    hoverFrame = 0,
    aimStart = null,
    stroke,
    selection,
    readout,
    selectionKey,
    terrainKey
  const canSculpt = () => sculpt && opt.sculpt && opt.cells?.length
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
    liftDial?.cancel()
    if (stroke) preview(0)
    const last = capturing
    stroke = drag = capturing = hoverEvent = null
    gesture = true
    if (last) input.cancel?.(last)
  }
  // Reserve the primary drag for an active editor before measuring motion.
  // Adding another contact cancels that preview and starts a fresh chord.
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      hoverEvent = null
      if (e.isPrimary) {
        nav.clear()
        browse = !!w && input.browse?.() !== false && !canSculpt() && opt.aimHeight == null
        primaryEdit = false
      }
      if (
        !e.isPrimary ||
        e.button !== 0 ||
        (e.pointerType === 'mouse' && (e.altKey || e.shiftKey || e.ctrlKey || e.metaKey))
      )
        return cancel()
      drag = [e.clientX, e.clientY]
      gesture = false
      aimStart = opt.aimHeight
      if (canSculpt()) stroke = { id: e.pointerId, step: Number(opt.step) || 0.25, delta: 0 }
      else if (aimStart == null && input.wants?.()) capturing = input.begin?.(aim(e, !!opt.painting), e)
      primaryEdit = !!(stroke || aimStart != null || capturing)
    },
    true,
  )
  canvas.addEventListener('pointermove', (e) => {
    if (!e.isPrimary) return
    if (drag && Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) > 6) gesture = true
    if (capturing && drag) {
      if (gesture) input.move?.(capturing, aim(e, capturing.kind !== 'aim'), e)
      return
    }
    if (gesture && drag && aimStart != null && opt.aimHeight != null) {
      adjustLift?.(aimStart + (drag[1] - e.clientY) / 45)
      return
    }
    if (stroke && stroke.id === e.pointerId) return preview(offset(e.clientY))
    if ((!e.buttons && opt.aiming && e.pointerType !== 'touch') || opt.cursor) {
      hoverEvent = e
      if (!hoverFrame)
        hoverFrame = requestAnimationFrame(() => {
          hoverFrame = 0
          if (!hoverEvent) return
          const hit = aim(hoverEvent)
          hoverEvent = null
          if (opt.aiming) input.hover?.(hit)
          if (hit && opt.cursor) {
            mouse.position.copy(hit.point).y += 1
            mouse.intensity = 4
            dirty = true
          }
        })
    }
  })
  canvas.addEventListener('pointerleave', () => {
    if (!capturing) trace()
    hoverEvent = null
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
    if (!drag) return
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
    const held = capturing
    drag = capturing = null
    if (browse && (!held || (held.kind === 'drag' && !gesture))) return
    if (held) {
      input.end?.(held, aim(e, held.kind !== 'aim' && (gesture || held.kind === 'brush')), gesture, e)
      return
    }
    if (!gesture && e.button === 0) tap(aim(e))
  })
  const stopInput = attachInput(canvas, {
    getConfig: () => ({
      enabled: !!w && input.enabled?.() !== false,
      browse,
      device: navPrefs.device,
      reversePad: navPrefs.reversePad,
    }),
    onCancel: () => {
      settle()
      cancel()
    },
    onInput: (message) => {
      if (primaryEdit && ['left', 'one', 'ctrl', 'shift', 'alt'].includes(message.source)) return
      if (nav.input(message)) framed = false
    },
    onTap: ({ fingers, x, y, hold, count, family }) => {
      if (!browse || !w || input.browse?.() === false) return
      if (count === 2) return
      const hit = aim({ clientX: x, clientY: y, pointerType: family })
      if (hold || fingers > 1) {
        cancel()
        return input.menu?.(hit, fingers, hold)
      }
      if (hit) tap(hit)
    },
  })
  const canKey = () => !!w && input.enabled?.() !== false && input.canKey?.() !== false
  function press(code, e) {
    if (!canKey() || e.defaultPrevented || e.target.closest?.('input,textarea,select,[contenteditable]')) return
    if (e.isComposing || (['Enter', 'Space', 'NumpadEnter'].includes(e.code) && e.target.closest?.('button,a'))) return
    const actions = nav.actions(code)
    if (!actions.length) return
    if (!/^(Alt|Shift)(Left|Right)$/.test(code)) e.preventDefault()
    if (e.repeat || keys.has(code)) return
    for (const action of actions) {
      if (Object.hasOwn(commands, action)) input.shortcut?.(action)
    }
    if (actions.some(action => !Object.hasOwn(commands, action))) keys.add(code)
  }
  document.addEventListener('keydown', e => press(activeKey(e,navPrefs,nav.layout), e))
  document.addEventListener('keyup', e => {
    for (const code of keys) if (code.split('+').at(-1) === e.code) keys.delete(code)
  })
  // Extra buttons can be held for continuous motion or used for a command.
  // Use mouse events because a second button on a held pointer has no pointerdown.
  canvas.addEventListener('mousedown', e => {
    if (e.button > 2) press('Mouse' + e.button, e)
  })
  window.addEventListener('mouseup', e => keys.delete('Mouse' + e.button))
  // Leaving a session must discard its geometry and labels, including any
  // cached private items. Keep the WebGL context for the next world.
  function clear() {
    lockedItem = null
    tracker.clear()
    sectionDraw.clear()
    bearings.clear()
    lastFocus = null
    fading.clear()
    liftDial?.show(null)
    drawGuide(null)
    tiny = []
    for (const map of [falling, followers, effectAnchors, rings]) map.clear()
    interactions = 0
    stopInput()
    trace()
    readDistance.hidden = true
    readDistance.textContent = ''
    labels.replaceChildren()
    for (const g of [pieces, marks, traces, points]) for (const el of [...g.children]) dispose(el)
    dispose(terrain)
    dense.update([])
    cache.clear()
    itemsByID.clear()
    cellsByID.clear()
    terrain = terrainKey = w = get = null
    localPin = refreshHighlights = selection = selectionKey = readout = null
    drag = aimStart = null
    arranged = framed = false
    opt = {}
    mouse.intensity = 0
    drawInfo = { calls: 0, triangles: 0 }
    forgetDraw()
    gl?.renderLists.dispose()
    gl?.clear()
  }
  function show(world, resolve, settings) {
    if (w?.id !== world.id) {
      settle()
      if (nav.mode === 'pin') {
        lockedItem = null
        nav.release()
        changed(false)
      }
    }
    if (w?.id !== world.id || w?.rev !== world.rev || (!settings.aiming && !capturing)) trace()
    get = resolve
    opt = settings
    trackFalls(world)
    w = world
    followLock()
    cellsByID = new Map(w.cells.map((c) => [c.id, c]))
    const constrained = (navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) < 4
    if (settings.quality === 'auto' && (constrained || w.items.length > 280))
      opt = { ...settings, quality: 'low' }
    const ultra = opt.quality === 'ultra'
    if (ultra) opt = { ...opt, reducedMotion: true }
    renderer(opt.quality)
    canvas.dataset.detail = opt.quality
    size()
    opt.shownSet = new Set(opt.shownCovers || [])
    gl.shadowMap.enabled = !ultra && opt.quality !== 'low'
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
      opt.waterView,
      opt.waterClarity,
      opt.reducedMotion,
    ])
    if (key !== terrainKey) {
      dispose(terrain)
      terrain = buildTerrain(w, get, opt)
      effectAnchors.clear()
      for (const group of terrain.children)
        if (group.userData.itemId) effectAnchors.set(group.userData.itemId, group)
      scene.add(terrain)
      terrainKey = key
    } else terrain.userData.setGrid(opt.grid ?? 0.24)
    const repeated = [],
      batch = w.items.length > 320
    let seen = new Set()
    for (let i of w.items) {
      const d = get(i.asset, i.pin)
      if (!d || d.kind === 'effect') continue
      if (canEnlarge(i, d)) tiny.push({ i, h: 0.46 * (d.bodyHeight ?? 0.7) * (i.scale || 1) })
      if (batch && !['pc', 'monster', 'npc'].includes(i.role)) {
        repeated.push(i)
        continue
      }
      // Translating or turning a model never needs a geometry rebuild.
      const { x, y, z, rot, scale, anchorMode, offsetY, fallTime, fallID, ...appearance } = i
      const key = JSON.stringify([d, appearance, opt.epoch, opt.quality])
      let stored = cache.get(i.id),
        m
      if (stored?.key === key) m = stored.m
      else {
        if (stored) dispose(stored.m)
        try {
          m = model(d, i, get, ultra ? 'low' : opt.quality)
        } catch (err) {
          console.warn(err)
          continue
        }
        m.userData.itemId = i.id
        m.userData.localBounds = new T.Box3().setFromObject(m)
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
      m.position.set(x, y, z)
      m.rotation.y = ((rot || 0) * Math.PI) / 180
      m.scale.setScalar(scale || 1)
      seen.add(i.id)
    }
    for (let [id, row] of cache)
      if (!seen.has(id)) {
        dispose(row.m)
        cache.delete(id)
      }
    dense.update(repeated, get, ultra ? 'low' : opt.quality, opt.epoch)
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
    const moonlight = daylight(w) === 'night' ? 0.08 + 0.92 * (1 - Math.cos(lunarAngle(w))) / 2 : 1
    sun.intensity = opt.work ? 1.65 : w.sun * 2.12 * moonlight
    fill.intensity = opt.work ? 0.45 : w.ambient * 0.52
    mouse.intensity = 0
    for (let l of lights(w, get).slice(
      0,
      opt.quality === 'ultra' ? 1 : opt.quality === 'low' ? 3 : opt.quality === 'high' ? 14 : 7,
    )) {
      let p =
        l.spread < 355
          ? new T.SpotLight(l.tint, l.intensity * 5, l.range, (l.spread * Math.PI) / 360, 0.4, l.falloff)
          : new T.PointLight(l.tint, l.intensity * 3.2, l.range, l.falloff)
      p.userData.owner = l.id
      p.userData.dy = l.y - itemsByID.get(l.id).y
      p.position.copy(vec(l))
      if (p.target) {
        let a = ((l.rot || 0) * Math.PI) / 180
        p.target.position.set(l.x + Math.sin(a), l.y - 0.5, l.z + Math.cos(a))
        points.add(p.target)
      }
      points.add(p)
    }
    scene.fog = new T.FogExp2(
      opt.waterView === 'under' ? 0x317b83 : w.weather === 'fog' ? 0xd0dbcd : 0x789b9b,
      w.weather === 'fog' ? 0.038 : (w.fog ?? 0.1) * 0.043,
    )
    if (opt.waterView === 'under') {
      // The same camera height is used in every mode. Keep the current
      // target legible, even on a zoomed-out overhead projection.
      scene.fog.density = 0.032 + 0.039 * (1 - (opt.waterClarity ?? 0.65))
      sky.color.set(0xc1f7fb)
      sky.groundColor.set(0x79aeb9)
    } else {
      sky.color.set(0xfffaef)
      sky.groundColor.set(0xb4b6ac)
    }
    fogStrength = scene.fog.density
  }
  function line(path, col, dashed = false, parent = marks) {
    let mat = dashed
      ? new T.LineDashedMaterial({ color: col, dashSize: 0.14, gapSize: 0.08, depthTest: false })
      : new T.LineBasicMaterial({ color: col, depthTest: false })
    let obj = new T.Line(new T.BufferGeometry().setFromPoints(path), mat)
    mat.transparent = true
    mat.depthWrite = false
    obj.computeLineDistances()
    obj.renderOrder = 12
    parent.add(obj)
  }
  function ring(i, r, color, opaque = true, parent = marks) {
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
    parent.add(m)
    return m
  }
  function label(i, h, text, cl = '') {
    let a = document.createElement('span')
    a.className = 'tag ' + cl
    a.textContent = text
    a.pos = vec(i, h)
    labels.append(a)
    return a
  }
  // Keep transient traces and movement previews separate from committed markers.
  const traces = new T.Group()
  scene.add(traces)
  const readDistance = document.createElement('span')
  readDistance.className = 'tag distance'
  readDistance.hidden = true
  document.getElementById('app').append(readDistance)
  let traceKey = null
  function trace(start, end, type = 'Attention') {
    const k = end && start ? JSON.stringify([start, end, type, w.id, w.rev]) : null
    if (traceKey === k) return
    traceKey = k
    dirty = true
    for (const obj of [...traces.children]) dispose(obj)
    readDistance.hidden = true
    if (!k) return
    const color = { Move: '#7ff9d7', Attack: '#ff927a', Attention: '#ffdb80' }[type] || '#ffdf90'
    ring(end, 0.33, color, true, traces)
    line([vec(start, 0.23), vec(end, 0.23)], '#fff9ca', true, traces)
    const path = surfacePath(w, start, end)
    if (path)
      line(
        path.map((p) => vec(p, 0.09)),
        color,
        false,
        traces,
      )
    const distance = vec(start).distanceTo(vec(end))
    readDistance.pos = vec(end, 0.45)
    readDistance.hidden = false
    const grids = Math.round(distance * 100) / 100
    readDistance.textContent =
      grids + (grids === 1 ? ' grid · ' : ' grids · ') + Math.round(distance * w.unit * 10) / 10 + ' ft'
  }
  function transform(id, at) {
    dense.transform(id, at)
    const m = cache.get(id)?.m || effectAnchors.get(id)
    if (Number.isFinite(at.x)) {
      rings.get(id)?.position.copy(vec(at, 0.06))
      for (const p of points.children)
        if (p.userData.owner === id) {
          p.position.copy(vec(at, p.userData.dy))
          if (p.target) {
            const a = ((at.rot ?? itemsByID.get(id)?.rot ?? 0) * Math.PI) / 180
            p.target.position.set(p.position.x + Math.sin(a), p.position.y - 0.5, p.position.z + Math.cos(a))
          }
        }
    }
    if (m) {
      if (Number.isFinite(at.x)) m.position.set(at.x, at.y, at.z)
      if (Number.isFinite(at.rot)) m.rotation.y = (at.rot * Math.PI) / 180
    }
    for (const row of labels.children)
      if (row.dataset.owner === id && Number.isFinite(at.x)) row.pos.copy(vec(at, row.offsetY || 0))
    arranged = false
    dirty = true
  }
  function project(p, dy = 0) {
    if (!arranged) cam.updateMatrixWorld()
    const a = vec(p, dy).project(cam)
    return {
      x: (a.x + 1) * 0.5 * canvas.clientWidth,
      y: (1 - a.y) * 0.5 * canvas.clientHeight,
      visible: a.z <= 1 && a.z >= -1,
    }
  }
  function ownedLabel(i, h, text, cl) {
    const a = label(i, h, text, cl)
    a.dataset.owner = i.id
    a.offsetY = h
  }
  // A DM can highlight a whole forest. Draw those rings together and reuse
  // a small set of legible labels as the camera moves between locations.
  let refreshHighlights, localPin
  function manyHighlights(rows) {
    const rings = new T.InstancedMesh(
      new T.RingGeometry(0.388, 0.45, 24).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthTest: false, depthWrite: false }),
      rows.length,
    )
    rings.renderOrder = 9
    rings.frustumCulled = false
    rings.instanceMatrix.setUsage(T.DynamicDrawUsage)
    marks.add(rings)
    const point = new T.Vector3(),
      at = new T.Matrix4(),
      color = new T.Color(),
      pool = []
    return (overview) => {
      let count = 0,
        tags = 0
      const width = canvas.clientWidth,
        height = canvas.clientHeight
      for (const { item, col } of rows) {
        const pos = dense.visiblePoint(item)
        if (!pos) continue
        rings.setMatrixAt(count, at.makeTranslation(pos.x, pos.y + 0.06, pos.z))
        rings.setColorAt(count++, color.set(col))
        if (overview || tags >= 44) continue
        const offset = 1.4 * (item.scale || 1)
        point.set(pos.x, pos.y + offset, pos.z).project(cam)
        if (Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || Math.abs(point.z) > 1) continue
        const x = point.x * width * 0.5,
          y = point.y * height * 0.5
        let free = true
        for (let j = 0; j < tags; j++)
          if (Math.abs(pool[j].px - x) < 86 && Math.abs(pool[j].py - y) < 26) {
            free = false
            break
          }
        if (!free) continue
        const a = (pool[tags] ??= label(pos, offset, ''))
        if (a.dataset.owner !== item.id) {
          a.dataset.owner = item.id
          a.textContent =
            (item.private || item.hidden ? '◆ ' : '') +
            (item.name || get(item.asset, item.pin)?.name || 'Piece')
        }
        a.pos.set(pos.x, pos.y + offset, pos.z)
        a.offsetY = offset
        a.px = x
        a.py = y
        a.hidden = false
        tags++
      }
      for (let j = tags; j < pool.length; j++) pool[j].hidden = true
      rings.count = count
      rings.instanceMatrix.needsUpdate = true
      if (rings.instanceColor) rings.instanceColor.needsUpdate = true
    }
  }
  function highlight() {
    if (!w) return
    arranged = false
    if (!opt.aiming && !capturing) trace()

    const key = canSculpt() ? JSON.stringify([w.id, opt.cells, opt.step]) : null
    if (stroke && key !== selectionKey) cancel()
    selectionKey = key
    for (let el of [...marks.children]) dispose(el)
    labels.replaceChildren()
    readout = null
    rings.clear()
    drawGuide(liftPreview || (!opt.aiming && itemsByID.get(opt.selected)), !!liftPreview)
    const ranks = new Map((opt.ordered || []).map((id, n) => [id, n]))
    opt.orderedSet = ranks
    const extras = []
    // The encounter highlights only actors present in this view. Remembered
    // portraits and remote districts never give us map coordinates.
    const turns = opt.encounter || {}
    for (let i of w.items) {
      const now = i.id === turns.current,
        next = !now && i.id === turns.next,
        mine = i.id === turns.mine
      const order = ranks.get(i.id) ?? -1,
        sel = i.id === opt.selected || order >= 0 || i.id === turns.selected
      if (
        sel ||
        now ||
        next ||
        i.role === 'pc' ||
        opt.highlights?.includes(i.role) ||
        i.private ||
        i.hidden
      ) {
        let col = sel
          ? '#fff3b3'
          : i.private || i.hidden
            ? '#d992ff'
            : i.role === 'pc'
              ? '#7bf7de'
              : i.role === 'monster'
                ? '#ff7f62'
                : '#ffd775'
        if (!sel && !now && !next && i.role !== 'pc' && w.items.length > 320) {
          extras.push({ item: i, col })
          continue
        }
        const d = get(i.asset, i.pin) || {}
        const radius = Math.max(
          0.13,
          Math.min(
            16,
            Math.max(i.baseWidth ?? d.baseWidth ?? 1, i.baseDepth ?? d.baseDepth ?? 1) *
              ((i.fixedBase ?? d.fixedBase) ? 1 : i.scale || 1) *
              (sel ? 0.62 : 0.45),
          ),
        )
        const baseRing = ring(i, radius, col, sel)
        rings.set(i.id, baseRing)
        if (now || next) {
          // A second broken ring stays legible when the same actor is selected.
          const r = radius + (now ? 0.14 : 0.09)
          const outer = new T.Mesh(
            new T.RingGeometry(
              r - (now ? 0.077 : 0.04),
              r,
              44,
              1,
              Math.PI * 0.15,
              Math.PI * (now ? 1.7 : 0.65),
            ),
            new T.MeshBasicMaterial({
              color: now ? '#ffad39' : '#a0dbff',
              transparent: true,
              opacity: 0.94,
              depthWrite: false,
              depthTest: false,
              side: T.DoubleSide,
            }),
          )
          outer.renderOrder = 10
          baseRing.add(outer)
        }
        if (
          sel ||
          now ||
          next ||
          mine ||
          i.private ||
          i.hidden ||
          opt.highlights?.includes(i.role) ||
          (opt.names && i.role === 'pc')
        )
          ownedLabel(
            i,
            Math.max(0.28, (d.bodyHeight ? d.bodyHeight + 0.19 : 1.4) * (i.scale || 1)),
            (order >= 0 ? order + 1 + ' · ' : '') +
              (now ? '▶ Now · ' : next ? '→ Next · ' : '') +
              (mine ? '◇ ' : '') +
              (i.private || i.hidden ? '◆ ' : '') +
              (i.name || get(i.asset)?.name || 'Piece'),
            (sel || now ? 'active' : '') + (now ? ' actor-now' : next ? ' actor-next' : ''),
          )
      }
    }
    refreshHighlights = extras.length ? manyHighlights(extras) : null
    selection = new T.Group()
    marks.add(selection)
    // A large joined plane is one fill and one outline batch, even on a phone.
    const fillVerts = [],
      segments = [],
      sideVerts = [],
      sideSegments = []
    function quad(v, fill, lines) {
      for (const k of [0, 2, 1, 0, 3, 2]) fill.push(...v[k])
      for (let j = 0; j < 4; j++) lines.push(...v[j], ...v[(j + 1) % 4])
    }
    for (const c of opt.cells || []) {
      const edge = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([x, z]) => [
        c.x + x * 0.49,
        (c.liquid &&
        !c.hideWater &&
        !cellsByID.get(c.id)?.hideWater &&
        (!opt.waterView || opt.waterView === 'above')
          ? c.level
          : heightAt(c, c.x + x * 0.49, c.z + z * 0.49)) + 0.04,
        c.z + z * 0.49,
      ])
      const lower = c.base ?? Math.min(-1, c.y - 0.1)
      if (opt.aimFace === 'bottom' || c.openTop) {
        for (const p of edge) p[1] = lower - 0.025
      }
      quad(edge, fillVerts, segments)
      const face = ['n', 'e', 's', 'w'].indexOf(opt.aimFace)
      if (face >= 0) {
        const a = edge[face],
          b = edge[(face + 1) % 4],
          h = c.openTop ? Math.max(c.y, lower + 1) : c.openBottom ? c.y - 1 : lower
        quad([a, b, [b[0], h, b[2]], [a[0], h, a[2]]], sideVerts, sideSegments)
      }
    }
    function batch(arr, color, lines, parent = selection, alpha) {
      if (!arr.length) return
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(arr, 3))
      const m = { color, transparent: true, depthWrite: false, depthTest: false }
      const obj = lines
        ? new T.LineSegments(g, new T.LineBasicMaterial(m))
        : new T.Mesh(
            g,
            new T.MeshBasicMaterial({
              ...m,
              opacity: alpha ?? (opt.painting ? 0.46 : 0.3),
              side: T.DoubleSide,
            }),
          )
      obj.renderOrder = lines ? 10 : 8
      parent.add(obj)
    }
    batch(fillVerts, opt.painting ? 0x75e5c5 : 0xffcc63, false)
    batch(segments, 0xffedb1, true)
    batch(sideVerts, 0x39cfbf, false)
    batch(sideSegments, 0xa9fff3, true)
    if (opt.footprint?.length) {
      const free = [],
        freeLines = [],
        blocked = [],
        blockedLines = []
      for (const tile of opt.footprint) {
        const y = (tile.y ?? opt.activePick?.y ?? 0) + 0.054
        const corners = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([x, z]) => [tile.x + x * 0.475 * (tile.width ?? 1), y, tile.z + z * 0.475 * (tile.depth ?? 1)])
        if (tile.conflict) {
          quad(corners, blocked, blockedLines)
          blockedLines.push(...corners[0], ...corners[2], ...corners[1], ...corners[3])
        } else quad(corners, free, freeLines)
      }
      batch(free, 0x29d0ab, false, marks, 0.25)
      batch(freeLines, 0xa1fedd, true, marks)
      batch(blocked, 0xeb4e54, false, marks, 0.35)
      batch(blockedLines, 0xffc09a, true, marks)
    }
    localPin = null
    const pick = opt.activePick
    const tileHere = pick?.cellId && cellsByID.get(pick.cellId)
    if (
      pick &&
      (opt.cutMode !== 'above' || (pick.itemId ? itemsByID.has(pick.itemId) : tileHere && !tileHere.cutCap))
    ) {
      const p = opt.activePick
      const tile = cellsByID.get(p.cellId)
      let normal
      if (p.face === 'top' && tile?.corners && (!tile.liquid || p.bed)) {
        const [nw, ne, se, sw] = tile.corners
        normal = (
          p.x - tile.x > p.z - tile.z
            ? new T.Vector3(nw - ne, 1, ne - se)
            : new T.Vector3(sw - se, 1, nw - sw)
        ).normalize()
      }
      const active = ring(p, 0.245, '#9fefff')
      const centre = ring(p, 0.072, '#ffffff')
      localPin = [active, centre]
      for (const m of localPin) {
        m.position.copy(vec(p, p.face === 'bottom' ? -0.025 : 0.065))
        m.material.depthWrite = false
        m.renderOrder = 14
        if (normal) m.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), normal)
        if (['n', 's', 'w', 'e'].includes(p.face)) {
          m.position.y = p.y
          m.rotation.set(0, ['w', 'e'].includes(p.face) ? Math.PI / 2 : 0, 0)
        }
      }
    }
    if (opt.pending) {
      const { at, text } = opt.pending
      ring(at, 0.55, '#ffd886')
      label(at, at.scale ? at.scale * 1.75 : 0.15, text, 'pending')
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

  const tracker = cutTracker(canvas, () => {
    arranged = false
    dirty = true
  })
  const fading = new Set()
  function stepFades(now) {
    for (const m of fading) {
      if (!m.parent) {
        fading.delete(m)
        continue
      }
      const d = m.userData
      const t = Math.min(1, Math.max(0, (now - d.fadeAt) / d.fadeMs))
      const opacity = d.fadeStart + (d.fadeGoal - d.fadeStart) * t
      d.actorOpacity = opacity
      fadeTo(m, opacity)
      if (t >= 1) fading.delete(m)
      dirty = true
    }
  }
  function arrange() {
    if (arranged || !terrain) return
    arranged = true
    cam.updateMatrixWorld()
    pieces.updateMatrixWorld()
    let explicit = liftPreview || opt.activePick || itemsByID.get(opt.selected)
    if (opt.cutMode && nav.mode === 'pin' && !liftPreview) {
      // A pin from the camera dial can differ from a selected miniature.
      if (
        !explicit ||
        Math.hypot(explicit.x - nav.target.x, explicit.z - nav.target.z, explicit.y - nav.target.y) > 1
      )
        explicit = nav.target
    }
    let f = tracker.focus(w, nav, cam, opt, explicit)
    if (opt.cut && !explicit && opt.waterView === 'under') f = terrain.userData.diveTarget(f)
    lastFocus = { x: f.x, y: f.y, z: f.z }
    const originalGrid = strata(opt.orientationWorld || w)
    const environment = environmentAt(w, originalGrid, cam.position, opt, get)
    horizon.set(environment, w, sun)
    canvas.dataset.environment = environment.kind
    const target = vec(f, f.cellId ? 0.02 : 0.35)
    const distance = cam.position.distanceTo(target)
    const r =
      opt.cut && distance > 0.05
        ? new T.Raycaster(cam.position, target.clone().sub(cam.position).normalize(), 0, distance - 0.04)
        : null
    const ids = new Set(
      r ? r.intersectObjects(pieces.children, true).map((h) => h.object.userData.itemId) : [],
    )
    const grid = opt.cut && opt.cutMode ? strata(w) : null
    const room = grid?.find(f)
    const surface = opt.cutMode === 'surface' || (opt.cutMode === 'auto' && !room?.roof)
    const sense = opt.cutSense === 'auto' ? (surface ? 'conservative' : 'standard') : opt.cutSense
    const gain = { minimal: 0, conservative: 1, wide: 1.28, maximum: 1.58 }[sense] ?? 1
    const radius = sense === 'minimal' ? 0.01 : cutRadius(opt.cutArea) * gain
    const inWindow =
      r && !(surface && ['conservative', 'minimal'].includes(sense))
        ? sceneryWindow(f, cam.position, radius)
        : null
    sectionDraw.start()
    const cutRoom = room && !room.c.cutCap ? room : null
    const ground = cutRoom
      ? cutRoom.c.liquid && opt.waterView !== 'under' && !cutRoom.c.hideWater
        ? (cutRoom.c.level ?? cutRoom.lo)
        : cutRoom.lo
      : (opt.floor ?? f.y)
    const section =
      r && ['auto', 'above'].includes(opt.cutMode)
        ? sectionPolicy(f, cam.position, ground, radius, opt, sectionDraw, grid)
        : null
    const policy = opt.cutMode ? { surface, protect: surface ? 0.8 : 0.08, section } : null
    terrain.userData.setFocus?.(opt.cut ? f : null, radius, cam.position, opt.shownSet, policy)
    dense.frame(cam, canvas.clientHeight, opt, r, inWindow, section)
    const distanceToMap = cam.position.distanceTo(nav.target)
    scene.fog.density =
      opt.waterView === 'under'
        ? Math.min(fogStrength, (0.42 + 0.35 * (1 - (opt.waterClarity ?? 0.65))) / Math.max(1, distanceToMap))
        : fogStrength * Math.min(1, 55 / distanceToMap)
    // Preserve a small visible centre on the whole-map view, even when
    // individual grid squares are only a few screen pixels wide.
    if (localPin) {
      const distanceToPin = cam.position.distanceTo(localPin[0].position)
      const focal = (canvas.clientHeight * 0.5) / Math.tan((cam.fov * Math.PI) / 360)
      const scale = Math.max(1, (6 * distanceToPin) / (0.245 * (focal || 1)))
      for (const m of localPin) m.scale.setScalar(scale)
    }
    refreshHighlights?.(distanceToMap > 74)
    for (let [id, { m }] of cache) {
      const item = itemsByID.get(id)
      const centred =
        !f.cellId &&
        !f.itemId &&
        Math.hypot(f.x - m.position.x, f.z - m.position.z) < 0.44 &&
        f.y >= m.position.y - 0.05 &&
        f.y <= m.position.y + Math.max(0.5, m.userData.localBounds.max.y * m.scale.y)
      const canFade =
        !centred &&
        !opt.shownSet?.has(id) &&
        id !== opt.selected &&
        !opt.orderedSet?.has(id) &&
        id !== f.itemId &&
        id !== f.id
      const actor = ['pc', 'monster', 'npc'].includes(item.role)
      const d = m.userData
      if (actor) {
        const lifted = canFade && !!section?.upstairs(m.position)
        m.visible = !lifted
        const ringHere = rings.get(id)
        if (ringHere) ringHere.visible = !lifted
        if (lifted) {
          d.faded = true
          if (d.fadeRing) d.fadeRing.visible = false
          continue
        }
        const opacity = canFade ? actorOpacity(m, r, ids.has(id), opt) : 1
        d.faded = opt.actorPass !== false && opacity < 0.5
        if (d.fadeRing && !d.fadeRing.parent) d.fadeRing = null
        if (opt.actorRing !== false && opacity < 0.94 && !rings.has(id)) {
          if (!d.fadeRing)
            d.fadeRing = ring(item, Math.max(0.17, Math.min(5, 0.4 * m.scale.y)), '#fff3bc', false)
          d.fadeRing.visible = true
          d.fadeRing.position.copy(m.position)
          d.fadeRing.position.y += 0.04
        } else if (d.fadeRing) d.fadeRing.visible = false
        if (opacity !== (d.fadeGoal ?? 1)) {
          d.fadeStart = d.actorOpacity ?? 1
          d.fadeGoal = opacity
          d.fadeAt = performance.now()
          d.fadeMs = opt.reducedMotion || !opt.cut || !canFade ? 0 : (opt.actorTime ?? 175)
          if (d.fadeMs) fading.add(m)
          else {
            fading.delete(m)
            d.actorOpacity = opacity
            fadeTo(m, opacity)
          }
        }
      } else {
        const architecture =
          section && canFade
            ? section.piece(item, m.position, m.scale.y, d.localBounds, get(item.asset, item.pin))
            : undefined
        if (architecture === true) {
          m.visible = false
          d.faded = true
          d.sectioned = true
          continue
        }
        if (d.sectioned) {
          m.visible = true
          d.sectioned = false
          d.faded = false
          fadeTo(m, 1)
        }
        const active =
          architecture !== false &&
          canFade &&
          (ids.has(id) || !!inWindow?.(item, m.position, m.scale.y, d.localBounds))
        if (active === !!d.faded) continue
        d.faded = active
        fadeTo(m, active ? 0.16 : 1)
      }
    }
    sectionDraw.finish()
  }
  // Optional ambient animation should never build a backlog in front of
  // the user's next input. Poll the prior GPU fence without stalling the CPU.
  // Input, camera and map updates always render as soon as they are ready.
  let lastDraw = null
  function forgetDraw() {
    if (lastDraw) gl.getContext().deleteSync(lastDraw)
    lastDraw = null
  }
  function animationBusy() {
    if (!lastDraw) return false
    const gpu = gl.getContext()
    return gpu.clientWaitSync(lastDraw, 0, 0) === gpu.TIMEOUT_EXPIRED
  }
  function frame(ms) {
    requestAnimationFrame(frame)
    if (!terrain || document.hidden) return
    const dt = Math.min(100, ms - prevTick) || 16
    prevTick = ms
    if (keys.size && !canKey()) keys.clear()
    const keyed = keys.size && nav.key(keys, dt)
    if (nav.tick(dt) || keyed) {
      framed = arranged = false
      dirty = true
      interactions = 1
      if (ms - prevMove > 110) {
        prevMove = ms
        sendCam(snap())
      }
    } else if (interactions) {
      interactions = 0
      sendCam(snap())
    }
    if (ms - prevFrame < (opt.quality === 'low' || opt.quality === 'ultra' ? 32 : 16) - 1) return
    if (falling.size) animateFalls(ms)
    if (fading.size) stepFades(ms)
    const blending = horizon.advance(ms, opt.reducedMotion)
    if (
      !dirty && !blending &&
      (opt.reducedMotion || !terrain.userData.animated || ms - prevFrame < (opt.quality === 'low' ? 60 : 33))
    )
      return
    if (!dirty && !blending && animationBusy()) return
    prevFrame = ms
    if (dirty) {
      arrange()
      const floorFocus = opt.floor == null ? nav.target : { ...lastFocus, y: opt.floor }
      bearings.draw(opt.bearings, cam, strata(opt.orientationWorld || w), floorFocus, opt.floor,
        itemsByID, cellsByID, (row) => cache.get(row.key)?.m.position)
      const overview = cam.position.distanceTo(nav.target) > 74 && w.items.length > 320
      if (!readDistance.hidden) {
        const v = project(readDistance.pos)
        readDistance.style.left = v.x + 'px'
        readDistance.style.top = v.y + 'px'
        readDistance.style.display = v.visible ? '' : 'none'
      }
      for (let a of labels.children) {
        if (
          a.hidden ||
          cache.get(a.dataset.owner)?.m.visible === false ||
          (overview && a.dataset.owner && !a.classList.contains('active'))
        ) {
          a.style.display = 'none'
          continue
        }
        let p = a.pos.clone().project(cam)
        a.style.display = Math.abs(p.z) > 1 ? 'none' : ''
        const pct = (p.x + 1) * 50
        if (a.classList.contains('pending') && pct >= 0 && pct <= 100) {
          const margin = (a.labelWidth ??= a.offsetWidth) / 2 + 6
          const x = (canvas.clientWidth * pct) / 100,
            left = Math.min(canvas.clientWidth - margin, Math.max(margin, x))
          a.style.left = left + 'px'
          a.style.setProperty('--tip', x - left + 'px')
        } else a.style.left = pct + '%'
        a.style.top = (1 - p.y) * 50 + '%'
      }
      document.documentElement.style.setProperty('--bearing', nav.yaw + 'rad')
    }
    terrain.userData.tick?.(opt.reducedMotion ? 0 : ms / 1000)
    forgetDraw()
    gl.render(scene, cam)
    if (!opt.reducedMotion && terrain.userData.animated) {
      const gpu = gl.getContext()
      lastDraw = gpu.fenceSync(gpu.SYNC_GPU_COMMANDS_COMPLETE, 0)
    }
    drawInfo = { calls: gl.info.render.calls, triangles: gl.info.render.triangles }
    dirty = false
  }
  requestAnimationFrame(frame)
  return {
    clear,
    show,
    cutFocus() {
      if (!terrain) return null
      arrange()
      return lastFocus ? { ...lastFocus } : null
    },
    elevate(i) {
      liftDial?.show(i)
    },
    hit(x, y, groundOnly = false) {
      return aim({ clientX: x, clientY: y }, groundOnly)
    },
    animating(id) {
      return falling.has(id)
    },
    stats() {
      return { ...dense.stats(), ...drawInfo, individual: cache.size, tiles: cellsByID.size }
    },
    trace,
    transform,
    project,
    cancel: stopInput,
    navigation,
    lockSelection,
    pinCentre() {
      if (!w) return false
      const rect = canvas.getBoundingClientRect()
      const hit = aim({ clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 })
      // A blank editing plane isn't a visible object. Retain the current
      // camera target when looking at the sky or outside the world.
      const target = (hit?.item || hit?.cell) && hit.point ? hit.point : nav.target
      settle()
      if (!nav.pin(target)) return false
      lockedItem = null
      framed = false
      changed()
      return true
    },
    release,
    ghostSide(dx, dz) {
      if (selection) {
        selection.position.x = dx
        selection.position.z = dz
        dirty = true
      }
    },
    ghostHeight(delta) {
      if (selection) {
        selection.position.y = delta
        dirty = true
      }
    },
    home,
    look,
    zoom,
    snap,
    setCam,
    mark(o) {
      if (o.shownCovers && o.shownCovers !== opt.shownCovers) opt.shownSet = new Set(o.shownCovers)
      Object.assign(opt, o)
      highlight()
    },
    cutArea(value) {
      opt.cutArea = value
      arranged = false
      dirty = true
    },
    grid(v) {
      terrain?.userData.setGrid?.(v)
      dirty = true
    },
    pan(v) {
      if (nav.moveFirst !== v) settle()
      nav.moveFirst = v
      describeControls()
    },
    shot() {
      arrange()
      gl.render(scene, cam)
      return canvas.toDataURL('image/png')
    },
  }
}
