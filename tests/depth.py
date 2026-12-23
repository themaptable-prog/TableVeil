"""Mobile height controls and the water surface/bed projection.

The app bridge only exposes existing state inside this test context.
"""

from testbase import base, root, route, launch, sync_playwright


def serve(r):
    if r.request.url.endswith("/app.js"):
        r.fulfill(
            body=(root / "app.js").read_text()
            + """
window.debug={view,act,edit,tap,get,change,updateItem,session,
  get w(){return shown},get selected(){return selected},get pick(){return activePick},
  get opts(){return opts},get hero(){return shown.items[0]},get sheet(){return sheet},
  get notice(){return document.getElementById('notice').textContent}
}
""",
            content_type="text/javascript",
        )
    else:
        route(r)


with sync_playwright() as pw:
    browser = launch(pw)
    context = browser.new_context(
        viewport={"width": 390, "height": 844},
        device_scale_factor=0.45,
        has_touch=True,
        service_workers="block",
    )
    context.add_init_script(
        "localStorage.setItem('tableveil.prefs',JSON.stringify({opts:{quality:'low',reducedMotion:false}}))"
    )
    context.route("**/*", serve)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(e.stack))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.set_default_timeout(25000)
    js = page.evaluate

    def act(*steps):
        for step in steps:
            js("s=>debug.act(s)", step)

    def point(x, z, y):
        q = js("([x,z,y])=>debug.view.project({x,z,y})", [x, z, y])
        return q["x"], q["y"]

    def slider(dy):
        handle = page.locator("#elevationHandle")
        handle.wait_for()
        v = handle.bounding_box()
        x, y = v["x"] + v["width"] / 2, v["y"] + v["height"] / 2
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x, y - dy, steps=4)
        page.mouse.up()

    def anchor(value):
        page.locator('#panel [data-f="anchorMode"]').select_option(value)

    def number(field, value):
        el = page.locator('#panel [data-f="' + field + '"]')
        el.fill(str(value))
        el.press("Enter")

    try:
        page.goto(base)
        page.wait_for_selector("#boot", state="detached", timeout=30000)
        page.locator('#lobby [data-a="continue"]').tap()
        page.locator('#hud [data-a="menu"]').wait_for()
        js("""async()=>{
          const {verticalSpan,moveWithAnchor,landing,setAnchor,followAnchors}=await import('./depth.js')
          const {difference}=await import('./world.js')
          const T=await import('./vendor/three.js')
          const {buildTerrain,terrainHit}=await import('./terrain.js')
          const check=(ok,m)=>{if(!ok)throw new Error(m)}
          const floor={id:'bed',x:0,z:0,y:-4,base:-5,level:0,liquid:'water'}
          const slab={id:'slab',x:0,z:0,y:5,base:4}
          const hill={id:'rise',x:1,z:0,y:3,base:-1}
          const at={x:0,z:0,y:0},next={x:1,z:0,y:3}
          const w={cells:[floor,slab,hill],items:[],unit:5,weather:'clear'}
          check(setAnchor(at,'depth',w,-8).y===-4,'Clamp to bed')
          check(setAnchor(at,'ceiling',w,-1.25).y===2.75,'Suspended below ceiling')
          check(setAnchor({...at,y:4},'ceiling',w,-.5).y===3.5,'Flush ceiling fixture')
          check(setAnchor(at,'clearance',w,1.25).y===1.25,'Above water')
          check(landing({...at,y:7},w).y===5,'Fall onto next layer')
          check(landing({...at,y:-1},w).y===-4,'Fall from below waterline')
          const bridge={...at,id:'bridge',asset:'bridge',y:1}
          check(landing({...at,y:3},{...w,items:[bridge]}).y===1.16,'Support on deck')
          check(moveWithAnchor({...at,anchorMode:'fixed',y:2},next,w).y===2,'Fly at altitude')
          check(moveWithAnchor({...at,anchorMode:'clearance',offsetY:1.5},next,w).y===4.5,'Terrain clearance')
          check(moveWithAnchor({...at,anchorMode:'depth',offsetY:-2},at,w).y===-2,'Swim at depth')
          w.items=[['depth',-2,-2],['surface',0,0],['bed',-4,0],['fixed',0,0],['ceiling',3,-1]].map(
            ([anchorMode,y,offsetY])=>({...at,id:anchorMode,anchorMode,y,offsetY}))
          w.items.push({...at,asset:'torch',id:'lamp',parent:'depth',y:-1.5})
          const after=structuredClone(w)
          Object.assign(after.cells[0],{y:-3,level:1})
          Object.assign(after.cells[1],{base:5,y:6})
          after.items[3].y=1
          check(followAnchors(w,after,difference(w,after)),'Track terrain edits')
          check(after.items.map(i=>i.y).join()==='-1,1,-3,0,4,-0.5','Move linked pieces with correct anchors')
          const view={...w,items:[]},camera=new T.Vector3(0,8,.05)
          const ray=new T.Raycaster(camera,new T.Vector3(0,-1,0))
          const pick=g=>ray.intersectObject(g,true).map(terrainHit).filter(Boolean)[0]
          const under=buildTerrain(view,()=>null,{waterView:'under',quality:'low'})
          const pt={...at,y:-2,id:'diver'}
          under.userData.setFocus(pt,2.1,camera)
          check(pick(under).y===-4,'Clear ceiling but preserve bed')
          under.userData.setFocus(pt,2.1,camera,new Set(['slab']))
          check(pick(under).y===5,'Explicitly shown ceiling')
          const hidden=buildTerrain({...view,cells:[{...floor,hideWater:true}]},()=>null,{waterView:'above'})
          check(pick(hidden).y===-4,'Hide only the surface')
        }""")
        act("new", "arena:1", "mode:Move")
        assert js("""debug.edit('Dig a lagoon',w=>{
            for(const c of w.cells)if(Math.abs(c.x)<=4&&Math.abs(c.z)<=5)
                Object.assign(c,{mat:'sand',y:-3,base:-4,liquid:'water',level:0})
        })""")
        js("debug.view.setCam({pos:[0,12,.12],at:[0,0,0]})")

        def pick():
            return js("""()=>{const q=debug.view.project({x:1,y:0,z:0})
            const h=debug.view.hit(q.x,q.y,true)
            return [h?.face,h?.y,h?.liquid]}""")

        assert pick() == ["top", 0, True], pick()
        act("waterView")
        assert pick() == ["top", -3, False], pick()
        act("waterView")
        assert js("debug.opts.waterView==='under'")
        assert pick() == ["top", -3, False], pick()
        page.touchscreen.tap(*point(1, 0, -3))
        # Wait for single-tap pinning to exclude the double-tap gesture.
        page.wait_for_function("debug.pick?.bed&&debug.pick.y===-3", timeout=4000)
        act("waterView", "use:hero")
        page.touchscreen.tap(*point(0, 0, 0))
        act("stop")
        assert js("debug.hero.y===0")
        page.touchscreen.tap(*point(0, 0, 0.4))
        page.wait_for_timeout(125)
        assert js("""()=>{
          const a=document.getElementById('elevationHandle').getBoundingClientRect(), b=document.getElementById('facing').getBoundingClientRect()
          return a.bottom<b.top||a.left>b.right
        }""")
        slider(48)
        assert js("debug.hero.y===1&&debug.hero.anchorMode==='fixed'")
        act("undo")
        assert js("debug.hero.y===0")
        act("redo")
        assert js("debug.hero.y===1")
        page.locator("#elevationHandle").tap()
        anchor("depth")
        assert js("debug.hero.y===-1&&debug.hero.offsetY===-1")
        number("offsetY", 2.5)
        assert js("debug.hero.y===-2.5&&debug.hero.offsetY===-2.5")
        anchor("bed")
        assert js("debug.hero.y===-3")
        anchor("surface")
        assert js("debug.hero.y===0")
        number("altitude", 3.25)
        assert js("debug.hero.y===3.25")
        number("fallTime", 2)
        page.locator('#panel [data-a="landNow"]').tap()
        assert js(
            "debug.hero.y===0&&!!debug.hero.fallID&&debug.view.animating(debug.hero.id)"
        )
        act("undo")
        assert js("debug.hero.y===3.25&&!debug.view.animating(debug.hero.id)")
        assert js("""async()=>{
           const {surfacePath}=await import('./volume.js')
           const w=debug.w, start={x:0,z:0,y:-1},end={x:2,z:0,y:-3}
           const path=surfacePath(w,start,end)
           return path&&path[0].y===-1&&path.slice(1).every(p=>p.y===-3)&&surfacePath(w,{...start,y:0},{...end,y:0}).every(p=>p.y===0)
        }""")
        assert js(
            "debug.updateItem({y:-1,anchorMode:'depth',offsetY:-1,pose:'swim',role:'pc'})"
        )
        req = js(
            """()=>debug.session.mark({pc:debug.hero.id,type:'Move',anchor:{x:1,y:-3,z:0},target:{x:1,y:-1.5,z:0}}).id"""
        )
        assert req
        act("approve:" + req)
        assert js(
            "debug.hero.x===1&&debug.hero.y===-1.5&&debug.hero.anchorMode==='depth'&&debug.hero.offsetY===-1.5&&debug.hero.pose==='swim'"
        )
        act("waterView", "waterView")
        assert js(
            "debug.updateItem({scale:.125,baseWidth:.125,baseDepth:.125,pose:'swim'})"
        )
        assert js("""()=>{
           debug.view.setCam({pos:[0,24,.05],at:[0,-2,0]})
           const pt=debug.view.project(debug.hero,.05)
           const x=pt.x+13
           return debug.view.hit(x,pt.y)?.item?.id===debug.hero.id&&!!debug.view.hit(x,pt.y,true)?.cell
        }""")
        assert js("""()=>{
           if(!debug.updateItem({baseWidth:2,baseDepth:2,fixedBase:true}))return false
           const pt=debug.view.project(debug.hero,.05)
           return debug.view.hit(pt.x+13,pt.y)?.item?.id===debug.hero.id
        }""")
        # An incidental piece of small scenery must leave the surrounding
        # terrain selectable. Only the actor gets an oversized contact area.
        assert js("""()=>{
           const pot={id:'pot',asset:'camp-kettle',x:-2,y:-3,z:0,rot:0,scale:.345,role:'object'}
           if(!debug.edit('Scenery',w=>w.items.push(pot)))return false
           const pt=debug.view.project(pot,.11)
           return !!debug.view.hit(pt.x+16,pt.y)?.cell
        }""")
        act("mode:Play")
        assert page.locator("#elevationHandle").is_hidden()
        assert not errors, errors
        print(
            "PASS · Water skin and bed, cutaways, drag elevation, layered anchors, reversible fall, swimming marker approval and Play restrictions"
        )
    except Exception:
        print("Browser errors", errors)
        print(
            js(
                "window.debug&&[debug.hero,debug.selected,debug.pick,debug.sheet,debug.notice]"
            )
        )
        raise
    finally:
        browser.close()
