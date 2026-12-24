from testbase import *
import sys
from playwright.sync_api import expect

expect.set_options(timeout=28000)
stamp = time.monotonic()


def log(*args):
    print(round(time.monotonic() - stamp, 1), *args, flush=True)


def button(p, act, parent="#hud"):
    return p.locator(f'{parent} button[data-a="{act}"]:visible').first


def press(p, act, parent="#hud"):
    b = button(p, act, parent)
    b.click()


def panel(p):
    return p.locator("#panel:visible")


def hPanel(p):
    return p.locator("#panel h2:visible")


def sheet(p, act):
    press(p, act, "#panel")


def close(p):
    if panel(p).count():
        sheet(p, "close")


def snap(p, tag):
    if "--snap" not in sys.argv:
        return
    p.screenshot(path="linkui-" + tag + ".png", scale="css", timeout=16000)


def waitFrame(p):
    p.locator("#boot").wait_for(state="hidden", timeout=80000)


errors = []
tabs = {}


# Project coordinates using the running camera. This read-only observer is
# appended to the in-memory test response, never to the distributed app.
def observe(request):
    if request.request.url != base + "app.js":
        return route(request)
    source = (root / "app.js").read_text(encoding="utf8")
    request.fulfill(
        content_type="text/javascript",
        body=source
        + """
    window.sceneProbe = {
      hero(id=session.assigned) {
        const hero=shown.items.find(i=>i.id===id)
        return hero && {...pos(hero),id:hero.id,rot:hero.rot||0}
      },
      point(target=false) {
        const hero=shown.items.find(i=>i.id===session.assigned)
        const point=target ? view.project({...hero,x:hero.x-1}) : view.project(hero, .6*hero.scale)
        return [Math.round(point.x),Math.round(point.y)]
      },
      count(){ return session.markers.length },
      seedMonsters(){
        edit('Set up sight test',w=>{
          for(const [id,name,extra] of [
            ['open-wolf','Cinder',{}],['hidden-wolf','Tarn',{hidden:true}],
            ['private-wolf','Quartz',{private:true}],['invisible-wolf','Storm',{invisible:true}]
          ]){
            w.items.push({id,name,asset:'wolf',x:1,y:0,z:0,scale:.5,role:'monster',rot:0,...extra})
          }
        })
      },
      get pick(){return activePick?.itemId},
      get seat(){return session.assigned},
      get roster(){return shown.roster},
      status(){ return session.status },
      pauseRequests(){ return session.pauseRequests.length },
      weather(){ return shown.weather },
      safe(){ return shown.items.length>0 && !shown.items.some(i=>i.private||i.hidden||i.name==='Tripwire') }
    }
    """,
    )


def drag_touch(device, kind, x=None, y=None):
    points = [] if kind == "touchEnd" else [{"x": x, "y": y, "id": 1}]
    device.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": points})


def check_player_tools(player, host):
    dial = player.locator("#facing")
    pending = player.locator("#labels .pending")
    trace = player.locator(".tag.distance")
    marker = "#labels .marker"
    # The character sheet is available on demand. Focus also centres larger maps.
    button(player, "pc", ".dock").tap()
    expect(hPanel(player)).to_contain_text("Character view")
    player.locator('#sheet button[data-a^="focus:"]').first.tap()
    expect(panel(player)).not_to_be_visible()
    player.evaluate(
        "new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))"
    )
    hero = player.evaluate("sceneProbe.hero()")
    start = player.evaluate("sceneProbe.point()")
    target = player.evaluate("sceneProbe.point(true)")
    log("Touch locations", start, target)
    device = player.context.new_cdp_session(player)

    # A normal tap on the miniature enables targeting and facing, no menu.
    player.touchscreen.tap(*start)
    expect(dial).to_be_visible()
    expect(pending).to_contain_text("Pick target")
    expect(panel(player)).not_to_be_visible()
    rect = dial.bounding_box()
    cx, cy = rect["x"] + rect["width"] / 2, rect["y"] + rect["height"] / 2
    r = int(rect["width"] * 0.34)
    drag_touch(device, "touchStart", cx, cy + r)
    drag_touch(device, "touchMove", cx + r * 0.7, cy + r * 0.7)
    drag_touch(device, "touchMove", cx + r, cy)
    drag_touch(device, "touchEnd")
    expected = (hero["rot"] + 90) % 360
    host.wait_for_function(
        "([id,angle])=>Math.abs(sceneProbe.hero(id).rot-angle)<2",
        arg=[hero["id"], expected],
    )
    player.wait_for_function(
        "angle=>Math.abs(sceneProbe.hero().rot-angle)<2", arg=expected
    )
    assert all(
        player.evaluate("sceneProbe.hero()")[k] == hero[k] for k in ("x", "y", "z")
    )
    assert abs(float(dial.get_attribute("aria-valuenow")) - expected) < 2
    assert host.evaluate("sceneProbe.count()") == 0
    expect(panel(player)).not_to_be_visible()
    player.touchscreen.tap(*start)
    expect(dial).not_to_be_visible()
    expect(pending).to_have_count(0)
    expect(panel(player)).not_to_be_visible()
    log("Player toggled aiming, turned 90° and held position")

    # Preview a request without releasing the finger. No remote marker or
    # menu should appear until release and an explicit send.
    player.touchscreen.tap(*start)
    expect(dial).to_be_visible()
    drag_touch(device, "touchStart", *start)
    drag_touch(device, "touchMove", *target)
    expect(trace).to_be_visible()
    expect(trace).to_contain_text("1 grid")
    expect(trace).to_contain_text("5 ft")
    expect(panel(player)).not_to_be_visible()
    assert host.evaluate("sceneProbe.count()") == 0
    snap(player, "touch-preview")
    drag_touch(device, "touchEnd")
    device.detach()
    expect(trace).not_to_be_visible()
    expect(hPanel(player)).to_contain_text("Mark a point")
    assert host.evaluate("sceneProbe.count()") == 0
    sheet(player, "marktype:Attack")
    sheet(player, "send")
    for tab in (player, host):
        expect(tab.locator(marker)).to_have_count(1)
        expect(tab.locator(marker)).to_contain_text("Attack")
    log("Touch preview stayed local and opened the marker menu on release")

    press(player, "markersVisible", ".rightbar")
    expect(player.locator(marker)).to_have_count(0)
    expect(host.locator(marker)).to_have_count(1)
    assert player.evaluate("sceneProbe.count()") == 1
    press(player, "markersVisible", ".rightbar")
    expect(player.locator(marker)).to_have_count(1)
    press(player, "marks", ".dock")
    expect(button(player, "clearMarkers", "#panel")).to_contain_text("Clear mine")
    sheet(player, "clearMarkers")
    expect(player.locator("#sheet")).to_contain_text("No open requests")
    expect(host.locator(marker)).to_have_count(0)
    close(player)
    log("Marker visibility was local and Clear mine reached the host")

    for action in ("ping", "attack"):
        press(player, action, ".dock")
        player.touchscreen.tap(*target)
        expect(hPanel(player)).to_contain_text("Mark")
        sheet(player, "send")
    expect(host.locator(marker)).to_have_count(2)
    press(host, "marks", ".dock")
    expect(button(host, "clearMarkers", "#panel")).to_contain_text("Clear all")
    sheet(host, "clearMarkers")
    expect(host.locator("#sheet")).to_contain_text("No open requests")
    expect(player.locator(marker)).to_have_count(0)
    assert player.evaluate("sceneProbe.count()") == 0
    close(host)
    log("Host cleared multiple requests")
    return hero, target


with sync_playwright() as pw:
    browser = launch(pw)
    context = browser.new_context(
        viewport={"width": 380, "height": 720},
        is_mobile=True,
        has_touch=True,
        device_scale_factor=0.45,
        service_workers="block",
    )
    context.set_default_timeout(28000)
    context.route("**/*", observe)
    context.add_init_script(
        """localStorage.setItem('tableveil.prefs',JSON.stringify({opts:{quality:'low',reducedMotion:true}}))"""
    )

    def page(role="host", path=""):
        log("loading", role)
        p = load(context, path)
        tabs[role] = p
        p.on("pageerror", lambda err: errors.append((role, str(err))))
        p.on("dialog", lambda d: d.accept())
        waitFrame(p)
        return p

    try:
        h = page()
        expect(h.locator("#lobby")).to_be_visible()
        press(h, "continue", "#lobby")
        expect(h.locator("#lobby")).not_to_be_visible()
        if "--full" not in sys.argv:
            press(h, "worlds")
            sheet(h, "new")
            h.select_option('[data-f="size"]', "9")
            sheet(h, "arena:19")
            close(h)
            log("small plains test map")
        press(h, "invite")
        h.select_option("#tv-link-method", "browser")
        h.click("#tv-link-start")
        code = h.locator("#tv-link-code").inner_text().replace("-", "")
        log("session opened", code)
        h.click("#tv-link-close")

        def join(role, manual=False, reuse=None):
            g = (
                page(role, "" if manual else "#join=" + code)
                if reuse is None
                else reuse
            )
            if reuse is not None:
                tabs[role] = reuse
            log("loaded", role)
            if manual:
                press(g, "join", "#lobby")
                g.fill("#tv-link-input", code)
            g.fill("#tv-link-name", "Guest " + role)
            g.select_option("#tv-link-role", role)
            g.click("#tv-link-connect")
            expect(h.locator("#tv-link-pending")).to_contain_text("Guest " + role)
            h.click(".tv-link-approve")
            expect(g.locator("#tv-link-root")).not_to_be_visible()
            log(role, "approved")
            return g

        p = join("player", True)
        expect(p.locator("#curtain")).to_contain_text("campfire", ignore_case=True)
        snap(p, "wait")
        press(h, "session", ".actions")
        choice = h.locator('[data-f^="assign:"]')
        expect(choice).to_be_visible()
        log("characters", choice.inner_text())
        choice.select_option(index=1)
        expect(p.locator("#curtain")).not_to_be_visible()
        expect(button(p, "moveask")).to_be_visible()
        assert not button(p, "mode:Move").count()
        log("player assigned")
        close(h)
        close(p)
        snap(p, "player")
        original, target = check_player_tools(p, h)
        press(p, "moveask")
        p.touchscreen.tap(*target)
        expect(hPanel(p)).to_contain_text("Mark")
        snap(p, "aim")
        sheet(p, "send")
        press(h, "marks", ".dock")
        expect(h.locator("#sheet")).to_contain_text("Guest player")
        log("host received a move request")
        snap(h, "marker")
        h.locator('#sheet button[data-a^="approve:"]').first.click()
        expect(h.locator('#sheet button[data-a^="approve:"]')).to_have_count(0)
        p.wait_for_function("x=>sceneProbe.hero().x===x", arg=original["x"] - 1)
        close(h)
        close(p)
        press(p, "marks", ".dock")
        expect(p.locator("#sheet")).to_contain_text("No open requests")
        close(p)
        log("player saw approval")
        for action, dx in [("undo", 0), ("redo", -1)]:
            press(h, "menu")
            sheet(h, action)
            close(h)
            p.wait_for_function("x=>sceneProbe.hero().x===x", arg=original["x"] + dx)
        log("host live undo and redo reached the player")
        if "--full" not in sys.argv:
            h.evaluate("sceneProbe.seedMonsters()")
            p.wait_for_function("!!sceneProbe.hero('open-wolf')")
            seat = p.evaluate("sceneProbe.seat")
            press(p, "roster")
            expect(p.locator("#roster")).to_contain_text("Ash")
            expect(p.locator('#panel [data-a="rosterTab:monsters"]')).to_have_count(0)
            sheet(p, "rosterTab:visible")
            expect(p.locator("#roster .directory-row")).to_have_count(1)
            expect(p.locator("#roster")).to_contain_text("Cinder")
            assert p.evaluate("!sceneProbe.roster")
            sheet(p, "focusPiece:open-wolf")
            assert p.evaluate("sceneProbe.pick") == "open-wolf"
            expect(button(p, "markLast")).to_be_visible()
            expect(p.locator(".piece-quick")).to_have_count(0)
            expect(p.locator("#facing")).not_to_be_visible()
            assert p.evaluate("sceneProbe.seat") == seat
            press(p, "roster")
            sheet(p, "rosterTab:visible")
            p.fill("#rosterSearch", "Cinder")
            press(h, "roster")
            sheet(h, "rosterTab:monsters")
            sheet(h, "activatePiece:open-wolf")
            press(h, "quick:hidden")
            expect(p.locator("#roster")).not_to_contain_text("Cinder")
            assert not p.evaluate("sceneProbe.pick")
            press(h, "quick:hidden")
            expect(p.locator("#roster")).to_contain_text("Cinder")
            expect(p.locator("#rosterSearch")).to_have_value("Cinder")
            close(p)
            # Re-centre the player for the paused tap in the next test.
            press(p, "roster")
            sheet(p, "focusPiece:" + seat)
            press(p, "stop")
            press(h, "stop")
            log(
                "player projection, inspection, assignment and live filtered list passed"
            )
        dm = join("dm")
        expect(button(dm, "mode:Build")).to_be_visible()
        press(p, "menu")
        sheet(p, "session")
        sheet(p, "askpause")
        for tab in (h, dm):
            tab.wait_for_function("sceneProbe.pauseRequests()===1")
        log("pause request reached host and co-DM")
        close(p)
        press(h, "session", ".actions")
        sheet(h, "pause")
        for tab in (h, dm, p):
            tab.wait_for_function(
                "sceneProbe.status()==='paused' && !sceneProbe.pauseRequests()"
            )
        close(h)
        expect(button(p, "resume")).not_to_be_visible()
        expect(button(p, "moveask")).not_to_be_visible()
        p.touchscreen.tap(*p.evaluate("sceneProbe.point()"))
        expect(button(p, "clearPick")).to_be_visible()
        assert p.evaluate("sceneProbe.count()") == 0
        log("paused player can inspect privately")
        press(dm, "resume")
        for tab in (h, dm, p):
            tab.wait_for_function("sceneProbe.status()==='active'")
        close(dm)
        log("player pause request, host pause and co-DM resume passed")
        press(dm, "roster")
        expect(dm.locator("#roster")).to_contain_text("Ash")
        expect(dm.locator("#roster")).not_to_contain_text("Tripwire")
        close(dm)
        press(dm, "mode:Build")
        press(dm, "menu")
        sheet(dm, "light")
        dm.select_option('#sheet [data-f="weather"]', "wind")
        press(h, "session", ".actions")
        expect(h.locator("#sheet")).to_contain_text("Edit proposals")
        snap(h, "review")
        h.locator('#panel [data-a^="accept:"]').first.click()
        expect(h.locator("#sheet")).not_to_contain_text("Edit proposals")
        h.locator('#panel [data-a$=":publish"]').click()
        h.locator('#panel [data-a$=":tv"]').click()
        close(h)
        press(h, "menu")
        sheet(h, "light")
        expect(h.locator('#sheet [data-f="weather"]')).to_have_value("wind")
        close(h)
        log("co-DM approval and new grants passed")
        close(dm)
        press(dm, "menu")
        sheet(dm, "light")
        dm.select_option('#sheet [data-f="weather"]', "clear")
        close(dm)
        press(h, "menu")
        sheet(h, "light")
        expect(h.locator('#sheet [data-f="weather"]')).to_have_value("clear")
        close(h)
        log("co-DM live publish passed")
        for action, weather in [("undo", "wind"), ("redo", "clear")]:
            press(dm, "menu")
            sheet(dm, action)
            close(dm)
            h.wait_for_function("weather=>sceneProbe.weather()===weather", arg=weather)
        log("co-DM live undo and redo reached the host")
        press(h, "session", ".actions")
        h.locator("#sheet .pad").filter(has_text="Guest player").locator(
            'button[data-a^="kick:"]'
        ).click()
        expect(p.locator("#lobby")).to_be_visible()
        expect(button(p, "snapshot", "#lobby")).to_have_count(0)
        close(h)
        log("player disconnected")
        tv = join("table", True, p)
        expect(tv.locator(".tabletitle")).to_be_visible()
        snap(tv, "table")
        tv.locator("#hud .layer-key").click(button="right")
        area = tv.locator('[data-f="cutArea"]')
        expect(area).to_have_value("4")
        area.press("ArrowRight")
        expect(area).to_have_value("5")
        close(tv)
        log("table area control passed")
        press(dm, "menu")
        sheet(dm, "cast")
        sheet(dm, "blackout")
        expect(tv.locator("#curtain")).to_contain_text("Intermission")
        sheet(dm, "blackout")
        expect(tv.locator("#curtain")).not_to_be_visible()
        log("table blackout on/off passed")
        press(h, "invite")
        h.click("#tv-link-stop")
        for guest in (dm, tv):
            expect(guest.locator("#lobby")).to_be_visible()
            expect(button(guest, "snapshot", "#lobby")).to_be_visible()
        press(dm, "snapshot", "#lobby")
        expect(dm.locator("#lobby")).not_to_be_visible()
        expect(button(dm, "mode:Build")).not_to_be_visible()
        assert dm.evaluate("sceneProbe.safe()")
        log("staging, revocation and filtered inactive view passed")
        assert not errors, errors
        log("PASS")
    except Exception as e:
        log("FAIL", e)
        for role, p in tabs.items():
            if role == "player" and tabs.get("table"):
                continue
            try:
                log(role, p.locator("body").inner_text(timeout=3000)[-900:])
                snap(p, role + "-fail")
            except:
                pass
        raise
    finally:
        browser.close()
