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
    assert not {"cover-paint", "world", "tiny", "height"} & listed()
    assert not {"pause", "live-history", "limits", "studio-base", "valley"} & listed()
    page.tap('#roles button:text-is("Studio")')
    assert "studio-base" in listed()
    page.tap('#roles button:text-is("Co-DM")')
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
    assert "valley" in listed()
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

    counts = page.evaluate("""async () => {
        const {lessons} = await import('./lessons.js')
        const {createStage} = await import('./stage.js')
        const stage = createStage(document.createElement('canvas'))
        const seen = new Set()
        let steps = 0
        for (const lesson of lessons) {
            if (seen.has(lesson.id)) throw new Error('Duplicate lesson ' + lesson.id)
            seen.add(lesson.id)
            let state = lesson.initial
            stage.set(lesson.scene, state, state)
            for (const step of lesson.steps) {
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
