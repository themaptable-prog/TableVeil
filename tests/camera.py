"""Exercise TableVeil's default camera through the map's browser inputs."""

import math
import time

from testbase import base, launch, load, root, route, sync_playwright


def seam(r):
    if r.request.url != base + "app.js":
        return route(r)
    r.fulfill(
        content_type="text/javascript",
        body=(root / "app.js").read_text()
        + """
window.check = {
  setup() { setWorld(createWorld(1, 15)); switchMode('Move') },
  view, act
}
""",
    )


# Before the camera update, shared views only included these two vectors.
legacy = {"pos": [0, 6, 10], "at": [0, 0, 0]}


def subtract(a, b):
    return [x - y for x, y in zip(a, b)]


def angles(v):
    x, y, z = subtract(v["pos"], v["at"])
    return math.degrees(math.atan2(x, z)), math.degrees(math.atan2(y, math.hypot(x, z)))


def near(value, expected, tolerance=0.025):
    error = math.dist(value, expected) if isinstance(value, list) else abs(value - expected)
    assert error < tolerance, (value, expected, tolerance)


def check_pose(v, reference):
    assert v["mode"] == reference["mode"], (v, reference)
    for field in ("pos", "at", "lens", "roll"):
        near(v[field], reference[field], 0.002)


def translation(v):
    assert v["mode"] == "free", v
    near(v["lens"], 36)
    near(v["roll"], 0)
    d = subtract(v["pos"], legacy["pos"])
    near(d, subtract(v["at"], legacy["at"]))
    return d


def turned(v, before, yaw, pitch):
    a, b = angles(before)
    x, y = angles(v)
    near(abs(x - a), yaw, 0.08)
    near(abs(y - b), pitch, 0.08)
    assert v["mode"] == before["mode"], v
    if v["mode"] == "pin":
        near(v["at"], before["at"])
        near(math.dist(v["pos"], v["at"]), math.dist(before["pos"], before["at"]))
    else:
        near(v["pos"], before["pos"])
    near(v["lens"], before["lens"])
    near(v["roll"], before["roll"], 0.002)


def check_flying_turn(v, dx, dy, forward=True, pan=1.6, pedestal_gain=8):
    """Check both look axes and flight independently of the easing order."""
    assert v["mode"] == "free", v
    near(v["lens"], 36)
    near(v["roll"], 0)
    yaw, pitch = subtract(angles(v), angles(legacy))
    near(yaw, -dx * 22 * 0.7 * pan / 100, 0.08)
    near(pitch, 0 if pedestal_gain else dy * 22 * 0.49 / 100, 0.08)
    if pedestal_gain:
        x, y, z = subtract(v["pos"], legacy["pos"])
        flight_height = math.copysign(math.hypot(x, z) * 0.6, z)
        tolerance = abs(flight_height) * (1 / math.cos(math.radians(yaw / 2)) - 1)
        near(y - flight_height, -dy * pedestal_gain / 100, 0.025 + tolerance)
    dz = v["pos"][2] - legacy["pos"][2]
    assert (dz < -0.05 if forward else dz > 0.05), v
    near(math.dist(v["pos"], v["at"]), math.dist(legacy["pos"], legacy["at"]))


def run(browser):
    c = browser.new_context(
        viewport={"width": 390, "height": 844},
        device_scale_factor=0.5,
        user_agent="Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
        is_mobile=True,
        has_touch=True,
        service_workers="block",
    )
    c.route("**/*", seam)
    c.add_init_script(
        "localStorage.setItem('tableveil.prefs',"
        "JSON.stringify({opts:{quality:'low',reducedMotion:true}}))"
    )
    p = load(c)
    errors = []
    p.on("pageerror", lambda e: errors.append(e.stack))
    p.wait_for_selector("#boot", state="detached")
    p.locator('#lobby [data-a="continue"]').tap()
    p.locator('#hud [data-a="menu"]').wait_for()
    js = p.evaluate
    js("check.setup()")
    cd = c.new_cdp_session(p)

    def pose():
        # Allow the double-tap interval to pass, then wait for easing to
        # actually finish, even on a slow software renderer.
        p.wait_for_timeout(320)
        js("check.previous = null")
        p.wait_for_function("""() => {
            const previous=check.previous
            check.previous=JSON.stringify(check.view.snap())
            return check.previous===previous
        }""")
        assert not errors, errors
        return js("check.view.snap()")

    def reset(camera=legacy):
        js("v => check.view.setCam(v)", camera)

    def device(name):
        js("check.act('camera')")
        p.select_option('select[data-f="nav.device"]', name)
        assert js("JSON.parse(localStorage.getItem('tableveil.prefs')).opts.camera.device") == name
        js("check.act('close')")

    def touch(kind, points, when=None):
        cd.send(
            "Input.dispatchTouchEvent",
            {
                "type": "touch" + kind,
                "timestamp": time.time() if when is None else when,
                "touchPoints": [dict(id=i + 1, x=x, y=y) for i, (x, y) in enumerate(points)],
            },
        )

    def drag(dx=0, dy=0, fingers=1, spread=0, duration=0.16):
        start = [(145, 300), (245, 300), (195, 365)][:fingers]
        end = [(x + dx + (2 * i - 1) * spread, y + dy) for i, (x, y) in enumerate(start)]
        # Replay exact event intervals so that speed-dependent distances
        # are independent of the machine running the browser.
        now = time.time()
        touch("Start", start, now - duration)
        touch("Move", end, now)
        touch("End", [])
        return pose()

    def mouse(button, dx, dy):
        p.mouse.move(500, 320)
        p.mouse.down(button=button)
        p.mouse.move(500 + dx, 320 + dy, steps=3)
        p.mouse.up(button=button)
        return pose()

    def wheel(dx, dy, ctrl=False):
        # Convert CSS pixels to CDP pixels. Chromium emits Ctrl + wheel for a pinch.
        dpr = js("devicePixelRatio")
        js("addEventListener('wheel', e => check.scroll=e, {capture:true,once:true})")
        p.mouse.move(500, 320)
        if ctrl:
            p.keyboard.down("Control")
        p.mouse.wheel(dx * dpr, dy * dpr)
        if ctrl:
            p.keyboard.up("Control")
        current = pose()
        assert js("check.scroll.defaultPrevented"), "The browser could scroll or zoom the page"
        return current

    reset()
    free = dict(legacy, mode="free", lens=36, roll=0)
    check_pose(pose(), free)
    reset(dict(legacy, roll=0.6))
    check_pose(pose(), free)
    near(translation(drag(dx=50)), [3 * 1.15, 0, 0])
    reset()
    js("check.act('settings')")
    assert p.locator("#sheet").is_visible()
    check_pose(pose(), free)
    near(translation(drag(dx=50)), [3 * 1.15, 0, 0])
    js("check.act('close')")
    reset()
    near(translation(drag(dy=-40)), [0, 0, -2.4])
    reset()
    near(translation(drag(dy=-40, duration=0.08)), [0, 0, -2.4 * 2**1.09])
    reset()
    near(translation(drag(dy=-50, fingers=3)), [0, 0.5, 0])
    for gap in (8, -8):
        reset()
        dx, dy, dz = translation(drag(fingers=2, spread=gap))
        assert dz * gap < 0, (gap, dz)
        near([dx, dy], [0, 0.6 * dz])
        scale = abs(math.log((100 + 2 * gap) / 100))
        ratio = scale * 210 / (0.16 * 250)
        near(math.hypot(dx, dy, dz), scale * 21 * ratio ** (0.78 if gap > 0 else 0.63))
    reset()
    key = p.locator("#hud .camera-key")
    assert key.locator("small:visible").inner_text() == "Move"
    for dy in [-50, 50]:
        reset()
        near(translation(drag(dy=dy, fingers=2)), [0, -dy * 8 / 100, 0])
    reset()
    turned(drag(50, 0, 2), free, 22 * 0.7 * 1.6 / 2, 0)
    key.tap()
    assert key.locator("small:visible").inner_text() == "View"
    reset()
    turned(drag(0, -50), free, 0, 22 * 0.49 / 2)
    reset()
    near(translation(drag(dx=40, fingers=2)), [2.4 * 1.15, 0, 0])
    for dy, spread in [(-40, 8), (40, -8)]:
        reset()
        tilt = drag(dy=dy, fingers=2)
        turned(tilt, free, 0, abs(dy) * 22 * 0.49 / 100)
        near(angles(tilt)[1] - angles(free)[1], dy * 22 * 0.49 / 100)
        reset()
        dx, height, dz = translation(drag(fingers=2, spread=spread))
        assert dz * spread < 0
        near([dx, height], [0, 0.6 * dz])
        reset()
        check_flying_turn(drag(dy=dy, fingers=2, spread=spread), 0, dy, forward=spread > 0, pedestal_gain=0)
    reset()
    normal = drag(dy=-40, fingers=2, spread=8)
    for enabled in (True, False):
        js("check.act('camera')")
        p.locator('[data-a=viewPedestal]').click()
        js("check.act('close')")
        reset()
        result = drag(dy=-40, fingers=2, spread=8)
        near(list(angles(result)), list(angles(normal)))
        near(subtract(result["pos"],normal["pos"]), [0, 3.2 if enabled else 0, 0], 0.11)
    reset()
    near(translation(drag(dy=-50, fingers=3)), [0, .5, 0])
    key.tap()
    assert key.locator("small:visible").inner_text() == "Move"
    print("Portrait Move pedestal in both directions, View tilt and pinch flight separately and together, and three-finger height passed")

    # Both signals arrive in a single sample. Exercise both pinch directions
    # and cases where either the span or the midpoint moves farther.
    for dx, dy, spread in [(40, -30, 8), (-12, 10, -20)]:
        reset()
        check_flying_turn(drag(dx, dy, 2, spread), dx, dy, forward=spread > 0)

    # Keep the same pointer IDs down across several rendered frames. Testing
    # only the release would let the browser coalesce these moves into one.
    for moves in [
        [(24, -18, 0), (24, -18, 8), (40, -30, 8)],
        [(0, 0, 8), (40, -30, 8)],
    ]:
        reset()
        touch("Start", [(145, 300), (245, 300)])
        for dx, dy, spread in moves:
            touch("Move", [(145 + dx - spread, 300 + dy), (245 + dx + spread, 300 + dy)])
            js("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")
        touch("End", [])
        check_flying_turn(pose(), 40, -30)
    print("Simultaneous pan, pedestal and flight plus mid-gesture changes in both directions passed")

    reset()
    p.touchscreen.tap(195, 422)
    check_pose(pose(), free)
    p.locator('[data-a="focusLock"]:visible').tap()
    pinned = pose()
    assert pinned["mode"] == "pin", pinned
    near(pinned["pos"], free["pos"])
    near(pinned["at"], free["at"], 0.06)
    touch("Start", [(145, 300)])
    p.locator('select[data-f="nav.device"]').wait_for(timeout=3500)
    touch("End", [])
    js("check.act('close')")
    check_pose(pose(), pinned)
    orbit = drag(50, -50)
    turned(orbit, pinned, 11 * 1.6, 11)
    check_pose(drag(fingers=2, spread=8), orbit)
    zoom = math.degrees(2 * math.atan(math.tan(math.radians(18)) * math.exp(-50 / 210)))
    combined = drag(50, -50, 2)
    turned(combined, dict(orbit, lens=zoom), 11 * 1.6, 0)
    zoomed_orbit = drag(50)
    turned(zoomed_orbit, combined, 11 * 1.6, 0)
    p.touchscreen.tap(165, 402)
    check_pose(pose(), zoomed_orbit)
    key.tap()
    released = pose()
    assert released["mode"] == "free", released
    near(released["lens"], 36)
    near(released["pos"], zoomed_orbit["pos"])
    near(list(angles(released)), list(angles(zoomed_orbit)))
    print("Explicit lock, simultaneous orbit and zoom, stable selection and Lens release passed")

    reset()
    check_pose(pose(), free)
    reset(combined)
    check_pose(pose(), combined)
    p.set_viewport_size({"width": 1100, "height": 720})
    check_pose(pose(), combined)
    reset()
    near(translation(drag(dx=50)), [3 * 1.1, 0, 0])
    reset()
    near(translation(drag(dy=-50, fingers=2)), [0, 0.5, 0])
    reset()
    device("mouse")
    near(translation(mouse("left", 50, -50)), [1.5, 0, -1.5])
    reset()
    near(translation(mouse("middle", 0, -50)), [0, 1.5, 0])
    reset()
    turned(mouse("right", 50, -50), free, 33, 33)
    reset()
    shift = translation(wheel(0, 100))
    near(math.dist(shift, [0, 0, 0]), 0.42)
    assert shift[2] > 0
    reset()
    key.click()
    assert key.locator("small:visible").inner_text() == "View"
    assert translation(wheel(0, -100))[2] < 0
    reset()
    p.mouse.click(550, 360)
    check_pose(pose(), free)
    p.locator('[data-a="focusLock"]:visible').click()
    focus = pose()
    assert focus["mode"] == "pin", focus
    turned(mouse("left", 50, -50), focus, 33, 33)
    reset(focus)
    raised = mouse("right", -50, -50)
    near(subtract(raised["pos"], focus["pos"]), [0, 1.5, 0])
    near(raised["at"], focus["at"])
    near(raised["lens"], math.degrees(2 * math.atan(math.tan(math.radians(18)) * math.exp(-150 / 210))))
    closer = wheel(0, -100)
    assert closer["lens"] < raised["lens"]
    check_pose(closer, dict(raised, lens=closer["lens"]))
    key.click()
    released = pose()
    assert released["mode"] == "free", released
    near(released["lens"], 36)
    assert key.locator("small:visible").inner_text() == "View"
    key.click()
    print("Shared camera compatibility, desktop drags, wheel flight and Lens zoom passed")

    reset()
    device("trackpad")
    near(translation(mouse("left", 50, 0)), [3, 0, 0])
    reset()
    turned(wheel(-50, 50), free, 22 * 0.7 / 2, 22 * 0.49 / 2)
    reset()
    dx, dy, dz = translation(wheel(0, -5, ctrl=True))
    assert dz < 0
    near([dx, dy], [0, 0.6 * dz])
    reset()
    # A trackpad can send horizontal motion with a pinch, then plain
    # two-axis scroll events in the same burst.
    dpr = js("devicePixelRatio")
    for x, y, modifiers in [(-20, -5, 2), (-20, 30, 0)]:
        cd.send(
            "Input.dispatchMouseEvent",
            dict(type="mouseWheel", x=500, y=320, deltaX=x * dpr, deltaY=y * dpr, modifiers=modifiers),
        )
    check_flying_turn(pose(), 40, -30, pan=1, pedestal_gain=0)
    reset(focus)
    turned(wheel(-50, 50), dict(focus, lens=zoom), 11, 0)
    reset(focus)
    turned(mouse("left", 50, -50), focus, 11, 11)
    print("Trackpad drag, pan, tilt and flight plus pinned orbit and zoom passed")

    # An ordinary wheel notch and horizontal trackpad scroll should still
    # work in the default mode. Leave ambiguous devices to the manual choice.
    reset()
    device("auto")
    shift = translation(wheel(0, 100))
    near(math.dist(shift, [0, 0, 0]), 0.42)
    assert shift[2] > 0
    reset(focus)
    turned(wheel(-50, 0), focus, 11, 0)
    reset(focus)
    js("check.act('camera')")
    p.locator('[data-a="cameraReverse"]').click()
    js("check.act('close')")
    turned(wheel(50, -50), dict(focus, lens=zoom), 11, 0)
    js("check.act('camera')")
    p.locator('input[data-f="nav.mouseGain"]').fill("2")
    device("mouse")
    reset()
    near(translation(mouse("left", 50, 0)), [1, 0, 0])
    js("check.act('camera')")
    p.locator('[data-a="cameraReset"]').click()
    assert js("check.view.navigation().device==='auto' && !check.view.navigation().reversePad")
    js("check.act('close')")
    reset()
    near(translation(mouse("left", 50, 0)), [1.5, 0, 0])
    print("Auto detection, reversed scrolling, saved controls, sensitivity and reset passed")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = launch(pw)
        try:
            run(browser)
        finally:
            browser.close()
