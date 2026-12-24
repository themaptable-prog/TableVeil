"""Replay the practice maps and exercise role filters on a small phone."""

from testbase import launch, load, route, sync_playwright

with sync_playwright() as pw:
    browser = launch(pw)
    context = browser.new_context(
        viewport={"width": 360, "height": 780},
        is_mobile=True,
        has_touch=True,
        device_scale_factor=0.6,
        service_workers="block",
        reduced_motion="reduce",
    )
    context.route("**/*", route)
    page = load(context, "learn/?role=player#break")
    errors = []
    page.on("pageerror", lambda e: errors.append(e.stack))
    page.wait_for_function("window.guideReady === true")
    assert page.locator("#fallback").is_hidden()
    page.tap("#practice")
    page.tap("#lessons")

    def listed():
        return set(
            page.locator("[data-lesson]").evaluate_all(
                "nodes => nodes.map(n=>n.dataset.lesson)"
            )
        )

    assert {"home", "last-pick", "active-surface", "break", "explore"} <= listed()
    assert {"covers", "underwater"} <= listed()
    assert {"visible-roster", "cut-area"} <= listed()
    assert not {"drag-mode", "quick", "quick-state", "quick-hide", "roster", "all-pieces", "distant"} & listed()
    assert not {"cover-paint", "world", "tiny", "height"} & listed()
    assert not {"pause", "live-history", "limits", "studio-base", "valley"} & listed()
    page.tap('#roles button:text-is("Studio")')
    assert "studio-base" in listed()
    page.tap('#roles button:text-is("Table")')
    assert "cut-area" in listed()
    assert not {"drag-mode", "roster", "visible-roster"} & listed()
    page.tap('#roles button:text-is("Co-DM")')
    assert {"drag-mode", "quick", "quick-state", "roster", "all-pieces", "distant", "visible-roster"} <= listed()
    assert {
        "bases",
        "pause",
        "live-history",
        "limits",
        "infinite",
        "explore",
    } <= listed()
    assert {
        "world",
        "building",
        "underground",
        "cover-paint",
        "height",
        "swim",
        "dragons",
        "tiny",
    } <= listed()
    page.tap('#roles button:text-is("Host")')
    assert {"valley", "quick-hide"} <= listed()
    page.tap('[data-lesson="pause"]')
    page.locator("#scrub button").nth(2).tap()
    assert "Paused" in page.inner_text("#badge")
    page.locator("#scrub button").last.tap()
    assert "Paused" not in page.inner_text("#badge")
    page.tap("#lessons")
    page.tap('[data-lesson="limits"]')
    page.locator("#scrub button").nth(2).tap()
    page.fill("#sim input", "-1")
    page.wait_for_function("document.querySelector('#action').textContent === 'Upper'")
    page.fill("#sim input", "0.5")
    page.wait_for_function(
        "document.querySelector('#action').textContent === 'Apply bounds'"
    )
    page.tap("#sim .lit")
    page.wait_for_function(
        "document.querySelector('#status').textContent.includes('Bounded')"
    )

    # Switch from the 3D stage to the actual world overview. Check that its
    # guide rings accept a tap at a projected coordinate on a phone.
    page.tap("#lessons")
    page.tap('[data-lesson="waterways"]')
    page.locator("#scrub button").nth(1).tap()
    overview = page.locator('canvas[aria-label="Practice world overview"]')
    assert overview.is_visible()
    assert overview.evaluate("""canvas=>{
        const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height)
        return new Set(new Uint32Array(pixels.data.buffer)).size>10
    }""")
    ring = page.locator("#start").bounding_box()
    page.touchscreen.tap(ring["x"] + ring["width"] / 2, ring["y"] + ring["height"] / 2)
    page.wait_for_function(
        "document.querySelector('#action').textContent==='Mark the outlet'"
    )
    page.tap("#lessons")
    page.tap('[data-lesson="swim"]')
    assert overview.is_hidden()
    assert page.locator("#canvas").is_visible()
    page.locator("#scrub button").nth(4).tap()
    page.fill("#sim input", "2")
    page.wait_for_function("document.querySelector('#action').textContent==='Swim'")

    def practise(lesson, step):
        page.tap("#lessons")
        page.tap(f'[data-lesson="{lesson}"]')
        page.locator("#scrub button").nth(step).tap()

    def status(label):
        page.wait_for_function(
            "s=>document.querySelector('#status').textContent===s", arg=label
        )

    def drag_trail():
        def centre(selector):
            ring = page.locator(selector).bounding_box()
            return ring["x"] + ring["width"] / 2, ring["y"] + ring["height"] / 2

        start, end = centre("#start"), centre("#destination")
        page.mouse.move(*start)
        page.mouse.down()
        page.mouse.move(*end, steps=5)
        page.mouse.up()

    practise("camera", 3)
    assert page.inner_text("#action") == "Fly and steer"
    touch = context.new_cdp_session(page)
    box = page.locator("#surface").bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.6

    def steer(dx, dy, spread):
        for kind, points in [
            ("touchStart", [(x - 30, y), (x + 30, y)]),
            ("touchMove", [(x - 30 + dx - spread, y + dy), (x + 30 + dx + spread, y + dy)]),
            ("touchEnd", []),
        ]:
            touch.send(
                "Input.dispatchTouchEvent",
                dict(
                    type=kind,
                    touchPoints=[dict(id=i + 1, x=u, y=v) for i, (u, v) in enumerate(points)],
                ),
            )

    steer(28, -28, 0)
    steer(0, 0, 23)
    assert page.inner_text("#status") != "Free · Fly and steer"
    steer(28, -28, 23)
    status("Free · Fly and steer")
    practise("move-height", 0)
    start = page.locator("#start").bounding_box()
    end = page.locator("#destination").bounding_box()
    x = start["x"] + start["width"] / 2 + 30
    y = start["y"] + start["height"] / 2
    steer(0, end["y"] - start["y"], 0)
    status("Move · Rise")
    for index, before, after in [(1, "Move", "View"), (3, "View", "Move")]:
        page.locator("#scrub button").nth(index).tap()
        button = page.locator("#sim .lit")
        assert button.inner_text() == before
        button.tap()
        assert button.inner_text() == after
    touch.detach()
    practise("drag-mode", 0)
    drag_trail()
    status("Only the camera moved")
    page.locator("#scrub button").nth(2).tap()
    drag_trail()
    status("Bryn moved")
    practise("quick", 3)
    page.tap("#sim .lit")
    status("Bryn · Kneel")
    page.locator("#scrub button").nth(4).tap()
    drag_trail()
    status("Altitude · 1")
    page.locator("#scrub button").nth(5).tap()
    page.fill("#sim input[type=number]", "2")
    status("Altitude · 2")
    page.locator("#scrub button").nth(7).tap()
    page.fill("#sim input[type=number]", "90")
    status("Facing · 90°")
    practise("cut-area", 2)
    page.fill("#sim input", "1")
    status("1× area")
    page.locator("#scrub button").nth(3).tap()
    page.fill("#sim input", "9")
    status("9× area")
    practise("visible-roster", 2)
    page.tap('[data-actor="friend"]')
    status("Ash selected")
    page.locator("#scrub button").nth(6).tap()
    assert page.locator("[data-actor]").count() == 1
    page.tap('[data-actor="wolf"]')
    status("Wolf selected")
    page.locator("#scrub button").nth(9).tap()
    page.tap('[data-focus="wolf"]')
    status("Wolf in view")
    practise("roster", 6)
    assert page.locator("[data-actor]").count() == 1
    assert page.locator('[data-actor="spider"]').count() == 0
    page.locator("#scrub button").nth(10).tap()
    assert page.locator("[data-actor]").count() == 2
    page.tap('[data-actor="spider"]')
    status("Spider selected")
    practise("distant", 2)
    assert "Distant" in page.inner_text('[data-actor="sample"]')
    page.tap('[data-actor="sample"]')
    status("Ash selected")
    page.locator("#scrub button").nth(3).tap()
    page.tap("#sim .lit")
    status("Ash in view")

    counts = page.evaluate("""async () => {
        const {lessons} = await import('./lessons.js')
        const {createStage,practiceRoster} = await import('./stage.js')
        const wolves = open => practiceRoster('gate',{filtered:'hero',open},'Visible monsters')
        if(wolves(false).length || wolves(true)[0]?.id !== 'wolf') throw Error('Practice door sight')
        if(practiceRoster('party',{hidden:true},'Visible monsters').length) throw Error('Hidden wolf listed')
        const stage = createStage(document.createElement('canvas'))
        const seen = new Set()
        let steps = 0
        for (const lesson of lessons) {
            if (seen.has(lesson.id)) throw new Error('Duplicate lesson ' + lesson.id)
            seen.add(lesson.id)
            let state = lesson.initial
            stage.set(lesson.scene, state, state)
            for (const step of lesson.steps) {
                if (step.type === 'roster' &&
                    !practiceRoster(lesson.scene,state,step.tab,step.query).some(i=>i.id===step.actor))
                    throw new Error('Missing practice piece ' + step.actor + ' in ' + lesson.id)
                const next = {...state, ...step.effect}
                stage.set(lesson.scene, state, next)
                if (step.type === 'slide') {
                    const goal = (step.to - step.min) / step.inc
                    if (step.to < step.min || step.to > step.max || Math.abs(goal - Math.round(goal)) > .001)
                        throw new Error('Unreachable slider in ' + lesson.id)
                }
                state = next
                steps++
            }
        }
        return {lessons: seen.size, steps}
    }""")
    assert not errors, errors
    print("Walkthroughs passed", counts)
    browser.close()
