"""Camera key, input profiles and new shortcuts on touch and desktop."""

import os
import re
from playwright.sync_api import expect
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

    def current(name):
        # All three signals must describe the active state, even when the
        # user assigns a different shortcut to tapping the camera key.
        assert key.locator("small:visible").all_inner_texts() == [name]
        expect(key).to_have_accessible_name(
            re.compile(rf"^(?:Camera(?: mode)?\W+)?{name}\b", re.I)
        )
        expected_mode = "pin" if name in ("Orbit", "Lens") else "free"
        assert js("check.view.snap().mode") == expected_mode
        glyph = {"Move": "move", "View": "eye"}.get(name)
        if glyph:
            assert key.locator("svg:visible").evaluate(
                """async (svg, glyph) => {
                    const {icon} = await import('./icons.js')
                    const expected = document.createElement('div')
                    expected.innerHTML = icon(glyph)
                    return svg.innerHTML === expected.firstElementChild.innerHTML
                }""",
                glyph,
            ), name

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
    current("Move")
    key.tap()
    current("View")
    key.tap()
    current("Move")
    controls()
    assert p.locator(".cam-summary").inner_text().startswith("Move")
    tap("camDo:pin")
    current("Orbit")
    shot("pinned")
    key.tap()
    current("Move")
    print(
        "The camera key toggles Move and View, opens on hold, centres and releases a pin."
    )
    key.click(button="right")
    tap("camDo:swap")
    assert p.locator(".cam-summary").inner_text().startswith("View")
    tap("camDo:swap")
    assert p.locator(".cam-summary").inner_text().startswith("Move")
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
    assert not p.locator('select[data-f="nav.moveVertical"]').count()
    shot("full")
    p.select_option('[data-f="nav.tapAction"]', "cycle")
    tap("close")
    for name in ["View", "Orbit", "Move"]:
        key.tap()
        current(name)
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
        and c["portraitOrbit"] == 2.4
        and c["landscapePan"] == 2.1
    )
    assignment = p.locator('select[data-f="nav.tapAction"]')
    for action in ("quick", "selection", "top", "frame", "level", "in", "out", "pin"):
        key.click(button="right")
        assignment.select_option(action)
        tap("close")
        current("Move")
    key.tap()
    current("Orbit")
    key.tap()
    current("Move")
    controls()
    tap("camDo:swap")
    tap("close")
    current("View")
    key.tap()
    current("Lens")
    key.tap()
    current("View")
    p.reload()
    p.locator('#lobby [data-a="continue"]').tap()
    key.wait_for()
    current("View")
    assert js("check.view.navigation().tapAction==='pin'")
    assert js(
        "check.view.navigation().portraitOrbit===2.4 && check.view.navigation().landscapePan===2.1"
    )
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
