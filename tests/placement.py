"""Live piece placement, grid-base inspector, collision prompts and brush reservations."""

from testbase import launch, load, root, route, sync_playwright


def instrument(request):
    if request.request.url.endswith("/app.js"):
        request.fulfill(
            content_type="text/javascript",
            body=(root / "app.js").read_text()
            + """
window.placement = {
  act, view, fitTiles,
  get items(){return rendered.items},
  square(x,z){const cell=shown.cells.find(c=>c.x===x&&c.z===z);tap({cell,point:{x,y:cell.y,z},face:'top'})}
}
""",
        )
    else:
        route(request)


with sync_playwright() as pw:
    browser = launch(pw)
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844},
        device_scale_factor=0.4,
        has_touch=True,
        service_workers="block",
    )
    ctx.route("**/*", instrument)
    ctx.add_init_script(
        "localStorage.setItem('tableveil.prefs',JSON.stringify({opts:{quality:'low',reducedMotion:true}}))"
    )
    p = load(ctx)
    p.set_default_timeout(10000)
    js = p.evaluate
    errors = []
    prompts = []
    p.on("pageerror", lambda e: errors.append(e.stack))

    def act(*actions):
        for action in actions:
            js("a=>placement.act(a)", action)

    def panel(action):
        p.locator(f'#panel [data-a="{action}"]:visible').first.tap()

    def square(x, confirm=None):
        if confirm is not None:

            def respond(dialog):
                prompts.append(dialog.message)
                if confirm:
                    dialog.accept()
                else:
                    dialog.dismiss()

            p.once("dialog", respond)
        before = len(prompts)
        js("x=>placement.square(x,0)", x)
        if confirm is not None:
            assert len(prompts) == before + 1 and "Occupied" in prompts[-1], prompts

    def brush():
        a, b = js("[-1,1].map(x=>placement.view.project({x,y:0,z:0}))")
        p.mouse.move(a["x"], a["y"])
        p.mouse.down()
        p.mouse.move(b["x"], b["y"], steps=5)
        p.mouse.up()

    def dimension(key, n):
        el = p.locator(f'#panel input[data-f="{key}"]')
        el.fill(str(n))
        el.blur()

    def dragon():
        return js('placement.items.find(i=>i.asset==="ember-dragon")')

    try:
        p.locator("#boot").wait_for(state="detached", timeout=30000)
        p.locator('#lobby [data-a="continue"]').tap()
        p.locator('#hud [data-a="menu"]').wait_for()
        act("new", "arena:1", "mode:Build", "use:house", "brushstart")
        p.wait_for_timeout(240)
        brush()
        assert js("placement.items.map(i=>i.x).sort()") == [-1, 1], js(
            "placement.items"
        )
        act("undo", "brushsettings")
        panel("replacePaint")
        panel("brushstart")
        brush()
        assert js("placement.items.length") == 3
        act("undo", "stop", "mode:Move", "use:knight")
        square(3)
        act("use:ember-dragon")
        square(-2)
        pick = "pick:" + dragon()["id"]
        act("stop", pick)
        assert "2 × 2" in p.locator("#panel").inner_text()
        dimension("baseWidth", 3)
        dimension("baseDepth", 1)
        assert len(js("placement.fitTiles()")) == 3
        assert dragon()["baseWidth"] == 3 and dragon()["baseDepth"] == 1
        panel("baseReset")
        assert "baseWidth" not in dragon() and "baseDepth" not in dragon()
        act("undo")
        assert dragon()["baseWidth"] == 3 and dragon()["baseDepth"] == 1
        act("redo")
        assert "baseWidth" not in dragon() and "baseDepth" not in dragon()
        p.locator('#panel input[data-f="i.scale"]').evaluate("""el=>{
          el.value=2
          for(const name of ['input','change'])el.dispatchEvent(new Event(name,{bubbles:true}))
        }""")
        assert dragon()["scale"] == 2 and len(js("placement.fitTiles()")) == 16
        assert "4 × 4" in p.locator("#panel").inner_text()
        panel("move")
        square(1, False)
        assert dragon()["x"] == -2
        act(pick)
        panel("move")
        square(1, True)
        assert dragon()["x"] == 1
        assert js("placement.fitTiles().filter(t=>t.conflict).length") == 1
        act("undo")
        assert dragon()["x"] == -2
        act("redo")
        assert dragon()["x"] == 1
        act("undo", "stop", "use:house")
        square(3, False)
        assert js("placement.items.length") == 2
        square(3, True)
        assert js("placement.items.length") == 3
        act("undo")
        assert js("placement.items.length") == 2
        assert not errors, errors
        print(
            "PASS Live base overrides, reset, growth, collision prompts, brush stacking and undo/redo"
        )
    except Exception:
        print(js("document.body.innerText.slice(0,900)"))
        raise
    finally:
        browser.close()
