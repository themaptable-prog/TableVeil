"""Check post-sight layer filtering, connected cover, group paint and touch controls."""

from testbase import launch, load, root, route, sync_playwright


def serve(req):
    if req.request.url.endswith("/app.js"):
        req.fulfill(
            content_type="text/javascript",
            body=(root / "app.js").read_text()
            + """
window.cv = {act,tap,layers,view,
 get map(){return shown},
 get render(){return coverMap(shown)},
 get ids(){return [...layers.effective]},
 get layer(){return activePick},
 pick(id){tap({cell:shown.cells.find(c=>c.id===id),face:'top'})},
 prepare(){
  const w = createWorld(1,11)
  w.cells.push(
   {id:'r1',x:0,z:0,base:2.75,y:3,mat:'grass',cover:'roof'},
   {id:'r2',x:1,z:1,base:2.75,y:3,mat:'grass',cover:'roof'},
   {id:'r3',x:2,z:1,base:2.75,y:3,mat:'grass',cover:'roof',building:'house-2'},
   {id:'r4',x:1,z:0,base:5.75,y:6,mat:'grass',cover:'roof'},
   {id:'r5',x:2,z:0,base:3,y:4,mat:'grass',openTop:true,group:'Cave'},
   {id:'r6',x:3,z:0,base:3,y:4,mat:'grass',openTop:true,group:'Cave'},
   {id:'r7',x:-3,z:0,base:3,y:4,mat:'grass',openTop:true}
  )
  const lake=w.cells.find(c=>c.id==='c0_-2')
  lake.liquid='water';lake.level=1
  w.items.push({id:'friend',x:0,y:0,z:0,asset:'hero',role:'pc',rot:0,scale:1},
  {id:'roof',x:2,z:2,y:2.5,asset:'roof',cover:'roof',group:'West',building:'b_inner',storey:2,scale:1,rot:0,role:'object'},
  {id:'desk',x:2,z:2,y:1.5,asset:'table',cover:'furnishing',group:'Books',building:'b_inner',storey:1,scale:1,rot:0,role:'object'})
  const c=w.cells.find(c=>c.id==='c2_2')
  c.building='b_inner';c.storey=0
  setWorld(w)
 }}
""",
        )
    else:
        route(req)


with sync_playwright() as pw:
    b = launch(pw)
    c = b.new_context(
        viewport={"width": 390, "height": 844},
        has_touch=True,
        device_scale_factor=0.5,
        service_workers="block",
    )
    c.route("**/*", serve)
    c.add_init_script(
        "localStorage.setItem('tableveil.prefs',JSON.stringify({opts:{quality:'low',reducedMotion:true}}))"
    )
    p = load(c)
    errors = []
    p.on("pageerror", lambda e: errors.append(e.stack))
    p.set_default_timeout(12000)
    js = p.evaluate

    def tap(a, where=""):
        p.locator(where + ' [data-a="' + a + '"]:visible').first.tap()

    def act(*codes):
        for code in codes:
            js("code=>cv.act(code)", code)

    try:
        p.locator("#boot").wait_for(state="detached", timeout=30000)
        tap("continue")
        js("cv.prepare()")
        tap("mode:Build")
        js("cv.pick('r1')")
        tap("cover:fast")
        assert set(js("cv.ids")) == {"r1", "r2"}, js("cv.ids")
        assert js("cv.map.cells.length===128&&cv.render.cells.length===126")
        assert js(
            "cv.map.cells.some(c=>c.id==='r1')&&!cv.render.cells.some(c=>c.id==='r1')"
        )
        tap("cover:restore")
        assert js("cv.ids.length===0")
        print(
            "Edge/corner cover, neighbouring buildings, height boundaries and restore passed"
        )
        js("cv.pick('c2_2')")
        assert set(js("cv.ids")) == {"desk", "roof"}, js("cv.ids")
        act("stop")
        js("cv.pick('c2_0')")
        assert set(js("cv.ids")) == {"r5", "r6"}, js("cv.ids")
        act("stop")
        js("cv.pick('c0_-2')")
        tap("cover:fast")
        assert js(
            "cv.render.cells.find(c=>c.id==='c0_-2').hideWater&&!cv.map.cells.find(c=>c.id==='c0_-2').hideWater"
        )
        tap("cover:restore")
        print("Building, open rock and water skin filtering passed")
        act("stop")
        js("cv.pick('r1')")
        tap("menu")
        tap("covers", "#sheet")
        tap("cover:tab:paint")
        p.fill("#cv-name", "Clock tower")
        tap("cover:assign")
        assert js("cv.map.cells.find(c=>c.id==='r1').group==='paint:Clock tower'")
        tap("cover:tab:groups")
        p.fill("#cv-search", "Clock")
        assert p.locator("#cv-list .full").count() == 1
        p.locator("#cv-list .full").tap()
        tap("cover:hide")
        assert js("cv.ids.join()==='r1'")
        tap("cover:restore")
        act("undo")
        assert js("cv.map.cells.find(c=>c.id==='r1').group===undefined")
        act("redo")
        assert js("cv.map.cells.find(c=>c.id==='r1').group==='paint:Clock tower'")
        print("Named sets, search, hide and history passed")
        act("stop", "top")
        tap("covers")
        tap("cover:tab:paint")
        p.fill("#cv-name", "Blue tiles")
        tap("cover:brush")
        start, end = js("[-1,1].map(x=>cv.view.project({x,z:-3,y:0}))")
        p.mouse.move(start["x"], start["y"])
        p.mouse.down()
        p.mouse.move(end["x"], end["y"], steps=4)
        p.mouse.up()
        assert js("cv.map.cells.filter(c=>c.group==='paint:Blue tiles').length===3"), (
            js("cv.map.cells.filter(c=>c.group==='paint:Blue tiles')")
        )
        tap("stop")
        act("undo")
        assert js("!cv.map.cells.some(c=>c.group==='paint:Blue tiles')")
        # A remote hint can only remove records that are already in the authorised projection.
        assert js("""()=>{const projected={...cv.map,items:[],cells:cv.map.cells.filter(c=>c.id==='r3')}
  const result=cv.layers.draw(projected,null,true,{hidden:['r2'],shown:['r1']})
  return result.cells.length===1&&result.cells[0].id==='r3'&&!cv.layers.forced.length&&!cv.ids.length
  }""")
        result = js("""()=>{
    const w=cv.map,l=new cv.layers.constructor(),groups=l.groups(w)
    const vaulted=groups.find(g=>g.key==='g:Cave').rows
    const index=l.read(w).all
    l.draw(w,index.get('c2_0').row)
    const adjoining=l.focusChanged(w,index.get('c3_0').row,'next')
    const outside=l.focusChanged(w,index.get('c0_0').row,'exit')
    l.set(vaulted,'show')
    const map=l.draw(w,index.get('c2_0').row)
    const pinned=l.state()
    l.set(vaulted,'solo')
    const solo=l.draw(w,index.get('c2_0').row)
    const mixed=l.scope(w,'desk','level').map(r=>r.id)
    l.reset()
    const restored=l.draw(w,null)
    return {adjoining,outside,pinned,same:map===w&&restored===w,
      kept:['c2_0','r5','r6'].every(id=>solo.cells.some(c=>c.id===id)),
      omitted:!solo.cells.some(c=>c.id==='r1')&&!solo.items.some(i=>i.id==='roof'),mixed}
  }""")
        assert result["outside"] and not result["adjoining"], result
        assert result["same"] and result["kept"] and result["omitted"], result
        assert not result["pinned"]["hidden"] and set(result["pinned"]["shown"]) == {
            "r5",
            "r6",
        }, result
        assert result["mixed"] == ["desk"], result
        # A marked house should lift as a unit when a free piece stands
        # inside it. The ground floor and items on that storey remain.
        mill = js("""async ()=>{
          const {stampPlan}=await import('./plans.js')
          const map={id:'mill',cells:[],items:[]}
          for(let x=-5;x<=5;x++)for(let z=-5;z<=5;z++)
            map.cells.push({id:'a'+x+'_'+z,x,z,y:0,base:-1,mat:'grass'})
          const layers=new cv.layers.constructor(cv.layers.get)
          stampPlan(map,{points:[{x:0,z:0}],plan:'mill',finish:'furnished'},cv.layers.get)
          const floor=map.cells.find(c=>c.storey===0&&c.cover==='floor')
          const cut=layers.draw(map,{x:floor.x,y:floor.y,z:floor.z,id:'traveller'})
          const upper=layers.groups(map).find(g=>g.key==='k:floor')
          const roofs=map.cells.filter(c=>c.cover==='roof')
          return {
            upperOnly:upper.rows.every(a=>a.level===1),
            base:cut.cells.includes(floor)&&cut.items.some(i=>i.storey===0),
            noUpper:![...cut.cells,...cut.items].some(a=>a.storey>0),
            restored:layers.draw(map,null)===map,
            roof:roofs.length>0&&layers.scope(map,roofs[0].id,'group').length>=roofs.length
          }
        }""")
        assert all(mill.values()), mill
        assert not errors, errors
        print(
            "PASS · Brush, undo, post-sight projection, focus transitions, forced visibility and isolate"
        )
    except Exception:
        print(errors, js("document.body.innerText.slice(0,1300)"))
        raise
    finally:
        b.close()
