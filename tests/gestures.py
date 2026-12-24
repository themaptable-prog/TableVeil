from testbase import *


def mock(r):
    if r.request.url.endswith("/app.js"):
        r.fulfill(
            body=(root / "app.js").read_text()
            + """
window.debug={get w(){return rendered},get base(){return base}, get shown(){return shown},get tool(){return tool},get plane(){return selectMode},get cells(){return cells},get order(){return order},get party(){return party},get queue(){return queue},get multi(){return multi},get selected(){return selected},get aim(){return ghostMark},get paint(){return painting},get opts(){return opts},tap,get,view,act,session,registry};""",
            content_type="text/javascript",
        )
    else:
        route(r)


def start(pw, width=390, height=844, quality="low", scale=0.5):
    b = launch(pw)
    c = b.new_context(
        viewport={"width": width, "height": height},
        device_scale_factor=scale,
        has_touch=True,
        service_workers="block",
    )
    c.add_init_script(
        "localStorage.setItem('tableveil.prefs',JSON.stringify({opts:{quality:'"
        + quality
        + "',reducedMotion:true}}))"
    )
    c.route("**/*", mock)
    p = load(c)
    p.wait_for_selector("#boot", state="detached", timeout=30000)
    p.locator('#lobby [data-a="continue"]').tap()
    p.locator('#hud [data-a="menu"]').wait_for()
    return b, c, p


with sync_playwright() as pw:
    b, c, p = start(pw, 390, 844, "low", 0.36)
    errors = []
    p.on("pageerror", lambda e: errors.append(e.stack))
    js = p.evaluate

    def act(*cmds):
        for cmd in cmds:
            js("x=>debug.act(x)", cmd)

    def point(x, z, y=0):
        a = js("([x,z,y])=>debug.view.project({x,y,z})", [x, z, y])
        assert 0 < a["x"] < 390 and 0 < a["y"] < 844, a
        return a["x"], a["y"]

    def tap(x, z, y=0):
        p.touchscreen.tap(*point(x, z, y))

    def drag(start, end, button="left"):
        p.mouse.move(*start)
        p.mouse.down(button=button)
        p.mouse.move(*end, steps=4)
        p.mouse.up(button=button)

    def center(selector):
        v = p.locator(selector).bounding_box()
        return v["x"] + v["width"] / 2, v["y"] + v["height"] / 2

    def state():
        return js(
            """[debug.tool,debug.cells,debug.plane,debug.order,debug.queue?.index,debug.selected,debug.w.items.map(i=>[i.asset,i.x,i.z,i.rot]),document.getElementById('notice').textContent]"""
        )

    try:
        act("new", "arena:1", "mode:Build")
        p.wait_for_timeout(220)
        assert js("debug.w.name==='Blank grid'")
        tap(0, 0)
        assert js(
            "debug.cells.length===1&&debug.plane==='one'&&!document.querySelector('#facing:not([hidden])')"
        )
        tap(0, 0)
        assert js("debug.cells.length===debug.w.cells.length&&debug.plane==='multi'")
        tap(1, 1)
        assert js("debug.cells.length===debug.w.cells.length-1")
        act("tilebox")
        tap(-1, -1)
        assert p.locator("#labels .pending").count() == 1
        tap(1, 1)
        assert (
            js("debug.cells.length===9") and not p.locator("#labels .pending").count()
        )
        x, y = center("#liftHandle")
        drag((x, y), (x, y - 44))
        assert js("debug.w.cells.filter(c=>c.y===.5).length===9")
        act("undo")
        assert js("debug.w.cells.every(c=>!c.y)")
        print("Single, connected plane, multi, opposite corners and drag lift passed")
        act("singleTile")
        tap(0, 0)
        act("up", "up", "up", "up")
        x, y = center("#sideHandle")
        p.touchscreen.tap(x, y)
        assert p.locator("#sideHandle output").text_content() == "East"
        drag((x, y), (x + 43, y))
        # The new span rests on the existing floor. Both blocks share X/Z.
        assert js(
            "debug.w.cells.filter(c=>c.x===1&&c.z===0).map(c=>[c.base,c.y]).sort((a,b)=>a[1]-b[1])"
        ) == [[-1, 0], [0, 1]]
        act("undo", "stop")
        assert js("debug.w.cells.filter(c=>c.x===1&&c.z===0).map(c=>[c.base,c.y])") == [
            [-1, 0]
        ]
        # Auto can cut the raised centre tile down to a non-pickable cap.
        # Expose the side before dragging it, then restore the camera layers.
        act("depth:off")
        assert not js("debug.opts.cut")
        p.wait_for_timeout(350)
        tap(0, 0.5, 0.5)
        assert js("debug.cells[0]==='c0_0'")
        drag(point(0, 0.5, 0.5), point(0, 1.5, 0.5))
        # The new span rests on the existing floor. Both blocks share X/Z.
        assert js(
            "debug.w.cells.filter(c=>c.x===0&&c.z===1).map(c=>[c.base,c.y]).sort((a,b)=>a[1]-b[1])"
        ) == [[-1, 0], [0, 1]]
        act("undo", "stop", "depth:auto", "use:wall", "brushstart")
        drag(point(-1, 1), point(1, 1))
        assert js(
            "debug.w.items.filter(i=>i.asset==='wall'&&i.rot===0&&i.z===1.5).length===3"
        )
        act("undo", "stop", "arena:1", "mode:Build")
        print("Side handle and aligned wall brush passed")
        act("paint", "liquid:lava", "brushstart")
        drag(point(-1, 0), point(1, 0))
        assert js("debug.w.cells.filter(c=>c.liquid==='lava').length===3")
        act("undo", "stop", "use:tree", "brushstart")
        for n in range(2):
            drag(point(-1, 0), point(1, 0))
        assert js("debug.w.items.length===3")
        act("undo", "stop", "use:smoke", "brushstart")
        drag(point(-1, 0), point(1, 0))
        assert js("debug.w.items.filter(i=>i.asset==='smoke').length===3")
        act("undo", "stop", "mode:Move")
        assert not js("debug.w.items.length")
        print(
            "Liquid, scenery and effect brushes, duplicate prevention and stroke undo passed"
        )
        act("use:hero")
        tap(-1, 0)
        act("use:ranger")
        tap(1, 0)
        act("stop")
        p.wait_for_timeout(120)
        assert js("debug.w.items.length===2")
        tap(-1, 0, 0.58)
        assert (
            js("debug.selected===debug.w.items[0].id")
            and p.locator("#facing").is_visible()
        )
        x, y = center("#facing")
        drag((x + 30, y), (x, y - 30))
        assert js("Math.abs(debug.w.items[0].rot-90)<3")
        drag(point(-1, 0, 0.55), point(0, 1))
        assert js("debug.w.items[0].z===1&&debug.w.items[0].x===0")
        act("undo", "stop", "multi")
        p.wait_for_timeout(120)
        tap(1, 0, 0.55)
        tap(-1, 0, 0.55)
        assert js("debug.order.join()==debug.w.items.map(i=>i.id).reverse().join()")
        act("sequence")
        assert p.locator("#labels .pending").count() == 1
        tap(0, -1)
        assert js("debug.w.items[1].z===-1&&debug.queue.index===1")
        act("backstep")
        assert js("debug.w.items[1].z===0&&debug.queue.index===0")
        tap(0, -1)
        tap(0, 1)
        assert js(
            "debug.w.items[1].z===-1&&debug.w.items[0].z===1&&debug.queue.index===2"
        )
        act("stop")
        print("DM dial, drag and ordered movement with per-step undo passed")
        assert js("debug.queue===null")
        act("arena:1", "mode:Move", "cut")
        # A simultaneous refresh on the other side of the screen must
        # not remove the marker button while the pointer is held.
        p.mouse.move(*center(".rightbar [data-a=markersVisible]"))
        p.mouse.down()
        act("multi")
        p.mouse.up()
        act("stop")
        assert js("!debug.opts.cut&&!debug.opts.showMarkers")

        def test_drag(button, pan):
            act("home")
            before = js("debug.view.snap()")
            drag((125, 315), (176, 328), button)
            p.wait_for_timeout(350)
            after = js("debug.view.snap()")
            # Looking turns about the eye in free mode. Truck/walk moves both.
            assert before["at"] != after["at"]
            assert pan == (before["pos"] != after["pos"]), (button, pan, before, after)

        test_drag("right", False)
        test_drag("left", True)
        act("pan")
        test_drag("left", False)
        test_drag("right", True)
        print("Cutaway, marker suppression and swapping camera buttons passed")
        cdp = c.new_cdp_session(p)

        def check_touch(fingers, pan):
            act("home")
            before = js("debug.view.snap()")

            def touch(name, dx):
                points = (
                    [dict(id=n + 1, x=113 + n * 92 + dx, y=317) for n in range(fingers)]
                    if name != "touchEnd"
                    else []
                )
                cdp.send(
                    "Input.dispatchTouchEvent", dict(type=name, touchPoints=points)
                )

            touch("touchStart", 0)
            for i in range(1, 6):
                touch("touchMove", i * 9)
            touch("touchEnd", 0)
            p.wait_for_timeout(350)
            after = js("debug.view.snap()")
            assert before["at"] != after["at"]
            assert pan == (before["pos"] != after["pos"])

            # Multi-touch events can include a small pinch about the pointer between touches.
            # Test orientation independently of the resulting translation.
            def bearing(v):
                import math

                return math.atan2(v["pos"][0] - v["at"][0], v["pos"][2] - v["at"][2])

            assert pan == (abs(bearing(before) - bearing(after)) < 0.01), (
                fingers,
                pan,
                before,
                after,
            )

        act("home")
        check_touch(1, False)
        check_touch(2, True)
        act("home", "pan")
        check_touch(1, True)
        check_touch(2, False)
        print("Single and two-finger touch gestures in both directions passed")
        assert not errors, errors
        print("PASS")
    except:
        print(state(), js("document.body.innerText.slice(0,500)"))
        raise
    finally:
        b.close()
