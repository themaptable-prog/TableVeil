"""Mobile rendering profiles, world presets and elevation targets."""
from testbase import launch, root, route, load, sync_playwright, base


def serve(r):
    if r.request.url == base + "app.js":
        return r.fulfill(
            content_type="text/javascript",
            body=(root / "app.js").read_text()
            + """
            window.testMountain = {view, get world(){return rendered}, act, lookAtPiece, opts}
            """,
        )
    route(r)


with sync_playwright() as pw:
    b = launch(pw)
    ctx = b.new_context(
        viewport={"width": 390, "height": 844},
        device_scale_factor=1.5,
        is_mobile=True,
        has_touch=True,
        service_workers="block",
    )
    ctx.route("**/*", serve)
    p = load(ctx)
    errors = []
    p.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    p.on("pageerror", lambda err: errors.append(err.stack))
    p.set_default_timeout(40000)
    p.select_option(".home-detail select", "ultra")
    p.tap(".deep-demo")
    p.wait_for_selector("#hud .worldname")
    p.wait_for_function("testMountain.view.stats().calls > 0")
    js = p.evaluate
    assert js("testMountain.world.cells.length") > 1200
    assert js("testMountain.world.items.length") > 100
    assert js("map.width===273 && map.dataset.detail==='ultra'")
    assert not js("map.getContext('webgl2').getContextAttributes().antialias")
    result = js("""async()=>{
      const { elevationTarget }=await import('./encounter-controls.js')
      const w=testMountain.world
      const i=w.items.find(a=>a.id==='dm-dragon')
      const f=(a, op)=>elevationTarget(a,w,op)?.y
      const upper={...i,x:-4,z:-14,y:4}
      const lower={...upper,y:-4}
      const wet={...lower,x:2,z:-14}
      testMountain.lookAtPiece(i)
      return [f(i,'snap'),f(upper,'down'),f(lower,'up'),f(lower,'snap')??null,f(wet,'down'),f({...wet,y:-6},'up')]
    }""")
    assert result == [4, -4, 4, None, -6, -4], result
    js("testMountain.act('settings')")
    for detail, width in [("low", 390), ("balanced", 585), ("high", 585), ("ultra", 273)]:
        p.select_option("#sheet [data-f=quality]", detail)
        p.wait_for_function(f"map.dataset.detail==='{detail}' && map.width==={width}")
    p.reload()
    p.wait_for_selector(".home-detail select")
    assert p.locator(".home-detail select").input_value() == "ultra"
    assert not errors, errors
    print("PASS Deep Mountain, snap, floor transfers, wet levels, Ultra Low WebGL, live graphics and preferences")
    b.close()
