"""Live miniature ages, appearance scaling and adjacent tiny actors on a phone."""

from testbase import launch, load, root, route, sync_playwright


def instrument(request):
    if request.request.url.endswith("/app.js"):
        request.fulfill(
            content_type="text/javascript",
            body=(root / "app.js").read_text()
            + """
window.figures = {
  act, view, fitTiles, tap,
  get items(){return rendered.items},
  get current(){return item()},
  square(x,z){const cell=shown.cells.find(c=>c.x===Math.round(x)&&c.z===Math.round(z));tap({cell,point:{x,y:cell.y,z},face:'top'})}
}
""",
        )
    else:
        route(request)


with sync_playwright() as pw:
    browser = launch(pw)
    ctx = browser.new_context(
        viewport={"width": 375, "height": 812},
        device_scale_factor=0.4,
        has_touch=True,
        service_workers="block",
    )
    ctx.route("**/*", instrument)
    ctx.add_init_script(
        "localStorage.setItem('tableveil.prefs',JSON.stringify({opts:{quality:'low',reducedMotion:true}}))"
    )
    p = load(ctx)
    p.set_default_timeout(9500)
    js = p.evaluate
    errors = []
    p.on("pageerror", lambda e: errors.append(e.stack))

    def act(*actions):
        for action in actions:
            js("a=>figures.act(a)", action)

    def panel(action):
        p.locator(f'#panel [data-a="{action}"]:visible').first.tap()

    def control(key):
        return p.locator(f'#panel [data-f="{key}"]')

    def view():
        return js("figures.current")

    try:
        p.locator("#boot").wait_for(state="detached", timeout=30000)
        p.locator('#lobby [data-a="continue"]').tap()
        p.locator('#hud [data-a="menu"]').wait_for()
        act("new", "arena:1", "mode:Move", "use:reef-dragon")
        js("figures.square(0,0)")
        dragon = js("figures.items[0].id")
        act("stop", "pick:" + dragon)
        assert control("dragonAge").locator("option").count() == 8
        control("dragonAge").select_option("reef-dragon-ancient")
        assert view()["asset"] == "reef-dragon-ancient" and view()["id"] == dragon
        assert len(js("figures.fitTiles()")) == 64
        panel("lockBase")
        assert view()["fixedBase"]
        control("dragonAge").select_option("reef-dragon-hatchling")
        assert (
            len(js("figures.fitTiles()")) == 64
            and view()["asset"] == "reef-dragon-hatchling"
        )
        panel("lockBase")
        assert not view().get("fixedBase") and len(js("figures.fitTiles()")) == 1
        control("figureSize").select_option("4")
        assert view()["scale"] == 8 and len(js("figures.fitTiles()")) == 16
        panel("lockBase")
        control("figureSize").select_option("0.125")
        assert view()["scale"] == 0.25 and len(js("figures.fitTiles()")) == 16
        for f, v in [("baseWidth", ".125"), ("baseDepth", ".375")]:
            control(f).fill(v)
            control(f).blur()
            assert view()[f] == float(v)
        assert js(
            "document.querySelector('#sheet').scrollWidth <= document.querySelector('#sheet').clientWidth"
        )
        panel("baseReset")
        assert "fixedBase" not in view()
        act("undo")
        assert view()["fixedBase"] and view()["baseDepth"] == 0.375
        act("redo", "stop", "use:mouse")
        for x in range(8):
            js("x=>figures.square(x,2)", (x - 3.5) / 8)
        mice = js("figures.items.filter(i=>i.asset==='mouse')")
        assert [i["x"] for i in mice] == [(x - 3.5) / 8 for x in range(8)]
        act("stop")
        js("figures.tap({item:figures.items.find(i=>i.asset==='mouse')})")
        assert "Nearby in Details" in p.locator("#hud").inner_text()
        act("inspect")
        assert control("nearbyFigure").locator("option").count() == 8
        control("nearbyFigure").select_option(mice[-1]["id"])
        assert view()["id"] == mice[-1]["id"]
        assert js(
            "document.querySelector('#sheet').scrollWidth <= document.querySelector('#sheet').clientWidth"
        )
        assert not errors, errors
        print(
            "PASS live dragon ages, visual sizes, locked fractional bases, undo/redo and selecting adjacent mice"
        )
    except Exception:
        print(
            errors,
            js(
                'window.figures&&[figures.current,document.getElementById("panel").innerText.slice(0,550)]'
            ),
        )
        raise
    finally:
        browser.close()
