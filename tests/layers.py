"""Phone UI checks for stacked blocks, private focus, limits and reversible edits."""

from testbase import launch, root, route, load, sync_playwright


def serve(req):
    if req.request.url.endswith("/app.js"):
        req.fulfill(
            body=(root / "app.js").read_text()
            + """
window.layers={
  act,view,
  get stack(){return rendered.cells.filter(c=>c.x===0&&c.z===0).sort((a,b)=>a.y-b.y)},
  get world(){return rendered},get pick(){return activePick},get cells(){return cells},get face(){return face}
}""",
            content_type="text/javascript",
        )
    else:
        route(req)


with sync_playwright() as pw:
    browser = launch(pw)
    context = browser.new_context(
        viewport={"width": 390, "height": 844},
        has_touch=True,
        device_scale_factor=0.4,
        service_workers="block",
    )
    context.add_init_script(
        "localStorage.setItem('tableveil.prefs',JSON.stringify({opts:{quality:'low',reducedMotion:true}}))"
    )
    context.route("**/*", serve)
    p = load(context)
    errors = []
    p.on("pageerror", lambda e: errors.append(e.stack))
    p.set_default_timeout(15000)
    js = p.evaluate

    def act(*codes):
        for code in codes:
            js("a=>layers.act(a)", code)

    def press(a):
        p.locator('#sheet [data-a="' + a + '"]').tap()

    def tap(x, z, y=0):
        point = js("([x,z,y])=>layers.view.project({x,z,y})", [x, z, y])
        p.touchscreen.tap(point["x"], point["y"])

    def notice():
        return p.locator("#notice").text_content()

    try:
        p.locator("#boot").wait_for(state="detached", timeout=50000)
        p.locator('#lobby [data-a="continue"]').tap()
        p.locator('#hud [data-a="menu"]').wait_for()
        act("new", "arena:1", "mode:Build")
        p.wait_for_timeout(250)
        tap(0, 0)
        assert js("layers.cells[0]==='c0_0'")
        act("terrain")
        assert p.input_value("#block-top") == "0"
        assert p.input_value("#block-base") == "-1"
        press("layer")
        assert js(
            "layers.stack.length===2 && layers.stack[1].y===3 && layers.stack[1].base===2.75"
        ), notice()
        upper = js("layers.stack[1].id")
        assert js("layers.pick.cellId===layers.stack[1].id")
        p.fill("#block-base", "-0.5")
        press("bounds")
        assert js("layers.stack[1].base===2.75 && layers.stack[0].y===0")
        assert "layer" in notice().lower(), notice()
        p.fill("#block-base", "2.25")
        p.fill("#block-top", "3.5")
        press("bounds")
        assert js("layers.stack[1].base===2.25 && layers.stack[1].y===3.5"), notice()
        p.check("#block-up")
        press("bounds")
        assert js(
            "layers.stack[1].openTop&&layers.face==='bottom'&&layers.pick.y===2.25"
        ), notice()
        press("layerpick:c0_0")
        assert js("layers.pick.cellId==='c0_0'&&layers.face==='top'&&layers.pick.y===0")
        p.check("#block-down")
        press("bounds")
        assert js("layers.stack[0].openBottom && layers.stack[1].openTop"), notice()
        press("layerpick:" + upper)
        assert p.is_checked("#block-up")
        assert not p.is_checked("#block-down")
        press("layerpick:c0_0")
        assert p.is_checked("#block-down")
        assert not p.is_checked("#block-up")
        print(
            "Stacked spans, atomic overlap rejection, both open ends and layer selection passed",
            flush=True,
        )
        act("close", "undo")
        assert js("!layers.stack[0].openBottom && layers.stack[1].openTop"), notice()
        act("undo")
        assert js("!layers.stack[1].openTop && layers.stack[1].y===3.5"), notice()
        act("undo", "undo")
        assert js("layers.stack.length===1 && layers.stack[0].y===0"), notice()
        act("redo")
        assert js("layers.stack.length===2&&layers.stack[1].base===2.75"), notice()
        act("undo", "tilebox")
        tap(-1, -1)
        tap(1, 1)
        assert js("layers.cells.length===9")
        act("terrain")
        p.fill("#block-base", "-2")
        p.fill("#block-top", "0.5")
        press("bounds")
        assert js("layers.world.cells.filter(c=>c.base===-2&&c.y===.5).length===9"), (
            notice()
        )
        press("layer")
        assert js(
            "layers.world.cells.filter(c=>c.base===3.25&&c.y===3.5).length===9"
        ), notice()
        act("close", "undo", "undo")
        assert js("layers.world.cells.every(c=>c.y===0&&c.base===-1)"), notice()
        act("stop", "use:crate")
        tap(0, 0)
        assert js("layers.world.items[0]?.asset==='crate'"), notice()
        act("stop", "singleTile")
        tap(0, 0)
        act("terrain")
        p.fill("#block-top", "1.25")
        press("bounds")
        assert js("layers.stack[0].y===1.25 && layers.world.items[0].y===1.25"), (
            notice()
        )
        p.check("#block-up")
        press("bounds")
        assert js("!layers.stack[0].openTop&&layers.world.items[0].y===1.25"), notice()
        assert "pieces" in notice().lower(), notice()
        act("close", "undo")
        assert js("layers.stack[0].y===0 && layers.world.items[0].y===0"), notice()
        assert not errors, errors
        print(
            "PASS · Phone controls, live undo/redo, supported pieces and nine independent upper layers"
        )
    except Exception:
        print(errors)
        print(
            js(
                "[document.body.innerText.slice(0,500),window.layers?.stack,window.layers?.cells,window.layers?.pick]"
            )
        )
        raise
    finally:
        browser.close()
