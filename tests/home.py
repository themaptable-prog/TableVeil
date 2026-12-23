"""Home, map sizes and live editing on an actual 100 × 100 map with a phone viewport."""

from testbase import launch, root, route, load, sync_playwright


def serve(req):
    if req.request.url.endswith("/app.js"):
        req.fulfill(
            body=(root / "app.js").read_text()
            + """
window.checkHome={get world(){return rendered},get pick(){return activePick},get markers(){return session.markers},get shown(){return shown},get stage(){return onStage},tap,act,view}
""",
            content_type="text/javascript",
        )
    else:
        route(req)


with sync_playwright() as pw:
    b = launch(pw)
    c = b.new_context(
        viewport={"width": 390, "height": 844},
        device_scale_factor=0.45,
        has_touch=True,
        service_workers="block",
    )
    c.add_init_script(
        "localStorage.setItem('tableveil.prefs',JSON.stringify({opts:{quality:'low',reducedMotion:true}}))"
    )
    c.route("**/*", serve)
    p = load(c)
    errors = []
    p.on("pageerror", lambda e: errors.append(e.stack))
    p.set_default_timeout(40000)

    def tap(code, scope=""):
        p.locator(scope + ' [data-a="' + code + '"]:visible').first.tap()

    js = p.evaluate

    def home():
        tap("menu")
        tap("backstage")
        p.locator("#lobby").wait_for()
        assert js(
            'checkHome.stage && document.querySelector("#hud").childElementCount===0'
        )

    try:
        p.locator("#lobby").wait_for()
        assert not p.locator("#map").is_visible()
        tap("createHero")
        p.locator("#tv-portraits #choose").tap()
        assert js(
            """JSON.parse(localStorage.getItem('tableveil.heroes.1:/TableVeil/')).length===1 && checkHome.stage"""
        )
        for width, height in [(320, 640), (844, 390), (1024, 768), (390, 844)]:
            p.set_viewport_size({"width": width, "height": height})
            assert js("document.getElementById('lobby').scrollWidth<=innerWidth")
        tap("new")
        p.select_option("#sheet [data-f=size]", "10")
        tap("arena:1")
        assert js("checkHome.world.cells.length===100")
        home()
        tap("new")
        tap("rect")
        assert js("checkHome.world.cells.length===1000")
        home()
        print("Home, local gallery and 100 / 1,000 squares passed")
        p.locator("#lobby .valley").tap()
        p.locator("#hud .worldname").wait_for()
        assert js(
            """()=>{const w=checkHome.world;return w.cells.length===10000 && w.items.length===5200 && new Set(w.items.map(i=>[i.x,i.z].join())).size===5200 && new Set(w.cells.map(c=>c.y)).size>3}"""
        )
        print("Copperleaf Valley loaded", js("checkHome.view.stats()"))
        tap("mode:Build")
        js("checkHome.tap({cell:checkHome.world.cells[0]})")
        y = js("checkHome.world.cells[0].y")
        tap("up")
        assert js("checkHome.world.cells[0].y") == y + 0.25
        tap("undo")
        assert js("checkHome.world.cells[0].y") == y
        tap("redo")
        assert js("checkHome.world.cells[0].y") == y + 0.25
        tap("mode:Play")
        js("checkHome.tap({cell:checkHome.shown.cells.find(c=>c.x===1&&c.z===0)})")
        assert js("!!checkHome.pick&&checkHome.markers.length===0")
        tap("markLast")
        assert js("checkHome.markers.length===0")
        tap("send")
        assert js("checkHome.markers.length===1")
        tap("mode:Move")
        tap("session")
        tap("pause")
        js(
            """async()=>{for(const a of ['mode:Build','undo','day','mode:Play','send','deleteworld'])await checkHome.act(a)}"""
        )
        assert js("checkHome.world.cells[0].y") == y + 0.25
        p.touchscreen.tap(198, 425)
        p.wait_for_function("!!checkHome.pick", timeout=3000)
        assert js("!!checkHome.pick&&checkHome.markers.length===1")
        tap("resume")
        home()
        tap("continue")
        assert js("checkHome.world.cells.length===10000")
        p.reload()
        p.locator("#lobby").wait_for()
        assert js("checkHome.stage&&checkHome.world.cells.length===10000")
        assert js("checkHome.world.cells[0].y") == y + 0.25
        assert not errors, errors
        print(
            "PASS local pick, conversion, live edit / undo / redo, pause, return home and reopen persisted 10,000 tiles"
        )
    finally:
        b.close()
