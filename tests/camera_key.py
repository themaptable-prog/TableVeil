"""Camera key, input profiles and new shortcuts on touch and desktop."""

import os
from camera import seam, legacy, near
from testbase import launch, load, sync_playwright


def run(browser):
    context = browser.new_context(
        viewport={"width": 390, "height": 844},
        device_scale_factor=0.7,
        has_touch=True,
        is_mobile=True,
        service_workers="block",
    )
    context.route("**/*", seam)
    context.add_init_script(
        "if(!localStorage.getItem('tableveil.prefs'))localStorage.setItem('tableveil.prefs',JSON.stringify({opts:{quality:'low',reducedMotion:true}}))"
    )
    p = load(context)
    p.set_default_timeout(35000)
    js = p.evaluate
    errors = []
    p.on("pageerror", lambda e: errors.append(e.stack))
    p.locator('#lobby [data-a="continue"]').tap()
    p.locator("#hud .camera-key").wait_for()
    js("check.setup()")
    cd = context.new_cdp_session(p)
    key = p.locator("#hud .camera-key")

    def tap(action):
        p.locator(f'button[data-a="{action}"]:visible').first.tap()

    def shot(name):
        if os.getenv("SHOTS"):
            p.screenshot(
                path=os.path.join(os.getenv("SHOTS"), name + ".png"), scale="css"
            )

    def touch(kind, points):
        cd.send(
            "Input.dispatchTouchEvent", dict(type="touch" + kind, touchPoints=points)
        )

    def reset():
        js("c=>check.view.setCam(c)", legacy)

    def controls():
        rect = key.bounding_box()
        x, y = rect["x"] + rect["width"] / 2, rect["y"] + rect["height"] / 2
        touch("Start", [dict(id=47, x=x, y=y)])
        p.locator("#sheet .cam-mini").wait_for()
        touch("End", [])
        p.wait_for_timeout(100)
        assert p.locator("#sheet .cam-mini").is_visible()
        assert js(
            "document.querySelector('#sheet').scrollWidth<=document.querySelector('#sheet').clientWidth+1"
        )

    def check_layout(width, height):
        p.set_viewport_size(dict(width=width, height=height))
        p.wait_for_timeout(150)
        assert key.count() == 1
        assert key.evaluate("""el=>{
          const b=el.getBoundingClientRect()
          return b.width>0 && b.height>0 && b.left>=0 && b.right<=innerWidth && b.top>=0 && b.bottom<=innerHeight &&
             el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
        }"""), (width, height)
        assert js(
            """!document.querySelector('#hud :is([data-a=top],[data-a=pan],[data-a=in],[data-a=out],[data-a=home],[data-a=cameraFree])')"""
        )
        shot(f"hud-{width}")
        controls()
        assert p.locator(
            'input[data-f="nav.'
            + ("portrait" if width < height else "landscape")
            + 'Pan"]'
        ).count()
        shot(f"quick-{width}")
        tap("close")

    reset()
    for size in [
        (320, 568),
        (568, 320),
        (844, 390),
        (768, 1024),
        (1240, 800),
        (390, 844),
    ]:
        check_layout(*size)
    assert key.locator("span:visible:not(.cam-sr)").inner_text().strip() == "Move"
    key.tap()
    assert key.locator("span:visible:not(.cam-sr)").inner_text().strip() == "Look"
    key.tap()
    assert key.locator("span:visible:not(.cam-sr)").inner_text().strip() == "Move"
    controls()
    assert p.locator(".cam-summary").inner_text().startswith("Move first")
    tap("camDo:pin")
    assert key.locator("span:visible:not(.cam-sr)").inner_text().strip() == "Orbit"
    assert js("check.view.snap().mode==='pin'")
    shot("pinned")
    key.tap()
    assert js("check.view.snap().mode==='free'")
    print(
        "The camera key toggles Move and Look, opens on hold, centres and releases a pin."
    )
    key.click(button="right")
    tap("camDo:swap")
    assert p.locator(".cam-summary").inner_text().startswith("Look first")
    tap("camDo:swap")
    p.select_option('[data-f="nav.profile"]', "landscape")
    p.locator('[data-f="nav.landscapePan"]').fill("2.1")
    p.select_option('[data-f="nav.profile"]', "portrait")
    assert p.locator('[data-f="nav.portraitPan"]').input_value() == "1.6"
    p.locator('[data-f="nav.portraitOrbit"]').fill("2.4")
    p.select_option('[data-f="nav.profile"]', "auto")
    p.set_viewport_size(dict(width=844, height=390))
    p.locator('input[data-f="nav.landscapePan"]').wait_for()
    assert p.locator('input[data-f="nav.landscapePan"]').input_value() == "2.1"
    p.set_viewport_size(dict(width=390, height=844))
    p.locator('input[data-f="nav.portraitOrbit"]').wait_for()
    assert p.locator('input[data-f="nav.portraitOrbit"]').input_value() == "2.4"
    tap("camera")
    assert p.locator('select[data-f="nav.device"]').is_visible()
    assert p.locator('select[data-f="nav.moveVertical"]').input_value() == "height"
    p.select_option('[data-f="nav.moveVertical"]', "tilt")
    shot("full")
    p.select_option('[data-f="nav.tapAction"]', "cycle")
    tap("close")
    for name in ["Look", "Orbit", "Move"]:
        key.tap()
        assert key.locator("span:visible:not(.cam-sr)").inner_text().strip() == name, (
            name,
            key.locator("span:visible:not(.cam-sr)").inner_text(),
        )
    print(
        "Auto orientation, independent profiles, right-click, full options and user-defined cycle passed."
    )
    key.press("Shift+Enter")
    assert p.locator("#sheet .cam-mini").is_visible()
    tap("camDo:top")
    assert js("check.view.snap().pos[1]>10")
    controls()
    tap("camDo:frame")
    reset()
    controls()
    tap("camDo:in")
    assert js("check.view.snap().pos[2]<10")
    tap("camDo:out")
    near(js("check.view.snap().pos"), legacy["pos"])
    tap("close")
    c = js("JSON.parse(localStorage.getItem('tableveil.prefs')).opts.camera")
    assert (
        c["tapAction"] == "cycle"
        and c["moveVertical"] == "tilt"
        and c["portraitOrbit"] == 2.4
        and c["landscapePan"] == 2.1
    )
    p.reload()
    p.locator('#lobby [data-a="continue"]').tap()
    key.wait_for()
    assert js(
        "check.view.navigation().portraitOrbit===2.4 && check.view.navigation().landscapePan===2.1"
    )
    assert js("check.view.navigation().moveVertical==='tilt'")
    assert not errors, errors
    print(
        "Keyboard, overhead, frame, flight controls, reload and viewport layouts passed."
    )


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = launch(pw)
        try:
            run(browser)
        finally:
            browser.close()
