// Recognise complete touch chords before routing their deltas. The camera
// and editor share pointer capture, but only one consumes a primary drag.
export function attachInput(canvas, { onInput, onTap, getConfig, onCancel }) {
  const points = new Map(),
    origins = new Map()
  const listen = (target, type, fn) => target.addEventListener(type, fn, { passive: false })
  const options = () => getConfig?.() || {}
  const enabled = () => options().enabled !== false
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
  let last, dragStart, spanStart, dragging, pinching, mouseButton, family, candidate, priorTap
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
    last = dragStart = points.size ? sample() : null
    spanStart = last?.span
    dragging = pinching = false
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

  // Each contact has its own pointer events. Read the pair together so that
  // updating one half of a parallel swipe doesn't create a spurious pinch.
  function emit(immediate = false) {
    frame = 0
    if (!points.size || points.size > 3 || consumed || candidate?.released || !enabled()) return
    const now = sample()
    const pair = points.size === 2
    if (pair && !immediate) {
      const moved = now.p.map((p, i) => distance(p, last.p[i]))
      if (Math.min(...moved) === 0 && Math.max(...moved) > 0) {
        if (!pairTimer)
          pairTimer = setTimeout(() => {
            pairTimer = 0
            cancelAnimationFrame(frame)
            emit(true)
          }, 16)
        return
      }
      clearTimeout(pairTimer)
      pairTimer = 0
    }
    // The midpoint steers and the span flies. Each has its own slop and
    // baseline so either can start, stop or reverse during the same contact.
    if (dragging || distance(now, dragStart) >= 4) {
      if (!dragging) invalidateTap()
      dragging = true
      const source = family === 'touch' ? ['', 'one', 'two', 'three'][points.size] : mouseButton
      const dx = now.x - dragStart.x,
        dy = now.y - dragStart.y
      dragStart = now
      if (dx || dy) post({ source, dx, dy, pad: padDrag }, moveTime)
    }
    if (pair) {
      // Rebase near coincident fingertips, where a scale ratio is unstable.
      if (Math.min(now.span, spanStart) < 5) {
        spanStart = now.span
        pinching = false
        clocks.set('pinch', moveTime)
      } else if (now.span === spanStart) {
        // A long pan before the next pinch isn't part of the pinch duration.
        clocks.set('pinch', moveTime)
      } else if (pinching || Math.abs(now.span - spanStart) >= 5) {
        if (!pinching) invalidateTap()
        pinching = true
        const amount = Math.log(now.span / spanStart)
        spanStart = now.span
        post({ source: amount > 0 ? 'pinchOut' : 'pinchIn', amount }, moveTime, 'pinch')
      }
    }
    last = now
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
    if (!enabled() || points.has(e.pointerId) || e.button < 0) return
    const kind = e.pointerType === 'touch' ? 'touch' : 'mouse'
    if (points.size && (kind !== family || kind !== 'touch')) return
    if (e.button <= 2) e.preventDefault()
    if (wheelTimer || webkit) {
      clearTimeout(wheelTimer)
      wheelTimer = 0
      webkit = null
      invalidateTap()
    }
    flush()
    family = kind
    mouseButton =
      e.button > 2 && family === 'mouse'
        ? 'extra' + e.button
        : e.pointerType === 'pen'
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
    padDrag =
      e.button <= 2 && e.pointerType === 'mouse' && (device === 'trackpad' || (device === 'auto' && lastPad))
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
    if ((webkit && e.ctrlKey) || (points.size && family === 'touch')) return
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
      lastPad = padBurst = device === 'trackpad' || (device === 'auto' && (pinch || !!webkit || fine))
    }
    invalidateTap()
    clearTimeout(wheelTimer)
    wheelTimer = setTimeout(() => {
      wheelTimer = 0
      clocks.delete('scroll')
      clocks.delete('magnify')
    }, 135)
    const sign = reversePad ? 1 : -1
    if (!padBurst) return post({ source: 'wheel', amount: -(y || x) * 0.0012 }, stamp(e), 'scroll', null)
    // A Ctrl-wheel Y delta describes scale. Keep any simultaneous horizontal
    // scroll and interleaved normal scroll without counting scale as tilt.
    if (x || (!pinch && y))
      post({ source: 'two', pad: true, dx: sign * x, dy: pinch ? 0 : sign * y }, stamp(e), 'scroll', null)
    if (pinch && y) post({ source: 'trackpad', pad: true, amount: -y * 0.01 }, stamp(e), 'magnify', null)
  })

  // Safari desktop delivers native trackpad magnification as GestureEvents.
  // On iOS use the individual pointers above and ignore the parallel stream.
  listen(canvas, 'gesturestart', (e) => {
    if (!enabled()) return
    e.preventDefault()
    if (points.size) return
    if (options().device === 'mouse') return
    invalidateTap()
    clocks.set('trackpad', stamp(e))
    lastPad = padBurst = true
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
    clocks.delete('magnify')
  }
  return cancel
}
