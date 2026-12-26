"""Check selection, camera gestures, quick edits, lists and saved preferences."""

from testbase import *
from playwright.sync_api import expect
import sys


def seam(r):
    if r.request.url != base + "app.js":
        return route(r)
    r.fulfill(
        content_type="text/javascript",
        body=(root / "app.js").read_text()
        + """
window.check={
  setup(){
    const w=createWorld(1,15)
    for(const [id,asset,role,x,z,more] of [
      ['scout','ranger','pc',-1,0,{name:'Elara',sightRange:6}],
      ['second','knight','pc',2,0,{name:'Bryn',sightRange:2}],
      ['friend','knight','npc',1,3,{name:'Emil'}],
      ['wolf','wolf','monster',-3,1,{name:'Timber'}],
      ['hound','hellhound','monster',2,-1,{name:'Hound'}],
      ['hidden','guardian','monster',-4,-2,{hidden:true,name:'Sentinel'}],
      ['secret','guardian','monster',4,-2,{private:true,name:'Keeper'}],
      ['door','door','object',-5,4,{}],['prop','chest','object',-2,-2,{}], ['lamp','lantern','object',0,2,{}],
    ]) w.items.push({id,name:id,asset,role,x,z,y:0,scale:1,rot:0,...more})
    setWorld(w)
    switchMode('Move')
    view.look({x:0,y:0,z:0},11)
  },
  get selected(){return selected},get pick(){return activePick?.itemId},
  get prefs(){return JSON.parse(localStorage.getItem('tableveil.prefs')||'{}').opts},
  item(id){return rendered.items.find(i=>i.id===id)},view,act,
}
""",
    )


with sync_playwright() as pw:
    b = launch(pw)
    c = b.new_context(
        viewport={"width": 390, "height": 844},
        has_touch=True,
        is_mobile=True,
        device_scale_factor=0.6,
        service_workers="block",
    )
    c.route("**/*", seam)
    c.add_init_script(
        "if(!localStorage.getItem('tableveil.prefs'))localStorage.setItem('tableveil.prefs',JSON.stringify({opts:{quality:'low',reducedMotion:true}}))"
    )
    p = load(c)
    errors = []
    p.on("pageerror", lambda e: errors.append(e.stack))
    p.set_default_timeout(35000)
    js = p.evaluate

    def tap(a):
        p.locator(f'[data-a="{a}"]:visible').first.tap()

    def press(a):
        js("(a)=>check.act(a)", a)

    def shot(label):
        if "--snap" in sys.argv:
            p.screenshot(path="check6-" + label + ".png", scale="css")

    def pos(x, z, y=0):
        v = js("([x,z,y])=>check.view.project({x,z,y})", [x, z, y])
        return [v["x"], v["y"]]

    def point(id):
        v = js("id=>check.view.project(check.item(id),.55)", id)
        return [v["x"], v["y"]]

    def frame():
        js("new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))")

    def move(a, d, touch=True):
        if not touch:
            p.mouse.move(*a)
            p.mouse.down()
            p.mouse.move(*d, steps=3)
            p.mouse.up()
            return
        cd = c.new_cdp_session(p)
        for k, pt in [
            ("touchStart", a),
            ("touchMove", [(x + y) / 2 for x, y in zip(a, d)]),
            ("touchMove", d),
            ("touchEnd", None),
        ]:
            cd.send(
                "Input.dispatchTouchEvent",
                {
                    "type": k,
                    "touchPoints": [{"x": pt[0], "y": pt[1], "id": 1}] if pt else [],
                },
            )
        cd.detach()

    def quick(key, value):
        loc = p.locator('[data-quick="' + key + '"]')
        loc.fill(value)
        loc.blur()

    def checklayout(w, h):
        p.set_viewport_size({"width": w, "height": h})
        frame()
        shot(f"{w}x{h}")
        issues = js("""()=>{
          const nodes=[...document.querySelectorAll('.piece-quick :is(button,input,select),#facing,#elevationHandle,.dock button,.rightbar button,.selection-rail button')]
          return nodes.filter(e=>{
            const b=e.getBoundingClientRect()
            if(!b.width)return false
            const hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)
            return b.left<-.5||b.right>innerWidth+.5||b.bottom>innerHeight+.5||!e.contains(hit)
          }).map(e=>[e.id||e.dataset.a||e.dataset.quick,e.getBoundingClientRect().toJSON()])
        }""")
        assert not issues, (w, h, issues)

    try:
        p.wait_for_function("!!window.check")
        tap("continue")
        js("check.setup()")
        frame()
        before = js("check.view.snap().at")
        move(point("scout"), pos(0, 1))
        frame()
        assert js("check.item('scout').x===-1 && check.selected==null")
        assert js("check.view.snap().at") != before
        # A quick walk can take the original target outside the viewport.
        js("check.view.look({x:0,y:0,z:0},11)")
        frame()
        before_select = js("check.view.snap()")
        p.touchscreen.tap(*point("scout"))
        assert js("check.selected==='scout'")
        p.wait_for_timeout(350)
        assert js("check.view.snap()") == before_select
        frame()
        shot("quick")
        tap("cameraKey")
        focus_box = p.locator('[data-a=focusLock]:visible').bounding_box()
        mode_box = p.locator('.camera-key:visible').bounding_box()
        assert abs(focus_box["y"] - mode_box["y"]) < 8 and 0 < mode_box["x"] - focus_box["x"] < 65
        tap("focusLock")
        assert js("check.view.snap().mode==='pin' && check.view.snap().at[0]===-1")
        assert p.locator(".camera-key small:visible").inner_text() == "Lens"
        tap("focusUnlock")
        assert p.locator(".camera-key small:visible").inner_text() == "View"
        tap("focusLock")
        tap("cameraKey")
        assert p.locator(".camera-key small:visible").inner_text() == "View"
        tap("cameraKey")
        tap("focusLock")
        move(point("scout"), pos(0, 1))
        assert js("check.item('scout').x===0 && check.item('scout').z===1")
        assert js("check.view.snap().at[0]===0 && check.view.snap().at[2]===1")
        tap("cameraKey")
        press("undo")
        press("stop")
        js("check.view.look({x:0,y:0,z:0},11)")
        frame()
        before_select = js("check.view.snap()")
        p.touchscreen.tap(*point("scout"))
        assert js("check.selected==='scout'")
        p.wait_for_timeout(350)
        assert js("check.view.snap()") == before_select
        frame()
        move(point("second"), pos(3, 1), False)
        assert js("check.item('second').x===2 && check.selected==='scout'")
        print(
            "Touch and mouse pan first, tap to select, drag the active piece and undo passed"
        )
        for wh in [
            (320, 568),
            (568, 320),
            (844, 390),
            (768, 1024),
            (1280, 800),
            (390, 844),
        ]:
            checklayout(*wh)
        p.select_option('[data-quick="pose"]', "swim")
        quick("height", "2.125")
        quick("rotation", "-45")
        tap("quick:hidden")
        assert js(
            "(()=>{const i=check.item('scout');return i.y===2.125&&i.rot===315&&i.pose==='swim'&&i.hidden})()"
        )
        shot("hidden")
        press("undo")
        assert js("!check.item('scout').hidden")
        print(
            "Phone, landscape, tablet and desktop controls, pose, height, rotation, hiding and undo passed"
        )
        js("check.setup()")
        tap("roster")
        shot("list")
        expect(p.locator("#roster .directory-row")).to_have_count(3)
        tap("rosterTab:visible")
        expect(p.locator("#roster .directory-row")).to_have_count(1)
        expect(p.locator("#roster")).to_contain_text("Hound")
        p.select_option('[data-f="rosterEye"]', "scout")
        expect(p.locator("#roster .directory-row")).to_have_count(2)
        shot("sight")
        tap("rosterTab:monsters")
        expect(p.locator("#roster .directory-row")).to_have_count(4)
        shot("monsters")
        old = js("check.view.snap().at")
        tap("activatePiece:wolf")
        assert js("check.selected==='wolf' && check.view.snap().at[0]===0")
        assert js("check.view.snap().at") == old
        p.locator('[data-a="cameraKey"]').click(button="right")
        tap("camDo:selection")
        assert js("check.view.snap().at[0]===-3")
        for id, action, prop in [
            ("prop", "toggleopen", "open"),
            ("door", "toggleopen", "open"),
            ("lamp", "power", "on"),
        ]:
            tap("roster")
            tap("rosterTab:all")
            tap("focusPiece:" + id)
            shot(id)
            if id == "door":
                expect(p.locator('[data-quick="height"]')).to_have_count(0)
            tap("quick:" + action)
            assert js(f"check.item('{id}').{prop}") == (id != "lamp")
        print(
            "Party sight, chosen hero sight, board-wide list, Focus, chest and light controls passed"
        )
        press("mode:Play")
        tap("roster")
        expect(p.locator('[data-a="rosterTab:monsters"]')).to_have_count(0)
        tap("rosterTab:visible")
        expect(p.locator("#roster .directory-row")).to_have_count(1)
        tap("activatePiece:hound")
        assert js("check.pick==='hound'")
        expect(p.locator(".piece-quick")).to_have_count(0)
        press("mode:Move")
        press("settings")
        area = p.locator('[data-f="cutArea"]')
        expect(area).to_have_value("4")
        area.press("End")
        expect(area).to_have_value("16")
        tap("instantDrag")
        shot("settings")
        tap("close")
        assert js("check.prefs.cutArea===16 && check.prefs.instantDrag")
        js("check.view.look({x:0,y:0,z:0},11)")
        frame()
        move(point("scout"), pos(0, 1), False)
        assert js("check.item('scout').x===0 && check.item('scout').z===1")
        p.reload()
        p.wait_for_function("!!window.check")
        tap("continue")
        press("settings")
        expect(area).to_have_value("16")
        expect(p.locator('#sheet .sel[data-a="instantDrag"]')).to_have_count(1)
        assert not errors, errors
        print(
            "Play sight projection, area slider, instant drag override and preference reload passed"
        )
    finally:
        b.close()
