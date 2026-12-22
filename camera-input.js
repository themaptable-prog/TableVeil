// Recognise complete touch chords before routing their deltas. The camera
// and editor share pointer capture, but only one consumes a primary drag.
export function attachInput(canvas, { onInput, onTap, getConfig, onRepeat, onCancel }) {
  const points = new Map(),
    origins = new Map()
  const listen = (target, type, fn) => target.addEventListener(type, fn, { passive: false })
  const options = () => getConfig?.() || {}
  const enabled = () => options().enabled !== false
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
  let base, last, locked, mouseButton, family, candidate, priorTap
  let frame = 0,
    wheelTimer = 0,
    holdTimer = 0,
    pairTimer = 0,
    webkit = null,
    consumed = false
  let padBurst = false,
    lastPad = false,
    padDrag = false
  const clocks = new Map()
  let downTime = 0,
    moveTime = 0
  const stamp = (e) => (Number.isFinite(e.timeStamp) ? e.timeStamp : performance.now())
  function post(payload, time, channel = payload.source, start = downTime) {
    const prev = clocks.get(channel) ?? start
    const dt = prev == null ? 1000 / 60 : Math.max(1, time - prev)
    clocks.set(channel, time)
    onInput({ ...payload, dt })
  }

  function sample() {
    const p = [...points.values()]
    const x = p.reduce((a, b) => a + b.x, 0) / p.length
    const y = p.reduce((a, b) => a + b.y, 0) / p.length
    if (p.length !== 2) return { x, y, p }
    return { x, y, p, span: distance(p[0], p[1]) }
  }
  function resetBaseline(t = performance.now()) {
    cancelAnimationFrame(frame)
    clearTimeout(pairTimer)
    frame = pairTimer = 0
    base = last = points.size ? sample() : null
    locked = null
    downTime = moveTime = t

    clocks.clear()
  }
  function invalidateTap() {
    clearTimeout(holdTimer)
    holdTimer = 0
    priorTap = candidate = null
  }
  function hold() {
    if (!enabled()) return cancel()
    flush()
    if (!candidate || candidate.released || points.size !== candidate.fingers) return
    const fingers = candidate.fingers
    invalidateTap()
    if (!options().browse) return
    consumed = true
    const { x, y } = sample()
    onTap({ x, y, family, fingers, count: 1, hold: true })
  }

  // A browser reports one event per finger. Measure the combined gesture once
  // per frame so a parallel swipe cannot lock to an intermediate pinch.
  function emit(immediate = false) {
    frame = 0
    if (!points.size || points.size > 3 || consumed || candidate?.released || !enabled()) return
    const now = sample()
    const pair = points.size === 2
    // Touch hardware reports each finger independently. With a slow frame,
    // the first contact of a parallel swipe can look exactly like a pinch.
    // Give its partner one sampling interval before locking the gesture.
    if (pair && !locked && !immediate) {
      const moved = now.p.map((p, i) => distance(p, base.p[i]))
      if (Math.min(...moved) < 1 && Math.max(...moved) > 1) {
        if (!pairTimer)
          pairTimer = setTimeout(() => {
            pairTimer = 0
            cancelAnimationFrame(frame)
            emit(true)
          }, 38)
        return
      }
      clearTimeout(pairTimer)
      pairTimer = 0
    }
    // Lock pinch even while pinned, where its action is disabled. A little
    // centroid drift during a pinch must never trigger roll or lens zoom.
    if (!locked) {
      const swipe = distance(now, base) / 4
      const pinch = pair && Math.min(base.span, now.span) >= 5 ? Math.abs(now.span - base.span) / 5 : 0
      if (swipe < 1 && pinch < 1) return
      locked = pinch >= 1 && pinch * 1.15 > swipe ? 'pinch' : 'drag'
      invalidateTap()
    }
    const prev = last
    last = now
    if (locked === 'pinch') {
      if (Math.min(now.span, prev.span) < 5 || now.span === prev.span) return
      const amount = Math.log(now.span / prev.span)
      post({ source: amount > 0 ? 'pinchOut' : 'pinchIn', amount }, moveTime, 'pinch')
    } else {
      const source = family === 'touch' ? ['', 'one', 'two', 'three'][points.size] : mouseButton
      const dx = now.x - prev.x,
        dy = now.y - prev.y
      if (dx || dy) post({ source, dx, dy, pad: padDrag }, moveTime)
    }
  }
  function flush() {
    if (!frame && !pairTimer) return
    cancelAnimationFrame(frame)
    clearTimeout(pairTimer)
    pairTimer = 0
    emit(true)
  }
  function release(id) {
    points.delete(id)
    origins.delete(id)
    try {
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    } catch {}
  }
  function cancel() {
    for (const id of points.keys()) release(id)
    resetBaseline()
    clearTimeout(wheelTimer)
    wheelTimer = 0
    webkit = null
    invalidateTap()
    consumed = false
    onCancel?.()
  }
  function down(e) {
    if (!enabled() || points.has(e.pointerId) || e.button < 0 || e.button > 2) return
    const kind = e.pointerType === 'touch' ? 'touch' : 'mouse'
    if (points.size && (kind !== family || kind !== 'touch')) return
    e.preventDefault()
    if (wheelTimer || webkit) {
      clearTimeout(wheelTimer)
      wheelTimer = 0
      webkit = null
      invalidateTap()
    }
    flush()
    family = kind
    mouseButton =
      e.pointerType === 'pen'
        ? 'left'
        : e.button === 2
          ? 'right'
          : e.button === 1
            ? 'middle'
            : e.ctrlKey
              ? 'ctrl'
              : e.altKey
                ? 'alt'
                : e.shiftKey
                  ? 'shift'
                  : 'left'
    const device = options().device
    padDrag = e.pointerType === 'mouse' && (device === 'trackpad' || (device === 'auto' && lastPad))
    const p = { x: e.clientX, y: e.clientY }
    if (!points.size) {
      consumed = false
      candidate = options().browse && (family === 'touch' || mouseButton === 'left') ? {} : null
    }
    origins.set(e.pointerId, p)
    points.set(e.pointerId, p)
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {}
    resetBaseline(stamp(e))
    if (candidate && !candidate.released && points.size <= 3) {
      const delay = 520
      const time = performance.now()
      const twice = !!(
        priorTap &&
        priorTap.family === family &&
        priorTap.fingers === points.size &&
        time - priorTap.time < 290 &&
        distance(priorTap, sample()) < (family === 'touch' ? 26 : 9)
      )
      if (twice) onRepeat?.()
      candidate = { fingers: points.size, expires: time + delay, twice }
      clearTimeout(holdTimer)
      holdTimer = setTimeout(hold, delay)
    } else invalidateTap()
  }
  function move(e) {
    const old = points.get(e.pointerId)
    if (!old) return
    if (!enabled()) return cancel()
    if (e.cancelable) e.preventDefault()
    if (consumed) return
    const next = { x: e.clientX, y: e.clientY }
    if (old.x === next.x && old.y === next.y) return
    points.set(e.pointerId, next)
    moveTime = stamp(e)
    if (candidate && distance(next, origins.get(e.pointerId)) > 7) invalidateTap()
    if (points.size === 1) emit()
    else if (!frame) frame = requestAnimationFrame(() => emit())
  }
  // Capture a tap at the centroid just before the first release. Keep its
  // original finger count through staggered pointerup events.
  function up(e) {
    if (!points.has(e.pointerId)) return
    if (!enabled()) return cancel()
    move(e)
    flush()
    clearTimeout(holdTimer)
    holdTimer = 0
    const time = performance.now()
    if (candidate && !candidate.released) {
      if (time >= candidate.expires) hold()
      else candidate.released = { ...sample(), time }
    }
    // A lingering contact after a pinch must not turn into a fresh drag.
    if (points.size > 1 && !candidate) consumed = true
    release(e.pointerId)
    resetBaseline(stamp(e))
    if (points.size) return
    const p = candidate?.released
    const fingers = candidate?.fingers,
      twice = candidate?.twice
    candidate = null
    consumed = false
    if (!p || time - p.time > 300) {
      priorTap = null
      return
    }
    priorTap = twice ? null : { x: p.x, y: p.y, family, fingers, time }
    onTap?.({ x: p.x, y: p.y, family, fingers, hold: false, count: twice ? 2 : 1 })
  }
  const interrupted = (e) => {
    if (points.has(e.pointerId)) cancel()
  }
  listen(canvas, 'pointerdown', down)
  listen(canvas, 'pointermove', move)
  listen(canvas, 'pointerup', up)
  listen(canvas, 'pointercancel', interrupted)
  listen(canvas, 'lostpointercapture', interrupted)
  listen(canvas, 'contextmenu', (e) => {
    if (enabled()) e.preventDefault()
  })
  listen(canvas, 'auxclick', (e) => {
    if (enabled()) e.preventDefault()
  })
  listen(canvas, 'wheel', (e) => {
    if (!enabled()) return
    e.preventDefault()
    if (webkit || (points.size && family === 'touch')) return
    // Chrome exposes a wheel and a trackpad as WheelEvents. Stay with
    // one interpretation through a burst, including its inertial tail.
    const { device, reversePad } = options()
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 800 : 1
    const x = e.deltaX * unit,
      y = e.deltaY * unit
    if (!x && !y) return
    const pinch = e.ctrlKey && device !== 'mouse'
    if (!wheelTimer || pinch) {
      const fine = e.deltaMode === 0 && (x !== 0 || Math.abs(y) < 48 || !Number.isInteger(y))
      lastPad = padBurst = device === 'trackpad' || (device === 'auto' && (pinch || fine))
    }
    invalidateTap()
    clearTimeout(wheelTimer)
    wheelTimer = setTimeout(() => {
      wheelTimer = 0
      clocks.delete('scroll')
    }, 135)
    const sign = reversePad ? 1 : -1
    if (pinch) post({ source: 'trackpad', pad: true, amount: -y * 0.01 }, stamp(e), 'scroll', null)
    else if (padBurst) post({ source: 'two', pad: true, dx: sign * x, dy: sign * y }, stamp(e), 'scroll', null)
    else post({ source: 'wheel', amount: -(y || x) * 0.0012 }, stamp(e), 'scroll', null)
  })

  // Safari desktop delivers native trackpad magnification as GestureEvents.
  // On iOS use the individual pointers above and ignore the parallel stream.
  listen(canvas, 'gesturestart', (e) => {
    if (!enabled()) return
    e.preventDefault()
    if (points.size) return
    if (wheelTimer) cancel()
    invalidateTap()
    resetBaseline(stamp(e))
    if (options().device === 'mouse') return
    lastPad = true
    webkit = e.scale || 1
  })
  listen(canvas, 'gesturechange', (e) => {
    if (!enabled()) return
    e.preventDefault()
    if (!webkit || points.size || !(e.scale > 0)) return
    post({ source: 'trackpad', pad: true, amount: Math.log(e.scale / webkit) }, stamp(e))
    webkit = e.scale
  })
  listen(canvas, 'gestureend', (e) => {
    if (!webkit) return
    e.preventDefault()
    webkit = null
  })
  listen(window, 'blur', cancel)
  listen(window, 'pagehide', cancel)
  listen(document, 'visibilitychange', () => {
    if (document.hidden) cancel()
  })
  cancel.resetDevice = () => {
    lastPad = padBurst = false
    clearTimeout(wheelTimer)
    wheelTimer = 0
    webkit = null
    clocks.delete('scroll')
  }
  return cancel
}
