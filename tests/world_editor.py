"""End-to-end mobile world editing with real workers, WebGL and IndexedDB.

The bridge only reads the result. All mutations go through the displayed tools.
"""

from testbase import base, root, route, launch, sync_playwright


def serve(req):
    if req.request.url.split("?")[0] == base + "app.js":
        req.fulfill(
            content_type="text/javascript",
            body=(root / "app.js").read_text()
            + """
window.builderCheck={
  get world(){return base},
  get map(){return rendered},
  get mode(){return mode},
  get stage(){return onStage},
  get at(){return view.snap().at},
  get graphics(){return view.stats()},
  square(x,z){return sampleAtlas(base,x,z)}
}
""",
        )
    else:
        route(req)


with sync_playwright() as pw:
    browser = launch(pw)
    context = browser.new_context(
        viewport={"width": 390, "height": 844},
        device_scale_factor=0.45,
        has_touch=True,
        service_workers="block",
    )
    context.add_init_script(
        "localStorage.setItem('tableveil.prefs',JSON.stringify({opts:{quality:'low',reducedMotion:true}}))"
    )
    context.route("**/*", serve)
    page = context.new_page()
    errors = []
    page.set_default_timeout(35000)
    page.on("pageerror", lambda e: errors.append(e.stack))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on(
        "response",
        lambda r: errors.append(str(r.status) + " " + r.url)
        if r.status >= 400
        else None,
    )
    js = page.evaluate
    editor = page.locator("#worldEditor")
    canvas = page.locator("#worldMap")

    def tap(code, scope="#hud"):
        page.locator(scope + ' [data-a="' + code + '"]:visible').first.tap()

    def tool(code):
        editor.locator('[data-e="' + code + '"]:visible').first.tap()

    def number(key, n):
        box = editor.locator('[data-k="' + key + '"]')
        box.fill(str(n))
        box.press("Tab")

    def opened():
        editor.wait_for()
        page.wait_for_function(
            "document.querySelector('#worldEditor .we-pos')?.textContent.includes('high')",
            timeout=70000,
        )
        assert js("document.getElementById('worldEditor').open")
        assert js("builderCheck.mode==='Build'")

    def drawing(x=0, y=0):
        box = canvas.bounding_box()
        px, py = box["x"] + box["width"] / 2 + x, box["y"] + box["height"] / 2 - 51 + y
        assert js(
            "([x,y])=>document.elementFromPoint(x,y)?.id==='worldMap'", [px, py]
        ), (px, py)
        page.touchscreen.tap(px, py)

    def preview():
        editor.locator('[data-e="apply"]:enabled').wait_for()
        assert "changes" in editor.locator(".we-hint").inner_text()

    def altitude():
        return js("builderCheck.square(230,-188).y")

    def home():
        tap("menu")
        tap("backstage", "#sheet")
        page.locator("#lobby").wait_for()

    try:
        page.goto(base)
        page.locator("#lobby").wait_for()
        tap("atlas:1000", "#lobby")
        page.locator("#hud .worldname").wait_for()
        assert js("""()=>{
          const w=builderCheck.world
          return w.atlas.size===1000 && w.atlas.cells===1000000 && w.atlas.items===520000 &&
          w.cells.length<20000 && w.items.length<15000 && !w.cells.some(c=>c.x===230&&c.z===-188)
        }""")
        identity = js("builderCheck.world.id")
        tap("menu")
        tap("worldEdit", "#sheet")
        opened()
        assert js("builderCheck.graphics.tiles===0")
        assert js("document.getElementById('worldEditor').scrollWidth<=innerWidth+1")
        tool("go")
        number("gotoX", 230)
        number("gotoZ", -188)
        tool("find")
        page.wait_for_function(
            "document.querySelector('.we-pos').textContent.includes('230 , -188')"
        )
        tool("bookmark")
        editor.locator("#newSpot").fill("East ridge")
        tool("commitSpot")
        assert "East ridge" in editor.locator("#worldProps").inner_text()
        tool("dismiss")
        print(
            "PASS · One-million-square overview, coordinate lookup and local bookmark"
        )

        before = altitude()
        tool("group:land")
        tool("settings")
        number("strength", 2)
        tool("dismiss")
        drawing()
        preview()
        assert altitude() == before
        tool("tilt")
        page.locator("#tvRelief canvas").wait_for()
        toggle = page.locator("#trPreview")
        assert toggle.get_attribute("aria-pressed") == "true"
        toggle.tap()
        assert toggle.get_attribute("aria-pressed") == "false"
        page.locator("#trScale").tap()
        page.locator("#trBack").tap()
        page.locator("#tvRelief").wait_for(state="detached")
        preview()
        assert altitude() == before
        tool("undo")
        assert not editor.locator('[data-e="apply"]').count()
        assert altitude() == before
        drawing()
        preview()
        tool("apply")
        assert altitude() == before + 2
        tool("undo")
        assert altitude() == before
        tool("redo")
        assert altitude() == before + 2
        print("PASS · 3D preview, compare, cancel, apply and live undo/redo")

        tool("group:rivers")
        drawing(-60, -88)
        drawing(60, -88)
        preview()
        tool("settings")
        editor.locator("#worldProps .we-chart").wait_for()
        assert editor.locator('#worldProps [data-k="liquid"]').input_value()
        tool("dismiss")
        tool("apply")
        river = js("builderCheck.square(230,-195)")
        assert river["liquid"] == "water" and river["level"] > river["y"]
        assert altitude() == before + 2
        tool("group:explore")
        tool("bookmarks")
        tool("loc:0")
        tool("detail")
        editor.wait_for(state="detached")
        assert js("""()=>{
            const w=builderCheck.world,[x,y,z]=builderCheck.at
            return w.atlas.x===230&&w.atlas.z===-188&&Math.abs(x-230)<.1&&Math.abs(z+188)<.1&&
              w.cells.some(c=>c.x===230&&c.z===-195&&c.liquid==='water')&&builderCheck.graphics.tiles>0
        }""")
        assert js("""async()=>{
          const {loadWorld}=await import('./storage.js')
          const stored=await loadWorld(builderCheck.world.id)
          return stored?.atlas?.x===230&&stored?.atlas?.z===-188
        }""")
        print(
            "PASS · River profile, apply, travel to bookmark, reload detailed terrain"
        )

        page.reload()
        page.locator("#lobby").wait_for()
        assert js("builderCheck.stage&&builderCheck.world.id") == identity
        assert altitude() == before + 2
        assert js("builderCheck.square(230,-195).liquid==='water'")
        tap("continue", "#lobby")
        tap("mode:Build")
        tap("menu")
        tap("draft", "#sheet")
        tap("close", "#panel")
        tap("worldEdit")
        opened()
        tool("bookmarks")
        assert "East ridge" in editor.locator("#worldProps").inner_text()
        tool("loc:0")
        print(
            "PASS · IndexedDB edits and bookmark survived reload and the Build dock reopened the editor"
        )

        tool("group:nature")
        tool("settings")
        editor.locator("#weMixName").fill("Ridge brush")
        tool("saveMix")
        assert "Ridge brush" in editor.locator('[data-k="id"]').inner_text()
        tool("dismiss")
        tool("group:sites")
        tool("tool:building")
        assert editor.locator('[data-k="plan"] option').count() >= 10
        editor.locator('[data-k="plan"]').select_option("cottage")
        tool("dismiss")
        tool("turn")
        drawing(0, 96)
        preview()
        assert editor.locator('[data-e="apply"]').inner_text() == "Stage"
        tool("apply")
        assert js("""()=>builderCheck.map.items.some(i=>i.building)&&
             !builderCheck.world.items.some(i=>i.building)""")
        tool("back")
        editor.wait_for(state="detached")
        tap("discard")
        assert js("!builderCheck.map.items.some(i=>i.building)")
        print("PASS · Custom scatter mix, rotated cottage draft and discard")

        home()
        tap("mill", "#lobby")
        page.locator("#hud .worldname").wait_for()
        assert js("""()=>{
          const w=builderCheck.world
          return /Flooded Mill/i.test(w.name)&&!w.atlas&&w.cells.some(c=>c.liquid&&c.level>c.y)&&
             w.items.length>0&&w.cells.length>new Set(w.cells.map(c=>c.x+','+c.z)).size
        }""")
        tap("mode:Build")
        tap("worldEdit")
        opened()
        tool("tool:section")
        drawing(-56)
        drawing(56)
        editor.locator("#worldTray .we-chart").wait_for()
        tool("settings")
        assert editor.locator("#worldProps .we-book").count() > 1
        tool("dismiss")
        tool("clear")
        tool("back")
        editor.wait_for(state="detached")
        assert js("builderCheck.graphics.tiles>0")
        assert not errors, errors
        print("PASS · Flooded Mill, cross-section inspection, return to 3D")
    except Exception:
        print("Browser errors", errors)
        print(
            js("""()=>({
          boot:document.querySelector('#boot')?.innerText, world:window.builderCheck?.world?.name,
          mode:window.builderCheck?.mode, at:window.builderCheck?.at,
          toast:document.querySelector('#notice')?.textContent,
          editor:document.querySelector('#worldEditor')?.innerText?.slice(0,900),
          hud:document.querySelector('#hud')?.innerText?.slice(0,300)
        })""")
        )
        raise
    finally:
        browser.close()
