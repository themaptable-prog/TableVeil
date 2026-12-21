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
    context.route("**/*", route)
    context.add_init_script(
        """localStorage.setItem('tableveil.prefs',JSON.stringify({opts:{quality:'low'}}))"""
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
                press(g, "menu")
                sheet(g, "join")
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
        press(p, "moveask")
        for x, y in [(190, 360), (178, 382), (232, 360), (208, 320), (140, 345)]:
            p.touchscreen.tap(x, y)
            p.wait_for_timeout(250)
            if button(p, "send", "#sheet").count():
                break
        expect(hPanel(p)).to_contain_text("Mark")
        snap(p, "aim")
        sheet(p, "send")
        press(h, "marks", ".dock")
        expect(h.locator("#sheet")).to_contain_text("Guest player")
        log("host received a move request")
        snap(h, "marker")
        h.locator('#sheet button[data-a^="approve:"]').first.click()
        expect(h.locator('#sheet button[data-a^="approve:"]')).to_have_count(0)
        close(h)
        close(p)
        press(p, "marks", ".dock")
        expect(p.locator("#sheet")).to_contain_text("No open requests")
        close(p)
        log("player saw approval")
        dm = join("dm")
        expect(button(dm, "mode:Build")).to_be_visible()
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
        press(h, "session", ".actions")
        h.locator("#sheet .pad").filter(has_text="Guest player").locator(
            'button[data-a^="kick:"]'
        ).click()
        p.locator("#tv-link-root:visible").wait_for()
        p.click("#tv-link-close")
        close(p)
        close(h)
        log("player disconnected")
        tv = join("table", True, p)
        expect(tv.locator(".tabletitle")).to_be_visible()
        snap(tv, "table")
        press(dm, "menu")
        sheet(dm, "cast")
        sheet(dm, "blackout")
        expect(tv.locator("#curtain")).to_contain_text("Intermission")
        sheet(dm, "blackout")
        expect(tv.locator("#curtain")).not_to_be_visible()
        log("table blackout on/off passed")
        press(h, "invite")
        h.click("#tv-link-stop")
        expect(dm.locator("#tv-link-status")).to_contain_text("Session ended")
        expect(tv.locator("#tv-link-status")).to_contain_text("Session ended")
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
