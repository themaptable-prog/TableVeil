from testbase import *

errors = []


def mock(r):
    if r.request.url.endswith("/app.js"):
        r.fulfill(
            body=(root / "app.js").read_text()
            + "\nwindow._test={get w(){return rendered},get base(){return base}, get shown(){return shown},get tool(){return tool},get cells(){return cells},act,tap,get,view,session,registry};",
            content_type="text/javascript",
        )
    else:
        route(r)


with sync_playwright() as pw:
    b = launch(pw)
    c = b.new_context(
        viewport={"width": 390, "height": 844},
        has_touch=True,
        device_scale_factor=0.34,
        service_workers="block",
    )
    c.add_init_script(
        "localStorage.setItem('tableveil.prefs',JSON.stringify({opts:{quality:'low',reducedMotion:true}}))"
    )
    c.route("**/*", mock)
    p = load(c)
    p.on("pageerror", lambda e: errors.append(e))
    p.set_default_timeout(50000)
    js = p.evaluate

    def open_latest():
        p.locator("#boot").wait_for(state="detached")
        p.locator('#lobby [data-a="continue"]').tap()
        p.locator('#hud [data-a="menu"]').wait_for()

    def click(a):
        p.locator('button[data-a="' + a + '"]:visible').first.evaluate("(b)=>b.click()")

    def setf(a, v):
        p.select_option('select[data-f="' + a + '"]', v)

    def get(e):
        return js("_test." + e)

    def ok(s):
        print(s, "|", js("document.getElementById('notice').textContent"), flush=True)

    try:
        open_latest()
        ok("start")
        click("mode:Build")
        click("terrain")
        click("tilebox")
        p.touchscreen.tap(166, 400)
        p.touchscreen.tap(260, 470)
        ok(get("cells.length"))
        assert get("cells.length") > 1
        click("terrain")
        click("up")
        print(get("w.cells.filter(c=>_test.cells.includes(c.id)).map(c=>c.y)"))
        click("slopeup")
        click("close")
        click("paint")
        click("liquid:lava")
        click("dig")
        assert get(
            'w.cells.filter(c=>_test.cells.includes(c.id)).every(c=>c.liquid==="lava")'
        )
        click("close")
        click("wall")
        setf("wall", "door")
        click("walladd")
        click("close")
        ok("doors")
        click("morebuild")
        click("capture")
        click("paste")
        p.touchscreen.tap(187, 248)
        ok("paste")
        click("mode:Move")
        click("place")
        p.fill("#find", "lantern")
        p.wait_for_timeout(450)
        click("use:lantern")
        p.touchscreen.tap(205, 360)
        click("stop")
        assert get("w.items.at(-1).asset") == "lantern"
        click("roster")
        p.fill("#rosterSearch", "Bryn")
        p.locator("#roster button:visible").first.click()
        click("inspect")
        ok("inspect")
        setf("i.pose", "attack")
        click("equipweapon")
        click("use:hammer")
        assert get('w.items.find(i=>i.name==="Bryn").weapon') == "hammer"
        click("dress")
        p.wait_for_selector("#tv-portraits #choose")
        p.locator("#tv-portraits #choose").click()
        click("close")
        click("menu")
        click("draft")
        click("close")
        click("roster")
        click("rosterTab:all")
        p.fill("#rosterSearch", "Tripwire")
        p.locator("#roster button:visible").first.click()
        click("inspect")
        click("remove")
        assert not get("w.items.some(i=>i.private)")
        assert get("base.items.some(i=>i.private)")
        click("apply")
        click("menu")
        click("undo")
        click("close")
        assert get("base.items.some(i=>i.private)")
        ok("draft, apply & undo")
        click("mode:Play")
        click("pc")
        p.locator("#sheet button").nth(1).click()
        assert not get("shown.items.some(i=>i.private)")
        p.locator('#hud [data-a="cameraKey"]').click(button="right")
        click("camDo:frame")
        click("moveask")
        p.touchscreen.tap(196, 446)
        p.mouse.move(140, 180)
        p.mouse.down()
        p.mouse.move(140, 135, steps=3)
        p.mouse.up()
        assert float(p.input_value("input[data-f=lift]")) == 1
        click("send")
        click("marks")
        ok("marks")
        p.locator('[data-a^="dismiss:"]').first.click()
        click("close")
        click("mode:Move")
        click("cast")
        click("preview")
        click("exitview")
        click("worlds")
        with p.expect_download() as dl:
            click("backup")
        print(dl.value.suggested_filename)
        click("new")
        click("arena:1")
        assert get("w.name") == "Blank grid"
        with p.expect_file_chooser() as fc:
            click("worlds")
            click("restore")
        fc.value.set_files(dl.value.path())
        p.wait_for_function('_test.w.name!=="Blank grid"')
        ok(get("w.name"))
        restored = get("w.name")
        p.reload()
        open_latest()
        assert get("w.name") == restored
        ok(get("w.name"))
        assert not errors, errors
        print("PASS")
    except:
        print(js("document.body.innerText.slice(0,1000)"))
        raise
    finally:
        b.close()
