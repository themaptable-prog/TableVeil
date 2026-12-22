"""Phone UI for selecting and framing a remote monster from either DM seat."""

from testbase import base, root, route, launch, sync_playwright


def serve(req):
    if req.request.url.split("?")[0] != base + "app.js":
        return route(req)
    # Supply a deterministic encounter and read the camera without shipping
    # a debug API in the application. Navigation itself uses real taps.
    req.fulfill(
        content_type="text/javascript",
        body=(root / "app.js").read_text()
        + """
window.atlasFocusCheck={
  seed(){
    const rows=[
      ['north','North watch',332.375,-218.125,4.75],
      ['west','West watch',-397,301,0],
      ['private','Host defender',300,322,0,{private:true}],
      ['hidden','Screened defender',-350,308,0,{hidden:true}],
      ['guide','River guide',1,0,0,{role:'pc',asset:'knight'}],
    ]
    const ops=rows.map(([id,name,x,z,y,more])=>({
      bucket:'items',id,old:null,next:{
        id,name,x,y,z,role:'monster',asset:'wolf',rot:90,scale:1,...more
      }
    }))
    setWorld(atlasPatch(createAtlas(1000,true),ops))
  },
  get camera(){return view.snap()},
  get zone(){
    const loc=base.atlas||base.zone
    return loc&&[loc.x,loc.z]
  },
  get joined(){return session.me?.role==='dm'&&!!session.remote?.zone},
  get remote(){return base.roster||[]},
  get selected(){return selected},
  get distant(){return distantId},
  get mode(){return mode},
  contains(id){return shown.items.some(i=>i.id===id)},
  focused(id){
    const current=shown.items.find(i=>i.id===id), [x,y,z]=view.snap().at
    return !!current && selected===id && Math.hypot(x-current.x,z-current.z)<.1 && Math.abs(y-current.y)<2
  }
}
""",
    )


with sync_playwright() as pw:
    browser = launch(pw)
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844},
        has_touch=True,
        is_mobile=True,
        device_scale_factor=0.45,
        service_workers="block",
    )
    ctx.set_default_timeout(35000)
    ctx.add_init_script(
        "localStorage.setItem('tableveil.prefs',JSON.stringify({opts:{quality:'low',reducedMotion:true}}))"
    )
    ctx.route("**/*", serve)
    errors = []
    pages = []

    def page(fragment=""):
        p = ctx.new_page()
        pages.append(p)
        p.on("pageerror", lambda e: errors.append(e.stack))
        p.goto(base + fragment, wait_until="domcontentloaded")
        p.wait_for_function("!!window.atlasFocusCheck")
        return p

    def target(p, action):
        return p.locator(f'button[data-a="{action}"]:visible').first

    def tap(p, action):
        target(p, action).tap()

    def monsters(p):
        tap(p, "roster")
        tap(p, "rosterTab:monsters")
        target(p, "activatePiece:north").wait_for()
        target(p, "focusPiece:west").wait_for()

    def camera(p):
        # OrbitControls reconstructs the eye position every frame.
        # Ignore tiny floating point errors in that conversion.
        view, zone = p.evaluate("[atlasFocusCheck.camera,atlasFocusCheck.zone]")
        return [round(v, 6) for v in view["pos"] + view["at"]], zone

    def select_only(p, actor):
        assert not p.evaluate("id=>atlasFocusCheck.contains(id)", actor)
        before = camera(p)
        tap(p, "activatePiece:" + actor)
        target(p, "focusActive").wait_for()
        assert p.evaluate("atlasFocusCheck.distant") == actor
        assert not p.evaluate("id=>atlasFocusCheck.contains(id)", actor)
        assert camera(p) == before, "Selecting a name changed the camera or loaded a region"

    def focus(p, action, actor):
        tap(p, action)
        p.wait_for_function("id=>atlasFocusCheck.focused(id)", arg=actor)
        target(p, "roster").wait_for()
        assert p.evaluate("atlasFocusCheck.mode") == "Move"

    try:
        host = page()
        host.evaluate("atlasFocusCheck.seed()")
        monsters(host)
        target(host, "activatePiece:hidden").wait_for()
        target(host, "activatePiece:private").wait_for()
        select_only(host, "north")
        focus(host, "focusActive", "north")
        assert host.evaluate("atlasFocusCheck.zone") == [332, -218]
        print("PASS · Host selection left the camera still until Focus, including fractional coordinates.")

        monsters(host)
        focus(host, "focusPiece:west", "west")
        assert host.evaluate("atlasFocusCheck.zone") == [-397, 301]
        print("PASS · Direct row focus activated the distant actor.")

        tap(host, "invite")
        host.select_option("#tv-link-method", "browser")
        host.locator("#tv-link-start").tap()
        code = host.locator("#tv-link-code").inner_text().replace("-", "")
        host.locator("#tv-link-close").tap()
        guest = page("#join=" + code)
        guest.fill("#tv-link-name", "Second DM")
        guest.select_option("#tv-link-role", "dm")
        guest.locator("#tv-link-connect").tap()
        host.locator(".tv-link-approve").tap()
        guest.wait_for_function("atlasFocusCheck.joined")
        assert guest.evaluate("atlasFocusCheck.remote.some(i=>i.id==='north')")
        assert not guest.evaluate("atlasFocusCheck.remote.some(i=>['private','hidden'].includes(i.id))")
        host_camera = camera(host)
        monsters(guest)
        assert not target(guest, "activatePiece:hidden").count()
        assert not target(guest, "activatePiece:private").count()
        select_only(guest, "north")
        focus(guest, "focusActive", "north")
        assert guest.evaluate("atlasFocusCheck.zone") == [332, -218]
        assert camera(host) == host_camera
        assert host.evaluate("atlasFocusCheck.selected==='west'")
        monsters(guest)
        focus(guest, "focusPiece:west", "west")
        assert guest.evaluate("atlasFocusCheck.zone") == [-397, 301]
        assert camera(host) == host_camera
        assert not errors, errors
        print("PASS · Co-DM filtered entries, remote activation, focus and independent camera.")
    except Exception:
        print("Errors", errors)
        for p in pages:
            print(p.evaluate("""()=>({
              mode:atlasFocusCheck.mode, selected:atlasFocusCheck.selected, distant:atlasFocusCheck.distant,
              camera:atlasFocusCheck.camera, zone:atlasFocusCheck.zone,
              controls:[...document.querySelectorAll('#hud [data-a],#sheet [data-a]')].map(el=>el.dataset.a).slice(0,60)
            })"""))
        raise
    finally:
        browser.close()
